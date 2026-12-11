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
import { addTownHoneyCoins } from '../lib/townEconomy';
import { soundEngine } from '../lib/sound';
import { StudioAudioPlayer } from '../lib/studioAudioPlayer';
import { STUDIO_WORLD_TRACKS } from '../lib/studioMusicCatalog';
import {
  OUTER_ZOO_CLUE_IDS,
  STAFF_ARCHIVE_UNLOCK_BEATS,
  SUNRISE_TRUTH_FINALE_BEATS,
  ZOO_CLUES,
  ZOO_ENDING_META,
  ZOO_INTRO_BEATS,
  ZOO_LOBBY_META,
  ZOO_STAFF_RECORDS,
  ZOO_ZONES,
  ZOO_ZONE_ORDER,
  isMidnightZooCleared,
  loadMidnightZooSave,
  recordMidnightZooClear,
  recordMidnightZooClue,
  recordMidnightZooTestimony,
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
  ZOO_W,
  renderMidnightZooZone,
  type ZooGateIndicator,
  type ZooRenderActor,
  type ZooRenderState,
} from '../lib/midnightZooRenderer';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';

export { loadMidnightZooSave, isMidnightZooCleared };

export interface MidnightZooGameProps {
  character: CharacterConfig;
  onExit: () => void;
  onCleared?: () => void;
}

type GamePhase = 'lobby' | 'playing' | 'ending';
type StageMode = 'cutscene' | 'explore';
type CutsceneOrigin = 'intro' | 'hotspot' | 'staff_unlock' | 'finale';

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
}

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'clue' | 'unlock';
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
  projectorLit = false
): LiveZooState {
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
  };
}

