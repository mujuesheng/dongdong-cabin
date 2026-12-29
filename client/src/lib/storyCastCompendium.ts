/**
 * Story Cast Compendium, 6-Region Main Story Progress & Side-Quest/Lore Tracker
 * for 《东东的小屋 / 福瑞小镇》.
 *
 * Pure TypeScript module — zero DOM dependencies, compatible with both Browser and Node.
 * Safely reads persisted localStorage saves without ever throwing in Node or on corrupted JSON.
 */

import { ARC_01_VALLEY } from './storyArcs/arc01Valley.ts';
import { ARC_02_SEASIDE } from './storyArcs/arc02Seaside.ts';
import { ARC_03_CORAL } from './storyArcs/arc03Coral.ts';
import { ARC_04_MAPLE } from './storyArcs/arc04Maple.ts';
import { ARC_05_AURORA } from './storyArcs/arc05Aurora.ts';
import { ARC_06_FINALE } from './storyArcs/arc06Finale.ts';
import { STORY_CAST_COMPENDIUM, STORY_CAST_MAP } from './storyArcs/loreCast.ts';
import type { StoryRegionArcDef, StoryRegionId } from './storyArcs/types.ts';

// ---------------------------------------------------------------------------
// 1. Canonical Storage Keys & Static Region / Side-Content Catalogs
// ---------------------------------------------------------------------------

export const STORY_MAIN_STORAGE_KEY = 'furry_town_main_story_v1';
export const STORY_SIDE_QUESTS_STORAGE_KEY = 'furry_town_side_quests_v1';
export const STORY_WORLD_LORE_STORAGE_KEY = 'furry_town_world_lore_v1';

const STORY_ARCS_ORDERED: readonly StoryRegionArcDef[] = [
  ARC_01_VALLEY,
  ARC_02_SEASIDE,
  ARC_03_CORAL,
  ARC_04_MAPLE,
  ARC_05_AURORA,
  ARC_06_FINALE,
] as const;

export interface StoryCompendiumRegionMeta {
  readonly regionId: StoryRegionId;
  readonly regionName: string;
  readonly shortRegionName: string;
  readonly chapterCode: string;
  readonly themeAccent: string;
}

const SHORT_REGION_NAMES: Readonly<Record<StoryRegionId, string>> = {
  valley: '福瑞绒谷',
  seaside: '海滨灯塔镇',
  coral: '珊瑚珍珠岛',
  maple: '赤枫古镇',
  aurora: '极光雪松镇',
  zoo_finale: '404 动物园',
};

export const STORY_COMPENDIUM_REGIONS: readonly StoryCompendiumRegionMeta[] =
  STORY_ARCS_ORDERED.map((arc) => ({
    regionId: arc.regionId,
    regionName: arc.regionName,
    shortRegionName: SHORT_REGION_NAMES[arc.regionId] ?? arc.regionName,
    chapterCode: arc.chapterCode,
    themeAccent: arc.themeAccent,
  }));

const REGION_ORDER_INDEX: Readonly<Record<StoryRegionId, number>> = {
  valley: 0,
  seaside: 1,
  coral: 2,
  maple: 3,
  aurora: 4,
  zoo_finale: 5,
};

const VALID_STORY_NODE_ID_SET: ReadonlySet<string> = new Set(
  STORY_ARCS_ORDERED.flatMap((arc) => arc.nodes.map((node) => node.id)),
);

/** Exact canonical 12 side quests across all 6 regions (mirrors `storyArcs/sideQuests.ts`) */
export const STORY_COMPENDIUM_SIDE_QUESTS: readonly {
  readonly id: string;
  readonly regionId: StoryRegionId;
}[] = [
  { id: 'sq_valley_laomu_hook', regionId: 'valley' },
  { id: 'sq_valley_mingsu_cap', regionId: 'valley' },
  { id: 'sq_seaside_alang_recipe', regionId: 'seaside' },
  { id: 'sq_seaside_lingxun_sword', regionId: 'seaside' },
  { id: 'sq_coral_mochao_letter', regionId: 'coral' },
  { id: 'sq_coral_qingke_compass', regionId: 'coral' },
  { id: 'sq_maple_umbrella_vow', regionId: 'maple' },
  { id: 'sq_maple_taiyaki_contest', regionId: 'maple' },
  { id: 'sq_aurora_penguin_spin', regionId: 'aurora' },
  { id: 'sq_aurora_xiaoyu_feather', regionId: 'aurora' },
  { id: 'sq_zoo_archive_cat', regionId: 'zoo_finale' },
  { id: 'sq_finale_dongdong_sea', regionId: 'zoo_finale' },
] as const;

