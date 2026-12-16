import { useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, VolumeX, Settings, Play, Sparkles, LogOut, Database, Monitor } from 'lucide-react';
import { renderOutdoorScene } from '../lib/terrariaScenes';
import {
  drawWorldCharacter,
  drawWorldPet,
} from '../lib/pixelRenderer';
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

export interface FurryTownTitleScreenProps {
  character: CharacterConfig;
  pet: PetConfig;
  skyMode: SkyMode;
  onCycleSky: () => void;
  onStartGame: (openStudioAfter?: boolean) => void;
  onOpenBackup: () => void;
}

function PixelPawCrestSvg() {
  return (
    <svg
      viewBox="0 0 16 16"
      width="28"
      height="28"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="2" y="5" width="3" height="3" fill="#2a170b" />
      <rect x="5" y="2" width="3" height="3" fill="#2a170b" />
      <rect x="8" y="2" width="3" height="3" fill="#2a170b" />
      <rect x="11" y="5" width="3" height="3" fill="#2a170b" />
      <rect x="4" y="7" width="8" height="6" fill="#2a170b" />
      <rect x="5" y="6" width="6" height="8" fill="#2a170b" />
      <rect x="3" y="6" width="1" height="1" fill="#fde047" />
      <rect x="6" y="3" width="1" height="1" fill="#fde047" />
      <rect x="9" y="3" width="1" height="1" fill="#fde047" />
      <rect x="12" y="6" width="1" height="1" fill="#fde047" />
      <rect x="5" y="8" width="6" height="4" fill="#f59e0b" />
      <rect x="6" y="8" width="2" height="2" fill="#fef08a" />
    </svg>
  );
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
  const [season, setSeason] = useState<TownSeason>(() => loadTownSeason());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [focusedIdx, setFocusedIdx] = useState(0);
  const [quitHint, setQuitHint] = useState<string | null>(null);
  const [muted, setMuted] = useState<boolean>(() => worldBgmEngine.getStatus().muted);
  const [crtLevel, setCrtLevel] = useState<WebGL2CrtLevel>(() => loadWebGL2Prefs().crtLevel ?? 'off');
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

  // Live 60fps handcrafted pixel town scenic backdrop (640x360 scaled 2x, imageSmoothingEnabled = false)
  useEffect(() => {
    let raf = 0;
    const render = (now: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(2, 0, 0, 2, 0, 0);
          ctx.imageSmoothingEnabled = false;
          renderOutdoorScene(ctx, {
            zone: 'yard',
            siteTitle: EDITION.appTitle,
            skyMode,
            hovered: null,
            crops: [],
            fishing: false,
            trainProgress: 0,
            season,
            timeMs: now,
          });
          // Protagonist & companion warmly standing by the cabin path
          drawWorldPet(ctx, 274, 274, pet, 'right', 'idle', now);
          drawWorldCharacter(ctx, 316, 274, character, 'right', false, now, false);
        }
      }
      raf = window.requestAnimationFrame(render);
    };
    raf = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(raf);
  }, [character, pet, skyMode, season]);

  const menuActions = useMemo(() => {
    const items: Array<{ id: string; label: string; sub?: string; run: () => void }> = [
      {
        id: 'continue',
        label: hasExistingSave ? '继续冒险' : '开始冒险',
        sub: hasExistingSave ? `${charName} · 🍯 ${honeyCoins}` : '踏入福瑞小镇',
        run: () => handleBegin(false),
      },
      {
        id: 'studio',
        label: '角色与造型工坊',
        sub: '自由更换种族与服饰',
        run: () => handleBegin(true),
      },
      {
        id: 'settings',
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
        label: '退出游戏',
        run: () => {
          soundEngine.playClick();
          const closed = requestDesktopAppQuit();
          if (!closed) {
            setQuitHint('当前为浏览器预览模式，在 Electron 桌面客户端中将直接退出游戏');
            window.setTimeout(() => setQuitHint(null), 3200);
          }
        },
      });
    }
    return items;
  }, [hasExistingSave, charName, honeyCoins, crtLevel]);

  const handleBegin = (openStudioAfter: boolean) => {
    if (entering) return;
    setEntering(true);
    soundEngine.playSecretUnlock();
    worldBgmEngine.unlock();
    window.setTimeout(() => {
      onStartGame(openStudioAfter);
    }, 220);
  };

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
      className={`fixed inset-0 z-[45] flex flex-col items-center justify-between overflow-hidden bg-[#1b1512] transition-opacity duration-200 ${
        entering ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* Live Crisp Pixel Town Backdrop Canvas */}
      <canvas
        ref={canvasRef}
        width={1280}
        height={720}
        className="pixel-art pointer-events-none absolute inset-0 h-full w-full object-cover"
      />

      {/* Subtle top/bottom warm framing vignette (zero blur, keeps pixel art razor-sharp) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(24,14,8,0.48) 0%, rgba(24,14,8,0.06) 36%, rgba(24,14,8,0.12) 68%, rgba(24,14,8,0.68) 100%)',
        }}
      />

      {/* Top Quick Controls (Season / Sky / Audio) */}
      <div className="relative z-10 flex w-full items-center justify-between px-4 pt-3.5 sm:px-6">
        <div className="px-hud-bar gap-1.5">
          <span className="px-plate !py-0.5 text-[10px]">
            {EDITION.isSteam ? 'STEAM EDITION' : 'MOBILE EDITION'}
          </span>
          <span className="hidden text-[11px] font-black text-[#3b210e] sm:inline">
            {seasonMeta.emoji} {seasonMeta.label}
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
            {seasonMeta.emoji} 四季
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onCycleSky();
            }}
            className="px-btn !min-h-[26px] !px-2 text-[11px]"
          >
            {skyMode === 'day' ? '☀️ 白昼' : skyMode === 'sunset' ? '🌇 晚霞' : '🌧️ 夜雨'}
          </button>
          <button
            type="button"
            onClick={toggleMute}
            aria-label="切换音乐静音"
            className="px-btn px-btn-icon !h-[26px] !w-[26px]"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Center Wooden Plaque Logo + Main Indie Menu */}
      <div className="relative z-10 flex w-full max-w-md flex-col items-center px-4">
        {/* Handcrafted Wooden Town Signboard */}
        <div className="stardew-wood anim-bob relative px-7 py-4 text-center sm:px-9 sm:py-5">
          <div className="flex items-center justify-center gap-2.5">
            <PixelPawCrestSvg />
            <h1
              className="text-3xl font-black tracking-[0.14em] text-[#3b1e0a] sm:text-4xl"
              style={{
                textShadow: '0 3px 0 #fae094, 0 5px 0 rgba(42,23,11,0.28)',
              }}
            >
              {EDITION.appTitle}
            </h1>
            <PixelPawCrestSvg />
          </div>
          <div className="mt-2 inline-flex items-center gap-2 border-2 border-[#2a170b] bg-[#462410] px-3 py-1 text-[11px] font-black tracking-[0.12em] text-[#fde59c]">
            <span>{EDITION.appEnTitle}</span>
            <span>·</span>
            <span>治愈小镇 × 动作肉鸽 × 怪谈物语</span>
          </div>
        </div>

        {/* Main Command Menu */}
        <div className="stardew-wood mt-6 flex w-full max-w-[310px] flex-col gap-2 p-3">
          {menuActions.map((item, idx) => {
            const focused = idx === focusedIdx;
            const isPrimary = item.id === 'continue';
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setFocusedIdx(idx)}
                onClick={item.run}
                className={`px-touch-pill flex w-full items-center justify-between !px-3.5 !py-2.5 text-left ${
                  isPrimary
                    ? 'px-touch-honey'
                    : focused
                    ? 'px-touch-parchment'
                    : 'px-touch-parchment opacity-95'
                }`}
                style={
                  focused
                    ? { outline: '2px solid #fde047', outlineOffset: '-4px' }
                    : undefined
                }
              >
                <span className="flex items-center gap-2 text-xs font-black sm:text-[13px]">
                  {item.id === 'continue' && <Play className="h-3.5 w-3.5 fill-current" />}
                  {item.id === 'studio' && <Sparkles className="h-3.5 w-3.5" />}
                  {item.id === 'settings' && <Settings className="h-3.5 w-3.5" />}
                  {item.id === 'quit' && <LogOut className="h-3.5 w-3.5" />}
                  <span>{focused ? `▸ ${item.label}` : item.label}</span>
                </span>
                {item.sub && (
                  <span className="max-w-[125px] truncate text-[10px] font-bold opacity-80">
                    {item.sub}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {quitHint && (
          <div className="stardew-tag mt-2.5 px-3 py-1 text-[11px] font-black">
            {quitHint}
          </div>
        )}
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
                <Monitor className="h-4 w-4" />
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
                <span>🎵 背景音乐与音效</span>
                <span className="px-plate !py-0.5 text-[10px]">
                  {muted ? '已静音' : '开启'}
                </span>
              </button>

              <button
                type="button"
                onClick={cycleCrt}
                className="px-btn justify-between !py-2"
              >
                <span>📺 复古 CRT 像素滤镜</span>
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
                <span className="flex items-center gap-1.5">
                  <Database className="h-3.5 w-3.5" />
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
