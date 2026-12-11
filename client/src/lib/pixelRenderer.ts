import type { CharacterConfig, PetConfig } from './character';
import { getHiResCharacterSpriteCanvas } from './hiResCharacterSprites';
import { getHiResPetSpriteCanvas } from './hiResPetSprites';

// Deterministic lightweight hash for per-pixel texture variation (no flicker)
export function hash2d(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full || '888888', 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function shadeHex(hex: string, factor: number): string {
  const [r, g, b] = hexToRgb(hex);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const nr = factor >= 0 ? clamp(r + (255 - r) * factor) : clamp(r * (1 + factor));
  const ng = factor >= 0 ? clamp(g + (255 - g) * factor) : clamp(g * (1 + factor));
  const nb = factor >= 0 ? clamp(b + (255 - b) * factor) : clamp(b * (1 + factor));
  return `#${nr.toString(16).padStart(2, '0')}${ng.toString(16).padStart(2, '0')}${nb.toString(16).padStart(2, '0')}`;
}

export function px(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

export function rect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/**
 * Terraria-style 4-tone beveled pixel rectangle with crisp 1px dark outline,
 * top-left highlight rim, and bottom-right shadow rim.
 */
export function bevelRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  outline = '#23140e'
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const hi = shadeHex(base, 0.24);
  const sh = shadeHex(base, -0.26);

  ctx.fillStyle = outline;
  ctx.fillRect(rx, ry, rw, rh);
  if (rw > 2 && rh > 2) {
    ctx.fillStyle = base;
    ctx.fillRect(rx + 1, ry + 1, rw - 2, rh - 2);
    ctx.fillStyle = hi;
    ctx.fillRect(rx + 1, ry + 1, rw - 2, 1);
    ctx.fillRect(rx + 1, ry + 1, 1, rh - 3);
    ctx.fillStyle = sh;
    ctx.fillRect(rx + 1, ry + rh - 2, rw - 2, 1);
    ctx.fillRect(rx + rw - 2, ry + 2, 1, rh - 3);
  }
}

/**
 * Auto-applies a crisp 1px Terraria-style dark pixel outline around any non-transparent sprite canvas!
 */
function applyPixelOutline(src: HTMLCanvasElement, outlineHex = '#23140e'): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d')!;
  const sCtx = src.getContext('2d')!;
  const sData = sCtx.getImageData(0, 0, w, h).data;
  const [or, og, ob] = hexToRgb(outlineHex);
  const dImg = oCtx.createImageData(w, h);
  const dData = dImg.data;

  const isOpaque = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    return sData[(y * w + x) * 4 + 3] > 128;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (isOpaque(x, y)) {
        dData[i] = sData[i];
        dData[i + 1] = sData[i + 1];
        dData[i + 2] = sData[i + 2];
        dData[i + 3] = sData[i + 3];
      } else if (
        isOpaque(x - 1, y) ||
        isOpaque(x + 1, y) ||
        isOpaque(x, y - 1) ||
        isOpaque(x, y + 1)
      ) {
        dData[i] = or;
        dData[i + 1] = og;
        dData[i + 2] = ob;
        dData[i + 3] = 255;
      }
    }
  }
  oCtx.putImageData(dImg, 0, 0);
  return out;
}

// Sprite cache so rendering 60fps has near-zero CPU cost
const spriteCache = new Map<string, HTMLCanvasElement>();

/**
 * Renders a koi-fish-grade 72x96 hi-res pixel character sprite (2x native 1280x720 pixel density)
 * with radically distinct species anatomy (stature, build, head/jaw/muzzle, eyes, paws/hooves/claws,
 * wings, tails), dynamically fitted outfits & accessories, 4-frame walk cycle, and crisp 1px outline!
 */
export function getCharacterSpriteCanvas(
  config: CharacterConfig,
  walkPhase: number, // 0, 1, 2, 3
  sleepingHeadOnly = false
): HTMLCanvasElement {
  return getHiResCharacterSpriteCanvas(config, walkPhase, sleepingHeadOnly);
}

