import { Router } from 'express';
import { db } from '../db.js';
import { isAdminRequest, requireAdmin } from '../auth.js';
import { parsePositiveInt, parseSafeSortOrder } from '../utils.js';

const router = Router();

const MAX_CATEGORY_NAME_LEN = 100;
const MAX_CATEGORY_SLUG_LEN = 100;
const MAX_CATEGORY_DESC_LEN = 500;
const MAX_CATEGORY_META_LEN = 64;

function isUniqueConstraintError(err) {
  return Boolean(
    err &&
      (err.errcode === 2067 ||
        err.code === 'SQLITE_CONSTRAINT_UNIQUE' ||
        String(err.message || '').includes('UNIQUE'))
  );
}

function validateCategoryFields(body) {
  const { name, description = '', slug, icon, color } = body || {};
  if (!name || typeof name !== 'string' || !name.trim()) {
    return '分类名称不能为空';
  }
  if (name.trim().length > MAX_CATEGORY_NAME_LEN) {
    return `分类名称不能超过 ${MAX_CATEGORY_NAME_LEN} 个字符`;
  }
  if (typeof description !== 'string') {
    return '分类描述格式无效';
  }
  if (description.trim().length > MAX_CATEGORY_DESC_LEN) {
    return `分类描述不能超过 ${MAX_CATEGORY_DESC_LEN} 个字符`;
  }
  if (slug !== undefined && slug !== null) {
    if (typeof slug !== 'string' || slug.trim().length > MAX_CATEGORY_SLUG_LEN) {
      return `分类标识不能超过 ${MAX_CATEGORY_SLUG_LEN} 个字符`;
    }
  }
  if (icon !== undefined && icon !== null) {
    if (typeof icon !== 'string' || icon.trim().length > MAX_CATEGORY_META_LEN) {
      return `分类图标不能超过 ${MAX_CATEGORY_META_LEN} 个字符`;
    }
  }
  if (color !== undefined && color !== null) {
    if (typeof color !== 'string' || color.trim().length > MAX_CATEGORY_META_LEN) {
      return `分类颜色不能超过 ${MAX_CATEGORY_META_LEN} 个字符`;
    }
  }
  return null;
}

function getCategoryWithCounts(id) {
  return db
    .prepare(`
      SELECT
        c.id,
        c.name,
        c.description,
        c.sort_order,
        c.created_at,
        (SELECT COUNT(*) FROM notes n WHERE n.category_id = c.id) AS note_count,
        (SELECT COUNT(*) FROM resources r WHERE r.category_id = c.id AND r.is_inline_asset = 0) AS resource_count
      FROM categories c
      WHERE c.id = ?
    `)
    .get(id);
}

router.get('/', (req, res) => {
  const rawPublicOnly = Array.isArray(req.query.publicOnly)
    ? req.query.publicOnly[0]
    : req.query.publicOnly;
  const showPrivate = isAdminRequest(req) && rawPublicOnly !== '1';
  const noteCond = showPrivate ? '1=1' : 'n.is_published = 1';
  const resCond = showPrivate
    ? 'r.is_inline_asset = 0'
    : 'r.is_inline_asset = 0 AND r.is_public = 1 AND (r.note_id IS NULL OR EXISTS (SELECT 1 FROM notes n2 WHERE n2.id = r.note_id AND n2.is_published = 1))';

  const rows = db
    .prepare(`
      SELECT
        c.id,
        c.name,
        c.description,
        c.sort_order,
        c.created_at,
        (SELECT COUNT(*) FROM notes n WHERE n.category_id = c.id AND ${noteCond}) AS note_count,
        (SELECT COUNT(*) FROM resources r WHERE r.category_id = c.id AND ${resCond}) AS resource_count
      FROM categories c
      ORDER BY c.sort_order ASC, c.id ASC
    `)
    .all();

  res.json(rows);
});

router.post('/', requireAdmin, (req, res) => {
  const { name, description = '', sort_order = 0 } = req.body || {};
  const validationError = validateCategoryFields(req.body);
  if (validationError) {
    return res.status(400).json({ error: validationError });
  }
  try {
    const result = db
      .prepare('INSERT INTO categories (name, description, sort_order) VALUES (?, ?, ?)')
      .run(name.trim(), description.trim(), parseSafeSortOrder(sort_order));
    const created = getCategoryWithCounts(result.lastInsertRowid);
    return res.status(201).json(created);
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return res.status(409).json({ error: '该分类名称已存在' });
    }
    throw err;
  }
});

router.put('/:id', requireAdmin, (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return res.status(400).json({ error: '无效的分类编号' });
  }
  const body = req.body || {};
  let updated;
  db.exec('BEGIN IMMEDIATE');
  try {
    const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
    if (!existing) {
      db.exec('ROLLBACK');
      return res.status(404).json({ error: '分类不存在' });
    }

    const name = body.name;
    const description =
      body.description !== undefined ? body.description : (existing.description ?? '');
    const sort_order =
      body.sort_order !== undefined ? body.sort_order : (existing.sort_order ?? 0);

    const validationError = validateCategoryFields({
      ...body,
      name,
      description,
    });
    if (validationError) {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: validationError });
    }

    const result = db
      .prepare('UPDATE categories SET name = ?, description = ?, sort_order = ? WHERE id = ?')
      .run(name.trim(), description.trim(), parseSafeSortOrder(sort_order), id);
    if (result.changes === 0) {
      db.exec('ROLLBACK');
      return res.status(404).json({ error: '分类不存在' });
    }
    updated = getCategoryWithCounts(id);
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback failure if transaction is already closed
    }
    if (isUniqueConstraintError(err)) {
      return res.status(409).json({ error: '该分类名称已存在' });
    }
    throw err;
  }
  return res.json(updated);
});

router.delete('/:id', requireAdmin, (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return res.status(400).json({ error: '无效的分类编号' });
  }
  const result = db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  if (result.changes === 0) {
    return res.status(404).json({ error: '分类不存在' });
  }
  res.json({ ok: true });
});

export default router;
