import type { CharacterConfig, CharacterSpecies, OutfitStyle, PetConfig, PetOutfit, PetSpecies } from './character';
import {
  ACTIONS_8F_VER,
  READY_8F_ACTIONS,
  type Nb3Action8fName,
} from './nb3Actions8fManifest';
import {
  getCustomizedNb3CharacterCanvas,
  getCustomizedNb3PetCanvas,
  preloadNb3PetAccessorySheet,
  resolvePlayerNb3SpriteId,
} from './nb3Customization';
import { resolvePublicAssetUrl } from './publicAssetUrl';

/**
 * Unified Nano Banana 3 (`nb3-pixel-character-craft`) Studio-Grade True-Pixel Sprite Engine
 *
 * Loads extracted, `--lock-head` stabilized transparent WebP sprite sheets from
 * organized subdirectories under `./sprites/nb3/` (`players/<species>/`, `pets/<species>/`,
 * `npcs/<category>/`, `sheets/`, and `actions_8f/<character>/`) via 100% relative URLs
 * so local Express, Steam/Electron, GitHub Pages, and offline Android APK all resolve identically.
 *
 * Strictly pure integer pixel rendering (`imageSmoothingEnabled = false`, ZERO `shadowBlur`).
 * Automatically mirrors East-facing (`right`) sprites cleanly for West-facing (`left`),
 * and gracefully falls back to procedural rendering only while an asset is loading.
 */

export interface Nb3SpriteEntry {
  /** Filename inside `client/public/sprites/nb3/` without `.png` */
  readonly file: string;
  /** Optional 3/4 Front / South view strip filename (without `.png`) for pseudo-3D turning & South travel */
  readonly frontFile?: string;
  /** Optional Back / North view strip filename (without `.png`) for walking away toward doors/buildings */
  readonly backFile?: string;
  /** Optional 6-frame interactive pose sheet filename (without `.png`): sit_a, sit_b, crouch, reach, hold, cheer */
  readonly actionsFile?: string;
  /** Native square cell size in pixels (`64` for studio_64, `48` for cozy_48 pets/animals) */
  readonly cell: number;
  /** Number of horizontal frames (`8` for humanoid walk cycles, `4` for pet paw-trot cycles, `1` for stationary sprites) */
  readonly frames: 1 | 4 | 8;
  /** Native facing direction baked into the PNG (`'right'` for E-facing strips & 3/4 SE ref1 cards) */
  readonly nativeFacing: 'right' | 'left';
  /** Ground foot baseline Y inside the cell (58 for studio_64, 42 for cozy_48) */
  readonly footY: number;
  /** Logical world draw size in 640×360 coordinates (rendered at 2× HiDPI on 1280×720 canvas!) */
  readonly worldSize: number;
}

function studio64(
  file: string,
  frames: 1 | 8 = 8,
  worldSize = 52,
  extra?: { frontFile?: string; backFile?: string; actionsFile?: string }
): Nb3SpriteEntry {
  return {
    file,
    frontFile: extra?.frontFile,
    backFile: extra?.backFile,
    actionsFile: extra?.actionsFile,
    cell: 256,
    frames,
    nativeFacing: 'right',
    footY: 236,
    worldSize,
  };
}

function cozy48(file: string, worldSize = 30, footY = 43, frames: 1 | 4 = 4): Nb3SpriteEntry {
  return { file, cell: 48, frames, nativeFacing: 'right', footY, worldSize };
}

function petHd256(file: string, worldSize = 38, footY = 236, frames: 1 | 4 = 4): Nb3SpriteEntry {
  return { file, cell: 256, frames, nativeFacing: 'right', footY, worldSize };
}

/**
 * Registry of all 77 verified, extracted NB3 studio-grade sprites bundled in `client/public/sprites/nb3/`.
 * Keys follow clear namespaced IDs:
 *  - `player_<species>` (9/9 playable species — `player_fox` 8-frame `--lock-head` walk strip)
 *  - `pet_<species>` (8/8 companion pets)
 *  - `town_<TownNpcId>` (12/12 Home Valley town residents — `town_fox_shopkeeper` 8-frame walk strip)
 *  - `story_<StoryActorSpecies>` (17/17 Story Theater & Landmark cast — `story_black_panther` 8-frame walk strip)
 *  - `mystery_<MysteryCastSpriteId>` (24/24 Mystery Instance cast; `mystery_fox_miko` shared with Maple Town, `mystery_seagull_captain` shared with Lighthouse Interior)
 *  - `outer_<npcId>` (7 Outer Town exclusive NPCs across Seaside, Aurora Snow Town, Maple Town & Coral Island)
 */
