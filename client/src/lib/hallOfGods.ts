import { DUNGEON_BIOMES, type BiomeBackdropStyle, type BiomeDef } from './dungeonBiomes';
import { BOSS_AI_CATALOG_24, type BiomeBossAIScript } from './dungeonBossCatalog24';
import { resolveBindingRules, type DungeonBindingId } from './dungeonBindings';

// ============================================================================
// 《东东的小屋》 Hall of Gods (众神殿堂 · 24 Boss 雕像单挑记录与破招图鉴)
// ============================================================================

export type HallOfGodsMedal = 'none' | 'attuned' | 'ascended' | 'radiant';

export interface HallOfGodsBossRecord {
  biomeId: string;
  attuned: boolean;
  ascended: boolean;
  radiant: boolean;
  bestTimeMs: number | null;
  bestBindingsCount: number;
  clears: number;
  attempts: number;
  lastClearedAt: number | null;
}

export interface HallOfGodsSummary {
  total: number;
  attunedCount: number;
  ascendedCount: number;
  radiantCount: number;
}

const HALL_OF_GODS_STORAGE_KEY = 'dongdong_hall_of_gods_v1';

// 24 Biome Boss v2 Counterplay Tips (indexed by BOTH BiomeBackdropStyle AND biome.id!)
const COUNTERPLAY_BY_STYLE: Readonly<Record<BiomeBackdropStyle, string>> = {
  forest: '回旋扑空时绕背输出，见地底藤柱红线横向跨步，花瓣绽放后从外圈缝隙穿插',
  temple: '跳起下劈巨型石轮触发弹刀滞空，瞄准线定格瞬间横冲躲棱镜剑，先清护盾核破防',
  snow: '冰刺封地立即登高台避寒，弹珠撞墙时贴中空位微调，急刹冰雷落地前远离爆心',
  fungal: '毒沼封地时依托高台滞空，引力孢涡开启反向短冲抗吸力，顺着星璇旋臂外缘走位',
  swamp: '酸液封地立刻起跳占台，借毒球滚轮下劈弹刀滞空，鳄扑回旋拐弯瞬间反冲穿身',
  candy: '巨型糖球滚来可下劈弹刀借力，弹珠连撞看反射角避墙边，礼花雷急刹前向外撤离',
  sakura: '幻影夹击从两侧逼近时向上二段跳脱困，Z字折斩三段看折角冲刺穿背，樱刃定格再横移',
  toybox: '双轨发条锯轮靠下劈弹刀跨过，见直角骰子白闪立刻垂直变向，先打爆护盾球触发晕眩',
  castle: '镜像近卫夹击时高跳躲避横冲，U型俯冲贴低位冲刺穿身，悬停圣剑瞄准锁定瞬间横向闪避',
  crystal: '先破四颗星核触发虚弱窗口，棱镜剑瞄准停顿瞬间侧冲，弹体白闪90°折射立即垂直变向',
  school: '时停结界亮起时紧盯粉笔缺口及时冲出，时钟滚轮可下劈弹刀，急刹试卷雷引爆前远离',
  office: '双轨打印滚轮可跳起下劈借力，Z字狂冲看红线斜角反向冲刺，见KPI弹白闪垂直拐弯避让',
  prison: '虚空封地时借高台与铁球下劈弹刀保持滞空，回旋锁链折返瞬间穿身反打，刑矛定格侧冲',
  pyramid: '流沙黑洞拉扯时反向连跳与冲刺稳住身位，U型太阳俯冲贴底反向闪避，石轮可下劈滞空',
  steampunk: '天地双轨巨轮用空中下劈稳步弹刀，回旋锯折返时留好二段跳，弹珠冲刺避开边角防连撞',
  library: '时停书刃合围前沿缺口冲刺逃离，引力漩涡配合反向位移稳距，8字星轨从交叉中点下方穿插',
  volcano: '岩浆封地务必登台滞空，炎龙U型俯冲看准最低点冲刺穿身，烈焰柱红线预警时果断横移',
  alien: '旋转死光扫描时贴近母舰顺时针绕转，黑洞引力期反向短冲抗牵引，等离子白闪瞬间垂直变向',
  cyber: '故障弹白闪即刻90°折转要垂直闪避，全息夹击高跳脱身，时停刀阵趁缺口成型果断冲出',
  ocean: '深海漩涡启动时反向冲刺抗吸并顺旋臂走位，铁鲨回旋折返穿身输出，鱼叉锁线定格即刻横冲',
  astral: '先碎星核触发1.6×破防期，灾厄弹幕幕墙找宽缝小幅微操，黑洞与星剑阵交错时留冲刺无敌帧',
  graveyard: '冥火封地立刻跳上平台，幻影骑士夹击靠二段跳滞空避锋，血莲花瓣绽开后穿外缘空档反击',
  palace: '时停圣光笼沿着缺口果断冲出，白金圣枪瞄准停顿瞬间横冲躲线，U型光翼俯冲贴底反穿',
  matrix: '顺着时停八边形结界的缺口冲出刀笼，见弹体白闪立即垂直变向躲90°折转，黑洞期反向短冲保位',
};

