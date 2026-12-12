import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react';
import {
  emitKoiBurst,
  emitKoiElectricHit,
  emitKoiExplosion,
  emitKoiSplash,
  emitKoiVictoryShower,
  renderKoiParticles,
  updateKoiParticles,
  type KoiParticle,
  type KoiParticleKind,
} from '../lib/koiParticleEngine';
import {
  PixelFxManager,
  type PixelFxId,
  type PixelFxPaletteName,
  type PixelFxSpawnOptions,
} from '../lib/pixelfxEngine';

function pickPixelFxPaletteForColor(color: string): Extract<PixelFxPaletteName, 'holy' | 'gold' | 'fire' | 'ice' | 'arcane'> {
  const c = (color || '').trim().toLowerCase();
  let r = -1;
  let g = -1;
  let b = -1;

  if (c.startsWith('#')) {
    const hex = c.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      r = parseInt(hex[0] + hex[0], 16);
      g = parseInt(hex[1] + hex[1], 16);
      b = parseInt(hex[2] + hex[2], 16);
    } else if (hex.length >= 6) {
      r = parseInt(hex.slice(0, 2), 16);
      g = parseInt(hex.slice(2, 4), 16);
      b = parseInt(hex.slice(4, 6), 16);
    }
  } else {
    const m = c.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
    if (m) {
      r = Number(m[1]);
      g = Number(m[2]);
      b = Number(m[3]);
    }
  }

  if (r < 0 || Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return 'gold';
  }

  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const sat = max === 0 ? 0 : d / max;

  if (sat < 0.22) return 'holy';

  let hue = 0;
  if (d > 0) {
    if (max === rn) hue = ((gn - bn) / d) % 6;
    else if (max === gn) hue = (bn - rn) / d + 2;
    else hue = (rn - gn) / d + 4;
    hue = ((hue * 60) + 360) % 360;
  }

  if (hue >= 36 && hue < 68) return 'gold';
  if (hue >= 68 && hue < 162) return 'holy';
  if (hue >= 162 && hue < 248) return 'ice';
  if (hue >= 248 && hue < 332) return 'arcane';
  return 'fire';
}

export interface KoiOverlayHandle {
  /** Emit a multi-layered koi-density burst at normalized (0..1, 0..1) or pixel coords */
  burst: (
    nx: number,
    ny: number,
    color: string,
    opts?: { count?: number; speed?: number; kind?: KoiParticleKind; withPaw?: boolean; normalized?: boolean }
  ) => void;
  /** Emit fiery layered explosion */
  explosion: (nx: number, ny: number, color?: string, scale?: number, normalized?: boolean) => void;
  /** Emit sculpted koi-pond water splash */
  splash: (nx: number, ny: number, color?: string, count?: number, normalized?: boolean) => void;
  /** Emit crackling micro-lightning hit */
  electricHit: (nx: number, ny: number, color?: string, count?: number, normalized?: boolean) => void;
  /** Emit festive victory shower (gold coins, paw prints, fluttering ribbons & petals) */
  victoryShower: (nx?: number, ny?: number, count?: number, normalized?: boolean) => void;
  /** Emit from a DOM element's visual center inside this overlay */
  burstAtClientPoint: (
    clientX: number,
    clientY: number,
    color: string,
    opts?: { count?: number; speed?: number; kind?: KoiParticleKind; withPaw?: boolean }
  ) => void;
  /** Trigger a procedural pixelfx burst at normalized (0..1, 0..1) coordinates */
  triggerPixelFx?: (id: PixelFxId, normX: number, normY: number, opts?: PixelFxSpawnOptions) => void;
}

interface KoiParticleOverlayProps {
  className?: string;
  zIndexClass?: string;
}

/**
 * Lightweight, zero-idle-CPU, zero-shadowBlur transparent canvas overlay for DOM-based
 * board, card, tabletop, and quiz mini-games. Automatically sleeps when no particles
 * are alive and wakes instantly at 60 FPS on any burst call.
 */
