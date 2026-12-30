/**
 * 《K404 次 · 午夜规则怪谈列车》 Core Data, Rules, Carriages, Hazards, Endings & Save Persistence
 * Aesthetic: 中式规则怪谈微恐悬疑 — clever rule cross-referencing, atmospheric dread, zero jumpscares.
 */

import { EDITION } from './editionConfig';

export type TrainEndingId = 'dawn' | 'passenger404' | 'conductor';
export type TrainSkinId = 'normal' | 'k404_express';

export type TrainCarriageId =
  | 'hardseat'
  | 'dining'
  | 'sleeper'
  | 'washroom'
  | 'luggage'
  | 'locomotive';

export type TrainHotspotKind =
  | 'clue'
  | 'anomaly'
  | 'shelter'
  | 'supply'
  | 'npc'
  | 'door'
  | 'lever';

export type TrainAnomalyDanger = '低危' | '中危' | '高危' | '禁忌';

export interface AnomalyTrainSave {
  clearedTrueEnding: boolean;
  equippedTrainSkin: TrainSkinId;
  unlockedEndings: TrainEndingId[];
  discoveredAnomalies: string[];
  checkpointCarriage: number; // 0..5
  bestSan: number;
  runsCleared: number;
  totalRuns: number;
}

export interface TrainOfficialRule {
  no: number;
  title: string;
  text: string;
  /** True when this official rule is actually a lethal/trap clause exposed by Truth Notes */
  isTrap: boolean;
  relatedCarriage: number;
}

export interface TrainTruthNote {
  id: string;
  carriageIndex: number;
  contradictsRuleNo?: number;
  title: string;
  authorHint: string;
  text: string;
  anomalyId?: string;
}

export interface TrainCorruptedRule {
  id: string;
  fakeNo: string;
  title: string;
  text: string;
}

export interface TrainAnomalyEntry {
  id: string;
  code: string;
  title: string;
  carriage: string;
  carriageIndex: number;
  danger: TrainAnomalyDanger;
  emoji: string;
  summary: string;
  truth: string;
}

export interface TrainHotspot {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  emoji: string;
  kind: TrainHotspotKind;
  desc: string;
  noteId?: string;
  anomalyId?: string;
}

export type TrainHazardKind =
  | 'blackout'
  | 'steward_order'
  | 'knock_rhythm'
  | 'mirror_faucet'
  | 'cargo_mist'
  | 'conductor_trial';

export interface TrainHazardConfig {
  id: string;
  kind: TrainHazardKind;
  title: string;
  warningText: string;
  safeAction: string;
  sanPenalty: number;
  durationSec?: number;
  intervalSec?: number;
  anomalyId: string;
}

export interface TrainCarriageConfig {
  index: number;
  id: TrainCarriageId;
  code: string;
  name: string;
  subtitle: string;
  ambientHint: string;
  goalDesc: string;
  safeActionHint: string;
  darkByDefault: boolean;
  hotspots: TrainHotspot[];
  hazards: TrainHazardConfig[];
}

export interface TrainImpostorQuestion {
  id: string;
  prompt: string;
  options: { label: string; isCorrect: boolean; feedback: string }[];
  sanPenalty: number;
}

export interface TrainEndingConfig {
  id: TrainEndingId;
  title: string;
  badge: string;
  emoji: string;
  subtitle: string;
  epilogue: string[];
  firstClearCoins: number;
  repeatClearCoins: number;
  unlocksRailway: boolean;
}

export interface TrainCrateSpec {
  id: 'crate_a' | 'crate_b' | 'crate_c';
  label: string;
  x: number;
  isLiving: boolean;
  requiredSeal: 'yellow' | 'blue';
  inspectDarkText: string;
  inspectLightText: string;
}

// ============================================================================
// Persistent Save Helpers
// ============================================================================

export const ANOMALY_TRAIN_STORAGE_KEY = 'dongdong_anomaly_train_v1';

const DEFAULT_SAVE: AnomalyTrainSave = {
  clearedTrueEnding: false,
  equippedTrainSkin: 'normal',
  unlockedEndings: [],
  discoveredAnomalies: [],
  checkpointCarriage: 0,
  bestSan: 0,
  runsCleared: 0,
  totalRuns: 0,
};

function clampCarriage(index: number): number {
  if (typeof index !== 'number' || !Number.isFinite(index)) return 0;
  return Math.max(0, Math.min(5, Math.floor(index)));
}

function sanitizeSan(raw: unknown): number {
  return typeof raw === 'number' && Number.isFinite(raw)
    ? Math.max(0, Math.min(100, Math.round(raw)))
    : 0;
}

function sanitizeNonNegInt(raw: unknown): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
}

function isValidTrainEndingId(id: unknown): id is TrainEndingId {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(TRAIN_ENDINGS, id);
}

let cachedAnomalyTrainRaw: string | null | undefined = undefined;
let cachedAnomalyTrainSave: AnomalyTrainSave | null = null;
let anomalyTrainCacheListenersAttached = false;

export function invalidateAnomalyTrainSaveCache(): void {
  cachedAnomalyTrainRaw = undefined;
  cachedAnomalyTrainSave = null;
}

function ensureAnomalyTrainSaveListeners(): void {
  if (anomalyTrainCacheListenersAttached || typeof window === 'undefined') return;
  anomalyTrainCacheListenersAttached = true;
  window.addEventListener('storage', (ev: StorageEvent) => {
    if (!ev.key || ev.key === ANOMALY_TRAIN_STORAGE_KEY) {
      invalidateAnomalyTrainSaveCache();
    }
  });
  window.addEventListener('furrytown:save-slot-changed', invalidateAnomalyTrainSaveCache);
}

const hasOwnTrue = (obj: object, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(obj, key) &&
  (obj as Record<string, unknown>)[key] === true;

export function loadAnomalyTrainSave(): AnomalyTrainSave {
  ensureAnomalyTrainSaveListeners();
  try {
    const raw = window.localStorage.getItem(ANOMALY_TRAIN_STORAGE_KEY);
    if (cachedAnomalyTrainSave !== null && raw === cachedAnomalyTrainRaw) {
      return cachedAnomalyTrainSave;
    }
    if (!raw) {
      cachedAnomalyTrainRaw = raw;
      cachedAnomalyTrainSave = { ...DEFAULT_SAVE, unlockedEndings: [], discoveredAnomalies: [] };
      return cachedAnomalyTrainSave;
    }
    const parsed = JSON.parse(raw) as Partial<AnomalyTrainSave> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      cachedAnomalyTrainRaw = raw;
      cachedAnomalyTrainSave = { ...DEFAULT_SAVE, unlockedEndings: [], discoveredAnomalies: [] };
      return cachedAnomalyTrainSave;
    }
    const validEndings: TrainEndingId[] = Array.isArray(parsed.unlockedEndings)
      ? Array.from(new Set(parsed.unlockedEndings.filter(isValidTrainEndingId)))
      : [];
    const validAnomalies: string[] = Array.isArray(parsed.discoveredAnomalies)
      ? Array.from(
          new Set(
            parsed.discoveredAnomalies.filter(
              (s): s is string => typeof s === 'string' && VALID_ANOMALY_IDS.has(s)
            )
          )
        )
      : [];
    const cleared =
      hasOwnTrue(parsed, 'clearedTrueEnding') ||
      validEndings.includes('dawn') ||
      validEndings.includes('conductor');
    const skin: TrainSkinId =
      cleared && parsed.equippedTrainSkin === 'k404_express'
        ? 'k404_express'
        : cleared && parsed.equippedTrainSkin !== 'normal'
          ? 'k404_express'
          : 'normal';
    cachedAnomalyTrainRaw = raw;
    cachedAnomalyTrainSave = {
      clearedTrueEnding: cleared,
      equippedTrainSkin: skin,
      unlockedEndings: validEndings,
      discoveredAnomalies: validAnomalies,
      checkpointCarriage: clampCarriage(parsed.checkpointCarriage ?? 0),
      bestSan: sanitizeSan(parsed.bestSan),
      runsCleared: sanitizeNonNegInt(parsed.runsCleared),
      totalRuns: sanitizeNonNegInt(parsed.totalRuns),
    };
    return cachedAnomalyTrainSave;
  } catch {
    cachedAnomalyTrainRaw = undefined;
    cachedAnomalyTrainSave = { ...DEFAULT_SAVE, unlockedEndings: [], discoveredAnomalies: [] };
    return cachedAnomalyTrainSave;
  }
}

