import { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import {
  GAME_SETTINGS_CHANGED_EVENT,
  loadGameSettings,
  updateGameSettings,
  type GameSettings,
  type TypewriterSpeedMode,
} from '../lib/gameSettings';
import { soundEngine } from '../lib/sound';
import { isAppFullscreen, toggleAppFullscreen } from '../lib/steamBridge';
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

const GAMEPAD_QUICK_MAP: ReadonlyArray<{ btn: string; action: string }> = [
  { btn: 'A', action: '确认/交互' },
  { btn: 'B', action: '返回/取消' },
  { btn: 'X', action: '攻击' },
  { btn: 'Y', action: '冲刺' },
  { btn: 'RB/LB', action: '切武器' },
  { btn: 'Start', action: '菜单' },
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
    <div className="flex items-center justify-between gap-3 border-b border-[#e2c28b] py-2.5 first:pt-0.5 last:border-b-0 last:pb-0.5">
      <div className="flex min-w-0 items-start gap-2.5">
        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[#fef3c7]">
          <PixelUiIcon name={icon} size={15} />
        </div>
        <div className="min-w-0">
          <div className="text-xs font-black text-[#2a170b]">{title}</div>
          <div className="text-[11px] font-bold text-[#754a26]">{desc}</div>
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onToggle}
        className={`px-btn shrink-0 !min-h-[30px] !min-w-[74px] justify-center !px-2.5 text-[11px] font-black ${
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
        {checked && <PixelUiIcon name="check" size={12} />}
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
  const [bgmStatus, setBgmStatus] = useState<WorldBgmStatus>(() =>
    worldBgmEngine.getStatus(),
  );
  const [bgmVolume, setBgmVolume] = useState<number>(() =>
    worldBgmEngine.getVolume(),
  );
  const [sfxVolume, setSfxVolume] = useState<number>(() =>
    soundEngine.getSfxVolume(),
  );
  const [ambienceVolume, setAmbienceVolume] = useState<number>(() =>
    worldBgmEngine.getStatus().ambienceVolume,
  );
  const [gameSettings, setGameSettings] = useState<GameSettings>(() =>
    loadGameSettings(),
  );
  const [fullscreen, setFullscreen] = useState<boolean>(() =>
    isAppFullscreen(),
  );
  const [sfxTestPulse, setSfxTestPulse] = useState(false);

  // Sync live audio, settings, and fullscreen state while open
  useEffect(() => {
    if (!open) return;

    const latestBgm = worldBgmEngine.getStatus();
    setBgmStatus(latestBgm);
    setBgmVolume(worldBgmEngine.getVolume());
    setAmbienceVolume(latestBgm.ambienceVolume);
    setSfxVolume(soundEngine.getSfxVolume());
    setGameSettings(loadGameSettings());
    setFullscreen(isAppFullscreen());

    const unsubBgm = worldBgmEngine.subscribe((next) => {
      setBgmStatus(next);
      setBgmVolume(next.volume);
      setAmbienceVolume(next.ambienceVolume);
    });

    const onSfxChange = (ev: Event) => {
      const detail = (ev as CustomEvent<number> | undefined)?.detail;
      setSfxVolume(
        typeof detail === 'number' ? detail : soundEngine.getSfxVolume(),
      );
    };

    const onSettingsChange = (ev: Event) => {
      const detail = (ev as CustomEvent<GameSettings> | undefined)?.detail;
      setGameSettings(detail ?? loadGameSettings());
    };

    const onFullscreenChange = () => {
      setFullscreen(isAppFullscreen());
    };

    window.addEventListener('dongdong:sfx-volume-changed', onSfxChange);
    window.addEventListener(GAME_SETTINGS_CHANGED_EVENT, onSettingsChange);
    document.addEventListener('fullscreenchange', onFullscreenChange);

    return () => {
      unsubBgm();
      window.removeEventListener('dongdong:sfx-volume-changed', onSfxChange);
      window.removeEventListener(GAME_SETTINGS_CHANGED_EVENT, onSettingsChange);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, [open]);

  // ESC key closes the Settings Center cleanly
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        soundEngine.playClick();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  const handleBgmVolumeChange = useCallback(
    (nextVol: number) => {
      const clamped = Math.max(0, Math.min(1, nextVol));
      worldBgmEngine.unlock();
      worldBgmEngine.setVolume(clamped);
      setBgmVolume(clamped);
      if (clamped > 0 && bgmStatus.muted) {
        worldBgmEngine.setMuted(false);
      }
    },
    [bgmStatus.muted],
  );

  const handleToggleBgmMute = useCallback(() => {
    worldBgmEngine.unlock();
    worldBgmEngine.setMuted(!bgmStatus.muted);
    soundEngine.playClick();
  }, [bgmStatus.muted]);

  const handleSfxVolumeChange = useCallback((nextVol: number) => {
    const clamped = Math.max(0, Math.min(1, nextVol));
    soundEngine.setSfxVolume(clamped);
    setSfxVolume(soundEngine.getSfxVolume());
  }, []);

  const handleTestSfx = useCallback(() => {
    soundEngine.playSecretUnlock();
    setSfxTestPulse(true);
    window.setTimeout(() => setSfxTestPulse(false), 360);
  }, []);

  const handleAmbienceVolumeChange = useCallback(
    (nextVol: number) => {
      const clamped = Math.max(0, Math.min(1, nextVol));
      worldBgmEngine.unlock();
      worldBgmEngine.setAmbienceVolume(clamped);
      setAmbienceVolume(clamped);
      if (clamped > 0 && bgmStatus.muted) {
        worldBgmEngine.setMuted(false);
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
        }
        if (ambienceVolume <= 0.01) {
          worldBgmEngine.setAmbienceVolume(0.45);
          setAmbienceVolume(0.45);
        }
      }
      worldBgmEngine.setAmbience(id);
      soundEngine.playClick();
    },
    [ambienceVolume, bgmStatus.muted],
  );

  const handlePatchSettings = useCallback((patch: Partial<GameSettings>) => {
    soundEngine.playClick();
    const next = updateGameSettings(patch);
    setGameSettings(next);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    soundEngine.playClick();
    const next = await toggleAppFullscreen();
    setFullscreen(next);
  }, []);

  if (!open) return null;

  const bgmPercent = Math.round(bgmVolume * 100);
  const sfxPercent = Math.round(sfxVolume * 100);
  const ambiencePercent = Math.round(ambienceVolume * 100);

  return (
    <div
      data-px-theme="farm"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="game-settings-center-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          soundEngine.playClick();
          onClose();
        }
      }}
    >
      <div className="px-modal flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden">
        {/* ==================== Warm Oak Commercial Header ==================== */}
        <div className="px-modal-head gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[var(--px-btn-bg)] shadow-[inset_0_2px_0_var(--px-btn-hi),inset_0_-3px_0_var(--px-btn-lo)]">
              <PixelUiIcon name="settings" size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="game-settings-center-title"
                  className="truncate text-sm font-black tracking-wide text-[#fef3c7] sm:text-base"
                >
                  游戏系统设置中心
                </h2>
                <span className="px-badge hidden sm:inline-flex">
                  <PixelUiIcon name="sparkle" size={12} />
                  实时生效
                </span>
              </div>
              <p className="truncate text-[11px] font-bold text-[#f6deb4]">
                三轨音频混音 · 画面舒适度 · 无边框全屏与键位存档快捷入口
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            className="px-close"
            aria-label="关闭游戏系统设置"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* ==================== Scrollable Body ==================== */}
        <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto p-3.5 sm:p-4">
          {/* SECTION 1: 3-Track Real-Time Audio Mixer */}
          <section className="px-card space-y-3 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#c79557] pb-2">
              <div className="flex items-center gap-2 text-xs font-black text-[#2a170b] sm:text-sm">
                <PixelUiIcon name="volume" size={16} />
                <span>音频混音</span>
              </div>
              <span className="px-plate !py-0.5 text-[10px]">
                <PixelUiIcon name={bgmStatus.muted ? 'mute' : 'music'} size={11} />
                <span className="max-w-[170px] truncate">
                  {bgmStatus.muted ? 'BGM 已静音' : `正在播放：${bgmStatus.title}`}
                </span>
              </span>
            </div>

            {/* Track 1: BGM */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="settings-bgm-slider"
                  className="inline-flex items-center gap-1.5 text-xs font-black text-[#2a170b]"
                >
                  <PixelUiIcon name={bgmStatus.muted ? 'mute' : 'music'} size={15} />
                  <span>BGM 背景音乐</span>
                </label>
                <div className="flex items-center gap-2">
                  <span className="min-w-[42px] text-right font-mono text-xs font-black text-[#5c3718]">
                    {bgmStatus.muted ? '静音' : `${bgmPercent}%`}
                  </span>
                  <button
                    type="button"
                    onClick={handleToggleBgmMute}
                    aria-pressed={bgmStatus.muted}
                    className={`px-btn !min-h-[26px] !px-2 text-[11px] ${
                      bgmStatus.muted ? '!bg-[#fca5a5] !text-[#450a0a]' : ''
                    }`}
                  >
                    <PixelUiIcon
                      name={bgmStatus.muted ? 'mute' : 'volume'}
                      size={13}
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
            <div className="space-y-1.5 border-t border-[#e2c28b] pt-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="settings-sfx-slider"
                  className="inline-flex items-center gap-1.5 text-xs font-black text-[#2a170b]"
                >
                  <PixelUiIcon name="sparkle" size={15} />
                  <span>SFX 交互音效</span>
                </label>
                <div className="flex items-center gap-2">
                  <span className="min-w-[42px] text-right font-mono text-xs font-black text-[#5c3718]">
                    {sfxPercent}%
                  </span>
                  <button
                    type="button"
                    onClick={handleTestSfx}
                    className={`px-btn !min-h-[26px] !px-2 text-[11px] ${
                      sfxTestPulse ? 'px-btn-accent' : ''
                    }`}
                  >
                    <PixelUiIcon name="play" size={12} />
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

            {/* Track 3: Town Ambience */}
            <div className="space-y-2 border-t border-[#e2c28b] pt-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="settings-ambience-slider"
                  className="inline-flex items-center gap-1.5 text-xs font-black text-[#2a170b]"
                >
                  <PixelUiIcon name="rain" size={15} />
                  <span>城镇自然环境音</span>
                </label>
                <span className="min-w-[42px] text-right font-mono text-xs font-black text-[#5c3718]">
                  {bgmStatus.ambience === 'off' ? '关闭' : `${ambiencePercent}%`}
                </span>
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

              {/* 5 Ambience Preset Chips */}
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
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
                      className="px-tab !min-h-[28px] !px-2.5 text-[11px]"
                    >
                      <PixelUiIcon name={meta.icon} size={13} />
                      <span>{meta.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* SECTION 2: Display & Comfort */}
          <section className="px-card space-y-2.5 p-3.5">
            <div className="flex items-center justify-between gap-2 border-b-2 border-[#c79557] pb-2">
              <div className="flex items-center gap-2 text-xs font-black text-[#2a170b] sm:text-sm">
                <PixelUiIcon name="sparkle" size={16} />
                <span>画面与舒适度</span>
              </div>
              <span className="text-[10px] font-bold text-[#754a26]">
                自动保存并随云存档同步
              </span>
            </div>

            <div>
              <ComfortToggleRow
                icon="rain"
                title="天气氛围粒子"
                desc="户外场景飘落的樱花、流萤、红叶与雪花像素氛围层"
                checked={gameSettings.weatherParticlesEnabled}
                onToggle={() =>
                  handlePatchSettings({
                    weatherParticlesEnabled: !gameSettings.weatherParticlesEnabled,
                  })
                }
              />

              <ComfortToggleRow
                icon="firework"
                title="屏幕震动特效"
                desc="战斗重击、机关触发与 Boss 登场时的镜头震动反馈"
                checked={gameSettings.screenShakeEnabled}
                onToggle={() =>
                  handlePatchSettings({
                    screenShakeEnabled: !gameSettings.screenShakeEnabled,
                  })
                }
              />

              <ComfortToggleRow
                icon="clock"
                title="实时 FPS 帧率角标"
                desc="在画面角落叠加轻量级像素帧率监视角标"
                checked={gameSettings.showFpsCounter}
                onToggle={() =>
                  handlePatchSettings({
                    showFpsCounter: !gameSettings.showFpsCounter,
                  })
                }
              />
            </div>

            {/* 3-Way Typewriter Speed Segmented Selector */}
            <div className="flex flex-col gap-2 border-t border-[#e2c28b] pt-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[#fef3c7]">
                  <PixelUiIcon name="notes" size={15} />
                </div>
                <div>
                  <div className="text-xs font-black text-[#2a170b]">
                    对话打字机语速
                  </div>
                  <div className="text-[11px] font-bold text-[#754a26]">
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
                      className="px-tab !min-h-[30px] justify-center !px-3 text-xs"
                    >
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* SECTION 3: Window, Controls & Cloud */}
          <section className="px-card space-y-3 p-3.5">
            <div className="flex items-center justify-between gap-2 border-b-2 border-[#c79557] pb-2">
              <div className="flex items-center gap-2 text-xs font-black text-[#2a170b] sm:text-sm">
                <PixelUiIcon name="compass" size={16} />
                <span>窗口、操作与存档</span>
              </div>
              <span className="px-plate !py-0.5 text-[10px]">
                {fullscreen ? '当前：全屏模式' : '当前：窗口模式'}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => void handleToggleFullscreen()}
                className="px-btn justify-center !py-2 text-xs font-black"
              >
                <PixelUiIcon name="fullscreen" size={15} />
                <span>{fullscreen ? '退出无边框全屏' : '无边框全屏切换'}</span>
              </button>

              <button
                type="button"
                disabled={!onOpenKeybinds}
                onClick={() => {
                  if (!onOpenKeybinds) return;
                  soundEngine.playClick();
                  onClose();
                  onOpenKeybinds();
                }}
                className="px-btn justify-center !py-2 text-xs font-black disabled:cursor-not-allowed disabled:opacity-50"
              >
                <PixelUiIcon name="keyboard" size={15} />
                <span>自定义键位</span>
              </button>

              <button
                type="button"
                disabled={!onOpenSaveBackup}
                onClick={() => {
                  if (!onOpenSaveBackup) return;
                  soundEngine.playClick();
                  onClose();
                  onOpenSaveBackup();
                }}
                className="px-btn justify-center !py-2 text-xs font-black disabled:cursor-not-allowed disabled:opacity-50"
              >
                <PixelUiIcon name="backup" size={15} />
                <span>云存档与同步舱</span>
              </button>
            </div>

            {/* Compact Gamepad Button Reference Strip */}
            <div className="border-2 border-[#b88246] bg-[#f7e7c5] px-3 py-2">
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-black text-[#4a260f]">
                <PixelUiIcon name="gamepad" size={14} />
                <span>手柄按键映射速查</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[11px] font-bold text-[#3b210e]">
                {GAMEPAD_QUICK_MAP.map((item) => (
                  <span
                    key={item.btn}
                    className="inline-flex items-center gap-1"
                  >
                    <kbd className="border-2 border-[#2a170b] bg-[#fff8e4] px-1.5 py-0.5 font-mono text-[10px] font-black text-[#2a170b]">
                      {item.btn}
                    </kbd>
                    <span>{item.action}</span>
                  </span>
                ))}
              </div>
            </div>
          </section>
        </div>

        {/* ==================== Footer ==================== */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t-[3px] border-[var(--px-ink)] bg-[var(--px-frame-lo)] px-4 py-2.5">
          <span className="text-[11px] font-bold text-[#f6deb4]">
            所有音画设置均实时保存 · 按 Esc 快速返回
          </span>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            className="px-btn !min-h-[32px] !px-4 text-xs font-black"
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
