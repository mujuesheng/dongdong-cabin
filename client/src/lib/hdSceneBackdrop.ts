import type { SkyMode } from '../components/PixelCabinExterior';
import type { TownSeason } from './townSeason';
import { resolvePublicAssetUrl } from './publicAssetUrl';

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
  | 'mystery_midnight_train'
  // ── 31 Mystery Instance Room HD Backdrops (K404 / Manor / Lighthouse / Ship / Maple / Zoo) ──
  // K404 Train (6)
  | 'inst_train_01_hardseat'
  | 'inst_train_02_dining'
  | 'inst_train_03_sleeper'
  | 'inst_train_04_washroom'
  | 'inst_train_05_luggage'
  | 'inst_train_06_locomotive'
  // Snowstorm Manor (6)
  | 'inst_manor_hall'
  | 'inst_manor_corridor'
  | 'inst_manor_study'
  | 'inst_manor_dining'
  | 'inst_manor_attic'
  | 'inst_manor_cellar'
  // Lighthouse (4)
  | 'inst_lighthouse_watchroom'
  | 'inst_lighthouse_logroom'
  | 'inst_lighthouse_clockwork'
  | 'inst_lighthouse_lantern_deck'
  // Ghost Ship (5)
  | 'inst_ship_quarterdeck'
  | 'inst_ship_captain_cabin'
  | 'inst_ship_chart_room'
  | 'inst_ship_cargo_hold'
  | 'inst_ship_compass_vault'
  // Maple Night Parade (5)
  | 'inst_maple_torii_steps'
  | 'inst_maple_teahouse'
  | 'inst_maple_umbrella_workshop'
  | 'inst_maple_bamboo_fox_shrine'
  | 'inst_maple_moonlit_altar'
  // Midnight Zoo (5)
  | 'inst_zoo_gate_plaza'
  | 'inst_zoo_rabbit_deer_lane'
  | 'inst_zoo_whale_aquarium'
  | 'inst_zoo_lion_statue_square'
  | 'inst_zoo_staff_archive'
  // ── 17 Story Theater Stage HD Backdrops ──
  | 'inst_story_bedroom_night'
  | 'inst_story_school_gate'
  | 'inst_story_exam_hall'
  | 'inst_story_computer_midnight'
  | 'inst_story_rainy_street'
  | 'inst_story_backstage_mirror'
  | 'inst_story_banquet_hall'
  | 'inst_story_airport_dawn'
  | 'inst_story_mansion_living'
  | 'inst_story_attic_guestroom'
  | 'inst_story_boardroom_glass'
  | 'inst_story_crystal_ballroom'
  | 'inst_story_supermarket_rush'
  | 'inst_story_homestead_yard'
  | 'inst_story_fortress_rooftop'
  | 'inst_story_winter_watch'
  | 'inst_story_spring_dawn'
  // ── 24 Dungeon Biome Dark-Value HD Parallax Backdrops ──
  | 'inst_dungeon_forest'
  | 'inst_dungeon_temple'
  | 'inst_dungeon_snow'
  | 'inst_dungeon_fungal'
  | 'inst_dungeon_swamp'
  | 'inst_dungeon_candy'
  | 'inst_dungeon_sakura'
  | 'inst_dungeon_toybox'
  | 'inst_dungeon_castle'
  | 'inst_dungeon_crystal'
  | 'inst_dungeon_school'
  | 'inst_dungeon_office'
  | 'inst_dungeon_prison'
  | 'inst_dungeon_pyramid'
  | 'inst_dungeon_steampunk'
  | 'inst_dungeon_library'
  | 'inst_dungeon_volcano'
  | 'inst_dungeon_alien'
  | 'inst_dungeon_cyber'
  | 'inst_dungeon_ocean'
  | 'inst_dungeon_astral'
  | 'inst_dungeon_graveyard'
  | 'inst_dungeon_palace'
  | 'inst_dungeon_matrix'
  // ── 20 Expansion Instance Room HD Backdrops (Observatory / Amber / Cinema / Honey) ──
  // Cloud Observatory (5)
  | 'inst_obs_sky_bridge'
  | 'inst_obs_clock_hall'
  | 'inst_obs_weather_archive'
  | 'inst_obs_dome_chamber'
  | 'inst_obs_star_terrace'
  // Amber Museum (5)
  | 'inst_amber_sub_platform'
  | 'inst_amber_crystal_foyer'
  | 'inst_amber_amber_gallery'
  | 'inst_amber_echo_archive'
  | 'inst_amber_vault_zero'
  // Midnight Cinema (5)
  | 'inst_cinema_velvet_lobby'
  | 'inst_cinema_auditorium_13'
  | 'inst_cinema_projection_booth'
  | 'inst_cinema_darkroom_splice'
  | 'inst_cinema_silver_backstage'
  // Honey Mill (5)
  | 'inst_honey_windmill_plaza'
  | 'inst_honey_brew_house'
  | 'inst_honey_oak_cellar'
  | 'inst_honey_ledger_loft'
  | 'inst_honey_creek_pavilion';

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
  // Batch 1A: K404 Midnight Train (6 HD side-scrolling carriages)
  'inst_train_01_hardseat',
  'inst_train_02_dining',
  'inst_train_03_sleeper',
  'inst_train_04_washroom',
  'inst_train_05_luggage',
  'inst_train_06_locomotive',
  // Batch 1B: Snowstorm Manor (6 HD side-scrolling rooms)
  'inst_manor_hall',
  'inst_manor_corridor',
  'inst_manor_study',
  'inst_manor_dining',
  'inst_manor_attic',
  'inst_manor_cellar',
  // Batch 2A: Foggy Lighthouse (4 HD side-scrolling floors)
  'inst_lighthouse_watchroom',
  'inst_lighthouse_logroom',
  'inst_lighthouse_clockwork',
  'inst_lighthouse_lantern_deck',
  // Batch 2B: Star-Tide Ghost Ship (5 HD side-scrolling decks/cabins)
  'inst_ship_quarterdeck',
  'inst_ship_captain_cabin',
  'inst_ship_chart_room',
  'inst_ship_cargo_hold',
  'inst_ship_compass_vault',
  // Batch 2C: Maple Night Parade (5 HD side-scrolling scenes)
  'inst_maple_torii_steps',
  'inst_maple_teahouse',
  'inst_maple_umbrella_workshop',
  'inst_maple_bamboo_fox_shrine',
  'inst_maple_moonlit_altar',
  // Batch 2D: Midnight Zoo (5 HD side-scrolling zones)
  'inst_zoo_gate_plaza',
  'inst_zoo_rabbit_deer_lane',
  'inst_zoo_whale_aquarium',
  'inst_zoo_lion_statue_square',
  'inst_zoo_staff_archive',
  // Batch 3: Story Theater — All 3 Books (17 HD side-scrolling stages)
  'inst_story_bedroom_night',
  'inst_story_school_gate',
  'inst_story_exam_hall',
  'inst_story_computer_midnight',
  'inst_story_rainy_street',
  'inst_story_backstage_mirror',
  'inst_story_banquet_hall',
  'inst_story_airport_dawn',
  'inst_story_mansion_living',
  'inst_story_attic_guestroom',
  'inst_story_boardroom_glass',
  'inst_story_crystal_ballroom',
  'inst_story_supermarket_rush',
  'inst_story_homestead_yard',
  'inst_story_fortress_rooftop',
  'inst_story_winter_watch',
  'inst_story_spring_dawn',
  // Batch 4: ALL 24 Dungeon Dark-Value Parallax Biomes (Stages 1-3 + All 3 Secret Biomes — 72/72 Instance Grand Slam!)
  'inst_dungeon_forest',
  'inst_dungeon_temple',
  'inst_dungeon_snow',
  'inst_dungeon_fungal',
  'inst_dungeon_swamp',
  'inst_dungeon_candy',
  'inst_dungeon_sakura',
  'inst_dungeon_toybox',
  'inst_dungeon_castle',
  'inst_dungeon_crystal',
  'inst_dungeon_school',
  'inst_dungeon_office',
  'inst_dungeon_prison',
  'inst_dungeon_pyramid',
  'inst_dungeon_steampunk',
  'inst_dungeon_library',
  'inst_dungeon_volcano',
  'inst_dungeon_alien',
  'inst_dungeon_cyber',
  'inst_dungeon_ocean',
  'inst_dungeon_astral',
  'inst_dungeon_graveyard',
  'inst_dungeon_palace',
  'inst_dungeon_matrix',
  // Batch 5A: Cloud Observatory (5 HD side-scrolling rooms)
  'inst_obs_sky_bridge',
  'inst_obs_clock_hall',
  'inst_obs_weather_archive',
  'inst_obs_dome_chamber',
  'inst_obs_star_terrace',
  // Batch 5B: Amber Museum (5 HD side-scrolling rooms)
  'inst_amber_sub_platform',
  'inst_amber_crystal_foyer',
  'inst_amber_amber_gallery',
  'inst_amber_echo_archive',
  'inst_amber_vault_zero',
  // Batch 5C: Midnight Cinema (5 HD side-scrolling rooms)
  'inst_cinema_velvet_lobby',
  'inst_cinema_auditorium_13',
  'inst_cinema_projection_booth',
  'inst_cinema_darkroom_splice',
  'inst_cinema_silver_backstage',
  // Batch 5D: Honey Mill (5 HD side-scrolling rooms)
  'inst_honey_windmill_plaza',
  'inst_honey_brew_house',
  'inst_honey_oak_cellar',
  'inst_honey_ledger_loft',
  'inst_honey_creek_pavilion',
  // AUTO-READY-SCENES-END
]);

