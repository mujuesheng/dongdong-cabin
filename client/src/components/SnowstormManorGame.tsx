import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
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
import { STUDIO_DUNGEON_TRACKS, STUDIO_WORLD_TRACKS } from '../lib/studioMusicCatalog';
import {
  CELLAR_UNLOCK_BEATS,
  DAWN_DEDUCTION_BEATS,
  MANOR_CLUES,
  MANOR_ENDING_META,
  MANOR_INTRO_BEATS,
  MANOR_LOBBY_META,
  MANOR_ROOMS,
  MANOR_ROOM_ORDER,
  MANOR_TESTIMONIES,
  UPPER_CLUE_IDS,
  loadSnowstormManorSave,
  recordSnowstormManorClear,
  recordSnowstormManorClue,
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
  MANOR_FLOOR_Y,
  MANOR_H,
  MANOR_W,
  renderSnowstormManorRoom,
  type ManorDoorIndicator,
  type ManorRenderState,
} from '../lib/snowstormManorRenderer';
import type { StoryRenderActor } from '../lib/storyTheaterTypes';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';

export interface SnowstormManorGameProps {
  character: CharacterConfig;
  onExit: () => void;
  onCleared?: () => void;
}

type GamePhase = 'lobby' | 'playing' | 'ending';
type StageMode = 'cutscene' | 'explore';
type CutsceneOrigin = 'intro' | 'hotspot' | 'cellar_unlock' | 'finale';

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
  keyLeft: boolean;
  keyRight: boolean;
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  actors: LiveActorState[];
  stageCue: ManorStageCue;
  dawnProgress: number;
  dawnAnimating: boolean;
  hollowCaskOpened: boolean;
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
  hollowCaskOpened = false
): LiveManorState {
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
    keyLeft: false,
    keyRight: false,
    hoveredHotspotId: null,
    nearbyHotspotId: null,
    actors: buildActorsForRoom(room),
    stageCue: room.id === 'hall' ? 'hearth_warm' : 'none',
    dawnProgress: 0,
    dawnAnimating: false,
    hollowCaskOpened,
  };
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

  // Session clue & testimony tracking (synced with persistent save)
  const [sessionClues, setSessionClues] = useState<string[]>(() => loadSnowstormManorSave().discoveredClues);
  const [sessionTestimonies, setSessionTestimonies] = useState<string[]>(
    () => loadSnowstormManorSave().collectedTestimonies
  );
  const [cellarUnlockPlayed, setCellarUnlockPlayed] = useState(false);
  const [nearbyHotspotId, setNearbyHotspotId] = useState<string | null>(null);

  // Notebook modal & toasts
  const [showNotebook, setShowNotebook] = useState(false);
  const [notebookTab, setNotebookTab] = useState<'clues' | 'testimonies'>('clues');
  const [toast, setToast] = useState<ToastMessage | null>(null);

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

  // Live synced refs for 60fps loop
  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;
  const stageModeRef = useRef<StageMode>(stageMode);
  stageModeRef.current = stageMode;
  const sessionCluesRef = useRef<string[]>(sessionClues);
  sessionCluesRef.current = sessionClues;
  const sessionTestimoniesRef = useRef<string[]>(sessionTestimonies);
  sessionTestimoniesRef.current = sessionTestimonies;
  const modalOpenRef = useRef(false);
  modalOpenRef.current = showNotebook;

  // Floating speech bubble anchor
  const [bubbleAnchor, setBubbleAnchor] = useState<{ x: number; y: number } | null>(null);

  const currentRoom = MANOR_ROOMS[roomId];
  const currentBeat = stageMode === 'cutscene' ? (activeBeats[beatIndex] ?? null) : null;
  const playerDisplayName = character.nickname?.trim() || '东东侦探';

  const upperCluesFoundCount = useMemo(
    () => UPPER_CLUE_IDS.filter((id) => sessionClues.includes(id)).length,
    [sessionClues]
  );
  const cellarUnlocked = upperCluesFoundCount >= UPPER_CLUE_IDS.length;
  const allSixCluesFound = MANOR_CLUES.every((c) => sessionClues.includes(c.id));

  const cellarUnlockedRef = useRef(cellarUnlocked);
  cellarUnlockedRef.current = cellarUnlocked;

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
    (cue?: ManorSfxCue) => {
      if (muted || !cue) return;
      switch (cue) {
        case 'door':
          soundEngine.playDoorOpen();
          break;
        case 'chime':
          soundEngine.playLampSwitch(true);
          break;
        case 'dawn':
        case 'sparkle':
          soundEngine.playSecretUnlock();
          break;
        case 'paper':
        case 'click':
        default:
          soundEngine.playClick();
          break;
      }
    },
    [muted]
  );

  // ---- Audio Player Lifecycle (Snow Waltz with offline fallback) ----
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
      const snowTrack = STUDIO_DUNGEON_TRACKS.snow.explore;
      const fallbackTrack = STUDIO_WORLD_TRACKS.train;
      player.play(
        {
          id: 'snowstorm-manor-waltz',
          primaryUrl: snowTrack.remoteUrl,
          fallbackUrl: fallbackTrack.localPath,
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
    soundEngine.playDoorOpen();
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

  // ---- Room Transition ----
  const enterRoom = useCallback(
    (
      nextRoomId: ManorRoomId,
      opts: { fromSide?: 'left' | 'right' | null; silent?: boolean } = {}
    ) => {
      const target = MANOR_ROOMS[nextRoomId];
      if (target.lockedUntilUpperClues && !cellarUnlockedRef.current) {
        pushToast('🔒 先在一至三楼集齐 5 条线索，即可打开地下酒窖暗门！', 'info', 3000);
        return;
      }

      let spawnX = target.defaultSpawnX;
      let facing: 'left' | 'right' = 'right';
      if (opts.fromSide === 'left') {
        // Exited previous room on left -> enter new room from right side
        spawnX = 548;
        facing = 'left';
      } else if (opts.fromSide === 'right') {
        // Exited previous room on right -> enter new room from left side
        spawnX = 92;
        facing = 'right';
      }

      const caskOpen = sessionCluesRef.current.includes('clue_hollow_cask');
      liveRef.current = createRoomLiveState(target, spawnX, facing, caskOpen);
      setRoomId(nextRoomId);
      setNearbyHotspotId(null);
      setActiveHotspot(null);
      setStageMode('explore');
      setActiveBeats([]);
      applyBeatChoreography(null);

      if (!opts.silent) {
        soundEngine.playDoorOpen();
        pushToast(`❄️ 进入 ${target.fullTitle}`, 'info', 2400);
      }
    },
    [applyBeatChoreography, pushToast]
  );

  // ---- Start Story Exploration Run ----
  const startInvestigation = useCallback(
    (resetSession: boolean) => {
      clearTimers();
      const loaded = loadSnowstormManorSave();
      setSave(loaded);

      const initialClues = resetSession ? [] : [...loaded.discoveredClues];
      const initialTestimonies = resetSession ? [] : [...loaded.collectedTestimonies];
      setSessionClues(initialClues);
      sessionCluesRef.current = initialClues;
      setSessionTestimonies(initialTestimonies);
      sessionTestimoniesRef.current = initialTestimonies;

      const upperAlreadyDone = UPPER_CLUE_IDS.every((id) => initialClues.includes(id));
      setCellarUnlockPlayed(upperAlreadyDone);

      liveRef.current = createRoomLiveState(
        MANOR_ROOMS.hall,
        MANOR_ROOMS.hall.defaultSpawnX,
        'right',
        initialClues.includes('clue_hollow_cask')
      );
      setRoomId('hall');
      setNearbyHotspotId(null);
      setActiveHotspot(null);
      setShowNotebook(false);
      setPhase('playing');

      if (resetSession || initialClues.length === 0) {
        setCutsceneOrigin('intro');
        setActiveBeats(MANOR_INTRO_BEATS);
        setBeatIndex(0);
        setTypedChars(0);
        setStageMode('cutscene');
        applyBeatChoreography(MANOR_INTRO_BEATS[0]);
      } else {
        setActiveBeats([]);
        setStageMode('explore');
        applyBeatChoreography(null);
        pushToast(`🔍 继续雪松古堡勘查（已收集 ${initialClues.length}/6 条线索）`, 'info', 3000);
      }
    },
    [applyBeatChoreography, clearTimers, pushToast]
  );

  // ---- Launch Dawn Deduction Finale (6/6 Clues Complete!) ----
  const startDawnFinale = useCallback(() => {
    const s = liveRef.current;
    // Ensure we are staging the grand reveal in the cellar sanctuary
    if (s.roomId !== 'cellar') {
      liveRef.current = createRoomLiveState(MANOR_ROOMS.cellar, 294, 'right', true);
      setRoomId('cellar');
    } else {
      s.hollowCaskOpened = true;
    }
    liveRef.current.dawnAnimating = true;
    liveRef.current.walkTargetX = null;
    liveRef.current.pendingHotspotId = null;
    liveRef.current.pendingExitRoom = null;

    setActiveHotspot(null);
    setCutsceneOrigin('finale');
    setActiveBeats(DAWN_DEDUCTION_BEATS);
    setBeatIndex(0);
    setTypedChars(0);
    setStageMode('cutscene');
    applyBeatChoreography(DAWN_DEDUCTION_BEATS[0]);
    koiRef.current?.burst(0.5, 0.35, '#fbbf24', { count: 24, speed: 130 });
  }, [applyBeatChoreography]);

  const finalizeVictoryEnding = useCallback(() => {
    const { save: updated, isFirstClear } = recordSnowstormManorClear();
    setSave(updated);
    if (isFirstClear) {
      addTownHoneyCoins(MANOR_LOBBY_META.firstClearReward);
      setEarnedFirstClearCoins(MANOR_LOBBY_META.firstClearReward);
      onCleared?.();
    } else {
      setEarnedFirstClearCoins(0);
    }

    soundEngine.playSecretUnlock();
    koiRef.current?.victoryShower(0.5, 0.45, 42);

    finaleTimerRef.current = window.setTimeout(() => {
      finaleTimerRef.current = null;
      setPhase('ending');
    }, 950);
  }, [onCleared]);

  // ---- Trigger Hotspot (Clue Inspection or Suspect Conversation) ----
  const startHotspotCutscene = useCallback(
    (hs: ManorHotspotDef) => {
      if (stageModeRef.current !== 'explore') return;
      const s = liveRef.current;
      s.walkTargetX = null;
      s.pendingHotspotId = null;
      s.pendingExitRoom = null;
      s.pendingExitFromSide = null;
      s.playerWalking = false;
      s.playerFacing = hs.x >= s.playerX ? 'right' : 'left';
      s.playerHopTimer = 0.26;
      s.playerHopDuration = 0.26;

      if (hs.clueId === 'clue_hollow_cask') {
        s.hollowCaskOpened = true;
      }

      koiRef.current?.burst(
        hs.x / MANOR_W,
        Math.max(0.2, hs.y / MANOR_H),
        hs.kind === 'suspect' ? '#38bdf8' : '#fbbf24',
        { count: 16, speed: 110 }
      );

      setActiveHotspot(hs);
      setCutsceneOrigin('hotspot');
      setActiveBeats(hs.beats);
      setBeatIndex(0);
      setTypedChars(0);
      setStageMode('cutscene');
      applyBeatChoreography(hs.beats[0] ?? null);
    },
    [applyBeatChoreography]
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
          pushToast(
            `🔍 已收录线索 #${clueMeta.index}：${clueMeta.title} (${nextClues.length}/6)`,
            'clue',
            3400
          );
        }
      }

      if (finishedHs.testimonyId && !sessionTestimoniesRef.current.includes(finishedHs.testimonyId)) {
        const nextTestimonies = [...sessionTestimoniesRef.current, finishedHs.testimonyId];
        setSessionTestimonies(nextTestimonies);
        sessionTestimoniesRef.current = nextTestimonies;
        setSave(recordSnowstormManorTestimony(finishedHs.testimonyId));
        const tMeta = MANOR_TESTIMONIES.find((t) => t.id === finishedHs.testimonyId);
        if (tMeta) {
          pushToast(`💬 已记录证言：${tMeta.name}（${tMeta.role}）`, 'info', 2800);
        }
      }

      // Check 1: Did we just collect the 6th clue (all 6/6 gathered)? Launch Dawn Deduction Finale!
      const allSixNow = MANOR_CLUES.every((c) => nextClues.includes(c.id));
      if (allSixNow && finishedHs.clueId === 'clue_hollow_cask') {
        startDawnFinale();
        return;
      }

      // Check 2: Did we just complete all 5 upper-manor clues? Play Cellar Unlock sequence!
      const allUpperNow = UPPER_CLUE_IDS.every((id) => nextClues.includes(id));
      if (allUpperNow && !cellarUnlockPlayed) {
        setCellarUnlockPlayed(true);
        cellarUnlockedRef.current = true;
        setCutsceneOrigin('cellar_unlock');
        setActiveBeats(CELLAR_UNLOCK_BEATS);
        setBeatIndex(0);
        setTypedChars(0);
        setStageMode('cutscene');
        applyBeatChoreography(CELLAR_UNLOCK_BEATS[0]);
        koiRef.current?.burst(0.85, 0.52, '#34d399', { count: 24, speed: 120 });
        return;
      }

      setStageMode('explore');
      return;
    }

    if (cutsceneOrigin === 'cellar_unlock') {
      pushToast('🗝️ 地下「橡木酒窖密道」已开启！点击顶部房间栏或返回暖厅进入', 'unlock', 4200);
      setStageMode('explore');
      return;
    }

    setStageMode('explore');
  }, [
    activeBeats,
    activeHotspot,
    applyBeatChoreography,
    beatIndex,
    cellarUnlockPlayed,
    currentBeat,
    cutsceneOrigin,
    finalizeVictoryEnding,
    fullBeatText.length,
    isTypewriterDone,
    pushToast,
    startDawnFinale,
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
          handleExitManor();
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
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        s.keyLeft = true;
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        s.pendingExitRoom = null;
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        s.keyRight = true;
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        s.pendingExitRoom = null;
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
        // Convenience: walk toward an uncompleted hotspot in current room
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
  }, [advanceBeat, handleExitManor, showNotebook, startHotspotCutscene]);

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
            if (s.pendingExitRoom) {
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

      // 4. Dawn finale sunlight progression
      if (s.dawnAnimating) {
        s.dawnProgress = Math.min(1, s.dawnProgress + dt * 0.22);
      }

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
            // Hide clue/suspect beacons during cutscenes so floating speech bubbles stay 100% clean!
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
          };

          renderSnowstormManorRoom(ctx, renderState);
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [activeBeats, beatIndex, character, enterRoom, phase, playerDisplayName, startHotspotCutscene]);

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

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (modalOpenRef.current || stageModeRef.current !== 'explore') {
      liveRef.current.hoveredHotspotId = null;
      return;
    }
    const pt = getCanvasCoords(e);
    if (!pt) return;
    const room = MANOR_ROOMS[liveRef.current.roomId];
    const hit = room.hotspots.find(
      (h) =>
        pt.x >= h.x - h.w / 2 - 10 &&
        pt.x <= h.x + h.w / 2 + 10 &&
        pt.y >= h.y - h.h / 2 - 22 &&
        pt.y <= h.y + h.h / 2 + 16
    );
    liveRef.current.hoveredHotspotId = hit ? hit.id : null;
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
    const room = MANOR_ROOMS[s.roomId];

    // 1. Clicking secret cellar hatch in Hall once unlocked?
    if (
      s.roomId === 'hall' &&
      cellarUnlockedRef.current &&
      pt.x >= 518 &&
      pt.x <= 578 &&
      pt.y >= 174 &&
      pt.y <= 264
    ) {
      if (Math.abs(s.playerX - 544) <= 72) {
        enterRoom('cellar');
      } else {
        s.walkTargetX = 544;
        s.pendingExitRoom = 'cellar';
        s.pendingExitFromSide = null;
        s.pendingHotspotId = null;
      }
      return;
    }

    // 2. Clicking left or right room transition doorway?
    for (const ex of room.exits) {
      const hitLeft = ex.side === 'left' && pt.x <= 56 && pt.y >= 110 && pt.y <= 284;
      const hitRight = ex.side === 'right' && pt.x >= MANOR_W - 56 && pt.y >= 110 && pt.y <= 284;
      if (hitLeft || hitRight) {
        const doorX = ex.side === 'left' ? 68 : 572;
        if (Math.abs(s.playerX - doorX) <= 74) {
          enterRoom(ex.targetRoom, { fromSide: ex.side });
        } else {
          s.walkTargetX = doorX;
          s.pendingExitRoom = ex.targetRoom;
          s.pendingExitFromSide = ex.side;
          s.pendingHotspotId = null;
        }
        return;
      }
    }

    // 3. Clicking a clue or suspect hotspot?
    const hit = room.hotspots.find(
      (h) =>
        pt.x >= h.x - h.w / 2 - 12 &&
        pt.x <= h.x + h.w / 2 + 12 &&
        pt.y >= h.y - h.h / 2 - 24 &&
        pt.y <= h.y + h.h / 2 + 18
    );
    if (hit) {
      const targetX = Math.max(66, Math.min(574, hit.x));
      if (Math.abs(s.playerX - targetX) <= 78) {
        startHotspotCutscene(hit);
      } else {
        s.walkTargetX = targetX;
        s.pendingHotspotId = hit.id;
        s.pendingExitRoom = null;
      }
      return;
    }

    // 4. Otherwise smoothly walk to clicked floor x-coordinate
    s.walkTargetX = Math.max(58, Math.min(582, pt.x));
    s.pendingHotspotId = null;
    s.pendingExitRoom = null;
  };

  // ---- Shared 🔍 雪庄侦探手账 (Clue Notebook Modal) ----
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
              <ScrollText className="h-4 w-4 text-amber-400" />
              <span className="text-sm font-black tracking-wide text-amber-200">
                🔍 雪庄侦探手账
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
              🔍 核心物证（{sessionClues.length}/{MANOR_CLUES.length}）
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
              🐾 宾客证言（{sessionTestimonies.length}/{MANOR_TESTIMONIES.length}）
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
                          {found ? `${clue.emoji} 线索 #${clue.index} · ${clue.title}` : `🔒 线索 #${clue.index} · 待勘查`}
                        </span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                          {clue.roomLabel}
                        </span>
                      </div>
                      {found ? (
                        <>
                          <p className="mt-1 leading-relaxed text-slate-200">{clue.summary}</p>
                          <p className="mt-1 rounded bg-amber-950/50 px-2 py-1 text-[11px] font-bold text-amber-200">
                            💡 推理笔记：{clue.deductionNote}
                          </p>
                        </>
                      ) : (
                        <p className="mt-1 text-slate-500">
                          前往「{clue.roomLabel}」点击发光物证即可自动收录进侦探手账。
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
                          💬 证言：{t.testimony}
                        </p>
                      ) : (
                        <p className="mt-1 text-[11px] text-slate-500">
                          在「{t.roomLabel}」点击角色对话即可记录其证言。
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
                      ✓ 已结案
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400">{MANOR_LOBBY_META.subtitle}</p>
              </div>
            </div>
          </div>

          {/* Spoiler-Free Mystery Premise */}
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

          {/* Spoiler-Free 5-Suspect Furry Cast Roster */}
          <div className="mt-3">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
              <Users className="h-3.5 w-3.5 text-sky-300" />
              <span>古堡冬至夜滞留宾客（5 位毛绒角色 · 零剧透介绍）</span>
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
              onClick={() => startInvestigation(savedClueCount >= MANOR_CLUES.length)}
              className="flex items-center justify-center gap-2 rounded-xl border-2 border-amber-400/85 bg-gradient-to-r from-amber-400 to-yellow-300 px-4 py-2.5 text-sm font-black text-slate-950 shadow-lg transition hover:brightness-110"
            >
              <Snowflake className="h-4 w-4" />
              <span>
                {savedClueCount > 0 && savedClueCount < MANOR_CLUES.length
                  ? `继续勘查山庄 (${savedClueCount}/6)`
                  : save.cleared
                    ? '重温暴风雪山庄剧情'
                    : '踏入雪松古堡 · 开启调查'}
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
              <ScrollText className="h-4 w-4" />
              <span>🔍 雪庄侦探手账 ({save.discoveredClues.length}/6)</span>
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
  // RENDER: DAWN FINALE ENDING PHASE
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
              <div className="text-[10px] text-slate-400">核心物证</div>
              <div className="text-sm font-black text-amber-300">
                {sessionClues.length} / {MANOR_CLUES.length}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-2 text-center">
              <div className="text-[10px] text-slate-400">宾客证言</div>
              <div className="text-sm font-black text-sky-300">
                {sessionTestimonies.length} / {MANOR_TESTIMONIES.length}
              </div>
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
              重温雪松古堡剧情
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
  // RENDER: PLAYING PHASE (Pure Story-Driven Exploration & Floating Bubbles)
  // ============================================================================
  const resolvedSpeakerName =
    currentBeat?.speakerId === 'player' ? playerDisplayName : (currentBeat?.speakerName ?? '');
  const isNarratorBeat = currentBeat?.speakerId === 'narrator';
  const typedText = fullBeatText.slice(0, typedChars);

  const bubbleLeftPct = bubbleAnchor
    ? Math.max(18, Math.min(82, (bubbleAnchor.x / MANOR_W) * 100))
    : 50;
  const bubbleBottomPct = bubbleAnchor
    ? Math.max(36, Math.min(72, ((MANOR_H - bubbleAnchor.y) / MANOR_H) * 100 + 8))
    : 64;

  const leftExit = currentRoom.exits.find((e) => e.side === 'left') ?? null;
  const rightExit = currentRoom.exits.find((e) => e.side === 'right') ?? null;

  return (
    <div className="game-no-select relative flex h-dvh w-screen flex-col overflow-hidden bg-[#060913] text-slate-100">
      <KoiParticleOverlay ref={koiRef} />

      {/* SLIM TOP THEATER HUD (Prominent Top-Left 退出山庄 + Room Navigator + Clue Notebook) */}
      <header className="z-20 flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-slate-800/90 bg-slate-950/95 px-2.5 py-1.5 text-[11px] sm:px-3 [@media(max-height:460px)]:flex-nowrap [@media(max-height:460px)]:py-1">
        {/* Left: Prominent 退出山庄 + Current Room Badge */}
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

          <span className="shrink-0 rounded-md border border-sky-400/45 bg-sky-950/85 px-2 py-0.5 font-black text-sky-100">
            ❄️ {currentRoom.fullTitle}
          </span>
        </div>

        {/* Center: Quick 6-Room Interconnected Floor Map Strip (Desktop/Tablet) */}
        <div className="hidden items-center gap-1 lg:flex">
          {MANOR_ROOM_ORDER.map((rid) => {
            const r = MANOR_ROOMS[rid];
            const locked = Boolean(r.lockedUntilUpperClues && !cellarUnlocked);
            const active = rid === roomId;
            const roomClue = MANOR_CLUES.find((c) => c.roomId === rid);
            const clueFound = roomClue ? sessionClues.includes(roomClue.id) : false;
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
                      : clueFound
                        ? 'border-emerald-500/40 bg-emerald-950/45 text-emerald-200 hover:bg-emerald-900/60'
                        : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-400/50'
                } disabled:opacity-60`}
                title={locked ? '集齐 5 条线索解锁酒窖密道' : `前往 ${r.fullTitle}`}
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

        {/* Right: Clue Notebook + Audio Mute + Lobby */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowNotebook(true)}
            className="flex items-center gap-1 rounded-md border border-amber-400/60 bg-amber-950/75 px-2 py-1 font-bold text-amber-200 hover:bg-amber-900/80"
            title="打开雪庄侦探手账 (Tab)"
          >
            <ScrollText className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">侦探手账</span>
            <span className="rounded bg-amber-500/25 px-1 text-[10px] font-black">
              {sessionClues.length}/{MANOR_CLUES.length}
            </span>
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
              setPhase('lobby');
            }}
            className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 font-bold text-slate-300 hover:bg-slate-800"
          >
            简介
          </button>
        </div>
      </header>

      {/* SLIM AMBIENT / OBJECTIVE STRIP (Zero Stage Overlap) */}
      <div className="shrink-0 border-b border-slate-800/75 bg-gradient-to-r from-[#0d1424] via-[#131e36] to-[#0d1424] px-3 py-1 text-center text-[11px] font-bold text-amber-100/90 [@media(max-height:460px)]:py-0.5 [@media(max-height:460px)]:text-[10px]">
        {stageMode === 'cutscene' ? (
          <span>🎬 剧场演出中 · 点击画面或按 Space 继续</span>
        ) : allSixCluesFound ? (
          <span className="text-amber-200">
            🌅 六条核心物证已全部集齐！点击下方按钮开启「黎明推理揭秘」
          </span>
        ) : cellarUnlocked && roomId !== 'cellar' ? (
          <span className="text-emerald-200">
            🗝️ 五间厅室物证已齐！前往「地下 · 橡木酒窖密道」寻找最终密室吧！
          </span>
        ) : (
          <span>🧭 {currentRoom.ambientHint}</span>
        )}
      </div>

      {/* MOBILE / TABLET COMPACT ROOM SWITCHER STRIP */}
      <div className="no-scrollbar flex shrink-0 items-center gap-1 overflow-x-auto border-b border-slate-800/60 bg-slate-950/90 px-2 py-1 lg:hidden">
        {MANOR_ROOM_ORDER.map((rid) => {
          const r = MANOR_ROOMS[rid];
          const locked = Boolean(r.lockedUntilUpperClues && !cellarUnlocked);
          const active = rid === roomId;
          const roomClue = MANOR_CLUES.find((c) => c.roomId === rid);
          const clueFound = roomClue ? sessionClues.includes(roomClue.id) : false;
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
                    : clueFound
                      ? 'border-emerald-500/40 bg-emerald-950/45 text-emerald-200'
                      : 'border-slate-700 bg-slate-900 text-slate-200'
              }`}
            >
              {locked ? '🔒' : clueFound ? '✓' : '•'} {r.name}
            </button>
          );
        })}
      </div>

      {/* MAIN 16:9 KOI-DENSITY SNOWSTORM MANOR STAGE */}
      <main className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#050811] px-2 py-1.5">
        <div
          className="relative aspect-video h-auto max-h-full w-[min(100%,calc((100dvh-148px)*16/9))] max-w-full overflow-hidden rounded-xl border-2 border-sky-400/35 bg-slate-950 shadow-[0_0_40px_rgba(0,0,0,0.8)]"
          style={{ containerType: 'inline-size' }}
        >
          <canvas
            ref={canvasRef}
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
                      width: 'min(368px, 78cqw)',
                    }
                  : {
                      left: `${bubbleLeftPct}%`,
                      bottom: `${bubbleBottomPct}%`,
                      transform: 'translateX(-50%)',
                      maxWidth: 'min(272px, 48cqw)',
                      minWidth: 'min(148px, 34cqw)',
                    }
              }
            >
              <div
                className={`no-scrollbar max-h-[8.5em] overflow-hidden rounded-xl border-2 px-2.5 py-1.5 shadow-[0_6px_22px_rgba(0,0,0,0.65)] ${
                  isNarratorBeat
                    ? 'border-sky-400/70 bg-[#10182d]/95 text-sky-100'
                    : 'border-[#593318] bg-[#fffbeb]/97 text-[#29170a]'
                }`}
                style={{ fontSize: 'clamp(9px, 1.55cqw, 11.5px)', lineHeight: 1.45 }}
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
              className="absolute right-3 bottom-2.5 left-3 z-20 cursor-pointer rounded-xl border-2 border-amber-400/70 bg-slate-950/92 px-3.5 py-2 shadow-2xl"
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

      {/* SLIM BOTTOM ACTION BAR (Mobile D-Pad + Door Buttons + Contextual Inspect) */}
      <footer className="z-20 flex shrink-0 items-center justify-between gap-2 border-t border-slate-800/90 bg-slate-950/95 px-2.5 py-1.5 text-xs sm:px-4 [@media(max-height:460px)]:py-1">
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
            {/* Left: Touch Walk D-Pad + Left Door Transition */}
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
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-bold text-slate-200 hover:border-amber-400/60"
                >
                  <DoorOpen className="h-3.5 w-3.5 text-amber-300" />
                  <span className="hidden sm:inline">← {leftExit.label}</span>
                  <span className="sm:hidden">←</span>
                </button>
              )}

              {rightExit && (
                <button
                  type="button"
                  onClick={() => enterRoom(rightExit.targetRoom, { fromSide: 'right' })}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-bold text-slate-200 hover:border-amber-400/60"
                >
                  <span className="hidden sm:inline">{rightExit.label} →</span>
                  <span className="sm:hidden">→</span>
                  <DoorOpen className="h-3.5 w-3.5 text-amber-300" />
                </button>
              )}
            </div>

            {/* Right: Contextual Investigate / Cellar Unlock / Dawn Finale CTA */}
            <div className="flex shrink-0 items-center gap-1.5">
              {nearbyHotspot && (
                <button
                  type="button"
                  onClick={() => startHotspotCutscene(nearbyHotspot)}
                  className={`inline-flex items-center gap-1 rounded-lg border-2 px-3 py-1 text-[11px] font-black text-slate-950 shadow-md ${
                    nearbyHotspot.kind === 'suspect'
                      ? 'border-sky-300 bg-sky-300 hover:bg-sky-200'
                      : 'border-amber-300 bg-amber-400 hover:bg-amber-300'
                  }`}
                >
                  <span>{nearbyHotspot.emoji}</span>
                  <span>{nearbyHotspot.label}</span>
                  <span className="hidden font-mono text-[10px] opacity-75 sm:inline">[E]</span>
                </button>
              )}

              {!nearbyHotspot && cellarUnlocked && roomId !== 'cellar' && !allSixCluesFound && (
                <button
                  type="button"
                  onClick={() => enterRoom('cellar')}
                  className="inline-flex items-center gap-1 rounded-lg border-2 border-emerald-300 bg-gradient-to-r from-emerald-400 to-teal-300 px-3 py-1 text-[11px] font-black text-slate-950 shadow-md hover:brightness-105"
                >
                  <Compass className="h-3.5 w-3.5" />
                  <span>🗝️ 进入地下橡木酒窖密道 →</span>
                </button>
              )}

              {allSixCluesFound && (
                <button
                  type="button"
                  onClick={startDawnFinale}
                  className="inline-flex items-center gap-1 rounded-lg border-2 border-amber-300 bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-300 px-3 py-1 text-[11px] font-black text-slate-950 shadow-md hover:brightness-105"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>🌅 黎明推理揭秘</span>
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
