import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { EDITION } from '../lib/editionConfig';
import {
  GAME_SETTINGS_CHANGED_EVENT,
  loadGameSettings,
  updateGameSettings,
  type GameSettings,
  type InputPromptMode,
  type TypewriterSpeedMode,
} from '../lib/gameSettings';
import {
  getConnectedGamepadInfo,
  subscribeGamepadConnection,
  type ConnectedGamepadInfo,
  type GamepadLayout,
} from '../lib/gamepadEngine';
import {
  DUNGEON_ACTIONS,
  KEYBIND_PRESETS,
  applyKeybindPreset,
  detectKeybindConflicts,
  formatInputCode,
  loadKeybinds,
  type DungeonActionId,
  type KeybindConflict,
  type KeybindMap,
  type KeybindPresetId,
} from '../lib/keybinds';
import { soundEngine } from '../lib/sound';
import { dungeonBgmEngine } from '../lib/dungeonBgm';
import { lyingFlatBgm } from '../lib/lyingFlatBgm';
import {
  setInstanceAmbientMuted,
  syncInstanceAmbientVolume,
} from '../lib/instanceAmbientAudio';
import {
  isAppFullscreen,
  subscribeDesktopFullscreenChange,
  toggleAppFullscreen,
} from '../lib/steamBridge';
import {
  TOWN_AMBIENCE_OPTIONS,
  worldBgmEngine,
  type TownAmbienceId,
  type WorldBgmStatus,
} from '../lib/worldBgm';

export interface GameSettingsModalProps {
  open: boolean;
  onClose: () => void;
  onOpenKeybinds?: () => void;
  onOpenSaveBackup?: () => void;
}

type SettingsModalTab = 'settings' | 'guide';

const AMBIENCE_CHIP_META: Record<
  TownAmbienceId,
  { shortLabel: string; icon: PixelUiIconName }
> = {
  off: { shortLabel: '关闭', icon: 'mute' },
  rain: { shortLabel: '细雨', icon: 'rain' },
  fireplace: { shortLabel: '壁炉', icon: 'firework' },
  breeze: { shortLabel: '微风', icon: 'spring' },
  windchime: { shortLabel: '风铃', icon: 'winter' },
};

const TYPEWRITER_OPTIONS: ReadonlyArray<{
  id: TypewriterSpeedMode;
  label: string;
  hint: string;
}> = [
  { id: 'normal', label: '标准', hint: '经典逐字节奏' },
  { id: 'fast', label: '快速', hint: '约 2.2x 语速' },
  { id: 'instant', label: '瞬间', hint: '整句立即显现' },
];

const INPUT_PROMPT_OPTIONS: ReadonlyArray<{
  id: InputPromptMode;
  label: string;
  hint: string;
}> = [
  { id: 'auto', label: '自动', hint: '随已连接手柄自动切换键位提示' },
  { id: 'keyboard', label: '键鼠', hint: '固定显示键盘与鼠标按键提示' },
  { id: 'xbox', label: 'Xbox', hint: '固定显示 Xbox (A/B/X/Y) 图标' },
  { id: 'playstation', label: 'PlayStation', hint: '固定显示 DualSense (×/○/□/△)' },
];

const LAYOUT_DISPLAY_LABELS: Record<GamepadLayout, string> = {
  xbox: 'Xbox 布局',
  playstation: 'PlayStation 布局',
  switch: 'Switch 布局',
  generic: '标准手柄',
};

function formatGamepadName(raw: string): string {
  const cleaned = raw
    .replace(/\s*\([^)]*Vendor:[^)]*\)/gi, '')
    .replace(/\s*\([^)]*STANDARD GAMEPAD[^)]*\)/gi, '')
    .trim();
  const label = cleaned || raw.trim() || '标准手柄';
  return label.length > 26 ? `${label.slice(0, 25)}…` : label;
}

const UNIVERSAL_SHORTCUTS: ReadonlyArray<{
  keys: string;
  label: string;
  icon: PixelUiIconName;
}> = [
  { keys: 'Alt + Enter', label: '切换弹窗全屏 / 窗口模式', icon: 'fullscreen' },
  { keys: 'Esc', label: '优先退出全屏再关闭弹窗', icon: 'door' },
  { keys: 'F11', label: '桌面全屏', icon: 'compass' },
  { keys: 'Ctrl + K', label: '小镇快捷指令', icon: 'sparkle' },
];

const GAMEPAD_GLYPH_LEGEND: ReadonlyArray<{
  glyph: string;
  label: string;
  toneClass: string;
}> = [
  { glyph: 'A', label: '确认', toneClass: 'bg-[#15803d] text-[#f0fdf4]' },
  { glyph: 'B', label: '返回', toneClass: 'bg-[#b91c1c] text-[#fef2f2]' },
  { glyph: 'X·Y', label: '互动', toneClass: 'bg-[#1d4ed8] text-[#eff6ff]' },
  { glyph: 'LB·RB', label: '切页', toneClass: 'bg-[#3f230e] text-[#fef3c7]' },
  { glyph: '十字键', label: '导航', toneClass: 'bg-[#3f230e] text-[#fef3c7]' },
  { glyph: 'Start', label: '菜单', toneClass: 'bg-[#5c2d0c] text-[#fde68a]' },
];

const ACTION_SHORT_LABEL_MAP: Record<DungeonActionId, string> =
  DUNGEON_ACTIONS.reduce(
    (acc, item) => {
      acc[item.id] = item.label.split(' / ')[0] ?? item.label;
      return acc;
    },
    {} as Record<DungeonActionId, string>,
  );

function findMatchingPresetId(binds: KeybindMap): KeybindPresetId | null {
  for (const preset of KEYBIND_PRESETS) {
    let matches = true;
    for (const action of DUNGEON_ACTIONS) {
      const currentSlots = binds[action.id];
      const presetSlots = preset.binds[action.id];
      if (
        !currentSlots ||
        !presetSlots ||
        currentSlots[0] !== presetSlots[0] ||
        currentSlots[1] !== presetSlots[1]
      ) {
        matches = false;
        break;
      }
    }
    if (matches) return preset.id;
  }
  return null;
}

