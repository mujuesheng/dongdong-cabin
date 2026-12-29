import type { BiomeBackdropStyle } from './dungeonBiomes';
import {
  BOSS_AI_CATALOG_24,
  resolveBossAIScript,
  type BiomeBossAIScript,
  type BossMoveKind,
} from './dungeonBossCatalog24.ts';

// ============================================================================
// 《东东的小屋》 Hall of Gods — 24 Boss Tactical Intel & Counterplay Matrix
// ============================================================================
// Pure, zero-DOM, Node-testable helper derived directly from the real 24-Boss
// Calamity AI scripts in `dungeonBossCatalog24.ts`.
// ============================================================================

export type BossDangerTier = 'I' | 'II' | 'III' | 'IV';
export type BossMobilityLabel = '稳固' | '灵动' | '狂袭';

export interface BossTacticalIntel {
  bossId: string;
  dangerTier: BossDangerTier;
  phaseCount: number;
  signatureWarning: string;
  recommendedCounter: string;
  mobilityLabel: BossMobilityLabel;
}

interface BossTacticalGuidance {
  signatureWarning: string;
  recommendedCounter: string;
}

const CANONICAL_BIOME_ORDER: readonly BiomeBackdropStyle[] = [
  'forest',
  'temple',
  'snow',
  'fungal',
  'swamp',
  'candy',
  'sakura',
  'toybox',
  'castle',
  'crystal',
  'school',
  'office',
  'prison',
  'pyramid',
  'steampunk',
  'library',
  'volcano',
  'alien',
  'cyber',
  'ocean',
  'astral',
  'graveyard',
  'palace',
  'matrix',
] as const;

/** Maps differing `BiomeDef.id` strings to their canonical `BiomeBackdropStyle` key. */
const BIOME_ID_ALIASES: Readonly<Record<string, BiomeBackdropStyle>> = Object.assign(
  Object.create(null),
  {
    snowfield: 'snow',
    mushroom: 'fungal',
    secret_toybox: 'toybox',
    secret_library: 'library',
    secret_matrix: 'matrix',
  }
);

