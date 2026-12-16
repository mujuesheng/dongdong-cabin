// ============================================================================
// 《东东的小屋》 Hollow-Knight Godhome-Style Self-Imposed Bindings (深渊束缚契约)
// ============================================================================

export type DungeonBindingId =
  | 'nail'     // ⚔️ 锈刃之锁: 仅限职业最弱初始武器，禁换武器/禁武器强化/禁开局战备
  | 'shell'    // 💔 脆壳之锁: 生命上限强制锁死 4♥
  | 'noHeal'   // 🚫 断泉之锁: 全局禁止一切回血（聚魂/长椅/吸血/遗物/车轮战恢复）
  | 'soul'     // 🔮 枯魂之锁: 灵魂上限强制锁死 33（单次法术容量）
  | 'noRelics' // 📿 无符之锁: 禁用所有遗物（无法拾取/抽取/生效遗物）
  | 'radiant'; // 💀 辐辉之锁: 生命上限锁死 1♥（一击必杀，与脆壳互斥）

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
    emoji: '⚔️',
    accentHex: '#f59e0b',
    rewardBonusPct: 25,
    summary: '仅限初始最弱武器',
    detail: '全程锁定职业最弱初始武器：禁止拾取/替换新武器、禁止武器强化，车轮战/无尽也不发放额外战备。',
  },
  {
    id: 'shell',
    name: '脆壳之锁',
    shortName: '上限4♥',
    emoji: '💔',
    accentHex: '#fb7185',
    rewardBonusPct: 25,
    summary: '血量上限锁死为 4♥',
    detail: '最大生命值强制锁定为 4♥，职业血量加成、强韧体魄天赋与加血遗物均无法突破上限。',
    mutuallyExclusiveWith: ['radiant'],
  },
  {
    id: 'noHeal',
    name: '断泉之锁',
    shortName: '禁止回血',
    emoji: '🚫',
    accentHex: '#ef4444',
    rewardBonusPct: 25,
    summary: '封印一切回血途径',
    detail: '全面禁止聚魂回血、长椅休息回血、武器/遗物吸血、甜点击杀回血与 Boss 车轮战轮间恢复。',
  },
  {
    id: 'soul',
    name: '枯魂之锁',
    shortName: '灵魂上限33',
    emoji: '🔮',
    accentHex: '#38bdf8',
    rewardBonusPct: 25,
    summary: '灵魂容量上限锁死 33',
    detail: '灵魂槽上限锁定为 33（仅够施放 1 次法术或聚魂），考验极致控魂与输出节奏。',
  },
  {
    id: 'noRelics',
    name: '无符之锁',
    shortName: '禁用遗物',
    emoji: '📿',
    accentHex: '#c084fc',
    rewardBonusPct: 25,
    summary: '不获取/不生效任何遗物',
    detail: '禁用全部肉鸽遗物与三选一遗物祭坛，纯凭基础走位与操作迎战深渊。',
  },
  {
    id: 'radiant',
    name: '辐辉之锁',
    shortName: '1♥无伤',
    emoji: '💀',
    accentHex: '#fde047',
    rewardBonusPct: 75,
    summary: '血量锁死 1♥（一击必杀）',
    detail: '空洞骑士「辐辉级」极限无伤模式：生命上限强制锁定为 1♥，任何受击即陨落（与脆壳之锁互斥）。',
    mutuallyExclusiveWith: ['shell'],
  },
];

export const BINDING_MAP: Readonly<Record<DungeonBindingId, DungeonBindingDef>> = Object.fromEntries(
  DUNGEON_BINDINGS.map((b) => [b.id, b])
) as Record<DungeonBindingId, DungeonBindingDef>;

const BINDINGS_STORAGE_KEY = 'dongdong_dungeon_selected_bindings_v1';

export function normalizeBindings(list: readonly string[] | undefined | null): DungeonBindingId[] {
  if (!Array.isArray(list)) return [];
  const validSet = new Set<DungeonBindingId>();
  for (const raw of list) {
    if (raw in BINDING_MAP) {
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
  const next = new Set<DungeonBindingId>(current);
  if (next.has(target)) {
    next.delete(target);
  } else {
    next.add(target);
    const def = BINDING_MAP[target];
    if (def.mutuallyExclusiveWith) {
      for (const ex of def.mutuallyExclusiveWith) {
        next.delete(ex);
      }
    }
  }
  return normalizeBindings(Array.from(next));
}

export function loadSavedBindingPrefs(): DungeonBindingId[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(BINDINGS_STORAGE_KEY);
    if (!raw) return [];
    return normalizeBindings(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveBindingPrefs(bindings: readonly DungeonBindingId[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(BINDINGS_STORAGE_KEY, JSON.stringify(normalizeBindings(bindings)));
  } catch {
    // Ignore storage quota errors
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
