import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { db, UPLOADS_DIR } from '../db.js';
import { isAdminRequest, requireAdmin } from '../auth.js';
import {
  fixUploadedFilename,
  getSafeExtension,
  classifyFile,
  buildContentDisposition,
  parsePositiveInt,
  parseBooleanFlag,
  escapeLikePattern,
} from '../utils.js';

const router = Router();

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const fixed = fixUploadedFilename(file.originalname);
    const ext = getSafeExtension(fixed);
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 100 * 1024 * 1024, // 100 MB per file
    files: 20,
    fields: 50,
    parts: 70,
    fieldSize: 64 * 1024,
  },
});

const SAFE_MIME_RE = /^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/i;
const MAX_QUERY_LEN = 200;
const MAX_LIST_LIMIT = 500;
const MAX_RESOURCE_TITLE_LEN = 200;
const MAX_RESOURCE_DESC_LEN = 2000;
const MAX_ORIGINAL_NAME_LEN = 255;
const UPLOAD_TEXT_FIELDS = [
  'title',
  'description',
  'category_id',
  'note_id',
  'is_public',
  'is_inline_asset',
];

function normalizeQueryParam(raw, fallback = '') {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return fallback;
}

function isExplicitBooleanInput(raw) {
  if (typeof raw === 'boolean') return true;
  if (typeof raw === 'number') return raw === 0 || raw === 1;
  if (typeof raw === 'string') {
    const normalized = raw.trim().toLowerCase();
    return (
      normalized === 'true' ||
      normalized === 'false' ||
      normalized === '1' ||
      normalized === '0'
    );
  }
  return false;
}

function sanitizeOriginalFilename(rawName) {
  const fixed = fixUploadedFilename(rawName);
  const baseName = path.basename(String(fixed || '').replace(/\\/g, '/')).trim();
  if (!baseName || baseName === '.' || baseName === '..') {
    return '未命名文件';
  }
  const chars = Array.from(baseName);
  if (chars.length <= MAX_ORIGINAL_NAME_LEN) {
    return baseName;
  }
  const ext = getSafeExtension(baseName);
  if (ext) {
    const extChars = Array.from(ext);
    const stem = baseName.slice(0, -ext.length);
    const stemMax = Math.max(1, MAX_ORIGINAL_NAME_LEN - extChars.length);
    const trimmed = `${Array.from(stem).slice(0, stemMax).join('').trim()}${ext}`.trim();
    if (trimmed && trimmed !== '.' && trimmed !== '..') {
      return trimmed;
    }
  }
  const truncated = chars.slice(0, MAX_ORIGINAL_NAME_LEN).join('').trim();
  return truncated && truncated !== '.' && truncated !== '..' ? truncated : '未命名文件';
}

function sanitizeMimeType(raw) {
  if (typeof raw !== 'string') return 'application/octet-stream';
  const base = raw.split(';')[0].trim().toLowerCase();
  if (!SAFE_MIME_RE.test(base)) {
    return 'application/octet-stream';
  }
  return base;
}

