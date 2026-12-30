/**
 * Resolves a public asset path (e.g. `scenes/hd/outdoor_yard.webp` or `./ui/hd/ui_map_towns_hd.webp`)
 * against Vite's `import.meta.env.BASE_URL`.
 *
 * - Express `web` (`BASE_URL === '/'`) -> `/scenes/hd/...` (prevents 404s on deep routes like `/notes/:id`)
 * - Offline / static targets (`steam`, `mobile-game`, `mobile-study`, GitHub Pages; `BASE_URL === './'`)
 *   -> `./scenes/hd/...` (`file://` and `app://furry-town/` safe)
 * - Subpath deployments (e.g. `/repo/`) -> `/repo/scenes/hd/...`
 * - Absolute `http(s):`, `blob:`, `data:`, `file:` URLs are returned unchanged.
 */
export function resolvePublicAssetUrl(relPath: string): string {
  if (!relPath) return relPath;
  if (/^(https?:|blob:|data:|file:)/i.test(relPath)) {
    return relPath;
  }
  const cleanRel = relPath.replace(/^(?:\.\/)+/, '').replace(/^\/+/, '');
  const rawBase =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.BASE_URL === 'string' &&
    import.meta.env.BASE_URL.length > 0
      ? import.meta.env.BASE_URL
      : './';
  const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  return `${base}${cleanRel}`;
}
