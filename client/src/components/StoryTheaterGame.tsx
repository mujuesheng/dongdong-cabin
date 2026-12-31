import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Lock,
  Map as MapIcon,
  Play,
  RotateCcw,
  Skull,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  collectAllDeathsFromBook,
  loadStoryTheaterSave,
  recordStoryClear,
  recordStoryClimaxReward,
  recordStoryDeath,
  saveStoryCheckpoint,
  trySaveStoryTheaterSave,
  type StoryActDef,
  type StoryActorSpecies,
  type StoryBookDef,
  type StoryBookId,
  type StoryChoiceOption,
  type StoryDeathGagAnim,
  type StoryDialogueBeat,
  type StoryRenderActor,
  type StoryTheaterSaveState,
} from '../lib/storyTheaterTypes';
import {
  STAGE_H,
  STAGE_W,
  disposeStoryTheaterRendererCaches,
  getStoryEffectiveWalkBounds,
  renderStoryActorPreview,
  renderStoryStage,
} from '../lib/storyTheaterRenderer';
import {
  approachMechanismProgress,
  cancelCinematicShot,
  createCinematicCameraState,
  stepCinematicCamera,
  triggerCinematicShot,
  type CinematicCameraState,
  type CinematicShotConfig,
} from '../lib/cinematicCamera';
import { horrorAudio } from '../lib/horrorTheaterEngine';
import { disposePixelcoreLightingResources } from '../lib/pixelcoreLighting2D';
import { disposeStoryActorSpriteCache } from '../lib/storyTheaterActors';
import { soundEngine } from '../lib/sound';
import { StudioAudioPlayer, type StudioTrackSource } from '../lib/studioAudioPlayer';
import { worldBgmEngine } from '../lib/worldBgm';
import {
  isElementOccludedByBlockingDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { tryAddTownHoneyCoins } from '../lib/townEconomy';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';
import { StorySpeakerPortrait } from './PixelPortrait';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import {
  MysteryMinigameModal,
  type MysteryMinigameId,
} from './MysteryInteractiveMinigames';
import {
  StoryBacklogModal,
  StoryBacklogTriggerButton,
  useStoryBacklog,
} from './StoryBacklogModal';

export interface StoryTheaterGameProps {
  book: StoryBookDef;
  onExit: () => void;
  onOpenMap?: () => void;
}

type TheaterPhase = 'lobby' | 'playing' | 'death_gag' | 'ending';
type ActStep = 'intro' | 'walk' | 'post_walk' | 'choice' | 'success';

interface LiveActorState extends StoryRenderActor {
  targetX: number | null;
  targetY: number | null;
  hopTimer: number;
  hopDuration: number;
  vx: number;
  vy: number;
  squashY: number;
  dustTimer: number;
}

interface ActiveDeathState {
  id: string;
  title: string;
  desc: string;
  comment: string;
  gag: StoryDeathGagAnim;
  isNew: boolean;
}

const BGM_TRACKS: Record<StoryActDef['bgmMood'], StudioTrackSource> = {
  cozy: { id: 'story_cozy', primaryUrl: './music/living.mp3' },
  tense: { id: 'story_tense', primaryUrl: './music/train.mp3' },
  dramatic: { id: 'story_dramatic', primaryUrl: './music/dungeon_boss.mp3' },
  triumph: { id: 'story_triumph', primaryUrl: './music/dungeon_reward.mp3' },
};

const GAG_ICON: Record<StoryDeathGagAnim, PixelUiIconName> = {
  truck: 'warning',
  zap: 'sparkle',
  security: 'shield',
  collapse: 'skull',
  freeze: 'winter',
};

function stripStoryUiEmoji(text: string): string {
  return text
    .replace(/\u{1F36F}/gu, '蜜罐币')
    .replace(/[\p{Extended_Pictographic}\uFE0E\uFE0F\u200D]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function getStoryBookIcon(bookId?: string): PixelUiIconName {
  if (bookId === 'gaokao') return 'books';
  if (bookId === 'zhenjiaqianjin' || bookId === 'zhenjia') return 'crown';
  if (bookId === 'moshi') return 'shield';
  return 'book';
}

interface ClimaxMinigameSpec {
  actId: number;
  gameId: MysteryMinigameId;
  propX: number;
  propY: number;
  propIcon: PixelUiIconName;
  propEmoji: string;
  propLabel: string;
  shortBtnLabel: string;
  rewardToast: string;
  shot: CinematicShotConfig;
}

const CLIMAX_MINIGAME_MAP: Record<StoryBookId, ClimaxMinigameSpec> = {
  gaokao: {
    actId: 9,
    gameId: 'gaokao_omr_decrypt',
    propX: 320,
    propY: 312,
    propIcon: 'sparkle',
    propEmoji: '◆',
    propLabel: '紫外核对723分原卷',
    shortBtnLabel: '紫外验卷',
    rewardToast: '紫外核对完成 · 换分伪符已碎裂！额外奖励 +25 蜜罐币！',
    shot: {
      focusX: 320,
      focusY: 162,
      zoom: 1.64,
      durationSec: 2.7,
      shakeAmp: 3.6,
      caption: '紫外核对完成 · 换分伪符轰然碎裂！',
      accentHex: '#c084fc',
      rimTint: '#2e1065',
    },
  },
  zhenjiaqianjin: {
    actId: 9,
    gameId: 'zhenjia_vault_equity',
    propX: 294,
    propY: 296,
    propIcon: 'lock',
    propEmoji: '◆',
    propLabel: '昭盛51%股权密匣',
    shortBtnLabel: '股权密匣',
    rewardToast: '昭盛 51% 股权密匣弹开并同步直播推闸！额外奖励 +25 蜜罐币！',
    shot: {
      focusX: 294,
      focusY: 184,
      zoom: 1.62,
      durationSec: 2.7,
      shakeAmp: 3.5,
      caption: '51% 股权密匣弹开 · 全城大屏直连推闸！',
      accentHex: '#fbbf24',
      rimTint: '#451a03',
    },
  },
  moshi: {
    actId: 4,
    gameId: 'moshi_bunker_seal',
    propX: 336,
    propY: 318,
    propIcon: 'shield',
    propEmoji: '◆',
    propLabel: '防爆铁门三栓焊封',
    shortBtnLabel: '防爆焊封',
    rewardToast: '雾岭防爆铁门三栓焊封＋太阳能电网配平完成！额外奖励 +25 蜜罐币！',
    shot: {
      focusX: 336,
      focusY: 184,
      zoom: 1.66,
      durationSec: 2.8,
      shakeAmp: 4.0,
      caption: '防爆铁门三栓液压焊封 · 太阳能电网满载锁定！',
      accentHex: '#34d399',
      rimTint: '#064e3b',
    },
  },
};

function resolveStoryPxTheme(bookId?: string): string {
  if (!bookId) return 'mystery';
  if (bookId === 'gaokao') return 'school';
  if (bookId === 'zhenjiaqianjin' || bookId === 'zhenjia') return 'zhaosheng';
  if (bookId === 'moshi') return 'fortress';
  return 'mystery';
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

const VN_AUTO_SPEED_STORAGE_KEY = 'dongdong_vn_auto_speed_v1';
type VnAutoPlaySpeed = 1 | 1.5 | 2;
const VN_AUTO_SPEED_OPTIONS: readonly VnAutoPlaySpeed[] = [1, 1.5, 2];

function loadVnAutoSpeed(): VnAutoPlaySpeed {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 1;
    const raw = window.localStorage.getItem(VN_AUTO_SPEED_STORAGE_KEY);
    if (raw === '1.5') return 1.5;
    if (raw === '2') return 2;
    if (raw === '1') return 1;
  } catch {
    // Ignore storage quota or restricted context errors
  }
  return 1;
}

function saveVnAutoSpeed(speed: VnAutoPlaySpeed): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(VN_AUTO_SPEED_STORAGE_KEY, String(speed));
  } catch {
    // Ignore storage quota or restricted context errors
  }
}

function nextVnAutoSpeed(current: VnAutoPlaySpeed): VnAutoPlaySpeed {
  const idx = VN_AUTO_SPEED_OPTIONS.indexOf(current);
  return VN_AUTO_SPEED_OPTIONS[(idx + 1) % VN_AUTO_SPEED_OPTIONS.length];
}

function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function isInteractiveControlTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(
    target.closest(
      'button, a[href], [role="button"], [role="menuitem"], [role="tab"], [role="checkbox"], [role="switch"], summary'
    )
  );
}

function exitActiveModalFullscreen(muted = false): boolean {
  const fsModals = Array.from(
    document.querySelectorAll<HTMLElement>('.px-modal[data-px-fullscreen="true"]')
  ).filter((el) => el.getClientRects().length > 0);
  const topFs = fsModals[fsModals.length - 1];
  if (!topFs) return false;
  topFs.removeAttribute('data-px-fullscreen');
  const fsBtn = topFs.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
  fsBtn?.setAttribute('aria-pressed', 'false');
  if (!muted) soundEngine.playClick();
  window.requestAnimationFrame(() => {
    window.dispatchEvent(new Event('resize'));
  });
  return true;
}

function playBeatFoleySfx(beat: StoryDialogueBeat): void {
  const txt = `${beat.text} ${beat.systemNote ?? ''}`;
  const hasEnvelopePose = beat.actions?.some((a) => a.pose === 'hold_envelope');

  // Material-accurate contextual foley
  let playedContextFoley = false;
  if (
    hasEnvelopePose ||
    /信封|合同|账本|密档|日记|考卷|答题卡|病历|截图|通知书|录取|纸|账单/.test(txt)
  ) {
    horrorAudio.playPaperRustle();
    playedContextFoley = true;
  }
  if (/玻璃|碎|砸|粉饼|水晶|香槟|镜子|瓷/.test(txt)) {
    horrorAudio.playGlassChime();
    playedContextFoley = true;
  }
  if (/铁门|钢门|钢闸|保险箱|防爆|焊死|锁死/.test(txt)) {
    horrorAudio.playLeverPull();
    horrorAudio.playHeavyStoneSlide(1.3);
    playedContextFoley = true;
  } else if (/合闸|电网|开关|遥控器|音控台|总控台|断电/.test(txt)) {
    horrorAudio.playLeverPull();
    playedContextFoley = true;
  }

  const sfx = beat.sfx;
  if (!sfx || sfx === 'none') return;
  switch (sfx) {
    case 'click':
      if (!playedContextFoley) horrorAudio.playButtonPress();
      break;
    case 'shock':
      horrorAudio.playMetalClank();
      soundEngine.playHit();
      break;
    case 'pact':
      horrorAudio.playStaticBurst(0.32);
      horrorAudio.playTabooWarning();
      soundEngine.playSlash();
      break;
    case 'heal':
      soundEngine.playHeal();
      break;
    case 'triumph':
      horrorAudio.playLockUnlock();
      soundEngine.playSecretUnlock();
      break;
    case 'cat':
      soundEngine.playCatMeow();
      break;
  }
}

