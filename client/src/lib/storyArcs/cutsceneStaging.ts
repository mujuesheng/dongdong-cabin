/**
 * Lightweight zero-dependency Cutscene Actor Staging, 40-Cast Sprite Registry,
 * AI Freeze, and Live Speaker-Locked Bubble Anchor Bus.
 *
 * Broadcasts when a Main Story or Side Quest Guardian-Tales floating speech bubble
 * is active so every outdoor world canvas can:
 * - Freeze wandering NPCs immediately (calm idle breathing, zero walking)
 * - Stage the quest-giver NPC(s) & player cleanly at the trigger location facing each other
 * - Spawn temporary ensemble cutscene actors for any speaking cast member who isn't
 *   currently scheduled in that zone (zero duplicate clones, collision-safe walkable spots!)
 * - Report exact logical (640x360) coordinates of every on-stage actor so speech bubble
 *   tails point directly at whoever is currently speaking
 * - Suppress accidental WASD movement and hide [!] ground/overhead beacons while reading
 * - Seamlessly dismiss temporary actors and resume normal living-world strolling on close
 */

import type { WorldZone } from '../world';
import { setWorldBgmDucked } from '../worldBgm';
import { setInstanceAmbientDucked } from '../instanceAmbientAudio';

export const STORY_CUTSCENE_CHANGED_EVENT = 'furrytown:story-cutscene-changed';
export const STORY_SPEAKER_POSITIONS_EVENT = 'furrytown:story-speaker-positions';

export interface CutsceneSpeakerRef {
  readonly speakerId: string;
  readonly name: string;
}

export interface ActiveStoryCutsceneState {
  readonly active: boolean;
  readonly kind: 'main' | 'side' | null;
  readonly zone: WorldZone | null;
  readonly triggerX: number;
  readonly triggerY: number;
  readonly targetNpcIds: readonly string[];
  readonly activeSpeakerId: string | null;
  /** All distinct speaking cast members participating in this cutscene (ordered by appearance) */
  readonly castSpeakers: readonly CutsceneSpeakerRef[];
}

export interface CutsceneActorSpriteSpec {
  readonly spriteId: string;
  readonly defaultName: string;
  /** Resident NPC IDs across outdoor canvases that represent this exact character (prevents clones!) */
  readonly residentIds?: readonly string[];
  /** Playable character species ID if the player themselves can be this character (prevents clones!) */
  readonly playerSpecies?: string;
}

/**
 * 100% 40/40 coverage mapping every Main Story & Side Quest `speakerId` to its
 * verified studio-grade 8-frame NB3 world sprite in `NB3_SPRITE_MANIFEST`.
 */
