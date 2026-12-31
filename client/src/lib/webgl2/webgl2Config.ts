/**
 * webgl2Config.ts — Site-Wide WebGL2 GPU Renderer Preferences & Scene Shader Profiles
 *
 * Persists user toggle (WebGL2 ON / Compare Original 2D) and visual intensity preset
 * (`hd2d` | `cinematic` | `crisp`), plus tailored GPU shader parameters per scene category.
 */

export type WebGL2QualityMode = 'hd2d' | 'cinematic' | 'crisp';

export type WebGL2CrtLevel = 'off' | 'subtle' | 'classic';

export type WebGL2SceneProfileId =
  | 'cozy_indoor'
  | 'vivid_outdoor'
  | 'coastal_water'
  | 'horror_mystery'
  | 'action_combat'
  | 'theater_stage';

export interface WebGL2UserPrefs {
  enabled: boolean;
  mode: WebGL2QualityMode;
  crtLevel?: WebGL2CrtLevel;
}

export interface WebGL2SceneShaderParams {
  /** Luminance threshold above which emissive pixels emit GPU Bloom (0.55–0.85) */
  bloomThreshold: number;
  /** Emissive GPU Bloom additive strength (0.15–0.65) */
  bloomStrength: number;
  /** Number of Pixelcore quantized bloom bands (0 = smooth, 6–12 = crisp HD-2D stepped glow) */
  bloomSteps: number;
  /** Sobel micro-normal directional relief strength (0.05–0.28) */
  reliefStrength: number;
  /** Directional light vector (nx, ny) for micro-normal bevel highlights */
  lightDir: [number, number];
  /** Cool shadow tint RGB (0..1) mixed into dark areas */
  shadowTint: [number, number, number];
  /** Warm highlight tint RGB (0..1) mixed into lit areas */
  highlightTint: [number, number, number];
  /** Contrast multiplier (0.98–1.14) */
  contrast: number;
  /** Saturation multiplier (0.95–1.18) */
  saturation: number;
  /** Edge vignette strength (0.0–0.32) */
  vignette: number;
  /** Subtle edge chromatic aberration (0.0–0.0022, mainly for horror scenes) */
  chromaticAberration: number;
  /** Optional GPU animated water shimmer band [minY, maxY, strength] in normalized UV (0=top, 1=bottom) */
  waterBand: [number, number, number];
  /** Subtle GPU volumetric sun/moon diagonal god-ray boost (0.0–0.14) */
  godRayStrength: number;
  /** God-ray RGB color (0..1) */
  godRayColor: [number, number, number];
  /** Ordered 4×4 Bayer dithering strength for Pixelcore tone-stepping (0.0–0.025) */
  bayerDither: number;
}

const WEBGL2_PREFS_KEY = 'dongdong_webgl2_prefs_v1';
export const WEBGL2_PREFS_EVENT = 'dongdong:webgl2-prefs-changed';

export const DEFAULT_WEBGL2_PREFS: WebGL2UserPrefs = {
  enabled: true,
  mode: 'hd2d',
  crtLevel: 'off',
};

let memoryOverrideActive = false;
let memoryPrefs: WebGL2UserPrefs | null = null;
let cacheInvalidationListenersBound = false;

function sanitizeWebGL2Prefs(raw: unknown): WebGL2UserPrefs {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_WEBGL2_PREFS };
  }
  const obj = raw as Partial<WebGL2UserPrefs>;
  const mode: WebGL2QualityMode =
    obj.mode === 'cinematic' || obj.mode === 'crisp' || obj.mode === 'hd2d'
      ? obj.mode
      : 'hd2d';
  const crtLevel: WebGL2CrtLevel =
    obj.crtLevel === 'subtle' || obj.crtLevel === 'classic' || obj.crtLevel === 'off'
      ? obj.crtLevel
      : 'off';
  return {
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : true,
    mode,
    crtLevel,
  };
}

export function invalidateWebGL2PrefsCache(): void {
  memoryOverrideActive = false;
  memoryPrefs = null;
}

function ensureWebGL2PrefsListeners(): void {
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
    if (ev.key === null || ev.key === WEBGL2_PREFS_KEY) {
      invalidateWebGL2PrefsCache();
      try {
        window.dispatchEvent(
          new CustomEvent<WebGL2UserPrefs>(WEBGL2_PREFS_EVENT, {
            detail: loadWebGL2Prefs(),
          })
        );
      } catch {
        // Ignore restricted event dispatch
      }
    }
  });
  window.addEventListener('furrytown:save-slot-changed', () => {
    invalidateWebGL2PrefsCache();
    try {
      window.dispatchEvent(
        new CustomEvent<WebGL2UserPrefs>(WEBGL2_PREFS_EVENT, {
          detail: loadWebGL2Prefs(),
        })
      );
    } catch {
      // Ignore restricted event dispatch
    }
  });
}

