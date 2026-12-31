import type {
  AuthState,
  Category,
  FileType,
  GameItem,
  NoteDetail,
  NoteSummary,
  ResourceItem,
  SiteSettings,
  TagItem,
} from '../types';
import { ApiError, parsePositiveNoteId } from './apiShared';
import { EDITION } from './editionConfig';
import { resolveStaticAssetUrl, STARTER_GUESTBOOK_ENTRIES, staticApi } from './staticApi';

export { ApiError, parsePositiveNoteId, STARTER_GUESTBOOK_ENTRIES };

const isNativeCapacitor =
  typeof window !== 'undefined' &&
  Boolean(
    (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
  );

export const IS_STATIC_MODE =
  import.meta.env.VITE_STATIC_MODE === 'true' ||
  EDITION.target !== 'web' ||
  isNativeCapacitor;

const BACKEND_OFFLINE_BREAKER_MS = 60_000;
const REQUEST_TIMEOUT_MS = 15_000;
const UNREACHABLE_NON_JSON_STATUSES: ReadonlySet<number> = new Set([200, 404, 405, 500, 502, 503, 504]);

let backendOfflineUntil = 0;
let lastKnownAuthenticated = false;
let lastServedFromStaticFallback = false;

export function isBackendOfflineFallbackActive(): boolean {
  return Date.now() < backendOfflineUntil;
}

export function markBackendOffline(durationMs: number = BACKEND_OFFLINE_BREAKER_MS): void {
  backendOfflineUntil = Date.now() + durationMs;
}

export function clearBackendOffline(): void {
  backendOfflineUntil = 0;
  lastServedFromStaticFallback = false;
}

export function getNoteDownloadUrl(noteId: number | string): string {
  const safeId = parsePositiveNoteId(noteId);
  if (IS_STATIC_MODE || isBackendOfflineFallbackActive() || lastServedFromStaticFallback) {
    return resolveStaticAssetUrl(`static-data/notes/${safeId}.md`);
  }
  return `/api/notes/${safeId}/download`;
}

export type GuestbookCardColor = 'cream' | 'sakura' | 'sky' | 'mint';

export interface GuestbookEntry {
  id: number;
  nickname: string;
  species_emoji: string;
  title_badge: string;
  mood_sticker: string;
  card_color: GuestbookCardColor;
  message: string;
  likes: number;
  created_at: string;
}

export interface CreateGuestbookPayload {
  nickname: string;
  species_emoji?: string;
  title_badge?: string;
  mood_sticker?: string;
  card_color?: GuestbookCardColor;
  message: string;
}

export function isAbortError(err: unknown): boolean {
  return (
    (typeof DOMException !== 'undefined' &&
      err instanceof DOMException &&
      err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  );
}

export function isBackendUnreachableError(err: unknown): boolean {
  if (isAbortError(err)) return false;
  if (err instanceof ApiError) {
    return !err.isJson && UNREACHABLE_NON_JSON_STATUSES.has(err.status);
  }
  if (err instanceof TypeError) return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  return false;
}

async function withStaticFallback<T>(
  liveFn: () => Promise<T>,
  staticFn: () => Promise<T>
): Promise<T> {
  if (isBackendOfflineFallbackActive()) {
    try {
      const result = await staticFn();
      lastServedFromStaticFallback = true;
      return result;
    } catch (staticErr) {
      if (isAbortError(staticErr) || (staticErr instanceof ApiError && staticErr.isJson)) {
        throw staticErr;
      }
      return await liveFn();
    }
  }
  try {
    return await liveFn();
  } catch (err) {
    if (!isBackendUnreachableError(err)) {
      throw err;
    }
    markBackendOffline();
    try {
      const result = await staticFn();
      lastServedFromStaticFallback = true;
      return result;
    } catch (staticErr) {
      if (isAbortError(staticErr) || (staticErr instanceof ApiError && staticErr.isJson)) {
        throw staticErr;
      }
      throw err;
    }
  }
}

export interface RequestSignalOptions {
  signal?: AbortSignal;
}

export interface GetNoteOptions {
  noView?: boolean;
  signal?: AbortSignal;
}

function resolveSignal(input?: AbortSignal | RequestSignalOptions): AbortSignal | undefined {
  if (!input) return undefined;
  if (typeof AbortSignal !== 'undefined' && input instanceof AbortSignal) return input;
  if ('aborted' in input && typeof input.aborted === 'boolean') return input as AbortSignal;
  return (input as RequestSignalOptions).signal;
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const isFormData =
    typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers = new Headers(options.headers);
  if (options.body !== undefined && !isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const externalSignal = options.signal;
  const useTimeout = !isFormData && typeof AbortController !== 'undefined';
  let controller: AbortController | null = null;
  let timedOut = false;
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  let onExternalAbort: (() => void) | null = null;

  if (useTimeout) {
    controller = new AbortController();
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort(externalSignal.reason);
      } else {
        onExternalAbort = () => {
          controller?.abort(externalSignal.reason);
        };
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }
    if (!externalSignal?.aborted) {
      timeoutId = setTimeout(() => {
        timedOut = true;
        controller?.abort();
      }, REQUEST_TIMEOUT_MS);
    }
  }

  try {
    let res: Response;
    try {
      res = await fetch(url, {
        credentials: 'include',
        ...options,
        headers,
        signal: controller ? controller.signal : externalSignal,
      });
    } catch (fetchErr) {
      if (timedOut && !externalSignal?.aborted) {
        throw new ApiError('请求超时，后端服务无响应', 504, false);
      }
      throw fetchErr;
    }

    const contentType = res.headers.get('content-type') || '';
    const isJson = contentType.toLowerCase().includes('application/json');

    if (!res.ok) {
      let errData: { error?: string } = {};
      let parsedJson = false;
      if (isJson) {
        try {
          const rawErr: unknown = await res.json();
          if (rawErr !== null && typeof rawErr === 'object' && !Array.isArray(rawErr)) {
            errData = rawErr as { error?: string };
            parsedJson = true;
          }
        } catch (parseErr) {
          if (timedOut && !externalSignal?.aborted) {
            throw new ApiError('请求超时，后端服务无响应', 504, false);
          }
          if (isAbortError(parseErr) || externalSignal?.aborted) {
            throw parseErr;
          }
        }
      }
      if (res.status === 401 && url !== '/api/auth/login') {
        lastKnownAuthenticated = false;
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('pkb:auth-expired'));
        }
      }
      throw new ApiError(errData.error || `请求失败 (${res.status})`, res.status, parsedJson);
    }

    if (res.status === 204) {
      clearBackendOffline();
      return undefined as T;
    }

    let data: unknown;
    try {
      data = await res.json();
    } catch (parseErr) {
      if (timedOut && !externalSignal?.aborted) {
        throw new ApiError('请求超时，后端服务无响应', 504, false);
      }
      if (isAbortError(parseErr) || externalSignal?.aborted) {
        throw parseErr;
      }
      throw new ApiError('服务器返回了无效的 JSON 响应', res.status, false);
    }
    clearBackendOffline();
    return data as T;
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
    if (externalSignal && onExternalAbort) {
      externalSignal.removeEventListener('abort', onExternalAbort);
      onExternalAbort = null;
    }
  }
}

