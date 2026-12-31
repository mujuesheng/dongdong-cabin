/**
 * 《福瑞小镇》六大地区 × 36 阶段原神式魔神任务引擎
 * 主线总标题：《星穹归航纪事 · 失落的第四百零四拍》
 *
 * 严格遵循策略 A（逐区解锁 + 老存档无痛兼容）：
 *   序章·福瑞绒谷 → 第一章·潮汐灯塔海滨镇 → 第二章·珊瑚珍珠岛
 *   → 第三章·赤枫古镇 → 第四章·极光雪松镇 → 第五章/终章·404 星海动物园与归航大祭典
 */

import { isRailwayUnlocked } from './anomalyTrainData';
import { loadExplorationProgress } from './character';
import { loadDungeonClearRecords } from './dungeonClearRecords';
import { loadFarmSave } from './farmState';
import { loadFriendBondState } from './friendBonding';
import { isGhostShipCleared } from './ghostShipScript';
import { isLighthouseMysteryCleared } from './lighthouseStoryScript';
import { isMapleParadeCleared } from './mapleParadeScript';
import { isMidnightZooCleared } from './midnightZooScript';
import { isSnowstormManorCleared } from './snowstormManorScript';
import { ARC_01_VALLEY } from './storyArcs/arc01Valley';
import { ARC_02_SEASIDE } from './storyArcs/arc02Seaside';
import { ARC_03_CORAL } from './storyArcs/arc03Coral';
import { ARC_04_MAPLE } from './storyArcs/arc04Maple';
import { ARC_05_AURORA } from './storyArcs/arc05Aurora';
import { ARC_06_FINALE } from './storyArcs/arc06Finale';
import { STORY_CAST_COMPENDIUM, STORY_CAST_MAP } from './storyArcs/loreCast';
import { isStoryCutsceneActive } from './storyArcs/cutsceneStaging';
import type {
  StoryBeat,
  StoryCaseClue,
  StoryCastEntry,
  StoryChoice,
  StoryFollowUpBeat,
  StoryGateRequirement,
  StoryMood,
  StoryQuestNode,
  StoryQuestNodeId,
  StoryRegionArcDef,
  StoryRegionId,
} from './storyArcs/types';
import { loadCookingState } from './townCooking';
import { loadTownMeta, tryAddTownHoneyCoins } from './townEconomy';
import { GAMEPLAY_LOOP_CHANGED_EVENT, loadGameplayLoopState } from './townGameplayLoop';
import type { WorldZone } from './world';

export type {
  StoryBeat,
  StoryCaseClue,
  StoryCastEntry,
  StoryChoice,
  StoryFollowUpBeat,
  StoryGateRequirement,
  StoryMood,
  StoryQuestNode,
  StoryQuestNodeId,
  StoryRegionArcDef,
  StoryRegionId,
};
export { STORY_CAST_COMPENDIUM, STORY_CAST_MAP };

export const STORY_REGION_ARCS: readonly StoryRegionArcDef[] = [
  ARC_01_VALLEY,
  ARC_02_SEASIDE,
  ARC_03_CORAL,
  ARC_04_MAPLE,
  ARC_05_AURORA,
  ARC_06_FINALE,
] as const;

export const ALL_STORY_NODES: readonly StoryQuestNode[] = STORY_REGION_ARCS.flatMap(
  (arc) => arc.nodes,
);

const STORY_NODE_MAP: Readonly<Record<string, StoryQuestNode>> = Object.assign(
  Object.create(null) as Record<string, StoryQuestNode>,
  Object.fromEntries(ALL_STORY_NODES.map((n) => [n.id, n])),
);

const DANGEROUS_STORY_KEYS: ReadonlySet<string> = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);

function isSafeStoryKey(key: string): boolean {
  return key.length > 0 && !DANGEROUS_STORY_KEYS.has(key);
}

const STORY_REGION_MAP: Readonly<Record<StoryRegionId, StoryRegionArcDef>> = {
  valley: ARC_01_VALLEY,
  seaside: ARC_02_SEASIDE,
  coral: ARC_03_CORAL,
  maple: ARC_04_MAPLE,
  aurora: ARC_05_AURORA,
  zoo_finale: ARC_06_FINALE,
};

export type StoryEndingId =
  | 'ending_dawn_truth'
  | 'ending_eternal_shelter'
  | 'ending_true_404';

export interface StoryEndingMeta {
  readonly id: StoryEndingId;
  readonly code: string;
  readonly title: string;
  readonly subtitle: string;
  readonly worldlineLabel: string;
  readonly accent: string;
  readonly badgeBg: string;
  readonly quote: string;
  readonly unlockHint: string;
}

export const STORY_ENDINGS_CATALOG: readonly StoryEndingMeta[] = [
  {
    id: 'ending_dawn_truth',
    code: 'ENDING I',
    title: '破晓：直面残缺的真实',
    subtitle: '撤除七年温室结界，让海风与真实航线重返绒谷',
    worldlineLabel: '破晓真相世界线',
    accent: '#991b1b',
    badgeBg: '#fee2e2',
    quote: '「真相或许带刺，但这座小镇经得起天亮。」',
    unlockHint: '在终章《夜市终审长桌》抉择中，站在「揭开全部真相」一方。',
  },
  {
    id: 'ending_eternal_shelter',
    code: 'ENDING II',
    title: '永昼：续签温柔的谎言',
    subtitle: '五座外域节点共同分担负荷，为所爱之人守住安稳灯火',
    worldlineLabel: '恒温庇护世界线',
    accent: '#1e40af',
    badgeBg: '#dbeafe',
    quote: '「东东不再孤军奋战——这是我们用温柔换来的喘息之年。」',
    unlockHint: '在终章《夜市终审长桌》抉择中，站在「守护眼前恒温庇护」一方。',
  },
  {
    id: 'ending_true_404',
    code: 'TRUE END',
    title: '第四百零四拍 · 归航合弦',
    subtitle: '共担罪与记忆，五域星轨合弦，404 从失联化为四海零距离',
    worldlineLabel: '真结局合弦世界线',
    accent: '#b45309',
    badgeBg: '#fef3c7',
    quote: '「七年来第一次，五座外域的风同时吹进了福瑞绒谷。」',
    unlockHint: '在终章《终审长桌》抉择中，选择「真结局 · 第四百零四拍」。',
  },
] as const;

const STORY_ENDING_ID_SET: ReadonlySet<string> = new Set<string>(
  STORY_ENDINGS_CATALOG.map((e) => e.id),
);

function isStoryEndingId(val: unknown): val is StoryEndingId {
  return typeof val === 'string' && STORY_ENDING_ID_SET.has(val);
}

export interface MainStorySaveState {
  version: 2;
  completedNodeIds: StoryQuestNodeId[];
  rewardedNodeIds: StoryQuestNodeId[];
  choices: Record<string, string>;
  metCharacterIds: string[];
  finaleTitleUnlocked: boolean;
  /** Persistent narrative consequence flags unlocked by choices & cross-examinations */
  storyFlags: string[];
  /** Cumulative set of Grand Finale endings unlocked across playthroughs/replays (up to 3/3) */
  unlockedEndings: StoryEndingId[];
  /** Currently active worldline driving all 7 friends' overworld epilogue dialogues */
  activeEnding: StoryEndingId | null;
  /** Case-file contradiction clues discovered during story investigation */
  collectedCaseClues: StoryCaseClue[];
  /** Moral compass tracking Truth (直面残缺的真实) vs Shelter (续签温柔的谎言) for multi-ending routes */
  stance: {
    truth: number;
    shelter: number;
  };
  /** Character trust/friction scores influenced by player stances & probing questions */
  characterTrust: Record<string, number>;
  lastUpdatedAt: number;
}

export const MAIN_STORY_STORAGE_KEY = 'furry_town_main_story_v1';
export const MAIN_STORY_CHANGED_EVENT = 'furrytown:main-story-changed';
export const OPEN_MAIN_STORY_NODE_EVENT = 'furrytown:open-story-node';
export const MAIN_STORY_WAYFIND_EVENT = 'furrytown:story-wayfind';

const VALID_NODE_ID_SET: ReadonlySet<string> = new Set(ALL_STORY_NODES.map((n) => n.id));

function createDefaultState(): MainStorySaveState {
  return {
    version: 2,
    completedNodeIds: [],
    rewardedNodeIds: [],
    choices: {},
    metCharacterIds: [],
    finaleTitleUnlocked: false,
    storyFlags: [],
    unlockedEndings: [],
    activeEnding: null,
    collectedCaseClues: [],
    stance: { truth: 0, shelter: 0 },
    characterTrust: {},
    lastUpdatedAt: 0,
  };
}

