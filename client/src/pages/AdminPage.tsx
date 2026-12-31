import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Crown,
  FolderDown,
  Gamepad2,
  Heart,
  KeyRound,
  LogOut,
  Mail,
  PenSquare,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import { api, formatBytes, formatDate, isAbortError, IS_STATIC_MODE, type GuestbookEntry } from '../lib/api';
import { AdminCheatPanel } from '../components/AdminCheatPanel';
import { sanitizeSafeResourceUrl } from '../lib/safeUrl';
import { useApp } from '../context/AppContext';
import type { Category, GameItem, NoteSummary, ResourceItem } from '../types';

type AdminTab = 'cheats' | 'notes' | 'resources' | 'games' | 'categories' | 'guestbook' | 'settings';

export function AdminPage() {
  const { auth, settings, refreshAuth, refreshSettings, notify, registerNavigationGuard } = useApp();
  const [password, setPassword] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [staticUnlocked, setStaticUnlocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('dongdong_static_admin_ok') === '1';
    } catch {
      return false;
    }
  });
  const [staticPwd, setStaticPwd] = useState('');
  const [staticErr, setStaticErr] = useState<string | null>(null);

  const [tab, setTab] = useState<AdminTab>('cheats');
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [notes, setNotes] = useState<NoteSummary[]>([]);
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [games, setGames] = useState<GameItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [guestbook, setGuestbook] = useState<GuestbookEntry[]>([]);
  const [guestbookLoading, setGuestbookLoading] = useState(false);
  const [guestbookQuery, setGuestbookQuery] = useState('');
  const [deletingGuestbookIds, setDeletingGuestbookIds] = useState<Set<number>>(() => new Set());
  const [deletingNoteIds, setDeletingNoteIds] = useState<Set<number>>(() => new Set());
  const [deletingResourceIds, setDeletingResourceIds] = useState<Set<number>>(() => new Set());
  const [deletingGameIds, setDeletingGameIds] = useState<Set<number>>(() => new Set());
  const [deletingCategoryIds, setDeletingCategoryIds] = useState<Set<number>>(() => new Set());

  // Lifecycle & request sequencing / in-flight mutation guards
  const mountedRef = useRef(true);
  const authSessionSeqRef = useRef(0);
  const loadAllSeqRef = useRef(0);
  const loadGuestbookSeqRef = useRef(0);
  const loadAllAbortRef = useRef<AbortController | null>(null);
  const loadGuestbookAbortRef = useRef<AbortController | null>(null);
  const busyActionsRef = useRef<Set<string>>(new Set());

  // Resource upload form
  const uploadFilesInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadDesc, setUploadDesc] = useState('');
  const [uploadCatId, setUploadCatId] = useState('');
  const [uploading, setUploading] = useState(false);

  // Game form
  const gameScreenshotInputRef = useRef<HTMLInputElement | null>(null);
  const [gameName, setGameName] = useState('');
  const [gamePlatform, setGamePlatform] = useState('PC');
  const [gameAccount, setGameAccount] = useState('');
  const [gameServer, setGameServer] = useState('');
  const [gameDesc, setGameDesc] = useState('');
  const [gameScreenshot, setGameScreenshot] = useState<File | null>(null);
  const [savingGame, setSavingGame] = useState(false);

  // Category form
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [creatingCategory, setCreatingCategory] = useState(false);

  // Settings form
  const siteTitleInputRef = useRef<HTMLInputElement | null>(null);
  const [siteTitle, setSiteTitle] = useState('');
  const [siteSubtitle, setSiteSubtitle] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [footerText, setFooterText] = useState('');
  const [settingsDirty, setSettingsDirty] = useState(false);
  const settingsDirtyRef = useRef(false);
  const settingsEditSeqRef = useRef(0);
  const [savingSettings, setSavingSettings] = useState(false);
  const [curPwd, setCurPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      authSessionSeqRef.current += 1;
      loadAllSeqRef.current += 1;
      loadGuestbookSeqRef.current += 1;
      loadAllAbortRef.current?.abort();
      loadAllAbortRef.current = null;
      loadGuestbookAbortRef.current?.abort();
      loadGuestbookAbortRef.current = null;
    };
  }, []);

  const loadGuestbook = async () => {
    const seq = ++loadGuestbookSeqRef.current;
    loadGuestbookAbortRef.current?.abort();
    const controller = new AbortController();
    loadGuestbookAbortRef.current = controller;
    setGuestbookLoading(true);
    try {
      const entries = await api.getGuestbook({ signal: controller.signal });
      if (!mountedRef.current || controller.signal.aborted || seq !== loadGuestbookSeqRef.current) return;
      setGuestbook(entries);
    } catch (err: unknown) {
      if (
        !mountedRef.current ||
        controller.signal.aborted ||
        isAbortError(err) ||
        seq !== loadGuestbookSeqRef.current
      ) {
        return;
      }
      notify(err instanceof Error ? err.message : '加载访客留言失败', 'error');
    } finally {
      if (loadGuestbookAbortRef.current === controller) {
        loadGuestbookAbortRef.current = null;
      }
      if (mountedRef.current && seq === loadGuestbookSeqRef.current) {
        setGuestbookLoading(false);
      }
    }
  };

  const loadAll = async () => {
    const seq = ++loadAllSeqRef.current;
    const gbSeq = ++loadGuestbookSeqRef.current;
    loadAllAbortRef.current?.abort();
    loadGuestbookAbortRef.current?.abort();
    const allController = new AbortController();
    const gbController = new AbortController();
    loadAllAbortRef.current = allController;
    loadGuestbookAbortRef.current = gbController;
    setLoadError(null);
    try {
      const [n, r, g, c] = await Promise.all([
        api.getNotes({ status: 'all', signal: allController.signal }),
        api.getResources({ signal: allController.signal }),
        api.getGames({ signal: allController.signal }),
        api.getCategories({ signal: allController.signal }),
      ]);
      if (!mountedRef.current || allController.signal.aborted || seq !== loadAllSeqRef.current) return;
      setNotes(n);
      setResources(r);
      setGames(g);
      setCategories(c);
      setLoadError(null);
    } catch (err: unknown) {
      if (
        !mountedRef.current ||
        allController.signal.aborted ||
        isAbortError(err) ||
        seq !== loadAllSeqRef.current
      ) {
        return;
      }
      const message = err instanceof Error ? err.message : '加载后台数据失败';
      setLoadError(message);
      notify(message, 'error');
    } finally {
      if (loadAllAbortRef.current === allController) {
        loadAllAbortRef.current = null;
      }
    }
    api
      .getGuestbook({ signal: gbController.signal })
      .then((entries) => {
        if (!mountedRef.current || gbController.signal.aborted || gbSeq !== loadGuestbookSeqRef.current) return;
        setGuestbook(entries);
      })
      .catch((err: unknown) => {
        if (gbController.signal.aborted || isAbortError(err)) return;
      })
      .finally(() => {
        if (loadGuestbookAbortRef.current === gbController) {
          loadGuestbookAbortRef.current = null;
        }
        if (mountedRef.current && gbSeq === loadGuestbookSeqRef.current) {
          setGuestbookLoading(false);
        }
      });
  };

  useEffect(() => {
    if (auth.authenticated) {
      loadAll();
    } else {
      authSessionSeqRef.current += 1;
      loadAllSeqRef.current += 1;
      loadGuestbookSeqRef.current += 1;
      loadAllAbortRef.current?.abort();
      loadAllAbortRef.current = null;
      loadGuestbookAbortRef.current?.abort();
      loadGuestbookAbortRef.current = null;
      setNotes([]);
      setResources([]);
      setGames([]);
      setCategories([]);
      setLoadError(null);
      setGuestbook([]);
      setGuestbookLoading(false);
    }
  }, [auth.authenticated]);

  useEffect(() => {
    if (auth.authenticated && tab === 'guestbook') {
      loadGuestbook();
    }
  }, [auth.authenticated, tab]);

  useEffect(() => {
    if (settings && !settingsDirtyRef.current) {
      setSiteTitle(settings.site_title);
      setSiteSubtitle(settings.site_subtitle);
      setOwnerName(settings.owner_name);
      setFooterText(settings.footer_text);
    }
  }, [settings]);

  const confirmDiscardSettings = () =>
    !settingsDirtyRef.current || window.confirm('小屋设置有未保存的修改，确定要离开吗？');

  const handleGuardedLinkClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      return;
    }
    if (!confirmDiscardSettings()) {
      e.preventDefault();
      return;
    }
    settingsDirtyRef.current = false;
    setSettingsDirty(false);
  };

  useEffect(() => {
    if (!settingsDirty) {
      registerNavigationGuard(null);
      return;
    }
    registerNavigationGuard(confirmDiscardSettings);
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!settingsDirtyRef.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      registerNavigationGuard(null);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [settingsDirty, registerNavigationGuard]);

  const handleResetSettings = () => {
    settingsEditSeqRef.current += 1;
    settingsDirtyRef.current = false;
    setSettingsDirty(false);
    if (settings) {
      setSiteTitle(settings.site_title);
      setSiteSubtitle(settings.site_subtitle);
      setOwnerName(settings.owner_name);
      setFooterText(settings.footer_text);
    }
    window.requestAnimationFrame(() => {
      if (!mountedRef.current) return;
      const target = siteTitleInputRef.current ?? document.getElementById('admin-site-title');
      if (target && target.isConnected) {
        target.focus();
      }
    });
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || busyActionsRef.current.has('login')) return;
    busyActionsRef.current.add('login');
    setLoggingIn(true);
    try {
      await api.login(password);
      if (!mountedRef.current) return;
      await refreshAuth();
      if (!mountedRef.current) return;
      await refreshSettings();
      if (!mountedRef.current) return;
      setPassword('');
      notify('登录成功，欢迎回到东东的小屋后台！');
    } catch (err: unknown) {
      if (mountedRef.current) {
        notify(err instanceof Error ? err.message : '登录失败', 'error');
      }
    } finally {
      busyActionsRef.current.delete('login');
      if (mountedRef.current) {
        setLoggingIn(false);
      }
    }
  };

  const handleLogout = async () => {
    if (busyActionsRef.current.has('logout')) return;
    if (!confirmDiscardSettings()) return;
    busyActionsRef.current.add('logout');
    setLoggingOut(true);
    authSessionSeqRef.current += 1;
    loadAllSeqRef.current += 1;
    loadGuestbookSeqRef.current += 1;
    loadAllAbortRef.current?.abort();
    loadAllAbortRef.current = null;
    loadGuestbookAbortRef.current?.abort();
    loadGuestbookAbortRef.current = null;
    try {
      await api.logout();
      if (mountedRef.current) {
        setNotes([]);
        setResources([]);
        setGames([]);
        setCategories([]);
        setGuestbook([]);
        setGuestbookLoading(false);
        settingsDirtyRef.current = false;
        setSettingsDirty(false);
      }
      await refreshAuth();
      await refreshSettings();
      if (mountedRef.current) {
        notify('已退出登录', 'info');
      }
    } catch (err: unknown) {
      if (mountedRef.current) {
        notify(err instanceof Error ? err.message : '操作失败', 'error');
      }
    } finally {
      busyActionsRef.current.delete('logout');
      if (mountedRef.current) {
        setLoggingOut(false);
      }
    }
  };

  const handleUploadResources = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyActionsRef.current.has('uploadResources')) return;
    if (!uploadFiles.length) {
      notify('请先选择要上传的文件', 'error');
      return;
    }
    const session = authSessionSeqRef.current;
    const fileCount = uploadFiles.length;
    busyActionsRef.current.add('uploadResources');
    setUploading(true);
    try {
      await api.uploadResources(uploadFiles, {
        title: uploadTitle,
        description: uploadDesc,
        category_id: uploadCatId ? Number(uploadCatId) : null,
        is_public: true,
      });
      if (!mountedRef.current || authSessionSeqRef.current !== session) return;
      setUploadFiles([]);
      if (uploadFilesInputRef.current) {
        uploadFilesInputRef.current.value = '';
      }
      setUploadTitle('');
      setUploadDesc('');
      await loadAll();
      if (!mountedRef.current || authSessionSeqRef.current !== session) return;
      await refreshSettings();
      if (!mountedRef.current || authSessionSeqRef.current !== session) return;
      notify(`成功上传 ${fileCount} 个资料文件！`);
    } catch (err: unknown) {
      if (mountedRef.current && authSessionSeqRef.current === session) {
        notify(err instanceof Error ? err.message : '上传失败', 'error');
      }
    } finally {
      busyActionsRef.current.delete('uploadResources');
      if (mountedRef.current) {
        setUploading(false);
      }
    }
  };

  const handleCreateGame = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyActionsRef.current.has('createGame')) return;
    if (!gameName.trim()) {
      notify('请填写游戏名称', 'error');
      return;
    }
    const session = authSessionSeqRef.current;
    busyActionsRef.current.add('createGame');
    setSavingGame(true);
    let uploadedScreenshotId: number | null = null;
    try {
      let screenshotId: number | null = null;
      if (gameScreenshot) {
        const uploaded = await api.uploadResources([gameScreenshot], {
          title: `${gameName.trim()} 账号截图`,
          is_public: true,
          is_inline_asset: true,
        });
        uploadedScreenshotId = uploaded[0]?.id ?? null;
        if (!mountedRef.current || authSessionSeqRef.current !== session) {
          if (uploadedScreenshotId !== null) {
            void api.deleteResource(uploadedScreenshotId).catch(() => {});
          }
          return;
        }
        screenshotId = uploadedScreenshotId;
      }
      await api.createGame({
        name: gameName.trim(),
        platform: gamePlatform.trim() || 'PC',
        account_id: gameAccount.trim(),
        server_info: gameServer.trim(),
        description: gameDesc.trim(),
        screenshot_resource_id: screenshotId,
        is_public: true,
      });
      uploadedScreenshotId = null;
      if (!mountedRef.current || authSessionSeqRef.current !== session) return;
      setGameName('');
      setGameAccount('');
      setGameServer('');
      setGameDesc('');
      setGameScreenshot(null);
      if (gameScreenshotInputRef.current) {
        gameScreenshotInputRef.current.value = '';
      }
      await loadAll();
      if (!mountedRef.current || authSessionSeqRef.current !== session) return;
      await refreshSettings();
      if (!mountedRef.current || authSessionSeqRef.current !== session) return;
      notify('已添加游戏名片到游戏机！');
    } catch (err: unknown) {
      if (uploadedScreenshotId !== null) {
        void api.deleteResource(uploadedScreenshotId).catch(() => {});
      }
      if (mountedRef.current && authSessionSeqRef.current === session) {
        notify(err instanceof Error ? err.message : '添加失败', 'error');
      }
    } finally {
      busyActionsRef.current.delete('createGame');
      if (mountedRef.current) {
        setSavingGame(false);
      }
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim() || busyActionsRef.current.has('createCategory')) return;
    const session = authSessionSeqRef.current;
    busyActionsRef.current.add('createCategory');
    setCreatingCategory(true);
    try {
      await api.createCategory({ name: catName.trim(), description: catDesc.trim() });
      if (!mountedRef.current || authSessionSeqRef.current !== session) return;
      setCatName('');
      setCatDesc('');
      await loadAll();
      if (!mountedRef.current || authSessionSeqRef.current !== session) return;
      await refreshSettings();
      if (!mountedRef.current || authSessionSeqRef.current !== session) return;
      notify('分类已创建');
    } catch (err: unknown) {
      if (mountedRef.current && authSessionSeqRef.current === session) {
        notify(err instanceof Error ? err.message : '创建失败', 'error');
      }
    } finally {
      busyActionsRef.current.delete('createCategory');
      if (mountedRef.current) setCreatingCategory(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyActionsRef.current.has('saveSettings')) return;
    const session = authSessionSeqRef.current;
    const editSeq = settingsEditSeqRef.current;
    busyActionsRef.current.add('saveSettings');
    setSavingSettings(true);
    try {
      await api.updateSettings({
        site_title: siteTitle,
        site_subtitle: siteSubtitle,
        owner_name: ownerName,
        footer_text: footerText,
      });
      if (!mountedRef.current || authSessionSeqRef.current !== session) return;
      if (settingsEditSeqRef.current === editSeq) {
        settingsDirtyRef.current = false;
        setSettingsDirty(false);
      }
      await refreshSettings();
      if (!mountedRef.current || authSessionSeqRef.current !== session) return;
      notify('站点设置已保存');
    } catch (err: unknown) {
      if (mountedRef.current && authSessionSeqRef.current === session) {
        notify(err instanceof Error ? err.message : '保存失败', 'error');
      }
    } finally {
      busyActionsRef.current.delete('saveSettings');
      if (mountedRef.current) setSavingSettings(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyActionsRef.current.has('changePassword')) return;
    const session = authSessionSeqRef.current;
    busyActionsRef.current.add('changePassword');
    setChangingPassword(true);
    try {
      await api.changePassword(curPwd, newPwd);
      if (!mountedRef.current || authSessionSeqRef.current !== session) return;
      setCurPwd('');
      setNewPwd('');
      await refreshAuth();
      if (!mountedRef.current || authSessionSeqRef.current !== session) return;
      notify('管理员密码修改成功');
    } catch (err: unknown) {
      if (mountedRef.current && authSessionSeqRef.current === session) {
        notify(err instanceof Error ? err.message : '修改失败', 'error');
      }
    } finally {
      busyActionsRef.current.delete('changePassword');
      if (mountedRef.current) setChangingPassword(false);
    }
  };

  const handleDeleteGuestbook = async (entry: GuestbookEntry) => {
    const key = `deleteGuestbook:${entry.id}`;
    if (busyActionsRef.current.has(key)) return;
    if (!confirm(`确定删除来自「${entry.nickname}」的这条访客留言吗？`)) return;
    const session = authSessionSeqRef.current;
    busyActionsRef.current.add(key);
    setDeletingGuestbookIds((prev) => {
      const next = new Set(prev);
      next.add(entry.id);
      return next;
    });
    try {
      await api.deleteGuestbook(entry.id);
      if (!mountedRef.current || authSessionSeqRef.current !== session) return;
      setGuestbook((prev) => prev.filter((item) => item.id !== entry.id));
      notify('访客留言已删除');
    } catch (err: unknown) {
      if (mountedRef.current && authSessionSeqRef.current === session) {
        notify(err instanceof Error ? err.message : '删除留言失败', 'error');
      }
    } finally {
      busyActionsRef.current.delete(key);
      if (mountedRef.current) {
        setDeletingGuestbookIds((prev) => {
          if (!prev.has(entry.id)) return prev;
          const next = new Set(prev);
          next.delete(entry.id);
          return next;
        });
      }
    }
  };

  if (IS_STATIC_MODE) {
    const handleStaticUnlock = (e: React.FormEvent) => {
      e.preventDefault();
      if (staticPwd.trim() === 'admin123') {
        setStaticUnlocked(true);
        setStaticErr(null);
        setStaticPwd('');
        try {
          sessionStorage.setItem('dongdong_static_admin_ok', '1');
        } catch {
          // ignore
        }
        notify('管理员作弊台已解锁！');
      } else {
        setStaticErr('密码不正确（默认密码：admin123）');
      }
    };

    const handleStaticLock = () => {
      setStaticUnlocked(false);
      try {
        sessionStorage.removeItem('dongdong_static_admin_ok');
      } catch {
        // ignore
      }
      notify('已退出管理员模式', 'info');
    };

    if (!staticUnlocked) {
      return (
        <div data-px-theme="zhaosheng" className="mx-auto flex min-h-[75dvh] max-w-md items-center px-4 py-8">
          <form
            onSubmit={handleStaticUnlock}
            className="px-modal w-full"
            aria-modal="false"
            data-no-fullscreen="true"
          >
            <div className="px-modal-head">
              <div className="flex items-center gap-2 text-xs font-black sm:text-sm">
                <KeyRound className="h-4 w-4 text-[#f7df99]" />
                <span>屋主后台 · 管理员验证</span>
              </div>
              <Link to="/" className="px-btn text-[11px]">
                回小屋
              </Link>
            </div>
            <div className="space-y-3.5 p-5">
              <p className="text-xs leading-relaxed opacity-85">
                输入管理员密码解锁全站数值作弊台（自由调整蜜罐币、宿舍战绩、地牢全武器、收藏图鉴、副本净化与任意存档字段）。
              </p>
              <label htmlFor="admin-static-password" className="sr-only">
                管理员密码
              </label>
              <input
                id="admin-static-password"
                type="password"
                value={staticPwd}
                aria-invalid={Boolean(staticErr)}
                aria-describedby={staticErr ? 'admin-static-error' : undefined}
                onChange={(e) => {
                  setStaticPwd(e.target.value);
                  if (staticErr) setStaticErr(null);
                }}
                placeholder="输入管理员密码（默认 admin123）"
                className="w-full border-2 border-[#a88339] bg-[#0c0c12] px-3 py-2 text-sm font-bold text-[#f7df99] placeholder:text-[#b8a782]/85 outline-none focus:border-[#f2d27e]"
              />
              {staticErr && (
                <div
                  id="admin-static-error"
                  role="alert"
                  className="border border-rose-500/70 bg-rose-950/60 px-3 py-1.5 text-xs font-bold text-rose-200"
                >
                  {staticErr}
                </div>
              )}
              <button type="submit" className="px-btn px-btn-accent w-full py-2.5 text-xs">
                <Crown className="h-4 w-4" />
                <span>解锁上帝作弊面板</span>
              </button>
            </div>
          </form>
        </div>
      );
    }

    return (
      <div data-px-theme="zhaosheng" className="mx-auto max-w-5xl px-3 py-6 sm:px-6">
        <div className="px-hud-bar mb-5 w-full flex-wrap justify-between px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <Crown className="h-4 w-4 text-[#f7df99]" />
            <span className="text-sm font-black">屋主后台 · 上帝作弊台</span>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/" className="px-btn px-btn-accent">
              🏡 返回小屋
            </Link>
            <button type="button" onClick={handleStaticLock} className="px-btn">
              <LogOut className="h-3.5 w-3.5" />
              <span>锁定</span>
            </button>
          </div>
        </div>
        <AdminCheatPanel onNotify={(m) => notify(m)} />
      </div>
    );
  }

  if (auth.loading) {
    return <div className="mx-auto max-w-4xl px-4 py-16 text-center text-sm text-zinc-500 dark:text-zinc-400">加载中...</div>;
  }

  if (!auth.authenticated) {
    return (
      <div className="mx-auto flex min-h-[70dvh] max-w-md items-center px-4 py-12">
        <form
          onSubmit={handleLogin}
          className="pixel-panel w-full rounded-2xl bg-white p-7 dark:bg-zinc-900"
        >
          <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
            <KeyRound className="h-5 w-5" />
            <span className="text-xs font-black uppercase">Admin Login</span>
          </div>
          <h1 className="mt-2 text-xl font-black text-zinc-900 dark:text-zinc-50">
            登录东东的小屋后台
          </h1>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-300">
            登录后可在线写笔记、上传书架资料（PDF/Word/PPT/图片）以及添加游戏账号截图。
          </p>

          {auth.isDefaultPassword && (
            <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
              初始默认密码：<code className="font-mono font-bold">admin123</code>（登录后可在设置中修改）
            </div>
          )}

          <div className="mt-5">
            <label htmlFor="admin-password" className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
              管理员密码
            </label>
            <input
              id="admin-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入密码..."
              autoFocus
              className="mt-1.5 w-full rounded-xl border-2 border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-indigo-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:focus:border-indigo-400 dark:focus:bg-zinc-900"
            />
          </div>

          <button
            type="submit"
            disabled={loggingIn}
            className="pixel-btn mt-5 w-full rounded-xl bg-amber-400 py-2.5 text-sm font-black text-amber-950 hover:bg-amber-300 disabled:opacity-60"
          >
            {loggingIn ? '登录中...' : '进入管理后台'}
          </button>
        </form>
      </div>
    );
  }

  const tabs: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'cheats', label: '👑 作弊面板', icon: Crown },
    { id: 'notes', label: `笔记 (${notes.length})`, icon: BookOpen },
    { id: 'resources', label: `书架资料 (${resources.length})`, icon: FolderDown },
    { id: 'games', label: `游戏机 (${games.length})`, icon: Gamepad2 },
    { id: 'categories', label: `分类 (${categories.length})`, icon: Tag },
    { id: 'guestbook', label: `访客留言 (${guestbook.length})`, icon: Mail },
    { id: 'settings', label: '小屋设置', icon: Settings },
  ];

  const normalizedGuestbookQuery = guestbookQuery.trim().toLowerCase();
  const filteredGuestbook = normalizedGuestbookQuery
    ? guestbook.filter((entry) =>
        [entry.nickname, entry.title_badge, entry.message, entry.species_emoji]
          .filter(Boolean)
          .some((field) => field.toLowerCase().includes(normalizedGuestbookQuery))
      )
    : guestbook;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-zinc-900 dark:text-zinc-50">
            🏡 东东的小屋 · 管理后台
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-300">
            随时整理你的笔记、书架文档和游戏账号名片
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/admin/notes/new"
            onClick={handleGuardedLinkClick}
            className="pixel-btn inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-black text-white hover:bg-indigo-500"
          >
            <PenSquare className="h-4 w-4" />
            写新笔记
          </Link>
          <button
            type="button"
            disabled={loggingOut}
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <LogOut className="h-4 w-4" />
            {loggingOut ? '退出中...' : '退出'}
          </button>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300"
        >
          <span>后台数据加载失败：{loadError}</span>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200 dark:hover:bg-rose-900"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            重试
          </button>
        </div>
      )}

      {/* Tabs */}
      <div role="tablist" aria-label="后台管理分类" className="mt-6 flex flex-wrap gap-2">
        {tabs.map((t, index) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              id={`admin-tab-${t.id}`}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              aria-controls="admin-tabpanel"
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => setTab(t.id)}
              onKeyDown={(e) => {
                if (e.defaultPrevented || e.nativeEvent.isComposing || e.keyCode === 229) return;
                if (e.altKey || e.ctrlKey || e.metaKey) return;
                let nextIndex: number | null = null;
                if (e.key === 'ArrowRight') {
                  nextIndex = (index + 1) % tabs.length;
                } else if (e.key === 'ArrowLeft') {
                  nextIndex = (index - 1 + tabs.length) % tabs.length;
                } else if (e.key === 'Home') {
                  nextIndex = 0;
                } else if (e.key === 'End') {
                  nextIndex = tabs.length - 1;
                }
                if (nextIndex !== null) {
                  e.preventDefault();
                  setTab(tabs[nextIndex].id);
                  tabRefs.current[nextIndex]?.focus();
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                tab === t.id
                  ? 'pixel-btn bg-amber-400 text-amber-950'
                  : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div
        id="admin-tabpanel"
        role="tabpanel"
        aria-labelledby={`admin-tab-${tab}`}
        className="mt-6"
      >
        {tab === 'cheats' && <AdminCheatPanel onNotify={(m) => notify(m)} />}

        {tab === 'notes' && (
          <div className="pixel-panel overflow-hidden rounded-2xl bg-white dark:bg-zinc-900">
            {notes.length === 0 ? (
              <div className="p-10 text-center text-sm text-zinc-500 dark:text-zinc-300">还没有笔记，点击右上角「写新笔记」开始创作！</div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {notes.map((n) => (
                  <div key={n.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span
                          className={`rounded px-1.5 py-0.5 font-bold ${
                            n.is_published
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}
                        >
                          {n.is_published ? '公开' : '草稿'}
                        </span>
                        {n.category_name && <span className="text-zinc-500 dark:text-zinc-400">{n.category_name}</span>}
                        <span className="text-zinc-400">{formatDate(n.updated_at)}</span>
                      </div>
                      <Link
                        to={`/notes/${n.id}`}
                        onClick={handleGuardedLinkClick}
                        className="mt-1 block truncate text-sm font-bold text-zinc-900 hover:text-indigo-600 dark:text-zinc-100 dark:hover:text-indigo-400"
                      >
                        {n.title}
                      </Link>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        to={`/admin/notes/${n.id}/edit`}
                        onClick={handleGuardedLinkClick}
                        className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        编辑
                      </Link>
                      <button
                        type="button"
                        aria-label={`删除笔记 ${n.title}`}
                        disabled={deletingNoteIds.has(n.id)}
                        onClick={async () => {
                          const key = `deleteNote:${n.id}`;
                          if (busyActionsRef.current.has(key)) return;
                          if (!confirm(`确定删除笔记「${n.title}」吗？`)) return;
                          const session = authSessionSeqRef.current;
                          busyActionsRef.current.add(key);
                          setDeletingNoteIds((prev) => {
                            const next = new Set(prev);
                            next.add(n.id);
                            return next;
                          });
                          try {
                            await api.deleteNote(n.id);
                            if (!mountedRef.current || authSessionSeqRef.current !== session) return;
                            await loadAll();
                            if (!mountedRef.current || authSessionSeqRef.current !== session) return;
                            await refreshSettings();
                            if (!mountedRef.current || authSessionSeqRef.current !== session) return;
                            notify('笔记已删除');
                          } catch (err: unknown) {
                            if (mountedRef.current && authSessionSeqRef.current === session) {
                              notify(err instanceof Error ? err.message : '操作失败', 'error');
                            }
                          } finally {
                            busyActionsRef.current.delete(key);
                            if (mountedRef.current) {
                              setDeletingNoteIds((prev) => {
                                if (!prev.has(n.id)) return prev;
                                const next = new Set(prev);
                                next.delete(n.id);
                                return next;
                              });
                            }
                          }
                        }}
                        className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/60"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'resources' && (
          <div className="space-y-6">
            <form
              onSubmit={handleUploadResources}
              className="pixel-panel rounded-2xl bg-white p-5 dark:bg-zinc-900"
            >
              <h2 className="flex items-center gap-2 text-sm font-black text-zinc-900 dark:text-zinc-100">
                <Upload className="h-4 w-4 text-indigo-600" />
                上传资料到书架（支持 PDF / Word / PPT / Excel / 图片 / 压缩包）
              </h2>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  ref={uploadFilesInputRef}
                  type="file"
                  aria-label="选择要上传的资料文件"
                  multiple
                  onChange={(e) => setUploadFiles(Array.from(e.target.files || []))}
                  className="w-full min-w-0 rounded-xl border border-zinc-200 bg-zinc-50 p-2 text-xs text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-indigo-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:focus:bg-zinc-900"
                />
                <input
                  type="text"
                  aria-label="资料显示标题"
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="显示标题（单文件可选，留空用原文件名）"
                  className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-indigo-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:focus:bg-zinc-900"
                />
                <select
                  aria-label="资料分类"
                  value={uploadCatId}
                  onChange={(e) => setUploadCatId(e.target.value)}
                  className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-indigo-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:focus:bg-zinc-900 dark:[color-scheme:dark]"
                >
                  <option value="">不指定分类</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="mt-3 flex flex-col gap-3 sm:flex-row">
                <input
                  type="text"
                  aria-label="资料简介说明"
                  value={uploadDesc}
                  onChange={(e) => setUploadDesc(e.target.value)}
                  placeholder="资料简介说明（可选）"
                  className="flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-indigo-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:focus:bg-zinc-900"
                />
                <button
                  type="submit"
                  disabled={uploading}
                  className="pixel-btn inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-5 py-2 text-xs font-black text-amber-950 hover:bg-amber-300 disabled:opacity-60"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {uploading ? '上传中...' : `上传 (${uploadFiles.length})`}
                </button>
              </div>
            </form>

            <div className="pixel-panel divide-y divide-zinc-100 overflow-hidden rounded-2xl bg-white dark:divide-zinc-800 dark:bg-zinc-900">
              {resources.map((r) => {
                const safeDownloadUrl = sanitizeSafeResourceUrl(r.download_url);
                return (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <div
                      className="truncate break-words text-sm font-bold text-zinc-900 dark:text-zinc-100"
                      title={r.title}
                    >
                      {r.title}
                    </div>
                    <div className="flex min-w-0 flex-wrap items-center gap-x-1 text-xs text-zinc-500 dark:text-zinc-400">
                      <span className="max-w-full truncate break-words" title={r.original_name}>
                        {r.original_name}
                      </span>
                      <span className="shrink-0">
                        · {formatBytes(r.file_size)} · {r.downloads} 次下载
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {safeDownloadUrl && (
                      <a
                        href={safeDownloadUrl}
                        download={r.original_name || true}
                        className="rounded-lg border border-zinc-200 px-3 py-1 text-xs font-semibold text-zinc-700 dark:border-zinc-700 dark:text-zinc-200"
                      >
                        下载
                      </a>
                    )}
                    <button
                      type="button"
                      aria-label={`删除资料 ${r.title}`}
                      disabled={deletingResourceIds.has(r.id)}
                      onClick={async () => {
                        const key = `deleteResource:${r.id}`;
                        if (busyActionsRef.current.has(key)) return;
                        if (!confirm(`确定删除资料「${r.title}」吗？`)) return;
                        const session = authSessionSeqRef.current;
                        busyActionsRef.current.add(key);
                        setDeletingResourceIds((prev) => {
                          const next = new Set(prev);
                          next.add(r.id);
                          return next;
                        });
                        try {
                          await api.deleteResource(r.id);
                          if (!mountedRef.current || authSessionSeqRef.current !== session) return;
                          await loadAll();
                          if (!mountedRef.current || authSessionSeqRef.current !== session) return;
                          await refreshSettings();
                          if (!mountedRef.current || authSessionSeqRef.current !== session) return;
                          notify('资料已删除');
                        } catch (err: unknown) {
                          if (mountedRef.current && authSessionSeqRef.current === session) {
                            notify(err instanceof Error ? err.message : '操作失败', 'error');
                          }
                        } finally {
                          busyActionsRef.current.delete(key);
                          if (mountedRef.current) {
                            setDeletingResourceIds((prev) => {
                              if (!prev.has(r.id)) return prev;
                              const next = new Set(prev);
                              next.delete(r.id);
                              return next;
                            });
                          }
                        }
                      }}
                      className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs text-rose-600 disabled:opacity-50 dark:border-rose-900 dark:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'games' && (
          <div className="space-y-6">
            <form
              onSubmit={handleCreateGame}
              className="pixel-panel rounded-2xl bg-white p-5 dark:bg-zinc-900"
            >
              <h2 className="flex items-center gap-2 text-sm font-black text-zinc-900 dark:text-zinc-100">
                <Gamepad2 className="h-4 w-4 text-rose-600" />
                添加游戏账号名片与截图
              </h2>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <input
                  type="text"
                  aria-label="游戏名称"
                  value={gameName}
                  onChange={(e) => setGameName(e.target.value)}
                  placeholder="游戏名称（如：原神 / Steam）*"
                  className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-indigo-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:focus:bg-zinc-900"
                />
                <input
                  type="text"
                  aria-label="游戏平台"
                  value={gamePlatform}
                  onChange={(e) => setGamePlatform(e.target.value)}
                  placeholder="平台（PC / Switch / 手机）"
                  className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-indigo-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:focus:bg-zinc-900"
                />
                <input
                  type="text"
                  aria-label="游戏账号或UID"
                  value={gameAccount}
                  onChange={(e) => setGameAccount(e.target.value)}
                  placeholder="UID / 好友码 / 游戏 ID"
                  className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-indigo-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:focus:bg-zinc-900"
                />
                <input
                  type="text"
                  aria-label="区服或在线时间"
                  value={gameServer}
                  onChange={(e) => setGameServer(e.target.value)}
                  placeholder="区服 / 在线时间"
                  className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-indigo-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:focus:bg-zinc-900"
                />
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  aria-label="游戏名片简介"
                  value={gameDesc}
                  onChange={(e) => setGameDesc(e.target.value)}
                  placeholder="简介 / 欢迎一起开黑的话"
                  className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-indigo-500 focus:bg-white sm:col-span-2 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:focus:bg-zinc-900"
                />
                <input
                  ref={gameScreenshotInputRef}
                  type="file"
                  aria-label="上传游戏账号截图"
                  accept="image/*"
                  onChange={(e) => setGameScreenshot(e.target.files?.[0] || null)}
                  className="w-full min-w-0 rounded-xl border border-zinc-200 bg-zinc-50 p-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-indigo-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:focus:bg-zinc-900"
                />
              </div>
              <button
                type="submit"
                disabled={savingGame}
                className="pixel-btn mt-4 inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-5 py-2 text-xs font-black text-white hover:bg-rose-400 disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                {savingGame ? '保存中...' : '添加到游戏机'}
              </button>
            </form>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {games.map((g) => {
                const safeScreenshotUrl = sanitizeSafeResourceUrl(g.screenshot_url, {
                  allowDataImage: true,
                });
                return (
                <div
                  key={g.id}
                  className="pixel-panel flex items-center justify-between gap-3 rounded-2xl bg-white p-4 dark:bg-zinc-900"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {safeScreenshotUrl && (
                      <img
                        src={safeScreenshotUrl}
                        alt={g.name}
                        className="h-14 w-24 shrink-0 rounded-lg object-cover"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="truncate text-sm font-black text-zinc-900 dark:text-zinc-100">
                        {g.name}
                      </div>
                      <div className="truncate font-mono text-xs text-indigo-600 dark:text-amber-300">
                        {g.account_id || '未填写 ID'}
                      </div>
                      <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">{g.server_info}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`删除游戏 ${g.name}`}
                    disabled={deletingGameIds.has(g.id)}
                    onClick={async () => {
                      const key = `deleteGame:${g.id}`;
                      if (busyActionsRef.current.has(key)) return;
                      if (!confirm(`确定删除游戏「${g.name}」吗？`)) return;
                      const session = authSessionSeqRef.current;
                      busyActionsRef.current.add(key);
                      setDeletingGameIds((prev) => {
                        const next = new Set(prev);
                        next.add(g.id);
                        return next;
                      });
                      try {
                        await api.deleteGame(g.id);
                        if (!mountedRef.current || authSessionSeqRef.current !== session) return;
                        await loadAll();
                        if (!mountedRef.current || authSessionSeqRef.current !== session) return;
                        await refreshSettings();
                        if (!mountedRef.current || authSessionSeqRef.current !== session) return;
                        notify('已删除该游戏名片');
                      } catch (err: unknown) {
                        if (mountedRef.current && authSessionSeqRef.current === session) {
                          notify(err instanceof Error ? err.message : '操作失败', 'error');
                        }
                      } finally {
                        busyActionsRef.current.delete(key);
                        if (mountedRef.current) {
                          setDeletingGameIds((prev) => {
                            if (!prev.has(g.id)) return prev;
                            const next = new Set(prev);
                            next.delete(g.id);
                            return next;
                          });
                        }
                      }
                    }}
                    className="rounded-lg border border-rose-200 p-2 text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/60"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'categories' && (
          <div className="space-y-5">
            <form
              onSubmit={handleCreateCategory}
              className="pixel-panel flex flex-wrap gap-3 rounded-2xl bg-white p-5 dark:bg-zinc-900"
            >
              <input
                type="text"
                aria-label="新分类名称"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="新分类名称"
                className="min-w-0 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-indigo-500 focus:bg-white sm:w-auto dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:focus:bg-zinc-900"
              />
              <input
                type="text"
                aria-label="分类简介"
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                placeholder="分类简介（可选）"
                className="min-w-0 w-full flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-indigo-500 focus:bg-white sm:w-auto dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:focus:bg-zinc-900"
              />
              <button
                type="submit"
                disabled={creatingCategory}
                className="pixel-btn rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-amber-950 disabled:opacity-60"
              >
                {creatingCategory ? '创建中...' : '新增分类'}
              </button>
            </form>

            <div className="pixel-panel divide-y divide-zinc-100 rounded-2xl bg-white dark:divide-zinc-800 dark:bg-zinc-900">
              {categories.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <div className="break-words text-sm font-bold text-zinc-900 dark:text-zinc-100">{c.name}</div>
                    <div className="break-words text-xs text-zinc-500 dark:text-zinc-400">
                      {c.description || '无简介'} · {c.note_count ?? 0} 篇笔记 · {c.resource_count ?? 0} 份资料
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`删除分类 ${c.name}`}
                    disabled={deletingCategoryIds.has(c.id)}
                    onClick={async () => {
                      const key = `deleteCategory:${c.id}`;
                      if (busyActionsRef.current.has(key)) return;
                      if (!confirm(`确定删除分类「${c.name}」吗？`)) return;
                      const session = authSessionSeqRef.current;
                      busyActionsRef.current.add(key);
                      setDeletingCategoryIds((prev) => {
                        const next = new Set(prev);
                        next.add(c.id);
                        return next;
                      });
                      try {
                        await api.deleteCategory(c.id);
                        if (!mountedRef.current || authSessionSeqRef.current !== session) return;
                        setUploadCatId((prev) => (prev === String(c.id) ? '' : prev));
                        await loadAll();
                        if (!mountedRef.current || authSessionSeqRef.current !== session) return;
                        await refreshSettings();
                        if (!mountedRef.current || authSessionSeqRef.current !== session) return;
                        notify('分类已删除');
                      } catch (err: unknown) {
                        if (mountedRef.current && authSessionSeqRef.current === session) {
                          notify(err instanceof Error ? err.message : '操作失败', 'error');
                        }
                      } finally {
                        busyActionsRef.current.delete(key);
                        if (mountedRef.current) {
                          setDeletingCategoryIds((prev) => {
                            if (!prev.has(c.id)) return prev;
                            const next = new Set(prev);
                            next.delete(c.id);
                            return next;
                          });
                        }
                      }
                    }}
                    className="shrink-0 rounded-lg border border-rose-200 p-2 text-rose-600 disabled:opacity-50 dark:border-rose-900 dark:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'guestbook' && (
          <div className="space-y-5">
            <div className="pixel-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-5 dark:bg-zinc-900">
              <div>
                <h2 className="text-sm font-black text-zinc-900 dark:text-zinc-100">
                  📮 访客留言板审核管理
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  共 {guestbook.length} 张明信片留言
                  {normalizedGuestbookQuery ? ` · 当前筛选显示 ${filteredGuestbook.length} 条` : ''}
                </p>
              </div>
              <div className="flex flex-1 flex-wrap items-center justify-end gap-2 sm:flex-initial">
                <div className="relative min-w-[220px] flex-1 sm:w-64 sm:flex-initial">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    aria-label="搜索访客留言"
                    value={guestbookQuery}
                    onChange={(e) => setGuestbookQuery(e.target.value)}
                    placeholder="搜索昵称、头衔或留言内容..."
                    className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2 pl-8 pr-3 text-xs text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-indigo-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:focus:bg-zinc-900"
                  />
                </div>
                <button
                  type="button"
                  onClick={loadGuestbook}
                  disabled={guestbookLoading}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${guestbookLoading ? 'animate-spin' : ''}`} />
                  刷新
                </button>
              </div>
            </div>

            <div className="pixel-panel overflow-hidden rounded-2xl bg-white dark:bg-zinc-900">
              {guestbookLoading && guestbook.length === 0 ? (
                <div className="p-10 text-center text-sm text-zinc-500 dark:text-zinc-400">正在加载访客留言...</div>
              ) : filteredGuestbook.length === 0 ? (
                <div className="p-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
                  {normalizedGuestbookQuery ? '没有匹配的访客留言' : '访客留言板暂时还没有明信片'}
                </div>
              ) : (
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {filteredGuestbook.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex flex-wrap items-start justify-between gap-4 p-4"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <div
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-xl dark:border-amber-900/60 dark:bg-amber-950/40"
                          title={entry.species_emoji}
                        >
                          {entry.species_emoji || '🐾'}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="text-sm font-black text-zinc-900 dark:text-zinc-100">
                              {entry.nickname}
                            </span>
                            {entry.title_badge && (
                              <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                                {entry.title_badge}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1 text-rose-500 dark:text-rose-400">
                              <Heart className="h-3.5 w-3.5" />
                              {entry.likes}
                            </span>
                            <span className="text-zinc-400">
                              {entry.created_at ? entry.created_at.replace('T', ' ').slice(0, 16) : ''}
                            </span>
                          </div>
                          <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-700 dark:text-zinc-200">
                            {entry.message}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={deletingGuestbookIds.has(entry.id)}
                        onClick={() => handleDeleteGuestbook(entry)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-rose-500 disabled:opacity-60 dark:bg-rose-600 dark:hover:bg-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {deletingGuestbookIds.has(entry.id) ? '删除中...' : '删除'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'settings' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <form
              onSubmit={handleSaveSettings}
              className="pixel-panel space-y-4 rounded-2xl bg-white p-6 dark:bg-zinc-900"
            >
              <h2 className="text-sm font-black text-zinc-900 dark:text-zinc-100">小屋基本信息</h2>
              <div>
                <label htmlFor="admin-site-title" className="text-xs font-bold text-zinc-600 dark:text-zinc-400">
                  网站名称
                </label>
                <input
                  id="admin-site-title"
                  ref={siteTitleInputRef}
                  type="text"
                  value={siteTitle}
                  onChange={(e) => {
                    settingsEditSeqRef.current += 1;
                    settingsDirtyRef.current = true;
                    setSettingsDirty(true);
                    setSiteTitle(e.target.value);
                  }}
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-indigo-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:focus:bg-zinc-900"
                />
              </div>
              <div>
                <label htmlFor="admin-owner-name" className="text-xs font-bold text-zinc-600 dark:text-zinc-400">
                  屋主昵称
                </label>
                <input
                  id="admin-owner-name"
                  type="text"
                  value={ownerName}
                  onChange={(e) => {
                    settingsEditSeqRef.current += 1;
                    settingsDirtyRef.current = true;
                    setSettingsDirty(true);
                    setOwnerName(e.target.value);
                  }}
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-indigo-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:focus:bg-zinc-900"
                />
              </div>
              <div>
                <label htmlFor="admin-site-subtitle" className="text-xs font-bold text-zinc-600 dark:text-zinc-400">
                  欢迎语
                </label>
                <textarea
                  id="admin-site-subtitle"
                  rows={2}
                  value={siteSubtitle}
                  onChange={(e) => {
                    settingsEditSeqRef.current += 1;
                    settingsDirtyRef.current = true;
                    setSettingsDirty(true);
                    setSiteSubtitle(e.target.value);
                  }}
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-indigo-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:focus:bg-zinc-900"
                />
              </div>
              <div>
                <label htmlFor="admin-footer-text" className="text-xs font-bold text-zinc-600 dark:text-zinc-400">
                  页脚文字
                </label>
                <input
                  id="admin-footer-text"
                  type="text"
                  value={footerText}
                  onChange={(e) => {
                    settingsEditSeqRef.current += 1;
                    settingsDirtyRef.current = true;
                    setSettingsDirty(true);
                    setFooterText(e.target.value);
                  }}
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-indigo-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:focus:bg-zinc-900"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="pixel-btn rounded-xl bg-amber-400 px-5 py-2 text-xs font-black text-amber-950 disabled:opacity-60"
                >
                  {savingSettings ? '保存中...' : '保存设置'}
                </button>
                {settingsDirty && settings && (
                  <button
                    type="button"
                    disabled={savingSettings}
                    onClick={handleResetSettings}
                    className="rounded-xl border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    重置未保存修改
                  </button>
                )}
              </div>
            </form>

            <form
              onSubmit={handleChangePassword}
              className="pixel-panel space-y-4 rounded-2xl bg-white p-6 dark:bg-zinc-900"
            >
              <h2 className="text-sm font-black text-zinc-900 dark:text-zinc-100">修改管理员密码</h2>
              <div>
                <label htmlFor="admin-current-password" className="text-xs font-bold text-zinc-600 dark:text-zinc-400">
                  当前密码
                </label>
                <input
                  id="admin-current-password"
                  type="password"
                  value={curPwd}
                  onChange={(e) => setCurPwd(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-indigo-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:focus:bg-zinc-900"
                />
              </div>
              <div>
                <label htmlFor="admin-new-password" className="text-xs font-bold text-zinc-600 dark:text-zinc-400">
                  新密码（至少 6 位）
                </label>
                <input
                  id="admin-new-password"
                  type="password"
                  value={newPwd}
                  onChange={(e) => setNewPwd(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-indigo-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:focus:bg-zinc-900"
                />
              </div>
              <button
                type="submit"
                disabled={changingPassword}
                className="pixel-btn rounded-xl bg-zinc-900 px-5 py-2 text-xs font-black text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900"
              >
                {changingPassword ? '更新中...' : '更新密码'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
