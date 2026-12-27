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
import type {
  CreateGuestbookPayload,
  GetNoteOptions,
  GuestbookCardColor,
  GuestbookEntry,
  RequestSignalOptions,
} from './api';

interface StaticIndexPayload {
  generated_at: string;
  settings: SiteSettings;
  categories: Category[];
  tags: TagItem[];
  notes: NoteSummary[];
  resources: ResourceItem[];
  games: GameItem[];
  guestbook: GuestbookEntry[];
}

const LOCAL_GUESTBOOK_KEY = 'dongdong_static_guestbook_v1';
const LEGACY_LOCAL_GUESTBOOK_KEY = 'dongdong_local_guestbook_v1';
const LOCAL_LIKES_KEY = 'dongdong_static_guestbook_likes_v1';
const LOCAL_VIEWS_KEY = 'dongdong_static_note_views_v1';

function createAbortError(): Error {
  if (typeof DOMException !== 'undefined') {
    return new DOMException('The operation was aborted.', 'AbortError');
  }
  const err = new Error('The operation was aborted.');
  err.name = 'AbortError';
  return err;
}

function resolveSignal(input?: AbortSignal | RequestSignalOptions): AbortSignal | undefined {
  if (!input) return undefined;
  if (typeof AbortSignal !== 'undefined' && input instanceof AbortSignal) return input;
  if ('aborted' in input && typeof input.aborted === 'boolean') return input as AbortSignal;
  return (input as RequestSignalOptions).signal;
}

function awaitWithSignal<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    return Promise.reject(createAbortError());
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(createAbortError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        if (signal.aborted) {
          reject(createAbortError());
        } else {
          resolve(value);
        }
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(signal.aborted ? createAbortError() : err);
      }
    );
  });
}

const STATIC_READONLY_MSG =
  '当前为 GitHub Pages 纯静态托管版：添加或修改笔记请直接编辑仓库内 content/notes/*.md 并推送至 GitHub，或启动本地 Express 后台管理。';

let cachedIndexPromise: Promise<StaticIndexPayload> | null = null;
const cachedNoteDetails = new Map<number, NoteDetail>();
const inFlightNoteRequests = new Map<number, Promise<NoteDetail>>();

const KNOWN_FILE_TYPES: ReadonlySet<string> = new Set([
  'image',
  'pdf',
  'word',
  'ppt',
  'excel',
  'archive',
  'markdown',
  'text',
  'video',
  'audio',
]);

const PRIMARY_FILTER_FILE_TYPES: ReadonlySet<string> = new Set([
  'pdf',
  'word',
  'document',
  'ppt',
  'presentation',
  'image',
  'excel',
  'archive',
]);

function inferEffectiveFileType(resource: ResourceItem): FileType {
  const rawType = String(resource.file_type || '').toLowerCase();
  if (rawType && rawType !== 'other' && KNOWN_FILE_TYPES.has(rawType)) {
    return rawType as FileType;
  }
  const probe = `${resource.original_name || ''} ${resource.title || ''}`.toLowerCase();
  if (/\.pptx?\b/.test(probe)) return 'ppt';
  if (/\.docx?\b/.test(probe)) return 'word';
  if (/\.xlsx?\b|\.csv\b/.test(probe)) return 'excel';
  if (/\.pdf\b/.test(probe)) return 'pdf';
  if (/\.(zip|rar|7z|tar|gz)\b/.test(probe)) return 'archive';
  if (/\.(png|jpe?g|webp|gif|svg)\b/.test(probe)) return 'image';
  if (rawType === 'document') return 'word';
  if (rawType === 'presentation') return 'ppt';
  return 'other';
}

export function resolveStaticAssetUrl(relPath: string | null | undefined): string {
  if (!relPath) return '';
  if (/^(https?:|data:|blob:|\/)/i.test(relPath)) return relPath;
  const base = import.meta.env.BASE_URL || './';
  return `${base.endsWith('/') ? base : `${base}/`}${relPath.replace(/^\.?\//, '')}`;
}