const HD_SCENE_VER = '20261217hd15';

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
  retries: number;
  retryAfterMs?: number;
}

const MAX_SCENE_CACHE = 16;
const HD_SCENE_MAX_RETRIES = 3;
const HD_SCENE_RETRY_BASE_MS = 2000;
const PINNED_HD_SCENES: ReadonlySet<HdSceneId> = new Set<HdSceneId>([
  'sky_valley_day',
  'sky_valley_sunset',
  'sky_valley_night',
]);

const sceneCache = new Map<HdSceneId, CachedSceneImg>();

function nowSceneMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function createCachedSceneEntry(id: HdSceneId, retries: number): CachedSceneImg {
  const img = new Image();
  img.decoding = 'async';
  const entry: CachedSceneImg = { img, status: 'loading', retries };
  img.onload = () => {
    img.onload = null;
    img.onerror = null;
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      entry.status = 'ready';
      entry.retryAfterMs = undefined;
    } else {
      entry.status = 'error';
      entry.retryAfterMs = nowSceneMs() + HD_SCENE_RETRY_BASE_MS * Math.pow(2, retries);
    }
  };
  img.onerror = () => {
    img.onload = null;
    img.onerror = null;
    entry.status = 'error';
    entry.retryAfterMs = nowSceneMs() + HD_SCENE_RETRY_BASE_MS * Math.pow(2, retries);
  };
  const retrySuffix = retries > 0 ? `&retry=${retries}` : '';
  img.src = resolvePublicAssetUrl(`scenes/hd/${id}.webp?v=${HD_SCENE_VER}${retrySuffix}`);
  return entry;
}