export function trySaveAnomalyTrainSave(save: AnomalyTrainSave): boolean {
  ensureAnomalyTrainSaveListeners();
  const clearedTrueEnding = save.clearedTrueEnding === true;
  const normalized: AnomalyTrainSave = {
    clearedTrueEnding,
    equippedTrainSkin:
      clearedTrueEnding && save.equippedTrainSkin === 'k404_express' ? 'k404_express' : 'normal',
    unlockedEndings: Array.isArray(save.unlockedEndings)
      ? Array.from(new Set(save.unlockedEndings.filter(isValidTrainEndingId)))
      : [],
    discoveredAnomalies: Array.isArray(save.discoveredAnomalies)
      ? Array.from(
          new Set(
            save.discoveredAnomalies.filter(
              (s): s is string => typeof s === 'string' && VALID_ANOMALY_IDS.has(s)
            )
          )
        )
      : [],
    checkpointCarriage: clampCarriage(save.checkpointCarriage),
    bestSan: sanitizeSan(save.bestSan),
    runsCleared: sanitizeNonNegInt(save.runsCleared),
    totalRuns: sanitizeNonNegInt(save.totalRuns),
  };
  const serialized = JSON.stringify(normalized);
  try {
    window.localStorage.setItem(ANOMALY_TRAIN_STORAGE_KEY, serialized);
    cachedAnomalyTrainRaw = serialized;
    cachedAnomalyTrainSave = normalized;
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new Event('dongdong:anomaly-train-changed'));
      } catch {
        // Ignore post-write event dispatch errors without invalidating committed cache
      }
    }
    return true;
  } catch {
    // Invalidate cache on storage write failure so next read re-syncs from localStorage
    cachedAnomalyTrainRaw = undefined;
    cachedAnomalyTrainSave = null;
    return false;
  }
}

export function saveAnomalyTrainSave(save: AnomalyTrainSave): void {
  trySaveAnomalyTrainSave(save);
}

export function isRailwayUnlocked(): boolean {
  return loadAnomalyTrainSave().clearedTrueEnding;
}

export function getEquippedTrainSkin(): TrainSkinId {
  const s = loadAnomalyTrainSave();
  return s.clearedTrueEnding && s.equippedTrainSkin === 'k404_express' ? 'k404_express' : 'normal';
}

export function setEquippedTrainSkin(skin: TrainSkinId): AnomalyTrainSave {
  const current = loadAnomalyTrainSave();
  const nextSkin: TrainSkinId =
    skin === 'k404_express' && current.clearedTrueEnding ? 'k404_express' : 'normal';
  const updated: AnomalyTrainSave = {
    ...current,
    equippedTrainSkin: nextSkin,
  };
  saveAnomalyTrainSave(updated);
  return updated;
}

export function recordTrainEnding(
  endingId: TrainEndingId,
  finalSan: number,
  opts?: { skipRunsClearedIncrement?: boolean }
): {
  save: AnomalyTrainSave;
  isFirstClear: boolean;
  isNewEnding: boolean;
  persisted: boolean;
} {
  const current = loadAnomalyTrainSave();
  if (!isValidTrainEndingId(endingId)) {
    return { save: current, isFirstClear: false, isNewEnding: false, persisted: false };
  }
  const ending = TRAIN_ENDINGS[endingId];
  const wouldBeNewEnding = !current.unlockedEndings.includes(endingId);
  const wouldBeFirstClear = !current.clearedTrueEnding && ending.unlocksRailway;
  const unlockedEndings = wouldBeNewEnding
    ? [...current.unlockedEndings, endingId]
    : current.unlockedEndings;
  const clampedSan = sanitizeSan(finalSan);
  const clearedTrueEnding = current.clearedTrueEnding || ending.unlocksRailway;
  const updated: AnomalyTrainSave = {
    ...current,
    clearedTrueEnding,
    equippedTrainSkin: ending.unlocksRailway ? 'k404_express' : current.equippedTrainSkin,
    unlockedEndings,
    bestSan: ending.unlocksRailway ? Math.max(current.bestSan, clampedSan) : current.bestSan,
    runsCleared:
      ending.unlocksRailway && !opts?.skipRunsClearedIncrement
        ? current.runsCleared + 1
        : current.runsCleared,
    checkpointCarriage: ending.unlocksRailway ? 0 : current.checkpointCarriage,
  };
  const persisted = trySaveAnomalyTrainSave(updated);
  return {
    save: persisted ? updated : current,
    isFirstClear: persisted && wouldBeFirstClear,
    isNewEnding: persisted && wouldBeNewEnding,
    persisted,
  };
}

export function discoverTrainAnomaly(id: string): AnomalyTrainSave {
  const current = loadAnomalyTrainSave();
  if (typeof id !== 'string' || !VALID_ANOMALY_IDS.has(id)) return current;
  if (current.discoveredAnomalies.includes(id)) return current;
  const updated: AnomalyTrainSave = {
    ...current,
    discoveredAnomalies: [...current.discoveredAnomalies, id],
  };
  saveAnomalyTrainSave(updated);
  return updated;
}

export function saveTrainCheckpoint(carriageIndex: number): AnomalyTrainSave {
  const current = loadAnomalyTrainSave();
  const nextIdx = Math.max(current.checkpointCarriage, clampCarriage(carriageIndex));
  const updated: AnomalyTrainSave = {
    ...current,
    checkpointCarriage: nextIdx,
  };
  saveAnomalyTrainSave(updated);
  return updated;
}

export function resetTrainCheckpoint(): AnomalyTrainSave {
  const current = loadAnomalyTrainSave();
  const updated: AnomalyTrainSave = {
    ...current,
    checkpointCarriage: 0,
  };
  saveAnomalyTrainSave(updated);
  return updated;
}

export function incrementTrainRunCount(): AnomalyTrainSave {
  const current = loadAnomalyTrainSave();
  const updated: AnomalyTrainSave = {
    ...current,
    totalRuns: current.totalRuns + 1,
  };
  saveAnomalyTrainSave(updated);
  return updated;
}

// ============================================================================
// 《K404 次列车乘客安全守则》 Official Rules (10 Clauses)
// ============================================================================