/**
 * Renders a koi-fish-grade 68x52 hi-res pixel pet sprite (2x native 1280x720 pixel density)
 * with 8 radically distinct species anatomies, curled sleeping & bouncy happy poses,
 * 4-frame species-specific walk gaits, dynamically anchored outfits, and crisp 1px outline!
 */
export function getPetSpriteCanvas(
  config: PetConfig,
  state: 'idle' | 'walking' | 'sleeping' | 'happy',
  walkPhase: number
): HTMLCanvasElement {
  return getHiResPetSpriteCanvas(config, state, walkPhase);
}

/**
 * Draws the 72x96 hi-res character onto the 640x360 world space (1:1 native on 1280x720 canvas!),
 * centered at feet (x, y) in the exact same 36x48 world footprint.
 */
export function drawWorldCharacter(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  config: CharacterConfig,
  facing: 'left' | 'right',
  moving: boolean,
  timeMs: number,
  sleepingHeadOnly = false
) {
  const phase = moving ? Math.floor(timeMs / 130) % 4 : 0;
  const sprite = getCharacterSpriteCanvas(config, phase, sleepingHeadOnly);

  if (!sleepingHeadOnly) {
    // Ground contact shadow (subtly tailored to species build width)
    const shadowHalfW =
      config.species === 'bear' || config.species === 'panda'
        ? 12
        : config.species === 'wolf'
        ? 11
        : config.species === 'bunny' || config.species === 'deer'
        ? 9
        : 10;
    ctx.fillStyle = 'rgba(20, 12, 8, 0.32)';
    ctx.fillRect(Math.round(x - shadowHalfW), Math.round(y - 2), shadowHalfW * 2, 4);
    ctx.fillRect(Math.round(x - (shadowHalfW - 2)), Math.round(y - 3), (shadowHalfW - 2) * 2, 6);
  }

  // Exact 36x48 world footprint preserves hitboxes, emotes & sleeping alignment at 2x native sharpness
  const drawW = 36;
  const drawH = 48;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (facing === 'left') {
    ctx.translate(Math.round(x + drawW / 2), Math.round(y - drawH + 3));
    ctx.scale(-1, 1);
    ctx.drawImage(sprite, 0, 0, drawW, drawH);
  } else {
    ctx.drawImage(sprite, Math.round(x - drawW / 2), Math.round(y - drawH + 3), drawW, drawH);
  }
  ctx.restore();
}

/**
 * Draws the 68x52 hi-res pet onto the 640x360 world space (1:1 native on 1280x720 canvas!),
 * centered at feet (x, y) in the exact original 34x26 world footprint.
 */
export function drawWorldPet(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  config: PetConfig,
  facing: 'left' | 'right',
  state: 'idle' | 'walking' | 'sleeping' | 'happy',
  timeMs: number
) {
  const phase = state === 'walking' ? Math.floor(timeMs / 150) % 4 : Math.floor(timeMs / 450) % 2;
  const sprite = getPetSpriteCanvas(config, state, phase);

  // Subtle species-tailored ground contact shadow
  const shadowHalfW =
    config.species === 'penguin'
      ? 8
      : config.species === 'panda' || state === 'sleeping'
      ? 12
      : 11;
  ctx.fillStyle = 'rgba(20, 12, 8, 0.28)';
  ctx.fillRect(Math.round(x - shadowHalfW), Math.round(y - 2), shadowHalfW * 2, 4);
  ctx.fillRect(Math.round(x - (shadowHalfW - 2)), Math.round(y - 3), (shadowHalfW - 2) * 2, 6);

  // Exact 34x26 world footprint preserves natural companion scale at 2x native sharpness
  const drawW = 34;
  const drawH = 26;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (facing === 'right') {
    ctx.translate(Math.round(x + drawW / 2), Math.round(y - drawH + 2));
    ctx.scale(-1, 1);
    ctx.drawImage(sprite, 0, 0, drawW, drawH);
  } else {
    ctx.drawImage(sprite, Math.round(x - drawW / 2), Math.round(y - drawH + 2), drawW, drawH);
  }
  ctx.restore();

  if (state === 'sleeping') {
    const floatY = (timeMs / 45) % 14;
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 9px monospace';
    ctx.fillText('z', Math.round(x + 4), Math.round(y - 20 - floatY));
  }
}
