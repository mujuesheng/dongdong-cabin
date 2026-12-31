import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { db, UPLOADS_DIR } from './db.js';
import { isAdminRequest, requireAdmin } from './auth.js';
import { parsePositiveInt } from './utils.js';
import authRoutes from './routes/auth.js';
import settingsRoutes from './routes/settings.js';
import categoriesRoutes from './routes/categories.js';
import notesRoutes from './routes/notes.js';
import resourcesRoutes from './routes/resources.js';
import gamesRoutes from './routes/games.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_DIST = path.resolve(__dirname, '../client/dist');
const CLIENT_DIST_STEAM = path.resolve(__dirname, '../client/dist-steam');
const CLIENT_PUBLIC_BGM = path.resolve(__dirname, '../client/public/bgm');

const app = express();
const parsedPort = Number(process.env.PORT);
const PORT =
  Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535
    ? parsedPort
    : 3001;

app.disable('x-powered-by');
function parseTrustProxySetting(raw) {
  if (raw === undefined || raw === null) return undefined;
  const trimmed = String(raw).trim();
  if (!trimmed) return undefined;
  const lower = trimmed.toLowerCase();
  if (lower === 'true') return true;
  if (lower === 'false') return false;
  if (/^\d+$/.test(trimmed)) {
    const n = Number(trimmed);
    if (Number.isSafeInteger(n)) return n;
  }
  return trimmed;
}
const trustProxySetting = parseTrustProxySetting(process.env.TRUST_PROXY);
if (trustProxySetting !== undefined) {
  app.set('trust proxy', trustProxySetting);
}
let isShuttingDown = false;

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (isShuttingDown) {
    res.setHeader('Connection', 'close');
    return res.status(503).json({ error: '服务正在关闭，请稍后重试' });
  }
  return next();
});

const DEFAULT_CORS_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3001',
  'http://127.0.0.1:3001',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
];
const EXTRA_CORS_ORIGINS = String(process.env.CORS_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean)
  .flatMap((o) => {
    try {
      const parsed = new URL(o);
      if (
        parsed.origin === 'null' ||
        (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
      ) {
        console.warn(`[Server] Ignoring invalid CORS_ORIGINS entry: ${o}`);
        return [];
      }
      return [parsed.origin];
    } catch {
      console.warn(`[Server] Ignoring malformed CORS_ORIGINS entry: ${o}`);
      return [];
    }
  });
const includeDefaultCorsOrigins =
  process.env.NODE_ENV !== 'production' && !String(process.env.CORS_ORIGINS || '').trim();
const ALLOWED_CORS_ORIGINS = new Set(
  includeDefaultCorsOrigins
    ? [...DEFAULT_CORS_ORIGINS, ...EXTRA_CORS_ORIGINS]
    : EXTRA_CORS_ORIGINS
);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || ALLOWED_CORS_ORIGINS.has(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

app.use('/api', (req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD') {
    res.vary('Cookie');
  }
  if (isAdminRequest(req)) {
    res.setHeader('Cache-Control', 'private, no-store');
  }
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    return next();
  }
  const trustProxyFn = req.app.get('trust proxy fn');
  const forwardedHost =
    typeof trustProxyFn === 'function' && trustProxyFn(req.socket?.remoteAddress || '', 0)
      ? String(req.headers['x-forwarded-host'] || '')
          .split(',')[0]
          .trim()
      : '';
  const rawHost = forwardedHost || req.get('host');
  let sameOrigin = null;
  if (rawHost) {
    try {
      sameOrigin = new URL(`${req.protocol}://${rawHost}`).origin;
    } catch {
      sameOrigin = null;
    }
  }
  const origin = req.headers.origin;
  if (origin !== undefined) {
    try {
      const normalizedOrigin = new URL(origin).origin;
      if ((sameOrigin && normalizedOrigin === sameOrigin) || ALLOWED_CORS_ORIGINS.has(normalizedOrigin)) {
        return next();
      }
    } catch {
      return res.status(403).json({ error: '禁止跨站请求' });
    }
    return res.status(403).json({ error: '禁止跨站请求' });
  }
  const secFetchSite = req.headers['sec-fetch-site'];
  if (secFetchSite !== undefined) {
    const values = Array.isArray(secFetchSite) ? secFetchSite : [secFetchSite];
    const allowedSecFetchSite = values.every((value) => {
      const normalized = String(value).trim().toLowerCase();
      return normalized === 'same-origin' || normalized === 'none';
    });
    if (!allowedSecFetchSite) {
      return res.status(403).json({ error: '禁止跨站请求' });
    }
  }
  const referer = req.headers.referer;
  if (referer !== undefined) {
    try {
      const refOrigin = new URL(referer).origin;
      if ((sameOrigin && refOrigin === sameOrigin) || ALLOWED_CORS_ORIGINS.has(refOrigin)) {
        return next();
      }
    } catch {
      return res.status(403).json({ error: '禁止跨站请求' });
    }
    return res.status(403).json({ error: '禁止跨站请求' });
  }
  return next();
});

