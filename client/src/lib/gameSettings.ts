/**
 * Unified Commercial Game Settings Store for 《福瑞小镇》 (Furry Town).
 *
 * Persisted in `localStorage` under `furry_town_settings_v1` (automatically
 * included in cross-device sync codes & Steam Cloud backups).
 */

export const GAME_SETTINGS_STORAGE_KEY = 'furry_town_settings_v1';
export const GAME_SETTINGS_CHANGED_EVENT = 'furrytown:settings-changed';

export type TypewriterSpeedMode = 'normal' | 'fast' | 'instant';
export type InputPromptMode = 'auto' | 'keyboard' | 'xbox' | 'playstation' | 'switch';
export type EffectiveInputPromptStyle = 'keyboard' | 'xbox' | 'playstation' | 'switch';

export interface GameSettings {
  weatherParticlesEnabled: boolean;
  screenShakeEnabled: boolean;
  showFpsCounter: boolean;
  typewriterSpeed: TypewriterSpeedMode;
  inputPromptMode: InputPromptMode;
  autoRealTimeSky: boolean;
}

export function resolveEffectiveInputPromptStyle(
  settings: Pick<GameSettings, 'inputPromptMode'>,
  gamepadConnected: boolean,
  gamepadFamily?: string,
): EffectiveInputPromptStyle {
  if (!settings || typeof settings !== 'object') {
    return 'keyboard';
  }
  const mode = settings.inputPromptMode as string;
  if (
    mode === 'keyboard' ||
    mode === 'xbox' ||
    mode === 'playstation' ||
    mode === 'switch'
  ) {
    return mode;
  }
  if (!gamepadConnected) {
    return 'keyboard';
  }
  const family = (gamepadFamily ?? '').toLowerCase();
  if (family === 'playstation' || family === 'ps') {
    return 'playstation';
  }
  if (family === 'switch' || family === 'nintendo') {
    return 'switch';
  }
  return 'xbox';
}

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  weatherParticlesEnabled: true,
  screenShakeEnabled: true,
  showFpsCounter: false,
  typewriterSpeed: 'normal',
  inputPromptMode: 'auto',
  autoRealTimeSky: false,
};

let cachedSettingsRaw: string | null | undefined = undefined;
let cachedSettings: GameSettings | null = null;
let memoryOverrideActive = false;
let cacheInvalidationListenersBound = false;

export function invalidateGameSettingsCache(): void {
  cachedSettingsRaw = undefined;
  cachedSettings = null;
  memoryOverrideActive = false;
}

function ensureCacheInvalidationListeners(): void {
  if (
    cacheInvalidationListenersBound ||
    typeof window === 'undefined' ||
    typeof window.addEventListener !== 'function'
  ) {
    return;
  }
  cacheInvalidationListenersBound = true;
  window.addEventListener('storage', (ev: StorageEvent) => {
    try {
      if (ev.storageArea && ev.storageArea !== window.localStorage) {
        return;
      }
    } catch {
      return;
    }
    if (!ev.key || ev.key === GAME_SETTINGS_STORAGE_KEY) {
      invalidateGameSettingsCache();
      window.dispatchEvent(
        new CustomEvent<GameSettings>(GAME_SETTINGS_CHANGED_EVENT, {
          detail: loadGameSettings(),
        }),
      );
    }
  });
  window.addEventListener('furrytown:save-slot-changed', () => {
    invalidateGameSettingsCache();
    window.dispatchEvent(
      new CustomEvent<GameSettings>(GAME_SETTINGS_CHANGED_EVENT, {
        detail: loadGameSettings(),
      }),
    );
  });
}

ensureCacheInvalidationListeners();

function sanitizeGameSettings(raw: unknown): GameSettings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_GAME_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  const hasOwn = (key: keyof GameSettings): boolean =>
    Object.prototype.hasOwnProperty.call(obj, key);
  const rawSpeed = hasOwn('typewriterSpeed') ? obj.typewriterSpeed : undefined;
  const speed: TypewriterSpeedMode =
    rawSpeed === 'fast' || rawSpeed === 'instant' ? rawSpeed : 'normal';
  const rawPromptMode = hasOwn('inputPromptMode') ? obj.inputPromptMode : undefined;
  const inputPromptMode: InputPromptMode =
    rawPromptMode === 'keyboard' ||
    rawPromptMode === 'xbox' ||
    rawPromptMode === 'playstation' ||
    rawPromptMode === 'switch' ||
    rawPromptMode === 'auto'
      ? rawPromptMode
      : 'auto';
  const rawWeather = hasOwn('weatherParticlesEnabled')
    ? obj.weatherParticlesEnabled
    : undefined;
  const rawShake = hasOwn('screenShakeEnabled') ? obj.screenShakeEnabled : undefined;
  const rawFps = hasOwn('showFpsCounter') ? obj.showFpsCounter : undefined;
  const rawAutoSky = hasOwn('autoRealTimeSky') ? obj.autoRealTimeSky : undefined;
  return {
    weatherParticlesEnabled: typeof rawWeather === 'boolean' ? rawWeather : true,
    screenShakeEnabled: typeof rawShake === 'boolean' ? rawShake : true,
    showFpsCounter: typeof rawFps === 'boolean' ? rawFps : false,
    typewriterSpeed: speed,
    inputPromptMode,
    autoRealTimeSky: typeof rawAutoSky === 'boolean' ? rawAutoSky : false,
  };
}

export function loadGameSettings(): GameSettings {
  ensureCacheInvalidationListeners();
  if (memoryOverrideActive && cachedSettings) {
    return cachedSettings;
  }
  if (typeof window === 'undefined') {
    return { ...DEFAULT_GAME_SETTINGS };
  }
  try {
    const storage = window.localStorage;
    if (!storage) {
      return { ...DEFAULT_GAME_SETTINGS };
    }
    const raw = storage.getItem(GAME_SETTINGS_STORAGE_KEY);
    if (raw === cachedSettingsRaw && cachedSettings) {
      return cachedSettings;
    }
    if (!raw) {
      cachedSettingsRaw = null;
      cachedSettings = { ...DEFAULT_GAME_SETTINGS };
      return cachedSettings;
    }
    const parsed: unknown = JSON.parse(raw);
    cachedSettingsRaw = raw;
    cachedSettings = sanitizeGameSettings(parsed);
    return cachedSettings;
  } catch {
    cachedSettingsRaw = undefined;
    cachedSettings = { ...DEFAULT_GAME_SETTINGS };
    return cachedSettings;
  }
}

export function updateGameSettings(patch: Partial<GameSettings>): GameSettings {
  ensureCacheInvalidationListeners();
  const safePatch =
    patch && typeof patch === 'object' && !Array.isArray(patch) ? patch : {};
  const next: GameSettings = sanitizeGameSettings({
    ...loadGameSettings(),
    ...safePatch,
  });
  const serialized = JSON.stringify(next);
  cachedSettingsRaw = serialized;
  cachedSettings = next;
  if (typeof window !== 'undefined') {
    try {
      if (window.localStorage) {
        window.localStorage.setItem(GAME_SETTINGS_STORAGE_KEY, serialized);
        memoryOverrideActive = false;
      } else {
        memoryOverrideActive = true;
      }
    } catch {
      // Preserve in-memory settings when localStorage quota is exceeded
      memoryOverrideActive = true;
    }
    try {
      window.dispatchEvent(
        new CustomEvent<GameSettings>(GAME_SETTINGS_CHANGED_EVENT, { detail: next }),
      );
    } catch {
      // Ignore event dispatch errors in restricted environments
    }
  }
  return next;
}
