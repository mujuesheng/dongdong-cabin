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

export const STARTER_GUESTBOOK_ENTRIES: readonly GuestbookEntry[] = [
  {
    id: 101,
    nickname: '东东',
    species_emoji: '✦',
    title_badge: '小镇名誉镇长',
    mood_sticker: 'sparkle',
    card_color: 'cream',
    message: '欢迎来到福瑞小镇做客！客厅暖炉一直为你留着余温，累了就来二楼阁楼听听黑胶、去夜市逛逛吧～',
    likes: 18,
    created_at: '2026-04-01 09:30',
  },
  {
    id: 102,
    nickname: '脆脆鲨',
    species_emoji: '✦',
    title_badge: '游艺厅星辰',
    mood_sticker: 'gamepad',
    card_color: 'sky',
    message: '夜市实体游艺厅的霓虹弹珠台和星穹赛车都调校好啦，随时来刷榜领今日游艺挑战赏金！',
    likes: 14,
    created_at: '2026-04-02 14:20',
  },
  {
    id: 103,
    nickname: '阿焰',
    species_emoji: '✦',
    title_badge: '暖炉大厨',
    mood_sticker: 'heart',
    card_color: 'cream',
    message: '今夜的豚骨拉面高汤熬足了六小时，逛完温泉或钓完鱼记得来拉面馆暖暖胃，溏心蛋管够！',
    likes: 12,
    created_at: '2026-04-03 19:45',
  },
  {
    id: 104,
    nickname: '拉面',
    species_emoji: '✦',
    title_badge: '萌宠伙伴',
    mood_sticker: 'paw',
    card_color: 'mint',
    message: '一楼客厅的像素厨房新添了不少拿手食谱，带上农场鲜蔬和池塘鲜鱼下锅还能免食材费哦～',
    likes: 11,
    created_at: '2026-04-04 11:15',
  },
  {
    id: 105,
    nickname: '溟溯',
    species_emoji: '✦',
    title_badge: '星穹守望者',
    mood_sticker: 'spring',
    card_color: 'sakura',
    message: '山顶观星台今晚能见度绝佳，如果捡到散落的星象线索，别忘了去星穹展馆转转机关锁。',
    likes: 15,
    created_at: '2026-04-05 21:10',
  },
];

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
const MAX_CACHED_NOTE_DETAILS = 24;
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
  const trimmed = relPath.trim();
  if (!trimmed || trimmed.startsWith('//')) return '';
  if (/^(?:https?:|data:|blob:|file:|\/(?!\/))/i.test(trimmed)) return trimmed;
  const base = import.meta.env.BASE_URL || './';
  return `${base.endsWith('/') ? base : `${base}/`}${trimmed.replace(/^(?:\.\/)+/, '')}`;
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
  if (EDITION.isPureGame) {
    return {
      generated_at: '',
      settings: {
        site_title: EDITION.appTitle,
        site_subtitle: EDITION.appEnTitle,
        owner_name: EDITION.appTitle,
        footer_text: '',
        stats: {
          noteCount: 0,
          resourceCount: 0,
          categoryCount: 0,
          gameCount: 0,
          totalViews: 0,
          totalDownloads: 0,
          totalStorageBytes: 0,
        },
      },
      categories: [],
      tags: [],
      notes: [],
      resources: [],
      games: [],
      guestbook: [],
    };
  }
  if (!cachedIndexPromise) {
    const url = resolveStaticAssetUrl('static-data/index.json');
    cachedIndexPromise = fetch(url)
      .then(async (res) => {
        if (!res.ok) throw new ApiError(`静态数据加载失败 (${res.status})`, res.status, false);
        let raw: StaticIndexPayload;
        try {
          raw = (await res.json()) as StaticIndexPayload;
        } catch {
          throw new ApiError('静态数据格式无效', res.status || 500, false);
        }
        if (!raw || typeof raw !== 'object') {
          throw new ApiError('静态数据格式无效', res.status || 500, false);
        }
        raw.resources = (Array.isArray(raw.resources) ? raw.resources : []).map((r) => ({
          ...r,
          view_url: resolveStaticAssetUrl(r.view_url),
          download_url: resolveStaticAssetUrl(r.download_url),
        }));
        raw.games = (Array.isArray(raw.games) ? raw.games : []).map((g) => ({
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

const ALLOWED_GUESTBOOK_STICKERS: ReadonlySet<string> = new Set([
  '✨',
  '❤️',
  '🐾',
  '🎮',
  '📚',
  '🌸',
]);

function sanitizePlainText(
  input: unknown,
  { allowNewlines = false }: { allowNewlines?: boolean } = {}
): string {
  if (typeof input !== 'string') return '';
  let text = input
    .replace(
      allowNewlines
        ? /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g
        : /[\u0000-\u001F\u007F]/g,
      ''
    )
    .replace(/[<>]/g, '');

  if (allowNewlines) {
    text = text.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n');
  } else {
    text = text.replace(/\s+/g, ' ');
  }
  return text.trim();
}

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

function sliceCodePoints(value: string, max: number): string {
  return Array.from(value).slice(0, max).join('');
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
      const message = sliceCodePoints(rec.message.trim(), 240);
      if (!message) continue;
      const nickname =
        typeof rec.nickname === 'string' && rec.nickname.trim()
          ? sliceCodePoints(rec.nickname.trim(), 24)
          : '路过小动物';
      const species_emoji =
        typeof rec.species_emoji === 'string' && rec.species_emoji
          ? sliceCodePoints(rec.species_emoji, 8)
          : '◆';
      const title_badge =
        typeof rec.title_badge === 'string'
          ? sliceCodePoints(rec.title_badge, 32)
          : '远道访客';
      const mood_sticker =
        typeof rec.mood_sticker === 'string' && rec.mood_sticker
          ? sliceCodePoints(rec.mood_sticker, 8)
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
        typeof rec.created_at === 'string' ? sliceCodePoints(rec.created_at, 32) : '';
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

function formatLocalTimestamp(date: Date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mi = String(date.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}`;
}

async function loadSeededGuestbookEntries(signal?: AbortSignal): Promise<GuestbookEntry[]> {
  if (EDITION.isPureGame) {
    if (signal?.aborted) {
      throw createAbortError();
    }
    return STARTER_GUESTBOOK_ENTRIES.map((e) => ({ ...e }));
  }
  try {
    const idx = await awaitWithSignal(loadStaticIndex(), signal);
    return Array.isArray(idx.guestbook) ? idx.guestbook.map((e) => ({ ...e })) : [];
  } catch (err) {
    if (signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
      throw err;
    }
    // Pure-game builds (steam / mobile-game) intentionally omit static-data/index.json;
    // fall back cleanly to built-in starter postcards so get/post/like stay consistent.
    return STARTER_GUESTBOOK_ENTRIES.map((e) => ({ ...e }));
  }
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
  return Promise.reject(new ApiError(STATIC_READONLY_MSG, 403, true));
}

export const staticApi = {
  // Auth (pure static mode: zero network calls)
  getAuth: async (
    options?: AbortSignal | RequestSignalOptions
  ): Promise<Omit<AuthState, 'loading'>> => {
    const signal = resolveSignal(options);
    if (signal?.aborted) {
      throw createAbortError();
    }
    return {
      authenticated: false,
      isDefaultPassword: false,
    };
  },
  login: () => readonlyReject(),
  logout: async () => ({ ok: true }),
  changePassword: () => readonlyReject(),

  // Settings
  getSettings: async (options?: AbortSignal | RequestSignalOptions): Promise<SiteSettings> => {
    const signal = resolveSignal(options);
    if (signal?.aborted) {
      throw createAbortError();
    }
    const idx = await awaitWithSignal(loadStaticIndex(), signal);
    if (signal?.aborted) {
      throw createAbortError();
    }
    const localViews = Object.values(getLocalViewMap()).reduce((a, b) => a + b, 0);
    const rawSettings =
      idx.settings && typeof idx.settings === 'object'
        ? (idx.settings as Partial<SiteSettings>)
        : {};
    const rawStats =
      rawSettings.stats && typeof rawSettings.stats === 'object'
        ? (rawSettings.stats as Partial<SiteSettings['stats']>)
        : {};
    return {
      ...rawSettings,
      site_title: typeof rawSettings.site_title === 'string' ? rawSettings.site_title : '',
      site_subtitle: typeof rawSettings.site_subtitle === 'string' ? rawSettings.site_subtitle : '',
      owner_name: typeof rawSettings.owner_name === 'string' ? rawSettings.owner_name : '',
      footer_text: typeof rawSettings.footer_text === 'string' ? rawSettings.footer_text : '',
      stats: {
        ...rawStats,
        noteCount: Number(rawStats.noteCount) || 0,
        resourceCount: Number(rawStats.resourceCount) || 0,
        categoryCount: Number(rawStats.categoryCount) || 0,
        gameCount: Number(rawStats.gameCount) || 0,
        totalViews: (Number(rawStats.totalViews) || 0) + localViews,
        totalDownloads: Number(rawStats.totalDownloads) || 0,
        totalStorageBytes: Number(rawStats.totalStorageBytes) || 0,
      },
    };
  },
  updateSettings: () => readonlyReject(),

  // Categories
  getCategories: async (
    opts?: { publicOnly?: boolean; signal?: AbortSignal },
    options?: AbortSignal | RequestSignalOptions
  ): Promise<Category[]> => {
    const signal = resolveSignal(options) ?? opts?.signal;
    if (signal?.aborted) {
      throw createAbortError();
    }
    const idx = await awaitWithSignal(loadStaticIndex(), signal);
    if (signal?.aborted) {
      throw createAbortError();
    }
    return Array.isArray(idx.categories) ? idx.categories.map((c) => ({ ...c })) : [];
  },
  createCategory: () => readonlyReject(),
  updateCategory: () => readonlyReject(),
  deleteCategory: () => readonlyReject(),

  // Notes
  getTags: async (
    opts?: { publicOnly?: boolean; signal?: AbortSignal },
    options?: AbortSignal | RequestSignalOptions
  ): Promise<TagItem[]> => {
    const signal = resolveSignal(options) ?? opts?.signal;
    if (signal?.aborted) {
      throw createAbortError();
    }
    const idx = await awaitWithSignal(loadStaticIndex(), signal);
    if (signal?.aborted) {
      throw createAbortError();
    }
    return Array.isArray(idx.tags) ? idx.tags.map((t) => ({ ...t })) : [];
  },
  getNotes: async (
    params: { q?: string; category?: string; tag?: string; status?: string; signal?: AbortSignal } = {},
    options?: AbortSignal | RequestSignalOptions
  ): Promise<NoteSummary[]> => {
    const signal = resolveSignal(options) ?? params.signal;
    if (signal?.aborted) {
      throw createAbortError();
    }
    if (params?.status === 'draft') {
      return [];
    }
    const idx = await awaitWithSignal(loadStaticIndex(), signal);
    if (signal?.aborted) {
      throw createAbortError();
    }
    const viewMap = getLocalViewMap();
    const q = (params.q || '').trim().toLowerCase();
    const cat = params.category && params.category !== 'all' ? params.category : '';
    const tag = (params.tag || '').trim();

    const notesList = Array.isArray(idx.notes) ? idx.notes : [];

    return notesList
      .filter((n) => {
        const noteTags = Array.isArray(n.tags) ? n.tags : [];
        if (cat && String(n.category_id) !== String(cat) && n.category_name !== cat) {
          return false;
        }
        if (tag && !noteTags.includes(tag)) {
          return false;
        }
        if (q) {
          const hay = `${n.title} ${n.summary} ${n.category_name || ''} ${noteTags.join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map((n) => ({
        ...n,
        tags: Array.isArray(n.tags) ? n.tags : [],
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

    if (EDITION.isPureGame) {
      throw new ApiError('未找到该篇笔记', 404, true);
    }

    const numId = parsePositiveNoteId(id);

    let detail = cachedNoteDetails.get(numId);
    if (detail) {
      cachedNoteDetails.delete(numId);
      cachedNoteDetails.set(numId, detail);
    } else {
      let req = inFlightNoteRequests.get(numId);
      if (!req) {
        req = (async (): Promise<NoteDetail> => {
          const url = resolveStaticAssetUrl(`static-data/notes/${numId}.json`);
          const res = await fetch(url);
          const resolveMissingNoteError = async (fallbackStatus: number): Promise<ApiError> => {
            try {
              const idx = await loadStaticIndex();
              if (Array.isArray(idx.notes) && !idx.notes.some((n) => n.id === numId)) {
                return new ApiError('未找到该篇笔记', 404, true);
              }
            } catch {
              // Static index itself failed; preserve existing non-JSON fallback error
            }
            return new ApiError('未找到该篇笔记', fallbackStatus, false);
          };
          if (!res.ok) throw await resolveMissingNoteError(res.status || 404);
          let raw: NoteDetail;
          try {
            raw = (await res.json()) as NoteDetail;
          } catch {
            throw await resolveMissingNoteError(404);
          }
          if (!raw || typeof raw !== 'object') {
            throw await resolveMissingNoteError(404);
          }
          const normalized: NoteDetail = {
            ...raw,
            tags: Array.isArray(raw.tags) ? raw.tags : [],
            views: Number(raw.views) || 0,
            downloads: Number(raw.downloads) || 0,
            content:
              typeof raw.content === 'string' ? resolveNoteContentAssetUrls(raw.content) : '',
            attachments: (Array.isArray(raw.attachments) ? raw.attachments : []).map((a) => ({
              ...a,
              view_url: resolveStaticAssetUrl(a.view_url),
              download_url: resolveStaticAssetUrl(a.download_url),
            })),
          };
          if (cachedNoteDetails.has(numId)) {
            cachedNoteDetails.delete(numId);
          } else if (cachedNoteDetails.size >= MAX_CACHED_NOTE_DETAILS) {
            const oldestKey = cachedNoteDetails.keys().next().value;
            if (oldestKey !== undefined) {
              cachedNoteDetails.delete(oldestKey);
            }
          }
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
    return Array.isArray(idx.games) ? idx.games.map((g) => ({ ...g })) : [];
  },
  createGame: () => readonlyReject(),
  updateGame: () => readonlyReject(),
  deleteGame: () => readonlyReject(),

  // Guestbook Postcard Wall (seeded/starter entries + localStorage interactive postcards & likes!)
  getGuestbook: async (options?: AbortSignal | RequestSignalOptions): Promise<GuestbookEntry[]> => {
    const signal = resolveSignal(options);
    if (signal?.aborted) {
      throw createAbortError();
    }
    const seededEntries = await loadSeededGuestbookEntries(signal);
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
    const nickname = sanitizePlainText(payload.nickname);
    const message = sanitizePlainText(payload.message, { allowNewlines: true });

    const nicknameLen = Array.from(nickname).length;
    const messageLen = Array.from(message).length;

    if (nicknameLen < 1 || nicknameLen > 24) {
      throw new ApiError('访客昵称需为 1~24 个字符', 400, true);
    }
    if (messageLen < 2 || messageLen > 220) {
      throw new ApiError('明信片留言需为 2~220 个字符', 400, true);
    }

    const localEntries = readGuestbookEntries();
    const legacyEntries = readGuestbookEntriesFromKey(LEGACY_LOCAL_GUESTBOOK_KEY);
    const seededEntries = await loadSeededGuestbookEntries();
    const maxExistingId = [...localEntries, ...legacyEntries, ...seededEntries].reduce(
      (max, entry) =>
        Number.isFinite(entry.id) && entry.id < 100000
          ? Math.max(max, Math.floor(entry.id))
          : max,
      0
    );

    const rawEmoji = sanitizePlainText(payload.species_emoji || '🦊');
    const species_emoji = Array.from(rawEmoji).slice(0, 4).join('') || '🦊';

    const rawTitle = sanitizePlainText(payload.title_badge || '');
    const title_badge = Array.from(rawTitle).slice(0, 32).join('');

    const mood_sticker =
      typeof payload.mood_sticker === 'string' &&
      ALLOWED_GUESTBOOK_STICKERS.has(payload.mood_sticker)
        ? payload.mood_sticker
        : '✨';

    const card_color: GuestbookCardColor =
      typeof payload.card_color === 'string' &&
      VALID_GUESTBOOK_COLORS.has(payload.card_color as GuestbookCardColor)
        ? (payload.card_color as GuestbookCardColor)
        : 'cream';

    const created: GuestbookEntry = {
      id: Math.max(101, maxExistingId + 1),
      nickname,
      species_emoji,
      title_badge,
      mood_sticker,
      card_color,
      message,
      likes: 0,
      created_at: formatLocalTimestamp(new Date()),
    };
    writeJsonStorage(LOCAL_GUESTBOOK_KEY, [created, ...localEntries].slice(0, 50));
    return created;
  },
  likeGuestbook: async (id: number): Promise<GuestbookEntry> => {
    if (!Number.isInteger(id) || id <= 0) {
      throw new ApiError('无效的明信片编号', 400, true);
    }
    const list = await staticApi.getGuestbook();
    const found = list.find((e) => e.id === id);
    if (!found) {
      throw new ApiError('明信片不存在或已被移除', 404, true);
    }
    const likeBonus = readSafeCountMap(LOCAL_LIKES_KEY);
    likeBonus[String(id)] = (likeBonus[String(id)] || 0) + 1;
    writeJsonStorage(LOCAL_LIKES_KEY, likeBonus);
    return {
      ...found,
      likes: found.likes + 1,
    };
  },
  deleteGuestbook: async (id: number): Promise<{ ok: boolean }> => {
    if (!Number.isInteger(id) || id <= 0) {
      throw new ApiError('无效的明信片编号', 400, true);
    }
    const localEntries = readGuestbookEntries();
    const legacyEntries = readGuestbookEntriesFromKey(LEGACY_LOCAL_GUESTBOOK_KEY);
    const inLocal = localEntries.some((e) => e.id === id);
    const inLegacy = legacyEntries.some((e) => e.id === id);

    if (!inLocal && !inLegacy) {
      const seededEntries = await loadSeededGuestbookEntries();
      if (seededEntries.some((e) => e.id === id)) {
        throw new ApiError('内置示例明信片不支持删除', 403, true);
      }
      throw new ApiError('明信片不存在', 404, true);
    }

    if (inLocal) {
      writeJsonStorage(
        LOCAL_GUESTBOOK_KEY,
        localEntries.filter((e) => e.id !== id)
      );
    }
    if (inLegacy) {
      writeJsonStorage(
        LEGACY_LOCAL_GUESTBOOK_KEY,
        legacyEntries.filter((e) => e.id !== id)
      );
    }

    const likeBonus = readSafeCountMap(LOCAL_LIKES_KEY);
    const key = String(id);
    if (Object.prototype.hasOwnProperty.call(likeBonus, key)) {
      delete likeBonus[key];
      writeJsonStorage(LOCAL_LIKES_KEY, likeBonus);
    }

    return { ok: true };
  },
};