export const StoryTheaterGame: React.FC<StoryTheaterGameProps> = ({
  book,
  onExit,
  onOpenMap,
}) => {
  const [save, setSave] = useState<StoryTheaterSaveState>(() => loadStoryTheaterSave());
  const [phase, setPhase] = useState<TheaterPhase>('lobby');
  const [actIndex, setActIndex] = useState<number>(0);
  const [actRunNonce, setActRunNonce] = useState(0);
  const [actStep, setActStep] = useState<ActStep>('intro');
  const [beatIndex, setBeatIndex] = useState<number>(0);
  const [successBeats, setSuccessBeats] = useState<StoryDialogueBeat[]>([]);
  const [typedChars, setTypedChars] = useState<number>(0);
  const [walkNear, setWalkNear] = useState<boolean>(false);

  const [activeDeath, setActiveDeath] = useState<ActiveDeathState | null>(null);
  const [deathCardReady, setDeathCardReady] = useState<boolean>(false);
  const [firstClearBonus, setFirstClearBonus] = useState<boolean>(false);
  const [clearSaveError, setClearSaveError] = useState<string | null>(null);

  const [muted, setMuted] = useState<boolean>(() => worldBgmEngine.getStatus().muted);
  const [externalMuted, setExternalMuted] = useState<boolean>(() =>
    worldBgmEngine.hasExternalMuteOtherThan('story_theater')
  );
  const [isTabHidden, setIsTabHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );
  const [isDialogTopmost, setIsDialogTopmost] = useState<boolean>(true);
  const mutedRef = useRef<boolean>(muted);
  mutedRef.current = muted;
  const effectiveMuted = muted || worldBgmEngine.getStatus().muted || externalMuted;
  const isAudioMuted = () =>
    mutedRef.current ||
    worldBgmEngine.getStatus().muted ||
    worldBgmEngine.hasExternalMuteOtherThan('story_theater');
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
    if (!nextMuted && !worldBgmEngine.hasExternalMuteOtherThan('story_theater')) {
      audioRef.current?.unlock();
    }
  }, []);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [showHints, setShowHints] = useState<boolean>(false);
  const [showDeathGallery, setShowDeathGallery] = useState<boolean>(false);
  const [showActDrawer, setShowActDrawer] = useState<boolean>(false);
  const [showBacklog, setShowBacklog] = useState<boolean>(false);
  const backlog = useStoryBacklog(240);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [dialogueMode, setDialogueMode] = useState<'bubble' | 'footer'>('bubble');
  const [autoPlay, setAutoPlay] = useState<boolean>(false);
  const [autoSpeed, setAutoSpeed] = useState<VnAutoPlaySpeed>(() => loadVnAutoSpeed());
  const autoSpeedRef = useRef<VnAutoPlaySpeed>(autoSpeed);
  autoSpeedRef.current = autoSpeed;
  const backdropDownRef = useRef<boolean>(false);
  const mobileMenuBackdropDownRef = useRef<boolean>(false);
  const [activeMinigame, setActiveMinigame] = useState<MysteryMinigameId | null>(null);
  const [climaxSolvedThisRun, setClimaxSolvedThisRun] = useState<boolean>(false);
  const [minigameRewardToast, setMinigameRewardToast] = useState<string | null>(null);
  const [speakerAnchor, setSpeakerAnchor] = useState<{
    actorId: string;
    x: number;
    y: number;
  } | null>(null);

  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const audioRef = useRef<StudioAudioPlayer | null>(null);
  const pendingPostWalkRef = useRef<boolean>(false);
  const showHintsRef = useRef<boolean>(false);
  const climaxSolvedRef = useRef<boolean>(false);
  const modalOpenRef = useRef<boolean>(false);
  const rewardToastTimerRef = useRef<number | null>(null);
  const windowBlurredRef = useRef<boolean>(false);
  const [isWindowBlurred, setIsWindowBlurred] = useState<boolean>(false);

  showHintsRef.current = showHints;
  climaxSolvedRef.current = climaxSolvedThisRun;
  const isAnyOverlayModalOpen =
    showBacklog ||
    showDeathGallery ||
    showActDrawer ||
    mobileMenuOpen ||
    activeMinigame !== null;
  modalOpenRef.current = isAnyOverlayModalOpen;

  const climaxSpec = CLIMAX_MINIGAME_MAP[book.id];

  useEffect(() => {
    if (phase !== 'playing') {
      setAutoPlay(false);
    }
  }, [phase]);

  useEffect(() => {
    backdropDownRef.current = false;
  }, [showDeathGallery, showActDrawer]);

  useEffect(() => {
    mobileMenuBackdropDownRef.current = false;
  }, [mobileMenuOpen]);

  useEffect(() => {
    const syncTopmost = () => {
      setIsDialogTopmost(!isElementOccludedByBlockingDialog(rootRef.current));
    };
    syncTopmost();
    return subscribeVisibleDialogs(syncTopmost);
  }, [phase]);

  useEffect(() => {
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === VN_AUTO_SPEED_STORAGE_KEY) {
        const next = loadVnAutoSpeed();
        autoSpeedRef.current = next;
        setAutoSpeed(next);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const toggleAutoPlay = useCallback(() => {
    if (!isAudioMuted()) soundEngine.playClick();
    setAutoPlay((prev) => !prev);
  }, []);

  const cycleAutoSpeed = useCallback(() => {
    if (!isAudioMuted()) soundEngine.playClick();
    const next = nextVnAutoSpeed(autoSpeedRef.current);
    autoSpeedRef.current = next;
    saveVnAutoSpeed(next);
    setAutoSpeed(next);
  }, []);

  useEffect(() => {
    return () => {
      if (rewardToastTimerRef.current !== null) {
        window.clearTimeout(rewardToastTimerRef.current);
      }
    };
  }, []);

  const allDeaths = useMemo(() => collectAllDeathsFromBook(book), [book]);
  const validDeathIdSet = useMemo(() => new Set(allDeaths.map((d) => d.id)), [allDeaths]);
  const discoveredDeathIds = useMemo(
    () => (save.discoveredDeaths[book.id] ?? []).filter((id) => validDeathIdSet.has(id)),
    [save.discoveredDeaths, book.id, validDeathIdSet]
  );
  const checkpointAct = clamp(save.checkpointAct[book.id] ?? 0, 0, Math.max(0, book.acts.length - 1));
  const bookCleared = save.clearedBooks.includes(book.id);
  const climaxRewardClaimed = Boolean(save.climaxRewardBookIds?.includes(book.id));
  const maxUnlockedAct = bookCleared ? Math.max(0, book.acts.length - 1) : checkpointAct;

  const currentAct: StoryActDef | undefined = book.acts[actIndex] ?? book.acts[0];

  const protagonistSpecies: StoryActorSpecies = useMemo(() => {
    const firstAct = book.acts[0];
    const playerActor = firstAct?.actors.find((a) => a.isPlayer) ?? firstAct?.actors[0];
    return playerActor?.species ?? 'snow_fox';
  }, [book]);

  const protagonistOutfitColor: string | undefined = useMemo(() => {
    const firstAct = book.acts[0];
    const playerActor = firstAct?.actors.find((a) => a.isPlayer) ?? firstAct?.actors[0];
    return playerActor?.outfitColor;
  }, [book]);

  // Current active beat array & beat object
  const activeBeats: StoryDialogueBeat[] = useMemo(() => {
    if (!currentAct) return [];
    if (actStep === 'intro') return currentAct.introBeats;
    if (actStep === 'post_walk') return currentAct.postWalkBeats ?? [];
    if (actStep === 'success') return successBeats;
    return [];
  }, [currentAct, actStep, successBeats]);

  const currentBeat: StoryDialogueBeat | null =
    phase === 'playing' &&
    (actStep === 'intro' || actStep === 'post_walk' || actStep === 'success') &&
    activeBeats[beatIndex]
      ? activeBeats[beatIndex]
      : null;

  // Mutable 60 FPS live loop state (zero per-frame React re-renders)
  const liveRef = useRef<{
    actors: LiveActorState[];
    keys: { up: boolean; down: boolean; left: boolean; right: boolean };
    walkTarget: { x: number; y: number; triggerOnArrive: boolean } | null;
    activeFx: NonNullable<StoryDialogueBeat['fx']>;
    fxStartTime: number;
    projectorRevealed: boolean;
    cinematicCam: CinematicCameraState;
    climaxMechanismOpen: boolean;
    climaxMechanismProgress: number;
    deathGag: {
      anim: StoryDeathGagAnim;
      deathId?: string;
      startTime: number;
      duration: number;
      targetX: number;
      targetY: number;
    } | null;
    elapsed: number;
    walkTriggered: boolean;
    lastSpeakerAnchor: { actorId: string; x: number; y: number } | null;
  }>({
    actors: [],
    keys: { up: false, down: false, left: false, right: false },
    walkTarget: null,
    activeFx: 'none',
    fxStartTime: 0,
    projectorRevealed: false,
    cinematicCam: createCinematicCameraState(),
    climaxMechanismOpen: false,
    climaxMechanismProgress: 0,
    deathGag: null,
    elapsed: 0,
    walkTriggered: false,
    lastSpeakerAnchor: null,
  });

  // Reset per-run mini-game completion, timers, drawers, liveRef & auto-play state cleanly if book prop switches
  useEffect(() => {
    if (rewardToastTimerRef.current !== null) {
      window.clearTimeout(rewardToastTimerRef.current);
      rewardToastTimerRef.current = null;
    }
    climaxSolvedRef.current = false;
    pendingPostWalkRef.current = false;
    liveRef.current.keys = { up: false, down: false, left: false, right: false };
    liveRef.current.walkTarget = null;
    liveRef.current.deathGag = null;
    liveRef.current.walkTriggered = false;
    liveRef.current.activeFx = 'none';
    liveRef.current.projectorRevealed = false;
    liveRef.current.climaxMechanismOpen = false;
    liveRef.current.climaxMechanismProgress = 0;
    liveRef.current.lastSpeakerAnchor = null;
    cancelCinematicShot(liveRef.current.cinematicCam);
    setSave(loadStoryTheaterSave());
    setPhase('lobby');
    setActIndex(0);
    setActStep('intro');
    setBeatIndex(0);
    setSuccessBeats([]);
    setTypedChars(0);
    setWalkNear(false);
    setActiveDeath(null);
    setDeathCardReady(false);
    setFirstClearBonus(false);
    setClearSaveError(null);
    setClimaxSolvedThisRun(false);
    setActiveMinigame(null);
    setMinigameRewardToast(null);
    setShowBacklog(false);
    setShowDeathGallery(false);
    setShowActDrawer(false);
    setMobileMenuOpen(false);
    setAutoPlay(false);
    setAutoSpeed(loadVnAutoSpeed());
    backlog.clearEntries();
  }, [book.id, backlog.clearEntries]);

  useEffect(() => {
    const onSaveSlotChanged = () => {
      if (rewardToastTimerRef.current !== null) {
        window.clearTimeout(rewardToastTimerRef.current);
        rewardToastTimerRef.current = null;
      }
      climaxSolvedRef.current = false;
      pendingPostWalkRef.current = false;
      liveRef.current.keys = { up: false, down: false, left: false, right: false };
      liveRef.current.walkTarget = null;
      liveRef.current.deathGag = null;
      liveRef.current.walkTriggered = false;
      liveRef.current.activeFx = 'none';
      liveRef.current.projectorRevealed = false;
      liveRef.current.climaxMechanismOpen = false;
      liveRef.current.climaxMechanismProgress = 0;
      liveRef.current.lastSpeakerAnchor = null;
      cancelCinematicShot(liveRef.current.cinematicCam);
      setSave(loadStoryTheaterSave());
      setAutoSpeed(loadVnAutoSpeed());
      setPhase('lobby');
      setActIndex(0);
      setActStep('intro');
      setBeatIndex(0);
      setSuccessBeats([]);
      setTypedChars(0);
      setWalkNear(false);
      setActiveDeath(null);
      setDeathCardReady(false);
      setFirstClearBonus(false);
      setClearSaveError(null);
      setClimaxSolvedThisRun(false);
      setActiveMinigame(null);
      setMinigameRewardToast(null);
      setShowBacklog(false);
      setShowDeathGallery(false);
      setShowActDrawer(false);
      setMobileMenuOpen(false);
      setAutoPlay(false);
      backlog.clearEntries();
    };
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    return () => window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
  }, [backlog.clearEntries]);

  // ---- Studio BGM Engine ----
  useEffect(() => {
    const initialBgm = worldBgmEngine.getStatus();
    const initialEffectiveMuted =
      mutedRef.current ||
      initialBgm.muted ||
      worldBgmEngine.hasExternalMuteOtherThan('story_theater');
    const player = new StudioAudioPlayer({
      volume: initialBgm.volume,
      volumeCeiling: 0.68,
      muted: initialEffectiveMuted,
    });
    audioRef.current = player;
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
      const nextExternalMuted = worldBgmEngine.hasExternalMuteOtherThan('story_theater');
      setExternalMuted(nextExternalMuted);
      player.setMuted(mutedRef.current || status.muted || nextExternalMuted);
    });
    return () => {
      unsubBgm();
      player.dispose(0.35);
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onVisibilityChange = () => {
      setIsTabHidden(document.hidden);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  useEffect(
    () => () => {
      horrorAudio.dispose();
      disposeStoryTheaterRendererCaches();
      disposePixelcoreLightingResources();
      disposeStoryActorSpriteCache();
    },
    []
  );

  useEffect(() => {
    const player = audioRef.current;
    if (!player) return;
    const effectiveMuted =
      muted ||
      worldBgmEngine.getStatus().muted ||
      worldBgmEngine.hasExternalMuteOtherThan('story_theater');
    player.setMuted(effectiveMuted);
    if (!effectiveMuted) {
      player.unlock();
    }
  }, [muted]);

  useEffect(() => {
    const player = audioRef.current;
    if (!player) return;
    if (phase === 'lobby') {
      player.play(BGM_TRACKS.cozy, 0.85);
    } else if (phase === 'ending') {
      player.play(BGM_TRACKS.triumph, 0.85);
    } else if (phase === 'playing' && currentAct) {
      player.play(BGM_TRACKS[currentAct.bgmMood] ?? BGM_TRACKS.cozy, 0.85);
    }
  }, [phase, currentAct]);

  // ---- Initialize Act Helpers ----
  const initLiveActorsFromAct = useCallback((act: StoryActDef) => {
    const effBounds = getStoryEffectiveWalkBounds(act.stage, act.walkBounds);
    liveRef.current.actors = act.actors.map((a) => {
      const layer = a.layer ?? 'stage';
      const ax = layer === 'stage' ? clamp(a.x, effBounds.minX, effBounds.maxX) : a.x;
      const ay = layer === 'stage' ? clamp(a.y, effBounds.minY, effBounds.maxY) : a.y;
      return {
        id: a.id,
        name: a.name,
        title: a.title,
        species: a.species,
        x: ax,
        y: ay,
        facing: a.facing,
        pose: a.pose ?? 'idle',
        emote: a.emote ?? 'none',
        isPlayer: a.isPlayer,
        outfitColor: a.outfitColor,
        layer,
        walking: false,
        hopOffset: 0,
        isSpeaking: false,
        targetX: null,
        targetY: null,
        hopTimer: 0,
        hopDuration: 0.36,
        vx: 0,
        vy: 0,
        squashY: 1,
        dustTimer: 0,
      };
    });
    liveRef.current.walkTarget = null;
    liveRef.current.activeFx = 'none';
    liveRef.current.fxStartTime = liveRef.current.elapsed;
    liveRef.current.projectorRevealed = false;
    cancelCinematicShot(liveRef.current.cinematicCam);
    liveRef.current.climaxMechanismOpen = act.id === climaxSpec.actId && climaxSolvedRef.current;
    liveRef.current.climaxMechanismProgress = liveRef.current.climaxMechanismOpen ? 1 : 0;
    liveRef.current.deathGag = null;
    liveRef.current.walkTriggered = false;
    liveRef.current.keys = { up: false, down: false, left: false, right: false };
    liveRef.current.lastSpeakerAnchor = null;
    setSpeakerAnchor(null);
    setWalkNear(false);
  }, [climaxSpec.actId]);

  const startAct = useCallback(
    (idx: number) => {
      const clampedIdx = clamp(idx, 0, Math.max(0, book.acts.length - 1));
      const act = book.acts[clampedIdx];
      if (!act) return;

      if (phase === 'ending' || idx === 0 || book.acts[clampedIdx]?.id === climaxSpec.actId) {
        climaxSolvedRef.current = false;
        setClimaxSolvedThisRun(false);
      }

      if (!isAudioMuted()) horrorAudio.playWoodDoorCreak();
      pendingPostWalkRef.current = false;
      setActiveMinigame(null);

      const updatedSave = saveStoryCheckpoint(book.id, clampedIdx);
      setSave(updatedSave);
      setActIndex(clampedIdx);
      setActRunNonce((n) => n + 1);
      setSuccessBeats([]);
      setActiveDeath(null);
      setDeathCardReady(false);
      setClearSaveError(null);
      initLiveActorsFromAct(act);

      if (act.introBeats.length > 0) {
        setActStep('intro');
        setBeatIndex(0);
      } else if (act.walkObjective) {
        setActStep('walk');
        setBeatIndex(0);
      } else {
        setActStep('choice');
        setBeatIndex(0);
      }
      setTypedChars(0);
      setPhase('playing');
      setShowActDrawer(false);
    },
    [book, climaxSpec.actId, initLiveActorsFromAct, phase]
  );

  // ---- Apply Choreographed Beat Actions & FX whenever currentBeat changes ----
  useEffect(() => {
    const live = liveRef.current;
    if (!currentBeat || phase !== 'playing') {
      live.lastSpeakerAnchor = null;
      setSpeakerAnchor(null);
      return;
    }

    setTypedChars(0);

    // Highlight active speaker & snap floating pixel speech bubble anchor
    let speakingActor: LiveActorState | null = null;
    for (const actor of live.actors) {
      const matched = Boolean(
        (currentBeat.speakerId && actor.id === currentBeat.speakerId) ||
          (!currentBeat.speakerId && actor.name === currentBeat.speakerName)
      );
      actor.isSpeaking = matched;
      if (matched && !speakingActor) {
        speakingActor = actor;
      }
    }

    if (speakingActor) {
      const nextAnchor = { actorId: speakingActor.id, x: speakingActor.x, y: speakingActor.y };
      live.lastSpeakerAnchor = nextAnchor;
      setSpeakerAnchor(nextAnchor);
    } else {
      live.lastSpeakerAnchor = null;
      setSpeakerAnchor(null);
    }

    // Apply choreographed actions
    if (currentBeat.actions) {
      const effBounds = getStoryEffectiveWalkBounds(currentAct.stage, currentAct.walkBounds);
      for (const act of currentBeat.actions) {
        const target = live.actors.find((a) => a.id === act.actorId);
        if (!target) continue;
        if (typeof act.moveToX === 'number') {
          target.targetX =
            target.layer === 'stage' ? clamp(act.moveToX, effBounds.minX, effBounds.maxX) : act.moveToX;
        }
        if (typeof act.moveToY === 'number') {
          target.targetY =
            target.layer === 'stage' ? clamp(act.moveToY, effBounds.minY, effBounds.maxY) : act.moveToY;
        }
        if (act.facing) target.facing = act.facing;
        if (act.pose) target.pose = act.pose;
        if (act.emote !== undefined) {
          target.emote = act.emote;
          const fxX = clamp(target.x / STAGE_W, 0.04, 0.96);
          const fxY = Math.max(0.15, (target.y - 54) / STAGE_H);
          if (act.emote === 'sparkle' || act.emote === 'idea') {
            koiRef.current?.burst(fxX, fxY, '#fbbf24', { count: 6, speed: 68 });
          } else if (act.emote === 'shock' || act.emote === 'anger') {
            koiRef.current?.burst(fxX, fxY, '#f43f5e', { count: 6, speed: 82 });
          } else if (act.emote === 'heartbreak') {
            koiRef.current?.burst(fxX, fxY, '#ec4899', { count: 5, speed: 52 });
          }
        }
        if (act.hop) {
          target.hopTimer = 0.36;
          target.hopDuration = 0.36;
          target.squashY = 1.18;
        }
      }
    }

    // Apply visual FX — reserve full camera zoom EXCLUSIVELY for major projector/climax reveals
    // so ordinary dialogue beats NEVER cause repeated zoom-in/zoom-out or bubble overlap!
    const fx = currentBeat.fx ?? 'none';
    live.activeFx = fx;
    live.fxStartTime = live.elapsed;

    if (fx === 'projector_reveal') {
      live.projectorRevealed = true;
      koiRef.current?.burst(0.5, 0.3, '#38bdf8', { count: 18, speed: 145 });
      triggerCinematicShot(live.cinematicCam, {
        focusX: 320,
        focusY: 132,
        zoom: 1.54,
        durationSec: 2.3,
        shakeAmp: 2.4,
        caption: '◆ 全场巨幕实锤公开！',
        accentHex: '#38bdf8',
        shotKey: `projector_${currentAct?.id ?? 0}`,
      });
    } else if (fx === 'pact_glitch') {
      koiRef.current?.electricHit(0.75, 0.45, '#c084fc', 10);
    } else if (fx === 'confetti') {
      koiRef.current?.victoryShower(0.5, 0.4, 24);
    }

    // Play material-accurate foley SFX
    if (!isAudioMuted()) playBeatFoleySfx(currentBeat);
  }, [currentBeat, phase, currentAct, actRunNonce]);

  // ---- Typewriter Effect ----
  const fullBeatText = currentBeat?.text ?? '';
  const isTypewriterDone = typedChars >= fullBeatText.length;

  useEffect(() => {
    if (!currentBeat || phase !== 'playing' || isTabHidden) return;
    if (!isDialogTopmost || isAnyOverlayModalOpen) return;
    if (typedChars >= fullBeatText.length) return;

    const charDelayMs = autoPlay ? Math.max(10, Math.round(24 / autoSpeed)) : 24;
    const timer = window.setTimeout(() => {
      setTypedChars((c) => Math.min(fullBeatText.length, c + 1));
    }, charDelayMs);
    return () => window.clearTimeout(timer);
  }, [
    currentBeat,
    phase,
    isTabHidden,
    isDialogTopmost,
    isAnyOverlayModalOpen,
    typedChars,
    fullBeatText,
    autoPlay,
    autoSpeed,
  ]);

  // ---- Transition after reaching Walk Objective (with Climax Tactile Mini-Game Hook!) ----
  const proceedAfterWalk = useCallback(() => {
    if (!currentAct) return;
    setTypedChars(0);
    if (currentAct.postWalkBeats && currentAct.postWalkBeats.length > 0) {
      setActStep('post_walk');
      setBeatIndex(0);
    } else {
      setActStep('choice');
      setBeatIndex(0);
    }
  }, [currentAct]);

  const completeWalkObjective = useCallback(() => {
    if (!currentAct || actStep !== 'walk' || liveRef.current.walkTriggered) return;
    liveRef.current.walkTriggered = true;
    liveRef.current.walkTarget = null;
    liveRef.current.keys = { up: false, down: false, left: false, right: false };

    const player = liveRef.current.actors.find((a) => a.isPlayer) ?? liveRef.current.actors[0];
    if (player) {
      player.walking = false;
      player.pose = 'idle';
      player.vx = 0;
      player.vy = 0;
      player.hopTimer = 0.3;
      player.hopDuration = 0.3;
      player.squashY = 1.18;
    }

    // Material-accurate foley SFX per book/stage mechanism
    if (!isAudioMuted()) {
      if (book.id === 'moshi') {
        horrorAudio.playLeverPull();
        horrorAudio.playHeavyStoneSlide(1.3);
      } else if (book.id === 'zhenjiaqianjin') {
        horrorAudio.playLeverPull();
        horrorAudio.playLockUnlock();
      } else if (currentAct.stage === 'bedroom_night') {
        horrorAudio.playWoodDoorCreak();
      } else if (currentAct.stage === 'exam_hall') {
        horrorAudio.playPaperRustle();
      } else {
        horrorAudio.playMetalClank();
      }
    }

    if (currentAct.walkObjective) {
      koiRef.current?.burst(
        currentAct.walkObjective.targetX / STAGE_W,
        currentAct.walkObjective.targetY / STAGE_H,
        '#fbbf24',
        { count: 18, speed: 130 }
      );
    }

    // Seamlessly pop open this book's bespoke climax tactile mini-game once per run!
    if (currentAct.id === climaxSpec.actId && !climaxSolvedRef.current) {
      pendingPostWalkRef.current = true;
      setActiveMinigame(climaxSpec.gameId);
      return;
    }

    proceedAfterWalk();
  }, [currentAct, actStep, book.id, climaxSpec, proceedAfterWalk]);

  const handleMinigameComplete = useCallback(
    (_gameId: MysteryMinigameId) => {
      setActiveMinigame(null);
      if (!isAudioMuted()) {
        horrorAudio.playLockUnlock();
        horrorAudio.playHeavyStoneSlide(1.8);
      }

      // Trigger cinematic close-up zoom, mechanical rumble shake & animated stage mechanism ONLY once (one-shot)!
      if (!liveRef.current.climaxMechanismOpen) {
        liveRef.current.climaxMechanismOpen = true;
        liveRef.current.climaxMechanismProgress = 0;
        triggerCinematicShot(liveRef.current.cinematicCam, climaxSpec.shot);
      } else {
        liveRef.current.climaxMechanismProgress = 1;
      }

      koiRef.current?.burst(
        climaxSpec.propX / STAGE_W,
        climaxSpec.propY / STAGE_H,
        climaxSpec.shot.accentHex ?? '#fbbf24',
        { count: 26, speed: 155 }
      );

      if (!climaxSolvedRef.current) {
        climaxSolvedRef.current = true;
        setClimaxSolvedThisRun(true);
        const latestSave = loadStoryTheaterSave();
        const alreadyClaimed = Boolean(latestSave.climaxRewardBookIds?.includes(book.id));
        let toastText = climaxSpec.rewardToast;
        let rewardFailed = false;
        if (!alreadyClaimed) {
          const { save: nextSave, prev, newlyClaimed, persisted } = recordStoryClimaxReward(book.id);
          if (!persisted) {
            trySaveStoryTheaterSave(prev);
            setSave(prev);
            climaxSolvedRef.current = false;
            setClimaxSolvedThisRun(false);
            rewardFailed = true;
            toastText = '存档写入失败，机关首通奖励暂未发放，请稍后重试。';
          } else if (newlyClaimed) {
            const credit = tryAddTownHoneyCoins(25, { skipArcadeMultiplier: true });
            if (!credit.ok) {
              trySaveStoryTheaterSave(prev);
              setSave(prev);
              climaxSolvedRef.current = false;
              setClimaxSolvedThisRun(false);
              rewardFailed = true;
              toastText = '蜜罐币存档写入失败，机关首通奖励暂未发放，请稍后重试。';
            } else {
              setSave(nextSave);
              if (typeof window !== 'undefined') {
                try {
                  window.dispatchEvent(new Event('dongdong:achievement-check'));
                } catch {
                  // ignore
                }
              }
            }
          } else {
            setSave(nextSave);
            if (typeof window !== 'undefined') {
              try {
                window.dispatchEvent(new Event('dongdong:achievement-check'));
              } catch {
                // ignore
              }
            }
          }
        } else {
          setSave(latestSave);
          toastText = climaxSpec.rewardToast.replace(
            /额外奖励\s*\+25\s*蜜罐币[！!]?/,
            '（本剧机关首通奖励已领取）'
          );
        }
        setMinigameRewardToast(toastText);
        if (rewardFailed) {
          if (!isAudioMuted()) soundEngine.playHurt();
        } else {
          backlog.pushEntry({
            speaker: '高潮机关破解',
            text: stripStoryUiEmoji(toastText),
            chapter: currentAct ? `第 ${actIndex + 1} 幕 · ${currentAct.title}` : book.title,
            tag: 'clue',
          });
        }
        if (rewardToastTimerRef.current !== null) {
          window.clearTimeout(rewardToastTimerRef.current);
        }
        rewardToastTimerRef.current = window.setTimeout(() => {
          setMinigameRewardToast(null);
        }, 4600);
      }

      if (pendingPostWalkRef.current) {
        pendingPostWalkRef.current = false;
        proceedAfterWalk();
      }
    },
    [actIndex, backlog.pushEntry, book.id, book.title, climaxSpec, currentAct, proceedAfterWalk]
  );

  const handleMinigameClose = useCallback(() => {
    setActiveMinigame(null);
    if (pendingPostWalkRef.current) {
      pendingPostWalkRef.current = false;
      proceedAfterWalk();
    }
  }, [proceedAfterWalk]);

  // ---- Advance Dialogue Beat ----
  const advanceBeat = useCallback(() => {
    if (phase !== 'playing' || !currentAct || activeMinigame || modalOpenRef.current) return;
    if (actStep !== 'intro' && actStep !== 'post_walk' && actStep !== 'success') return;

    if (!isTypewriterDone) {
      setTypedChars(fullBeatText.length);
      return;
    }

    if (!isAudioMuted()) horrorAudio.playPaperRustle();
    if (beatIndex + 1 < activeBeats.length) {
      setTypedChars(0);
      setBeatIndex((i) => i + 1);
      return;
    }

    // Current beat sequence finished!
    for (const actor of liveRef.current.actors) {
      actor.isSpeaking = false;
    }

    if (actStep === 'intro') {
      if (currentAct.walkObjective) {
        liveRef.current.walkTriggered = false;
        setActStep('walk');
      } else {
        setActStep('choice');
      }
      setBeatIndex(0);
    } else if (actStep === 'post_walk') {
      setActStep('choice');
      setBeatIndex(0);
    } else if (actStep === 'success') {
      if (actIndex + 1 < book.acts.length) {
        startAct(actIndex + 1);
      } else {
        // Final act cleared -> True Ending Celebration!
        const { save: nextSave, prev, firstClear, persisted } = recordStoryClear(book);
        let grantedFirstClear = false;
        let saveError: string | null = null;
        if (!persisted) {
          trySaveStoryTheaterSave(prev);
          setSave(prev);
          saveError = '存档写入失败，通关进度与首通蜜罐币暂未保存，请稍后重试。';
        } else if (firstClear && book.clearRewardCoins > 0) {
          const credit = tryAddTownHoneyCoins(book.clearRewardCoins, {
            skipArcadeMultiplier: true,
          });
          if (!credit.ok) {
            trySaveStoryTheaterSave(prev);
            setSave(prev);
            saveError = '蜜罐币存档写入失败，首通奖励暂未发放，请稍后重试。';
          } else {
            setSave(nextSave);
            grantedFirstClear = true;
          }
        } else {
          setSave(nextSave);
          grantedFirstClear = firstClear;
        }
        setFirstClearBonus(grantedFirstClear);
        setClearSaveError(saveError);
        backlog.pushEntry({
          speaker: '终章达成',
          text: `全剧通关「${book.title}」：${book.endingTitle}`,
          chapter: `第 ${actIndex + 1} 幕 · ${currentAct.title}`,
          tag: 'system',
        });
        if (saveError) {
          if (!isAudioMuted()) soundEngine.playHurt();
        } else {
          if (typeof window !== 'undefined') {
            try {
              window.dispatchEvent(new Event('dongdong:achievement-check'));
            } catch {
              // ignore
            }
          }
          if (!isAudioMuted()) {
            horrorAudio.playLockUnlock();
            soundEngine.playSecretUnlock();
          }
          koiRef.current?.victoryShower(0.5, 0.55, 36);
        }
        setPhase('ending');
      }
    }
  }, [
    phase,
    currentAct,
    activeMinigame,
    actStep,
    isTypewriterDone,
    fullBeatText.length,
    beatIndex,
    activeBeats.length,
    actIndex,
    backlog.pushEntry,
    book,
    startAct,
  ]);
  const advanceBeatRef = useRef(advanceBeat);
  advanceBeatRef.current = advanceBeat;

  // ---- Persisted VN Auto-Play Dwell Timer (1x / 1.5x / 2x) ----
  useEffect(() => {
    if (
      !autoPlay ||
      isTabHidden ||
      isWindowBlurred ||
      !isDialogTopmost ||
      phase !== 'playing' ||
      (actStep !== 'intro' && actStep !== 'post_walk' && actStep !== 'success') ||
      !currentBeat ||
      !isTypewriterDone ||
      isAnyOverlayModalOpen
    ) {
      return;
    }
    const baseDelayMs = Math.min(4600, Math.max(1350, 1100 + fullBeatText.length * 36));
    const delayMs = Math.max(550, Math.round(baseDelayMs / autoSpeed));
    const timer = window.setTimeout(() => {
      if (
        document.hidden ||
        windowBlurredRef.current ||
        isElementOccludedByBlockingDialog(rootRef.current)
      ) {
        return;
      }
      advanceBeatRef.current();
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [
    autoPlay,
    autoSpeed,
    isTabHidden,
    isWindowBlurred,
    isDialogTopmost,
    phase,
    actStep,
    currentBeat,
    isTypewriterDone,
    isAnyOverlayModalOpen,
    fullBeatText.length,
    actIndex,
    beatIndex,
  ]);

  // ---- Handle Dramatic Choice Selection ----
  const handleSelectOption = useCallback(
    (opt: StoryChoiceOption) => {
      if (phase !== 'playing' || actStep !== 'choice' || !currentAct || modalOpenRef.current) return;

      const chapterLabel = `第 ${actIndex + 1} 幕 · ${currentAct.title}`;
      backlog.pushEntry({
        speaker: '你的抉择',
        text: opt.sublabel ? `${opt.text}（${opt.sublabel}）` : opt.text,
        chapter: chapterLabel,
        tag: 'choice',
      });

      if (opt.correct) {
        if (!isAudioMuted()) soundEngine.playHeal();
        koiRef.current?.burst(0.5, 0.55, '#fbbf24', { count: 22, speed: 150 });
        if (opt.successBeats && opt.successBeats.length > 0) {
          setTypedChars(0);
          setSuccessBeats(opt.successBeats);
          setActStep('success');
          setBeatIndex(0);
        } else if (actIndex + 1 < book.acts.length) {
          startAct(actIndex + 1);
        } else {
          const { save: nextSave, prev, firstClear, persisted } = recordStoryClear(book);
          let grantedFirstClear = false;
          let saveError: string | null = null;
          if (!persisted) {
            trySaveStoryTheaterSave(prev);
            setSave(prev);
            saveError = '存档写入失败，通关进度与首通蜜罐币暂未保存，请稍后重试。';
          } else if (firstClear && book.clearRewardCoins > 0) {
            const credit = tryAddTownHoneyCoins(book.clearRewardCoins, {
              skipArcadeMultiplier: true,
            });
            if (!credit.ok) {
              trySaveStoryTheaterSave(prev);
              setSave(prev);
              saveError = '蜜罐币存档写入失败，首通奖励暂未发放，请稍后重试。';
            } else {
              setSave(nextSave);
              grantedFirstClear = true;
            }
          } else {
            setSave(nextSave);
            grantedFirstClear = firstClear;
          }
          setFirstClearBonus(grantedFirstClear);
          setClearSaveError(saveError);
          backlog.pushEntry({
            speaker: '终章达成',
            text: `全剧通关「${book.title}」：${book.endingTitle}`,
            chapter: chapterLabel,
            tag: 'system',
          });
          if (saveError) {
            if (!isAudioMuted()) soundEngine.playHurt();
          } else {
            if (typeof window !== 'undefined') {
              try {
                window.dispatchEvent(new Event('dongdong:achievement-check'));
              } catch {
                // ignore
              }
            }
            if (!isAudioMuted()) soundEngine.playSecretUnlock();
            koiRef.current?.victoryShower(0.5, 0.55, 36);
          }
          setPhase('ending');
        }
      } else {
        // Trigger Hilarious Death Gag!
        const gag: StoryDeathGagAnim = opt.deathGag ?? 'collapse';
        const deathId = opt.deathId ?? `act_${currentAct.id}_${opt.id}`;
        const { save: nextSave, isNew } = recordStoryDeath(book.id, deathId);
        setSave(nextSave);
        backlog.pushEntry({
          speaker: '翻车死局',
          text: `${opt.deathTitle || '离谱剧本翻车'}：${opt.deathDesc || '你做出了一个让副本系统当场宕机的神奇选择。'}`,
          chapter: chapterLabel,
          tag: 'system',
        });

        const player = liveRef.current.actors.find((a) => a.isPlayer) ?? liveRef.current.actors[0];
        const tx = player ? player.x : STAGE_W / 2;
        const ty = player ? player.y : 250;
        if (player) {
          player.pose = gag === 'freeze' || gag === 'security' ? 'shock_jump' : 'kneel_defeat';
          player.emote = gag === 'zap' ? 'pact' : 'shock';
        }

        liveRef.current.deathGag = {
          anim: gag,
          deathId,
          startTime: liveRef.current.elapsed,
          duration: 1.45,
          targetX: tx,
          targetY: ty,
        };

        // 16+ Horror Jumpscare Stinger + Material-Accurate Foley + Close-Up Impact Shot!
        if (!isAudioMuted()) {
          horrorAudio.playJumpscareStinger();
          if (gag === 'freeze') {
            horrorAudio.playGlassChime();
          } else if (gag === 'truck' || gag === 'security') {
            horrorAudio.playMetalClank();
          } else if (gag === 'zap') {
            horrorAudio.playStaticBurst(0.35);
          }
        }
        triggerCinematicShot(liveRef.current.cinematicCam, {
          focusX: tx,
          focusY: Math.max(116, ty - 28),
          zoom: gag === 'truck' ? 1.26 : 1.58,
          durationSec: 1.65,
          shakeAmp: 4.0,
          accentHex: '#ef4444',
        });

        if (gag === 'zap') {
          koiRef.current?.electricHit(tx / STAGE_W, ty / STAGE_H, '#e879f9', 14);
        } else if (gag === 'truck') {
          koiRef.current?.explosion(tx / STAGE_W, ty / STAGE_H, '#f97316', 1.15);
        } else {
          koiRef.current?.burst(tx / STAGE_W, ty / STAGE_H, '#f43f5e', { count: 16, speed: 135 });
        }

        setActiveDeath({
          id: deathId,
          title: opt.deathTitle || '离谱剧本翻车',
          desc: opt.deathDesc || '你做出了一个让副本系统当场宕机的神奇选择。',
          comment: opt.deathComment || '系统评语：建议下次读档时带点脑子。',
          gag,
          isNew,
        });
        setDeathCardReady(false);
        setPhase('death_gag');
      }
    },
    [phase, actStep, currentAct, actIndex, backlog.pushEntry, book, startAct]
  );

  // ---- Auto-Record Active Dialogue Beats into Story Backlog ----
  useEffect(() => {
    if (phase !== 'playing' || !currentBeat || !currentAct) return;
    const isNarrator = !currentBeat.speakerId || currentBeat.speakerId === 'narrator';
    backlog.pushEntry({
      speaker: currentBeat.speakerName || '旁白',
      speakerId: isNarrator ? undefined : currentBeat.speakerId,
      text: currentBeat.text,
      chapter: `第 ${actIndex + 1} 幕 · ${currentAct.title}`,
      tag: 'dialogue',
    });
  }, [phase, currentBeat, currentAct, actIndex, backlog.pushEntry]);

  // Clear stuck movement keys and walk target whenever any overlay modal, minigame, or external occlusion is active
  useEffect(() => {
    if (
      !(
        showBacklog ||
        showDeathGallery ||
        showActDrawer ||
        mobileMenuOpen ||
        activeMinigame !== null ||
        !isDialogTopmost
      )
    ) {
      return;
    }
    liveRef.current.keys = { up: false, down: false, left: false, right: false };
    liveRef.current.walkTarget = null;
  }, [showBacklog, showDeathGallery, showActDrawer, mobileMenuOpen, activeMinigame, isDialogTopmost]);

  // Reveal Death Card smoothly after 1.15s of watching the pixel gag animate (pauses on window blur)
  useEffect(() => {
    if (phase !== 'death_gag' || deathCardReady || isWindowBlurred || isTabHidden || !isDialogTopmost) {
      return;
    }
    const gag = liveRef.current.deathGag;
    const elapsedGagMs = gag ? Math.max(0, (liveRef.current.elapsed - gag.startTime) * 1000) : 0;
    const remainingMs = Math.max(0, 1150 - elapsedGagMs);
    const t = window.setTimeout(() => {
      if (windowBlurredRef.current || document.hidden) return;
      setDeathCardReady(true);
    }, remainingMs);
    return () => window.clearTimeout(t);
  }, [phase, deathCardReady, isWindowBlurred, isTabHidden, isDialogTopmost]);

  // ---- Instant Zero-Frustration Rewind to Current Act Choice ----
  const handleRewindChoice = useCallback(() => {
    if (!currentAct) return;
    if (!isAudioMuted()) horrorAudio.playClockToll();
    liveRef.current.deathGag = null;
    liveRef.current.activeFx = 'none';
    cancelCinematicShot(liveRef.current.cinematicCam);
    for (const actor of liveRef.current.actors) {
      if (actor.pose === 'kneel_defeat' || actor.pose === 'shock_jump') {
        actor.pose = 'idle';
      }
      if (actor.emote === 'shock' || actor.emote === 'pact') {
        actor.emote = 'none';
      }
      actor.vx = 0;
      actor.vy = 0;
      actor.squashY = 1;
      actor.dustTimer = 0;
    }
    setActiveDeath(null);
    setDeathCardReady(false);
    setActStep('choice');
    setPhase('playing');
  }, [currentAct]);

  // ---- Trigger Walk Action Button ([E] / 触发剧情) ----
  const handleWalkInteract = useCallback(() => {
    if (phase !== 'playing' || actStep !== 'walk' || !currentAct?.walkObjective) return;
    const obj = currentAct.walkObjective;
    const player = liveRef.current.actors.find((a) => a.isPlayer) ?? liveRef.current.actors[0];
    if (!player) {
      completeWalkObjective();
      return;
    }
    const effBounds = getStoryEffectiveWalkBounds(currentAct.stage, currentAct.walkBounds);
    const objX = clamp(obj.targetX, effBounds.minX, effBounds.maxX);
    const objY = clamp(obj.targetY, effBounds.minY, effBounds.maxY);
    const dist = Math.hypot(player.x - objX, player.y - objY);
    if (dist <= obj.radius + 14) {
      completeWalkObjective();
    } else {
      // Smoothly auto-walk toward the objective beacon and trigger upon arrival!
      liveRef.current.walkTarget = {
        x: objX,
        y: objY,
        triggerOnArrive: true,
      };
      if (!isAudioMuted()) soundEngine.playClick();
    }
  }, [phase, actStep, currentAct, completeWalkObjective]);

  // ---- Canvas Pointer Click (Walk-to-Click OR Dialogue Advance) ----
  const handleStagePointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (phase !== 'playing' || !currentAct || modalOpenRef.current) return;

      if (actStep === 'intro' || actStep === 'post_walk' || actStep === 'success') {
        advanceBeat();
        return;
      }

      if (actStep === 'walk') {
        const canvas = stageCanvasRef.current;
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const lx = ((e.clientX - rect.left) / rect.width) * STAGE_W;
        const ly = ((e.clientY - rect.top) / rect.height) * STAGE_H;

        const bounds = getStoryEffectiveWalkBounds(currentAct.stage, currentAct.walkBounds);
        const clampedX = clamp(lx, bounds.minX, bounds.maxX);
        const clampedY = clamp(ly, bounds.minY, bounds.maxY);

        const obj = currentAct.walkObjective;
        const objX = obj ? clamp(obj.targetX, bounds.minX, bounds.maxX) : 0;
        const objY = obj ? clamp(obj.targetY, bounds.minY, bounds.maxY) : 0;
        // Exact fitted ±28px comfy 2D prop hit box around clamped floor beacon (objX, objY)
        const clickedBeacon = obj
          ? (Math.abs(lx - objX) <= 28 && Math.abs(ly - objY) <= 28) ||
            Math.hypot(lx - objX, ly - objY) <= obj.radius
          : false;

        if (clickedBeacon && !isAudioMuted()) {
          horrorAudio.playButtonPress();
        }
        liveRef.current.walkTarget = {
          x: clickedBeacon && obj ? objX : clampedX,
          y: clickedBeacon && obj ? objY : clampedY,
          triggerOnArrive: clickedBeacon,
        };
      }
    },
    [phase, currentAct, actStep, advanceBeat]
  );

  // ---- Keyboard Controls (WASD / Arrows / Space / Enter / E / 1-4 / A / L / Fullscreen-first Esc) ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.isComposing ||
        e.keyCode === 229 ||
        isElementOccludedByBlockingDialog(rootRef.current)
      ) {
        return;
      }
      if (isEditableKeyboardTarget(e.target)) {
        return;
      }

      if (activeMinigame) {
        return;
      }

      if (showBacklog) {
        // StoryBacklogModal owns fullscreen-first Escape & L while open (avoids double-toggle race)
        return;
      }

      if (!e.repeat && e.key === 'Escape') {
        if (document.fullscreenElement) {
          return;
        }
        if (exitActiveModalFullscreen(isAudioMuted())) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        if (showDeathGallery || showActDrawer || mobileMenuOpen) {
          e.preventDefault();
          e.stopPropagation();
          if (!isAudioMuted()) soundEngine.playClick();
          setShowDeathGallery(false);
          setShowActDrawer(false);
          setMobileMenuOpen(false);
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        if (phase === 'death_gag') {
          if (deathCardReady) {
            handleRewindChoice();
          } else {
            setDeathCardReady(true);
          }
        } else {
          if (!isAudioMuted()) soundEngine.playClick();
          onExit();
        }
        return;
      }

      if (showDeathGallery || showActDrawer || mobileMenuOpen) {
        return;
      }

      if (
        !e.repeat &&
        (e.key === 'l' || e.key === 'L') &&
        (phase === 'playing' || phase === 'death_gag' || (phase === 'ending' && backlog.count > 0))
      ) {
        e.preventDefault();
        if (!isAudioMuted()) soundEngine.playClick();
        setShowBacklog((v) => !v);
        return;
      }

      if (phase === 'death_gag') {
        if (!e.repeat && deathCardReady) {
          if (e.key === 'r' || e.key === 'R') {
            e.preventDefault();
            handleRewindChoice();
          } else if ((e.key === ' ' || e.key === 'Enter') && !isInteractiveControlTarget(e.target)) {
            e.preventDefault();
            handleRewindChoice();
          }
        }
        return;
      }

      if (phase !== 'playing' || !currentAct) return;

      if (actStep === 'walk') {
        const k = e.key.toLowerCase();
        if (k === 'w' || e.key === 'ArrowUp') {
          e.preventDefault();
          liveRef.current.keys.up = true;
          liveRef.current.walkTarget = null;
        } else if (k === 's' || e.key === 'ArrowDown') {
          e.preventDefault();
          liveRef.current.keys.down = true;
          liveRef.current.walkTarget = null;
        } else if (k === 'a' || e.key === 'ArrowLeft') {
          e.preventDefault();
          liveRef.current.keys.left = true;
          liveRef.current.walkTarget = null;
        } else if (k === 'd' || e.key === 'ArrowRight') {
          e.preventDefault();
          liveRef.current.keys.right = true;
          liveRef.current.walkTarget = null;
        } else if (!e.repeat && k === 'e') {
          e.preventDefault();
          handleWalkInteract();
        } else if (!e.repeat && (e.key === ' ' || e.key === 'Enter')) {
          if (!isInteractiveControlTarget(e.target)) {
            e.preventDefault();
            handleWalkInteract();
          }
        }
      } else {
        if (!e.repeat && (e.key === 'a' || e.key === 'A')) {
          e.preventDefault();
          toggleAutoPlay();
          return;
        }
        if (actStep === 'intro' || actStep === 'post_walk' || actStep === 'success') {
          if (!e.repeat && (e.key === ' ' || e.key === 'Enter')) {
            if (isInteractiveControlTarget(e.target)) {
              return;
            }
            e.preventDefault();
            advanceBeatRef.current();
          }
        } else if (actStep === 'choice') {
          if (e.repeat) return;
          const idx =
            e.key === '1' ? 0 : e.key === '2' ? 1 : e.key === '3' ? 2 : e.key === '4' ? 3 : -1;
          if (idx >= 0 && currentAct.options[idx]) {
            e.preventDefault();
            handleSelectOption(currentAct.options[idx]);
          }
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') liveRef.current.keys.up = false;
      if (k === 's' || e.key === 'ArrowDown') liveRef.current.keys.down = false;
      if (k === 'a' || e.key === 'ArrowLeft') liveRef.current.keys.left = false;
      if (k === 'd' || e.key === 'ArrowRight') liveRef.current.keys.right = false;
    };

    const clearKeys = () => {
      liveRef.current.keys = { up: false, down: false, left: false, right: false };
    };

    const onWindowBlur = () => {
      windowBlurredRef.current = true;
      setIsWindowBlurred(true);
      clearKeys();
    };

    const onWindowFocus = () => {
      windowBlurredRef.current = false;
      setIsWindowBlurred(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('focus', onWindowFocus);
    document.addEventListener('visibilitychange', clearKeys);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('focus', onWindowFocus);
      document.removeEventListener('visibilitychange', clearKeys);
    };
  }, [
    activeMinigame,
    showBacklog,
    showDeathGallery,
    showActDrawer,
    mobileMenuOpen,
    phase,
    backlog.count,
    deathCardReady,
    currentAct,
    actStep,
    toggleAutoPlay,
    handleWalkInteract,
    handleSelectOption,
    handleRewindChoice,
    onExit,
  ]);

  // ---- Main 60 FPS Stage Canvas Render & Simulation Loop ----
  useEffect(() => {
    if ((phase !== 'playing' && phase !== 'death_gag') || !isDialogTopmost) return;

    let rafId = 0;
    let disposed = false;
    let lastTs = performance.now();
    let prevNear = false;

    const tick = (ts: number) => {
      rafId = 0;
      if (disposed || document.hidden) return;
      const rawDt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      const dt = windowBlurredRef.current ? 0 : rawDt;
      lastTs = ts;
      const live = liveRef.current;
      live.elapsed += dt;

      if (currentAct) {
        const activeWalkPlayer =
          phase === 'playing' && actStep === 'walk'
            ? (live.actors.find((a) => a.isPlayer) ?? live.actors[0] ?? null)
            : null;

        // 1. Update choreographed actor movements, ease-out physics, hop arcs & squash-and-stretch
        for (const actor of live.actors) {
          // Damped spring squash-and-stretch + expressive pose overrides
          if (actor.pose === 'shock_jump') {
            actor.squashY = 1 + Math.sin(live.elapsed * 22) * 0.08;
          } else {
            const restSquash = actor.pose === 'kneel_defeat' ? 0.92 : 1;
            actor.squashY += (restSquash - actor.squashY) * Math.min(1, dt * 14);
          }

          if (actor.hopTimer > 0) {
            const prevHopTimer = actor.hopTimer;
            actor.hopTimer = Math.max(0, actor.hopTimer - dt);
            const dur = actor.hopDuration > 0 ? actor.hopDuration : 0.36;
            const p = 1 - actor.hopTimer / dur;
            actor.hopOffset = Math.sin(p * Math.PI) * 14;
            // Rubbery landing squash + tiny golden dust puff when landing
            if (prevHopTimer > 0 && actor.hopTimer === 0) {
              actor.squashY = 0.84;
              koiRef.current?.burst(
                clamp(actor.x / STAGE_W, 0.04, 0.96),
                clamp(actor.y / STAGE_H, 0.08, 0.96),
                '#fde68a',
                { count: 5, speed: 42 }
              );
            }
          } else {
            actor.hopOffset = 0;
          }

          if (actor.targetX !== null || actor.targetY !== null) {
            const tx = actor.targetX ?? actor.x;
            const ty = actor.targetY ?? actor.y;
            const dx = tx - actor.x;
            const dy = ty - actor.y;
            const dist = Math.hypot(dx, dy);
            const maxSpeed = 142;

            if (dist <= 1.2) {
              actor.x = tx;
              actor.y = ty;
              actor.targetX = null;
              actor.targetY = null;
              actor.vx = 0;
              actor.vy = 0;
              actor.walking = false;
            } else {
              // Gentle ease-out deceleration within the last 36px + smooth acceleration
              const easeT = clamp(dist / 36, 0, 1);
              const easedRatio = easeT * (2 - easeT);
              const desiredSpeed = Math.max(26, maxSpeed * easedRatio);
              const desiredVx = (dx / dist) * desiredSpeed;
              const desiredVy = (dy / dist) * desiredSpeed;
              const accelLerp = Math.min(1, dt * 14);
              actor.vx += (desiredVx - actor.vx) * accelLerp;
              actor.vy += (desiredVy - actor.vy) * accelLerp;

              const stepX = actor.vx * dt;
              const stepY = actor.vy * dt;
              const stepDist = Math.hypot(stepX, stepY);

              if (dist <= Math.max(1.5, stepDist)) {
                actor.x = tx;
                actor.y = ty;
                actor.targetX = null;
                actor.targetY = null;
                actor.vx = 0;
                actor.vy = 0;
                actor.walking = false;
              } else {
                actor.x += stepX;
                actor.y += stepY;
                if (Math.abs(dx) > 1.5) actor.facing = dx >= 0 ? 'right' : 'left';
                actor.walking = true;
              }
            }
          } else if (actor !== activeWalkPlayer) {
            // Smoothly settle residual velocity back to zero when idle
            const dampLerp = Math.min(1, dt * 16);
            actor.vx += (0 - actor.vx) * dampLerp;
            actor.vy += (0 - actor.vy) * dampLerp;
            if (Math.hypot(actor.vx, actor.vy) < 1) {
              actor.vx = 0;
              actor.vy = 0;
            }
          }
        }

        // 1b. Sync active speaking actor coordinates for floating pixel speech bubble (only when moved > 2px)
        if (phase === 'playing' && (actStep === 'intro' || actStep === 'post_walk' || actStep === 'success')) {
          const speaker = live.actors.find((a) => a.isSpeaking);
          const prevAnchor = live.lastSpeakerAnchor;
          if (speaker) {
            if (
              !prevAnchor ||
              prevAnchor.actorId !== speaker.id ||
              Math.hypot(speaker.x - prevAnchor.x, speaker.y - prevAnchor.y) > 2
            ) {
              const nextAnchor = { actorId: speaker.id, x: speaker.x, y: speaker.y };
              live.lastSpeakerAnchor = nextAnchor;
              setSpeakerAnchor(nextAnchor);
            }
          } else if (prevAnchor !== null) {
            live.lastSpeakerAnchor = null;
            setSpeakerAnchor(null);
          }
        }

        // 2. Player movement during playable walkObjective phase (smooth accel + ease-out arrival)
        if (activeWalkPlayer && !modalOpenRef.current && dt > 0) {
          const player = activeWalkPlayer;
          let inX = 0;
          let inY = 0;
          if (live.keys.left) inX -= 1;
          if (live.keys.right) inX += 1;
          if (live.keys.up) inY -= 1;
          if (live.keys.down) inY += 1;

          const effBounds = getStoryEffectiveWalkBounds(currentAct.stage, currentAct.walkBounds);
          const moveSpeed = 148;
          if (inX !== 0 || inY !== 0) {
            const mag = Math.hypot(inX, inY);
            const desiredVx = (inX / mag) * moveSpeed;
            const desiredVy = (inY / mag) * moveSpeed;
            const accelLerp = Math.min(1, dt * 15);
            player.vx += (desiredVx - player.vx) * accelLerp;
            player.vy += (desiredVy - player.vy) * accelLerp;
            player.x = clamp(player.x + player.vx * dt, effBounds.minX, effBounds.maxX);
            player.y = clamp(player.y + player.vy * dt, effBounds.minY, effBounds.maxY);
            if (inX !== 0) player.facing = inX > 0 ? 'right' : 'left';
            player.walking = true;
            player.pose = 'walk';
          } else if (live.walkTarget) {
            const dx = live.walkTarget.x - player.x;
            const dy = live.walkTarget.y - player.y;
            const dist = Math.hypot(dx, dy);

            if (dist <= 2) {
              player.x = live.walkTarget.x;
              player.y = live.walkTarget.y;
              player.vx = 0;
              player.vy = 0;
              const shouldTrigger = live.walkTarget.triggerOnArrive;
              live.walkTarget = null;
              player.walking = false;
              player.pose = 'idle';
              if (shouldTrigger) {
                completeWalkObjective();
              }
            } else {
              // Gentle ease-out deceleration within the last 36px of click-to-walk target
              const easeT = clamp(dist / 36, 0, 1);
              const easedRatio = easeT * (2 - easeT);
              const desiredSpeed = Math.max(28, moveSpeed * easedRatio);
              const desiredVx = (dx / dist) * desiredSpeed;
              const desiredVy = (dy / dist) * desiredSpeed;
              const accelLerp = Math.min(1, dt * 14);
              player.vx += (desiredVx - player.vx) * accelLerp;
              player.vy += (desiredVy - player.vy) * accelLerp;

              const stepX = player.vx * dt;
              const stepY = player.vy * dt;
              const stepDist = Math.hypot(stepX, stepY);

              if (dist <= Math.max(2, stepDist)) {
                player.x = live.walkTarget.x;
                player.y = live.walkTarget.y;
                player.vx = 0;
                player.vy = 0;
                const shouldTrigger = live.walkTarget.triggerOnArrive;
                live.walkTarget = null;
                player.walking = false;
                player.pose = 'idle';
                if (shouldTrigger) {
                  completeWalkObjective();
                }
              } else {
                player.x = clamp(player.x + stepX, effBounds.minX, effBounds.maxX);
                player.y = clamp(player.y + stepY, effBounds.minY, effBounds.maxY);
                if (Math.abs(dx) > 1.5) player.facing = dx > 0 ? 'right' : 'left';
                player.walking = true;
                player.pose = 'walk';
              }
            }
          } else {
            // Crisp eased stop when movement keys are released
            const decelLerp = Math.min(1, dt * 18);
            player.vx += (0 - player.vx) * decelLerp;
            player.vy += (0 - player.vy) * decelLerp;
            const speed = Math.hypot(player.vx, player.vy);
            if (speed > 8) {
              player.x = clamp(player.x + player.vx * dt, effBounds.minX, effBounds.maxX);
              player.y = clamp(player.y + player.vy * dt, effBounds.minY, effBounds.maxY);
              player.walking = true;
            } else {
              player.vx = 0;
              player.vy = 0;
              player.walking = false;
              if (player.pose === 'walk') player.pose = 'idle';
            }
          }

          // Check distance to clamped walk objective beacon
          const obj = currentAct.walkObjective;
          if (obj) {
            const objX = clamp(obj.targetX, effBounds.minX, effBounds.maxX);
            const objY = clamp(obj.targetY, effBounds.minY, effBounds.maxY);
            const dist = Math.hypot(player.x - objX, player.y - objY);
            const isNear = dist <= obj.radius + 16;
            if (isNear !== prevNear) {
              prevNear = isNear;
              setWalkNear(isNear);
            }
            if (dist <= obj.radius) {
              completeWalkObjective();
            }
          }
        }

        // 2b. Subtle footstep dust puffs for any actively walking actor (~0.28s cadence)
        for (const actor of live.actors) {
          if (actor.walking) {
            actor.dustTimer += dt;
            if (actor.dustTimer >= 0.28) {
              actor.dustTimer -= 0.28;
              koiRef.current?.burst(
                clamp(actor.x / STAGE_W, 0.02, 0.98),
                clamp(actor.y / STAGE_H, 0.05, 0.98),
                '#e2e8f0',
                { count: 2, speed: 24 }
              );
            }
          } else {
            actor.dustTimer = Math.min(actor.dustTimer, 0.16);
          }
        }

        // 2c. Advance cinematic close-up camera & climax stage mechanism animation smoothly
        stepCinematicCamera(live.cinematicCam, dt);
        live.climaxMechanismProgress = approachMechanismProgress(
          live.climaxMechanismProgress,
          live.climaxMechanismOpen,
          dt,
          0.52
        );

        // 3. Render Koi-Density Pixel Stage!
        const canvas = stageCanvasRef.current;
        const ctx =
          canvas && canvas.width > 0 && canvas.height > 0 ? canvas.getContext('2d') : null;
        if (ctx) {
          const gagState = live.deathGag
            ? {
                anim: live.deathGag.anim,
                deathId: live.deathGag.deathId,
                progress: clamp(
                  (live.elapsed - live.deathGag.startTime) / live.deathGag.duration,
                  0,
                  1
                ),
                targetX: live.deathGag.targetX,
                targetY: live.deathGag.targetY,
              }
            : null;

          const isClimaxAct = currentAct.id === climaxSpec.actId;
          const renderBounds = getStoryEffectiveWalkBounds(currentAct.stage, currentAct.walkBounds);
          const clampedWalkObj =
            phase === 'playing' && actStep === 'walk' && currentAct.walkObjective
              ? {
                  ...currentAct.walkObjective,
                  emoji: '◆',
                  label: stripStoryUiEmoji(currentAct.walkObjective.label),
                  hint: stripStoryUiEmoji(currentAct.walkObjective.hint),
                  targetX: clamp(currentAct.walkObjective.targetX, renderBounds.minX, renderBounds.maxX),
                  targetY: clamp(currentAct.walkObjective.targetY, renderBounds.minY, renderBounds.maxY),
                }
              : null;

          renderStoryStage(ctx, {
            stage: currentAct.stage,
            bookId: book.id,
            bgmMood: currentAct.bgmMood,
            time: live.elapsed,
            actors: live.actors,
            walkObjective: clampedWalkObj,
            walkTargetPos: phase === 'playing' && actStep === 'walk' ? live.walkTarget : null,
            walkObjectiveNear: prevNear,
            showHints: showHintsRef.current,
            screenDisplayText: currentAct.screenDisplayText
              ? stripStoryUiEmoji(currentAct.screenDisplayText)
              : undefined,
            activeFx: live.activeFx,
            fxTimer: live.elapsed - live.fxStartTime,
            projectorRevealed: live.projectorRevealed,
            cinematicCam: live.cinematicCam,
            climaxMechanismProgress: isClimaxAct ? live.climaxMechanismProgress : 0,
            climaxProp:
              phase === 'playing' && isClimaxAct
                ? {
                    x: climaxSpec.propX,
                    y: climaxSpec.propY,
                    emoji: climaxSpec.propEmoji,
                    label: climaxSpec.propLabel,
                    solved: climaxSolvedRef.current,
                  }
                : null,
            deathGag: gagState,
            confettiActive: false,
          });
        }
      }

      if (!disposed && !document.hidden) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const startLoop = () => {
      if (disposed || rafId || document.hidden) return;
      lastTs = performance.now();
      rafId = requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    startLoop();
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      stopLoop();
    };
  }, [phase, actStep, currentAct, completeWalkObjective, book.id, climaxSpec, isDialogTopmost]);

  // ---- Lobby Protagonist Animated Preview Loop ----
  useEffect(() => {
    if (phase !== 'lobby' || !isDialogTopmost) return;
    let rafId = 0;
    let disposed = false;
    const start = performance.now();
    const mq =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let reducedMotion = Boolean(mq?.matches);

    const drawPreview = (tSec: number) => {
      const canvas = previewCanvasRef.current;
      if (!canvas || canvas.width <= 0 || canvas.height <= 0) return;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        renderStoryActorPreview(
          ctx,
          protagonistSpecies,
          book.protagonistName,
          tSec,
          protagonistOutfitColor
        );
      }
    };

    const tick = (ts: number) => {
      rafId = 0;
      if (disposed || document.hidden) return;
      if (reducedMotion) {
        drawPreview(0);
        return;
      }
      drawPreview(Math.max(0, ts - start) / 1000);
      if (!disposed && !document.hidden) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const syncMotion = (nextReduced: boolean) => {
      reducedMotion = nextReduced;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (reducedMotion) {
        drawPreview(0);
      } else if (!disposed && !document.hidden) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        syncMotion(reducedMotion);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    syncMotion(reducedMotion);
    const onMotionChange = (ev: MediaQueryListEvent) => syncMotion(ev.matches);
    if (mq) {
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', onMotionChange);
      } else {
        mq.addListener(onMotionChange);
      }
    }

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId) cancelAnimationFrame(rafId);
      if (mq) {
        if (typeof mq.removeEventListener === 'function') {
          mq.removeEventListener('change', onMotionChange);
        } else {
          mq.removeListener(onMotionChange);
        }
      }
    };
  }, [phase, protagonistSpecies, protagonistOutfitColor, book.protagonistName, isDialogTopmost]);

  // Touch D-Pad helper bindings
  const bindHoldKey = (dir: 'up' | 'down' | 'left' | 'right') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {}
      liveRef.current.walkTarget = null;
      liveRef.current.keys[dir] = true;
    },
    onPointerUp: () => {
      liveRef.current.keys[dir] = false;
    },
    onPointerLeave: () => {
      liveRef.current.keys[dir] = false;
    },
    onPointerCancel: () => {
      liveRef.current.keys[dir] = false;
    },
    onLostPointerCapture: () => {
      liveRef.current.keys[dir] = false;
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  // ============================================================================
  // Reusable Modals: Death Gallery & Act Select Drawer
  // ============================================================================

  const pxTheme = resolveStoryPxTheme(book?.id);
  const bookIcon = getStoryBookIcon(book?.id);

  const renderDeathGalleryModal = () => {
    if (!showDeathGallery) return null;
    const pct = allDeaths.length > 0 ? Math.round((discoveredDeathIds.length / allDeaths.length) * 100) : 0;

    return (
      <div
        className="safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/75"
        onMouseDown={(e) => {
          backdropDownRef.current = e.button === 0 && e.target === e.currentTarget;
        }}
        onClick={(e) => {
          const startedOnBackdrop = backdropDownRef.current;
          backdropDownRef.current = false;
          if (!startedOnBackdrop || e.target !== e.currentTarget) return;
          if (e.currentTarget.querySelector('.px-modal[data-px-fullscreen="true"]')) return;
          e.stopPropagation();
          if (!isAudioMuted()) soundEngine.playClick();
          setShowDeathGallery(false);
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`《${book.title}》死亡图鉴`}
          onClick={(e) => e.stopPropagation()}
          className="px-modal max-h-[96%] w-full max-w-2xl"
        >
          <div className="px-modal-head flex-nowrap gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <span className="px-plate !h-7 !w-7 shrink-0 justify-center !p-0">
                <PixelUiIcon name="skull" size={15} />
              </span>
              <h3 className="truncate text-sm font-black sm:text-base">
                《{book.title}》死亡图鉴
              </h3>
              <span className="px-plate shrink-0 !py-0.5 text-xs tabular-nums">
                {discoveredDeathIds.length}/{allDeaths.length} ({pct}%)
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!isAudioMuted()) soundEngine.playClick();
                setShowDeathGallery(false);
              }}
              className="px-close shrink-0"
              aria-label="关闭死亡图鉴"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="px-3 pt-2 sm:px-4 sm:pt-2.5">
            <div className="h-2 w-full overflow-hidden rounded border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)]">
              <div
                className="h-full bg-[var(--px-accent)] transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-y-auto p-3 sm:grid-cols-2 sm:gap-2.5 sm:p-3.5">
            {allDeaths.map((entry, idx) => {
              const unlocked = discoveredDeathIds.includes(entry.id);
              return (
                <div
                  key={entry.id}
                  className={`px-card p-2.5 transition ${unlocked ? '' : 'opacity-75'}`}
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="px-plate !py-0.5 !text-[10px]">
                      #{idx + 1} · 第 {entry.actNumber} 幕
                    </span>
                    <PixelUiIcon name={unlocked ? GAG_ICON[entry.gag] : 'lock'} size={14} />
                  </div>
                  {unlocked ? (
                    <>
                      <div className="text-xs font-black text-[var(--px-fg)] sm:text-sm">{entry.title}</div>
                      <p className="mt-1 text-xs leading-snug text-[var(--px-fg)]">{entry.desc}</p>
                      <div className="mt-1.5 flex items-start gap-1.5 rounded border border-[var(--px-card-border)] bg-[var(--px-badge-bg)] px-2 py-1 text-[11px] text-[var(--px-badge-fg)]">
                        <PixelUiIcon name="sparkle" size={12} className="mt-0.5 shrink-0" />
                        <span>{entry.comment}</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="text-xs font-bold text-[var(--px-muted)] sm:text-sm">??? · 未收录死法</div>
                      <p className="mt-1 text-xs text-[var(--px-muted)]">
                        提示：在第 {entry.actNumber} 幕的抉择中故意做出“作死/头铁”选项即可收录！
                      </p>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const renderActDrawerModal = () => {
    if (!showActDrawer) return null;
    const completedActsCount = bookCleared
      ? book.acts.length
      : clamp(checkpointAct, 0, book.acts.length);
    return (
      <div
        className="safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/75"
        onMouseDown={(e) => {
          backdropDownRef.current = e.button === 0 && e.target === e.currentTarget;
        }}
        onClick={(e) => {
          const startedOnBackdrop = backdropDownRef.current;
          backdropDownRef.current = false;
          if (!startedOnBackdrop || e.target !== e.currentTarget) return;
          if (e.currentTarget.querySelector('.px-modal[data-px-fullscreen="true"]')) return;
          e.stopPropagation();
          if (!isAudioMuted()) soundEngine.playClick();
          setShowActDrawer(false);
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="选幕跳转 · 章节目录"
          onClick={(e) => e.stopPropagation()}
          className="px-modal max-h-[96%] w-full max-w-xl"
        >
          <div className="px-modal-head flex-nowrap gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <BookOpen className="h-4 w-4 shrink-0 text-[var(--px-accent)]" />
              <h3 className="truncate text-sm font-black sm:text-base">选幕跳转 · 章节目录</h3>
              <span className="px-plate shrink-0 !py-0.5 !text-[10px] !text-emerald-300 tabular-nums">
                已通 {completedActsCount}/{book.acts.length}
              </span>
              <span className="px-plate hidden shrink-0 !py-0.5 !text-[10px] tabular-nums sm:inline-flex">
                死局 {discoveredDeathIds.length}/{allDeaths.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!isAudioMuted()) soundEngine.playClick();
                setShowActDrawer(false);
              }}
              aria-label="关闭目录"
              className="px-close shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-3">
            {book.acts.map((act, idx) => {
              const unlocked = idx <= maxUnlockedAct;
              const actPassed = bookCleared || idx < checkpointAct;
              const isCurrent = phase !== 'lobby' && phase !== 'ending' && idx === actIndex;
              const isUnread = unlocked && !actPassed && !isCurrent;
              const actDeathIds = act.options
                .filter((opt) => !opt.correct)
                .map((opt) => opt.deathId ?? `act_${act.id}_${opt.id}`);
              const foundActDeaths = actDeathIds.filter((id) => discoveredDeathIds.includes(id)).length;
              const hasMissingDeaths = unlocked && actDeathIds.length > 0 && foundActDeaths < actDeathIds.length;
              const allActDeathsFound = actDeathIds.length > 0 && foundActDeaths === actDeathIds.length;

              return (
                <button
                  key={act.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => {
                    if (!isAudioMuted()) soundEngine.playClick();
                    startAct(idx);
                  }}
                  data-active={isCurrent}
                  className={`px-btn w-full !min-h-[34px] !justify-between gap-2 !px-3 !py-1.5 text-left ${
                    isCurrent ? 'px-btn-accent' : unlocked ? '' : 'cursor-not-allowed opacity-55'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="px-plate shrink-0 !py-0.5 !text-[10px] tabular-nums">
                      第 {idx + 1} 幕
                    </span>
                    <span className="truncate text-xs font-bold sm:text-sm">
                      {act.chapter} · {act.title}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {actPassed ? (
                      <span
                        className="px-plate inline-flex items-center gap-0.5 !py-0.5 !text-[10px] !text-emerald-300"
                        title="本幕真线已通关"
                      >
                        <PixelUiIcon name="check" size={10} />
                        <span>已通关</span>
                      </span>
                    ) : isCurrent ? (
                      <span
                        className="px-plate inline-flex items-center gap-0.5 !py-0.5 !text-[10px] !text-amber-200"
                        title="当前正在阅读本幕"
                      >
                        <PixelUiIcon name="play" size={10} />
                        <span>阅读中</span>
                      </span>
                    ) : isUnread ? (
                      <span
                        className="px-plate inline-flex items-center gap-0.5 !py-0.5 !text-[10px] !text-sky-200"
                        title="本幕已解锁且尚未通关"
                      >
                        <PixelUiIcon name="sparkle" size={10} />
                        <span>未读</span>
                      </span>
                    ) : (
                      <span
                        className="px-plate inline-flex items-center gap-0.5 !py-0.5 !text-[10px] opacity-75"
                        title="通关前置幕数后解锁"
                      >
                        <PixelUiIcon name="lock" size={10} />
                        <span className="hidden sm:inline">未解锁</span>
                      </span>
                    )}
                    {actDeathIds.length > 0 && unlocked && (
                      <span
                        className={`px-plate inline-flex items-center gap-1 !py-0.5 !text-[10px] tabular-nums ${
                          allActDeathsFound
                            ? '!text-emerald-300'
                            : hasMissingDeaths
                              ? '!text-amber-300'
                              : ''
                        }`}
                        title={
                          allActDeathsFound
                            ? '本幕全部死局分支已收录'
                            : `本幕还有 ${actDeathIds.length - foundActDeaths} 个死局分支未探索`
                        }
                      >
                        <PixelUiIcon name={allActDeathsFound ? 'star' : 'skull'} size={10} />
                        <span>
                          {foundActDeaths}/{actDeathIds.length}
                        </span>
                      </span>
                    )}
                    {unlocked ? (
                      <ChevronRight className="h-4 w-4 shrink-0" />
                    ) : (
                      <Lock className="h-4 w-4 shrink-0 opacity-60" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  // ============================================================================
  // Phase 1: Lobby Screen
  // ============================================================================

  if (phase === 'lobby') {
    return (
      <div
        ref={rootRef}
        role="dialog"
        aria-modal="true"
        aria-label={`《${book.title}》剧情剧场`}
        data-fullscreen-minigame="true"
        data-px-theme={pxTheme}
        className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#0c0818] text-[var(--px-fg)] select-none"
      >
        {/* Top Bar */}
        <header className="px-stage-header safe-pl safe-pr flex h-10 shrink-0 items-center justify-between px-3 sm:h-11 sm:px-5 [@media(max-height:660px)]:h-9">
          <div className="flex min-w-0 items-center gap-2">
            <PixelUiIcon name={bookIcon} size={16} />
            <span className="truncate text-xs font-black sm:text-sm">{book.landmarkName}</span>
            {bookCleared && (
              <span className="px-plate inline-flex shrink-0 items-center gap-1 !py-0.5 !text-[10px] !text-emerald-300">
                <PixelUiIcon name="check" size={11} />
                <span>真结局已通关</span>
              </span>
            )}
            {allDeaths.length > 0 && discoveredDeathIds.length === allDeaths.length && (
              <span className="px-plate hidden shrink-0 items-center gap-1 !py-0.5 !text-[10px] !text-amber-300 sm:inline-flex">
                <PixelUiIcon name="star" size={11} />
                <span>全死局收集</span>
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              data-bgm-mute-toggle="true"
              onClick={handleToggleMute}
              className="px-btn px-btn-icon"
              title={muted ? '开启配乐' : '静音'}
              aria-label={muted ? '开启声音' : '静音'}
            >
              {muted ? <VolumeX className="h-3.5 w-3.5 text-rose-300" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
            {onOpenMap && (
              <button
                type="button"
                onClick={onOpenMap}
                className="px-btn"
              >
                <MapIcon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">地图</span>
              </button>
            )}
            <button
              type="button"
              onClick={onExit}
              className="px-btn"
            >
              返回
            </button>
          </div>
        </header>

        {/* Main Lobby Body (my-auto avoids top-clipping overflow on short landscape viewports!) */}
        <main className="safe-pb relative flex flex-1 min-h-0 flex-col overflow-y-auto p-3 sm:p-4 [@media(min-height:461px)_and_(max-height:660px)]:p-2.5 [@media(max-height:460px)]:p-2">
          <div data-no-fullscreen="true" className="px-modal mx-auto my-auto max-h-[96%] w-full max-w-4xl [@media(max-height:460px)]:max-h-full">
            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5 [@media(min-height:461px)_and_(max-height:660px)]:p-3.5 [@media(max-height:460px)]:p-2">
              <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-[200px_1fr] md:gap-6 [@media(max-height:460px)]:gap-2 [@media(max-height:460px)]:md:grid-cols-[156px_1fr]">
                {/* Live Protagonist Pixel Furry Card */}
                <div className="px-card flex flex-row items-center gap-3 p-3 md:flex-col md:text-center [@media(max-height:460px)]:gap-2 [@media(max-height:460px)]:p-2">
                  <canvas
                    ref={previewCanvasRef}
                    data-webgl2-ignore="true"
                    width={240}
                    height={240}
                    className="h-24 w-24 shrink-0 rounded border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] md:h-36 md:w-36 [@media(max-height:460px)]:h-14 [@media(max-height:460px)]:w-14 [@media(max-height:460px)]:md:h-24 [@media(max-height:460px)]:md:w-24"
                    style={{ imageRendering: 'pixelated' }}
                  />
                  <div className="min-w-0">
                    <div className="px-plate !py-0.5 !text-[10px]">
                      领衔主演
                    </div>
                    <div className="mt-1 text-base font-extrabold text-[var(--px-fg)] [@media(max-height:460px)]:text-sm">
                      {book.protagonistName}
                    </div>
                    <div className="text-xs text-[var(--px-muted)] [@media(max-height:460px)]:text-[11px]">{book.protagonistSpeciesLabel}</div>
                  </div>
                </div>

                {/* Book Info & Play Controls */}
                <div className="flex flex-col gap-3 [@media(max-height:460px)]:gap-2">
                  <div>
                    <div className="mb-1.5 flex flex-wrap items-center gap-1.5 sm:gap-2 [@media(max-height:460px)]:mb-1">
                      <span
                        className="px-plate inline-flex items-center gap-1 !py-0.5 !text-[10px]"
                      >
                        <PixelUiIcon name={bookIcon} size={11} />
                        <span>剧情演绎副本 · 全 {book.acts.length} 幕</span>
                      </span>
                      <span className="px-plate inline-flex items-center gap-1 !py-0.5 !text-[10px]">
                        <span>首通奖励</span>
                        <PixelUiIcon name="honey" size={11} />
                        <span>+{book.clearRewardCoins}</span>
                      </span>
                      <span className="px-plate inline-flex items-center gap-1 !py-0.5 !text-[10px]">
                        <PixelUiIcon name="trophy" size={11} />
                        <span>{book.trophyTitle}</span>
                      </span>
                    </div>
                    <h1 className="text-xl font-black tracking-wide text-[var(--px-fg)] sm:text-2xl [@media(max-height:460px)]:text-base">
                      《{book.title}》
                    </h1>
                    <p className="mt-0.5 text-xs font-medium text-[var(--px-muted)] sm:text-sm [@media(max-height:460px)]:text-xs">
                      {book.subtitle}
                    </p>
                  </div>

                  <div className="px-card p-3 [@media(max-height:460px)]:p-1.5">
                    <p className="text-xs leading-relaxed sm:text-sm [@media(max-height:460px)]:line-clamp-2 [@media(max-height:460px)]:leading-snug">
                      {book.brief}
                    </p>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 pt-1 [@media(max-height:460px)]:gap-1.5 [@media(max-height:460px)]:pt-0">
                    <button
                      type="button"
                      onClick={() => {
                        setClimaxSolvedThisRun(false);
                        climaxSolvedRef.current = false;
                        setShowBacklog(false);
                        backlog.clearEntries();
                        startAct(0);
                      }}
                      className="px-btn px-btn-accent !min-h-[38px] !px-4 !py-2 !text-xs sm:!text-sm [@media(max-height:460px)]:!min-h-0 [@media(max-height:460px)]:!px-2 [@media(max-height:460px)]:!py-1 [@media(max-height:460px)]:!text-[11px]"
                    >
                      <Play className="h-4 w-4 fill-current [@media(max-height:460px)]:h-3.5 [@media(max-height:460px)]:w-3.5" />
                      从第 1 幕开演
                    </button>

                    {checkpointAct > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!isAudioMuted()) soundEngine.playDoorOpen();
                          startAct(checkpointAct);
                        }}
                        className="px-btn !min-h-[38px] !px-4 !py-2 !text-xs sm:!text-sm [@media(max-height:460px)]:!min-h-0 [@media(max-height:460px)]:!px-2 [@media(max-height:460px)]:!py-1 [@media(max-height:460px)]:!text-[11px]"
                      >
                        <PixelUiIcon name="play" size={13} />
                        <span>从第 {checkpointAct + 1} 幕继续</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        if (!isAudioMuted()) soundEngine.playClick();
                        setShowActDrawer(true);
                      }}
                      className="px-btn !min-h-[38px] !px-3.5 !py-2 !text-xs sm:!text-sm [@media(max-height:460px)]:!min-h-0 [@media(max-height:460px)]:!px-2 [@media(max-height:460px)]:!py-1 [@media(max-height:460px)]:!text-[11px]"
                    >
                      <BookOpen className="h-4 w-4 [@media(max-height:460px)]:h-3.5 [@media(max-height:460px)]:w-3.5" />
                      选幕目录
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (!isAudioMuted()) soundEngine.playClick();
                        setShowDeathGallery(true);
                      }}
                      className="px-btn !min-h-[38px] !px-3.5 !py-2 !text-xs sm:!text-sm [@media(max-height:460px)]:!min-h-0 [@media(max-height:460px)]:!px-2 [@media(max-height:460px)]:!py-1 [@media(max-height:460px)]:!text-[11px]"
                    >
                      <Skull className="h-4 w-4 text-rose-300 [@media(max-height:460px)]:h-3.5 [@media(max-height:460px)]:w-3.5" />
                      死亡图鉴 ({discoveredDeathIds.length}/{allDeaths.length})
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </main>

        {renderDeathGalleryModal()}
        {renderActDrawerModal()}
      </div>
    );
  }

  // ============================================================================
  // Phase 4: True Ending Celebration Screen
  // ============================================================================

  if (phase === 'ending') {
    const remainingDeaths = Math.max(0, allDeaths.length - discoveredDeathIds.length);
    return (
      <div
        ref={rootRef}
        role="dialog"
        aria-modal="true"
        aria-label={`《${book.title}》剧情剧场`}
        data-fullscreen-minigame="true"
        data-px-theme={pxTheme}
        className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#0c0818] text-[var(--px-fg)] select-none"
      >
        <KoiParticleOverlay ref={koiRef} zIndexClass="z-30" />

        <header className="px-stage-header safe-pl safe-pr flex h-10 shrink-0 items-center justify-between px-3 sm:h-11 sm:px-5 [@media(max-height:660px)]:h-9">
          <div className="flex min-w-0 items-center gap-2">
            <Trophy className="h-4 w-4 shrink-0 text-[var(--px-accent)]" />
            <span className="truncate text-xs font-black sm:text-sm">
              《{book.title}》· 真结局达成
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {backlog.count > 0 && (
              <StoryBacklogTriggerButton
                count={backlog.count}
                onClick={() => setShowBacklog(true)}
                variant="warm"
              />
            )}
            <button
              type="button"
              data-bgm-mute-toggle="true"
              onClick={handleToggleMute}
              className="px-btn px-btn-icon"
              title={muted ? '开启配乐' : '静音'}
              aria-label={muted ? '开启声音' : '静音'}
            >
              {muted ? <VolumeX className="h-3.5 w-3.5 text-rose-300" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={onExit}
              className="px-btn"
            >
              返回
            </button>
          </div>
        </header>

        <main className="safe-pb relative z-10 flex flex-1 min-h-0 flex-col overflow-y-auto p-3 sm:p-4 [@media(max-height:660px)]:p-2">
          <div data-no-fullscreen="true" className="px-modal mx-auto my-auto max-h-[96%] w-full max-w-2xl">
            <div className="px-modal-head flex-nowrap justify-center gap-2 [@media(max-height:660px)]:!py-1.5">
              <div className="flex min-w-0 items-center gap-2 text-xs font-black">
                <Award className="h-4 w-4 shrink-0 text-[var(--px-accent)]" />
                <PixelUiIcon name="trophy" size={14} />
                <span className="truncate">解锁荣誉匾额：{book.trophyTitle}</span>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5 [@media(max-height:660px)]:p-3">
              <div className="text-center">
                <h2 className="text-lg font-black text-[var(--px-fg)] sm:text-2xl [@media(max-height:660px)]:text-lg">
                  {book.endingTitle}
                </h2>
                <p className="mt-0.5 text-xs font-semibold text-[var(--px-muted)] sm:text-sm [@media(max-height:660px)]:text-xs">
                  {book.endingSubtitle}
                </p>

                <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5 [@media(max-height:660px)]:mt-1.5">
                  {clearSaveError && (
                    <div
                      role="alert"
                      className="px-plate inline-flex items-center gap-1 border-rose-400/70 !py-0.5 !text-xs !text-rose-200"
                    >
                      <PixelUiIcon name="lock" size={12} />
                      <span>{clearSaveError}</span>
                    </div>
                  )}
                  {firstClearBonus && book.clearRewardCoins > 0 && (
                    <div className="px-plate inline-flex items-center gap-1 !py-0.5 !text-xs !text-emerald-300">
                      <PixelUiIcon name="firework" size={13} />
                      <span>首通大礼：已发放</span>
                      <PixelUiIcon name="honey" size={12} />
                      <span>+{book.clearRewardCoins} 蜜罐币！</span>
                    </div>
                  )}
                  {allDeaths.length > 0 && (
                    <div
                      className={`px-plate inline-flex items-center gap-1 !py-0.5 !text-[11px] ${
                        remainingDeaths === 0 ? '!text-amber-300' : ''
                      }`}
                    >
                      <PixelUiIcon name={remainingDeaths === 0 ? 'star' : 'skull'} size={11} />
                      <span>
                        {remainingDeaths === 0
                          ? `★ 全死局分支 100% 收录 (${discoveredDeathIds.length}/${allDeaths.length})`
                          : `✦ 还可选幕重玩补全 ${remainingDeaths} 个隐藏死局`}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="px-card mt-3 space-y-2 p-3 text-xs leading-relaxed sm:text-sm [@media(max-height:660px)]:mt-2 [@media(max-height:660px)]:space-y-1.5 [@media(max-height:660px)]:p-2.5 [@media(max-height:660px)]:text-xs [@media(max-height:660px)]:leading-snug">
                {book.endingParagraphs.map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
              </div>

              <div className="px-card mt-2.5 px-3 py-2 text-xs [@media(max-height:660px)]:mt-2 [@media(max-height:660px)]:px-2.5 [@media(max-height:660px)]:py-1.5">
                <span className="inline-flex items-center gap-1 font-extrabold text-[var(--px-accent)]">
                  <PixelUiIcon name="sparkle" size={12} />
                  <span>副本系统终幕吐槽：</span>
                </span>
                {book.endingSystemRoast}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-2 [@media(max-height:660px)]:mt-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (!isAudioMuted()) soundEngine.playClick();
                    setShowDeathGallery(true);
                  }}
                  className="px-btn !min-h-[34px] !px-3.5 !py-1.5 !text-xs sm:!text-sm"
                >
                  <Skull className="h-4 w-4 text-rose-300" />
                  死亡图鉴 ({discoveredDeathIds.length}/{allDeaths.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!isAudioMuted()) soundEngine.playClick();
                    setShowActDrawer(true);
                  }}
                  className="px-btn !min-h-[34px] !px-3.5 !py-1.5 !text-xs sm:!text-sm"
                >
                  <BookOpen className="h-4 w-4" />
                  {remainingDeaths > 0 ? '选幕补全分支' : '选幕重玩'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!isAudioMuted()) soundEngine.playClick();
                    setPhase('lobby');
                  }}
                  className="px-btn !min-h-[34px] !px-3.5 !py-1.5 !text-xs sm:!text-sm"
                >
                  <RotateCcw className="h-4 w-4" />
                  剧场目录
                </button>
                <button
                  type="button"
                  onClick={onExit}
                  className="px-btn px-btn-accent !min-h-[34px] !px-4 !py-1.5 !text-xs sm:!text-sm"
                >
                  返回地标
                </button>
              </div>
            </div>
          </div>
        </main>

        {renderDeathGalleryModal()}
        {renderActDrawerModal()}
        <StoryBacklogModal
          open={showBacklog}
          onClose={() => setShowBacklog(false)}
          title={book.title}
          entries={backlog.entries}
          theme="warm"
        />
      </div>
    );
  }

  // ============================================================================
  // Phase 2 & 3: Interactive Stage Drama ('playing' & 'death_gag')
  // ============================================================================

  const cleanWalkLabel = currentAct?.walkObjective
    ? stripStoryUiEmoji(currentAct.walkObjective.label)
    : '';

  const statusIcon: PixelUiIconName =
    phase === 'death_gag'
      ? 'skull'
      : actStep === 'walk' && currentAct?.walkObjective
        ? 'compass'
        : actStep === 'choice'
          ? 'sparkle'
          : 'play';

  const statusText =
    phase === 'death_gag'
      ? '触发离谱结局'
      : actStep === 'walk' && currentAct?.walkObjective
      ? cleanWalkLabel
      : actStep === 'choice'
      ? '关键抉择时刻'
      : '剧情演出中';

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={`《${book.title}》剧情剧场`}
      data-fullscreen-minigame="true"
      data-px-theme={pxTheme}
      className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#0a0714] text-[var(--px-fg)] select-none"
    >
      {/* Top Slim HUD Bar (Desktop >900px & >540px tall; hidden on mobile/compact fullscreen) */}
      <header className="px-stage-header safe-pl safe-pr flex h-10 shrink-0 items-center justify-between gap-2 px-2.5 sm:h-11 sm:px-4 [@media(max-height:660px)]:h-9 max-md:hidden [@media(max-height:540px)]:hidden">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <span className="px-plate shrink-0 tabular-nums">
            第 {actIndex + 1}/{book.acts.length} 幕
          </span>
          <span className="truncate text-xs font-black sm:text-sm [@media(max-height:460px)]:text-xs">
            {currentAct?.title}
          </span>
          <span className="px-plate hidden items-center gap-1 truncate !text-[10px] md:inline-flex">
            <PixelUiIcon name={statusIcon} size={11} />
            <span className="truncate">{statusText}</span>
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          {phase === 'playing' && currentAct?.id === climaxSpec.actId && (
            <button
              type="button"
              onClick={() => {
                if (!isAudioMuted()) horrorAudio.playLeverPull();
                setActiveMinigame(climaxSpec.gameId);
              }}
              className={`px-btn ${climaxSolvedThisRun || climaxRewardClaimed ? '' : 'px-btn-accent'}`}
              title={`触发高潮实感机关：${climaxSpec.propLabel}`}
            >
              <PixelUiIcon name={climaxSpec.propIcon} size={14} />
              <span className="hidden items-center gap-1 md:inline-flex">
                {climaxSolvedThisRun || climaxRewardClaimed ? (
                  <>
                    <span>{climaxSpec.shortBtnLabel}</span>
                    <PixelUiIcon name="check" size={11} />
                  </>
                ) : (
                  <>
                    <span>{climaxSpec.shortBtnLabel} +25</span>
                    <PixelUiIcon name="honey" size={11} />
                  </>
                )}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              if (!isAudioMuted()) horrorAudio.playButtonPress();
              setShowHints((v) => !v);
            }}
            data-active={showHints}
            className="px-btn"
            title={showHints ? '隐藏场景互动提示框' : '显示场景互动提示框'}
          >
            <PixelUiIcon name="guide" size={14} />
            <span className="hidden sm:inline">线索</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              if (!isAudioMuted()) horrorAudio.playButtonPress();
              setShowDeathGallery(true);
            }}
            className="px-btn"
            title="死亡图鉴"
          >
            <PixelUiIcon name="skull" size={14} />
            <span className="hidden sm:inline">图鉴</span>
            <span className="opacity-85 tabular-nums">
              {discoveredDeathIds.length}/{allDeaths.length}
            </span>
          </button>

          <StoryBacklogTriggerButton
            count={backlog.count}
            onClick={() => {
              if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
              setShowBacklog(true);
            }}
            variant="warm"
          />

          <button
            type="button"
            data-bgm-mute-toggle="true"
            onClick={(e) => {
              e.currentTarget.blur();
              handleToggleMute();
            }}
            className="px-btn px-btn-icon"
            title={muted ? '开启音乐' : '静音'}
            aria-label={muted ? '开启声音' : '静音'}
          >
            {muted ? <VolumeX className="h-3.5 w-3.5 text-rose-300" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>

          {onOpenMap && (
            <button
              type="button"
              onClick={onOpenMap}
              className="px-btn"
              title="小镇地图"
            >
              <MapIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">地图</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (!isAudioMuted()) soundEngine.playClick();
              setPhase('lobby');
            }}
            className="px-btn"
          >
            目录
          </button>

          <button
            type="button"
            onClick={() => {
              if (!isAudioMuted()) soundEngine.playClick();
              onExit();
            }}
            title="退出副本并返回当前地标场景"
            className="px-btn"
          >
            <X className="h-3.5 w-3.5" />
            <span>返回</span>
          </button>
        </div>
      </header>

      {/* Slim Dedicated System Roast / Walk Hint Strip ABOVE the 16:9 Stage (Desktop; hidden on mobile/compact fullscreen) */}
      {phase === 'playing' && (currentBeat?.systemNote || (actStep === 'walk' && currentAct?.walkObjective)) && (
        <div className="shrink-0 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3 py-1 sm:py-1.5 [@media(max-height:660px)]:py-0.5 max-md:hidden [@media(max-height:540px)]:hidden">
          {currentBeat?.systemNote ? (
            <div className="mx-auto flex max-w-4xl items-center justify-center gap-1.5 text-center text-[11px] font-bold text-[var(--px-badge-fg)] sm:text-xs [@media(max-height:660px)]:text-[11px]">
              <PixelUiIcon name="sparkle" size={13} />
              <span className="line-clamp-1 leading-snug">{currentBeat.systemNote}</span>
            </div>
          ) : (
            <div className="mx-auto flex max-w-4xl items-center justify-center gap-1.5 text-center text-[11px] font-bold text-[var(--px-badge-fg)] sm:text-xs [@media(max-height:660px)]:text-[11px]">
              <Compass className="h-3.5 w-3.5 shrink-0 text-[var(--px-accent)] [@media(max-height:460px)]:h-3 [@media(max-height:460px)]:w-3" />
              <span className="line-clamp-1 leading-snug">{currentAct?.walkObjective?.hint}</span>
            </div>
          )}
        </div>
      )}

      {/* Center 16:9 Stage Viewport — Fullscreen on Mobile/Compact, Crisp Framed 16:9 on Desktop */}
      <main className="relative flex flex-1 min-h-0 items-center justify-center overflow-hidden px-1.5 py-1 sm:px-3 sm:py-1.5 [@media(min-height:541px)_and_(max-height:660px)_and_(min-width:768px)]:py-0.5 max-md:p-0 [@media(max-height:540px)_and_(orientation:landscape)]:p-0 max-md:portrait:flex-col max-md:portrait:justify-start max-md:portrait:gap-2.5 max-md:portrait:px-2 max-md:portrait:pt-[calc(max(0.5rem,var(--safe-top))+2.5rem)] max-md:portrait:pb-[calc(max(0.75rem,var(--safe-bottom))+0.5rem)]">
        <div
          className="relative flex h-full w-full items-center justify-center [container-type:size] max-md:portrait:[container-type:normal] max-md:portrait:h-auto max-md:portrait:shrink-0"
        >
          <div
            className="relative aspect-video h-[min(100cqh,calc(100cqw*9/16))] max-h-full w-[min(100cqw,calc(100cqh*16/9))] max-w-full overflow-hidden border-2 border-amber-400/55 bg-[#0e091b] shadow-2xl [container-type:size] max-md:border-0 [@media(max-height:540px)_and_(orientation:landscape)]:border-0 max-md:portrait:[container-type:inline-size] max-md:portrait:h-auto max-md:portrait:w-full max-md:portrait:border-2"
          >
            {/* Native 1280×720 2× Pixel Canvas */}
            <canvas
              ref={stageCanvasRef}
              data-webgl2-scene="theater_stage"
              width={1280}
              height={720}
              onPointerDown={handleStagePointerDown}
              onContextMenu={(e) => e.preventDefault()}
              className={`block h-full w-full touch-manipulation ${
                actStep === 'walk' ? 'cursor-crosshair' : 'cursor-pointer'
              }`}
              style={{ imageRendering: 'pixelated' }}
            />

            {/* Koi-Fish-Density Micro-Particle Overlay */}
            <KoiParticleOverlay ref={koiRef} zIndexClass="z-20" />

            {/* Floating Pixel Speech Bubble — 100% Full Text Visible, Never Clipped! */}
            {phase === 'playing' && currentBeat && dialogueMode === 'bubble' && (() => {
              if (speakerAnchor) {
                const leftPct = clamp((speakerAnchor.x / STAGE_W) * 100, 22, 78);
                const bottomPct = clamp(
                  ((STAGE_H - (speakerAnchor.y - 96)) / STAGE_H) * 100,
                  20,
                  62
                );
                const bubbleStyle: React.CSSProperties = {
                  left: `${leftPct}%`,
                  bottom: `${bottomPct}%`,
                  transform: `translateX(-${leftPct}%)`,
                  maxWidth: 'min(400px, 72cqw)',
                  minWidth: 'min(180px, 40cqw)',
                };

                return (
                  <div
                    key={`bubble-${actIndex}-${actStep}-${beatIndex}`}
                    onPointerDown={(e) => e.stopPropagation()}
                    style={bubbleStyle}
                    className="absolute z-25 transition-[left,bottom] duration-150 ease-out max-md:portrait:hidden"
                  >
                    <div
                      className="relative overflow-y-auto border-2 border-[#22132e] bg-[#fffdf4]/96 px-3 py-2 text-[#22132e] shadow-[3px_3px_0_rgba(18,11,30,0.88)] ring-1 ring-amber-300/75 ring-inset transition hover:bg-white"
                      style={{
                        fontSize: 'clamp(10px, 1.85cqw, 12.5px)',
                        lineHeight: 1.4,
                        maxHeight: `min(48cqh, ${Math.max(26, 94 - bottomPct)}cqh)`,
                      }}
                    >
                      {/* Sibling Speaker Nameplate & Utility Header Slot (outside role="button") */}
                      <div className="mb-1 flex items-center justify-between gap-1.5">
                        <span className="inline-flex max-w-full items-center gap-1 rounded bg-[#22132e] px-1.5 py-0.5 text-[0.86em] leading-none font-black text-amber-200">
                          <span className="truncate">{currentBeat.speakerName}</span>
                        </span>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="font-mono text-[0.76em] font-bold text-[#6b4d34] tabular-nums">
                            第 {beatIndex + 1}/{activeBeats.length} 句
                          </span>
                          {autoPlay && (
                            <span className="rounded border border-amber-600/50 bg-amber-100 px-1 py-0.2 font-mono text-[0.74em] font-black text-amber-900 tabular-nums">
                              自动 {autoSpeed}×
                            </span>
                          )}
                          <StoryBacklogTriggerButton
                            count={backlog.count}
                            onClick={() => {
                              if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
                              setShowBacklog(true);
                            }}
                            variant="compact"
                          />
                          {isTypewriterDone && (
                            <span className="shrink-0 animate-bounce text-[0.8em] font-black text-amber-600">
                              ▼
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Clickable Dialogue Body (zero nested interactive buttons) */}
                      <div
                        role="button"
                        tabIndex={0}
                        aria-label="点击继续对话"
                        onClick={(e) => {
                          e.stopPropagation();
                          e.currentTarget.blur();
                          advanceBeat();
                        }}
                        onKeyDown={(e) => {
                          if (
                            e.altKey ||
                            e.ctrlKey ||
                            e.metaKey ||
                            e.repeat ||
                            e.nativeEvent.isComposing ||
                            e.keyCode === 229
                          ) {
                            return;
                          }
                          if (e.key === ' ' || e.key === 'Enter') {
                            e.preventDefault();
                            e.stopPropagation();
                            advanceBeat();
                          }
                        }}
                        className="flex cursor-pointer items-start gap-2.5 outline-none focus-visible:ring-1 focus-visible:ring-amber-600"
                      >
                        <StorySpeakerPortrait
                          speakerId={currentBeat.speakerId}
                          speakerName={currentBeat.speakerName}
                          dialogueText={fullBeatText}
                          typedLength={typedChars}
                          muteBlips={effectiveMuted}
                          size="xs"
                          tone="wood"
                        />
                        <div className="min-w-0 flex-1">
                          {/* Full Readable Typewriter Speech Copy (Zero Truncation!) */}
                          <div className="font-bold break-words whitespace-pre-wrap text-[#23142e]">
                            {fullBeatText.slice(0, typedChars)}
                            {!isTypewriterDone && (
                              <span className="ml-0.5 inline-block h-2.5 w-1 animate-pulse bg-amber-600 align-middle" />
                            )}
                          </div>

                          {currentBeat.systemNote && (
                            <div className="mt-1 hidden items-center gap-1 rounded border border-fuchsia-400/35 bg-fuchsia-950/12 px-1.5 py-0.5 text-[0.84em] leading-snug font-bold text-fuchsia-900 max-md:inline-flex [@media(max-height:540px)]:inline-flex">
                              <PixelUiIcon name="sparkle" size={11} />
                              <span>{currentBeat.systemNote}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Pointer Tail aligned directly over the speaking character */}
                    <div
                      className="pointer-events-none relative -mt-1 h-2 w-2 -translate-x-1/2 rotate-45 border-r-2 border-b-2 border-[#22132e] bg-[#fffdf4]"
                      style={{ left: `${leftPct}%` }}
                    />
                  </div>
                );
              }

              // Off-screen Narrator / Giant Screen / Broadcast Caption Pill (Full Text Visible!)
              return (
                <div
                  key={`caption-${actIndex}-${actStep}-${beatIndex}`}
                  onPointerDown={(e) => e.stopPropagation()}
                  style={{
                    left: '50%',
                    top: '4%',
                    transform: 'translateX(-50%)',
                    width: 'min(480px, 86cqw)',
                  }}
                  className="absolute z-25 max-md:portrait:hidden max-md:!top-[calc(max(0.375rem,var(--safe-top))+2.5rem)] [@media(max-height:540px)]:!top-[calc(max(0.375rem,var(--safe-top))+2.5rem)]"
                >
                  <div
                    className="max-h-[64cqh] max-md:max-h-[calc(100cqh-max(0.375rem,var(--safe-top))-3.125rem)] [@media(max-height:540px)]:max-h-[calc(100cqh-max(0.375rem,var(--safe-top))-3.125rem)] overflow-y-auto border-2 border-amber-300/85 bg-[#140c26]/96 px-3 py-2 text-amber-50 shadow-[4px_4px_0_0_rgba(6,5,12,0.85)] transition hover:border-amber-200"
                    style={{ fontSize: 'clamp(10px, 1.85cqw, 12.5px)', lineHeight: 1.4 }}
                  >
                    {/* Sibling Header Slot (outside role="button") */}
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 rounded border border-amber-400/45 bg-amber-500/20 px-1.5 py-0.5 text-[0.86em] leading-none font-black text-amber-200">
                        <span>{currentBeat.speakerName}</span>
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="font-mono text-[0.76em] font-bold text-amber-200/80 tabular-nums">
                          第 {beatIndex + 1}/{activeBeats.length} 句
                        </span>
                        {autoPlay && (
                          <span className="rounded border border-amber-400/55 bg-amber-500/20 px-1 py-0.2 font-mono text-[0.74em] font-black text-amber-200 tabular-nums">
                            自动 {autoSpeed}×
                          </span>
                        )}
                        <StoryBacklogTriggerButton
                          count={backlog.count}
                          onClick={() => {
                            if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
                            setShowBacklog(true);
                          }}
                          variant="compact"
                        />
                        {isTypewriterDone && (
                          <span className="animate-bounce text-[0.8em] font-black text-amber-300">
                            ▼
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Clickable Narrator Body (zero nested interactive buttons) */}
                    <div
                      role="button"
                      tabIndex={0}
                      aria-label="点击继续旁白"
                      onClick={(e) => {
                        e.stopPropagation();
                        e.currentTarget.blur();
                        advanceBeat();
                      }}
                      onKeyDown={(e) => {
                        if (
                          e.altKey ||
                          e.ctrlKey ||
                          e.metaKey ||
                          e.repeat ||
                          e.nativeEvent.isComposing ||
                          e.keyCode === 229
                        ) {
                          return;
                        }
                        if (e.key === ' ' || e.key === 'Enter') {
                          e.preventDefault();
                          e.stopPropagation();
                          advanceBeat();
                        }
                      }}
                      className="flex cursor-pointer items-start gap-2.5 outline-none focus-visible:ring-1 focus-visible:ring-amber-300"
                    >
                      <StorySpeakerPortrait
                        speakerId={currentBeat.speakerId}
                        speakerName={currentBeat.speakerName}
                        dialogueText={fullBeatText}
                        typedLength={typedChars}
                        muteBlips={effectiveMuted}
                        isNarrator={!currentBeat.speakerId || currentBeat.speakerId === 'narrator'}
                        size="xs"
                        tone="amber"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold break-words whitespace-pre-wrap text-amber-50">
                          {fullBeatText.slice(0, typedChars)}
                          {!isTypewriterDone && (
                            <span className="ml-0.5 inline-block h-2.5 w-1 animate-pulse bg-amber-300 align-middle" />
                          )}
                        </div>
                        {currentBeat.systemNote && (
                          <div className="mt-1 hidden items-center gap-1 rounded border border-fuchsia-400/35 bg-fuchsia-950/55 px-1.5 py-0.5 text-[0.85em] leading-snug font-bold text-fuchsia-200 max-md:inline-flex [@media(max-height:540px)]:inline-flex">
                            <PixelUiIcon name="sparkle" size={11} />
                            <span>{currentBeat.systemNote}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* MOBILE / COMPACT IN-STAGE SUBTITLE OVERLAY (when dialogueMode === 'footer') */}
            {phase === 'playing' && currentBeat && dialogueMode === 'footer' && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  advanceBeat();
                }}
                className="absolute right-3 bottom-2.5 left-3 z-25 hidden max-h-[64cqh] cursor-pointer overflow-y-auto border-2 border-amber-300/80 bg-[#140c26]/96 px-3.5 py-2 shadow-[4px_4px_0_0_rgba(6,5,12,0.85)] max-md:block [@media(max-height:540px)_and_(orientation:landscape)]:block max-md:portrait:hidden"
              >
                <div className="flex items-start gap-2.5">
                  <StorySpeakerPortrait
                    speakerId={currentBeat.speakerId}
                    speakerName={currentBeat.speakerName}
                    dialogueText={fullBeatText}
                    typedLength={typedChars}
                    muteBlips={effectiveMuted}
                    isNarrator={!currentBeat.speakerId || currentBeat.speakerId === 'narrator'}
                    size="sm"
                    tone="amber"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs font-black text-amber-200">
                      <span className="inline-flex items-center gap-1">
                        <span>{currentBeat.speakerName}</span>
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {autoPlay && (
                          <span className="rounded border border-amber-400/55 bg-amber-500/20 px-1 py-0.2 font-mono text-[10px] font-black text-amber-200 tabular-nums">
                            自动 {autoSpeed}×
                          </span>
                        )}
                        <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                          <StoryBacklogTriggerButton
                            count={backlog.count}
                            onClick={() => {
                              if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
                              setShowBacklog(true);
                            }}
                            variant="compact"
                          />
                        </div>
                        <span className="font-mono text-[10px] text-slate-300 tabular-nums">
                          第 {beatIndex + 1}/{activeBeats.length} 句 · {isTypewriterDone ? '继续 ▼' : '展开'}
                        </span>
                      </div>
                    </div>
                    <p
                      className="mt-1 font-bold break-words whitespace-pre-wrap text-amber-50"
                      style={{ fontSize: 'clamp(10px, 1.85cqw, 12.5px)', lineHeight: 1.4 }}
                    >
                      {fullBeatText.slice(0, typedChars)}
                      {!isTypewriterDone && (
                        <span className="ml-0.5 inline-block h-2.5 w-1 animate-pulse bg-amber-300 align-middle" />
                      )}
                    </p>
                    {currentBeat.systemNote && (
                      <div className="mt-1 inline-flex items-center gap-1 rounded border border-fuchsia-400/35 bg-fuchsia-950/55 px-1.5 py-0.5 text-[10px] leading-snug font-bold text-fuchsia-200">
                        <PixelUiIcon name="sparkle" size={11} />
                        <span>{currentBeat.systemNote}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Death Gag In-Progress Pill (stays over the pixel gag animation) */}
            {phase === 'death_gag' && activeDeath && !deathCardReady && (
              <div className="pointer-events-none absolute top-3 left-1/2 z-30 -translate-x-1/2">
                <div className="inline-flex items-center gap-1.5 rounded-full border-2 border-rose-400 bg-rose-950/90 px-4 py-1 text-xs font-black whitespace-nowrap text-rose-100 shadow-lg sm:text-sm">
                  <PixelUiIcon name={GAG_ICON[activeDeath.gag]} size={14} />
                  <span>剧本翻车中...</span>
                </div>
              </div>
            )}

            {/* Climax Minigame Reward Toast */}
            {minigameRewardToast && (
              <div className="pointer-events-none absolute top-3 left-1/2 z-30 max-w-[92%] -translate-x-1/2">
                <div className="inline-flex items-center justify-center gap-1.5 border-2 border-amber-300/85 bg-[#150d28]/96 px-3.5 py-1.5 text-center text-[11px] font-extrabold text-amber-100 shadow-[3px_3px_0_0_rgba(6,5,12,0.85)] sm:text-xs">
                  <PixelUiIcon name={climaxSpec.propIcon} size={13} />
                  <span>{stripStoryUiEmoji(minigameRewardToast)}</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* DOCKED PORTRAIT VISUAL-NOVEL DIALOGUE & WALK DECK (Portrait Mobile <768px only) */}
        <div className="hidden max-md:portrait:flex min-h-0 flex-1 w-full flex-col gap-2">
          {phase === 'playing' && currentBeat ? (
            <div
              onClick={advanceBeat}
              className="flex min-h-0 flex-1 cursor-pointer flex-col justify-between border-2 border-amber-300/80 bg-[#140c26]/96 p-3 text-amber-50 shadow-[4px_4px_0_0_rgba(6,5,12,0.85)]"
            >
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-amber-400/25 pb-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <StorySpeakerPortrait
                    speakerId={currentBeat.speakerId}
                    speakerName={currentBeat.speakerName}
                    dialogueText={fullBeatText}
                    typedLength={typedChars}
                    muteBlips={true}
                    isNarrator={!currentBeat.speakerId || currentBeat.speakerId === 'narrator'}
                    size="sm"
                    tone="amber"
                  />
                  <div className="min-w-0">
                    <span className="inline-block max-w-full truncate rounded border border-amber-400/45 bg-amber-500/20 px-2 py-0.5 text-xs font-black text-amber-200">
                      {currentBeat.speakerName}
                    </span>
                    <div className="mt-0.5 font-mono text-[10px] font-bold text-amber-200/75 tabular-nums">
                      第 {beatIndex + 1}/{Math.max(1, activeBeats.length)} 句
                    </div>
                  </div>
                </div>
                <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                  <StoryBacklogTriggerButton
                    count={backlog.count}
                    onClick={() => {
                      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
                      setShowBacklog(true);
                    }}
                    variant="compact"
                  />
                </div>
              </div>

              <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto py-2.5">
                <p className="text-[13px] leading-relaxed font-bold break-words whitespace-pre-wrap text-amber-50">
                  {fullBeatText.slice(0, typedChars)}
                  {!isTypewriterDone && (
                    <span className="ml-0.5 inline-block h-3 w-1 animate-pulse bg-amber-300 align-middle" />
                  )}
                </p>
                {currentBeat.systemNote && (
                  <div className="mt-2 inline-flex items-start gap-1.5 rounded border border-fuchsia-400/40 bg-fuchsia-950/60 px-2 py-1 text-[11px] leading-snug font-bold text-fuchsia-200">
                    <PixelUiIcon name="sparkle" size={12} className="mt-0.5 shrink-0" />
                    <span>{currentBeat.systemNote}</span>
                  </div>
                )}
              </div>

              <div
                onClick={(e) => e.stopPropagation()}
                className="flex shrink-0 items-center justify-between gap-2 border-t border-amber-400/25 pt-2"
              >
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="自动播放"
                    aria-pressed={autoPlay}
                    data-active={autoPlay}
                    onClick={(e) => {
                      e.stopPropagation();
                      e.currentTarget.blur();
                      toggleAutoPlay();
                    }}
                    className={`px-btn !min-h-[32px] !px-2.5 !py-1 !text-[11px] ${autoPlay ? 'px-btn-accent' : ''}`}
                  >
                    <PixelUiIcon name={autoPlay ? 'clock' : 'play'} size={12} />
                    <span>{autoPlay ? '自动中' : '自动'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      e.currentTarget.blur();
                      cycleAutoSpeed();
                    }}
                    aria-label={`自动播放倍速 ${autoSpeed} 倍，点击切换`}
                    className="px-btn !min-h-[32px] !px-2 !py-1 font-mono !text-[11px] tabular-nums"
                  >
                    {autoSpeed}×
                  </button>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    advanceBeat();
                  }}
                  className="px-btn px-btn-accent !min-h-[34px] !px-3.5 !py-1.5 !text-xs active:scale-95"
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
          ) : phase === 'playing' && actStep === 'walk' && currentAct?.walkObjective ? (
            <div className="flex min-h-0 flex-1 flex-col justify-between gap-2">
              <div className="flex flex-col gap-1.5 border-2 border-amber-400/60 bg-[#140c26]/95 p-3 text-amber-50 shadow-[4px_4px_0_0_rgba(6,5,12,0.85)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-black text-amber-200">
                    <Compass className="h-3.5 w-3.5 shrink-0 text-[var(--px-accent)]" />
                    <span className="truncate">{cleanWalkLabel}</span>
                  </span>
                  <span className="px-plate shrink-0 !py-0.5 !text-[10px]">
                    {walkNear ? '可触发' : '探索中'}
                  </span>
                </div>
                <p className="text-xs leading-relaxed font-semibold text-amber-100/90">
                  {currentAct.walkObjective.hint}
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 border-2 border-amber-400/45 bg-[#100920]/95 px-3 py-2.5 shadow-[4px_4px_0_0_rgba(6,5,12,0.85)]">
                <div className="grid grid-cols-3 gap-1.5">
                  <div />
                  <button
                    type="button"
                    {...bindHoldKey('up')}
                    className="px-btn px-btn-icon touch-none select-none min-h-[42px] min-w-[42px]"
                    aria-label="向上移动"
                  >
                    <ChevronUp className="h-4 w-4" />
                  </button>
                  <div />
                  <button
                    type="button"
                    {...bindHoldKey('left')}
                    className="px-btn px-btn-icon touch-none select-none min-h-[42px] min-w-[42px]"
                    aria-label="向左移动"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    {...bindHoldKey('down')}
                    className="px-btn px-btn-icon touch-none select-none min-h-[42px] min-w-[42px]"
                    aria-label="向下移动"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    {...bindHoldKey('right')}
                    className="px-btn px-btn-icon touch-none select-none min-h-[42px] min-w-[42px]"
                    aria-label="向右移动"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex flex-1 flex-col items-end gap-1.5">
                  <button
                    type="button"
                    onClick={handleWalkInteract}
                    className={`px-btn !min-h-[44px] w-full max-w-[168px] !px-3.5 !py-2 !text-xs ${
                      walkNear ? 'px-btn-accent' : ''
                    }`}
                  >
                    <Sparkles className="h-4 w-4 shrink-0" />
                    <span>{walkNear ? '触发剧情' : '前往并触发'}</span>
                  </button>
                  <span className="text-[10px] font-bold text-amber-200/70">
                    也可直接点击上方画面移动
                  </span>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {/* Playable Walk Touch D-Pad & Trigger Button (anchored to full <main> so landscape phones keep stage unobstructed; portrait uses docked deck above!) */}
        {phase === 'playing' && actStep === 'walk' && currentAct?.walkObjective && (
          <>
            {/* Compact Mobile/Touch D-Pad (Bottom-Left) */}
            <div className="pointer-events-none safe-pb absolute bottom-2 left-2 z-30 grid grid-cols-3 gap-1 sm:bottom-3 sm:left-3 [@media(max-height:460px)]:bottom-1.5 [@media(max-height:460px)]:left-2 max-md:portrait:hidden">
              <div />
              <button
                type="button"
                {...bindHoldKey('up')}
                className="px-btn px-btn-icon pointer-events-auto touch-none select-none min-h-[38px] min-w-[38px]"
                aria-label="向上移动"
              >
                <ChevronUp className="h-4 w-4" />
              </button>
              <div />
              <button
                type="button"
                {...bindHoldKey('left')}
                className="px-btn px-btn-icon pointer-events-auto touch-none select-none min-h-[38px] min-w-[38px]"
                aria-label="向左移动"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                {...bindHoldKey('down')}
                className="px-btn px-btn-icon pointer-events-auto touch-none select-none min-h-[38px] min-w-[38px]"
                aria-label="向下移动"
              >
                <ChevronDown className="h-4 w-4" />
              </button>
              <button
                type="button"
                {...bindHoldKey('right')}
                className="px-btn px-btn-icon pointer-events-auto touch-none select-none min-h-[38px] min-w-[38px]"
                aria-label="向右移动"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Trigger Objective Button (Bottom-Right) */}
            <div className="safe-pb absolute right-2 bottom-2 z-30 sm:right-3 sm:bottom-3 [@media(max-height:460px)]:right-2 [@media(max-height:460px)]:bottom-1.5 max-md:portrait:hidden">
              <button
                type="button"
                onClick={handleWalkInteract}
                className={`px-btn !min-h-[38px] !px-3.5 !py-2 !text-xs sm:!min-h-0 sm:!text-sm [@media(max-height:460px)]:!px-2.5 [@media(max-height:460px)]:!py-1.5 [@media(max-height:460px)]:!text-xs ${
                  walkNear ? 'px-btn-accent' : ''
                }`}
              >
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>{walkNear ? '触发剧情 [E]' : '前往并触发 [E]'}</span>
              </button>
            </div>
          </>
        )}

        {/* Dramatic Choice Overlay (uses full <main> viewport so 1280×610, portrait & compact landscape display up to 4 options with zero bottom clipping!) */}
        {phase === 'playing' && actStep === 'choice' && currentAct && (() => {
          const actAlreadyPassed = bookCleared || actIndex < maxUnlockedAct;
          const actDeathIds = currentAct.options
            .filter((opt) => !opt.correct)
            .map((opt) => opt.deathId ?? `act_${currentAct.id}_${opt.id}`);
          const foundInActCount = actDeathIds.filter((id) => discoveredDeathIds.includes(id)).length;
          const hasRewoundThisAct = foundInActCount > 0;
          const maxShortcutKey = Math.min(4, currentAct.options.length);

          return (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-2 sm:p-3 [@media(min-height:461px)_and_(max-height:660px)]:p-2 [@media(max-height:460px)]:p-1.5">
              <div
                data-no-fullscreen="true"
                role="dialog"
                aria-modal="true"
                aria-label={currentAct.choicePrompt}
                className="px-modal max-h-[96%] w-full max-w-xl"
              >
                <div className="px-modal-head flex-nowrap gap-2 [@media(max-height:660px)]:!py-2">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <PixelUiIcon name="sparkle" size={14} className="shrink-0" />
                    <h3 className="truncate text-xs font-black sm:text-sm [@media(max-height:460px)]:text-xs">
                      抉择时刻 · 第 {actIndex + 1} 幕
                    </h3>
                  </div>
                  {currentAct.id === climaxSpec.actId && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!isAudioMuted()) horrorAudio.playLeverPull();
                        setActiveMinigame(climaxSpec.gameId);
                      }}
                      className={`px-btn shrink-0 ${climaxSolvedThisRun || climaxRewardClaimed ? '' : 'px-btn-accent'}`}
                    >
                      <span className="inline-flex items-center gap-1">
                        <PixelUiIcon name="sparkle" size={12} />
                        <span>
                          {climaxSolvedThisRun || climaxRewardClaimed ? '重玩机关' : `${climaxSpec.shortBtnLabel} +25 蜜罐币`}
                        </span>
                      </span>
                    </button>
                  )}
                </div>

                <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 sm:p-3.5 [@media(min-height:461px)_and_(max-height:660px)]:space-y-1.5 [@media(min-height:461px)_and_(max-height:660px)]:p-2.5 [@media(max-height:460px)]:space-y-1 [@media(max-height:460px)]:p-2">
                  <div className="px-card border-l-[3px] border-l-[var(--px-accent)] bg-[var(--px-badge-bg)] px-3 py-2 text-xs leading-relaxed font-black break-words whitespace-pre-wrap text-[var(--px-fg)] sm:text-[13px] [@media(max-height:660px)]:px-2.5 [@media(max-height:660px)]:py-1.5 [@media(max-height:660px)]:text-xs">
                    {currentAct.choicePrompt}
                  </div>
                  {currentAct.options.map((opt, idx) => {
                    const optDeathId = !opt.correct
                      ? (opt.deathId ?? `act_${currentAct.id}_${opt.id}`)
                      : null;
                    const isVisitedDeath = Boolean(
                      optDeathId && discoveredDeathIds.includes(optDeathId)
                    );
                    const isKnownTrueRoute = actAlreadyPassed && opt.correct;
                    const isUnexploredDeath = actAlreadyPassed && !opt.correct && !isVisitedDeath;
                    const isNewBranchHint = !actAlreadyPassed && hasRewoundThisAct && !isVisitedDeath;

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleSelectOption(opt)}
                        className={`px-card group flex min-h-[38px] w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-left transition-all duration-100 hover:-translate-y-0.5 hover:border-[var(--px-accent)] hover:shadow-[3px_3px_0_0_var(--px-ink)] hover:brightness-105 focus-visible:-translate-y-0.5 focus-visible:border-[var(--px-accent)] focus-visible:ring-2 focus-visible:ring-[var(--px-accent)] focus-visible:outline-none active:translate-y-[1px] active:shadow-[1px_1px_0_0_var(--px-ink)] sm:px-3.5 sm:py-2 [@media(max-height:660px)]:min-h-[34px] [@media(max-height:660px)]:px-2.5 [@media(max-height:660px)]:py-1.5 ${
                          isVisitedDeath ? 'opacity-80 hover:opacity-100' : ''
                        }`}
                      >
                        <span className="px-plate flex !h-5 !w-5 shrink-0 items-center justify-center !p-0 !text-[11px] transition-colors group-hover:!bg-[var(--px-accent)] group-hover:!text-[var(--px-accent-fg)] group-focus-visible:!bg-[var(--px-accent)] group-focus-visible:!text-[var(--px-accent-fg)]">
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-black text-[var(--px-fg)] sm:text-sm [@media(max-height:660px)]:text-xs">
                              {opt.text}
                            </span>
                            {isVisitedDeath && (
                              <span className="px-plate inline-flex items-center gap-0.5 !px-1.5 !py-0.5 !text-[10px] !text-rose-300">
                                <PixelUiIcon name="skull" size={10} />
                                <span>已收录死局</span>
                              </span>
                            )}
                            {isKnownTrueRoute && (
                              <span className="px-plate inline-flex items-center gap-0.5 !px-1.5 !py-0.5 !text-[10px] !text-emerald-300">
                                <PixelUiIcon name="check" size={10} />
                                <span>★ 真线已通</span>
                              </span>
                            )}
                            {isUnexploredDeath && (
                              <span className="px-plate inline-flex items-center gap-0.5 !px-1.5 !py-0.5 !text-[10px] !text-amber-300">
                                <PixelUiIcon name="sparkle" size={10} />
                                <span>✦ 未探索死局</span>
                              </span>
                            )}
                            {isNewBranchHint && (
                              <span className="px-plate inline-flex items-center gap-0.5 !px-1.5 !py-0.5 !text-[10px] !text-amber-200">
                                <PixelUiIcon name="star" size={10} />
                                <span>✦ 新分支</span>
                              </span>
                            )}
                          </div>
                          {opt.sublabel && (
                            <div className="mt-0.5 text-[11px] leading-snug text-[var(--px-muted)] [@media(max-height:660px)]:text-[10.5px]">
                              {opt.sublabel}
                            </div>
                          )}
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-[var(--px-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--px-accent)] group-focus-visible:translate-x-0.5 group-focus-visible:text-[var(--px-accent)]" />
                      </button>
                    );
                  })}
                </div>

                <div className="flex shrink-0 items-center justify-between gap-2 border-t-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3 py-1 text-[10px] font-bold text-[var(--px-muted)] [@media(max-height:460px)]:hidden">
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name="keyboard" size={11} />
                    <span>
                      {maxShortcutKey > 1 ? `按 [1]-[${maxShortcutKey}] 快速抉择` : '按 [1] 确认抉择'} · [L] 剧情回放
                    </span>
                  </span>
                  {actDeathIds.length > 0 && (
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <PixelUiIcon name={foundInActCount === actDeathIds.length ? 'star' : 'skull'} size={11} />
                      <span>
                        本幕死局 {foundInActCount}/{actDeathIds.length}
                      </span>
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* Death Card Overlay (Reveals smoothly after 1.15s pixel gag, with [R] instant rewind!) */}
        {phase === 'death_gag' && activeDeath && deathCardReady && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 p-2.5 sm:p-4 [@media(min-height:461px)_and_(max-height:660px)]:p-2 [@media(max-height:460px)]:p-1.5">
            <div
              data-no-fullscreen="true"
              role="dialog"
              aria-modal="true"
              aria-label={activeDeath.title}
              className="px-modal max-h-[96%] w-full max-w-md"
            >
              <div className="px-modal-head flex-nowrap gap-2 [@media(max-height:660px)]:!py-2">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <PixelUiIcon name="skull" size={17} />
                  <h3
                    className="truncate text-sm font-black text-rose-200 sm:text-base [@media(max-height:460px)]:text-sm"
                    title={activeDeath.title}
                  >
                    {activeDeath.title}
                  </h3>
                </div>
                {activeDeath.isNew ? (
                  <span className="px-plate shrink-0 !py-0.5 !text-[10px] !text-amber-300">
                    ✦ NEW! 已收录至图鉴
                  </span>
                ) : (
                  <span className="px-plate shrink-0 !py-0.5 !text-[10px]">
                    已收录死局
                  </span>
                )}
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-3.5 sm:p-4 [@media(min-height:461px)_and_(max-height:660px)]:p-3 [@media(max-height:460px)]:p-2.5">
                <p className="px-card p-2.5 text-xs leading-relaxed sm:p-3 sm:text-sm [@media(max-height:660px)]:p-2.5 [@media(max-height:660px)]:text-xs">
                  {activeDeath.desc}
                </p>

                <div className="px-card mt-2 px-3 py-2 text-xs [@media(max-height:660px)]:mt-1.5 [@media(max-height:660px)]:px-2.5 [@media(max-height:660px)]:py-1.5 [@media(max-height:460px)]:text-[11px]">
                  <span className="inline-flex items-center gap-1 font-extrabold text-[var(--px-accent)]">
                    <PixelUiIcon name="sparkle" size={12} />
                    <span>副本系统毒舌评语：</span>
                  </span>
                  {activeDeath.comment}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-end gap-2 [@media(max-height:660px)]:mt-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (!isAudioMuted()) soundEngine.playClick();
                      setShowDeathGallery(true);
                    }}
                    className="px-btn !min-h-[32px] gap-1"
                  >
                    <PixelUiIcon name="skull" size={13} />
                    <span>图鉴 ({discoveredDeathIds.length}/{allDeaths.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRewindChoice}
                    className="px-btn px-btn-accent !min-h-[32px] !px-3.5"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>时光倒流 · 重选本幕</span>
                    <span className="hidden text-[10px] font-extrabold opacity-75 sm:inline">[R]</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* MOBILE / COMPACT FULLSCREEN FLOATING HUD + TOP-RIGHT ≡ 更多 MENU */}
      <div className="hidden max-md:block [@media(max-height:540px)]:block">
        {/* Top-Left Minimal Floating Pill: Compact Return + Current Act Badge */}
        <div className="fixed top-[max(0.375rem,var(--safe-top))] left-[max(0.375rem,var(--safe-left))] z-30 flex max-w-[calc(100%-96px-var(--safe-left)-var(--safe-right))] items-center gap-1">
          <button
            type="button"
            onClick={() => {
              if (!isAudioMuted()) soundEngine.playClick();
              onExit();
            }}
            className="px-float-pill inline-flex shrink-0 items-center gap-1 px-2.5 py-1 text-[11px] font-black active:scale-95"
          >
            <span>← 返回</span>
          </button>
          <span className="px-plate min-w-0 truncate !py-1 !text-[10px] tabular-nums">
            <span className="shrink-0">
              第{actIndex + 1}/{book.acts.length}幕
            </span>
            <span className="truncate opacity-85">· {currentAct?.title}</span>
          </span>
        </div>

        {/* Top-Right Single ≡ 更多 Menu Toggle */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          className={`px-float-pill fixed top-[max(0.375rem,var(--safe-top))] right-[max(0.5rem,var(--safe-right))] ${
            mobileMenuOpen ? 'z-[55]' : 'z-30'
          } inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-black active:scale-95`}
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
                mobileMenuBackdropDownRef.current =
                  e.button === 0 && e.target === e.currentTarget;
              }}
              onClick={(e) => {
                const startedOnBackdrop = mobileMenuBackdropDownRef.current;
                mobileMenuBackdropDownRef.current = false;
                if (!startedOnBackdrop || e.target !== e.currentTarget) return;
                setMobileMenuOpen(false);
              }}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="快捷菜单"
              className="px-float-drawer fixed top-[calc(max(0.375rem,var(--safe-top))+2.125rem)] right-[max(0.5rem,var(--safe-right))] z-50 max-h-[calc(100%-max(0.375rem,var(--safe-top))-3rem)] w-[min(320px,calc(100%-16px))] overflow-y-auto p-2.5 text-xs"
            >
              {/* Current Act Status & System Note / Walk Hint */}
              <div className="px-card mb-2 px-2.5 py-1.5 text-[11px] leading-snug">
                <div className="mb-0.5 flex items-center justify-between gap-2">
                  <span className="font-black text-[var(--px-fg)]">
                    第 {actIndex + 1}/{book.acts.length} 幕 · {currentAct?.title}
                  </span>
                  <span className="px-plate inline-flex shrink-0 items-center gap-1 !py-0.5 !text-[10px]">
                    <PixelUiIcon name={statusIcon} size={10} />
                    <span>{statusText}</span>
                  </span>
                </div>
                {currentBeat?.systemNote && (
                  <p className="mt-1 flex items-start gap-1 text-[10px] text-[var(--px-accent)]">
                    <PixelUiIcon name="sparkle" size={11} className="mt-0.5 shrink-0" />
                    <span>{currentBeat.systemNote}</span>
                  </p>
                )}
                {!currentBeat?.systemNote && actStep === 'walk' && currentAct?.walkObjective?.hint && (
                  <p className="mt-1 flex items-start gap-1 text-[10px] text-[var(--px-fg)]">
                    <PixelUiIcon name="compass" size={11} className="mt-0.5 shrink-0" />
                    <span>{currentAct.walkObjective.hint}</span>
                  </p>
                )}
              </div>

              {/* Act Quick-Jump Switcher */}
              <div className="mb-2.5">
                <div className="mb-1 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-[10px] font-black tracking-wide text-[var(--px-muted)]">
                    <PixelUiIcon name="book" size={11} />
                    <span>选幕跳转</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isAudioMuted()) soundEngine.playClick();
                      setMobileMenuOpen(false);
                      setShowActDrawer(true);
                    }}
                    className="text-[10px] font-bold text-[var(--px-accent)] underline"
                  >
                    完整章节目录 →
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {book.acts.map((act, idx) => {
                    const unlocked = idx <= maxUnlockedAct;
                    const actPassed = bookCleared || idx < checkpointAct;
                    const active = idx === actIndex;
                    return (
                      <button
                        key={act.id}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => {
                          if (!isAudioMuted()) soundEngine.playClick();
                          setMobileMenuOpen(false);
                          startAct(idx);
                        }}
                        data-active={active}
                        className={`px-btn !min-h-[24px] !px-1.5 !text-[10px] tabular-nums ${
                          active ? 'px-btn-accent' : unlocked ? '' : 'opacity-50'
                        }`}
                        title={
                          actPassed
                            ? `第 ${idx + 1} 幕（已通关）`
                            : unlocked
                              ? `第 ${idx + 1} 幕（未读）`
                              : `第 ${idx + 1} 幕（未解锁）`
                        }
                      >
                        {unlocked ? (
                          <span className="inline-flex items-center gap-0.5">
                            {actPassed ? (
                              <PixelUiIcon name="check" size={9} />
                            ) : !active ? (
                              <PixelUiIcon name="sparkle" size={9} />
                            ) : null}
                            <span>第 {idx + 1} 幕</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5">
                            <PixelUiIcon name="lock" size={10} />
                            <span>{idx + 1}</span>
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Climax Minigame & Display Toggles */}
              <div className="mb-2.5">
                <div className="mb-1 inline-flex items-center gap-1 text-[10px] font-black tracking-wide text-[var(--px-muted)]">
                  <PixelUiIcon name="settings" size={11} />
                  <span>剧场辅助与显示</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {phase === 'playing' && currentAct?.id === climaxSpec.actId && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!isAudioMuted()) horrorAudio.playLeverPull();
                        setMobileMenuOpen(false);
                        setActiveMinigame(climaxSpec.gameId);
                      }}
                      className={`px-btn col-span-2 !justify-start ${climaxSolvedThisRun || climaxRewardClaimed ? '' : 'px-btn-accent'}`}
                    >
                      <PixelUiIcon name={climaxSpec.propIcon} size={13} />
                      {climaxSolvedThisRun || climaxRewardClaimed ? (
                        <span className="inline-flex items-center gap-1">
                          <span>{climaxSpec.shortBtnLabel}</span>
                          <PixelUiIcon name="check" size={11} />
                          <span>（重玩）</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <span>{climaxSpec.shortBtnLabel} +25</span>
                          <PixelUiIcon name="honey" size={11} />
                        </span>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      if (!isAudioMuted()) horrorAudio.playButtonPress();
                      setShowHints((v) => !v);
                    }}
                    data-active={showHints}
                    className="px-btn !justify-start"
                  >
                    <PixelUiIcon name="guide" size={13} />
                    <span>线索框：{showHints ? '开' : '关'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      if (!isAudioMuted()) soundEngine.playClick();
                      setDialogueMode((m) => (m === 'bubble' ? 'footer' : 'bubble'));
                    }}
                    className="px-btn !justify-start"
                  >
                    <PixelUiIcon name={dialogueMode === 'bubble' ? 'emote' : 'notes'} size={13} />
                    <span>{dialogueMode === 'bubble' ? '气泡模式' : '字幕模式'}</span>
                  </button>

                  <button
                    type="button"
                    aria-label="自动播放"
                    aria-pressed={autoPlay}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      toggleAutoPlay();
                    }}
                    data-active={autoPlay}
                    className={`px-btn !justify-start ${autoPlay ? 'px-btn-accent' : ''}`}
                  >
                    <PixelUiIcon name={autoPlay ? 'clock' : 'play'} size={13} />
                    <span>自动：{autoPlay ? '开' : '关'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      cycleAutoSpeed();
                    }}
                    className="px-btn !justify-start tabular-nums"
                  >
                    <PixelUiIcon name="clock" size={13} />
                    <span>倍速：{autoSpeed}×</span>
                  </button>

                  <button
                    type="button"
                    data-bgm-mute-toggle="true"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      handleToggleMute();
                    }}
                    className="px-btn col-span-2 !justify-start"
                  >
                    <PixelUiIcon name={muted ? 'mute' : 'music'} size={13} />
                    <span>{muted ? '背景配乐：已静音（点击开启）' : '背景配乐：开启中（点击静音）'}</span>
                  </button>
                </div>
              </div>

              {/* Death Gallery, Map, Lobby & Exit */}
              <div className="space-y-1.5 border-t-2 border-[var(--px-ink)] pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!isAudioMuted()) horrorAudio.playButtonPress();
                    setMobileMenuOpen(false);
                    setShowDeathGallery(true);
                  }}
                  className="px-btn w-full !justify-between"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <PixelUiIcon name="skull" size={13} />
                    <span>死亡图鉴</span>
                  </span>
                  <span className="text-[10px] opacity-85">
                    {discoveredDeathIds.length}/{allDeaths.length}
                  </span>
                </button>

                <StoryBacklogTriggerButton
                  count={backlog.count}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setShowBacklog(true);
                  }}
                  variant="warm"
                  className="w-full justify-center py-1.5"
                />

                <div className={`grid gap-1.5 pt-0.5 ${onOpenMap ? 'grid-cols-3' : 'grid-cols-2'}`}>
                  {onOpenMap && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onOpenMap();
                      }}
                      className="px-btn"
                    >
                      <PixelUiIcon name="map" size={13} />
                      <span>地图</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (!isAudioMuted()) soundEngine.playClick();
                      setMobileMenuOpen(false);
                      setPhase('lobby');
                    }}
                    className="px-btn"
                  >
                    <PixelUiIcon name="books" size={13} />
                    <span>目录</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isAudioMuted()) soundEngine.playClick();
                      setMobileMenuOpen(false);
                      onExit();
                    }}
                    className="px-btn !text-rose-200"
                  >
                    ← 退出
                  </button>
                </div>
              </div>
            </div>
          </>
        )}

        {/* Bottom-Right Tiny Floating Continue Pill During Dialogue */}
        {phase === 'playing' && currentBeat && dialogueMode !== 'footer' && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              advanceBeat();
            }}
            className="px-btn px-btn-accent fixed right-[max(0.5rem,var(--safe-right))] bottom-[max(0.5rem,var(--safe-bottom))] z-30 !px-3 !py-1 active:scale-95 max-md:portrait:hidden"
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
        )}
      </div>

      {/* Bottom Dialogue Controls BELOW the 16:9 Stage (Desktop >900px & >540px tall; hidden on mobile/compact fullscreen) */}
      {phase === 'playing' && currentBeat && dialogueMode === 'bubble' && (
        <section
          onClick={advanceBeat}
          className="px-stage-header safe-pb safe-pl safe-pr flex h-9 shrink-0 cursor-pointer items-center justify-between gap-2 border-t-[3px] border-b-0 border-[var(--px-ink)] px-2.5 sm:h-10 sm:px-4 [@media(max-height:660px)]:h-9 max-md:hidden [@media(max-height:540px)]:hidden"
        >
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <span className="px-plate inline-flex min-w-0 items-center gap-1">
              <PixelUiIcon name="paw" size={12} />
              <span className="truncate">{currentBeat.speakerName}</span>
            </span>
            <span className="shrink-0 font-mono text-[10px] font-bold text-[var(--px-muted)] tabular-nums sm:text-xs">
              第 {beatIndex + 1}/{activeBeats.length} 句
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              aria-label="自动播放"
              aria-pressed={autoPlay}
              data-active={autoPlay}
              onClick={(e) => {
                e.stopPropagation();
                e.currentTarget.blur();
                toggleAutoPlay();
              }}
              title={autoPlay ? '关闭自动播放（快捷键 A）' : '开启自动播放（快捷键 A）'}
              className={`px-btn ${autoPlay ? 'px-btn-accent' : ''}`}
            >
              <PixelUiIcon name={autoPlay ? 'clock' : 'play'} size={12} />
              <span>{autoPlay ? '自动中' : '自动'}</span>
              <span className="hidden text-[10px] opacity-75 lg:inline">[A]</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                e.currentTarget.blur();
                cycleAutoSpeed();
              }}
              title={`切换自动播放倍速（当前 ${autoSpeed}×，可选 1× / 1.5× / 2×）`}
              aria-label={`自动播放倍速 ${autoSpeed} 倍，点击切换`}
              className="px-btn font-mono tabular-nums"
            >
              {autoSpeed}×
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                e.currentTarget.blur();
                if (!isAudioMuted()) soundEngine.playClick();
                setDialogueMode('footer');
              }}
              title="切换为经典底栏对话模式"
              className="px-btn"
            >
              <PixelUiIcon name="emote" size={13} />
              <span className="hidden sm:inline">气泡模式</span>
              <span className="sm:hidden">气泡</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                advanceBeat();
              }}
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
              <span className="hidden text-[10px] opacity-75 sm:inline">[Space]</span>
            </button>
          </div>
        </section>
      )}

      {phase === 'playing' && currentBeat && dialogueMode === 'footer' && (
        <section
          onClick={advanceBeat}
          className="px-stage-header safe-pb shrink-0 cursor-pointer border-t-[3px] border-b-0 border-[var(--px-ink)] px-3 py-1.5 sm:px-5 sm:py-2 [@media(max-height:660px)]:py-1.5 max-md:hidden [@media(max-height:540px)]:hidden"
        >
          <div className="mx-auto flex max-w-4xl items-start gap-3">
            {/* Omitting typedLength here avoids duplicate voice blips since the mobile footer portrait stays mounted */}
            <StorySpeakerPortrait
              speakerId={currentBeat.speakerId}
              speakerName={currentBeat.speakerName}
              dialogueText={fullBeatText}
              muteBlips={true}
              isNarrator={!currentBeat.speakerId || currentBeat.speakerId === 'narrator'}
              size="sm"
              tone="amber"
            />
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex flex-nowrap items-center justify-between gap-2 [@media(max-height:660px)]:mb-0.5">
                <div className="px-plate inline-flex min-w-0 items-center gap-1">
                  <PixelUiIcon name="paw" size={12} />
                  <span className="truncate">{currentBeat.speakerName}</span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                  <span className="shrink-0 font-mono text-[10px] font-bold text-[var(--px-muted)] tabular-nums sm:text-xs">
                    第 {beatIndex + 1}/{activeBeats.length} 句
                  </span>
                  <button
                    type="button"
                    aria-label="自动播放"
                    aria-pressed={autoPlay}
                    data-active={autoPlay}
                    onClick={(e) => {
                      e.stopPropagation();
                      e.currentTarget.blur();
                      toggleAutoPlay();
                    }}
                    title={autoPlay ? '关闭自动播放（快捷键 A）' : '开启自动播放（快捷键 A）'}
                    className={`px-btn ${autoPlay ? 'px-btn-accent' : ''}`}
                  >
                    <PixelUiIcon name={autoPlay ? 'clock' : 'play'} size={12} />
                    <span>{autoPlay ? '自动中' : '自动'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      e.currentTarget.blur();
                      cycleAutoSpeed();
                    }}
                    title={`切换自动播放倍速（当前 ${autoSpeed}×，可选 1× / 1.5× / 2×）`}
                    aria-label={`自动播放倍速 ${autoSpeed} 倍，点击切换`}
                    className="px-btn font-mono tabular-nums"
                  >
                    {autoSpeed}×
                  </button>
                  <StoryBacklogTriggerButton
                    count={backlog.count}
                    onClick={() => {
                      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
                      setShowBacklog(true);
                    }}
                    variant="warm"
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      e.currentTarget.blur();
                      if (!isAudioMuted()) soundEngine.playClick();
                      setDialogueMode('bubble');
                    }}
                    title="切换为角色悬浮气泡模式"
                    className="px-btn"
                  >
                    <PixelUiIcon name="notes" size={13} />
                    <span className="hidden sm:inline">底栏模式</span>
                    <span className="sm:hidden">底栏</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      advanceBeat();
                    }}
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
                    <span className="hidden text-[10px] opacity-75 sm:inline">[Space]</span>
                  </button>
                </div>
              </div>

              <div className="max-h-[5.5rem] min-h-[2.2rem] overflow-y-auto text-xs leading-relaxed text-[var(--px-head-fg)] sm:min-h-[2.5rem] sm:text-sm [@media(max-height:660px)]:max-h-[4.4rem] [@media(max-height:660px)]:min-h-[2.1rem] [@media(max-height:660px)]:text-xs [@media(max-height:660px)]:leading-snug">
                {fullBeatText.slice(0, typedChars)}
                {!isTypewriterDone && (
                  <span className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse bg-[var(--px-accent)] align-middle" />
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {renderDeathGalleryModal()}
      {renderActDrawerModal()}

      <StoryBacklogModal
        open={showBacklog}
        onClose={() => setShowBacklog(false)}
        title={book.title}
        entries={backlog.entries}
        theme="warm"
      />

      {activeMinigame && (
        <MysteryMinigameModal
          gameId={activeMinigame}
          onComplete={handleMinigameComplete}
          onClose={handleMinigameClose}
          muted={effectiveMuted}
        />
      )}
    </div>
  );
};
