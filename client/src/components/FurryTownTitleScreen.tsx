import { useEffect, useMemo, useRef, useState } from 'react';
import titleKeyArtUrl from '../assets/scenes/furry_town_title_keyart.webp';
import { drawWorldCharacter, drawWorldPet } from '../lib/pixelRenderer';
import type { CharacterConfig, PetConfig } from '../lib/character';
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
import { EDITION, requestDesktopAppQuit } from '../lib/editionConfig';
import {
  loadWebGL2Prefs,
  saveWebGL2Prefs,
  type WebGL2CrtLevel,
} from '../lib/webgl2/webgl2Config';
import { PixelUiIcon } from './PixelUiIcons';

export interface FurryTownTitleScreenProps {
  character: CharacterConfig;
  pet: PetConfig;
  skyMode: SkyMode;
  onCycleSky: () => void;
  onStartGame: (openStudioAfter?: boolean) => void;
  onOpenBackup: () => void;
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

export function FurryTownTitleScreen({
  character,
  pet,
  skyMode,
  onCycleSky,
  onStartGame,
  onOpenBackup,
}: FurryTownTitleScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keyArtRef = useRef<HTMLImageElement | null>(null);
  const [season, setSeason] = useState<TownSeason>(() => loadTownSeason());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [focusedIdx, setFocusedIdx] = useState(0);
  const [quitHint, setQuitHint] = useState<string | null>(null);
  const [muted, setMuted] = useState<boolean>(() => worldBgmEngine.getStatus().muted);
  const [crtLevel, setCrtLevel] = useState<WebGL2CrtLevel>(
    () => loadWebGL2Prefs().crtLevel ?? 'off'
  );
  const [entering, setEntering] = useState(false);

  const hasExistingSave = useMemo(() => {
    try {
      return Boolean(
        window.localStorage.getItem('dongdong_world_character_v1') ||
          window.localStorage.getItem('dongdong_hollow_active_run_v1') ||
          window.localStorage.getItem('dongdong_town_honey_coins_v1')
      );
    } catch {
      return false;
    }
  }, []);

  const honeyCoins = useMemo(() => getTownHoneyCoins(), []);
  const charName = character.nickname?.trim() || '东东';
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

    const render = (now: number) => {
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
            pt.x += pt.vx + Math.sin(now * 0.0018 + pt.phase) * 0.14;
            pt.y += pt.vy;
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

  const handleBegin = (openStudioAfter: boolean) => {
    if (entering) return;
    setEntering(true);
    soundEngine.playSecretUnlock();
    worldBgmEngine.unlock();
    window.setTimeout(() => {
      onStartGame(openStudioAfter);
    }, 220);
  };

  const menuActions = useMemo(() => {
    const items: Array<{
      id: string;
      icon: 'play' | 'dressup' | 'settings' | 'quit';
      label: string;
      sub?: string;
      run: () => void;
    }> = [
      {
        id: 'continue',
        icon: 'play',
        label: hasExistingSave ? '继续冒险' : '开始冒险',
        sub: hasExistingSave ? `${charName} · ${honeyCoins}` : '踏入福瑞小镇',
        run: () => handleBegin(false),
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
          const closed = requestDesktopAppQuit();
          if (!closed) {
            setQuitHint('当前为网页预览模式，在 Electron 桌面端将直接退出游戏');
            window.setTimeout(() => setQuitHint(null), 3200);
          }
        },
      });
    }
    return items;
  }, [hasExistingSave, charName, honeyCoins, crtLevel]);

  // Full keyboard navigation (ArrowUp/Down/W/S + Enter/Space)
  useEffect(() => {
    if (settingsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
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
  }, [focusedIdx, menuActions, settingsOpen]);

  const toggleMute = () => {
    worldBgmEngine.unlock();
    worldBgmEngine.toggleMute();
    setMuted(worldBgmEngine.getStatus().muted);
  };

  const cycleCrt = () => {
    soundEngine.playClick();
    const next: WebGL2CrtLevel =
      crtLevel === 'off' ? 'subtle' : crtLevel === 'subtle' ? 'classic' : 'off';
    setCrtLevel(next);
    saveWebGL2Prefs({ ...loadWebGL2Prefs(), crtLevel: next });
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
          <div className="stardew-wood flex w-full max-w-[292px] flex-col gap-1.5 p-2.5">
            {menuActions.map((item, idx) => {
              const focused = idx === focusedIdx;
              const isPrimary = item.id === 'continue';
              return (
                <button
                  key={item.id}
                  type="button"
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
                    <span className="inline-flex max-w-[115px] items-center gap-1 truncate text-[10px] font-bold opacity-85">
                      {isPrimary && hasExistingSave && <PixelUiIcon name="honey" size={11} />}
                      <span className="truncate">{item.sub}</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {quitHint && (
            <div className="stardew-tag mt-2 px-3 py-1 text-[11px] font-black">
              {quitHint}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Version & Controls Strip */}
      <div className="relative z-10 flex w-full flex-wrap items-center justify-between gap-2 px-4 pb-3 text-[11px] font-black text-[#fef3d6] sm:px-6">
        <span className="px-plate">{EDITION.versionLabel}</span>
        <span className="px-plate hidden sm:inline-flex">
          ↑↓ 选择 · Enter 进入 · 100% 离线本地存档
        </span>
      </div>

      {/* Inline Settings Modal */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-[48] flex items-center justify-center bg-black/60 p-4"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            className="stardew-wood w-full max-w-sm p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-[#b88246] pb-2">
              <div className="flex items-center gap-2 text-sm font-black text-[#2a170b]">
                <PixelUiIcon name="settings" size={16} />
                <span>《{EDITION.appTitle}》系统设置</span>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="px-btn !min-h-[24px] !px-2 text-[11px]"
              >
                关闭
              </button>
            </div>

            <div className="mt-3 flex flex-col gap-2">
              <button
                type="button"
                onClick={toggleMute}
                className="px-btn justify-between !py-2"
              >
                <span className="inline-flex items-center gap-1.5">
                  <PixelUiIcon name={muted ? 'mute' : 'music'} size={14} />
                  <span>背景音乐与音效</span>
                </span>
                <span className="px-plate !py-0.5 text-[10px]">
                  {muted ? '已静音' : '开启'}
                </span>
              </button>

              <button
                type="button"
                onClick={cycleCrt}
                className="px-btn justify-between !py-2"
              >
                <span className="inline-flex items-center gap-1.5">
                  <PixelUiIcon name="arcade" size={14} />
                  <span>复古 CRT 像素滤镜</span>
                </span>
                <span className="px-plate !py-0.5 text-[10px]">
                  {crtLevel === 'classic' ? '经典' : crtLevel === 'subtle' ? '轻度' : '关闭'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setSettingsOpen(false);
                  onOpenBackup();
                }}
                className="px-btn justify-between !py-2"
              >
                <span className="inline-flex items-center gap-1.5">
                  <PixelUiIcon name="backup" size={14} />
                  <span>存档同步码 / 备份迁移</span>
                </span>
                <span className="px-plate !py-0.5 text-[10px]">打开</span>
              </button>
            </div>

            <div className="mt-3 border-t-2 border-[#b88246] pt-2 text-[10px] font-bold text-[#754a26]">
              离线原生运行 · 字体：方舟像素体（SIL OFL 1.1）· 发行目标：{EDITION.target}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