ensureWebGL2PrefsListeners();

export function resolveCrtStrength(level?: WebGL2CrtLevel): number {
  if (level === 'classic') return 0.85;
  if (level === 'subtle') return 0.42;
  return 0.0;
}

export function loadWebGL2Prefs(): WebGL2UserPrefs {
  ensureWebGL2PrefsListeners();
  if (memoryOverrideActive && memoryPrefs) {
    return { ...memoryPrefs };
  }
  if (typeof window === 'undefined') return { ...DEFAULT_WEBGL2_PREFS };
  try {
    const storage = window.localStorage;
    if (!storage) return { ...DEFAULT_WEBGL2_PREFS };
    const raw = storage.getItem(WEBGL2_PREFS_KEY);
    if (!raw) return { ...DEFAULT_WEBGL2_PREFS };
    const parsed: unknown = JSON.parse(raw);
    return sanitizeWebGL2Prefs(parsed);
  } catch {
    return { ...DEFAULT_WEBGL2_PREFS };
  }
}

export function saveWebGL2Prefs(next: WebGL2UserPrefs): void {
  ensureWebGL2PrefsListeners();
  const sanitized = sanitizeWebGL2Prefs(next);
  if (typeof window === 'undefined') {
    memoryPrefs = sanitized;
    memoryOverrideActive = true;
    return;
  }
  try {
    if (window.localStorage) {
      window.localStorage.setItem(WEBGL2_PREFS_KEY, JSON.stringify(sanitized));
      memoryOverrideActive = false;
      memoryPrefs = null;
    } else {
      memoryPrefs = sanitized;
      memoryOverrideActive = true;
    }
  } catch {
    // Preserve in-session prefs when localStorage quota is exceeded or restricted
    memoryPrefs = sanitized;
    memoryOverrideActive = true;
  }
  try {
    window.dispatchEvent(
      new CustomEvent<WebGL2UserPrefs>(WEBGL2_PREFS_EVENT, { detail: sanitized })
    );
  } catch {
    // Ignore restricted event dispatch
  }
}

export const WEBGL2_SCENE_PROFILES: Record<WebGL2SceneProfileId, WebGL2SceneShaderParams> = {
  cozy_indoor: {
    bloomThreshold: 0.78,
    bloomStrength: 0.28,
    bloomSteps: 9,
    reliefStrength: 0.13,
    lightDir: [-0.62, -0.78],
    shadowTint: [0.05, 0.04, 0.12],
    highlightTint: [1.02, 1.005, 0.97],
    contrast: 1.03,
    saturation: 1.05,
    vignette: 0.10,
    chromaticAberration: 0.0,
    waterBand: [0, 0, 0],
    godRayStrength: 0.025,
    godRayColor: [1.0, 0.92, 0.76],
    bayerDither: 0.01,
  },
  vivid_outdoor: {
    bloomThreshold: 0.80,
    bloomStrength: 0.24,
    bloomSteps: 10,
    reliefStrength: 0.14,
    lightDir: [-0.55, -0.83],
    shadowTint: [0.04, 0.06, 0.14],
    highlightTint: [1.02, 1.01, 0.98],
    contrast: 1.03,
    saturation: 1.06,
    vignette: 0.07,
    chromaticAberration: 0.0,
    waterBand: [0, 0, 0],
    godRayStrength: 0.025,
    godRayColor: [1.0, 0.96, 0.86],
    bayerDither: 0.009,
  },
  coastal_water: {
    bloomThreshold: 0.79,
    bloomStrength: 0.26,
    bloomSteps: 10,
    reliefStrength: 0.13,
    lightDir: [-0.5, -0.86],
    shadowTint: [0.04, 0.08, 0.16],
    highlightTint: [1.02, 1.01, 0.99],
    contrast: 1.03,
    saturation: 1.07,
    vignette: 0.08,
    chromaticAberration: 0.0,
    waterBand: [0, 0, 0],
    godRayStrength: 0.03,
    godRayColor: [0.92, 0.98, 1.0],
    bayerDither: 0.009,
  },
  horror_mystery: {
    bloomThreshold: 0.64,
    bloomStrength: 0.44,
    bloomSteps: 8,
    reliefStrength: 0.18,
    lightDir: [-0.6, -0.8],
    shadowTint: [0.07, 0.05, 0.18],
    highlightTint: [1.05, 0.99, 0.92],
    contrast: 1.07,
    saturation: 1.06,
    vignette: 0.21,
    chromaticAberration: 0.0008,
    waterBand: [0, 0, 0],
    godRayStrength: 0.045,
    godRayColor: [0.76, 0.88, 1.0],
    bayerDither: 0.015,
  },
  action_combat: {
    bloomThreshold: 0.82,
    bloomStrength: 0.22,
    bloomSteps: 7,
    reliefStrength: 0.08,
    lightDir: [-0.45, -0.89],
    shadowTint: [0.04, 0.04, 0.14],
    highlightTint: [1.03, 1.01, 0.98],
    contrast: 1.05,
    saturation: 1.07,
    vignette: 0.11,
    chromaticAberration: 0.0,
    waterBand: [0, 0, 0],
    godRayStrength: 0.02,
    godRayColor: [0.85, 0.92, 1.0],
    bayerDither: 0.006,
  },
  theater_stage: {
    bloomThreshold: 0.74,
    bloomStrength: 0.32,
    bloomSteps: 9,
    reliefStrength: 0.14,
    lightDir: [-0.55, -0.83],
    shadowTint: [0.05, 0.04, 0.15],
    highlightTint: [1.03, 1.01, 0.96],
    contrast: 1.04,
    saturation: 1.06,
    vignette: 0.14,
    chromaticAberration: 0.0,
    waterBand: [0, 0, 0],
    godRayStrength: 0.03,
    godRayColor: [1.0, 0.92, 0.80],
    bayerDither: 0.011,
  },
};

