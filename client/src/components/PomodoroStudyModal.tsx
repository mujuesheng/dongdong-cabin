import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type { CharacterConfig, PetConfig } from '../lib/character';
import {
  bevelRect,
  drawWorldCharacter,
  drawWorldPet,
  px,
  rect,
  shadeHex,
} from '../lib/pixelRenderer';
import { getTownHoneyCoins, tryAddTownHoneyCoins } from '../lib/townEconomy';
import { getActiveSlotId, type SaveSlotId } from '../lib/saveSlotManager';
import { EDITION } from '../lib/editionConfig';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
import { soundEngine } from '../lib/sound';
import { worldBgmEngine, type WorldBgmStatus } from '../lib/worldBgm';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

export interface PomodoroStudyModalProps {
  open: boolean;
  character: CharacterConfig;
  pet: PetConfig;
  onClose: () => void;
}

type TimerPresetId = 'focus25' | 'deep45' | 'break5' | 'quick10s';
type AmbientMode = 'off' | 'rain' | 'fireplace' | 'stream';

interface TimerPresetDef {
  readonly id: TimerPresetId;
  readonly icon: PixelUiIconName;
  readonly label: string;
  readonly shortLabel: string;
  readonly durationSec: number;
  readonly rewardCoins: number;
  readonly creditMinutes: number;
  readonly isBreak: boolean;
  readonly accentHex: string;
  readonly subtitle: string;
}

const TIMER_PRESETS: readonly TimerPresetDef[] = [
  {
    id: 'focus25',
    icon: 'clock',
    label: '经典专注 · 25 分钟',
    shortLabel: '经典专注 25m',
    durationSec: 25 * 60,
    rewardCoins: 25,
    creditMinutes: 25,
    isBreak: false,
    accentHex: '#ea580c',
    subtitle: '+25 蜜罐币奖学金',
  },
  {
    id: 'deep45',
    icon: 'star',
    label: '深度自习 · 45 分钟',
    shortLabel: '深度自习 45m',
    durationSec: 45 * 60,
    rewardCoins: 50,
    creditMinutes: 45,
    isBreak: false,
    accentHex: '#d97706',
    subtitle: '+50 蜜罐币奖学金',
  },
  {
    id: 'break5',
    icon: 'heart',
    label: '课间小憩 · 5 分钟',
    shortLabel: '课间小憩 5m',
    durationSec: 5 * 60,
    rewardCoins: 0,
    creditMinutes: 0,
    isBreak: true,
    accentHex: '#059669',
    subtitle: '护眼拉伸休息',
  },
  {
    id: 'quick10s',
    icon: 'sparkle',
    label: '快速体验 · 10 秒',
    shortLabel: '快速体验 10s',
    durationSec: 10,
    rewardCoins: 5,
    creditMinutes: 1,
    isBreak: false,
    accentHex: '#7c3aed',
    subtitle: '+5 蜜罐币速通体验',
  },
] as const;

interface AmbientOptionDef {
  readonly id: AmbientMode;
  readonly icon: PixelUiIconName;
  readonly label: string;
  readonly desc: string;
}

const AMBIENT_OPTIONS: readonly AmbientOptionDef[] = [
  { id: 'off', icon: 'mute', label: '静音', desc: '静谧星夜书房' },
  { id: 'rain', icon: 'rain', label: '窗外细雨', desc: '雨打窗棂·粉红噪' },
  { id: 'fireplace', icon: 'sunset', label: '暖心壁炉', desc: '木柴噼啪·暖炉火' },
  { id: 'stream', icon: 'sun', label: '森林溪流', desc: '山涧潺潺·林间风' },
] as const;

interface StudyTodoItem {
  id: string;
  text: string;
  done: boolean;
}

interface GradeReviewTemplateDef {
  readonly id: 'junior' | 'sophomore' | 'freshman';
  readonly icon: PixelUiIconName;
  readonly label: string;
  readonly tasks: readonly string[];
}

interface PomodoroStatsPersist {
  totalMinutes: number;
  completedSessions: number;
  todayDate: string;
  todaySessions: number;
  quickDemoRewardedDate: string;
}

interface PomodoroPersistState extends PomodoroStatsPersist {
  todos: StudyTodoItem[];
  ambientVolume: number;
}

interface CelebrationInfo {
  presetId: TimerPresetId;
  title: string;
  detail: string;
  coinsAwarded: number;
  isError?: boolean;
}

interface DeskParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  kind: 'star' | 'heart' | 'spark';
  color: string;
}

const STORAGE_KEY = 'dongdong_pomodoro_v1';
const STATS_STORAGE_KEY = 'dongdong_pomodoro_stats_v1';
const CANVAS_W = 340;
const CANVAS_H = 168;

const CS_GRADE_REVIEW_TEMPLATES: readonly GradeReviewTemplateDef[] = [
  {
    id: 'junior',
    icon: 'trophy',
    label: '大三冲刺',
    tasks: [
      '复习操作系统：进程同步与虚拟内存',
      '刷计算机网络 TCP 拥塞控制与路由',
      '过一遍软件工程 UML 与测试考点',
      '复习 Java 并发与大数据 MapReduce',
    ],
  },
  {
    id: 'sophomore',
    icon: 'book',
    label: '大二核心',
    tasks: [
      '刷数据结构：红黑树、图最短路与排序',
      '复习计组 Cache 映射与流水线冒险',
      '复习数据库事务 ACID 与范式分解',
      '复习数字逻辑卡诺图与 Verilog 时序',
    ],
  },
  {
    id: 'freshman',
    icon: 'spring',
    label: '大一筑基',
    tasks: [
      '巩固 C++ 虚析构、RAII 与深拷贝',
      '复习离散数学：等价关系与图论定理',
      '刷高数极限等价无穷小与格林公式',
      '复习线代矩阵秩、特征值与正定性',
    ],
  },
] as const;

const DEFAULT_TODOS: StudyTodoItem[] = [
  { id: 'todo_os_pv', text: '复习操作系统 PV 信号量与死锁条件', done: false },
  { id: 'todo_algo_tree', text: '刷 2 道二叉树遍历 / DP 算法题', done: false },
  { id: 'todo_net_tcp', text: '整理计网 TCP 三次握手与拥塞控制', done: false },
];

function getPresetById(id: TimerPresetId): TimerPresetDef {
  return TIMER_PRESETS.find((p) => p.id === id) ?? TIMER_PRESETS[0];
}

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

const getMonoNow = (): number =>
  typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();

function sanitizeDateKey(value: unknown): string {
  return typeof value === 'string' && DATE_KEY_RE.test(value) ? value : '';
}

function isSameOrFutureDate(storedDate: string | undefined, todayKey: string): boolean {
  return Boolean(storedDate && DATE_KEY_RE.test(storedDate) && storedDate >= todayKey);
}

function maxDateKey(storedDate: string | undefined, todayKey: string): string {
  return storedDate && DATE_KEY_RE.test(storedDate) && storedDate > todayKey
    ? storedDate
    : todayKey;
}

function canClaimDailyReward(lastClaimDate: string | undefined, todayKey: string): boolean {
  const validLast = sanitizeDateKey(lastClaimDate);
  return !validLast || todayKey > validLast;
}

function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseNonNegInt(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.floor(value));
  }
  return null;
}

function loadPomodoroStats(
  fallbackMinutes = 0,
  fallbackSessions = 0,
  fallbackQuickDemoDate = ''
): PomodoroStatsPersist {
  const todayKey = getTodayDateKey();
  const cleanFallbackQuickDemo = sanitizeDateKey(fallbackQuickDemoDate);
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return {
        totalMinutes: fallbackMinutes,
        completedSessions: fallbackSessions,
        todayDate: todayKey,
        todaySessions: 0,
        quickDemoRewardedDate: cleanFallbackQuickDemo,
      };
    }
    const raw = window.localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) {
      return {
        totalMinutes: fallbackMinutes,
        completedSessions: fallbackSessions,
        todayDate: todayKey,
        todaySessions: 0,
        quickDemoRewardedDate: cleanFallbackQuickDemo,
      };
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return {
        totalMinutes: fallbackMinutes,
        completedSessions: fallbackSessions,
        todayDate: todayKey,
        todaySessions: 0,
        quickDemoRewardedDate: cleanFallbackQuickDemo,
      };
    }
    const obj = parsed as Record<string, unknown>;
    const parsedMinutes = parseNonNegInt(obj.totalMinutes);
    const parsedSessions = parseNonNegInt(obj.completedSessions);
    const storedTodayDate = sanitizeDateKey(obj.todayDate);
    const keepDaily = isSameOrFutureDate(storedTodayDate, todayKey);
    const parsedTodaySessions = keepDaily ? (parseNonNegInt(obj.todaySessions) ?? 0) : 0;
    const storedQuickDemoDate = sanitizeDateKey(obj.quickDemoRewardedDate);
    const parsedQuickDemoDate =
      storedQuickDemoDate && cleanFallbackQuickDemo
        ? storedQuickDemoDate > cleanFallbackQuickDemo
          ? storedQuickDemoDate
          : cleanFallbackQuickDemo
        : storedQuickDemoDate || cleanFallbackQuickDemo;
    return {
      totalMinutes: parsedMinutes ?? fallbackMinutes,
      completedSessions: parsedSessions ?? fallbackSessions,
      todayDate: maxDateKey(storedTodayDate, todayKey),
      todaySessions: parsedTodaySessions,
      quickDemoRewardedDate: parsedQuickDemoDate,
    };
  } catch {
    return {
      totalMinutes: fallbackMinutes,
      completedSessions: fallbackSessions,
      todayDate: todayKey,
      todaySessions: 0,
      quickDemoRewardedDate: cleanFallbackQuickDemo,
    };
  }
}

function loadPomodoroState(): PomodoroPersistState {
  const todayKey = getTodayDateKey();
  const defaultState: PomodoroPersistState = {
    totalMinutes: 0,
    completedSessions: 0,
    todayDate: todayKey,
    todaySessions: 0,
    quickDemoRewardedDate: '',
    todos: DEFAULT_TODOS,
    ambientVolume: 55,
  };
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return defaultState;
    }

    let legacyMinutes = 0;
    let legacySessions = 0;
    let legacyQuickDemoDate = '';
    let ambientVolume = 55;
    let todos: StudyTodoItem[] = DEFAULT_TODOS;

    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        legacyMinutes = parseNonNegInt(obj.totalMinutes) ?? 0;
        legacySessions = parseNonNegInt(obj.completedSessions) ?? 0;
        legacyQuickDemoDate = sanitizeDateKey(obj.quickDemoRewardedDate);
        ambientVolume =
          typeof obj.ambientVolume === 'number' && Number.isFinite(obj.ambientVolume)
            ? Math.max(0, Math.min(100, Math.round(obj.ambientVolume)))
            : 55;

        if (Array.isArray(obj.todos)) {
          todos = obj.todos
            .filter((item): item is StudyTodoItem => {
              if (!item || typeof item !== 'object') return false;
              const rec = item as Record<string, unknown>;
              return (
                typeof rec.id === 'string' &&
                typeof rec.text === 'string' &&
                rec.text.trim().length > 0 &&
                typeof rec.done === 'boolean'
              );
            })
            .slice(0, 30);
        }
      }
    }

    const stats = loadPomodoroStats(legacyMinutes, legacySessions, legacyQuickDemoDate);

    return {
      totalMinutes: stats.totalMinutes,
      completedSessions: stats.completedSessions,
      todayDate: stats.todayDate,
      todaySessions: stats.todaySessions,
      quickDemoRewardedDate: stats.quickDemoRewardedDate,
      todos,
      ambientVolume,
    };
  } catch {
    const stats = loadPomodoroStats(0, 0, '');
    return {
      ...defaultState,
      totalMinutes: stats.totalMinutes,
      completedSessions: stats.completedSessions,
      todayDate: stats.todayDate,
      todaySessions: stats.todaySessions,
      quickDemoRewardedDate: stats.quickDemoRewardedDate,
    };
  }
}

function savePomodoroState(state: PomodoroPersistState): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  let prevMain: string | null = null;
  let wroteMain = false;
  try {
    prevMain = window.localStorage.getItem(STORAGE_KEY);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    wroteMain = true;
    const statsPayload: PomodoroStatsPersist = {
      totalMinutes: state.totalMinutes,
      completedSessions: state.completedSessions,
      todayDate: state.todayDate,
      todaySessions: state.todaySessions,
      quickDemoRewardedDate: state.quickDemoRewardedDate,
    };
    window.localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(statsPayload));
    return true;
  } catch {
    if (wroteMain) {
      try {
        if (prevMain === null) {
          window.localStorage.removeItem(STORAGE_KEY);
        } else {
          window.localStorage.setItem(STORAGE_KEY, prevMain);
        }
      } catch {
        // Best-effort rollback if storage cannot be restored
      }
    }
    return false;
  }
}