function getVerdictBadgeStyle(verdict: ZooRuleVerdict): string {
  switch (verdict) {
    case 'tampered':
      return 'border-rose-400/50 bg-rose-950/70 text-rose-200';
    case 'verified':
      return 'border-emerald-400/50 bg-emerald-950/70 text-emerald-200';
    case 'secret_key':
      return 'border-sky-400/50 bg-sky-950/70 text-sky-200';
    case 'truth_file':
      return 'border-amber-300/70 bg-amber-900/70 text-amber-100';
    case 'half_true':
    default:
      return 'border-amber-400/50 bg-amber-950/70 text-amber-200';
  }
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

  // Rule Notebook modal & toasts
  const [showNotebook, setShowNotebook] = useState(false);
  const [notebookTab, setNotebookTab] = useState<'rules' | 'staff'>('rules');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Ending celebration stats
  const [earnedFirstClearCoins, setEarnedFirstClearCoins] = useState(0);

  // Audio state
  const [muted, setMuted] = useState(false);
  const bgmPlayerRef = useRef<StudioAudioPlayer | null>(null);

  // Canvas & animation refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const liveRef = useRef<LiveZooState>(createZoneLiveState(ZOO_ZONES.gate_plaza));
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

  const currentZone = ZOO_ZONES[zoneId];
  const currentBeat = stageMode === 'cutscene' ? (activeBeats[beatIndex] ?? null) : null;
  const playerDisplayName = character.nickname?.trim() || '午夜游客';

  const outerCluesFoundCount = useMemo(
    () => OUTER_ZOO_CLUE_IDS.filter((id) => sessionClues.includes(id)).length,
    [sessionClues]
  );
  const staffRoomUnlocked = outerCluesFoundCount >= OUTER_ZOO_CLUE_IDS.length;
  const allSixCluesFound = ZOO_CLUES.every((c) => sessionClues.includes(c.id));

  const staffRoomUnlockedRef = useRef(staffRoomUnlocked);
  staffRoomUnlockedRef.current = staffRoomUnlocked;

  const nearbyHotspot = useMemo(
    () =>
      nearbyHotspotId
        ? (currentZone.hotspots.find((h) => h.id === nearbyHotspotId) ?? null)
        : null,
    [currentZone, nearbyHotspotId]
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
    (cue?: ZooSfxCue) => {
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

  // ---- Audio Player Lifecycle (Moonlight Hall with local offline fallback) ----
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
    }
  }, [muted, phase]);

  const handleExitZoo = useCallback(() => {
    clearTimers();
    bgmPlayerRef.current?.stop(0.18);
    soundEngine.playDoorOpen();
    onExit();
  }, [clearTimers, onExit]);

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

      if (beat.speakerId === 'player') {
        const pxTarget = s.walkTargetX ?? s.playerX;
        setBubbleAnchor({ x: pxTarget, y: ZOO_FLOOR_Y - 68 });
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

  // ---- Zone Transition ----
  const enterZone = useCallback(
    (
      nextZoneId: ZooZoneId,
      opts: { fromSide?: 'left' | 'right' | null; silent?: boolean } = {}
    ) => {
      const target = ZOO_ZONES[nextZoneId];
      if (target.lockedUntilFiveClues && !staffRoomUnlockedRef.current) {
        pushToast('🔒 请先在前四座园区集齐 5 条守则线索，解开 0404 值班屋门禁！', 'info', 3200);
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
      liveRef.current = createZoneLiveState(target, spawnX, facing, reelSeen);
      setZoneId(nextZoneId);
      setNearbyHotspotId(null);
      setActiveHotspot(null);
      setStageMode('explore');
      setActiveBeats([]);
      applyBeatChoreography(null);

      if (!opts.silent) {
        soundEngine.playDoorOpen();
        pushToast(`🌙 步入 ${target.fullTitle}`, 'info', 2400);
      }
    },
    [applyBeatChoreography, pushToast]
  );

  // ---- Start Story Exploration Run ----
  const startExploration = useCallback(
    (resetSession: boolean) => {
      clearTimers();
      const loaded = loadMidnightZooSave();
      setSave(loaded);

      const initialClues = resetSession ? [] : [...loaded.discoveredClues];
      const initialTestimonies = resetSession ? [] : [...loaded.collectedTestimonies];
      setSessionClues(initialClues);
      sessionCluesRef.current = initialClues;
      setSessionTestimonies(initialTestimonies);
      sessionTestimoniesRef.current = initialTestimonies;

      const outerAlreadyDone = OUTER_ZOO_CLUE_IDS.every((id) => initialClues.includes(id));
      setStaffUnlockPlayed(outerAlreadyDone);

      liveRef.current = createZoneLiveState(
        ZOO_ZONES.gate_plaza,
        ZOO_ZONES.gate_plaza.defaultSpawnX,
        'right',
        initialClues.includes('midnight_projector_reel')
      );
      setZoneId('gate_plaza');
      setNearbyHotspotId(null);
      setActiveHotspot(null);
      setShowNotebook(false);
      setPhase('playing');

      if (resetSession || initialClues.length === 0) {
        setCutsceneOrigin('intro');
        setActiveBeats(ZOO_INTRO_BEATS);
        setBeatIndex(0);
        setTypedChars(0);
        setStageMode('cutscene');
        applyBeatChoreography(ZOO_INTRO_BEATS[0]);
      } else {
        setActiveBeats([]);
        setStageMode('explore');
        applyBeatChoreography(null);
        pushToast(`🦁 继续漫游 404 午夜动物园（已收录 ${initialClues.length}/6 条守则）`, 'info', 3000);
      }
    },
    [applyBeatChoreography, clearTimers, pushToast]
  );

  // ---- Launch Sunrise Opening Truth Finale (6/6 Clues Complete!) ----
  const startSunriseFinale = useCallback(() => {
    const s = liveRef.current;
    if (s.zoneId !== 'staff_archive') {
      liveRef.current = createZoneLiveState(ZOO_ZONES.staff_archive, 286, 'right', true);
      setZoneId('staff_archive');
    } else {
      s.projectorLit = true;
    }
    liveRef.current.dawnAnimating = true;
    liveRef.current.walkTargetX = null;
    liveRef.current.pendingHotspotId = null;
    liveRef.current.pendingExitZone = null;

    setActiveHotspot(null);
    setCutsceneOrigin('finale');
    setActiveBeats(SUNRISE_TRUTH_FINALE_BEATS);
    setBeatIndex(0);
    setTypedChars(0);
    setStageMode('cutscene');
    applyBeatChoreography(SUNRISE_TRUTH_FINALE_BEATS[0]);
    koiRef.current?.burst(0.5, 0.35, '#fbbf24', { count: 26, speed: 130 });
  }, [applyBeatChoreography]);

  const finalizeVictoryEnding = useCallback(() => {
    const { save: updated, isFirstClear } = recordMidnightZooClear();
    setSave(updated);
    if (isFirstClear) {
      addTownHoneyCoins(ZOO_LOBBY_META.firstClearReward);
      setEarnedFirstClearCoins(ZOO_LOBBY_META.firstClearReward);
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

  // ---- Trigger Hotspot (Rule Clue Inspection or Staff Conversation) ----
  const startHotspotCutscene = useCallback(
    (hs: ZooHotspotDef) => {
      if (stageModeRef.current !== 'explore') return;
      const s = liveRef.current;
      s.walkTargetX = null;
      s.pendingHotspotId = null;
      s.pendingExitZone = null;
      s.pendingExitFromSide = null;
      s.playerWalking = false;
      s.playerFacing = hs.x >= s.playerX ? 'right' : 'left';
      s.playerHopTimer = 0.26;
      s.playerHopDuration = 0.26;

      if (hs.clueId === 'midnight_projector_reel') {
        s.projectorLit = true;
      }

      koiRef.current?.burst(
        hs.x / ZOO_W,
        Math.max(0.2, hs.y / ZOO_H),
        hs.kind === 'staff' ? '#38bdf8' : '#fbbf24',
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
        setSave(recordMidnightZooClue(finishedHs.clueId));
        const clueMeta = ZOO_CLUES.find((c) => c.id === finishedHs.clueId);
        if (clueMeta) {
          pushToast(
            `🦁 已收录守则 #${clueMeta.index}：${clueMeta.title} (${nextClues.length}/6)`,
            'clue',
            3400
          );
        }
      }

      if (finishedHs.testimonyId && !sessionTestimoniesRef.current.includes(finishedHs.testimonyId)) {
        const nextTestimonies = [...sessionTestimoniesRef.current, finishedHs.testimonyId];
        setSessionTestimonies(nextTestimonies);
        sessionTestimoniesRef.current = nextTestimonies;
        setSave(recordMidnightZooTestimony(finishedHs.testimonyId));
        const tMeta = ZOO_STAFF_RECORDS.find((t) => t.id === finishedHs.testimonyId);
        if (tMeta) {
          pushToast(`💬 已记录职员对话：${tMeta.name}（${tMeta.role}）`, 'info', 2800);
        }
      }

      // Check 1: Collected the 6th clue (Projector Reel)? Launch Sunrise Opening Truth Finale!
      const allSixNow = ZOO_CLUES.every((c) => nextClues.includes(c.id));
      if (allSixNow && finishedHs.clueId === 'midnight_projector_reel') {
        startSunriseFinale();
        return;
      }

      // Check 2: Collected all 5 outer zoo clues? Unlock Staff Room!
      const allOuterNow = OUTER_ZOO_CLUE_IDS.every((id) => nextClues.includes(id));
      if (allOuterNow && !staffUnlockPlayed) {
        setStaffUnlockPlayed(true);
        staffRoomUnlockedRef.current = true;
        setCutsceneOrigin('staff_unlock');
        setActiveBeats(STAFF_ARCHIVE_UNLOCK_BEATS);
        setBeatIndex(0);
        setTypedChars(0);
        setStageMode('cutscene');
        applyBeatChoreography(STAFF_ARCHIVE_UNLOCK_BEATS[0]);
        koiRef.current?.burst(0.86, 0.52, '#34d399', { count: 24, speed: 120 });
        return;
      }

      setStageMode('explore');
      return;
    }

    if (cutsceneOrigin === 'staff_unlock') {
      pushToast('🔑 「五区 · 员工值班真相屋」门禁已开！点击顶部园区栏或从白狮广场右侧进入', 'unlock', 4200);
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
    staffUnlockPlayed,
    startSunriseFinale,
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
          handleExitZoo();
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
        s.pendingExitZone = null;
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        s.keyRight = true;
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        s.pendingExitZone = null;
      } else if (e.key === 'e' || e.key === 'E' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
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
  }, [advanceBeat, handleExitZoo, showNotebook, startHotspotCutscene]);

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
      const zone = ZOO_ZONES[s.zoneId];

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
        let bestDist = 76;
        for (const h of zone.hotspots) {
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

      // 4. Sunrise finale light progression
      if (s.dawnAnimating) {
        s.dawnProgress = Math.min(1, s.dawnProgress + dt * 0.24);
      }

      // 5. Render crisp 1280x720 (640x360 @ 2x) midnight zoo canvas
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(2, 2);
          ctx.imageSmoothingEnabled = false;

          const visibleActors: ZooRenderActor[] = s.actors.filter((a) => a.visible);
          const isPlayerSpeaking =
            stageModeRef.current === 'cutscene' &&
            Boolean(activeBeats[beatIndex] && activeBeats[beatIndex].speakerId === 'player');

          const gates: ZooGateIndicator[] = zone.exits.map((ex) => {
            const locked = Boolean(ex.requiresStaffUnlock && !staffRoomUnlockedRef.current);
            return {
              side: ex.side,
              label: ex.label,
              locked,
              highlight: ex.targetZone === 'staff_archive' && staffRoomUnlockedRef.current,
            };
          });

          const renderState: ZooRenderState = {
            zoneId: s.zoneId,
            time: tSec,
            playerX: s.playerX,
            facing: s.playerFacing,
            walking: s.playerWalking,
            character,
            playerHopY,
            playerSpeaking: isPlayerSpeaking,
            playerName: playerDisplayName,
            actors: visibleActors,
            // Hide clue/staff beacons during active cutscenes so floating speech bubbles stay 100% clean!
            hotspots:
              stageModeRef.current === 'explore'
                ? zone.hotspots.map((h) => ({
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
            gates: stageModeRef.current === 'explore' ? gates : [],
            staffRoomUnlocked: staffRoomUnlockedRef.current,
            projectorLit: s.projectorLit,
            stageCue: s.stageCue,
            dawnProgress: s.dawnProgress,
          };

          renderMidnightZooZone(ctx, renderState);
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [activeBeats, beatIndex, character, enterZone, phase, playerDisplayName, startHotspotCutscene]);

  // ---- Canvas Pointer Controls ----
  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * ZOO_W,
      y: ((e.clientY - rect.top) / rect.height) * ZOO_H,
    };
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (modalOpenRef.current || stageModeRef.current !== 'explore') {
      liveRef.current.hoveredHotspotId = null;
      return;
    }
    const pt = getCanvasCoords(e);
    if (!pt) return;
    const zone = ZOO_ZONES[liveRef.current.zoneId];
    const hit = zone.hotspots.find(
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
    const zone = ZOO_ZONES[s.zoneId];

    // 1. Clicking left or right zone transition gate?
    for (const ex of zone.exits) {
      const hitLeft = ex.side === 'left' && pt.x <= 58 && pt.y >= 110 && pt.y <= 284;
      const hitRight = ex.side === 'right' && pt.x >= ZOO_W - 62 && pt.y >= 110 && pt.y <= 284;
      if (hitLeft || hitRight) {
        if (ex.requiresStaffUnlock && !staffRoomUnlockedRef.current) {
          pushToast('🔒 先在前四座园区集齐 5 条守则线索，解开 0404 值班屋门禁！', 'info', 3000);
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
    }

    // 2. Clicking a rule clue or staff hotspot?
    const hit = zone.hotspots.find(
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
        s.pendingExitZone = null;
      }
      return;
    }

    // 3. Otherwise smoothly walk to clicked floor x-coordinate
    s.walkTargetX = Math.max(58, Math.min(582, pt.x));
    s.pendingHotspotId = null;
    s.pendingExitZone = null;
  };

  // ---- Shared 🦁 动物园守则手账 (Rule & Clue Notebook Modal) ----
  const renderNotebookModal = () => {
    if (!showNotebook) return null;
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 backdrop-blur-xs"
        onClick={() => setShowNotebook(false)}
      >
        <div
          className="flex max-h-[calc(100dvh-16px)] w-full max-w-2xl flex-col overflow-hidden rounded-xl border-2 border-sky-400/60 bg-slate-950 text-sky-50 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-sky-400/30 bg-slate-900/95 px-3 py-2">
            <div className="flex items-center gap-2">
              <ScrollText className="h-4 w-4 text-sky-300" />
              <span className="text-sm font-black tracking-wide text-amber-200">
                🦁 动物园守则手账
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

          <div className="flex gap-2 border-b border-slate-800 bg-slate-900/60 px-3 py-1.5 text-xs">
            <button
              type="button"
              onClick={() => setNotebookTab('rules')}
              className={`rounded-md px-3 py-1 font-bold transition ${
                notebookTab === 'rules'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              📜 真假守则线索（{sessionClues.length}/{ZOO_CLUES.length}）
            </button>
            <button
              type="button"
              onClick={() => setNotebookTab('staff')}
              className={`rounded-md px-3 py-1 font-bold transition ${
                notebookTab === 'staff'
                  ? 'bg-sky-400 text-slate-950'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              🐾 园区职员档案（{sessionTestimonies.length}/{ZOO_STAFF_RECORDS.length}）
            </button>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto p-3 text-xs">
            {notebookTab === 'rules'
              ? ZOO_CLUES.map((clue) => {
                  const found = sessionClues.includes(clue.id);
                  return (
                    <div
                      key={clue.id}
                      className={`rounded-lg border p-2.5 ${
                        found
                          ? 'border-sky-400/45 bg-slate-900/90'
                          : 'border-slate-800 bg-slate-900/40 opacity-65'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-black text-amber-200">
                          {found
                            ? `${clue.emoji} 守则线索 #${clue.index} · ${clue.title}`
                            : `🔒 守则线索 #${clue.index} · 待探索`}
                        </span>
                        <div className="flex items-center gap-1">
                          {found && (
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-black ${getVerdictBadgeStyle(clue.verdict)}`}
                            >
                              {clue.verdictLabel}
                            </span>
                          )}
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                            {clue.zoneLabel}
                          </span>
                        </div>
                      </div>
                      {found ? (
                        <>
                          <p className="mt-1.5 rounded border border-slate-700/80 bg-slate-950/75 px-2 py-1 font-bold text-sky-200">
                            {clue.ruleQuote}
                          </p>
                          <p className="mt-1 leading-relaxed text-slate-200">{clue.summary}</p>
                          <p className="mt-1 rounded bg-amber-950/50 px-2 py-1 text-[11px] font-bold text-amber-200">
                            💡 真假辨析：{clue.deductionNote}
                          </p>
                        </>
                      ) : (
                        <p className="mt-1 text-slate-500">
                          前往「{clue.zoneLabel}」点击发光线索即可自动收录并辨别真假守则。
                        </p>
                      )}
                    </div>
                  );
                })
              : ZOO_STAFF_RECORDS.map((t) => {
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
                          {t.zoneLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-300">{t.bio}</p>
                      {heard ? (
                        <p className="mt-1.5 rounded bg-sky-950/55 px-2 py-1 text-[11px] text-sky-100">
                          💬 午夜证言：{t.testimony}
                        </p>
                      ) : (
                        <p className="mt-1 text-[11px] text-slate-500">
                          在「{t.zoneLabel}」与这位园区职员对话即可记录其手账留言。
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
  // RENDER: LOBBY PHASE (Spoiler-Free 404 Midnight Zoo Briefing)
  // ============================================================================
  if (phase === 'lobby') {
    const savedClueCount = save.discoveredClues.length;
    return (
      <div className="game-no-select relative flex h-dvh w-screen items-center justify-center overflow-hidden bg-gradient-to-b from-[#060a18] via-[#0d1934] to-[#060c1a] p-2 text-slate-100">
        <KoiParticleOverlay ref={koiRef} />

        <div className="max-h-[calc(100dvh-16px)] w-full max-w-3xl overflow-y-auto rounded-2xl border-2 border-sky-400/45 bg-slate-950/92 p-3.5 shadow-2xl sm:p-5">
          {/* Header with Prominent Top-Left 离开动物园 Button */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleExitZoo}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border-2 border-amber-400/75 bg-amber-950/85 px-3 py-1.5 text-xs font-black text-amber-100 shadow hover:bg-amber-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>离开动物园</span>
              </button>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-400/50 bg-sky-950 text-xl">
                🦁
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <h1 className="text-base font-black tracking-wide text-amber-100 sm:text-xl">
                    《{ZOO_LOBBY_META.title}》
                  </h1>
                  {save.cleared && (
                    <span className="rounded bg-emerald-900/90 px-1.5 py-0.5 text-[10px] font-black text-emerald-200">
                      ✓ 已解谜通关
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400">{ZOO_LOBBY_META.subtitle}</p>
              </div>
            </div>
          </div>

          {/* Spoiler-Free Mystery Premise */}
          <div className="mt-3 rounded-xl border border-sky-400/30 bg-gradient-to-r from-slate-900/95 via-[#102042] to-cyan-950/45 p-3 text-xs leading-relaxed text-slate-100">
            <p>{ZOO_LOBBY_META.premise}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {ZOO_LOBBY_META.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-sky-400/35 bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-200"
                >
                  🌙 {tag}
                </span>
              ))}
            </div>
          </div>

          {/* Spoiler-Free 5 Bespoke Furry Zoo Staff Roster */}
          <div className="mt-3">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
              <Users className="h-3.5 w-3.5 text-sky-300" />
              <span>午夜园区值守职员（5 位毛绒角色 · 零剧透介绍）</span>
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {ZOO_STAFF_RECORDS.map((member) => (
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
              onClick={() => startExploration(savedClueCount >= ZOO_CLUES.length)}
              className="flex items-center justify-center gap-2 rounded-xl border-2 border-sky-300/85 bg-gradient-to-r from-sky-400 via-cyan-300 to-amber-300 px-4 py-2.5 text-sm font-black text-slate-950 shadow-lg transition hover:brightness-110"
            >
              <Moon className="h-4 w-4" />
              <span>
                {savedClueCount > 0 && savedClueCount < ZOO_CLUES.length
                  ? `继续漫游 404 动物园 (${savedClueCount}/6)`
                  : save.cleared
                    ? '重温午夜动物园奇旅'
                    : '步入 404 检票口 · 开启漫游'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setNotebookTab('rules');
                setShowNotebook(true);
              }}
              className="flex items-center justify-center gap-2 rounded-xl border border-sky-400/45 bg-slate-900/90 px-3 py-2 text-xs font-bold text-sky-200 hover:bg-slate-800"
            >
              <ScrollText className="h-4 w-4" />
              <span>🦁 动物园守则手账 ({save.discoveredClues.length}/6)</span>
            </button>
          </div>

          {/* 5 Interconnected Moonlight Zoo Zones Preview Strip */}
          <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-5">
            {ZOO_ZONE_ORDER.map((zid) => {
              const z = ZOO_ZONES[zid];
              return (
                <div
                  key={zid}
                  className="rounded-lg border border-slate-800 bg-slate-900/75 px-2 py-1.5 text-center"
                >
                  <div className="text-[10px] font-bold text-sky-300">{z.zoneTag}</div>
                  <div className="truncate text-[10px] text-slate-200">{z.name}</div>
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
  // RENDER: SUNRISE OPENING TRUTH FINALE PHASE
  // ============================================================================
  if (phase === 'ending') {
    return (
      <div className="game-no-select relative flex h-dvh w-screen items-center justify-center overflow-hidden bg-gradient-to-b from-[#161530] via-[#2b2038] to-[#0d1222] p-2 text-slate-100">
        <KoiParticleOverlay ref={koiRef} />

        <div className="max-h-[calc(100dvh-16px)] w-full max-w-2xl overflow-y-auto rounded-2xl border-2 border-amber-400/75 bg-gradient-to-b from-slate-900 via-[#1b1c36] to-slate-950 p-4 shadow-2xl sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleExitZoo}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border-2 border-amber-400/75 bg-amber-950/85 px-3 py-1.5 text-xs font-black text-amber-100 hover:bg-amber-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>离开动物园</span>
              </button>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/60 bg-slate-900 text-2xl">
                {ZOO_ENDING_META.emoji}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-black text-amber-200 sm:text-xl">
                    {ZOO_ENDING_META.title}
                  </h2>
                  <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950">
                    🏅 {ZOO_ENDING_META.badge}
                  </span>
                </div>
                <p className="text-xs text-slate-300">{ZOO_ENDING_META.subtitle}</p>
              </div>
            </div>
          </div>

          <div className="mt-3 space-y-2 rounded-xl border border-slate-800 bg-slate-950/75 p-3 text-xs leading-relaxed text-amber-50 sm:text-sm">
            {ZOO_ENDING_META.epilogue.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-2 text-center">
              <div className="text-[10px] text-slate-400">真假守则线索</div>
              <div className="text-sm font-black text-amber-300">
                {sessionClues.length} / {ZOO_CLUES.length}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-2 text-center">
              <div className="text-[10px] text-slate-400">园区职员对话</div>
              <div className="text-sm font-black text-sky-300">
                {sessionTestimonies.length} / {ZOO_STAFF_RECORDS.length}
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
              className="flex items-center justify-center gap-1.5 rounded-xl border border-sky-400/55 bg-slate-900 px-3 py-2.5 text-xs font-bold text-sky-200 hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              重温 404 午夜动物园
            </button>
            <button
              type="button"
              onClick={handleExitZoo}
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
  // RENDER: PLAYING PHASE (Pure Story Exploration & Floating Speech Bubbles)
  // ============================================================================
  const resolvedSpeakerName =
    currentBeat?.speakerId === 'player' ? playerDisplayName : (currentBeat?.speakerName ?? '');
  const isNarratorBeat = currentBeat?.speakerId === 'narrator';
  const typedText = fullBeatText.slice(0, typedChars);

  const bubbleLeftPct = bubbleAnchor
    ? Math.max(18, Math.min(82, (bubbleAnchor.x / ZOO_W) * 100))
    : 50;
  const bubbleBottomPct = bubbleAnchor
    ? Math.max(36, Math.min(72, ((ZOO_H - bubbleAnchor.y) / ZOO_H) * 100 + 8))
    : 64;

  const leftExit = currentZone.exits.find((e) => e.side === 'left') ?? null;
  const rightExit = currentZone.exits.find((e) => e.side === 'right') ?? null;

  return (
    <div className="game-no-select relative flex h-dvh w-screen flex-col overflow-hidden bg-[#050915] text-slate-100">
      <KoiParticleOverlay ref={koiRef} />

      {/* SLIM TOP THEATER HUD (Prominent Top-Left 离开动物园 + 5-Zone Navigator + Rule Notebook) */}
      <header className="z-20 flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-slate-800/90 bg-slate-950/95 px-2.5 py-1.5 text-[11px] sm:px-3 [@media(max-height:460px)]:flex-nowrap [@media(max-height:460px)]:py-1">
        {/* Left: Prominent 离开动物园 + Current Zone Badge */}
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleExitZoo}
            title="离开 404 午夜动物园并返回"
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-400/75 bg-amber-950/85 px-2.5 py-1 font-black text-amber-100 hover:bg-amber-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>离开动物园</span>
          </button>

          <span className="shrink-0 rounded-md border border-sky-400/45 bg-sky-950/85 px-2 py-0.5 font-black text-sky-100">
            🦁 {currentZone.fullTitle}
          </span>
        </div>

        {/* Center: Quick 5-Zone Moonlight Zoo Navigator Strip (Desktop/Tablet) */}
        <div className="hidden items-center gap-1 lg:flex">
          {ZOO_ZONE_ORDER.map((zid) => {
            const z = ZOO_ZONES[zid];
            const locked = Boolean(z.lockedUntilFiveClues && !staffRoomUnlocked);
            const active = zid === zoneId;
            const zoneClues = ZOO_CLUES.filter((c) => c.zoneId === zid);
            const allZoneCluesFound =
              zoneClues.length > 0 && zoneClues.every((c) => sessionClues.includes(c.id));
            return (
              <button
                key={zid}
                type="button"
                disabled={stageMode === 'cutscene'}
                onClick={() => enterZone(zid)}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold transition ${
                  active
                    ? 'border-sky-300 bg-sky-500/20 text-sky-100'
                    : locked
                      ? 'border-slate-800 bg-slate-900/50 text-slate-500'
                      : allZoneCluesFound
                        ? 'border-emerald-500/40 bg-emerald-950/45 text-emerald-200 hover:bg-emerald-900/60'
                        : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-400/50'
                } disabled:opacity-60`}
                title={locked ? '集齐 5 条外区守则线索解锁员工值班真相屋' : `前往 ${z.fullTitle}`}
              >
                {locked ? (
                  <Lock className="h-2.5 w-2.5" />
                ) : allZoneCluesFound ? (
                  <CheckCircle2 className="h-2.5 w-2.5 text-emerald-400" />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                )}
                <span>{z.name}</span>
              </button>
            );
          })}
        </div>

        {/* Right: Rule Notebook + Audio Mute + Lobby */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowNotebook(true)}
            className="flex items-center gap-1 rounded-md border border-amber-400/60 bg-amber-950/75 px-2 py-1 font-bold text-amber-200 hover:bg-amber-900/80"
            title="打开动物园守则手账 (Tab)"
          >
            <ScrollText className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">守则手账</span>
            <span className="rounded bg-amber-500/25 px-1 text-[10px] font-black">
              {sessionClues.length}/{ZOO_CLUES.length}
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
      <div className="shrink-0 border-b border-slate-800/75 bg-gradient-to-r from-[#0a1326] via-[#112140] to-[#0a1326] px-3 py-1 text-center text-[11px] font-bold text-sky-100/90 [@media(max-height:460px)]:py-0.5 [@media(max-height:460px)]:text-[10px]">
        {stageMode === 'cutscene' ? (
          <span>🎬 剧场对话中 · 点击画面或按 Space 继续</span>
        ) : allSixCluesFound ? (
          <span className="text-amber-200">
            🌅 六条真假守则线索已全数明晰！点击下方按钮开启「晨光开园真相大结局」
          </span>
        ) : staffRoomUnlocked && zoneId !== 'staff_archive' ? (
          <span className="text-emerald-200">
            🔑 五条外区守则已集齐！前往「五区 · 员工值班真相屋」拜访猫头鹰老园长夜瞳吧！
          </span>
        ) : (
          <span>🧭 {currentZone.ambientHint}</span>
        )}
      </div>

      {/* MOBILE / TABLET COMPACT ZONE SWITCHER STRIP */}
      <div className="no-scrollbar flex shrink-0 items-center gap-1 overflow-x-auto border-b border-slate-800/60 bg-slate-950/90 px-2 py-1 lg:hidden">
        {ZOO_ZONE_ORDER.map((zid) => {
          const z = ZOO_ZONES[zid];
          const locked = Boolean(z.lockedUntilFiveClues && !staffRoomUnlocked);
          const active = zid === zoneId;
          const zoneClues = ZOO_CLUES.filter((c) => c.zoneId === zid);
          const allZoneCluesFound =
            zoneClues.length > 0 && zoneClues.every((c) => sessionClues.includes(c.id));
          return (
            <button
              key={zid}
              type="button"
              disabled={stageMode === 'cutscene'}
              onClick={() => enterZone(zid)}
              className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                active
                  ? 'border-sky-300 bg-sky-500/20 text-sky-100'
                  : locked
                    ? 'border-slate-800 bg-slate-900/50 text-slate-500'
                    : allZoneCluesFound
                      ? 'border-emerald-500/40 bg-emerald-950/45 text-emerald-200'
                      : 'border-slate-700 bg-slate-900 text-slate-200'
              }`}
            >
              {locked ? '🔒' : allZoneCluesFound ? '✓' : '•'} {z.name}
            </button>
          );
        })}
      </div>

      {/* MAIN 16:9 MOONLIGHT ZOO PIXEL THEATER STAGE */}
      <main className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#040812] px-2 py-1.5">
        <div
          className="relative aspect-video h-auto max-h-full w-[min(100%,calc((100dvh-148px)*16/9))] max-w-full overflow-hidden rounded-xl border-2 border-sky-400/35 bg-slate-950 shadow-[0_0_40px_rgba(0,0,0,0.8)]"
          style={{ containerType: 'inline-size' }}
        >
          <canvas
            ref={canvasRef}
            width={ZOO_W * 2}
            height={ZOO_H * 2}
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
                      maxWidth: 'min(276px, 48cqw)',
                      minWidth: 'min(148px, 34cqw)',
                    }
              }
            >
              <div
                className={`no-scrollbar max-h-[8.5em] overflow-hidden rounded-xl border-2 px-2.5 py-1.5 shadow-[0_6px_22px_rgba(0,0,0,0.65)] ${
                  isNarratorBeat
                    ? 'border-sky-400/70 bg-[#0d1934]/95 text-sky-100'
                    : 'border-[#1e3a5f] bg-[#f8fafc]/97 text-[#0f172a]'
                }`}
                style={{ fontSize: 'clamp(9px, 1.55cqw, 11.5px)', lineHeight: 1.45 }}
              >
                <div className="mb-0.5 flex items-center justify-between gap-2">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[0.86em] font-black ${
                      isNarratorBeat
                        ? 'bg-sky-500/20 text-sky-200'
                        : 'bg-[#1e3a5f] text-[#bae6fd]'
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
                <div className="mx-auto -mt-0.5 h-2 w-2 rotate-45 border-r-2 border-b-2 border-[#1e3a5f] bg-[#f8fafc]" />
              )}
            </div>
          )}

          {/* OPTIONAL CLASSIC SUBTITLE MODE */}
          {stageMode === 'cutscene' && currentBeat && !bubbleMode && (
            <div
              onClick={advanceBeat}
              className="absolute right-3 bottom-2.5 left-3 z-20 cursor-pointer rounded-xl border-2 border-sky-400/70 bg-slate-950/92 px-3.5 py-2 shadow-2xl"
            >
              <div className="flex items-center justify-between text-xs font-black text-sky-300">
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

      {/* SLIM BOTTOM ACTION BAR (Mobile D-Pad + Gate Buttons + Contextual Inspect) */}
      <footer className="z-20 flex shrink-0 items-center justify-between gap-2 border-t border-slate-800/90 bg-slate-950/95 px-2.5 py-1.5 text-xs sm:px-4 [@media(max-height:460px)]:py-1">
        {stageMode === 'cutscene' ? (
          <>
            <div className="flex min-w-0 items-center gap-2 text-[11px] font-bold text-sky-200/90">
              <span className="truncate">{resolvedSpeakerName || currentZone.name}</span>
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
                className="inline-flex items-center gap-1 rounded-lg border border-sky-300/80 bg-sky-400 px-3 py-1 text-[11px] font-black text-slate-950 hover:bg-sky-300"
              >
                <span>{isTypewriterDone ? '继续 ▶' : '显示全文'}</span>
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

              {leftExit && (
                <button
                  type="button"
                  onClick={() => enterZone(leftExit.targetZone, { fromSide: 'left' })}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-bold text-slate-200 hover:border-sky-400/60"
                >
                  <DoorOpen className="h-3.5 w-3.5 text-sky-300" />
                  <span className="hidden sm:inline">← {leftExit.label}</span>
                  <span className="sm:hidden">←</span>
                </button>
              )}

              {rightExit && (
                <button
                  type="button"
                  onClick={() => enterZone(rightExit.targetZone, { fromSide: 'right' })}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold ${
                    rightExit.requiresStaffUnlock && !staffRoomUnlocked
                      ? 'border-slate-800 bg-slate-900/60 text-slate-500'
                      : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-400/60'
                  }`}
                >
                  <span className="hidden sm:inline">
                    {rightExit.requiresStaffUnlock && !staffRoomUnlocked ? '🔒 ' : ''}
                    {rightExit.label} →
                  </span>
                  <span className="sm:hidden">→</span>
                  <DoorOpen className="h-3.5 w-3.5 text-sky-300" />
                </button>
              )}
            </div>

            {/* Right: Contextual Inspect / Staff Room Unlock / Sunrise Finale CTA */}
            <div className="flex shrink-0 items-center gap-1.5">
              {nearbyHotspot && (
                <button
                  type="button"
                  onClick={() => startHotspotCutscene(nearbyHotspot)}
                  className={`inline-flex items-center gap-1 rounded-lg border-2 px-3 py-1 text-[11px] font-black text-slate-950 shadow-md ${
                    nearbyHotspot.kind === 'staff'
                      ? 'border-sky-300 bg-sky-300 hover:bg-sky-200'
                      : 'border-amber-300 bg-amber-400 hover:bg-amber-300'
                  }`}
                >
                  <span>{nearbyHotspot.emoji}</span>
                  <span>{nearbyHotspot.label}</span>
                  <span className="hidden font-mono text-[10px] opacity-75 sm:inline">[E]</span>
                </button>
              )}

              {!nearbyHotspot && staffRoomUnlocked && zoneId !== 'staff_archive' && !allSixCluesFound && (
                <button
                  type="button"
                  onClick={() => enterZone('staff_archive')}
                  className="inline-flex items-center gap-1 rounded-lg border-2 border-emerald-300 bg-gradient-to-r from-emerald-400 to-teal-300 px-3 py-1 text-[11px] font-black text-slate-950 shadow-md hover:brightness-105"
                >
                  <Compass className="h-3.5 w-3.5" />
                  <span>🔑 进入员工值班真相屋 →</span>
                </button>
              )}

              {allSixCluesFound && (
                <button
                  type="button"
                  onClick={startSunriseFinale}
                  className="inline-flex items-center gap-1 rounded-lg border-2 border-amber-300 bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-300 px-3 py-1 text-[11px] font-black text-slate-950 shadow-md hover:brightness-105"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>🌅 晨光开园真相结局</span>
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