function canRetryCachedScene(entry: CachedSceneImg): boolean {
  if (entry.status !== 'error') return false;
  if (entry.retries >= HD_SCENE_MAX_RETRIES || entry.retryAfterMs === undefined) return false;
  return nowSceneMs() >= entry.retryAfterMs;
}

function evictOldestHdSceneIfNeeded(): void {
  while (sceneCache.size >= MAX_SCENE_CACHE) {
    let victimKey: HdSceneId | undefined;
    for (const [key, entry] of sceneCache.entries()) {
      if (!PINNED_HD_SCENES.has(key) && entry.status !== 'loading') {
        victimKey = key;
        break;
      }
    }
    if (victimKey === undefined) break;
    const evicted = sceneCache.get(victimKey);
    sceneCache.delete(victimKey);
    if (evicted) {
      evicted.img.onload = null;
      evicted.img.onerror = null;
      evicted.img.src = '';
    }
  }
}

function getOrLoadHdScene(id: HdSceneId): CachedSceneImg | null {
  if (!READY_HD_SCENES.has(id)) return null;
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
  let entry = sceneCache.get(id);
  if (entry) {
    if (canRetryCachedScene(entry)) {
      entry.img.onload = null;
      entry.img.onerror = null;
      entry.img.src = '';
      entry = createCachedSceneEntry(id, entry.retries + 1);
      sceneCache.delete(id);
      sceneCache.set(id, entry);
    } else {
      // Refresh LRU recency
      sceneCache.delete(id);
      sceneCache.set(id, entry);
    }
  } else {
    evictOldestHdSceneIfNeeded();
    entry = createCachedSceneEntry(id, 0);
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
  return cached !== null && cached.status === 'ready' && cached.img.complete !== false && cached.img.naturalWidth > 0 && cached.img.naturalHeight > 0;
}

/** Exposes a loaded HD scene HTMLImageElement for clean foreground-layer re-blitting (e.g., station pavilion over rail train, bed quilt over sleeper). */
export function getLoadedHdSceneImage(id: HdSceneId): HTMLImageElement | null {
  const cached = getOrLoadHdScene(id);
  return cached !== null && cached.status === 'ready' && cached.img.complete !== false && cached.img.naturalWidth > 0 && cached.img.naturalHeight > 0
    ? cached.img
    : null;
}

/**
 * Draws an HD remastered `1280×720` pixel-art scene into a `w×h` world canvas (e.g. `640×360` at 2× HiDPI).
 * Returns `true` if drawn, or `false` if not yet installed / still loading (caller renders procedural fallback).
 */
// Bounded 6-slot LRU cache of pre-composited sky + terrain + time-of-day graded HD backdrops
// so each 60fps frame performs 1 crisp drawImage instead of 2 full-screen blits + gradient allocation!
const compositedBackdropCache = new Map<string, HTMLCanvasElement>();
const MAX_COMPOSITED_BACKDROPS = 6;

/** Releases all cached pre-composited HD backdrop offscreen canvases to reclaim VRAM. */
export function clearCompositedBackdropCache(): void {
  for (const canvas of compositedBackdropCache.values()) {
    canvas.width = 0;
    canvas.height = 0;
  }
  compositedBackdropCache.clear();
}

const MAX_BACKDROP_GRADIENTS_PER_CTX = 32;
const backdropGradientCache = new WeakMap<CanvasRenderingContext2D, Map<string, CanvasGradient>>();

function getCachedBackdropGradient(
  ctx: CanvasRenderingContext2D,
  key: string,
  builder: () => CanvasGradient
): CanvasGradient {
  let map = backdropGradientCache.get(ctx);
  if (!map) {
    map = new Map();
    backdropGradientCache.set(ctx, map);
  }
  const hit = map.get(key);
  if (hit) return hit;
  if (map.size >= MAX_BACKDROP_GRADIENTS_PER_CTX) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  const grad = builder();
  map.set(key, grad);
  return grad;
}

function getCompositedBackdropCanvas(
  key: string,
  skyImg: HTMLImageElement | null,
  mainImg: HTMLImageElement,
  skyMode: SkyMode,
  hasLiveSky: boolean,
  isIndoor: boolean,
  deferTimeTint: boolean
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (mainImg.complete === false || mainImg.naturalWidth <= 0 || mainImg.naturalHeight <= 0) return null;
  const hit = compositedBackdropCache.get(key);
  if (hit) {
    // Refresh LRU recency
    compositedBackdropCache.delete(key);
    compositedBackdropCache.set(key, hit);
    return hit;
  }
  const cw = mainImg.naturalWidth;
  const ch = mainImg.naturalHeight;
  if (compositedBackdropCache.size >= MAX_COMPOSITED_BACKDROPS) {
    const oldest = compositedBackdropCache.keys().next().value;
    if (oldest !== undefined) {
      const evicted = compositedBackdropCache.get(oldest);
      if (evicted) {
        evicted.width = 0;
        evicted.height = 0;
      }
      compositedBackdropCache.delete(oldest);
    }
  }
  const off = document.createElement('canvas');
  off.width = cw;
  off.height = ch;
  const c = off.getContext('2d');
  if (!c) {
    off.width = 0;
    off.height = 0;
    return null;
  }
  try {
    c.imageSmoothingEnabled = false;

    if (hasLiveSky) {
      if (skyImg && skyImg.complete !== false && skyImg.naturalWidth > 0 && skyImg.naturalHeight > 0) {
        c.drawImage(skyImg, 0, 0, cw, ch);
      } else {
        c.fillStyle = skyMode === 'night' ? '#0b1536' : skyMode === 'sunset' ? '#7c3a62' : '#38bdf8';
        c.fillRect(0, 0, cw, ch);
      }
    }
    c.drawImage(mainImg, 0, 0, cw, ch);

    if (!deferTimeTint) {
      if (hasLiveSky) {
        if (skyMode === 'sunset') {
          const g = c.createLinearGradient(0, ch * 0.25, 0, ch);
          g.addColorStop(0, 'rgba(249, 115, 22, 0.0)');
          g.addColorStop(0.28, 'rgba(249, 115, 22, 0.14)');
          g.addColorStop(1, 'rgba(180, 68, 36, 0.16)');
          c.fillStyle = g;
          c.fillRect(0, 0, cw, ch);
        } else if (skyMode === 'night') {
          const g = c.createLinearGradient(0, ch * 0.22, 0, ch);
          g.addColorStop(0, 'rgba(12, 20, 56, 0.0)');
          g.addColorStop(0.25, 'rgba(12, 20, 56, 0.30)');
          g.addColorStop(1, 'rgba(8, 15, 44, 0.36)');
          c.fillStyle = g;
          c.fillRect(0, 0, cw, ch);
        }
      } else if (skyMode === 'sunset') {
        c.fillStyle = isIndoor ? 'rgba(251, 146, 60, 0.09)' : 'rgba(249, 115, 22, 0.14)';
        c.fillRect(0, 0, cw, ch);
      } else if (skyMode === 'night') {
        c.fillStyle = isIndoor ? 'rgba(15, 23, 62, 0.14)' : 'rgba(12, 20, 56, 0.30)';
        c.fillRect(0, 0, cw, ch);
      }
    }

    compositedBackdropCache.set(key, off);
    return off;
  } catch {
    off.width = 0;
    off.height = 0;
    return null;
  }
}

export function drawHdSceneBackdrop(
  ctx: CanvasRenderingContext2D,
  id: HdSceneId,
  worldW: number,
  worldH: number,
  skyMode: SkyMode = 'day',
  opts?: { isIndoor?: boolean; deferTimeTint?: boolean }
): boolean {
  if (!Number.isFinite(worldW) || !Number.isFinite(worldH) || worldW <= 0 || worldH <= 0) return false;
  const cached = getOrLoadHdScene(id);
  if (!cached || cached.status !== 'ready' || cached.img.complete === false || cached.img.naturalWidth <= 0 || cached.img.naturalHeight <= 0) {
    return false;
  }

  const hasLiveSky = SKY_SWAPPABLE_SCENES.has(id);
  const isIndoor = Boolean(opts?.isIndoor);
  const deferTimeTint = Boolean(opts?.deferTimeTint);

  // Fast path: plain non-sky day scene with no tint needs zero offscreen copy!
  if (!hasLiveSky && (skyMode === 'day' || deferTimeTint)) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(cached.img, 0, 0, worldW, worldH);
    return true;
  }

  let skyImg: HTMLImageElement | null = null;
  let skyReadyKey = '0';
  if (hasLiveSky) {
    const skyId: HdSceneId =
      skyMode === 'night' ? 'sky_valley_night' : skyMode === 'sunset' ? 'sky_valley_sunset' : 'sky_valley_day';
    const skyCached = getOrLoadHdScene(skyId);
    if (
      skyCached &&
      skyCached.status === 'ready' &&
      skyCached.img.complete !== false &&
      skyCached.img.naturalWidth > 0 &&
      skyCached.img.naturalHeight > 0
    ) {
      skyImg = skyCached.img;
      skyReadyKey = '1';
    }
  }

  // Skip inserting degraded fallback renders (sky still loading) into compositedBackdropCache
  if (hasLiveSky && skyReadyKey === '0') {
    ctx.save();
    try {
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = skyMode === 'night' ? '#0b1536' : skyMode === 'sunset' ? '#7c3a62' : '#38bdf8';
      ctx.fillRect(0, 0, worldW, worldH);
      ctx.drawImage(cached.img, 0, 0, worldW, worldH);
      if (!deferTimeTint) {
        if (skyMode === 'sunset') {
          const g = getCachedBackdropGradient(ctx, `fallback-sunset|${worldH}`, () => {
            const grad = ctx.createLinearGradient(0, worldH * 0.25, 0, worldH);
            grad.addColorStop(0, 'rgba(249, 115, 22, 0.0)');
            grad.addColorStop(0.28, 'rgba(249, 115, 22, 0.14)');
            grad.addColorStop(1, 'rgba(180, 68, 36, 0.16)');
            return grad;
          });
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, worldW, worldH);
        } else if (skyMode === 'night') {
          const g = getCachedBackdropGradient(ctx, `fallback-night|${worldH}`, () => {
            const grad = ctx.createLinearGradient(0, worldH * 0.22, 0, worldH);
            grad.addColorStop(0, 'rgba(12, 20, 56, 0.0)');
            grad.addColorStop(0.25, 'rgba(12, 20, 56, 0.30)');
            grad.addColorStop(1, 'rgba(8, 15, 44, 0.36)');
            return grad;
          });
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, worldW, worldH);
        }
      }
    } finally {
      ctx.restore();
    }
    return true;
  }

  const cacheKey = `${id}|${skyMode}|${skyReadyKey}|${isIndoor ? 1 : 0}|${deferTimeTint ? 1 : 0}`;
  const composited = getCompositedBackdropCanvas(
    cacheKey,
    skyImg,
    cached.img,
    skyMode,
    hasLiveSky,
    isIndoor,
    deferTimeTint
  );
  if (composited) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(composited, 0, 0, worldW, worldH);
    return true;
  }

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(cached.img, 0, 0, worldW, worldH);
  } finally {
    ctx.restore();
  }
  return true;
}

