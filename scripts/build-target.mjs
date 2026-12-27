#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path, { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const clientDir = resolve(__dirname, '..', 'client');

const target = (process.argv[2] || 'web').trim().toLowerCase();
const validTargets = new Set(['web', 'steam', 'mobile-game', 'mobile-study']);
if (!validTargets.has(target)) {
  console.error(`[build-target] Unknown target "${target}". Expected: web | steam | mobile-game | mobile-study`);
  process.exit(1);
}

const isOffline = target !== 'web';
const env = {
  ...process.env,
  VITE_APP_TARGET: target,
  VITE_STATIC_MODE: isOffline ? 'true' : (process.env.VITE_STATIC_MODE || 'false'),
  GOMAXPROCS: process.env.GOMAXPROCS || '2',
};

console.log(`[build-target] Building target="${target}" (offline=${isOffline}, GOMAXPROCS=${env.GOMAXPROCS})...`);

const run = (cmd, args) => {
  const isNode = cmd === 'node';
  const res = spawnSync(isNode ? process.execPath : cmd, args, {
    cwd: clientDir,
    env,
    stdio: 'inherit',
    shell: isNode ? false : process.platform === 'win32',
  });
  if (res.error) {
    throw res.error;
  }
  if (res.status !== 0) {
    const err = new Error(`[build-target] Command failed (${res.status ?? 1}): ${cmd} ${args.join(' ')}`);
    err.exitCode = res.status ?? 1;
    throw err;
  }
};

const pureGameOutDirs = {
  steam: 'dist-steam',
  'mobile-game': 'dist-mobile-game',
};

const rewritePureGameManifest = (targetName) => {
  const outDir = pureGameOutDirs[targetName];
  if (!outDir) return;
  const manifestPath = path.join(clientDir, outDir, 'manifest.webmanifest');
  if (!existsSync(manifestPath)) return;
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  manifest.name = '福瑞小镇 · Furry Town';
  manifest.short_name = '福瑞小镇';
  manifest.description =
    '治愈系全景像素小镇漫游、28+ 自研福瑞像素小游戏、空洞肉鸽地牢与六大规则怪谈推理副本。';
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`[build-target] Rewrote pure-game manifest: ${path.relative(clientDir, manifestPath)}`);
};

const staticDataScript = path.join(__dirname, 'build-static-data.mjs');

let cleanedUp = false;
let needsSignalCleanup = false;

const cleanupStaticData = ({ rethrow = true } = {}) => {
  if (cleanedUp) return;
  cleanedUp = true;
  try {
    run('node', [staticDataScript, '--clean']);
  } catch (cleanErr) {
    console.error(
      '[build-target] Cleanup failed:',
      cleanErr instanceof Error ? cleanErr.message : cleanErr
    );
    if (rethrow) {
      throw cleanErr;
    }
  }
};

const handleSignal = (signal) => {
  console.warn(`\n[build-target] Received ${signal}; cleaning up temporary static files...`);
  if (needsSignalCleanup) {
    cleanupStaticData({ rethrow: false });
  }
  process.exit(signal === 'SIGINT' ? 130 : 143);
};

process.once('SIGINT', () => handleSignal('SIGINT'));
process.once('SIGTERM', () => handleSignal('SIGTERM'));

try {
  if (target === 'mobile-study') {
    let buildErr = null;
    needsSignalCleanup = true;
    try {
      run('node', [staticDataScript, '--build', '--include-uploads']);
      run('npx', ['tsc', '-b']);
      run('npx', ['vite', 'build']);
    } catch (err) {
      buildErr = err;
    } finally {
      try {
        cleanupStaticData({ rethrow: true });
      } catch (cleanErr) {
        if (!buildErr) {
          buildErr = cleanErr;
        }
      }
    }
    if (buildErr) {
      throw buildErr;
    }
  } else {
    // Ensure stale mobile-study/github static-data or uploads never leak into steam/mobile-game/web
    run('node', [staticDataScript, '--clean']);
    run('npx', ['tsc', '-b']);
    run('npx', ['vite', 'build']);
    rewritePureGameManifest(target);
  }
  console.log(`[build-target] Target "${target}" built successfully.`);
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(typeof err?.exitCode === 'number' ? err.exitCode : 1);
}