/** Exact canonical 12 world lore eggs across all 6 regions (mirrors `storyArcs/worldLoreEggs.ts`) */
export const STORY_COMPENDIUM_LORE_EGGS: readonly {
  readonly id: string;
  readonly regionId: StoryRegionId;
}[] = [
  { id: 'lore_valley_01', regionId: 'valley' },
  { id: 'lore_valley_02', regionId: 'valley' },
  { id: 'lore_seaside_01', regionId: 'seaside' },
  { id: 'lore_seaside_02', regionId: 'seaside' },
  { id: 'lore_coral_01', regionId: 'coral' },
  { id: 'lore_coral_02', regionId: 'coral' },
  { id: 'lore_maple_01', regionId: 'maple' },
  { id: 'lore_maple_02', regionId: 'maple' },
  { id: 'lore_aurora_01', regionId: 'aurora' },
  { id: 'lore_aurora_02', regionId: 'aurora' },
  { id: 'lore_zoo_01', regionId: 'zoo_finale' },
  { id: 'lore_zoo_02', regionId: 'zoo_finale' },
] as const;

const VALID_SIDE_QUEST_ID_SET: ReadonlySet<string> = new Set(
  STORY_COMPENDIUM_SIDE_QUESTS.map((q) => q.id),
);

const VALID_LORE_EGG_ID_SET: ReadonlySet<string> = new Set(
  STORY_COMPENDIUM_LORE_EGGS.map((egg) => egg.id),
);

// ---------------------------------------------------------------------------
// 2. Public Interfaces
// ---------------------------------------------------------------------------

export interface StoryRegionProgressEntry {
  readonly regionId: StoryRegionId;
  readonly regionName: string;
  readonly shortRegionName: string;
  readonly chapterCode: string;
  readonly themeAccent: string;
  readonly completedActs: number;
  readonly totalActs: number;
  readonly pct: number;
}

export interface CastCompendiumEntry {
  readonly speakerId: string;
  readonly name: string;
  readonly role: string;
  readonly regions: string[];
  readonly regionNames: string[];
  readonly primaryRegionId: StoryRegionId;
  readonly group: 'core' | 'regional';
  readonly lineCount: number;
  readonly met: boolean;
  readonly teaser: string;
  readonly bondNote: string;
}

export interface NarrativeRegionSideSummary {
  readonly regionId: StoryRegionId;
  readonly regionName: string;
  readonly shortRegionName: string;
  readonly sideQuestsDone: number;
  readonly sideQuestsTotal: number;
  readonly loreEggsFound: number;
  readonly loreEggsTotal: number;
}

export interface NarrativeSideProgress {
  readonly sideQuestsDone: number;
  readonly sideQuestsTotal: number;
  readonly loreEggsFound: number;
  readonly loreEggsTotal: number;
  readonly regionSummary: NarrativeRegionSideSummary[];
}

export interface CastCompendiumOptions {
  readonly completedNodeIds?: readonly string[];
  readonly metCharacterIds?: readonly string[];
}

export interface NarrativeSideProgressOptions {
  readonly completedSideQuestIds?: readonly string[];
  readonly collectedLoreIds?: readonly string[];
}

// ---------------------------------------------------------------------------
// 3. Safe Storage Readers (Never Throw in Node or on Corrupted JSON)
// ---------------------------------------------------------------------------

interface SafeStorageLike {
  getItem(key: string): string | null;
}

function getSafeStorage(): SafeStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (
      typeof globalThis !== 'undefined' &&
      'localStorage' in globalThis &&
      globalThis.localStorage
    ) {
      return globalThis.localStorage;
    }
    return null;
  } catch {
    return null;
  }
}

