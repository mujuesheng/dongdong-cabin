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
import { spawn, spawnSync } from 'node:child_process';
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
const tscBin = path.join(CLIENT_DIR, 'node_modules', 'typescript', 'bin', 'tsc');
const viteBin = path.join(CLIENT_DIR, 'node_modules', 'vite', 'bin', 'vite.js');

let activeChild = null;
let terminating = false;

function runStep(cmd, args, cwd, extraEnv = {}) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(cmd === 'node' ? process.execPath : cmd, args, {
      cwd,
      stdio: 'inherit',
      shell: false,
      env: { ...process.env, ...extraEnv },
    });
    activeChild = child;

    const clearActive = () => {
      if (activeChild === child) {
        activeChild = null;
      }
    };

    child.once('error', (err) => {
      clearActive();
      rejectPromise(err);
    });

    child.once('close', (code, signal) => {
      clearActive();
      if (signal) {
        const err = new Error(`Command terminated by ${signal}: ${cmd} ${args.join(' ')}`);
        err.exitCode = signal === 'SIGINT' ? 130 : 143;
        err.signal = signal;
        rejectPromise(err);
        return;
      }
      if (code !== 0) {
        const err = new Error(`Command failed (${code ?? 1}): ${cmd} ${args.join(' ')}`);
        err.exitCode = code ?? 1;
        rejectPromise(err);
        return;
      }
      resolvePromise();
    });
  });
}

function runCleanSync() {
  const res = spawnSync(process.execPath, ['scripts/build-static-data.mjs', '--clean'], {
    cwd: ROOT_DIR,
    stdio: 'inherit',
    shell: false,
    env: { ...process.env },
  });
  if (res.error) {
    throw res.error;
  }
  if (res.status !== 0) {
    const err = new Error(
      `Command failed (${res.status ?? 1}): node scripts/build-static-data.mjs --clean`
    );
    err.exitCode = res.status ?? 1;
    throw err;
  }
}

function terminateActiveChild(signal) {
  const child = activeChild;
  if (!child || child.exitCode !== null || child.signalCode !== null) {
    return Promise.resolve();
  }
  return new Promise((resolveDone) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(killTimer);
      resolveDone();
    };
    child.once('close', finish);
    child.once('exit', finish);
    try {
      child.kill(signal);
    } catch {
      finish();
      return;
    }
    const killTimer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        // Ignore if already exited
      }
      finish();
    }, 3000);
    if (typeof killTimer.unref === 'function') {
      killTimer.unref();
    }
  });
}

function rewritePureGameManifest(targetName, outDir) {
  if (targetName !== 'steam' && targetName !== 'mobile-game') return;
  const manifestPath = path.join(outDir, 'manifest.webmanifest');
  if (!fs.existsSync(manifestPath)) return;
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  manifest.name = '福瑞小镇 · Furry Town';
  manifest.short_name = '福瑞小镇';
  manifest.description =
    '治愈系全景像素小镇漫游、28+ 自研福瑞像素小游戏、空洞肉鸽地牢与六大规则怪谈推理副本。';
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(
    `[build-github] Rewrote pure-game manifest: ${path.relative(CLIENT_DIR, manifestPath)}`
  );
}

