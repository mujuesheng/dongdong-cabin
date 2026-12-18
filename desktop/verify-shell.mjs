import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const distSteamDir = path.join(repoRoot, 'client', 'dist-steam');
const indexHtmlPath = path.join(distSteamDir, 'index.html');
const preloadPath = path.join(__dirname, 'preload.cjs');
const mainPath = path.join(__dirname, 'main.cjs');
const steamBridgePath = path.join(repoRoot, 'client', 'src', 'lib', 'steamBridge.ts');
const iconPath = path.join(repoRoot, 'client', 'public', 'icons', 'icon-512.png');

const checks = [];
function pass(label, detail) {
  checks.push({ ok: true, label, detail });
}
function fail(label, detail) {
  checks.push({ ok: false, label, detail });
}

// 1. Node syntax validation on main.cjs & preload.cjs
for (const file of [mainPath, preloadPath]) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
    pass(`Syntax check (${path.basename(file)})`, 'OK');
  } catch (err) {
    fail(`Syntax check (${path.basename(file)})`, String(err));
  }
}

// 2. Icon asset existence
if (fs.existsSync(iconPath)) {
  pass('App Icon (icon-512.png)', `${fs.statSync(iconPath).size} B`);
} else {
  fail('App Icon (icon-512.png)', 'Missing client/public/icons/icon-512.png');
}

// 3. Preload <-> steamBridge.ts API parity check
const preloadSrc = fs.readFileSync(preloadPath, 'utf8');
const bridgeSrc = fs.readFileSync(steamBridgePath, 'utf8');
const requiredBridgeMethods = [
  'quit',
  'toggleFullscreen',
  'isFullscreen',
  'isFullscreenSync',
  'getStatus',
  'getStatusSync',
  'unlockAchievement',
  'setRichPresence',
  'cloudSave',
  'cloudLoad',
  'onFullscreenChange',
  'onPrepareQuit',
  'notifyQuitReady',
];
const missingInPreload = requiredBridgeMethods.filter(
  (m) => !new RegExp(`\\b${m}\\s*:`).test(preloadSrc)
);
const missingInBridge = requiredBridgeMethods.filter(
  (m) => !new RegExp(`\\b${m}\\??\\s*:`).test(bridgeSrc)
);
if (missingInPreload.length === 0 && missingInBridge.length === 0) {
  pass('IPC Bridge API Parity', `${requiredBridgeMethods.length}/${requiredBridgeMethods.length} methods matched`);
} else {
  fail(
    'IPC Bridge API Parity',
    `missingInPreload=[${missingInPreload.join(',')}] missingInBridge=[${missingInBridge.join(',')}]`
  );
}

// 4. Offline dist-steam bundle verification (relative ./ paths & all referenced assets exist)
if (!fs.existsSync(indexHtmlPath)) {
  fail('Steam Offline Bundle', 'client/dist-steam/index.html missing — run npm --prefix client run build:steam first');
} else {
  const html = fs.readFileSync(indexHtmlPath, 'utf8');
  const absAssetRefs = [...html.matchAll(/(?:src|href)=["'](\/assets\/[^"']+)["']/g)].map((m) => m[1]);
  const relAssetRefs = [...html.matchAll(/(?:src|href)=["'](\.\/[^"']+)["']/g)].map((m) => m[1]);
  const missingRel = relAssetRefs.filter((rel) => !fs.existsSync(path.join(distSteamDir, rel.slice(2))));
  const externalScripts = [...html.matchAll(/<script[^>]+src=["'](https?:\/\/[^"']+)["']/gi)].map((m) => m[1]);
  const portraitsDir = path.join(distSteamDir, 'portraits', 'hd');
  const portraitCount = fs.existsSync(portraitsDir)
    ? fs.readdirSync(portraitsDir).filter((f) => f.endsWith('.webp')).length
    : 0;

  if (absAssetRefs.length === 0 && missingRel.length === 0 && externalScripts.length === 0) {
    pass(
      'Steam Offline Bundle (file:// safe)',
      `${relAssetRefs.length} relative refs verified, 0 CDN scripts, ${portraitCount} HD portraits bundled`
    );
  } else {
    fail(
      'Steam Offline Bundle (file:// safe)',
      `absRefs=${absAssetRefs.length}, missingRel=[${missingRel.join(',')}], externalScripts=${externalScripts.length}`
    );
  }
}

let allOk = true;
for (const c of checks) {
  console.log(`${c.ok ? '[PASS]' : '[FAIL]'} ${c.label}: ${c.detail}`);
  if (!c.ok) allOk = false;
}
process.exit(allOk ? 0 : 1);
