import { Router } from 'express';
import { db } from '../db.js';
import { isAdminRequest, requireAdmin } from '../auth.js';
import { parsePositiveInt, parseSafeSortOrder } from '../utils.js';

const router = Router();

router.get('/', (req, res) => {
  const showPrivate = isAdminRequest(req) && req.query.publicOnly !== '1';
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
  if (!name || typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: '分类名称不能为空' });
  }
  if (typeof description !== 'string') {
    return res.status(400).json({ error: '分类描述格式无效' });
  }
  try {
    const result = db
      .prepare('INSERT INTO categories (name, description, sort_order) VALUES (?, ?, ?)')
      .run(name.trim(), description.trim(), parseSafeSortOrder(sort_order));
    const created = db.prepare('SELECT * FROM categories WHERE id = ?').get(result.lastInsertRowid);
    return res.status(201).json(created);
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) {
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
  const { name, description = '', sort_order = 0 } = req.body || {};
  if (!name || typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: '分类名称不能为空' });
  }
  if (typeof description !== 'string') {
    return res.status(400).json({ error: '分类描述格式无效' });
  }
  try {
    const result = db
      .prepare('UPDATE categories SET name = ?, description = ?, sort_order = ? WHERE id = ?')
      .run(name.trim(), description.trim(), parseSafeSortOrder(sort_order), id);
    if (result.changes === 0) {
      return res.status(404).json({ error: '分类不存在' });
    }
    const updated = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
    return res.json(updated);
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) {
      return res.status(409).json({ error: '该分类名称已存在' });
    }
    throw err;
  }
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