// Serve custom Suno / ACE-Step 1.5 BGM audio files directly from client/public/bgm (no rebuild needed!)
const BGM_AUDIO_EXTS = new Set(['.mp3', '.ogg', '.wav', '.m4a', '.webm']);
const BGM_DIRS = [CLIENT_PUBLIC_BGM, path.join(CLIENT_DIST, 'bgm')];

function resolveSafeBgmFile(dir, filename) {
  if (
    typeof filename !== 'string' ||
    !filename ||
    filename.startsWith('.') ||
    filename.includes('/') ||
    filename.includes('\\') ||
    filename.includes('\0') ||
    filename.includes('..') ||
    path.basename(filename) !== filename
  ) {
    return null;
  }
  const ext = path.extname(filename).toLowerCase();
  if (!BGM_AUDIO_EXTS.has(ext)) {
    return null;
  }
  try {
    const realDir = fs.realpathSync(dir);
    const candidate = path.join(realDir, filename);
    const lst = fs.lstatSync(candidate);
    if (!lst.isFile()) {
      return null;
    }
    const realPath = fs.realpathSync(candidate);
    const dirPrefix = realDir.endsWith(path.sep) ? realDir : `${realDir}${path.sep}`;
    if (!realPath.startsWith(dirPrefix)) {
      return null;
    }
    const rel = path.relative(realDir, realPath);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
      return null;
    }
    if (!fs.statSync(realPath).isFile()) {
      return null;
    }
    return realPath;
  } catch {
    return null;
  }
}

app.get('/bgm/:filename', (req, res, next) => {
  const filename = req.params.filename;
  let resolvedPath = null;
  for (const dir of BGM_DIRS) {
    const candidate = resolveSafeBgmFile(dir, filename);
    if (candidate) {
      resolvedPath = candidate;
      break;
    }
  }
  if (!resolvedPath) {
    return res.status(404).end();
  }
  return res.sendFile(
    path.basename(resolvedPath),
    { root: path.dirname(resolvedPath), dotfiles: 'deny', cacheControl: true },
    (err) => {
      if (!err) return;
      if (err.code === 'ECONNABORTED' || err.code === 'EPIPE' || err.code === 'ECANCELED') {
        return;
      }
      if (!res.headersSent) {
        if (err.code === 'ENOENT' || err.status === 404 || err.statusCode === 404) {
          res.status(404).end();
          return;
        }
        if (err.status === 416 || err.statusCode === 416) {
          const contentRange = err.headers?.['Content-Range'];
          if (contentRange) {
            res.setHeader('Content-Range', contentRange);
          }
          res.setHeader('Accept-Ranges', 'bytes');
          res.status(416).end();
          return;
        }
        next(err);
      }
    }
  );
});

app.use('/bgm', (_req, res) => {
  res.status(404).end();
});

