import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  MessageCircle,
  RotateCcw,
  ScrollText,
  Sparkles,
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
  CLOCKWORK_POST_MINIGAME_BEATS,
  CLOCKWORK_PRE_MINIGAME_BEATS,
  FRESNEL_PRE_MINIGAME_BEATS,
  LIGHTHOUSE_CHAPTERS,
  LIGHTHOUSE_CLUES,
  LIGHTHOUSE_ENDING_META,
  LIGHTHOUSE_FINALE_BEATS,
  LIGHTHOUSE_FIRST_CLEAR_COINS,
  LIGHTHOUSE_FLOORS,
  LIGHTHOUSE_LOBBY_META,
  PRISM_LENS_HOTSPOT,
  buildIncompletePrismBeats,
  getAdjacentFloorId,
  getLighthouseChapterProgress,
  getLighthouseFloor,
  getLighthouseFloorClues,
  isLighthouseMysteryCleared,
  loadLighthouseMysterySave,
  recordLighthouseClueFound,
  recordLighthouseFloorVisited,
  recordLighthouseMysteryClear,
  saveLighthouseMysterySave,
  type LighthouseClueDef,
  type LighthouseFloorDef,
  type LighthouseFloorId,
  type LighthouseMysterySave,
  type LighthouseStageCue,
  type LighthouseStoryBeat,
} from '../lib/lighthouseStoryScript';
import {
  LIGHTHOUSE_CLICK_PAD,
  LIGHTHOUSE_FLOOR_Y,
  getLighthouseFloorY,
  LIGHTHOUSE_H,
  LIGHTHOUSE_PROP_HITBOXES,
  LIGHTHOUSE_STAIR_HITBOXES,
  LIGHTHOUSE_W,
  STAIRS_DOWN_X,
  STAIRS_UP_X,
  disposeLighthouseMysteryRendererCaches,
  hitTestLighthouseBox,
  renderLighthouseFloor,
  type LighthouseRenderActor,
  type LighthouseRenderClue,
  type LighthouseRenderState,
} from '../lib/lighthouseMysteryRenderer';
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
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';
import {
  MysteryMinigameModal,
  type MysteryMinigameId,
} from './MysteryInteractiveMinigames';
import {
  horrorAudio,
  loadHorrorDeaths,
  type HorrorDeathId,
} from '../lib/horrorTheaterEngine';
import { HorrorDeathSequenceModal } from './HorrorDeathSequenceModal';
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

const LIGHTHOUSE_DEATH_IDS: readonly HorrorDeathId[] = [
  'lighthouse_sea_hatch',
  'lighthouse_gear_crush',
];

const FLOOR_ORDER: readonly LighthouseFloorId[] = [
  'watchroom',
  'logroom',
  'clockwork',
  'lantern_deck',
];

const LIGHTHOUSE_LAST_FLOOR_KEY = 'dongdong_lighthouse_last_floor_v1';

