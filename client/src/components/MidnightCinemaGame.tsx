import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  Film,
  Lock,
  MessageCircle,
  RotateCcw,
  ScrollText,
  Sliders,
  Sparkles,
  Users,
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
import { PixelUiIcon } from './PixelUiIcons';
import {
  StoryBacklogModal,
  StoryBacklogTriggerButton,
  useStoryBacklog,
} from './StoryBacklogModal';
import {
  CINEMA_ACTS,
  CINEMA_CLUES,
  CINEMA_DEAD_ENDS,
  CINEMA_ENDING_META,
  CINEMA_FILTERS,
  CINEMA_FILTER_ORDER,
  CINEMA_FINALE_BEATS,
  CINEMA_INTRO_BEATS,
  CINEMA_LOBBY_META,
  CINEMA_ROOMS,
  CINEMA_ROOM_ORDER,
  CINEMA_TESTIMONIES,
  MIDNIGHT_CINEMA_FIRST_CLEAR_REWARD,
  PRISM_SYNC_SUCCESS_BEATS,
  REEL_SPLICE_SUCCESS_BEATS,
  computeCinemaAct,
  loadMidnightCinemaSave,
  recordMidnightCinemaClear,
  recordMidnightCinemaClue,
  recordMidnightCinemaDeadEnd,
  recordMidnightCinemaMinigame,
  recordMidnightCinemaTestimony,
  trySaveMidnightCinemaSave,
  type CinemaDeadEndId,
  type CinemaFilterId,
  type CinemaHotspotDef,
  type CinemaMinigameId,
  type CinemaRoomDef,
  type CinemaRoomId,
  type CinemaSfxCue,
  type CinemaStoryBeat,
  type MidnightCinemaSave,
} from '../lib/midnightCinemaScript';
import {
  CINEMA_FLOOR_Y,
  CINEMA_H,
  CINEMA_W,
  disposeMidnightCinemaRendererCaches,
  getCinemaDoorRect,
  hitTestCinemaRect,
  renderMidnightCinemaRoom,
  type CinemaDoorIndicator,
  type CinemaRenderActor,
  type CinemaRenderHotspot,
  type CinemaRenderState,
} from '../lib/midnightCinemaRenderer';

export interface MidnightCinemaGameProps {
  character: CharacterConfig;
  onExit: () => void;
  onCleared?: () => void;
}

type GamePhase = 'lobby' | 'playing' | 'ending';
type StageMode = 'cutscene' | 'explore';
type CutsceneOrigin = 'intro' | 'hotspot' | 'minigame_win' | 'finale';

interface LiveActorState extends CinemaRenderActor {
  targetX: number;
  hopTimer: number;
  hopDuration: number;
}

interface LiveCinemaState {
  roomId: CinemaRoomId;
  filterId: CinemaFilterId;
  playerX: number;
  playerFacing: 'left' | 'right';
  playerWalking: boolean;
  playerHopTimer: number;
  playerHopDuration: number;
  walkTargetX: number | null;
  pendingHotspotId: string | null;
  pendingExitRoom: CinemaRoomId | null;
  pendingExitFromSide: 'left' | 'right' | null;
  keyLeft: boolean;
  keyRight: boolean;
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  actors: LiveActorState[];
  finaleProgress: number;
  finaleAnimating: boolean;
  filterFlashAlpha: number;
}

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'clue' | 'unlock' | 'error';
}

interface ReelFrameDef {
  readonly id: number; // chronological 0..4
  readonly code: string;
  readonly title: string;
  readonly era: string;
  readonly accent: string;
  readonly clue: string;
}

const REEL_FRAMES: readonly ReelFrameDef[] = [
  {
    id: 0,
    code: 'F-01',
    title: '午夜开场',
    era: '黑白默片',
    accent: '#e2e8f0',
    clue: '00:13 绒红售票大厅亮灯，默片先生举起第一卷母带。',
  },
  {
    id: 1,
    code: 'F-02',
    title: '街机坠影',
    era: '霓虹街机',
    accent: '#38bdf8',
    clue: '像素扫描线骤然裂开，第 13 排过道泛起品红网格。',
  },
  {
    id: 2,
    code: 'F-03',
    title: '绘本迷途',
    era: '童话绘本',
    accent: '#fbbf24',
    clue: '银幕长出金色藤蔓，老黑猫独自步入光束抢救残片。',
  },
  {
    id: 3,
    code: 'F-04',
    title: '三棱折射',
    era: '三色合映',
    accent: '#c084fc',
    clue: '碳弧放映机三色棱镜锁相，三条时间线重新同频。',
  },
  {
    id: 4,
    code: 'F-05',
    title: '银幕谢幕',
    era: '金色散场',
    accent: '#34d399',
    clue: '金色幕布徐徐拉开，老放映员微笑重返第 13 排。',
  },
];

const INITIAL_SCRAMBLED_REEL = [2, 4, 0, 3, 1];

interface PrismTrackDef {
  readonly id: CinemaFilterId;
  readonly label: string;
  readonly freqLabel: string;
  readonly targetPhase: number;
  readonly initialPhase: number;
  readonly color: string;
}

const PRISM_TRACKS: readonly PrismTrackDef[] = [
  {
    id: 'silent_bw',
    label: '黑白默片轨',
    freqLabel: '18fps',
    targetPhase: 24,
    initialPhase: 6,
    color: '#e2e8f0',
  },
  {
    id: 'retro_arcade',
    label: '霓虹街机轨',
    freqLabel: '60Hz',
    targetPhase: 60,
    initialPhase: 30,
    color: '#22d3ee',
  },
  {
    id: 'storybook',
    label: '童话绘本轨',
    freqLabel: '24fps',
    targetPhase: 12,
    initialPhase: 48,
    color: '#fbbf24',
  },
];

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

function buildActorsForRoom(room: CinemaRoomDef): LiveActorState[] {
  return room.cast.map((c) => ({
    id: c.id,
    name: c.name,
    roleTitle: c.roleTitle,
    spriteRole: c.spriteRole,
    x: c.x,
    y: c.y,
    targetX: c.x,
    facing: c.facing,
    visible: !c.hiddenInitially,
    speaking: false,
    hopOffset: 0,
    hopTimer: 0,
    hopDuration: 0.32,
    emote: c.emote,
  }));
}

function createRoomLiveState(
  room: CinemaRoomDef,
  filterId: CinemaFilterId,
  spawnX?: number,
  facing: 'left' | 'right' = 'right'
): LiveCinemaState {
  return {
    roomId: room.id,
    filterId,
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
    finaleProgress: 0,
    finaleAnimating: false,
    filterFlashAlpha: 0,
  };
}

function resolveCinemaPortraitId(speakerId: string, character: CharacterConfig): string {
  if (speakerId === 'player') {
    return resolvePlayerPortraitSpeakerId(character.species);
  }
  switch (speakerId) {
    case 'xiao_xia':
      return 'xiaoxia_cinema';
    case 'bingyan_mozhu':
      return 'mozhu_cinema';
    case 'ali':
      return 'ali_cinema';
    case 'mozhua':
      return 'mozhua_cinema';
    default:
      return speakerId;
  }
}

const SUSPECT_HS_TO_ACTOR_ID: Readonly<Record<string, string>> = {
  hs_talk_xiaoxia: 'xiao_xia',
  hs_talk_mozhu: 'bingyan_mozhu',
  hs_talk_ali: 'ali',
  hs_talk_mozhua: 'mozhua',
};

function resolveDoorDirection(
  currentRoomId: CinemaRoomId,
  targetRoomId: CinemaRoomId | null
): 'left' | 'right' | null {
  if (!targetRoomId || currentRoomId === targetRoomId) return null;
  const curIdx = CINEMA_ROOM_ORDER.indexOf(currentRoomId);
  const tgtIdx = CINEMA_ROOM_ORDER.indexOf(targetRoomId);
  if (curIdx < 0 || tgtIdx < 0 || curIdx === tgtIdx) return null;
  return tgtIdx > curIdx ? 'right' : 'left';
}

// ============================================================================
// Embedded Minigame #1: 35mm 胶片剪辑拼帧台 (`cinema_reel_splice`)
// ============================================================================