export const NB3_SPRITE_MANIFEST: Record<string, Nb3SpriteEntry> = {
  // === 1. Playable Protagonists (19 species — base + 6-pose interactive action sheets + 108 native NB3 6-outfit sheets!) ===
  player_fox: studio64('player_fox', 8, 52, { actionsFile: 'player_fox_hoodie_actions' }),
  player_cat: studio64('player_cat', 8, 52, { actionsFile: 'player_cat_actions' }),
  player_bunny: studio64('player_bunny', 8, 52, { actionsFile: 'player_bunny_actions' }),
  player_wolf: studio64('player_wolf', 8, 52, { actionsFile: 'player_wolf_actions' }),
  player_bear: studio64('player_bear', 8, 52, { actionsFile: 'player_bear_actions' }),
  player_panda: studio64('player_panda', 8, 52, { actionsFile: 'player_panda_actions' }),
  player_dragon: studio64('player_dragon', 8, 52, { actionsFile: 'player_dragon_actions' }),
  player_deer: studio64('player_deer', 8, 52, { actionsFile: 'player_deer_actions' }),
  player_snowleopard: studio64('player_snowleopard', 8, 52, { actionsFile: 'player_snowleopard_actions' }),
  player_dragonwolf: studio64('player_dragonwolf', 8, 52, { actionsFile: 'player_dragonwolf_actions' }),
  player_tiger: studio64('player_tiger', 8, 52, { actionsFile: 'player_tiger_actions' }),
  player_owl: studio64('player_owl', 8, 52, { actionsFile: 'player_owl_actions' }),
  player_corgi: studio64('player_corgi', 8, 52, { actionsFile: 'player_corgi_actions' }),
  player_panther: studio64('player_panther', 8, 52, { actionsFile: 'player_panther_actions' }),
  player_shiba: studio64('player_shiba', 8, 52, { actionsFile: 'player_shiba_actions' }),
  player_raccoon: studio64('player_raccoon', 8, 52, { actionsFile: 'player_raccoon_actions' }),
  player_otter: studio64('player_otter', 8, 52, { actionsFile: 'player_otter_actions' }),
  player_ramian: studio64('player_ramian', 8, 52, { actionsFile: 'player_ramian_actions' }),
  town_ramian_bluepanda: studio64('town_ramian_bluepanda', 8, 52, { actionsFile: 'town_ramian_bluepanda_actions' }),
  player_rf_cui: studio64('player_rf_cui', 8, 52, { actionsFile: 'player_rf_cui_actions' }),
  town_rf_cuimingzhe: studio64('town_rf_cuimingzhe', 8, 52, { actionsFile: 'town_rf_cuimingzhe_actions' }),
  player_lingxun: studio64('player_lingxun', 8, 52, { actionsFile: 'player_lingxun_actions' }),
  town_lingxun: studio64('town_lingxun', 8, 52, { actionsFile: 'town_lingxun_actions' }),
  player_cuicuisha: studio64('player_cuicuisha', 8, 52, { actionsFile: 'player_cuicuisha_actions' }),
  town_cuicuisha: studio64('town_cuicuisha', 8, 52, { actionsFile: 'town_cuicuisha_actions' }),
  player_xiaoyu: studio64('player_xiaoyu', 8, 52, { actionsFile: 'player_xiaoyu_actions' }),
  town_xiaoyu: studio64('town_xiaoyu', 8, 52, { actionsFile: 'town_xiaoyu_actions' }),
  player_dongdong: studio64('player_dongdong', 8, 52, { actionsFile: 'player_dongdong_actions' }),
  town_dongdong: studio64('town_dongdong', 8, 52, { actionsFile: 'town_dongdong_actions' }),
  player_mingsu: studio64('player_mingsu', 8, 52, { actionsFile: 'player_mingsu_actions' }),
  town_mingsu: studio64('town_mingsu', 8, 52, { actionsFile: 'town_mingsu_actions' }),

  // === 2. Companion Pets (8 species native HD-256 4-frame strips + layered HD-256 outfits!) ===
  pet_bunny: petHd256('pet_bunny', 38),
  pet_cat: petHd256('pet_cat', 38),
  pet_penguin: petHd256('pet_penguin', 38),
  pet_shiba: petHd256('pet_shiba', 38),
  pet_fox: petHd256('pet_fox', 38),
  pet_panda: petHd256('pet_panda', 38),
  pet_duck: petHd256('pet_duck', 38),
  pet_dragon: petHd256('pet_dragon', 38),

  // === 3. Home Valley Town NPCs (12/12) ===
  town_fox_shopkeeper: studio64('town_fox_shopkeeper', 8, 52),
  town_calico_gardener: studio64('town_calico_gardener'),
  town_beaver_angler: studio64('town_beaver_angler'),
  town_otter_painter: studio64('town_otter_painter'),
  town_corgi_farmer: studio64('town_corgi_farmer'),
  town_collie_herder: studio64('town_collie_herder'),
  town_corgi_instructor: studio64('town_corgi_instructor'),
  town_bunny_newsie: studio64('town_bunny_newsie'),
  town_bear_scrub_master: studio64('town_bear_scrub_master'),
  town_redfox_okami: studio64('town_redfox_okami'),
  town_raccoon_gacha: studio64('town_raccoon_gacha'),
  town_snowleopard_gamer: studio64('town_snowleopard_gamer'),

  // === 4. Story Theater & Landmark Cast (17/17) ===
  story_black_panther: studio64('story_black_panther', 8, 54),
  story_angora_bunny: studio64('story_angora_bunny'),
  story_snow_fox: studio64('story_snow_fox'),
  story_fox_mom: studio64('story_fox_mom'),
  story_fold_cat: studio64('story_fold_cat'),
  story_persian_cat: studio64('story_persian_cat'),
  story_shiba_friend: studio64('story_shiba_friend'),
  story_leopard_boss: studio64('story_leopard_boss'),
  story_wolf_officer: studio64('story_wolf_officer'),
  story_golden_lion: studio64('story_golden_lion'),
  story_shiba_hero: studio64('story_shiba_hero'),
  story_elder_shiba: studio64('story_elder_shiba'),
  story_hyena_raider: studio64('story_hyena_raider'),
  story_zombie_hound: studio64('story_zombie_hound'),
  story_owl_teacher: studio64('story_owl_teacher'),
  story_courier_owl: studio64('story_courier_owl'),
  story_peacock_fiance: studio64('story_peacock_fiance'),

  // === 5. Mystery Instance Cast (24/24) ===
  // 404 Zoo (5)
  mystery_sloth_clerk: studio64('mystery_sloth_clerk'),
  mystery_sika_deer: studio64('mystery_sika_deer'),
  mystery_dolphin_keeper: studio64('mystery_dolphin_keeper'),
  mystery_white_lion: studio64('mystery_white_lion'),
  mystery_owl_director: studio64('mystery_owl_director'),
  // Mist Lighthouse (3)
  mystery_seagull_captain: studio64('mystery_seagull_captain'),
  mystery_otter_postman: studio64('mystery_otter_postman'),
  mystery_beluga_officer: studio64('mystery_beluga_officer'),
  // Maple Parade (5 — `mystery_fox_miko` shared with Maple Town)
  mystery_fox_miko: studio64('mystery_fox_miko'),
  mystery_tanuki_teller: studio64('mystery_tanuki_teller'),
  mystery_blackcat_craft: studio64('mystery_blackcat_craft'),
  mystery_crane_flutist: studio64('mystery_crane_flutist'),
  mystery_ninetails_elder: studio64('mystery_ninetails_elder'),
  // Ghost Ship (5)
  mystery_orca_captain: studio64('mystery_orca_captain'),
  mystery_redfox_mate: studio64('mystery_redfox_mate'),
  mystery_snowowl_nav: studio64('mystery_snowowl_nav'),
  mystery_bear_bosun: studio64('mystery_bear_bosun'),
  mystery_seal_spirit: studio64('mystery_seal_spirit'),
  // Snowstorm Manor (6)
  mystery_wolf_butler: studio64('mystery_wolf_butler'),
  mystery_owl_doctor: studio64('mystery_owl_doctor'),
  mystery_cat_heiress: studio64('mystery_cat_heiress'),
  mystery_bear_dealer: studio64('mystery_bear_dealer'),
  mystery_silverfox_pianist: studio64('mystery_silverfox_pianist'),
  mystery_shiba_lord: studio64('mystery_shiba_lord'),
  // Expansion 4 Mystery Instances — 12 bespoke HD-256 NB3 cast sprites (single-frame standing 3/4 East-facing)
  mystery_xiaoxia_cinema: studio64('mystery_xiaoxia_cinema', 1, 52),
  mystery_mozhu_cinema: studio64('mystery_mozhu_cinema', 1, 52),
  mystery_ali_cinema: studio64('mystery_ali_cinema', 1, 52),
  mystery_mozhua_cinema: studio64('mystery_mozhua_cinema', 1, 52),
  mystery_chenge_museum: studio64('mystery_chenge_museum', 1, 52),
  mystery_linlu_museum: studio64('mystery_linlu_museum', 1, 52),
  mystery_baiqi_museum: studio64('mystery_baiqi_museum', 1, 52),
  mystery_laoju_museum: studio64('mystery_laoju_museum', 1, 52),
  mystery_yunduo_obs: studio64('mystery_yunduo_obs', 1, 52),
  mystery_allen_obs: studio64('mystery_allen_obs', 1, 52),
  mystery_baiyu_obs: studio64('mystery_baiyu_obs', 1, 52),
  mystery_linyue_honey: studio64('mystery_linyue_honey', 1, 52),

  // === 6. Outer Town Exclusive NPCs (7) ===
  outer_surf_shiba: studio64('outer_surf_shiba'),
  outer_baby_seal: cozy48('outer_baby_seal', 30, 48, 1),
  outer_polar_ranger: studio64('outer_polar_ranger'),
  outer_penguin_coach: studio64('outer_penguin_coach'),
  outer_shiba_chef: studio64('outer_shiba_chef'),
  outer_raccoon_artisan: studio64('outer_raccoon_artisan'),
  outer_turtle_shipwright: studio64('outer_turtle_shipwright'),
  outer_parrot_bartender: studio64('outer_parrot_bartender'),

  // === 7. Station Ticket Clerks, Stall Chefs & Building Interior NPCs (11/11) ===
  booth_owl_ticket_agent: studio64('booth_owl_ticket_agent'),
  booth_otter_chef: studio64('booth_otter_chef'),
  interior_npc_ayan: studio64('interior_npc_ayan'),
  interior_npc_zhuzhu: studio64('interior_npc_zhuzhu'),
  interior_npc_naitang: studio64('interior_npc_naitang'),
  interior_npc_fengbo: studio64('interior_npc_fengbo'),
  interior_npc_zhouming: studio64('interior_npc_zhouming'),
  interior_npc_mili: studio64('interior_npc_mili'),
  interior_npc_linxi: studio64('interior_npc_linxi'),
  interior_npc_chenrui: studio64('interior_npc_chenrui'),
  interior_npc_tiedun: studio64('interior_npc_tiedun'),
};

// Per-skin 8-pose HD-256 action sheets (`2048×256`: sit_a, sit_b, crouch, reach, hold, cheer/dance_a, sleep_lie, dance_b).
// Keys use `<species>_<outfit>` (e.g. `fox_hoodie`, `rf_cui_cloak`). Skins listed here load their bespoke
// `player_<species>_<outfit>_actions.png`; skins not yet generated gracefully fall back to `player_<species>_actions.png`
// with ZERO 404s!
export const READY_PER_SKIN_ACTIONS: ReadonlySet<string> = new Set<string>([
  'rf_cui_none', 'rf_cui_hoodie', 'rf_cui_overalls', 'rf_cui_cloak', 'rf_cui_plaid', 'rf_cui_sweater', 'rf_cui_cyber',
  'ramian_none', 'ramian_hoodie', 'ramian_overalls', 'ramian_cloak', 'ramian_plaid', 'ramian_sweater', 'ramian_cyber',
  'fox_none', 'fox_hoodie', 'fox_overalls', 'fox_cloak', 'fox_plaid', 'fox_sweater', 'fox_cyber',
  'cat_none', 'cat_hoodie', 'cat_overalls', 'cat_cloak', 'cat_plaid', 'cat_sweater', 'cat_cyber',
  'bunny_none', 'bunny_hoodie', 'bunny_overalls', 'bunny_cloak', 'bunny_plaid', 'bunny_sweater', 'bunny_cyber',
  'wolf_none', 'wolf_hoodie', 'wolf_overalls', 'wolf_cloak', 'wolf_plaid', 'wolf_sweater', 'wolf_cyber',
  'snowleopard_none', 'snowleopard_hoodie', 'snowleopard_overalls', 'snowleopard_cloak', 'snowleopard_plaid', 'snowleopard_sweater', 'snowleopard_cyber',
  'dragon_none', 'dragon_hoodie', 'dragon_overalls', 'dragon_cloak', 'dragon_plaid', 'dragon_sweater', 'dragon_cyber',
  'dragonwolf_none', 'dragonwolf_hoodie', 'dragonwolf_overalls', 'dragonwolf_cloak', 'dragonwolf_plaid', 'dragonwolf_sweater', 'dragonwolf_cyber',
  'panda_none', 'panda_hoodie', 'panda_overalls', 'panda_cloak', 'panda_plaid', 'panda_sweater', 'panda_cyber',
  'bear_none', 'bear_hoodie', 'bear_overalls', 'bear_cloak', 'bear_plaid', 'bear_sweater', 'bear_cyber',
  'deer_none', 'deer_hoodie', 'deer_overalls', 'deer_cloak', 'deer_plaid', 'deer_sweater', 'deer_cyber',
  'tiger_none', 'tiger_hoodie', 'tiger_overalls', 'tiger_cloak', 'tiger_plaid', 'tiger_sweater', 'tiger_cyber',
  'owl_none', 'owl_hoodie', 'owl_overalls', 'owl_cloak', 'owl_plaid', 'owl_sweater', 'owl_cyber',
  'corgi_none', 'corgi_hoodie', 'corgi_overalls', 'corgi_cloak', 'corgi_plaid', 'corgi_sweater', 'corgi_cyber',
  'panther_none', 'panther_hoodie', 'panther_overalls', 'panther_cloak', 'panther_plaid', 'panther_sweater', 'panther_cyber',
  'shiba_none', 'shiba_hoodie', 'shiba_overalls', 'shiba_cloak', 'shiba_plaid', 'shiba_sweater', 'shiba_cyber',
  'raccoon_none', 'raccoon_hoodie', 'raccoon_overalls', 'raccoon_cloak', 'raccoon_plaid', 'raccoon_sweater', 'raccoon_cyber',
  'otter_none', 'otter_hoodie', 'otter_overalls', 'otter_cloak', 'otter_plaid', 'otter_sweater', 'otter_cyber',
  'lingxun_none', 'lingxun_hoodie', 'lingxun_overalls', 'lingxun_cloak', 'lingxun_plaid', 'lingxun_sweater', 'lingxun_cyber',
  'cuicuisha_none', 'cuicuisha_hoodie', 'cuicuisha_overalls', 'cuicuisha_cloak', 'cuicuisha_plaid', 'cuicuisha_sweater', 'cuicuisha_cyber',
  'xiaoyu_none', 'xiaoyu_hoodie', 'xiaoyu_overalls', 'xiaoyu_cloak', 'xiaoyu_plaid', 'xiaoyu_sweater', 'xiaoyu_cyber',
  'dongdong_none', 'dongdong_hoodie', 'dongdong_overalls', 'dongdong_cloak', 'dongdong_plaid', 'dongdong_sweater', 'dongdong_cyber',
  'mingsu_none', 'mingsu_hoodie', 'mingsu_overalls', 'mingsu_cloak', 'mingsu_plaid', 'mingsu_sweater', 'mingsu_cyber',
]);

