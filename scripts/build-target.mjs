#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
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

let activeChild = null;
let terminating = false;

const run = (cmd, args) =>
  new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(cmd === 'node' ? process.execPath : cmd, args, {
      cwd: clientDir,
      env,
      stdio: 'inherit',
      shell: false,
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
        const err = new Error(
          `[build-target] Command terminated by ${signal}: ${cmd} ${args.join(' ')}`
        );
        err.exitCode = signal === 'SIGINT' ? 130 : 143;
        err.signal = signal;
        rejectPromise(err);
        return;
      }
      if (code !== 0) {
        const err = new Error(
          `[build-target] Command failed (${code ?? 1}): ${cmd} ${args.join(' ')}`
        );
        err.exitCode = code ?? 1;
        rejectPromise(err);
        return;
      }
      resolvePromise();
    });
  });

const terminateActiveChild = (signal) => {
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
    '治愈系全景像素小镇漫游、29款自研福瑞像素小游戏、空洞肉鸽地牢与六大规则怪谈推理副本。';
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`[build-target] Rewrote pure-game manifest: ${path.relative(clientDir, manifestPath)}`);
};

const staticDataScript = path.join(__dirname, 'build-static-data.mjs');
const tscBin = path.join(clientDir, 'node_modules', 'typescript', 'bin', 'tsc');
const viteBin = path.join(clientDir, 'node_modules', 'vite', 'bin', 'vite.js');

let cleanedUp = false;
let needsSignalCleanup = false;

const cleanupStaticData = ({ rethrow = true } = {}) => {
  if (cleanedUp) return;
  cleanedUp = true;
  try {
    const res = spawnSync(process.execPath, [staticDataScript, '--clean'], {
      cwd: clientDir,
      env,
      stdio: 'inherit',
      shell: false,
    });
    if (res.error) {
      throw res.error;
    }
    if (res.status !== 0) {
      const err = new Error(
        `[build-target] Command failed (${res.status ?? 1}): node ${staticDataScript} --clean`
      );
      err.exitCode = res.status ?? 1;
      throw err;
    }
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

const handleSignal = async (signal) => {
  if (terminating) return;
  terminating = true;
  console.warn(`\n[build-target] Received ${signal}; cleaning up temporary static files...`);
  await terminateActiveChild(signal);
  if (needsSignalCleanup) {
    cleanupStaticData({ rethrow: false });
  }
  process.exit(signal === 'SIGINT' ? 130 : 143);
};

process.once('SIGINT', () => {
  void handleSignal('SIGINT');
});
process.once('SIGTERM', () => {
  void handleSignal('SIGTERM');
});

const needsStaticStudyData =
  target === 'mobile-study' || (target === 'web' && env.VITE_STATIC_MODE === 'true');

try {
  if (needsStaticStudyData) {
    let buildErr = null;
    needsSignalCleanup = true;
    const staticBuildArgs = [staticDataScript, '--build'];
    if (target === 'mobile-study' || process.argv.includes('--include-uploads')) {
      staticBuildArgs.push('--include-uploads');
    }
    try {
      await run(process.execPath, staticBuildArgs);
      await run(process.execPath, [tscBin, '-b']);
      await run(process.execPath, [viteBin, 'build']);
    } catch (err) {
      buildErr = err;
    } finally {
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
  } else {
    // Ensure stale mobile-study/github static-data or uploads never leak into steam/mobile-game/web
    await run(process.execPath, [staticDataScript, '--clean']);
    await run(process.execPath, [tscBin, '-b']);
    await run(process.execPath, [viteBin, 'build']);
    rewritePureGameManifest(target);
  }
  if (!terminating) {
    console.log(`[build-target] Target "${target}" built successfully.`);
  }
} catch (err) {
  if (!terminating) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(typeof err?.exitCode === 'number' ? err.exitCode : 1);
  }
}