function cloneMainStoryState(state: MainStorySaveState): MainStorySaveState {
  return {
    ...state,
    completedNodeIds: [...state.completedNodeIds],
    rewardedNodeIds: [...state.rewardedNodeIds],
    choices: { ...state.choices },
    metCharacterIds: [...state.metCharacterIds],
    storyFlags: [...state.storyFlags],
    unlockedEndings: [...state.unlockedEndings],
    collectedCaseClues: state.collectedCaseClues.map((clue) => ({ ...clue })),
    stance: { ...state.stance },
    characterTrust: { ...state.characterTrust },
  };
}

let cachedStoryRaw: string | null | undefined = undefined;
let cachedStoryState: MainStorySaveState | null = null;
let mainStoryCacheListenersBound = false;
let suppressSelfStoryInvalidate = false;

const ACTIVE_STORY_SPOT_CACHE_TTL_MS = 5000;
const activeStorySpotCache = new Map<
  WorldZone,
  { expiresAt: number; spot: ActiveStoryGroundSpot | null }
>();

function invalidateActiveStorySpotCache(): void {
  activeStorySpotCache.clear();
}

export function invalidateMainStoryCache(): void {
  cachedStoryRaw = undefined;
  cachedStoryState = null;
  activeStorySpotCache.clear();
}

function ensureMainStoryCacheListeners(): void {
  if (mainStoryCacheListenersBound || typeof window === 'undefined') return;
  mainStoryCacheListenersBound = true;
  window.addEventListener('storage', (ev: StorageEvent) => {
    if (!ev.key || ev.key === MAIN_STORY_STORAGE_KEY) {
      invalidateMainStoryCache();
    } else {
      invalidateActiveStorySpotCache();
    }
  });
  window.addEventListener('furrytown:save-slot-changed', invalidateMainStoryCache);
  window.addEventListener(MAIN_STORY_CHANGED_EVENT, () => {
    if (suppressSelfStoryInvalidate) return;
    invalidateMainStoryCache();
  });
  window.addEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, invalidateActiveStorySpotCache);
  window.addEventListener('dongdong:achievement-check', invalidateActiveStorySpotCache);
  window.addEventListener('focus', invalidateActiveStorySpotCache);
}

export function loadMainStoryState(): MainStorySaveState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultState();
    }
    ensureMainStoryCacheListeners();
    const raw = window.localStorage.getItem(MAIN_STORY_STORAGE_KEY);
    if (cachedStoryState !== null && raw === cachedStoryRaw) {
      return cloneMainStoryState(cachedStoryState);
    }
    activeStorySpotCache.clear();
    if (!raw) {
      const def = createDefaultState();
      cachedStoryRaw = raw;
      cachedStoryState = def;
      return cloneMainStoryState(def);
    }
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      const def = createDefaultState();
      cachedStoryRaw = raw;
      cachedStoryState = def;
      return cloneMainStoryState(def);
    }

    // Graceful migration from legacy v1 schema if present
    if (parsed.version === 1) {
      const watchedActs = Array.isArray(parsed.watchedActs) ? parsed.watchedActs : [];
      const finaleUnlocked =
        (Object.prototype.hasOwnProperty.call(parsed, 'finaleTitleUnlocked') &&
          parsed.finaleTitleUnlocked === true) ||
        watchedActs.includes(5);
      const migrated: MainStorySaveState = {
        version: 2,
        completedNodeIds: watchedActs.includes(0) ? ['q01_1'] : [],
        rewardedNodeIds: [],
        choices: {},
        metCharacterIds: watchedActs.includes(0) ? ['dongdong', 'cuicuisha'] : [],
        finaleTitleUnlocked: finaleUnlocked,
        storyFlags: [],
        unlockedEndings: finaleUnlocked ? ['ending_true_404'] : [],
        activeEnding: finaleUnlocked ? 'ending_true_404' : null,
        collectedCaseClues: [],
        stance: { truth: 0, shelter: 0 },
        characterTrust: {},
        lastUpdatedAt:
          typeof parsed.lastWatchedAt === 'number' &&
          Number.isFinite(parsed.lastWatchedAt) &&
          parsed.lastWatchedAt >= 0
            ? parsed.lastWatchedAt
            : 0,
      };
      cachedStoryRaw = raw;
      cachedStoryState = migrated;
      return cloneMainStoryState(migrated);
    }

    const completedNodeIds = Array.isArray(parsed.completedNodeIds)
      ? Array.from(
          new Set(
            parsed.completedNodeIds.filter(
              (id): id is StoryQuestNodeId => typeof id === 'string' && VALID_NODE_ID_SET.has(id),
            ),
          ),
        )
      : [];

    const rewardedNodeIds = Array.isArray(parsed.rewardedNodeIds)
      ? Array.from(
          new Set(
            parsed.rewardedNodeIds.filter(
              (id): id is StoryQuestNodeId => typeof id === 'string' && VALID_NODE_ID_SET.has(id),
            ),
          ),
        )
      : [];

    const choices: Record<string, string> = {};
    if (parsed.choices && typeof parsed.choices === 'object' && !Array.isArray(parsed.choices)) {
      for (const [k, v] of Object.entries(parsed.choices as Record<string, unknown>)) {
        if (isSafeStoryKey(k) && typeof v === 'string' && v.trim()) {
          choices[k] = v.trim();
        }
      }
    }

    const metCharacterIds = Array.isArray(parsed.metCharacterIds)
      ? Array.from(
          new Set(
            parsed.metCharacterIds.filter(
              (id): id is string =>
                typeof id === 'string' &&
                Object.prototype.hasOwnProperty.call(STORY_CAST_MAP, id),
            ),
          ),
        )
      : [];

    // Also ensure any completed node's introduced cast are reflected
    const metSet = new Set(metCharacterIds);
    for (const nid of completedNodeIds) {
      const node = Object.prototype.hasOwnProperty.call(STORY_NODE_MAP, nid)
        ? STORY_NODE_MAP[nid]
        : undefined;
      if (!node) continue;
      for (const cid of node.introducesCastIds) {
        if (Object.prototype.hasOwnProperty.call(STORY_CAST_MAP, cid)) metSet.add(cid);
      }
    }

    const finaleTitleUnlocked =
      (Object.prototype.hasOwnProperty.call(parsed, 'finaleTitleUnlocked') &&
        parsed.finaleTitleUnlocked === true) ||
      completedNodeIds.includes('q06_6');

    const storyFlags = Array.isArray(parsed.storyFlags)
      ? Array.from(
          new Set(
            parsed.storyFlags.filter(
              (f): f is string => typeof f === 'string' && f.trim().length > 0,
            ),
          ),
        )
      : [];

    const collectedCaseClues: StoryCaseClue[] = [];
    if (Array.isArray(parsed.collectedCaseClues)) {
      const seenClue = new Set<string>();
      for (const rawClue of parsed.collectedCaseClues) {
        if (!rawClue || typeof rawClue !== 'object' || Array.isArray(rawClue)) continue;
        const c = rawClue as Record<string, unknown>;
        if (
          typeof c.id === 'string' &&
          typeof c.title === 'string' &&
          typeof c.summary === 'string' &&
          !seenClue.has(c.id)
        ) {
          seenClue.add(c.id);
          collectedCaseClues.push({ id: c.id, title: c.title, summary: c.summary });
        }
      }
    }

    const rawStance =
      parsed.stance && typeof parsed.stance === 'object' && !Array.isArray(parsed.stance)
        ? (parsed.stance as Record<string, unknown>)
        : {};
    const stance = {
      truth:
        typeof rawStance.truth === 'number' && Number.isFinite(rawStance.truth)
          ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(rawStance.truth)))
          : 0,
      shelter:
        typeof rawStance.shelter === 'number' && Number.isFinite(rawStance.shelter)
          ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(rawStance.shelter)))
          : 0,
    };

    const characterTrust: Record<string, number> = {};
    if (
      parsed.characterTrust &&
      typeof parsed.characterTrust === 'object' &&
      !Array.isArray(parsed.characterTrust)
    ) {
      for (const [k, v] of Object.entries(parsed.characterTrust as Record<string, unknown>)) {
        if (isSafeStoryKey(k) && typeof v === 'number' && Number.isFinite(v)) {
          characterTrust[k] = Math.max(
            -Number.MAX_SAFE_INTEGER,
            Math.min(Number.MAX_SAFE_INTEGER, Math.trunc(v)),
          );
        }
      }
    }

    // Backward-compatible 3-Ending collector migration from storyFlags / finaleTitleUnlocked
    const unlockedEndingsSet = new Set<StoryEndingId>();
    if (Array.isArray(parsed.unlockedEndings)) {
      for (const eid of parsed.unlockedEndings) {
        if (isStoryEndingId(eid)) unlockedEndingsSet.add(eid);
      }
    }
    for (const f of storyFlags) {
      if (isStoryEndingId(f)) unlockedEndingsSet.add(f);
    }
    if (finaleTitleUnlocked && unlockedEndingsSet.size === 0) {
      unlockedEndingsSet.add('ending_true_404');
    }
    const unlockedEndings = Array.from(unlockedEndingsSet);

    let activeEnding: StoryEndingId | null = isStoryEndingId(parsed.activeEnding)
      ? parsed.activeEnding
      : null;
    if (activeEnding && !unlockedEndingsSet.has(activeEnding)) {
      unlockedEndingsSet.add(activeEnding);
      unlockedEndings.push(activeEnding);
    }
    if (!activeEnding && unlockedEndings.length > 0) {
      activeEnding = unlockedEndingsSet.has('ending_true_404')
        ? 'ending_true_404'
        : unlockedEndingsSet.has('ending_dawn_truth')
          ? 'ending_dawn_truth'
          : unlockedEndings[0]!;
    }

    const state: MainStorySaveState = {
      version: 2,
      completedNodeIds,
      rewardedNodeIds,
      choices,
      metCharacterIds: Array.from(metSet),
      finaleTitleUnlocked,
      storyFlags,
      unlockedEndings,
      activeEnding,
      collectedCaseClues,
      stance,
      characterTrust,
      lastUpdatedAt:
        typeof parsed.lastUpdatedAt === 'number' &&
        Number.isFinite(parsed.lastUpdatedAt) &&
        parsed.lastUpdatedAt >= 0
          ? parsed.lastUpdatedAt
          : 0,
    };
    cachedStoryRaw = raw;
    cachedStoryState = state;
    return cloneMainStoryState(state);
  } catch {
    return createDefaultState();
  }
}

