import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { api, isAbortError } from '../lib/api';
import { EDITION } from '../lib/editionConfig';
import type { AuthState, SiteSettings } from '../types';

interface ToastItem {
  id: number;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface AppContextValue {
  settings: SiteSettings | null;
  auth: AuthState;
  darkMode: boolean;
  toggleDarkMode: () => void;
  refreshSettings: (signal?: AbortSignal) => Promise<void>;
  refreshAuth: (signal?: AbortSignal) => Promise<void>;
  notify: (message: string, type?: 'success' | 'error' | 'info') => void;
  registerNavigationGuard: (fn: (() => boolean) | null) => void;
  canNavigateAway: () => boolean;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [auth, setAuth] = useState<AuthState>({
    authenticated: false,
    isDefaultPassword: false,
    loading: !EDITION.isPureGame,
  });
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('pkb_theme');
      if (saved) return saved === 'dark';
    } catch {
      // Ignore storage access errors in restricted contexts
    }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const mountedRef = useRef(true);
  const authSeqRef = useRef(0);
  const settingsSeqRef = useRef(0);
  const toastSeqRef = useRef(0);
  const darkModeRef = useRef(darkMode);
  const toastTimersRef = useRef<Map<number, number>>(new Map());
  const navigationGuardRef = useRef<(() => boolean) | null>(null);

  const registerNavigationGuard = useCallback((fn: (() => boolean) | null) => {
    navigationGuardRef.current = fn;
  }, []);

  const canNavigateAway = useCallback((): boolean => {
    const guard = navigationGuardRef.current;
    return guard ? guard() : true;
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      authSeqRef.current += 1;
      settingsSeqRef.current += 1;
      for (const timerId of toastTimersRef.current.values()) {
        window.clearTimeout(timerId);
      }
      toastTimersRef.current.clear();
    };
  }, []);

  useEffect(() => {
    darkModeRef.current = darkMode;
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  const refreshSettings = useCallback(async (signal?: AbortSignal) => {
    if (EDITION.isPureGame) return;
    const seq = ++settingsSeqRef.current;
    try {
      const data = await api.getSettings({ signal });
      if (!mountedRef.current || signal?.aborted || seq !== settingsSeqRef.current) return;
      setSettings(data);
      if (EDITION.isWeb) {
        document.title = data.site_title || '个人知识库';
      }
    } catch (err: unknown) {
      if (isAbortError(err) || signal?.aborted) return;
      // Ignore initial load errors
    }
  }, []);

  const refreshAuth = useCallback(async (signal?: AbortSignal) => {
    const seq = ++authSeqRef.current;
    if (EDITION.isPureGame) {
      if (mountedRef.current) {
        setAuth({ authenticated: false, isDefaultPassword: false, loading: false });
      }
      return;
    }
    try {
      const data = await api.getAuth({ signal });
      if (!mountedRef.current || signal?.aborted || seq !== authSeqRef.current) return;
      setAuth({ ...data, loading: false });
    } catch (err: unknown) {
      if (
        isAbortError(err) ||
        signal?.aborted ||
        !mountedRef.current ||
        seq !== authSeqRef.current
      ) {
        return;
      }
      setAuth({ authenticated: false, isDefaultPassword: false, loading: false });
    }
  }, []);

  useEffect(() => {
    const handleAuthExpired = () => {
      if (!mountedRef.current) return;
      authSeqRef.current += 1;
      setAuth({ authenticated: false, isDefaultPassword: false, loading: false });
    };
    window.addEventListener('pkb:auth-expired', handleAuthExpired);
    return () => {
      window.removeEventListener('pkb:auth-expired', handleAuthExpired);
    };
  }, []);

  useEffect(() => {
    if (EDITION.isPureGame) {
      setAuth((prev) => (prev.loading ? { ...prev, loading: false } : prev));
      return;
    }
    const controller = new AbortController();
    void refreshAuth(controller.signal);
    void refreshSettings(controller.signal);
    return () => {
      controller.abort();
    };
  }, [refreshAuth, refreshSettings]);

  const notify = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    if (!mountedRef.current) return;
    const id = ++toastSeqRef.current;
    const timerId = window.setTimeout(() => {
      toastTimersRef.current.delete(id);
      if (mountedRef.current) {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }
    }, 3200);
    toastTimersRef.current.set(id, timerId);
    setToasts((prev) => {
      const next = [...prev, { id, message, type }];
      if (next.length <= 5) return next;
      const evicted = next.slice(0, next.length - 5);
      for (const old of evicted) {
        const oldTimer = toastTimersRef.current.get(old.id);
        if (oldTimer !== undefined) {
          window.clearTimeout(oldTimer);
          toastTimersRef.current.delete(old.id);
        }
      }
      return next.slice(-5);
    });
  }, []);

  const toggleDarkMode = useCallback(() => {
    const next = !darkModeRef.current;
    darkModeRef.current = next;
    try {
      localStorage.setItem('pkb_theme', next ? 'dark' : 'light');
    } catch {
      // Ignore storage access errors in restricted contexts
    }
    setDarkMode(next);
  }, []);

  return (
    <AppContext.Provider
      value={{
        settings,
        auth,
        darkMode,
        toggleDarkMode,
        refreshSettings,
        refreshAuth,
        notify,
        registerNavigationGuard,
        canNavigateAway,
      }}
    >
      {children}
      {/* Floating toast container */}
      <div
        role="status"
        aria-live="polite"
        className="no-print pointer-events-none fixed right-[max(1rem,var(--safe-right))] bottom-[max(1.25rem,var(--safe-bottom))] z-[110] flex max-w-[calc(100vw-2rem)] flex-col gap-2"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`break-words rounded-xl border px-4 py-2.5 text-sm font-medium shadow-lg backdrop-blur transition-all ${
              t.type === 'error'
                ? 'border-rose-200 bg-rose-50/95 text-rose-700 dark:border-rose-800 dark:bg-rose-950/95 dark:text-rose-200'
                : t.type === 'info'
                ? 'border-zinc-200 bg-white/95 text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900/95 dark:text-zinc-100'
                : 'border-emerald-200 bg-emerald-50/95 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/95 dark:text-emerald-200'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
