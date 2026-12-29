// ============================================================================
// Multi-Target Edition & Feature Matrix
// Single codebase powering 4 distinct distribution targets:
//   • web          — 《东东的小屋》 Personal Web Portal (Study + Notes + Games)
//   • steam        — 《福瑞小镇》 Steam Commercial Desktop Edition (Electron)
//   • mobile-game  — 《福瑞小镇》 Mobile Pure-Game APK (Touch-First)
//   • mobile-study — 《东东的小屋 · 学习版》 Mobile Study + World APK
// ============================================================================

export type AppTarget = 'web' | 'steam' | 'mobile-game' | 'mobile-study';

const VALID_TARGETS: ReadonlySet<string> = new Set<AppTarget>([
  'web',
  'steam',
  'mobile-game',
  'mobile-study',
]);

const PREVIEW_TARGET_KEY = 'furry_town_preview_target_v1';

function resolveAppTarget(): AppTarget {
  const buildEnv = String(import.meta.env.VITE_APP_TARGET ?? '').trim().toLowerCase();
  let buildTarget: AppTarget = VALID_TARGETS.has(buildEnv) ? (buildEnv as AppTarget) : 'web';

  if (typeof window !== 'undefined') {
    if (buildTarget === 'web') {
      const cap = (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
      if (cap?.isNativePlatform?.()) {
        buildTarget = 'mobile-study';
      }
    }

    // Allow instant runtime target preview via ?target=steam|mobile-game|mobile-study|web
    // Guarded to dev builds or personal web portal so commercial production builds stay locked
    if (import.meta.env.DEV || buildTarget === 'web') {
      try {
        const params = new URLSearchParams(window.location.search);
        const q = params.get('target')?.trim().toLowerCase();
        if (q && VALID_TARGETS.has(q)) {
          try {
            if (q === buildTarget) {
              window.sessionStorage.removeItem(PREVIEW_TARGET_KEY);
            } else {
              window.sessionStorage.setItem(PREVIEW_TARGET_KEY, q);
            }
          } catch {
            // Ignore storage access errors in restricted contexts
          }
          return q as AppTarget;
        }
        const saved = window.sessionStorage.getItem(PREVIEW_TARGET_KEY);
        if (saved && VALID_TARGETS.has(saved)) {
          return saved as AppTarget;
        }
      } catch {
        // Ignore storage access errors in restricted contexts
      }
    }
  }

  return buildTarget;
}

export interface EditionCapabilities {
  readonly target: AppTarget;
  readonly isWeb: boolean;
  readonly isSteam: boolean;
  readonly isMobile: boolean;
  readonly isMobileGame: boolean;
  readonly isMobileStudy: boolean;
  /** Pure commercial game edition (Steam + Mobile Game) — zero personal blog/study/admin */
  readonly isPureGame: boolean;
  /** Personal notes, course resources, CS/Math quiz & study academy */
  readonly hasStudyFeatures: boolean;
  /** Personal site admin dashboard (/admin) */
  readonly hasAdminFeatures: boolean;
  /** Allow streaming external remote audio (disabled in Steam & Mobile for 100% offline reliability) */
  readonly allowExternalAudio: boolean;
  /** Show commercial animated Title Screen on boot */
  readonly showTitleScreen: boolean;
  /** Show quit-game action (Electron desktop shell) */
  readonly canQuitDesktopApp: boolean;
  /** Primary display brand title */
  readonly appTitle: string;
  /** English subtitle */
  readonly appEnTitle: string;
  /** Browser/window document title */
  readonly documentTitle: string;
  /** Version label shown on title screen */
  readonly versionLabel: string;
}

const resolvedTarget = resolveAppTarget();
const isPureGame = resolvedTarget === 'steam' || resolvedTarget === 'mobile-game';
const isSteam = resolvedTarget === 'steam';
const isMobileGame = resolvedTarget === 'mobile-game';
const isMobileStudy = resolvedTarget === 'mobile-study';
const isMobile = isMobileGame || isMobileStudy;

export const EDITION: EditionCapabilities = Object.freeze({
  target: resolvedTarget,
  isWeb: resolvedTarget === 'web',
  isSteam,
  isMobile,
  isMobileGame,
  isMobileStudy,
  isPureGame,
  hasStudyFeatures: !isPureGame,
  hasAdminFeatures: resolvedTarget === 'web',
  allowExternalAudio: resolvedTarget === 'web',
  showTitleScreen: isPureGame,
  canQuitDesktopApp: isSteam,
  appTitle: isPureGame ? '福瑞小镇' : '东东的小屋',
  appEnTitle: isPureGame ? 'FURRY TOWN' : 'DONGDONG CABIN',
  documentTitle: isSteam
    ? '福瑞小镇 · Furry Town'
    : isMobileGame
    ? '福瑞小镇'
    : isMobileStudy
    ? '东东的小屋 · 学习版'
    : '东东的小屋',
  versionLabel: isSteam
    ? 'Steam v1.0'
    : isMobileGame
    ? 'Mobile Edition v0.9'
    : isMobileStudy
    ? 'Study Edition v0.9'
    : 'Web Edition',
});

/** Sync browser/window document title & root dataset attribute for per-edition CSS hooks */
export function applyEditionDocumentMeta(): void {
  if (typeof document === 'undefined') return;
  document.title = EDITION.documentTitle;
  document.documentElement.dataset.appTarget = EDITION.target;
  document.documentElement.dataset.pureGame = EDITION.isPureGame ? 'true' : 'false';
  if (EDITION.isPureGame) {
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute(
        'content',
        '福瑞小镇（Furry Town）——像素治愈小镇、动作肉鸽与规则怪谈单机冒险游戏。'
      );
  }
}

/** Graceful desktop quit helper (works in Electron preload bridge or closes window) */
export function requestDesktopAppQuit(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as Window & {
    electronAPI?: { quitApp?: () => void };
    furryTownDesktop?: { quit?: () => void };
  };
  if (typeof win.furryTownDesktop?.quit === 'function') {
    win.furryTownDesktop.quit();
    return true;
  }
  if (typeof win.electronAPI?.quitApp === 'function') {
    win.electronAPI.quitApp();
    return true;
  }
  return false;
}