export const CUTSCENE_SPEAKER_SPRITE_MAP: Readonly<Record<string, CutsceneActorSpriteSpec>> =
  Object.assign(Object.create(null) as Record<string, CutsceneActorSpriteSpec>, {
  // === Core 7 Friends ===
  dongdong: {
    spriteId: 'town_dongdong',
    defaultName: '东东',
    residentIds: ['dongdong', 'coral_dongdong_waves'],
    playerSpecies: 'dongdong',
  },
  cuicuisha: {
    spriteId: 'town_cuicuisha',
    defaultName: '脆脆鲨',
    residentIds: ['cuicuisha', 'coral_cuicuisha_shells'],
    playerSpecies: 'cuicuisha',
  },
  ramian: {
    spriteId: 'town_ramian_bluepanda',
    defaultName: '拉面',
    residentIds: ['ramian', 'aurora_ramian_snowbowl'],
    playerSpecies: 'ramian',
  },
  mingsu: {
    spriteId: 'town_mingsu',
    defaultName: '溟溯',
    residentIds: ['mingsu', 'maple_mingsu_cap'],
    playerSpecies: 'mingsu',
  },
  rf_cui: {
    spriteId: 'town_rf_cuimingzhe',
    defaultName: '崔铭哲',
    residentIds: ['rf_cui', 'maple_rfcui_lantern'],
    playerSpecies: 'rf_cui',
  },
  lingxun: {
    spriteId: 'town_lingxun',
    defaultName: '凌巽',
    residentIds: ['lingxun', 'seaside_lingxun_windchime'],
    playerSpecies: 'lingxun',
  },
  xiaoyu: {
    spriteId: 'town_xiaoyu',
    defaultName: '萧羽',
    residentIds: ['xiaoyu', 'npc_xiaoyu', 'seaside_xiaoyu_sketch', 'aurora_xiaoyu_starlight'],
    playerSpecies: 'xiaoyu',
  },

  // === Home Valley Residents ===
  laomu: {
    spriteId: 'town_beaver_angler',
    defaultName: '老木',
    residentIds: ['beaver_angler', 'laomu'],
  },
  maidou: {
    spriteId: 'town_corgi_farmer',
    defaultName: '麦兜',
    residentIds: ['corgi_farmer', 'maidou'],
  },
  maisui: {
    spriteId: 'town_collie_herder',
    defaultName: '麦穗',
    residentIds: ['collie_herder', 'maisui'],
  },
  wangcai_guard: {
    spriteId: 'town_corgi_instructor',
    defaultName: '旺财',
    residentIds: ['corgi_instructor', 'wangcai_guard'],
  },
  daxiong: {
    spriteId: 'town_bear_scrub_master',
    defaultName: '大熊师傅',
    residentIds: ['bear_scrub_master', 'daxiong'],
  },
  hongye: {
    spriteId: 'town_redfox_okami',
    defaultName: '红叶女将',
    residentIds: ['redfox_okami', 'hongye'],
  },
  lingdang: {
    spriteId: 'mystery_sika_deer',
    defaultName: '铃铛',
    residentIds: ['lingdang'],
  },
  dingdang: {
    spriteId: 'town_raccoon_gacha',
    defaultName: '叮当',
    residentIds: ['raccoon_gacha', 'dingdang'],
  },
  tuanzi: {
    spriteId: 'town_otter_painter',
    defaultName: '团子',
    residentIds: ['otter_painter', 'tuanzi'],
  },
  ali: {
    spriteId: 'mystery_tanuki_teller',
    defaultName: '阿狸',
    residentIds: ['ali'],
  },
  aju: {
    spriteId: 'town_calico_gardener',
    defaultName: '阿橘',
    residentIds: ['calico_gardener', 'aju'],
  },

  // === Seaside Lighthouse Town ===
  alang: {
    spriteId: 'booth_otter_chef',
    defaultName: '阿浪',
    residentIds: ['alang', 'cafe'],
  },
  baifan: {
    spriteId: 'mystery_seagull_captain',
    defaultName: '白帆',
    residentIds: ['baifan'],
  },
  ayou: {
    spriteId: 'mystery_otter_postman',
    defaultName: '阿邮',
    residentIds: ['ayou'],
  },
  bingchuan: {
    spriteId: 'mystery_beluga_officer',
    defaultName: '冰川',
    residentIds: ['bingchuan'],
  },

  // === Coral Pearl Island & Ghost Ship ===
  paopao: {
    spriteId: 'mystery_dolphin_keeper',
    defaultName: '泡泡',
    residentIds: ['npc_dolphin', 'paopao'],
  },
  caiyu: {
    spriteId: 'outer_parrot_bartender',
    defaultName: '彩羽',
    residentIds: ['coconut_bar', 'caiyu'],
  },
  qingke: {
    spriteId: 'outer_turtle_shipwright',
    defaultName: '青壳',
    residentIds: ['npc_turtle', 'qingke'],
  },
  mochao: {
    spriteId: 'mystery_orca_captain',
    defaultName: '墨潮',
    residentIds: ['mochao'],
  },
  chiwei: {
    spriteId: 'mystery_redfox_mate',
    defaultName: '赤尾',
    residentIds: ['chiwei'],
  },
  xingyu: {
    spriteId: 'mystery_snowowl_nav',
    defaultName: '星羽',
    residentIds: ['xingyu'],
  },
  tiemao: {
    spriteId: 'mystery_bear_bosun',
    defaultName: '铁锚',
    residentIds: ['tiemao'],
  },
  chaoyin: {
    spriteId: 'mystery_seal_spirit',
    defaultName: '潮音',
    residentIds: ['chaoyin'],
  },

  // === Red Maple Town & Night Parade ===
  feiying: {
    spriteId: 'mystery_fox_miko',
    defaultName: '绯樱',
    residentIds: ['npc_fox_miko', 'feiying'],
  },
  tuanziwan: {
    spriteId: 'outer_shiba_chef',
    defaultName: '团子丸',
    residentIds: ['taiyaki', 'tuanziwan'],
  },
  youzhijun: {
    spriteId: 'outer_raccoon_artisan',
    defaultName: '油纸君',
    residentIds: ['npc_raccoon', 'youzhijun'],
  },
  huijue: {
    spriteId: 'mystery_wolf_butler',
    defaultName: '灰爵',
    residentIds: ['huijue'],
  },
  mozhua: {
    spriteId: 'mystery_blackcat_craft',
    defaultName: '墨爪',
    residentIds: ['mozhua'],
  },
  jiuyao: {
    spriteId: 'mystery_ninetails_elder',
    defaultName: '九曜',
    residentIds: ['jiuyao'],
  },

  // === Aurora Snow Town & Snowstorm Manor ===
  shuangtang: {
    spriteId: 'story_snow_fox',
    defaultName: '霜糖',
    residentIds: ['cocoa_bar', 'shuangtang'],
  },
  bingyan: {
    spriteId: 'outer_polar_ranger',
    defaultName: '冰岩',
    residentIds: ['npc_ranger', 'bingyan'],
  },
  yuangungun: {
    spriteId: 'outer_penguin_coach',
    defaultName: '圆滚滚',
    residentIds: ['npc_penguin', 'yuangungun'],
  },
  xueyin: {
    spriteId: 'mystery_silverfox_pianist',
    defaultName: '雪音',
    residentIds: ['xueyin'],
  },

  // === 404 Starlight Zoo ===
  yexiao: {
    spriteId: 'mystery_owl_director',
    defaultName: '夜鸮',
    residentIds: ['yexiao'],
  },
  manpai: {
    spriteId: 'mystery_sloth_clerk',
    defaultName: '慢拍',
    residentIds: ['manpai'],
  },
});

