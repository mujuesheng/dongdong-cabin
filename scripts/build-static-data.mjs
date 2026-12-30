/**
 * Dual-purpose Static Content Exporter & GitHub Pages Static Index Builder
 * for 《东东的小屋》 (Personal Knowledge Base & Furry Pixel World).
 *
 * Modes:
 *   1. `--export-db`:
 *        Exports all published notes from local `data/notes.db` into editable
 *        Markdown files under `content/notes/*.md` + `content/meta.json`.
 *        (Safe to run locally anytime; keeps local Express + SQLite untouched!)
 *
 *   2. `--build` (default, runs cleanly on GitHub Actions with ZERO SQLite):
 *        Scans `content/notes/*.md` + `content/meta.json` and generates
 *        `client/public/static-data/index.json`, `notes/<id>.json`, and `notes/<id>.md`.
 *        Any new `.md` file dropped into `content/notes/` is automatically published!
 *
 *   3. Optional `--include-uploads`:
 *        Syncs files from `content/uploads/` (or `data/uploads/`) into
 *        `client/public/uploads/` so PDFs, images, and slides work statically.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const DB_PATH = path.join(DATA_DIR, 'notes.db');
const DATA_UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

const CONTENT_DIR = path.join(ROOT_DIR, 'content');
const CONTENT_NOTES_DIR = path.join(CONTENT_DIR, 'notes');
const CONTENT_UPLOADS_DIR = path.join(CONTENT_DIR, 'uploads');
const CONTENT_META_PATH = path.join(CONTENT_DIR, 'meta.json');

const STATIC_OUT_DIR = path.join(ROOT_DIR, 'client', 'public', 'static-data');
const STATIC_NOTES_DIR = path.join(STATIC_OUT_DIR, 'notes');
const STATIC_UPLOADS_DIR = path.join(ROOT_DIR, 'client', 'public', 'uploads');

const args = new Set(process.argv.slice(2));
const doExportDb = args.has('--export-db');
const doBuild = args.has('--build') || !doExportDb;
const doIncludeUploads = args.has('--include-uploads');
const doCleanGenerated = args.has('--clean');

function normalizeFileType(fileType) {
  if (fileType === 'document') return 'word';
  if (fileType === 'presentation') return 'ppt';
  return fileType || 'other';
}

function safeSlug(str) {
  return String(str || 'note')
    .replace(/[\x00-\x1f\x7f]+/g, '')
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48) || 'note';
}

function escapeYamlString(val) {
  const s = String(val ?? '').replace(/\r?\n/g, ' ').trim();
  return JSON.stringify(s);
}

function serializeFrontmatter(meta) {
  const lines = ['---'];
  if (meta.id !== undefined && meta.id !== null) lines.push(`id: ${meta.id}`);
  lines.push(`title: ${escapeYamlString(meta.title)}`);
  if (meta.summary) lines.push(`summary: ${escapeYamlString(meta.summary)}`);
  if (meta.category) lines.push(`category: ${escapeYamlString(meta.category)}`);
  if (Array.isArray(meta.tags) && meta.tags.length > 0) {
    lines.push(`tags: [${meta.tags.map((t) => escapeYamlString(t)).join(', ')}]`);
  } else {
    lines.push('tags: []');
  }
  lines.push(`is_pinned: ${Boolean(meta.is_pinned)}`);
  if (meta.views) lines.push(`views: ${Number(meta.views) || 0}`);
  if (meta.downloads) lines.push(`downloads: ${Number(meta.downloads) || 0}`);
  if (meta.created_at) lines.push(`created_at: ${escapeYamlString(meta.created_at)}`);
  if (meta.updated_at) lines.push(`updated_at: ${escapeYamlString(meta.updated_at)}`);
  lines.push('---');
  return lines.join('\n');
}

const UNSAFE_STATIC_UPLOAD_EXTS = new Set([
  '.html',
  '.htm',
  '.xhtml',
  '.xht',
  '.shtml',
  '.mhtml',
  '.mht',
  '.xml',
  '.xsl',
  '.xslt',
  '.svgz',
  '.swf',
  '.js',
  '.mjs',
  '.cjs',
  '.svg',
]);
const DANGEROUS_SVG_RE =
  /<(?:[a-z0-9_.-]+:)?(?:script|foreignobject|iframe|embed|object|animate|animatemotion|animatetransform|set|handler|use|feimage|a|meta|link|base|form|input|button|style|math|discard|audio|video)\b|<(?:[a-z0-9_.-]+:)?image\b[^>]*\b(?:[a-z0-9_.-]+:)?href\s*=\s*["']?\s*(?:https?:)?\/\/|https?:\/\/www\.w3\.org\/1999\/xhtml|<!(?:entity|doctype)\b|<\?xml-stylesheet\b|encoding\s*=(?!\s*["']?utf-8(?=["'\s?>]|$))|\bon\w+\s*=|(?:javascript|vbscript)\s*:|data\s*:\s*(?:text\/html|image\/svg\+xml|application\/xhtml\+xml|text\/xml|application\/xml)|&#/i;

function isSafeStaticUpload(filePath, ext) {
  if (!UNSAFE_STATIC_UPLOAD_EXTS.has(ext)) return true;
  if (ext !== '.svg') return false;
  try {
    const buf = fs.readFileSync(filePath);
    if (
      buf.includes(0) ||
      (buf.length >= 2 &&
        ((buf[0] === 0xff && buf[1] === 0xfe) || (buf[0] === 0xfe && buf[1] === 0xff)))
    ) {
      return false;
    }
    const content = buf.toString('utf8');
    return !DANGEROUS_SVG_RE.test(content);
  } catch {
    return false;
  }
}

const FORBIDDEN_FM_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function parseFrontmatter(rawText) {
  const text = String(rawText || '').replace(/^\uFEFF/, '');
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { meta: Object.create(null), body: text };
  }
  const fmRaw = match[1];
  const body = match[2];
  const meta = Object.create(null);

  for (const line of fmRaw.split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z0-9_]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].trim();
    if (FORBIDDEN_FM_KEYS.has(key)) continue;
    const valRaw = m[2].trim();
    if (!valRaw) {
      meta[key] = '';
      continue;
    }
    if (valRaw === 'true' || valRaw === 'false') {
      meta[key] = valRaw === 'true';
    } else if (/^-?\d+$/.test(valRaw)) {
      const parsedNum = Number(valRaw);
      meta[key] = Number.isSafeInteger(parsedNum) ? parsedNum : valRaw;
    } else if (valRaw.startsWith('[') && valRaw.endsWith(']')) {
      try {
        meta[key] = JSON.parse(valRaw);
      } catch {
        meta[key] = valRaw
          .slice(1, -1)
          .split(',')
          .map((s) => s.trim().replace(/^["']|["']$/g, ''))
          .filter(Boolean);
      }
    } else if (
      (valRaw.startsWith('"') && valRaw.endsWith('"')) ||
      (valRaw.startsWith("'") && valRaw.endsWith("'"))
    ) {
      try {
        meta[key] = valRaw.startsWith('"') ? JSON.parse(valRaw) : valRaw.slice(1, -1);
      } catch {
        meta[key] = valRaw.slice(1, -1);
      }
    } else {
      meta[key] = valRaw;
    }
  }
  return { meta, body };
}

function extractAutoTitle(body, fallbackFile) {
  const m = body.match(/^\s*#\s+(.+)$/m);
  if (m) return m[1].trim();
  return path.basename(fallbackFile, path.extname(fallbackFile)).replace(/^\d+-/, '');
}

function extractAutoSummary(body) {
  const lines = body
    .replace(/```[\s\S]*?```/g, ' ')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && !l.startsWith('>') && !l.startsWith('|') && !l.startsWith('$$'));
  const first = (lines[0] || '').replace(/[*_`[\]()]/g, '').trim();
  return first.slice(0, 120);
}

async function exportFromSqlite() {
  if (!fs.existsSync(DB_PATH)) {
    console.warn(`[export-db] Local SQLite DB not found at ${DB_PATH}; skipping DB export.`);
    return;
  }
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(DB_PATH, { readOnly: true });
  db.exec('PRAGMA busy_timeout = 5000;');

  try {
    fs.mkdirSync(CONTENT_NOTES_DIR, { recursive: true });

    const settingsRows = db.prepare('SELECT key, value FROM settings').all();
    const settingsMap = Object.fromEntries(settingsRows.map((r) => [r.key, r.value]));
    const settings = {
      site_title: settingsMap.site_title || '东东的小屋',
      site_subtitle:
        settingsMap.site_subtitle ||
        '推开门进来坐坐——逛书架下资料、看学习笔记、点游戏机加好友，或者躺床休息一会儿',
      owner_name: settingsMap.owner_name || '东东',
      footer_text:
        settingsMap.footer_text ||
        '东东的小屋 · 记录笔记、分享资料与游戏日常，欢迎常来串门！',
    };

    const categories = db
      .prepare('SELECT id, name, description, sort_order, created_at FROM categories ORDER BY sort_order ASC, id ASC')
      .all();
    const catById = new Map(categories.map((c) => [c.id, c]));

    const notes = db
      .prepare(
        `SELECT id, title, summary, content, category_id, tags, is_published, is_pinned, views, downloads, created_at, updated_at
         FROM notes
         WHERE is_published = 1
         ORDER BY id ASC`
      )
      .all();

    let previousExportedNoteFiles = new Set();
    if (fs.existsSync(CONTENT_META_PATH)) {
      try {
        const prevMeta = JSON.parse(fs.readFileSync(CONTENT_META_PATH, 'utf8'));
        if (prevMeta && Array.isArray(prevMeta.exported_note_files)) {
          previousExportedNoteFiles = new Set(
            prevMeta.exported_note_files
              .filter((f) => typeof f === 'string' && /^\d+-.*\.md$/.test(path.basename(f)))
              .map((f) => path.basename(f))
          );
        }
      } catch {
        // Ignore malformed previous meta.json
      }
    }

    const allDbNoteIds = new Set(
      db.prepare('SELECT id FROM notes').all().map((row) => Number(row.id))
    );

    // Remove old DB-exported numbered files (published, unpublished, or deleted from DB)
    // while preserving user-created custom hand-authored .md files.
    const existingFiles = fs.existsSync(CONTENT_NOTES_DIR) ? fs.readdirSync(CONTENT_NOTES_DIR) : [];
    for (const f of existingFiles) {
      const idMatch = f.match(/^(\d+)-.*\.md$/);
      if (idMatch && (previousExportedNoteFiles.has(f) || allDbNoteIds.has(Number(idMatch[1])))) {
        fs.unlinkSync(path.join(CONTENT_NOTES_DIR, f));
      }
    }

    const exportedNoteFiles = [];
    for (const n of notes) {
      let tags = [];
      try {
        const parsed = JSON.parse(n.tags || '[]');
        if (Array.isArray(parsed)) {
          tags = parsed.filter((t) => typeof t === 'string' && t.trim()).map((t) => t.trim());
        }
      } catch {
        tags = [];
      }
      const cat = n.category_id ? catById.get(n.category_id) : null;
      const fm = serializeFrontmatter({
        id: n.id,
        title: n.title,
        summary: n.summary || '',
        category: cat ? cat.name : '',
        tags,
        is_pinned: Boolean(n.is_pinned),
        views: n.views || 0,
        downloads: n.downloads || 0,
        created_at: n.created_at || '',
        updated_at: n.updated_at || '',
      });
      const filename = `${String(n.id).padStart(3, '0')}-${safeSlug(n.title)}.md`;
      fs.writeFileSync(path.join(CONTENT_NOTES_DIR, filename), `${fm}\n\n${(n.content || '').trim()}\n`, 'utf8');
      exportedNoteFiles.push(filename);
    }

    const resources = db
      .prepare(
        `SELECT r.id, r.title, r.description, r.original_name, r.stored_name, r.mime_type, r.file_ext, r.file_size, r.file_type,
                r.note_id, n.title AS note_title, r.category_id, r.is_public, r.is_inline_asset, r.downloads, r.created_at
         FROM resources r
         LEFT JOIN notes n ON n.id = r.note_id
         WHERE r.is_public = 1
           AND (r.note_id IS NULL OR EXISTS (SELECT 1 FROM notes n2 WHERE n2.id = r.note_id AND n2.is_published = 1))
           AND (
             r.is_inline_asset = 0
             OR NOT EXISTS (SELECT 1 FROM games g1 WHERE g1.screenshot_resource_id = r.id)
             OR EXISTS (SELECT 1 FROM games g2 WHERE g2.screenshot_resource_id = r.id AND g2.is_public = 1)
           )
         ORDER BY r.created_at DESC, r.id DESC`
      )
      .all()
      .map((r) => ({
        ...r,
        file_type: normalizeFileType(r.file_type),
        note_title: r.note_title ?? null,
        is_public: Boolean(r.is_public),
        is_inline_asset: Boolean(r.is_inline_asset),
        category_name: r.category_id ? catById.get(r.category_id)?.name ?? null : null,
      }));

    const resById = new Map(resources.map((r) => [r.id, r]));
    const games = db
      .prepare(
        `SELECT id, name, platform, account_id, server_info, description, screenshot_resource_id, sort_order, is_public, created_at
         FROM games
         WHERE is_public = 1
         ORDER BY sort_order ASC, id DESC`
      )
      .all()
      .map((g) => {
        const shot = g.screenshot_resource_id ? resById.get(g.screenshot_resource_id) : null;
        return {
          ...g,
          is_public: Boolean(g.is_public),
          screenshot_resource_id: shot ? g.screenshot_resource_id : null,
          screenshot_name: shot ? shot.original_name : null,
          screenshot_stored_name: shot ? shot.stored_name : null,
        };
      });

    const guestbook = db
      .prepare(
        `SELECT id, nickname, species_emoji, title_badge, mood_sticker, card_color, message, likes, created_at
         FROM guestbook_entries
         ORDER BY id DESC
         LIMIT 100`
      )
      .all();

    const metaPayload = {
      exported_at: new Date().toISOString(),
      exported_note_files: exportedNoteFiles,
      settings,
      categories,
      resources,
      games,
      guestbook,
    };
    fs.writeFileSync(CONTENT_META_PATH, JSON.stringify(metaPayload, null, 2), 'utf8');

    console.log(
      `[export-db] Exported ${notes.length} notes -> content/notes/*.md, ${categories.length} categories, ${resources.length} resources, ${games.length} games -> content/meta.json`
    );
  } finally {
    db.close();
  }
}

function buildStaticDataFromContent() {
  if (!fs.existsSync(CONTENT_NOTES_DIR)) {
    throw new Error(`content/notes directory not found at ${CONTENT_NOTES_DIR}. Run with --export-db first.`);
  }

  const defaultMeta = {
    settings: {
      site_title: '东东的小屋',
      site_subtitle: '推开门进来坐坐——逛书架下资料、看学习笔记、点游戏机加好友，或者躺床休息一会儿',
      owner_name: '东东',
      footer_text: '东东的小屋 · 记录笔记、分享资料与游戏日常，欢迎常来串门！',
    },
    categories: [],
    resources: [],
    games: [],
    guestbook: [],
  };
  let meta = {
    ...defaultMeta,
    settings: { ...defaultMeta.settings },
  };

  if (fs.existsSync(CONTENT_META_PATH)) {
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(CONTENT_META_PATH, 'utf8'));
    } catch (err) {
      throw new Error(
        `[build-static] Failed to parse ${CONTENT_META_PATH}: ${err instanceof Error ? err.message : String(err)}`
      );
    }
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      meta = {
        ...defaultMeta,
        ...parsed,
        settings: {
          ...defaultMeta.settings,
          ...(parsed.settings && typeof parsed.settings === 'object' && !Array.isArray(parsed.settings)
            ? parsed.settings
            : {}),
        },
      };
    }
  }

  const categories = Array.isArray(meta.categories)
    ? meta.categories
        .filter((c) => c && typeof c === 'object' && !Array.isArray(c))
        .map((c) => ({ ...c }))
    : [];
  let maxCatId = categories.reduce((m, c) => Math.max(m, Number(c.id) || 0), 0);
  const ensureCategory = (catName) => {
    const trimmed = String(catName || '').trim();
    if (!trimmed) return null;
    const found = categories.find((c) => c.name === trimmed);
    if (found) return found;
    maxCatId += 1;
    const created = {
      id: maxCatId,
      name: trimmed,
      description: '',
      sort_order: categories.length + 1,
      created_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
    };
    categories.push(created);
    return created;
  };

  // Scan ALL .md files in content/notes/ (supports both exported notes and new user-dropped .md files!)
  const mdFiles = fs
    .readdirSync(CONTENT_NOTES_DIR)
    .filter((f) => f.toLowerCase().endsWith('.md'))
    .sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));

  const MAX_STATIC_NOTE_ID = 2147483647;
  const parsedEntries = [];
  for (const file of mdFiles) {
    const fullPath = path.join(CONTENT_NOTES_DIR, file);
    let stat;
    try {
      stat = fs.lstatSync(fullPath);
    } catch {
      continue;
    }
    if (stat.isSymbolicLink() || !stat.isFile()) continue;
    const raw = fs.readFileSync(fullPath, 'utf8');
    const { meta: fm, body } = parseFrontmatter(raw);
    if (
      fm.is_published === false ||
      fm.is_published === 0 ||
      fm.is_published === 'false' ||
      fm.is_published === '0'
    ) {
      continue;
    }
    const numPrefix = file.match(/^(\d+)-/);
    const fmId =
      typeof fm.id === 'number' &&
      Number.isSafeInteger(fm.id) &&
      fm.id > 0 &&
      fm.id <= MAX_STATIC_NOTE_ID
        ? fm.id
        : null;
    const prefixId = numPrefix ? Number(numPrefix[1]) : null;
    const explicitId =
      fmId !== null
        ? fmId
        : prefixId !== null &&
            Number.isSafeInteger(prefixId) &&
            prefixId > 0 &&
            prefixId <= MAX_STATIC_NOTE_ID
          ? prefixId
          : null;
    parsedEntries.push({ file, stat, fm, body: body.trim(), explicitId });
  }

  let nextNoteId =
    parsedEntries.reduce((m, e) => Math.max(m, e.explicitId ?? 0), 0) + 1;
  const usedIds = new Set();
  const noteTitleById = new Map();
  const resolvedEntries = parsedEntries.map((entry) => {
    let id = entry.explicitId;
    if (!Number.isSafeInteger(id) || id <= 0 || id > MAX_STATIC_NOTE_ID || usedIds.has(id)) {
      while (usedIds.has(nextNoteId)) nextNoteId += 1;
      id = nextNoteId++;
    }
    usedIds.add(id);
    const title = String(entry.fm.title || extractAutoTitle(entry.body, entry.file)).trim();
    noteTitleById.set(id, title);
    return { ...entry, id, title };
  });

  const isPublicEntry = (x) =>
    Boolean(
      x &&
        typeof x === 'object' &&
        !Array.isArray(x) &&
        x.is_public !== false &&
        x.is_public !== 0 &&
        x.is_public !== '0' &&
        x.is_public !== 'false'
    );

  // Build upload allowlist from public meta.resources and meta.games only
  const allowedUploadNames = new Set();
  for (const r of Array.isArray(meta.resources) ? meta.resources : []) {
    if (isPublicEntry(r) && typeof r.stored_name === 'string' && r.stored_name.trim()) {
      allowedUploadNames.add(path.basename(r.stored_name.trim()));
    }
  }
  for (const g of Array.isArray(meta.games) ? meta.games : []) {
    if (
      isPublicEntry(g) &&
      typeof g.screenshot_stored_name === 'string' &&
      g.screenshot_stored_name.trim()
    ) {
      allowedUploadNames.add(path.basename(g.screenshot_stored_name.trim()));
    }
  }

  // Always clear stale static uploads before copying allowlisted ones (or leaving clean when omitted)
  fs.rmSync(STATIC_UPLOADS_DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

  // Merge allowlisted uploads from content/uploads/ (higher priority) and data/uploads/ (fallback)
  const copiedUploads = new Set();
  if (doIncludeUploads) {
    if (allowedUploadNames.size > 0) {
      const uploadDirs = [CONTENT_UPLOADS_DIR, DATA_UPLOADS_DIR].filter((dir) =>
        fs.existsSync(dir)
      );
      if (uploadDirs.length > 0) {
        fs.mkdirSync(STATIC_UPLOADS_DIR, { recursive: true });
        let copied = 0;
        for (const sourceDir of uploadDirs) {
          for (const fname of fs.readdirSync(sourceDir)) {
            if (fname.startsWith('.')) continue;
            const safeBase = path.basename(fname);
            if (!allowedUploadNames.has(safeBase) || copiedUploads.has(safeBase)) continue;
            const src = path.join(sourceDir, safeBase);
            let srcStat;
            try {
              srcStat = fs.lstatSync(src);
            } catch {
              continue;
            }
            if (srcStat.isSymbolicLink() || !srcStat.isFile()) continue;
            const ext = path.extname(safeBase).toLowerCase();
            if (!isSafeStaticUpload(src, ext)) {
              console.warn(`[build-static] Skipped unsafe static upload: ${safeBase}`);
              continue;
            }
            const dst = path.join(STATIC_UPLOADS_DIR, safeBase);
            const needsCopy =
              !fs.existsSync(dst) ||
              (() => {
                const dstStat = fs.statSync(dst);
                return dstStat.size !== srcStat.size || dstStat.mtimeMs !== srcStat.mtimeMs;
              })();
            if (needsCopy) {
              fs.copyFileSync(src, dst);
              copied += 1;
            }
            copiedUploads.add(safeBase);
          }
        }
        if (copiedUploads.size === 0) {
          fs.rmSync(STATIC_UPLOADS_DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
        } else {
          console.log(
            `[build-static] Synced allowlisted uploads into client/public/uploads (${copied} new/updated files).`
          );
        }
      }
    }
  }

  const rawResources = Array.isArray(meta.resources)
    ? meta.resources.filter(isPublicEntry)
    : [];
  const resources = rawResources
    .map((r) => {
      const cat = r.category_id ? categories.find((c) => c.id === r.category_id) : null;
      const storedName =
        typeof r.stored_name === 'string' && r.stored_name.trim() ? r.stored_name.trim() : null;
      const safeStoredName = storedName ? path.basename(storedName) : null;
      const assetUrl =
        doIncludeUploads && safeStoredName && copiedUploads.has(safeStoredName)
          ? `uploads/${encodeURIComponent(safeStoredName)}`
          : null;
      const hasValidNote = r.note_id != null && noteTitleById.has(r.note_id);
      return {
        ...r,
        file_type: normalizeFileType(r.file_type),
        note_id: hasValidNote ? r.note_id : null,
        note_title: hasValidNote ? noteTitleById.get(r.note_id) : null,
        category_name: r.category_name ?? (cat ? cat.name : null),
        // Relative path resolved with import.meta.env.BASE_URL on the client!
        view_url: assetUrl,
        download_url: assetUrl,
      };
    })
    .sort((a, b) => {
      const ca = String(a.created_at || '');
      const cb = String(b.created_at || '');
      if (ca !== cb) return cb.localeCompare(ca);
      return (Number(b.id) || 0) - (Number(a.id) || 0);
    });

  const inlineUrlById = new Map();
  for (const r of resources) {
    if (typeof r.view_url === 'string' && r.view_url) {
      inlineUrlById.set(String(r.id), r.view_url);
    }
  }

  const attachmentsByNoteId = new Map();
  for (const r of resources) {
    if (r.note_id && !r.is_inline_asset) {
      const list = attachmentsByNoteId.get(r.note_id) || [];
      list.push(r);
      attachmentsByNoteId.set(r.note_id, list);
    }
  }

  fs.rmSync(STATIC_OUT_DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  fs.mkdirSync(STATIC_NOTES_DIR, { recursive: true });

  const noteSummaries = [];
  const tagCounts = new Map();
  const noteCountByCat = new Map();

  for (const entry of resolvedEntries) {
    const { id, title } = entry;
    const summary = String(entry.fm.summary || extractAutoSummary(entry.body)).trim();
    const catObj = ensureCategory(entry.fm.category);
    const tags = Array.isArray(entry.fm.tags) ? entry.fm.tags.map(String).filter(Boolean) : [];
    const fallbackDate = entry.stat.mtime.toISOString().slice(0, 19).replace('T', ' ');
    const created_at = String(entry.fm.created_at || fallbackDate);
    const updated_at = String(entry.fm.updated_at || fallbackDate);
    const attachments = attachmentsByNoteId.get(id) || [];

    for (const t of tags) {
      tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
    }
    if (catObj) {
      noteCountByCat.set(catObj.id, (noteCountByCat.get(catObj.id) || 0) + 1);
    }

    const summaryObj = {
      id,
      title,
      summary,
      category_id: catObj ? catObj.id : null,
      category_name: catObj ? catObj.name : null,
      tags,
      is_published: true,
      is_pinned: Boolean(entry.fm.is_pinned),
      views: Number(entry.fm.views) || 0,
      downloads: Number(entry.fm.downloads) || 0,
      attachment_count: attachments.length,
      created_at,
      updated_at,
    };
    noteSummaries.push(summaryObj);

    const resolvedBody = entry.body.replace(
      /\/api\/resources\/(\d+)\/(?:view|download)\b/g,
      (match, resId) => inlineUrlById.get(resId) ?? match
    );

    const detailObj = {
      ...summaryObj,
      content: resolvedBody,
      attachments,
    };
    fs.writeFileSync(path.join(STATIC_NOTES_DIR, `${id}.json`), JSON.stringify(detailObj), 'utf8');
    fs.writeFileSync(path.join(STATIC_NOTES_DIR, `${id}.md`), `${resolvedBody}\n`, 'utf8');
  }

  // Sort notes: pinned first, then newest updated_at / highest id
  noteSummaries.sort((a, b) => {
    if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
    if (a.updated_at !== b.updated_at) return b.updated_at.localeCompare(a.updated_at);
    return b.id - a.id;
  });

  const resourceCountByCat = new Map();
  let totalStorageBytes = 0;
  let totalResourceDownloads = 0;
  for (const r of resources) {
    if (!r.is_inline_asset) {
      totalStorageBytes += Number(r.file_size) || 0;
      totalResourceDownloads += Number(r.downloads) || 0;
      if (r.category_id) {
        resourceCountByCat.set(r.category_id, (resourceCountByCat.get(r.category_id) || 0) + 1);
      }
    }
  }

  const enrichedCategories = categories
    .map((c) => ({
      ...c,
      note_count: noteCountByCat.get(c.id) || 0,
      resource_count: resourceCountByCat.get(c.id) || 0,
    }))
    .sort(
      (a, b) =>
        (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0) ||
        (Number(a.id) || 0) - (Number(b.id) || 0)
    );

  const tags = [...tagCounts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-Hans-CN'));

  const games = (Array.isArray(meta.games) ? meta.games : [])
    .filter(isPublicEntry)
    .map((g) => {
      const shotName =
        typeof g.screenshot_stored_name === 'string' && g.screenshot_stored_name.trim()
          ? path.basename(g.screenshot_stored_name.trim())
          : null;
      const shotUrl =
        doIncludeUploads && shotName && copiedUploads.has(shotName)
          ? `uploads/${encodeURIComponent(shotName)}`
          : null;
      const { screenshot_stored_name: _ignoredScreenshotStoredName, ...publicGame } = g;
      return {
        ...publicGame,
        screenshot_url: shotUrl,
        screenshot_download_url: shotUrl,
      };
    })
    .sort(
      (a, b) =>
        (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0) ||
        (Number(b.id) || 0) - (Number(a.id) || 0)
    );

  const totalNoteViews = noteSummaries.reduce((s, n) => s + n.views, 0);
  const totalNoteDownloads = noteSummaries.reduce((s, n) => s + n.downloads, 0);
  const publicResources = resources.filter((r) => !r.is_inline_asset);

  const indexPayload = {
    generated_at: new Date().toISOString(),
    settings: {
      ...meta.settings,
      stats: {
        noteCount: noteSummaries.length,
        resourceCount: publicResources.length,
        categoryCount: enrichedCategories.length,
        gameCount: games.length,
        totalViews: totalNoteViews,
        totalDownloads: totalNoteDownloads + totalResourceDownloads,
        totalStorageBytes,
      },
    },
    categories: enrichedCategories,
    tags,
    notes: noteSummaries,
    resources: publicResources,
    games,
    guestbook: Array.isArray(meta.guestbook) ? meta.guestbook : [],
  };

  fs.writeFileSync(path.join(STATIC_OUT_DIR, 'index.json'), JSON.stringify(indexPayload), 'utf8');
  console.log(
    `[build-static] Built static-data -> ${noteSummaries.length} notes, ${enrichedCategories.length} categories, ${publicResources.length} resources, ${games.length} games.`
  );
}

if (doCleanGenerated) {
  fs.rmSync(STATIC_OUT_DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  fs.rmSync(STATIC_UPLOADS_DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  console.log('[build-static] Cleaned generated client/public/static-data and client/public/uploads.');
  process.exit(0);
}

if (doExportDb) {
  await exportFromSqlite();
}
if (doBuild) {
  buildStaticDataFromContent();
}
