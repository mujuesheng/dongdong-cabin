import type { SkyMode } from '../components/PixelCabinExterior';
import type { TownSeason } from './townSeason';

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
  // 3 张纯天空全景 (白昼 / 黄昏晚霞 / 银河星月夜)
  | 'sky_valley_day'
  | 'sky_valley_sunset'
  | 'sky_valley_night'
  // 东东的小镇大世界 (春/夏/秋/冬 四季纯净底板 + 车站前景)
  | 'outdoor_yard'
  | 'outdoor_yard_summer'
  | 'outdoor_yard_autumn'
  | 'outdoor_yard_winter'
  | 'outdoor_pond'
  | 'outdoor_pond_summer'
  | 'outdoor_pond_autumn'
  | 'outdoor_pond_winter'
  | 'outdoor_farm'
  | 'outdoor_farm_summer'
  | 'outdoor_farm_autumn'
  | 'outdoor_farm_winter'
  | 'outdoor_station'
  | 'outdoor_station_summer'
  | 'outdoor_station_autumn'
  | 'outdoor_station_winter'
  | 'outdoor_station_fg'
  | 'outdoor_station_fg_winter'
  | 'outdoor_hotspring'
  | 'outdoor_hotspring_summer'
  | 'outdoor_hotspring_autumn'
  | 'outdoor_hotspring_winter'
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
  'sky_valley_day',
  'sky_valley_sunset',
  'sky_valley_night',
  'outdoor_yard',
  'outdoor_yard_summer',
  'outdoor_yard_autumn',
  'outdoor_yard_winter',
  'outdoor_pond',
  'outdoor_pond_summer',
  'outdoor_pond_autumn',
  'outdoor_pond_winter',
  'outdoor_farm',
  'outdoor_farm_summer',
  'outdoor_farm_autumn',
  'outdoor_farm_winter',
  'outdoor_station',
  'outdoor_station_summer',
  'outdoor_station_autumn',
  'outdoor_station_winter',
  'outdoor_station_fg',
  'outdoor_station_fg_winter',
  'outdoor_hotspring',
  'outdoor_hotspring_summer',
  'outdoor_hotspring_autumn',
  'outdoor_hotspring_winter',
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

const HD_SCENE_VER = '20261215hd10';

/** Scenes whose sky above the mountain/ocean/rooftop skyline is alpha-transparent and swaps cleanly with real Day/Sunset/Night sky panoramas. */
const SKY_SWAPPABLE_SCENES: ReadonlySet<HdSceneId> = new Set<HdSceneId>([
  'outdoor_yard',
  'outdoor_yard_summer',
  'outdoor_yard_autumn',
  'outdoor_yard_winter',
  'outdoor_pond',
  'outdoor_pond_summer',
  'outdoor_pond_autumn',
  'outdoor_pond_winter',
  'outdoor_farm',
  'outdoor_farm_summer',
  'outdoor_farm_autumn',
  'outdoor_farm_winter',
  'outdoor_station',
  'outdoor_station_summer',
  'outdoor_station_autumn',
  'outdoor_station_winter',
  'outdoor_hotspring',
  'outdoor_hotspring_summer',
  'outdoor_hotspring_autumn',
  'outdoor_hotspring_winter',
  'outer_seaside',
  'outer_coral',
  'zoo_plaza_purified',
  'landmark_school',
]);

/** Resolves the seasonal Clean Plate ID for any of the 5 Home Valley outdoor zones (Night Market remains constant night). */
export function resolveSeasonalOutdoorSceneId(
  zone: 'yard' | 'pond' | 'farm' | 'station' | 'hotspring' | 'market',
  season: TownSeason = 'spring'
): HdSceneId {
  if (zone === 'market' || season === 'spring') {
    return `outdoor_${zone}` as HdSceneId;
  }
  return `outdoor_${zone}_${season}` as HdSceneId;
}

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

