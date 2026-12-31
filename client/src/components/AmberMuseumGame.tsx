import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  Flashlight,
  Lock,
  Radio,
  RotateCcw,
  ScrollText,
  ShieldAlert,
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
  setInstanceAmbientExternalMuted,
  setInstanceAmbientMuted,
  startInstanceAmbient,
  stopInstanceAmbient,
  syncInstanceAmbientVolume,
  unlockInstanceAmbient,
} from '../lib/instanceAmbientAudio';
import { worldBgmEngine } from '../lib/worldBgm';
import { horrorAudio } from '../lib/horrorTheaterEngine';
import {
  disposePixelcoreLightingResources,
  isPixelcoreReducedMotion,
} from '../lib/pixelcoreLighting2D';
import { disposeMysteryCastSpriteCache } from '../lib/mysteryCastSprites';
import {
  StorySpeakerPortrait,
  resolvePlayerPortraitSpeakerId,
} from './PixelPortrait';
import {
  StoryBacklogModal,
  StoryBacklogTriggerButton,
  useStoryBacklog,
} from './StoryBacklogModal';
import type { StoryRenderActor } from '../lib/storyTheaterTypes';
import {
  AMBER_MUSEUM_FIRST_CLEAR_REWARD,
  AUDIT_LEADIN_BEATS,
  AUDIT_SOLVED_BEATS,
  FORGERY_EXHIBITS,
  MUSEUM_ACTS,
  MUSEUM_CLUES,
  MUSEUM_DEATH_DEFS,
  MUSEUM_ENDING_META,
  MUSEUM_INTRO_BEATS,
  MUSEUM_LOBBY_META,
  MUSEUM_ROOMS,
  MUSEUM_ROOM_ORDER,
  MUSEUM_RULES,
  MUSEUM_TESTIMONIES,
  MUSEUM_TRAPS,
  SONAR_LEADIN_BEATS,
  SONAR_SOLVED_BEATS,
  SONAR_TARGET_SPEC,
  VAULT_FINALE_BEATS,
  computeMuseumAct,
  loadAmberMuseumSave,
  recordAmberMuseumClear,
  recordAmberMuseumClue,
  recordAmberMuseumDeath,
  recordAmberMuseumMinigame,
  recordAmberMuseumTestimony,
  resolveMuseumTargetRoom,
  saveAmberMuseumSave,
  type AmberMuseumSave,
  type FlashlightMode,
  type MuseumDeathId,
  type MuseumHotspotDef,
  type MuseumMinigameId,
  type MuseumRoomDef,
  type MuseumRoomId,
  type MuseumSfxCue,
  type MuseumStageCue,
  type MuseumStoryBeat,
  type MuseumTrapDef,
} from '../lib/amberMuseumScript';
import {
  MUSEUM_FLOOR_Y,
  MUSEUM_H,
  MUSEUM_W,
  disposeAmberMuseumRendererCaches,
  getMuseumDoorRect,
  getMuseumHotspotRect,
  getMuseumTrapRect,
  hitTestMuseumRect,
  renderAmberMuseumRoom,
  type MuseumDoorIndicator,
} from '../lib/amberMuseumRenderer';

export interface AmberMuseumGameProps {
  character: CharacterConfig;
  onExit: () => void;
  onCleared?: () => void;
}

type GamePhase = 'lobby' | 'playing' | 'ending';
type StageMode = 'cutscene' | 'explore';
type CutsceneOrigin =
  | 'intro'
  | 'hotspot'
  | 'sonar_leadin'
  | 'sonar_solved'
  | 'audit_leadin'
  | 'audit_solved'
  | 'finale';

interface LiveActorState extends StoryRenderActor {
  targetX: number;
  visible: boolean;
  hopTimer: number;
  hopDuration: number;
}

interface LiveMuseumState {
  roomId: MuseumRoomId;
  playerX: number;
  playerFacing: 'left' | 'right';
  playerWalking: boolean;
  playerHopTimer: number;
  playerHopDuration: number;
  walkTargetX: number | null;
  pendingHotspotId: string | null;
  pendingTrapId: MuseumDeathId | null;
  pendingExitRoom: MuseumRoomId | null;
  pendingExitFromSide: 'left' | 'right' | null;
  keyLeft: boolean;
  keyRight: boolean;
  aimX: number | null;
  aimY: number | null;
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  actors: LiveActorState[];
  stageCue: MuseumStageCue;
  purifyProgress: number;
  purifyAnimating: boolean;
}

interface ToastState {
  id: number;
  text: string;
  tone: 'info' | 'clue' | 'unlock' | 'danger';
}

function getInitialTypedChars(textLen: number): number {
  if (textLen <= 0) return 0;
  return loadGameSettings().typewriterSpeed === 'instant' ? textLen : Math.min(textLen, 8);
}

function getTypewriterCharMs(): number {
  const speed = loadGameSettings().typewriterSpeed;
  if (speed === 'instant') return 0;
  if (speed === 'fast') return 7;
  return 13;
}

function buildActorsForRoom(room: MuseumRoomDef): LiveActorState[] {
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
    visible: !c.hiddenInitially,
    walking: false,
    isSpeaking: false,
    hopOffset: 0,
    hopTimer: 0,
    hopDuration: 0.3,
  }));
}

function createRoomLiveState(
  room: MuseumRoomDef,
  spawnX?: number,
  facing: 'left' | 'right' = 'right'
): LiveMuseumState {
  return {
    roomId: room.id,
    playerX: spawnX ?? room.defaultSpawnX,
    playerFacing: facing,
    playerWalking: false,
    playerHopTimer: 0,
    playerHopDuration: 0.3,
    walkTargetX: null,
    pendingHotspotId: null,
    pendingTrapId: null,
    pendingExitRoom: null,
    pendingExitFromSide: null,
    keyLeft: false,
    keyRight: false,
    aimX: null,
    aimY: null,
    hoveredHotspotId: null,
    nearbyHotspotId: null,
    actors: buildActorsForRoom(room),
    stageCue: room.id === 'crystal_foyer' ? 'crystal_hum' : 'none',
    purifyProgress: 0,
    purifyAnimating: false,
  };
}

function resolvePortraitForSpeaker(speakerId: string, character: CharacterConfig): string {
  if (speakerId === 'player') {
    return resolvePlayerPortraitSpeakerId(character.species);
  }
  switch (speakerId) {
    case 'chen_ge':
      return 'chenge_museum';
    case 'deer':
      return 'linlu_museum';
    case 'cat':
      return 'laoju_museum';
    case 'penguin':
      return 'baiqi_museum';
  }
  const t = MUSEUM_TESTIMONIES.find((item) => item.actorId === speakerId);
  return t ? t.portraitId : speakerId;
}

function getRoomDirection(
  current: MuseumRoomId,
  target: MuseumRoomId | null
): 'left' | 'right' | null {
  if (!target || current === target) return null;
  const curIdx = MUSEUM_ROOM_ORDER.indexOf(current);
  const tgtIdx = MUSEUM_ROOM_ORDER.indexOf(target);
  if (curIdx < 0 || tgtIdx < 0 || curIdx === tgtIdx) return null;
  return tgtIdx > curIdx ? 'right' : 'left';
}

// ============================================================================
// Embedded Minigame #1: 琥珀声纹共振调谐仪 (`amber_sonar_tune`)
// ============================================================================