const ReelSpliceMinigameModal: React.FC<{
  onComplete: () => void;
  onCancel: () => void;
  muted: boolean;
}> = ({ onComplete, onCancel, muted }) => {
  const [order, setOrder] = useState<number[]>(() => [...INITIAL_SCRAMBLED_REEL]);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [solved, setSolved] = useState(false);

  const alignedCount = useMemo(
    () => order.reduce((acc, frameId, idx) => acc + (frameId === idx ? 1 : 0), 0),
    [order]
  );

  const isCorrect = alignedCount === REEL_FRAMES.length;

  const swapPositions = useCallback(
    (a: number, b: number) => {
      if (solved || a === b || a < 0 || b < 0 || a >= REEL_FRAMES.length || b >= REEL_FRAMES.length) {
        return;
      }
      if (!muted) horrorAudio.playButtonPress();
      setOrder((prev) => {
        const next = [...prev];
        const tmp = next[a]!;
        next[a] = next[b]!;
        next[b] = tmp;
        return next;
      });
      setSelectedIdx(null);
    },
    [muted, solved]
  );

  const handleCardClick = (idx: number) => {
    if (solved) return;
    if (selectedIdx === null) {
      if (!muted) horrorAudio.playButtonPress();
      setSelectedIdx(idx);
      return;
    }
    if (selectedIdx === idx) {
      setSelectedIdx(null);
      return;
    }
    swapPositions(selectedIdx, idx);
  };

  const completeTimerRef = useRef<number | null>(null);
  const submittedRef = useRef(false);
  useEffect(
    () => () => {
      if (completeTimerRef.current !== null) {
        window.clearTimeout(completeTimerRef.current);
        completeTimerRef.current = null;
      }
    },
    []
  );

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

  const handleLockSplice = () => {
    if (!isCorrect || solved || submittedRef.current) return;
    submittedRef.current = true;
    setSolved(true);
    if (!muted) {
      horrorAudio.playLockUnlock();
      soundEngine.playSecretUnlock();
    }
    completeTimerRef.current = window.setTimeout(() => {
      completeTimerRef.current = null;
      onComplete();
    }, 420);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="35mm 胶片剪辑拼帧台"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#06040a]/85"
    >
      <div className="px-modal flex max-h-full w-full max-w-2xl flex-col overflow-hidden">
        <div className="px-modal-head flex-nowrap">
          <div className="flex min-w-0 items-center gap-2">
            <Film className="h-4 w-4 shrink-0 text-[var(--px-accent)]" />
            <h2 className="truncate text-sm font-black sm:text-base">
              35mm 胶片剪辑拼帧台
            </h2>
          </div>
          <button
            type="button"
            disabled={solved}
            onClick={() => {
              if (!solved) onCancel();
            }}
            className="px-btn shrink-0 !px-2 !py-1 disabled:opacity-45"
          >
            <X className="h-3.5 w-3.5" />
            <span>关闭</span>
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 sm:p-4 [@media(max-height:480px)]:space-y-1.5 [@media(max-height:480px)]:p-2">
          <div className="px-card flex flex-wrap items-center justify-between gap-2 p-2.5 text-xs [@media(max-height:480px)]:p-1.5 [@media(max-height:480px)]:text-[11px]">
            <p className="min-w-0 flex-1 leading-relaxed">
              点击任意两张胶片即可互换位置（或使用左右箭头微调），按「开场→坠影→迷途→折射→谢幕」复原 35mm 母带！
            </p>
            <span
              className={`px-plate shrink-0 !text-xs ${
                isCorrect ? '!border-emerald-400 !text-emerald-300' : ''
              }`}
            >
              齿孔对齐 {alignedCount} / 5
            </span>
          </div>

          {/* Perforated 35mm Film Strip Track */}
          <div className="rounded border-2 border-[var(--px-ink)] bg-[#110b14] p-2.5 [@media(max-height:480px)]:p-1.5">
            {/* Top Sprocket Holes */}
            <div className="mb-2 flex justify-between px-1 opacity-75 [@media(max-height:480px)]:mb-1">
              {Array.from({ length: 14 }).map((_, i) => (
                <span key={i} className="h-2 w-3 rounded-[1px] bg-amber-100/80 [@media(max-height:480px)]:h-1.5" />
              ))}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-5 [@media(max-height:480px)_and_(min-width:520px)]:grid-cols-5 [@media(max-height:480px)]:gap-1.5">
              {order.map((frameId, slotIdx) => {
                const frame = REEL_FRAMES[frameId]!;
                const isSlotCorrect = frameId === slotIdx;
                const isSelected = selectedIdx === slotIdx;
                return (
                  <div
                    key={frame.id}
                    role="button"
                    tabIndex={solved ? -1 : 0}
                    aria-pressed={isSelected}
                    onClick={() => handleCardClick(slotIdx)}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      if (
                        e.nativeEvent.isComposing ||
                        e.keyCode === 229 ||
                        e.altKey ||
                        e.ctrlKey ||
                        e.metaKey ||
                        e.repeat
                      ) {
                        return;
                      }
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleCardClick(slotIdx);
                      }
                    }}
                    className={`cursor-pointer border-2 p-2 transition-transform [@media(max-height:480px)]:p-1.5 ${
                      isSelected
                        ? 'scale-[1.02] border-amber-300 bg-amber-950/60'
                        : isSlotCorrect
                          ? 'border-emerald-400/85 bg-emerald-950/45'
                          : 'border-slate-600/80 bg-[#1a1322] hover:border-amber-400/75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[10px] font-black">
                      <span className="rounded bg-black/60 px-1.5 py-0.5 font-mono text-amber-200">
                        #{slotIdx + 1}
                      </span>
                      <span
                        className="rounded px-1 py-0.5 text-[10px] [@media(max-height:480px)]:hidden"
                        style={{
                          backgroundColor: `${frame.accent}24`,
                          color: frame.accent,
                        }}
                      >
                        {frame.era}
                      </span>
                    </div>

                    <div className="mt-1.5 text-xs font-black text-amber-50 [@media(max-height:480px)]:mt-1 [@media(max-height:480px)]:text-[11px]">
                      {frame.title}
                    </div>
                    <p className="mt-1 text-[10px] leading-snug text-slate-300 [@media(max-height:480px)]:hidden">
                      {frame.clue}
                    </p>

                    <div className="mt-2 flex items-center justify-between gap-1 border-t border-white/10 pt-1.5 [@media(max-height:480px)]:mt-1.5 [@media(max-height:480px)]:pt-1">
                      <button
                        type="button"
                        disabled={slotIdx === 0 || solved}
                        onClick={(e) => {
                          e.stopPropagation();
                          swapPositions(slotIdx, slotIdx - 1);
                        }}
                        aria-label="向左移动此帧"
                        className="px-btn !min-h-[24px] !px-1.5 !py-0.5 !text-[10px] disabled:opacity-35"
                      >
                        ←
                      </button>
                      <span className="text-[10px] font-bold">
                        {isSlotCorrect ? (
                          <span className="text-emerald-300">✓</span>
                        ) : (
                          <span className="text-slate-400">待调</span>
                        )}
                      </span>
                      <button
                        type="button"
                        disabled={slotIdx === REEL_FRAMES.length - 1 || solved}
                        onClick={(e) => {
                          e.stopPropagation();
                          swapPositions(slotIdx, slotIdx + 1);
                        }}
                        aria-label="向右移动此帧"
                        className="px-btn !min-h-[24px] !px-1.5 !py-0.5 !text-[10px] disabled:opacity-35"
                      >
                        →
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom Sprocket Holes */}
            <div className="mt-2 flex justify-between px-1 opacity-75 [@media(max-height:480px)]:mt-1">
              {Array.from({ length: 14 }).map((_, i) => (
                <span key={i} className="h-2 w-3 rounded-[1px] bg-amber-100/80 [@media(max-height:480px)]:h-1.5" />
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={solved}
              onClick={() => {
                if (solved) return;
                if (!muted) horrorAudio.playButtonPress();
                setOrder([...INITIAL_SCRAMBLED_REEL]);
                setSelectedIdx(null);
              }}
              className="px-btn !text-xs disabled:opacity-50 [@media(max-height:480px)]:!min-h-[30px]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>重置胶片</span>
            </button>

            <button
              type="button"
              disabled={!isCorrect || solved}
              onClick={handleLockSplice}
              className={`px-btn !min-h-[38px] !px-4 !text-xs [@media(max-height:480px)]:!min-h-[30px] ${
                isCorrect ? 'px-btn-accent animate-pulse' : 'opacity-50'
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{solved ? '母带已锁定！' : isCorrect ? '压紧剪接钳 · 锁定母带' : '请先对齐全部 5 帧'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Embedded Minigame #2: 三色放映棱镜同步机 (`cinema_prism_sync`)
// ============================================================================

const PrismSyncMinigameModal: React.FC<{
  onComplete: () => void;
  onCancel: () => void;
  muted: boolean;
}> = ({ onComplete, onCancel, muted }) => {
  const [phases, setPhases] = useState<Record<CinemaFilterId, number>>(() => ({
    silent_bw: PRISM_TRACKS[0]!.initialPhase,
    retro_arcade: PRISM_TRACKS[1]!.initialPhase,
    storybook: PRISM_TRACKS[2]!.initialPhase,
  }));
  const [locked, setLocked] = useState(false);

  const trackStates = useMemo(() => {
    return PRISM_TRACKS.map((tr) => {
      const val = phases[tr.id];
      const diff = Math.abs(val - tr.targetPhase);
      const isSynced = diff === 0;
      const closeness = Math.max(0, 100 - Math.round((diff / 72) * 100));
      return { ...tr, val, diff, isSynced, closeness };
    });
  }, [phases]);

  const allSynced = trackStates.every((t) => t.isSynced);
  const resonancePct = Math.round(
    trackStates.reduce((acc, t) => acc + t.closeness, 0) / trackStates.length
  );

  const adjustPhase = (id: CinemaFilterId, delta: number) => {
    if (locked) return;
    if (!muted) horrorAudio.playButtonPress();
    setPhases((prev) => {
      const nextVal = Math.max(0, Math.min(72, prev[id] + delta));
      const target = PRISM_TRACKS.find((t) => t.id === id)?.targetPhase ?? 0;
      if (nextVal === target && !muted) {
        horrorAudio.playGlassChime();
      }
      return { ...prev, [id]: nextVal };
    });
  };

  const syncTimerRef = useRef<number | null>(null);
  const submittedRef = useRef(false);
  useEffect(
    () => () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
    },
    []
  );

  useEffect(() => {
    if (!locked) return;
    const onCaptureEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation?.();
      }
    };
    window.addEventListener('keydown', onCaptureEscape, true);
    return () => window.removeEventListener('keydown', onCaptureEscape, true);
  }, [locked]);

  const handleConfirmSync = () => {
    if (!allSynced || locked || submittedRef.current) return;
    submittedRef.current = true;
    setLocked(true);
    if (!muted) {
      horrorAudio.playLockUnlock();
      soundEngine.playSecretUnlock();
    }
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      onComplete();
    }, 450);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="三色放映棱镜同步机"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#06040a]/85"
    >
      <div className="px-modal flex max-h-full w-full max-w-xl flex-col overflow-hidden">
        <div className="px-modal-head flex-nowrap">
          <div className="flex min-w-0 items-center gap-2">
            <Sliders className="h-4 w-4 shrink-0 text-[var(--px-accent)]" />
            <h2 className="truncate text-sm font-black sm:text-base">
              三色放映棱镜同步机
            </h2>
          </div>
          <button
            type="button"
            disabled={locked}
            onClick={() => {
              if (!locked) onCancel();
            }}
            className="px-btn shrink-0 !px-2 !py-1 disabled:opacity-45"
          >
            <X className="h-3.5 w-3.5" />
            <span>关闭</span>
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 sm:p-4 [@media(max-height:480px)]:space-y-1.5 [@media(max-height:480px)]:p-2">
          <div className="px-card flex flex-wrap items-center justify-between gap-2 p-2.5 text-xs [@media(max-height:480px)]:p-1.5 [@media(max-height:480px)]:text-[11px]">
            <p className="min-w-0 flex-1 leading-relaxed">
              调节三条胶片光轨的快门相位角，使发光游标精准落入金色校准槽（共振度达到 100% 即可解锁银幕后台！）。
            </p>
            <span
              className={`px-plate shrink-0 font-mono !text-xs ${
                allSynced ? '!border-emerald-400 !text-emerald-300' : ''
              }`}
            >
              共振度 {resonancePct}%
            </span>
          </div>

          <div className="space-y-2.5 [@media(max-height:480px)]:space-y-1.5">
            {trackStates.map((tr) => {
              const curPct = (tr.val / 72) * 100;
              const targetPct = (tr.targetPhase / 72) * 100;
              return (
                <div
                  key={tr.id}
                  className={`rounded border-2 p-2.5 [@media(max-height:480px)]:p-1.5 ${
                    tr.isSynced
                      ? 'border-emerald-400/85 bg-emerald-950/35'
                      : 'border-[var(--px-card-border)] bg-[#140c18]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                    <div className="flex items-center gap-1.5 font-black">
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-sm"
                        style={{ backgroundColor: tr.color }}
                      />
                      <span>{tr.label}</span>
                      <span className="font-mono text-[10px] opacity-75">({tr.freqLabel})</span>
                    </div>
                    <div className="flex items-center gap-2 font-mono text-[11px]">
                      <span className="text-amber-200">
                        当前 {tr.val}° / 目标 {tr.targetPhase}°
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-black ${
                          tr.isSynced
                            ? 'bg-emerald-500/25 text-emerald-300'
                            : 'bg-amber-500/20 text-amber-200'
                        }`}
                      >
                        {tr.isSynced ? '✓ 已锁相' : `差 ${tr.diff}°`}
                      </span>
                    </div>
                  </div>

                  {/* Crisp Optical Phase Rail */}
                  <div className="relative mt-2 h-6 w-full overflow-hidden border-2 border-[var(--px-ink)] bg-[#09060e] [@media(max-height:480px)]:mt-1 [@media(max-height:480px)]:h-4">
                    {/* Golden Target Notch */}
                    <div
                      className="absolute top-0 bottom-0 w-3 -translate-x-1/2 border-x-2 border-amber-300 bg-amber-400/25"
                      style={{ left: `${targetPct}%` }}
                    />
                    {/* Current Phase Marker */}
                    <div
                      className="absolute top-0.5 bottom-0.5 w-2.5 -translate-x-1/2 transition-all duration-100"
                      style={{
                        left: `${curPct}%`,
                        backgroundColor: tr.isSynced ? '#34d399' : tr.color,
                      }}
                    />
                  </div>

                  {/* Tactile Step Controls */}
                  <div className="mt-2 flex items-center justify-between gap-2 [@media(max-height:480px)]:mt-1">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={locked || tr.val <= 0}
                        onClick={() => adjustPhase(tr.id, -12)}
                        className="px-btn !min-h-[28px] !px-2 !py-0.5 font-mono !text-[11px] disabled:opacity-35 [@media(max-height:480px)]:!min-h-[24px]"
                      >
                        -12°
                      </button>
                      <button
                        type="button"
                        disabled={locked || tr.val <= 0}
                        onClick={() => adjustPhase(tr.id, -6)}
                        className="px-btn !min-h-[28px] !px-2.5 !py-0.5 font-mono !text-[11px] disabled:opacity-35 [@media(max-height:480px)]:!min-h-[24px]"
                      >
                        -6°
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={locked || tr.val >= 72}
                        onClick={() => adjustPhase(tr.id, 6)}
                        className="px-btn !min-h-[28px] !px-2.5 !py-0.5 font-mono !text-[11px] disabled:opacity-35 [@media(max-height:480px)]:!min-h-[24px]"
                      >
                        +6°
                      </button>
                      <button
                        type="button"
                        disabled={locked || tr.val >= 72}
                        onClick={() => adjustPhase(tr.id, 12)}
                        className="px-btn !min-h-[28px] !px-2 !py-0.5 font-mono !text-[11px] disabled:opacity-35 [@media(max-height:480px)]:!min-h-[24px]"
                      >
                        +12°
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={locked}
              onClick={() => {
                if (locked) return;
                if (!muted) horrorAudio.playButtonPress();
                setPhases({
                  silent_bw: PRISM_TRACKS[0]!.initialPhase,
                  retro_arcade: PRISM_TRACKS[1]!.initialPhase,
                  storybook: PRISM_TRACKS[2]!.initialPhase,
                });
              }}
              className="px-btn !text-xs disabled:opacity-50 [@media(max-height:480px)]:!min-h-[30px]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>重置棱镜</span>
            </button>

            <button
              type="button"
              disabled={!allSynced || locked}
              onClick={handleConfirmSync}
              className={`px-btn !min-h-[38px] !px-4 !text-xs [@media(max-height:480px)]:!min-h-[30px] ${
                allSynced ? 'px-btn-accent animate-pulse' : 'opacity-50'
              }`}
            >
              <Sparkles className="h-4 w-4" />
              <span>{locked ? '三色合映已锁相！' : allSynced ? '启动三色棱镜合映' : '对齐全部三轨以解锁'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Main Component: 《午夜加映：胶片第 13 排》
// ============================================================================

export const MidnightCinemaGame: React.FC<MidnightCinemaGameProps> = ({
  character,
  onExit,
  onCleared,
}) => {
  const [phase, setPhase] = useState<GamePhase>('lobby');
  const [save, setSave] = useState<MidnightCinemaSave>(() => loadMidnightCinemaSave());
  const [roomId, setRoomId] = useState<CinemaRoomId>('velvet_lobby');
  const [filterId, setFilterId] = useState<CinemaFilterId>('storybook');
  const [stageMode, setStageMode] = useState<StageMode>('cutscene');
  const [bubbleMode, setBubbleMode] = useState(true);

  // Narrative beat playback
  const [activeBeats, setActiveBeats] = useState<CinemaStoryBeat[]>([]);
  const [beatIndex, setBeatIndex] = useState(0);
  const [cutsceneOrigin, setCutsceneOrigin] = useState<CutsceneOrigin>('intro');
  const [activeHotspot, setActiveHotspot] = useState<CinemaHotspotDef | null>(null);
  const [typedChars, setTypedChars] = useState(0);
  const [bubbleAnchor, setBubbleAnchor] = useState<{ x: number; y: number } | null>(null);

  // Session progress synced with persistent save
  const [sessionClues, setSessionClues] = useState<string[]>(
    () => loadMidnightCinemaSave().discoveredClues
  );
  const [sessionTestimonies, setSessionTestimonies] = useState<string[]>(
    () => loadMidnightCinemaSave().collectedTestimonies
  );
  const [completedMinigames, setCompletedMinigames] = useState<CinemaMinigameId[]>(
    () => loadMidnightCinemaSave().completedMinigames
  );
  const [discoveredDeadEnds, setDiscoveredDeadEnds] = useState<CinemaDeadEndId[]>(
    () => loadMidnightCinemaSave().discoveredDeadEnds
  );

  // Overlays & modals
  const [activeMinigame, setActiveMinigame] = useState<CinemaMinigameId | null>(null);
  const [pendingTabooPrompt, setPendingTabooPrompt] = useState<CinemaDeadEndId | null>(null);
  const [activeDeadEnd, setActiveDeadEnd] = useState<CinemaDeadEndId | null>(null);
  const [showNotebook, setShowNotebook] = useState(false);
  const [notebookTab, setNotebookTab] = useState<'clues' | 'testimonies'>('clues');
  const [showBacklog, setShowBacklog] = useState(false);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showHints, setShowHints] = useState(false);
  const [nearbyHotspotId, setNearbyHotspotId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [earnedFirstClearCoins, setEarnedFirstClearCoins] = useState(0);

  const backlog = useStoryBacklog(220);
  const { pushEntry: pushBacklogEntry, clearEntries: clearBacklogEntries } = backlog;

  // Audio state
  const [muted, setMuted] = useState(() => worldBgmEngine.getStatus().muted);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  // Refs for 60fps rAF & safe lifecycle
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const liveRef = useRef<LiveCinemaState>(
    createRoomLiveState(CINEMA_ROOMS.velvet_lobby, 'storybook')
  );
  const toastCounterRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const finaleTimerRef = useRef<number | null>(null);
  const windowBlurredRef = useRef(false);
  const kbLeftKeysRef = useRef<Set<string>>(new Set());
  const kbRightKeysRef = useRef<Set<string>>(new Set());
  const touchLeftPointersRef = useRef<Set<number>>(new Set());
  const touchRightPointersRef = useRef<Set<number>>(new Set());
  const backdropDownRef = useRef(false);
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

  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;
  const stageModeRef = useRef<StageMode>(stageMode);
  stageModeRef.current = stageMode;
  const filterIdRef = useRef<CinemaFilterId>(filterId);
  filterIdRef.current = filterId;
  const activeBeatsRef = useRef<CinemaStoryBeat[]>(activeBeats);
  activeBeatsRef.current = activeBeats;
  const beatIndexRef = useRef<number>(beatIndex);
  beatIndexRef.current = beatIndex;
  const sessionCluesRef = useRef<string[]>(sessionClues);
  sessionCluesRef.current = sessionClues;
  const sessionTestimoniesRef = useRef<string[]>(sessionTestimonies);
  sessionTestimoniesRef.current = sessionTestimonies;
  const completedMinigamesRef = useRef<CinemaMinigameId[]>(completedMinigames);
  completedMinigamesRef.current = completedMinigames;
  const showHintsRef = useRef(showHints);
  showHintsRef.current = showHints;

  const modalOpen =
    showNotebook ||
    showBacklog ||
    exitConfirmOpen ||
    mobileMenuOpen ||
    activeMinigame !== null ||
    pendingTabooPrompt !== null ||
    activeDeadEnd !== null;
  const modalOpenRef = useRef(false);
  modalOpenRef.current = modalOpen;

  const currentRoom = CINEMA_ROOMS[roomId];
  const currentBeat = stageMode === 'cutscene' ? (activeBeats[beatIndex] ?? null) : null;
  const fullBeatText = currentBeat?.text ?? '';
  const isTypewriterDone = typedChars >= fullBeatText.length;
  const playerDisplayName =
    character.nickname?.trim() || (EDITION.isPureGame ? '福瑞侦探' : '东东侦探');
  const characterRef = useRef(character);
  characterRef.current = character;
  const playerDisplayNameRef = useRef(playerDisplayName);
  playerDisplayNameRef.current = playerDisplayName;

  const reelSpliceDone =
    completedMinigames.includes('cinema_reel_splice') ||
    sessionClues.includes('clue_spliced_strip');
  const prismSyncDone =
    completedMinigames.includes('cinema_prism_sync') ||
    sessionClues.includes('clue_prism_shutter');
  const backstageUnlocked = reelSpliceDone && prismSyncDone;
  const backstageUnlockedRef = useRef(backstageUnlocked);
  backstageUnlockedRef.current = backstageUnlocked;
  const reelSpliceDoneRef = useRef(reelSpliceDone);
  reelSpliceDoneRef.current = reelSpliceDone;
  const prismSyncDoneRef = useRef(prismSyncDone);
  prismSyncDoneRef.current = prismSyncDone;

  const currentActNum = useMemo(
    () => computeCinemaAct(sessionClues, completedMinigames),
    [sessionClues, completedMinigames]
  );
  const currentActMeta = CINEMA_ACTS[currentActNum];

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

  const playCueSfx = useCallback((cue?: CinemaSfxCue) => {
    if (mutedRef.current || !cue) return;
    switch (cue) {
      case 'door':
        horrorAudio.playWoodDoorCreak();
        break;
      case 'chime':
      case 'prism':
        horrorAudio.playGlassChime();
        break;
      case 'sparkle':
        soundEngine.playSecretUnlock();
        break;
      case 'paper':
        horrorAudio.playPaperRustle();
        break;
      case 'reel':
        horrorAudio.playLockUnlock();
        break;
      case 'click':
      default:
        horrorAudio.playButtonPress();
        break;
    }
  }, []);

  const handleToggleMute = useCallback(() => {
    const nextMuted = !mutedRef.current;
    mutedRef.current = nextMuted;
    setMuted(nextMuted);
    setInstanceAmbientMuted(nextMuted);
    if (!nextMuted) {
      unlockInstanceAmbient();
    }
    if (worldBgmEngine.getStatus().muted !== nextMuted) {
      worldBgmEngine.setMuted(nextMuted);
    }
    if (nextMuted) {
      horrorAudio.stopAll();
    }
  }, []);

  // ---- Signature Action: Live 3-Filter Film Reality Switcher ----
  const switchFilter = useCallback(
    (nextFilter: CinemaFilterId, opts: { silent?: boolean } = {}) => {
      if (filterIdRef.current === nextFilter) return;
      filterIdRef.current = nextFilter;
      liveRef.current.filterId = nextFilter;
      liveRef.current.filterFlashAlpha = 1;
      setFilterId(nextFilter);
      if (!opts.silent) {
        if (!mutedRef.current) horrorAudio.playButtonPress();
        const meta = CINEMA_FILTERS[nextFilter];
        pushToast(`胶片滤镜已切换：${meta.badgeEmoji} ${meta.fullLabel}`, 'info', 2200);
      }
    },
    [pushToast]
  );

  // ---- Audio & Renderer Cache Lifecycle (STRICT Cleanup on Unmount!) ----
  useEffect(() => {
    soundEngine.stopBgm();
    worldBgmEngine.setExternalMute(true, 'midnight_cinema');
    setInstanceAmbientExternalMuted(worldBgmEngine.hasExternalMuteOtherThan('midnight_cinema'));

    const initialStatus = worldBgmEngine.getStatus();
    let lastGlobalMuted = initialStatus.muted;
    const unsubBgm = worldBgmEngine.subscribe((status) => {
      if (status.muted !== lastGlobalMuted) {
        lastGlobalMuted = status.muted;
        mutedRef.current = status.muted;
        setMuted(status.muted);
        if (status.muted) {
          horrorAudio.stopAll();
        }
      }
      setInstanceAmbientExternalMuted(worldBgmEngine.hasExternalMuteOtherThan('midnight_cinema'));
      const scaledVol = Math.max(0, Math.min(1, status.volume * 0.9));
      syncInstanceAmbientVolume(scaledVol);
      setInstanceAmbientMuted(Boolean(mutedRef.current || status.muted));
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
      stopInstanceAmbient(0.3);
      setInstanceAmbientMuted(Boolean(worldBgmEngine.getStatus().muted));
      worldBgmEngine.setExternalMute(false, 'midnight_cinema');
      disposeMidnightCinemaRendererCaches();
      disposePixelcoreLightingResources();
      disposeMysteryCastSpriteCache();
    };
  }, [clearTimers]);

  useEffect(() => {
    const status = worldBgmEngine.getStatus();
    const effectiveMuted = Boolean(muted || status.muted);
    const scaledVol = Math.max(0, Math.min(1, status.volume * 0.9));
    syncInstanceAmbientVolume(scaledVol);
    setInstanceAmbientMuted(effectiveMuted);
    if (phase === 'playing') {
      if (!effectiveMuted) {
        unlockInstanceAmbient();
      }
      startInstanceAmbient('midnight_train', scaledVol);
    } else {
      stopInstanceAmbient(0.3);
    }
  }, [muted, phase]);

  const handleExitCinema = useCallback(() => {
    clearTimers();
    stopInstanceAmbient(0.25);
    horrorAudio.stopAll();
    onExit();
  }, [clearTimers, onExit]);

  const handleRequestExitConfirm = useCallback(() => {
    if (finaleTimerRef.current !== null || liveRef.current.finaleAnimating) return;
    clearAllWalkInputs();
    setMobileMenuOpen(false);
    setExitConfirmOpen(true);
  }, [clearAllWalkInputs]);

  // ---- Beat Choreography & Speech Bubble Anchor ----
  const applyBeatChoreography = useCallback(
    (beat: CinemaStoryBeat | null) => {
      const s = liveRef.current;
      for (const a of s.actors) {
        a.speaking = Boolean(beat && beat.speakerId === a.id);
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
          if (act.emote !== undefined) target.emote = act.emote;
          if (act.hop) {
            target.hopTimer = 0.34;
            target.hopDuration = 0.34;
          }
        }
      }
      if (beat.speakerId === 'player') {
        setBubbleAnchor({ x: s.walkTargetX ?? s.playerX, y: CINEMA_FLOOR_Y - 88 });
      } else if (beat.speakerId !== 'narrator') {
        const sp = s.actors.find((a) => a.id === beat.speakerId);
        if (sp) {
          setBubbleAnchor({ x: sp.targetX, y: sp.y - 84 });
        } else {
          setBubbleAnchor(null);
        }
      } else {
        setBubbleAnchor(null);
      }
    },
    [playCueSfx]
  );

  const launchCutscene = useCallback(
    (
      beats: CinemaStoryBeat[],
      origin: CutsceneOrigin,
      hotspot: CinemaHotspotDef | null = null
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

  // ---- Room Transition ----
  const enterRoom = useCallback(
    (
      nextRoomId: CinemaRoomId,
      opts: { fromSide?: 'left' | 'right' | null; silent?: boolean } = {}
    ) => {
      if (finaleTimerRef.current !== null || liveRef.current.finaleAnimating) return;
      if (nextRoomId === liveRef.current.roomId) return;
      const target = CINEMA_ROOMS[nextRoomId];
      if (target.lockedUntilSync && !backstageUnlockedRef.current) {
        pushToast(
          '银幕后台尚未开启！请先完成暗房「35mm 拼帧台」与机房「三色棱镜同步机」。',
          'info',
          3600
        );
        return;
      }

      let spawnX = target.defaultSpawnX;
      let facing: 'left' | 'right' = 'right';
      if (opts.fromSide === 'left') {
        spawnX = 544;
        facing = 'left';
      } else if (opts.fromSide === 'right') {
        spawnX = 96;
        facing = 'right';
      }

      liveRef.current = createRoomLiveState(target, filterIdRef.current, spawnX, facing);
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

  // ---- Start or Resume Investigation ----
  const startInvestigation = useCallback(
    (resetSession: boolean) => {
      clearTimers();
      const loaded = loadMidnightCinemaSave();
      setSave(loaded);

      const initialClues = resetSession ? [] : [...loaded.discoveredClues];
      const initialTestimonies = resetSession ? [] : [...loaded.collectedTestimonies];
      const initialMinigames = resetSession ? [] : [...loaded.completedMinigames];

      setSessionClues(initialClues);
      sessionCluesRef.current = initialClues;
      setSessionTestimonies(initialTestimonies);
      sessionTestimoniesRef.current = initialTestimonies;
      setCompletedMinigames(initialMinigames);
      completedMinigamesRef.current = initialMinigames;
      setDiscoveredDeadEnds([...loaded.discoveredDeadEnds]);

      const startFilter: CinemaFilterId = 'storybook';
      filterIdRef.current = startFilter;
      setFilterId(startFilter);

      liveRef.current = createRoomLiveState(
        CINEMA_ROOMS.velvet_lobby,
        startFilter,
        CINEMA_ROOMS.velvet_lobby.defaultSpawnX,
        'right'
      );
      clearAllWalkInputs();
      setRoomId('velvet_lobby');
      setNearbyHotspotId(null);
      setActiveHotspot(null);
      setActiveMinigame(null);
      setPendingTabooPrompt(null);
      setActiveDeadEnd(null);
      setShowNotebook(false);
      setShowBacklog(false);
      setExitConfirmOpen(false);
      setMobileMenuOpen(false);
      if (resetSession) {
        clearBacklogEntries();
      }
      setPhase('playing');

      if (resetSession || (initialClues.length === 0 && initialMinigames.length === 0)) {
        launchCutscene(CINEMA_INTRO_BEATS, 'intro', null);
      } else {
        setActiveBeats([]);
        setStageMode('explore');
        applyBeatChoreography(null);
        const resumeAct = computeCinemaAct(initialClues, initialMinigames);
        pushToast(`继续午夜调查：${CINEMA_ACTS[resumeAct].badge}`, 'info', 3000);
      }
    },
    [applyBeatChoreography, clearAllWalkInputs, clearBacklogEntries, clearTimers, launchCutscene, pushToast]
  );

  // ---- True Ending Resolution with STRICT Persist-Before-Reward ----
  const finalizeVictoryEnding = useCallback(() => {
    clearTimers();
    const prevSave = loadMidnightCinemaSave();
    const { save: nextSave, persisted, isFirstClear } = recordMidnightCinemaClear();
    setSave(nextSave);
    setSessionClues(nextSave.discoveredClues);
    sessionCluesRef.current = nextSave.discoveredClues;
    setCompletedMinigames(nextSave.completedMinigames);
    completedMinigamesRef.current = nextSave.completedMinigames;

    if (!persisted) {
      setEarnedFirstClearCoins(0);
      pushToast(
        '存档写入失败，暂未发放蜜罐币奖励，请检查浏览器存储空间。',
        'error',
        5000
      );
    } else if (isFirstClear) {
      const coinRes = tryAddTownHoneyCoins(MIDNIGHT_CINEMA_FIRST_CLEAR_REWARD, {
        skipArcadeMultiplier: true,
      });
      if (coinRes.ok) {
        setEarnedFirstClearCoins(coinRes.appliedDelta);
      } else {
        const rolledBack = { ...nextSave, rewardClaimed: prevSave.rewardClaimed };
        trySaveMidnightCinemaSave(rolledBack);
        setSave(rolledBack);
        setEarnedFirstClearCoins(0);
        pushToast('钱包存档写入失败，暂未发放蜜罐币奖励。', 'error', 4600);
      }
    } else {
      setEarnedFirstClearCoins(0);
    }

    if (!mutedRef.current) {
      soundEngine.playSecretUnlock();
    }
    liveRef.current.finaleAnimating = false;
    setPhase('ending');
    if (persisted) {
      if (typeof window !== 'undefined') {
        try {
          window.dispatchEvent(new Event('dongdong:achievement-check'));
        } catch {
          // ignore
        }
      }
      onCleared?.();
    }
  }, [clearTimers, onCleared, pushToast]);

  const startGoldenFinale = useCallback(() => {
    if (finaleTimerRef.current !== null || liveRef.current.finaleAnimating) return;
    setExitConfirmOpen(false);
    setPendingTabooPrompt(null);
    setActiveDeadEnd(null);
    liveRef.current.finaleAnimating = true;
    liveRef.current.finaleProgress = 0.05;
    if (!mutedRef.current) {
      horrorAudio.playGlassChime();
    }
    launchCutscene(CINEMA_FINALE_BEATS, 'finale', null);
  }, [launchCutscene]);

  // ---- Interact With Hotspot (Enforces Cross-Reality Filter Requirement!) ----
  const triggerHotspotInteraction = useCallback(
    (hs: CinemaHotspotDef) => {
      if (finaleTimerRef.current !== null || liveRef.current.finaleAnimating) return;
      const s = liveRef.current;
      s.walkTargetX = null;
      s.pendingHotspotId = null;
      s.pendingExitRoom = null;
      s.pendingExitFromSide = null;
      s.playerWalking = false;

      if (hs.kind === 'taboo' && hs.deadEndId) {
        if (!mutedRef.current) {
          horrorAudio.playTabooWarning();
        }
        setPendingTabooPrompt(hs.deadEndId);
        return;
      }

      const alreadyCompleted = Boolean(
        (hs.clueId && sessionCluesRef.current.includes(hs.clueId)) ||
          (hs.testimonyId && sessionTestimoniesRef.current.includes(hs.testimonyId))
      );

      if (hs.requiredFilter && hs.requiredFilter !== filterIdRef.current && !alreadyCompleted) {
        const reqMeta = CINEMA_FILTERS[hs.requiredFilter];
        if (!mutedRef.current) horrorAudio.playButtonPress();
        pushToast(
          `画面模糊不清！请按 [${reqMeta.hotkey}] 切换至【${reqMeta.shortLabel}】滤镜显影此线索！`,
          'info',
          3600
        );
        return;
      }

      // If minigame hotspot and already inspected once, let player jump straight into minigame if not yet solved
      if (hs.minigameId && !completedMinigamesRef.current.includes(hs.minigameId)) {
        launchCutscene(hs.beats, 'hotspot', hs);
        return;
      }

      // Finale curtain hotspot
      if (hs.id === 'hs_silver_curtain') {
        const updated = recordMidnightCinemaClue('clue_silver_curtain');
        setSave(updated);
        if (!sessionCluesRef.current.includes('clue_silver_curtain')) {
          const nextClues = [...sessionCluesRef.current, 'clue_silver_curtain'];
          setSessionClues(nextClues);
          sessionCluesRef.current = nextClues;
        }
        startGoldenFinale();
        return;
      }

      if (hs.beats.length > 0) {
        launchCutscene(hs.beats, 'hotspot', hs);
      }
    },
    [launchCutscene, pushToast, startGoldenFinale]
  );

  // ---- Taboo Risk / Safe Actions ----
  const handleConfirmTabooRisk = useCallback(() => {
    if (!pendingTabooPrompt) return;
    const deadId = pendingTabooPrompt;
    setPendingTabooPrompt(null);
    const updated = recordMidnightCinemaDeadEnd(deadId);
    setSave(updated);
    setDiscoveredDeadEnds(updated.discoveredDeadEnds);
    const def = CINEMA_DEAD_ENDS[deadId];
    pushBacklogEntry({
      speaker: playerDisplayName,
      text: `触发禁忌死局 · ${def.code} ${def.title}`,
      chapter: currentRoom.name,
      tag: 'choice',
    });
    if (!mutedRef.current) {
      horrorAudio.playTabooWarning();
      horrorAudio.playStaticBurst(0.35);
    }
    setActiveDeadEnd(deadId);
  }, [currentRoom.name, pendingTabooPrompt, playerDisplayName, pushBacklogEntry]);

  const handleDeclineTabooRisk = useCallback(() => {
    if (!pendingTabooPrompt) return;
    const def = CINEMA_DEAD_ENDS[pendingTabooPrompt];
    setPendingTabooPrompt(null);
    pushToast(def.safeToast, 'info', 3400);
  }, [pendingTabooPrompt, pushToast]);

  const handleRewindDeadEnd = useCallback(() => {
    horrorAudio.stopAll();
    setActiveDeadEnd(null);
    if (!mutedRef.current) horrorAudio.playButtonPress();
    pushToast('🎞 胶片倒带重映成功——已回到安全过道，请改用滤镜勘查线索！', 'unlock', 3200);
  }, [pushToast]);

  // ---- Minigame Completion Handler ----
  const handleMinigameComplete = useCallback(
    (gameId: CinemaMinigameId) => {
      setActiveMinigame(null);
      const updated = recordMidnightCinemaMinigame(gameId);
      let nextSave = updated;
      const clueId = gameId === 'cinema_reel_splice' ? 'clue_spliced_strip' : 'clue_prism_shutter';
      nextSave = recordMidnightCinemaClue(clueId);
      setSave(nextSave);

      if (!completedMinigamesRef.current.includes(gameId)) {
        const nextGames: CinemaMinigameId[] = [...completedMinigamesRef.current, gameId];
        setCompletedMinigames(nextGames);
        completedMinigamesRef.current = nextGames;
      }
      if (!sessionCluesRef.current.includes(clueId)) {
        const nextClues = [...sessionCluesRef.current, clueId];
        setSessionClues(nextClues);
        sessionCluesRef.current = nextClues;
      }

      const hasReelSplice = completedMinigamesRef.current.includes('cinema_reel_splice');
      const hasPrismSync = completedMinigamesRef.current.includes('cinema_prism_sync');
      const bothDone = hasReelSplice && hasPrismSync;

      if (gameId === 'cinema_reel_splice') {
        if (bothDone) {
          pushToast('✓ 35mm 母带拼帧完成！双机关联动就绪，「银幕后台片场」已解锁！', 'unlock', 4000);
          const reelUnlockBeats: CinemaStoryBeat[] = [
            ...REEL_SPLICE_SUCCESS_BEATS.slice(0, 2),
            {
              speakerId: 'player',
              speakerName: '主角',
              text: '母带拼帧与三色棱镜都已就位！听见了吗？「银幕后台片场」金色侧门现已解锁，切至【3 童话绘本】滤镜去迎接老放映员吧！',
              actions: [{ actorId: 'player', hop: true }],
              sfxCue: 'door',
              suggestFilter: 'storybook',
            },
          ];
          launchCutscene(reelUnlockBeats, 'minigame_win', null);
        } else {
          pushToast('✓ 35mm 母带拼帧完成！前往「碳弧放映机房」校准三色棱镜！', 'unlock', 3800);
          launchCutscene(REEL_SPLICE_SUCCESS_BEATS, 'minigame_win', null);
        }
      } else if (bothDone) {
        pushToast('✓ 三色棱镜黄金锁相！右侧「银幕后台片场」已解锁！', 'unlock', 4000);
        launchCutscene(PRISM_SYNC_SUCCESS_BEATS, 'minigame_win', null);
      } else {
        pushToast(
          '✓ 三色棱镜黄金锁相！前往「硝酸暗房剪辑室」完成 35mm 母带拼帧即可解锁后台！',
          'unlock',
          4000
        );
        const prismPartialBeats: CinemaStoryBeat[] = [
          PRISM_SYNC_SUCCESS_BEATS[0]!,
          {
            speakerId: 'player',
            speakerName: '主角',
            text: '三色滤镜已经校准同频！但「银幕后台片场」的铜栓还没松动——还差「硝酸暗房剪辑室」里的 35mm 母带拼帧没有复原！',
            actions: [{ actorId: 'player', facing: 'right' }],
            sfxCue: 'click',
            suggestFilter: 'silent_bw',
          },
        ];
        launchCutscene(prismPartialBeats, 'minigame_win', null);
      }
    },
    [launchCutscene, pushToast]
  );

  // ---- Advance Dialogue Beat ----
  const advanceBeat = useCallback(() => {
    if (stageModeRef.current !== 'cutscene') return;
    if (!isTypewriterDone) {
      setTypedChars(fullBeatText.length);
      return;
    }

    const nextIdx = beatIndex + 1;
    if (nextIdx < activeBeats.length) {
      const nextBeat = activeBeats[nextIdx]!;
      setBeatIndex(nextIdx);
      setTypedChars(getInitialTypedChars(nextBeat.text.length));
      applyBeatChoreography(nextBeat);
      return;
    }

    // End of beat sequence
    const finishedOrigin = cutsceneOrigin;
    const finishedHs = activeHotspot;
    setActiveBeats([]);
    setActiveHotspot(null);
    applyBeatChoreography(null);

    if (finishedOrigin === 'finale') {
      if (finaleTimerRef.current !== null) return;
      stageModeRef.current = 'explore';
      setStageMode('explore');
      finaleTimerRef.current = window.setTimeout(() => {
        finaleTimerRef.current = null;
        finalizeVictoryEnding();
      }, 650);
      return;
    }

    if (finishedOrigin === 'hotspot' && finishedHs) {
      if (finishedHs.testimonyId) {
        const updated = recordMidnightCinemaTestimony(finishedHs.testimonyId);
        setSave(updated);
        if (!sessionTestimoniesRef.current.includes(finishedHs.testimonyId)) {
          const nextT = [...sessionTestimoniesRef.current, finishedHs.testimonyId];
          setSessionTestimonies(nextT);
          sessionTestimoniesRef.current = nextT;
          pushToast(`已收录证词：${finishedHs.label}`, 'clue', 2800);
        }
      }
      if (finishedHs.minigameId && !completedMinigamesRef.current.includes(finishedHs.minigameId)) {
        setStageMode('explore');
        setActiveMinigame(finishedHs.minigameId);
        return;
      }
      if (finishedHs.clueId) {
        const updated = recordMidnightCinemaClue(finishedHs.clueId);
        setSave(updated);
        if (!sessionCluesRef.current.includes(finishedHs.clueId)) {
          const nextC = [...sessionCluesRef.current, finishedHs.clueId];
          setSessionClues(nextC);
          sessionCluesRef.current = nextC;
          const meta = CINEMA_CLUES.find((c) => c.id === finishedHs.clueId);
          pushToast(`收录线索：${meta?.title ?? finishedHs.label}`, 'clue', 3200);
          pushBacklogEntry({
            speaker: '影院卷宗',
            text: `收录线索【${meta?.title ?? finishedHs.label}】：${meta?.summary ?? ''}`,
            chapter: currentRoom.name,
            tag: 'clue',
          });
        }
      }
    }

    setStageMode('explore');
  }, [
    activeBeats,
    activeHotspot,
    applyBeatChoreography,
    beatIndex,
    currentRoom.name,
    cutsceneOrigin,
    finalizeVictoryEnding,
    fullBeatText.length,
    isTypewriterDone,
    pushBacklogEntry,
    pushToast,
  ]);
  const advanceBeatRef = useRef(advanceBeat);
  advanceBeatRef.current = advanceBeat;

  // ---- Auto-record every active dialogue beat into Story Backlog ----
  useEffect(() => {
    if (phase !== 'playing' || stageMode !== 'cutscene' || !currentBeat) return;
    const isPlayer = currentBeat.speakerId === 'player';
    const isNarrator = currentBeat.speakerId === 'narrator';
    const speaker = isPlayer ? playerDisplayName : currentBeat.speakerName || '旁白';
    const speakerId = isNarrator
      ? undefined
      : resolveCinemaPortraitId(currentBeat.speakerId, character);
    pushBacklogEntry({
      speaker,
      speakerId,
      text: currentBeat.text,
      chapter: `${currentActMeta.badge} · ${currentRoom.name}`,
      tag: 'dialogue',
    });
  }, [
    character.species,
    currentActMeta.badge,
    currentBeat,
    currentRoom.name,
    phase,
    playerDisplayName,
    pushBacklogEntry,
    stageMode,
  ]);

  // ---- External Dialog Occlusion Tracking (0-reflow) ----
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

  // ---- Typewriter Timer (Pause-Aware on Hidden / External Dialog Occlusion) ----
  useEffect(() => {
    if (phase !== 'playing' || stageMode !== 'cutscene' || !currentBeat || isTypewriterDone) return;
    const textLen = fullBeatText.length;
    const initialChars = getInitialTypedChars(textLen);
    const charMs = getTypewriterCharMs();
    if (charMs <= 0 || initialChars >= textLen) {
      setTypedChars(textLen);
      return;
    }
    setTypedChars((prev) => (prev >= textLen ? textLen : Math.max(prev, initialChars)));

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
        Math.max(initialChars, initialChars + Math.floor(elapsedMs / charMs))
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
  }, [beatIndex, currentBeat, fullBeatText, hasCachedExternalDialog, isTypewriterDone, phase, stageMode]);

  // ---- Return to Lobby & Save-Slot Reset ----
  const handleConfirmReturnToLobby = useCallback(() => {
    clearTimers();
    horrorAudio.stopAll();
    liveRef.current.finaleAnimating = false;
    liveRef.current.finaleProgress = 0;
    clearAllWalkInputs();
    setShowNotebook(false);
    setShowBacklog(false);
    setMobileMenuOpen(false);
    setExitConfirmOpen(false);
    setActiveMinigame(null);
    setPendingTabooPrompt(null);
    setActiveDeadEnd(null);
    setPhase('lobby');
  }, [clearAllWalkInputs, clearTimers]);

  onSaveSlotChangedRef.current = () => {
    horrorAudio.stopAll();
    handleConfirmReturnToLobby();
    const fresh = loadMidnightCinemaSave();
    setSave(fresh);
    setSessionClues(fresh.discoveredClues);
    sessionCluesRef.current = fresh.discoveredClues;
    setSessionTestimonies(fresh.collectedTestimonies);
    sessionTestimoniesRef.current = fresh.collectedTestimonies;
    setCompletedMinigames(fresh.completedMinigames);
    completedMinigamesRef.current = fresh.completedMinigames;
    setDiscoveredDeadEnds(fresh.discoveredDeadEnds);
    setRoomId('velvet_lobby');
    setFilterId('storybook');
    filterIdRef.current = 'storybook';
    liveRef.current = createRoomLiveState(CINEMA_ROOMS.velvet_lobby, 'storybook');
    setActiveHotspot(null);
    setNearbyHotspotId(null);
    setActiveBeats([]);
    activeBeatsRef.current = [];
    setBeatIndex(0);
    beatIndexRef.current = 0;
    setTypedChars(0);
    setBubbleAnchor(null);
    setEarnedFirstClearCoins(0);
    setToast(null);
    clearBacklogEntries();
  };

  useEffect(() => {
    return subscribeVisibleDialogs(() => {
      if (hasCachedExternalDialog()) {
        clearAllWalkInputs();
      }
    });
  }, [clearAllWalkInputs, hasCachedExternalDialog]);

  // Clear walk keys & touch inputs whenever leaving explore or opening any modal
  useEffect(() => {
    if (stageMode !== 'explore' || modalOpen || exitConfirmOpen) {
      clearAllWalkInputs();
    }
  }, [clearAllWalkInputs, stageMode, modalOpen, exitConfirmOpen]);

  // ---- Keyboard Controls (1/2/3 Filter Switcher, WASD/Arrows, Space/Enter/E, Tab, L, Fullscreen-First Esc) ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || hasFreshExternalDialog()) {
        return;
      }

      const target = e.target as HTMLElement | null;
      const inInput = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );

      if (showBacklog) return;

      if (e.key === 'Escape' && !e.altKey && !e.ctrlKey && !e.metaKey) {
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (e.repeat || e.defaultPrevented) return;
        const fsModal = document.querySelector<HTMLElement>('.px-modal[data-px-fullscreen="true"]');
        if (fsModal) {
          e.preventDefault();
          const fsBtn = fsModal.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          if (fsBtn) {
            fsBtn.click();
          } else {
            fsModal.removeAttribute('data-px-fullscreen');
            window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          }
          return;
        }
        if (finaleTimerRef.current !== null || (phaseRef.current === 'playing' && liveRef.current.finaleAnimating)) {
          e.preventDefault();
          return;
        }
        if (activeDeadEnd !== null) {
          e.preventDefault();
          handleRewindDeadEnd();
          return;
        }
        if (pendingTabooPrompt !== null) {
          e.preventDefault();
          handleDeclineTabooRisk();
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
        if (phaseRef.current === 'lobby' || phaseRef.current === 'ending') {
          e.preventDefault();
          handleExitCinema();
          return;
        }
        return;
      }

      if (inInput || phaseRef.current !== 'playing') return;
      if (finaleTimerRef.current !== null) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      // Taboo prompt 1/2 choices
      if (pendingTabooPrompt !== null) {
        if (e.repeat) return;
        if (e.key === '1') {
          e.preventDefault();
          handleConfirmTabooRisk();
          return;
        }
        if (e.key === '2') {
          e.preventDefault();
          handleDeclineTabooRisk();
          return;
        }
        return;
      }

      if (activeMinigame !== null || activeDeadEnd !== null || exitConfirmOpen) return;

      // Signature Live 3-Filter Hotkeys: 1 / 2 / 3 (work anytime during gameplay!)
      if (!e.ctrlKey && !e.metaKey && !e.altKey && !showNotebook && !mobileMenuOpen && !liveRef.current.finaleAnimating) {
        if (e.key === '1') {
          e.preventDefault();
          if (!e.repeat) switchFilter('silent_bw');
          return;
        }
        if (e.key === '2') {
          e.preventDefault();
          if (!e.repeat) switchFilter('retro_arcade');
          return;
        }
        if (e.key === '3') {
          e.preventDefault();
          if (!e.repeat) switchFilter('storybook');
          return;
        }
        if (e.key === 'Tab') {
          e.preventDefault();
          if (!e.repeat) {
            if (!mutedRef.current) horrorAudio.playPaperRustle();
            setShowNotebook(true);
          }
          return;
        }
        if (e.key === 'l' || e.key === 'L') {
          e.preventDefault();
          if (!e.repeat) setShowBacklog((v) => !v);
          return;
        }
      }

      if (modalOpenRef.current) return;

      const inInteractive = Boolean(target?.closest('button, a[href], summary, [role="button"]'));

      if (stageModeRef.current === 'cutscene') {
        if ((e.key === ' ' || e.key === 'Enter') && inInteractive) return;
        if (e.key === ' ' || e.key === 'Enter' || e.key === 'e' || e.key === 'E') {
          e.preventDefault();
          if (!e.repeat) advanceBeatRef.current();
        }
        return;
      }

      if (liveRef.current.finaleAnimating) return;

      const s = liveRef.current;
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        kbLeftKeysRef.current.add(e.key.toLowerCase());
        syncWalkInputs();
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        s.pendingExitRoom = null;
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        kbRightKeysRef.current.add(e.key.toLowerCase());
        syncWalkInputs();
        s.walkTargetX = null;
        s.pendingHotspotId = null;
        s.pendingExitRoom = null;
      } else if (e.key === 'e' || e.key === 'E' || e.key === ' ' || e.key === 'Enter') {
        if ((e.key === ' ' || e.key === 'Enter') && inInteractive) return;
        e.preventDefault();
        if (e.repeat) return;
        const room = CINEMA_ROOMS[s.roomId];
        if (s.nearbyHotspotId) {
          const hs = room.hotspots.find((h) => h.id === s.nearbyHotspotId);
          if (hs) {
            triggerHotspotInteraction(hs);
            return;
          }
        }
        const nextHs = room.hotspots.find(
          (h) =>
            h.kind !== 'taboo' &&
            ((h.clueId && !sessionCluesRef.current.includes(h.clueId)) ||
              (h.testimonyId && !sessionTestimoniesRef.current.includes(h.testimonyId)))
        );
        if (nextHs) {
          s.walkTargetX = Math.max(76, Math.min(564, Math.round(nextHs.x)));
          s.pendingHotspotId = nextHs.id;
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
    activeDeadEnd,
    activeMinigame,
    clearAllWalkInputs,
    exitConfirmOpen,
    handleConfirmTabooRisk,
    handleDeclineTabooRisk,
    handleExitCinema,
    handleRewindDeadEnd,
    hasFreshExternalDialog,
    mobileMenuOpen,
    pendingTabooPrompt,
    syncWalkInputs,
    showBacklog,
    showNotebook,
    switchFilter,
    triggerHotspotInteraction,
  ]);

  // ---- 60fps Canvas Loop with visibilitychange & External Dialog Auto-Pause ----
  useEffect(() => {
    if (phase !== 'playing') return;
    let rafId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsedSec = 0;
    let isOccluded = hasCachedExternalDialog();

    const tick = (now: number) => {
      rafId = 0;
      if (disposed || document.hidden || isOccluded) return;
      const paused = document.hidden || windowBlurredRef.current || isOccluded;
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      const dt = paused ? 0 : rawDt;
      lastTime = now;
      elapsedSec += dt;
      const tSec = elapsedSec;

      const s = liveRef.current;
      const room = CINEMA_ROOMS[s.roomId];
      const occluded = modalOpenRef.current || isOccluded || paused;

      // 1. Decay filter flash
      if (s.filterFlashAlpha > 0) {
        s.filterFlashAlpha = Math.max(0, s.filterFlashAlpha - dt * 3.8);
      }

      // 2. Player movement
      let moving = false;
      if (!occluded && stageModeRef.current === 'explore' && !s.finaleAnimating) {
        const speed = 158;
        if (s.keyLeft && !s.keyRight) {
          s.playerX = Math.max(54, s.playerX - speed * dt);
          s.playerFacing = 'left';
          moving = true;
        } else if (s.keyRight && !s.keyLeft) {
          s.playerX = Math.min(CINEMA_W - 54, s.playerX + speed * dt);
          s.playerFacing = 'right';
          moving = true;
        } else if (s.walkTargetX !== null) {
          const dx = s.walkTargetX - s.playerX;
          if (Math.abs(dx) <= 6) {
            s.playerX = s.walkTargetX;
            s.walkTargetX = null;
            if (s.pendingHotspotId) {
              const targetHs = room.hotspots.find((h) => h.id === s.pendingHotspotId);
              s.pendingHotspotId = null;
              if (targetHs) triggerHotspotInteraction(targetHs);
            } else if (s.pendingExitRoom) {
              const nextRoom = s.pendingExitRoom;
              const fromSide = s.pendingExitFromSide;
              s.pendingExitRoom = null;
              s.pendingExitFromSide = null;
              enterRoom(nextRoom, { fromSide });
            }
          } else {
            s.playerFacing = dx < 0 ? 'left' : 'right';
            s.playerX += Math.sign(dx) * Math.min(Math.abs(dx), speed * dt);
            moving = true;
          }
        }
      } else if (stageModeRef.current === 'cutscene' && s.walkTargetX !== null) {
        const dx = s.walkTargetX - s.playerX;
        if (Math.abs(dx) <= 4) {
          s.playerX = s.walkTargetX;
          s.walkTargetX = null;
        } else {
          s.playerFacing = dx < 0 ? 'left' : 'right';
          s.playerX += Math.sign(dx) * Math.min(Math.abs(dx), 145 * dt);
          moving = true;
        }
      }
      s.playerWalking = moving;

      let playerHopY = 0;
      if (s.playerHopTimer > 0) {
        s.playerHopTimer = Math.max(0, s.playerHopTimer - dt);
        const p = 1 - s.playerHopTimer / Math.max(0.01, s.playerHopDuration);
        playerHopY = Math.sin(p * Math.PI) * 14;
      }

      // 3. Actors interpolation & hop
      for (const a of s.actors) {
        const dx = a.targetX - a.x;
        if (Math.abs(dx) > 2) {
          a.facing = dx < 0 ? 'left' : 'right';
          a.x += Math.sign(dx) * Math.min(Math.abs(dx), 130 * dt);
        } else {
          a.x = a.targetX;
        }
        if (a.hopTimer > 0) {
          a.hopTimer = Math.max(0, a.hopTimer - dt);
          const p = 1 - a.hopTimer / Math.max(0.01, a.hopDuration);
          a.hopOffset = Math.sin(p * Math.PI) * 14;
        } else {
          a.hopOffset = 0;
        }
      }

      // 4. Nearby hotspot proximity check
      let closestId: string | null = null;
      if (stageModeRef.current === 'explore') {
        let bestDist = 76;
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

      // 5. Golden curtain finale animation
      if (s.finaleAnimating) {
        s.finaleProgress = Math.min(1, s.finaleProgress + dt * 0.25);
      }

      // 6. Render 640x360 canvas (at 2x 1280x720 pixel crispness)
      const canvas = canvasRef.current;
      if (canvas && canvas.width > 0 && canvas.height > 0) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          try {
            ctx.scale(2, 2);
            ctx.imageSmoothingEnabled = false;

            const curBeat = activeBeatsRef.current[beatIndexRef.current];
            const isPlayerSpeaking =
              stageModeRef.current === 'cutscene' &&
              Boolean(curBeat && curBeat.speakerId === 'player');

            const actNow = computeCinemaAct(
              sessionCluesRef.current,
              completedMinigamesRef.current
            );
            const actMetaNow = CINEMA_ACTS[actNow];
            const recDoorSide =
              stageModeRef.current === 'explore'
                ? resolveDoorDirection(s.roomId, actMetaNow.targetRoom)
                : null;

            const recHotspot =
              stageModeRef.current === 'explore' && actMetaNow.targetRoom === s.roomId
                ? room.hotspots.find(
                    (h) =>
                      h.kind === 'clue' &&
                      h.clueId &&
                      !sessionCluesRef.current.includes(h.clueId)
                  )?.id ?? null
                : null;

            const doors: CinemaDoorIndicator[] = room.exits.map((ex) => ({
              side: ex.side,
              label: ex.label,
              locked: Boolean(ex.requiresBackstageUnlock && !backstageUnlockedRef.current),
              highlight:
                Boolean(ex.requiresBackstageUnlock && backstageUnlockedRef.current) ||
                recDoorSide === ex.side,
            }));

            const hotspots: CinemaRenderHotspot[] =
              stageModeRef.current === 'explore'
                ? room.hotspots.map((h) => {
                    let hx = h.x;
                    let hy = h.y;
                    let hw = h.w;
                    let hh = h.h;
                    if (h.kind === 'suspect') {
                      const actorId = SUSPECT_HS_TO_ACTOR_ID[h.id];
                      const actor = actorId
                        ? s.actors.find((a) => a.id === actorId && a.visible)
                        : undefined;
                      if (actor) {
                        hx = actor.x;
                        hy = actor.y - 33;
                        hw = 38;
                        hh = 66;
                      }
                    }
                    return {
                      id: h.id,
                      kind: h.kind,
                      x: hx,
                      y: hy,
                      w: hw,
                      h: hh,
                      label: h.label,
                      requiredFilter: h.requiredFilter,
                      completed: Boolean(
                        (h.clueId && sessionCluesRef.current.includes(h.clueId)) ||
                          (h.testimonyId && sessionTestimoniesRef.current.includes(h.testimonyId))
                      ),
                    };
                  })
                : [];

            const renderState: CinemaRenderState = {
              roomId: s.roomId,
              filterId: s.filterId,
              timeSec: tSec,
              playerX: s.playerX,
              facing: s.playerFacing,
              walking: s.playerWalking,
              playerHopY,
              playerSpeaking: isPlayerSpeaking,
              playerName: playerDisplayNameRef.current,
              character: characterRef.current,
              actors: s.actors,
              hotspots,
              hoveredHotspotId: s.hoveredHotspotId,
              nearbyHotspotId: s.nearbyHotspotId,
              walkTargetX: stageModeRef.current === 'explore' ? s.walkTargetX : null,
              doors: stageModeRef.current === 'explore' ? doors : [],
              reelSpliceDone: reelSpliceDoneRef.current,
              prismSyncDone: prismSyncDoneRef.current,
              backstageUnlocked: backstageUnlockedRef.current,
              finaleProgress: s.finaleProgress,
              showHints: showHintsRef.current,
              recommendedDoorSide: recDoorSide,
              recommendedHotspotId: recHotspot,
              filterFlashAlpha: s.filterFlashAlpha,
            };

            renderMidnightCinemaRoom(ctx, renderState);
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

    const onVisibilityChange = () => {
      if (document.hidden) {
        clearAllWalkInputs();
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

    document.addEventListener('visibilitychange', onVisibilityChange);
    schedule();
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      unsubDialogs();
      pauseLoop();
    };
  }, [clearAllWalkInputs, enterRoom, hasCachedExternalDialog, phase, triggerHotspotInteraction]);

  // ---- Canvas Pointer Hit-Testing ----
  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * CINEMA_W,
      y: ((e.clientY - rect.top) / rect.height) * CINEMA_H,
    };
  };

  const pickHitHotspot = (
    hotspots: readonly CinemaHotspotDef[],
    pt: { x: number; y: number },
    pad: number
  ): CinemaHotspotDef | null => {
    let best: CinemaHotspotDef | null = null;
    let bestScore = Infinity;
    for (const hs of hotspots) {
      let box: { x: number; y: number; w: number; h: number };
      let cx = hs.x;
      let cy = hs.y;
      if (hs.kind === 'suspect') {
        const actorId = SUSPECT_HS_TO_ACTOR_ID[hs.id];
        const actor = actorId
          ? liveRef.current.actors.find((a) => a.id === actorId && a.visible)
          : undefined;
        if (actor) {
          box = { x: actor.x - 19, y: actor.y - 66, w: 38, h: 66 };
          cx = actor.x;
          cy = actor.y - 33;
        } else {
          box = { x: hs.x - hs.w / 2, y: hs.y - hs.h / 2, w: hs.w, h: hs.h };
        }
      } else {
        box = { x: hs.x - hs.w / 2, y: hs.y - hs.h / 2, w: hs.w, h: hs.h };
      }
      if (!hitTestCinemaRect(pt, box, pad)) continue;
      const score = Math.hypot(pt.x - cx, pt.y - cy) - (hs.kind === 'suspect' ? 12 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = hs;
      }
    }
    return best;
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (stageModeRef.current !== 'explore' || modalOpenRef.current) return;
    const pt = getCanvasCoords(e);
    if (!pt) return;
    const room = CINEMA_ROOMS[liveRef.current.roomId];
    liveRef.current.hoveredHotspotId = pickHitHotspot(room.hotspots, pt, 3)?.id ?? null;
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (modalOpenRef.current) return;
    if (finaleTimerRef.current !== null || liveRef.current.finaleAnimating) return;
    if (stageModeRef.current === 'cutscene') {
      advanceBeat();
      return;
    }
    const pt = getCanvasCoords(e);
    if (!pt) return;
    const s = liveRef.current;
    const room = CINEMA_ROOMS[s.roomId];

    // 1. Check hotspots (preferring closest center / suspect NPC over backdrop triggers)
    const hitHs = pickHitHotspot(room.hotspots, pt, 3);
    if (hitHs) {
      if (Math.abs(s.playerX - hitHs.x) <= 78) {
        triggerHotspotInteraction(hitHs);
      } else {
        s.walkTargetX = Math.max(76, Math.min(564, Math.round(hitHs.x)));
        s.pendingHotspotId = hitHs.id;
        s.pendingExitRoom = null;
      }
      return;
    }

    // 2. Check left/right exits
    for (const ex of room.exits) {
      if (hitTestCinemaRect(pt, getCinemaDoorRect(ex.side), 3)) {
        const doorX = ex.side === 'left' ? 68 : CINEMA_W - 68;
        if (Math.abs(s.playerX - doorX) <= 84) {
          enterRoom(ex.targetRoom, { fromSide: ex.side });
        } else {
          s.walkTargetX = doorX;
          s.pendingHotspotId = null;
          s.pendingExitRoom = ex.targetRoom;
          s.pendingExitFromSide = ex.side;
        }
        return;
      }
    }

    // 3. Walk to clicked horizontal point
    s.walkTargetX = Math.max(54, Math.min(CINEMA_W - 54, Math.round(pt.x)));
    s.pendingHotspotId = null;
    s.pendingExitRoom = null;
  };

  // ---- Reusable Case File Notebook Modal ----
  const renderNotebookModal = () => {
    if (!showNotebook) return null;
    const cluesSource = phase === 'playing' ? sessionClues : save.discoveredClues;
    const testimoniesSource = phase === 'playing' ? sessionTestimonies : save.collectedTestimonies;

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="午夜影院胶片卷宗"
        className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#06040a]/82"
        onMouseDown={(e) => {
          backdropDownRef.current = e.target === e.currentTarget && e.button === 0;
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget && backdropDownRef.current) {
            setShowNotebook(false);
          }
          backdropDownRef.current = false;
        }}
      >
        <div
          className="px-modal flex max-h-full w-full max-w-xl flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-modal-head flex-nowrap">
            <div className="flex min-w-0 items-center gap-2">
              <BookOpen className="h-4 w-4 shrink-0 text-[var(--px-accent)]" />
              <h2 className="truncate text-sm font-black sm:text-base">
                第 13 排胶片卷宗
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowNotebook(false)}
              className="px-btn shrink-0 !px-2 !py-1"
            >
              <X className="h-3.5 w-3.5" />
              <span>关闭</span>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3 py-2">
            <button
              type="button"
              onClick={() => setNotebookTab('clues')}
              className={`px-btn !text-xs ${notebookTab === 'clues' ? 'px-btn-accent' : ''}`}
            >
              <span>线索物证（{cluesSource.length}/{CINEMA_CLUES.length}）</span>
            </button>
            <button
              type="button"
              onClick={() => setNotebookTab('testimonies')}
              className={`px-btn !text-xs ${notebookTab === 'testimonies' ? 'px-btn-accent' : ''}`}
            >
              <span>影院证词（{testimoniesSource.length}/{CINEMA_TESTIMONIES.length}）</span>
            </button>
            <span className="px-plate ml-auto !py-0.5 !text-[10px] !text-rose-200">
              死局 {discoveredDeadEnds.length}/2
            </span>
          </div>

          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 text-xs">
            {notebookTab === 'clues'
              ? CINEMA_CLUES.map((clue) => {
                  const found = cluesSource.includes(clue.id);
                  const fMeta = CINEMA_FILTERS[clue.filterId];
                  return (
                    <div
                      key={clue.id}
                      className={`px-card p-2.5 !border-2 ${
                        found ? '!border-emerald-400/70' : 'opacity-85'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-black text-[var(--px-badge-fg)]">
                          #{clue.index} {found ? clue.title : '未显影胶片线索'}
                        </span>
                        <div className="flex items-center gap-1">
                          <span className="px-plate !py-0.5 !text-[10px]">
                            {fMeta.badgeEmoji} {fMeta.shortLabel}
                          </span>
                          <span className="px-plate !py-0.5 !text-[10px]">
                            {clue.roomLabel}
                          </span>
                        </div>
                      </div>
                      {found ? (
                        <>
                          <p className="mt-1.5 leading-relaxed">{clue.summary}</p>
                          <p className="mt-1.5 rounded border border-[var(--px-accent)]/50 bg-[var(--px-badge-bg)] px-2 py-1 text-[11px] font-bold text-[var(--px-badge-fg)]">
                            推理笔录：{clue.deductionNote}
                          </p>
                        </>
                      ) : (
                        <p className="mt-1 text-[var(--px-muted)]">
                          前往「{clue.roomLabel}」切换至【{fMeta.shortLabel}】滤镜勘查即可收录。
                        </p>
                      )}
                    </div>
                  );
                })
              : CINEMA_TESTIMONIES.map((t) => {
                  const heard = testimoniesSource.includes(t.id);
                  return (
                    <div
                      key={t.id}
                      className={`px-card p-2.5 !border-2 ${
                        heard ? '!border-emerald-400/70' : 'opacity-85'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <StorySpeakerPortrait
                          speakerId={resolveCinemaPortraitId(t.actorId, character)}
                          speakerName={t.name}
                          size="xs"
                          tone="amber"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <span className="font-black text-[var(--px-badge-fg)]">
                              {t.name} · {t.role}
                            </span>
                            <span className="px-plate !py-0.5 !text-[10px]">{t.roomLabel}</span>
                          </div>
                          <p className="mt-1">{t.bio}</p>
                        </div>
                      </div>
                      {heard ? (
                        <p className="mt-1.5 rounded border border-[var(--px-accent)]/50 bg-[var(--px-badge-bg)] px-2 py-1 text-[11px] text-[var(--px-badge-fg)]">
                          证词：{t.testimony}
                        </p>
                      ) : (
                        <p className="mt-1 text-[11px] text-[var(--px-muted)]">
                          在「{t.roomLabel}」与该角色交谈即可记录证词。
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
  // RENDER: LOBBY PHASE
  // ============================================================================
  if (phase === 'lobby') {
    const savedAct = computeCinemaAct(save.discoveredClues, save.completedMinigames);
    const hasInProgress =
      (save.discoveredClues.length > 0 || save.completedMinigames.length > 0) && !save.cleared;

    return (
      <div
        ref={rootRef}
        data-px-theme="lantern"
        className="game-no-select safe-modal-pad relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#16060b] via-[#260c14] to-[#0f0509] text-[var(--px-fg)]"
      >
        <div
          data-no-fullscreen="true"
          data-gamepad-scope="modal"
          className="px-modal flex max-h-full w-full max-w-2xl flex-col overflow-hidden"
        >
          <div className="px-modal-head flex-nowrap">
            <div className="flex min-w-0 items-center gap-2">
              <button type="button" onClick={handleExitCinema} className="px-btn shrink-0">
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>返回</span>
              </button>
              <div className="flex min-w-0 items-center gap-2">
                <h1 className="truncate text-[13px] font-black sm:text-lg">
                  《{CINEMA_LOBBY_META.title}》
                </h1>
                {save.cleared && (
                  <span className="px-plate inline-flex shrink-0 items-center gap-1 !py-0.5 !text-[11px] text-emerald-300">
                    <PixelUiIcon name="check" size={11} />
                    <span>已谢幕</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 sm:p-4">
            {/* Marquee Banner */}
            <div className="mb-3 border-2 border-[var(--px-accent)] bg-gradient-to-r from-[#2b0912] via-[#4a1220] to-[#2b0912] p-3 text-center">
              <div className="font-mono text-[10px] font-black tracking-tight whitespace-normal break-words text-amber-300 sm:tracking-widest">
                {'★\u00A0MIDNIGHT SCREENING · SEAT 13-13 · 35MM\u00A0★'}
              </div>
              <div className="mt-1 text-xs font-bold text-amber-100 sm:text-sm">
                {CINEMA_LOBBY_META.subtitle}
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                {CINEMA_FILTER_ORDER.map((fid) => {
                  const fm = CINEMA_FILTERS[fid];
                  return (
                    <span key={fid} className="px-plate !py-0.5 !text-[10px]">
                      {fm.badgeEmoji} [{fm.hotkey}] {fm.shortLabel}
                    </span>
                  );
                })}
                <span className="px-plate !py-0.5 !text-[10px] text-amber-200">
                  首通 +{CINEMA_LOBBY_META.firstClearReward} 蜜罐币
                </span>
              </div>
            </div>

            <div className="px-card p-3 text-xs leading-relaxed sm:text-[13px]">
              <p>{CINEMA_LOBBY_META.premise}</p>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => startInvestigation(!hasInProgress)}
                className="px-btn px-btn-accent !min-h-[40px] !py-2 !text-sm"
              >
                <Film className="h-4 w-4" />
                <span>
                  {hasInProgress
                    ? `继续第 ${savedAct}/5 幕放映`
                    : save.cleared
                      ? '重温午夜加映'
                      : '检票入场 · 午夜加映'}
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
                <span>胶片卷宗（{save.discoveredClues.length}/{CINEMA_CLUES.length} 线索）</span>
              </button>
            </div>

            <details className="px-card mt-3 overflow-hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-xs font-bold text-[var(--px-muted)] hover:text-[var(--px-fg)]">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-[var(--px-accent)]" />
                  <span>影院登场角色与 5 大片场情报（点击展开）</span>
                </span>
                <span>▾</span>
              </summary>
              <div className="space-y-2.5 border-t border-[var(--px-card-border)] p-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {CINEMA_TESTIMONIES.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-start gap-2 rounded border border-[var(--px-card-border)] px-2.5 py-2 text-xs"
                    >
                      <StorySpeakerPortrait
                        speakerId={resolveCinemaPortraitId(m.actorId, character)}
                        speakerName={m.name}
                        size="xs"
                        tone="amber"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-black text-[var(--px-badge-fg)]">{m.name}</span>
                          <span className="text-[11px] text-[var(--px-accent)]">{m.role}</span>
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-[var(--px-muted)]">{m.bio}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                  {CINEMA_ROOM_ORDER.map((rid) => {
                    const r = CINEMA_ROOMS[rid];
                    return (
                      <div
                        key={rid}
                        className="rounded border border-[var(--px-card-border)] px-2 py-1.5 text-center"
                      >
                        <div className="text-[10px] font-bold text-[var(--px-accent)]">{r.floorTag}</div>
                        <div className="truncate text-[11px]">{r.name}</div>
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
  // RENDER: TRUE ENDING PHASE (Golden Credits)
  // ============================================================================
  if (phase === 'ending') {
    return (
      <div
        ref={rootRef}
        data-px-theme="lantern"
        className="game-no-select safe-modal-pad relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#240a12] via-[#36131c] to-[#12070c] text-[var(--px-fg)]"
      >
        <div
          data-no-fullscreen="true"
          data-gamepad-scope="modal"
          className="px-modal flex max-h-full w-full max-w-2xl flex-col overflow-hidden"
        >
          <div className="px-modal-head flex-nowrap">
            <div className="flex min-w-0 items-center gap-2">
              <button type="button" onClick={handleExitCinema} className="px-btn shrink-0">
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>返回</span>
              </button>
              <h2 className="truncate text-sm font-black sm:text-lg">
                {CINEMA_ENDING_META.title}
              </h2>
              <span className="px-plate hidden shrink-0 !py-0.5 !text-[10px] sm:inline-flex">
                {CINEMA_ENDING_META.badge}
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 sm:p-4">
            <div className="px-card space-y-2 p-3 text-xs leading-relaxed sm:text-sm">
              <p className="text-[10px] font-black tracking-tight whitespace-normal break-words text-[var(--px-accent)] sm:text-xs sm:tracking-widest">
                {'★\u00A0'}{CINEMA_ENDING_META.subtitle}{'\u00A0★'}
              </p>
              {CINEMA_ENDING_META.epilogue.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2">
              <div className="px-card p-2 text-center">
                <div className="text-[10px] text-[var(--px-muted)]">通关评价</div>
                <div className="text-xs font-black text-[var(--px-badge-fg)] sm:text-sm">
                  5 / 5 幕谢幕
                </div>
              </div>
              <div className="px-card p-2 text-center">
                <div className="text-[10px] text-[var(--px-muted)]">放映机关</div>
                <div className="text-xs font-black text-[var(--px-accent)] sm:text-sm">
                  2 / 2 已校准
                </div>
              </div>
              <div className="px-card p-2 text-center">
                <div className="text-[10px] text-[var(--px-muted)]">
                  {earnedFirstClearCoins > 0 ? '首通奖励' : '首通奖励状态'}
                </div>
                <div className="text-xs font-black text-amber-300 sm:text-sm">
                  {earnedFirstClearCoins > 0
                    ? `+${earnedFirstClearCoins} 蜜罐币`
                    : save.rewardClaimed
                      ? '已领 160 蜜罐币'
                      : '未发放'}
                </div>
              </div>
            </div>

            {toast && (
              <div className="mt-2.5 border-2 border-rose-400/80 bg-rose-950/90 px-3 py-1.5 text-center text-xs font-bold text-rose-100">
                {toast.text}
              </div>
            )}

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => startInvestigation(true)}
                className="px-btn !min-h-[38px] !py-2 !text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>重映午夜场</span>
              </button>
              <button
                type="button"
                onClick={handleExitCinema}
                className="px-btn px-btn-accent !min-h-[38px] !py-2 !text-xs"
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
  // RENDER: PLAYING PHASE (Live 3-Filter Switcher + 640×360 Stage + Docked VN Deck)
  // ============================================================================
  const resolvedSpeakerName =
    currentBeat?.speakerId === 'player' ? playerDisplayName : (currentBeat?.speakerName ?? '');
  const isNarratorBeat = currentBeat?.speakerId === 'narrator';
  const typedText = fullBeatText.slice(0, typedChars);

  const rawBubbleLeftPct = bubbleAnchor ? (bubbleAnchor.x / CINEMA_W) * 100 : 50;
  const bubbleLeftPct = Math.max(24, Math.min(76, rawBubbleLeftPct));
  const rawBubbleBottomPct = bubbleAnchor
    ? ((CINEMA_H - bubbleAnchor.y) / CINEMA_H) * 100 + 6
    : 36;
  const bubbleBottomPct = Math.min(64, Math.max(22, rawBubbleBottomPct));

  const leftExit = currentRoom.exits.find((e) => e.side === 'left') ?? null;
  const rightExit = currentRoom.exits.find((e) => e.side === 'right') ?? null;
  const recommendedDoorSide = resolveDoorDirection(roomId, currentActMeta.targetRoom);
  const currentFilterMeta = CINEMA_FILTERS[filterId];

  const activeDeadEndDef = activeDeadEnd ? CINEMA_DEAD_ENDS[activeDeadEnd] : null;
  const activeTabooDef = pendingTabooPrompt ? CINEMA_DEAD_ENDS[pendingTabooPrompt] : null;

  return (
    <div
      ref={rootRef}
      data-px-theme="lantern"
      className="game-no-select relative flex h-full w-full flex-col overflow-hidden bg-[#100509] text-[var(--px-fg)]"
    >
      {/* DESKTOP / TABLET TOP HUD (With Prominent Live 3-Filter Switcher!) */}
      <header
        ref={headerRef}
        className="px-stage-header z-40 flex shrink-0 flex-nowrap items-center justify-between gap-1.5 px-2.5 py-1.5 text-[11px] sm:px-3 [@media(max-height:480px)]:py-1 max-md:hidden [@media(max-height:540px)]:hidden"
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <button type="button" onClick={handleRequestExitConfirm} className="px-btn shrink-0">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>返回</span>
          </button>
          <button
            type="button"
            onClick={() => setShowNotebook(true)}
            className="px-plate min-w-0 shrink cursor-pointer hover:brightness-110"
            title="查看胶片卷宗 (Tab)"
          >
            <Film className="h-3.5 w-3.5 shrink-0 text-[var(--px-accent)]" />
            <span className="truncate">{currentActMeta.badge}</span>
          </button>
        </div>

        {/* SIGNATURE LIVE 3-FILTER SWITCHER */}
        <div
          role="group"
          aria-label="胶片现实滤镜切换"
          className="flex shrink-0 items-center gap-1 rounded border-2 border-[var(--px-ink)] bg-[#1b080e] p-0.5"
        >
          {CINEMA_FILTER_ORDER.map((fid) => {
            const fm = CINEMA_FILTERS[fid];
            const active = filterId === fid;
            const isActRec = currentActMeta.recommendedFilter === fid && !active;
            return (
              <button
                key={fid}
                type="button"
                onClick={() => switchFilter(fid)}
                aria-pressed={active}
                title={`${fm.fullLabel}（快捷键 ${fm.hotkey}）`}
                className={`px-btn !min-h-[26px] !px-2 !py-0.5 !text-[11px] ${
                  active ? 'px-btn-accent' : isActRec ? 'animate-pulse' : ''
                }`}
              >
                <span>{fm.badgeEmoji}</span>
                <span>{fm.shortLabel}</span>
                <span className="hidden font-mono text-[10px] opacity-75 lg:inline">
                  [{fm.hotkey}]
                </span>
              </button>
            );
          })}
        </div>

        {/* Right Controls */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowHints((v) => !v)}
            className={`px-btn shrink-0 ${showHints ? 'px-btn-accent' : ''}`}
            title="高亮显示本房间热点与跨现实滤镜提示"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{showHints ? '显影开' : '提示'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!mutedRef.current) horrorAudio.playPaperRustle();
              setShowNotebook(true);
            }}
            className="px-btn shrink-0"
            title="查阅胶片卷宗 (Tab)"
          >
            <ScrollText className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              卷宗 {sessionClues.length}/{CINEMA_CLUES.length}
            </span>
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
            className="px-btn px-btn-icon shrink-0"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5 text-rose-300" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </header>

      {/* NARRATIVE CUE + 5-ROOM QUICK BAR (Desktop) */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3 py-1 text-[11px] font-bold [@media(max-height:480px)]:py-0.5 max-md:hidden [@media(max-height:540px)]:hidden">
        <span className="truncate text-[var(--px-badge-fg)]">
          {stageMode === 'cutscene'
            ? `${currentActMeta.badge} · 演出中（点击画面或按 Space 继续）`
            : `下一步：${currentActMeta.cue}`}
        </span>
        <div className="hidden shrink-0 items-center gap-1 lg:flex">
          {CINEMA_ROOM_ORDER.map((rid) => {
            const r = CINEMA_ROOMS[rid];
            const locked = Boolean(r.lockedUntilSync && !backstageUnlocked);
            const active = rid === roomId;
            return (
              <button
                key={rid}
                type="button"
                disabled={stageMode === 'cutscene'}
                onClick={() => enterRoom(rid)}
                className={`px-btn !min-h-[22px] !px-2 !py-0.5 !text-[10px] ${
                  active ? 'px-btn-accent' : locked ? 'opacity-50' : ''
                } disabled:opacity-60`}
              >
                {locked && <Lock className="h-2.5 w-2.5" />}
                <span>{r.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* MAIN 16:9 STAGE + DOCKED PORTRAIT VN DECK */}
      <main className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#0c0408] px-2 py-1.5 max-md:p-0 [@media(max-height:540px)_and_(orientation:landscape)]:p-0 max-md:portrait:flex-col max-md:portrait:justify-start max-md:portrait:gap-2 max-md:portrait:px-2 max-md:portrait:pt-[calc(max(0.5rem,var(--safe-top))+2.6rem)] max-md:portrait:pb-[calc(max(0.5rem,var(--safe-bottom))+0.4rem)]">
        <div className="relative flex h-full w-full items-center justify-center [container-type:size] max-md:portrait:[container-type:normal] max-md:portrait:h-auto max-md:portrait:shrink-0">
          <div className="relative aspect-video h-[min(100cqh,calc(100cqw*9/16))] max-h-full w-[min(100cqw,calc(100cqh*16/9))] max-w-full overflow-hidden border-2 border-amber-400/50 bg-[#0d050a] shadow-[0_0_32px_rgba(0,0,0,0.85)] [container-type:size] max-md:border-0 [@media(max-height:540px)_and_(orientation:landscape)]:border-0 max-md:portrait:[container-type:inline-size] max-md:portrait:h-auto max-md:portrait:w-full max-md:portrait:border-2">
            <canvas
              ref={canvasRef}
              width={CINEMA_W * 2}
              height={CINEMA_H * 2}
              onMouseMove={handleCanvasMouseMove}
              onMouseLeave={() => {
                liveRef.current.hoveredHotspotId = null;
              }}
              onClick={handleCanvasClick}
              onContextMenu={(e) => e.preventDefault()}
              className="pixel-art h-full w-full cursor-pointer"
            />

            {/* Toast Notification */}
            {toast && (
              <div
                className={`pointer-events-none absolute left-1/2 z-30 max-w-[90cqw] -translate-x-1/2 border-2 px-3 py-1 text-center text-[11px] font-black shadow-[3px_3px_0_0_rgba(6,5,12,0.82)] ${
                  stageMode === 'cutscene' && currentBeat && bubbleMode && (isNarratorBeat || !bubbleAnchor)
                    ? 'bottom-3 max-md:portrait:bottom-auto max-md:portrait:top-2'
                    : 'top-2 max-md:top-9 [@media(max-height:540px)_and_(orientation:landscape)]:top-9 max-md:portrait:top-2'
                } ${
                  toast.tone === 'unlock'
                    ? 'border-emerald-400/80 bg-emerald-950/92 text-emerald-100'
                    : toast.tone === 'clue'
                      ? 'border-amber-400/80 bg-amber-950/92 text-amber-100'
                      : toast.tone === 'error'
                        ? 'border-rose-400/85 bg-rose-950/95 text-rose-100'
                        : 'border-amber-300/65 bg-[#1b080e]/92 text-amber-50'
                }`}
              >
                {toast.text}
              </div>
            )}

            {/* FLOATING SPEECH BUBBLE / SUBTITLE OVERLAY (Desktop & Landscape) */}
            <div className="pointer-events-none absolute inset-0 z-20" style={{ containerType: 'size' }}>
              {stageMode === 'cutscene' && currentBeat && bubbleMode && (
                <div
                  onClick={advanceBeat}
                  className="pointer-events-auto absolute z-20 cursor-pointer max-md:portrait:hidden"
                  style={
                    isNarratorBeat || !bubbleAnchor
                      ? {
                          left: '50%',
                          top: 'max(7%, 36px)',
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
                    className={`no-scrollbar max-h-[64cqh] overflow-y-auto border-2 px-2.5 py-1.5 shadow-[4px_4px_0_0_rgba(6,5,12,0.85)] ${
                      isNarratorBeat
                        ? 'border-amber-400/75 bg-[#200a12]/95 text-amber-50'
                        : 'border-[#593318] bg-[#fffbeb]/97 text-[#29170a]'
                    }`}
                    style={{ fontSize: 'clamp(10px, 1.85cqw, 12.5px)', lineHeight: 1.4 }}
                  >
                    <div className="flex items-start gap-2.5">
                      <StorySpeakerPortrait
                        speakerId={resolveCinemaPortraitId(currentBeat.speakerId, character)}
                        speakerName={resolvedSpeakerName}
                        dialogueText={fullBeatText}
                        typedLength={typedChars}
                        isNarrator={isNarratorBeat}
                        size="xs"
                        tone={isNarratorBeat ? 'amber' : 'wood'}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="mb-0.5 flex items-center justify-between gap-1.5">
                          <span
                            className={`truncate rounded px-1.5 py-0.5 text-[0.86em] font-black ${
                              isNarratorBeat
                                ? 'bg-amber-500/20 text-amber-200'
                                : 'bg-[#3d2210] text-[#fef08a]'
                            }`}
                          >
                            {resolvedSpeakerName}
                          </span>
                          <span className="text-[0.8em] opacity-70">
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

              {stageMode === 'cutscene' && currentBeat && !bubbleMode && (
                <div
                  onClick={advanceBeat}
                  className="pointer-events-auto no-scrollbar absolute right-3 bottom-2.5 left-3 z-20 max-h-[54cqh] cursor-pointer overflow-y-auto border-2 border-amber-400/80 bg-[#18070d]/96 px-3.5 py-2 shadow-[4px_4px_0_0_rgba(6,5,12,0.85)] max-md:portrait:hidden"
                >
                  <div className="flex items-start gap-2.5">
                    <StorySpeakerPortrait
                      speakerId={resolveCinemaPortraitId(currentBeat.speakerId, character)}
                      speakerName={resolvedSpeakerName}
                      dialogueText={fullBeatText}
                      typedLength={typedChars}
                      isNarrator={isNarratorBeat}
                      size="sm"
                      tone="amber"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 text-xs font-black text-amber-300">
                        <span className="truncate">{resolvedSpeakerName}</span>
                        <span className="text-[10px] text-amber-200/75">
                          {beatIndex + 1}/{activeBeats.length} · 点击继续 ▼
                        </span>
                      </div>
                      <p className="mt-1 min-h-[2.4em] text-xs leading-relaxed font-bold text-amber-50 sm:text-sm">
                        {typedText}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* DOCKED PORTRAIT VN DIALOGUE & LIVE FILTER DECK (375×460 Portrait Ready!) */}
        <div className="hidden min-h-0 w-full flex-1 flex-col gap-1.5 max-md:portrait:flex">
          {/* Always-accessible 3-Filter Strip on Portrait */}
          <div className="grid shrink-0 grid-cols-3 gap-1">
            {CINEMA_FILTER_ORDER.map((fid) => {
              const fm = CINEMA_FILTERS[fid];
              const active = filterId === fid;
              return (
                <button
                  key={fid}
                  type="button"
                  onClick={() => switchFilter(fid)}
                  className={`px-btn !min-h-[30px] !px-1.5 !py-1 !text-[11px] ${
                    active ? 'px-btn-accent' : ''
                  }`}
                >
                  <span>{fm.badgeEmoji}</span>
                  <span className="truncate">{fm.shortLabel}</span>
                </button>
              );
            })}
          </div>

          {stageMode === 'cutscene' && currentBeat ? (
            <div
              onClick={advanceBeat}
              className="flex min-h-0 flex-1 cursor-pointer flex-col justify-between border-2 border-amber-400/75 bg-[#1b080f]/96 p-2.5 text-amber-50 shadow-[4px_4px_0_0_rgba(6,5,12,0.85)]"
            >
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-amber-400/25 pb-1.5">
                <div className="flex min-w-0 items-center gap-2">
                  <StorySpeakerPortrait
                    speakerId={resolveCinemaPortraitId(currentBeat.speakerId, character)}
                    speakerName={resolvedSpeakerName}
                    dialogueText={fullBeatText}
                    typedLength={typedChars}
                    isNarrator={isNarratorBeat}
                    size="xs"
                    tone="amber"
                  />
                  <span className="truncate rounded bg-[#3d2210] px-2 py-0.5 text-xs font-black text-[#fef08a]">
                    {resolvedSpeakerName}
                  </span>
                </div>
                <span className="font-mono text-[10px] text-amber-200/80">
                  {beatIndex + 1}/{Math.max(1, activeBeats.length)}
                </span>
              </div>
              <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto py-1.5">
                <p className="text-[12.5px] leading-relaxed font-bold break-words whitespace-pre-wrap">
                  {typedText}
                </p>
              </div>
              <div className="flex shrink-0 items-center justify-between gap-2 border-t border-amber-400/25 pt-1.5">
                <span className="text-[10px] text-amber-200/70">轻触继续剧情</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    advanceBeat();
                  }}
                  className="px-btn px-btn-accent !min-h-[28px] !px-3 !py-1 !text-xs"
                >
                  {isTypewriterDone ? '继续 ▶' : '显示全文'}
                </button>
              </div>
            </div>
          ) : (
            <div className="no-scrollbar flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pb-12">
              <div className="border-2 border-amber-400/50 bg-[#1b080f]/94 p-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-black text-amber-200">
                    {currentActMeta.badge} · {currentRoom.name}
                  </span>
                  <span className="px-plate shrink-0 !py-0.5 !text-[10px]">
                    {currentFilterMeta.badgeEmoji} {currentFilterMeta.shortLabel}
                  </span>
                </div>
                <p className="mt-1.5 leading-relaxed font-bold text-amber-100/90">
                  {currentActMeta.cue}
                </p>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* DESKTOP BOTTOM ACTION BAR */}
      <footer className="px-stage-header z-20 flex shrink-0 items-center justify-between gap-2 border-t-[3px] border-b-0 border-[var(--px-ink)] px-2.5 py-1.5 text-xs sm:px-4 [@media(max-height:480px)]:py-1 max-md:hidden [@media(max-height:540px)]:hidden">
        {stageMode === 'cutscene' ? (
          <>
            <div className="flex min-w-0 items-center gap-2 text-[11px] font-bold">
              <span className="truncate text-[var(--px-badge-fg)]">
                {resolvedSpeakerName || currentRoom.name}
              </span>
              <span className="shrink-0 text-[var(--px-muted)]">
                第 {beatIndex + 1}/{Math.max(1, activeBeats.length)} 句
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button type="button" onClick={() => setBubbleMode((v) => !v)} className="px-btn">
                <MessageCircle className="h-3.5 w-3.5" />
                <span>{bubbleMode ? '气泡模式' : '字幕模式'}</span>
              </button>
              <button type="button" onClick={advanceBeat} className="px-btn px-btn-accent">
                <span>{isTypewriterDone ? '继续' : '显示全文'}</span>
                <span className="hidden font-mono text-[10px] opacity-75 sm:inline">[Space]</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="向左走"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch {}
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
                  try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch {}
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
                  className={`px-btn ${recommendedDoorSide === 'left' ? 'px-btn-accent' : ''}`}
                >
                  <DoorOpen className="h-3.5 w-3.5" />
                  <span>← {leftExit.label}</span>
                </button>
              )}
              {rightExit && (
                <button
                  type="button"
                  onClick={() => enterRoom(rightExit.targetRoom, { fromSide: 'right' })}
                  className={`px-btn ${
                    recommendedDoorSide === 'right' ? 'px-btn-accent' : ''
                  } ${rightExit.requiresBackstageUnlock && !backstageUnlocked ? 'opacity-60' : ''}`}
                >
                  {rightExit.requiresBackstageUnlock && !backstageUnlocked && (
                    <Lock className="h-3 w-3" />
                  )}
                  <span>{rightExit.label} →</span>
                  <DoorOpen className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {nearbyHotspot && (
                <button
                  type="button"
                  onClick={() => triggerHotspotInteraction(nearbyHotspot)}
                  className="px-btn px-btn-accent"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{nearbyHotspot.label}</span>
                  <span className="hidden font-mono text-[10px] opacity-75 sm:inline">[E]</span>
                </button>
              )}
              {currentActMeta.targetRoom !== roomId &&
                (currentActMeta.targetRoom !== 'silver_backstage' || backstageUnlocked) && (
                  <button
                    type="button"
                    onClick={() => enterRoom(currentActMeta.targetRoom)}
                    className="px-btn"
                  >
                    <span>前往「{CINEMA_ROOMS[currentActMeta.targetRoom].name}」→</span>
                  </button>
                )}
            </div>
          </>
        )}
      </footer>

      {/* COMPACT / MOBILE FLOATING HUD (568×320 Landscape & 375×460 Portrait) */}
      {!(
        activeDeadEnd !== null ||
        pendingTabooPrompt !== null ||
        exitConfirmOpen ||
        showBacklog ||
        showNotebook ||
        activeMinigame !== null
      ) && (
        <div className="hidden max-md:block [@media(max-height:540px)]:block">
          {/* Top-Left Exit + Room Badge */}
          <div className="fixed top-[max(0.35rem,var(--safe-top))] left-[max(0.35rem,var(--safe-left))] z-30 flex max-w-[calc(100%-82px)] items-center gap-1">
            <button
              type="button"
              onClick={handleRequestExitConfirm}
              className="px-float-pill inline-flex shrink-0 items-center gap-0.5 px-2 py-1 text-[11px] font-black"
            >
              <ArrowLeft className="h-3 w-3" />
              <span>返回</span>
            </button>
            <div className="px-plate truncate !py-1 !text-[10px]">
              {currentRoom.name}
            </div>
            {/* Compact Landscape Filter Pills (Hidden on Portrait where Docked Bar sits below canvas) */}
            <div className="flex items-center gap-0.5 max-md:portrait:hidden">
              {CINEMA_FILTER_ORDER.map((fid) => {
                const fm = CINEMA_FILTERS[fid];
                const active = filterId === fid;
                return (
                  <button
                    key={fid}
                    type="button"
                    onClick={() => switchFilter(fid)}
                    className={`px-btn !min-h-[24px] !px-1.5 !py-0.5 !text-[10px] ${
                      active ? 'px-btn-accent' : ''
                    }`}
                  >
                    {fm.badgeEmoji} {fm.shortLabel.slice(0, 2)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Top-Right Menu Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className={`px-float-pill fixed top-[max(0.35rem,var(--safe-top))] right-[max(0.35rem,var(--safe-right))] inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-black ${
              mobileMenuOpen ? 'z-[55]' : 'z-30'
            }`}
          >
            <span>{mobileMenuOpen ? '收起' : '更多'}</span>
          </button>

          {/* Mobile Drawer */}
          {mobileMenuOpen && (
            <>
              <div
                className="fixed inset-0 z-40 bg-[#06040a]/75"
                onClick={() => setMobileMenuOpen(false)}
              />
              <div
                role="dialog"
                aria-modal="true"
                aria-label="影院快捷菜单"
                className="px-float-drawer fixed top-[calc(max(0.35rem,var(--safe-top))+2.1rem)] right-[max(0.5rem,var(--safe-right))] z-50 max-h-[calc(100%-48px)] w-[min(310px,calc(100%-16px))] space-y-2.5 overflow-y-auto p-2.5 text-xs"
              >
                <div className="px-card p-2 text-[11px] font-bold">
                  <div className="text-[var(--px-accent)]">{currentActMeta.badge}</div>
                  <div className="mt-1 leading-snug">{currentActMeta.cue}</div>
                </div>

                <div className="grid grid-cols-3 gap-1">
                  {CINEMA_FILTER_ORDER.map((fid) => {
                    const fm = CINEMA_FILTERS[fid];
                    return (
                      <button
                        key={fid}
                        type="button"
                        onClick={() => {
                          switchFilter(fid);
                          setMobileMenuOpen(false);
                        }}
                        className={`px-btn !px-1 !py-1 !text-[10px] ${
                          filterId === fid ? 'px-btn-accent' : ''
                        }`}
                      >
                        {fm.badgeEmoji} {fm.shortLabel}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-1">
                  {CINEMA_ROOM_ORDER.map((rid) => {
                    const r = CINEMA_ROOMS[rid];
                    const locked = Boolean(r.lockedUntilSync && !backstageUnlocked);
                    return (
                      <button
                        key={rid}
                        type="button"
                        disabled={stageMode === 'cutscene'}
                        onClick={() => {
                          enterRoom(rid);
                          setMobileMenuOpen(false);
                        }}
                        className={`px-btn !justify-start !text-[11px] ${
                          rid === roomId ? 'px-btn-accent' : locked ? 'opacity-50' : ''
                        }`}
                      >
                        {locked && <Lock className="h-3 w-3 shrink-0" />}
                        <span className="truncate">{r.name}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setShowNotebook(true);
                    }}
                    className="px-btn !text-[11px]"
                  >
                    卷宗 {sessionClues.length}/{CINEMA_CLUES.length}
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
                    提示框：{showHints ? '开' : '关'}
                  </button>
                  <button type="button" onClick={handleToggleMute} className="px-btn !text-[11px]">
                    {muted ? '开启声音' : '静音'}
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmReturnToLobby}
                    className="px-btn col-span-2 !text-[11px]"
                  >
                    返回大厅
                  </button>
                </div>
              </div>
            </>
          )}

          {/* Mobile Bottom Floating D-Pad + Contextual CTA */}
          {stageMode === 'explore' && !mobileMenuOpen && (
            <>
              <div className="fixed bottom-[max(0.4rem,var(--safe-bottom))] left-[max(0.4rem,var(--safe-left))] z-30 flex items-center gap-1">
                <button
                  type="button"
                  aria-label="向左走"
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch {}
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
                  className="px-btn px-btn-icon touch-none select-none !h-9 !w-9"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="向右走"
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch {}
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
                  className="px-btn px-btn-icon touch-none select-none !h-9 !w-9"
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
                <div className="fixed right-[max(0.4rem,var(--safe-right))] bottom-[max(0.4rem,var(--safe-bottom))] z-30 max-w-[calc(100%-164px)]">
                  <button
                    type="button"
                    onClick={() => triggerHotspotInteraction(nearbyHotspot)}
                    className="px-btn px-btn-accent !h-9 max-w-full min-w-0 !px-2.5 !text-[11px]"
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    <span className="max-w-[100px] min-[375px]:max-w-[132px] truncate">{nearbyHotspot.label}</span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* EMBEDDED INTERACTIVE MINIGAME MODALS */}
      {activeMinigame === 'cinema_reel_splice' && (
        <ReelSpliceMinigameModal
          muted={muted}
          onCancel={() => setActiveMinigame(null)}
          onComplete={() => handleMinigameComplete('cinema_reel_splice')}
        />
      )}
      {activeMinigame === 'cinema_prism_sync' && (
        <PrismSyncMinigameModal
          muted={muted}
          onCancel={() => setActiveMinigame(null)}
          onComplete={() => handleMinigameComplete('cinema_prism_sync')}
        />
      )}

      {/* TABOO TRAP CHOICE WARNING MODAL */}
      {activeTabooDef && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeTabooDef.promptTitle}
          className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#090306]/85"
        >
          <div className="px-modal flex max-h-full w-full max-w-md flex-col overflow-hidden">
            <div className="px-modal-head flex-nowrap !bg-[#5c0d1c]">
              <span className="truncate text-sm font-black text-rose-100">
                ⚠ {activeTabooDef.promptTitle}
              </span>
            </div>
            <div className="space-y-3 overflow-y-auto p-3.5 text-xs">
              <p className="leading-relaxed text-amber-50">{activeTabooDef.promptDesc}</p>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={handleConfirmTabooRisk}
                  className="px-btn !min-h-[38px] !whitespace-normal !leading-snug !py-1.5 text-left !border-rose-400 !bg-rose-950/90 !text-rose-100"
                >
                  <span>[1] {activeTabooDef.riskLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDeclineTabooRisk}
                  className="px-btn px-btn-accent !min-h-[38px] !whitespace-normal !leading-snug !py-1.5 text-left"
                >
                  <span>[2] {activeTabooDef.safeLabel}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DRAMATIC SELF-CONTAINED "DEAD END" OVERLAY (Zero Soft-Lock, Instant Rewind!) */}
      {activeDeadEndDef && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeDeadEndDef.title}
          className="safe-modal-pad fixed inset-0 z-[60] flex items-center justify-center"
          style={{ backgroundColor: `${activeDeadEndDef.bgHex}f2` }}
        >
          <div
            className="flex max-h-full w-full max-w-lg flex-col overflow-hidden border-[3px] bg-[#12050a] text-rose-50 shadow-[6px_6px_0_0_rgba(0,0,0,0.9)]"
            style={{ borderColor: activeDeadEndDef.accentHex }}
          >
            <div
              className="flex items-center justify-between border-b-2 px-4 py-2.5"
              style={{
                borderColor: activeDeadEndDef.accentHex,
                backgroundColor: '#260812',
              }}
            >
              <span className="font-mono text-xs font-black tracking-widest text-rose-300">
                {activeDeadEndDef.code}
              </span>
              <span className="font-mono text-[10px] font-bold text-rose-200/80">
                35MM FILM BREAK
              </span>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              <div className="text-center">
                <h2 className="text-lg font-black tracking-wide text-rose-200 sm:text-xl">
                  {activeDeadEndDef.title}
                </h2>
                <p className="mt-1 text-xs font-bold text-rose-300/90">
                  {activeDeadEndDef.subtitle}
                </p>
              </div>

              <div className="border-2 border-rose-500/45 bg-black/55 p-3 text-xs leading-relaxed text-rose-100 sm:text-sm">
                {activeDeadEndDef.epitaph}
              </div>

              <div className="border border-amber-400/50 bg-amber-950/40 p-2.5 text-xs leading-relaxed text-amber-100">
                <strong className="text-amber-300">放映提示：</strong>
                {activeDeadEndDef.hint}
              </div>

              <button
                type="button"
                onClick={handleRewindDeadEnd}
                className="px-btn px-btn-accent w-full !min-h-[42px] !text-sm"
              >
                <RotateCcw className="h-4 w-4" />
                <span>倒带重映（立即返回安全过道）</span>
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
          aria-label="离开午夜影院"
          className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#06040a]/82"
          onMouseDown={(e) => {
            backdropDownRef.current = e.target === e.currentTarget && e.button === 0;
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget && backdropDownRef.current) {
              setExitConfirmOpen(false);
            }
            backdropDownRef.current = false;
          }}
        >
          <div
            className="px-modal flex max-h-full w-full max-w-sm flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head flex-nowrap">
              <span className="text-sm font-black">暂停午夜放映？</span>
            </div>
            <div className="space-y-3 p-3.5 text-xs">
              <p className="leading-relaxed">
                已搜集的线索与机关进度已自动保存，可以随时继续放映。
              </p>
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setExitConfirmOpen(false)}
                  className="px-btn !min-h-[34px]"
                >
                  继续调查
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReturnToLobby}
                  className="px-btn !min-h-[34px]"
                >
                  返回大厅
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExitConfirmOpen(false);
                    handleExitCinema();
                  }}
                  className="px-btn px-btn-accent !min-h-[34px] font-black"
                >
                  返回小镇
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {renderNotebookModal()}

      <StoryBacklogModal
        open={showBacklog}
        onClose={() => setShowBacklog(false)}
        entries={backlog.entries}
        title="《午夜加映：胶片第 13 排》剧情回放"
        theme="mystery"
      />
    </div>
  );
};

export default MidnightCinemaGame;
