import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import titleKeyArtUrl from '../assets/scenes/furry_town_title_keyart.webp';
import { drawWorldCharacter, drawWorldPet } from '../lib/pixelRenderer';
import {
  SPECIES_OPTIONS,
  type CharacterConfig,
  type PetConfig,
} from '../lib/character';
import type { SkyMode } from './PixelCabinExterior';
import {
  cycleTownSeason,
  getTownSeasonMeta,
  loadTownSeason,
  type TownSeason,
} from '../lib/townSeason';
import { getTownHoneyCoins } from '../lib/townEconomy';
import { worldBgmEngine } from '../lib/worldBgm';
import { soundEngine } from '../lib/sound';
import { EDITION } from '../lib/editionConfig';
import {
  loadWebGL2Prefs,
  saveWebGL2Prefs,
  type WebGL2CrtLevel,
} from '../lib/webgl2/webgl2Config';
import {
  createNewSaveInSlot,
  deleteSaveSlot,
  duplicateSaveSlot,
  ensureSlotsInitialized,
  getActiveSlotId,
  listSaveSlots,
  switchToSaveSlot,
  type SaveSlotId,
  type SaveSlotSummary,
} from '../lib/saveSlotManager';
import {
  getSteamBridgeStatus,
  isAppFullscreen,
  pullSteamCloudBackup,
  pushSteamCloudBackup,
  quitDesktopGame,
  subscribeDesktopFullscreenChange,
  toggleAppFullscreen,
  type SteamBridgeStatus,
} from '../lib/steamBridge';
import {
  getConnectedGamepadName,
  subscribeGamepadConnection,
  subscribeGamepadFrame,
} from '../lib/gamepadEngine';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

export interface FurryTownTitleScreenProps {
  character: CharacterConfig;
  pet: PetConfig;
  skyMode: SkyMode;
  onCycleSky: () => void;
  onStartGame: (openStudioAfter?: boolean) => void;
  onOpenBackup: () => void;
  onSaveSlotChanged?: () => void;
}

interface TitleParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  color: string;
}

function createSeasonalParticles(season: TownSeason): TitleParticle[] {
  const palette =
    season === 'spring'
      ? ['#fbcfe8', '#f9a8d4', '#fff1f2']
      : season === 'summer'
      ? ['#fef08a', '#fde047', '#bbf7d0']
      : season === 'autumn'
      ? ['#fb923c', '#f97316', '#facc15']
      : ['#ffffff', '#e0f2fe', '#bae6fd'];

  const list: TitleParticle[] = [];
  for (let i = 0; i < 30; i++) {
    list.push({
      x: (i * 29.7) % 640,
      y: (i * 19.3) % 360,
      vx: season === 'summer' ? (i % 2 === 0 ? 0.12 : -0.1) : -0.22 - (i % 3) * 0.08,
      vy: season === 'summer' ? -0.14 - (i % 3) * 0.05 : 0.24 + (i % 4) * 0.09,
      size: i % 3 === 0 ? 3 : 2,
      phase: i * 0.85,
      color: palette[i % palette.length],
    });
  }
  return list;
}

function getSpeciesLabel(speciesId: string): string {
  const found = SPECIES_OPTIONS.find((opt) => opt.id === speciesId);
  return found ? found.label : speciesId || '小镇旅人';
}

function formatSlotTimestamp(ts: number): string {
  if (!ts || !Number.isFinite(ts)) return '尚未记录';
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function SlotPortraitCanvas({
  character,
  pet,
}: {
  character?: CharacterConfig;
  pet?: PetConfig;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const draw = (now: number) => {
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, 64, 44);

      // Cozy pixel meadow backdrop strip
      ctx.fillStyle = '#d7ecfa';
      ctx.fillRect(0, 0, 64, 28);
      ctx.fillStyle = '#97c976';
      ctx.fillRect(0, 28, 64, 16);
      ctx.fillStyle = '#7bb05b';
      ctx.fillRect(0, 28, 64, 2);

      if (pet) {
        drawWorldPet(ctx, 18, 39, pet, 'right', 'idle', now);
      }
      if (character) {
        drawWorldCharacter(ctx, pet ? 43 : 32, 39, character, 'right', false, now, false);
      }
      raf = window.requestAnimationFrame(draw);
    };

    raf = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(raf);
  }, [character, pet]);

  return (
    <canvas
      ref={ref}
      width={128}
      height={88}
      className="pixel-art h-[66px] w-[96px] shrink-0 border-2 border-[#2a170b] bg-[#d7ecfa]"
    />
  );
}

