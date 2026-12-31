import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ListMusic,
  Pause,
  Play,
  Repeat1,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import type { SkyMode } from './PixelCabinExterior';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { soundEngine } from '../lib/sound';
import {
  TOWN_AMBIENCE_OPTIONS,
  WORLD_BGM_CATALOG,
  worldBgmEngine,
  type JukeboxPlaybackMode,
  type TownAmbienceId,
  type WorldBgmCatalogItem,
  type WorldBgmSky,
  type WorldBgmStatus,
  type WorldBgmZone,
} from '../lib/worldBgm';

export interface TownJukeboxModalProps {
  open: boolean;
  currentSky: SkyMode;
  externalBgmBlocked?: boolean;
  onClose: () => void;
  onOpenMusicBox?: () => void;
}

interface ZoneVisualTheme {
  readonly icon: PixelUiIconName;
  readonly labelMain: string;
  readonly labelAccent: string;
  readonly labelRing: string;
  readonly badgeBg: string;
  readonly badgeText: string;
}

const AMBIENCE_ICONS: Record<TownAmbienceId, PixelUiIconName> = {
  off: 'mute',
  rain: 'rain',
  fireplace: 'sunset',
  breeze: 'spring',
  windchime: 'winter',
};

const ZONE_THEMES: Record<WorldBgmZone, ZoneVisualTheme> = {
  yard: {
    icon: 'door',
    labelMain: '#2f9e44',
    labelAccent: '#8ce99a',
    labelRing: '#1b5e20',
    badgeBg: '#dcfce7',
    badgeText: '#166534',
  },
  living: {
    icon: 'decor',
    labelMain: '#d97706',
    labelAccent: '#fde68a',
    labelRing: '#78350f',
    badgeBg: '#fef3c7',
    badgeText: '#92400e',
  },
  loft: {
    icon: 'gamepad',
    labelMain: '#6366f1',
    labelAccent: '#c7d2fe',
    labelRing: '#312e81',
    badgeBg: '#e0e7ff',
    badgeText: '#3730a3',
  },
  sunroom: {
    icon: 'star',
    labelMain: '#4f46e5',
    labelAccent: '#c7d2fe',
    labelRing: '#312e81',
    badgeBg: '#e0e7ff',
    badgeText: '#3730a3',
  },
  arcade: {
    icon: 'arcade',
    labelMain: '#ec4899',
    labelAccent: '#fde047',
    labelRing: '#831843',
    badgeBg: '#fce7f3',
    badgeText: '#9d174d',
  },
  pond: {
    icon: 'rain',
    labelMain: '#0284c7',
    labelAccent: '#bae6fd',
    labelRing: '#0c4a6e',
    badgeBg: '#e0f2fe',
    badgeText: '#075985',
  },
  farm: {
    icon: 'autumn',
    labelMain: '#ca8a04',
    labelAccent: '#fef08a',
    labelRing: '#713f12',
    badgeBg: '#fef9c3',
    badgeText: '#854d0e',
  },
  station: {
    icon: 'compass',
    labelMain: '#be123c',
    labelAccent: '#fecdd3',
    labelRing: '#881337',
    badgeBg: '#ffe4e6',
    badgeText: '#9f1239',
  },
  seaside: {
    icon: 'summer',
    labelMain: '#0284c7',
    labelAccent: '#7dd3fc',
    labelRing: '#0c4a6e',
    badgeBg: '#e0f2fe',
    badgeText: '#0369a1',
  },
  hotspring: {
    icon: 'spring',
    labelMain: '#ec4899',
    labelAccent: '#fbcfe8',
    labelRing: '#831843',
    badgeBg: '#fce7f3',
    badgeText: '#9d174d',
  },
  market: {
    icon: 'honey',
    labelMain: '#ea580c',
    labelAccent: '#fed7aa',
    labelRing: '#7c2d12',
    badgeBg: '#ffedd5',
    badgeText: '#9a3412',
  },
};

const SKY_OPTIONS: readonly {
  readonly id: WorldBgmSky;
  readonly label: string;
  readonly shortDesc: string;
}[] = [
  {
    id: 'day',
    label: '白昼',
    shortDesc: '100% 明亮原声增益 · 晴朗通透声场（仅点唱机内预览）',
  },
  {
    id: 'sunset',
    label: '黄昏',
    shortDesc: '94% 暖阳柔润增益 · 轻柔温暖声场（仅点唱机内预览）',
  },
  {
    id: 'night',
    label: '星夜',
    shortDesc: '86% 静谧增益 · 轻柔夜风底噪叠加（关闭点唱机自动恢复当前天色）',
  },
];

type TrackCategoryId = 'all' | 'cozy' | 'scenic' | 'jazz' | 'upbeat';

const ZONE_CATEGORIES: Record<WorldBgmZone, Exclude<TrackCategoryId, 'all'>> = {
  yard: 'cozy',
  living: 'cozy',
  sunroom: 'cozy',
  pond: 'scenic',
  hotspring: 'scenic',
  station: 'scenic',
  loft: 'jazz',
  market: 'jazz',
  arcade: 'upbeat',
  farm: 'upbeat',
  seaside: 'upbeat',
};

const TRACK_CATEGORY_TABS: readonly {
  readonly id: TrackCategoryId;
  readonly label: string;
  readonly icon: PixelUiIconName;
}[] = [
  { id: 'all', label: '全部', icon: 'jukebox' },
  { id: 'cozy', label: '温馨小屋', icon: 'decor' },
  { id: 'scenic', label: '静谧风景', icon: 'spring' },
  { id: 'jazz', label: '夜色爵士', icon: 'star' },
  { id: 'upbeat', label: '轻快燃曲', icon: 'arcade' },
];

const PLAYBACK_MODE_OPTIONS: readonly {
  readonly id: JukeboxPlaybackMode;
  readonly label: string;
  readonly lcdTag: string;
  readonly desc: string;
}[] = [
  {
    id: 'single',
    label: '单曲循环',
    lcdTag: 'LOOP',
    desc: '单曲循环播放当前黑胶唱片',
  },
  {
    id: 'sequence',
    label: '顺序连播',
    lcdTag: 'SEQ',
    desc: '曲终后按曲库顺序自动连播下一首',
  },
  {
    id: 'shuffle',
    label: '随心漫播',
    lcdTag: 'SHUF',
    desc: '曲终后在全镇黑胶中随机漫游切歌',
  },
];

function formatDuration(sec: number | undefined): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return '0:00';
  const total = Math.max(0, Math.floor(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function isEscapeEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target instanceof HTMLInputElement) {
    return (
      target.type !== 'range' &&
      target.type !== 'checkbox' &&
      target.type !== 'radio' &&
      target.type !== 'button'
    );
  }
  return false;
}

const CANVAS_W = 560;
const CANVAS_H = 156;
const BAR_COUNT = 16;
const LED_SEGMENTS = 12;

/** Draws a crisp pixelated filled circle without anti-aliased blur. */
function drawPixelDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  px = 2
): void {
  ctx.fillStyle = color;
  const r2 = radius * radius;
  const startY = Math.floor(-radius / px) * px;
  const endY = Math.ceil(radius / px) * px;
  for (let dy = startY; dy <= endY; dy += px) {
    const inside = r2 - dy * dy;
    if (inside < 0) continue;
    const span = Math.floor(Math.sqrt(inside) / px) * px;
    if (span >= 0) {
      ctx.fillRect(cx - span, cy + dy, span * 2 + px, px);
    }
  }
}

/** Draws a crisp pixelated ring outline. */
function drawPixelRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  color: string,
  px = 2
): void {
  ctx.fillStyle = color;
  const out2 = outerR * outerR;
  const in2 = innerR * innerR;
  const bound = Math.ceil(outerR / px) * px;
  for (let dy = -bound; dy <= bound; dy += px) {
    const dy2 = dy * dy;
    if (dy2 > out2) continue;
    const xOut = Math.floor(Math.sqrt(out2 - dy2) / px) * px;
    if (dy2 >= in2) {
      ctx.fillRect(cx - xOut, cy + dy, xOut * 2 + px, px);
    } else {
      const xIn = Math.floor(Math.sqrt(in2 - dy2) / px) * px;
      const sideW = xOut - xIn;
      if (sideW > 0) {
        ctx.fillRect(cx - xOut, cy + dy, sideW, px);
        ctx.fillRect(cx + xIn + px, cy + dy, sideW, px);
      }
    }
  }
}

/** Draws a pixelated line using stepped integer blocks. */
function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thickness: number,
  color: string
): void {
  ctx.fillStyle = color;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 2));
  const half = Math.floor(thickness / 2);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = Math.round((x0 + dx * t) / 2) * 2;
    const py = Math.round((y0 + dy * t) / 2) * 2;
    ctx.fillRect(px - half, py - half, thickness, thickness);
  }
}

