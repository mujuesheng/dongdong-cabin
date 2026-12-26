import { useRef } from 'react';
import type { CharacterSpecies } from './character';

export type PoseBackdrop = (friends: readonly CharacterSpecies[]) => HTMLCanvasElement;
export type TakePhoto = (snapshot: string | null, zone: string, backdrop?: PoseBackdrop) => void;

function newLayer(source: HTMLCanvasElement): CanvasRenderingContext2D | null {
  const layer = document.createElement('canvas');
  layer.width = source.width;
  layer.height = source.height;
  const ctx = layer.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;
  return ctx;
}

// Only the shutter frame is rendered offscreen. Keep the unposed shot intact and
// separate named actors in depth order so the studio can omit just its cast.
function captureFrame(canvas: HTMLCanvasElement, done: (backdrop?: PoseBackdrop) => void) {
  const base = newLayer(canvas);
  if (!base) return null;
  const layers: { canvas: HTMLCanvasElement; actor?: string }[] = [{ canvas: base.canvas }];
  return {
    ctx: base,
    layer(actor?: string): CanvasRenderingContext2D {
      const ctx = newLayer(canvas);
      if (!ctx) {
        base.setTransform(2, 0, 0, 2, 0, 0);
        return base;
      }
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      layers.push({ canvas: ctx.canvas, actor });
      return ctx;
    },
    finish() {
      done((friends) => {
        const out = newLayer(canvas);
        if (!out) {
          // Never return a shared layer or live scene canvas (callers zero returned canvases on cleanup)
          return document.createElement('canvas');
        }
        for (const layer of layers) {
          if (!layer.actor || !friends.some((sp) => sp === layer.actor)) {
            out.drawImage(layer.canvas, 0, 0);
          }
        }
        return out.canvas;
      });
    },
  };
}

export function usePhotoCapture() {
  const pending = useRef<((backdrop?: PoseBackdrop) => void) | null>(null);
  return {
    request(canvas: HTMLCanvasElement | null, zone: string, onTakePhoto: TakePhoto) {
      if (!canvas) return onTakePhoto(null, zone);
      let snapshot: string;
      try {
        snapshot = canvas.toDataURL('image/png');
      } catch {
        return onTakePhoto(null, zone);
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