// Register all 24 playable species × 7 native single-layer NB3 outfits (none/swimwear + 6 outfits = 168 sheets!)
const WARDROBE_SPECIES: readonly CharacterSpecies[] = [
  'fox', 'cat', 'bunny', 'wolf', 'bear', 'panda', 'dragon', 'deer',
  'snowleopard', 'dragonwolf', 'tiger', 'owl', 'corgi', 'panther', 'shiba', 'raccoon', 'otter', 'ramian', 'rf_cui', 'lingxun', 'cuicuisha', 'xiaoyu', 'dongdong', 'mingsu',
];
const WARDROBE_OUTFITS: readonly OutfitStyle[] = [
  'none', 'hoodie', 'overalls', 'cloak', 'plaid', 'sweater', 'cyber',
];
for (const sp of WARDROBE_SPECIES) {
  for (const style of WARDROBE_OUTFITS) {
    const id = `player_${sp}_${style}`;
    const skinKey = `${sp}_${style}`;
    const actionsFile = READY_PER_SKIN_ACTIONS.has(skinKey)
      ? `player_${skinKey}_actions`
      : `player_${sp}_actions`;
    NB3_SPRITE_MANIFEST[id] = studio64(id, 8, 52, { actionsFile });
  }
}
if (READY_PER_SKIN_ACTIONS.has('fox_hoodie')) {
  NB3_SPRITE_MANIFEST.player_fox = studio64('player_fox', 8, 52, {
    actionsFile: 'player_fox_hoodie_actions',
  });
}

const PET_BESPOKE_OUTFIT_IDS: readonly Exclude<PetOutfit, 'none'>[] = [
  'scarf',
  'bowtie',
  'crown',
  'hat',
  'shades',
  'backpack',
  'tophat',
  'wings',
];

/**
 * All 8 companion pet species now ship full bespoke per-outfit HD-256 4-frame walk-cycle sheets
 * (`pet_<species>_<outfit>.webp`, 8 species × 9 forms = 72 sheets / 288 unique frames!).
 */
export const READY_BESPOKE_PET_OUTFIT_SPECIES: ReadonlySet<PetSpecies> = new Set<PetSpecies>([
  'cat',
  'shiba',
  'bunny',
  'fox',
  'duck',
  'dragon',
  'panda',
  'penguin',
]);

for (const sp of READY_BESPOKE_PET_OUTFIT_SPECIES) {
  for (const outfit of PET_BESPOKE_OUTFIT_IDS) {
    const key = `pet_${sp}_${outfit}`;
    NB3_SPRITE_MANIFEST[key] = petHd256(key, 38);
  }
}

/** Resolves the HD-256 NB3 sprite ID for any companion pet, routing to bespoke per-outfit walk sheets when ready. */
export function resolvePetNb3SpriteId(pet: PetConfig): string {
  if (pet.outfit !== 'none' && READY_BESPOKE_PET_OUTFIT_SPECIES.has(pet.species)) {
    return `pet_${pet.species}_${pet.outfit}`;
  }
  return `pet_${pet.species}`;
}

/** Pre-warm the HD-256 base sheet and bespoke outfit sheets (or fallback overlay atlas) for zero-lag Pet House switching. */
export function preloadPetWardrobeNb3(species: PetSpecies): void {
  if (READY_BESPOKE_PET_OUTFIT_SPECIES.has(species)) {
    preloadNb3Sprites([
      `pet_${species}`,
      ...PET_BESPOKE_OUTFIT_IDS.map((outfit) => `pet_${species}_${outfit}`),
    ]);
    return;
  }
  preloadNb3Sprites([`pet_${species}`]);
  preloadNb3PetAccessorySheet();
}

// Warm up core player, yard & flagship sprites automatically in browser environments
if (typeof window !== 'undefined') {
  queueMicrotask(() => {
    preloadNb3Sprites([
      'player_fox',
      'pet_fox',
      'pet_cat',
      'pet_shiba',
      'pet_bunny',
      'pet_penguin',
      'town_fox_shopkeeper',
      'town_calico_gardener',
      'story_black_panther',
      'story_snow_fox',
      'mystery_fox_miko',
    ]);
  });
}

const SPRITE_RETRY_DELAY_MS = 5000;
const SPRITE_MAX_RETRIES = 2;
const MAX_SPRITE_CACHE = 48;
const MAX_ACTION_8F_CACHE = 32;
const MAX_GAIT_TRACKER = 96;
const MAX_ACTION_TRANSITION_TRACKER = 96;

interface CachedSprite {
  img: HTMLImageElement;
  status: 'loading' | 'ready' | 'error';
  errorAtMs?: number;
  retries?: number;
}

function isSpriteEntryDrawable(entry: CachedSprite | null): entry is CachedSprite {
  return (
    entry !== null &&
    entry.status === 'ready' &&
    entry.img.complete &&
    entry.img.naturalWidth > 0 &&
    entry.img.naturalHeight > 0
  );
}

const spriteCache = new Map<string, CachedSprite>();

function disposeCachedSprite(entry: CachedSprite): void {
  entry.img.onload = null;
  entry.img.onerror = null;
  entry.img.src = '';
}

function setBoundedSpriteCache(
  cache: Map<string, CachedSprite>,
  maxSize: number,
  key: string,
  entry: CachedSprite
): void {
  if (cache.has(key)) {
    const prev = cache.get(key);
    cache.delete(key);
    if (prev && prev !== entry) {
      disposeCachedSprite(prev);
    }
  }
  while (cache.size >= maxSize) {
    let evictKey: string | undefined;
    for (const [k, v] of cache) {
      if (v.status !== 'loading') {
        evictKey = k;
        break;
      }
    }
    if (evictKey === undefined) {
      evictKey = cache.keys().next().value;
    }
    if (evictKey === undefined) break;
    const evicted = cache.get(evictKey);
    cache.delete(evictKey);
    if (evicted) {
      disposeCachedSprite(evicted);
    }
  }
  cache.set(key, entry);
}

interface GaitState {
  readyOutfit?: { id: string; config: CharacterConfig };
  lastX: number;
  lastY: number;
  lastMs: number;
  lastMovedMs: number;
  dist: number;
  /** Continuous accumulated frame phase (in animation frames) — guarantees silky 7.2-11.5 fps pixel cadence, zero twitching! */
  animFrame: number;
  /** Smooth horizontal turn factor (-1 = left, +1 = right) for crisp ~95ms Left<->Right turn pivot */
  turnX: number;
  /** Tracked moving state & timestamp for smooth ~90ms Side-Walk <-> Front-Idle turn pivot */
  wasMoving: boolean;
  poseSwitchMs: number;
  /** Smoothed ground speed (px/sec) to blend strolling vs running stride length cleanly */
  smoothSpeed: number;
}

const gaitTracker = new Map<string, GaitState>();

function nowTimestampMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function createCachedSpriteEntry(src: string, retries: number): CachedSprite {
  const img = new Image();
  img.decoding = 'async';
  const entry: CachedSprite = { img, status: 'loading', retries };
  img.onload = () => {
    img.onload = null;
    img.onerror = null;
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      entry.status = 'ready';
    } else {
      entry.status = 'error';
      entry.errorAtMs = nowTimestampMs();
    }
  };
  img.onerror = () => {
    img.onload = null;
    img.onerror = null;
    entry.status = 'error';
    entry.errorAtMs = nowTimestampMs();
  };
  img.src = src;
  return entry;
}

