#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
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
  const res = spawnSync(cmd, args, {
    cwd: clientDir,
    env,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
};

run('npx', ['tsc', '-b']);
run('npx', ['vite', 'build']);
console.log(`[build-target] Target "${target}" built successfully.`);
