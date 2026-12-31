import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import util from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const pbkdf2Async = util.promisify(crypto.pbkdf2);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DATA_DIR = path.resolve(__dirname, '../data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
export const DB_PATH = path.join(DATA_DIR, 'notes.db');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA busy_timeout = 5000;');
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') {
    return false;
  }
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, key] = parts;
  if (!salt || !/^[0-9a-f]{128}$/i.test(key)) return false;
  const keyBuf = Buffer.from(key, 'hex');
  const derivedBuf = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512');
  if (keyBuf.length !== derivedBuf.length) return false;
  try {
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

export async function hashPasswordAsync(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = (await pbkdf2Async(password, salt, 100000, 64, 'sha512')).toString('hex');
  return `${salt}:${derived}`;
}

export async function verifyPasswordAsync(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') {
    return false;
  }
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, key] = parts;
  if (!salt || !/^[0-9a-f]{128}$/i.test(key)) return false;
  const keyBuf = Buffer.from(key, 'hex');
  const derivedBuf = await pbkdf2Async(password, salt, 100000, 64, 'sha512');
  if (keyBuf.length !== derivedBuf.length) return false;
  try {
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

export function getSetting(key, fallback = '') {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : fallback;
}

export function setSetting(key, value) {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, String(value));
}

function createMinimalSamplePdf(filePath) {
  // Minimal valid PDF 1.4 document with clean English text (universal built-in Helvetica font)
  const objects = [];
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  objects.push(
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n'
  );
  const streamContent = [
    'BT',
    '/F1 20 Tf',
    '72 750 Td',
    '(Personal Knowledge Base - Sample PDF) Tj',
    '/F1 12 Tf',
    '0 -36 Td',
    '(This is a sample PDF resource generated automatically for testing.) Tj',
    '0 -22 Td',
    '(Visitors can preview this PDF directly inside the browser or download it.) Tj',
    '0 -22 Td',
    '(Admins can upload real PDFs, Word docs, PPT slides, images, and ZIP archives.) Tj',
    'ET',
  ].join('\n');
  objects.push(
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}\nendstream\nendobj\n`
  );
  objects.push('5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefStart = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  fs.writeFileSync(filePath, pdf, 'utf8');
  return fs.statSync(filePath).size;
}

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      description TEXT DEFAULT '',
      sort_order INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      summary TEXT DEFAULT '',
      content TEXT NOT NULL DEFAULT '',
      category_id INTEGER,
      tags TEXT DEFAULT '[]',
      is_published INTEGER DEFAULT 1,
      is_pinned INTEGER DEFAULT 0,
      views INTEGER DEFAULT 0,
      downloads INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS resources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      original_name TEXT NOT NULL,
      stored_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_ext TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      file_type TEXT NOT NULL,
      note_id INTEGER,
      category_id INTEGER,
      is_public INTEGER DEFAULT 1,
      is_inline_asset INTEGER DEFAULT 0,
      downloads INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE SET NULL,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS games (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      platform TEXT DEFAULT 'PC',
      account_id TEXT DEFAULT '',
      server_info TEXT DEFAULT '',
      description TEXT DEFAULT '',
      screenshot_resource_id INTEGER,
      sort_order INTEGER DEFAULT 0,
      is_public INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (screenshot_resource_id) REFERENCES resources(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS guestbook_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nickname TEXT NOT NULL,
      species_emoji TEXT NOT NULL DEFAULT '🦊',
      title_badge TEXT NOT NULL DEFAULT '',
      mood_sticker TEXT NOT NULL DEFAULT '✨',
      card_color TEXT NOT NULL DEFAULT 'cream',
      message TEXT NOT NULL,
      likes INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_notes_category ON notes(category_id);
    CREATE INDEX IF NOT EXISTS idx_notes_published ON notes(is_published);
    CREATE INDEX IF NOT EXISTS idx_resources_note ON resources(note_id);
    CREATE INDEX IF NOT EXISTS idx_resources_category ON resources(category_id);
    CREATE INDEX IF NOT EXISTS idx_games_screenshot_resource_id ON games(screenshot_resource_id);
    CREATE INDEX IF NOT EXISTS idx_resources_stored_name ON resources(stored_name);
    CREATE INDEX IF NOT EXISTS idx_resources_inline_public ON resources(is_inline_asset, is_public);
  `);
}

