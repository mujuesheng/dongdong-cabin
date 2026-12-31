import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
import {
  FURRY_CLASSES,
  FURRY_WEAPONS,
  RARITY_META,
  TOTAL_WEAPON_COUNT,
  getWarriorRarityRangeMult,
  type FurryClassId,
  type FurryWeaponDef,
  type WeaponRarity,
} from '../lib/furryWeapons';
import {
  WEAPON_SORT_OPTIONS,
  computeWeaponCodexInsight,
  sortWeaponsByMetric,
  type WeaponCodexInsight,
  type WeaponSortMode,
} from '../lib/weaponCodexMeta';
import {
  DUNGEON_BIOMES,
  type BiomeBackdropStyle,
  type BiomeDef,
  type BossVisualArchetype,
  type DungeonStage,
} from '../lib/dungeonBiomes';
import {
  type BiomeBossAIScript,
  type BossDashStyle,
  type BossFloorZoneTheme,
  type BossMoveKind,
  type BossMoveSpec,
  type BossMovementMode,
} from '../lib/dungeonBossCatalog24';
import {
  BOSS_COUNTERPLAY_TIPS,
  getHallOfGodsBossScript,
  getHallOfGodsSummary,
  getHighestMedal,
  loadHallOfGodsRecords,
  type HallOfGodsBossRecord,
  type HallOfGodsMedal,
  type HallOfGodsSummary,
} from '../lib/hallOfGods';
import {
  formatRunDuration,
  loadDungeonClearRecords,
  type DungeonClearRecord,
} from '../lib/dungeonClearRecords';
import {
  ALL_BIOME_ENEMIES,
  BIOME_ENEMY_CATALOG,
  TOTAL_BIOME_ENEMY_COUNT,
  type BiomeAuraStyle,
  type BiomeEnemySpec,
  type BiomeSignatureSkill,
} from '../lib/biomeEnemyCatalog';
import type { EnemyKind } from '../lib/dungeonEnemies';
import {
  DUNGEON_BUILD_SYNERGIES,
  DUNGEON_RELICS,
  RELIC_RARITY_META,
  RELIC_RARITY_ORDER,
  RELIC_SYNERGY_META,
  computeActiveRelicSynergies,
  computeRelicBonuses,
  getRelicDef,
  getRelicDiscoveryStats,
  loadDiscoveredRelics,
  type DungeonBuildSynergyDef,
  type DungeonRelicDef,
  type DungeonRelicId,
  type RelicDiscoveryStats,
  type RelicRarity,
  type RelicSynergyId,
} from '../lib/dungeonRelics';

type CodexTab = 'bosses' | 'weapons' | 'enemies' | 'relics' | 'synergies';
type BossFilterMode = 'all' | 'defeated' | 'undefeated' | 'radiant';
type SynergyFilterMode = 'all' | 'craftable' | 'active';
type EnemyArchetype = Exclude<EnemyKind, 'boss'>;

const WEAPONS_PAGE_SIZE = 60;
const BOSS_RUSH_CLEARS_KEY = 'dongdong_boss_rush_clears_v1';
const ENDLESS_BEST_FLOOR_KEY = 'dongdong_endless_tower_best_v1';
const HOLLOW_SAVE_KEY = 'dongdong_hollow_save_v1';

const OS_EMOJI_RE = /[\p{Extended_Pictographic}\uFE0E\uFE0F\u200D]/gu;

function stripOsEmojis(text: string): string {
  return text.replace(OS_EMOJI_RE, '').replace(/\s{2,}/g, ' ').trim();
}

function readEndlessBestFloor(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const storage = window.localStorage;
    if (!storage) return 0;
    const raw = storage.getItem(ENDLESS_BEST_FLOOR_KEY);
    if (!raw) return 0;
    const asNum = parseInt(raw, 10);
    if (Number.isFinite(asNum) && asNum > 0 && String(asNum) === raw.trim()) {
      return asNum;
    }
    const parsed = JSON.parse(raw) as { bestFloor?: unknown; floor?: unknown } | number | null;
    if (typeof parsed === 'number' && Number.isFinite(parsed) && parsed > 0) {
      return Math.floor(parsed);
    }
    if (parsed && typeof parsed === 'object') {
      const candidate = typeof parsed.bestFloor === 'number' ? parsed.bestFloor : parsed.floor;
      if (typeof candidate === 'number' && Number.isFinite(candidate) && candidate > 0) {
        return Math.floor(candidate);
      }
    }
    return 0;
  } catch {
    return 0;
  }
}

function readBossRushClears(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const storage = window.localStorage;
    if (!storage) return 0;
    const raw = storage.getItem(BOSS_RUSH_CLEARS_KEY);
    if (raw) {
      const asNum = parseInt(raw, 10);
      if (Number.isFinite(asNum) && asNum >= 0 && String(asNum) === raw.trim()) {
        return asNum;
      }
      try {
        const parsed = JSON.parse(raw) as { clears?: unknown } | null;
        if (
          parsed &&
          typeof parsed === 'object' &&
          !Array.isArray(parsed) &&
          typeof parsed.clears === 'number' &&
          Number.isFinite(parsed.clears)
        ) {
          return Math.max(0, Math.floor(parsed.clears));
        }
      } catch {
        // Ignore corrupted boss rush clears JSON so fallback save can still be read
      }
    }
    const hollowRaw = storage.getItem(HOLLOW_SAVE_KEY);
    if (hollowRaw) {
      try {
        const hollow = JSON.parse(hollowRaw) as { bossRushClears?: unknown } | null;
        if (
          hollow &&
          typeof hollow === 'object' &&
          !Array.isArray(hollow) &&
          typeof hollow.bossRushClears === 'number' &&
          Number.isFinite(hollow.bossRushClears)
        ) {
          return Math.max(0, Math.floor(hollow.bossRushClears));
        }
      } catch {
        // Ignore corrupted hollow save JSON
      }
    }
    return 0;
  } catch {
    return 0;
  }
}

