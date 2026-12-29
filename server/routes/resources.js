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
  },
});

const SAFE_MIME_RE = /^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/i;

function sanitizeMimeType(raw) {
  if (typeof raw !== 'string') return 'application/octet-stream';
  const base = raw.split(';')[0].trim().toLowerCase();
  if (!SAFE_MIME_RE.test(base)) {
    return 'application/octet-stream';
  }
  return base;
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
  return (
    SAFE_INLINE_MIMES.has(mime) ||
    mime.startsWith('audio/') ||
    mime.startsWith('video/')
  );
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

function handleResourceUpload(req, res, next) {
  uploadFiles(req, res, (err) => {
    if (err) {
      cleanupUploadedFiles(req.files);
      if (req.file) {
        cleanupUploadedFiles([req.file]);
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

function formatResource(row) {
  if (!row) return null;
  return {
    ...row,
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
  const { q = '', category = '', type = '', noteId = '' } = req.query;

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

  const escapedQ = escapeLikePattern(Array.isArray(q) ? q[0] : q);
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
    `)
    .all(...params);

  res.json(rows.map(formatResource));
});

router.post('/upload', requireAdmin, handleResourceUpload, (req, res) => {
  const files = req.files || [];
  if (!files.length) {
    return res.status(400).json({ error: '请选择要上传的文件' });
  }

  const {
    title = '',
    description = '',
    category_id = '',
    note_id = '',
    is_public = 'true',
    is_inline_asset = 'false',
  } = req.body || {};

  const categoryParsed = parseOptionalPositiveId(category_id);
  const noteParsed = parseOptionalPositiveId(note_id);
  if (!categoryParsed.valid || !noteParsed.valid) {
    cleanupUploadedFiles(files);
    return res.status(400).json({ error: '关联的分类或笔记不存在' });
  }

  const parsedCategoryId = categoryParsed.value;
  const parsedNoteId = noteParsed.value;
  const parsedPublic = parseBooleanFlag(is_public, true) ? 1 : 0;
  const parsedInline = parseBooleanFlag(is_inline_asset, false) ? 1 : 0;

  const insertStmt = db.prepare(`
    INSERT INTO resources (
      title, description, original_name, stored_name, mime_type,
      file_ext, file_size, file_type, note_id, category_id, is_public, is_inline_asset
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const created = [];
  db.exec('BEGIN IMMEDIATE');
  try {
    const selectStmt = db.prepare(`
      SELECT r.*, c.name AS category_name, n.title AS note_title
      FROM resources r
      LEFT JOIN categories c ON c.id = r.category_id
      LEFT JOIN notes n ON n.id = r.note_id
      WHERE r.id = ?
    `);
    for (const file of files) {
      const originalName = fixUploadedFilename(file.originalname);
      const ext = getSafeExtension(originalName);
      const safeMime = sanitizeMimeType(file.mimetype);
      const fileType = classifyFile(ext, safeMime);
      const displayTitle =
        files.length === 1 && String(title).trim()
          ? String(title).trim()
          : originalName.replace(/\.[^/.]+$/, '') || originalName;

      const result = insertStmt.run(
        displayTitle,
        String(description).trim(),
        originalName,
        file.filename,
        safeMime,
        ext,
        file.size,
        fileType,
        parsedNoteId,
        parsedCategoryId,
        parsedPublic,
        parsedInline
      );

      const row = selectStmt.get(result.lastInsertRowid);
      created.push(formatResource(row));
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
  const existing = db.prepare('SELECT * FROM resources WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: '资源不存在' });
  }

  const body = req.body || {};
  const title = body.title ?? existing.title;
  const description = body.description ?? existing.description ?? '';
  const category_id = body.category_id !== undefined ? body.category_id : existing.category_id;
  const note_id = body.note_id !== undefined ? body.note_id : existing.note_id;
  const is_public = parseBooleanFlag(body.is_public, Boolean(existing.is_public));

  if (typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: '资源标题不能为空' });
  }
  if (typeof description !== 'string') {
    return res.status(400).json({ error: '资源描述格式无效' });
  }

  const categoryParsed = parseOptionalPositiveId(category_id);
  const noteParsed = parseOptionalPositiveId(note_id);
  if (!categoryParsed.valid || !noteParsed.valid) {
    return res.status(400).json({ error: '关联的分类或笔记不存在' });
  }

  try {
    db.prepare(`
      UPDATE resources
      SET title = ?, description = ?, category_id = ?, note_id = ?, is_public = ?
      WHERE id = ?
    `).run(
      title.trim(),
      description.trim(),
      categoryParsed.value,
      noteParsed.value,
      is_public ? 1 : 0,
      id
    );
  } catch (err) {
    if (isForeignKeyError(err)) {
      return res.status(400).json({ error: '关联的分类或笔记不存在' });
    }
    throw err;
  }

  const updated = db
    .prepare(`
      SELECT r.*, c.name AS category_name, n.title AS note_title
      FROM resources r
      LEFT JOIN categories c ON c.id = r.category_id
      LEFT JOIN notes n ON n.id = r.note_id
      WHERE r.id = ?
    `)
    .get(id);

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
      res.removeHeader('Content-Disposition');
      res.removeHeader('Content-Type');
      res.removeHeader('Cache-Control');
      res.removeHeader('Content-Security-Policy');
      if (err.code === 'ENOENT') {
        res.status(404).json({ error: '磁盘上未找到该文件' });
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
  res.setHeader('Content-Type', safeMime);
  res.setHeader(
    'Content-Disposition',
    buildContentDisposition(isSafeInline ? 'inline' : 'attachment', resource.original_name)
  );
  const isPublicViewable = canAccessResource(resource, false);
  res.setHeader('Cache-Control', isPublicViewable ? 'public, max-age=3600' : 'private, no-store');
  res.sendFile(filePath, createSendFileCallback(res, next));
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

  if (req.method !== 'HEAD') {
    db.prepare('UPDATE resources SET downloads = downloads + 1 WHERE id = ?').run(id);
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
  res.sendFile(filePath, createSendFileCallback(res, next));
});

export default router;