function saveMainStoryState(next: MainStorySaveState): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const serialized = JSON.stringify(next);
      window.localStorage.setItem(MAIN_STORY_STORAGE_KEY, serialized);
      invalidateMainStoryCache();
      cachedStoryRaw = serialized;
      cachedStoryState = cloneMainStoryState(next);
      suppressSelfStoryInvalidate = true;
      try {
        window.dispatchEvent(
          new CustomEvent(MAIN_STORY_CHANGED_EVENT, { detail: cloneMainStoryState(next) }),
        );
      } catch {
        // Ignore post-write event dispatch errors
      } finally {
        suppressSelfStoryInvalidate = false;
      }
      return true;
    }
    return false;
  } catch {
    // Ignore storage quota or restricted-mode errors gracefully.
    return false;
  }
}

export function getStoryNodeById(nodeId: StoryQuestNodeId): StoryQuestNode {
  return Object.prototype.hasOwnProperty.call(STORY_NODE_MAP, nodeId)
    ? STORY_NODE_MAP[nodeId]
    : ALL_STORY_NODES[0];
}

export function getStoryRegionArc(regionId: StoryRegionId): StoryRegionArcDef {
  return Object.prototype.hasOwnProperty.call(STORY_REGION_MAP, regionId)
    ? STORY_REGION_MAP[regionId]
    : (undefined as unknown as StoryRegionArcDef);
}

export function formatStoryLine(raw: string, playerName?: string | null): string {
  if (typeof raw !== 'string') return '';
  const safeName =
    (typeof playerName === 'string' ? playerName.trim() : '') || '新旅人';
  return raw.replace(/\{player\}/g, safeName);
}

/** Evaluates conditional branching (`requireFlags` / `excludeFlags`) against current save state */
export function matchesStoryBeatFlags(
  beat: StoryBeat,
  state?: MainStorySaveState,
): boolean {
  if (!beat || typeof beat !== 'object') return false;
  const s = state ?? loadMainStoryState();
  const flags = new Set(s.storyFlags);
  if (beat.requireFlags && beat.requireFlags.length > 0) {
    for (const req of beat.requireFlags) {
      if (!flags.has(req)) return false;
    }
  }
  if (beat.excludeFlags && beat.excludeFlags.length > 0) {
    for (const exc of beat.excludeFlags) {
      if (flags.has(exc)) return false;
    }
  }
  return true;
}

/**
 * Persists a player choice's real narrative consequences immediately (storyFlags,
 * Case File contradiction clue, Truth vs Shelter stance delta, and character trust shifts).
 * Idempotent per choice id so replaying an act never inflates stance/trust scores!
 */
export function recordStoryChoiceOutcome(
  nodeId: StoryQuestNodeId,
  choice: StoryChoice,
): MainStorySaveState {
  const cur = loadMainStoryState();
  if (
    !choice ||
    typeof choice !== 'object' ||
    typeof choice.id !== 'string' ||
    !choice.id.trim()
  ) {
    return cur;
  }
  if (!Object.prototype.hasOwnProperty.call(STORY_NODE_MAP, nodeId)) {
    return cur;
  }
  const choiceRecordKey = `${nodeId}:${choice.id}`;
  const alreadyRecorded =
    Object.prototype.hasOwnProperty.call(cur.choices, choiceRecordKey) &&
    cur.choices[choiceRecordKey] === choice.id;

  const nextFlags = new Set(cur.storyFlags);
  const nextUnlockedEndings = new Set<StoryEndingId>(cur.unlockedEndings);
  let nextActiveEnding: StoryEndingId | null = cur.activeEnding;

  // Clear mutually exclusive non-ending flags from sibling choices on the same beat
  const selectedFlagSet = new Set(
    (choice.setFlags ?? []).map((f) => f.trim()).filter(Boolean),
  );
  const matchingBeat = STORY_NODE_MAP[nodeId].beats.find((b) =>
    b.choices?.some((c) => c.id === choice.id),
  );
  if (matchingBeat?.choices) {
    for (const sibling of matchingBeat.choices) {
      if (sibling.id === choice.id || !sibling.setFlags) continue;
      for (const sf of sibling.setFlags) {
        const trimmed = sf.trim();
        if (!trimmed || selectedFlagSet.has(trimmed) || isStoryEndingId(trimmed)) continue;
        nextFlags.delete(trimmed);
      }
    }
  }

  if (choice.setFlags) {
    for (const f of choice.setFlags) {
      const trimmed = f.trim();
      if (!trimmed) continue;
      if (isStoryEndingId(trimmed)) {
        // Track all reached endings cumulatively while keeping active worldline mutually exclusive
        for (const eid of STORY_ENDINGS_CATALOG) {
          nextFlags.delete(eid.id);
        }
        nextFlags.add(trimmed);
        nextUnlockedEndings.add(trimmed);
        nextActiveEnding = trimmed;
      } else {
        nextFlags.add(trimmed);
      }
    }
  }

  const nextClues = [...cur.collectedCaseClues];
  if (choice.unlockClue && !nextClues.some((c) => c.id === choice.unlockClue!.id)) {
    nextClues.push(choice.unlockClue);
  }

  const nextChoices: Record<string, string> = { ...cur.choices };
  const nextStance = {
    truth:
      typeof cur.stance?.truth === 'number' && Number.isFinite(cur.stance.truth)
        ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(cur.stance.truth)))
        : 0,
    shelter:
      typeof cur.stance?.shelter === 'number' && Number.isFinite(cur.stance.shelter)
        ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(cur.stance.shelter)))
        : 0,
  };
  const nextTrust: Record<string, number> = {};
  if (cur.characterTrust && typeof cur.characterTrust === 'object') {
    for (const [charId, val] of Object.entries(cur.characterTrust)) {
      if (!isSafeStoryKey(charId)) continue;
      nextTrust[charId] =
        typeof val === 'number' && Number.isFinite(val)
          ? Math.max(-Number.MAX_SAFE_INTEGER, Math.min(Number.MAX_SAFE_INTEGER, Math.trunc(val)))
          : 0;
    }
  }
  if (!alreadyRecorded) {
    // Replace any previously recorded mutually exclusive sibling choice on the same beat
    // so replaying an act with a different option never double-counts stance/trust deltas.
    if (matchingBeat?.choices) {
      for (const sibling of matchingBeat.choices) {
        if (sibling.id === choice.id) continue;
        const siblingKey = `${nodeId}:${sibling.id}`;
        if (
          Object.prototype.hasOwnProperty.call(nextChoices, siblingKey) &&
          nextChoices[siblingKey] === sibling.id
        ) {
          if (
            typeof sibling.stanceDelta?.truth === 'number' &&
            Number.isFinite(sibling.stanceDelta.truth)
          ) {
            const updatedTruth = nextStance.truth - sibling.stanceDelta.truth;
            nextStance.truth = Number.isFinite(updatedTruth)
              ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(updatedTruth)))
              : nextStance.truth;
          }
          if (
            typeof sibling.stanceDelta?.shelter === 'number' &&
            Number.isFinite(sibling.stanceDelta.shelter)
          ) {
            const updatedShelter = nextStance.shelter - sibling.stanceDelta.shelter;
            nextStance.shelter = Number.isFinite(updatedShelter)
              ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(updatedShelter)))
              : nextStance.shelter;
          }
          if (sibling.trustDelta && typeof sibling.trustDelta === 'object') {
            for (const [charId, delta] of Object.entries(sibling.trustDelta)) {
              if (!isSafeStoryKey(charId)) continue;
              if (typeof delta !== 'number' || !Number.isFinite(delta)) continue;
              const rawPrev = Object.prototype.hasOwnProperty.call(nextTrust, charId)
                ? nextTrust[charId]
                : 0;
              const prevTrust =
                typeof rawPrev === 'number' && Number.isFinite(rawPrev) ? rawPrev : 0;
              const updatedTrust = prevTrust - delta;
              nextTrust[charId] = Number.isFinite(updatedTrust)
                ? Math.max(
                    -Number.MAX_SAFE_INTEGER,
                    Math.min(Number.MAX_SAFE_INTEGER, Math.trunc(updatedTrust)),
                  )
                : prevTrust;
            }
          }
          delete nextChoices[siblingKey];
        }
      }
    }
    if (
      typeof choice.stanceDelta?.truth === 'number' &&
      Number.isFinite(choice.stanceDelta.truth)
    ) {
      const updatedTruth = nextStance.truth + choice.stanceDelta.truth;
      nextStance.truth = Number.isFinite(updatedTruth)
        ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(updatedTruth)))
        : nextStance.truth;
    }
    if (
      typeof choice.stanceDelta?.shelter === 'number' &&
      Number.isFinite(choice.stanceDelta.shelter)
    ) {
      const updatedShelter = nextStance.shelter + choice.stanceDelta.shelter;
      nextStance.shelter = Number.isFinite(updatedShelter)
        ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(updatedShelter)))
        : nextStance.shelter;
    }
    if (choice.trustDelta && typeof choice.trustDelta === 'object') {
      for (const [charId, delta] of Object.entries(choice.trustDelta)) {
        if (!isSafeStoryKey(charId)) continue;
        if (typeof delta !== 'number' || !Number.isFinite(delta)) continue;
        const rawPrev = Object.prototype.hasOwnProperty.call(nextTrust, charId)
          ? nextTrust[charId]
          : 0;
        const prevTrust =
          typeof rawPrev === 'number' && Number.isFinite(rawPrev) ? rawPrev : 0;
        const updatedTrust = prevTrust + delta;
        nextTrust[charId] = Number.isFinite(updatedTrust)
          ? Math.max(
              -Number.MAX_SAFE_INTEGER,
              Math.min(Number.MAX_SAFE_INTEGER, Math.trunc(updatedTrust)),
            )
          : prevTrust;
      }
    }
  }
  nextChoices[nodeId] = choice.id;
  nextChoices[choiceRecordKey] = choice.id;

  const nextState: MainStorySaveState = {
    ...cur,
    choices: nextChoices,
    storyFlags: Array.from(nextFlags),
    unlockedEndings: Array.from(nextUnlockedEndings),
    activeEnding: nextActiveEnding,
    collectedCaseClues: nextClues,
    stance: nextStance,
    characterTrust: nextTrust,
    lastUpdatedAt: Date.now(),
  };
  if (!saveMainStoryState(nextState)) return cur;
  return nextState;
}

