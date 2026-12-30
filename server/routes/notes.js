import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { db, UPLOADS_DIR } from '../db.js';
import { isAdminRequest, requireAdmin } from '../auth.js';
import {
  buildContentDisposition,
  sanitizeDownloadFilename,
  parsePositiveInt,
  parseBooleanFlag,
  escapeLikePattern,
} from '../utils.js';

const router = Router();

const MAX_QUERY_LEN = 200;
const MAX_TAG_QUERY_LEN = 64;
const MAX_LIST_LIMIT = 500;
const MAX_NOTE_TITLE_LEN = 200;
const MAX_NOTE_SUMMARY_LEN = 500;
const MAX_NOTE_TAGS_COUNT = 30;
const MAX_NOTE_TAG_LEN = 40;

function normalizeQueryParam(raw, fallback = '') {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return fallback;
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

function parseTags(raw) {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed.filter((t) => typeof t === 'string' && t.trim()) : [];
  } catch {
    return [];
  }
}

function normalizeTagsInput(tags) {
  if (tags === undefined || tags === null) {
    return { valid: true, value: [] };
  }
  let rawList;
  if (Array.isArray(tags)) {
    for (const item of tags) {
      if (typeof item !== 'string') {
        return { valid: false, error: '标签列表中只能包含字符串' };
      }
    }
    rawList = tags.map((t) => t.trim()).filter(Boolean);
  } else if (typeof tags === 'string') {
    rawList = tags
      .split(/[,，\n]/)
      .map((t) => t.trim())
      .filter(Boolean);
  } else {
    return { valid: false, error: '标签格式无效' };
  }

  const unique = [...new Set(rawList)];
  if (unique.length > MAX_NOTE_TAGS_COUNT) {
    return { valid: false, error: `标签数量不能超过 ${MAX_NOTE_TAGS_COUNT} 个` };
  }
  for (const tag of unique) {
    if (tag.length > MAX_NOTE_TAG_LEN) {
      return { valid: false, error: `单个标签长度不能超过 ${MAX_NOTE_TAG_LEN} 个字符` };
    }
  }
  return { valid: true, value: unique };
}

function normalizeFileType(fileType) {
  if (fileType === 'document') return 'word';
  if (fileType === 'presentation') return 'ppt';
  return fileType || 'other';
}

function formatNoteRow(row) {
  if (!row) return null;
  return {
    ...row,
    tags: parseTags(row.tags),
    is_published: Boolean(row.is_published),
    is_pinned: Boolean(row.is_pinned),
  };
}

function extractInlineResourceIds(content) {
  const ids = new Set();
  const re = /\/api\/resources\/(\d+)\/(?:view|download)\b/g;
  const text = String(content || '');
  let match;
  while ((match = re.exec(text)) !== null) {
    const num = parsePositiveInt(match[1]);
    if (num) {
      ids.add(num);
    }
  }
  return [...ids];
}

function findReferencingNoteForAsset(assetId, excludeNoteId = null) {
  const pattern = `%/api/resources/%${assetId}/%`;
  const candidates =
    excludeNoteId !== null
      ? db
          .prepare(
            "SELECT id, is_published, content FROM notes WHERE id != ? AND content LIKE ? ESCAPE '\\' ORDER BY is_published DESC, id ASC"
          )
          .all(excludeNoteId, pattern)
      : db
          .prepare(
            "SELECT id, is_published, content FROM notes WHERE content LIKE ? ESCAPE '\\' ORDER BY is_published DESC, id ASC"
          )
          .all(pattern);
  for (const row of candidates) {
    if (extractInlineResourceIds(row.content).includes(assetId)) {
      return row;
    }
  }
  return null;
}

function hasPublicGameReferenceForAsset(assetId) {
  const screenshotRef = db
    .prepare('SELECT 1 FROM games WHERE screenshot_resource_id = ? AND is_public = 1 LIMIT 1')
    .get(assetId);
  if (screenshotRef) {
    return true;
  }
  const pattern = `%/api/resources/%${assetId}/%`;
  const candidates = db
    .prepare("SELECT description FROM games WHERE is_public = 1 AND description LIKE ? ESCAPE '\\'")
    .all(pattern);
  for (const row of candidates) {
    if (extractInlineResourceIds(row.description).includes(assetId)) {
      return true;
    }
  }
  return false;
}