/** Applies the standard indoor Sunset / Night atmospheric glaze over a composited indoor backdrop or clipped patch. */
export function applyIndoorSkyGlaze(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  skyMode: SkyMode
): void {
  if (skyMode === 'day' || !Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return;
  ctx.save();
  try {
    ctx.fillStyle = skyMode === 'sunset' ? 'rgba(251, 146, 60, 0.09)' : 'rgba(15, 23, 62, 0.14)';
    ctx.fillRect(0, 0, w, h);
  } finally {
    ctx.restore();
  }
}

/** Applies consistent twilight / moonlight atmospheric grading over extracted terrain, buildings & trees BEFORE emissive lights/fire! */
export function applyOutdoorTerrainTimeGrade(
  ctx: CanvasRenderingContext2D,
  worldW: number,
  worldH: number,
  skyMode: SkyMode
): void {
  if (!Number.isFinite(worldW) || !Number.isFinite(worldH) || worldW <= 0 || worldH <= 0) return;
  if (skyMode === 'day') return;
  ctx.save();
  try {
    if (skyMode === 'sunset') {
      const g = getCachedBackdropGradient(ctx, `terrain-sunset|${worldH}`, () => {
        const grad = ctx.createLinearGradient(0, worldH * 0.22, 0, worldH);
        grad.addColorStop(0, 'rgba(249, 115, 22, 0.0)');
        grad.addColorStop(0.26, 'rgba(249, 115, 22, 0.15)');
        grad.addColorStop(1, 'rgba(180, 68, 36, 0.17)');
        return grad;
      });
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, worldW, worldH);
    } else if (skyMode === 'night') {
      const g = getCachedBackdropGradient(ctx, `terrain-night|${worldH}`, () => {
        const grad = ctx.createLinearGradient(0, worldH * 0.20, 0, worldH);
        grad.addColorStop(0, 'rgba(12, 20, 56, 0.0)');
        grad.addColorStop(0.24, 'rgba(12, 20, 56, 0.32)');
        grad.addColorStop(1, 'rgba(8, 15, 44, 0.38)');
        return grad;
      });
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, worldW, worldH);
    }
  } finally {
    ctx.restore();
  }
}

