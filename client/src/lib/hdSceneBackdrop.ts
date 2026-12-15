import type { SkyMode } from '../components/PixelCabinExterior';

/**
 * Unified HD Pixel-Art Scene Backdrop Engine (`1280×720` native 16:9 WebP).
 *
 * Loads GPT 6.3 Astra / Studio HD pixel-art remastered scene backdrops from
 * `./scenes/hd/<sceneId>.webp` (100% relative URL — works identically on local
 * Express, GitHub Pages, and Offline Android APK).
 *
 * Strictly pure integer nearest-neighbor blitting (`imageSmoothingEnabled = false`)
 * with dynamic Day / Sunset / Night atmospheric grading so every scene stays alive
 * while keeping all live animated particles, lights, fireflies, snowfall, water
 * glints, bed quilts, collisions, and 154+ HD characters running cleanly on top!
 */

export type HdSceneId =
  // 东东的小屋 (8 — 含 6 套严格像素对齐的客厅主题皮肤)
  | 'indoor_living'
  | 'indoor_living_candy'
  | 'indoor_living_space'
  | 'indoor_living_magic'
  | 'indoor_living_sakura'
  | 'indoor_living_cyber'
  | 'indoor_loft'
  | 'indoor_sunroom'
  // 东东的小镇大世界 (6)
  | 'outdoor_yard'
  | 'outdoor_pond'
  | 'outdoor_farm'
  | 'outdoor_station'
  | 'outdoor_station_fg'
  | 'outdoor_hotspring'
  | 'outdoor_market'
  // 10 座可进入建筑室内 (10)
  | 'building_barn'
  | 'building_windmill'
  | 'building_school_interior'
  | 'building_zhaosheng_interior'
  | 'building_seaside_cafe'
  | 'building_lighthouse_interior'
  | 'building_fortress_interior'
  | 'building_ramen_interior'
  | 'building_magic_shop_interior'
  | 'building_tavern_interior'
  // 外域四大旅行小镇 + 电玩厅 + 3 大故事地标外景 + 5 大诡异/净化差分 (14)
  | 'outer_seaside'
  | 'outer_seaside_cursed'
  | 'outer_aurora'
  | 'outer_aurora_cursed'
  | 'outer_maple'
  | 'outer_maple_cursed'
  | 'outer_coral'
  | 'outer_coral_cursed'
  | 'zoo_plaza_cursed'
  | 'zoo_plaza_purified'
  | 'outer_arcade'
  | 'landmark_school'
  | 'landmark_zhaosheng'
  | 'landmark_fortress'
  // 2 大核心玩法 + 6 大推理副本高精度底图 (8)
  | 'game_dungeon_cavern'
  | 'game_lyingflat_dorm'
  | 'mystery_lighthouse'
  | 'mystery_ghostship'
  | 'mystery_snowstorm'
  | 'mystery_midnight_zoo'
  | 'mystery_maple_parade'
  | 'mystery_midnight_train';

/**
 * Auto-maintained by `scripts/ingest_gpt_scenes.py`.
 * Only scenes listed here request `./scenes/hd/<id>.webp` — guaranteeing ZERO 404s!
 */
export const READY_HD_SCENES: ReadonlySet<HdSceneId> = new Set<HdSceneId>([
  // AUTO-READY-SCENES-START
  'indoor_living',
  'indoor_living_candy',
  'indoor_living_space',
  'indoor_living_magic',
  'indoor_living_sakura',
  'indoor_living_cyber',
  'indoor_loft',
  'indoor_sunroom',
  'outdoor_yard',
  'outdoor_pond',
  'outdoor_farm',
  'outdoor_station',
  'outdoor_station_fg',
  'outdoor_hotspring',
  'outdoor_market',
  'building_barn',
  'building_windmill',
  'building_school_interior',
  'building_zhaosheng_interior',
  'building_seaside_cafe',
  'building_lighthouse_interior',
  'building_fortress_interior',
  'building_ramen_interior',
  'building_magic_shop_interior',
  'building_tavern_interior',
  'outer_seaside',
  'outer_seaside_cursed',
  'outer_aurora',
  'outer_aurora_cursed',
  'outer_maple',
  'outer_maple_cursed',
  'outer_coral',
  'outer_coral_cursed',
  'zoo_plaza_cursed',
  'zoo_plaza_purified',
  'outer_arcade',
  'landmark_school',
  'landmark_zhaosheng',
  'landmark_fortress',
  'game_dungeon_cavern',
  'game_lyingflat_dorm',
  'mystery_lighthouse',
  'mystery_ghostship',
  'mystery_snowstorm',
  'mystery_midnight_zoo',
  'mystery_maple_parade',
  'mystery_midnight_train',
  // AUTO-READY-SCENES-END
]);