function createSampleGameCardSvg(filePath, title, subtitle, uid, color1, color2) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${color1}"/>
      <stop offset="100%" stop-color="${color2}"/>
    </linearGradient>
  </defs>
  <rect width="800" height="450" rx="24" fill="url(#bg)"/>
  <circle cx="680" cy="90" r="140" fill="rgba(255,255,255,0.08)"/>
  <circle cx="120" cy="390" r="110" fill="rgba(255,255,255,0.06)"/>
  <rect x="44" y="44" width="712" height="362" rx="20" fill="rgba(15,23,42,0.38)" stroke="rgba(255,255,255,0.22)" stroke-width="2"/>
  <text x="82" y="116" font-family="Microsoft YaHei, PingFang SC, sans-serif" font-size="22" fill="rgba(255,255,255,0.8)">PLAYER PROFILE · 东东的小屋示例截图</text>
  <text x="82" y="195" font-family="Microsoft YaHei, PingFang SC, sans-serif" font-size="52" font-weight="bold" fill="#ffffff">${title}</text>
  <text x="82" y="250" font-family="Microsoft YaHei, PingFang SC, sans-serif" font-size="26" fill="rgba(255,255,255,0.88)">${subtitle}</text>
  <rect x="82" y="294" width="460" height="64" rx="14" fill="rgba(255,255,255,0.16)"/>
  <text x="108" y="335" font-family="Consolas, monospace" font-size="26" font-weight="bold" fill="#fef08a">ID / UID: ${uid}</text>
</svg>`;
  fs.writeFileSync(filePath, svg, 'utf8');
  return fs.statSync(filePath).size;
}

function seedDefaults() {
  const createdFiles = [];
  const insertSettingIfMissing = db.prepare(
    'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)'
  );

  db.exec('BEGIN IMMEDIATE');
  try {
    const defaults = {
      site_title: '东东的小屋',
      site_subtitle: '推开门进来坐坐——逛书架下资料、看学习笔记、点游戏机加好友，或者躺床休息一会儿',
      owner_name: '东东',
      footer_text: '东东的小屋 · 记录笔记、分享资料与游戏日常，欢迎常来串门！',
      is_default_password: process.env.ADMIN_PASSWORD ? '0' : '1',
    };

    for (const [k, v] of Object.entries(defaults)) {
      insertSettingIfMissing.run(k, String(v));
    }

    if (!db.prepare('SELECT 1 FROM settings WHERE key = ?').get('admin_password_hash')) {
      const initialPassword = process.env.ADMIN_PASSWORD || 'admin123';
      insertSettingIfMissing.run('admin_password_hash', hashPassword(initialPassword));
    }

    if (!db.prepare('SELECT 1 FROM settings WHERE key = ?').get('session_secret')) {
      insertSettingIfMissing.run('session_secret', crypto.randomBytes(32).toString('hex'));
    }

  const categoryCount = db.prepare('SELECT COUNT(*) AS count FROM categories').get().count;
  if (categoryCount === 0) {
    const insertCat = db.prepare(
      'INSERT INTO categories (name, description, sort_order) VALUES (?, ?, ?)'
    );
    const catGuide = insertCat.run('使用指南', '网站说明与整理规范', 1).lastInsertRowid;
    const catStudy = insertCat.run('学习笔记', '读书摘要、课程重点与思考沉淀', 2).lastInsertRowid;
    const catTech = insertCat.run('技术文档', '开发实践、命令速查与踩坑记录', 3).lastInsertRowid;
    const catDocs = insertCat.run('资料归档', 'PDF 讲义、Word 文档与 PPT 课件', 4).lastInsertRowid;

    const insertNote = db.prepare(`
      INSERT INTO notes (title, summary, content, category_id, tags, is_published, is_pinned, views, downloads)
      VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)
    `);

    const welcomeContent = `# 欢迎来到东东的小屋 🏡

推开小屋的门，这里是我整理**学习笔记**、**文档资料**和**游戏日常**的专属空间！

## 屋子里有哪些可以互动的地方？