/**
 * Unlocks any mandatory Case File clues belonging to an act (Cross-Examination contradiction strikes
 * and clues awarded by every resolving choice on a beat) when the player skips an act, without
 * mutating stance/trust or choice flags.
 */
export function unlockMandatoryActClues(nodeId: StoryQuestNodeId): MainStorySaveState {
  const cur = loadMainStoryState();
  if (!Object.prototype.hasOwnProperty.call(STORY_NODE_MAP, nodeId)) {
    return cur;
  }
  const node = STORY_NODE_MAP[nodeId];
  const nextClues = [...cur.collectedCaseClues];
  let changed = false;

  const addClue = (clue?: StoryCaseClue) => {
    if (!clue || nextClues.some((c) => c.id === clue.id)) return;
    nextClues.push(clue);
    changed = true;
  };

  for (const beat of node.beats) {
    const choices = beat.choices;
    if (!choices || choices.length === 0) continue;
    for (const ch of choices) {
      if (ch.isContradictionStrike && ch.unlockClue) {
        addClue(ch.unlockClue);
      }
    }
    const resolvingChoices = choices.filter((ch) => !ch.retryOnMiss);
    if (
      resolvingChoices.length > 0 &&
      resolvingChoices.every((ch) => Boolean(ch.unlockClue))
    ) {
      addClue(resolvingChoices[0].unlockClue);
    }
  }

  if (!changed) return cur;
  const nextState: MainStorySaveState = {
    ...cur,
    collectedCaseClues: nextClues,
    lastUpdatedAt: Date.now(),
  };
  if (!saveMainStoryState(nextState)) return cur;
  return nextState;
}

// ---------------------------------------------------------------------------
// Instance Gate Evaluation & Strategy-A Region Unlock (with Legacy Save Support)
// ---------------------------------------------------------------------------

function hasLocalKeyData(key: string): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const raw = window.localStorage.getItem(key);
    return Boolean(raw && raw.length > 2);
  } catch {
    return false;
  }
}

function hasOuterExploreProgress(key: string): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const raw = window.localStorage.getItem(key);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { discoveredIds?: unknown; visited?: unknown } | null;
    if (!parsed || typeof parsed !== 'object') return false;
    if (Array.isArray(parsed.discoveredIds) && parsed.discoveredIds.length > 0) return true;
    if (Array.isArray(parsed.visited) && parsed.visited.length > 0) return true;
    return false;
  } catch {
    return false;
  }
}

function hasValidNpcGiftEntry(value: unknown, depth = 0): boolean {
  if (value === true) return true;
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return true;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return true;
  if (depth < 1 && value && typeof value === 'object' && !Array.isArray(value)) {
    return Object.values(value as Record<string, unknown>).some((v) =>
      hasValidNpcGiftEntry(v, depth + 1),
    );
  }
  return false;
}

function hasValidNpcGiftRecord(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const rawGift = window.localStorage.getItem('dongdong_npc_gift_v1');
    if (!rawGift) return false;
    const trimmed = rawGift.trim();
    if (!trimmed) return false;
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return true;
    const parsed: unknown = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
    return hasValidNpcGiftEntry(parsed, 0);
  } catch {
    return false;
  }
}

export function isStoryNodeGateSatisfied(node: StoryQuestNode): boolean {
  if (node.gate.type === 'none') return true;
  if (node.gate.type === 'gameplay_milestone') {
    switch (node.gate.milestoneId) {
      case 'valley_hearth': {
        const cooked = loadCookingState().totalCooked >= 1;
        const harvested = Math.max(loadTownMeta().farmHarvests, loadFarmSave().totalHarvested) >= 1;
        const fished = Object.keys(loadTownMeta().caughtFish).length >= 1;
        return cooked || harvested || fished || isRailwayUnlocked();
      }
      case 'valley_bond': {
        const hasBond = Object.values(loadFriendBondState()).some((b) => b.xp > 0);
        const explored = loadExplorationProgress().length >= 3;
        const hasNpcGift = hasValidNpcGiftRecord();
        return hasBond || explored || hasNpcGift || isRailwayUnlocked();
      }
      case 'seaside_explore':
        return (
          isLighthouseMysteryCleared() ||
          loadExplorationProgress().includes('seaside') ||
          hasOuterExploreProgress('dongdong_outer_explore_seaside_v1') ||
          hasLocalKeyData('dongdong_seaside_save_v1')
        );
      case 'coral_explore':
        return (
          isGhostShipCleared() ||
          loadExplorationProgress().includes('coral_island') ||
          hasOuterExploreProgress('dongdong_outer_explore_coral_v1') ||
          hasLocalKeyData('dongdong_coral_island_v1')
        );
      case 'maple_explore':
        return (
          isMapleParadeCleared() ||
          loadExplorationProgress().includes('maple_town') ||
          hasOuterExploreProgress('dongdong_outer_explore_maple_v1') ||
          hasLocalKeyData('dongdong_maple_town_v1')
        );
      case 'aurora_explore':
        return (
          isSnowstormManorCleared() ||
          loadExplorationProgress().includes('aurora') ||
          hasOuterExploreProgress('dongdong_outer_explore_aurora_v1') ||
          hasLocalKeyData('dongdong_aurora_town_v1')
        );
      case 'finale_ready':
        return (
          loadDungeonClearRecords().length >= 1 ||
          loadGameplayLoopState().builtProjects.length >= 2
        );
      default:
        return true;
    }
  }
  switch (node.gate.instanceId) {
    case 'k404_train':
      return isRailwayUnlocked();
    case 'lighthouse':
      return isLighthouseMysteryCleared();
    case 'ghost_ship':
      return isGhostShipCleared();
    case 'maple_parade':
      return isMapleParadeCleared();
    case 'snowstorm_manor':
      return isSnowstormManorCleared();
    case 'midnight_zoo':
      return isMidnightZooCleared();
    case 'dungeon_or_prosperity':
      return (
        loadDungeonClearRecords().length >= 1 ||
        loadGameplayLoopState().builtProjects.length >= 2
      );
    default:
      return true;
  }
}

/**
 * Strategy A: Strict region-by-region Archon Quest progression on new saves,
 * while seamlessly grandfathering veteran saves that already cleared a region's
 * prerequisite mystery instance so old players are never soft-locked!
 */
