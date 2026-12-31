import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Menu,
  Moon,
  RotateCcw,
  RotateCw,
  ScrollText,
  Sparkles,
  Sun,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { CharacterConfig } from '../lib/character';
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
import { disposePixelcoreLightingResources } from '../lib/pixelcoreLighting2D';
import { disposeMysteryCastSpriteCache } from '../lib/mysteryCastSprites';
import {
  StorySpeakerPortrait,
  resolvePlayerPortraitSpeakerId,
} from './PixelPortrait';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';
import { PixelUiIcon } from './PixelUiIcons';
import {
  StoryBacklogModal,
  StoryBacklogTriggerButton,
  useStoryBacklog,
} from './StoryBacklogModal';
import {
  GEAR_SYNC_LEADIN_BEATS,
  GEAR_SYNC_SUCCESS_BEATS,
  OBSERVATORY_ACTS,
  OBSERVATORY_CLUES,
  OBSERVATORY_DEATH_DEFS,
  OBSERVATORY_DEATH_IDS,
  OBSERVATORY_ENDING_META,
  OBSERVATORY_FINALE_BEATS,
  OBSERVATORY_FIRST_CLEAR_REWARD,
  OBSERVATORY_INTRO_BEATS,
  OBSERVATORY_LOBBY_META,
  OBSERVATORY_ROOMS,
  OBSERVATORY_ROOM_ORDER,
  OBSERVATORY_TERRACE_LOCKED_BEATS,
  OBSERVATORY_TESTIMONIES,
  PRISM_LEADIN_BEATS,
  PRISM_SUCCESS_BEATS,
  computeObservatoryAct,
  loadCloudObservatorySave,
  recordCloudObservatoryClear,
  recordCloudObservatoryClue,
  recordCloudObservatoryDeath,
  recordCloudObservatoryMinigame,
  recordCloudObservatoryTestimony,
  saveCloudObservatorySave,
  type CloudObservatorySave,
  type ObservatoryDeathId,
  type ObservatoryHotspotDef,
  type ObservatoryMinigameId,
  type ObservatoryRoomDef,
  type ObservatoryRoomId,
  type ObservatorySfxCue,
  type ObservatorySkyMode,
  type ObservatoryStageCue,
  type ObservatoryStoryBeat,
} from '../lib/cloudObservatoryScript';
import {
  CLOCK_ABYSS_PIT_RECT,
  DOME_ECLIPSE_EYEPIECE_RECT,
  OBS_FLOOR_Y,
  OBS_H,
  OBS_W,
  disposeCloudObservatoryRendererCaches,
  getObservatoryDoorRect,
  getObservatoryHotspotRect,
  hitTestObservatoryRect,
  renderCloudObservatoryRoom,
  type ObservatoryDoorIndicator,
  type ObservatoryHitRect,
  type ObservatoryRenderActor,
  type ObservatoryRenderState,
} from '../lib/cloudObservatoryRenderer';

const OBSERVATORY_SPEAKER_PORTRAIT_MAP: Readonly<Record<string, string>> = {
  lingxun: 'lingxun',
  beaver_laomu: 'laomu',
  bunny_cloud: 'yunduo_obs',
  allen_owl: 'allen_obs',
  chief_baiyu: 'baiyu_obs',
};

function resolveObservatoryBeatPortraitId(
  beat: ObservatoryStoryBeat,
  playerSpecies: CharacterConfig['species']
): string {
  if (beat.speakerId === 'player') {
    return resolvePlayerPortraitSpeakerId(playerSpecies);
  }
  return beat.portraitId ?? OBSERVATORY_SPEAKER_PORTRAIT_MAP[beat.speakerId] ?? beat.speakerId;
}

function pickBestObservatoryHotspot(
  pt: { x: number; y: number },
  room: ObservatoryRoomDef,
  actors: ObservatoryRenderActor[],
  pad: number
): { hotspot: ObservatoryHotspotDef; rect: ObservatoryHitRect } | null {
  let best: { hotspot: ObservatoryHotspotDef; rect: ObservatoryHitRect; score: number } | null =
    null;
  for (const h of room.hotspots) {
    const hr = getObservatoryHotspotRect(
      h.id,
      h.kind,
      { x: h.x - h.w / 2, y: h.y - h.h / 2, w: h.w, h: h.h },
      actors
    );
    if (!hitTestObservatoryRect(pt, hr, pad)) continue;
    const area = hr.w * hr.h;
    const cx = hr.x + hr.w / 2;
    const cy = hr.y + hr.h / 2;
    const dist = Math.hypot(pt.x - cx, pt.y - cy);
    const score = dist + area * 0.002 + (h.kind === 'suspect' ? -8 : 0);
    if (!best || score < best.score) {
      best = { hotspot: h, rect: hr, score };
    }
  }
  return best ? { hotspot: best.hotspot, rect: best.rect } : null;
}

function resolveDoorDirection(
  current: ObservatoryRoomId,
  target: ObservatoryRoomId
): 'left' | 'right' | null {
  const curIdx = OBSERVATORY_ROOM_ORDER.indexOf(current);
  const tgtIdx = OBSERVATORY_ROOM_ORDER.indexOf(target);
  if (curIdx < 0 || tgtIdx < 0 || curIdx === tgtIdx) return null;
  return tgtIdx > curIdx ? 'right' : 'left';
}

export interface CloudObservatoryGameProps {
  character: CharacterConfig;
  onExit: () => void;
  onCleared?: () => void;
}

type GamePhase = 'lobby' | 'playing' | 'ending';
type StageMode = 'cutscene' | 'explore';
type CutsceneOrigin =
  | 'intro'
  | 'hotspot'
  | 'gear_leadin'
  | 'gear_success'
  | 'prism_leadin'
  | 'prism_success'
  | 'finale';

type TrapConfirmKind = 'pendulum_abyss' | 'eclipse_gaze' | null;

interface LiveActorState extends ObservatoryRenderActor {
  targetX: number;
  hopTimer: number;
  hopDuration: number;
}

interface LiveObservatoryState {
  roomId: ObservatoryRoomId;
  skyMode: ObservatorySkyMode;
  playerX: number;
  playerFacing: 'left' | 'right';
  playerWalking: boolean;
  playerHopTimer: number;
  playerHopDuration: number;
  walkTargetX: number | null;
  pendingHotspotId: string | null;
  pendingExitRoom: ObservatoryRoomId | null;
  pendingExitFromSide: 'left' | 'right' | null;
  pendingTrap: TrapConfirmKind;
  keyLeft: boolean;
  keyRight: boolean;
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  actors: LiveActorState[];
  stageCue: ObservatoryStageCue;
  hatchOpened: boolean;
  dawnProgress: number;
  dawnAnimating: boolean;
}

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'clue' | 'unlock';
}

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

function buildActorsForRoom(room: ObservatoryRoomDef): LiveActorState[] {
  return room.cast.map((def) => ({
    id: def.id,
    def,
    x: def.x,
    y: def.y,
    targetX: def.x,
    facing: def.facing,
    walking: false,
    hopOffset: 0,
    hopTimer: 0,
    hopDuration: 0.3,
    isSpeaking: false,
    emote: def.emote ?? 'none',
    visible: !def.hiddenInitially,
  }));
}

function createRoomLiveState(
  room: ObservatoryRoomDef,
  skyMode: ObservatorySkyMode,
  spawnX?: number,
  facing: 'left' | 'right' = 'right',
  hatchOpened = false
): LiveObservatoryState {
  return {
    roomId: room.id,
    skyMode,
    playerX: spawnX ?? room.defaultSpawnX,
    playerFacing: facing,
    playerWalking: false,
    playerHopTimer: 0,
    playerHopDuration: 0.3,
    walkTargetX: null,
    pendingHotspotId: null,
    pendingExitRoom: null,
    pendingExitFromSide: null,
    pendingTrap: null,
    keyLeft: false,
    keyRight: false,
    hoveredHotspotId: null,
    nearbyHotspotId: null,
    actors: buildActorsForRoom(room),
    stageCue: 'none',
    hatchOpened,
    dawnProgress: 0,
    dawnAnimating: false,
  };
}

// ============================================================================
// Embedded Bespoke Minigame #1: 铜钟星盘齿轮调频锁 (`clock_gear_sync`)
// ============================================================================

const GEAR_TARGET: readonly [number, number, number] = [3, 0, 3]; // 06:00 resonance (3-0-3 harmonic)
const GEAR_INITIAL: readonly [number, number, number] = [1, 4, 0];

interface GearSyncModalProps {
  muted: boolean;
  onSolve: () => void;
  onClose: () => void;
}