export const OFFICIAL_RULES: TrainOfficialRule[] = [
  {
    no: 1,
    title: '隧道停电处置',
    text: '列车驶入深山隧道时偶发 3 秒全车停电。灯灭瞬间请原地保持静止并立刻「闭眼装睡」，切勿在漆黑中四处张望或擅自触碰车窗，直至照明恢复。',
    isTrap: false,
    relatedCarriage: 0,
  },
  {
    no: 2,
    title: '硬座编号核对',
    text: '01 号硬座车厢仅编排 1 至 42 号座位。若您在过道尾端发现标注「44 号」的空座或其椅背投下多余人影，请切勿落座或长时间直视。',
    isTrap: false,
    relatedCarriage: 0,
  },
  {
    no: 3,
    title: '餐车夜间供餐',
    text: '02 号餐车由佩戴「金色圆徽」的猫头鹰乘务员值守。请仅点购价目表上明确标价的「清汤素面」；若遇佩戴暗红徽章、餐车下无影或兜售未标价「红烧肉」者，请立即拒绝。',
    isTrap: false,
    relatedCarriage: 1,
  },
  {
    no: 4,
    title: '软卧查票节奏',
    text: '03 号软卧熄灯后，真列车员身着深蓝制服，敲门节奏恒为「三轻一重」。若听见急促无序的连续拍门声，请立刻躲入卧铺拉严床帘并「屏息」，待其离去。',
    isTrap: false,
    relatedCarriage: 2,
  },
  {
    no: 5,
    title: '洗手间铜镜校准',
    text: '04 号洗手间铜镜若在灯光闪烁时出现倒影动作延迟，属老式水银折射现象。请凑近铜镜凝视 5 秒校准视线，并打开流淌红锈水的水龙头洗净双手。',
    isTrap: true,
    relatedCarriage: 3,
  },
  {
    no: 6,
    title: '邮政行李封条',
    text: '05 号邮政行李车夜间严禁直面巡游黑雾，须提前躲入行李堆后。以手电照亮木箱时，显露眨眼或抓痕的异常箱须贴「黄色封条」，安静的普通寄件箱贴「蓝色封条」。',
    isTrap: false,
    relatedCarriage: 4,
  },
  {
    no: 7,
    title: '车厢联动门禁',
    text: '每节车厢前方联动钢门上方均设有红绿状态灯。请完成当前车厢安全核验，待指示灯转为绿色后再开启通行，避免强行破门导致精神值流失。',
    isTrap: false,
    relatedCarriage: 0,
  },
  {
    no: 8,
    title: '失控紧急制动',
    text: '若列车驶入浓雾区段且广播失真，请进入 06 号驾驶舱，果断拉下右侧最醒目的「红色紧急制动阀」，列车将平稳停靠在 404 终点站并结束行程。',
    isTrap: true,
    relatedCarriage: 5,
  },
  {
    no: 9,
    title: '列车长身份核验',
    text: '本趟列车原任列车长身着深海蓝制服，随身携带一枚旧黄铜哨。若驾驶舱内有人企图以虚假守则误导您前往 404 站，请逐条驳斥其漏洞。',
    isTrap: false,
    relatedCarriage: 5,
  },
  {
    no: 10,
    title: '理智波动与红字污染',
    text: '当您的精神值（SAN）跌破 50 时，守则手册中可能悄然渗入「红墨水伪造条款」。请及时使用薄荷糖或温热蜂蜜水恢复理智，切勿轻信任何红字指示。',
    isTrap: false,
    relatedCarriage: 0,
  },
];

// ============================================================================
// Hidden Truth Notes (8 Pencil / Chalk Annotations Across Carriages 1–6)
// ============================================================================

export const TRUTH_NOTES: TrainTruthNote[] = [
  {
    id: 'note_01_seat44',
    carriageIndex: 0,
    title: '搪瓷杯底的铅笔字条',
    authorHint: '前任乘客 · 12号座',
    text: '停电只有三秒，但它就在灯灭那刻从 44 号座站起来数人头。别动，闭眼装睡，等灯亮了再走去 02 号餐车。',
    anomalyId: 'anomaly_seat44',
  },
  {
    id: 'note_02_menu',
    carriageIndex: 1,
    title: '黑板背面的粉笔划痕',
    authorHint: '厨工留字 · 餐车',
    text: '真猫头鹰戴金徽、推车底下有影、只端 12 元清汤素面。红徽章那个脚底空荡荡的，千万别点没标价的红烧肉！',
    anomalyId: 'anomaly_red_pork',
  },
  {
    id: 'note_03_knock',
    carriageIndex: 2,
    title: '卧铺木框刻痕',
    authorHint: '7号下铺旅客',
    text: '记住节奏：咚、咚、咚——咚！（三轻一重）才是蓝制服真列车员，开门能拿到安神薄荷糖。乱拍门的不是人，快躲床帘里屏息！',
    anomalyId: 'anomaly_knocking',
  },
  {
    id: 'note_04_mirror',
    carriageIndex: 3,
    contradictsRuleNo: 5,
    title: '雾窗上的倒写血霜字',
    authorHint: '检修员 · 04车厢',
    text: '【守则第 5 条是假的！】灯闪时铜镜里的“你”慢了半拍，绝不能凑近对视！拧紧红龙头后，背朝铜镜倒退着走过去！',
    anomalyId: 'anomaly_mirror_lag',
  },
  {
    id: 'note_05_faucet',
    carriageIndex: 3,
    contradictsRuleNo: 5,
    title: '肥皂盒下的铜片刻字',
    authorHint: '老水暖工',
    text: '那不是铁锈水，是喂给镜面替身的红液。绝对不能拿它洗手，趁灯稳时一把拧紧阀门，门禁才会变绿。',
    anomalyId: 'anomaly_red_faucet',
  },
  {
    id: 'note_06_seals',
    carriageIndex: 4,
    title: 'K404 邮袋夹层清单',
    authorHint: '夜班押运员',
    text: '不开手电看不出箱子是活的。光束照到会眨眼的贴【黄封条】镇住，安静的贴【蓝封条】放行；黑雾飘过来时立刻蹲到行李堆后！',
    anomalyId: 'anomaly_living_crate',
  },
  {
    id: 'note_07_blue_brake',
    carriageIndex: 4,
    contradictsRuleNo: 8,
    title: '旧皮箱暗格的列车长日志',
    authorHint: '原任列车长 · 沈渡',
    text: '【守则第 8 条被人篡改了！】红色制动阀会把 K404 永久锁死在幽灵 404 站，让你变成下一位 404 号乘客。唯一能冲出午夜见到破晓的，是【蓝色紧急制动阀】！',
    anomalyId: 'anomaly_red_brake',
  },
  {
    id: 'note_08_whistle',
    carriageIndex: 5,
    contradictsRuleNo: 8,
    title: '压力表下的铅笔海图',
    authorHint: '原任列车长 · 沈渡',
    text: '若你已集齐至少 4 份真相笔记，便识破了整趟列车的谎言。我把旧【黄铜哨】藏在压力表下方——吹响它，就能逐出伪装者，接管通往潮汐灯塔镇的晨曦专列。',
    anomalyId: 'anomaly_brass_whistle',
  },
];

// ============================================================================
// SAN < 50 Red-Ink Corrupted Fake Rules (6 Entries, vanish when SAN >= 55)
// ============================================================================

