#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import {
  closeSync,
  existsSync,
  lstatSync,
  openSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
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

const resolveTargetOutDir = (targetName) => {
  if (targetName === 'steam') return path.join(clientDir, 'dist-steam');
  if (targetName === 'mobile-game') return path.join(clientDir, 'dist-mobile-game');
  if (targetName === 'mobile-study') return path.join(clientDir, 'dist-mobile-study');
  return path.join(clientDir, env.VITE_STATIC_MODE === 'true' ? 'dist-static' : 'dist');
};

const pruneDevOnlyDistFiles = (targetName) => {
  const outDir = resolveTargetOutDir(targetName);
  const devOnlyRelPaths = [
    path.join('bgm', 'SUNO_PROMPTS_24_BIOMES.md'),
    path.join('audio', 'bard', 'CREDITS.md'),
    path.join('audio', 'sfx', 'weapons', 'CREDITS.md'),
  ];
  for (const relPath of devOnlyRelPaths) {
    const filePath = path.join(outDir, relPath);
    if (!existsSync(filePath)) continue;
    try {
      unlinkSync(filePath);
      console.log(
        `[build-target] Removed dev-only doc from dist: ${path.relative(clientDir, filePath)}`
      );
    } catch (err) {
      if (!err || err.code !== 'ENOENT') {
        throw err;
      }
    }
  }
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
    '治愈系全景像素小镇漫游、25款自研福瑞像素小游戏、空洞肉鸽地牢与六大规则怪谈推理副本。';
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`[build-target] Rewrote pure-game manifest: ${path.relative(clientDir, manifestPath)}`);
};

const staticDataScript = path.join(__dirname, 'build-static-data.mjs');
const tscBin = path.join(clientDir, 'node_modules', 'typescript', 'bin', 'tsc');
const viteBin = path.join(clientDir, 'node_modules', 'vite', 'bin', 'vite.js');
const STATIC_BUILD_LOCK_PATH = path.join(clientDir, '.static-build.lock');
const STATIC_BUILD_LOCK_STALE_MS = 10 * 60 * 1000;

let cleanedUp = false;
let needsSignalCleanup = false;
let lockAcquired = false;
let lockToken = '';

const isProcessAlive = (pid) => {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return Boolean(err && err.code === 'EPERM');
  }
};

const readLockInfo = (lockPath) => {
  try {
    const stat = lstatSync(lockPath);
    if (stat.isSymbolicLink() || !stat.isFile()) {
      return { pid: null, createdAt: 0, mtimeMs: 0, parsed: null, isInvalid: true };
    }
    const raw = readFileSync(lockPath, 'utf8').trim();
    let parsed = null;
    if (raw) {
      try {
        parsed = JSON.parse(raw);
      } catch {
        // Ignore unparseable/partial lock file
      }
    }
    const pid =
      parsed && Number.isInteger(parsed.pid) && parsed.pid > 0 ? parsed.pid : null;
    const createdAt =
      parsed && typeof parsed.createdAt === 'number' && Number.isFinite(parsed.createdAt)
        ? parsed.createdAt
        : stat.mtimeMs;
    return { pid, createdAt, mtimeMs: stat.mtimeMs, parsed, isInvalid: false };
  } catch {
    return null;
  }
};

