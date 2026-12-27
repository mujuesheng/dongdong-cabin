#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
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

const staticDataScript = path.join(__dirname, 'build-static-data.mjs');

try {
  if (target === 'mobile-study') {
    let buildErr = null;
    try {
      run('node', [staticDataScript, '--build', '--include-uploads']);
      run('npx', ['tsc', '-b']);
      run('npx', ['vite', 'build']);
    } catch (err) {
      buildErr = err;
    } finally {
      try {
        run('node', [staticDataScript, '--clean']);
      } catch (cleanErr) {
        console.error(
          '[build-target] Cleanup failed:',
          cleanErr instanceof Error ? cleanErr.message : cleanErr
        );
        if (!buildErr) {
          buildErr = cleanErr;
        }
      }
    }
    if (buildErr) {
      throw buildErr;
    }
  } else {
    run('npx', ['tsc', '-b']);
    run('npx', ['vite', 'build']);
  }
  console.log(`[build-target] Target "${target}" built successfully.`);
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(typeof err?.exitCode === 'number' ? err.exitCode : 1);
}
