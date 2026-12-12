/**
 * GlobalWebGL2Runtime.tsx — Site-Wide WebGL2 GPU Stage Compositor & Live A/B Control Badge
 *
 * Automatically upgrades every active 2D pixel-art scene & game canvas across the entire site
 * into a hardware-accelerated `#version 300 es` WebGL2 HD-2D render surface (multi-pass FBO bloom,
 * Sobel micro-normal relief, 4×4 Bayer ordered dithering, water shimmer, cool/warm filmic grading)
 * while preserving 100% of existing mouse/touch hitboxes, SVG overlays, HUDs, modals, and 0-crash fallback.
 *
 * Includes a compact live toggle badge (`⚡ WebGL2` / `🎨 原版 2D`) so players can A/B compare
 * WebGL2 vs Canvas 2D in real time on any scene!
 */

import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, Sliders, X } from 'lucide-react';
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

interface AttachedSurface {
  source: HTMLCanvasElement;
  output: HTMLCanvasElement;
  engine: WebGL2PixelEngine;
  profile: WebGL2SceneProfileId;
  prevOpacity: string;
  prevParentPosition: string | null;
  parentEl: HTMLElement | null;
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

  // Fallback heuristics for any secondary/mini-game canvas that hasn't set data-webgl2-scene explicitly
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
  // Skip full-screen transparent particle overlays (fixed + pointer-events: none) unless explicitly opted in
  if (
    !canvas.hasAttribute('data-webgl2-scene') &&
    style.position === 'fixed' &&
    style.pointerEvents === 'none'
  ) {
    return false;
  }

  // Safely skip any Three.js / WebGL canvas: per HTML5 spec, getContext('2d') returns null on a WebGL canvas
  try {
    if (!canvas.getContext('2d')) return false;
  } catch {
    return false;
  }

  return true;
}

function syncOutputGeometry(s: AttachedSurface): void {
  const { source, output } = s;
  const cs = window.getComputedStyle(source);
  const w = source.offsetWidth;
  const h = source.offsetHeight;
  const l = source.offsetLeft;
  const t = source.offsetTop;

  output.style.left = `${l}px`;
  output.style.top = `${t}px`;
  output.style.width = `${w}px`;
  output.style.height = `${h}px`;
  output.style.borderRadius = cs.borderRadius;
  output.style.zIndex = cs.zIndex === 'auto' ? '0' : cs.zIndex;
  output.style.transform = cs.transform === 'none' ? '' : cs.transform;
  output.style.transformOrigin = cs.transformOrigin;
}

const MODE_LABELS: Record<WebGL2QualityMode, { title: string; desc: string }> = {
  hd2d: { title: 'HD-2D 标准', desc: '均衡辉光 + 微浮雕 + 像素拜耳抖动' },
  cinematic: { title: '电影浓郁', desc: '强化暖冷光影、强辉光与体积光束' },
  crisp: { title: '柔和清透', desc: '轻度微浮雕与柔和边缘提亮' },
};