function canRetryCachedSprite(entry: CachedSprite): boolean {
  if (entry.status !== 'error') return false;
  const retries = entry.retries ?? 0;
  if (retries >= SPRITE_MAX_RETRIES || entry.errorAtMs === undefined) return false;
  return nowTimestampMs() - entry.errorAtMs >= SPRITE_RETRY_DELAY_MS;
}

/**
 * Resolve an NB3 sprite stem (without `.webp`) to its organized relative path under `sprites/nb3/`.
 * E.g. `player_dongdong_hoodie` -> `players/dongdong/player_dongdong_hoodie`,
 *      `player_rf_cui_cloak` -> `players/rf_cui/player_rf_cui_cloak`,
 *      `pet_cat_scarf` -> `pets/cat/pet_cat_scarf`,
 *      `town_dongdong` -> `npcs/town/town_dongdong`,
 *      `pet_accessories_256` -> `sheets/pet_accessories_256`.
 */
export function resolveNb3SpriteRelPath(file: string): string {
  // The default Dongdong walk and pose sheets are byte-identical to the hoodie versions.
  if (file === 'player_dongdong') file = 'player_dongdong_hoodie';
  if (file === 'player_dongdong_actions') file = 'player_dongdong_hoodie_actions';
  if (file === 'pet_accessories_256' || file.startsWith('nb3_')) {
    return `sheets/${file}`;
  }
  if (file.startsWith('player_')) {
    if (file === 'player_rf_cui' || file.startsWith('player_rf_cui_')) {
      return `players/rf_cui/${file}`;
    }
    const sp = file.slice('player_'.length).split('_')[0];
    return `players/${sp}/${file}`;
  }
  if (file.startsWith('pet_')) {
    const sp = file.slice('pet_'.length).split('_')[0];
    return `pets/${sp}/${file}`;
  }
  if (file.startsWith('town_')) return `npcs/town/${file}`;
  if (file.startsWith('mystery_')) return `npcs/mystery/${file}`;
  if (file.startsWith('story_')) return `npcs/story/${file}`;
  if (file.startsWith('interior_')) return `npcs/interior/${file}`;
  if (file.startsWith('outer_')) return `npcs/outer/${file}`;
  if (file.startsWith('booth_')) return `npcs/booth/${file}`;
  return file;
}

/**
 * Resolve an 8-frame action strip key (without `.webp`) to its organized relative path under `sprites/nb3/actions_8f/`.
 * E.g. `dongdong_hoodie_drink_tea` -> `dongdong/dongdong_hoodie_drink_tea`,
 *      `rf_cui_cloak_wave_greet` -> `rf_cui/rf_cui_cloak_wave_greet`.
 */
export function resolveNb3Action8fRelPath(key: string): string {
  if (key.startsWith('rf_cui_')) {
    return `rf_cui/${key}`;
  }
  const ch = key.split('_')[0];
  return `${ch}/${key}`;
}

function getOrLoadSprite(file: string): CachedSprite | null {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
  // The default Dongdong walk and pose sheets are byte-identical to the hoodie versions.
  if (file === 'player_dongdong') file = 'player_dongdong_hoodie';
  if (file === 'player_dongdong_actions') file = 'player_dongdong_hoodie_actions';
  const ver = file.startsWith('pet_') ? '20261221_pet_hd256_v1' : '20261217_cal_v6';
  const relPath = resolveNb3SpriteRelPath(file);
  let entry = spriteCache.get(file);
  if (entry) {
    if (canRetryCachedSprite(entry)) {
      const nextRetries = (entry.retries ?? 0) + 1;
      entry = createCachedSpriteEntry(
        resolvePublicAssetUrl(`sprites/nb3/${relPath}.webp?v=${ver}&retry=${nextRetries}`),
        nextRetries
      );
      setBoundedSpriteCache(spriteCache, MAX_SPRITE_CACHE, file, entry);
    } else {
      spriteCache.delete(file);
      spriteCache.set(file, entry);
    }
    return entry;
  }
  entry = createCachedSpriteEntry(
    resolvePublicAssetUrl(`sprites/nb3/${relPath}.webp?v=${ver}`),
    0
  );
  setBoundedSpriteCache(spriteCache, MAX_SPRITE_CACHE, file, entry);
  return entry;
}

function getNb3SpriteMeta(id: string): Nb3SpriteEntry | undefined {
  return Object.prototype.hasOwnProperty.call(NB3_SPRITE_MANIFEST, id)
    ? NB3_SPRITE_MANIFEST[id]
    : undefined;
}

/** Pre-warm a list of NB3 sprite IDs (including Front/Back & Action Pose strips) so they appear immediately */
export function preloadNb3Sprites(ids: readonly string[]): void {
  for (const id of ids) {
    const meta = getNb3SpriteMeta(id);
    if (meta) {
      getOrLoadSprite(meta.file);
      if (meta.frontFile) getOrLoadSprite(meta.frontFile);
      if (meta.backFile) getOrLoadSprite(meta.backFile);
      if (meta.actionsFile) getOrLoadSprite(meta.actionsFile);
    }
  }
}

// Keep the current static pose sheet ready while a requested animation downloads.
export function preloadPlayerOutfit(species: CharacterSpecies, outfitStyle: OutfitStyle): void {
  preloadNb3Sprites([resolvePlayerNb3SpriteId({ species, outfitStyle })]);
}

export type Nb3ActionPose =
  | 'sit_a'
  | 'sit_b'
  | 'crouch_interact'
  | 'reach_high'
  | 'hold_item'
  | 'cheer_joy'
  | 'sleep_lie'
  | 'dance_b';

const ACTION_POSE_INDEX: Readonly<Record<Nb3ActionPose, number>> = {
  sit_a: 0,
  sit_b: 1,
  crouch_interact: 2,
  reach_high: 3,
  hold_item: 4,
  cheer_joy: 5,
  sleep_lie: 6,
  dance_b: 7,
};

const ACTION_POSE_TO_8F: Readonly<Partial<Record<Nb3ActionPose, Nb3Action8fName>>> = {
  sit_a: 'sit_idle',
  sit_b: 'interact_use',
  crouch_interact: 'crouch_pet',
  // reach_high (wave_greet) intentionally stays as crisp static single-frame pose!
  hold_item: 'drink_tea',
  cheer_joy: 'cheer_joy',
  sleep_lie: 'sleep_breathe',
  dance_b: 'dance_loop',
};

const ACTION_8F_FPS: Readonly<Record<Nb3Action8fName, number>> = {
  sit_idle: 5.5,
  drink_tea: 6.0,
  crouch_pet: 7.5,
  wave_greet: 8.0,
  interact_use: 8.0,
  cheer_joy: 9.0,
  dance_loop: 8.5,
  sleep_breathe: 4.8,
};

/**
 * Ping-pong with subtle endpoint hold (`[0,0,1..7,7,6..1]`) eliminates harsh frame-7->0
 * seam pops on AI-generated arc/breathing strips (`sit_idle`, `drink_tea`, `crouch_pet`,
 * `interact_use`, `sleep_breathe`), while rhythmic cyclic actions (`cheer_joy`, `dance_loop`)
 * keep direct forward playback.
 */
const PING_PONG_ACTIONS: ReadonlySet<Nb3Action8fName> = new Set<Nb3Action8fName>([
  'sit_idle',
  'drink_tea',
  'crouch_pet',
  'interact_use',
  'sleep_breathe',
]);

function resolveAction8fFrame(act8: Nb3Action8fName, tMs: number, cols: number): number {
  if (cols <= 1) return 0;
  const fps = ACTION_8F_FPS[act8] ?? 7.5;
  const step = Math.floor((tMs / 1000) * fps);
  if (PING_PONG_ACTIONS.has(act8) && cols >= 4) {
    // Hold 1 extra beat on start (0) and peak (cols-1) for cozy breathing/sip rhythm
    // Total cycle length = 2 * cols: [0, 0, 1..cols-2, cols-1, cols-1, cols-2..1]
    const cycleLen = cols * 2;
    const pos = ((step % cycleLen) + cycleLen) % cycleLen;
    if (pos === 0) return 0;
    if (pos < cols) return pos - 1;
    if (pos === cols) return cols - 1;
    return Math.max(0, cols * 2 - pos);
  }
  return ((step % cols) + cols) % cols;
}

/**
 * Supersampled anti-shimmer policy:
 *  - Downscaling 256px HD-pixel sheets to ~52 logical px (104 physical px = 0.41x) with
 *    `imageSmoothingEnabled = false` drops alternating outline/eye columns and shimmers.
 *    Enabling high-quality downsampling ONLY when shrinking high-res sheets (`cell >= 200`)
 *    produces crisp, rock-steady 2.5x supersampled edges with zero outline crawling.
 *  - Native low-res sprites (`48px` cozy pets) keep `imageSmoothingEnabled = false`.
 */
function applySpriteSmoothing(
  ctx: CanvasRenderingContext2D,
  cellSize: number,
  drawSize: number
): void {
  const isHiResDownscale = cellSize >= 200 && drawSize < cellSize * 0.85;
  ctx.imageSmoothingEnabled = isHiResDownscale;
  if (isHiResDownscale && 'imageSmoothingQuality' in ctx) {
    ctx.imageSmoothingQuality = 'high';
  }
}

interface ActionTransitionState {
  pose: Nb3ActionPose;
  enterMs: number;
}
const actionTransitionTracker = new Map<string, ActionTransitionState>();