const serverApi = {
  // Auth
  getAuth: async (
    options?: AbortSignal | RequestSignalOptions
  ): Promise<Omit<AuthState, 'loading'>> => {
    const signal = resolveSignal(options);
    if (isBackendOfflineFallbackActive()) {
      lastKnownAuthenticated = false;
      return staticApi.getAuth(signal);
    }
    try {
      const res = await request<Omit<AuthState, 'loading'>>('/api/auth/me', { signal });
      lastKnownAuthenticated = Boolean(res.authenticated);
      return res;
    } catch (err) {
      if (isBackendUnreachableError(err)) {
        markBackendOffline();
        lastKnownAuthenticated = false;
        return { authenticated: false, isDefaultPassword: false };
      }
      throw err;
    }
  },
  login: async (password: string) => {
    const res = await request<Omit<AuthState, 'loading'>>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    clearBackendOffline();
    lastKnownAuthenticated = Boolean(res.authenticated);
    return res;
  },
  logout: async () => {
    const res = await request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
    lastKnownAuthenticated = false;
    return res;
  },
  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  // Settings
  getSettings: (options?: AbortSignal | RequestSignalOptions) => {
    const liveFn = () => request<SiteSettings>('/api/settings', { signal: resolveSignal(options) });
    if (!lastKnownAuthenticated) {
      return withStaticFallback(liveFn, () => staticApi.getSettings(options));
    }
    return liveFn();
  },
  updateSettings: (payload: Partial<Omit<SiteSettings, 'stats'>>) =>
    request<SiteSettings>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Categories
  getCategories: (
    opts?: { publicOnly?: boolean; signal?: AbortSignal },
    options?: AbortSignal | RequestSignalOptions
  ) => {
    const signal = resolveSignal(options) ?? opts?.signal;
    const liveFn = () =>
      request<Category[]>(`/api/categories${opts?.publicOnly ? '?publicOnly=1' : ''}`, { signal });
    if (opts?.publicOnly || !lastKnownAuthenticated) {
      return withStaticFallback(liveFn, () => staticApi.getCategories(opts, options));
    }
    return liveFn();
  },
  createCategory: (payload: { name: string; description?: string; sort_order?: number }) =>
    request<Category>('/api/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateCategory: (id: number, payload: { name: string; description?: string; sort_order?: number }) =>
    request<Category>(`/api/categories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteCategory: (id: number) =>
    request<{ ok: boolean }>(`/api/categories/${id}`, { method: 'DELETE' }),

  // Notes
  getTags: (
    opts?: { publicOnly?: boolean; signal?: AbortSignal },
    options?: AbortSignal | RequestSignalOptions
  ) => {
    const signal = resolveSignal(options) ?? opts?.signal;
    const liveFn = () =>
      request<TagItem[]>(`/api/notes/tags${opts?.publicOnly ? '?publicOnly=1' : ''}`, { signal });
    if (opts?.publicOnly || !lastKnownAuthenticated) {
      return withStaticFallback(liveFn, () => staticApi.getTags(opts, options));
    }
    return liveFn();
  },
  getNotes: (
    params: { q?: string; category?: string; tag?: string; status?: string; signal?: AbortSignal } = {},
    options?: AbortSignal | RequestSignalOptions
  ) => {
    const search = new URLSearchParams();
    if (params.q) search.set('q', params.q);
    if (params.category && params.category !== 'all') search.set('category', params.category);
    if (params.tag) search.set('tag', params.tag);
    if (params.status) search.set('status', params.status);
    const qs = search.toString();
    const signal = resolveSignal(options) ?? params.signal;
    const liveFn = () => request<NoteSummary[]>(`/api/notes${qs ? `?${qs}` : ''}`, { signal });
    if (params.status !== 'all' && params.status !== 'draft') {
      return withStaticFallback(liveFn, () => staticApi.getNotes(params, options));
    }
    return liveFn();
  },
  getNote: async (
    id: number | string,
    options: boolean | GetNoteOptions = false,
    signalArg?: AbortSignal
  ) => {
    const safeId = parsePositiveNoteId(id);
    const noView = typeof options === 'boolean' ? options : Boolean(options?.noView);
    const signal =
      signalArg ?? (typeof options === 'object' && options !== null ? options.signal : undefined);
    const liveFn = () =>
      request<NoteDetail>(`/api/notes/${safeId}${noView ? '?noView=1' : ''}`, { signal });
    if (!noView) {
      return withStaticFallback(liveFn, () => staticApi.getNote(safeId, options, signalArg));
    }
    return liveFn();
  },
  createNote: (payload: {
    title: string;
    summary?: string;
    content: string;
    category_id?: number | null;
    tags?: string[];
    is_published?: boolean;
    is_pinned?: boolean;
  }) =>
    request<NoteDetail>('/api/notes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateNote: async (
    id: number | string,
    payload: {
      title?: string;
      summary?: string;
      content?: string;
      category_id?: number | null;
      tags?: string[];
      is_published?: boolean;
      is_pinned?: boolean;
    }
  ) => {
    const safeId = parsePositiveNoteId(id);
    return request<NoteDetail>(`/api/notes/${safeId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  deleteNote: async (id: number) => {
    const safeId = parsePositiveNoteId(id);
    return request<{ ok: boolean }>(`/api/notes/${safeId}`, { method: 'DELETE' });
  },

  // Resources
  getResources: (
    params: { q?: string; category?: string; type?: string; noteId?: number; signal?: AbortSignal } = {},
    options?: AbortSignal | RequestSignalOptions
  ) => {
    const search = new URLSearchParams();
    if (params.q) search.set('q', params.q);
    if (params.category && params.category !== 'all') search.set('category', params.category);
    if (params.type && params.type !== 'all') search.set('type', params.type);
    if (params.noteId) search.set('noteId', String(params.noteId));
    const qs = search.toString();
    const signal = resolveSignal(options) ?? params.signal;
    const liveFn = () => request<ResourceItem[]>(`/api/resources${qs ? `?${qs}` : ''}`, { signal });
    if (!lastKnownAuthenticated) {
      return withStaticFallback(liveFn, () => staticApi.getResources(params, options));
    }
    return liveFn();
  },
  uploadResources: (
    files: File[],
    meta: {
      title?: string;
      description?: string;
      category_id?: number | null;
      note_id?: number | null;
      is_public?: boolean;
      is_inline_asset?: boolean;
    } = {}
  ) => {
    const form = new FormData();
    for (const f of files) {
      form.append('files', f);
    }
    if (meta.title) form.append('title', meta.title);
    if (meta.description) form.append('description', meta.description);
    if (meta.category_id) form.append('category_id', String(meta.category_id));
    if (meta.note_id) form.append('note_id', String(meta.note_id));
    if (typeof meta.is_public === 'boolean') form.append('is_public', String(meta.is_public));
    if (typeof meta.is_inline_asset === 'boolean') {
      form.append('is_inline_asset', String(meta.is_inline_asset));
    }
    return request<ResourceItem[]>('/api/resources/upload', {
      method: 'POST',
      body: form,
    });
  },
  updateResource: (
    id: number,
    payload: {
      title?: string;
      description?: string;
      category_id?: number | null;
      note_id?: number | null;
      is_public?: boolean;
    }
  ) =>
    request<ResourceItem>(`/api/resources/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteResource: (id: number) =>
    request<{ ok: boolean }>(`/api/resources/${id}`, { method: 'DELETE' }),

  // Games
  getGames: (options?: AbortSignal | RequestSignalOptions) => {
    const liveFn = () => request<GameItem[]>('/api/games', { signal: resolveSignal(options) });
    if (!lastKnownAuthenticated) {
      return withStaticFallback(liveFn, () => staticApi.getGames(options));
    }
    return liveFn();
  },
  createGame: (payload: {
    name: string;
    platform?: string;
    account_id?: string;
    server_info?: string;
    description?: string;
    screenshot_resource_id?: number | null;
    sort_order?: number;
    is_public?: boolean;
  }) =>
    request<GameItem>('/api/games', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateGame: (
    id: number,
    payload: {
      name?: string;
      platform?: string;
      account_id?: string;
      server_info?: string;
      description?: string;
      screenshot_resource_id?: number | null;
      sort_order?: number;
      is_public?: boolean;
    }
  ) =>
    request<GameItem>(`/api/games/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteGame: (id: number) =>
    request<{ ok: boolean }>(`/api/games/${id}`, { method: 'DELETE' }),

  // Guestbook Postcard Wall
  getGuestbook: (options?: AbortSignal | RequestSignalOptions) => {
    const liveFn = () => request<GuestbookEntry[]>('/api/guestbook', { signal: resolveSignal(options) });
    return withStaticFallback(liveFn, () => staticApi.getGuestbook(options));
  },
  postGuestbook: (payload: CreateGuestbookPayload) => {
    const liveFn = () =>
      request<GuestbookEntry>('/api/guestbook', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    return withStaticFallback(liveFn, () => staticApi.postGuestbook(payload));
  },
  likeGuestbook: (id: number) => {
    const liveFn = () =>
      request<GuestbookEntry>(`/api/guestbook/${id}/like`, {
        method: 'POST',
      });
    return withStaticFallback(liveFn, () => staticApi.likeGuestbook(id));
  },
  deleteGuestbook: (id: number) =>
    request<{ ok: boolean }>(`/api/guestbook/${id}`, {
      method: 'DELETE',
    }),
};

export const api: typeof serverApi = IS_STATIC_MODE
  ? new Proxy({} as typeof serverApi, {
      get(_target, prop) {
        return Reflect.get(staticApi, prop, staticApi);
      },
      has(_target, prop) {
        return Reflect.has(staticApi, prop);
      },
      ownKeys() {
        return Reflect.ownKeys(staticApi);
      },
      getOwnPropertyDescriptor(_target, prop) {
        return Reflect.getOwnPropertyDescriptor(staticApi, prop);
      },
    })
  : serverApi;

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let value = bytes;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx++;
  }
  return `${value >= 10 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}

export function formatDate(dateStr?: string): string {
  if (!dateStr) return '';
  return dateStr.slice(0, 10);
}

export const FILE_TYPE_META: Record<
  FileType,
  { label: string; colorClass: string; badgeClass: string; canPreview: boolean }
> = {
  pdf: {
    label: 'PDF',
    colorClass: 'text-rose-600 dark:text-rose-400',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60',
    canPreview: true,
  },
  image: {
    label: '图片',
    colorClass: 'text-violet-600 dark:text-violet-400',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800/60',
    canPreview: true,
  },
  word: {
    label: 'Word',
    colorClass: 'text-blue-600 dark:text-blue-400',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800/60',
    canPreview: false,
  },
  ppt: {
    label: 'PPT',
    colorClass: 'text-orange-600 dark:text-orange-400',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-800/60',
    canPreview: false,
  },
  excel: {
    label: '表格',
    colorClass: 'text-emerald-600 dark:text-emerald-400',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60',
    canPreview: false,
  },
  archive: {
    label: '压缩包',
    colorClass: 'text-amber-600 dark:text-amber-400',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
    canPreview: false,
  },
  markdown: {
    label: 'Markdown',
    colorClass: 'text-indigo-600 dark:text-indigo-400',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800/60',
    canPreview: false,
  },
  text: {
    label: '文本',
    colorClass: 'text-slate-600 dark:text-slate-400',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    canPreview: false,
  },
  video: {
    label: '视频',
    colorClass: 'text-pink-600 dark:text-pink-400',
    badgeClass: 'bg-pink-50 text-pink-700 border-pink-200 dark:bg-pink-950/50 dark:text-pink-300 dark:border-pink-800/60',
    canPreview: false,
  },
  audio: {
    label: '音频',
    colorClass: 'text-cyan-600 dark:text-cyan-400',
    badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300 dark:border-cyan-800/60',
    canPreview: false,
  },
  other: {
    label: '文件',
    colorClass: 'text-zinc-600 dark:text-zinc-400',
    badgeClass: 'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
    canPreview: false,
  },
};