function readSafeJsonObject(key: string): Record<string, unknown> | null {
  try {
    const storage = getSafeStorage();
    if (!storage) return null;
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function readSafeMainStorySnapshot(): {
  completedNodeIds: string[];
  metCharacterIds: string[];
} {
  const parsed = readSafeJsonObject(STORY_MAIN_STORAGE_KEY);
  if (!parsed) {
    return { completedNodeIds: [], metCharacterIds: [] };
  }

  // Legacy v1 schema migration parity with `mainStoryScript.ts`
  if (parsed.version === 1) {
    const watchedActs = Array.isArray(parsed.watchedActs) ? parsed.watchedActs : [];
    const watchedZero = watchedActs.includes(0);
    return {
      completedNodeIds: watchedZero ? ['q01_1'] : [],
      metCharacterIds: watchedZero ? ['dongdong', 'cuicuisha'] : [],
    };
  }

  const completedNodeIds = Array.isArray(parsed.completedNodeIds)
    ? Array.from(
        new Set(
          parsed.completedNodeIds.filter(
            (id): id is string => typeof id === 'string' && VALID_STORY_NODE_ID_SET.has(id),
          ),
        ),
      )
    : [];

  const metCharacterIds = Array.isArray(parsed.metCharacterIds)
    ? Array.from(
        new Set(
          parsed.metCharacterIds.filter(
            (id): id is string => typeof id === 'string' && id.trim().length > 0,
          ),
        ),
      )
    : [];

  return { completedNodeIds, metCharacterIds };
}

function readSafeStringList(
  key: string,
  fieldName: string,
  validSet: ReadonlySet<string>,
): string[] {
  const parsed = readSafeJsonObject(key);
  if (!parsed) return [];
  const rawList = parsed[fieldName];
  if (!Array.isArray(rawList)) return [];
  return Array.from(
    new Set(
      rawList.filter((item): item is string => typeof item === 'string' && validSet.has(item)),
    ),
  );
}

// ---------------------------------------------------------------------------
// 4. Region Progress Aggregator (6 Regions × 6 Acts = 36 Acts)
// ---------------------------------------------------------------------------

/**
 * Summarizes Main Story completion across all 6 canonical regions (36 acts total).
 * Pass explicit `completedNodeIds` for deterministic unit testing, or omit to read live storage.
 */
export function computeStoryRegionProgress(
  completedNodeIds?: readonly string[],
): StoryRegionProgressEntry[] {
  const resolvedCompleted =
    completedNodeIds !== undefined
      ? completedNodeIds.filter(
          (id): id is string => typeof id === 'string' && VALID_STORY_NODE_ID_SET.has(id),
        )
      : readSafeMainStorySnapshot().completedNodeIds;

  const completedSet = new Set(resolvedCompleted);

  return STORY_ARCS_ORDERED.map((arc) => {
    const totalActs = arc.nodes.length;
    let completedActs = 0;
    for (const node of arc.nodes) {
      if (completedSet.has(node.id)) {
        completedActs += 1;
      }
    }
    const pct =
      totalActs > 0
        ? Math.max(0, Math.min(100, Math.round((completedActs / totalActs) * 100)))
        : 0;

    return {
      regionId: arc.regionId,
      regionName: arc.regionName,
      shortRegionName: SHORT_REGION_NAMES[arc.regionId] ?? arc.regionName,
      chapterCode: arc.chapterCode,
      themeAccent: arc.themeAccent,
      completedActs,
      totalActs,
      pct,
    };
  });
}

// ---------------------------------------------------------------------------
// 5. Cast Compendium Aggregator (Named Speakers Across All 6 Main-Story Arcs)
// ---------------------------------------------------------------------------

interface SpeakerAccumulator {
  speakerId: string;
  fallbackName: string;
  fallbackRole: string;
  regions: Set<StoryRegionId>;
  lineCount: number;
  firstNodeOrder: number;
}

const CANONICAL_CAST_ORDER: Readonly<Record<string, number>> = Object.assign(
  Object.create(null) as Record<string, number>,
  Object.fromEntries(STORY_CAST_COMPENDIUM.map((entry, idx) => [entry.id, idx])),
);

/**
 * Aggregates every key named speaker across all 6 Main Story arcs, tracking their
 * spoken line count, every region they appear in, and whether the player has met them.
 */
export function computeStoryCastCompendium(
  options?: CastCompendiumOptions,
): CastCompendiumEntry[] {
  const snapshot =
    options?.completedNodeIds === undefined || options?.metCharacterIds === undefined
      ? readSafeMainStorySnapshot()
      : null;

  const completedSet = new Set<string>(
    (options?.completedNodeIds ?? snapshot?.completedNodeIds ?? []).filter(
      (id): id is string => typeof id === 'string' && VALID_STORY_NODE_ID_SET.has(id),
    ),
  );

  const metSet = new Set<string>(
    (options?.metCharacterIds ?? snapshot?.metCharacterIds ?? []).filter(
      (id): id is string => typeof id === 'string' && id.trim().length > 0,
    ),
  );

  const speakers = new Map<string, SpeakerAccumulator>();

  const recordLine = (
    rawId: string | null | undefined,
    speakerName: string | undefined,
    speakerTitle: string | undefined,
    regionId: StoryRegionId,
    nodeOrder: number,
    isNodeCompleted: boolean,
  ) => {
    const id = typeof rawId === 'string' ? rawId.trim() : '';
    if (!id) return;

    let acc = speakers.get(id);
    if (!acc) {
      acc = {
        speakerId: id,
        fallbackName: (speakerName ?? '').trim() || id,
        fallbackRole: (speakerTitle ?? '').trim(),
        regions: new Set<StoryRegionId>(),
        lineCount: 0,
        firstNodeOrder: nodeOrder,
      };
      speakers.set(id, acc);
    }
    acc.regions.add(regionId);
    acc.lineCount += 1;
    if (!acc.fallbackRole && speakerTitle && speakerTitle.trim()) {
      acc.fallbackRole = speakerTitle.trim();
    }
    if (isNodeCompleted) {
      metSet.add(id);
    }
  };

  for (const arc of STORY_ARCS_ORDERED) {
    for (const node of arc.nodes) {
      const nodeDone = completedSet.has(node.id);
      if (nodeDone) {
        for (const cid of node.introducesCastIds) {
          if (typeof cid === 'string' && cid.trim()) {
            metSet.add(cid.trim());
          }
        }
      }

      for (const beat of node.beats) {
        recordLine(
          beat.speakerId,
          beat.speakerName,
          beat.speakerTitle,
          arc.regionId,
          node.order,
          nodeDone,
        );
        if (nodeDone && typeof beat.coStarId === 'string' && beat.coStarId.trim()) {
          metSet.add(beat.coStarId.trim());
        }
        if (beat.choices) {
          for (const choice of beat.choices) {
            recordLine(
              choice.replySpeakerId,
              choice.replySpeakerName,
              choice.replySpeakerTitle,
              arc.regionId,
              node.order,
              nodeDone,
            );
            if (choice.followUpBeats) {
              for (const fb of choice.followUpBeats) {
                recordLine(
                  fb.speakerId,
                  fb.speakerName,
                  fb.speakerTitle,
                  arc.regionId,
                  node.order,
                  nodeDone,
                );
              }
            }
          }
        }
      }
    }
  }

  // Ensure every registered cast dossier entry is represented even if lineCount were 0
  for (const registered of STORY_CAST_COMPENDIUM) {
    if (!speakers.has(registered.id)) {
      speakers.set(registered.id, {
        speakerId: registered.id,
        fallbackName: registered.name,
        fallbackRole: registered.title,
        regions: new Set<StoryRegionId>([registered.regionId]),
        lineCount: 0,
        firstNodeOrder: 999,
      });
    }
  }

  const entries: CastCompendiumEntry[] = [];
  for (const acc of speakers.values()) {
    const meta = Object.prototype.hasOwnProperty.call(STORY_CAST_MAP, acc.speakerId)
      ? STORY_CAST_MAP[acc.speakerId]
      : undefined;
    if (meta) {
      acc.regions.add(meta.regionId);
    }

    const orderedRegions = Array.from(acc.regions).sort(
      (a, b) => REGION_ORDER_INDEX[a] - REGION_ORDER_INDEX[b],
    );
    const primaryRegionId: StoryRegionId =
      meta?.regionId ?? orderedRegions[0] ?? 'valley';
    const primaryShortName = SHORT_REGION_NAMES[primaryRegionId] ?? '福瑞绒谷';
    const role = meta?.title || acc.fallbackRole || `${primaryShortName} · 登场角色`;
    const teaser =
      meta?.teaser ??
      `活跃于【${primaryShortName}】主线篇章的关键见证者，累计登场 ${acc.lineCount} 句台词。`;
    const bondNote = meta?.bondNote ?? teaser;

    entries.push({
      speakerId: acc.speakerId,
      name: meta?.name ?? acc.fallbackName,
      role,
      regions: orderedRegions,
      regionNames: orderedRegions.map((rid) => SHORT_REGION_NAMES[rid] ?? rid),
      primaryRegionId,
      group: meta?.group ?? 'regional',
      lineCount: acc.lineCount,
      met: metSet.has(acc.speakerId),
      teaser,
      bondNote,
    });
  }

  // Deterministic ordering: canonical 23-cast order first (7 core -> 16 regional),
  // then additional named story speakers ordered by primary region & lineCount desc.
  entries.sort((a, b) => {
    const orderA = Object.prototype.hasOwnProperty.call(CANONICAL_CAST_ORDER, a.speakerId)
      ? CANONICAL_CAST_ORDER[a.speakerId]
      : undefined;
    const orderB = Object.prototype.hasOwnProperty.call(CANONICAL_CAST_ORDER, b.speakerId)
      ? CANONICAL_CAST_ORDER[b.speakerId]
      : undefined;
    if (orderA !== undefined && orderB !== undefined) return orderA - orderB;
    if (orderA !== undefined) return -1;
    if (orderB !== undefined) return 1;

    const regDiff =
      REGION_ORDER_INDEX[a.primaryRegionId] - REGION_ORDER_INDEX[b.primaryRegionId];
    if (regDiff !== 0) return regDiff;
    if (b.lineCount !== a.lineCount) return b.lineCount - a.lineCount;
    return a.speakerId.localeCompare(b.speakerId);
  });

  return entries;
}

// ---------------------------------------------------------------------------
// 6. Side-Quest & World-Lore Egg Discovery Tracker
// ---------------------------------------------------------------------------

/**
 * Summarizes Side-Quest completion and World-Lore Egg discovery counts overall
 * and per region safely from localStorage (never throws in Node or on corrupted JSON).
 */
export function computeNarrativeSideProgress(
  options?: NarrativeSideProgressOptions,
): NarrativeSideProgress {
  const completedSideQuestIds =
    options?.completedSideQuestIds !== undefined
      ? Array.from(
          new Set(
            options.completedSideQuestIds.filter(
              (id): id is string =>
                typeof id === 'string' && VALID_SIDE_QUEST_ID_SET.has(id),
            ),
          ),
        )
      : readSafeStringList(
          STORY_SIDE_QUESTS_STORAGE_KEY,
          'completedIds',
          VALID_SIDE_QUEST_ID_SET,
        );

  const collectedLoreIds =
    options?.collectedLoreIds !== undefined
      ? Array.from(
          new Set(
            options.collectedLoreIds.filter(
              (id): id is string =>
                typeof id === 'string' && VALID_LORE_EGG_ID_SET.has(id),
            ),
          ),
        )
      : readSafeStringList(
          STORY_WORLD_LORE_STORAGE_KEY,
          'collectedIds',
          VALID_LORE_EGG_ID_SET,
        );

  const sideDoneSet = new Set(completedSideQuestIds);
  const loreFoundSet = new Set(collectedLoreIds);

  const regionSummary: NarrativeRegionSideSummary[] = STORY_COMPENDIUM_REGIONS.map(
    (region) => {
      let sideQuestsTotal = 0;
      let sideQuestsDone = 0;
      for (const sq of STORY_COMPENDIUM_SIDE_QUESTS) {
        if (sq.regionId === region.regionId) {
          sideQuestsTotal += 1;
          if (sideDoneSet.has(sq.id)) sideQuestsDone += 1;
        }
      }

      let loreEggsTotal = 0;
      let loreEggsFound = 0;
      for (const egg of STORY_COMPENDIUM_LORE_EGGS) {
        if (egg.regionId === region.regionId) {
          loreEggsTotal += 1;
          if (loreFoundSet.has(egg.id)) loreEggsFound += 1;
        }
      }

      return {
        regionId: region.regionId,
        regionName: region.regionName,
        shortRegionName: region.shortRegionName,
        sideQuestsDone,
        sideQuestsTotal,
        loreEggsFound,
        loreEggsTotal,
      };
    },
  );

  return {
    sideQuestsDone: completedSideQuestIds.length,
    sideQuestsTotal: STORY_COMPENDIUM_SIDE_QUESTS.length,
    loreEggsFound: collectedLoreIds.length,
    loreEggsTotal: STORY_COMPENDIUM_LORE_EGGS.length,
    regionSummary,
  };
}