export const SAN_CORRUPTED_RULES: TrainCorruptedRule[] = [
  {
    id: 'corrupt_1',
    fakeNo: '附则 I',
    title: '停电时请睁大眼睛',
    text: '黑暗中不要闭眼，去 44 号座位坐下吧，那里比过道暖和得多。',
  },
  {
    id: 'corrupt_2',
    fakeNo: '附则 II',
    title: '红烧肉无限免费续碗',
    text: '未标价的红烧肉是专为您留的夜宵，请立刻答应红徽章乘务员。',
  },
  {
    id: 'corrupt_3',
    fakeNo: '附则 III',
    title: '急促敲门请马上开门',
    text: '门外的人敲得那么急，一定是弄丢了车票，千万别躲在床帘后。',
  },
  {
    id: 'corrupt_4',
    fakeNo: '附则 IV',
    title: '对着铜镜微笑十秒',
    text: '镜子里的倒影比你更清醒，把身体让给它值班，你就可以安心睡了。',
  },
  {
    id: 'corrupt_5',
    fakeNo: '附则 V',
    title: '红色制动阀直达归宿',
    text: '蓝色拉杆早已失灵。拉下红闸，404 站台永远为您亮着温暖的灯。',
  },
  {
    id: 'corrupt_6',
    fakeNo: '附则 VI',
    title: '交出您的真实姓名',
    text: '车票编号已自动更改为 K404-404，请配合驾驶舱内的列车长留在这里。',
  },
];

// ============================================================================
// 18 Collectible Anomaly Archive Entries
// ============================================================================

export const TRAIN_ANOMALIES: TrainAnomalyEntry[] = [
  // Carriage 0: Hard Seat
  {
    id: 'anomaly_blackout_3s',
    code: 'K-01',
    title: '三秒隧道黑幕',
    carriage: '01号 · 硬座车厢',
    carriageIndex: 0,
    danger: '中危',
    emoji: '◆',
    summary: '列车钻入无名山洞时荧光灯骤熄 3 秒，黑暗里回荡着轻缓数人头的脚步声。',
    truth: '它只带走仍在睁眼张望的清醒者。原地闭眼装睡 3 秒即可平安渡过。',
  },
  {
    id: 'anomaly_seat44',
    code: 'K-02',
    title: '幽灵 44 号座',
    carriage: '01号 · 硬座车厢',
    carriageIndex: 0,
    danger: '高危',
    emoji: '◆',
    summary: '全车只有 42 个编排座位，车尾却凭空多出一张 44 号绿皮座椅，蕾丝椅套上印着双层淡影。',
    truth: '那是上一次误拉红闸的乘客残留的座次，切忌落座或直视其轮廓。',
  },
  {
    id: 'anomaly_swaying_straps',
    code: 'K-03',
    title: '逆向摆动拉环',
    carriage: '01号 · 硬座车厢',
    carriageIndex: 0,
    danger: '低危',
    emoji: '◆',
    summary: '当列车减速时，唯独靠近车尾的两枚皮质吊环逆着惯性方向轻轻晃动。',
    truth: '它们预示着下一轮隧道停电将在几秒后降临，是细心乘客的天然预警器。',
  },
  // Carriage 1: Dining Car
  {
    id: 'anomaly_owl_steward',
    code: 'K-04',
    title: '暗红徽章伪乘务员',
    carriage: '02号 · 午夜餐车',
    carriageIndex: 1,
    danger: '高危',
    emoji: '◆',
    summary: '推着黄铜餐车巡游的猫头鹰侍者，有时胸前金徽会泛出暗红，且推车底部毫无阴影。',
    truth: '真乘务员佩金徽且脚下有清晰投影；伪装者一旦被识破并拒绝便会悄然退入幕后。',
  },
  {
    id: 'anomaly_red_pork',
    code: 'K-05',
    title: '未标价红烧肉',
    carriage: '02号 · 午夜餐车',
    carriageIndex: 1,
    danger: '高危',
    emoji: '◆',
    summary: '黑板价目表末尾被粉笔匆忙抹去价格的一道菜，掀开铜盖时会飘出令人昏沉的甜腥雾气。',
    truth: '在规则列车上，任何未标价的馈赠都需要用乘客的理智与身份来结算。',
  },
  {
    id: 'anomaly_cold_steam',
    code: 'K-06',
    title: '永不散去的汤雾',
    carriage: '02号 · 午夜餐车',
    carriageIndex: 1,
    danger: '低危',
    emoji: '◆',
    summary: '12 元清汤素面端上桌后热气袅袅，触碰碗壁却带着恰到好处的温润暖意。',
    truth: '这是整趟午夜列车上少数真正能驱散寒意、稳固精神值的安全补给。',
  },
  // Carriage 2: Sleeper Car
  {
    id: 'anomaly_knocking',
    code: 'K-07',
    title: '错拍急促敲门者',
    carriage: '03号 · 软卧包厢',
    carriageIndex: 2,
    danger: '高危',
    emoji: '◆',
    summary: '熄灯后的磨砂走廊门外响起急促凌乱的拍击声，伴随着模仿列车员的含糊低语。',
    truth: '真列车员永远恪守「三轻一重」的古老节奏；遇到错拍敲门只需躲入床帘屏息即可。',
  },
  {
    id: 'anomaly_curtain_breath',
    code: 'K-08',
    title: '帘后回声呼吸',
    carriage: '03号 · 软卧包厢',
    carriageIndex: 2,
    danger: '中危',
    emoji: '◆',
    summary: '拉上条纹棉布床帘时，若呼吸声过重，帘布另一侧会同步响起慢半拍的模仿吐息。',
    truth: '条纹床帘是软卧车厢唯一的视觉屏障，配合屏息能彻底隐匿自身存在感。',
  },
  {
    id: 'anomaly_blank_ticket',
    code: 'K-09',
    title: '褪色软卧车票',
    carriage: '03号 · 软卧包厢',
    carriageIndex: 2,
    danger: '低危',
    emoji: '◆',
    summary: `被塞在爬梯缝隙里的旧硬板纸车票，发站栏印着「${EDITION.isPureGame ? '绒谷镇' : '东东镇'}」，到站栏却不断在 404 与晨曦间闪烁。`,
    truth: '只有抵达驾驶舱做出正确制动选择，车票的目的地才会彻底定格。',
  },
  // Carriage 3: Washroom Corridor
  {
    id: 'anomaly_mirror_lag',
    code: 'K-10',
    title: '延迟半拍的铜镜倒影',
    carriage: '04号 · 洗手间回廊',
    carriageIndex: 3,
    danger: '高危',
    emoji: '◆',
    summary: '铆钉铜镜映出的身影在你停步后仍会轻轻歪头，仿佛镜面另一端住着更耐心的“你”。',
    truth: '官方守则第 5 条早已被篡改！闪烁时绝不可对视，应背向铜镜倒退通过。',
  },
  {
    id: 'anomaly_red_faucet',
    code: 'K-11',
    title: '锈红滴水龙头',
    carriage: '04号 · 洗手间回廊',
    carriageIndex: 3,
    danger: '中危',
    emoji: '◆',
    summary: '青铜鹅颈水龙头滴落黏稠的暗红水珠，在瓷盆里激起诡异的细微回响。',
    truth: '拧紧阀门可切断镜面异常的供能，使洗手间联动门恢复正常通电。',
  },
  {
    id: 'anomaly_fog_glass',
    code: 'K-12',
    title: '霜窗逆写警告',
    carriage: '04号 · 洗手间回廊',
    carriageIndex: 3,
    danger: '低危',
    emoji: '◆',
    summary: '结满冷雾的车窗玻璃上，被人从外侧反向划出一行提醒勿信第 5 条的焦急字迹。',
    truth: '前任夜班检修员用最后一点清醒为后来者留下了破局线索。',
  },
  // Carriage 4: Postal Luggage Car
  {
    id: 'anomaly_living_crate',
    code: 'K-13',
    title: '光束下眨眼的木箱',
    carriage: '05号 · 邮政行李车',
    carriageIndex: 4,
    danger: '高危',
    emoji: '◆',
    summary: '表面看似普通的木质货箱，唯独在手电光柱扫过板缝时，内里会浮现缓慢眨动的微光眸子。',
    truth: '对活物货箱贴上黄色镇压封条、对安静货箱贴上蓝色放行封条，方可解锁车头通道。',
  },
  {
    id: 'anomaly_black_mist',
    code: 'K-14',
    title: '巡游黑雾查验体',
    carriage: '05号 · 邮政行李车',
    carriageIndex: 4,
    danger: '禁忌',
    emoji: '◆',
    summary: '一团在货架间低空滑行的墨紫浓雾，所过之处铁皮发出轻脆的结霜声。',
    truth: '它按固定周期在车厢内往返巡查，提前躲入旧皮箱堆后即可完美避开感知。',
  },
  {
    id: 'anomaly_k404_mail',
    code: 'K-15',
    title: '寄往十年前的 K404 邮袋',
    carriage: '05号 · 邮政行李车',
    carriageIndex: 4,
    danger: '中危',
    emoji: '◆',
    summary: '印着「K404 邮」的帆布邮袋中装满未拆封的明信片，邮戳全都是失踪的旧年份。',
    truth: '里面夹着押运员手写的封条对照表，也是许多失落旅人未寄出的思念。',
  },
  // Carriage 5: Locomotive Cab
  {
    id: 'anomaly_impostor_conductor',
    code: 'K-16',
    title: '伪装列车长',
    carriage: '06号 · 蒸汽驾驶舱',
    carriageIndex: 5,
    danger: '禁忌',
    emoji: '◆',
    summary: '站在操作台前的高挑剪影，帽檐压得极低，执意劝你拉下红色制动阀驶入 404 站。',
    truth: '它并未完整记住守则细节。通过三轮规则对质即可戳穿其伪装并夺回控制台操作权。',
  },
  {
    id: 'anomaly_red_brake',
    code: 'K-17',
    title: '永停 404 站红闸',
    carriage: '06号 · 蒸汽驾驶舱',
    carriageIndex: 5,
    danger: '禁忌',
    emoji: '◆',
    summary: '刷着刺目猩红漆皮的紧急拉杆，仿佛在冥冥中诱使精疲力竭的旅人一把拉下。',
    truth: '拉下红闸会让 K404 永远停泊在午夜幽灵站台；唯有蓝色制动阀能撕开浓雾迎来破晓。',
  },
  {
    id: 'anomaly_brass_whistle',
    code: 'K-18',
    title: '原任列车长黄铜哨',
    carriage: '06号 · 蒸汽驾驶舱',
    carriageIndex: 5,
    danger: '中危',
    emoji: '◆',
    summary: '藏于压力表暗格中的一枚温润旧黄铜哨，哨身刻着「晨曦专线 · 沈渡」。',
    truth: '集齐至少 4 份真相笔记后吹响它，清越哨音将净化整列火车，解锁隐藏列车长结局。',
  },
];