function formatKeybindConflictSummary(conflicts: KeybindConflict[]): string {
  return conflicts
    .map((conflict) => {
      const keyLabel = formatInputCode(conflict.code);
      const uniqueActionLabels = Array.from(new Set(conflict.actions)).map(
        (actionId) => ACTION_SHORT_LABEL_MAP[actionId] ?? actionId,
      );
      const actionText =
        uniqueActionLabels.length === 1
          ? `${uniqueActionLabels[0]} 重复绑定`
          : uniqueActionLabels.join(' / ');
      return `${keyLabel} (${actionText})`;
    })
    .join('；');
}

function GamepadGlyphLegendStrip() {
  return (
    <div
      aria-label="手柄按键图例"
      className="border border-[#c79557] bg-[#f7e7c4]/90 px-2.5 py-1.5"
    >
      <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-black text-[#2a170b]">
          <PixelUiIcon name="gamepad" size={12} />
          <span>手柄按键图例</span>
          <span className="font-mono text-[10px] font-bold text-[#754a26]">
            Gamepad Legend
          </span>
        </div>
        <span className="text-[10px] font-bold text-[#754a26]">
          即插即用 · 支持 Xbox / DualSense / Switch
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {GAMEPAD_GLYPH_LEGEND.map((item) => (
          <div
            key={item.glyph}
            className="inline-flex items-center gap-1 border border-[#8f6334] bg-[#fffaf0] px-1.5 py-0.5"
          >
            <kbd
              className={`inline-flex items-center border border-[#2a170b] px-1 py-0 font-mono text-[10px] leading-tight font-black ${item.toneClass}`}
            >
              {item.glyph}
            </kbd>
            <span className="text-[10.5px] font-black text-[#2a170b]">
              {item.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

const UNIFIED_CONTROLS_TABLE: ReadonlyArray<{
  action: string;
  keyboard: string;
  xbox: string;
  playstation: string;
}> = [
  {
    action: '移动 / 菜单导航',
    keyboard: 'W A S D / 方向键',
    xbox: '左摇杆 / 十字键',
    playstation: '左摇杆 / 十字键',
  },
  {
    action: '跳跃 / 确认 / 推进对话',
    keyboard: 'Space',
    xbox: 'A',
    playstation: '× (Cross)',
  },
  {
    action: '冲刺 / 退出全屏或关闭弹窗',
    keyboard: 'Shift / Esc',
    xbox: 'B / RT',
    playstation: '○ / R2',
  },
  {
    action: '武器攻击（地牢） / 主线手账（大世界）',
    keyboard: '鼠标左键 / J',
    xbox: 'X / View',
    playstation: '□ / Touchpad',
  },
  {
    action: '弹窗全屏 / 桌面全屏',
    keyboard: 'Alt + Enter / F11',
    xbox: '—',
    playstation: '—',
  },
  {
    action: '场景交互 / 居民对话',
    keyboard: 'E / F',
    xbox: 'Y',
    playstation: '△ (Triangle)',
  },
  {
    action: '法术技能 / 副技能',
    keyboard: '鼠标右键 / K / U',
    xbox: 'LT',
    playstation: 'L2',
  },
  {
    action: '切换武器 / 剧情回看',
    keyboard: 'Q / E / 1-6',
    xbox: 'LB / RB',
    playstation: 'L1 / R1',
  },
  {
    action: '世界地图 / 小镇快捷指令',
    keyboard: 'M / Ctrl + K',
    xbox: 'Select (View)',
    playstation: 'Share / Create',
  },
  {
    action: '暂停菜单 / 设置中心',
    keyboard: 'Esc / F1 / F2',
    xbox: 'Start (Menu)',
    playstation: 'Options',
  },
];

interface ComfortToggleRowProps {
  icon: PixelUiIconName;
  title: string;
  desc: string;
  checked: boolean;
  onToggle: () => void;
}

function ComfortToggleRow({
  icon,
  title,
  desc,
  checked,
  onToggle,
}: ComfortToggleRowProps) {
  return (
    <div
      className={`flex items-center justify-between gap-2.5 border-2 p-2 transition-colors ${
        checked
          ? 'border-[#8f6334] bg-[#fffaf0]'
          : 'border-[#d6b680] bg-[#f4e4c2]/80'
      }`}
    >
      <div className="flex min-w-0 items-start gap-2">
        <div
          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] ${
            checked ? 'bg-[#fef3c7]' : 'bg-[#e7d0a6]'
          }`}
        >
          <PixelUiIcon name={icon} size={14} />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`h-2 w-2 shrink-0 border border-[#2a170b] ${
                checked ? 'bg-[#22c55e]' : 'bg-[#a8a29e]'
              }`}
            />
            <span className="truncate text-xs font-black text-[#2a170b]">
              {title}
            </span>
          </div>
          <div className="mt-0.5 line-clamp-2 text-[10.5px] leading-snug font-bold text-[#754a26]">
            {desc}
          </div>
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onToggle}
        className={`px-btn shrink-0 !min-h-[28px] !min-w-[68px] justify-center !px-2 text-[11px] font-black ${
          checked
            ? '!bg-[#2fa866] !text-[#f0fff6]'
            : '!bg-[#e7d0a6] !text-[#5c3718]'
        }`}
        style={
          checked
            ? {
                backgroundImage:
                  'linear-gradient(180deg, #3bb873 0%, #3bb873 56%, #248f55 56%, #248f55 100%)',
              }
            : undefined
        }
      >
        {checked && <PixelUiIcon name="check" size={11} />}
        <span>{checked ? '已开启' : '已关闭'}</span>
      </button>
    </div>
  );
}

export function GameSettingsModal({
  open,
  onClose,
  onOpenKeybinds,
  onOpenSaveBackup,
}: GameSettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsModalTab>('settings');
  const [bgmStatus, setBgmStatus] = useState<WorldBgmStatus>(() =>
    worldBgmEngine.getStatus(),
  );
  const [bgmVolume, setBgmVolume] = useState<number>(() =>
    worldBgmEngine.getVolume(),
  );
  const [sfxVolume, setSfxVolume] = useState<number>(() =>
    soundEngine.getEffectiveSfxVolume(),
  );
  const [ambienceVolume, setAmbienceVolume] = useState<number>(() =>
    worldBgmEngine.getStatus().ambienceVolume,
  );
  const [gameSettings, setGameSettings] = useState<GameSettings>(() =>
    loadGameSettings(),
  );
  const [gamepadInfo, setGamepadInfo] = useState<ConnectedGamepadInfo>(() =>
    getConnectedGamepadInfo(),
  );
  const [keybinds, setKeybinds] = useState<KeybindMap>(() => loadKeybinds());
  const [fullscreen, setFullscreen] = useState<boolean>(() =>
    isAppFullscreen(),
  );
  const [sfxTestPulse, setSfxTestPulse] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);
  const backdropDownRef = useRef(false);
  const initialOpenOnMountRef = useRef(open);
  const sfxTestTimerRef = useRef<number | null>(null);
  const lastSfxPreviewAtRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (sfxTestTimerRef.current !== null) {
        window.clearTimeout(sfxTestTimerRef.current);
        sfxTestTimerRef.current = null;
      }
    };
  }, []);

  const playTactileClick = useCallback(() => {
    if (soundEngine.getEffectiveSfxVolume() > 0.001) {
      soundEngine.playClick();
    }
  }, []);

  const playTactileSwitch = useCallback((enabled: boolean) => {
    if (soundEngine.getEffectiveSfxVolume() > 0.001) {
      soundEngine.playLampSwitch(enabled);
    }
  }, []);

  // Sync live audio, settings, gamepad, and fullscreen state while open
  useEffect(() => {
    if (!open) {
      initialOpenOnMountRef.current = false;
      return;
    }

    if (initialOpenOnMountRef.current) {
      initialOpenOnMountRef.current = false;
    } else {
      const latestBgm = worldBgmEngine.getStatus();
      setBgmStatus(latestBgm);
      setBgmVolume(worldBgmEngine.getVolume());
      setAmbienceVolume(latestBgm.ambienceVolume);
      setSfxVolume(soundEngine.getEffectiveSfxVolume());
      setGameSettings(loadGameSettings());
      setGamepadInfo(getConnectedGamepadInfo());
      setKeybinds(loadKeybinds());
      setFullscreen(isAppFullscreen());
    }

    const unsubBgm = worldBgmEngine.subscribe((next) => {
      setBgmStatus(next);
      setBgmVolume(next.volume);
      setAmbienceVolume(next.ambienceVolume);
    });

    const unsubGamepad = subscribeGamepadConnection((info) => {
      setGamepadInfo({
        connected: info.connected,
        name: info.connected ? info.name : '',
        layout: info.connected ? info.layout : 'generic',
      });
    });

    const unsubFullscreen = subscribeDesktopFullscreenChange((fs) => {
      setFullscreen(fs);
    });

    const onSfxChange = (ev: Event) => {
      const detail = (ev as CustomEvent<number> | undefined)?.detail;
      setSfxVolume(
        typeof detail === 'number' ? detail : soundEngine.getEffectiveSfxVolume(),
      );
    };

    const onSettingsChange = (ev: Event) => {
      const detail = (ev as CustomEvent<GameSettings> | undefined)?.detail;
      setGameSettings(detail ?? loadGameSettings());
    };

    const onStorageChange = (ev: StorageEvent) => {
      if (!ev.key || ev.key === 'dongdong_dungeon_keybinds_v1') {
        setKeybinds(loadKeybinds());
      }
    };

    window.addEventListener('dongdong:sfx-volume-changed', onSfxChange);
    window.addEventListener(GAME_SETTINGS_CHANGED_EVENT, onSettingsChange);
    window.addEventListener('storage', onStorageChange);

    return () => {
      unsubBgm();
      unsubGamepad();
      unsubFullscreen();
      window.removeEventListener('dongdong:sfx-volume-changed', onSfxChange);
      window.removeEventListener(GAME_SETTINGS_CHANGED_EVENT, onSettingsChange);
      window.removeEventListener('storage', onStorageChange);
    };
  }, [open]);

  // ESC key respects fullscreen-first exit before closing the Settings Center cleanly
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.key !== 'Escape') return;
      const modalEl = modalRef.current;
      if (modalEl?.getAttribute('data-px-fullscreen') === 'true') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        const fsBtn = modalEl.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
        if (fsBtn) {
          fsBtn.click();
        } else {
          modalEl.removeAttribute('data-px-fullscreen');
          playTactileClick();
          window.requestAnimationFrame(() => {
            window.dispatchEvent(new Event('resize'));
          });
        }
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      playTactileClick();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose, playTactileClick]);

  const handleBgmVolumeChange = useCallback(
    (nextVol: number) => {
      const clamped = Math.max(0, Math.min(1, nextVol));
      worldBgmEngine.unlock();
      if (clamped <= 0.001) {
        // Mute without wiping previous non-zero volume so unmuting restores it
        worldBgmEngine.setMuted(true);
        dungeonBgmEngine.setMuted(true);
        lyingFlatBgm.setMuted(true);
        setInstanceAmbientMuted(true);
        return;
      }
      worldBgmEngine.setVolume(clamped);
      dungeonBgmEngine.setVolume(clamped);
      lyingFlatBgm.setVolume(clamped);
      setBgmVolume(clamped);
      if (bgmStatus.muted) {
        worldBgmEngine.setMuted(false);
        dungeonBgmEngine.setMuted(false);
        lyingFlatBgm.setMuted(false);
        setInstanceAmbientMuted(false);
      }
    },
    [bgmStatus.muted],
  );

  const handleToggleBgmMute = useCallback(() => {
    const nextMuted = !bgmStatus.muted;
    worldBgmEngine.unlock();
    worldBgmEngine.setMuted(nextMuted);
    dungeonBgmEngine.setMuted(nextMuted);
    lyingFlatBgm.setMuted(nextMuted);
    setInstanceAmbientMuted(nextMuted);
    playTactileSwitch(!nextMuted);
  }, [bgmStatus.muted, playTactileSwitch]);

  const handleSfxVolumeChange = useCallback((nextVol: number) => {
    const clamped = Math.max(0, Math.min(1, nextVol));
    soundEngine.setSfxMuted(clamped <= 0.001);
    soundEngine.setSfxVolume(clamped);
    const updated = soundEngine.getEffectiveSfxVolume();
    setSfxVolume(updated);
    if (updated > 0.01) {
      const now = performance.now();
      if (now - lastSfxPreviewAtRef.current >= 140) {
        lastSfxPreviewAtRef.current = now;
        soundEngine.playClick();
      }
    }
  }, []);

  const handleTestSfx = useCallback(() => {
    soundEngine.setSfxMuted(false);
    if (soundEngine.getEffectiveSfxVolume() <= 0.001) {
      soundEngine.setSfxVolume(0.5);
    }
    setSfxVolume(soundEngine.getEffectiveSfxVolume());
    soundEngine.playSecretUnlock();
    if (sfxTestTimerRef.current !== null) {
      window.clearTimeout(sfxTestTimerRef.current);
    }
    setSfxTestPulse(true);
    sfxTestTimerRef.current = window.setTimeout(() => {
      sfxTestTimerRef.current = null;
      setSfxTestPulse(false);
    }, 360);
  }, []);

  const handleAmbienceVolumeChange = useCallback(
    (nextVol: number) => {
      const clamped = Math.max(0, Math.min(1, nextVol));
      worldBgmEngine.unlock();
      worldBgmEngine.setAmbienceVolume(clamped);
      syncInstanceAmbientVolume(clamped);
      setAmbienceVolume(clamped);
      if (clamped > 0 && bgmStatus.muted) {
        worldBgmEngine.setMuted(false);
        dungeonBgmEngine.setMuted(false);
        lyingFlatBgm.setMuted(false);
        setInstanceAmbientMuted(false);
      }
    },
    [bgmStatus.muted],
  );

  const handleSelectAmbience = useCallback(
    (id: TownAmbienceId) => {
      worldBgmEngine.unlock();
      if (id !== 'off') {
        if (bgmStatus.muted) {
          worldBgmEngine.setMuted(false);
          dungeonBgmEngine.setMuted(false);
          lyingFlatBgm.setMuted(false);
          setInstanceAmbientMuted(false);
        }
        if (ambienceVolume <= 0.01) {
          worldBgmEngine.setAmbienceVolume(0.45);
          syncInstanceAmbientVolume(0.45);
          setAmbienceVolume(0.45);
        }
      }
      worldBgmEngine.setAmbience(id);
      playTactileSwitch(id !== 'off');
    },
    [ambienceVolume, bgmStatus.muted, playTactileSwitch],
  );

  const handlePatchSettings = useCallback(
    (patch: Partial<GameSettings>, toggleState?: boolean) => {
      if (typeof toggleState === 'boolean') {
        playTactileSwitch(toggleState);
      } else {
        playTactileClick();
      }
      const next = updateGameSettings(patch);
      setGameSettings(next);
    },
    [playTactileClick, playTactileSwitch],
  );

  const handleToggleFullscreen = useCallback(async () => {
    playTactileClick();
    const next = await toggleAppFullscreen();
    setFullscreen(next);
  }, [playTactileClick]);

  const handleApplyKeybindPreset = useCallback(
    (presetId: KeybindPresetId) => {
      const next = applyKeybindPreset(presetId);
      setKeybinds(next);
      playTactileSwitch(true);
    },
    [playTactileSwitch],
  );

  const keybindConflicts = useMemo(
    () => detectKeybindConflicts(keybinds),
    [keybinds],
  );
  const activeKeybindPresetId = useMemo(
    () => findMatchingPresetId(keybinds),
    [keybinds],
  );
  const activeKeybindPreset = useMemo(
    () =>
      activeKeybindPresetId
        ? KEYBIND_PRESETS.find((p) => p.id === activeKeybindPresetId) ?? null
        : null,
    [activeKeybindPresetId],
  );
  const keybindConflictSummary = useMemo(
    () => formatKeybindConflictSummary(keybindConflicts),
    [keybindConflicts],
  );

  if (!open) return null;

  const bgmPercent = Math.round(bgmVolume * 100);
  const sfxPercent = Math.round(sfxVolume * 100);
  const ambiencePercent = Math.round(ambienceVolume * 100);
  const enabledComfortCount = [
    gameSettings.weatherParticlesEnabled,
    gameSettings.screenShakeEnabled,
    gameSettings.showFpsCounter,
    gameSettings.autoRealTimeSky,
  ].filter(Boolean).length;
  const activeTypewriterMeta =
    TYPEWRITER_OPTIONS.find((opt) => opt.id === gameSettings.typewriterSpeed) ??
    TYPEWRITER_OPTIONS[0];
  const activeInputPromptMeta =
    INPUT_PROMPT_OPTIONS.find((opt) => opt.id === gameSettings.inputPromptMode) ??
    INPUT_PROMPT_OPTIONS[0];

  return (
    <div
      data-px-theme="farm"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-2.5 sm:p-3.5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="game-settings-center-title"
      onMouseDown={(e) => {
        backdropDownRef.current =
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const shouldClose = backdropDownRef.current;
        backdropDownRef.current = false;
        if (
          shouldClose &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true'
        ) {
          playTactileClick();
          onClose();
        }
      }}
    >
      <div
        ref={modalRef}
        className="px-modal flex max-h-[min(92dvh,640px)] w-full max-w-3xl flex-col overflow-hidden"
      >
        {/* ==================== Slim Single-Line Warm Oak Header ==================== */}
        <div className="px-modal-head flex shrink-0 flex-nowrap items-center justify-between gap-2.5 px-3.5 py-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <PixelUiIcon
              name={activeTab === 'settings' ? 'settings' : 'keyboard'}
              size={18}
            />
            <h2
              id="game-settings-center-title"
              className="truncate whitespace-nowrap text-sm font-black tracking-wide text-[#fef3c7] sm:text-base"
            >
              系统设置
            </h2>
          </div>

          <button
            type="button"
            onClick={() => {
              playTactileClick();
              onClose();
            }}
            className="px-close shrink-0"
            aria-label="关闭游戏系统设置"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* ==================== Clean 2-Tab Bar ==================== */}
        <div
          role="tablist"
          aria-label="设置中心分页"
          className="flex shrink-0 items-center gap-2 border-b-2 border-[#b88246] bg-[#ebd6ad] px-3.5 py-1.5"
        >
          <button
            type="button"
            role="tab"
            id="settings-tab-settings"
            aria-selected={activeTab === 'settings'}
            data-active={activeTab === 'settings' ? 'true' : 'false'}
            onClick={() => {
              playTactileClick();
              setActiveTab('settings');
            }}
            className={`px-btn !min-h-[28px] flex-1 justify-center !px-3 text-xs font-black ${
              activeTab === 'settings' ? 'px-btn-accent' : ''
            }`}
          >
            <PixelUiIcon name="settings" size={14} />
            <span>音画与操控</span>
          </button>

          <button
            type="button"
            role="tab"
            id="settings-tab-guide"
            aria-selected={activeTab === 'guide'}
            data-active={activeTab === 'guide' ? 'true' : 'false'}
            onClick={() => {
              playTactileClick();
              setActiveTab('guide');
            }}
            className={`px-btn !min-h-[28px] flex-1 justify-center !px-3 text-xs font-black ${
              activeTab === 'guide' ? 'px-btn-accent' : ''
            }`}
          >
            <PixelUiIcon name="keyboard" size={14} />
            <span>键位速查</span>
          </button>
        </div>

        {/* ==================== Scrollable Body ==================== */}
        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-3.5">
          <div className="mx-auto w-full max-w-5xl space-y-2.5">
            {activeTab === 'settings' ? (
              <>
                {/* SECTION 1: 3-Track Real-Time Audio Mixer */}
                <section className="px-card space-y-2.5 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#c79557] pb-1.5">
                    <div className="flex items-center gap-2 text-xs font-black text-[#2a170b] sm:text-sm">
                      <PixelUiIcon name="volume" size={15} />
                      <span>音频混音</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 border-2 border-[#2a170b] px-2 py-0.5 text-[10px] font-black ${
                          bgmStatus.muted
                            ? 'bg-[#fee2e2] text-[#7f1d1d]'
                            : 'bg-[#dcfce7] text-[#14532d]'
                        }`}
                      >
                        <PixelUiIcon
                          name={bgmStatus.muted ? 'mute' : 'music'}
                          size={11}
                        />
                        <span className="max-w-[165px] truncate">
                          {bgmStatus.muted
                            ? 'BGM 已静音'
                            : `正在播放：${bgmStatus.title}`}
                        </span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 border-2 border-[#2a170b] px-2 py-0.5 font-mono text-[10px] font-black tabular-nums ${
                          sfxPercent === 0
                            ? 'bg-[#f3e2bf] text-[#754a26]'
                            : 'bg-[#fef3c7] text-[#451a03]'
                        }`}
                      >
                        <PixelUiIcon name="sparkle" size={10} />
                        <span>
                          {sfxPercent === 0 ? 'SFX 静音' : `SFX ${sfxPercent}%`}
                        </span>
                      </span>
                    </div>
                  </div>

                  {/* Tracks 1 & 2 side-by-side on wide viewports for compact 1280x610 density */}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3.5">
                    {/* Track 1: BGM */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="settings-bgm-slider"
                          className="inline-flex items-center gap-1.5 text-xs font-black text-[#2a170b]"
                        >
                          <PixelUiIcon
                            name={bgmStatus.muted ? 'mute' : 'music'}
                            size={14}
                          />
                          <span>BGM 背景音乐</span>
                        </label>
                        <div className="flex items-center gap-1.5">
                          <span className="min-w-[36px] text-right font-mono text-xs font-black text-[#5c3718] tabular-nums">
                            {bgmStatus.muted ? '静音' : `${bgmPercent}%`}
                          </span>
                          <button
                            type="button"
                            onClick={handleToggleBgmMute}
                            aria-pressed={bgmStatus.muted}
                            className={`px-btn !min-h-[24px] !px-2 text-[11px] ${
                              bgmStatus.muted
                                ? '!bg-[#fca5a5] !text-[#450a0a]'
                                : ''
                            }`}
                          >
                            <PixelUiIcon
                              name={bgmStatus.muted ? 'mute' : 'volume'}
                              size={12}
                            />
                            <span>{bgmStatus.muted ? '取消静音' : '静音'}</span>
                          </button>
                        </div>
                      </div>
                      <input
                        id="settings-bgm-slider"
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={bgmStatus.muted ? 0 : bgmPercent}
                        onChange={(e) =>
                          handleBgmVolumeChange(Number(e.target.value) / 100)
                        }
                        aria-label="BGM 背景音乐音量"
                        className="w-full cursor-pointer"
                      />
                    </div>

                    {/* Track 2: SFX */}
                    <div className="space-y-1 border-t border-[#e2c28b] pt-2 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="settings-sfx-slider"
                          className="inline-flex items-center gap-1.5 text-xs font-black text-[#2a170b]"
                        >
                          <PixelUiIcon name="sparkle" size={14} />
                          <span>SFX 交互音效</span>
                        </label>
                        <div className="flex items-center gap-1.5">
                          <span className="min-w-[36px] text-right font-mono text-xs font-black text-[#5c3718] tabular-nums">
                            {sfxPercent}%
                          </span>
                          <button
                            type="button"
                            onClick={handleTestSfx}
                            className={`px-btn !min-h-[24px] !px-2 text-[11px] ${
                              sfxTestPulse ? 'px-btn-accent' : ''
                            }`}
                          >
                            <PixelUiIcon name="play" size={11} />
                            <span>试听音效</span>
                          </button>
                        </div>
                      </div>
                      <input
                        id="settings-sfx-slider"
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={sfxPercent}
                        onChange={(e) =>
                          handleSfxVolumeChange(Number(e.target.value) / 100)
                        }
                        aria-label="SFX 交互音效音量"
                        className="w-full cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Track 3: Town Ambience */}
                  <div className="space-y-1.5 border-t border-[#e2c28b] pt-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="settings-ambience-slider"
                        className="inline-flex items-center gap-1.5 text-xs font-black text-[#2a170b]"
                      >
                        <PixelUiIcon name="rain" size={14} />
                        <span>城镇自然环境音</span>
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {TOWN_AMBIENCE_OPTIONS.map((opt) => {
                          const meta = AMBIENCE_CHIP_META[opt.id];
                          const active = bgmStatus.ambience === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              data-active={active ? 'true' : 'false'}
                              aria-pressed={active}
                              title={opt.desc}
                              onClick={() => handleSelectAmbience(opt.id)}
                              className="px-tab !min-h-[24px] !px-2 text-[11px]"
                            >
                              <PixelUiIcon name={meta.icon} size={12} />
                              <span>{meta.shortLabel}</span>
                            </button>
                          );
                        })}
                        <span className="min-w-[36px] text-right font-mono text-xs font-black text-[#5c3718] tabular-nums">
                          {bgmStatus.ambience === 'off'
                            ? '关闭'
                            : `${ambiencePercent}%`}
                        </span>
                      </div>
                    </div>
                    <input
                      id="settings-ambience-slider"
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={ambiencePercent}
                      onChange={(e) =>
                        handleAmbienceVolumeChange(Number(e.target.value) / 100)
                      }
                      aria-label="城镇自然环境音音量"
                      className="w-full cursor-pointer"
                    />
                  </div>
                </section>

                {/* SECTION 2: Display & Comfort */}
                <section className="px-card space-y-2.5 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#c79557] pb-1.5">
                    <div className="flex items-center gap-2 text-xs font-black text-[#2a170b] sm:text-sm">
                      <PixelUiIcon name="sparkle" size={15} />
                      <span>画面与舒适度</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-plate !py-0.5 text-[10px] tabular-nums">
                        已开启 {enabledComfortCount}/4
                      </span>
                      <span className="hidden text-[10px] font-bold text-[#754a26] sm:inline">
                        自动保存并随云存档同步
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <ComfortToggleRow
                      icon="rain"
                      title="天气氛围粒子"
                      desc="户外樱花、流萤、红叶与雪花像素氛围层"
                      checked={gameSettings.weatherParticlesEnabled}
                      onToggle={() => {
                        const nextVal = !gameSettings.weatherParticlesEnabled;
                        handlePatchSettings(
                          { weatherParticlesEnabled: nextVal },
                          nextVal,
                        );
                      }}
                    />

                    <ComfortToggleRow
                      icon="firework"
                      title="屏幕震动特效"
                      desc="重击、机关与 Boss 登场时的镜头震动反馈"
                      checked={gameSettings.screenShakeEnabled}
                      onToggle={() => {
                        const nextVal = !gameSettings.screenShakeEnabled;
                        handlePatchSettings(
                          { screenShakeEnabled: nextVal },
                          nextVal,
                        );
                      }}
                    />

                    <ComfortToggleRow
                      icon="clock"
                      title="实时 FPS 帧率角标"
                      desc="在画面角落叠加轻量级像素帧率监视角标"
                      checked={gameSettings.showFpsCounter}
                      onToggle={() => {
                        const nextVal = !gameSettings.showFpsCounter;
                        handlePatchSettings(
                          { showFpsCounter: nextVal },
                          nextVal,
                        );
                      }}
                    />

                    <ComfortToggleRow
                      icon="sunset"
                      title="现实时间动态昼夜"
                      desc="按本地时钟自动同步晴昼、黄昏与星空夜色"
                      checked={gameSettings.autoRealTimeSky}
                      onToggle={() => {
                        const nextVal = !gameSettings.autoRealTimeSky;
                        handlePatchSettings(
                          { autoRealTimeSky: nextVal },
                          nextVal,
                        );
                      }}
                    />
                  </div>

                  {/* 3-Way Typewriter Speed Segmented Selector */}
                  <div className="flex flex-col gap-2 border-t border-[#e2c28b] pt-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-2">
                      <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[#fef3c7]">
                        <PixelUiIcon name="notes" size={14} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-[#2a170b]">
                            对话打字机语速
                          </span>
                          <span className="border border-[#b88246] bg-[#fef3c7] px-1.5 py-0 text-[10px] font-black text-[#5c3718]">
                            {activeTypewriterMeta.hint}
                          </span>
                        </div>
                        <div className="text-[10.5px] font-bold text-[#754a26]">
                          控制 NPC 对话与剧情台词的逐字显现速度
                        </div>
                      </div>
                    </div>

                    <div
                      role="radiogroup"
                      aria-label="对话打字机语速"
                      className="grid shrink-0 grid-cols-3 gap-1.5"
                    >
                      {TYPEWRITER_OPTIONS.map((opt) => {
                        const active = gameSettings.typewriterSpeed === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            data-active={active ? 'true' : 'false'}
                            title={opt.hint}
                            onClick={() =>
                              handlePatchSettings({ typewriterSpeed: opt.id })
                            }
                            className="px-tab !min-h-[28px] justify-center !px-3 text-xs"
                          >
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>

                {/* SECTION 3: Window, Controls & Cloud */}
                <section className="px-card space-y-2.5 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#c79557] pb-1.5">
                    <div className="flex items-center gap-2 text-xs font-black text-[#2a170b] sm:text-sm">
                      <PixelUiIcon name="compass" size={15} />
                      <span>窗口、操作与存档</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        data-gamepad-status={
                          gamepadInfo.connected ? 'connected' : 'idle'
                        }
                        className={`inline-flex items-center gap-1.5 border-2 border-[#2a170b] px-2 py-0.5 text-[10px] font-black ${
                          gamepadInfo.connected
                            ? 'bg-[#dcfce7] text-[#14532d]'
                            : 'bg-[#f3e2bf] text-[#6b4423]'
                        }`}
                      >
                        <span
                          className={`h-2 w-2 shrink-0 border border-[#2a170b] ${
                            gamepadInfo.connected
                              ? 'bg-[#22c55e]'
                              : 'bg-[#a8a29e]'
                          }`}
                        />
                        <PixelUiIcon name="gamepad" size={12} />
                        <span className="max-w-[180px] truncate">
                          {gamepadInfo.connected
                            ? `${formatGamepadName(gamepadInfo.name)} · ${LAYOUT_DISPLAY_LABELS[gamepadInfo.layout]}`
                            : '未检测到手柄'}
                        </span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 border-2 border-[#2a170b] px-2 py-0.5 text-[10px] font-black ${
                          fullscreen
                            ? 'bg-[#fef08a] text-[#422006]'
                            : 'bg-[#f3e2bf] text-[#5c3718]'
                        }`}
                      >
                        <PixelUiIcon name="fullscreen" size={11} />
                        <span>
                          {fullscreen ? '当前：全屏模式' : '当前：窗口模式'}
                        </span>
                      </span>
                    </div>
                  </div>

                  {/* 4-Way Input Prompt Style Selector */}
                  <div className="flex flex-col gap-2 border-b border-[#e2c28b] pb-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-2">
                      <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[#fef3c7]">
                        <PixelUiIcon name="gamepad" size={14} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-[#2a170b]">
                            按键提示风格
                          </span>
                          <span className="border border-[#b88246] bg-[#fef3c7] px-1.5 py-0 text-[10px] font-black text-[#5c3718]">
                            {activeInputPromptMeta.label}
                          </span>
                        </div>
                        <div className="text-[10.5px] font-bold text-[#754a26]">
                          自动识别 Xbox / DualSense，或手动锁定键鼠与手柄图标样式
                        </div>
                      </div>
                    </div>

                    <div
                      role="radiogroup"
                      aria-label="按键提示风格"
                      className="grid shrink-0 grid-cols-4 gap-1"
                    >
                      {INPUT_PROMPT_OPTIONS.map((opt) => {
                        const active = gameSettings.inputPromptMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            data-active={active ? 'true' : 'false'}
                            title={opt.hint}
                            onClick={() =>
                              handlePatchSettings({ inputPromptMode: opt.id })
                            }
                            className="px-tab !min-h-[28px] justify-center !px-2 text-[11px]"
                          >
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Keybind One-Click Presets & Conflict Status */}
                  <div className="space-y-1.5 border-b border-[#e2c28b] pb-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-2">
                        <div className="flex h-6 w-6 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[#fef3c7]">
                          <PixelUiIcon name="keyboard" size={14} />
                        </div>
                        <span className="text-xs font-black text-[#2a170b]">
                          键位一键预设
                        </span>
                        <span className="border border-[#b88246] bg-[#fef3c7] px-1.5 py-0 text-[10px] font-black text-[#5c3718]">
                          {activeKeybindPreset
                            ? activeKeybindPreset.name
                            : '自定义布局'}
                        </span>
                      </div>

                      {keybindConflicts.length > 0 ? (
                        <span
                          role="status"
                          aria-live="polite"
                          data-keybind-conflict-state="conflict"
                          title={`检测到按键冲突: ${keybindConflictSummary}`}
                          className="inline-flex max-w-full items-center gap-1 border-2 border-[#92400e] bg-[#fef3c7] px-2 py-0.5 text-[10px] font-black text-[#92400e] tabular-nums"
                        >
                          <AlertTriangle
                            className="h-3 w-3 shrink-0 text-[#b45309]"
                            aria-hidden="true"
                          />
                          <span className="truncate">
                            检测到按键冲突: {keybindConflictSummary}
                          </span>
                        </span>
                      ) : (
                        <span
                          role="status"
                          aria-live="polite"
                          data-keybind-conflict-state="clean"
                          className="inline-flex shrink-0 items-center gap-1 border border-[#15803d] bg-[#dcfce7] px-2 py-0.5 text-[10px] font-black text-[#14532d]"
                        >
                          <PixelUiIcon name="check" size={11} />
                          <span>键位无冲突</span>
                        </span>
                      )}
                    </div>

                    <div
                      role="group"
                      aria-label="键位一键预设"
                      className="grid grid-cols-1 gap-1.5 sm:grid-cols-3"
                    >
                      {KEYBIND_PRESETS.map((preset) => {
                        const active = activeKeybindPresetId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            aria-pressed={active}
                            data-active={active ? 'true' : 'false'}
                            data-keybind-preset={preset.id}
                            title={preset.summary}
                            onClick={() => handleApplyKeybindPreset(preset.id)}
                            className="px-tab !min-h-[28px] justify-center !px-2 text-[11px]"
                          >
                            {active && <PixelUiIcon name="check" size={11} />}
                            <span className="truncate">{preset.name}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="truncate text-[10.5px] font-bold text-[#754a26]">
                      {activeKeybindPreset
                        ? activeKeybindPreset.summary
                        : '当前使用自定义键位配置 · 点击上方预设可一键应用无冲突方案'}
                    </div>
                  </div>

                  {/* Compact High-Contrast Gamepad Glyph Legend */}
                  <GamepadGlyphLegendStrip />

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <button
                      type="button"
                      onClick={() => void handleToggleFullscreen()}
                      className="px-btn justify-center !py-1.5 text-xs font-black"
                    >
                      <PixelUiIcon name="fullscreen" size={14} />
                      <span>
                        {fullscreen ? '退出无边框全屏' : '无边框全屏切换'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={!onOpenKeybinds}
                      onClick={() => {
                        if (!onOpenKeybinds) return;
                        playTactileClick();
                        onClose();
                        onOpenKeybinds();
                      }}
                      className="px-btn justify-center !py-1.5 text-xs font-black disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <PixelUiIcon name="keyboard" size={14} />
                      <span>自定义键位</span>
                    </button>

                    <button
                      type="button"
                      disabled={!onOpenSaveBackup}
                      onClick={() => {
                        if (!onOpenSaveBackup) return;
                        playTactileClick();
                        onClose();
                        onOpenSaveBackup();
                      }}
                      className="px-btn justify-center !py-1.5 text-xs font-black disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <PixelUiIcon name="backup" size={14} />
                      <span>云存档与同步舱</span>
                    </button>
                  </div>
                </section>

                {/* SECTION 4: Compact Universal Window & Shortcut Strip */}
                <section
                  aria-label="窗口与快捷键速览"
                  className="border-2 border-[#8f6334] bg-[#f7e7c4] px-3 py-2"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-black text-[#2a170b]">
                      <PixelUiIcon name="keyboard" size={13} />
                      <span>窗口与快捷键速览</span>
                    </div>
                    <span className="text-[10px] font-bold text-[#754a26]">
                      全局通用快捷操作
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-4">
                    {UNIVERSAL_SHORTCUTS.map((item) => (
                      <div
                        key={item.keys}
                        className="flex items-center gap-1.5 border border-[#c79557] bg-[#fffaf0] px-2 py-1"
                      >
                        <PixelUiIcon name={item.icon} size={12} />
                        <div className="min-w-0">
                          <kbd className="inline-block border border-[#2a170b] bg-[#fae094] px-1 py-0 font-mono text-[10px] leading-tight font-black text-[#2a170b]">
                            {item.keys}
                          </kbd>
                          <div className="mt-0.5 truncate text-[10px] font-bold text-[#5c3718]">
                            {item.label}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </>
            ) : (
              <>
                {/* TAB 2: Single-Focus Unified Keyboard + Xbox + PlayStation Table */}
                <section className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#d4b078] pb-1.5">
                    <div className="flex items-center gap-2 text-xs font-black text-[#2a170b] sm:text-sm">
                      <PixelUiIcon name="gamepad" size={16} />
                      <span>键鼠 / 手柄操控速查</span>
                    </div>
                    <span className="px-plate !py-0.5 text-[10px]">
                      插上手柄即可无缝切换
                    </span>
                  </div>

                  <GamepadGlyphLegendStrip />

                  <div className="overflow-x-auto border-2 border-[#8f6334] bg-[#fffaf0]">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b-2 border-[#b88246] bg-[#ebd6ad] text-[#2a170b]">
                          <th className="px-3 py-1.5 font-black">操作功能</th>
                          <th className="px-3 py-1.5 font-black">键鼠操作</th>
                          <th className="px-3 py-1.5 font-black">Xbox</th>
                          <th className="px-3 py-1.5 font-black">PlayStation</th>
                        </tr>
                      </thead>
                      <tbody>
                        {UNIFIED_CONTROLS_TABLE.map((row, idx) => (
                          <tr
                            key={row.action}
                            className={`border-b border-[#e8d2a6] last:border-b-0 ${
                              idx % 2 === 1 ? 'bg-[#fbf1d9]' : 'bg-[#fffaf0]'
                            }`}
                          >
                            <td className="px-3 py-1.5 font-black text-[#2a170b]">
                              {row.action}
                            </td>
                            <td className="px-3 py-1.5 font-mono text-[11px] font-bold text-[#4a260f]">
                              {row.keyboard}
                            </td>
                            <td className="px-3 py-1.5 font-mono text-[11px] font-bold text-[#14532d]">
                              {row.xbox}
                            </td>
                            <td className="px-3 py-1.5 font-mono text-[11px] font-bold text-[#1d4ed8]">
                              {row.playstation}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {!EDITION.isPureGame && (
                    <div className="flex items-center gap-1.5 border border-[#c79557] bg-[#f7e7c4] px-2.5 py-1.5 text-[11px] font-bold text-[#5c3718]">
                      <PixelUiIcon name="books" size={13} />
                      <span>
                        学习版提示：按 Ctrl + K 可随时打开番茄自习室、CS 问答与学习笔记库。
                      </span>
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        </div>

        {/* ==================== Footer ==================== */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t-[3px] border-[var(--px-ink)] bg-[var(--px-frame-lo)] px-3.5 py-2">
          <span className="truncate text-[11px] font-bold text-[#f6deb4]">
            所有音画设置实时保存 · Alt + Enter 弹窗全屏 · Esc 优先退出全屏再关闭
          </span>
          <button
            type="button"
            onClick={() => {
              playTactileClick();
              onClose();
            }}
            className="px-btn shrink-0 !min-h-[30px] !px-3.5 text-xs font-black"
          >
            <PixelUiIcon name="check" size={14} />
            <span>完成并返回</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default GameSettingsModal;
