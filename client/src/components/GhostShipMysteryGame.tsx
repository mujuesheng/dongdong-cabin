import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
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
  COMPASS_VAULT_UNLOCK_BEATS,
  DAWN_DEPARTURE_FINALE_BEATS,
  GHOST_SHIP_CLUES,
  GHOST_SHIP_CREW_RECORDS,
  GHOST_SHIP_DECKS,
  GHOST_SHIP_DECK_ORDER,
  GHOST_SHIP_ENDING_META,
  GHOST_SHIP_INTRO_BEATS,
  GHOST_SHIP_LOBBY_META,
  UPPER_DECK_CLUE_IDS,
  isGhostShipCleared,
  loadGhostShipSave,
  recordGhostShipClear,
  recordGhostShipClue,
  recordGhostShipTestimony,
  type GhostShipClueTag,
  type GhostShipDeckDef,
  type GhostShipDeckId,
  type GhostShipHotspotDef,
  type GhostShipSave,
  type GhostShipSfxCue,
  type GhostShipStageCue,
  type GhostShipStoryBeat,
} from '../lib/ghostShipScript';
import {
  SHIP_FLOOR_Y,
  SHIP_H,
  SHIP_W,
  renderGhostShipDeck,
  type GhostShipHatchIndicator,
  type GhostShipRenderActor,
  type GhostShipRenderState,
} from '../lib/ghostShipRenderer';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';

export { loadGhostShipSave, isGhostShipCleared };

export interface GhostShipMysteryGameProps {
  character: CharacterConfig;
  onExit: () => void;
  onCleared?: () => void;
}

type GamePhase = 'lobby' | 'playing' | 'ending';
type StageMode = 'cutscene' | 'explore';
type CutsceneOrigin = 'intro' | 'hotspot' | 'vault_unlock' | 'finale';

interface LiveShipActorState extends GhostShipRenderActor {
  targetX: number;
  visible: boolean;
  hopTimer: number;
  hopDuration: number;
}

interface LiveShipState {
  deckId: GhostShipDeckId;
  playerX: number;
  playerFacing: 'left' | 'right';
  playerWalking: boolean;
  playerHopTimer: number;
  playerHopDuration: number;
  walkTargetX: number | null;
  pendingHotspotId: string | null;
  pendingExitDeck: GhostShipDeckId | null;
  pendingExitFromSide: 'left' | 'right' | null;
  keyLeft: boolean;
  keyRight: boolean;
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  actors: LiveShipActorState[];
  stageCue: GhostShipStageCue;
  dawnProgress: number;
  dawnAnimating: boolean;
  compassLit: boolean;
}

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'clue' | 'unlock';
}

