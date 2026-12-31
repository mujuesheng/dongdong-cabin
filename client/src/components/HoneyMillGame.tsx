import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  DoorOpen,
  Flame,
  Gavel,
  MessageCircle,
  RotateCcw,
  ScrollText,
  Sparkles,
  Sun,
  Thermometer,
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
import { StudioAudioPlayer } from '../lib/studioAudioPlayer';
import { STUDIO_WORLD_TRACKS } from '../lib/studioMusicCatalog';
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
  computeLinearDoorDirection,
  renderCanvasWayfinder,
  type WayfinderDoorTarget,
  type WayfinderPropTarget,
} from '../lib/mysteryWayfinder';
import {
  BREW_LEADIN_BEATS,
  BREW_SUCCESS_BEATS,
  COURT_LEADIN_BEATS,
  HONEY_FINALE_BEATS,
  HONEY_INTRO_BEATS,
  HONEY_MILL_ACTS,
  HONEY_MILL_CLUES,
  HONEY_MILL_COURT_ROUNDS,
  HONEY_MILL_DETOURS,
  HONEY_MILL_ENDING_META,
  HONEY_MILL_LOBBY_META,
  HONEY_MILL_ROOMS,
  HONEY_MILL_ROOM_ORDER,
  HONEY_MILL_TESTIMONIES,
  computeHoneyMillAct,
  hasAllHoneyMillCourtClues,
  loadHoneyMillSave,
  recordHoneyMillClear,
  recordHoneyMillClue,
  recordHoneyMillDetour,
  recordHoneyMillMinigame,
  recordHoneyMillTestimony,
  resolveHoneyMillTargetRoom,
  saveHoneyMillSave,
  type HoneyMillDetourId,
  type HoneyMillHotspotDef,
  type HoneyMillMinigameId,
  type HoneyMillRoomDef,
  type HoneyMillRoomId,
  type HoneyMillSave,
  type HoneyMillSfxCue,
  type HoneyMillStageCue,
  type HoneyMillStoryBeat,
} from '../lib/honeyMillScript';
import {
  HONEY_FLOOR_Y,
  HONEY_H,
  HONEY_W,
  disposeHoneyMillRendererCaches,
  getHoneyDoorRect,
  getHoneyHotspotRect,
  hitTestHoneyRect,
  renderHoneyMillRoom,
  type HoneyDoorIndicator,
  type HoneyMillRenderState,
  type HoneyRenderActor,
} from '../lib/honeyMillRenderer';

export interface HoneyMillGameProps {
  character: CharacterConfig;
  onExit: () => void;
  onCleared?: () => void;
}

type GamePhase = 'lobby' | 'playing' | 'ending';
type StageMode = 'cutscene' | 'explore';
type CutsceneOrigin =
  | 'intro'
  | 'hotspot'
  | 'brew_leadin'
  | 'brew_success'
  | 'court_leadin'
  | 'finale';

interface LiveHoneyActor extends HoneyRenderActor {
  targetX: number;
  visible: boolean;
  hopTimer: number;
  hopDuration: number;
}

interface LiveHoneyMillState {
  roomId: HoneyMillRoomId;
  playerX: number;
  playerFacing: 'left' | 'right';
  playerWalking: boolean;
  playerHopTimer: number;
  playerHopDuration: number;
  walkTargetX: number | null;
  pendingHotspotId: string | null;
  pendingExitRoom: HoneyMillRoomId | null;
  pendingExitFromSide: 'left' | 'right' | null;
  keyLeft: boolean;
  keyRight: boolean;
  hoveredHotspotId: string | null;
  nearbyHotspotId: string | null;
  actors: LiveHoneyActor[];
  stageCue: HoneyMillStageCue;
  harvestProgress: number;
  finaleAnimating: boolean;
}

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'clue' | 'unlock' | 'error';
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

