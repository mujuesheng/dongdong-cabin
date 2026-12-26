import { Router } from 'express';
import { db, getSetting, setSetting } from '../db.js';
import { isAdminRequest, requireAdmin } from '../auth.js';

const router = Router();

router.get('/', (req, res) => {
  const isAdmin = isAdminRequest(req);
  const noteStats = db
    .prepare(
      isAdmin
        ? 'SELECT COUNT(*) AS count, COALESCE(SUM(views), 0) AS views, COALESCE(SUM(downloads), 0) AS downloads FROM notes'
        : 'SELECT COUNT(*) AS count, COALESCE(SUM(views), 0) AS views, COALESCE(SUM(downloads), 0) AS downloads FROM notes WHERE is_published = 1'
    )
    .get();

  const resourceStats = db
    .prepare(
      isAdmin
        ? 'SELECT COUNT(*) AS count, COALESCE(SUM(r.downloads), 0) AS downloads, COALESCE(SUM(r.file_size), 0) AS total_size FROM resources r WHERE r.is_inline_asset = 0'
        : 'SELECT COUNT(*) AS count, COALESCE(SUM(r.downloads), 0) AS downloads, COALESCE(SUM(r.file_size), 0) AS total_size FROM resources r WHERE r.is_inline_asset = 0 AND r.is_public = 1 AND (r.note_id IS NULL OR EXISTS (SELECT 1 FROM notes n2 WHERE n2.id = r.note_id AND n2.is_published = 1))'
    )
    .get();

  const categoryCount = db.prepare('SELECT COUNT(*) AS count FROM categories').get().count;
  const gameCount = db
    .prepare(isAdmin ? 'SELECT COUNT(*) AS count FROM games' : 'SELECT COUNT(*) AS count FROM games WHERE is_public = 1')
    .get().count;

  res.json({
    site_title: getSetting('site_title', '东东的小屋'),
    site_subtitle: getSetting('site_subtitle', '推开门进来坐坐——逛书架下资料、看学习笔记、点游戏机加好友，或者躺床休息一会儿'),
    owner_name: getSetting('owner_name', '东东'),
    footer_text: getSetting('footer_text', '东东的小屋 · 记录笔记、分享资料与游戏日常，欢迎常来串门！'),
    stats: {
      noteCount: noteStats.count,
      resourceCount: resourceStats.count,
      categoryCount,
      gameCount,
      totalViews: noteStats.views,
      totalDownloads: noteStats.downloads + resourceStats.downloads,
      totalStorageBytes: resourceStats.total_size,
    },
  });
});

router.put('/', requireAdmin, (req, res) => {
  const allowed = ['site_title', 'site_subtitle', 'owner_name', 'footer_text'];
  const body = req.body || {};
  for (const key of allowed) {
    if (typeof body[key] === 'string') {
      setSetting(key, body[key].trim());
    }
  }
  res.json({
    ok: true,
    site_title: getSetting('site_title'),
    site_subtitle: getSetting('site_subtitle'),
    owner_name: getSetting('owner_name'),
    footer_text: getSetting('footer_text'),
  });
});

export default router;