function resolveSafeUnlinkPath(storedName) {
  if (
    typeof storedName !== 'string' ||
    !storedName ||
    storedName === '.' ||
    storedName === '..' ||
    path.basename(storedName) !== storedName
  ) {
    return null;
  }
  const resolvedUploadsDir = path.resolve(UPLOADS_DIR);
  const candidate = path.resolve(resolvedUploadsDir, storedName);
  const rel = path.relative(resolvedUploadsDir, candidate);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    return null;
  }
  return candidate;
}

function reconcileDetachedInlineAsset(asset, excludeNoteId, filesToUnlink) {
  const otherNoteRef = findReferencingNoteForAsset(asset.id, excludeNoteId);
  if (otherNoteRef) {
    db.prepare('UPDATE resources SET note_id = ?, is_public = ? WHERE id = ?').run(
      otherNoteRef.id,
      otherNoteRef.is_published ? 1 : 0,
      asset.id
    );
    return;
  }

  const gameRef = db
    .prepare(
      'SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN is_public = 1 THEN 1 ELSE 0 END), 0) AS public_count FROM games WHERE screenshot_resource_id = ?'
    )
    .get(asset.id);
  const pattern = `%/api/resources/%${asset.id}/%`;
  const descGameRows = db
    .prepare("SELECT is_public, description FROM games WHERE description LIKE ? ESCAPE '\\'")
    .all(pattern);
  let descTotal = 0;
  let descPublic = 0;
  for (const row of descGameRows) {
    if (extractInlineResourceIds(row.description).includes(asset.id)) {
      descTotal += 1;
      if (row.is_public) descPublic += 1;
    }
  }
  const totalGameRefs = (gameRef ? gameRef.total : 0) + descTotal;
  const publicGameRefs = (gameRef ? gameRef.public_count : 0) + descPublic;
  if (totalGameRefs > 0) {
    db.prepare('UPDATE resources SET note_id = NULL, is_public = ? WHERE id = ?').run(
      publicGameRefs > 0 ? 1 : 0,
      asset.id
    );
    return;
  }

  db.prepare('DELETE FROM resources WHERE id = ?').run(asset.id);
  if (asset.stored_name) {
    const sharedRef = db
      .prepare('SELECT 1 FROM resources WHERE stored_name = ? LIMIT 1')
      .get(asset.stored_name);
    if (!sharedRef) {
      const safePath = resolveSafeUnlinkPath(asset.stored_name);
      if (safePath) {
        filesToUnlink.push(safePath);
      }
    }
  }
}

function unlinkOrphanedFiles(filePaths) {
  const resolvedUploadsDir = path.resolve(UPLOADS_DIR);
  for (const filePath of filePaths || []) {
    if (typeof filePath !== 'string' || !filePath) continue;
    const resolved = path.resolve(filePath);
    const rel = path.relative(resolvedUploadsDir, resolved);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) continue;
    try {
      const st = fs.lstatSync(resolved);
      if (st.isFile() || st.isSymbolicLink()) {
        fs.unlinkSync(resolved);
      }
    } catch {
      // Ignore missing file or unlink race
    }
  }
}

