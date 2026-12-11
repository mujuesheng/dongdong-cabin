import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Crown,
  Search,
  Sparkles,
  Swords,
  X,
  Zap,
} from 'lucide-react';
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

const CLASS_FILTER_OPTIONS: { id: 'all' | FurryClassId; label: string; emoji: string }[] = [
  { id: 'all', label: '全部', emoji: '🗂️' },
  { id: 'warrior', label: '战士', emoji: '⚔️' },
  { id: 'ranger', label: '射手', emoji: '🏹' },
  { id: 'mage', label: '法师', emoji: '🔮' },
  { id: 'summoner', label: '召唤师', emoji: '🐾' },
  { id: 'student', label: '学生', emoji: '🎒' },
];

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
    emoji: string;
    aerial: boolean;
    baseHp: number;
    baseSpeed: number;
    badgeClass: string;
  }
> = {
  slime: {
    role: '弹跳软泥',
    emoji: '🟢',
    aerial: false,
    baseHp: 34,
    baseSpeed: 2.2,
    badgeClass: 'bg-emerald-900/70 text-emerald-200 border-emerald-500/50',
  },
  crawler: {
    role: '甲壳爬虫',
    emoji: '🪲',
    aerial: false,
    baseHp: 38,
    baseSpeed: 2.5,
    badgeClass: 'bg-lime-900/70 text-lime-200 border-lime-500/50',
  },
  goblin: {
    role: '投弹游击',
    emoji: '💣',
    aerial: false,
    baseHp: 36,
    baseSpeed: 2.8,
    badgeClass: 'bg-amber-900/70 text-amber-200 border-amber-500/50',
  },
  furryMerc: {
    role: '近战剑士',
    emoji: '⚔️',
    aerial: false,
    baseHp: 50,
    baseSpeed: 3.1,
    badgeClass: 'bg-orange-900/70 text-orange-200 border-orange-500/50',
  },
  furryCrossbow: {
    role: '狙击弩手',
    emoji: '🏹',
    aerial: false,
    baseHp: 40,
    baseSpeed: 2.6,
    badgeClass: 'bg-sky-900/70 text-sky-200 border-sky-500/50',
  },
  fungalSpore: {
    role: '孢子飞蛾',
    emoji: '🦋',
    aerial: true,
    baseHp: 34,
    baseSpeed: 2.4,
    badgeClass: 'bg-teal-900/70 text-teal-200 border-teal-500/50',
  },
  crystalGolem: {
    role: '重装傀儡',
    emoji: '🪨',
    aerial: false,
    baseHp: 68,
    baseSpeed: 1.7,
    badgeClass: 'bg-fuchsia-900/70 text-fuchsia-200 border-fuchsia-500/50',
  },
  astralMage: {
    role: '秘法施法者',
    emoji: '✨',
    aerial: true,
    baseHp: 44,
    baseSpeed: 2.3,
    badgeClass: 'bg-indigo-900/70 text-indigo-200 border-indigo-500/50',
  },
  boarCharger: {
    role: '蛮力冲锋',
    emoji: '🐗',
    aerial: false,
    baseHp: 54,
    baseSpeed: 3.4,
    badgeClass: 'bg-red-900/70 text-red-200 border-red-500/50',
  },
  mantisAssassin: {
    role: '暗影刺客',
    emoji: '🗡️',
    aerial: false,
    baseHp: 42,
    baseSpeed: 3.7,
    badgeClass: 'bg-purple-900/70 text-purple-200 border-purple-500/50',
  },
  shieldKnight: {
    role: '重盾铁卫',
    emoji: '🛡️',
    aerial: false,
    baseHp: 64,
    baseSpeed: 1.9,
    badgeClass: 'bg-slate-800/85 text-slate-200 border-slate-400/50',
  },
  yetiCrusher: {
    role: '撼地巨兽',
    emoji: '🐻',
    aerial: false,
    baseHp: 72,
    baseSpeed: 2.0,
    badgeClass: 'bg-cyan-900/70 text-cyan-200 border-cyan-500/50',
  },
  mimicBox: {
    role: '拟态宝箱',
    emoji: '🧰',
    aerial: false,
    baseHp: 48,
    baseSpeed: 2.7,
    badgeClass: 'bg-yellow-900/70 text-yellow-200 border-yellow-500/50',
  },
  sawDrone: {
    role: '旋刃机兵',
    emoji: '⚙️',
    aerial: true,
    baseHp: 44,
    baseSpeed: 3.2,
    badgeClass: 'bg-zinc-800/85 text-zinc-200 border-zinc-400/50',
  },
  skeletonWarrior: {
    role: '骸骨武士',
    emoji: '💀',
    aerial: false,
    baseHp: 46,
    baseSpeed: 2.9,
    badgeClass: 'bg-stone-800/85 text-stone-200 border-stone-400/50',
  },
  candyBazooka: {
    role: '分裂炮手',
    emoji: '🍬',
    aerial: false,
    baseHp: 46,
    baseSpeed: 2.2,
    badgeClass: 'bg-pink-900/70 text-pink-200 border-pink-500/50',
  },
  chalkSniper: {
    role: '精准狙手',
    emoji: '🎯',
    aerial: false,
    baseHp: 38,
    baseSpeed: 2.6,
    badgeClass: 'bg-sky-900/70 text-sky-200 border-sky-400/50',
  },
  mortarTurtle: {
    role: '重甲迫击炮',
    emoji: '🐢',
    aerial: false,
    baseHp: 62,
    baseSpeed: 1.6,
    badgeClass: 'bg-emerald-950/85 text-emerald-200 border-emerald-500/50',
  },
  flamethrowerImp: {
    role: '喷火飞魔',
    emoji: '🔥',
    aerial: true,
    baseHp: 40,
    baseSpeed: 2.9,
    badgeClass: 'bg-orange-900/70 text-orange-200 border-orange-500/50',
  },
  laserTurret: {
    role: '浮游炮台',
    emoji: '📡',
    aerial: true,
    baseHp: 48,
    baseSpeed: 1.8,
    badgeClass: 'bg-cyan-900/70 text-cyan-100 border-cyan-400/50',
  },
  boomerangFox: {
    role: '回旋忍狐',
    emoji: '🦊',
    aerial: false,
    baseHp: 42,
    baseSpeed: 3.3,
    badgeClass: 'bg-rose-900/70 text-rose-200 border-rose-500/50',
  },
  spiralWeaver: {
    role: '弹幕织法者',
    emoji: '🌀',
    aerial: true,
    baseHp: 46,
    baseSpeed: 2.2,
    badgeClass: 'bg-violet-900/70 text-violet-200 border-violet-500/50',
  },
  frostWisp: {
    role: '寒霜精魄',
    emoji: '❄️',
    aerial: true,
    baseHp: 38,
    baseSpeed: 2.7,
    badgeClass: 'bg-sky-950/85 text-sky-200 border-sky-400/50',
  },
  thunderHawk: {
    role: '雷鸣猛禽',
    emoji: '🦅',
    aerial: true,
    baseHp: 44,
    baseSpeed: 3.5,
    badgeClass: 'bg-amber-900/70 text-amber-200 border-amber-400/50',
  },
  acidPuffer: {
    role: '剧毒爆囊',
    emoji: '🐡',
    aerial: true,
    baseHp: 50,
    baseSpeed: 2.1,
    badgeClass: 'bg-lime-950/85 text-lime-200 border-lime-400/50',
  },
  necroAcolyte: {
    role: '幽冥唤灵师',
    emoji: '👻',
    aerial: true,
    baseHp: 45,
    baseSpeed: 2.4,
    badgeClass: 'bg-purple-950/85 text-purple-200 border-purple-400/50',
  },
  magmaElemental: {
    role: '震荡元素',
    emoji: '🌋',
    aerial: false,
    baseHp: 66,
    baseSpeed: 1.8,
    badgeClass: 'bg-red-950/85 text-red-200 border-red-500/50',
  },
  cyberHacker: {
    role: '相位黑客',
    emoji: '👾',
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

const CLASS_NAME_MAP: Record<FurryClassId, { short: string; emoji: string; badge: string }> = {
  warrior: {
    short: '战士',
    emoji: '⚔️',
    badge: 'bg-amber-900/75 text-amber-200 border-amber-400/50',
  },
  ranger: {
    short: '射手',
    emoji: '🏹',
    badge: 'bg-emerald-900/75 text-emerald-200 border-emerald-400/50',
  },
  mage: {
    short: '法师',
    emoji: '🔮',
    badge: 'bg-indigo-900/75 text-indigo-200 border-indigo-400/50',
  },
  summoner: {
    short: '召唤师',
    emoji: '🐾',
    badge: 'bg-fuchsia-900/75 text-fuchsia-200 border-fuchsia-400/50',
  },
  student: {
    short: '学生',
    emoji: '🎒',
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
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#050714]/88 p-3 backdrop-blur-md sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border-2 border-indigo-400/55 bg-gradient-to-b from-[#0b1026] via-[#0a0f22] to-[#060916] text-slate-100 shadow-[0_0_70px_rgba(79,70,229,0.38)]">
        {/* ======================== Header ======================== */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-indigo-500/30 bg-gradient-to-r from-indigo-950/95 via-purple-950/85 to-slate-950/95 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-indigo-400/50 bg-indigo-500/20 shadow-inner">
              <BookOpen className="h-6 w-6 text-indigo-200" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-black tracking-wide text-indigo-50 sm:text-xl">
                  福瑞地牢大百科全书
                </h2>
                <span className="rounded-full border border-amber-400/45 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
                  {TOTAL_WEAPON_COUNT} 武器 · {TOTAL_BIOME_ENEMY_COUNT} 怪物 · {DUNGEON_RELICS.length} 遗物
                </span>
              </div>
              <p className="mt-0.5 text-xs text-indigo-200/75">
                猎人日志 · 军械档案 · 圣物羁绊全收录（按 ESC 关闭）
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭图鉴"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2 text-xs font-bold text-slate-200 transition hover:border-indigo-400 hover:bg-indigo-950/80 hover:text-white"
          >
            <X className="h-4 w-4" />
            关闭
          </button>
        </div>

        {/* ======================== 3-Tab Switcher ======================== */}
        <div className="flex flex-wrap items-center gap-2 border-b border-indigo-500/25 bg-[#090d20]/90 px-5 py-3">
          <button
            type="button"
            onClick={() => setActiveTab('weapons')}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-black transition ${
              activeTab === 'weapons'
                ? 'border-amber-300/80 bg-gradient-to-r from-amber-500/25 to-orange-500/20 text-amber-100 shadow-[0_0_20px_rgba(251,191,36,0.2)]'
                : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-indigo-400/50 hover:text-white'
            }`}
          >
            <span>🗡️ 武器全图鉴</span>
            <span className="rounded-md bg-black/35 px-1.5 py-0.5 text-[11px] font-bold">
              {TOTAL_WEAPON_COUNT}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('enemies')}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-black transition ${
              activeTab === 'enemies'
                ? 'border-emerald-300/80 bg-gradient-to-r from-emerald-500/25 to-teal-500/20 text-emerald-100 shadow-[0_0_20px_rgba(52,211,153,0.2)]'
                : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-indigo-400/50 hover:text-white'
            }`}
          >
            <span>👾 生态怪物全图鉴</span>
            <span className="rounded-md bg-black/35 px-1.5 py-0.5 text-[11px] font-bold">
              {TOTAL_BIOME_ENEMY_COUNT}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('relics')}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-black transition ${
              activeTab === 'relics'
                ? 'border-fuchsia-300/80 bg-gradient-to-r from-fuchsia-500/25 to-indigo-500/25 text-fuchsia-100 shadow-[0_0_20px_rgba(232,121,249,0.22)]'
                : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-indigo-400/50 hover:text-white'
            }`}
          >
            <span>✨ 遗物羁绊图鉴</span>
            <span className="rounded-md bg-black/35 px-1.5 py-0.5 text-[11px] font-bold">
              {ownedRelics.length > 0
                ? `${ownedRelics.length}/${DUNGEON_RELICS.length}`
                : DUNGEON_RELICS.length}
            </span>
          </button>
        </div>

        {/* ======================== Tab Body ======================== */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {/* ---------------- TAB 1: WEAPONS ---------------- */}
          {activeTab === 'weapons' && (
            <div className="space-y-4">
              {/* Filter Bar */}
              <div className="space-y-3 rounded-2xl border border-indigo-500/25 bg-slate-900/70 p-3.5">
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
                          onClick={() => setWeaponClass(cls.id)}
                          className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                            active
                              ? 'border-indigo-300 bg-indigo-500/30 text-white shadow-sm'
                              : 'border-slate-700/80 bg-slate-950/70 text-slate-300 hover:border-indigo-400/50 hover:text-white'
                          }`}
                        >
                          <span>{cls.emoji}</span>
                          <span>{cls.label}</span>
                          <span className="text-[10px] opacity-70">({count})</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Search Input */}
                  <div className="relative min-w-[210px] flex-1 sm:max-w-xs">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-300/70" />
                    <input
                      type="text"
                      value={weaponQuery}
                      onChange={(e) => setWeaponQuery(e.target.value)}
                      placeholder="搜索武器名 / 英文名 / 词条..."
                      className="w-full rounded-xl border border-indigo-500/35 bg-slate-950/90 py-1.5 pl-9 pr-8 text-xs text-slate-100 placeholder-slate-400 focus:border-indigo-300 focus:outline-none"
                    />
                    {weaponQuery && (
                      <button
                        type="button"
                        onClick={() => setWeaponQuery('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Rarity chips + summary */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {RARITY_FILTER_OPTIONS.map((rar) => {
                      const active = weaponRarity === rar.id;
                      const hex = rar.id === 'all' ? '#818cf8' : RARITY_META[rar.id].hex;
                      return (
                        <button
                          key={rar.id}
                          type="button"
                          onClick={() => setWeaponRarity(rar.id)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                            active
                              ? 'border-white/60 bg-indigo-500/30 text-white'
                              : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: hex }}
                          />
                          {rar.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="text-xs font-semibold text-indigo-200/80">
                    已匹配{' '}
                    <span className="font-black text-amber-300">{filteredWeapons.length}</span> /{' '}
                    {TOTAL_WEAPON_COUNT} 把武器
                    {filteredWeapons.length > visibleWeapons.length && (
                      <span className="ml-1.5 text-slate-400">
                        （当前显示前 {visibleWeapons.length} 把）
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Weapon Grid */}
              {visibleWeapons.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-700 bg-slate-900/40 py-16 text-center">
                  <Swords className="mb-2 h-8 w-8 text-slate-500" />
                  <p className="text-sm font-bold text-slate-300">未找到匹配的武器</p>
                  <p className="mt-1 text-xs text-slate-400">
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
                        className="inline-flex items-center gap-2 rounded-2xl border border-indigo-400/60 bg-indigo-600/25 px-6 py-2.5 text-sm font-black text-indigo-100 transition hover:bg-indigo-500/35"
                      >
                        <Sparkles className="h-4 w-4 text-amber-300" />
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
              <div className="space-y-3 rounded-2xl border border-indigo-500/25 bg-slate-900/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-black tracking-wide text-emerald-300">
                    🗺️ 选择生态大层（{DUNGEON_BIOMES.length} 座生态 × 20 原生魔物 ={' '}
                    {TOTAL_BIOME_ENEMY_COUNT} 种）
                  </div>
                  <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-300/70" />
                    <input
                      type="text"
                      value={enemyQuery}
                      onChange={(e) => setEnemyQuery(e.target.value)}
                      placeholder="全局搜索480种怪物名 / 技能 / 生态..."
                      className="w-full rounded-xl border border-emerald-500/35 bg-slate-950/90 py-1.5 pl-9 pr-8 text-xs text-slate-100 placeholder-slate-400 focus:border-emerald-300 focus:outline-none"
                    />
                    {enemyQuery && (
                      <button
                        type="button"
                        onClick={() => setEnemyQuery('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {([1, 2, 3] as DungeonStage[]).map((stage) => (
                  <div key={stage} className="space-y-1.5">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-300/85">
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
                            onClick={() => {
                              setEnemyQuery('');
                              setSelectedBiomeStyle(biome.backdropStyle);
                            }}
                            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-bold transition ${
                              active
                                ? 'border-emerald-300 bg-emerald-500/25 text-white shadow-[0_0_12px_rgba(52,211,153,0.28)]'
                                : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-indigo-400/50 hover:text-white'
                            }`}
                          >
                            <span>{biome.emoji}</span>
                            <span>{biome.name}</span>
                            {biome.isSecret && (
                              <span className="rounded bg-amber-500/25 px-1 text-[9px] font-black text-amber-200">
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

              {/* Selected Biome Hero Banner (hidden when global search is active) */}
              {!enemyQuery.trim() ? (
                <div
                  className="rounded-2xl border border-indigo-400/35 p-4"
                  style={{
                    background: `linear-gradient(125deg, ${selectedBiome.palette.skyTop} 0%, ${selectedBiome.palette.skyMid} 55%, ${selectedBiome.palette.skyBot} 100%)`,
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-2xl">{selectedBiome.emoji}</span>
                        <h3 className="text-lg font-black text-white">{selectedBiome.name}</h3>
                        <span className="text-xs font-semibold text-white/70">
                          {selectedBiome.enName}
                        </span>
                        <span className="rounded-full border border-white/25 bg-black/35 px-2 py-0.5 text-[10px] font-bold text-white/90">
                          第 {selectedBiome.stage} 大层
                        </span>
                        {selectedBiome.isSecret && (
                          <span className="rounded-full border border-amber-300/70 bg-amber-500/30 px-2 py-0.5 text-[10px] font-black text-amber-100">
                            ★ 隐藏秘境
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-white/80">
                        守关 Boss：{selectedBiome.bossPool.map((b) => `${b.name}（${b.subtitle}）`).join(' / ')}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/20 bg-black/35 px-3 py-1.5 text-xs font-bold text-emerald-200">
                      原生生态怪物：{displayedEnemies.length} 种
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between rounded-xl border border-emerald-500/35 bg-emerald-950/35 px-4 py-2 text-xs font-bold text-emerald-200">
                  <span>
                    全生态检索 “{enemyQuery.trim()}” — 共找到 {displayedEnemies.length} 种魔物
                  </span>
                  <button
                    type="button"
                    onClick={() => setEnemyQuery('')}
                    className="underline hover:text-white"
                  >
                    返回单生态视图
                  </button>
                </div>
              )}

              {/* Enemy Grid */}
              {displayedEnemies.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-700 bg-slate-900/40 py-14 text-center">
                  <p className="text-sm font-bold text-slate-300">未找到匹配的生态怪物</p>
                  <p className="mt-1 text-xs text-slate-400">可尝试搜索怪物名、技能名或生态名称</p>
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
              {/* Active Synergy Overview (when player owns relics in current run) */}
              <div className="rounded-2xl border border-fuchsia-400/35 bg-gradient-to-r from-indigo-950/85 via-fuchsia-950/55 to-slate-950/90 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Crown className="h-5 w-5 text-amber-300" />
                    <h3 className="text-sm font-black text-fuchsia-100">
                      遗物圣物收集与当前羁绊加成
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                    <span className="rounded-full border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-0.5 text-emerald-200">
                      当前已持有：{ownedRelics.length} / {DUNGEON_RELICS.length}
                    </span>
                    <span className="rounded-full border border-indigo-400/50 bg-indigo-500/20 px-2.5 py-0.5 text-indigo-200">
                      历史已发现：{discoveredSet.size} / {DUNGEON_RELICS.length}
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
                      <SynergyPill label="特殊" value="🔥 凤凰涅槃" highlight />
                    )}
                    {activeSynergy.hasThunderCrit && (
                      <SynergyPill label="特殊" value="⚡ 暴击落雷" highlight />
                    )}
                    {activeSynergy.hasFrostHit && (
                      <SynergyPill label="特殊" value="❄️ 霜缓命中" highlight />
                    )}
                    {activeSynergy.hasDashBomb && (
                      <SynergyPill label="特殊" value="💣 疾影爆弹" highlight />
                    )}
                    {activeSynergy.hasSecretCompass && (
                      <SynergyPill label="特殊" value="🧭 秘境罗盘" highlight />
                    )}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-indigo-200/75">
                    当前局内尚未携带遗物——探索地牢宝箱房、击败精英与大层 Boss 即可三选一获得强力圣物羁绊！
                  </p>
                )}
              </div>

              {/* Rarity Filter Chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                {RELIC_RARITY_FILTERS.map((f) => {
                  const active = relicRarityFilter === f.id;
                  const hex = f.id === 'all' ? '#a78bfa' : RELIC_RARITY_META[f.id].hex;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setRelicRarityFilter(f.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                        active
                          ? 'border-fuchsia-300 bg-fuchsia-500/25 text-white'
                          : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-indigo-400/50 hover:text-white'
                      }`}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: hex }}
                      />
                      {f.label}
                    </button>
                  );
                })}
              </div>

              {/* Relic Grid */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {filteredRelics.map((relic) => {
                  const meta = RELIC_RARITY_META[relic.rarity];
                  const isOwned = ownedSet.has(relic.id);
                  const isDiscovered = discoveredSet.has(relic.id);

                  return (
                    <div
                      key={relic.id}
                      className={`relative flex flex-col justify-between rounded-2xl border p-4 transition ${
                        meta.borderClass
                      } ${isOwned ? 'ring-2 ring-emerald-400/80' : ''}`}
                      style={{ boxShadow: meta.glowStyle }}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <div
                              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-black/40 text-2xl shadow-inner"
                              style={{ boxShadow: `0 0 16px ${relic.accent}33` }}
                            >
                              {relic.emoji}
                            </div>
                            <div>
                              <h4 className="text-sm font-black text-white">{relic.name}</h4>
                              <span
                                className={`mt-0.5 inline-block rounded-md border px-1.5 py-0.5 text-[10px] font-black ${meta.badgeClass}`}
                              >
                                {meta.label}圣物
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-col items-end gap-1">
                            {isOwned && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/80 bg-emerald-500/25 px-2 py-0.5 text-[10px] font-black text-emerald-100">
                                <Check className="h-3 w-3" />
                                当前已持有
                              </span>
                            )}
                            {!isOwned && isDiscovered && (
                              <span className="rounded-full border border-indigo-400/50 bg-indigo-500/20 px-2 py-0.5 text-[10px] font-bold text-indigo-200">
                                已图鉴收录
                              </span>
                            )}
                          </div>
                        </div>

                        <div
                          className="mt-3 rounded-xl border border-white/10 bg-black/35 px-2.5 py-1.5 text-xs font-extrabold"
                          style={{ color: relic.accent }}
                        >
                          <Zap className="mr-1 inline h-3.5 w-3.5 align-[-2px]" />
                          {relic.shortStat}
                        </div>

                        <p className="mt-2.5 text-xs leading-relaxed text-slate-200/85">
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
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-indigo-500/25 bg-[#070b1a] px-5 py-2.5 text-[11px] text-slate-400">
          <span>
            全职业库：{FURRY_CLASSES.map((c) => `${c.emoji}${c.name}`).join(' · ')}
          </span>
          <span>《福瑞的地牢冒险》 · 猎人与军械档案馆</span>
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
      className={`flex flex-col justify-between rounded-2xl border p-3.5 transition hover:brightness-110 ${rarityMeta.borderClass}`}
      style={{ boxShadow: `0 0 18px ${weapon.glowRgba}` }}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-black/45 text-xl"
              style={{ boxShadow: `inset 0 0 14px ${weapon.colorOuter}44` }}
            >
              {weapon.emoji}
            </div>
            <div className="min-w-0">
              <h4 className="truncate text-sm font-black text-white">{weapon.name}</h4>
              <div className="truncate text-[10px] font-medium text-slate-300/75">
                {weapon.enName}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-end gap-1">
            <span
              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-black ${rarityMeta.badgeClass}`}
            >
              {rarityMeta.label}
            </span>
            <span
              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${classMeta.badge}`}
            >
              {classMeta.emoji} {classMeta.short}
            </span>
          </div>
        </div>

        {/* Stats Row */}
        <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center text-[11px]">
          <div className="rounded-lg border border-white/10 bg-black/35 px-1.5 py-1">
            <div className="text-[9px] text-slate-400">伤害</div>
            <div className="font-black text-rose-300">
              {weapon.damage}
              {weapon.projectileCount && weapon.projectileCount > 1
                ? `×${weapon.projectileCount}`
                : ''}
            </div>
          </div>
          <div className="rounded-lg border border-white/10 bg-black/35 px-1.5 py-1">
            <div className="text-[9px] text-slate-400">冷却</div>
            <div className="font-black text-sky-300">{cdSec}s</div>
          </div>
          <div className="rounded-lg border border-white/10 bg-black/35 px-1.5 py-1">
            <div className="text-[9px] text-slate-400">射程</div>
            <div className="font-black text-amber-300">{effectiveRange}px</div>
          </div>
        </div>

        <p className="mt-2.5 text-xs leading-relaxed text-slate-200/85">{weapon.desc}</p>
      </div>

      {/* Special tags */}
      <div className="mt-2.5 flex flex-wrap gap-1">
        {weapon.isStarter && (
          <span className="rounded bg-slate-800/90 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
            初始武器
          </span>
        )}
        {weapon.supportsPogo && (
          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
            可下劈弹跳
          </span>
        )}
        {weapon.homing && (
          <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-bold text-indigo-200">
            追踪制导
          </span>
        )}
        {weapon.pierce && weapon.pierce > 0 && (
          <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-bold text-cyan-200">
            穿透 {weapon.pierce}
          </span>
        )}
        {weapon.chainJumps && weapon.chainJumps > 0 && (
          <span className="rounded bg-yellow-500/20 px-1.5 py-0.5 text-[10px] font-bold text-yellow-200">
            连锁 {weapon.chainJumps}
          </span>
        )}
        {weapon.burn && (
          <span className="rounded bg-orange-500/20 px-1.5 py-0.5 text-[10px] font-bold text-orange-200">
            灼烧
          </span>
        )}
        {weapon.rainbow && (
          <span className="rounded bg-fuchsia-500/20 px-1.5 py-0.5 text-[10px] font-bold text-fuchsia-200">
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
    <div className="flex flex-col justify-between rounded-2xl border border-indigo-500/30 bg-slate-900/80 p-3.5 transition hover:border-emerald-400/55">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            {/* Color-coded pixel-style creature emblem */}
            <div
              className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 text-lg shadow-inner"
              style={{
                background: `linear-gradient(135deg, ${enemy.skin.primary}, ${enemy.skin.secondary})`,
                borderColor: enemy.skin.accent,
                boxShadow: `0 0 14px ${enemy.skin.glow}44`,
              }}
            >
              <span className="drop-shadow">{arch.emoji}</span>
            </div>
            <div className="min-w-0">
              <h4 className="truncate text-sm font-black text-white">{enemy.name}</h4>
              <div className="mt-0.5 flex flex-wrap items-center gap-1">
                <span
                  className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${arch.badgeClass}`}
                >
                  {arch.role}
                </span>
                <span className="rounded-md border border-slate-700 bg-slate-950/75 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                  {arch.aerial ? '空中' : '地面'}
                </span>
              </div>
            </div>
          </div>

          {showBiomeBadge && (
            <span className="shrink-0 rounded-lg border border-white/15 bg-black/40 px-1.5 py-0.5 text-[10px] font-bold text-slate-200">
              {biome.emoji} {biome.name}
            </span>
          )}
        </div>

        {/* Base HP / Speed / Bullet Cadence */}
        <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center text-[11px]">
          <div className="rounded-lg border border-white/10 bg-black/35 px-1.5 py-1">
            <div className="text-[9px] text-slate-400">基础生命</div>
            <div className="font-black text-emerald-300">{estHp}</div>
          </div>
          <div className="rounded-lg border border-white/10 bg-black/35 px-1.5 py-1">
            <div className="text-[9px] text-slate-400">移速</div>
            <div className="font-black text-sky-300">{estSpeed}</div>
          </div>
          <div className="rounded-lg border border-white/10 bg-black/35 px-1.5 py-1">
            <div className="text-[9px] text-slate-400">技能冷却</div>
            <div className="font-black text-amber-300">
              {(enemy.combat.cooldownMs / 1000).toFixed(1)}s
            </div>
          </div>
        </div>

        {/* Signature Skill */}
        <div className="mt-2.5 rounded-xl border border-indigo-500/25 bg-indigo-950/45 p-2">
          <div className="flex items-center justify-between gap-1 text-[11px] font-black text-indigo-200">
            <span>⚡ 招牌技 · {skill.name}</span>
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/40"
              style={{ backgroundColor: enemy.combat.projColor }}
              title="弹幕主色"
            />
          </div>
          <p className="mt-1 text-[11px] leading-snug text-slate-300">{skill.desc}</p>
        </div>
      </div>

      {/* Biome Flavor */}
      <p className="mt-2 text-[11px] italic text-slate-400">
        「栖息于{biome.name}，{auraText}。」
      </p>
    </div>
  );
}

function SynergyPill({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-bold ${
        highlight
          ? 'border-amber-300/60 bg-amber-500/15 text-amber-100'
          : 'border-slate-700/80 bg-slate-900/70 text-slate-300'
      }`}
    >
      <span className="text-[10px] opacity-75">{label}</span>
      <span>{value}</span>
    </span>
  );
}
