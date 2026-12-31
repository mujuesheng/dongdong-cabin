import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Check, Copy, Gamepad2, Home, RotateCcw, Sparkles } from 'lucide-react';
import { api, isAbortError } from '../lib/api';
import { sanitizeSafeResourceUrl } from '../lib/safeUrl';
import { useApp } from '../context/AppContext';
import type { GameItem } from '../types';
import { PreviewModal } from '../components/PreviewModal';
import { PixelUiIcon, type PixelUiIconName } from '../components/PixelUiIcons';

export function GamesPage() {
  const { notify } = useApp();
  const [games, setGames] = useState<GameItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [previewImage, setPreviewImage] = useState<{ src: string; alt?: string } | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const copySeqRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);
    api
      .getGames({ signal: controller.signal })
      .then((list) => {
        if (!controller.signal.aborted) setGames(list);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) return;
        setGames([]);
        setLoadError(err instanceof Error ? err.message : '加载游戏账号名片失败，请稍后重试');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      controller.abort();
    };
  }, [reloadTick]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      copySeqRef.current += 1;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  const handleCopy = async (game: GameItem) => {
    if (!game.account_id) return;
    const seq = ++copySeqRef.current;
    let copied = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(game.account_id);
        copied = true;
      } catch {
        copied = false;
      }
    }
    if (!mountedRef.current || seq !== copySeqRef.current) return;
    if (!copied) {
      const textarea = document.createElement('textarea');
      try {
        textarea.value = game.account_id;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        textarea.style.pointerEvents = 'none';
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      } finally {
        if (textarea.parentNode) {
          textarea.parentNode.removeChild(textarea);
        }
      }
    }
    if (!mountedRef.current || seq !== copySeqRef.current) return;
    if (copied) {
      setCopiedId(game.id);
      notify(`已复制 ${game.name} 账号：${game.account_id}`);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        if (mountedRef.current && seq === copySeqRef.current) {
          setCopiedId(null);
        }
      }, 2000);
    } else {
      notify('复制失败，请手动复制', 'error');
    }
  };

  return (
    <div className="pixel-ui-scope mx-auto w-full max-w-6xl overflow-x-clip px-3.5 py-6 sm:px-6 sm:py-10">
      <div className="pixel-panel min-w-0 overflow-hidden rounded-2xl bg-gradient-to-br from-rose-50 via-amber-50/70 to-indigo-50 p-4 sm:p-8 dark:from-zinc-900 dark:via-rose-950/20 dark:to-indigo-950/30">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:flex-wrap">
          <div className="w-full min-w-0 max-w-full sm:flex-1">
            <div className="inline-flex max-w-full items-center gap-1.5 rounded-md border-2 border-rose-900/40 bg-rose-100 px-2.5 py-0.5 text-[11px] font-black text-rose-900 sm:text-xs dark:border-rose-700 dark:bg-rose-950/70 dark:text-rose-200">
              <Gamepad2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">GAME CORNER · 东东的游戏机 & 29 款像素游艺厅</span>
            </div>
            <h1 className="mt-2.5 text-2xl font-black text-zinc-900 sm:text-3xl dark:text-amber-50">
              我的游戏账号与名片墙
            </h1>
            <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
              这里展示我平时常玩的游戏名片和账号截图，点击复制 UID / 好友码就能直接加我一起开黑！回到小屋还能畅玩 29 款自研福瑞像素小游戏～
            </p>
          </div>
          <Link
            to="/"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border-2 border-violet-500/80 bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2.5 text-sm font-black text-white shadow-md transition hover:scale-[1.02] hover:from-violet-500 hover:to-fuchsia-500 sm:w-auto"
          >
            <Home className="h-4 w-4 shrink-0" />
            <span>返回东东小屋 · 畅玩 29 款游艺厅</span>
          </Link>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:mt-5 sm:grid-cols-2 md:grid-cols-4 sm:gap-2.5">
          {(
            [
              { icon: 'dungeon', title: '福瑞的地牢冒险', sub: '5职业·24生态·504武器' },
              { icon: 'skull', title: '躺平发育·猛鬼宿舍', sub: '塔防 / 扮演猎梦者' },
              { icon: 'cube3d', title: '3D 星穹滑翔跑酷', sub: 'Three.js WebGL 实景' },
              { icon: 'arcade', title: '霓虹像素弹珠台', sub: '4倍物理·3球狂欢' },
              { icon: 'sparkle', title: '福瑞星光泡泡龙', sub: '六边形星光消消乐' },
              { icon: 'fortune', title: '福瑞幸运 21 点', sub: '茶馆狐狸荷官牌局' },
              { icon: 'books', title: '计科期末刷题擂台', sub: '100道真题 · 10大科目' },
              { icon: 'gamepad', title: '霓虹 OutRun 赛车', sub: '伪3D极速漂移竞速' },
            ] as const satisfies readonly { icon: PixelUiIconName; title: string; sub: string }[]
          ).map((item) => (
            <Link
              key={item.title}
              to="/"
              className="group flex min-h-[52px] min-w-0 items-center gap-2 overflow-hidden rounded-xl border border-rose-200/90 bg-white/80 px-2.5 py-2 text-left transition hover:-translate-y-0.5 hover:border-violet-400 hover:bg-white sm:gap-2.5 sm:px-3 dark:border-zinc-700/80 dark:bg-zinc-900/70 dark:hover:border-violet-500 dark:hover:bg-zinc-900"
            >
              <PixelUiIcon name={item.icon} size={20} className="shrink-0" />
              <div className="min-w-0">
                <div className="truncate text-xs font-black text-zinc-900 group-hover:text-violet-700 dark:text-zinc-100 dark:group-hover:text-violet-300">
                  {item.title}
                </div>
                <div className="truncate text-[10px] font-semibold text-zinc-500 dark:text-zinc-400">
                  {item.sub}
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>

      <div className="mt-7">
        {loading ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-72 animate-pulse rounded-2xl bg-zinc-200/70 dark:bg-zinc-800" />
            ))}
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="pixel-panel rounded-2xl border-rose-200 bg-rose-50/90 p-10 text-center dark:border-rose-900/70 dark:bg-rose-950/30"
          >
            <AlertCircle className="mx-auto h-10 w-10 text-rose-500 dark:text-rose-400" />
            <p className="mt-3 text-sm font-bold text-rose-800 dark:text-rose-200">
              游戏账号名片加载失败
            </p>
            <p className="mt-1 text-xs text-rose-600 dark:text-rose-300">{loadError}</p>
            <button
              type="button"
              onClick={() => setReloadTick((t) => t + 1)}
              className="pixel-btn mt-4 inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-black text-white hover:bg-rose-500"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>重新加载</span>
            </button>
          </div>
        ) : games.length === 0 ? (
          <div className="pixel-panel rounded-2xl bg-white p-14 text-center dark:bg-zinc-900">
            <Gamepad2 className="mx-auto h-10 w-10 text-zinc-400" />
            <p className="mt-3 text-sm font-bold text-zinc-700 dark:text-zinc-300">
              还没有添加游戏账号名片
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {games.map((game) => {
              const safeScreenshotUrl = sanitizeSafeResourceUrl(game.screenshot_url, {
                allowDataImage: true,
              });
              return (
              <div
                key={game.id}
                className="pixel-panel flex min-w-0 flex-col overflow-hidden rounded-2xl bg-white dark:bg-zinc-900"
              >
                {safeScreenshotUrl ? (
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewImage({
                        src: safeScreenshotUrl,
                        alt: `${game.name} 账号截图`,
                      })
                    }
                    className="group relative block h-48 w-full overflow-hidden border-b-2 border-zinc-200 bg-zinc-900 dark:border-zinc-800"
                  >
                    <img
                      src={safeScreenshotUrl}
                      alt={game.name}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <span className="absolute right-2.5 bottom-2.5 rounded-md bg-black/70 px-2 py-0.5 text-xs font-semibold text-white">
                      点击看大图
                    </span>
                  </button>
                ) : (
                  <div className="flex h-40 items-center justify-center bg-zinc-100 dark:bg-zinc-800">
                    <Gamepad2 className="h-10 w-10 text-zinc-400" />
                  </div>
                )}

                <div className="flex min-w-0 flex-1 flex-col p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="min-w-0 truncate text-base font-black text-zinc-900 sm:text-lg dark:text-zinc-50">
                      {game.name}
                    </h2>
                    <span className="shrink-0 rounded-md bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                      {game.platform}
                    </span>
                  </div>

                  {game.server_info && (
                    <p className="mt-1.5 flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{game.server_info}</span>
                    </p>
                  )}

                  {game.account_id && (
                    <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border-2 border-zinc-200 bg-amber-50/70 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950">
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400">游戏 ID / 好友码</div>
                        <div className="truncate font-mono text-sm font-black text-zinc-900 dark:text-amber-300">
                          {game.account_id}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(game)}
                        className="pixel-btn inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-black text-amber-950 sm:min-h-0 sm:px-2.5 sm:py-1"
                      >
                        {copiedId === game.id ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            已复制
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            复制
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {game.description && (
                    <p className="mt-3 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                      {game.description}
                    </p>
                  )}
                </div>
              </div>
              );
            })}
          </div>
        )}
      </div>

      <PreviewModal resource={null} imageUrl={previewImage} onClose={() => setPreviewImage(null)} />
    </div>
  );
}
