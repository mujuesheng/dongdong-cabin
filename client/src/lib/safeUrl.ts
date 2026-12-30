export function sanitizeSafeResourceUrl(
  rawUrl: string | undefined | null,
  options?: { allowDataImage?: boolean }
): string {
  if (typeof rawUrl !== 'string' || !rawUrl) return '';
  const trimmed = rawUrl.trim();
  if (!trimmed || /[\u0000-\u001f\u007f]/.test(trimmed)) return '';
  if (/^[/\\]{2}/.test(trimmed) || trimmed.startsWith('\\')) return '';
  if (trimmed.startsWith('/') || trimmed.startsWith('./') || trimmed.startsWith('../')) {
    return trimmed;
  }
  if (/^https?:\/\//i.test(trimmed) || /^blob:/i.test(trimmed)) {
    return trimmed;
  }
  if (
    options?.allowDataImage &&
    /^data:image\/(png|jpe?g|gif|webp|avif|bmp);base64,/i.test(trimmed)
  ) {
    return trimmed;
  }
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return trimmed;
  }
  return '';
}

export function sanitizePreviewUrl(raw: string | null | undefined): string {
  if (typeof raw !== 'string' || !raw) return '';
  return sanitizeSafeResourceUrl(raw, { allowDataImage: false });
}