export function isStoryRegionUnlocked(
  regionId: StoryRegionId,
  state?: MainStorySaveState,
): boolean {
  if (regionId === 'valley') return true;
  const st = state ?? loadMainStoryState();
  const done = new Set<string>(st.completedNodeIds);

  // Transitive downward grandfathering (zoo_finale -> aurora -> maple -> coral -> seaside)
  // so veteran saves with legacy progress in a later region never soft-lock returning to earlier regions.
  const isZooUnlocked = (): boolean =>
    done.has('q05_6') ||
    isSnowstormManorCleared() ||
    isMidnightZooCleared();

  const isAuroraUnlocked = (): boolean =>
    done.has('q04_6') ||
    isMapleParadeCleared() ||
    isZooUnlocked();

  const isMapleUnlocked = (): boolean =>
    done.has('q03_6') ||
    isGhostShipCleared() ||
    isAuroraUnlocked();

  const isCoralUnlocked = (): boolean =>
    done.has('q02_6') ||
    isLighthouseMysteryCleared() ||
    isMapleUnlocked();

  switch (regionId) {
    case 'zoo_finale':
      return isZooUnlocked();
    case 'aurora':
      return isAuroraUnlocked();
    case 'maple':
      return isMapleUnlocked();
    case 'coral':
      return isCoralUnlocked();
    case 'seaside':
      return (
        done.has('q01_6') ||
        isRailwayUnlocked() ||
        isCoralUnlocked()
      );
    default:
      return true;
  }
}

export function getZoneRegionId(zone: WorldZone): StoryRegionId | null {
  switch (zone) {
    case 'yard':
    case 'pond':
    case 'farm':
    case 'station':
    case 'hotspring':
    case 'market':
    case 'living':
    case 'loft':
    case 'sunroom':
    case 'arcade':
    case 'train':
    case 'dungeon':
    case 'dorm':
    case 'barn':
    case 'windmill':
    case 'ramen_interior':
    case 'magic_shop_interior':
    case 'tavern_interior':
    case 'midnight_cinema':
    case 'honey_mill':
      return 'valley';
    case 'seaside':
    case 'seaside_cafe':
    case 'lighthouse_interior':
    case 'lighthouse_mystery':
    case 'amber_museum':
      return 'seaside';
    case 'coral_island':
    case 'ghost_ship':
      return 'coral';
    case 'maple_town':
    case 'maple_parade':
      return 'maple';
    case 'aurora':
    case 'snowstorm_manor':
    case 'cloud_observatory':
      return 'aurora';
    case 'zoo_plaza':
    case 'midnight_zoo':
      return 'zoo_finale';
    default:
      return null;
  }
}

export function getWorldZoneLockInfo(
  zone: WorldZone,
  state?: MainStorySaveState,
): { unlocked: boolean; regionId: StoryRegionId | null; lockReason: string } {
  const regionId = getZoneRegionId(zone);
  if (!regionId || regionId === 'valley') {
    return { unlocked: true, regionId, lockReason: '' };
  }
  const unlocked = isStoryRegionUnlocked(regionId, state);
  if (unlocked) {
    return { unlocked: true, regionId, lockReason: '' };
  }
  const arc = STORY_REGION_MAP[regionId];
  return {
    unlocked: false,
    regionId,
    lockReason: arc.unlockHint,
  };
}

// ---------------------------------------------------------------------------
// Sequential 24-Stage Quest Progression API
// ---------------------------------------------------------------------------

export type StoryNodeStatus = 'completed' | 'active_ready' | 'active_gated' | 'locked';

export function getCurrentActiveStoryNode(
  state?: MainStorySaveState,
): StoryQuestNode | null {
  const st = state ?? loadMainStoryState();
  const done = new Set<string>(st.completedNodeIds);
  for (const node of ALL_STORY_NODES) {
    if (!done.has(node.id)) {
      return node;
    }
  }
  return null;
}

export function getStoryNodeStatus(
  nodeId: StoryQuestNodeId,
  state?: MainStorySaveState,
): StoryNodeStatus {
  const st = state ?? loadMainStoryState();
  if (st.completedNodeIds.includes(nodeId)) return 'completed';
  const active = getCurrentActiveStoryNode(st);
  if (!active || active.id !== nodeId) return 'locked';
  return isStoryNodeGateSatisfied(active) ? 'active_ready' : 'active_gated';
}

export interface CompleteStoryNodeResult {
  state: MainStorySaveState;
  firstClear: boolean;
  rewardCoinsGranted: number;
  newlyMetCast: StoryCastEntry[];
  unlockedRegion: StoryRegionArcDef | null;
  nextNode: StoryQuestNode | null;
  persisted: boolean;
}

export function completeStoryNode(
  nodeId: StoryQuestNodeId,
  choiceId?: string,
): CompleteStoryNodeResult {
  const prev = loadMainStoryState();
  if (!Object.prototype.hasOwnProperty.call(STORY_NODE_MAP, nodeId)) {
    return {
      state: prev,
      firstClear: false,
      rewardCoinsGranted: 0,
      newlyMetCast: [],
      unlockedRegion: null,
      nextNode: getCurrentActiveStoryNode(prev),
      persisted: false,
    };
  }
  const node = STORY_NODE_MAP[nodeId];
  const completedSet = new Set<StoryQuestNodeId>(prev.completedNodeIds);
  const rewardedSet = new Set<StoryQuestNodeId>(prev.rewardedNodeIds);
  const metSet = new Set<string>(prev.metCharacterIds);

  const firstClear = !completedSet.has(node.id);
  completedSet.add(node.id);

  const shouldGrantReward = !rewardedSet.has(node.id) && node.rewardCoins > 0;
  if (shouldGrantReward) {
    rewardedSet.add(node.id);
  }

  const newlyMetCast: StoryCastEntry[] = [];
  for (const cid of node.introducesCastIds) {
    if (Object.prototype.hasOwnProperty.call(STORY_CAST_MAP, cid) && !metSet.has(cid)) {
      metSet.add(cid);
      newlyMetCast.push(STORY_CAST_MAP[cid]);
    }
  }
  // Also record any registered cast speaker who spoke during the act
  for (const beat of node.beats) {
    if (
      beat.speakerId &&
      Object.prototype.hasOwnProperty.call(STORY_CAST_MAP, beat.speakerId) &&
      !metSet.has(beat.speakerId)
    ) {
      metSet.add(beat.speakerId);
      newlyMetCast.push(STORY_CAST_MAP[beat.speakerId]);
    }
  }

  const nextChoices: Record<string, string> = { ...prev.choices };
  if (choiceId) {
    nextChoices[node.id] = choiceId;
  }

  // Keep completedNodeIds in canonical chronological order
  const orderedCompleted = ALL_STORY_NODES.map((n) => n.id).filter((id) =>
    completedSet.has(id),
  );
  const orderedRewarded = ALL_STORY_NODES.map((n) => n.id).filter((id) =>
    rewardedSet.has(id),
  );

  const needsDefaultFinaleEnding =
    node.id === 'q06_6' && prev.unlockedEndings.length === 0;
  const nextUnlockedEndings: StoryEndingId[] = needsDefaultFinaleEnding
    ? ['ending_true_404']
    : prev.unlockedEndings;
  const nextActiveEnding: StoryEndingId | null = needsDefaultFinaleEnding
    ? 'ending_true_404'
    : prev.activeEnding;
  const nextStoryFlags =
    needsDefaultFinaleEnding && !prev.storyFlags.includes('ending_true_404')
      ? [...prev.storyFlags, 'ending_true_404']
      : prev.storyFlags;

  const nextState: MainStorySaveState = {
    ...prev,
    version: 2,
    completedNodeIds: orderedCompleted,
    rewardedNodeIds: orderedRewarded,
    choices: nextChoices,
    metCharacterIds: Array.from(metSet),
    finaleTitleUnlocked: prev.finaleTitleUnlocked || node.id === 'q06_6',
    storyFlags: nextStoryFlags,
    unlockedEndings: nextUnlockedEndings,
    activeEnding: nextActiveEnding,
    lastUpdatedAt: Date.now(),
  };

  const persisted = saveMainStoryState(nextState);
  if (!persisted) {
    return {
      state: prev,
      firstClear: false,
      rewardCoinsGranted: 0,
      newlyMetCast: [],
      unlockedRegion: null,
      nextNode: getCurrentActiveStoryNode(prev),
      persisted: false,
    };
  }
  let rewardCoinsGranted = 0;
  let finalState = nextState;
  if (shouldGrantReward) {
    const credit = tryAddTownHoneyCoins(node.rewardCoins, {
      skipArcadeMultiplier: true,
    });
    if (!credit.ok) {
      const rolledBackState: MainStorySaveState = {
        ...nextState,
        rewardedNodeIds: prev.rewardedNodeIds,
      };
      saveMainStoryState(rolledBackState);
      finalState = rolledBackState;
    } else {
      rewardCoinsGranted = credit.appliedDelta;
    }
  }

  const unlockedRegion =
    firstClear && node.unlocksRegionId ? STORY_REGION_MAP[node.unlocksRegionId] : null;
  const nextNode = getCurrentActiveStoryNode(finalState);

  return {
    state: finalState,
    firstClear,
    rewardCoinsGranted,
    newlyMetCast,
    unlockedRegion,
    nextNode,
    persisted: true,
  };
}