const INACTIVE_CUTSCENE: ActiveStoryCutsceneState = Object.freeze({
  active: false,
  kind: null,
  zone: null,
  triggerX: 320,
  triggerY: 274,
  targetNpcIds: [],
  activeSpeakerId: null,
  castSpeakers: [],
});

let currentCutscene: ActiveStoryCutsceneState = INACTIVE_CUTSCENE;
let speakerPositions: Record<string, { x: number; y: number }> = Object.create(
  null,
) as Record<string, { x: number; y: number }>;
let saveSlotListenerBound = false;

export function getActiveStoryCutscene(): ActiveStoryCutsceneState {
  return currentCutscene;
}

export function isStoryCutsceneActive(): boolean {
  return currentCutscene.active;
}

export function setActiveStoryCutscene(next: ActiveStoryCutsceneState | null): void {
  const normalized: ActiveStoryCutsceneState =
    next && next.active
      ? {
          active: true,
          kind: next.kind,
          zone: next.zone,
          triggerX: Number.isFinite(next.triggerX) ? next.triggerX : 320,
          triggerY: Number.isFinite(next.triggerY) ? next.triggerY : 274,
          targetNpcIds: Array.isArray(next.targetNpcIds) ? next.targetNpcIds : [],
          activeSpeakerId: next.activeSpeakerId,
          castSpeakers: Array.isArray(next.castSpeakers) ? next.castSpeakers : [],
        }
      : INACTIVE_CUTSCENE;

  if (normalized.active && typeof window !== 'undefined' && !saveSlotListenerBound) {
    saveSlotListenerBound = true;
    window.addEventListener('furrytown:save-slot-changed', () => {
      setActiveStoryCutscene(null);
    });
  }

  const prevActive = currentCutscene.active;
  const targetNpcIdsChanged =
    currentCutscene.targetNpcIds.length !== normalized.targetNpcIds.length ||
    currentCutscene.targetNpcIds.some((id, idx) => id !== normalized.targetNpcIds[idx]);
  const castSpeakersChanged =
    currentCutscene.castSpeakers.length !== normalized.castSpeakers.length ||
    currentCutscene.castSpeakers.some((sp, idx) => {
      const nextSp = normalized.castSpeakers[idx];
      return !nextSp || sp.speakerId !== nextSp.speakerId || sp.name !== nextSp.name;
    });
  const shouldClearSpeakerPositions =
    !normalized.active ||
    currentCutscene.zone !== normalized.zone ||
    currentCutscene.kind !== normalized.kind;
  const changed =
    currentCutscene.active !== normalized.active ||
    currentCutscene.kind !== normalized.kind ||
    currentCutscene.zone !== normalized.zone ||
    currentCutscene.triggerX !== normalized.triggerX ||
    currentCutscene.triggerY !== normalized.triggerY ||
    currentCutscene.activeSpeakerId !== normalized.activeSpeakerId ||
    targetNpcIdsChanged ||
    castSpeakersChanged;

  currentCutscene = normalized;

  if (shouldClearSpeakerPositions) {
    const hadSpeakerPositions = Object.keys(speakerPositions).length > 0;
    speakerPositions = Object.create(null) as Record<string, { x: number; y: number }>;
    if (hadSpeakerPositions && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(STORY_SPEAKER_POSITIONS_EVENT, { detail: speakerPositions }),
      );
    }
  }

  if (prevActive !== normalized.active || !normalized.active) {
    try {
      setWorldBgmDucked(normalized.active);
    } catch {
      // Guard BGM ducking errors in non-browser/test environments
    }
    try {
      setInstanceAmbientDucked(normalized.active);
    } catch {
      // Guard ambient ducking errors in non-browser/test environments
    }
  }

  if (changed && typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(STORY_CUTSCENE_CHANGED_EVENT, { detail: currentCutscene }),
    );
  }
}