function bindAndSyncInlineAssets(noteId, content, isPublished, syncExisting = false) {
  const filesToUnlink = [];
  const isPublicFlag = isPublished ? 1 : 0;
  const referencedIds = extractInlineResourceIds(content);
  const referencedSet = new Set(referencedIds);
  if (referencedIds.length > 0) {
    const bindStmt = db.prepare(
      'UPDATE resources SET note_id = ?, is_public = ? WHERE id = ? AND is_inline_asset = 1 AND note_id IS NULL AND NOT EXISTS (SELECT 1 FROM games g WHERE g.screenshot_resource_id = resources.id)'
    );
    const promoteStmt = isPublished
      ? db.prepare(`
          UPDATE resources
          SET note_id = ?, is_public = 1
          WHERE id = ?
            AND is_inline_asset = 1
            AND note_id IS NOT NULL
            AND EXISTS (SELECT 1 FROM notes n WHERE n.id = resources.note_id AND n.is_published = 0)
            AND (
              NOT EXISTS (SELECT 1 FROM games g WHERE g.screenshot_resource_id = resources.id)
              OR EXISTS (SELECT 1 FROM games g WHERE g.screenshot_resource_id = resources.id AND g.is_public = 1)
            )
        `)
      : null;
    for (const resId of referencedIds) {
      let effectivePublic = isPublicFlag;
      let ownerNoteId = noteId;
      if (effectivePublic === 0) {
        const otherRef = findReferencingNoteForAsset(resId, noteId);
        if (otherRef && otherRef.is_published) {
          effectivePublic = 1;
          ownerNoteId = otherRef.id;
        } else if (hasPublicGameReferenceForAsset(resId)) {
          effectivePublic = 1;
          ownerNoteId = null;
        }
      }
      bindStmt.run(ownerNoteId, effectivePublic, resId);
      if (promoteStmt) {
        promoteStmt.run(noteId, resId);
      }
    }
  }
  if (syncExisting) {
    const existingAssets = db
      .prepare('SELECT id, stored_name FROM resources WHERE note_id = ? AND is_inline_asset = 1')
      .all(noteId);

    const syncPublicStmt = db.prepare('UPDATE resources SET note_id = ?, is_public = ? WHERE id = ?');

    for (const asset of existingAssets) {
      if (referencedSet.has(asset.id)) {
        let effectivePublic = isPublicFlag;
        let ownerNoteId = noteId;
        if (effectivePublic === 0) {
          const otherRef = findReferencingNoteForAsset(asset.id, noteId);
          if (otherRef && otherRef.is_published) {
            effectivePublic = 1;
            ownerNoteId = otherRef.id;
          } else if (hasPublicGameReferenceForAsset(asset.id)) {
            effectivePublic = 1;
            ownerNoteId = null;
          }
        }
        syncPublicStmt.run(ownerNoteId, effectivePublic, asset.id);
        continue;
      }

      reconcileDetachedInlineAsset(asset, noteId, filesToUnlink);
    }
  }
  return filesToUnlink;
}