export const GlobalWebGL2Runtime: React.FC = () => {
  const [supported] = useState<boolean>(() => isWebGL2Supported());
  const [prefs, setPrefs] = useState<WebGL2UserPrefs>(() => loadWebGL2Prefs());
  const [panelOpen, setPanelOpen] = useState(false);
  const [activeCount, setActiveCount] = useState(0);
  const [gpuName, setGpuName] = useState('WebGL2 GPU');

  const prefsRef = useRef<WebGL2UserPrefs>(prefs);
  prefsRef.current = prefs;
  const surfacesRef = useRef<Map<HTMLCanvasElement, AttachedSurface>>(new Map());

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
      // Keep max 2 concurrent WebGL2 contexts to respect browser GPU limits cleanly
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
      };
      syncOutputGeometry(surface);
      surfaces.set(source, surface);
      if (engine.rendererName) {
        setGpuName(engine.rendererName);
      }
    };

    const scanDom = () => {
      if (!prefsRef.current.enabled) {
        if (surfaces.size > 0) detachAll();
        return;
      }

      // 1. Prune disconnected or hidden surfaces
      for (const [src, s] of Array.from(surfaces.entries())) {
        if (!isEligibleSceneCanvas(src)) {
          detachSurface(src);
        } else {
          s.profile = inferSceneProfile(src);
        }
      }

      // 2. Discover visible eligible scene canvases (prefer explicitly tagged canvases, largest first)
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
      // Detach any surface not in the top 2 active scenes
      for (const src of Array.from(surfaces.keys())) {
        if (!topCandidates.includes(src)) {
          detachSurface(src);
        }
      }
      for (const c of topCandidates) {
        attachSurface(c);
      }

      setActiveCount(surfaces.size);
    };

    const mo = new MutationObserver(() => {
      scanDom();
    });
    mo.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-webgl2-scene', 'data-webgl2-ignore', 'style', 'class'],
    });

    const scanTimer = window.setInterval(scanDom, 450);
    scanDom();

    let rafId = 0;
    const renderLoop = (nowMs: number) => {
      if (prefsRef.current.enabled && surfaces.size > 0) {
        const tSec = nowMs * 0.001;
        const mode = prefsRef.current.mode;
        for (const s of surfaces.values()) {
          if (!s.source.isConnected) continue;
          syncOutputGeometry(s);
          const params = resolveModeParams(s.profile, mode);
          s.engine.renderFromSource(s.source, tSec, params);
        }
      }
      rafId = window.requestAnimationFrame(renderLoop);
    };
    rafId = window.requestAnimationFrame(renderLoop);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearInterval(scanTimer);
      mo.disconnect();
      detachAll();
    };
  }, [supported]);

  if (!supported) return null;

  return (
    <div className="fixed top-1.5 left-1/2 z-[45] flex -translate-x-1/2 flex-col items-center gap-1.5 select-none [@media(max-height:460px)]:top-0.5">
      <div className="flex items-center gap-1 rounded-full border border-cyan-400/55 bg-slate-950/78 px-2 py-0.5 text-[10px] font-black text-cyan-100 shadow-lg backdrop-blur-xs">
        <button
          type="button"
          onClick={() => updatePrefs({ ...prefs, enabled: !prefs.enabled })}
          title={prefs.enabled ? '点击切回原版 Canvas 2D 实时对比' : '点击开启 WebGL2 HD-2D GPU 渲染'}
          className="inline-flex items-center gap-1 hover:text-white"
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              prefs.enabled ? 'bg-emerald-400' : 'bg-slate-500'
            }`}
          />
          <span>{prefs.enabled ? '⚡ WebGL2' : '🎨 2D原版'}</span>
        </button>
        <span className="h-2.5 w-px bg-slate-700" aria-hidden="true" />
        <button
          type="button"
          onClick={() => setPanelOpen((v) => !v)}
          title="WebGL2 画质与对比设置"
          className="rounded p-0.5 text-cyan-300 hover:bg-slate-800 hover:text-white"
        >
          <Sliders className="h-3 w-3" />
        </button>
      </div>

      {panelOpen && (
        <div className="w-60 rounded-xl border-2 border-cyan-400/70 bg-slate-950/95 p-2.5 text-slate-100 shadow-2xl backdrop-blur-xs">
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
              className={`rounded-lg border px-2 py-0.5 text-[11px] font-black transition ${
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
                className={`rounded-lg border px-1.5 py-1 text-center text-[10px] font-black transition ${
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
                {prefs.enabled ? `WebGL2 #300es 运行中 (${activeCount} 画布)` : '已暂停 · 当前为原版 Canvas 2D'}
              </span>
            </div>
            <div className="truncate text-[9.5px] text-slate-500" title={gpuName}>
              GPU: {gpuName}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