const acquireStaticBuildLock = () => {
  const token = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const payload = `${JSON.stringify({
    pid: process.pid,
    script: 'build-target.mjs',
    target,
    token,
    createdAt: Date.now(),
  })}\n`;

  for (let attempt = 0; attempt < 3; attempt++) {
    let fd = null;
    try {
      fd = openSync(STATIC_BUILD_LOCK_PATH, 'wx');
    } catch (err) {
      if (!err || err.code !== 'EEXIST') {
        throw err;
      }

      const info = readLockInfo(STATIC_BUILD_LOCK_PATH);
      if (!info) {
        continue;
      }

      const now = Date.now();
      const ageMs = Math.max(0, now - Math.min(info.createdAt, info.mtimeMs));
      const isInvalid = Boolean(info.isInvalid);
      const isStaleByAge = ageMs > STATIC_BUILD_LOCK_STALE_MS;
      const isStaleByPid = info.pid !== null && !isProcessAlive(info.pid);
      const isEmptyStale = info.pid === null && now - info.mtimeMs > 5000;

      if (isInvalid || isStaleByAge || isStaleByPid || isEmptyStale) {
        const reason = isInvalid
          ? 'symlinked/invalid lockfile'
          : isStaleByPid
            ? `dead PID ${info.pid}`
            : isStaleByAge
              ? `stale lock age (${Math.round(ageMs / 1000)}s > ${STATIC_BUILD_LOCK_STALE_MS / 1000}s)`
              : 'empty stale lockfile';
        console.warn(
          `[build-target] Removing stale static build lock (${reason}): ${STATIC_BUILD_LOCK_PATH}`
        );
        try {
          unlinkSync(STATIC_BUILD_LOCK_PATH);
        } catch (unlinkErr) {
          if (!unlinkErr || unlinkErr.code !== 'ENOENT') {
            throw unlinkErr;
          }
        }
        continue;
      }

      const holderDesc = info.pid ? `PID ${info.pid}` : 'another process';
      const holderScript =
        info.parsed && typeof info.parsed.script === 'string' ? ` (${info.parsed.script})` : '';
      const lockErr = new Error(
        `[build-target] Another static build is currently running (${holderDesc}${holderScript}) and holds ${STATIC_BUILD_LOCK_PATH}. Wait for it to finish or remove the lockfile if it is stuck.`
      );
      lockErr.exitCode = 1;
      throw lockErr;
    }

    try {
      writeFileSync(fd, payload, 'utf8');
      closeSync(fd);
      fd = null;
      lockAcquired = true;
      lockToken = token;
      return;
    } catch (writeErr) {
      if (fd !== null) {
        try {
          closeSync(fd);
        } catch {
          // Ignore close error
        }
      }
      try {
        unlinkSync(STATIC_BUILD_LOCK_PATH);
      } catch {
        // Ignore unlink error
      }
      throw writeErr;
    }
  }

  const lockErr = new Error(
    `[build-target] Failed to acquire static build lock after retries: ${STATIC_BUILD_LOCK_PATH}`
  );
  lockErr.exitCode = 1;
  throw lockErr;
};

const releaseStaticBuildLock = () => {
  if (!lockAcquired) return;
  lockAcquired = false;
  try {
    const info = readLockInfo(STATIC_BUILD_LOCK_PATH);
    if (Boolean(info && info.parsed && lockToken && info.parsed.token === lockToken)) {
      unlinkSync(STATIC_BUILD_LOCK_PATH);
    }
  } catch (err) {
    if (err && err.code !== 'ENOENT') {
      console.warn(
        '[build-target] Failed to remove static build lock:',
        err instanceof Error ? err.message : err
      );
    }
  }
};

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
  releaseStaticBuildLock();
  process.exit(signal === 'SIGINT' ? 130 : 143);
};

process.on('SIGINT', () => {
  void handleSignal('SIGINT');
});
process.on('SIGTERM', () => {
  void handleSignal('SIGTERM');
});

const needsStaticStudyData = target === 'mobile-study' || target === 'web';

try {
  acquireStaticBuildLock();
  let buildErr = null;
  try {
    if (needsStaticStudyData) {
      needsSignalCleanup = true;
      const staticBuildArgs = [staticDataScript, '--build'];
      if (target === 'mobile-study' || process.argv.includes('--include-uploads')) {
        staticBuildArgs.push('--include-uploads');
      }
      await run(process.execPath, staticBuildArgs);
      await run(process.execPath, [tscBin, '-b']);
      await run(process.execPath, [viteBin, 'build']);
      pruneDevOnlyDistFiles(target);
    } else {
      // Ensure stale mobile-study/github/web static-data or uploads never leak into steam/mobile-game
      await run(process.execPath, [staticDataScript, '--clean']);
      await run(process.execPath, [tscBin, '-b']);
      await run(process.execPath, [viteBin, 'build']);
      pruneDevOnlyDistFiles(target);
      rewritePureGameManifest(target);
    }
  } catch (err) {
    buildErr = err;
  } finally {
    if (!terminating) {
      if (needsStaticStudyData) {
        try {
          cleanupStaticData({ rethrow: true });
        } catch (cleanErr) {
          if (!buildErr) {
            buildErr = cleanErr;
          }
        }
      }
      releaseStaticBuildLock();
    }
  }
  if (buildErr) {
    throw buildErr;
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