app.get('/api/bgm/list', (_req, res) => {
  const tracks = Object.create(null);
  for (const dir of BGM_DIRS) {
    if (!fs.existsSync(dir)) continue;
    try {
      for (const file of fs.readdirSync(dir)) {
        if (!resolveSafeBgmFile(dir, file)) continue;
        const rawExt = path.extname(file);
        const base = path.basename(file, rawExt);
        if (!base) continue;
        if (!tracks[base]) {
          tracks[base] = `/bgm/${encodeURIComponent(file)}`;
        }
      }
    } catch {
      // ignore scan errors
    }
  }
  res.json({ tracks });
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/categories', categoriesRoutes);
app.use('/api/notes', notesRoutes);
app.use('/api/resources', resourcesRoutes);
app.use('/api/games', gamesRoutes);

// --- In-memory sliding-window rate limiter ---
const RATE_LIMIT_MAX_KEYS = 10_000;
const RATE_LIMIT_PRUNE_INTERVAL_MS = 60 * 1000;

function createRateLimiter({ windowMs, max, message }) {
  const hits = new Map();
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, timestamps] of hits) {
      const fresh = timestamps.filter((ts) => now - ts < windowMs);
      if (fresh.length === 0) {
        hits.delete(key);
      } else {
        hits.set(key, fresh);
      }
    }
  }, RATE_LIMIT_PRUNE_INTERVAL_MS);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }

  function setHit(key, timestamps) {
    if (hits.has(key)) {
      hits.delete(key);
    } else {
      while (hits.size >= RATE_LIMIT_MAX_KEYS) {
        const oldestKey = hits.keys().next().value;
        if (oldestKey === undefined) break;
        hits.delete(oldestKey);
      }
    }
    hits.set(key, timestamps);
  }

  return (req, res, next) => {
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    const existing = hits.get(key);
    const recent = existing ? existing.filter((ts) => now - ts < windowMs) : [];

    if (recent.length >= max) {
      setHit(key, recent);
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - recent[0])) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({ error: message });
    }

    recent.push(now);
    setHit(key, recent);
    return next();
  };
}

const guestbookPostLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 8,
  message: '留言太频繁啦，请稍后再试～',
});

const guestbookLikeLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 40,
  message: '点赞太快啦，休息一下吧～',
});

// --- Guestbook Postcard Wall (/api/guestbook) ---
const ALLOWED_GUESTBOOK_COLORS = new Set(['cream', 'sakura', 'sky', 'mint']);
const ALLOWED_GUESTBOOK_STICKERS = new Set(['✨', '❤️', '🐾', '🎮', '📚', '🌸']);

function sanitizePlainText(input, { allowNewlines = false } = {}) {
  if (typeof input !== 'string') return '';
  let text = input
    // Strip ASCII control characters (optionally preserve newlines)
    .replace(allowNewlines ? /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g, '')
    // Prevent raw HTML tag injection in plain-text postcards
    .replace(/[<>]/g, '');

  if (allowNewlines) {
    text = text.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n');
  } else {
    text = text.replace(/\s+/g, ' ');
  }
  return text.trim();
}

function formatLocalTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