const BIOME_TIP_ENTRIES: Record<string, string> = Object.assign(
  Object.create(null) as Record<string, string>,
  COUNTERPLAY_BY_STYLE
);
for (const biome of DUNGEON_BIOMES) {
  BIOME_TIP_ENTRIES[biome.id] = COUNTERPLAY_BY_STYLE[biome.backdropStyle];
}

export const BOSS_COUNTERPLAY_TIPS: Readonly<Record<string, string>> = BIOME_TIP_ENTRIES;

/** Resolves either a canonical biome.id (e.g. 'secret_matrix') or backdropStyle ('matrix') to its BiomeDef. */
export function resolveHallOfGodsBiome(biomeIdOrStyle: string): BiomeDef | undefined {
  if (typeof biomeIdOrStyle !== 'string' || !biomeIdOrStyle) return undefined;
  return DUNGEON_BIOMES.find(
    (b) => b.id === biomeIdOrStyle || b.backdropStyle === biomeIdOrStyle
  );
}

/** Returns the BiomeBossAIScript for any biome.id or backdropStyle. */
export function getHallOfGodsBossScript(biomeIdOrStyle: string): BiomeBossAIScript {
  const biome = resolveHallOfGodsBiome(biomeIdOrStyle);
  const style: BiomeBackdropStyle = biome ? biome.backdropStyle : 'forest';
  return BOSS_AI_CATALOG_24[style];
}

function createEmptyRecord(biomeId: string): HallOfGodsBossRecord {
  return {
    biomeId,
    attuned: false,
    ascended: false,
    radiant: false,
    bestTimeMs: null,
    bestBindingsCount: 0,
    clears: 0,
    attempts: 0,
    lastClearedAt: null,
  };
}

function sanitizeRecord(biomeId: string, raw: unknown): HallOfGodsBossRecord {
  const base = createEmptyRecord(biomeId);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const r = raw as Partial<HallOfGodsBossRecord>;
  const hasOwn = (k: keyof HallOfGodsBossRecord) => Object.prototype.hasOwnProperty.call(r, k);
  const radiant = hasOwn('radiant') && r.radiant === true;
  const ascended = (hasOwn('ascended') && r.ascended === true) || radiant;
  const attuned = (hasOwn('attuned') && r.attuned === true) || ascended;
  const bestTimeMs =
    typeof r.bestTimeMs === 'number' && Number.isFinite(r.bestTimeMs) && r.bestTimeMs > 0
      ? Math.max(1, Math.round(r.bestTimeMs))
      : null;
  return {
    biomeId,
    attuned,
    ascended,
    radiant,
    bestTimeMs,
    bestBindingsCount:
      typeof r.bestBindingsCount === 'number' && Number.isFinite(r.bestBindingsCount)
        ? Math.min(5, Math.max(0, Math.floor(r.bestBindingsCount)))
        : 0,
    clears:
      typeof r.clears === 'number' && Number.isFinite(r.clears)
        ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(r.clears)))
        : 0,
    attempts:
      typeof r.attempts === 'number' && Number.isFinite(r.attempts)
        ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(r.attempts)))
        : 0,
    lastClearedAt:
      typeof r.lastClearedAt === 'number' &&
      Number.isFinite(r.lastClearedAt) &&
      r.lastClearedAt >= 0
        ? Math.round(r.lastClearedAt)
        : null,
  };
}

function saveHallOfGodsRecords(records: Record<string, HallOfGodsBossRecord>): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const storage = window.localStorage;
    if (!storage) return false;
    storage.setItem(HALL_OF_GODS_STORAGE_KEY, JSON.stringify(records));
    return true;
  } catch {
    // Ignore storage quota / privacy mode errors
    return false;
  }
}

