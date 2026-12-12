import type { PixelFxMeta } from '../../core/index.js';
export const meta: PixelFxMeta;
export const create: ((opts: Record<string, unknown>) => {
  update?: (dt: number, opts: Record<string, unknown>) => void;
  draw: (p: unknown, t: number, opts: Record<string, unknown>) => void;
  drawBack?: (p: unknown, t: number, opts: Record<string, unknown>) => void;
}) | undefined;
export const draw: ((p: unknown, t: number, opts: Record<string, unknown>) => void) | undefined;
export const drawBack: ((p: unknown, t: number, opts: Record<string, unknown>) => void) | undefined;