export const KoiParticleOverlay = forwardRef<KoiOverlayHandle, KoiParticleOverlayProps>(
  function KoiParticleOverlay({ className = '', zIndexClass = 'z-40' }, ref) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const poolRef = useRef<KoiParticle[]>([]);
    const fxMgrRef = useRef<PixelFxManager | null>(null);
    const rafRef = useRef<number | null>(null);
    const lastTsRef = useRef<number>(0);

    const getFxMgr = useCallback(() => {
      if (!fxMgrRef.current) {
        fxMgrRef.current = new PixelFxManager(8);
      }
      return fxMgrRef.current;
    }, []);

    const syncCanvasSize = useCallback(() => {
      const canvas = canvasRef.current;
      if (!canvas) return { w: 640, h: 480 };
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      return { w, h, dpr };
    }, []);

    const tick = useCallback(
      (ts: number) => {
        const canvas = canvasRef.current;
        const pool = poolRef.current;
        const fxMgr = fxMgrRef.current;
        const fxActive = fxMgr ? fxMgr.count : 0;
        if (!canvas || (pool.length === 0 && fxActive === 0)) {
          if (canvas) {
            const ctx = canvas.getContext('2d');
            if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
          }
          rafRef.current = null;
          lastTsRef.current = 0;
          return;
        }

        const dtSec = lastTsRef.current ? Math.min(0.05, (ts - lastTsRef.current) / 1000) : 1 / 60;
        lastTsRef.current = ts;

        const { w, h, dpr = 1 } = syncCanvasSize();
        if (pool.length > 0) {
          updateKoiParticles(pool, dtSec);
        }
        if (fxMgr && fxMgr.count > 0) {
          fxMgr.update(dtSec);
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, w, h);
          if (pool.length > 0) {
            renderKoiParticles(ctx, pool, ts);
          }
          if (fxMgr && fxMgr.count > 0) {
            fxMgr.render(ctx, 0, 0, 1);
          }
        }

        if (pool.length > 0 || (fxMgr && fxMgr.count > 0)) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
          lastTsRef.current = 0;
        }
      },
      [syncCanvasSize]
    );

    const wakeLoop = useCallback(() => {
      const hasWork = poolRef.current.length > 0 || (fxMgrRef.current?.count ?? 0) > 0;
      if (rafRef.current === null && hasWork) {
        lastTsRef.current = performance.now();
        rafRef.current = requestAnimationFrame(tick);
      }
    }, [tick]);

    const resolveCoords = useCallback(
      (nx: number, ny: number, normalized = true) => {
        const { w, h } = syncCanvasSize();
        if (normalized) {
          return { x: nx * w, y: ny * h };
        }
        return { x: nx, y: ny };
      },
      [syncCanvasSize]
    );

    useImperativeHandle(
      ref,
      () => ({
        burst(nx, ny, color, opts) {
          const { x, y } = resolveCoords(nx, ny, opts?.normalized ?? true);
          const count = opts?.count ?? 14;
          emitKoiBurst(poolRef.current, x, y, color, {
            count,
            speed: opts?.speed ?? 120,
            kind: opts?.kind,
            withPaw: opts?.withPaw,
          });
          if (opts?.count && opts.count >= 24) {
            const palette = pickPixelFxPaletteForColor(color);
            if (opts.count >= 40) {
              getFxMgr().spawn('firework_burst', x, y, {
                palette,
                scale: 0.62,
                speed: 1.3,
                alpha: 0.92,
              });
            } else {
              // collect_burst pops 30px above its ground origin; shift y down to center it cleanly
              getFxMgr().spawn('collect_burst', x, y + 26, {
                palette,
                scale: 0.85,
                speed: 1.25,
                alpha: 0.94,
              });
            }
          }
          wakeLoop();
        },
        explosion(nx, ny, color = '#f97316', scale = 1, normalized = true) {
          const { x, y } = resolveCoords(nx, ny, normalized);
          emitKoiExplosion(poolRef.current, x, y, color, scale);
          wakeLoop();
        },
        splash(nx, ny, color = '#38bdf8', count = 14, normalized = true) {
          const { x, y } = resolveCoords(nx, ny, normalized);
          emitKoiSplash(poolRef.current, x, y, color, count);
          wakeLoop();
        },
        electricHit(nx, ny, color = '#38bdf8', count = 8, normalized = true) {
          const { x, y } = resolveCoords(nx, ny, normalized);
          emitKoiElectricHit(poolRef.current, x, y, color, count);
          wakeLoop();
        },
        victoryShower(nx = 0.5, ny = 0.72, count = 30, normalized = true) {
          const { x, y } = resolveCoords(nx, ny, normalized);
          emitKoiVictoryShower(poolRef.current, x, y, count);
          wakeLoop();
        },
        burstAtClientPoint(clientX, clientY, color, opts) {
          const canvas = canvasRef.current;
          if (!canvas) return;
          const rect = canvas.getBoundingClientRect();
          syncCanvasSize();
          const x = clientX - rect.left;
          const y = clientY - rect.top;
          emitKoiBurst(poolRef.current, x, y, color, {
            count: opts?.count ?? 12,
            speed: opts?.speed ?? 115,
            kind: opts?.kind,
            withPaw: opts?.withPaw,
          });
          wakeLoop();
        },
        triggerPixelFx(id, normX, normY, opts) {
          const { x, y } = resolveCoords(normX, normY, true);
          getFxMgr().spawn(id, x, y, opts);
          wakeLoop();
        },
      }),
      [getFxMgr, resolveCoords, syncCanvasSize, wakeLoop]
    );

    useEffect(() => {
      return () => {
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        poolRef.current.length = 0;
        fxMgrRef.current?.clear();
      };
    }, []);

    return (
      <canvas
        ref={canvasRef}
        data-webgl2-ignore="true"
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 h-full w-full ${zIndexClass} ${className}`}
      />
    );
  }
);