const EXT_TO_ALLOWED_MIMES = {
  '.pdf': ['application/pdf'],
  '.png': ['image/png'],
  '.jpg': ['image/jpeg'],
  '.jpeg': ['image/jpeg'],
  '.webp': ['image/webp'],
  '.gif': ['image/gif'],
  '.avif': ['image/avif'],
  '.bmp': ['image/bmp', 'image/x-ms-bmp'],
  '.ico': ['image/x-icon', 'image/vnd.microsoft.icon'],
  '.svg': ['image/svg+xml'],
  '.txt': ['text/plain'],
  '.log': ['text/plain'],
  '.ini': ['text/plain'],
  '.conf': ['text/plain'],
  '.md': ['text/markdown', 'text/plain'],
  '.markdown': ['text/markdown', 'text/plain'],
  '.json': ['application/json', 'text/json', 'text/plain'],
  '.csv': ['text/csv', 'application/csv', 'application/vnd.ms-excel', 'text/plain'],
  '.yaml': ['application/yaml', 'text/yaml', 'text/x-yaml', 'application/x-yaml', 'text/plain'],
  '.yml': ['application/yaml', 'text/yaml', 'text/x-yaml', 'application/x-yaml', 'text/plain'],
  '.xml': ['application/xml', 'text/xml', 'text/plain'],
  '.doc': ['application/msword'],
  '.docx': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  '.rtf': ['application/rtf', 'text/rtf'],
  '.odt': ['application/vnd.oasis.opendocument.text'],
  '.ppt': ['application/vnd.ms-powerpoint'],
  '.pptx': ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  '.odp': ['application/vnd.oasis.opendocument.presentation'],
  '.xls': ['application/vnd.ms-excel'],
  '.xlsx': ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  '.ods': ['application/vnd.oasis.opendocument.spreadsheet'],
  '.zip': ['application/zip', 'application/x-zip-compressed', 'multipart/x-zip'],
  '.rar': ['application/vnd.rar', 'application/x-rar-compressed'],
  '.7z': ['application/x-7z-compressed'],
  '.tar': ['application/x-tar'],
  '.gz': ['application/gzip', 'application/x-gzip'],
  '.bz2': ['application/x-bzip2'],
  '.mp3': ['audio/mpeg'],
  '.ogg': ['audio/ogg', 'video/ogg'],
  '.wav': ['audio/wav', 'audio/x-wav', 'audio/wave'],
  '.m4a': ['audio/mp4', 'audio/x-m4a'],
  '.weba': ['audio/webm'],
  '.flac': ['audio/flac', 'audio/x-flac'],
  '.mp4': ['video/mp4', 'audio/mp4'],
  '.webm': ['video/webm', 'audio/webm'],
  '.ogv': ['video/ogg'],
  '.mov': ['video/quicktime'],
  '.mkv': ['video/x-matroska'],
  '.avi': ['video/x-msvideo'],
};

function reconcileUploadedMime(ext, rawMime) {
  const claimed = sanitizeMimeType(rawMime);
  const normalizedExt = String(ext || '').toLowerCase();
  const allowed = EXT_TO_ALLOWED_MIMES[normalizedExt];
  if (!allowed || !allowed.includes(claimed)) {
    return 'application/octet-stream';
  }
  if (claimed === 'audio/x-wav' || claimed === 'audio/wave') {
    return 'audio/wav';
  }
  if (claimed === 'audio/x-m4a') {
    return 'audio/mp4';
  }
  return claimed;
}

const SAFE_INLINE_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/bmp',
  'image/x-icon',
  'image/svg+xml',
  'text/plain',
  'audio/mpeg',
  'audio/ogg',
  'audio/wav',
  'audio/mp4',
  'audio/webm',
  'video/mp4',
  'video/webm',
  'video/ogg',
]);

const FORCE_ATTACHMENT_EXTS = new Set([
  '.html',
  '.htm',
  '.xhtml',
  '.xht',
  '.shtml',
  '.mhtml',
  '.mht',
]);

function isSafeInlineMime(mime) {
  return SAFE_INLINE_MIMES.has(mime);
}

function isForeignKeyError(err) {
  return Boolean(
    err &&
      (err.errcode === 787 ||
        err.code === 'SQLITE_CONSTRAINT_FOREIGNKEY' ||
        (typeof err.message === 'string' && err.message.includes('FOREIGN KEY constraint failed')))
  );
}

function parseOptionalPositiveId(raw) {
  if (raw === null || raw === undefined || raw === '' || raw === 0 || raw === '0') {
    return { valid: true, value: null };
  }
  const num = parsePositiveInt(raw);
  if (num === null) {
    return { valid: false, value: null };
  }
  return { valid: true, value: num };
}

