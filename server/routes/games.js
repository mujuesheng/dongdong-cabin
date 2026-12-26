import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { db, UPLOADS_DIR } from '../db.js';
import { isAdminRequest, requireAdmin } from '../auth.js';

const router = Router();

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
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) {
    return { valid: false, value: null };
  }
  return { valid: true, value: num };
}

function cleanupOrphanInlineGameScreenshot(resourceId) {
  if (!resourceId) return;
  const otherRef = db
    .prepare('SELECT 1 FROM games WHERE screenshot_resource_id = ? LIMIT 1')
    .get(resourceId);
  if (otherRef) return;

  const resRow = db
    .prepare('SELECT id, stored_name, is_inline_asset, note_id FROM resources WHERE id = ?')
    .get(resourceId);
  if (!resRow || resRow.is_inline_asset !== 1 || resRow.note_id) return;

  db.prepare('DELETE FROM resources WHERE id = ?').run(resRow.id);
  if (resRow.stored_name) {
    const sharedFileRef = db
      .prepare('SELECT 1 FROM resources WHERE stored_name = ? LIMIT 1')
      .get(resRow.stored_name);
    if (!sharedFileRef) {
      const filePath = path.join(UPLOADS_DIR, path.basename(resRow.stored_name));
      try {
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      } catch {
        // Ignore unlink race
      }
    }
  }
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
  const where = isAdmin ? '' : 'WHERE g.is_public = 1';
  const rows = db
    .prepare(`
      SELECT g.*, r.original_name AS screenshot_name
      FROM games g
      LEFT JOIN resources r ON r.id = g.screenshot_resource_id
      ${where}
      ORDER BY g.sort_order ASC, g.id DESC
    `)
    .all();

  res.json(rows.map(formatGame));
});

router.post('/', requireAdmin, (req, res) => {
  const {
    name,
    platform = 'PC',
    account_id = '',
    server_info = '',
    description = '',
    screenshot_resource_id = null,
    sort_order = 0,
    is_public = true,
  } = req.body || {};

  if (!name || typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: '游戏名称不能为空' });
  }

  const screenshotParsed = parseOptionalPositiveId(screenshot_resource_id);
  if (!screenshotParsed.valid) {
    return res.status(400).json({ error: '关联的截图资源不存在' });
  }

  let result;
  try {
    result = db
      .prepare(`
        INSERT INTO games (
          name, platform, account_id, server_info, description,
          screenshot_resource_id, sort_order, is_public
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        name.trim(),
        String(platform).trim() || 'PC',
        String(account_id).trim(),
        String(server_info).trim(),
        String(description).trim(),
        screenshotParsed.value,
        Number(sort_order) || 0,
        is_public ? 1 : 0
      );
  } catch (err) {
    if (isForeignKeyError(err)) {
      return res.status(400).json({ error: '关联的截图资源不存在' });
    }
    throw err;
  }

  const created = db
    .prepare(`
      SELECT g.*, r.original_name AS screenshot_name
      FROM games g
      LEFT JOIN resources r ON r.id = g.screenshot_resource_id
      WHERE g.id = ?
    `)
    .get(result.lastInsertRowid);

  res.status(201).json(formatGame(created));
});

router.put('/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM games WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: '游戏记录不存在' });
  }

  const {
    name = existing.name,
    platform = existing.platform,
    account_id = existing.account_id,
    server_info = existing.server_info,
    description = existing.description,
    screenshot_resource_id = existing.screenshot_resource_id,
    sort_order = existing.sort_order,
    is_public = Boolean(existing.is_public),
  } = req.body || {};

  if (!String(name).trim()) {
    return res.status(400).json({ error: '游戏名称不能为空' });
  }

  const screenshotParsed = parseOptionalPositiveId(screenshot_resource_id);
  if (!screenshotParsed.valid) {
    return res.status(400).json({ error: '关联的截图资源不存在' });
  }

  try {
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
      String(name).trim(),
      String(platform).trim() || 'PC',
      String(account_id).trim(),
      String(server_info).trim(),
      String(description).trim(),
      screenshotParsed.value,
      Number(sort_order) || 0,
      is_public ? 1 : 0,
      id
    );
  } catch (err) {
    if (isForeignKeyError(err)) {
      return res.status(400).json({ error: '关联的截图资源不存在' });
    }
    throw err;
  }

  if (
    existing.screenshot_resource_id &&
    existing.screenshot_resource_id !== screenshotParsed.value
  ) {
    cleanupOrphanInlineGameScreenshot(existing.screenshot_resource_id);
  }

  const updated = db
    .prepare(`
      SELECT g.*, r.original_name AS screenshot_name
      FROM games g
      LEFT JOIN resources r ON r.id = g.screenshot_resource_id
      WHERE g.id = ?
    `)
    .get(id);

  res.json(formatGame(updated));
});

router.delete('/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, screenshot_resource_id FROM games WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: '游戏记录不存在' });
  }

  db.prepare('DELETE FROM games WHERE id = ?').run(id);
  cleanupOrphanInlineGameScreenshot(existing.screenshot_resource_id);

  res.json({ ok: true });
});

export default router;