function buildNotFoundRedirectHtml() {
  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>正在跳转...</title>
    <script>
      (function () {
        var loc = window.location;
        var pathname = loc.pathname || '/';
        var search = loc.search || '';
        var hash = loc.hash || '';
        var isGithubIo = /\\.github\\.io$/i.test(loc.hostname || '');
        var segments = pathname.split('/').filter(Boolean);

        function buildTarget(rootPath, subPath) {
          var normalizedRoot = rootPath.endsWith('/') ? rootPath : rootPath + '/';
          if (hash && hash.indexOf('#/') === 0) {
            return normalizedRoot + hash;
          }
          var cleanSub = subPath.replace(/^\\/+/, '');
          if (!cleanSub || cleanSub === '404.html' || cleanSub === 'index.html') {
            return normalizedRoot + (hash && hash !== '#' ? hash : '');
          }
          return normalizedRoot + '#/' + cleanSub + search;
        }

        function redirectTo(target) {
          if (target && target !== loc.pathname + loc.search + loc.hash) {
            loc.replace(target);
          }
        }

        if (isGithubIo && segments.length >= 1) {
          var projectRoot = '/' + segments[0] + '/';
          var projectSub = segments.slice(1).join('/');
          var fallbackTarget = buildTarget('/', segments.join('/'));
          var projectTarget = buildTarget(projectRoot, projectSub);
          if (typeof window.fetch === 'function') {
            window
              .fetch(projectRoot + 'index.html', { method: 'HEAD' })
              .then(function (res) {
                redirectTo(res && res.ok ? projectTarget : fallbackTarget);
              })
              .catch(function () {
                redirectTo(segments.length > 1 ? projectTarget : fallbackTarget);
              });
            return;
          }
          redirectTo(segments.length > 1 ? projectTarget : fallbackTarget);
          return;
        }

        redirectTo(buildTarget('/', segments.join('/')));
      })();
    </script>
  </head>
  <body>
    <p>页面正在跳转至首页，如未自动跳转请点击 <a href="./">返回首页</a> 或 <a href="/">站点根目录</a>。</p>
  </body>
</html>
`;
}

let cleanedUp = false;

function cleanupStaticData({ rethrow = true } = {}) {
  if (cleanedUp) return;
  cleanedUp = true;
  try {
    runCleanSync();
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

async function handleTerminationSignal(signal) {
  if (terminating) return;
  terminating = true;
  console.warn(`\n[build-github] Received ${signal}; cleaning up temporary static files...`);
  await terminateActiveChild(signal);
  cleanupStaticData({ rethrow: false });
  process.exit(signal === 'SIGINT' ? 130 : 143);
}

process.once('SIGINT', () => {
  void handleTerminationSignal('SIGINT');
});
process.once('SIGTERM', () => {
  void handleTerminationSignal('SIGTERM');
});

try {
  let buildErr = null;
  try {
    if (INCLUDES_STUDY_CONTENT) {
      console.log('=== [1/3] Building static JSON/Markdown index from content/notes/*.md ===');
      const dataArgs = ['scripts/build-static-data.mjs', '--build'];
      if (includeUploads) dataArgs.push('--include-uploads');
      await runStep('node', dataArgs, ROOT_DIR);
    } else {
      console.log(
        `=== [1/3] Pure-game target (${APP_TARGET}): cleaning generated static study data & uploads ===`
      );
      await runStep('node', ['scripts/build-static-data.mjs', '--clean'], ROOT_DIR);
    }

    console.log(`=== [2/3] Building pure-static Vite bundle -> client/${OUT_DIR_NAME}/ ===`);
    const viteBuildEnv = {
      VITE_STATIC_MODE: 'true',
      VITE_APP_TARGET: APP_TARGET,
    };
    await runStep(process.execPath, [tscBin, '-b'], CLIENT_DIR, viteBuildEnv);
    await runStep(process.execPath, [viteBin, 'build'], CLIENT_DIR, viteBuildEnv);

    console.log('=== [3/3] Finalizing GitHub Pages SPA fallback, .nojekyll & optional CNAME ===');
    const indexHtml = path.join(DIST_STATIC_DIR, 'index.html');
    if (!fs.existsSync(DIST_STATIC_DIR) || !fs.existsSync(indexHtml)) {
      throw new Error(
        `[build-github] Expected static Vite output missing: ${indexHtml}`
      );
    }
    rewritePureGameManifest(APP_TARGET, DIST_STATIC_DIR);
    fs.writeFileSync(path.join(DIST_STATIC_DIR, '404.html'), buildNotFoundRedirectHtml(), 'utf8');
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
    if (!terminating) {
      try {
        cleanupStaticData({ rethrow: true });
      } catch (cleanErr) {
        if (!buildErr) {
          buildErr = cleanErr;
        }
      }
    }
  }

  if (buildErr) {
    throw buildErr;
  }

  if (!terminating) {
    console.log(`\n✅ Pure-static GitHub Pages build ready at: client/${OUT_DIR_NAME}/`);
  }
} catch (err) {
  if (!terminating) {
    console.error('[build-github] Build failed:', err instanceof Error ? err.message : err);
    process.exit(typeof err?.exitCode === 'number' ? err.exitCode : 1);
  }
}
