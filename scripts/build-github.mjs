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
const VALID_TARGETS = new Set(['web', 'steam', 'mobile-game', 'mobile-study']);
const APP_TARGET = (process.env.VITE_APP_TARGET || 'web').trim().toLowerCase();
if (!VALID_TARGETS.has(APP_TARGET)) {
  console.error(
    `[build-github] Unknown VITE_APP_TARGET "${APP_TARGET}". Expected: web | steam | mobile-game | mobile-study`
  );
  process.exit(1);
}
const OUT_DIR_NAME =
  APP_TARGET === 'steam'
    ? 'dist-steam'
    : APP_TARGET === 'mobile-game'
      ? 'dist-mobile-game'
      : APP_TARGET === 'mobile-study'
        ? 'dist-mobile-study'
        : 'dist-static';
const DIST_STATIC_DIR = path.join(CLIENT_DIR, OUT_DIR_NAME);

const INCLUDES_STUDY_CONTENT = APP_TARGET === 'web' || APP_TARGET === 'mobile-study';
const includeUploads = process.argv.includes('--include-uploads');
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function runStep(cmd, args, cwd, extraEnv = {}) {
  const res = spawnSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, ...extraEnv },
  });
  if (res.error) {
    throw res.error;
  }
  if (res.status !== 0) {
    const err = new Error(`Command failed (${res.status ?? 1}): ${cmd} ${args.join(' ')}`);
    err.exitCode = res.status ?? 1;
    throw err;
  }
}

let cleanedUp = false;

function cleanupGeneratedStaticData({ rethrow = true } = {}) {
  if (cleanedUp) return;
  cleanedUp = true;
  try {
    runStep('node', ['scripts/build-static-data.mjs', '--clean'], ROOT_DIR);
  } catch (cleanErr) {
    console.error(
      '[build-github] Cleanup failed:',
      cleanErr instanceof Error ? cleanErr.message : cleanErr
    );
    if (rethrow) {
      throw cleanErr;
    }
  }
}

function handleTerminationSignal(signal) {
  console.warn(`\n[build-github] Received ${signal}; cleaning up temporary static files...`);
  cleanupGeneratedStaticData({ rethrow: false });
  process.exit(signal === 'SIGINT' ? 130 : 143);
}

process.once('SIGINT', () => handleTerminationSignal('SIGINT'));
process.once('SIGTERM', () => handleTerminationSignal('SIGTERM'));

try {
  let buildErr = null;
  try {
    if (INCLUDES_STUDY_CONTENT) {
      console.log('=== [1/3] Building static JSON/Markdown index from content/notes/*.md ===');
      const dataArgs = ['scripts/build-static-data.mjs', '--build'];
      if (includeUploads) dataArgs.push('--include-uploads');
      runStep('node', dataArgs, ROOT_DIR);
    } else {
      console.log(
        `=== [1/3] Pure-game target (${APP_TARGET}): cleaning generated static study data & uploads ===`
      );
      runStep('node', ['scripts/build-static-data.mjs', '--clean'], ROOT_DIR);
    }

    console.log(`=== [2/3] Building pure-static Vite bundle -> client/${OUT_DIR_NAME}/ ===`);
    runStep(npmCmd, ['run', 'build'], CLIENT_DIR, {
      VITE_STATIC_MODE: 'true',
      VITE_APP_TARGET: APP_TARGET,
    });

    console.log('=== [3/3] Finalizing GitHub Pages SPA fallback, .nojekyll & optional CNAME ===');
    const indexHtml = path.join(DIST_STATIC_DIR, 'index.html');
    if (!fs.existsSync(DIST_STATIC_DIR) || !fs.existsSync(indexHtml)) {
      throw new Error(
        `[build-github] Expected static Vite output missing: ${indexHtml}`
      );
    }
    fs.copyFileSync(indexHtml, path.join(DIST_STATIC_DIR, '404.html'));
    fs.writeFileSync(path.join(DIST_STATIC_DIR, '.nojekyll'), '', 'utf8');

    const cnameSrc = path.join(ROOT_DIR, 'CNAME');
    if (fs.existsSync(cnameSrc)) {
      fs.copyFileSync(cnameSrc, path.join(DIST_STATIC_DIR, 'CNAME'));
      console.log(`[build-github] Copied custom domain CNAME into client/${OUT_DIR_NAME}/CNAME`);
    }
  } catch (err) {
    buildErr = err;
  } finally {
    // Clean temporary generated files in client/public so local `npm run build` (Express mode) stays lean
    try {
      cleanupGeneratedStaticData({ rethrow: true });
    } catch (cleanErr) {
      if (!buildErr) {
        buildErr = cleanErr;
      }
    }
  }

  if (buildErr) {
    throw buildErr;
  }

  console.log(`\n✅ Pure-static GitHub Pages build ready at: client/${OUT_DIR_NAME}/`);
} catch (err) {
  console.error('[build-github] Build failed:', err instanceof Error ? err.message : err);
  process.exit(typeof err?.exitCode === 'number' ? err.exitCode : 1);
}