// ---------------------------------------------------------------------------
// Event Dispatchers & In-World Golden [!] Quest Beacon Helpers
// ---------------------------------------------------------------------------

export interface StoryWorldAnchor {
  readonly xPct: number;
  readonly yPct: number;
}

export function openMainStoryNode(
  nodeId: StoryQuestNodeId,
  anchor?: StoryWorldAnchor,
): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(OPEN_MAIN_STORY_NODE_EVENT, { detail: { nodeId, anchor } }),
  );
}

export interface StoryWorldSpotDef {
  readonly x: number;
  readonly y: number;
  readonly shortLabel: string;
}

/**
 * Guaranteed walkable overworld (640x360) interaction spot for every one of the 36 Main Story acts,
 * so players can always walk up to the exact golden [!] ground circle or NPC and trigger live
 * Guardian-Tales style bubble dialogue directly in the animated overworld.
 */
export const STORY_NODE_WORLD_SPOTS: Readonly<Record<StoryQuestNodeId, StoryWorldSpotDef>> = {
  // Region 1: 福瑞绒谷
  q01_1: { x: 332, y: 286, shortLabel: '找东东' },
  q01_2: { x: 224, y: 296, shortLabel: '像素农场 · 麦兜' },
  q01_3: { x: 438, y: 262, shortLabel: '绒溪鱼塘 · 老木' },
  q01_4: { x: 446, y: 312, shortLabel: '樱花温泉 · 凌巽' },
  q01_5: { x: 162, y: 294, shortLabel: '森林车站 · 旺财' },
  q01_6: { x: 344, y: 288, shortLabel: 'K404 启程站台' },
  // Region 2: 潮汐灯塔海滨镇 (strictly on dry wooden boardwalk or walkable pier)
  q02_1: { x: 464, y: 316, shortLabel: '浪花小馆 · 阿浪' },
  q02_2: { x: 286, y: 318, shortLabel: '潮汐滩 · 海难线索' },
  q02_3: { x: 430, y: 244, shortLabel: '海滨栈桥 · 凌巽' },
  q02_4: { x: 576, y: 314, shortLabel: '雾海灯塔守夜门' },
  q02_5: { x: 576, y: 314, shortLabel: '灯塔百年铜齿室' },
  q02_6: { x: 576, y: 314, shortLabel: '星光灯塔穹顶' },
  // Region 3: 珊瑚珍珠岛 (strictly on open walkable beach sand)
  q03_1: { x: 312, y: 288, shortLabel: '珊瑚码头 · 泡泡' },
  q03_2: { x: 172, y: 288, shortLabel: '椰汁吧 · 彩羽' },
  q03_3: { x: 462, y: 290, shortLabel: '珊瑚船坞 · 青壳' },
  q03_4: { x: 462, y: 290, shortLabel: '沉船卷宗勘验台' },
  q03_5: { x: 552, y: 290, shortLabel: '星潮幽灵船码头' },
  q03_6: { x: 552, y: 290, shortLabel: '星潮号破晓栈桥' },
  // Region 4: 赤枫古镇 (strictly on open stone street / shrine terrace)
  q04_1: { x: 516, y: 288, shortLabel: '红枫鸟居 · 绯樱' },
  q04_2: { x: 142, y: 288, shortLabel: '赤枫茶屋 · 团子丸' },
  q04_3: { x: 408, y: 286, shortLabel: '油纸伞坊 · 油纸君' },
  q04_4: { x: 516, y: 288, shortLabel: '竹林赤狐古社' },
  q04_5: { x: 558, y: 290, shortLabel: '逢魔时刻鸟居口' },
  q04_6: { x: 558, y: 290, shortLabel: '红枫古钟破晓台' },
  // Region 5: 极光雪松镇 (strictly on open snow path outside frozen lake)
  q05_1: { x: 154, y: 288, shortLabel: '热可可木屋 · 霜糖' },
  q05_2: { x: 356, y: 290, shortLabel: '星光冰湖 · 示波器' },
  q05_3: { x: 424, y: 288, shortLabel: '冰湖畔 · 萧羽' },
  q05_4: { x: 488, y: 288, shortLabel: '祈愿钟楼 · 冰岩' },
  q05_5: { x: 556, y: 274, shortLabel: '雪岭古堡石门' },
  q05_6: { x: 556, y: 274, shortLabel: '雪霁极光急电台' },
  // Region 6: 404 星海动物园 & 终章
  q06_1: { x: 320, y: 272, shortLabel: '404 动物园正门' },
  q06_2: { x: 320, y: 272, shortLabel: '动物园检票守则碑' },
  q06_3: { x: 320, y: 272, shortLabel: '蓝鲸星海馆入口' },
  q06_4: { x: 310, y: 292, shortLabel: '地底道岔隧道口' },
  q06_5: { x: 332, y: 288, shortLabel: '庭院晨光篱笆线' },
  q06_6: { x: 310, y: 292, shortLabel: '夜市终审长桌' },
};

export interface ActiveStoryGroundSpot {
  readonly node: StoryQuestNode;
  readonly x: number;
  readonly y: number;
  readonly shortLabel: string;
  readonly gateSatisfied: boolean;
}

const STORY_SPOT_TEXT_WIDTH_CACHE_MAX = 128;
const storySpotTextWidthCache = new Map<string, number>();

function measureStorySpotTextWidth(ctx: CanvasRenderingContext2D, text: string): number {
  const key = `${ctx.font}|${text}`;
  const cached = storySpotTextWidthCache.get(key);
  if (cached !== undefined) return cached;
  const width = ctx.measureText(text).width;
  if (storySpotTextWidthCache.size >= STORY_SPOT_TEXT_WIDTH_CACHE_MAX) {
    const oldestKey = storySpotTextWidthCache.keys().next().value;
    if (oldestKey !== undefined) {
      storySpotTextWidthCache.delete(oldestKey);
    }
  }
  storySpotTextWidthCache.set(key, width);
  return width;
}

export function getActiveStoryGroundSpotForZone(
  zone: WorldZone,
  state?: MainStorySaveState,
): ActiveStoryGroundSpot | null {
  if (!state) {
    ensureMainStoryCacheListeners();
    const now = Date.now();
    const cached = activeStorySpotCache.get(zone);
    if (cached && now < cached.expiresAt) {
      return cached.spot;
    }
  }
  const active = getCurrentActiveStoryNode(state);
  let result: ActiveStoryGroundSpot | null = null;
  if (active && active.targetZone === zone) {
    const spot = STORY_NODE_WORLD_SPOTS[active.id];
    if (spot) {
      result = {
        node: active,
        x: spot.x,
        y: spot.y,
        shortLabel: spot.shortLabel,
        gateSatisfied: isStoryNodeGateSatisfied(active),
      };
    }
  }
  if (!state) {
    activeStorySpotCache.set(zone, {
      expiresAt: Date.now() + ACTIVE_STORY_SPOT_CACHE_TTL_MS,
      spot: result,
    });
  }
  return result;
}

/**
 * Renders a vibrant Genshin / Guardian-Tales golden starlight ground circle + bobbing [!] beacon
 * directly in the live overworld so players can walk right up and trigger main story beats in-place.
 */
