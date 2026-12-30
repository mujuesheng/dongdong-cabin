import path from 'node:path';

/**
 * Fix Multer/Busboy UTF-8 filename encoding issue where non-ASCII filenames
 * (e.g. Chinese) are decoded as latin1.
 */
export function fixUploadedFilename(rawName = 'file') {
  try {
    // Check if string contains non-ASCII characters that might already be UTF-8
    const hasHighUnicode = /[\u0100-\uffff]/.test(rawName);
    if (hasHighUnicode) {
      return rawName.normalize('NFC');
    }
    const decoded = Buffer.from(rawName, 'latin1').toString('utf8');
    // If decoding produced replacement character, fall back to original
    if (decoded.includes('\ufffd')) {
      return rawName;
    }
    return decoded.normalize('NFC');
  } catch {
    return rawName;
  }
}

export function getSafeExtension(filename) {
  const safeFilename = typeof filename === 'string' ? filename : '';
  const ext = path.extname(safeFilename).toLowerCase();
  if (/^\.[a-z0-9]{1,10}$/.test(ext)) {
    return ext;
  }
  return '';
}

export function classifyFile(ext, mimeType = '') {
  const e = (typeof ext === 'string' ? ext : '').toLowerCase();
  const m = (typeof mimeType === 'string' ? mimeType : '').toLowerCase();

  if (m.startsWith('image/') || ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp', '.ico', '.avif'].includes(e)) {
    return 'image';
  }
  if (m === 'application/pdf' || e === '.pdf') {
    return 'pdf';
  }
  if (['.doc', '.docx', '.rtf', '.odt'].includes(e) || m.includes('wordprocessingml') || m === 'application/msword') {
    return 'word';
  }
  if (['.ppt', '.pptx', '.odp', '.key'].includes(e) || m.includes('presentationml') || m === 'application/vnd.ms-powerpoint') {
    return 'ppt';
  }
  if (['.xls', '.xlsx', '.csv', '.ods'].includes(e) || m.includes('spreadsheetml') || m === 'application/vnd.ms-excel') {
    return 'excel';
  }
  if (['.zip', '.rar', '.7z', '.tar', '.gz', '.bz2'].includes(e)) {
    return 'archive';
  }
  if (['.md', '.markdown'].includes(e)) {
    return 'markdown';
  }
  if (['.txt', '.json', '.xml', '.yaml', '.yml', '.log', '.ini', '.conf'].includes(e) || m.startsWith('text/')) {
    return 'text';
  }
  if (m.startsWith('video/') || ['.mp4', '.webm', '.mov', '.mkv', '.avi'].includes(e)) {
    return 'video';
  }
  if (m.startsWith('audio/') || ['.mp3', '.wav', '.ogg', '.flac', '.m4a'].includes(e)) {
    return 'audio';
  }
  return 'other';
}

export function buildContentDisposition(disposition, filename) {
  const safeDisp = disposition === 'inline' ? 'inline' : 'attachment';
  const rawSafeName =
    path.basename(String(filename || 'download')).replace(/[\x00-\x1f\x7f"\\]/g, '_') || 'download';
  const safeName =
    typeof rawSafeName.toWellFormed === 'function' ? rawSafeName.toWellFormed() : rawSafeName;
  const asciiFallback = safeName.replace(/[^\x20-\x7e]/g, '_') || 'download';
  const encoded = encodeURIComponent(safeName).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return `${safeDisp}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

export function sanitizeDownloadFilename(title, ext = '.md') {
  const normalized = String(title || 'note')
    .replace(/[\\/:*?"<>|\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const cleaned = Array.from(normalized).slice(0, 80).join('').trim();
  const base = cleaned || 'note';
  return base.endsWith(ext) ? base : `${base}${ext}`;
}

export function parsePositiveInt(raw) {
  if (typeof raw === 'number') {
    return Number.isSafeInteger(raw) && raw > 0 ? raw : null;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const n = Number(trimmed);
    return Number.isSafeInteger(n) && n > 0 ? n : null;
  }
  return null;
}

export function parseSafeSortOrder(raw) {
  if (typeof raw !== 'number' && typeof raw !== 'string') {
    return 0;
  }
  let val = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return 0;
    val = trimmed;
  }
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  const clamped = Math.max(-2147483648, Math.min(2147483647, Math.trunc(n)));
  return clamped === 0 ? 0 : clamped;
}

export function parseBooleanFlag(raw, fallback = false) {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') {
    if (raw === 1) return true;
    if (raw === 0) return false;
    return Boolean(fallback);
  }
  if (typeof raw === 'string') {
    const normalized = raw.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1') return true;
    if (normalized === 'false' || normalized === '0') return false;
    return Boolean(fallback);
  }
  return Boolean(fallback);
}

export function escapeLikePattern(q) {
  return String(q ?? '').trim().replace(/[\\%_]/g, '\\$&');
}