export function loadHallOfGodsRecords(): Record<string, HallOfGodsBossRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const storage = window.localStorage;
    if (!storage) return {};
    const raw = storage.getItem(HALL_OF_GODS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, HallOfGodsBossRecord> = {};
    for (const [key, val] of Object.entries(parsed)) {
      const biome = resolveHallOfGodsBiome(key);
      if (!biome) continue;
      const canonical = biome.id;
      const next = sanitizeRecord(canonical, val);
      const existing = Object.prototype.hasOwnProperty.call(out, canonical)
        ? out[canonical]
        : undefined;
      if (!existing) {
        out[canonical] = next;
      } else {
        out[canonical] = {
          biomeId: canonical,
          attuned: existing.attuned || next.attuned,
          ascended: existing.ascended || next.ascended,
          radiant: existing.radiant || next.radiant,
          bestTimeMs:
            existing.bestTimeMs === null
              ? next.bestTimeMs
              : next.bestTimeMs === null
              ? existing.bestTimeMs
              : Math.min(existing.bestTimeMs, next.bestTimeMs),
          bestBindingsCount: Math.max(existing.bestBindingsCount, next.bestBindingsCount),
          clears: Math.min(Number.MAX_SAFE_INTEGER, existing.clears + next.clears),
          attempts: Math.min(Number.MAX_SAFE_INTEGER, existing.attempts + next.attempts),
          lastClearedAt:
            existing.lastClearedAt === null
              ? next.lastClearedAt
              : next.lastClearedAt === null
              ? existing.lastClearedAt
              : Math.max(existing.lastClearedAt, next.lastClearedAt),
        };
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function recordHallOfGodsAttempt(biomeId: string): void {
  const biome = resolveHallOfGodsBiome(biomeId);
  if (!biome) return;
  const canonical = biome.id;
  const all = loadHallOfGodsRecords();
  const prev = Object.prototype.hasOwnProperty.call(all, canonical)
    ? all[canonical]
    : createEmptyRecord(canonical);
  all[canonical] = {
    ...prev,
    attempts: Math.min(Number.MAX_SAFE_INTEGER, prev.attempts + 1),
  };
  saveHallOfGodsRecords(all);
}

export function recordHallOfGodsClear(
  biomeId: string,
  elapsedMs: number,
  bindings: readonly DungeonBindingId[]
): { record: HallOfGodsBossRecord; newlyUnlockedTier: HallOfGodsMedal | null; saved: boolean } {
  const biome = resolveHallOfGodsBiome(biomeId);
  if (!biome) {
    return {
      record: createEmptyRecord(typeof biomeId === 'string' ? biomeId : ''),
      newlyUnlockedTier: null,
      saved: false,
    };
  }
  const canonical = biome.id;
  const rules = resolveBindingRules(bindings);
  const all = loadHallOfGodsRecords();
  const prev = Object.prototype.hasOwnProperty.call(all, canonical)
    ? all[canonical]
    : createEmptyRecord(canonical);
  const validElapsed =
    typeof elapsedMs === 'number' && Number.isFinite(elapsedMs) && elapsedMs > 0
      ? Math.max(1, Math.round(elapsedMs))
      : null;

  const unlockedRadiant = rules.isRadiant;
  const unlockedAscended = rules.isRadiant || rules.count >= 2;
  const nextAttuned = true;
  const nextAscended = prev.ascended || unlockedAscended;
  const nextRadiant = prev.radiant || unlockedRadiant;

  let newlyUnlockedTier: HallOfGodsMedal | null = null;
  if (!prev.radiant && nextRadiant) {
    newlyUnlockedTier = 'radiant';
  } else if (!prev.ascended && nextAscended) {
    newlyUnlockedTier = 'ascended';
  } else if (!prev.attuned && nextAttuned) {
    newlyUnlockedTier = 'attuned';
  }

  const nextBestTimeMs =
    validElapsed !== null
      ? prev.bestTimeMs === null
        ? validElapsed
        : Math.min(prev.bestTimeMs, validElapsed)
      : prev.bestTimeMs;

  const next: HallOfGodsBossRecord = {
    biomeId: canonical,
    attuned: nextAttuned,
    ascended: nextAscended,
    radiant: nextRadiant,
    bestTimeMs: nextBestTimeMs,
    bestBindingsCount: Math.max(prev.bestBindingsCount, rules.count),
    clears: Math.min(Number.MAX_SAFE_INTEGER, prev.clears + 1),
    attempts: Math.min(Number.MAX_SAFE_INTEGER, Math.max(prev.attempts, prev.clears + 1)),
    lastClearedAt: Date.now(),
  };

  all[canonical] = next;
  const saved = saveHallOfGodsRecords(all);
  if (saved && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      window.dispatchEvent(new Event('dongdong:achievement-check'));
    } catch {
      // Ignore event dispatch errors in restricted environments
    }
  }

  return { record: next, newlyUnlockedTier, saved };
}

export function getHallOfGodsSummary(): HallOfGodsSummary {
  const records = loadHallOfGodsRecords();
  let attunedCount = 0;
  let ascendedCount = 0;
  let radiantCount = 0;
  for (const biome of DUNGEON_BIOMES) {
    const rec = Object.prototype.hasOwnProperty.call(records, biome.id)
      ? records[biome.id]
      : undefined;
    if (!rec) continue;
    if (rec.attuned) attunedCount += 1;
    if (rec.ascended) ascendedCount += 1;
    if (rec.radiant) radiantCount += 1;
  }
  return {
    total: DUNGEON_BIOMES.length,
    attunedCount,
    ascendedCount,
    radiantCount,
  };
}

export function getHighestMedal(rec?: HallOfGodsBossRecord): HallOfGodsMedal {
  if (!rec) return 'none';
  if (rec.radiant) return 'radiant';
  if (rec.ascended) return 'ascended';
  if (rec.attuned) return 'attuned';
  return 'none';
}