1. **📚 点击书架**：打开我整理的各类资料（PDF 讲义、Word 文档、PPT 课件、高清图片、压缩包），支持在线预览与一键下载。
2. **🖥️ 点击书桌电脑**：阅读全部 Markdown 学习笔记，支持导出 \`.md\` 原文件或打印 PDF。
3. **🎮 点击游戏机**：查看我常玩的游戏账号名片与截图，一键复制 UID / 好友码来一起开黑！
4. **🛏️ 点击小床**：进入温馨的晚安休息模式，看星星和飘起的 Zzz 气泡。
5. **🪟 点击窗户 / 💡 台灯 / 🎵 唱片机 / 🐱 小猫**：切换晴天/黄昏/雨夜天气、开关暖色台灯、播放轻音乐、撸屋里的小橘猫！

## 给屋主东东的后台提示

- 点击右上角「登录后台」（默认密码 \`admin123\`，可在后台修改）即可：
  - 在线编写/编辑 Markdown 笔记（支持粘贴和拖拽图片）
  - 批量上传 PDF、Word、PPT、图片等资料
  - 添加自己的游戏账号信息并上传真实游戏截图！

> 下方附带一份**示例 PDF 文档**，点击「在线预览」或「下载」即可体验效果。`;

    const note1Id = insertNote.run(
      '欢迎来到东东的小屋：互动与使用指南',
      '介绍一下屋子里每个家具的交互玩法，以及如何在线阅读笔记、下载资料和加游戏好友。',
      welcomeContent,
      catGuide,
      JSON.stringify(['小屋指南', '互动', 'Markdown']),
      1,
      28,
      7
    ).lastInsertRowid;

    const techContent = `# 高效整理个人文档与学习笔记的方法

好的知识库不只是把文件堆在一起，而是让**未来的自己和来访的朋友**都能在 10 秒内找到需要的资料。

## 推荐的整理结构

- **按主题建立分类**：比如「学习笔记」「技术文档」「课程资料」，避免分类过多。
- **善用标签串联**：同一篇笔记可以打上多个标签（例如 \`算法\`、\`复习\`、\`课件\`），方便横向检索。
- **笔记 + 附件配套**：正文用 Markdown 写清楚核心要点与目录，把完整的 PPT、Word 或 PDF 挂在笔记下方作为附件。

## 代码块展示示例

\`\`\`python
def organize_notes(items):
    """按分类整理笔记与资料"""
    grouped = {}
    for item in items:
        grouped.setdefault(item["category"], []).append(item["title"])
    return grouped
\`\`\`

## 发布前检查清单

- [x] 填写简洁明了的标题与摘要
- [x] 选择合适的分类和 2~3 个关键词标签
- [x] 检查附件文件命名是否清晰（例如 \`第01章-绪论课件.pptx\`）
- [ ] 点击发布，分享网址给需要的朋友！`;

    insertNote.run(
      '高效整理个人文档与学习笔记的方法',
      '分享一套简单实用的个人知识库归档习惯，让文字笔记与课件资料井井有条。',
      techContent,
      catStudy,
      JSON.stringify(['方法论', '效率', '笔记整理']),
      0,
      12,
      3
    );

    // Seed one real valid PDF file so inline PDF preview & download work out of the box
    const sampleStoredName = `${crypto.randomUUID()}.pdf`;
    const samplePath = path.join(UPLOADS_DIR, sampleStoredName);
    createdFiles.push(samplePath);
    const sampleSize = createMinimalSamplePdf(samplePath);

    db.prepare(`
      INSERT INTO resources (
        title, description, original_name, stored_name, mime_type,
        file_ext, file_size, file_type, note_id, category_id, is_public, is_inline_asset, downloads
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 2)
    `).run(
      '东东的小屋使用示例文档 (PDF)',
      '系统自动生成的示例 PDF，可用于立即体验网页内嵌预览与中文文件名下载功能。',
      '东东的小屋使用示例文档.pdf',
      sampleStoredName,
      'application/pdf',
      '.pdf',
      sampleSize,
      'pdf',
      note1Id,
      catDocs
    );
  }

  // Seed sample game cards if empty
  const gameCount = db.prepare('SELECT COUNT(*) AS count FROM games').get().count;
  if (gameCount === 0) {
    const sampleGames = [
      {
        name: 'Steam 好友主页',
        platform: 'PC / Steam',
        account_id: '104857699',
        server_info: '国区 · 周末常在线',
        description: '喜欢玩合作联机、独立肉鸽和模拟经营，欢迎直接复制好友码加我一起玩！',
        c1: '#1e3a8a',
        c2: '#0f172a',
      },
      {
        name: '原神 / 崩坏：星穹铁道',
        platform: 'PC / 手机',
        account_id: '100886622',
        server_info: '官服天空岛 · 随时借助战',
        description: '平时佛系清日常、打深渊，缺材料或想逛尘歌壶随时来找我～（可在后台替换为你真实的账号截图）',
        c1: '#4f46e5',
        c2: '#7e22ce',
      },
      {
        name: '无畏契约 / 英雄联盟',
        platform: 'PC',
        account_id: '东东的小屋#2026',
        server_info: '国服 · 娱乐排位大乱斗',
        description: '主打开心不压力，晚上有空就能五排大乱斗或打两把休闲！',
        c1: '#be123c',
        c2: '#1f2937',
      },
    ];

    const insertAsset = db.prepare(`
      INSERT INTO resources (
        title, description, original_name, stored_name, mime_type,
        file_ext, file_size, file_type, is_public, is_inline_asset
      ) VALUES (?, ?, ?, ?, 'image/svg+xml', '.svg', ?, 'image', 1, 1)
    `);
    const insertGame = db.prepare(`
      INSERT INTO games (name, platform, account_id, server_info, description, screenshot_resource_id, sort_order, is_public)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `);

    sampleGames.forEach((g, idx) => {
      const stored = `${crypto.randomUUID()}.svg`;
      const fullPath = path.join(UPLOADS_DIR, stored);
      createdFiles.push(fullPath);
      const size = createSampleGameCardSvg(fullPath, g.name, g.server_info, g.account_id, g.c1, g.c2);
      const resId = insertAsset.run(
        `${g.name} 账号名片`,
        '示例游戏名片截图',
        `${g.name}-示例名片.svg`,
        stored,
        size
      ).lastInsertRowid;
      insertGame.run(g.name, g.platform, g.account_id, g.server_info, g.description, resId, idx + 1);
    });
  }

  // Seed 4 warm starter postcards if guestbook_entries is empty
  const guestbookCount = db.prepare('SELECT COUNT(*) AS count FROM guestbook_entries').get().count;
  if (guestbookCount === 0) {
    const insertPostcard = db.prepare(`
      INSERT INTO guestbook_entries (
        nickname, species_emoji, title_badge, mood_sticker, card_color, message, likes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const starterPostcards = [
      {
        nickname: '阿柴',
        species_emoji: '🐾',
        title_badge: '🐾 萌宠知音',
        mood_sticker: '🐾',
        card_color: 'mint',
        message: '汪！刚在门口踩出一串梅花爪印，今天鱼塘风很温柔，顺便帮大家看管好了书架和暖炉，记得常回来摸摸头呀～',
        likes: 6,
        created_at: '2026-04-01 18:20',
      },
      {
        nickname: '狐狸拉面老板',
        species_emoji: '🍜',
        title_badge: '🍳 暖炉大厨',
        mood_sticker: '🌸',
        card_color: 'sakura',
        message: '刚熬好一锅豚骨味增拉面！逛完小屋看累了笔记的旅人，欢迎来夜市摊位喝口热汤，第一碗加溏心蛋算老板请客！',
        likes: 9,
        created_at: '2026-04-02 20:15',
      },
      {
        nickname: '柯基教官',
        species_emoji: '🐶',
        title_badge: '⚔️ 深渊征服者',
        mood_sticker: '🎮',
        card_color: 'sky',
        message: '短腿也能通关地牢和躺平宿舍！新来的冒险者别忘了去街机厅热热身，遇到难关随时找教官升级装备，冲就完事了！',
        likes: 11,
        created_at: '2026-04-03 14:40',
      },
      {
        nickname: '东东屋主',
        species_emoji: '🦊',
        title_badge: '👑 东东小镇传奇',
        mood_sticker: '✨',
        card_color: 'cream',
        message: '欢迎来到东东的小屋！这面软木明信片墙留给每一位路过的小镇访客——写下你的足迹、心情或游戏好友码，钉在墙上一起留念吧！',
        likes: 15,
        created_at: '2026-04-04 10:00',
      },
    ];

    for (const card of starterPostcards) {
      insertPostcard.run(
        card.nickname,
        card.species_emoji,
        card.title_badge,
        card.mood_sticker,
        card.card_color,
        card.message,
        card.likes,
        card.created_at
      );
    }
  }

    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback failure if transaction is already closed
    }
    for (const filePath of createdFiles) {
      try {
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      } catch {
        // Ignore cleanup error during rollback
      }
    }
    throw err;
  }
}

initSchema();
seedDefaults();