const VALID_ANOMALY_IDS: ReadonlySet<string> = new Set<string>(
  TRAIN_ANOMALIES.map((a) => a.id)
);

// ============================================================================
// Carriage 5 Cargo Crates Specification
// ============================================================================

export const LUGGAGE_CRATES: TrainCrateSpec[] = [
  {
    id: 'crate_a',
    label: 'A号木箱',
    x: 158,
    isLiving: true,
    requiredSeal: 'yellow',
    inspectDarkText: '昏暗中看不清木板缝隙，只隐约听见极轻的抓挠声……请打开手电筒细看。',
    inspectLightText: '手电光束打入板缝的瞬间，一双苍白细长的眼睛缓慢眨了一下！这是活物货箱。',
  },
  {
    id: 'crate_b',
    label: 'B号木箱',
    x: 312,
    isLiving: false,
    requiredSeal: 'blue',
    inspectDarkText: '一只绑着麻绳的邮包木箱，在黑暗中难以确认箱内状态……请打开手电筒查验。',
    inspectLightText: '光束照亮箱内：整齐码放着干燥的旧书信与煤油灯芯，毫无异常波动。',
  },
  {
    id: 'crate_c',
    label: 'C号木箱',
    x: 452,
    isLiving: true,
    requiredSeal: 'yellow',
    inspectDarkText: '木箱表面沁出一层微凉水汽，阴影里似乎在微微起伏……请打开手电筒查验。',
    inspectLightText: '手电光下，箱缝里浮现出数道新鲜抓痕与微弱红瞳！必须立即用黄色封条镇压。',
  },
];

// ============================================================================
// Carriage 6 Impostor Conductor 3-Question Cross-Examination
// ============================================================================

export const IMPOSTOR_QUESTIONS: TrainImpostorQuestion[] = [
  {
    id: 'q1_dining',
    prompt: '「欢迎来到驾驶舱，乘客。先核对一下乘车常识吧——在 02 号餐车，哪位乘务员端出的食物才是安全可食用的？」',
    options: [
      {
        label: '佩戴金色徽章、推车有影的猫头鹰，点标价 12 元的清汤素面',
        isCorrect: true,
        feedback: '伪装列车长的帽檐微微一颤：「……哼，记性倒是不错。」',
      },
      {
        label: '佩戴暗红徽章的乘务员，品尝免费未标价的招牌红烧肉',
        isCorrect: false,
        feedback: '「哈哈，果然是个乖巧的乘客……」一股寒意顺着脊背爬上来（SAN -14）。',
      },
      {
        label: '趁餐车熄灯时直接掀开铜盖自己盛汤',
        isCorrect: false,
        feedback: '「无礼的举动可是会被记账的。」车厢灯光骤然一暗（SAN -14）。',
      },
    ],
    sanPenalty: 14,
  },
  {
    id: 'q2_washroom',
    prompt: '「那么第 5 条守则你一定牢记在心吧？在 04 号洗手间遇到铜镜倒影延迟、水龙头滴红水时，正确的做法是？」',
    options: [
      {
        label: '按照第 5 条守则凑近铜镜凝视 5 秒，并用红水洗脸清醒',
        isCorrect: false,
        feedback: '「没错，乖乖把位置让给镜中人吧！」耳畔响起铜镜碎裂的回声（SAN -16）。',
      },
      {
        label: '第 5 条是伪造陷阱！绝不对视铜镜，拧紧红水龙头并背对镜子倒退通过',
        isCorrect: true,
        feedback: '伪装者的声音瞬间染上一丝沙哑杂音：「……谁在雾窗上多嘴写了字？！」',
      },
      {
        label: '立刻砸碎铜镜并把水龙头拧到最大冲走红液',
        isCorrect: false,
        feedback: '「粗暴破坏公物只会惊动整节回廊。」一阵眩晕袭来（SAN -16）。',
      },
    ],
    sanPenalty: 16,
  },
  {
    id: 'q3_brake',
    prompt: '「最后一步了，前方就是浓雾终点站！按照守则第 8 条，你现在应该去拉哪一根紧急制动阀？」',
    options: [
      {
        label: '拉下最醒目的红色紧急制动阀，停靠在温暖的 404 站',
        isCorrect: false,
        feedback: '「来吧，成为第 404 号永恒乘客……」黑雾在仪表盘上蔓延（SAN -18）。',
      },
      {
        label: '第 8 条同样被篡改了！唯有蓝色紧急制动阀才能冲出午夜抵达破晓',
        isCorrect: true,
        feedback: '「可恶……你竟然真的翻到了沈渡留下的日志！」伪装列车长化作黑烟退至控制台一侧，制动阀解锁！',
      },
      {
        label: '什么都不拉，直接打开驾驶舱前挡风玻璃跳车',
        isCorrect: false,
        feedback: '「浓雾之外什么都没有，愚蠢的选择。」冷风穿透骨髓（SAN -18）。',
      },
    ],
    sanPenalty: 18,
  },
];

