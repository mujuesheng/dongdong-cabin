import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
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
import { addTownHoneyCoins } from '../lib/townEconomy';
import { soundEngine } from '../lib/sound';
import { StudioAudioPlayer } from '../lib/studioAudioPlayer';
import { STUDIO_WORLD_TRACKS } from '../lib/studioMusicCatalog';
import {
  LIGHTHOUSE_CLUES,
  LIGHTHOUSE_ENDING_META,
  LIGHTHOUSE_FINALE_BEATS,
  LIGHTHOUSE_FIRST_CLEAR_COINS,
  LIGHTHOUSE_FLOORS,
  LIGHTHOUSE_LOBBY_META,
  PRISM_LENS_HOTSPOT,
  buildIncompletePrismBeats,
  getAdjacentFloorId,
  getLighthouseFloor,
  getLighthouseFloorClues,
  isLighthouseMysteryCleared,
  loadLighthouseMysterySave,
  recordLighthouseClueFound,
  recordLighthouseFloorVisited,
  recordLighthouseMysteryClear,
  type LighthouseClueDef,
  type LighthouseFloorDef,
  type LighthouseFloorId,
  type LighthouseMysterySave,
  type LighthouseStageCue,
  type LighthouseStoryBeat,
} from '../lib/lighthouseStoryScript';
import {
  LIGHTHOUSE_FLOOR_Y,
  LIGHTHOUSE_H,
  LIGHTHOUSE_W,
  STAIRS_DOWN_X,
  STAIRS_UP_X,
  renderLighthouseFloor,
  type LighthouseRenderActor,
  type LighthouseRenderClue,
  type LighthouseRenderState,
} from '../lib/lighthouseMysteryRenderer';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';

export { isLighthouseMysteryCleared, loadLighthouseMysterySave };

export interface LighthouseMysteryGameProps {
  character: CharacterConfig;
  onExit: () => void;
  onCleared?: () => void;
}