app.get('/api/guestbook', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT id, nickname, species_emoji, title_badge, mood_sticker, card_color, message, likes, created_at
       FROM guestbook_entries
       ORDER BY id DESC
       LIMIT 60`
    )
    .all();
  res.json(rows);
});

app.post('/api/guestbook', guestbookPostLimiter, (req, res) => {
  const body = req.body || {};
  if (typeof body.nickname !== 'string' || body.nickname.length > 256) {
    return res.status(400).json({ error: '访客昵称需为 1~24 个字符' });
  }
  if (typeof body.message !== 'string' || body.message.length > 2048) {
    return res.status(400).json({ error: '明信片留言需为 2~220 个字符' });
  }
  if (
    body.species_emoji !== undefined &&
    body.species_emoji !== null &&
    (typeof body.species_emoji !== 'string' || body.species_emoji.length > 256)
  ) {
    return res.status(400).json({ error: '头像图标格式无效或过长' });
  }
  if (
    body.title_badge !== undefined &&
    body.title_badge !== null &&
    (typeof body.title_badge !== 'string' || body.title_badge.length > 256)
  ) {
    return res.status(400).json({ error: '头衔徽章格式无效或过长' });
  }

  const nickname = sanitizePlainText(body.nickname);
  const message = sanitizePlainText(body.message, { allowNewlines: true });

  const nicknameLen = Array.from(nickname).length;
  const messageLen = Array.from(message).length;

  if (nicknameLen < 1 || nicknameLen > 24) {
    return res.status(400).json({ error: '访客昵称需为 1~24 个字符' });
  }
  if (messageLen < 2 || messageLen > 220) {
    return res.status(400).json({ error: '明信片留言需为 2~220 个字符' });
  }

  const rawEmoji = sanitizePlainText(body.species_emoji || '🦊');
  const speciesEmoji = Array.from(rawEmoji).slice(0, 4).join('') || '🦊';

  const rawTitle = sanitizePlainText(body.title_badge || '');
  const titleBadge = Array.from(rawTitle).slice(0, 32).join('');

  const moodSticker = ALLOWED_GUESTBOOK_STICKERS.has(body.mood_sticker)
    ? body.mood_sticker
    : '✨';

  const cardColor = ALLOWED_GUESTBOOK_COLORS.has(body.card_color)
    ? body.card_color
    : 'cream';

  const createdAt = formatLocalTimestamp();

  const created = db
    .prepare(
      `INSERT INTO guestbook_entries (
        nickname, species_emoji, title_badge, mood_sticker, card_color, message, likes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 0, ?)
      RETURNING id, nickname, species_emoji, title_badge, mood_sticker, card_color, message, likes, created_at`
    )
    .get(nickname, speciesEmoji, titleBadge, moodSticker, cardColor, message, createdAt);

  res.status(201).json(created);
});

app.post('/api/guestbook/:id/like', guestbookLikeLimiter, (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return res.status(400).json({ error: '无效的明信片编号' });
  }

  const updated = db
    .prepare(
      `UPDATE guestbook_entries
       SET likes = likes + 1
       WHERE id = ?
       RETURNING id, nickname, species_emoji, title_badge, mood_sticker, card_color, message, likes, created_at`
    )
    .get(id);

  if (!updated) {
    return res.status(404).json({ error: '明信片不存在或已被移除' });
  }

  res.json(updated);
});

app.delete('/api/guestbook/:id', requireAdmin, (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return res.status(400).json({ error: '无效的明信片编号' });
  }

  const result = db.prepare('DELETE FROM guestbook_entries WHERE id = ?').run(id);
  if (result.changes === 0) {
    return res.status(404).json({ error: '明信片不存在' });
  }
  res.json({ ok: true });
});

// Unmatched API routes return clean JSON 404 instead of SPA HTML
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API 接口不存在' });
});

const STATIC_ASSET_EXT_RE = /\.[a-z0-9]{1,8}$/i;

// Serve Steam Pure-Game Edition (《福瑞小镇》) at /steam/
app.use((req, res, next) => {
  if (req.method === 'GET' && req.path === '/steam' && !req.originalUrl.startsWith('/steam/')) {
    const qIdx = req.originalUrl.indexOf('?');
    const qs = qIdx >= 0 ? req.originalUrl.slice(qIdx) : '';
    return res.redirect(302, '/steam/' + qs);
  }
  return next();
});
app.use('/steam', express.static(CLIENT_DIST_STEAM));
app.use('/steam', (req, res, next) => {
  if (req.method === 'GET' && STATIC_ASSET_EXT_RE.test(req.path)) {
    return res.status(404).end();
  }
  const steamIndex = path.join(CLIENT_DIST_STEAM, 'index.html');
  if (req.method === 'GET' && fs.existsSync(steamIndex)) {
    return res.sendFile('index.html', { root: CLIENT_DIST_STEAM });
  }
  return next();
});

// Serve Web Study + Portal Edition (《东东的小屋》) at /
app.use(express.static(CLIENT_DIST));
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api/') && STATIC_ASSET_EXT_RE.test(req.path)) {
    return res.status(404).end();
  }
  const webIndex = path.join(CLIENT_DIST, 'index.html');
  if (req.method === 'GET' && !req.path.startsWith('/api/') && fs.existsSync(webIndex)) {
    return res.sendFile('index.html', { root: CLIENT_DIST });
  }
  return next();
});

// Global error handler (JSON parsing, payload limits, Multer limits, generic 500)
app.use((err, req, res, next) => {
  const uploadedFiles = [];
  if (Array.isArray(req?.files)) {
    uploadedFiles.push(...req.files);
  } else if (req?.files && typeof req.files === 'object') {
    for (const group of Object.values(req.files)) {
      if (Array.isArray(group)) {
        uploadedFiles.push(...group);
      }
    }
  }
  if (req?.file) {
    uploadedFiles.push(req.file);
  }
  for (const file of uploadedFiles) {
    const filePath =
      file?.path || (file?.filename ? path.join(UPLOADS_DIR, path.basename(file.filename)) : '');
    if (filePath && fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch {
        // Ignore unlink race
      }
    }
  }

  if (res.headersSent) {
    return next(err);
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: '请求体积过大，请缩小后重试' });
  }
  if (err?.type === 'entity.parse.failed' || err?.status === 400) {
    return res.status(400).json({ error: '请求体 JSON 格式无效' });
  }
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: '单个文件大小不能超过 100 MB' });
  }
  if (err?.code === 'LIMIT_FILE_COUNT') {
    return res.status(400).json({ error: '单次最多上传 20 个文件' });
  }
  if (err?.code === 'LIMIT_UNEXPECTED_FILE') {
    return res.status(400).json({ error: '上传的文件字段无效或超出限制' });
  }
  if (err?.name === 'MulterError') {
    return res.status(400).json({ error: '文件上传参数无效或超出限制' });
  }
  const sqlitePrimaryCode = typeof err?.errcode === 'number' ? err.errcode & 0xff : null;
  if (err?.code === 'ERR_SQLITE_ERROR' && (sqlitePrimaryCode === 5 || sqlitePrimaryCode === 6)) {
    res.setHeader('Retry-After', '1');
    return res.status(503).json({ error: '服务繁忙，请稍后重试' });
  }
  console.error('[Server Error]', err);
  return res.status(500).json({ error: '服务器内部错误，请稍后重试' });
});

const server = app.listen(PORT, () => {
  console.log(`\n📚 学习版（东东的小屋）: http://localhost:${PORT}/`);
  console.log(`🐾 游戏版（福瑞小镇 · Steam预览）: http://localhost:${PORT}/steam/`);
});

server.on('error', (err) => {
  console.error('[Server] Listen error:', err);
  try {
    db.close();
  } catch {
    // Ignore DB close error on startup bind failure
  }
  process.exit(1);
});

function gracefulShutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`\n[Server] Received ${signal}; shutting down gracefully...`);

  const forceExitTimer = setTimeout(() => {
    server.closeAllConnections?.();
    try {
      db.close();
    } catch {
      // Ignore close error on forced exit
    }
    process.exit(1);
  }, 5000);
  if (typeof forceExitTimer.unref === 'function') {
    forceExitTimer.unref();
  }

  server.close(() => {
    clearTimeout(forceExitTimer);
    let exitCode = 0;
    try {
      try {
        db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
      } catch {
        // Ignore WAL checkpoint errors during shutdown
      }
      db.close();
    } catch (err) {
      console.error('[Server] Failed to close database during shutdown:', err);
      exitCode = 1;
    } finally {
      process.exit(exitCode);
    }
  });
  server.closeIdleConnections?.();
}

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