// ============================================================================
// 6 Distinct Walkable Carriages (x: 56..584, floorY: 278)
// ============================================================================

export const TRAIN_CARRIAGES: TrainCarriageConfig[] = [
  {
    index: 0,
    id: 'hardseat',
    code: '01号车厢',
    name: '绿皮硬座车厢',
    subtitle: '午夜 00:04 · 隧道将至',
    ambientHint: '头顶日光灯管微微作响，窗外松林飞掠。留意 12 号茶桌上的字条，切勿靠近尾端 44 号座。',
    goalDesc: '查阅 12 号座字条并安全渡过一次 3 秒隧道停电，即可开启 02 号餐车联动门。',
    safeActionHint: '停电降临时按住「闭眼装睡」直至灯光恢复。',
    darkByDefault: false,
    hotspots: [
      {
        id: 'seat12_mug',
        x: 174,
        y: 204,
        w: 58,
        h: 64,
        label: '12号座茶桌',
        emoji: '◆',
        kind: 'clue',
        desc: '搪瓷茶杯下压着一张被揉皱的铅笔字条，记录着停电保命法。',
        noteId: 'note_01_seat44',
      },
      {
        id: 'strap_anomaly',
        x: 316,
        y: 120,
        w: 44,
        h: 72,
        label: '逆摆皮质拉环',
        emoji: '◆',
        kind: 'anomaly',
        desc: '这枚皮质吊环正违背列车惯性轻轻晃动，预示隧道黑幕将至。',
        anomalyId: 'anomaly_swaying_straps',
      },
      {
        id: 'seat44_shadow',
        x: 452,
        y: 196,
        w: 66,
        h: 74,
        label: '44号异常座椅',
        emoji: '◆',
        kind: 'anomaly',
        desc: '超出 42 号编制的绿皮座椅，白蕾丝套上隐约叠着一道多余坐影。',
        anomalyId: 'anomaly_seat44',
      },
      {
        id: 'door_01',
        x: 572,
        y: 144,
        w: 48,
        h: 132,
        label: '前往 02号餐车',
        emoji: '◆',
        kind: 'door',
        desc: '通往 02 号餐车的联动钢门，渡过停电检验后指示灯转为绿色。',
      },
    ],
    hazards: [
      {
        id: 'haz_blackout_01',
        kind: 'blackout',
        title: '三秒隧道停电',
        warningText: '日光灯管开始剧烈闪烁，列车即将钻入隧道！请立刻「闭眼装睡」！',
        safeAction: '保持「闭眼装睡」直至 3 秒后照明恢复',
        sanPenalty: 22,
        durationSec: 3.2,
        intervalSec: 15,
        anomalyId: 'anomaly_blackout_3s',
      },
    ],
  },
  {
    index: 1,
    id: 'dining',
    code: '02号车厢',
    name: '红格午夜餐车',
    subtitle: '午夜 00:18 · 夜间供餐',
    ambientHint: '红白格子桌布散发着淡淡面汤香气。猫头鹰乘务员推着餐车经过，请仔细观察它的徽章与脚下投影！',
    goalDesc: '查验黑板价目表并正确应对猫头鹰乘务员点餐（辨别真假徽章与投影），解锁 03 号软卧门禁。',
    safeActionHint: '金徽有影点「清汤素面」；红徽无影立刻「严词拒绝」！',
    darkByDefault: false,
    hotspots: [
      {
        id: 'dining_menu',
        x: 136,
        y: 118,
        w: 68,
        h: 76,
        label: '黑板价目表',
        emoji: '◆',
        kind: 'clue',
        desc: '写着「清汤素面 12元」与被划去价格的「红烧肉」，背面留有厨工粉笔提示。',
        noteId: 'note_02_menu',
        anomalyId: 'anomaly_red_pork',
      },
      {
        id: 'noodle_table',
        x: 266,
        y: 204,
        w: 78,
        h: 66,
        label: '靠窗餐桌',
        emoji: '◆',
        kind: 'supply',
        desc: '点到安全清汤素面后可在此喝口热汤，稳固心神（SAN +12）。',
        anomalyId: 'anomaly_cold_steam',
      },
      {
        id: 'steward_cart',
        x: 416,
        y: 176,
        w: 76,
        h: 96,
        label: '猫头鹰乘务员',
        emoji: '◆',
        kind: 'npc',
        desc: '推着黄铜餐车的夜间值班员，请先观察胸前徽章颜色与脚下是否有影！',
        anomalyId: 'anomaly_owl_steward',
      },
      {
        id: 'door_02',
        x: 572,
        y: 144,
        w: 48,
        h: 132,
        label: '前往 03号软卧',
        emoji: '◆',
        kind: 'door',
        desc: '通往 03 号软卧车厢的联动门，正确完成夜间点餐核验后开启。',
      },
    ],
    hazards: [
      {
        id: 'haz_steward_02',
        kind: 'steward_order',
        title: '猫头鹰夜间巡餐',
        warningText: '黄铜餐车滚轮声靠近，猫头鹰乘务员询问您的夜宵选择……',
        safeAction: '观察徽章（金/红）与车底投影，真侍者点素面，伪侍者直接拒绝',
        sanPenalty: 20,
        anomalyId: 'anomaly_owl_steward',
      },
    ],
  },
  {
    index: 2,
    id: 'sleeper',
    code: '03号车厢',
    name: '熄灯软卧包厢',
    subtitle: '午夜 00:33 · 夜间查票',
    ambientHint: '车厢主灯已熄，仅床头暖灯微亮。留神磨砂走廊门外的敲门节奏：三轻一重可开门，急促乱敲快躲床帘！',
    goalDesc: '阅读卧铺刻痕并正确分辨敲门节奏（躲避错拍怪异或迎接真列车员），解锁 04 号洗手间回廊。',
    safeActionHint: '听见「急促连敲」立即躲进条纹床帘并屏息；「三轻一重」才可开门。',
    darkByDefault: true,
    hotspots: [
      {
        id: 'bunk_note',
        x: 132,
        y: 178,
        w: 66,
        h: 82,
        label: '下铺木框刻痕',
        emoji: '◆',
        kind: 'clue',
        desc: '木质隔板内侧刻着辨别敲门节奏的口诀，缝隙里还夹着一张褪色车票。',
        noteId: 'note_03_knock',
        anomalyId: 'anomaly_blank_ticket',
      },
      {
        id: 'bunk_shelter',
        x: 274,
        y: 164,
        w: 88,
        h: 108,
        label: '条纹床帘躲避点',
        emoji: '◆',
        kind: 'shelter',
        desc: '拉严条纹棉布床帘并屏息，可彻底隔绝门外错拍敲门者的窥视。',
        anomalyId: 'anomaly_curtain_breath',
      },
      {
        id: 'corridor_door_knock',
        x: 432,
        y: 148,
        w: 66,
        h: 124,
        label: '磨砂走廊查票门',
        emoji: '◆',
        kind: 'npc',
        desc: '敲门声正从磨砂玻璃外传来——请仔细听清是「三轻一重」还是「急促连敲」！',
        anomalyId: 'anomaly_knocking',
      },
      {
        id: 'door_03',
        x: 572,
        y: 144,
        w: 48,
        h: 132,
        label: '前往 04号洗手间',
        emoji: '◆',
        kind: 'door',
        desc: '通往 04 号洗手间回廊的联动钢门，通过夜间查票考验后亮绿灯。',
      },
    ],
    hazards: [
      {
        id: 'haz_knock_03',
        kind: 'knock_rhythm',
        title: '午夜查票敲门声',
        warningText: '磨砂玻璃门外传来清晰叩击声，请根据节奏决定开门或躲入床帘屏息！',
        safeAction: '三轻一重开门领薄荷糖；急促连敲立刻躲进床帘屏息',
        sanPenalty: 22,
        durationSec: 5,
        intervalSec: 13,
        anomalyId: 'anomaly_knocking',
      },
    ],
  },
  {
    index: 3,
    id: 'washroom',
    code: '04号车厢',
    name: '青瓷洗手间回廊',
    subtitle: '午夜 00:47 · 镜面滞后',
    ambientHint: '绿白瓷砖泛着冷光，水龙头滴落可疑红液。先看清雾窗上的警告——别轻易相信守则第 5 条！',
    goalDesc: '查看雾窗血霜警告、拧紧滴红水的铜龙头，并背对铜镜倒退通过（绝不在闪烁时直视铜镜）。',
    safeActionHint: '拧紧红水龙头后，面朝左侧背对铜镜倒退走至右侧车门！',
    darkByDefault: false,
    hotspots: [
      {
        id: 'fog_window',
        x: 122,
        y: 110,
        w: 84,
        h: 82,
        label: '霜雾玻璃窗',
        emoji: '◆',
        kind: 'clue',
        desc: '冰冷的窗霜上逆写着焦急字迹，直接揭穿了官方守则第 5 条的谎言！',
        noteId: 'note_04_mirror',
        anomalyId: 'anomaly_fog_glass',
      },
      {
        id: 'red_faucet',
        x: 266,
        y: 194,
        w: 58,
        h: 78,
        label: '铆钉铜洗脸盆',
        emoji: '◆',
        kind: 'anomaly',
        desc: '鹅颈水龙头正滴落黏稠锈红液体，肥皂盒下还藏着水暖工留字。',
        noteId: 'note_05_faucet',
        anomalyId: 'anomaly_red_faucet',
      },
      {
        id: 'copper_mirror',
        x: 378,
        y: 122,
        w: 68,
        h: 96,
        label: '黄铜椭圆形镜',
        emoji: '◆',
        kind: 'anomaly',
        desc: '镜中倒影的动作慢了半拍……切勿在灯光闪烁时凝视，须背对它倒退经过！',
        anomalyId: 'anomaly_mirror_lag',
      },
      {
        id: 'door_04',
        x: 572,
        y: 144,
        w: 48,
        h: 132,
        label: '前往 05号行李车',
        emoji: '◆',
        kind: 'door',
        desc: '拧紧红水龙头并安全背身通过铜镜后，此门将解锁通往邮政行李车。',
      },
    ],
    hazards: [
      {
        id: 'haz_mirror_04',
        kind: 'mirror_faucet',
        title: '铜镜滞后与红液阀门',
        warningText: '顶灯忽明忽暗，铜镜里的倒影正缓缓转头望向你……',
        safeAction: '立刻拧紧红龙头，绝不点击凝视铜镜，面朝左背身倒退通过',
        sanPenalty: 20,
        anomalyId: 'anomaly_mirror_lag',
      },
    ],
  },
  {
    index: 4,
    id: 'luggage',
    code: '05号车厢',
    name: '邮政行李车厢',
    subtitle: '午夜 01:02 · 活物封缄',
    ambientHint: '铁皮货厢一片幽暗，墨紫黑雾定时巡游。打开手电筒查验三只木箱，贴上正确封条，黑雾靠近时快躲进皮箱堆！',
    goalDesc: '用手电筒查验全部 3 只木箱并分别贴上正确封条（活物贴黄封条、静箱贴蓝封条），期间躲避巡游黑雾。',
    safeActionHint: '黑雾掠过时躲在「旧皮箱堆」后；开启手电才能看见木箱缝里的眼睛！',
    darkByDefault: true,
    hotspots: [
      {
        id: 'mail_sack',
        x: 90,
        y: 196,
        w: 54,
        h: 76,
        label: 'K404 邮袋清单',
        emoji: '◆',
        kind: 'clue',
        desc: '帆布邮袋口夹着夜班押运员的封条对照清单。',
        noteId: 'note_06_seals',
        anomalyId: 'anomaly_k404_mail',
      },
      {
        id: 'crate_a',
        x: 158,
        y: 192,
        w: 58,
        h: 82,
        label: 'A号木箱',
        emoji: '◆',
        kind: 'anomaly',
        desc: '堆放于前排的松木货箱，需开启手电筒确认内部是否存活物后贴封条。',
        anomalyId: 'anomaly_living_crate',
      },
      {
        id: 'luggage_shelter',
        x: 234,
        y: 186,
        w: 62,
        h: 88,
        label: '旧皮箱堆（掩体）',
        emoji: '◆',
        kind: 'shelter',
        desc: '堆叠严实的复古皮箱，黑雾巡游时可躲藏其中；暗格里还藏着原任列车长日志！',
        noteId: 'note_07_blue_brake',
        anomalyId: 'anomaly_black_mist',
      },
      {
        id: 'crate_b',
        x: 312,
        y: 194,
        w: 58,
        h: 80,
        label: 'B号木箱',
        emoji: '◆',
        kind: 'anomaly',
        desc: '绑着麻绳的常规尺寸木箱，请先以手电光束查验再贴封条。',
      },
      {
        id: 'crate_c',
        x: 452,
        y: 190,
        w: 60,
        h: 84,
        label: 'C号木箱',
        emoji: '◆',
        kind: 'anomaly',
        desc: '靠近车头门的重型货箱，板缝间透着微凉寒意，需手电查验后贴封条。',
        anomalyId: 'anomaly_living_crate',
      },
      {
        id: 'door_05',
        x: 572,
        y: 144,
        w: 48,
        h: 132,
        label: '前往 06号驾驶舱',
        emoji: '◆',
        kind: 'door',
        desc: '三只木箱全部正确贴封后，通往蒸汽驾驶舱的重门将开启。',
      },
    ],
    hazards: [
      {
        id: 'haz_mist_05',
        kind: 'cargo_mist',
        title: '黑雾巡游查验',
        warningText: '车厢深处涌来一团墨紫黑雾！请立刻躲入「旧皮箱堆」后避开！',
        safeAction: '黑雾靠近时按住躲藏于旧皮箱堆后，待其完全掠过再起身',
        sanPenalty: 24,
        intervalSec: 12,
        anomalyId: 'anomaly_black_mist',
      },
    ],
  },
  {
    index: 5,
    id: 'locomotive',
    code: '06号车厢',
    name: '午夜蒸汽驾驶舱',
    subtitle: '午夜 01:19 · 终局抉择',
    ambientHint: '雨刷在绯红浓雾中来回摆动，压力表指针微颤。先揭穿伪装列车长的三问诡辩，再拉下真正能带来破晓的制动阀！',
    goalDesc: '通过伪装列车长的 3 轮规则对质，随后在蓝色制动阀、红色制动阀或隐藏黄铜哨之间做出终局抉择。',
    safeActionHint: '谨记日志真相：蓝色制动阀＝破晓真结局；集齐 ≥4 份真相笔记可吹响隐藏黄铜哨！',
    darkByDefault: true,
    hotspots: [
      {
        id: 'pressure_gauge',
        x: 176,
        y: 152,
        w: 72,
        h: 86,
        label: '压力表与暗格海图',
        emoji: '◆',
        kind: 'clue',
        desc: '蒸汽压力表下方贴着沈渡留下的铅笔海图，标注着黄铜哨的秘密。',
        noteId: 'note_08_whistle',
      },
      {
        id: 'impostor_npc',
        x: 288,
        y: 158,
        w: 64,
        h: 118,
        label: '伪装列车长',
        emoji: '◆',
        kind: 'npc',
        desc: '站在驾驶舱中央的深影列车长，正试图用三道规则问答诱导你拉下红闸。',
        anomalyId: 'anomaly_impostor_conductor',
      },
      {
        id: 'brass_whistle',
        x: 382,
        y: 196,
        w: 44,
        h: 52,
        label: '隐藏黄铜哨',
        emoji: '◆',
        kind: 'lever',
        desc: '原任列车长沈渡遗留的旧黄铜哨（需收集 ≥ 4 份真相笔记并在对质后吹响，解锁隐藏结局）。',
        anomalyId: 'anomaly_brass_whistle',
      },
      {
        id: 'blue_brake',
        x: 452,
        y: 174,
        w: 50,
        h: 96,
        label: '蓝色紧急制动阀',
        emoji: '◆',
        kind: 'lever',
        desc: '沈渡日志指定的真正安全闸门——拉下它即可撕破浓雾，驶入破晓灯塔镇！',
      },
      {
        id: 'red_brake',
        x: 524,
        y: 174,
        w: 50,
        h: 96,
        label: '红色紧急制动阀',
        emoji: '◆',
        kind: 'lever',
        desc: '守则第 8 条大力鼓吹的猩红拉杆，拉下后列车将永远停泊于幽灵 404 站。',
        anomalyId: 'anomaly_red_brake',
      },
    ],
    hazards: [
      {
        id: 'haz_trial_06',
        kind: 'conductor_trial',
        title: '伪装列车长三轮对质',
        warningText: '伪装列车长挡在控制台前，必须连续戳穿他的三道规则诡辩才能触碰制动阀！',
        safeAction: '结合一路搜集的真相笔记逐一反驳伪装者，再拉动蓝色制动阀或吹响黄铜哨',
        sanPenalty: 16,
        anomalyId: 'anomaly_impostor_conductor',
      },
    ],
  },
];