export function TownJukeboxModal({
  open,
  currentSky,
  externalBgmBlocked = false,
  onClose,
  onOpenMusicBox,
}: TownJukeboxModalProps) {
  const [bgmStatus, setBgmStatus] = useState<WorldBgmStatus>(() =>
    worldBgmEngine.getStatus()
  );
  const [bgmVolume, setBgmVolume] = useState<number>(() =>
    worldBgmEngine.getVolume()
  );
  const [ambienceVolume, setAmbienceVolume] = useState<number>(() =>
    worldBgmEngine.getAmbienceVolume()
  );
  const [sfxVolume, setSfxVolume] = useState<number>(() =>
    soundEngine.getEffectiveSfxVolume()
  );
  const [sfxPreviewHint, setSfxPreviewHint] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<TrackCategoryId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [progress, setProgress] = useState<{ currentTime: number; duration: number }>(() =>
    worldBgmEngine.getPlaybackProgress()
  );
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = (ev?: MediaQueryListEvent) => {
      setReducedMotion(ev ? ev.matches : mq.matches);
    };
    sync();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    if (typeof mq.addListener === 'function') {
      mq.addListener(sync);
      return () => mq.removeListener(sync);
    }
    return undefined;
  }, []);

  const modalRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef(false);
  const categoryTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgmStatusRef = useRef<WorldBgmStatus>(bgmStatus);
  const bgmVolumeRef = useRef<number>(bgmVolume);
  const skyPreviewOverriddenRef = useRef(false);
  const currentSkyRef = useRef<SkyMode>(currentSky);
  const sfxPreviewIdxRef = useRef(0);
  const sfxHintTimerRef = useRef<number | null>(null);

  useEffect(() => {
    currentSkyRef.current = currentSky;
  }, [currentSky]);

  const restoreSkyPreviewIfNeeded = useCallback(() => {
    if (skyPreviewOverriddenRef.current) {
      skyPreviewOverriddenRef.current = false;
      worldBgmEngine.setSky(currentSkyRef.current);
    }
  }, []);

  // Persistent animation state refs across frames
  const vinylAngleRef = useRef(0);
  const vinylSpeedRef = useRef(0);
  const tonearmProgressRef = useRef(0);
  const smoothBarsRef = useRef<number[]>(new Array<number>(BAR_COUNT).fill(0));
  const peakCapsRef = useRef<number[]>(new Array<number>(BAR_COUNT).fill(0));
  const peakHoldRef = useRef<number[]>(new Array<number>(BAR_COUNT).fill(0));
  const notePhaseRef = useRef(0);
  const wakeJukeboxRafRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    bgmStatusRef.current = bgmStatus;
    bgmVolumeRef.current = bgmVolume;
    if (open && !reducedMotion) {
      wakeJukeboxRafRef.current?.();
    }
  }, [open, reducedMotion, bgmStatus, bgmVolume]);

  // Subscribe to live World BGM status changes & sync volumes when opened
  useEffect(() => {
    if (!open) {
      backdropDownRef.current = false;
      restoreSkyPreviewIfNeeded();
      if (sfxHintTimerRef.current !== null) {
        window.clearTimeout(sfxHintTimerRef.current);
        sfxHintTimerRef.current = null;
      }
      setSfxPreviewHint(null);
      return;
    }
    const syncFromEngines = () => {
      setBgmStatus(worldBgmEngine.getStatus());
      setBgmVolume(worldBgmEngine.getVolume());
      setAmbienceVolume(worldBgmEngine.getAmbienceVolume());
      setSfxVolume(soundEngine.getEffectiveSfxVolume());
      setProgress(worldBgmEngine.getPlaybackProgress());
    };
    syncFromEngines();
    const unsub = worldBgmEngine.subscribe((next) => {
      setBgmStatus(next);
      setBgmVolume(next.volume);
      setAmbienceVolume(next.ambienceVolume);
      setProgress(worldBgmEngine.getPlaybackProgress());
    });
    const onSfxChange = (ev: Event) => {
      const detail = (ev as CustomEvent<number> | undefined)?.detail;
      setSfxVolume(
        typeof detail === 'number' && Number.isFinite(detail)
          ? detail
          : soundEngine.getEffectiveSfxVolume()
      );
    };
    const handleSaveSlotChanged = () => {
      setActiveCategory('all');
      setSearchQuery('');
      restoreSkyPreviewIfNeeded();
      syncFromEngines();
    };
    const onStorage = (ev: StorageEvent) => {
      try {
        if (ev.storageArea !== window.localStorage) return;
      } catch {
        return;
      }
      if (
        ev.key === null ||
        ev.key === 'dongdong_world_bgm_v1' ||
        ev.key === 'dongdong_audio_prefs_v1' ||
        ev.key === 'dongdong_jukebox_mode_v1'
      ) {
        try {
          soundEngine.reloadPersistence();
        } catch {
          // Guard audio reload errors
        }
        try {
          worldBgmEngine.reloadPersistence();
        } catch {
          // Guard audio reload errors
        }
        syncFromEngines();
      }
    };
    window.addEventListener('dongdong:sfx-volume-changed', onSfxChange);
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    window.addEventListener('storage', onStorage);
    const progressTimer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const latest = bgmStatusRef.current;
      if (!latest.playing) return;
      setProgress(worldBgmEngine.getPlaybackProgress());
    }, 500);
    return () => {
      unsub();
      window.removeEventListener('dongdong:sfx-volume-changed', onSfxChange);
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
      window.removeEventListener('storage', onStorage);
      window.clearInterval(progressTimer);
    };
  }, [open, restoreSkyPreviewIfNeeded]);

  // Cleanup hint timer & restore any Sky Tone preview on unmount
  useEffect(() => {
    return () => {
      restoreSkyPreviewIfNeeded();
      if (sfxHintTimerRef.current !== null) {
        window.clearTimeout(sfxHintTimerRef.current);
        sfxHintTimerRef.current = null;
      }
    };
  }, [restoreSkyPreviewIfNeeded]);

  const handleClose = useCallback(() => {
    restoreSkyPreviewIfNeeded();
    soundEngine.playClick();
    onClose();
  }, [onClose, restoreSkyPreviewIfNeeded]);

  const categoryCounts = useMemo<Record<TrackCategoryId, number>>(() => {
    const counts: Record<TrackCategoryId, number> = {
      all: WORLD_BGM_CATALOG.length,
      cozy: 0,
      scenic: 0,
      jazz: 0,
      upbeat: 0,
    };
    for (const item of WORLD_BGM_CATALOG) {
      counts[ZONE_CATEGORIES[item.id]] += 1;
    }
    return counts;
  }, []);

  const filteredCatalog = useMemo<readonly WorldBgmCatalogItem[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    return WORLD_BGM_CATALOG.filter((track) => {
      if (activeCategory !== 'all' && ZONE_CATEGORIES[track.id] !== activeCategory) {
        return false;
      }
      if (!q) return true;
      const hay = `${track.title} ${track.zoneLabel} ${track.instruments} ${track.moodDesc} ${track.sourceTitle ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [activeCategory, searchQuery]);

  const activePool = useMemo<readonly WorldBgmZone[] | undefined>(() => {
    if (filteredCatalog.length > 1) {
      return filteredCatalog.map((item) => item.id);
    }
    return undefined;
  }, [filteredCatalog]);

  const isBlockedByExternalBgmOwner = useCallback(() => {
    const st = worldBgmEngine.getStatus();
    return (
      Boolean(externalBgmBlocked) ||
      worldBgmEngine.hasExternalMuteOtherThan('town_jukebox') ||
      Boolean(st.externalMuted)
    );
  }, [externalBgmBlocked]);

  const handleTogglePlayPause = useCallback(() => {
    soundEngine.playClick();
    if (isBlockedByExternalBgmOwner()) return;
    worldBgmEngine.togglePlayPause();
  }, [isBlockedByExternalBgmOwner]);

  const handlePrevTrack = useCallback(() => {
    soundEngine.playClick();
    if (isBlockedByExternalBgmOwner()) return;
    worldBgmEngine.prevTrack(activePool);
  }, [activePool, isBlockedByExternalBgmOwner]);

  const handleNextTrack = useCallback(() => {
    soundEngine.playClick();
    if (isBlockedByExternalBgmOwner()) return;
    worldBgmEngine.nextTrack(activePool);
  }, [activePool, isBlockedByExternalBgmOwner]);

  const handleSelectPlaybackMode = useCallback((mode: JukeboxPlaybackMode) => {
    soundEngine.playClick();
    worldBgmEngine.setPlaybackMode(mode);
  }, []);

  // Keyboard shortcuts: topmost-dialog & IME-safe, text-input-blur-first & Fullscreen-first Escape, Space play/pause, ArrowLeft/ArrowRight prev/next
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'Escape') {
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        if (isEscapeEditableTarget(e.target) || isEscapeEditableTarget(document.activeElement)) {
          e.preventDefault();
          e.stopPropagation();
          if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
          }
          return;
        }
        const modalEl = modalRef.current;
        if (modalEl && modalEl.getAttribute('data-px-fullscreen') === 'true') {
          e.preventDefault();
          e.stopPropagation();
          const fsBtn = modalEl.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          if (fsBtn) {
            fsBtn.click();
          } else {
            modalEl.removeAttribute('data-px-fullscreen');
            soundEngine.playClick();
            window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          }
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        handleClose();
        return;
      }

      if (e.shiftKey) return;
      if (isEditableTarget(e.target)) return;

      if (e.code === 'Space' || e.key === ' ') {
        if (
          Boolean(
            (e.target as HTMLElement | null)?.closest(
              'button, a[href], summary, [role="button"], [role="tab"]'
            )
          )
        ) {
          return;
        }
        if (e.repeat) return;
        e.preventDefault();
        handleTogglePlayPause();
        return;
      }

      if (e.key === 'ArrowLeft') {
        if (e.repeat) return;
        e.preventDefault();
        handlePrevTrack();
        return;
      }

      if (e.key === 'ArrowRight') {
        if (e.repeat) return;
        e.preventDefault();
        handleNextTrack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, handleClose, handleTogglePlayPause, handlePrevTrack, handleNextTrack]);

  const activeCatalogItem = useMemo<WorldBgmCatalogItem>(() => {
    const zoneId = bgmStatus.zone ?? bgmStatus.lockedZone ?? 'yard';
    return (
      WORLD_BGM_CATALOG.find((item) => item.id === zoneId) ?? WORLD_BGM_CATALOG[0]
    );
  }, [bgmStatus.zone, bgmStatus.lockedZone]);

  const activeAmbienceOption = useMemo(() => {
    return (
      TOWN_AMBIENCE_OPTIONS.find((opt) => opt.id === bgmStatus.ambience) ??
      TOWN_AMBIENCE_OPTIONS[0]
    );
  }, [bgmStatus.ambience]);

  // Render a single frame of the Pixel Vinyl Turntable + 16-Bar Visualizer Canvas
  const renderJukeboxFrame = useCallback(
    (now: number, dt: number, isStaticReduced: boolean) => {
      const canvas = canvasRef.current;
      if (!canvas || canvas.width <= 0 || canvas.height <= 0) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const status = bgmStatusRef.current;
      const vol = bgmVolumeRef.current;
      const isPaused = Boolean((status as { paused?: boolean }).paused);
      const isSpinning =
        status.playing &&
        !(status.muted || isPaused) &&
        !status.externalMuted &&
        vol > 0.001;
      const activeZone: WorldBgmZone = status.zone ?? status.lockedZone ?? 'yard';
      const theme = ZONE_THEMES[activeZone];
      const trackMeta =
        WORLD_BGM_CATALOG.find((t) => t.id === activeZone) ?? WORLD_BGM_CATALOG[0];
      const activeBpm = status.bpm ?? trackMeta.bpm;

      if (isStaticReduced) {
        // Resting vinyl platter, resting tonearm, resting equalizer bars (no 60fps motion)
        vinylAngleRef.current = 0;
        vinylSpeedRef.current = 0;
        tonearmProgressRef.current = 0;
        smoothBarsRef.current.fill(0);
        peakCapsRef.current.fill(0);
        peakHoldRef.current.fill(0);
      } else {
        // Smooth platter inertia & brass tonearm sweep
        const targetSpeed = isSpinning ? 1.85 : 0;
        vinylSpeedRef.current += (targetSpeed - vinylSpeedRef.current) * Math.min(1, dt * 4.5);
        vinylAngleRef.current = (vinylAngleRef.current + vinylSpeedRef.current * dt) % (Math.PI * 2);

        const targetArm = isSpinning ? 1 : 0;
        tonearmProgressRef.current +=
          (targetArm - tonearmProgressRef.current) * Math.min(1, dt * 5.2);

        if (isSpinning) {
          notePhaseRef.current += dt * (activeBpm / 60);
        }

        // Compute 16 visualizer bars from live Web Audio AnalyserNode + gentle floor pulse
        const liveBars = worldBgmEngine.getVisualizerBars(BAR_COUNT);
        const tSec = now * 0.001;
        const beatHz = activeBpm / 60;
        let liveEnergySum = 0;
        for (let i = 0; i < BAR_COUNT; i++) {
          liveEnergySum += liveBars[i];
        }

        for (let i = 0; i < BAR_COUNT; i++) {
          let target = 0;
          if (isSpinning) {
            const liveVal = liveBars[i];
            // Subtle musical wave keeps the meter lively during soft rests or warm-up
            const harmonic =
              0.22 +
              0.16 * Math.sin(tSec * beatHz * Math.PI + i * 0.55) +
              0.12 * Math.cos(tSec * beatHz * 1.5 + i * 0.92);
            const arch = 1 - Math.abs((i - 6.5) / 10.5) * 0.42;
            const fallback = Math.max(0.08, harmonic * arch * (0.45 + vol * 0.55));
            target =
              liveEnergySum > 0.25
                ? Math.min(1, Math.max(liveVal * 1.15, fallback * 0.58))
                : Math.min(1, fallback);
          }

          const prev = smoothBarsRef.current[i];
          const riseRate = target > prev ? 18 : 7.5;
          const nextVal = prev + (target - prev) * Math.min(1, dt * riseRate);
          smoothBarsRef.current[i] = nextVal;

          if (nextVal >= peakCapsRef.current[i]) {
            peakCapsRef.current[i] = nextVal;
            peakHoldRef.current[i] = 0.42;
          } else if (peakHoldRef.current[i] > 0) {
            peakHoldRef.current[i] -= dt;
          } else {
            peakCapsRef.current[i] = Math.max(0, peakCapsRef.current[i] - dt * 0.85);
          }
        }
      }

      // ---- Render Crisp Pixel Scene ----
      ctx.imageSmoothingEnabled = false;

      // 1. Dark Mahogany & Walnut Cabinet Backdrop
      ctx.fillStyle = '#241108';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Horizontal pixel wood grain bands
      ctx.fillStyle = '#2d160b';
      for (let y = 4; y < CANVAS_H; y += 10) {
        ctx.fillRect(4, y, CANVAS_W - 8, 4);
      }

      // Outer brushed-brass inner trim border
      ctx.fillStyle = '#8c5828';
      ctx.fillRect(0, 0, CANVAS_W, 4);
      ctx.fillRect(0, CANVAS_H - 4, CANVAS_W, 4);
      ctx.fillRect(0, 0, 4, CANVAS_H);
      ctx.fillRect(CANVAS_W - 4, 0, 4, CANVAS_H);

      ctx.fillStyle = '#d99b38';
      ctx.fillRect(4, 4, CANVAS_W - 8, 2);
      ctx.fillRect(4, CANVAS_H - 6, CANVAS_W - 8, 2);

      // Vertical brass divider between Turntable Platter & Tube Amplifier
      const splitX = 186;
      ctx.fillStyle = '#5c3114';
      ctx.fillRect(splitX, 6, 4, CANVAS_H - 12);
      ctx.fillStyle = '#c88a2e';
      ctx.fillRect(splitX + 1, 8, 2, CANVAS_H - 16);

      // 2. Left Bay: Spinning Pixel Vinyl Turntable
      const cx = 86;
      const cy = 78;

      // Recessed turntable deck mat
      ctx.fillStyle = '#1b0d06';
      ctx.fillRect(10, 10, splitX - 16, CANVAS_H - 20);
      ctx.fillStyle = '#472512';
      ctx.fillRect(10, 10, splitX - 16, 2);
      ctx.fillRect(10, CANVAS_H - 12, splitX - 16, 2);

      // Brass platter rim
      drawPixelDisc(ctx, cx, cy, 58, '#784819', 2);
      drawPixelDisc(ctx, cx, cy, 56, '#d99b38', 2);
      // Vinyl body
      drawPixelDisc(ctx, cx, cy, 52, '#141316', 2);
      drawPixelRing(ctx, cx, cy, 48, 46, '#232128', 2);
      drawPixelRing(ctx, cx, cy, 40, 38, '#1f1d24', 2);
      drawPixelRing(ctx, cx, cy, 32, 30, '#27242e', 2);

      // Rotating pixel vinyl sheen arcs & groove markers
      const ang = vinylAngleRef.current;
      for (let k = 0; k < 2; k++) {
        const baseA = ang + k * Math.PI;
        for (let r = 28; r <= 46; r += 6) {
          for (let step = -2; step <= 2; step++) {
            const a = baseA + step * 0.14;
            const sx = Math.round((cx + Math.cos(a) * r) / 2) * 2;
            const sy = Math.round((cy + Math.sin(a) * r) / 2) * 2;
            ctx.fillStyle = step === 0 ? '#575366' : '#3a3645';
            ctx.fillRect(sx, sy, 2, 2);
          }
        }
      }

      // Zone-themed colored vinyl center label
      drawPixelDisc(ctx, cx, cy, 22, theme.labelRing, 2);
      drawPixelDisc(ctx, cx, cy, 20, theme.labelMain, 2);
      drawPixelRing(ctx, cx, cy, 16, 14, theme.labelAccent, 2);

      // Spinning pixel label emblem dots so rotation is vividly legible
      for (let d = 0; d < 4; d++) {
        const a = ang + (d * Math.PI) / 2;
        const dx = Math.round((cx + Math.cos(a) * 10) / 2) * 2;
        const dy = Math.round((cy + Math.sin(a) * 10) / 2) * 2;
        ctx.fillStyle = d === 0 ? '#fffbeb' : theme.labelAccent;
        ctx.fillRect(dx - 1, dy - 1, 4, 4);
      }

      // Brass spindle pin
      drawPixelDisc(ctx, cx, cy, 4, '#f59e0b', 2);
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(cx - 2, cy - 2, 2, 2);

      // Turntable speed strobe LED (bottom-left)
      const strobeOn = isSpinning && (isStaticReduced || Math.sin(now * 0.012) > -0.3);
      ctx.fillStyle = '#3b1d0d';
      ctx.fillRect(16, CANVAS_H - 26, 22, 10);
      ctx.fillStyle = strobeOn ? '#fbbf24' : '#78350f';
      ctx.fillRect(18, CANVAS_H - 24, 6, 6);
      ctx.fillStyle = isSpinning ? '#4ade80' : '#ef4444';
      ctx.fillRect(28, CANVAS_H - 24, 6, 6);

      // Articulated Brass Tonearm (pivot at top-right of platter bay)
      const pivotX = 160;
      const pivotY = 30;
      drawPixelDisc(ctx, pivotX, pivotY, 10, '#6e4016', 2);
      drawPixelDisc(ctx, pivotX, pivotY, 8, '#d99b38', 2);
      drawPixelDisc(ctx, pivotX, pivotY, 4, '#fef08a', 2);

      // Tonearm angle sweeps from resting cradle (~1.58 rad) onto record (~2.16 rad)
      const armT = tonearmProgressRef.current;
      const armAngle = 1.56 + armT * 0.54;
      const elbowX = pivotX + Math.cos(armAngle) * 58;
      const elbowY = pivotY + Math.sin(armAngle) * 58;
      const headAngle = armAngle + 0.34;
      const headX = elbowX + Math.cos(headAngle) * 20;
      const headY = elbowY + Math.sin(headAngle) * 20;

      // Subtle dark contact line offset (no blur)
      drawPixelLine(ctx, pivotX + 2, pivotY + 4, elbowX + 2, elbowY + 4, 4, '#120804');
      drawPixelLine(ctx, pivotX, pivotY, elbowX, elbowY, 4, '#eab308');
      drawPixelLine(ctx, pivotX, pivotY - 1, elbowX, elbowY - 1, 2, '#fef08a');
      drawPixelLine(ctx, elbowX, elbowY, headX, headY, 6, '#92400e');
      drawPixelLine(ctx, elbowX, elbowY, headX, headY, 2, '#fde047');

      // Ruby stylus indicator dot
      const hx = Math.round(headX / 2) * 2;
      const hy = Math.round(headY / 2) * 2;
      ctx.fillStyle = isSpinning ? '#fb7185' : '#78350f';
      ctx.fillRect(hx - 2, hy - 2, 4, 4);

      // Tiny rising pixel musical notes when spinning
      if (isSpinning && !isStaticReduced) {
        for (let n = 0; n < 3; n++) {
          const p = (notePhaseRef.current * 0.45 + n * 0.33) % 1;
          const nx = Math.round((hx - 6 - p * 18 + Math.sin(p * 6 + n) * 4) / 2) * 2;
          const ny = Math.round((hy - 6 - p * 38) / 2) * 2;
          if (ny > 14) {
            ctx.fillStyle = p < 0.7 ? '#fde047' : '#f59e0b';
            ctx.fillRect(nx, ny + 4, 4, 4);
            ctx.fillRect(nx + 2, ny - 2, 2, 6);
            ctx.fillRect(nx + 4, ny - 2, 4, 2);
          }
        }
      }

      // 3. Right Bay: Brass Vacuum-Tube Amp & 16-Bar Live Pixel Visualizer
      const ampX = splitX + 12;
      const ampW = CANVAS_W - ampX - 12;

      // Top Tube-Amp Status Strip + Dual Glowing Vacuum Tubes
      ctx.fillStyle = '#1b0d06';
      ctx.fillRect(ampX, 10, ampW, 34);
      ctx.fillStyle = '#5c3114';
      ctx.fillRect(ampX, 10, ampW, 2);
      ctx.fillRect(ampX, 42, ampW, 2);

      // Dual Retro Vacuum Tubes (top-right inside amp header)
      const filamentPulse = isSpinning
        ? isStaticReduced
          ? 0.9
          : 0.8 + 0.2 * Math.sin(now * 0.008)
        : 0.2;
      for (let tIdx = 0; tIdx < 2; tIdx++) {
        const tx = ampX + ampW - 56 + tIdx * 26;
        const ty = 14;
        // Brass tube socket
        ctx.fillStyle = '#a16207';
        ctx.fillRect(tx, ty + 20, 16, 6);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(tx + 2, ty + 20, 12, 2);
        // Glass dome
        ctx.fillStyle = '#3b2418';
        ctx.fillRect(tx + 2, ty + 2, 12, 18);
        ctx.fillRect(tx + 4, ty, 8, 2);
        // Warm glowing filament core (pure pixel rectangles)
        ctx.fillStyle = isSpinning
          ? filamentPulse > 0.88
            ? '#fef08a'
            : '#fbbf24'
          : '#57270e';
        ctx.fillRect(tx + 6, ty + 6, 4, 12);
        ctx.fillStyle = isSpinning ? '#f97316' : '#3a1a0a';
        ctx.fillRect(tx + 4, ty + 10, 2, 8);
        ctx.fillRect(tx + 10, ty + 10, 2, 8);
        // Crisp glass pixel highlight
        ctx.fillStyle = '#a8a29e';
        ctx.fillRect(tx + 4, ty + 4, 2, 6);
      }

      // LCD Track Readout on top-left of amp strip (pure pixel glyph + crisp ASCII)
      const ledX = ampX + 10;
      if (isSpinning) {
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(ledX, 16, 2, 8);
        ctx.fillRect(ledX + 2, 17, 2, 6);
        ctx.fillRect(ledX + 4, 18, 2, 4);
        ctx.fillRect(ledX + 6, 19, 2, 2);
      } else if (status.muted) {
        ctx.fillStyle = '#fb7185';
        ctx.fillRect(ledX, 16, 8, 8);
      } else {
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(ledX, 16, 3, 8);
        ctx.fillRect(ledX + 5, 16, 3, 8);
      }

      ctx.fillStyle = isSpinning ? '#fde68a' : '#a8845c';
      ctx.font = 'bold 12px monospace';
      const modeOpt =
        PLAYBACK_MODE_OPTIONS.find((m) => m.id === status.playbackMode) ??
        PLAYBACK_MODE_OPTIONS[0];
      ctx.fillText(
        isSpinning
          ? `HI-FI · ${modeOpt.lcdTag}`
          : status.muted
            ? 'MUTED'
            : status.externalMuted
              ? 'EXT AUDIO'
              : isPaused
                ? 'PAUSED'
                : 'STANDBY',
        ampX + 22,
        24
      );
      ctx.fillStyle = '#d6b484';
      ctx.font = '11px monospace';
      const bpmStr = `${activeBpm} BPM  ·  VOL ${Math.round(vol * 100)}%`;
      ctx.fillText(bpmStr, ampX + 10, 38);

      // Recessed Obsidian 16-Bar LED Visualizer Bay
      const vizX = ampX;
      const vizY = 50;
      const vizW = ampW;
      const vizH = 94;

      ctx.fillStyle = '#120a06';
      ctx.fillRect(vizX, vizY, vizW, vizH);
      ctx.fillStyle = '#6b3e1b';
      ctx.fillRect(vizX, vizY, vizW, 2);
      ctx.fillRect(vizX, vizY + vizH - 2, vizW, 2);
      ctx.fillRect(vizX, vizY, 2, vizH);
      ctx.fillRect(vizX + vizW - 2, vizY, 2, vizH);

      // Subtle horizontal dB scale ticks
      ctx.fillStyle = '#23140c';
      for (let row = 0; row < 4; row++) {
        const gy = vizY + 14 + row * 16;
        ctx.fillRect(vizX + 6, gy, vizW - 12, 1);
      }

      // Draw 16 Crisp Segmented Pixel Bars
      const padX = 12;
      const innerW = vizW - padX * 2;
      const slotW = Math.floor(innerW / BAR_COUNT);
      const barW = Math.max(10, slotW - 5);
      const totalBarsW = slotW * BAR_COUNT - (slotW - barW);
      const startX = vizX + Math.floor((vizW - totalBarsW) / 2);

      const segH = 4;
      const segGap = 2;
      const baseY = vizY + vizH - 18;

      for (let i = 0; i < BAR_COUNT; i++) {
        const bx = startX + i * slotW;
        const level = smoothBarsRef.current[i];
        const litSegs = Math.round(level * LED_SEGMENTS);
        const peakSeg = Math.min(
          LED_SEGMENTS - 1,
          Math.floor(peakCapsRef.current[i] * LED_SEGMENTS)
        );

        for (let s = 0; s < LED_SEGMENTS; s++) {
          const sy = baseY - s * (segH + segGap);
          const isLit = s < litSegs;

          if (isLit) {
            if (s >= 9) {
              ctx.fillStyle = '#fb7185'; // Warm coral top peak
            } else if (s >= 5) {
              ctx.fillStyle = '#fbbf24'; // Honey gold mid
            } else {
              ctx.fillStyle = '#4ade80'; // Cozy emerald low
            }
          } else {
            ctx.fillStyle = '#261710'; // Unlit LED cell
          }
          ctx.fillRect(bx, sy, barW, segH);

          // Crisp 2px inner highlight pip on lit LED blocks
          if (isLit) {
            ctx.fillStyle = s >= 9 ? '#ffe4e6' : s >= 5 ? '#fef9c3' : '#bbf7d0';
            ctx.fillRect(bx + 2, sy, 2, 2);
          }
        }

        // Peak-hold pixel cap
        if (peakCapsRef.current[i] > 0.04) {
          const py = baseY - peakSeg * (segH + segGap);
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(bx, py, barW, 2);
        }
      }

      // Frequency Scale Legend along bottom of LED bay
      ctx.fillStyle = '#8b6a46';
      ctx.font = '10px monospace';
      const freqTicks = ['60Hz', '250Hz', '1kHz', '4kHz', '12kHz'];
      for (let f = 0; f < freqTicks.length; f++) {
        const fx = startX + Math.round((f / (freqTicks.length - 1)) * (totalBarsW - 28));
        ctx.fillText(freqTicks[f], fx, vizY + vizH - 5);
      }
    },
    []
  );

  // Continuous 60fps animation loop only when reduced-motion is NOT active; stops automatically once settled while idle or occluded
  useEffect(() => {
    if (!open || reducedMotion) return;
    let mounted = true;
    let inTick = false;
    let rafId = 0;
    let lastTs = performance.now();
    let occluded = isElementOccludedByBlockingDialog(modalRef.current);

    const drawFrame = (now: number) => {
      rafId = 0;
      if (!mounted || occluded || (typeof document !== 'undefined' && document.hidden)) {
        return;
      }
      inTick = true;
      try {
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
        lastTs = now;
        renderJukeboxFrame(now, dt, false);

        const status = bgmStatusRef.current;
        const vol = bgmVolumeRef.current;
        const isPaused = Boolean((status as { paused?: boolean }).paused);
        const isSpinning =
          status.playing &&
          !(status.muted || isPaused) &&
          !status.externalMuted &&
          vol > 0.001;
        const isSettledIdle =
          !isSpinning &&
          vinylSpeedRef.current < 0.002 &&
          tonearmProgressRef.current < 0.002 &&
          smoothBarsRef.current.every((v) => v < 0.002) &&
          peakCapsRef.current.every((v) => v < 0.002);

        if (
          mounted &&
          !occluded &&
          !isSettledIdle &&
          !(typeof document !== 'undefined' && document.hidden) &&
          rafId === 0
        ) {
          rafId = window.requestAnimationFrame(drawFrame);
        }
      } finally {
        inTick = false;
      }
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const startLoop = () => {
      if (!mounted || inTick || occluded || rafId !== 0) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      lastTs = performance.now();
      rafId = window.requestAnimationFrame(drawFrame);
    };

    wakeJukeboxRafRef.current = startLoop;

    const onVisibilityChange = () => {
      if (!mounted) return;
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const unsubDialogs = subscribeVisibleDialogs(() => {
      if (!mounted) return;
      const nextOccluded = isElementOccludedByBlockingDialog(modalRef.current);
      if (nextOccluded === occluded) return;
      occluded = nextOccluded;
      if (occluded) {
        stopLoop();
      } else {
        startLoop();
      }
    });

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }

    startLoop();

    return () => {
      mounted = false;
      wakeJukeboxRafRef.current = null;
      unsubDialogs();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      stopLoop();
    };
  }, [open, reducedMotion, renderJukeboxFrame]);

  // Single crisp static frame on open / state changes when reduced-motion IS active
  useEffect(() => {
    if (!open || !reducedMotion) return;
    bgmStatusRef.current = bgmStatus;
    bgmVolumeRef.current = bgmVolume;
    renderJukeboxFrame(performance.now(), 0, true);
  }, [open, reducedMotion, bgmStatus, bgmVolume, renderJukeboxFrame]);

  const handleToggleMute = () => {
    if (bgmStatus.muted || bgmVolume <= 0.001) {
      if (bgmVolume <= 0.001) {
        setBgmVolume(0.52);
        worldBgmEngine.setVolume(0.52);
      }
      if (bgmStatus.muted) {
        worldBgmEngine.setMuted(false);
      }
      if (worldBgmEngine.isPaused()) {
        worldBgmEngine.resume();
      }
      worldBgmEngine.unlock();
    } else {
      worldBgmEngine.setMuted(true);
    }
    soundEngine.playClick();
  };

  const handleBgmVolumeChange = (nextVal: number) => {
    const clamped = Math.max(0, Math.min(1, nextVal));
    if (clamped <= 0.001) {
      // Mute cleanly without wiping previous non-zero volume so unmuting restores it
      worldBgmEngine.setMuted(true);
      return;
    }
    setBgmVolume(clamped);
    worldBgmEngine.setVolume(clamped);
    if (bgmStatus.muted) {
      worldBgmEngine.setMuted(false);
    }
    if (worldBgmEngine.isPaused()) {
      worldBgmEngine.resume();
    }
    worldBgmEngine.unlock();
  };

  const handleSfxVolumeChange = (nextVal: number) => {
    const clamped = Math.max(0, Math.min(1, nextVal));
    if (clamped <= 0.001) {
      // Mute cleanly without wiping saved sfxVolume so unmuting restores the previous non-zero volume
      soundEngine.setSfxMuted(true);
      setSfxVolume(soundEngine.getEffectiveSfxVolume());
      return;
    }
    soundEngine.setSfxVolume(clamped);
    if (soundEngine.isSfxMuted()) {
      soundEngine.setSfxMuted(false);
    }
    setSfxVolume(soundEngine.getEffectiveSfxVolume());
  };

  const handleSelectAmbience = (id: TownAmbienceId) => {
    soundEngine.playClick();
    if (id !== 'off' && ambienceVolume <= 0.001) {
      setAmbienceVolume(0.45);
      worldBgmEngine.setAmbienceVolume(0.45);
    }
    worldBgmEngine.setAmbience(id);
    if (id !== 'off' && !worldBgmEngine.getStatus().muted) {
      worldBgmEngine.unlock();
    }
  };

  const handleAmbienceVolumeChange = (nextVal: number) => {
    const clamped = Math.max(0, Math.min(1, nextVal));
    setAmbienceVolume(clamped);
    worldBgmEngine.setAmbienceVolume(clamped);
    if (clamped > 0.001 && bgmStatus.ambience !== 'off' && !worldBgmEngine.getStatus().muted) {
      worldBgmEngine.unlock();
    }
  };

  const handlePreviewSfx = () => {
    if (soundEngine.isSfxMuted() && soundEngine.getSfxVolume() > 0.001) {
      soundEngine.setSfxMuted(false);
      setSfxVolume(soundEngine.getEffectiveSfxVolume());
    }
    if (soundEngine.getEffectiveSfxVolume() <= 0.001) {
      setSfxPreviewHint('当前音效为 0%');
    } else {
      const idx = sfxPreviewIdxRef.current % 3;
      sfxPreviewIdxRef.current += 1;
      if (idx === 0) {
        soundEngine.playSecretUnlock();
        setSfxPreviewHint('叮咚·解锁音');
      } else if (idx === 1) {
        soundEngine.playDoorOpen();
        setSfxPreviewHint('门铃·欢迎音');
      } else {
        soundEngine.playCatMeow();
        setSfxPreviewHint('喵呜·互动音');
      }
    }

    if (sfxHintTimerRef.current !== null) {
      window.clearTimeout(sfxHintTimerRef.current);
    }
    sfxHintTimerRef.current = window.setTimeout(() => {
      setSfxPreviewHint(null);
      sfxHintTimerRef.current = null;
    }, 1800);
  };

  const handleSelectTrack = (track: WorldBgmCatalogItem) => {
    soundEngine.playClick();
    if (isBlockedByExternalBgmOwner()) return;
    if (bgmStatus.muted) {
      worldBgmEngine.setMuted(false);
    }
    if (worldBgmEngine.isPaused()) {
      worldBgmEngine.resume();
    }
    if (bgmVolume <= 0.001) {
      setBgmVolume(0.52);
      worldBgmEngine.setVolume(0.52);
    }
    worldBgmEngine.lockZone(track.id);
    worldBgmEngine.unlock();
  };

  const handleUnlockAutoSwitch = () => {
    soundEngine.playClick();
    if (isBlockedByExternalBgmOwner()) return;
    worldBgmEngine.unlock();
    worldBgmEngine.lockZone(null);
  };

  const handleSelectSkyTone = (sky: WorldBgmSky) => {
    soundEngine.playClick();
    worldBgmEngine.unlock();
    skyPreviewOverriddenRef.current = sky !== currentSkyRef.current;
    worldBgmEngine.setSky(sky);
  };

  const handleOpenMusicBoxWorkshop = () => {
    restoreSkyPreviewIfNeeded();
    soundEngine.playClick();
    onClose();
    onOpenMusicBox?.();
  };

  if (!open) return null;

  const isLocked = bgmStatus.lockedZone !== null;
  const lockedTrack = isLocked
    ? WORLD_BGM_CATALOG.find((t) => t.id === bgmStatus.lockedZone) ?? null
    : null;
  const activeTheme = ZONE_THEMES[activeCatalogItem.id];
  const activeModeMeta =
    PLAYBACK_MODE_OPTIONS.find((m) => m.id === bgmStatus.playbackMode) ??
    PLAYBACK_MODE_OPTIONS[0];
  const isMutedOrSilent = bgmStatus.muted || bgmVolume <= 0.001;
  const isExternalMuted = Boolean(bgmStatus.externalMuted);
  const isPaused = Boolean((bgmStatus as { paused?: boolean }).paused);
  const isAudiblyPlaying =
    bgmStatus.playing &&
    !(bgmStatus.muted || isPaused) &&
    !isExternalMuted &&
    bgmVolume > 0.001;
  const currentTrackTitle = `《${bgmStatus.title}》`;

  return (
    <div
      data-px-theme="cabin"
      className="safe-modal-pad [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))] fixed inset-0 z-50 flex items-center justify-center bg-black/60"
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
          handleClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label="全局音量调音台与小镇黑胶点唱机"
    >
      <div
        ref={modalRef}
        className="px-modal w-full max-w-[56rem] max-h-[94dvh] [@media(max-height:480px)]:h-full [@media(max-height:480px)]:max-h-full select-none"
      >
        {/* ==================== Retro Oak & Brass Header (Strictly Single-Line) ==================== */}
        <div className="px-modal-head flex-nowrap gap-2 !px-3.5 !py-2 [@media(max-height:480px)]:!px-2.5 [@media(max-height:480px)]:!py-1">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[var(--px-btn-bg)]">
              <PixelUiIcon name="jukebox" size={18} />
            </div>

            <div className="flex min-w-0 flex-1 items-center gap-2">
              <h2 className="shrink-0 whitespace-nowrap text-sm font-black tracking-wide text-[#fef3c7] sm:text-base">
                黑胶点唱机
              </h2>
              <span
                title={currentTrackTitle}
                className="px-plate hidden min-w-0 max-w-[min(100%,520px)] truncate !py-0.5 text-xs sm:inline-flex"
              >
                <PixelUiIcon name={activeTheme.icon} size={13} className="shrink-0" />
                <span className="truncate">{currentTrackTitle}</span>
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              data-bgm-mute-toggle="true"
              aria-label={
                isMutedOrSilent
                  ? '取消静音'
                  : isExternalMuted
                    ? '外部场景音频接管中，点击静音背景音乐'
                    : isPaused || !bgmStatus.playing
                      ? '继续播放背景音乐'
                      : '静音背景音乐'
              }
              onClick={
                !isMutedOrSilent && !isExternalMuted && (isPaused || !bgmStatus.playing)
                  ? handleTogglePlayPause
                  : handleToggleMute
              }
              className="px-btn !text-xs"
              style={
                isMutedOrSilent
                  ? {
                      backgroundColor: '#b91c1c',
                      backgroundImage:
                        'linear-gradient(180deg, #dc2626 0%, #dc2626 56%, #991b1b 56%, #991b1b 100%)',
                      color: '#fff1f2',
                    }
                  : isExternalMuted
                    ? {
                        backgroundColor: '#4338ca',
                        backgroundImage:
                          'linear-gradient(180deg, #4f46e5 0%, #4f46e5 56%, #3730a3 56%, #3730a3 100%)',
                        color: '#eef2ff',
                      }
                    : isPaused || !bgmStatus.playing
                      ? {
                          backgroundColor: '#b45309',
                          backgroundImage:
                            'linear-gradient(180deg, #d97706 0%, #d97706 56%, #92400e 56%, #92400e 100%)',
                          color: '#fffbeb',
                        }
                      : {
                          backgroundColor: '#15803d',
                          backgroundImage:
                            'linear-gradient(180deg, #22c55e 0%, #22c55e 56%, #15803d 56%, #15803d 100%)',
                          color: '#f0fdf4',
                        }
              }
              title={
                isMutedOrSilent
                  ? '取消静音'
                  : isExternalMuted
                    ? '外部场景音频接管中，点击静音背景音乐'
                    : isPaused || !bgmStatus.playing
                      ? '继续播放背景音乐'
                      : '静音背景音乐'
              }
            >
              {isMutedOrSilent ? (
                <>
                  <PixelUiIcon name="mute" size={15} />
                  <span>已静音</span>
                </>
              ) : isExternalMuted ? (
                <>
                  <PixelUiIcon name="music" size={15} />
                  <span>外音接管</span>
                </>
              ) : isPaused || !bgmStatus.playing ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  <span>已暂停</span>
                </>
              ) : (
                <>
                  <PixelUiIcon name="volume" size={15} />
                  <span>播放中</span>
                </>
              )}
            </button>

            <div className="px-win-controls">
              <button
                type="button"
                onClick={handleClose}
                className="px-close"
                aria-label="关闭黑胶点唱机"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* ==================== Scrollable Body ==================== */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3 sm:px-4 py-2 space-y-2 [[data-px-fullscreen=true]_&]:lg:px-6 [[data-px-fullscreen=true]_&]:lg:py-4 [[data-px-fullscreen=true]_&]:lg:space-y-3.5 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1.5 [@media(max-height:480px)_and_(min-width:520px)]:grid [@media(max-height:480px)_and_(min-width:520px)_and_(max-width:639px)]:grid-cols-[minmax(0,248px)_minmax(0,1fr)] [@media(max-height:480px)_and_(min-width:640px)]:grid-cols-[minmax(0,300px)_minmax(0,1fr)] [@media(max-height:480px)_and_(min-width:520px)]:gap-2.5 [@media(max-height:480px)_and_(min-width:520px)]:space-y-0 [@media(max-height:480px)_and_(min-width:520px)]:overflow-hidden">
          {/* Left Column (on short landscape <=480px & >=520px wide): Turntable + Transport + 3 Stacked Volume Sliders */}
          <div className="min-w-0 space-y-2 [[data-px-fullscreen=true]_&]:lg:space-y-3.5 [@media(max-height:480px)]:space-y-1.5 [@media(max-height:480px)_and_(min-width:520px)]:overflow-y-auto [@media(max-height:480px)_and_(min-width:520px)]:min-h-0 [@media(max-height:480px)_and_(min-width:520px)]:pr-1">
          {/* 1. Spinning Pixel Vinyl Record + Integrated Transport & Playback Mode Deck */}
          <div className="overflow-hidden border-[3px] border-[var(--px-ink)] bg-[#241108] p-1.5 sm:p-2 [@media(max-height:480px)]:p-1 shadow-[3px_3px_0_rgba(10,6,4,0.36)]">
            <canvas
              ref={canvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              className="mx-auto block h-auto w-full max-w-[540px] [@media(min-height:381px)_and_(max-height:480px)]:max-h-[84px] [@media(max-height:380px)]:max-h-[64px] [@media(max-height:480px)]:w-auto [@media(max-height:480px)]:max-w-full [[data-px-fullscreen=true]_&]:max-w-[760px]"
              style={{ imageRendering: 'pixelated' }}
              aria-label="旋转像素黑胶唱片与16段实时音频频谱"
            />

            {/* Integrated Brass Transport & Playback Mode Strip */}
            <div className="mt-1.5 [@media(max-height:480px)]:mt-0.5 flex flex-wrap items-center justify-between gap-2 [@media(max-height:480px)]:gap-1 border-t-2 border-[#5c3114] bg-[#1a0c06] px-2.5 py-1.5 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0.5">
              {/* Left: Prev / Play-Pause / Next + Progress */}
              <div className="flex min-w-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePrevTrack}
                  className="px-btn px-btn-icon !h-7 !w-7 !min-w-[28px] [@media(max-height:460px)]:!h-6 [@media(max-height:460px)]:!w-6 [@media(max-height:460px)]:!min-h-[24px] [@media(max-height:460px)]:!min-w-[24px]"
                  title="上一曲 (←)"
                  aria-label="上一曲"
                >
                  <SkipBack className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleTogglePlayPause}
                  className="px-btn px-btn-accent !min-h-[28px] !px-2.5 !py-0.5 text-xs [@media(max-height:460px)]:!min-h-[24px] [@media(max-height:460px)]:!px-2 [@media(max-height:460px)]:!py-0 [@media(max-height:460px)]:text-[11px]"
                  title={isAudiblyPlaying ? '暂停播放 (Space)' : '继续播放 (Space)'}
                  aria-label="播放背景音乐"
                  aria-pressed={isAudiblyPlaying}
                >
                  {isAudiblyPlaying ? (
                    <Pause className="h-3.5 w-3.5" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  <span>{isAudiblyPlaying ? '暂停' : '播放'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleNextTrack}
                  className="px-btn px-btn-icon !h-7 !w-7 !min-w-[28px] [@media(max-height:460px)]:!h-6 [@media(max-height:460px)]:!w-6 [@media(max-height:460px)]:!min-h-[24px] [@media(max-height:460px)]:!min-w-[24px]"
                  title="下一曲 (→)"
                  aria-label="下一曲"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                </button>

                <span className="px-plate ml-1 !py-0.5 text-[11px] font-mono tabular-nums text-[#fde68a] [@media(max-height:460px)]:ml-0.5 [@media(max-height:460px)]:!px-1.5 [@media(max-height:460px)]:!py-0 [@media(max-height:460px)]:text-[10px]">
                  {formatDuration(progress.currentTime)} /{' '}
                  {formatDuration(
                    progress.duration || bgmStatus.durationSec || activeCatalogItem.durationSec
                  )}
                </span>

                <span className="hidden xl:inline-flex items-center gap-1 text-[10.5px] font-bold text-[#c9a87c] ml-1">
                  <span>Space 播停 · ←/→ 切歌</span>
                </span>
              </div>

              {/* Right: Playback Mode Selector (单曲循环 / 顺序连播 / 随心漫播) */}
              <div
                className="flex flex-wrap items-center gap-1"
                role="group"
                aria-label="播放模式切换"
              >
                {PLAYBACK_MODE_OPTIONS.map((opt) => {
                  const active = bgmStatus.playbackMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-active={active ? 'true' : 'false'}
                      aria-pressed={active}
                      onClick={() => handleSelectPlaybackMode(opt.id)}
                      title={opt.desc}
                      className="px-tab !px-2 !py-1 text-[11px] [@media(max-height:460px)]:!min-h-[24px] [@media(max-height:460px)]:!px-1.5 [@media(max-height:460px)]:!py-0.5 [@media(max-height:460px)]:text-[10px]"
                    >
                      {opt.id === 'single' ? (
                        <Repeat1 className="h-3.5 w-3.5 shrink-0" />
                      ) : opt.id === 'sequence' ? (
                        <ListMusic className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <Shuffle className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 2. Triple Mixer Sliders (BGM + SFX + Cozy Ambience) */}
          <div className="grid grid-cols-1 sm:[@media(min-height:481px)]:grid-cols-3 gap-2 [@media(max-height:480px)]:gap-1.5">
            {/* BGM Volume Mixer */}
            <div className="px-card p-2 sm:p-2.5 [@media(max-height:480px)]:p-1.5 flex flex-col justify-between gap-1.5 [@media(max-height:480px)]:gap-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-black text-[var(--px-fg)] min-w-0">
                  <PixelUiIcon name="music" size={15} />
                  <span className="truncate">场景 BGM 音量</span>
                </div>
                <span className="px-badge">
                  {bgmStatus.muted ? '静音' : `${Math.round(bgmVolume * 100)}%`}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-bgm-mute-toggle="true"
                  onClick={handleToggleMute}
                  className="px-btn px-btn-icon shrink-0"
                  title={isMutedOrSilent ? '开启 BGM' : '静音 BGM'}
                  aria-label="静音背景音乐"
                  aria-pressed={isMutedOrSilent}
                >
                  {isMutedOrSilent ? (
                    <PixelUiIcon name="mute" size={15} />
                  ) : (
                    <PixelUiIcon name="volume" size={15} />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={bgmStatus.muted ? 0 : Math.round(bgmVolume * 100)}
                  onChange={(e) => handleBgmVolumeChange(Number(e.target.value) / 100)}
                  className="px-range flex-1 min-w-0"
                  aria-label="场景 BGM 音量滑块"
                />
              </div>

              <div className="flex items-center justify-between text-[10.5px] font-bold text-[var(--px-muted)]">
                <span className="[@media(max-height:480px)]:hidden">默认 75% · 自动记忆</span>
                <button
                  type="button"
                  onClick={() => handleBgmVolumeChange(0.75)}
                  className="underline hover:text-[var(--px-fg)] cursor-pointer shrink-0 [@media(max-height:480px)]:ml-auto"
                >
                  重置 75%
                </button>
              </div>
            </div>

            {/* SFX Volume Mixer */}
            <div className="px-card p-2 sm:p-2.5 [@media(max-height:480px)]:p-1.5 flex flex-col justify-between gap-1.5 [@media(max-height:480px)]:gap-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-black text-[var(--px-fg)] min-w-0">
                  <PixelUiIcon name="volume" size={15} />
                  <span className="truncate">互动音效 SFX</span>
                </div>
                <span className="px-badge">
                  {sfxVolume <= 0.001 ? '静音' : `${Math.round(sfxVolume * 100)}%`}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(sfxVolume * 100)}
                  onChange={(e) => handleSfxVolumeChange(Number(e.target.value) / 100)}
                  className="px-range flex-1 min-w-0"
                  aria-label="互动音效 SFX 音量滑块"
                />
                <button
                  type="button"
                  onClick={handlePreviewSfx}
                  className="px-btn px-btn-accent !min-h-[26px] !px-2 !py-0.5 text-[11px] shrink-0"
                >
                  <PixelUiIcon name="volume" size={13} />
                  <span>试听</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-1 text-[10.5px] font-bold text-[var(--px-muted)]">
                <span className="truncate [@media(max-height:480px)]:hidden">
                  {sfxPreviewHint ?? '按键、门铃与互动生效'}
                </span>
                <button
                  type="button"
                  onClick={() => handleSfxVolumeChange(0.8)}
                  className="underline hover:text-[var(--px-fg)] cursor-pointer shrink-0 [@media(max-height:480px)]:ml-auto"
                >
                  重置 80%
                </button>
              </div>
            </div>

            {/* Cozy Ambience Volume Mixer */}
            <div className="px-card p-2 sm:p-2.5 [@media(max-height:480px)]:p-1.5 flex flex-col justify-between gap-1.5 [@media(max-height:480px)]:gap-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-black text-[var(--px-fg)] min-w-0">
                  <PixelUiIcon name="musicbox" size={15} />
                  <span className="truncate">氛围白噪音</span>
                </div>
                <span className="px-badge">
                  {bgmStatus.ambience === 'off'
                    ? '关闭'
                    : bgmStatus.muted
                      ? `静音 · ${Math.round(ambienceVolume * 100)}%`
                      : ambienceVolume <= 0.001
                        ? '静音'
                        : `${Math.round(ambienceVolume * 100)}%`}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(ambienceVolume * 100)}
                  onChange={(e) => handleAmbienceVolumeChange(Number(e.target.value) / 100)}
                  className={`px-range flex-1 min-w-0 ${bgmStatus.muted ? 'opacity-60' : ''}`}
                  aria-label="氛围白噪音音量滑块"
                />
              </div>

              <div className="flex items-center justify-between gap-1 text-[10.5px] font-bold text-[var(--px-muted)]">
                <span className="inline-flex min-w-0 items-center gap-1 truncate [@media(max-height:480px)]:hidden">
                  <PixelUiIcon name={AMBIENCE_ICONS[activeAmbienceOption.id]} size={13} />
                  <span className="truncate">{activeAmbienceOption.label}</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleAmbienceVolumeChange(0.45)}
                  className="underline hover:text-[var(--px-fg)] cursor-pointer shrink-0 [@media(max-height:480px)]:ml-auto"
                >
                  重置 45%
                </button>
              </div>
            </div>
          </div>
          </div>

          {/* Right Column (on short landscape <=480px & >=520px wide): Ambience/Sky + 11-Track Catalog */}
          <div className="min-w-0 space-y-2 [[data-px-fullscreen=true]_&]:lg:space-y-3.5 [@media(max-height:480px)]:space-y-1.5 [@media(max-height:480px)_and_(min-width:520px)]:flex [@media(max-height:480px)_and_(min-width:520px)]:flex-col [@media(max-height:480px)_and_(min-width:520px)]:gap-1.5 [@media(max-height:480px)_and_(min-width:520px)]:space-y-0 [@media(max-height:480px)_and_(min-width:520px)]:overflow-y-auto [@media(max-height:480px)_and_(min-width:520px)]:min-h-0 [@media(max-height:480px)_and_(min-width:520px)]:pr-1">
          {/* 2.5 Compact 2-Column Acoustic Bar (Ambience Presets + Sky Tone Filter) */}
          <div className="grid grid-cols-1 sm:[@media(min-height:481px)]:grid-cols-12 gap-2">
            {/* Cozy Ambient Soundscape Mixer Layer Preset Bar */}
            <div className="px-card p-2 sm:p-2.5 flex flex-col justify-between gap-1.5 sm:[@media(min-height:481px)]:col-span-7 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-black text-[var(--px-fg)]">
                  <PixelUiIcon name="musicbox" size={15} />
                  <span>氛围混音层</span>
                </span>
                <span
                  className={`px-badge ${
                    bgmStatus.ambience === 'off'
                      ? '!bg-[#fef3c7] !text-[#5c2c0e]'
                      : '!bg-[#dcfce7] !text-[#14532d]'
                  }`}
                >
                  {bgmStatus.ambience === 'off' ? (
                    '纯净原声'
                  ) : (
                    <>
                      <PixelUiIcon name={AMBIENCE_ICONS[activeAmbienceOption.id]} size={12} />
                      <span>{activeAmbienceOption.label}</span>
                    </>
                  )}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {TOWN_AMBIENCE_OPTIONS.map((opt) => {
                  const active = bgmStatus.ambience === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-active={active ? 'true' : 'false'}
                      onClick={() => handleSelectAmbience(opt.id)}
                      aria-pressed={active}
                      title={opt.desc}
                      className="px-tab !px-2 !py-1 text-[11px]"
                    >
                      <PixelUiIcon name={AMBIENCE_ICONS[opt.id]} size={12} />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sky Tone Acoustic Preview Bar */}
            <div className="px-card p-2 sm:p-2.5 flex flex-col justify-between gap-1.5 sm:[@media(min-height:481px)]:col-span-5 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="text-xs font-black text-[var(--px-fg)] flex items-center gap-1.5">
                  <PixelUiIcon name="sun" size={15} />
                  <span>天色声学滤镜</span>
                </div>
                <span className="px-badge !bg-[#fef3c7] !text-[#5c2c0e]">
                  真空管调色
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {SKY_OPTIONS.map((opt) => {
                  const active = bgmStatus.sky === opt.id;
                  const isWorldSky = currentSky === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      data-active={active ? 'true' : 'false'}
                      onClick={() => handleSelectSkyTone(opt.id)}
                      className="px-tab !px-2 !py-1 text-[11px]"
                      title={opt.shortDesc}
                    >
                      {opt.id === 'day' ? (
                        <PixelUiIcon name="sun" size={13} />
                      ) : opt.id === 'sunset' ? (
                        <PixelUiIcon name="sunset" size={13} />
                      ) : (
                        <PixelUiIcon name="star" size={13} />
                      )}
                      <span>{opt.label}</span>
                      {isWorldSky && (
                        <span
                          className={`px-1 text-[10px] font-black border border-[var(--px-ink)] ${
                            active
                              ? 'bg-[#462410] text-[#fde59c]'
                              : 'bg-[#fae094] text-[#381e0c]'
                          }`}
                        >
                          当前
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 4. Full Town Vinyl Catalog with Genre Category Filter & Search */}
          <div className="space-y-2 [@media(max-height:480px)_and_(min-width:520px)]:order-first">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <h3 className="inline-flex items-center gap-1.5 text-sm font-black text-[var(--px-fg)]">
                  <PixelUiIcon name="jukebox" size={16} />
                  <span>全镇黑胶曲库 ({filteredCatalog.length}/{WORLD_BGM_CATALOG.length})</span>
                </h3>
                {isLocked && lockedTrack ? (
                  <span
                    title={`已锁定：${lockedTrack.title}`}
                    className="px-badge !bg-[#b45309] !text-[#fef3c7] max-w-full sm:max-w-[440px] truncate"
                  >
                    <PixelUiIcon name="lock" size={12} />
                    <span className="truncate">已锁定：{lockedTrack.title}</span>
                  </span>
                ) : (
                  <span className="px-badge !bg-[#dcfce7] !text-[#14532d]">
                    <PixelUiIcon name="map" size={12} />
                    <span>随地图自动切换</span>
                  </span>
                )}
              </div>

              {isLocked && (
                <button
                  type="button"
                  onClick={handleUnlockAutoSwitch}
                  className="px-btn !min-h-[26px] !px-2.5 !py-0.5 text-[11px]"
                >
                  <PixelUiIcon name="unlock" size={13} />
                  <span>恢复随地图切换</span>
                </button>
              )}
            </div>

            {/* Category Filter Tabs + Compact Search Input */}
            <div className="px-card p-2 flex flex-wrap items-center justify-between gap-2">
              <div
                className="flex flex-wrap items-center gap-1"
                role="tablist"
                aria-label="曲风分类筛选"
                onKeyDown={(e) => {
                  if (
                    e.defaultPrevented ||
                    e.nativeEvent.isComposing ||
                    e.keyCode === 229 ||
                    e.altKey ||
                    e.ctrlKey ||
                    e.metaKey
                  ) {
                    return;
                  }
                  const focusedIdx = categoryTabRefs.current.findIndex((btn) => btn === e.target);
                  const curIdx =
                    focusedIdx >= 0
                      ? focusedIdx
                      : TRACK_CATEGORY_TABS.findIndex((cat) => cat.id === activeCategory);
                  if (curIdx < 0) return;
                  let nextIdx: number | null = null;
                  if (e.key === 'ArrowRight') {
                    nextIdx = (curIdx + 1) % TRACK_CATEGORY_TABS.length;
                  } else if (e.key === 'ArrowLeft') {
                    nextIdx =
                      (curIdx - 1 + TRACK_CATEGORY_TABS.length) % TRACK_CATEGORY_TABS.length;
                  } else if (e.key === 'Home') {
                    nextIdx = 0;
                  } else if (e.key === 'End') {
                    nextIdx = TRACK_CATEGORY_TABS.length - 1;
                  }
                  if (nextIdx === null) return;
                  e.preventDefault();
                  e.stopPropagation();
                  const nextCat = TRACK_CATEGORY_TABS[nextIdx];
                  if (!nextCat) return;
                  soundEngine.playClick();
                  setActiveCategory(nextCat.id);
                  categoryTabRefs.current[nextIdx]?.focus({ preventScroll: true });
                }}
              >
                {TRACK_CATEGORY_TABS.map((cat, idx) => {
                  const active = activeCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      id={`jukebox-tab-${cat.id}`}
                      ref={(el) => {
                        categoryTabRefs.current[idx] = el;
                      }}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-controls="jukebox-catalog-tabpanel"
                      tabIndex={active ? 0 : -1}
                      data-active={active ? 'true' : 'false'}
                      onClick={() => {
                        soundEngine.playClick();
                        setActiveCategory(cat.id);
                      }}
                      className="px-tab !px-2 !py-1 text-[11px]"
                    >
                      <PixelUiIcon name={cat.icon} size={12} />
                      <span>{cat.label}</span>
                      <span className="opacity-80 tabular-nums text-[10px]">
                        {categoryCounts[cat.id]}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="relative flex items-center w-full sm:w-52 [@media(max-height:480px)_and_(min-width:520px)]:w-40 shrink-0">
                <Search className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-[#754a26]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜索曲目..."
                  aria-label="搜索曲目"
                  className="w-full border-2 border-[var(--px-ink)] bg-[#fffaf0] pl-7 pr-7 py-1 text-xs font-bold text-[#3b210e] placeholder:text-[#9c7852] focus:outline-none focus:bg-white shadow-[inset_0_2px_0_rgba(42,23,11,0.14)]"
                />
                {searchQuery.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setSearchQuery('');
                    }}
                    aria-label="清空搜索"
                    title="清空搜索"
                    className="absolute right-1.5 flex h-4 w-4 items-center justify-center border border-[var(--px-ink)] bg-[#f6e6c4] text-[#3b210e] hover:bg-[#fde68a] cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            <div
              role="tabpanel"
              id="jukebox-catalog-tabpanel"
              aria-labelledby={`jukebox-tab-${activeCategory}`}
            >
            {filteredCatalog.length === 0 ? (
              <div className="px-card p-5 flex flex-col items-center justify-center gap-2 text-center">
                <div className="text-xs font-black text-[var(--px-fg)]">
                  没有找到匹配「{searchQuery.trim()}」的黑胶唱片
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setActiveCategory('all');
                    setSearchQuery('');
                  }}
                  className="px-btn px-btn-accent text-xs"
                >
                  重置曲风与搜索筛选
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 [[data-px-fullscreen=true]_&]:xl:grid-cols-4 gap-2">
                {filteredCatalog.map((track) => {
                  const theme = ZONE_THEMES[track.id];
                  const isTrackLocked = bgmStatus.lockedZone === track.id;
                  const isTrackPlaying = bgmStatus.zone === track.id;

                  return (
                    <button
                      key={track.id}
                      type="button"
                      aria-pressed={isTrackLocked || isTrackPlaying}
                      onClick={() => handleSelectTrack(track)}
                      className={`px-card group text-left p-2.5 transition-transform duration-75 hover:-translate-y-0.5 cursor-pointer flex flex-col justify-between gap-1.5 min-w-0 ${
                        isTrackLocked
                          ? '!bg-[#4a210f] !text-[#fef3c7] !shadow-[inset_0_0_0_2px_#f59e0b,3px_3px_0_rgba(10,6,4,0.45)]'
                          : isTrackPlaying
                            ? '!bg-[#fef3c7] !text-[#3b210e] !shadow-[inset_0_0_0_2px_#d97706,3px_3px_0_rgba(10,6,4,0.36)]'
                            : 'hover:!bg-[#fffbeb]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {/* Mini Pixel Vinyl Sleeve Emblem */}
                            <span
                              className="w-6 h-6 flex items-center justify-center border-2 shrink-0 text-[11px]"
                              style={{
                                backgroundColor: '#18181b',
                                borderColor: theme.labelMain,
                              }}
                            >
                              <span
                                className="w-3 h-3 block border border-black/40"
                                style={{ backgroundColor: theme.labelAccent }}
                              />
                            </span>
                            <span
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-[var(--px-ink)] text-[10px] font-black truncate"
                              style={
                                isTrackLocked
                                  ? {
                                      backgroundColor: '#2a120a',
                                      color: '#fde68a',
                                    }
                                  : {
                                      backgroundColor: theme.badgeBg,
                                      color: theme.badgeText,
                                    }
                              }
                            >
                              <PixelUiIcon name={theme.icon} size={12} />
                              <span className="truncate">{track.zoneLabel}</span>
                            </span>
                          </div>

                          <span
                            className={`text-[10px] font-black tabular-nums px-1.5 py-0.5 border border-[var(--px-ink)] shrink-0 ${
                              isTrackLocked
                                ? 'bg-[#2a120a] text-[#fde68a]'
                                : 'bg-[#f6e6c4] text-[#5c2c0e]'
                            }`}
                          >
                            {track.bpm} BPM
                          </span>
                        </div>

                        <div
                          className={`mt-1.5 text-[13px] font-black leading-snug truncate ${
                            isTrackLocked ? 'text-[#fef3c7]' : 'text-[#3b210e]'
                          }`}
                          title={track.title}
                        >
                          {track.title}
                        </div>

                        <div
                          className={`text-[11px] font-bold mt-0.5 truncate ${
                            isTrackLocked ? 'text-[#fcd34d]' : 'text-[#8c4a1c]'
                          }`}
                        >
                          {track.instruments}
                        </div>

                        <p
                          className={`text-[10.5px] leading-relaxed mt-1 line-clamp-2 ${
                            isTrackLocked ? 'text-[#f3d9b1]' : 'text-[#754a26]'
                          }`}
                        >
                          {track.moodDesc}
                        </p>
                      </div>

                      <div className="pt-1 border-t-2 border-dashed border-current/20 flex items-center justify-between text-[10.5px] font-black">
                        {isTrackLocked ? (
                          <span className="inline-flex items-center gap-1 text-[#fde047]">
                            <PixelUiIcon name="lock" size={12} />
                            <span>已锁定此曲目</span>
                          </span>
                        ) : isTrackPlaying ? (
                          <span className="inline-flex items-center gap-1 text-[#15803d]">
                            <PixelUiIcon name="play" size={12} />
                            <span>当前场景原声</span>
                          </span>
                        ) : (
                          <span className="text-[#8c4a1c] group-hover:text-[#3b210e]">
                            点击试听并锁定
                          </span>
                        )}
                        <span className="opacity-75 tabular-nums">
                          {formatDuration(track.durationSec ?? 120)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
            </div>
          </div>
          </div>
        </div>

        {/* ==================== Compact Footer Bar ==================== */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-[var(--px-ink)] bg-[var(--px-head-bg)] px-3.5 py-1.5 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1 text-[var(--px-head-fg)] sm:px-4">
          <div className="flex min-w-0 items-center gap-1.5 text-xs font-bold">
            <PixelUiIcon name="music" size={14} />
            <span className="truncate">
              {activeModeMeta.label} · {isLocked ? '全镇已锁定播放列表' : '点击黑胶试听并锁定'}
            </span>
          </div>

          {onOpenMusicBox && (
            <button
              type="button"
              onClick={handleOpenMusicBoxWorkshop}
              className="px-btn px-btn-accent !min-h-[28px] text-xs shrink-0"
            >
              <PixelUiIcon name="musicbox" size={14} />
              <span>八音盒作曲工坊</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
