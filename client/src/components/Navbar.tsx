import type React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BookOpen, FolderDown, Gamepad2, Home, Moon, Shield, Sun } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { EDITION } from '../lib/editionConfig';

export function Navbar() {
  const { settings, auth, darkMode, toggleDarkMode, canNavigateAway } = useApp();
  const location = useLocation();

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, targetTo: string) => {
    if (
      e.defaultPrevented ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.button !== 0
    ) {
      return;
    }
    if (location.pathname === targetTo) return;
    if (!canNavigateAway()) {
      e.preventDefault();
    }
  };

  const isNotes = location.pathname.startsWith('/notes');
  const isResources = location.pathname.startsWith('/resources');
  const isGames = location.pathname.startsWith('/games');
  const isAdmin = location.pathname.startsWith('/admin');

  const navItems: Array<{
    to: string;
    label: string;
    active: boolean;
    icon: typeof BookOpen;
    title?: string;
    showAuthDot?: boolean;
  }> = [
    { to: '/notes', label: '笔记', active: isNotes, icon: BookOpen },
    { to: '/resources', label: '资料库', active: isResources, icon: FolderDown },
    { to: '/games', label: '游戏厅', active: isGames, icon: Gamepad2 },
    ...(EDITION.hasAdminFeatures
      ? [
          {
            to: '/admin',
            label: '后台',
            active: isAdmin,
            icon: Shield,
            title: auth.authenticated ? '管理后台（已登录）' : '管理后台 / 登录',
            showAuthDot: auth.authenticated,
          },
        ]
      : []),
  ];

  const desktopLinkClass = (active: boolean) =>
    `inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border-2 px-2 py-1.5 text-xs font-bold transition-colors lg:px-2.5 lg:text-sm ${
      active
        ? 'border-amber-950/70 bg-amber-400 text-amber-950 shadow-[2px_2px_0_0_rgba(69,26,3,0.65)] dark:border-amber-300/70'
        : 'border-transparent text-zinc-700 hover:bg-amber-100/80 hover:text-amber-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-amber-200'
    }`;

  const mobileLinkClass = (active: boolean) =>
    `inline-flex min-h-[40px] min-w-0 items-center justify-center gap-1 rounded-xl border px-1.5 py-2 text-xs font-bold whitespace-nowrap transition-colors active:scale-[0.98] ${
      active
        ? 'border-amber-950/70 bg-amber-400 text-amber-950 shadow-[1.5px_1.5px_0_0_rgba(69,26,3,0.6)] dark:border-amber-300/70'
        : 'border-transparent text-zinc-700 hover:bg-amber-100/75 hover:text-amber-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-amber-200'
    }`;

  return (
    <header className="no-print safe-pt sticky top-0 z-30 border-b-2 border-amber-950/15 bg-amber-50/95 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/95">
      <div className="mx-auto max-w-6xl px-3 sm:px-6">
        <div className="flex h-14 items-center justify-between gap-2 md:h-16 md:gap-3">
          <Link
            to="/"
            onClick={(e) => handleNavClick(e, '/')}
            className="group flex min-w-0 items-center gap-2 sm:gap-2.5"
          >
            {/* Tiny pixel house icon */}
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 border-amber-950 bg-amber-400 shadow-[2px_2px_0_0_#451a03] transition-transform group-hover:-translate-y-0.5 sm:h-9 sm:w-9">
              <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="pixel-art h-5 w-5 sm:h-6 sm:w-6">
                <rect x="7" y="1" width="2" height="2" fill="#9a3412" />
                <rect x="5" y="3" width="6" height="2" fill="#b45309" />
                <rect x="3" y="5" width="10" height="2" fill="#c2410c" />
                <rect x="1" y="7" width="14" height="2" fill="#9a3412" />
                <rect x="3" y="9" width="10" height="6" fill="#fef3c7" />
                <rect x="6" y="11" width="4" height="4" fill="#7c2d12" />
                <rect x="4" y="10" width="2" height="2" fill="#38bdf8" />
                <rect x="10" y="10" width="2" height="2" fill="#38bdf8" />
              </svg>
            </div>
            <div className="min-w-0 leading-tight">
              <div className="truncate text-sm font-black tracking-tight text-amber-950 sm:text-base md:max-w-[120px] lg:max-w-none dark:text-amber-100">
                {settings?.site_title || '东东的小屋'}
              </div>
              <div className="hidden whitespace-nowrap text-[11px] font-semibold text-amber-800/75 lg:block dark:text-zinc-400">
                像素个人空间 · 笔记 / 资料 / 游戏
              </div>
            </div>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5 lg:gap-2">
            <Link
              to="/"
              onClick={(e) => handleNavClick(e, '/')}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl border-2 border-amber-950 bg-amber-300 px-2.5 py-1.5 text-xs font-black tracking-wide whitespace-nowrap text-amber-950 shadow-[2px_2px_0_0_#451a03] transition-all hover:-translate-y-0.5 hover:bg-amber-200 hover:shadow-[3px_3px_0_0_#451a03] active:translate-y-0 active:shadow-[1px_1px_0_0_#451a03] md:min-h-0 lg:gap-1.5 lg:px-3 lg:text-sm dark:border-amber-300/80 dark:bg-amber-400 dark:text-amber-950 dark:shadow-[2px_2px_0_0_rgba(251,191,36,0.35)] dark:hover:bg-amber-300"
            >
              <Home className="h-3.5 w-3.5 shrink-0 lg:h-4 lg:w-4" aria-hidden="true" />
              <span className="min-[390px]:hidden">回小屋</span>
              <span className="hidden min-[390px]:inline">返回像素小屋</span>
            </Link>

            <nav aria-label="主导航" className="hidden md:flex md:items-center md:gap-1 lg:gap-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={(e) => handleNavClick(e, item.to)}
                    title={item.title}
                    aria-current={item.active ? 'page' : undefined}
                    className={desktopLinkClass(item.active)}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                    {item.showAuthDot && (
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          item.active ? 'bg-emerald-800' : 'bg-emerald-500'
                        }`}
                        aria-hidden="true"
                      />
                    )}
                  </Link>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={toggleDarkMode}
              title={darkMode ? '切换浅色模式' : '切换深色模式'}
              aria-label={darkMode ? '切换浅色模式' : '切换深色模式'}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-950/15 bg-white/75 text-zinc-700 transition-colors hover:bg-amber-100 md:h-9 md:w-9 md:rounded-lg dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile single-glance tab strip (no horizontal overflow or clipped labels at 390px) */}
        <nav
          aria-label="移动端主导航"
          className={`grid ${navItems.length === 4 ? 'grid-cols-4' : 'grid-cols-3'} gap-1 border-t border-amber-950/10 py-1.5 md:hidden dark:border-zinc-800/90`}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={(e) => handleNavClick(e, item.to)}
                title={item.title}
                aria-current={item.active ? 'page' : undefined}
                className={mobileLinkClass(item.active)}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{item.label}</span>
                {item.showAuthDot && (
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      item.active ? 'bg-emerald-800' : 'bg-emerald-500'
                    }`}
                    aria-hidden="true"
                  />
                )}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