const resolvedModeParamsCache = new Map<string, Readonly<WebGL2SceneShaderParams>>();

export function resolveModeParams(
  profileId: WebGL2SceneProfileId,
  mode: WebGL2QualityMode,
  reducedMotion = false
): WebGL2SceneShaderParams {
  const hasProfile = Object.prototype.hasOwnProperty.call(WEBGL2_SCENE_PROFILES, profileId);
  const safeProfileId: WebGL2SceneProfileId = hasProfile ? profileId : 'vivid_outdoor';
  const safeMode: WebGL2QualityMode =
    mode === 'cinematic' || mode === 'crisp' || mode === 'hd2d' ? mode : 'hd2d';
  const key = `${safeProfileId}|${safeMode}|${reducedMotion ? 1 : 0}`;
  const cached = resolvedModeParamsCache.get(key);
  if (cached) return cached;

  const base = hasProfile
    ? WEBGL2_SCENE_PROFILES[profileId]
    : WEBGL2_SCENE_PROFILES.vivid_outdoor;
  let resolved: WebGL2SceneShaderParams;
  if (mode === 'cinematic') {
    resolved = {
      ...base,
      bloomThreshold: Math.max(0.54, base.bloomThreshold - 0.06),
      bloomStrength: Math.min(0.62, base.bloomStrength * 1.32),
      reliefStrength: Math.min(0.24, base.reliefStrength * 1.25),
      contrast: Math.min(1.13, base.contrast + 0.04),
      saturation: Math.min(1.18, base.saturation + 0.05),
      vignette: Math.min(0.3, base.vignette + 0.06),
      godRayStrength: Math.min(0.11, base.godRayStrength * 1.4),
    };
  } else if (mode === 'crisp') {
    resolved = {
      ...base,
      bloomThreshold: Math.min(0.84, base.bloomThreshold + 0.06),
      bloomStrength: base.bloomStrength * 0.58,
      reliefStrength: base.reliefStrength * 0.65,
      contrast: 1 + (base.contrast - 1) * 0.55,
      saturation: 1 + (base.saturation - 1) * 0.55,
      vignette: base.vignette * 0.55,
      chromaticAberration: 0,
      godRayStrength: base.godRayStrength * 0.5,
      bayerDither: base.bayerDither * 0.5,
    };
  } else {
    resolved = { ...base };
  }

  if (reducedMotion) {
    resolved = {
      ...resolved,
      chromaticAberration: 0,
      waterBand: Object.freeze([
        resolved.waterBand[0],
        resolved.waterBand[1],
        0,
      ]) as [number, number, number],
      godRayStrength: resolved.godRayStrength * 0.45,
    };
  }

  const frozen = Object.freeze(resolved);
  resolvedModeParamsCache.set(key, frozen);
  return frozen;
}
