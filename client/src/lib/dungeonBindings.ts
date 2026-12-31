// ============================================================================
// 《东东的小屋》 Hollow-Knight Godhome-Style Self-Imposed Bindings (深渊束缚契约)
// ============================================================================

export type DungeonBindingId =
  | 'nail'     // 锈刃之锁: 仅限职业最弱初始武器，禁换武器/禁武器强化/禁开局战备
  | 'shell'    // 脆壳之锁: 生命上限强制锁死 4 点
  | 'noHeal'   // 断泉之锁: 全局禁止一切回血（聚魂/长椅/吸血/遗物/车轮战恢复）
  | 'soul'     // 枯魂之锁: 灵魂上限强制锁死 33（单次法术容量）
  | 'noRelics' // 无符之锁: 禁用所有遗物（无法拾取/抽取/生效遗物）
  | 'radiant'; // 辐辉之锁: 生命上限锁死 1 点（一击必杀，与脆壳互斥）

export interface DungeonBindingDef {
  id: DungeonBindingId;
  name: string;
  shortName: string;
  emoji: string;
  accentHex: string;
  rewardBonusPct: number;
  summary: string;
  detail: string;
  /** Binding IDs that automatically uncheck when this one is enabled */
  mutuallyExclusiveWith?: readonly DungeonBindingId[];
}

export const DUNGEON_BINDINGS: readonly DungeonBindingDef[] = [
  {
    id: 'nail',
    name: '锈刃之锁',
    shortName: '初始武器',
    emoji: '◆',
    accentHex: '#f59e0b',
    rewardBonusPct: 25,
    summary: '锁定初始武器 · 禁换装与强化',
    detail: '全程只能使用职业最弱初始武器：禁止拾取或替换新武器、禁止武器强化，车轮战与无尽模式也不发放额外战备，纯粹考验基础输出与走位。',
  },
  {
    id: 'shell',
    name: '脆壳之锁',
    shortName: '上限4血',
    emoji: '◆',
    accentHex: '#fb7185',
    rewardBonusPct: 25,
    summary: '生命上限锁死 4 点 · 容错骤降',
    detail: '最大生命值强制锁死为 4 点，职业基础血量、强韧体魄天赋与加血遗物均无法突破上限，大幅压缩容错空间（与辐辉之锁互斥）。',
    mutuallyExclusiveWith: ['radiant'],
  },
  {
    id: 'noHeal',
    name: '断泉之锁',
    shortName: '禁止回血',
    emoji: '◆',
    accentHex: '#ef4444',
    rewardBonusPct: 25,
    summary: '封印一切回复 · 仅凭单管血续战',
    detail: '全局封印聚魂回血、长椅休整、武器/遗物吸血、甜点击杀回血与 Boss 车轮战轮间回复，每次受击都将成为不可逆的永久战损。',
  },
  {
    id: 'soul',
    name: '枯魂之锁',
    shortName: '灵魂锁33',
    emoji: '✦',
    accentHex: '#38bdf8',
    rewardBonusPct: 25,
    summary: '灵魂上限锁死 33 · 单发即空',
    detail: '灵魂槽容量强制锁死为 33（仅够施放 1 次法术或聚魂），无法囤积连续爆发，需要更频繁地贴身蓄魂与精准择机释放。',
  },
  {
    id: 'noRelics',
    name: '无符之锁',
    shortName: '禁用遗物',
    emoji: '✦',
    accentHex: '#c084fc',
    rewardBonusPct: 25,
    summary: '全遗物失效 · 零羁绊纯粹操作',
    detail: '禁用全部肉鸽遗物与三选一遗物祭坛，既无法拾取也无法触发任何遗物羁绊，全凭基础数值、身法与操作突破深渊。',
  },
  {
    id: 'radiant',
    name: '辐辉之锁',
    shortName: '1血无伤',
    emoji: '★',
    accentHex: '#fde047',
    rewardBonusPct: 75,
    summary: '1 点生命 · 任何受击即刻陨落',
    detail: '空洞骑士「辐辉级」极限无伤模式：生命上限强制锁死为 1 点，任何受击即刻陨落，通关可点亮金色辐辉认证（与脆壳之锁互斥）。',
    mutuallyExclusiveWith: ['shell'],
  },
];

export const BINDING_MAP: Readonly<Record<DungeonBindingId, DungeonBindingDef>> = Object.assign(
  Object.create(null) as Record<DungeonBindingId, DungeonBindingDef>,
  Object.fromEntries(DUNGEON_BINDINGS.map((b) => [b.id, b]))
);

export type DungeonBindingPresetId = 'steady' | 'dual_master' | 'radiant_apex';

export interface DungeonBindingPresetDef {
  id: DungeonBindingPresetId;
  name: string;
  tagline: string;
  bindings: readonly DungeonBindingId[];
  accentHex: string;
  isRadiantPreset?: boolean;
}

