/**
 * GlobalWebGL2Runtime.tsx — Site-Wide WebGL2 GPU Stage Compositor & Non-Intrusive Edge Control
 *
 * Automatically upgrades every active 2D pixel-art scene & game canvas across the entire site
 * into a hardware-accelerated `#version 300 es` WebGL2 HD-2D render surface while preserving
 * 100% of existing mouse/touch hitboxes, SVG overlays, HUDs, modals, and 0-crash fallback.
 *
 * Docked as a subtle bottom-right micro-toggle in free-roam and automatically hidden
 * whenever a dialog, title screen, or touch-layout editor is open so it never collides
 * with modal borders, scene doors, or right-edge labels.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Monitor, Sparkles, X, Zap } from 'lucide-react';
import {
  WebGL2PixelEngine,
  isWebGL2Supported,
} from '../lib/webgl2/WebGL2PixelEngine';
import {
  WEBGL2_PREFS_EVENT,
  loadWebGL2Prefs,
  resolveCrtStrength,
  resolveModeParams,
  saveWebGL2Prefs,
  type WebGL2CrtLevel,
  type WebGL2QualityMode,
  type WebGL2SceneProfileId,
  type WebGL2UserPrefs,
} from '../lib/webgl2/webgl2Config';
import {
  EMPTY_TRANSITION,
  isWebGL2SurfaceActive,
  resolveWebGL2Lut,
  resolveWebGL2Transition,
  setWebGL2SurfaceActive,
  type WebGL2LutRamp,
  type WebGL2TransitionUniforms,
} from '../lib/webgl2/webgl2EffectsState';
import {
  compareDialogStackingOrder,
  getCachedVisibleDialogs,
  getFreshVisibleDialogs,
  hasCachedVisibleDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';

interface SurfaceGeometryCache {
  offL: number;
  offT: number;
  l: number;
  t: number;
  w: number;
  h: number;
  cliL: number;
  cliT: number;
  cliW: number;
  cliH: number;
  padL: number;
  padT: number;
  padR: number;
  padB: number;
  srcW: number;
  srcH: number;
  br: string;
  z: string;
  vis: string;
  tf: string;
  tfo: string;
  objectFit: string;
  objectPosition: string;
  uvRect: [number, number, number, number];
}

interface AttachedSurface {
  source: HTMLCanvasElement;
  output: HTMLCanvasElement;
  engine: WebGL2PixelEngine;
  profile: WebGL2SceneProfileId;
  prevOpacity: string;
  prevParentPosition: string | null;
  parentEl: HTMLElement | null;
  geom: SurfaceGeometryCache;
  resizeObserver: ResizeObserver | null;
  styleObserver: MutationObserver | null;
  intersectionObserver: IntersectionObserver | null;
  inViewport: boolean;
  geomDirty: boolean;
  contextLost: boolean;
  contextLostFallback: boolean;
  consecutiveFailures: number;
  onContextLost: (e: Event) => void;
  onContextRestored: () => void;
}

function readReducedMotionPref(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

const VALID_PROFILES = new Set<WebGL2SceneProfileId>([
  'cozy_indoor',
  'vivid_outdoor',
  'coastal_water',
  'horror_mystery',
  'action_combat',
  'theater_stage',
]);

function inferSceneProfile(canvas: HTMLCanvasElement): WebGL2SceneProfileId {
  const explicit = canvas.getAttribute('data-webgl2-scene') as WebGL2SceneProfileId | null;
  if (explicit && VALID_PROFILES.has(explicit)) return explicit;

  const w = canvas.width;
  const h = canvas.height;
  if (w === 1280 && h === 720) return 'vivid_outdoor';
  if (w >= 960 && h >= 540) return 'action_combat';
  return 'vivid_outdoor';
}

function isEligibleSceneCanvas(
  canvas: HTMLCanvasElement,
  failedSources?: WeakSet<HTMLCanvasElement>,
  isAttached = false
): boolean {
  if (!canvas.isConnected) return false;
  if (failedSources?.has(canvas)) return false;
  if (canvas.getAttribute('data-webgl2-output') === 'true') return false;
  if (canvas.getAttribute('data-webgl2-ignore') === 'true') return false;
  if (canvas.closest('[data-webgl2-ignore="true"]')) return false;

  const explicitScene = canvas.getAttribute('data-webgl2-scene')?.trim() ?? '';
  if (explicitScene === 'false') return false;

  // Never call mutating canvas.getContext('2d') here — doing so permanently locks an
  // uninitialized canvas to 2D and poisons WebGL / Three.js / WebGPU canvases!
  if (canvas.getAttribute('data-engine')) return false;
  if (canvas.getAttribute('data-webgl') === 'true') return false;

  const rect = canvas.getBoundingClientRect();
  if (rect.width < 320 || rect.height < 180) return false;
  if (canvas.width < 240 || canvas.height < 140) return false;

  const style = window.getComputedStyle(canvas);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  if (!isAttached && Number.parseFloat(style.opacity || '1') <= 0.01) return false;
  // Exclude non-interactive transparent overlay canvases (fixed, absolute, etc.) unless explicitly opted in
  if (!explicitScene && style.pointerEvents === 'none') {
    return false;
  }

  return true;
}

function parseObjectPositionOffset(
  token: string | undefined,
  containerSpan: number,
  renderedSpan: number
): number {
  const t = (token ?? '50%').trim().toLowerCase();
  if (t === 'left' || t === 'top') return 0;
  if (t === 'center') return (containerSpan - renderedSpan) * 0.5;
  if (t === 'right' || t === 'bottom') return containerSpan - renderedSpan;
  if (t.endsWith('%')) {
    const pct = Number.parseFloat(t);
    if (Number.isFinite(pct)) {
      return (containerSpan - renderedSpan) * (pct / 100);
    }
  }
  if (t.endsWith('px')) {
    const px = Number.parseFloat(t);
    if (Number.isFinite(px)) {
      return px;
    }
  }
  return (containerSpan - renderedSpan) * 0.5;
}

function computeObjectFitUvRect(
  objectFit: string,
  objectPosition: string,
  srcW: number,
  srcH: number,
  boxW: number,
  boxH: number
): [number, number, number, number] {
  if (srcW <= 0 || srcH <= 0 || boxW <= 0 || boxH <= 0) {
    return [0, 0, 1, 1];
  }
  const fit = (objectFit || 'fill').trim().toLowerCase();
  if (fit !== 'cover' && fit !== 'contain' && fit !== 'scale-down' && fit !== 'none') {
    return [0, 0, 1, 1];
  }

  let scale: number;
  if (fit === 'cover') {
    scale = Math.max(boxW / srcW, boxH / srcH);
  } else if (fit === 'contain') {
    scale = Math.min(boxW / srcW, boxH / srcH);
  } else if (fit === 'none') {
    scale = 1;
  } else {
    scale = Math.min(1, Math.min(boxW / srcW, boxH / srcH));
  }

  const renderedW = srcW * scale;
  const renderedH = srcH * scale;
  if (renderedW <= 0 || renderedH <= 0) {
    return [0, 0, 1, 1];
  }

  const parts = (objectPosition || '50% 50%').trim().split(/\s+/);
  const posX = parts[0] ?? '50%';
  const posY = parts[1] ?? '50%';

  const offsetX = parseObjectPositionOffset(posX, boxW, renderedW);
  const offsetY = parseObjectPositionOffset(posY, boxH, renderedH);

  return [
    -offsetX / renderedW,
    -offsetY / renderedH,
    boxW / renderedW,
    boxH / renderedH,
  ];
}

function adjustTransformOrigin(rawOrigin: string, dx: number, dy: number): string {
  if (!rawOrigin || (dx === 0 && dy === 0)) return rawOrigin;
  const parts = rawOrigin.trim().split(/\s+/);
  if (parts.length < 2) return rawOrigin;
  const shiftPx = (token: string, delta: number): string => {
    if (!token.endsWith('px')) return token;
    const val = Number.parseFloat(token);
    if (!Number.isFinite(val)) return token;
    return `${val - delta}px`;
  };
  parts[0] = shiftPx(parts[0], dx);
  parts[1] = shiftPx(parts[1], dy);
  return parts.join(' ');
}

function syncOutputGeometry(s: AttachedSurface): { w: number; h: number } {
  const { source, output, geom } = s;
  const offL = source.offsetLeft;
  const offT = source.offsetTop;
  const cliL = source.clientLeft;
  const cliT = source.clientTop;
  const cliW = source.clientWidth;
  const cliH = source.clientHeight;
  const srcW = source.width;
  const srcH = source.height;
  const boxChanged =
    geom.cliW !== cliW ||
    geom.cliH !== cliH ||
    geom.cliL !== cliL ||
    geom.cliT !== cliT;
  const srcResized = geom.srcW !== srcW || geom.srcH !== srcH;

  // Re-sync padding, visual styles & CSS object-fit / object-position only when needed
  // (init, box change, or dirty) to avoid per-frame getComputedStyle allocations at 60fps.
  let fitChanged = false;
  if (!geom.z || boxChanged || s.geomDirty) {
    const cs = window.getComputedStyle(source);
    const padL = Number.parseFloat(cs.paddingLeft) || 0;
    const padT = Number.parseFloat(cs.paddingTop) || 0;
    const padR = Number.parseFloat(cs.paddingRight) || 0;
    const padB = Number.parseFloat(cs.paddingBottom) || 0;
    geom.padL = padL;
    geom.padT = padT;
    geom.padR = padR;
    geom.padB = padB;
    geom.cliL = cliL;
    geom.cliT = cliT;
    geom.cliW = cliW;
    geom.cliH = cliH;

    const br = cs.borderRadius;
    // Preserve 'auto' instead of coercing to '0' so we never create a spurious stacking context
    const z = cs.zIndex || 'auto';
    const vis = cs.visibility || 'visible';
    const tf = cs.transform === 'none' ? '' : cs.transform;
    const insetX = cliL + padL;
    const insetY = cliT + padT;
    const tfo =
      insetX > 0 || insetY > 0
        ? adjustTransformOrigin(cs.transformOrigin, insetX, insetY)
        : cs.transformOrigin;
    const objectFit = cs.objectFit || 'fill';
    const objectPosition = cs.objectPosition || '50% 50%';
    if (geom.br !== br) {
      output.style.borderRadius = br;
      geom.br = br;
    }
    if (geom.z !== z) {
      output.style.zIndex = z;
      geom.z = z;
    }
    if (geom.vis !== vis) {
      output.style.visibility = vis;
      geom.vis = vis;
    }
    if (geom.tf !== tf) {
      output.style.transform = tf;
      geom.tf = tf;
    }
    if (geom.tfo !== tfo) {
      output.style.transformOrigin = tfo;
      geom.tfo = tfo;
    }
    if (geom.objectFit !== objectFit) {
      geom.objectFit = objectFit;
      fitChanged = true;
    }
    if (geom.objectPosition !== objectPosition) {
      geom.objectPosition = objectPosition;
      fitChanged = true;
    }
  }

  geom.offL = offL;
  geom.offT = offT;

  // Align WebGL2 overlay to source's content box (offset + border + padding)
  const l = offL + cliL + geom.padL;
  const t = offT + cliT + geom.padT;
  const w = Math.max(0, cliW - geom.padL - geom.padR);
  const h = Math.max(0, cliH - geom.padT - geom.padB);
  const resized = geom.w !== w || geom.h !== h;

  // Fast path: only mutate DOM when content-box geometry actually changed!
  if (geom.l !== l) {
    output.style.left = `${l}px`;
    geom.l = l;
  }
  if (geom.t !== t) {
    output.style.top = `${t}px`;
    geom.t = t;
  }
  if (geom.w !== w) {
    output.style.width = `${w}px`;
    geom.w = w;
  }
  if (geom.h !== h) {
    output.style.height = `${h}px`;
    geom.h = h;
  }

  if (resized || srcResized || fitChanged || !geom.srcW || !geom.srcH) {
    geom.srcW = srcW;
    geom.srcH = srcH;
    geom.uvRect = computeObjectFitUvRect(
      geom.objectFit,
      geom.objectPosition,
      srcW,
      srcH,
      w,
      h
    );
  }

  s.geomDirty = false;
  return { w, h };
}

function isOverlayElementVisible(el: HTMLElement): boolean {
  if (!el.isConnected || el.hidden) return false;
  if (el.closest('[aria-hidden="true"], [hidden], [inert]')) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  return el.getClientRects().length > 0;
}

function parseCssAlphaToken(token: string): number {
  const trimmed = token.trim();
  if (!trimmed) return 0;
  const isPct = trimmed.endsWith('%');
  const num = Number.parseFloat(isPct ? trimmed.slice(0, -1) : trimmed);
  if (!Number.isFinite(num)) return 0;
  const normalized = isPct ? num / 100 : num;
  return Math.max(0, Math.min(1, normalized));
}

function getComputedBgAlpha(el: HTMLElement): number {
  const bg = window.getComputedStyle(el).backgroundColor.trim();
  if (!bg || bg.toLowerCase() === 'transparent') return 0;

  // Legacy comma syntax: rgb(r, g, b), rgba(r, g, b, a), hsl(h, s, l), hsla(h, s, l, a)
  const legacy = bg.match(
    /^(?:rgba?|hsla?)\(\s*[^,()]+\s*,\s*[^,()]+\s*,\s*[^,()]+(?:\s*,\s*([\d.]+%?))?\s*\)$/i
  );
  if (legacy) {
    return legacy[1] === undefined ? 1 : parseCssAlphaToken(legacy[1]);
  }

  // Modern CSS Color 4 syntax: rgb/rgba/hsl/hsla/hwb/oklab/oklch/lab/lch/color(...)
  if (/^(?:rgba?|hsla?|hwb|oklab|oklch|lab|lch|color)\([^()]+\)$/i.test(bg)) {
    const slashAlpha = bg.match(/\/\s*([\d.]+%?)\s*\)$/);
    if (slashAlpha) {
      return parseCssAlphaToken(slashAlpha[1]);
    }
    if (/\/\s*none\s*\)$/i.test(bg)) {
      return 0;
    }
    return 1;
  }

  return 0;
}

const NON_BLOCKING_DIALOG_SELECTOR =
  '[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"]';

function isFullscreenBlockingDialog(el: HTMLElement): boolean {
  if (
    el.matches(NON_BLOCKING_DIALOG_SELECTOR) ||
    Boolean(el.closest(NON_BLOCKING_DIALOG_SELECTOR))
  ) {
    return false;
  }
  if (
    el.getAttribute('data-px-fullscreen') === 'true' ||
    Array.from(el.querySelectorAll<HTMLElement>('[data-px-fullscreen="true"]')).some(
      isOverlayElementVisible
    )
  ) {
    return true;
  }
  const vw = window.innerWidth || 0;
  const vh = window.innerHeight || 0;
  if (vw <= 0 || vh <= 0) return false;

  const r = el.getBoundingClientRect();
  const selfCoversViewport = r.width >= vw * 0.85 && r.height >= vh * 0.85;
  if (!selfCoversViewport) return false;

  if (getComputedBgAlpha(el) >= 0.95) return true;
  const canvases = el.querySelectorAll('canvas');
  for (let i = 0; i < canvases.length; i++) {
    const c = canvases[i];
    if (isEligibleSceneCanvas(c, undefined, isWebGL2SurfaceActive(c))) return true;
  }
  return false;
}

function getTopmostFullscreenOverlay(): HTMLElement | null {
  if (typeof document === 'undefined') return null;

  const candidates: HTMLElement[] = [];

  const titleScreens = document.querySelectorAll<HTMLElement>('[data-title-screen]');
  for (let i = 0; i < titleScreens.length; i++) {
    const el = titleScreens[i];
    if (isOverlayElementVisible(el)) {
      candidates.push(el);
    }
  }

  const minigames = document.querySelectorAll<HTMLElement>('[data-fullscreen-minigame="true"]');
  for (let i = 0; i < minigames.length; i++) {
    const el = minigames[i];
    if (isOverlayElementVisible(el)) {
      candidates.push(el);
    }
  }

  const dialogs = getCachedVisibleDialogs(true);
  for (let i = 0; i < dialogs.length; i++) {
    const el = dialogs[i];
    if (el.hasAttribute('data-webgl2-panel')) continue;
    if (isFullscreenBlockingDialog(el)) {
      candidates.push(el);
    }
  }

  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0];

  let topmost = candidates[0];
  for (let i = 1; i < candidates.length; i++) {
    const next = candidates[i];
    if (next === topmost) continue;
    if (topmost.contains(next)) {
      topmost = next;
      continue;
    }
    if (next.contains(topmost)) {
      continue;
    }
    if (compareDialogStackingOrder(topmost, next) < 0) {
      topmost = next;
    }
  }
  return topmost;
}

function hasVisibleOverlaySelector(selector: string): boolean {
  const nodes = document.querySelectorAll<HTMLElement>(selector);
  for (let i = 0; i < nodes.length; i++) {
    if (isOverlayElementVisible(nodes[i])) return true;
  }
  return false;
}

function isBlockingOverlayOpen(): boolean {
  if (typeof document === 'undefined') return false;
  if (document.documentElement.dataset.titleScreenOpen === 'true') return true;
  if (hasVisibleOverlaySelector('[data-touch-edit-mode="true"]')) return true;
  if (hasCachedVisibleDialog({ excludeAttr: 'data-webgl2-panel' })) return true;
  if (hasVisibleOverlaySelector('[data-title-screen]')) return true;
  if (hasVisibleOverlaySelector('[data-fullscreen-minigame="true"]')) return true;
  return false;
}

function formatGpuDisplayName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'WebGL2 GPU';
  if (/swiftshader/i.test(trimmed)) return 'SwiftShader 软件渲染 (WebGL2)';

  let clean = trimmed;
  // Unwrap ANGLE (Vendor, Renderer ..., Backend) — even if truncated/unclosed
  if (/^ANGLE\s*\(/i.test(clean)) {
    const inner = clean.replace(/^ANGLE\s*\(/i, '').replace(/\)\s*$/, '');
    const commaIdx = inner.indexOf(',');
    if (commaIdx >= 0) {
      let rest = inner.slice(commaIdx + 1).trim();
      const lastCommaIdx = rest.lastIndexOf(',');
      if (lastCommaIdx > 0) {
        rest = rest.slice(0, lastCommaIdx).trim();
      }
      if (rest) {
        clean = rest;
      }
    }
  }

  clean = clean
    .replace(/^ANGLE\s+Metal\s+Renderer:\s*/i, '')
    .replace(/\bDirect3D\d*\b.*$/i, '')
    .replace(/\bvs_\d+_\d+\b.*$/i, '')
    .replace(/\bps_\d+_\d+\b.*$/i, '')
    .replace(/\bOpenGL\b.*$/i, '')
    .replace(/\s*\(0x[0-9a-f]+\)?/gi, '')
    .replace(/\(R\)|\(TM\)|\(C\)/gi, '')
    .replace(/\s*\([^()]*$/, '')
    .replace(/\s+/g, ' ')
    .replace(/[,;:\-\s]+$/, '')
    .trim();

  while (
    clean.endsWith(')') &&
    (clean.match(/\(/g)?.length ?? 0) < (clean.match(/\)/g)?.length ?? 0)
  ) {
    clean = clean.slice(0, -1).trim();
  }

  return clean || trimmed;
}

