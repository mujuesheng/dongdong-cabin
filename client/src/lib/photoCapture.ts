import { useRef } from 'react';
import type { CharacterSpecies } from './character';

export type PoseBackdrop = ((friends: readonly CharacterSpecies[]) => HTMLCanvasElement) & {
  dispose?: () => void;
};
export type TakePhoto = (snapshot: string | null, zone: string, backdrop?: PoseBackdrop) => void;

function newLayer(width: number, height: number): CanvasRenderingContext2D | null {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }
  const layer = document.createElement('canvas');
  layer.width = width;
  layer.height = height;
  const ctx = layer.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;
  return ctx;
}

function emptyCanvas(): HTMLCanvasElement {
  const empty = document.createElement('canvas');
  empty.width = 0;
  empty.height = 0;
  return empty;
}

// Only the shutter frame is rendered offscreen. Keep the unposed shot intact and
// separate named actors in depth order so the studio can omit just its cast.
function captureFrame(canvas: HTMLCanvasElement, done: (backdrop?: PoseBackdrop) => void) {
  const width = canvas.width;
  const height = canvas.height;
  const base = newLayer(width, height);
  if (!base) return null;
  const layers: { canvas: HTMLCanvasElement; actor?: string }[] = [{ canvas: base.canvas }];
  let disposed = false;
  return {
    ctx: base,
    layer(actor?: string): CanvasRenderingContext2D {
      const ctx = newLayer(width, height);
      if (!ctx) {
        base.setTransform(2, 0, 0, 2, 0, 0);
        return base;
      }
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      layers.push({ canvas: ctx.canvas, actor });
      return ctx;
    },
    finish() {
      const backdrop: PoseBackdrop = (friends) => {
        if (disposed) {
          return emptyCanvas();
        }
        const out = newLayer(width, height);
        if (!out) {
          // Never return a shared layer or live scene canvas (callers zero returned canvases on cleanup)
          return emptyCanvas();
        }
        for (const layer of layers) {
          if (layer.canvas.width <= 0 || layer.canvas.height <= 0) continue;
          if (!layer.actor || !friends.some((sp) => sp === layer.actor)) {
            out.drawImage(layer.canvas, 0, 0);
          }
        }
        return out.canvas;
      };
      backdrop.dispose = () => {
        if (disposed) return;
        disposed = true;
        for (const layer of layers) {
          layer.canvas.width = 0;
          layer.canvas.height = 0;
        }
        layers.length = 0;
      };
      done(backdrop);
    },
  };
}

export function usePhotoCapture() {
  const pending = useRef<((backdrop?: PoseBackdrop) => void) | null>(null);
  return {
    request(canvas: HTMLCanvasElement | null, zone: string, onTakePhoto: TakePhoto) {
      if (!canvas || canvas.width <= 0 || canvas.height <= 0) {
        onTakePhoto(null, zone);
        return;
      }
      let snapshot: string;
      try {
        snapshot = canvas.toDataURL('image/png');
      } catch {
        onTakePhoto(null, zone);
        return;
      }
      if (!snapshot.startsWith('data:image/')) {
        onTakePhoto(null, zone);
        return;
      }
      pending.current = (backdrop) => onTakePhoto(snapshot, zone, backdrop);
    },
    begin(canvas: HTMLCanvasElement) {
      const done = pending.current;
      if (!done) return null;
      pending.current = null;
      const frame = captureFrame(canvas, done);
      if (!frame) {
        done(undefined);
        return null;
      }
      return frame;
    },
  };
}
