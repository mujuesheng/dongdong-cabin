import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const appTarget = (process.env.VITE_APP_TARGET || 'web').trim().toLowerCase();
const isPureGameTarget = appTarget === 'steam' || appTarget === 'mobile-game';
const isOfflineBundle =
  process.env.VITE_STATIC_MODE === 'true' ||
  appTarget === 'steam' ||
  appTarget === 'mobile-game' ||
  appTarget === 'mobile-study';

function buildPureGameManifestJson(rawJson: string): string {
  const manifest = JSON.parse(rawJson) as Record<string, unknown>;
  manifest.name = '福瑞小镇 · Furry Town';
  manifest.short_name = '福瑞小镇';
  manifest.description =
    '治愈系全景像素小镇漫游、25款自研福瑞像素小游戏、空洞肉鸽地牢与六大规则怪谈推理副本。';
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

function pureGameBrandingHtmlPlugin(): Plugin {
  let rootDir = process.cwd();
  let publicDir = 'public';
  let outDir = 'dist';

  return {
    name: 'pure-game-branding-html',
    configResolved(config) {
      rootDir = config.root;
      publicDir = config.publicDir;
      outDir = config.build.outDir;
    },
    configureServer(server) {
      if (!isPureGameTarget) return;
      server.middlewares.use((req, res, next) => {
        const pathname = (req.url || '').split('?')[0];
        if (!publicDir || !pathname.endsWith('/manifest.webmanifest')) {
          next();
          return;
        }
        const manifestSrc = path.resolve(publicDir, 'manifest.webmanifest');
        if (!existsSync(manifestSrc)) {
          next();
          return;
        }
        try {
          const rewritten = buildPureGameManifestJson(readFileSync(manifestSrc, 'utf8'));
          res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          res.end(rewritten);
        } catch {
          next();
        }
      });
    },
    transformIndexHtml(html) {
      let nextHtml = html;
      if (!isOfflineBundle) {
        nextHtml = nextHtml
          .replace(
            /(<link\b[^>]*\bhref=)(["'])\.\/manifest\.webmanifest\2/i,
            '$1$2/manifest.webmanifest$2'
          )
          .replace(
            /(<link\b[^>]*\bhref=)(["'])\.\/icons\/apple-touch-icon\.png\2/i,
            '$1$2/icons/apple-touch-icon.png$2'
          );
      }
      if (!isPureGameTarget) return nextHtml;
      return nextHtml
        .replace(/<title>[\s\S]*?<\/title>/i, '<title>福瑞小镇 · Furry Town</title>')
        .replace(
          /(<meta\b[^>]*\bname=["']description["'][^>]*\bcontent=)["'][^"']*["']/i,
          '$1"福瑞小镇 · Furry Town — 治愈系全景像素小镇漫游、25款自研福瑞像素小游戏、空洞肉鸽地牢与六大规则怪谈推理副本。"'
        );
    },
    closeBundle() {
      if (!isPureGameTarget) return;
      const manifestOut = path.resolve(rootDir, outDir, 'manifest.webmanifest');
      if (!existsSync(manifestOut)) return;
      const rewritten = buildPureGameManifestJson(readFileSync(manifestOut, 'utf8'));
      writeFileSync(manifestOut, rewritten, 'utf8');
    },
  };
}

const PURE_GAME_STUB_COMPONENTS: Readonly<Record<string, string>> = {
  'components/FurryGaokaoAcademyModal': 'FurryGaokaoAcademyModal',
  'components/FurryLeetCode100Modal': 'FurryLeetCode100Modal',
  'components/FurryDemidovichModal': 'FurryDemidovichModal',
  'components/FurryCSQuizModal': 'FurryCSQuizModal',
  'components/PomodoroStudyModal': 'PomodoroStudyModal',
  'components/AdminDebugModal': 'AdminDebugModal',
  'components/AdminCheatPanel': 'AdminCheatPanel',
  'components/Navbar': 'Navbar',
  'components/RoomModals': 'RoomModals',
  'pages/AdminPage': 'AdminPage',
  'pages/HomePage': 'HomePage',
  'pages/NoteDetailPage': 'NoteDetailPage',
  'pages/NoteEditorPage': 'NoteEditorPage',
  'pages/ResourcesPage': 'ResourcesPage',
  'pages/GamesPage': 'GamesPage',
};

const PURE_GAME_STUB_PREFIX = '\0pure-game-stub:';
const PURE_GAME_STATIC_API_REL = 'lib/staticApi';

function buildPureGameStaticApiStub(srcDir: string): string {
  const apiSharedImport = JSON.stringify(
    path.resolve(srcDir, 'lib/apiShared.ts').replace(/\\/g, '/')
  );
  const editionImport = JSON.stringify(
    path.resolve(srcDir, 'lib/editionConfig.ts').replace(/\\/g, '/')
  );

  return `import { ApiError } from ${apiSharedImport};
import { EDITION } from ${editionImport};

const LOCAL_GUESTBOOK_KEY = 'dongdong_static_guestbook_v1';
const LEGACY_LOCAL_GUESTBOOK_KEY = 'dongdong_local_guestbook_v1';
const LOCAL_LIKES_KEY = 'dongdong_static_guestbook_likes_v1';

export const STARTER_GUESTBOOK_ENTRIES = [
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

export function resolveStaticAssetUrl(relPath) {
  if (!relPath) return '';
  const trimmed = relPath.trim();
  if (!trimmed || trimmed.startsWith('//')) return '';
  if (/^(?:https?:|data:|blob:|file:|\\/(?!\\/))/i.test(trimmed)) return trimmed;
  const base = import.meta.env.BASE_URL || './';
  return \`\${base.endsWith('/') ? base : \`\${base}/\`}\${trimmed.replace(/^(?:\\.\\/)+/, '')}\`;
}

function createAbortError() {
  if (typeof DOMException !== 'undefined') {
    return new DOMException('The operation was aborted.', 'AbortError');
  }
  const err = new Error('The operation was aborted.');
  err.name = 'AbortError';
  return err;
}

function resolveSignal(input) {
  if (!input) return undefined;
  if (typeof AbortSignal !== 'undefined' && input instanceof AbortSignal) return input;
  if ('aborted' in input && typeof input.aborted === 'boolean') return input;
  return input.signal;
}

function throwIfAborted(signal) {
  if (signal && signal.aborted) {
    throw createAbortError();
  }
}

const VALID_GUESTBOOK_COLORS = new Set(['cream', 'sakura', 'sky', 'mint']);
const ALLOWED_GUESTBOOK_STICKERS = new Set(['✨', '❤️', '🐾', '🎮', '📚', '🌸']);

function sanitizePlainText(input, opts = {}) {
  if (typeof input !== 'string') return '';
  const allowNewlines = Boolean(opts.allowNewlines);
  let text = input
    .replace(
      allowNewlines
        ? /[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F]/g
        : /[\\u0000-\\u001F\\u007F]/g,
      ''
    )
    .replace(/[<>]/g, '');
  if (allowNewlines) {
    text = text.replace(/\\r\\n?/g, '\\n').replace(/\\n{3,}/g, '\\n\\n');
  } else {
    text = text.replace(/\\s+/g, ' ');
  }
  return text.trim();
}

function sliceCodePoints(value, max) {
  return Array.from(value).slice(0, max).join('');
}

function readSafeCountMap(key) {
  const out = Object.create(null);
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return out;
    const parsed = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return out;
    }
    for (const k of Object.keys(parsed)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      const v = parsed[k];
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        out[k] = v;
      }
    }
    return out;
  } catch {
    return out;
  }
}

function readGuestbookEntriesFromKey(storageKey) {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const result = [];
    for (const item of parsed) {
      if (typeof item !== 'object' || item === null || Array.isArray(item)) continue;
      if (typeof item.id !== 'number' || !Number.isFinite(item.id)) continue;
      if (typeof item.message !== 'string') continue;
      const message = sliceCodePoints(item.message.trim(), 240);
      if (!message) continue;
      const nickname =
        typeof item.nickname === 'string' && item.nickname.trim()
          ? sliceCodePoints(item.nickname.trim(), 24)
          : '路过小动物';
      const species_emoji =
        typeof item.species_emoji === 'string' && item.species_emoji
          ? sliceCodePoints(item.species_emoji, 8)
          : '◆';
      const title_badge =
        typeof item.title_badge === 'string'
          ? sliceCodePoints(item.title_badge, 32)
          : '远道访客';
      const mood_sticker =
        typeof item.mood_sticker === 'string' && item.mood_sticker
          ? sliceCodePoints(item.mood_sticker, 8)
          : '✦';
      const card_color =
        typeof item.card_color === 'string' && VALID_GUESTBOOK_COLORS.has(item.card_color)
          ? item.card_color
          : 'cream';
      const likes =
        typeof item.likes === 'number' && Number.isFinite(item.likes) && item.likes >= 0
          ? Math.floor(item.likes)
          : 0;
      const created_at =
        typeof item.created_at === 'string' ? sliceCodePoints(item.created_at, 32) : '';
      result.push({
        id: item.id,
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

function writeJsonStorage(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function formatLocalTimestamp(date = new Date()) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mi = String(date.getMinutes()).padStart(2, '0');
  return \`\${yyyy}-\${mm}-\${dd} \${hh}:\${mi}\`;
}

function unsupportedReject() {
  return Promise.reject(new ApiError('当前版本为纯游戏模式，不支持此操作', 403, true));
}

export const staticApi = {
  getAuth: async (options) => {
    throwIfAborted(resolveSignal(options));
    return { authenticated: false, isDefaultPassword: false };
  },
  login: () => unsupportedReject(),
  logout: async () => ({ ok: true }),
  changePassword: () => unsupportedReject(),

  getSettings: async (options) => {
    throwIfAborted(resolveSignal(options));
    return {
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
    };
  },
  updateSettings: () => unsupportedReject(),

  getCategories: async (opts, options) => {
    throwIfAborted(resolveSignal(options) ?? opts?.signal);
    return [];
  },
  createCategory: () => unsupportedReject(),
  updateCategory: () => unsupportedReject(),
  deleteCategory: () => unsupportedReject(),

  getTags: async (opts, options) => {
    throwIfAborted(resolveSignal(options) ?? opts?.signal);
    return [];
  },
  getNotes: async (params = {}, options) => {
    throwIfAborted(resolveSignal(options) ?? params.signal);
    return [];
  },
  getNote: async (_id, options, signalArg) => {
    const signal =
      signalArg ?? (typeof options === 'object' && options !== null ? options.signal : undefined);
    throwIfAborted(signal);
    throw new ApiError('当前内容不可用', 404, true);
  },
  createNote: () => unsupportedReject(),
  updateNote: () => unsupportedReject(),
  deleteNote: () => unsupportedReject(),

  getResources: async (params = {}, options) => {
    throwIfAborted(resolveSignal(options) ?? params.signal);
    return [];
  },
  uploadResources: () => unsupportedReject(),
  updateResource: () => unsupportedReject(),
  deleteResource: () => unsupportedReject(),

  getGames: async (options) => {
    throwIfAborted(resolveSignal(options));
    return [];
  },
  createGame: () => unsupportedReject(),
  updateGame: () => unsupportedReject(),
  deleteGame: () => unsupportedReject(),

  getGuestbook: async (options) => {
    throwIfAborted(resolveSignal(options));
    const seededEntries = STARTER_GUESTBOOK_ENTRIES.map((e) => ({ ...e }));
    const localEntries = readGuestbookEntriesFromKey(LOCAL_GUESTBOOK_KEY);
    const legacyEntries = readGuestbookEntriesFromKey(LEGACY_LOCAL_GUESTBOOK_KEY);
    const likeBonus = readSafeCountMap(LOCAL_LIKES_KEY);
    const seenIds = new Set();
    const merged = [];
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
  postGuestbook: async (payload) => {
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
    const localEntries = readGuestbookEntriesFromKey(LOCAL_GUESTBOOK_KEY);
    const legacyEntries = readGuestbookEntriesFromKey(LEGACY_LOCAL_GUESTBOOK_KEY);
    const maxExistingId = [...localEntries, ...legacyEntries, ...STARTER_GUESTBOOK_ENTRIES].reduce(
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
    const card_color =
      typeof payload.card_color === 'string' && VALID_GUESTBOOK_COLORS.has(payload.card_color)
        ? payload.card_color
        : 'cream';
    const created = {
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
  likeGuestbook: async (id) => {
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
  deleteGuestbook: async (id) => {
    if (!Number.isInteger(id) || id <= 0) {
      throw new ApiError('无效的明信片编号', 400, true);
    }
    const localEntries = readGuestbookEntriesFromKey(LOCAL_GUESTBOOK_KEY);
    const legacyEntries = readGuestbookEntriesFromKey(LEGACY_LOCAL_GUESTBOOK_KEY);
    const inLocal = localEntries.some((e) => e.id === id);
    const inLegacy = legacyEntries.some((e) => e.id === id);
    if (!inLocal && !inLegacy) {
      if (STARTER_GUESTBOOK_ENTRIES.some((e) => e.id === id)) {
        throw new ApiError('内置示例明信片不支持删除', 403, true);
      }
      throw new ApiError('明信片不存在', 404, true);
    }
    if (inLocal) {
      writeJsonStorage(LOCAL_GUESTBOOK_KEY, localEntries.filter((e) => e.id !== id));
    }
    if (inLegacy) {
      writeJsonStorage(LEGACY_LOCAL_GUESTBOOK_KEY, legacyEntries.filter((e) => e.id !== id));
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
`;
}

function pureGameStripStudyAdminPlugin(): Plugin {
  let srcDir = path.resolve(process.cwd(), 'src');

  return {
    name: 'pure-game-strip-study-admin',
    apply: 'build',
    enforce: 'pre',
    configResolved(config) {
      srcDir = path.resolve(config.root, 'src');
    },
    resolveId(source, importer) {
      if (!isPureGameTarget || !importer) return null;
      const cleanSource = source.split('?')[0];
      if (!cleanSource.startsWith('.') && !path.isAbsolute(cleanSource)) {
        return null;
      }
      const cleanImporter = importer.split('?')[0];
      const resolvedPath = cleanSource.startsWith('.')
        ? path.resolve(path.dirname(cleanImporter), cleanSource)
        : path.resolve(cleanSource);
      const rel = path
        .relative(srcDir, resolvedPath)
        .replace(/\\/g, '/')
        .replace(/\.(?:tsx|ts|jsx|js)$/, '');
      if (rel.startsWith('..')) {
        return null;
      }
      if (rel === PURE_GAME_STATIC_API_REL) {
        return `${PURE_GAME_STUB_PREFIX}${PURE_GAME_STATIC_API_REL}`;
      }
      if (!Object.prototype.hasOwnProperty.call(PURE_GAME_STUB_COMPONENTS, rel)) {
        return null;
      }
      return `${PURE_GAME_STUB_PREFIX}${rel}`;
    },
    load(id) {
      if (!isPureGameTarget || !id.startsWith(PURE_GAME_STUB_PREFIX)) return null;
      const rel = id.slice(PURE_GAME_STUB_PREFIX.length);
      if (rel === PURE_GAME_STATIC_API_REL) {
        return buildPureGameStaticApiStub(srcDir);
      }
      const exportName = PURE_GAME_STUB_COMPONENTS[rel];
      if (!exportName) return null;
      return `export function ${exportName}() { return null; }\nexport default ${exportName};\n`;
    },
    transform(code, id) {
      if (!isPureGameTarget) return null;
      const cleanId = id.split('?')[0].replace(/\\/g, '/');
      if (!cleanId.endsWith('/src/index.css')) return null;
      const stripped = code.replace(/^\s*@plugin\s+["']@tailwindcss\/typography["'];\s*$/gm, '');
      return stripped === code ? null : { code: stripped, map: null };
    },
  };
}

const outDirByTarget: Record<string, string> = {
  web: process.env.VITE_STATIC_MODE === 'true' ? 'dist-static' : 'dist',
  steam: 'dist-steam',
  'mobile-game': 'dist-mobile-game',
  'mobile-study': 'dist-mobile-study',
};

export default defineConfig({
  base: isOfflineBundle ? './' : '/',
  plugins: [
    ...(isPureGameTarget ? [pureGameStripStudyAdminPlugin()] : []),
    react(),
    tailwindcss(),
    pureGameBrandingHtmlPlugin(),
  ],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: outDirByTarget[appTarget] ?? 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const norm = id.replace(/\\/g, '/').split('?')[0];
          if (norm.includes('/node_modules/')) {
            if (norm.includes('/node_modules/three/')) return 'vendor-three';
            if (norm.includes('/node_modules/katex/')) return 'vendor-katex';
            if (
              norm.includes('/node_modules/react-router') ||
              norm.includes('/node_modules/@remix-run/')
            ) {
              return 'vendor-router';
            }
            if (norm.includes('/node_modules/lucide-react/')) return 'vendor-icons';
            if (
              norm.includes('/node_modules/react/') ||
              norm.includes('/node_modules/react-dom/') ||
              norm.includes('/node_modules/scheduler/')
            ) {
              return 'vendor-core';
            }
            return undefined;
          }
          if (norm.endsWith('/src/styles/pixel-ui-themes.css')) {
            return 'pixel-ui-themes';
          }
          if (norm.endsWith('/src/lib/editionConfig.ts')) {
            return 'vendor-core';
          }
          if (
            norm.includes('/src/lib/storyArcs/arc0') ||
            norm.includes('/src/lib/storyArcs/loreCast')
          ) {
            return 'story-arcs-data';
          }
          if (
            norm.endsWith('/src/lib/ghostShipScript.ts') ||
            norm.endsWith('/src/lib/snowstormManorScript.ts') ||
            norm.endsWith('/src/lib/midnightZooScript.ts') ||
            norm.endsWith('/src/lib/lighthouseStoryScript.ts') ||
            norm.endsWith('/src/lib/mapleParadeScript.ts') ||
            norm.endsWith('/src/lib/anomalyTrainData.ts') ||
            norm.endsWith('/src/lib/storyArcs/cutsceneStaging.ts')
          ) {
            return 'story-mystery-scripts';
          }
          if (
            norm.endsWith('/src/lib/hiResCharacterSprites.ts') ||
            norm.endsWith('/src/lib/hiResPetSprites.ts') ||
            norm.endsWith('/src/lib/nb3SpriteEngine.ts') ||
            norm.endsWith('/src/lib/nb3Customization.ts') ||
            norm.endsWith('/src/lib/nb3Actions8fManifest.ts') ||
            norm.endsWith('/src/lib/character.ts') ||
            norm.endsWith('/src/lib/pixelRenderer.ts') ||
            norm.endsWith('/src/lib/pixelcoreLighting2D.ts')
          ) {
            return 'town-sprites';
          }
          if (
            norm.endsWith('/src/lib/lyingFlatBgm.ts') ||
            norm.endsWith('/src/lib/studioAudioPlayer.ts') ||
            norm.endsWith('/src/lib/studioMusicCatalog.ts') ||
            norm.endsWith('/src/lib/sound.ts') ||
            norm.endsWith('/src/lib/pixelfxAudio.ts') ||
            norm.endsWith('/src/lib/earshotAudio.ts') ||
            norm.endsWith('/src/lib/instanceAmbientAudio.ts')
          ) {
            return 'town-audio';
          }
          if (
            norm.endsWith('/src/lib/lyingFlatTypes.ts') ||
            norm.endsWith('/src/lib/townEconomy.ts') ||
            norm.endsWith('/src/lib/storyArcs/sideQuests.ts') ||
            norm.endsWith('/src/lib/storyArcs/worldLoreEggs.ts') ||
            norm.endsWith('/src/lib/friendBonding.ts') ||
            norm.endsWith('/src/lib/petBonding.ts') ||
            norm.endsWith('/src/lib/townTreasureHunt.ts')
          ) {
            return 'town-lore-state';
          }
          if (
            norm.includes('/src/lib/dungeonBgm') ||
            norm.includes('/src/lib/weaponSfx')
          ) {
            return 'dungeon-audio';
          }
          if (
            norm.includes('/src/lib/dungeonBossCatalog24') ||
            norm.includes('/src/lib/dungeonBossEngine')
          ) {
            return 'dungeon-boss';
          }
          if (
            norm.includes('/src/lib/dungeonEnemies')
          ) {
            return 'dungeon-enemies';
          }
          if (
            norm.includes('/src/lib/dungeonWeapons') ||
            norm.includes('/src/lib/dungeonData') ||
            norm.includes('/src/lib/dungeonRelics') ||
            norm.includes('/src/lib/dungeonBindings') ||
            norm.includes('/src/lib/dungeonClearRecords')
          ) {
            return 'dungeon-catalog';
          }
          if (
            norm.includes('/src/lib/dungeonProps') ||
            norm.includes('/src/lib/dungeonRoomLayouts') ||
            norm.includes('/src/lib/dungeonTraps') ||
            norm.includes('/src/lib/dungeonDestructibles') ||
            norm.includes('/src/lib/dungeonSecretWalls') ||
            norm.includes('/src/lib/dungeonVerticalRoutes') ||
            norm.includes('/src/lib/roguelikeDungeon') ||
            norm.includes('/src/lib/dungeonCamera')
          ) {
            return 'dungeon-world';
          }
          if (
            norm.includes('/src/lib/dungeonBiomes') ||
            norm.includes('/src/lib/modularHdSprites') ||
            norm.includes('/src/lib/weaponSignatureVfx') ||
            norm.includes('/src/lib/pixelfxKineticVfx')
          ) {
            return 'dungeon-vfx';
          }
          if (norm.endsWith('/src/data/gaokaoCurriculum.json')) {
            return 'gaokao-curriculum';
          }
          if (norm.includes('/src/lib/gaokao/mathBank')) return 'gaokao-bank-math';
          if (norm.includes('/src/lib/gaokao/physicsBank')) return 'gaokao-bank-physics';
          if (norm.includes('/src/lib/gaokao/chemistryBank')) return 'gaokao-bank-chemistry';
          if (norm.includes('/src/lib/gaokao/biologyBank')) return 'gaokao-bank-biology';
          if (norm.includes('/src/lib/gaokao/englishBank')) return 'gaokao-bank-english';
          if (norm.includes('/src/lib/gaokao/chineseBank')) return 'gaokao-bank-chinese';
          return undefined;
        },
      },
    },
  },
});