const MODE_LABELS: Record<WebGL2QualityMode, { title: string; desc: string }> = {
  hd2d: { title: 'HD-2D', desc: '均衡辉光 + 微浮雕 + 像素拜耳抖动' },
  cinematic: { title: '电影浓郁', desc: '强化暖冷光影、强辉光与体积光束' },
  crisp: { title: '柔和清透', desc: '轻度微浮雕与柔和边缘提亮' },
};

export const GlobalWebGL2Runtime: React.FC = () => {
  const [supported] = useState<boolean>(() => isWebGL2Supported());
  const [prefs, setPrefs] = useState<WebGL2UserPrefs>(() => loadWebGL2Prefs());
  const [panelOpen, setPanelOpen] = useState(false);
  const [activeCount, setActiveCount] = useState(0);
  const [gpuName, setGpuName] = useState('WebGL2 GPU');
  const [hiddenByOverlay, setHiddenByOverlay] = useState<boolean>(() => isBlockingOverlayOpen());
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => readReducedMotionPref());

  const prefsRef = useRef<WebGL2UserPrefs>(prefs);
  prefsRef.current = prefs;
  const reducedMotionRef = useRef<boolean>(reducedMotion);
  reducedMotionRef.current = reducedMotion;
  const surfacesRef = useRef<Map<HTMLCanvasElement, AttachedSurface>>(new Map());
  const widgetRef = useRef<HTMLDivElement | null>(null);
  const toggleBtnRef = useRef<HTMLButtonElement | null>(null);

  const updatePrefs = (next: WebGL2UserPrefs) => {
    setPrefs(next);
    prefsRef.current = next;
    saveWebGL2Prefs(next);
  };

  // Honor OS/browser `prefers-reduced-motion: reduce` reactively
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    let mql: MediaQueryList;
    try {
      mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    } catch {
      return;
    }
    const sync = (matches: boolean) => {
      reducedMotionRef.current = matches;
      setReducedMotion(matches);
    };
    sync(Boolean(mql.matches));
    const onChange = (e: MediaQueryListEvent) => sync(Boolean(e.matches));
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    }
    if (typeof mql.addListener === 'function') {
      mql.addListener(onChange);
      return () => mql.removeListener(onChange);
    }
  }, []);

  useEffect(() => {
    const onExternal = (e: Event) => {
      const detail = (e as CustomEvent<WebGL2UserPrefs>).detail;
      if (detail) {
        setPrefs(detail);
        prefsRef.current = detail;
      }
    };
    window.addEventListener(WEBGL2_PREFS_EVENT, onExternal);
    return () => window.removeEventListener(WEBGL2_PREFS_EVENT, onExternal);
  }, []);

  // Close popover cleanly on outside click or Escape
  useEffect(() => {
    if (!panelOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (widgetRef.current && !widgetRef.current.contains(e.target as Node)) {
        setPanelOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        e.keyCode === 229 ||
        e.repeat ||
        (typeof document !== 'undefined' && Boolean(document.fullscreenElement))
      ) {
        return;
      }
      if (e.key === 'Escape') {
        if (getFreshVisibleDialogs(true).some((el) => !el.hasAttribute('data-webgl2-panel'))) return;
        e.preventDefault();
        e.stopPropagation();
        setPanelOpen(false);
        toggleBtnRef.current?.focus();
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [panelOpen]);

  useEffect(() => {
    if (!supported) return;

    const surfaces = surfacesRef.current;
    const failedSources = new WeakSet<HTMLCanvasElement>();
    let activeOverlayScope: HTMLElement | null = getTopmostFullscreenOverlay();
    let unmounted = false;
    let rafId = 0;

    const isSurfaceOccluded = (s: AttachedSurface): boolean =>
      Boolean(activeOverlayScope && !activeOverlayScope.contains(s.source));

    const shouldRunLoop = () => {
      if (unmounted || !prefsRef.current.enabled || surfaces.size === 0 || document.hidden) {
        return false;
      }
      for (const s of surfaces.values()) {
        if (!s.contextLost && s.engine.isReady && s.inViewport && !isSurfaceOccluded(s)) return true;
      }
      return false;
    };

    const stopRenderLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const detachSurface = (source: HTMLCanvasElement) => {
      const s = surfaces.get(source);
      if (!s) return;
      surfaces.delete(source);
      setWebGL2SurfaceActive(s.source, false);
      s.output.removeEventListener('webglcontextlost', s.onContextLost, false);
      s.output.removeEventListener('webglcontextrestored', s.onContextRestored, false);
      s.resizeObserver?.disconnect();
      s.styleObserver?.disconnect();
      s.intersectionObserver?.disconnect();
      try {
        // Releases WebGL2 programs, textures, framebuffers, VAOs, and GPU context slot
        s.engine.dispose();
      } catch {
        // Ignore teardown races on already-lost GPU contexts
      }
      s.output.width = 0;
      s.output.height = 0;
      s.output.remove();
      if (!s.contextLostFallback) {
        source.style.opacity = s.prevOpacity;
      }
      if (s.parentEl && s.prevParentPosition !== null) {
        let siblingSharingParent: AttachedSurface | undefined;
        for (const other of surfaces.values()) {
          if (other !== s && other.parentEl === s.parentEl) {
            siblingSharingParent = other;
            break;
          }
        }
        if (siblingSharingParent) {
          if (siblingSharingParent.prevParentPosition === null) {
            siblingSharingParent.prevParentPosition = s.prevParentPosition;
          }
        } else {
          s.parentEl.style.position = s.prevParentPosition;
        }
      }
    };

    const detachAll = () => {
      for (const src of Array.from(surfaces.keys())) {
        detachSurface(src);
      }
      setActiveCount(0);
    };

    const attachSurface = (source: HTMLCanvasElement) => {
      if (unmounted || surfaces.has(source) || failedSources.has(source)) return;
      if (surfaces.size >= 2) {
        const oldest = surfaces.keys().next().value;
        if (oldest) detachSurface(oldest);
      }

      const parentEl = source.parentElement;
      if (!parentEl) return;

      let prevParentPosition: string | null = null;
      if (window.getComputedStyle(parentEl).position === 'static') {
        prevParentPosition = parentEl.style.position;
        parentEl.style.position = 'relative';
      }

      const output = document.createElement('canvas');
      output.setAttribute('data-webgl2-output', 'true');
      output.style.position = 'absolute';
      output.style.pointerEvents = 'none';
      output.style.imageRendering = 'pixelated';
      output.style.display = 'none';
      output.style.boxSizing = 'border-box';

      source.insertAdjacentElement('afterend', output);
      let engine: WebGL2PixelEngine | null = null;
      try {
        engine = new WebGL2PixelEngine(output);
      } catch {
        engine = null;
      }
      if (!engine || !engine.isReady) {
        failedSources.add(source);
        try {
          engine?.dispose();
        } catch {
          // Ignore partial init cleanup errors
        }
        output.width = 0;
        output.height = 0;
        output.remove();
        if (prevParentPosition !== null) {
          let parentShared = false;
          for (const other of surfaces.values()) {
            if (other.parentEl === parentEl) {
              parentShared = true;
              break;
            }
          }
          if (!parentShared) {
            parentEl.style.position = prevParentPosition;
          }
        }
        return;
      }

      const prevOpacity = source.style.opacity;

      const surface: AttachedSurface = {
        source,
        output,
        engine,
        profile: inferSceneProfile(source),
        prevOpacity,
        prevParentPosition,
        parentEl,
        geom: {
          offL: -1,
          offT: -1,
          l: -1,
          t: -1,
          w: -1,
          h: -1,
          cliL: -1,
          cliT: -1,
          cliW: -1,
          cliH: -1,
          padL: 0,
          padT: 0,
          padR: 0,
          padB: 0,
          srcW: 0,
          srcH: 0,
          br: '',
          z: '',
          vis: '',
          tf: '',
          tfo: '',
          objectFit: 'fill',
          objectPosition: '50% 50%',
          uvRect: [0, 0, 1, 1],
        },
        resizeObserver: null,
        styleObserver: null,
        intersectionObserver: null,
        inViewport: true,
        geomDirty: true,
        contextLost: false,
        contextLostFallback: true,
        consecutiveFailures: 0,
        onContextLost: () => {},
        onContextRestored: () => {},
      };

      const onContextLost = (e: Event) => {
        e.preventDefault();
        surface.contextLost = true;
        surface.consecutiveFailures = 0;
        setWebGL2SurfaceActive(surface.source, false);
        if (!surface.contextLostFallback) {
          surface.source.style.opacity = surface.prevOpacity;
          surface.output.style.display = 'none';
          surface.contextLostFallback = true;
        }
        ensureRenderLoop();
      };

      const onContextRestored = () => {
        if (unmounted || !surfaces.has(source)) return;
        surface.contextLost = false;
        surface.consecutiveFailures = 0;
        if (!surface.engine.isReady) {
          // Re-initialize cleanly with a fresh output canvas so loseContext() in dispose()
          // cannot taint the newly restored context.
          detachSurface(source);
          if (
            !document.hidden &&
            (!activeOverlayScope || activeOverlayScope.contains(source)) &&
            prefsRef.current.enabled &&
            isEligibleSceneCanvas(source, failedSources)
          ) {
            attachSurface(source);
          }
          setActiveCount((prev) => (prev === surfaces.size ? prev : surfaces.size));
          ensureRenderLoop();
          return;
        }
        surface.geomDirty = true;
        if (surface.engine.rendererName) {
          setGpuName(surface.engine.rendererName);
        }
        // Leave contextLostFallback = true, source.style.opacity, and output.style.display = 'none'
        // untouched so renderLoop swaps visibility & activates WebGL2 atomically after the first
        // successful restored renderFromSource frame.
        ensureRenderLoop();
      };

      surface.onContextLost = onContextLost;
      surface.onContextRestored = onContextRestored;
      output.addEventListener('webglcontextlost', onContextLost, false);
      output.addEventListener('webglcontextrestored', onContextRestored, false);

      syncOutputGeometry(surface);
      if (typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(() => {
          surface.geomDirty = true;
        });
        ro.observe(source);
        ro.observe(parentEl);
        surface.resizeObserver = ro;
      }
      if (typeof MutationObserver !== 'undefined') {
        const styleMo = new MutationObserver(() => {
          surface.geomDirty = true;
        });
        styleMo.observe(source, {
          attributes: true,
          attributeFilter: ['style', 'class'],
        });
        surface.styleObserver = styleMo;
      }
      if (typeof IntersectionObserver !== 'undefined') {
        const io = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (entry.target === source) {
                const nextInViewport = entry.isIntersecting;
                if (surface.inViewport !== nextInViewport) {
                  surface.inViewport = nextInViewport;
                  ensureRenderLoop();
                }
              }
            }
          },
          { threshold: 0 }
        );
        io.observe(source);
        surface.intersectionObserver = io;
      }
      surfaces.set(source, surface);
      // Leave source opacity untouched, output hidden, and contextLostFallback = true so renderLoop
      // atomically swaps visibility and activates WebGL2 on Frame 0 success (no blank-canvas flash).
      if (engine.rendererName) {
        setGpuName(engine.rendererName);
      }
    };

    const syncOverlayVisibility = () => {
      activeOverlayScope = getTopmostFullscreenOverlay();
      const hidden = isBlockingOverlayOpen();
      setHiddenByOverlay((prev) => {
        if (prev !== hidden && hidden) {
          setPanelOpen(false);
        }
        return prev === hidden ? prev : hidden;
      });
    };

    const renderExtras: {
      lut?: WebGL2LutRamp;
      crtStrength?: number;
      transition?: WebGL2TransitionUniforms;
      uvRect?: [number, number, number, number];
    } = {};

    let inRenderLoop = false;

    const renderLoop = (nowMs: number) => {
      rafId = 0;
      if (!shouldRunLoop()) return;
      inRenderLoop = true;
      try {
        const isReducedMotion = reducedMotionRef.current;
        // Freeze decorative shader oscillation when reduced-motion is enabled
        const tSec = isReducedMotion ? 0 : nowMs * 0.001;
        const mode = prefsRef.current.mode;
        const rawCrtStrength = resolveCrtStrength(prefsRef.current.crtLevel);
        // Calm decorative CRT scanline/phosphor jitter smoothly under reduced-motion
        const crtStrength = isReducedMotion
          ? rawCrtStrength > 0
            ? Math.min(0.2, rawCrtStrength * 0.25)
            : 0
          : rawCrtStrength;
        for (const s of surfaces.values()) {
          if (!s.source.isConnected) continue;
          if (!s.output.isConnected || s.output.parentElement !== s.source.parentElement) {
            if (!s.contextLostFallback) {
              s.source.style.opacity = s.prevOpacity;
            }
            s.output.style.display = 'none';
            s.contextLostFallback = true;
            setWebGL2SurfaceActive(s.source, false);
            continue;
          }
          if (!s.inViewport) continue;
          if (isSurfaceOccluded(s)) continue;
          if (
            s.geomDirty ||
            s.geom.w < 0 ||
            s.geom.h < 0 ||
            s.geom.srcW !== s.source.width ||
            s.geom.srcH !== s.source.height
          ) {
            syncOutputGeometry(s);
          }
          if (s.geom.vis !== 'visible') continue;
          const w = s.geom.w;
          const h = s.geom.h;
          if (w <= 0 || h <= 0 || s.source.width < 16 || s.source.height < 16) {
            if (!s.contextLostFallback) {
              s.source.style.opacity = s.prevOpacity;
              s.output.style.display = 'none';
              s.contextLostFallback = true;
              setWebGL2SurfaceActive(s.source, false);
            }
            continue;
          }

          if (s.contextLost || !s.engine.isReady) {
            if (!s.contextLostFallback) {
              s.source.style.opacity = s.prevOpacity;
              s.output.style.display = 'none';
              s.contextLostFallback = true;
              setWebGL2SurfaceActive(s.source, false);
            }
            continue;
          }

          const params = resolveModeParams(s.profile, mode, isReducedMotion);
          renderExtras.lut = resolveWebGL2Lut(s.source);
          renderExtras.crtStrength = crtStrength;
          // Suppress spinning pixelStar/pixelClock & strobing frontier wipes under prefers-reduced-motion
          renderExtras.transition = isReducedMotion
            ? EMPTY_TRANSITION
            : resolveWebGL2Transition(s.source, nowMs);
          renderExtras.uvRect = s.geom.uvRect;
          let rendered = false;
          try {
            rendered = s.engine.renderFromSource(s.source, tSec, params, w, h, renderExtras);
          } catch {
            rendered = false;
          }
          if (!rendered) {
            if (!s.contextLostFallback) {
              s.source.style.opacity = s.prevOpacity;
              s.output.style.display = 'none';
              s.contextLostFallback = true;
              setWebGL2SurfaceActive(s.source, false);
            }
            if (!s.contextLost && s.engine.isReady) {
              s.consecutiveFailures += 1;
              if (s.consecutiveFailures >= 3) {
                failedSources.add(s.source);
                detachSurface(s.source);
                setActiveCount((prev) => (prev === surfaces.size ? prev : surfaces.size));
              }
            }
          } else {
            s.consecutiveFailures = 0;
            if (s.contextLostFallback) {
              s.prevOpacity = s.source.style.opacity;
              s.source.style.opacity = '0';
              s.output.style.display = 'block';
              s.contextLostFallback = false;
              setWebGL2SurfaceActive(s.source, true);
            } else if (s.source.style.opacity !== '0') {
              s.prevOpacity = s.source.style.opacity;
              s.source.style.opacity = '0';
            }
          }
        }
      } finally {
        inRenderLoop = false;
        if (!rafId && shouldRunLoop()) {
          rafId = window.requestAnimationFrame(renderLoop);
        }
      }
    };

    const ensureRenderLoop = () => {
      if (shouldRunLoop()) {
        if (!inRenderLoop && !rafId) {
          rafId = window.requestAnimationFrame(renderLoop);
        }
      } else {
        stopRenderLoop();
      }
    };

    const scanDom = () => {
      if (document.hidden) return;
      syncOverlayVisibility();

      if (!prefsRef.current.enabled) {
        stopScanTimer();
        if (surfaces.size > 0) detachAll();
        ensureRenderLoop();
        return;
      }

      for (const [src, s] of Array.from(surfaces.entries())) {
        if (
          !s.output.isConnected ||
          s.output.parentElement !== src.parentElement ||
          (activeOverlayScope && !activeOverlayScope.contains(src)) ||
          !isEligibleSceneCanvas(src, failedSources, true)
        ) {
          detachSurface(src);
        } else {
          s.profile = inferSceneProfile(src);
        }
      }

      const queryRoot: ParentNode = activeOverlayScope ?? document;
      const allCanvases = queryRoot.querySelectorAll('canvas');
      const scoredCandidates: {
        canvas: HTMLCanvasElement;
        explicit: number;
        area: number;
      }[] = [];
      for (let i = 0; i < allCanvases.length; i++) {
        const c = allCanvases[i];
        if (!isEligibleSceneCanvas(c, failedSources, surfaces.has(c))) continue;
        const r = c.getBoundingClientRect();
        scoredCandidates.push({
          canvas: c,
          explicit: c.hasAttribute('data-webgl2-scene') ? 1 : 0,
          area: r.width * r.height,
        });
      }
      scoredCandidates.sort((a, b) =>
        b.explicit !== a.explicit ? b.explicit - a.explicit : b.area - a.area
      );

      const topCandidates = scoredCandidates.slice(0, 2).map((entry) => entry.canvas);
      for (const src of Array.from(surfaces.keys())) {
        if (!topCandidates.includes(src)) {
          detachSurface(src);
        }
      }
      for (const c of topCandidates) {
        attachSurface(c);
      }

      setActiveCount((prev) => (prev === surfaces.size ? prev : surfaces.size));
      ensureRenderLoop();
    };

    // Debounced MutationObserver (avoids synchronous 60fps layout scans on every UI tick!)
    let scanTimeout: number | null = null;
    let scanTimer: number | null = null;
    const startScanTimer = () => {
      if (scanTimer !== null || unmounted || document.hidden || !prefsRef.current.enabled) return;
      scanTimer = window.setInterval(scanDom, 900);
    };
    const stopScanTimer = () => {
      if (scanTimer !== null) {
        window.clearInterval(scanTimer);
        scanTimer = null;
      }
    };
    const scheduleScan = () => {
      if (document.hidden || scanTimeout !== null) return;
      scanTimeout = window.setTimeout(() => {
        scanTimeout = null;
        if (document.hidden || unmounted) return;
        syncOverlayVisibility();
        scanDom();
      }, 80);
    };

    const markAllGeomDirty = () => {
      for (const s of surfaces.values()) {
        s.geomDirty = true;
      }
    };

    const nodeTouchesCanvasOrSurface = (node: Node | null): boolean => {
      if (!node) return false;
      if (node instanceof HTMLCanvasElement) {
        return node.getAttribute('data-webgl2-output') !== 'true';
      }
      if (node instanceof HTMLElement) {
        if (node.getAttribute('data-webgl2-output') === 'true') return false;
        if (
          node.hasAttribute('data-webgl2-scene') ||
          node.hasAttribute('data-webgl2-ignore') ||
          node.hasAttribute('data-engine')
        ) {
          return true;
        }
        for (const [src, s] of surfaces.entries()) {
          if (node === src || node === s.parentEl || node.contains(src)) {
            return true;
          }
        }
        if (
          node.childElementCount > 0 &&
          node.querySelector('canvas:not([data-webgl2-output="true"])') !== null
        ) {
          return true;
        }
      }
      return false;
    };

    const OVERLAY_ATTR_SELECTOR =
      '[data-touch-edit-mode], [data-title-screen], [data-fullscreen-minigame], [role="dialog"], [role="alertdialog"]';

    const nodeTouchesOverlayAttr = (node: Node | null): boolean => {
      if (!(node instanceof HTMLElement)) return false;
      if (node.getAttribute('data-webgl2-output') === 'true') return false;
      if (
        node.hasAttribute('data-touch-edit-mode') ||
        node.hasAttribute('data-title-screen') ||
        node.hasAttribute('data-fullscreen-minigame')
      ) {
        return true;
      }
      const role = node.getAttribute('role');
      if (role === 'dialog' || role === 'alertdialog') {
        return true;
      }
      if (node.childElementCount > 0 && node.querySelector(OVERLAY_ATTR_SELECTOR) !== null) {
        return true;
      }
      return false;
    };

    const onWindowResize = () => {
      markAllGeomDirty();
      scheduleScan();
    };

    const onScroll = () => {
      if (surfaces.size > 0) {
        markAllGeomDirty();
      }
    };

    const onPrefsChanged = (e: Event) => {
      const detail = (e as CustomEvent<WebGL2UserPrefs>).detail;
      if (detail) {
        prefsRef.current = detail;
      }
      if (prefsRef.current.enabled) {
        startScanTimer();
      } else {
        stopScanTimer();
      }
      scanDom();
      ensureRenderLoop();
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopRenderLoop();
        stopScanTimer();
        if (scanTimeout !== null) {
          window.clearTimeout(scanTimeout);
          scanTimeout = null;
        }
      } else {
        markAllGeomDirty();
        scanDom();
        startScanTimer();
        ensureRenderLoop();
      }
    };

    const mo = new MutationObserver((records) => {
      let shouldScan = false;
      let geomDirty = false;
      const enabled = prefsRef.current.enabled;
      for (const rec of records) {
        const target = rec.target as HTMLElement | null;
        if (target?.getAttribute?.('data-webgl2-output') === 'true') continue;
        if (rec.type === 'attributes') {
          shouldScan = true;
          if (
            enabled &&
            !geomDirty &&
            (rec.attributeName?.startsWith('data-webgl2-') ||
              nodeTouchesCanvasOrSurface(target))
          ) {
            geomDirty = true;
          }
        } else if (rec.type === 'childList') {
          if (enabled && target) {
            for (const s of surfaces.values()) {
              if (s.parentEl === target) {
                s.geomDirty = true;
              }
            }
          }
          for (let i = 0; i < rec.addedNodes.length; i++) {
            const added = rec.addedNodes[i];
            if (enabled && nodeTouchesCanvasOrSurface(added)) {
              shouldScan = true;
              geomDirty = true;
            } else if (nodeTouchesOverlayAttr(added)) {
              shouldScan = true;
            }
          }
          for (let i = 0; i < rec.removedNodes.length; i++) {
            const removed = rec.removedNodes[i];
            if (enabled && nodeTouchesCanvasOrSurface(removed)) {
              shouldScan = true;
              geomDirty = true;
            } else if (nodeTouchesOverlayAttr(removed)) {
              shouldScan = true;
            }
          }
        }
      }
      if (geomDirty) {
        markAllGeomDirty();
      }
      if (shouldScan) {
        scheduleScan();
      }
    });
    mo.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [
        'data-webgl2-scene',
        'data-webgl2-ignore',
        'data-engine',
        'data-touch-edit-mode',
        'data-title-screen',
        'data-fullscreen-minigame',
        'data-px-fullscreen',
        'data-no-scrim',
        'data-cameo-dialog',
        'aria-modal',
        'role',
      ],
    });

    const rootMo = new MutationObserver(() => {
      syncOverlayVisibility();
      scheduleScan();
    });
    rootMo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-title-screen-open'],
    });

    const unsubDialogs = subscribeVisibleDialogs(() => {
      syncOverlayVisibility();
      scheduleScan();
    });

    startScanTimer();
    window.addEventListener('resize', onWindowResize);
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener(WEBGL2_PREFS_EVENT, onPrefsChanged);
    document.addEventListener('visibilitychange', onVisibilityChange);
    scanDom();

    return () => {
      unmounted = true;
      stopRenderLoop();
      stopScanTimer();
      if (scanTimeout !== null) {
        window.clearTimeout(scanTimeout);
        scanTimeout = null;
      }
      window.removeEventListener('resize', onWindowResize);
      window.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener(WEBGL2_PREFS_EVENT, onPrefsChanged);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      mo.disconnect();
      rootMo.disconnect();
      unsubDialogs();
      detachAll();
    };
  }, [supported]);

  if (!supported || hiddenByOverlay) return null;

  const formattedGpuName = formatGpuDisplayName(gpuName);

  return (
    <div
      ref={widgetRef}
      data-px-theme="dungeon"
      data-webgl2-control="true"
      style={{
        right: 'max(var(--safe-right, 0px), calc(max(0px, (100vw - min(100vw, 100dvh * 16 / 9)) / 2) + 6px))',
      }}
      className="fixed top-[44%] z-[45] flex -translate-y-1/2 items-center select-none [@media(max-height:520px)]:top-[44%] [@media(max-height:520px)]:-translate-y-1/2 [@media(orientation:portrait)_and_(max-width:767px)]:top-[calc(max(0.5rem,var(--safe-top))+52px)] [@media(orientation:portrait)_and_(max-width:767px)]:translate-y-0"
    >
      {panelOpen && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="画质管线设置"
          data-webgl2-panel="true"
          data-no-fullscreen="true"
          className="px-modal absolute right-full top-1/2 mr-1.5 flex max-h-[calc(100dvh-4.5rem-var(--safe-top)-var(--safe-bottom))] w-[256px] max-w-[calc(100vw-3.25rem)] -translate-y-1/2 flex-col [@media(max-height:520px)]:top-1/2 [@media(max-height:520px)]:-translate-y-1/2 [@media(orientation:portrait)_and_(max-width:767px)]:top-0 [@media(orientation:portrait)_and_(max-width:767px)]:translate-y-0"
        >
          <div className="px-modal-head flex-nowrap py-1.5 px-2.5">
            <div className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[#fbbf24]" />
              <span className="text-[11px] font-black">画质管线</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setPanelOpen(false);
                toggleBtnRef.current?.focus();
              }}
              className="px-close h-6 w-6 min-h-6 min-w-6"
              aria-label="关闭画质管线设置"
              title="关闭面板"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold">
              WebGL2 渲染
            </span>
            <button
              type="button"
              aria-pressed={prefs.enabled}
              onClick={() => updatePrefs({ ...prefs, enabled: !prefs.enabled })}
              className={`px-btn ${prefs.enabled ? 'px-btn-accent' : ''}`}
            >
              {prefs.enabled ? (
                <span className="inline-flex items-center gap-1">
                  <Zap className="h-3 w-3" />
                  <span>开启</span>
                </span>
              ) : (
                '2D'
              )}
            </button>
          </div>

          <div className="mt-2 grid grid-cols-3 gap-1">
            {(['hd2d', 'cinematic', 'crisp'] as const).map((m) => (
              <button
                key={m}
                type="button"
                disabled={!prefs.enabled}
                onClick={() => updatePrefs({ ...prefs, mode: m })}
                aria-pressed={prefs.mode === m && prefs.enabled}
                data-active={prefs.mode === m && prefs.enabled}
                className="px-btn px-1 py-1 text-[10px] disabled:opacity-45"
                title={MODE_LABELS[m].desc}
              >
                {MODE_LABELS[m].title}
              </button>
            ))}
          </div>

          <div className="mt-2 flex items-center justify-between gap-1.5">
            <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-bold opacity-85">
              <Monitor className="h-3 w-3" />
              <span>复古CRT</span>
            </span>
            <div className="grid grid-cols-3 gap-1">
              {([
                { id: 'off', label: '关闭' },
                { id: 'subtle', label: '轻度' },
                { id: 'classic', label: '经典' },
              ] as const).map((c) => {
                const active = (prefs.crtLevel ?? 'off') === c.id && prefs.enabled;
                return (
                  <button
                    key={c.id}
                    type="button"
                    disabled={!prefs.enabled}
                    onClick={() => updatePrefs({ ...prefs, crtLevel: c.id as WebGL2CrtLevel })}
                    aria-pressed={active}
                    data-active={active}
                    className="px-btn !min-h-[24px] px-1.5 py-0.5 text-[10px] whitespace-nowrap disabled:opacity-45"
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="px-card mt-2 px-2 py-1.5 text-[10px] leading-snug opacity-90">
            <div>
              {prefs.enabled ? `WebGL2 运行中 (${activeCount})` : '原版 2D 模式'}
            </div>
            <div className="mt-0.5 break-words text-[10px] leading-snug opacity-75" title={gpuName}>
              {formattedGpuName}
            </div>
            {reducedMotion && (
              <div className="mt-0.5 text-[10px] text-amber-200/80">
                已适配系统减弱动态效果
              </div>
            )}
          </div>
          </div>
        </div>
      )}

      {/* Compact Pixel Bevel Bottom-Right Corner Micro Toggle */}
      <button
        ref={toggleBtnRef}
        type="button"
        onClick={() => setPanelOpen((v) => !v)}
        aria-label="画质与渲染设置"
        aria-expanded={panelOpen}
        aria-haspopup="dialog"
        title={
          prefs.enabled
            ? `WebGL2 (${MODE_LABELS[prefs.mode].title})`
            : '原版 2D（点击切换画质）'
        }
        className={`px-btn px-btn-icon transition-opacity ${
          panelOpen ? 'px-btn-accent opacity-100' : 'opacity-60 hover:opacity-100'
        }`}
      >
        <Zap className={`h-3.5 w-3.5 ${prefs.enabled ? 'fill-amber-300/40' : ''}`} />
      </button>
    </div>
  );
};
