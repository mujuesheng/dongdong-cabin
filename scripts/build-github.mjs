/**
 * Cross-platform builder for the 100% Pure-Static GitHub Pages edition of 《东东的小屋》.
 * Outputs to `client/dist-static/` without touching local `client/dist/` or the local Express backend!
 *
 * Usage:
 *   node scripts/build-github.mjs                  (notes + metadata only, lightweight)
 *   node scripts/build-github.mjs --include-uploads (also bundles PDF/PPT/image uploads into dist-static)
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const CLIENT_DIR = path.join(ROOT_DIR, 'client');
const DIST_STATIC_DIR = path.join(CLIENT_DIR, 'dist-static');

const includeUploads = process.argv.includes('--include-uploads');
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function runStep(cmd, args, cwd, extraEnv = {}) {
  const res = spawnSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, ...extraEnv },
  });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

console.log('=== [1/3] Building static JSON/Markdown index from content/notes/*.md ===');
const dataArgs = ['scripts/build-static-data.mjs', '--build'];
if (includeUploads) dataArgs.push('--include-uploads');
runStep('node', dataArgs, ROOT_DIR);

console.log('=== [2/3] Building pure-static Vite bundle -> client/dist-static/ ===');
runStep(npmCmd, ['run', 'build'], CLIENT_DIR, { VITE_STATIC_MODE: 'true' });

console.log('=== [3/3] Finalizing GitHub Pages SPA fallback, .nojekyll & optional CNAME ===');
const indexHtml = path.join(DIST_STATIC_DIR, 'index.html');
if (fs.existsSync(indexHtml)) {
  fs.copyFileSync(indexHtml, path.join(DIST_STATIC_DIR, '404.html'));
}
fs.writeFileSync(path.join(DIST_STATIC_DIR, '.nojekyll'), '', 'utf8');

const cnameSrc = path.join(ROOT_DIR, 'CNAME');
if (fs.existsSync(cnameSrc)) {
  fs.copyFileSync(cnameSrc, path.join(DIST_STATIC_DIR, 'CNAME'));
  console.log('[build-github] Copied custom domain CNAME into client/dist-static/CNAME');
}

// Clean temporary generated files in client/public so local `npm run build` (Express mode) stays lean
runStep('node', ['scripts/build-static-data.mjs', '--clean'], ROOT_DIR);

console.log('\n✅ Pure-static GitHub Pages build ready at: client/dist-static/');