function resolveSafeUploadPath(storedName) {
  if (
    typeof storedName !== 'string' ||
    !storedName ||
    storedName === '.' ||
    storedName === '..' ||
    path.basename(storedName) !== storedName
  ) {
    return null;
  }
  try {
    const realUploadsDir = fs.realpathSync(UPLOADS_DIR);
    const candidate = path.join(realUploadsDir, storedName);
    const lst = fs.lstatSync(candidate);
    if (!lst.isFile()) {
      return null;
    }
    const realPath = fs.realpathSync(candidate);
    const rel = path.relative(realUploadsDir, realPath);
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

function safeUnlinkStoredUpload(storedName) {
  if (
    typeof storedName !== 'string' ||
    !storedName ||
    storedName === '.' ||
    storedName === '..' ||
    path.basename(storedName) !== storedName
  ) {
    return;
  }
  const resolvedUploadsDir = path.resolve(UPLOADS_DIR);
  const filePath = path.resolve(resolvedUploadsDir, storedName);
  const rel = path.relative(resolvedUploadsDir, filePath);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    return;
  }
  try {
    const st = fs.lstatSync(filePath);
    if (st.isFile() || st.isSymbolicLink()) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore missing file or unlink race
  }
}

function cleanupUploadedFiles(files) {
  for (const file of files || []) {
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
}

const uploadFiles = upload.array('files', 20);

const BUSBOY_CLIENT_ERROR_RE =
  /^(?:Malformed part header|Unexpected end of form|Unexpected end of multipart data|Multipart: Boundary not found|Missing Content-Type|Unsupported content type)/i;

function handleResourceUpload(req, res, next) {
  uploadFiles(req, res, (err) => {
    if (err) {
      cleanupUploadedFiles(req.files);
      if (req.file) {
        cleanupUploadedFiles([req.file]);
      }
      if (req.aborted || err?.message === 'Request aborted') {
        if (!res.headersSent && !res.writableEnded && !res.destroyed) {
          res.status(400).end();
        }
        return;
      }
      if (
        err.name !== 'MulterError' &&
        !err.code &&
        BUSBOY_CLIENT_ERROR_RE.test(String(err.message || ''))
      ) {
        return res.status(400).json({ error: '文件上传请求格式无效' });
      }
      return next(err);
    }
    return next();
  });
}

function normalizeFileType(fileType) {
  if (fileType === 'document') return 'word';
  if (fileType === 'presentation') return 'ppt';
  return fileType || 'other';
}

function formatResource(row, { includeStoredName = false } = {}) {
  if (!row) return null;
  const { stored_name, ...publicFields } = row;
  return {
    ...publicFields,
    ...(includeStoredName ? { stored_name } : {}),
    file_type: normalizeFileType(row.file_type),
    is_public: Boolean(row.is_public),
    is_inline_asset: Boolean(row.is_inline_asset),
    view_url: `/api/resources/${row.id}/view`,
    download_url: `/api/resources/${row.id}/download`,
  };
}

function canAccessResource(resource, isAdmin) {
  if (!resource) return false;
  if (isAdmin) return true;
  if (!resource.is_public) return false;
  if (resource.note_id) {
    const note = db.prepare('SELECT is_published FROM notes WHERE id = ?').get(resource.note_id);
    if (note && !note.is_published) return false;
  }
  if (resource.is_inline_asset) {
    const gameRef = db
      .prepare(
        'SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN is_public = 1 THEN 1 ELSE 0 END), 0) AS public_count FROM games WHERE screenshot_resource_id = ?'
      )
      .get(resource.id);
    if (gameRef && gameRef.total > 0 && gameRef.public_count === 0) {
      return false;
    }
  }
  return true;
}

router.get('/', (req, res) => {
  const isAdmin = isAdminRequest(req);
  const qRaw = normalizeQueryParam(req.query.q, '');
  const category = normalizeQueryParam(req.query.category, '');
  const type = normalizeQueryParam(req.query.type, '');
  const noteId = normalizeQueryParam(req.query.noteId, '');
  const limitRaw = normalizeQueryParam(req.query.limit, '');
  const offsetRaw = normalizeQueryParam(req.query.offset, '');

  const trimmedQ = qRaw.trim();
  if (trimmedQ.length > MAX_QUERY_LEN) {
    return res.status(400).json({ error: `搜索关键词不能超过 ${MAX_QUERY_LEN} 个字符` });
  }

  let limit = MAX_LIST_LIMIT;
  if (limitRaw.trim() !== '') {
    const parsedLimit = parsePositiveInt(limitRaw);
    if (!parsedLimit) {
      return res.status(400).json({ error: '无效的 limit 参数' });
    }
    limit = Math.min(parsedLimit, MAX_LIST_LIMIT);
  }

  let offset = 0;
  if (offsetRaw.trim() !== '') {
    const trimmedOffset = offsetRaw.trim();
    if (!/^\d+$/.test(trimmedOffset)) {
      return res.status(400).json({ error: '无效的 offset 参数' });
    }
    const parsedOffset = Number(trimmedOffset);
    if (!Number.isSafeInteger(parsedOffset) || parsedOffset < 0) {
      return res.status(400).json({ error: '无效的 offset 参数' });
    }
    offset = parsedOffset;
  }

  const where = ['r.is_inline_asset = 0'];
  const params = [];

  if (!isAdmin) {
    where.push('r.is_public = 1');
    where.push('(r.note_id IS NULL OR EXISTS (SELECT 1 FROM notes n2 WHERE n2.id = r.note_id AND n2.is_published = 1))');
  }

  if (category && category !== 'all') {
    const categoryId = parsePositiveInt(category);
    if (!categoryId) {
      return res.status(400).json({ error: '无效的分类编号' });
    }
    where.push('r.category_id = ?');
    params.push(categoryId);
  }

  if (type && type !== 'all') {
    const normalizedType = normalizeFileType(String(type));
    if (normalizedType === 'word') {
      where.push("r.file_type IN ('word', 'document')");
    } else if (normalizedType === 'ppt') {
      where.push("r.file_type IN ('ppt', 'presentation')");
    } else if (normalizedType === 'other') {
      where.push(
        "r.file_type NOT IN ('pdf', 'word', 'document', 'ppt', 'presentation', 'image', 'excel', 'archive')"
      );
    } else {
      where.push('r.file_type = ?');
      params.push(normalizedType);
    }
  }

  if (noteId !== undefined && noteId !== '') {
    const parsedNoteId = parsePositiveInt(noteId);
    if (!parsedNoteId) {
      return res.status(400).json({ error: '无效的笔记编号' });
    }
    where.push('r.note_id = ?');
    params.push(parsedNoteId);
  }

  const escapedQ = escapeLikePattern(trimmedQ);
  if (escapedQ) {
    const kw = `%${escapedQ}%`;
    where.push(
      "(r.title LIKE ? ESCAPE '\\' OR r.description LIKE ? ESCAPE '\\' OR r.original_name LIKE ? ESCAPE '\\')"
    );
    params.push(kw, kw, kw);
  }

  const rows = db
    .prepare(`
      SELECT
        r.*,
        c.name AS category_name,
        n.title AS note_title
      FROM resources r
      LEFT JOIN categories c ON c.id = r.category_id
      LEFT JOIN notes n ON n.id = r.note_id
      WHERE ${where.join(' AND ')}
      ORDER BY r.created_at DESC, r.id DESC
      LIMIT ? OFFSET ?
    `)
    .all(...params, limit, offset);

  res.json(rows.map((row) => formatResource(row)));
});

router.post('/upload', requireAdmin, handleResourceUpload, (req, res) => {
  const files = req.files || [];
  if (!files.length) {
    return res.status(400).json({ error: '请选择要上传的文件' });
  }

  const body = req.body || {};
  for (const field of UPLOAD_TEXT_FIELDS) {
    const val = body[field];
    if (
      val !== undefined &&
      typeof val !== 'string' &&
      typeof val !== 'number' &&
      typeof val !== 'boolean'
    ) {
      cleanupUploadedFiles(files);
      return res.status(400).json({ error: `无效的上传参数：${field}` });
    }
  }

  const title = normalizeQueryParam(body.title, '');
  const description = normalizeQueryParam(body.description, '');
  const category_id = normalizeQueryParam(body.category_id, '');
  const note_id = normalizeQueryParam(body.note_id, '');
  const is_public = normalizeQueryParam(body.is_public, '');
  const is_inline_asset = normalizeQueryParam(body.is_inline_asset, 'false');

  if (title.trim().length > MAX_RESOURCE_TITLE_LEN) {
    cleanupUploadedFiles(files);
    return res.status(400).json({ error: `资源标题不能超过 ${MAX_RESOURCE_TITLE_LEN} 个字符` });
  }
  if (description.trim().length > MAX_RESOURCE_DESC_LEN) {
    cleanupUploadedFiles(files);
    return res.status(400).json({ error: `资源描述不能超过 ${MAX_RESOURCE_DESC_LEN} 个字符` });
  }

  const categoryParsed = parseOptionalPositiveId(category_id);
  const noteParsed = parseOptionalPositiveId(note_id);
  if (!categoryParsed.valid || !noteParsed.valid) {
    cleanupUploadedFiles(files);
    return res.status(400).json({ error: '关联的分类或笔记不存在' });
  }

  const parsedCategoryId = categoryParsed.value;
  const parsedNoteId = noteParsed.value;
  const parsedInline = parseBooleanFlag(is_inline_asset, false) ? 1 : 0;
  const parsedPublic = parseBooleanFlag(is_public, !parsedInline) ? 1 : 0;

  const insertStmt = db.prepare(`
    INSERT INTO resources (
      title, description, original_name, stored_name, mime_type,
      file_ext, file_size, file_type, note_id, category_id, is_public, is_inline_asset
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const created = [];
  db.exec('BEGIN IMMEDIATE');
  try {
    let effectivePublic = parsedPublic;
    if (parsedNoteId !== null) {
      const noteRow = db.prepare('SELECT is_published FROM notes WHERE id = ?').get(parsedNoteId);
      if (noteRow && !noteRow.is_published) {
        effectivePublic = 0;
      }
    }

    const selectStmt = db.prepare(`
      SELECT r.*, c.name AS category_name, n.title AS note_title
      FROM resources r
      LEFT JOIN categories c ON c.id = r.category_id
      LEFT JOIN notes n ON n.id = r.note_id
      WHERE r.id = ?
    `);
    for (const file of files) {
      const originalName = sanitizeOriginalFilename(file.originalname);
      const ext = getSafeExtension(originalName);
      const safeMime = reconcileUploadedMime(ext, file.mimetype);
      const fileType = classifyFile(ext, safeMime);
      const rawTitle =
        files.length === 1 && title.trim()
          ? title.trim()
          : originalName.replace(/\.[^/.]+$/, '').trim() || originalName;
      const displayTitle =
        Array.from(rawTitle).slice(0, MAX_RESOURCE_TITLE_LEN).join('').trim() || '未命名文件';

      const result = insertStmt.run(
        displayTitle,
        description.trim(),
        originalName,
        file.filename,
        safeMime,
        ext,
        file.size,
        fileType,
        parsedNoteId,
        parsedCategoryId,
        effectivePublic,
        parsedInline
      );

      const row = selectStmt.get(result.lastInsertRowid);
      created.push(formatResource(row, { includeStoredName: true }));
    }
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback failure if transaction is already closed
    }
    cleanupUploadedFiles(files);
    if (isForeignKeyError(err)) {
      return res.status(400).json({ error: '关联的分类或笔记不存在' });
    }
    throw err;
  }

  res.status(201).json(created);
});

router.put('/:id', requireAdmin, (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return res.status(400).json({ error: '无效的资源编号' });
  }

  const body = req.body || {};
  let updated;
  db.exec('BEGIN IMMEDIATE');
  try {
    const existing = db.prepare('SELECT * FROM resources WHERE id = ?').get(id);
    if (!existing) {
      db.exec('ROLLBACK');
      return res.status(404).json({ error: '资源不存在' });
    }

    const title = body.title ?? existing.title;
    const description = body.description ?? existing.description ?? '';
    const category_id = body.category_id !== undefined ? body.category_id : existing.category_id;
    const note_id = body.note_id !== undefined ? body.note_id : existing.note_id;
    const hasExplicitIsPublic = isExplicitBooleanInput(body.is_public);
    const is_public = hasExplicitIsPublic
      ? parseBooleanFlag(body.is_public, Boolean(existing.is_public))
      : Boolean(existing.is_public);

    if (typeof title !== 'string' || !title.trim()) {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: '资源标题不能为空' });
    }
    if (title.trim().length > MAX_RESOURCE_TITLE_LEN) {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: `资源标题不能超过 ${MAX_RESOURCE_TITLE_LEN} 个字符` });
    }
    if (typeof description !== 'string') {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: '资源描述格式无效' });
    }
    if (description.trim().length > MAX_RESOURCE_DESC_LEN) {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: `资源描述不能超过 ${MAX_RESOURCE_DESC_LEN} 个字符` });
    }

    const categoryParsed = parseOptionalPositiveId(category_id);
    const noteParsed = parseOptionalPositiveId(note_id);
    if (!categoryParsed.valid || !noteParsed.valid) {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: '关联的分类或笔记不存在' });
    }

    let nextPublic = is_public ? 1 : 0;
    if (
      !hasExplicitIsPublic &&
      existing.note_id !== null &&
      noteParsed.value !== existing.note_id
    ) {
      const prevNote = db
        .prepare('SELECT is_published FROM notes WHERE id = ?')
        .get(existing.note_id);
      if (prevNote && !prevNote.is_published) {
        nextPublic = 0;
      }
    }
    if (noteParsed.value !== null) {
      const targetNote = db
        .prepare('SELECT is_published FROM notes WHERE id = ?')
        .get(noteParsed.value);
      if (targetNote && !targetNote.is_published) {
        nextPublic = 0;
      }
    }

    const result = db
      .prepare(`
        UPDATE resources
        SET title = ?, description = ?, category_id = ?, note_id = ?, is_public = ?
        WHERE id = ?
      `)
      .run(
        title.trim(),
        description.trim(),
        categoryParsed.value,
        noteParsed.value,
        nextPublic,
        id
      );

    if (result.changes === 0) {
      db.exec('ROLLBACK');
      return res.status(404).json({ error: '资源不存在' });
    }

    updated = db
      .prepare(`
        SELECT r.*, c.name AS category_name, n.title AS note_title
        FROM resources r
        LEFT JOIN categories c ON c.id = r.category_id
        LEFT JOIN notes n ON n.id = r.note_id
        WHERE r.id = ?
      `)
      .get(id);

    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback failure if transaction is already closed
    }
    if (isForeignKeyError(err)) {
      return res.status(400).json({ error: '关联的分类或笔记不存在' });
    }
    throw err;
  }

  res.json(formatResource(updated));
});

router.delete('/:id', requireAdmin, (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return res.status(400).json({ error: '无效的资源编号' });
  }

  let storedNameToUnlink = null;
  db.exec('BEGIN IMMEDIATE');
  try {
    const existing = db.prepare('SELECT * FROM resources WHERE id = ?').get(id);
    if (!existing) {
      db.exec('ROLLBACK');
      return res.status(404).json({ error: '资源不存在' });
    }

    db.prepare('DELETE FROM resources WHERE id = ?').run(id);

    if (existing.stored_name) {
      const sharedFileRef = db
        .prepare('SELECT 1 FROM resources WHERE stored_name = ? LIMIT 1')
        .get(existing.stored_name);
      if (!sharedFileRef) {
        storedNameToUnlink = existing.stored_name;
      }
    }

    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback failure if transaction is already closed
    }
    throw err;
  }

  if (storedNameToUnlink) {
    safeUnlinkStoredUpload(storedNameToUnlink);
  }

  res.json({ ok: true });
});

const BENIGN_SENDFILE_ABORT_CODES = new Set(['ECONNABORTED', 'EPIPE', 'ECANCELED']);

function createSendFileCallback(res, next) {
  return (err) => {
    if (!err) return;
    if (BENIGN_SENDFILE_ABORT_CODES.has(err.code)) return;
    if (!res.headersSent) {
      const hadNoStore = String(res.getHeader('Cache-Control') || '')
        .toLowerCase()
        .includes('no-store');
      res.removeHeader('Content-Disposition');
      res.removeHeader('Content-Type');
      res.removeHeader('Cache-Control');
      res.removeHeader('Content-Security-Policy');
      if (hadNoStore) {
        res.setHeader('Cache-Control', 'private, no-store');
      }
      if (err.code === 'ENOENT' || err.status === 404 || err.statusCode === 404) {
        res.status(404).json({ error: '磁盘上未找到该文件' });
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
  };
}

router.get('/:id/view', (req, res, next) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return res.status(400).json({ error: '无效的资源编号' });
  }
  const resource = db.prepare('SELECT * FROM resources WHERE id = ?').get(id);
  if (!canAccessResource(resource, isAdminRequest(req))) {
    return res.status(404).json({ error: '文件不存在或无权访问' });
  }

  const filePath = resolveSafeUploadPath(resource.stored_name);
  if (!filePath) {
    return res.status(404).json({ error: '磁盘上未找到该文件' });
  }

  const safeMime = sanitizeMimeType(resource.mime_type);
  const ext = String(resource.file_ext || path.extname(resource.original_name || '')).toLowerCase();
  const isSafeInline = isSafeInlineMime(safeMime) && !FORCE_ATTACHMENT_EXTS.has(ext);
  const needsSandboxCsp =
    !isSafeInline || safeMime === 'image/svg+xml' || ext === '.svg' || ext === '.svgz';

  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (needsSandboxCsp) {
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  }
  res.setHeader('Content-Type', safeMime === 'text/plain' ? 'text/plain; charset=utf-8' : safeMime);
  res.setHeader(
    'Content-Disposition',
    buildContentDisposition(isSafeInline ? 'inline' : 'attachment', resource.original_name)
  );
  const isPublicViewable = canAccessResource(resource, false);
  res.setHeader(
    'Cache-Control',
    isPublicViewable ? 'private, max-age=60, must-revalidate' : 'private, no-store'
  );
  res.sendFile(path.basename(filePath), { root: path.dirname(filePath) }, createSendFileCallback(res, next));
});

router.get('/:id/download', (req, res, next) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return res.status(400).json({ error: '无效的资源编号' });
  }
  const resource = db.prepare('SELECT * FROM resources WHERE id = ?').get(id);
  if (!canAccessResource(resource, isAdminRequest(req))) {
    return res.status(404).json({ error: '文件不存在或无权访问' });
  }

  const filePath = resolveSafeUploadPath(resource.stored_name);
  if (!filePath) {
    return res.status(404).json({ error: '磁盘上未找到该文件' });
  }

  const shouldCountDownload =
    req.method !== 'HEAD' &&
    (!req.headers.range || /^bytes=0-/i.test(String(req.headers.range).trim()));
  if (shouldCountDownload) {
    res.once('finish', () => {
      if (res.statusCode === 200 || res.statusCode === 206) {
        try {
          db.prepare('UPDATE resources SET downloads = downloads + 1 WHERE id = ?').run(id);
        } catch {
          // Ignore download counter update errors
        }
      }
    });
  }

  const safeMime = sanitizeMimeType(resource.mime_type);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.setHeader('Content-Type', safeMime);
  res.setHeader('Content-Disposition', buildContentDisposition('attachment', resource.original_name));
  const isPublicDownloadable = canAccessResource(resource, false);
  if (!isPublicDownloadable) {
    res.setHeader('Cache-Control', 'private, no-store');
  }
  res.sendFile(path.basename(filePath), { root: path.dirname(filePath) }, createSendFileCallback(res, next));
});

export default router;