/** Hand-tuned 1-line tactical warnings & counter builds aligned with each Boss's real P1/P2/P3 moveset. */
const BOSS_TACTICAL_GUIDANCE_24: Readonly<Record<BiomeBackdropStyle, BossTacticalGuidance>> = {
  forest: {
    signatureWarning: 'P2回旋扑袭接藤蔓冲天柱，P3花瓣密阵封锁走位',
    recommendedCounter: '中程风筝 / 范围清小怪',
  },
  temple: {
    signatureWarning: '双轨巨型石轮碾压全场，P2开启3核护盾配棱镜圣矛',
    recommendedCounter: '下劈弹刀 / 爆发破盾',
  },
  snow: {
    signatureWarning: '极寒封地迫使滞空，高速弹珠撞墙叠急刹冰晶雷',
    recommendedCounter: '高台滞空 / 爆发破盾',
  },
  fungal: {
    signatureWarning: 'P2引力孢涡强拉入心，叠加酸沼封地与阿基米德孢旋',
    recommendedCounter: '高机动冲刺 / 远程风筝',
  },
  swamp: {
    signatureWarning: '腐沼封地接双轨毒球滚轮，回旋鳄扑切屏反杀',
    recommendedCounter: '高台滞空 / 下劈弹刀',
  },
  candy: {
    signatureWarning: '糖果弹珠全屏反弹，P2护盾期叠加礼花雷与花瓣绽放',
    recommendedCounter: '下劈弹刀 / 爆发破盾',
  },
  sakura: {
    signatureWarning: '高速Z字折斩接双侧幻影夹击，P3悬停樱刃全屏锁定',
    recommendedCounter: '二段跳闪避 / 反手爆发',
  },
  toybox: {
    signatureWarning: '90°折转骰子突袭盲区，双轨锯轮配高速弹珠连撞',
    recommendedCounter: '下劈弹刀 / 爆发破盾',
  },
  castle: {
    signatureWarning: '镜像近卫左右夹击，P2护盾后接U型俯冲与双轴圣剑',
    recommendedCounter: '高机动冲刺 / 爆发破盾',
  },
  crystal: {
    signatureWarning: '4核星盾高额减伤，8字冲撞叠加双轴棱镜剑与直角折射',
    recommendedCounter: '高频破盾 / 垂直闪避',
  },
  school: {
    signatureWarning: '时停粉笔结界合围秒杀，叠加90°折转粉笔与试卷雷区',
    recommendedCounter: '留冲刺破笼 / 爆发破盾',
  },
  office: {
    signatureWarning: '双轨卡纸滚轮封锁高低位，Z字狂冲衔接直角KPI急拐',
    recommendedCounter: '下劈弹刀 / 爆发破盾',
  },
  prison: {
    signatureWarning: 'P2虚空封地叠加双轨铁球碾压，回旋锁链连续追猎',
    recommendedCounter: '高台滞空 / 下劈破盾',
  },
  pyramid: {
    signatureWarning: '流沙黑洞持续向心牵引，叠加烈日螺旋与U型俯冲',
    recommendedCounter: '高机动抗吸 / 爆发破盾',
  },
  steampunk: {
    signatureWarning: '天地双轨巨型齿轮压场，弹珠蒸汽冲叠加回旋锯风暴',
    recommendedCounter: '持续下劈弹刀 / 爆发破盾',
  },
  library: {
    signatureWarning: '时停书刃合围接引力黑洞，4核护盾与90°符文连番压迫',
    recommendedCounter: '高频破盾 / 留冲刺破笼',
  },
  volcano: {
    signatureWarning: '岩浆大面积封地迫使腾空，炎龙U冲衔接烈焰柱与熔岩雷',
    recommendedCounter: '空中滞留 / 爆发破盾',
  },
  alien: {
    signatureWarning: '母舰黑洞强吸叠加双轴旋转死光，P3直角等离子密集齐射',
    recommendedCounter: '近身绕光 / 高频破盾',
  },
  cyber: {
    signatureWarning: '高频90°故障弹配时停刀笼，全息夹击与Z字闪斩连发',
    recommendedCounter: '极限冲刺无敌帧 / 爆发破盾',
  },
  ocean: {
    signatureWarning: '深海黑洞拉扯叠加潮汐螺旋，双轴悬停鱼叉锁定瞬杀',
    recommendedCounter: '高机动抗吸 / 爆发破盾',
  },
  astral: {
    signatureWarning: '星渊黑洞叠灾厄弹幕墙，P3高速星璇配双轴星剑压境',
    recommendedCounter: '微操穿幕 / 抓破盾1.6×爆发',
  },
  graveyard: {
    signatureWarning: '冥火封地压缩站位，镜像骑士高速夹击配血莲花瓣阵',
    recommendedCounter: '二段跳滞空 / 爆发破盾',
  },
  palace: {
    signatureWarning: '时停圣光笼衔接双轴白金圣枪，高机动光翼俯冲瞬切',
    recommendedCounter: '留冲刺破笼 / 爆发破盾',
  },
  matrix: {
    signatureWarning: '最高频时停源码笼叠BUG黑洞，直角弹幕与全息Z闪齐发',
    recommendedCounter: '满机动无敌帧 / 抓破盾斩杀',
  },
};

function hasMoveKind(script: BiomeBossAIScript, kind: BossMoveKind): boolean {
  return (
    script.p1Cycle.some((m) => m.kind === kind) ||
    script.p2Cycle.some((m) => m.kind === kind) ||
    script.p3DesperationCycle.some((m) => m.kind === kind)
  );
}

function computePhaseCount(script: BiomeBossAIScript): number {
  let count = 0;
  if (script.p1Cycle.length > 0) count += 1;
  if (script.p2Cycle.length > 0) count += 1;
  if (script.p3DesperationCycle.length > 0) count += 1;
  return Math.max(1, count);
}

