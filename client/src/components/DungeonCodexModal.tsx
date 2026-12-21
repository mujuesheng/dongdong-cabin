import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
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
  if (typeof window === 'undefined' || !window.localStorage) return 0;
  try {
    const raw = window.localStorage.getItem(ENDLESS_BEST_FLOOR_KEY);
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
  if (typeof window === 'undefined' || !window.localStorage) return 0;
  try {
    const raw = window.localStorage.getItem(BOSS_RUSH_CLEARS_KEY);
    if (raw) {
      const asNum = parseInt(raw, 10);
      if (Number.isFinite(asNum) && asNum >= 0 && String(asNum) === raw.trim()) {
        return asNum;
      }
      const parsed = JSON.parse(raw) as { clears?: unknown } | null;
      if (
        parsed &&
        typeof parsed === 'object' &&
        typeof parsed.clears === 'number' &&
        Number.isFinite(parsed.clears)
      ) {
        return Math.max(0, Math.floor(parsed.clears));
      }
    }
    const hollowRaw = window.localStorage.getItem(HOLLOW_SAVE_KEY);
    if (hollowRaw) {
      const hollow = JSON.parse(hollowRaw) as { bossRushClears?: unknown } | null;
      if (
        hollow &&
        typeof hollow === 'object' &&
        typeof hollow.bossRushClears === 'number' &&
        Number.isFinite(hollow.bossRushClears)
      ) {
        return Math.max(0, Math.floor(hollow.bossRushClears));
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
    badgeClass: 'bg-pink-900/75 text-pink-200 border-pink-400/50',
  },
  treant: {
    label: '古树巨魔',
    icon: 'spring',
    badgeClass: 'bg-emerald-900/75 text-emerald-200 border-emerald-400/50',
  },
  golem: {
    label: '重装魔像',
    icon: 'shield',
    badgeClass: 'bg-amber-900/75 text-amber-200 border-amber-400/50',
  },
  priest: {
    label: '秘法祭司',
    icon: 'wand',
    badgeClass: 'bg-indigo-900/75 text-indigo-200 border-indigo-400/50',
  },
  beast: {
    label: '狂暴猛兽',
    icon: 'warning',
    badgeClass: 'bg-rose-900/75 text-rose-200 border-rose-400/50',
  },
  queen: {
    label: '弹幕女皇',
    icon: 'sparkle',
    badgeClass: 'bg-fuchsia-900/75 text-fuchsia-200 border-fuchsia-400/50',
  },
  ufo: {
    label: '浮游母舰',
    icon: 'cube3d',
    badgeClass: 'bg-cyan-900/75 text-cyan-200 border-cyan-400/50',
  },
  overlord: {
    label: '终焉统领',
    icon: 'crown',
    badgeClass: 'bg-purple-900/75 text-purple-200 border-purple-400/50',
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
    badgeClass: 'bg-slate-800/90 text-slate-300 border-slate-500/60',
    borderHex: '#475569',
  },
  attuned: {
    label: '调谐',
    shortLabel: '调谐',
    icon: 'trophy',
    badgeClass: 'bg-amber-900/85 text-amber-200 border-amber-400/75',
    borderHex: '#f59e0b',
  },
  ascended: {
    label: '升华',
    shortLabel: '升华',
    icon: 'star',
    badgeClass: 'bg-sky-900/85 text-sky-100 border-sky-400/80',
    borderHex: '#38bdf8',
  },
  radiant: {
    label: '辉光',
    shortLabel: '辉光',
    icon: 'crown',
    badgeClass: 'bg-yellow-700/95 text-yellow-100 border-yellow-300',
    borderHex: '#fde047',
  },
};

const BOSS_FILTER_OPTIONS: { id: BossFilterMode; label: string; icon: PixelUiIconName }[] = [
  { id: 'all', label: '全部 24', icon: 'hall' },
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
    badgeClass: 'bg-emerald-900/70 text-emerald-200 border-emerald-500/50',
  },
  crawler: {
    role: '甲壳爬虫',
    icon: 'paw',
    aerial: false,
    baseHp: 38,
    baseSpeed: 2.5,
    badgeClass: 'bg-lime-900/70 text-lime-200 border-lime-500/50',
  },
  goblin: {
    role: '投弹游击',
    icon: 'firework',
    aerial: false,
    baseHp: 36,
    baseSpeed: 2.8,
    badgeClass: 'bg-amber-900/70 text-amber-200 border-amber-500/50',
  },
  furryMerc: {
    role: '近战剑士',
    icon: 'sword',
    aerial: false,
    baseHp: 50,
    baseSpeed: 3.1,
    badgeClass: 'bg-orange-900/70 text-orange-200 border-orange-500/50',
  },
  furryCrossbow: {
    role: '狙击弩手',
    icon: 'bow',
    aerial: false,
    baseHp: 40,
    baseSpeed: 2.6,
    badgeClass: 'bg-sky-900/70 text-sky-200 border-sky-500/50',
  },
  fungalSpore: {
    role: '孢子飞蛾',
    icon: 'spring',
    aerial: true,
    baseHp: 34,
    baseSpeed: 2.4,
    badgeClass: 'bg-teal-900/70 text-teal-200 border-teal-500/50',
  },
  crystalGolem: {
    role: '重装傀儡',
    icon: 'shield',
    aerial: false,
    baseHp: 68,
    baseSpeed: 1.7,
    badgeClass: 'bg-fuchsia-900/70 text-fuchsia-200 border-fuchsia-500/50',
  },
  astralMage: {
    role: '秘法施法者',
    icon: 'wand',
    aerial: true,
    baseHp: 44,
    baseSpeed: 2.3,
    badgeClass: 'bg-indigo-900/70 text-indigo-200 border-indigo-500/50',
  },
  boarCharger: {
    role: '蛮力冲锋',
    icon: 'warning',
    aerial: false,
    baseHp: 54,
    baseSpeed: 3.4,
    badgeClass: 'bg-red-900/70 text-red-200 border-red-500/50',
  },
  mantisAssassin: {
    role: '暗影刺客',
    icon: 'dungeon',
    aerial: false,
    baseHp: 42,
    baseSpeed: 3.7,
    badgeClass: 'bg-purple-900/70 text-purple-200 border-purple-500/50',
  },
  shieldKnight: {
    role: '重盾铁卫',
    icon: 'shield',
    aerial: false,
    baseHp: 64,
    baseSpeed: 1.9,
    badgeClass: 'bg-slate-800/85 text-slate-200 border-slate-400/50',
  },
  yetiCrusher: {
    role: '撼地巨兽',
    icon: 'winter',
    aerial: false,
    baseHp: 72,
    baseSpeed: 2.0,
    badgeClass: 'bg-cyan-900/70 text-cyan-200 border-cyan-500/50',
  },
  mimicBox: {
    role: '拟态宝箱',
    icon: 'chest',
    aerial: false,
    baseHp: 48,
    baseSpeed: 2.7,
    badgeClass: 'bg-yellow-900/70 text-yellow-200 border-yellow-500/50',
  },
  sawDrone: {
    role: '旋刃机兵',
    icon: 'settings',
    aerial: true,
    baseHp: 44,
    baseSpeed: 3.2,
    badgeClass: 'bg-zinc-800/85 text-zinc-200 border-zinc-400/50',
  },
  skeletonWarrior: {
    role: '骸骨武士',
    icon: 'skull',
    aerial: false,
    baseHp: 46,
    baseSpeed: 2.9,
    badgeClass: 'bg-stone-800/85 text-stone-200 border-stone-400/50',
  },
  candyBazooka: {
    role: '分裂炮手',
    icon: 'honey',
    aerial: false,
    baseHp: 46,
    baseSpeed: 2.2,
    badgeClass: 'bg-pink-900/70 text-pink-200 border-pink-500/50',
  },
  chalkSniper: {
    role: '精准狙手',
    icon: 'book',
    aerial: false,
    baseHp: 38,
    baseSpeed: 2.6,
    badgeClass: 'bg-sky-900/70 text-sky-200 border-sky-400/50',
  },
  mortarTurtle: {
    role: '重甲迫击炮',
    icon: 'shield',
    aerial: false,
    baseHp: 62,
    baseSpeed: 1.6,
    badgeClass: 'bg-emerald-950/85 text-emerald-200 border-emerald-500/50',
  },
  flamethrowerImp: {
    role: '喷火飞魔',
    icon: 'sunset',
    aerial: true,
    baseHp: 40,
    baseSpeed: 2.9,
    badgeClass: 'bg-orange-900/70 text-orange-200 border-orange-500/50',
  },
  laserTurret: {
    role: '浮游炮台',
    icon: 'cube3d',
    aerial: true,
    baseHp: 48,
    baseSpeed: 1.8,
    badgeClass: 'bg-cyan-900/70 text-cyan-100 border-cyan-400/50',
  },
  boomerangFox: {
    role: '回旋忍狐',
    icon: 'paw',
    aerial: false,
    baseHp: 42,
    baseSpeed: 3.3,
    badgeClass: 'bg-rose-900/70 text-rose-200 border-rose-500/50',
  },
  spiralWeaver: {
    role: '弹幕织法者',
    icon: 'wand',
    aerial: true,
    baseHp: 46,
    baseSpeed: 2.2,
    badgeClass: 'bg-violet-900/70 text-violet-200 border-violet-500/50',
  },
  frostWisp: {
    role: '寒霜精魄',
    icon: 'winter',
    aerial: true,
    baseHp: 38,
    baseSpeed: 2.7,
    badgeClass: 'bg-sky-950/85 text-sky-200 border-sky-400/50',
  },
  thunderHawk: {
    role: '雷鸣猛禽',
    icon: 'star',
    aerial: true,
    baseHp: 44,
    baseSpeed: 3.5,
    badgeClass: 'bg-amber-900/70 text-amber-200 border-amber-400/50',
  },
  acidPuffer: {
    role: '剧毒爆囊',
    icon: 'rain',
    aerial: true,
    baseHp: 50,
    baseSpeed: 2.1,
    badgeClass: 'bg-lime-950/85 text-lime-200 border-lime-400/50',
  },
  necroAcolyte: {
    role: '幽冥唤灵师',
    icon: 'skull',
    aerial: true,
    baseHp: 45,
    baseSpeed: 2.4,
    badgeClass: 'bg-purple-950/85 text-purple-200 border-purple-400/50',
  },
  magmaElemental: {
    role: '震荡元素',
    icon: 'firework',
    aerial: false,
    baseHp: 66,
    baseSpeed: 1.8,
    badgeClass: 'bg-red-950/85 text-red-200 border-red-500/50',
  },
  cyberHacker: {
    role: '相位黑客',
    icon: 'arcade',
    aerial: false,
    baseHp: 46,
    baseSpeed: 3.1,
    badgeClass: 'bg-fuchsia-950/85 text-fuchsia-200 border-fuchsia-400/50',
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
    badge: 'bg-amber-900/75 text-amber-200 border-amber-400/50',
  },
  ranger: {
    short: '射手',
    icon: 'bow',
    badge: 'bg-emerald-900/75 text-emerald-200 border-emerald-400/50',
  },
  mage: {
    short: '法师',
    icon: 'wand',
    badge: 'bg-indigo-900/75 text-indigo-200 border-indigo-400/50',
  },
  summoner: {
    short: '召唤师',
    icon: 'paw',
    badge: 'bg-fuchsia-900/75 text-fuchsia-200 border-fuchsia-400/50',
  },
  student: {
    short: '学生',
    icon: 'book',
    badge: 'bg-cyan-900/75 text-cyan-200 border-cyan-400/50',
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

  // Refresh live persistent stats whenever the modal opens
  useEffect(() => {
    if (!open) return;
    setDiscoveredRelics(loadDiscoveredRelics());
    setHallRecords(loadHallOfGodsRecords());
    setHallSummary(getHallOfGodsSummary());
    setClearRecords(loadDungeonClearRecords());
    setBossRushClears(readBossRushClears());
    setEndlessBestFloor(readEndlessBestFloor());
  }, [open]);

  const modalRef = useRef<HTMLDivElement | null>(null);

  // Fullscreen-first & IME-safe Escape handling (capture phase so parent never closes Codex early)
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.key !== 'Escape') return;
      if (e.isComposing || e.keyCode === 229) {
        e.stopPropagation();
        e.stopImmediatePropagation();
        return;
      }
      if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        modalRef.current.removeAttribute('data-px-fullscreen');
        const fsBtn = modalRef.current.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
        fsBtn?.setAttribute('aria-pressed', 'false');
        window.requestAnimationFrame(() => {
          window.dispatchEvent(new Event('resize'));
        });
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [open, onClose]);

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
        arch.role.includes(q) ||
        skill.name.includes(q) ||
        skill.desc.includes(q) ||
        (biome && biome.name.includes(q))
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

  if (!open) return null;

  return (
    <div
      data-px-theme="dungeon"
      role="dialog"
      aria-modal="true"
      aria-label="地牢图鉴"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#06050c]/88 p-2 sm:p-4"
      onMouseDown={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        ref={modalRef}
        className="px-modal flex h-full max-h-full w-full max-w-6xl flex-col overflow-hidden"
      >
        {/* ======================== Header (Strictly Single-Line) ======================== */}
        <div className="px-modal-head shrink-0 flex-nowrap px-3.5 py-1.5 sm:px-5 sm:py-2">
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

        {/* ======================== Career Telemetry Ribbon ======================== */}
        <div className="shrink-0 border-b-2 border-[var(--px-ink)] bg-[#100b1e]/95 px-3.5 py-1 sm:px-5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
            <span className="inline-flex items-center gap-1 font-black tracking-wide text-amber-300">
              <PixelUiIcon name="passport" size={12} />
              <span>生涯</span>
            </span>

            <span className="inline-flex items-center gap-1 border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-2 py-0.5 font-bold text-slate-200">
              <PixelUiIcon name="trophy" size={11} />
              <span className="text-[var(--px-muted)]">通关</span>
              <span className="font-mono font-black text-amber-300">{clearRecords.length}</span>
              {fastestClearMs !== null && (
                <span className="hidden font-mono text-[10px] text-emerald-300 md:inline">
                  (最快 {formatRunDuration(fastestClearMs)})
                </span>
              )}
            </span>

            <span className="inline-flex items-center gap-1.5 border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-2 py-0.5 font-bold text-slate-200">
              <PixelUiIcon name="crown" size={11} />
              <span className="text-[var(--px-muted)]">众神殿堂</span>
              <span className="font-mono font-black text-amber-300">
                调谐 {hallSummary.attunedCount}
              </span>
              <span className="opacity-40">/</span>
              <span className="font-mono font-black text-sky-300">
                升华 {hallSummary.ascendedCount}
              </span>
              <span className="opacity-40">/</span>
              <span className="font-mono font-black text-yellow-200">
                辉光 {hallSummary.radiantCount}
              </span>
              <span className="font-mono text-[10px] text-[var(--px-muted)]">
                ({hallSummary.total})
              </span>
            </span>

            <span className="inline-flex items-center gap-1 border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-2 py-0.5 font-bold text-slate-200">
              <PixelUiIcon name="sparkle" size={11} />
              <span className="text-[var(--px-muted)]">圣物收录</span>
              <span className="font-mono font-black text-fuchsia-300">
                {discoveryStats.discovered}/{discoveryStats.total} · {discoveryStats.percent}%
              </span>
            </span>

            <span className="inline-flex items-center gap-1 border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-2 py-0.5 font-bold text-slate-200">
              <PixelUiIcon name="sword" size={11} />
              <span className="text-[var(--px-muted)]">Boss 车轮战</span>
              <span className="font-mono font-black text-rose-300">{bossRushClears} 胜</span>
            </span>

            <span className="inline-flex items-center gap-1 border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-2 py-0.5 font-bold text-slate-200">
              <PixelUiIcon name="dungeon" size={11} />
              <span className="text-[var(--px-muted)]">无尽试炼塔</span>
              <span className="font-mono font-black text-cyan-300">
                {endlessBestFloor > 0 ? `第 ${endlessBestFloor} 层` : '未登塔'}
              </span>
            </span>
          </div>
        </div>

        {/* ======================== 5-Tab Switcher ======================== */}
        <div className="shrink-0 flex flex-wrap items-center gap-1.5 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3.5 py-1.5 sm:gap-2 sm:px-5">
          <button
            type="button"
            data-active={activeTab === 'bosses' ? 'true' : undefined}
            onClick={() => setActiveTab('bosses')}
            className={`px-btn text-xs sm:text-[13px] ${activeTab === 'bosses' ? 'px-btn-accent' : ''}`}
          >
            <PixelUiIcon name="crown" size={14} />
            <span>24 首领图鉴</span>
            <span className="border border-[var(--px-ink)] bg-black/35 px-1.5 py-0.5 font-mono text-[10px]">
              {hallSummary.attunedCount}/{DUNGEON_BIOMES.length}
            </span>
          </button>

          <button
            type="button"
            data-active={activeTab === 'weapons' ? 'true' : undefined}
            onClick={() => setActiveTab('weapons')}
            className={`px-btn text-xs sm:text-[13px] ${activeTab === 'weapons' ? 'px-btn-accent' : ''}`}
          >
            <PixelUiIcon name="sword" size={14} />
            <span>武器图鉴</span>
            <span className="border border-[var(--px-ink)] bg-black/35 px-1.5 py-0.5 font-mono text-[10px]">
              {TOTAL_WEAPON_COUNT}
            </span>
          </button>

          <button
            type="button"
            data-active={activeTab === 'enemies' ? 'true' : undefined}
            onClick={() => setActiveTab('enemies')}
            className={`px-btn text-xs sm:text-[13px] ${activeTab === 'enemies' ? 'px-btn-accent' : ''}`}
          >
            <PixelUiIcon name="skull" size={14} />
            <span>怪物图鉴</span>
            <span className="border border-[var(--px-ink)] bg-black/35 px-1.5 py-0.5 font-mono text-[10px]">
              {TOTAL_BIOME_ENEMY_COUNT}
            </span>
          </button>

          <button
            type="button"
            data-active={activeTab === 'relics' ? 'true' : undefined}
            onClick={() => setActiveTab('relics')}
            className={`px-btn text-xs sm:text-[13px] ${activeTab === 'relics' ? 'px-btn-accent' : ''}`}
          >
            <PixelUiIcon name="sparkle" size={14} />
            <span>圣物图鉴</span>
            <span className="border border-[var(--px-ink)] bg-black/35 px-1.5 py-0.5 font-mono text-[10px]">
              {ownedRelics.length > 0
                ? `${ownedRelics.length}/${discoveryStats.total}`
                : `${discoveryStats.discovered}/${discoveryStats.total}`}
            </span>
          </button>

          <button
            type="button"
            data-active={activeTab === 'synergies' ? 'true' : undefined}
            onClick={() => setActiveTab('synergies')}
            className={`px-btn text-xs sm:text-[13px] ${activeTab === 'synergies' ? 'px-btn-accent' : ''}`}
          >
            <PixelUiIcon name="star" size={14} />
            <span>流派羁绊</span>
            <span className="border border-[var(--px-ink)] bg-black/35 px-1.5 py-0.5 font-mono text-[10px]">
              {activeResonanceTierCount > 0
                ? `${activeResonanceTierCount}/${DUNGEON_BUILD_SYNERGIES.length}`
                : `${DUNGEON_BUILD_SYNERGIES.length} 流派`}
            </span>
          </button>
        </div>

        {/* ======================== Tab Body ======================== */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5 py-2.5 sm:px-5 sm:py-3 [[data-px-fullscreen=true]_&]:px-6 [[data-px-fullscreen=true]_&]:py-4">
          {/* ---------------- TAB 0: 24 BOSSES ENCYCLOPEDIA ---------------- */}
          {activeTab === 'bosses' && (
            <div className="space-y-3.5">
              {/* Filter & Search Bar */}
              <div className="px-card space-y-2.5 p-3">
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
                          data-active={active ? 'true' : undefined}
                          onClick={() => setBossFilter(opt.id)}
                          className={`px-btn text-xs ${active ? 'px-btn-accent' : ''}`}
                        >
                          <PixelUiIcon name={opt.icon} size={13} />
                          <span>{opt.label}</span>
                          <span className="font-mono text-[10px] opacity-80">({count})</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Search Input */}
                  <div className="relative min-w-[210px] flex-1 sm:max-w-xs">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--px-muted)]" />
                    <input
                      type="text"
                      value={bossQuery}
                      onChange={(e) => setBossQuery(e.target.value)}
                      placeholder="搜索生态 / 首领名 / 招式 / 破解攻略..."
                      className="w-full border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] py-1.5 pl-8 pr-8 text-xs font-bold text-[var(--px-fg)] placeholder-[var(--px-muted)] focus:border-[var(--px-accent)] focus:outline-none"
                    />
                    {bossQuery && (
                      <button
                        type="button"
                        onClick={() => setBossQuery('')}
                        aria-label="清空首领搜索"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--px-muted)] hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Stage filter + Hall of Gods Legend */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--px-card-border)]/45 pt-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      data-active={bossStageFilter === 'all' ? 'true' : undefined}
                      onClick={() => setBossStageFilter('all')}
                      className={`px-btn text-[11px] ${bossStageFilter === 'all' ? 'px-btn-accent' : ''}`}
                    >
                      全部大层
                    </button>
                    {([1, 2, 3] as DungeonStage[]).map((stage) => (
                      <button
                        key={stage}
                        type="button"
                        data-active={bossStageFilter === stage ? 'true' : undefined}
                        onClick={() => setBossStageFilter(stage)}
                        className={`px-btn text-[11px] ${bossStageFilter === stage ? 'px-btn-accent' : ''}`}
                      >
                        第 {stage} 大层
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[var(--px-muted)]">
                    <span className="inline-flex items-center gap-1 text-amber-200">
                      <PixelUiIcon name="trophy" size={11} />
                      <span>调谐: 击败</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-sky-200">
                      <PixelUiIcon name="star" size={11} />
                      <span>升华: ≥2束缚</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-yellow-200">
                      <PixelUiIcon name="crown" size={11} />
                      <span>辉光: 辐辉之锁(1血无伤)</span>
                    </span>
                    <span>
                      · 显示 <span className="font-mono font-black text-amber-300">{filteredBossEntries.length}</span> /{' '}
                      {DUNGEON_BIOMES.length}
                    </span>
                  </div>
                </div>
              </div>

              {/* 24 Boss Cards Grid */}
              {filteredBossEntries.length === 0 ? (
                <div className="px-card flex flex-col items-center justify-center border-dashed py-14 text-center">
                  <div className="mb-2 opacity-80">
                    <PixelUiIcon name="crown" size={28} />
                  </div>
                  <p className="text-sm font-bold text-[var(--px-fg)]">未找到符合条件的首领档案</p>
                  <p className="mt-1 text-xs text-[var(--px-muted)]">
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
            <div className="space-y-3.5">
              {/* Filter Bar */}
              <div className="px-card space-y-2.5 p-3">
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
                          data-active={active ? 'true' : undefined}
                          onClick={() => setWeaponClass(cls.id)}
                          className={`px-btn text-xs ${active ? 'px-btn-accent' : ''}`}
                        >
                          <PixelUiIcon name={cls.icon} size={13} />
                          <span>{cls.label}</span>
                          <span className="font-mono text-[10px] tabular-nums opacity-75">
                            ({count})
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Search Input */}
                  <div className="relative min-w-[210px] flex-1 sm:max-w-xs">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--px-muted)]" />
                    <input
                      type="text"
                      value={weaponQuery}
                      onChange={(e) => setWeaponQuery(e.target.value)}
                      placeholder="搜索武器名 / 特质 / 联动 / 词条..."
                      className="w-full border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] py-1.5 pl-8 pr-8 text-xs font-bold text-[var(--px-fg)] placeholder-[var(--px-muted)] focus:border-[var(--px-accent)] focus:outline-none"
                    />
                    {weaponQuery && (
                      <button
                        type="button"
                        onClick={() => setWeaponQuery('')}
                        aria-label="清空武器搜索"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--px-muted)] hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Rarity chips + Sort selector + summary */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--px-card-border)]/45 pt-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {RARITY_FILTER_OPTIONS.map((rar) => {
                      const active = weaponRarity === rar.id;
                      const hex = rar.id === 'all' ? '#f59e0b' : RARITY_META[rar.id].hex;
                      return (
                        <button
                          key={rar.id}
                          type="button"
                          data-active={active ? 'true' : undefined}
                          onClick={() => setWeaponRarity(rar.id)}
                          className={`px-btn text-[11px] ${active ? 'px-btn-accent' : ''}`}
                        >
                          <span
                            className="h-2 w-2 border border-black/50"
                            style={{ backgroundColor: hex }}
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
                      <span className="text-[11px] font-black text-[var(--px-muted)]">排序</span>
                      {WEAPON_SORT_OPTIONS.map((opt) => {
                        const active = weaponSort === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            data-active={active ? 'true' : undefined}
                            onClick={() => setWeaponSort(opt.id)}
                            className={`px-btn text-[11px] ${active ? 'px-btn-accent' : ''}`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="text-[11px] font-bold text-[var(--px-muted)] tabular-nums">
                      已匹配{' '}
                      <span className="font-mono font-black text-amber-300">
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
                <div className="px-card flex flex-col items-center justify-center border-dashed py-16 text-center">
                  <div className="mb-2 opacity-80">
                    <PixelUiIcon name="sword" size={28} />
                  </div>
                  <p className="text-sm font-bold text-[var(--px-fg)]">未找到匹配的武器</p>
                  <p className="mt-1 text-xs text-[var(--px-muted)]">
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
                        className="px-btn px-btn-accent px-6 py-2 text-xs sm:text-sm"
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
            <div className="space-y-4">
              {/* Biome Selector grouped by Stage 1 / 2 / 3 */}
              <div className="px-card space-y-3 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-black tracking-wide text-amber-300">
                    <PixelUiIcon name="map" size={14} />
                    <span>
                      生态大层（{DUNGEON_BIOMES.length} 生态 × 20 魔物 = {TOTAL_BIOME_ENEMY_COUNT}）
                    </span>
                  </div>
                  <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--px-muted)]" />
                    <input
                      type="text"
                      value={enemyQuery}
                      onChange={(e) => setEnemyQuery(e.target.value)}
                      placeholder="全局搜索480种怪物名 / 技能 / 生态..."
                      className="w-full border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] py-1.5 pl-8 pr-8 text-xs font-bold text-[var(--px-fg)] placeholder-[var(--px-muted)] focus:border-[var(--px-accent)] focus:outline-none"
                    />
                    {enemyQuery && (
                      <button
                        type="button"
                        onClick={() => setEnemyQuery('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--px-muted)] hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {([1, 2, 3] as DungeonStage[]).map((stage) => (
                  <div key={stage} className="space-y-1.5">
                    <div className="text-[11px] font-black uppercase tracking-wider text-[var(--px-muted)]">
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
                            data-active={active ? 'true' : undefined}
                            onClick={() => {
                              setEnemyQuery('');
                              setSelectedBiomeStyle(biome.backdropStyle);
                            }}
                            className={`px-btn ${active ? 'px-btn-accent' : ''}`}
                          >
                            <PixelUiIcon name={BIOME_ICON_MAP[biome.backdropStyle]} size={13} />
                            <span>{biome.name}</span>
                            {biome.isSecret && (
                              <span className="border border-[var(--px-ink)] bg-black/35 px-1 text-[9px] font-black text-amber-200">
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
                <div
                  className="px-card p-4"
                  style={{
                    backgroundColor: selectedBiome.palette.skyTop,
                    backgroundImage: `linear-gradient(180deg, ${selectedBiome.palette.skyTop} 0%, ${selectedBiome.palette.skyTop} 60%, ${selectedBiome.palette.skyMid} 60%, ${selectedBiome.palette.skyMid} 100%)`,
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[#140e22]/85 shadow-[inset_0_2px_0_rgba(0,0,0,0.65),inset_0_-1px_0_rgba(255,255,255,0.2)]">
                          <PixelUiIcon
                            name={BIOME_ICON_MAP[selectedBiome.backdropStyle]}
                            size={24}
                          />
                        </div>
                        <h3 className="text-lg font-black text-white">{selectedBiome.name}</h3>
                        <span className="text-xs font-semibold text-white/75">
                          {selectedBiome.enName}
                        </span>
                        <span className="px-plate text-[10px]">
                          第 {selectedBiome.stage} 大层
                        </span>
                        {selectedBiome.isSecret && (
                          <span className="px-plate inline-flex items-center gap-1 border-amber-300 text-[10px] text-amber-200">
                            <PixelUiIcon name="star" size={11} />
                            <span>隐藏秘境</span>
                          </span>
                        )}
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-bold text-white/85">
                        <PixelUiIcon name="crown" size={12} />
                        <span>
                          守关 Boss：
                          {selectedBiome.bossPool
                            .map((b) => `${stripOsEmojis(b.name)}（${b.subtitle}）`)
                            .join(' / ')}
                        </span>
                      </p>
                    </div>
                    <div className="px-plate text-xs text-emerald-200">
                      原生怪物：{displayedEnemies.length} 种
                    </div>
                  </div>
                </div>
              ) : (
                <div className="px-card flex items-center justify-between px-4 py-2 text-xs font-bold text-emerald-200">
                  <span>
                    全生态检索 “{enemyQuery.trim()}” — 共找到 {displayedEnemies.length} 种魔物
                  </span>
                  <button
                    type="button"
                    onClick={() => setEnemyQuery('')}
                    className="px-btn"
                  >
                    返回单生态视图
                  </button>
                </div>
              )}

              {/* Enemy Grid */}
              {displayedEnemies.length === 0 ? (
                <div className="px-card flex flex-col items-center justify-center border-dashed py-14 text-center">
                  <p className="text-sm font-bold text-[var(--px-fg)]">未找到匹配的生态怪物</p>
                  <p className="mt-1 text-xs text-[var(--px-muted)]">可尝试搜索怪物名、技能名或生态名称</p>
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
            <div className="space-y-3">
              {/* Discovery Progress + Active Run Synergy Overview */}
              <div className="px-card space-y-2.5 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <PixelUiIcon name="crown" size={16} />
                    <h3 className="text-xs font-black text-[var(--px-head-fg)] sm:text-sm">
                      圣物收集进度与当前构筑
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                    {ownedRelics.length > 0 && (
                      <span className="px-plate border-emerald-400/80 text-emerald-200">
                        <PixelUiIcon name="check" size={11} />
                        <span>
                          局内持有 {ownedRelics.length}/{discoveryStats.total}
                        </span>
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveTab('synergies')}
                      className="px-btn text-[11px]"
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
                  <div className="space-y-2 border-t border-[var(--px-card-border)]/45 pt-2">
                    {activeResonances.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="font-black text-amber-300">✦ 局内流派共鸣：</span>
                        {activeResonances.map((res) => (
                          <button
                            key={res.id}
                            type="button"
                            onClick={() => {
                              setSynergyFilter('all');
                              setSynergyQuery(res.meta.name);
                              setActiveTab('synergies');
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 border px-2 py-0.5 font-black transition hover:brightness-115"
                            style={{
                              backgroundColor: res.meta.badgeBg,
                              borderColor: res.activeTier > 0 ? res.meta.badgeBorder : 'rgba(148,163,184,0.45)',
                              color: res.meta.badgeText,
                            }}
                          >
                            <span>{res.meta.name}</span>
                            <span className="font-mono text-[10px]">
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
                  <p className="text-[11px] font-bold text-[var(--px-muted)]">
                    ◆ 探索宝箱房、击败精英与大层 Boss 可三选一获取圣物；凑齐同流派 2 件 / 4 件自动激活高阶共鸣。
                  </p>
                )}
              </div>

              {/* Compact Rarity Filter Pills + Synergy Filter + Instant Search */}
              <div className="px-card space-y-2 p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {/* Rarity Filter Pills */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {RELIC_RARITY_FILTERS.map((f) => {
                      const active = relicRarityFilter === f.id;
                      const hex = f.id === 'all' ? '#f59e0b' : RELIC_RARITY_META[f.id].hex;
                      const bucket = f.id === 'all' ? null : discoveryStats.byRarity[f.id];
                      const countText = bucket
                        ? `${bucket.discovered}/${bucket.total}`
                        : `${discoveryStats.discovered}/${discoveryStats.total}`;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          data-active={active ? 'true' : undefined}
                          onClick={() => setRelicRarityFilter(f.id)}
                          className={`px-btn text-xs ${active ? 'px-btn-accent' : ''}`}
                        >
                          <span
                            className="h-2 w-2 border border-black/50"
                            style={{ backgroundColor: hex }}
                          />
                          <span>{f.label}</span>
                          <span className="font-mono text-[10px] opacity-80">({countText})</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Instant Search Input */}
                  <div className="relative min-w-[210px] flex-1 sm:max-w-xs">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--px-muted)]" />
                    <input
                      type="text"
                      value={relicQuery}
                      onChange={(e) => setRelicQuery(e.target.value)}
                      placeholder="搜索遗物名 / 效果 / 流派羁绊..."
                      className="w-full border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] py-1.5 pl-8 pr-8 text-xs font-bold text-[var(--px-fg)] placeholder-[var(--px-muted)] focus:border-[var(--px-accent)] focus:outline-none"
                    />
                    {relicQuery && (
                      <button
                        type="button"
                        onClick={() => setRelicQuery('')}
                        aria-label="清空遗物搜索"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--px-muted)] hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Synergy Filter Row + Matched Counter */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--px-card-border)]/45 pt-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      data-active={relicSynergyFilter === 'all' ? 'true' : undefined}
                      onClick={() => setRelicSynergyFilter('all')}
                      className={`px-btn text-[11px] ${relicSynergyFilter === 'all' ? 'px-btn-accent' : ''}`}
                    >
                      全流派
                    </button>
                    {DUNGEON_BUILD_SYNERGIES.map((syn) => {
                      const active = relicSynergyFilter === syn.id;
                      return (
                        <button
                          key={syn.id}
                          type="button"
                          data-active={active ? 'true' : undefined}
                          onClick={() => setRelicSynergyFilter(syn.id)}
                          className={`px-btn text-[11px] ${active ? 'px-btn-accent' : ''}`}
                        >
                          <PixelUiIcon name={syn.icon} size={12} />
                          <span>{syn.shortName}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="text-[11px] font-bold text-[var(--px-muted)]">
                    显示{' '}
                    <span className="font-mono font-black text-amber-300">
                      {filteredRelics.length}
                    </span>{' '}
                    / {DUNGEON_RELICS.length} 件圣物
                  </div>
                </div>
              </div>

              {/* Relic Grid */}
              {filteredRelics.length === 0 ? (
                <div className="px-card flex flex-col items-center justify-center border-dashed py-12 text-center">
                  <div className="mb-2 opacity-80">
                    <PixelUiIcon name="sparkle" size={26} />
                  </div>
                  <p className="text-sm font-bold text-[var(--px-fg)]">未找到符合条件的圣物</p>
                  <p className="mt-1 text-xs text-[var(--px-muted)]">
                    试试切换品质、流派筛选或清空搜索关键词
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setRelicRarityFilter('all');
                      setRelicSynergyFilter('all');
                      setRelicQuery('');
                    }}
                    className="px-btn px-btn-accent mt-3 text-xs"
                  >
                    重置圣物筛选
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 [[data-px-fullscreen=true]_&]:xl:grid-cols-4">
                  {filteredRelics.map((relic) => {
                    const meta = RELIC_RARITY_META[relic.rarity];
                    const synMeta = RELIC_SYNERGY_META[relic.synergy];
                    const isOwned = ownedSet.has(relic.id);
                    const isDiscovered = discoveredSet.has(relic.id);

                    return (
                      <div
                        key={relic.id}
                        className={`px-card relative flex flex-col justify-between p-3 transition ${
                          isOwned
                            ? 'ring-2 ring-emerald-400/90'
                            : isDiscovered
                              ? ''
                              : 'opacity-85'
                        }`}
                        style={{
                          borderColor: isDiscovered ? meta.hex : 'rgba(100, 116, 139, 0.55)',
                        }}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <div
                                className="relative flex h-10 w-10 shrink-0 items-center justify-center border-2 bg-[#140e22] shadow-[inset_0_2px_0_rgba(0,0,0,0.65),inset_0_-1px_0_rgba(255,255,255,0.16)]"
                                style={{
                                  borderColor: isDiscovered ? relic.accent : '#475569',
                                }}
                              >
                                <span className={isDiscovered ? '' : 'opacity-45 grayscale'}>
                                  <PixelUiIcon name={RELIC_ICON_MAP[relic.id]} size={22} />
                                </span>
                                {!isDiscovered && (
                                  <span className="absolute -bottom-1 -right-1 border border-[var(--px-ink)] bg-[#0f172a] p-0.5">
                                    <PixelUiIcon name="lock" size={9} />
                                  </span>
                                )}
                              </div>
                              <div className="min-w-0">
                                <h4 className="truncate text-sm font-black text-[var(--px-head-fg)]">
                                  {relic.name}
                                </h4>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1">
                                  <span
                                    className={`inline-block border px-1.5 py-0.5 text-[10px] font-black ${meta.badgeClass}`}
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
                                    className="inline-flex cursor-pointer items-center gap-0.5 border px-1.5 py-0.5 text-[10px] font-black transition hover:brightness-115"
                                    style={{
                                      backgroundColor: synMeta.badgeBg,
                                      borderColor: synMeta.badgeBorder,
                                      color: synMeta.badgeText,
                                    }}
                                  >
                                    <span>◆ {synMeta.shortName}</span>
                                  </button>
                                </div>
                              </div>
                            </div>

                            <div className="flex shrink-0 flex-col items-end gap-1">
                              {isOwned ? (
                                <span className="px-plate border-emerald-400 text-[10px] text-emerald-200">
                                  <PixelUiIcon name="check" size={11} />
                                  <span>已持有</span>
                                </span>
                              ) : isDiscovered ? (
                                <span className="px-plate border-amber-400/80 text-[10px] text-amber-200">
                                  <span>★ 已收录</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 border border-slate-600/70 bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-400">
                                  <PixelUiIcon name="lock" size={10} />
                                  <span>未收录</span>
                                </span>
                              )}
                            </div>
                          </div>

                          <div
                            className="mt-2 border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-2.5 py-1.5 text-xs font-extrabold"
                            style={{ color: relic.accent }}
                          >
                            <PixelUiIcon name="sparkle" size={12} className="mr-1" />
                            {relic.shortStat}
                          </div>

                          <p className="mt-1.5 text-xs leading-relaxed text-[var(--px-fg)]/85">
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
            <div className="space-y-3">
              {/* Top Filter, Live Discovery Bar & Search */}
              <div className="px-card space-y-2.5 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <PixelUiIcon name="star" size={16} />
                    <h3 className="text-xs font-black text-[var(--px-head-fg)] sm:text-sm">
                      流派羁绊配方图鉴（2 件激活 · 4 件满阶质变）
                    </h3>
                  </div>

                  <div className="relative min-w-[210px] flex-1 sm:max-w-xs">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--px-muted)]" />
                    <input
                      type="text"
                      value={synergyQuery}
                      onChange={(e) => setSynergyQuery(e.target.value)}
                      placeholder="搜索流派羁绊 / 遗物配方 / 职业..."
                      className="w-full border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] py-1.5 pl-8 pr-8 text-xs font-bold text-[var(--px-fg)] placeholder-[var(--px-muted)] focus:border-[var(--px-accent)] focus:outline-none"
                    />
                    {synergyQuery && (
                      <button
                        type="button"
                        onClick={() => setSynergyQuery('')}
                        aria-label="清空流派搜索"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--px-muted)] hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Live Discovery Progress Bar */}
                <RelicDiscoveryProgressBar stats={discoveryStats} compact />

                {/* Filter Pills + Legend */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--px-card-border)]/45 pt-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      data-active={synergyFilter === 'all' ? 'true' : undefined}
                      onClick={() => setSynergyFilter('all')}
                      className={`px-btn text-xs ${synergyFilter === 'all' ? 'px-btn-accent' : ''}`}
                    >
                      <PixelUiIcon name="star" size={12} />
                      <span>全部流派</span>
                      <span className="font-mono text-[10px] opacity-80">({synergyCounts.all})</span>
                    </button>
                    <button
                      type="button"
                      data-active={synergyFilter === 'craftable' ? 'true' : undefined}
                      onClick={() => setSynergyFilter('craftable')}
                      className={`px-btn text-xs ${synergyFilter === 'craftable' ? 'px-btn-accent' : ''}`}
                    >
                      <PixelUiIcon name="trophy" size={12} />
                      <span>已解锁≥2件</span>
                      <span className="font-mono text-[10px] opacity-80">
                        ({synergyCounts.craftable})
                      </span>
                    </button>
                    {ownedRelics.length > 0 && (
                      <button
                        type="button"
                        data-active={synergyFilter === 'active' ? 'true' : undefined}
                        onClick={() => setSynergyFilter('active')}
                        className={`px-btn text-xs ${synergyFilter === 'active' ? 'px-btn-accent' : ''}`}
                      >
                        <PixelUiIcon name="check" size={12} />
                        <span>局内已激活</span>
                        <span className="font-mono text-[10px] opacity-80">
                          ({synergyCounts.active})
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold text-[var(--px-muted)]">
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <span>■</span>
                      <span>绿框：局内持有</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <span>★</span>
                      <span>金框：图鉴已收录</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-400">
                      <PixelUiIcon name="lock" size={10} />
                      <span>暗影：未收录</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Build Synergy Recipe Cards */}
              {filteredSynergyEntries.length === 0 ? (
                <div className="px-card flex flex-col items-center justify-center border-dashed py-12 text-center">
                  <div className="mb-2 opacity-80">
                    <PixelUiIcon name="star" size={26} />
                  </div>
                  <p className="text-sm font-bold text-[var(--px-fg)]">未找到匹配的流派羁绊</p>
                  <p className="mt-1 text-xs text-[var(--px-muted)]">
                    试试切换筛选条件或清空关键词
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSynergyFilter('all');
                      setSynergyQuery('');
                    }}
                    className="px-btn px-btn-accent mt-3 text-xs"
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

        {/* ======================== Footer Hint ======================== */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-t-[3px] border-[var(--px-ink)] bg-[var(--px-head-bg)] px-3.5 py-1 text-[11px] font-bold text-[var(--px-muted)] sm:px-5">
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <span>全职业：</span>
            {FURRY_CLASSES.map((c, idx) => (
              <span key={c.id} className="inline-flex items-center gap-1">
                {idx > 0 && <span className="opacity-50">·</span>}
                <PixelUiIcon name={CLASS_NAME_MAP[c.id].icon} size={12} />
                <span>{c.name}</span>
              </span>
            ))}
          </span>
          <span className="text-[var(--px-head-fg)]">《福瑞的地牢冒险》 · 古籍图鉴</span>
        </div>
      </div>
    </div>
  );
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
      className="px-card flex flex-col justify-between overflow-hidden p-0 transition hover:brightness-106"
      style={{
        borderColor: medal === 'none' ? biome.palette.rockTrim : medalMeta.borderHex,
      }}
    >
      <div>
        {/* Biome Header Strip */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--px-ink)] px-3 py-2"
          style={{
            backgroundColor: biome.palette.skyTop,
            backgroundImage: `linear-gradient(180deg, ${biome.palette.skyTop} 0%, ${biome.palette.skyMid} 100%)`,
          }}
        >
          <div className="flex min-w-0 items-center gap-2">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center border-2 bg-[#140e22]/85 shadow-[inset_0_2px_0_rgba(0,0,0,0.65),inset_0_-1px_0_rgba(255,255,255,0.18)]"
              style={{ borderColor: biome.palette.rockTrim }}
            >
              <PixelUiIcon name={BIOME_ICON_MAP[biome.backdropStyle]} size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[10px] font-black text-white/70">
                  #{String(index).padStart(2, '0')}
                </span>
                <h4 className="truncate text-sm font-black text-white">{biome.name}</h4>
                <span className="border border-white/25 bg-black/45 px-1.5 py-0.5 text-[10px] font-bold text-slate-200">
                  第 {biome.stage} 大层
                </span>
                {biome.isSecret && (
                  <span className="inline-flex items-center gap-0.5 border border-amber-300/75 bg-amber-950/80 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
                    <PixelUiIcon name="star" size={10} />
                    <span>隐藏</span>
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-amber-200/95">
                <PixelUiIcon name="sparkle" size={11} />
                <span>{script.combatBadge}</span>
              </div>
            </div>
          </div>

          {/* Hall of Gods Highest Medal Badge + 3-tier pips */}
          <div className="flex shrink-0 flex-col items-end gap-1">
            <span
              className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[11px] font-black ${medalMeta.badgeClass}`}
            >
              <PixelUiIcon name={medalMeta.icon} size={12} />
              <span>{medalMeta.shortLabel}</span>
            </span>
            <div className="flex items-center gap-1 text-[9px] font-black">
              <span
                className={`border px-1 ${
                  record?.attuned
                    ? 'border-amber-400/80 bg-amber-900/80 text-amber-200'
                    : 'border-slate-600/60 bg-black/45 text-slate-500'
                }`}
              >
                调
              </span>
              <span
                className={`border px-1 ${
                  record?.ascended
                    ? 'border-sky-400/80 bg-sky-900/80 text-sky-200'
                    : 'border-slate-600/60 bg-black/45 text-slate-500'
                }`}
              >
                升
              </span>
              <span
                className={`border px-1 ${
                  record?.radiant
                    ? 'border-yellow-300 bg-yellow-700/90 text-yellow-100'
                    : 'border-slate-600/60 bg-black/45 text-slate-500'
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
                  className="flex flex-wrap items-center justify-between gap-1.5 border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-2 py-1"
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 border border-white/50"
                      style={{ backgroundColor: boss.primaryColor }}
                    />
                    <span className="truncate text-xs font-black text-[var(--px-head-fg)]">
                      {boss.cleanName}
                    </span>
                    <span className="truncate text-[10px] font-semibold text-[var(--px-muted)]">
                      {boss.subtitle}
                    </span>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 border px-1.5 py-0.5 text-[10px] font-bold ${archMeta.badgeClass}`}
                  >
                    <PixelUiIcon name={archMeta.icon} size={10} />
                    <span>{archMeta.label}</span>
                  </span>
                </div>
              );
            })}
          </div>

          {/* Combat Spec Strip */}
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
            <span className="inline-flex items-center gap-1 border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-0.5 text-slate-200">
              <PixelUiIcon name={moveMeta.icon} size={11} />
              <span>{moveMeta.label}</span>
            </span>
            <span className="border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-0.5 font-mono text-emerald-300">
              血量 ×{script.hpMult.toFixed(2)}
            </span>
            <span className="border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-0.5 font-mono text-sky-300">
              节奏 ×{script.tempoMult.toFixed(2)}
            </span>
            {script.shieldCoreCount > 0 && (
              <span className="inline-flex items-center gap-1 border border-fuchsia-400/50 bg-fuchsia-950/60 px-1.5 py-0.5 text-fuchsia-200">
                <PixelUiIcon name="shield" size={11} />
                <span>护盾星核 ×{script.shieldCoreCount}</span>
              </span>
            )}
          </div>

          {/* P1 / P2 / P3 Signature Skill Cycles */}
          <div className="space-y-1 border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] p-2 text-[11px]">
            <BossPhaseRow phase="P1" labelClass="bg-emerald-900/80 text-emerald-200 border-emerald-500/50" moves={p1Moves} />
            <BossPhaseRow phase="P2" labelClass="bg-amber-900/80 text-amber-200 border-amber-500/50" moves={p2Moves} />
            <BossPhaseRow phase="P3" labelClass="bg-rose-900/80 text-rose-200 border-rose-500/50" moves={p3Moves} />
          </div>

          {/* Counterplay Tactical Tip */}
          <div className="border-2 border-amber-500/45 bg-amber-950/35 px-2.5 py-2">
            <div className="flex items-center gap-1 text-[11px] font-black text-amber-300">
              <PixelUiIcon name="guide" size={12} />
              <span>破解攻略</span>
            </div>
            <p className="mt-0.5 text-[11px] leading-relaxed text-amber-100/90">{tip}</p>
          </div>
        </div>
      </div>

      {/* Personal Record Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-[var(--px-ink)] bg-[#120d21]/90 px-3 py-1.5 text-[10px] font-bold text-[var(--px-muted)]">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1">
            <PixelUiIcon name="sword" size={11} />
            <span>
              击败 <span className="font-mono font-black text-emerald-300">{clears}</span> / 挑战{' '}
              <span className="font-mono font-black text-slate-200">{attempts}</span>
            </span>
          </span>
          <span className="inline-flex items-center gap-1">
            <PixelUiIcon name="clock" size={11} />
            <span>
              最快{' '}
              <span className="font-mono font-black text-sky-300">
                {bestTimeMs !== null ? formatBossTimeMs(bestTimeMs) : '--'}
              </span>
            </span>
          </span>
        </div>

        {bestBindings > 0 ? (
          <span className="inline-flex items-center gap-1 border border-rose-400/50 bg-rose-950/60 px-1.5 py-0.5 text-rose-200">
            <PixelUiIcon name="warning" size={10} />
            <span>最高 {bestBindings} 束缚</span>
          </span>
        ) : (
          <span className="text-[10px] opacity-75">众神殿堂可随时单挑练招</span>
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
        className={`mt-0.5 shrink-0 border px-1 py-0.2 font-mono text-[9px] font-black ${labelClass}`}
      >
        {phase}
      </span>
      <div className="flex flex-wrap gap-1">
        {moves.map((move) => (
          <span
            key={move}
            className="border border-white/10 bg-black/35 px-1.5 py-0.5 text-[10px] font-bold text-[var(--px-fg)]"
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
      className="px-card flex flex-col justify-between p-3 transition hover:brightness-108"
      style={{ borderColor: rarityMeta.hex }}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center border-2 bg-[#140e22] shadow-[inset_0_2px_0_rgba(0,0,0,0.65),inset_0_-1px_0_rgba(255,255,255,0.16)]"
              style={{ borderColor: weapon.colorOuter }}
            >
              <PixelUiIcon name={resolveWeaponIcon(weapon)} size={22} />
            </div>
            <div className="min-w-0">
              <h4 className="truncate text-sm font-black text-[var(--px-head-fg)]">{weapon.name}</h4>
              <div className="truncate text-[10px] font-medium text-[var(--px-muted)]">
                {weapon.enName}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-end gap-1">
            <span
              className={`border px-1.5 py-0.5 text-[10px] font-black ${rarityMeta.badgeClass}`}
            >
              {rarityMeta.label}
            </span>
            <span
              className={`inline-flex items-center gap-1 border px-1.5 py-0.5 text-[10px] font-bold ${classMeta.badge}`}
            >
              <PixelUiIcon name={classMeta.icon} size={11} />
              <span>{classMeta.short}</span>
            </span>
          </div>
        </div>

        {/* Stats Row */}
        <div className="mt-2 grid grid-cols-3 gap-1.5 text-center text-[11px]">
          <div className="border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-1">
            <div className="text-[9px] text-[var(--px-muted)]">伤害</div>
            <div className="font-mono font-black tabular-nums text-rose-300">
              {weapon.damage}
              {weapon.projectileCount && weapon.projectileCount > 1
                ? `×${weapon.projectileCount}`
                : ''}
            </div>
          </div>
          <div className="border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-1">
            <div className="text-[9px] text-[var(--px-muted)]">冷却</div>
            <div className="font-mono font-black tabular-nums text-sky-300">{cdSec}s</div>
          </div>
          <div className="border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-1">
            <div className="text-[9px] text-[var(--px-muted)]">射程</div>
            <div className="font-mono font-black tabular-nums text-amber-300">
              {effectiveRange}px
            </div>
          </div>
        </div>

        {/* Telemetry Pills: DPS, Range/Speed, Archetype */}
        <div className="mt-2 flex flex-wrap items-center gap-1">
          <span className="inline-flex items-center border border-emerald-400/70 bg-emerald-950/75 px-1.5 py-0.5 font-mono text-[10px] font-black tabular-nums text-emerald-200">
            DPS {dpsText}
          </span>
          <span className="inline-flex items-center border border-sky-400/55 bg-sky-950/65 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
            {insight.rangeTier} · {insight.speedLabel}
          </span>
          {insight.archetypeTags.slice(0, 2).map((tag) => (
            <span
              key={tag}
              className="border border-violet-400/45 bg-violet-950/55 px-1.5 py-0.5 text-[10px] font-bold text-violet-200"
            >
              {tag}
            </span>
          ))}
        </div>

        {/* Quirk Summary Strip */}
        {insight.quirkSummary && (
          <div className="mt-2 flex items-start gap-1.5 border border-amber-400/55 bg-amber-950/45 px-2 py-1 text-[10px] font-bold leading-snug text-amber-200">
            <PixelUiIcon name="sparkle" size={11} className="mt-0.5 shrink-0" />
            <span>特质 · {insight.quirkSummary}</span>
          </div>
        )}

        <p className="mt-2 text-xs leading-relaxed text-[var(--px-fg)]/85">{weapon.desc}</p>
      </div>

      {/* Special tags & Combo badges */}
      <div className="mt-2 flex flex-wrap gap-1">
        {insight.comboMatches.map((combo) => (
          <span
            key={combo.id}
            title={combo.partnerHint}
            className="inline-flex items-center gap-1 border border-fuchsia-400/60 bg-fuchsia-950/65 px-1.5 py-0.5 text-[10px] font-black text-fuchsia-200"
          >
            <PixelUiIcon name="star" size={10} />
            <span>联动: {combo.name}</span>
          </span>
        ))}
        {clearUses > 0 && (
          <span className="inline-flex items-center gap-1 border border-amber-300/75 bg-amber-900/70 px-1.5 py-0.5 text-[10px] font-black tabular-nums text-amber-100">
            <PixelUiIcon name="trophy" size={10} />
            <span>通关使用 ×{clearUses}</span>
          </span>
        )}
        {weapon.isStarter && (
          <span className="border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
            初始武器
          </span>
        )}
        {weapon.supportsPogo && (
          <span className="border border-amber-500/40 bg-amber-950/60 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
            可下劈弹跳
          </span>
        )}
        {weapon.homing && (
          <span className="border border-indigo-400/40 bg-indigo-950/60 px-1.5 py-0.5 text-[10px] font-bold text-indigo-200">
            追踪制导
          </span>
        )}
        {weapon.pierce && weapon.pierce > 0 && (
          <span className="border border-cyan-400/40 bg-cyan-950/60 px-1.5 py-0.5 text-[10px] font-bold text-cyan-200">
            穿透 {weapon.pierce}
          </span>
        )}
        {weapon.chainJumps && weapon.chainJumps > 0 && (
          <span className="border border-yellow-400/40 bg-yellow-950/60 px-1.5 py-0.5 text-[10px] font-bold text-yellow-200">
            连锁 {weapon.chainJumps}
          </span>
        )}
        {weapon.burn && (
          <span className="border border-orange-400/40 bg-orange-950/60 px-1.5 py-0.5 text-[10px] font-bold text-orange-200">
            灼烧
          </span>
        )}
        {weapon.rainbow && (
          <span className="border border-fuchsia-400/40 bg-fuchsia-950/60 px-1.5 py-0.5 text-[10px] font-bold text-fuchsia-200">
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
    <div className="px-card flex flex-col justify-between p-3.5 transition hover:brightness-108">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            {/* Color-coded recessed arcane pixel creature emblem */}
            <div
              className="relative flex h-10 w-10 shrink-0 items-center justify-center border-2 p-0.5 shadow-[inset_0_2px_0_rgba(0,0,0,0.5),inset_0_-1px_0_rgba(255,255,255,0.18)]"
              style={{
                backgroundColor: enemy.skin.primary,
                backgroundImage: `linear-gradient(180deg, ${enemy.skin.primary} 0%, ${enemy.skin.primary} 56%, ${enemy.skin.secondary} 56%, ${enemy.skin.secondary} 100%)`,
                borderColor: enemy.skin.accent,
              }}
            >
              <div className="flex h-full w-full items-center justify-center bg-[#0d0917]/55">
                <PixelUiIcon name={arch.icon} size={20} />
              </div>
            </div>
            <div className="min-w-0">
              <h4 className="truncate text-sm font-black text-[var(--px-head-fg)]">{enemy.name}</h4>
              <div className="mt-0.5 flex flex-wrap items-center gap-1">
                <span
                  className={`border px-1.5 py-0.5 text-[10px] font-bold ${arch.badgeClass}`}
                >
                  {arch.role}
                </span>
                <span className="border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                  {arch.aerial ? '空中' : '地面'}
                </span>
              </div>
            </div>
          </div>

          {showBiomeBadge && (
            <span className="px-plate inline-flex shrink-0 items-center gap-1 text-[10px]">
              <PixelUiIcon name={BIOME_ICON_MAP[biome.backdropStyle]} size={12} />
              <span>{biome.name}</span>
            </span>
          )}
        </div>

        {/* Base HP / Speed / Bullet Cadence */}
        <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center text-[11px]">
          <div className="border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-1">
            <div className="text-[9px] text-[var(--px-muted)]">基础生命</div>
            <div className="font-mono font-black text-emerald-300">{estHp}</div>
          </div>
          <div className="border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-1">
            <div className="text-[9px] text-[var(--px-muted)]">移速</div>
            <div className="font-mono font-black text-sky-300">{estSpeed}</div>
          </div>
          <div className="border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-1">
            <div className="text-[9px] text-[var(--px-muted)]">技能冷却</div>
            <div className="font-mono font-black text-amber-300">
              {(enemy.combat.cooldownMs / 1000).toFixed(1)}s
            </div>
          </div>
        </div>

        {/* Signature Skill */}
        <div className="mt-2.5 border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] p-2">
          <div className="flex items-center justify-between gap-1 text-[11px] font-black text-amber-200">
            <span className="inline-flex items-center gap-1">
              <PixelUiIcon name="sparkle" size={12} />
              <span>招牌技 · {skill.name}</span>
            </span>
            <span
              className="h-2.5 w-2.5 shrink-0 border border-white/50"
              style={{ backgroundColor: enemy.combat.projColor }}
              title="弹幕主色"
            />
          </div>
          <p className="mt-1 text-[11px] leading-snug text-[var(--px-fg)]/85">{skill.desc}</p>
        </div>
      </div>

      {/* Biome Flavor */}
      <p className="mt-2 text-[11px] italic text-[var(--px-muted)]">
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
        <span className="inline-flex items-center gap-1.5 font-black text-amber-200">
          <PixelUiIcon name="sparkle" size={13} />
          <span>
            已图鉴收录{' '}
            <span className="font-mono text-amber-300">
              {stats.discovered} / {stats.total}
            </span>{' '}
            · <span className="font-mono text-yellow-200">{stats.percent}%</span>
          </span>
        </span>

        {!compact && (
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
            {RELIC_RARITY_ORDER.map((rarity) => {
              const meta = RELIC_RARITY_META[rarity];
              const bucket = stats.byRarity[rarity];
              return (
                <span
                  key={rarity}
                  className="inline-flex items-center gap-1 border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-0.5 text-slate-200"
                >
                  <span
                    className="h-2 w-2 border border-black/50"
                    style={{ backgroundColor: meta.hex }}
                  />
                  <span className="text-[var(--px-muted)]">{meta.label}</span>
                  <span className="font-mono font-black" style={{ color: meta.hex }}>
                    {bucket.discovered}/{bucket.total}
                  </span>
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Crisp 16-bit Pixel Progress Bar */}
      <div className="relative h-2.5 w-full overflow-hidden border-2 border-[var(--px-ink)] bg-[#0b0815] shadow-[inset_0_2px_0_rgba(0,0,0,0.65)]">
        <div
          className="h-full transition-[width] duration-200"
          style={{
            width: `${stats.percent}%`,
            backgroundImage: 'linear-gradient(90deg, #d97706 0%, #f59e0b 55%, #fde047 100%)',
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.45)',
          }}
        />
        <span className="pointer-events-none absolute inset-y-0 left-1/4 w-px bg-black/45" />
        <span className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-black/45" />
        <span className="pointer-events-none absolute inset-y-0 left-3/4 w-px bg-black/45" />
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
      className={`px-card flex flex-col justify-between overflow-hidden p-0 transition ${
        activeTier === 4
          ? 'ring-2 ring-yellow-300/90'
          : activeTier === 2
            ? 'ring-2 ring-emerald-400/80'
            : ''
      }`}
      style={{ borderColor: synergy.accent }}
    >
      <div>
        {/* Synergy Header Strip */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--px-ink)] px-3 py-2"
          style={{
            backgroundColor: synergy.badgeBg,
            backgroundImage: `linear-gradient(180deg, ${synergy.badgeBg} 0%, rgba(16, 12, 26, 0.92) 100%)`,
          }}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center border-2 bg-[#140e22]/90 shadow-[inset_0_2px_0_rgba(0,0,0,0.65),inset_0_-1px_0_rgba(255,255,255,0.2)]"
              style={{ borderColor: synergy.accent }}
            >
              <PixelUiIcon name={synergy.icon} size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h4 className="truncate text-sm font-black text-white">{synergy.name}</h4>
                <span
                  className="border px-1.5 py-0.5 text-[10px] font-black"
                  style={{
                    backgroundColor: 'rgba(9, 8, 15, 0.65)',
                    borderColor: synergy.badgeBorder,
                    color: synergy.badgeText,
                  }}
                >
                  ◆ {synergy.tag}
                </span>
              </div>
              <div className="mt-0.5 truncate text-[10px] font-bold text-white/80">
                推荐职业：{synergy.recommendedClasses}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-end gap-1">
            {activeTier > 0 ? (
              <span className="px-plate border-emerald-400 text-[10px] text-emerald-200">
                <PixelUiIcon name="check" size={11} />
                <span>★ 局内 {activeTier} 件激活</span>
              </span>
            ) : ownedCount > 0 ? (
              <span className="px-plate border-sky-400/80 text-[10px] text-sky-200">
                <span>局内 {ownedCount}/2 待激活</span>
              </span>
            ) : null}
            <span
              className={`border px-1.5 py-0.5 font-mono text-[10px] font-black ${
                discoveredCount >= 2
                  ? 'border-amber-300/85 bg-amber-900/75 text-amber-100'
                  : 'border-slate-500/60 bg-black/55 text-slate-300'
              }`}
            >
              图鉴 {discoveredCount}/{synergy.relicIds.length}
            </span>
          </div>
        </div>

        {/* Body */}
        <div className="space-y-2.5 p-3">
          {/* 2-Piece & 4-Piece Resonance Effects */}
          <div className="space-y-1.5 border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] p-2 text-[11px]">
            <div className="flex items-start gap-2">
              <span
                className={`mt-0.5 shrink-0 border px-1.5 py-0.5 font-mono text-[10px] font-black ${
                  activeTier >= 2
                    ? 'border-emerald-300 bg-emerald-900/85 text-emerald-100'
                    : discoveredCount >= 2
                      ? 'border-amber-400/80 bg-amber-900/75 text-amber-200'
                      : 'border-slate-600/70 bg-slate-900/80 text-slate-400'
                }`}
              >
                ★ 2件共鸣
              </span>
              <span className="leading-snug font-bold text-[var(--px-fg)]">
                {synergy.tier2Desc}
              </span>
            </div>
            <div className="flex items-start gap-2">
              <span
                className={`mt-0.5 shrink-0 border px-1.5 py-0.5 font-mono text-[10px] font-black ${
                  activeTier === 4
                    ? 'border-yellow-300 bg-yellow-800/90 text-yellow-100'
                    : discoveredCount >= 4
                      ? 'border-amber-300/85 bg-amber-900/80 text-amber-100'
                      : 'border-slate-600/70 bg-slate-900/80 text-slate-400'
                }`}
              >
                ✦ 4件满阶
              </span>
              <span className="leading-snug font-bold text-[var(--px-fg)]">
                {synergy.tier4Desc}
              </span>
            </div>
          </div>

          {/* Constituent Relic Recipe Slots */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-black text-[var(--px-muted)]">
              <span>构成圣物配方（点击跳转详情）</span>
              <span className="font-mono text-amber-200">
                任意 2 / 4 件同系即生效
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {relics.map((relic) => {
                const isOwned = ownedSet.has(relic.id);
                const isDiscovered = discoveredSet.has(relic.id);
                const rarityMeta = RELIC_RARITY_META[relic.rarity];

                return (
                  <button
                    key={relic.id}
                    type="button"
                    onClick={() => onInspectRelic(relic.name)}
                    title={`${relic.name}（${rarityMeta.label}）· ${relic.shortStat}`}
                    className={`flex cursor-pointer items-center gap-1.5 border-2 px-2 py-1.5 text-left transition hover:brightness-115 ${
                      isOwned
                        ? 'border-emerald-400 bg-emerald-950/55 text-emerald-100'
                        : isDiscovered
                          ? 'border-amber-400/85 bg-amber-950/35 text-amber-100'
                          : 'border-slate-700/85 bg-[#0b0914]/90 text-slate-400'
                    }`}
                  >
                    <div
                      className={`relative flex h-6 w-6 shrink-0 items-center justify-center border bg-[#140e22] ${
                        isOwned
                          ? 'border-emerald-300'
                          : isDiscovered
                            ? 'border-amber-300/80'
                            : 'border-slate-600/80'
                      }`}
                    >
                      <span className={isDiscovered ? '' : 'opacity-35 grayscale'}>
                        <PixelUiIcon name={RELIC_ICON_MAP[relic.id]} size={14} />
                      </span>
                      {!isDiscovered && (
                        <span className="absolute inset-0 flex items-center justify-center bg-black/45">
                          <PixelUiIcon name="lock" size={10} />
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11px] font-black leading-tight">
                        {relic.name}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1 text-[9px] font-bold">
                        <span
                          className="h-1.5 w-1.5 shrink-0"
                          style={{ backgroundColor: rarityMeta.hex }}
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
          <div className="flex flex-wrap items-center justify-between gap-1.5 border border-[var(--px-ink)] bg-[#140e24]/90 px-2.5 py-1.5 text-[11px]">
            <span className="font-black text-amber-300">
              ◆ 黄金双核 · {synergy.signaturePairTitle}
            </span>
            <span
              className={`font-bold ${
                pairDiscovered ? 'text-yellow-200' : 'text-slate-300'
              }`}
            >
              {pairA.name} + {pairB.name}
              {pairDiscovered ? ' ★' : ''}
            </span>
          </div>

          {/* Practical Combat Tip */}
          <div className="border-2 border-amber-500/45 bg-amber-950/30 px-2.5 py-1.5">
            <div className="flex items-center gap-1 text-[10px] font-black text-amber-300">
              <PixelUiIcon name="guide" size={11} />
              <span>实战构筑技巧</span>
            </div>
            <p className="mt-0.5 text-[11px] leading-relaxed text-amber-100/90">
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
      className={`px-plate inline-flex items-center gap-1 ${
        highlight
          ? 'border-amber-400 text-amber-200'
          : 'text-[var(--px-muted)]'
      }`}
    >
      <span className="text-[10px] opacity-80">{label}</span>
      {icon && <PixelUiIcon name={icon} size={12} />}
      <span>{value}</span>
    </span>
  );
}