function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getStudyRank(totalMinutes: number): {
  icon: PixelUiIconName;
  label: string;
  bg: string;
  border: string;
  text: string;
} {
  if (totalMinutes >= 300) {
    return {
      icon: 'crown',
      label: '星穹学神',
      bg: '#451a03',
      border: '#fbbf24',
      text: '#fef08a',
    };
  }
  if (totalMinutes >= 120) {
    return {
      icon: 'trophy',
      label: '期末学霸',
      bg: '#7c2d12',
      border: '#fb923c',
      text: '#ffedd5',
    };
  }
  if (totalMinutes >= 25) {
    return {
      icon: 'books',
      label: '图书馆常客',
      bg: '#0c4a6e',
      border: '#38bdf8',
      text: '#e0f2fe',
    };
  }
  return {
    icon: 'star',
    label: '自习萌新',
    bg: '#14532d',
    border: '#4ade80',
    text: '#dcfce7',
  };
}

// ============================================================================
// Procedural Web Audio Ambient White-Noise Synthesizer (Zero Leaks!)
// ============================================================================

class StudyAmbientSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeSources: AudioScheduledSourceNode[] = [];
  private activeNodes: AudioNode[] = [];
  private graphGain: GainNode | null = null;
  private ambientTimerId: number | null = null;
  private restartAmbientTimer: (() => void) | null = null;
  private mode: AmbientMode = 'off';
  private volume = 0.55;
  private pausedByVisibility = false;
  private externalMuteActive = false;
  private visibilityCleanup: (() => void) | null = null;
  private bgmUnsub: (() => void) | null = null;
  private graphTeardownTimerId: number | null = null;
  private flushGraphTeardown: (() => void) | null = null;
  private closeCtxTimerId: number | null = null;
  private flushCloseCtx: (() => void) | null = null;

  private isGloballyMuted(): boolean {
    return (
      worldBgmEngine.getStatus().muted ||
      worldBgmEngine.hasExternalMuteOtherThan('pomodoro_ambient', 'rf_bard')
    );
  }

  private syncMasterGain(timeConstant = 0.05): void {
    if (!this.ctx || !this.masterGain || this.ctx.state === 'closed') return;
    try {
      const muted = this.isGloballyMuted();
      const target =
        this.mode === 'off' || muted
          ? 0
          : this.volume * 0.36;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, timeConstant);
      if (this.mode === 'off' || muted) {
        if (this.ambientTimerId !== null) {
          window.clearTimeout(this.ambientTimerId);
          this.ambientTimerId = null;
        }
        if (this.ctx.state === 'running') {
          const targetCtx = this.ctx;
          targetCtx
            .suspend()
            .then(() => {
              if (
                this.ctx === targetCtx &&
                this.mode !== 'off' &&
                !this.isGloballyMuted() &&
                !(typeof document !== 'undefined' && document.hidden) &&
                targetCtx.state !== 'closed'
              ) {
                const st = targetCtx.state as string;
                if (st === 'suspended' || st === 'interrupted') {
                  targetCtx.resume().catch(() => {});
                }
                if (this.ambientTimerId === null) {
                  this.restartAmbientTimer?.();
                }
              }
            })
            .catch(() => {});
        }
      } else if (!(typeof document !== 'undefined' && document.hidden)) {
        const state = this.ctx.state as string;
        if (state === 'suspended' || state === 'interrupted') {
          const targetCtx = this.ctx;
          targetCtx
            .resume()
            .then(() => {
              if (
                this.ctx === targetCtx &&
                this.mode !== 'off' &&
                !this.isGloballyMuted() &&
                !(typeof document !== 'undefined' && document.hidden) &&
                this.ambientTimerId === null
              ) {
                this.restartAmbientTimer?.();
              }
            })
            .catch(() => {});
        } else if (this.ambientTimerId === null) {
          this.restartAmbientTimer?.();
        }
      }
    } catch {
      // Ignore AudioContext / AudioParam state races
    }
  }

  private setTownExternalMute(active: boolean): void {
    if (this.externalMuteActive === active) return;
    this.externalMuteActive = active;
    try {
      worldBgmEngine.setExternalMute(active, 'pomodoro_ambient');
    } catch {
      // Guard external mute sync errors
    }
  }

  private bindGlobalAudioListeners(): void {
    if (typeof window === 'undefined') return;
    if (!this.bgmUnsub) {
      this.bgmUnsub = worldBgmEngine.subscribe(() => {
        this.syncMasterGain(0.05);
      });
    }
  }

  private unbindGlobalAudioListeners(): void {
    if (this.bgmUnsub) {
      try {
        this.bgmUnsub();
      } catch {
        // ignore
      }
      this.bgmUnsub = null;
    }
  }

  private bindVisibilityListener(): void {
    if (typeof document === 'undefined' || this.visibilityCleanup) return;
    const onVisibilityChange = () => {
      if (document.hidden) {
        this.pausedByVisibility = true;
        if (this.ambientTimerId !== null) {
          window.clearTimeout(this.ambientTimerId);
          this.ambientTimerId = null;
        }
        if (this.ctx && this.ctx.state === 'running') {
          const targetCtx = this.ctx;
          targetCtx
            .suspend()
            .then(() => {
              if (
                !document.hidden &&
                this.mode !== 'off' &&
                this.ctx === targetCtx &&
                targetCtx.state !== 'closed'
              ) {
                this.pausedByVisibility = false;
                if (!this.isGloballyMuted()) {
                  const st = targetCtx.state as string;
                  if (st === 'suspended' || st === 'interrupted') {
                    targetCtx.resume().catch(() => {});
                  }
                  this.restartAmbientTimer?.();
                }
                this.syncMasterGain(0.08);
              }
            })
            .catch(() => {});
        }
        return;
      }
      if (!this.pausedByVisibility) return;
      this.pausedByVisibility = false;
      if (this.mode !== 'off' && this.ctx && this.ctx.state !== 'closed') {
        if (!this.isGloballyMuted()) {
          const state = this.ctx.state as string;
          if (state === 'suspended' || state === 'interrupted') {
            this.ctx.resume().catch(() => {});
          }
          this.restartAmbientTimer?.();
        }
        this.syncMasterGain(0.08);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    this.visibilityCleanup = () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }

  private unbindVisibilityListener(): void {
    if (this.visibilityCleanup) {
      try {
        this.visibilityCleanup();
      } catch {
        // ignore
      }
      this.visibilityCleanup = null;
    }
    this.pausedByVisibility = false;
  }

  private createNoiseBuffer(ctx: AudioContext, kind: 'pink' | 'brown' | 'white', seconds = 3): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const fadeLen = Math.min(2048, Math.floor(length / 4));
    const totalLen = length + fadeLen;
    const raw = new Float32Array(totalLen);

    if (kind === 'white') {
      for (let i = 0; i < totalLen; i++) {
        raw[i] = Math.random() * 2 - 1;
      }
    } else if (kind === 'pink') {
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < totalLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
      }
    } else {
      // Brown noise (warm low rumble for fireplace / deep rain)
      let lastOut = 0;
      for (let i = 0; i < totalLen; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        raw[i] = lastOut * 3.1;
      }
    }

    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    data.set(raw.subarray(0, length));

    // Equal-power loop-seam crossfade (blend trailing fadeLen samples into start)
    if (fadeLen > 1) {
      for (let i = 0; i < fadeLen; i++) {
        const phase = (i / (fadeLen - 1)) * Math.PI * 0.5;
        const fadeIn = Math.sin(phase);
        const fadeOut = Math.cos(phase);
        data[i] = data[i] * fadeIn + raw[length + i] * fadeOut;
      }
    }

    return buffer;
  }

  private cancelPendingGraphTeardown(): void {
    if (this.graphTeardownTimerId !== null) {
      if (typeof window !== 'undefined') {
        window.clearTimeout(this.graphTeardownTimerId);
      }
      this.graphTeardownTimerId = null;
    }
    const flush = this.flushGraphTeardown;
    this.flushGraphTeardown = null;
    if (flush) {
      flush();
    }
  }

  private cancelPendingCloseCtx(): void {
    if (this.closeCtxTimerId !== null) {
      if (typeof window !== 'undefined') {
        window.clearTimeout(this.closeCtxTimerId);
      }
      this.closeCtxTimerId = null;
    }
    const flush = this.flushCloseCtx;
    this.flushCloseCtx = null;
    if (flush) {
      flush();
    }
  }

  private clearActiveGraph(): boolean {
    this.cancelPendingGraphTeardown();
    if (this.ambientTimerId !== null) {
      window.clearTimeout(this.ambientTimerId);
      this.ambientTimerId = null;
    }
    this.restartAmbientTimer = null;

    const oldSources = this.activeSources;
    const oldNodes = this.activeNodes;
    const oldGraphGain = this.graphGain;
    this.activeSources = [];
    this.activeNodes = [];
    this.graphGain = null;

    const ctx = this.ctx;
    if (
      ctx &&
      ctx.state === 'running' &&
      oldGraphGain &&
      oldSources.length > 0
    ) {
      const now = ctx.currentTime;
      try {
        oldGraphGain.gain.cancelScheduledValues(now);
        oldGraphGain.gain.setValueAtTime(Math.max(0.0001, oldGraphGain.gain.value), now);
        oldGraphGain.gain.linearRampToValueAtTime(0.0001, now + 0.03);
      } catch {
        // ignore ramp races
      }
      for (const src of oldSources) {
        try {
          src.stop(now + 0.035);
        } catch {
          // already stopped
        }
      }
      const teardownGraph = () => {
        for (const src of oldSources) {
          try {
            src.stop();
          } catch {
            // already stopped
          }
          try {
            src.disconnect();
          } catch {
            // ignore
          }
        }
        for (const node of oldNodes) {
          try {
            node.disconnect();
          } catch {
            // ignore
          }
        }
        try {
          oldGraphGain.disconnect();
        } catch {
          // ignore
        }
      };
      if (typeof window !== 'undefined') {
        this.flushGraphTeardown = teardownGraph;
        this.graphTeardownTimerId = window.setTimeout(() => {
          this.graphTeardownTimerId = null;
          this.flushGraphTeardown = null;
          teardownGraph();
        }, 60);
      } else {
        teardownGraph();
      }
      return true;
    }

    for (const src of oldSources) {
      try {
        src.stop();
      } catch {
        // already stopped
      }
      try {
        src.disconnect();
      } catch {
        // already disconnected
      }
    }

    for (const node of oldNodes) {
      try {
        node.disconnect();
      } catch {
        // ignore
      }
    }

    if (oldGraphGain) {
      try {
        oldGraphGain.disconnect();
      } catch {
        // ignore
      }
    }
    return false;
  }

  public setVolume(vol01: number): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(vol01) ? vol01 : 0.5));
    this.volume = clamped;
    this.syncMasterGain(0.05);
  }

  public start(mode: AmbientMode, vol01: number): void {
    this.volume = Math.max(0, Math.min(1, Number.isFinite(vol01) ? vol01 : 0.5));
    if (mode === 'off') {
      this.dispose();
      return;
    }

    if (typeof window === 'undefined') return;
    this.cancelPendingCloseCtx();
    this.clearActiveGraph();
    this.mode = mode;

    if (this.ctx && this.ctx.state === 'closed') {
      this.ctx = null;
      this.masterGain = null;
    }

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        this.dispose();
        return;
      }
      let ctx: AudioContext | null = null;
      try {
        ctx = new AudioCtx();
        const masterGain = ctx.createGain();
        masterGain.gain.value = 0.0001;
        masterGain.connect(ctx.destination);
        this.ctx = ctx;
        this.masterGain = masterGain;
      } catch {
        if (ctx && ctx.state !== 'closed') {
          ctx.close().catch(() => {});
        }
        this.ctx = null;
        this.masterGain = null;
        this.dispose();
        return;
      }
    }

    const ctx = this.ctx;
    const master = this.masterGain;
    if (!ctx || !master) {
      this.dispose();
      return;
    }

    this.bindGlobalAudioListeners();
    this.bindVisibilityListener();
    this.setTownExternalMute(true);

    const isHidden = typeof document !== 'undefined' && document.hidden;
    if (isHidden) {
      this.pausedByVisibility = true;
      if (ctx.state === 'running') {
        ctx
          .suspend()
          .then(() => {
            if (
              !document.hidden &&
              this.mode !== 'off' &&
              this.ctx === ctx &&
              ctx.state !== 'closed'
            ) {
              this.pausedByVisibility = false;
              if (!this.isGloballyMuted()) {
                const st = ctx.state as string;
                if (st === 'suspended' || st === 'interrupted') {
                  ctx.resume().catch(() => {});
                }
                this.restartAmbientTimer?.();
              }
              this.syncMasterGain(0.08);
            }
          })
          .catch(() => {});
      }
    } else {
      this.pausedByVisibility = false;
      if (!this.isGloballyMuted()) {
        const state = ctx.state as string;
        if (state === 'suspended' || state === 'interrupted') {
          ctx.resume().catch(() => {});
        }
      }
    }

    this.syncMasterGain(0.12);

    try {
      const graphGain = ctx.createGain();
      graphGain.gain.setValueAtTime(1, ctx.currentTime);
      graphGain.connect(master);
      this.graphGain = graphGain;

      if (mode === 'rain') {
        this.buildRain(ctx, graphGain);
      } else if (mode === 'fireplace') {
        this.buildFireplace(ctx, graphGain);
      } else if (mode === 'stream') {
        this.buildStream(ctx, graphGain);
      }
    } catch {
      this.dispose();
    }
  }

  private buildRain(ctx: AudioContext, master: GainNode): void {
    // Layer 1: Pink noise steady rain curtain
    const pinkSrc = ctx.createBufferSource();
    pinkSrc.buffer = this.createNoiseBuffer(ctx, 'pink', 4);
    pinkSrc.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1550;
    lp.Q.value = 0.6;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 240;

    const rainGain = ctx.createGain();
    rainGain.gain.value = 0.62;

    pinkSrc.connect(hp);
    hp.connect(lp);
    lp.connect(rainGain);
    rainGain.connect(master);
    pinkSrc.start();

    // Layer 2: Soft brown noise distant rain body
    const brownSrc = ctx.createBufferSource();
    brownSrc.buffer = this.createNoiseBuffer(ctx, 'brown', 4);
    brownSrc.loop = true;

    const brownLp = ctx.createBiquadFilter();
    brownLp.type = 'lowpass';
    brownLp.frequency.value = 420;

    const brownGain = ctx.createGain();
    brownGain.gain.value = 0.34;

    brownSrc.connect(brownLp);
    brownLp.connect(brownGain);
    brownGain.connect(master);
    brownSrc.start();

    // Gentle LFO breathing on rain filter
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.11;
    lfoGain.gain.value = 220;
    lfo.connect(lfoGain);
    lfoGain.connect(lp.frequency);
    lfo.start();

    this.activeSources.push(pinkSrc, brownSrc, lfo);
    this.activeNodes.push(lp, hp, rainGain, brownLp, brownGain, lfoGain);

    // Occasional gentle windowpane droplet pings
    const scheduleDroplet = () => {
      this.ambientTimerId = null;
      if (
        this.mode !== 'rain' ||
        !this.ctx ||
        !this.masterGain ||
        this.graphGain !== master ||
        this.pausedByVisibility
      ) {
        return;
      }
      if (typeof document !== 'undefined' && document.hidden) {
        this.pausedByVisibility = true;
        return;
      }
      if (this.ctx.state === 'running' && !this.isGloballyMuted()) {
        try {
          const now = this.ctx.currentTime;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          const baseFreq = 980 + Math.random() * 1150;
          osc.type = 'sine';
          osc.frequency.setValueAtTime(baseFreq, now);
          osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.32, now + 0.045);

          const peak = 0.028 + Math.random() * 0.032;
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(peak, now + 0.006);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

          osc.connect(g);
          g.connect(master);
          osc.onended = () => {
            try {
              osc.disconnect();
            } catch {
              // ignore
            }
            try {
              g.disconnect();
            } catch {
              // ignore
            }
          };
          osc.start(now);
          osc.stop(now + 0.085);
        } catch {
          // Ignore AudioContext scheduling errors during state transitions
        }
      }

      const nextDelay = 340 + Math.random() * 980;
      this.ambientTimerId = window.setTimeout(scheduleDroplet, nextDelay);
    };
    this.restartAmbientTimer = () => {
      if (this.ambientTimerId !== null || this.mode !== 'rain' || this.pausedByVisibility) return;
      this.ambientTimerId = window.setTimeout(scheduleDroplet, 350);
    };
    if (!this.pausedByVisibility && !this.isGloballyMuted()) {
      this.restartAmbientTimer();
    }
  }

  private buildFireplace(ctx: AudioContext, master: GainNode): void {
    // Layer 1: Warm brown hearth rumble
    const rumbleSrc = ctx.createBufferSource();
    rumbleSrc.buffer = this.createNoiseBuffer(ctx, 'brown', 4);
    rumbleSrc.loop = true;

    const rumbleLp = ctx.createBiquadFilter();
    rumbleLp.type = 'lowpass';
    rumbleLp.frequency.value = 290;

    const rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 0.85;

    // Warm flame draft modulation
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.35;
    lfoGain.gain.value = 0.16;
    lfo.connect(lfoGain);
    lfoGain.connect(rumbleGain.gain);
    lfo.start();

    rumbleSrc.connect(rumbleLp);
    rumbleLp.connect(rumbleGain);
    rumbleGain.connect(master);
    rumbleSrc.start();

    // Pre-built short white noise buffer for crisp wood crackles & pops
    const crackleBuf = this.createNoiseBuffer(ctx, 'white', 0.4);

    this.activeSources.push(rumbleSrc, lfo);
    this.activeNodes.push(rumbleLp, rumbleGain, lfoGain);

    const scheduleCrackle = () => {
      this.ambientTimerId = null;
      if (
        this.mode !== 'fireplace' ||
        !this.ctx ||
        !this.masterGain ||
        this.graphGain !== master ||
        this.pausedByVisibility
      ) {
        return;
      }
      if (typeof document !== 'undefined' && document.hidden) {
        this.pausedByVisibility = true;
        return;
      }
      if (this.ctx.state === 'running' && !this.isGloballyMuted()) {
        try {
          const now = this.ctx.currentTime;
          const burst = this.ctx.createBufferSource();
          burst.buffer = crackleBuf;

          const bp = this.ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 1400 + Math.random() * 2400;
          bp.Q.value = 2.6;

          const g = this.ctx.createGain();
          const isPop = Math.random() < 0.28;
          const dur = isPop ? 0.022 : 0.045;
          const peak = isPop ? 0.24 + Math.random() * 0.18 : 0.08 + Math.random() * 0.09;

          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(peak, now + 0.003);
          g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

          burst.connect(bp);
          bp.connect(g);
          g.connect(master);
          burst.onended = () => {
            try {
              burst.disconnect();
            } catch {
              // ignore
            }
            try {
              bp.disconnect();
            } catch {
              // ignore
            }
            try {
              g.disconnect();
            } catch {
              // ignore
            }
          };
          burst.start(now, Math.random() * 0.25, dur + 0.01);
        } catch {
          // Ignore AudioContext scheduling errors during state transitions
        }
      }

      const nextDelay = 120 + Math.random() * 680;
      this.ambientTimerId = window.setTimeout(scheduleCrackle, nextDelay);
    };

    this.restartAmbientTimer = () => {
      if (this.ambientTimerId !== null || this.mode !== 'fireplace' || this.pausedByVisibility) {
        return;
      }
      this.ambientTimerId = window.setTimeout(scheduleCrackle, 180);
    };
    if (!this.pausedByVisibility && !this.isGloballyMuted()) {
      this.restartAmbientTimer();
    }
  }

  private buildStream(ctx: AudioContext, master: GainNode): void {
    // Dual modulated bandpass pink-noise layers for babbling forest stream
    const pinkBuf = this.createNoiseBuffer(ctx, 'pink', 4);

    const srcA = ctx.createBufferSource();
    srcA.buffer = pinkBuf;
    srcA.loop = true;

    const bpA = ctx.createBiquadFilter();
    bpA.type = 'bandpass';
    bpA.frequency.value = 540;
    bpA.Q.value = 1.4;

    const gainA = ctx.createGain();
    gainA.gain.value = 0.65;

    const lfoA = ctx.createOscillator();
    const lfoAGain = ctx.createGain();
    lfoA.type = 'sine';
    lfoA.frequency.value = 0.23;
    lfoAGain.gain.value = 180;
    lfoA.connect(lfoAGain);
    lfoAGain.connect(bpA.frequency);
    lfoA.start();

    srcA.connect(bpA);
    bpA.connect(gainA);
    gainA.connect(master);
    srcA.start(0, 0);

    const srcB = ctx.createBufferSource();
    srcB.buffer = pinkBuf;
    srcB.loop = true;

    const bpB = ctx.createBiquadFilter();
    bpB.type = 'bandpass';
    bpB.frequency.value = 1280;
    bpB.Q.value = 2.1;

    const gainB = ctx.createGain();
    gainB.gain.value = 0.36;

    const lfoB = ctx.createOscillator();
    const lfoBGain = ctx.createGain();
    lfoB.type = 'sine';
    lfoB.frequency.value = 0.37;
    lfoBGain.gain.value = 340;
    lfoB.connect(lfoBGain);
    lfoBGain.connect(bpB.frequency);
    lfoB.start();

    srcB.connect(bpB);
    bpB.connect(gainB);
    gainB.connect(master);
    srcB.start(0, 1.7);

    this.activeSources.push(srcA, srcB, lfoA, lfoB);
    this.activeNodes.push(bpA, gainA, lfoAGain, bpB, gainB, lfoBGain);
  }

  public stop(): void {
    this.dispose();
  }

  public dispose(): void {
    this.mode = 'off';
    this.unbindVisibilityListener();
    this.unbindGlobalAudioListeners();
    this.setTownExternalMute(false);
    this.cancelPendingCloseCtx();
    const fading = this.clearActiveGraph();
    const closingMaster = this.masterGain;
    const closingCtx = this.ctx;
    this.masterGain = null;
    this.ctx = null;

    if (closingCtx && closingCtx.state === 'running' && fading) {
      if (closingMaster) {
        try {
          const now = closingCtx.currentTime;
          closingMaster.gain.cancelScheduledValues(now);
          closingMaster.gain.setValueAtTime(Math.max(0.0001, closingMaster.gain.value), now);
          closingMaster.gain.linearRampToValueAtTime(0.0001, now + 0.03);
        } catch {
          // ignore
        }
      }
      const finalizeClose = () => {
        try {
          closingMaster?.disconnect();
        } catch {
          // ignore
        }
        if (closingCtx.state !== 'closed') {
          closingCtx.close().catch(() => {});
        }
      };
      if (typeof window !== 'undefined') {
        this.flushCloseCtx = finalizeClose;
        this.closeCtxTimerId = window.setTimeout(() => {
          this.closeCtxTimerId = null;
          this.flushCloseCtx = null;
          finalizeClose();
        }, 55);
      } else {
        finalizeClose();
      }
      return;
    }

    if (closingMaster) {
      try {
        closingMaster.disconnect();
      } catch {
        // ignore
      }
    }
    if (closingCtx && closingCtx.state !== 'closed') {
      closingCtx.close().catch(() => {});
    }
  }
}

