import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { EDITION } from '../lib/editionConfig';
import {
  GAME_SETTINGS_CHANGED_EVENT,
  GAME_SETTINGS_STORAGE_KEY,
  invalidateGameSettingsCache,
  loadGameSettings,
  resolveEffectiveInputPromptStyle,
  updateGameSettings,
  type EffectiveInputPromptStyle,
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
  KEYBINDS_CHANGED_EVENT,
  KEYBIND_PRESETS,
  applyKeybindPreset,
  cloneKeybinds,
  detectKeybindConflicts,
  formatInputCode,
  loadKeybinds,
  type DungeonActionId,
  type KeybindConflict,
  type KeybindMap,
  type KeybindPresetId,
} from '../lib/keybinds';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
import { soundEngine } from '../lib/sound';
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

const SETTINGS_TABS: ReadonlyArray<SettingsModalTab> = ['settings', 'guide'];

function handleHorizontalOptionKeyDown<T>(
  e: ReactKeyboardEvent<HTMLDivElement>,
  items: readonly T[],
  currentIndex: number,
  onSelect: (item: T, nextIndex: number) => void,
) {
  if (e.defaultPrevented || e.nativeEvent.isComposing || e.keyCode === 229) return;
  if (e.altKey || e.ctrlKey || e.metaKey || items.length === 0) return;
  const buttons = Array.from(
    e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not([disabled])'),
  );
  const focusedIdx = buttons.findIndex(
    (btn) => btn === e.target || btn.contains(e.target as Node),
  );
  const baseIdx = focusedIdx >= 0 ? focusedIdx : currentIndex;
  if (baseIdx < 0) return;

  let nextIdx: number | null = null;
  if (e.key === 'ArrowRight') {
    nextIdx = (baseIdx + 1) % items.length;
  } else if (e.key === 'ArrowLeft') {
    nextIdx = (baseIdx - 1 + items.length) % items.length;
  } else if (e.key === 'Home') {
    nextIdx = 0;
  } else if (e.key === 'End') {
    nextIdx = items.length - 1;
  }
  if (nextIdx === null) return;

  e.preventDefault();
  e.stopPropagation();
  const nextItem = items[nextIdx];
  if (nextItem === undefined) return;
  onSelect(nextItem, nextIdx);
  buttons[nextIdx]?.focus({ preventScroll: true });
}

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
  { id: 'switch', label: 'Switch', hint: '固定显示 Nintendo Switch (B/A/Y/X) 图标' },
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

const PROMPT_STYLE_META: Record<
  EffectiveInputPromptStyle,
  {
    title: string;
    subtitle: string;
    badge: string;
    glyphs: ReadonlyArray<{
      glyph: string;
      label: string;
      toneClass: string;
    }>;
  }
> = {
  keyboard: {
    title: '键鼠按键图例',
    subtitle: 'Keyboard & Mouse',
    badge: '当前生效：键鼠',
    glyphs: [
      { glyph: 'Space', label: '确认/跳跃', toneClass: 'bg-[#1e6b52] text-[#faf6ee] border-[#175440]' },
      { glyph: 'Esc', label: '返回/暂停', toneClass: 'bg-[#b83b3b] text-[#faf6ee] border-[#992f2f]' },
      { glyph: 'E·F', label: '互动', toneClass: 'bg-[#2f5d7c] text-[#faf6ee] border-[#234760]' },
      { glyph: '1-6·滚轮', label: '切武', toneClass: 'bg-[#f1eadc] text-[#1f1b16] border-[#cfc4b0]' },
      { glyph: 'WASD', label: '导航', toneClass: 'bg-[#f1eadc] text-[#1f1b16] border-[#cfc4b0]' },
      { glyph: 'Ctrl+K', label: '快捷指令', toneClass: 'bg-[#fdf7ea] text-[#7a4d10] border-[#d8be90]' },
    ],
  },
  xbox: {
    title: 'Xbox 手柄图例',
    subtitle: 'Xbox Layout',
    badge: '当前生效：Xbox',
    glyphs: [
      { glyph: 'A', label: '确认', toneClass: 'bg-[#1e6b52] text-[#faf6ee] border-[#175440]' },
      { glyph: 'B', label: '返回', toneClass: 'bg-[#b83b3b] text-[#faf6ee] border-[#992f2f]' },
      { glyph: 'X·Y', label: '互动', toneClass: 'bg-[#2f5d7c] text-[#faf6ee] border-[#234760]' },
      { glyph: 'LB·RB', label: '切页', toneClass: 'bg-[#f1eadc] text-[#1f1b16] border-[#cfc4b0]' },
      { glyph: '十字键', label: '导航', toneClass: 'bg-[#f1eadc] text-[#1f1b16] border-[#cfc4b0]' },
      { glyph: 'Start', label: '菜单', toneClass: 'bg-[#fdf7ea] text-[#7a4d10] border-[#d8be90]' },
    ],
  },
  playstation: {
    title: 'PlayStation 手柄图例',
    subtitle: 'DualSense Layout',
    badge: '当前生效：PlayStation',
    glyphs: [
      { glyph: '×', label: '确认', toneClass: 'bg-[#2f5d7c] text-[#faf6ee] border-[#234760]' },
      { glyph: '○', label: '返回', toneClass: 'bg-[#b83b3b] text-[#faf6ee] border-[#992f2f]' },
      { glyph: '□·△', label: '互动', toneClass: 'bg-[#1e6b52] text-[#faf6ee] border-[#175440]' },
      { glyph: 'L1·R1', label: '切页', toneClass: 'bg-[#f1eadc] text-[#1f1b16] border-[#cfc4b0]' },
      { glyph: '方向键', label: '导航', toneClass: 'bg-[#f1eadc] text-[#1f1b16] border-[#cfc4b0]' },
      { glyph: 'Options', label: '菜单', toneClass: 'bg-[#fdf7ea] text-[#7a4d10] border-[#d8be90]' },
    ],
  },
  switch: {
    title: 'Switch 手柄图例',
    subtitle: 'Switch Layout',
    badge: '当前生效：Switch',
    glyphs: [
      { glyph: 'B', label: '确认', toneClass: 'bg-[#1e6b52] text-[#faf6ee] border-[#175440]' },
      { glyph: 'A', label: '返回', toneClass: 'bg-[#b83b3b] text-[#faf6ee] border-[#992f2f]' },
      { glyph: 'Y·X', label: '互动', toneClass: 'bg-[#2f5d7c] text-[#faf6ee] border-[#234760]' },
      { glyph: 'L·R', label: '切页', toneClass: 'bg-[#f1eadc] text-[#1f1b16] border-[#cfc4b0]' },
      { glyph: '十字键', label: '导航', toneClass: 'bg-[#f1eadc] text-[#1f1b16] border-[#cfc4b0]' },
      { glyph: '+', label: '菜单', toneClass: 'bg-[#fdf7ea] text-[#7a4d10] border-[#d8be90]' },
    ],
  },
};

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