function computeActionEntrySquash(
  key: string,
  pose: Nb3ActionPose,
  nowMs: number
): { sx: number; sy: number } {
  let st = actionTransitionTracker.get(key);
  if (!st || st.pose !== pose) {
    st = { pose, enterMs: nowMs };
    if (actionTransitionTracker.has(key)) {
      actionTransitionTracker.delete(key);
    } else if (actionTransitionTracker.size >= MAX_ACTION_TRANSITION_TRACKER) {
      const oldestKey = actionTransitionTracker.keys().next().value;
      if (oldestKey !== undefined) actionTransitionTracker.delete(oldestKey);
    }
    actionTransitionTracker.set(key, st);
  } else {
    actionTransitionTracker.delete(key);
    actionTransitionTracker.set(key, st);
  }
  const elapsed = nowMs - st.enterMs;
  if (elapsed < 0 || elapsed >= 125) return { sx: 1, sy: 1 };
  // Damped ease-out impulse anchored at feet (0 -> 1)
  const t = elapsed / 125;
  const decay = (1 - t) * (1 - t);
  const amp = pose === 'cheer_joy' ? -0.06 : pose === 'crouch_interact' ? 0.075 : 0.05;
  return {
    sx: 1 + amp * decay,
    sy: 1 - amp * decay,
  };
}

const action8fCache = new Map<string, CachedSprite>();

/** Release idle non-loading NB3 sprite/action8f image caches and clear animation trackers. */
export function disposeNb3SpriteCaches(): void {
  for (const [key, entry] of Array.from(spriteCache.entries())) {
    if (entry.status !== 'loading') {
      spriteCache.delete(key);
      disposeCachedSprite(entry);
    }
  }
  for (const [key, entry] of Array.from(action8fCache.entries())) {
    if (entry.status !== 'loading') {
      action8fCache.delete(key);
      disposeCachedSprite(entry);
    }
  }
  gaitTracker.clear();
  actionTransitionTracker.clear();
}

function getOrLoadAction8f(key: string): CachedSprite | null {
  if (!READY_8F_ACTIONS.has(key)) return null;
  if (typeof Image === 'undefined') return null;
  const relPath = resolveNb3Action8fRelPath(key);
  let entry = action8fCache.get(key);
  if (entry) {
    if (canRetryCachedSprite(entry)) {
      const nextRetries = (entry.retries ?? 0) + 1;
      entry = createCachedSpriteEntry(
        resolvePublicAssetUrl(`sprites/nb3/actions_8f/${relPath}.webp?v=${ACTIONS_8F_VER}&retry=${nextRetries}`),
        nextRetries
      );
      setBoundedSpriteCache(action8fCache, MAX_ACTION_8F_CACHE, key, entry);
    } else {
      action8fCache.delete(key);
      action8fCache.set(key, entry);
    }
    return entry;
  }
  entry = createCachedSpriteEntry(
    resolvePublicAssetUrl(`sprites/nb3/actions_8f/${relPath}.webp?v=${ACTIONS_8F_VER}`),
    0
  );
  setBoundedSpriteCache(action8fCache, MAX_ACTION_8F_CACHE, key, entry);
  return entry;
}

const KNOWN_OUTFIT_SUFFIXES = new Set<string>([
  'none', 'hoodie', 'overalls', 'cloak', 'plaid', 'sweater', 'cyber',
]);

const TOWN_NPC_DEFAULT_8F_SKIN: Readonly<Record<string, string>> = {
  town_dongdong: 'dongdong_hoodie',
  town_cuicuisha: 'cuicuisha_hoodie',
  town_mingsu: 'mingsu_hoodie',
  town_xiaoyu: 'xiaoyu_hoodie',
  town_ramian_bluepanda: 'ramian_overalls',
  town_rf_cuimingzhe: 'rf_cui_cloak',
  town_lingxun: 'lingxun_hoodie',
};

function resolveAction8fSkinKey(id: string, characterConfig?: CharacterConfig): string | null {
  if (characterConfig) {
    return `${characterConfig.species}_${characterConfig.outfitStyle}`;
  }
  if (Object.prototype.hasOwnProperty.call(TOWN_NPC_DEFAULT_8F_SKIN, id)) {
    return TOWN_NPC_DEFAULT_8F_SKIN[id];
  }
  if (id.startsWith('player_')) {
    const rest = id.slice('player_'.length);
    const lastUs = rest.lastIndexOf('_');
    if (lastUs > 0 && KNOWN_OUTFIT_SUFFIXES.has(rest.slice(lastUs + 1))) {
      return rest;
    }
    return `${rest}_hoodie`;
  }
  if (id.startsWith('town_')) {
    const rest = id.slice('town_'.length);
    return `${rest}_hoodie`;
  }
  return null;
}

export function preloadNb3Pose(id: string, pose: Nb3ActionPose): void {
  const skin = resolveAction8fSkinKey(id);
  const action = ACTION_POSE_TO_8F[pose];
  if (skin && action) getOrLoadAction8f(`${skin}_${action}`);
}

/** Returns true if a dedicated true 8-frame action strip exists for this character/outfit + pose. */
export function hasReady8fAction(
  id: string,
  pose: Nb3ActionPose,
  characterConfig?: CharacterConfig
): boolean {
  const skinKey = resolveAction8fSkinKey(id, characterConfig);
  if (!skinKey) return false;
  const act8 = ACTION_POSE_TO_8F[pose];
  if (!act8) return false;
  return READY_8F_ACTIONS.has(`${skinKey}_${act8}`);
}

/**
 * Draws one of the 8 bespoke Studio-64 interactive action poses (`sit_a`, `sit_b`,
 * `crouch_interact`, `reach_high`, `hold_item`, `cheer_joy`, `sleep_lie`, `dance_b`)
 * anchored cleanly at `(x, y)`.
 *
 * Automatically upgrades to true smooth 8-frame animations (`actions_8f/*.png`, 2048×256)
 * whenever registered in `READY_8F_ACTIONS`, with seamless zero-404 fallback to classic
 * single-frame `*_actions.png` poses!
 */
export function drawNb3ActionPose(
  ctx: CanvasRenderingContext2D,
  id: string,
  pose: Nb3ActionPose,
  x: number,
  y: number,
  opts: {
    facing: 'left' | 'right';
    scale?: number;
    drawShadow?: boolean;
    offsetY?: number;
    /** Optional animation clock (ms); drives true 8-frame playback or subtle 1px idle bob */
    timeMs?: number;
    /** Set false to disable automatic breathing bob even when `timeMs` is provided */
    breathe?: boolean;
    alpha?: number;
    characterConfig?: CharacterConfig;
  }
): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const meta = getNb3SpriteMeta(id);
  if (!meta) return false;

  const scale = typeof opts.scale === 'number' && Number.isFinite(opts.scale) && opts.scale > 0 ? opts.scale : 1;
  const offsetY = typeof opts.offsetY === 'number' && Number.isFinite(opts.offsetY) ? opts.offsetY : 0;
  const safeTimeMs =
    typeof opts.timeMs === 'number' && Number.isFinite(opts.timeMs) ? opts.timeMs : undefined;
  const tMs = safeTimeMs ?? (typeof performance !== 'undefined' ? performance.now() : Date.now());

  // 1. Prefer true 8-frame bespoke animation strip when registered & loaded!
  const skinKey = resolveAction8fSkinKey(id, opts.characterConfig);
  const act8 = ACTION_POSE_TO_8F[pose];
  if (skinKey && act8) {
    const key8f = `${skinKey}_${act8}`;
    if (READY_8F_ACTIONS.has(key8f)) {
      const cached8f = getOrLoadAction8f(key8f);
      if (isSpriteEntryDrawable(cached8f)) {
        const cell8 = Math.max(1, cached8f.img.naturalHeight);
        const cols8 = Math.max(1, Math.floor(cached8f.img.naturalWidth / cell8));
        const fIdx = resolveAction8fFrame(act8, tMs, cols8);
        const drawSize = Math.round(meta.worldSize * scale);
        const footRatio = meta.footY / meta.cell;
        const footOffset = Math.round(drawSize * footRatio);
        const drawX = Math.round(x);
        const shadowY = Math.round(y);
        const drawY = Math.round(y + offsetY);
        const needFlip = opts.facing !== meta.nativeFacing;
        const squash = computeActionEntrySquash(`${id}_${skinKey}`, pose, tMs);

        ctx.save();
        try {
          if (opts.alpha !== undefined && Number.isFinite(opts.alpha) && opts.alpha < 1) {
            ctx.globalAlpha *= Math.max(0, opts.alpha);
          }
          if (opts.drawShadow !== false) {
            const shW = Math.round(Math.max(8, drawSize * 0.22 * squash.sx));
            ctx.fillStyle = 'rgba(20, 12, 8, 0.28)';
            ctx.fillRect(drawX - shW, shadowY - 2, shW * 2, 4);
            ctx.fillRect(drawX - shW + 2, shadowY - 3, (shW - 2) * 2, 6);
          }
          applySpriteSmoothing(ctx, cell8, drawSize);
          const srcX = fIdx * cell8;
          // Anchor squash-and-stretch cleanly at feet `(drawX, drawY)` so feet stay glued to ground!
          ctx.translate(drawX, drawY);
          ctx.scale(needFlip ? -squash.sx : squash.sx, squash.sy);
          ctx.drawImage(
            cached8f.img,
            srcX,
            0,
            cell8,
            cell8,
            -Math.round(drawSize / 2),
            -footOffset,
            drawSize,
            drawSize
          );
        } finally {
          ctx.restore();
        }
        return true;
      }
    }
  }

  if (!meta.actionsFile) return false;
  const cached = getOrLoadSprite(meta.actionsFile);
  if (!isSpriteEntryDrawable(cached)) return false;

  const totalCols = Math.max(1, Math.floor(cached.img.naturalWidth / meta.cell));
  let frameIdx = ACTION_POSE_INDEX[pose];
  if (frameIdx >= totalCols) {
    if (pose === 'dance_b') {
      frameIdx = ACTION_POSE_INDEX.reach_high;
    } else if (pose === 'sleep_lie') {
      return false;
    } else {
      frameIdx = 0;
    }
  }

  const sourceImg: CanvasImageSource = opts.characterConfig
    ? (getCustomizedNb3CharacterCanvas(cached.img, opts.characterConfig, 'actions') ?? cached.img)
    : cached.img;

  const drawSize = Math.round(meta.worldSize * scale);
  const footRatio = meta.footY / meta.cell;
  const footOffset = Math.round(drawSize * footRatio);
  const breathBob =
    safeTimeMs !== undefined && opts.breathe !== false
      ? (Math.floor(safeTimeMs / 460) % 2 === 1 ? -1 : 0)
      : 0;
  const drawX = Math.round(x);
  const shadowY = Math.round(y);
  const drawY = Math.round(y + offsetY + breathBob);
  const srcX = frameIdx * meta.cell;
  const needFlip = opts.facing !== meta.nativeFacing;
  const squash = computeActionEntrySquash(`${id}_static`, pose, tMs);

  ctx.save();
  try {
    if (opts.alpha !== undefined && Number.isFinite(opts.alpha) && opts.alpha < 1) {
      ctx.globalAlpha *= Math.max(0, opts.alpha);
    }
    if (opts.drawShadow !== false) {
      const shW = Math.round(Math.max(8, drawSize * 0.22 * squash.sx));
      ctx.fillStyle = 'rgba(20, 12, 8, 0.28)';
      ctx.fillRect(drawX - shW, shadowY - 2, shW * 2, 4);
      ctx.fillRect(drawX - shW + 2, shadowY - 3, (shW - 2) * 2, 6);
    }
    applySpriteSmoothing(ctx, meta.cell, drawSize);
    ctx.translate(drawX, drawY);
    ctx.scale(needFlip ? -squash.sx : squash.sx, squash.sy);
    ctx.drawImage(
      sourceImg,
      srcX,
      0,
      meta.cell,
      meta.cell,
      -Math.round(drawSize / 2),
      -footOffset,
      drawSize,
      drawSize
    );
  } finally {
    ctx.restore();
  }
  return true;
}

