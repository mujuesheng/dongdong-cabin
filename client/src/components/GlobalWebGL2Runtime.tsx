/**
 * GlobalWebGL2Runtime.tsx — Site-Wide WebGL2 GPU Stage Compositor & Non-Intrusive Edge Control
 *
 * Automatically upgrades every active 2D pixel-art scene & game canvas across the entire site
 * into a hardware-accelerated `#version 300 es` WebGL2 HD-2D render surface while preserving
 * 100% of existing mouse/touch hitboxes, SVG overlays, HUDs, modals, and 0-crash fallback.
 *
 * Docked as a tiny translucent `⚡` micro-tab at the mid-right viewport edge (zero overlap with
 * top HUD bars, minimaps, mystery headers, or bottom virtual gamepads across all viewports!).
 */

import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, X, Zap } from 'lucide-react';
import {
  WebGL2PixelEngine,
  isWebGL2Supported,
} from '../lib/webgl2/WebGL2PixelEngine';
import {
  WEBGL2_PREFS_EVENT,
  loadWebGL2Prefs,
  resolveModeParams,
  saveWebGL2Prefs,
  type WebGL2QualityMode,
  type WebGL2SceneProfileId,
  type WebGL2UserPrefs,
} from '../lib/webgl2/webgl2Config';

interface SurfaceGeometryCache {
  l: number;
  t: number;
  w: number;
  h: number;
  br: string;
  z: string;
  tf: string;
  tfo: string;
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

function isEligibleSceneCanvas(canvas: HTMLCanvasElement): boolean {
  if (!canvas.isConnected) return false;
  if (canvas.getAttribute('data-webgl2-output') === 'true') return false;
  if (canvas.getAttribute('data-webgl2-ignore') === 'true') return false;
  if (canvas.getAttribute('data-engine')?.includes('three')) return false;

  const rect = canvas.getBoundingClientRect();
  if (rect.width < 320 || rect.height < 180) return false;
  if (canvas.width < 240 || canvas.height < 140) return false;

  const style = window.getComputedStyle(canvas);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  if (
    !canvas.hasAttribute('data-webgl2-scene') &&
    style.position === 'fixed' &&
    style.pointerEvents === 'none'
  ) {
    return false;
  }

  try {
    if (!canvas.getContext('2d')) return false;
  } catch {
    return false;
  }

  return true;
}

function syncOutputGeometry(s: AttachedSurface): { w: number; h: number } {
  const { source, output, geom } = s;
  const w = source.offsetWidth;
  const h = source.offsetHeight;
  const l = source.offsetLeft;
  const t = source.offsetTop;

  // Fast path: only read computed style & mutate DOM when box geometry actually changed!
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

  // Only re-sync borderRadius/zIndex/transform when needed (initially empty or on resize)
  if (!geom.z || geom.w !== w || geom.h !== h) {
    const cs = window.getComputedStyle(source);
    const br = cs.borderRadius;
    const z = cs.zIndex === 'auto' ? '0' : cs.zIndex;
    const tf = cs.transform === 'none' ? '' : cs.transform;
    const tfo = cs.transformOrigin;
    if (geom.br !== br) {
      output.style.borderRadius = br;
      geom.br = br;
    }
    if (geom.z !== z) {
      output.style.zIndex = z;
      geom.z = z;
    }
    if (geom.tf !== tf) {
      output.style.transform = tf;
      geom.tf = tf;
    }
    if (geom.tfo !== tfo) {
      output.style.transformOrigin = tfo;
      geom.tfo = tfo;
    }
  }

  return { w, h };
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
  const [hiddenByTouchEditor, setHiddenByTouchEditor] = useState(false);

  const prefsRef = useRef<WebGL2UserPrefs>(prefs);
  prefsRef.current = prefs;
  const surfacesRef = useRef<Map<HTMLCanvasElement, AttachedSurface>>(new Map());
  const widgetRef = useRef<HTMLDivElement | null>(null);

  const updatePrefs = (next: WebGL2UserPrefs) => {
    setPrefs(next);
    prefsRef.current = next;
    saveWebGL2Prefs(next);
  };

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
      if (e.key === 'Escape') setPanelOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [panelOpen]);