export function FurryTownTitleScreen({
  character,
  pet,
  skyMode,
  onCycleSky,
  onStartGame,
  onOpenBackup,
  onSaveSlotChanged,
}: FurryTownTitleScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keyArtRef = useRef<HTMLImageElement | null>(null);

  const [season, setSeason] = useState<TownSeason>(() => loadTownSeason());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [saveSlotsOpen, setSaveSlotsOpen] = useState(false);
  const [focusedIdx, setFocusedIdx] = useState(0);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [entering, setEntering] = useState(false);

  // Save slots state (3 independent localStorage slots)
  const [slots, setSlots] = useState<[SaveSlotSummary, SaveSlotSummary, SaveSlotSummary]>(() => {
    ensureSlotsInitialized();
    return listSaveSlots();
  });
  const [activeSlotId, setActiveSlotId] = useState<SaveSlotId>(() => getActiveSlotId());
  const [confirmDeleteSlot, setConfirmDeleteSlot] = useState<SaveSlotId | null>(null);
  const [newSlotNames, setNewSlotNames] = useState<Record<SaveSlotId, string>>({
    1: '',
    2: '',
    3: '',
  });

  // Audio / Video / Steam settings state
  const [muted, setMuted] = useState<boolean>(() => worldBgmEngine.getStatus().muted);
  const [bgmVolume, setBgmVolume] = useState<number>(() => worldBgmEngine.getStatus().volume);
  const [sfxVolume, setSfxVolume] = useState<number>(() => soundEngine.getSfxVolume());
  const [crtLevel, setCrtLevel] = useState<WebGL2CrtLevel>(
    () => loadWebGL2Prefs().crtLevel ?? 'off'
  );
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => isAppFullscreen());
  const [steamStatus, setSteamStatus] = useState<SteamBridgeStatus>(() => getSteamBridgeStatus());
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudPulling, setCloudPulling] = useState(false);
  const [gamepadName, setGamepadName] = useState<string | null>(() => getConnectedGamepadName());

  const showToast = useCallback((msg: string) => {
    setStatusToast(msg);
  }, []);

  useEffect(() => {
    if (!statusToast) return;
    const t = window.setTimeout(() => setStatusToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [statusToast]);

  const refreshSlots = useCallback(() => {
    ensureSlotsInitialized();
    setSlots(listSaveSlots());
    setActiveSlotId(getActiveSlotId());
  }, []);

  // Keep fullscreen state in sync if toggled by OS / F11 / Esc / Electron native events
  useEffect(() => {
    return subscribeDesktopFullscreenChange((fs) => {
      setIsFullscreen(fs);
      setSteamStatus(getSteamBridgeStatus());
    });
  }, []);

  // Track gamepad connection for bottom indicator pill
  useEffect(() => {
    return subscribeGamepadConnection((info) => {
      setGamepadName(info.connected ? info.padName : null);
    });
  }, []);

  const activeSlot = slots[activeSlotId - 1];
  const usedSlotsCount = useMemo(() => slots.filter((s) => !s.empty).length, [slots]);
  const firstEmptySlotId = useMemo<SaveSlotId | null>(() => {
    const empty = slots.find((s) => s.empty);
    return empty ? empty.slotId : null;
  }, [slots]);

  const hasActiveSave = !activeSlot.empty;
  const displayCharName = hasActiveSave
    ? activeSlot.charName
    : character.nickname?.trim() || '东东';
  const displayHoneyCoins = hasActiveSave ? activeSlot.honeyCoins : getTownHoneyCoins();
  const seasonMeta = getTownSeasonMeta(season);

  // Preload bespoke 16:9 Furry Town Panoramic Key Art
  useEffect(() => {
    const img = new Image();
    img.src = titleKeyArtUrl;
    img.onload = () => {
      keyArtRef.current = img;
    };
  }, []);

  // Live 60fps Panoramic Key-Art Compositor (640x360 logical x2 = 1280x720, zero blur!)
  // Draws key art + sky/season grading + moving viaduct steam train + chimney/onsen steam +
  // seasonal particles + live foreground protagonist & companion!
  useEffect(() => {
    const particles = createSeasonalParticles(season);
    let raf = 0;
    let lastTs = 0;

    const render = (now: number) => {
      const dt = lastTs > 0 ? Math.min(0.05, Math.max(0, (now - lastTs) / 1000)) : 1 / 60;
      lastTs = now;
      const step = dt * 60;
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(2, 0, 0, 2, 0, 0);
          ctx.imageSmoothingEnabled = false;

          // 1. Key-art panoramic town vista
          const img = keyArtRef.current;
          if (img && img.complete && img.naturalWidth > 0) {
            ctx.drawImage(img, 0, 0, 640, 360);
          } else {
            ctx.fillStyle = '#3875a8';
            ctx.fillRect(0, 0, 640, 360);
          }

          // 2. Sky-mode atmospheric tint + twinkling night stars & warm lantern glow
          if (skyMode === 'sunset') {
            ctx.fillStyle = 'rgba(217, 70, 50, 0.16)';
            ctx.fillRect(0, 0, 640, 360);
          } else if (skyMode === 'night') {
            ctx.fillStyle = 'rgba(12, 18, 46, 0.44)';
            ctx.fillRect(0, 0, 640, 360);
            // Crisp twinkling pixel stars in upper sky negative space
            for (let i = 0; i < 26; i++) {
              const sx = Math.floor((i * 53 + 17) % 620) + 10;
              const sy = Math.floor((i * 29 + 9) % 118) + 8;
              const blink = Math.sin(now * 0.003 + i * 1.7) > 0.15;
              if (blink) {
                ctx.fillStyle = i % 3 === 0 ? '#fef08a' : '#e0f2fe';
                ctx.fillRect(sx, sy, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
              }
            }
          }

          // 3. Animated Pixel Steam Train chugging across the stone viaduct bridge!
          // Bridge rail line runs cleanly from (352, 206) down-right to (598, 248)
          const cycle = ((now * 0.022) % 340) / 340;
          const t = cycle;
          const trainX = 342 + t * 265;
          const trainY = 204 + t * 44;
          if (trainX > 346 && trainX < 596) {
            ctx.save();
            // 3 linked pixel carriages + locomotive along viaduct slope
            for (let c = 2; c >= 0; c--) {
              const cx = Math.round(trainX - c * 15);
              const cy = Math.round(trainY - c * 2.5);
              if (cx < 344 || cx > 596) continue;
              // Dark ink outline + vintage crimson/gold pixel carriage
              ctx.fillStyle = '#2a170b';
              ctx.fillRect(cx - 1, cy - 6, 13, 7);
              ctx.fillStyle = c === 0 ? '#991b1b' : '#b45309';
              ctx.fillRect(cx, cy - 5, 11, 5);
              // Lit warm windows
              ctx.fillStyle = '#fef08a';
              ctx.fillRect(cx + 2, cy - 4, 2, 2);
              ctx.fillRect(cx + 6, cy - 4, 2, 2);
              // Locomotive smokestack + puffing steam
              if (c === 0) {
                ctx.fillStyle = '#2a170b';
                ctx.fillRect(cx + 8, cy - 8, 3, 3);
                const puffShift = Math.floor((now / 150) % 4);
                ctx.fillStyle = 'rgba(255,250,240,0.82)';
                ctx.fillRect(cx + 6 - puffShift * 3, cy - 11 - puffShift, 3, 2);
                ctx.fillRect(cx + 2 - puffShift * 4, cy - 13 - puffShift, 2, 2);
              }
            }
            ctx.restore();
          }

          // 4. Lighthouse warm rotating beacon beam & cottage chimney smoke wisps
          const beaconOn = Math.sin(now * 0.0028) > -0.1;
          if (beaconOn) {
            ctx.fillStyle =
              skyMode === 'night' ? 'rgba(254, 240, 138, 0.52)' : 'rgba(254, 240, 138, 0.28)';
            ctx.fillRect(121, 165, 6, 4);
            ctx.fillStyle = 'rgba(254, 240, 138, 0.16)';
            ctx.fillRect(127, 164, 18, 5);
          }

          // Cottage chimney & hot spring gentle steam puffs
          for (let i = 0; i < 3; i++) {
            const p = ((now * 0.015 + i * 11) % 33) / 33;
            const alpha = Math.max(0, 0.65 * (1 - p));
            ctx.fillStyle = `rgba(255, 250, 240, ${alpha.toFixed(2)})`;
            // Cottage chimney around (298, 214)
            ctx.fillRect(
              Math.round(298 + Math.sin(p * 4 + i) * 4 + p * 8),
              Math.round(212 - p * 22),
              p > 0.5 ? 4 : 3,
              2
            );
            // Hot spring bathhouse steam around (452, 248) & (506, 252)
            ctx.fillRect(
              Math.round(452 + Math.sin(p * 5 + i) * 3),
              Math.round(248 - p * 18),
              4,
              2
            );
            ctx.fillRect(
              Math.round(506 + Math.cos(p * 4 + i) * 3),
              Math.round(252 - p * 16),
              3,
              2
            );
          }

          // 5. Seasonal floating pixel particles (sakura / fireflies / maple / snow)
          for (const pt of particles) {
            pt.x += (pt.vx + Math.sin(now * 0.0018 + pt.phase) * 0.14) * step;
            pt.y += pt.vy * step;
            if (pt.x < -6) pt.x = 644;
            if (pt.x > 646) pt.x = -4;
            if (pt.y > 364) pt.y = -4;
            if (pt.y < -6) pt.y = 362;
            const alpha =
              season === 'summer'
                ? 0.45 + 0.55 * Math.abs(Math.sin(now * 0.004 + pt.phase))
                : 0.85;
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.fillStyle = pt.color;
            ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
            ctx.restore();
          }

          // 6. Live foreground protagonist & companion standing on the cobblestone garden overlook!
          drawWorldPet(ctx, 118, 336, pet, 'right', 'idle', now);
          drawWorldCharacter(ctx, 160, 334, character, 'right', false, now, false);
        }
      }
      raf = window.requestAnimationFrame(render);
    };
    raf = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(raf);
  }, [character, pet, skyMode, season]);

  const handleBegin = useCallback(
    (openStudioAfter: boolean) => {
      if (entering) return;
      if (activeSlot.empty) {
        createNewSaveInSlot(activeSlotId);
        refreshSlots();
        onSaveSlotChanged?.();
      }
      setEntering(true);
      soundEngine.playSecretUnlock();
      worldBgmEngine.unlock();
      window.setTimeout(() => {
        onStartGame(openStudioAfter);
      }, 220);
    },
    [entering, activeSlot.empty, activeSlotId, refreshSlots, onSaveSlotChanged, onStartGame]
  );

  const handleEnterSlot = useCallback(
    (slotId: SaveSlotId) => {
      if (entering) return;
      soundEngine.playSecretUnlock();
      worldBgmEngine.unlock();
      switchToSaveSlot(slotId);
      refreshSlots();
      onSaveSlotChanged?.();
      setSaveSlotsOpen(false);
      setConfirmDeleteSlot(null);
      setEntering(true);
      window.setTimeout(() => {
        onStartGame(false);
      }, 220);
    },
    [entering, refreshSlots, onSaveSlotChanged, onStartGame]
  );

  const handleCreateSlot = useCallback(
    (slotId: SaveSlotId) => {
      soundEngine.playSecretUnlock();
      const draft = newSlotNames[slotId]?.trim() || undefined;
      createNewSaveInSlot(slotId, draft);
      setNewSlotNames((prev) => ({ ...prev, [slotId]: '' }));
      setConfirmDeleteSlot(null);
      refreshSlots();
      onSaveSlotChanged?.();
      showToast(`已在 存档 ${slotId} 创建新冒险，点击「进入此档」即可出发`);
    },
    [newSlotNames, refreshSlots, onSaveSlotChanged, showToast]
  );

  const handleDuplicateSlot = useCallback(
    (fromSlot: SaveSlotId) => {
      if (!firstEmptySlotId) return;
      soundEngine.playClick();
      const copied = duplicateSaveSlot(fromSlot, firstEmptySlotId);
      if (copied) {
        refreshSlots();
        onSaveSlotChanged?.();
        showToast(`已将 存档 ${fromSlot} 复制到 存档 ${firstEmptySlotId}`);
      }
    },
    [firstEmptySlotId, refreshSlots, onSaveSlotChanged, showToast]
  );

  const handleConfirmDeleteSlot = useCallback(
    (slotId: SaveSlotId) => {
      soundEngine.playClick();
      deleteSaveSlot(slotId);
      setConfirmDeleteSlot(null);
      refreshSlots();
      onSaveSlotChanged?.();
      showToast(`已清空 存档 ${slotId}`);
    },
    [refreshSlots, onSaveSlotChanged, showToast]
  );

  const menuActions = useMemo(() => {
    const items: Array<{
      id: string;
      icon: PixelUiIconName;
      label: string;
      sub?: string;
      run: () => void;
    }> = [
      {
        id: 'continue',
        icon: 'play',
        label: hasActiveSave ? `继续冒险 · 存档 ${activeSlotId}` : `开始新冒险 · 存档 ${activeSlotId}`,
        sub: hasActiveSave ? `${displayCharName} · ${displayHoneyCoins}` : '踏入福瑞小镇',
        run: () => handleBegin(false),
      },
      {
        id: 'slots',
        icon: 'save',
        label: '选择存档槽位',
        sub: `(${usedSlotsCount}/3 已用)`,
        run: () => {
          soundEngine.playClick();
          refreshSlots();
          setConfirmDeleteSlot(null);
          setSaveSlotsOpen(true);
        },
      },
      {
        id: 'studio',
        icon: 'dressup',
        label: '角色与造型工坊',
        sub: '种族与服饰定制',
        run: () => handleBegin(true),
      },
      {
        id: 'settings',
        icon: 'settings',
        label: '画面与音频设置',
        sub: `CRT: ${crtLevel === 'classic' ? '经典' : crtLevel === 'subtle' ? '轻度' : '关闭'}`,
        run: () => {
          soundEngine.playClick();
          setSteamStatus(getSteamBridgeStatus());
          setIsFullscreen(isAppFullscreen());
          setBgmVolume(worldBgmEngine.getStatus().volume);
          setMuted(worldBgmEngine.getStatus().muted);
          setSfxVolume(soundEngine.getSfxVolume());
          setSettingsOpen(true);
        },
      },
    ];
    if (EDITION.canQuitDesktopApp) {
      items.push({
        id: 'quit',
        icon: 'quit',
        label: '退出游戏',
        run: () => {
          soundEngine.playClick();
          const closed = quitDesktopGame();
          if (!closed) {
            showToast('当前为网页预览模式，在 Electron 桌面端将直接退出游戏');
          }
        },
      });
    }
    return items;
  }, [
    hasActiveSave,
    activeSlotId,
    displayCharName,
    displayHoneyCoins,
    usedSlotsCount,
    crtLevel,
    handleBegin,
    refreshSlots,
    showToast,
  ]);

  const anyModalOpen = settingsOpen || saveSlotsOpen;

  // Full keyboard navigation (ArrowUp/Down/W/S + Enter/Space + Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (settingsOpen) {
          e.preventDefault();
          soundEngine.playClick();
          setSettingsOpen(false);
          return;
        }
        if (saveSlotsOpen) {
          e.preventDefault();
          soundEngine.playClick();
          setConfirmDeleteSlot(null);
          setSaveSlotsOpen(false);
          return;
        }
      }

      if (anyModalOpen || inInput) return;

      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        soundEngine.playClick();
        setFocusedIdx((prev) => (prev + 1) % menuActions.length);
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        soundEngine.playClick();
        setFocusedIdx((prev) => (prev - 1 + menuActions.length) % menuActions.length);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        menuActions[focusedIdx]?.run();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusedIdx, menuActions, anyModalOpen, settingsOpen, saveSlotsOpen]);

  // Gamepad navigation via subscribeGamepadFrame
  const navStateRef = useRef({
    anyModalOpen,
    settingsOpen,
    saveSlotsOpen,
    focusedIdx,
    menuActions,
  });
  navStateRef.current = {
    anyModalOpen,
    settingsOpen,
    saveSlotsOpen,
    focusedIdx,
    menuActions,
  };

  useEffect(() => {
    return subscribeGamepadFrame((snap) => {
      if (snap.connected) {
        setGamepadName((prev) => (prev === snap.padName ? prev : snap.padName || 'Standard Gamepad'));
      }
      const st = navStateRef.current;
      if (st.anyModalOpen) {
        if (snap.justPressed.cancel) {
          soundEngine.playClick();
          if (st.settingsOpen) setSettingsOpen(false);
          if (st.saveSlotsOpen) {
            setConfirmDeleteSlot(null);
            setSaveSlotsOpen(false);
          }
        }
        return;
      }

      if (snap.navDown) {
        soundEngine.playClick();
        setFocusedIdx((prev) => (prev + 1) % st.menuActions.length);
      } else if (snap.navUp) {
        soundEngine.playClick();
        setFocusedIdx((prev) => (prev - 1 + st.menuActions.length) % st.menuActions.length);
      } else if (snap.justPressed.confirm) {
        st.menuActions[st.focusedIdx]?.run();
      }
    });
  }, []);

  const toggleMute = () => {
    worldBgmEngine.unlock();
    worldBgmEngine.toggleMute();
    setMuted(worldBgmEngine.getStatus().muted);
  };

  const handleBgmVolumeChange = (nextVol: number) => {
    worldBgmEngine.unlock();
    worldBgmEngine.setVolume(nextVol);
    setBgmVolume(worldBgmEngine.getStatus().volume);
    if (nextVol > 0 && muted) {
      worldBgmEngine.setMuted(false);
      setMuted(false);
    }
  };

  const handleSfxVolumeChange = (nextVol: number) => {
    soundEngine.setSfxVolume(nextVol);
    setSfxVolume(soundEngine.getSfxVolume());
  };

  const handleSetCrt = (next: WebGL2CrtLevel) => {
    soundEngine.playClick();
    setCrtLevel(next);
    saveWebGL2Prefs({ ...loadWebGL2Prefs(), crtLevel: next });
  };

  const handleToggleFullscreen = async () => {
    soundEngine.playClick();
    const next = await toggleAppFullscreen();
    setIsFullscreen(next);
    setSteamStatus(getSteamBridgeStatus());
  };

  const handleCloudSync = async () => {
    if (cloudSyncing || cloudPulling) return;
    soundEngine.playClick();
    setCloudSyncing(true);
    try {
      const ok = await pushSteamCloudBackup();
      setSteamStatus(getSteamBridgeStatus());
      if (ok) {
        soundEngine.playSecretUnlock();
        showToast('Steam Cloud / 桌面云端存档备份已完成');
      } else {
        showToast('当前为浏览器预览模式，请使用「跨设备同步码」手动导出备份');
      }
    } finally {
      setCloudSyncing(false);
    }
  };

  const handleCloudPull = async () => {
    if (cloudSyncing || cloudPulling) return;
    soundEngine.playClick();
    setCloudPulling(true);
    try {
      const res = await pullSteamCloudBackup();
      setSteamStatus(getSteamBridgeStatus());
      if (res.ok) {
        soundEngine.playSecretUnlock();
        refreshSlots();
        onSaveSlotChanged?.();
      }
      showToast(res.message);
    } finally {
      setCloudPulling(false);
    }
  };

  return (
    <div
      data-px-theme="cabin"
      data-title-screen="furry-town"
      className={`fixed inset-0 z-[45] flex flex-col justify-between overflow-hidden bg-[#1b1512] transition-opacity duration-200 ${
        entering ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* Bespoke Panoramic Key Art + Live 60fps Viaduct Train / Weather / Characters */}
      <canvas
        ref={canvasRef}
        width={1280}
        height={720}
        className="pixel-art pointer-events-none absolute inset-0 h-full w-full object-cover"
      />

      {/* Subtle top/bottom vignette keeping the central valley completely unobstructed */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(20,12,6,0.34) 0%, rgba(20,12,6,0.0) 32%, rgba(20,12,6,0.0) 72%, rgba(20,12,6,0.52) 100%)',
        }}
      />

      {/* Top Controls Bar */}
      <div className="relative z-10 flex w-full items-center justify-between px-4 pt-3.5 sm:px-6">
        <div className="px-hud-bar gap-1.5">
          <span className="px-plate !py-0.5 text-[10px]">
            {EDITION.isSteam ? 'STEAM EDITION' : 'MOBILE EDITION'}
          </span>
          <span className="hidden items-center gap-1 text-[11px] font-black text-[#3b210e] sm:inline-flex">
            <PixelUiIcon name={season} size={13} />
            <span>{seasonMeta.label}</span>
          </span>
        </div>

        <div className="px-hud-bar gap-1.5">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setSeason(cycleTownSeason());
            }}
            className="px-btn !min-h-[26px] !px-2 text-[11px]"
          >
            <PixelUiIcon name={season} size={13} />
            <span>四季</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onCycleSky();
            }}
            className="px-btn !min-h-[26px] !px-2 text-[11px]"
          >
            <PixelUiIcon
              name={skyMode === 'day' ? 'sun' : skyMode === 'sunset' ? 'sunset' : 'rain'}
              size={13}
            />
            <span>{skyMode === 'day' ? '白昼' : skyMode === 'sunset' ? '晚霞' : '夜雨'}</span>
          </button>
          <button
            type="button"
            onClick={toggleMute}
            aria-label="切换音乐静音"
            className="px-btn px-btn-icon !h-[26px] !w-[26px]"
          >
            <PixelUiIcon name={muted ? 'mute' : 'music'} size={14} />
          </button>
        </div>
      </div>

      {/* Golden-Ratio Title Composition: Logo floating cleanly in upper sky negative space,
          Command Menu anchored neatly to lower-right so cottage/bridge/onsen/lighthouse stay 100% visible! */}
      <div className="relative z-10 flex flex-1 flex-col items-center justify-between px-4 py-3 sm:px-8 sm:py-4">
        {/* Upper Sky Negative Space: Handcrafted Wooden Town Signboard */}
        <div className="stardew-wood anim-bob mt-1 px-6 py-3 text-center sm:mt-2 sm:px-8 sm:py-3.5">
          <div className="flex items-center justify-center gap-2.5">
            <PixelUiIcon name="paw" size={24} />
            <h1
              className="text-3xl font-black tracking-[0.16em] text-[#3b1e0a] sm:text-4xl"
              style={{
                textShadow: '0 3px 0 #fae094, 0 5px 0 rgba(42,23,11,0.28)',
              }}
            >
              {EDITION.appTitle}
            </h1>
            <PixelUiIcon name="paw" size={24} />
          </div>
          <div className="mt-1.5 inline-flex items-center gap-2 border-2 border-[#2a170b] bg-[#462410] px-3 py-0.5 text-[10px] font-black tracking-[0.12em] text-[#fde59c] sm:text-[11px]">
            <span>{EDITION.appEnTitle}</span>
            <span>·</span>
            <span>治愈小镇 × 动作肉鸽 × 怪谈物语</span>
          </div>
        </div>

        {/* Lower-Right Indie Menu (keeps left-center cottage & foreground characters wide open!) */}
        <div className="flex w-full flex-col items-center sm:items-end">
          <div className="stardew-wood flex w-full max-w-[312px] flex-col gap-1.5 p-2.5">
            {menuActions.map((item, idx) => {
              const focused = idx === focusedIdx;
              const isPrimary = item.id === 'continue';
              return (
                <button
                  key={item.id}
                  type="button"
                  data-menu-id={item.id}
                  onMouseEnter={() => setFocusedIdx(idx)}
                  onClick={item.run}
                  className={`px-touch-pill flex w-full items-center justify-between !px-3 !py-2 text-left ${
                    isPrimary ? 'px-touch-honey' : 'px-touch-parchment'
                  }`}
                  style={
                    focused
                      ? { outline: '2px solid #fde047', outlineOffset: '-4px' }
                      : undefined
                  }
                >
                  <span className="flex items-center gap-2 text-xs font-black">
                    <PixelUiIcon name={item.icon} size={15} />
                    <span>{focused ? `▸ ${item.label}` : item.label}</span>
                  </span>
                  {item.sub && (
                    <span className="inline-flex max-w-[116px] items-center gap-1 truncate text-[10px] font-bold opacity-85">
                      {isPrimary && hasActiveSave && <PixelUiIcon name="honey" size={11} />}
                      <span className="truncate">{item.sub}</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {statusToast && !anyModalOpen && (
            <div className="stardew-tag mt-2 px-3 py-1 text-[11px] font-black">
              {statusToast}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Version & Controls Strip */}
      <div className="relative z-10 flex w-full flex-wrap items-center justify-between gap-2 px-4 pb-3 text-[11px] font-black text-[#fef3d6] sm:px-6">
        <div className="flex items-center gap-1.5">
          <span className="px-plate">{EDITION.versionLabel}</span>
          {gamepadName && (
            <span
              data-testid="title-gamepad-pill"
              className="px-plate inline-flex items-center gap-1"
              title={gamepadName}
            >
              <PixelUiIcon name="gamepad" size={12} />
              <span>手柄已连接</span>
            </span>
          )}
        </div>
        <span className="px-plate hidden sm:inline-flex">
          {gamepadName
            ? '↑↓ / 十字键 选择 · Enter / A 进入 · 100% 离线本地存档'
            : '↑↓ / 十字键 选择 · Enter / A 进入 · 100% 离线本地存档'}
        </span>
      </div>

      {/* 3-Slot Independent Save Picker Pixel Modal */}
      {saveSlotsOpen && (
        <div
          className="fixed inset-0 z-[48] flex items-center justify-center bg-black/65 p-3 sm:p-5"
          onClick={() => {
            setConfirmDeleteSlot(null);
            setSaveSlotsOpen(false);
          }}
        >
          <div
            data-px-theme="cabin"
            data-testid="save-slots-panel"
            role="dialog"
            aria-modal="true"
            aria-label="选择存档槽位"
            className="px-modal max-h-[92vh] w-full max-w-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head">
              <div className="flex items-center gap-2">
                <PixelUiIcon name="save" size={18} />
                <h2 className="text-sm font-black sm:text-base">
                  冒险存档槽位 ({usedSlotsCount}/3 已用)
                </h2>
              </div>
              <button
                type="button"
                aria-label="关闭存档面板"
                onClick={() => {
                  soundEngine.playClick();
                  setConfirmDeleteSlot(null);
                  setSaveSlotsOpen(false);
                }}
                className="px-close text-xs font-black"
              >
                ×
              </button>
            </div>

            <div className="overflow-y-auto p-4">
              {statusToast && (
                <div className="mb-3 flex items-center gap-2 border-2 border-[#2a170b] bg-[#fef3c7] px-3 py-1.5 text-xs font-black text-[#3b210e]">
                  <PixelUiIcon name="check" size={14} />
                  <span>{statusToast}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {slots.map((slot) => {
                  const isActive = slot.slotId === activeSlotId;
                  const isConfirmingDelete = confirmDeleteSlot === slot.slotId;

                  return (
                    <div
                      key={slot.slotId}
                      data-testid={`save-slot-card-${slot.slotId}`}
                      className="px-card flex flex-col justify-between p-3"
                      style={
                        isActive
                          ? { outline: '2px solid #e7a93b', outlineOffset: '-4px' }
                          : undefined
                      }
                    >
                      <div>
                        {/* Card Top Badge Row */}
                        <div className="flex items-center justify-between border-b-2 border-[#c79557] pb-2">
                          <div className="flex items-center gap-1.5">
                            <span className="px-plate !py-0.5 text-[11px]">
                              存档 {slot.slotId}
                            </span>
                            {isActive && (
                              <span className="border-2 border-[#2a170b] bg-[#3bb873] px-1.5 py-0.5 text-[10px] font-black text-[#f3fff8]">
                                当前
                              </span>
                            )}
                          </div>
                          {!slot.empty && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#754a26]">
                              <PixelUiIcon name="clock" size={11} />
                              <span>{formatSlotTimestamp(slot.updatedAt)}</span>
                            </span>
                          )}
                        </div>

                        {/* Populated Slot Content */}
                        {!slot.empty ? (
                          <div className="mt-2.5 flex flex-col gap-2">
                            <div className="flex items-center gap-2.5">
                              <SlotPortraitCanvas character={slot.character} pet={slot.pet} />
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-sm font-black text-[#2a170b]">
                                  {slot.charName}
                                </div>
                                <div className="mt-0.5 truncate text-[11px] font-bold text-[#754a26]">
                                  {getSpeciesLabel(slot.species)}
                                </div>
                              </div>
                            </div>

                            <div className="grid grid-cols-3 gap-1 border-2 border-[#c79557] bg-[#f7e7c5] p-1.5 text-[10px] font-black text-[#3b210e]">
                              <div className="flex flex-col items-center gap-0.5">
                                <PixelUiIcon name="honey" size={13} />
                                <span>{slot.honeyCoins}</span>
                              </div>
                              <div className="flex flex-col items-center gap-0.5">
                                <PixelUiIcon name="trophy" size={13} />
                                <span>
                                  {slot.achievementsUnlocked}/{slot.achievementsTotal}
                                </span>
                              </div>
                              <div className="flex flex-col items-center gap-0.5">
                                <PixelUiIcon name="sword" size={13} />
                                <span>{slot.dungeonClears} 次</span>
                              </div>
                            </div>
                          </div>
                        ) : (
                          /* Empty Slot Content */
                          <div className="mt-3 flex flex-col items-center gap-2 py-2 text-center">
                            <div className="flex h-12 w-12 items-center justify-center border-2 border-dashed border-[#b88246] bg-[#f6e6c4]">
                              <PixelUiIcon name="sparkle" size={20} />
                            </div>
                            <div className="text-xs font-black text-[#5c3618]">空存档槽位</div>
                            <input
                              type="text"
                              maxLength={12}
                              value={newSlotNames[slot.slotId]}
                              onChange={(e) =>
                                setNewSlotNames((prev) => ({
                                  ...prev,
                                  [slot.slotId]: e.target.value,
                                }))
                              }
                              placeholder="自定义昵称（可选）"
                              aria-label={`存档 ${slot.slotId} 角色昵称`}
                              className="w-full border-2 border-[#2a170b] bg-[#fffaf0] px-2 py-1 text-xs font-bold text-[#2a170b] outline-none focus:border-[#b47822]"
                            />
                          </div>
                        )}
                      </div>

                      {/* Slot Action Buttons */}
                      <div className="mt-3 flex flex-col gap-1.5 border-t-2 border-[#d4a96f] pt-2.5">
                        {!slot.empty ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleEnterSlot(slot.slotId)}
                              className="px-touch-pill px-touch-honey flex w-full items-center justify-center gap-1.5 !py-1.5 text-xs font-black"
                            >
                              <PixelUiIcon name="play" size={14} />
                              <span>进入此档</span>
                            </button>

                            {isConfirmingDelete ? (
                              <div className="grid grid-cols-2 gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleConfirmDeleteSlot(slot.slotId)}
                                  className="px-touch-pill px-touch-carmine flex items-center justify-center gap-1 !py-1 text-[11px] font-black"
                                >
                                  <PixelUiIcon name="trash" size={12} />
                                  <span>确认删除</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    soundEngine.playClick();
                                    setConfirmDeleteSlot(null);
                                  }}
                                  className="px-touch-pill px-touch-parchment flex items-center justify-center !py-1 text-[11px] font-black"
                                >
                                  取消
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                {firstEmptySlotId !== null && (
                                  <button
                                    type="button"
                                    onClick={() => handleDuplicateSlot(slot.slotId)}
                                    className="px-btn flex-1 justify-center !min-h-[28px] !px-2 text-[11px]"
                                    title={`复制到 存档 ${firstEmptySlotId}`}
                                  >
                                    <PixelUiIcon name="copy" size={12} />
                                    <span>复制到空槽</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    soundEngine.playClick();
                                    setConfirmDeleteSlot(slot.slotId);
                                  }}
                                  className="px-btn justify-center !min-h-[28px] !px-2 text-[11px]"
                                  aria-label={`删除存档 ${slot.slotId}`}
                                >
                                  <PixelUiIcon name="trash" size={12} />
                                  <span>删除</span>
                                </button>
                              </div>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleCreateSlot(slot.slotId)}
                            className="px-touch-pill px-touch-herb flex w-full items-center justify-center gap-1.5 !py-1.5 text-xs font-black"
                          >
                            <PixelUiIcon name="play" size={14} />
                            <span>新建冒险存档</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Footer: Cross-device Sync + Steam Cloud Status */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t-2 border-[#b88246] pt-3">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setSaveSlotsOpen(false);
                    onOpenBackup();
                  }}
                  className="px-btn !min-h-[30px] !px-3 text-xs"
                >
                  <PixelUiIcon name="backup" size={14} />
                  <span>跨设备同步码 / 备份</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-plate inline-flex items-center gap-1.5 text-[11px]">
                    <PixelUiIcon name={steamStatus.steamConnected ? 'check' : 'save'} size={12} />
                    <span>{steamStatus.modeLabel}</span>
                  </span>
                  <span className="text-[10px] font-bold text-[#754a26]">Esc / B 返回</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Upgraded Audio / Video / Steam Settings Modal */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-[48] flex items-center justify-center bg-black/65 p-4"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            data-px-theme="cabin"
            data-testid="title-settings-modal"
            role="dialog"
            aria-modal="true"
            aria-label="画面与音频设置"
            className="px-modal max-h-[92vh] w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head">
              <div className="flex items-center gap-2">
                <PixelUiIcon name="settings" size={17} />
                <h2 className="text-sm font-black">《{EDITION.appTitle}》画面与音频设置</h2>
              </div>
              <button
                type="button"
                aria-label="关闭设置"
                onClick={() => {
                  soundEngine.playClick();
                  setSettingsOpen(false);
                }}
                className="px-close text-xs font-black"
              >
                ×
              </button>
            </div>

            <div className="flex flex-col gap-3 overflow-y-auto p-4">
              {statusToast && (
                <div className="flex items-center gap-2 border-2 border-[#2a170b] bg-[#fef3c7] px-2.5 py-1.5 text-[11px] font-black text-[#3b210e]">
                  <PixelUiIcon name="check" size={13} />
                  <span>{statusToast}</span>
                </div>
              )}

              {/* Independent BGM Volume + Mute */}
              <div className="px-card p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black">
                    <PixelUiIcon name={muted ? 'mute' : 'music'} size={14} />
                    <span>背景音乐音量</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="px-plate !py-0.5 text-[10px]">
                      {muted ? '静音' : `${Math.round(bgmVolume * 100)}%`}
                    </span>
                    <button
                      type="button"
                      onClick={toggleMute}
                      className="px-btn !min-h-[24px] !px-2 text-[10px]"
                    >
                      {muted ? '取消静音' : '静音'}
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(bgmVolume * 100)}
                  onChange={(e) => handleBgmVolumeChange(Number(e.target.value) / 100)}
                  aria-label="背景音乐音量"
                  className="mt-2 w-full accent-[#b47822]"
                />
              </div>

              {/* Independent SFX Volume + Test Chime */}
              <div className="px-card p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black">
                    <PixelUiIcon name="volume" size={14} />
                    <span>互动音效音量</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="px-plate !py-0.5 text-[10px]">
                      {Math.round(sfxVolume * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => soundEngine.playSecretUnlock()}
                      className="px-btn !min-h-[24px] !px-2 text-[10px]"
                    >
                      试听
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(sfxVolume * 100)}
                  onChange={(e) => handleSfxVolumeChange(Number(e.target.value) / 100)}
                  aria-label="互动音效音量"
                  className="mt-2 w-full accent-[#b47822]"
                />
              </div>

              {/* CRT Scanline Filter */}
              <div className="px-card p-3">
                <div className="flex items-center gap-1.5 text-xs font-black">
                  <PixelUiIcon name="arcade" size={14} />
                  <span>CRT 扫描线滤镜</span>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'off', label: '关闭' },
                      { id: 'subtle', label: '轻度' },
                      { id: 'classic', label: '经典' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      data-active={crtLevel === opt.id ? 'true' : 'false'}
                      onClick={() => handleSetCrt(opt.id)}
                      className={`px-btn justify-center !min-h-[28px] text-[11px] ${
                        crtLevel === opt.id ? 'px-btn-accent' : ''
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Window / Fullscreen Toggle */}
              <button
                type="button"
                onClick={handleToggleFullscreen}
                className="px-btn justify-between !py-2 text-xs"
              >
                <span className="inline-flex items-center gap-1.5">
                  <PixelUiIcon name="fullscreen" size={14} />
                  <span>窗口 / 全屏切换</span>
                </span>
                <span className="px-plate !py-0.5 text-[10px]">
                  {isFullscreen ? '当前：全屏' : '当前：窗口'}
                </span>
              </button>

              {/* Steam / Desktop Bridge + Cloud Backup */}
              <div className="px-card p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black">
                    <PixelUiIcon name="save" size={14} />
                    <span>Steam / 桌面桥接</span>
                  </span>
                  <span className="px-plate !py-0.5 text-[10px]">{steamStatus.modeLabel}</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#754a26]">
                    玩家：{steamStatus.playerName}
                    {steamStatus.cloudSyncedAt
                      ? ` · 上次云备份 ${formatSlotTimestamp(steamStatus.cloudSyncedAt)}`
                      : ''}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={cloudSyncing || cloudPulling}
                      onClick={handleCloudSync}
                      className="px-btn !min-h-[26px] !px-2.5 text-[11px]"
                    >
                      <PixelUiIcon name="backup" size={12} />
                      <span>{cloudSyncing ? '同步中...' : '云端备份'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={cloudSyncing || cloudPulling}
                      onClick={handleCloudPull}
                      className="px-btn !min-h-[26px] !px-2.5 text-[11px]"
                    >
                      <PixelUiIcon name="save" size={12} />
                      <span>{cloudPulling ? '拉取中...' : '从云端拉取'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Cross-device sync shortcut */}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setSettingsOpen(false);
                  onOpenBackup();
                }}
                className="px-btn justify-between !py-2 text-xs"
              >
                <span className="inline-flex items-center gap-1.5">
                  <PixelUiIcon name="backup" size={14} />
                  <span>存档同步码 / 备份迁移</span>
                </span>
                <span className="px-plate !py-0.5 text-[10px]">打开</span>
              </button>

              <div className="border-t-2 border-[#b88246] pt-2 text-[10px] font-bold text-[#754a26]">
                离线原生运行 · 字体：方舟像素体（SIL OFL 1.1）· 发行目标：{EDITION.target} · Esc / B 关闭
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