const AmberSonarTuneModal: React.FC<{
  muted: boolean;
  onSolved: () => void;
  onClose: () => void;
}> = ({ muted, onSolved, onClose }) => {
  const [freqHz, setFreqHz] = useState(52);
  const [phaseDeg, setPhaseDeg] = useState(40);
  const [feedback, setFeedback] = useState<string | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const oscCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const submittedRef = useRef(false);

  const freqDiff = Math.abs(freqHz - SONAR_TARGET_SPEC.targetFreqHz);
  const rawPhaseDiff = Math.abs(phaseDeg - SONAR_TARGET_SPEC.targetPhaseDeg) % 360;
  const phaseDiff = Math.min(rawPhaseDiff, 360 - rawPhaseDiff);

  const freqScore = Math.max(0, 1 - freqDiff / 24);
  const phaseScore = Math.max(0, 1 - phaseDiff / 120);
  const resonancePct = Math.round((freqScore * 0.58 + phaseScore * 0.42) * 100);
  const isLocked =
    freqDiff <= SONAR_TARGET_SPEC.freqToleranceHz &&
    phaseDiff <= SONAR_TARGET_SPEC.phaseToleranceDeg;

  const freqHzRef = useRef(freqHz);
  freqHzRef.current = freqHz;
  const phaseDegRef = useRef(phaseDeg);
  phaseDegRef.current = phaseDeg;
  const isLockedRef = useRef(isLocked);
  isLockedRef.current = isLocked;
  const redrawStaticRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const canvas = oscCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let disposed = false;
    let lastMs = performance.now();
    let elapsedSec = 0;
    let isOccluded = Boolean(modalRef.current && !isElementTopmostDialog(modalRef.current));

    const draw = (nowMs: number) => {
      rafId = 0;
      if (disposed || document.hidden || isOccluded) return;
      const w = canvas.width;
      const h = canvas.height;
      if (w <= 0 || h <= 0) return;

      const reduced = isPixelcoreReducedMotion();
      const dt = Math.min(0.05, Math.max(0, (nowMs - lastMs) / 1000));
      lastMs = nowMs;
      if (!reduced) {
        elapsedSec += dt;
      }
      const t = reduced ? 0 : elapsedSec * 3.2;
      const midY = Math.round(h / 2);

      ctx.save();
      try {
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = '#04101a';
        ctx.fillRect(0, 0, w, h);

        // Crisp oscilloscope grid lines (pure integer fillRect only)
        ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
        for (let gx = 0; gx < w; gx += 28) {
          ctx.fillRect(gx, 0, 1, h);
        }
        for (let gy = 0; gy < h; gy += 22) {
          ctx.fillRect(0, gy, w, 1);
        }
        ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.fillRect(0, midY, w, 1);

        // Target Ancient Amber Heartbeat Wave (Gold)
        const tgtK = (SONAR_TARGET_SPEC.targetFreqHz / 68) * 0.072;
        const tgtRad = (SONAR_TARGET_SPEC.targetPhaseDeg * Math.PI) / 180;
        ctx.fillStyle = '#fbbf24';
        for (let x = 0; x < w; x += 2) {
          const yVal =
            Math.sin(x * tgtK + tgtRad + t) * 26 +
            Math.sin(x * tgtK * SONAR_TARGET_SPEC.harmonicRatio + tgtRad + t) * 8;
          ctx.fillRect(x, Math.round(midY + yVal) - 1, 2, 3);
        }

        // Player Probe Wave (Cyan -> Emerald when locked!)
        const pK = (freqHzRef.current / 68) * 0.072;
        const pRad = (phaseDegRef.current * Math.PI) / 180;
        ctx.fillStyle = isLockedRef.current ? '#34d399' : '#38bdf8';
        for (let x = 0; x < w; x += 2) {
          const yVal =
            Math.sin(x * pK + pRad + t) * 26 +
            Math.sin(x * pK * SONAR_TARGET_SPEC.harmonicRatio + pRad + t) * 8;
          ctx.fillRect(x, Math.round(midY + yVal) - 1, 2, 3);
        }
      } finally {
        ctx.restore();
      }
      if (!reduced && !disposed && !document.hidden && !isOccluded) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    const pauseLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const schedule = () => {
      if (disposed || document.hidden || isOccluded || rafId) return;
      lastMs = performance.now();
      rafId = window.requestAnimationFrame(draw);
    };

    redrawStaticRef.current = () => {
      if (!disposed && !document.hidden && !isOccluded && !rafId) {
        draw(performance.now());
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        pauseLoop();
      } else {
        schedule();
      }
    };

    const mq =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    const onReducedMotionChange = () => {
      pauseLoop();
      if (!isPixelcoreReducedMotion()) {
        schedule();
      } else if (!disposed && !document.hidden && !isOccluded) {
        draw(performance.now());
      }
    };
    if (mq) {
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', onReducedMotionChange);
      } else if (typeof mq.addListener === 'function') {
        mq.addListener(onReducedMotionChange);
      }
    }

    const unsubDialogs = subscribeVisibleDialogs(() => {
      const nextOccluded = Boolean(modalRef.current && !isElementTopmostDialog(modalRef.current));
      if (nextOccluded === isOccluded) return;
      isOccluded = nextOccluded;
      if (isOccluded) {
        pauseLoop();
      } else {
        schedule();
      }
    });

    document.addEventListener('visibilitychange', onVisibility);
    schedule();
    return () => {
      disposed = true;
      redrawStaticRef.current = null;
      document.removeEventListener('visibilitychange', onVisibility);
      if (mq) {
        if (typeof mq.removeEventListener === 'function') {
          mq.removeEventListener('change', onReducedMotionChange);
        } else if (typeof mq.removeListener === 'function') {
          mq.removeListener(onReducedMotionChange);
        }
      }
      unsubDialogs();
      pauseLoop();
    };
  }, []);

  useEffect(() => {
    if (isPixelcoreReducedMotion()) {
      redrawStaticRef.current?.();
    }
  }, [freqHz, phaseDeg, isLocked]);

  const handleConfirm = () => {
    if (isLocked) {
      if (submittedRef.current) return;
      submittedRef.current = true;
      if (!muted) soundEngine.playSecretUnlock();
      onSolved();
      return;
    }
    if (!muted) horrorAudio.playTabooWarning();
    const hints: string[] = [];
    if (freqDiff > SONAR_TARGET_SPEC.freqToleranceHz) {
      hints.push(
        freqHz < SONAR_TARGET_SPEC.targetFreqHz
          ? '主频偏低（提示：靠近 68Hz）'
          : '主频偏高（提示：靠近 68Hz）'
      );
    }
    if (phaseDiff > SONAR_TARGET_SPEC.phaseToleranceDeg) {
      hints.push('相位尚未与金波重合（提示：约 120°）');
    }
    setFeedback(`共振未达阈值：${hints.join('；')}`);
  };

  return (
    <div
      ref={modalRef}
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/80"
      role="dialog"
      aria-modal="true"
      aria-label="琥珀声纹共振调谐仪"
      onMouseDown={(e) => {
        if (e.button === 0 && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="px-modal flex max-h-full w-full max-w-lg flex-col overflow-hidden !bg-[#0b1120] !text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-modal-head flex-nowrap">
          <div className="flex min-w-0 items-center gap-2">
            <Radio className="h-4 w-4 shrink-0 text-sky-300" />
            <span className="truncate text-xs font-black sm:text-sm">
              琥珀声纹共振调谐仪 · 双频示波匹配
            </span>
          </div>
          <button type="button" onClick={onClose} aria-label="关闭" className="px-close shrink-0">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3 text-xs [@media(max-height:480px)]:space-y-1.5 [@media(max-height:480px)]:p-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
            <span className="text-amber-200">{SONAR_TARGET_SPEC.clueHint}</span>
            <span
              className={`px-plate !py-0.5 !text-[10px] tabular-nums ${
                isLocked ? '!border-emerald-400 !bg-emerald-950/85 !text-emerald-300' : ''
              }`}
            >
              共振度 {resonancePct}% {isLocked ? '· 已对齐' : ''}
            </span>
          </div>

          <div className="overflow-hidden border-2 border-sky-500/60 bg-[#04101a]">
            <canvas
              ref={oscCanvasRef}
              width={420}
              height={112}
              onContextMenu={(e) => e.preventDefault()}
              className="pixel-art block h-24 w-full [@media(max-height:480px)]:h-16"
            />
          </div>

          <div className="flex items-center justify-between text-[10px] font-bold text-slate-300">
            <span className="text-amber-300">■ 金波：远古琥珀心跳目标</span>
            <span className={isLocked ? 'text-emerald-300' : 'text-sky-300'}>
              ■ {isLocked ? '绿波：声纹完全共振' : '青波：当前探针输出'}
            </span>
          </div>

          {/* Frequency Control */}
          <div className="px-card space-y-1 p-2">
            <div className="flex items-center justify-between text-[11px] font-black">
              <span className="text-sky-200">声纹主频（Hz）</span>
              <span className="font-mono text-amber-300 tabular-nums">{freqHz} Hz</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!muted) horrorAudio.playButtonPress();
                  setFreqHz((v) => Math.max(SONAR_TARGET_SPEC.minFreqHz, v - 2));
                }}
                className="px-btn !min-h-0 !px-2 !py-0.5"
              >
                -2
              </button>
              <input
                type="range"
                min={SONAR_TARGET_SPEC.minFreqHz}
                max={SONAR_TARGET_SPEC.maxFreqHz}
                step={1}
                value={freqHz}
                aria-label="声纹主频"
                onChange={(e) => setFreqHz(Number(e.target.value))}
                className="h-2 flex-1 accent-sky-400"
              />
              <button
                type="button"
                onClick={() => {
                  if (!muted) horrorAudio.playButtonPress();
                  setFreqHz((v) => Math.min(SONAR_TARGET_SPEC.maxFreqHz, v + 2));
                }}
                className="px-btn !min-h-0 !px-2 !py-0.5"
              >
                +2
              </button>
            </div>
          </div>

          {/* Phase Control */}
          <div className="px-card space-y-1 p-2">
            <div className="flex items-center justify-between text-[11px] font-black">
              <span className="text-violet-200">波形相位角（°）</span>
              <span className="font-mono text-amber-300 tabular-nums">{phaseDeg}°</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!muted) horrorAudio.playButtonPress();
                  setPhaseDeg((v) => Math.max(0, v - 10));
                }}
                className="px-btn !min-h-0 !px-2 !py-0.5"
              >
                -10°
              </button>
              <input
                type="range"
                min={0}
                max={350}
                step={5}
                value={phaseDeg}
                aria-label="波形相位角"
                onChange={(e) => setPhaseDeg(Number(e.target.value))}
                className="h-2 flex-1 accent-violet-400"
              />
              <button
                type="button"
                onClick={() => {
                  if (!muted) horrorAudio.playButtonPress();
                  setPhaseDeg((v) => Math.min(350, v + 10));
                }}
                className="px-btn !min-h-0 !px-2 !py-0.5"
              >
                +10°
              </button>
            </div>
          </div>

          {feedback && (
            <div className="border border-rose-400/70 bg-rose-950/75 px-2.5 py-1.5 text-[11px] font-bold text-rose-200">
              {feedback}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-2 border-t-2 border-[var(--px-ink)] bg-[#0f172a] px-3 py-2">
          <button type="button" onClick={onClose} className="px-btn">
            暂离仪器
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className={`px-btn ${isLocked ? 'px-btn-accent animate-pulse' : ''}`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{isLocked ? '锁定共振 · 解锁录音' : '校验当前波形'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Embedded Minigame #2: 夜班守则·伪展品验真台 (`amber_forgery_audit`)
// ============================================================================

const AmberForgeryAuditModal: React.FC<{
  muted: boolean;
  onSolved: () => void;
  onClose: () => void;
}> = ({ muted, onSolved, onClose }) => {
  const [lampMode, setLampMode] = useState<FlashlightMode>('warm');
  const [flaggedIds, setFlaggedIds] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const submittedRef = useRef(false);

  const toggleFlag = (id: string) => {
    if (!muted) horrorAudio.playButtonPress();
    setErrorMsg(null);
    setFlaggedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) {
        return [prev[1]!, id];
      }
      return [...prev, id];
    });
  };

  const handleSubmit = () => {
    if (submittedRef.current) return;
    if (flaggedIds.length !== 2) {
      if (!muted) horrorAudio.playTabooWarning();
      setErrorMsg('请先勾选恰好 2 件违反夜班守则的拟态伪展品，再加盖蓝晶封存令！');
      return;
    }
    const targetIds = FORGERY_EXHIBITS.filter((e) => e.isCounterfeit).map((e) => e.id);
    const allCorrect =
      targetIds.length === flaggedIds.length &&
      targetIds.every((id) => flaggedIds.includes(id));

    if (allCorrect) {
      submittedRef.current = true;
      if (!muted) soundEngine.playSecretUnlock();
      onSolved();
      return;
    }
    if (!muted) horrorAudio.playTabooWarning();
    setErrorMsg(
      '验真未通过！请切到「紫晶验真灯」逐一核对三条守则：① 偶数齿列（6或8枚）② 翅脉对称 ③ 紫晶下暖金蜜色。'
    );
  };

  return (
    <div
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/80"
      role="dialog"
      aria-modal="true"
      aria-label="夜班守则伪展品验真台"
      onMouseDown={(e) => {
        if (e.button === 0 && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="px-modal flex max-h-full w-full max-w-2xl flex-col overflow-hidden !bg-[#0b1120] !text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-modal-head flex-nowrap">
          <div className="flex min-w-0 items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-300" />
            <span className="truncate text-xs font-black sm:text-sm">
              夜班守则 · 伪展品验真台（标记 2 件拟态伪品）
            </span>
          </div>
          <button type="button" onClick={onClose} aria-label="关闭" className="px-close shrink-0">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3 text-xs [@media(max-height:480px)]:space-y-1.5 [@media(max-height:480px)]:p-2">
          {/* 3 Night Curator Rules + Bench Lamp Switch */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-amber-500/45 bg-[#120e1c] p-2">
            <div className="space-y-0.5 text-[11px] font-bold text-amber-100">
              <div>守则铁律：① 真品齿列必为偶数（6/8） · ② 左右翅脉完全对称 · ③ 紫晶下呈暖金蜜色</div>
              <div className="text-[10px] text-violet-200/85">
                {lampMode === 'uv'
                  ? '✦ 紫晶验真灯已开启：隐藏荧光与血丝破绽正清晰显影！'
                  : '提示：切换右侧「紫晶验真灯」查看展品在 UV 光下的真实树脂反应！'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!muted) horrorAudio.playGlassChime();
                setLampMode((m) => (m === 'warm' ? 'uv' : 'warm'));
              }}
              className={`px-btn shrink-0 ${
                lampMode === 'uv'
                  ? '!border-violet-400 !bg-violet-900 !text-violet-100'
                  : 'px-btn-accent'
              }`}
            >
              <Flashlight className="h-3.5 w-3.5" />
              <span>{lampMode === 'uv' ? '紫晶验真灯 ✦' : '切换紫晶验真灯'}</span>
            </button>
          </div>

          {/* 4 Amber Fossil Cards */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {FORGERY_EXHIBITS.map((ex) => {
              const selected = flaggedIds.includes(ex.id);
              const uvBad = lampMode === 'uv' && ex.uvFluorescence !== 'warm_gold';
              return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => toggleFlag(ex.id)}
                  className={`flex flex-col gap-1.5 border-2 p-2.5 text-left transition-colors ${
                    selected
                      ? 'border-rose-400 bg-rose-950/75 shadow-[inset_3px_0_0_0_#fb7185]'
                      : uvBad
                        ? 'border-violet-400/85 bg-[#1b102d]'
                        : 'border-slate-600/80 bg-[#0d1424] hover:border-amber-400/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-amber-200">
                      [{ex.code}] {ex.name}
                    </span>
                    <span
                      className={`rounded-sm border px-1.5 py-0.5 text-[10px] font-black ${
                        selected
                          ? 'border-rose-300 bg-rose-600 text-white'
                          : 'border-slate-500 bg-slate-800 text-slate-300'
                      }`}
                    >
                      {selected ? '✓ 标记伪品' : '点击标记'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1 text-[10px] font-bold">
                    <span
                      className={`rounded px-1.5 py-0.5 ${
                        ex.toothCount % 2 === 1
                          ? 'bg-amber-950/80 text-amber-200'
                          : 'bg-slate-800/80 text-slate-200'
                      }`}
                    >
                      颌骨齿列：{ex.toothCount} 枚
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 ${
                        ex.wingSymmetry === 'asymmetric'
                          ? 'bg-amber-950/80 text-amber-200'
                          : 'bg-slate-800/80 text-slate-200'
                      }`}
                    >
                      翅脉：{ex.wingSymmetry === 'symmetric' ? '对称' : '反折不对称'}
                    </span>
                  </div>
                  <p className="text-[11px] leading-snug text-slate-200/90">{ex.wingDesc}</p>
                  <div
                    className={`rounded border px-2 py-1 text-[10px] font-bold ${
                      lampMode === 'uv'
                        ? ex.uvFluorescence === 'cold_green'
                          ? 'border-emerald-400/80 bg-emerald-950/80 text-emerald-200'
                          : ex.uvFluorescence === 'crimson_vein'
                            ? 'border-rose-400/80 bg-rose-950/80 text-rose-200'
                            : 'border-amber-400/70 bg-amber-950/60 text-amber-200'
                        : 'border-slate-700 bg-slate-900/75 text-slate-300'
                    }`}
                  >
                    {lampMode === 'uv' ? `✦ UV 显影：${ex.uvHueDesc}` : `暖光观察：${ex.warmHueDesc}`}
                  </div>
                </button>
              );
            })}
          </div>

          {errorMsg && (
            <div className="border border-rose-400/75 bg-rose-950/80 px-2.5 py-1.5 text-[11px] font-bold text-rose-100">
              {errorMsg}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-2 border-t-2 border-[var(--px-ink)] bg-[#0f172a] px-3 py-2">
          <span className="text-[11px] font-bold text-slate-300 tabular-nums">
            已勾选伪品：{flaggedIds.length}/2
          </span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="px-btn">
              取消
            </button>
            <button type="button" onClick={handleSubmit} className="px-btn px-btn-accent">
              <Sparkles className="h-3.5 w-3.5" />
              <span>加盖蓝晶封存令</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Dramatic Rule-Violation Horror Death Overlay (Zero Soft-Lock!)
// ============================================================================

const AmberDeathOverlay: React.FC<{
  deathId: MuseumDeathId;
  discoveredCount: number;
  muted: boolean;
  onRetry: () => void;
}> = ({ deathId, discoveredCount, muted, onRetry }) => {
  const def = MUSEUM_DEATH_DEFS[deathId];
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  useEffect(() => {
    if (!mutedRef.current) {
      horrorAudio.playJumpscareStinger();
    }
  }, [deathId]);

  return (
    <div
      className="safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-[#070208]/95"
      role="alertdialog"
      aria-modal="true"
      aria-label={`${def.code} ${def.title}`}
    >
      <div className="flex max-h-full w-full max-w-lg flex-col overflow-hidden border-[3px] border-rose-500 bg-[#12040a] text-rose-50 shadow-[0_0_42px_rgba(225,29,72,0.45)]">
        <div className="flex items-center justify-between border-b-2 border-rose-500/60 bg-rose-950/80 px-3.5 py-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-300" />
            <span className="font-mono text-xs font-black tracking-wider text-rose-200">
              {def.code} · {def.title}
            </span>
          </div>
          <span className="rounded border border-rose-400/60 bg-black/40 px-1.5 py-0.5 text-[10px] font-black text-rose-200 tabular-nums">
            死局图鉴 {discoveredCount}/2
          </span>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 [@media(max-height:480px)]:space-y-2 [@media(max-height:480px)]:p-3">
          <div className="border-l-4 border-rose-500 bg-black/45 px-3 py-2 text-xs font-black text-rose-200">
            {def.subtitle}
          </div>
          <p className="text-xs leading-relaxed font-bold text-rose-100/95 sm:text-sm">
            {def.epitaph}
          </p>
          <div className="border border-amber-400/50 bg-amber-950/45 px-3 py-2 text-[11px] leading-relaxed font-bold text-amber-200">
            生存提示：{def.hint}
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-end border-t-2 border-rose-500/50 bg-black/50 px-4 py-2.5">
          <button
            type="button"
            onClick={onRetry}
            className="px-btn px-btn-accent !border-amber-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>回到安全点</span>
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Main Component: AmberMuseumGame
// ============================================================================

export const AmberMuseumGame: React.FC<AmberMuseumGameProps> = ({
  character,
  onExit,
  onCleared,
}) => {
  const [phase, setPhase] = useState<GamePhase>('lobby');
  const [save, setSave] = useState<AmberMuseumSave>(() => loadAmberMuseumSave());
  const [roomId, setRoomId] = useState<MuseumRoomId>('sub_platform');
  const [stageMode, setStageMode] = useState<StageMode>('cutscene');
  const [flashlightMode, setFlashlightMode] = useState<FlashlightMode>('warm');

  // Dialogue cutscene state
  const [activeBeats, setActiveBeats] = useState<MuseumStoryBeat[]>([]);
  const [beatIndex, setBeatIndex] = useState(0);
  const [cutsceneOrigin, setCutsceneOrigin] = useState<CutsceneOrigin>('intro');
  const [activeHotspot, setActiveHotspot] = useState<MuseumHotspotDef | null>(null);
  const [typedChars, setTypedChars] = useState(0);

  // Session progress synced with save
  const [sessionClues, setSessionClues] = useState<string[]>(
    () => loadAmberMuseumSave().discoveredClues
  );
  const [sessionTestimonies, setSessionTestimonies] = useState<string[]>(
    () => loadAmberMuseumSave().collectedTestimonies
  );
  const [completedMinigames, setCompletedMinigames] = useState<MuseumMinigameId[]>(
    () => loadAmberMuseumSave().completedMinigames
  );
  const [discoveredDeaths, setDiscoveredDeaths] = useState<MuseumDeathId[]>(
    () => loadAmberMuseumSave().discoveredDeaths
  );

  // Interactive overlays & HUD toggles
  const [activeMinigame, setActiveMinigame] = useState<MuseumMinigameId | null>(null);
  const [activeDeathId, setActiveDeathId] = useState<MuseumDeathId | null>(null);
  const [activeTrap, setActiveTrap] = useState<MuseumTrapDef | null>(null);
  const [showNotebook, setShowNotebook] = useState(false);
  const [notebookTab, setNotebookTab] = useState<'clues' | 'rules' | 'testimonies'>('clues');
  const [showBacklog, setShowBacklog] = useState(false);
  const [showHints, setShowHints] = useState(false);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [nearbyHotspotId, setNearbyHotspotId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [earnedFirstClearCoins, setEarnedFirstClearCoins] = useState(0);

  const backlog = useStoryBacklog();
  const appendBacklog = backlog.pushEntry;
  const resetBacklog = backlog.clearEntries;

  // Audio mute state synced with worldBgmEngine
  const [muted, setMuted] = useState(() => worldBgmEngine.getStatus().muted);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  // DOM & live refs
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveRef = useRef<LiveMuseumState>(createRoomLiveState(MUSEUM_ROOMS.sub_platform));
  const toastCounterRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const finaleTimerRef = useRef<number | null>(null);
  const windowBlurredRef = useRef(false);
  const documentHiddenRef = useRef(typeof document !== 'undefined' ? document.hidden : false);
  const kbLeftKeysRef = useRef<Set<string>>(new Set());
  const kbRightKeysRef = useRef<Set<string>>(new Set());
  const touchLeftPointersRef = useRef<Set<number>>(new Set());
  const touchRightPointersRef = useRef<Set<number>>(new Set());
  const onSaveSlotChangedRef = useRef<() => void>(() => {});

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

  // Live synced refs for 60fps loop
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const stageModeRef = useRef(stageMode);
  stageModeRef.current = stageMode;
  const flashlightRef = useRef(flashlightMode);
  flashlightRef.current = flashlightMode;
  const showHintsRef = useRef(showHints);
  showHintsRef.current = showHints;
  const sessionCluesRef = useRef(sessionClues);
  sessionCluesRef.current = sessionClues;
  const sessionTestimoniesRef = useRef(sessionTestimonies);
  sessionTestimoniesRef.current = sessionTestimonies;
  const completedMinigamesRef = useRef(completedMinigames);
  completedMinigamesRef.current = completedMinigames;
  const modalOpen =
    showNotebook ||
    showBacklog ||
    exitConfirmOpen ||
    mobileMenuOpen ||
    activeMinigame !== null ||
    activeDeathId !== null ||
    activeTrap !== null;
  const modalOpenRef = useRef(modalOpen);
  modalOpenRef.current = modalOpen;

  const currentRoom = MUSEUM_ROOMS[roomId];
  const activeBeatsRef = useRef(activeBeats);
  activeBeatsRef.current = activeBeats;
  const beatIndexRef = useRef(beatIndex);
  beatIndexRef.current = beatIndex;
  const currentBeat = stageMode === 'cutscene' ? (activeBeats[beatIndex] ?? null) : null;
  const playerDisplayName =
    character.nickname?.trim() || (EDITION.isPureGame ? '福瑞策展员' : '东东策展员');
  const characterRef = useRef(character);
  characterRef.current = character;
  const playerDisplayNameRef = useRef(playerDisplayName);
  playerDisplayNameRef.current = playerDisplayName;

  const sonarDone =
    completedMinigames.includes('amber_sonar_tune') ||
    sessionClues.includes('clue_sonar_waveform');
  const auditDone =
    completedMinigames.includes('amber_forgery_audit') ||
    sessionClues.includes('clue_forgery_audit');
  const vaultUnlocked = auditDone;
  const vaultUnlockedRef = useRef(vaultUnlocked);
  vaultUnlockedRef.current = vaultUnlocked;
  const sonarDoneRef = useRef(sonarDone);
  sonarDoneRef.current = sonarDone;
  const auditDoneRef = useRef(auditDone);
  auditDoneRef.current = auditDone;

  const currentActNum = useMemo(
    () => computeMuseumAct(sessionClues, completedMinigames),
    [sessionClues, completedMinigames]
  );
  const currentActMeta = MUSEUM_ACTS[currentActNum];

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
    (text: string, tone: ToastState['tone'] = 'info', durationMs = 3400) => {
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
    (cue?: MuseumSfxCue) => {
      if (mutedRef.current || !cue) return;
      switch (cue) {
        case 'door':
          horrorAudio.playWoodDoorCreak();
          break;
        case 'chime':
        case 'sonar':
          horrorAudio.playGlassChime();
          break;
        case 'uv':
          horrorAudio.playButtonPress();
          horrorAudio.playGlassChime();
          break;
        case 'heartbeat':
          horrorAudio.playHeartbeat();
          break;
        case 'paper':
          horrorAudio.playPaperRustle();
          break;
        case 'sparkle':
          soundEngine.playSecretUnlock();
          break;
        case 'click':
        default:
          soundEngine.playClick();
          break;
      }
    },
    []
  );

  const handleToggleFlashlight = useCallback(() => {
    setFlashlightMode((prev) => {
      const next: FlashlightMode = prev === 'warm' ? 'uv' : 'warm';
      flashlightRef.current = next;
      if (!mutedRef.current) {
        horrorAudio.playButtonPress();
        if (next === 'uv') horrorAudio.playGlassChime();
      }
      pushToast(
        next === 'uv'
          ? '✦ 已切换「紫晶验真光」：扫过守则板、展柜和裂隙可显影隐藏线索！'
          : '已切换「暖光手电」：常规巡馆照明模式。',
        next === 'uv' ? 'clue' : 'info',
        2600
      );
      return next;
    });
  }, [pushToast]);

  const handleToggleMute = useCallback(() => {
    const nextMuted = !mutedRef.current;
    mutedRef.current = nextMuted;
    setMuted(nextMuted);
    if (worldBgmEngine.getStatus().muted !== nextMuted) {
      worldBgmEngine.setMuted(nextMuted);
    }
    setInstanceAmbientMuted(nextMuted);
    if (nextMuted) {
      horrorAudio.stopAll();
    } else {
      unlockInstanceAmbient();
    }
  }, []);

  const handleExitMuseum = useCallback(() => {
    clearTimers();
    stopInstanceAmbient(0.25);
    horrorAudio.stopAll();
    worldBgmEngine.setExternalMute(false, 'amber_museum');
    onExit();
  }, [clearTimers, onExit]);

  const handleConfirmReturnToLobby = useCallback(() => {
    clearTimers();
    horrorAudio.stopAll();
    liveRef.current.purifyAnimating = false;
    liveRef.current.purifyProgress = 0;
    clearAllWalkInputs();
    setExitConfirmOpen(false);
    setShowBacklog(false);
    setShowNotebook(false);
    setMobileMenuOpen(false);
    setActiveMinigame(null);
    setActiveDeathId(null);
    setActiveTrap(null);
    resetBacklog();
    setPhase('lobby');
  }, [clearAllWalkInputs, clearTimers, resetBacklog]);

  // ---- Audio & Renderer Cache Lifecycle ----
  useEffect(() => {
    soundEngine.stopBgm();
    worldBgmEngine.setExternalMute(true, 'amber_museum');
    const syncAudioFromWorld = () => {
      const status = worldBgmEngine.getStatus();
      const otherExtMuted = worldBgmEngine.hasExternalMuteOtherThan('amber_museum');
      const scaledVol = Math.max(0, Math.min(1, status.volume * 0.95));
      setInstanceAmbientExternalMuted(otherExtMuted);
      setInstanceAmbientMuted(Boolean(mutedRef.current || status.muted));
      syncInstanceAmbientVolume(scaledVol);
    };
    syncAudioFromWorld();

    let lastGlobalMuted = worldBgmEngine.getStatus().muted;
    const unsubBgm = worldBgmEngine.subscribe((status) => {
      if (status.muted !== lastGlobalMuted) {
        lastGlobalMuted = status.muted;
        mutedRef.current = status.muted;
        setMuted(status.muted);
        if (status.muted) {
          horrorAudio.stopAll();
        }
      }
      syncAudioFromWorld();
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
      stopInstanceAmbient(0.25);
      worldBgmEngine.setExternalMute(false, 'amber_museum');
      setInstanceAmbientMuted(Boolean(worldBgmEngine.getStatus().muted));
      disposeAmberMuseumRendererCaches();
      disposePixelcoreLightingResources();
      disposeMysteryCastSpriteCache();
    };
  }, [clearTimers]);

  useEffect(() => {
    const status = worldBgmEngine.getStatus();
    const effectiveMuted = Boolean(muted || status.muted);
    const vol = Math.max(0, Math.min(1, status.volume * 0.95));
    syncInstanceAmbientVolume(vol);
    setInstanceAmbientMuted(effectiveMuted);
    if (phase === 'playing') {
      if (!effectiveMuted) unlockInstanceAmbient();
      startInstanceAmbient('dungeon_cavern', vol);
    } else {
      stopInstanceAmbient(0.35);
    }
  }, [muted, phase]);

  // Save-slot switch resets ALL transient state cleanly
  onSaveSlotChangedRef.current = () => {
    clearTimers();
    clearAllWalkInputs();
    horrorAudio.stopAll();
    const fresh = loadAmberMuseumSave();
    setSave(fresh);
    setSessionClues([...fresh.discoveredClues]);
    sessionCluesRef.current = [...fresh.discoveredClues];
    setSessionTestimonies([...fresh.collectedTestimonies]);
    sessionTestimoniesRef.current = [...fresh.collectedTestimonies];
    setCompletedMinigames([...fresh.completedMinigames]);
    completedMinigamesRef.current = [...fresh.completedMinigames];
    setDiscoveredDeaths([...fresh.discoveredDeaths]);
    setPhase('lobby');
    setRoomId('sub_platform');
    setStageMode('explore');
    setFlashlightMode('warm');
    setActiveBeats([]);
    setBeatIndex(0);
    setTypedChars(0);
    setActiveHotspot(null);
    setActiveMinigame(null);
    setActiveDeathId(null);
    setActiveTrap(null);
    setShowNotebook(false);
    setShowBacklog(false);
    setExitConfirmOpen(false);
    setMobileMenuOpen(false);
    setEarnedFirstClearCoins(0);
    setToast(null);
    resetBacklog();
    liveRef.current = createRoomLiveState(MUSEUM_ROOMS.sub_platform);
  };

  // ---- Beat Choreography & Cutscene Launching ----
  const applyBeatChoreography = useCallback(
    (beat: MuseumStoryBeat | null) => {
      const s = liveRef.current;
      s.stageCue = beat?.stageCue ?? (s.roomId === 'crystal_foyer' ? 'crystal_hum' : 'none');
      for (const a of s.actors) {
        a.isSpeaking = Boolean(beat && beat.speakerId === a.id);
      }
      if (!beat) return;
      playCueSfx(beat.sfxCue);
      if (beat.actions) {
        for (const act of beat.actions) {
          if (act.actorId === 'player') {
            if (typeof act.moveToX === 'number') {
              s.walkTargetX = Math.max(76, Math.min(564, act.moveToX));
            }
            if (act.facing) s.playerFacing = act.facing;
            if (act.hop) {
              s.playerHopTimer = 0.28;
              s.playerHopDuration = 0.28;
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
            target.hopTimer = 0.3;
            target.hopDuration = 0.3;
          }
        }
      }
      appendBacklog({
        speaker: beat.speakerId === 'player' ? playerDisplayName : beat.speakerName,
        speakerId: resolvePortraitForSpeaker(beat.speakerId, character),
        text: beat.text,
        chapter: MUSEUM_ROOMS[s.roomId].name,
        tag: beat.speakerId === 'narrator' ? 'system' : 'dialogue',
      });
    },
    [appendBacklog, character, playCueSfx, playerDisplayName]
  );

  const launchCutscene = useCallback(
    (
      beats: MuseumStoryBeat[],
      origin: CutsceneOrigin,
      hotspot: MuseumHotspotDef | null = null
    ) => {
      clearAllWalkInputs();
      setActiveHotspot(hotspot);
      setCutsceneOrigin(origin);
      setActiveBeats(beats);
      setBeatIndex(0);
      setTypedChars(getInitialTypedChars(beats[0]?.text.length ?? 0));
      setStageMode('cutscene');
      applyBeatChoreography(beats[0] ?? null);
    },
    [applyBeatChoreography, clearAllWalkInputs]
  );

  // ---- Room Transitions ----
  const enterRoom = useCallback(
    (
      nextRoomId: MuseumRoomId,
      opts: { fromSide?: 'left' | 'right' | null; silent?: boolean } = {}
    ) => {
      if (liveRef.current.purifyAnimating || finaleTimerRef.current !== null) return;
      if (nextRoomId === liveRef.current.roomId) return;
      const target = MUSEUM_ROOMS[nextRoomId];
      if (target.lockedUntilAudit && !vaultUnlockedRef.current) {
        if (!mutedRef.current) horrorAudio.playTabooWarning();
        pushToast(
          '第 0 号秘库尚未解锁！请先在声纹档案室调谐 68Hz，再于琥珀长廊验真台封存 2 件伪展品！',
          'info',
          4200
        );
        return;
      }

      let spawnX = target.defaultSpawnX;
      let facing: 'left' | 'right' = 'right';
      if (opts.fromSide === 'left') {
        spawnX = 538;
        facing = 'left';
      } else if (opts.fromSide === 'right') {
        spawnX = 102;
        facing = 'right';
      }

      liveRef.current = createRoomLiveState(target, spawnX, facing);
      setRoomId(nextRoomId);
      setNearbyHotspotId(null);
      setActiveHotspot(null);
      setMobileMenuOpen(false);
      setStageMode('explore');
      setActiveBeats([]);
      applyBeatChoreography(null);
      if (!opts.silent) {
        if (!mutedRef.current) horrorAudio.playWoodDoorCreak();
        pushToast(`进入 ${target.fullTitle}`, 'info', 2200);
      }
    },
    [applyBeatChoreography, pushToast]
  );
  const enterRoomRef = useRef(enterRoom);
  enterRoomRef.current = enterRoom;

  // ---- Start Run ----
  const startInvestigation = useCallback(
    (resetProgress: boolean) => {
      clearTimers();
      if (!mutedRef.current) unlockInstanceAmbient();
      const loaded = loadAmberMuseumSave();
      setSave(loaded);

      const initClues = resetProgress ? [] : [...loaded.discoveredClues];
      const initTestimonies = resetProgress ? [] : [...loaded.collectedTestimonies];
      const initMinigames = resetProgress ? [] : [...loaded.completedMinigames];
      setSessionClues(initClues);
      sessionCluesRef.current = initClues;
      setSessionTestimonies(initTestimonies);
      sessionTestimoniesRef.current = initTestimonies;
      setCompletedMinigames(initMinigames);
      completedMinigamesRef.current = initMinigames;
      setDiscoveredDeaths([...loaded.discoveredDeaths]);

      setActiveMinigame(null);
      setActiveDeathId(null);
      setActiveTrap(null);
      setShowNotebook(false);
      setShowBacklog(false);
      setExitConfirmOpen(false);
      setMobileMenuOpen(false);
      setEarnedFirstClearCoins(0);
      setFlashlightMode('warm');
      flashlightRef.current = 'warm';
      if (resetProgress) {
        resetBacklog();
      }

      const isResume = !resetProgress && (initClues.length > 0 || initMinigames.length > 0);
      const startRoomId: MuseumRoomId = isResume
        ? resolveMuseumTargetRoom(initClues, initMinigames)
        : 'sub_platform';

      liveRef.current = createRoomLiveState(MUSEUM_ROOMS[startRoomId]);
      clearAllWalkInputs();
      setRoomId(startRoomId);
      setPhase('playing');
      if (isResume) {
        setStageMode('explore');
        setActiveBeats([]);
        setBeatIndex(0);
        setActiveHotspot(null);
        applyBeatChoreography(null);
      } else {
        launchCutscene(MUSEUM_INTRO_BEATS, 'intro', null);
      }
    },
    [applyBeatChoreography, clearTimers, launchCutscene, resetBacklog]
  );

  // ---- Finalize True Ending (STRICT Persist-Before-Reward!) ----
  const finalizeVictoryEnding = useCallback(() => {
    const prevSave = loadAmberMuseumSave();
    const { save: clearedSave, persisted, isFirstClear } = recordAmberMuseumClear();
    setSave(clearedSave);
    setSessionClues([...clearedSave.discoveredClues]);
    sessionCluesRef.current = [...clearedSave.discoveredClues];
    setCompletedMinigames([...clearedSave.completedMinigames]);
    completedMinigamesRef.current = [...clearedSave.completedMinigames];

    if (!persisted) {
      setEarnedFirstClearCoins(0);
      pushToast('存档写入失败，未能发放首通奖励，请检查浏览器存储空间。', 'danger', 4800);
    } else {
      if (isFirstClear) {
        const credit = tryAddTownHoneyCoins(AMBER_MUSEUM_FIRST_CLEAR_REWARD, {
          skipArcadeMultiplier: true,
        });
        if (credit.ok) {
          setEarnedFirstClearCoins(credit.appliedDelta);
          if (!mutedRef.current) soundEngine.playCoinPickup();
          pushToast(`首通解封！获得 +${credit.appliedDelta} 蜜罐币！`, 'unlock', 4400);
        } else {
          const rolledBack = { ...clearedSave, rewardClaimed: prevSave.rewardClaimed };
          saveAmberMuseumSave(rolledBack);
          setSave(rolledBack);
          setEarnedFirstClearCoins(0);
          pushToast('蜜罐币入账写入失败，请检查浏览器存储空间后重试。', 'danger', 4500);
        }
      } else {
        setEarnedFirstClearCoins(0);
      }
      if (typeof window !== 'undefined') {
        try {
          window.dispatchEvent(new Event('dongdong:achievement-check'));
        } catch {
          // ignore
        }
      }
      onCleared?.();
    }

    liveRef.current.purifyAnimating = true;
    liveRef.current.purifyProgress = 1;
    if (finaleTimerRef.current !== null) {
      window.clearTimeout(finaleTimerRef.current);
      finaleTimerRef.current = null;
    }
    finaleTimerRef.current = window.setTimeout(() => {
      finaleTimerRef.current = null;
      liveRef.current.purifyAnimating = false;
      setPhase('ending');
    }, 650);
  }, [onCleared, pushToast]);

  // ---- Trigger Hotspot ----
  const triggerHotspot = useCallback(
    (hs: MuseumHotspotDef) => {
      if (finaleTimerRef.current !== null || liveRef.current.purifyAnimating) return;
      if (stageModeRef.current !== 'explore' || modalOpenRef.current) return;
      const s = liveRef.current;
      s.walkTargetX = null;
      s.pendingHotspotId = null;
      s.pendingTrapId = null;
      s.pendingExitRoom = null;
      s.playerWalking = false;
      s.playerFacing = hs.x >= s.playerX ? 'right' : 'left';
      s.playerHopTimer = 0.24;
      s.playerHopDuration = 0.24;

      if (hs.id === 'hs_vault_monolith') {
        s.purifyAnimating = true;
        launchCutscene(VAULT_FINALE_BEATS, 'finale', hs);
        return;
      }

      if (hs.minigameId === 'amber_sonar_tune') {
        if (sonarDoneRef.current) {
          launchCutscene(SONAR_SOLVED_BEATS, 'sonar_solved', hs);
        } else {
          launchCutscene(SONAR_LEADIN_BEATS, 'sonar_leadin', hs);
        }
        return;
      }

      if (hs.minigameId === 'amber_forgery_audit') {
        if (auditDoneRef.current) {
          launchCutscene(AUDIT_SOLVED_BEATS, 'audit_solved', hs);
          return;
        }
        if (!sonarDoneRef.current) {
          pushToast(
            '先去右侧「地下声纹档案室」校准 68Hz 声纹调谐仪，确认初代馆长封存指令后再验真！',
            'info',
            4000
          );
          if (!mutedRef.current) horrorAudio.playPaperRustle();
          return;
        }
        launchCutscene(AUDIT_LEADIN_BEATS, 'audit_leadin', hs);
        return;
      }

      launchCutscene(hs.beats, 'hotspot', hs);
    },
    [launchCutscene, pushToast]
  );
  const triggerHotspotRef = useRef(triggerHotspot);
  triggerHotspotRef.current = triggerHotspot;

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
      applyBeatChoreography(activeBeats[nextIdx] ?? null);
      return;
    }

    applyBeatChoreography(null);

    if (cutsceneOrigin === 'finale') {
      setStageMode('explore');
      finalizeVictoryEnding();
      return;
    }

    if (cutsceneOrigin === 'sonar_leadin') {
      setStageMode('explore');
      setActiveHotspot(null);
      setActiveMinigame('amber_sonar_tune');
      return;
    }

    if (cutsceneOrigin === 'audit_leadin') {
      setStageMode('explore');
      setActiveHotspot(null);
      setActiveMinigame('amber_forgery_audit');
      return;
    }

    if (cutsceneOrigin === 'sonar_solved') {
      setStageMode('explore');
      setActiveHotspot(null);
      pushToast('进入第 4/5 幕！返回「琥珀标本长廊」启动伪展品验真台！', 'clue', 3800);
      return;
    }

    if (cutsceneOrigin === 'audit_solved') {
      setStageMode('explore');
      setActiveHotspot(null);
      pushToast('第 0 号秘库已解锁！前往「地下声纹档案室」右侧步入终极秘库！', 'unlock', 4200);
      return;
    }

    if (cutsceneOrigin === 'hotspot' && activeHotspot) {
      const finished = activeHotspot;
      setActiveHotspot(null);

      if (finished.clueId && !sessionCluesRef.current.includes(finished.clueId)) {
        const nextClues = [...sessionCluesRef.current, finished.clueId];
        setSessionClues(nextClues);
        sessionCluesRef.current = nextClues;
        setSave(recordAmberMuseumClue(finished.clueId));
        const meta = MUSEUM_CLUES.find((c) => c.id === finished.clueId);
        if (meta) {
          pushToast(`卷宗收录：◆ ${meta.title}`, 'clue', 3400);
        }
      }

      if (finished.testimonyId && !sessionTestimoniesRef.current.includes(finished.testimonyId)) {
        const nextT = [...sessionTestimoniesRef.current, finished.testimonyId];
        setSessionTestimonies(nextT);
        sessionTestimoniesRef.current = nextT;
        setSave(recordAmberMuseumTestimony(finished.testimonyId));
        const tMeta = MUSEUM_TESTIMONIES.find((t) => t.id === finished.testimonyId);
        if (tMeta) {
          pushToast(`已录证言：${tMeta.name}（${tMeta.role}）`, 'info', 2800);
        }
      }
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
  ]);
  const advanceBeatRef = useRef(advanceBeat);
  advanceBeatRef.current = advanceBeat;

  // ---- Minigame Completion Handlers ----
  const handleSonarSolved = useCallback(() => {
    setActiveMinigame(null);
    const nextGames: MuseumMinigameId[] = completedMinigamesRef.current.includes('amber_sonar_tune')
      ? completedMinigamesRef.current
      : [...completedMinigamesRef.current, 'amber_sonar_tune'];
    setCompletedMinigames(nextGames);
    completedMinigamesRef.current = nextGames;
    recordAmberMuseumMinigame('amber_sonar_tune');

    if (!sessionCluesRef.current.includes('clue_sonar_waveform')) {
      const nextClues = [...sessionCluesRef.current, 'clue_sonar_waveform'];
      setSessionClues(nextClues);
      sessionCluesRef.current = nextClues;
      setSave(recordAmberMuseumClue('clue_sonar_waveform'));
    } else {
      setSave(loadAmberMuseumSave());
    }
    launchCutscene(SONAR_SOLVED_BEATS, 'sonar_solved', null);
  }, [launchCutscene]);

  const handleAuditSolved = useCallback(() => {
    setActiveMinigame(null);
    const nextGames: MuseumMinigameId[] = completedMinigamesRef.current.includes('amber_forgery_audit')
      ? completedMinigamesRef.current
      : [...completedMinigamesRef.current, 'amber_forgery_audit'];
    setCompletedMinigames(nextGames);
    completedMinigamesRef.current = nextGames;
    recordAmberMuseumMinigame('amber_forgery_audit');

    if (!sessionCluesRef.current.includes('clue_forgery_audit')) {
      const nextClues = [...sessionCluesRef.current, 'clue_forgery_audit'];
      setSessionClues(nextClues);
      sessionCluesRef.current = nextClues;
      setSave(recordAmberMuseumClue('clue_forgery_audit'));
    } else {
      setSave(loadAmberMuseumSave());
    }
    launchCutscene(AUDIT_SOLVED_BEATS, 'audit_solved', null);
  }, [launchCutscene]);

  // ---- Trap Choice Handlers ----
  const handleTriggerTrapDeath = useCallback(
    (deathId: MuseumDeathId) => {
      setActiveTrap(null);
      const res = recordAmberMuseumDeath(deathId);
      setSave(res.save);
      setDiscoveredDeaths([...res.save.discoveredDeaths]);
      const def = MUSEUM_DEATH_DEFS[deathId];
      appendBacklog({
        speaker: '禁忌死局',
        text: `${def.code} · ${def.title}：${def.subtitle}`,
        chapter: MUSEUM_ROOMS[liveRef.current.roomId].name,
        tag: 'system',
      });
      setActiveDeathId(deathId);
    },
    [appendBacklog]
  );

  const handleRetryFromDeath = useCallback(() => {
    if (!activeDeathId) return;
    horrorAudio.stopAll();
    const def = MUSEUM_DEATH_DEFS[activeDeathId];
    setActiveDeathId(null);
    if (!mutedRef.current) soundEngine.playClick();
    liveRef.current = createRoomLiveState(MUSEUM_ROOMS[def.safeRoom], def.safeX, 'right');
    clearAllWalkInputs();
    setRoomId(def.safeRoom);
    setStageMode('explore');
    pushToast('已回到安全点！牢记《夜班策展守则》，切勿再触犯禁忌。', 'info', 3400);
  }, [activeDeathId, clearAllWalkInputs, pushToast]);

  // ---- External Dialog Occlusion & Visibility Auto-Pause ----
  const isOccludedByExternalDialog = useCallback((dialogs: readonly HTMLElement[]): boolean => {
    const root = rootRef.current;
    if (!root) return false;
    for (let i = 0; i < dialogs.length; i++) {
      const dlg = dialogs[i];
      if (dlg === root || root.contains(dlg) || dlg.contains(root)) continue;
      if (
        dlg.getAttribute('aria-modal') === 'false' ||
        dlg.hasAttribute('data-no-scrim') ||
        dlg.hasAttribute('data-cameo-dialog')
      ) {
        continue;
      }
      return true;
    }
    return false;
  }, []);

  const hasCachedExternalDialog = useCallback(
    () => isOccludedByExternalDialog(getCachedVisibleDialogs(true)),
    [isOccludedByExternalDialog]
  );

  const hasFreshExternalDialog = useCallback(
    () => isOccludedByExternalDialog(getFreshVisibleDialogs(true)),
    [isOccludedByExternalDialog]
  );

  // ---- Typewriter Effect (Pause-Aware on Hidden / External Dialog Occlusion) ----
  useEffect(() => {
    if (phase !== 'playing' || stageMode !== 'cutscene' || !currentBeat || isTypewriterDone) return;
    const textLen = fullBeatText.length;
    const initChars = getInitialTypedChars(textLen);
    const charMs = getTypewriterCharMs();
    if (charMs <= 0 || initChars >= textLen) {
      setTypedChars(textLen);
      return;
    }
    setTypedChars((prev) => (prev >= textLen ? textLen : Math.max(prev, initChars)));

    let disposed = false;
    let timerId: number | null = null;
    let elapsedMs = 0;
    let lastTickAt = performance.now();
    let isOccluded = hasCachedExternalDialog();

    const stopTimer = () => {
      if (timerId !== null) {
        window.clearInterval(timerId);
        timerId = null;
      }
    };

    const step = () => {
      if (disposed || document.hidden || isOccluded) return;
      const now = performance.now();
      const dtMs = Math.min(250, Math.max(0, now - lastTickAt));
      lastTickAt = now;
      elapsedMs += dtMs;
      const target = Math.min(
        textLen,
        Math.max(initChars, initChars + Math.floor(elapsedMs / charMs))
      );
      setTypedChars((prev) => (target > prev ? target : prev));
      if (target >= textLen) {
        stopTimer();
      }
    };

    const startTimer = () => {
      if (disposed || document.hidden || isOccluded || timerId !== null) return;
      lastTickAt = performance.now();
      timerId = window.setInterval(step, Math.max(16, Math.min(34, charMs)));
    };

    const syncPause = () => {
      isOccluded = hasCachedExternalDialog();
      if (document.hidden || isOccluded) {
        stopTimer();
      } else {
        startTimer();
      }
    };

    document.addEventListener('visibilitychange', syncPause);
    const unsubDialogs = subscribeVisibleDialogs(syncPause);
    syncPause();

    return () => {
      disposed = true;
      stopTimer();
      document.removeEventListener('visibilitychange', syncPause);
      unsubDialogs();
    };
  }, [phase, stageMode, currentBeat, beatIndex, fullBeatText, isTypewriterDone, hasCachedExternalDialog]);

  useEffect(() => {
    return subscribeVisibleDialogs(() => {
      if (hasCachedExternalDialog()) {
        clearAllWalkInputs();
      }
    });
  }, [clearAllWalkInputs, hasCachedExternalDialog]);

  useEffect(() => {
    if (stageMode !== 'explore' || modalOpen || exitConfirmOpen) {
      clearAllWalkInputs();
    }
  }, [clearAllWalkInputs, exitConfirmOpen, modalOpen, stageMode]);

  // ---- Keyboard Controls (Fullscreen-First Escape + WASD/Arrows + F Flashlight + E/Space + Tab) ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (hasFreshExternalDialog()) return;

      const target = e.target as HTMLElement | null;
      const inInput = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );

      if (e.key === 'Escape' && !e.altKey && !e.ctrlKey && !e.metaKey) {
        if (typeof document !== 'undefined' && document.fullscreenElement) {
          return;
        }
        if (e.repeat) return;
        const fsModal = document.querySelector<HTMLElement>('.px-modal[data-px-fullscreen="true"]');
        if (fsModal) {
          e.preventDefault();
          const fsBtn = fsModal.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          if (fsBtn) {
            fsBtn.click();
          } else {
            fsModal.removeAttribute('data-px-fullscreen');
          }
          return;
        }
        if (finaleTimerRef.current !== null || liveRef.current.purifyAnimating) {
          e.preventDefault();
          return;
        }
        if (activeDeathId !== null) {
          e.preventDefault();
          handleRetryFromDeath();
          return;
        }
        if (activeTrap !== null) {
          e.preventDefault();
          setActiveTrap(null);
          return;
        }
        if (activeMinigame !== null) {
          e.preventDefault();
          setActiveMinigame(null);
          return;
        }
        if (exitConfirmOpen) {
          e.preventDefault();
          setExitConfirmOpen(false);
          return;
        }
        if (showBacklog) {
          e.preventDefault();
          setShowBacklog(false);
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
        if (phaseRef.current === 'playing') {
          e.preventDefault();
          clearAllWalkInputs();
          setExitConfirmOpen(true);
          return;
        }
        e.preventDefault();
        handleExitMuseum();
        return;
      }

      if (phaseRef.current !== 'playing' || inInput) return;
      if (showBacklog) return;
      if (finaleTimerRef.current !== null) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const inBtn = Boolean(target?.closest('button, a[href], summary, [role="button"]'));
      if (
        activeTrap !== null &&
        activeDeathId === null &&
        activeMinigame === null &&
        !exitConfirmOpen &&
        !showNotebook &&
        !mobileMenuOpen
      ) {
        if (e.repeat) return;
        if (e.key === '1') {
          e.preventDefault();
          handleTriggerTrapDeath(activeTrap.id);
        } else if (e.key === '2') {
          e.preventDefault();
          const msg = activeTrap.safeFeedback;
          setActiveTrap(null);
          if (!mutedRef.current) soundEngine.playClick();
          pushToast(msg, 'info', 3400);
        }
        return;
      }
      if (
        !liveRef.current.purifyAnimating &&
        !e.repeat &&
        (e.key === 'l' || e.key === 'L') &&
        !showNotebook &&
        !mobileMenuOpen &&
        !exitConfirmOpen &&
        activeMinigame === null &&
        activeDeathId === null &&
        activeTrap === null
      ) {
        e.preventDefault();
        setShowBacklog((v) => !v);
        return;
      }
      if (modalOpenRef.current) return;

      if (!liveRef.current.purifyAnimating && !e.repeat && (e.key === 'f' || e.key === 'F')) {
        e.preventDefault();
        handleToggleFlashlight();
        return;
      }

      if (!liveRef.current.purifyAnimating && !e.repeat && e.key === 'Tab') {
        e.preventDefault();
        if (!mutedRef.current) horrorAudio.playPaperRustle();
        setShowNotebook(true);
        return;
      }

      if (stageModeRef.current === 'cutscene') {
        if (e.key === ' ' || e.key === 'Enter' || e.key === 'e' || e.key === 'E') {
          if ((e.key === ' ' || e.key === 'Enter') && inBtn) return;
          e.preventDefault();
          if (e.repeat) return;
          advanceBeatRef.current();
        }
        return;
      }

      if (liveRef.current.purifyAnimating) return;

      const s = liveRef.current;
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        kbLeftKeysRef.current.add(e.key.toLowerCase());
        syncWalkInputs();
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        s.pendingTrapId = null;
        s.pendingExitRoom = null;
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        kbRightKeysRef.current.add(e.key.toLowerCase());
        syncWalkInputs();
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        s.pendingTrapId = null;
        s.pendingExitRoom = null;
      } else if (e.key === 'e' || e.key === 'E' || e.key === ' ' || e.key === 'Enter') {
        if ((e.key === ' ' || e.key === 'Enter') && inBtn) return;
        e.preventDefault();
        if (e.repeat) return;
        const room = MUSEUM_ROOMS[s.roomId];
        if (s.nearbyHotspotId) {
          const hs = room.hotspots.find((h) => h.id === s.nearbyHotspotId);
          if (hs) {
            triggerHotspotRef.current(hs);
            return;
          }
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        kbLeftKeysRef.current.delete(e.key.toLowerCase());
        syncWalkInputs();
      }
      if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        kbRightKeysRef.current.delete(e.key.toLowerCase());
        syncWalkInputs();
      }
    };

    const onBlur = () => {
      windowBlurredRef.current = true;
      clearAllWalkInputs();
    };
    const onFocus = () => {
      windowBlurredRef.current = false;
    };
    const onVisibility = () => {
      documentHiddenRef.current = document.hidden;
      if (document.hidden) {
        clearAllWalkInputs();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [
    activeDeathId,
    activeMinigame,
    activeTrap,
    clearAllWalkInputs,
    exitConfirmOpen,
    handleRetryFromDeath,
    handleToggleFlashlight,
    handleTriggerTrapDeath,
    hasFreshExternalDialog,
    mobileMenuOpen,
    handleExitMuseum,
    pushToast,
    showBacklog,
    showNotebook,
    syncWalkInputs,
  ]);

  // ---- 60FPS Simulation & Canvas Render Loop ----
  useEffect(() => {
    if (phase !== 'playing') return;
    let rafId = 0;
    let disposed = false;
    let lastMs = performance.now();
    let elapsedSec = 0;
    let isOccluded = hasCachedExternalDialog();

    const tick = (nowMs: number) => {
      rafId = 0;
      if (disposed || (typeof document !== 'undefined' && document.hidden) || isOccluded) return;
      const rawDt = (nowMs - lastMs) / 1000;
      lastMs = nowMs;

      const occluded =
        documentHiddenRef.current ||
        windowBlurredRef.current ||
        isOccluded;
      const dt = occluded ? 0 : Math.min(0.05, Math.max(0, rawDt));
      elapsedSec += dt;

      const s = liveRef.current;
      const room = MUSEUM_ROOMS[s.roomId];

      // Update cast actors
      for (const a of s.actors) {
        const dx = a.targetX - a.x;
        if (Math.abs(dx) > 1.5) {
          const step = Math.sign(dx) * Math.min(Math.abs(dx), 125 * dt);
          a.x += step;
          a.walking = true;
          a.facing = dx >= 0 ? 'right' : 'left';
        } else {
          a.x = a.targetX;
          a.walking = false;
        }
        if (a.hopTimer > 0) {
          a.hopTimer = Math.max(0, a.hopTimer - dt);
          const frac = 1 - a.hopTimer / Math.max(0.01, a.hopDuration);
          a.hopOffset = Math.sin(frac * Math.PI) * 10;
        } else {
          a.hopOffset = 0;
        }
      }

      // Player hop
      if (s.playerHopTimer > 0) {
        s.playerHopTimer = Math.max(0, s.playerHopTimer - dt);
      }
      const playerHopY =
        s.playerHopTimer > 0
          ? Math.sin((1 - s.playerHopTimer / Math.max(0.01, s.playerHopDuration)) * Math.PI) * 10
          : 0;

      // Purify animation in Vault Zero
      if (s.purifyAnimating && s.purifyProgress < 1) {
        s.purifyProgress = Math.min(1, s.purifyProgress + dt * 0.48);
      }

      // Player movement
      if (!modalOpenRef.current && dt > 0) {
        const speed = 152;
        if (stageModeRef.current === 'explore') {
          if (s.keyLeft !== s.keyRight) {
            const dir = s.keyRight ? 1 : -1;
            s.playerX = Math.max(52, Math.min(MUSEUM_W - 52, s.playerX + dir * speed * dt));
            s.playerFacing = dir > 0 ? 'right' : 'left';
            s.playerWalking = true;
          } else if (s.walkTargetX !== null) {
            const dx = s.walkTargetX - s.playerX;
            if (Math.abs(dx) <= 4) {
              s.playerX = s.walkTargetX;
              s.walkTargetX = null;
              s.playerWalking = false;

              if (s.pendingExitRoom) {
                const targetRm = s.pendingExitRoom;
                const fromSide = s.pendingExitFromSide;
                s.pendingExitRoom = null;
                s.pendingExitFromSide = null;
                enterRoomRef.current(targetRm, { fromSide });
              } else if (s.pendingTrapId) {
                const trapDef = MUSEUM_TRAPS.find((t) => t.id === s.pendingTrapId);
                s.pendingTrapId = null;
                if (trapDef) {
                  if (!mutedRef.current) horrorAudio.playTabooWarning();
                  setActiveTrap(trapDef);
                }
              } else if (s.pendingHotspotId) {
                const hs = room.hotspots.find((h) => h.id === s.pendingHotspotId);
                s.pendingHotspotId = null;
                if (hs) triggerHotspotRef.current(hs);
              }
            } else {
              const step = Math.sign(dx) * Math.min(Math.abs(dx), speed * dt);
              s.playerX += step;
              s.playerFacing = dx >= 0 ? 'right' : 'left';
              s.playerWalking = true;
            }
          } else {
            s.playerWalking = false;
          }

          // Compute nearest hotspot
          const visibleActors = s.actors.filter((a) => a.visible);
          let closestId: string | null = null;
          let closestDist = 66;
          for (const hs of room.hotspots) {
            const r = getMuseumHotspotRect(hs, visibleActors);
            const dist = Math.abs(r.x + r.w / 2 - s.playerX);
            if (dist < closestDist) {
              closestDist = dist;
              closestId = hs.id;
            }
          }
          if (closestId !== s.nearbyHotspotId) {
            s.nearbyHotspotId = closestId;
            setNearbyHotspotId(closestId);
          }
        } else {
          // Cutscene choreographed walk
          if (s.walkTargetX !== null) {
            const dx = s.walkTargetX - s.playerX;
            if (Math.abs(dx) <= 2) {
              s.playerX = s.walkTargetX;
              s.walkTargetX = null;
              s.playerWalking = false;
            } else {
              s.playerX += Math.sign(dx) * Math.min(Math.abs(dx), 130 * dt);
              s.playerFacing = dx >= 0 ? 'right' : 'left';
              s.playerWalking = true;
            }
          } else {
            s.playerWalking = false;
          }
        }
      } else {
        s.playerWalking = false;
      }

      // Render 640×360 pixel stage
      const canvas = canvasRef.current;
      if (canvas && canvas.width > 0 && canvas.height > 0) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          try {
            const actRoom = resolveMuseumTargetRoom(
              sessionCluesRef.current,
              completedMinigamesRef.current
            );
            const recDir = getRoomDirection(s.roomId, actRoom);
            const doors: MuseumDoorIndicator[] = room.exits.map((ex) => ({
              side: ex.side,
              label: ex.label,
              locked: Boolean(ex.requiresVaultUnlock && !vaultUnlockedRef.current),
              highlight: recDir === ex.side && !(ex.requiresVaultUnlock && !vaultUnlockedRef.current),
            }));

            const visibleActors = s.actors.filter((a) => a.visible);
            const renderHotspots =
              stageModeRef.current === 'explore'
                ? room.hotspots.map((h) => {
                    const r = getMuseumHotspotRect(h, visibleActors);
                    return {
                      id: h.id,
                      kind: h.kind,
                      x: r.x + r.w / 2,
                      y: r.y + r.h / 2,
                      w: r.w,
                      h: r.h,
                      label: h.label,
                      uvEnhanced: h.uvEnhanced,
                      completed: Boolean(
                        (h.clueId && sessionCluesRef.current.includes(h.clueId)) ||
                          (h.testimonyId && sessionTestimoniesRef.current.includes(h.testimonyId))
                      ),
                    };
                  })
                : [];

            const roomTraps =
              stageModeRef.current === 'explore'
                ? MUSEUM_TRAPS.filter(
                    (t) =>
                      t.roomId === s.roomId &&
                      !(t.id === 'amber_mimic_glass' && auditDoneRef.current)
                  ).map((t) => ({
                    id: t.id,
                    x: t.x,
                    y: t.y,
                    w: t.w,
                    h: t.h,
                    label: t.label,
                  }))
                : [];

            renderAmberMuseumRoom(ctx, {
              roomId: s.roomId,
              time: elapsedSec,
              playerX: s.playerX,
              facing: s.playerFacing,
              walking: s.playerWalking,
              character: characterRef.current,
              playerHopY,
              playerSpeaking:
                stageModeRef.current === 'cutscene' &&
                Boolean(activeBeatsRef.current[beatIndexRef.current]?.speakerId === 'player'),
              playerName: playerDisplayNameRef.current,
              flashlightMode: flashlightRef.current,
              aimX: s.aimX,
              aimY: s.aimY,
              storyActors: visibleActors,
              hotspots: renderHotspots,
              traps: roomTraps,
              hoveredHotspotId: s.hoveredHotspotId,
              nearbyHotspotId: s.nearbyHotspotId,
              walkTargetX: stageModeRef.current === 'explore' ? s.walkTargetX : null,
              doors,
              sonarSolved: sonarDoneRef.current,
              auditSolved: auditDoneRef.current,
              vaultUnlocked: vaultUnlockedRef.current,
              stageCue: s.stageCue,
              purifyProgress: s.purifyProgress,
              showHints: showHintsRef.current,
            });
          } finally {
            ctx.restore();
          }
        }
      }

      if (!disposed && !(typeof document !== 'undefined' && document.hidden) && !isOccluded) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const pauseRaf = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const scheduleRaf = () => {
      if (disposed || rafId || isOccluded || (typeof document !== 'undefined' && document.hidden)) {
        return;
      }
      lastMs = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const onVisChange = () => {
      if (document.hidden) {
        pauseRaf();
      } else {
        scheduleRaf();
      }
    };

    const unsubDialogs = subscribeVisibleDialogs(() => {
      const nextOccluded = hasCachedExternalDialog();
      if (nextOccluded === isOccluded) return;
      isOccluded = nextOccluded;
      if (isOccluded) {
        pauseRaf();
      } else {
        scheduleRaf();
      }
    });

    document.addEventListener('visibilitychange', onVisChange);
    scheduleRaf();
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisChange);
      unsubDialogs();
      pauseRaf();
    };
  }, [hasCachedExternalDialog, phase]);

  // ---- Canvas Pointer Interaction (Live Flashlight Aim + Click-to-Walk/Inspect) ----
  const getLogicalCoords = (
    e: React.MouseEvent<HTMLCanvasElement>
  ): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rectBox = canvas.getBoundingClientRect();
    if (rectBox.width <= 0 || rectBox.height <= 0) return null;
    return {
      x: ((e.clientX - rectBox.left) / rectBox.width) * MUSEUM_W,
      y: ((e.clientY - rectBox.top) / rectBox.height) * MUSEUM_H,
    };
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = getLogicalCoords(e);
    if (!pt) return;
    const s = liveRef.current;
    s.aimX = pt.x;
    s.aimY = pt.y;
    if (stageModeRef.current !== 'explore' || modalOpenRef.current) {
      s.hoveredHotspotId = null;
      return;
    }

    const room = MUSEUM_ROOMS[s.roomId];
    const visibleActors = s.actors.filter((a) => a.visible);
    let bestHsId: string | null = null;
    let bestDist = Infinity;
    for (const hs of room.hotspots) {
      const r = getMuseumHotspotRect(hs, visibleActors);
      if (hitTestMuseumRect(pt, r, 3)) {
        const cx = r.x + r.w / 2;
        const cy = r.y + r.h / 2;
        const dist = Math.hypot(pt.x - cx, pt.y - cy) - (hs.kind === 'npc' ? 8 : 0);
        if (dist < bestDist) {
          bestDist = dist;
          bestHsId = hs.id;
        }
      }
    }
    if (bestHsId) {
      s.hoveredHotspotId = bestHsId;
      return;
    }
    const traps = MUSEUM_TRAPS.filter(
      (t) =>
        t.roomId === s.roomId &&
        !(t.id === 'amber_mimic_glass' && auditDoneRef.current)
    );
    for (const tr of traps) {
      if (hitTestMuseumRect(pt, getMuseumTrapRect(tr), 2)) {
        s.hoveredHotspotId = `__trap_${tr.id}__`;
        return;
      }
    }
    s.hoveredHotspotId = null;
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    unlockInstanceAmbient();
    if (modalOpenRef.current || finaleTimerRef.current !== null) return;
    if (stageModeRef.current === 'cutscene') {
      advanceBeat();
      return;
    }

    const pt = getLogicalCoords(e);
    if (!pt) return;
    const s = liveRef.current;
    s.aimX = pt.x;
    s.aimY = pt.y;
    const room = MUSEUM_ROOMS[s.roomId];
    const visibleActors = s.actors.filter((a) => a.visible);

    // 1. Hotspots (pick closest center with -8 preference for NPCs)
    let bestHs: MuseumHotspotDef | null = null;
    let bestRect: { x: number; y: number; w: number; h: number } | null = null;
    let bestDist = Infinity;
    for (const hs of room.hotspots) {
      const r = getMuseumHotspotRect(hs, visibleActors);
      if (hitTestMuseumRect(pt, r, 3)) {
        const cx = r.x + r.w / 2;
        const cy = r.y + r.h / 2;
        const dist = Math.hypot(pt.x - cx, pt.y - cy) - (hs.kind === 'npc' ? 8 : 0);
        if (dist < bestDist) {
          bestDist = dist;
          bestHs = hs;
          bestRect = r;
        }
      }
    }
    if (bestHs && bestRect) {
      const targetX = Math.max(
        62,
        Math.min(MUSEUM_W - 62, Math.round(bestRect.x + bestRect.w / 2))
      );
      if (Math.abs(s.playerX - targetX) <= 78) {
        triggerHotspot(bestHs);
      } else {
        s.walkTargetX = targetX;
        s.pendingHotspotId = bestHs.id;
        s.pendingTrapId = null;
        s.pendingExitRoom = null;
      }
      return;
    }

    // 2. Rule-Violation Trap Hotspots
    const traps = MUSEUM_TRAPS.filter(
      (t) =>
        t.roomId === s.roomId &&
        !(t.id === 'amber_mimic_glass' && auditDoneRef.current)
    );
    for (const tr of traps) {
      if (hitTestMuseumRect(pt, getMuseumTrapRect(tr), 2)) {
        const targetX = Math.max(62, Math.min(MUSEUM_W - 62, Math.round(tr.x)));
        if (Math.abs(s.playerX - targetX) <= 84) {
          if (!mutedRef.current) horrorAudio.playTabooWarning();
          setActiveTrap(tr);
        } else {
          s.walkTargetX = targetX;
          s.pendingTrapId = tr.id;
          s.pendingHotspotId = null;
          s.pendingExitRoom = null;
        }
        return;
      }
    }

    // 3. Left/Right Door Exits
    for (const ex of room.exits) {
      if (hitTestMuseumRect(pt, getMuseumDoorRect(ex.side), 3)) {
        const doorX = ex.side === 'left' ? 72 : MUSEUM_W - 72;
        if (Math.abs(s.playerX - doorX) <= 78) {
          enterRoom(ex.targetRoom, { fromSide: ex.side });
        } else {
          s.walkTargetX = doorX;
          s.pendingExitRoom = ex.targetRoom;
          s.pendingExitFromSide = ex.side;
          s.pendingHotspotId = null;
          s.pendingTrapId = null;
        }
        return;
      }
    }

    // 4. Empty floor walk
    s.walkTargetX = Math.max(56, Math.min(MUSEUM_W - 56, Math.round(pt.x)));
    s.pendingHotspotId = null;
    s.pendingTrapId = null;
    s.pendingExitRoom = null;
  };

  // ---- Shared Notebook / Rule Sheet Modal ----
  const renderNotebookModal = () => {
    if (!showNotebook) return null;
    const displayClues = phase === 'lobby' ? save.discoveredClues : sessionClues;
    const displayTestimonies = phase === 'lobby' ? save.collectedTestimonies : sessionTestimonies;

    return (
      <div
        className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/75"
        role="dialog"
        aria-modal="true"
        aria-label="第 0 号展厅卷宗与夜班守则"
        onMouseDown={(e) => {
          if (e.button === 0 && e.target === e.currentTarget) setShowNotebook(false);
        }}
      >
        <div
          className="px-modal flex max-h-full w-full max-w-2xl flex-col overflow-hidden !bg-[#0b1120] !text-slate-100"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-modal-head flex-nowrap">
            <div className="flex min-w-0 items-center gap-2">
              <BookOpen className="h-4 w-4 shrink-0 text-amber-300" />
              <span className="truncate text-xs font-black sm:text-sm">
                第 0 号展厅卷宗 · {currentActMeta.badge}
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

          <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b-2 border-[var(--px-ink)] bg-[#0f172a] px-3 py-1.5 text-xs">
            <button
              type="button"
              onClick={() => setNotebookTab('rules')}
              className={`px-btn !min-h-0 !py-1 ${notebookTab === 'rules' ? 'px-btn-accent' : ''}`}
            >
              夜班守则（5）
            </button>
            <button
              type="button"
              onClick={() => setNotebookTab('clues')}
              className={`px-btn !min-h-0 !py-1 tabular-nums ${notebookTab === 'clues' ? 'px-btn-accent' : ''}`}
            >
              现场线索（{displayClues.length}/{MUSEUM_CLUES.length}）
            </button>
            <button
              type="button"
              onClick={() => setNotebookTab('testimonies')}
              className={`px-btn !min-h-0 !py-1 tabular-nums ${notebookTab === 'testimonies' ? 'px-btn-accent' : ''}`}
            >
              人员证言（{displayTestimonies.length}/{MUSEUM_TESTIMONIES.length}）
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 text-xs">
            {notebookTab === 'rules' && (
              <>
                <div className="flex items-center justify-between gap-2 border border-violet-400/50 bg-violet-950/50 px-2.5 py-1.5 text-[11px] font-bold text-violet-100">
                  <span>
                    当前手电：{flashlightMode === 'uv' ? '✦ 紫晶验真光（暗批已显影）' : '暖光手电（切紫晶光可见暗批）'}
                  </span>
                  <button
                    type="button"
                    onClick={handleToggleFlashlight}
                    className="px-btn shrink-0 !min-h-0 !px-2 !py-0.5 !text-[10px]"
                  >
                    切换光源
                  </button>
                </div>
                {MUSEUM_RULES.map((rule) => (
                  <div key={rule.id} className="px-card space-y-1 p-2.5">
                    <div className="flex items-center gap-2 font-black text-amber-200">
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                        {rule.number}
                      </span>
                      <span>{rule.title}</span>
                    </div>
                    <p className="leading-relaxed text-slate-200">{rule.text}</p>
                    {rule.uvAnnotation && (
                      <div
                        className={`rounded border px-2 py-1 text-[11px] font-bold ${
                          flashlightMode === 'uv' || displayClues.includes('clue_curator_rules')
                            ? 'border-violet-400/70 bg-violet-950/70 text-violet-200'
                            : 'border-slate-700 bg-slate-900/60 text-slate-400'
                        }`}
                      >
                        {flashlightMode === 'uv' || displayClues.includes('clue_curator_rules')
                          ? rule.uvAnnotation
                          : '【紫晶暗批未显影：开启紫晶验真光或查验站台守则板可解锁】'}
                      </div>
                    )}
                  </div>
                ))}
              </>
            )}

            {notebookTab === 'clues' &&
              MUSEUM_CLUES.map((clue) => {
                const found = displayClues.includes(clue.id);
                return (
                  <div
                    key={clue.id}
                    className={`px-card space-y-1 p-2.5 ${
                      found ? '!border-emerald-400/70' : 'opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-amber-200">
                        #{clue.index} {found ? clue.title : '未勘查线索'}
                      </span>
                      <span className="text-[10px] font-bold text-sky-300">{clue.roomLabel}</span>
                    </div>
                    <p className="text-slate-200">
                      {found ? clue.summary : '前往对应展区用双模手电查验可疑目标以收录。'}
                    </p>
                    {found && (
                      <p className="text-[11px] font-bold text-violet-200">✦ UV 笔记：{clue.uvNote}</p>
                    )}
                  </div>
                );
              })}

            {notebookTab === 'testimonies' &&
              MUSEUM_TESTIMONIES.map((t) => {
                const collected = displayTestimonies.includes(t.id);
                return (
                  <div key={t.id} className="px-card flex items-start gap-2.5 p-2.5">
                    <StorySpeakerPortrait
                      speakerId={t.portraitId}
                      speakerName={t.name}
                      size="xs"
                      tone="sky"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-black text-amber-200">
                          {t.name} · {t.role}
                        </span>
                        <span className="text-[10px] text-sky-300">{t.roomLabel}</span>
                      </div>
                      <p className="text-[11px] text-slate-300">{t.bio}</p>
                      <p className="font-bold text-amber-100">
                        {collected ? t.testimony : '（尚未在对应展区与其交谈录供）'}
                      </p>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      </div>
    );
  };

  // ---- LOBBY VIEW ----
  if (phase === 'lobby') {
    const hasProgress =
      save.discoveredClues.length > 0 || save.completedMinigames.length > 0;
    return (
      <div
        ref={rootRef}
        data-px-theme="dungeon"
        className="safe-modal-pad relative flex h-full w-full items-center justify-center bg-[#040711]/95 text-slate-100"
      >
        <div className="px-modal flex max-h-full w-full max-w-2xl flex-col overflow-hidden border-2 border-sky-400/60 !bg-[#0b1120] !text-slate-100">
          <div className="px-modal-head flex-nowrap">
            <div className="flex min-w-0 items-center gap-2">
              <Flashlight className="h-4 w-4 shrink-0 text-violet-300" />
              <span className="truncate text-xs font-black sm:text-sm">
                {MUSEUM_LOBBY_META.title}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={muted ? '开启声音' : '静音'}
                className="px-btn !min-h-0 !px-2 !py-1"
              >
                {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>
              <button type="button" onClick={handleExitMuseum} aria-label="退出" className="px-close">
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 [@media(max-height:480px)]:space-y-2 [@media(max-height:480px)]:p-2.5">
            <div className="border-2 border-violet-400/50 bg-[#12162b] p-3 [@media(max-height:480px)]:p-2">
              <div className="text-[11px] font-black text-violet-300">
                {MUSEUM_LOBBY_META.subtitle}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed font-bold text-slate-100">
                {MUSEUM_LOBBY_META.premise}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {MUSEUM_LOBBY_META.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded border border-sky-400/50 bg-sky-950/60 px-2 py-0.5 text-[10px] font-black text-sky-200"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            {/* Cast Roster */}
            <div className="grid grid-cols-2 gap-2">
              {MUSEUM_TESTIMONIES.map((member) => (
                <div
                  key={member.id}
                  className="flex items-center gap-2 border border-slate-700/80 bg-[#0f172a] p-2"
                >
                  <StorySpeakerPortrait
                    speakerId={member.portraitId}
                    speakerName={member.name}
                    size="xs"
                    tone="sky"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-black text-amber-200">
                      {member.name}
                    </div>
                    <div className="truncate text-[10px] font-bold text-sky-300">
                      {member.role}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Status Badges */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-700/70 pt-2 text-[11px] font-bold text-slate-300">
              <span>
                线索进度 {save.discoveredClues.length}/{MUSEUM_CLUES.length} · 死局图鉴{' '}
                {save.discoveredDeaths.length}/2
              </span>
              <span className={save.cleared ? 'text-emerald-300' : 'text-amber-300'}>
                {save.cleared
                  ? `✓ 已通关 ${save.clearCount} 次`
                  : `首通奖励 +${AMBER_MUSEUM_FIRST_CLEAR_REWARD} 蜜罐币`}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-[var(--px-ink)] bg-[#0f172a] px-4 py-2.5 [@media(max-height:480px)]:py-1.5">
            <button type="button" onClick={handleExitMuseum} className="px-btn">
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>返回小镇</span>
            </button>
            <div className="flex flex-wrap items-center gap-2">
              {hasProgress && (
                <button
                  type="button"
                  onClick={() => startInvestigation(true)}
                  className="px-btn"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>从头调查</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => startInvestigation(false)}
                className="px-btn px-btn-accent"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{hasProgress ? '继续夜班调查' : '开启第 0 号展厅'}</span>
              </button>
            </div>
          </div>
        </div>
        {renderNotebookModal()}
      </div>
    );
  }

  // ---- TRUE ENDING VIEW ----
  if (phase === 'ending') {
    return (
      <div
        ref={rootRef}
        data-px-theme="dungeon"
        className="safe-modal-pad relative flex h-full w-full items-center justify-center bg-[#060814]/95 text-slate-100"
      >
        <div className="px-modal flex max-h-full w-full max-w-xl flex-col overflow-hidden border-2 border-amber-400/75 !bg-[#101426] !text-slate-100">
          <div className="px-modal-head flex-nowrap">
            <div className="flex min-w-0 items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-amber-300" />
              <span className="truncate text-xs font-black sm:text-sm">
                TRUE END · {MUSEUM_ENDING_META.title}
              </span>
            </div>
            <button type="button" onClick={handleExitMuseum} aria-label="退出" className="px-close">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 [@media(max-height:480px)]:space-y-2 [@media(max-height:480px)]:p-3">
            <div className="text-xs font-black text-amber-300">
              {MUSEUM_ENDING_META.subtitle}
            </div>
            <p className="text-xs leading-relaxed font-bold text-slate-100 sm:text-sm">
              {MUSEUM_ENDING_META.epilogue}
            </p>
            <div className="border-l-4 border-amber-400 bg-amber-950/40 px-3 py-2 text-xs font-bold text-amber-100">
              {MUSEUM_ENDING_META.curatorNote}
            </div>
            {earnedFirstClearCoins > 0 ? (
              <div className="border-2 border-emerald-400/80 bg-emerald-950/70 px-3 py-2 text-center text-sm font-black text-emerald-200">
                ✦ 首次通关奖励已入账：+{earnedFirstClearCoins} 蜜罐币！
              </div>
            ) : (
              <div className="border border-slate-700 bg-slate-900/70 px-3 py-2 text-center text-xs font-bold text-slate-300">
                累计通关 {save.clearCount} 次 · 死局图鉴收集 {discoveredDeaths.length}/2
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center justify-between gap-2 border-t-2 border-[var(--px-ink)] bg-[#0b1020] px-4 py-2.5">
            <button
              type="button"
              onClick={() => startInvestigation(true)}
              className="px-btn"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>再探一次</span>
            </button>
            <button type="button" onClick={handleExitMuseum} className="px-btn px-btn-accent">
              <span>返回小镇</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---- PLAYING STAGE VIEW ----
  const resolvedSpeakerName = currentBeat
    ? currentBeat.speakerId === 'player'
      ? playerDisplayName
      : currentBeat.speakerName
    : '';
  const isNarratorBeat = currentBeat?.speakerId === 'narrator';
  const typedText = fullBeatText.slice(0, typedChars);
  const leftExit = currentRoom.exits.find((e) => e.side === 'left') ?? null;
  const rightExit = currentRoom.exits.find((e) => e.side === 'right') ?? null;
  const recDir = getRoomDirection(roomId, currentActMeta.targetRoom);
  const nearbyHotspot = nearbyHotspotId
    ? (currentRoom.hotspots.find((h) => h.id === nearbyHotspotId) ?? null)
    : null;

  return (
    <div
      ref={rootRef}
      data-px-theme="dungeon"
      className="game-no-select relative flex h-full w-full flex-col overflow-hidden bg-[#050814] text-slate-100"
    >
      {/* DESKTOP / TABLET TOP HUD HEADER */}
      <header className="px-stage-header z-30 flex shrink-0 flex-nowrap items-center justify-between gap-1.5 border-b-2 border-[var(--px-ink)] bg-[#0c1222] px-2.5 py-1.5 text-[11px] [@media(max-height:480px)]:py-1 max-md:hidden [@media(max-height:540px)]:hidden">
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (finaleTimerRef.current !== null || liveRef.current.purifyAnimating) return;
              setExitConfirmOpen(true);
            }}
            className="px-btn shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>返回</span>
          </button>
          <span className="px-plate truncate">{currentActMeta.badge}</span>
          <span className="px-plate shrink-0 tabular-nums">
            线索 {sessionClues.length}/{MUSEUM_CLUES.length}
          </span>
        </div>

        {/* 5-Room Quick Strip */}
        <div className="hidden items-center gap-1 xl:flex">
          {MUSEUM_ROOM_ORDER.map((rid) => {
            const r = MUSEUM_ROOMS[rid];
            const locked = Boolean(r.lockedUntilAudit && !vaultUnlocked);
            const active = rid === roomId;
            return (
              <button
                key={rid}
                type="button"
                disabled={stageMode === 'cutscene'}
                onClick={() => enterRoom(rid)}
                className={`px-btn !min-h-[24px] !px-2 !py-0.5 !text-[10px] ${
                  active ? 'px-btn-accent' : locked ? 'opacity-50' : ''
                }`}
              >
                {locked ? (
                  <Lock className="h-2.5 w-2.5" />
                ) : (
                  <CheckCircle2
                    className={`h-2.5 w-2.5 ${active ? 'text-amber-200' : 'text-sky-300'}`}
                  />
                )}
                <span>{r.name}</span>
              </button>
            );
          })}
        </div>

        {/* Right Controls: Live Flashlight Toggle + Rules + Notebook + Mute */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleFlashlight}
            title="切换暖光手电与紫晶验真光 (F)"
            className={`px-btn shrink-0 ${
              flashlightMode === 'uv'
                ? '!border-violet-400 !bg-violet-900 !text-violet-100'
                : 'px-btn-accent'
            }`}
          >
            <Flashlight className="h-3.5 w-3.5" />
            <span>{flashlightMode === 'uv' ? '紫晶验真光 ✦' : '暖光手电'}</span>
            <span className="hidden font-mono text-[10px] opacity-75 sm:inline">[F]</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setNotebookTab('rules');
              setShowNotebook(true);
            }}
            className="px-btn shrink-0"
          >
            <ScrollText className="h-3.5 w-3.5" />
            <span>守则/卷宗</span>
          </button>

          <StoryBacklogTriggerButton
            count={backlog.count}
            onClick={() => setShowBacklog(true)}
            variant="mystery"
          />

          <button
            type="button"
            onClick={() => setShowHints((v) => !v)}
            className={`px-btn shrink-0 ${showHints ? 'px-btn-accent' : ''}`}
          >
            <span>线索框</span>
          </button>

          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? '开启声音' : '静音'}
            className="px-btn shrink-0 !px-2"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5 text-rose-300" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </header>

      {/* OBJECTIVE CUE BAR (Desktop) */}
      <div className="shrink-0 border-b border-sky-500/30 bg-[#090e1c] px-3 py-1 text-center text-[11px] font-bold text-amber-100 [@media(max-height:480px)]:py-0.5 max-md:hidden [@media(max-height:540px)]:hidden">
        {stageMode === 'cutscene'
          ? `${currentActMeta.badge} · 剧情演出中（点击画面或按 Space 继续）`
          : `当前目标：${currentActMeta.cue}`}
      </div>

      {/* MAIN 16:9 PIXEL CANVAS STAGE + PORTRAIT VN DECK */}
      <main className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#040711] px-2 py-1.5 max-md:p-0 [@media(max-height:540px)_and_(orientation:landscape)]:p-0 max-md:portrait:flex-col max-md:portrait:justify-start max-md:portrait:gap-2 max-md:portrait:px-2 max-md:portrait:pt-[calc(max(0.5rem,var(--safe-top))+2.5rem)] max-md:portrait:pb-[calc(max(0.5rem,var(--safe-bottom))+0.5rem)]">
        <div className="relative flex h-full w-full items-center justify-center [container-type:size] max-md:portrait:[container-type:normal] max-md:portrait:h-auto max-md:portrait:shrink-0">
          <div className="relative aspect-video h-[min(100cqh,calc(100cqw*9/16))] max-h-full w-[min(100cqw,calc(100cqh*16/9))] max-w-full overflow-hidden border-2 border-sky-400/45 bg-[#050914] shadow-[0_0_40px_rgba(0,0,0,0.85)] max-md:border-0 [@media(max-height:540px)_and_(orientation:landscape)]:border-0 max-md:portrait:h-auto max-md:portrait:w-full max-md:portrait:border-2">
            <canvas
              ref={canvasRef}
              width={MUSEUM_W * 2}
              height={MUSEUM_H * 2}
              onMouseMove={handleCanvasMouseMove}
              onMouseLeave={() => {
                liveRef.current.hoveredHotspotId = null;
              }}
              onClick={handleCanvasClick}
              onContextMenu={(e) => e.preventDefault()}
              className="pixel-art block h-full w-full cursor-crosshair"
            />

            {/* Toast Pill */}
            {toast && (
              <div
                className={`pointer-events-none absolute top-2 left-1/2 z-30 max-w-[90%] -translate-x-1/2 border-2 px-3 py-1 text-center text-[11px] font-black shadow-[3px_3px_0_0_rgba(6,5,12,0.85)] max-md:top-9 [@media(max-height:540px)_and_(orientation:landscape)]:top-9 max-md:portrait:top-2 ${
                  toast.tone === 'unlock'
                    ? 'border-emerald-400 bg-emerald-950/95 text-emerald-100'
                    : toast.tone === 'danger'
                      ? 'border-rose-400 bg-rose-950/95 text-rose-100'
                      : toast.tone === 'clue'
                        ? 'border-violet-400 bg-violet-950/95 text-violet-100'
                        : 'border-sky-400/75 bg-[#091122]/95 text-sky-100'
                }`}
              >
                {toast.text}
              </div>
            )}

            {/* DESKTOP & LANDSCAPE SUBTITLE BOX (Hidden on portrait where docked deck takes over!) */}
            {stageMode === 'cutscene' && currentBeat && (
              <div
                onClick={advanceBeat}
                className="no-scrollbar absolute right-3 bottom-2.5 left-3 z-20 max-h-[48%] cursor-pointer overflow-y-auto border-2 border-amber-400/80 bg-[#0b1020]/95 px-3 py-2 shadow-[4px_4px_0_0_rgba(6,5,12,0.88)] max-md:portrait:hidden"
              >
                <div className="flex items-start gap-2.5">
                  <StorySpeakerPortrait
                    speakerId={resolvePortraitForSpeaker(currentBeat.speakerId, character)}
                    speakerName={resolvedSpeakerName}
                    dialogueText={fullBeatText}
                    typedLength={typedChars}
                    isNarrator={isNarratorBeat}
                    size="sm"
                    tone={isNarratorBeat ? 'sky' : 'amber'}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs font-black text-amber-300">
                      <span className="truncate">{resolvedSpeakerName}</span>
                      <span className="shrink-0 text-[10px] text-slate-400 tabular-nums">
                        {beatIndex + 1}/{activeBeats.length} · {isTypewriterDone ? '点击继续 ▼' : '…'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed font-bold text-amber-50 sm:text-sm">
                      {typedText}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* DOCKED PORTRAIT VN DIALOGUE & EXPLORE DECK (375×460 Portrait) */}
        <div className="hidden min-h-0 w-full flex-1 flex-col max-md:portrait:flex">
          {stageMode === 'cutscene' && currentBeat ? (
            <div
              onClick={advanceBeat}
              className="flex min-h-0 flex-1 cursor-pointer flex-col justify-between border-2 border-sky-400/75 bg-[#0b1122]/96 p-3 text-amber-50"
            >
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-sky-400/25 pb-2">
                <div className="flex min-w-0 items-center gap-2">
                  <StorySpeakerPortrait
                    speakerId={resolvePortraitForSpeaker(currentBeat.speakerId, character)}
                    speakerName={resolvedSpeakerName}
                    dialogueText={fullBeatText}
                    typedLength={typedChars}
                    isNarrator={isNarratorBeat}
                    size="xs"
                    tone={isNarratorBeat ? 'sky' : 'amber'}
                  />
                  <span className="truncate text-xs font-black text-amber-200">
                    {resolvedSpeakerName}
                  </span>
                </div>
                <span className="font-mono text-[10px] text-sky-300 tabular-nums">
                  {beatIndex + 1}/{activeBeats.length}
                </span>
              </div>
              <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto py-2">
                <p className="text-[13px] leading-relaxed font-bold text-amber-50">{typedText}</p>
              </div>
              <div className="flex shrink-0 items-center justify-between border-t border-sky-400/25 pt-2">
                <span className="text-[10px] text-sky-200/75">轻触推进剧情</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    advanceBeat();
                  }}
                  className="px-btn px-btn-accent !py-1"
                >
                  {isTypewriterDone ? '继续 ▼' : '显示全文'}
                </button>
              </div>
            </div>
          ) : (
            <div className="no-scrollbar flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto border-2 border-sky-400/50 bg-[#0b1122]/95 p-2.5 pb-14 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-black text-sky-200">
                  {currentActMeta.badge} · {currentRoom.name}
                </span>
                <button
                  type="button"
                  onClick={handleToggleFlashlight}
                  className={`px-btn !min-h-0 !px-2 !py-1 !text-[10px] ${
                    flashlightMode === 'uv'
                      ? '!border-violet-400 !bg-violet-900 !text-violet-100'
                      : 'px-btn-accent'
                  }`}
                >
                  <Flashlight className="h-3 w-3" />
                  <span>{flashlightMode === 'uv' ? '紫晶 UV ✦' : '暖光手电'}</span>
                </button>
              </div>
              <p className="text-[11px] leading-relaxed font-bold text-amber-100/95">
                {currentActMeta.cue}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {nearbyHotspot && (
                  <button
                    type="button"
                    onClick={() => triggerHotspot(nearbyHotspot)}
                    className="px-btn px-btn-accent !py-1 !text-[11px]"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>{nearbyHotspot.label}</span>
                  </button>
                )}
                {leftExit && (
                  <button
                    type="button"
                    onClick={() => enterRoom(leftExit.targetRoom, { fromSide: 'left' })}
                    className="px-btn !py-1 !text-[11px]"
                  >
                    ← {leftExit.label}
                  </button>
                )}
                {rightExit && (
                  <button
                    type="button"
                    onClick={() => enterRoom(rightExit.targetRoom, { fromSide: 'right' })}
                    className="px-btn !py-1 !text-[11px]"
                  >
                    {rightExit.label} →
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* DESKTOP BOTTOM ACTION BAR */}
      <footer className="px-stage-header z-20 flex shrink-0 items-center justify-between gap-2 border-t-2 border-[var(--px-ink)] bg-[#0c1222] px-3 py-1.5 text-xs [@media(max-height:480px)]:py-1 max-md:hidden [@media(max-height:540px)]:hidden">
        {stageMode === 'cutscene' ? (
          <>
            <span className="text-[11px] font-bold text-slate-300">
              {resolvedSpeakerName} · 第 {beatIndex + 1}/{Math.max(1, activeBeats.length)} 句
            </span>
            <button type="button" onClick={advanceBeat} className="px-btn px-btn-accent">
              <span>{isTypewriterDone ? '继续 [Space]' : '显示全文'}</span>
            </button>
          </>
        ) : (
          <>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="向左走"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  try {
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                  } catch {
                    // ignore capture error
                  }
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
                className="px-btn px-btn-icon touch-none select-none"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="向右走"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  try {
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                  } catch {
                    // ignore capture error
                  }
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
                className="px-btn px-btn-icon touch-none select-none"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              {leftExit && (
                <button
                  type="button"
                  onClick={() => enterRoom(leftExit.targetRoom, { fromSide: 'left' })}
                  className={`px-btn ${recDir === 'left' ? 'px-btn-accent' : ''}`}
                >
                  <DoorOpen className="h-3.5 w-3.5" />
                  <span>← {leftExit.label}</span>
                </button>
              )}
              {rightExit && (
                <button
                  type="button"
                  onClick={() => enterRoom(rightExit.targetRoom, { fromSide: 'right' })}
                  className={`px-btn ${recDir === 'right' ? 'px-btn-accent' : ''}`}
                >
                  <span>{rightExit.label} →</span>
                  <DoorOpen className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {nearbyHotspot && (
                <button
                  type="button"
                  onClick={() => triggerHotspot(nearbyHotspot)}
                  className="px-btn px-btn-accent"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{nearbyHotspot.label} [E]</span>
                </button>
              )}
            </div>
          </>
        )}
      </footer>

      {/* MOBILE / COMPACT LANDSCAPE FLOATING HUD (568×320 & 375×460) */}
      {!(
        activeDeathId !== null ||
        activeTrap !== null ||
        exitConfirmOpen ||
        showBacklog ||
        showNotebook ||
        activeMinigame !== null
      ) && (
        <div className="hidden max-md:block [@media(max-height:540px)]:block">
          <div className="fixed top-[max(0.375rem,var(--safe-top))] left-[max(0.375rem,var(--safe-left))] z-30 flex max-w-[calc(100%-150px)] items-center gap-1">
            <button
              type="button"
              onClick={() => {
                if (finaleTimerRef.current !== null || liveRef.current.purifyAnimating) return;
                setExitConfirmOpen(true);
              }}
              className="px-float-pill inline-flex shrink-0 items-center gap-0.5 px-2 py-1 text-[11px] font-black"
            >
              <ArrowLeft className="h-3 w-3" />
              <span>返回</span>
            </button>
            <div className="px-plate truncate !py-1 !text-[10px]">{currentRoom.name}</div>
          </div>

          <div
            className={`fixed top-[max(0.375rem,var(--safe-top))] right-[max(0.375rem,var(--safe-right))] flex items-center gap-1 ${
              mobileMenuOpen ? 'z-[55]' : 'z-30'
            }`}
          >
            {!mobileMenuOpen && (
              <button
                type="button"
                onClick={handleToggleFlashlight}
                className={`px-float-pill inline-flex items-center gap-1 px-2 py-1 text-[10px] font-black ${
                  flashlightMode === 'uv' ? '!border-violet-400 !bg-violet-900 !text-violet-100' : ''
                }`}
              >
                <Flashlight className="h-3 w-3" />
                <span>{flashlightMode === 'uv' ? 'UV✦' : '暖光'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="px-float-pill inline-flex items-center gap-1 px-2 py-1 text-[10px] font-black"
            >
              <span>{mobileMenuOpen ? '收起' : '菜单'}</span>
            </button>
          </div>

          {mobileMenuOpen && (
            <>
              <div
                className="fixed inset-0 z-40 bg-black/75"
                onClick={() => setMobileMenuOpen(false)}
              />
              <div
                role="dialog"
                aria-modal="true"
                aria-label="快捷菜单"
                className="px-float-drawer fixed top-[calc(max(0.375rem,var(--safe-top))+2.25rem)] right-[max(0.5rem,var(--safe-right))] z-50 max-h-[calc(100%-52px)] w-[min(300px,calc(100%-16px))] space-y-2 overflow-y-auto p-2.5 text-xs"
              >
                <div className="grid grid-cols-2 gap-1">
                  {MUSEUM_ROOM_ORDER.map((rid) => {
                    const r = MUSEUM_ROOMS[rid];
                    const locked = Boolean(r.lockedUntilAudit && !vaultUnlocked);
                    return (
                      <button
                        key={rid}
                        type="button"
                        disabled={stageMode === 'cutscene'}
                        onClick={() => enterRoom(rid)}
                        className={`px-btn !justify-start !text-[11px] ${
                          rid === roomId ? 'px-btn-accent' : locked ? 'opacity-50' : ''
                        }`}
                      >
                        <span className="truncate">{r.name}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-1.5 border-t border-slate-700 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setNotebookTab('rules');
                      setShowNotebook(true);
                    }}
                    className="px-btn !text-[11px]"
                  >
                    守则与卷宗
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setShowBacklog(true);
                    }}
                    className="px-btn !text-[11px]"
                  >
                    剧情回放 ({backlog.count})
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowHints((v) => !v)}
                    className={`px-btn !text-[11px] ${showHints ? 'px-btn-accent' : ''}`}
                  >
                    线索框：{showHints ? '开' : '关'}
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleMute}
                    className="px-btn !text-[11px]"
                  >
                    {muted ? '开启声音' : '静音'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleExitMuseum();
                    }}
                    className="px-btn !text-[11px] !text-rose-200"
                  >
                    退出副本
                  </button>
                </div>
              </div>
            </>
          )}

          {/* Floating Touch D-Pad + Room-Switch Arrows + Contextual CTA */}
          {stageMode === 'explore' && !mobileMenuOpen && (
            <>
              <div className="fixed bottom-[max(0.5rem,var(--safe-bottom))] left-[max(0.5rem,var(--safe-left))] z-30 flex items-center gap-1">
                <button
                  type="button"
                  aria-label="向左走"
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    try {
                      e.currentTarget.setPointerCapture?.(e.pointerId);
                    } catch {
                      // ignore capture error
                    }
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
                  className="px-btn px-btn-icon !h-9 !w-9 touch-none select-none"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="向右走"
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    try {
                      e.currentTarget.setPointerCapture?.(e.pointerId);
                    } catch {
                      // ignore capture error
                    }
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
                  className="px-btn px-btn-icon !h-9 !w-9 touch-none select-none"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                {leftExit && (
                  <button
                    type="button"
                    aria-label="向左切换房间"
                    title="向左切换房间"
                    onClick={() => enterRoom(leftExit.targetRoom, { fromSide: 'left' })}
                    className="px-btn !h-8 !px-2 !text-[10px]"
                  >
                    ←
                  </button>
                )}
                {rightExit && (
                  <button
                    type="button"
                    aria-label="向右切换房间"
                    title="向右切换房间"
                    onClick={() => enterRoom(rightExit.targetRoom, { fromSide: 'right' })}
                    className="px-btn !h-8 !px-2 !text-[10px]"
                  >
                    →
                  </button>
                )}
              </div>

              {nearbyHotspot && (
                <div className="fixed right-[max(0.5rem,var(--safe-right))] bottom-[max(0.5rem,var(--safe-bottom))] z-30 max-w-[calc(100%-168px)]">
                  <button
                    type="button"
                    onClick={() => triggerHotspot(nearbyHotspot)}
                    className="px-btn px-btn-accent !h-9 max-w-full min-w-0 !px-2.5 !text-[11px]"
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    <span className="max-w-[100px] min-[375px]:max-w-[132px] truncate">
                      {nearbyHotspot.label}
                    </span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* RULE-VIOLATION TRAP PROMPT MODAL */}
      {activeTrap && (
        <div
          className="safe-modal-pad fixed inset-0 z-[60] flex items-center justify-center bg-black/80"
          role="dialog"
          aria-modal="true"
          aria-label={activeTrap.promptTitle}
          onMouseDown={(e) => {
            if (e.button === 0 && e.target === e.currentTarget) setActiveTrap(null);
          }}
        >
          <div
            className="px-modal flex max-h-full w-full max-w-md flex-col overflow-hidden border-2 border-rose-500/80 !bg-[#140710] !text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head flex-nowrap !bg-rose-950/80">
              <div className="flex min-w-0 items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-300" />
                <span className="truncate text-xs font-black text-rose-100">
                  {activeTrap.promptTitle}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveTrap(null)}
                aria-label="关闭"
                className="px-close shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5 text-xs">
              <p className="leading-relaxed font-bold text-rose-100/95">
                {activeTrap.promptDesc}
              </p>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => handleTriggerTrapDeath(activeTrap.id)}
                  className="px-btn !justify-start !whitespace-normal !leading-snug !py-1.5 text-left !border-rose-400 !bg-rose-950/80 !text-rose-100"
                >
                  <span>1. {activeTrap.dangerOptionLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const msg = activeTrap.safeFeedback;
                    setActiveTrap(null);
                    if (!mutedRef.current) soundEngine.playClick();
                    pushToast(msg, 'info', 3400);
                  }}
                  className="px-btn px-btn-accent !justify-start !whitespace-normal !leading-snug !py-1.5 text-left"
                >
                  <span>2. {activeTrap.safeOptionLabel}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EXIT CONFIRMATION MODAL */}
      {exitConfirmOpen && (
        <div
          className="safe-modal-pad fixed inset-0 z-[60] flex items-center justify-center bg-black/75"
          role="dialog"
          aria-modal="true"
          aria-label="退出第 0 号展厅"
          onMouseDown={(e) => {
            if (e.button === 0 && e.target === e.currentTarget) setExitConfirmOpen(false);
          }}
        >
          <div
            className="px-modal flex max-h-full w-full max-w-sm flex-col overflow-hidden !bg-[#0b1120] !text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head flex-nowrap">
              <span className="text-xs font-black">暂离第 0 号展厅？</span>
              <button
                type="button"
                onClick={() => setExitConfirmOpen(false)}
                aria-label="关闭"
                className="px-close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-3.5 text-xs leading-relaxed font-bold text-slate-200">
              已收录的线索、证言与机关进度都会自动保存，随时可以从入口大厅继续夜班调查。
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 border-t-2 border-[var(--px-ink)] bg-[#0f172a] px-3 py-2">
              <button
                type="button"
                onClick={() => setExitConfirmOpen(false)}
                className="px-btn"
              >
                继续调查
              </button>
              <button
                type="button"
                onClick={handleConfirmReturnToLobby}
                className="px-btn"
              >
                返回大厅
              </button>
              <button type="button" onClick={handleExitMuseum} className="px-btn px-btn-accent">
                返回小镇
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EMBEDDED MINIGAMES */}
      {activeMinigame === 'amber_sonar_tune' && (
        <AmberSonarTuneModal
          muted={muted}
          onSolved={handleSonarSolved}
          onClose={() => setActiveMinigame(null)}
        />
      )}
      {activeMinigame === 'amber_forgery_audit' && (
        <AmberForgeryAuditModal
          muted={muted}
          onSolved={handleAuditSolved}
          onClose={() => setActiveMinigame(null)}
        />
      )}

      {/* RULE-VIOLATION HORROR DEATH OVERLAY */}
      {activeDeathId && (
        <AmberDeathOverlay
          deathId={activeDeathId}
          discoveredCount={discoveredDeaths.length}
          muted={muted}
          onRetry={handleRetryFromDeath}
        />
      )}

      {renderNotebookModal()}
      <StoryBacklogModal
        open={showBacklog}
        onClose={() => setShowBacklog(false)}
        entries={backlog.entries}
        title="第 0 号展厅 · 对话回放"
        theme="mystery"
      />
    </div>
  );
};
