import { Suspense, lazy } from 'react';
import { BrowserRouter, HashRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { IS_STATIC_MODE } from './lib/api';
import { EDITION } from './lib/editionConfig';
import { Navbar } from './components/Navbar';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GlobalWebGL2Runtime } from './components/GlobalWebGL2Runtime';
import { CabinPage } from './pages/CabinPage';

const HomePage = lazy(() =>
  import('./pages/HomePage').then((m) => ({ default: m.HomePage })),
);
const NoteDetailPage = lazy(() =>
  import('./pages/NoteDetailPage').then((m) => ({ default: m.NoteDetailPage })),
);
const ResourcesPage = lazy(() =>
  import('./pages/ResourcesPage').then((m) => ({ default: m.ResourcesPage })),
);
const GamesPage = lazy(() =>
  import('./pages/GamesPage').then((m) => ({ default: m.GamesPage })),
);
const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })),
);
const NoteEditorPage = lazy(() =>
  import('./pages/NoteEditorPage').then((m) => ({ default: m.NoteEditorPage })),
);

function RouteLoadingFallback() {
  return (
    <div className="mx-auto flex min-h-[50vh] max-w-6xl items-center justify-center px-4 py-16">
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-amber-300/60 bg-white/80 px-7 py-5 text-center shadow-sm dark:border-amber-500/30 dark:bg-zinc-900/80">
        <div className="flex items-center gap-2 text-xl animate-pulse">
          <span>✨</span>
          <span>🐾</span>
          <span>✨</span>
        </div>
        <div className="text-sm font-semibold text-zinc-700 dark:text-zinc-200">
          正在加载页面...
        </div>
      </div>
    </div>
  );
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

  if (isFullscreenWorld) {
    return (
      <div className="world-viewport h-dvh w-screen overflow-hidden bg-[#1b1512] select-none">
        <CabinPage />
        <GlobalWebGL2Runtime />
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-stone-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <Navbar />
      <main className="flex-1">
        <ErrorBoundary label="页面模块" resetKey={location.pathname}>
          <Suspense fallback={<RouteLoadingFallback />}>
            <Routes>
              <Route path="/notes" element={<HomePage />} />
              <Route path="/notes/:id" element={<NoteDetailPage />} />
              <Route path="/resources" element={<ResourcesPage />} />
              <Route path="/games" element={<GamesPage />} />
              <Route path="/admin" element={<AdminPage />} />
              <Route path="/admin/notes/new" element={<NoteEditorPage />} />
              <Route path="/admin/notes/:id/edit" element={<NoteEditorPage />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </main>
      <Footer />
      {location.pathname === '/games' && <GlobalWebGL2Runtime />}
    </div>
  );
}

export default function App() {
  const RouterComp = IS_STATIC_MODE ? HashRouter : BrowserRouter;
  return (
    <AppProvider>
      <RouterComp>
        <AppShell />
      </RouterComp>
    </AppProvider>
  );
}