router.get('/tags', (req, res) => {
  const showPrivate = isAdminRequest(req) && normalizeQueryParam(req.query.publicOnly) !== '1';
  const rows = db
    .prepare(showPrivate ? 'SELECT tags FROM notes' : 'SELECT tags FROM notes WHERE is_published = 1')
    .all();

  const counts = new Map();
  for (const row of rows) {
    for (const tag of parseTags(row.tags)) {
      counts.set(tag, (counts.get(tag) || 0) + 1);
    }
  }

  const list = [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'));

  res.json(list);
});

router.get('/', (req, res) => {
  const isAdmin = isAdminRequest(req);
  const qRaw = normalizeQueryParam(req.query.q, '');
  const category = normalizeQueryParam(req.query.category, '');
  const tagRaw = normalizeQueryParam(req.query.tag, '');
  const status = normalizeQueryParam(req.query.status, 'published');
  const limitRaw = normalizeQueryParam(req.query.limit, '');
  const offsetRaw = normalizeQueryParam(req.query.offset, '');

  const trimmedQ = qRaw.trim();
  if (trimmedQ.length > MAX_QUERY_LEN) {
    return res.status(400).json({ error: `搜索关键词不能超过 ${MAX_QUERY_LEN} 个字符` });
  }
  const targetTag = tagRaw.trim();
  if (targetTag.length > MAX_TAG_QUERY_LEN) {
    return res.status(400).json({ error: `标签筛选长度不能超过 ${MAX_TAG_QUERY_LEN} 个字符` });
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

  const where = [];
  const params = [];

  if (!isAdmin) {
    where.push('n.is_published = 1');
  } else if (status === 'published') {
    where.push('n.is_published = 1');
  } else if (status === 'draft') {
    where.push('n.is_published = 0');
  }

  if (category && category !== 'all') {
    const categoryId = parsePositiveInt(category);
    if (!categoryId) {
      return res.status(400).json({ error: '无效的分类编号' });
    }
    where.push('n.category_id = ?');
    params.push(categoryId);
  }

  const escapedQ = escapeLikePattern(trimmedQ);
  if (escapedQ) {
    const keyword = `%${escapedQ}%`;
    where.push(
      "(n.title LIKE ? ESCAPE '\\' OR n.summary LIKE ? ESCAPE '\\' OR n.content LIKE ? ESCAPE '\\' OR n.tags LIKE ? ESCAPE '\\')"
    );
    params.push(keyword, keyword, keyword, keyword);
  }

  if (targetTag) {
    where.push(
      'CASE WHEN json_valid(n.tags) THEN EXISTS (SELECT 1 FROM json_each(n.tags) WHERE value = ?) ELSE 0 END'
    );
    params.push(targetTag);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const resCond = isAdmin ? 'r.is_inline_asset = 0' : 'r.is_inline_asset = 0 AND r.is_public = 1';

  const rows = db
    .prepare(`
      SELECT
        n.id,
        n.title,
        n.summary,
        n.category_id,
        c.name AS category_name,
        n.tags,
        n.is_published,
        n.is_pinned,
        n.views,
        n.downloads,
        n.created_at,
        n.updated_at,
        (SELECT COUNT(*) FROM resources r WHERE r.note_id = n.id AND ${resCond}) AS attachment_count
      FROM notes n
      LEFT JOIN categories c ON c.id = n.category_id
      ${whereSql}
      ORDER BY n.is_pinned DESC, n.updated_at DESC, n.id DESC
      LIMIT ? OFFSET ?
    `)
    .all(...params, limit, offset);

  let items = rows.map(formatNoteRow);
  if (targetTag) {
    items = items.filter((item) => item.tags.includes(targetTag));
  }

  res.json(items);
});

router.get('/:id', (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return res.status(400).json({ error: '无效的笔记编号' });
  }
  const isAdmin = isAdminRequest(req);
  const noView = normalizeQueryParam(req.query.noView) === '1';

  const row = db
    .prepare(`
      SELECT
        n.*,
        c.name AS category_name
      FROM notes n
      LEFT JOIN categories c ON c.id = n.category_id
      WHERE n.id = ?
    `)
    .get(id);

  if (!row || (!row.is_published && !isAdmin)) {
    return res.status(404).json({ error: '笔记不存在或暂未公开' });
  }

  if (!row.is_published || isAdmin) {
    res.setHeader('Cache-Control', 'private, no-store');
  }

  if (!noView && req.method !== 'HEAD') {
    db.prepare('UPDATE notes SET views = views + 1 WHERE id = ?').run(id);
    row.views += 1;
  }

  const resCond = isAdmin ? 'is_inline_asset = 0' : 'is_inline_asset = 0 AND is_public = 1';
  const attachments = db
    .prepare(`
      SELECT *
      FROM resources
      WHERE note_id = ? AND ${resCond}
      ORDER BY created_at DESC, id DESC
    `)
    .all(id)
    .map(({ stored_name: _storedName, ...r }) => ({
      ...r,
      file_type: normalizeFileType(r.file_type),
      is_public: Boolean(r.is_public),
      is_inline_asset: Boolean(r.is_inline_asset),
      view_url: `/api/resources/${r.id}/view`,
      download_url: `/api/resources/${r.id}/download`,
    }));

  res.json({
    ...formatNoteRow(row),
    attachments,
  });
});

router.get('/:id/download', (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return res.status(400).json({ error: '无效的笔记编号' });
  }
  const isAdmin = isAdminRequest(req);

  const row = db
    .prepare(`
      SELECT n.*, c.name AS category_name
      FROM notes n
      LEFT JOIN categories c ON c.id = n.category_id
      WHERE n.id = ?
    `)
    .get(id);

  if (!row || (!row.is_published && !isAdmin)) {
    return res.status(404).json({ error: '笔记不存在或暂未公开' });
  }

  if (!row.is_published || isAdmin) {
    res.setHeader('Cache-Control', 'private, no-store');
  }

  if (req.method !== 'HEAD') {
    db.prepare('UPDATE notes SET downloads = downloads + 1 WHERE id = ?').run(id);
  }

  const tags = parseTags(row.tags);
  const metaHeader = [
    '---',
    `title: ${JSON.stringify(String(row.title ?? ''))}`,
    row.category_name ? `category: ${JSON.stringify(String(row.category_name))}` : null,
    tags.length ? `tags: [${tags.map((t) => JSON.stringify(String(t))).join(', ')}]` : null,
    `updated: ${JSON.stringify(String(row.updated_at ?? ''))}`,
    '---',
    '',
  ]
    .filter((line) => line !== null)
    .join('\n');

  const body = row.content.startsWith('# ') ? row.content : `# ${row.title}\n\n${row.content}`;
  const fullMarkdown = `${metaHeader}\n${body}\n`;
  const filename = sanitizeDownloadFilename(row.title, '.md');

  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader('Content-Disposition', buildContentDisposition('attachment', filename));
  res.send(fullMarkdown);
});

router.post('/', requireAdmin, (req, res) => {
  const body = req.body || {};
  const title = body.title;
  const summary = body.summary ?? '';
  const content = body.content ?? '';
  const category_id = body.category_id ?? null;
  const tags = body.tags ?? [];
  const is_published = parseBooleanFlag(body.is_published, true);
  const is_pinned = parseBooleanFlag(body.is_pinned, false);

  if (!title || typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: '笔记标题不能为空' });
  }
  if (title.trim().length > MAX_NOTE_TITLE_LEN) {
    return res.status(400).json({ error: `笔记标题不能超过 ${MAX_NOTE_TITLE_LEN} 个字符` });
  }
  if (typeof summary !== 'string' || typeof content !== 'string') {
    return res.status(400).json({ error: '笔记内容格式无效' });
  }
  if (summary.trim().length > MAX_NOTE_SUMMARY_LEN) {
    return res.status(400).json({ error: `笔记摘要不能超过 ${MAX_NOTE_SUMMARY_LEN} 个字符` });
  }

  const tagsResult = normalizeTagsInput(tags);
  if (!tagsResult.valid) {
    return res.status(400).json({ error: tagsResult.error });
  }
  const normalizedTags = tagsResult.value;
  const autoSummary =
    summary.trim() ||
    content
      .replace(/```[\s\S]*?```/g, '')
      .replace(/[#>*`!\[\]()_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 140);

  const categoryParsed = parseOptionalPositiveId(category_id);
  if (!categoryParsed.valid) {
    return res.status(400).json({ error: '关联的分类不存在' });
  }

  let created;
  let filesToUnlink = [];
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = db
      .prepare(`
        INSERT INTO notes (title, summary, content, category_id, tags, is_published, is_pinned)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        title.trim(),
        autoSummary,
        content,
        categoryParsed.value,
        JSON.stringify(normalizedTags),
        is_published ? 1 : 0,
        is_pinned ? 1 : 0
      );

    const createdNoteId = Number(result.lastInsertRowid);
    filesToUnlink = bindAndSyncInlineAssets(createdNoteId, content, Boolean(is_published), false);
    created = db
      .prepare(
        'SELECT n.*, c.name AS category_name FROM notes n LEFT JOIN categories c ON c.id = n.category_id WHERE n.id = ?'
      )
      .get(createdNoteId);
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback failure if transaction is already closed
    }
    if (isForeignKeyError(err)) {
      return res.status(400).json({ error: '关联的分类不存在' });
    }
    throw err;
  }

  unlinkOrphanedFiles(filesToUnlink);

  res.status(201).json(formatNoteRow(created));
});

router.put('/:id', requireAdmin, (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return res.status(400).json({ error: '无效的笔记编号' });
  }

  const body = req.body || {};
  let updated;
  let filesToUnlink = [];
  db.exec('BEGIN IMMEDIATE');
  try {
    const existing = db.prepare('SELECT * FROM notes WHERE id = ?').get(id);
    if (!existing) {
      db.exec('ROLLBACK');
      return res.status(404).json({ error: '笔记不存在' });
    }

    const title = body.title ?? existing.title;
    const summary = body.summary ?? existing.summary ?? '';
    const content = body.content ?? existing.content ?? '';
    const category_id = body.category_id !== undefined ? body.category_id : existing.category_id;
    const tags = body.tags ?? parseTags(existing.tags);
    const is_published = parseBooleanFlag(body.is_published, Boolean(existing.is_published));
    const is_pinned = parseBooleanFlag(body.is_pinned, Boolean(existing.is_pinned));

    if (typeof title !== 'string' || !title.trim()) {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: '笔记标题不能为空' });
    }
    if (title.trim().length > MAX_NOTE_TITLE_LEN) {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: `笔记标题不能超过 ${MAX_NOTE_TITLE_LEN} 个字符` });
    }
    if (typeof summary !== 'string' || typeof content !== 'string') {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: '笔记内容格式无效' });
    }
    if (summary.trim().length > MAX_NOTE_SUMMARY_LEN) {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: `笔记摘要不能超过 ${MAX_NOTE_SUMMARY_LEN} 个字符` });
    }

    const tagsResult = normalizeTagsInput(tags);
    if (!tagsResult.valid) {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: tagsResult.error });
    }
    const normalizedTags = tagsResult.value;
    const autoSummary =
      summary.trim() ||
      content
        .replace(/```[\s\S]*?```/g, '')
        .replace(/[#>*`!\[\]()_-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 140);

    const categoryParsed = parseOptionalPositiveId(category_id);
    if (!categoryParsed.valid) {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: '关联的分类不存在' });
    }

    db.prepare(`
      UPDATE notes
      SET
        title = ?,
        summary = ?,
        content = ?,
        category_id = ?,
        tags = ?,
        is_published = ?,
        is_pinned = ?,
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      title.trim(),
      autoSummary,
      content,
      categoryParsed.value,
      JSON.stringify(normalizedTags),
      is_published ? 1 : 0,
      is_pinned ? 1 : 0,
      id
    );

    if (!is_published) {
      // Unpublishing (or saving as draft) hides non-inline attachments immediately;
      // republishing leaves attachment visibility untouched so admin-private
      // attachments stay private across draft/publish cycles.
      db.prepare('UPDATE resources SET is_public = 0 WHERE note_id = ? AND is_inline_asset = 0').run(
        id
      );
    }

    filesToUnlink = bindAndSyncInlineAssets(id, content, Boolean(is_published), true);
    updated = db
      .prepare(
        'SELECT n.*, c.name AS category_name FROM notes n LEFT JOIN categories c ON c.id = n.category_id WHERE n.id = ?'
      )
      .get(id);
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback failure if transaction is already closed
    }
    if (isForeignKeyError(err)) {
      return res.status(400).json({ error: '关联的分类不存在' });
    }
    throw err;
  }

  unlinkOrphanedFiles(filesToUnlink);

  res.json(formatNoteRow(updated));
});

router.delete('/:id', requireAdmin, (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return res.status(400).json({ error: '无效的笔记编号' });
  }

  const filesToUnlink = [];
  db.exec('BEGIN IMMEDIATE');
  try {
    const existing = db.prepare('SELECT id, is_published FROM notes WHERE id = ?').get(id);
    if (!existing) {
      db.exec('ROLLBACK');
      return res.status(404).json({ error: '笔记不存在' });
    }

    const inlineAssets = db
      .prepare('SELECT id, stored_name FROM resources WHERE note_id = ? AND is_inline_asset = 1')
      .all(id);

    if (!existing.is_published) {
      db.prepare('UPDATE resources SET is_public = 0 WHERE note_id = ?').run(id);
    }

    db.prepare('DELETE FROM notes WHERE id = ?').run(id);

    for (const asset of inlineAssets) {
      reconcileDetachedInlineAsset(asset, null, filesToUnlink);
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

  unlinkOrphanedFiles(filesToUnlink);

  res.json({ ok: true });
});

export default router;
