import { Suspense, useEffect } from 'react';
import { BrowserRouter, HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { EDITION } from './lib/editionConfig';
import { lazyWithRetry } from './lib/lazyWithRetry';

const IS_STATIC_MODE =
  import.meta.env.VITE_STATIC_MODE === 'true' ||
  EDITION.target !== 'web' ||
  (typeof window !== 'undefined' &&
    Boolean(
      (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
    ));
import { Navbar } from './components/Navbar';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GlobalWebGL2Runtime } from './components/GlobalWebGL2Runtime';
import { PixelLoadingOverlay } from './components/PixelLoadingOverlay';
import { SteamAchievementToast } from './components/SteamAchievementToast';
import { GlobalGamepadFocusNavigator } from './components/GlobalGamepadFocusNavigator';
import { GlobalModalFullscreenEnhancer } from './components/GlobalModalFullscreenEnhancer';
import { CabinPage } from './pages/CabinPage';

const HomePage = lazyWithRetry(() =>
  import('./pages/HomePage').then((m) => ({ default: m.HomePage })),
);
const NoteDetailPage = lazyWithRetry(() =>
  import('./pages/NoteDetailPage').then((m) => ({ default: m.NoteDetailPage })),
);
const ResourcesPage = lazyWithRetry(() =>
  import('./pages/ResourcesPage').then((m) => ({ default: m.ResourcesPage })),
);
const GamesPage = lazyWithRetry(() =>
  import('./pages/GamesPage').then((m) => ({ default: m.GamesPage })),
);
const AdminPage = lazyWithRetry(() =>
  import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })),
);
const NoteEditorPage = lazyWithRetry(() =>
  import('./pages/NoteEditorPage').then((m) => ({ default: m.NoteEditorPage })),
);

function RouteLoadingFallback() {
  return <PixelLoadingOverlay label="正在加载页面..." fullscreen={false} />;
}

function Footer() {
  const { settings } = useApp();
  return (
    <footer className="no-print mt-12 border-t border-zinc-200/80 py-6 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
      <div className="mx-auto max-w-6xl px-4">
        {settings?.footer_text || '东东的小屋 · 记录笔记、分享资料与游戏日常，欢迎常来串门！'}
      </div>
    </footer>
  );
}

function AppShell() {
  const location = useLocation();
  const isFullscreenWorld = EDITION.isPureGame || location.pathname === '/';

  useEffect(() => {
    if (isFullscreenWorld) return;
    if (location.hash) return;
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [isFullscreenWorld, location.pathname, location.hash]);

  if (EDITION.isPureGame && location.pathname !== '/') {
    return <Navigate to="/" replace />;
  }

  if (isFullscreenWorld) {
    return (
      <main className="world-viewport h-dvh w-screen overflow-hidden bg-[#1b1512] select-none">
        <ErrorBoundary label="小镇主场景" resetKey={location.pathname}>
          <CabinPage />
        </ErrorBoundary>
        <SteamAchievementToast />
        <GlobalGamepadFocusNavigator />
        <GlobalModalFullscreenEnhancer />
        <GlobalWebGL2Runtime />
      </main>
    );
  }

  return (
    <div className="flex min-h-dvh w-full max-w-full flex-col overflow-x-clip bg-stone-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <Navbar />
      <main className="min-w-0 w-full max-w-full flex-1 overflow-x-clip">
        <ErrorBoundary label="页面模块" resetKey={location.pathname}>
          <Suspense fallback={<RouteLoadingFallback />}>
            <Routes>
              <Route path="/notes" element={<HomePage />} />
              <Route path="/notes/:id" element={<NoteDetailPage />} />
              <Route path="/resources" element={<ResourcesPage />} />
              <Route path="/games" element={<GamesPage />} />
              {EDITION.hasAdminFeatures && (
                <Route path="/admin" element={<AdminPage />} />
              )}
              {EDITION.hasAdminFeatures && !IS_STATIC_MODE && (
                <>
                  <Route path="/admin/notes/new" element={<NoteEditorPage />} />
                  <Route path="/admin/notes/:id/edit" element={<NoteEditorPage />} />
                </>
              )}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </main>
      <Footer />
      <GlobalModalFullscreenEnhancer />
    </div>
  );
}

export default function App() {
  if (IS_STATIC_MODE) {
    return (
      <AppProvider>
        <HashRouter>
          <AppShell />
        </HashRouter>
      </AppProvider>
    );
  }
  const base = import.meta.env.BASE_URL || '/';
  const basename =
    base !== './' && base !== '/' && !base.startsWith('.')
      ? base.replace(/\/+$/, '') || undefined
      : undefined;
  return (
    <AppProvider>
      <BrowserRouter basename={basename}>
        <AppShell />
      </BrowserRouter>
    </AppProvider>
  );
}
