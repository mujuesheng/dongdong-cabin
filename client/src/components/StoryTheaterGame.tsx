import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  ChevronRight,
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
  recordStoryDeath,
  saveStoryCheckpoint,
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
import { soundEngine } from '../lib/sound';
import { StudioAudioPlayer, type StudioTrackSource } from '../lib/studioAudioPlayer';
import { addTownHoneyCoins } from '../lib/townEconomy';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';
import {
  MysteryMinigameModal,
  type MysteryMinigameId,
} from './MysteryInteractiveMinigames';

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

const GAG_EMOJI: Record<StoryDeathGagAnim, string> = {
  truck: '🚚',
  zap: '⚡',
  security: '🚨',
  collapse: '💫',
  freeze: '🧊',
};

interface ClimaxMinigameSpec {
  actId: number;
  gameId: MysteryMinigameId;
  propX: number;
  propY: number;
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
    propY: 274,
    propEmoji: '🔦',
    propLabel: '紫外核对723分原卷',
    shortBtnLabel: '紫外验卷',
    rewardToast: '🔦 紫外核对完成 · 换分伪符已碎裂！额外奖励 🍯 +25 蜜罐币！',
    shot: {
      focusX: 320,
      focusY: 162,
      zoom: 1.64,
      durationSec: 2.7,
      shakeAmp: 3.6,
      caption: '⚡ 紫外核对完成 · 换分伪符轰然碎裂！',
      accentHex: '#c084fc',
      rimTint: '#2e1065',
    },
  },
  zhenjiaqianjin: {
    actId: 7,
    gameId: 'zhenjia_vault_equity',
    propX: 462,
    propY: 288,
    propEmoji: '🔐',
    propLabel: '昭盛51%股权密匣',
    shortBtnLabel: '股权密匣',
    rewardToast: '🔐 昭盛 51% 股权密匣弹开并同步直播推闸！额外奖励 🍯 +25 蜜罐币！',
    shot: {
      focusX: 462,
      focusY: 184,
      zoom: 1.62,
      durationSec: 2.7,
      shakeAmp: 3.5,
      caption: '🔐 51% 股权密匣弹开 · 全城大屏直连推闸！',
      accentHex: '#fbbf24',
      rimTint: '#451a03',
    },
  },
  moshi: {
    actId: 7,
    gameId: 'moshi_bunker_seal',
    propX: 424,
    propY: 286,
    propEmoji: '🛡️',
    propLabel: '防爆铁门三栓焊封',
    shortBtnLabel: '防爆焊封',
    rewardToast: '🛡️ 雾岭防爆铁门三栓焊封＋太阳能电网配平完成！额外奖励 🍯 +25 蜜罐币！',
    shot: {
      focusX: 424,
      focusY: 184,
      zoom: 1.66,
      durationSec: 2.8,
      shakeAmp: 4.0,
      caption: '🛡️ 防爆铁门三栓液压焊封 · 太阳能电网满载锁定！',
      accentHex: '#34d399',
      rimTint: '#064e3b',
    },
  },
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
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
  const [actStep, setActStep] = useState<ActStep>('intro');
  const [beatIndex, setBeatIndex] = useState<number>(0);
  const [successBeats, setSuccessBeats] = useState<StoryDialogueBeat[]>([]);
  const [typedChars, setTypedChars] = useState<number>(0);
  const [walkNear, setWalkNear] = useState<boolean>(false);

  const [activeDeath, setActiveDeath] = useState<ActiveDeathState | null>(null);
  const [deathCardReady, setDeathCardReady] = useState<boolean>(false);
  const [firstClearBonus, setFirstClearBonus] = useState<boolean>(false);

  const [muted, setMuted] = useState<boolean>(false);
  const [showHints, setShowHints] = useState<boolean>(false);
  const [showDeathGallery, setShowDeathGallery] = useState<boolean>(false);
  const [showActDrawer, setShowActDrawer] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [dialogueMode, setDialogueMode] = useState<'bubble' | 'footer'>('bubble');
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
  const rewardToastTimerRef = useRef<number | null>(null);

  showHintsRef.current = showHints;
  climaxSolvedRef.current = climaxSolvedThisRun;

  const climaxSpec = CLIMAX_MINIGAME_MAP[book.id];

  // Reset per-run mini-game completion state cleanly if book prop switches
  useEffect(() => {
    setClimaxSolvedThisRun(false);
    climaxSolvedRef.current = false;
    setActiveMinigame(null);
    setMinigameRewardToast(null);
    pendingPostWalkRef.current = false;
  }, [book.id]);

  useEffect(() => {
    return () => {
      if (rewardToastTimerRef.current !== null) {
        window.clearTimeout(rewardToastTimerRef.current);
      }
    };
  }, []);

  const allDeaths = useMemo(() => collectAllDeathsFromBook(book), [book]);
  const discoveredDeathIds = save.discoveredDeaths[book.id] ?? [];
  const checkpointAct = clamp(save.checkpointAct[book.id] ?? 0, 0, Math.max(0, book.acts.length - 1));
  const bookCleared = save.clearedBooks.includes(book.id);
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

  // ---- Studio BGM Engine ----
  useEffect(() => {
    const player = new StudioAudioPlayer({ volume: 0.62, volumeCeiling: 0.82, muted: false });
    audioRef.current = player;
    return () => {
      player.stop(0.35);
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    const player = audioRef.current;
    if (!player) return;
    player.setMuted(muted);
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
    liveRef.current.actors = act.actors.map((a) => ({
      id: a.id,
      name: a.name,
      title: a.title,
      species: a.species,
      x: a.x,
      y: a.y,
      facing: a.facing,
      pose: a.pose ?? 'idle',
      emote: a.emote ?? 'none',
      isPlayer: a.isPlayer,
      outfitColor: a.outfitColor,
      layer: a.layer ?? 'stage',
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
    }));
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

      horrorAudio.playWoodDoorCreak();
      pendingPostWalkRef.current = false;
      setActiveMinigame(null);

      const updatedSave = saveStoryCheckpoint(book.id, clampedIdx);
      setSave(updatedSave);
      setActIndex(clampedIdx);
      setSuccessBeats([]);
      setActiveDeath(null);
      setDeathCardReady(false);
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
    [book, initLiveActorsFromAct]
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
      for (const act of currentBeat.actions) {
        const target = live.actors.find((a) => a.id === act.actorId);
        if (!target) continue;
        if (typeof act.moveToX === 'number') target.targetX = act.moveToX;
        if (typeof act.moveToY === 'number') target.targetY = act.moveToY;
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
        caption: '📽️ 全场巨幕实锤公开！',
        accentHex: '#38bdf8',
        shotKey: `projector_${currentAct?.id ?? 0}`,
      });
    } else if (fx === 'pact_glitch') {
      koiRef.current?.electricHit(0.75, 0.45, '#c084fc', 10);
    } else if (fx === 'confetti') {
      koiRef.current?.victoryShower(0.5, 0.4, 24);
    }

    // Play material-accurate foley SFX
    playBeatFoleySfx(currentBeat);
  }, [currentBeat, phase, currentAct]);

  // ---- Typewriter Effect ----
  const fullBeatText = currentBeat?.text ?? '';
  const isTypewriterDone = typedChars >= fullBeatText.length;

  useEffect(() => {
    if (!currentBeat || phase !== 'playing') return;
    if (typedChars >= fullBeatText.length) return;

    const timer = window.setTimeout(() => {
      setTypedChars((c) => Math.min(fullBeatText.length, c + 1));
    }, 24);
    return () => window.clearTimeout(timer);
  }, [currentBeat, phase, typedChars, fullBeatText]);

  // ---- Transition after reaching Walk Objective (with Climax Tactile Mini-Game Hook!) ----
  const proceedAfterWalk = useCallback(() => {
    if (!currentAct) return;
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
      horrorAudio.playLockUnlock();
      horrorAudio.playHeavyStoneSlide(1.8);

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
        addTownHoneyCoins(25);
        setMinigameRewardToast(climaxSpec.rewardToast);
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
    [climaxSpec, proceedAfterWalk]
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
    if (phase !== 'playing' || !currentAct || activeMinigame) return;
    if (actStep !== 'intro' && actStep !== 'post_walk' && actStep !== 'success') return;

    if (!isTypewriterDone) {
      setTypedChars(fullBeatText.length);
      return;
    }

    horrorAudio.playPaperRustle();
    if (beatIndex + 1 < activeBeats.length) {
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
        const { save: nextSave, firstClear } = recordStoryClear(book);
        setSave(nextSave);
        setFirstClearBonus(firstClear);
        if (firstClear && book.clearRewardCoins > 0) {
          addTownHoneyCoins(book.clearRewardCoins);
        }
        horrorAudio.playLockUnlock();
        soundEngine.playSecretUnlock();
        koiRef.current?.victoryShower(0.5, 0.55, 36);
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
    book,
    startAct,
  ]);

  // ---- Handle Dramatic Choice Selection ----
  const handleSelectOption = useCallback(
    (opt: StoryChoiceOption) => {
      if (phase !== 'playing' || actStep !== 'choice' || !currentAct) return;

      if (opt.correct) {
        soundEngine.playHeal();
        koiRef.current?.burst(0.5, 0.55, '#fbbf24', { count: 22, speed: 150 });
        if (opt.successBeats && opt.successBeats.length > 0) {
          setSuccessBeats(opt.successBeats);
          setActStep('success');
          setBeatIndex(0);
        } else if (actIndex + 1 < book.acts.length) {
          startAct(actIndex + 1);
        } else {
          const { save: nextSave, firstClear } = recordStoryClear(book);
          setSave(nextSave);
          setFirstClearBonus(firstClear);
          if (firstClear && book.clearRewardCoins > 0) {
            addTownHoneyCoins(book.clearRewardCoins);
          }
          soundEngine.playSecretUnlock();
          koiRef.current?.victoryShower(0.5, 0.55, 36);
          setPhase('ending');
        }
      } else {
        // Trigger Hilarious Death Gag!
        const gag: StoryDeathGagAnim = opt.deathGag ?? 'collapse';
        const deathId = opt.deathId ?? `act_${currentAct.id}_${opt.id}`;
        const { save: nextSave, isNew } = recordStoryDeath(book.id, deathId);
        setSave(nextSave);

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
        horrorAudio.playJumpscareStinger();
        if (gag === 'freeze') {
          horrorAudio.playGlassChime();
        } else if (gag === 'truck' || gag === 'security') {
          horrorAudio.playMetalClank();
        } else if (gag === 'zap') {
          horrorAudio.playStaticBurst(0.35);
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
    [phase, actStep, currentAct, actIndex, book, startAct]
  );

  // Reveal Death Card smoothly after 1.15s of watching the pixel gag animate
  useEffect(() => {
    if (phase !== 'death_gag') return;
    const t = window.setTimeout(() => setDeathCardReady(true), 1150);
    return () => window.clearTimeout(t);
  }, [phase]);

  // ---- Instant Zero-Frustration Rewind to Current Act Choice ----
  const handleRewindChoice = useCallback(() => {
    if (!currentAct) return;
    horrorAudio.playClockToll();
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

  // ---- Trigger Walk Action Button ([E] / ✨ 触发剧情) ----
  const handleWalkInteract = useCallback(() => {
    if (phase !== 'playing' || actStep !== 'walk' || !currentAct?.walkObjective) return;
    const obj = currentAct.walkObjective;
    const player = liveRef.current.actors.find((a) => a.isPlayer) ?? liveRef.current.actors[0];
    if (!player) {
      completeWalkObjective();
      return;
    }
    const dist = Math.hypot(player.x - obj.targetX, player.y - obj.targetY);
    if (dist <= obj.radius + 14) {
      completeWalkObjective();
    } else {
      // Smoothly auto-walk toward the objective beacon and trigger upon arrival!
      liveRef.current.walkTarget = {
        x: clamp(obj.targetX, currentAct.walkBounds.minX, currentAct.walkBounds.maxX),
        y: clamp(obj.targetY, currentAct.walkBounds.minY, currentAct.walkBounds.maxY),
        triggerOnArrive: true,
      };
      soundEngine.playClick();
    }
  }, [phase, actStep, currentAct, completeWalkObjective]);

  // ---- Canvas Pointer Click (Walk-to-Click OR Dialogue Advance) ----
  const handleStagePointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (phase !== 'playing' || !currentAct) return;

      if (actStep === 'intro' || actStep === 'post_walk' || actStep === 'success') {
        advanceBeat();
        return;
      }

      if (actStep === 'walk') {
        const canvas = stageCanvasRef.current;
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        const lx = ((e.clientX - rect.left) / rect.width) * STAGE_W;
        const ly = ((e.clientY - rect.top) / rect.height) * STAGE_H;

        const bounds = currentAct.walkBounds;
        const clampedX = clamp(lx, bounds.minX, bounds.maxX);
        const clampedY = clamp(ly, bounds.minY, bounds.maxY);

        const obj = currentAct.walkObjective;
        // Exact fitted ±26px comfy 2D prop hit box around (targetX, targetY)
        const clickedBeacon = obj
          ? (Math.abs(lx - obj.targetX) <= 26 && Math.abs(ly - obj.targetY) <= 26) ||
            Math.hypot(lx - obj.targetX, ly - obj.targetY) <= obj.radius
          : false;

        if (clickedBeacon) {
          horrorAudio.playButtonPress();
        }
        liveRef.current.walkTarget = {
          x: clickedBeacon && obj ? clamp(obj.targetX, bounds.minX, bounds.maxX) : clampedX,
          y: clickedBeacon && obj ? clamp(obj.targetY, bounds.minY, bounds.maxY) : clampedY,
          triggerOnArrive: clickedBeacon,
        };
      }
    },
    [phase, currentAct, actStep, advanceBeat]
  );

  // ---- Keyboard Controls (WASD / Arrows / Space / Enter / E / 1-3 / Esc) ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const targetEl = e.target as HTMLElement | null;
      if (
        targetEl &&
        (targetEl.tagName === 'INPUT' ||
          targetEl.tagName === 'TEXTAREA' ||
          targetEl.tagName === 'SELECT' ||
          targetEl.isContentEditable)
      ) {
        return;
      }

      if (activeMinigame) {
        return;
      }

      if (showDeathGallery || showActDrawer) {
        if (e.key === 'Escape') {
          setShowDeathGallery(false);
          setShowActDrawer(false);
        }
        return;
      }

      if (phase === 'death_gag') {
        if (!e.repeat && (e.key === ' ' || e.key === 'Enter' || e.key === 'r' || e.key === 'R') && deathCardReady) {
          e.preventDefault();
          handleRewindChoice();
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
        } else if (!e.repeat && (k === 'e' || e.key === ' ' || e.key === 'Enter')) {
          e.preventDefault();
          handleWalkInteract();
        }
      } else if (actStep === 'intro' || actStep === 'post_walk' || actStep === 'success') {
        if (!e.repeat && (e.key === ' ' || e.key === 'Enter')) {
          e.preventDefault();
          advanceBeat();
        }
      } else if (actStep === 'choice') {
        if (e.repeat) return;
        const idx = e.key === '1' ? 0 : e.key === '2' ? 1 : e.key === '3' ? 2 : -1;
        if (idx >= 0 && currentAct.options[idx]) {
          e.preventDefault();
          handleSelectOption(currentAct.options[idx]);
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

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    activeMinigame,
    showDeathGallery,
    showActDrawer,
    phase,
    deathCardReady,
    currentAct,
    actStep,
    advanceBeat,
    handleWalkInteract,
    handleSelectOption,
    handleRewindChoice,
  ]);

  // ---- Main 60 FPS Stage Canvas Render & Simulation Loop ----
  useEffect(() => {
    if (phase !== 'playing' && phase !== 'death_gag') return;

    let rafId = 0;
    let lastTs = performance.now();
    let prevNear = false;

    const tick = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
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
        if (activeWalkPlayer) {
          const player = activeWalkPlayer;
          let inX = 0;
          let inY = 0;
          if (live.keys.left) inX -= 1;
          if (live.keys.right) inX += 1;
          if (live.keys.up) inY -= 1;
          if (live.keys.down) inY += 1;

          const moveSpeed = 148;
          if (inX !== 0 || inY !== 0) {
            const mag = Math.hypot(inX, inY);
            const desiredVx = (inX / mag) * moveSpeed;
            const desiredVy = (inY / mag) * moveSpeed;
            const accelLerp = Math.min(1, dt * 15);
            player.vx += (desiredVx - player.vx) * accelLerp;
            player.vy += (desiredVy - player.vy) * accelLerp;
            player.x = clamp(
              player.x + player.vx * dt,
              currentAct.walkBounds.minX,
              currentAct.walkBounds.maxX
            );
            player.y = clamp(
              player.y + player.vy * dt,
              currentAct.walkBounds.minY,
              currentAct.walkBounds.maxY
            );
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
                player.x = clamp(
                  player.x + stepX,
                  currentAct.walkBounds.minX,
                  currentAct.walkBounds.maxX
                );
                player.y = clamp(
                  player.y + stepY,
                  currentAct.walkBounds.minY,
                  currentAct.walkBounds.maxY
                );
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
              player.x = clamp(
                player.x + player.vx * dt,
                currentAct.walkBounds.minX,
                currentAct.walkBounds.maxX
              );
              player.y = clamp(
                player.y + player.vy * dt,
                currentAct.walkBounds.minY,
                currentAct.walkBounds.maxY
              );
              player.walking = true;
            } else {
              player.vx = 0;
              player.vy = 0;
              player.walking = false;
              if (player.pose === 'walk') player.pose = 'idle';
            }
          }

          // Check distance to walk objective beacon
          const obj = currentAct.walkObjective;
          if (obj) {
            const dist = Math.hypot(player.x - obj.targetX, player.y - obj.targetY);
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
        const ctx = canvas?.getContext('2d');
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

          renderStoryStage(ctx, {
            stage: currentAct.stage,
            bookId: book.id,
            bgmMood: currentAct.bgmMood,
            time: live.elapsed,
            actors: live.actors,
            walkObjective: phase === 'playing' && actStep === 'walk' ? currentAct.walkObjective : null,
            walkTargetPos: phase === 'playing' && actStep === 'walk' ? live.walkTarget : null,
            walkObjectiveNear: prevNear,
            showHints: showHintsRef.current,
            screenDisplayText: currentAct.screenDisplayText,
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

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [phase, actStep, currentAct, completeWalkObjective, book.id, climaxSpec]);

  // ---- Lobby Protagonist Animated Preview Loop ----
  useEffect(() => {
    if (phase !== 'lobby') return;
    let rafId = 0;
    const start = performance.now();
    const tick = (ts: number) => {
      const canvas = previewCanvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        renderStoryActorPreview(
          ctx,
          protagonistSpecies,
          book.protagonistName,
          (ts - start) / 1000,
          protagonistOutfitColor
        );
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [phase, protagonistSpecies, protagonistOutfitColor, book.protagonistName]);

  // Touch D-Pad helper bindings
  const bindHoldKey = (dir: 'up' | 'down' | 'left' | 'right') => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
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
  });

  // ============================================================================
  // Reusable Modals: Death Gallery & Act Select Drawer
  // ============================================================================

  const renderDeathGalleryModal = () => {
    if (!showDeathGallery) return null;
    const pct = allDeaths.length > 0 ? Math.round((discoveredDeathIds.length / allDeaths.length) * 100) : 0;

    return (
      <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-3 backdrop-blur-xs">
        <div className="flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border-2 border-rose-400/50 bg-[#150e26] shadow-2xl">
          <div className="flex items-center justify-between border-b border-rose-500/25 bg-[#1e1336] px-4 py-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/20 text-lg">
                💀
              </span>
              <div>
                <h3 className="text-sm font-bold text-rose-100 sm:text-base">
                  《{book.title}》死亡图鉴
                </h3>
                <p className="text-[11px] text-rose-200/75">
                  已收录 {discoveredDeathIds.length} / {allDeaths.length} 种离谱死法（{pct}%）
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowDeathGallery(false)}
              className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-slate-200 hover:bg-white/15"
              aria-label="关闭死亡图鉴"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="px-4 pt-3">
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-rose-500 via-fuchsia-500 to-amber-400 transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          <div className="grid flex-1 grid-cols-1 gap-2.5 overflow-y-auto p-4 sm:grid-cols-2">
            {allDeaths.map((entry, idx) => {
              const unlocked = discoveredDeathIds.includes(entry.id);
              return (
                <div
                  key={entry.id}
                  className={`rounded-xl border p-3 transition ${
                    unlocked
                      ? 'border-rose-400/40 bg-rose-950/30'
                      : 'border-slate-700/60 bg-slate-900/50 opacity-75'
                  }`}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="rounded bg-black/40 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                      #{idx + 1} · 第 {entry.actNumber} 幕
                    </span>
                    <span className="text-sm">{unlocked ? GAG_EMOJI[entry.gag] : '🔒'}</span>
                  </div>
                  {unlocked ? (
                    <>
                      <div className="text-sm font-bold text-rose-100">{entry.title}</div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-200/90">{entry.desc}</p>
                      <div className="mt-2 rounded-lg border border-fuchsia-400/30 bg-fuchsia-950/40 px-2.5 py-1.5 text-[11px] text-fuchsia-200">
                        🤖 {entry.comment}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="text-sm font-bold text-slate-400">??? · 未收录死法</div>
                      <p className="mt-1 text-xs text-slate-400/80">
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
    return (
      <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-3 backdrop-blur-xs">
        <div className="flex max-h-[86dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border-2 border-amber-400/50 bg-[#150f26] shadow-2xl">
          <div className="flex items-center justify-between border-b border-amber-500/25 bg-[#1e1538] px-4 py-3">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-amber-300" />
              <h3 className="text-sm font-bold text-amber-100 sm:text-base">选幕跳转 · 章节目录</h3>
            </div>
            <button
              type="button"
              onClick={() => setShowActDrawer(false)}
              className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-slate-200 hover:bg-white/15"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 space-y-2 overflow-y-auto p-3.5">
            {book.acts.map((act, idx) => {
              const unlocked = idx <= maxUnlockedAct;
              return (
                <button
                  key={act.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => {
                    soundEngine.playClick();
                    startAct(idx);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                    unlocked
                      ? 'border-amber-400/35 bg-amber-950/25 hover:border-amber-300 hover:bg-amber-900/40'
                      : 'cursor-not-allowed border-slate-700/50 bg-slate-900/50 opacity-55'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-bold text-amber-300">
                        第 {idx + 1} 幕
                      </span>
                      <span className="truncate text-xs font-bold text-amber-50 sm:text-sm">
                        {act.chapter} · {act.title}
                      </span>
                    </div>
                  </div>
                  {unlocked ? (
                    <ChevronRight className="h-4 w-4 shrink-0 text-amber-300" />
                  ) : (
                    <Lock className="h-4 w-4 shrink-0 text-slate-500" />
                  )}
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
      <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#0c0818] text-amber-50 select-none">
        {/* Top Bar */}
        <header className="safe-pl safe-pr flex h-11 shrink-0 items-center justify-between border-b border-amber-400/25 bg-[#150e28] px-3 sm:px-5 [@media(max-height:460px)]:h-9">
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 text-lg [@media(max-height:460px)]:text-base">{book.emoji}</span>
            <span className="truncate text-xs font-bold text-amber-200 sm:text-sm">{book.landmarkName}</span>
            {bookCleared && (
              <span className="shrink-0 rounded-full border border-emerald-400/40 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                ✓ 已通关
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium text-amber-100 hover:bg-white/15 [@media(max-height:460px)]:py-0.5"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{muted ? '静音' : '配乐'}</span>
            </button>
            {onOpenMap && (
              <button
                type="button"
                onClick={onOpenMap}
                className="flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-xs font-medium text-sky-100 hover:bg-sky-500/25 [@media(max-height:460px)]:py-0.5"
              >
                <MapIcon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">地图</span>
              </button>
            )}
            <button
              type="button"
              onClick={onExit}
              className="rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-100 hover:bg-amber-500/25 [@media(max-height:460px)]:py-0.5"
            >
              返回地标
            </button>
          </div>
        </header>

        {/* Main Lobby Body (my-auto avoids top-clipping overflow on short landscape viewports!) */}
        <main className="safe-pb relative flex flex-1 min-h-0 flex-col overflow-y-auto p-3 sm:p-5 [@media(max-height:460px)]:p-2">
          <div className="mx-auto my-auto w-full max-w-4xl rounded-2xl border-2 border-amber-400/40 bg-gradient-to-br from-[#191030] via-[#140d26] to-[#1d112a] p-4 shadow-2xl sm:p-6 [@media(max-height:460px)]:p-3">
            <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-[200px_1fr] md:gap-6 [@media(max-height:460px)]:gap-3 [@media(max-height:460px)]:md:grid-cols-[156px_1fr]">
              {/* Live Protagonist Pixel Furry Card */}
              <div className="flex flex-row items-center gap-3 rounded-xl border border-amber-300/30 bg-[#100a20] p-3 md:flex-col md:text-center [@media(max-height:460px)]:gap-2 [@media(max-height:460px)]:p-2">
                <canvas
                  ref={previewCanvasRef}
                  data-webgl2-ignore="true"
                  width={240}
                  height={240}
                  className="h-24 w-24 shrink-0 rounded-xl border-2 border-amber-400/50 bg-[#18102b] md:h-36 md:w-36 [@media(max-height:460px)]:h-24 [@media(max-height:460px)]:w-24"
                  style={{ imageRendering: 'pixelated' }}
                />
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1 rounded-full border border-sky-400/40 bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-200">
                    领衔主演
                  </div>
                  <div className="mt-1 text-base font-extrabold text-amber-100 [@media(max-height:460px)]:text-sm">
                    {book.protagonistName}
                  </div>
                  <div className="text-xs text-amber-200/75 [@media(max-height:460px)]:text-[11px]">{book.protagonistSpeciesLabel}</div>
                </div>
              </div>

              {/* Book Info & Play Controls */}
              <div className="flex flex-col gap-3 [@media(max-height:460px)]:gap-2">
                <div>
                  <div className="mb-1.5 flex flex-wrap items-center gap-1.5 sm:gap-2 [@media(max-height:460px)]:mb-1">
                    <span
                      className="rounded-md px-2 py-0.5 text-[11px] font-extrabold text-slate-950 [@media(max-height:460px)]:text-[10px]"
                      style={{ backgroundColor: book.accentHex || '#fbbf24' }}
                    >
                      {book.emoji} 剧情演绎副本 · 全 {book.acts.length} 幕
                    </span>
                    <span className="rounded-md border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-bold text-amber-200 [@media(max-height:460px)]:text-[10px]">
                      首通奖励 🍯 +{book.clearRewardCoins}
                    </span>
                    <span className="rounded-md border border-purple-400/30 bg-purple-500/10 px-2 py-0.5 text-[11px] font-bold text-purple-200 [@media(max-height:460px)]:text-[10px]">
                      {book.trophyEmoji} {book.trophyTitle}
                    </span>
                  </div>
                  <h1 className="text-xl font-black tracking-wide text-amber-50 sm:text-2xl [@media(max-height:460px)]:text-lg">
                    《{book.title}》
                  </h1>
                  <p className="mt-0.5 text-xs font-medium text-amber-200/80 sm:text-sm [@media(max-height:460px)]:text-xs">
                    {book.subtitle}
                  </p>
                </div>

                <p className="rounded-xl border border-white/10 bg-black/25 p-3 text-xs leading-relaxed text-slate-200 sm:text-sm [@media(max-height:460px)]:line-clamp-3 [@media(max-height:460px)]:p-2 [@media(max-height:460px)]:text-xs">
                  {book.brief}
                </p>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-2 pt-1 [@media(max-height:460px)]:pt-0">
                  <button
                    type="button"
                    onClick={() => {
                      setClimaxSolvedThisRun(false);
                      climaxSolvedRef.current = false;
                      startAct(0);
                    }}
                    className="flex min-h-[38px] items-center gap-1.5 rounded-xl border-2 border-amber-300 bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2 text-xs font-black text-slate-950 shadow-lg transition hover:brightness-110 active:scale-95 sm:text-sm [@media(max-height:460px)]:min-h-0 [@media(max-height:460px)]:px-3 [@media(max-height:460px)]:py-1.5"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    从第 1 幕开演
                  </button>

                  {checkpointAct > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playDoorOpen();
                        startAct(checkpointAct);
                      }}
                      className="flex min-h-[38px] items-center gap-1.5 rounded-xl border-2 border-emerald-400/70 bg-emerald-500/20 px-4 py-2 text-xs font-extrabold text-emerald-100 transition hover:bg-emerald-500/30 active:scale-95 sm:text-sm [@media(max-height:460px)]:min-h-0 [@media(max-height:460px)]:px-3 [@media(max-height:460px)]:py-1.5"
                    >
                      🔖 从第 {checkpointAct + 1} 幕继续
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setShowActDrawer(true);
                    }}
                    className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/10 px-3.5 py-2 text-xs font-bold text-amber-100 hover:bg-amber-500/20 sm:text-sm [@media(max-height:460px)]:min-h-0 [@media(max-height:460px)]:px-3 [@media(max-height:460px)]:py-1.5"
                  >
                    <BookOpen className="h-4 w-4" />
                    选幕目录
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setShowDeathGallery(true);
                    }}
                    className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-400/45 bg-rose-500/15 px-3.5 py-2 text-xs font-bold text-rose-100 hover:bg-rose-500/25 sm:text-sm [@media(max-height:460px)]:min-h-0 [@media(max-height:460px)]:px-3 [@media(max-height:460px)]:py-1.5"
                  >
                    <Skull className="h-4 w-4 text-rose-300" />
                    死亡图鉴 ({discoveredDeathIds.length}/{allDeaths.length})
                  </button>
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
    return (
      <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#0c0818] text-amber-50 select-none">
        <KoiParticleOverlay ref={koiRef} zIndexClass="z-30" />

        <header className="safe-pl safe-pr flex h-11 shrink-0 items-center justify-between border-b border-amber-400/30 bg-[#160f2b] px-3 sm:px-5 [@media(max-height:460px)]:h-9">
          <div className="flex min-w-0 items-center gap-2">
            <Trophy className="h-4 w-4 shrink-0 text-amber-300" />
            <span className="truncate text-xs font-bold text-amber-100 sm:text-sm">
              《{book.title}》· 真结局达成
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs text-amber-100 hover:bg-white/15 [@media(max-height:460px)]:py-0.5"
            >
              {muted ? '🔇' : '🎵'}
            </button>
            <button
              type="button"
              onClick={onExit}
              className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-100 hover:bg-amber-500/25 [@media(max-height:460px)]:py-0.5"
            >
              返回地标
            </button>
          </div>
        </header>

        <main className="safe-pb relative z-10 flex flex-1 min-h-0 flex-col overflow-y-auto p-3 sm:p-5 [@media(max-height:460px)]:p-2">
          <div className="mx-auto my-auto w-full max-w-2xl rounded-2xl border-2 border-amber-400/60 bg-gradient-to-b from-[#21153b] to-[#130c24] p-4 shadow-2xl sm:p-6 [@media(max-height:460px)]:p-3">
            <div className="text-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/60 bg-amber-500/20 px-3.5 py-1 text-xs font-black text-amber-200">
                <Award className="h-4 w-4" />
                {book.trophyEmoji} 解锁荣誉匾额：{book.trophyTitle}
              </div>
              <h2 className="mt-2.5 text-xl font-black text-amber-50 sm:text-2xl">
                {book.endingTitle}
              </h2>
              <p className="mt-1 text-xs font-semibold text-amber-200/85 sm:text-sm">
                {book.endingSubtitle}
              </p>

              {firstClearBonus && book.clearRewardCoins > 0 && (
                <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-3 py-1 text-xs font-extrabold text-emerald-200">
                  🎉 首通大礼：已发放 🍯 +{book.clearRewardCoins} 蜜罐币！
                </div>
              )}
            </div>

            <div className="mt-4 space-y-2.5 rounded-xl border border-white/10 bg-black/30 p-3.5 text-xs leading-relaxed text-slate-100 sm:text-sm">
              {book.endingParagraphs.map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>

            <div className="mt-3 rounded-xl border border-fuchsia-400/40 bg-fuchsia-950/40 px-3.5 py-2.5 text-xs text-fuchsia-100">
              <span className="font-extrabold text-fuchsia-300">🤖 副本系统终幕吐槽：</span>
              {book.endingSystemRoast}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setShowDeathGallery(true);
                }}
                className="flex items-center gap-1.5 rounded-xl border border-rose-400/50 bg-rose-500/20 px-4 py-2 text-xs font-bold text-rose-100 hover:bg-rose-500/30 sm:text-sm"
              >
                <Skull className="h-4 w-4" />
                查看死亡图鉴 ({discoveredDeathIds.length}/{allDeaths.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setPhase('lobby');
                }}
                className="flex items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-100 hover:bg-amber-500/25 sm:text-sm"
              >
                <RotateCcw className="h-4 w-4" />
                返回剧场目录
              </button>
              <button
                type="button"
                onClick={onExit}
                className="rounded-xl border-2 border-amber-300 bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-2 text-xs font-black text-slate-950 hover:brightness-110 sm:text-sm"
              >
                返回小镇地标
              </button>
            </div>
          </div>
        </main>

        {renderDeathGalleryModal()}
      </div>
    );
  }

  // ============================================================================
  // Phase 2 & 3: Interactive Stage Drama ('playing' & 'death_gag')
  // ============================================================================

  const cleanWalkLabel = currentAct?.walkObjective
    ? currentAct.walkObjective.label.startsWith(currentAct.walkObjective.emoji)
      ? currentAct.walkObjective.label
      : `${currentAct.walkObjective.emoji} ${currentAct.walkObjective.label}`
    : '';

  const statusText =
    phase === 'death_gag'
      ? '💀 触发离谱结局'
      : actStep === 'walk' && currentAct?.walkObjective
      ? cleanWalkLabel
      : actStep === 'choice'
      ? '⚡ 关键抉择时刻'
      : '🎬 剧情演出中';

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#0a0714] text-amber-50 select-none">
      {/* Top Slim HUD Bar (Desktop >900px & >540px tall; hidden on mobile/compact fullscreen) */}
      <header className="safe-pl safe-pr flex h-10 shrink-0 items-center justify-between gap-2 border-b border-amber-400/25 bg-[#150e28]/95 px-2.5 sm:h-11 sm:px-4 max-md:hidden [@media(max-height:540px)]:hidden">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <span className="shrink-0 rounded-md border border-amber-400/40 bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-extrabold text-amber-200 sm:px-2 [@media(max-height:460px)]:text-[10px]">
            第 {actIndex + 1}/{book.acts.length} 幕
          </span>
          <span className="truncate text-xs font-bold text-amber-50 sm:text-sm [@media(max-height:460px)]:text-xs">
            {currentAct?.title}
          </span>
          <span className="hidden truncate rounded-full border border-sky-400/35 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-200 md:inline-block [@media(max-height:460px)]:text-[10px]">
            {statusText}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          {phase === 'playing' && currentAct?.id === climaxSpec.actId && (
            <button
              type="button"
              onClick={() => {
                horrorAudio.playLeverPull();
                setActiveMinigame(climaxSpec.gameId);
              }}
              className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-extrabold transition sm:text-xs [@media(max-height:460px)]:px-1.5 [@media(max-height:460px)]:py-0.5 [@media(max-height:460px)]:text-[10px] ${
                climaxSolvedThisRun
                  ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
                  : 'border-fuchsia-300/75 bg-fuchsia-500/25 text-fuchsia-100 hover:bg-fuchsia-500/35'
              }`}
              title={`触发高潮实感机关：${climaxSpec.propLabel}`}
            >
              <span>{climaxSpec.propEmoji}</span>
              <span className="hidden md:inline">
                {climaxSolvedThisRun ? `${climaxSpec.shortBtnLabel} ✓` : `${climaxSpec.shortBtnLabel} +25🍯`}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              horrorAudio.playButtonPress();
              setShowHints((v) => !v);
            }}
            className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition sm:text-xs [@media(max-height:460px)]:px-1.5 [@media(max-height:460px)]:py-0.5 [@media(max-height:460px)]:text-[10px] ${
              showHints
                ? 'border-amber-300 bg-amber-400/25 text-amber-100'
                : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/15'
            }`}
            title={showHints ? '隐藏场景互动提示框' : '显示场景互动提示框'}
          >
            <span>🔍</span>
            <span className="hidden sm:inline">提示框</span>
          </button>

          <button
            type="button"
            onClick={() => {
              horrorAudio.playButtonPress();
              setShowDeathGallery(true);
            }}
            className="flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/15 px-2 py-1 text-[11px] font-bold text-rose-100 hover:bg-rose-500/25 sm:text-xs [@media(max-height:460px)]:px-1.5 [@media(max-height:460px)]:py-0.5 [@media(max-height:460px)]:text-[10px]"
            title="死亡图鉴"
          >
            <span>💀</span>
            <span className="hidden sm:inline">图鉴</span>
            <span className="text-rose-200">
              {discoveredDeathIds.length}/{allDeaths.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-xs text-amber-100 hover:bg-white/15 [@media(max-height:460px)]:px-1.5 [@media(max-height:460px)]:py-0.5"
            title={muted ? '开启音乐' : '静音'}
          >
            {muted ? '🔇' : '🎵'}
          </button>

          {onOpenMap && (
            <button
              type="button"
              onClick={onOpenMap}
              className="flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2 py-1 text-[11px] font-bold text-sky-100 hover:bg-sky-500/25 sm:text-xs [@media(max-height:460px)]:px-1.5 [@media(max-height:460px)]:py-0.5 [@media(max-height:460px)]:text-[10px]"
              title="小镇地图"
            >
              <span>🗺️</span>
              <span className="hidden sm:inline">地图</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setPhase('lobby');
            }}
            className="rounded-lg border border-amber-400/35 bg-amber-500/15 px-2 py-1 text-[11px] font-bold text-amber-100 hover:bg-amber-500/25 sm:px-2.5 sm:text-xs [@media(max-height:460px)]:px-2 [@media(max-height:460px)]:py-0.5 [@media(max-height:460px)]:text-[10px]"
          >
            目录
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onExit();
            }}
            title="退出副本并返回当前地标场景"
            className="inline-flex items-center gap-1 rounded-lg border border-rose-400/55 bg-rose-950/75 px-2 py-1 text-[11px] font-black text-rose-100 hover:bg-rose-900/85 sm:px-2.5 sm:text-xs [@media(max-height:460px)]:px-2 [@media(max-height:460px)]:py-0.5 [@media(max-height:460px)]:text-[10px]"
          >
            <X className="h-3.5 w-3.5" />
            <span>返回</span>
          </button>
        </div>
      </header>

      {/* Slim Dedicated System Roast / Walk Hint Strip ABOVE the 16:9 Stage (Desktop; hidden on mobile/compact fullscreen) */}
      {phase === 'playing' && (currentBeat?.systemNote || (actStep === 'walk' && currentAct?.walkObjective)) && (
        <div className="shrink-0 border-b border-fuchsia-500/25 bg-gradient-to-r from-[#170c2b] via-[#1f1038] to-[#170c2b] px-3 py-1 sm:py-1.5 max-md:hidden [@media(max-height:540px)]:hidden">
          {currentBeat?.systemNote ? (
            <div className="mx-auto flex max-w-4xl items-center justify-center gap-1.5 text-center text-[11px] font-bold text-fuchsia-100 sm:text-xs [@media(max-height:460px)]:text-[10px]">
              <span className="shrink-0 text-sm [@media(max-height:460px)]:text-xs">🤖</span>
              <span className="line-clamp-2 leading-snug sm:line-clamp-1">{currentBeat.systemNote}</span>
            </div>
          ) : (
            <div className="mx-auto flex max-w-4xl items-center justify-center gap-1.5 text-center text-[11px] font-bold text-amber-100 sm:text-xs [@media(max-height:460px)]:text-[10px]">
              <Compass className="h-3.5 w-3.5 shrink-0 text-amber-300 [@media(max-height:460px)]:h-3 [@media(max-height:460px)]:w-3" />
              <span className="line-clamp-1 leading-snug">{currentAct?.walkObjective?.hint}</span>
            </div>
          )}
        </div>
      )}

      {/* Center 16:9 Stage Viewport — Fullscreen on Mobile/Compact, Crisp Framed 16:9 on Desktop */}
      <main className="relative flex flex-1 min-h-0 items-center justify-center overflow-hidden px-1.5 py-1 sm:px-3 sm:py-1.5 max-md:p-0 [@media(max-height:540px)]:p-0">
        <div
          className="relative flex h-full w-full items-center justify-center"
          style={{ containerType: 'size' }}
        >
          <div
            className="relative aspect-video h-[min(100cqh,calc(100cqw*9/16))] w-[min(100cqw,calc(100cqh*16/9))] overflow-hidden rounded-xl border-2 border-amber-400/45 bg-[#0e091b] shadow-2xl max-md:h-[min(100dvh,calc(100vw*9/16))] max-md:w-[min(100vw,calc(100dvh*16/9))] max-md:max-h-dvh max-md:rounded-none max-md:border-0 [@media(max-height:540px)]:h-[min(100dvh,calc(100vw*9/16))] [@media(max-height:540px)]:w-[min(100vw,calc(100dvh*16/9))] [@media(max-height:540px)]:max-h-dvh [@media(max-height:540px)]:rounded-none [@media(max-height:540px)]:border-0"
            style={{ containerType: 'size' }}
          >
            {/* Native 1280×720 2× Pixel Canvas */}
            <canvas
              ref={stageCanvasRef}
              data-webgl2-scene="theater_stage"
              width={1280}
              height={720}
              onPointerDown={handleStagePointerDown}
              className={`block h-full w-full ${
                actStep === 'walk' ? 'cursor-crosshair' : 'cursor-pointer'
              }`}
              style={{ imageRendering: 'pixelated' }}
            />

            {/* Koi-Fish-Density Micro-Particle Overlay */}
            <KoiParticleOverlay ref={koiRef} zIndexClass="z-20" />

            {/* Floating Pixel Speech Bubble — 100% Full Text Visible, Never Clipped! */}
            {phase === 'playing' && currentBeat && dialogueMode === 'bubble' && (() => {
              if (speakerAnchor) {
                const leftPct = clamp((speakerAnchor.x / STAGE_W) * 100, 24, 76);
                const bottomPct = clamp(
                  ((STAGE_H - (speakerAnchor.y - 72)) / STAGE_H) * 100,
                  18,
                  44
                );
                const bubbleStyle: React.CSSProperties = {
                  left: `${leftPct}%`,
                  bottom: `${bottomPct}%`,
                  transform: `translateX(-${leftPct}%)`,
                  maxWidth: 'min(340px, 66cqw)',
                  minWidth: 'min(164px, 38cqw)',
                };

                return (
                  <div
                    key={`bubble-${actIndex}-${actStep}-${beatIndex}`}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      advanceBeat();
                    }}
                    style={bubbleStyle}
                    className="absolute z-25 cursor-pointer transition-[left,bottom] duration-150 ease-out"
                    role="button"
                    aria-label="点击继续对话"
                  >
                    <div
                      className="relative max-h-[64cqh] overflow-y-auto rounded-xl border-2 border-[#22132e] bg-[#fffdf4]/96 px-3 py-2 text-[#22132e] shadow-[2px_2px_0_rgba(18,11,30,0.88)] ring-1 ring-amber-300/75 ring-inset transition hover:bg-white"
                      style={{
                        fontSize: 'clamp(10px, 1.85cqw, 12.5px)',
                        lineHeight: 1.4,
                        maxHeight: `min(64cqh, ${Math.max(46, 94 - bottomPct)}cqh)`,
                      }}
                    >
                      {/* Compact Speaker Nameplate Header */}
                      <div className="mb-0.5 flex items-center justify-between gap-1.5">
                        <span className="inline-flex max-w-full items-center gap-0.5 rounded bg-[#22132e] px-1.5 py-0.5 text-[0.86em] leading-none font-black text-amber-200">
                          <span className="shrink-0">{currentBeat.speakerEmoji}</span>
                          <span className="truncate">{currentBeat.speakerName}</span>
                        </span>
                        {isTypewriterDone && (
                          <span className="shrink-0 animate-bounce text-[0.8em] font-black text-amber-600">
                            ▼
                          </span>
                        )}
                      </div>

                      {/* Full Readable Typewriter Speech Copy (Zero Truncation!) */}
                      <div className="font-bold break-words whitespace-pre-wrap text-[#23142e]">
                        {fullBeatText.slice(0, typedChars)}
                        {!isTypewriterDone && (
                          <span className="ml-0.5 inline-block h-2.5 w-1 animate-pulse bg-amber-600 align-middle" />
                        )}
                      </div>

                      {currentBeat.systemNote && (
                        <div className="mt-1 hidden rounded border border-fuchsia-400/35 bg-fuchsia-950/12 px-1.5 py-0.5 text-[0.84em] leading-snug font-bold text-fuchsia-900 max-md:block [@media(max-height:540px)]:block">
                          🤖 {currentBeat.systemNote}
                        </div>
                      )}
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
                  onClick={(e) => {
                    e.stopPropagation();
                    advanceBeat();
                  }}
                  style={{
                    left: '50%',
                    top: '6%',
                    transform: 'translateX(-50%)',
                    width: 'min(420px, 84cqw)',
                  }}
                  className="absolute z-25 cursor-pointer"
                  role="button"
                  aria-label="点击继续旁白"
                >
                  <div
                    className="max-h-[64cqh] overflow-y-auto rounded-xl border-2 border-amber-300/80 bg-[#140c26]/94 px-3 py-2 text-amber-50 shadow-[0_4px_16px_rgba(0,0,0,0.65)] transition hover:border-amber-200"
                    style={{ fontSize: 'clamp(10px, 1.85cqw, 12.5px)', lineHeight: 1.4 }}
                  >
                    <div className="mb-0.5 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 rounded border border-amber-400/45 bg-amber-500/20 px-1.5 py-0.5 text-[0.86em] leading-none font-black text-amber-200">
                        <span>{currentBeat.speakerEmoji}</span>
                        <span>{currentBeat.speakerName}</span>
                      </span>
                      {isTypewriterDone && (
                        <span className="animate-bounce text-[0.8em] font-black text-amber-300">
                          ▼
                        </span>
                      )}
                    </div>
                    <div className="font-semibold break-words whitespace-pre-wrap text-amber-50">
                      {fullBeatText.slice(0, typedChars)}
                      {!isTypewriterDone && (
                        <span className="ml-0.5 inline-block h-2.5 w-1 animate-pulse bg-amber-300 align-middle" />
                      )}
                    </div>
                    {currentBeat.systemNote && (
                      <div className="mt-1 hidden rounded border border-fuchsia-400/35 bg-fuchsia-950/55 px-1.5 py-0.5 text-[0.85em] leading-snug font-bold text-fuchsia-200 max-md:block [@media(max-height:540px)]:block">
                        🤖 {currentBeat.systemNote}
                      </div>
                    )}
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
                className="absolute right-3 bottom-2.5 left-3 z-25 hidden max-h-[64cqh] cursor-pointer overflow-y-auto rounded-xl border-2 border-amber-300/75 bg-[#140c26]/94 px-3.5 py-2 shadow-2xl max-md:block [@media(max-height:540px)]:block"
              >
                <div className="flex items-center justify-between gap-2 text-xs font-black text-amber-200">
                  <span className="inline-flex items-center gap-1">
                    <span>{currentBeat.speakerEmoji}</span>
                    <span>{currentBeat.speakerName}</span>
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {beatIndex + 1}/{activeBeats.length} · 点击继续 ▼
                  </span>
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
              </div>
            )}

            {/* Death Gag In-Progress Pill (stays over the pixel gag animation) */}
            {phase === 'death_gag' && activeDeath && !deathCardReady && (
              <div className="pointer-events-none absolute top-3 left-1/2 z-30 -translate-x-1/2">
                <div className="rounded-full border-2 border-rose-400 bg-rose-950/90 px-4 py-1 text-xs font-black whitespace-nowrap text-rose-100 shadow-lg sm:text-sm">
                  {GAG_EMOJI[activeDeath.gag]} 剧本翻车中...
                </div>
              </div>
            )}

            {/* +25 🍯 Climax Minigame Reward Toast */}
            {minigameRewardToast && (
              <div className="pointer-events-none absolute top-3 left-1/2 z-30 max-w-[92%] -translate-x-1/2">
                <div className="rounded-xl border-2 border-amber-300/85 bg-[#150d28]/95 px-3.5 py-1.5 text-center text-[11px] font-extrabold text-amber-100 shadow-xl sm:text-xs">
                  {minigameRewardToast}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Playable Walk Touch D-Pad & Trigger Button (anchored to full <main> so portrait phones keep stage unobstructed!) */}
        {phase === 'playing' && actStep === 'walk' && currentAct?.walkObjective && (
          <>
            {/* Compact Mobile/Touch D-Pad (Bottom-Left) */}
            <div className="pointer-events-none safe-pb absolute bottom-2 left-2 z-30 grid grid-cols-3 gap-1 sm:bottom-3 sm:left-3 [@media(max-height:460px)]:bottom-1.5 [@media(max-height:460px)]:left-2">
              <div />
              <button
                type="button"
                {...bindHoldKey('up')}
                className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-lg border border-amber-300/45 bg-[#140d24]/85 text-sm font-bold text-amber-100 shadow-md active:bg-amber-400/35 sm:h-9 sm:w-9 sm:text-xs [@media(max-height:460px)]:h-7 [@media(max-height:460px)]:w-7"
                aria-label="向上移动"
              >
                ▲
              </button>
              <div />
              <button
                type="button"
                {...bindHoldKey('left')}
                className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-lg border border-amber-300/45 bg-[#140d24]/85 text-sm font-bold text-amber-100 shadow-md active:bg-amber-400/35 sm:h-9 sm:w-9 sm:text-xs [@media(max-height:460px)]:h-7 [@media(max-height:460px)]:w-7"
                aria-label="向左移动"
              >
                ◀
              </button>
              <button
                type="button"
                {...bindHoldKey('down')}
                className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-lg border border-amber-300/45 bg-[#140d24]/85 text-sm font-bold text-amber-100 shadow-md active:bg-amber-400/35 sm:h-9 sm:w-9 sm:text-xs [@media(max-height:460px)]:h-7 [@media(max-height:460px)]:w-7"
                aria-label="向下移动"
              >
                ▼
              </button>
              <button
                type="button"
                {...bindHoldKey('right')}
                className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-lg border border-amber-300/45 bg-[#140d24]/85 text-sm font-bold text-amber-100 shadow-md active:bg-amber-400/35 sm:h-9 sm:w-9 sm:text-xs [@media(max-height:460px)]:h-7 [@media(max-height:460px)]:w-7"
                aria-label="向右移动"
              >
                ▶
              </button>
            </div>

            {/* Trigger Objective Button (Bottom-Right) */}
            <div className="safe-pb absolute right-2 bottom-2 z-30 sm:right-3 sm:bottom-3 [@media(max-height:460px)]:right-2 [@media(max-height:460px)]:bottom-1.5">
              <button
                type="button"
                onClick={handleWalkInteract}
                className={`flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 px-3.5 py-2 text-xs font-black shadow-lg transition active:scale-95 sm:min-h-0 sm:text-sm [@media(max-height:460px)]:px-2.5 [@media(max-height:460px)]:py-1.5 [@media(max-height:460px)]:text-xs ${
                  walkNear
                    ? 'border-emerald-300 bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950'
                    : 'border-amber-300/80 bg-[#1a1030]/92 text-amber-100 hover:bg-amber-500/25'
                }`}
              >
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>{walkNear ? '触发剧情 [E]' : '前往并触发 [E]'}</span>
              </button>
            </div>
          </>
        )}

        {/* Dramatic Choice Overlay (uses full <main> viewport so 390x844 portrait & 844x390 landscape both display all options comfortably!) */}
        {phase === 'playing' && actStep === 'choice' && currentAct && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 p-2.5 sm:p-4 [@media(max-height:460px)]:p-1.5">
            <div className="max-h-full w-full max-w-xl overflow-y-auto rounded-2xl border-2 border-amber-300/75 bg-[#140c28]/96 p-3 shadow-2xl sm:p-4 [@media(max-height:460px)]:p-2.5">
              <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-amber-400/25 pb-2 [@media(max-height:460px)]:mb-1.5 [@media(max-height:460px)]:pb-1.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 rounded-md bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950 sm:text-xs">
                    抉择时刻
                  </span>
                  <h3 className="text-xs font-extrabold text-amber-100 sm:text-sm [@media(max-height:460px)]:text-xs">
                    {currentAct.choicePrompt}
                  </h3>
                </div>
                {currentAct.id === climaxSpec.actId && (
                  <button
                    type="button"
                    onClick={() => {
                      horrorAudio.playLeverPull();
                      setActiveMinigame(climaxSpec.gameId);
                    }}
                    className="shrink-0 rounded-lg border border-fuchsia-300/60 bg-fuchsia-500/20 px-2 py-1 text-[10px] font-bold text-fuchsia-100 hover:bg-fuchsia-500/35 sm:text-xs"
                  >
                    {climaxSpec.propEmoji} {climaxSolvedThisRun ? '重玩机关' : `${climaxSpec.shortBtnLabel} +25🍯`}
                  </button>
                )}
              </div>

              <div className="space-y-2 [@media(max-height:460px)]:space-y-1.5">
                {currentAct.options.map((opt, idx) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectOption(opt)}
                    className="group flex min-h-[42px] w-full items-start gap-2.5 rounded-xl border border-amber-300/35 bg-[#20143c]/90 px-3 py-2 text-left transition hover:border-amber-300 hover:bg-amber-500/20 active:scale-[0.99] sm:min-h-0 sm:px-3.5 sm:py-2.5 [@media(max-height:460px)]:px-2.5 [@media(max-height:460px)]:py-1.5"
                  >
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-amber-300/60 bg-amber-400/20 text-[11px] font-black text-amber-200 group-hover:bg-amber-300 group-hover:text-slate-950">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-amber-50 sm:text-sm [@media(max-height:460px)]:text-xs">{opt.text}</div>
                      {opt.sublabel && (
                        <div className="mt-0.5 text-[11px] text-amber-200/75 [@media(max-height:460px)]:text-[10px]">{opt.sublabel}</div>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Death Card Overlay (Reveals smoothly after 1.15s pixel gag, with [R] instant rewind!) */}
        {phase === 'death_gag' && activeDeath && deathCardReady && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 p-2.5 sm:p-4 [@media(max-height:460px)]:p-1.5">
            <div className="max-h-full w-full max-w-lg overflow-y-auto rounded-2xl border-2 border-rose-400/80 bg-[#180c24]/96 p-3.5 shadow-2xl sm:p-5 [@media(max-height:460px)]:p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xl [@media(max-height:460px)]:text-base">{GAG_EMOJI[activeDeath.gag]}</span>
                  <h3 className="text-base font-black text-rose-200 sm:text-lg [@media(max-height:460px)]:text-sm">
                    💀 {activeDeath.title}
                  </h3>
                </div>
                {activeDeath.isNew && (
                  <span className="rounded-full border border-amber-300/70 bg-amber-400/20 px-2.5 py-0.5 text-[10px] font-black text-amber-200">
                    NEW! 已收录至死亡图鉴
                  </span>
                )}
              </div>

              <p className="mt-2 rounded-xl border border-white/10 bg-black/35 p-2.5 text-xs leading-relaxed text-slate-100 sm:p-3 sm:text-sm [@media(max-height:460px)]:mt-1.5 [@media(max-height:460px)]:p-2 [@media(max-height:460px)]:text-xs">
                {activeDeath.desc}
              </p>

              <div className="mt-2.5 rounded-xl border border-fuchsia-400/45 bg-fuchsia-950/50 px-3 py-2 text-xs text-fuchsia-100 [@media(max-height:460px)]:mt-1.5 [@media(max-height:460px)]:px-2.5 [@media(max-height:460px)]:py-1.5 [@media(max-height:460px)]:text-[11px]">
                <span className="font-extrabold text-fuchsia-300">🤖 副本系统毒舌评语：</span>
                {activeDeath.comment}
              </div>

              <div className="mt-3.5 flex flex-wrap items-center justify-end gap-2 [@media(max-height:460px)]:mt-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setShowDeathGallery(true);
                  }}
                  className="min-h-[38px] rounded-xl border border-rose-400/45 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-100 hover:bg-rose-500/25 sm:min-h-0 [@media(max-height:460px)]:min-h-0 [@media(max-height:460px)]:py-1"
                >
                  💀 查看图鉴 ({discoveredDeathIds.length}/{allDeaths.length})
                </button>
                <button
                  type="button"
                  onClick={handleRewindChoice}
                  className="flex min-h-[38px] items-center gap-1.5 rounded-xl border-2 border-amber-300 bg-gradient-to-r from-amber-400 to-orange-400 px-4 py-1.5 text-xs font-black text-slate-950 shadow-lg hover:brightness-110 active:scale-95 sm:min-h-0 sm:text-sm [@media(max-height:460px)]:min-h-0 [@media(max-height:460px)]:px-3 [@media(max-height:460px)]:py-1"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>⏪ 时光倒流 · 重选本幕</span>
                  <span className="hidden text-[10px] font-extrabold opacity-75 sm:inline">[R]</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* MOBILE / COMPACT FULLSCREEN FLOATING HUD + TOP-RIGHT ≡ 更多 MENU */}
      <div className="hidden max-md:block [@media(max-height:540px)]:block">
        {/* Top-Left Minimal Floating Pill: Compact Return + Current Act Badge */}
        <div className="fixed top-1.5 left-1.5 z-30 flex max-w-[calc(100vw-92px)] items-center gap-1">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onExit();
            }}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-400/65 bg-[#150e28]/90 px-2.5 py-1 text-[11px] font-black text-rose-100 shadow-lg backdrop-blur-xs active:scale-95"
          >
            <span>← 返回</span>
          </button>
          <span className="inline-flex min-w-0 items-center gap-1 truncate rounded-full border border-amber-400/50 bg-[#150e28]/88 px-2.5 py-1 text-[10px] font-black text-amber-100 shadow-lg backdrop-blur-xs">
            <span className="shrink-0 text-amber-300">
              第{actIndex + 1}/{book.acts.length}幕
            </span>
            <span className="truncate text-amber-50/90">· {currentAct?.title}</span>
          </span>
        </div>

        {/* Top-Right Single ≡ 更多 Menu Toggle */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          className="fixed top-1.5 right-1.5 z-35 inline-flex items-center gap-1 rounded-full border border-amber-300/75 bg-[#150e28]/92 px-2.5 py-1 text-[11px] font-black text-amber-100 shadow-lg backdrop-blur-xs active:scale-95"
          aria-expanded={mobileMenuOpen}
          aria-label="更多菜单"
        >
          <span>{mobileMenuOpen ? '✕ 关闭' : '≡ 更多'}</span>
        </button>

        {/* Scrollable Dropdown Menu + Backdrop */}
        {mobileMenuOpen && (
          <>
            <div
              className="fixed inset-0 z-40 bg-black/55 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="fixed top-10 right-2 z-50 max-h-[calc(100dvh-48px)] w-[min(320px,calc(100vw-16px))] overflow-y-auto rounded-xl border-2 border-amber-400/55 bg-[#150e28]/96 p-2.5 text-xs text-amber-50 shadow-2xl">
              {/* Current Act Status & System Note / Walk Hint */}
              <div className="mb-2 rounded-lg border border-amber-400/30 bg-amber-950/35 px-2.5 py-1.5 text-[11px] leading-snug text-amber-100">
                <div className="mb-0.5 flex items-center justify-between gap-2">
                  <span className="font-black text-amber-300">
                    第 {actIndex + 1}/{book.acts.length} 幕 · {currentAct?.title}
                  </span>
                  <span className="shrink-0 rounded bg-sky-950/85 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                    {statusText}
                  </span>
                </div>
                {currentBeat?.systemNote && (
                  <p className="mt-1 text-[10px] text-fuchsia-200">🤖 {currentBeat.systemNote}</p>
                )}
                {!currentBeat?.systemNote && actStep === 'walk' && currentAct?.walkObjective?.hint && (
                  <p className="mt-1 text-[10px] text-amber-100/90">
                    🧭 {currentAct.walkObjective.hint}
                  </p>
                )}
              </div>

              {/* Act Quick-Jump Switcher */}
              <div className="mb-2.5">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[10px] font-black tracking-wide text-amber-300/90">
                    📖 选幕跳转
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setMobileMenuOpen(false);
                      setShowActDrawer(true);
                    }}
                    className="text-[10px] font-bold text-sky-300 underline"
                  >
                    完整章节目录 →
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {book.acts.map((act, idx) => {
                    const unlocked = idx <= maxUnlockedAct;
                    const active = idx === actIndex;
                    return (
                      <button
                        key={act.id}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => {
                          soundEngine.playClick();
                          setMobileMenuOpen(false);
                          startAct(idx);
                        }}
                        className={`rounded-lg border px-1.5 py-1 text-center text-[10px] font-black transition ${
                          active
                            ? 'border-amber-300 bg-amber-500/30 text-amber-100'
                            : unlocked
                              ? 'border-amber-400/35 bg-amber-950/35 text-amber-200'
                              : 'border-slate-800 bg-slate-900/60 text-slate-500'
                        }`}
                      >
                        {unlocked ? `第 ${idx + 1} 幕` : `🔒 ${idx + 1}`}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Climax Minigame & Display Toggles */}
              <div className="mb-2.5">
                <div className="mb-1 text-[10px] font-black tracking-wide text-amber-300/90">
                  ⚙️ 剧场辅助与显示
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {phase === 'playing' && currentAct?.id === climaxSpec.actId && (
                    <button
                      type="button"
                      onClick={() => {
                        horrorAudio.playLeverPull();
                        setMobileMenuOpen(false);
                        setActiveMinigame(climaxSpec.gameId);
                      }}
                      className={`col-span-2 rounded-lg border px-2 py-1.5 text-left text-[11px] font-black ${
                        climaxSolvedThisRun
                          ? 'border-emerald-400/60 bg-emerald-950/65 text-emerald-100'
                          : 'border-fuchsia-300/75 bg-fuchsia-950/70 text-fuchsia-100'
                      }`}
                    >
                      {climaxSpec.propEmoji}{' '}
                      {climaxSolvedThisRun
                        ? `${climaxSpec.shortBtnLabel} ✓（重玩）`
                        : `${climaxSpec.shortBtnLabel} +25🍯`}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      horrorAudio.playButtonPress();
                      setShowHints((v) => !v);
                    }}
                    className={`rounded-lg border px-2 py-1.5 text-left text-[11px] font-bold ${
                      showHints
                        ? 'border-amber-300 bg-amber-400/25 text-amber-100'
                        : 'border-white/15 bg-white/5 text-slate-200'
                    }`}
                  >
                    🔍 提示框：{showHints ? '开' : '关'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setDialogueMode((m) => (m === 'bubble' ? 'footer' : 'bubble'));
                    }}
                    className="rounded-lg border border-white/15 bg-white/5 px-2 py-1.5 text-left text-[11px] font-bold text-amber-100"
                  >
                    {dialogueMode === 'bubble' ? '💬 气泡模式' : '📜 字幕模式'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    className="col-span-2 rounded-lg border border-white/15 bg-white/5 px-2 py-1.5 text-left text-[11px] font-bold text-amber-100"
                  >
                    {muted ? '🔇 背景配乐：已静音（点击开启）' : '🎵 背景配乐：开启中（点击静音）'}
                  </button>
                </div>
              </div>

              {/* Death Gallery, Map, Lobby & Exit */}
              <div className="space-y-1.5 border-t border-amber-400/20 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    horrorAudio.playButtonPress();
                    setMobileMenuOpen(false);
                    setShowDeathGallery(true);
                  }}
                  className="flex w-full items-center justify-between rounded-lg border border-rose-400/45 bg-rose-950/60 px-2.5 py-1.5 text-[11px] font-black text-rose-100"
                >
                  <span>💀 死亡图鉴</span>
                  <span className="text-[10px] text-rose-200">
                    {discoveredDeathIds.length}/{allDeaths.length}
                  </span>
                </button>

                <div className={`grid gap-1.5 pt-0.5 ${onOpenMap ? 'grid-cols-3' : 'grid-cols-2'}`}>
                  {onOpenMap && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onOpenMap();
                      }}
                      className="rounded-lg border border-sky-400/40 bg-sky-950/50 px-2 py-1.5 text-[11px] font-bold text-sky-100"
                    >
                      🗺️ 地图
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setMobileMenuOpen(false);
                      setPhase('lobby');
                    }}
                    className="rounded-lg border border-amber-400/40 bg-amber-950/45 px-2 py-1.5 text-[11px] font-bold text-amber-100"
                  >
                    📑 目录
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setMobileMenuOpen(false);
                      onExit();
                    }}
                    className="rounded-lg border border-rose-400/60 bg-rose-950/80 px-2 py-1.5 text-[11px] font-black text-rose-100"
                  >
                    ← 退出
                  </button>
                </div>
              </div>
            </div>
          </>
        )}

        {/* Bottom-Right Tiny Floating Continue Pill During Dialogue */}
        {phase === 'playing' && currentBeat && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              advanceBeat();
            }}
            className="fixed right-2 bottom-2 z-30 inline-flex items-center gap-1 rounded-full border border-amber-300/85 bg-amber-400/95 px-3 py-1 text-[11px] font-black text-slate-950 shadow-lg active:scale-95"
          >
            <span>{isTypewriterDone ? '继续 ▶' : '显示全文'}</span>
          </button>
        )}
      </div>

      {/* Bottom Dialogue Controls BELOW the 16:9 Stage (Desktop >900px & >540px tall; hidden on mobile/compact fullscreen) */}
      {phase === 'playing' && currentBeat && dialogueMode === 'bubble' && (
        <section
          onClick={advanceBeat}
          className="safe-pb safe-pl safe-pr flex h-9 shrink-0 cursor-pointer items-center justify-between gap-2 border-t border-amber-400/35 bg-[#140d26]/95 px-2.5 shadow-lg transition hover:border-amber-300/60 sm:h-10 sm:px-4 max-md:hidden [@media(max-height:540px)]:hidden"
        >
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <span className="inline-flex min-w-0 items-center gap-1 rounded-md border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[11px] font-extrabold text-amber-200 [@media(max-height:460px)]:text-[10px]">
              <span className="shrink-0">{currentBeat.speakerEmoji}</span>
              <span className="truncate">{currentBeat.speakerName}</span>
            </span>
            <span className="shrink-0 text-[10px] font-bold text-slate-300 sm:text-xs">
              第 {beatIndex + 1}/{activeBeats.length} 句
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playClick();
                setDialogueMode('footer');
              }}
              title="切换为经典底栏对话模式"
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[10px] font-bold text-slate-200 hover:bg-white/15 sm:text-[11px] [@media(max-height:460px)]:py-0.5"
            >
              <span>💬</span>
              <span className="hidden sm:inline">气泡模式</span>
              <span className="sm:hidden">气泡</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                advanceBeat();
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-300/60 bg-amber-400/20 px-2.5 py-1 text-[11px] font-extrabold text-amber-100 hover:bg-amber-400/30 sm:text-xs [@media(max-height:460px)]:px-2 [@media(max-height:460px)]:py-0.5 [@media(max-height:460px)]:text-[10px]"
            >
              <span>{isTypewriterDone ? '继续 ▶' : '显示全文'}</span>
              <span className="hidden text-[10px] text-amber-200/75 sm:inline">[Space]</span>
            </button>
          </div>
        </section>
      )}

      {phase === 'playing' && currentBeat && dialogueMode === 'footer' && (
        <section
          onClick={advanceBeat}
          className="safe-pb shrink-0 cursor-pointer border-t-2 border-amber-300/65 bg-gradient-to-b from-[#170f2e] to-[#100920] px-3 py-2 shadow-2xl transition hover:border-amber-200 sm:px-5 sm:py-2.5 max-md:hidden [@media(max-height:540px)]:hidden"
        >
          <div className="mx-auto max-w-4xl">
            <div className="mb-1 flex items-center justify-between gap-2 [@media(max-height:460px)]:mb-0.5">
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/45 bg-amber-500/15 px-2.5 py-0.5 text-xs font-extrabold text-amber-200 sm:text-sm [@media(max-height:460px)]:px-2 [@media(max-height:460px)]:py-0 [@media(max-height:460px)]:text-[11px]">
                <span>{currentBeat.speakerEmoji}</span>
                <span>{currentBeat.speakerName}</span>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2">
                <span className="text-[10px] font-bold text-slate-400 sm:text-xs">
                  第 {beatIndex + 1}/{activeBeats.length} 句
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    soundEngine.playClick();
                    setDialogueMode('bubble');
                  }}
                  title="切换为角色悬浮气泡模式"
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-bold text-slate-200 hover:bg-white/15 sm:text-[11px] [@media(max-height:460px)]:py-0"
                >
                  <span>📜</span>
                  <span className="hidden sm:inline">底栏模式</span>
                  <span className="sm:hidden">底栏</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    advanceBeat();
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-300/50 bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-100 hover:bg-amber-400/30 sm:text-xs [@media(max-height:460px)]:px-2 [@media(max-height:460px)]:py-0 [@media(max-height:460px)]:text-[10px]"
                >
                  <span>{isTypewriterDone ? '继续 ▶' : '显示全文'}</span>
                  <span className="hidden text-[10px] text-amber-200/75 sm:inline">[Space]</span>
                </button>
              </div>
            </div>

            <div className="max-h-[6rem] min-h-[2.4rem] overflow-y-auto text-xs leading-relaxed text-amber-50 sm:min-h-[2.8rem] sm:text-sm">
              {fullBeatText.slice(0, typedChars)}
              {!isTypewriterDone && (
                <span className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse bg-amber-300 align-middle" />
              )}
            </div>
          </div>
        </section>
      )}

      {renderDeathGalleryModal()}
      {renderActDrawerModal()}

      {activeMinigame && (
        <div className="fixed inset-0 z-[80]">
          <MysteryMinigameModal
            gameId={activeMinigame}
            onComplete={handleMinigameComplete}
            onClose={handleMinigameClose}
          />
        </div>
      )}
    </div>
  );
};