/**
 * Draws the character's REAL NB3 Studio-64 head tucked cozily onto a bed pillow with
 * closed sleeping eyes (sampling the 12-frame sheet's F11 natural blink frame!),
 * gentle breathing rise/fall, subtle pillow tilt, and warm rosy snooze blush.
 * Works automatically for ALL 20 playable species (including custom human hair & outfits).
 */
export function drawNb3SleepingHead(
  ctx: CanvasRenderingContext2D,
  id: string,
  x: number,
  y: number,
  opts: {
    facing?: 'left' | 'right';
    timeMs?: number;
    scale?: number;
    tiltRad?: number;
    characterConfig?: CharacterConfig;
  } = {}
): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const meta = getNb3SpriteMeta(id);
  if (!meta) return false;

  const scale = typeof opts.scale === 'number' && Number.isFinite(opts.scale) && opts.scale > 0 ? opts.scale : 1.0;
  const tMs = typeof opts.timeMs === 'number' && Number.isFinite(opts.timeMs) ? opts.timeMs : 0;
  const breathe = Math.sin(tMs / 920) * 1.1;
  const facing = opts.facing ?? 'right';
  const needFlip = facing !== meta.nativeFacing;

  // 0. Prefer true 8-frame smooth vertical breathing sleep strip when registered & loaded!
  const sleepSkinKey = resolveAction8fSkinKey(id, opts.characterConfig);
  if (sleepSkinKey && READY_8F_ACTIONS.has(`${sleepSkinKey}_sleep_breathe`)) {
    const cachedSleep = getOrLoadAction8f(`${sleepSkinKey}_sleep_breathe`);
    if (isSpriteEntryDrawable(cachedSleep)) {
      const cell8 = Math.max(1, cachedSleep.img.naturalHeight);
      const cols8 = Math.max(1, Math.floor(cachedSleep.img.naturalWidth / cell8));
      const fIdx = resolveAction8fFrame('sleep_breathe', tMs, cols8);
      const drawW = Math.round(meta.worldSize * scale);
      const drawH = drawW;
      ctx.save();
      try {
        applySpriteSmoothing(ctx, cell8, drawW);
        ctx.translate(Math.round(x), Math.round(y));
        if (needFlip) ctx.scale(-1, 1);
        ctx.drawImage(
          cachedSleep.img,
          fIdx * cell8,
          0,
          cell8,
          cell8,
          -Math.round(drawW / 2),
          -Math.round(drawH * 0.44),
          drawW,
          drawH
        );
      } finally {
        ctx.restore();
      }
      return true;
    }
  }

  // Prefer the skin's own bespoke V6 VERTICAL closed-eye sleeping upper-body bust (Frame 6 in 2048×256 action sheet)!
  // Contains head (closed eyes) + clothed collar/shoulders + cozy chest paws, so the bed's REAL quilt covers the lower edge!
  if (meta.actionsFile) {
    const actCached = getOrLoadSprite(meta.actionsFile);
    if (isSpriteEntryDrawable(actCached)) {
      const actCols = Math.floor(actCached.img.naturalWidth / meta.cell);
      if (actCols >= 7) {
        const srcX = ACTION_POSE_INDEX.sleep_lie * meta.cell;
        const drawW = Math.round(meta.worldSize * scale);
        const drawH = drawW;
        ctx.save();
        try {
          applySpriteSmoothing(ctx, meta.cell, drawW);
          ctx.translate(Math.round(x), Math.round(y + breathe));
          if (needFlip) ctx.scale(-1, 1);
          ctx.drawImage(
            actCached.img,
            srcX,
            0,
            meta.cell,
            meta.cell,
            -Math.round(drawW / 2),
            -Math.round(drawH * 0.44),
            drawW,
            drawH
          );
        } finally {
          ctx.restore();
        }
        return true;
      }
    }
  }

  const cached = getOrLoadSprite(meta.file);
  if (!isSpriteEntryDrawable(cached)) return false;

  const sourceImg: CanvasImageSource = opts.characterConfig
    ? (getCustomizedNb3CharacterCanvas(cached.img, opts.characterConfig, 'walk') ?? cached.img)
    : cached.img;

  const totalCols = Math.max(1, Math.floor(cached.img.naturalWidth / meta.cell));
  // Frame 11 is our dedicated closed-eye blink frame in every 12-frame Studio-64 sheet!
  const frameIdx = totalCols >= 12 ? 11 : 0;
  const srcX = frameIdx * meta.cell;
  // Crop to head + ears + clothed collar/shoulders (top 36/64 of cell) — lower body is naturally covered by the bed's real quilt!
  const srcCropH = Math.min(meta.cell, Math.round(meta.cell * (36 / 64)));

  const drawW = Math.round(meta.worldSize * scale);
  const drawH = Math.round((srcCropH / meta.cell) * drawW);
  const tilt = typeof opts.tiltRad === 'number' && Number.isFinite(opts.tiltRad) ? opts.tiltRad : 0.08;

  ctx.save();
  try {
    applySpriteSmoothing(ctx, meta.cell, drawW);
    ctx.translate(Math.round(x), Math.round(y + breathe));
    if (tilt !== 0) ctx.rotate(needFlip ? -tilt : tilt);
    if (needFlip) ctx.scale(-1, 1);

    ctx.drawImage(
      sourceImg,
      srcX,
      0,
      meta.cell,
      srcCropH,
      -Math.round(drawW / 2),
      -Math.round(drawH * 0.54),
      drawW,
      drawH
    );

    // Crisp peaceful closed-eye lash accent + cozy rosy snooze blush on cheeks
    const lashY = Math.round(-drawH * 0.16);
    ctx.fillStyle = 'rgba(251, 113, 133, 0.42)';
    ctx.fillRect(-Math.round(drawW * 0.16), lashY + 2, 3, 2);
    ctx.fillRect(Math.round(drawW * 0.09), lashY + 2, 3, 2);
  } finally {
    ctx.restore();
  }
  return true;
}

/** Returns true if an NB3 sprite is registered AND loaded ready for zero-flicker drawing */
export function isNb3SpriteReady(id: string): boolean {
  const meta = getNb3SpriteMeta(id);
  if (!meta) return false;
  const cached = getOrLoadSprite(meta.file);
  return isSpriteEntryDrawable(cached);
}