function computeDangerTier(script: BiomeBossAIScript): BossDangerTier {
  const score =
    script.tempoMult * 40 +
    script.hpMult * 30 +
    script.shieldCoreCount * 2.5 +
    (script.movementMode === 'blink_assassin' ? 3.5 : 0) +
    (hasMoveKind(script, 'time_stop_barrage') ? 2.5 : 0) +
    (hasMoveKind(script, 'gravity_vortex') ? 1.5 : 0);

  if (score >= 115) return 'IV';
  if (score >= 107) return 'III';
  if (score >= 98) return 'II';
  return 'I';
}

function computeMobilityLabel(script: BiomeBossAIScript): BossMobilityLabel {
  if (script.movementMode === 'juggernaut_tank') return '稳固';
  if (script.movementMode === 'blink_assassin') return '狂袭';
  if (script.movementMode === 'grounded_hunter' && script.tempoMult >= 1.25) return '狂袭';
  return '灵动';
}

function buildIntelForBiome(
  biomeId: BiomeBackdropStyle,
  reportedBossId: string = biomeId
): BossTacticalIntel {
  const script = BOSS_AI_CATALOG_24[biomeId];
  const guidance = BOSS_TACTICAL_GUIDANCE_24[biomeId];
  return {
    bossId: reportedBossId,
    dangerTier: computeDangerTier(script),
    phaseCount: computePhaseCount(script),
    signatureWarning: guidance.signatureWarning,
    recommendedCounter: guidance.recommendedCounter,
    mobilityLabel: computeMobilityLabel(script),
  };
}

function resolveCanonicalBiome(rawBossId: string): BiomeBackdropStyle | null {
  const key = rawBossId.trim();
  if (!key) return null;

  if (Object.prototype.hasOwnProperty.call(BOSS_AI_CATALOG_24, key)) {
    return key as BiomeBackdropStyle;
  }

  if (Object.prototype.hasOwnProperty.call(BIOME_ID_ALIASES, key)) {
    return BIOME_ID_ALIASES[key];
  }

  // Probe `resolveBossAIScript` with two distinct fallback variants so named Boss IDs
  // (all 55 entries in `BOSS_ID_TO_BIOME`) match deterministically while unknown IDs
  // cleanly return null and trigger the dedicated fallback intel.
  const probeA = resolveBossAIScript(key, 'forestWolf');
  const probeB = resolveBossAIScript(key, 'crystalQueen');
  if (probeA.biomeId === probeB.biomeId) {
    return probeA.biomeId;
  }

  return null;
}

const ALL_BOSS_INTEL_24: readonly BossTacticalIntel[] = CANONICAL_BIOME_ORDER.map((biomeId) =>
  buildIntelForBiome(biomeId, biomeId)
);

/**
 * Returns deterministic tactical intelligence for any of the 24 biome Bosses
 * (accepts canonical `BiomeBackdropStyle`, `BiomeDef.id`, or any of the 55 named `BiomeBossDef.id` keys).
 */
export function getBossTacticalIntel(bossId: string): BossTacticalIntel {
  const normalized = typeof bossId === 'string' ? bossId.trim() : '';
  const biomeId = resolveCanonicalBiome(normalized);
  if (biomeId) {
    return buildIntelForBiome(biomeId, normalized || biomeId);
  }
  return {
    bossId: normalized || 'unknown',
    dangerTier: 'II',
    phaseCount: 2,
    signatureWarning: '留意红色预警线与阶段狂暴弹幕，避开连续突进路径',
    recommendedCounter: '高机动冲刺 / 稳健中程输出',
    mobilityLabel: '灵动',
  };
}

/** Returns tactical intelligence for all 24 Hall of Gods biome Bosses in canonical order. */
export function getAllBossTacticalIntel(): BossTacticalIntel[] {
  return ALL_BOSS_INTEL_24.map((item) => ({ ...item }));
}