function formatBossTimeMs(ms: number): string {
  const safeMs = Math.max(0, Math.round(ms));
  if (safeMs < 60_000) {
    return `${(safeMs / 1000).toFixed(1)}s`;
  }
  const totalSec = Math.floor(safeMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const tenths = Math.floor((safeMs % 1000) / 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

const BOSS_ARCHETYPE_META: Record<
  BossVisualArchetype,
  { label: string; icon: PixelUiIconName; badgeClass: string }
> = {
  rabbit: {
    label: '诡捷兽王',
    icon: 'paw',
    badgeClass: 'bg-[#FCEEEE] text-[#B83B3B] border-[#B83B3B]/40',
  },
  treant: {
    label: '古树巨魔',
    icon: 'spring',
    badgeClass: 'bg-[#EAF4EF] text-[#1E6B52] border-[#1E6B52]/40',
  },
  golem: {
    label: '重装魔像',
    icon: 'shield',
    badgeClass: 'bg-[#FBF3E2] text-[#8C5A14] border-[#8C5A14]/45',
  },
  priest: {
    label: '秘法祭司',
    icon: 'wand',
    badgeClass: 'bg-[#EDF3F9] text-[#2C4E73] border-[#2C4E73]/40',
  },
  beast: {
    label: '狂暴猛兽',
    icon: 'warning',
    badgeClass: 'bg-[#FCEEEE] text-[#B83B3B] border-[#B83B3B]/45',
  },
  queen: {
    label: '弹幕女皇',
    icon: 'sparkle',
    badgeClass: 'bg-[#F4EEF7] text-[#5B3A6E] border-[#5B3A6E]/40',
  },
  ufo: {
    label: '浮游母舰',
    icon: 'cube3d',
    badgeClass: 'bg-[#EDF3F9] text-[#2C4E73] border-[#2C4E73]/40',
  },
  overlord: {
    label: '终焉统领',
    icon: 'crown',
    badgeClass: 'bg-[#F4EEF7] text-[#5B3A6E] border-[#5B3A6E]/45',
  },
};

const BOSS_MOVEMENT_META: Record<BossMovementMode, { label: string; icon: PixelUiIconName }> = {
  grounded_hunter: { label: '地面猎手', icon: 'sword' },
  hover_weaver: { label: '浮空织幕', icon: 'sparkle' },
  blink_assassin: { label: '瞬步刺客', icon: 'dungeon' },
  juggernaut_tank: { label: '重装霸体', icon: 'shield' },
};

const BOSS_DASH_LABELS: Record<BossDashStyle, string> = {
  straight: '直线突刺',
  swoop_arc: 'U型俯冲',
  zigzag_blitz: 'Z字折斩',
  boomerang_dive: '回旋俯扑',
  pinball_ricochet: '弹珠连撞',
  figure8_ram: '8字星轨冲',
};

const BOSS_ZONE_LABELS: Record<BossFloorZoneTheme, string> = {
  magma: '岩浆封地',
  acid: '毒沼封地',
  frost: '极寒封地',
  void: '虚空封地',
};

const BOSS_MOVE_LABELS: Record<BossMoveKind, string> = {
  chain_dash: '连环突进',
  laser_grid: '交叉激光网',
  sweep_beam: '旋转死光',
  pillar_barrage: '冲天柱阵',
  curtain_wave: '灾厄幕墙',
  ring_burst: '双旋星环',
  teleport_ambush: '裂隙瞬斩',
  meteor_rain: '分裂陨雨',
  boomerang_storm: '回旋刃风暴',
  orbit_shield: '护盾星核',
  slam_quake: '震地重砸',
  homing_swarm: '追踪蜂群',
  bouncing_chaos: '弹跳乱球',
  summon_escorts: '召唤护卫',
  spear_array: '锁线圣矛阵',
  vortex_spiral: '阿基米德星璇',
  glitch_turn_volley: '90°折转弹',
  minefield_burst: '急刹爆裂雷区',
  bloom_petals: '花瓣绽放',
  gravity_vortex: '引力黑洞涡',
  time_stop_barrage: '时停几何笼',
  floor_hazard_zone: '元素封地',
  phantom_pincer: '幻影双侧夹击',
  arena_sweeper: '全屏滚轮(可下劈)',
};

function formatBossMoveLabel(move: BossMoveSpec): string {
  if (move.kind === 'chain_dash' && move.dashStyle) {
    const base = BOSS_DASH_LABELS[move.dashStyle];
    return move.count && move.count > 1 ? `${base}×${move.count}` : base;
  }
  if (move.kind === 'floor_hazard_zone' && move.zoneTheme) {
    return BOSS_ZONE_LABELS[move.zoneTheme];
  }
  if (move.kind === 'orbit_shield' && move.count) {
    return `护盾星核×${move.count}`;
  }
  return BOSS_MOVE_LABELS[move.kind];
}

function summarizeBossPhase(cycle: readonly BossMoveSpec[]): string[] {
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const move of cycle) {
    const label = formatBossMoveLabel(move);
    if (!seen.has(label)) {
      seen.add(label);
      labels.push(label);
    }
  }
  return labels;
}

const MEDAL_META: Record<
  HallOfGodsMedal,
  {
    label: string;
    shortLabel: string;
    icon: PixelUiIconName;
    badgeClass: string;
    borderHex: string;
  }
> = {
  none: {
    label: '无勋章',
    shortLabel: '无',
    icon: 'lock',
    badgeClass: 'bg-[#F1EADC] text-[#6B6052] border-[#C8BEA9]',
    borderHex: '#D8CEBC',
  },
  attuned: {
    label: '调谐',
    shortLabel: '调谐',
    icon: 'trophy',
    badgeClass: 'bg-[#EAF4EF] text-[#1E6B52] border-[#1E6B52]/50',
    borderHex: '#1E6B52',
  },
  ascended: {
    label: '升华',
    shortLabel: '升华',
    icon: 'star',
    badgeClass: 'bg-[#EDF3F9] text-[#2C4E73] border-[#2C4E73]/50',
    borderHex: '#2C4E73',
  },
  radiant: {
    label: '辉光',
    shortLabel: '辉光',
    icon: 'crown',
    badgeClass: 'bg-[#F6E6C4] text-[#8C5A14] border-[#8C5A14]',
    borderHex: '#8C5A14',
  },
};

const BOSS_FILTER_OPTIONS: { id: BossFilterMode; label: string; icon: PixelUiIconName }[] = [
  { id: 'all', label: `全部 ${DUNGEON_BIOMES.length}`, icon: 'hall' },
  { id: 'defeated', label: '已击败', icon: 'trophy' },
  { id: 'undefeated', label: '未击败', icon: 'lock' },
  { id: 'radiant', label: '辉光全清', icon: 'crown' },
];

const CLASS_FILTER_OPTIONS: { id: 'all' | FurryClassId; label: string; icon: PixelUiIconName }[] = [
  { id: 'all', label: '全部', icon: 'books' },
  { id: 'warrior', label: '战士', icon: 'sword' },
  { id: 'ranger', label: '射手', icon: 'bow' },
  { id: 'mage', label: '法师', icon: 'wand' },
  { id: 'summoner', label: '召唤师', icon: 'paw' },
  { id: 'student', label: '学生', icon: 'book' },
];

const BIOME_ICON_MAP: Record<BiomeBackdropStyle, PixelUiIconName> = {
  forest: 'spring',
  temple: 'hall',
  snow: 'winter',
  fungal: 'sparkle',
  swamp: 'rain',
  candy: 'honey',
  sakura: 'spring',
  toybox: 'chest',
  castle: 'shield',
  crystal: 'star',
  school: 'books',
  office: 'notes',
  prison: 'lock',
  pyramid: 'sun',
  steampunk: 'settings',
  library: 'book',
  volcano: 'sunset',
  alien: 'cube3d',
  cyber: 'arcade',
  ocean: 'compass',
  astral: 'star',
  graveyard: 'skull',
  palace: 'crown',
  matrix: 'keyboard',
};

const RELIC_ICON_MAP: Record<DungeonRelicId, PixelUiIconName> = {
  feather_cape: 'spring',
  lucky_clover: 'star',
  gold_magnet: 'coin',
  mana_prism: 'wand',
  honey_pouch: 'honey',
  spike_boots: 'dungeon',
  mirror_buckler: 'shield',
  frost_ring: 'winter',
  dash_bomb: 'firework',
  berserk_belt: 'warning',
  secret_compass: 'compass',
  vampire_fang: 'heart',
  thunder_charm: 'sparkle',
  summon_crown: 'crown',
  executioner_axe: 'sword',
  glass_cannon: 'cube3d',
  phoenix_ember: 'sunset',
  zenith_heart: 'trophy',
};

function resolveWeaponIcon(weapon: FurryWeaponDef): PixelUiIconName {
  if (weapon.rainbow) return 'sparkle';
  if (weapon.burn) return 'firework';
  if (weapon.chainJumps && weapon.chainJumps > 0) return 'star';
  switch (weapon.classId) {
    case 'warrior':
      return weapon.supportsPogo ? 'sword' : 'dungeon';
    case 'ranger':
      return 'bow';
    case 'mage':
      return 'wand';
    case 'summoner':
      return 'paw';
    case 'student':
      return 'book';
  }
}

const RARITY_FILTER_OPTIONS: { id: 'all' | WeaponRarity; label: string }[] = [
  { id: 'all', label: '全部品质' },
  { id: 'common', label: '普通' },
  { id: 'fine', label: '精致' },
  { id: 'epic', label: '史诗' },
  { id: 'legendary', label: '传奇' },
];

const RELIC_RARITY_FILTERS: { id: 'all' | RelicRarity; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'common', label: '普通' },
  { id: 'rare', label: '稀有' },
  { id: 'epic', label: '史诗' },
  { id: 'legendary', label: '传奇' },
];

const STAGE_LABELS: Record<DungeonStage, string> = {
  1: '第一大层 · 1-1 ~ 1-5',
  2: '第二大层 · 2-1 ~ 2-5',
  3: '第三大层 · 3-1 ~ 3-5',
};

const ARCHETYPE_META: Record<
  EnemyArchetype,
  {
    role: string;
    icon: PixelUiIconName;
    aerial: boolean;
    baseHp: number;
    baseSpeed: number;
    badgeClass: string;
  }
> = {
  slime: {
    role: '弹跳软泥',
    icon: 'sparkle',
    aerial: false,
    baseHp: 34,
    baseSpeed: 2.2,
    badgeClass: 'bg-[#EAF4EF] text-[#1E6B52] border-[#1E6B52]/40',
  },
  crawler: {
    role: '甲壳爬虫',
    icon: 'paw',
    aerial: false,
    baseHp: 38,
    baseSpeed: 2.5,
    badgeClass: 'bg-[#EAF4EF] text-[#1E6B52] border-[#1E6B52]/40',
  },
  goblin: {
    role: '投弹游击',
    icon: 'firework',
    aerial: false,
    baseHp: 36,
    baseSpeed: 2.8,
    badgeClass: 'bg-[#FBF3E2] text-[#8C5A14] border-[#8C5A14]/45',
  },
  furryMerc: {
    role: '近战剑士',
    icon: 'sword',
    aerial: false,
    baseHp: 50,
    baseSpeed: 3.1,
    badgeClass: 'bg-[#FBF3E2] text-[#8C5A14] border-[#8C5A14]/45',
  },
  furryCrossbow: {
    role: '狙击弩手',
    icon: 'bow',
    aerial: false,
    baseHp: 40,
    baseSpeed: 2.6,
    badgeClass: 'bg-[#EDF3F9] text-[#2C4E73] border-[#2C4E73]/40',
  },
  fungalSpore: {
    role: '孢子飞蛾',
    icon: 'spring',
    aerial: true,
    baseHp: 34,
    baseSpeed: 2.4,
    badgeClass: 'bg-[#EAF4EF] text-[#1E6B52] border-[#1E6B52]/40',
  },
  crystalGolem: {
    role: '重装傀儡',
    icon: 'shield',
    aerial: false,
    baseHp: 68,
    baseSpeed: 1.7,
    badgeClass: 'bg-[#F4EEF7] text-[#5B3A6E] border-[#5B3A6E]/40',
  },
  astralMage: {
    role: '秘法施法者',
    icon: 'wand',
    aerial: true,
    baseHp: 44,
    baseSpeed: 2.3,
    badgeClass: 'bg-[#EDF3F9] text-[#2C4E73] border-[#2C4E73]/40',
  },
  boarCharger: {
    role: '蛮力冲锋',
    icon: 'warning',
    aerial: false,
    baseHp: 54,
    baseSpeed: 3.4,
    badgeClass: 'bg-[#FCEEEE] text-[#B83B3B] border-[#B83B3B]/45',
  },
  mantisAssassin: {
    role: '暗影刺客',
    icon: 'dungeon',
    aerial: false,
    baseHp: 42,
    baseSpeed: 3.7,
    badgeClass: 'bg-[#F4EEF7] text-[#5B3A6E] border-[#5B3A6E]/40',
  },
  shieldKnight: {
    role: '重盾铁卫',
    icon: 'shield',
    aerial: false,
    baseHp: 64,
    baseSpeed: 1.9,
    badgeClass: 'bg-[#F1EADC] text-[#5C5346] border-[#C8BEA9]',
  },
  yetiCrusher: {
    role: '撼地巨兽',
    icon: 'winter',
    aerial: false,
    baseHp: 72,
    baseSpeed: 2.0,
    badgeClass: 'bg-[#EDF3F9] text-[#2C4E73] border-[#2C4E73]/40',
  },
  mimicBox: {
    role: '拟态宝箱',
    icon: 'chest',
    aerial: false,
    baseHp: 48,
    baseSpeed: 2.7,
    badgeClass: 'bg-[#FBF3E2] text-[#8C5A14] border-[#8C5A14]/45',
  },
  sawDrone: {
    role: '旋刃机兵',
    icon: 'settings',
    aerial: true,
    baseHp: 44,
    baseSpeed: 3.2,
    badgeClass: 'bg-[#F1EADC] text-[#5C5346] border-[#C8BEA9]',
  },
  skeletonWarrior: {
    role: '骸骨武士',
    icon: 'skull',
    aerial: false,
    baseHp: 46,
    baseSpeed: 2.9,
    badgeClass: 'bg-[#F1EADC] text-[#5C5346] border-[#C8BEA9]',
  },
  candyBazooka: {
    role: '分裂炮手',
    icon: 'honey',
    aerial: false,
    baseHp: 46,
    baseSpeed: 2.2,
    badgeClass: 'bg-[#FCEEEE] text-[#B83B3B] border-[#B83B3B]/40',
  },
  chalkSniper: {
    role: '精准狙手',
    icon: 'book',
    aerial: false,
    baseHp: 38,
    baseSpeed: 2.6,
    badgeClass: 'bg-[#EDF3F9] text-[#2C4E73] border-[#2C4E73]/40',
  },
  mortarTurtle: {
    role: '重甲迫击炮',
    icon: 'shield',
    aerial: false,
    baseHp: 62,
    baseSpeed: 1.6,
    badgeClass: 'bg-[#EAF4EF] text-[#1E6B52] border-[#1E6B52]/40',
  },
  flamethrowerImp: {
    role: '喷火飞魔',
    icon: 'sunset',
    aerial: true,
    baseHp: 40,
    baseSpeed: 2.9,
    badgeClass: 'bg-[#FBF3E2] text-[#8C5A14] border-[#8C5A14]/45',
  },
  laserTurret: {
    role: '浮游炮台',
    icon: 'cube3d',
    aerial: true,
    baseHp: 48,
    baseSpeed: 1.8,
    badgeClass: 'bg-[#EDF3F9] text-[#2C4E73] border-[#2C4E73]/40',
  },
  boomerangFox: {
    role: '回旋忍狐',
    icon: 'paw',
    aerial: false,
    baseHp: 42,
    baseSpeed: 3.3,
    badgeClass: 'bg-[#FCEEEE] text-[#B83B3B] border-[#B83B3B]/40',
  },
  spiralWeaver: {
    role: '弹幕织法者',
    icon: 'wand',
    aerial: true,
    baseHp: 46,
    baseSpeed: 2.2,
    badgeClass: 'bg-[#F4EEF7] text-[#5B3A6E] border-[#5B3A6E]/40',
  },
  frostWisp: {
    role: '寒霜精魄',
    icon: 'winter',
    aerial: true,
    baseHp: 38,
    baseSpeed: 2.7,
    badgeClass: 'bg-[#EDF3F9] text-[#2C4E73] border-[#2C4E73]/40',
  },
  thunderHawk: {
    role: '雷鸣猛禽',
    icon: 'star',
    aerial: true,
    baseHp: 44,
    baseSpeed: 3.5,
    badgeClass: 'bg-[#FBF3E2] text-[#8C5A14] border-[#8C5A14]/45',
  },
  acidPuffer: {
    role: '剧毒爆囊',
    icon: 'rain',
    aerial: true,
    baseHp: 50,
    baseSpeed: 2.1,
    badgeClass: 'bg-[#EAF4EF] text-[#1E6B52] border-[#1E6B52]/40',
  },
  necroAcolyte: {
    role: '幽冥唤灵师',
    icon: 'skull',
    aerial: true,
    baseHp: 45,
    baseSpeed: 2.4,
    badgeClass: 'bg-[#F4EEF7] text-[#5B3A6E] border-[#5B3A6E]/40',
  },
  magmaElemental: {
    role: '震荡元素',
    icon: 'firework',
    aerial: false,
    baseHp: 66,
    baseSpeed: 1.8,
    badgeClass: 'bg-[#FCEEEE] text-[#B83B3B] border-[#B83B3B]/45',
  },
  cyberHacker: {
    role: '相位黑客',
    icon: 'arcade',
    aerial: false,
    baseHp: 46,
    baseSpeed: 3.1,
    badgeClass: 'bg-[#F4EEF7] text-[#5B3A6E] border-[#5B3A6E]/40',
  },
};

const SKILL_META: Record<BiomeSignatureSkill, { name: string; desc: string }> = {
  shockwaveSlam: {
    name: '震地冲击波',
    desc: '重击地面向左右释放贴地扩散的震荡冲击波。',
  },
  spiralNova: {
    name: '螺旋星环弹幕',
    desc: '持续旋转喷射多臂螺旋弹幕封锁走位空间。',
  },
  homingSwarm: {
    name: '追踪蜂群弹',
    desc: '放出带有温和追踪轨迹的能量弹群紧咬目标。',
  },
  boomerangFan: {
    name: '回旋扇刃',
    desc: '掷出弧线折返的双重回旋飞刃，去程返程皆具威胁。',
  },
  clusterMortar: {
    name: '子母分裂迫击炮',
    desc: '高抛榴弹在半空爆裂成多枚放射状子母破片。',
  },
  laserCross: {
    name: '十字光束齐射',
    desc: '瞬发四向十字/X字高速射线交错切割战场。',
  },
  sineStream: {
    name: '正弦波束流',
    desc: '发射呈蛇形正弦波动的高频连射能量丝带。',
  },
  ricochetShot: {
    name: '三段跳弹连射',
    desc: '弹丸撞击墙面与地板可多次反弹，极易从死角袭来。',
  },
  dashBlink: {
    name: '暗影瞬步散射',
    desc: '突进闪现拉近距离，并在现身瞬间爆发环形弹幕。',
  },
  shieldCounter: {
    name: '举盾反击扇',
    desc: '短暂进入正面格挡姿态，随即倾泻三向扇形反击。',
  },
  venomLob: {
    name: '腐蚀毒液抛射',
    desc: '抛洒高重力腐蚀液滴扇幕，落地封锁平台落脚点。',
  },
  frostNova: {
    name: '六芒冰晶新星',
    desc: '向四周绽放对称六角冰晶环，附带刺骨寒霜压迫。',
  },
  flameBreath: {
    name: '炽焰锥形吐息',
    desc: '近中距离喷吐高密度扇形烈焰弹雨覆盖前方。',
  },
  meteorDrop: {
    name: '天降陨雨',
    desc: '锁定玩家头顶高空唤落垂直倾泻的陨星弹雨。',
  },
  orbitRing: {
    name: '八向环幕爆发',
    desc: '以自身为中心扩散 360° 均匀分布的环形弹幕。',
  },
  splitDeath: {
    name: '亡语爆裂散射',
    desc: '战斗中扇形齐射，被击倒瞬间额外触发八向临终爆弹。',
  },
  leapQuake: {
    name: '腾跃撼地击',
    desc: '高高跃起猛砸落点并激起向两侧扩散的地震波。',
  },
  sniperBurst: {
    name: '三连穿甲狙击',
    desc: '精密瞄准后以高速三连发节奏射出穿透光枪。',
  },
  glitchWarp: {
    name: '故障相位跃迁',
    desc: '短距像素故障瞬移躲避攻击，同步甩出 X 形交叉弹。',
  },
  twinVolley: {
    name: '交错双波齐射',
    desc: '交替发射 3+4 错位扇形波次，考验精准穿越间隙。',
  },
};

const AURA_FLAVOR: Record<BiomeAuraStyle, string> = {
  none: '静谧潜行于遗迹阴影之中',
  leaves: '周身环绕沙沙作响的翠绿飞叶',
  goldDust: '体表浮动着神庙遗落的鎏金尘辉',
  snowflakes: '身畔不断飘洒刺骨霜雪碎晶',
  spores: '呼吸间吐出荧蓝微光孢子薄雾',
  bubbles: '拖曳着冒泡的沼泽毒雾气泡',
  sprinkles: '撒落缤纷彩糖与甜腻糖霜颗粒',
  petals: '行进时带起如梦似幻的绯樱花瓣',
  confetti: '发条作响间迸出节庆彩纸碎屑',
  embers: '甲胄缝隙渗出炽热焦黑余烬',
  prisms: '折射着耀眼夺目的多面棱镜光斑',
  chalkDust: '举手投足扬起呛人的白色粉笔灰',
  coffeeSteam: '头顶氤氲着熬夜加班的滚烫咖啡蒸汽',
  sparks: '铁链摩擦迸发出噼啪作响的电火花',
  sandSwirl: '被古老王陵的金色流沙旋风包裹',
  steamPuff: '阀门定时喷吐白色高压工业蒸汽',
  runes: '身旁悬浮旋转着古老典籍的秘法符文',
  lavaSparks: '浑身灼热滚烫、溅射熔岩火星',
  plasmaRings: '周身脉冲着外星等离子能量波环',
  neonGlitch: '轮廓闪烁着赛博霓虹与信号噪点',
  waterDrops: '披挂深海荧光水珠与浮游微光',
  starlight: '牵引着星穹深处的细碎银白星屑',
  soulWisps: '周围盘旋着低语徘徊的幽蓝鬼火',
  holyGlow: '笼罩在苍白圣殿庄严凌厉的圣光之下',
  binaryBits: '数据体表持续滚落 0/1 二进制代码流',
};

const CLASS_NAME_MAP: Record<FurryClassId, { short: string; icon: PixelUiIconName; badge: string }> = {
  warrior: {
    short: '战士',
    icon: 'sword',
    badge: 'bg-[#FBF3E2] text-[#8C5A14] border-[#8C5A14]/45',
  },
  ranger: {
    short: '射手',
    icon: 'bow',
    badge: 'bg-[#EAF4EF] text-[#1E6B52] border-[#1E6B52]/40',
  },
  mage: {
    short: '法师',
    icon: 'wand',
    badge: 'bg-[#EDF3F9] text-[#2C4E73] border-[#2C4E73]/40',
  },
  summoner: {
    short: '召唤师',
    icon: 'paw',
    badge: 'bg-[#F4EEF7] text-[#5B3A6E] border-[#5B3A6E]/40',
  },
  student: {
    short: '学生',
    icon: 'book',
    badge: 'bg-[#F1EADC] text-[#5C5346] border-[#C8BEA9]',
  },
};

const PAPER_WEAPON_RARITY: Record<
  WeaponRarity,
  { borderClass: string; badgeClass: string; dotHex: string }
> = {
  common: {
    borderClass: 'border-[#D8CEBC]',
    badgeClass: 'border-[#C8BEA9] bg-[#F1EADC] text-[#5C5346]',
    dotHex: '#6B6052',
  },
  fine: {
    borderClass: 'border-[#1E6B52]/50',
    badgeClass: 'border-[#1E6B52]/40 bg-[#EAF4EF] text-[#1E6B52]',
    dotHex: '#1E6B52',
  },
  epic: {
    borderClass: 'border-[#5B3A6E]/50',
    badgeClass: 'border-[#5B3A6E]/40 bg-[#F4EEF7] text-[#5B3A6E]',
    dotHex: '#5B3A6E',
  },
  legendary: {
    borderClass: 'border-[#8C5A14]/70',
    badgeClass: 'border-[#8C5A14]/55 bg-[#F6E6C4] text-[#8C5A14]',
    dotHex: '#8C5A14',
  },
};

const PAPER_RELIC_RARITY: Record<
  RelicRarity,
  { borderHex: string; badgeClass: string; inkHex: string }
> = {
  common: {
    borderHex: '#C8BEA9',
    badgeClass: 'border-[#C8BEA9] bg-[#F1EADC] text-[#5C5346]',
    inkHex: '#5C5346',
  },
  rare: {
    borderHex: '#2C4E73',
    badgeClass: 'border-[#2C4E73]/45 bg-[#EDF3F9] text-[#2C4E73]',
    inkHex: '#2C4E73',
  },
  epic: {
    borderHex: '#5B3A6E',
    badgeClass: 'border-[#5B3A6E]/45 bg-[#F4EEF7] text-[#5B3A6E]',
    inkHex: '#5B3A6E',
  },
  legendary: {
    borderHex: '#8C5A14',
    badgeClass: 'border-[#8C5A14]/55 bg-[#F6E6C4] text-[#8C5A14]',
    inkHex: '#8C5A14',
  },
};

export interface DungeonCodexModalProps {
  open: boolean;
  onClose: () => void;
  ownedRelics?: DungeonRelicId[];
}

export function DungeonCodexModal({
  open,
  onClose,
  ownedRelics = [],
}: DungeonCodexModalProps) {
  const [activeTab, setActiveTab] = useState<CodexTab>('bosses');

  // --- Bosses tab state ---
  const [bossFilter, setBossFilter] = useState<BossFilterMode>('all');
  const [bossStageFilter, setBossStageFilter] = useState<'all' | DungeonStage>('all');
  const [bossQuery, setBossQuery] = useState('');

  // --- Weapons tab state ---
  const [weaponClass, setWeaponClass] = useState<'all' | FurryClassId>('all');
  const [weaponRarity, setWeaponRarity] = useState<'all' | WeaponRarity>('all');
  const [weaponSort, setWeaponSort] = useState<WeaponSortMode>('default');
  const [weaponQuery, setWeaponQuery] = useState('');
  const [weaponVisibleCount, setWeaponVisibleCount] = useState(WEAPONS_PAGE_SIZE);

  // --- Enemies tab state ---
  const [selectedBiomeStyle, setSelectedBiomeStyle] = useState<BiomeBackdropStyle>('forest');
  const [enemyQuery, setEnemyQuery] = useState('');

  // --- Relics, Synergies & live career stats state ---
  const [relicRarityFilter, setRelicRarityFilter] = useState<'all' | RelicRarity>('all');
  const [relicSynergyFilter, setRelicSynergyFilter] = useState<'all' | RelicSynergyId>('all');
  const [relicQuery, setRelicQuery] = useState('');
  const [synergyFilter, setSynergyFilter] = useState<SynergyFilterMode>('all');
  const [synergyQuery, setSynergyQuery] = useState('');
  const [discoveredRelics, setDiscoveredRelics] = useState<DungeonRelicId[]>([]);
  const [hallRecords, setHallRecords] = useState<Record<string, HallOfGodsBossRecord>>({});
  const [hallSummary, setHallSummary] = useState<HallOfGodsSummary>({
    total: DUNGEON_BIOMES.length,
    attunedCount: 0,
    ascendedCount: 0,
    radiantCount: 0,
  });
  const [clearRecords, setClearRecords] = useState<DungeonClearRecord[]>([]);
  const [bossRushClears, setBossRushClears] = useState(0);
  const [endlessBestFloor, setEndlessBestFloor] = useState(0);

  // Refresh live persistent stats whenever the modal opens or save slot switches
  useEffect(() => {
    if (!open) {
      backdropDownRef.current = false;
      return;
    }
    const refreshCodexStats = () => {
      setDiscoveredRelics(loadDiscoveredRelics());
      setHallRecords(loadHallOfGodsRecords());
      setHallSummary(getHallOfGodsSummary());
      setClearRecords(loadDungeonClearRecords());
      setBossRushClears(readBossRushClears());
      setEndlessBestFloor(readEndlessBestFloor());
    };
    const onSaveSlotChanged = () => {
      backdropDownRef.current = false;
      refreshCodexStats();
    };
    const onStorage = (ev: StorageEvent) => {
      try {
        if (ev.storageArea && ev.storageArea !== window.localStorage) return;
      } catch {
        return;
      }
      if (
        ev.key !== null &&
        ev.key !== 'dongdong_dungeon_relics_v1' &&
        ev.key !== 'dongdong_hall_of_gods_v1' &&
        ev.key !== 'dongdong_dungeon_clear_records_v1' &&
        ev.key !== BOSS_RUSH_CLEARS_KEY &&
        ev.key !== ENDLESS_BEST_FLOOR_KEY &&
        ev.key !== HOLLOW_SAVE_KEY &&
        ev.key !== 'furry_town_active_slot_v1'
      ) {
        return;
      }
      refreshCodexStats();
    };
    refreshCodexStats();
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
      window.removeEventListener('storage', onStorage);
    };
  }, [open]);

  const dialogRootRef = useRef<HTMLDivElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const tablistRef = useRef<HTMLDivElement | null>(null);
  const careerScrollRef = useRef<HTMLDivElement | null>(null);
  const bossSearchInputRef = useRef<HTMLInputElement | null>(null);
  const weaponSearchInputRef = useRef<HTMLInputElement | null>(null);
  const enemySearchInputRef = useRef<HTMLInputElement | null>(null);
  const relicSearchInputRef = useRef<HTMLInputElement | null>(null);
  const synergySearchInputRef = useRef<HTMLInputElement | null>(null);
  const backdropDownRef = useRef<boolean>(false);
  const [canScrollTabsLeft, setCanScrollTabsLeft] = useState(false);
  const [canScrollTabsRight, setCanScrollTabsRight] = useState(false);
  const [canScrollCareerLeft, setCanScrollCareerLeft] = useState(false);
  const [canScrollCareerRight, setCanScrollCareerRight] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const focusSearchInputOrActiveTab = useCallback((inputEl: HTMLInputElement | null) => {
    window.requestAnimationFrame(() => {
      const modalEl = modalRef.current;
      const ownDialog = modalEl?.closest<HTMLElement>('[role="dialog"]') ?? modalEl;
      if (!ownDialog || !ownDialog.isConnected || !isElementTopmostDialog(ownDialog)) return;
      const active = document.activeElement;
      const dropped =
        !active ||
        active === document.body ||
        active === document.documentElement ||
        !active.isConnected ||
        (active instanceof HTMLButtonElement && active.disabled);
      if (!dropped) return;
      const activeTabEl = tablistRef.current?.querySelector<HTMLButtonElement>(
        '[role="tab"][aria-selected="true"]'
      );
      const target =
        inputEl && inputEl.isConnected && inputEl.offsetParent !== null
          ? inputEl
          : (activeTabEl ?? modalEl);
      if (target && target.isConnected) target.focus({ preventScroll: true });
    });
  }, []);

  const handleSearchInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Escape' && !e.nativeEvent.isComposing && e.keyCode !== 229) {
      if (e.repeat || document.fullscreenElement) return;
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.blur();
    }
  };

  // Fullscreen-first, topmost-dialog & IME-safe Escape handling (bubble phase)
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.key !== 'Escape') return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.repeat) {
        e.preventDefault();
        return;
      }
      if (!isElementTopmostDialog(dialogRootRef.current ?? modalRef.current)) return;
      if (typeof document !== 'undefined' && document.fullscreenElement) return;
      const active = document.activeElement as HTMLElement | null;
      if (
        active &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.tagName === 'SELECT' ||
          active.isContentEditable)
      ) {
        e.preventDefault();
        e.stopPropagation();
        active.blur();
        return;
      }
      if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
        e.preventDefault();
        e.stopPropagation();
        modalRef.current.removeAttribute('data-px-fullscreen');
        const fsBtn = modalRef.current.querySelector<HTMLButtonElement>(
          '[data-px-fullscreen-btn], .px-fullscreen-btn'
        );
        fsBtn?.setAttribute('aria-pressed', 'false');
        window.requestAnimationFrame(() => {
          window.dispatchEvent(new Event('resize'));
        });
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      onCloseRef.current();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open]);

  // Reset weapon pagination when filters or sort change
  useEffect(() => {
    setWeaponVisibleCount(WEAPONS_PAGE_SIZE);
  }, [weaponClass, weaponRarity, weaponSort, weaponQuery]);

  const ownedSet = useMemo(() => new Set<DungeonRelicId>(ownedRelics), [ownedRelics]);
  const discoveredSet = useMemo(
    () => new Set<DungeonRelicId>([...discoveredRelics, ...ownedRelics]),
    [discoveredRelics, ownedRelics]
  );

  // Biomes grouped by stage (1 / 2 / 3)
  const biomesByStage = useMemo(() => {
    const groups: Record<DungeonStage, BiomeDef[]> = { 1: [], 2: [], 3: [] };
    for (const biome of DUNGEON_BIOMES) {
      groups[biome.stage].push(biome);
    }
    return groups;
  }, []);

  const biomeByStyle = useMemo(() => {
    const map = {} as Record<BiomeBackdropStyle, BiomeDef>;
    for (const biome of DUNGEON_BIOMES) {
      map[biome.backdropStyle] = biome;
    }
    return map;
  }, []);

  const selectedBiome = biomeByStyle[selectedBiomeStyle] ?? DUNGEON_BIOMES[0];

  // Weapon mastery counts derived from saved dungeon clear records
  const weaponMasteryMap = useMemo(() => {
    const counts = new Map<string, number>();
    for (const rec of clearRecords) {
      const seenInRun = new Set<string>();
      for (const w of rec.weapons ?? []) {
        if (!w?.id || seenInRun.has(w.id)) continue;
        seenInRun.add(w.id);
        counts.set(w.id, (counts.get(w.id) ?? 0) + 1);
      }
    }
    return counts;
  }, [clearRecords]);

  // Lifetime total clear count (clearRecords only retains the latest 30 entries)
  const lifetimeClears = useMemo(
    () =>
      Math.max(
        clearRecords.length,
        clearRecords.reduce((m, r) => Math.max(m, r.runNumber || 0), 0)
      ),
    [clearRecords]
  );

  // Fastest clear duration from saved dungeon clear records
  const fastestClearMs = useMemo(() => {
    let best: number | null = null;
    for (const rec of clearRecords) {
      if (typeof rec.elapsedMs === 'number' && Number.isFinite(rec.elapsedMs) && rec.elapsedMs > 0) {
        best = best === null ? rec.elapsedMs : Math.min(best, rec.elapsedMs);
      }
    }
    return best;
  }, [clearRecords]);

  // Precomputed 24 Boss encyclopedia entries joined with AI script, tips, and live records
  const bossEntries = useMemo(() => {
    return DUNGEON_BIOMES.map((biome, index) => {
      const script = getHallOfGodsBossScript(biome.id);
      const record = hallRecords[biome.id] ?? hallRecords[biome.backdropStyle];
      const medal = getHighestMedal(record);
      const tip =
        BOSS_COUNTERPLAY_TIPS[biome.id] ??
        BOSS_COUNTERPLAY_TIPS[biome.backdropStyle] ??
        '观察前摇预警线与弹幕间隙，巧用冲刺无敌帧与空中下劈创造输出窗口。';
      const p1Moves = summarizeBossPhase(script.p1Cycle);
      const p2Moves = summarizeBossPhase(script.p2Cycle);
      const p3Moves = summarizeBossPhase(script.p3DesperationCycle);
      const cleanBosses = biome.bossPool.map((b) => ({
        ...b,
        cleanName: stripOsEmojis(b.name),
      }));
      return {
        index: index + 1,
        biome,
        script,
        record,
        medal,
        tip,
        p1Moves,
        p2Moves,
        p3Moves,
        cleanBosses,
      };
    });
  }, [hallRecords]);

  const bossFilterCounts = useMemo(() => {
    let defeated = 0;
    let radiant = 0;
    for (const entry of bossEntries) {
      if (entry.medal !== 'none') defeated += 1;
      if (entry.medal === 'radiant') radiant += 1;
    }
    return {
      all: bossEntries.length,
      defeated,
      undefeated: bossEntries.length - defeated,
      radiant,
    };
  }, [bossEntries]);

  const filteredBossEntries = useMemo(() => {
    const q = bossQuery.trim().toLowerCase();
    return bossEntries.filter((entry) => {
      if (bossFilter === 'defeated' && entry.medal === 'none') return false;
      if (bossFilter === 'undefeated' && entry.medal !== 'none') return false;
      if (bossFilter === 'radiant' && entry.medal !== 'radiant') return false;
      if (bossStageFilter !== 'all' && entry.biome.stage !== bossStageFilter) return false;
      if (!q) return true;
      const moveText = [...entry.p1Moves, ...entry.p2Moves, ...entry.p3Moves].join(' ').toLowerCase();
      const bossNames = entry.cleanBosses
        .map((b) => `${b.cleanName} ${b.subtitle} ${BOSS_ARCHETYPE_META[b.archetype].label}`)
        .join(' ')
        .toLowerCase();
      return (
        entry.biome.name.toLowerCase().includes(q) ||
        entry.biome.enName.toLowerCase().includes(q) ||
        entry.script.combatBadge.toLowerCase().includes(q) ||
        entry.tip.toLowerCase().includes(q) ||
        moveText.includes(q) ||
        bossNames.includes(q)
      );
    });
  }, [bossEntries, bossFilter, bossStageFilter, bossQuery]);

  // Precomputed weapon codex insights (DPS, speed/range tiers, quirks, combos)
  const weaponInsightMap = useMemo(() => {
    const map = new Map<string, WeaponCodexInsight>();
    for (const weapon of FURRY_WEAPONS) {
      map.set(weapon.id, computeWeaponCodexInsight(weapon));
    }
    return map;
  }, []);

  // Filtered weapons sorted by selected metric
  const filteredWeapons = useMemo(() => {
    const q = weaponQuery.trim().toLowerCase();
    const matched = FURRY_WEAPONS.filter((w) => {
      if (weaponClass !== 'all' && w.classId !== weaponClass) return false;
      if (weaponRarity !== 'all' && w.rarity !== weaponRarity) return false;
      if (!q) return true;
      const insight = weaponInsightMap.get(w.id);
      const insightText = insight
        ? `${insight.speedLabel} ${insight.rangeTier} ${insight.archetypeTags.join(' ')} ${insight.quirkSummary ?? ''} ${insight.comboMatches.map((c) => `${c.name} ${c.partnerHint}`).join(' ')}`.toLowerCase()
        : '';
      return (
        w.name.toLowerCase().includes(q) ||
        w.enName.toLowerCase().includes(q) ||
        w.desc.toLowerCase().includes(q) ||
        CLASS_NAME_MAP[w.classId].short.includes(q) ||
        insightText.includes(q)
      );
    });
    return sortWeaponsByMetric(matched, weaponSort);
  }, [weaponClass, weaponRarity, weaponSort, weaponQuery, weaponInsightMap]);

  const visibleWeapons = useMemo(
    () => filteredWeapons.slice(0, weaponVisibleCount),
    [filteredWeapons, weaponVisibleCount]
  );

  // Filtered enemies: when searching, search across ALL 480 enemies; otherwise show selected biome's 20
  const displayedEnemies = useMemo(() => {
    const q = enemyQuery.trim().toLowerCase();
    if (!q) {
      return BIOME_ENEMY_CATALOG[selectedBiome.backdropStyle] ?? [];
    }
    return ALL_BIOME_ENEMIES.filter((enemy) => {
      const arch = ARCHETYPE_META[enemy.archetype];
      const skill = SKILL_META[enemy.combat.skill];
      const biome = biomeByStyle[enemy.biome];
      return (
        enemy.name.toLowerCase().includes(q) ||
        arch.role.toLowerCase().includes(q) ||
        skill.name.toLowerCase().includes(q) ||
        skill.desc.toLowerCase().includes(q) ||
        (biome && biome.name.toLowerCase().includes(q))
      );
    });
  }, [enemyQuery, selectedBiome, biomeByStyle]);

  // Live relic discovery statistics (overall + per rarity)
  const discoveryStats = useMemo(
    () => getRelicDiscoveryStats(discoveredRelics, ownedRelics),
    [discoveredRelics, ownedRelics]
  );

  // Active 2-piece / 4-piece build synergies for current run
  const activeResonances = useMemo(
    () => computeActiveRelicSynergies(ownedRelics),
    [ownedRelics]
  );

  const activeResonanceMap = useMemo(
    () => new Map(activeResonances.map((s) => [s.id, s])),
    [activeResonances]
  );

  const activeResonanceTierCount = useMemo(
    () => activeResonances.filter((s) => s.activeTier > 0).length,
    [activeResonances]
  );

  // Filtered relics (rarity + synergy tag + instant search)
  const filteredRelics = useMemo(() => {
    const q = relicQuery.trim().toLowerCase();
    return DUNGEON_RELICS.filter((r) => {
      if (relicRarityFilter !== 'all' && r.rarity !== relicRarityFilter) return false;
      if (relicSynergyFilter !== 'all' && r.synergy !== relicSynergyFilter) return false;
      if (!q) return true;
      const rarityLabel = RELIC_RARITY_META[r.rarity].label.toLowerCase();
      const synMeta = RELIC_SYNERGY_META[r.synergy];
      return (
        r.name.toLowerCase().includes(q) ||
        r.shortStat.toLowerCase().includes(q) ||
        r.desc.toLowerCase().includes(q) ||
        rarityLabel.includes(q) ||
        synMeta.name.toLowerCase().includes(q) ||
        synMeta.shortName.toLowerCase().includes(q)
      );
    }).sort((a, b) => {
      const aOwned = ownedSet.has(a.id) ? 1 : 0;
      const bOwned = ownedSet.has(b.id) ? 1 : 0;
      if (aOwned !== bOwned) return bOwned - aOwned;
      const aDisc = discoveredSet.has(a.id) ? 1 : 0;
      const bDisc = discoveredSet.has(b.id) ? 1 : 0;
      if (aDisc !== bDisc) return bDisc - aDisc;
      return RELIC_RARITY_META[b.rarity].order - RELIC_RARITY_META[a.rarity].order;
    });
  }, [relicRarityFilter, relicSynergyFilter, relicQuery, ownedSet, discoveredSet]);

  // Structured build synergy recipes joined with live discovered & owned state
  const synergyEntries = useMemo(() => {
    return DUNGEON_BUILD_SYNERGIES.map((synergy) => {
      const relics = synergy.relicIds.map((id) => getRelicDef(id));
      let discoveredCount = 0;
      let ownedCount = 0;
      for (const id of synergy.relicIds) {
        if (discoveredSet.has(id)) discoveredCount += 1;
        if (ownedSet.has(id)) ownedCount += 1;
      }
      const activeTier = activeResonanceMap.get(synergy.id)?.activeTier ?? 0;
      const pairDiscovered =
        discoveredSet.has(synergy.signaturePair[0]) &&
        discoveredSet.has(synergy.signaturePair[1]);
      return {
        synergy,
        relics,
        discoveredCount,
        ownedCount,
        activeTier,
        pairDiscovered,
      };
    });
  }, [discoveredSet, ownedSet, activeResonanceMap]);

  const synergyCounts = useMemo(() => {
    let craftable = 0;
    let active = 0;
    for (const entry of synergyEntries) {
      if (entry.discoveredCount >= 2) craftable += 1;
      if (entry.activeTier > 0) active += 1;
    }
    return {
      all: synergyEntries.length,
      craftable,
      active,
    };
  }, [synergyEntries]);

  const filteredSynergyEntries = useMemo(() => {
    const q = synergyQuery.trim().toLowerCase();
    return synergyEntries.filter((entry) => {
      if (synergyFilter === 'craftable' && entry.discoveredCount < 2) return false;
      if (synergyFilter === 'active' && entry.activeTier === 0) return false;
      if (!q) return true;
      const relicNames = entry.relics.map((r) => `${r.name} ${r.shortStat}`).join(' ').toLowerCase();
      return (
        entry.synergy.name.toLowerCase().includes(q) ||
        entry.synergy.shortName.toLowerCase().includes(q) ||
        entry.synergy.tag.toLowerCase().includes(q) ||
        entry.synergy.tier2Desc.toLowerCase().includes(q) ||
        entry.synergy.tier4Desc.toLowerCase().includes(q) ||
        entry.synergy.signaturePairTitle.toLowerCase().includes(q) ||
        entry.synergy.recommendedClasses.toLowerCase().includes(q) ||
        entry.synergy.combatTip.toLowerCase().includes(q) ||
        relicNames.includes(q)
      );
    });
  }, [synergyEntries, synergyFilter, synergyQuery]);

  const activeSynergy = useMemo(
    () => (ownedRelics.length > 0 ? computeRelicBonuses(ownedRelics) : null),
    [ownedRelics]
  );

  // Robust horizontal scroll-cue observer for the 5-tab bar (handles fonts, modal entrance animation & badge reflow)
  useEffect(() => {
    if (!open) return;
    const el = tablistRef.current;
    if (!el) return;
    let cancelled = false;
    const updateScrollCues = () => {
      if (cancelled) return;
      const left = el.scrollLeft > 1;
      const right = Math.ceil(el.scrollLeft + el.clientWidth) < Math.floor(el.scrollWidth) - 1;
      setCanScrollTabsLeft((prev) => (prev === left ? prev : left));
      setCanScrollTabsRight((prev) => (prev === right ? prev : right));
    };
    updateScrollCues();
    let rafId2 = 0;
    const rafId1 = window.requestAnimationFrame(() => {
      updateScrollCues();
      rafId2 = window.requestAnimationFrame(updateScrollCues);
    });
    const timerId = window.setTimeout(updateScrollCues, 160);
    document.fonts?.ready?.then(() => {
      if (!cancelled) updateScrollCues();
    });
    const modalEl = modalRef.current;
    modalEl?.addEventListener('animationend', updateScrollCues);
    el.addEventListener('scroll', updateScrollCues, { passive: true });
    window.addEventListener('resize', updateScrollCues);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScrollCues) : null;
    if (ro) {
      ro.observe(el);
      for (const child of Array.from(el.children)) {
        ro.observe(child);
      }
    }
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId1);
      window.cancelAnimationFrame(rafId2);
      window.clearTimeout(timerId);
      modalEl?.removeEventListener('animationend', updateScrollCues);
      el.removeEventListener('scroll', updateScrollCues);
      window.removeEventListener('resize', updateScrollCues);
      ro?.disconnect();
    };
  }, [
    open,
    hallSummary.attunedCount,
    ownedRelics.length,
    discoveryStats.discovered,
    activeResonanceTierCount,
  ]);

  // Robust horizontal scroll-cue observer for the career telemetry ribbon
  useEffect(() => {
    if (!open) return;
    const el = careerScrollRef.current;
    if (!el) return;
    let cancelled = false;
    const updateScrollCues = () => {
      if (cancelled) return;
      const left = el.scrollLeft > 1;
      const right = Math.ceil(el.scrollLeft + el.clientWidth) < Math.floor(el.scrollWidth) - 1;
      setCanScrollCareerLeft((prev) => (prev === left ? prev : left));
      setCanScrollCareerRight((prev) => (prev === right ? prev : right));
    };
    updateScrollCues();
    let rafId2 = 0;
    const rafId1 = window.requestAnimationFrame(() => {
      updateScrollCues();
      rafId2 = window.requestAnimationFrame(updateScrollCues);
    });
    const timerId = window.setTimeout(updateScrollCues, 160);
    document.fonts?.ready?.then(() => {
      if (!cancelled) updateScrollCues();
    });
    const modalEl = modalRef.current;
    modalEl?.addEventListener('animationend', updateScrollCues);
    el.addEventListener('scroll', updateScrollCues, { passive: true });
    window.addEventListener('resize', updateScrollCues);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScrollCues) : null;
    if (ro) {
      ro.observe(el);
      for (const child of Array.from(el.children)) {
        ro.observe(child);
      }
    }
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId1);
      window.cancelAnimationFrame(rafId2);
      window.clearTimeout(timerId);
      modalEl?.removeEventListener('animationend', updateScrollCues);
      el.removeEventListener('scroll', updateScrollCues);
      window.removeEventListener('resize', updateScrollCues);
      ro?.disconnect();
    };
  }, [
    open,
    lifetimeClears,
    fastestClearMs,
    hallSummary.attunedCount,
    hallSummary.ascendedCount,
    hallSummary.radiantCount,
    discoveryStats.discovered,
    bossRushClears,
    endlessBestFloor,
  ]);

  if (!open) return null;

  const modalContent = (
    <div
      ref={dialogRootRef}
      data-px-theme="cabin"
      data-dungeon-internal-dialog="true"
      role="dialog"
      aria-modal="true"
      aria-label="地牢图鉴"
      className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-[#120d08]/72 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      onMouseDown={(e) => {
        e.stopPropagation();
        backdropDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        e.stopPropagation();
        const shouldClose = backdropDownRef.current;
        backdropDownRef.current = false;
        if (
          shouldClose &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true'
        ) {
          onClose();
        }
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="px-modal flex h-full max-h-full w-full max-w-6xl flex-col overflow-hidden outline-none"
      >
        {/* ======================== Header (Strictly Single-Line Warm-Oak) ======================== */}
        <div className="px-modal-head shrink-0 flex-nowrap px-3.5 py-2 sm:px-5 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] text-[var(--px-accent)] sm:h-8 sm:w-8">
              <PixelUiIcon name="book" size={16} />
            </div>
            <h2 className="truncate text-sm font-black tracking-wide text-[var(--px-head-fg)] sm:text-base">
              地牢图鉴
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭图鉴"
            className="px-close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* ======================== Editorial Cream Paper Interior ======================== */}
        <div className="editorial-surface flex min-h-0 flex-1 flex-col overflow-hidden bg-[#F8F3E8] text-[#1F1B16]">
          {/* ======================== Scrollable Body (Telemetry + Wrapped 5-Tab Switcher + Cards) ======================== */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {/* ======================== Career Telemetry Ribbon ======================== */}
            <div className="border-b border-[#DFD6C5] bg-[#F1EADC] px-3 py-1.5 max-sm:px-2 max-sm:py-1 sm:px-5 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1">
            <div className="flex min-w-0 items-center gap-1">
              {(canScrollCareerLeft || canScrollCareerRight) && (
                <button
                  type="button"
                  aria-label="向左滚动生涯统计"
                  disabled={!canScrollCareerLeft}
                  onClick={() => {
                    careerScrollRef.current?.scrollBy({ left: -140, behavior: 'smooth' });
                  }}
                  className="inline-flex h-6 w-5 shrink-0 cursor-pointer items-center justify-center border border-[#9c896d] bg-[#fffdf8] text-[#1f1b16] shadow-xs transition-colors hover:border-[#1e6b52] hover:text-[#175440] disabled:cursor-default disabled:border-[#cfc4b0] disabled:bg-[#ebe3d3] disabled:text-[#8f806b] disabled:opacity-100"
                >
                  <ChevronLeft className="h-3 w-3 stroke-[2.75]" aria-hidden="true" />
                </button>
              )}
              <div
                ref={careerScrollRef}
                style={
                  canScrollCareerLeft || canScrollCareerRight
                    ? {
                        maskImage: `linear-gradient(to right, ${
                          canScrollCareerLeft ? 'transparent, black 20px' : 'black 0'
                        }, ${
                          canScrollCareerRight
                            ? 'black calc(100% - 20px), transparent'
                            : 'black 100%'
                        })`,
                        WebkitMaskImage: `linear-gradient(to right, ${
                          canScrollCareerLeft ? 'transparent, black 20px' : 'black 0'
                        }, ${
                          canScrollCareerRight
                            ? 'black calc(100% - 20px), transparent'
                            : 'black 100%'
                        })`,
                      }
                    : undefined
                }
                className="no-scrollbar flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-[11px] max-sm:flex-nowrap max-sm:overflow-x-auto [@media(max-height:480px)]:flex-nowrap [@media(max-height:480px)]:overflow-x-auto"
              >
              <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-semibold tracking-wide text-[#8C5A14]">
                <PixelUiIcon name="passport" size={12} />
                <span>生涯</span>
              </span>

              <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap border border-[#D8CEBC] bg-[#FFFDF8] px-2 py-0.5 font-medium text-[#1F1B16]">
                <PixelUiIcon name="trophy" size={11} />
                <span className="text-[#6B6052]">通关</span>
                <span className="font-mono font-semibold text-[#8C5A14]">{lifetimeClears}</span>
                {fastestClearMs !== null && (
                  <span className="hidden font-mono text-[11px] text-[#1E6B52] md:inline">
                    (最快 {formatRunDuration(fastestClearMs)})
                  </span>
                )}
              </span>

              <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border border-[#D8CEBC] bg-[#FFFDF8] px-2 py-0.5 font-medium text-[#1F1B16]">
                <PixelUiIcon name="crown" size={11} />
                <span className="text-[#6B6052]">众神殿堂</span>
                <span className="font-mono font-semibold text-[#1E6B52]">
                  调谐 {hallSummary.attunedCount}
                </span>
                <span className="opacity-40">/</span>
                <span className="font-mono font-semibold text-[#2C4E73]">
                  升华 {hallSummary.ascendedCount}
                </span>
                <span className="opacity-40">/</span>
                <span className="font-mono font-semibold text-[#8C5A14]">
                  辉光 {hallSummary.radiantCount}
                </span>
                <span className="font-mono text-[11px] text-[#6B6052]">
                  ({hallSummary.total})
                </span>
              </span>

              <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap border border-[#D8CEBC] bg-[#FFFDF8] px-2 py-0.5 font-medium text-[#1F1B16]">
                <PixelUiIcon name="sparkle" size={11} />
                <span className="text-[#6B6052]">圣物收录</span>
                <span className="font-mono font-semibold text-[#5B3A6E]">
                  {discoveryStats.discovered}/{discoveryStats.total} · {discoveryStats.percent}%
                </span>
              </span>

              <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap border border-[#D8CEBC] bg-[#FFFDF8] px-2 py-0.5 font-medium text-[#1F1B16]">
                <PixelUiIcon name="sword" size={11} />
                <span className="text-[#6B6052]">Boss 车轮战</span>
                <span className="font-mono font-semibold text-[#B83B3B]">{bossRushClears} 胜</span>
              </span>

              <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap border border-[#D8CEBC] bg-[#FFFDF8] px-2 py-0.5 font-medium text-[#1F1B16]">
                <PixelUiIcon name="dungeon" size={11} />
                <span className="text-[#6B6052]">无尽试炼塔</span>
                <span className="font-mono font-semibold text-[#2C4E73]">
                  {endlessBestFloor > 0 ? `第 ${endlessBestFloor} 层` : '未登塔'}
                </span>
              </span>
              </div>
              {(canScrollCareerLeft || canScrollCareerRight) && (
                <button
                  type="button"
                  aria-label="向右滚动生涯统计"
                  disabled={!canScrollCareerRight}
                  onClick={() => {
                    careerScrollRef.current?.scrollBy({ left: 140, behavior: 'smooth' });
                  }}
                  className="inline-flex h-6 w-5 shrink-0 cursor-pointer items-center justify-center border border-[#9c896d] bg-[#fffdf8] text-[#1f1b16] shadow-xs transition-colors hover:border-[#1e6b52] hover:text-[#175440] disabled:cursor-default disabled:border-[#cfc4b0] disabled:bg-[#ebe3d3] disabled:text-[#8f806b] disabled:opacity-100"
                >
                  <ChevronRight className="h-3 w-3 stroke-[2.75]" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

            {/* ======================== 5-Tab Single-Line Compact Switcher ======================== */}
            <div className="flex min-w-0 shrink-0 items-center gap-1 border-b border-[#DFD6C5] bg-[#F8F3E8] px-1.5">
              {(canScrollTabsLeft || canScrollTabsRight) && (
                <button
                  type="button"
                  aria-label="向左滚动标签"
                  disabled={!canScrollTabsLeft}
                  onClick={() => {
                    tablistRef.current?.scrollBy({ left: -160, behavior: 'smooth' });
                  }}
                  className="inline-flex h-7 w-6 shrink-0 cursor-pointer items-center justify-center border border-[#9c896d] bg-[#fffdf8] text-[#1f1b16] shadow-xs transition-colors hover:border-[#1e6b52] hover:text-[#175440] disabled:cursor-default disabled:border-[#cfc4b0] disabled:bg-[#ebe3d3] disabled:text-[#8f806b] disabled:opacity-100"
                >
                  <ChevronLeft className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
                </button>
              )}
              <div
                ref={tablistRef}
                role="tablist"
                aria-label="地下城百科分类"
                onKeyDown={(e) => {
                  if (
                    e.altKey ||
                    e.ctrlKey ||
                    e.metaKey ||
                    e.nativeEvent.isComposing ||
                    e.keyCode === 229
                  ) {
                    return;
                  }
                  if (
                    e.key !== 'ArrowLeft' &&
                    e.key !== 'ArrowRight' &&
                    e.key !== 'Home' &&
                    e.key !== 'End'
                  ) {
                    return;
                  }
                  const tabIds: ReadonlyArray<CodexTab> = [
                    'bosses',
                    'weapons',
                    'enemies',
                    'relics',
                    'synergies',
                  ];
                  const tabs = Array.from(
                    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')
                  );
                  if (tabs.length === 0) return;
                  const focusedIdx = tabs.findIndex((btn) => btn === document.activeElement);
                  const curIdx =
                    focusedIdx >= 0 ? focusedIdx : Math.max(0, tabIds.indexOf(activeTab));
                  let nextIdx = curIdx;
                  if (e.key === 'ArrowRight') {
                    nextIdx = (curIdx + 1) % tabIds.length;
                  } else if (e.key === 'ArrowLeft') {
                    nextIdx = (curIdx - 1 + tabIds.length) % tabIds.length;
                  } else if (e.key === 'Home') {
                    nextIdx = 0;
                  } else if (e.key === 'End') {
                    nextIdx = tabIds.length - 1;
                  }
                  e.preventDefault();
                  const nextId = tabIds[nextIdx];
                  if (nextId !== undefined) {
                    setActiveTab(nextId);
                    const target = tabs[nextIdx];
                    target?.focus();
                    target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                  }
                }}
                style={
                  canScrollTabsLeft || canScrollTabsRight
                    ? {
                        maskImage: `linear-gradient(to right, ${
                          canScrollTabsLeft ? 'transparent, black 24px' : 'black 0'
                        }, ${
                          canScrollTabsRight
                            ? 'black calc(100% - 24px), transparent'
                            : 'black 100%'
                        })`,
                        WebkitMaskImage: `linear-gradient(to right, ${
                          canScrollTabsLeft ? 'transparent, black 24px' : 'black 0'
                        }, ${
                          canScrollTabsRight
                            ? 'black calc(100% - 24px), transparent'
                            : 'black 100%'
                        })`,
                      }
                    : undefined
                }
                className="no-scrollbar flex min-w-0 flex-1 flex-nowrap items-center gap-1 overflow-x-auto px-1 py-1.5 max-sm:py-1 sm:gap-1.5 sm:px-2.5 [@media(max-height:480px)]:py-1"
              >
            {(
              [
                {
                  id: 'bosses' as const,
                  label: `${DUNGEON_BIOMES.length} 首领图鉴`,
                  icon: 'crown' as PixelUiIconName,
                  badge: `${hallSummary.attunedCount}/${DUNGEON_BIOMES.length}`,
                },
                {
                  id: 'weapons' as const,
                  label: '武器图鉴',
                  icon: 'sword' as PixelUiIconName,
                  badge: String(TOTAL_WEAPON_COUNT),
                },
                {
                  id: 'enemies' as const,
                  label: '怪物图鉴',
                  icon: 'skull' as PixelUiIconName,
                  badge: String(TOTAL_BIOME_ENEMY_COUNT),
                },
                {
                  id: 'relics' as const,
                  label: '圣物图鉴',
                  icon: 'sparkle' as PixelUiIconName,
                  badge:
                    ownedRelics.length > 0
                      ? `${ownedRelics.length}/${discoveryStats.total}`
                      : `${discoveryStats.discovered}/${discoveryStats.total}`,
                },
                {
                  id: 'synergies' as const,
                  label: '流派羁绊',
                  icon: 'star' as PixelUiIconName,
                  badge: (
                    activeResonanceTierCount > 0 ? (
                      `${activeResonanceTierCount}/${DUNGEON_BUILD_SYNERGIES.length}`
                    ) : (
                      <>
                        {DUNGEON_BUILD_SYNERGIES.length}
                        <span className="hidden sm:inline [@media(max-height:480px)]:hidden"> 流派</span>
                      </>
                    )
                  ) as ReactNode,
                },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`codex-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls={active ? `codex-panel-${tab.id}` : undefined}
                  tabIndex={active ? 0 : -1}
                  data-active={active ? 'true' : undefined}
                  onClick={(e) => {
                    setActiveTab(tab.id);
                    e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                  }}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap border px-2 py-1 text-[11px] transition-colors max-sm:px-1.5 max-sm:py-0.5 max-sm:text-[10.5px] sm:px-2.5 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10.5px] ${
                    active
                      ? 'border-[#1E6B52] bg-[#1E6B52] font-semibold text-[#FAF6EE]'
                      : 'border-[#D8CEBC] bg-[#FFFDF8] font-medium text-[#5C5346] hover:border-[#1E6B52] hover:text-[#1F1B16]'
                  }`}
                >
                  <PixelUiIcon name={tab.icon} size={13} />
                  <span>{tab.label}</span>
                  <span
                    className={`border px-1 py-0.5 font-mono text-[10px] leading-none tabular-nums ${
                      active
                        ? 'border-[#FAF6EE]/35 bg-black/15 text-[#FAF6EE]'
                        : 'border-[#DFD6C5] bg-[#F1EADC] text-[#6B6052]'
                    }`}
                  >
                    {tab.badge}
                  </span>
                </button>
              );
            })}
              </div>
              {(canScrollTabsLeft || canScrollTabsRight) && (
                <button
                  type="button"
                  aria-label="向右滚动标签"
                  disabled={!canScrollTabsRight}
                  onClick={() => {
                    tablistRef.current?.scrollBy({ left: 160, behavior: 'smooth' });
                  }}
                  className="inline-flex h-7 w-6 shrink-0 cursor-pointer items-center justify-center border border-[#9c896d] bg-[#fffdf8] text-[#1f1b16] shadow-xs transition-colors hover:border-[#1e6b52] hover:text-[#175440] disabled:cursor-default disabled:border-[#cfc4b0] disabled:bg-[#ebe3d3] disabled:text-[#8f806b] disabled:opacity-100"
                >
                  <ChevronRight className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* ======================== Tab Body ======================== */}
            <div className="px-3 py-2.5 max-sm:px-2.5 max-sm:py-1.5 sm:px-5 sm:py-3 [[data-px-fullscreen=true]_&]:px-6 [[data-px-fullscreen=true]_&]:py-4 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1.5">
            {/* ---------------- TAB 0: 24 BOSSES ENCYCLOPEDIA ---------------- */}
            {activeTab === 'bosses' && (
              <div
                id="codex-panel-bosses"
                role="tabpanel"
                aria-labelledby="codex-tab-bosses"
                className="space-y-3.5 max-sm:space-y-2 [@media(max-height:480px)]:space-y-2"
              >
                {/* Compact Mobile / Short-Viewport Filter Toggle */}
                <div className="flex items-center justify-between gap-2 border border-[#D8CEBC] bg-[#FFFDF8] px-2.5 py-1 sm:hidden [@media(max-height:480px)]:!flex">
                  <span className="truncate text-[11px] font-medium text-[#5C5346]">
                    首领档案 · 显示{' '}
                    <span className="font-mono font-semibold text-[#8C5A14]">
                      {filteredBossEntries.length}
                    </span>
                    /{DUNGEON_BIOMES.length}
                  </span>
                  <button
                    type="button"
                    aria-expanded={mobileFiltersOpen}
                    onClick={() => setMobileFiltersOpen((v) => !v)}
                    className="shrink-0 cursor-pointer border border-[#8C5A14] bg-[#F8F3E8] px-2 py-0.5 text-[11px] font-semibold text-[#5C3D12] hover:bg-[#FBF3E2]"
                  >
                    {mobileFiltersOpen ? '收起筛选' : '展开筛选'}
                  </button>
                </div>

                {/* Filter & Search Bar */}
                <div
                  className={`${
                    mobileFiltersOpen ? 'block' : 'hidden sm:block [@media(max-height:480px)]:hidden'
                  } space-y-2.5 border border-[#D8CEBC] bg-[#FFFDF8] p-3`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {/* Status Filter Pills */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {BOSS_FILTER_OPTIONS.map((opt) => {
                        const active = bossFilter === opt.id;
                        const count = bossFilterCounts[opt.id];
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={active}
                            data-active={active ? 'true' : undefined}
                            onClick={() => setBossFilter(opt.id)}
                            className={`inline-flex cursor-pointer items-center gap-1 border px-2.5 py-1 text-xs font-semibold transition ${
                              active
                                ? 'border-[#1E6B52] bg-[#1E6B52] text-[#FAF6EE]'
                                : 'border-[#D8CEBC] bg-[#F8F3E8] text-[#5C5346] hover:border-[#1E6B52] hover:text-[#1F1B16]'
                            }`}
                          >
                            <PixelUiIcon name={opt.icon} size={13} />
                            <span>{opt.label}</span>
                            <span className="font-mono text-[11px] opacity-80">({count})</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Search Input */}
                    <div className="relative min-w-[210px] flex-1 sm:max-w-xs">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B6052]" />
                      <input
                        ref={bossSearchInputRef}
                        type="text"
                        value={bossQuery}
                        onChange={(e) => setBossQuery(e.target.value)}
                        onKeyDown={handleSearchInputKeyDown}
                        aria-label="搜索首领图鉴"
                        placeholder="搜索生态 / 首领名 / 招式 / 破解攻略..."
                        className="w-full border border-[#C8BEA9] bg-[#F8F3E8] py-1.5 pl-8 pr-8 text-xs font-medium text-[#1F1B16] placeholder-[#8C7F6D] focus:border-[#1E6B52] focus:bg-[#FFFDF8] focus:outline-none"
                      />
                      {bossQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            setBossQuery('');
                            focusSearchInputOrActiveTab(bossSearchInputRef.current);
                          }}
                          aria-label="清空首领搜索"
                          className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-[#6B6052] hover:text-[#1F1B16]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Stage filter + Hall of Gods Legend */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DFD6C5] pt-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        aria-pressed={bossStageFilter === 'all'}
                        data-active={bossStageFilter === 'all' ? 'true' : undefined}
                        onClick={() => setBossStageFilter('all')}
                        className={`cursor-pointer border px-2.5 py-1 text-[11px] font-semibold transition ${
                          bossStageFilter === 'all'
                            ? 'border-[#8C5A14] bg-[#8C5A14] text-[#FAF6EE]'
                            : 'border-[#D8CEBC] bg-[#F8F3E8] text-[#5C5346] hover:border-[#8C5A14] hover:text-[#1F1B16]'
                        }`}
                      >
                        全部大层
                      </button>
                      {([1, 2, 3] as DungeonStage[]).map((stage) => (
                        <button
                          key={stage}
                          type="button"
                          aria-pressed={bossStageFilter === stage}
                          data-active={bossStageFilter === stage ? 'true' : undefined}
                          onClick={() => setBossStageFilter(stage)}
                          className={`cursor-pointer border px-2.5 py-1 text-[11px] font-semibold transition ${
                            bossStageFilter === stage
                              ? 'border-[#8C5A14] bg-[#8C5A14] text-[#FAF6EE]'
                              : 'border-[#D8CEBC] bg-[#F8F3E8] text-[#5C5346] hover:border-[#8C5A14] hover:text-[#1F1B16]'
                          }`}
                        >
                          第 {stage} 大层
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-[#5C5346]">
                      <span className="inline-flex items-center gap-1 text-[#1E6B52]">
                        <PixelUiIcon name="trophy" size={11} />
                        <span>调谐: 击败</span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#2C4E73]">
                        <PixelUiIcon name="star" size={11} />
                        <span>升华: ≥2束缚</span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#8C5A14]">
                        <PixelUiIcon name="crown" size={11} />
                        <span>辉光: 辐辉之锁(1血无伤)</span>
                      </span>
                      <span>
                        · 显示{' '}
                        <span className="font-mono font-semibold text-[#8C5A14]">
                          {filteredBossEntries.length}
                        </span>{' '}
                        / {DUNGEON_BIOMES.length}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 24 Boss Cards Grid */}
                {filteredBossEntries.length === 0 ? (
                  <div className="flex flex-col items-center justify-center border border-dashed border-[#C8BEA9] bg-[#FFFDF8] py-14 text-center">
                    <div className="mb-2 opacity-80">
                      <PixelUiIcon name="crown" size={28} />
                    </div>
                    <p className="text-sm font-semibold text-[#1F1B16]">未找到符合条件的首领档案</p>
                    <p className="mt-1 text-xs text-[#6B6052]">
                      试试切换状态筛选或清空搜索关键词
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 [[data-px-fullscreen=true]_&]:2xl:grid-cols-3">
                    {filteredBossEntries.map((entry) => (
                      <BossCodexCard
                        key={entry.biome.id}
                        index={entry.index}
                        biome={entry.biome}
                        script={entry.script}
                        record={entry.record}
                        medal={entry.medal}
                        tip={entry.tip}
                        p1Moves={entry.p1Moves}
                        p2Moves={entry.p2Moves}
                        p3Moves={entry.p3Moves}
                        cleanBosses={entry.cleanBosses}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ---------------- TAB 1: WEAPONS ---------------- */}
            {activeTab === 'weapons' && (
              <div
                id="codex-panel-weapons"
                role="tabpanel"
                aria-labelledby="codex-tab-weapons"
                className="space-y-3.5 max-sm:space-y-2 [@media(max-height:480px)]:space-y-2"
              >
                {/* Compact Mobile / Short-Viewport Filter Toggle */}
                <div className="flex items-center justify-between gap-2 border border-[#D8CEBC] bg-[#FFFDF8] px-2.5 py-1 sm:hidden [@media(max-height:480px)]:!flex">
                  <span className="truncate text-[11px] font-medium text-[#5C5346]">
                    武器图鉴 · 已匹配{' '}
                    <span className="font-mono font-semibold text-[#8C5A14]">
                      {filteredWeapons.length}
                    </span>
                    /{TOTAL_WEAPON_COUNT}
                  </span>
                  <button
                    type="button"
                    aria-expanded={mobileFiltersOpen}
                    onClick={() => setMobileFiltersOpen((v) => !v)}
                    className="shrink-0 cursor-pointer border border-[#8C5A14] bg-[#F8F3E8] px-2 py-0.5 text-[11px] font-semibold text-[#5C3D12] hover:bg-[#FBF3E2]"
                  >
                    {mobileFiltersOpen ? '收起筛选' : '展开筛选'}
                  </button>
                </div>

                {/* Filter Bar */}
                <div
                  className={`${
                    mobileFiltersOpen ? 'block' : 'hidden sm:block [@media(max-height:480px)]:hidden'
                  } space-y-2.5 border border-[#D8CEBC] bg-[#FFFDF8] p-3`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {/* Class chips */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {CLASS_FILTER_OPTIONS.map((cls) => {
                        const active = weaponClass === cls.id;
                        const count =
                          cls.id === 'all'
                            ? TOTAL_WEAPON_COUNT
                            : FURRY_WEAPONS.filter((w) => w.classId === cls.id).length;
                        return (
                          <button
                            key={cls.id}
                            type="button"
                            aria-pressed={active}
                            data-active={active ? 'true' : undefined}
                            onClick={() => setWeaponClass(cls.id)}
                            className={`inline-flex cursor-pointer items-center gap-1 border px-2.5 py-1 text-xs font-semibold transition ${
                              active
                                ? 'border-[#1E6B52] bg-[#1E6B52] text-[#FAF6EE]'
                                : 'border-[#D8CEBC] bg-[#F8F3E8] text-[#5C5346] hover:border-[#1E6B52] hover:text-[#1F1B16]'
                            }`}
                          >
                            <PixelUiIcon name={cls.icon} size={13} />
                            <span>{cls.label}</span>
                            <span className="font-mono text-[11px] tabular-nums opacity-80">
                              ({count})
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Search Input */}
                    <div className="relative min-w-[210px] flex-1 sm:max-w-xs">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B6052]" />
                      <input
                        ref={weaponSearchInputRef}
                        type="text"
                        value={weaponQuery}
                        onChange={(e) => setWeaponQuery(e.target.value)}
                        onKeyDown={handleSearchInputKeyDown}
                        aria-label="搜索武器图鉴"
                        placeholder="搜索武器名 / 特质 / 联动 / 词条..."
                        className="w-full border border-[#C8BEA9] bg-[#F8F3E8] py-1.5 pl-8 pr-8 text-xs font-medium text-[#1F1B16] placeholder-[#8C7F6D] focus:border-[#1E6B52] focus:bg-[#FFFDF8] focus:outline-none"
                      />
                      {weaponQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            setWeaponQuery('');
                            focusSearchInputOrActiveTab(weaponSearchInputRef.current);
                          }}
                          aria-label="清空武器搜索"
                          className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-[#6B6052] hover:text-[#1F1B16]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Rarity chips + Sort selector + summary */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DFD6C5] pt-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {RARITY_FILTER_OPTIONS.map((rar) => {
                        const active = weaponRarity === rar.id;
                        const dotHex =
                          rar.id === 'all' ? '#8C5A14' : PAPER_WEAPON_RARITY[rar.id].dotHex;
                        return (
                          <button
                            key={rar.id}
                            type="button"
                            aria-pressed={active}
                            data-active={active ? 'true' : undefined}
                            onClick={() => setWeaponRarity(rar.id)}
                            className={`inline-flex cursor-pointer items-center gap-1.5 border px-2.5 py-1 text-[11px] font-semibold transition ${
                              active
                                ? 'border-[#8C5A14] bg-[#8C5A14] text-[#FAF6EE]'
                                : 'border-[#D8CEBC] bg-[#F8F3E8] text-[#5C5346] hover:border-[#8C5A14] hover:text-[#1F1B16]'
                            }`}
                          >
                            <span
                              className="h-2 w-2 border border-black/25"
                              style={{ backgroundColor: active ? '#FAF6EE' : dotHex }}
                            />
                            {rar.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div
                        className="flex flex-wrap items-center gap-1"
                        role="group"
                        aria-label="武器排序方式"
                      >
                        <span className="text-[11px] font-semibold text-[#6B6052]">排序</span>
                        {WEAPON_SORT_OPTIONS.map((opt) => {
                          const active = weaponSort === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              aria-pressed={active}
                              data-active={active ? 'true' : undefined}
                              onClick={() => setWeaponSort(opt.id)}
                              className={`cursor-pointer border px-2 py-1 text-[11px] font-semibold transition ${
                                active
                                  ? 'border-[#1E6B52] bg-[#1E6B52] text-[#FAF6EE]'
                                  : 'border-[#D8CEBC] bg-[#F8F3E8] text-[#5C5346] hover:border-[#1E6B52] hover:text-[#1F1B16]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>

                      <div className="text-[11px] font-medium text-[#6B6052] tabular-nums">
                        已匹配{' '}
                        <span className="font-mono font-semibold text-[#8C5A14]">
                          {filteredWeapons.length}
                        </span>{' '}
                        / {TOTAL_WEAPON_COUNT} 把
                        {filteredWeapons.length > visibleWeapons.length && (
                          <span className="ml-1 opacity-80">
                            （前 {visibleWeapons.length} 把）
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Weapon Grid */}
                {visibleWeapons.length === 0 ? (
                  <div className="flex flex-col items-center justify-center border border-dashed border-[#C8BEA9] bg-[#FFFDF8] py-16 text-center">
                    <div className="mb-2 opacity-80">
                      <PixelUiIcon name="sword" size={28} />
                    </div>
                    <p className="text-sm font-semibold text-[#1F1B16]">未找到匹配的武器</p>
                    <p className="mt-1 text-xs text-[#6B6052]">
                      试试清空关键词或切换职业 / 品质筛选
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 [[data-px-fullscreen=true]_&]:xl:grid-cols-4">
                      {visibleWeapons.map((weapon) => (
                        <WeaponCodexCard
                          key={weapon.id}
                          weapon={weapon}
                          insight={weaponInsightMap.get(weapon.id)}
                          clearUses={weaponMasteryMap.get(weapon.id) ?? 0}
                        />
                      ))}
                    </div>

                    {visibleWeapons.length < filteredWeapons.length && (
                      <div className="flex justify-center pt-2">
                        <button
                          type="button"
                          onClick={() =>
                            setWeaponVisibleCount((prev) =>
                              Math.min(filteredWeapons.length, prev + WEAPONS_PAGE_SIZE)
                            )
                          }
                          className="inline-flex cursor-pointer items-center gap-1.5 border border-[#8C5A14] bg-[#8C5A14] px-6 py-2 text-xs font-semibold text-[#FAF6EE] transition hover:bg-[#70470E] sm:text-sm"
                        >
                          <PixelUiIcon name="sparkle" size={14} />
                          加载更多武器（剩余 {filteredWeapons.length - visibleWeapons.length} 把）
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* ---------------- TAB 2: BIOME ENEMIES ---------------- */}
            {activeTab === 'enemies' && (
              <div
                id="codex-panel-enemies"
                role="tabpanel"
                aria-labelledby="codex-tab-enemies"
                className="space-y-4 max-sm:space-y-2 [@media(max-height:480px)]:space-y-2"
              >
                {/* Compact Mobile / Short-Viewport Filter Toggle */}
                <div className="flex items-center justify-between gap-2 border border-[#D8CEBC] bg-[#FFFDF8] px-2.5 py-1 sm:hidden [@media(max-height:480px)]:!flex">
                  <span className="truncate text-[11px] font-medium text-[#5C5346]">
                    {enemyQuery.trim()
                      ? `检索 “${enemyQuery.trim()}” · ${displayedEnemies.length} 种`
                      : `${selectedBiome.name} · ${displayedEnemies.length} 种魔物`}
                  </span>
                  <button
                    type="button"
                    aria-expanded={mobileFiltersOpen}
                    onClick={() => setMobileFiltersOpen((v) => !v)}
                    className="shrink-0 cursor-pointer border border-[#8C5A14] bg-[#F8F3E8] px-2 py-0.5 text-[11px] font-semibold text-[#5C3D12] hover:bg-[#FBF3E2]"
                  >
                    {mobileFiltersOpen ? '收起筛选' : '展开筛选'}
                  </button>
                </div>

                {/* Biome Selector grouped by Stage 1 / 2 / 3 */}
                <div
                  className={`${
                    mobileFiltersOpen ? 'block' : 'hidden sm:block [@media(max-height:480px)]:hidden'
                  } space-y-3 border border-[#D8CEBC] bg-[#FFFDF8] p-3.5`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#8C5A14]">
                      <PixelUiIcon name="map" size={14} />
                      <span>
                        生态大层（{DUNGEON_BIOMES.length} 生态 × 20 魔物 = {TOTAL_BIOME_ENEMY_COUNT}）
                      </span>
                    </div>
                    <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B6052]" />
                      <input
                        ref={enemySearchInputRef}
                        type="text"
                        value={enemyQuery}
                        onChange={(e) => setEnemyQuery(e.target.value)}
                        onKeyDown={handleSearchInputKeyDown}
                        aria-label="搜索怪物图鉴"
                        placeholder={`全局搜索${TOTAL_BIOME_ENEMY_COUNT}种怪物名 / 技能 / 生态...`}
                        className="w-full border border-[#C8BEA9] bg-[#F8F3E8] py-1.5 pl-8 pr-8 text-xs font-medium text-[#1F1B16] placeholder-[#8C7F6D] focus:border-[#1E6B52] focus:bg-[#FFFDF8] focus:outline-none"
                      />
                      {enemyQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            setEnemyQuery('');
                            focusSearchInputOrActiveTab(enemySearchInputRef.current);
                          }}
                          aria-label="清空怪物搜索"
                          title="清空搜索"
                          className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-[#6B6052] hover:text-[#1F1B16]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {([1, 2, 3] as DungeonStage[]).map((stage) => (
                    <div key={stage} className="space-y-1.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B6052]">
                        {STAGE_LABELS[stage]}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {biomesByStage[stage].map((biome) => {
                          const active =
                            !enemyQuery.trim() && selectedBiome.backdropStyle === biome.backdropStyle;
                          return (
                            <button
                              key={biome.id}
                              type="button"
                              aria-pressed={active}
                              data-active={active ? 'true' : undefined}
                              onClick={() => {
                                setEnemyQuery('');
                                setSelectedBiomeStyle(biome.backdropStyle);
                              }}
                              className={`inline-flex cursor-pointer items-center gap-1 border px-2 py-1 text-xs font-semibold transition ${
                                active
                                  ? 'border-[#1E6B52] bg-[#1E6B52] text-[#FAF6EE]'
                                  : 'border-[#D8CEBC] bg-[#F8F3E8] text-[#5C5346] hover:border-[#1E6B52] hover:text-[#1F1B16]'
                              }`}
                            >
                              <PixelUiIcon name={BIOME_ICON_MAP[biome.backdropStyle]} size={13} />
                              <span>{biome.name}</span>
                              {biome.isSecret && (
                                <span
                                  className={`border px-1 text-[11px] font-semibold leading-none ${
                                    active
                                      ? 'border-[#FAF6EE]/40 bg-black/15 text-[#FAF6EE]'
                                      : 'border-[#5B3A6E]/40 bg-[#F4EEF7] text-[#5B3A6E]'
                                  }`}
                                >
                                  隐藏
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Selected Biome Hero Banner */}
                {!enemyQuery.trim() ? (
                  <div className="border border-[#D8CEBC] bg-[#F1EADC] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <div
                            className="flex h-10 w-10 shrink-0 items-center justify-center border border-[#C8BEA9] bg-[#FFFDF8]"
                            style={{ borderLeftWidth: '4px', borderLeftColor: selectedBiome.palette.midAccent }}
                          >
                            <PixelUiIcon
                              name={BIOME_ICON_MAP[selectedBiome.backdropStyle]}
                              size={22}
                            />
                          </div>
                          <h3 className="text-base font-semibold text-[#1F1B16]">{selectedBiome.name}</h3>
                          <span className="text-xs font-medium text-[#6B6052]">
                            {selectedBiome.enName}
                          </span>
                          <span className="border border-[#D8CEBC] bg-[#FFFDF8] px-2 py-0.5 text-[11px] font-semibold text-[#5C5346]">
                            第 {selectedBiome.stage} 大层
                          </span>
                          {selectedBiome.isSecret && (
                            <span className="inline-flex items-center gap-1 border border-[#5B3A6E]/45 bg-[#F4EEF7] px-2 py-0.5 text-[11px] font-semibold text-[#5B3A6E]">
                              <PixelUiIcon name="star" size={11} />
                              <span>隐藏秘境</span>
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-medium text-[#5C5346]">
                          <PixelUiIcon name="crown" size={12} />
                          <span>
                            守关 Boss：
                            {selectedBiome.bossPool
                              .map((b) => `${stripOsEmojis(b.name)}（${b.subtitle}）`)
                              .join(' / ')}
                          </span>
                        </p>
                      </div>
                      <div className="border border-[#1E6B52]/40 bg-[#EAF4EF] px-2.5 py-1 text-xs font-semibold text-[#1E6B52]">
                        原生怪物：{displayedEnemies.length} 种
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between border border-[#1E6B52]/40 bg-[#EAF4EF] px-4 py-2 text-xs font-semibold text-[#1E6B52]">
                    <span>
                      全生态检索 “{enemyQuery.trim()}” — 共找到 {displayedEnemies.length} 种魔物
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEnemyQuery('');
                        focusSearchInputOrActiveTab(enemySearchInputRef.current);
                      }}
                      className="cursor-pointer border border-[#1E6B52] bg-[#FFFDF8] px-2.5 py-1 text-xs font-semibold text-[#1E6B52] hover:bg-[#1E6B52] hover:text-[#FAF6EE]"
                    >
                      返回单生态视图
                    </button>
                  </div>
                )}

                {/* Enemy Grid */}
                {displayedEnemies.length === 0 ? (
                  <div className="flex flex-col items-center justify-center border border-dashed border-[#C8BEA9] bg-[#FFFDF8] py-14 text-center">
                    <p className="text-sm font-semibold text-[#1F1B16]">未找到匹配的生态怪物</p>
                    <p className="mt-1 text-xs text-[#6B6052]">可尝试搜索怪物名、技能名或生态名称</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 [[data-px-fullscreen=true]_&]:xl:grid-cols-4">
                    {displayedEnemies.map((enemy) => (
                      <EnemyCodexCard
                        key={enemy.id}
                        enemy={enemy}
                        biome={biomeByStyle[enemy.biome] ?? selectedBiome}
                        showBiomeBadge={Boolean(enemyQuery.trim())}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ---------------- TAB 3: RELICS & LIVE DISCOVERY TRACKER ---------------- */}
            {activeTab === 'relics' && (
              <div
                id="codex-panel-relics"
                role="tabpanel"
                aria-labelledby="codex-tab-relics"
                className="space-y-3 max-sm:space-y-2 [@media(max-height:480px)]:space-y-2"
              >
                {/* Compact Mobile / Short-Viewport Filter Toggle */}
                <div className="flex items-center justify-between gap-2 border border-[#D8CEBC] bg-[#FFFDF8] px-2.5 py-1 sm:hidden [@media(max-height:480px)]:!flex">
                  <span className="truncate text-[11px] font-medium text-[#5C5346]">
                    圣物收录 {discoveryStats.discovered}/{discoveryStats.total} · 显示{' '}
                    <span className="font-mono font-semibold text-[#8C5A14]">
                      {filteredRelics.length}
                    </span>
                  </span>
                  <button
                    type="button"
                    aria-expanded={mobileFiltersOpen}
                    onClick={() => setMobileFiltersOpen((v) => !v)}
                    className="shrink-0 cursor-pointer border border-[#8C5A14] bg-[#F8F3E8] px-2 py-0.5 text-[11px] font-semibold text-[#5C3D12] hover:bg-[#FBF3E2]"
                  >
                    {mobileFiltersOpen ? '收起筛选' : '展开筛选'}
                  </button>
                </div>

                <div
                  className={
                    mobileFiltersOpen
                      ? 'space-y-3'
                      : 'hidden space-y-3 sm:block [@media(max-height:480px)]:hidden'
                  }
                >
                {/* Discovery Progress + Active Run Synergy Overview */}
                <div className="space-y-2.5 border border-[#D8CEBC] bg-[#FFFDF8] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <PixelUiIcon name="crown" size={16} />
                      <h3 className="text-xs font-semibold text-[#1F1B16] sm:text-sm">
                        圣物收集进度与当前构筑
                      </h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                      {ownedRelics.length > 0 && (
                        <span className="inline-flex items-center gap-1 border border-[#1E6B52]/45 bg-[#EAF4EF] px-2 py-0.5 text-[#1E6B52]">
                          <PixelUiIcon name="check" size={11} />
                          <span>
                            局内持有 {ownedRelics.length}/{discoveryStats.total}
                          </span>
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveTab('synergies')}
                        className="inline-flex cursor-pointer items-center gap-1 border border-[#D8CEBC] bg-[#F8F3E8] px-2.5 py-1 text-[11px] font-semibold text-[#5C5346] hover:border-[#8C5A14] hover:text-[#1F1B16]"
                      >
                        <PixelUiIcon name="star" size={12} />
                        <span>查看流派羁绊配方</span>
                      </button>
                    </div>
                  </div>

                  {/* Live Discovery Progress Bar */}
                  <RelicDiscoveryProgressBar stats={discoveryStats} />

                  {/* Active In-Run Resonances & Stat Pills */}
                  {activeSynergy ? (
                    <div className="space-y-2 border-t border-[#DFD6C5] pt-2">
                      {activeResonances.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="font-semibold text-[#8C5A14]">✦ 局内流派共鸣：</span>
                          {activeResonances.map((res) => (
                            <button
                              key={res.id}
                              type="button"
                              onClick={() => {
                                setSynergyFilter('all');
                                setSynergyQuery(res.meta.name);
                                setActiveTab('synergies');
                              }}
                              className={`inline-flex cursor-pointer items-center gap-1 border px-2 py-0.5 font-semibold transition ${
                                res.activeTier > 0
                                  ? 'border-[#1E6B52] bg-[#EAF4EF] text-[#1E6B52]'
                                  : 'border-[#D8CEBC] bg-[#F1EADC] text-[#5C5346]'
                              }`}
                            >
                              <span>{res.meta.name}</span>
                              <span className="font-mono text-[11px]">
                                {res.count}/4
                                {res.activeTier > 0 ? ` · ${res.activeTier}件激活` : ''}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-1.5 text-xs">
                        <SynergyPill
                          label="伤害倍率"
                          value={`×${activeSynergy.dmgMult.toFixed(2)}`}
                          highlight={activeSynergy.dmgMult > 1}
                        />
                        <SynergyPill
                          label="暴击加成"
                          value={`+${Math.round(activeSynergy.critBonus * 100)}%`}
                          highlight={activeSynergy.critBonus > 0}
                        />
                        <SynergyPill
                          label="移速倍率"
                          value={`×${activeSynergy.speedMult.toFixed(2)}`}
                          highlight={activeSynergy.speedMult > 1}
                        />
                        <SynergyPill
                          label="冲刺冷却"
                          value={`×${activeSynergy.dashCdMult.toFixed(2)}`}
                          highlight={activeSynergy.dashCdMult < 1}
                        />
                        <SynergyPill
                          label="生命上限"
                          value={`${activeSynergy.extraMaxHp >= 0 ? '+' : ''}${activeSynergy.extraMaxHp}`}
                          highlight={activeSynergy.extraMaxHp !== 0}
                        />
                        <SynergyPill
                          label="额外召唤栏"
                          value={`+${activeSynergy.extraSummonSlots}`}
                          highlight={activeSynergy.extraSummonSlots > 0}
                        />
                        <SynergyPill
                          label="金币倍率"
                          value={`×${activeSynergy.goldMult.toFixed(2)}`}
                          highlight={activeSynergy.goldMult > 1}
                        />
                        {activeSynergy.hasPhoenix && (
                          <SynergyPill label="特殊" value="凤凰涅槃" icon="firework" highlight />
                        )}
                        {activeSynergy.hasThunderCrit && (
                          <SynergyPill label="特殊" value="暴击落雷" icon="sparkle" highlight />
                        )}
                        {activeSynergy.hasFrostHit && (
                          <SynergyPill label="特殊" value="霜缓命中" icon="winter" highlight />
                        )}
                        {activeSynergy.hasDashBomb && (
                          <SynergyPill label="特殊" value="疾影爆弹" icon="warning" highlight />
                        )}
                        {activeSynergy.hasSecretCompass && (
                          <SynergyPill label="特殊" value="秘境罗盘" icon="compass" highlight />
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] font-medium text-[#6B6052]">
                      ◆ 探索宝箱房、击败精英与大层 Boss 可三选一获取圣物；凑齐同流派 2 件 / 4 件自动激活高阶共鸣。
                    </p>
                  )}
                </div>

                {/* Compact Rarity Filter Pills + Synergy Filter + Instant Search */}
                <div className="space-y-2 border border-[#D8CEBC] bg-[#FFFDF8] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {/* Rarity Filter Pills */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {RELIC_RARITY_FILTERS.map((f) => {
                        const active = relicRarityFilter === f.id;
                        const dotHex = f.id === 'all' ? '#8C5A14' : PAPER_RELIC_RARITY[f.id].inkHex;
                        const bucket = f.id === 'all' ? null : discoveryStats.byRarity[f.id];
                        const countText = bucket
                          ? `${bucket.discovered}/${bucket.total}`
                          : `${discoveryStats.discovered}/${discoveryStats.total}`;
                        return (
                          <button
                            key={f.id}
                            type="button"
                            aria-pressed={active}
                            data-active={active ? 'true' : undefined}
                            onClick={() => setRelicRarityFilter(f.id)}
                            className={`inline-flex cursor-pointer items-center gap-1 border px-2.5 py-1 text-xs font-semibold transition ${
                              active
                                ? 'border-[#8C5A14] bg-[#8C5A14] text-[#FAF6EE]'
                                : 'border-[#D8CEBC] bg-[#F8F3E8] text-[#5C5346] hover:border-[#8C5A14] hover:text-[#1F1B16]'
                            }`}
                          >
                            <span
                              className="h-2 w-2 border border-black/25"
                              style={{ backgroundColor: active ? '#FAF6EE' : dotHex }}
                            />
                            <span>{f.label}</span>
                            <span className="font-mono text-[11px] opacity-80">({countText})</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Instant Search Input */}
                    <div className="relative min-w-[210px] flex-1 sm:max-w-xs">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B6052]" />
                      <input
                        ref={relicSearchInputRef}
                        type="text"
                        value={relicQuery}
                        onChange={(e) => setRelicQuery(e.target.value)}
                        onKeyDown={handleSearchInputKeyDown}
                        aria-label="搜索遗物图鉴"
                        placeholder="搜索遗物名 / 效果 / 流派羁绊..."
                        className="w-full border border-[#C8BEA9] bg-[#F8F3E8] py-1.5 pl-8 pr-8 text-xs font-medium text-[#1F1B16] placeholder-[#8C7F6D] focus:border-[#1E6B52] focus:bg-[#FFFDF8] focus:outline-none"
                      />
                      {relicQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            setRelicQuery('');
                            focusSearchInputOrActiveTab(relicSearchInputRef.current);
                          }}
                          aria-label="清空遗物搜索"
                          className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-[#6B6052] hover:text-[#1F1B16]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Synergy Filter Row + Matched Counter */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DFD6C5] pt-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        aria-pressed={relicSynergyFilter === 'all'}
                        data-active={relicSynergyFilter === 'all' ? 'true' : undefined}
                        onClick={() => setRelicSynergyFilter('all')}
                        className={`cursor-pointer border px-2.5 py-1 text-[11px] font-semibold transition ${
                          relicSynergyFilter === 'all'
                            ? 'border-[#1E6B52] bg-[#1E6B52] text-[#FAF6EE]'
                            : 'border-[#D8CEBC] bg-[#F8F3E8] text-[#5C5346] hover:border-[#1E6B52] hover:text-[#1F1B16]'
                        }`}
                      >
                        全流派
                      </button>
                      {DUNGEON_BUILD_SYNERGIES.map((syn) => {
                        const active = relicSynergyFilter === syn.id;
                        return (
                          <button
                            key={syn.id}
                            type="button"
                            aria-pressed={active}
                            data-active={active ? 'true' : undefined}
                            onClick={() => setRelicSynergyFilter(syn.id)}
                            className={`inline-flex cursor-pointer items-center gap-1 border px-2.5 py-1 text-[11px] font-semibold transition ${
                              active
                                ? 'border-[#1E6B52] bg-[#1E6B52] text-[#FAF6EE]'
                                : 'border-[#D8CEBC] bg-[#F8F3E8] text-[#5C5346] hover:border-[#1E6B52] hover:text-[#1F1B16]'
                            }`}
                          >
                            <PixelUiIcon name={syn.icon} size={12} />
                            <span>{syn.shortName}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="text-[11px] font-medium text-[#6B6052]">
                      显示{' '}
                      <span className="font-mono font-semibold text-[#8C5A14]">
                        {filteredRelics.length}
                      </span>{' '}
                      / {DUNGEON_RELICS.length} 件圣物
                    </div>
                  </div>
                </div>
                </div>

                {/* Relic Grid */}
                {filteredRelics.length === 0 ? (
                  <div className="flex flex-col items-center justify-center border border-dashed border-[#C8BEA9] bg-[#FFFDF8] py-12 text-center">
                    <div className="mb-2 opacity-80">
                      <PixelUiIcon name="sparkle" size={26} />
                    </div>
                    <p className="text-sm font-semibold text-[#1F1B16]">未找到符合条件的圣物</p>
                    <p className="mt-1 text-xs text-[#6B6052]">
                      试试切换品质、流派筛选或清空搜索关键词
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setRelicRarityFilter('all');
                        setRelicSynergyFilter('all');
                        setRelicQuery('');
                        focusSearchInputOrActiveTab(relicSearchInputRef.current);
                      }}
                      className="mt-3 cursor-pointer border border-[#1E6B52] bg-[#1E6B52] px-4 py-1.5 text-xs font-semibold text-[#FAF6EE] hover:bg-[#175540]"
                    >
                      重置圣物筛选
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 [[data-px-fullscreen=true]_&]:xl:grid-cols-4">
                    {filteredRelics.map((relic) => {
                      const meta = RELIC_RARITY_META[relic.rarity];
                      const paperMeta = PAPER_RELIC_RARITY[relic.rarity];
                      const synMeta = RELIC_SYNERGY_META[relic.synergy];
                      const isOwned = ownedSet.has(relic.id);
                      const isDiscovered = discoveredSet.has(relic.id);

                      return (
                        <div
                          key={relic.id}
                          className={`relative flex flex-col justify-between border bg-[#FFFDF8] p-3 transition ${
                            isOwned
                              ? 'border-[#1E6B52] ring-1 ring-[#1E6B52]'
                              : isDiscovered
                                ? 'border-[#D8CEBC]'
                                : 'border-[#DFD6C5] bg-[#F5EFE2]/80 opacity-85'
                          }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-2.5">
                                <div
                                  className="relative flex h-10 w-10 shrink-0 items-center justify-center border bg-[#F1EADC]"
                                  style={{
                                    borderColor: isDiscovered ? paperMeta.borderHex : '#C8BEA9',
                                  }}
                                >
                                  <span className={isDiscovered ? '' : 'opacity-45 grayscale'}>
                                    <PixelUiIcon name={RELIC_ICON_MAP[relic.id]} size={22} />
                                  </span>
                                  {!isDiscovered && (
                                    <span className="absolute -bottom-1 -right-1 border border-[#C8BEA9] bg-[#FFFDF8] p-0.5">
                                      <PixelUiIcon name="lock" size={9} />
                                    </span>
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <h4 className="truncate text-sm font-semibold text-[#1F1B16]">
                                    {relic.name}
                                  </h4>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-1">
                                    <span
                                      className={`inline-block border px-1.5 py-0.5 text-[11px] font-semibold leading-none ${paperMeta.badgeClass}`}
                                    >
                                      {meta.label}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSynergyFilter('all');
                                        setSynergyQuery(synMeta.name);
                                        setActiveTab('synergies');
                                      }}
                                      title={`查看「${synMeta.name}」流派羁绊配方`}
                                      className="inline-flex cursor-pointer items-center gap-0.5 border border-[#5B3A6E]/40 bg-[#F4EEF7] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-[#5B3A6E] transition hover:border-[#5B3A6E]"
                                    >
                                      <span>◆ {synMeta.shortName}</span>
                                    </button>
                                  </div>
                                </div>
                              </div>

                              <div className="flex shrink-0 flex-col items-end gap-1">
                                {isOwned ? (
                                  <span className="inline-flex items-center gap-1 border border-[#1E6B52] bg-[#EAF4EF] px-1.5 py-0.5 text-[11px] font-semibold text-[#1E6B52]">
                                    <PixelUiIcon name="check" size={11} />
                                    <span>已持有</span>
                                  </span>
                                ) : isDiscovered ? (
                                  <span className="inline-flex items-center gap-1 border border-[#8C5A14]/45 bg-[#FBF3E2] px-1.5 py-0.5 text-[11px] font-semibold text-[#8C5A14]">
                                    <span>★ 已收录</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 border border-[#C8BEA9] bg-[#F1EADC] px-1.5 py-0.5 text-[11px] font-medium text-[#6B6052]">
                                    <PixelUiIcon name="lock" size={10} />
                                    <span>未收录</span>
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="mt-2 border border-[#DFD6C5] bg-[#F8F3E8] px-2.5 py-1.5 text-xs font-semibold text-[#8C5A14]">
                              <PixelUiIcon name="sparkle" size={12} className="mr-1" />
                              {relic.shortStat}
                            </div>

                            <p className="mt-1.5 text-xs leading-relaxed text-[#5C5346]">
                              {relic.desc}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ---------------- TAB 4: BUILD SYNERGIES CODEX ---------------- */}
            {activeTab === 'synergies' && (
              <div
                id="codex-panel-synergies"
                role="tabpanel"
                aria-labelledby="codex-tab-synergies"
                className="space-y-3 max-sm:space-y-2 [@media(max-height:480px)]:space-y-2"
              >
                {/* Compact Mobile / Short-Viewport Filter Toggle */}
                <div className="flex items-center justify-between gap-2 border border-[#D8CEBC] bg-[#FFFDF8] px-2.5 py-1 sm:hidden [@media(max-height:480px)]:!flex">
                  <span className="truncate text-[11px] font-medium text-[#5C5346]">
                    流派羁绊 · 显示{' '}
                    <span className="font-mono font-semibold text-[#8C5A14]">
                      {filteredSynergyEntries.length}
                    </span>
                    /{DUNGEON_BUILD_SYNERGIES.length}
                  </span>
                  <button
                    type="button"
                    aria-expanded={mobileFiltersOpen}
                    onClick={() => setMobileFiltersOpen((v) => !v)}
                    className="shrink-0 cursor-pointer border border-[#8C5A14] bg-[#F8F3E8] px-2 py-0.5 text-[11px] font-semibold text-[#5C3D12] hover:bg-[#FBF3E2]"
                  >
                    {mobileFiltersOpen ? '收起筛选' : '展开筛选'}
                  </button>
                </div>

                {/* Top Filter, Live Discovery Bar & Search */}
                <div
                  className={`${
                    mobileFiltersOpen ? 'block' : 'hidden sm:block [@media(max-height:480px)]:hidden'
                  } space-y-2.5 border border-[#D8CEBC] bg-[#FFFDF8] p-3.5`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <PixelUiIcon name="star" size={16} />
                      <h3 className="text-xs font-semibold text-[#1F1B16] sm:text-sm">
                        流派羁绊配方图鉴（2 件激活 · 4 件满阶质变）
                      </h3>
                    </div>

                    <div className="relative min-w-[210px] flex-1 sm:max-w-xs">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B6052]" />
                      <input
                        ref={synergySearchInputRef}
                        type="text"
                        value={synergyQuery}
                        onChange={(e) => setSynergyQuery(e.target.value)}
                        onKeyDown={handleSearchInputKeyDown}
                        aria-label="搜索流派羁绊图鉴"
                        placeholder="搜索流派羁绊 / 遗物配方 / 职业..."
                        className="w-full border border-[#C8BEA9] bg-[#F8F3E8] py-1.5 pl-8 pr-8 text-xs font-medium text-[#1F1B16] placeholder-[#8C7F6D] focus:border-[#1E6B52] focus:bg-[#FFFDF8] focus:outline-none"
                      />
                      {synergyQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            setSynergyQuery('');
                            focusSearchInputOrActiveTab(synergySearchInputRef.current);
                          }}
                          aria-label="清空流派搜索"
                          className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-[#6B6052] hover:text-[#1F1B16]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Live Discovery Progress Bar */}
                  <RelicDiscoveryProgressBar stats={discoveryStats} compact />

                  {/* Filter Pills + Legend */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DFD6C5] pt-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        aria-pressed={synergyFilter === 'all'}
                        data-active={synergyFilter === 'all' ? 'true' : undefined}
                        onClick={() => setSynergyFilter('all')}
                        className={`inline-flex cursor-pointer items-center gap-1 border px-2.5 py-1 text-xs font-semibold transition ${
                          synergyFilter === 'all'
                            ? 'border-[#1E6B52] bg-[#1E6B52] text-[#FAF6EE]'
                            : 'border-[#D8CEBC] bg-[#F8F3E8] text-[#5C5346] hover:border-[#1E6B52] hover:text-[#1F1B16]'
                        }`}
                      >
                        <PixelUiIcon name="star" size={12} />
                        <span>全部流派</span>
                        <span className="font-mono text-[11px] opacity-80">({synergyCounts.all})</span>
                      </button>
                      <button
                        type="button"
                        aria-pressed={synergyFilter === 'craftable'}
                        data-active={synergyFilter === 'craftable' ? 'true' : undefined}
                        onClick={() => setSynergyFilter('craftable')}
                        className={`inline-flex cursor-pointer items-center gap-1 border px-2.5 py-1 text-xs font-semibold transition ${
                          synergyFilter === 'craftable'
                            ? 'border-[#8C5A14] bg-[#8C5A14] text-[#FAF6EE]'
                            : 'border-[#D8CEBC] bg-[#F8F3E8] text-[#5C5346] hover:border-[#8C5A14] hover:text-[#1F1B16]'
                        }`}
                      >
                        <PixelUiIcon name="trophy" size={12} />
                        <span>已解锁≥2件</span>
                        <span className="font-mono text-[11px] opacity-80">
                          ({synergyCounts.craftable})
                        </span>
                      </button>
                      {ownedRelics.length > 0 && (
                        <button
                          type="button"
                          aria-pressed={synergyFilter === 'active'}
                          data-active={synergyFilter === 'active' ? 'true' : undefined}
                          onClick={() => setSynergyFilter('active')}
                          className={`inline-flex cursor-pointer items-center gap-1 border px-2.5 py-1 text-xs font-semibold transition ${
                            synergyFilter === 'active'
                              ? 'border-[#1E6B52] bg-[#1E6B52] text-[#FAF6EE]'
                              : 'border-[#D8CEBC] bg-[#F8F3E8] text-[#5C5346] hover:border-[#1E6B52] hover:text-[#1F1B16]'
                          }`}
                        >
                          <PixelUiIcon name="check" size={12} />
                          <span>局内已激活</span>
                          <span className="font-mono text-[11px] opacity-80">
                            ({synergyCounts.active})
                          </span>
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-[#5C5346]">
                      <span className="inline-flex items-center gap-1 text-[#1E6B52]">
                        <span>■</span>
                        <span>绿框：局内持有</span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#8C5A14]">
                        <span>★</span>
                        <span>金框：图鉴已收录</span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#6B6052]">
                        <PixelUiIcon name="lock" size={10} />
                        <span>浅灰：未收录</span>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Build Synergy Recipe Cards */}
                {filteredSynergyEntries.length === 0 ? (
                  <div className="flex flex-col items-center justify-center border border-dashed border-[#C8BEA9] bg-[#FFFDF8] py-12 text-center">
                    <div className="mb-2 opacity-80">
                      <PixelUiIcon name="star" size={26} />
                    </div>
                    <p className="text-sm font-semibold text-[#1F1B16]">未找到匹配的流派羁绊</p>
                    <p className="mt-1 text-xs text-[#6B6052]">
                      试试切换筛选条件或清空关键词
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSynergyFilter('all');
                        setSynergyQuery('');
                        focusSearchInputOrActiveTab(synergySearchInputRef.current);
                      }}
                      className="mt-3 cursor-pointer border border-[#1E6B52] bg-[#1E6B52] px-4 py-1.5 text-xs font-semibold text-[#FAF6EE] hover:bg-[#175540]"
                    >
                      显示全部流派
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 [[data-px-fullscreen=true]_&]:gap-4">
                    {filteredSynergyEntries.map((entry) => (
                      <SynergyCodexCard
                        key={entry.synergy.id}
                        synergy={entry.synergy}
                        relics={entry.relics}
                        discoveredSet={discoveredSet}
                        ownedSet={ownedSet}
                        discoveredCount={entry.discoveredCount}
                        ownedCount={entry.ownedCount}
                        activeTier={entry.activeTier}
                        pairDiscovered={entry.pairDiscovered}
                        onInspectRelic={(relicName) => {
                          setRelicRarityFilter('all');
                          setRelicSynergyFilter('all');
                          setRelicQuery(relicName);
                          setActiveTab('relics');
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
            </div>
          </div>

          {/* ======================== Fixed Bottom Legend / Footer Hint ======================== */}
          <div className="hidden shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-[#DFD6C5] bg-[#F1EADC] px-3 py-1.5 text-[11px] font-medium text-[#5C5346] sm:flex sm:px-4 [@media(max-height:480px)]:hidden">
            <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span>全职业：</span>
              {FURRY_CLASSES.map((c, idx) => (
                <span key={c.id} className="inline-flex items-center gap-1 whitespace-nowrap">
                  {idx > 0 && <span className="opacity-50">·</span>}
                  <PixelUiIcon name={CLASS_NAME_MAP[c.id].icon} size={12} />
                  <span>{c.name}</span>
                </span>
              ))}
            </span>
            <span className="shrink-0 whitespace-nowrap font-semibold text-[#1F1B16]">《福瑞的地牢冒险》 · 古籍图鉴</span>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return modalContent;
  return createPortal(modalContent, document.body);
}

// ============================================================================
// Sub-Components
// ============================================================================

interface BossCodexCardProps {
  index: number;
  biome: BiomeDef;
  script: BiomeBossAIScript;
  record?: HallOfGodsBossRecord;
  medal: HallOfGodsMedal;
  tip: string;
  p1Moves: string[];
  p2Moves: string[];
  p3Moves: string[];
  cleanBosses: Array<BiomeDef['bossPool'][number] & { cleanName: string }>;
}

function BossCodexCard({
  index,
  biome,
  script,
  record,
  medal,
  tip,
  p1Moves,
  p2Moves,
  p3Moves,
  cleanBosses,
}: BossCodexCardProps) {
  const medalMeta = MEDAL_META[medal];
  const moveMeta = BOSS_MOVEMENT_META[script.movementMode];
  const clears = record?.clears ?? 0;
  const attempts = record?.attempts ?? 0;
  const bestTimeMs = record?.bestTimeMs ?? null;
  const bestBindings = record?.bestBindingsCount ?? 0;

  return (
    <div
      className="flex flex-col justify-between overflow-hidden border bg-[#FFFDF8] transition hover:border-[#8C5A14]"
      style={{
        borderColor: medal === 'none' ? '#D8CEBC' : medalMeta.borderHex,
      }}
    >
      <div>
        {/* Biome Header Strip */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DFD6C5] bg-[#F1EADC] px-3 py-2"
          style={{
            borderLeftWidth: '4px',
            borderLeftColor: biome.palette.midAccent,
          }}
        >
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#C8BEA9] bg-[#FFFDF8]">
              <PixelUiIcon name={BIOME_ICON_MAP[biome.backdropStyle]} size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[11px] font-semibold text-[#6B6052]">
                  #{String(index).padStart(2, '0')}
                </span>
                <h4 className="truncate text-sm font-semibold text-[#1F1B16]">{biome.name}</h4>
                <span className="border border-[#D8CEBC] bg-[#FFFDF8] px-1.5 py-0.5 text-[11px] font-medium leading-none text-[#5C5346]">
                  第 {biome.stage} 大层
                </span>
                {biome.isSecret && (
                  <span className="inline-flex items-center gap-0.5 border border-[#5B3A6E]/45 bg-[#F4EEF7] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-[#5B3A6E]">
                    <PixelUiIcon name="star" size={10} />
                    <span>隐藏</span>
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-[#8C5A14]">
                <PixelUiIcon name="sparkle" size={11} />
                <span>{script.combatBadge}</span>
              </div>
            </div>
          </div>

          {/* Hall of Gods Highest Medal Badge + 3-tier pips */}
          <div className="flex shrink-0 flex-col items-end gap-1">
            <span
              className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[11px] font-semibold ${medalMeta.badgeClass}`}
            >
              <PixelUiIcon name={medalMeta.icon} size={12} />
              <span>{medalMeta.shortLabel}</span>
            </span>
            <div className="flex items-center gap-1 text-[11px] font-semibold leading-none">
              <span
                className={`border px-1 py-0.5 ${
                  record?.attuned
                    ? 'border-[#1E6B52]/50 bg-[#EAF4EF] text-[#1E6B52]'
                    : 'border-[#D8CEBC] bg-[#FFFDF8] text-[#6B6052]'
                }`}
              >
                调
              </span>
              <span
                className={`border px-1 py-0.5 ${
                  record?.ascended
                    ? 'border-[#2C4E73]/50 bg-[#EDF3F9] text-[#2C4E73]'
                    : 'border-[#D8CEBC] bg-[#FFFDF8] text-[#6B6052]'
                }`}
              >
                升
              </span>
              <span
                className={`border px-1 py-0.5 ${
                  record?.radiant
                    ? 'border-[#8C5A14] bg-[#F6E6C4] text-[#8C5A14]'
                    : 'border-[#D8CEBC] bg-[#FFFDF8] text-[#6B6052]'
                }`}
              >
                辉
              </span>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="space-y-2.5 p-3">
          {/* Boss Pool Roster */}
          <div className="space-y-1">
            {cleanBosses.map((boss) => {
              const archMeta = BOSS_ARCHETYPE_META[boss.archetype];
              return (
                <div
                  key={boss.id}
                  className="flex flex-wrap items-center justify-between gap-1.5 border border-[#DFD6C5] bg-[#F8F3E8] px-2 py-1"
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 border border-[#1F1B16]/40"
                      style={{ backgroundColor: boss.primaryColor }}
                    />
                    <span className="truncate text-xs font-semibold text-[#1F1B16]">
                      {boss.cleanName}
                    </span>
                    <span className="truncate text-[11px] text-[#6B6052]">
                      {boss.subtitle}
                    </span>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 border px-1.5 py-0.5 text-[11px] font-semibold leading-none ${archMeta.badgeClass}`}
                  >
                    <PixelUiIcon name={archMeta.icon} size={10} />
                    <span>{archMeta.label}</span>
                  </span>
                </div>
              );
            })}
          </div>

          {/* Combat Spec Strip */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1 border border-[#D8CEBC] bg-[#F1EADC] px-1.5 py-0.5 text-[#5C5346]">
              <PixelUiIcon name={moveMeta.icon} size={11} />
              <span>{moveMeta.label}</span>
            </span>
            <span className="border border-[#1E6B52]/35 bg-[#EAF4EF] px-1.5 py-0.5 font-mono text-[#1E6B52]">
              血量 ×{script.hpMult.toFixed(2)}
            </span>
            <span className="border border-[#2C4E73]/35 bg-[#EDF3F9] px-1.5 py-0.5 font-mono text-[#2C4E73]">
              节奏 ×{script.tempoMult.toFixed(2)}
            </span>
            {script.shieldCoreCount > 0 && (
              <span className="inline-flex items-center gap-1 border border-[#5B3A6E]/40 bg-[#F4EEF7] px-1.5 py-0.5 text-[#5B3A6E]">
                <PixelUiIcon name="shield" size={11} />
                <span>护盾星核 ×{script.shieldCoreCount}</span>
              </span>
            )}
          </div>

          {/* P1 / P2 / P3 Signature Skill Cycles */}
          <div className="space-y-1.5 border border-[#DFD6C5] bg-[#F8F3E8] p-2 text-[11px]">
            <BossPhaseRow phase="P1" labelClass="bg-[#EAF4EF] text-[#1E6B52] border-[#1E6B52]/40" moves={p1Moves} />
            <BossPhaseRow phase="P2" labelClass="bg-[#FBF3E2] text-[#8C5A14] border-[#8C5A14]/45" moves={p2Moves} />
            <BossPhaseRow phase="P3" labelClass="bg-[#FCEEEE] text-[#B83B3B] border-[#B83B3B]/45" moves={p3Moves} />
          </div>

          {/* Counterplay Tactical Tip */}
          <div className="border border-[#8C5A14]/40 bg-[#FBF3E2] px-2.5 py-2">
            <div className="flex items-center gap-1 text-[11px] font-semibold text-[#8C5A14]">
              <PixelUiIcon name="guide" size={12} />
              <span>破解攻略</span>
            </div>
            <p className="mt-0.5 text-[11px] leading-relaxed text-[#3D3122]">{tip}</p>
          </div>
        </div>
      </div>

      {/* Personal Record Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DFD6C5] bg-[#F1EADC] px-3 py-1.5 text-[11px] font-medium text-[#5C5346]">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1">
            <PixelUiIcon name="sword" size={11} />
            <span>
              击败 <span className="font-mono font-semibold text-[#1E6B52]">{clears}</span> / 挑战{' '}
              <span className="font-mono font-semibold text-[#1F1B16]">{attempts}</span>
            </span>
          </span>
          <span className="inline-flex items-center gap-1">
            <PixelUiIcon name="clock" size={11} />
            <span>
              最快{' '}
              <span className="font-mono font-semibold text-[#2C4E73]">
                {bestTimeMs !== null ? formatBossTimeMs(bestTimeMs) : '--'}
              </span>
            </span>
          </span>
        </div>

        {bestBindings > 0 ? (
          <span className="inline-flex items-center gap-1 border border-[#B83B3B]/45 bg-[#FCEEEE] px-1.5 py-0.5 font-semibold text-[#B83B3B]">
            <PixelUiIcon name="warning" size={10} />
            <span>最高 {bestBindings} 束缚</span>
          </span>
        ) : (
          <span className="text-[11px] text-[#6B6052]">众神殿堂可随时单挑练招</span>
        )}
      </div>
    </div>
  );
}

function BossPhaseRow({
  phase,
  labelClass,
  moves,
}: {
  phase: 'P1' | 'P2' | 'P3';
  labelClass: string;
  moves: string[];
}) {
  return (
    <div className="flex items-start gap-1.5">
      <span
        className={`mt-0.5 shrink-0 border px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none ${labelClass}`}
      >
        {phase}
      </span>
      <div className="flex flex-wrap gap-1">
        {moves.map((move) => (
          <span
            key={move}
            className="border border-[#DFD6C5] bg-[#FFFDF8] px-1.5 py-0.5 text-[11px] font-medium text-[#1F1B16]"
          >
            {move}
          </span>
        ))}
      </div>
    </div>
  );
}

function WeaponCodexCard({
  weapon,
  insight: providedInsight,
  clearUses = 0,
}: {
  weapon: FurryWeaponDef;
  insight?: WeaponCodexInsight;
  clearUses?: number;
}) {
  const rarityMeta = RARITY_META[weapon.rarity];
  const paperRar = PAPER_WEAPON_RARITY[weapon.rarity];
  const classMeta = CLASS_NAME_MAP[weapon.classId];
  const insight = providedInsight ?? computeWeaponCodexInsight(weapon);
  const effectiveRange =
    weapon.classId === 'warrior' && weapon.attackStyle === 'melee'
      ? Math.round(weapon.range * getWarriorRarityRangeMult(weapon.rarity))
      : weapon.range;
  const cdSec = (weapon.cooldown / 1000).toFixed(2);
  const dpsText =
    insight.estimatedDps >= 100
      ? String(Math.round(insight.estimatedDps))
      : insight.estimatedDps.toFixed(1);

  return (
    <div
      className={`flex flex-col justify-between border bg-[#FFFDF8] p-3 transition hover:border-[#8C5A14] ${paperRar.borderClass}`}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center border bg-[#F1EADC]"
              style={{ borderColor: paperRar.dotHex }}
            >
              <PixelUiIcon name={resolveWeaponIcon(weapon)} size={22} />
            </div>
            <div className="min-w-0">
              <h4 className="truncate text-sm font-semibold text-[#1F1B16]">{weapon.name}</h4>
              <div className="truncate text-[11px] text-[#6B6052]">
                {weapon.enName}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-end gap-1">
            <span
              className={`border px-1.5 py-0.5 text-[11px] font-semibold leading-none ${paperRar.badgeClass}`}
            >
              {rarityMeta.label}
            </span>
            <span
              className={`inline-flex items-center gap-1 border px-1.5 py-0.5 text-[11px] font-medium leading-none ${classMeta.badge}`}
            >
              <PixelUiIcon name={classMeta.icon} size={11} />
              <span>{classMeta.short}</span>
            </span>
          </div>
        </div>

        {/* Stats Row */}
        <div className="mt-2 grid grid-cols-3 gap-1.5 text-center text-[11px]">
          <div className="border border-[#DFD6C5] bg-[#F8F3E8] px-1.5 py-1">
            <div className="text-[11px] text-[#6B6052]">伤害</div>
            <div className="font-mono font-semibold tabular-nums text-[#B83B3B]">
              {weapon.damage}
              {weapon.projectileCount && weapon.projectileCount > 1
                ? `×${weapon.projectileCount}`
                : ''}
            </div>
          </div>
          <div className="border border-[#DFD6C5] bg-[#F8F3E8] px-1.5 py-1">
            <div className="text-[11px] text-[#6B6052]">冷却</div>
            <div className="font-mono font-semibold tabular-nums text-[#2C4E73]">{cdSec}s</div>
          </div>
          <div className="border border-[#DFD6C5] bg-[#F8F3E8] px-1.5 py-1">
            <div className="text-[11px] text-[#6B6052]">射程</div>
            <div className="font-mono font-semibold tabular-nums text-[#8C5A14]">
              {effectiveRange}px
            </div>
          </div>
        </div>

        {/* Telemetry Pills: DPS, Range/Speed, Archetype */}
        <div className="mt-2 flex flex-wrap items-center gap-1">
          <span className="inline-flex items-center border border-[#1E6B52]/40 bg-[#EAF4EF] px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none tabular-nums text-[#1E6B52]">
            DPS {dpsText}
          </span>
          <span className="inline-flex items-center border border-[#2C4E73]/35 bg-[#EDF3F9] px-1.5 py-0.5 text-[11px] font-medium leading-none text-[#2C4E73]">
            {insight.rangeTier} · {insight.speedLabel}
          </span>
          {insight.archetypeTags.slice(0, 2).map((tag) => (
            <span
              key={tag}
              className="border border-[#5B3A6E]/35 bg-[#F4EEF7] px-1.5 py-0.5 text-[11px] font-medium leading-none text-[#5B3A6E]"
            >
              {tag}
            </span>
          ))}
        </div>

        {/* Quirk Summary Strip */}
        {insight.quirkSummary && (
          <div className="mt-2 flex items-start gap-1.5 border border-[#8C5A14]/40 bg-[#FBF3E2] px-2 py-1 text-[11px] font-medium leading-snug text-[#8C5A14]">
            <PixelUiIcon name="sparkle" size={11} className="mt-0.5 shrink-0" />
            <span>特质 · {insight.quirkSummary}</span>
          </div>
        )}

        <p className="mt-2 text-xs leading-relaxed text-[#5C5346]">{weapon.desc}</p>
      </div>

      {/* Special tags & Combo badges */}
      <div className="mt-2 flex flex-wrap gap-1">
        {insight.comboMatches.map((combo) => (
          <span
            key={combo.id}
            title={combo.partnerHint}
            className="inline-flex items-center gap-1 border border-[#5B3A6E]/45 bg-[#F4EEF7] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-[#5B3A6E]"
          >
            <PixelUiIcon name="star" size={10} />
            <span>联动: {combo.name}</span>
          </span>
        ))}
        {clearUses > 0 && (
          <span className="inline-flex items-center gap-1 border border-[#8C5A14]/50 bg-[#FBF3E2] px-1.5 py-0.5 text-[11px] font-semibold leading-none tabular-nums text-[#8C5A14]">
            <PixelUiIcon name="trophy" size={10} />
            <span>通关使用 ×{clearUses}</span>
          </span>
        )}
        {weapon.isStarter && (
          <span className="border border-[#D8CEBC] bg-[#F1EADC] px-1.5 py-0.5 text-[11px] font-medium leading-none text-[#5C5346]">
            初始武器
          </span>
        )}
        {weapon.supportsPogo && (
          <span className="border border-[#8C5A14]/40 bg-[#FBF3E2] px-1.5 py-0.5 text-[11px] font-medium leading-none text-[#8C5A14]">
            可下劈弹跳
          </span>
        )}
        {weapon.homing && (
          <span className="border border-[#2C4E73]/40 bg-[#EDF3F9] px-1.5 py-0.5 text-[11px] font-medium leading-none text-[#2C4E73]">
            追踪制导
          </span>
        )}
        {weapon.pierce && weapon.pierce > 0 && (
          <span className="border border-[#1E6B52]/40 bg-[#EAF4EF] px-1.5 py-0.5 text-[11px] font-medium leading-none text-[#1E6B52]">
            穿透 {weapon.pierce}
          </span>
        )}
        {weapon.chainJumps && weapon.chainJumps > 0 && (
          <span className="border border-[#8C5A14]/40 bg-[#FBF3E2] px-1.5 py-0.5 text-[11px] font-medium leading-none text-[#8C5A14]">
            连锁 {weapon.chainJumps}
          </span>
        )}
        {weapon.burn && (
          <span className="border border-[#B83B3B]/40 bg-[#FCEEEE] px-1.5 py-0.5 text-[11px] font-medium leading-none text-[#B83B3B]">
            灼烧
          </span>
        )}
        {weapon.rainbow && (
          <span className="border border-[#5B3A6E]/40 bg-[#F4EEF7] px-1.5 py-0.5 text-[11px] font-medium leading-none text-[#5B3A6E]">
            虹彩特效
          </span>
        )}
      </div>
    </div>
  );
}

function EnemyCodexCard({
  enemy,
  biome,
  showBiomeBadge,
}: {
  enemy: BiomeEnemySpec;
  biome: BiomeDef;
  showBiomeBadge: boolean;
}) {
  const arch = ARCHETYPE_META[enemy.archetype];
  const skill = SKILL_META[enemy.combat.skill];
  const estHp = Math.round(arch.baseHp * enemy.combat.hpMult);
  const estSpeed = (arch.baseSpeed * enemy.combat.speedMult).toFixed(1);
  const auraText = AURA_FLAVOR[enemy.skin.aura];

  return (
    <div className="flex flex-col justify-between border border-[#D8CEBC] bg-[#FFFDF8] p-3.5 transition hover:border-[#8C5A14]">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            {/* Color-coded pixel creature emblem */}
            <div
              className="relative flex h-10 w-10 shrink-0 items-center justify-center border border-[#1F1B16]/30 p-0.5"
              style={{
                backgroundColor: enemy.skin.primary,
                backgroundImage: `linear-gradient(180deg, ${enemy.skin.primary} 0%, ${enemy.skin.primary} 56%, ${enemy.skin.secondary} 56%, ${enemy.skin.secondary} 100%)`,
              }}
            >
              <div className="flex h-full w-full items-center justify-center bg-[#1F1B16]/55">
                <PixelUiIcon name={arch.icon} size={20} />
              </div>
            </div>
            <div className="min-w-0">
              <h4 className="truncate text-sm font-semibold text-[#1F1B16]">{enemy.name}</h4>
              <div className="mt-0.5 flex flex-wrap items-center gap-1">
                <span
                  className={`border px-1.5 py-0.5 text-[11px] font-semibold leading-none ${arch.badgeClass}`}
                >
                  {arch.role}
                </span>
                <span className="border border-[#D8CEBC] bg-[#F1EADC] px-1.5 py-0.5 text-[11px] font-medium leading-none text-[#5C5346]">
                  {arch.aerial ? '空中' : '地面'}
                </span>
              </div>
            </div>
          </div>

          {showBiomeBadge && (
            <span className="inline-flex shrink-0 items-center gap-1 border border-[#D8CEBC] bg-[#F1EADC] px-1.5 py-0.5 text-[11px] font-medium text-[#5C5346]">
              <PixelUiIcon name={BIOME_ICON_MAP[biome.backdropStyle]} size={12} />
              <span>{biome.name}</span>
            </span>
          )}
        </div>

        {/* Base HP / Speed / Bullet Cadence */}
        <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center text-[11px]">
          <div className="border border-[#DFD6C5] bg-[#F8F3E8] px-1.5 py-1">
            <div className="text-[11px] text-[#6B6052]">基础生命</div>
            <div className="font-mono font-semibold text-[#1E6B52]">{estHp}</div>
          </div>
          <div className="border border-[#DFD6C5] bg-[#F8F3E8] px-1.5 py-1">
            <div className="text-[11px] text-[#6B6052]">移速</div>
            <div className="font-mono font-semibold text-[#2C4E73]">{estSpeed}</div>
          </div>
          <div className="border border-[#DFD6C5] bg-[#F8F3E8] px-1.5 py-1">
            <div className="text-[11px] text-[#6B6052]">技能冷却</div>
            <div className="font-mono font-semibold text-[#8C5A14]">
              {(enemy.combat.cooldownMs / 1000).toFixed(1)}s
            </div>
          </div>
        </div>

        {/* Signature Skill */}
        <div className="mt-2.5 border border-[#DFD6C5] bg-[#F8F3E8] p-2">
          <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[#8C5A14]">
            <span className="inline-flex items-center gap-1">
              <PixelUiIcon name="sparkle" size={12} />
              <span>招牌技 · {skill.name}</span>
            </span>
            <span
              className="h-2.5 w-2.5 shrink-0 border border-[#1F1B16]/40"
              style={{ backgroundColor: enemy.combat.projColor }}
              title="弹幕主色"
            />
          </div>
          <p className="mt-1 text-[11px] leading-snug text-[#5C5346]">{skill.desc}</p>
        </div>
      </div>

      {/* Biome Flavor */}
      <p className="mt-2 text-[11px] italic text-[#6B6052]">
        「栖息于{biome.name}，{auraText}。」
      </p>
    </div>
  );
}

function RelicDiscoveryProgressBar({
  stats,
  compact = false,
}: {
  stats: RelicDiscoveryStats;
  compact?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#1F1B16]">
          <PixelUiIcon name="sparkle" size={13} />
          <span>
            已图鉴收录{' '}
            <span className="font-mono text-[#8C5A14]">
              {stats.discovered} / {stats.total}
            </span>{' '}
            · <span className="font-mono text-[#1E6B52]">{stats.percent}%</span>
          </span>
        </span>

        {!compact && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
            {RELIC_RARITY_ORDER.map((rarity) => {
              const meta = RELIC_RARITY_META[rarity];
              const paperMeta = PAPER_RELIC_RARITY[rarity];
              const bucket = stats.byRarity[rarity];
              return (
                <span
                  key={rarity}
                  className="inline-flex items-center gap-1 border border-[#D8CEBC] bg-[#F8F3E8] px-1.5 py-0.5 text-[#5C5346]"
                >
                  <span
                    className="h-2 w-2 border border-black/25"
                    style={{ backgroundColor: paperMeta.inkHex }}
                  />
                  <span>{meta.label}</span>
                  <span className="font-mono font-semibold" style={{ color: paperMeta.inkHex }}>
                    {bucket.discovered}/{bucket.total}
                  </span>
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Crisp Editorial Progress Bar */}
      <div className="relative h-2 w-full overflow-hidden border border-[#C8BEA9] bg-[#E8DFCE]">
        <div
          className="h-full bg-[#1E6B52] transition-[width] duration-200"
          style={{ width: `${stats.percent}%` }}
        />
        <span className="pointer-events-none absolute inset-y-0 left-1/4 w-px bg-[#FFFDF8]/70" />
        <span className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-[#FFFDF8]/70" />
        <span className="pointer-events-none absolute inset-y-0 left-3/4 w-px bg-[#FFFDF8]/70" />
      </div>
    </div>
  );
}

interface SynergyCodexCardProps {
  synergy: DungeonBuildSynergyDef;
  relics: DungeonRelicDef[];
  discoveredSet: Set<DungeonRelicId>;
  ownedSet: Set<DungeonRelicId>;
  discoveredCount: number;
  ownedCount: number;
  activeTier: 0 | 2 | 4;
  pairDiscovered: boolean;
  onInspectRelic: (relicName: string) => void;
}

function SynergyCodexCard({
  synergy,
  relics,
  discoveredSet,
  ownedSet,
  discoveredCount,
  ownedCount,
  activeTier,
  pairDiscovered,
  onInspectRelic,
}: SynergyCodexCardProps) {
  const pairA = getRelicDef(synergy.signaturePair[0]);
  const pairB = getRelicDef(synergy.signaturePair[1]);

  return (
    <div
      className={`flex flex-col justify-between overflow-hidden border bg-[#FFFDF8] transition ${
        activeTier === 4
          ? 'border-[#8C5A14] ring-1 ring-[#8C5A14]'
          : activeTier === 2
            ? 'border-[#1E6B52] ring-1 ring-[#1E6B52]'
            : 'border-[#D8CEBC]'
      }`}
    >
      <div>
        {/* Synergy Header Strip */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DFD6C5] bg-[#F1EADC] px-3 py-2"
          style={{ borderLeftWidth: '4px', borderLeftColor: synergy.accent }}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#C8BEA9] bg-[#FFFDF8]">
              <PixelUiIcon name={synergy.icon} size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h4 className="truncate text-sm font-semibold text-[#1F1B16]">{synergy.name}</h4>
                <span className="border border-[#5B3A6E]/40 bg-[#F4EEF7] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-[#5B3A6E]">
                  ◆ {synergy.tag}
                </span>
              </div>
              <div className="mt-0.5 truncate text-[11px] text-[#6B6052]">
                推荐职业：{synergy.recommendedClasses}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-end gap-1">
            {activeTier > 0 ? (
              <span className="inline-flex items-center gap-1 border border-[#1E6B52] bg-[#EAF4EF] px-1.5 py-0.5 text-[11px] font-semibold text-[#1E6B52]">
                <PixelUiIcon name="check" size={11} />
                <span>★ 局内 {activeTier} 件激活</span>
              </span>
            ) : ownedCount > 0 ? (
              <span className="border border-[#2C4E73]/40 bg-[#EDF3F9] px-1.5 py-0.5 text-[11px] font-semibold text-[#2C4E73]">
                <span>局内 {ownedCount}/2 待激活</span>
              </span>
            ) : null}
            <span
              className={`border px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none ${
                discoveredCount >= 2
                  ? 'border-[#8C5A14]/50 bg-[#FBF3E2] text-[#8C5A14]'
                  : 'border-[#D8CEBC] bg-[#FFFDF8] text-[#6B6052]'
              }`}
            >
              图鉴 {discoveredCount}/{synergy.relicIds.length}
            </span>
          </div>
        </div>

        {/* Body */}
        <div className="space-y-2.5 p-3">
          {/* 2-Piece & 4-Piece Resonance Effects */}
          <div className="space-y-1.5 border border-[#DFD6C5] bg-[#F8F3E8] p-2.5 text-[11px]">
            <div className="flex items-start gap-2">
              <span
                className={`mt-0.5 shrink-0 border px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none ${
                  activeTier >= 2
                    ? 'border-[#1E6B52] bg-[#1E6B52] text-[#FAF6EE]'
                    : discoveredCount >= 2
                      ? 'border-[#8C5A14]/50 bg-[#FBF3E2] text-[#8C5A14]'
                      : 'border-[#C8BEA9] bg-[#F1EADC] text-[#6B6052]'
                }`}
              >
                ★ 2件共鸣
              </span>
              <span className="leading-snug font-medium text-[#1F1B16]">
                {synergy.tier2Desc}
              </span>
            </div>
            <div className="flex items-start gap-2">
              <span
                className={`mt-0.5 shrink-0 border px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none ${
                  activeTier === 4
                    ? 'border-[#8C5A14] bg-[#8C5A14] text-[#FAF6EE]'
                    : discoveredCount >= 4
                      ? 'border-[#8C5A14]/55 bg-[#F6E6C4] text-[#8C5A14]'
                      : 'border-[#C8BEA9] bg-[#F1EADC] text-[#6B6052]'
                }`}
              >
                ✦ 4件满阶
              </span>
              <span className="leading-snug font-medium text-[#1F1B16]">
                {synergy.tier4Desc}
              </span>
            </div>
          </div>

          {/* Constituent Relic Recipe Slots */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-medium text-[#6B6052]">
              <span>构成圣物配方（点击跳转详情）</span>
              <span className="font-mono font-semibold text-[#8C5A14]">
                任意 2 / 4 件同系即生效
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {relics.map((relic) => {
                const isOwned = ownedSet.has(relic.id);
                const isDiscovered = discoveredSet.has(relic.id);
                const rarityMeta = RELIC_RARITY_META[relic.rarity];
                const paperMeta = PAPER_RELIC_RARITY[relic.rarity];

                return (
                  <button
                    key={relic.id}
                    type="button"
                    onClick={() => onInspectRelic(relic.name)}
                    title={`${relic.name}（${rarityMeta.label}）· ${relic.shortStat}`}
                    className={`flex cursor-pointer items-center gap-1.5 border px-2 py-1.5 text-left transition ${
                      isOwned
                        ? 'border-[#1E6B52] bg-[#EAF4EF] text-[#1F1B16]'
                        : isDiscovered
                          ? 'border-[#8C5A14]/55 bg-[#FBF3E2] text-[#1F1B16]'
                          : 'border-[#D8CEBC] bg-[#F1EADC] text-[#6B6052]'
                    }`}
                  >
                    <div
                      className={`relative flex h-6 w-6 shrink-0 items-center justify-center border bg-[#FFFDF8] ${
                        isOwned
                          ? 'border-[#1E6B52]'
                          : isDiscovered
                            ? 'border-[#8C5A14]/55'
                            : 'border-[#C8BEA9]'
                      }`}
                    >
                      <span className={isDiscovered ? '' : 'opacity-35 grayscale'}>
                        <PixelUiIcon name={RELIC_ICON_MAP[relic.id]} size={14} />
                      </span>
                      {!isDiscovered && (
                        <span className="absolute inset-0 flex items-center justify-center bg-[#F1EADC]/60">
                          <PixelUiIcon name="lock" size={10} />
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11px] font-semibold leading-tight">
                        {relic.name}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1 text-[11px] font-medium leading-none">
                        <span
                          className="h-1.5 w-1.5 shrink-0"
                          style={{ backgroundColor: paperMeta.inkHex }}
                        />
                        <span className="truncate opacity-85">
                          {isOwned ? '已持有' : isDiscovered ? `★ ${rarityMeta.label}` : '未收录'}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Signature Pair Highlight */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 border border-[#DFD6C5] bg-[#F1EADC] px-2.5 py-1.5 text-[11px]">
            <span className="font-semibold text-[#8C5A14]">
              ◆ 黄金双核 · {synergy.signaturePairTitle}
            </span>
            <span
              className={`font-semibold ${
                pairDiscovered ? 'text-[#1E6B52]' : 'text-[#5C5346]'
              }`}
            >
              {pairA.name} + {pairB.name}
              {pairDiscovered ? ' ★' : ''}
            </span>
          </div>

          {/* Practical Combat Tip */}
          <div className="border border-[#8C5A14]/40 bg-[#FBF3E2] px-2.5 py-1.5">
            <div className="flex items-center gap-1 text-[11px] font-semibold text-[#8C5A14]">
              <PixelUiIcon name="guide" size={11} />
              <span>实战构筑技巧</span>
            </div>
            <p className="mt-0.5 text-[11px] leading-relaxed text-[#3D3122]">
              {synergy.combatTip}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function SynergyPill({
  label,
  value,
  icon,
  highlight,
}: {
  label: string;
  value: string;
  icon?: PixelUiIconName;
  highlight: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[11px] font-semibold ${
        highlight
          ? 'border-[#8C5A14]/50 bg-[#FBF3E2] text-[#8C5A14]'
          : 'border-[#D8CEBC] bg-[#F1EADC] text-[#6B6052]'
      }`}
    >
      <span className="opacity-80">{label}</span>
      {icon && <PixelUiIcon name={icon} size={12} />}
      <span>{value}</span>
    </span>
  );
}
