import {
  BOSS_HD_BBOXES,
  DESTRUCTIBLE_HD_BBOXES,
  MONSTER_HD_BBOXES,
  SINGLE_HD_BBOXES,
  type SpriteBbox,
} from './modularHdBboxes';

// ============================================================================
// Modular HD Pixel-Art Asset Loader & Crisp Ground-Anchored Renderer
// Serves all 270 chroma-keyed modular assets from ./modular_hd/ with:
//   - Relative URLs (100% compatible with localhost, GitHub Pages & Android APK)
//   - Lazy on-demand loading + instant graceful fallback while loading
//   - Pure integer pixel-art rendering (imageSmoothingEnabled = false, zero shadowBlur)
//   - Pixel-tight bounding-box ground alignment & silhouette white hit-flash
// ============================================================================

export type ModularCategory =
  | 'buildings'
  | 'furniture'
  | 'props'
  | 'tilesets'
  | 'destructibles'
  | 'weapons'
  | 'monsters'
  | 'bosses';

const imageCache = new Map<string, HTMLImageElement>();
const failedSet = new Set<string>();

function getAssetUrl(cat: ModularCategory, name: string): string {
  return `./modular_hd/${cat}/${name}.png`;
}

export function getModularImage(cat: ModularCategory, name: string): HTMLImageElement | null {
  const key = `${cat}/${name}`;
  if (failedSet.has(key)) return null;
  let img = imageCache.get(key);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.onerror = () => {
      failedSet.add(key);
    };
    img.src = getAssetUrl(cat, name);
    imageCache.set(key, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

export function preloadModularAssets(entries: ReadonlyArray<readonly [ModularCategory, string]>): void {
  for (const [cat, name] of entries) {
    getModularImage(cat, name);
  }
}

// Reusable offscreen canvas for crisp silhouette white hit-flash (zero allocations per frame!)
let flashCanvas: HTMLCanvasElement | null = null;
let flashCtx: CanvasRenderingContext2D | null = null;

function getFlashedSprite(
  img: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!flashCanvas) {
    flashCanvas = document.createElement('canvas');
    flashCtx = flashCanvas.getContext('2d');
  }
  if (!flashCanvas || !flashCtx) return null;
  if (flashCanvas.width < sw || flashCanvas.height < sh) {
    flashCanvas.width = Math.max(flashCanvas.width, sw);
    flashCanvas.height = Math.max(flashCanvas.height, sh);
  }
  flashCtx.save();
  flashCtx.clearRect(0, 0, sw, sh);
  flashCtx.imageSmoothingEnabled = false;
  flashCtx.globalCompositeOperation = 'source-over';
  flashCtx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  flashCtx.globalCompositeOperation = 'source-atop';
  flashCtx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  flashCtx.fillRect(0, 0, sw, sh);
  flashCtx.restore();
  return flashCanvas;
}

function drawBboxSprite(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  bbox: SpriteBbox,
  cx: number,
  bottomY: number,
  destW: number,
  destH: number,
  flipX = false,
  flash = false,
  alpha = 1
): void {
  const [x0, y0, x1, y1] = bbox;
  const sw = Math.max(1, x1 - x0);
  const sh = Math.max(1, y1 - y0);
  const dw = Math.max(1, Math.round(destW));
  const dh = Math.max(1, Math.round(destH));
  const rx = Math.round(cx);
  const ry = Math.round(bottomY);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (alpha < 1) ctx.globalAlpha *= alpha;
  ctx.translate(rx, ry);
  if (flipX) ctx.scale(-1, 1);

  if (flash) {
    const fc = getFlashedSprite(img, x0, y0, sw, sh);
    if (fc) {
      ctx.drawImage(fc, 0, 0, sw, sh, -Math.round(dw / 2), -dh, dw, dh);
      ctx.restore();
      return;
    }
  }
  ctx.drawImage(img, x0, y0, sw, sh, -Math.round(dw / 2), -dh, dw, dh);
  ctx.restore();
}

// ============================================================================
// 1. Buildings, Landmarks, Furniture & Props (Ground-Anchored or Center-Rotated)
// ============================================================================
export function drawModularSpriteBottom(
  ctx: CanvasRenderingContext2D,
  cat: 'buildings' | 'furniture' | 'props',
  name: string,
  cx: number,
  bottomY: number,
  maxW: number,
  maxH: number,
  opts?: { flipX?: boolean; alpha?: number; stretch?: boolean }
): boolean {
  const img = getModularImage(cat, name);
  if (!img) return false;
  const bbox = SINGLE_HD_BBOXES[`${cat}/${name}`] ?? ([0, 0, img.naturalWidth, img.naturalHeight] as const);
  const sw = Math.max(1, bbox[2] - bbox[0]);
  const sh = Math.max(1, bbox[3] - bbox[1]);
  let dw = maxW;
  let dh = maxH;
  if (!opts?.stretch) {
    const scale = Math.min(maxW / sw, maxH / sh);
    dw = sw * scale;
    dh = sh * scale;
  }
  drawBboxSprite(ctx, img, bbox, cx, bottomY, dw, dh, Boolean(opts?.flipX), false, opts?.alpha ?? 1);
  return true;
}

/** Draw a sprite centered at (cx, cy) with optional live rotation (e.g., spinning windmill blades!) */
export function drawModularSpriteCentered(
  ctx: CanvasRenderingContext2D,
  cat: 'buildings' | 'furniture' | 'props',
  name: string,
  cx: number,
  cy: number,
  maxW: number,
  maxH: number,
  opts?: { rotation?: number; flipX?: boolean; alpha?: number }
): boolean {
  const img = getModularImage(cat, name);
  if (!img) return false;
  const bbox = SINGLE_HD_BBOXES[`${cat}/${name}`] ?? ([0, 0, img.naturalWidth, img.naturalHeight] as const);
  const [x0, y0, x1, y1] = bbox;
  const sw = Math.max(1, x1 - x0);
  const sh = Math.max(1, y1 - y0);
  const scale = Math.min(maxW / sw, maxH / sh);
  const dw = Math.max(1, Math.round(sw * scale));
  const dh = Math.max(1, Math.round(sh * scale));

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (opts?.alpha !== undefined && opts.alpha < 1) ctx.globalAlpha *= opts.alpha;
  ctx.translate(Math.round(cx), Math.round(cy));
  if (opts?.rotation) ctx.rotate(opts.rotation);
  if (opts?.flipX) ctx.scale(-1, 1);
  ctx.drawImage(img, x0, y0, sw, sh, -Math.round(dw / 2), -Math.round(dh / 2), dw, dh);
  ctx.restore();
  return true;
}

// ============================================================================
// 2. Dungeon Destructibles (18 Intact + Persistent Broken Rubble Pairs)
// ============================================================================
export function drawModularDestructible(
  ctx: CanvasRenderingContext2D,
  variant: string,
  cx: number,
  bottomY: number,
  targetH: number,
  broken: boolean,
  flipDir: 1 | -1 = 1,
  flash = false
): boolean {
  const key = `dest_${variant}`;
  const img = getModularImage('destructibles', key);
  if (!img) return false;
  const pair = DESTRUCTIBLE_HD_BBOXES[key];
  if (!pair) return false;
  const bbox = broken ? pair[1] : pair[0];
  const intactBbox = pair[0];
  const intactH = Math.max(1, intactBbox[3] - intactBbox[1]);
  const sw = Math.max(1, bbox[2] - bbox[0]);
  const sh = Math.max(1, bbox[3] - bbox[1]);
  // Scale broken rubble using the SAME pixel scale as the intact sprite so proportions match 1:1!
  const pxScale = (targetH * 1.24) / intactH;
  const dw = sw * pxScale;
  const dh = sh * pxScale;
  drawBboxSprite(ctx, img, bbox, cx, bottomY + 1, dw, dh, flipDir < 0, flash, 1);
  return true;
}

// ============================================================================
// 3. Dungeon Monsters (28 Species × 4 Animation Frames: Idle / Telegraph / Attack / Hurt)
// ============================================================================
export function drawModularMonster(
  ctx: CanvasRenderingContext2D,
  kind: string,
  cx: number,
  bottomY: number,
  targetH: number,
  frameIdx: 0 | 1 | 2 | 3,
  facing: -1 | 1,
  flash = false,
  bobY = 0
): boolean {
  const key = `mob_${kind}`;
  const img = getModularImage('monsters', key);
  if (!img) return false;
  const frames = MONSTER_HD_BBOXES[key];
  if (!frames) return false;
  const idleBbox = frames[0];
  const bbox = frames[frameIdx] ?? idleBbox;
  const idleH = Math.max(1, idleBbox[3] - idleBbox[1]);
  const sw = Math.max(1, bbox[2] - bbox[0]);
  const sh = Math.max(1, bbox[3] - bbox[1]);
  // Lock consistent pixel scale to idle frame height so crouching/lunging never shrinks or balloons!
  const pxScale = (targetH * 1.42) / idleH;
  drawBboxSprite(ctx, img, bbox, cx, bottomY + bobY + 1, sw * pxScale, sh * pxScale, facing < 0, flash, 1);
  return true;
}

// ============================================================================
// 4. Dungeon Bosses (55 Bosses × 4 States: 0=Idle, 1=Telegraph, 2=Attack, 3=Enraged Phase 2)
// ============================================================================
export function drawModularBoss(
  ctx: CanvasRenderingContext2D,
  bossId: string,
  cx: number,
  bottomY: number,
  targetH: number,
  frameIdx: 0 | 1 | 2 | 3,
  facing: -1 | 1,
  flash = false,
  bobY = 0
): boolean {
  const key = `boss_${bossId}`;
  const img = getModularImage('bosses', key);
  if (!img) return false;
  const frames = BOSS_HD_BBOXES[key];
  if (!frames) return false;
  const idleBbox = frames[0];
  const bbox = frames[frameIdx] ?? idleBbox;
  const idleH = Math.max(1, idleBbox[3] - idleBbox[1]);
  const sw = Math.max(1, bbox[2] - bbox[0]);
  const sh = Math.max(1, bbox[3] - bbox[1]);
  const pxScale = (targetH * 1.56) / idleH;
  drawBboxSprite(ctx, img, bbox, cx, bottomY + bobY + 2, sw * pxScale, sh * pxScale, facing < 0, flash, 1);
  return true;
}

// ============================================================================
// 5. Dungeon Weapons (37 Weapon Shapes — In-Hand Aimed & Pedestal Icons)
// ============================================================================
export function drawModularEquippedWeapon(
  ctx: CanvasRenderingContext2D,
  weaponShape: string,
  px: number,
  py: number,
  aimAngle: number,
  targetLen: number,
  recoil = 0,
  swingOffset = 0,
  rarityColor?: string,
  attackStyle?: 'melee' | 'ranged' | 'mage' | 'summon'
): boolean {
  const key = `wpn_${weaponShape}`;
  const img = getModularImage('weapons', key);
  if (!img) return false;
  const bbox = SINGLE_HD_BBOXES[`weapons/${key}`] ?? ([0, 0, img.naturalWidth, img.naturalHeight] as const);
  const [x0, y0, x1, y1] = bbox;
  const sw = Math.max(1, x1 - x0);
  const sh = Math.max(1, y1 - y0);
  const scale = targetLen / Math.max(sw, sh);
  const dw = Math.max(8, Math.round(sw * scale));
  const dh = Math.max(8, Math.round(sh * scale));

  // Match drawHiResEquippedWeapon exact hand anchor (px, py - 18) & aim/flip/swing transform order!
  const handX = Math.round(px);
  const handY = Math.round(py - 18);
  const aimingLeft = Math.cos(aimAngle) < 0;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(handX, handY);
  ctx.rotate(aimAngle);
  if (aimingLeft) ctx.scale(1, -1);

  if (attackStyle === 'melee') {
    ctx.rotate(-0.32 + swingOffset);
  } else if (weaponShape === 'whip') {
    ctx.rotate(-0.28 + swingOffset * 1.15);
  } else if (attackStyle === 'summon') {
    ctx.rotate(-0.14 + swingOffset * 0.65);
  } else if (attackStyle === 'mage') {
    ctx.rotate(swingOffset * 0.45);
  } else if (swingOffset) {
    ctx.rotate(swingOffset);
  }

  // Outward hand reach (+8px from body center along aim axis, minus recoil) so weapon sits cleanly in-hand!
  const isCompactHeld =
    weaponShape === 'ball' ||
    weaponShape === 'fruit' ||
    weaponShape === 'orb' ||
    weaponShape === 'book' ||
    weaponShape === 'tome' ||
    weaponShape === 'flask' ||
    weaponShape === 'whistle';
  const gripX = isCompactHeld
    ? Math.round(10 - recoil - dw * 0.35)
    : Math.round(8 - recoil - dw * 0.22);
  const gripY = -Math.round(dh * 0.5);

  // Subtle colored aura dot behind grip for weapon rarity readability (no shadowBlur!)
  if (rarityColor) {
    ctx.fillStyle = rarityColor;
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    ctx.arc(gripX + Math.round(dw * 0.48), 0, Math.round(Math.min(dw, dh) * 0.42), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  ctx.drawImage(img, x0, y0, sw, sh, gripX, gripY, dw, dh);
  ctx.restore();
  return true;
}

export function drawModularWeaponIcon(
  ctx: CanvasRenderingContext2D,
  weaponShape: string,
  cx: number,
  cy: number,
  maxSize: number
): boolean {
  const key = `wpn_${weaponShape}`;
  const img = getModularImage('weapons', key);
  if (!img) return false;
  const bbox = SINGLE_HD_BBOXES[`weapons/${key}`] ?? ([0, 0, img.naturalWidth, img.naturalHeight] as const);
  const [x0, y0, x1, y1] = bbox;
  const sw = Math.max(1, x1 - x0);
  const sh = Math.max(1, y1 - y0);
  const scale = maxSize / Math.max(sw, sh);
  const dw = Math.max(6, Math.round(sw * scale));
  const dh = Math.max(6, Math.round(sh * scale));
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, x0, y0, sw, sh, Math.round(cx - dw / 2), Math.round(cy - dh / 2), dw, dh);
  ctx.restore();
  return true;
}

// ============================================================================
// 6. Dungeon 24-Biome Tilesets (Left 128×128 = Solid Platform, Right 128×128 = Bg Wall)
// ============================================================================
const BIOME_STYLE_TO_TILE_ID: Record<string, string> = {
  forest: 'forest',
  temple: 'temple',
  snow: 'snowfield',
  snowfield: 'snowfield',
  fungal: 'mushroom',
  mushroom: 'mushroom',
  swamp: 'swamp',
  candy: 'candy',
  sakura: 'sakura',
  toybox: 'secret_toybox',
  secret_toybox: 'secret_toybox',
  castle: 'castle',
  crystal: 'crystal',
  school: 'school',
  office: 'office',
  prison: 'prison',
  pyramid: 'pyramid',
  steampunk: 'steampunk',
  library: 'secret_library',
  secret_library: 'secret_library',
  volcano: 'volcano',
  alien: 'alien',
  cyber: 'cyber',
  ocean: 'ocean',
  astral: 'astral',
  graveyard: 'graveyard',
  palace: 'palace',
  matrix: 'secret_matrix',
  secret_matrix: 'secret_matrix',
};

const tileSliceCache = new Map<string, HTMLCanvasElement>();

function getTileSlice(
  biomeStyleOrId: string,
  kind: 'platform' | 'bgWall',
  tilePx: number
): HTMLCanvasElement | null {
  const tileId = BIOME_STYLE_TO_TILE_ID[biomeStyleOrId] ?? biomeStyleOrId;
  const img = getModularImage('tilesets', `biome_${tileId}`);
  if (!img) return null;
  const cacheKey = `${tileId}_${kind}_${tilePx}`;
  const cached = tileSliceCache.get(cacheKey);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;

  const halfW = Math.floor(img.naturalWidth / 2);
  const fullH = img.naturalHeight;
  const sx = kind === 'platform' ? 0 : halfW;

  const c = document.createElement('canvas');
  c.width = tilePx;
  c.height = tilePx;
  const g = c.getContext('2d');
  if (!g) return null;
  g.imageSmoothingEnabled = false;
  g.drawImage(img, sx, 0, halfW, fullH, 0, 0, tilePx, tilePx);
  tileSliceCache.set(cacheKey, c);
  return c;
}

/** Tile a crisp biome solid platform rectangle with top-cap alignment and dark pixel bevel outline. */
export function drawModularBiomePlatform(
  ctx: CanvasRenderingContext2D,
  biomeStyleOrId: string,
  x: number,
  y: number,
  w: number,
  h: number,
  oneWay = false
): boolean {
  const tilePx = 48;
  const slice = getTileSlice(biomeStyleOrId, 'platform', tilePx);
  if (!slice) return false;

  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.max(1, Math.round(w));
  const rh = Math.max(1, Math.round(h));

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.beginPath();
  ctx.rect(rx, ry, rw, rh);
  ctx.clip();

  if (oneWay) {
    // Draw the top biome-capped strip of the platform tile for crisp thin one-way ledges!
    const drawH = Math.min(rh, tilePx);
    for (let tx = rx; tx < rx + rw; tx += tilePx) {
      const segW = Math.min(tilePx, rx + rw - tx);
      ctx.drawImage(slice, 0, 0, segW, drawH, tx, ry, segW, drawH);
    }
  } else {
    // Row 0 uses full tile (with top biome grass/frost/icing/rim cap); deeper rows tile the lower body!
    const capH = Math.min(tilePx, rh);
    for (let tx = rx; tx < rx + rw; tx += tilePx) {
      const segW = Math.min(tilePx, rx + rw - tx);
      ctx.drawImage(slice, 0, 0, segW, capH, tx, ry, segW, capH);
    }
    if (rh > tilePx) {
      const bodySrcY = Math.round(tilePx * 0.25);
      const bodySrcH = tilePx - bodySrcY;
      for (let ty = ry + tilePx; ty < ry + rh; ty += bodySrcH) {
        const segH = Math.min(bodySrcH, ry + rh - ty);
        for (let tx = rx; tx < rx + rw; tx += tilePx) {
          const segW = Math.min(tilePx, rx + rw - tx);
          ctx.drawImage(slice, 0, bodySrcY, segW, segH, tx, ty, segW, segH);
        }
      }
    }
  }
  ctx.restore();

  // Crisp 1px pixel-art border frame so platforms pop clearly against background walls!
  ctx.strokeStyle = 'rgba(8, 10, 20, 0.72)';
  ctx.lineWidth = 1;
  ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
  return true;
}

/** Tile a subtle recessed dark biome background wall texture across the dungeon chamber. */
export function drawModularBiomeBgWall(
  ctx: CanvasRenderingContext2D,
  biomeStyleOrId: string,
  x: number,
  y: number,
  w: number,
  h: number,
  alpha = 0.42
): boolean {
  const tilePx = 64;
  const slice = getTileSlice(biomeStyleOrId, 'bgWall', tilePx);
  if (!slice) return false;

  const pat = ctx.createPattern(slice, 'repeat');
  if (!pat) return false;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = pat;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  ctx.restore();
  return true;
}