export const DUNGEON_BINDING_PRESETS: readonly DungeonBindingPresetDef[] = [
  {
    id: 'steady',
    name: '稳健试炼',
    tagline: '单缚入门 · 脆壳之锁（上限4血 · +25% 蜜罐币）',
    bindings: ['shell'],
    accentHex: '#fb7185',
  },
  {
    id: 'dual_master',
    name: '双缚大师',
    tagline: '双锁进阶 · 锈刃 + 断泉（禁换装与回血 · +50% 蜜罐币）',
    bindings: ['nail', 'noHeal'],
    accentHex: '#f59e0b',
  },
  {
    id: 'radiant_apex',
    name: '辐辉极境',
    tagline: '神居满锁 · 1血无伤 + 全限制（+175% 蜜罐币 · 金色辉光认证）',
    bindings: ['nail', 'noHeal', 'soul', 'noRelics', 'radiant'],
    accentHex: '#fde047',
    isRadiantPreset: true,
  },
] as const;

export function matchesBindingPreset(
  activeIds: readonly DungeonBindingId[],
  presetIds: readonly DungeonBindingId[]
): boolean {
  const normActive = normalizeBindings(activeIds);
  const normPreset = normalizeBindings(presetIds);
  if (normActive.length !== normPreset.length) return false;
  for (let i = 0; i < normActive.length; i++) {
    if (normActive[i] !== normPreset[i]) return false;
  }
  return true;
}

const BINDINGS_STORAGE_KEY = 'dongdong_dungeon_selected_bindings_v1';

export function normalizeBindings(list: readonly string[] | undefined | null): DungeonBindingId[] {
  if (!Array.isArray(list)) return [];
  const validSet = new Set<DungeonBindingId>();
  for (const raw of list) {
    if (typeof raw === 'string' && Object.prototype.hasOwnProperty.call(BINDING_MAP, raw)) {
      validSet.add(raw as DungeonBindingId);
    }
  }
  // Radiant overrides shell if both are somehow present
  if (validSet.has('radiant') && validSet.has('shell')) {
    validSet.delete('shell');
  }
  return DUNGEON_BINDINGS.map((b) => b.id).filter((id) => validSet.has(id));
}

export function toggleDungeonBinding(
  current: readonly DungeonBindingId[],
  target: DungeonBindingId
): DungeonBindingId[] {
  if (typeof target !== 'string' || !Object.prototype.hasOwnProperty.call(BINDING_MAP, target)) {
    return normalizeBindings(current);
  }
  const next = new Set<DungeonBindingId>(current);
  if (next.has(target)) {
    next.delete(target);
  } else {
    next.add(target);
    const def = BINDING_MAP[target];
    if (def && def.mutuallyExclusiveWith) {
      for (const ex of def.mutuallyExclusiveWith) {
        next.delete(ex);
      }
    }
  }
  return normalizeBindings(Array.from(next));
}

export function loadSavedBindingPrefs(): DungeonBindingId[] {
  if (typeof window === 'undefined') return [];
  try {
    const storage = window.localStorage;
    if (!storage) return [];
    const raw = storage.getItem(BINDINGS_STORAGE_KEY);
    if (!raw) return [];
    return normalizeBindings(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveBindingPrefs(bindings: readonly DungeonBindingId[]): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const storage = window.localStorage;
    if (!storage) return false;
    storage.setItem(BINDINGS_STORAGE_KEY, JSON.stringify(normalizeBindings(bindings)));
    return true;
  } catch {
    return false;
  }
}

export interface BindingRules {
  active: readonly DungeonBindingId[];
  count: number;
  lockStarterWeapon: boolean;
  maxHpCap: number | null; // 4 for shell, 1 for radiant, null otherwise
  noHeal: boolean;
  maxSoulCap: number; // 33 for soul binding, 100 otherwise
  noRelics: boolean;
  isRadiant: boolean;
  /** True when >= 4 bindings OR radiant + >= 2 other bindings */
  isMasteryGlow: boolean;
  /** Total Honey Coin reward multiplier (1.0 .. 2.75) */
  honeyMult: number;
  rewardBonusPct: number;
}

export function resolveBindingRules(active: readonly DungeonBindingId[]): BindingRules {
  const norm = normalizeBindings(active);
  const set = new Set<DungeonBindingId>(norm);
  const isRadiant = set.has('radiant');
  const maxHpCap = isRadiant ? 1 : set.has('shell') ? 4 : null;
  const rewardBonusPct = norm.reduce((acc, id) => acc + BINDING_MAP[id].rewardBonusPct, 0);
  const isMasteryGlow = norm.length >= 4 || (isRadiant && norm.length >= 3);
  return {
    active: norm,
    count: norm.length,
    lockStarterWeapon: set.has('nail'),
    maxHpCap,
    noHeal: set.has('noHeal'),
    maxSoulCap: set.has('soul') ? 33 : 100,
    noRelics: set.has('noRelics'),
    isRadiant,
    isMasteryGlow,
    honeyMult: 1 + rewardBonusPct / 100,
    rewardBonusPct,
  };
}