function resolveNoteContentAssetUrls(content: string): string {
  if (!content || !content.includes('uploads/')) return content;
  const uploadsPrefix = resolveStaticAssetUrl('uploads/');
  return content
    .replace(/(\]\(\s*<?)(?:\.\/)?uploads\//g, (_m, prefix: string) => `${prefix}${uploadsPrefix}`)
    .replace(
      /(^\[[^\]]+\]:\s*<?)(?:\.\/)?uploads\//gm,
      (_m, prefix: string) => `${prefix}${uploadsPrefix}`
    )
    .replace(
      /(\b(?:src|href)\s*=\s*["'])(?:\.\/)?uploads\//gi,
      (_m, prefix: string) => `${prefix}${uploadsPrefix}`
    );
}

async function loadStaticIndex(): Promise<StaticIndexPayload> {
  if (!cachedIndexPromise) {
    const url = resolveStaticAssetUrl('static-data/index.json');
    cachedIndexPromise = fetch(url)
      .then(async (res) => {
        if (!res.ok) throw new Error(`静态数据加载失败 (${res.status})`);
        let raw: StaticIndexPayload;
        try {
          raw = (await res.json()) as StaticIndexPayload;
        } catch {
          throw new Error('静态数据格式无效');
        }
        if (!raw || typeof raw !== 'object') {
          throw new Error('静态数据格式无效');
        }
        raw.resources = (raw.resources || []).map((r) => ({
          ...r,
          view_url: resolveStaticAssetUrl(r.view_url),
          download_url: resolveStaticAssetUrl(r.download_url),
        }));
        raw.games = (raw.games || []).map((g) => ({
          ...g,
          screenshot_url: g.screenshot_url ? resolveStaticAssetUrl(g.screenshot_url) : null,
          screenshot_download_url: g.screenshot_download_url
            ? resolveStaticAssetUrl(g.screenshot_download_url)
            : null,
        }));
        return raw;
      })
      .catch((err) => {
        cachedIndexPromise = null;
        throw err;
      });
  }
  return cachedIndexPromise;
}

const VALID_GUESTBOOK_COLORS: ReadonlySet<GuestbookCardColor> = new Set([
  'cream',
  'sakura',
  'sky',
  'mint',
]);

function readSafeCountMap(key: string): Record<string, number> {
  const out: Record<string, number> = Object.create(null);
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return out;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return out;
    }
    const obj = parsed as Record<string, unknown>;
    for (const k of Object.keys(obj)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      const v = obj[k];
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        out[k] = v;
      }
    }
    return out;
  } catch {
    return out;
  }
}

function readGuestbookEntriesFromKey(storageKey: string): GuestbookEntry[] {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const result: GuestbookEntry[] = [];
    for (const item of parsed) {
      if (typeof item !== 'object' || item === null || Array.isArray(item)) continue;
      const rec = item as Record<string, unknown>;
      if (typeof rec.id !== 'number' || !Number.isFinite(rec.id)) continue;
      if (typeof rec.message !== 'string') continue;
      const message = rec.message.trim().slice(0, 240);
      if (!message) continue;
      const nickname =
        typeof rec.nickname === 'string' && rec.nickname.trim()
          ? rec.nickname.trim().slice(0, 24)
          : '路过小动物';
      const species_emoji =
        typeof rec.species_emoji === 'string' && rec.species_emoji
          ? rec.species_emoji.slice(0, 8)
          : '◆';
      const title_badge =
        typeof rec.title_badge === 'string' && rec.title_badge
          ? rec.title_badge.slice(0, 24)
          : '远道访客';
      const mood_sticker =
        typeof rec.mood_sticker === 'string' && rec.mood_sticker
          ? rec.mood_sticker.slice(0, 8)
          : '✦';
      const card_color: GuestbookCardColor =
        typeof rec.card_color === 'string' &&
        VALID_GUESTBOOK_COLORS.has(rec.card_color as GuestbookCardColor)
          ? (rec.card_color as GuestbookCardColor)
          : 'cream';
      const likes =
        typeof rec.likes === 'number' && Number.isFinite(rec.likes) && rec.likes >= 0
          ? Math.floor(rec.likes)
          : 0;
      const created_at =
        typeof rec.created_at === 'string' ? rec.created_at.slice(0, 32) : '';
      result.push({
        id: rec.id,
        nickname,
        species_emoji,
        title_badge,
        mood_sticker,
        card_color,
        message,
        likes,
        created_at,
      });
      if (result.length >= 50) break;
    }
    return result;
  } catch {
    return [];
  }
}