/** Returns true if the primary requested NB3 action pose (8f strip if registered, else actionsFile) is loaded and ready */
export function isNb3ActionPoseReady(
  id: string,
  pose: Nb3ActionPose,
  characterConfig?: CharacterConfig
): boolean {
  const meta = getNb3SpriteMeta(id);
  if (!meta) return false;
  const skinKey = resolveAction8fSkinKey(id, characterConfig);
  const act8 = ACTION_POSE_TO_8F[pose];
  if (skinKey && act8) {
    const key8f = `${skinKey}_${act8}`;
    if (READY_8F_ACTIONS.has(key8f)) {
      const cached8f = getOrLoadAction8f(key8f);
      return isSpriteEntryDrawable(cached8f);
    }
  }
  if (!meta.actionsFile) return false;
  const cached = getOrLoadSprite(meta.actionsFile);
  return isSpriteEntryDrawable(cached);
}

/** Returns true if the primary requested NB3 sleeping head sheet is loaded and ready */
export function isNb3SleepingHeadReady(
  id: string,
  characterConfig?: CharacterConfig
): boolean {
  const meta = getNb3SpriteMeta(id);
  if (!meta) return false;
  const sleepSkinKey = resolveAction8fSkinKey(id, characterConfig);
  if (sleepSkinKey && READY_8F_ACTIONS.has(`${sleepSkinKey}_sleep_breathe`)) {
    const cachedSleep = getOrLoadAction8f(`${sleepSkinKey}_sleep_breathe`);
    return isSpriteEntryDrawable(cachedSleep);
  }
  if (meta.actionsFile) {
    const actCached = getOrLoadSprite(meta.actionsFile);
    if (isSpriteEntryDrawable(actCached)) {
      const actCols = Math.floor(actCached.img.naturalWidth / meta.cell);
      if (actCols >= 7) return true;
    }
    if (actCached && actCached.status === 'loading') return false;
  }
  return isNb3SpriteReady(id);
}

export interface Nb3DrawOpts {
  facing: 'left' | 'right';
  moving?: boolean;
  /** Walk animation time in ms */
  timeMs?: number;
  /** Optional explicit 0..7 walk frame index (overrides timeMs walk computation) */
  walkFrame?: number;
  /** Render a deterministic static frame (open-eye standing F8 for humanoids, F0 for pets) without touching gaitTracker or squash/bob */
  deterministicStatic?: boolean;
  /** Optional explicit deterministic static frame index (also skips gaitTracker and locks scale/bob) */
  staticFrame?: number;
  /** Extra scale multiplier (e.g. 1.52 in Story Theater or 1.0 in Outdoor Towns) */
  scale?: number;
  /** Draw crisp pixel ground contact shadow under feet (default true) */
  drawShadow?: boolean;
  /** Shadow half-width in logical px (default auto from worldSize) */
  shadowHalfW?: number;
  /** Draw pulsing golden hover selection brackets under feet */
  isHovered?: boolean;
  /** Subtle speaking bounce when NPC is talking */
  speaking?: boolean;
  /** Optional vertical pixel offset (e.g. jump or sit lift) */
  offsetY?: number;
  /** Optional unique tracking key for distance-locked gait kinematics (defaults to sprite id) */
  entityKey?: string;
  /** Optional opacity (default 1) */
  alpha?: number;
  /** Optional player customization config for live NB3 palette recoloring & pixel accessories */
  characterConfig?: CharacterConfig;
  /** Optional companion pet customization config for live NB3 fur tint & pet outfits */
  petConfig?: PetConfig;
}

/**
 * Draws a registered NB3 true-pixel character/pet/animal sprite anchored at ground-foot `(x, y)`.
 * Returns `true` if drawn, or `false` if not registered / still loading (caller uses fallback).
 */