// Warm up the 3 real Sky Panoramas immediately so Day <-> Sunset <-> Night switching is instant with zero flash!
if (typeof window !== 'undefined') {
  queueMicrotask(() => {
    preloadHdScenes(['sky_valley_day', 'sky_valley_sunset', 'sky_valley_night']);
  });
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
  opts?: { isIndoor?: boolean; deferTimeTint?: boolean }
): boolean {
  const cached = getOrLoadHdScene(id);
  if (!cached || cached.status !== 'ready') return false;

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  const hasLiveSky = SKY_SWAPPABLE_SCENES.has(id);
  if (hasLiveSky) {
    // Layer 0: Real Time-of-Day Sky Panorama (azure day / crimson sunset / starry Milky Way night!)
    const skyId: HdSceneId =
      skyMode === 'night' ? 'sky_valley_night' : skyMode === 'sunset' ? 'sky_valley_sunset' : 'sky_valley_day';
    const skyCached = getOrLoadHdScene(skyId);
    if (skyCached && skyCached.status === 'ready') {
      ctx.drawImage(skyCached.img, 0, 0, worldW, worldH);
    } else {
      ctx.fillStyle = skyMode === 'night' ? '#0b1536' : skyMode === 'sunset' ? '#7c3a62' : '#38bdf8';
      ctx.fillRect(0, 0, worldW, worldH);
    }
  }

  // Layer 1: Terrain / Scene Backdrop Plate (transparent sky lets Layer 0 shine behind mountains & rooftops!)
  ctx.drawImage(cached.img, 0, 0, worldW, worldH);

  // Subtle time-of-day atmospheric tint ONLY on terrain/interior (NEVER muddies the real starry night / sunset sky!)
  if (!opts?.deferTimeTint) {
    if (hasLiveSky) {
      // Soft atmospheric grade over mountains & ground below skyline (leaves upper starry sky / sunset pure!)
      if (skyMode === 'sunset') {
        const g = ctx.createLinearGradient(0, worldH * 0.25, 0, worldH);
        g.addColorStop(0, 'rgba(249, 115, 22, 0.0)');
        g.addColorStop(0.28, 'rgba(249, 115, 22, 0.14)');
        g.addColorStop(1, 'rgba(180, 68, 36, 0.16)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, worldW, worldH);
      } else if (skyMode === 'night') {
        const g = ctx.createLinearGradient(0, worldH * 0.22, 0, worldH);
        g.addColorStop(0, 'rgba(12, 20, 56, 0.0)');
        g.addColorStop(0.25, 'rgba(12, 20, 56, 0.30)');
        g.addColorStop(1, 'rgba(8, 15, 44, 0.36)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, worldW, worldH);
      }
    } else if (skyMode === 'sunset') {
      ctx.fillStyle = opts?.isIndoor ? 'rgba(251, 146, 60, 0.09)' : 'rgba(249, 115, 22, 0.14)';
      ctx.fillRect(0, 0, worldW, worldH);
    } else if (skyMode === 'night') {
      ctx.fillStyle = opts?.isIndoor ? 'rgba(15, 23, 62, 0.14)' : 'rgba(12, 20, 56, 0.30)';
      ctx.fillRect(0, 0, worldW, worldH);
    }
  }

  ctx.restore();
  return true;
}

/** Applies consistent twilight / moonlight atmospheric grading over extracted terrain, buildings & trees BEFORE emissive lights/fire! */
export function applyOutdoorTerrainTimeGrade(
  ctx: CanvasRenderingContext2D,
  worldW: number,
  worldH: number,
  skyMode: SkyMode
): void {
  if (skyMode === 'day') return;
  ctx.save();
  if (skyMode === 'sunset') {
    const g = ctx.createLinearGradient(0, worldH * 0.22, 0, worldH);
    g.addColorStop(0, 'rgba(249, 115, 22, 0.0)');
    g.addColorStop(0.26, 'rgba(249, 115, 22, 0.15)');
    g.addColorStop(1, 'rgba(180, 68, 36, 0.17)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, worldW, worldH);
  } else if (skyMode === 'night') {
    const g = ctx.createLinearGradient(0, worldH * 0.20, 0, worldH);
    g.addColorStop(0, 'rgba(12, 20, 56, 0.0)');
    g.addColorStop(0.24, 'rgba(12, 20, 56, 0.32)');
    g.addColorStop(1, 'rgba(8, 15, 44, 0.38)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, worldW, worldH);
  }
  ctx.restore();
}

/** Returns relative URL for an HD UI/mystery backdrop image if ready, else null */
export function getHdSceneUrl(id: HdSceneId): string | null {
  if (!READY_HD_SCENES.has(id)) return null;
  return `./scenes/hd/${id}.webp?v=${HD_SCENE_VER}`;
}