  useEffect(() => {
    if (!supported) return;

    const surfaces = surfacesRef.current;

    const detachSurface = (source: HTMLCanvasElement) => {
      const s = surfaces.get(source);
      if (!s) return;
      s.engine.dispose();
      s.output.remove();
      source.style.opacity = s.prevOpacity;
      if (s.parentEl && s.prevParentPosition !== null) {
        s.parentEl.style.position = s.prevParentPosition;
      }
      surfaces.delete(source);
    };

    const detachAll = () => {
      for (const src of Array.from(surfaces.keys())) {
        detachSurface(src);
      }
      setActiveCount(0);
    };

    const attachSurface = (source: HTMLCanvasElement) => {
      if (surfaces.has(source)) return;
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
      output.style.display = 'block';
      output.style.boxSizing = 'border-box';

      source.insertAdjacentElement('afterend', output);
      const engine = new WebGL2PixelEngine(output);
      if (!engine.isReady) {
        output.remove();
        if (prevParentPosition !== null) parentEl.style.position = prevParentPosition;
        return;
      }

      const prevOpacity = source.style.opacity;
      source.style.opacity = '0';

      const surface: AttachedSurface = {
        source,
        output,
        engine,
        profile: inferSceneProfile(source),
        prevOpacity,
        prevParentPosition,
        parentEl,
        geom: { l: -1, t: -1, w: -1, h: -1, br: '', z: '', tf: '', tfo: '' },
      };
      syncOutputGeometry(surface);
      surfaces.set(source, surface);
      if (engine.rendererName) {
        setGpuName(engine.rendererName);
      }
    };

    const scanDom = () => {
      const editingTouch = Boolean(document.querySelector('[data-touch-edit-mode="true"]'));
      setHiddenByTouchEditor((prev) => (prev === editingTouch ? prev : editingTouch));

      if (!prefsRef.current.enabled) {
        if (surfaces.size > 0) detachAll();
        return;
      }

      for (const [src, s] of Array.from(surfaces.entries())) {
        if (!isEligibleSceneCanvas(src)) {
          detachSurface(src);
        } else {
          s.profile = inferSceneProfile(src);
        }
      }

      const allCanvases = Array.from(document.querySelectorAll('canvas'));
      const candidates = allCanvases.filter((c) => isEligibleSceneCanvas(c));
      candidates.sort((a, b) => {
        const aExp = a.hasAttribute('data-webgl2-scene') ? 1 : 0;
        const bExp = b.hasAttribute('data-webgl2-scene') ? 1 : 0;
        if (aExp !== bExp) return bExp - aExp;
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        return rb.width * rb.height - ra.width * ra.height;
      });

      const topCandidates = candidates.slice(0, 2);
      for (const src of Array.from(surfaces.keys())) {
        if (!topCandidates.includes(src)) {
          detachSurface(src);
        }
      }
      for (const c of topCandidates) {
        attachSurface(c);
      }

      setActiveCount((prev) => (prev === surfaces.size ? prev : surfaces.size));
    };

    // Debounced MutationObserver (avoids synchronous 60fps layout scans on every UI tick!)
    let scanTimeout: number | null = null;
    const scheduleScan = () => {
      if (scanTimeout !== null) return;
      scanTimeout = window.setTimeout(() => {
        scanTimeout = null;
        scanDom();
      }, 80);
    };

    const mo = new MutationObserver((records) => {
      for (const rec of records) {
        const target = rec.target as HTMLElement | null;
        if (target?.getAttribute?.('data-webgl2-output') === 'true') continue;
        scheduleScan();
        return;
      }
    });
    mo.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-webgl2-scene', 'data-webgl2-ignore', 'data-touch-edit-mode'],
    });

    const scanTimer = window.setInterval(scanDom, 900);
    window.addEventListener('resize', scheduleScan);
    scanDom();

