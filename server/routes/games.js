import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { db, UPLOADS_DIR } from '../db.js';
import { isAdminRequest, requireAdmin } from '../auth.js';
import { parsePositiveInt, parseSafeSortOrder, parseBooleanFlag } from '../utils.js';

const router = Router();

const MAX_GAME_TITLE_LEN = 200;
const MAX_GAME_DESC_LEN = 2000;
const MAX_GAME_META_LEN = 500;

function validateGameFieldLengths({ name, platform, account_id, server_info, description, body }) {
  if (name.trim().length > MAX_GAME_TITLE_LEN) {
    return `游戏名称不能超过 ${MAX_GAME_TITLE_LEN} 个字符`;
  }
  if (platform.trim().length > MAX_GAME_META_LEN) {
    return `游戏平台不能超过 ${MAX_GAME_META_LEN} 个字符`;
  }
  if (account_id.trim().length > MAX_GAME_META_LEN) {
    return `账号 ID 不能超过 ${MAX_GAME_META_LEN} 个字符`;
  }
  if (server_info.trim().length > MAX_GAME_META_LEN) {
    return `区服信息不能超过 ${MAX_GAME_META_LEN} 个字符`;
  }
  if (description.trim().length > MAX_GAME_DESC_LEN) {
    return `游戏简介不能超过 ${MAX_GAME_DESC_LEN} 个字符`;
  }
  if (body && body.title !== undefined && body.title !== null) {
    if (typeof body.title !== 'string' || body.title.trim().length > MAX_GAME_TITLE_LEN) {
      return `游戏标题不能超过 ${MAX_GAME_TITLE_LEN} 个字符`;
    }
  }
  for (const field of ['url', 'slug', 'category']) {
    if (body && body[field] !== undefined && body[field] !== null) {
      if (typeof body[field] !== 'string' || body[field].trim().length > MAX_GAME_META_LEN) {
        return `字段 ${field} 不能超过 ${MAX_GAME_META_LEN} 个字符`;
      }
    }
  }
  if (body && body.tags !== undefined && body.tags !== null) {
    if (typeof body.tags === 'string') {
      if (body.tags.trim().length > MAX_GAME_META_LEN) {
        return `标签不能超过 ${MAX_GAME_META_LEN} 个字符`;
      }
    } else if (Array.isArray(body.tags)) {
      if (
        body.tags.some((t) => typeof t !== 'string') ||
        JSON.stringify(body.tags).length > MAX_GAME_META_LEN
      ) {
        return `标签格式无效或超过 ${MAX_GAME_META_LEN} 个字符`;
      }
    } else {
      return '标签格式无效';
    }
  }
  return null;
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

function findReferencingNoteForAsset(assetId) {
  const pattern = `%/api/resources/%${assetId}/%`;
  const candidates = db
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

function syncInlineGameScreenshotVisibility(resourceId) {
  if (!resourceId) return;
  const ref = db
    .prepare(
      'SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN is_public = 1 THEN 1 ELSE 0 END), 0) AS public_count FROM games WHERE screenshot_resource_id = ?'
    )
    .get(resourceId);
  if (!ref || ref.total === 0) return;
  db.prepare(
    'UPDATE resources SET is_public = ? WHERE id = ? AND is_inline_asset = 1 AND note_id IS NULL'
  ).run(ref.public_count > 0 ? 1 : 0, resourceId);
}

function cleanupOrphanInlineGameScreenshot(resourceId) {
  const filesToUnlink = [];
  if (!resourceId) return filesToUnlink;
  const otherRef = db
    .prepare('SELECT 1 FROM games WHERE screenshot_resource_id = ? LIMIT 1')
    .get(resourceId);
  if (otherRef) return filesToUnlink;

  const resRow = db
    .prepare('SELECT id, stored_name, is_inline_asset, note_id FROM resources WHERE id = ?')
    .get(resourceId);
  if (!resRow || resRow.is_inline_asset !== 1 || resRow.note_id) return filesToUnlink;

  const referencingNote = findReferencingNoteForAsset(resRow.id);
  if (referencingNote) {
    db.prepare('UPDATE resources SET note_id = ?, is_public = ? WHERE id = ?').run(
      referencingNote.id,
      referencingNote.is_published ? 1 : 0,
      resRow.id
    );
    return filesToUnlink;
  }

  db.prepare('DELETE FROM resources WHERE id = ?').run(resRow.id);
  if (resRow.stored_name) {
    const sharedFileRef = db
      .prepare('SELECT 1 FROM resources WHERE stored_name = ? LIMIT 1')
      .get(resRow.stored_name);
    if (!sharedFileRef) {
      const safePath = resolveSafeUnlinkPath(resRow.stored_name);
      if (safePath) {
        filesToUnlink.push(safePath);
      }
    }
  }
  return filesToUnlink;
}

function formatGame(row) {
  if (!row) return null;
  return {
    ...row,
    is_public: Boolean(row.is_public),
    screenshot_url: row.screenshot_resource_id
      ? `/api/resources/${row.screenshot_resource_id}/view`
      : null,
    screenshot_download_url: row.screenshot_resource_id
      ? `/api/resources/${row.screenshot_resource_id}/download`
      : null,
  };
}

router.get('/', (req, res) => {
  const isAdmin = isAdminRequest(req);
  if (isAdmin) {
    const rows = db
      .prepare(`
        SELECT g.*, r.original_name AS screenshot_name
        FROM games g
        LEFT JOIN resources r ON r.id = g.screenshot_resource_id
        ORDER BY g.sort_order ASC, g.id DESC
      `)
      .all();

    return res.json(rows.map(formatGame));
  }

  const rows = db
    .prepare(`
      SELECT g.*, r.id AS _visible_screenshot_id, r.original_name AS screenshot_name
      FROM games g
      LEFT JOIN resources r
        ON r.id = g.screenshot_resource_id
        AND r.is_public = 1
        AND (r.note_id IS NULL OR EXISTS (SELECT 1 FROM notes n WHERE n.id = r.note_id AND n.is_published = 1))
      WHERE g.is_public = 1
      ORDER BY g.sort_order ASC, g.id DESC
    `)
    .all();

  return res.json(
    rows.map(({ _visible_screenshot_id, ...row }) =>
      formatGame({
        ...row,
        screenshot_resource_id: _visible_screenshot_id ? row.screenshot_resource_id : null,
        screenshot_name: _visible_screenshot_id ? row.screenshot_name : null,
      })
    )
  );
});

router.post('/', requireAdmin, (req, res) => {
  const body = req.body || {};
  const name = body.name;
  const platform = body.platform ?? 'PC';
  const account_id = body.account_id ?? '';
  const server_info = body.server_info ?? '';
  const description = body.description ?? '';
  const screenshot_resource_id = body.screenshot_resource_id ?? null;
  const sort_order = body.sort_order ?? 0;
  const is_public = parseBooleanFlag(body.is_public, true);

  if (!name || typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: '游戏名称不能为空' });
  }
  if (
    typeof platform !== 'string' ||
    typeof account_id !== 'string' ||
    typeof server_info !== 'string' ||
    typeof description !== 'string'
  ) {
    return res.status(400).json({ error: '游戏字段格式无效' });
  }
  const lengthError = validateGameFieldLengths({
    name,
    platform,
    account_id,
    server_info,
    description,
    body,
  });
  if (lengthError) {
    return res.status(400).json({ error: lengthError });
  }

  const screenshotParsed = parseOptionalPositiveId(screenshot_resource_id);
  if (!screenshotParsed.valid) {
    return res.status(400).json({ error: '关联的截图资源不存在' });
  }

  let created;
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = db
      .prepare(`
        INSERT INTO games (
          name, platform, account_id, server_info, description,
          screenshot_resource_id, sort_order, is_public
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        name.trim(),
        platform.trim() || 'PC',
        account_id.trim(),
        server_info.trim(),
        description.trim(),
        screenshotParsed.value,
        parseSafeSortOrder(sort_order),
        is_public ? 1 : 0
      );

    syncInlineGameScreenshotVisibility(screenshotParsed.value);

    created = db
      .prepare(`
        SELECT g.*, r.original_name AS screenshot_name
        FROM games g
        LEFT JOIN resources r ON r.id = g.screenshot_resource_id
        WHERE g.id = ?
      `)
      .get(result.lastInsertRowid);

    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback failure if transaction is already closed
    }
    if (isForeignKeyError(err)) {
      return res.status(400).json({ error: '关联的截图资源不存在' });
    }
    throw err;
  }

  res.status(201).json(formatGame(created));
});

router.put('/:id', requireAdmin, (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return res.status(400).json({ error: '无效的游戏编号' });
  }

  const body = req.body || {};
  let filesToUnlink = [];
  let updated;
  db.exec('BEGIN IMMEDIATE');
  try {
    const existing = db.prepare('SELECT * FROM games WHERE id = ?').get(id);
    if (!existing) {
      db.exec('ROLLBACK');
      return res.status(404).json({ error: '游戏记录不存在' });
    }

    const name = body.name ?? existing.name;
    const platform = body.platform ?? existing.platform ?? 'PC';
    const account_id = body.account_id ?? existing.account_id ?? '';
    const server_info = body.server_info ?? existing.server_info ?? '';
    const description = body.description ?? existing.description ?? '';
    const screenshot_resource_id =
      body.screenshot_resource_id !== undefined
        ? body.screenshot_resource_id
        : existing.screenshot_resource_id;
    const sort_order = body.sort_order ?? existing.sort_order;
    const is_public = parseBooleanFlag(body.is_public, Boolean(existing.is_public));

    if (typeof name !== 'string' || !name.trim()) {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: '游戏名称不能为空' });
    }
    if (
      typeof platform !== 'string' ||
      typeof account_id !== 'string' ||
      typeof server_info !== 'string' ||
      typeof description !== 'string'
    ) {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: '游戏字段格式无效' });
    }
    const lengthError = validateGameFieldLengths({
      name,
      platform,
      account_id,
      server_info,
      description,
      body,
    });
    if (lengthError) {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: lengthError });
    }

    const screenshotParsed = parseOptionalPositiveId(screenshot_resource_id);
    if (!screenshotParsed.valid) {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: '关联的截图资源不存在' });
    }

    db.prepare(`
      UPDATE games
      SET
        name = ?,
        platform = ?,
        account_id = ?,
        server_info = ?,
        description = ?,
        screenshot_resource_id = ?,
        sort_order = ?,
        is_public = ?
      WHERE id = ?
    `).run(
      name.trim(),
      platform.trim() || 'PC',
      account_id.trim(),
      server_info.trim(),
      description.trim(),
      screenshotParsed.value,
      parseSafeSortOrder(sort_order),
      is_public ? 1 : 0,
      id
    );

    syncInlineGameScreenshotVisibility(screenshotParsed.value);

    if (
      existing.screenshot_resource_id &&
      existing.screenshot_resource_id !== screenshotParsed.value
    ) {
      filesToUnlink = cleanupOrphanInlineGameScreenshot(existing.screenshot_resource_id);
      syncInlineGameScreenshotVisibility(existing.screenshot_resource_id);
    }

    updated = db
      .prepare(`
        SELECT g.*, r.original_name AS screenshot_name
        FROM games g
        LEFT JOIN resources r ON r.id = g.screenshot_resource_id
        WHERE g.id = ?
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
      return res.status(400).json({ error: '关联的截图资源不存在' });
    }
    throw err;
  }

  unlinkOrphanedFiles(filesToUnlink);

  res.json(formatGame(updated));
});

router.delete('/:id', requireAdmin, (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return res.status(400).json({ error: '无效的游戏编号' });
  }

  let filesToUnlink = [];
  db.exec('BEGIN IMMEDIATE');
  try {
    const existing = db.prepare('SELECT id, screenshot_resource_id FROM games WHERE id = ?').get(id);
    if (!existing) {
      db.exec('ROLLBACK');
      return res.status(404).json({ error: '游戏记录不存在' });
    }

    db.prepare('DELETE FROM games WHERE id = ?').run(id);
    filesToUnlink = cleanupOrphanInlineGameScreenshot(existing.screenshot_resource_id);
    syncInlineGameScreenshotVisibility(existing.screenshot_resource_id);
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
