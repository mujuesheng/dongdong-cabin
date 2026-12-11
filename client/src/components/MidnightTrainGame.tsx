import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  Flashlight,
  Home,
  Lock,
  Map as MapIcon,
  RotateCcw,
  ScrollText,
  ShieldAlert,
  Sparkles,
  TrainFront,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { CharacterConfig } from '../lib/character';
import type { WorldZone } from '../lib/world';
import { addTownHoneyCoins } from '../lib/townEconomy';
import { StudioAudioPlayer } from '../lib/studioAudioPlayer';
import { STUDIO_WORLD_TRACKS } from '../lib/studioMusicCatalog';
import {
  IMPOSTOR_QUESTIONS,
  LUGGAGE_CRATES,
  OFFICIAL_RULES,
  SAN_CORRUPTED_RULES,
  TRAIN_ANOMALIES,
  TRAIN_CARRIAGES,
  TRAIN_ENDINGS,
  TRUTH_NOTES,
  discoverTrainAnomaly,
  getCarriageByIndex,
  getTruthNoteById,
  incrementTrainRunCount,
  loadAnomalyTrainSave,
  recordTrainEnding,
  resetTrainCheckpoint,
  saveTrainCheckpoint,
  type AnomalyTrainSave,
  type TrainCrateSpec,
  type TrainEndingId,
  type TrainHotspot,
} from '../lib/anomalyTrainData';
import {
  TRAIN_H,
  TRAIN_W,
  renderAnomalyTrainCarriage,
  type TrainRenderState,
} from '../lib/anomalyTrainRenderer';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';

export interface MidnightTrainGameProps {
  character: CharacterConfig;
  returnZone?: WorldZone;
  onExitToWorld: (zone: WorldZone) => void;
  onOpenMap: () => void;
  onRailwayUnlocked?: () => void;
}

type GamePhase = 'lobby' | 'playing' | 'ending';
type KnockKind = 'none' | 'fake' | 'real';

interface ChoiceOption {
  label: string;
  sublabel?: string;
  tone?: 'primary' | 'safe' | 'danger' | 'neutral' | 'gold';
  disabled?: boolean;
  onSelect: () => void;
}

interface ActiveDialog {
  title: string;
  emoji: string;
  badge?: string;
  body: string[];
  noteHighlight?: string;
  options: ChoiceOption[];
}

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'good' | 'warn' | 'anomaly';
}

interface LiveLoopState {
  carriageIndex: number;
  playerX: number;
  facing: 'left' | 'right';
  walking: boolean;
  walkTargetX: number | null;
  pendingHotspotId: string | null;
  hiding: boolean;
  eyesClosed: boolean;
  flashlightOn: boolean;
  san: number;
  // Keys & touch holds
  keyLeft: boolean;
  keyRight: boolean;
  holdHide: boolean;
  // Carriage 0: blackout cycle
  blackoutTimer: number;
  blackoutPhase: 'idle' | 'warning' | 'active';
  blackoutElapsed: number;
  blackoutEyesHeld: number;
  blackoutPunished: boolean;
  survivedBlackout: boolean;
  inspectedSeat12: boolean;
  inspectedSeat44: boolean;
  // Carriage 1: dining steward
  stewardX: number;
  stewardIsFake: boolean;
  stewardRespawnTimer: number;
  drankWarmBroth: boolean;
  // Carriage 2: sleeper knocks
  knockKind: KnockKind;
  knockBeatTimer: number;
  knockWaveTimer: number;
  knockHideProgress: number;
  survivedFakeKnock: boolean;
  // Carriage 3: washroom
  faucetRed: boolean;
  passedMirror: boolean;
  // Carriage 4: luggage
  mistX: number | null;
  mistDir: 1 | -1;
  mistCooldown: number;
  mistHitThisPass: boolean;
  sealedBoxes: Record<string, 'yellow' | 'blue'>;
  // Carriage 5: locomotive
  impostorDefeated: boolean;
  endingDawnProgress: number;
  dawnAnimatingTo: TrainEndingId | null;
  // Shared
  doorUnlocked: boolean;
  flickerIntensity: number;
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  railClackTimer: number;
}

// ============================================================================
// Gentle Zero-Jumpscare WebAudio Foley Engine
// ============================================================================

class TrainFoleyEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public playRailClack() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Soft double clickety-clack thump
    for (const offset of [0, 0.14]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(76, now + offset);
      osc.frequency.exponentialRampToValueAtTime(38, now + offset + 0.06);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.linearRampToValueAtTime(0.032, now + offset + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.075);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.08);
    }
  }

  public playKnock(heavy: boolean, delaySec = 0) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = heavy ? 112 : 172;
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.45, t + (heavy ? 0.11 : 0.065));
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(heavy ? 0.11 : 0.065, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + (heavy ? 0.14 : 0.08));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  public playKnockPattern(kind: 'real' | 'fake') {
    if (kind === 'real') {
      // 三轻一重: • • • —
      this.playKnock(false, 0.02);
      this.playKnock(false, 0.34);
      this.playKnock(false, 0.66);
      this.playKnock(true, 1.12);
    } else {
      // 急促连敲: • • • • • •
      for (let i = 0; i < 6; i++) {
        this.playKnock(i % 2 === 1, 0.02 + i * 0.15);
      }
    }
  }

  public playPaper() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(620, t + 0.07);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.045, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  public playFaucet() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(240, t + 0.18);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.055, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.21);
  }

  public playDoorUnlock() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const notes = [330, 494, 659];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.09);
      gain.gain.setValueAtTime(0.0001, t + i * 0.09);
      gain.gain.linearRampToValueAtTime(0.065, t + i * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.09 + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + i * 0.09);
      osc.stop(t + i * 0.09 + 0.26);
    });
  }

  public playSanDrop() {
    // Calm eerie low cello tone — strictly NO harsh scream!
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(128, t);
    osc.frequency.linearRampToValueAtTime(92, t + 0.42);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.075, t + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.46);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.48);
  }

  public playWhistle() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const freq of [293.66, 369.99, 440]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.045, t + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 1.2);
    }
  }

  public playDawnChime() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const chord = [261.63, 329.63, 392.0, 493.88, 587.33];
    chord.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + i * 0.11);
      gain.gain.setValueAtTime(0.0001, t + i * 0.11);
      gain.gain.linearRampToValueAtTime(0.055, t + i * 0.11 + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.11 + 1.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + i * 0.11);
      osc.stop(t + i * 0.11 + 1.15);
    });
  }

  public dispose() {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

function createInitialLoopState(carriageIndex: number, san = 100): LiveLoopState {
  const carriage = getCarriageByIndex(carriageIndex);
  return {
    carriageIndex,
    playerX: 88,
    facing: 'right',
    walking: false,
    walkTargetX: null,
    pendingHotspotId: null,
    hiding: false,
    eyesClosed: false,
    flashlightOn: carriage.darkByDefault,
    san,
    keyLeft: false,
    keyRight: false,
    holdHide: false,
    blackoutTimer: 6.5,
    blackoutPhase: 'idle',
    blackoutElapsed: 0,
    blackoutEyesHeld: 0,
    blackoutPunished: false,
    survivedBlackout: false,
    inspectedSeat12: false,
    inspectedSeat44: false,
    stewardX: 454,
    stewardIsFake: true,
    stewardRespawnTimer: 0,
    drankWarmBroth: false,
    knockKind: carriageIndex === 2 ? 'fake' : 'none',
    knockBeatTimer: 1.8,
    knockWaveTimer: 0,
    knockHideProgress: 0,
    survivedFakeKnock: false,
    faucetRed: true,
    passedMirror: false,
    mistX: null,
    mistDir: -1,
    mistCooldown: 6.5,
    mistHitThisPass: false,
    sealedBoxes: {},
    impostorDefeated: false,
    endingDawnProgress: 0,
    dawnAnimatingTo: null,
    doorUnlocked: false,
    flickerIntensity: 0,
    hoveredHotspotId: null,
    nearbyHotspotId: null,
    railClackTimer: 2.2,
  };
}

function findClosestHotspot(carriageIndex: number, playerX: number): TrainHotspot | null {
  const carriage = getCarriageByIndex(carriageIndex);
  let best: TrainHotspot | null = null;
  let bestDist = 76;
  for (const hs of carriage.hotspots) {
    const cx = hs.x + hs.w / 2;
    const d = Math.abs(playerX - cx);
    if (d < bestDist) {
      bestDist = d;
      best = hs;
    }
  }
  return best;
}

function getShelterX(carriageIndex: number): number | null {
  if (carriageIndex === 2) return 318; // bunk_shelter center
  if (carriageIndex === 4) return 265; // luggage_shelter center
  return null;
}

export function MidnightTrainGame({
  character,
  returnZone = 'station',
  onExitToWorld,
  onOpenMap,
  onRailwayUnlocked,
}: MidnightTrainGameProps) {
  const [phase, setPhase] = useState<GamePhase>('lobby');
  const [save, setSave] = useState<AnomalyTrainSave>(() => loadAnomalyTrainSave());

  // Synced HUD React states
  const [carriageIndex, setCarriageIndex] = useState(0);
  const [san, setSan] = useState(100);
  const [flashlightOn, setFlashlightOn] = useState(false);
  const [doorUnlocked, setDoorUnlocked] = useState(false);
  const [nearbyHotspot, setNearbyHotspot] = useState<TrainHotspot | null>(null);
  const [isHoldingHide, setIsHoldingHide] = useState(false);
  const [collectedNotes, setCollectedNotes] = useState<string[]>([]);
  const [sealedCount, setSealedCount] = useState(0);
  const [impostorDefeated, setImpostorDefeated] = useState(false);
  const [faucetRedUI, setFaucetRedUI] = useState(true);
  const [stewardIsFakeUI, setStewardIsFakeUI] = useState(true);
  const [knockKindUI, setKnockKindUI] = useState<KnockKind>('none');
  const [knockHidePct, setKnockHidePct] = useState(0);
  const [hazardBanner, setHazardBanner] = useState<{
    text: string;
    tone: 'warn' | 'danger' | 'safe' | 'info';
  } | null>(null);

  // Modals & Interactive Overlays
  const [showManual, setShowManual] = useState(false);
  const [manualTab, setManualTab] = useState<'rules' | 'notes'>('rules');
  const [highlightNoteId, setHighlightNoteId] = useState<string | null>(null);
  const [showArchive, setShowArchive] = useState(false);
  const [showEndingsModal, setShowEndingsModal] = useState(false);
  const [activeDialog, setActiveDialog] = useState<ActiveDialog | null>(null);
  const [impostorStep, setImpostorStep] = useState<number | null>(null);
  const [impostorRightCount, setImpostorRightCount] = useState(0);
  const [impostorFeedback, setImpostorFeedback] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Ending state
  const [endingId, setEndingId] = useState<TrainEndingId>('dawn');
  const [endingCoinsEarned, setEndingCoinsEarned] = useState(0);
  const [endingNewlyUnlockedRailway, setEndingNewlyUnlockedRailway] = useState(false);

  // Audio state (StudioAudioPlayer with automatic BASE_URL & remote fallback, zero duplicate <audio> tags)
  const [muted, setMuted] = useState(false);
  const foleyRef = useRef<TrainFoleyEngine | null>(null);
  const bgmPlayerRef = useRef<StudioAudioPlayer | null>(null);

  // Canvas & Engine Refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const loopRef = useRef<LiveLoopState>(createInitialLoopState(0, 100));
  const toastCounterRef = useRef(0);
  const toastTimeoutRef = useRef<number | null>(null);
  const sanZeroTimeoutRef = useRef<number | null>(null);
  const impostorTimeoutRef = useRef<number | null>(null);
  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;
  const dialogOpenRef = useRef(false);
  dialogOpenRef.current = Boolean(
    activeDialog || showManual || showArchive || showEndingsModal || impostorStep !== null
  );
  const collectedNotesRef = useRef<string[]>(collectedNotes);
  collectedNotesRef.current = collectedNotes;

  const clearScheduledTimers = useCallback(() => {
    if (toastTimeoutRef.current !== null) {
      window.clearTimeout(toastTimeoutRef.current);
      toastTimeoutRef.current = null;
    }
    if (sanZeroTimeoutRef.current !== null) {
      window.clearTimeout(sanZeroTimeoutRef.current);
      sanZeroTimeoutRef.current = null;
    }
    if (impostorTimeoutRef.current !== null) {
      window.clearTimeout(impostorTimeoutRef.current);
      impostorTimeoutRef.current = null;
    }
  }, []);

  const handleExitTrain = useCallback(
    (targetZone: WorldZone) => {
      clearScheduledTimers();
      bgmPlayerRef.current?.stop(0.18);
      onExitToWorld(targetZone);
    },
    [clearScheduledTimers, onExitToWorld]
  );

  useEffect(() => {
    const engine = new TrainFoleyEngine();
    foleyRef.current = engine;
    const player = new StudioAudioPlayer({
      volume: 0.42,
      volumeCeiling: 0.72,
      muted: false,
    });
    bgmPlayerRef.current = player;
    return () => {
      clearScheduledTimers();
      player.stop(0.18);
      bgmPlayerRef.current = null;
      engine.dispose();
      foleyRef.current = null;
    };
  }, [clearScheduledTimers]);

  useEffect(() => {
    if (foleyRef.current) {
      foleyRef.current.muted = muted;
    }
    const player = bgmPlayerRef.current;
    if (!player) return;
    player.setMuted(muted, 0.15);
    if (phase === 'playing') {
      if (!muted) player.unlock();
      const trainTrack = STUDIO_WORLD_TRACKS.train;
      player.play(
        {
          id: 'k404-midnight-train',
          primaryUrl: trainTrack.localPath,
          fallbackUrl: trainTrack.remoteUrl,
        },
        0.55
      );
    } else {
      player.stop(0.3);
    }
  }, [muted, phase]);

  const pushToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'info', durationMs = 3600) => {
      toastCounterRef.current += 1;
      const id = toastCounterRef.current;
      setToast({ id, text, tone });
      if (toastTimeoutRef.current !== null) {
        window.clearTimeout(toastTimeoutRef.current);
      }
      toastTimeoutRef.current = window.setTimeout(() => {
        setToast((cur) => (cur && cur.id === id ? null : cur));
      }, durationMs);
    },
    []
  );

  const unlockAnomaly = useCallback(
    (anomalyId?: string) => {
      if (!anomalyId) return;
      const before = loadAnomalyTrainSave();
      if (before.discoveredAnomalies.includes(anomalyId)) return;
      const updated = discoverTrainAnomaly(anomalyId);
      setSave(updated);
      const entry = TRAIN_ANOMALIES.find((a) => a.id === anomalyId);
      if (entry) {
        pushToast(`📖 录入档案 ${entry.code}：${entry.title}`, 'anomaly', 3200);
        koiRef.current?.burst(0.5, 0.25, '#fbbf24', { count: 14, speed: 120 });
      }
    },
    [pushToast]
  );

  const collectNote = useCallback(
    (noteId?: string) => {
      if (!noteId) return;
      const note = getTruthNoteById(noteId);
      if (!note) return;
      if (note.anomalyId) unlockAnomaly(note.anomalyId);
      setCollectedNotes((prev) => {
        if (prev.includes(noteId)) return prev;
        foleyRef.current?.playPaper();
        koiRef.current?.burst(0.5, 0.45, '#fde047', { count: 18, speed: 140 });
        return [...prev, noteId];
      });
    },
    [unlockAnomaly]
  );

  const finalizeEnding = useCallback(
    (targetEnding: TrainEndingId) => {
      const currentSave = loadAnomalyTrainSave();
      const wasRailwayUnlocked = currentSave.clearedTrueEnding;
      const alreadyGotEnding = currentSave.unlockedEndings.includes(targetEnding);
      const cfg = TRAIN_ENDINGS[targetEnding];
      const coins = alreadyGotEnding ? cfg.repeatClearCoins : cfg.firstClearCoins;

      const updatedSave = recordTrainEnding(targetEnding, loopRef.current.san);
      addTownHoneyCoins(coins);

      setSave(updatedSave);
      setEndingId(targetEnding);
      setEndingCoinsEarned(coins);
      setEndingNewlyUnlockedRailway(!wasRailwayUnlocked && cfg.unlocksRailway);
      setActiveDialog(null);
      setImpostorStep(null);
      setShowManual(false);
      setPhase('ending');

      if (cfg.unlocksRailway) {
        onRailwayUnlocked?.();
        foleyRef.current?.playDawnChime();
        koiRef.current?.victoryShower(0.5, 0.3, 44);
      }
    },
    [onRailwayUnlocked]
  );

  const triggerEndingWithTransition = useCallback(
    (targetEnding: TrainEndingId) => {
      setActiveDialog(null);
      setImpostorStep(null);
      if (targetEnding === 'dawn' || targetEnding === 'conductor') {
        if (targetEnding === 'conductor') {
          foleyRef.current?.playWhistle();
        }
        foleyRef.current?.playDawnChime();
        koiRef.current?.victoryShower(0.5, 0.35, 50);
        loopRef.current.dawnAnimatingTo = targetEnding;
        loopRef.current.endingDawnProgress = 0.04;
        pushToast(
          targetEnding === 'conductor'
            ? '📯 清越黄铜哨音荡开午夜黑雾，玫瑰金晨光正在涌入驾驶舱……'
            : '🔵 蓝色制动阀拉下！铁轨迸发金蓝火花，列车正冲破浓雾驶向破晓……',
          'good',
          4000
        );
      } else {
        foleyRef.current?.playSanDrop();
        finalizeEnding('passenger404');
      }
    },
    [finalizeEnding, pushToast]
  );

  const adjustSan = useCallback(
    (delta: number, reason?: string) => {
      const next = Math.max(0, Math.min(100, Math.round(loopRef.current.san + delta)));
      loopRef.current.san = next;
      setSan(next);
      if (delta < 0) {
        foleyRef.current?.playSanDrop();
        if (reason) pushToast(`${reason}（SAN ${delta}）`, 'warn', 3800);
        if (next <= 0) {
          pushToast('🕯️ 理智彻底沦陷于午夜迷雾，车票姓名正在改写为 404……', 'warn', 3200);
          if (sanZeroTimeoutRef.current !== null) {
            window.clearTimeout(sanZeroTimeoutRef.current);
          }
          sanZeroTimeoutRef.current = window.setTimeout(() => {
            sanZeroTimeoutRef.current = null;
            if (phaseRef.current === 'playing') {
              finalizeEnding('passenger404');
            }
          }, 900);
        }
      } else if (delta > 0) {
        foleyRef.current?.playPaper();
        koiRef.current?.burst(0.5, 0.5, '#34d399', { count: 14, speed: 120 });
        if (reason) pushToast(`${reason}（SAN +${delta}）`, 'good', 3000);
      }
    },
    [finalizeEnding, pushToast]
  );

  const enterCarriage = useCallback(
    (nextIndex: number, keepSan?: number, saveCheckpointFlag = true) => {
      if (impostorTimeoutRef.current !== null) {
        window.clearTimeout(impostorTimeoutRef.current);
        impostorTimeoutRef.current = null;
      }
      const clamped = Math.max(0, Math.min(5, nextIndex));
      const curSan = keepSan ?? loopRef.current.san;
      const fresh = createInitialLoopState(clamped, curSan);
      loopRef.current = fresh;

      setCarriageIndex(clamped);
      setSan(curSan);
      setFlashlightOn(fresh.flashlightOn);
      setDoorUnlocked(false);
      setNearbyHotspot(null);
      setSealedCount(0);
      setImpostorDefeated(false);
      setFaucetRedUI(true);
      setStewardIsFakeUI(true);
      setKnockKindUI(fresh.knockKind);
      setKnockHidePct(0);
      setHazardBanner(null);
      setActiveDialog(null);
      setImpostorStep(null);
      setImpostorFeedback(null);

      if (saveCheckpointFlag && clamped > 0) {
        setSave(saveTrainCheckpoint(clamped));
      }

      const cfg = getCarriageByIndex(clamped);
      pushToast(`🚂 进入 ${cfg.code} · ${cfg.name} — ${cfg.subtitle}`, 'info', 3400);
    },
    [pushToast]
  );

  const startRun = useCallback(
    (fromCheckpoint: boolean) => {
      clearScheduledTimers();
      const current = loadAnomalyTrainSave();
      const startIdx = fromCheckpoint ? current.checkpointCarriage : 0;
      if (!fromCheckpoint) {
        resetTrainCheckpoint();
      }
      const updated = incrementTrainRunCount();
      setSave(updated);

      // If continuing from a checkpoint > 0, carry over notes from previous carriages so lore/cross-exam stays fair
      const preNotes = fromCheckpoint
        ? TRUTH_NOTES.filter((n) => n.carriageIndex < startIdx).map((n) => n.id)
        : [];
      setCollectedNotes(preNotes);
      setShowManual(false);
      setShowArchive(false);
      setShowEndingsModal(false);
      setPhase('playing');
      enterCarriage(startIdx, 100, false);

      if (!muted) {
        bgmPlayerRef.current?.unlock();
      }
    },
    [clearScheduledTimers, enterCarriage, muted]
  );

  const unlockCurrentDoor = useCallback(
    (message: string) => {
      if (loopRef.current.doorUnlocked) return;
      loopRef.current.doorUnlocked = true;
      setDoorUnlocked(true);
      foleyRef.current?.playDoorUnlock();
      koiRef.current?.burst(0.92, 0.42, '#22c55e', { count: 22, speed: 150 });
      pushToast(message, 'good', 4000);
    },
    [pushToast]
  );

  // ============================================================================
  // Hotspot Interaction Handlers (All 6 Carriages)
  // ============================================================================

  const handleCrateInteract = useCallback(
    (crate: TrainCrateSpec) => {
      const s = loopRef.current;
      const lightOn = s.flashlightOn;
      if (lightOn && crate.isLiving) {
        unlockAnomaly('anomaly_living_crate');
      }
      const currentSeal = s.sealedBoxes[crate.id];
      const bodyLines = [
        lightOn ? crate.inspectLightText : crate.inspectDarkText,
        currentSeal
          ? `当前已贴封条：${currentSeal === 'yellow' ? '🟨 黄色镇压封条' : '🟦 蓝色放行封条'}。`
          : '请对照《K404 邮袋清单》与官方守则第 6 条，为该木箱贴上正确封条。',
      ];

      const applySeal = (chosen: 'yellow' | 'blue') => {
        if (chosen === crate.requiredSeal) {
          const nextSeals = { ...loopRef.current.sealedBoxes, [crate.id]: chosen };
          loopRef.current.sealedBoxes = nextSeals;
          const total = Object.keys(nextSeals).length;
          setSealedCount(total);
          setActiveDialog(null);
          foleyRef.current?.playPaper();
          koiRef.current?.burst(crate.x / TRAIN_W, 0.62, chosen === 'yellow' ? '#facc15' : '#38bdf8', {
            count: 16,
            speed: 130,
          });
          if (total >= 3) {
            unlockCurrentDoor('✨ 全部 3 只货箱已正确封缄！06 号蒸汽驾驶舱重门已亮绿灯！');
          } else {
            pushToast(`✅ ${crate.label}已贴上正确封条（进度 ${total}/3）`, 'good', 2800);
          }
        } else {
          setActiveDialog(null);
          adjustSan(
            -14,
            crate.isLiving
              ? '⚠️ 贴错封条！活物货箱在光束下发出抓挠异响，须用【黄符封条】镇压！'
              : '⚠️ 贴错封条！安静寄件箱误贴黄符引起波动，请改贴【蓝验封条】！'
          );
        }
      };

      const options: ChoiceOption[] = [];
      if (!lightOn) {
        options.push({
          label: '🔦 立刻打开手电筒照亮查验',
          tone: 'gold',
          onSelect: () => {
            loopRef.current.flashlightOn = true;
            setFlashlightOn(true);
            handleCrateInteract(crate);
          },
        });
      }
      options.push(
        {
          label: '🟨 贴黄符封条（镇压活物异常箱）',
          tone: 'gold',
          onSelect: () => applySeal('yellow'),
        },
        {
          label: '🟦 贴蓝验封条（放行安静寄件箱）',
          tone: 'primary',
          onSelect: () => applySeal('blue'),
        },
        {
          label: '暂不操作',
          tone: 'neutral',
          onSelect: () => setActiveDialog(null),
        }
      );

      setActiveDialog({
        title: `${crate.label} 查验封缄`,
        emoji: '📦',
        badge: lightOn ? '手电已照射' : '昏暗未照射',
        body: bodyLines,
        options,
      });
    },
    [adjustSan, pushToast, unlockAnomaly, unlockCurrentDoor]
  );

  const interactWithHotspot = useCallback(
    (hs: TrainHotspot) => {
      const s = loopRef.current;
      if (s.dawnAnimatingTo) return;
      if (hs.anomalyId && hs.kind !== 'npc' && hs.id !== 'red_brake') {
        unlockAnomaly(hs.anomalyId);
      }

      // ---- CARRIAGE 0: Hard Seat ----
      if (hs.id === 'seat12_mug') {
        collectNote('note_01_seat44');
        s.inspectedSeat12 = true;
        const note = getTruthNoteById('note_01_seat44');
        setActiveDialog({
          title: '12号座茶桌 · 搪瓷杯底字条',
          emoji: '📝',
          badge: '真相笔记 #1',
          body: [
            '你轻轻抬起斑驳的蓝边搪瓷茶杯，底面压着一张被折得方方正正的铅笔便签。',
            note ? `「${note.text}」` : '',
          ],
          noteHighlight: '已自动收录至《乘客须知手册 → 前任乘客批注》',
          options: [
            {
              label: '记下了，合上字条',
              tone: 'primary',
              onSelect: () => {
                setActiveDialog(null);
                if (loopRef.current.inspectedSeat44 && !loopRef.current.doorUnlocked) {
                  unlockCurrentDoor('✨ 你已查明 12 号字条与 44 号异常座，02 号餐车门禁亮绿！');
                }
              },
            },
          ],
        });
        return;
      }

      if (hs.id === 'strap_anomaly') {
        unlockAnomaly('anomaly_swaying_straps');
        setActiveDialog({
          title: '逆向摆动的皮质吊环',
          emoji: '🪢',
          badge: '异常观察 K-03',
          body: [
            '整排吊环都在随列车惯性轻晃，唯独这一枚棕红色拉环正逆着方向大幅摆动。',
            '每当它开始加速摇摆，就意味着列车即将驶入无名深山隧道——届时会有 3 秒全车熄灯。',
          ],
          noteHighlight: '提示：灯管闪烁时请提前按住 Space 或底部【🙈 闭眼】直至照明恢复！',
          options: [{ label: '明白了', tone: 'primary', onSelect: () => setActiveDialog(null) }],
        });
        return;
      }

      if (hs.id === 'seat44_shadow') {
        setActiveDialog({
          title: '车尾 44 号异常座椅',
          emoji: '🪑',
          badge: '高危异常 K-02',
          body: [
            '官方守则第 2 条写明：01 号硬座车厢仅编排 1 至 42 号座位。',
            '眼前这张 44 号绿皮座椅的白蕾丝椅套上，竟静静投着一道不属于任何人的淡淡坐影……',
          ],
          options: [
            {
              label: '✍️ 避开不坐，冷静记录异常特征',
              tone: 'safe',
              onSelect: () => {
                unlockAnomaly('anomaly_seat44');
                loopRef.current.inspectedSeat44 = true;
                setActiveDialog(null);
                if (loopRef.current.inspectedSeat12 && !loopRef.current.doorUnlocked) {
                  unlockCurrentDoor('✨ 你遵守了座位核对守则！02 号餐车联动门已解锁！');
                } else {
                  pushToast('✅ 已避开 44 号座并记录异常。别忘了查看 12 号茶桌或渡过一次停电！', 'good');
                }
              },
            },
            {
              label: '🪑 走近坐下歇一会儿',
              tone: 'danger',
              onSelect: () => {
                unlockAnomaly('anomaly_seat44');
                setActiveDialog(null);
                adjustSan(-20, '❄️ 刚一坐下，冰冷的椅套仿佛贴上了另一道呼吸！你猛然起身退开');
              },
            },
          ],
        });
        return;
      }

      if (hs.id === 'door_01') {
        if (s.doorUnlocked) {
          enterCarriage(1);
        } else {
          pushToast('🔴 门禁红灯中：请渡过一次 3 秒隧道停电，或核验 12 号座字条与 44 号座！', 'warn');
        }
        return;
      }

      // ---- CARRIAGE 1: Dining Car ----
      if (hs.id === 'dining_menu') {
        collectNote('note_02_menu');
        const note = getTruthNoteById('note_02_menu');
        setActiveDialog({
          title: '黑板夜宵价目表',
          emoji: '📋',
          badge: '真相笔记 #2',
          body: [
            '正面写着：「清汤素面 12元」、「热茶 4元」，最末行的「红烧肉」价格被涂抹得模糊不清。',
            note ? `翻转黑板角落，藏着厨工的粉笔细字：「${note.text}」` : '',
          ],
          noteHighlight: '仔细观察右侧猫头鹰乘务员的胸前徽章颜色与车底投影！',
          options: [{ label: '记住了', tone: 'primary', onSelect: () => setActiveDialog(null) }],
        });
        return;
      }

      if (hs.id === 'noodle_table') {
        unlockAnomaly('anomaly_cold_steam');
        if (!s.drankWarmBroth) {
          s.drankWarmBroth = true;
          adjustSan(12, '🍜 你在靠窗餐桌喝下温热牛奶与清汤，寒意消散了不少');
        } else {
          pushToast('🍜 碗里的清汤已喝完，胃里还留着令人安心的暖意。', 'info');
        }
        return;
      }

      if (hs.id === 'steward_cart') {
        if (s.stewardRespawnTimer > 0) {
          pushToast('⏳ 另一位乘务员正在餐车后厨推车走来，请稍候片刻……', 'info');
          return;
        }
        const isFakeNow = s.stewardIsFake;
        setActiveDialog({
          title: '猫头鹰乘务员 · 夜间供餐',
          emoji: '🦉',
          badge: '观察画面徽章与地面投影',
          body: [
            '猫头鹰侍者微笑着掀开一角餐车盖布，礼貌询问：「深夜寒凉，乘客想来一份热腾腾的夜宵吗？」',
            '（请先看清画面中乘务员胸口徽章是【金色】还是【暗红】，以及推车下方是否投有阴影！）',
          ],
          options: [
            {
              label: '🍜 点一份 12 元清汤素面',
              sublabel: '仅当真乘务员（金徽＋有影）值班时安全',
              tone: 'safe',
              onSelect: () => {
                setActiveDialog(null);
                if (!isFakeNow) {
                  unlockAnomaly('anomaly_cold_steam');
                  unlockCurrentDoor('✨ 真猫头鹰乘务员为你端上热气腾腾的清汤素面，03 号软卧门禁亮绿！');
                } else {
                  unlockAnomaly('anomaly_owl_steward');
                  adjustSan(-20, '⚠️ 它的徽章泛着暗红、车底空无阴影！这是伪装乘务员');
                }
              },
            },
            {
              label: '🍲 点无标价「特供红烧肉」',
              sublabel: '散发甜腥雾气的神秘菜肴',
              tone: 'danger',
              onSelect: () => {
                unlockAnomaly('anomaly_red_pork');
                setActiveDialog(null);
                adjustSan(-22, '⚠️ 铜盖掀开溢出昏沉甜雾，未标价的食物绝不能点');
              },
            },
            {
              label: '🙇 低头礼貌谢绝',
              sublabel: '识破暗红徽章伪装者时的保命对策',
              tone: 'primary',
              onSelect: () => {
                setActiveDialog(null);
                if (isFakeNow) {
                  unlockAnomaly('anomaly_owl_steward');
                  loopRef.current.stewardRespawnTimer = 1.4;
                  loopRef.current.stewardIsFake = false;
                  setStewardIsFakeUI(false);
                  foleyRef.current?.playPaper();
                  pushToast('✨ 识破暗红徽章伪装者！它悄然退入幕后，佩戴金徽的真乘务员正推车走来！', 'good', 4000);
                } else {
                  pushToast('🦉 金徽乘务员微微鞠躬：「明白，需要 12 元清汤素面时随时叫我哦。」', 'info');
                }
              },
            },
          ],
        });
        return;
      }

      if (hs.id === 'door_02') {
        if (s.doorUnlocked) {
          enterCarriage(2);
        } else {
          pushToast('🔴 门禁红灯中：先识破伪装乘务员，再向真金徽乘务员点一份清汤素面！', 'warn');
        }
        return;
      }

      // ---- CARRIAGE 2: Sleeper Car ----
      if (hs.id === 'bunk_note') {
        collectNote('note_03_knock');
        const note = getTruthNoteById('note_03_knock');
        setActiveDialog({
          title: '7号下铺木框刻痕 & 褪色车票',
          emoji: '✏️',
          badge: '真相笔记 #3',
          body: [
            '木质隔板内侧刻着一行极深的应急口诀，梯缝里还夹着一张目的地在「404」与「晨曦」间闪烁的旧车票。',
            note ? `「${note.text}」` : '',
          ],
          options: [{ label: '收好线索', tone: 'primary', onSelect: () => setActiveDialog(null) }],
        });
        return;
      }

      if (hs.id === 'bunk_shelter') {
        unlockAnomaly('anomaly_curtain_breath');
        setActiveDialog({
          title: '条纹棉布床帘躲避点',
          emoji: '🛏️',
          badge: '安全掩体',
          body: [
            '厚实的条纹棉布床帘能完全遮蔽走廊门外的视线。',
            s.knockKind === 'fake'
              ? '门外正传来【急促连敲】！关闭弹窗后，请站在床帘前长按 Space 或底部【🙈 闭眼/屏息】约 2.5 秒直至脚步远去！'
              : '门外此刻是沉稳的【三轻一重】节奏，那是真蓝制服列车员，可以直接去磨砂门查票。',
          ],
          options: [
            {
              label: '明白，准备屏息 / 查票',
              tone: 'primary',
              onSelect: () => setActiveDialog(null),
            },
          ],
        });
        return;
      }

      if (hs.id === 'corridor_door_knock') {
        const curKind = s.knockKind;
        const rhythmDisplay =
          curKind === 'real'
            ? '•  •  •  ——  （三轻一重 · 沉稳规律）'
            : '• • • • • •  （急促凌乱的连续拍击！）';
        setActiveDialog({
          title: '磨砂走廊查票门',
          emoji: '🚪',
          badge: curKind === 'real' ? '节奏：三轻一重' : '节奏：急促连敲',
          body: [
            `磨砂玻璃门外传来清晰的叩击声：${rhythmDisplay}`,
            '是否拉开滑门出示软卧车票？',
          ],
          options: [
            {
              label: '🔊 再仔细听一遍敲门节奏',
              tone: 'neutral',
              onSelect: () => {
                if (curKind === 'real' || curKind === 'fake') {
                  foleyRef.current?.playKnockPattern(curKind);
                }
              },
            },
            {
              label: '🎫 拉开滑门，出示车票',
              tone: curKind === 'real' ? 'safe' : 'danger',
              onSelect: () => {
                setActiveDialog(null);
                if (curKind === 'real') {
                  adjustSan(8, '🎫 深蓝制服的真列车员在车票上盖下清晰检票章，并递给你一颗安神薄荷糖');
                  unlockCurrentDoor('✨ 夜间查票通过！04 号洗手间回廊联动门已亮绿灯！');
                } else {
                  unlockAnomaly('anomaly_knocking');
                  adjustSan(-20, '⚠️ 门外是一片扭曲低语的黑影！你猛力拉回滑门——快躲进条纹床帘屏息！');
                }
              },
            },
            {
              label: '🛏️ 暂不开门，退回床帘旁',
              tone: 'primary',
              onSelect: () => setActiveDialog(null),
            },
          ],
        });
        return;
      }

      if (hs.id === 'door_03') {
        if (s.doorUnlocked) {
          enterCarriage(3);
        } else {
          pushToast('🔴 门禁红灯中：先在床帘屏息躲过急促敲门，再为「三轻一重」的真列车员开门查票！', 'warn');
        }
        return;
      }

      // ---- CARRIAGE 3: Washroom Corridor ----
      if (hs.id === 'fog_window') {
        collectNote('note_04_mirror');
        const note = getTruthNoteById('note_04_mirror');
        setActiveDialog({
          title: '霜雾玻璃窗 · 倒写血霜警告',
          emoji: '❄️',
          badge: '揭穿官方守则第 5 条！',
          body: [
            '冰冷的窗霜上被人焦急地划出反字，彻底推翻了乘客手册里的第 5 条官方守则！',
            note ? `「${note.text}」` : '',
          ],
          noteHighlight: '已用铅笔划掉手册中的第 5 条伪造守则！',
          options: [{ label: '牢记真相', tone: 'primary', onSelect: () => setActiveDialog(null) }],
        });
        return;
      }

      if (hs.id === 'red_faucet') {
        if (!s.faucetRed) {
          collectNote('note_05_faucet');
          pushToast('🚰 青铜阀门已经拧紧，不再滴落诡异红液。肥皂盒下的刻字也已收录。', 'info');
          return;
        }
        setActiveDialog({
          title: '滴落红液的铆钉铜水龙头',
          emoji: '🚰',
          badge: '高危异常 K-11',
          body: [
            '青铜鹅颈龙头正一滴一滴落下黏稠的暗红液体。官方守则第 5 条竟让你用它洗净双手……',
            '肥皂盒下方似乎露出了一枚刻字铜片的一角。',
          ],
          options: [
            {
              label: '🔧 一把拧紧青铜阀门，并取走肥皂盒下刻字',
              tone: 'safe',
              onSelect: () => {
                loopRef.current.faucetRed = false;
                setFaucetRedUI(false);
                foleyRef.current?.playFaucet();
                collectNote('note_05_faucet');
                setActiveDialog(null);
                pushToast('✨ 红液水龙头已彻底拧紧！铜片刻字（真相笔记 #5）已收录！', 'good', 3600);
              },
            },
            {
              label: '🩸 按照守则第 5 条，用红锈水洗手',
              tone: 'danger',
              onSelect: () => {
                unlockAnomaly('anomaly_red_faucet');
                setActiveDialog(null);
                adjustSan(-20, '❄️ 冰凉黏稠的红液沾上指尖，铜镜里的倒影骤然清晰了一瞬');
              },
            },
          ],
        });
        return;
      }

      if (hs.id === 'copper_mirror') {
        setActiveDialog({
          title: '黄铜椭圆形铜镜',
          emoji: '🪞',
          badge: '规则陷阱考验',
          body: [
            '廊灯微微闪烁。你用余光瞥见铜镜里的自己，停步后竟然还慢了半拍才转过头……',
            '你要如何通过这面镜子？',
          ],
          options: [
            {
              label: '🚶‍♂️ 背对镜子，低头倒退通过',
              sublabel: '遵循雾窗血霜字条的保命方法',
              tone: 'safe',
              onSelect: () => {
                unlockAnomaly('anomaly_mirror_lag');
                loopRef.current.passedMirror = true;
                loopRef.current.facing = 'left';
                setActiveDialog(null);
                unlockCurrentDoor('✨ 你背对铜镜冷静倒退通过，镜中异样迅速归于沉寂！05 号行李车门已解锁！');
              },
            },
            {
              label: '🪞 遵守第 5 条，盯着镜子整理衣领',
              sublabel: '官方手册宣称的“水银折射校准法”',
              tone: 'danger',
              onSelect: () => {
                unlockAnomaly('anomaly_mirror_lag');
                setActiveDialog(null);
                adjustSan(-20, '⚠️ 镜中倒影冲你慢半拍地歪头微笑！第 5 条守则是致命陷阱');
              },
            },
          ],
        });
        return;
      }

      if (hs.id === 'door_04') {
        if (s.doorUnlocked) {
          enterCarriage(4);
        } else {
          pushToast('🔴 门禁红灯中：先查阅雾窗警告、拧紧红水龙头并背对铜镜倒退通过！', 'warn');
        }
        return;
      }

      // ---- CARRIAGE 4: Postal Luggage Car ----
      if (hs.id === 'mail_sack') {
        collectNote('note_06_seals');
        const note = getTruthNoteById('note_06_seals');
        setActiveDialog({
          title: 'K404 帆布邮袋夹层清单',
          emoji: '📮',
          badge: '真相笔记 #6',
          body: [
            '邮袋中塞满十年前未寄出的明信片，夹层里压着夜班押运员的封条操作清单：',
            note ? `「${note.text}」` : '',
          ],
          options: [{ label: '记住了，打开手电去查木箱', tone: 'primary', onSelect: () => setActiveDialog(null) }],
        });
        return;
      }

      if (hs.id === 'luggage_shelter') {
        collectNote('note_07_blue_brake');
        const note = getTruthNoteById('note_07_blue_brake');
        setActiveDialog({
          title: '旧皮箱堆暗格 · 原任列车长日志',
          emoji: '🧳',
          badge: '关键真相笔记 #7 · 揭穿守则第 8 条！',
          body: [
            '你在复古皮箱堆的夹层暗格里摸出一本深蓝皮日志，扉页签着「原任列车长 · 沈渡」。',
            note ? `「${note.text}」` : '',
            '（此外，墨紫黑雾巡游而来时，站在此皮箱堆前按住 Space 或底部【🙈 闭眼/屏息】即可安全躲藏！）',
          ],
          noteHighlight: '已划掉手册中的第 8 条伪造守则！记住：【蓝色制动阀】才是真破晓！',
          options: [{ label: '铭记于心', tone: 'gold', onSelect: () => setActiveDialog(null) }],
        });
        return;
      }

      if (hs.id === 'crate_a' || hs.id === 'crate_b' || hs.id === 'crate_c') {
        const spec = LUGGAGE_CRATES.find((c) => c.id === hs.id);
        if (spec) handleCrateInteract(spec);
        return;
      }

      if (hs.id === 'door_05') {
        if (s.doorUnlocked) {
          enterCarriage(5);
        } else {
          pushToast('🔴 门禁红灯中：请用手电查验 A/B/C 三只木箱并贴上正确封条！', 'warn');
        }
        return;
      }

      // ---- CARRIAGE 5: Locomotive Cab ----
      if (hs.id === 'pressure_gauge') {
        collectNote('note_08_whistle');
        const note = getTruthNoteById('note_08_whistle');
        setActiveDialog({
          title: '蒸汽压力表 · 暗格铅笔海图',
          emoji: '🧭',
          badge: '真相笔记 #8',
          body: [
            '三枚黄铜压力表微微颤动，表盘下方贴着一张绘有潮汐灯塔的铅笔海图。',
            note ? `「${note.text}」` : '',
          ],
          noteHighlight: `当前已收集真相笔记：${Math.max(collectedNotesRef.current.length, 1)} / 8（集齐 ≥4 份可吹响隐藏黄铜哨！）`,
          options: [{ label: '收下海图', tone: 'gold', onSelect: () => setActiveDialog(null) }],
        });
        return;
      }

      if (hs.id === 'impostor_npc') {
        unlockAnomaly('anomaly_impostor_conductor');
        if (s.impostorDefeated) {
          pushToast('🎩 伪装列车长已被你逐条揭穿退作黑烟，现在可以操作控制台做出终局抉择！', 'good');
          return;
        }
        setImpostorStep(0);
        setImpostorRightCount(0);
        setImpostorFeedback(null);
        return;
      }

      if (hs.id === 'blue_brake' || hs.id === 'red_brake' || hs.id === 'brass_whistle') {
        if (!s.impostorDefeated) {
          setActiveDialog({
            title: '伪装列车长挡在控制台前',
            emoji: '🎩',
            badge: '需要先完成规则对质',
            body: [
              '黑影伸手按住控制台，低声笑道：「别急着碰拉杆，乘客。先回答我三个关于乘车守则的问题再说吧。」',
            ],
            options: [
              {
                label: '⚖️ 立刻展开三轮规则对质！',
                tone: 'gold',
                onSelect: () => {
                  setActiveDialog(null);
                  unlockAnomaly('anomaly_impostor_conductor');
                  setImpostorStep(0);
                  setImpostorRightCount(0);
                  setImpostorFeedback(null);
                },
              },
              {
                label: '先看看压力表旁的线索',
                tone: 'neutral',
                onSelect: () => setActiveDialog(null),
              },
            ],
          });
          return;
        }

        if (hs.id === 'blue_brake') {
          setActiveDialog({
            title: '🔵 蓝色紧急制动阀',
            emoji: '🔵',
            badge: '终局抉择',
            body: [
              '沉重冰凉的蓝漆拉杆静静立在控制台中央。原任列车长沈渡的日志写着：唯有拉下它，列车才能冲破午夜浓雾、驶向破晓。',
              '确定拉下【蓝色紧急制动阀】吗？',
            ],
            options: [
              {
                label: '🌅 果断拉下蓝色制动阀！',
                tone: 'primary',
                onSelect: () => triggerEndingWithTransition('dawn'),
              },
              { label: '再想想', tone: 'neutral', onSelect: () => setActiveDialog(null) },
            ],
          });
          return;
        }

        if (hs.id === 'red_brake') {
          unlockAnomaly('anomaly_red_brake');
          setActiveDialog({
            title: '🔴 红色紧急制动阀',
            emoji: '🔴',
            badge: '危险诱饵',
            body: [
              '刺眼的猩红拉杆仿佛在低声催促你结束漫长黑夜。官方守则第 8 条极力要求你拉下它停靠「404 站」。',
              '确定要拉下【红色紧急制动阀】吗？',
            ],
            options: [
              {
                label: '🔴 拉下红色制动阀（停靠 404 站）',
                tone: 'danger',
                onSelect: () => triggerEndingWithTransition('passenger404'),
              },
              { label: '收回手，绝不中计', tone: 'safe', onSelect: () => setActiveDialog(null) },
            ],
          });
          return;
        }

        if (hs.id === 'brass_whistle') {
          unlockAnomaly('anomaly_brass_whistle');
          const noteCount = collectedNotesRef.current.length;
          const canBlow = noteCount >= 4;
          setActiveDialog({
            title: '📯 原任列车长 · 隐藏黄铜气笛',
            emoji: '📯',
            badge: canBlow ? '隐藏真结局条件达成！' : `需收集 ≥4 份真相笔记（当前 ${noteCount}/4）`,
            body: canBlow
              ? [
                  `你已集齐 ${noteCount} 份前任乘客与沈渡留下的真相笔记，彻底识破了整趟 K404 列车的规则谎言！`,
                  '这枚温润的旧黄铜哨在掌心泛起淡淡金芒。是否吹响它，涤净黑雾、接管晨曦专列？',
                ]
              : [
                  `这枚旧黄铜哨刻着「晨曦专线 · 沈渡」，但你目前仅收集了 ${noteCount}/4 份真相笔记，尚不足以唤醒它的净化共鸣。`,
                  '（提示：可以先查阅左侧蒸汽压力表下的铅笔海图，或拉下蓝色紧急制动阀迎接破晓真结局！）',
                ],
            options: canBlow
              ? [
                  {
                    label: '📯 吹响黄铜哨 · 成为新任晨曦列车长！',
                    tone: 'gold',
                    onSelect: () => triggerEndingWithTransition('conductor'),
                  },
                  { label: '稍后再定', tone: 'neutral', onSelect: () => setActiveDialog(null) },
                ]
              : [{ label: '明白了', tone: 'neutral', onSelect: () => setActiveDialog(null) }],
          });
        }
      }
    },
    [
      adjustSan,
      collectNote,
      enterCarriage,
      handleCrateInteract,
      pushToast,
      triggerEndingWithTransition,
      unlockAnomaly,
      unlockCurrentDoor,
    ]
  );

  // ============================================================================
  // Impostor Conductor 3-Question Cross-Examination Handler
  // ============================================================================

  const handleImpostorAnswer = useCallback(
    (isCorrect: boolean, feedback: string) => {
      if (impostorStep === null) return;
      const nextRight = isCorrect ? impostorRightCount + 1 : impostorRightCount;
      setImpostorRightCount(nextRight);
      setImpostorFeedback(feedback);

      if (!isCorrect) {
        adjustSan(-15);
      } else {
        foleyRef.current?.playPaper();
        koiRef.current?.burst(0.5, 0.42, '#fbbf24', { count: 16, speed: 130 });
      }

      const nextStep = impostorStep + 1;
      if (impostorTimeoutRef.current !== null) {
        window.clearTimeout(impostorTimeoutRef.current);
      }
      impostorTimeoutRef.current = window.setTimeout(() => {
        impostorTimeoutRef.current = null;
        if (phaseRef.current !== 'playing') return;
        if (loopRef.current.san <= 0) {
          setImpostorStep(null);
          return;
        }
        if (nextStep < IMPOSTOR_QUESTIONS.length) {
          setImpostorStep(nextStep);
          setImpostorFeedback(null);
        } else {
          setImpostorStep(null);
          setImpostorFeedback(null);
          if (nextRight >= 2) {
            loopRef.current.impostorDefeated = true;
            setImpostorDefeated(true);
            foleyRef.current?.playDoorUnlock();
            koiRef.current?.burst(0.5, 0.5, '#38bdf8', { count: 28, speed: 170 });
            pushToast(
              `✨ 对质大捷（答对 ${nextRight}/3）！伪装列车长破绽百出退作黑烟，控制台制动阀与黄铜哨已解锁！`,
              'good',
              4800
            );
          } else {
            adjustSan(-15, `⚠️ 仅答对 ${nextRight}/3 题，被伪装者的诡辩震慑！请先翻阅规则手册与笔记后再质问`);
          }
        }
      }, 1150);
    },
    [adjustSan, impostorRightCount, impostorStep, pushToast]
  );

  // ============================================================================
  // Keyboard Controls (Global Escape modal close + Playing movement/actions)
  // ============================================================================

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showManual) {
          setShowManual(false);
          return;
        }
        if (showArchive) {
          setShowArchive(false);
          return;
        }
        if (showEndingsModal) {
          setShowEndingsModal(false);
          return;
        }
        if (activeDialog) {
          setActiveDialog(null);
          return;
        }
        if (impostorStep !== null && !impostorFeedback) {
          setImpostorStep(null);
          return;
        }
        return;
      }
      if (phase !== 'playing') return;
      if (e.key === 'Tab') {
        e.preventDefault();
        setShowManual((v) => !v);
        return;
      }
      if (dialogOpenRef.current) return;

      const s = loopRef.current;
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        s.keyLeft = true;
        s.walkTargetX = null;
        s.pendingHotspotId = null;
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        s.keyRight = true;
        s.walkTargetX = null;
        s.pendingHotspotId = null;
      } else if (e.key === ' ') {
        e.preventDefault();
        s.holdHide = true;
        setIsHoldingHide(true);
      } else if (e.key === 'f' || e.key === 'F') {
        s.flashlightOn = !s.flashlightOn;
        setFlashlightOn(s.flashlightOn);
        foleyRef.current?.playPaper();
      } else if (e.key === 'e' || e.key === 'E' || e.key === 'Enter') {
        const hs = findClosestHotspot(s.carriageIndex, s.playerX);
        if (hs) {
          interactWithHotspot(hs);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const s = loopRef.current;
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        s.keyLeft = false;
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        s.keyRight = false;
      } else if (e.key === ' ') {
        s.holdHide = false;
        setIsHoldingHide(false);
      }
    };

    const onBlur = () => {
      const s = loopRef.current;
      s.keyLeft = false;
      s.keyRight = false;
      s.holdHide = false;
      setIsHoldingHide(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [activeDialog, impostorFeedback, impostorStep, interactWithHotspot, phase, showArchive, showEndingsModal, showManual]);

  // ============================================================================
  // Main 60FPS Simulation & Canvas Render Loop
  // ============================================================================

  useEffect(() => {
    if (phase !== 'playing') return;
    let rafId = 0;
    let lastTs = performance.now();
    let hudSyncAccum = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const tSec = now / 1000;
      const s = loopRef.current;
      const paused = dialogOpenRef.current;

      // Dawn transition animation (runs even when dialog closed)
      if (s.dawnAnimatingTo) {
        s.endingDawnProgress = Math.min(1, s.endingDawnProgress + dt * 0.48);
        if (s.endingDawnProgress >= 1) {
          const target = s.dawnAnimatingTo;
          s.dawnAnimatingTo = null;
          finalizeEnding(target);
          return;
        }
      }

      if (!paused && !s.dawnAnimatingTo) {
        // Subtle periodic rail clack-clack foley
        s.railClackTimer -= dt;
        if (s.railClackTimer <= 0) {
          s.railClackTimer = 2.6;
          foleyRef.current?.playRailClack();
        }

        // Hiding vs Eyes Closed when holding Space / mobile button
        const shelterX = getShelterX(s.carriageIndex);
        if (s.holdHide) {
          if (shelterX !== null && Math.abs(s.playerX - shelterX) <= 78) {
            s.hiding = true;
            s.eyesClosed = false;
            s.playerX += (shelterX - s.playerX) * Math.min(1, dt * 10);
          } else {
            s.hiding = false;
            s.eyesClosed = true;
          }
          s.walking = false;
          s.walkTargetX = null;
        } else {
          s.hiding = false;
          s.eyesClosed = false;

          // Horizontal walk via keyboard/touch OR click-to-walk target
          let moveDir = 0;
          if (s.keyLeft && !s.keyRight) moveDir = -1;
          else if (s.keyRight && !s.keyLeft) moveDir = 1;

          const speed = 152;
          if (moveDir !== 0) {
            s.playerX = Math.max(52, Math.min(588, s.playerX + moveDir * speed * dt));
            s.facing = moveDir < 0 ? 'left' : 'right';
            s.walking = true;
          } else if (s.walkTargetX !== null) {
            const diff = s.walkTargetX - s.playerX;
            if (Math.abs(diff) <= 5) {
              s.playerX = s.walkTargetX;
              s.walkTargetX = null;
              s.walking = false;
              if (s.pendingHotspotId) {
                const pendingId = s.pendingHotspotId;
                s.pendingHotspotId = null;
                const carriage = getCarriageByIndex(s.carriageIndex);
                const hs = carriage.hotspots.find((h) => h.id === pendingId);
                if (hs) {
                  interactWithHotspot(hs);
                }
              }
            } else {
              const dir = diff > 0 ? 1 : -1;
              s.playerX = Math.max(52, Math.min(588, s.playerX + dir * speed * dt));
              s.facing = dir < 0 ? 'left' : 'right';
              s.walking = true;
            }
          } else {
            s.walking = false;
          }
        }

        // ---- Carriage-Specific Live Hazards ----
        s.flickerIntensity = 0;

        if (s.carriageIndex === 0) {
          // Carriage 0: Periodic 3.2s Tunnel Blackout with 2.6s Pre-Warning
          if (s.blackoutPhase === 'idle') {
            s.blackoutTimer -= dt;
            if (s.blackoutTimer <= 0) {
              s.blackoutPhase = 'warning';
              s.blackoutElapsed = 0;
              s.blackoutEyesHeld = 0;
              s.blackoutPunished = false;
              setHazardBanner({
                text: '⚡ 车厢灯光开始闪烁！3秒内按住 Space 或【🙈 闭眼装睡】！',
                tone: 'warn',
              });
            }
          } else if (s.blackoutPhase === 'warning') {
            s.blackoutElapsed += dt;
            s.flickerIntensity = 0.25 + 0.42 * Math.abs(Math.sin(tSec * 14));
            if (s.blackoutElapsed >= 2.6) {
              s.blackoutPhase = 'active';
              s.blackoutElapsed = 0;
              unlockAnomaly('anomaly_blackout_3s');
              setHazardBanner({
                text: '🌑 全车隧道停电（3.2秒）！保持【闭眼装睡】切勿张望！',
                tone: 'danger',
              });
            }
          } else if (s.blackoutPhase === 'active') {
            s.blackoutElapsed += dt;
            if (s.eyesClosed) {
              s.blackoutEyesHeld += dt;
            } else if (s.blackoutElapsed > 1.15 && !s.blackoutPunished) {
              s.blackoutPunished = true;
              adjustSan(-18, '🌑 停电时你睁着眼睛张望，一道冰冷视线自 44 号座扫过');
            }
            if (s.blackoutElapsed >= 3.2) {
              s.blackoutPhase = 'idle';
              s.blackoutTimer = 13.5;
              if (s.blackoutEyesHeld >= 1.8 && !s.blackoutPunished) {
                s.survivedBlackout = true;
                setHazardBanner({
                  text: '✨ 灯光恢复！你安然闭眼渡过了三秒隧道黑幕！',
                  tone: 'safe',
                });
                if (!s.doorUnlocked) {
                  unlockCurrentDoor('✨ 安全渡过 3 秒隧道停电！02 号餐车联动门已亮绿灯！');
                }
              } else {
                setHazardBanner(null);
              }
            }
          }
        } else if (s.carriageIndex === 1) {
          // Carriage 1: Owl Steward subtle patrol sway
          if (s.stewardRespawnTimer > 0) {
            s.stewardRespawnTimer = Math.max(0, s.stewardRespawnTimer - dt);
            s.stewardX = 510 - (1 - s.stewardRespawnTimer / 1.4) * 56;
          } else {
            s.stewardX = 454 + Math.sin(tSec * 0.75) * 18;
          }
        } else if (s.carriageIndex === 2) {
          // Carriage 2: Sleeper Knock Rhythm & Curtain Breath-Hold
          if (!s.doorUnlocked && (s.knockKind === 'fake' || s.knockKind === 'real')) {
            s.knockBeatTimer -= dt;
            if (s.knockBeatTimer <= 0) {
              s.knockBeatTimer = s.knockKind === 'fake' ? 3.8 : 4.4;
              foleyRef.current?.playKnockPattern(s.knockKind);
            }
            s.flickerIntensity = s.knockBeatTimer > 2.2 ? 0.32 : 0.08;

            if (s.knockKind === 'fake') {
              if (s.hiding) {
                s.knockHideProgress = Math.min(2.5, s.knockHideProgress + dt);
                if (s.knockHideProgress >= 2.5) {
                  s.survivedFakeKnock = true;
                  s.knockKind = 'real';
                  s.knockBeatTimer = 0.8;
                  s.knockHideProgress = 0;
                  setKnockKindUI('real');
                  setKnockHidePct(0);
                  unlockAnomaly('anomaly_knocking');
                  unlockAnomaly('anomaly_curtain_breath');
                  pushToast(
                    '✨ 急促拍门声渐渐远去……片刻后，门外响起了沉稳的【三轻一重】敲门声！',
                    'good',
                    4400
                  );
                }
              } else if (s.knockHideProgress > 0) {
                s.knockHideProgress = Math.max(0, s.knockHideProgress - dt * 0.8);
              }
            }
          }
        } else if (s.carriageIndex === 3) {
          // Carriage 3: Subtle periodic corridor lamp flicker (triggers live mirror lag!)
          const wave = Math.sin(tSec * 1.15);
          s.flickerIntensity = wave > 0.55 ? (wave - 0.55) * (s.faucetRed ? 0.95 : 0.45) : 0;
        } else if (s.carriageIndex === 4) {
          // Carriage 4: Patrolling Black Mist every ~12s
          if (s.mistX === null) {
            s.mistCooldown -= dt;
            if (s.mistCooldown <= 2.4 && s.mistCooldown > 0) {
              setHazardBanner({
                text: '🌫️ 货厢深处寒意骤升！墨紫黑雾即将巡游，快前往【旧皮箱堆】躲藏！',
                tone: 'warn',
              });
            }
            if (s.mistCooldown <= 0) {
              s.mistDir = s.mistDir === -1 ? 1 : -1;
              s.mistX = s.mistDir === -1 ? 610 : 30;
              s.mistHitThisPass = false;
              unlockAnomaly('anomaly_black_mist');
              setHazardBanner({
                text: '🌫️ 墨紫黑雾正在过道巡游！站在【旧皮箱堆】前长按【🙈 屏息】躲藏！',
                tone: 'danger',
              });
            }
          } else {
            s.mistX += s.mistDir * 74 * dt;
            if (!s.hiding && !s.mistHitThisPass && Math.abs(s.mistX - s.playerX) < 34) {
              s.mistHitThisPass = true;
              adjustSan(-18, '🌫️ 巡游黑雾擦身而过，铁皮般的寒意侵入神经');
            }
            if (s.mistX < -30 || s.mistX > TRAIN_W + 30) {
              s.mistX = null;
              s.mistCooldown = 10.5;
              setHazardBanner(
                s.hiding
                  ? { text: '✨ 巡游黑雾已悄然散去，可以安全起身查验木箱了。', tone: 'safe' }
                  : null
              );
            }
          }
        }
      }

      // Determine nearby hotspot
      const near = findClosestHotspot(s.carriageIndex, s.playerX);
      s.nearbyHotspotId = near ? near.id : null;

      // Sync throttled HUD indicators (~10Hz)
      hudSyncAccum += dt;
      if (hudSyncAccum >= 0.1) {
        hudSyncAccum = 0;
        setNearbyHotspot((prev) => (prev?.id === near?.id ? prev : near));
        if (s.carriageIndex === 2) {
          setKnockHidePct(Math.round((s.knockHideProgress / 2.5) * 100));
        }
      }

      // Render crisp 640x360 pixel carriage frame
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const renderState: TrainRenderState = {
            carriageIndex: s.carriageIndex,
            time: tSec,
            playerX: s.playerX,
            facing: s.facing,
            walking: s.walking,
            hiding: s.hiding,
            eyesClosed: s.eyesClosed,
            flashlightOn: s.flashlightOn,
            san: s.san,
            blackoutActive: s.carriageIndex === 0 && s.blackoutPhase === 'active',
            flickerIntensity: s.flickerIntensity,
            mistX: s.carriageIndex === 4 ? s.mistX : null,
            stewardX: s.carriageIndex === 1 ? s.stewardX : null,
            stewardIsFake: s.stewardIsFake,
            faucetRed: s.faucetRed,
            sealedBoxes: s.sealedBoxes,
            doorUnlocked: s.doorUnlocked,
            hoveredHotspotId: s.hoveredHotspotId,
            nearbyHotspotId: s.nearbyHotspotId,
            character,
            endingDawnProgress: s.endingDawnProgress,
          };
          renderAnomalyTrainCarriage(ctx, renderState);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    adjustSan,
    character,
    finalizeEnding,
    interactWithHotspot,
    phase,
    pushToast,
    unlockAnomaly,
    unlockCurrentDoor,
  ]);

  // ============================================================================
  // Canvas Pointer (Hover & Click-to-Walk / Click-Hotspot)
  // ============================================================================

  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * TRAIN_W,
      y: ((e.clientY - rect.top) / rect.height) * TRAIN_H,
    };
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (dialogOpenRef.current) return;
    const pt = getCanvasCoords(e);
    if (!pt) return;
    const carriage = getCarriageByIndex(loopRef.current.carriageIndex);
    const hit = carriage.hotspots.find(
      (hs) => pt.x >= hs.x - 8 && pt.x <= hs.x + hs.w + 8 && pt.y >= hs.y - 8 && pt.y <= hs.y + hs.h + 8
    );
    loopRef.current.hoveredHotspotId = hit ? hit.id : null;
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (dialogOpenRef.current || loopRef.current.dawnAnimatingTo) return;
    const pt = getCanvasCoords(e);
    if (!pt) return;
    const s = loopRef.current;
    const carriage = getCarriageByIndex(s.carriageIndex);
    const hit = carriage.hotspots.find(
      (hs) => pt.x >= hs.x - 10 && pt.x <= hs.x + hs.w + 10 && pt.y >= hs.y - 10 && pt.y <= hs.y + hs.h + 10
    );

    if (hit) {
      const targetX = Math.max(52, Math.min(588, hit.x + hit.w / 2));
      if (Math.abs(s.playerX - targetX) <= 84) {
        s.facing = targetX >= s.playerX ? 'right' : 'left';
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        interactWithHotspot(hit);
      } else {
        s.walkTargetX = targetX;
        s.pendingHotspotId = hit.id;
      }
    } else {
      s.walkTargetX = Math.max(52, Math.min(588, pt.x));
      s.pendingHotspotId = null;
    }
  };

  // ============================================================================
  // Derived Helpers for HUD & Modals
  // ============================================================================

  const currentCarriage = useMemo(() => getCarriageByIndex(carriageIndex), [carriageIndex]);

  const contradictedRuleMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const id of collectedNotes) {
      const note = getTruthNoteById(id);
      if (note?.contradictsRuleNo) {
        map.set(note.contradictsRuleNo, note.id);
      }
    }
    return map;
  }, [collectedNotes]);

  const activeCorruptedRules = useMemo(() => {
    if (san >= 50) return [];
    const count = san < 28 ? 4 : 2;
    return SAN_CORRUPTED_RULES.slice(0, count);
  }, [san]);

  const objectiveShort = useMemo(() => {
    if (carriageIndex === 0) {
      return doorUnlocked ? '✅ 前往 02号餐车联动门' : '查 12号座字条 & 渡过3秒隧道停电';
    }
    if (carriageIndex === 1) {
      return doorUnlocked
        ? '✅ 前往 03号软卧联动门'
        : stewardIsFakeUI
        ? '识破暗红徽章伪乘务员并礼貌谢绝'
        : '向金徽真乘务员点 12元清汤素面';
    }
    if (carriageIndex === 2) {
      return doorUnlocked
        ? '✅ 前往 04号洗手间回廊'
        : knockKindUI === 'fake'
        ? '急促连敲！躲入条纹床帘长按屏息'
        : '三轻一重！去磨砂门向真列车员查票';
    }
    if (carriageIndex === 3) {
      return doorUnlocked
        ? '✅ 前往 05号邮政行李车'
        : faucetRedUI
        ? '看雾窗警告 · 拧红龙头 · 背对铜镜倒退'
        : '背对铜镜倒退通过（绝不对视）';
    }
    if (carriageIndex === 4) {
      return doorUnlocked
        ? '✅ 前往 06号蒸汽驾驶舱'
        : `手电查验并封缄木箱 (${sealedCount}/3) · 躲黑雾`;
    }
    return impostorDefeated
      ? `终局抉择：蓝闸/红闸/黄铜哨 (笔记 ${collectedNotes.length}/4)`
      : '与伪装列车长展开三轮规则对质';
  }, [
    carriageIndex,
    collectedNotes.length,
    doorUnlocked,
    faucetRedUI,
    impostorDefeated,
    knockKindUI,
    sealedCount,
    stewardIsFakeUI,
  ]);

  const sanBarColor =
    san >= 65
      ? 'from-emerald-400 to-teal-400'
      : san >= 50
      ? 'from-amber-400 to-yellow-400'
      : 'from-rose-500 via-fuchsia-600 to-red-600';

  const currentEnding = TRAIN_ENDINGS[endingId];

  // ============================================================================
  // Shared Sub-Modals (Rule Manual, Anomaly Archive, Endings Record)
  // ============================================================================

  const renderManualModal = () => {
    if (!showManual) return null;
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 backdrop-blur-xs"
        onClick={() => setShowManual(false)}
      >
        <div
          className="flex max-h-[calc(100dvh-16px)] w-full max-w-2xl flex-col overflow-hidden rounded-xl border-2 border-amber-500/60 bg-slate-950 text-amber-50 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-amber-500/30 bg-slate-900/95 px-3 py-2">
            <div className="flex items-center gap-2">
              <ScrollText className="h-4 w-4 text-amber-400" />
              <span className="text-sm font-bold tracking-wide text-amber-200">
                📜 《K404 次列车乘客须知手册》
              </span>
              {san < 50 && (
                <span className="rounded bg-rose-900/80 px-1.5 py-0.5 text-[10px] font-bold text-rose-200">
                  ⚠️ 红墨水污染中
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowManual(false)}
              className="rounded-lg border border-slate-700 bg-slate-800 p-1 text-slate-300 hover:bg-slate-700"
              aria-label="关闭手册"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Tabs */}
          <div className="flex gap-2 border-b border-slate-800 bg-slate-900/60 px-3 py-1.5 text-xs">
            <button
              type="button"
              onClick={() => setManualTab('rules')}
              className={`rounded-md px-3 py-1 font-bold transition ${
                manualTab === 'rules'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              官方守则（10条）
            </button>
            <button
              type="button"
              onClick={() => setManualTab('notes')}
              className={`rounded-md px-3 py-1 font-bold transition ${
                manualTab === 'notes'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              前任乘客批注（已收集 {collectedNotes.length}/{TRUTH_NOTES.length}）
            </button>
          </div>

          {/* Content */}
          <div className="flex-1 space-y-2 overflow-y-auto p-3 text-xs">
            {manualTab === 'rules' ? (
              <>
                {san < 50 && (
                  <div className="rounded-lg border border-rose-500/50 bg-rose-950/60 p-2 text-rose-200">
                    ⚠️ 你的理智（SAN {san}）低于 50，纸页间渗出了诡异的「红墨水伪造附则」，请务必保持冷静切勿轻信！
                  </div>
                )}
                {OFFICIAL_RULES.map((rule) => {
                  const noteId = contradictedRuleMap.get(rule.no);
                  const isDebunked = Boolean(noteId);
                  return (
                    <div
                      key={rule.no}
                      className={`rounded-lg border p-2.5 ${
                        isDebunked
                          ? 'border-amber-500/60 bg-amber-950/25'
                          : 'border-slate-800 bg-slate-900/75'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-bold text-amber-300">
                          第 {rule.no} 条 · {rule.title}
                        </span>
                        {isDebunked && noteId && (
                          <button
                            type="button"
                            onClick={() => {
                              setHighlightNoteId(noteId);
                              setManualTab('notes');
                            }}
                            className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 underline hover:bg-amber-500/30"
                          >
                            ✏️ 铅笔批注：此条为陷阱！点击看真相
                          </button>
                        )}
                      </div>
                      <p
                        className={`mt-1 leading-relaxed ${
                          isDebunked
                            ? 'text-slate-400 line-through decoration-amber-400/80 decoration-2'
                            : 'text-slate-200'
                        }`}
                      >
                        {rule.text}
                      </p>
                    </div>
                  );
                })}

                {activeCorruptedRules.map((cr) => (
                  <div
                    key={cr.id}
                    className="rounded-lg border border-rose-500/60 bg-rose-950/45 p-2.5 text-rose-200"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold italic text-rose-300">
                        🩸 {cr.fakeNo} · {cr.title}
                      </span>
                      <span className="text-[10px] text-rose-400">（红墨水渗字 · 慎信）</span>
                    </div>
                    <p className="mt-1 italic leading-relaxed text-rose-100/90">{cr.text}</p>
                  </div>
                ))}
              </>
            ) : (
              <div className="space-y-2">
                {TRUTH_NOTES.map((note, idx) => {
                  const found = collectedNotes.includes(note.id);
                  const isHighlighted = highlightNoteId === note.id;
                  return (
                    <div
                      key={note.id}
                      className={`rounded-lg border p-2.5 transition ${
                        isHighlighted
                          ? 'border-amber-400 bg-amber-900/35'
                          : found
                          ? 'border-emerald-500/40 bg-slate-900/85'
                          : 'border-slate-800/80 bg-slate-900/35 opacity-65'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-amber-200">
                          #{idx + 1} {found ? note.title : `0${note.carriageIndex + 1}号车厢 · 未发现的批注`}
                        </span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                          {found ? note.authorHint : `位于 0${note.carriageIndex + 1}号车厢`}
                        </span>
                      </div>
                      {found ? (
                        <>
                          <p className="mt-1 leading-relaxed text-emerald-100">{note.text}</p>
                          {note.contradictsRuleNo && (
                            <div className="mt-1 text-[10px] font-bold text-amber-300">
                              ⚡ 戳穿官方守则第 {note.contradictsRuleNo} 条伪造陷阱
                            </div>
                          )}
                        </>
                      ) : (
                        <p className="mt-1 text-slate-500">探索对应车厢的桌面、雾窗、邮袋或暗格以收录此笔记。</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderArchiveModal = () => {
    if (!showArchive) return null;
    const dangerStyle: Record<string, string> = {
      低危: 'bg-sky-900/70 text-sky-200 border-sky-500/40',
      中危: 'bg-amber-900/70 text-amber-200 border-amber-500/40',
      高危: 'bg-orange-900/70 text-orange-200 border-orange-500/40',
      禁忌: 'bg-rose-900/80 text-rose-200 border-rose-500/50',
    };
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 backdrop-blur-xs"
        onClick={() => setShowArchive(false)}
      >
        <div
          className="flex max-h-[calc(100dvh-16px)] w-full max-w-3xl flex-col overflow-hidden rounded-xl border-2 border-teal-500/50 bg-slate-950 text-slate-100 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-3 py-2">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-teal-400" />
              <span className="text-sm font-bold text-teal-200">
                📖 《K404 怪谈异常档案》（已收录 {save.discoveredAnomalies.length}/{TRAIN_ANOMALIES.length}）
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowArchive(false)}
              className="rounded-lg border border-slate-700 bg-slate-800 p-1 text-slate-300 hover:bg-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid flex-1 grid-cols-1 gap-2 overflow-y-auto p-3 sm:grid-cols-2">
            {TRAIN_ANOMALIES.map((entry) => {
              const found = save.discoveredAnomalies.includes(entry.id);
              return (
                <div
                  key={entry.id}
                  className={`rounded-lg border p-2.5 text-xs ${
                    found
                      ? 'border-teal-500/35 bg-slate-900/90'
                      : 'border-slate-800 bg-slate-900/40 opacity-60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-amber-200">
                      {found ? `${entry.emoji} ${entry.code} · ${entry.title}` : `🔒 ${entry.code} · 未知异常`}
                    </span>
                    <span className={`rounded border px-1.5 py-0.5 text-[10px] ${dangerStyle[entry.danger]}`}>
                      {entry.danger}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-400">{entry.carriage}</div>
                  {found ? (
                    <>
                      <p className="mt-1 text-slate-200">{entry.summary}</p>
                      <p className="mt-1 rounded bg-slate-950/80 px-2 py-1 text-[11px] text-teal-300">
                        💡 应对真相：{entry.truth}
                      </p>
                    </>
                  ) : (
                    <p className="mt-1 text-slate-500">在 {entry.carriage} 中仔细调查可疑物件或渡过异象即可收录。</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const renderEndingsModal = () => {
    if (!showEndingsModal) return null;
    const endingOrder: TrainEndingId[] = ['dawn', 'conductor', 'passenger404'];
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 backdrop-blur-xs"
        onClick={() => setShowEndingsModal(false)}
      >
        <div
          className="flex max-h-[calc(100dvh-16px)] w-full max-w-xl flex-col overflow-hidden rounded-xl border-2 border-amber-500/50 bg-slate-950 text-slate-100 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-3 py-2">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-400" />
              <span className="text-sm font-bold text-amber-200">
                🏆 多结局纪念册（{save.unlockedEndings.length}/3）
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowEndingsModal(false)}
              className="rounded-lg border border-slate-700 bg-slate-800 p-1 text-slate-300 hover:bg-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="space-y-2 overflow-y-auto p-3 text-xs">
            {endingOrder.map((id) => {
              const cfg = TRAIN_ENDINGS[id];
              const unlocked = save.unlockedEndings.includes(id);
              return (
                <div
                  key={id}
                  className={`rounded-lg border p-3 ${
                    unlocked
                      ? 'border-amber-500/50 bg-slate-900/90'
                      : 'border-slate-800 bg-slate-900/40 opacity-70'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-amber-200">
                      {unlocked ? `${cfg.emoji} ${cfg.title}` : `🔒 未解锁结局`}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                        unlocked ? 'bg-emerald-900/80 text-emerald-200' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {unlocked ? `勋章：${cfg.badge}` : '待探索'}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-300">
                    {unlocked
                      ? cfg.subtitle
                      : id === 'dawn'
                      ? '线索：在 06 号驾驶舱戳穿伪装者，拉下真正通往破晓的制动阀。'
                      : id === 'conductor'
                      ? '线索：沿途集齐至少 4 份真相笔记，在驾驶舱吹响原任列车长的旧黄铜哨。'
                      : '线索：轻信守则第 8 条或在浓雾中彻底耗尽理智……'}
                  </p>
                  {unlocked && cfg.unlocksRailway && (
                    <div className="mt-1.5 text-[11px] text-sky-300">
                      ✨ 已永久净化森林铁道并解锁【🌊 潮汐灯塔海滨镇】
                    </div>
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
  // Render: LOBBY PHASE
  // ============================================================================

  if (phase === 'lobby') {
    return (
      <div className="game-no-select relative flex h-dvh w-screen items-center justify-center overflow-hidden bg-gradient-to-b from-slate-950 via-[#0d1924] to-slate-950 p-2 text-slate-100">
        <KoiParticleOverlay ref={koiRef} />

        <div className="max-h-[calc(100dvh-16px)] w-full max-w-3xl overflow-y-auto rounded-2xl border-2 border-amber-500/40 bg-slate-950/90 p-3.5 shadow-2xl sm:p-5">
          {/* Top Title Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/50 bg-emerald-950 text-xl">
                🚂
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <h1 className="text-base font-black tracking-wide text-amber-200 sm:text-xl">
                    《K404 次 · 午夜规则怪谈列车》
                  </h1>
                  <span className="rounded bg-emerald-900/80 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                    主线第二章 · 微恐悬疑
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  6 节手绘像素车厢 · 10 条规则与真相交叉推理 · 零突然吓人跳脸 · 多结局解锁新区域
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenMap}
                className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-sky-200 hover:bg-slate-800"
              >
                <MapIcon className="h-3.5 w-3.5" />
                世界地图
              </button>
              <button
                type="button"
                onClick={() => handleExitTrain(returnZone)}
                className="flex items-center gap-1 rounded-lg border border-amber-400/65 bg-amber-950/80 px-2.5 py-1.5 text-xs font-black text-amber-100 hover:bg-amber-900/85"
              >
                <X className="h-3.5 w-3.5" />
                返回
              </button>
            </div>
          </div>

          {/* Mainline Worldview Banner */}
          <div className="mt-3 rounded-xl border border-amber-400/40 bg-gradient-to-r from-emerald-950/80 via-slate-900/90 to-sky-950/80 p-2.5 text-xs leading-relaxed text-amber-100">
            🏡 <strong>东东的小屋是唯一绝对安全乡</strong> · 攻克《K404 午夜怪谈列车》真结局，即可永久净化森林车站铁道、解锁
            <strong className="text-sky-300">【🌊 潮汐灯塔海滨镇】</strong>专列！
            {save.clearedTrueEnding && (
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-400/40 bg-sky-950/60 px-2.5 py-1.5 text-[11px] text-sky-200">
                <span>✨ 森林铁道已净化！你已解锁【潮汐灯塔海滨镇】直达专列（最高通关 SAN：{save.bestSan}）</span>
                <button
                  type="button"
                  onClick={() => handleExitTrain('seaside')}
                  className="rounded-md bg-sky-500 px-2.5 py-1 font-bold text-slate-950 hover:bg-sky-400"
                >
                  🌊 乘专列前往海滨镇 →
                </button>
              </div>
            )}
          </div>

          {/* Action Grid */}
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => startRun(false)}
              className="flex items-center justify-center gap-2 rounded-xl border-2 border-amber-400/70 bg-gradient-to-r from-amber-500 to-yellow-500 px-4 py-2.5 text-sm font-black text-slate-950 shadow-lg transition hover:brightness-110"
            >
              <TrainFront className="h-4 w-4" />
              🚂 从 01 号车厢启程
            </button>

            {save.checkpointCarriage > 0 ? (
              <button
                type="button"
                onClick={() => startRun(true)}
                className="flex items-center justify-center gap-2 rounded-xl border-2 border-emerald-400/70 bg-emerald-900/75 px-4 py-2.5 text-sm font-bold text-emerald-100 transition hover:bg-emerald-800"
              >
                <Compass className="h-4 w-4" />
                🔖 从检查点 0{save.checkpointCarriage + 1} 号车厢继续
              </button>
            ) : (
              <div className="flex items-center justify-center rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-2 text-xs text-slate-400">
                🕯️ 提示：每节车厢自动记录检查点 · 电脑端 A/D 移动，Space 闭眼/屏息，F 手电，Tab 规则手册
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowArchive(true)}
              className="flex items-center justify-center gap-2 rounded-xl border border-teal-500/45 bg-slate-900/90 px-3 py-2 text-xs font-bold text-teal-200 hover:bg-slate-800"
            >
              <BookOpen className="h-4 w-4" />
              📖 怪谈异常档案 ({save.discoveredAnomalies.length}/{TRAIN_ANOMALIES.length})
            </button>

            <button
              type="button"
              onClick={() => setShowEndingsModal(true)}
              className="flex items-center justify-center gap-2 rounded-xl border border-amber-500/45 bg-slate-900/90 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-slate-800"
            >
              <Trophy className="h-4 w-4" />
              🏆 多结局记录 ({save.unlockedEndings.length}/3)
            </button>

            <button
              type="button"
              onClick={() => handleExitTrain('station')}
              className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
            >
              🚉 返回森林车站
            </button>

            <button
              type="button"
              onClick={() => handleExitTrain('living')}
              className="flex items-center justify-center gap-2 rounded-xl border border-emerald-600/50 bg-emerald-950/70 px-3 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-900/80"
            >
              <Home className="h-4 w-4" />
              🏡 返回安全乡小屋
            </button>
          </div>

          {/* Carriage Preview Strip */}
          <div className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {TRAIN_CARRIAGES.map((c) => (
              <div
                key={c.id}
                className="rounded-lg border border-slate-800 bg-slate-900/70 px-2 py-1.5 text-center"
              >
                <div className="text-[10px] font-bold text-amber-300">{c.code}</div>
                <div className="truncate text-[10px] text-slate-300">{c.name}</div>
              </div>
            ))}
          </div>
        </div>

        {renderArchiveModal()}
        {renderEndingsModal()}
      </div>
    );
  }

  // ============================================================================
  // Render: ENDING PHASE
  // ============================================================================

  if (phase === 'ending') {
    const isGood = currentEnding.unlocksRailway;
    return (
      <div className="game-no-select relative flex h-dvh w-screen items-center justify-center overflow-hidden bg-gradient-to-b from-slate-950 via-[#161428] to-slate-950 p-2 text-slate-100">
        <KoiParticleOverlay ref={koiRef} />

        <div
          className={`max-h-[calc(100dvh-16px)] w-full max-w-2xl overflow-y-auto rounded-2xl border-2 p-4 shadow-2xl sm:p-5 ${
            isGood
              ? 'border-amber-400/75 bg-gradient-to-b from-slate-900 via-[#1b1a2e] to-slate-950'
              : 'border-rose-500/60 bg-gradient-to-b from-slate-950 via-[#1f1018] to-slate-950'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-amber-400/50 bg-slate-900 text-2xl">
                {currentEnding.emoji}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-black text-amber-200 sm:text-xl">{currentEnding.title}</h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      isGood ? 'bg-amber-500 text-slate-950' : 'bg-rose-900 text-rose-200'
                    }`}
                  >
                    🏅 {currentEnding.badge}
                  </span>
                </div>
                <p className="text-xs text-slate-300">{currentEnding.subtitle}</p>
              </div>
            </div>
          </div>

          {/* Epilogue Paragraphs */}
          <div className="mt-3 space-y-2 rounded-xl border border-slate-800 bg-slate-950/75 p-3 text-xs leading-relaxed text-slate-200 sm:text-sm">
            {currentEnding.epilogue.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>

          {/* Stats Strip */}
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-2 text-center">
              <div className="text-[10px] text-slate-400">最终理智 SAN</div>
              <div className="text-sm font-black text-emerald-300">{san} / 100</div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-2 text-center">
              <div className="text-[10px] text-slate-400">本次真相笔记</div>
              <div className="text-sm font-black text-amber-300">
                {collectedNotes.length} / {TRUTH_NOTES.length}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-2 text-center">
              <div className="text-[10px] text-slate-400">怪谈异常档案</div>
              <div className="text-sm font-black text-teal-300">
                {save.discoveredAnomalies.length} / {TRAIN_ANOMALIES.length}
              </div>
            </div>
            <div className="rounded-lg border border-amber-500/40 bg-amber-950/40 p-2 text-center">
              <div className="text-[10px] text-amber-200">蜜罐币奖励</div>
              <div className="text-sm font-black text-amber-300">+{endingCoinsEarned} 🍯</div>
            </div>
          </div>

          {/* Railway Unlock Celebration OR Tip */}
          {isGood ? (
            <div className="mt-3 rounded-xl border-2 border-sky-400/70 bg-gradient-to-r from-sky-950/90 via-teal-950/80 to-amber-950/70 p-3">
              <div className="flex items-center gap-2 text-xs font-black text-sky-200 sm:text-sm">
                <Sparkles className="h-4 w-4 text-amber-300" />
                ✨ 森林车站铁道已永久净化！全新地域【🌊 潮汐灯塔海滨镇】已解锁！
                {endingNewlyUnlockedRailway && (
                  <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] text-slate-950">首次解锁</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleExitTrain('seaside')}
                className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-400 to-teal-300 px-4 py-2.5 text-sm font-black text-slate-950 shadow-lg transition hover:brightness-110"
              >
                🌊 乘破晓专列前往海滨镇 →
              </button>
            </div>
          ) : (
            <div className="mt-3 rounded-xl border border-amber-500/40 bg-amber-950/35 p-2.5 text-xs text-amber-200">
              💡 破局提示：请仔细查看 <strong>05 号行李车旧皮箱堆暗格</strong> 中的《原任列车长日志》（真相笔记 #7），守则第 8 条早已被伪装者篡改！
            </div>
          )}

          {/* Footer Navigation */}
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => startRun(false)}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/60 bg-slate-900 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              🚂 再次挑战（探索全结局）
            </button>
            <button
              type="button"
              onClick={() => handleExitTrain('station')}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
            >
              🚉 返回森林车站
            </button>
            <button
              type="button"
              onClick={() => handleExitTrain('living')}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-600/50 bg-emerald-950/80 px-3 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-900"
            >
              <Home className="h-3.5 w-3.5" />
              🏡 回到安全乡小屋
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // Render: PLAYING PHASE
  // ============================================================================

  const activeQuestion =
    impostorStep !== null ? IMPOSTOR_QUESTIONS[impostorStep] ?? null : null;

  return (
    <div className="game-no-select relative flex h-dvh w-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      <KoiParticleOverlay ref={koiRef} />

      {/* TOP SLIM HUD (Mobile Landscape 844x390 & Tablet 768x1024 Safe) */}
      <header className="z-20 flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-slate-800/90 bg-slate-950/95 px-2 py-1.5 text-[11px] sm:px-3 [@media(max-height:460px)]:flex-nowrap [@media(max-height:460px)]:py-1">
        {/* Left: Carriage & Objective */}
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="shrink-0 rounded-md border border-emerald-500/50 bg-emerald-950 px-2 py-0.5 font-black text-emerald-200">
            {currentCarriage.code} · {currentCarriage.name}
          </span>
          <span className="hidden max-w-[260px] truncate rounded-md border border-slate-800 bg-slate-900 px-2 py-0.5 text-amber-200 md:inline-block">
            {objectiveShort}
          </span>
        </div>

        {/* Center: SAN Meter */}
        <div className="flex items-center gap-1.5">
          <span className="font-bold text-slate-300">🧠 SAN</span>
          <div className="h-2.5 w-20 overflow-hidden rounded-full border border-slate-700 bg-slate-900 sm:w-28">
            <div
              className={`h-full bg-gradient-to-r transition-all duration-300 ${sanBarColor}`}
              style={{ width: `${san}%` }}
            />
          </div>
          <span
            className={`w-7 font-mono font-black ${
              san < 50 ? 'text-rose-400' : san < 70 ? 'text-amber-300' : 'text-emerald-300'
            }`}
          >
            {san}
          </span>
          {san < 50 && (
            <span className="rounded bg-rose-900/90 px-1.5 py-0.5 text-[10px] font-bold text-rose-200">
              ⚠️ 规则受污染！
            </span>
          )}
        </div>

        {/* Right: Quick Action Buttons */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setHighlightNoteId(null);
              setShowManual(true);
            }}
            className="flex items-center gap-1 rounded-md border border-amber-500/50 bg-amber-950/70 px-2 py-1 font-bold text-amber-200 hover:bg-amber-900/70"
            title="乘客须知手册 (Tab)"
          >
            <ScrollText className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">规则</span>
            <span className="rounded bg-amber-500/20 px-1 text-[10px]">
              {collectedNotes.length}/{TRUTH_NOTES.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setShowArchive(true)}
            className="flex items-center gap-1 rounded-md border border-teal-500/40 bg-slate-900 px-2 py-1 font-bold text-teal-200 hover:bg-slate-800"
            title="怪谈异常档案"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">档案</span>
          </button>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="rounded-md border border-slate-700 bg-slate-900 p-1 text-slate-200 hover:bg-slate-800"
            title={muted ? '开启音效' : '静音'}
          >
            {muted ? <VolumeX className="h-3.5 w-3.5 text-rose-300" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={onOpenMap}
            className="rounded-md border border-slate-700 bg-slate-900 p-1 text-sky-200 hover:bg-slate-800"
            title="世界地图"
          >
            <MapIcon className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              clearScheduledTimers();
              setActiveDialog(null);
              setImpostorStep(null);
              setImpostorFeedback(null);
              setPhase('lobby');
            }}
            className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 font-bold text-slate-300 hover:bg-slate-800"
          >
            大厅
          </button>
          <button
            type="button"
            onClick={() => handleExitTrain(returnZone)}
            title="退出列车并返回上一场景"
            className="inline-flex items-center gap-1 rounded-md border border-amber-400/65 bg-amber-950/80 px-2 py-1 font-black text-amber-100 hover:bg-amber-900/85"
          >
            <X className="h-3.5 w-3.5" />
            <span>返回</span>
          </button>
        </div>
      </header>

      {/* MAIN VIEWPORT CANVAS AREA (Responsive 16:9 fit on 844x390 landscape, 768x1024 tablet & desktop) */}
      <main className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#06090f] px-1 py-1">
        {/* Crisp 16:9 Pixel Canvas with exact getBoundingClientRect() hit coordinates */}
        <div className="relative flex h-full w-full items-center justify-center">
          <canvas
            ref={canvasRef}
            width={TRAIN_W}
            height={TRAIN_H}
            onMouseMove={handleCanvasMouseMove}
            onMouseLeave={() => {
              loopRef.current.hoveredHotspotId = null;
            }}
            onClick={handleCanvasClick}
            className="aspect-video h-auto max-h-full w-[min(100%,calc((100dvh-96px)*16/9))] max-w-full cursor-pointer rounded-lg border border-slate-800 shadow-2xl"
            style={{ imageRendering: 'pixelated' }}
          />
        </div>

        {/* Live Hazard / Rhythm Floating Banner */}
        {hazardBanner && (
          <div
            className={`pointer-events-none absolute top-2 left-1/2 z-20 -translate-x-1/2 rounded-lg border px-3 py-1 text-xs font-bold shadow-lg ${
              hazardBanner.tone === 'danger'
                ? 'border-rose-400/70 bg-rose-950/90 text-rose-100'
                : hazardBanner.tone === 'warn'
                ? 'border-amber-400/70 bg-amber-950/90 text-amber-100'
                : hazardBanner.tone === 'safe'
                ? 'border-emerald-400/70 bg-emerald-950/90 text-emerald-100'
                : 'border-sky-400/70 bg-slate-900/90 text-sky-100'
            }`}
          >
            {hazardBanner.text}
          </div>
        )}

        {/* Carriage 2 Sleeper Knock Rhythm Visual Dots */}
        {carriageIndex === 2 && !doorUnlocked && knockKindUI !== 'none' && (
          <div className="pointer-events-none absolute top-2 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-950/90 px-3 py-1.5 text-xs shadow-lg">
            <div className="flex items-center gap-2 font-bold">
              <span>🚪 门外敲门声：</span>
              {knockKindUI === 'real' ? (
                <span className="tracking-widest text-sky-300">• • • — （三轻一重 · 真列车员）</span>
              ) : (
                <span className="tracking-widest text-rose-300">• • • • • • （急促连敲 · 快躲床帘屏息！）</span>
              )}
            </div>
            {knockKindUI === 'fake' && knockHidePct > 0 && (
              <div className="flex items-center gap-2 text-[10px] text-emerald-300">
                <span>🛏️ 帘后屏息中</span>
                <div className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-800">
                  <div className="h-full bg-emerald-400 transition-all" style={{ width: `${knockHidePct}%` }} />
                </div>
                <span>{knockHidePct}%</span>
              </div>
            )}
          </div>
        )}

        {/* Compact Mobile Objective Pill (visible on small screens) */}
        <div className="pointer-events-none absolute top-1.5 left-2 z-10 rounded bg-slate-950/80 px-2 py-0.5 text-[10px] text-amber-200 md:hidden">
          {objectiveShort}
        </div>

        {/* Toast Narrative Feedback */}
        {toast && (
          <div
            className={`pointer-events-none absolute bottom-2 left-1/2 z-20 max-w-[92%] -translate-x-1/2 rounded-lg border px-3 py-1.5 text-center text-xs font-bold shadow-xl ${
              toast.tone === 'warn'
                ? 'border-rose-500/70 bg-rose-950/92 text-rose-100'
                : toast.tone === 'good'
                ? 'border-emerald-500/70 bg-emerald-950/92 text-emerald-100'
                : toast.tone === 'anomaly'
                ? 'border-amber-400/70 bg-amber-950/92 text-amber-100'
                : 'border-slate-600 bg-slate-900/92 text-slate-100'
            }`}
          >
            {toast.text}
          </div>
        )}
      </main>

      {/* COMPACT BOTTOM CONTROLS BAR (Desktop Hints + Mobile Touch Strip) */}
      <footer className="z-20 flex shrink-0 items-center justify-between gap-2 border-t border-slate-800 bg-slate-950/95 px-2 py-1.5 sm:px-3 [@media(max-height:460px)]:py-1">
        {/* Movement Touch Buttons */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onPointerDown={() => {
              loopRef.current.keyLeft = true;
              loopRef.current.walkTargetX = null;
              loopRef.current.pendingHotspotId = null;
            }}
            onPointerUp={() => {
              loopRef.current.keyLeft = false;
            }}
            onPointerLeave={() => {
              loopRef.current.keyLeft = false;
            }}
            onPointerCancel={() => {
              loopRef.current.keyLeft = false;
            }}
            className="flex h-9 w-11 touch-none items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-sm font-black text-slate-100 active:border-amber-400 active:bg-slate-800 [@media(max-height:460px)]:h-8"
            aria-label="向左移动"
          >
            ◀
          </button>
          <button
            type="button"
            onPointerDown={() => {
              loopRef.current.keyRight = true;
              loopRef.current.walkTargetX = null;
              loopRef.current.pendingHotspotId = null;
            }}
            onPointerUp={() => {
              loopRef.current.keyRight = false;
            }}
            onPointerLeave={() => {
              loopRef.current.keyRight = false;
            }}
            onPointerCancel={() => {
              loopRef.current.keyRight = false;
            }}
            className="flex h-9 w-11 touch-none items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-sm font-black text-slate-100 active:border-amber-400 active:bg-slate-800 [@media(max-height:460px)]:h-8"
            aria-label="向右移动"
          >
            ▶
          </button>
          <span className="hidden pl-1 text-[11px] text-slate-400 lg:inline">
            A/D 移动 · 点击画面直达 · E 互动 · F 手电 · 长按 Space 闭眼/屏息 · Tab 规则
          </span>
        </div>

        {/* Action Touch Buttons */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!nearbyHotspot}
            onClick={() => {
              if (nearbyHotspot) interactWithHotspot(nearbyHotspot);
            }}
            className={`flex h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-bold transition ${
              nearbyHotspot
                ? 'border-amber-400 bg-amber-500 text-slate-950 hover:bg-amber-400'
                : 'border-slate-800 bg-slate-900/60 text-slate-500'
            }`}
          >
            <span>🔍</span>
            <span className="max-w-[110px] truncate">{nearbyHotspot ? nearbyHotspot.label : '互动'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              loopRef.current.flashlightOn = !loopRef.current.flashlightOn;
              setFlashlightOn(loopRef.current.flashlightOn);
              foleyRef.current?.playPaper();
            }}
            className={`flex h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-bold ${
              flashlightOn
                ? 'border-yellow-400/80 bg-yellow-950/80 text-yellow-200'
                : 'border-slate-700 bg-slate-900 text-slate-300'
            }`}
          >
            <Flashlight className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">手电</span>
          </button>

          <button
            type="button"
            onPointerDown={() => {
              loopRef.current.holdHide = true;
              setIsHoldingHide(true);
            }}
            onPointerUp={() => {
              loopRef.current.holdHide = false;
              setIsHoldingHide(false);
            }}
            onPointerLeave={() => {
              loopRef.current.holdHide = false;
              setIsHoldingHide(false);
            }}
            onPointerCancel={() => {
              loopRef.current.holdHide = false;
              setIsHoldingHide(false);
            }}
            className={`flex h-9 touch-none items-center gap-1 rounded-lg border px-2.5 text-xs font-bold [@media(max-height:460px)]:h-8 ${
              isHoldingHide
                ? 'border-emerald-400 bg-emerald-600 text-slate-950'
                : 'border-indigo-500/60 bg-indigo-950/80 text-indigo-200'
            }`}
          >
            {isHoldingHide ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            <span>{carriageIndex === 2 || carriageIndex === 4 ? '长按屏息' : '长按闭眼'}</span>
          </button>
        </div>
      </footer>

      {/* INTERACTIVE HOTSPOT / CHOICE DIALOG */}
      {activeDialog && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-2 backdrop-blur-xs"
          onClick={() => setActiveDialog(null)}
        >
          <div
            className="max-h-[calc(100dvh-16px)] w-full max-w-lg overflow-y-auto rounded-xl border-2 border-amber-500/55 bg-slate-950 p-3.5 text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <span className="text-xl">{activeDialog.emoji}</span>
                <div>
                  <h3 className="text-sm font-black text-amber-200">{activeDialog.title}</h3>
                  {activeDialog.badge && (
                    <span className="inline-block rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-teal-300">
                      {activeDialog.badge}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveDialog(null)}
                className="rounded-md border border-slate-700 bg-slate-900 p-1 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-200">
              {activeDialog.body.map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}
              {activeDialog.noteHighlight && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-950/35 px-2.5 py-1.5 text-[11px] font-bold text-amber-200">
                  ✨ {activeDialog.noteHighlight}
                </div>
              )}
            </div>

            <div className="mt-3 space-y-1.5">
              {activeDialog.options.map((opt, idx) => {
                const styleMap: Record<NonNullable<ChoiceOption['tone']>, string> = {
                  primary: 'border-sky-400/60 bg-sky-950/80 text-sky-100 hover:bg-sky-900',
                  safe: 'border-emerald-400/60 bg-emerald-950/80 text-emerald-100 hover:bg-emerald-900',
                  danger: 'border-rose-500/60 bg-rose-950/75 text-rose-100 hover:bg-rose-900',
                  gold: 'border-amber-400/75 bg-amber-950/80 text-amber-100 hover:bg-amber-900',
                  neutral: 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800',
                };
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={opt.disabled}
                    onClick={opt.onSelect}
                    className={`w-full rounded-lg border px-3 py-2 text-left text-xs font-bold transition disabled:opacity-50 ${
                      styleMap[opt.tone ?? 'neutral']
                    }`}
                  >
                    <div>{opt.label}</div>
                    {opt.sublabel && (
                      <div className="mt-0.5 text-[10px] font-normal opacity-80">{opt.sublabel}</div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* CARRIAGE 5: IMPOSTOR CONDUCTOR 3-QUESTION CROSS-EXAMINATION */}
      {activeQuestion && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-2 backdrop-blur-xs">
          <div className="max-h-[calc(100dvh-16px)] w-full max-w-xl overflow-y-auto rounded-xl border-2 border-rose-500/60 bg-slate-950 p-4 text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-rose-400" />
                <div>
                  <h3 className="text-sm font-black text-amber-200">
                    🎩 伪装列车长 · 规则对质（第 {(impostorStep ?? 0) + 1} / {IMPOSTOR_QUESTIONS.length} 问）
                  </h3>
                  <div className="text-[10px] text-slate-400">
                    已戳穿 {impostorRightCount} 处破绽（答对 ≥2 题即可夺回控制台）
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowManual(true)}
                  className="flex items-center gap-1 rounded-md border border-amber-500/50 bg-amber-950/70 px-2 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-900"
                >
                  <ScrollText className="h-3.5 w-3.5" />
                  翻查手册
                </button>
                <button
                  type="button"
                  disabled={Boolean(impostorFeedback)}
                  onClick={() => setImpostorStep(null)}
                  title="暂退查证车厢线索"
                  aria-label="暂退对质"
                  className="rounded-md border border-slate-700 bg-slate-900 p-1 text-slate-400 hover:text-white disabled:opacity-40"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <p className="mt-3 rounded-lg border border-slate-800 bg-slate-900/85 p-3 text-xs leading-relaxed text-amber-50 sm:text-sm">
              {activeQuestion.prompt}
            </p>

            {impostorFeedback ? (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber-400/50 bg-slate-900 p-3 text-xs font-bold text-amber-200">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-amber-400" />
                <span>{impostorFeedback}</span>
              </div>
            ) : (
              <div className="mt-3 space-y-2">
                {activeQuestion.options.map((opt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleImpostorAnswer(opt.isCorrect, opt.feedback)}
                    className="flex w-full items-start gap-2 rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-2 text-left text-xs font-bold text-slate-100 transition hover:border-amber-400 hover:bg-slate-800"
                  >
                    <span className="mt-0.5 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-amber-300">
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <span className="leading-relaxed">{opt.label}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="mt-2.5 flex items-center justify-between text-[10px] text-slate-400">
              <span className="flex items-center gap-1">
                <AlertTriangle className="h-3 w-3 text-rose-400" />
                答错会消耗 15 点 SAN；可随时点击右上角翻查已收集的真相笔记
              </span>
              <span className="flex items-center gap-1">
                <Lock className="h-3 w-3" />
                控制台锁定中
              </span>
            </div>
          </div>
        </div>
      )}

      {renderManualModal()}
      {renderArchiveModal()}
      {renderEndingsModal()}
    </div>
  );
}
