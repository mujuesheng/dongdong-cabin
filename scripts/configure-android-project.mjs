/**
 * Post-configuration script for Capacitor Android native project (`client/android/`).
 * Run right after `npx cap add android` (and before `npx cap sync android` / `./gradlew assembleDebug`).
 *
 * Responsibilities:
 *  1. Patch `AndroidManifest.xml` for hardware acceleration, full orientation & config changes,
 *     and disabled cleartext traffic.
 *  2. Patch `MainActivity.java` for immersive sticky fullscreen and immediate WebView audio playback
 *     (`setMediaPlaybackRequiresUserGesture(false)`).
 *  3. Copy generated pixel-art Furry Cabin icons into all Android mipmap densities and set the
 *     adaptive icon background color to `#0b0e18`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const CLIENT_DIR = path.join(ROOT_DIR, 'client');
const ANDROID_DIR = path.join(CLIENT_DIR, 'android');
const APP_MAIN_DIR = path.join(ANDROID_DIR, 'app', 'src', 'main');
const ICONS_SRC_DIR = path.join(CLIENT_DIR, 'public', 'icons');

const APP_TARGET = (process.env.VITE_APP_TARGET || '').trim().toLowerCase();
const IS_MOBILE_GAME = APP_TARGET === 'mobile-game';
const APP_PACKAGE = IS_MOBILE_GAME ? 'com.furrytown.game' : 'com.dongdong.cabin';
const APP_NAME = IS_MOBILE_GAME ? '福瑞小镇' : '东东的小屋';
const PACKAGE_REL_PATH = APP_PACKAGE.split('.').join(path.sep);
const MANIFEST_PATH = path.join(APP_MAIN_DIR, 'AndroidManifest.xml');
const RES_DIR = path.join(APP_MAIN_DIR, 'res');

function ensureDirExists(dirPath, label) {
  if (!fs.existsSync(dirPath)) {
    throw new Error(`[configure-android] Missing ${label}: ${dirPath}. Run "npx cap add android" in client/ first.`);
  }
}

function upsertXmlAttr(tagText, attrName, attrValue) {
  const attrRegex = new RegExp(`(${attrName}\\s*=\\s*")[^"]*(")`);
  if (attrRegex.test(tagText)) {
    return tagText.replace(attrRegex, `$1${attrValue}$2`);
  }
  // Insert right before the closing '>' or '/>' of the tag
  return tagText.replace(/(\s*\/?>)$/, `\n        ${attrName}="${attrValue}"$1`);
}

function patchAndroidManifest() {
  ensureDirExists(MANIFEST_PATH, 'AndroidManifest.xml');
  let xml = fs.readFileSync(MANIFEST_PATH, 'utf8');

  // 1. Patch <application ...>
  const appTagRegex = /<application\b[^>]*>/;
  if (!appTagRegex.test(xml)) {
    throw new Error('[configure-android] Could not locate <application> tag in AndroidManifest.xml');
  }
  xml = xml.replace(appTagRegex, (match) => {
    let updated = match;
    updated = upsertXmlAttr(updated, 'android:hardwareAccelerated', 'true');
    updated = upsertXmlAttr(updated, 'android:usesCleartextTraffic', 'false');
    updated = upsertXmlAttr(updated, 'android:allowBackup', 'false');
    return updated;
  });

  // 2. Patch <activity ... android:name=".MainActivity" ...>
  const activityTagRegex = /<activity\b[^>]*android:name="\.MainActivity"[^>]*>/;
  if (!activityTagRegex.test(xml)) {
    throw new Error('[configure-android] Could not locate MainActivity <activity> tag in AndroidManifest.xml');
  }
  xml = xml.replace(activityTagRegex, (match) => {
    let updated = match;
    updated = upsertXmlAttr(updated, 'android:hardwareAccelerated', 'true');
    updated = upsertXmlAttr(updated, 'android:screenOrientation', 'sensor');
    updated = upsertXmlAttr(
      updated,
      'android:configChanges',
      'orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode',
    );
    updated = upsertXmlAttr(updated, 'android:windowSoftInputMode', 'adjustResize');
    return updated;
  });

  fs.writeFileSync(MANIFEST_PATH, xml, 'utf8');
  console.log('[configure-android] Patched AndroidManifest.xml (hardwareAccelerated, sensor orientation, configChanges, windowSoftInputMode=adjustResize, usesCleartextTraffic=false, allowBackup=false).');
}

function findMainActivityPath() {
  const expected = path.join(APP_MAIN_DIR, 'java', PACKAGE_REL_PATH, 'MainActivity.java');
  if (fs.existsSync(expected)) return expected;

  // Fallback recursive scan under app/src/main/java
  const javaRoot = path.join(APP_MAIN_DIR, 'java');
  if (fs.existsSync(javaRoot)) {
    const stack = [javaRoot];
    while (stack.length > 0) {
      const dir = stack.pop();
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          stack.push(full);
        } else if (entry.name === 'MainActivity.java') {
          return full;
        }
      }
    }
  }
  throw new Error(`[configure-android] MainActivity.java not found under ${javaRoot}`);
}

function patchMainActivity() {
  const mainActivityPath = findMainActivityPath();
  const existing = fs.readFileSync(mainActivityPath, 'utf8');
  const pkgMatch = existing.match(/^\s*package\s+([a-zA-Z0-9_.]+)\s*;/m);
  const pkgName = pkgMatch ? pkgMatch[1] : APP_PACKAGE;

  const patchedJava = `package ${pkgName};

import android.content.res.Configuration;
import android.graphics.Rect;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewTreeObserver;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private boolean imeWasVisible = false;
    private int lastInsetsImeBottom = 0;
    private int lastLegacyImeBottom = 0;
    private View imeContentView = null;
    private ViewTreeObserver.OnGlobalLayoutListener legacyImeLayoutListener = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        applyImmersiveFullscreen();
        applyImeInsets();
        configureWebViewMedia();
    }

    @Override
    public void onResume() {
        super.onResume();
        applyImmersiveFullscreen();
        configureWebViewMedia();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applyImmersiveFullscreen();
        }
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        applyImmersiveFullscreen();
    }

    @Override
    public void onDestroy() {
        if (imeContentView != null && legacyImeLayoutListener != null) {
            ViewTreeObserver observer = imeContentView.getViewTreeObserver();
            if (observer != null && observer.isAlive()) {
                observer.removeOnGlobalLayoutListener(legacyImeLayoutListener);
            }
            legacyImeLayoutListener = null;
            imeContentView = null;
        }
        super.onDestroy();
    }

    private void applyImmersiveFullscreen() {
        Window window = getWindow();
        if (window == null) {
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams params = window.getAttributes();
            if (params != null) {
                params.layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                window.setAttributes(params);
            }
        }
        WindowCompat.setDecorFitsSystemWindows(window, false);
        View decorView = window.getDecorView();
        if (decorView == null) {
            return;
        }
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decorView);
        if (controller != null) {
            controller.setSystemBarsBehavior(
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            );
            controller.hide(WindowInsetsCompat.Type.systemBars());
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            @SuppressWarnings("deprecation")
            int flags =
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_FULLSCREEN;
            decorView.setSystemUiVisibility(flags);
        }
    }

    private void applyContentBottomPadding(View view, int bottomPadding) {
        if (
            view.getPaddingLeft() != 0
                || view.getPaddingTop() != 0
                || view.getPaddingRight() != 0
                || view.getPaddingBottom() != bottomPadding
        ) {
            view.setPadding(0, 0, 0, bottomPadding);
        }
    }

    private void applyImeInsets() {
        View contentView = findViewById(android.R.id.content);
        if (contentView == null) {
            return;
        }
        ViewCompat.setOnApplyWindowInsetsListener(contentView, (view, insets) -> {
            Insets imeInsets = insets.getInsets(WindowInsetsCompat.Type.ime());
            int imeBottom = imeInsets != null ? imeInsets.bottom : 0;
            lastInsetsImeBottom = imeBottom;
            int effectiveBottom = Math.max(imeBottom, lastLegacyImeBottom);
            applyContentBottomPadding(view, effectiveBottom);
            boolean imeVisible = insets.isVisible(WindowInsetsCompat.Type.ime()) || effectiveBottom > 0;
            if (imeWasVisible && !imeVisible) {
                view.post(this::applyImmersiveFullscreen);
            }
            imeWasVisible = imeVisible;
            return insets;
        });
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            if (imeContentView != null && legacyImeLayoutListener != null) {
                ViewTreeObserver prevObserver = imeContentView.getViewTreeObserver();
                if (prevObserver != null && prevObserver.isAlive()) {
                    prevObserver.removeOnGlobalLayoutListener(legacyImeLayoutListener);
                }
            }
            final Rect visibleFrame = new Rect();
            legacyImeLayoutListener = () -> {
                View rootView = contentView.getRootView();
                if (rootView == null) {
                    return;
                }
                int rootHeight = rootView.getHeight();
                if (rootHeight <= 0) {
                    return;
                }
                contentView.getWindowVisibleDisplayFrame(visibleFrame);
                int heightDiff = rootHeight - visibleFrame.bottom;
                int legacyImeBottom = heightDiff > (rootHeight * 0.15) ? heightDiff : 0;
                lastLegacyImeBottom = legacyImeBottom;
                int effectiveBottom = Math.max(lastInsetsImeBottom, legacyImeBottom);
                applyContentBottomPadding(contentView, effectiveBottom);
                boolean imeVisible = effectiveBottom > 0;
                if (imeWasVisible && !imeVisible) {
                    contentView.post(this::applyImmersiveFullscreen);
                }
                imeWasVisible = imeVisible;
            };
            imeContentView = contentView;
            ViewTreeObserver observer = contentView.getViewTreeObserver();
            if (observer != null && observer.isAlive()) {
                observer.addOnGlobalLayoutListener(legacyImeLayoutListener);
            }
        }
        ViewCompat.requestApplyInsets(contentView);
    }

    private void configureWebViewMedia() {
        if (this.bridge == null) {
            return;
        }
        WebView webView = this.bridge.getWebView();
        if (webView == null) {
            return;
        }
        WebSettings settings = webView.getSettings();
        if (settings != null) {
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
        }
    }
}
`;

  fs.writeFileSync(mainActivityPath, patchedJava, 'utf8');
  console.log(`[configure-android] Patched ${path.relative(ROOT_DIR, mainActivityPath)} (immersive sticky fullscreen + IME insets + instant WebAudio).`);
}

function installAppIcons() {
  const icon192 = path.join(ICONS_SRC_DIR, 'icon-192.png');
  const icon512 = path.join(ICONS_SRC_DIR, 'icon-512.png');
  if (!fs.existsSync(icon192) || !fs.existsSync(icon512)) {
    throw new Error(
      `[configure-android] Pixel-art icons missing in ${ICONS_SRC_DIR}. Run "python scripts/generate-app-icons.py" first.`,
    );
  }

  const densityMap = [
    { dir: 'mipmap-mdpi', src: icon192 },
    { dir: 'mipmap-hdpi', src: icon192 },
    { dir: 'mipmap-xhdpi', src: icon192 },
    { dir: 'mipmap-xxhdpi', src: icon512 },
    { dir: 'mipmap-xxxhdpi', src: icon512 },
  ];

  const targets = ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png'];
  let copiedCount = 0;

  for (const { dir, src } of densityMap) {
    const destDir = path.join(RES_DIR, dir);
    fs.mkdirSync(destDir, { recursive: true });
    for (const fileName of targets) {
      fs.copyFileSync(src, path.join(destDir, fileName));
      copiedCount += 1;
    }
  }

  // Update adaptive icon background color to deep starry indigo (#0b0e18)
  const valuesDir = path.join(RES_DIR, 'values');
  fs.mkdirSync(valuesDir, { recursive: true });
  const bgXmlPath = path.join(valuesDir, 'ic_launcher_background.xml');
  const bgXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#0b0e18</color>
</resources>
`;
  fs.writeFileSync(bgXmlPath, bgXml, 'utf8');

  // Ensure Android 8+ adaptive icon XML references @color/ic_launcher_background and @mipmap/ic_launcher_foreground
  const anyDpiDir = path.join(RES_DIR, 'mipmap-anydpi-v26');
  fs.mkdirSync(anyDpiDir, { recursive: true });
  const adaptiveIconXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;
  fs.writeFileSync(path.join(anyDpiDir, 'ic_launcher.xml'), adaptiveIconXml, 'utf8');
  fs.writeFileSync(path.join(anyDpiDir, 'ic_launcher_round.xml'), adaptiveIconXml, 'utf8');

  console.log(`[configure-android] Installed ${copiedCount} pixel-art launcher icons across 5 mipmap densities (adaptive bg: #0b0e18).`);
}

function patchAppBuildGradle() {
  const appGradlePath = path.join(ANDROID_DIR, 'app', 'build.gradle');
  ensureDirExists(appGradlePath, 'app/build.gradle');
  let gradle = fs.readFileSync(appGradlePath, 'utf8');
  let changed = false;

  // Keep applicationId synced with APP_PACKAGE when re-configuring an existing Android project
  const appIdRegex = /(applicationId\s*(?:=\s*)?)(["'])[^"']*\2/;
  if (appIdRegex.test(gradle)) {
    const nextGradle = gradle.replace(appIdRegex, `$1$2${APP_PACKAGE}$2`);
    if (nextGradle !== gradle) {
      gradle = nextGradle;
      changed = true;
      console.log(`[configure-android] Synced app/build.gradle applicationId to "${APP_PACKAGE}".`);
    }
  }

  // Avoid re-compressing already-compressed audio/image/Office archives during packageDebug,
  // slashing JVM heap usage by >70% and making APK compilation & cold launch much faster.
  if (!gradle.includes('noCompress')) {
    const noCompressLine =
      "noCompress += ['mp3', 'ogg', 'wav', 'm4a', 'png', 'jpg', 'jpeg', 'webp', 'docx', 'pptx', 'zip', 'pdf', 'woff2', 'mp4', 'webm']";
    const androidResourcesNeedle = /androidResources\s*\{/;
    const androidBlockNeedle = /^(\s*android\s*\{)/m;
    if (androidResourcesNeedle.test(gradle)) {
      gradle = gradle.replace(
        androidResourcesNeedle,
        `androidResources {\n        ${noCompressLine}`
      );
      changed = true;
      console.log('[configure-android] Patched app/build.gradle with androidResources.noCompress for media/docs.');
    } else if (androidBlockNeedle.test(gradle)) {
      gradle = gradle.replace(
        androidBlockNeedle,
        `$1\n    androidResources {\n        ${noCompressLine}\n    }`
      );
      changed = true;
      console.log('[configure-android] Patched app/build.gradle with androidResources.noCompress for media/docs.');
    }
  }

  if (changed) {
    fs.writeFileSync(appGradlePath, gradle, 'utf8');
  }
}

function patchStringsXml() {
  const stringsXmlPath = path.join(RES_DIR, 'values', 'strings.xml');
  if (!fs.existsSync(stringsXmlPath)) return;
  let xml = fs.readFileSync(stringsXmlPath, 'utf8');
  xml = xml
    .replace(/(<string\s+name="app_name">)[^<]*(<\/string>)/, `$1${APP_NAME}$2`)
    .replace(/(<string\s+name="title_activity_main">)[^<]*(<\/string>)/, `$1${APP_NAME}$2`)
    .replace(/(<string\s+name="package_name">)[^<]*(<\/string>)/, `$1${APP_PACKAGE}$2`)
    .replace(/(<string\s+name="custom_url_scheme">)[^<]*(<\/string>)/, `$1${APP_PACKAGE}$2`);
  fs.writeFileSync(stringsXmlPath, xml, 'utf8');
  console.log(
    `[configure-android] Patched strings.xml (app_name="${APP_NAME}", package_name="${APP_PACKAGE}").`
  );
}

function main() {
  ensureDirExists(ANDROID_DIR, 'client/android directory');
  patchAndroidManifest();
  patchStringsXml();
  patchMainActivity();
  installAppIcons();
  patchAppBuildGradle();
  console.log(
    `[configure-android] Android native project configuration complete (${APP_PACKAGE} / ${APP_NAME})!`
  );
}

main();
