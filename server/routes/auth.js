import crypto from 'node:crypto';
import { Router } from 'express';
import { db, getSetting, setSetting, hashPasswordAsync, verifyPasswordAsync } from '../db.js';
import { isAdminRequest, requireAdmin, setSessionCookie, clearSessionCookie } from '../auth.js';

const router = Router();

router.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  next();
});

const RATE_LIMIT_MAX_KEYS = 10_000;
const RATE_LIMIT_PRUNE_INTERVAL_MS = 60 * 1000;

function createLoginRateLimiter({ windowMs, max, message }) {
  const hits = new Map();
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, timestamps] of hits) {
      const fresh = timestamps.filter((ts) => now - ts < windowMs);
      if (fresh.length === 0) {
        hits.delete(key);
      } else {
        hits.set(key, fresh);
      }
    }
  }, RATE_LIMIT_PRUNE_INTERVAL_MS);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }

  function setHit(key, timestamps) {
    if (hits.has(key)) {
      hits.delete(key);
    } else {
      while (hits.size >= RATE_LIMIT_MAX_KEYS) {
        const oldestKey = hits.keys().next().value;
        if (oldestKey === undefined) break;
        hits.delete(oldestKey);
      }
    }
    hits.set(key, timestamps);
  }

  return (req, res, next) => {
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    const existing = hits.get(key);
    const recent = existing ? existing.filter((ts) => now - ts < windowMs) : [];

    if (recent.length >= max) {
      setHit(key, recent);
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - recent[0])) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({ error: message });
    }

    recent.push(now);
    setHit(key, recent);
    return next();
  };
}

const MAX_PASSWORD_LENGTH = 256;

const loginLimiter = createLoginRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 20,
  message: '登录尝试过于频繁，请稍后再试',
});

const changePasswordLimiter = createLoginRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 20,
  message: '修改密码尝试过于频繁，请稍后再试',
});

const LOOPBACK_IPS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

function isLoopbackRequest(req) {
  if (
    !req.app.get('trust proxy') &&
    (req.headers['x-forwarded-for'] !== undefined ||
      req.headers.forwarded !== undefined ||
      req.headers['x-real-ip'] !== undefined)
  ) {
    return false;
  }
  const ip = req.ip || req.socket?.remoteAddress || '';
  return LOOPBACK_IPS.has(ip);
}

router.get('/me', (req, res) => {
  const authenticated = isAdminRequest(req);
  const canExposeDefaultFlag = authenticated || isLoopbackRequest(req);
  res.json({
    authenticated,
    isDefaultPassword: canExposeDefaultFlag && getSetting('is_default_password', '1') === '1',
  });
});

router.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const { password } = req.body || {};
    if (!password || typeof password !== 'string') {
      return res.status(400).json({ error: '请输入管理员密码' });
    }
    if (password.length > MAX_PASSWORD_LENGTH) {
      return res.status(400).json({ error: `密码长度不能超过 ${MAX_PASSWORD_LENGTH} 位` });
    }
    const storedHash = getSetting('admin_password_hash');
    if (!(await verifyPasswordAsync(password, storedHash))) {
      return res.status(401).json({ error: '密码错误，请重试' });
    }
    if (getSetting('admin_password_hash') !== storedHash) {
      return res.status(401).json({ error: '密码错误，请重试' });
    }
    setSessionCookie(res, { secure: Boolean(req.secure) });
    return res.json({
      authenticated: true,
      isDefaultPassword: getSetting('is_default_password', '1') === '1',
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/logout', (req, res) => {
  if (isAdminRequest(req)) {
    setSetting('session_secret', crypto.randomBytes(32).toString('hex'));
  }
  clearSessionCookie(res, { secure: Boolean(req.secure) });
  res.json({ ok: true });
});

router.post('/change-password', changePasswordLimiter, requireAdmin, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || typeof currentPassword !== 'string' || !newPassword) {
      return res.status(400).json({ error: '请填写当前密码和新密码' });
    }
    if (typeof newPassword !== 'string' || newPassword.trim().length < 6) {
      return res.status(400).json({ error: '新密码长度至少为 6 位' });
    }
    if (
      currentPassword.length > MAX_PASSWORD_LENGTH ||
      newPassword.length > MAX_PASSWORD_LENGTH
    ) {
      return res.status(400).json({ error: `密码长度不能超过 ${MAX_PASSWORD_LENGTH} 位` });
    }
    const storedHash = getSetting('admin_password_hash');
    if (!(await verifyPasswordAsync(currentPassword, storedHash))) {
      return res.status(400).json({ error: '当前密码不正确' });
    }
    const newHash = await hashPasswordAsync(newPassword);
    db.exec('BEGIN IMMEDIATE');
    try {
      if (!isAdminRequest(req)) {
        db.exec('ROLLBACK');
        return res.status(401).json({ error: '请先登录管理员账号' });
      }
      if (getSetting('admin_password_hash') !== storedHash) {
        db.exec('ROLLBACK');
        return res.status(409).json({ error: '密码状态已变更，请重试' });
      }
      setSetting('admin_password_hash', newHash);
      setSetting('is_default_password', '0');
      setSetting('session_secret', crypto.randomBytes(32).toString('hex'));
      db.exec('COMMIT');
    } catch (txErr) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // Ignore rollback failure if transaction is already closed
      }
      throw txErr;
    }
    setSessionCookie(res, { secure: Boolean(req.secure) });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

export default router;