function readGuestbookEntries(): GuestbookEntry[] {
  return readGuestbookEntriesFromKey(LOCAL_GUESTBOOK_KEY);
}

function writeJsonStorage(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function formatLocalTimestamp(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mi = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss}`;
}

function getLocalViewMap(): Record<string, number> {
  return readSafeCountMap(LOCAL_VIEWS_KEY);
}

function bumpLocalNoteView(id: number): number {
  const map = getLocalViewMap();
  const k = String(id);
  const next = (map[k] || 0) + 1;
  map[k] = next;
  writeJsonStorage(LOCAL_VIEWS_KEY, map);
  return next;
}

function readonlyReject(): Promise<never> {
  return Promise.reject(new Error(STATIC_READONLY_MSG));
}

export const staticApi = {
  // Auth (pure static mode: zero network calls)
  getAuth: async (): Promise<Omit<AuthState, 'loading'>> => ({
    authenticated: false,
    isDefaultPassword: false,
  }),
  login: () => readonlyReject(),
  logout: async () => ({ ok: true }),
  changePassword: () => readonlyReject(),

  // Settings
  getSettings: async (): Promise<SiteSettings> => {
    const idx = await loadStaticIndex();
    const localViews = Object.values(getLocalViewMap()).reduce((a, b) => a + b, 0);
    return {
      ...idx.settings,
      stats: {
        ...idx.settings.stats,
        totalViews: idx.settings.stats.totalViews + localViews,
      },
    };
  },
  updateSettings: () => readonlyReject(),

  // Categories
  getCategories: async (): Promise<Category[]> => {
    const idx = await loadStaticIndex();
    return idx.categories;
  },
  createCategory: () => readonlyReject(),
  updateCategory: () => readonlyReject(),
  deleteCategory: () => readonlyReject(),

  // Notes
  getTags: async (): Promise<TagItem[]> => {
    const idx = await loadStaticIndex();
    return idx.tags;
  },
  getNotes: async (
    params: { q?: string; category?: string; tag?: string; status?: string; signal?: AbortSignal } = {},
    options?: AbortSignal | RequestSignalOptions
  ): Promise<NoteSummary[]> => {
    const signal = resolveSignal(options) ?? params.signal;
    if (signal?.aborted) {
      throw createAbortError();
    }
    const idx = await awaitWithSignal(loadStaticIndex(), signal);
    if (signal?.aborted) {
      throw createAbortError();
    }
    const viewMap = getLocalViewMap();
    const q = (params.q || '').trim().toLowerCase();
    const cat = params.category && params.category !== 'all' ? params.category : '';
    const tag = (params.tag || '').trim();

    return idx.notes
      .filter((n) => {
        if (cat && String(n.category_id) !== String(cat) && n.category_name !== cat) {
          return false;
        }
        if (tag && !n.tags.includes(tag)) {
          return false;
        }
        if (q) {
          const hay = `${n.title} ${n.summary} ${n.category_name || ''} ${n.tags.join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map((n) => ({
        ...n,
        views: n.views + (viewMap[String(n.id)] || 0),
      }));
  },
  getNote: async (
    id: number | string,
    options: boolean | GetNoteOptions = false,
    signalArg?: AbortSignal
  ): Promise<NoteDetail> => {
    const noView = typeof options === 'boolean' ? options : Boolean(options?.noView);
    const signal =
      signalArg ?? (typeof options === 'object' && options !== null ? options.signal : undefined);

    if (signal?.aborted) {
      throw createAbortError();
    }

    const numId = Number(id);
    if (!Number.isInteger(numId) || numId <= 0) {
      throw new Error('无效的笔记编号');
    }

    let detail = cachedNoteDetails.get(numId);
    if (!detail) {
      let req = inFlightNoteRequests.get(numId);
      if (!req) {
        req = (async (): Promise<NoteDetail> => {
          const url = resolveStaticAssetUrl(`static-data/notes/${numId}.json`);
          const res = await fetch(url);
          if (!res.ok) throw new Error('未找到该篇笔记');
          let raw: NoteDetail;
          try {
            raw = (await res.json()) as NoteDetail;
          } catch {
            throw new Error('未找到该篇笔记');
          }
          if (!raw || typeof raw !== 'object') {
            throw new Error('未找到该篇笔记');
          }
          const normalized: NoteDetail = {
            ...raw,
            content:
              typeof raw.content === 'string' ? resolveNoteContentAssetUrls(raw.content) : '',
            attachments: (Array.isArray(raw.attachments) ? raw.attachments : []).map((a) => ({
              ...a,
              view_url: resolveStaticAssetUrl(a.view_url),
              download_url: resolveStaticAssetUrl(a.download_url),
            })),
          };
          cachedNoteDetails.set(numId, normalized);
          return normalized;
        })().finally(() => {
          inFlightNoteRequests.delete(numId);
        });
        inFlightNoteRequests.set(numId, req);
      }
      detail = await awaitWithSignal(req, signal);
    }

    if (signal?.aborted) {
      throw createAbortError();
    }

    const extraViews = noView ? getLocalViewMap()[String(numId)] || 0 : bumpLocalNoteView(numId);
    return {
      ...detail,
      views: detail.views + extraViews,
    };
  },
  createNote: () => readonlyReject(),
  updateNote: () => readonlyReject(),
  deleteNote: () => readonlyReject(),

  // Resources
  getResources: async (
    params: { q?: string; category?: string; type?: string; noteId?: number; signal?: AbortSignal } = {},
    options?: AbortSignal | RequestSignalOptions
  ): Promise<ResourceItem[]> => {
    const signal = resolveSignal(options) ?? params.signal;
    if (signal?.aborted) {
      throw createAbortError();
    }
    const idx = await awaitWithSignal(loadStaticIndex(), signal);
    if (signal?.aborted) {
      throw createAbortError();
    }
    const q = (params.q || '').trim().toLowerCase();
    const cat = params.category && params.category !== 'all' ? params.category : '';
    const rawType = params.type && params.type !== 'all' ? params.type.toLowerCase() : '';
    const type =
      rawType === 'document' ? 'word' : rawType === 'presentation' ? 'ppt' : rawType;

    return idx.resources.filter((r) => {
      if (cat && String(r.category_id) !== String(cat) && r.category_name !== cat) return false;
      if (type) {
        const effectiveType = inferEffectiveFileType(r);
        if (type === 'other') {
          if (PRIMARY_FILTER_FILE_TYPES.has(effectiveType)) return false;
        } else if (effectiveType !== type) {
          return false;
        }
      }
      if (params.noteId && r.note_id !== params.noteId) return false;
      if (q) {
        const hay = `${r.title} ${r.description} ${r.original_name} ${r.category_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  },
  uploadResources: () => readonlyReject(),
  updateResource: () => readonlyReject(),
  deleteResource: () => readonlyReject(),

  // Games
  getGames: async (options?: AbortSignal | RequestSignalOptions): Promise<GameItem[]> => {
    const signal = resolveSignal(options);
    if (signal?.aborted) {
      throw createAbortError();
    }
    const idx = await awaitWithSignal(loadStaticIndex(), signal);
    if (signal?.aborted) {
      throw createAbortError();
    }
    return idx.games;
  },
  createGame: () => readonlyReject(),
  updateGame: () => readonlyReject(),
  deleteGame: () => readonlyReject(),

  // Guestbook Postcard Wall (seeded entries + localStorage interactive postcards & likes!)
  getGuestbook: async (options?: AbortSignal | RequestSignalOptions): Promise<GuestbookEntry[]> => {
    const signal = resolveSignal(options);
    if (signal?.aborted) {
      throw createAbortError();
    }
    let seededEntries: GuestbookEntry[] = [];
    try {
      const idx = await awaitWithSignal(loadStaticIndex(), signal);
      seededEntries = Array.isArray(idx.guestbook) ? idx.guestbook : [];
    } catch (err) {
      if (signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
        throw err;
      }
      // Pure-game builds (steam / mobile-game) intentionally omit static-data/index.json;
      // fall back cleanly to local/legacy postcards instead of failing with 404.
      seededEntries = [];
    }
    if (signal?.aborted) {
      throw createAbortError();
    }
    const localEntries = readGuestbookEntries();
    const legacyEntries = readGuestbookEntriesFromKey(LEGACY_LOCAL_GUESTBOOK_KEY);
    const likeBonus = readSafeCountMap(LOCAL_LIKES_KEY);
    const seenIds = new Set<number>();
    const merged: GuestbookEntry[] = [];
    for (const entry of [...localEntries, ...legacyEntries, ...seededEntries]) {
      if (seenIds.has(entry.id)) continue;
      seenIds.add(entry.id);
      merged.push(entry);
    }
    return merged.map((e) => ({
      ...e,
      likes: e.likes + (likeBonus[String(e.id)] || 0),
    }));
  },
  postGuestbook: async (payload: CreateGuestbookPayload): Promise<GuestbookEntry> => {
    const message = typeof payload.message === 'string' ? payload.message.trim() : '';
    if (message.length < 2 || message.length > 240) {
      throw new Error('留言内容需在 2 至 240 个字符之间');
    }
    const localEntries = readGuestbookEntries();
    const legacyEntries = readGuestbookEntriesFromKey(LEGACY_LOCAL_GUESTBOOK_KEY);
    let seededEntries: GuestbookEntry[] = [];
    try {
      const idx = await loadStaticIndex();
      seededEntries = Array.isArray(idx.guestbook) ? idx.guestbook : [];
    } catch {
      // Fall back to local entries when static index is unavailable
    }
    const maxExistingId = [...localEntries, ...legacyEntries, ...seededEntries].reduce(
      (max, entry) => (Number.isFinite(entry.id) ? Math.max(max, entry.id) : max),
      0
    );
    const card_color: GuestbookCardColor =
      typeof payload.card_color === 'string' &&
      VALID_GUESTBOOK_COLORS.has(payload.card_color as GuestbookCardColor)
        ? (payload.card_color as GuestbookCardColor)
        : 'cream';
    const created: GuestbookEntry = {
      id: Math.max(Date.now(), maxExistingId + 1),
      nickname:
        typeof payload.nickname === 'string' && payload.nickname.trim()
          ? payload.nickname.trim().slice(0, 24)
          : '路过小动物',
      species_emoji:
        typeof payload.species_emoji === 'string' && payload.species_emoji
          ? payload.species_emoji.slice(0, 8)
          : '◆',
      title_badge:
        typeof payload.title_badge === 'string' && payload.title_badge
          ? payload.title_badge.slice(0, 24)
          : '远道访客',
      mood_sticker:
        typeof payload.mood_sticker === 'string' && payload.mood_sticker
          ? payload.mood_sticker.slice(0, 8)
          : '✦',
      card_color,
      message,
      likes: 0,
      created_at: formatLocalTimestamp(new Date()),
    };
    writeJsonStorage(LOCAL_GUESTBOOK_KEY, [created, ...localEntries].slice(0, 50));
    return created;
  },
  likeGuestbook: async (id: number): Promise<GuestbookEntry> => {
    const list = await staticApi.getGuestbook();
    const found = list.find((e) => e.id === id);
    if (!found) throw new Error('留言不存在');
    const likeBonus = readSafeCountMap(LOCAL_LIKES_KEY);
    likeBonus[String(id)] = (likeBonus[String(id)] || 0) + 1;
    writeJsonStorage(LOCAL_LIKES_KEY, likeBonus);
    return {
      ...found,
      likes: found.likes + 1,
    };
  },
  deleteGuestbook: async (id: number): Promise<{ ok: boolean }> => {
    const localEntries = readGuestbookEntries();
    writeJsonStorage(
      LOCAL_GUESTBOOK_KEY,
      localEntries.filter((e) => e.id !== id)
    );
    const legacyEntries = readGuestbookEntriesFromKey(LEGACY_LOCAL_GUESTBOOK_KEY);
    if (legacyEntries.some((e) => e.id === id)) {
      writeJsonStorage(
        LEGACY_LOCAL_GUESTBOOK_KEY,
        legacyEntries.filter((e) => e.id !== id)
      );
    }
    return { ok: true };
  },
};