const ClockGearSyncModal: React.FC<GearSyncModalProps> = ({ muted, onSolve, onClose }) => {
  const modalRef = useRef<HTMLDivElement | null>(null);
  const [rings, setRings] = useState<[number, number, number]>([
    GEAR_INITIAL[0],
    GEAR_INITIAL[1],
    GEAR_INITIAL[2],
  ]);
  const ringsRef = useRef<[number, number, number]>([
    GEAR_INITIAL[0],
    GEAR_INITIAL[1],
    GEAR_INITIAL[2],
  ]);
  const [solved, setSolved] = useState(false);
  const solvedRef = useRef(false);
  const solveTimerRef = useRef<number | null>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const onSolveRef = useRef(onSolve);
  onSolveRef.current = onSolve;

  useEffect(() => {
    return () => {
      if (solveTimerRef.current !== null) {
        window.clearTimeout(solveTimerRef.current);
      }
    };
  }, []);

  const rotateRing = useCallback((idx: 0 | 1 | 2, delta: 1 | -1) => {
    if (solvedRef.current) return;
    if (!mutedRef.current) horrorAudio.playMetalClank();
    const prev = ringsRef.current;
    const next: [number, number, number] = [prev[0], prev[1], prev[2]];
    next[idx] = (next[idx] + delta + 6) % 6;
    ringsRef.current = next;
    setRings(next);
    if (
      next[0] === GEAR_TARGET[0] &&
      next[1] === GEAR_TARGET[1] &&
      next[2] === GEAR_TARGET[2]
    ) {
      solvedRef.current = true;
      setSolved(true);
      if (!mutedRef.current) {
        horrorAudio.playLockUnlock();
        soundEngine.playSecretUnlock();
      }
      if (solveTimerRef.current !== null) {
        window.clearTimeout(solveTimerRef.current);
      }
      solveTimerRef.current = window.setTimeout(() => {
        solveTimerRef.current = null;
        onSolveRef.current();
      }, 850);
    }
  }, []);

  useEffect(() => {
    if (!solved) return;
    const onCaptureEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation?.();
      }
    };
    window.addEventListener('keydown', onCaptureEscape, true);
    return () => window.removeEventListener('keydown', onCaptureEscape, true);
  }, [solved]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.repeat || solvedRef.current) return;
      if (e.key === '1') {
        e.preventDefault();
        rotateRing(0, 1);
      } else if (e.key === '2') {
        e.preventDefault();
        rotateRing(1, 1);
      } else if (e.key === '3') {
        e.preventDefault();
        rotateRing(2, 1);
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        const reset: [number, number, number] = [GEAR_INITIAL[0], GEAR_INITIAL[1], GEAR_INITIAL[2]];
        ringsRef.current = reset;
        setRings(reset);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rotateRing]);

  const matchCount =
    (rings[0] === GEAR_TARGET[0] ? 1 : 0) +
    (rings[1] === GEAR_TARGET[1] ? 1 : 0) +
    (rings[2] === GEAR_TARGET[2] ? 1 : 0);
  const resonancePct = Math.round((matchCount / 3) * 100);
  const ringMeta = [
    { label: '外环 · 时轮', targetLabel: '3（VI 破晓位）', radius: 74, color: '#f59e0b' },
    { label: '中环 · 分轮', targetLabel: '0（00 归零位）', radius: 52, color: '#eab308' },
    { label: '内环 · 星轮', targetLabel: '3（IX 星盘位）', radius: 31, color: '#38bdf8' },
  ] as const;

  return (
    <div
      ref={modalRef}
      role="dialog"
      aria-modal="true"
      aria-label="铜钟星盘齿轮调频锁"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/78"
    >
      <div className="px-modal flex max-h-full w-full max-w-lg flex-col overflow-hidden border-2 border-amber-400/75 bg-[#120e0b] text-amber-50 shadow-2xl">
        <div className="px-modal-head flex items-center justify-between gap-2 border-b-2 border-amber-500/40 bg-[#1e150c] px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <Sparkles className="h-4 w-4 shrink-0 text-amber-300" />
            <h3 className="truncate text-xs font-black sm:text-sm">
              铜钟星盘齿轮调频锁（04:04 → 06:00）
            </h3>
          </div>
          <button
            type="button"
            disabled={solved}
            onClick={() => {
              if (!solved) onClose();
            }}
            aria-label="关闭"
            className="px-btn !min-h-[28px] !px-2 !py-1 !text-xs disabled:opacity-45"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4 [@media(max-height:480px)]:p-2">
          <p className="mb-2.5 rounded border border-amber-500/35 bg-amber-950/35 px-2.5 py-1.5 text-[11px] leading-relaxed text-amber-100 [@media(max-height:480px)]:mb-1.5 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:text-[10px]">
            依据云桥星夜齿比密码 <span className="font-black text-sky-300">「外 3 · 中 0 · 内 3」</span>，转动三层黄铜星盘将所有金标对齐至正上方共振指针（快捷键 1/2/3）。
          </p>

          <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-2 [@media(max-height:480px)_and_(min-width:520px)]:grid-cols-2 [@media(max-height:480px)]:gap-2">
            {/* Interactive Concentric Brass Gear Visualizer */}
            <div className="flex flex-col items-center justify-center rounded border-2 border-amber-500/40 bg-[#0b0910] p-2 [@media(max-height:480px)]:p-1.5">
              <svg viewBox="0 0 180 180" className="h-36 w-36 sm:h-44 sm:w-44 [@media(max-height:480px)]:h-28 [@media(max-height:480px)]:w-28">
                {/* Top Resonance Pointer */}
                <polygon
                  points="90,6 83,18 97,18"
                  fill={solved ? '#34d399' : '#fde047'}
                />
                {ringMeta.map((rm, idx) => {
                  const val = rings[idx];
                  const aligned = val === GEAR_TARGET[idx];
                  const deg = ((val - GEAR_TARGET[idx] + 6) % 6) * 60;
                  return (
                    <g key={rm.label} transform={`rotate(${deg} 90 90)`}>
                      <circle
                        cx="90"
                        cy="90"
                        r={rm.radius}
                        fill="none"
                        stroke={aligned ? '#34d399' : rm.color}
                        strokeWidth={idx === 0 ? 12 : idx === 1 ? 11 : 10}
                        strokeDasharray="10 5"
                        opacity={aligned ? 0.95 : 0.78}
                      />
                      <circle
                        cx="90"
                        cy="90"
                        r={rm.radius}
                        fill="none"
                        stroke="#1b120b"
                        strokeWidth="2"
                      />
                      {/* Golden Alignment Notch Marker at top of ring when aligned */}
                      <rect
                        x="86"
                        y={90 - rm.radius - 6}
                        width="8"
                        height="12"
                        rx="1"
                        fill={aligned ? '#a7f3d0' : '#fef08a'}
                        stroke="#1b120b"
                        strokeWidth="1.5"
                      />
                    </g>
                  );
                })}
                <circle cx="90" cy="90" r="16" fill="#2c1b0e" stroke="#f59e0b" strokeWidth="2" />
                <text
                  x="90"
                  y="94"
                  textAnchor="middle"
                  fill={solved ? '#6ee7b7' : '#fef08a'}
                  fontSize="10"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  {solved ? '06:00' : '04:04'}
                </text>
              </svg>
              <div className="mt-1.5 flex w-full items-center gap-2 text-[11px] font-black">
                <span className="shrink-0 text-amber-200">共振度</span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-sm border border-amber-500/50 bg-slate-950">
                  <div
                    className={`h-full transition-all duration-200 ${
                      solved ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                    style={{ width: `${resonancePct}%` }}
                  />
                </div>
                <span className={solved ? 'text-emerald-300' : 'text-amber-300'}>
                  {resonancePct}%
                </span>
              </div>
            </div>

            {/* Tactile Ring Controls */}
            <div className="flex flex-col gap-2 [@media(max-height:480px)]:gap-1">
              {ringMeta.map((rm, idx) => {
                const ringIdx = idx as 0 | 1 | 2;
                const aligned = rings[ringIdx] === GEAR_TARGET[ringIdx];
                return (
                  <div
                    key={rm.label}
                    className={`rounded border-2 p-2 [@media(max-height:480px)]:p-1.5 ${
                      aligned
                        ? 'border-emerald-400/75 bg-emerald-950/35'
                        : 'border-amber-500/40 bg-[#1a130c]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-black [@media(max-height:480px)]:text-[11px]">
                      <span>{rm.label}</span>
                      <span className={aligned ? 'text-emerald-300' : 'text-amber-300'}>
                        当前 {rings[ringIdx]} / 目标 {GEAR_TARGET[ringIdx]}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-1.5 [@media(max-height:480px)]:mt-1">
                      <button
                        type="button"
                        disabled={solved}
                        onClick={() => rotateRing(ringIdx, -1)}
                        className="px-btn flex-1 !min-h-[30px] !py-1 !text-xs [@media(max-height:480px)]:!min-h-[24px] [@media(max-height:480px)]:!py-0.5 [@media(max-height:480px)]:!text-[11px]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>逆转</span>
                      </button>
                      <button
                        type="button"
                        disabled={solved}
                        onClick={() => rotateRing(ringIdx, 1)}
                        className="px-btn px-btn-accent flex-1 !min-h-[30px] !py-1 !text-xs [@media(max-height:480px)]:!min-h-[24px] [@media(max-height:480px)]:!py-0.5 [@media(max-height:480px)]:!text-[11px]"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                        <span>顺转</span>
                      </button>
                    </div>
                  </div>
                );
              })}

              {solved && (
                <div className="rounded border-2 border-emerald-400 bg-emerald-950/80 px-2.5 py-1.5 text-center text-xs font-black text-emerald-200">
                  ✦ 06:00 谐振锁定成功！主发条压力已卸除！
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Embedded Bespoke Minigame #2: 昼夜星轨折射调校 (`star_prism_align`)
// ============================================================================

// Mirror angle index: 0 = '/', 1 = '|', 2 = '\', 3 = '—'
// Target sequence: Emitter(Left->Right) -> M1('\'=2, Down) -> M2('/'=0, Left) -> M3('/'=0, Down) -> M4('\'=2, Right) -> Crystal!
const PRISM_TARGET: readonly [number, number, number, number] = [2, 0, 0, 2];
const PRISM_INITIAL: readonly [number, number, number, number] = [0, 2, 1, 0];

const MIRROR_COORDS: readonly { id: number; name: string; x: number; y: number }[] = [
  { id: 1, name: '北穹一号镜', x: 245, y: 54 },
  { id: 2, name: '东翼二号镜', x: 245, y: 138 },
  { id: 3, name: '西廊三号镜', x: 85, y: 138 },
  { id: 4, name: '南座四号镜', x: 85, y: 218 },
];

interface StarPrismAlignModalProps {
  muted: boolean;
  onSolve: () => void;
  onClose: () => void;
}

const StarPrismAlignModal: React.FC<StarPrismAlignModalProps> = ({
  muted,
  onSolve,
  onClose,
}) => {
  const modalRef = useRef<HTMLDivElement | null>(null);
  const [angles, setAngles] = useState<[number, number, number, number]>([
    PRISM_INITIAL[0],
    PRISM_INITIAL[1],
    PRISM_INITIAL[2],
    PRISM_INITIAL[3],
  ]);
  const anglesRef = useRef<[number, number, number, number]>([
    PRISM_INITIAL[0],
    PRISM_INITIAL[1],
    PRISM_INITIAL[2],
    PRISM_INITIAL[3],
  ]);
  const [solved, setSolved] = useState(false);
  const solvedRef = useRef(false);
  const solveTimerRef = useRef<number | null>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const onSolveRef = useRef(onSolve);
  onSolveRef.current = onSolve;

  useEffect(() => {
    return () => {
      if (solveTimerRef.current !== null) {
        window.clearTimeout(solveTimerRef.current);
      }
    };
  }, []);

  const rotateMirror = useCallback((idx: 0 | 1 | 2 | 3) => {
    if (solvedRef.current) return;
    if (!mutedRef.current) horrorAudio.playGlassChime();
    const prev = anglesRef.current;
    const next: [number, number, number, number] = [prev[0], prev[1], prev[2], prev[3]];
    next[idx] = (next[idx] + 1) % 4;
    anglesRef.current = next;
    setAngles(next);
    if (
      next[0] === PRISM_TARGET[0] &&
      next[1] === PRISM_TARGET[1] &&
      next[2] === PRISM_TARGET[2] &&
      next[3] === PRISM_TARGET[3]
    ) {
      solvedRef.current = true;
      setSolved(true);
      if (!mutedRef.current) {
        soundEngine.playSecretUnlock();
        horrorAudio.playLockUnlock();
      }
      if (solveTimerRef.current !== null) {
        window.clearTimeout(solveTimerRef.current);
      }
      solveTimerRef.current = window.setTimeout(() => {
        solveTimerRef.current = null;
        onSolveRef.current();
      }, 900);
    }
  }, []);

  useEffect(() => {
    if (!solved) return;
    const onCaptureEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation?.();
      }
    };
    window.addEventListener('keydown', onCaptureEscape, true);
    return () => window.removeEventListener('keydown', onCaptureEscape, true);
  }, [solved]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.repeat || solvedRef.current) return;
      if (e.key === '1') {
        e.preventDefault();
        rotateMirror(0);
      } else if (e.key === '2') {
        e.preventDefault();
        rotateMirror(1);
      } else if (e.key === '3') {
        e.preventDefault();
        rotateMirror(2);
      } else if (e.key === '4') {
        e.preventDefault();
        rotateMirror(3);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rotateMirror]);

  // Compute live traced starlight segments!
  const beamPoints = useMemo(() => {
    const pts: Array<[number, number]> = [
      [34, 54],
      [245, 54],
    ];
    if (angles[0] !== PRISM_TARGET[0]) {
      // Deflected stray beam off M1
      pts.push(angles[0] === 0 ? [245, 16] : [296, 54]);
      return { pts, reached: 1, crystalLit: false };
    }
    pts.push([245, 138]);
    if (angles[1] !== PRISM_TARGET[1]) {
      pts.push(angles[1] === 2 ? [298, 138] : [245, 186]);
      return { pts, reached: 2, crystalLit: false };
    }
    pts.push([85, 138]);
    if (angles[2] !== PRISM_TARGET[2]) {
      pts.push(angles[2] === 2 ? [85, 92] : [36, 138]);
      return { pts, reached: 3, crystalLit: false };
    }
    pts.push([85, 218]);
    if (angles[3] !== PRISM_TARGET[3]) {
      pts.push(angles[3] === 0 ? [34, 218] : [85, 256]);
      return { pts, reached: 4, crystalLit: false };
    }
    pts.push([232, 218]);
    return { pts, reached: 5, crystalLit: true };
  }, [angles]);

  const angleLabels = ['/', '|', '\\', '—'] as const;
  const svgRotation = [-45, 0, 45, 90] as const;

  return (
    <div
      ref={modalRef}
      role="dialog"
      aria-modal="true"
      aria-label="昼夜星轨折射调校"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/80"
    >
      <div className="px-modal flex max-h-full w-full max-w-xl flex-col overflow-hidden border-2 border-sky-400/75 bg-[#081022] text-sky-50 shadow-2xl">
        <div className="px-modal-head flex items-center justify-between gap-2 border-b-2 border-sky-400/40 bg-[#0d1936] px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <Moon className="h-4 w-4 shrink-0 text-sky-300" />
            <h3 className="truncate text-xs font-black sm:text-sm">
              昼夜星轨折射调校 · 四镜偏折聚光仪
            </h3>
          </div>
          <button
            type="button"
            disabled={solved}
            onClick={() => {
              if (!solved) onClose();
            }}
            aria-label="关闭"
            className="px-btn !min-h-[28px] !px-2 !py-1 !text-xs disabled:opacity-45"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4 [@media(max-height:480px)]:p-2">
          <p className="mb-2 rounded border border-sky-400/35 bg-sky-950/45 px-2.5 py-1.5 text-[11px] leading-relaxed text-sky-100 [@media(max-height:480px)]:mb-1.5 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:text-[10px]">
            点击画面中的 <span className="font-black text-amber-300">1–4 号黄铜星镜</span>（或按数字键 1–4）旋转倾角，将左上星源光束依次接力导入右下角的「中央穹顶晶核」！
          </p>

          <div className="flex flex-col items-center gap-2.5 [@media(max-height:480px)_and_(min-width:520px)]:flex-row [@media(max-height:480px)_and_(min-width:520px)]:items-start [@media(max-height:480px)_and_(min-width:520px)]:justify-center [@media(max-height:480px)]:gap-2">
            <div className="w-full max-w-[360px] shrink-0 rounded border-2 border-sky-400/45 bg-[#050b18] p-1.5 [@media(max-height:480px)_and_(min-width:520px)]:max-w-[205px] [@media(max-height:480px)]:p-1">
              <svg viewBox="0 0 320 264" className="h-auto w-full">
                {/* Dome reference constellation grid */}
                <circle cx="160" cy="134" r="118" fill="none" stroke="rgba(56,189,248,0.16)" strokeWidth="1.5" strokeDasharray="4 4" />
                <line x1="34" y1="54" x2="245" y2="54" stroke="rgba(148,163,184,0.18)" strokeDasharray="3 4" />
                <line x1="245" y1="54" x2="245" y2="138" stroke="rgba(148,163,184,0.18)" strokeDasharray="3 4" />
                <line x1="245" y1="138" x2="85" y2="138" stroke="rgba(148,163,184,0.18)" strokeDasharray="3 4" />
                <line x1="85" y1="138" x2="85" y2="218" stroke="rgba(148,163,184,0.18)" strokeDasharray="3 4" />
                <line x1="85" y1="218" x2="232" y2="218" stroke="rgba(148,163,184,0.18)" strokeDasharray="3 4" />

                {/* Live Traced Starlight Beam */}
                <polyline
                  points={beamPoints.pts.map(([x, y]) => `${x},${y}`).join(' ')}
                  fill="none"
                  stroke={beamPoints.crystalLit ? '#fde047' : '#38bdf8'}
                  strokeWidth={beamPoints.crystalLit ? '5' : '3.5'}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity="0.92"
                />
                <polyline
                  points={beamPoints.pts.map(([x, y]) => `${x},${y}`).join(' ')}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />

                {/* Starlight Emitter */}
                <circle cx="30" cy="54" r="12" fill="#1d4ed8" stroke="#bae6fd" strokeWidth="2" />
                <text x="30" y="58" textAnchor="middle" fill="#fef08a" fontSize="11" fontWeight="bold">
                  ✦
                </text>
                <text x="30" y="79" textAnchor="middle" fill="#93c5fd" fontSize="10" fontWeight="bold">
                  星源
                </text>

                {/* Central Dome Crystal Target */}
                <polygon
                  points="242,196 258,218 242,240 226,218"
                  fill={beamPoints.crystalLit ? '#fde047' : '#1e293b'}
                  stroke={beamPoints.crystalLit ? '#ffffff' : '#38bdf8'}
                  strokeWidth="2.5"
                />
                <text
                  x="242"
                  y="255"
                  textAnchor="middle"
                  fill={beamPoints.crystalLit ? '#fde047' : '#bae6fd'}
                  fontSize="10"
                  fontWeight="bold"
                >
                  {beamPoints.crystalLit ? '晶核已激活!' : '穹顶晶核'}
                </text>

                {/* 4 Clickable Brass Mirrors */}
                {MIRROR_COORDS.map((m, i) => {
                  const idx = i as 0 | 1 | 2 | 3;
                  const aligned = angles[idx] === PRISM_TARGET[idx];
                  const rot = svgRotation[angles[idx]];
                  return (
                    <g
                      key={m.id}
                      onClick={() => rotateMirror(idx)}
                      style={{ cursor: solved ? 'default' : 'pointer' }}
                    >
                      <circle
                        cx={m.x}
                        cy={m.y}
                        r="22"
                        fill={aligned ? 'rgba(16,185,129,0.22)' : 'rgba(30,41,59,0.75)'}
                        stroke={aligned ? '#34d399' : '#f59e0b'}
                        strokeWidth="2"
                      />
                      <g transform={`rotate(${rot} ${m.x} ${m.y})`}>
                        <rect
                          x={m.x - 3}
                          y={m.y - 16}
                          width="6"
                          height="32"
                          rx="1.5"
                          fill="#f59e0b"
                          stroke="#1e1308"
                          strokeWidth="1.5"
                        />
                        <rect
                          x={m.x - 1}
                          y={m.y - 14}
                          width="2"
                          height="28"
                          fill="#e0f2fe"
                        />
                      </g>
                      <text
                        x={m.x}
                        y={m.y + 33}
                        textAnchor="middle"
                        fill={aligned ? '#6ee7b7' : '#fde68a'}
                        fontSize="10"
                        fontWeight="bold"
                      >
                        {m.id}号镜 ({angleLabels[angles[idx]]})
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="flex w-full min-w-0 flex-col gap-2 [@media(max-height:480px)_and_(min-width:520px)]:flex-1">
              <div className="grid w-full grid-cols-2 gap-1.5 sm:grid-cols-4 [@media(max-height:480px)_and_(min-width:520px)]:grid-cols-2">
                {MIRROR_COORDS.map((m, i) => {
                  const idx = i as 0 | 1 | 2 | 3;
                  const aligned = angles[idx] === PRISM_TARGET[idx];
                  return (
                    <button
                      key={m.id}
                      type="button"
                      disabled={solved}
                      onClick={() => rotateMirror(idx)}
                      className={`px-btn !min-h-[32px] !px-2 !py-1 !text-[11px] ${
                        aligned ? '!border-emerald-400 !bg-emerald-950/70 !text-emerald-200' : ''
                      }`}
                    >
                      <RotateCw className="h-3 w-3 shrink-0" />
                      <span>
                        {m.id}号 ({angleLabels[angles[idx]]})
                      </span>
                    </button>
                  );
                })}
              </div>

              {solved && (
                <div className="w-full rounded border-2 border-emerald-400 bg-emerald-950/85 px-3 py-1.5 text-center text-xs font-black text-emerald-200">
                  ✦ 星穹四镜折射合拢！开锁光脉冲已送达「星台云巅」气闸！
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Main Component: 《停摆的云钟天文馆》 (`CloudObservatoryGame`)
// ============================================================================

export const CloudObservatoryGame: React.FC<CloudObservatoryGameProps> = ({
  character,
  onExit,
  onCleared,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);

  const playerDisplayName = character.nickname?.trim() || '调查员';

  const [save, setSave] = useState<CloudObservatorySave>(() => loadCloudObservatorySave());
  const [phase, setPhase] = useState<GamePhase>('lobby');
  const [roomId, setRoomId] = useState<ObservatoryRoomId>('sky_bridge');
  const [skyMode, setSkyMode] = useState<ObservatorySkyMode>('day');
  const [stageMode, setStageMode] = useState<StageMode>('explore');

  const [sessionClues, setSessionClues] = useState<string[]>(() => save.discoveredClues);
  const [sessionTestimonies, setSessionTestimonies] = useState<string[]>(
    () => save.collectedTestimonies
  );
  const [completedMinigames, setCompletedMinigames] = useState<string[]>(
    () => save.completedMinigames
  );

  const [activeBeats, setActiveBeats] = useState<ObservatoryStoryBeat[]>([]);
  const [beatIndex, setBeatIndex] = useState(0);
  const [typedChars, setTypedChars] = useState(0);
  const [cutsceneOrigin, setCutsceneOrigin] = useState<CutsceneOrigin>('intro');
  const [activeHotspot, setActiveHotspot] = useState<ObservatoryHotspotDef | null>(null);
  const [bubbleAnchor, setBubbleAnchor] = useState<{ x: number; y: number } | null>(null);

  const [nearbyHotspotId, setNearbyHotspotId] = useState<string | null>(null);
  const [activeMinigame, setActiveMinigame] = useState<ObservatoryMinigameId | null>(null);
  const [activeDeathId, setActiveDeathId] = useState<ObservatoryDeathId | null>(null);
  const [trapConfirm, setTrapConfirm] = useState<TrapConfirmKind>(null);

  const [showNotebook, setShowNotebook] = useState(false);
  const [notebookTab, setNotebookTab] = useState<'clues' | 'cast'>('clues');
  const [showBacklog, setShowBacklog] = useState(false);
  const [showHints, setShowHints] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const [muted, setMuted] = useState<boolean>(() => Boolean(worldBgmEngine.getStatus().muted));
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [earnedFirstClearCoins, setEarnedFirstClearCoins] = useState(0);

  const backlog = useStoryBacklog();
  const pushBacklogEntry = backlog.pushEntry;

  const liveRef = useRef<LiveObservatoryState>(
    createRoomLiveState(OBSERVATORY_ROOMS.sky_bridge, 'day')
  );

  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const stageModeRef = useRef(stageMode);
  stageModeRef.current = stageMode;
  const skyModeRef = useRef(skyMode);
  skyModeRef.current = skyMode;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const showHintsRef = useRef(showHints);
  showHintsRef.current = showHints;
  const sessionCluesRef = useRef(sessionClues);
  sessionCluesRef.current = sessionClues;
  const sessionTestimoniesRef = useRef(sessionTestimonies);
  sessionTestimoniesRef.current = sessionTestimonies;
  const completedMinigamesRef = useRef(completedMinigames);
  completedMinigamesRef.current = completedMinigames;
  const activeBeatsRef = useRef(activeBeats);
  activeBeatsRef.current = activeBeats;
  const beatIndexRef = useRef(beatIndex);
  beatIndexRef.current = beatIndex;
  const typedCharsRef = useRef(typedChars);
  typedCharsRef.current = typedChars;
  const characterRef = useRef(character);
  characterRef.current = character;
  const playerDisplayNameRef = useRef(playerDisplayName);
  playerDisplayNameRef.current = playerDisplayName;

  const toastCounterRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const finaleTimerRef = useRef<number | null>(null);
  const documentHiddenRef = useRef(typeof document !== 'undefined' ? document.hidden : false);
  const windowBlurredRef = useRef(false);
  const externalDialogOccludedRef = useRef(false);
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

  const modalOpen =
    showNotebook ||
    showBacklog ||
    mobileMenuOpen ||
    exitConfirmOpen ||
    activeMinigame !== null ||
    activeDeathId !== null ||
    trapConfirm !== null;
  const modalOpenRef = useRef(modalOpen);
  modalOpenRef.current = modalOpen;

  const currentRoom = OBSERVATORY_ROOMS[roomId];
  const gearSynced = completedMinigames.includes('clock_gear_sync');
  const prismAligned = completedMinigames.includes('star_prism_align');
  const canLaunchFinale = gearSynced && prismAligned;
  const currentActNum = useMemo(
    () => computeObservatoryAct(sessionClues, completedMinigames),
    [sessionClues, completedMinigames]
  );
  const currentActMeta = OBSERVATORY_ACTS[currentActNum];

  const currentBeat = stageMode === 'cutscene' ? (activeBeats[beatIndex] ?? null) : null;
  const fullBeatText = currentBeat?.text ?? '';
  const isTypewriterDone = typedChars >= fullBeatText.length;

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
    (text: string, tone: ToastMessage['tone'] = 'info', durationMs = 3400) => {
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

  // ---- O(1) External Dialog Occlusion Tracking ----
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

  useEffect(() => {
    const syncOcclusion = () => {
      const occ = hasCachedExternalDialog();
      externalDialogOccludedRef.current = occ;
      if (occ) {
        clearAllWalkInputs();
      }
    };
    syncOcclusion();
    return subscribeVisibleDialogs(syncOcclusion);
  }, [clearAllWalkInputs, hasCachedExternalDialog]);

  useEffect(() => {
    if (stageMode !== 'explore' || modalOpen || exitConfirmOpen) {
      clearAllWalkInputs();
    }
  }, [clearAllWalkInputs, exitConfirmOpen, modalOpen, stageMode]);

  // ---- Audio, Save-Slot Change & Renderer Cache Lifecycle ----
  const resetTransientOnSlotChange = useCallback(() => {
    clearTimers();
    clearAllWalkInputs();
    horrorAudio.stopAll();
    const fresh = loadCloudObservatorySave();
    setSave(fresh);
    setSessionClues(fresh.discoveredClues);
    setSessionTestimonies(fresh.collectedTestimonies);
    setCompletedMinigames(fresh.completedMinigames);
    setPhase('lobby');
    setRoomId('sky_bridge');
    setSkyMode('day');
    setStageMode('explore');
    setActiveBeats([]);
    setBeatIndex(0);
    setTypedChars(0);
    setActiveHotspot(null);
    setBubbleAnchor(null);
    setNearbyHotspotId(null);
    setActiveMinigame(null);
    setActiveDeathId(null);
    setTrapConfirm(null);
    setShowNotebook(false);
    setShowBacklog(false);
    setMobileMenuOpen(false);
    setExitConfirmOpen(false);
    setEarnedFirstClearCoins(0);
    setToast(null);
    backlog.clearEntries();
    liveRef.current = createRoomLiveState(OBSERVATORY_ROOMS.sky_bridge, 'day');
  }, [backlog, clearAllWalkInputs, clearTimers]);

  const slotResetRef = useRef(resetTransientOnSlotChange);
  slotResetRef.current = resetTransientOnSlotChange;

  useEffect(() => {
    soundEngine.stopBgm();
    worldBgmEngine.setExternalMute(true, 'cloud_observatory');
    setInstanceAmbientExternalMuted(worldBgmEngine.hasExternalMuteOtherThan('cloud_observatory'));

    const initStatus = worldBgmEngine.getStatus();
    let lastGlobalMuted = initStatus.muted;
    syncInstanceAmbientVolume(Math.max(0, Math.min(1, initStatus.volume * 0.9)));
    setInstanceAmbientMuted(Boolean(mutedRef.current || initStatus.muted));

    const unsubBgm = worldBgmEngine.subscribe((status) => {
      if (status.muted !== lastGlobalMuted) {
        lastGlobalMuted = status.muted;
        mutedRef.current = status.muted;
        setMuted(status.muted);
        if (status.muted) {
          horrorAudio.stopAll();
        }
      }
      setInstanceAmbientExternalMuted(worldBgmEngine.hasExternalMuteOtherThan('cloud_observatory'));
      syncInstanceAmbientVolume(Math.max(0, Math.min(1, status.volume * 0.9)));
      setInstanceAmbientMuted(Boolean(mutedRef.current || status.muted));
    });

    const onSlotChanged = () => {
      slotResetRef.current();
    };
    window.addEventListener('furrytown:save-slot-changed', onSlotChanged);

    return () => {
      window.removeEventListener('furrytown:save-slot-changed', onSlotChanged);
      unsubBgm();
      clearTimers();
      horrorAudio.dispose();
      stopInstanceAmbient(0.3);
      worldBgmEngine.setExternalMute(false, 'cloud_observatory');
      setInstanceAmbientMuted(Boolean(worldBgmEngine.getStatus().muted));
      disposeCloudObservatoryRendererCaches();
      disposePixelcoreLightingResources();
      disposeMysteryCastSpriteCache();
    };
  }, [clearTimers]);

  useEffect(() => {
    const status = worldBgmEngine.getStatus();
    const effectiveMuted = Boolean(muted || status.muted);
    const vol = Math.max(0, Math.min(1, status.volume * 0.9));
    syncInstanceAmbientVolume(vol);
    setInstanceAmbientMuted(effectiveMuted);
    if (phase === 'playing') {
      if (!effectiveMuted) unlockInstanceAmbient();
      startInstanceAmbient('dungeon_wind', vol);
    } else {
      stopInstanceAmbient(0.35);
    }
  }, [muted, phase]);

  const handleExitObservatory = useCallback(() => {
    clearTimers();
    stopInstanceAmbient(0.25);
    horrorAudio.stopAll();
    worldBgmEngine.setExternalMute(false, 'cloud_observatory');
    onExit();
  }, [clearTimers, onExit]);

  const handleConfirmReturnToLobby = useCallback(() => {
    clearTimers();
    horrorAudio.stopAll();
    liveRef.current.dawnAnimating = false;
    liveRef.current.dawnProgress = 0;
    clearAllWalkInputs();
    setActiveMinigame(null);
    setActiveDeathId(null);
    setTrapConfirm(null);
    setShowNotebook(false);
    setShowBacklog(false);
    setMobileMenuOpen(false);
    setExitConfirmOpen(false);
    setStageMode('explore');
    setActiveBeats([]);
    setBeatIndex(0);
    setActiveHotspot(null);
    setPhase('lobby');
  }, [clearAllWalkInputs, clearTimers]);

  const playCueSfx = useCallback(
    (cue?: ObservatorySfxCue) => {
      if (mutedRef.current || !cue) return;
      switch (cue) {
        case 'door':
          horrorAudio.playWoodDoorCreak();
          break;
        case 'chime':
          horrorAudio.playGlassChime();
          break;
        case 'metal':
          horrorAudio.playMetalClank();
          break;
        case 'lock':
          horrorAudio.playLockUnlock();
          break;
        case 'clock':
          horrorAudio.playClockToll();
          break;
        case 'paper':
          horrorAudio.playPaperRustle();
          break;
        case 'dawn':
        case 'sparkle':
          soundEngine.playSecretUnlock();
          break;
        case 'click':
        default:
          horrorAudio.playButtonPress();
          break;
      }
    },
    []
  );

  // ---- Signature Mechanic: Live Day / Starlight Sky Dial Toggle ----
  const handleToggleSkyMode = useCallback(
    (forced?: ObservatorySkyMode) => {
      if (finaleTimerRef.current !== null || liveRef.current.dawnAnimating) return;
      const next: ObservatorySkyMode =
        forced ?? (skyModeRef.current === 'day' ? 'starlight' : 'day');
      if (next === skyModeRef.current) return;
      setSkyMode(next);
      skyModeRef.current = next;
      liveRef.current.skyMode = next;
      if (!mutedRef.current) horrorAudio.playGlassChime();
      koiRef.current?.burst(
        0.5,
        0.35,
        next === 'starlight' ? '#38bdf8' : '#fde047',
        { count: 22, speed: 120 }
      );
      pushToast(
        next === 'starlight'
          ? '已拨动昼夜天球仪 → 「星夜观测 ✦」：星磷密档与隐藏坐标已显形！'
          : '已拨动昼夜天球仪 → 「白昼云海 ☀」：暖阳照亮黄铜铭牌与云鲸航线！',
        'info',
        2800
      );
    },
    [pushToast]
  );

  // ---- Cutscene Choreography & Typewriter ----
  const applyBeatChoreography = useCallback(
    (beat: ObservatoryStoryBeat | null) => {
      const s = liveRef.current;
      s.stageCue = beat?.stageCue ?? 'none';

      if (beat?.forceSkyMode && beat.forceSkyMode !== s.skyMode) {
        s.skyMode = beat.forceSkyMode;
        skyModeRef.current = beat.forceSkyMode;
        setSkyMode(beat.forceSkyMode);
      }

      if (beat?.stageCue === 'dawn_burst') {
        s.dawnAnimating = true;
        s.hatchOpened = true;
      }

      for (const a of s.actors) {
        a.isSpeaking = Boolean(beat && beat.speakerId === a.id);
        if (!beat) {
          a.emote = 'none';
        }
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
          if (act.emote !== undefined) target.emote = act.emote;
          if (act.hop) {
            target.hopTimer = 0.32;
            target.hopDuration = 0.32;
          }
        }
      }

      if (beat.speakerId === 'player') {
        setBubbleAnchor({ x: s.walkTargetX ?? s.playerX, y: OBS_FLOOR_Y - 86 });
      } else if (beat.speakerId !== 'narrator') {
        const sp = s.actors.find((a) => a.id === beat.speakerId);
        setBubbleAnchor(sp ? { x: sp.targetX, y: sp.y - 84 } : null);
      } else {
        setBubbleAnchor(null);
      }

      pushBacklogEntry({
        speaker: beat.speakerId === 'player' ? playerDisplayName : beat.speakerName,
        speakerId: resolveObservatoryBeatPortraitId(beat, character.species),
        text: beat.text,
        chapter: OBSERVATORY_ROOMS[s.roomId].name,
        tag: beat.speakerId === 'narrator' ? 'system' : 'dialogue',
      });
    },
    [character.species, playCueSfx, playerDisplayName, pushBacklogEntry]
  );

  const launchCutscene = useCallback(
    (
      beats: ObservatoryStoryBeat[],
      origin: CutsceneOrigin,
      hotspot: ObservatoryHotspotDef | null = null
    ) => {
      clearAllWalkInputs();
      if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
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

  useEffect(() => {
    if (phase !== 'playing' || stageMode !== 'cutscene' || !currentBeat || isTypewriterDone) return;
    const totalLen = fullBeatText.length;
    const initialChars = getInitialTypedChars(totalLen);
    const ms = getTypewriterCharMs();
    if (ms <= 0 || initialChars >= totalLen) {
      setTypedChars(totalLen);
      return;
    }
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
      const nextChars = Math.min(
        totalLen,
        Math.max(initialChars, initialChars + Math.floor(elapsedMs / ms))
      );
      setTypedChars((prev) => (nextChars > prev ? nextChars : prev));
      if (nextChars >= totalLen) {
        stopTimer();
      }
    };

    const startTimer = () => {
      if (disposed || document.hidden || isOccluded || timerId !== null) return;
      lastTickAt = performance.now();
      timerId = window.setInterval(step, Math.max(16, Math.min(34, ms)));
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

  // ---- Persist-Before-Reward True Ending Completion ----
  const triggerFinaleCompletion = useCallback(() => {
    const prevSave = loadCloudObservatorySave();
    const { save: updated, persisted, isFirstClear } = recordCloudObservatoryClear();
    setSave(updated);
    setSessionClues(updated.discoveredClues);
    setCompletedMinigames(updated.completedMinigames);

    if (!persisted) {
      setEarnedFirstClearCoins(0);
      pushToast(
        '存档写入失败，未能发放首通蜜罐币奖励，请检查浏览器存储空间后重试。',
        'info',
        4200
      );
    } else if (isFirstClear) {
      const credit = tryAddTownHoneyCoins(OBSERVATORY_FIRST_CLEAR_REWARD, {
        skipArcadeMultiplier: true,
      });
      if (credit.ok) {
        setEarnedFirstClearCoins(credit.appliedDelta);
        pushToast(
          `首次通关《停摆的云钟天文馆》！获得 +${credit.appliedDelta} 蜜罐币！`,
          'unlock',
          4200
        );
      } else {
        const rolledBack = { ...updated, rewardClaimed: prevSave.rewardClaimed };
        saveCloudObservatorySave(rolledBack);
        setSave(rolledBack);
        setEarnedFirstClearCoins(0);
        pushToast('蜜罐币入账失败，请检查存储空间。', 'info', 3800);
      }
      if (typeof window !== 'undefined') {
        try {
          window.dispatchEvent(new Event('dongdong:achievement-check'));
        } catch {
          // ignore
        }
      }
      onCleared?.();
    } else {
      setEarnedFirstClearCoins(0);
      if (typeof window !== 'undefined') {
        try {
          window.dispatchEvent(new Event('dongdong:achievement-check'));
        } catch {
          // ignore
        }
      }
      onCleared?.();
    }

    koiRef.current?.burst(0.5, 0.35, '#fde047', { count: 44, speed: 170 });
    liveRef.current.dawnAnimating = false;
    setPhase('ending');
  }, [onCleared, pushToast]);

  const finishCutscene = useCallback(() => {
    const origin = cutsceneOrigin;
    const hs = activeHotspot;

    setStageMode('explore');
    setActiveBeats([]);
    setBeatIndex(0);
    setActiveHotspot(null);
    applyBeatChoreography(null);

    if (origin === 'hotspot' && hs) {
      const skyMismatch = Boolean(hs.requiresSkyMode && skyModeRef.current !== hs.requiresSkyMode);
      if (!skyMismatch) {
        if (hs.clueId && !sessionCluesRef.current.includes(hs.clueId)) {
          const nextSave = recordCloudObservatoryClue(hs.clueId);
          setSave(nextSave);
          const nextSession = [...sessionCluesRef.current, hs.clueId];
          sessionCluesRef.current = nextSession;
          setSessionClues(nextSession);
          const meta = OBSERVATORY_CLUES.find((c) => c.id === hs.clueId);
          if (meta) {
            pushToast(`收录线索 ${meta.index}/6：${meta.title}`, 'clue', 3400);
          }
        }
        if (hs.testimonyId && !sessionTestimoniesRef.current.includes(hs.testimonyId)) {
          const nextSave = recordCloudObservatoryTestimony(hs.testimonyId);
          setSave(nextSave);
          const nextSessionTestimonies = [...sessionTestimoniesRef.current, hs.testimonyId];
          sessionTestimoniesRef.current = nextSessionTestimonies;
          setSessionTestimonies(nextSessionTestimonies);
          const tMeta = OBSERVATORY_TESTIMONIES.find((t) => t.id === hs.testimonyId);
          if (tMeta) {
            pushToast(`已记录证词：${tMeta.name}（${tMeta.role}）`, 'clue', 3200);
          }
        }
      }
      return;
    }

    if (origin === 'gear_leadin') {
      setActiveMinigame('clock_gear_sync');
      return;
    }

    if (origin === 'prism_leadin') {
      setActiveMinigame('star_prism_align');
      return;
    }

    if (origin === 'finale') {
      if (finaleTimerRef.current !== null) return;
      liveRef.current.dawnAnimating = true;
      finaleTimerRef.current = window.setTimeout(() => {
        finaleTimerRef.current = null;
        triggerFinaleCompletion();
      }, 1500);
    }
  }, [activeHotspot, applyBeatChoreography, cutsceneOrigin, pushToast, triggerFinaleCompletion]);

  const advanceBeat = useCallback(() => {
    if (stageModeRef.current !== 'cutscene') return;
    const cur = activeBeatsRef.current[beatIndexRef.current];
    if (!cur) {
      finishCutscene();
      return;
    }
    if (typedCharsRef.current < cur.text.length) {
      typedCharsRef.current = cur.text.length;
      setTypedChars(cur.text.length);
      return;
    }
    const nextIdx = beatIndexRef.current + 1;
    if (nextIdx >= activeBeatsRef.current.length) {
      finishCutscene();
      return;
    }
    const nextInitialChars = getInitialTypedChars(activeBeatsRef.current[nextIdx].text.length);
    typedCharsRef.current = nextInitialChars;
    setBeatIndex(nextIdx);
    setTypedChars(nextInitialChars);
    applyBeatChoreography(activeBeatsRef.current[nextIdx]);
  }, [applyBeatChoreography, finishCutscene]);

  const advanceBeatRef = useRef(advanceBeat);
  advanceBeatRef.current = advanceBeat;

  // ---- Room Navigation & Hotspot Execution ----
  const enterRoom = useCallback(
    (nextRoomId: ObservatoryRoomId, opts?: { fromSide?: 'left' | 'right' | null }) => {
      if (stageModeRef.current === 'cutscene' || finaleTimerRef.current !== null) return;
      const targetDef = OBSERVATORY_ROOMS[nextRoomId];
      const spawnX =
        opts?.fromSide === 'left'
          ? 546
          : opts?.fromSide === 'right'
            ? 94
            : targetDef.defaultSpawnX;
      const facing: 'left' | 'right' = opts?.fromSide === 'left' ? 'left' : 'right';
      const hatchReady =
        nextRoomId === 'star_terrace' &&
        completedMinigamesRef.current.includes('clock_gear_sync') &&
        completedMinigamesRef.current.includes('star_prism_align');
      liveRef.current = createRoomLiveState(
        targetDef,
        skyModeRef.current,
        spawnX,
        facing,
        hatchReady
      );
      setRoomId(nextRoomId);
      setNearbyHotspotId(null);
      if (!mutedRef.current) horrorAudio.playWoodDoorCreak();
    },
    []
  );

  const enterRoomRef = useRef(enterRoom);
  enterRoomRef.current = enterRoom;

  const startHotspotInteraction = useCallback(
    (hs: ObservatoryHotspotDef) => {
      if (finaleTimerRef.current !== null) return;
      const s = liveRef.current;
      s.walkTargetX = null;
      s.pendingHotspotId = null;
      s.pendingExitRoom = null;
      s.pendingTrap = null;
      s.playerWalking = false;

      // Special Finale Climax: Star Terrace Airlock Hatch
      if (hs.id === 'hs_terrace_hatch') {
        const ready =
          completedMinigamesRef.current.includes('clock_gear_sync') &&
          completedMinigamesRef.current.includes('star_prism_align');
        if (ready) {
          s.hatchOpened = true;
          launchCutscene(OBSERVATORY_FINALE_BEATS, 'finale', hs);
        } else {
          launchCutscene(OBSERVATORY_TERRACE_LOCKED_BEATS, 'hotspot', hs);
        }
        return;
      }

      // Embedded Minigame #1: Brass Gear Sync
      if (hs.minigameId === 'clock_gear_sync') {
        if (!completedMinigamesRef.current.includes('clock_gear_sync')) {
          launchCutscene(GEAR_SYNC_LEADIN_BEATS, 'gear_leadin', hs);
        } else {
          launchCutscene(hs.beats, 'hotspot', hs);
        }
        return;
      }

      // Embedded Minigame #2: 4-Mirror Star Prism Align
      if (hs.minigameId === 'star_prism_align') {
        if (!completedMinigamesRef.current.includes('star_prism_align')) {
          launchCutscene(PRISM_LEADIN_BEATS, 'prism_leadin', hs);
        } else {
          launchCutscene(hs.beats, 'hotspot', hs);
        }
        return;
      }

      // Dual-layer Day / Starlight clue reaction
      if (hs.requiresSkyMode && skyModeRef.current !== hs.requiresSkyMode && hs.wrongSkyBeats) {
        launchCutscene(hs.wrongSkyBeats, 'hotspot', null);
        return;
      }
      if (hs.starlightBonusBeats && skyModeRef.current === 'starlight') {
        launchCutscene(hs.starlightBonusBeats, 'hotspot', hs);
        return;
      }
      launchCutscene(hs.beats, 'hotspot', hs);
    },
    [launchCutscene]
  );

  const startHotspotInteractionRef = useRef(startHotspotInteraction);
  startHotspotInteractionRef.current = startHotspotInteraction;

  const handleMinigameSolved = useCallback(
    (gameId: ObservatoryMinigameId) => {
      setActiveMinigame(null);
      let nextSave = recordCloudObservatoryMinigame(gameId);
      const unlockClueId =
        gameId === 'clock_gear_sync' ? 'clue_gear_resonance' : 'clue_starlight_beam';
      nextSave = recordCloudObservatoryClue(unlockClueId);
      setSave(nextSave);
      if (!sessionCluesRef.current.includes(unlockClueId)) {
        const nextClues = [...sessionCluesRef.current, unlockClueId];
        sessionCluesRef.current = nextClues;
        setSessionClues(nextClues);
      }
      if (!completedMinigamesRef.current.includes(gameId)) {
        const nextGames = [...completedMinigamesRef.current, gameId];
        completedMinigamesRef.current = nextGames;
        setCompletedMinigames(nextGames);
      }

      koiRef.current?.burst(
        0.5,
        0.45,
        gameId === 'clock_gear_sync' ? '#fbbf24' : '#38bdf8',
        { count: 32, speed: 150 }
      );

      if (gameId === 'clock_gear_sync') {
        launchCutscene(GEAR_SYNC_SUCCESS_BEATS, 'gear_success');
      } else {
        launchCutscene(PRISM_SUCCESS_BEATS, 'prism_success');
      }
    },
    [launchCutscene]
  );

  // ---- Taboo / Bad-End Sequence Handlers ----
  const triggerTabooDeath = useCallback(
    (deathId: ObservatoryDeathId) => {
      setTrapConfirm(null);
      const nextSave = recordCloudObservatoryDeath(deathId);
      setSave(nextSave);
      if (!mutedRef.current) {
        horrorAudio.playTabooWarning();
        horrorAudio.playJumpscareStinger();
      }
      const def = OBSERVATORY_DEATH_DEFS[deathId];
      pushBacklogEntry({
        speaker: '禁忌死局',
        text: `${def.code} · ${def.title}：${def.subtitle}`,
        chapter: OBSERVATORY_ROOMS[liveRef.current.roomId].name,
        tag: 'system',
      });
      setActiveDeathId(deathId);
    },
    [pushBacklogEntry]
  );

  const handleRecoverFromDeath = useCallback(() => {
    horrorAudio.stopAll();
    setActiveDeathId(null);
    const r = OBSERVATORY_ROOMS[liveRef.current.roomId];
    liveRef.current.playerX = r.defaultSpawnX;
    liveRef.current.walkTargetX = null;
    liveRef.current.pendingTrap = null;
    clearAllWalkInputs();
    if (!mutedRef.current) horrorAudio.playButtonPress();
    pushToast('已回到当前舱室安全存档点，请留意观测守则提示！', 'info', 3000);
  }, [clearAllWalkInputs, pushToast]);

  // ---- Start / Resume Investigation ----
  const startInvestigation = useCallback(
    (freshRun: boolean) => {
      clearTimers();
      const loaded = loadCloudObservatorySave();
      const clues = freshRun ? [] : loaded.discoveredClues;
      const testimonies = freshRun ? [] : loaded.collectedTestimonies;
      const minigames = freshRun ? [] : loaded.completedMinigames;
      setSessionClues(clues);
      setSessionTestimonies(testimonies);
      setCompletedMinigames(minigames);
      setEarnedFirstClearCoins(0);
      setActiveMinigame(null);
      setActiveDeathId(null);
      setTrapConfirm(null);
      setShowNotebook(false);
      setShowBacklog(false);
      setMobileMenuOpen(false);
      setExitConfirmOpen(false);
      setActiveHotspot(null);
      setBubbleAnchor(null);
      setNearbyHotspotId(null);
      setToast(null);
      setSkyMode('day');
      skyModeRef.current = 'day';
      const targetAct = computeObservatoryAct(clues, minigames);
      const startRoomId: ObservatoryRoomId = freshRun
        ? 'sky_bridge'
        : OBSERVATORY_ACTS[targetAct].targetRoom;
      setRoomId(startRoomId);
      liveRef.current = createRoomLiveState(
        OBSERVATORY_ROOMS[startRoomId],
        'day',
        undefined,
        'right',
        startRoomId === 'star_terrace' && targetAct === 4
      );
      clearAllWalkInputs();
      setPhase('playing');
      if (!mutedRef.current) unlockInstanceAmbient();
      if (freshRun) {
        backlog.clearEntries();
        launchCutscene(OBSERVATORY_INTRO_BEATS, 'intro');
      } else {
        setActiveBeats([]);
        setBeatIndex(0);
        setTypedChars(0);
        setStageMode('explore');
      }
    },
    [backlog, clearAllWalkInputs, clearTimers, launchCutscene]
  );

  const handleRequestHint = useCallback(() => {
    if (!mutedRef.current) horrorAudio.playGlassChime();
    setShowHints(true);
    pushToast(`提示：${currentActMeta.cue}`, 'clue', 4000);
  }, [currentActMeta.cue, pushToast]);

  const handleToggleMute = useCallback(() => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    if (worldBgmEngine.getStatus().muted !== next) {
      worldBgmEngine.setMuted(next);
    }
    setInstanceAmbientMuted(next);
    if (next) {
      horrorAudio.stopAll();
    } else {
      unlockInstanceAmbient();
    }
  }, []);

  // ---- Keyboard Controls (Fullscreen-First Escape, Topmost Guard, Zero Repeat Spam) ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape' && !e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.repeat) return;
        // Fullscreen-first Escape handling
        if (typeof document !== 'undefined' && document.fullscreenElement) {
          e.preventDefault();
          void document.exitFullscreen().catch(() => {});
          return;
        }
        if (hasFreshExternalDialog()) {
          return;
        }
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
        e.preventDefault();
        if (finaleTimerRef.current !== null || (phaseRef.current === 'playing' && liveRef.current.dawnAnimating)) {
          return;
        }
        if (activeDeathId !== null) {
          handleRecoverFromDeath();
          return;
        }
        if (activeMinigame !== null) {
          setActiveMinigame(null);
          return;
        }
        if (trapConfirm !== null) {
          setTrapConfirm(null);
          return;
        }
        if (exitConfirmOpen) {
          setExitConfirmOpen(false);
          return;
        }
        if (showBacklog) {
          setShowBacklog(false);
          return;
        }
        if (showNotebook) {
          setShowNotebook(false);
          return;
        }
        if (mobileMenuOpen) {
          setMobileMenuOpen(false);
          return;
        }
        if (phaseRef.current === 'playing') {
          clearAllWalkInputs();
          setExitConfirmOpen(true);
          return;
        }
        handleExitObservatory();
        return;
      }

      if (hasFreshExternalDialog()) return;
      if (phaseRef.current !== 'playing') return;
      if (
        activeMinigame !== null ||
        activeDeathId !== null ||
        finaleTimerRef.current !== null
      ) {
        return;
      }

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (showBacklog) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const inBtn = Boolean(target?.closest('button, a[href], summary, [role="button"]'));

      if (trapConfirm !== null) {
        if (e.repeat) return;
        if (e.key === '1') {
          e.preventDefault();
          triggerTabooDeath(
            trapConfirm === 'pendulum_abyss' ? 'cloud_pendulum_abyss' : 'cloud_eclipse_gaze'
          );
        } else if (e.key === '2') {
          e.preventDefault();
          setTrapConfirm(null);
        }
        return;
      }

      if (!e.ctrlKey && !e.metaKey && !e.altKey && !liveRef.current.dawnAnimating) {
        if ((e.key === 't' || e.key === 'T') && !modalOpenRef.current) {
          if (e.repeat) return;
          e.preventDefault();
          handleToggleSkyMode();
          return;
        }
        if ((e.key === 'h' || e.key === 'H') && !modalOpenRef.current) {
          if (e.repeat) return;
          e.preventDefault();
          handleRequestHint();
          return;
        }
        if ((e.key === 'l' || e.key === 'L') && !showNotebook && !mobileMenuOpen && !exitConfirmOpen) {
          if (e.repeat) return;
          e.preventDefault();
          setShowBacklog((v) => !v);
          return;
        }
        if (e.key === 'Tab' && !modalOpenRef.current) {
          if (e.repeat) return;
          e.preventDefault();
          if (!mutedRef.current) horrorAudio.playPaperRustle();
          setShowNotebook(true);
          return;
        }
      }

      if (modalOpenRef.current) return;

      if (stageModeRef.current === 'cutscene') {
        if (e.key === ' ' || e.key === 'Enter' || e.key === 'e' || e.key === 'E') {
          if ((e.key === ' ' || e.key === 'Enter') && inBtn) return;
          if (e.repeat) return;
          e.preventDefault();
          advanceBeatRef.current();
        }
        return;
      }

      if (liveRef.current.dawnAnimating) return;

      const s = liveRef.current;
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        kbLeftKeysRef.current.add(e.key.toLowerCase());
        syncWalkInputs();
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        s.pendingExitRoom = null;
        s.pendingTrap = null;
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        kbRightKeysRef.current.add(e.key.toLowerCase());
        syncWalkInputs();
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        s.pendingExitRoom = null;
        s.pendingTrap = null;
      } else if (e.key === 'e' || e.key === 'E' || e.key === ' ' || e.key === 'Enter') {
        if ((e.key === ' ' || e.key === 'Enter') && inBtn) return;
        if (e.repeat) return;
        e.preventDefault();
        const r = OBSERVATORY_ROOMS[s.roomId];
        if (s.nearbyHotspotId) {
          const hs = r.hotspots.find((h) => h.id === s.nearbyHotspotId);
          if (hs) {
            startHotspotInteractionRef.current(hs);
            return;
          }
        }
        const firstHs = r.hotspots[0];
        if (firstHs) {
          s.walkTargetX = Math.max(66, Math.min(574, firstHs.x));
          s.pendingHotspotId = firstHs.id;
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
    clearAllWalkInputs,
    exitConfirmOpen,
    handleExitObservatory,
    handleRecoverFromDeath,
    handleRequestHint,
    handleToggleSkyMode,
    hasFreshExternalDialog,
    mobileMenuOpen,
    syncWalkInputs,
    showBacklog,
    showNotebook,
    trapConfirm,
    triggerTabooDeath,
  ]);

  // ---- Main 60 FPS Animation & 2x HiDPI Render Loop ----
  useEffect(() => {
    if (phase !== 'playing') return;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsedSec = 0;
    let disposed = false;
    let isOccluded = hasCachedExternalDialog();

    const tick = (now: number) => {
      rafId = 0;
      if (disposed || document.hidden || isOccluded) return;
      const s = liveRef.current;
      const paused =
        document.hidden || documentHiddenRef.current || windowBlurredRef.current || isOccluded;
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      const dt = paused ? 0 : rawDt;
      lastTime = now;
      elapsedSec += dt;
      const tSec = elapsedSec;
      const room = OBSERVATORY_ROOMS[s.roomId];

      // 1. Player walking
      let moveDir = 0;
      if (stageModeRef.current === 'explore' && !modalOpenRef.current && !isOccluded) {
        if (s.keyLeft) moveDir -= 1;
        if (s.keyRight) moveDir += 1;
      }

      if (moveDir !== 0) {
        s.playerX = Math.max(58, Math.min(582, s.playerX + moveDir * 178 * dt));
        s.playerFacing = moveDir < 0 ? 'left' : 'right';
        s.playerWalking = true;
      } else if (s.walkTargetX !== null && !modalOpenRef.current && !isOccluded) {
        const diff = s.walkTargetX - s.playerX;
        if (Math.abs(diff) <= 6) {
          s.playerX = s.walkTargetX;
          s.walkTargetX = null;
          s.playerWalking = false;

          if (stageModeRef.current === 'explore') {
            if (s.pendingTrap) {
              const trap = s.pendingTrap;
              s.pendingTrap = null;
              if (!mutedRef.current) horrorAudio.playTabooWarning();
              setTrapConfirm(trap);
            } else if (s.pendingExitRoom) {
              const nextR = s.pendingExitRoom;
              const fromS = s.pendingExitFromSide;
              s.pendingExitRoom = null;
              s.pendingExitFromSide = null;
              enterRoomRef.current(nextR, { fromSide: fromS });
            } else if (s.pendingHotspotId) {
              const hs = room.hotspots.find((h) => h.id === s.pendingHotspotId);
              s.pendingHotspotId = null;
              if (hs) startHotspotInteractionRef.current(hs);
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

      // 2. Smooth NPC choreography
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
          a.hopOffset =
            Math.sin((1 - a.hopTimer / Math.max(0.01, a.hopDuration)) * Math.PI) * 14;
        } else {
          a.hopOffset = 0;
        }
      }

      // 3. Nearby hotspot detection
      let closestId: string | null = null;
      if (stageModeRef.current === 'explore') {
        let bestDist = 76;
        for (const h of room.hotspots) {
          const r = getObservatoryHotspotRect(
            h.id,
            h.kind,
            { x: h.x - h.w / 2, y: h.y - h.h / 2, w: h.w, h: h.h },
            s.actors
          );
          const d = Math.abs(s.playerX - (r.x + r.w / 2));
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

      // 4. Dawn burst animation
      if (s.dawnAnimating) {
        s.dawnProgress = Math.min(1, s.dawnProgress + dt * 0.45);
      }

      // 5. Render 1280x720 (640x360 @ 2x) pixel canvas
      const canvas = canvasRef.current;
      if (canvas && canvas.width > 0 && canvas.height > 0) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          try {
            ctx.scale(2, 2);
            ctx.imageSmoothingEnabled = false;

            const curB = activeBeatsRef.current[beatIndexRef.current];
            const isPlayerSpeaking =
              stageModeRef.current === 'cutscene' && Boolean(curB && curB.speakerId === 'player');

            const gSynced = completedMinigamesRef.current.includes('clock_gear_sync');
            const pAligned = completedMinigamesRef.current.includes('star_prism_align');
            const actNum = computeObservatoryAct(
              sessionCluesRef.current,
              completedMinigamesRef.current
            );
            const recDir = resolveDoorDirection(s.roomId, OBSERVATORY_ACTS[actNum].targetRoom);
            const doors: ObservatoryDoorIndicator[] = room.exits.map((ex) => ({
              side: ex.side,
              label: ex.label,
              highlight:
                recDir === ex.side ||
                (ex.targetRoom === 'star_terrace' && gSynced && pAligned),
            }));

            const renderState: ObservatoryRenderState = {
              roomId: s.roomId,
              skyMode: s.skyMode,
              time: tSec,
              playerX: s.playerX,
              facing: s.playerFacing,
              walking: s.playerWalking,
              character: characterRef.current,
              playerHopY,
              playerSpeaking: isPlayerSpeaking,
              playerName: playerDisplayNameRef.current,
              actors: s.actors,
              hotspots:
                stageModeRef.current === 'explore'
                  ? room.hotspots.map((h) => ({
                      id: h.id,
                      kind: h.kind,
                      x: h.x - h.w / 2,
                      y: h.y - h.h / 2,
                      w: h.w,
                      h: h.h,
                      label: h.label,
                      completed: Boolean(
                        (h.clueId && sessionCluesRef.current.includes(h.clueId)) ||
                          (h.testimonyId && sessionTestimoniesRef.current.includes(h.testimonyId)) ||
                          (h.minigameId && completedMinigamesRef.current.includes(h.minigameId))
                      ),
                      needsStarlight: h.requiresSkyMode === 'starlight',
                    }))
                  : [],
              hoveredHotspotId: s.hoveredHotspotId,
              nearbyHotspotId: s.nearbyHotspotId,
              walkTargetX: stageModeRef.current === 'explore' ? s.walkTargetX : null,
              doors: stageModeRef.current === 'explore' ? doors : [],
              stageCue: s.stageCue,
              gearSynced: gSynced,
              prismAligned: pAligned,
              hatchOpened: s.hatchOpened,
              dawnProgress: s.dawnProgress,
              showHints: showHintsRef.current,
            };

            renderCloudObservatoryRoom(ctx, renderState);
          } finally {
            ctx.restore();
          }
        }
      }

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

    const onVisibility = () => {
      if (document.hidden) {
        pauseLoop();
      } else {
        schedule();
      }
    };

    const unsubDialogs = subscribeVisibleDialogs(() => {
      const nextOccluded = hasCachedExternalDialog();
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
      document.removeEventListener('visibilitychange', onVisibility);
      unsubDialogs();
      pauseLoop();
    };
  }, [hasCachedExternalDialog, phase]);

  // ---- Canvas Pointer Controls ----
  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const r = canvas.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    return {
      x: ((e.clientX - r.left) / r.width) * OBS_W,
      y: ((e.clientY - r.top) / r.height) * OBS_H,
    };
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const s = liveRef.current;
    if (modalOpenRef.current || stageModeRef.current !== 'explore') {
      s.hoveredHotspotId = null;
      return;
    }
    const pt = getCanvasCoords(e);
    if (!pt) return;
    const room = OBSERVATORY_ROOMS[s.roomId];
    const hit = pickBestObservatoryHotspot(pt, room, s.actors, 3);
    s.hoveredHotspotId = hit ? hit.hotspot.id : null;
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (modalOpenRef.current || finaleTimerRef.current !== null) return;
    if (stageModeRef.current === 'cutscene') {
      advanceBeat();
      return;
    }
    if (liveRef.current.dawnAnimating) return;

    const pt = getCanvasCoords(e);
    if (!pt) return;
    const s = liveRef.current;
    const room = OBSERVATORY_ROOMS[s.roomId];

    // 1. Check Taboo Traps first when active
    if (
      s.roomId === 'clock_hall' &&
      !completedMinigamesRef.current.includes('clock_gear_sync') &&
      hitTestObservatoryRect(pt, CLOCK_ABYSS_PIT_RECT, 2)
    ) {
      const tx = Math.round(CLOCK_ABYSS_PIT_RECT.x + CLOCK_ABYSS_PIT_RECT.w / 2);
      if (Math.abs(s.playerX - tx) <= 90) {
        if (!mutedRef.current) horrorAudio.playTabooWarning();
        setTrapConfirm('pendulum_abyss');
      } else {
        s.walkTargetX = Math.max(58, Math.min(582, tx - 28));
        s.pendingTrap = 'pendulum_abyss';
        s.pendingHotspotId = null;
        s.pendingExitRoom = null;
      }
      return;
    }
    if (
      s.roomId === 'dome_chamber' &&
      !completedMinigamesRef.current.includes('star_prism_align') &&
      hitTestObservatoryRect(pt, DOME_ECLIPSE_EYEPIECE_RECT, 2)
    ) {
      const tx = Math.round(DOME_ECLIPSE_EYEPIECE_RECT.x + DOME_ECLIPSE_EYEPIECE_RECT.w / 2);
      if (Math.abs(s.playerX - tx) <= 90) {
        if (!mutedRef.current) horrorAudio.playTabooWarning();
        setTrapConfirm('eclipse_gaze');
      } else {
        s.walkTargetX = Math.max(58, Math.min(582, tx + 24));
        s.pendingTrap = 'eclipse_gaze';
        s.pendingHotspotId = null;
        s.pendingExitRoom = null;
      }
      return;
    }

    // 2. Check room hotspots (pick best match: smaller box / closest center, with -8 tiebreak for NPCs)
    const bestHit = pickBestObservatoryHotspot(pt, room, s.actors, 3);
    if (bestHit) {
      const { hotspot: h, rect: hr } = bestHit;
      const cx = Math.round(hr.x + hr.w / 2);
      if (Math.abs(s.playerX - cx) <= 84) {
        startHotspotInteraction(h);
      } else {
        s.walkTargetX = Math.max(58, Math.min(582, cx));
        s.pendingHotspotId = h.id;
        s.pendingExitRoom = null;
        s.pendingTrap = null;
      }
      return;
    }

    // 3. Check left/right doorway exits
    for (const ex of room.exits) {
      const dr = getObservatoryDoorRect(ex.side);
      if (hitTestObservatoryRect(pt, dr, 3)) {
        const tx = ex.side === 'left' ? 66 : 574;
        if (Math.abs(s.playerX - tx) <= 68) {
          enterRoom(ex.targetRoom, { fromSide: ex.side });
        } else {
          s.walkTargetX = tx;
          s.pendingExitRoom = ex.targetRoom;
          s.pendingExitFromSide = ex.side;
          s.pendingHotspotId = null;
          s.pendingTrap = null;
        }
        return;
      }
    }

    // 4. Otherwise walk smoothly to clicked X
    s.walkTargetX = Math.max(58, Math.min(582, Math.round(pt.x)));
    s.pendingHotspotId = null;
    s.pendingExitRoom = null;
    s.pendingTrap = null;
  };

  // ---- Reusable Notebook Modal ----
  const renderNotebookModal = () => {
    if (!showNotebook) return null;
    const displayClues = phase === 'playing' ? sessionClues : save.discoveredClues;
    const displayTestimonies = phase === 'playing' ? sessionTestimonies : save.collectedTestimonies;

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="云钟天文馆调查卷宗"
        className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/75"
      >
        <div className="px-modal flex max-h-full w-full max-w-xl flex-col overflow-hidden border-2 border-amber-400/75 bg-[#0e1528] text-amber-50">
          <div className="px-modal-head flex items-center justify-between gap-2 border-b-2 border-amber-400/35 px-3 py-2">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-amber-300" />
              <h3 className="text-xs font-black sm:text-sm">云钟天文馆 · 调查卷宗</h3>
            </div>
            <button
              type="button"
              aria-label="关闭调查卷宗"
              title="关闭调查卷宗"
              onClick={() => setShowNotebook(false)}
              className="px-btn !min-h-[28px] !px-2 !py-1 !text-xs"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 border-b border-amber-400/25 bg-[#0a1020] px-3 py-1.5 text-xs">
            <button
              type="button"
              onClick={() => setNotebookTab('clues')}
              className={`px-btn !min-h-[28px] !px-2.5 !py-1 !text-xs ${
                notebookTab === 'clues' ? 'px-btn-accent' : ''
              }`}
            >
              物证线索 ({displayClues.length}/{OBSERVATORY_CLUES.length})
            </button>
            <button
              type="button"
              onClick={() => setNotebookTab('cast')}
              className={`px-btn !min-h-[28px] !px-2.5 !py-1 !text-xs ${
                notebookTab === 'cast' ? 'px-btn-accent' : ''
              }`}
            >
              驻馆证词 ({displayTestimonies.length}/{OBSERVATORY_TESTIMONIES.length})
            </button>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto p-3 text-xs">
            {notebookTab === 'clues'
              ? OBSERVATORY_CLUES.map((clue) => {
                  const found = displayClues.includes(clue.id);
                  return (
                    <div
                      key={clue.id}
                      className={`rounded border-2 p-2.5 ${
                        found
                          ? 'border-emerald-400/60 bg-emerald-950/25'
                          : 'border-slate-700/80 bg-slate-950/45 opacity-85'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-black text-amber-200">
                          {clue.index}. {found ? clue.title : '未查明物证'}
                        </span>
                        <div className="flex items-center gap-1 text-[10px]">
                          <span className="rounded border border-sky-400/50 bg-sky-950/60 px-1.5 py-0.5 text-sky-200">
                            {clue.roomLabel}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 font-black ${
                              found
                                ? 'border-emerald-400/70 bg-emerald-950/75 text-emerald-300'
                                : 'border-amber-400/60 bg-amber-950/65 text-amber-200'
                            }`}
                          >
                            {found ? '✓ 已核实' : '待勘查'}
                          </span>
                        </div>
                      </div>
                      {found ? (
                        <>
                          <p className="mt-1.5 leading-relaxed text-slate-100">{clue.summary}</p>
                          <p className="mt-1.5 rounded border border-amber-400/40 bg-amber-950/35 px-2 py-1 text-[11px] font-bold text-amber-200">
                            推理笔录：{clue.deductionNote}
                          </p>
                        </>
                      ) : (
                        <p className="mt-1 text-slate-400">
                          前往「{clue.roomLabel}」并善用昼夜天球仪（白昼/星夜）即可收录。
                        </p>
                      )}
                    </div>
                  );
                })
              : OBSERVATORY_TESTIMONIES.map((t) => {
                  const heard = displayTestimonies.includes(t.id);
                  return (
                    <div
                      key={t.id}
                      className={`rounded border-2 p-2.5 ${
                        heard
                          ? 'border-emerald-400/60 bg-emerald-950/25'
                          : 'border-slate-700/80 bg-slate-950/45 opacity-85'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-amber-200">
                          {t.name} · {t.role}
                        </span>
                        <span className="rounded border border-sky-400/50 bg-sky-950/60 px-1.5 py-0.5 text-[10px] text-sky-200">
                          {t.roomLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-300">{t.bio}</p>
                      {heard ? (
                        <p className="mt-1.5 rounded border border-sky-400/40 bg-sky-950/40 px-2 py-1 text-[11px] text-sky-100">
                          供词：{t.testimony}
                        </p>
                      ) : (
                        <p className="mt-1 text-[11px] text-slate-400">
                          在「{t.roomLabel}」与其交谈即可记录证词。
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

  // ---- Reusable Full-Screen Dramatic DEAD END Overlay ----
  const renderDeathModal = () => {
    if (!activeDeathId) return null;
    const def = OBSERVATORY_DEATH_DEFS[activeDeathId];
    return (
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={def.title}
        style={{
          backgroundColor: /^#[0-9a-fA-F]{6}$/.test(def.bgHex) ? `${def.bgHex}f2` : def.bgHex,
        }}
        className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center text-rose-50"
      >
        <div
          style={{ borderColor: def.accentHex }}
          className="flex max-h-full w-full max-w-lg flex-col overflow-y-auto border-2 bg-[#0d0812]/95 p-4 text-center shadow-[0_0_50px_rgba(0,0,0,0.9)] sm:p-5"
        >
          <div className="mx-auto mb-2 inline-flex items-center gap-1.5 rounded border border-rose-500/70 bg-rose-950/80 px-2.5 py-0.5 font-mono text-[11px] font-black tracking-widest text-rose-200">
            <PixelUiIcon name="skull" size={13} />
            <span>{def.code}</span>
          </div>
          <h2 className="text-lg font-black tracking-wide text-amber-200 sm:text-xl">
            {def.title}
          </h2>
          <p className="mt-1 text-xs font-bold text-rose-300">{def.subtitle}</p>
          <div className="my-3 rounded border border-rose-500/40 bg-black/55 p-3 text-left text-xs leading-relaxed text-slate-100 sm:text-[13px]">
            {def.epitaph}
          </div>
          <div className="mb-4 rounded border border-amber-400/50 bg-amber-950/40 px-3 py-2 text-left text-[11px] font-bold text-amber-200">
            生存提示：{def.hint}
          </div>
          <button
            type="button"
            onClick={handleRecoverFromDeath}
            className="px-btn px-btn-accent mx-auto !min-h-[38px] !px-5 !py-2 !text-xs font-black"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>回到存档点</span>
          </button>
        </div>
      </div>
    );
  };

  // ============================================================================
  // RENDER: LOBBY PHASE
  // ============================================================================
  if (phase === 'lobby') {
    const savedAct = computeObservatoryAct(save.discoveredClues, save.completedMinigames);
    const hasInProgress =
      (save.discoveredClues.length > 0 || save.completedMinigames.length > 0) && !save.cleared;

    return (
      <div
        ref={rootRef}
        data-px-theme="manor"
        className="safe-modal-pad game-no-select relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#081024] via-[#131d3a] to-[#0b1020] text-amber-50"
      >
        <KoiParticleOverlay ref={koiRef} />

        <div
          data-no-fullscreen="true"
          data-gamepad-scope="modal"
          className="px-modal flex max-h-full w-full max-w-2xl flex-col overflow-hidden border-2 border-amber-400/75 bg-[#0e1528]"
        >
          <div className="px-modal-head flex flex-nowrap items-center justify-between gap-2 border-b-2 border-amber-400/35 px-3 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={handleExitObservatory}
                className="px-btn shrink-0 !min-h-[30px]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>返回</span>
              </button>
              <h1 className="truncate text-sm font-black tracking-wide sm:text-lg">
                《{OBSERVATORY_LOBBY_META.title}》
              </h1>
              {save.cleared && (
                <span className="px-plate inline-flex shrink-0 items-center gap-1 !py-0.5 !text-[10px] text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  <span>已重启</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 sm:p-4">
            {/* Hero Title Banner */}
            <div className="relative mb-3 overflow-hidden rounded border-2 border-amber-400/55 bg-gradient-to-r from-[#0c1a3a] via-[#1d2d59] to-[#3b2517] p-3.5 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="inline-flex items-center gap-1.5 rounded bg-amber-400/20 px-2 py-0.5 text-[10px] font-black text-amber-200">
                    <Sun className="h-3 w-3" />
                    <span>04:04 冻结云海</span>
                    <Moon className="h-3 w-3 text-sky-300" />
                  </div>
                  <p className="mt-1.5 text-xs font-bold text-sky-200 sm:text-sm">
                    {OBSERVATORY_LOBBY_META.subtitle}
                  </p>
                </div>
                <span className="rounded border border-amber-300/70 bg-amber-950/70 px-2.5 py-1 text-[11px] font-black text-amber-200">
                  首通 +{OBSERVATORY_FIRST_CLEAR_REWARD} 蜜罐币
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {OBSERVATORY_LOBBY_META.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded border border-sky-400/40 bg-[#081024]/75 px-2 py-0.5 text-[10px] font-bold text-sky-100"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            <div className="px-card p-3 text-xs leading-relaxed sm:text-[13px]">
              <p>{OBSERVATORY_LOBBY_META.premise}</p>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => startInvestigation(!hasInProgress)}
                className="px-btn px-btn-accent !min-h-[40px] !py-2 !text-sm font-black"
              >
                <Compass className="h-4 w-4" />
                <span>
                  {hasInProgress
                    ? `继续第 ${savedAct}/4 幕调查`
                    : save.cleared
                      ? '重温云钟天文馆'
                      : '登上云桥 · 开始调查'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setNotebookTab('clues');
                  setShowNotebook(true);
                }}
                className="px-btn !min-h-[40px] !py-2 !text-xs"
              >
                <BookOpen className="h-4 w-4" />
                <span>调查卷宗（{save.discoveredClues.length}/6 线索）</span>
              </button>
            </div>

            <details className="px-card mt-3 overflow-hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-xs font-bold text-sky-200">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-amber-300" />
                  <span>驻馆成员与 5 处高空舱室一览（点击展开）</span>
                </span>
                <span>▾</span>
              </summary>
              <div className="space-y-2.5 border-t border-amber-400/20 p-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {OBSERVATORY_TESTIMONIES.map((m) => (
                    <div
                      key={m.id}
                      className="rounded border border-slate-700/80 bg-[#090f20] px-2.5 py-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-black text-amber-200">{m.name}</span>
                        <span className="text-[10px] text-sky-300">{m.role}</span>
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-slate-300">{m.bio}</p>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                  {OBSERVATORY_ROOM_ORDER.map((rid) => {
                    const r = OBSERVATORY_ROOMS[rid];
                    return (
                      <div
                        key={rid}
                        className="rounded border border-slate-700/80 bg-[#090f20] px-2 py-1.5 text-center"
                      >
                        <div className="text-[10px] font-bold text-amber-300">{r.floorTag}</div>
                        <div className="truncate text-xs font-bold">{r.name}</div>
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
  // RENDER: TRUE ENDING PHASE
  // ============================================================================
  if (phase === 'ending') {
    return (
      <div
        ref={rootRef}
        data-px-theme="manor"
        className="safe-modal-pad game-no-select relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#172554] via-[#2e2740] to-[#111827] text-amber-50"
      >
        <KoiParticleOverlay ref={koiRef} />

        <div
          data-no-fullscreen="true"
          data-gamepad-scope="modal"
          className="px-modal flex max-h-full w-full max-w-2xl flex-col overflow-hidden border-2 border-amber-400/80 bg-[#11182c]"
        >
          <div className="px-modal-head flex flex-nowrap items-center justify-between gap-2 border-b-2 border-amber-400/35 px-3 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={handleExitObservatory}
                className="px-btn shrink-0 !min-h-[30px]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>返回</span>
              </button>
              <h2 className="truncate text-sm font-black sm:text-lg">
                {OBSERVATORY_ENDING_META.title}
              </h2>
              <span className="px-plate inline-flex shrink-0 items-center gap-1 !py-0.5 !text-[10px] text-amber-200">
                <Sparkles className="h-3 w-3" />
                <span>{OBSERVATORY_ENDING_META.badge}</span>
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 sm:p-4">
            <div className="px-card space-y-2 p-3 text-xs leading-relaxed sm:text-sm">
              <p className="text-xs font-black text-amber-300">
                {OBSERVATORY_ENDING_META.subtitle}
              </p>
              {OBSERVATORY_ENDING_META.epilogue.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2">
              <div className="px-card p-2 text-center">
                <div className="text-[10px] text-slate-300">核心线索</div>
                <div className="text-sm font-black text-emerald-300">6 / 6 查明</div>
              </div>
              <div className="px-card p-2 text-center">
                <div className="text-[10px] text-slate-300">天文机关</div>
                <div className="text-sm font-black text-sky-300">2 / 2 校准</div>
              </div>
              <div className="px-card p-2 text-center">
                <div className="text-[10px] text-slate-300">
                  {earnedFirstClearCoins > 0 ? '首通奖励入账' : '已领首通奖励'}
                </div>
                <div className="text-sm font-black text-amber-300">
                  {earnedFirstClearCoins > 0
                    ? `+${earnedFirstClearCoins} 蜜罐币`
                    : `${OBSERVATORY_FIRST_CLEAR_REWARD} 蜜罐币`}
                </div>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => startInvestigation(true)}
                className="px-btn !min-h-[38px] !py-2 !text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>重温停摆云钟剧场</span>
              </button>
              <button
                type="button"
                onClick={handleExitObservatory}
                className="px-btn px-btn-accent !min-h-[38px] !py-2 !text-xs font-black"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>返回小镇</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // RENDER: PLAYING PHASE (1280×720, 568×320, 375×460 Responsive Fortress)
  // ============================================================================
  const resolvedSpeakerName =
    currentBeat?.speakerId === 'player' ? playerDisplayName : (currentBeat?.speakerName ?? '');
  const isNarratorBeat = currentBeat?.speakerId === 'narrator';
  const typedText = fullBeatText.slice(0, typedChars);

  const rawBubbleLeftPct = bubbleAnchor ? (bubbleAnchor.x / OBS_W) * 100 : 50;
  const bubbleLeftPct = Math.max(24, Math.min(76, rawBubbleLeftPct));
  const rawBubbleBottomPct = bubbleAnchor
    ? ((OBS_H - bubbleAnchor.y) / OBS_H) * 100 + 6
    : 36;
  const bubbleBottomPct = Math.min(64, Math.max(22, rawBubbleBottomPct));

  const nearbyHotspot = nearbyHotspotId
    ? (currentRoom.hotspots.find((h) => h.id === nearbyHotspotId) ?? null)
    : null;
  const leftExit = currentRoom.exits.find((e) => e.side === 'left') ?? null;
  const rightExit = currentRoom.exits.find((e) => e.side === 'right') ?? null;

  return (
    <div
      ref={rootRef}
      data-px-theme="manor"
      className="game-no-select relative flex h-full w-full flex-col overflow-hidden bg-[#060916] text-amber-50"
    >
      <KoiParticleOverlay ref={koiRef} />

      {/* DESKTOP / TABLET TOP HUD (Hidden on narrow mobile / short landscape where compact pill HUD activates) */}
      <header className="px-stage-header z-40 flex shrink-0 flex-nowrap items-center justify-between gap-1.5 border-b-2 border-amber-400/35 bg-[#0c1326] px-2.5 py-1.5 text-[11px] [@media(max-height:480px)]:py-1 max-md:hidden [@media(max-height:540px)]:hidden">
        {/* Left: Exit + Act Plate + Signature Day/Starlight Dial */}
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (finaleTimerRef.current !== null || liveRef.current.dawnAnimating) return;
              setExitConfirmOpen(true);
            }}
            className="px-btn shrink-0 !min-h-[28px]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>返回</span>
          </button>

          <button
            type="button"
            onClick={() => setShowNotebook(true)}
            className="px-plate min-w-0 shrink cursor-pointer hover:brightness-110"
            title="打开调查卷宗 (Tab)"
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span className="truncate">{currentActMeta.badge}</span>
          </button>

          {/* Signature Live Sky Dial Toggle */}
          <button
            type="button"
            disabled={stageMode === 'cutscene' || liveRef.current.dawnAnimating}
            onClick={() => handleToggleSkyMode()}
            title="拨动昼夜天球仪：切换白昼云海与星夜观测 (快捷键 T)"
            className={`px-btn shrink-0 !min-h-[28px] !px-2.5 font-black disabled:opacity-60 ${
              skyMode === 'starlight'
                ? '!border-sky-400 !bg-indigo-950 !text-sky-200'
                : '!border-amber-400 !bg-amber-900/80 !text-amber-100'
            }`}
          >
            {skyMode === 'starlight' ? (
              <>
                <Moon className="h-3.5 w-3.5 text-sky-300" />
                <span>星夜观测 ✦</span>
              </>
            ) : (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-300" />
                <span>白昼云海 ☀</span>
              </>
            )}
          </button>
        </div>

        {/* Center: 5-Room Quick Switcher */}
        <div className="hidden shrink-0 items-center gap-1 xl:flex">
          {OBSERVATORY_ROOM_ORDER.map((rid) => {
            const r = OBSERVATORY_ROOMS[rid];
            const active = rid === roomId;
            return (
              <button
                key={rid}
                type="button"
                disabled={stageMode === 'cutscene'}
                onClick={() => enterRoom(rid)}
                className={`px-btn !min-h-[24px] !px-2 !py-0.5 !text-[10px] ${
                  active ? 'px-btn-accent' : ''
                } disabled:opacity-60`}
              >
                <span>{r.name}</span>
              </button>
            );
          })}
        </div>

        {/* Right: Hint, Notebook, Backlog, Mute */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleRequestHint}
            className="px-btn px-btn-accent !min-h-[28px]"
            title="解谜提示 (H)"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>提示</span>
          </button>
          <button
            type="button"
            onClick={() => setShowNotebook(true)}
            className="px-btn !min-h-[28px]"
            title="调查卷宗 (Tab)"
          >
            <ScrollText className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">手账</span>
          </button>
          <StoryBacklogTriggerButton
            count={backlog.count}
            onClick={() => setShowBacklog(true)}
            variant="mystery"
          />
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? '开启声音' : '静音'}
            className="px-btn !min-h-[28px] !px-2"
          >
            {muted ? (
              <VolumeX className="h-3.5 w-3.5 text-rose-300" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </header>

      {/* NARRATIVE CUE STRIP (Desktop) */}
      <div className="shrink-0 border-b border-amber-400/25 bg-[#090f20] px-3 py-1 text-center text-[11px] font-bold text-amber-100 max-md:hidden [@media(max-height:540px)]:hidden">
        {stageMode === 'cutscene'
          ? `${currentActMeta.badge} · 剧情演出中（点击画面或按 Space 继续）`
          : canLaunchFinale
            ? '✦ 齿轮调频与星穹折射已就绪！前往最右侧「星台云巅」开启气闸暗舱重启云钟！'
            : `下一步指引：${currentActMeta.cue}`}
      </div>

      {/* COMPACT MOBILE / SHORT-LANDSCAPE FLOATING TOP BAR (568×320 & 375×460) */}
      {!modalOpen && (
        <div className="pointer-events-none fixed top-[max(0.35rem,var(--safe-top))] right-[max(0.4rem,var(--safe-right))] left-[max(0.4rem,var(--safe-left))] z-40 hidden items-center justify-between gap-1 max-md:flex [@media(max-height:540px)]:flex">
          <div className="pointer-events-auto flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                if (finaleTimerRef.current !== null || liveRef.current.dawnAnimating) return;
                setExitConfirmOpen(true);
              }}
              className="px-btn !min-h-[28px] !px-2 !py-0.5 !text-[10px]"
            >
              <ArrowLeft className="h-3 w-3" />
              <span>返回</span>
            </button>
            <span className="rounded border border-amber-400/50 bg-[#0b1224]/90 px-2 py-1 text-[10px] font-black text-amber-100">
              {currentRoom.name}
            </span>
          </div>

          <div className="pointer-events-auto flex items-center gap-1">
            {/* Compact Live Sky Dial Toggle */}
            <button
              type="button"
              disabled={stageMode === 'cutscene' || liveRef.current.dawnAnimating}
              onClick={() => handleToggleSkyMode()}
              className={`px-btn !min-h-[28px] !px-2 !py-0.5 !text-[10px] font-black disabled:opacity-60 ${
                skyMode === 'starlight'
                  ? '!border-sky-400 !bg-indigo-950/95 !text-sky-200'
                  : '!border-amber-400 !bg-amber-900/95 !text-amber-100'
              }`}
            >
              {skyMode === 'starlight' ? '星夜 ✦' : '白昼 ☀'}
            </button>
            <button
              type="button"
              aria-label="打开调查卷宗"
              title="打开调查卷宗"
              onClick={() => setShowNotebook(true)}
              className="px-btn !min-h-[28px] !px-2 !py-0.5 !text-[10px]"
            >
              <BookOpen className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="更多菜单"
              className="px-btn !min-h-[28px] !px-2 !py-0.5 !text-[10px]"
            >
              <Menu className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}

      {/* MAIN 16:9 PIXEL OBSERVATORY STAGE */}
      <main className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#050814] px-2 py-1.5 max-md:p-0 [@media(max-height:540px)_and_(orientation:landscape)]:p-0 max-md:portrait:flex-col max-md:portrait:justify-start max-md:portrait:gap-2 max-md:portrait:px-2 max-md:portrait:pt-[calc(max(0.45rem,var(--safe-top))+2.3rem)] max-md:portrait:pb-[calc(max(0.5rem,var(--safe-bottom))+0.4rem)]">
        <div className="relative flex h-full w-full items-center justify-center [container-type:size] max-md:portrait:[container-type:normal] max-md:portrait:h-auto max-md:portrait:shrink-0">
          <div className="relative aspect-video h-[min(100cqh,calc(100cqw*9/16))] max-h-full w-[min(100cqw,calc(100cqh*16/9))] max-w-full overflow-hidden border-2 border-amber-400/50 bg-[#081022] shadow-[0_0_36px_rgba(0,0,0,0.85)] [container-type:size] max-md:border-0 [@media(max-height:540px)_and_(orientation:landscape)]:border-0 max-md:portrait:[container-type:inline-size] max-md:portrait:h-auto max-md:portrait:w-full max-md:portrait:border-2">
            <canvas
              ref={canvasRef}
              width={OBS_W * 2}
              height={OBS_H * 2}
              onMouseMove={handleCanvasMouseMove}
              onMouseLeave={() => {
                liveRef.current.hoveredHotspotId = null;
              }}
              onClick={handleCanvasClick}
              onContextMenu={(e) => e.preventDefault()}
              className="pixel-art h-full w-full cursor-pointer"
            />

            {/* Toast Pill */}
            {toast && (
              <div
                className={`pointer-events-none absolute left-1/2 z-30 max-w-[90cqw] -translate-x-1/2 border-2 px-3 py-1 text-center text-[11px] font-black shadow-[3px_3px_0_0_rgba(6,5,12,0.85)] ${
                  stageMode === 'cutscene' && currentBeat && (isNarratorBeat || !bubbleAnchor)
                    ? 'bottom-3 max-md:portrait:bottom-auto max-md:portrait:top-2'
                    : 'top-[max(8%,30px)] max-md:top-9 [@media(max-height:540px)_and_(orientation:landscape)]:top-9 max-md:portrait:top-2'
                } ${
                  toast.tone === 'unlock'
                    ? 'border-emerald-400 bg-emerald-950/95 text-emerald-100'
                    : toast.tone === 'clue'
                      ? 'border-amber-400 bg-amber-950/95 text-amber-100'
                      : 'border-sky-400 bg-[#0a1328]/95 text-sky-100'
                }`}
              >
                {toast.text}
              </div>
            )}

            {/* Floating Speech Bubble (Desktop & Landscape; hidden on Portrait where Docked VN Deck displays below!) */}
            <div
              className="pointer-events-none absolute inset-0 z-20"
              style={{ containerType: 'size' }}
            >
              {stageMode === 'cutscene' && currentBeat && (
                <div
                  onClick={advanceBeat}
                  className="pointer-events-auto absolute z-20 cursor-pointer transition-all duration-150 max-md:portrait:hidden"
                  style={
                    isNarratorBeat || !bubbleAnchor
                      ? {
                          left: '50%',
                          top: 'max(9.5%, 42px)',
                          transform: 'translateX(-50%)',
                          width: 'min(420px, 84cqw)',
                        }
                      : {
                          left: `${bubbleLeftPct}%`,
                          bottom: `${bubbleBottomPct}%`,
                          transform: `translateX(-${bubbleLeftPct}%)`,
                          maxWidth: 'min(340px, 66cqw)',
                          minWidth: 'min(168px, 38cqw)',
                        }
                  }
                >
                  <div
                    className={`no-scrollbar max-h-[62cqh] overflow-y-auto border-2 px-2.5 py-1.5 shadow-[4px_4px_0_0_rgba(6,5,12,0.85)] ${
                      isNarratorBeat
                        ? 'border-sky-400/75 bg-[#0e1730]/96 text-sky-100'
                        : 'border-[#593318] bg-[#fffbeb]/98 text-[#29170a]'
                    }`}
                    style={{
                      fontSize: 'clamp(10px, 1.85cqw, 12.5px)',
                      lineHeight: 1.4,
                    }}
                  >
                    <div className="flex items-start gap-2">
                      <StorySpeakerPortrait
                        speakerId={resolveObservatoryBeatPortraitId(currentBeat, character.species)}
                        speakerName={resolvedSpeakerName}
                        dialogueText={fullBeatText}
                        typedLength={typedChars}
                        isNarrator={isNarratorBeat}
                        size="xs"
                        tone={isNarratorBeat ? 'sky' : 'wood'}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="mb-0.5 flex items-center justify-between gap-1.5">
                          <span
                            className={`truncate rounded px-1.5 py-0.5 text-[0.85em] font-black ${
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
                        <p className="min-h-[2.4em] font-bold break-words whitespace-pre-wrap">
                          {typedText}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* DOCKED PORTRAIT VISUAL-NOVEL DECK (375×460 & Mobile Portrait) */}
        <div className="hidden min-h-0 w-full flex-1 flex-col max-md:portrait:flex">
          {stageMode === 'cutscene' && currentBeat ? (
            <div
              onClick={advanceBeat}
              className="flex min-h-0 flex-1 cursor-pointer flex-col justify-between border-2 border-sky-400/75 bg-[#0d1428]/96 p-2.5 text-amber-50 shadow-[4px_4px_0_0_rgba(6,5,12,0.85)]"
            >
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-sky-400/25 pb-1.5">
                <div className="flex min-w-0 items-center gap-2">
                  <StorySpeakerPortrait
                    speakerId={resolveObservatoryBeatPortraitId(currentBeat, character.species)}
                    speakerName={resolvedSpeakerName}
                    dialogueText={fullBeatText}
                    typedLength={typedChars}
                    isNarrator={isNarratorBeat}
                    size="xs"
                    tone={isNarratorBeat ? 'sky' : 'amber'}
                  />
                  <span className="truncate rounded bg-[#3d2210] px-2 py-0.5 text-xs font-black text-[#fef08a]">
                    {resolvedSpeakerName}
                  </span>
                </div>
                <span className="font-mono text-[10px] text-sky-200/75">
                  {beatIndex + 1}/{Math.max(1, activeBeats.length)}
                </span>
              </div>
              <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto py-1.5">
                <p className="text-xs leading-relaxed font-bold break-words whitespace-pre-wrap">
                  {typedText}
                </p>
              </div>
              <div className="flex shrink-0 items-center justify-between gap-2 border-t border-sky-400/25 pt-1.5">
                <span className="text-[10px] text-sky-200/70">轻触继续剧情</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    advanceBeat();
                  }}
                  className="px-btn px-btn-accent !min-h-[28px] !px-3 !py-1 !text-xs"
                >
                  {isTypewriterDone ? '继续 ▼' : '显示全文'}
                </button>
              </div>
            </div>
          ) : (
            <div className="no-scrollbar flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto border-2 border-amber-400/45 bg-[#0c1326]/95 p-2.5 text-xs">
              <div className="flex items-center justify-between gap-1">
                <span className="truncate font-black text-amber-200">
                  {currentActMeta.badge}
                </span>
                <span className="shrink-0 text-[10px] text-sky-300">
                  线索 {sessionClues.length}/6
                </span>
              </div>
              <p className="text-[11px] leading-snug text-amber-100/90">{currentActMeta.cue}</p>
              <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
                {leftExit && (
                  <button
                    type="button"
                    onClick={() => enterRoom(leftExit.targetRoom, { fromSide: 'left' })}
                    className="px-btn !min-h-[30px] !px-2.5 !py-1 !text-[11px]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>{leftExit.label}</span>
                  </button>
                )}
                {nearbyHotspot && (
                  <button
                    type="button"
                    onClick={() => startHotspotInteraction(nearbyHotspot)}
                    className="px-btn px-btn-accent !min-h-[30px] !px-2.5 !py-1 !text-[11px]"
                  >
                    <span>查验：{nearbyHotspot.label}</span>
                  </button>
                )}
                {rightExit && (
                  <button
                    type="button"
                    onClick={() => enterRoom(rightExit.targetRoom, { fromSide: 'right' })}
                    className="px-btn !min-h-[30px] !px-2.5 !py-1 !text-[11px]"
                  >
                    <span>{rightExit.label}</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* DESKTOP FOOTER CONTROLS BAR */}
      <footer className="px-stage-header z-20 flex shrink-0 items-center justify-between gap-2 border-t-2 border-amber-400/35 bg-[#0c1326] px-3 py-1.5 text-xs [@media(max-height:480px)]:py-1 max-md:hidden [@media(max-height:540px)]:hidden">
        <div className="flex items-center gap-1.5">
          {leftExit && (
            <button
              type="button"
              disabled={stageMode === 'cutscene'}
              onClick={() => enterRoom(leftExit.targetRoom, { fromSide: 'left' })}
              className="px-btn !min-h-[28px] !px-2.5 !text-xs"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>{leftExit.label}</span>
            </button>
          )}
          {rightExit && (
            <button
              type="button"
              disabled={stageMode === 'cutscene'}
              onClick={() => enterRoom(rightExit.targetRoom, { fromSide: 'right' })}
              className="px-btn !min-h-[28px] !px-2.5 !text-xs"
            >
              <span>{rightExit.label}</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="truncate text-[11px] font-bold text-sky-200/85">
          {nearbyHotspot
            ? `靠近「${nearbyHotspot.label}」· 按 E 或点击互动`
            : `${currentRoom.fullTitle} · A/D 移动 · T 切换昼夜天球仪 · Tab 卷宗`}
        </div>

        <div className="flex items-center gap-1.5">
          {nearbyHotspot && stageMode === 'explore' && (
            <button
              type="button"
              onClick={() => startHotspotInteraction(nearbyHotspot)}
              className="px-btn px-btn-accent !min-h-[28px] !px-3 !text-xs font-black"
            >
              <span>查验 {nearbyHotspot.label}</span>
            </button>
          )}
          {canLaunchFinale && roomId === 'star_terrace' && stageMode === 'explore' && (
            <button
              type="button"
              onClick={() => {
                const hatch = OBSERVATORY_ROOMS.star_terrace.hotspots[0];
                if (hatch) startHotspotInteraction(hatch);
              }}
              className="px-btn px-btn-accent !min-h-[28px] !px-3 !text-xs font-black"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>开启气闸 · 重启云钟</span>
            </button>
          )}
        </div>
      </footer>

      {/* SHORT-LANDSCAPE TOUCH ACTION BAR (568×320) */}
      {stageMode === 'explore' && !modalOpen && (
        <div className="pointer-events-none fixed right-[max(0.45rem,var(--safe-right))] bottom-[max(0.45rem,var(--safe-bottom))] left-[max(0.45rem,var(--safe-left))] z-30 hidden items-end justify-between gap-2 [@media(max-height:540px)_and_(orientation:landscape)]:flex">
          <div className="pointer-events-auto flex items-center gap-1">
            <button
              type="button"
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
              className="px-btn !h-8 !w-8 !p-0 touch-none select-none"
              aria-label="向左走"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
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
              className="px-btn !h-8 !w-8 !p-0 touch-none select-none"
              aria-label="向右走"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <div className="pointer-events-auto flex items-center gap-1">
            {nearbyHotspot && (
              <button
                type="button"
                onClick={() => startHotspotInteraction(nearbyHotspot)}
                className="px-btn px-btn-accent !h-8 !px-2.5 !text-[10px]"
              >
                查验
              </button>
            )}
            {leftExit && (
              <button
                type="button"
                onClick={() => enterRoom(leftExit.targetRoom, { fromSide: 'left' })}
                className="px-btn !h-8 !px-2 !text-[10px]"
              >
                ◀ {leftExit.label}
              </button>
            )}
            {rightExit && (
              <button
                type="button"
                onClick={() => enterRoom(rightExit.targetRoom, { fromSide: 'right' })}
                className="px-btn !h-8 !px-2 !text-[10px]"
              >
                {rightExit.label} ▶
              </button>
            )}
          </div>
        </div>
      )}

      {/* MOBILE DRAWER MENU */}
      {mobileMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="天文馆快捷菜单"
          className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/75"
        >
          <div className="px-modal flex max-h-full w-full max-w-xs flex-col overflow-hidden border-2 border-amber-400/70 bg-[#0d1428] p-3">
            <div className="mb-2 flex items-center justify-between border-b border-amber-400/25 pb-2">
              <span className="text-xs font-black text-amber-200">天文馆快捷操作</span>
              <button
                type="button"
                aria-label="关闭快捷菜单"
                title="关闭快捷菜单"
                onClick={() => setMobileMenuOpen(false)}
                className="px-btn !min-h-[26px] !px-2 !py-0.5"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex flex-col gap-1.5 overflow-y-auto text-xs">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleRequestHint();
                }}
                className="px-btn px-btn-accent !justify-start"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>获取解谜提示</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowBacklog(true);
                }}
                className="px-btn !justify-start"
              >
                <ScrollText className="h-3.5 w-3.5" />
                <span>剧情回放 ({backlog.count})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowHints((v) => !v);
                }}
                className="px-btn !justify-between"
              >
                <span>物证高亮框</span>
                <span>{showHints ? '开' : '关'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleToggleMute();
                }}
                className="px-btn !justify-start"
              >
                {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                <span>{muted ? '开启声音' : '静音'}</span>
              </button>
              <div className="border-t border-amber-400/20 pt-1.5">
                <div className="mb-1 text-[10px] font-bold text-slate-400">快速跳转舱室</div>
                <div className="grid grid-cols-2 gap-1">
                  {OBSERVATORY_ROOM_ORDER.map((rid) => (
                    <button
                      key={rid}
                      type="button"
                      disabled={stageMode === 'cutscene'}
                      onClick={() => {
                        setMobileMenuOpen(false);
                        enterRoom(rid);
                      }}
                      className={`px-btn !min-h-[28px] !px-2 !text-[10px] ${
                        rid === roomId ? 'px-btn-accent' : ''
                      }`}
                    >
                      {OBSERVATORY_ROOMS[rid].name}
                    </button>
                  ))}
                </div>
              </div>
              <div className="border-t border-amber-400/20 pt-1.5 text-[10px] text-slate-400">
                禁忌死局收录：{save.discoveredDeaths.length}/{OBSERVATORY_DEATH_IDS.length}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TABOO TRAP CONFIRMATION PROMPT */}
      {trapConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="危险禁忌确认"
          className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/78"
        >
          <div className="px-modal flex max-h-full w-full max-w-md flex-col overflow-y-auto border-2 border-rose-500/80 bg-[#140a14] p-4 text-rose-50">
            <h3 className="text-sm font-black text-rose-300">
              {trapConfirm === 'pendulum_abyss'
                ? '⚠ 悬空配重深井（未制动高压区）'
                : '⚠ 未装滤片的逆蚀警告副镜'}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-200">
              {trapConfirm === 'pendulum_abyss'
                ? '深井下方的千斤铜锤正死死卡在 04:04 临界齿尖，红黄警戒带剧烈颤动。你确定要冒险探身下去拉动配重链吗？'
                : '黄铜副镜筒内正闪烁着刺眼的冰蓝逆蚀强光，旁边的警告牌写着「未完成四镜偏折前严禁裸眼直视」。你要凑近看吗？'}
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() =>
                  triggerTabooDeath(
                    trapConfirm === 'pendulum_abyss'
                      ? 'cloud_pendulum_abyss'
                      : 'cloud_eclipse_gaze'
                  )
                }
                className="px-btn !min-h-[36px] !border-rose-500 !bg-rose-950/90 !text-xs !text-rose-200"
              >
                1. 冒险触碰（危险）
              </button>
              <button
                type="button"
                onClick={() => setTrapConfirm(null)}
                className="px-btn px-btn-accent !min-h-[36px] !text-xs font-black"
              >
                2. 冷静收手后退
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EXIT CONFIRMATION MODAL */}
      {exitConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="退出云钟天文馆确认"
          className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/75"
        >
          <div className="px-modal flex max-h-full w-full max-w-sm flex-col overflow-y-auto border-2 border-amber-400/75 bg-[#0e1528] p-4 text-amber-50">
            <h3 className="text-sm font-black text-amber-200">暂时离开云钟天文馆？</h3>
            <p className="mt-1.5 text-xs text-slate-300">
              当前已核实的线索与机关进度已自动保存，随时可以从大厅继续调查。
            </p>
            <div className="mt-3 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setExitConfirmOpen(false)}
                className="px-btn !min-h-[34px] !text-xs"
              >
                继续调查
              </button>
              <button
                type="button"
                onClick={handleConfirmReturnToLobby}
                className="px-btn !min-h-[34px] !text-xs"
              >
                回大厅
              </button>
              <button
                type="button"
                onClick={() => {
                  setExitConfirmOpen(false);
                  handleExitObservatory();
                }}
                className="px-btn px-btn-accent !min-h-[34px] !text-xs font-black"
              >
                返回小镇
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EMBEDDED BESPOKE MINIGAMES */}
      {activeMinigame === 'clock_gear_sync' && (
        <ClockGearSyncModal
          muted={muted}
          onSolve={() => handleMinigameSolved('clock_gear_sync')}
          onClose={() => setActiveMinigame(null)}
        />
      )}
      {activeMinigame === 'star_prism_align' && (
        <StarPrismAlignModal
          muted={muted}
          onSolve={() => handleMinigameSolved('star_prism_align')}
          onClose={() => setActiveMinigame(null)}
        />
      )}

      {/* NOTEBOOK, BACKLOG & DEAD END MODALS */}
      {renderNotebookModal()}
      <StoryBacklogModal
        open={showBacklog}
        onClose={() => setShowBacklog(false)}
        entries={backlog.entries}
        title="云钟天文馆 · 对话回放"
        theme="mystery"
      />
      {renderDeathModal()}
    </div>
  );
};

export default CloudObservatoryGame;
