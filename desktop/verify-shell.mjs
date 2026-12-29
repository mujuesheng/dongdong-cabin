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
const mainSrc = fs.readFileSync(mainPath, 'utf8');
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

// 4. Exact 1:1 IPC channel parity between preload.cjs and main.cjs (plus sandbox-safe preload check)
{
  const invokeChannels = [...preloadSrc.matchAll(/ipcRenderer\.invoke\(\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
  const sendChannels = [...preloadSrc.matchAll(/ipcRenderer\.send(?:Sync)?\(\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
  const listenChannels = [...preloadSrc.matchAll(/ipcRenderer\.on\(\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);

  const missingHandlers = invokeChannels.filter(
    (ch) => !new RegExp(`ipcMain\\.handle\\(\\s*['"]${ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"]`).test(mainSrc)
  );
  const missingListeners = sendChannels.filter(
    (ch) => !new RegExp(`ipcMain\\.on\\(\\s*['"]${ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"]`).test(mainSrc)
  );
  const missingSenders = listenChannels.filter(
    (ch) => !new RegExp(`webContents\\.send\\(\\s*['"]${ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"]`).test(mainSrc)
  );
  const nonElectronRequires = [...preloadSrc.matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g)]
    .map((m) => m[1])
    .filter((mod) => mod !== 'electron');

  const totalChannels = invokeChannels.length + sendChannels.length + listenChannels.length;
  if (
    totalChannels > 0 &&
    missingHandlers.length === 0 &&
    missingListeners.length === 0 &&
    missingSenders.length === 0 &&
    nonElectronRequires.length === 0
  ) {
    pass(
      'IPC Channel Parity (preload <-> main)',
      `${totalChannels}/${totalChannels} channels synced (sandbox-safe preload)`
    );
  } else {
    fail(
      'IPC Channel Parity (preload <-> main)',
      `missingHandlers=[${missingHandlers.join(',')}] missingListeners=[${missingListeners.join(',')}] missingSenders=[${missingSenders.join(',')}] nonElectronRequires=[${nonElectronRequires.join(',')}]`
    );
  }
}

// 5. Electron security posture static audit (main.cjs)
{
  const securityRequirements = [
    ['contextIsolation: true', /contextIsolation\s*:\s*true\b/],
    ['nodeIntegration: false', /nodeIntegration\s*:\s*false\b/],
    ['sandbox: true', /sandbox\s*:\s*true\b/],
    ['setWindowOpenHandler', /\.setWindowOpenHandler\s*\(/],
    ['will-navigate', /['"]will-navigate['"]/],
    ['will-attach-webview', /['"]will-attach-webview['"]/],
  ];
  const forbiddenPatterns = [
    ['contextIsolation: false', /contextIsolation\s*:\s*false\b/],
    ['nodeIntegration: true', /nodeIntegration\s*:\s*true\b/],
    ['sandbox: false', /sandbox\s*:\s*false\b/],
    ['webSecurity: false', /webSecurity\s*:\s*false\b/],
  ];

  const missingSec = securityRequirements.filter(([, re]) => !re.test(mainSrc)).map(([name]) => name);
  const forbiddenHits = forbiddenPatterns.filter(([, re]) => re.test(mainSrc)).map(([name]) => name);

  if (missingSec.length === 0 && forbiddenHits.length === 0) {
    pass(
      'Electron Security Posture (main.cjs)',
      'contextIsolation + sandbox + !nodeIntegration + navigation/popup/webview guards'
    );
  } else {
    fail(
      'Electron Security Posture (main.cjs)',
      `missing=[${missingSec.join(',')}] forbidden=[${forbiddenHits.join(',')}]`
    );
  }
}

// 6. Window state persistence & multi-monitor clamping audit
{
  const stateRequirements = [
    ['window-state.json', /window-state\.json/],
    ["app.getPath('userData')", /app\.getPath\(\s*['"]userData['"]\s*\)/],
    ['screen.getDisplayMatching', /screen\.getDisplayMatching\s*\(/],
    ['screen.getPrimaryDisplay', /screen\.getPrimaryDisplay\s*\(/],
    ['workArea clamping', /\.workArea\b/],
    ['resize/move/close persistence', /mainWindow\.on\(\s*['"]resize['"][\s\S]*mainWindow\.on\(\s*['"]move['"][\s\S]*mainWindow\.on\(\s*['"]close['"]/],
  ];
  const missingState = stateRequirements.filter(([, re]) => !re.test(mainSrc)).map(([name]) => name);

  if (missingState.length === 0) {
    pass(
      'Window State Persistence (main.cjs)',
      'userData/window-state.json + multi-monitor workArea clamping + resize/move/close hooks'
    );
  } else {
    fail('Window State Persistence (main.cjs)', `missing=[${missingState.join(',')}]`);
  }
}

// 7. Fullscreen hotkey handling (F11 native, Alt+Enter preserved for renderer .px-modal enhancer)
{
  const inputHandlerMatch = mainSrc.match(
    /webContents\.on\(\s*['"]before-input-event['"][\s\S]*?\n\s*\}\);/
  );
  const handlerBody = inputHandlerMatch ? inputHandlerMatch[0] : '';
  const hasF11 =
    Boolean(handlerBody) &&
    /input\.key\s*===\s*['"]F11['"]/.test(handlerBody) &&
    /toggleWindowFullscreen\s*\(\s*\)/.test(handlerBody);
  const hijacksAltEnter = /input\.key\s*===\s*['"]Enter['"]/.test(handlerBody);

  if (hasF11 && !hijacksAltEnter) {
    pass(
      'Fullscreen Hotkey Handling (F11)',
      'F11 toggles native fullscreen; Alt+Enter preserved for renderer modal enhancer'
    );
  } else {
    fail(
      'Fullscreen Hotkey Handling (F11)',
      `hasF11=${hasF11}, hijacksAltEnter=${hijacksAltEnter}`
    );
  }
}

// 8. Crash & load-failure recovery audit (render-process-gone + did-fail-load)
{
  const hasRenderGone = /webContents\.on\(\s*['"]render-process-gone['"]/.test(mainSrc);
  const hasDidFailLoad = /webContents\.on\(\s*['"]did-fail-load['"]/.test(mainSrc);
  const hasRecoveryUi = /dialog\.showMessageBox\s*\(/.test(mainSrc) && /loadEntryIntoWindow\s*\(/.test(mainSrc);

  if (hasRenderGone && hasDidFailLoad && hasRecoveryUi) {
    pass(
      'Crash & Load Recovery (main.cjs)',
      'render-process-gone + did-fail-load handlers with reload/exit recovery'
    );
  } else {
    fail(
      'Crash & Load Recovery (main.cjs)',
      `render-process-gone=${hasRenderGone}, did-fail-load=${hasDidFailLoad}, recoveryUi=${hasRecoveryUi}`
    );
  }
}

// 9. Offline dist-steam bundle verification (zero broken relative paths, zero absolute /assets, zero CDN scripts/stylesheets)
if (!fs.existsSync(indexHtmlPath)) {
  fail('Steam Offline Bundle', 'client/dist-steam/index.html missing — run npm --prefix client run build:steam first');
  fail('Offline HTML CDN & file:// Hygiene', 'client/dist-steam/index.html missing');
} else {
  const html = fs.readFileSync(indexHtmlPath, 'utf8');
  const allRefs = [...html.matchAll(/\b(?:src|href)=["']([^"']+)["']/gi)].map((m) => m[1].trim());
  const absAssetRefs = allRefs.filter((ref) => ref.startsWith('/') && !ref.startsWith('//'));
  const protocolRelativeRefs = allRefs.filter((ref) => ref.startsWith('//'));
  const externalScripts = [
    ...html.matchAll(/<script\b[^>]*\bsrc=["'](https?:\/\/[^"']+|\/\/[^"']+)["']/gi),
  ].map((m) => m[1]);
  const externalStylesheetsOrLinks = [
    ...html.matchAll(/<link\b[^>]*\bhref=["'](https?:\/\/[^"']+|\/\/[^"']+)["']/gi),
  ].map((m) => m[1]);
  const externalStyleUrls = [
    ...html.matchAll(/(?:@import\s+(?:url\()?["']?|url\(\s*["']?)(https?:\/\/[^"')]+|\/\/[^"')]+)/gi),
  ].map((m) => m[1]);
  const externalBaseHref = [
    ...html.matchAll(/<base\b[^>]*\bhref=["']([^"']+)["']/gi),
  ]
    .map((m) => m[1].trim())
    .filter((href) => href.startsWith('/') || /^(?:https?:)?\/\//i.test(href));
  const relAssetRefs = allRefs.filter(
    (ref) =>
      ref.length > 0 &&
      !ref.startsWith('/') &&
      !/^(?:https?:|data:|mailto:|tel:|javascript:|#)/i.test(ref)
  );
  const nonRelativeAssetRefs = relAssetRefs.filter(
    (ref) => ref.includes('..') || !ref.startsWith('./')
  );
  const missingRel = relAssetRefs.filter((rel) => {
    const cleanRel = rel.split(/[?#]/)[0];
    const resolved = path.resolve(distSteamDir, cleanRel);
    const relFromDist = path.relative(distSteamDir, resolved);
    return (
      !relFromDist ||
      relFromDist.startsWith('..') ||
      path.isAbsolute(relFromDist) ||
      !fs.existsSync(resolved)
    );
  });
  const portraitsDir = path.join(distSteamDir, 'portraits', 'hd');
  const portraitCount = fs.existsSync(portraitsDir)
    ? fs.readdirSync(portraitsDir).filter((f) => f.endsWith('.webp')).length
    : 0;

  if (
    relAssetRefs.length > 0 &&
    absAssetRefs.length === 0 &&
    protocolRelativeRefs.length === 0 &&
    missingRel.length === 0 &&
    externalScripts.length === 0 &&
    externalStylesheetsOrLinks.length === 0
  ) {
    pass(
      'Steam Offline Bundle (file:// safe)',
      `${relAssetRefs.length} relative refs verified (0 broken), 0 root-abs refs, 0 protocol-relative refs, 0 CDN assets, ${portraitCount} HD portraits bundled`
    );
  } else {
    fail(
      'Steam Offline Bundle (file:// safe)',
      `relCount=${relAssetRefs.length}, absRefs=[${absAssetRefs.join(',')}], protocolRelativeRefs=[${protocolRelativeRefs.join(',')}], missingRel=[${missingRel.join(',')}], externalScripts=[${externalScripts.join(',')}], externalLinks=[${externalStylesheetsOrLinks.join(',')}]`
    );
  }

  // 10. Dedicated dist-steam/index.html CDN & file:// relative-asset hygiene check
  const localScriptRefs = [
    ...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi),
  ].map((m) => m[1].trim());
  const localStylesheetRefs = [
    ...html.matchAll(/<link\b[^>]*\brel=["']stylesheet["'][^>]*\bhref=["']([^"']+)["']/gi),
    ...html.matchAll(/<link\b[^>]*\bhref=["']([^"']+)["'][^>]*\brel=["']stylesheet["']/gi),
  ].map((m) => m[1].trim());

  const hasCleanLocalEntry =
    localScriptRefs.length > 0 &&
    localStylesheetRefs.length > 0 &&
    localScriptRefs.every((r) => r.startsWith('./') && !r.includes('..')) &&
    localStylesheetRefs.every((r) => r.startsWith('./') && !r.includes('..'));

  if (
    externalScripts.length === 0 &&
    externalStylesheetsOrLinks.length === 0 &&
    externalStyleUrls.length === 0 &&
    externalBaseHref.length === 0 &&
    absAssetRefs.length === 0 &&
    protocolRelativeRefs.length === 0 &&
    nonRelativeAssetRefs.length === 0 &&
    hasCleanLocalEntry
  ) {
    pass(
      'Offline HTML CDN & file:// Hygiene',
      `0 external CDN scripts/stylesheets, 0 protocol-relative refs, ${localScriptRefs.length} ./ scripts & ${localStylesheetRefs.length} ./ stylesheets verified`
    );
  } else {
    fail(
      'Offline HTML CDN & file:// Hygiene',
      `externalScripts=[${externalScripts.join(',')}], externalLinks=[${externalStylesheetsOrLinks.join(',')}], externalStyleUrls=[${externalStyleUrls.join(',')}], externalBase=[${externalBaseHref.join(',')}], protocolRelativeRefs=[${protocolRelativeRefs.join(',')}], nonRel=[${nonRelativeAssetRefs.join(',')}], hasCleanLocalEntry=${hasCleanLocalEntry}`
    );
  }
}

// 11. Steam Bridge achievement deduplication & silent offline fallback audit
{
  const hasBridgeUnlockedCache = /const\s+unlockedCache\s*=\s*new\s+Set\s*<\s*string\s*>\s*\(\s*\)/.test(
    bridgeSrc
  );
  const hasBridgeConsoleError = /\bconsole\.error\s*\(/.test(bridgeSrc);
  const hasMainAchievementCache = /const\s+unlockedAchievementCache\s*=\s*new\s+Set\s*\(\s*\)/.test(
    mainSrc
  );

  if (hasBridgeUnlockedCache && !hasBridgeConsoleError && hasMainAchievementCache) {
    pass(
      'Steam Bridge Idempotency & Offline Safety',
      'unlockedCache (renderer) + unlockedAchievementCache (main) + 0 console.error in Web mode'
    );
  } else {
    fail(
      'Steam Bridge Idempotency & Offline Safety',
      `bridgeUnlockedCache=${hasBridgeUnlockedCache}, bridgeConsoleError=${hasBridgeConsoleError}, mainAchievementCache=${hasMainAchievementCache}`
    );
  }
}

let allOk = true;
for (const c of checks) {
  console.log(`${c.ok ? '[PASS]' : '[FAIL]'} ${c.label}: ${c.detail}`);
  if (!c.ok) allOk = false;
}
process.exit(allOk ? 0 : 1);
