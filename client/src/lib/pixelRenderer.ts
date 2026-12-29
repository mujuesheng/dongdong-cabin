import type { CharacterConfig, PetConfig } from './character';
import { drawNb3SleepingHead, drawNb3Sprite, resolvePetNb3SpriteId } from './nb3SpriteEngine';
import { resolvePlayerNb3SpriteId } from './nb3Customization';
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
  const f = Number.isFinite(factor) ? factor : 0;
  const [r, g, b] = hexToRgb(hex);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const nr = f >= 0 ? clamp(r + (255 - r) * f) : clamp(r * (1 + f));
  const ng = f >= 0 ? clamp(g + (255 - g) * f) : clamp(g * (1 + f));
  const nb = f >= 0 ? clamp(b + (255 - b) * f) : clamp(b * (1 + f));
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

// 5x5 integer pixel-art 'z' glyph for sleeping pet emote (zero anti-aliased fillText)
const PIXEL_Z_GLYPH = [
  '11111',
  '00010',
  '00100',
  '01000',
  '11111',
] as const;

function drawTaperedPixelShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  halfW: number,
  alpha: number
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const midW = Math.max(4, Math.round(halfW));
  const rimW = Math.max(2, midW - 3);
  ctx.fillStyle = `rgba(20, 12, 8, ${alpha})`;
  // Crisp 3-row tapered pixel oval shadow
  ctx.fillRect(rx - rimW, ry - 2, rimW * 2, 1);
  ctx.fillRect(rx - midW, ry - 1, midW * 2, 2);
  ctx.fillRect(rx - rimW, ry + 1, rimW * 2, 1);
}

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
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const safeTimeMs = Number.isFinite(timeMs) ? Math.max(0, timeMs) : 0;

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
    drawTaperedPixelShadow(ctx, x, y, shadowHalfW, 0.32);
  }

  // Prefer native NB3 single-layer 6-outfit sprite (falls back to base species sheet while loading)
  const playerOutfitNb3Id = resolvePlayerNb3SpriteId(config);
  const playerBaseNb3Id = config.species === 'ramian' ? 'town_ramian_bluepanda' : `player_${config.species}`;

  if (sleepingHeadOnly && config.mode !== 'imageSprite') {
    const drewSleepNb3 =
      drawNb3SleepingHead(ctx, playerOutfitNb3Id, x, y - 18, {
        facing,
        timeMs: safeTimeMs,
        scale: 1.0,
        tiltRad: 0.16,
        characterConfig: config,
      }) ||
      (playerOutfitNb3Id !== playerBaseNb3Id &&
        drawNb3SleepingHead(ctx, playerBaseNb3Id, x, y - 18, {
          facing,
          timeMs: safeTimeMs,
          scale: 1.0,
          tiltRad: 0.16,
          characterConfig: config,
        }));
    if (drewSleepNb3) return;
  }

  const drewNb3 =
    !sleepingHeadOnly &&
    config.mode !== 'imageSprite' &&
    (drawNb3Sprite(ctx, playerOutfitNb3Id, x, y, {
      facing,
      moving,
      timeMs: safeTimeMs,
      drawShadow: false,
      scale: 1.0,
      entityKey: `player_${config.species}`,
      characterConfig: config,
    }) ||
      (playerOutfitNb3Id !== playerBaseNb3Id &&
        drawNb3Sprite(ctx, playerBaseNb3Id, x, y, {
          facing,
          moving,
          timeMs: safeTimeMs,
          drawShadow: false,
          scale: 1.0,
          entityKey: `player_${config.species}`,
          characterConfig: config,
        })));

  if (!drewNb3) {
    const phase = moving ? Math.floor(safeTimeMs / 130) % 4 : 0;
    const sprite = getCharacterSpriteCanvas(config, phase, sleepingHeadOnly);
    if (sprite.width > 0 && sprite.height > 0) {
      // Exact 36x48 world footprint preserves hitboxes, emotes & sleeping alignment at 2x native sharpness
      const drawW = 36;
      const drawH = 48;
      ctx.save();
      try {
        ctx.imageSmoothingEnabled = false;
        if (facing === 'left') {
          ctx.translate(Math.round(x + drawW / 2), Math.round(y - drawH + 3));
          ctx.scale(-1, 1);
          ctx.drawImage(sprite, 0, 0, drawW, drawH);
        } else {
          ctx.drawImage(sprite, Math.round(x - drawW / 2), Math.round(y - drawH + 3), drawW, drawH);
        }
      } finally {
        ctx.restore();
      }
    }
  }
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
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const safeTimeMs = Number.isFinite(timeMs) ? Math.max(0, timeMs) : 0;

  // Subtle species-tailored ground contact shadow
  const shadowHalfW =
    config.species === 'penguin'
      ? 8
      : config.species === 'panda' || state === 'sleeping'
      ? 12
      : 11;
  drawTaperedPixelShadow(ctx, x, y, shadowHalfW, 0.28);

  const petSpriteId = resolvePetNb3SpriteId(config);
  const petFallbackId = `pet_${config.species}`;
  const petDrawOpts = {
    facing,
    moving: state === 'walking' || state === 'happy',
    timeMs: safeTimeMs,
    drawShadow: false,
    scale: 1.0,
    entityKey: `pet_${config.species}`,
    offsetY: state === 'happy' ? -Math.round(Math.abs(Math.sin(safeTimeMs / 160)) * 5) : 0,
    petConfig: config,
  };
  const drewNb3Pet =
    drawNb3Sprite(ctx, petSpriteId, x, y, petDrawOpts) ||
    (petSpriteId !== petFallbackId && drawNb3Sprite(ctx, petFallbackId, x, y, petDrawOpts));

  if (!drewNb3Pet) {
    const phase = state === 'walking' ? Math.floor(safeTimeMs / 150) % 4 : Math.floor(safeTimeMs / 450) % 2;
    const sprite = getPetSpriteCanvas(config, state, phase);
    if (sprite.width > 0 && sprite.height > 0) {
      // Exact 34x26 world footprint preserves natural companion scale at 2x native sharpness
      const drawW = 34;
      const drawH = 26;
      ctx.save();
      try {
        ctx.imageSmoothingEnabled = false;
        if (facing === 'right') {
          ctx.translate(Math.round(x + drawW / 2), Math.round(y - drawH + 2));
          ctx.scale(-1, 1);
          ctx.drawImage(sprite, 0, 0, drawW, drawH);
        } else {
          ctx.drawImage(sprite, Math.round(x - drawW / 2), Math.round(y - drawH + 2), drawW, drawH);
        }
      } finally {
        ctx.restore();
      }
    }
  }

  if (state === 'sleeping') {
    const floatY = (safeTimeMs / 45) % 14;
    const gx = Math.round(x + 4);
    const gy = Math.round(y - 25 - floatY);
    for (let r = 0; r < PIXEL_Z_GLYPH.length; r++) {
      const row = PIXEL_Z_GLYPH[r];
      for (let c = 0; c < row.length; c++) {
        if (row[c] === '1') {
          ctx.fillStyle = '#451a03';
          ctx.fillRect(gx + c + 1, gy + r + 1, 1, 1);
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(gx + c, gy + r, 1, 1);
        }
      }
    }
  }
}