export function drawNb3Sprite(
  ctx: CanvasRenderingContext2D,
  id: string,
  x: number,
  y: number,
  opts: Nb3DrawOpts
): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const meta = getNb3SpriteMeta(id);
  if (!meta) return false;
  const isDeterministicStatic = Boolean(opts.deterministicStatic || opts.staticFrame !== undefined);
  const cached = getOrLoadSprite(meta.file);
  const isLoading = cached?.status === 'loading';
  if (!isSpriteEntryDrawable(cached)) {
    // A cold outfit switch keeps this actor's last complete sheet and palette until ready.
    const previous =
      !isDeterministicStatic &&
      opts.entityKey &&
      opts.characterConfig &&
      gaitTracker.get(opts.entityKey)?.readyOutfit;
    if (isLoading && previous && previous.id !== id) {
      return drawNb3Sprite(ctx, previous.id, x, y, { ...opts, characterConfig: previous.config });
    }
    return false;
  }

  const timeMs =
    opts.timeMs !== undefined && Number.isFinite(opts.timeMs) ? Math.max(0, opts.timeMs) : 0;
  const scale =
    opts.scale !== undefined && Number.isFinite(opts.scale) && opts.scale > 0 ? opts.scale : 1;
  const safeOffsetY =
    opts.offsetY !== undefined && Number.isFinite(opts.offsetY) ? opts.offsetY : 0;
  const safeShadowHalfW =
    opts.shadowHalfW !== undefined && Number.isFinite(opts.shadowHalfW) && opts.shadowHalfW > 0
      ? opts.shadowHalfW
      : undefined;
  const safeAlpha =
    opts.alpha !== undefined && Number.isFinite(opts.alpha)
      ? Math.max(0, Math.min(1, opts.alpha))
      : 1;
  const drawSize = Math.round(meta.worldSize * scale);
  const footRatio = meta.footY / meta.cell;
  const footOffset = Math.round(drawSize * footRatio);
  const drawX = Math.round(x);
  const drawY = Math.round(y + safeOffsetY);

  // Detect 12-frame unified sheet (F0..F7 Side Walk + F8..F11 Alive Front Idle!) or 9-frame / 6-frame pet sheet
  const totalCols = Math.max(1, Math.floor(cached.img.naturalWidth / meta.cell));
  const hasAliveIdle4 = cached.img.naturalWidth >= meta.cell * 12;
  const hasFrontIdleFrame = cached.img.naturalWidth >= meta.cell * 9;
  const hasPetIdle2 = meta.frames === 4 && cached.img.naturalWidth >= meta.cell * 6;

  let frameIdx = 0;
  let bobY = 0;
  let facingDir: 'left' | 'right' = opts.facing;
  let turnScaleX = 1;
  let scaleY = 1;

  if (isDeterministicStatic) {
    if (opts.staticFrame !== undefined) {
      const safeStaticFrame = Number.isFinite(opts.staticFrame) ? Math.floor(opts.staticFrame) : 0;
      frameIdx = Math.max(0, Math.min(totalCols - 1, safeStaticFrame));
    } else if (meta.frames === 8) {
      frameIdx = hasAliveIdle4 ? 8 : hasFrontIdleFrame ? 8 : 0;
    } else {
      frameIdx = 0;
    }
  } else {
    // Unified Left/Right 8-frame running kinematics — locked directly to exact Euclidean ground travel (dx, dy)!
    // Works identically for Up, Down, Left, Right & Diagonal movement with ZERO drifting!
    const trackKey = opts.entityKey ?? id;
    const nowMs =
      opts.timeMs !== undefined && Number.isFinite(opts.timeMs)
        ? Math.max(0, opts.timeMs)
        : (typeof performance !== 'undefined' ? performance.now() : 0);
    const targetTurnX = opts.facing === 'right' ? 1 : -1;
    let gait = gaitTracker.get(trackKey);
    if (!gait) {
      gait = {
        lastX: x,
        lastY: y,
        lastMs: nowMs,
        lastMovedMs: 0,
        dist: 0,
        animFrame: 0,
        turnX: targetTurnX,
        wasMoving: Boolean(opts.moving),
        poseSwitchMs: 0,
        smoothSpeed: 0,
      };
      if (gaitTracker.size >= MAX_GAIT_TRACKER) {
        const oldestKey = gaitTracker.keys().next().value;
        if (oldestKey !== undefined) gaitTracker.delete(oldestKey);
      }
      gaitTracker.set(trackKey, gait);
    } else {
      gaitTracker.delete(trackKey);
      gaitTracker.set(trackKey, gait);
      if (!Number.isFinite(gait.lastX)) gait.lastX = x;
      if (!Number.isFinite(gait.lastY)) gait.lastY = y;
      if (!Number.isFinite(gait.lastMs)) gait.lastMs = nowMs;
      if (!Number.isFinite(gait.lastMovedMs)) gait.lastMovedMs = 0;
      if (!Number.isFinite(gait.dist)) gait.dist = 0;
      if (!Number.isFinite(gait.animFrame)) gait.animFrame = 0;
      if (!Number.isFinite(gait.turnX)) gait.turnX = targetTurnX;
      if (!Number.isFinite(gait.poseSwitchMs)) gait.poseSwitchMs = 0;
      if (!Number.isFinite(gait.smoothSpeed)) gait.smoothSpeed = 0;
    }
    if (opts.entityKey && opts.characterConfig &&
        (gait.readyOutfit?.id !== id || gait.readyOutfit.config !== opts.characterConfig)) {
      gait.readyOutfit = { id, config: opts.characterConfig };
    }
    const dtMs = nowMs - gait.lastMs;
    const dtSec = dtMs > 0 && dtMs < 280 ? dtMs / 1000 : 1 / 60;
    const vx = x - gait.lastX;
    const vy = y - gait.lastY;
    const stepDist = Math.hypot(vx, vy);
    if (Number.isFinite(stepDist) && dtMs > 0 && dtMs < 280 && stepDist > 0.005 && stepDist < 48) {
      gait.dist += stepDist;
      gait.lastMovedMs = nowMs;
      const instSpeed = stepDist / dtSec;
      gait.smoothSpeed = gait.smoothSpeed > 0 ? gait.smoothSpeed * 0.80 + instSpeed * 0.20 : instSpeed;
      // Golden pixel-art walk cadence: calm 7.2 fps (strolling NPCs) up to crisp 11.2 fps (brisk player walk) — NEVER twitchy!
      const walkFps =
        meta.frames === 4
          ? Math.max(5.5, Math.min(8.2, 5.2 + gait.smoothSpeed * 0.024))
          : Math.max(7.2, Math.min(11.2, 6.8 + gait.smoothSpeed * 0.034));
      const nextAnim = gait.animFrame + walkFps * dtSec;
      gait.animFrame = Number.isFinite(nextAnim)
        ? ((nextAnim % meta.frames) + meta.frames) % meta.frames
        : 0;
    } else if (!Number.isFinite(stepDist) || stepDist >= 48 || dtMs >= 800) {
      gait.dist = 0;
      gait.animFrame = 0;
      gait.turnX = targetTurnX;
      gait.smoothSpeed = 0;
    }
    gait.lastX = x;
    gait.lastY = y;
    gait.lastMs = nowMs;

    const isMovingNow = Boolean(opts.moving);
    if (isMovingNow !== gait.wasMoving) {
      gait.wasMoving = isMovingNow;
      gait.poseSwitchMs = nowMs;
    }

    // Snappy ~95ms pseudo-3D horizontal turn pivot between Left (-1) and Right (+1)
    const turnDiff = targetTurnX - gait.turnX;
    const maxTurnStep = 21 * dtSec;
    if (Math.abs(turnDiff) <= maxTurnStep) {
      gait.turnX = targetTurnX;
    } else {
      gait.turnX += Math.sign(turnDiff) * maxTurnStep;
    }

    // Per-character phase offset from entity key so NPCs breathe & sway organically out of sync!
    let phaseOffsetMs = 0;
    for (let i = 0; i < trackKey.length; i++) {
      phaseOffsetMs = (phaseOffsetMs * 31 + trackKey.charCodeAt(i) * 137) % 1600;
    }

    const posMod = (raw: number, count: number): number => {
      if (!Number.isFinite(raw) || count <= 0) return 0;
      const fl = Math.floor(raw);
      return ((fl % count) + count) % count;
    };

    if (meta.frames === 8) {
      if (isMovingNow) {
        if (opts.walkFrame !== undefined) {
          frameIdx = posMod(opts.walkFrame, 8);
        } else if (gait.lastMovedMs > 0 && nowMs - gait.lastMovedMs < 180) {
          frameIdx = posMod(gait.animFrame, 8);
        } else {
          frameIdx = posMod(nowMs / 105, 8);
        }
      } else if (hasAliveIdle4) {
        // STOPPED -> Native 4-frame smooth standing breathing loop (F8 -> F9 -> F10 -> F11, ~1.44s per breath)!
        const idlePhase = posMod((nowMs + phaseOffsetMs) / 360, 4);
        frameIdx = 8 + idlePhase;
      } else {
        frameIdx = hasFrontIdleFrame ? 8 : 2;
      }
    } else if (meta.frames === 4) {
      if (isMovingNow) {
        if (gait.lastMovedMs > 0 && nowMs - gait.lastMovedMs < 180) {
          frameIdx = posMod(gait.animFrame, 4);
        } else {
          frameIdx = posMod(nowMs / 130, 4);
        }
      } else if (hasPetIdle2) {
        // Alive pet idle breathing (F4 <-> F5 while paws stay planted!)
        frameIdx = 4 + posMod((nowMs + phaseOffsetMs) / 460, 2);
      } else {
        frameIdx = 0;
      }
    } else {
      // Stationary 1-frame critters (e.g. outer_baby_seal): gentle 1px alive breath bob
      bobY = posMod((nowMs + phaseOffsetMs) / 520, 2) === 1 ? -1 : 0;
    }
    frameIdx = Math.max(0, Math.min(totalCols - 1, frameIdx));
    if (opts.speaking) {
      bobY += posMod(nowMs / 190, 2) === 0 ? -1 : 0;
    }

    facingDir = gait.turnX < 0 ? 'left' : 'right';

    // Smooth horizontal turn compression during active Left<->Right pivot OR Side-Walk <-> Front-Idle turn (~90ms)
    const absTurn = Math.abs(gait.turnX);
    turnScaleX = absTurn < 0.99 ? Math.max(0.45, absTurn) : 1;
    const sinceSwitch = nowMs - gait.poseSwitchMs;
    const inPoseSwitch =
      hasFrontIdleFrame && gait.poseSwitchMs > 0 && sinceSwitch >= 0 && sinceSwitch < 105;
    if (inPoseSwitch) {
      const p = sinceSwitch / 105;
      const ease = 0.5 - 0.5 * Math.cos(Math.PI * p);
      // Gentle cosine ease: 0.80 -> 1.0 + subtle foot-planted settle squash when stopping
      turnScaleX = Math.min(turnScaleX, 0.80 + 0.20 * ease);
      if (!isMovingNow) {
        const settle = Math.sin(Math.PI * p) * 0.035;
        turnScaleX *= 1 + settle;
        scaleY = 1 - settle;
      }
    } else if (isMovingNow && meta.frames === 8) {
      // Subtle 2% stride squash on foot-plant frames (0, 4) & lift on passing frames (2, 6) for weighty gait
      const strideWave = Math.cos((gait.animFrame / 4) * Math.PI * 2) * 0.022;
      turnScaleX *= 1 + strideWave;
      scaleY = 1 - strideWave;
    } else if (!isMovingNow && meta.frames === 4 && !hasPetIdle2) {
      // Gentle alive breathing rhythm for HD-256 4-frame companion pets while standing/sitting idle
      const breath = Math.sin((nowMs + phaseOffsetMs) / 420) * 0.018;
      scaleY *= 1 + breath;
      turnScaleX *= 1 - breath * 0.55;
    }
  }

  ctx.save();
  try {
    if (safeAlpha < 1) {
      ctx.globalAlpha *= safeAlpha;
    }

    // 1. Crisp grounded pixel contact shadow (zero blur!)
    if (opts.drawShadow !== false) {
      const shW = Math.round(safeShadowHalfW ?? Math.max(8, drawSize * 0.22));
      ctx.fillStyle = 'rgba(20, 12, 8, 0.30)';
      ctx.fillRect(drawX - shW, drawY - 2, shW * 2, 4);
      ctx.fillRect(drawX - shW + 2, drawY - 3, (shW - 2) * 2, 6);
    }

    // 2. Pulsing pixel hover brackets under feet (matching townNpcs.ts!)
    if (opts.isHovered) {
      const pulse = Math.floor(timeMs / 240) % 2;
      const rx = Math.round((safeShadowHalfW ?? Math.max(10, drawSize * 0.24)) + 3);
      ctx.fillStyle = pulse === 0 ? '#fde047' : '#f59e0b';
      ctx.fillRect(drawX - rx, drawY - 3, 4, 1);
      ctx.fillRect(drawX + rx - 4, drawY - 3, 4, 1);
      ctx.fillRect(drawX - rx, drawY + 2, 4, 1);
      ctx.fillRect(drawX + rx - 4, drawY + 2, 4, 1);
      ctx.fillRect(drawX - rx - 1, drawY - 2, 1, 4);
      ctx.fillRect(drawX + rx, drawY - 2, 1, 4);
    }

    // 3. Supersampled anti-shimmer blit with snappy foot-anchored turn pivot & subtle stride weight!
    applySpriteSmoothing(ctx, meta.cell, drawSize);
    const srcX = frameIdx * meta.cell;
    const needFlip = facingDir !== meta.nativeFacing;

    const bespokePetBaked = Boolean(
      opts.petConfig &&
        opts.petConfig.outfit !== 'none' &&
        id === `pet_${opts.petConfig.species}_${opts.petConfig.outfit}`
    );
    const sourceImg: CanvasImageSource = opts.characterConfig
      ? (getCustomizedNb3CharacterCanvas(cached.img, opts.characterConfig, 'walk') ?? cached.img)
      : opts.petConfig
        ? (getCustomizedNb3PetCanvas(cached.img, opts.petConfig, {
            bespokeOutfitBaked: bespokePetBaked,
          }) ?? cached.img)
        : cached.img;

    const footDrawY = Math.round(drawY + bobY);
    if (needFlip || Math.abs(turnScaleX - 1) > 0.002 || Math.abs(scaleY - 1) > 0.002) {
      ctx.translate(drawX, footDrawY);
      ctx.scale(needFlip ? -turnScaleX : turnScaleX, scaleY);
      ctx.drawImage(
        sourceImg,
        srcX,
        0,
        meta.cell,
        meta.cell,
        -Math.round(drawSize / 2),
        -footOffset,
        drawSize,
        drawSize
      );
    } else {
      ctx.drawImage(
        sourceImg,
        srcX,
        0,
        meta.cell,
        meta.cell,
        Math.round(drawX - drawSize / 2),
        Math.round(footDrawY - footOffset),
        drawSize,
        drawSize
      );
    }
  } finally {
    ctx.restore();
  }
  return true;
}