// ============================================================================
// Pixel Canvas Helper Primitives (Crisp Flat Pixel Shading)
// ============================================================================

function drawTinyPixelStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string,
  size = 1
) {
  const x = Math.round(cx);
  const y = Math.round(cy);
  const s = Math.max(1, Math.round(size));
  ctx.fillStyle = color;
  ctx.fillRect(x, y - s * 2, s, s * 5);
  ctx.fillRect(x - s * 2, y, s * 5, s);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, s, s);
}

function drawTinyPixelHeart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string
) {
  const ox = Math.round(cx - 2);
  const oy = Math.round(cy - 2);
  const shape = [
    [0, 1, 0, 1, 0],
    [1, 1, 1, 1, 1],
    [1, 1, 1, 1, 1],
    [0, 1, 1, 1, 0],
    [0, 0, 1, 0, 0],
  ];
  ctx.fillStyle = color;
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (shape[r][c]) {
        ctx.fillRect(ox + c, oy + r, 1, 1);
      }
    }
  }
}

// ============================================================================
// Main Component
// ============================================================================

export function PomodoroStudyModal({
  open,
  character,
  pet,
  onClose,
}: PomodoroStudyModalProps) {
  const [persisted, setPersisted] = useState<PomodoroPersistState>(() => loadPomodoroState());
  const [presetId, setPresetId] = useState<TimerPresetId>('focus25');
  const [secondsLeft, setSecondsLeft] = useState<number>(() => getPresetById('focus25').durationSec);
  const [running, setRunning] = useState(false);
  const [ambientMode, setAmbientMode] = useState<AmbientMode>('off');
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [celebration, setCelebration] = useState<CelebrationInfo | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [newTodoText, setNewTodoText] = useState('');
  const [templateNotice, setTemplateNotice] = useState<string | null>(null);
  const [bgmStatus, setBgmStatus] = useState<WorldBgmStatus>(() => worldBgmEngine.getStatus());

  const persistedRef = useRef<PomodoroPersistState>(persisted);
  persistedRef.current = persisted;
  const lastPersistedRef = useRef<PomodoroPersistState>(persisted);
  const secondsLeftRef = useRef<number>(secondsLeft);
  secondsLeftRef.current = secondsLeft;
  const remainingMsRef = useRef<number>(getPresetById('focus25').durationSec * 1000);
  const endAtRef = useRef<number | null>(null);
  const completedRef = useRef<boolean>(false);
  const lastSlotIdRef = useRef<SaveSlotId>(getActiveSlotId());
  const staticRedrawRef = useRef<(() => void) | null>(null);

  const modalRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef<boolean>(false);
  const synthRef = useRef<StudyAmbientSynth | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const todoInputRef = useRef<HTMLInputElement | null>(null);
  const particlesRef = useRef<DeskParticle[]>([]);
  const celebrateUntilRef = useRef<number>(0);

  // Refs synced for the 60fps canvas animation loop without recreating RAF
  const sceneStateRef = useRef({
    character,
    pet,
    ambientMode,
    running,
    presetId,
  });

  useEffect(() => {
    sceneStateRef.current = {
      character,
      pet,
      ambientMode,
      running,
      presetId,
    };
    staticRedrawRef.current?.();
  }, [character, pet, ambientMode, running, presetId]);

  const activePreset = useMemo(() => getPresetById(presetId), [presetId]);
  const completedPresetRef = useRef(activePreset);
  completedPresetRef.current = activePreset;
  const studyRank = useMemo(
    () => getStudyRank(persisted.totalMinutes),
    [persisted.totalMinutes]
  );

  // Auto-dismiss transient template import notice
  useEffect(() => {
    if (!templateNotice) return;
    const tid = window.setTimeout(() => setTemplateNotice(null), 2600);
    return () => window.clearTimeout(tid);
  }, [templateNotice]);

  // Persist stats + todos + ambientVolume whenever updated (skip states already persisted/rolled back)
  useEffect(() => {
    if (persisted === lastPersistedRef.current) return;
    if (savePomodoroState(persisted)) {
      lastPersistedRef.current = persisted;
      setStorageError(null);
    } else {
      soundEngine.playHurt();
      setStorageError(
        '本地存档写入失败，当前待办清单或音量修改未能保存，刷新后可能丢失，请检查浏览器存储空间。'
      );
    }
  }, [persisted]);

  // Subscribe to worldBgmEngine status for optional quick mute/unmute pill
  useEffect(() => {
    if (!open) return;
    setBgmStatus(worldBgmEngine.getStatus());
    return worldBgmEngine.subscribe(setBgmStatus);
  }, [open]);

  // Refresh coin balance, subscribe to live coin changes & reset transient state when modal opens/closes
  useEffect(() => {
    if (open) {
      const currentSlotId = getActiveSlotId();
      const slotChangedWhileClosed = lastSlotIdRef.current !== currentSlotId;
      lastSlotIdRef.current = currentSlotId;
      setCoins(getTownHoneyCoins());
      const loaded = loadPomodoroState();
      persistedRef.current = loaded;
      lastPersistedRef.current = loaded;
      setPersisted(loaded);
      setCelebration(null);
      setStorageError(null);
      if (slotChangedWhileClosed || secondsLeftRef.current <= 0) {
        const resetSec = completedPresetRef.current.durationSec;
        secondsLeftRef.current = resetSec;
        remainingMsRef.current = resetSec * 1000;
        setSecondsLeft(resetSec);
      }
      const onCoinsChanged = () => setCoins(getTownHoneyCoins());
      const onStorage = (ev: StorageEvent) => {
        try {
          if (ev.storageArea !== window.localStorage) return;
        } catch {
          return;
        }
        if (
          ev.key === null ||
          ev.key === STORAGE_KEY ||
          ev.key === STATS_STORAGE_KEY ||
          ev.key === 'furry_town_active_slot_v1'
        ) {
          const reloaded = loadPomodoroState();
          persistedRef.current = reloaded;
          lastPersistedRef.current = reloaded;
          setPersisted(reloaded);
          setStorageError(null);
        }
        if (
          ev.key === null ||
          ev.key === 'dongdong_lying_flat_v1' ||
          ev.key === 'dongdong_town_meta_v1' ||
          ev.key === 'dongdong_town_honey_coins_v1' ||
          ev.key === 'furry_town_active_slot_v1'
        ) {
          setCoins(getTownHoneyCoins());
        }
      };
      const onSaveSlotChanged = () => {
        lastSlotIdRef.current = getActiveSlotId();
        endAtRef.current = null;
        completedRef.current = false;
        setRunning(false);
        const resetSec = completedPresetRef.current.durationSec;
        secondsLeftRef.current = resetSec;
        remainingMsRef.current = resetSec * 1000;
        setSecondsLeft(resetSec);
        const reloaded = loadPomodoroState();
        persistedRef.current = reloaded;
        lastPersistedRef.current = reloaded;
        setPersisted(reloaded);
        setCoins(getTownHoneyCoins());
        setCelebration(null);
        setStorageError(null);
        setTemplateNotice(null);
        setNewTodoText('');
      };
      window.addEventListener('dongdong:coins-changed', onCoinsChanged);
      window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
      window.addEventListener('storage', onStorage);
      return () => {
        window.removeEventListener('dongdong:coins-changed', onCoinsChanged);
        window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
        window.removeEventListener('storage', onStorage);
      };
    } else {
      if (endAtRef.current !== null && !completedRef.current) {
        remainingMsRef.current = Math.max(0, endAtRef.current - getMonoNow());
      }
      endAtRef.current = null;
      completedRef.current = false;
      setRunning(false);
      setCelebration(null);
      setStorageError(null);
      setAmbientMode('off');
      setTemplateNotice(null);
      setNewTodoText('');
      synthRef.current?.dispose();
    }
  }, [open]);

  // Guarantee complete Web Audio & timer cleanup on unmount
  useEffect(() => {
    return () => {
      endAtRef.current = null;
      completedRef.current = false;
      synthRef.current?.dispose();
      synthRef.current = null;
    };
  }, []);

  // Sync procedural Web Audio white-noise synth with ambientMode & open state
  useEffect(() => {
    if (!open || ambientMode === 'off') {
      synthRef.current?.dispose();
      return;
    }
    if (!synthRef.current) {
      synthRef.current = new StudyAmbientSynth();
    }
    synthRef.current.start(ambientMode, persisted.ambientVolume / 100);
    // Intentionally only re-build graph when open or ambientMode changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, ambientMode]);

  // Smooth volume update without rebuilding noise graph
  useEffect(() => {
    if (open && ambientMode !== 'off') {
      synthRef.current?.setVolume(persisted.ambientVolume / 100);
    }
  }, [open, ambientMode, persisted.ambientVolume]);

  // Spawn celebratory sparkle/heart particles on canvas
  const spawnCelebrationBurst = useCallback((count = 24) => {
    const colors = ['#fde047', '#fb923c', '#f472b6', '#38bdf8', '#4ade80'];
    const list = particlesRef.current;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 0.4 + Math.random() * 1.4;
      list.push({
        x: 118 + Math.random() * 110,
        y: 65 + Math.random() * 50,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.85,
        life: 0,
        maxLife: 45 + Math.floor(Math.random() * 40),
        kind: i % 3 === 0 ? 'heart' : i % 2 === 0 ? 'star' : 'spark',
        color: colors[i % colors.length],
      });
    }
  }, []);

  // Session completion handler (quick10s demo grants coins & session credit once per calendar day)
  const handleSessionComplete = useCallback(
    (completedPreset: TimerPresetDef) => {
      const todayKey = getTodayDateKey();
      const isQuickDemo = completedPreset.id === 'quick10s';
      const prev = persistedRef.current;
      const quickDemoAlreadyRewarded =
        isQuickDemo && !canClaimDailyReward(prev.quickDemoRewardedDate, todayKey);

      const coinsAwarded =
        !completedPreset.isBreak && !quickDemoAlreadyRewarded ? completedPreset.rewardCoins : 0;

      // Persist session credit synchronously BEFORE awarding coins
      if (!completedPreset.isBreak && !quickDemoAlreadyRewarded) {
        const next: PomodoroPersistState = {
          ...prev,
          totalMinutes: prev.totalMinutes + completedPreset.creditMinutes,
          completedSessions: prev.completedSessions + 1,
          todayDate: maxDateKey(prev.todayDate, todayKey),
          todaySessions:
            (isSameOrFutureDate(prev.todayDate, todayKey) ? prev.todaySessions : 0) + 1,
          quickDemoRewardedDate: isQuickDemo
            ? maxDateKey(prev.quickDemoRewardedDate, todayKey)
            : sanitizeDateKey(prev.quickDemoRewardedDate),
        };
        if (!savePomodoroState(next)) {
          soundEngine.playHurt();
          setCelebration({
            presetId: completedPreset.id,
            title: '本地存档写入失败 · 奖学金未入账',
            detail: '浏览器存储空间不足或已受限，本次专注进度与蜜罐币奖励未能保存，请清理空间后重试。',
            coinsAwarded: 0,
            isError: true,
          });
          return;
        }
        persistedRef.current = next;
        lastPersistedRef.current = next;
        setPersisted(next);

        if (coinsAwarded > 0) {
          const credit = tryAddTownHoneyCoins(coinsAwarded, { skipArcadeMultiplier: true });
          if (!credit.ok) {
            persistedRef.current = prev;
            savePomodoroState(prev);
            lastPersistedRef.current = prev;
            setPersisted(prev);
            setCoins(credit.coins);
            soundEngine.playHurt();
            setCelebration({
              presetId: completedPreset.id,
              title: '全镇钱包写入失败 · 奖学金未入账',
              detail: '钱包本地存档写入失败，本次专注进度与蜜罐币奖励已回滚，请检查浏览器存储空间。',
              coinsAwarded: 0,
              isError: true,
            });
            return;
          }
          setCoins(credit.coins);
          soundEngine.playSecretUnlock();
          celebrateUntilRef.current = performance.now() + 7000;
          spawnCelebrationBurst(28);
          setCelebration({
            presetId: completedPreset.id,
            title: `★ 专注通关！+${credit.appliedDelta} 蜜罐币奖学金已入账`,
            detail: `完成「${completedPreset.shortLabel}」，钱包余额更新为 ${credit.coins} 蜜罐币，${pet.name}正在为你欢呼！`,
            coinsAwarded: credit.appliedDelta,
          });
          return;
        }
      }

      soundEngine.playSecretUnlock();
      celebrateUntilRef.current = performance.now() + 7000;
      spawnCelebrationBurst(28);

      if (completedPreset.isBreak) {
        setCelebration({
          presetId: completedPreset.id,
          title: '✦ 课间小憩结束！元气满满继续出发',
          detail: '眼睛和肩颈都放松好了，随时开启下一轮专注番茄钟吧！',
          coinsAwarded: 0,
        });
      } else if (quickDemoAlreadyRewarded) {
        setCelebration({
          presetId: completedPreset.id,
          title: '✦ 10 秒快速体验完成！',
          detail: '今日体验奖励已领 · 欢迎开启 25 分钟正式专注',
          coinsAwarded: 0,
        });
      } else {
        const updatedCoins = getTownHoneyCoins();
        setCoins(updatedCoins);
        setCelebration({
          presetId: completedPreset.id,
          title: `★ 专注通关！完成「${completedPreset.shortLabel}」`,
          detail: `钱包余额 ${updatedCoins} 蜜罐币，${pet.name}正在为你欢呼！`,
          coinsAwarded: 0,
        });
      }
    },
    [pet.name, spawnCelebrationBurst]
  );

  // Countdown tick timer (pure monotonic endAtRef + completedRef; triggers completion outside state updaters)
  const onCompleteRef = useRef(handleSessionComplete);
  useEffect(() => {
    onCompleteRef.current = handleSessionComplete;
  }, [handleSessionComplete]);

  useEffect(() => {
    if (!open || !running) {
      if (endAtRef.current !== null && !completedRef.current) {
        const rem = Math.max(0, endAtRef.current - getMonoNow());
        remainingMsRef.current = rem;
        const nextSec = Math.ceil(rem / 1000);
        secondsLeftRef.current = nextSec;
        setSecondsLeft((prev) => (prev === nextSec ? prev : nextSec));
      }
      endAtRef.current = null;
      return;
    }
    const startMs = Math.max(0, remainingMsRef.current);
    endAtRef.current = getMonoNow() + startMs;
    completedRef.current = false;

    const tick = () => {
      const endAt = endAtRef.current;
      if (endAt === null || completedRef.current) return;
      const remainingMs = endAt - getMonoNow();
      if (remainingMs <= 0) {
        completedRef.current = true;
        endAtRef.current = null;
        remainingMsRef.current = 0;
        window.clearInterval(intervalId);
        setSecondsLeft(0);
        setRunning(false);
        onCompleteRef.current(completedPresetRef.current);
        return;
      }
      remainingMsRef.current = remainingMs;
      const nextSec = Math.ceil(remainingMs / 1000);
      setSecondsLeft((prev) => (prev === nextSec ? prev : nextSec));
    };

    const intervalId = window.setInterval(tick, 250);
    document.addEventListener('visibilitychange', tick);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', tick);
      if (endAtRef.current !== null && !completedRef.current) {
        remainingMsRef.current = Math.max(0, endAtRef.current - getMonoNow());
      }
      endAtRef.current = null;
    };
  }, [open, running]);

  // Clean close handler
  const handleClose = useCallback(() => {
    soundEngine.playClick();
    if (endAtRef.current !== null && !completedRef.current) {
      remainingMsRef.current = Math.max(0, endAtRef.current - getMonoNow());
    }
    endAtRef.current = null;
    completedRef.current = false;
    setRunning(false);
    setCelebration(null);
    setAmbientMode('off');
    synthRef.current?.dispose();
    onClose();
  }, [onClose]);

  const handleCloseRef = useRef(handleClose);
  handleCloseRef.current = handleClose;

  // Guarded Fullscreen-First ESC key handling (topmost stacking-context dialog guard, IME & editable inputs)
  useEffect(() => {
    if (!open) return;

    let resizeRafId: number | null = null;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      const ownDialog =
        modalRef.current?.closest<HTMLElement>('[role="dialog"]') ?? modalRef.current;
      if (!isElementTopmostDialog(ownDialog)) return;
      if (e.key !== 'Escape') return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.repeat) return;
      if (typeof document !== 'undefined' && document.fullscreenElement) return;
      const target = e.target as HTMLElement | null;
      const activeEl = document.activeElement as HTMLElement | null;
      const isEditable = (el: HTMLElement | null) =>
        Boolean(
          el &&
            (el === todoInputRef.current ||
              el.tagName === 'TEXTAREA' ||
              el.tagName === 'SELECT' ||
              el.isContentEditable ||
              (el instanceof HTMLInputElement &&
                el.type !== 'button' &&
                el.type !== 'submit' &&
                el.type !== 'reset' &&
                el.type !== 'checkbox' &&
                el.type !== 'radio'))
        );

      if (isEditable(target) || isEditable(activeEl)) {
        e.preventDefault();
        e.stopPropagation();
        activeEl?.blur();
        return;
      }

      if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
        e.preventDefault();
        e.stopPropagation();
        modalRef.current.removeAttribute('data-px-fullscreen');
        const parentWrapper = modalRef.current.parentElement;
        if (parentWrapper?.hasAttribute('data-px-fullscreen-backdrop')) {
          parentWrapper.removeAttribute('data-px-fullscreen-backdrop');
        }
        const fsBtn = modalRef.current.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
        fsBtn?.setAttribute('aria-pressed', 'false');
        soundEngine.playClick();
        if (resizeRafId !== null) {
          window.cancelAnimationFrame(resizeRafId);
        }
        resizeRafId = window.requestAnimationFrame(() => {
          resizeRafId = null;
          window.dispatchEvent(new Event('resize'));
        });
        return;
      }

      e.preventDefault();
      e.stopPropagation();
      handleCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (resizeRafId !== null) {
        window.cancelAnimationFrame(resizeRafId);
        resizeRafId = null;
      }
    };
  }, [open]);

  // Cozy Pixel Study Desk Companion Canvas (340 x 168, Crisp Pixel Art)
  // Pauses cleanly when tab is hidden and renders a single static frame on prefers-reduced-motion: reduce.
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const mq =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let reducedMotion = Boolean(mq?.matches);
    let rafId: number | null = null;

    // Pre-seeded deterministic raindrops & stars
    const raindrops = Array.from({ length: 22 }, (_, i) => ({
      x: (i * 19) % 104,
      y: (i * 27) % 64,
      speed: 0.9 + (i % 4) * 0.28,
      len: 4 + (i % 3) * 2,
    }));

    const stars = [
      { x: 14, y: 12, phase: 0.2 },
      { x: 32, y: 20, phase: 1.5 },
      { x: 54, y: 10, phase: 2.8 },
      { x: 76, y: 18, phase: 4.1 },
      { x: 92, y: 12, phase: 5.0 },
      { x: 24, y: 36, phase: 3.3 },
      { x: 66, y: 31, phase: 0.9 },
      { x: 86, y: 38, phase: 2.2 },
    ];

    const renderFrame = (now: number) => {
      const {
        character: charCfg,
        pet: petCfg,
        ambientMode: mode,
        running: isRunning,
        presetId: curPreset,
      } = sceneStateRef.current;
      const isBreak = curPreset === 'break5';
      const isCelebrating = now < celebrateUntilRef.current;

      ctx.imageSmoothingEnabled = false;

      // 1. Cozy Wooden Study Wall & Wainscoting
      rect(ctx, 0, 0, CANVAS_W, 118, '#3b2419');
      // Subtle vertical wallpaper stripes
      for (let x = 0; x < CANVAS_W; x += 12) {
        rect(ctx, x, 0, 2, 118, '#462b1d');
      }
      // Upper wood molding & baseboard
      rect(ctx, 0, 0, CANVAS_W, 5, '#593420');
      rect(ctx, 0, 5, CANVAS_W, 1, '#23140e');
      rect(ctx, 0, 96, CANVAS_W, 24, '#54311e');
      rect(ctx, 0, 96, CANVAS_W, 2, '#7c4829');
      rect(ctx, 0, 98, CANVAS_W, 1, '#23140e');
      // Warm oak plank floor
      rect(ctx, 0, 118, CANVAS_W, 50, '#7c4a2a');
      for (let fy = 124; fy < CANVAS_H; fy += 10) {
        rect(ctx, 0, fy, CANVAS_W, 1, '#5e351c');
      }
      // Woven study rug under chair & pet
      bevelRect(ctx, 78, 134, 184, 28, '#9f2c2c', '#23140e');
      rect(ctx, 84, 139, 172, 18, '#b93838');
      rect(ctx, 88, 143, 164, 10, '#f59e0b');
      rect(ctx, 92, 145, 156, 6, '#9f2c2c');

      // 2. Large Cozy Study Window (x=114..226, y=14..84) matching ambient mode!
      const wx = 114;
      const wy = 14;
      const ww = 112;
      const wh = 70;
      bevelRect(ctx, wx - 4, wy - 4, ww + 8, wh + 8, '#6e3f24', '#23140e');

      // Sky background inside window
      if (mode === 'stream') {
        // Sunlit forest morning sky
        rect(ctx, wx, wy, ww, 26, '#38bdf8');
        rect(ctx, wx, wy + 26, ww, 20, '#7dd3fc');
        rect(ctx, wx, wy + 46, ww, 24, '#bae6fd');
        // Warm pixel sun
        rect(ctx, wx + 84, wy + 8, 12, 12, '#fef08a');
        rect(ctx, wx + 86, wy + 10, 8, 8, '#facc15');
        // Drifting clouds
        const cloudShift = Math.floor((now / 120) % (ww + 30)) - 20;
        rect(ctx, wx + ((cloudShift + ww) % ww), wy + 14, 18, 5, '#ffffff');
        rect(ctx, wx + ((cloudShift + 4 + ww) % ww), wy + 11, 10, 3, '#ffffff');
        // Distant sunlit pine hills
        rect(ctx, wx, wy + 46, ww, 24, '#15803d');
        rect(ctx, wx + 8, wy + 40, 26, 8, '#16a34a');
        rect(ctx, wx + 54, wy + 42, 34, 6, '#16a34a');
        // Sparkling forest brook across bottom of window
        rect(ctx, wx, wy + 57, ww, 13, '#0284c7');
        rect(ctx, wx, wy + 59, ww, 8, '#38bdf8');
        const shimmerStep = Math.floor(now / 160);
        for (let i = 0; i < 8; i++) {
          const sx = wx + ((i * 15 + shimmerStep * 3) % (ww - 8));
          const sy = wy + 60 + (i % 3) * 2;
          rect(ctx, sx, sy, 6, 1, '#e0f2fe');
        }
      } else if (mode === 'rain') {
        // Cozy rainy twilight indigo
        rect(ctx, wx, wy, ww, 30, '#1e293b');
        rect(ctx, wx, wy + 30, ww, 40, '#334155');
        // Rainclouds
        rect(ctx, wx + 6, wy + 8, 36, 9, '#475569');
        rect(ctx, wx + 56, wy + 12, 44, 10, '#475569');
        // Distant misty pine silhouettes
        rect(ctx, wx, wy + 50, ww, 20, '#1e293b');
        for (let pxTree = 4; pxTree < ww - 6; pxTree += 14) {
          rect(ctx, wx + pxTree, wy + 44 + (pxTree % 4), 8, 8, '#0f172a');
          rect(ctx, wx + pxTree + 2, wy + 40 + (pxTree % 4), 4, 4, '#0f172a');
        }
        // Animated diagonal pixel raindrops
        ctx.save();
        try {
          ctx.beginPath();
          ctx.rect(wx, wy, ww, wh);
          ctx.clip();
          for (const drop of raindrops) {
            const dy = (drop.y + (now / 16) * drop.speed) % (wh + 8);
            const dx = (drop.x - dy * 0.28 + ww * 2) % ww;
            ctx.fillStyle = '#93c5fd';
            ctx.fillRect(Math.round(wx + dx), Math.round(wy + dy), 1, drop.len);
            ctx.fillStyle = '#e0f2fe';
            ctx.fillRect(Math.round(wx + dx), Math.round(wy + dy + drop.len - 1), 1, 1);
          }
        } finally {
          ctx.restore();
        }
      } else {
        // Starry night sky (for fireplace or quiet off mode)
        rect(ctx, wx, wy, ww, 24, '#0f172a');
        rect(ctx, wx, wy + 24, ww, 24, '#1e1b4b');
        rect(ctx, wx, wy + 48, ww, 22, mode === 'fireplace' ? '#312e81' : '#3b2454');
        // Crescent pixel moon
        rect(ctx, wx + 86, wy + 9, 10, 10, '#fef08a');
        rect(ctx, wx + 90, wy + 9, 6, 7, '#0f172a');
        // Twinkling pixel stars
        for (const st of stars) {
          const twinkle = Math.sin(now / 380 + st.phase);
          if (twinkle > -0.25) {
            px(ctx, wx + st.x, wy + st.y, twinkle > 0.55 ? '#ffffff' : '#fde047');
          }
        }
        // Silhouetted village roofline & distant warm window dot
        rect(ctx, wx, wy + 54, ww, 16, '#111827');
        rect(ctx, wx + 18, wy + 46, 18, 12, '#1f2937');
        rect(ctx, wx + 24, wy + 50, 4, 4, '#fbbf24');
        rect(ctx, wx + 66, wy + 48, 22, 10, '#1f2937');
        rect(ctx, wx + 74, wy + 51, 4, 3, '#f59e0b');
      }

      // Window cross muntins & inner highlight
      rect(ctx, wx + ww / 2 - 2, wy, 4, wh, '#6e3f24');
      rect(ctx, wx, wy + wh / 2 - 2, ww, 4, '#6e3f24');
      rect(ctx, wx + ww / 2 - 2, wy, 1, wh, '#23140e');
      rect(ctx, wx, wy + wh / 2 - 2, ww, 1, '#23140e');
      // Windowsill ledge + cute pixel potted succulent
      bevelRect(ctx, wx - 8, wy + wh + 2, ww + 16, 7, '#8c5230', '#23140e');
      // Tiny potted plant on left windowsill
      rect(ctx, wx + 4, wy + wh - 6, 10, 8, '#c2410c');
      rect(ctx, wx + 3, wy + wh - 7, 12, 2, '#ea580c');
      rect(ctx, wx + 6, wy + wh - 11, 6, 4, '#22c55e');
      rect(ctx, wx + 8, wy + wh - 13, 2, 2, '#86efac');

      // 3. Left Wall: Cozy Mini Brick Fireplace (ignites warmly in 'fireplace' mode!) OR Bookshelf
      bevelRect(ctx, 14, 24, 78, 86, '#6b3a22', '#23140e');
      if (mode === 'fireplace') {
        // Brick hearth facade
        rect(ctx, 18, 28, 70, 78, '#7c2d12');
        for (let by = 32; by < 102; by += 8) {
          rect(ctx, 18, by, 70, 1, '#451a03');
          const offset = (by / 8) % 2 === 0 ? 0 : 7;
          for (let bx = 24 + offset; bx < 84; bx += 14) {
            rect(ctx, bx, by, 1, 8, '#451a03');
          }
        }
        // Mantelpiece
        bevelRect(ctx, 10, 44, 86, 8, '#854d27', '#23140e');
        // Tiny trophy / clock on mantel
        rect(ctx, 44, 34, 14, 10, '#f59e0b');
        rect(ctx, 46, 36, 10, 6, '#fef3c7');
        rect(ctx, 50, 38, 2, 3, '#23140e');
        // Firebox opening
        rect(ctx, 28, 60, 50, 46, '#1c120d');
        rect(ctx, 32, 96, 42, 6, '#5c3317'); // logs
        // Animated pixel fire (crisp layered flames)
        const fTick = Math.floor(now / 110);
        const fFlicker = fTick % 3;
        rect(ctx, 38, 78 - fFlicker, 30, 18 + fFlicker, '#ea580c');
        rect(ctx, 42, 72 + (fFlicker % 2), 22, 22, '#f97316');
        rect(ctx, 46, 78 - (fFlicker === 1 ? 3 : 0), 14, 16, '#facc15');
        rect(ctx, 50, 84, 6, 8, '#fef9c3');
        // Rising embers
        const emberY = 70 - ((Math.floor(now / 70)) % 14);
        px(ctx, 45 + (fTick % 12), emberY, '#fde047');
        px(ctx, 58 - (fTick % 9), emberY + 4, '#fb923c');
        // Layered warm hearth floor glow (alpha fills)
        ctx.fillStyle = `rgba(251, 146, 60, ${0.14 + (fFlicker === 1 ? 0.04 : 0)})`;
        ctx.fillRect(18, 106, 72, 20);
        ctx.fillStyle = 'rgba(253, 224, 71, 0.08)';
        ctx.fillRect(28, 110, 52, 12);
      } else {
        // Warm CS Bookshelf with colorful spines
        rect(ctx, 18, 28, 70, 78, '#3f2213');
        const shelfYs = [46, 68, 90];
        const bookPalette = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4'];
        shelfYs.forEach((sy, rowIdx) => {
          rect(ctx, 18, sy, 70, 4, '#6b3a22');
          let bx = 21;
          for (let b = 0; b < 9 && bx < 80; b++) {
            const bw = 5 + ((b + rowIdx) % 3);
            const bh = 12 + ((b * 3 + rowIdx) % 5);
            const col = bookPalette[(b + rowIdx * 3) % bookPalette.length];
            rect(ctx, bx, sy - bh, bw, bh, col);
            rect(ctx, bx, sy - bh, 1, bh, shadeHex(col, 0.25));
            rect(ctx, bx + bw - 1, sy - bh, 1, bh, shadeHex(col, -0.3));
            bx += bw + 1;
          }
        });
      }

      // 4. Right Wall: CS Study Corkboard / Pennant
      bevelRect(ctx, 250, 22, 74, 48, '#b47846', '#23140e');
      rect(ctx, 254, 26, 66, 40, '#d6a46e');
      // Pinned sticky notes on corkboard
      rect(ctx, 258, 30, 18, 14, '#fef08a');
      rect(ctx, 266, 29, 2, 2, '#ef4444');
      rect(ctx, 260, 34, 12, 1, '#92400e');
      rect(ctx, 260, 37, 10, 1, '#92400e');

      rect(ctx, 282, 32, 20, 16, '#bae6fd');
      rect(ctx, 291, 31, 2, 2, '#2563eb');
      rect(ctx, 285, 36, 13, 1, '#1e3a8a');
      rect(ctx, 285, 39, 10, 1, '#1e3a8a');
      rect(ctx, 285, 42, 12, 1, '#1e3a8a');

      rect(ctx, 263, 49, 24, 12, '#fbcfe8');
      rect(ctx, 274, 48, 2, 2, '#db2777');
      rect(ctx, 266, 53, 16, 1, '#9d174d');
      rect(ctx, 266, 56, 12, 1, '#9d174d');

      // 5. Player's Customized Character & Pet Companion!
      // Character stands/studies behind the wooden desk
      const charJump = isCelebrating ? -Math.abs(Math.round(Math.sin(now / 110) * 6)) : 0;
      const charMoving = isCelebrating;
      drawWorldCharacter(
        ctx,
        158,
        125 + charJump,
        charCfg,
        'right',
        charMoving,
        now,
        false
      );

      // Cozy Pet Cushion on the right floor
      bevelRect(ctx, 244, 134, 52, 16, '#db2777', '#23140e');
      rect(ctx, 248, 137, 44, 10, '#f472b6');

      const petState: 'idle' | 'walking' | 'sleeping' | 'happy' = isCelebrating
        ? 'happy'
        : isRunning && !isBreak
          ? 'sleeping'
          : isBreak
            ? 'sleeping'
            : 'idle';
      const petJump = isCelebrating ? -Math.abs(Math.round(Math.sin(now / 95 + 1) * 5)) : 0;
      drawWorldPet(
        ctx,
        270,
        142 + petJump,
        petCfg,
        'left',
        petState,
        now
      );

      // 6. Foreground Cozy Oak Study Desk (in front of character torso so character looks seated at desk!)
      const deskX = 96;
      const deskY = 109;
      const deskW = 142;
      // Desk legs
      bevelRect(ctx, deskX + 4, deskY + 12, 10, 32, '#6b3a22', '#23140e');
      bevelRect(ctx, deskX + deskW - 14, deskY + 12, 10, 32, '#6b3a22', '#23140e');
      // Desk top & front apron
      bevelRect(ctx, deskX, deskY, deskW, 14, '#9a5832', '#23140e');
      rect(ctx, deskX + 2, deskY + 2, deskW - 4, 3, '#b86d40');
      // Little drawer handle
      bevelRect(ctx, deskX + 18, deskY + 14, 42, 14, '#7d4425', '#23140e');
      rect(ctx, deskX + 35, deskY + 20, 8, 2, '#facc15');

      // 7. Desk Props: Warm Flickering Desk Lamp, Stacked CS Textbooks, Mini Laptop, Steaming Coffee Mug
      // (a) Stacked CS Textbooks on left side of desk
      bevelRect(ctx, deskX + 6, deskY - 6, 26, 7, '#2563eb', '#23140e');
      rect(ctx, deskX + 9, deskY - 4, 18, 2, '#93c5fd');
      bevelRect(ctx, deskX + 8, deskY - 12, 24, 7, '#dc2626', '#23140e');
      rect(ctx, deskX + 11, deskY - 10, 16, 2, '#fca5a5');
      bevelRect(ctx, deskX + 10, deskY - 17, 20, 6, '#059669', '#23140e');
      rect(ctx, deskX + 12, deskY - 15, 14, 1, '#a7f3d0');

      // (b) Open Notebook + Pixel Laptop in center of desk
      bevelRect(ctx, deskX + 46, deskY - 16, 32, 17, '#334155', '#23140e');
      rect(ctx, deskX + 49, deskY - 14, 26, 12, '#0f172a');
      // Animated terminal code lines on laptop screen when focusing
      const cursorBlink = Math.floor(now / 320) % 2 === 0;
      rect(ctx, deskX + 51, deskY - 12, 10, 1, '#4ade80');
      rect(ctx, deskX + 51, deskY - 9, isRunning ? 16 : 8, 1, '#38bdf8');
      rect(ctx, deskX + 51, deskY - 6, 12, 1, '#facc15');
      if (isRunning && cursorBlink) {
        rect(ctx, deskX + 65, deskY - 6, 3, 2, '#4ade80');
      }
      // Laptop keyboard base
      rect(ctx, deskX + 43, deskY + 1, 38, 3, '#475569');

      // (c) Steaming Pixel Coffee Mug
      const mugX = deskX + 90;
      const mugY = deskY - 9;
      bevelRect(ctx, mugX, mugY, 12, 10, '#f8fafc', '#23140e');
      rect(ctx, mugX + 2, mugY + 2, 8, 2, '#78350f'); // hot coffee surface
      rect(ctx, mugX + 12, mugY + 2, 3, 5, '#e2e8f0'); // mug handle
      px(ctx, mugX + 13, mugY + 3, '#23140e');
      // Rising animated pixel steam wisps
      const steamTick = Math.floor(now / 260);
      for (let s = 0; s < 3; s++) {
        const sy = mugY - 3 - ((steamTick + s * 3) % 10);
        const sx = mugX + 3 + s * 3 + (((steamTick + s) % 2 === 0) ? 0 : 1);
        ctx.fillStyle = sy < mugY - 9 ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.72)';
        ctx.fillRect(sx, sy, 2, 2);
      }

      // (d) Warm Flickering Brass Desk Lamp on right side of desk
      const lampX = deskX + 114;
      const lampY = deskY - 24;
      // Lamp base & arm
      bevelRect(ctx, lampX + 4, deskY - 3, 14, 4, '#d97706', '#23140e');
      rect(ctx, lampX + 12, lampY + 6, 3, 18, '#b45309');
      rect(ctx, lampX + 6, lampY + 4, 9, 3, '#d97706');
      // Lampshade
      bevelRect(ctx, lampX - 2, lampY, 16, 9, '#f59e0b', '#23140e');
      rect(ctx, lampX, lampY + 7, 12, 2, '#fef08a');
      // Warm flickering layered light cone (alpha polygon fills)
      const lampPulse = 0.11 + Math.sin(now / 420) * 0.025 + (Math.sin(now / 170) > 0.88 ? 0.015 : 0);
      ctx.fillStyle = `rgba(253, 224, 71, ${lampPulse.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(lampX, lampY + 9);
      ctx.lineTo(lampX + 12, lampY + 9);
      ctx.lineTo(lampX + 26, deskY + 8);
      ctx.lineTo(lampX - 24, deskY + 8);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = `rgba(254, 240, 138, ${(lampPulse * 0.65).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(lampX + 2, lampY + 9);
      ctx.lineTo(lampX + 10, lampY + 9);
      ctx.lineTo(lampX + 16, deskY + 5);
      ctx.lineTo(lampX - 12, deskY + 5);
      ctx.closePath();
      ctx.fill();

      // 8. Celebration / Click Particles
      const particles = particlesRef.current;
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += 1;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.025;
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        if (p.kind === 'heart') {
          drawTinyPixelHeart(ctx, p.x, p.y, p.color);
        } else if (p.kind === 'star') {
          drawTinyPixelStar(ctx, p.x, p.y, p.color, 1);
        } else {
          rect(ctx, p.x, p.y, 2, 2, p.color);
        }
      }

      // 9. Crisp Top-Left Status Pill on Canvas
      const statusText = isCelebrating
        ? '★ 专注达成！干得漂亮'
        : isRunning
          ? isBreak
            ? '✦ 课间小憩 · 放松护眼'
            : '◆ 深度专注中 · 认真自习'
          : '◆ 准备就绪 · 点击开始';

      ctx.fillStyle = 'rgba(28, 16, 10, 0.78)';
      ctx.fillRect(6, 6, 102, 14);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(6, 6, 102, 1);
      ctx.fillRect(6, 19, 102, 1);
      ctx.fillStyle = '#fef3c7';
      ctx.font = 'bold 8px monospace';
      ctx.fillText(statusText, 10, 16);

      // Pet name tag near cushion
      ctx.fillStyle = 'rgba(28, 16, 10, 0.72)';
      ctx.fillRect(244, 152, 52, 12);
      ctx.fillStyle = '#fbcfe8';
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(petCfg.name.slice(0, 6), 270, 161);
      ctx.textAlign = 'start';
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const render = (now: number) => {
      if (document.hidden || reducedMotion) {
        rafId = null;
        return;
      }
      renderFrame(now);
      rafId = window.requestAnimationFrame(render);
    };

    const syncPlayback = () => {
      if (reducedMotion) {
        stopLoop();
        renderFrame(0);
        return;
      }
      if (document.hidden) {
        stopLoop();
        return;
      }
      if (rafId === null) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    staticRedrawRef.current = () => {
      if (reducedMotion) {
        renderFrame(0);
      }
    };

    const onVisibilityChange = () => syncPlayback();
    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      syncPlayback();
    };

    syncPlayback();
    document.addEventListener('visibilitychange', onVisibilityChange);
    if (mq) {
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', onMotionChange);
      } else if (typeof mq.addListener === 'function') {
        mq.addListener(onMotionChange);
      }
    }

    return () => {
      staticRedrawRef.current = null;
      stopLoop();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (mq) {
        if (typeof mq.removeEventListener === 'function') {
          mq.removeEventListener('change', onMotionChange);
        } else if (typeof mq.removeListener === 'function') {
          mq.removeListener(onMotionChange);
        }
      }
    };
  }, [open]);

  // Preset Selection
  const handleSelectPreset = (id: TimerPresetId) => {
    soundEngine.playClick();
    endAtRef.current = null;
    completedRef.current = false;
    const next = getPresetById(id);
    secondsLeftRef.current = next.durationSec;
    remainingMsRef.current = next.durationSec * 1000;
    setPresetId(id);
    setRunning(false);
    setSecondsLeft(next.durationSec);
    setCelebration(null);
  };

  const handleToggleRun = () => {
    soundEngine.playClick();
    if (!running && (secondsLeft <= 0 || remainingMsRef.current <= 0)) {
      secondsLeftRef.current = activePreset.durationSec;
      remainingMsRef.current = activePreset.durationSec * 1000;
      setSecondsLeft(activePreset.durationSec);
    }
    completedRef.current = false;
    setCelebration(null);
    setRunning((prev) => !prev);
  };

  const handleReset = () => {
    soundEngine.playClick();
    endAtRef.current = null;
    completedRef.current = false;
    secondsLeftRef.current = activePreset.durationSec;
    remainingMsRef.current = activePreset.durationSec * 1000;
    setRunning(false);
    setSecondsLeft(activePreset.durationSec);
    setCelebration(null);
  };

  const handleSelectAmbient = (mode: AmbientMode) => {
    soundEngine.playLampSwitch(mode !== 'off');
    setAmbientMode(mode);
  };

  const handleVolumeChange = (nextVol: number) => {
    setPersisted((prev) => ({ ...prev, ambientVolume: nextVol }));
  };

  const handleCanvasInteract = () => {
    soundEngine.playCatMeow();
    spawnCelebrationBurst(10);
  };

  // To-do checklist handlers
  const handleAddTodo = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTodoText.trim();
    if (!trimmed) return;
    soundEngine.playClick();
    const item: StudyTodoItem = {
      id: `todo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      text: trimmed.slice(0, 64),
      done: false,
    };
    setPersisted((prev) => ({
      ...prev,
      todos: [item, ...prev.todos].slice(0, 30),
    }));
    setNewTodoText('');
  };

  const handleToggleTodo = (id: string) => {
    const target = persistedRef.current.todos.find((t) => t.id === id);
    if (target && !target.done) {
      soundEngine.playHeal();
      spawnCelebrationBurst(8);
    } else {
      soundEngine.playClick();
    }
    setPersisted((prev) => ({
      ...prev,
      todos: prev.todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
    }));
  };

  const handleDeleteTodo = (id: string) => {
    soundEngine.playClick();
    setPersisted((prev) => ({
      ...prev,
      todos: prev.todos.filter((t) => t.id !== id),
    }));
  };

  const handleClearDoneTodos = () => {
    soundEngine.playClick();
    setPersisted((prev) => ({
      ...prev,
      todos: prev.todos.filter((t) => !t.done),
    }));
    todoInputRef.current?.focus();
  };

  const handleApplyGradeTemplate = (tpl: GradeReviewTemplateDef) => {
    const existingNow = new Set(persisted.todos.map((t) => t.text.trim()));
    const toAddNow = tpl.tasks.filter((taskText) => !existingNow.has(taskText.trim()));

    if (toAddNow.length === 0) {
      soundEngine.playClick();
      setTemplateNotice(`${tpl.label}清单已全部在列`);
      return;
    }

    soundEngine.playHeal();
    spawnCelebrationBurst(8);
    setTemplateNotice(`已加入 ${toAddNow.length} 项「${tpl.label}」`);

    const nowStamp = Date.now();
    setPersisted((prev) => {
      const existingTitles = new Set(prev.todos.map((t) => t.text.trim()));
      const newItems: StudyTodoItem[] = [];
      tpl.tasks.forEach((taskText, idx) => {
        const normalized = taskText.trim();
        if (!normalized || existingTitles.has(normalized)) return;
        existingTitles.add(normalized);
        newItems.push({
          id: `todo_${tpl.id}_${nowStamp}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
          text: normalized,
          done: false,
        });
      });
      if (newItems.length === 0) return prev;
      return {
        ...prev,
        todos: [...newItems, ...prev.todos].slice(0, 30),
      };
    });
  };

  if (!open) return null;

  // Segmented pixel progress ring calculations (24 discrete crisp blocks)
  const totalSec = Math.max(1, activePreset.durationSec);
  const progress = Math.max(0, Math.min(1, (totalSec - secondsLeft) / totalSec));
  const ringSegments = 24;
  const filledSegments =
    secondsLeft === 0 ? ringSegments : Math.floor(progress * ringSegments);
  const doneTodoCount = persisted.todos.filter((t) => t.done).length;
  const activeAmbient =
    AMBIENT_OPTIONS.find((o) => o.id === ambientMode) ?? AMBIENT_OPTIONS[0];

  const todayDateKey = getTodayDateKey();
  const quickDemoClaimedToday = !canClaimDailyReward(
    persisted.quickDemoRewardedDate,
    todayDateKey,
  );
  const quickDemoRewardSuppressed = presetId === 'quick10s' && quickDemoClaimedToday;
  const todaySessionsCount = isSameOrFutureDate(persisted.todayDate, todayDateKey)
    ? persisted.todaySessions
    : 0;

  return (
    <div
      data-px-theme="cabin"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/65"
      onMouseDown={(e) => {
        backdropDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const shouldClose =
          backdropDownRef.current &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
        backdropDownRef.current = false;
        if (shouldClose) {
          handleClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`${EDITION.isPureGame ? '福瑞计科' : '东东计科'}·像素自习室与专注番茄钟`}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="px-modal max-h-full w-full max-w-[940px] focus:outline-none"
      >
        {/* Single-line Cozy Oak Library Header */}
        <div className="px-modal-head flex shrink-0 flex-nowrap items-center justify-between gap-2 px-3 py-1.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[#fae094] shadow-[inset_0_2px_0_#fff7d6,inset_0_-2px_0_#b47822]">
              <PixelUiIcon name="clock" size={16} />
            </div>
            <h2 className="min-w-0 truncate text-sm font-black tracking-wide text-[var(--px-head-fg)]">
              {`${EDITION.isPureGame ? '福瑞计科' : '东东计科'} · 像素自习室`}
            </h2>
            <span
              className="hidden shrink-0 items-center gap-1 whitespace-nowrap border-2 px-1.5 py-0.5 text-[10px] font-black sm:inline-flex"
              style={{
                backgroundColor: studyRank.bg,
                borderColor: studyRank.border,
                color: studyRank.text,
              }}
            >
              <PixelUiIcon name={studyRank.icon} size={11} />
              <span>{studyRank.label}</span>
            </span>
            <span
              className="px-plate hidden shrink-0 items-center gap-1 whitespace-nowrap py-0.5 text-[10px] tabular-nums text-[#dcfce7] sm:inline-flex"
              title="今日已完成的专注番茄钟轮数（每日零点自动重置）"
            >
              <span>
                今日专注 <strong className="text-[#86efac]">{todaySessionsCount}</strong> 轮
              </span>
            </span>
            <span className="px-plate hidden shrink-0 whitespace-nowrap py-0.5 text-[10px] tabular-nums md:inline-flex">
              <span>
                累计 <strong className="text-[#fef08a]">{persisted.totalMinutes}</strong>m
              </span>
              <span className="opacity-70">·</span>
              <span>
                <strong className="text-[#fef08a]">{persisted.completedSessions}</strong> 轮
              </span>
            </span>
            <span className="hidden shrink-0 items-center gap-1 whitespace-nowrap text-[10px] font-bold text-[#fde59c]/90 xl:inline-flex">
              <PixelUiIcon name="paw" size={11} />
              <span>
                {character.nickname} &amp; {pet.name}
              </span>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <div className="px-plate shrink-0 whitespace-nowrap py-0.5 text-xs tabular-nums">
              <PixelUiIcon name="honey" size={13} />
              <span className="tabular-nums">{coins}</span>
              <span className="hidden text-[10px] font-bold opacity-85 sm:inline">蜜罐币</span>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="关闭像素自习室"
              className="px-close shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Main 2-Column Compact Study Body (Zero Vertical Scroll at 1280x610) */}
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto bg-[#ebd1a1] p-2.5 text-[var(--px-fg)] md:grid md:grid-cols-12 md:content-start [@media(max-height:480px)]:gap-1.5 [@media(max-height:480px)]:p-1.5">
          {storageError && (
            <div
              role="alert"
              className="px-card flex items-center gap-2 !bg-[#fee2e2] px-2.5 py-1.5 text-[#7f1d1d] md:col-span-12"
            >
              <PixelUiIcon name="settings" size={14} />
              <span className="min-w-0 flex-1 text-xs font-bold leading-snug">
                {storageError}
              </span>
              <button
                type="button"
                onClick={() => {
                  setStorageError(null);
                  modalRef.current?.focus();
                }}
                className="shrink-0 border border-[var(--px-ink)] bg-[#fecaca] p-0.5 text-[#7f1d1d] hover:brightness-105 cursor-pointer"
                aria-label="关闭存储警告"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}

          {/* LEFT COLUMN (6 cols): Study Desk Canvas + Pomodoro Timer */}
          <div className="flex shrink-0 flex-col gap-2 md:min-h-0 md:col-span-6">
            {/* Cozy Pixel Study Desk Companion Canvas (340 x 168) */}
            <div className="shrink-0 overflow-hidden border-2 border-[var(--px-ink)] bg-[#2a170e] p-1 shadow-[inset_0_0_0_2px_#6b3d1e,3px_3px_0_rgba(42,23,11,0.45)]">
              <div className="relative overflow-hidden border-2 border-[#1a0d07]">
                <canvas
                  ref={canvasRef}
                  width={CANVAS_W}
                  height={CANVAS_H}
                  onClick={handleCanvasInteract}
                  title="点击和桌面宠物互动加油！"
                  className="block h-auto w-full cursor-pointer select-none [@media(max-height:480px)]:mx-auto [@media(max-height:480px)]:max-h-[112px] [@media(max-height:480px)]:w-auto"
                  style={{ imageRendering: 'pixelated' }}
                />
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 px-1 text-[10px] font-semibold text-[#fed7aa]">
                <span className="inline-flex min-w-0 items-center gap-1 truncate">
                  <PixelUiIcon name={activeAmbient.icon} size={11} />
                  <span className="truncate">窗外景致：{activeAmbient.desc}</span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 text-[#fde68a]">
                  <PixelUiIcon name="paw" size={11} />
                  <span>点击摸摸 {pet.name}</span>
                </span>
              </div>
            </div>

            {/* Celebration / Storage Error Banner */}
            {celebration && (
              <div
                role={celebration.isError ? 'alert' : 'status'}
                aria-live={celebration.isError ? 'assertive' : 'polite'}
                className={`px-card flex items-center gap-2 px-2.5 py-1.5 ${
                  celebration.isError
                    ? '!bg-[#fee2e2] text-[#7f1d1d]'
                    : '!bg-[#fef3c7] text-[#451a03]'
                }`}
              >
                <PixelUiIcon
                  name={
                    celebration.isError
                      ? 'settings'
                      : celebration.coinsAwarded > 0
                        ? 'trophy'
                        : 'heart'
                  }
                  size={15}
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-black">{celebration.title}</div>
                  <div
                    className={`truncate text-[10px] font-semibold ${
                      celebration.isError ? 'text-[#991b1b]' : 'text-[#78350f]'
                    }`}
                  >
                    {celebration.detail}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCelebration(null);
                    modalRef.current?.focus();
                  }}
                  className={`border border-[var(--px-ink)] p-0.5 hover:brightness-105 ${
                    celebration.isError
                      ? 'bg-[#fecaca] text-[#7f1d1d]'
                      : 'bg-[#fae094] text-[#381e0c]'
                  }`}
                  aria-label="收起提示"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}

            {/* Timer Card: Presets + Segmented Pixel Progress Ring + Controls */}
            <div className="px-card flex shrink-0 flex-col justify-between gap-2 p-2.5 md:flex-1">
              {/* 4 Preset Mode Pills */}
              <div className="grid grid-cols-2 gap-1.5">
                {TIMER_PRESETS.map((preset) => {
                  const selected = preset.id === presetId;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => handleSelectPreset(preset.id)}
                      data-active={selected ? 'true' : undefined}
                      className={`px-btn min-h-0 w-full justify-between px-2 py-1 text-left text-[11px] ${
                        selected ? 'px-btn-accent' : ''
                      }`}
                    >
                      <span className="inline-flex min-w-0 items-center gap-1 truncate">
                        <PixelUiIcon name={preset.icon} size={12} />
                        <span className="truncate">{preset.shortLabel}</span>
                      </span>
                      <span
                        className={`ml-1 inline-flex shrink-0 items-center gap-0.5 border border-[var(--px-ink)] px-1 py-0.5 text-[10px] font-black tabular-nums ${
                          selected
                            ? 'bg-[#351b09] text-[#fef3c7]'
                            : 'bg-[#fff6e0] text-[#5c3317]'
                        }`}
                      >
                        {preset.id === 'quick10s' && quickDemoClaimedToday ? (
                          <span>今日已领</span>
                        ) : preset.rewardCoins > 0 ? (
                          <>
                            <span>+{preset.rewardCoins}</span>
                            <PixelUiIcon name="honey" size={10} />
                          </>
                        ) : (
                          <span>休息</span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Segmented Pixel Ring + Clock + Action Buttons */}
              <div className="flex flex-col gap-2.5 border-2 border-[var(--px-card-border)] bg-[#f6e6c4] px-2.5 py-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-2.5">
                  {/* Crisp 24-Block Segmented Pixel Progress Ring */}
                  <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
                    <svg
                      viewBox="0 0 100 100"
                      className="h-20 w-20"
                      aria-hidden="true"
                    >
                      {Array.from({ length: ringSegments }, (_, i) => {
                        const angleDeg = (i * 360) / ringSegments - 90;
                        const angleRad = (angleDeg * Math.PI) / 180;
                        const cx = 50 + Math.cos(angleRad) * 39;
                        const cy = 50 + Math.sin(angleRad) * 39;
                        const isFilled = i < filledSegments;
                        return (
                          <rect
                            key={i}
                            x={cx - 3.6}
                            y={cy - 3.6}
                            width={7.2}
                            height={7.2}
                            rx={1}
                            transform={`rotate(${angleDeg + 90} ${cx} ${cy})`}
                            fill={isFilled ? activePreset.accentHex : '#e6d3b1'}
                            stroke="#592c17"
                            strokeWidth={1.1}
                          />
                        );
                      })}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="font-mono text-base font-black tracking-tight text-[#3b210e] tabular-nums">
                        {formatClock(secondsLeft)}
                      </span>
                      <span className="text-[10px] font-bold tabular-nums text-[#754a26]">
                        {Math.round(progress * 100)}%
                      </span>
                    </div>
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1 text-xs font-black text-[#5c2614]">
                      <PixelUiIcon name={activePreset.icon} size={13} />
                      <span className="truncate">{activePreset.label}</span>
                      {activePreset.rewardCoins > 0 && !quickDemoRewardSuppressed && (
                        <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] tabular-nums text-[#9a3412]">
                          <span>+{activePreset.rewardCoins}</span>
                          <PixelUiIcon name="honey" size={11} />
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] font-semibold leading-snug text-[#6b4222]">
                      {running
                        ? activePreset.isBreak
                          ? '闭目养神喝口温水，稍后再战~'
                          : quickDemoRewardSuppressed
                            ? '10 秒快速体验进行中（今日体验奖已领，可切换 25m 赚蜜罐币）'
                            : '保持专注！完成后自动发放蜜罐币奖学金'
                        : secondsLeft === 0
                          ? '本轮已圆满完成！点击再开一轮'
                          : '选好白噪音与今日清单，点击开始自习'}
                    </div>
                  </div>
                </div>

                {/* Play/Pause & Reset Controls */}
                <div className="flex w-full shrink-0 items-center justify-end gap-1.5 sm:w-auto">
                  <button
                    type="button"
                    onClick={handleToggleRun}
                    className={`px-btn px-3 py-1.5 text-xs ${
                      running ? '' : 'px-btn-accent'
                    }`}
                  >
                    {running ? (
                      <>
                        <Pause className="h-3.5 w-3.5" />
                        <span>暂停</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" />
                        <span>{secondsLeft === 0 ? '再来一轮' : '开始专注'}</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleReset}
                    title="重置计时器"
                    aria-label="重置计时器"
                    className="px-btn h-8 w-8 px-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN (6 cols): Web Audio Ambient Synth + Study To-Do Checklist */}
          <div className="flex shrink-0 flex-col gap-2 md:min-h-0 md:col-span-6">
            {/* Web Audio Procedural White-Noise Synthesizer */}
            <div className="px-card p-2.5">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <PixelUiIcon
                    name={ambientMode === 'off' ? 'mute' : 'volume'}
                    size={14}
                  />
                  <h3 className="text-xs font-black text-[#3b210e]">
                    白噪音合成器（实时 Web Audio）
                  </h3>
                </div>
                <button
                  type="button"
                  data-bgm-mute-toggle="true"
                  aria-pressed={!bgmStatus.muted}
                  onClick={() => {
                    soundEngine.playClick();
                    worldBgmEngine.toggleMute();
                  }}
                  title="快捷开关小镇背景音乐"
                  className={`px-btn min-h-0 px-2 py-0.5 text-[10px] ${
                    bgmStatus.muted || ambientMode !== 'off' ? '' : 'px-btn-accent'
                  }`}
                >
                  <PixelUiIcon
                    name={bgmStatus.muted || ambientMode !== 'off' ? 'mute' : 'music'}
                    size={11}
                  />
                  <span>
                    {bgmStatus.muted
                      ? 'BGM 已静音'
                      : ambientMode !== 'off'
                        ? 'BGM 已避让'
                        : 'BGM 播放中'}
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {AMBIENT_OPTIONS.map((opt) => {
                  const active = ambientMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleSelectAmbient(opt.id)}
                      data-active={active ? 'true' : undefined}
                      className={`flex cursor-pointer flex-col border-2 px-2 py-1 text-left transition-all ${
                        active
                          ? 'border-[var(--px-ink)] bg-[#fae094] text-[#2a170b] shadow-[inset_0_2px_0_#fff7d6,inset_0_-2px_0_#b47822]'
                          : 'border-[#c89660] bg-[#f6e6c4] text-[#4a2612] hover:border-[var(--px-ink)] hover:bg-[#fae8bc]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 text-[11px] font-black">
                        <PixelUiIcon name={opt.icon} size={12} />
                        <span>{opt.label}</span>
                      </span>
                      <span className="text-[10px] font-semibold text-[#754a26]">
                        {opt.desc}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Volume Slider (0 - 100%) */}
              <div className="mt-1.5 flex items-center gap-2 border-2 border-[var(--px-card-border)] bg-[#f6e6c4] px-2 py-1">
                <span className="text-[10px] font-bold text-[#4a2612]">音量</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={persisted.ambientVolume}
                  onChange={(e) => handleVolumeChange(Number(e.target.value))}
                  aria-label="环境白噪音音量"
                  className="px-range flex-1"
                />
                <span className="w-8 text-right font-mono text-[10px] font-black text-[#3b210e] tabular-nums">
                  {persisted.ambientVolume}%
                </span>
              </div>
            </div>

            {/* Study Session To-Do Checklist */}
            <div className="px-card flex shrink-0 flex-col p-2.5 md:min-h-0 md:flex-1">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <h3 className="inline-flex items-center gap-1.5 text-xs font-black text-[#3b210e]">
                  <PixelUiIcon name="notes" size={14} />
                  <span>本次自习任务清单</span>
                </h3>
                <div className="flex items-center gap-2">
                  <span className="px-badge text-[10px] tabular-nums">
                    已完成 {doneTodoCount}/{persisted.todos.length}
                  </span>
                  {doneTodoCount > 0 && (
                    <button
                      type="button"
                      onClick={handleClearDoneTodos}
                      className="cursor-pointer text-[10px] font-bold text-[#9a3412] underline-offset-2 hover:underline"
                    >
                      清理已完成
                    </button>
                  )}
                </div>
              </div>

              {/* 1-Click CS Grade Review Checklist Presets */}
              <div className="mb-1.5 border-2 border-[var(--px-card-border)] bg-[#f6e6c4] p-1.5">
                <div className="mb-1 flex items-center justify-between gap-1 px-0.5">
                  <span className="inline-flex items-center gap-1 text-[10px] font-black text-[#5c3317]">
                    <PixelUiIcon name="sparkle" size={11} />
                    <span>计科年级复习模板（一键导入）</span>
                  </span>
                  {templateNotice && (
                    <span
                      role="status"
                      aria-live="polite"
                      className="truncate text-[10px] font-bold text-[#c2410c]"
                    >
                      {templateNotice}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {CS_GRADE_REVIEW_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleApplyGradeTemplate(tpl)}
                      title={`一键加入${tpl.label}复习清单（自动去重）`}
                      className="px-btn min-h-0 px-1.5 py-0.5 text-[11px]"
                    >
                      <PixelUiIcon name={tpl.icon} size={11} />
                      <span className="truncate">{tpl.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <form onSubmit={handleAddTodo} className="mb-1.5 flex gap-1.5">
                <input
                  ref={todoInputRef}
                  type="text"
                  value={newTodoText}
                  onChange={(e) => setNewTodoText(e.target.value)}
                  maxLength={64}
                  aria-label="添加学习任务"
                  placeholder="例如：复习操作系统 PV 信号量..."
                  className="min-w-0 flex-1 border-2 border-[var(--px-ink)] bg-[#fffdf7] px-2 py-1 text-xs font-medium text-[#3b210e] placeholder:text-[#8c6239] focus:border-[#d97706] focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-btn px-btn-accent min-h-0 shrink-0 px-2.5 py-1 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>添加</span>
                </button>
              </form>

              <div className="flex max-h-[168px] min-h-[110px] flex-1 flex-col gap-1 overflow-y-auto pr-0.5">
                {persisted.todos.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center border-2 border-dashed border-[#b88246] bg-[#f6e6c4] py-4 text-center text-xs font-medium text-[#754a26]">
                    <span>清单空空如也 ✦</span>
                    <span className="mt-0.5 text-[11px] text-[#8c6239]">
                      添加一个学习小目标，开启高效番茄钟吧！
                    </span>
                  </div>
                ) : (
                  persisted.todos.map((todo) => (
                    <div
                      key={todo.id}
                      className={`group flex items-center gap-2 border-2 px-2 py-1 transition-colors ${
                        todo.done
                          ? 'border-[#16a34a] bg-[#dcfce7]'
                          : 'border-[#c89660] bg-[#f6e6c4] hover:border-[var(--px-ink)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleTodo(todo.id)}
                        aria-label={todo.done ? '标记为未完成' : '标记为已完成'}
                        className={`flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center border-2 transition-colors ${
                          todo.done
                            ? 'border-[#14532d] bg-[#22c55e] text-white'
                            : 'border-[var(--px-ink)] bg-white hover:border-[#ea580c]'
                        }`}
                      >
                        {todo.done && <Check className="h-3 w-3 stroke-[3]" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleTodo(todo.id)}
                        className={`min-w-0 flex-1 cursor-pointer break-words text-left text-xs font-semibold ${
                          todo.done
                            ? 'text-[#14532d] line-through decoration-2'
                            : 'text-[#3b210e]'
                        }`}
                      >
                        {todo.text}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTodo(todo.id)}
                        aria-label="删除任务"
                        className="shrink-0 cursor-pointer p-0.5 text-[#8c6239] opacity-75 transition-colors hover:bg-[#fee2e2] hover:text-[#dc2626] hover:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