function buildActorsForRoom(room: HoneyMillRoomDef): LiveHoneyActor[] {
  return room.cast.map((c) => ({
    id: c.id,
    name: c.name,
    title: c.roleTitle,
    species: c.species,
    castMeta: c,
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
  room: HoneyMillRoomDef,
  spawnX?: number,
  facing: 'left' | 'right' = 'right'
): LiveHoneyMillState {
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
    stageCue: room.id === 'windmill_plaza' ? 'windmill_breeze' : 'none',
    harvestProgress: 0,
    finaleAnimating: false,
  };
}

function resolveHoneyPortraitId(speakerId: string, character: CharacterConfig): string {
  if (speakerId === 'player') {
    return resolvePlayerPortraitSpeakerId(character.species);
  }
  switch (speakerId) {
    case 'lin_yue':
      return 'linyue_honey';
    case 'daxiong':
      return 'daxiong';
    case 'aju':
      return 'aju';
    case 'ramian':
      return 'ramian';
    default:
      return speakerId;
  }
}

function resolveHoneyDoorSide(
  currentRoomId: HoneyMillRoomId,
  targetRoomId: HoneyMillRoomId | null
): 'left' | 'right' | null {
  if (!targetRoomId || currentRoomId === targetRoomId) return null;
  const dir = computeLinearDoorDirection(HONEY_MILL_ROOM_ORDER, currentRoomId, targetRoomId);
  return dir === 'left' || dir === 'right' ? dir : null;
}

// ============================================================================
// Embedded Bespoke Minigame #1: 百年蜜酵配比还原台 (`honey_recipe_brew`)
// ============================================================================

interface HoneyRecipeBrewModalProps {
  hasLedgerClue: boolean;
  muted: boolean;
  onComplete: () => void;
  onTriggerSourDetour: () => void;
  onClose: () => void;
}

const HoneyRecipeBrewModal: React.FC<HoneyRecipeBrewModalProps> = ({
  hasLedgerClue,
  muted,
  onComplete,
  onTriggerSourDetour,
  onClose,
}) => {
  const [acacia, setAcacia] = useState(2); // 槐花蜜 target: 4
  const [sakura, setSakura] = useState(2); // 樱花蜜 target: 3
  const [tangerine, setTangerine] = useState(2); // 橘子蜜 target: 3
  const [tempC, setTempC] = useState(40); // Target: 35..37°C (36°C ideal; >=42°C -> sour detour!)
  const [feedback, setFeedback] = useState<string>(
    hasLedgerClue
      ? '手账秘方已同步：槐花 4 · 樱花 3 · 橘子 3，发酵恒温 36°C！'
      : '提示：先调整三花花蜜份数与炉温刻度，感受金蜜香气的共鸣度（阁楼手账里记录着精确比例哦）！'
  );

  const matchScore = useMemo(() => {
    const errA = Math.abs(acacia - 4);
    const errS = Math.abs(sakura - 3);
    const errT = Math.abs(tangerine - 3);
    const errTemp = Math.max(0, Math.abs(tempC - 36) - 1);
    const penalty = errA * 12 + errS * 12 + errT * 12 + errTemp * 7;
    return Math.max(10, Math.min(100, 100 - penalty));
  }, [acacia, sakura, tangerine, tempC]);

  const isExactRatio = acacia === 4 && sakura === 3 && tangerine === 3;
  const isGoldenTemp = tempC >= 35 && tempC <= 37;
  const isOverheated = tempC >= 42;

  const adjustNectar = (
    setter: React.Dispatch<React.SetStateAction<number>>,
    delta: number
  ) => {
    if (!muted) soundEngine.playClick();
    setter((v) => Math.max(0, Math.min(8, v + delta)));
  };

  const adjustTemp = (delta: number) => {
    if (!muted) soundEngine.playClick();
    setTempC((v) => Math.max(28, Math.min(46, v + delta)));
  };

  const submittedRef = useRef(false);

  const handleTestBrew = () => {
    if (submittedRef.current) return;
    if (isOverheated) {
      submittedRef.current = true;
      if (!muted) soundEngine.playHurt();
      onTriggerSourDetour();
      return;
    }
    if (isExactRatio && isGoldenTemp) {
      submittedRef.current = true;
      if (!muted) soundEngine.playSecretUnlock();
      onComplete();
      return;
    }
    if (!muted) soundEngine.playClick();
    const hints: string[] = [];
    if (acacia !== 4) hints.push(acacia < 4 ? '槐花蜜再多添一点' : '槐花蜜略多啦');
    if (sakura !== 3) hints.push(sakura < 3 ? '樱花蜜再补一点' : '樱花蜜稍重啦');
    if (tangerine !== 3) hints.push(tangerine < 3 ? '橘子蜜再加一点' : '橘子蜜稍浓啦');
    if (!isGoldenTemp) hints.push(tempC < 35 ? '炉温太凉发酵不动' : '炉温偏高易发酸');
    setFeedback(`香气契合度 ${matchScore}%：${hints.join('，')}！`);
  };

  const vatColor = isOverheated
    ? '#dc2626'
    : isExactRatio && isGoldenTemp
      ? '#facc15'
      : matchScore >= 75
        ? '#f59e0b'
        : '#d97706';

  return (
    <div
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#1b0e06]/80"
      role="dialog"
      aria-modal="true"
      aria-label="百年蜜酵配比还原台"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && e.button === 0) onClose();
      }}
    >
      <div
        data-no-fullscreen="true"
        className="px-modal flex max-h-full w-full max-w-xl flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-modal-head flex-nowrap">
          <div className="flex min-w-0 items-center gap-2">
            <PixelUiIcon name="honey" size={16} />
            <span className="truncate text-sm font-black tracking-wide">
              百年蜜酵配比还原台 · 调校三花金蜜
            </span>
          </div>
          <button type="button" onClick={onClose} aria-label="关闭" className="px-close shrink-0">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3 text-xs [@media(max-height:480px)]:space-y-1.5 [@media(max-height:480px)]:p-2">
          {/* Live Vat Preview & Aroma Match Bar */}
          <div className="px-card flex items-center gap-3 p-2.5 [@media(max-height:480px)]:p-2">
            <div
              className="relative flex h-14 w-14 shrink-0 flex-col items-center justify-center border-2 border-[var(--px-ink)] shadow-[inset_0_2px_0_rgba(255,255,255,0.4)] [@media(max-height:480px)]:h-11 [@media(max-height:480px)]:w-11"
              style={{ backgroundColor: vatColor }}
            >
              <PixelUiIcon name="honey" size={24} />
              <span className="mt-0.5 rounded bg-[#2a170b]/85 px-1 text-[10px] font-black text-amber-200 tabular-nums">
                {tempC}°C
              </span>
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-black text-[var(--px-fg)]">金蜜香气共鸣度</span>
                <span
                  className={`font-mono font-black tabular-nums ${
                    isOverheated
                      ? 'text-rose-700'
                      : matchScore === 100
                        ? 'text-emerald-700'
                        : 'text-amber-800'
                  }`}
                >
                  {isOverheated ? '过热警报！' : `${matchScore}%`}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden border border-[var(--px-ink)] bg-[#3f220f]">
                <div
                  className="h-full transition-all duration-200"
                  style={{
                    width: `${matchScore}%`,
                    backgroundColor: isOverheated ? '#ef4444' : matchScore === 100 ? '#10b981' : '#f59e0b',
                  }}
                />
              </div>
              <p className="text-[11px] leading-snug font-bold text-[var(--px-muted)]">{feedback}</p>
            </div>
          </div>

          {/* 3 Flower Nectar Controls */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 [@media(max-height:480px)]:grid-cols-3 [@media(max-height:480px)]:gap-1.5">
            {(
              [
                {
                  name: '槐花蜜',
                  desc: '清雅阳光主调',
                  val: acacia,
                  setter: setAcacia,
                  dot: '#fef08a',
                },
                {
                  name: '樱花蜜',
                  desc: '柔甜花香中调',
                  val: sakura,
                  setter: setSakura,
                  dot: '#f9a8d4',
                },
                {
                  name: '橘子蜜',
                  desc: '爽朗柑橘尾韵',
                  val: tangerine,
                  setter: setTangerine,
                  dot: '#fb923c',
                },
              ] as const
            ).map((item) => (
              <div
                key={item.name}
                className="px-card flex flex-col justify-between gap-1.5 p-2 [@media(max-height:480px)]:p-1.5"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1 font-black text-[var(--px-fg)]">
                    <span
                      className="inline-block h-2.5 w-2.5 border border-[var(--px-ink)]"
                      style={{ backgroundColor: item.dot }}
                    />
                    <span>{item.name}</span>
                  </span>
                  <span className="font-mono text-sm font-black text-amber-900 tabular-nums">
                    {item.val} 份
                  </span>
                </div>
                <div className="text-[10px] text-[var(--px-muted)] [@media(max-height:480px)]:hidden">
                  {item.desc}
                </div>
                <div className="flex items-center justify-between gap-1.5">
                  <button
                    type="button"
                    onClick={() => adjustNectar(item.setter, -1)}
                    className="px-btn !min-h-[28px] flex-1 !px-2 !py-0.5 text-sm font-black"
                    aria-label={`减少${item.name}`}
                  >
                    −
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustNectar(item.setter, 1)}
                    className="px-btn !min-h-[28px] flex-1 !px-2 !py-0.5 text-sm font-black"
                    aria-label={`增加${item.name}`}
                  >
                    +
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Fermentation Temperature Control */}
          <div className="px-card space-y-1.5 p-2.5 [@media(max-height:480px)]:p-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 font-black text-[var(--px-fg)]">
                <Thermometer className="h-3.5 w-3.5 text-amber-700" />
                <span>铜炉恒温发酵刻度</span>
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-xs font-black tabular-nums ${
                  isOverheated
                    ? 'border-rose-600 bg-rose-100 text-rose-800'
                    : isGoldenTemp
                      ? 'border-emerald-600 bg-emerald-100 text-emerald-800'
                      : 'border-amber-700 bg-amber-100 text-amber-900'
                }`}
              >
                <Flame className="h-3 w-3" />
                <span>{tempC}°C</span>
                <span>{isOverheated ? '（会变酸！）' : isGoldenTemp ? '（黄金温区）' : ''}</span>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => adjustTemp(-1)}
                className="px-btn !min-h-[30px] !px-2.5"
                aria-label="降温1度"
              >
                −1°C
              </button>
              <input
                type="range"
                min={28}
                max={46}
                step={1}
                value={tempC}
                onChange={(e) => setTempC(Number(e.target.value))}
                aria-label="发酵温度滑块"
                className="h-2 flex-1 cursor-pointer accent-amber-600"
              />
              <button
                type="button"
                onClick={() => adjustTemp(1)}
                className="px-btn !min-h-[30px] !px-2.5"
                aria-label="升温1度"
              >
                +1°C
              </button>
            </div>
          </div>

          {/* Action Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <span className="text-[11px] font-bold text-[var(--px-muted)] tabular-nums">
              当前配比：{acacia} : {sakura} : {tangerine}（总计 {acacia + sakura + tangerine} 份）
            </span>
            <div className="flex items-center gap-2">
              <button type="button" onClick={onClose} className="px-btn !min-h-[34px] [@media(max-height:480px)]:!min-h-[28px]">
                暂且离开
              </button>
              <button
                type="button"
                onClick={handleTestBrew}
                className="px-btn px-btn-accent !min-h-[34px] !px-4 font-black [@media(max-height:480px)]:!min-h-[28px]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>开盖试酿！</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Embedded Bespoke Minigame #2: 风车法庭·异议指证 (`honey_court_objection`)
// ============================================================================

interface HoneyCourtObjectionModalProps {
  character: CharacterConfig;
  discoveredClues: readonly string[];
  initialRound: 0 | 1 | 2;
  muted: boolean;
  onRoundAdvance: (nextRound: 0 | 1 | 2) => void;
  onWrongAccusation: (detourId: HoneyMillDetourId, roundIndex: 0 | 1 | 2) => void;
  onComplete: () => void;
  onClose: () => void;
}

const HoneyCourtObjectionModal: React.FC<HoneyCourtObjectionModalProps> = ({
  character,
  discoveredClues,
  initialRound,
  muted,
  onRoundAdvance,
  onWrongAccusation,
  onComplete,
  onClose,
}) => {
  const [roundIdx, setRoundIdx] = useState<0 | 1 | 2>(initialRound);
  const [selectedClueId, setSelectedClueId] = useState<string | null>(null);
  const [solvedBanner, setSolvedBanner] = useState(false);
  const submittedRef = useRef(false);

  useEffect(() => {
    setRoundIdx(initialRound);
    setSelectedClueId(null);
    setSolvedBanner(false);
    submittedRef.current = false;
  }, [initialRound]);

  const round = HONEY_MILL_COURT_ROUNDS[roundIdx];
  const availableClues = useMemo(
    () => HONEY_MILL_CLUES.filter((c) => discoveredClues.includes(c.id)),
    [discoveredClues]
  );

  const handlePresentEvidence = () => {
    if (!selectedClueId || solvedBanner || submittedRef.current) return;
    if (selectedClueId === round.correctClueId) {
      if (!muted) soundEngine.playSecretUnlock();
      setSolvedBanner(true);
      return;
    }
    submittedRef.current = true;
    if (!muted) soundEngine.playHurt();
    onWrongAccusation(round.detourOnWrongId, roundIdx);
  };

  const handleContinueAfterSolved = () => {
    if (submittedRef.current) return;
    if (!muted) soundEngine.playClick();
    if (roundIdx < 2) {
      const next = (roundIdx + 1) as 0 | 1 | 2;
      setRoundIdx(next);
      setSelectedClueId(null);
      setSolvedBanner(false);
      onRoundAdvance(next);
    } else {
      submittedRef.current = true;
      onComplete();
    }
  };

  return (
    <div
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#1b0e06]/82"
      role="dialog"
      aria-modal="true"
      aria-label="风车法庭·异议指证"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && e.button === 0) onClose();
      }}
    >
      <div
        data-no-fullscreen="true"
        className="px-modal flex max-h-full w-full max-w-2xl flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-modal-head flex-nowrap">
          <div className="flex min-w-0 items-center gap-2">
            <Gavel className="h-4 w-4 shrink-0 text-amber-200" />
            <span className="truncate text-sm font-black tracking-wide">
              风车法庭 · 异议指证（第 {round.round}/3 回合）
            </span>
          </div>
          <button type="button" onClick={onClose} aria-label="关闭" className="px-close shrink-0">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3 text-xs [@media(max-height:480px)]:space-y-1.5 [@media(max-height:480px)]:p-2">
          {/* Witness Statement Card */}
          <div className="px-card flex items-start gap-3 p-2.5 [@media(max-height:480px)]:p-2">
            <StorySpeakerPortrait
              speakerId={resolveHoneyPortraitId(round.witnessId, character)}
              speakerName={round.witnessName}
              dialogueText={solvedBanner ? round.confessionLine : round.statement}
              expression={solvedBanner ? 'surprised' : 'happy'}
              size="md"
              tone="wood"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="rounded bg-[#462410] px-2 py-0.5 text-[11px] font-black text-[#fde59c]">
                  {round.witnessName} · {round.witnessRole}
                </span>
                <span className="text-[10px] font-bold text-[var(--px-muted)]">
                  {round.statementTitle}
                </span>
              </div>
              <p className="text-xs leading-relaxed font-black text-[var(--px-fg)] sm:text-[13px]">
                {round.statement}
              </p>
              {!solvedBanner && (
                <p className="inline-flex items-start gap-1 text-[11px] font-bold text-amber-800">
                  <PixelUiIcon name="sparkle" size={12} className="mt-0.5 shrink-0" />
                  <span>{round.contradictionHint}</span>
                </p>
              )}
            </div>
          </div>

          {solvedBanner ? (
            <div className="space-y-2 border-2 border-amber-600 bg-amber-100/95 p-3 text-[#2a170b]">
              <div className="flex items-center gap-2 text-sm font-black text-amber-900">
                <PixelUiIcon name="star" size={16} />
                <span>异议成立！！</span>
              </div>
              <p className="font-black leading-relaxed">{round.objectionLine}</p>
              <p className="leading-relaxed text-amber-950">{round.rebuttalLine}</p>
              <div className="border-t border-amber-500/50 pt-2 font-bold text-[#462410]">
                {round.witnessName}：{round.confessionLine}
              </div>
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={handleContinueAfterSolved}
                  className="px-btn px-btn-accent !min-h-[36px] !px-4 font-black"
                >
                  <span>{roundIdx < 2 ? `进入第 ${roundIdx + 2}/3 回合 →` : '迎回百年蜜酵 · 揭晓真结局！'}</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 text-[11px] font-black text-[var(--px-muted)]">
                <span>选择一张证物卡，击破证言中的善意误会：</span>
                <span className="tabular-nums">已持证物 {availableClues.length}/6</span>
              </div>

              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 [@media(max-height:480px)_and_(min-width:520px)]:grid-cols-2">
                {availableClues.map((clue) => {
                  const selected = selectedClueId === clue.id;
                  return (
                    <button
                      key={clue.id}
                      type="button"
                      onClick={() => {
                        if (!muted) soundEngine.playClick();
                        setSelectedClueId(clue.id);
                      }}
                      aria-pressed={selected}
                      className={`px-card flex flex-col items-start gap-1 p-2 text-left transition-transform active:scale-[0.99] [@media(max-height:480px)]:p-1.5 ${
                        selected
                          ? '!border-2 !border-amber-600 !bg-amber-100 shadow-[2px_2px_0_0_#462410]'
                          : 'hover:brightness-[0.98]'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-1 font-black text-[var(--px-fg)]">
                          <PixelUiIcon name={selected ? 'star' : 'notes'} size={12} />
                          <span>#{clue.index} {clue.courtTag}</span>
                        </span>
                        <span className="text-[10px] font-bold text-[var(--px-muted)]">
                          {clue.roomLabel}
                        </span>
                      </div>
                      <p className="line-clamp-2 text-[11px] leading-snug text-[var(--px-muted)] [@media(max-height:480px)]:line-clamp-1">
                        {clue.summary}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button type="button" onClick={onClose} className="px-btn !min-h-[34px] [@media(max-height:480px)]:!min-h-[28px]">
                  休庭再查查
                </button>
                <button
                  type="button"
                  disabled={!selectedClueId}
                  onClick={handlePresentEvidence}
                  className="px-btn px-btn-accent !min-h-[36px] !px-4 font-black disabled:opacity-50 [@media(max-height:480px)]:!min-h-[28px]"
                >
                  <Gavel className="h-3.5 w-3.5" />
                  <span>异议！出示证物！</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Main HoneyMillGame Component
// ============================================================================

export const HoneyMillGame: React.FC<HoneyMillGameProps> = ({
  character,
  onExit,
  onCleared,
}) => {
  const [phase, setPhase] = useState<GamePhase>('lobby');
  const [save, setSave] = useState<HoneyMillSave>(() => loadHoneyMillSave());
  const [roomId, setRoomId] = useState<HoneyMillRoomId>('windmill_plaza');
  const [stageMode, setStageMode] = useState<StageMode>('cutscene');
  const [bubbleMode, setBubbleMode] = useState(true);

  // Signature Cozy Aroma Trail Mode (`日光漫步 🌻` <-> `蜜香寻迹 🍯`)
  const [aromaMode, setAromaMode] = useState(false);

  // Cutscene playback state
  const [activeBeats, setActiveBeats] = useState<readonly HoneyMillStoryBeat[]>([]);
  const [beatIndex, setBeatIndex] = useState(0);
  const [cutsceneOrigin, setCutsceneOrigin] = useState<CutsceneOrigin>('intro');
  const [activeHotspot, setActiveHotspot] = useState<HoneyMillHotspotDef | null>(null);
  const [typedChars, setTypedChars] = useState(0);

  // Embedded minigames & comedic detour overlays
  const [activeMinigame, setActiveMinigame] = useState<HoneyMillMinigameId | null>(null);
  const [courtRoundIdx, setCourtRoundIdx] = useState<0 | 1 | 2>(0);
  const [activeDetour, setActiveDetour] = useState<{
    id: HoneyMillDetourId;
    returnTo: 'brew' | 'court';
    roundIdx?: 0 | 1 | 2;
  } | null>(null);

  // Session progress synced with save
  const [sessionClues, setSessionClues] = useState<string[]>(
    () => loadHoneyMillSave().discoveredClues
  );
  const [sessionTestimonies, setSessionTestimonies] = useState<string[]>(
    () => loadHoneyMillSave().collectedTestimonies
  );
  const [completedMinigames, setCompletedMinigames] = useState<string[]>(
    () => loadHoneyMillSave().completedMinigames
  );
  const [nearbyHotspotId, setNearbyHotspotId] = useState<string | null>(null);
  const [showHints, setShowHints] = useState(false);
  const [showWayfinder, setShowWayfinder] = useState(true);

  // Modals & UI helpers
  const [showNotebook, setShowNotebook] = useState(false);
  const [notebookTab, setNotebookTab] = useState<'clues' | 'testimonies'>('clues');
  const [showBacklog, setShowBacklog] = useState(false);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [earnedFirstClearCoins, setEarnedFirstClearCoins] = useState(0);
  const [bubbleAnchor, setBubbleAnchor] = useState<{ x: number; y: number } | null>(null);

  const backlog = useStoryBacklog(220);
  const { pushEntry: pushBacklogEntry, clearEntries: clearBacklogEntries } = backlog;

  // Audio state
  const [muted, setMuted] = useState(() => worldBgmEngine.getStatus().muted);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const bgmPlayerRef = useRef<StudioAudioPlayer | null>(null);

  const handleToggleMute = useCallback(() => {
    const nextMuted = !mutedRef.current;
    mutedRef.current = nextMuted;
    setMuted(nextMuted);
    setInstanceAmbientMuted(nextMuted);
    const externalSilenced = worldBgmEngine.hasExternalMuteOtherThan('honey_mill');
    bgmPlayerRef.current?.setMuted(Boolean(nextMuted || externalSilenced), 0.12);
    if (!nextMuted) {
      unlockInstanceAmbient();
      bgmPlayerRef.current?.unlock();
    }
    if (worldBgmEngine.getStatus().muted !== nextMuted) {
      worldBgmEngine.setMuted(nextMuted);
    }
  }, []);

  // Refs for 60fps loop & lifecycle cleanup
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);
  const liveRef = useRef<LiveHoneyMillState>(createRoomLiveState(HONEY_MILL_ROOMS.windmill_plaza));
  const toastCounterRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const finaleTimerRef = useRef<number | null>(null);
  const hintPulseUntilRef = useRef<number>(0);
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

  // Synced refs for rAF & event handlers
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const stageModeRef = useRef(stageMode);
  stageModeRef.current = stageMode;
  const aromaModeRef = useRef(aromaMode);
  aromaModeRef.current = aromaMode;
  const showHintsRef = useRef(showHints);
  showHintsRef.current = showHints;
  const showWayfinderRef = useRef(showWayfinder);
  showWayfinderRef.current = showWayfinder;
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
  const modalOpen =
    showNotebook ||
    showBacklog ||
    exitConfirmOpen ||
    mobileMenuOpen ||
    activeMinigame !== null ||
    activeDetour !== null;
  const modalOpenRef = useRef(false);
  modalOpenRef.current = modalOpen;

  const currentRoom = HONEY_MILL_ROOMS[roomId];
  const currentBeat = stageMode === 'cutscene' ? (activeBeats[beatIndex] ?? null) : null;
  const playerDisplayName =
    character.nickname?.trim() || (EDITION.isPureGame ? '福瑞侦探' : '东东侦探');
  const characterRef = useRef(character);
  characterRef.current = character;
  const playerDisplayNameRef = useRef(playerDisplayName);
  playerDisplayNameRef.current = playerDisplayName;

  const brewDone =
    completedMinigames.includes('honey_recipe_brew') ||
    sessionClues.includes('clue_golden_seal');
  const courtDone = completedMinigames.includes('honey_court_objection');
  const brewDoneRef = useRef(brewDone);
  brewDoneRef.current = brewDone;
  const courtDoneRef = useRef(courtDone);
  courtDoneRef.current = courtDone;

  const currentActNum = useMemo(
    () => computeHoneyMillAct(sessionClues, completedMinigames),
    [sessionClues, completedMinigames]
  );
  const currentActMeta = HONEY_MILL_ACTS[currentActNum];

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

  const playCueSfx = useCallback(
    (cue?: HoneyMillSfxCue) => {
      if (mutedRef.current || !cue) return;
      switch (cue) {
        case 'toast':
          soundEngine.playTavernClink();
          break;
        case 'sparkle':
          soundEngine.playMagicSparkle();
          break;
        case 'chime':
          soundEngine.playCoinPickup();
          break;
        case 'door':
          soundEngine.playDoorOpen();
          break;
        case 'paper':
          soundEngine.playBountyStamp();
          break;
        case 'click':
        default:
          soundEngine.playClick();
          break;
      }
    },
    []
  );

  const toggleAromaMode = useCallback(() => {
    setAromaMode((prev) => {
      const next = !prev;
      if (!mutedRef.current) soundEngine.playClick();
      pushToast(
        next
          ? '已开启「蜜香寻迹」：金色花粉脚印与花蜜香气轨迹已浮现！'
          : '已切换回「日光漫步」视图。',
        next ? 'clue' : 'info',
        2600
      );
      return next;
    });
  }, [pushToast]);

  // ---- Audio & Global Lifecycle (External Mute + Cozy Ambient + BGM + Renderer Disposal) ----
  useEffect(() => {
    soundEngine.stopBgm();
    worldBgmEngine.setExternalMute(true, 'honey_mill');
    const externalSilencedInit = worldBgmEngine.hasExternalMuteOtherThan('honey_mill');
    setInstanceAmbientExternalMuted(externalSilencedInit);

    const initialBgm = worldBgmEngine.getStatus();
    const player = new StudioAudioPlayer({
      volume: initialBgm.volume,
      volumeCeiling: 0.24,
      muted: Boolean(initialBgm.muted || externalSilencedInit),
    });
    bgmPlayerRef.current = player;
    let lastGlobalMuted = initialBgm.muted;

    const unsubBgm = worldBgmEngine.subscribe((status) => {
      player.setVolume(status.volume, 0.08);
      if (status.muted !== lastGlobalMuted) {
        lastGlobalMuted = status.muted;
        mutedRef.current = status.muted;
        setMuted(status.muted);
      }
      const externalSilenced = worldBgmEngine.hasExternalMuteOtherThan('honey_mill');
      setInstanceAmbientExternalMuted(externalSilenced);
      const effectiveMuted = Boolean(mutedRef.current || status.muted || externalSilenced);
      const scaledAmbientVol = Math.max(0, Math.min(1, status.volume * 0.88));
      player.setMuted(effectiveMuted, 0.12);
      syncInstanceAmbientVolume(scaledAmbientVol);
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
      bgmPlayerRef.current?.dispose(0.15);
      bgmPlayerRef.current = null;
      horrorAudio.dispose();
      stopInstanceAmbient(0.3);
      setInstanceAmbientMuted(Boolean(worldBgmEngine.getStatus().muted));
      worldBgmEngine.setExternalMute(false, 'honey_mill');
      disposeHoneyMillRendererCaches();
      disposePixelcoreLightingResources();
      disposeMysteryCastSpriteCache();
    };
  }, [clearTimers]);

  useEffect(() => {
    const player = bgmPlayerRef.current;
    if (!player) return;
    const status = worldBgmEngine.getStatus();
    const externalSilenced = worldBgmEngine.hasExternalMuteOtherThan('honey_mill');
    setInstanceAmbientExternalMuted(externalSilenced);
    const effectiveMuted = Boolean(muted || status.muted || externalSilenced);
    const scaledAmbientVol = Math.max(0, Math.min(1, status.volume * 0.88));
    player.setMuted(effectiveMuted, 0.15);
    syncInstanceAmbientVolume(scaledAmbientVol);
    setInstanceAmbientMuted(Boolean(muted || status.muted));

    if (phase === 'playing') {
      if (!effectiveMuted) {
        player.unlock();
        unlockInstanceAmbient();
      }
      startInstanceAmbient('honey_mill', scaledAmbientVol);
      player.play(
        {
          id: 'honey-mill-cozy',
          primaryUrl: STUDIO_WORLD_TRACKS.farm.localPath,
          fallbackUrl: STUDIO_WORLD_TRACKS.yard.localPath,
        },
        0.55
      );
    } else {
      player.stop(0.3);
      stopInstanceAmbient(0.35);
    }
  }, [muted, phase]);

  const handleExitHoneyMill = useCallback(() => {
    clearTimers();
    bgmPlayerRef.current?.stop(0.18);
    stopInstanceAmbient(0.25);
    if (!mutedRef.current) soundEngine.playClick();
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
    (beat: HoneyMillStoryBeat | null) => {
      const s = liveRef.current;
      s.stageCue = beat?.stageCue ?? (s.roomId === 'windmill_plaza' ? 'windmill_breeze' : 'none');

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
        setBubbleAnchor({ x: pxTarget, y: HONEY_FLOOR_Y - 88 });
      } else if (beat.speakerId !== 'narrator') {
        const sp = s.actors.find((a) => a.id === beat.speakerId);
        if (sp) {
          setBubbleAnchor({ x: sp.targetX, y: sp.y - 86 });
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
      beats: readonly HoneyMillStoryBeat[],
      origin: CutsceneOrigin,
      hotspot: HoneyMillHotspotDef | null = null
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
      nextRoomId: HoneyMillRoomId,
      opts: { fromSide?: 'left' | 'right' | null; silent?: boolean } = {}
    ) => {
      if (finaleTimerRef.current !== null || liveRef.current.finaleAnimating) return;
      if (nextRoomId === liveRef.current.roomId) return;
      const target = HONEY_MILL_ROOMS[nextRoomId];

      let spawnX = target.defaultSpawnX;
      let facing: 'left' | 'right' = 'right';
      if (opts.fromSide === 'left') {
        spawnX = 548;
        facing = 'left';
      } else if (opts.fromSide === 'right') {
        spawnX = 92;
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
        if (!mutedRef.current) soundEngine.playClick();
        pushToast(`进入 ${target.fullTitle}`, 'info', 2100);
      }
    },
    [applyBeatChoreography, pushToast]
  );

  // ---- Start Run ----
  const startInvestigation = useCallback(
    (resetSession: boolean) => {
      clearTimers();
      const loaded = loadHoneyMillSave();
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
      setActiveMinigame(null);
      setActiveDetour(null);
      setCourtRoundIdx(0);
      setAromaMode(false);
      hintPulseUntilRef.current = 0;

      liveRef.current = createRoomLiveState(
        HONEY_MILL_ROOMS.windmill_plaza,
        HONEY_MILL_ROOMS.windmill_plaza.defaultSpawnX,
        'right'
      );
      clearAllWalkInputs();
      setRoomId('windmill_plaza');
      setNearbyHotspotId(null);
      setActiveHotspot(null);
      setShowNotebook(false);
      setShowBacklog(false);
      setExitConfirmOpen(false);
      setMobileMenuOpen(false);
      if (resetSession) {
        clearBacklogEntries();
      }
      modalOpenRef.current = false;
      setPhase('playing');

      if (resetSession || (initialClues.length === 0 && initialMinigames.length === 0)) {
        launchCutscene(HONEY_INTRO_BEATS, 'intro', null);
      } else {
        setActiveBeats([]);
        setStageMode('explore');
        applyBeatChoreography(null);
        const resumeAct = computeHoneyMillAct(initialClues, initialMinigames);
        pushToast(`继续探案：${HONEY_MILL_ACTS[resumeAct].badge}`, 'info', 2800);
      }
    },
    [applyBeatChoreography, clearAllWalkInputs, clearBacklogEntries, clearTimers, launchCutscene, pushToast]
  );

  // ---- STRICT Persist-Before-Reward Victory Ending ----
  const finalizeVictoryEnding = useCallback(() => {
    if (finaleTimerRef.current !== null) return;
    const prevSave = loadHoneyMillSave();
    const { save: updated, persisted, isFirstClear } = recordHoneyMillClear();

    if (persisted) {
      setSessionClues(updated.discoveredClues);
      sessionCluesRef.current = updated.discoveredClues;
      setCompletedMinigames(updated.completedMinigames);
      completedMinigamesRef.current = updated.completedMinigames;
    }

    if (!persisted) {
      setSave(updated);
      setEarnedFirstClearCoins(0);
      pushToast(
        '存档写入失败（浏览器存储空间不足），本次结案进度与蜜罐币奖励暂未入账，请清理空间后重试。',
        'error',
        4800
      );
    } else if (isFirstClear) {
      const credit = tryAddTownHoneyCoins(HONEY_MILL_LOBBY_META.firstClearReward, {
        skipArcadeMultiplier: true,
      });
      if (credit.ok) {
        setSave(updated);
        setEarnedFirstClearCoins(credit.appliedDelta);
      } else {
        const rolledBack = saveHoneyMillSave({
          ...updated,
          rewardClaimed: prevSave.rewardClaimed,
        });
        setSave(rolledBack);
        setEarnedFirstClearCoins(0);
        pushToast(
          '钱包存档写入失败，首通 160 蜜罐币暂未入账（清理存储空间后再次结案即可领取）！',
          'error',
          4600
        );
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
      setSave(updated);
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

    if (!mutedRef.current) soundEngine.playSecretUnlock();
    koiRef.current?.victoryShower(0.5, 0.42, 48);

    finaleTimerRef.current = window.setTimeout(() => {
      finaleTimerRef.current = null;
      modalOpenRef.current = false;
      setShowNotebook(false);
      setShowBacklog(false);
      setMobileMenuOpen(false);
      setExitConfirmOpen(false);
      setActiveMinigame(null);
      setActiveDetour(null);
      liveRef.current.finaleAnimating = false;
      setPhase('ending');
    }, 900);
  }, [onCleared, pushToast]);

  const startHarvestFinale = useCallback(() => {
    if (finaleTimerRef.current !== null || liveRef.current.finaleAnimating) return;
    setExitConfirmOpen(false);
    if (liveRef.current.roomId !== 'windmill_plaza') {
      liveRef.current = createRoomLiveState(HONEY_MILL_ROOMS.windmill_plaza, 218, 'right');
      setRoomId('windmill_plaza');
    }
    liveRef.current.finaleAnimating = true;
    liveRef.current.walkTargetX = null;
    liveRef.current.pendingHotspotId = null;
    liveRef.current.pendingExitRoom = null;
    launchCutscene(HONEY_FINALE_BEATS, 'finale', null);
    koiRef.current?.burst(0.5, 0.35, '#fbbf24', { count: 32, speed: 140 });
  }, [launchCutscene]);

  // ---- Minigame Completions & Comedic Detours ----
  const handleBrewComplete = useCallback(() => {
    setActiveMinigame(null);
    setActiveDetour(null);
    const nextGames = completedMinigamesRef.current.includes('honey_recipe_brew')
      ? completedMinigamesRef.current
      : [...completedMinigamesRef.current, 'honey_recipe_brew'];
    setCompletedMinigames(nextGames);
    completedMinigamesRef.current = nextGames;
    setSave(recordHoneyMillMinigame('honey_recipe_brew'));

    if (!sessionCluesRef.current.includes('clue_golden_seal')) {
      const nextClues = [...sessionCluesRef.current, 'clue_golden_seal'];
      setSessionClues(nextClues);
      sessionCluesRef.current = nextClues;
      setSave(recordHoneyMillClue('clue_golden_seal'));
      const sealMeta = HONEY_MILL_CLUES.find((c) => c.id === 'clue_golden_seal');
      if (sealMeta) {
        pushBacklogEntry({
          speaker: '案卷物证',
          text: `百年蜜酵复原成功，收录物证 #${sealMeta.index}「${sealMeta.title}」：${sealMeta.summary}`,
          chapter: sealMeta.roomLabel,
          tag: 'clue',
        });
      }
    }

    koiRef.current?.burst(0.52, 0.44, '#fde047', { count: 30, speed: 130 });
    pushToast('36°C 三花黄金蜜酵复原成功！返回「风车广场」开启风车法庭异议指证！', 'unlock', 4000);
    launchCutscene(BREW_SUCCESS_BEATS, 'brew_success', null);
  }, [launchCutscene, pushBacklogEntry, pushToast]);

  const handleCourtComplete = useCallback(() => {
    setActiveMinigame(null);
    setActiveDetour(null);
    const nextGames = completedMinigamesRef.current.includes('honey_court_objection')
      ? completedMinigamesRef.current
      : [...completedMinigamesRef.current, 'honey_court_objection'];
    setCompletedMinigames(nextGames);
    completedMinigamesRef.current = nextGames;
    setSave(recordHoneyMillMinigame('honey_court_objection'));
    koiRef.current?.burst(0.5, 0.4, '#facc15', { count: 34, speed: 140 });
    startHarvestFinale();
  }, [startHarvestFinale]);

  const handleTriggerDetour = useCallback(
    (id: HoneyMillDetourId, returnTo: 'brew' | 'court', roundIdx?: 0 | 1 | 2) => {
      setActiveMinigame(null);
      setSave(recordHoneyMillDetour(id));
      const meta = HONEY_MILL_DETOURS[id];
      pushBacklogEntry({
        speaker: meta.code,
        text: `${meta.title}：${meta.epitaph}`,
        chapter: '风车谷乌龙彩蛋',
        tag: 'choice',
      });
      setActiveDetour({ id, returnTo, roundIdx });
    },
    [pushBacklogEntry]
  );

  const handleRetryFromDetour = useCallback(() => {
    if (!activeDetour) return;
    const { returnTo, roundIdx } = activeDetour;
    setActiveDetour(null);
    if (!mutedRef.current) soundEngine.playClick();
    if (returnTo === 'brew') {
      setActiveMinigame('honey_recipe_brew');
    } else {
      if (typeof roundIdx === 'number') setCourtRoundIdx(roundIdx);
      setActiveMinigame('honey_court_objection');
    }
  }, [activeDetour]);

  // ---- Trigger Hotspot ----
  const startHotspotCutscene = useCallback(
    (hs: HoneyMillHotspotDef) => {
      if (finaleTimerRef.current !== null || liveRef.current.finaleAnimating) return;
      if (stageModeRef.current !== 'explore' || modalOpenRef.current) return;
      const s = liveRef.current;
      const fitted = getHoneyHotspotRect(hs, s.actors.filter((a) => a.visible));
      const hsCenterX = fitted.x + fitted.w / 2;
      const hsCenterY = fitted.y + fitted.h / 2;
      s.walkTargetX = null;
      s.pendingHotspotId = null;
      s.pendingExitRoom = null;
      s.pendingExitFromSide = null;
      s.playerWalking = false;
      s.playerFacing = hsCenterX >= s.playerX ? 'right' : 'left';
      s.playerHopTimer = 0.25;
      s.playerHopDuration = 0.25;

      koiRef.current?.burst(
        hsCenterX / HONEY_W,
        Math.max(0.2, hsCenterY / HONEY_H),
        hs.kind === 'suspect' ? '#38bdf8' : '#fbbf24',
        { count: 16, speed: 110 }
      );

      if (hs.minigameId === 'honey_recipe_brew') {
        if (brewDoneRef.current) {
          setActiveMinigame('honey_recipe_brew');
        } else {
          launchCutscene(BREW_LEADIN_BEATS, 'brew_leadin', hs);
        }
        return;
      }

      if (hs.minigameId === 'honey_court_objection') {
        const needed = [
          'clue_pollen_trail',
          'clue_copper_thermometer',
          'clue_creek_cooling_pot',
        ];
        const missingCount = needed.filter((id) => !sessionCluesRef.current.includes(id)).length;
        if (missingCount > 0 || !brewDoneRef.current) {
          pushToast(
            !brewDoneRef.current
              ? '风车法庭开庭前，请先集齐关键线索并在「熬蜜工坊」完成「百年蜜酵配比还原台」！'
              : `还差 ${missingCount} 份核心证物（木屐脚印 / 42°C温标 / 活溪陶瓮），集齐后即可开庭指证！`,
            'clue',
            4200
          );
          return;
        }
        if (courtDoneRef.current) {
          setCourtRoundIdx(0);
          setActiveMinigame('honey_court_objection');
        } else {
          setCourtRoundIdx(0);
          launchCutscene(COURT_LEADIN_BEATS, 'court_leadin', hs);
        }
        return;
      }

      launchCutscene(hs.beats, 'hotspot', hs);
    },
    [launchCutscene, pushToast]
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

    if (!mutedRef.current) soundEngine.playClick();
    if (beatIndex + 1 < activeBeats.length) {
      const nextIdx = beatIndex + 1;
      setBeatIndex(nextIdx);
      setTypedChars(getInitialTypedChars(activeBeats[nextIdx]?.text.length ?? 0));
      applyBeatChoreography(activeBeats[nextIdx]);
      return;
    }

    // Cutscene ended
    applyBeatChoreography(null);

    if (cutsceneOrigin === 'finale') {
      stageModeRef.current = 'explore';
      setStageMode('explore');
      finalizeVictoryEnding();
      return;
    }

    if (cutsceneOrigin === 'brew_leadin') {
      setStageMode('explore');
      setActiveHotspot(null);
      setActiveMinigame('honey_recipe_brew');
      return;
    }

    if (cutsceneOrigin === 'court_leadin') {
      setStageMode('explore');
      setActiveHotspot(null);
      setCourtRoundIdx(0);
      setActiveMinigame('honey_court_objection');
      return;
    }

    if (cutsceneOrigin === 'hotspot' && activeHotspot) {
      const finishedHs = activeHotspot;
      setActiveHotspot(null);

      if (finishedHs.clueId && !sessionCluesRef.current.includes(finishedHs.clueId)) {
        const nextClues = [...sessionCluesRef.current, finishedHs.clueId];
        setSessionClues(nextClues);
        sessionCluesRef.current = nextClues;
        setSave(recordHoneyMillClue(finishedHs.clueId));
        const clueMeta = HONEY_MILL_CLUES.find((c) => c.id === finishedHs.clueId);
        if (clueMeta) {
          pushToast(`案卷收录：◆ ${clueMeta.title}`, 'clue', 3200);
          pushBacklogEntry({
            speaker: '案卷物证',
            text: `收录物证 #${clueMeta.index}「${clueMeta.title}」：${clueMeta.summary}`,
            chapter: clueMeta.roomLabel,
            tag: 'clue',
          });
        }
      }

      if (
        finishedHs.testimonyId &&
        !sessionTestimoniesRef.current.includes(finishedHs.testimonyId)
      ) {
        const nextTestimonies = [...sessionTestimoniesRef.current, finishedHs.testimonyId];
        setSessionTestimonies(nextTestimonies);
        sessionTestimoniesRef.current = nextTestimonies;
        setSave(recordHoneyMillTestimony(finishedHs.testimonyId));
        const tMeta = HONEY_MILL_TESTIMONIES.find((t) => t.id === finishedHs.testimonyId);
        if (tMeta) {
          pushToast(`已录证言：${tMeta.name}（${tMeta.role}）`, 'info', 2800);
          pushBacklogEntry({
            speaker: tMeta.name,
            speakerId: resolveHoneyPortraitId(tMeta.actorId, character),
            text: `证言收录（${tMeta.role}）：${tMeta.testimony}`,
            chapter: tMeta.roomLabel,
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
    character,
    currentBeat,
    cutsceneOrigin,
    finalizeVictoryEnding,
    fullBeatText.length,
    isTypewriterDone,
    pushBacklogEntry,
    pushToast,
  ]);
  const advanceBeatRef = useRef(advanceBeat);
  advanceBeatRef.current = advanceBeat;

  // Auto-record dialogue beats into Story Backlog
  useEffect(() => {
    if (phase !== 'playing' || stageMode !== 'cutscene' || !currentBeat) return;
    const isPlayer = currentBeat.speakerId === 'player';
    const isNarrator = currentBeat.speakerId === 'narrator';
    pushBacklogEntry({
      speaker: isPlayer ? playerDisplayName : currentBeat.speakerName || '旁白',
      speakerId: isNarrator
        ? undefined
        : resolveHoneyPortraitId(currentBeat.speakerId, character),
      text: currentBeat.text,
      chapter: `${currentActMeta.badge} · ${currentRoom.name}`,
      tag: 'dialogue',
    });
  }, [
    character,
    currentActMeta.badge,
    currentBeat,
    currentRoom.name,
    phase,
    playerDisplayName,
    pushBacklogEntry,
    stageMode,
  ]);

  // Reset all transient state on save-slot switch
  const handleConfirmReturnToLobby = useCallback(() => {
    clearTimers();
    liveRef.current.finaleAnimating = false;
    clearAllWalkInputs();
    modalOpenRef.current = false;
    headerRef.current?.querySelectorAll('details[open]').forEach((d) => {
      d.removeAttribute('open');
    });
    setShowNotebook(false);
    setShowBacklog(false);
    setMobileMenuOpen(false);
    setExitConfirmOpen(false);
    setActiveMinigame(null);
    setActiveDetour(null);
    setPhase('lobby');
  }, [clearAllWalkInputs, clearTimers]);

  onSaveSlotChangedRef.current = () => {
    handleConfirmReturnToLobby();
    const freshSave = loadHoneyMillSave();
    setSave(freshSave);
    setSessionClues(freshSave.discoveredClues);
    sessionCluesRef.current = freshSave.discoveredClues;
    setSessionTestimonies(freshSave.collectedTestimonies);
    sessionTestimoniesRef.current = freshSave.collectedTestimonies;
    setCompletedMinigames(freshSave.completedMinigames);
    completedMinigamesRef.current = freshSave.completedMinigames;
    setAromaMode(false);
    setCourtRoundIdx(0);
    setActiveHotspot(null);
    setNearbyHotspotId(null);
    setActiveBeats([]);
    activeBeatsRef.current = [];
    setBeatIndex(0);
    beatIndexRef.current = 0;
    setTypedChars(0);
    setEarnedFirstClearCoins(0);
    setRoomId('windmill_plaza');
    liveRef.current = createRoomLiveState(HONEY_MILL_ROOMS.windmill_plaza);
    clearBacklogEntries();
    setToast(null);
  };

  // External dialog occlusion tracking (0-reflow)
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

  // Typewriter Timer (Pause-Aware on Hidden / External Dialog Occlusion)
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
  }, [phase, stageMode, currentBeat, beatIndex, fullBeatText, isTypewriterDone, hasCachedExternalDialog]);

  // Clear walk keys & touch inputs whenever leaving explore or opening any internal overlay
  useEffect(() => {
    if (stageMode !== 'explore' || modalOpen || exitConfirmOpen) {
      clearAllWalkInputs();
    }
    if (modalOpen) {
      headerRef.current?.querySelectorAll('details[open]').forEach((d) => {
        d.removeAttribute('open');
      });
    }
  }, [clearAllWalkInputs, stageMode, modalOpen, exitConfirmOpen]);

  useEffect(() => {
    return subscribeVisibleDialogs(() => {
      if (hasCachedExternalDialog()) {
        clearAllWalkInputs();
      }
    });
  }, [clearAllWalkInputs, hasCachedExternalDialog]);

  // Progressive Hint Handler
  const handleRequestHint = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    if (!mutedRef.current) soundEngine.playClick();
    hintPulseUntilRef.current = performance.now() + 5000;
    if (stageModeRef.current === 'cutscene') {
      pushToast('剧场演出中：点击画面或按 Space 继续剧情！', 'info', 2800);
      return;
    }
    const act = computeHoneyMillAct(sessionCluesRef.current, completedMinigamesRef.current);
    const meta = HONEY_MILL_ACTS[act];
    const targetRoomId = resolveHoneyMillTargetRoom(
      sessionCluesRef.current,
      completedMinigamesRef.current
    );
    if (!aromaModeRef.current) {
      setAromaMode(true);
    }
    if (brewDoneRef.current && !hasAllHoneyMillCourtClues(sessionCluesRef.current)) {
      const targetRoomName = HONEY_MILL_ROOMS[targetRoomId].fullTitle;
      pushToast(
        `提示（开庭筹备）：蜜酵试样已就绪！请先前往「${targetRoomName}」补齐法庭核心证物。`,
        'clue',
        4800
      );
      return;
    }
    pushToast(`提示（${meta.badge}）：${meta.cue}`, 'clue', 4800);
  }, [pushToast]);

  // Keyboard Controls (Fullscreen-First Escape + Topmost Dialog Check + WASD/Arrows/E/V/H/Tab)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (hasFreshExternalDialog() && !isElementTopmostDialog(rootRef.current)) return;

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
          if (fsBtn) fsBtn.click();
          else fsModal.removeAttribute('data-px-fullscreen');
          return;
        }
        if (finaleTimerRef.current !== null || liveRef.current.finaleAnimating) {
          e.preventDefault();
          return;
        }
        if (activeDetour !== null) {
          e.preventDefault();
          handleRetryFromDetour();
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
        const openDetails = headerRef.current?.querySelectorAll('details[open]');
        if (openDetails && openDetails.length > 0) {
          e.preventDefault();
          openDetails.forEach((d) => d.removeAttribute('open'));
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
          handleExitHoneyMill();
          return;
        }
        return;
      }

      if (phaseRef.current !== 'playing' || inInput) return;
      if (finaleTimerRef.current !== null) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (exitConfirmOpen) {
        if (!e.repeat && e.key === 'Enter') {
          if (target?.closest('button, a[href], summary, [role="button"]')) return;
          e.preventDefault();
          handleConfirmReturnToLobby();
        }
        return;
      }

      if (modalOpenRef.current) return;

      if (!liveRef.current.finaleAnimating && !e.repeat && (e.key === 'v' || e.key === 'V' || e.key === 'f' || e.key === 'F')) {
        e.preventDefault();
        toggleAromaMode();
        return;
      }
      if (!liveRef.current.finaleAnimating && !e.repeat && (e.key === 'h' || e.key === 'H')) {
        e.preventDefault();
        handleRequestHint();
        return;
      }
      if (!liveRef.current.finaleAnimating && !e.repeat && (e.key === 'l' || e.key === 'L')) {
        e.preventDefault();
        setShowBacklog(true);
        return;
      }
      if (!liveRef.current.finaleAnimating && !e.repeat && e.key === 'Tab') {
        e.preventDefault();
        setShowNotebook(true);
        return;
      }

      const inInteractive = Boolean(target?.closest('button, a[href], summary, [role="button"]'));

      if (stageModeRef.current === 'cutscene') {
        if ((e.key === ' ' || e.key === 'Enter') && inInteractive) return;
        if (e.key === ' ' || e.key === 'Enter' || e.key === 'e' || e.key === 'E') {
          if (e.repeat) return;
          e.preventDefault();
          advanceBeatRef.current();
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
        if (e.repeat) return;
        e.preventDefault();
        const room = HONEY_MILL_ROOMS[s.roomId];
        if (s.nearbyHotspotId) {
          const hs = room.hotspots.find((h) => h.id === s.nearbyHotspotId);
          if (hs) {
            startHotspotCutscene(hs);
            return;
          }
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        kbLeftKeysRef.current.delete(e.key.toLowerCase());
        syncWalkInputs();
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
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
    activeDetour,
    activeMinigame,
    clearAllWalkInputs,
    exitConfirmOpen,
    handleConfirmReturnToLobby,
    handleExitHoneyMill,
    handleRequestHint,
    handleRetryFromDetour,
    hasFreshExternalDialog,
    mobileMenuOpen,
    showBacklog,
    showNotebook,
    startHotspotCutscene,
    syncWalkInputs,
    toggleAromaMode,
  ]);

  // ---- Main 60 FPS Render & Movement Loop (visibilitychange + occlusion auto-pause) ----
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
        document.hidden ||
        documentHiddenRef.current ||
        windowBlurredRef.current ||
        isOccluded;
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      const dt = paused ? 0 : rawDt;
      lastTime = now;
      elapsedSec += dt;
      const tSec = elapsedSec;
      const room = HONEY_MILL_ROOMS[s.roomId];

      // 1. Player horizontal walk
      const moveSpeed = 178;
      let moveDir = 0;
      if (stageModeRef.current === 'explore' && !modalOpenRef.current && !isOccluded) {
        if (s.keyLeft) moveDir -= 1;
        if (s.keyRight) moveDir += 1;
      }

      if (moveDir !== 0) {
        s.playerX = Math.max(58, Math.min(582, s.playerX + moveDir * moveSpeed * dt));
        s.playerFacing = moveDir < 0 ? 'left' : 'right';
        s.playerWalking = true;
      } else if (s.walkTargetX !== null && !modalOpenRef.current && !isOccluded) {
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
              if (targetHs) startHotspotCutscene(targetHs);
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

      // Edge doorway auto-trigger when walking with keys
      if (stageModeRef.current === 'explore' && !modalOpenRef.current && moveDir !== 0) {
        const leftEx = room.exits.find((ex) => ex.side === 'left');
        const rightEx = room.exits.find((ex) => ex.side === 'right');
        if (leftEx && s.playerX <= 62 && moveDir < 0) {
          enterRoom(leftEx.targetRoom, { fromSide: 'left' });
        } else if (rightEx && s.playerX >= 578 && moveDir > 0) {
          enterRoom(rightEx.targetRoom, { fromSide: 'right' });
        }
      }

      // 2. Player & NPC hop arcs + choreographed NPC glides
      if (s.playerHopTimer > 0) s.playerHopTimer = Math.max(0, s.playerHopTimer - dt);
      const playerHopY =
        s.playerHopTimer > 0
          ? Math.sin((1 - s.playerHopTimer / s.playerHopDuration) * Math.PI) * 14
          : 0;

      for (const a of s.actors) {
        const adiff = a.targetX - a.x;
        if (Math.abs(adiff) > 2) {
          a.x += Math.sign(adiff) * Math.min(Math.abs(adiff), 145 * dt);
          a.walking = true;
        } else {
          a.x = a.targetX;
          a.walking = false;
        }
        if (a.hopTimer > 0) {
          a.hopTimer = Math.max(0, a.hopTimer - dt);
          a.hopOffset = Math.sin((1 - a.hopTimer / a.hopDuration) * Math.PI) * 12;
        } else {
          a.hopOffset = 0;
        }
      }

      if (s.finaleAnimating) {
        s.harvestProgress = Math.min(1, s.harvestProgress + dt * 0.45);
      }

      // 3. Proximity detection for nearby interactable hotspot
      const visibleActors = s.actors.filter((a) => a.visible);
      let closestId: string | null = null;
      let closestDist = 72;
      if (stageModeRef.current === 'explore') {
        for (const hs of room.hotspots) {
          const r = getHoneyHotspotRect(hs, visibleActors);
          const d = Math.abs(s.playerX - (r.x + r.w / 2));
          if (d < closestDist) {
            closestDist = d;
            closestId = hs.id;
          }
        }
      }
      if (s.nearbyHotspotId !== closestId) {
        s.nearbyHotspotId = closestId;
        setNearbyHotspotId(closestId);
      }

      // 4. Render 2x crisp canvas
      const canvas = canvasRef.current;
      if (canvas && canvas.width > 0 && canvas.height > 0) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          try {
            ctx.scale(2, 2);
            ctx.imageSmoothingEnabled = false;

            const targetRoomLive = resolveHoneyMillTargetRoom(
              sessionCluesRef.current,
              completedMinigamesRef.current
            );
            const recSide = resolveHoneyDoorSide(s.roomId, targetRoomLive);

            const doors: HoneyDoorIndicator[] = room.exits.map((ex) => ({
              side: ex.side,
              label: ex.label,
              highlight: recSide === ex.side,
            }));

            const hotspots =
              stageModeRef.current === 'explore'
                ? room.hotspots.map((hs) => {
                    const completed = hs.minigameId
                      ? completedMinigamesRef.current.includes(hs.minigameId)
                      : hs.clueId
                        ? sessionCluesRef.current.includes(hs.clueId)
                        : hs.testimonyId
                          ? sessionTestimoniesRef.current.includes(hs.testimonyId)
                          : false;
                    return {
                      id: hs.id,
                      kind: hs.kind,
                      x: hs.x,
                      y: hs.y,
                      w: hs.w,
                      h: hs.h,
                      label: hs.label,
                      completed,
                      aromaGlow: hs.aromaGlow,
                    };
                  })
                : [];

            const beatLive =
              stageModeRef.current === 'cutscene'
                ? (activeBeatsRef.current[beatIndexRef.current] ?? null)
                : null;

            const renderState: HoneyMillRenderState = {
              roomId: s.roomId,
              time: tSec,
              playerX: s.playerX,
              facing: s.playerFacing,
              walking: s.playerWalking,
              character: characterRef.current,
              playerHopY,
              playerSpeaking: Boolean(beatLive && beatLive.speakerId === 'player'),
              playerName: playerDisplayNameRef.current,
              actors: visibleActors,
              hotspots,
              hoveredHotspotId: s.hoveredHotspotId,
              nearbyHotspotId: s.nearbyHotspotId,
              walkTargetX: s.walkTargetX,
              doors,
              aromaMode: aromaModeRef.current,
              brewSolved: brewDoneRef.current,
              courtSolved: courtDoneRef.current,
              showHints: showHintsRef.current,
              stageCue: s.stageCue,
              harvestProgress: s.harvestProgress,
            };

            renderHoneyMillRoom(ctx, renderState);

            // Diegetic Wayfinder in explore mode
            if (stageModeRef.current === 'explore') {
              let doorTarget: WayfinderDoorTarget | null = null;
              let propTarget: WayfinderPropTarget | null = null;

              if (targetRoomLive !== s.roomId) {
                if (recSide) {
                  const immediateExit = room.exits.find((ex) => ex.side === recSide);
                  doorTarget = {
                    side: recSide,
                    targetRoomName: HONEY_MILL_ROOMS[targetRoomLive].name,
                    immediateRoomName: immediateExit?.label,
                  };
                }
              } else {
                const courtReady =
                  brewDoneRef.current && hasAllHoneyMillCourtClues(sessionCluesRef.current);
                const nextObj = room.hotspots.find((h) => {
                  if (h.minigameId && !completedMinigamesRef.current.includes(h.minigameId)) {
                    if (h.minigameId === 'honey_court_objection' && !courtReady) {
                      return false;
                    }
                    return true;
                  }
                  if (h.clueId && !sessionCluesRef.current.includes(h.clueId)) return true;
                  return false;
                });
                if (nextObj) {
                  const fitted = getHoneyHotspotRect(nextObj, visibleActors);
                  propTarget = {
                    x: Math.round(fitted.x + fitted.w / 2),
                    y: Math.max(72, fitted.y),
                    label: nextObj.label,
                    accentHex: nextObj.minigameId ? '#f59e0b' : '#fde047',
                  };
                }
              }

              const strongPulse = now < hintPulseUntilRef.current;
              renderCanvasWayfinder(ctx, HONEY_W, HONEY_H, tSec, {
                enabled: showWayfinderRef.current || strongPulse,
                doorTarget,
                propTarget,
                strongPulse,
              });
            }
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
  }, [enterRoom, hasCachedExternalDialog, phase, startHotspotCutscene]);

  // ---- Canvas Pointer Controls ----
  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * HONEY_W,
      y: ((e.clientY - rect.top) / rect.height) * HONEY_H,
    };
  };

  const findBestHotspotHit = (
    pt: { x: number; y: number },
    hotspots: readonly HoneyMillHotspotDef[],
    visibleActors: HoneyRenderActor[]
  ): { hs: HoneyMillHotspotDef; rect: { x: number; y: number; w: number; h: number } } | null => {
    let best: {
      hs: HoneyMillHotspotDef;
      rect: { x: number; y: number; w: number; h: number };
      score: number;
    } | null = null;
    for (const hs of hotspots) {
      const r = getHoneyHotspotRect(hs, visibleActors);
      if (!hitTestHoneyRect(pt, r, 3)) continue;
      const cx = r.x + r.w / 2;
      const cy = r.y + r.h / 2;
      const score = Math.hypot(pt.x - cx, pt.y - cy) + (hs.kind === 'suspect' ? -8 : 0);
      if (!best || score < best.score) {
        best = { hs, rect: r, score };
      }
    }
    return best ? { hs: best.hs, rect: best.rect } : null;
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const s = liveRef.current;
    if (modalOpenRef.current || stageModeRef.current !== 'explore') {
      s.hoveredHotspotId = null;
      return;
    }
    const pt = getCanvasCoords(e);
    if (!pt) return;
    const room = HONEY_MILL_ROOMS[s.roomId];
    const visibleActors = s.actors.filter((a) => a.visible);
    const hit = findBestHotspotHit(pt, room.hotspots, visibleActors);
    s.hoveredHotspotId = hit ? hit.hs.id : null;
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (modalOpenRef.current || finaleTimerRef.current !== null) return;
    if (stageModeRef.current === 'cutscene') {
      advanceBeat();
      return;
    }
    const pt = getCanvasCoords(e);
    if (!pt) return;
    const s = liveRef.current;
    const room = HONEY_MILL_ROOMS[s.roomId];
    const visibleActors = s.actors.filter((a) => a.visible);

    // 1. Check hotspots first (tight 3px pad, closest center with -8 NPC preference)
    const matched = findBestHotspotHit(pt, room.hotspots, visibleActors);
    if (matched) {
      const { hs, rect: r } = matched;
      const targetX = Math.max(66, Math.min(574, Math.round(r.x + r.w / 2)));
      if (Math.abs(s.playerX - targetX) <= 84) {
        startHotspotCutscene(hs);
      } else {
        s.walkTargetX = targetX;
        s.pendingHotspotId = hs.id;
        s.pendingExitRoom = null;
        s.pendingExitFromSide = null;
      }
      return;
    }

    // 2. Check doorway exits (tight 3px pad)
    for (const ex of room.exits) {
      const dr = getHoneyDoorRect(ex.side);
      if (hitTestHoneyRect(pt, dr, 3)) {
        const doorX = ex.side === 'left' ? 68 : 572;
        if (Math.abs(s.playerX - doorX) <= 78) {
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

    // 3. Walk freely along floor
    s.walkTargetX = Math.max(58, Math.min(582, pt.x));
    s.pendingHotspotId = null;
    s.pendingExitRoom = null;
    s.pendingExitFromSide = null;
  };

  // ---- Shared Case File Notebook Modal ----
  const renderNotebookModal = () => {
    if (!showNotebook) return null;
    const displayClues = phase === 'lobby' ? save.discoveredClues : sessionClues;
    const displayTestimonies = phase === 'lobby' ? save.collectedTestimonies : sessionTestimonies;
    const totalClues = HONEY_MILL_CLUES.length;
    const foundCount = HONEY_MILL_CLUES.filter((c) => displayClues.includes(c.id)).length;
    const pct = Math.round((foundCount / totalClues) * 100);

    return (
      <div
        className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#1b0e06]/78"
        role="dialog"
        aria-modal="true"
        aria-label="风车蜜坊谷探案手账"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget && e.button === 0) setShowNotebook(false);
        }}
      >
        <div
          data-no-fullscreen="true"
          className="px-modal flex max-h-full w-full max-w-2xl flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-modal-head flex-nowrap">
            <div className="flex min-w-0 items-center gap-2">
              <PixelUiIcon name="book" size={16} />
              <span className="truncate text-sm font-black tracking-wide">
                风车蜜坊谷手账 · {currentActMeta.badge}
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

          <div className="border-b-2 border-[var(--px-ink)] bg-[var(--px-bg)] px-3 py-1.5">
            <div className="flex items-center justify-between text-[11px] font-black">
              <span className="tabular-nums">
                已收录证物 {foundCount}/{totalClues} · {pct}%
              </span>
              <span className="text-[10px] text-[var(--px-muted)] tabular-nums">
                乌龙彩蛋 {save.discoveredDetours.length}/2
              </span>
            </div>
            <div className="mt-1 h-2 w-full overflow-hidden border border-[var(--px-ink)] bg-[var(--px-badge-bg)]">
              <div
                className="h-full bg-amber-500 transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          <div className="flex gap-2 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3 py-1.5 text-xs">
            <button
              type="button"
              onClick={() => setNotebookTab('clues')}
              className={`px-btn inline-flex items-center gap-1 tabular-nums ${
                notebookTab === 'clues' ? 'px-btn-accent' : ''
              }`}
            >
              <PixelUiIcon name="notes" size={13} />
              <span>证物卡片（{foundCount}/{totalClues}）</span>
            </button>
            <button
              type="button"
              onClick={() => setNotebookTab('testimonies')}
              className={`px-btn inline-flex items-center gap-1 tabular-nums ${
                notebookTab === 'testimonies' ? 'px-btn-accent' : ''
              }`}
            >
              <PixelUiIcon name="paw" size={13} />
              <span>伙伴证言（{displayTestimonies.length}/{HONEY_MILL_TESTIMONIES.length}）</span>
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 text-xs">
            {notebookTab === 'clues'
              ? HONEY_MILL_CLUES.map((clue) => {
                  const found = displayClues.includes(clue.id);
                  return (
                    <div key={clue.id} className="px-card p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-[var(--px-fg)]">
                          {found ? `◆ #${clue.index} ${clue.title}` : `◇ #${clue.index} 尚未勘查`}
                        </span>
                        <span className="text-[10px] font-bold text-[var(--px-muted)]">
                          {clue.roomLabel}
                        </span>
                      </div>
                      {found ? (
                        <>
                          <p className="mt-1 leading-relaxed text-[var(--px-fg)]">{clue.summary}</p>
                          <p className="mt-1 border-t border-[var(--px-card-border)]/60 pt-1 text-[11px] font-bold text-amber-800">
                            推理笔记：{clue.deductionNote}
                          </p>
                        </>
                      ) : (
                        <p className="mt-1 text-[11px] text-[var(--px-muted)]">
                          前往「{clue.roomLabel}」开启「蜜香寻迹」查验闪亮的花蜜痕迹吧！
                        </p>
                      )}
                    </div>
                  );
                })
              : HONEY_MILL_TESTIMONIES.map((t) => {
                  const collected = displayTestimonies.includes(t.id);
                  return (
                    <div key={t.id} className="px-card flex items-start gap-2.5 p-2.5">
                      <StorySpeakerPortrait
                        speakerId={resolveHoneyPortraitId(t.actorId, character)}
                        speakerName={t.name}
                        size="sm"
                        tone="wood"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-black text-[var(--px-fg)]">
                            {t.name} · {t.role}
                          </span>
                          <span className="text-[10px] text-[var(--px-muted)]">{t.roomLabel}</span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--px-muted)]">{t.bio}</p>
                        <p className="mt-1 border-t border-[var(--px-card-border)]/60 pt-1 font-bold text-[var(--px-fg)]">
                          {collected ? t.testimony : '尚未在对应区域询问该伙伴。'}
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

  // ---- Shared Comedic Detour Overlay (ZERO Jumpscare, Cozy Instant Retry!) ----
  const renderDetourModal = () => {
    if (!activeDetour) return null;
    const meta = HONEY_MILL_DETOURS[activeDetour.id];
    return (
      <div
        className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#231206]/82"
        role="dialog"
        aria-modal="true"
        aria-label={`${meta.code} ${meta.title}`}
      >
        <div
          data-no-fullscreen="true"
          className="px-modal flex max-h-full w-full max-w-lg flex-col overflow-hidden"
        >
          <div className="px-modal-head flex-nowrap">
            <div className="flex min-w-0 items-center gap-2">
              <PixelUiIcon name="sparkle" size={16} />
              <span className="truncate text-sm font-black tracking-wide">
                {meta.code} · {meta.title}
              </span>
            </div>
            <span className="px-plate shrink-0 !py-0.5 !text-[10px]">爆笑小乌龙</span>
          </div>

          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3.5 text-xs">
            <div className="px-card space-y-2 p-3">
              <div className="text-sm font-black text-amber-900">{meta.subtitle}</div>
              <p className="leading-relaxed font-bold text-[var(--px-fg)]">{meta.epitaph}</p>
              <p className="border-t border-[var(--px-card-border)]/70 pt-2 text-[11px] font-bold text-emerald-800">
                {meta.hint}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveDetour(null)}
                className="px-btn !min-h-[34px]"
              >
                先回现场转转
              </button>
              <button
                type="button"
                onClick={handleRetryFromDetour}
                className="px-btn px-btn-accent !min-h-[36px] !px-4 font-black"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{meta.retryLabel}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ============================================================================
  // RENDER: LOBBY PHASE
  // ============================================================================
  if (phase === 'lobby') {
    const savedAct = computeHoneyMillAct(save.discoveredClues, save.completedMinigames);
    const hasInProgressRun =
      !save.cleared && (save.discoveredClues.length > 0 || save.completedMinigames.length > 0);

    return (
      <div
        ref={rootRef}
        data-px-theme="cabin"
        className="game-no-select safe-modal-pad relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#6ec2f7] via-[#fde68a] to-[#d99b43] text-[var(--px-fg)]"
      >
        <KoiParticleOverlay ref={koiRef} />

        <div
          data-no-fullscreen="true"
          data-gamepad-scope="modal"
          className="px-modal flex max-h-full w-full max-w-2xl flex-col overflow-hidden"
        >
          <div className="px-modal-head flex-nowrap gap-1.5">
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={handleExitHoneyMill}
                className="px-btn shrink-0 !px-2 sm:!px-3"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>返回</span>
              </button>
              <div className="px-plate hidden !h-8 !w-8 shrink-0 justify-center !p-0 sm:inline-flex">
                <PixelUiIcon name="honey" size={18} />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-[12.5px] font-black sm:text-base">
                  {HONEY_MILL_LOBBY_META.title}
                </h1>
              </div>
            </div>
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? '开启声音' : '静音'}
              className="px-btn px-btn-icon shrink-0"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-3.5 [@media(max-height:480px)]:space-y-2 [@media(max-height:480px)]:p-2.5">
            <div className="px-card space-y-2 p-3 [@media(max-height:480px)]:p-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {HONEY_MILL_LOBBY_META.tags.map((tag) => (
                  <span key={tag} className="px-plate !py-0.5 !text-[10px]">
                    {tag}
                  </span>
                ))}
              </div>
              <p className="text-xs leading-relaxed font-bold text-[var(--px-fg)] sm:text-[13px]">
                {HONEY_MILL_LOBBY_META.premise}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => startInvestigation(!hasInProgressRun)}
                className="px-btn px-btn-accent !min-h-[40px] !py-2 !text-sm font-black"
              >
                <Sun className="h-4 w-4" />
                <span>
                  {hasInProgressRun
                    ? `继续第 ${savedAct}/4 幕探案`
                    : save.cleared
                      ? '重温风车蜜坊谷'
                      : '踏入风车谷 · 开始探案'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setNotebookTab('clues');
                  setShowNotebook(true);
                }}
                className="px-btn !min-h-[40px] !py-2 !text-xs font-black"
              >
                <BookOpen className="h-4 w-4" />
                <span>
                  探案手账（证物 {save.discoveredClues.length}/6 · 乌龙 {save.discoveredDetours.length}/2）
                </span>
              </button>
            </div>

            <details className="px-card overflow-hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-xs font-bold text-[var(--px-muted)] hover:text-[var(--px-fg)]">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-amber-700" />
                  <span>风车谷四位伙伴与 5 处阳光场景（点击展开）</span>
                </span>
                <span>▾</span>
              </summary>
              <div className="space-y-2.5 border-t border-[var(--px-card-border)] p-2.5">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {HONEY_MILL_TESTIMONIES.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-start gap-2 rounded border border-[var(--px-card-border)] bg-[#fffaf0] p-2 text-xs"
                    >
                      <StorySpeakerPortrait
                        speakerId={resolveHoneyPortraitId(m.actorId, character)}
                        speakerName={m.name}
                        size="xs"
                        tone="wood"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-black text-[var(--px-fg)]">{m.name}</span>
                          <span className="text-[10px] font-bold text-amber-800">{m.role}</span>
                        </div>
                        <p className="mt-0.5 text-[11px] leading-snug text-[var(--px-muted)]">
                          {m.bio}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                  {HONEY_MILL_ROOM_ORDER.map((rid) => {
                    const r = HONEY_MILL_ROOMS[rid];
                    return (
                      <div
                        key={rid}
                        className="rounded border border-[var(--px-card-border)] bg-[#fffaf0] px-2 py-1.5 text-center"
                      >
                        <div className="truncate text-[10px] font-bold text-amber-800">{r.zoneTag}</div>
                        <div className="truncate text-xs font-black text-[var(--px-fg)]">{r.name}</div>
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
  // RENDER: GOLDEN HARVEST FESTIVAL ENDING PHASE
  // ============================================================================
  if (phase === 'ending') {
    return (
      <div
        ref={rootRef}
        data-px-theme="cabin"
        className="game-no-select safe-modal-pad relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#fef08a] via-[#f59e0b] to-[#92400e] text-[var(--px-fg)]"
      >
        <KoiParticleOverlay ref={koiRef} />

        <div
          data-no-fullscreen="true"
          data-gamepad-scope="modal"
          className="px-modal flex max-h-full w-full max-w-2xl flex-col overflow-hidden"
        >
          <div className="px-modal-head flex-nowrap">
            <div className="flex min-w-0 items-center gap-2">
              <button type="button" onClick={handleExitHoneyMill} className="px-btn shrink-0">
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>返回</span>
              </button>
              <div className="px-plate !h-8 !w-8 shrink-0 justify-center !p-0">
                <PixelUiIcon name="trophy" size={18} />
              </div>
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="truncate text-sm font-black sm:text-base">
                  {HONEY_MILL_ENDING_META.title}
                </h2>
                <span className="px-plate hidden shrink-0 items-center gap-1 !py-0.5 !text-[10px] sm:inline-flex">
                  <PixelUiIcon name="crown" size={11} />
                  <span>{HONEY_MILL_ENDING_META.badge}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-3.5 [@media(max-height:480px)]:p-2.5">
            <div className="px-card space-y-1.5 p-3 text-xs leading-relaxed sm:text-sm">
              <p className="text-xs font-black text-amber-800">{HONEY_MILL_ENDING_META.subtitle}</p>
              {HONEY_MILL_ENDING_META.epilogue.map((line, i) => (
                <p key={i} className="font-bold">
                  {line}
                </p>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="px-card p-2 text-center">
                <div className="text-[10px] text-[var(--px-muted)]">探案进度</div>
                <div className="text-sm font-black text-[var(--px-fg)]">4 / 4 幕结案</div>
              </div>
              <div className="px-card p-2 text-center">
                <div className="text-[10px] text-[var(--px-muted)]">核心挑战</div>
                <div className="text-sm font-black text-amber-800">配比 + 法庭</div>
              </div>
              <div className="px-card p-2 text-center">
                <div className="text-[10px] text-[var(--px-muted)]">
                  {earnedFirstClearCoins > 0 ? '首次结案奖励' : '首通蜜罐币奖励'}
                </div>
                <div className="inline-flex items-center justify-center gap-1 text-sm font-black text-amber-700">
                  {earnedFirstClearCoins > 0 ? (
                    <span>+{earnedFirstClearCoins} 蜜罐币</span>
                  ) : save.rewardClaimed ? (
                    <span>已领 160 蜜罐币</span>
                  ) : (
                    <span>未入账</span>
                  )}
                  <PixelUiIcon name="honey" size={13} />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => startInvestigation(true)}
                className="px-btn !min-h-[38px] !py-2 !text-xs font-black"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>重温风车蜜坊谷</span>
              </button>
              <button
                type="button"
                onClick={handleExitHoneyMill}
                className="px-btn px-btn-accent !min-h-[38px] !py-2 !text-xs font-black"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>返回福瑞小镇</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // RENDER: PLAYING PHASE (Sunlit 640x360 Stage + Aroma Trail Mode + Responsive VN Deck)
  // ============================================================================
  const resolvedSpeakerName =
    currentBeat?.speakerId === 'player' ? playerDisplayName : (currentBeat?.speakerName ?? '');
  const isNarratorBeat = currentBeat?.speakerId === 'narrator';
  const typedText = fullBeatText.slice(0, typedChars);

  const rawBubbleLeftPct = bubbleAnchor ? (bubbleAnchor.x / HONEY_W) * 100 : 50;
  const bubbleLeftPct = Math.max(24, Math.min(76, rawBubbleLeftPct));
  const rawBubbleBottomPct = bubbleAnchor
    ? ((HONEY_H - bubbleAnchor.y) / HONEY_H) * 100 + 6
    : 36;
  const bubbleBottomPct = Math.min(64, Math.max(22, rawBubbleBottomPct));

  const leftExit = currentRoom.exits.find((e) => e.side === 'left') ?? null;
  const rightExit = currentRoom.exits.find((e) => e.side === 'right') ?? null;
  const nextActRoomTarget: HoneyMillRoomId | null =
    currentActMeta.targetRoom !== roomId ? currentActMeta.targetRoom : null;
  const recommendedDoorSide = resolveHoneyDoorSide(roomId, nextActRoomTarget);

  return (
    <div
      ref={rootRef}
      data-px-theme="cabin"
      className="game-no-select relative flex h-full w-full flex-col overflow-hidden bg-[#2b170a] text-[var(--px-fg)]"
    >
      <KoiParticleOverlay ref={koiRef} />

      {/* DESKTOP / TABLET TOP HUD */}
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
            title="查看风车蜜坊谷手账 (Tab)"
            className="px-plate min-w-0 shrink cursor-pointer hover:brightness-105"
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span className="truncate">{currentActMeta.badge}</span>
          </button>

          {/* Signature Aroma Trail Mode Toggle */}
          <button
            type="button"
            onClick={toggleAromaMode}
            aria-pressed={aromaMode}
            title="切换 日光漫步 / 蜜香寻迹 视图 (V)"
            className={`px-btn shrink-0 ${aromaMode ? 'px-btn-accent' : ''}`}
          >
            <PixelUiIcon name={aromaMode ? 'honey' : 'sun'} size={13} />
            <span>{aromaMode ? '蜜香寻迹' : '日光漫步'}</span>
          </button>
        </div>

        {/* Center 5-Room Fast-Travel Strip */}
        <div className="hidden shrink-0 items-center gap-1 xl:flex">
          {HONEY_MILL_ROOM_ORDER.map((rid) => {
            const r = HONEY_MILL_ROOMS[rid];
            const active = rid === roomId;
            const roomClues = HONEY_MILL_CLUES.filter((c) => c.roomId === rid);
            const allFound =
              roomClues.length > 0 && roomClues.every((c) => sessionClues.includes(c.id));
            const isActTarget = currentActMeta.targetRoom === rid && !active;
            return (
              <button
                key={rid}
                type="button"
                disabled={stageMode === 'cutscene'}
                onClick={() => enterRoom(rid)}
                data-active={active}
                className={`px-btn !min-h-[24px] !px-2 !py-0.5 !text-[10px] ${
                  active ? 'px-btn-accent' : isActTarget ? 'animate-pulse' : ''
                } disabled:opacity-60`}
              >
                {allFound ? (
                  <CheckCircle2 className="h-2.5 w-2.5 text-emerald-700" />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-600" />
                )}
                <span>{r.name}</span>
              </button>
            );
          })}
        </div>

        {/* Right Controls */}
        <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
          <button
            type="button"
            onClick={handleRequestHint}
            className="px-btn px-btn-accent shrink-0"
            title="获取解谜提示并高亮目标 (H)"
          >
            <PixelUiIcon name="sparkle" size={13} />
            <span>提示</span>
          </button>

          <button
            type="button"
            onClick={() => setShowNotebook(true)}
            className="px-btn shrink-0"
            title="探案手账 (Tab)"
          >
            <ScrollText className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">手账</span>
          </button>

          <StoryBacklogTriggerButton
            count={backlog.count}
            onClick={() => setShowBacklog(true)}
            variant="mystery"
          />

          <details className="relative z-40">
            <summary className="px-btn shrink-0 cursor-pointer list-none">
              <PixelUiIcon name="settings" size={13} />
              <span>工具</span>
              <span className="text-[10px] opacity-75">▾</span>
            </summary>
            <div className="px-card absolute right-0 mt-1.5 flex w-44 flex-col gap-1 p-2 shadow-xl">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.closest('details')?.removeAttribute('open');
                  setShowWayfinder((v) => !v);
                }}
                className={`px-btn !justify-between !text-xs ${showWayfinder ? 'px-btn-accent' : ''}`}
              >
                <span>路径指引</span>
                <span>{showWayfinder ? '开' : '关'}</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.closest('details')?.removeAttribute('open');
                  setShowHints((v) => !v);
                }}
                className={`px-btn !justify-between !text-xs ${showHints ? 'px-btn-accent' : ''}`}
              >
                <span>线索框</span>
                <span>{showHints ? '开' : '关'}</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.closest('details')?.removeAttribute('open');
                  handleToggleMute();
                }}
                className="px-btn !justify-start !text-xs"
              >
                {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                <span>{muted ? '开启声音' : '静音'}</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.closest('details')?.removeAttribute('open');
                  handleConfirmReturnToLobby();
                }}
                className="px-btn !justify-start !text-xs"
              >
                <PixelUiIcon name="guide" size={13} />
                <span>返回大厅</span>
              </button>
            </div>
          </details>
        </div>
      </header>

      {/* NARRATIVE CUE / AROMA NOTE STRIP */}
      <div className="shrink-0 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3 py-1 text-center text-[11px] font-bold [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10px] max-md:hidden [@media(max-height:540px)]:hidden">
        {stageMode === 'cutscene' ? (
          <span className="inline-flex items-center gap-1 text-[var(--px-fg)]">
            <PixelUiIcon name="play" size={12} />
            <span>{currentActMeta.badge} · 剧场演出中（点击画面或按 Space 继续）</span>
          </span>
        ) : aromaMode ? (
          <span className="inline-flex items-center gap-1 text-amber-900">
            <PixelUiIcon name="honey" size={12} />
            <span>蜜香寻迹：{currentRoom.aromaNote}</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-[var(--px-fg)]">
            <PixelUiIcon name="sparkle" size={12} />
            <span>下一步线索：{currentActMeta.cue}</span>
          </span>
        )}
      </div>

      {/* MAIN 16:9 STAGE + PORTRAIT DOCKED VN DECK */}
      <main className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#241308] px-2 py-1.5 max-md:p-0 [@media(max-height:540px)_and_(orientation:landscape)]:p-0 max-md:portrait:flex-col max-md:portrait:justify-start max-md:portrait:gap-2 max-md:portrait:px-2 max-md:portrait:pt-[calc(max(0.5rem,var(--safe-top))+2.5rem)] max-md:portrait:pb-[calc(max(0.75rem,var(--safe-bottom))+0.5rem)]">
        <div className="relative flex h-full w-full items-center justify-center [container-type:size] max-md:portrait:[container-type:normal] max-md:portrait:h-auto max-md:portrait:shrink-0">
          <div className="relative aspect-video h-[min(100cqh,calc(100cqw*9/16))] max-h-full w-[min(100cqw,calc(100cqh*16/9))] max-w-full overflow-hidden border-2 border-amber-400/70 bg-[#2a170b] shadow-[0_0_32px_rgba(0,0,0,0.65)] [container-type:size] max-md:border-0 [@media(max-height:540px)_and_(orientation:landscape)]:border-0 max-md:portrait:[container-type:inline-size] max-md:portrait:h-auto max-md:portrait:w-full max-md:portrait:border-2">
            <canvas
              ref={canvasRef}
              width={HONEY_W * 2}
              height={HONEY_H * 2}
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
                className={`pointer-events-none absolute left-1/2 z-30 max-w-[90cqw] -translate-x-1/2 border-2 px-3 py-1 text-center text-[11px] font-black shadow-[3px_3px_0_0_rgba(24,12,5,0.7)] ${
                  stageMode === 'cutscene' &&
                  currentBeat &&
                  bubbleMode &&
                  (isNarratorBeat || !bubbleAnchor)
                    ? 'bottom-3 max-md:portrait:top-2 max-md:portrait:bottom-auto'
                    : 'top-2 max-md:top-9 [@media(max-height:540px)_and_(orientation:landscape)]:top-9 max-md:portrait:top-2'
                } ${
                  toast.tone === 'unlock'
                    ? 'border-emerald-700 bg-emerald-100/95 text-emerald-950'
                    : toast.tone === 'error'
                      ? 'border-rose-700 bg-rose-100/95 text-rose-950'
                      : toast.tone === 'clue'
                        ? 'border-amber-700 bg-amber-100/95 text-amber-950'
                        : 'border-[#593318] bg-[#fffbeb]/95 text-[#2a170b]'
                }`}
              >
                {toast.text}
              </div>
            )}

            {/* Speech Bubble / Classic Subtitle Overlay */}
            <div className="pointer-events-none absolute inset-0 z-20" style={{ containerType: 'size' }}>
              {stageMode === 'cutscene' && currentBeat && bubbleMode && (
                <div
                  onClick={advanceBeat}
                  className="pointer-events-auto absolute z-20 cursor-pointer transition-all duration-150 max-md:portrait:hidden"
                  style={
                    isNarratorBeat || !bubbleAnchor
                      ? {
                          left: '50%',
                          top: 'max(7%, 38px)',
                          transform: 'translateX(-50%)',
                          width: 'min(420px, 84cqw)',
                        }
                      : {
                          left: `${bubbleLeftPct}%`,
                          bottom: `${bubbleBottomPct}%`,
                          transform: `translateX(-${bubbleLeftPct}%)`,
                          maxWidth: 'min(340px, 66cqw)',
                          minWidth: 'min(168px, 40cqw)',
                        }
                  }
                >
                  <div
                    className={`no-scrollbar overflow-y-auto border-2 px-2.5 py-1.5 shadow-[4px_4px_0_0_rgba(24,12,5,0.75)] ${
                      isNarratorBeat
                        ? 'border-amber-500 bg-[#3a2010]/96 text-amber-50'
                        : 'border-[#593318] bg-[#fffbeb]/98 text-[#29170a]'
                    }`}
                    style={{
                      fontSize: 'clamp(10px, 1.85cqw, 12.5px)',
                      lineHeight: 1.4,
                      maxHeight: 'min(62cqh, calc(100cqh - 46px))',
                    }}
                  >
                    <div className="flex items-start gap-2.5">
                      <StorySpeakerPortrait
                        speakerId={resolveHoneyPortraitId(currentBeat.speakerId, character)}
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
                                ? 'bg-amber-500/25 text-amber-200'
                                : 'bg-[#462410] text-[#fef08a]'
                            }`}
                          >
                            {resolvedSpeakerName}
                          </span>
                          <span className="text-[0.8em] opacity-70">
                            {isTypewriterDone ? '▼' : '…'}
                          </span>
                        </div>
                        <p className="min-h-[2.5em] font-bold break-words whitespace-pre-wrap">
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
                  className="pointer-events-auto no-scrollbar absolute right-3 bottom-2.5 left-3 z-20 max-h-[54cqh] cursor-pointer overflow-y-auto border-2 border-amber-500 bg-[#321b0c]/96 px-3.5 py-2 shadow-[4px_4px_0_0_rgba(20,10,4,0.82)] max-md:portrait:hidden"
                >
                  <div className="flex items-start gap-2.5">
                    <StorySpeakerPortrait
                      speakerId={resolveHoneyPortraitId(currentBeat.speakerId, character)}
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
                        <span className="text-[10px] text-amber-100/80">
                          {beatIndex + 1}/{activeBeats.length} · 点击继续 ▼
                        </span>
                      </div>
                      <p className="mt-1 min-h-[2.5em] text-xs leading-relaxed font-bold text-amber-50 sm:text-sm">
                        {typedText}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* DOCKED PORTRAIT VISUAL-NOVEL DECK (`375x460` & narrow mobile portrait) */}
        <div className="hidden min-h-0 w-full flex-1 flex-col max-md:portrait:flex">
          {stageMode === 'cutscene' && currentBeat ? (
            <div
              onClick={advanceBeat}
              className="flex min-h-0 flex-1 cursor-pointer flex-col justify-between border-2 border-[#6b3d1e] bg-[#fff6e0] p-2.5 text-[#3b210e] shadow-[4px_4px_0_0_rgba(24,12,5,0.65)]"
            >
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#c99558] pb-1.5">
                <div className="flex min-w-0 items-center gap-2">
                  <StorySpeakerPortrait
                    speakerId={resolveHoneyPortraitId(currentBeat.speakerId, character)}
                    speakerName={resolvedSpeakerName}
                    dialogueText={fullBeatText}
                    typedLength={typedChars}
                    isNarrator={isNarratorBeat}
                    size="sm"
                    tone="wood"
                  />
                  <div className="min-w-0">
                    <span className="inline-block max-w-full truncate rounded bg-[#462410] px-2 py-0.5 text-xs font-black text-[#fef08a]">
                      {resolvedSpeakerName}
                    </span>
                    <div className="mt-0.5 font-mono text-[10px] font-bold text-[#784c28] tabular-nums">
                      {beatIndex + 1}/{Math.max(1, activeBeats.length)}
                    </div>
                  </div>
                </div>
                <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                  <StoryBacklogTriggerButton
                    count={backlog.count}
                    onClick={() => setShowBacklog(true)}
                    variant="compact"
                  />
                </div>
              </div>

              <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto py-1.5">
                <p className="text-[13px] leading-relaxed font-bold break-words whitespace-pre-wrap">
                  {typedText}
                </p>
              </div>

              <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#c99558] pt-1.5">
                <span className="text-[11px] font-bold text-[#784c28]">轻触推进剧情</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    advanceBeat();
                  }}
                  className="px-btn px-btn-accent !px-3.5 !py-1 font-black"
                >
                  <span>{isTypewriterDone ? '继续 ▶' : '显示全文'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="no-scrollbar flex min-h-0 flex-1 flex-col justify-start overflow-y-auto pb-14">
              <div className="flex flex-col gap-2 border-2 border-[#6b3d1e] bg-[#fff6e0] p-2.5 text-[#3b210e] shadow-[4px_4px_0_0_rgba(24,12,5,0.65)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-black">
                    {currentActMeta.badge} · {currentRoom.name}
                  </span>
                  <button
                    type="button"
                    onClick={toggleAromaMode}
                    className={`px-btn !min-h-[26px] !px-2 !py-0.5 !text-[10px] ${
                      aromaMode ? 'px-btn-accent' : ''
                    }`}
                  >
                    <PixelUiIcon name={aromaMode ? 'honey' : 'sun'} size={11} />
                    <span>{aromaMode ? '蜜香寻迹' : '日光漫步'}</span>
                  </button>
                </div>
                <p className="text-xs leading-relaxed font-bold text-[#5c3115]">
                  {aromaMode ? `蜜香寻迹：${currentRoom.aromaNote}` : `提示：${currentActMeta.cue}`}
                </p>
                <div className="flex items-center justify-between text-[10px] font-bold text-[#784c28] tabular-nums">
                  <span>
                    证物 {sessionClues.length}/6 · 证言 {sessionTestimonies.length}/4
                  </span>
                  <span>点场景热点或用下方按键</span>
                </div>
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
              <span className="truncate text-[var(--px-head-fg)]">
                {resolvedSpeakerName || currentRoom.name}
              </span>
              <span className="shrink-0 text-amber-200/80 tabular-nums">
                第 {beatIndex + 1}/{Math.max(1, activeBeats.length)} 句
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setBubbleMode((v) => !v)}
                className="px-btn"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>{bubbleMode ? '气泡模式' : '字幕模式'}</span>
              </button>
              <button type="button" onClick={advanceBeat} className="px-btn px-btn-accent font-black">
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
                  className={`px-btn ${
                    recommendedDoorSide === 'left' ? 'px-btn-accent animate-pulse' : ''
                  }`}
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
                    recommendedDoorSide === 'right' ? 'px-btn-accent animate-pulse' : ''
                  }`}
                >
                  <span>{rightExit.label} →</span>
                  <DoorOpen className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
              {nearbyHotspot && (
                <button
                  type="button"
                  onClick={() => startHotspotCutscene(nearbyHotspot)}
                  className="px-btn px-btn-accent font-black"
                >
                  <PixelUiIcon name="sparkle" size={13} />
                  <span>{nearbyHotspot.label}</span>
                  <span className="hidden font-mono text-[10px] opacity-75 sm:inline">[E]</span>
                </button>
              )}

              {nextActRoomTarget && (
                <button
                  type="button"
                  onClick={() => enterRoom(nextActRoomTarget)}
                  className="px-btn px-btn-accent"
                >
                  <Compass className="h-3.5 w-3.5" />
                  <span>前往「{HONEY_MILL_ROOMS[nextActRoomTarget].name}」→</span>
                </button>
              )}
            </div>
          </>
        )}
      </footer>

      {/* MOBILE & COMPACT LANDSCAPE (`568x320` & `375x460`) FLOATING HUD */}
      {!(
        activeDetour !== null ||
        exitConfirmOpen ||
        showBacklog ||
        showNotebook ||
        activeMinigame !== null
      ) && (
        <div className="hidden max-md:block [@media(max-height:540px)]:block">
          <div className="fixed top-[max(0.375rem,var(--safe-top))] left-[max(0.375rem,var(--safe-left))] z-30 flex max-w-[calc(100%-148px)] items-center gap-1">
            <button
              type="button"
              onClick={handleRequestExitConfirm}
              className="px-float-pill inline-flex shrink-0 items-center gap-0.5 px-2 py-1 text-[11px] font-black"
            >
              <ArrowLeft className="h-3 w-3" />
              <span>返回</span>
            </button>
            <div className="px-plate truncate !py-1 !text-[10px]">
              {currentRoom.name} · {sessionClues.length}/6
            </div>
          </div>

          <div
            className={`fixed top-[max(0.375rem,var(--safe-top))] right-[max(0.375rem,var(--safe-right))] flex items-center gap-1 ${
              mobileMenuOpen ? 'z-[55]' : 'z-30'
            }`}
          >
            {!mobileMenuOpen && (
              <button
                type="button"
                onClick={toggleAromaMode}
                className={`px-float-pill inline-flex items-center gap-1 px-2 py-1 text-[10px] font-black ${
                  aromaMode ? '!border-amber-400 !bg-amber-900 !text-amber-100' : ''
                }`}
              >
                <PixelUiIcon name={aromaMode ? 'honey' : 'sun'} size={12} />
                <span>{aromaMode ? '寻迹' : '日光'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              className="px-float-pill inline-flex items-center gap-1 px-2 py-1 text-[11px] font-black"
            >
              <PixelUiIcon name={mobileMenuOpen ? 'quit' : 'menu'} size={13} />
              <span>{mobileMenuOpen ? '收起' : '更多'}</span>
            </button>
          </div>

          {mobileMenuOpen && (
            <>
              <div
                aria-hidden="true"
                className="fixed inset-0 z-40 bg-[#1a0d05]/70"
                onClick={() => setMobileMenuOpen(false)}
              />
              <div
                role="dialog"
                aria-modal="true"
                aria-label="风车谷快捷菜单"
                className="px-float-drawer fixed top-[calc(max(0.375rem,var(--safe-top))+2.125rem)] right-[max(0.5rem,var(--safe-right))] z-50 max-h-[calc(100%-52px)] w-[min(300px,calc(100%-16px))] space-y-2 overflow-y-auto p-2.5 text-xs"
              >
                <div className="px-card p-2 text-[11px] font-bold">
                  {currentActMeta.badge}：{currentActMeta.cue}
                </div>

                <div className="grid grid-cols-2 gap-1">
                  {HONEY_MILL_ROOM_ORDER.map((rid) => {
                    const r = HONEY_MILL_ROOMS[rid];
                    const active = rid === roomId;
                    return (
                      <button
                        key={rid}
                        type="button"
                        disabled={stageMode === 'cutscene'}
                        onClick={() => {
                          enterRoom(rid);
                          setMobileMenuOpen(false);
                        }}
                        className={`px-btn !justify-start ${active ? 'px-btn-accent' : ''}`}
                      >
                        <span className="truncate">{r.name}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleRequestHint();
                    }}
                    className="px-btn px-btn-accent !justify-start"
                  >
                    <PixelUiIcon name="sparkle" size={12} />
                    <span>获取提示</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setShowNotebook(true);
                    }}
                    className="px-btn !justify-start"
                  >
                    <PixelUiIcon name="book" size={12} />
                    <span>手账 {sessionClues.length}/6</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleMute}
                    className="px-btn !justify-start"
                  >
                    <PixelUiIcon name={muted ? 'mute' : 'volume'} size={12} />
                    <span>{muted ? '开启声音' : '静音'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setShowBacklog(true);
                    }}
                    className="px-btn !justify-start"
                  >
                    <PixelUiIcon name="notes" size={12} />
                    <span>对话回放</span>
                  </button>
                </div>
              </div>
            </>
          )}

          {/* Mobile Bottom Floating Walk & Action Controls */}
          {!mobileMenuOpen &&
            (stageMode === 'cutscene' ? (
              bubbleMode ? (
                <div className="fixed right-[max(0.5rem,var(--safe-right))] bottom-[max(0.5rem,var(--safe-bottom))] z-30 inline-flex items-center gap-1.5 border-2 border-[var(--px-ink)] bg-[var(--px-bg)]/95 px-2 py-1 max-md:portrait:hidden">
                  <span className="font-mono text-[10px] font-black tabular-nums">
                    {beatIndex + 1}/{Math.max(1, activeBeats.length)}
                  </span>
                  <button
                    type="button"
                    onClick={advanceBeat}
                    className="px-btn px-btn-accent !min-h-[26px] !px-2.5 !py-0.5 !text-[11px] font-black"
                  >
                    {isTypewriterDone ? '继续 ▶' : '全文'}
                  </button>
                </div>
              ) : null
            ) : (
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
                        // ignore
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
                    className="px-btn px-btn-icon touch-none select-none !h-9 !w-9 [@media(max-height:480px)]:!h-8 [@media(max-height:480px)]:!w-8"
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
                        // ignore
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
                    className="px-btn px-btn-icon touch-none select-none !h-9 !w-9 [@media(max-height:480px)]:!h-8 [@media(max-height:480px)]:!w-8"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>

                  {leftExit && (
                    <button
                      type="button"
                      aria-label="向左切换房间"
                      title="向左切换房间"
                      onClick={() => enterRoom(leftExit.targetRoom, { fromSide: 'left' })}
                      className={`px-btn !h-8 !px-2 !text-[10px] ${
                        recommendedDoorSide === 'left' ? 'px-btn-accent animate-pulse' : ''
                      }`}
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
                      className={`px-btn !h-8 !px-2 !text-[10px] ${
                        recommendedDoorSide === 'right' ? 'px-btn-accent animate-pulse' : ''
                      }`}
                    >
                      →
                    </button>
                  )}
                </div>

                <div className="fixed right-[max(0.5rem,var(--safe-right))] bottom-[max(0.5rem,var(--safe-bottom))] z-30 flex max-w-[min(56%,calc(100%-190px))] flex-wrap items-center justify-end gap-1">
                  {nearbyHotspot && (
                    <button
                      type="button"
                      onClick={() => startHotspotCutscene(nearbyHotspot)}
                      className="px-btn px-btn-accent max-w-full min-w-0 !min-h-[32px] !px-2.5 !text-[11px] font-black"
                    >
                      <PixelUiIcon name="sparkle" size={12} />
                      <span className="max-w-[110px] truncate">{nearbyHotspot.label}</span>
                    </button>
                  )}
                  {nextActRoomTarget && !nearbyHotspot && (
                    <button
                      type="button"
                      onClick={() => enterRoom(nextActRoomTarget)}
                      className="px-btn px-btn-accent max-w-full min-w-0 !min-h-[32px] !px-2.5 !text-[11px] font-black"
                    >
                      <span className="truncate">{HONEY_MILL_ROOMS[nextActRoomTarget].name} →</span>
                    </button>
                  )}
                </div>
              </>
            ))}
        </div>
      )}

      {/* MODALS & OVERLAYS */}
      {renderNotebookModal()}
      {renderDetourModal()}

      {activeMinigame === 'honey_recipe_brew' && (
        <HoneyRecipeBrewModal
          hasLedgerClue={sessionClues.includes('clue_century_ledger')}
          muted={muted}
          onComplete={handleBrewComplete}
          onTriggerSourDetour={() => handleTriggerDetour('honey_sour_batch', 'brew')}
          onClose={() => setActiveMinigame(null)}
        />
      )}

      {activeMinigame === 'honey_court_objection' && (
        <HoneyCourtObjectionModal
          character={character}
          discoveredClues={sessionClues}
          initialRound={courtRoundIdx}
          muted={muted}
          onRoundAdvance={(next) => setCourtRoundIdx(next)}
          onWrongAccusation={(detourId, rIdx) => handleTriggerDetour(detourId, 'court', rIdx)}
          onComplete={handleCourtComplete}
          onClose={() => setActiveMinigame(null)}
        />
      )}

      <StoryBacklogModal
        open={showBacklog}
        onClose={() => setShowBacklog(false)}
        title="风车蜜坊谷 · 对话回顾"
        entries={backlog.entries}
        theme="warm"
      />

      {/* Return to Lobby Confirm */}
      {exitConfirmOpen && (
        <div
          className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#1b0e06]/78"
          role="dialog"
          aria-modal="true"
          aria-label="确认返回大厅"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && e.button === 0) setExitConfirmOpen(false);
          }}
        >
          <div
            data-no-fullscreen="true"
            className="px-modal flex max-h-full w-full max-w-md flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head flex-nowrap">
              <span className="truncate text-sm font-black">暂停风车谷探案？</span>
              <button
                type="button"
                onClick={() => setExitConfirmOpen(false)}
                aria-label="关闭"
                className="px-close shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-3.5 text-xs">
              <p className="px-card p-3 font-bold leading-relaxed">
                已收录的证物、证言和配比进度会自动保留，随时可以回来继续探案！
              </p>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setExitConfirmOpen(false)}
                  className="px-btn !min-h-[34px]"
                >
                  继续探案 [Esc]
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReturnToLobby}
                  className="px-btn !min-h-[34px]"
                >
                  返回大厅 [Enter]
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExitConfirmOpen(false);
                    handleExitHoneyMill();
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
    </div>
  );
};