/**
 * Called by the active outdoor world canvas to report exact 640x360 logical positions
 * of all on-stage speakers (resident NPCs + temporary ensemble actors + player).
 * Only dispatches an event when positions actually change (> 1.5px), avoiding React thrash!
 */
export function reportCutsceneSpeakerPositions(
  nextPositions: Readonly<Record<string, { x: number; y: number }>>,
): void {
  const sanitized = Object.create(null) as Record<string, { x: number; y: number }>;
  if (nextPositions && typeof nextPositions === 'object') {
    for (const k of Object.keys(nextPositions)) {
      const pt = Object.prototype.hasOwnProperty.call(nextPositions, k)
        ? nextPositions[k]
        : undefined;
      if (
        pt &&
        typeof pt === 'object' &&
        typeof pt.x === 'number' &&
        Number.isFinite(pt.x) &&
        typeof pt.y === 'number' &&
        Number.isFinite(pt.y)
      ) {
        sanitized[k] = { x: pt.x, y: pt.y };
      }
    }
  }

  const prevKeys = Object.keys(speakerPositions);
  const nextKeys = Object.keys(sanitized);
  let diff = prevKeys.length !== nextKeys.length;
  if (!diff) {
    for (const k of nextKeys) {
      const a = Object.prototype.hasOwnProperty.call(speakerPositions, k)
        ? speakerPositions[k]
        : undefined;
      const b = sanitized[k];
      if (!a || !b || Math.abs(a.x - b.x) > 1.5 || Math.abs(a.y - b.y) > 1.5) {
        diff = true;
        break;
      }
    }
  }
  if (!diff) return;

  speakerPositions = sanitized;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(STORY_SPEAKER_POSITIONS_EVENT, { detail: speakerPositions }),
    );
  }
}

/**
 * Returns the live screen-space percentage anchor `(xPct, yPct)` of `speakerId`
 * directly on the 640x360 world canvas, or `null` if not currently staged.
 */
export function getCutsceneSpeakerAnchor(
  speakerId: string | null | undefined,
): { xPct: number; yPct: number } | null {
  if (!speakerId || !Object.prototype.hasOwnProperty.call(speakerPositions, speakerId)) {
    return null;
  }
  const pt = speakerPositions[speakerId];
  if (
    !pt ||
    typeof pt.x !== 'number' ||
    !Number.isFinite(pt.x) ||
    typeof pt.y !== 'number' ||
    !Number.isFinite(pt.y)
  ) {
    return null;
  }
  return {
    xPct: (pt.x / 640) * 100,
    yPct: (pt.y / 360) * 100,
  };
}