/**
 * Blits an HD 1280×720 pixel-art backdrop for a Mystery Instance Room or Story Theater Stage.
 *
 * Strictly checks `READY_HD_SCENES.has(sceneId)` first so ungenerated batches incur ZERO 404s
 * and fall back seamlessly to the existing procedural renderer.
 * Uses pure integer nearest-neighbor blitting (`imageSmoothingEnabled = false`) with optional
 * mood/darkness/otherworld/dawn glazing (zero `shadowBlur`).
 */
export function drawHdInstanceBackdrop(
  ctx: CanvasRenderingContext2D,
  sceneId: HdSceneId,
  w: number,
  h: number,
  opts?: {
    offsetY?: number;
    darkenAlpha?: number;
    dawnProgress?: number;
    otherworldAlpha?: number;
  }
): boolean {
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return false;
  if (!READY_HD_SCENES.has(sceneId)) return false;
  const cached = getOrLoadHdScene(sceneId);
  if (!cached || cached.status !== 'ready' || cached.img.complete === false || cached.img.naturalWidth <= 0 || cached.img.naturalHeight <= 0) {
    return false;
  }

  const rawOy = opts?.offsetY;
  const oy = rawOy !== undefined && Number.isFinite(rawOy) ? Math.round(rawOy) : 0;
  const rawDarken = opts?.darkenAlpha;
  const darken = rawDarken !== undefined && Number.isFinite(rawDarken) ? Math.max(0, Math.min(0.75, rawDarken)) : 0;
  const rawDawn = opts?.dawnProgress;
  const dawn = rawDawn !== undefined && Number.isFinite(rawDawn) ? Math.max(0, Math.min(1, rawDawn)) : 0;
  const rawOtherworld = opts?.otherworldAlpha;
  const otherworld =
    rawOtherworld !== undefined && Number.isFinite(rawOtherworld) ? Math.max(0, Math.min(1, rawOtherworld)) : 0;

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;

    if (oy !== 0) {
      ctx.fillStyle = '#0b0d14';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(cached.img, 0, oy, w, h);

    if (darken > 0.005) {
      ctx.fillStyle = `rgba(8, 12, 24, ${darken.toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }

    if (otherworld > 0.01) {
      const g = getCachedBackdropGradient(ctx, `inst-otherworld|${h}`, () => {
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, 'rgba(92, 12, 34, 0.24)');
        grad.addColorStop(0.55, 'rgba(54, 10, 32, 0.16)');
        grad.addColorStop(1, 'rgba(28, 6, 22, 0.22)');
        return grad;
      });
      const prevAlpha = ctx.globalAlpha;
      ctx.globalAlpha = prevAlpha * otherworld;
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = prevAlpha;
    }

    if (dawn > 0.01) {
      const g = getCachedBackdropGradient(ctx, `inst-dawn|${h}`, () => {
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, 'rgba(255, 226, 152, 0.18)');
        grad.addColorStop(0.52, 'rgba(251, 191, 96, 0.14)');
        grad.addColorStop(1, 'rgba(249, 146, 72, 0.08)');
        return grad;
      });
      const prevAlpha = ctx.globalAlpha;
      ctx.globalAlpha = prevAlpha * dawn;
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = prevAlpha;
    }
  } finally {
    ctx.restore();
  }
  return true;
}

/** Returns relative URL for an HD UI/mystery backdrop image if ready, else null */
export function getHdSceneUrl(id: HdSceneId): string | null {
  if (!READY_HD_SCENES.has(id)) return null;
  return resolvePublicAssetUrl(`scenes/hd/${id}.webp?v=${HD_SCENE_VER}`);
}
