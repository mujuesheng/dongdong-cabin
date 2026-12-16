import { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import {
  FURRY_CLASSES,
  FURRY_WEAPONS,
  RARITY_META,
  RARITY_ORDER,
  TOTAL_WEAPON_COUNT,
  getWarriorRarityRangeMult,
  type FurryClassId,
  type FurryWeaponDef,
  type WeaponRarity,
} from '../lib/furryWeapons';
import {
  DUNGEON_BIOMES,
  type BiomeBackdropStyle,
  type BiomeDef,
  type DungeonStage,
} from '../lib/dungeonBiomes';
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
  DUNGEON_RELICS,
  RELIC_RARITY_META,
  computeRelicBonuses,
  loadDiscoveredRelics,
  type DungeonRelicId,
  type RelicRarity,
} from '../lib/dungeonRelics';

type CodexTab = 'weapons' | 'enemies' | 'relics';
type EnemyArchetype = Exclude<EnemyKind, 'boss'>;

const WEAPONS_PAGE_SIZE = 60;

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
    aerial: true,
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
  const [activeTab, setActiveTab] = useState<CodexTab>('weapons');

  // --- Weapons tab state ---
  const [weaponClass, setWeaponClass] = useState<'all' | FurryClassId>('all');
  const [weaponRarity, setWeaponRarity] = useState<'all' | WeaponRarity>('all');
  const [weaponQuery, setWeaponQuery] = useState('');
  const [weaponVisibleCount, setWeaponVisibleCount] = useState(WEAPONS_PAGE_SIZE);

  // --- Enemies tab state ---
  const [selectedBiomeStyle, setSelectedBiomeStyle] = useState<BiomeBackdropStyle>('forest');
  const [enemyQuery, setEnemyQuery] = useState('');

  // --- Relics tab state ---
  const [relicRarityFilter, setRelicRarityFilter] = useState<'all' | RelicRarity>('all');
  const [discoveredRelics, setDiscoveredRelics] = useState<DungeonRelicId[]>([]);

  // Refresh discovered relics whenever the modal opens
  useEffect(() => {
    if (!open) return;
    setDiscoveredRelics(loadDiscoveredRelics());
  }, [open]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  // Reset weapon pagination when filters change
  useEffect(() => {
    setWeaponVisibleCount(WEAPONS_PAGE_SIZE);
  }, [weaponClass, weaponRarity, weaponQuery]);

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

  // Filtered weapons sorted by rarity desc then class order
  const filteredWeapons = useMemo(() => {
    const q = weaponQuery.trim().toLowerCase();
    return FURRY_WEAPONS.filter((w) => {
      if (weaponClass !== 'all' && w.classId !== weaponClass) return false;
      if (weaponRarity !== 'all' && w.rarity !== weaponRarity) return false;
      if (!q) return true;
      return (
        w.name.toLowerCase().includes(q) ||
        w.enName.toLowerCase().includes(q) ||
        w.desc.toLowerCase().includes(q) ||
        CLASS_NAME_MAP[w.classId].short.includes(q)
      );
    }).sort((a, b) => RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity]);
  }, [weaponClass, weaponRarity, weaponQuery]);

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

  // Filtered relics
  const filteredRelics = useMemo(() => {
    return DUNGEON_RELICS.filter(
      (r) => relicRarityFilter === 'all' || r.rarity === relicRarityFilter
    ).sort((a, b) => {
      const aOwned = ownedSet.has(a.id) ? 1 : 0;
      const bOwned = ownedSet.has(b.id) ? 1 : 0;
      if (aOwned !== bOwned) return bOwned - aOwned;
      return RELIC_RARITY_META[b.rarity].order - RELIC_RARITY_META[a.rarity].order;
    });
  }, [relicRarityFilter, ownedSet]);

  const activeSynergy = useMemo(
    () => (ownedRelics.length > 0 ? computeRelicBonuses(ownedRelics) : null),
    [ownedRelics]
  );

  if (!open) return null;

  return (
    <div
      data-px-theme="dungeon"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#06050c]/88 p-2.5 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="px-modal h-[90vh] w-full max-w-6xl">
        {/* ======================== Header ======================== */}
        <div className="px-modal-head flex-wrap px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] text-[var(--px-accent)]">
              <PixelUiIcon name="book" size={20} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-black tracking-wide text-[var(--px-head-fg)] sm:text-lg">
                福瑞地牢图鉴
              </h2>
              <span className="px-plate text-[10px] sm:text-[11px]">
                {TOTAL_WEAPON_COUNT} 武器 · {TOTAL_BIOME_ENEMY_COUNT} 怪物 · {DUNGEON_RELICS.length} 遗物
              </span>
            </div>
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

        {/* ======================== 3-Tab Switcher ======================== */}
        <div className="flex flex-wrap items-center gap-2 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-4 py-2.5 sm:px-5">
          <button
            type="button"
            data-active={activeTab === 'weapons' ? 'true' : undefined}
            onClick={() => setActiveTab('weapons')}
            className={`px-btn text-xs sm:text-sm ${activeTab === 'weapons' ? 'px-btn-accent' : ''}`}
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
            className={`px-btn text-xs sm:text-sm ${activeTab === 'enemies' ? 'px-btn-accent' : ''}`}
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
            className={`px-btn text-xs sm:text-sm ${activeTab === 'relics' ? 'px-btn-accent' : ''}`}
          >
            <PixelUiIcon name="sparkle" size={14} />
            <span>圣物图鉴</span>
            <span className="border border-[var(--px-ink)] bg-black/35 px-1.5 py-0.5 font-mono text-[10px]">
              {ownedRelics.length > 0
                ? `${ownedRelics.length}/${DUNGEON_RELICS.length}`
                : DUNGEON_RELICS.length}
            </span>
          </button>
        </div>

        {/* ======================== Tab Body ======================== */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          {/* ---------------- TAB 1: WEAPONS ---------------- */}
          {activeTab === 'weapons' && (
            <div className="space-y-4">
              {/* Filter Bar */}
              <div className="px-card space-y-3 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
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
                          className={`px-btn ${active ? 'px-btn-accent' : ''}`}
                        >
                          <PixelUiIcon name={cls.icon} size={14} />
                          <span>{cls.label}</span>
                          <span className="text-[10px] opacity-75">({count})</span>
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
                      placeholder="搜索武器名 / 英文名 / 词条..."
                      className="w-full border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] py-1.5 pl-8 pr-8 text-xs font-bold text-[var(--px-fg)] placeholder-[var(--px-muted)] focus:border-[var(--px-accent)] focus:outline-none"
                    />
                    {weaponQuery && (
                      <button
                        type="button"
                        onClick={() => setWeaponQuery('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--px-muted)] hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Rarity chips + summary */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--px-card-border)]/45 pt-2.5">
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
                          className={`px-btn ${active ? 'px-btn-accent' : ''}`}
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

                  <div className="text-xs font-bold text-[var(--px-muted)]">
                    已匹配{' '}
                    <span className="font-black text-amber-300">{filteredWeapons.length}</span> /{' '}
                    {TOTAL_WEAPON_COUNT} 把
                    {filteredWeapons.length > visibleWeapons.length && (
                      <span className="ml-1.5 opacity-80">
                        （显示前 {visibleWeapons.length} 把）
                      </span>
                    )}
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
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {visibleWeapons.map((weapon) => (
                      <WeaponCodexCard key={weapon.id} weapon={weapon} />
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
                      <p className="mt-1 text-xs font-bold text-white/85">
                        守关 Boss：{selectedBiome.bossPool.map((b) => `${b.name}（${b.subtitle}）`).join(' / ')}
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
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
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

          {/* ---------------- TAB 3: RELICS & SYNERGIES ---------------- */}
          {activeTab === 'relics' && (
            <div className="space-y-4">
              {/* Active Synergy Overview */}
              <div className="px-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <PixelUiIcon name="crown" size={18} />
                    <h3 className="text-sm font-black text-[var(--px-head-fg)]">
                      圣物收集与当前羁绊
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                    <span className="px-plate text-emerald-200">
                      持有：{ownedRelics.length} / {DUNGEON_RELICS.length}
                    </span>
                    <span className="px-plate text-amber-200">
                      图鉴：{discoveredSet.size} / {DUNGEON_RELICS.length}
                    </span>
                  </div>
                </div>

                {activeSynergy ? (
                  <div className="mt-3 flex flex-wrap gap-2 text-xs">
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
                ) : (
                  <p className="mt-2 text-xs text-[var(--px-muted)]">
                    当前局内尚未携带圣物——探索宝箱房、击败精英与大层 Boss 可三选一获取！
                  </p>
                )}
              </div>

              {/* Rarity Filter Chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                {RELIC_RARITY_FILTERS.map((f) => {
                  const active = relicRarityFilter === f.id;
                  const hex = f.id === 'all' ? '#f59e0b' : RELIC_RARITY_META[f.id].hex;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      data-active={active ? 'true' : undefined}
                      onClick={() => setRelicRarityFilter(f.id)}
                      className={`px-btn ${active ? 'px-btn-accent' : ''}`}
                    >
                      <span
                        className="h-2 w-2 rounded-[1px] border border-black/40"
                        style={{ backgroundColor: hex }}
                      />
                      {f.label}
                    </button>
                  );
                })}
              </div>

              {/* Relic Grid */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredRelics.map((relic) => {
                  const meta = RELIC_RARITY_META[relic.rarity];
                  const isOwned = ownedSet.has(relic.id);
                  const isDiscovered = discoveredSet.has(relic.id);

                  return (
                    <div
                      key={relic.id}
                      className={`px-card relative flex flex-col justify-between p-3.5 transition ${
                        isOwned ? 'ring-2 ring-emerald-400/90' : ''
                      }`}
                      style={{ borderColor: meta.hex }}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <div
                              className="flex h-10 w-10 shrink-0 items-center justify-center border-2 bg-[#140e22] shadow-[inset_0_2px_0_rgba(0,0,0,0.65),inset_0_-1px_0_rgba(255,255,255,0.16)]"
                              style={{ borderColor: relic.accent }}
                            >
                              <PixelUiIcon name={RELIC_ICON_MAP[relic.id]} size={22} />
                            </div>
                            <div>
                              <h4 className="text-sm font-black text-[var(--px-head-fg)]">{relic.name}</h4>
                              <span
                                className={`mt-0.5 inline-block border px-1.5 py-0.5 text-[10px] font-black ${meta.badgeClass}`}
                              >
                                {meta.label}圣物
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-col items-end gap-1">
                            {isOwned && (
                              <span className="px-plate border-emerald-400 text-[10px] text-emerald-200">
                                <PixelUiIcon name="check" size={12} />
                                已持有
                              </span>
                            )}
                            {!isOwned && isDiscovered && (
                              <span className="px-plate text-[10px] text-amber-200">
                                已收录
                              </span>
                            )}
                          </div>
                        </div>

                        <div
                          className="mt-2.5 border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-2.5 py-1.5 text-xs font-extrabold"
                          style={{ color: relic.accent }}
                        >
                          <PixelUiIcon name="sparkle" size={13} className="mr-1" />
                          {relic.shortStat}
                        </div>

                        <p className="mt-2 text-xs leading-relaxed text-[var(--px-fg)]/85">
                          {relic.desc}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* ======================== Footer Hint ======================== */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t-[3px] border-[var(--px-ink)] bg-[var(--px-head-bg)] px-4 py-2 text-[11px] font-bold text-[var(--px-muted)] sm:px-5">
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

function WeaponCodexCard({ weapon }: { weapon: FurryWeaponDef }) {
  const rarityMeta = RARITY_META[weapon.rarity];
  const classMeta = CLASS_NAME_MAP[weapon.classId];
  const effectiveRange =
    weapon.classId === 'warrior' && weapon.attackStyle === 'melee'
      ? Math.round(weapon.range * getWarriorRarityRangeMult(weapon.rarity))
      : weapon.range;
  const cdSec = (weapon.cooldown / 1000).toFixed(2);

  return (
    <div
      className="px-card flex flex-col justify-between p-3.5 transition hover:brightness-108"
      style={{ borderColor: rarityMeta.hex }}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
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
        <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center text-[11px]">
          <div className="border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-1">
            <div className="text-[9px] text-[var(--px-muted)]">伤害</div>
            <div className="font-mono font-black text-rose-300">
              {weapon.damage}
              {weapon.projectileCount && weapon.projectileCount > 1
                ? `×${weapon.projectileCount}`
                : ''}
            </div>
          </div>
          <div className="border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-1">
            <div className="text-[9px] text-[var(--px-muted)]">冷却</div>
            <div className="font-mono font-black text-sky-300">{cdSec}s</div>
          </div>
          <div className="border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-1">
            <div className="text-[9px] text-[var(--px-muted)]">射程</div>
            <div className="font-mono font-black text-amber-300">{effectiveRange}px</div>
          </div>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-[var(--px-fg)]/85">{weapon.desc}</p>
      </div>

      {/* Special tags */}
      <div className="mt-2.5 flex flex-wrap gap-1">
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
