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
    const rafRef = useRef<number | null>(null);
    const lastTsRef = useRef<number>(0);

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
        if (!canvas || pool.length === 0) {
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
        updateKoiParticles(pool, dtSec);

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, w, h);
          renderKoiParticles(ctx, pool, ts);
        }

        if (pool.length > 0) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
          lastTsRef.current = 0;
        }
      },
      [syncCanvasSize]
    );

    const wakeLoop = useCallback(() => {
      if (rafRef.current === null && poolRef.current.length > 0) {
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
          emitKoiBurst(poolRef.current, x, y, color, {
            count: opts?.count ?? 14,
            speed: opts?.speed ?? 120,
            kind: opts?.kind,
            withPaw: opts?.withPaw,
          });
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
      }),
      [resolveCoords, syncCanvasSize, wakeLoop]
    );

    useEffect(() => {
      return () => {
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        poolRef.current.length = 0;
      };
    }, []);

    return (
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 h-full w-full ${zIndexClass} ${className}`}
      />
    );
  }
);