function buildActorsForDeck(deck: GhostShipDeckDef): LiveShipActorState[] {
  return deck.cast.map((c) => ({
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

function createDeckLiveState(
  deck: GhostShipDeckDef,
  spawnX?: number,
  facing: 'left' | 'right' = 'right',
  compassLit = false
): LiveShipState {
  return {
    deckId: deck.id,
    playerX: spawnX ?? deck.defaultSpawnX,
    playerFacing: facing,
    playerWalking: false,
    playerHopTimer: 0,
    playerHopDuration: 0.3,
    walkTargetX: null,
    pendingHotspotId: null,
    pendingExitDeck: null,
    pendingExitFromSide: null,
    keyLeft: false,
    keyRight: false,
    hoveredHotspotId: null,
    nearbyHotspotId: null,
    actors: buildActorsForDeck(deck),
    stageCue: deck.id === 'quarterdeck' ? 'starlight_sail' : 'none',
    dawnProgress: 0,
    dawnAnimating: false,
    compassLit,
  };
}

function getClueTagBadgeStyle(tag: GhostShipClueTag): string {
  switch (tag) {
    case 'pearl_core':
      return 'border-amber-300/75 bg-amber-900/75 text-amber-100';
    case 'bell':
      return 'border-cyan-300/65 bg-cyan-950/75 text-cyan-200';
    case 'astrolabe':
      return 'border-indigo-400/55 bg-indigo-950/75 text-indigo-200';
    case 'bottle':
      return 'border-rose-400/55 bg-rose-950/75 text-rose-200';
    case 'logbook':
      return 'border-amber-400/50 bg-amber-950/70 text-amber-200';
    case 'helm':
    default:
      return 'border-sky-400/55 bg-sky-950/75 text-sky-200';
  }
}

export function GhostShipMysteryGame({
  character,
  onExit,
  onCleared,
}: GhostShipMysteryGameProps) {
  const [phase, setPhase] = useState<GamePhase>('lobby');
  const [save, setSave] = useState<GhostShipSave>(() => loadGhostShipSave());
  const [deckId, setDeckId] = useState<GhostShipDeckId>('quarterdeck');
  const [stageMode, setStageMode] = useState<StageMode>('cutscene');
  const [bubbleMode, setBubbleMode] = useState(true);

  // Story beat playback state
  const [activeBeats, setActiveBeats] = useState<GhostShipStoryBeat[]>([]);
  const [beatIndex, setBeatIndex] = useState(0);
  const [cutsceneOrigin, setCutsceneOrigin] = useState<CutsceneOrigin>('intro');
  const [activeHotspot, setActiveHotspot] = useState<GhostShipHotspotDef | null>(null);
  const [typedChars, setTypedChars] = useState(0);

  // Session clue & crew testimony tracking (synced with persistent save)
  const [sessionClues, setSessionClues] = useState<string[]>(() => loadGhostShipSave().discoveredClues);
  const [sessionTestimonies, setSessionTestimonies] = useState<string[]>(
    () => loadGhostShipSave().collectedTestimonies
  );
  const [vaultUnlockPlayed, setVaultUnlockPlayed] = useState(false);
  const [nearbyHotspotId, setNearbyHotspotId] = useState<string | null>(null);

  // Pearl Nautical Notebook modal & toasts
  const [showNotebook, setShowNotebook] = useState(false);
  const [notebookTab, setNotebookTab] = useState<'clues' | 'crew'>('clues');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Ending celebration stats
  const [earnedFirstClearCoins, setEarnedFirstClearCoins] = useState(0);

  // Audio state (100% local ./music/ tracks only!)
  const [muted, setMuted] = useState(false);
  const bgmPlayerRef = useRef<StudioAudioPlayer | null>(null);

  // Canvas & animation refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const liveRef = useRef<LiveShipState>(createDeckLiveState(GHOST_SHIP_DECKS.quarterdeck));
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

  const currentDeck = GHOST_SHIP_DECKS[deckId];
  const currentBeat = stageMode === 'cutscene' ? (activeBeats[beatIndex] ?? null) : null;
  const playerDisplayName = character.nickname?.trim() || '星潮旅人';

  const upperCluesFoundCount = useMemo(
    () => UPPER_DECK_CLUE_IDS.filter((id) => sessionClues.includes(id)).length,
    [sessionClues]
  );
  const vaultUnlocked = upperCluesFoundCount >= UPPER_DECK_CLUE_IDS.length;
  const allSixCluesFound = GHOST_SHIP_CLUES.every((c) => sessionClues.includes(c.id));

  const vaultUnlockedRef = useRef(vaultUnlocked);
  vaultUnlockedRef.current = vaultUnlocked;

  const nearbyHotspot = useMemo(
    () =>
      nearbyHotspotId
        ? (currentDeck.hotspots.find((h) => h.id === nearbyHotspotId) ?? null)
        : null,
    [currentDeck, nearbyHotspotId]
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
    (cue?: GhostShipSfxCue) => {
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

  // ---- Audio Player Lifecycle (100% Local ./music/ BGM Only!) ----
  useEffect(() => {
    bgmPlayerRef.current = new StudioAudioPlayer({ volume: 0.25 });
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
      const useSunriseSeaside = deckId === 'compass_vault' || cutsceneOrigin === 'finale';
      player.play(
        useSunriseSeaside
          ? {
              id: 'ghost-ship-pearl-seaside',
              primaryUrl: STUDIO_WORLD_TRACKS.seaside.localPath,
              fallbackUrl: STUDIO_WORLD_TRACKS.train.localPath,
            }
          : {
              id: 'ghost-ship-moonlit-voyage',
              primaryUrl: STUDIO_WORLD_TRACKS.train.localPath,
              fallbackUrl: STUDIO_WORLD_TRACKS.seaside.localPath,
            },
        0.55
      );
    } else {
      player.stop(0.3);
    }
  }, [cutsceneOrigin, deckId, muted, phase]);

  const handleExitShip = useCallback(() => {
    clearTimers();
    bgmPlayerRef.current?.stop(0.18);
    soundEngine.playDoorOpen();
    onExit();
  }, [clearTimers, onExit]);

  // ---- Apply Beat Choreography & Compute Floating Speech Bubble Anchor ----
  const applyBeatChoreography = useCallback(
    (beat: GhostShipStoryBeat | null) => {
      const s = liveRef.current;
      s.stageCue = beat?.stageCue ?? (s.deckId === 'quarterdeck' ? 'starlight_sail' : 'none');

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
        setBubbleAnchor({ x: pxTarget, y: SHIP_FLOOR_Y - 68 });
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

  // ---- Deck Transition ----
  const enterDeck = useCallback(
    (
      nextDeckId: GhostShipDeckId,
      opts: { fromSide?: 'left' | 'right' | null; silent?: boolean } = {}
    ) => {
      const target = GHOST_SHIP_DECKS[nextDeckId];
      if (target.lockedUntilFiveClues && !vaultUnlockedRef.current) {
        pushToast('🔒 请先在上层四座舱室集齐 5 条航海线索，敲响铜铃开启船底祭台！', 'info', 3200);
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

      const coreSeen = sessionCluesRef.current.includes('pearl_compass_core');
      liveRef.current = createDeckLiveState(target, spawnX, facing, coreSeen);
      setDeckId(nextDeckId);
      setNearbyHotspotId(null);
      setActiveHotspot(null);
      setStageMode('explore');
      setActiveBeats([]);
      applyBeatChoreography(null);

      if (!opts.silent) {
        soundEngine.playDoorOpen();
        pushToast(`🏴‍☠️ 步入 ${target.fullTitle}`, 'info', 2400);
      }
    },
    [applyBeatChoreography, pushToast]
  );

  // ---- Start Nautical Story Exploration Run ----
  const startExploration = useCallback(
    (resetSession: boolean) => {
      clearTimers();
      const loaded = loadGhostShipSave();
      setSave(loaded);

      const initialClues = resetSession ? [] : [...loaded.discoveredClues];
      const initialTestimonies = resetSession ? [] : [...loaded.collectedTestimonies];
      setSessionClues(initialClues);
      sessionCluesRef.current = initialClues;
      setSessionTestimonies(initialTestimonies);
      sessionTestimoniesRef.current = initialTestimonies;

      const upperAlreadyDone = UPPER_DECK_CLUE_IDS.every((id) => initialClues.includes(id));
      setVaultUnlockPlayed(upperAlreadyDone);

      liveRef.current = createDeckLiveState(
        GHOST_SHIP_DECKS.quarterdeck,
        GHOST_SHIP_DECKS.quarterdeck.defaultSpawnX,
        'right',
        initialClues.includes('pearl_compass_core')
      );
      setDeckId('quarterdeck');
      setNearbyHotspotId(null);
      setActiveHotspot(null);
      setShowNotebook(false);
      setPhase('playing');

      if (resetSession || initialClues.length === 0) {
        setCutsceneOrigin('intro');
        setActiveBeats(GHOST_SHIP_INTRO_BEATS);
        setBeatIndex(0);
        setTypedChars(0);
        setStageMode('cutscene');
        applyBeatChoreography(GHOST_SHIP_INTRO_BEATS[0]);
      } else {
        setActiveBeats([]);
        setStageMode('explore');
        applyBeatChoreography(null);
        pushToast(`🧭 继续漫游星潮幽灵船（已收录 ${initialClues.length}/6 条航海线索）`, 'info', 3000);
      }
    },
    [applyBeatChoreography, clearTimers, pushToast]
  );

  // ---- Launch Dawn Star-Tide Departure Finale (6/6 Clues Complete!) ----
  const startDawnFinale = useCallback(() => {
    const s = liveRef.current;
    if (s.deckId !== 'compass_vault') {
      liveRef.current = createDeckLiveState(GHOST_SHIP_DECKS.compass_vault, 282, 'right', true);
      setDeckId('compass_vault');
    } else {
      s.compassLit = true;
    }
    liveRef.current.dawnAnimating = true;
    liveRef.current.walkTargetX = null;
    liveRef.current.pendingHotspotId = null;
    liveRef.current.pendingExitDeck = null;

    setActiveHotspot(null);
    setCutsceneOrigin('finale');
    setActiveBeats(DAWN_DEPARTURE_FINALE_BEATS);
    setBeatIndex(0);
    setTypedChars(0);
    setStageMode('cutscene');
    applyBeatChoreography(DAWN_DEPARTURE_FINALE_BEATS[0]);
    koiRef.current?.burst(0.5, 0.35, '#fbbf24', { count: 28, speed: 130 });
  }, [applyBeatChoreography]);

  const finalizeVictoryEnding = useCallback(() => {
    const { save: updated, isFirstClear } = recordGhostShipClear();
    setSave(updated);
    if (isFirstClear) {
      addTownHoneyCoins(GHOST_SHIP_LOBBY_META.firstClearReward);
      setEarnedFirstClearCoins(GHOST_SHIP_LOBBY_META.firstClearReward);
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

  // ---- Trigger Hotspot (Nautical Clue Inspection or Crew Conversation) ----
  const startHotspotCutscene = useCallback(
    (hs: GhostShipHotspotDef) => {
      if (stageModeRef.current !== 'explore') return;
      const s = liveRef.current;
      s.walkTargetX = null;
      s.pendingHotspotId = null;
      s.pendingExitDeck = null;
      s.pendingExitFromSide = null;
      s.playerWalking = false;
      s.playerFacing = hs.x >= s.playerX ? 'right' : 'left';
      s.playerHopTimer = 0.26;
      s.playerHopDuration = 0.26;

      if (hs.clueId === 'pearl_compass_core') {
        s.compassLit = true;
      }

      koiRef.current?.burst(
        hs.x / SHIP_W,
        Math.max(0.2, hs.y / SHIP_H),
        hs.kind === 'crew' ? '#22d3ee' : '#fbbf24',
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
        setSave(recordGhostShipClue(finishedHs.clueId));
        const clueMeta = GHOST_SHIP_CLUES.find((c) => c.id === finishedHs.clueId);
        if (clueMeta) {
          pushToast(
            `🧭 已收录线索 #${clueMeta.index}：${clueMeta.title} (${nextClues.length}/6)`,
            'clue',
            3400
          );
        }
      }

      if (finishedHs.testimonyId && !sessionTestimoniesRef.current.includes(finishedHs.testimonyId)) {
        const nextTestimonies = [...sessionTestimoniesRef.current, finishedHs.testimonyId];
        setSessionTestimonies(nextTestimonies);
        sessionTestimoniesRef.current = nextTestimonies;
        setSave(recordGhostShipTestimony(finishedHs.testimonyId));
        const tMeta = GHOST_SHIP_CREW_RECORDS.find((t) => t.id === finishedHs.testimonyId);
        if (tMeta) {
          pushToast(`💬 已记录船员对话：${tMeta.name}（${tMeta.role}）`, 'info', 2800);
        }
      }

      // Check 1: Collected the 6th clue (Pearl Star-Core)? Launch Dawn Departure Finale!
      const allSixNow = GHOST_SHIP_CLUES.every((c) => nextClues.includes(c.id));
      if (allSixNow && finishedHs.clueId === 'pearl_compass_core') {
        startDawnFinale();
        return;
      }

      // Check 2: Collected all 5 upper-deck clues? Unlock Underwater Compass Vault!
      const allUpperNow = UPPER_DECK_CLUE_IDS.every((id) => nextClues.includes(id));
      if (allUpperNow && !vaultUnlockPlayed) {
        setVaultUnlockPlayed(true);
        vaultUnlockedRef.current = true;
        setCutsceneOrigin('vault_unlock');
        setActiveBeats(COMPASS_VAULT_UNLOCK_BEATS);
        setBeatIndex(0);
        setTypedChars(0);
        setStageMode('cutscene');
        applyBeatChoreography(COMPASS_VAULT_UNLOCK_BEATS[0]);
        koiRef.current?.burst(0.86, 0.52, '#22d3ee', { count: 24, speed: 120 });
        return;
      }

      setStageMode('explore');
      return;
    }

    if (cutsceneOrigin === 'vault_unlock') {
      pushToast('🔑 「甲板五 · 船底珍珠罗盘祭台」已解锁！点击顶部舱室栏或从货舱右侧进入', 'unlock', 4200);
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
    pushToast,
    startDawnFinale,
    vaultUnlockPlayed,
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
          handleExitShip();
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
        s.pendingExitDeck = null;
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        s.keyRight = true;
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        s.pendingExitDeck = null;
      } else if (e.key === 'e' || e.key === 'E' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        const deck = GHOST_SHIP_DECKS[s.deckId];
        if (s.nearbyHotspotId) {
          const hs = deck.hotspots.find((h) => h.id === s.nearbyHotspotId);
          if (hs) {
            startHotspotCutscene(hs);
            return;
          }
        }
        const nextHs = deck.hotspots.find((h) =>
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
  }, [advanceBeat, handleExitShip, showNotebook, startHotspotCutscene]);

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
      const deck = GHOST_SHIP_DECKS[s.deckId];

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
            if (s.pendingExitDeck) {
              const nextD = s.pendingExitDeck;
              const fromS = s.pendingExitFromSide;
              s.pendingExitDeck = null;
              s.pendingExitFromSide = null;
              enterDeck(nextD, { fromSide: fromS });
            } else if (s.pendingHotspotId) {
              const targetHs = deck.hotspots.find((h) => h.id === s.pendingHotspotId);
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

      // 2. Smooth crew actor animations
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
        for (const h of deck.hotspots) {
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

      // 4. Dawn finale light progression
      if (s.dawnAnimating) {
        s.dawnProgress = Math.min(1, s.dawnProgress + dt * 0.24);
      }

      // 5. Render crisp 1280x720 (640x360 @ 2x) moonlit galleon canvas
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(2, 2);
          ctx.imageSmoothingEnabled = false;

          const visibleActors: GhostShipRenderActor[] = s.actors.filter((a) => a.visible);
          const isPlayerSpeaking =
            stageModeRef.current === 'cutscene' &&
            Boolean(activeBeats[beatIndex] && activeBeats[beatIndex].speakerId === 'player');

          const hatches: GhostShipHatchIndicator[] = deck.exits.map((ex) => {
            const locked = Boolean(ex.requiresVaultUnlock && !vaultUnlockedRef.current);
            return {
              side: ex.side,
              label: ex.label,
              locked,
              highlight: ex.targetDeck === 'compass_vault' && vaultUnlockedRef.current,
            };
          });

          const renderState: GhostShipRenderState = {
            deckId: s.deckId,
            time: tSec,
            playerX: s.playerX,
            facing: s.playerFacing,
            walking: s.playerWalking,
            character,
            playerHopY,
            playerSpeaking: isPlayerSpeaking,
            playerName: playerDisplayName,
            actors: visibleActors,
            // Hide clue/crew beacons during active cutscenes so floating speech bubbles stay 100% clean!
            hotspots:
              stageModeRef.current === 'explore'
                ? deck.hotspots.map((h) => ({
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
            hatches: stageModeRef.current === 'explore' ? hatches : [],
            vaultUnlocked: vaultUnlockedRef.current,
            compassLit: s.compassLit,
            stageCue: s.stageCue,
            dawnProgress: s.dawnProgress,
          };

          renderGhostShipDeck(ctx, renderState);
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [activeBeats, beatIndex, character, enterDeck, phase, playerDisplayName, startHotspotCutscene]);

  // ---- Canvas Pointer Controls ----
  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * SHIP_W,
      y: ((e.clientY - rect.top) / rect.height) * SHIP_H,
    };
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (modalOpenRef.current || stageModeRef.current !== 'explore') {
      liveRef.current.hoveredHotspotId = null;
      return;
    }
    const pt = getCanvasCoords(e);
    if (!pt) return;
    const deck = GHOST_SHIP_DECKS[liveRef.current.deckId];
    const hit = deck.hotspots.find(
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
    const deck = GHOST_SHIP_DECKS[s.deckId];

    // 1. Clicking left or right deck hatch?
    for (const ex of deck.exits) {
      const hitLeft = ex.side === 'left' && pt.x <= 58 && pt.y >= 110 && pt.y <= 284;
      const hitRight = ex.side === 'right' && pt.x >= SHIP_W - 62 && pt.y >= 110 && pt.y <= 284;
      if (hitLeft || hitRight) {
        if (ex.requiresVaultUnlock && !vaultUnlockedRef.current) {
          pushToast('🔒 先在上层四座舱室集齐 5 条航海线索，敲响铜铃解锁船底祭台！', 'info', 3000);
          return;
        }
        const hatchX = ex.side === 'left' ? 68 : 572;
        if (Math.abs(s.playerX - hatchX) <= 74) {
          enterDeck(ex.targetDeck, { fromSide: ex.side });
        } else {
          s.walkTargetX = hatchX;
          s.pendingExitDeck = ex.targetDeck;
          s.pendingExitFromSide = ex.side;
          s.pendingHotspotId = null;
        }
        return;
      }
    }

    // 2. Clicking a nautical clue or crewmate hotspot?
    const hit = deck.hotspots.find(
      (h) =>
        pt.x >= h.x - h.w / 2 - 12 &&
        pt.x <= h.x + h.w / 2 + 12 &&
        pt.y >= h.y - h.h / 2 - 24 &&
        pt.y <= h.y + h.h / 2 + 18
    );
    if (hit) {
      const targetX = Math.max(66, Math.min(574, hit.x));
      if (Math.abs(s.playerX - targetX) <= 76) {
        startHotspotCutscene(hit);
      } else {
        s.walkTargetX = targetX;
        s.pendingHotspotId = hit.id;
        s.pendingExitDeck = null;
      }
      return;
    }

    // 3. Otherwise smoothly walk to clicked deck plank x-coordinate
    s.walkTargetX = Math.max(58, Math.min(582, pt.x));
    s.pendingHotspotId = null;
    s.pendingExitDeck = null;
  };

  // ---- Shared 🧭 珍珠航海手账 (Pearl Nautical Clue & Crew Notebook Modal) ----
  const renderNotebookModal = () => {
    if (!showNotebook) return null;
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 backdrop-blur-xs"
        onClick={() => setShowNotebook(false)}
      >
        <div
          className="flex max-h-[calc(100dvh-16px)] w-full max-w-2xl flex-col overflow-hidden rounded-xl border-2 border-cyan-400/60 bg-slate-950 text-cyan-50 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-cyan-400/30 bg-slate-900/95 px-3 py-2">
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4 text-cyan-300" />
              <span className="text-sm font-black tracking-wide text-amber-200">
                🧭 珍珠航海手账
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowNotebook(false)}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/50 bg-cyan-950/75 px-2 py-1 text-xs font-black text-cyan-100 hover:bg-cyan-900"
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
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              🧭 航海线索（{sessionClues.length}/{GHOST_SHIP_CLUES.length}）
            </button>
            <button
              type="button"
              onClick={() => setNotebookTab('crew')}
              className={`rounded-md px-3 py-1 font-bold transition ${
                notebookTab === 'crew'
                  ? 'bg-cyan-400 text-slate-950'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              ⚓ 星潮船员录（{sessionTestimonies.length}/{GHOST_SHIP_CREW_RECORDS.length}）
            </button>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto p-3 text-xs">
            {notebookTab === 'clues'
              ? GHOST_SHIP_CLUES.map((clue) => {
                  const found = sessionClues.includes(clue.id);
                  return (
                    <div
                      key={clue.id}
                      className={`rounded-lg border p-2.5 ${
                        found
                          ? 'border-cyan-400/45 bg-slate-900/90'
                          : 'border-slate-800 bg-slate-900/40 opacity-65'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-black text-amber-200">
                          {found
                            ? `${clue.emoji} 航海线索 #${clue.index} · ${clue.title}`
                            : `🔒 航海线索 #${clue.index} · 待发现`}
                        </span>
                        <div className="flex items-center gap-1">
                          {found && (
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-black ${getClueTagBadgeStyle(clue.tag)}`}
                            >
                              {clue.tagLabel}
                            </span>
                          )}
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                            {clue.deckLabel}
                          </span>
                        </div>
                      </div>
                      {found ? (
                        <>
                          <p className="mt-1.5 rounded border border-slate-700/80 bg-slate-950/75 px-2 py-1 font-bold text-cyan-200">
                            {clue.inscription}
                          </p>
                          <p className="mt-1 leading-relaxed text-slate-200">{clue.summary}</p>
                          <p className="mt-1 rounded bg-amber-950/50 px-2 py-1 text-[11px] font-bold text-amber-200">
                            💡 航海随笔：{clue.voyageNote}
                          </p>
                        </>
                      ) : (
                        <p className="mt-1 text-slate-500">
                          前往「{clue.deckLabel}」点击发光航海线索即可自动收录进手账。
                        </p>
                      )}
                    </div>
                  );
                })
              : GHOST_SHIP_CREW_RECORDS.map((m) => {
                  const heard = sessionTestimonies.includes(m.id);
                  return (
                    <div
                      key={m.id}
                      className={`rounded-lg border p-2.5 ${
                        heard
                          ? 'border-cyan-400/45 bg-slate-900/90'
                          : 'border-slate-800 bg-slate-900/45'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-black text-cyan-200">
                          ⚓ {m.name} · {m.role}
                        </span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                          {m.deckLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-300">{m.bio}</p>
                      {heard ? (
                        <p className="mt-1.5 rounded bg-cyan-950/55 px-2 py-1 text-[11px] text-cyan-100">
                          💬 船员语录：{m.testimony}
                        </p>
                      ) : (
                        <p className="mt-1 text-[11px] text-slate-500">
                          在「{m.deckLabel}」与这位船员对话即可记录其航海感言。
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
  // RENDER: LOBBY PHASE (Spoiler-Free Star-Tide Ghost Ship Briefing)
  // ============================================================================
  if (phase === 'lobby') {
    const savedClueCount = save.discoveredClues.length;
    return (
      <div className="game-no-select relative flex h-dvh w-screen items-center justify-center overflow-hidden bg-gradient-to-b from-[#040a18] via-[#0a1d3a] to-[#040c1a] p-2 text-slate-100">
        <KoiParticleOverlay ref={koiRef} />

        <div className="max-h-[calc(100dvh-16px)] w-full max-w-3xl overflow-y-auto rounded-2xl border-2 border-cyan-400/45 bg-slate-950/92 p-3.5 shadow-2xl sm:p-5">
          {/* Header with Prominent Top-Left 返回珊瑚岛 Button */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleExitShip}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border-2 border-amber-400/75 bg-amber-950/85 px-3 py-1.5 text-xs font-black text-amber-100 shadow hover:bg-amber-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>返回珊瑚岛</span>
              </button>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-400/50 bg-cyan-950 text-xl">
                🏴‍☠️
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <h1 className="text-base font-black tracking-wide text-amber-100 sm:text-xl">
                    《{GHOST_SHIP_LOBBY_META.title}》
                  </h1>
                  {save.cleared && (
                    <span className="rounded bg-emerald-900/90 px-1.5 py-0.5 text-[10px] font-black text-emerald-200">
                      ✓ 已起航通关
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400">{GHOST_SHIP_LOBBY_META.subtitle}</p>
              </div>
            </div>
          </div>

          {/* Spoiler-Free Nautical Mystery Premise */}
          <div className="mt-3 rounded-xl border border-cyan-400/30 bg-gradient-to-r from-slate-900/95 via-[#0c2344] to-teal-950/45 p-3 text-xs leading-relaxed text-slate-100">
            <p>{GHOST_SHIP_LOBBY_META.premise}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {GHOST_SHIP_LOBBY_META.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-cyan-400/35 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold text-cyan-200"
                >
                  ⚓ {tag}
                </span>
              ))}
            </div>
          </div>

          {/* Spoiler-Free 5 Bespoke Furry Crew Roster */}
          <div className="mt-3">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
              <Users className="h-3.5 w-3.5 text-cyan-300" />
              <span>星潮号值守船员（5 位毛绒海员 · 零剧透介绍）</span>
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {GHOST_SHIP_CREW_RECORDS.map((member) => (
                <div
                  key={member.id}
                  className="rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-amber-200">{member.name}</span>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-cyan-200">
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
              onClick={() => startExploration(savedClueCount >= GHOST_SHIP_CLUES.length)}
              className="flex items-center justify-center gap-2 rounded-xl border-2 border-cyan-300/85 bg-gradient-to-r from-cyan-400 via-sky-300 to-amber-300 px-4 py-2.5 text-sm font-black text-slate-950 shadow-lg transition hover:brightness-110"
            >
              <Anchor className="h-4 w-4" />
              <span>
                {savedClueCount > 0 && savedClueCount < GHOST_SHIP_CLUES.length
                  ? `继续漫游星潮号 (${savedClueCount}/6)`
                  : save.cleared
                    ? '重温星潮幽灵船奇旅'
                    : '踏上月光舷梯 · 登船探索'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setNotebookTab('clues');
                setShowNotebook(true);
              }}
              className="flex items-center justify-center gap-2 rounded-xl border border-cyan-400/45 bg-slate-900/90 px-3 py-2 text-xs font-bold text-cyan-200 hover:bg-slate-800"
            >
              <ScrollText className="h-4 w-4" />
              <span>🧭 珍珠航海手账 ({save.discoveredClues.length}/6)</span>
            </button>
          </div>

          {/* 5 Interconnected Galleon Decks Preview Strip */}
          <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-5">
            {GHOST_SHIP_DECK_ORDER.map((did) => {
              const d = GHOST_SHIP_DECKS[did];
              return (
                <div
                  key={did}
                  className="rounded-lg border border-slate-800 bg-slate-900/75 px-2 py-1.5 text-center"
                >
                  <div className="text-[10px] font-bold text-cyan-300">{d.deckTag}</div>
                  <div className="truncate text-[10px] text-slate-200">{d.name}</div>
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
  // RENDER: SUNRISE STAR-TIDE DEPARTURE FINALE PHASE
  // ============================================================================
  if (phase === 'ending') {
    return (
      <div className="game-no-select relative flex h-dvh w-screen items-center justify-center overflow-hidden bg-gradient-to-b from-[#0d1d3a] via-[#262542] to-[#0a1222] p-2 text-slate-100">
        <KoiParticleOverlay ref={koiRef} />

        <div className="max-h-[calc(100dvh-16px)] w-full max-w-2xl overflow-y-auto rounded-2xl border-2 border-amber-400/75 bg-gradient-to-b from-slate-900 via-[#14223d] to-slate-950 p-4 shadow-2xl sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleExitShip}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border-2 border-amber-400/75 bg-amber-950/85 px-3 py-1.5 text-xs font-black text-amber-100 hover:bg-amber-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>返回珊瑚岛</span>
              </button>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/60 bg-slate-900 text-2xl">
                {GHOST_SHIP_ENDING_META.emoji}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-black text-amber-200 sm:text-xl">
                    {GHOST_SHIP_ENDING_META.title}
                  </h2>
                  <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950">
                    🏅 {GHOST_SHIP_ENDING_META.badge}
                  </span>
                </div>
                <p className="text-xs text-slate-300">{GHOST_SHIP_ENDING_META.subtitle}</p>
              </div>
            </div>
          </div>

          <div className="mt-3 space-y-2 rounded-xl border border-slate-800 bg-slate-950/75 p-3 text-xs leading-relaxed text-amber-50 sm:text-sm">
            {GHOST_SHIP_ENDING_META.epilogue.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-2 text-center">
              <div className="text-[10px] text-slate-400">珍珠航海线索</div>
              <div className="text-sm font-black text-amber-300">
                {sessionClues.length} / {GHOST_SHIP_CLUES.length}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-2 text-center">
              <div className="text-[10px] text-slate-400">星潮船员对话</div>
              <div className="text-sm font-black text-cyan-300">
                {sessionTestimonies.length} / {GHOST_SHIP_CREW_RECORDS.length}
              </div>
            </div>
            <div className="rounded-lg border border-amber-500/45 bg-amber-950/45 p-2 text-center">
              <div className="text-[10px] text-amber-200">
                {earnedFirstClearCoins > 0 ? '首次通关奖励' : '已领取首通奖励'}
              </div>
              <div className="text-sm font-black text-amber-300">
                {earnedFirstClearCoins > 0 ? `+${earnedFirstClearCoins} 🍯` : '✓ 200 🍯'}
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => startExploration(true)}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-cyan-400/55 bg-slate-900 px-3 py-2.5 text-xs font-bold text-cyan-200 hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              重温星潮幽灵船航程
            </button>
            <button
              type="button"
              onClick={handleExitShip}
              className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-amber-400/80 bg-gradient-to-r from-amber-400 to-yellow-300 px-3 py-2.5 text-xs font-black text-slate-950 hover:brightness-105"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              返回珊瑚珍珠岛
            </button>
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

  const bubbleLeftPct = bubbleAnchor
    ? Math.max(18, Math.min(82, (bubbleAnchor.x / SHIP_W) * 100))
    : 50;
  const bubbleBottomPct = bubbleAnchor
    ? Math.max(36, Math.min(72, ((SHIP_H - bubbleAnchor.y) / SHIP_H) * 100 + 8))
    : 64;

  const leftExit = currentDeck.exits.find((e) => e.side === 'left') ?? null;
  const rightExit = currentDeck.exits.find((e) => e.side === 'right') ?? null;

  return (
    <div className="game-no-select relative flex h-dvh w-screen flex-col overflow-hidden bg-[#040914] text-slate-100">
      <KoiParticleOverlay ref={koiRef} />

      {/* SLIM TOP THEATER HUD (Prominent Top-Left 返回珊瑚岛 + 5-Deck Navigator + Notebook) */}
      <header className="z-20 flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-slate-800/90 bg-slate-950/95 px-2.5 py-1.5 text-[11px] sm:px-3 [@media(max-height:460px)]:flex-nowrap [@media(max-height:460px)]:py-1">
        {/* Left: Prominent 返回珊瑚岛 + Current Deck Badge */}
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleExitShip}
            title="离开星潮幽灵船并返回珊瑚珍珠岛"
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-400/75 bg-amber-950/85 px-2.5 py-1 font-black text-amber-100 hover:bg-amber-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>返回珊瑚岛</span>
          </button>

          <span className="shrink-0 rounded-md border border-cyan-400/45 bg-cyan-950/85 px-2 py-0.5 font-black text-cyan-100">
            🏴‍☠️ {currentDeck.fullTitle}
          </span>
        </div>

        {/* Center: Quick 5-Deck Galleon Navigator Strip (Desktop/Tablet) */}
        <div className="hidden items-center gap-1 lg:flex">
          {GHOST_SHIP_DECK_ORDER.map((did) => {
            const d = GHOST_SHIP_DECKS[did];
            const locked = Boolean(d.lockedUntilFiveClues && !vaultUnlocked);
            const active = did === deckId;
            const deckClues = GHOST_SHIP_CLUES.filter((c) => c.deckId === did);
            const allDeckCluesFound =
              deckClues.length > 0 && deckClues.every((c) => sessionClues.includes(c.id));
            return (
              <button
                key={did}
                type="button"
                disabled={stageMode === 'cutscene'}
                onClick={() => enterDeck(did)}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold transition ${
                  active
                    ? 'border-cyan-300 bg-cyan-500/20 text-cyan-100'
                    : locked
                      ? 'border-slate-800 bg-slate-900/50 text-slate-500'
                      : allDeckCluesFound
                        ? 'border-emerald-500/40 bg-emerald-950/45 text-emerald-200 hover:bg-emerald-900/60'
                        : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-cyan-400/50'
                } disabled:opacity-60`}
                title={locked ? '集齐 5 条上层航海线索解锁船底珍珠罗盘祭台' : `前往 ${d.fullTitle}`}
              >
                {locked ? (
                  <Lock className="h-2.5 w-2.5" />
                ) : allDeckCluesFound ? (
                  <CheckCircle2 className="h-2.5 w-2.5 text-emerald-400" />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                )}
                <span>{d.name}</span>
              </button>
            );
          })}
        </div>

        {/* Right: Pearl Nautical Notebook + Audio Mute + Lobby */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowNotebook(true)}
            className="flex items-center gap-1 rounded-md border border-amber-400/60 bg-amber-950/75 px-2 py-1 font-bold text-amber-200 hover:bg-amber-900/80"
            title="打开珍珠航海手账 (Tab)"
          >
            <Compass className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">珍珠手账</span>
            <span className="rounded bg-amber-500/25 px-1 text-[10px] font-black">
              {sessionClues.length}/{GHOST_SHIP_CLUES.length}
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
      <div className="shrink-0 border-b border-slate-800/75 bg-gradient-to-r from-[#081326] via-[#0e2240] to-[#081326] px-3 py-1 text-center text-[11px] font-bold text-cyan-100/90 [@media(max-height:460px)]:py-0.5 [@media(max-height:460px)]:text-[10px]">
        {stageMode === 'cutscene' ? (
          <span>🎬 星潮剧场对话中 · 点击画面或按 Space 继续</span>
        ) : allSixCluesFound ? (
          <span className="text-amber-200">
            🌅 六条航海线索已全数合璧！点击下方按钮迎接「破晓星潮起航大结局」
          </span>
        ) : vaultUnlocked && deckId !== 'compass_vault' ? (
          <span className="text-emerald-200">
            🔑 上层五条线索已集齐！前往「甲板五 · 船底珍珠罗盘祭台」拜访银海豹守护灵汐月吧！
          </span>
        ) : (
          <span>🧭 {currentDeck.ambientHint}</span>
        )}
      </div>

      {/* MOBILE / TABLET COMPACT DECK SWITCHER STRIP */}
      <div className="no-scrollbar flex shrink-0 items-center gap-1 overflow-x-auto border-b border-slate-800/60 bg-slate-950/90 px-2 py-1 lg:hidden">
        {GHOST_SHIP_DECK_ORDER.map((did) => {
          const d = GHOST_SHIP_DECKS[did];
          const locked = Boolean(d.lockedUntilFiveClues && !vaultUnlocked);
          const active = did === deckId;
          const deckClues = GHOST_SHIP_CLUES.filter((c) => c.deckId === did);
          const allDeckCluesFound =
            deckClues.length > 0 && deckClues.every((c) => sessionClues.includes(c.id));
          return (
            <button
              key={did}
              type="button"
              disabled={stageMode === 'cutscene'}
              onClick={() => enterDeck(did)}
              className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                active
                  ? 'border-cyan-300 bg-cyan-500/20 text-cyan-100'
                  : locked
                    ? 'border-slate-800 bg-slate-900/50 text-slate-500'
                    : allDeckCluesFound
                      ? 'border-emerald-500/40 bg-emerald-950/45 text-emerald-200'
                      : 'border-slate-700 bg-slate-900 text-slate-200'
              }`}
            >
              {locked ? '🔒' : allDeckCluesFound ? '✓' : '•'} {d.name}
            </button>
          );
        })}
      </div>

      {/* MAIN 16:9 MOONLIT GALLEON PIXEL THEATER STAGE */}
      <main className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#040812] px-2 py-1.5">
        <div
          className="relative aspect-video h-auto max-h-full w-[min(100%,calc((100dvh-148px)*16/9))] max-w-full overflow-hidden rounded-xl border-2 border-cyan-400/35 bg-slate-950 shadow-[0_0_40px_rgba(0,0,0,0.8)]"
          style={{ containerType: 'inline-size' }}
        >
          <canvas
            ref={canvasRef}
            width={SHIP_W * 2}
            height={SHIP_H * 2}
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
                    : 'border-cyan-400/60 bg-slate-950/90 text-cyan-100'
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
                    ? 'border-cyan-400/70 bg-[#0b1b36]/95 text-cyan-100'
                    : 'border-[#164e63] bg-[#f8fafc]/97 text-[#0f172a]'
                }`}
                style={{ fontSize: 'clamp(9px, 1.55cqw, 11.5px)', lineHeight: 1.45 }}
              >
                <div className="mb-0.5 flex items-center justify-between gap-2">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[0.86em] font-black ${
                      isNarratorBeat
                        ? 'bg-cyan-500/20 text-cyan-200'
                        : 'bg-[#164e63] text-[#a5f3fc]'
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
                <div className="mx-auto -mt-0.5 h-2 w-2 rotate-45 border-r-2 border-b-2 border-[#164e63] bg-[#f8fafc]" />
              )}
            </div>
          )}

          {/* OPTIONAL CLASSIC SUBTITLE MODE */}
          {stageMode === 'cutscene' && currentBeat && !bubbleMode && (
            <div
              onClick={advanceBeat}
              className="absolute right-3 bottom-2.5 left-3 z-20 cursor-pointer rounded-xl border-2 border-cyan-400/70 bg-slate-950/92 px-3.5 py-2 shadow-2xl"
            >
              <div className="flex items-center justify-between text-xs font-black text-cyan-300">
                <span>{resolvedSpeakerName}</span>
                <span className="text-[10px] text-slate-400">
                  {beatIndex + 1}/{activeBeats.length} · 点击继续 ▼
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed font-bold text-slate-50 sm:text-sm">
                {typedText}
              </p>
            </div>
          )}
        </div>
      </main>

      {/* SLIM BOTTOM ACTION BAR (Mobile D-Pad + Cabin Hatch Buttons + Contextual Inspect) */}
      <footer className="z-20 flex shrink-0 items-center justify-between gap-2 border-t border-slate-800/90 bg-slate-950/95 px-2.5 py-1.5 text-xs sm:px-4 [@media(max-height:460px)]:py-1">
        {stageMode === 'cutscene' ? (
          <>
            <div className="flex min-w-0 items-center gap-2 text-[11px] font-bold text-cyan-200/90">
              <span className="truncate">{resolvedSpeakerName || currentDeck.name}</span>
              <span className="shrink-0 text-slate-400">
                第 {beatIndex + 1}/{Math.max(1, activeBeats.length)} 句
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setBubbleMode((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:border-cyan-400/60"
              >
                <MessageCircle className="h-3.5 w-3.5 text-cyan-300" />
                <span>{bubbleMode ? '气泡模式' : '字幕模式'}</span>
              </button>
              <button
                type="button"
                onClick={advanceBeat}
                className="inline-flex items-center gap-1 rounded-lg border border-cyan-300/80 bg-cyan-400 px-3 py-1 text-[11px] font-black text-slate-950 hover:bg-cyan-300"
              >
                <span>{isTypewriterDone ? '继续 ▶' : '显示全文'}</span>
                <span className="hidden font-mono text-[10px] opacity-75 sm:inline">[Space]</span>
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Left: Touch Walk D-Pad + Left/Right Cabin Hatch Transitions */}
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
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 active:bg-cyan-400 active:text-slate-950"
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
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 active:bg-cyan-400 active:text-slate-950"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              {leftExit && (
                <button
                  type="button"
                  onClick={() => enterDeck(leftExit.targetDeck, { fromSide: 'left' })}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-bold text-slate-200 hover:border-cyan-400/60"
                >
                  <DoorOpen className="h-3.5 w-3.5 text-cyan-300" />
                  <span className="hidden sm:inline">← {leftExit.label}</span>
                  <span className="sm:hidden">←</span>
                </button>
              )}

              {rightExit && (
                <button
                  type="button"
                  onClick={() => enterDeck(rightExit.targetDeck, { fromSide: 'right' })}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold ${
                    rightExit.requiresVaultUnlock && !vaultUnlocked
                      ? 'border-slate-800 bg-slate-900/60 text-slate-500'
                      : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-cyan-400/60'
                  }`}
                >
                  <span className="hidden sm:inline">
                    {rightExit.requiresVaultUnlock && !vaultUnlocked ? '🔒 ' : ''}
                    {rightExit.label} →
                  </span>
                  <span className="sm:hidden">→</span>
                  <DoorOpen className="h-3.5 w-3.5 text-cyan-300" />
                </button>
              )}
            </div>

            {/* Right: Contextual Inspect / Vault Unlock / Dawn Departure Finale CTA */}
            <div className="flex shrink-0 items-center gap-1.5">
              {nearbyHotspot && (
                <button
                  type="button"
                  onClick={() => startHotspotCutscene(nearbyHotspot)}
                  className={`inline-flex items-center gap-1 rounded-lg border-2 px-3 py-1 text-[11px] font-black text-slate-950 shadow-md ${
                    nearbyHotspot.kind === 'crew'
                      ? 'border-cyan-300 bg-cyan-300 hover:bg-cyan-200'
                      : 'border-amber-300 bg-amber-400 hover:bg-amber-300'
                  }`}
                >
                  <span>{nearbyHotspot.emoji}</span>
                  <span>{nearbyHotspot.label}</span>
                  <span className="hidden font-mono text-[10px] opacity-75 sm:inline">[E]</span>
                </button>
              )}

              {!nearbyHotspot && vaultUnlocked && deckId !== 'compass_vault' && !allSixCluesFound && (
                <button
                  type="button"
                  onClick={() => enterDeck('compass_vault')}
                  className="inline-flex items-center gap-1 rounded-lg border-2 border-cyan-300 bg-gradient-to-r from-cyan-400 to-teal-300 px-3 py-1 text-[11px] font-black text-slate-950 shadow-md hover:brightness-105"
                >
                  <Compass className="h-3.5 w-3.5" />
                  <span>🔑 进入船底珍珠罗盘祭台 →</span>
                </button>
              )}

              {allSixCluesFound && (
                <button
                  type="button"
                  onClick={startDawnFinale}
                  className="inline-flex items-center gap-1 rounded-lg border-2 border-amber-300 bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-300 px-3 py-1 text-[11px] font-black text-slate-950 shadow-md hover:brightness-105"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>🌅 破晓星潮起航大结局</span>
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