const HD_SCENE_VER = '20261215hd7';

interface CachedSceneImg {
  img: HTMLImageElement;
  status: 'loading' | 'ready' | 'error';
}

const sceneCache = new Map<HdSceneId, CachedSceneImg>();

function getOrLoadHdScene(id: HdSceneId): CachedSceneImg | null {
  if (!READY_HD_SCENES.has(id)) return null;
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
  let entry = sceneCache.get(id);
  if (!entry) {
    const img = new Image();
    img.decoding = 'async';
    entry = { img, status: 'loading' };
    img.onload = () => {
      if (entry) entry.status = img.naturalWidth > 0 ? 'ready' : 'error';
    };
    img.onerror = () => {
      if (entry) entry.status = 'error';
    };
    img.src = `./scenes/hd/${id}.webp?v=${HD_SCENE_VER}`;
    sceneCache.set(id, entry);
  }
  return entry;
}

export function preloadHdScenes(ids: readonly HdSceneId[]): void {
  for (const id of ids) {
    getOrLoadHdScene(id);
  }
}

export function isHdSceneReady(id: HdSceneId): boolean {
  const cached = getOrLoadHdScene(id);
  return cached !== null && cached.status === 'ready';
}

/** Exposes a loaded HD scene HTMLImageElement for clean foreground-layer re-blitting (e.g., station pavilion over rail train, bed quilt over sleeper). */
export function getLoadedHdSceneImage(id: HdSceneId): HTMLImageElement | null {
  const cached = getOrLoadHdScene(id);
  return cached !== null && cached.status === 'ready' ? cached.img : null;
}

/**
 * Draws an HD remastered `1280×720` pixel-art scene into a `w×h` world canvas (e.g. `640×360` at 2× HiDPI).
 * Returns `true` if drawn, or `false` if not yet installed / still loading (caller renders procedural fallback).
 */
export function drawHdSceneBackdrop(
  ctx: CanvasRenderingContext2D,
  id: HdSceneId,
  worldW: number,
  worldH: number,
  skyMode: SkyMode = 'day',
  opts?: { isIndoor?: boolean }
): boolean {
  const cached = getOrLoadHdScene(id);
  if (!cached || cached.status !== 'ready') return false;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(cached.img, 0, 0, worldW, worldH);

  // Subtle time-of-day atmospheric color grade so a single HD scene feels genuinely alive at sunset & night!
  if (skyMode === 'sunset') {
    ctx.fillStyle = opts?.isIndoor ? 'rgba(251, 146, 60, 0.09)' : 'rgba(249, 115, 22, 0.16)';
    ctx.fillRect(0, 0, worldW, worldH);
  } else if (skyMode === 'night') {
    ctx.fillStyle = opts?.isIndoor ? 'rgba(15, 23, 62, 0.14)' : 'rgba(12, 20, 56, 0.34)';
    ctx.fillRect(0, 0, worldW, worldH);
  }

  ctx.restore();
  return true;
}

/** Returns relative URL for an HD UI/mystery backdrop image if ready, else null */
export function getHdSceneUrl(id: HdSceneId): string | null {
  if (!READY_HD_SCENES.has(id)) return null;
  return `./scenes/hd/${id}.webp?v=${HD_SCENE_VER}`;
}