function GamepadGlyphLegendStrip({
  effectiveStyle,
  inputPromptMode,
}: {
  effectiveStyle: EffectiveInputPromptStyle;
  inputPromptMode: InputPromptMode;
}) {
  const styleMeta = PROMPT_STYLE_META[effectiveStyle];
  return (
    <div
      aria-label="按键提示图例"
      data-prompt-style={effectiveStyle}
      className="min-w-0 max-w-full border border-[#dfd6c5] bg-[#f1eadc] px-3.5 py-2.5"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1f1b16]">
          <PixelUiIcon
            name={effectiveStyle === 'keyboard' ? 'keyboard' : 'gamepad'}
            size={13}
          />
          <span>{styleMeta.title}</span>
          <span className="font-mono text-[11px] font-medium text-[#786c5c]">
            {styleMeta.subtitle}
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px]">
          <span className="border border-[#b7d8c9] bg-[#e6f2ec] px-1.5 py-0.5 font-semibold text-[#175440]">
            {styleMeta.badge}
            {inputPromptMode === 'auto' ? '（自动）' : ''}
          </span>
          <span className="hidden text-[#6b6052] sm:inline">
            支持键鼠 / Xbox / DualSense / Switch
          </span>
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {styleMeta.glyphs.map((item) => (
          <div
            key={`${effectiveStyle}-${item.glyph}`}
            className="inline-flex items-center gap-1.5 border border-[#dfd6c5] bg-[#fffdf8] px-2 py-1"
          >
            <kbd
              className={`inline-flex items-center border px-1.5 py-0.5 font-mono text-[11px] leading-none font-semibold ${item.toneClass}`}
            >
              {item.glyph}
            </kbd>
            <span className="text-xs font-medium text-[#1f1b16]">
              {item.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function formatSettingsInputCode(code: string | null): string {
  if (!code) return '';
  if (code === ' ') return 'Space';
  return formatInputCode(code);
}

function formatSettingsKeybindSlots(binds: KeybindMap, actionId: DungeonActionId): string {
  const slots = binds[actionId];
  const labels = slots
    .map((code) => formatSettingsInputCode(code))
    .filter((label) => label.length > 0);
  return labels.length > 0 ? labels.join(' / ') : '未绑定';
}

function formatSettingsMoveKeybinds(binds: KeybindMap): string {
  const isDefaultWasdArrows =
    binds.moveLeft[0] === 'a' &&
    binds.moveLeft[1] === 'arrowleft' &&
    binds.moveRight[0] === 'd' &&
    binds.moveRight[1] === 'arrowright' &&
    binds.up[0] === 'w' &&
    binds.up[1] === 'arrowup' &&
    binds.down[0] === 's' &&
    binds.down[1] === 'arrowdown';
  if (isDefaultWasdArrows) return 'W A S D / 方向键';
  const dirs = [
    formatSettingsInputCode(binds.up[0] ?? binds.up[1]),
    formatSettingsInputCode(binds.moveLeft[0] ?? binds.moveLeft[1]),
    formatSettingsInputCode(binds.down[0] ?? binds.down[1]),
    formatSettingsInputCode(binds.moveRight[0] ?? binds.moveRight[1]),
  ].filter(Boolean);
  return dirs.length > 0 ? dirs.join(' / ') : 'W A S D / 方向键';
}

function buildUnifiedControlsTable(binds: KeybindMap): ReadonlyArray<{
  action: string;
  keyboard: string;
  xbox: string;
  playstation: string;
  switch: string;
}> {
  return [
    {
      action: '移动 / 菜单导航',
      keyboard: formatSettingsMoveKeybinds(binds),
      xbox: '左摇杆 / 十字键',
      playstation: '左摇杆 / 十字键',
      switch: '左摇杆 / 十字键',
    },
    {
      action: '跳跃 / 确认 / 推进对话',
      keyboard: formatSettingsKeybindSlots(binds, 'jump'),
      xbox: 'A',
      playstation: '× (Cross)',
      switch: 'B',
    },
    {
      action: '暗影冲刺（地牢） / 取消 / 关闭弹窗',
      keyboard: `${formatSettingsKeybindSlots(binds, 'dash')} / Esc`,
      xbox: 'B',
      playstation: '○ (Circle)',
      switch: 'A',
    },
    {
      action: '武器攻击（地牢） / 主线手账（大世界）',
      keyboard: formatSettingsKeybindSlots(binds, 'attack'),
      xbox: 'X',
      playstation: '□ (Square)',
      switch: 'Y',
    },
    {
      action: '法术技能 / 灵魂冲击波（地牢）',
      keyboard: formatSettingsKeybindSlots(binds, 'spell'),
      xbox: 'Y',
      playstation: '△ (Triangle)',
      switch: 'X',
    },
    {
      action: '聚焦回血 / 凝聚灵魂（地牢）',
      keyboard: formatSettingsKeybindSlots(binds, 'heal'),
      xbox: 'LT',
      playstation: 'L2',
      switch: 'ZL',
    },
    {
      action: '场景交互（大世界） / 长椅休息（地牢）',
      keyboard: formatSettingsKeybindSlots(binds, 'interact'),
      xbox: 'RT',
      playstation: 'R2',
      switch: 'ZR',
    },
    {
      action: '切换武器 / 切页 / 剧情回看',
      keyboard: '1-6 / 滚轮 / L',
      xbox: 'LB / RB',
      playstation: 'L1 / R1',
      switch: 'L / R',
    },
    {
      action: '弹窗全屏 / 桌面全屏',
      keyboard: 'Alt + Enter / F11',
      xbox: '—',
      playstation: '—',
      switch: '—',
    },
    {
      action: '世界地图 / 地牢地图 / 快捷指令',
      keyboard: 'M / Ctrl + K',
      xbox: 'Select (View)',
      playstation: 'Share / Create',
      switch: '- (Minus)',
    },
    {
      action: '暂停菜单 / 设置中心',
      keyboard: 'Esc / F1 / F2',
      xbox: 'Start (Menu)',
      playstation: 'Options',
      switch: '+ (Plus)',
    },
  ];
}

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
      className={`flex items-center justify-between gap-3 border p-3 transition-colors ${
        checked
          ? 'border-[#b7d8c9] bg-[#fffdf8]'
          : 'border-[#dfd6c5] bg-[#f8f3e8]/70'
      }`}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <div
          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border ${
            checked
              ? 'border-[#b7d8c9] bg-[#e6f2ec]'
              : 'border-[#dfd6c5] bg-[#f1eadc]'
          }`}
        >
          <PixelUiIcon name={icon} size={14} />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                checked ? 'bg-[#1e6b52]' : 'bg-[#b5a78f]'
              }`}
            />
            <span className="truncate text-[13px] font-semibold text-[#1f1b16]">
              {title}
            </span>
          </div>
          <div className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[#6b6052]">
            {desc}
          </div>
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        onClick={onToggle}
        className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
          checked
            ? 'border-[#175440] bg-[#1e6b52] text-[#faf6ee] hover:bg-[#175440]'
            : 'border-[#cfc4b0] bg-[#f1eadc] text-[#5c5346] hover:border-[#b5a78f] hover:text-[#1f1b16]'
        }`}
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
  const mountedRef = useRef(true);
  const fullscreenBusyRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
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
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const playTactileClickRef = useRef(playTactileClick);
  playTactileClickRef.current = playTactileClick;

  const playTactileSwitch = useCallback((enabled: boolean) => {
    if (soundEngine.getEffectiveSfxVolume() > 0.001) {
      soundEngine.playLampSwitch(enabled);
    }
  }, []);

  // Sync live audio, settings, gamepad, and fullscreen state while open
  useEffect(() => {
    if (!open) {
      initialOpenOnMountRef.current = false;
      backdropDownRef.current = false;
      if (sfxTestTimerRef.current !== null) {
        window.clearTimeout(sfxTestTimerRef.current);
        sfxTestTimerRef.current = null;
      }
      setSfxTestPulse(false);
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

    const onKeybindsChange = (ev: Event) => {
      const detail = (ev as CustomEvent<KeybindMap> | undefined)?.detail;
      setKeybinds(detail ? cloneKeybinds(detail) : loadKeybinds());
    };

    const onStorageChange = (ev: StorageEvent) => {
      if (!ev.key || ev.key === 'dongdong_dungeon_keybinds_v1') {
        setKeybinds(loadKeybinds());
      }
      if (!ev.key || ev.key === GAME_SETTINGS_STORAGE_KEY) {
        invalidateGameSettingsCache();
        setGameSettings(loadGameSettings());
      }
    };

    const onSaveSlotChanged = () => {
      invalidateGameSettingsCache();
      setGameSettings(loadGameSettings());
      setKeybinds(loadKeybinds());
      const latestBgm = worldBgmEngine.getStatus();
      setBgmStatus(latestBgm);
      setBgmVolume(worldBgmEngine.getVolume());
      setAmbienceVolume(latestBgm.ambienceVolume);
      setSfxVolume(soundEngine.getEffectiveSfxVolume());
    };

    window.addEventListener('dongdong:sfx-volume-changed', onSfxChange);
    window.addEventListener(GAME_SETTINGS_CHANGED_EVENT, onSettingsChange);
    window.addEventListener(KEYBINDS_CHANGED_EVENT, onKeybindsChange);
    window.addEventListener('storage', onStorageChange);
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);

    return () => {
      unsubBgm();
      unsubGamepad();
      unsubFullscreen();
      window.removeEventListener('dongdong:sfx-volume-changed', onSfxChange);
      window.removeEventListener(GAME_SETTINGS_CHANGED_EVENT, onSettingsChange);
      window.removeEventListener(KEYBINDS_CHANGED_EVENT, onKeybindsChange);
      window.removeEventListener('storage', onStorageChange);
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    };
  }, [open]);

  // ESC key respects topmost-dialog z-order and fullscreen-first exit before closing cleanly
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.repeat || e.key !== 'Escape') return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (typeof document !== 'undefined' && document.fullscreenElement) return;
      const modalEl = modalRef.current;
      if (!isElementTopmostDialog(modalEl)) return;
      if (modalEl?.getAttribute('data-px-fullscreen') === 'true') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        const fsBtn = modalEl.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
        if (fsBtn) {
          fsBtn.click();
        } else {
          modalEl.removeAttribute('data-px-fullscreen');
          playTactileClickRef.current();
          window.requestAnimationFrame(() => {
            window.dispatchEvent(new Event('resize'));
          });
        }
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      playTactileClickRef.current();
      onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown, false);
    return () => window.removeEventListener('keydown', onKeyDown, false);
  }, [open]);

  const handleBgmVolumeChange = useCallback(
    (nextVol: number) => {
      const clamped = Math.max(0, Math.min(1, nextVol));
      if (clamped <= 0.001) {
        // Mute without wiping previous non-zero volume so unmuting restores it
        worldBgmEngine.setMuted(true);
        return;
      }
      worldBgmEngine.setVolume(clamped);
      setBgmVolume(clamped);
      if (bgmStatus.muted) {
        worldBgmEngine.setMuted(false);
      }
      if (worldBgmEngine.isPaused()) {
        worldBgmEngine.resume();
      }
      worldBgmEngine.unlock();
    },
    [bgmStatus.muted],
  );

  const handleToggleBgmMute = useCallback(() => {
    const nextMuted = !bgmStatus.muted;
    if (!nextMuted && worldBgmEngine.getVolume() <= 0.001) {
      worldBgmEngine.setVolume(0.52);
      setBgmVolume(0.52);
    }
    worldBgmEngine.setMuted(nextMuted);
    if (!nextMuted) {
      if (worldBgmEngine.isPaused()) {
        worldBgmEngine.resume();
      }
      worldBgmEngine.unlock();
    }
    playTactileSwitch(!nextMuted);
  }, [bgmStatus.muted, playTactileSwitch]);

  const handleSfxVolumeChange = useCallback((nextVol: number) => {
    const clamped = Math.max(0, Math.min(1, nextVol));
    if (clamped <= 0.001) {
      soundEngine.setSfxMuted(true);
    } else {
      soundEngine.setSfxMuted(false);
      soundEngine.setSfxVolume(clamped);
    }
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
      worldBgmEngine.setAmbienceVolume(clamped);
      setAmbienceVolume(clamped);
      if (clamped > 0.001 && bgmStatus.muted && bgmStatus.ambience !== 'off') {
        worldBgmEngine.setMuted(false);
      }
      if (clamped > 0.001 && bgmStatus.ambience !== 'off') {
        if (worldBgmEngine.isPaused()) {
          worldBgmEngine.resume();
        }
        worldBgmEngine.unlock();
      }
    },
    [bgmStatus.muted, bgmStatus.ambience],
  );

  const handleSelectAmbience = useCallback(
    (id: TownAmbienceId) => {
      if (id !== 'off') {
        if (bgmStatus.muted) {
          worldBgmEngine.setMuted(false);
        }
        if (ambienceVolume <= 0.01) {
          worldBgmEngine.setAmbienceVolume(0.45);
          setAmbienceVolume(0.45);
        }
        if (worldBgmEngine.isPaused()) {
          worldBgmEngine.resume();
        }
      }
      worldBgmEngine.setAmbience(id);
      if (id !== 'off') {
        worldBgmEngine.unlock();
      }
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
    if (fullscreenBusyRef.current) return;
    fullscreenBusyRef.current = true;
    playTactileClick();
    try {
      const next = await toggleAppFullscreen();
      if (mountedRef.current) {
        setFullscreen(next);
      }
    } finally {
      fullscreenBusyRef.current = false;
    }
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
  const unifiedControlsTable = useMemo(
    () => buildUnifiedControlsTable(keybinds),
    [keybinds],
  );

  if (!open) return null;

  const bgmPercent = Math.round(bgmVolume * 100);
  const bgmStatusLabel = bgmStatus.muted
    ? 'BGM 已静音'
    : bgmStatus.paused
      ? 'BGM 已暂停'
      : bgmStatus.externalMuted
        ? '外音接管中'
        : `正在播放：${bgmStatus.title}`;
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
  const effectiveInputPromptStyle = resolveEffectiveInputPromptStyle(
    gameSettings,
    gamepadInfo.connected,
    gamepadInfo.layout,
  );
  const activeControlsColumn: EffectiveInputPromptStyle = effectiveInputPromptStyle;

  return (
    <div
      data-px-theme="cabin"
      className="fixed inset-0 z-[85] flex items-center justify-center overflow-hidden bg-[#18120c]/75 safe-modal-pad [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="game-settings-center-title"
      onMouseDown={(e) => {
        backdropDownRef.current =
          e.button === 0 &&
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
        className="px-modal flex h-[min(100%,680px)] max-h-full w-full min-w-0 max-w-[min(100%,48rem)] flex-col overflow-hidden !bg-[#f8f3e8] !text-[#1f1b16] [@media(max-height:480px)]:h-full"
      >
        {/* ==================== Warm Oak Outer Header ==================== */}
        <div className="px-modal-head flex shrink-0 flex-nowrap items-center justify-between gap-2.5 px-4 py-2 sm:px-5 [@media(max-height:480px)]:!py-1 [@media(max-height:480px)]:!px-3">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <PixelUiIcon
              name={activeTab === 'settings' ? 'settings' : 'keyboard'}
              size={18}
            />
            <h2
              id="game-settings-center-title"
              className="truncate whitespace-nowrap text-sm font-black tracking-wide text-[var(--px-head-fg)] sm:text-base"
            >
              系统设置
            </h2>
            <span className="hidden shrink-0 text-[11px] font-bold text-[#f6e6c4]/85 sm:inline">
              · 音画混音与操控面板
            </span>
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

        {/* ==================== Editorial Cream Paper Interior ==================== */}
        <div className="editorial-surface flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[#f8f3e8] text-[#1f1b16]">
          {/* Clean Underline Tab Rail */}
          <div
            role="tablist"
            aria-label="设置中心分页"
            onKeyDown={(e) =>
              handleHorizontalOptionKeyDown(
                e,
                SETTINGS_TABS,
                SETTINGS_TABS.indexOf(activeTab),
                (nextTab) => {
                  playTactileClick();
                  setActiveTab(nextTab);
                },
              )
            }
            className="flex shrink-0 items-center gap-2 border-b border-[#dfd6c5] bg-[#f1eadc] px-4 py-2 sm:px-5 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:!px-3"
          >
            <button
              type="button"
              role="tab"
              id="settings-tab-settings"
              aria-selected={activeTab === 'settings'}
              aria-controls={activeTab === 'settings' ? 'settings-panel-settings' : undefined}
              tabIndex={activeTab === 'settings' ? 0 : -1}
              data-active={activeTab === 'settings' ? 'true' : 'false'}
              onClick={() => {
                playTactileClick();
                setActiveTab('settings');
              }}
              className="px-tab !px-3 !py-1.5 text-xs"
            >
              <PixelUiIcon name="settings" size={14} />
              <span>音画与操控</span>
            </button>

            <button
              type="button"
              role="tab"
              id="settings-tab-guide"
              aria-selected={activeTab === 'guide'}
              aria-controls={activeTab === 'guide' ? 'settings-panel-guide' : undefined}
              tabIndex={activeTab === 'guide' ? 0 : -1}
              data-active={activeTab === 'guide' ? 'true' : 'false'}
              onClick={() => {
                playTactileClick();
                setActiveTab('guide');
              }}
              className="px-tab !px-3 !py-1.5 text-xs"
            >
              <PixelUiIcon name="keyboard" size={14} />
              <span>键位速查</span>
            </button>
          </div>

          {/* Scrollable Studio Control Sheet */}
          <div className="relative z-0 min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain p-4 sm:p-5 [@media(max-height:480px)]:!p-2">
            <div
              id={`settings-panel-${activeTab}`}
              role="tabpanel"
              aria-labelledby={`settings-tab-${activeTab}`}
              className="mx-auto w-full min-w-0 max-w-5xl space-y-4 [@media(max-height:480px)]:space-y-2.5"
            >
              {activeTab === 'settings' ? (
                <>
                  {/* SECTION 1: 3-Track Real-Time Audio Mixer */}
                  <section className="space-y-4 border border-[#dfd6c5] bg-[#fffdf8] p-4 [@media(max-height:480px)]:space-y-2 [@media(max-height:480px)]:p-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ebe3d5] pb-2.5 [@media(max-height:480px)]:pb-1.5">
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#1f1b16]">
                        <PixelUiIcon name="volume" size={15} />
                        <span>音频混音</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
                        <span
                          className={`inline-flex items-center gap-1 border px-2 py-0.5 font-medium ${
                            bgmStatus.muted
                              ? 'border-[#e5b8b3] bg-[#fdf1ef] text-[#9b2c2c]'
                              : bgmStatus.paused || bgmStatus.externalMuted
                                ? 'border-[#e2c99e] bg-[#fbf5e6] text-[#7c4d12]'
                                : 'border-[#b7d8c9] bg-[#e6f2ec] text-[#175440]'
                          }`}
                        >
                          <PixelUiIcon
                            name={bgmStatus.muted ? 'mute' : 'music'}
                            size={11}
                          />
                          <span
                            title={bgmStatusLabel}
                            className="max-w-[min(100%,260px)] truncate sm:max-w-[420px]"
                          >
                            {bgmStatusLabel}
                          </span>
                        </span>
                        <span className="border border-[#dfd6c5] bg-[#f8f3e8] px-2 py-0.5 font-mono font-medium text-[#5c5346]">
                          {sfxPercent === 0 ? 'SFX 静音' : `SFX ${sfxPercent}%`}
                        </span>
                      </div>
                    </div>

                    {/* Tracks 1 & 2 side-by-side */}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 [@media(max-height:480px)]:gap-2.5">
                      {/* Track 1: BGM */}
                      <div className="space-y-2 [@media(max-height:480px)]:space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor="settings-bgm-slider"
                            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#1f1b16]"
                          >
                            <PixelUiIcon
                              name={bgmStatus.muted ? 'mute' : 'music'}
                              size={14}
                            />
                            <span>BGM 背景音乐</span>
                          </label>
                          <div className="flex items-center gap-2">
                            <span className="min-w-[38px] text-right font-mono text-xs font-semibold text-[#5c5346] tabular-nums">
                              {bgmStatus.muted ? '静音' : `${bgmPercent}%`}
                            </span>
                            <button
                              type="button"
                              data-bgm-mute-toggle="true"
                              onClick={handleToggleBgmMute}
                              aria-pressed={bgmStatus.muted}
                              className={`inline-flex cursor-pointer items-center gap-1 border px-2.5 py-1 text-xs font-medium transition-colors ${
                                bgmStatus.muted
                                  ? 'border-[#e5b8b3] bg-[#fdf1ef] text-[#9b2c2c] hover:bg-[#fae4e1]'
                                  : 'border-[#d8cebc] bg-[#f8f3e8] text-[#1f1b16] hover:border-[#1e6b52] hover:bg-[#f1eadc]'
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
                          className="h-4 w-full cursor-pointer accent-[#1e6b52]"
                        />
                      </div>

                      {/* Track 2: SFX */}
                      <div className="space-y-2 border-t border-[#ebe3d5] pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-4 [@media(max-height:480px)]:space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor="settings-sfx-slider"
                            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#1f1b16]"
                          >
                            <PixelUiIcon name="sparkle" size={14} />
                            <span>SFX 交互音效</span>
                          </label>
                          <div className="flex items-center gap-2">
                            <span className="min-w-[38px] text-right font-mono text-xs font-semibold text-[#5c5346] tabular-nums">
                              {sfxPercent}%
                            </span>
                            <button
                              type="button"
                              onClick={handleTestSfx}
                              className={`inline-flex cursor-pointer items-center gap-1 border px-2.5 py-1 text-xs font-medium transition-colors ${
                                sfxTestPulse
                                  ? 'border-[#1e6b52] bg-[#e6f2ec] text-[#175440]'
                                  : 'border-[#d8cebc] bg-[#f8f3e8] text-[#1f1b16] hover:border-[#1e6b52] hover:bg-[#f1eadc]'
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
                          className="h-4 w-full cursor-pointer accent-[#1e6b52]"
                        />
                      </div>
                    </div>

                    {/* Track 3: Town Ambience */}
                    <div className="space-y-2.5 border-t border-[#ebe3d5] pt-3.5 [@media(max-height:480px)]:space-y-1 [@media(max-height:480px)]:pt-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="settings-ambience-slider"
                          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#1f1b16]"
                        >
                          <PixelUiIcon name="rain" size={14} />
                          <span>城镇自然环境音</span>
                        </label>
                        <div className="flex w-full flex-wrap items-center justify-end gap-1.5 sm:w-auto">
                          <div className="grid w-full grid-cols-5 divide-x divide-[#d8cebc] border border-[#d8cebc] bg-[#f8f3e8] sm:inline-flex sm:w-auto">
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
                                  className={`inline-flex min-w-0 cursor-pointer items-center justify-center gap-1 whitespace-nowrap px-1 py-1 text-[11px] min-[380px]:text-xs transition-colors sm:px-2.5 ${
                                    active
                                      ? 'bg-[#1e6b52] font-semibold text-[#faf6ee]'
                                      : 'font-medium text-[#2b241c] hover:bg-[#f1eadc] hover:text-[#1f1b16]'
                                  }`}
                                >
                                  <PixelUiIcon
                                    name={meta.icon}
                                    size={12}
                                    className="hidden min-[380px]:inline-block shrink-0"
                                  />
                                  <span>{meta.shortLabel}</span>
                                </button>
                              );
                            })}
                          </div>
                          <span className="min-w-[38px] text-right font-mono text-xs font-semibold text-[#5c5346] tabular-nums">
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
                        className="h-4 w-full cursor-pointer accent-[#1e6b52]"
                      />
                    </div>
                  </section>

                  {/* SECTION 2: Display & Comfort */}
                  <section className="space-y-4 border border-[#dfd6c5] bg-[#fffdf8] p-4 [@media(max-height:480px)]:p-2.5 [@media(max-height:480px)]:space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ebe3d5] pb-2.5">
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#1f1b16]">
                        <PixelUiIcon name="sparkle" size={15} />
                        <span>画面与舒适度</span>
                      </div>
                      <div className="flex items-center gap-2.5 text-xs text-[#6b6052]">
                        <span className="font-semibold text-[#1e6b52] tabular-nums">
                          已开启 {enabledComfortCount}/4
                        </span>
                        <span className="hidden text-[#786c5c] sm:inline">
                          · 自动保存并随云存档同步
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                    <div className="flex flex-col gap-3 border-t border-[#ebe3d5] pt-3.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-start gap-2.5">
                        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border border-[#dfd6c5] bg-[#f1eadc]">
                          <PixelUiIcon name="notes" size={14} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[13px] font-semibold text-[#1f1b16]">
                              对话打字机语速
                            </span>
                            <span className="text-xs font-medium text-[#8c5a14]">
                              {activeTypewriterMeta.hint}
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs text-[#6b6052]">
                            控制 NPC 对话与剧情台词的逐字显现速度
                          </div>
                        </div>
                      </div>

                      <div
                        role="radiogroup"
                        aria-label="对话打字机语速"
                        onKeyDown={(e) =>
                          handleHorizontalOptionKeyDown(
                            e,
                            TYPEWRITER_OPTIONS,
                            TYPEWRITER_OPTIONS.findIndex(
                              (opt) => opt.id === gameSettings.typewriterSpeed,
                            ),
                            (opt) =>
                              handlePatchSettings({ typewriterSpeed: opt.id }),
                          )
                        }
                        className="grid shrink-0 grid-cols-3 border border-[#d8cebc] bg-[#f8f3e8]"
                      >
                        {TYPEWRITER_OPTIONS.map((opt) => {
                          const active = gameSettings.typewriterSpeed === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              tabIndex={active ? 0 : -1}
                              data-active={active ? 'true' : 'false'}
                              title={opt.hint}
                              onClick={() =>
                                handlePatchSettings({ typewriterSpeed: opt.id })
                              }
                              className={`cursor-pointer px-3.5 py-1.5 text-xs transition-colors ${
                                active
                                  ? 'bg-[#1e6b52] font-semibold text-[#faf6ee]'
                                  : 'font-medium text-[#5c5346] hover:bg-[#f1eadc] hover:text-[#1f1b16]'
                              }`}
                            >
                              <span>{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </section>

                  {/* SECTION 3: Window, Controls & Cloud */}
                  <section className="space-y-4 border border-[#dfd6c5] bg-[#fffdf8] p-4 [@media(max-height:480px)]:p-2.5 [@media(max-height:480px)]:space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ebe3d5] pb-2.5">
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#1f1b16]">
                        <PixelUiIcon name="compass" size={15} />
                        <span>窗口、操作与存档</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span
                          data-gamepad-status={
                            gamepadInfo.connected ? 'connected' : 'idle'
                          }
                          className={`inline-flex items-center gap-1.5 border px-2 py-0.5 font-medium ${
                            gamepadInfo.connected
                              ? 'border-[#b7d8c9] bg-[#e6f2ec] text-[#175440]'
                              : 'border-[#dfd6c5] bg-[#f8f3e8] text-[#6b6052]'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              gamepadInfo.connected
                                ? 'bg-[#1e6b52]'
                                : 'bg-[#b5a78f]'
                            }`}
                          />
                          <PixelUiIcon name="gamepad" size={12} />
                          <span
                            title={
                              gamepadInfo.connected
                                ? `${formatGamepadName(gamepadInfo.name)} · ${LAYOUT_DISPLAY_LABELS[gamepadInfo.layout]}`
                                : '未检测到手柄'
                            }
                            className="max-w-[min(100%,240px)] truncate sm:max-w-[360px]"
                          >
                            {gamepadInfo.connected
                              ? `${formatGamepadName(gamepadInfo.name)} · ${LAYOUT_DISPLAY_LABELS[gamepadInfo.layout]}`
                              : '未检测到手柄'}
                          </span>
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 border px-2 py-0.5 font-medium ${
                            fullscreen
                              ? 'border-[#d8be90] bg-[#fdf7ea] text-[#7a4d10]'
                              : 'border-[#dfd6c5] bg-[#f8f3e8] text-[#5c5346]'
                          }`}
                        >
                          <PixelUiIcon name="fullscreen" size={11} />
                          <span>
                            {fullscreen ? '当前：全屏模式' : '当前：窗口模式'}
                          </span>
                        </span>
                      </div>
                    </div>

                    {/* 5-Way Input Prompt Style Selector */}
                    <div className="flex flex-col gap-3 border-b border-[#ebe3d5] pb-3.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-start gap-2.5">
                        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border border-[#dfd6c5] bg-[#f1eadc]">
                          <PixelUiIcon name="gamepad" size={14} />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold text-[#1f1b16]">
                              按键提示风格
                            </span>
                            <span className="text-xs font-medium text-[#8c5a14]">
                              {gameSettings.inputPromptMode === 'auto'
                                ? `${activeInputPromptMeta.label} · ${PROMPT_STYLE_META[effectiveInputPromptStyle].badge}`
                                : activeInputPromptMeta.label}
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs text-[#6b6052]">
                            自动识别 Xbox / DualSense / Switch，或手动锁定键鼠与手柄图标样式
                          </div>
                        </div>
                      </div>

                      <div
                        role="radiogroup"
                        aria-label="按键提示风格"
                        onKeyDown={(e) =>
                          handleHorizontalOptionKeyDown(
                            e,
                            INPUT_PROMPT_OPTIONS,
                            INPUT_PROMPT_OPTIONS.findIndex(
                              (opt) => opt.id === gameSettings.inputPromptMode,
                            ),
                            (opt) =>
                              handlePatchSettings({ inputPromptMode: opt.id }),
                          )
                        }
                        className="grid shrink-0 grid-cols-3 border border-[#d8cebc] bg-[#f8f3e8] sm:inline-flex"
                      >
                        {INPUT_PROMPT_OPTIONS.map((opt) => {
                          const active = gameSettings.inputPromptMode === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              tabIndex={active ? 0 : -1}
                              data-active={active ? 'true' : 'false'}
                              title={opt.hint}
                              onClick={() =>
                                handlePatchSettings({ inputPromptMode: opt.id })
                              }
                              className={`cursor-pointer whitespace-nowrap px-2.5 py-1.5 text-xs transition-colors ${
                                active
                                  ? 'bg-[#1e6b52] font-semibold text-[#faf6ee]'
                                  : 'font-medium text-[#5c5346] hover:bg-[#f1eadc] hover:text-[#1f1b16]'
                              }`}
                            >
                              <span>{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Keybind One-Click Presets & Conflict Status */}
                    <div className="space-y-2.5 border-b border-[#ebe3d5] pb-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center border border-[#dfd6c5] bg-[#f1eadc]">
                            <PixelUiIcon name="keyboard" size={14} />
                          </div>
                          <span className="text-[13px] font-semibold text-[#1f1b16]">
                            键位一键预设
                          </span>
                          <span className="text-xs font-medium text-[#8c5a14]">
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
                            className="inline-flex max-w-full items-center gap-1.5 border border-[#e5b8b3] bg-[#fdf1ef] px-2.5 py-0.5 text-[11px] font-semibold text-[#9b2c2c] tabular-nums"
                          >
                            <AlertTriangle
                              className="h-3.5 w-3.5 shrink-0 text-[#b83b3b]"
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
                            className="inline-flex shrink-0 items-center gap-1 border border-[#b7d8c9] bg-[#e6f2ec] px-2.5 py-0.5 text-[11px] font-semibold text-[#175440]"
                          >
                            <PixelUiIcon name="check" size={11} />
                            <span>键位无冲突</span>
                          </span>
                        )}
                      </div>

                      <div
                        role="group"
                        aria-label="键位一键预设"
                        className="grid grid-cols-1 gap-2 sm:grid-cols-3"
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
                              className={`inline-flex cursor-pointer items-center justify-center gap-1.5 border px-3 py-1.5 text-xs transition-colors ${
                                active
                                  ? 'border-[#175440] bg-[#1e6b52] font-semibold text-[#faf6ee]'
                                  : 'border-[#d8cebc] bg-[#f8f3e8] font-medium text-[#1f1b16] hover:border-[#1e6b52] hover:bg-[#f1eadc]'
                              }`}
                            >
                              {active && <PixelUiIcon name="check" size={11} />}
                              <span className="truncate">{preset.name}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="truncate text-xs text-[#6b6052]">
                        {activeKeybindPreset
                          ? activeKeybindPreset.summary
                          : '当前使用自定义键位配置 · 点击上方预设可一键应用无冲突方案'}
                      </div>
                    </div>

                    {/* Compact High-Contrast Gamepad Glyph Legend */}
                    <GamepadGlyphLegendStrip
                      effectiveStyle={effectiveInputPromptStyle}
                      inputPromptMode={gameSettings.inputPromptMode}
                    />

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <button
                        type="button"
                        onClick={() => void handleToggleFullscreen()}
                        className="inline-flex cursor-pointer items-center justify-center gap-1.5 border border-[#d8cebc] bg-[#f8f3e8] px-3 py-2 text-xs font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:bg-[#f1eadc]"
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
                        className="inline-flex cursor-pointer items-center justify-center gap-1.5 border border-[#d8cebc] bg-[#f8f3e8] px-3 py-2 text-xs font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:bg-[#f1eadc] disabled:cursor-not-allowed disabled:opacity-50"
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
                        className="inline-flex cursor-pointer items-center justify-center gap-1.5 border border-[#d8cebc] bg-[#f8f3e8] px-3 py-2 text-xs font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:bg-[#f1eadc] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <PixelUiIcon name="backup" size={14} />
                        <span>云存档与同步舱</span>
                      </button>
                    </div>
                  </section>

                  {/* SECTION 4: Compact Universal Window & Shortcut Strip */}
                  <section
                    aria-label="窗口与快捷键速览"
                    className="border border-[#dfd6c5] bg-[#fffdf8] p-4 [@media(max-height:480px)]:p-2.5 [@media(max-height:480px)]:space-y-2.5"
                  >
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#1f1b16]">
                        <PixelUiIcon name="keyboard" size={14} />
                        <span>窗口与快捷键速览</span>
                      </div>
                      <span className="text-[11px] text-[#786c5c]">
                        全局通用快捷操作
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                      {UNIVERSAL_SHORTCUTS.map((item) => (
                        <div
                          key={item.keys}
                          className="flex items-start gap-2 border border-[#e5ddd0] bg-[#f8f3e8] px-2.5 py-2"
                        >
                          <div className="mt-0.5 shrink-0">
                            <PixelUiIcon name={item.icon} size={13} />
                          </div>
                          <div className="min-w-0">
                            <kbd className="inline-block border border-[#cfc4b0] bg-[#fffdf8] px-1.5 py-0.5 font-mono text-[11px] leading-none font-semibold text-[#1f1b16]">
                              {item.keys}
                            </kbd>
                            <div className="mt-1 truncate text-[11px] text-[#5c5346]">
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
                  <section className="min-w-0 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dfd6c5] pb-2">
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#1f1b16]">
                        <PixelUiIcon name="gamepad" size={16} />
                        <span>键鼠 / 手柄操控速查</span>
                      </div>
                      <span className="text-xs text-[#6b6052]">
                        插上手柄即可无缝切换
                      </span>
                    </div>

                    <GamepadGlyphLegendStrip
                      effectiveStyle={effectiveInputPromptStyle}
                      inputPromptMode={gameSettings.inputPromptMode}
                    />

                    <div
                      className="min-w-0"
                      data-effective-prompt-style={effectiveInputPromptStyle}
                      data-active-controls-column={activeControlsColumn}
                    >
                      <div className="hidden w-full max-w-full min-w-0 overflow-x-auto border border-[#dfd6c5] bg-[#fffdf8] sm:block">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-[#dfd6c5] bg-[#f1eadc] text-[#1f1b16]">
                              <th className="whitespace-nowrap px-2.5 py-2 font-semibold">操作功能</th>
                              <th
                                data-active-column={
                                  activeControlsColumn === 'keyboard' ? 'true' : undefined
                                }
                                className={`whitespace-nowrap px-2.5 py-2 font-semibold transition-colors ${
                                  activeControlsColumn === 'keyboard'
                                    ? 'border-x border-[#b7d8c9] border-b-2 border-b-[#1e6b52] bg-[#e6f2ec] text-[#175440]'
                                    : ''
                                }`}
                              >
                                <span>键鼠操作</span>
                                {activeControlsColumn === 'keyboard' && (
                                  <span className="ml-1.5 inline-block whitespace-nowrap bg-[#1e6b52] px-1 py-0.5 text-[10px] leading-none font-semibold text-[#faf6ee]">
                                    当前
                                  </span>
                                )}
                              </th>
                              <th
                                data-active-column={
                                  activeControlsColumn === 'xbox' ? 'true' : undefined
                                }
                                className={`whitespace-nowrap px-2.5 py-2 font-semibold transition-colors ${
                                  activeControlsColumn === 'xbox'
                                    ? 'border-x border-[#b7d8c9] border-b-2 border-b-[#1e6b52] bg-[#e6f2ec] text-[#175440]'
                                    : ''
                                }`}
                              >
                                <span>Xbox</span>
                                {activeControlsColumn === 'xbox' && (
                                  <span className="ml-1.5 inline-block whitespace-nowrap bg-[#1e6b52] px-1 py-0.5 text-[10px] leading-none font-semibold text-[#faf6ee]">
                                    当前
                                  </span>
                                )}
                              </th>
                              <th
                                data-active-column={
                                  activeControlsColumn === 'playstation' ? 'true' : undefined
                                }
                                className={`whitespace-nowrap px-2.5 py-2 font-semibold transition-colors ${
                                  activeControlsColumn === 'playstation'
                                    ? 'border-x border-[#b7d8c9] border-b-2 border-b-[#1e6b52] bg-[#e6f2ec] text-[#175440]'
                                    : ''
                                }`}
                              >
                                <span>PlayStation</span>
                                {activeControlsColumn === 'playstation' && (
                                  <span className="ml-1.5 inline-block whitespace-nowrap bg-[#1e6b52] px-1 py-0.5 text-[10px] leading-none font-semibold text-[#faf6ee]">
                                    当前
                                  </span>
                                )}
                              </th>
                              <th
                                data-active-column={
                                  activeControlsColumn === 'switch' ? 'true' : undefined
                                }
                                className={`whitespace-nowrap px-2.5 py-2 font-semibold transition-colors ${
                                  activeControlsColumn === 'switch'
                                    ? 'border-x border-[#b7d8c9] border-b-2 border-b-[#1e6b52] bg-[#e6f2ec] text-[#175440]'
                                    : ''
                                }`}
                              >
                                <span>Switch</span>
                                {activeControlsColumn === 'switch' && (
                                  <span className="ml-1.5 inline-block whitespace-nowrap bg-[#1e6b52] px-1 py-0.5 text-[10px] leading-none font-semibold text-[#faf6ee]">
                                    当前
                                  </span>
                                )}
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#ebe3d5]">
                            {unifiedControlsTable.map((row, idx) => {
                              const isOdd = idx % 2 === 1;
                              const activeCellBg = isOdd ? 'bg-[#e6f2ec]' : 'bg-[#eef6f1]';
                              return (
                                <tr
                                  key={row.action}
                                  className={isOdd ? 'bg-[#faf6ee]' : 'bg-[#fffdf8]'}
                                >
                                  <td className="px-2.5 py-2 font-medium text-[#1f1b16]">
                                    {row.action}
                                  </td>
                                  <td
                                    data-active-column={
                                      activeControlsColumn === 'keyboard' ? 'true' : undefined
                                    }
                                    className={`px-2.5 py-2 font-mono text-xs transition-colors ${
                                      activeControlsColumn === 'keyboard'
                                        ? `${activeCellBg} border-x border-[#cfe3d8] font-semibold text-[#175440]`
                                        : 'text-[#4a4238]'
                                    }`}
                                  >
                                    {row.keyboard}
                                  </td>
                                  <td
                                    data-active-column={
                                      activeControlsColumn === 'xbox' ? 'true' : undefined
                                    }
                                    className={`px-2.5 py-2 font-mono text-xs transition-colors ${
                                      activeControlsColumn === 'xbox'
                                        ? `${activeCellBg} border-x border-[#cfe3d8] font-semibold text-[#175440]`
                                        : 'font-medium text-[#1e6b52]'
                                    }`}
                                  >
                                    {row.xbox}
                                  </td>
                                  <td
                                    data-active-column={
                                      activeControlsColumn === 'playstation' ? 'true' : undefined
                                    }
                                    className={`px-2.5 py-2 font-mono text-xs transition-colors ${
                                      activeControlsColumn === 'playstation'
                                        ? `${activeCellBg} border-x border-[#cfe3d8] font-semibold text-[#175440]`
                                        : 'font-medium text-[#2f5d7c]'
                                    }`}
                                  >
                                    {row.playstation}
                                  </td>
                                  <td
                                    data-active-column={
                                      activeControlsColumn === 'switch' ? 'true' : undefined
                                    }
                                    className={`px-2.5 py-2 font-mono text-xs transition-colors ${
                                      activeControlsColumn === 'switch'
                                        ? `${activeCellBg} border-x border-[#cfe3d8] font-semibold text-[#175440]`
                                        : 'font-medium text-[#a63434]'
                                    }`}
                                  >
                                    {row.switch}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      <div className="min-w-0 space-y-2 sm:hidden">
                        {unifiedControlsTable.map((row) => {
                          const platforms: ReadonlyArray<{
                            id: 'keyboard' | 'xbox' | 'playstation' | 'switch';
                            label: string;
                            value: string;
                            tone: string;
                          }> = [
                            { id: 'keyboard', label: '键鼠', value: row.keyboard, tone: 'text-[#4a4238]' },
                            { id: 'xbox', label: 'Xbox', value: row.xbox, tone: 'text-[#1e6b52]' },
                            { id: 'playstation', label: 'PS', value: row.playstation, tone: 'text-[#2f5d7c]' },
                            { id: 'switch', label: 'Switch', value: row.switch, tone: 'text-[#a63434]' },
                          ];
                          return (
                            <div
                              key={row.action}
                              className="min-w-0 overflow-hidden border border-[#dfd6c5] bg-[#fffdf8] p-2.5"
                            >
                              <div className="mb-1.5 border-b border-[#ebe3d5] pb-1.5 text-xs font-semibold text-[#1f1b16]">
                                {row.action}
                              </div>
                              <div className="grid grid-cols-2 gap-1.5">
                                {platforms.map((p) => {
                                  const isActive = activeControlsColumn === p.id;
                                  return (
                                    <div
                                      key={p.id}
                                      data-active-column={isActive ? 'true' : undefined}
                                      className={`min-w-0 overflow-hidden border px-2 py-1.5 ${
                                        isActive
                                          ? 'border-[#1e6b52] bg-[#e6f2ec]'
                                          : 'border-[#ebe3d5] bg-[#faf6ee]'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-1 text-[10px]">
                                        <span
                                          className={`whitespace-nowrap font-semibold ${
                                            isActive ? 'text-[#175440]' : 'text-[#5c5346]'
                                          }`}
                                        >
                                          {p.label}
                                        </span>
                                        {isActive && (
                                          <span className="inline-block whitespace-nowrap bg-[#1e6b52] px-1 py-0.5 text-[10px] leading-none font-semibold text-[#faf6ee]">
                                            当前
                                          </span>
                                        )}
                                      </div>
                                      <div
                                        className={`mt-0.5 break-words font-mono text-[11px] leading-snug ${
                                          isActive
                                            ? 'font-semibold text-[#175440]'
                                            : `font-medium ${p.tone}`
                                        }`}
                                      >
                                        {p.value}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    {!EDITION.isPureGame && (
                      <div className="flex items-center gap-2 border border-[#dfd6c5] bg-[#f1eadc] px-3.5 py-2.5 text-xs text-[#5c5346]">
                        <PixelUiIcon name="books" size={14} />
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

          {/* ==================== Editorial Footer ==================== */}
          <div className="relative z-10 flex shrink-0 items-center justify-between gap-3 border-t-2 border-[#c7b79c] bg-[#e9dfca] px-4 py-2.5 shadow-[0_-2px_0_rgba(42,23,11,0.08)] sm:px-5 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:!px-3">
            <span className="truncate text-xs text-[#6b6052]">
              所有音画设置实时保存
              <span className="hidden sm:inline"> · Alt + Enter 弹窗全屏 · Esc 优先退出全屏再关闭</span>
            </span>
            <button
              type="button"
              onClick={() => {
                playTactileClick();
                onClose();
              }}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 bg-[#1e6b52] px-4 py-1.5 text-xs font-semibold text-[#faf6ee] transition-colors hover:bg-[#175440]"
            >
              <PixelUiIcon name="check" size={13} />
              <span>完成并返回</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default GameSettingsModal;