function loadSavedLighthouseLastFloor(): LighthouseFloorId | null {
  try {
    const raw = window.localStorage.getItem(LIGHTHOUSE_LAST_FLOOR_KEY);
    if (raw && (FLOOR_ORDER as readonly string[]).includes(raw)) {
      return raw as LighthouseFloorId;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function saveLighthouseLastFloor(nextFloorId: LighthouseFloorId): void {
  try {
    window.localStorage.setItem(LIGHTHOUSE_LAST_FLOOR_KEY, nextFloorId);
  } catch {
    // Ignore storage errors
  }
}

const FLOOR_WAYFINDER_NAMES: Readonly<Record<LighthouseFloorId, string>> = {
  watchroom: '一楼起居室',
  logroom: '二楼日志室',
  clockwork: '三楼机械层',
  lantern_deck: '四楼星穹灯台',
};

const LIGHTHOUSE_WATCHMAN_RULES: readonly {
  no: number;
  title: string;
  tag: '禁忌' | '高危' | '规程' | '终章';
  text: string;
}[] = [
  {
    no: 1,
    title: '迎海泄水铁门禁忌',
    tag: '禁忌',
    text: '一楼左侧迎海泄水铁门常年受海雾侵蚀，暴雨夜切忌徒手撬开未锁闭的泄水暗闸。',
  },
  {
    no: 2,
    title: '三楼铜轮稳频顺序',
    tag: '高危',
    text: '三楼机械层主轴铜齿咬合极重，配重未校准前切勿探手触碰异响暗齿槽，应先核查配重机括与离合。',
  },
  {
    no: 3,
    title: '1998 案卷逐层核验',
    tag: '规程',
    text: '海难真相散落于一至三楼的值班簿、航海日志与雾号铜管之间，请逐层勘查并比对时间线与油压记录。',
  },
  {
    no: 4,
    title: '星穹主光与归航雾笛',
    tag: '终章',
    text: '唯有补齐全部案卷证物并稳频铜齿后，方可登上四楼启动菲涅尔主棱镜，以「短·短·长」归航雾笛破开迷雾。',
  },
];

interface LighthouseObjectiveTarget {
  floorId: LighthouseFloorId;
  propId: string;
  propLabel: string;
  propX: number;
  propY: number;
  accentHex: string;
  tier1Hint: string;
  tier2Hint: string;
}

const CLUE_PROGRESSIVE_HINTS: Readonly<
  Record<string, { shortLabel: string; tier1: string; tier2: string; accentHex: string }>
> = {
  bell_log_book: {
    shortLabel: '焦痕密电与值班簿',
    tier1: '一楼炉边桌上的 1998 旧值班簿仍停在 11 月 14 日那一页，似乎藏着 23:40 熄灯的真相起点。',
    tier2: '前往【一楼 · 守夜人起居室】，点击右侧值班桌上的「1998焦痕密电与值班簿」核对线索！',
    accentHex: '#fbbf24',
  },
  mist_tide_1998: {
    shortLabel: '气压纸带与撕裂日志',
    tier1: '二楼海图桌上摊着 1998 年台风气压纸带与失窃日志，墨迹似乎在 23:38 戛然而止。',
    tier2: '前往【二楼 · 航海日志室】，点击左侧橡木海图桌上的「气压纸带与撕裂日志」查验笔迹破绽！',
    accentHex: '#fbbf24',
  },
  sea_glass_bottle: {
    shortLabel: '油压表与残页暗记',
    tier1: '煤油尚余九成却黑灯十七分钟——二楼右侧海玻璃瓶柜里的油压校准纸或许藏着主光停转原因。',
    tier2: '前往【二楼 · 航海日志室】，点击右侧木柜处的「油压表与残页暗记」追查停转机关！',
    accentHex: '#fbbf24',
  },
  counterweight_pin: {
    shortLabel: '青铜配重机括',
    tier1: '三楼百年铜齿卡顿异响不断，左侧悬垂的青铜配重机括里似乎卡着二十八年前的硬质异物。',
    tier2: '前往【三楼 · 铜轮机械层】，点击左侧「卡死的青铜配重机括」拉索稳频，震出齿缝证物！',
    accentHex: '#f59e0b',
  },
  harmonic_tuning_fork: {
    shortLabel: '共鸣海雾音叉',
    tier1: '主轴铜齿已恢复稳频，三楼左侧的雾号铜管还差一次精准校音，才能贯通全港归航雾笛。',
    tier2: '前往【三楼 · 铜轮机械层】，点击左侧橡木座上的「共鸣海雾音叉」重启十里雾笛！',
    accentHex: '#38bdf8',
  },
};

function resolveNextLighthouseObjective(
  foundClues: readonly string[],
  fresnelCompleted: boolean
): LighthouseObjectiveTarget | null {
  for (const clue of LIGHTHOUSE_CLUES) {
    if (!foundClues.includes(clue.id)) {
      const box = LIGHTHOUSE_PROP_HITBOXES[clue.id] ?? {
        x: clue.x - clue.w / 2,
        y: clue.y - clue.h / 2,
        w: clue.w,
        h: clue.h,
      };
      const meta = CLUE_PROGRESSIVE_HINTS[clue.id];
      return {
        floorId: clue.floorId,
        propId: clue.id,
        propLabel: meta?.shortLabel ?? clue.label,
        propX: Math.round(box.x + box.w / 2),
        propY: Math.round(box.y),
        accentHex: meta?.accentHex ?? '#fbbf24',
        tier1Hint:
          meta?.tier1 ?? `前往${clue.floorShortLabel}细查可疑器物，寻找 1998 年海难真相。`,
        tier2Hint:
          meta?.tier2 ?? `前往${clue.floorShortLabel}，点击「${clue.label}」推进案情！`,
      };
    }
  }

  if (!fresnelCompleted) {
    const prismBox = LIGHTHOUSE_PROP_HITBOXES.starlight_prism_lens;
    return {
      floorId: 'lantern_deck',
      propId: PRISM_LENS_HOTSPOT.id,
      propLabel: '菲涅尔主棱镜',
      propX: Math.round(prismBox.x + prismBox.w / 2),
      propY: Math.round(prismBox.y),
      accentHex: '#38bdf8',
      tier1Hint: '全部铁证与铜齿共鸣皆已就位，风暴眼正盘踞在顶层玻璃穹顶之外，等待主光破雾！',
      tier2Hint: '登上【四楼 · 星穹菲涅尔灯台】，点击中央「菲涅尔水晶主棱镜」聚光并拉响归航雾笛！',
    };
  }

  return null;
}

export { isLighthouseMysteryCleared, loadLighthouseMysterySave };

export interface LighthouseMysteryGameProps {
  character: CharacterConfig;
  onExit: () => void;
  onCleared?: () => void;
}

type GamePhase = 'lobby' | 'playing' | 'ending';
type StageMode = 'cutscene' | 'explore';
type CutsceneOrigin =
  | 'intro'
  | 'clue'
  | 'clockwork_pre'
  | 'clockwork_post'
  | 'fresnel_pre'
  | 'npc'
  | 'prism_hint'
  | 'finale';

interface LiveActorState extends LighthouseRenderActor {
  targetX: number;
  visible: boolean;
  hopTimer: number;
  hopDuration: number;
}

interface LiveLighthouseState {
  floorId: LighthouseFloorId;
  playerX: number;
  playerFacing: 'left' | 'right';
  playerWalking: boolean;
  playerHopTimer: number;
  playerHopDuration: number;
  walkTargetX: number | null;
  pendingClueId: string | null;
  pendingPrism: boolean;
  pendingNpcId: string | null;
  pendingStairs: 'up' | 'down' | null;
  pendingLever: 'gear_clutch' | 'fresnel_shutter' | null;
  pendingTabooTrap: 'lighthouse_sea_hatch' | 'lighthouse_gear_crush' | null;
  keyLeft: boolean;
  keyRight: boolean;
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  actors: LiveActorState[];
  stageCue: LighthouseStageCue;
  symphonyProgress: number;
  symphonyAnimating: boolean;
  cinematicCam: CinematicCameraState;
  horrorIntensity: number;
  gearClutchProgress: number;
  beaconIgniteProgress: number;
}

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'good' | 'starlight';
}

function buildActorsForFloor(floor: LighthouseFloorDef): LiveActorState[] {
  return floor.cast.map((c) => ({
    id: c.id,
    name: c.name,
    roleTitle: c.roleTitle,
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
    squashY: 1,
  }));
}

function createFloorLiveState(
  floor: LighthouseFloorDef,
  spawnSide: 'left' | 'right' | 'center' = 'left'
): LiveLighthouseState {
  const spawnX =
    spawnSide === 'right' ? 506 : spawnSide === 'center' ? 186 : 132;
  return {
    floorId: floor.id,
    playerX: spawnX,
    playerFacing: spawnSide === 'right' ? 'left' : 'right',
    playerWalking: false,
    playerHopTimer: 0,
    playerHopDuration: 0.28,
    walkTargetX: null,
    pendingClueId: null,
    pendingPrism: false,
    pendingNpcId: null,
    pendingStairs: null,
    pendingLever: null,
    pendingTabooTrap: null,
    keyLeft: false,
    keyRight: false,
    hoveredHotspotId: null,
    nearbyHotspotId: null,
    actors: buildActorsForFloor(floor),
    stageCue: 'none',
    symphonyProgress: 0,
    symphonyAnimating: false,
    cinematicCam: createCinematicCameraState(),
    horrorIntensity: 0,
    gearClutchProgress: 0,
    beaconIgniteProgress: 0,
  };
}

function stripLighthouseUiEmoji(text: string): string {
  return text
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function LighthouseMysteryGame({
  character,
  onExit,
  onCleared,
}: LighthouseMysteryGameProps) {
  const [phase, setPhase] = useState<GamePhase>('lobby');
  const [save, setSave] = useState<LighthouseMysterySave>(() =>
    loadLighthouseMysterySave()
  );
  const [floorId, setFloorId] = useState<LighthouseFloorId>('watchroom');
  const [stageMode, setStageMode] = useState<StageMode>('cutscene');
  const [bubbleMode, setBubbleMode] = useState(true);

  // Story beat playback state
  const [activeBeats, setActiveBeats] = useState<LighthouseStoryBeat[]>([]);
  const [beatIndex, setBeatIndex] = useState(0);
  const [cutsceneOrigin, setCutsceneOrigin] = useState<CutsceneOrigin>('intro');
  const [activeClueId, setActiveClueId] = useState<string | null>(null);
  const [typedChars, setTypedChars] = useState(0);

  // 5-Act progression & 2 interactive mini-games state
  const [foundClues, setFoundClues] = useState<string[]>(() =>
    loadLighthouseMysterySave().discoveredClues
  );
  const [fresnelCompleted, setFresnelCompleted] = useState(false);
  const [gearClutchEngaged, setGearClutchEngaged] = useState<boolean>(() =>
    loadLighthouseMysterySave().discoveredClues.includes('counterweight_pin')
  );
  const [beaconShutterOpen, setBeaconShutterOpen] = useState(false);
  const [activeMinigame, setActiveMinigame] = useState<MysteryMinigameId | null>(
    null
  );
  const [seenFloorIntros, setSeenFloorIntros] = useState<LighthouseFloorId[]>([]);
  const [nearbyHotspotId, setNearbyHotspotId] = useState<string | null>(null);
  const [cinematicTransitionPending, setCinematicTransitionPending] = useState(false);

  // Modals, mobile menu, wayfinder & toast
  const [showNotebook, setShowNotebook] = useState(false);
  const [notebookTab, setNotebookTab] = useState<'clues' | 'rules'>('clues');
  const [clueFilter, setClueFilter] = useState<'all' | 'verified' | 'pending'>('all');
  const [showBacklog, setShowBacklog] = useState(false);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const backlog = useStoryBacklog(240);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showHints, setShowHints] = useState(false);
  const [showWayfinder, setShowWayfinder] = useState(true);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [activeDeathId, setActiveDeathId] = useState<HorrorDeathId | null>(null);
  const [lighthouseDeathCount, setLighthouseDeathCount] = useState<number>(() => {
    const all = loadHorrorDeaths();
    return LIGHTHOUSE_DEATH_IDS.filter((id) => all.includes(id)).length;
  });

  // Ending celebration state
  const [endingCoinsEarned, setEndingCoinsEarned] = useState(0);
  const [endingFirstClear, setEndingFirstClear] = useState(false);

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

  // Live animation & DOM refs
  const rootRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const elapsedSecRef = useRef<number>(0);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const toolsMenuRef = useRef<HTMLDetailsElement | null>(null);
  const liveRef = useRef<LiveLighthouseState>(
    createFloorLiveState(getLighthouseFloor('watchroom'), 'left')
  );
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
  const cinematicCutsceneTimerRef = useRef<number | null>(null);
  const pendingCinematicCutsceneRef = useRef<'clockwork_post' | 'finale' | null>(null);
  const queuedPostMinigameCutsceneRef = useRef<'clockwork_post' | 'finale' | null>(null);
  const onSaveSlotChangedRef = useRef<() => void>(() => {});
  const hintPulseUntilRef = useRef(0);
  const hintTierRef = useRef<{ key: string; tier: 0 | 1 | 2 }>({
    key: '',
    tier: 0,
  });

  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;
  const stageModeRef = useRef<StageMode>(stageMode);
  stageModeRef.current = stageMode;
  const foundCluesRef = useRef<string[]>(foundClues);
  foundCluesRef.current = foundClues;
  const fresnelCompletedRef = useRef<boolean>(fresnelCompleted);
  fresnelCompletedRef.current = fresnelCompleted;
  const gearClutchEngagedRef = useRef<boolean>(gearClutchEngaged);
  gearClutchEngagedRef.current = gearClutchEngaged;
  const beaconShutterOpenRef = useRef<boolean>(beaconShutterOpen);
  beaconShutterOpenRef.current = beaconShutterOpen;
  const activeMinigameRef = useRef<MysteryMinigameId | null>(activeMinigame);
  activeMinigameRef.current = activeMinigame;
  const activeDeathIdRef = useRef<HorrorDeathId | null>(activeDeathId);
  activeDeathIdRef.current = activeDeathId;
  const modalOpenRef = useRef(false);
  modalOpenRef.current =
    showNotebook ||
    showBacklog ||
    exitConfirmOpen ||
    mobileMenuOpen ||
    activeMinigame !== null ||
    activeDeathId !== null;
  const showHintsRef = useRef(showHints);
  showHintsRef.current = showHints;
  const showWayfinderRef = useRef(showWayfinder);
  showWayfinderRef.current = showWayfinder;
  const seenIntrosRef = useRef<LighthouseFloorId[]>(seenFloorIntros);
  seenIntrosRef.current = seenFloorIntros;
  const activeBeatsRef = useRef<LighthouseStoryBeat[]>(activeBeats);
  activeBeatsRef.current = activeBeats;
  const beatIndexRef = useRef<number>(beatIndex);
  beatIndexRef.current = beatIndex;

  // Floating speech bubble anchor
  const [bubbleAnchor, setBubbleAnchor] = useState<{ x: number; y: number } | null>(
    null
  );

  const currentFloor = useMemo(() => getLighthouseFloor(floorId), [floorId]);
  const currentFloorClues = useMemo(
    () => getLighthouseFloorClues(floorId),
    [floorId]
  );
  const currentFloorClueTotal = currentFloorClues.length > 0 ? currentFloorClues.length : 1;
  const currentFloorClueFound = useMemo(
    () =>
      currentFloorClues.length > 0
        ? currentFloorClues.filter((c) => foundClues.includes(c.id)).length
        : fresnelCompleted
          ? 1
          : 0,
    [currentFloorClues, foundClues, fresnelCompleted]
  );
  const currentFloorCleared = currentFloorClueFound >= currentFloorClueTotal;
  const allCluesCollected = foundClues.length >= LIGHTHOUSE_CLUES.length;
  const chapterProgress = useMemo(
    () =>
      getLighthouseChapterProgress(
        foundClues,
        fresnelCompleted,
        phase === 'ending'
      ),
    [foundClues, fresnelCompleted, phase]
  );
  const currentBeat =
    stageMode === 'cutscene' ? (activeBeats[beatIndex] ?? null) : null;
  const playerDisplayName =
    character.nickname?.trim() || (EDITION.isPureGame ? '福瑞旅人' : '东东旅人');

  const nearbyClue = useMemo(() => {
    if (!nearbyHotspotId) return null;
    return currentFloorClues.find((c) => c.id === nearbyHotspotId) ?? null;
  }, [currentFloorClues, nearbyHotspotId]);

  const nextObjective = useMemo(
    () => resolveNextLighthouseObjective(foundClues, fresnelCompleted),
    [foundClues, fresnelCompleted]
  );

  const recommendedStairDir = useMemo(() => {
    if (!nextObjective) return null;
    const dir = computeLinearDoorDirection(
      FLOOR_ORDER,
      floorId,
      nextObjective.floorId,
      true
    );
    return dir === 'up' || dir === 'down' ? dir : null;
  }, [floorId, nextObjective]);

  const downFloorId = useMemo(
    () => getAdjacentFloorId(floorId, 'down'),
    [floorId]
  );
  const upFloorId = useMemo(() => getAdjacentFloorId(floorId, 'up'), [floorId]);
  const downFloorDef = useMemo(
    () => (downFloorId ? getLighthouseFloor(downFloorId) : null),
    [downFloorId]
  );
  const upFloorDef = useMemo(
    () => (upFloorId ? getLighthouseFloor(upFloorId) : null),
    [upFloorId]
  );
  const targetFloorDef = useMemo(
    () => (nextObjective ? getLighthouseFloor(nextObjective.floorId) : null),
    [nextObjective]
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
    if (cinematicCutsceneTimerRef.current !== null) {
      window.clearTimeout(cinematicCutsceneTimerRef.current);
      cinematicCutsceneTimerRef.current = null;
    }
    pendingCinematicCutsceneRef.current = null;
    setCinematicTransitionPending(false);
    queuedPostMinigameCutsceneRef.current = null;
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

  // ---- Progressive 2-Tier Puzzle Hint Handler (Tier 1: atmospheric nudge; Tier 2: exact location + pulsing beacon) ----
  const handleRequestPuzzleHint = useCallback(() => {
    const obj = resolveNextLighthouseObjective(
      foundCluesRef.current,
      fresnelCompletedRef.current
    );
    if (!obj) {
      pushToast(
        '全部谜题与菲涅尔三棱镜已完备，准备迎接全港昭雪终幕！',
        'starlight',
        3600
      );
      return;
    }
    const targetKey = `${obj.floorId}:${obj.propId}`;
    if (hintTierRef.current.key !== targetKey) {
      hintTierRef.current = { key: targetKey, tier: 0 };
    }
    const nextTier: 1 | 2 = hintTierRef.current.tier === 0 ? 1 : 2;
    hintTierRef.current = { key: targetKey, tier: nextTier };

    if (!mutedRef.current) {
      if (nextTier === 1) {
        soundEngine.playClick();
      } else {
        horrorAudio.playGlassChime();
      }
    }

    if (nextTier === 1) {
      pushToast(`线索提示 (1/2)：${obj.tier1Hint}`,'info', 4600);
    } else {
      hintPulseUntilRef.current = performance.now() + 8500;
      pushToast(`精准指引 (2/2)：${obj.tier2Hint}`,'starlight', 5200);
    }
  }, [pushToast]);

  const playCueSfx = useCallback(
    (cue?: LighthouseStoryBeat['sfxCue']) => {
      if (mutedRef.current || !cue) return;
      switch (cue) {
        case 'paper':
          horrorAudio.playPaperRustle();
          break;
        case 'kettle':
          soundEngine.playSleepChime();
          break;
        case 'chime':
          horrorAudio.playGlassChime();
          break;
        case 'gear':
          horrorAudio.playMetalClank();
          break;
        case 'foghorn':
          horrorAudio.playClockToll();
          break;
        case 'symphony':
          soundEngine.playSecretUnlock();
          break;
        default:
          horrorAudio.playButtonPress();
          break;
      }
    },
    []
  );

  // ---- Studio BGM Lifecycle (Local BGM preserved!) ----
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
      bgmPlayerRef.current?.dispose(0.15);
      bgmPlayerRef.current = null;
      stopInstanceAmbient(0.3);
      setInstanceAmbientMuted(Boolean(worldBgmEngine.getStatus().muted));
    };
  }, [clearTimers]);

  useEffect(
    () => () => {
      disposeLighthouseMysteryRendererCaches();
      disposePixelcoreLightingResources();
      disposeMysteryCastSpriteCache();
    },
    []
  );

  // Keep local death codex count in sync after HorrorDeathSequenceModal records a fatal taboo
  useEffect(() => {
    const syncId = window.setTimeout(() => {
      const all = loadHorrorDeaths();
      setLighthouseDeathCount(
        LIGHTHOUSE_DEATH_IDS.filter((id) => all.includes(id)).length
      );
    }, 60);
    return () => window.clearTimeout(syncId);
  }, [activeDeathId]);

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
      startInstanceAmbient('lighthouse', scaledAmbientVol);
      const track = STUDIO_WORLD_TRACKS.dorm;
      player.play(
        {
          id: 'lighthouse-echo-mystery',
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

  const handleExitLighthouse = useCallback(() => {
    if (
      phaseRef.current === 'playing' &&
      (finaleTimerRef.current !== null || liveRef.current.symphonyAnimating)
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

  // ---- Apply Beat Choreography ----
  const applyBeatChoreography = useCallback(
    (beat: LighthouseStoryBeat | null) => {
      const s = liveRef.current;
      s.stageCue = beat?.stageCue ?? 'none';

      for (const a of s.actors) {
        a.isSpeaking = Boolean(beat && beat.speakerId === a.id);
      }

      if (!beat) return;
      playCueSfx(beat.sfxCue);

      if (beat.stageCue === 'starlight_symphony') {
        koiRef.current?.burst(0.5, 0.42, '#67e8f9', { count: 22, speed: 120 });
      }

      if (beat.actions) {
        for (const act of beat.actions) {
          if (act.actorId === 'player') {
            if (typeof act.moveToX === 'number') {
              s.walkTargetX = Math.max(76, Math.min(564, act.moveToX));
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
            target.targetX = Math.max(76, Math.min(564, act.moveToX));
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

      const curFloorY = getLighthouseFloorY(s.floorId);
      if (beat.speakerId === 'player') {
        setBubbleAnchor({ x: s.playerX, y: curFloorY - 90 });
      } else if (beat.speakerId !== 'narrator') {
        const sp = s.actors.find((a) => a.id === beat.speakerId);
        if (sp) {
          setBubbleAnchor({ x: sp.targetX, y: curFloorY + (sp.y - LIGHTHOUSE_FLOOR_Y) - 86 });
        } else {
          setBubbleAnchor(null);
        }
      } else {
        setBubbleAnchor(null);
      }
    },
    [playCueSfx]
  );

  const handleConfirmReturnToLobby = useCallback(
    (force = false) => {
      if (!force && (finaleTimerRef.current !== null || liveRef.current.symphonyAnimating)) {
        return;
      }
      clearTimers();
      clearAllWalkInputs();
      horrorAudio.stopAll();
      cancelCinematicShot(liveRef.current.cinematicCam);
      liveRef.current.symphonyAnimating = false;
      activeMinigameRef.current = null;
      activeDeathIdRef.current = null;
      modalOpenRef.current = false;
      toolsMenuRef.current?.removeAttribute('open');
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
    if (finaleTimerRef.current !== null || liveRef.current.symphonyAnimating) {
      return;
    }
    toolsMenuRef.current?.removeAttribute('open');
    clearAllWalkInputs();
    setMobileMenuOpen(false);
    setExitConfirmOpen(true);
  }, [clearAllWalkInputs]);

  onSaveSlotChangedRef.current = () => {
    horrorAudio.stopAll();
    handleConfirmReturnToLobby(true);
    const freshSave = loadLighthouseMysterySave();
    setSave(freshSave);
    setFoundClues(freshSave.discoveredClues);
    foundCluesRef.current = freshSave.discoveredClues;
    const hasPin = freshSave.discoveredClues.includes('counterweight_pin');
    setGearClutchEngaged(hasPin);
    gearClutchEngagedRef.current = hasPin;
    setFresnelCompleted(false);
    fresnelCompletedRef.current = false;
    setBeaconShutterOpen(false);
    beaconShutterOpenRef.current = false;
    setSeenFloorIntros([]);
    seenIntrosRef.current = [];
    setActiveClueId(null);
    setNearbyHotspotId(null);
    setActiveBeats([]);
    activeBeatsRef.current = [];
    setBeatIndex(0);
    beatIndexRef.current = 0;
    setTypedChars(0);
    hintTierRef.current = { key: '', tier: 0 };
    hintPulseUntilRef.current = 0;
    const allDeaths = loadHorrorDeaths();
    setLighthouseDeathCount(LIGHTHOUSE_DEATH_IDS.filter((id) => allDeaths.includes(id)).length);
    setEndingCoinsEarned(0);
    setEndingFirstClear(false);
    backlog.clearEntries();
    setClueFilter('all');
    setToast(null);
  };

  // ---- Navigate Freely Between the 4 Vertical Lighthouse Floors ----
  const enterFloor = useCallback(
    (
      nextFloorId: LighthouseFloorId,
      spawnSide: 'left' | 'right' | 'center' = 'left',
      forceIntro = false,
      skipIntro = false
    ) => {
      if (
        finaleTimerRef.current !== null ||
        liveRef.current.symphonyAnimating ||
        cinematicCutsceneTimerRef.current !== null
      ) {
        return;
      }
      clearTimers();
      cancelCinematicShot(liveRef.current.cinematicCam);
      const prevHorrorIntensity = liveRef.current.horrorIntensity;
      const floor = getLighthouseFloor(nextFloorId);
      const fresh = createFloorLiveState(floor, spawnSide);
      fresh.horrorIntensity = prevHorrorIntensity;

      const shouldPlayIntro =
        !skipIntro &&
        (forceIntro || !seenIntrosRef.current.includes(nextFloorId)) &&
        floor.introBeats.length > 0;

      // Preserve narrative cast presence when revisiting floors
      if (nextFloorId === 'watchroom' && !shouldPlayIntro) {
        const ayou = fresh.actors.find((a) => a.id === 'otter_ayou');
        if (ayou) {
          ayou.visible = true;
          ayou.x = 392;
          ayou.targetX = 392;
        }
      }
      if (
        nextFloorId === 'clockwork' &&
        foundCluesRef.current.includes('counterweight_pin')
      ) {
        const baifan = fresh.actors.find((a) => a.id === 'captain_baifan');
        if (baifan) {
          baifan.visible = true;
          baifan.x = 404;
          baifan.targetX = 404;
        }
      }

      fresh.gearClutchProgress =
        foundCluesRef.current.includes('counterweight_pin') ||
        gearClutchEngagedRef.current
          ? 1
          : 0;
      fresh.beaconIgniteProgress =
        fresnelCompletedRef.current || beaconShutterOpenRef.current ? 1 : 0;

      liveRef.current = fresh;

      setFloorId(nextFloorId);
      setNearbyHotspotId(null);
      setActiveClueId(null);
      saveLighthouseLastFloor(nextFloorId);
      setSave(recordLighthouseFloorVisited(nextFloorId));

      if (shouldPlayIntro) {
        const nextSeen = seenIntrosRef.current.includes(nextFloorId)
          ? seenIntrosRef.current
          : [...seenIntrosRef.current, nextFloorId];
        seenIntrosRef.current = nextSeen;
        setSeenFloorIntros(nextSeen);

        setCutsceneOrigin('intro');
        setActiveBeats(floor.introBeats);
        setBeatIndex(0);
        setTypedChars(getInitialTypedChars(floor.introBeats[0]?.text.length ?? 0));
        setStageMode('cutscene');
        applyBeatChoreography(floor.introBeats[0]);
      } else {
        if (skipIntro && !seenIntrosRef.current.includes(nextFloorId)) {
          const nextSeen = [...seenIntrosRef.current, nextFloorId];
          seenIntrosRef.current = nextSeen;
          setSeenFloorIntros(nextSeen);
        }
        setActiveBeats([]);
        setStageMode('explore');
        applyBeatChoreography(null);
      }

      pushToast(`${floor.code} · ${floor.name} — ${floor.subtitle}`,'info', 2800);
    },
    [applyBeatChoreography, clearTimers, pushToast]
  );

  const handleClimbStairs = useCallback(
    (dir: 'up' | 'down') => {
      if (
        stageModeRef.current !== 'explore' ||
        modalOpenRef.current ||
        finaleTimerRef.current !== null ||
        liveRef.current.symphonyAnimating ||
        cinematicCutsceneTimerRef.current !== null
      ) {
        return;
      }
      const next = getAdjacentFloorId(liveRef.current.floorId, dir);
      if (!next) return;
      if (!mutedRef.current) horrorAudio.playMetalClank();
      enterFloor(next, dir === 'up' ? 'left' : 'right');
    },
    [enterFloor]
  );

  const startExploration = useCallback(
    (resetSessionProgress = false) => {
      clearTimers();
      clearAllWalkInputs();
      cancelCinematicShot(liveRef.current.cinematicCam);
      liveRef.current.horrorIntensity = 0;
      liveRef.current.symphonyAnimating = false;
      activeMinigameRef.current = null;
      activeDeathIdRef.current = null;
      modalOpenRef.current = false;
      setActiveMinigame(null);
      setActiveDeathId(null);
      setMobileMenuOpen(false);
      setFresnelCompleted(false);
      fresnelCompletedRef.current = false;
      setBeaconShutterOpen(false);
      beaconShutterOpenRef.current = false;

      let targetFloor: LighthouseFloorId = 'watchroom';
      let forceIntro = true;
      let skipIntro = false;

      if (resetSessionProgress) {
        setFoundClues([]);
        foundCluesRef.current = [];
        setGearClutchEngaged(false);
        gearClutchEngagedRef.current = false;
        setSeenFloorIntros([]);
        seenIntrosRef.current = [];
        saveLighthouseLastFloor('watchroom');
      } else {
        const currentSave = loadLighthouseMysterySave();
        setSave(currentSave);
        setFoundClues(currentSave.discoveredClues);
        foundCluesRef.current = currentSave.discoveredClues;
        const hasPin = currentSave.discoveredClues.includes('counterweight_pin');
        setGearClutchEngaged(hasPin);
        gearClutchEngagedRef.current = hasPin;

        const hasProgress =
          currentSave.discoveredClues.length > 0 || currentSave.visitedFloors.length > 0;
        if (hasProgress) {
          const highestVisited: LighthouseFloorId | null =
            currentSave.visitedFloors.length > 0
              ? currentSave.visitedFloors.reduce<LighthouseFloorId>(
                  (best, cur) =>
                    FLOOR_ORDER.indexOf(cur) > FLOOR_ORDER.indexOf(best) ? cur : best,
                  currentSave.visitedFloors[0]
                )
              : null;
          const savedLast = loadSavedLighthouseLastFloor();
          const nextObjFloor =
            resolveNextLighthouseObjective(currentSave.discoveredClues, false)?.floorId ?? null;
          targetFloor = savedLast ?? highestVisited ?? nextObjFloor ?? 'watchroom';
          forceIntro = false;
          skipIntro = true;

          const seededSeen = Array.from(
            new Set<LighthouseFloorId>([...currentSave.visitedFloors, targetFloor])
          );
          seenIntrosRef.current = seededSeen;
          setSeenFloorIntros(seededSeen);
        }
      }
      setShowNotebook(false);
      setShowBacklog(false);
      setExitConfirmOpen(false);
      backlog.clearEntries();
      setPhase('playing');
      enterFloor(targetFloor, 'left', forceIntro, skipIntro);
    },
    [backlog.clearEntries, clearAllWalkInputs, clearTimers, enterFloor]
  );

  // ---- Complete the Act 5 Vindication Finale ----
  const finalizeStarlightEnding = useCallback(() => {
    const s = liveRef.current;
    if (finaleTimerRef.current !== null || s.symphonyAnimating) return;
    s.symphonyAnimating = true;
    s.stageCue = 'starlight_symphony';
    if (!mutedRef.current) soundEngine.playSecretUnlock();
    koiRef.current?.victoryShower(0.5, 0.42, 46);

    const prevSave = loadLighthouseMysterySave();
    const { save: nextSave, firstClear, persisted } = recordLighthouseMysteryClear();
    backlog.pushEntry({
      speaker: '终章解锁',
      text: `达成结局「${LIGHTHOUSE_ENDING_META.title}」：${LIGHTHOUSE_ENDING_META.subtitle}`,
      chapter: '4F · 星穹灯台',
      tag: 'system',
    });
    if (!persisted) {
      setSave(nextSave);
      setEndingCoinsEarned(0);
      setEndingFirstClear(false);
      pushToast(
        '存档写入失败（浏览器存储空间不足），本次通关进度与奖励暂未入账，请清理空间后重试。',
        'info',
        4800
      );
    } else if (firstClear) {
      const credit = tryAddTownHoneyCoins(LIGHTHOUSE_FIRST_CLEAR_COINS, {
        skipArcadeMultiplier: true,
      });
      if (credit.ok) {
        setSave(nextSave);
        setEndingCoinsEarned(credit.appliedDelta);
        setEndingFirstClear(true);
      } else {
        const rolledBack = saveLighthouseMysterySave({
          ...nextSave,
          firstClearRewarded: prevSave.firstClearRewarded,
        });
        setSave(rolledBack);
        setEndingCoinsEarned(0);
        setEndingFirstClear(false);
        pushToast(
          '钱包存档写入失败，首次通关奖励暂未入账（可清理存储空间后再次通关领取）！',
          'info',
          4600
        );
      }
      onCleared?.();
    } else {
      setSave(nextSave);
      setEndingCoinsEarned(0);
      setEndingFirstClear(false);
      onCleared?.();
    }

    finaleTimerRef.current = window.setTimeout(() => {
      finaleTimerRef.current = null;
      cancelCinematicShot(liveRef.current.cinematicCam);
      activeMinigameRef.current = null;
      activeDeathIdRef.current = null;
      modalOpenRef.current = false;
      setShowNotebook(false);
      setShowBacklog(false);
      setMobileMenuOpen(false);
      setExitConfirmOpen(false);
      setActiveMinigame(null);
      setActiveDeathId(null);
      liveRef.current.symphonyAnimating = false;
      setPhase('ending');
    }, 1500);
  }, [backlog.pushEntry, onCleared, pushToast]);

  // ---- Clue, Mini-Game, NPC & Prism Cutscene Triggers ----
  const startClueCutscene = useCallback(
    (clue: LighthouseClueDef) => {
      if (
        stageModeRef.current !== 'explore' ||
        modalOpenRef.current ||
        finaleTimerRef.current !== null ||
        liveRef.current.symphonyAnimating
      ) {
        return;
      }
      if (cinematicCutsceneTimerRef.current !== null) {
        window.clearTimeout(cinematicCutsceneTimerRef.current);
        cinematicCutsceneTimerRef.current = null;
        if (pendingCinematicCutsceneRef.current) {
          queuedPostMinigameCutsceneRef.current = pendingCinematicCutsceneRef.current;
          pendingCinematicCutsceneRef.current = null;
        }
        setCinematicTransitionPending(false);
      }
      clearAllWalkInputs();
      const s = liveRef.current;
      const clueBox = LIGHTHOUSE_PROP_HITBOXES[clue.id];
      const clueCenterX = clueBox ? clueBox.x + clueBox.w / 2 : clue.x;
      const clueCenterY = clueBox ? clueBox.y + clueBox.h / 2 : clue.y;
      s.walkTargetX = null;
      s.pendingClueId = null;
      s.pendingPrism = false;
      s.pendingNpcId = null;
      s.pendingStairs = null;
      s.pendingLever = null;
      s.pendingTabooTrap = null;
      s.playerWalking = false;
      s.playerFacing = clueCenterX >= s.playerX ? 'right' : 'left';
      s.playerHopTimer = 0.26;
      s.playerHopDuration = 0.26;

      if (!mutedRef.current) {
        if (clue.id === 'bell_log_book' || clue.id === 'mist_tide_1998') {
          horrorAudio.playPaperRustle();
        } else if (clue.id === 'sea_glass_bottle') {
          horrorAudio.playGlassChime();
        } else if (clue.id === 'harmonic_tuning_fork') {
          horrorAudio.playClockToll();
        } else if (clue.id === 'counterweight_pin') {
          horrorAudio.playMetalClank();
        }
      }

      koiRef.current?.burst(
        clueCenterX / LIGHTHOUSE_W,
        Math.max(0.2, clueCenterY / LIGHTHOUSE_H),
        '#fbbf24',
        { count: 16, speed: 110 }
      );

      // Act 3 Mini-game ①: `lighthouse_clockwork` triggered on 3F counterweight clue!
      if (
        clue.requiresMinigame === 'lighthouse_clockwork' &&
        !foundCluesRef.current.includes(clue.id)
      ) {
        setActiveClueId(clue.id);
        setCutsceneOrigin('clockwork_pre');
        setActiveBeats(CLOCKWORK_PRE_MINIGAME_BEATS);
        setBeatIndex(0);
        setTypedChars(getInitialTypedChars(CLOCKWORK_PRE_MINIGAME_BEATS[0]?.text.length ?? 0));
        setStageMode('cutscene');
        applyBeatChoreography(CLOCKWORK_PRE_MINIGAME_BEATS[0]);
        return;
      }

      setActiveClueId(clue.id);
      setCutsceneOrigin('clue');
      setActiveBeats(clue.beats);
      setBeatIndex(0);
      setTypedChars(getInitialTypedChars(clue.beats[0]?.text.length ?? 0));
      setStageMode('cutscene');
      applyBeatChoreography(clue.beats[0] ?? null);
    },
    [applyBeatChoreography, clearAllWalkInputs]
  );

  const startPrismInteraction = useCallback(() => {
    if (
      stageModeRef.current !== 'explore' ||
      modalOpenRef.current ||
      finaleTimerRef.current !== null ||
      liveRef.current.symphonyAnimating
    ) {
      return;
    }
    if (cinematicCutsceneTimerRef.current !== null) {
      window.clearTimeout(cinematicCutsceneTimerRef.current);
      cinematicCutsceneTimerRef.current = null;
      if (pendingCinematicCutsceneRef.current) {
        if (
          !(
            pendingCinematicCutsceneRef.current === 'finale' &&
            fresnelCompletedRef.current
          )
        ) {
          queuedPostMinigameCutsceneRef.current = pendingCinematicCutsceneRef.current;
        }
        pendingCinematicCutsceneRef.current = null;
      }
      setCinematicTransitionPending(false);
    }
    clearAllWalkInputs();
    const s = liveRef.current;
    s.walkTargetX = null;
    s.pendingClueId = null;
    s.pendingPrism = false;
    s.pendingNpcId = null;
    s.pendingStairs = null;
    s.pendingLever = null;
    s.pendingTabooTrap = null;
    s.playerWalking = false;
    s.playerFacing = PRISM_LENS_HOTSPOT.x >= s.playerX ? 'right' : 'left';
    if (!mutedRef.current) horrorAudio.playGlassChime();

    const ready = foundCluesRef.current.length >= LIGHTHOUSE_CLUES.length;
    if (!ready) {
      const hintBeats = buildIncompletePrismBeats(foundCluesRef.current);
      setCutsceneOrigin('prism_hint');
      setActiveBeats(hintBeats);
      setBeatIndex(0);
      setTypedChars(getInitialTypedChars(hintBeats[0]?.text.length ?? 0));
      setStageMode('cutscene');
      applyBeatChoreography(hintBeats[0]);
      return;
    }

    // Act 4 Mini-game ②: `lighthouse_fresnel` triggered before Act 5 Finale!
    if (!fresnelCompletedRef.current) {
      koiRef.current?.burst(0.5, 0.44, '#67e8f9', { count: 24, speed: 130 });
      setCutsceneOrigin('fresnel_pre');
      setActiveBeats(FRESNEL_PRE_MINIGAME_BEATS);
      setBeatIndex(0);
      setTypedChars(getInitialTypedChars(FRESNEL_PRE_MINIGAME_BEATS[0]?.text.length ?? 0));
      setStageMode('cutscene');
      applyBeatChoreography(FRESNEL_PRE_MINIGAME_BEATS[0]);
      return;
    }

    koiRef.current?.burst(0.5, 0.44, '#67e8f9', { count: 28, speed: 140 });
    setCutsceneOrigin('finale');
    setActiveBeats(LIGHTHOUSE_FINALE_BEATS);
    setBeatIndex(0);
    setTypedChars(getInitialTypedChars(LIGHTHOUSE_FINALE_BEATS[0]?.text.length ?? 0));
    setStageMode('cutscene');
    applyBeatChoreography(LIGHTHOUSE_FINALE_BEATS[0]);
  }, [applyBeatChoreography, clearAllWalkInputs]);

  const startNpcChat = useCallback(
    (actorId: string) => {
      if (
        stageModeRef.current !== 'explore' ||
        modalOpenRef.current ||
        finaleTimerRef.current !== null ||
        liveRef.current.symphonyAnimating
      ) {
        return;
      }
      const floor = getLighthouseFloor(liveRef.current.floorId);
      const chatBeats = floor.npcChatBeats?.[actorId];
      if (!chatBeats || chatBeats.length === 0) return;

      if (cinematicCutsceneTimerRef.current !== null) {
        window.clearTimeout(cinematicCutsceneTimerRef.current);
        cinematicCutsceneTimerRef.current = null;
        if (pendingCinematicCutsceneRef.current) {
          queuedPostMinigameCutsceneRef.current = pendingCinematicCutsceneRef.current;
          pendingCinematicCutsceneRef.current = null;
        }
        setCinematicTransitionPending(false);
      }

      clearAllWalkInputs();
      const s = liveRef.current;
      s.walkTargetX = null;
      s.pendingNpcId = null;
      s.playerWalking = false;
      const actor = s.actors.find((a) => a.id === actorId);
      if (actor) {
        s.playerFacing = actor.x >= s.playerX ? 'right' : 'left';
      }

      setCutsceneOrigin('npc');
      setActiveBeats(chatBeats);
      setBeatIndex(0);
      setTypedChars(getInitialTypedChars(chatBeats[0]?.text.length ?? 0));
      setStageMode('cutscene');
      applyBeatChoreography(chatBeats[0]);
    },
    [applyBeatChoreography, clearAllWalkInputs]
  );

  // ---- Cinematic Physical Mechanism Triggers (Strict One-Shot Lock: 3F Bronze Clutch & 4F Fresnel Shutter) ----
  const triggerClockworkClutchCinematic = useCallback((): boolean => {
    const s = liveRef.current;
    if (gearClutchEngagedRef.current || s.gearClutchProgress >= 0.92) {
      gearClutchEngagedRef.current = true;
      setGearClutchEngaged(true);
      s.gearClutchProgress = Math.max(s.gearClutchProgress, 1);
      return false;
    }
    gearClutchEngagedRef.current = true;
    setGearClutchEngaged(true);
    s.gearClutchProgress = 0;
    triggerCinematicShot(s.cinematicCam, {
      shotKey: 'lighthouse_gear_clutch',
      focusX: 324,
      focusY: 168,
      zoom: 1.68,
      durationSec: 2.8,
      shakeAmp: 3.6,
      caption: '「铮——轰隆！百年铜齿轰然咬合，404° 逆潮盘现世，走私印戒自齿缝震落！」',
      accentHex: '#fbbf24',
    });
    return true;
  }, []);

  const triggerFresnelBeaconCinematic = useCallback((): boolean => {
    const s = liveRef.current;
    if (
      beaconShutterOpenRef.current ||
      fresnelCompletedRef.current ||
      s.beaconIgniteProgress >= 0.92
    ) {
      beaconShutterOpenRef.current = true;
      setBeaconShutterOpen(true);
      s.beaconIgniteProgress = Math.max(s.beaconIgniteProgress, 1);
      return false;
    }
    beaconShutterOpenRef.current = true;
    setBeaconShutterOpen(true);
    s.beaconIgniteProgress = 0;
    triggerCinematicShot(s.cinematicCam, {
      shotKey: 'lighthouse_fresnel_shutter',
      focusX: 320,
      focusY: 152,
      zoom: 1.62,
      durationSec: 2.9,
      shakeAmp: 2.8,
      caption: '「嗡——404° 菲涅耳三棱镜轰然聚束，逆光巨柱瞬间劈开二十八年海雾裂隙！」',
      accentHex: '#38bdf8',
    });
    return true;
  }, []);

  const handlePullGearClutchLever = useCallback(() => {
    if (
      stageModeRef.current !== 'explore' ||
      modalOpenRef.current ||
      cinematicCutsceneTimerRef.current !== null ||
      liveRef.current.floorId !== 'clockwork'
    ) {
      return;
    }
    const s = liveRef.current;
    s.walkTargetX = null;
    s.pendingClueId = null;
    s.pendingPrism = false;
    s.pendingNpcId = null;
    s.pendingStairs = null;
    s.pendingLever = null;
    s.pendingTabooTrap = null;
    s.playerWalking = false;
    s.playerFacing = 452 >= s.playerX ? 'right' : 'left';

    if (!foundCluesRef.current.includes('counterweight_pin')) {
      if (!mutedRef.current) horrorAudio.playMetalClank();
      pushToast(
        '青铜离合闸杆被卡死的配重机括死死别住了——请先点击三楼左侧「卡死的青铜配重机括」完成钟摆稳频校准，青铜离合闸自会应声咬合锁死！',
        'info',
        3800
      );
      return;
    }

    if (
      gearClutchEngagedRef.current ||
      s.gearClutchProgress >= 0.92
    ) {
      if (!mutedRef.current) horrorAudio.playMetalClank();
      pushToast(
        '青铜离合闸杆已永久咬合锁死，百年铜齿正以 60-BPM 稳定飞转。',
        'good',
        2800
      );
      return;
    }

    s.playerHopTimer = 0.24;
    s.playerHopDuration = 0.24;

    if (!mutedRef.current) {
      horrorAudio.playLeverPull();
      horrorAudio.playHeavyStoneSlide(1.9);
      horrorAudio.playMetalClank();
    }
    koiRef.current?.burst(452 / LIGHTHOUSE_W, 0.52, '#fbbf24', { count: 28, speed: 140 });
    triggerClockworkClutchCinematic();
    pushToast(
      '已扳下青铜离合闸杆！百年铜齿咬合，底盘 404° 逆潮刻盘寒光乍现！',
      'starlight',
      3800
    );
  }, [pushToast, triggerClockworkClutchCinematic]);

  const handlePullFresnelShutterLever = useCallback(() => {
    if (
      stageModeRef.current !== 'explore' ||
      modalOpenRef.current ||
      cinematicCutsceneTimerRef.current !== null ||
      liveRef.current.floorId !== 'lantern_deck'
    ) {
      return;
    }
    const s = liveRef.current;
    s.walkTargetX = null;
    s.pendingClueId = null;
    s.pendingPrism = false;
    s.pendingNpcId = null;
    s.pendingStairs = null;
    s.pendingLever = null;
    s.pendingTabooTrap = null;
    s.playerWalking = false;
    s.playerFacing = 374 >= s.playerX ? 'right' : 'left';

    if (!fresnelCompletedRef.current) {
      if (!mutedRef.current) horrorAudio.playMetalClank();
      pushToast(
        foundCluesRef.current.length < LIGHTHOUSE_CLUES.length
          ? '老船长白帆：「光闸锁销连着主棱镜——得先凑齐一至三楼全部案卷铁证，校准菲涅尔三棱镜后才能拉开！」'
          : '老船长白帆：「别急着拉光闸！先点击中央的菲涅尔水晶主棱镜完成聚光校准，光闸自会应声而开！」',
        'info',
        3800
      );
      return;
    }

    if (
      beaconShutterOpenRef.current ||
      s.beaconIgniteProgress >= 0.92
    ) {
      if (!mutedRef.current) horrorAudio.playGlassChime();
      pushToast(
        '菲涅尔青铜光闸已永久敞开，404° 逆光主束正持续刺穿海雾！',
        'good',
        2800
      );
      return;
    }

    s.playerHopTimer = 0.24;
    s.playerHopDuration = 0.24;

    if (!mutedRef.current) {
      horrorAudio.playLeverPull();
      horrorAudio.playGlassChime();
    }
    koiRef.current?.burst(0.5, 0.42, '#38bdf8', { count: 32, speed: 150 });
    triggerFresnelBeaconCinematic();
    pushToast(
      '已拉起菲涅耳光闸！双叶青铜光闸轰然敞开，404° 逆光撕开沉海雾隙！',
      'starlight',
      3800
    );
  }, [pushToast, triggerFresnelBeaconCinematic]);

  const handleInspectTabooTrap = useCallback(
    (trapId: 'lighthouse_sea_hatch' | 'lighthouse_gear_crush') => {
      if (stageModeRef.current !== 'explore' || modalOpenRef.current) return;
      const s = liveRef.current;
      s.walkTargetX = null;
      s.pendingClueId = null;
      s.pendingPrism = false;
      s.pendingNpcId = null;
      s.pendingStairs = null;
      s.pendingLever = null;
      s.pendingTabooTrap = null;
      clearAllWalkInputs();
      s.playerWalking = false;

      if (trapId === 'lighthouse_sea_hatch') {
        s.playerFacing = 126 >= s.playerX ? 'right' : 'left';
        if (!fresnelCompletedRef.current) {
          if (cinematicCutsceneTimerRef.current !== null) {
            window.clearTimeout(cinematicCutsceneTimerRef.current);
            cinematicCutsceneTimerRef.current = null;
            if (pendingCinematicCutsceneRef.current) {
              queuedPostMinigameCutsceneRef.current = pendingCinematicCutsceneRef.current;
              pendingCinematicCutsceneRef.current = null;
            }
            setCinematicTransitionPending(false);
          }
          cancelCinematicShot(s.cinematicCam);
          backlog.pushEntry({
            speaker: '禁忌记录',
            text: '触发 16+ 禁忌死局：迎海泄水铁门渗雾吞噬，时光回溯。',
            chapter: '1F · 起居室',
            tag: 'system',
          });
          setActiveDeathId('lighthouse_sea_hatch');
        } else {
          if (!mutedRef.current) horrorAudio.playMetalClank();
          pushToast(
            '星光主灯已驱散雾潮，迎海泄水铁门已被死死闩牢，不再渗出黑雾。',
            'good',
            3200
          );
        }
        return;
      }

      if (trapId === 'lighthouse_gear_crush') {
        s.playerFacing = 356 >= s.playerX ? 'right' : 'left';
        const counterweightFixed =
          gearClutchEngagedRef.current ||
          foundCluesRef.current.includes('counterweight_pin');
        if (!counterweightFixed) {
          if (cinematicCutsceneTimerRef.current !== null) {
            window.clearTimeout(cinematicCutsceneTimerRef.current);
            cinematicCutsceneTimerRef.current = null;
            if (pendingCinematicCutsceneRef.current) {
              queuedPostMinigameCutsceneRef.current = pendingCinematicCutsceneRef.current;
              pendingCinematicCutsceneRef.current = null;
            }
            setCinematicTransitionPending(false);
          }
          cancelCinematicShot(s.cinematicCam);
          backlog.pushEntry({
            speaker: '禁忌记录',
            text: '触发 16+ 禁忌死局：机械层暗齿槽失控绞杀，时光回溯。',
            chapter: '3F · 机械层',
            tag: 'system',
          });
          setActiveDeathId('lighthouse_gear_crush');
        } else {
          if (!mutedRef.current) horrorAudio.playMetalClank();
          pushToast(
            '青铜安全离合闸已锁定，暗齿槽护板闭合，已安全解除绞杀风险。',
            'good',
            3200
          );
        }
      }
    },
    [backlog.pushEntry, clearAllWalkInputs, pushToast]
  );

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

  const launchClockworkPost = useCallback(() => {
    clearAllWalkInputs();
    setActiveClueId('counterweight_pin');
    setCutsceneOrigin('clockwork_post');
    setActiveBeats(CLOCKWORK_POST_MINIGAME_BEATS);
    setBeatIndex(0);
    setTypedChars(getInitialTypedChars(CLOCKWORK_POST_MINIGAME_BEATS[0]?.text.length ?? 0));
    setStageMode('cutscene');
    applyBeatChoreography(CLOCKWORK_POST_MINIGAME_BEATS[0]);
  }, [applyBeatChoreography, clearAllWalkInputs]);

  const launchFinaleCutscene = useCallback(() => {
    clearAllWalkInputs();
    setCutsceneOrigin('finale');
    setActiveBeats(LIGHTHOUSE_FINALE_BEATS);
    setBeatIndex(0);
    setTypedChars(getInitialTypedChars(LIGHTHOUSE_FINALE_BEATS[0]?.text.length ?? 0));
    setStageMode('cutscene');
    applyBeatChoreography(LIGHTHOUSE_FINALE_BEATS[0]);
  }, [applyBeatChoreography, clearAllWalkInputs]);

  // Flush any post-minigame cutscene that fired while a modal was temporarily open
  useEffect(() => {
    if (
      phase !== 'playing' ||
      stageMode !== 'explore' ||
      modalOpenRef.current ||
      finaleTimerRef.current !== null ||
      liveRef.current.symphonyAnimating ||
      hasFreshExternalDialog() ||
      !queuedPostMinigameCutsceneRef.current
    ) {
      return;
    }
    const queued = queuedPostMinigameCutsceneRef.current;
    queuedPostMinigameCutsceneRef.current = null;
    if (queued === 'clockwork_post') {
      launchClockworkPost();
    } else if (queued === 'finale') {
      launchFinaleCutscene();
    }
  }, [
    phase,
    stageMode,
    showNotebook,
    showBacklog,
    exitConfirmOpen,
    mobileMenuOpen,
    activeMinigame,
    activeDeathId,
    hasFreshExternalDialog,
    launchClockworkPost,
    launchFinaleCutscene,
  ]);

  // ---- Interactive Mini-Game Completion & Close Handlers ----
  const handleMinigameComplete = useCallback(
    (completedGameId: MysteryMinigameId) => {
      setActiveMinigame(null);

      if (completedGameId === 'lighthouse_clockwork') {
        // Fix spinning gears on-canvas immediately (`counterweightFixed = true`)!
        if (!foundCluesRef.current.includes('counterweight_pin')) {
          const nextFound = [...foundCluesRef.current, 'counterweight_pin'];
          foundCluesRef.current = nextFound;
          setFoundClues(nextFound);
          setSave(recordLighthouseClueFound('counterweight_pin'));
          const pinDef = LIGHTHOUSE_CLUES.find((c) => c.id === 'counterweight_pin');
          if (pinDef) {
            backlog.pushEntry({
              speaker: '海难案卷证物',
              text: `收录证物【${pinDef.notebookTitle}】：${pinDef.notebookSummary}`,
              chapter: '3F · 机械层',
              tag: 'clue',
            });
          }
        }

        if (!mutedRef.current) {
          horrorAudio.playLeverPull();
          horrorAudio.playHeavyStoneSlide(1.9);
          horrorAudio.playMetalClank();
          soundEngine.playSecretUnlock();
        }
        koiRef.current?.burst(0.32, 0.48, '#fbbf24', { count: 30, speed: 145 });
        const playedShot = triggerClockworkClutchCinematic();
        pushToast(
          '百年铜齿校准恢复！黑潮印戒震落，404° 逆潮刻盘与深海风暴骤然苏醒！',
          'starlight',
          4200
        );

        // Delay cutscene speech bubble until the 2.8s zoomed cinematic reveal finishes so they never collide!
        if (cinematicCutsceneTimerRef.current !== null) {
          window.clearTimeout(cinematicCutsceneTimerRef.current);
          cinematicCutsceneTimerRef.current = null;
        }
        if (playedShot) {
          pendingCinematicCutsceneRef.current = 'clockwork_post';
          setCinematicTransitionPending(true);
          cinematicCutsceneTimerRef.current = window.setTimeout(() => {
            cinematicCutsceneTimerRef.current = null;
            pendingCinematicCutsceneRef.current = null;
            setCinematicTransitionPending(false);
            if (phaseRef.current !== 'playing') {
              return;
            }
            if (
              modalOpenRef.current ||
              stageModeRef.current === 'cutscene' ||
              hasFreshExternalDialog()
            ) {
              queuedPostMinigameCutsceneRef.current = 'clockwork_post';
              return;
            }
            launchClockworkPost();
          }, 2650);
        } else {
          pendingCinematicCutsceneRef.current = null;
          setCinematicTransitionPending(false);
          if (hasFreshExternalDialog()) {
            queuedPostMinigameCutsceneRef.current = 'clockwork_post';
          } else {
            launchClockworkPost();
          }
        }
        return;
      }

      if (completedGameId === 'lighthouse_fresnel') {
        const playedShot = triggerFresnelBeaconCinematic();
        setFresnelCompleted(true);
        fresnelCompletedRef.current = true;
        if (!mutedRef.current) {
          horrorAudio.playLeverPull();
          horrorAudio.playGlassChime();
          soundEngine.playSecretUnlock();
        }
        koiRef.current?.burst(0.5, 0.36, '#67e8f9', { count: 36, speed: 155 });
        pushToast(
          '404° 菲涅尔三棱镜聚光成功！阴阳双界「短·短·长」归航雾笛齐鸣！',
          'starlight',
          4500
        );
        backlog.pushEntry({
          speaker: '星穹灯台聚光',
          text: '404° 菲涅尔三棱镜聚光成功，阴阳双界「短·短·长」归航雾笛齐鸣！',
          chapter: '4F · 星穹灯台',
          tag: 'system',
        });

        // Delay Act 5 cutscene speech bubble until the 2.9s zoomed Fresnel reveal settles!
        if (cinematicCutsceneTimerRef.current !== null) {
          window.clearTimeout(cinematicCutsceneTimerRef.current);
          cinematicCutsceneTimerRef.current = null;
        }
        if (playedShot) {
          pendingCinematicCutsceneRef.current = 'finale';
          setCinematicTransitionPending(true);
          cinematicCutsceneTimerRef.current = window.setTimeout(() => {
            cinematicCutsceneTimerRef.current = null;
            pendingCinematicCutsceneRef.current = null;
            setCinematicTransitionPending(false);
            if (phaseRef.current !== 'playing') {
              return;
            }
            if (
              modalOpenRef.current ||
              stageModeRef.current === 'cutscene' ||
              hasFreshExternalDialog()
            ) {
              queuedPostMinigameCutsceneRef.current = 'finale';
              return;
            }
            launchFinaleCutscene();
          }, 2750);
        } else {
          pendingCinematicCutsceneRef.current = null;
          setCinematicTransitionPending(false);
          if (hasFreshExternalDialog()) {
            queuedPostMinigameCutsceneRef.current = 'finale';
          } else {
            launchFinaleCutscene();
          }
        }
      }
    },
    [
      backlog.pushEntry,
      hasFreshExternalDialog,
      launchClockworkPost,
      launchFinaleCutscene,
      pushToast,
      triggerClockworkClutchCinematic,
      triggerFresnelBeaconCinematic,
    ]
  );

  const handleMinigameClose = useCallback(() => {
    setActiveMinigame(null);
    setStageMode('explore');
    applyBeatChoreography(null);
    pushToast('已暂离机关，随时可再次点击校准继续剧情。', 'info', 2600);
  }, [applyBeatChoreography, pushToast]);

  // ---- Advance Current Beat ----
  const fullBeatText = currentBeat?.text ?? '';
  const isTypewriterDone = typedChars >= fullBeatText.length;

  const advanceBeat = useCallback(() => {
    if (phaseRef.current !== 'playing' || stageModeRef.current !== 'cutscene') return;
    if (modalOpenRef.current) return;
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

    // Current cutscene completed
    applyBeatChoreography(null);

    // Trigger Mini-Game ① (`lighthouse_clockwork`) right after pre-game tension beats
    if (cutsceneOrigin === 'clockwork_pre') {
      cancelCinematicShot(liveRef.current.cinematicCam);
      setStageMode('explore');
      setActiveMinigame('lighthouse_clockwork');
      return;
    }

    // After Act 3 bombshell cutscene finishes
    if (cutsceneOrigin === 'clockwork_post') {
      setActiveClueId(null);
      setStageMode('explore');
      if (foundCluesRef.current.length >= LIGHTHOUSE_CLUES.length) {
        pushToast(
          '全部证物与铜齿校准已完备！速登四楼「星穹菲涅尔灯台」聚光鸣笛！',
          'starlight',
          4600
        );
      } else {
        pushToast(
          '断翅与走私印戒真相揭晓！快去左侧敲响「共鸣海雾音叉」重启雾笛！',
          'good',
          4000
        );
      }
      return;
    }

    // Trigger Mini-Game ② (`lighthouse_fresnel`) right after storm-peak beats
    if (cutsceneOrigin === 'fresnel_pre') {
      cancelCinematicShot(liveRef.current.cinematicCam);
      setStageMode('explore');
      setActiveMinigame('lighthouse_fresnel');
      return;
    }

    if (cutsceneOrigin === 'clue' && activeClueId) {
      const clueDef = LIGHTHOUSE_CLUES.find((c) => c.id === activeClueId);
      const isNewlyFound = !foundCluesRef.current.includes(activeClueId);
      if (isNewlyFound) {
        const nextFound = [...foundCluesRef.current, activeClueId];
        foundCluesRef.current = nextFound;
        setFoundClues(nextFound);
        setSave(recordLighthouseClueFound(activeClueId));

        if (clueDef) {
          backlog.pushEntry({
            speaker: '海难案卷证物',
            text: `收录证物【${clueDef.notebookTitle}】：${clueDef.notebookSummary}`,
            chapter: `${currentFloor.floorNumber}F · ${currentFloor.name}`,
            tag: 'clue',
          });
        }
        if (nextFound.length >= LIGHTHOUSE_CLUES.length) {
          pushToast(
            '第 4/5 幕开启！速登四楼「星穹菲涅尔灯台」启动三棱镜聚光与归航雾笛！',
            'starlight',
            4600
          );
          koiRef.current?.burst(0.5, 0.35, '#67e8f9', { count: 26, speed: 130 });
        } else if (clueDef) {
          pushToast(
            `已收录案卷证物：${clueDef.notebookTitle}`,
            'good',
            3400
          );
        }
      }
      setActiveClueId(null);
      setStageMode('explore');
      return;
    }

    if (cutsceneOrigin === 'finale') {
      setStageMode('explore');
      finalizeStarlightEnding();
      return;
    }

    setStageMode('explore');
  }, [
    activeBeats,
    activeClueId,
    applyBeatChoreography,
    backlog.pushEntry,
    beatIndex,
    currentBeat,
    currentFloor,
    cutsceneOrigin,
    finalizeStarlightEnding,
    fullBeatText.length,
    isTypewriterDone,
    pushToast,
  ]);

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

  // ---- Auto-Record Active Dialogue Beats into Story Backlog ----
  useEffect(() => {
    if (phase !== 'playing' || stageMode !== 'cutscene' || !currentBeat) return;
    const isPlayer = currentBeat.speakerId === 'player';
    const isNarrator = currentBeat.speakerId === 'narrator';
    backlog.pushEntry({
      speaker: isPlayer ? playerDisplayName : (currentBeat.speakerName || '旁白'),
      speakerId: isPlayer ? resolvePlayerPortraitSpeakerId(character.species) : isNarrator ? undefined : currentBeat.speakerId,
      text: currentBeat.text,
      chapter: `${currentFloor.floorNumber}F · ${currentFloor.name}`,
      tag: 'dialogue',
    });
  }, [phase, stageMode, currentBeat, currentFloor, playerDisplayName, character.species, backlog.pushEntry]);

  // Pause held walk keys & touch D-pad inputs when leaving explore mode or opening any modal/exit-confirm overlay
  useEffect(() => {
    if (
      stageMode === 'explore' &&
      !showNotebook &&
      !showBacklog &&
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
    showNotebook,
    showBacklog,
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
        return;
      }
      if (
        phaseRef.current === 'playing' &&
        stageModeRef.current === 'explore' &&
        !modalOpenRef.current &&
        finaleTimerRef.current === null &&
        !liveRef.current.symphonyAnimating &&
        queuedPostMinigameCutsceneRef.current
      ) {
        const queued = queuedPostMinigameCutsceneRef.current;
        queuedPostMinigameCutsceneRef.current = null;
        if (queued === 'clockwork_post') {
          launchClockworkPost();
        } else if (queued === 'finale') {
          launchFinaleCutscene();
        }
      }
    });
  }, [clearAllWalkInputs, hasCachedExternalDialog, launchClockworkPost, launchFinaleCutscene]);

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
          activeDeathIdRef.current !== null ||
          (phaseRef.current === 'playing' &&
            (finaleTimerRef.current !== null || liveRef.current.symphonyAnimating))
        ) {
          return;
        }
        if (activeMinigameRef.current !== null) return;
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
          handleExitLighthouse();
          return;
        }
        return;
      }

      if (phaseRef.current !== 'playing') return;

      // Never intercept keys while death modal, interactive mini-game, or finale is active!
      if (
        activeDeathIdRef.current ||
        activeMinigameRef.current ||
        finaleTimerRef.current !== null ||
        liveRef.current.symphonyAnimating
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
        (e.key === 'h' || e.key === 'H')
      ) {
        if (modalOpenRef.current) return;
        e.preventDefault();
        toolsMenuRef.current?.removeAttribute('open');
        handleRequestPuzzleHint();
        return;
      }

      if (
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        (e.key === 'l' || e.key === 'L')
      ) {
        if (showNotebook || mobileMenuOpen) return;
        e.preventDefault();
        toolsMenuRef.current?.removeAttribute('open');
        setShowBacklog((v) => !v);
        return;
      }

      if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key === 'Tab') {
        if (showNotebook || mobileMenuOpen || showBacklog) return;
        e.preventDefault();
        if (e.repeat) return;
        toolsMenuRef.current?.removeAttribute('open');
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

      if (cinematicCutsceneTimerRef.current !== null) {
        if (
          e.key === 'e' ||
          e.key === 'E' ||
          e.key === ' ' ||
          e.key === 'Enter' ||
          e.key === 'w' ||
          e.key === 'W' ||
          e.key === 's' ||
          e.key === 'S' ||
          e.key === 'ArrowUp' ||
          e.key === 'ArrowDown'
        ) {
          e.preventDefault();
        }
        return;
      }

      const s = liveRef.current;
      const floor = getLighthouseFloor(s.floorId);

      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        blurFocusedHudControl();
        kbLeftKeysRef.current.add(e.key.toLowerCase());
        syncWalkInputs();
        s.walkTargetX = null;
        s.pendingClueId = null;
        s.pendingPrism = false;
        s.pendingNpcId = null;
        s.pendingStairs = null;
        s.pendingLever = null;
        s.pendingTabooTrap = null;
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        blurFocusedHudControl();
        kbRightKeysRef.current.add(e.key.toLowerCase());
        syncWalkInputs();
        s.walkTargetX = null;
        s.pendingClueId = null;
        s.pendingPrism = false;
        s.pendingNpcId = null;
        s.pendingStairs = null;
        s.pendingLever = null;
        s.pendingTabooTrap = null;
      } else if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') {
        blurFocusedHudControl();
        if (floor.hasStairsUp) {
          e.preventDefault();
          if (e.repeat) return;
          handleClimbStairs('up');
        }
      } else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') {
        blurFocusedHudControl();
        if (floor.hasStairsDown) {
          e.preventDefault();
          if (e.repeat) return;
          handleClimbStairs('down');
        }
      } else if (e.key === 'e' || e.key === 'E' || e.key === ' ' || e.key === 'Enter') {
        const blurredHud = e.key === ' ' ? blurFocusedHudControl() : false;
        if ((e.key === ' ' || e.key === 'Enter') && inInteractiveControl && !blurredHud) {
          return;
        }
        e.preventDefault();
        if (e.repeat) return;
        if (floor.hasStairsUp && s.playerX >= STAIRS_UP_X - 58) {
          handleClimbStairs('up');
          return;
        }
        if (floor.hasStairsDown && s.playerX <= STAIRS_DOWN_X + 58) {
          handleClimbStairs('down');
          return;
        }
        if (s.floorId === 'lantern_deck' && Math.abs(s.playerX - PRISM_LENS_HOTSPOT.x) <= 84) {
          startPrismInteraction();
          return;
        }
        const clues = getLighthouseFloorClues(s.floorId);
        if (s.nearbyHotspotId) {
          const clue = clues.find((c) => c.id === s.nearbyHotspotId);
          if (clue) {
            startClueCutscene(clue);
            return;
          }
        }
        // Auto-walk to nearest uninspected clue on current floor
        const uninspected = clues.filter((c) => !foundCluesRef.current.includes(c.id));
        if (uninspected.length > 0) {
          const getClueCenterX = (c: LighthouseClueDef) => {
            const box = LIGHTHOUSE_PROP_HITBOXES[c.id];
            return box ? box.x + box.w / 2 : c.x;
          };
          const nearest = uninspected.reduce((best, cur) =>
            Math.abs(getClueCenterX(cur) - s.playerX) <
            Math.abs(getClueCenterX(best) - s.playerX)
              ? cur
              : best
          );
          s.walkTargetX = Math.max(82, Math.min(558, Math.round(getClueCenterX(nearest))));
          s.pendingClueId = nearest.id;
        } else if (s.floorId === 'lantern_deck') {
          s.walkTargetX = PRISM_LENS_HOTSPOT.x;
          s.pendingPrism = true;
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
    advanceBeat,
    blurFocusedHudControl,
    clearAllWalkInputs,
    clearTimers,
    exitConfirmOpen,
    handleClimbStairs,
    handleConfirmReturnToLobby,
    handleExitLighthouse,
    handleRequestExitConfirm,
    handleRequestPuzzleHint,
    hasFreshExternalDialog,
    mobileMenuOpen,
    showBacklog,
    showNotebook,
    startClueCutscene,
    startPrismInteraction,
    syncWalkInputs,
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
      const floor = getLighthouseFloor(s.floorId);
      const clues = getLighthouseFloorClues(s.floorId);

      // 1. Update player movement & hop arc
      let moveDir = 0;
      if (
        stageModeRef.current === 'explore' &&
        !modalOpenRef.current &&
        !s.symphonyAnimating
      ) {
        if (s.keyLeft) moveDir -= 1;
        if (s.keyRight) moveDir += 1;
      }

      if (moveDir !== 0) {
        s.playerX = Math.max(66, Math.min(574, s.playerX + moveDir * 172 * dt));
        s.playerFacing = moveDir < 0 ? 'left' : 'right';
        s.playerWalking = true;
      } else if (s.walkTargetX !== null && !modalOpenRef.current) {
        const diff = s.walkTargetX - s.playerX;
        if (Math.abs(diff) <= 6) {
          s.playerX = s.walkTargetX;
          s.walkTargetX = null;
          s.playerWalking = false;

          if (stageModeRef.current === 'explore') {
            if (s.pendingStairs) {
              const dir = s.pendingStairs;
              s.pendingStairs = null;
              handleClimbStairs(dir);
            } else if (s.pendingTabooTrap) {
              const trap = s.pendingTabooTrap;
              s.pendingTabooTrap = null;
              handleInspectTabooTrap(trap);
            } else if (s.pendingLever) {
              const lever = s.pendingLever;
              s.pendingLever = null;
              if (lever === 'gear_clutch') {
                handlePullGearClutchLever();
              } else {
                handlePullFresnelShutterLever();
              }
            } else if (s.pendingPrism) {
              s.pendingPrism = false;
              startPrismInteraction();
            } else if (s.pendingClueId) {
              const targetClue = clues.find((c) => c.id === s.pendingClueId);
              s.pendingClueId = null;
              if (targetClue) startClueCutscene(targetClue);
            } else if (s.pendingNpcId) {
              const npcId = s.pendingNpcId;
              s.pendingNpcId = null;
              startNpcChat(npcId);
            }
          }
        } else {
          const step = Math.sign(diff) * Math.min(Math.abs(diff), 186 * dt);
          s.playerX = Math.max(66, Math.min(574, s.playerX + step));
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
          ? Math.sin(
              (1 - s.playerHopTimer / Math.max(0.01, s.playerHopDuration)) * Math.PI
            ) * 14
          : 0;

      // 2. Smoothly animate cast actors
      for (const a of s.actors) {
        const dx = a.targetX - a.x;
        if (Math.abs(dx) > 1.5) {
          const step = Math.sign(dx) * Math.min(Math.abs(dx), 132 * dt);
          a.x += step;
          a.facing = dx >= 0 ? 'right' : 'left';
          a.walking = true;
        } else {
          a.x = a.targetX;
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
      if (stageModeRef.current === 'explore' && !modalOpenRef.current) {
        let bestDist = 76;
        for (const c of clues) {
          const box = LIGHTHOUSE_PROP_HITBOXES[c.id];
          const cx = box ? box.x + box.w / 2 : c.x;
          const d = Math.abs(s.playerX - cx);
          if (d < bestDist) {
            bestDist = d;
            closestId = c.id;
          }
        }
        if (
          s.floorId === 'lantern_deck' &&
          Math.abs(s.playerX - PRISM_LENS_HOTSPOT.x) < 86
        ) {
          closestId = PRISM_LENS_HOTSPOT.id;
        }
      }
      if (closestId !== s.nearbyHotspotId) {
        s.nearbyHotspotId = closestId;
        setNearbyHotspotId(closestId);
      }

      // 4. Symphony Finale Light Beam Crescendo + Cinematic Close-Up Camera & Mechanisms
      if (
        s.symphonyAnimating ||
        s.stageCue === 'starlight_symphony' ||
        fresnelCompletedRef.current
      ) {
        s.symphonyProgress = Math.min(1, s.symphonyProgress + dt * 0.65);
      }
      stepCinematicCamera(s.cinematicCam, dt);
      // Progressive supernatural beacon escalation: 0 (peaceful misty blood-free Act 1) -> 0.25 -> 0.55 -> 0.88 (404° prism storm)
      const cluesCount = foundCluesRef.current.length;
      const clockworkAwakened =
        gearClutchEngagedRef.current ||
        foundCluesRef.current.includes('counterweight_pin');
      const prismAwakened =
        beaconShutterOpenRef.current ||
        fresnelCompletedRef.current ||
        (s.floorId === 'lantern_deck' && cluesCount >= LIGHTHOUSE_CLUES.length);
      let targetHorror = 0;
      if (s.symphonyAnimating) {
        targetHorror = 0;
      } else if (prismAwakened) {
        targetHorror = 0.88;
      } else if (clockworkAwakened || (s.floorId === 'clockwork' && cluesCount >= 3)) {
        targetHorror = 0.55;
      } else if (cluesCount >= 1 || s.floorId !== 'watchroom') {
        targetHorror = cluesCount >= 2 ? 0.35 : 0.25;
      }
      const hStep = Math.min(0.05, dt) * 0.55;
      if (s.horrorIntensity < targetHorror) {
        s.horrorIntensity = Math.min(targetHorror, s.horrorIntensity + hStep);
      } else if (s.horrorIntensity > targetHorror) {
        s.horrorIntensity = Math.max(targetHorror, s.horrorIntensity - hStep);
      }
      s.gearClutchProgress = approachMechanismProgress(
        s.gearClutchProgress,
        gearClutchEngagedRef.current ||
          foundCluesRef.current.includes('counterweight_pin'),
        dt,
        0.56
      );
      s.beaconIgniteProgress = approachMechanismProgress(
        s.beaconIgniteProgress,
        beaconShutterOpenRef.current ||
          fresnelCompletedRef.current ||
          s.symphonyAnimating,
        dt,
        0.52
      );

      // 5. Render crisp 2x DPR 640x360 pixel canvas (zero shadowBlur!)
      const drawStage = () => {
        const canvas = canvasRef.current;
        if (!canvas || canvas.width <= 0 || canvas.height <= 0) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.save();
        try {
          ctx.scale(2, 2);
          ctx.imageSmoothingEnabled = false;

          const visibleActors: LighthouseRenderActor[] = s.actors.filter(
            (a) => a.visible
          );
          const curBeat = activeBeatsRef.current[beatIndexRef.current];
          const isPlayerSpeaking =
            stageModeRef.current === 'cutscene' &&
            Boolean(curBeat && curBeat.speakerId === 'player');

          const isExplore =
            stageModeRef.current === 'explore' && !modalOpenRef.current;
          const allFound = foundCluesRef.current.length >= LIGHTHOUSE_CLUES.length;

          const renderClues: LighthouseRenderClue[] = clues.map((c) => {
            const box = LIGHTHOUSE_PROP_HITBOXES[c.id] ?? {
              x: c.x - c.w / 2,
              y: c.y - c.h / 2,
              w: c.w,
              h: c.h,
            };
            return {
              id: c.id,
              x: box.x,
              y: box.y,
              w: box.w,
              h: box.h,
              emoji: c.requiresMinigame ? '◆' : '✦',
              label: c.label,
              inspected: foundCluesRef.current.includes(c.id),
            };
          });

          const isCounterweightFixed =
            gearClutchEngagedRef.current ||
            foundCluesRef.current.includes('counterweight_pin');

          if (s.floorId === 'watchroom' && !fresnelCompletedRef.current) {
            const hatchBox = LIGHTHOUSE_PROP_HITBOXES.lighthouse_sea_hatch;
            renderClues.push({
              id: 'lighthouse_sea_hatch',
              x: hatchBox.x,
              y: hatchBox.y,
              w: hatchBox.w,
              h: hatchBox.h,
              emoji:'◆',
              label: '迎海泄水铁门',
              inspected: false,
              isTabooTrap: true,
            });
          }

          if (s.floorId === 'clockwork') {
            const clutchBox = LIGHTHOUSE_PROP_HITBOXES.gear_clutch_lever;
            renderClues.push({
              id: 'gear_clutch_lever',
              x: clutchBox.x,
              y: clutchBox.y,
              w: clutchBox.w,
              h: clutchBox.h,
              emoji:'◆',
              label: '青铜离合闸杆',
              inspected: gearClutchEngagedRef.current,
              isMechanismLever: true,
            });
            if (!isCounterweightFixed) {
              const crushBox = LIGHTHOUSE_PROP_HITBOXES.lighthouse_gear_crush;
              renderClues.push({
                id: 'lighthouse_gear_crush',
                x: crushBox.x,
                y: crushBox.y,
                w: crushBox.w,
                h: crushBox.h,
                emoji:'◆',
                label: '卡死暗齿槽',
                inspected: false,
                isTabooTrap: true,
              });
            }
          }

          if (s.floorId === 'lantern_deck') {
            const prismBox = LIGHTHOUSE_PROP_HITBOXES.starlight_prism_lens;
            renderClues.push({
              id: PRISM_LENS_HOTSPOT.id,
              x: prismBox.x,
              y: prismBox.y,
              w: prismBox.w,
              h: prismBox.h,
              emoji: allFound ? '★' : '✦',
              label: allFound
                ? PRISM_LENS_HOTSPOT.labelReady
                : PRISM_LENS_HOTSPOT.labelWaiting,
              inspected: false,
              isFinaleTrigger: true,
              finaleReady: allFound,
            });
            const shutterBox = LIGHTHOUSE_PROP_HITBOXES.fresnel_shutter_lever;
            renderClues.push({
              id: 'fresnel_shutter_lever',
              x: shutterBox.x,
              y: shutterBox.y,
              w: shutterBox.w,
              h: shutterBox.h,
              emoji:'◆',
              label: '菲涅耳光闸拉杆',
              inspected: beaconShutterOpenRef.current,
              isMechanismLever: true,
            });
          }

          const downFloor = getAdjacentFloorId(s.floorId, 'down');
          const upFloor = getAdjacentFloorId(s.floorId, 'up');

          const nextObj = resolveNextLighthouseObjective(
            foundCluesRef.current,
            fresnelCompletedRef.current
          );
          const doorSide = nextObj
            ? computeLinearDoorDirection(
                FLOOR_ORDER,
                s.floorId,
                nextObj.floorId,
                true
              )
            : null;
          const strongPulse = now < hintPulseUntilRef.current;
          const wayfinderActive =
            isExplore &&
            !s.symphonyAnimating &&
            !s.cinematicCam.active &&
            (showWayfinderRef.current || strongPulse);

          const renderState: LighthouseRenderState = {
            floorId: s.floorId,
            time: tSec,
            playerX: s.playerX,
            facing: s.playerFacing,
            walking: s.playerWalking,
            playerHopY,
            playerSpeaking: isPlayerSpeaking,
            playerName: playerDisplayName,
            character: characterRef.current,
            actors: visibleActors,
            clues: renderClues,
            showInteractiveMarkers:
              isExplore && !s.symphonyAnimating && !s.cinematicCam.active,
            showHints: showHintsRef.current,
            hoveredHotspotId: s.hoveredHotspotId,
            nearbyHotspotId: s.nearbyHotspotId,
            walkTargetX: isExplore ? s.walkTargetX : null,
            hasStairsDown: floor.hasStairsDown,
            hasStairsUp: floor.hasStairsUp,
            stairsDownLabel: downFloor ? getLighthouseFloor(downFloor).shortTag : undefined,
            stairsUpLabel: upFloor ? getLighthouseFloor(upFloor).shortTag : undefined,
            recommendedStairDir:
              wayfinderActive && (doorSide === 'up' || doorSide === 'down')
                ? doorSide
                : null,
            counterweightFixed: isCounterweightFixed,
            tuningForkFound: foundCluesRef.current.includes('harmonic_tuning_fork'),
            allCluesCollected: allFound,
            symphonyProgress: s.symphonyProgress,
            stageCue: s.stageCue,
            cinematicCam: s.cinematicCam,
            horrorIntensity: s.horrorIntensity,
            gearClutchProgress: s.gearClutchProgress,
            beaconIgniteProgress: s.beaconIgniteProgress,
          };

          renderLighthouseFloor(ctx, renderState);

          if (wayfinderActive && nextObj) {
            const doorTarget: WayfinderDoorTarget | null = doorSide
              ? {
                  side: doorSide,
                  targetRoomName: FLOOR_WAYFINDER_NAMES[nextObj.floorId],
                }
              : null;
            const propTarget: WayfinderPropTarget | null =
              !doorSide && nextObj.floorId === s.floorId
                ? {
                    x: nextObj.propX,
                    y: nextObj.propY,
                    label: nextObj.propLabel,
                    accentHex: nextObj.accentHex,
                  }
                : null;
            renderCanvasWayfinder(ctx, LIGHTHOUSE_W, LIGHTHOUSE_H, tSec, {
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
    handleClimbStairs,
    handleInspectTabooTrap,
    handlePullFresnelShutterLever,
    handlePullGearClutchLever,
    hasCachedExternalDialog,
    phase,
    playerDisplayName,
    startClueCutscene,
    startNpcChat,
    startPrismInteraction,
  ]);

  // ---- Canvas Pointer Controls ----
  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const sx = ((e.clientX - rect.left) / rect.width) * LIGHTHOUSE_W;
    const sy = ((e.clientY - rect.top) / rect.height) * LIGHTHOUSE_H;
    return screenToCinematicWorld(liveRef.current.cinematicCam, sx, sy, LIGHTHOUSE_W, LIGHTHOUSE_H);
  };

  // ---- Priority-Ranked Canvas Hit-Testing (Unsolved Mechanisms & Mini-Games > Clues > Traps > Exits/NPCs > Resolved Props; Ties Broken by Closest Euclidean Center Distance) ----
  type CanvasHitCandidate =
    | { kind: 'stairs'; id: 'stairs_down' | 'stairs_up'; dir: 'down' | 'up'; priority: number; distSq: number }
    | { kind: 'taboo'; id: 'lighthouse_sea_hatch' | 'lighthouse_gear_crush'; centerX: number; priority: number; distSq: number }
    | { kind: 'lever'; id: 'gear_clutch_lever' | 'fresnel_shutter_lever'; lever: 'gear_clutch' | 'fresnel_shutter'; centerX: number; priority: number; distSq: number }
    | { kind: 'prism'; id: string; priority: number; distSq: number }
    | { kind: 'clue'; id: string; clue: LighthouseClueDef; targetX: number; priority: number; distSq: number }
    | { kind: 'npc'; id: string; actor: LiveActorState; priority: number; distSq: number };

  const pickCanvasTarget = (
    pt: { x: number; y: number },
    s: LiveLighthouseState,
    floor: LighthouseFloorDef
  ): CanvasHitCandidate | null => {
    const candidates: CanvasHitCandidate[] = [];
    const distSqToBox = (box: { x: number; y: number; w: number; h: number }) => {
      const cx = box.x + box.w * 0.5;
      const cy = box.y + box.h * 0.5;
      const dx = pt.x - cx;
      const dy = pt.y - cy;
      return dx * dx + dy * dy;
    };

    // Stairway portals (Priority 2)
    if (
      floor.hasStairsDown &&
      hitTestLighthouseBox(pt.x, pt.y, LIGHTHOUSE_STAIR_HITBOXES.down, LIGHTHOUSE_CLICK_PAD)
    ) {
      candidates.push({
        kind: 'stairs',
        id: 'stairs_down',
        dir: 'down',
        priority: 2,
        distSq: distSqToBox(LIGHTHOUSE_STAIR_HITBOXES.down),
      });
    }
    if (
      floor.hasStairsUp &&
      hitTestLighthouseBox(pt.x, pt.y, LIGHTHOUSE_STAIR_HITBOXES.up, LIGHTHOUSE_CLICK_PAD)
    ) {
      candidates.push({
        kind: 'stairs',
        id: 'stairs_up',
        dir: 'up',
        priority: 2,
        distSq: distSqToBox(LIGHTHOUSE_STAIR_HITBOXES.up),
      });
    }

    // Visible NPCs (Priority 2 — yields to unsolved mechanisms, mini-game triggers, clues & active traps!)
    const floorDeltaY = getLighthouseFloorY(s.floorId) - LIGHTHOUSE_FLOOR_Y;
    for (const a of s.actors) {
      if (!a.visible || !floor.npcChatBeats?.[a.id]) continue;
      const npcBox = { x: a.x - 18, y: a.y + floorDeltaY - 58, w: 36, h: 60 };
      if (hitTestLighthouseBox(pt.x, pt.y, npcBox, LIGHTHOUSE_CLICK_PAD)) {
        candidates.push({
          kind: 'npc',
          id: a.id,
          actor: a,
          priority: 2,
          distSq: distSqToBox(npcBox),
        });
      }
    }

    // 1F Taboo Trap ① (`lighthouse_sea_hatch`)
    if (
      s.floorId === 'watchroom' &&
      hitTestLighthouseBox(pt.x, pt.y, LIGHTHOUSE_PROP_HITBOXES.lighthouse_sea_hatch, LIGHTHOUSE_CLICK_PAD)
    ) {
      const box = LIGHTHOUSE_PROP_HITBOXES.lighthouse_sea_hatch;
      candidates.push({
        kind: 'taboo',
        id: 'lighthouse_sea_hatch',
        centerX: Math.round(box.x + box.w / 2),
        priority: !fresnelCompletedRef.current ? 3 : 1,
        distSq: distSqToBox(box),
      });
    }

    // 3F Taboo Trap ② (`lighthouse_gear_crush`) & Bronze Clutch Lever
    if (s.floorId === 'clockwork') {
      const isClutchFixed =
        gearClutchEngagedRef.current ||
        foundCluesRef.current.includes('counterweight_pin') ||
        s.gearClutchProgress >= 0.92;

      if (
        hitTestLighthouseBox(pt.x, pt.y, LIGHTHOUSE_PROP_HITBOXES.lighthouse_gear_crush, LIGHTHOUSE_CLICK_PAD)
      ) {
        const box = LIGHTHOUSE_PROP_HITBOXES.lighthouse_gear_crush;
        candidates.push({
          kind: 'taboo',
          id: 'lighthouse_gear_crush',
          centerX: Math.round(box.x + box.w / 2),
          priority: !isClutchFixed ? 3 : 1,
          distSq: distSqToBox(box),
        });
      }

      if (
        hitTestLighthouseBox(pt.x, pt.y, LIGHTHOUSE_PROP_HITBOXES.gear_clutch_lever, LIGHTHOUSE_CLICK_PAD)
      ) {
        const box = LIGHTHOUSE_PROP_HITBOXES.gear_clutch_lever;
        candidates.push({
          kind: 'lever',
          id: 'gear_clutch_lever',
          lever: 'gear_clutch',
          centerX: Math.round(box.x + box.w / 2),
          priority: !isClutchFixed ? 5 : 1,
          distSq: distSqToBox(box),
        });
      }
    }

    // 4F Fresnel Shutter Lever & Giant Fresnel Prism Lens (`lighthouse_fresnel` mini-game trigger!)
    if (s.floorId === 'lantern_deck') {
      const isShutterOpen =
        beaconShutterOpenRef.current || s.beaconIgniteProgress >= 0.92;

      if (
        hitTestLighthouseBox(pt.x, pt.y, LIGHTHOUSE_PROP_HITBOXES.fresnel_shutter_lever, LIGHTHOUSE_CLICK_PAD)
      ) {
        const box = LIGHTHOUSE_PROP_HITBOXES.fresnel_shutter_lever;
        candidates.push({
          kind: 'lever',
          id: 'fresnel_shutter_lever',
          lever: 'fresnel_shutter',
          centerX: Math.round(box.x + box.w / 2),
          priority: !isShutterOpen && fresnelCompletedRef.current ? 5 : 1,
          distSq: distSqToBox(box),
        });
      }

      if (
        hitTestLighthouseBox(pt.x, pt.y, LIGHTHOUSE_PROP_HITBOXES.starlight_prism_lens, LIGHTHOUSE_CLICK_PAD)
      ) {
        const box = LIGHTHOUSE_PROP_HITBOXES.starlight_prism_lens;
        candidates.push({
          kind: 'prism',
          id: PRISM_LENS_HOTSPOT.id,
          priority: !fresnelCompletedRef.current ? 5 : 1,
          distSq: distSqToBox(box),
        });
      }
    }

    // Clue Props (Mini-game triggers like `counterweight_pin` get Priority 5 while unsolved; regular unfound clues Priority 4; already-examined clues Priority 1)
    const clues = getLighthouseFloorClues(s.floorId);
    for (const c of clues) {
      const box = LIGHTHOUSE_PROP_HITBOXES[c.id] ?? {
        x: c.x - c.w / 2,
        y: c.y - c.h / 2,
        w: c.w,
        h: c.h,
      };
      if (hitTestLighthouseBox(pt.x, pt.y, box, LIGHTHOUSE_CLICK_PAD)) {
        const alreadyFound = foundCluesRef.current.includes(c.id);
        const priority = alreadyFound ? 1 : c.requiresMinigame ? 5 : 4;
        candidates.push({
          kind: 'clue',
          id: c.id,
          clue: c,
          targetX: Math.max(76, Math.min(564, Math.round(box.x + box.w / 2))),
          priority,
          distSq: distSqToBox(box),
        });
      }
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.priority - a.priority || a.distSq - b.distSq);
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
    const floor = getLighthouseFloor(s.floorId);
    const hit = pickCanvasTarget(pt, s, floor);
    s.hoveredHotspotId = hit ? hit.id : null;
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    blurFocusedHudControl();
    toolsMenuRef.current?.removeAttribute('open');
    if (
      modalOpenRef.current ||
      finaleTimerRef.current !== null ||
      liveRef.current.symphonyAnimating ||
      cinematicCutsceneTimerRef.current !== null
    ) {
      return;
    }

    if (stageModeRef.current === 'cutscene') {
      advanceBeat();
      return;
    }

    const pt = getCanvasCoords(e);
    if (!pt) return;
    const s = liveRef.current;
    const floor = getLighthouseFloor(s.floorId);

    const best = pickCanvasTarget(pt, s, floor);
    if (best) {
      if (best.kind === 'stairs') {
        if (best.dir === 'down') {
          if (s.playerX <= STAIRS_DOWN_X + 64) {
            handleClimbStairs('down');
          } else {
            s.walkTargetX = STAIRS_DOWN_X + 12;
            s.pendingStairs = 'down';
            s.pendingClueId = null;
            s.pendingPrism = false;
            s.pendingNpcId = null;
            s.pendingLever = null;
            s.pendingTabooTrap = null;
          }
        } else {
          if (s.playerX >= STAIRS_UP_X - 64) {
            handleClimbStairs('up');
          } else {
            s.walkTargetX = STAIRS_UP_X - 12;
            s.pendingStairs = 'up';
            s.pendingClueId = null;
            s.pendingPrism = false;
            s.pendingNpcId = null;
            s.pendingLever = null;
            s.pendingTabooTrap = null;
          }
        }
        return;
      }

      if (best.kind === 'taboo') {
        const isDanger =
          best.id === 'lighthouse_sea_hatch'
            ? !fresnelCompletedRef.current
            : !(
                gearClutchEngagedRef.current ||
                foundCluesRef.current.includes('counterweight_pin')
              );
        if (Math.abs(s.playerX - best.centerX) <= 88) {
          handleInspectTabooTrap(best.id);
        } else {
          if (!muted && isDanger) horrorAudio.playHeartbeat();
          s.walkTargetX = Math.max(76, Math.min(564, best.centerX));
          s.pendingTabooTrap = best.id;
          s.pendingClueId = null;
          s.pendingPrism = false;
          s.pendingNpcId = null;
          s.pendingStairs = null;
          s.pendingLever = null;
        }
        return;
      }

      if (best.kind === 'lever') {
        if (Math.abs(s.playerX - best.centerX) <= 78) {
          if (best.lever === 'gear_clutch') {
            handlePullGearClutchLever();
          } else {
            handlePullFresnelShutterLever();
          }
        } else {
          s.walkTargetX = Math.max(76, Math.min(564, best.centerX));
          s.pendingLever = best.lever;
          s.pendingClueId = null;
          s.pendingPrism = false;
          s.pendingNpcId = null;
          s.pendingStairs = null;
          s.pendingTabooTrap = null;
        }
        return;
      }

      if (best.kind === 'prism') {
        if (Math.abs(s.playerX - PRISM_LENS_HOTSPOT.x) <= 84) {
          startPrismInteraction();
        } else {
          s.walkTargetX = PRISM_LENS_HOTSPOT.x;
          s.pendingPrism = true;
          s.pendingClueId = null;
          s.pendingNpcId = null;
          s.pendingStairs = null;
          s.pendingLever = null;
          s.pendingTabooTrap = null;
        }
        return;
      }

      if (best.kind === 'clue') {
        if (Math.abs(s.playerX - best.targetX) <= 80) {
          startClueCutscene(best.clue);
        } else {
          s.walkTargetX = best.targetX;
          s.pendingClueId = best.clue.id;
          s.pendingPrism = false;
          s.pendingNpcId = null;
          s.pendingStairs = null;
          s.pendingLever = null;
          s.pendingTabooTrap = null;
        }
        return;
      }

      if (best.kind === 'npc') {
        const stopX = Math.max(
          76,
          Math.min(564, best.actor.x + (s.playerX < best.actor.x ? -44 : 44))
        );
        if (Math.abs(s.playerX - best.actor.x) <= 74) {
          startNpcChat(best.actor.id);
        } else {
          s.walkTargetX = stopX;
          s.pendingNpcId = best.actor.id;
          s.pendingClueId = null;
          s.pendingPrism = false;
          s.pendingStairs = null;
          s.pendingLever = null;
          s.pendingTabooTrap = null;
        }
        return;
      }
    }

    // Clicking empty floor/wall simply walks the player to clicked X — never triggers hidden switches!
    s.walkTargetX = Math.max(66, Math.min(574, pt.x));
    s.pendingClueId = null;
    s.pendingPrism = false;
    s.pendingNpcId = null;
    s.pendingStairs = null;
    s.pendingLever = null;
    s.pendingTabooTrap = null;
  };

  // ---- 1998 Case Dossier / Notebook Modal ----
  const renderNotebookModal = () => {
    if (!showNotebook) return null;
    const displayClues = phase === 'lobby' ? save.discoveredClues : foundClues;
    const totalClues = LIGHTHOUSE_CLUES.length;
    const verifiedCount = LIGHTHOUSE_CLUES.filter((c) => displayClues.includes(c.id)).length;
    const pendingCount = Math.max(0, totalClues - verifiedCount);
    const cluePct = totalClues > 0 ? Math.round((verifiedCount / totalClues) * 100) : 0;
    const allComplete = totalClues > 0 && verifiedCount >= totalClues;
    const filteredClues = LIGHTHOUSE_CLUES.map((clue, idx) => ({
      clue,
      idx,
      found: displayClues.includes(clue.id),
    })).filter((item) => {
      if (clueFilter === 'verified') return item.found;
      if (clueFilter === 'pending') return !item.found;
      return true;
    });
    const ruleBorderStyle: Record<'禁忌' | '高危' | '规程' | '终章', string> = {
      禁忌: '!border-rose-400/80 bg-rose-950/20',
      高危: '!border-amber-400/80 bg-amber-950/20',
      规程: '!border-sky-400/70',
      终章: '!border-cyan-300/75',
    };
    const ruleBadgeStyle: Record<'禁忌' | '高危' | '规程' | '终章', string> = {
      禁忌: 'border-rose-400/80 bg-rose-950/85 text-rose-200',
      高危: 'border-amber-400/80 bg-amber-950/85 text-amber-200',
      规程: 'border-sky-400/75 bg-sky-950/80 text-sky-200',
      终章: 'border-cyan-300/75 bg-cyan-950/80 text-cyan-200',
    };

    return (
      <div
        className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/75"
        role="dialog"
        aria-modal="true"
        aria-label="1998 星光灯塔海难案卷"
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
              <PixelUiIcon name="book" size={15} className="shrink-0" />
              <span className="truncate text-sm font-black tracking-wide">
                《1998 星光灯塔海难案卷》· {chapterProgress.currentChapter.fullLabel}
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
                    : 'bg-gradient-to-r from-sky-400 via-cyan-300 to-amber-300'
                }`}
                style={{ width: `${cluePct}%` }}
              />
            </div>
          </div>

          {/* Tabs + Compact 1-Line Clue Filter Bar */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3 py-1.5 text-xs [@media(max-height:660px)]:py-1">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setNotebookTab('clues')}
                data-active={notebookTab === 'clues'}
                className={`px-btn inline-flex items-center gap-1 tabular-nums !min-h-[28px] !px-2.5 !py-0.5 !text-xs ${
                  notebookTab === 'clues' ? 'px-btn-accent' : ''
                }`}
              >
                <PixelUiIcon name="notes" size={12} />
                <span>海难物证（{verifiedCount}/{totalClues}）</span>
              </button>
              <button
                type="button"
                onClick={() => setNotebookTab('rules')}
                data-active={notebookTab === 'rules'}
                className={`px-btn inline-flex items-center gap-1 tabular-nums !min-h-[28px] !px-2.5 !py-0.5 !text-xs ${
                  notebookTab === 'rules' ? 'px-btn-accent' : ''
                }`}
              >
                <PixelUiIcon name="warning" size={12} />
                <span>守夜规程（{LIGHTHOUSE_WATCHMAN_RULES.length}条）</span>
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

          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 text-xs [@media(max-height:660px)]:p-2.5">
            {notebookTab === 'clues' ? (
              <>
                {/* 5-Act Summary Strip (unreached future chapters masked!) */}
                <div className="px-card grid grid-cols-1 gap-1.5 p-2 sm:grid-cols-5">
                  {LIGHTHOUSE_CHAPTERS.map((ch) => {
                    const done = chapterProgress.completedActs.has(ch.act);
                    const active = chapterProgress.currentAct === ch.act;
                    const unlocked = save.cleared || done || active || ch.act <= chapterProgress.currentAct;
                    return (
                      <div
                        key={ch.act}
                        className={`px-plate !flex-col !items-center !justify-center !py-1 text-center !text-[10px] ${
                          done
                            ? '!text-emerald-300'
                            : active
                              ? 'ring-2 ring-[var(--px-accent)]'
                              : 'opacity-65'
                        }`}
                      >
                        <div className="inline-flex items-center justify-center gap-0.5 tabular-nums">
                          {done ? (
                            <PixelUiIcon name="check" size={10} />
                          ) : !unlocked ? (
                            <PixelUiIcon name="lock" size={10} />
                          ) : null}
                          <span>{unlocked ? ch.badge : `第 ${ch.act} 幕`}</span>
                        </div>
                        <div className="max-w-full truncate">
                          {unlocked ? ch.title : '？？？'}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {filteredClues.length === 0 ? (
                  <div className="px-card p-4 text-center text-xs text-[var(--px-muted)]">
                    {clueFilter === 'pending'
                      ? '✓ 全案证物齐备，已无待勘查的海难物证！'
                      : '尚未查明任何案卷证物，请从一楼值班桌开始调查。'}
                  </div>
                ) : (
                  filteredClues.map(({ clue, idx, found }) => (
                    <div
                      key={clue.id}
                      className={`px-card p-2.5 transition ${found ? '' : 'opacity-75'}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="inline-flex items-center gap-1.5 font-black text-[var(--px-badge-fg)]">
                          <span className="border border-[var(--px-card-border)] bg-[var(--px-badge-bg)] px-1 py-0.5 font-mono text-[10px] tabular-nums">
                            #{String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="tabular-nums">第 {clue.act} 幕 ·</span>
                          <PixelUiIcon name={found ? 'notes' : 'lock'} size={12} />
                          <span>
                            {found
                              ? clue.notebookTitle
                              : `${clue.floorShortLabel} · 未勘验线索`}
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
                          <button
                            type="button"
                            onClick={() => {
                              setShowNotebook(false);
                              if (
                                phase === 'playing' &&
                                stageMode === 'explore' &&
                                floorId !== clue.floorId
                              ) {
                                if (!muted) horrorAudio.playMetalClank();
                                enterFloor(clue.floorId, 'left');
                              }
                            }}
                            className="px-btn !min-h-[22px] !px-2 !py-0.5 !text-[10px]"
                          >
                            {clue.floorShortLabel}
                          </button>
                        </div>
                      </div>
                      {found ? (
                        <>
                          <p className="mt-1 leading-relaxed text-[var(--px-fg)]">
                            {clue.notebookSummary}
                          </p>
                          <p className="mt-1.5 rounded border border-[var(--px-card-border)] bg-[var(--px-badge-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--px-badge-fg)]">
                            {clue.notebookQuote}
                          </p>
                        </>
                      ) : (
                        <p className="mt-1 text-[var(--px-muted)]">
                          前往 {clue.floorShortLabel} 勘验「未勘验线索」，查明真相后即可收录进 1998 案卷。
                        </p>
                      )}
                    </div>
                  ))
                )}

                <div className="px-card p-2.5">
                  <div className="inline-flex items-center gap-1 font-black text-[var(--px-accent)]">
                    <PixelUiIcon
                      name={save.cleared || chapterProgress.currentAct >= 4 ? 'star' : 'lock'}
                      size={12}
                    />
                    <span>
                      {save.cleared || chapterProgress.currentAct >= 4
                        ? '第 4/5 幕 · 四楼菲涅尔三棱镜聚光与归航雾笛 → 终幕昭雪'
                        : '第 4/5 幕 · ？？？'}
                    </span>
                  </div>
                  <p className="mt-1 leading-relaxed text-[var(--px-fg)]">
                    {allCluesCollected
                      ? '全部案卷证物与百年铜齿已校准完毕！立刻登上四楼「星穹菲涅尔灯台」，完成三棱镜聚光与「短·短·长」归航雾笛，见证全港鸣笛昭雪！'
                      : save.cleared || chapterProgress.currentAct >= 4
                        ? '完成前三幕查证与三楼百年铜齿校准后，登上四楼启动菲涅尔主棱镜即可迎来终幕高潮。'
                        : '随着前三幕案卷逐层揭开，灯塔顶层的尘封真相也将浮出水面……'}
                  </p>
                </div>
              </>
            ) : (
              <div className="space-y-2">
                {LIGHTHOUSE_WATCHMAN_RULES.map((rule) => (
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
  // RENDER: LOBBY PHASE (Strictly Spoiler-Free Suspense Hook!)
  // ============================================================================
  if (phase === 'lobby') {
    return (
      <div
        ref={rootRef}
        data-px-theme="lighthouse"
        className="game-no-select relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#06101f] via-[#0b1f36] to-[#06101d] p-2 text-[var(--px-fg)]"
      >
        <KoiParticleOverlay ref={koiRef} />

        <div data-no-fullscreen="true" data-gamepad-scope="modal" className="px-modal max-h-[96%] w-full max-w-2xl">
          {/* Header with Prominent Top-Left 返回 Button */}
          <div className="px-modal-head flex-nowrap [@media(max-height:660px)]:!py-1.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={handleExitLighthouse}
                className="px-btn shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>返回</span>
              </button>
              <div className="flex min-w-0 items-center gap-2">
                <div className="px-plate hidden !h-9 !w-9 shrink-0 justify-center !p-0 sm:inline-flex">
                  <PixelUiIcon name="hall" size={18} />
                </div>
                <div className="flex min-w-0 items-center gap-2">
                  <h1 className="truncate text-[13px] font-black tracking-normal sm:text-lg sm:tracking-wide">
                    《{LIGHTHOUSE_LOBBY_META.title}》
                  </h1>
                  {save.cleared && (
                    <span className="px-plate inline-flex shrink-0 items-center gap-1 whitespace-nowrap !py-0.5 !text-xs !text-emerald-300">
                      <PixelUiIcon name="star" size={12} />
                      <span>已通关 · {save.clearCount} 次</span>
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5 [@media(max-height:660px)]:p-3">
            {/* Bespoke 1280×720 HD Pixel-Art Key Art Banner */}
            <div className="relative mb-3.5 overflow-hidden border-2 border-[var(--px-ink)] bg-[#090814] [@media(max-height:660px)]:mb-2.5">
              <img
                src="./scenes/hd/mystery_lighthouse.webp"
                alt="《雾海灯塔 · 守夜人回声》高清像素艺术主视觉"
                style={{ imageRendering: 'pixelated' }}
                className="h-40 w-full object-cover sm:h-48 [@media(min-height:461px)_and_(max-height:660px)]:h-32 [@media(max-height:460px)]:h-24"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090814]/90 via-transparent to-transparent" />
              <div className="pointer-events-none absolute right-3 bottom-2.5 left-3">
                <span className="text-xs font-bold tracking-wide text-cyan-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                  {LIGHTHOUSE_LOBBY_META.subtitle}
                </span>
              </div>
            </div>

            {/* Concise 1998 Suspense Hook */}
            <div className="px-card p-3.5 text-[13px] leading-relaxed [@media(max-height:660px)]:p-2.5">
              <p>{LIGHTHOUSE_LOBBY_META.premise}</p>
            </div>

            {/* Primary CTA Buttons */}
            <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2 [@media(max-height:660px)]:mt-2.5">
              <button
                type="button"
                onClick={() => startExploration(save.cleared)}
                className="px-btn px-btn-accent !min-h-[40px] !py-2 !text-sm"
              >
                <Compass className="h-4 w-4" />
                <span>
                  {save.cleared
                    ? '重温海难悬案'
                    : save.discoveredClues.length > 0
                      ? `继续调查 · ${chapterProgress.currentChapter.badge}`
                      : '步入一楼 · 开始调查'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowNotebook(true)}
                className="px-btn !min-h-[40px] !py-2 !text-xs"
              >
                <BookOpen className="h-4 w-4" />
                <span>海难案卷 ({save.discoveredClues.length}/{LIGHTHOUSE_CLUES.length})</span>
              </button>
            </div>

            {/* Progressive Disclosure: Cast & 5-Act Drawer (Default Collapsed) */}
            <details className="px-card mt-3.5 overflow-hidden [@media(max-height:660px)]:mt-2.5">
              <summary className="flex cursor-pointer list-none items-center justify-between px-3.5 py-2.5 text-xs font-bold text-[var(--px-muted)] hover:text-[var(--px-fg)]">
                <span className="inline-flex items-center gap-1.5">
                  <PixelUiIcon name="paw" size={13} />
                  <span>悬案人物与五幕进度（点击展开）</span>
                </span>
                <span>▾</span>
              </summary>
              <div className="space-y-3 border-t border-[var(--px-card-border)] p-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {LIGHTHOUSE_LOBBY_META.castPreview.map((c) => (
                    <div
                      key={c.id}
                      className="rounded border border-[var(--px-card-border)] p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-black text-[var(--px-badge-fg)]">{c.name}</span>
                        <span className="text-xs text-[var(--px-accent)]">{c.speciesLabel}</span>
                      </div>
                      <div className="mt-0.5 text-xs text-[var(--px-muted)]">{c.floorLabel}</div>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--px-muted)]">
                        {c.bio}
                      </p>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                  {LIGHTHOUSE_CHAPTERS.map((ch) => {
                    const unlocked = save.cleared || ch.act <= chapterProgress.currentAct;
                    return (
                      <div
                        key={ch.act}
                        className={`rounded border border-[var(--px-card-border)] px-2 py-1.5 text-center ${
                          unlocked ? '' : 'opacity-65'
                        }`}
                      >
                        <div className="text-xs font-black text-[var(--px-accent)]">
                          {unlocked ? ch.badge : `第 ${ch.act} 幕`}
                        </div>
                        <div className="truncate text-xs font-bold text-[var(--px-fg)]">
                          {unlocked ? ch.title : '？？？'}
                        </div>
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
  // RENDER: ACT 5 VINDICATION FINALE CELEBRATION PHASE
  // ============================================================================
  if (phase === 'ending') {
    return (
      <div
        ref={rootRef}
        data-px-theme="lighthouse"
        className="game-no-select relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#061224] via-[#0e2642] to-[#06101e] p-2 text-[var(--px-fg)]"
      >
        <KoiParticleOverlay ref={koiRef} />

        <div data-no-fullscreen="true" data-gamepad-scope="modal" className="px-modal max-h-[96%] w-full max-w-2xl">
          <div className="px-modal-head flex-nowrap [@media(max-height:660px)]:!py-1.5">
            <button
              type="button"
              onClick={handleExitLighthouse}
              className="px-btn shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>返回</span>
            </button>
            <span className="px-plate inline-flex shrink-0 items-center gap-1 whitespace-nowrap !py-0.5 !text-[11px]">
              <PixelUiIcon name="trophy" size={12} />
              <span>{LIGHTHOUSE_ENDING_META.badge}</span>
            </span>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5 [@media(max-height:660px)]:p-3">
            <div className="flex items-center gap-3">
              <div className="px-plate !h-11 !w-11 shrink-0 justify-center !p-0 [@media(max-height:660px)]:!h-9 [@media(max-height:660px)]:!w-9">
                <PixelUiIcon name="star" size={22} />
              </div>
              <div>
                <h2 className="text-lg font-black text-[var(--px-badge-fg)] sm:text-xl [@media(max-height:660px)]:text-base">
                  {LIGHTHOUSE_ENDING_META.title}
                </h2>
                <p className="text-xs text-[var(--px-muted)]">
                  {LIGHTHOUSE_ENDING_META.subtitle}
                </p>
              </div>
            </div>

            <div className="px-card mt-3 space-y-2 p-3 text-xs leading-relaxed sm:text-sm [@media(max-height:660px)]:mt-2 [@media(max-height:660px)]:space-y-1.5 [@media(max-height:660px)]:p-2.5">
              {LIGHTHOUSE_ENDING_META.epilogue.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 [@media(max-height:660px)]:mt-2">
              <div className="px-card p-2 text-center">
                <div className="text-[10px] text-[var(--px-muted)]">五幕主线剧情</div>
                <div className="text-sm font-black text-emerald-300">
                  5 / 5 幕全通
                </div>
              </div>
              <div className="px-card p-2 text-center">
                <div className="text-[10px] text-[var(--px-muted)]">实感灯塔机关</div>
                <div className="text-sm font-black text-[var(--px-accent)]">2 / 2 校准</div>
              </div>
              <div className="px-card p-2 text-center">
                <div className="text-[10px] text-[var(--px-muted)]">
                  {endingFirstClear ? '首次通关奖励' : '已领取首通奖励'}
                </div>
                <div className="inline-flex items-center justify-center gap-1 text-sm font-black text-amber-300">
                  {endingCoinsEarned > 0 ? (
                    <>
                      <span>+{endingCoinsEarned}</span>
                      <PixelUiIcon name="honey" size={13} />
                    </>
                  ) : (
                    <>
                      <PixelUiIcon name="sparkle" size={13} />
                      <span>已珍藏</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2 [@media(max-height:660px)]:mt-2.5">
              <button
                type="button"
                onClick={() => startExploration(true)}
                className="px-btn !min-h-[36px] !py-2 !text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>重温五幕剧情</span>
              </button>
              <button
                type="button"
                onClick={handleExitLighthouse}
                className="px-btn px-btn-accent !min-h-[36px] !py-2 !text-xs"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>返回灯塔大厅</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // RENDER: PLAYING PHASE (5-Act Chapter HUD + 4-Floor Stage + 2 Mini-Games)
  // ============================================================================
  const resolvedSpeakerName =
    currentBeat?.speakerId === 'player'
      ? playerDisplayName
      : (currentBeat?.speakerName ?? '');
  const isNarratorBeat = currentBeat?.speakerId === 'narrator';
  const typedText = fullBeatText.slice(0, typedChars);

  const bubbleLeftPct = bubbleAnchor
    ? Math.max(24, Math.min(76, (bubbleAnchor.x / LIGHTHOUSE_W) * 100))
    : 50;
  const bubbleBottomPct = bubbleAnchor
    ? Math.min(64, Math.max(22, ((LIGHTHOUSE_H - bubbleAnchor.y) / LIGHTHOUSE_H) * 100 + 4))
    : 42;

  return (
    <div
      ref={rootRef}
      data-px-theme="lighthouse"
      className="game-no-select relative flex h-full w-full flex-col overflow-hidden bg-[#050c18] text-[var(--px-fg)]"
    >
      <KoiParticleOverlay ref={koiRef} />

      {/* SLIM TOP HUD — 返回 + 4-Floor Switcher + Clue Badge + Case Dossier */}
      <header className="px-stage-header z-40 flex shrink-0 flex-nowrap items-center justify-between gap-1.5 px-2.5 py-1.5 text-[11px] sm:px-3 max-md:hidden [@media(max-height:540px)]:hidden">
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleRequestExitConfirm}
            className="px-btn shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>返回</span>
          </button>

          <span className="px-plate hidden min-w-0 shrink items-center gap-1 whitespace-nowrap md:inline-flex">
            <PixelUiIcon name="hall" size={13} className="shrink-0" />
            <span className="truncate">{currentFloor.code} · {currentFloor.name}</span>
          </span>

          <span
            className={`px-plate inline-flex shrink-0 items-center gap-1 whitespace-nowrap !text-[10px] ${
              currentFloorCleared
                ? '!border-emerald-400/65 !bg-emerald-950/60 !text-emerald-300'
                : ''
            }`}
            title={
              currentFloorClues.length > 0
                ? `当前楼层线索进度 ${currentFloorClueFound}/${currentFloorClueTotal}`
                : fresnelCompleted
                  ? '顶层菲涅尔主棱镜已校准'
                  : '顶层菲涅尔主棱镜待校准'
            }
          >
            {currentFloorCleared ? (
              <span>✓ 本区已查清</span>
            ) : (
              <>
                <PixelUiIcon name="notes" size={12} />
                <span>线索 {currentFloorClueFound}/{currentFloorClueTotal}</span>
              </>
            )}
          </span>

          {/* Free 4-Floor Vertical Switcher Strip */}
          <div className="flex shrink-0 items-center gap-1">
            {LIGHTHOUSE_FLOORS.map((fl) => {
              const active = fl.id === floorId;
              const flClues = getLighthouseFloorClues(fl.id);
              const hasUnfound = flClues.some((c) => !foundClues.includes(c.id));
              const isFinaleReadyFloor =
                fl.id === 'lantern_deck' && allCluesCollected;
              return (
                <button
                  key={fl.id}
                  type="button"
                  disabled={
                    stageMode !== 'explore' ||
                    activeMinigame !== null ||
                    liveRef.current.symphonyAnimating ||
                    cinematicTransitionPending
                  }
                  onClick={() => {
                    if (fl.id === floorId) return;
                    if (!muted) horrorAudio.playMetalClank();
                    enterFloor(
                      fl.id,
                      fl.floorNumber > currentFloor.floorNumber ? 'left' : 'right'
                    );
                  }}
                  data-active={active}
                  className={`px-btn !min-h-[24px] !px-2 !py-0.5 !text-[10px] ${
                    active ? 'px-btn-accent' : ''
                  } disabled:opacity-55`}
                  title={`${fl.code} · ${fl.name}`}
                >
                  {fl.floorNumber}F
                  {(hasUnfound || isFinaleReadyFloor) && !active && (
                    <span
                      className={`ml-0.5 inline-block h-1.5 w-1.5 rounded-full align-middle ${
                        isFinaleReadyFloor ? 'bg-cyan-300' : 'bg-amber-400'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleRequestPuzzleHint}
            className="px-btn px-btn-accent"
            title="获取渐进式解谜提示（首次轻提示，再次点击触发精准位置高亮脉冲）(H)"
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
              setShowNotebook(true);
            }}
            className={`px-btn ${allCluesCollected ? 'px-btn-accent' : ''}`}
            title="打开 1998 海难案卷手账 (Tab)"
          >
            {allCluesCollected ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <ScrollText className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">手账</span>
            <span className="text-xs opacity-85">
              {chapterProgress.currentAct}/5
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
                <span className={lighthouseDeathCount > 0 ? 'text-rose-300' : ''}>{lighthouseDeathCount}/2</span>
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

      {/* 5-ACT CHAPTER PROGRESS BAR + GOLDEN NARRATIVE OBJECTIVE BANNER */}
      <div className="z-10 shrink-0 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-2.5 py-1 max-md:hidden [@media(max-height:540px)]:hidden">
        {/* Compact 5-Act Chapter Progress Strip (100% fits inside 1280×800 with zero right-edge clipping) */}
        <div className="no-scrollbar flex min-w-0 w-full items-center justify-start gap-1 overflow-x-auto pb-1 md:justify-center [@media(max-height:460px)]:hidden">
          <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-black text-[var(--px-badge-fg)] whitespace-nowrap">
            <PixelUiIcon name="books" size={12} />
            <span>章节：</span>
          </span>
          {LIGHTHOUSE_CHAPTERS.map((ch, idx) => {
            const done = chapterProgress.completedActs.has(ch.act);
            const active = chapterProgress.currentAct === ch.act;
            return (
              <React.Fragment key={ch.act}>
                <button
                  type="button"
                  disabled={
                    stageMode !== 'explore' ||
                    activeMinigame !== null ||
                    liveRef.current.symphonyAnimating ||
                    cinematicTransitionPending
                  }
                  onClick={() => {
                    if (ch.floorId === floorId) return;
                    if (!muted) horrorAudio.playMetalClank();
                    enterFloor(ch.floorId, 'left');
                  }}
                  data-active={active}
                  className={`px-btn !min-h-[22px] !px-1.5 !py-0.5 !text-[10px] ${
                    active ? 'px-btn-accent' : done ? '' : 'opacity-75'
                  } disabled:cursor-default`}
                  title={
                    save.cleared || done || active || ch.act <= chapterProgress.currentAct
                      ? `${ch.fullLabel} — ${ch.objective}`
                      : `第 ${ch.act} 幕 · ？？？`
                  }
                >
                  {done && !active && (
                    <CheckCircle2 className="h-2.5 w-2.5 shrink-0 text-emerald-300" />
                  )}
                  <span>
                    {save.cleared || done || active || ch.act <= chapterProgress.currentAct
                      ? `${ch.act}幕·${ch.title}`
                      : `${ch.act}幕·？？？`}
                  </span>
                </button>
                {idx < LIGHTHOUSE_CHAPTERS.length - 1 && (
                  <span className="shrink-0 text-[10px] text-[var(--px-muted)]">→</span>
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Golden Narrative Objective Banner */}
        <div className="flex items-center justify-center gap-1.5 text-center text-[11px] font-bold [@media(max-height:460px)]:text-[10px]">
          <span className="px-plate shrink-0 !py-0.5 !text-[10px]">
            {chapterProgress.currentChapter.fullLabel}
          </span>
          {stageMode === 'cutscene' ? (
            <span className="inline-flex items-center gap-1 truncate text-[var(--px-fg)]">
              <PixelUiIcon name="play" size={12} />
              <span>剧场演出中 · 点击画面或按 Space 继续剧情</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 truncate text-[var(--px-fg)]">
              <PixelUiIcon name="sparkle" size={12} />
              <span>{stripLighthouseUiEmoji(chapterProgress.objectiveText)}</span>
            </span>
          )}
        </div>
      </div>

      {/* MAIN 16:9 KOI-DENSITY LIGHTHOUSE STAGE */}
      <main className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#040914] px-2 py-1 max-md:p-0 [@media(max-height:540px)_and_(orientation:landscape)]:p-0 max-md:portrait:flex-col max-md:portrait:justify-start max-md:portrait:gap-2.5 max-md:portrait:px-2 max-md:portrait:pt-[calc(max(0.5rem,var(--safe-top))+2.5rem)] max-md:portrait:pb-[calc(max(0.75rem,var(--safe-bottom))+0.5rem)]">
        <div
          className="relative flex h-full w-full items-center justify-center [container-type:size] max-md:portrait:[container-type:normal] max-md:portrait:h-auto max-md:portrait:shrink-0"
        >
          <div
            className="relative aspect-video h-[min(100cqh,calc(100cqw*9/16))] max-h-full w-[min(100cqw,calc(100cqh*16/9))] max-w-full overflow-hidden border-2 border-sky-400/45 bg-[#060c18] shadow-[0_0_40px_rgba(0,0,0,0.75)] [container-type:size] max-md:border-0 [@media(max-height:540px)_and_(orientation:landscape)]:border-0 max-md:portrait:[container-type:inline-size] max-md:portrait:h-auto max-md:portrait:w-full max-md:portrait:border-2"
          >
          <canvas
            ref={canvasRef}
            data-webgl2-scene="horror_mystery"
            width={LIGHTHOUSE_W * 2}
            height={LIGHTHOUSE_H * 2}
            onMouseMove={handleCanvasMouseMove}
            onMouseLeave={() => {
              liveRef.current.hoveredHotspotId = null;
            }}
            onClick={handleCanvasClick}
            onContextMenu={(e) => e.preventDefault()}
            className="pixel-art h-full w-full cursor-pointer"
          />

          {/* Stage Toast Pill (Shifts cleanly away from top-center narrator dialogue header when active) */}
          {toast && (
            <div
              className={`pointer-events-none absolute left-1/2 z-30 inline-flex max-w-[90cqw] -translate-x-1/2 items-center justify-center gap-1.5 border-2 px-3 py-1 text-center text-[11px] font-black shadow-[3px_3px_0_0_rgba(6,5,12,0.8)] transition-all duration-150 ${
                stageMode === 'cutscene' && currentBeat && bubbleMode && (isNarratorBeat || !bubbleAnchor)
                  ? 'bottom-3 max-md:portrait:bottom-auto max-md:portrait:top-2'
                  : 'top-2 max-md:top-9 [@media(max-height:540px)_and_(orientation:landscape)]:top-9 max-md:portrait:top-2'
              } ${
                toast.tone === 'starlight'
                  ? 'border-amber-300/85 bg-amber-950/92 text-amber-100'
                  : toast.tone === 'good'
                    ? 'border-emerald-400/70 bg-emerald-950/90 text-emerald-100'
                    : 'border-sky-400/60 bg-[#0a1220]/90 text-sky-100'
              }`}
            >
              <PixelUiIcon
                name={toast.tone === 'starlight' ? 'star' : toast.tone === 'good' ? 'check' : 'guide'}
                size={13}
              />
              <span>{stripLighthouseUiEmoji(toast.text)}</span>
            </div>
          )}

          {/* COMPACT FLOATING SPEECH BUBBLE (Anchored cleanly above speaking actor; never clips multi-line dialogue) */}
          {stageMode === 'cutscene' && currentBeat && bubbleMode && !activeMinigame && (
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
                className={`no-scrollbar max-h-[64cqh] overflow-y-auto border-2 px-3 py-2 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1.5 shadow-[4px_4px_0_0_rgba(6,5,12,0.82)] ${
                  isNarratorBeat
                    ? 'border-amber-400/75 bg-[#0b182c]/95 text-amber-50'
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
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[0.86em] font-black ${
                          isNarratorBeat
                            ? 'bg-amber-500/20 text-amber-200'
                            : 'bg-[#1e3a5f] text-[#fef08a]'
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
                    <p className="min-h-[2.6em] font-bold whitespace-pre-wrap break-words">{typedText}</p>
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

          {/* OPTIONAL CLASSIC SUBTITLE BAR */}
          {stageMode === 'cutscene' && currentBeat && !bubbleMode && !activeMinigame && (
            <div
              onClick={advanceBeat}
              className="pointer-events-auto no-scrollbar absolute right-3 bottom-2.5 left-3 z-20 max-h-[54cqh] cursor-pointer overflow-y-auto border-2 border-amber-400/80 bg-[#08151c]/96 px-3.5 py-2 shadow-[4px_4px_0_0_rgba(6,5,12,0.85)] max-md:portrait:hidden"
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
                  <p className="mt-1 min-h-[2.6em] text-xs leading-relaxed font-bold text-amber-50 sm:text-sm">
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
          {stageMode === 'cutscene' && currentBeat && !activeMinigame ? (
            <div
              onClick={advanceBeat}
              className="flex min-h-0 flex-1 cursor-pointer flex-col justify-between border-2 border-sky-400/75 bg-[#08151c]/96 p-3 text-amber-50 shadow-[4px_4px_0_0_rgba(6,5,12,0.85)]"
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
                          ? 'bg-amber-500/20 text-amber-200'
                          : 'bg-[#1e3a5f] text-[#fef08a]'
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
              <div className="flex flex-col gap-2 border-2 border-sky-400/50 bg-[#08151c]/94 p-3 [@media(max-height:500px)]:p-2 text-slate-50 shadow-[4px_4px_0_0_rgba(6,5,12,0.82)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-black text-sky-200">
                    {currentFloor.floorNumber}F · {currentFloor.name} ·{' '}
                    {chapterProgress.currentChapter.fullLabel}
                  </span>
                  <span
                    className={`px-plate inline-flex shrink-0 items-center gap-1 !py-0.5 !text-[10px] ${
                      allCluesCollected
                        ? '!border-emerald-400/75 !bg-emerald-950/85 !text-emerald-300'
                        : ''
                    }`}
                  >
                    <span>
                      线索 {foundClues.length}/{LIGHTHOUSE_CLUES.length}
                    </span>
                  </span>
                </div>
                <p className="inline-flex items-start gap-1.5 text-xs leading-relaxed font-bold text-amber-100/90">
                  <PixelUiIcon name="sparkle" size={13} className="mt-0.5 shrink-0" />
                  <span>{stripLighthouseUiEmoji(chapterProgress.objectiveText)}</span>
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sky-400/20 pt-2 text-[10px] font-bold text-sky-200/70">
                  <span>死局 {lighthouseDeathCount}/2</span>
                  <span>点击器物/拉杆或使用下方按键探索</span>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </main>

      {/* SLIM BOTTOM ACTION & MOBILE D-PAD BAR (Desktop only; mobile uses fullscreen floating controls) */}
      <footer className="px-stage-header z-20 flex shrink-0 items-center justify-between gap-2 border-t-[3px] border-b-0 border-[var(--px-ink)] px-2.5 py-1.5 text-xs sm:px-4 max-md:hidden [@media(max-height:540px)]:hidden">
        {stageMode === 'cutscene' ? (
          <>
            <div className="flex min-w-0 items-center gap-2 text-[11px] font-bold">
              <span className="truncate text-[var(--px-badge-fg)]">
                {resolvedSpeakerName || currentFloor.name}
              </span>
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
                <span className="hidden font-mono text-[10px] opacity-75 sm:inline">
                  [Space]
                </span>
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Mobile-Friendly Walk & Labeled Vertical Stair Quick-Jump Controls */}
            <div className="flex min-w-0 items-center gap-1.5">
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
                className="px-btn px-btn-icon shrink-0 touch-none select-none"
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
                className="px-btn px-btn-icon shrink-0 touch-none select-none"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              {downFloorDef && (
                <button
                  type="button"
                  disabled={cinematicTransitionPending}
                  onClick={() => handleClimbStairs('down')}
                  className={`px-btn shrink-0 ${
                    showWayfinder && recommendedStairDir === 'down'
                      ? 'px-btn-accent'
                      : ''
                  } disabled:opacity-55`}
                  title={`沿旋梯下至「${downFloorDef.name}」 (S / ↓)`}
                >
                  <span>↓ 下至「{downFloorDef.name}」</span>
                </button>
              )}
              {upFloorDef && (
                <button
                  type="button"
                  disabled={cinematicTransitionPending}
                  onClick={() => handleClimbStairs('up')}
                  className={`px-btn shrink-0 ${
                    showWayfinder && recommendedStairDir === 'up'
                      ? 'px-btn-accent'
                      : ''
                  } disabled:opacity-55`}
                  title={`沿旋梯上至「${upFloorDef.name}」 (W / ↑)`}
                >
                  <span>↑ 上至「{upFloorDef.name}」</span>
                </button>
              )}

              <span className="ml-1 hidden truncate text-[11px] font-semibold text-[var(--px-muted)] xl:inline">
                WASD/方向键漫步 · 上下旋梯穿梭四层
              </span>
            </div>

            {/* One-Click Objective Floor Jump & Contextual Actions */}
            <div className="flex shrink-0 items-center gap-1.5">
              {nextObjective && nextObjective.floorId !== floorId && targetFloorDef && (
                <button
                  type="button"
                  disabled={cinematicTransitionPending}
                  onClick={() => {
                    if (!muted) horrorAudio.playMetalClank();
                    enterFloor(
                      nextObjective.floorId,
                      targetFloorDef.floorNumber > currentFloor.floorNumber
                        ? 'left'
                        : 'right'
                    );
                  }}
                  className="px-btn px-btn-accent shrink-0 disabled:opacity-55"
                  title={`一键前往目标楼层：${targetFloorDef.code} · ${targetFloorDef.name}`}
                >
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name="compass" size={13} />
                    <span>前往「{targetFloorDef.name}」→</span>
                  </span>
                </button>
              )}

              {!showHints && (!nextObjective || nextObjective.floorId === floorId) && (
                <span className="hidden text-[11px] font-semibold text-[var(--px-muted)] sm:inline">
                  观察画面并点击器物、拉杆或人物交互
                </span>
              )}

              {showHints &&
                floorId === 'clockwork' &&
                !gearClutchEngaged &&
                foundClues.includes('counterweight_pin') && (
                <button
                  type="button"
                  onClick={handlePullGearClutchLever}
                  className="px-btn px-btn-accent"
                  title="触发三楼青铜离合闸杆特写：吊起配重、咬合铜齿并震落走私印戒"
                >
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name="settings" size={13} />
                    <span>扳下青铜离合闸杆</span>
                  </span>
                </button>
              )}

              {showHints && floorId === 'lantern_deck' && !beaconShutterOpen && fresnelCompleted && (
                <button
                  type="button"
                  onClick={handlePullFresnelShutterLever}
                  className="px-btn px-btn-accent"
                  title="触发四楼菲涅耳光闸拉杆特写：开启青铜光闸并引爆星光主束"
                >
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name="wand" size={13} />
                    <span>拉起菲涅耳光闸</span>
                  </span>
                </button>
              )}

              {showHints && nearbyHotspotId === PRISM_LENS_HOTSPOT.id && (
                <button
                  type="button"
                  onClick={startPrismInteraction}
                  className={`px-btn ${allCluesCollected ? 'px-btn-accent' : ''}`}
                >
                  <PixelUiIcon name="star" size={13} />
                  <span>
                    {allCluesCollected ? '启动三棱镜与雾笛' : '查看菲涅尔主棱镜'}
                  </span>
                  <span className="hidden font-mono text-[10px] opacity-75 sm:inline">
                    [E]
                  </span>
                </button>
              )}

              {showHints && nearbyClue && (
                <button
                  type="button"
                  onClick={() => startClueCutscene(nearbyClue)}
                  className="px-btn px-btn-accent"
                >
                  <PixelUiIcon name="sparkle" size={13} />
                  <span>
                    {foundClues.includes(nearbyClue.id)
                      ? '重温'
                      : nearbyClue.requiresMinigame
                        ? '操作机关'
                        : '查证'}
                    「{nearbyClue.label}」
                  </span>
                  <span className="hidden font-mono text-[10px] opacity-75 sm:inline">
                    [E]
                  </span>
                </button>
              )}

              {showHints &&
                !nearbyClue &&
                nearbyHotspotId !== PRISM_LENS_HOTSPOT.id &&
                !allCluesCollected &&
                nextObjective &&
                nextObjective.floorId === floorId && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextOnFloor = currentFloorClues.find(
                        (c) => !foundClues.includes(c.id)
                      );
                      if (nextOnFloor) {
                        const box = LIGHTHOUSE_PROP_HITBOXES[nextOnFloor.id];
                        const tx = box
                          ? Math.round(box.x + box.w / 2)
                          : nextOnFloor.x;
                        liveRef.current.walkTargetX = Math.max(76, Math.min(564, tx));
                        liveRef.current.pendingClueId = nextOnFloor.id;
                      }
                    }}
                    className="px-btn"
                  >
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="notes" size={13} />
                      <span>推进当前楼层调查</span>
                    </span>
                  </button>
                )}
            </div>
          </>
        )}
      </footer>

      {/* MOBILE / LANDSCAPE COMPACT FULLSCREEN FLOATING CONTROLS + TOP-RIGHT ≡ 更多 MENU */}
      {!activeDeathId && (
      <div className="hidden max-md:block [@media(max-height:540px)]:block">
        {/* Top-Left Minimal Floating Pill: Compact ← 返回 + Chapter/Floor Badge */}
        <div className="fixed top-[max(0.375rem,var(--safe-top))] left-[max(0.375rem,var(--safe-left))] z-30 flex max-w-[calc(100%-88px)] items-center gap-1">
          <button
            type="button"
            onClick={handleRequestExitConfirm}
            className="px-float-pill inline-flex shrink-0 items-center gap-1 px-2 py-1 text-[11px] font-black"
          >
            <span>← 返回</span>
          </button>
          <span className="px-plate inline-flex min-w-0 items-center gap-1 truncate !py-1 !text-[10px]">
            <PixelUiIcon name="hall" size={12} />
            <span className="truncate">{currentFloor.floorNumber}F·{currentFloor.name} · {chapterProgress.currentAct}/5幕</span>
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
              className="px-float-drawer fixed top-[calc(max(0.375rem,var(--safe-top))+2.125rem)] right-[max(0.5rem,var(--safe-right))] z-50 max-h-[calc(100%-48px)] w-[min(320px,calc(100%-16px))] space-y-2.5 overflow-x-hidden overflow-y-auto p-2.5 text-xs"
            >
              {/* Group 1: Narrative Cue & Death Count */}
              <div className="px-card min-w-0 space-y-1.5 overflow-hidden p-2">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="px-plate !py-0.5 !text-[10px]">
                    {chapterProgress.currentChapter.fullLabel}
                  </span>
                  <span
                    className={`px-plate inline-flex items-center gap-1 !py-0.5 !text-[10px] ${
                      lighthouseDeathCount > 0 ? '!text-rose-300' : ''
                    }`}
                  >
                    <PixelUiIcon name="skull" size={12} />
                    <span>死局 {lighthouseDeathCount}/2</span>
                  </span>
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
                      : stripLighthouseUiEmoji(chapterProgress.objectiveText)}
                  </span>
                </p>
              </div>

              {/* Group 2: All 4 Lighthouse Floors Fast-Travel */}
              <div>
                <div className="mb-1 inline-flex items-center gap-1 text-[10px] font-black text-[var(--px-muted)]">
                  <PixelUiIcon name="hall" size={12} />
                  <span>楼层快速切换</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {LIGHTHOUSE_FLOORS.map((fl) => {
                    const active = fl.id === floorId;
                    const flClues = getLighthouseFloorClues(fl.id);
                    const hasUnfound = flClues.some((c) => !foundClues.includes(c.id));
                    const isFinaleReadyFloor =
                      fl.id === 'lantern_deck' && allCluesCollected;
                    const isTargetFloor = nextObjective?.floorId === fl.id;
                    return (
                      <button
                        key={fl.id}
                        type="button"
                        disabled={
                          stageMode !== 'explore' ||
                          activeMinigame !== null ||
                          liveRef.current.symphonyAnimating ||
                          cinematicTransitionPending
                        }
                        onClick={() => {
                          setMobileMenuOpen(false);
                          if (fl.id === floorId) return;
                          if (!muted) horrorAudio.playMetalClank();
                          enterFloor(
                            fl.id,
                            fl.floorNumber > currentFloor.floorNumber ? 'left' : 'right'
                          );
                        }}
                        data-active={active}
                        className={`px-btn min-w-0 w-full overflow-hidden !justify-between ${
                          active ? 'px-btn-accent' : ''
                        } disabled:opacity-50`}
                      >
                        <span className="truncate">
                          {fl.floorNumber}F · {fl.name}
                        </span>
                        {(hasUnfound || isFinaleReadyFloor || isTargetFloor) && !active && (
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              isFinaleReadyFloor ? 'bg-cyan-300' : 'bg-amber-400'
                            }`}
                          />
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
                      handleRequestPuzzleHint();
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
                      <span className="truncate">手账 ({foundClues.length}/{LIGHTHOUSE_CLUES.length})</span>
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
                      handleExitLighthouse();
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
              {/* Bottom-Left: Walk Arrows + Stair Exits */}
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
                {(downFloorDef || upFloorDef) && (
                  <div className="flex items-center gap-1">
                    {downFloorDef && (
                      <button
                        type="button"
                        disabled={cinematicTransitionPending}
                        onClick={() => handleClimbStairs('down')}
                        className={`px-btn !h-8 !px-2 !text-[10px] [@media(max-height:540px)_and_(orientation:landscape)]:!h-7 [@media(max-height:540px)_and_(orientation:landscape)]:!px-1.5 ${
                          showWayfinder && recommendedStairDir === 'down'
                            ? 'px-btn-accent'
                            : ''
                        } disabled:opacity-55`}
                      >
                        ↓{downFloorDef.floorNumber}F
                      </button>
                    )}
                    {upFloorDef && (
                      <button
                        type="button"
                        disabled={cinematicTransitionPending}
                        onClick={() => handleClimbStairs('up')}
                        className={`px-btn !h-8 !px-2 !text-[10px] [@media(max-height:540px)_and_(orientation:landscape)]:!h-7 [@media(max-height:540px)_and_(orientation:landscape)]:!px-1.5 ${
                          showWayfinder && recommendedStairDir === 'up'
                            ? 'px-btn-accent'
                            : ''
                        } disabled:opacity-55`}
                      >
                        ↑{upFloorDef.floorNumber}F
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Bottom-Right: Contextual Inspect / Mechanism / Objective Jump */}
              <div className="fixed right-[max(0.5rem,var(--safe-right))] bottom-[max(0.5rem,var(--safe-bottom))] z-30 flex max-w-[min(54%,calc(100%-188px))] flex-wrap items-center justify-end gap-1 max-sm:portrait:max-w-[calc(100%-116px)]">
                {nearbyHotspotId === PRISM_LENS_HOTSPOT.id ? (
                  <button
                    type="button"
                    onClick={startPrismInteraction}
                    className={`px-btn ${allCluesCollected ? 'px-btn-accent' : ''}`}
                  >
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="star" size={13} />
                      <span>{allCluesCollected ? '启动三棱镜' : '查看主棱镜'}</span>
                    </span>
                  </button>
                ) : nearbyClue ? (
                  <button
                    type="button"
                    onClick={() => startClueCutscene(nearbyClue)}
                    className="px-btn px-btn-accent max-w-full"
                  >
                    <PixelUiIcon name="sparkle" size={13} />
                    <span className="truncate">{nearbyClue.label}</span>
                  </button>
                ) : showHints &&
                  floorId === 'clockwork' &&
                  !gearClutchEngaged &&
                  foundClues.includes('counterweight_pin') ? (
                  <button
                    type="button"
                    onClick={handlePullGearClutchLever}
                    className="px-btn px-btn-accent"
                  >
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="settings" size={13} />
                      <span>扳下离合闸杆</span>
                    </span>
                  </button>
                ) : showHints &&
                  floorId === 'lantern_deck' &&
                  !beaconShutterOpen &&
                  fresnelCompleted ? (
                  <button
                    type="button"
                    onClick={handlePullFresnelShutterLever}
                    className="px-btn px-btn-accent"
                  >
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="wand" size={13} />
                      <span>拉起光闸</span>
                    </span>
                  </button>
                ) : nextObjective && nextObjective.floorId !== floorId && targetFloorDef ? (
                  <button
                    type="button"
                    disabled={cinematicTransitionPending}
                    onClick={() => {
                      if (!muted) horrorAudio.playMetalClank();
                      enterFloor(
                        nextObjective.floorId,
                        targetFloorDef.floorNumber > currentFloor.floorNumber
                          ? 'left'
                          : 'right'
                      );
                    }}
                    className="px-btn px-btn-accent disabled:opacity-55"
                  >
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="compass" size={13} />
                      <span>去{targetFloorDef.floorNumber}F →</span>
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
                    if (finaleTimerRef.current !== null || liveRef.current.symphonyAnimating) {
                      return;
                    }
                    setExitConfirmOpen(false);
                    handleExitLighthouse();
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
        title="潮汐灯塔海难谜案"
        entries={backlog.entries}
        theme="mystery"
      />

      {/* BESPOKE TACTILE INTERACTIVE MINI-GAMES MODAL (`lighthouse_clockwork` & `lighthouse_fresnel`) */}
      <MysteryMinigameModal
        gameId={activeMinigame}
        onComplete={handleMinigameComplete}
        onClose={handleMinigameClose}
        muted={muted}
      />

      {/* 16+ BESPOKE TABOO JUMPSCARE DEATH SEQUENCE MODAL */}
      <HorrorDeathSequenceModal
        deathId={activeDeathId}
        character={character}
        muted={muted}
        onRetry={() => {
          clearAllWalkInputs();
          setActiveDeathId(null);
          const all = loadHorrorDeaths();
          setLighthouseDeathCount(
            LIGHTHOUSE_DEATH_IDS.filter((id) => all.includes(id)).length
          );
        }}
        onExit={handleExitLighthouse}
      />
    </div>
  );
}