type GamePhase = 'lobby' | 'playing' | 'ending';
type StageMode = 'cutscene' | 'explore';
type CutsceneOrigin = 'intro' | 'clue' | 'npc' | 'prism_hint' | 'finale';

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
  keyLeft: boolean;
  keyRight: boolean;
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  actors: LiveActorState[];
  stageCue: LighthouseStageCue;
  symphonyProgress: number;
  symphonyAnimating: boolean;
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
    keyLeft: false,
    keyRight: false,
    hoveredHotspotId: null,
    nearbyHotspotId: null,
    actors: buildActorsForFloor(floor),
    stageCue: 'none',
    symphonyProgress: 0,
    symphonyAnimating: false,
  };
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

  // Exploration session state (all 5 clues persist across floors & localStorage)
  const [foundClues, setFoundClues] = useState<string[]>(() =>
    loadLighthouseMysterySave().discoveredClues
  );
  const [seenFloorIntros, setSeenFloorIntros] = useState<LighthouseFloorId[]>([]);
  const [nearbyHotspotId, setNearbyHotspotId] = useState<string | null>(null);

  // Modals & toast
  const [showNotebook, setShowNotebook] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Ending celebration state
  const [endingCoinsEarned, setEndingCoinsEarned] = useState(0);
  const [endingFirstClear, setEndingFirstClear] = useState(false);

  // Audio state
  const [muted, setMuted] = useState(false);
  const bgmPlayerRef = useRef<StudioAudioPlayer | null>(null);

  // Live animation & DOM refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const liveRef = useRef<LiveLighthouseState>(
    createFloorLiveState(getLighthouseFloor('watchroom'), 'left')
  );
  const toastCounterRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const finaleTimerRef = useRef<number | null>(null);

  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;
  const stageModeRef = useRef<StageMode>(stageMode);
  stageModeRef.current = stageMode;
  const foundCluesRef = useRef<string[]>(foundClues);
  foundCluesRef.current = foundClues;
  const modalOpenRef = useRef(false);
  modalOpenRef.current = showNotebook;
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
  const allCluesCollected = foundClues.length >= LIGHTHOUSE_CLUES.length;
  const currentBeat =
    stageMode === 'cutscene' ? (activeBeats[beatIndex] ?? null) : null;
  const playerDisplayName = character.nickname?.trim() || '东东旅人';

  const nearbyClue = useMemo(() => {
    if (!nearbyHotspotId) return null;
    return currentFloorClues.find((c) => c.id === nearbyHotspotId) ?? null;
  }, [currentFloorClues, nearbyHotspotId]);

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
    (cue?: LighthouseStoryBeat['sfxCue']) => {
      if (muted || !cue) return;
      switch (cue) {
        case 'paper':
          soundEngine.playClick();
          break;
        case 'kettle':
          soundEngine.playSleepChime();
          break;
        case 'chime':
          soundEngine.playHeal();
          break;
        case 'gear':
          soundEngine.playLampSwitch(true);
          break;
        case 'foghorn':
          soundEngine.playDoorOpen();
          break;
        case 'symphony':
          soundEngine.playSecretUnlock();
          break;
        default:
          soundEngine.playClick();
          break;
      }
    },
    [muted]
  );

  // ---- Studio BGM Lifecycle ----
  useEffect(() => {
    bgmPlayerRef.current = new StudioAudioPlayer({ volume: 0.28 });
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
      const track = STUDIO_WORLD_TRACKS.sunroom;
      player.play(
        {
          id: 'lighthouse-echo-mystery',
          primaryUrl: track.localPath,
          fallbackUrl: track.remoteUrl,
        },
        0.55
      );
    } else {
      player.stop(0.3);
    }
  }, [muted, phase]);

  const handleExitLighthouse = useCallback(() => {
    clearTimers();
    bgmPlayerRef.current?.stop(0.18);
    soundEngine.playDoorOpen();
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

      if (beat.speakerId === 'player') {
        setBubbleAnchor({ x: s.playerX, y: LIGHTHOUSE_FLOOR_Y - 68 });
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

  // ---- Navigate Freely Between the 4 Vertical Lighthouse Floors ----
  const enterFloor = useCallback(
    (
      nextFloorId: LighthouseFloorId,
      spawnSide: 'left' | 'right' | 'center' = 'left',
      forceIntro = false
    ) => {
      clearTimers();
      const floor = getLighthouseFloor(nextFloorId);
      const fresh = createFloorLiveState(floor, spawnSide);
      liveRef.current = fresh;

      setFloorId(nextFloorId);
      setNearbyHotspotId(null);
      setActiveClueId(null);
      setSave(recordLighthouseFloorVisited(nextFloorId));

      const shouldPlayIntro =
        (forceIntro || !seenIntrosRef.current.includes(nextFloorId)) &&
        floor.introBeats.length > 0;

      if (shouldPlayIntro) {
        const nextSeen = seenIntrosRef.current.includes(nextFloorId)
          ? seenIntrosRef.current
          : [...seenIntrosRef.current, nextFloorId];
        seenIntrosRef.current = nextSeen;
        setSeenFloorIntros(nextSeen);

        setCutsceneOrigin('intro');
        setActiveBeats(floor.introBeats);
        setBeatIndex(0);
        setTypedChars(0);
        setStageMode('cutscene');
        applyBeatChoreography(floor.introBeats[0]);
      } else {
        setActiveBeats([]);
        setStageMode('explore');
        applyBeatChoreography(null);
      }

      pushToast(`🗼 ${floor.code} · ${floor.name} — ${floor.subtitle}`, 'info', 2800);
    },
    [applyBeatChoreography, clearTimers, pushToast]
  );

  const handleClimbStairs = useCallback(
    (dir: 'up' | 'down') => {
      if (stageModeRef.current !== 'explore' || liveRef.current.symphonyAnimating) return;
      const next = getAdjacentFloorId(liveRef.current.floorId, dir);
      if (!next) return;
      if (!muted) soundEngine.playDoorOpen();
      // Coming up from below -> arrive near left (down) stairs; going down -> arrive near right (up) stairs
      enterFloor(next, dir === 'up' ? 'left' : 'right');
    },
    [enterFloor, muted]
  );

  const startExploration = useCallback(
    (resetSessionClues = false) => {
      clearTimers();
      if (resetSessionClues) {
        setFoundClues([]);
        foundCluesRef.current = [];
        setSeenFloorIntros([]);
        seenIntrosRef.current = [];
      } else {
        const currentSave = loadLighthouseMysterySave();
        setSave(currentSave);
        setFoundClues(currentSave.discoveredClues);
        foundCluesRef.current = currentSave.discoveredClues;
      }
      setShowNotebook(false);
      setPhase('playing');
      enterFloor('watchroom', 'left', true);
    },
    [clearTimers, enterFloor]
  );

  // ---- Complete the Starlight Symphony Finale ----
  const finalizeStarlightEnding = useCallback(() => {
    const s = liveRef.current;
    if (s.symphonyAnimating) return;
    s.symphonyAnimating = true;
    s.stageCue = 'starlight_symphony';
    if (!muted) soundEngine.playSecretUnlock();
    koiRef.current?.victoryShower(0.5, 0.42, 40);

    const { save: nextSave, firstClear } = recordLighthouseMysteryClear();
    setSave(nextSave);
    const coins = firstClear ? LIGHTHOUSE_FIRST_CLEAR_COINS : 0;
    if (firstClear) {
      addTownHoneyCoins(LIGHTHOUSE_FIRST_CLEAR_COINS);
    }
    setEndingCoinsEarned(coins);
    setEndingFirstClear(firstClear);
    onCleared?.();

    finaleTimerRef.current = window.setTimeout(() => {
      finaleTimerRef.current = null;
      setPhase('ending');
    }, 1500);
  }, [muted, onCleared]);

  // ---- Clue, NPC & Prism Cutscene Triggers ----
  const startClueCutscene = useCallback(
    (clue: LighthouseClueDef) => {
      if (stageModeRef.current !== 'explore') return;
      const s = liveRef.current;
      s.walkTargetX = null;
      s.pendingClueId = null;
      s.pendingPrism = false;
      s.pendingNpcId = null;
      s.pendingStairs = null;
      s.playerWalking = false;
      s.playerFacing = clue.x >= s.playerX ? 'right' : 'left';
      s.playerHopTimer = 0.26;
      s.playerHopDuration = 0.26;

      koiRef.current?.burst(
        clue.x / LIGHTHOUSE_W,
        Math.max(0.2, clue.y / LIGHTHOUSE_H),
        '#fbbf24',
        { count: 16, speed: 110 }
      );

      setActiveClueId(clue.id);
      setCutsceneOrigin('clue');
      setActiveBeats(clue.beats);
      setBeatIndex(0);
      setTypedChars(0);
      setStageMode('cutscene');
      applyBeatChoreography(clue.beats[0] ?? null);
    },
    [applyBeatChoreography]
  );

  const startPrismInteraction = useCallback(() => {
    if (stageModeRef.current !== 'explore') return;
    const s = liveRef.current;
    s.walkTargetX = null;
    s.pendingClueId = null;
    s.pendingPrism = false;
    s.pendingNpcId = null;
    s.pendingStairs = null;
    s.playerWalking = false;
    s.playerFacing = PRISM_LENS_HOTSPOT.x >= s.playerX ? 'right' : 'left';

    const ready = foundCluesRef.current.length >= LIGHTHOUSE_CLUES.length;
    if (ready) {
      koiRef.current?.burst(0.5, 0.44, '#67e8f9', { count: 28, speed: 140 });
      setCutsceneOrigin('finale');
      setActiveBeats(LIGHTHOUSE_FINALE_BEATS);
      setBeatIndex(0);
      setTypedChars(0);
      setStageMode('cutscene');
      applyBeatChoreography(LIGHTHOUSE_FINALE_BEATS[0]);
    } else {
      const hintBeats = buildIncompletePrismBeats(foundCluesRef.current);
      setCutsceneOrigin('prism_hint');
      setActiveBeats(hintBeats);
      setBeatIndex(0);
      setTypedChars(0);
      setStageMode('cutscene');
      applyBeatChoreography(hintBeats[0]);
    }
  }, [applyBeatChoreography]);

  const startNpcChat = useCallback(
    (actorId: string) => {
      if (stageModeRef.current !== 'explore') return;
      const floor = getLighthouseFloor(liveRef.current.floorId);
      const chatBeats = floor.npcChatBeats?.[actorId];
      if (!chatBeats || chatBeats.length === 0) return;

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
      setTypedChars(0);
      setStageMode('cutscene');
      applyBeatChoreography(chatBeats[0]);
    },
    [applyBeatChoreography]
  );

  // ---- Advance Current Beat ----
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

    if (!muted) soundEngine.playClick();
    if (beatIndex + 1 < activeBeats.length) {
      const nextIdx = beatIndex + 1;
      setBeatIndex(nextIdx);
      setTypedChars(0);
      applyBeatChoreography(activeBeats[nextIdx]);
      return;
    }

    // Current cutscene completed
    applyBeatChoreography(null);

    if (cutsceneOrigin === 'clue' && activeClueId) {
      const clueDef = LIGHTHOUSE_CLUES.find((c) => c.id === activeClueId);
      const isNewlyFound = !foundCluesRef.current.includes(activeClueId);
      if (isNewlyFound) {
        const nextFound = [...foundCluesRef.current, activeClueId];
        foundCluesRef.current = nextFound;
        setFoundClues(nextFound);
        setSave(recordLighthouseClueFound(activeClueId));

        if (nextFound.length >= LIGHTHOUSE_CLUES.length) {
          pushToast(
            '🌟 全部 5 条线索已集齐！快前往四楼「星穹菲涅尔灯台」点亮主棱镜！',
            'starlight',
            4500
          );
          koiRef.current?.burst(0.5, 0.35, '#67e8f9', { count: 26, speed: 130 });
        } else if (clueDef) {
          pushToast(
            `📖 已收录线索 (${nextFound.length}/5)：${clueDef.notebookTitle}`,
            'good',
            3200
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
    beatIndex,
    currentBeat,
    cutsceneOrigin,
    finalizeStarlightEnding,
    fullBeatText.length,
    isTypewriterDone,
    muted,
    pushToast,
  ]);

  // ---- Typewriter Effect ----
  useEffect(() => {
    if (phase !== 'playing' || stageMode !== 'cutscene' || !currentBeat) return;
    if (typedChars >= fullBeatText.length) return;
    const id = window.setTimeout(() => {
      setTypedChars((c) => Math.min(fullBeatText.length, c + 2));
    }, 24);
    return () => window.clearTimeout(id);
  }, [phase, stageMode, currentBeat, typedChars, fullBeatText.length]);

  // ---- Keyboard Controls (WASD / Arrows / Space / Enter / E / Tab / Esc) ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if (e.key === 'Escape') {
        if (showNotebook) {
          setShowNotebook(false);
          return;
        }
        if (phaseRef.current === 'lobby') {
          e.preventDefault();
          handleExitLighthouse();
          return;
        }
      }

      if (phaseRef.current !== 'playing') return;

      if (e.key === 'Tab') {
        e.preventDefault();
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
      const floor = getLighthouseFloor(s.floorId);

      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        s.keyLeft = true;
        s.walkTargetX = null;
        s.pendingClueId = null;
        s.pendingPrism = false;
        s.pendingNpcId = null;
        s.pendingStairs = null;
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        s.keyRight = true;
        s.walkTargetX = null;
        s.pendingClueId = null;
        s.pendingPrism = false;
        s.pendingNpcId = null;
        s.pendingStairs = null;
      } else if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') {
        if (floor.hasStairsUp) {
          e.preventDefault();
          handleClimbStairs('up');
        }
      } else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') {
        if (floor.hasStairsDown) {
          e.preventDefault();
          handleClimbStairs('down');
        }
      } else if (e.key === 'e' || e.key === 'E' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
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
          const nearest = uninspected.reduce((best, cur) =>
            Math.abs(cur.x - s.playerX) < Math.abs(best.x - s.playerX) ? cur : best
          );
          s.walkTargetX = Math.max(82, Math.min(558, nearest.x));
          s.pendingClueId = nearest.id;
        } else if (s.floorId === 'lantern_deck') {
          s.walkTargetX = PRISM_LENS_HOTSPOT.x;
          s.pendingPrism = true;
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
    advanceBeat,
    handleClimbStairs,
    handleExitLighthouse,
    showNotebook,
    startClueCutscene,
    startPrismInteraction,
  ]);

  // ---- Main 60 FPS Animation & Rendering Loop ----
  useEffect(() => {
    if (phase !== 'playing') return;
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const tSec = now / 1000;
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
      if (stageModeRef.current === 'explore') {
        let bestDist = 76;
        for (const c of clues) {
          const d = Math.abs(s.playerX - c.x);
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

      // 4. Symphony Finale Light Beam Crescendo
      if (s.symphonyAnimating || s.stageCue === 'starlight_symphony') {
        s.symphonyProgress = Math.min(1, s.symphonyProgress + dt * 0.65);
      }

      // 5. Render crisp 2x DPR 640x360 pixel canvas
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(2, 2);
          ctx.imageSmoothingEnabled = false;

          const visibleActors: LighthouseRenderActor[] = s.actors.filter(
            (a) => a.visible
          );
          const curBeat = activeBeatsRef.current[beatIndexRef.current];
          const isPlayerSpeaking =
            stageModeRef.current === 'cutscene' &&
            Boolean(curBeat && curBeat.speakerId === 'player');

          const isExplore = stageModeRef.current === 'explore';
          const allFound = foundCluesRef.current.length >= LIGHTHOUSE_CLUES.length;

          const renderClues: LighthouseRenderClue[] = clues.map((c) => ({
            id: c.id,
            x: c.x - c.w / 2,
            y: c.y - c.h / 2,
            w: c.w,
            h: c.h,
            emoji: c.emoji,
            label: c.label,
            inspected: foundCluesRef.current.includes(c.id),
          }));

          if (s.floorId === 'lantern_deck') {
            renderClues.push({
              id: PRISM_LENS_HOTSPOT.id,
              x: PRISM_LENS_HOTSPOT.x - PRISM_LENS_HOTSPOT.w / 2,
              y: PRISM_LENS_HOTSPOT.y - PRISM_LENS_HOTSPOT.h / 2,
              w: PRISM_LENS_HOTSPOT.w,
              h: PRISM_LENS_HOTSPOT.h,
              emoji: PRISM_LENS_HOTSPOT.emoji,
              label: allFound
                ? PRISM_LENS_HOTSPOT.labelReady
                : PRISM_LENS_HOTSPOT.labelWaiting,
              inspected: false,
              isFinaleTrigger: true,
              finaleReady: allFound,
            });
          }

          const downFloor = getAdjacentFloorId(s.floorId, 'down');
          const upFloor = getAdjacentFloorId(s.floorId, 'up');

          const renderState: LighthouseRenderState = {
            floorId: s.floorId,
            time: tSec,
            playerX: s.playerX,
            facing: s.playerFacing,
            walking: s.playerWalking,
            playerHopY,
            playerSpeaking: isPlayerSpeaking,
            playerName: playerDisplayName,
            character,
            actors: visibleActors,
            clues: renderClues,
            // Hide clue tags during active cutscenes for cinema-clean floating speech bubbles!
            showInteractiveMarkers: isExplore && !s.symphonyAnimating,
            hoveredHotspotId: s.hoveredHotspotId,
            nearbyHotspotId: s.nearbyHotspotId,
            walkTargetX: isExplore ? s.walkTargetX : null,
            hasStairsDown: floor.hasStairsDown,
            hasStairsUp: floor.hasStairsUp,
            stairsDownLabel: downFloor ? getLighthouseFloor(downFloor).shortTag : undefined,
            stairsUpLabel: upFloor ? getLighthouseFloor(upFloor).shortTag : undefined,
            counterweightFixed: foundCluesRef.current.includes('counterweight_pin'),
            tuningForkFound: foundCluesRef.current.includes('harmonic_tuning_fork'),
            allCluesCollected: allFound,
            symphonyProgress: s.symphonyProgress,
            stageCue: s.stageCue,
          };

          renderLighthouseFloor(ctx, renderState);
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    character,
    handleClimbStairs,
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
    return {
      x: ((e.clientX - rect.left) / rect.width) * LIGHTHOUSE_W,
      y: ((e.clientY - rect.top) / rect.height) * LIGHTHOUSE_H,
    };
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

    if (floor.hasStairsDown && pt.x <= 96 && pt.y >= 96 && pt.y <= 272) {
      s.hoveredHotspotId = 'stairs_down';
      return;
    }
    if (floor.hasStairsUp && pt.x >= 544 && pt.y >= 96 && pt.y <= 272) {
      s.hoveredHotspotId = 'stairs_up';
      return;
    }
    if (
      s.floorId === 'lantern_deck' &&
      pt.x >= PRISM_LENS_HOTSPOT.x - PRISM_LENS_HOTSPOT.w / 2 - 10 &&
      pt.x <= PRISM_LENS_HOTSPOT.x + PRISM_LENS_HOTSPOT.w / 2 + 10 &&
      pt.y >= PRISM_LENS_HOTSPOT.y - PRISM_LENS_HOTSPOT.h / 2 - 20 &&
      pt.y <= PRISM_LENS_HOTSPOT.y + PRISM_LENS_HOTSPOT.h / 2 + 16
    ) {
      s.hoveredHotspotId = PRISM_LENS_HOTSPOT.id;
      return;
    }

    const clues = getLighthouseFloorClues(s.floorId);
    const hit = clues.find(
      (c) =>
        pt.x >= c.x - c.w / 2 - 12 &&
        pt.x <= c.x + c.w / 2 + 12 &&
        pt.y >= c.y - c.h / 2 - 24 &&
        pt.y <= c.y + c.h / 2 + 16
    );
    s.hoveredHotspotId = hit ? hit.id : null;
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (modalOpenRef.current || liveRef.current.symphonyAnimating) return;

    if (stageModeRef.current === 'cutscene') {
      advanceBeat();
      return;
    }

    const pt = getCanvasCoords(e);
    if (!pt) return;
    const s = liveRef.current;
    const floor = getLighthouseFloor(s.floorId);

    // 1. Clicked left stairway (Down)
    if (floor.hasStairsDown && pt.x <= 98 && pt.y >= 96 && pt.y <= 276) {
      if (s.playerX <= STAIRS_DOWN_X + 64) {
        handleClimbStairs('down');
      } else {
        s.walkTargetX = STAIRS_DOWN_X + 12;
        s.pendingStairs = 'down';
        s.pendingClueId = null;
        s.pendingPrism = false;
        s.pendingNpcId = null;
      }
      return;
    }

    // 2. Clicked right stairway (Up)
    if (floor.hasStairsUp && pt.x >= 542 && pt.y >= 96 && pt.y <= 276) {
      if (s.playerX >= STAIRS_UP_X - 64) {
        handleClimbStairs('up');
      } else {
        s.walkTargetX = STAIRS_UP_X - 12;
        s.pendingStairs = 'up';
        s.pendingClueId = null;
        s.pendingPrism = false;
        s.pendingNpcId = null;
      }
      return;
    }

    // 3. Clicked Floor 4 Prism Lens
    if (
      s.floorId === 'lantern_deck' &&
      pt.x >= PRISM_LENS_HOTSPOT.x - PRISM_LENS_HOTSPOT.w / 2 - 12 &&
      pt.x <= PRISM_LENS_HOTSPOT.x + PRISM_LENS_HOTSPOT.w / 2 + 12 &&
      pt.y >= PRISM_LENS_HOTSPOT.y - PRISM_LENS_HOTSPOT.h / 2 - 22 &&
      pt.y <= PRISM_LENS_HOTSPOT.y + PRISM_LENS_HOTSPOT.h / 2 + 18
    ) {
      if (Math.abs(s.playerX - PRISM_LENS_HOTSPOT.x) <= 84) {
        startPrismInteraction();
      } else {
        s.walkTargetX = PRISM_LENS_HOTSPOT.x;
        s.pendingPrism = true;
        s.pendingClueId = null;
        s.pendingNpcId = null;
        s.pendingStairs = null;
      }
      return;
    }

    // 4. Clicked Clue Hotspot
    const clues = getLighthouseFloorClues(s.floorId);
    const hitClue = clues.find(
      (c) =>
        pt.x >= c.x - c.w / 2 - 14 &&
        pt.x <= c.x + c.w / 2 + 14 &&
        pt.y >= c.y - c.h / 2 - 24 &&
        pt.y <= c.y + c.h / 2 + 18
    );
    if (hitClue) {
      const targetX = Math.max(76, Math.min(564, hitClue.x));
      if (Math.abs(s.playerX - targetX) <= 80) {
        startClueCutscene(hitClue);
      } else {
        s.walkTargetX = targetX;
        s.pendingClueId = hitClue.id;
        s.pendingPrism = false;
        s.pendingNpcId = null;
        s.pendingStairs = null;
      }
      return;
    }

    // 5. Clicked a visible NPC to chat
    const hitNpc = s.actors.find(
      (a) =>
        a.visible &&
        Math.abs(pt.x - a.x) <= 24 &&
        pt.y >= a.y - 62 &&
        pt.y <= a.y + 12
    );
    if (hitNpc && floor.npcChatBeats?.[hitNpc.id]) {
      const stopX = Math.max(
        76,
        Math.min(564, hitNpc.x + (s.playerX < hitNpc.x ? -44 : 44))
      );
      if (Math.abs(s.playerX - hitNpc.x) <= 74) {
        startNpcChat(hitNpc.id);
      } else {
        s.walkTargetX = stopX;
        s.pendingNpcId = hitNpc.id;
        s.pendingClueId = null;
        s.pendingPrism = false;
        s.pendingStairs = null;
      }
      return;
    }

    // 6. Smoothly walk to clicked X position
    s.walkTargetX = Math.max(66, Math.min(574, pt.x));
    s.pendingClueId = null;
    s.pendingPrism = false;
    s.pendingNpcId = null;
    s.pendingStairs = null;
  };

  // ---- Clue Notebook Modal ----
  const renderNotebookModal = () => {
    if (!showNotebook) return null;
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 backdrop-blur-xs"
        onClick={() => setShowNotebook(false)}
      >
        <div
          className="flex max-h-[calc(100dvh-16px)] w-full max-w-2xl flex-col overflow-hidden rounded-xl border-2 border-sky-400/60 bg-slate-950 text-slate-100 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-sky-500/30 bg-slate-900/95 px-3 py-2">
            <div className="flex items-center gap-2">
              <ScrollText className="h-4 w-4 text-sky-300" />
              <span className="text-sm font-black tracking-wide text-sky-200">
                📖 《雾海灯塔 · 守夜线索手账》（{foundClues.length}/{LIGHTHOUSE_CLUES.length}）
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowNotebook(false)}
              className="inline-flex items-center gap-1 rounded-lg border border-sky-400/50 bg-sky-950/75 px-2 py-1 text-xs font-black text-sky-100 hover:bg-sky-900"
            >
              <X className="h-3.5 w-3.5" />
              <span>关闭</span>
            </button>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto p-3 text-xs">
            {LIGHTHOUSE_CLUES.map((clue) => {
              const found = foundClues.includes(clue.id);
              return (
                <div
                  key={clue.id}
                  className={`rounded-lg border p-2.5 transition ${
                    found
                      ? 'border-emerald-400/45 bg-slate-900/90'
                      : 'border-slate-800 bg-slate-900/40 opacity-75'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-black text-amber-200">
                      #{clue.index} {found ? `${clue.emoji} ${clue.notebookTitle}` : `🔒 ${clue.floorShortLabel} · 待调查线索`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowNotebook(false);
                        if (phase === 'playing' && stageMode === 'explore' && floorId !== clue.floorId) {
                          enterFloor(clue.floorId, 'left');
                        }
                      }}
                      className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-sky-200 hover:bg-slate-700"
                    >
                      {clue.floorShortLabel}
                    </button>
                  </div>
                  {found ? (
                    <>
                      <p className="mt-1 leading-relaxed text-slate-200">{clue.notebookSummary}</p>
                      <p className="mt-1.5 rounded bg-slate-950/85 px-2.5 py-1 text-[11px] font-bold text-amber-200/95">
                        {clue.notebookQuote}
                      </p>
                    </>
                  ) : (
                    <p className="mt-1 text-slate-400">
                      前往 {clue.floorShortLabel} 漫步并点击发光线索即可自动收录进手账。
                    </p>
                  )}
                </div>
              );
            })}

            <div
              className={`rounded-lg border p-2.5 ${
                allCluesCollected
                  ? 'border-cyan-400/60 bg-cyan-950/45 text-cyan-100'
                  : 'border-slate-800 bg-slate-900/65 text-slate-300'
              }`}
            >
              <div className="font-black text-cyan-200">
                🌟 终幕线索 · 四楼星穹菲涅尔主棱镜
              </div>
              <p className="mt-1 leading-relaxed">
                {allCluesCollected
                  ? '全部 5 条线索已集齐！立刻登上四楼「星穹菲涅尔灯台」，点亮中央主棱镜即可触发「✨ 雾海回声大合奏结局」！'
                  : `已收集 ${foundClues.length}/5 条线索。收集满全部 5 条线索后，四楼星穹主棱镜将绽放星光指引雾海回声。`}
              </p>
            </div>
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
      <div className="game-no-select relative flex h-dvh w-screen items-center justify-center overflow-hidden bg-gradient-to-b from-[#06101f] via-[#0b1f36] to-[#06101d] p-2 text-slate-100">
        <KoiParticleOverlay ref={koiRef} />

        <div className="max-h-[calc(100dvh-16px)] w-full max-w-3xl overflow-y-auto rounded-2xl border-2 border-sky-400/45 bg-slate-950/92 p-3.5 shadow-2xl sm:p-5">
          {/* Header with Prominent Top-Left 返回灯塔大厅 Button */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleExitLighthouse}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-amber-400/80 bg-amber-950/90 px-3 py-1.5 text-xs font-black text-amber-100 shadow-md transition hover:bg-amber-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>返回灯塔大厅</span>
              </button>
              <div className="flex items-center gap-2">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-400/50 bg-sky-950 text-xl">
                  🗼
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h1 className="text-base font-black tracking-wide text-amber-200 sm:text-xl">
                      《{LIGHTHOUSE_LOBBY_META.title}》
                    </h1>
                    <span className="rounded bg-cyan-900/80 px-1.5 py-0.5 text-[10px] font-bold text-cyan-200">
                      纯剧情探索副本
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {LIGHTHOUSE_LOBBY_META.subtitle}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Spoiler-Free Premise */}
          <div className="mt-3 rounded-xl border border-sky-400/35 bg-gradient-to-r from-sky-950/75 via-slate-900/90 to-amber-950/60 p-3 text-xs leading-relaxed text-sky-50">
            <p>{LIGHTHOUSE_LOBBY_META.premise}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {LIGHTHOUSE_LOBBY_META.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-sky-400/40 bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-200"
                >
                  ✨ {tag}
                </span>
              ))}
            </div>
            {save.cleared && (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/50 bg-amber-950/55 px-2.5 py-1.5 text-[11px] text-amber-200">
                <span>
                  🌟 已通关《雾海灯塔 · 守夜人回声》· 勋章【{LIGHTHOUSE_ENDING_META.badge}】已点亮！
                </span>
                <span className="text-[10px] text-amber-300">
                  通关次数：{save.clearCount}
                </span>
              </div>
            )}
          </div>

          {/* Spoiler-Free Cast Preview */}
          <div className="mt-3">
            <div className="mb-1.5 text-[11px] font-bold text-slate-400">
              🐾 灯塔守夜伙伴
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {LIGHTHOUSE_LOBBY_META.castPreview.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/80 p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-black text-amber-200">{c.name}</span>
                    <span className="rounded bg-sky-950/90 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                      {c.speciesLabel}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[10px] font-semibold text-cyan-300/90">
                    {c.floorLabel}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                    {c.bio}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* 4 Vertical Floors Preview */}
          <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {LIGHTHOUSE_FLOORS.map((fl) => (
              <div
                key={fl.id}
                className="rounded-lg border border-slate-800 bg-slate-900/70 px-2 py-1.5 text-center"
              >
                <div className="text-[10px] font-black text-sky-300">{fl.code}</div>
                <div className="truncate text-[11px] font-bold text-amber-100">
                  {fl.name}
                </div>
              </div>
            ))}
          </div>

          {/* Action Buttons */}
          <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => startExploration(false)}
              className="flex items-center justify-center gap-2 rounded-xl border-2 border-amber-300/85 bg-gradient-to-r from-amber-400 to-yellow-300 px-4 py-2.5 text-sm font-black text-slate-950 shadow-lg transition hover:brightness-110"
            >
              <Compass className="h-4 w-4" />
              <span>
                {save.discoveredClues.length > 0 && !save.cleared
                  ? `继续雾海探索 (${save.discoveredClues.length}/5 线索)`
                  : '步入一楼 · 开启雾海探秘'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowNotebook(true)}
              className="flex items-center justify-center gap-2 rounded-xl border border-sky-400/50 bg-slate-900/90 px-3 py-2 text-xs font-bold text-sky-200 hover:bg-slate-800"
            >
              <BookOpen className="h-4 w-4" />
              <span>
                守夜线索手账 ({foundClues.length}/{LIGHTHOUSE_CLUES.length})
              </span>
            </button>
          </div>
        </div>

        {renderNotebookModal()}
      </div>
    );
  }

  // ============================================================================
  // RENDER: STARLIGHT SYMPHONY FINALE CELEBRATION PHASE
  // ============================================================================
  if (phase === 'ending') {
    return (
      <div className="game-no-select relative flex h-dvh w-screen items-center justify-center overflow-hidden bg-gradient-to-b from-[#061224] via-[#0e2642] to-[#06101e] p-2 text-slate-100">
        <KoiParticleOverlay ref={koiRef} />

        <div className="max-h-[calc(100dvh-16px)] w-full max-w-2xl overflow-y-auto rounded-2xl border-2 border-cyan-300/75 bg-gradient-to-b from-slate-900 via-[#0f2138] to-slate-950 p-4 shadow-2xl sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <button
              type="button"
              onClick={handleExitLighthouse}
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-amber-400/80 bg-amber-950/90 px-3 py-1.5 text-xs font-black text-amber-100 hover:bg-amber-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>返回灯塔大厅</span>
            </button>
            <span className="rounded-full bg-gradient-to-r from-amber-400 to-cyan-300 px-3 py-0.5 text-[11px] font-black text-slate-950">
              🏅 {LIGHTHOUSE_ENDING_META.badge}
            </span>
          </div>

          <div className="mt-3 flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-cyan-300/60 bg-sky-950 text-2xl">
              {LIGHTHOUSE_ENDING_META.emoji}
            </div>
            <div>
              <h2 className="text-lg font-black text-amber-200 sm:text-xl">
                {LIGHTHOUSE_ENDING_META.title}
              </h2>
              <p className="text-xs text-cyan-200/90">
                {LIGHTHOUSE_ENDING_META.subtitle}
              </p>
            </div>
          </div>

          <div className="mt-3 space-y-2 rounded-xl border border-cyan-500/30 bg-slate-950/80 p-3 text-xs leading-relaxed text-slate-200 sm:text-sm">
            {LIGHTHOUSE_ENDING_META.epilogue.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-2 text-center">
              <div className="text-[10px] text-slate-400">线索收录</div>
              <div className="text-sm font-black text-emerald-300">
                {LIGHTHOUSE_CLUES.length} / {LIGHTHOUSE_CLUES.length}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-2 text-center">
              <div className="text-[10px] text-slate-400">灯塔层数</div>
              <div className="text-sm font-black text-sky-300">4 / 4 层</div>
            </div>
            <div className="rounded-lg border border-amber-400/50 bg-amber-950/45 p-2 text-center">
              <div className="text-[10px] text-amber-200">
                {endingFirstClear ? '首次通关奖励' : '已领取首通奖励'}
              </div>
              <div className="text-sm font-black text-amber-300">
                {endingCoinsEarned > 0 ? `+${endingCoinsEarned} 🍯` : '✨ 已珍藏'}
              </div>
            </div>
          </div>

          <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => startExploration(true)}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-cyan-400/55 bg-slate-900 px-3 py-2 text-xs font-bold text-cyan-200 hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>重温雾海剧情</span>
            </button>
            <button
              type="button"
              onClick={handleExitLighthouse}
              className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-amber-300/85 bg-gradient-to-r from-amber-400 to-yellow-300 px-3 py-2 text-xs font-black text-slate-950 shadow-md hover:brightness-105"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>返回灯塔大厅</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // RENDER: PLAYING PHASE (4-Floor Free Exploration + Floating-Bubble Theater)
  // ============================================================================
  const resolvedSpeakerName =
    currentBeat?.speakerId === 'player'
      ? playerDisplayName
      : (currentBeat?.speakerName ?? '');
  const isNarratorBeat = currentBeat?.speakerId === 'narrator';
  const typedText = fullBeatText.slice(0, typedChars);

  const bubbleLeftPct = bubbleAnchor
    ? Math.max(18, Math.min(82, (bubbleAnchor.x / LIGHTHOUSE_W) * 100))
    : 50;
  const bubbleBottomPct = bubbleAnchor
    ? Math.max(36, Math.min(72, ((LIGHTHOUSE_H - bubbleAnchor.y) / LIGHTHOUSE_H) * 100 + 8))
    : 64;

  return (
    <div className="game-no-select relative flex h-dvh w-screen flex-col overflow-hidden bg-[#050c18] text-slate-100">
      <KoiParticleOverlay ref={koiRef} />

      {/* SLIM TOP HUD — Prominent Top-Left 返回灯塔大厅 Button + 4-Floor Switcher */}
      <header className="z-20 flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-slate-800/90 bg-slate-950/95 px-2.5 py-1.5 text-[11px] sm:px-3 [@media(max-height:460px)]:flex-nowrap [@media(max-height:460px)]:py-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleExitLighthouse}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border-2 border-amber-400/80 bg-amber-950/90 px-2.5 py-1 text-[11px] font-black text-amber-100 shadow-sm hover:bg-amber-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>返回灯塔大厅</span>
          </button>

          <span className="hidden shrink-0 rounded-md border border-sky-500/45 bg-sky-950/85 px-2 py-0.5 font-black text-sky-200 md:inline">
            🗼 {currentFloor.code} · {currentFloor.name}
          </span>

          {/* Free 4-Floor Vertical Switcher Strip */}
          <div className="flex items-center gap-0.5 rounded-lg border border-slate-800 bg-slate-900/90 p-0.5">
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
                  disabled={stageMode !== 'explore' || liveRef.current.symphonyAnimating}
                  onClick={() => {
                    if (fl.id === floorId) return;
                    if (!muted) soundEngine.playDoorOpen();
                    enterFloor(
                      fl.id,
                      fl.floorNumber > currentFloor.floorNumber ? 'left' : 'right'
                    );
                  }}
                  className={`relative rounded px-1.5 py-0.5 text-[10px] font-black transition ${
                    active
                      ? 'bg-sky-400 text-slate-950'
                      : isFinaleReadyFloor
                        ? 'bg-cyan-950/85 text-cyan-200 hover:bg-cyan-900'
                        : 'text-slate-300 hover:bg-slate-800'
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

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowNotebook(true)}
            className={`flex items-center gap-1 rounded-md border px-2 py-1 font-bold transition ${
              allCluesCollected
                ? 'border-cyan-400/70 bg-cyan-950/80 text-cyan-100 hover:bg-cyan-900'
                : 'border-amber-500/50 bg-amber-950/70 text-amber-200 hover:bg-amber-900/75'
            }`}
            title="打开守夜线索手账 (Tab)"
          >
            {allCluesCollected ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
            ) : (
              <ScrollText className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">手账</span>
            <span className="rounded bg-black/30 px-1 text-[10px]">
              {foundClues.length}/{LIGHTHOUSE_CLUES.length}
            </span>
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
              setPhase('lobby');
            }}
            className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 font-bold text-slate-300 hover:bg-slate-800"
          >
            目录
          </button>
        </div>
      </header>

      {/* SLIM AMBIENT OBJECTIVE STRIP ABOVE STAGE */}
      <div className="shrink-0 border-b border-slate-800/75 bg-gradient-to-r from-[#0a1526] via-[#0f2238] to-[#0a1526] px-3 py-1 text-center text-[11px] font-bold text-sky-100/95 [@media(max-height:460px)]:py-0.5 [@media(max-height:460px)]:text-[10px]">
        {stageMode === 'cutscene' ? (
          <span>🎬 剧场演出中 · 点击画面或按 Space 继续</span>
        ) : allCluesCollected ? (
          <span className="text-cyan-200">
            🌟 全部 5 条线索已集齐！前往四楼「星穹菲涅尔灯台」点亮主棱镜，奏响雾海回声大合奏！
          </span>
        ) : (
          <span>🧭 {currentFloor.ambientHint}</span>
        )}
      </div>

      {/* MAIN 16:9 KOI-DENSITY LIGHTHOUSE STAGE */}
      <main className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#040914] px-2 py-1.5">
        <div
          className="relative aspect-video h-auto max-h-full w-[min(100%,calc((100dvh-132px)*16/9))] max-w-full overflow-hidden rounded-xl border-2 border-sky-400/35 bg-slate-950 shadow-[0_0_40px_rgba(0,0,0,0.75)]"
          style={{ containerType: 'inline-size' }}
        >
          <canvas
            ref={canvasRef}
            width={LIGHTHOUSE_W * 2}
            height={LIGHTHOUSE_H * 2}
            onMouseMove={handleCanvasMouseMove}
            onMouseLeave={() => {
              liveRef.current.hoveredHotspotId = null;
            }}
            onClick={handleCanvasClick}
            className="pixel-art h-full w-full cursor-pointer"
          />

          {/* Stage Toast Pill */}
          {toast && (
            <div
              className={`pointer-events-none absolute top-2 left-1/2 z-30 -translate-x-1/2 rounded-full border px-3 py-1 text-[11px] font-black shadow-lg backdrop-blur-xs ${
                toast.tone === 'starlight'
                  ? 'border-cyan-300/80 bg-cyan-950/92 text-cyan-100'
                  : toast.tone === 'good'
                    ? 'border-emerald-400/70 bg-emerald-950/90 text-emerald-100'
                    : 'border-sky-400/60 bg-slate-950/90 text-sky-100'
              }`}
            >
              {toast.text}
            </div>
          )}

          {/* COMPACT FLOATING SPEECH BUBBLE (Anchored cleanly above speaking actor) */}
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
                      width: 'min(368px, 78cqw)',
                    }
                  : {
                      left: `${bubbleLeftPct}%`,
                      bottom: `${bubbleBottomPct}%`,
                      transform: 'translateX(-50%)',
                      maxWidth: 'min(268px, 48cqw)',
                      minWidth: 'min(148px, 34cqw)',
                    }
              }
            >
              <div
                className={`no-scrollbar max-h-[8.5em] overflow-hidden rounded-xl border-2 px-2.5 py-1.5 shadow-[0_6px_22px_rgba(0,0,0,0.62)] ${
                  isNarratorBeat
                    ? 'border-cyan-400/70 bg-[#0b182c]/95 text-sky-100'
                    : 'border-[#593318] bg-[#fffbeb]/97 text-[#29170a]'
                }`}
                style={{ fontSize: 'clamp(9px, 1.55cqw, 11.5px)', lineHeight: 1.45 }}
              >
                <div className="mb-0.5 flex items-center justify-between gap-2">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[0.86em] font-black ${
                      isNarratorBeat
                        ? 'bg-cyan-500/20 text-cyan-200'
                        : 'bg-[#1e3a5f] text-[#fef08a]'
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

          {/* OPTIONAL CLASSIC SUBTITLE BAR */}
          {stageMode === 'cutscene' && currentBeat && !bubbleMode && (
            <div
              onClick={advanceBeat}
              className="absolute right-3 bottom-2.5 left-3 z-20 cursor-pointer rounded-xl border-2 border-sky-400/70 bg-slate-950/92 px-3.5 py-2 shadow-2xl"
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
      </main>

      {/* SLIM BOTTOM ACTION & MOBILE D-PAD BAR */}
      <footer className="z-20 flex shrink-0 items-center justify-between gap-2 border-t border-slate-800/90 bg-slate-950/95 px-2.5 py-1.5 text-xs sm:px-4 [@media(max-height:460px)]:py-1">
        {stageMode === 'cutscene' ? (
          <>
            <div className="flex min-w-0 items-center gap-2 text-[11px] font-bold text-amber-200/90">
              <span className="truncate">
                {resolvedSpeakerName || currentFloor.name}
              </span>
              <span className="shrink-0 text-slate-400">
                第 {beatIndex + 1}/{Math.max(1, activeBeats.length)} 句
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setBubbleMode((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:border-sky-400/60"
              >
                <MessageCircle className="h-3.5 w-3.5 text-sky-300" />
                <span>{bubbleMode ? '气泡模式' : '字幕模式'}</span>
              </button>
              <button
                type="button"
                onClick={advanceBeat}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-400/80 bg-amber-400 px-3 py-1 text-[11px] font-black text-slate-950 hover:bg-amber-300"
              >
                <span>{isTypewriterDone ? '继续 ▶' : '显示全文'}</span>
                <span className="hidden font-mono text-[10px] opacity-75 sm:inline">
                  [Space]
                </span>
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Mobile-Friendly Walk & Vertical Stair Controls */}
            <div className="flex items-center gap-1">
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
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 active:bg-sky-400 active:text-slate-950"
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
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 active:bg-sky-400 active:text-slate-950"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              {currentFloor.hasStairsDown && (
                <button
                  type="button"
                  onClick={() => handleClimbStairs('down')}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-500/50 bg-slate-900 px-2 text-[11px] font-bold text-amber-200 hover:bg-slate-800"
                  title="沿旋梯下楼 (S / ↓)"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">下楼</span>
                </button>
              )}
              {currentFloor.hasStairsUp && (
                <button
                  type="button"
                  onClick={() => handleClimbStairs('up')}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-sky-400/55 bg-slate-900 px-2 text-[11px] font-bold text-sky-200 hover:bg-slate-800"
                  title="沿旋梯上楼 (W / ↑)"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">上楼</span>
                </button>
              )}

              <span className="ml-1 hidden text-[11px] font-semibold text-slate-400 lg:inline">
                WASD/方向键或点击画面漫步 · 上下旋梯自由切换四层
              </span>
            </div>

            {/* Contextual Investigate / Finale Action Button */}
            <div className="flex shrink-0 items-center gap-1.5">
              {nearbyHotspotId === PRISM_LENS_HOTSPOT.id && (
                <button
                  type="button"
                  onClick={startPrismInteraction}
                  className={`inline-flex items-center gap-1 rounded-lg border-2 px-3 py-1 text-[11px] font-black shadow-md ${
                    allCluesCollected
                      ? 'border-cyan-200 bg-gradient-to-r from-cyan-300 to-amber-300 text-slate-950 hover:brightness-105'
                      : 'border-sky-400/70 bg-sky-950/90 text-sky-100 hover:bg-sky-900'
                  }`}
                >
                  <span>🌟</span>
                  <span>
                    {allCluesCollected ? '点亮星穹主棱镜' : '查看星穹主棱镜'}
                  </span>
                  <span className="hidden font-mono text-[10px] opacity-75 sm:inline">
                    [E]
                  </span>
                </button>
              )}

              {nearbyClue && (
                <button
                  type="button"
                  onClick={() => startClueCutscene(nearbyClue)}
                  className="inline-flex items-center gap-1 rounded-lg border-2 border-amber-300 bg-amber-400 px-3 py-1 text-[11px] font-black text-slate-950 shadow-md hover:bg-amber-300"
                >
                  <span>{nearbyClue.emoji}</span>
                  <span>
                    {foundClues.includes(nearbyClue.id) ? '重温' : '调查'}「{nearbyClue.label}」
                  </span>
                  <span className="hidden font-mono text-[10px] opacity-75 sm:inline">
                    [E]
                  </span>
                </button>
              )}

              {!nearbyClue &&
                nearbyHotspotId !== PRISM_LENS_HOTSPOT.id &&
                allCluesCollected &&
                floorId !== 'lantern_deck' && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!muted) soundEngine.playDoorOpen();
                      enterFloor('lantern_deck', 'left');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border-2 border-cyan-300 bg-gradient-to-r from-cyan-300 to-amber-300 px-3 py-1 text-[11px] font-black text-slate-950 shadow-md hover:brightness-105"
                  >
                    <span>🌟 直达四楼点亮星穹灯台 →</span>
                  </button>
                )}

              {!nearbyClue &&
                nearbyHotspotId !== PRISM_LENS_HOTSPOT.id &&
                !allCluesCollected && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextOnFloor = currentFloorClues.find(
                        (c) => !foundClues.includes(c.id)
                      );
                      if (nextOnFloor) {
                        liveRef.current.walkTargetX = Math.max(
                          76,
                          Math.min(564, nextOnFloor.x)
                        );
                        liveRef.current.pendingClueId = nextOnFloor.id;
                      } else {
                        const nextAny = LIGHTHOUSE_CLUES.find(
                          (c) => !foundClues.includes(c.id)
                        );
                        if (nextAny) {
                          if (!muted) soundEngine.playDoorOpen();
                          enterFloor(nextAny.floorId, 'left');
                        }
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-400/60 bg-amber-950/75 px-3 py-1 text-[11px] font-black text-amber-200 hover:bg-amber-900"
                  >
                    <span>🔍 前往下一处线索</span>
                  </button>
                )}
            </div>
          </>
        )}
      </footer>

      {renderNotebookModal()}
    </div>
  );
}