export function drawCanvasStorySpot(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  tSec: number,
  label: string,
  gateReady = true,
  hovered = false,
  visClamp?: { minX: number; maxX: number },
): void {
  if (isStoryCutsceneActive()) return;
  const x = Math.round(cx);
  const y = Math.round(baseY);
  const pulse = 0.55 + 0.45 * Math.sin(tSec * 4.2);

  ctx.save();
  try {
    // Pulsing golden/sky ground magic circle
    ctx.fillStyle = gateReady
      ? `rgba(250, 204, 21, ${(hovered ? 0.36 : 0.16 + pulse * 0.14).toFixed(2)})`
      : `rgba(56, 189, 248, ${(hovered ? 0.34 : 0.14 + pulse * 0.12).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(x, y, hovered ? 22 : 18 + pulse * 2, hovered ? 9 : 7 + pulse, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = gateReady ? '#fde047' : '#38bdf8';
    ctx.lineWidth = hovered ? 2 : 1.5;
    ctx.beginPath();
    ctx.ellipse(x, y, hovered ? 19 : 16, hovered ? 7.5 : 6, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Rising vertical stardust motes
    for (let i = 0; i < 3; i++) {
      const phase = (tSec * 0.8 + i * 0.33) % 1;
      const mx = x + Math.round(Math.sin(tSec * 2 + i * 2.1) * 10);
      const my = Math.round(y - phase * 26);
      ctx.fillStyle = gateReady ? 'rgba(254, 240, 138, 0.85)' : 'rgba(186, 230, 253, 0.85)';
      ctx.fillRect(mx, my, 2, 2);
    }

    // Bobbing golden [!] diamond beacon floating cleanly above a standing NPC's head
    drawCanvasQuestBeacon(ctx, x, y - 50, tSec, gateReady);

    // Crisp 1-line floating label pill above the beacon (clamped within 640px canvas or visible viewport)
    ctx.font = 'bold 9.5px "Microsoft YaHei", sans-serif';
    const tagText = gateReady ? `主线 · ${label}` : `主线前置 · ${label}`;
    const tw = Math.ceil(measureStorySpotTextWidth(ctx, tagText)) + 12;
    const anchorVisible = Boolean(
      visClamp && x >= visClamp.minX - 18 && x <= visClamp.maxX + 18,
    );
    const minBx =
      anchorVisible && visClamp ? Math.max(4, Math.ceil(visClamp.minX + 4)) : 4;
    const maxBx =
      anchorVisible && visClamp
        ? Math.min(636 - tw, Math.floor(visClamp.maxX - tw - 4))
        : 636 - tw;
    const bx =
      minBx <= maxBx
        ? Math.max(minBx, Math.min(maxBx, Math.round(x - tw / 2)))
        : Math.max(4, Math.min(636 - tw, Math.round((minBx + maxBx) / 2)));
    const by = Math.max(4, y - 72);
    const bh = 15;
    ctx.fillStyle = hovered ? 'rgba(59, 30, 10, 0.96)' : 'rgba(24, 14, 7, 0.86)';
    ctx.fillRect(bx, by, tw, bh);
    ctx.fillStyle = gateReady ? '#facc15' : '#38bdf8';
    ctx.fillRect(bx, by, tw, 1);
    ctx.fillRect(bx, by + bh - 1, tw, 1);
    ctx.fillRect(bx, by, 1, bh);
    ctx.fillRect(bx + tw - 1, by, 1, bh);
    ctx.fillStyle = gateReady ? '#fef08a' : '#bae6fd';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tagText, bx + tw / 2, by + 7.5);
  } finally {
    ctx.restore();
  }
}

export function triggerMainStoryWayfindZone(targetZone: WorldZone): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(MAIN_STORY_WAYFIND_EVENT, { detail: { targetZone } }),
  );
}

export interface ActiveZoneQuestMarker {
  readonly node: StoryQuestNode;
  readonly gateSatisfied: boolean;
  readonly targetNpcIds: readonly string[];
  readonly label: string;
}

/**
 * Returns the active main-story quest marker if the player is currently in
 * the target zone of the active Archon Quest node.
 */
export function getActiveQuestMarkerForZone(
  zone: WorldZone,
  state?: MainStorySaveState,
): ActiveZoneQuestMarker | null {
  const active = getCurrentActiveStoryNode(state);
  if (!active) return null;
  if (active.targetZone !== zone) return null;
  const gateSatisfied = isStoryNodeGateSatisfied(active);
  return {
    node: active,
    gateSatisfied,
    targetNpcIds: active.targetNpcIds,
    label: gateSatisfied
      ? `主线 · ${active.title}`
      : active.gate.type !== 'none'
        ? active.gate.actionLabel
        : active.title,
  };
}

/**
 * Checks whether a specific NPC or hotspot in `zone` currently holds the active
 * main-story golden [!] beacon (and can directly launch the story cutscene or gated instance).
 */
export function matchActiveMainStoryNpc(
  zone: WorldZone,
  npcOrHotspotId: string,
  state?: MainStorySaveState,
): ActiveZoneQuestMarker | null {
  if (typeof npcOrHotspotId !== 'string' || !npcOrHotspotId) return null;
  const marker = getActiveQuestMarkerForZone(zone, state);
  if (!marker) return null;
  const normalized = npcOrHotspotId.toLowerCase();
  const hit = marker.targetNpcIds.some((id) => id.toLowerCase() === normalized);
  return hit ? marker : null;
}

/**
 * Draws a crisp 16-bit Genshin-style bobbing golden [!] diamond quest beacon
 * above an NPC or hotspot on any pixel-art 2D Canvas.
 */
export function drawCanvasQuestBeacon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  tSec: number,
  gateReady = true,
): void {
  if (isStoryCutsceneActive()) return;
  const bob = Math.round(Math.sin(tSec * 4.2) * 2.4);
  const x = Math.round(cx);
  const y = Math.round(topY + bob);

  ctx.save();
  try {
    // Soft golden aura halo
    ctx.fillStyle = gateReady ? 'rgba(250, 204, 21, 0.30)' : 'rgba(56, 189, 248, 0.28)';
    ctx.fillRect(x - 8, y - 8, 16, 16);

    // Dark pixel diamond border
    const borderColor = '#2a170b';
    const fillColor = gateReady ? '#facc15' : '#38bdf8';
    const hiColor = gateReady ? '#fef9c3' : '#e0f2fe';

    ctx.fillStyle = borderColor;
    ctx.fillRect(x - 6, y - 6, 12, 12);
    ctx.fillRect(x - 4, y - 8, 8, 16);
    ctx.fillRect(x - 8, y - 4, 16, 8);

    // Inner golden jewel fill
    ctx.fillStyle = fillColor;
    ctx.fillRect(x - 5, y - 5, 10, 10);
    ctx.fillRect(x - 3, y - 7, 6, 14);
    ctx.fillRect(x - 7, y - 3, 14, 6);

    // Top pixel specular highlight
    ctx.fillStyle = hiColor;
    ctx.fillRect(x - 3, y - 6, 6, 2);

    // Crisp pixel exclamation mark `!`
    ctx.fillStyle = '#2a170b';
    ctx.fillRect(x - 1, y - 4, 2, 5);
    ctx.fillRect(x - 1, y + 2, 2, 2);

    // Downward pointer notch
    ctx.fillStyle = borderColor;
    ctx.fillRect(x - 2, y + 8, 4, 2);
    ctx.fillRect(x - 1, y + 10, 2, 1);
  } finally {
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// Dynamic Chapter-Aware Ambient Dialogue Lines for All 7 Core Friends
// ---------------------------------------------------------------------------

export function resolveActiveStoryEnding(
  state: MainStorySaveState = loadMainStoryState(),
): StoryEndingId | null {
  if (state.activeEnding && isStoryEndingId(state.activeEnding)) {
    return state.activeEnding;
  }
  const flags = new Set(state.storyFlags);
  if (flags.has('ending_true_404')) return 'ending_true_404';
  if (flags.has('ending_dawn_truth')) return 'ending_dawn_truth';
  if (flags.has('ending_eternal_shelter')) return 'ending_eternal_shelter';
  if (state.unlockedEndings.length > 0) return state.unlockedEndings[0]!;
  return state.finaleTitleUnlocked ? 'ending_true_404' : null;
}

/**
 * Switches the active Grand Finale worldline among already-unlocked endings so players
 * can experience all 3 sets of 7-friend overworld epilogue dialogues without deleting saves.
 */
export function setActiveStoryEnding(endingId: StoryEndingId): MainStorySaveState {
  const cur = loadMainStoryState();
  if (!cur.unlockedEndings.includes(endingId)) {
    return cur;
  }
  const nextFlags = new Set(cur.storyFlags);
  for (const eid of STORY_ENDINGS_CATALOG) {
    nextFlags.delete(eid.id);
  }
  nextFlags.add(endingId);
  const nextState: MainStorySaveState = {
    ...cur,
    storyFlags: Array.from(nextFlags),
    activeEnding: endingId,
    lastUpdatedAt: Date.now(),
  };
  if (!saveMainStoryState(nextState)) return cur;
  return nextState;
}

export function getMainStoryFriendLine(
  friendId: string,
  playerName?: string | null,
): string | null {
  const safeName = (playerName ?? '').trim() || '朋友';
  const state = loadMainStoryState();
  const active = getCurrentActiveStoryNode(state);
  const pickLine = (map: Record<string, string>): string | null =>
    Object.prototype.hasOwnProperty.call(map, friendId) ? map[friendId] : null;

  // Grand Finale Completed — Dynamic 3-Ending World Epilogue Lines for All 7 Friends!
  if (!active || state.finaleTitleUnlocked) {
    const activeEnding = resolveActiveStoryEnding(state);
    const isDawnTruth = activeEnding === 'ending_dawn_truth';
    const isEternalShelter = activeEnding === 'ending_eternal_shelter';

    if (isDawnTruth) {
      const dawnLines: Record<string, string> = {
        dongdong: `${safeName}，今天早上我在森林车站外吹了整整十分钟真风——有点凉，但脚底下的铁轨终于不再烫手了。谢谢你陪我把真相摊在阳光下。`,
        cuicuisha: `海风真直接灌进绒谷里了！${safeName}，虽然外头的新航线偶尔会刮雨，但能堂堂正正跟东东一起坐 K404 看海，值透了！`,
        mingsu: `「破晓真相」后的风向比我想象得更清冽，${safeName}。那些七年前被压在抽屉底下的名字，今天全都被重新写进了镇志第一页。`,
        xiaoyu: `没有虚假的恒温罩了，${safeName}——极光雪镇的寒流会吹进来，但大家一起点起来的炉火比任何封印都暖。`,
        lingxun: `七年的秘密终于不用再替谁瞒着了。${safeName}，真相或许带刺，但我宁可握着带刺的真刃，也不愿再守一座玻璃温室。`,
        ramian: `真风一吹进来，蓝熊猫拉面馆的香气顺着铁道飘出二里地！${safeName}，刚才海滨的阿浪和赤枫的绯樱都闻着味坐早班车来了！`,
        rf_cui: `所有频段的噪声都撤去了，${safeName}。没有温室滤镜的星空反而亮得惊人——你证明了这座小镇经得起真相。`,
      };
      return pickLine(dawnLines);
    }

    if (isEternalShelter) {
      const shelterLines: Record<string, string> = {
        dongdong: `${safeName}，昨晚我又梦见那场白雾了……不过醒来推开门，看见院子里的花还开着、大家都平平安安的，我就觉得这把伞撑得值。`,
        cuicuisha: `${safeName}，虽说咱们选了先护住绒谷的恒温结界，但这次可不是让东东一个人扛！每天早中晚我都会盯着锚点读数，谁也别想偷偷逞强！`,
        mingsu: `我知道「恒温庇护」是温柔的选择，${safeName}。只是偶尔深夜听见远处铁轨低鸣时，我还是会把那半张焦边车票收在胸口，随时准备迎接风起的那天。`,
        xiaoyu: `五座外域的微弱共鸣都在替绒谷分担压力，${safeName}。哪怕暂时把风暴挡在门外，只要你和大家还在，这份安稳就不是牢笼。`,
        lingxun: `既然你选择先守住眼前这片灯火，${safeName}，那这把刀就继续替你守在界碑外——等哪天你想推开门了，我照样第一个开路。`,
        ramian: `外头的海风被结界滤得温温软软的，正好适合喝热汤！${safeName}，别有负担，能让大家都安安稳稳坐在一张桌上吃面，本身就是了不起的奇迹。`,
        rf_cui: `示波器显示庇护场的负荷已经均匀摊到了五个外域节点，${safeName}。东东不再孤军奋战——这是我们用温柔换来的喘息之年。`,
      };
      return pickLine(shelterLines);
    }

    // Default / True Ending (`ending_true_404` 第四百零四拍 · 归航合弦)
    const finaleLines: Record<string, string> = {
      dongdong: `${safeName}，我刚才终于把脚迈出森林车站的铁栏杆外了——风吹在耳朵上一点也不刺痛！下次咱们一起坐 K404 去海滨看日出吧！`,
      cuicuisha: `星穹归航守望者 ${safeName}！404 现在意味着「四海零距离」啦，再也不用担心东东一个人偷偷躲在小屋里扛事了！`,
      mingsu: `七年来第一次，五座外域的风同时吹进了福瑞绒谷。谢谢你，${safeName}，让所有人的名字都被留在了星图上。`,
      xiaoyu: `104.2MHz 强制屏蔽已经永久停机，六境见证下的密封档案正按大家各自的步调拆阅，${safeName}。随时可以去手账里重温我们走过的三十六幕纪事。`,
      lingxun: `七年的誓约终于卸下了。${safeName}，如果以后再有新的异象敢靠近福瑞小镇，我的刀依然第一个出鞘。`,
      ramian: `从海滨、珊瑚岛、赤枫镇到极光雪镇，大家全都坐着星轨专列来吃面啦！${safeName}，你和东东的专属双人座永远留着。`,
      rf_cui: `示波器上的 104.2MHz 和 404 节拍已经彻底合弦。${safeName}，这趟旅程本身，就是给小镇最好的奇迹。`,
    };
    return pickLine(finaleLines);
  }

  switch (active.regionId) {
    case 'valley': {
      const lines: Record<string, string> = {
        dongdong: `${safeName}，外面的白雾还有点凉，先在绒谷转转、去鱼塘找老木或者去夜市吃碗热拉面吧——我会一直在小屋门口等你。`,
        cuicuisha: `${safeName}！你口袋里那张 404 车票一直在发烫，快顺着左上角主线提示去查查森林车站到底停摆了什么吧！`,
        mingsu: `七年没吹过外域的风了……${safeName}，这座小镇的温暖背后藏着代价，去鱼塘和车站把线索拼起来吧。`,
        ramian: `拉面高汤已经熬滚了，${safeName}。要是准备坐森林车站的 K404 午夜列车，记得先吃饱再出发。`,
        rf_cui: `魔导屋的示波器刚才又跳了一下——你的共鸣频率已经惊动了 K404 午夜列车，快到森林车站看看吧。`,
      };
      return pickLine(lines);
    }
    case 'seaside': {
      const lines: Record<string, string> = {
        dongdong: `海滨镇的班车通了呀……${safeName}，替我多看两眼大海吧。如果在栈桥上遇见红眼睛的凌巽，帮我带句话，就说我很好。`,
        cuicuisha: `第一座外域「潮汐灯塔海滨镇」解锁啦！快去浪花小馆找阿浪，再把悬崖上熄了二十八年的雾海灯塔重新点亮！`,
        lingxun: `别在海雾里走神，${safeName}。1998 年灯塔海难和 404° 逆潮盘背后，藏着比黑潮帮更深的东西。`,
      };
      return pickLine(lines);
    }
    case 'coral': {
      const lines: Record<string, string> = {
        cuicuisha: `海滨灯塔亮起来后，远海露出了「珊瑚珍珠岛」！快登岛找海豚泡泡和老船匠青壳，看看星潮幽灵船藏着什么秘密！`,
        mingsu: `海滨和珊瑚岛的罗盘指针居然全朝内陆偏转……${safeName}，我怀疑全境的异象都在往福瑞小镇底下汇流。`,
        dongdong: `听说珊瑚岛的夜潮会发蓝光呢，真漂亮呀……${safeName}，回来时记得给我带一颗海螺壳讲讲那里的故事！`,
      };
      return pickLine(lines);
    }
    case 'maple': {
      const lines: Record<string, string> = {
        mingsu: `「第一百盏灯下，必见双影」……${safeName}，赤枫古镇的巫女绯樱一定知道些什么，走，我们去红枫神社问清楚。`,
        cuicuisha: `溟溯从珊瑚岛回来以后脸色一直好严肃……不管赤枫古镇有什么百鬼夜行，我都会跟 ${safeName} 一起把真相查到底！`,
        rf_cui: `赤枫古镇的九十九盏镇魂灯和我手里的星轨共振图完全吻合——小心那第一百盏没有影子的灯。`,
      };
      return pickLine(lines);
    }
    case 'aurora': {
      const lines: Record<string, string> = {
        xiaoyu: `${safeName}，别急着回去质问东东——来极光雪松镇吧。104.2MHz 短波和暴风雪山庄的银镜里，藏着唯一不用牺牲任何人的解法。`,
        cuicuisha: `东东这七年真的从来没走出过绒谷半步吗……？${safeName}，咱们快去极光雪松镇找萧羽，我一定要把解法带回来！`,
        lingxun: `如果萧羽已经把霜羽寄给你了……那说明我也瞒不住了。去极光雪松镇拿回校准频率，我会守好小镇边界。`,
        mingsu: `七年前到底发生了什么，东东又一个人扛了多久……去极光雪松镇的暴风雪山庄，把 104.2MHz 的完整记录带回来。`,
      };
      return pickLine(lines);
    }
    case 'zoo_finale': {
      const lines: Record<string, string> = {
        ramian: `${safeName}，快去夜市东侧的 404 动物园！东东把告别信压在拉面碗底就一个人进去了，绝对不能让他自己扛！`,
        cuicuisha: `东东那个大笨蛋！！${safeName}，带上 104.2MHz 校准核心跟我冲进 404 动物园，哪怕硬拽也要把他拉回阳光底下！`,
        lingxun: `七年前我没拦住他，今晚绝不会放手第二次。${safeName}，全员都已经就位了，一起终结 104.2MHz 屏蔽回路与第 404 号认知封存协议！`,
        xiaoyu: `五大地区的星穹锚点已经全部就绪，只差最后一步把东东从 404 动物园与地底深渊里带回来。我们并肩上吧，${safeName}！`,
        rf_cui: `104.2MHz 反相消音母带已经就绪，只要穿过 404 午夜动物园赶到蓝鲸馆主控台，就能在第七条合闸前安全终止第 404 号协议！`,
      };
      return pickLine(lines);
    }
    default:
      return null;
  }
}