    let rafId = 0;
    const renderLoop = (nowMs: number) => {
      if (prefsRef.current.enabled && surfaces.size > 0) {
        const tSec = nowMs * 0.001;
        const mode = prefsRef.current.mode;
        for (const s of surfaces.values()) {
          if (!s.source.isConnected) continue;
          const { w, h } = syncOutputGeometry(s);
          const params = resolveModeParams(s.profile, mode);
          s.engine.renderFromSource(s.source, tSec, params, w, h);
        }
      }
      rafId = window.requestAnimationFrame(renderLoop);
    };
    rafId = window.requestAnimationFrame(renderLoop);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearInterval(scanTimer);
      if (scanTimeout !== null) window.clearTimeout(scanTimeout);
      window.removeEventListener('resize', scheduleScan);
      mo.disconnect();
      detachAll();
    };
  }, [supported]);

  if (!supported || hiddenByTouchEditor) return null;

  return (
    <div
      ref={widgetRef}
      data-webgl2-control="true"
      className="fixed top-1/2 right-1.5 z-[45] flex -translate-y-1/2 items-center gap-1.5 select-none"
    >
      {panelOpen && (
        <div className="w-[244px] rounded-xl border-2 border-cyan-400/75 bg-slate-950/95 p-2.5 text-slate-100 shadow-2xl backdrop-blur-xs">
          <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
            <div className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
              <span className="text-xs font-black text-cyan-200">WebGL2 GPU 渲染管线</span>
            </div>
            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              title="关闭面板"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-300">
              实时切换（对比原版 2D）
            </span>
            <button
              type="button"
              onClick={() => updatePrefs({ ...prefs, enabled: !prefs.enabled })}
              className={`whitespace-nowrap rounded-lg border px-2 py-0.5 text-[11px] font-black transition ${
                prefs.enabled
                  ? 'border-emerald-400/80 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                  : 'border-slate-600 bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {prefs.enabled ? '⚡ 已开启' : '🎨 原版2D'}
            </button>
          </div>

          <div className="mt-2 grid grid-cols-3 gap-1">
            {(['hd2d', 'cinematic', 'crisp'] as const).map((m) => (
              <button
                key={m}
                type="button"
                disabled={!prefs.enabled}
                onClick={() => updatePrefs({ ...prefs, mode: m })}
                className={`whitespace-nowrap rounded-lg border px-1.5 py-1 text-center text-[10px] font-black transition ${
                  prefs.mode === m && prefs.enabled
                    ? 'border-cyan-300 bg-cyan-500/25 text-cyan-100'
                    : 'border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-500 hover:text-slate-200 disabled:opacity-45'
                }`}
                title={MODE_LABELS[m].desc}
              >
                {MODE_LABELS[m].title}
              </button>
            ))}
          </div>

          <div className="mt-2 rounded-lg border border-slate-800 bg-slate-900/80 px-2 py-1 text-[10px] leading-snug text-slate-400">
            <div>
              状态：
              <span className={prefs.enabled ? 'font-bold text-emerald-300' : 'text-amber-300'}>
                {prefs.enabled ? `WebGL2 #300es 运行中 (${activeCount} 画布)` : '已暂停 · 原版 Canvas 2D'}
              </span>
            </div>
            <div className="truncate text-[9.5px] text-slate-500" title={gpuName}>
              GPU: {gpuName}
            </div>
          </div>
        </div>
      )}

      {/* Ultra-Compact Translucent Right-Edge Micro Pill (Zero Overlap with Top HUD & Bottom Controls!) */}
      <button
        type="button"
        onClick={() => setPanelOpen((v) => !v)}
        aria-label="WebGL2 画质与渲染设置"
        title={
          prefs.enabled
            ? `WebGL2 GPU 渲染中 (${MODE_LABELS[prefs.mode].title}) · 点击打开画质与 2D 对比面板`
            : '当前为原版 Canvas 2D · 点击开启 WebGL2 GPU 渲染'
        }
        className={`flex h-7 w-7 items-center justify-center rounded-full border shadow-lg backdrop-blur-xs transition-all ${
          panelOpen
            ? 'scale-105 border-cyan-300 bg-cyan-950/92 text-cyan-100 shadow-[0_0_16px_rgba(34,211,238,0.45)]'
            : prefs.enabled
            ? 'border-cyan-400/50 bg-slate-950/62 text-cyan-300/90 opacity-75 hover:opacity-100 hover:border-cyan-300 hover:text-white'
            : 'border-slate-500/60 bg-slate-950/62 text-slate-400 opacity-75 hover:opacity-100 hover:text-white'
        }`}
      >
        <Zap className={`h-3.5 w-3.5 ${prefs.enabled ? 'fill-cyan-400/35' : ''}`} />
      </button>
    </div>
  );
};