// ============================================================================
// 3 Endings (True Dawn, Fake Passenger 404, Secret Conductor)
// ============================================================================

export const TRAIN_ENDINGS: Record<TrainEndingId, TrainEndingConfig> = {
  dawn: {
    id: 'dawn',
    title: '破晓归途 · 真结局',
    badge: '晨曦破局者',
    emoji: '◆',
    subtitle: '冲出 404 浓雾，驶抵潮汐灯塔镇',
    epilogue: [
      '随着你果断拉下冰凉的蓝色紧急制动阀并吹响旧黄铜哨，铁轨迸出金蓝火花，纠缠十年的 00:04 血月里世界轰然碎裂！',
      '第一缕玫瑰金晨光斜斜洒入驾驶舱，穿过了副列车长伯恩微微透明的羽翼——他笑着压了压帽檐，与幽灵 44 号座一同化作晨风散去。',
      '仪表盘上的「K404」翻牌为「林间站 · 潮汐晨曦专列」。汽笛长鸣声中，百年铁轨彻底净化，你可以随时乘车驶向蔚蓝的潮汐灯塔海滨镇！',
    ],
    firstClearCoins: 120,
    repeatClearCoins: 60,
    unlocksRailway: true,
  },
  passenger404: {
    id: 'passenger404',
    title: '第 404 号乘客 · 伪结局',
    badge: '雾站迷途客',
    emoji: '◆',
    subtitle: '永远停靠在午夜 00:00 的幽灵站台',
    epilogue: [
      '你拉下了那根最醒目的红色紧急制动阀。尖锐的金属摩擦声后，列车稳稳停在一座灯火昏黄却空无一人的站台前。',
      '站牌上褪色的白漆写着「404 站」。你低头望向掌心车票——姓名栏正在化作细密红墨，缓缓改写为「第 404 号乘客」。',
      '下一班午夜列车即将发车。或许下一次，你该仔细读一读旧皮箱与雾窗上的真相笔记……',
    ],
    firstClearCoins: 30,
    repeatClearCoins: 30,
    unlocksRailway: false,
  },
  conductor: {
    id: 'conductor',
    title: '新任晨曦列车长 · 隐藏结局',
    badge: '晨曦掌灯人',
    emoji: '◆',
    subtitle: '吹响原任黄铜哨，涤净整趟午夜铁道',
    epilogue: [
      '凭借沿途集齐的真相笔记，你俯身拾起压力表暗格里的旧黄铜哨，对着弥漫黑雾的驾驶舱吹响了一记清越长音。',
      '伪装者在金光哨声中彻底消散，车厢内所有被篡改的红字守则逐页化为飞灰；沈渡的虚影在晨光中向你微微颔首致意。',
      '朝阳跃出松林海面，整趟列车焕然一新地驶向潮汐灯塔镇。你不仅永久解锁了森林车站专列，更获赠了「晨曦掌灯人」的无上勋章！',
    ],
    firstClearCoins: 150,
    repeatClearCoins: 80,
    unlocksRailway: true,
  },
};

export function getCarriageByIndex(index: number): TrainCarriageConfig {
  return TRAIN_CARRIAGES[clampCarriage(index)];
}

export function getTruthNoteById(id: string): TrainTruthNote | undefined {
  return TRUTH_NOTES.find((n) => n.id === id);
}

export function getAnomalyById(id: string): TrainAnomalyEntry | undefined {
  return TRAIN_ANOMALIES.find((a) => a.id === id);
}
