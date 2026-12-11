import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  DoorOpen,
  Flame,
  Lock,
  MessageCircle,
  RotateCcw,
  ScrollText,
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
  ALTAR_UNLOCK_BEATS,
  LOWER_RULE_IDS,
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
  MAPLE_H,
  MAPLE_W,
  renderMapleParadeScene,
  type MapleDoorIndicator,
  type MapleRenderActor,
  type MapleRenderState,
} from '../lib/mapleParadeRenderer';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';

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
  mainLanternLit = false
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
  const [nearbyHotspotId, setNearbyHotspotId] = useState<string | null>(null);

  // Notebook modal & toasts
  const [showNotebook, setShowNotebook] = useState(false);
  const [notebookTab, setNotebookTab] = useState<'rules' | 'folk'>('rules');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Ending celebration stats
  const [earnedFirstClearCoins, setEarnedFirstClearCoins] = useState(0);

  // Audio state
  const [muted, setMuted] = useState(false);
  const bgmPlayerRef = useRef<StudioAudioPlayer | null>(null);

  // Canvas & animation refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const liveRef = useRef<LiveMapleState>(createSceneLiveState(MAPLE_SCENES.torii_steps));
  const toastCounterRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const finaleTimerRef = useRef<number | null>(null);

  // Live synced refs for 60fps loop
  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;
  const stageModeRef = useRef<StageMode>(stageMode);
  stageModeRef.current = stageMode;
  const sessionRulesRef = useRef<string[]>(sessionRules);
  sessionRulesRef.current = sessionRules;
  const sessionNotesRef = useRef<string[]>(sessionNotes);
  sessionNotesRef.current = sessionNotes;
  const modalOpenRef = useRef(false);
  modalOpenRef.current = showNotebook;

  // Floating speech bubble anchor
  const [bubbleAnchor, setBubbleAnchor] = useState<{ x: number; y: number } | null>(null);

  const currentScene = MAPLE_SCENES[sceneId];
  const currentBeat = stageMode === 'cutscene' ? (activeBeats[beatIndex] ?? null) : null;
  const playerDisplayName = character.nickname?.trim() || '提灯旅人';

  const lowerRulesFoundCount = useMemo(
    () => LOWER_RULE_IDS.filter((id) => sessionRules.includes(id)).length,
    [sessionRules]
  );
  const altarUnlocked = lowerRulesFoundCount >= LOWER_RULE_IDS.length;
  const allSixRulesFound = MAPLE_RULES.every((r) => sessionRules.includes(r.id));

  const altarUnlockedRef = useRef(altarUnlocked);
  altarUnlockedRef.current = altarUnlocked;

  const nearbyHotspot = useMemo(
    () =>
      nearbyHotspotId
        ? (currentScene.hotspots.find((h) => h.id === nearbyHotspotId) ?? null)
        : null,
    [currentScene, nearbyHotspotId]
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
    (cue?: MapleSfxCue) => {
      if (muted || !cue) return;
      switch (cue) {
        case 'door':
          soundEngine.playDoorOpen();
          break;
        case 'chime':
        case 'flute':
          soundEngine.playLampSwitch(true);
          break;
        case 'parade':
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

  // ---- Audio Player Lifecycle (Koto & Bamboo Flute Autumn Theme with Offline Fallback) ----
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
      const mapleTrack = STUDIO_WORLD_TRACKS.hotspring;
      player.play(
        {
          id: 'maple-night-parade-koto',
          primaryUrl: mapleTrack.localPath,
          fallbackUrl: STUDIO_WORLD_TRACKS.sunroom.localPath,
        },
        0.55
      );
    } else {
      player.stop(0.3);
    }
  }, [muted, phase]);

  const handleExitParade = useCallback(() => {
    clearTimers();
    bgmPlayerRef.current?.stop(0.18);
    soundEngine.playDoorOpen();
    onExit();
  }, [clearTimers, onExit]);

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

      if (beat.speakerId === 'player') {
        const pxTarget = s.walkTargetX ?? s.playerX;
        setBubbleAnchor({ x: pxTarget, y: MAPLE_FLOOR_Y - 68 });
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

  // ---- Scene Transition ----
  const enterScene = useCallback(
    (
      nextSceneId: MapleSceneId,
      opts: { fromSide?: 'left' | 'right' | null; silent?: boolean } = {}
    ) => {
      const target = MAPLE_SCENES[nextSceneId];
      if (target.lockedUntilLowerRules && !altarUnlockedRef.current) {
        pushToast('🔒 先在山下四境集齐 5 条红灯笼守则，即可开启山顶月见祭坛！', 'info', 3200);
        return;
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

      const lit = sessionRulesRef.current.includes('heart_lantern_rule');
      liveRef.current = createSceneLiveState(target, spawnX, facing, lit);
      setSceneId(nextSceneId);
      setNearbyHotspotId(null);
      setActiveHotspot(null);
      setStageMode('explore');
      setActiveBeats([]);
      applyBeatChoreography(null);

      if (!opts.silent) {
        soundEngine.playDoorOpen();
        pushToast(`🏮 步入 ${target.fullTitle}`, 'info', 2400);
      }
    },
    [applyBeatChoreography, pushToast]
  );

  // ---- Start Story Exploration Run ----
  const startParadeJourney = useCallback(
    (resetSession: boolean) => {
      clearTimers();
      const loaded = loadMapleParadeSave();
      setSave(loaded);

      const initialRules = resetSession ? [] : [...loaded.discoveredRules];
      const initialNotes = resetSession ? [] : [...loaded.collectedNotes];
      setSessionRules(initialRules);
      sessionRulesRef.current = initialRules;
      setSessionNotes(initialNotes);
      sessionNotesRef.current = initialNotes;

      const lowerAlreadyDone = LOWER_RULE_IDS.every((id) => initialRules.includes(id));
      setAltarUnlockPlayed(lowerAlreadyDone);

      liveRef.current = createSceneLiveState(
        MAPLE_SCENES.torii_steps,
        MAPLE_SCENES.torii_steps.defaultSpawnX,
        'right',
        initialRules.includes('heart_lantern_rule')
      );
      setSceneId('torii_steps');
      setNearbyHotspotId(null);
      setActiveHotspot(null);
      setShowNotebook(false);
      setPhase('playing');

      if (resetSession || initialRules.length === 0) {
        setCutsceneOrigin('intro');
        setActiveBeats(MAPLE_INTRO_BEATS);
        setBeatIndex(0);
        setTypedChars(0);
        setStageMode('cutscene');
        applyBeatChoreography(MAPLE_INTRO_BEATS[0]);
      } else {
        setActiveBeats([]);
        setStageMode('explore');
        applyBeatChoreography(null);
        pushToast(`🏮 继续赤枫夜行漫步（已收集 ${initialRules.length}/6 条守则）`, 'info', 3000);
      }
    },
    [applyBeatChoreography, clearTimers, pushToast]
  );

  // ---- Launch Grand Moonlit Hundred-Lantern Parade Finale (6/6 Rules Complete!) ----
  const startMoonlitParadeFinale = useCallback(() => {
    const s = liveRef.current;
    if (s.sceneId !== 'moonlit_altar') {
      liveRef.current = createSceneLiveState(MAPLE_SCENES.moonlit_altar, 286, 'right', true);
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
    setTypedChars(0);
    setStageMode('cutscene');
    applyBeatChoreography(MOONLIT_PARADE_FINALE_BEATS[0]);
    koiRef.current?.burst(0.5, 0.34, '#ef4444', { count: 26, speed: 135 });
    koiRef.current?.burst(0.5, 0.32, '#fde047', { count: 20, speed: 115 });
  }, [applyBeatChoreography]);

  const finalizeVictoryEnding = useCallback(() => {
    const { save: updated, isFirstClear } = recordMapleParadeClear();
    setSave(updated);
    if (isFirstClear) {
      addTownHoneyCoins(MAPLE_LOBBY_META.firstClearReward);
      setEarnedFirstClearCoins(MAPLE_LOBBY_META.firstClearReward);
      onCleared?.();
    } else {
      setEarnedFirstClearCoins(0);
    }

    soundEngine.playSecretUnlock();
    koiRef.current?.victoryShower(0.5, 0.44, 44);

    finaleTimerRef.current = window.setTimeout(() => {
      finaleTimerRef.current = null;
      setPhase('ending');
    }, 950);
  }, [onCleared]);

  // ---- Trigger Hotspot (Folklore Rule Inspection or Cast Dialogue) ----
  const startHotspotCutscene = useCallback(
    (hs: MapleHotspotDef) => {
      if (stageModeRef.current !== 'explore') return;
      const s = liveRef.current;
      s.walkTargetX = null;
      s.pendingHotspotId = null;
      s.pendingExitScene = null;
      s.pendingExitFromSide = null;
      s.playerWalking = false;
      s.playerFacing = hs.x >= s.playerX ? 'right' : 'left';
      s.playerHopTimer = 0.26;
      s.playerHopDuration = 0.26;

      if (hs.ruleId === 'heart_lantern_rule') {
        s.mainLanternLit = true;
      }

      koiRef.current?.burst(
        hs.x / MAPLE_W,
        Math.max(0.2, hs.y / MAPLE_H),
        hs.kind === 'folk' ? '#fb923c' : '#ef4444',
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

      let nextRules = sessionRulesRef.current;
      if (finishedHs.ruleId && !nextRules.includes(finishedHs.ruleId)) {
        nextRules = [...nextRules, finishedHs.ruleId];
        setSessionRules(nextRules);
        sessionRulesRef.current = nextRules;
        setSave(recordMapleParadeRule(finishedHs.ruleId));
        const ruleMeta = MAPLE_RULES.find((r) => r.id === finishedHs.ruleId);
        if (ruleMeta) {
          pushToast(
            `🏮 已收录 ${ruleMeta.title} (${nextRules.length}/6)`,
            'rule',
            3600
          );
        }
      }

      if (finishedHs.folkNoteId && !sessionNotesRef.current.includes(finishedHs.folkNoteId)) {
        const nextNotes = [...sessionNotesRef.current, finishedHs.folkNoteId];
        setSessionNotes(nextNotes);
        sessionNotesRef.current = nextNotes;
        setSave(recordMapleParadeNote(finishedHs.folkNoteId));
        const fMeta = MAPLE_FOLK_NOTES.find((f) => f.id === finishedHs.folkNoteId);
        if (fMeta) {
          pushToast(`🦊 已结识同行者：${fMeta.name}（${fMeta.role}）`, 'info', 2800);
        }
      }

      // Check 1: Did we just light the 6th rule (all 6/6 rules gathered)? Launch Moonlit Parade Finale!
      const allSixNow = MAPLE_RULES.every((r) => nextRules.includes(r.id));
      if (allSixNow && finishedHs.ruleId === 'heart_lantern_rule') {
        startMoonlitParadeFinale();
        return;
      }

      // Check 2: Did we just complete all 5 lower-mountain rules? Play Moonlit Altar Unlock sequence!
      const allLowerNow = LOWER_RULE_IDS.every((id) => nextRules.includes(id));
      if (allLowerNow && !altarUnlockPlayed) {
        setAltarUnlockPlayed(true);
        altarUnlockedRef.current = true;
        setCutsceneOrigin('altar_unlock');
        setActiveBeats(ALTAR_UNLOCK_BEATS);
        setBeatIndex(0);
        setTypedChars(0);
        setStageMode('cutscene');
        applyBeatChoreography(ALTAR_UNLOCK_BEATS[0]);
        koiRef.current?.burst(0.84, 0.48, '#fde047', { count: 24, speed: 120 });
        return;
      }

      setStageMode('explore');
      return;
    }

    if (cutsceneOrigin === 'altar_unlock') {
      pushToast('🌕 「五境 · 山顶月见祭坛」已解锁！点击顶部场景栏或经竹林右侧登顶', 'unlock', 4200);
      setStageMode('explore');
      return;
    }

    setStageMode('explore');
  }, [
    activeBeats,
    activeHotspot,
    altarUnlockPlayed,
    applyBeatChoreography,
    beatIndex,
    currentBeat,
    cutsceneOrigin,
    finalizeVictoryEnding,
    fullBeatText.length,
    isTypewriterDone,
    pushToast,
    startMoonlitParadeFinale,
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
          handleExitParade();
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
        s.pendingExitScene = null;
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        s.keyRight = true;
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        s.pendingExitScene = null;
      } else if (e.key === 'e' || e.key === 'E' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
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
  }, [advanceBeat, handleExitParade, showNotebook, startHotspotCutscene]);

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

      // 4. Grand Parade moonlight progression
      if (s.paradeAnimating) {
        s.paradeProgress = Math.min(1, s.paradeProgress + dt * 0.24);
      }

      // 5. Render crisp 1280x720 (640x360 @ 2x) Koi-Density autumn folklore canvas
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(2, 2);
          ctx.imageSmoothingEnabled = false;

          const visibleActors: MapleRenderActor[] = s.actors.filter((a) => a.visible);
          const isPlayerSpeaking =
            stageModeRef.current === 'cutscene' &&
            Boolean(activeBeats[beatIndex] && activeBeats[beatIndex].speakerId === 'player');

          const doors: MapleDoorIndicator[] = sc.exits.map((ex) => {
            const locked = Boolean(ex.requiresLowerRules && !altarUnlockedRef.current);
            return {
              side: ex.side,
              label: ex.label,
              locked,
              highlight: ex.targetScene === 'moonlit_altar' && altarUnlockedRef.current,
            };
          });

          const renderState: MapleRenderState = {
            sceneId: s.sceneId,
            time: tSec,
            playerX: s.playerX,
            facing: s.playerFacing,
            walking: s.playerWalking,
            character,
            playerHopY,
            playerSpeaking: isPlayerSpeaking,
            playerName: playerDisplayName,
            hasRedUmbrella: sessionRulesRef.current.includes('red_umbrella_rule'),
            actors: visibleActors,
            // Hide rule/character beacons during cutscenes so floating speech bubbles stay 100% clean!
            hotspots:
              stageModeRef.current === 'explore'
                ? sc.hotspots.map((h) => ({
                    id: h.id,
                    kind: h.kind,
                    x: h.x - h.w / 2,
                    y: h.y - h.h / 2,
                    w: h.w,
                    h: h.h,
                    emoji: h.emoji,
                    label: h.label,
                    completed: Boolean(
                      (h.ruleId && sessionRulesRef.current.includes(h.ruleId)) ||
                        (h.folkNoteId && sessionNotesRef.current.includes(h.folkNoteId))
                    ),
                  }))
                : [],
            hoveredHotspotId: s.hoveredHotspotId,
            nearbyHotspotId: s.nearbyHotspotId,
            walkTargetX: stageModeRef.current === 'explore' ? s.walkTargetX : null,
            doors: stageModeRef.current === 'explore' ? doors : [],
            altarUnlocked: altarUnlockedRef.current,
            mainLanternLit: s.mainLanternLit,
            stageCue: s.stageCue,
            paradeProgress: s.paradeProgress,
          };

          renderMapleParadeScene(ctx, renderState);
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [activeBeats, beatIndex, character, enterScene, phase, playerDisplayName, startHotspotCutscene]);

  // ---- Canvas Pointer Controls ----
  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * MAPLE_W,
      y: ((e.clientY - rect.top) / rect.height) * MAPLE_H,
    };
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (modalOpenRef.current || stageModeRef.current !== 'explore') {
      liveRef.current.hoveredHotspotId = null;
      return;
    }
    const pt = getCanvasCoords(e);
    if (!pt) return;
    const sc = MAPLE_SCENES[liveRef.current.sceneId];
    const hit = sc.hotspots.find(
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
    const sc = MAPLE_SCENES[s.sceneId];

    // 1. Clicking glowing Moonlit Altar cloud portal in Bamboo Shrine once unlocked?
    if (
      s.sceneId === 'bamboo_fox_shrine' &&
      altarUnlockedRef.current &&
      pt.x >= 520 &&
      pt.x <= 592 &&
      pt.y >= 166 &&
      pt.y <= 264
    ) {
      if (Math.abs(s.playerX - 548) <= 74) {
        enterScene('moonlit_altar', { fromSide: 'right' });
      } else {
        s.walkTargetX = 548;
        s.pendingExitScene = 'moonlit_altar';
        s.pendingExitFromSide = 'right';
        s.pendingHotspotId = null;
      }
      return;
    }

    // 2. Clicking left or right doorway portal?
    for (const ex of sc.exits) {
      const hitLeft = ex.side === 'left' && pt.x <= 58 && pt.y >= 110 && pt.y <= 284;
      const hitRight = ex.side === 'right' && pt.x >= MAPLE_W - 58 && pt.y >= 110 && pt.y <= 284;
      if (hitLeft || hitRight) {
        if (ex.requiresLowerRules && !altarUnlockedRef.current) {
          pushToast('🔒 先在山下四境集齐 5 条红灯笼守则，即可开启山顶月见祭坛！', 'info', 3000);
          return;
        }
        const doorX = ex.side === 'left' ? 68 : 572;
        if (Math.abs(s.playerX - doorX) <= 76) {
          enterScene(ex.targetScene, { fromSide: ex.side });
        } else {
          s.walkTargetX = doorX;
          s.pendingExitScene = ex.targetScene;
          s.pendingExitFromSide = ex.side;
          s.pendingHotspotId = null;
        }
        return;
      }
    }

    // 3. Clicking a folklore rule or character hotspot?
    const hit = sc.hotspots.find(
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
        s.pendingExitScene = null;
      }
      return;
    }

    // 4. Otherwise smoothly walk to clicked floor x-coordinate
    s.walkTargetX = Math.max(58, Math.min(582, pt.x));
    s.pendingHotspotId = null;
    s.pendingExitScene = null;
  };

  // ---- Shared 🏮 红灯笼守则手账 (Folklore Rule Notebook Modal) ----
  const renderNotebookModal = () => {
    if (!showNotebook) return null;
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 backdrop-blur-xs"
        onClick={() => setShowNotebook(false)}
      >
        <div
          className="flex max-h-[calc(100dvh-16px)] w-full max-w-2xl flex-col overflow-hidden rounded-xl border-2 border-red-500/60 bg-[#140b16] text-amber-50 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-red-500/30 bg-[#1f1020] px-3 py-2">
            <div className="flex items-center gap-2">
              <ScrollText className="h-4 w-4 text-red-400" />
              <span className="text-sm font-black tracking-wide text-amber-200">
                🏮 红灯笼守则手账
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowNotebook(false)}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-red-950/80 px-2 py-1 text-xs font-black text-amber-100 hover:bg-red-900"
            >
              <X className="h-3.5 w-3.5" />
              <span>关闭</span>
            </button>
          </div>

          <div className="flex gap-2 border-b border-red-950/80 bg-[#190d1c] px-3 py-1.5 text-xs">
            <button
              type="button"
              onClick={() => setNotebookTab('rules')}
              className={`rounded-md px-3 py-1 font-bold transition ${
                notebookTab === 'rules'
                  ? 'bg-red-500 text-amber-50'
                  : 'bg-slate-900/80 text-slate-300 hover:bg-slate-800'
              }`}
            >
              🏮 红灯笼守则（{sessionRules.length}/{MAPLE_RULES.length}）
            </button>
            <button
              type="button"
              onClick={() => setNotebookTab('folk')}
              className={`rounded-md px-3 py-1 font-bold transition ${
                notebookTab === 'folk'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-slate-900/80 text-slate-300 hover:bg-slate-800'
              }`}
            >
              🦊 秋夜同行者（{sessionNotes.length}/{MAPLE_FOLK_NOTES.length}）
            </button>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto p-3 text-xs">
            {notebookTab === 'rules'
              ? MAPLE_RULES.map((rule) => {
                  const found = sessionRules.includes(rule.id);
                  return (
                    <div
                      key={rule.id}
                      className={`rounded-lg border p-2.5 ${
                        found
                          ? 'border-red-400/55 bg-[#221224]'
                          : 'border-slate-800 bg-slate-950/50 opacity-65'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-black text-amber-200">
                          {found
                            ? `${rule.emoji} ${rule.title}`
                            : `🔒 守则${rule.numeral} · 待寻访`}
                        </span>
                        <span className="rounded bg-red-950/70 px-1.5 py-0.5 text-[10px] text-rose-200">
                          {rule.sceneLabel}
                        </span>
                      </div>
                      {found ? (
                        <>
                          <p className="mt-1 leading-relaxed text-amber-50/90">{rule.summary}</p>
                          <p className="mt-1 rounded bg-red-950/55 px-2 py-1 text-[11px] font-bold text-amber-200">
                            🏮 民俗注记：{rule.folkloreNote}
                          </p>
                        </>
                      ) : (
                        <p className="mt-1 text-slate-500">
                          前往「{rule.sceneLabel}」查看发光的红灯笼守则线索即可收录入手账。
                        </p>
                      )}
                    </div>
                  );
                })
              : MAPLE_FOLK_NOTES.map((f) => {
                  const met = sessionNotes.includes(f.id);
                  return (
                    <div
                      key={f.id}
                      className={`rounded-lg border p-2.5 ${
                        met
                          ? 'border-amber-400/50 bg-[#221224]'
                          : 'border-slate-800 bg-slate-950/50'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-black text-amber-200">
                          🦊 {f.name} · {f.role}
                        </span>
                        <div className="flex items-center gap-1">
                          <span className="rounded bg-amber-950/80 px-1.5 py-0.5 text-[10px] text-amber-200">
                            {f.speciesLabel}
                          </span>
                          <span className="rounded bg-red-950/70 px-1.5 py-0.5 text-[10px] text-rose-200">
                            {f.sceneLabel}
                          </span>
                        </div>
                      </div>
                      <p className="mt-1 text-slate-300">{f.bio}</p>
                      {met ? (
                        <p className="mt-1.5 rounded bg-amber-950/50 px-2 py-1 text-[11px] text-amber-100">
                          💬 秋夜赠言：{f.whisper}
                        </p>
                      ) : (
                        <p className="mt-1 text-[11px] text-slate-500">
                          在「{f.sceneLabel}」与角色交谈即可记录其秋夜赠言。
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
    const savedRuleCount = save.discoveredRules.length;
    return (
      <div className="game-no-select relative flex h-dvh w-screen items-center justify-center overflow-hidden bg-gradient-to-b from-[#130815] via-[#210d1b] to-[#0f0711] p-2 text-amber-50">
        <KoiParticleOverlay ref={koiRef} />

        <div className="max-h-[calc(100dvh-16px)] w-full max-w-3xl overflow-y-auto rounded-2xl border-2 border-red-500/50 bg-[#160b18]/94 p-3.5 shadow-2xl sm:p-5">
          {/* Header with Prominent Top-Left 返回赤枫古镇 Button */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-red-950/80 pb-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleExitParade}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border-2 border-amber-400/80 bg-red-950/90 px-3 py-1.5 text-xs font-black text-amber-100 shadow hover:bg-red-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>返回赤枫古镇</span>
              </button>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-red-400/55 bg-red-950 text-xl">
                🏮
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <h1 className="text-base font-black tracking-wide text-amber-100 sm:text-xl">
                    《{MAPLE_LOBBY_META.title}》
                  </h1>
                  {save.cleared && (
                    <span className="rounded bg-emerald-900/90 px-1.5 py-0.5 text-[10px] font-black text-emerald-200">
                      ✓ 已护送归途
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-rose-200/75">{MAPLE_LOBBY_META.subtitle}</p>
              </div>
            </div>
          </div>

          {/* Spoiler-Free Folklore Premise */}
          <div className="mt-3 rounded-xl border border-red-400/35 bg-gradient-to-r from-[#220e1e] via-[#2c1220] to-amber-950/45 p-3 text-xs leading-relaxed text-amber-50">
            <p>{MAPLE_LOBBY_META.premise}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {MAPLE_LOBBY_META.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-red-400/40 bg-red-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-200"
                >
                  🍁 {tag}
                </span>
              ))}
            </div>
          </div>

          {/* Spoiler-Free 5-Character Furry Folklore Cast Roster */}
          <div className="mt-3">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-rose-200/80">
              <Users className="h-3.5 w-3.5 text-amber-300" />
              <span>赤枫秋夜五位同行者（5 位毛绒民俗角色 · 零剧透介绍）</span>
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {MAPLE_FOLK_NOTES.map((member) => (
                <div
                  key={member.id}
                  className="rounded-lg border border-red-950/90 bg-[#1e0f1f]/90 px-2.5 py-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-amber-200">{member.name}</span>
                    <span className="rounded bg-red-950/90 px-1.5 py-0.5 text-[10px] text-rose-200">
                      {member.role} · {member.speciesLabel}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-rose-100/70">{member.bio}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => startParadeJourney(savedRuleCount >= MAPLE_RULES.length)}
              className="flex items-center justify-center gap-2 rounded-xl border-2 border-amber-300/85 bg-gradient-to-r from-red-500 via-orange-500 to-amber-400 px-4 py-2.5 text-sm font-black text-slate-950 shadow-lg transition hover:brightness-110"
            >
              <Flame className="h-4 w-4" />
              <span>
                {savedRuleCount > 0 && savedRuleCount < MAPLE_RULES.length
                  ? `继续夜行巡游 (${savedRuleCount}/6)`
                  : save.cleared
                    ? '重温赤枫百灯夜行'
                    : '提红灯笼 · 踏入鸟居石阶'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setNotebookTab('rules');
                setShowNotebook(true);
              }}
              className="flex items-center justify-center gap-2 rounded-xl border border-red-400/50 bg-[#231022] px-3 py-2 text-xs font-bold text-amber-200 hover:bg-[#2d152b]"
            >
              <ScrollText className="h-4 w-4" />
              <span>🏮 红灯笼守则手账 ({save.discoveredRules.length}/6)</span>
            </button>
          </div>

          {/* 5 Interconnected Autumn Folklore Scenes Preview Strip */}
          <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-5">
            {MAPLE_SCENE_ORDER.map((sid) => {
              const sc = MAPLE_SCENES[sid];
              return (
                <div
                  key={sid}
                  className="rounded-lg border border-red-950/90 bg-[#1e0f1f]/85 px-2 py-1.5 text-center"
                >
                  <div className="text-[10px] font-bold text-amber-300">{sc.stageTag}</div>
                  <div className="truncate text-[10px] text-rose-100">{sc.name}</div>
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
  // RENDER: MOONLIT HUNDRED-LANTERN PARADE ENDING PHASE
  // ============================================================================
  if (phase === 'ending') {
    return (
      <div className="game-no-select relative flex h-dvh w-screen items-center justify-center overflow-hidden bg-gradient-to-b from-[#1e0b1a] via-[#2c121e] to-[#110814] p-2 text-amber-50">
        <KoiParticleOverlay ref={koiRef} />

        <div className="max-h-[calc(100dvh-16px)] w-full max-w-2xl overflow-y-auto rounded-2xl border-2 border-amber-400/80 bg-gradient-to-b from-[#241022] via-[#1c0d1c] to-[#120814] p-4 shadow-2xl sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-red-950/80 pb-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleExitParade}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border-2 border-amber-400/80 bg-red-950/90 px-3 py-1.5 text-xs font-black text-amber-100 hover:bg-red-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>返回赤枫古镇</span>
              </button>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/65 bg-red-950 text-2xl">
                {MAPLE_ENDING_META.emoji}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-black text-amber-200 sm:text-xl">
                    {MAPLE_ENDING_META.title}
                  </h2>
                  <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950">
                    🏮 {MAPLE_ENDING_META.badge}
                  </span>
                </div>
                <p className="text-xs text-rose-200/85">{MAPLE_ENDING_META.subtitle}</p>
              </div>
            </div>
          </div>

          <div className="mt-3 space-y-2 rounded-xl border border-red-950/80 bg-[#140a16]/85 p-3 text-xs leading-relaxed text-amber-50 sm:text-sm">
            {MAPLE_ENDING_META.epilogue.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            <div className="rounded-lg border border-red-950/80 bg-[#1e0f1f]/90 p-2 text-center">
              <div className="text-[10px] text-rose-200/75">红灯笼守则</div>
              <div className="text-sm font-black text-amber-300">
                {sessionRules.length} / {MAPLE_RULES.length}
              </div>
            </div>
            <div className="rounded-lg border border-red-950/80 bg-[#1e0f1f]/90 p-2 text-center">
              <div className="text-[10px] text-rose-200/75">秋夜同行者</div>
              <div className="text-sm font-black text-orange-300">
                {sessionNotes.length} / {MAPLE_FOLK_NOTES.length}
              </div>
            </div>
            <div className="rounded-lg border border-amber-500/50 bg-amber-950/45 p-2 text-center">
              <div className="text-[10px] text-amber-200">
                {earnedFirstClearCoins > 0 ? '首次通关奖励' : '已领取首通奖励'}
              </div>
              <div className="text-sm font-black text-amber-300">
                {earnedFirstClearCoins > 0
                  ? `+${earnedFirstClearCoins} 🍯`
                  : `✓ ${MAPLE_LOBBY_META.firstClearReward} 🍯`}
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => startParadeJourney(true)}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/55 bg-[#241022] px-3 py-2.5 text-xs font-bold text-amber-200 hover:bg-[#31162e]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              重温赤枫百灯夜行
            </button>
            <button
              type="button"
              onClick={handleExitParade}
              className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-amber-300/85 bg-gradient-to-r from-red-500 via-orange-500 to-amber-400 px-3 py-2.5 text-xs font-black text-slate-950 hover:brightness-105"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              返回赤枫古镇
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
    ? Math.max(18, Math.min(82, (bubbleAnchor.x / MAPLE_W) * 100))
    : 50;
  const bubbleBottomPct = bubbleAnchor
    ? Math.max(36, Math.min(72, ((MAPLE_H - bubbleAnchor.y) / MAPLE_H) * 100 + 8))
    : 64;

  const leftExit = currentScene.exits.find((e) => e.side === 'left') ?? null;
  const rightExit = currentScene.exits.find((e) => e.side === 'right') ?? null;

  return (
    <div className="game-no-select relative flex h-dvh w-screen flex-col overflow-hidden bg-[#0e0712] text-amber-50">
      <KoiParticleOverlay ref={koiRef} />

      {/* SLIM TOP THEATER HUD (Prominent Top-Left 返回赤枫古镇 + Scene Strip + Rule Notebook) */}
      <header className="z-20 flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-red-950/90 bg-[#150a17]/95 px-2.5 py-1.5 text-[11px] sm:px-3 [@media(max-height:460px)]:flex-nowrap [@media(max-height:460px)]:py-1">
        {/* Left: Prominent 返回赤枫古镇 + Current Scene Badge */}
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleExitParade}
            title="返回赤枫古镇"
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-400/80 bg-red-950/90 px-2.5 py-1 font-black text-amber-100 hover:bg-red-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>返回赤枫古镇</span>
          </button>

          <span className="shrink-0 rounded-md border border-red-400/50 bg-red-950/85 px-2 py-0.5 font-black text-rose-100">
            🏮 {currentScene.fullTitle}
          </span>
        </div>

        {/* Center: Quick 5-Scene Interconnected Autumn Trail Strip (Desktop/Tablet) */}
        <div className="hidden items-center gap-1 lg:flex">
          {MAPLE_SCENE_ORDER.map((sid) => {
            const sc = MAPLE_SCENES[sid];
            const locked = Boolean(sc.lockedUntilLowerRules && !altarUnlocked);
            const active = sid === sceneId;
            const sceneRules = MAPLE_RULES.filter((r) => r.sceneId === sid);
            const allSceneRulesFound =
              sceneRules.length > 0 && sceneRules.every((r) => sessionRules.includes(r.id));
            return (
              <button
                key={sid}
                type="button"
                disabled={stageMode === 'cutscene'}
                onClick={() => enterScene(sid)}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold transition ${
                  active
                    ? 'border-amber-400 bg-red-600/30 text-amber-100'
                    : locked
                      ? 'border-slate-800 bg-slate-950/60 text-slate-500'
                      : allSceneRulesFound
                        ? 'border-emerald-500/45 bg-emerald-950/45 text-emerald-200 hover:bg-emerald-900/60'
                        : 'border-red-900/80 bg-[#1f0f21] text-rose-100 hover:border-amber-400/60'
                } disabled:opacity-60`}
                title={locked ? '集齐山下 5 条红灯笼守则解锁山顶月见祭坛' : `前往 ${sc.fullTitle}`}
              >
                {locked ? (
                  <Lock className="h-2.5 w-2.5" />
                ) : allSceneRulesFound ? (
                  <CheckCircle2 className="h-2.5 w-2.5 text-emerald-400" />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
                )}
                <span>{sc.name}</span>
              </button>
            );
          })}
        </div>

        {/* Right: Rule Notebook + Audio Mute + Lobby */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowNotebook(true)}
            className="flex items-center gap-1 rounded-md border border-red-400/65 bg-red-950/80 px-2 py-1 font-bold text-amber-200 hover:bg-red-900/85"
            title="打开红灯笼守则手账 (Tab)"
          >
            <ScrollText className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">守则手账</span>
            <span className="rounded bg-amber-500/25 px-1 text-[10px] font-black">
              {sessionRules.length}/{MAPLE_RULES.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="rounded-md border border-red-900/80 bg-[#1f0f21] p-1 text-amber-100 hover:bg-[#2b152d]"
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
            className="rounded-md border border-red-900/80 bg-[#1f0f21] px-2 py-1 font-bold text-rose-200 hover:bg-[#2b152d]"
          >
            简介
          </button>
        </div>
      </header>

      {/* SLIM AMBIENT / OBJECTIVE STRIP (Zero Stage Overlap) */}
      <div className="shrink-0 border-b border-red-950/75 bg-gradient-to-r from-[#170918] via-[#260f1e] to-[#170918] px-3 py-1 text-center text-[11px] font-bold text-amber-100/90 [@media(max-height:460px)]:py-0.5 [@media(max-height:460px)]:text-[10px]">
        {stageMode === 'cutscene' ? (
          <span>🎬 秋夜剧场演出中 · 点击画面或按 Space 继续</span>
        ) : allSixRulesFound ? (
          <span className="text-amber-200">
            🌕 六条红灯笼守则已全部集齐！点击下方按钮共赏「月见百灯大游行结局」
          </span>
        ) : altarUnlocked && sceneId !== 'moonlit_altar' ? (
          <span className="text-amber-200">
            🏮 山下五条守则已齐！前往「五境 · 山顶月见祭坛」点亮归途主灯吧！
          </span>
        ) : (
          <span>🍁 {currentScene.ambientHint}</span>
        )}
      </div>

      {/* MOBILE / TABLET COMPACT SCENE SWITCHER STRIP */}
      <div className="no-scrollbar flex shrink-0 items-center gap-1 overflow-x-auto border-b border-red-950/60 bg-[#140916]/92 px-2 py-1 lg:hidden">
        {MAPLE_SCENE_ORDER.map((sid) => {
          const sc = MAPLE_SCENES[sid];
          const locked = Boolean(sc.lockedUntilLowerRules && !altarUnlocked);
          const active = sid === sceneId;
          const sceneRules = MAPLE_RULES.filter((r) => r.sceneId === sid);
          const allSceneRulesFound =
            sceneRules.length > 0 && sceneRules.every((r) => sessionRules.includes(r.id));
          return (
            <button
              key={sid}
              type="button"
              disabled={stageMode === 'cutscene'}
              onClick={() => enterScene(sid)}
              className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                active
                  ? 'border-amber-400 bg-red-600/30 text-amber-100'
                  : locked
                    ? 'border-slate-800 bg-slate-950/60 text-slate-500'
                    : allSceneRulesFound
                      ? 'border-emerald-500/45 bg-emerald-950/45 text-emerald-200'
                      : 'border-red-900/80 bg-[#1f0f21] text-rose-100'
              }`}
            >
              {locked ? '🔒' : allSceneRulesFound ? '✓' : '•'} {sc.name}
            </button>
          );
        })}
      </div>

      {/* MAIN 16:9 KOI-DENSITY AUTUMN FOLKLORE STAGE */}
      <main className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#0a050d] px-2 py-1.5">
        <div
          className="relative aspect-video h-auto max-h-full w-[min(100%,calc((100dvh-148px)*16/9))] max-w-full overflow-hidden rounded-xl border-2 border-red-500/40 bg-[#130916] shadow-[0_0_40px_rgba(0,0,0,0.82)]"
          style={{ containerType: 'inline-size' }}
        >
          <canvas
            ref={canvasRef}
            width={MAPLE_W * 2}
            height={MAPLE_H * 2}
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
                  ? 'border-amber-300/80 bg-amber-950/92 text-amber-100'
                  : toast.tone === 'rule'
                    ? 'border-red-400/80 bg-red-950/94 text-amber-100'
                    : 'border-rose-400/60 bg-[#1f0f22]/92 text-rose-100'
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
                      maxWidth: 'min(276px, 48cqw)',
                      minWidth: 'min(148px, 34cqw)',
                    }
              }
            >
              <div
                className={`no-scrollbar max-h-[8.5em] overflow-hidden rounded-xl border-2 px-2.5 py-1.5 shadow-[0_6px_22px_rgba(0,0,0,0.65)] ${
                  isNarratorBeat
                    ? 'border-red-400/75 bg-[#200d1c]/95 text-amber-100'
                    : 'border-[#7c2d12] bg-[#fffbeb]/97 text-[#29170a]'
                }`}
                style={{ fontSize: 'clamp(9px, 1.55cqw, 11.5px)', lineHeight: 1.45 }}
              >
                <div className="mb-0.5 flex items-center justify-between gap-2">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[0.86em] font-black ${
                      isNarratorBeat
                        ? 'bg-red-500/25 text-amber-200'
                        : 'bg-[#7f1d1d] text-[#fef08a]'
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
                <div className="mx-auto -mt-0.5 h-2 w-2 rotate-45 border-r-2 border-b-2 border-[#7c2d12] bg-[#fffbeb]" />
              )}
            </div>
          )}

          {/* OPTIONAL CLASSIC SUBTITLE MODE */}
          {stageMode === 'cutscene' && currentBeat && !bubbleMode && (
            <div
              onClick={advanceBeat}
              className="absolute right-3 bottom-2.5 left-3 z-20 cursor-pointer rounded-xl border-2 border-red-400/75 bg-[#190a18]/94 px-3.5 py-2 shadow-2xl"
            >
              <div className="flex items-center justify-between text-xs font-black text-amber-300">
                <span>{resolvedSpeakerName}</span>
                <span className="text-[10px] text-rose-200/75">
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

      {/* SLIM BOTTOM ACTION BAR (Mobile D-Pad + Portal Buttons + Contextual Inspect) */}
      <footer className="z-20 flex shrink-0 items-center justify-between gap-2 border-t border-red-950/90 bg-[#150a17]/95 px-2.5 py-1.5 text-xs sm:px-4 [@media(max-height:460px)]:py-1">
        {stageMode === 'cutscene' ? (
          <>
            <div className="flex min-w-0 items-center gap-2 text-[11px] font-bold text-amber-200/90">
              <span className="truncate">{resolvedSpeakerName || currentScene.name}</span>
              <span className="shrink-0 text-rose-200/65">
                第 {beatIndex + 1}/{Math.max(1, activeBeats.length)} 句
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setBubbleMode((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-red-900/80 bg-[#1f0f21] px-2.5 py-1 text-[11px] font-bold text-rose-100 hover:border-amber-400/60"
              >
                <MessageCircle className="h-3.5 w-3.5 text-amber-300" />
                <span>{bubbleMode ? '气泡模式' : '字幕模式'}</span>
              </button>
              <button
                type="button"
                onClick={advanceBeat}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-300/80 bg-amber-400 px-3 py-1 text-[11px] font-black text-slate-950 hover:bg-amber-300"
              >
                <span>{isTypewriterDone ? '继续 ▶' : '显示全文'}</span>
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
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-900/80 bg-[#1f0f21] text-amber-100 active:bg-amber-400 active:text-slate-950"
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
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-900/80 bg-[#1f0f21] text-amber-100 active:bg-amber-400 active:text-slate-950"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              {leftExit && (
                <button
                  type="button"
                  onClick={() => enterScene(leftExit.targetScene, { fromSide: 'left' })}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-900/80 bg-[#1f0f21] px-2 py-1 text-[11px] font-bold text-rose-100 hover:border-amber-400/60"
                >
                  <DoorOpen className="h-3.5 w-3.5 text-amber-300" />
                  <span className="hidden sm:inline">← {leftExit.label}</span>
                  <span className="sm:hidden">←</span>
                </button>
              )}

              {rightExit && (
                <button
                  type="button"
                  onClick={() => enterScene(rightExit.targetScene, { fromSide: 'right' })}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold ${
                    rightExit.requiresLowerRules && !altarUnlocked
                      ? 'border-slate-800 bg-slate-950/70 text-slate-500'
                      : 'border-red-900/80 bg-[#1f0f21] text-rose-100 hover:border-amber-400/60'
                  }`}
                >
                  <span className="hidden sm:inline">
                    {rightExit.requiresLowerRules && !altarUnlocked ? '🔒 ' : ''}
                    {rightExit.label} →
                  </span>
                  <span className="sm:hidden">→</span>
                  <DoorOpen className="h-3.5 w-3.5 text-amber-300" />
                </button>
              )}
            </div>

            {/* Right: Contextual Inspect / Altar Unlocked / Moonlit Parade Finale CTA */}
            <div className="flex shrink-0 items-center gap-1.5">
              {nearbyHotspot && (
                <button
                  type="button"
                  onClick={() => startHotspotCutscene(nearbyHotspot)}
                  className={`inline-flex items-center gap-1 rounded-lg border-2 px-3 py-1 text-[11px] font-black text-slate-950 shadow-md ${
                    nearbyHotspot.kind === 'folk'
                      ? 'border-orange-300 bg-orange-300 hover:bg-orange-200'
                      : 'border-amber-300 bg-amber-400 hover:bg-amber-300'
                  }`}
                >
                  <span>{nearbyHotspot.emoji}</span>
                  <span>{nearbyHotspot.label}</span>
                  <span className="hidden font-mono text-[10px] opacity-75 sm:inline">[E]</span>
                </button>
              )}

              {!nearbyHotspot && altarUnlocked && sceneId !== 'moonlit_altar' && !allSixRulesFound && (
                <button
                  type="button"
                  onClick={() => enterScene('moonlit_altar')}
                  className="inline-flex items-center gap-1 rounded-lg border-2 border-amber-300 bg-gradient-to-r from-red-500 via-orange-400 to-amber-300 px-3 py-1 text-[11px] font-black text-slate-950 shadow-md hover:brightness-105"
                >
                  <Compass className="h-3.5 w-3.5" />
                  <span>🌕 登顶山顶月见祭坛 →</span>
                </button>
              )}

              {allSixRulesFound && (
                <button
                  type="button"
                  onClick={startMoonlitParadeFinale}
                  className="inline-flex items-center gap-1 rounded-lg border-2 border-amber-300 bg-gradient-to-r from-red-500 via-amber-400 to-yellow-300 px-3 py-1 text-[11px] font-black text-slate-950 shadow-md hover:brightness-105"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>🌕 月见百灯大游行结局</span>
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
