import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from '../lib/api';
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
  refreshSettings: () => Promise<void>;
  refreshAuth: () => Promise<void>;
  notify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [auth, setAuth] = useState<AuthState>({
    authenticated: false,
    isDefaultPassword: true,
    loading: true,
  });
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('pkb_theme');
    if (saved) return saved === 'dark';
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('pkb_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('pkb_theme', 'light');
    }
  }, [darkMode]);

  const refreshSettings = useCallback(async () => {
    try {
      const data = await api.getSettings();
      setSettings(data);
      document.title = data.site_title || '个人知识库';
    } catch {
      // Ignore initial load errors
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    try {
      const data = await api.getAuth();
      setAuth({ ...data, loading: false });
    } catch {
      setAuth({ authenticated: false, isDefaultPassword: true, loading: false });
    }
  }, []);

  useEffect(() => {
    refreshAuth();
    refreshSettings();
  }, [refreshAuth, refreshSettings]);

  const notify = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const toggleDarkMode = useCallback(() => setDarkMode((d) => !d), []);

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
      }}
    >
      {children}
      {/* Floating toast container */}
      <div className="no-print fixed right-4 bottom-5 z-50 flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`rounded-xl border px-4 py-2.5 text-sm font-medium shadow-lg backdrop-blur transition-all ${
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
