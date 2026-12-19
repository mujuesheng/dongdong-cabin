/**
 * Core types for 《福瑞小镇》 6-Region × 36-Stage Archon Quest Engine
 * 主线总标题：《星穹归航纪事 · 失落的第四百零四拍》
 *
 * Includes:
 * - 6 Regions × 6 Deep Stages = 36 Main Story Chapters
 * - 5 Embedded Playable Puzzle Mechanisms (Oscilloscope, Star-Compass,
 *   Evidence Contradiction Deduction, 99-Lantern Lights Matrix, Starlight Chime)
 * - In-World Gameplay Milestones + 6 Regional Mystery / Dungeon Instance Gates
 * - 23-Character Progressive Cast Compendium
 */

import type { PortraitExpression } from '../../components/PixelPortrait';
import type { WorldZone } from '../world';

export type StoryRegionId =
  | 'valley'
  | 'seaside'
  | 'coral'
  | 'maple'
  | 'aurora'
  | 'zoo_finale';

export type StoryQuestNodeId =
  // Prologue: 福瑞绒谷 (6 stages)
  | 'q01_1'
  | 'q01_2'
  | 'q01_3'
  | 'q01_4'
  | 'q01_5'
  | 'q01_6'
  // Chapter I: 潮汐灯塔海滨镇 (6 stages)
  | 'q02_1'
  | 'q02_2'
  | 'q02_3'
  | 'q02_4'
  | 'q02_5'
  | 'q02_6'
  // Chapter II: 珊瑚珍珠岛 (6 stages)
  | 'q03_1'
  | 'q03_2'
  | 'q03_3'
  | 'q03_4'
  | 'q03_5'
  | 'q03_6'
  // Chapter III: 赤枫古镇 (6 stages)
  | 'q04_1'
  | 'q04_2'
  | 'q04_3'
  | 'q04_4'
  | 'q04_5'
  | 'q04_6'
  // Chapter IV: 极光雪松镇 (6 stages)
  | 'q05_1'
  | 'q05_2'
  | 'q05_3'
  | 'q05_4'
  | 'q05_5'
  | 'q05_6'
  // Chapter V & Finale: 404 星海动物园 & 夜市归航大祭典 (6 stages)
  | 'q06_1'
  | 'q06_2'
  | 'q06_3'
  | 'q06_4'
  | 'q06_5'
  | 'q06_6';

export type StoryMood =
  | 'warm'
  | 'mystery'
  | 'tension'
  | 'sorrow'
  | 'action'
  | 'festival';

export interface StoryCaseClue {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
}

export interface StoryFollowUpBeat {
  readonly speakerId?: string | null;
  readonly speakerName: string;
  readonly speakerTitle?: string;
  readonly expression?: PortraitExpression;
  readonly text: string;
}

export interface StoryChoice {
  readonly id: string;
  readonly label: string;
  readonly replySpeakerId: string;
  readonly replySpeakerName: string;
  readonly replySpeakerTitle: string;
  readonly replyExpression?: PortraitExpression;
  readonly replyText: string;
  /** Optional multi-beat follow-up exchange so decisive choices carry real dramatic weight */
  readonly followUpBeats?: readonly StoryFollowUpBeat[];
  /** Persistent narrative flags written into MainStorySaveState.storyFlags */
  readonly setFlags?: readonly string[];
  /** Optional contradiction/clue card recorded into the player's Case File */
  readonly unlockClue?: StoryCaseClue;
  /** Optional shift on the Truth vs Shelter multi-ending moral axis */
  readonly stanceDelta?: {
    readonly truth?: number;
    readonly shelter?: number;
  };
  /** Optional character trust/friction shifts (e.g. { mingsu: +2, ramian: -1 }) */
  readonly trustDelta?: Readonly<Record<string, number>>;
  /** Brief consequence banner shown under top ribbon (e.g. "已记录证言矛盾 · 东东眼神躲闪") */
  readonly consequenceTag?: string;
  /** Marks a successful lie-exposure strike in a live Cross-Examination beat */
  readonly isContradictionStrike?: boolean;
  /** If true on a Cross-Examination miss, witness pushes back and player strikes again */
  readonly retryOnMiss?: boolean;
}

export interface StoryBeat {
  readonly id: string;
  /** Any PortraitFriendId or CastPortraitId, or null/undefined for narrator beats */
  readonly speakerId?: string | null;
  readonly speakerName: string;
  readonly speakerTitle?: string;
  readonly expression?: PortraitExpression;
  /** Optional secondary character standing on the right side of the stage */
  readonly coStarId?: string | null;
  readonly coStarName?: string;
  readonly coStarExpression?: PortraitExpression;
  /** Optional scene backdrop override mid-act (filename inside public/scenes/hd/) */
  readonly backdropOverride?: string;
  /** Optional atmospheric dramatic subtitle banner (e.g. "七年前 · 静默坍缩之夜") */
  readonly chapterBanner?: string;
  readonly mood?: StoryMood;
  /** Supports `{player}` interpolation */
  readonly text: string;
  readonly choices?: readonly StoryChoice[];
  /** Conditional branching: only play this beat if ALL required storyFlags are set */
  readonly requireFlags?: readonly string[];
  /** Conditional branching: skip this beat if ANY of these storyFlags are set */
  readonly excludeFlags?: readonly string[];
  /** Enables live Guardian-Tales Cross-Examination (举证对质) styling & contradiction mechanics */
  readonly isCrossExam?: boolean;
  /** Highlighted testimony line being challenged during Cross-Examination */
  readonly testimonyQuote?: string;
}

// ---------------------------------------------------------------------------
// 5 Playable In-Story Puzzle Mechanisms
// ---------------------------------------------------------------------------

export interface OscilloscopePuzzleSpec {
  readonly kind: 'oscilloscope_tune';
  readonly title: string;
  readonly subtitle: string;
  readonly frequencyLabel: string;
  /** Target slider values 1..9 */
  readonly targetFreq: number;
  readonly targetPhase: number;
  readonly targetAmp: number;
  readonly hintText: string;
  readonly solvedMessage: string;
}

export interface CompassAlignPuzzleSpec {
  readonly kind: 'compass_align';
  readonly title: string;
  readonly subtitle: string;
  /** Labels for outer, middle, inner rings */
  readonly ringLabels: readonly [string, string, string];
  /** Target step (0..7, each step = 45 deg) for outer, middle, inner rings */
  readonly targetSteps: readonly [number, number, number];
  /** Initial step (0..7) for outer, middle, inner rings */
  readonly initialSteps: readonly [number, number, number];
  readonly bearingBadge: string;
  readonly hintText: string;
  readonly solvedMessage: string;
}

export interface EvidenceClueCard {
  readonly id: string;
  readonly tag: string;
  readonly title: string;
  readonly detail: string;
}

export interface EvidenceDeductionPuzzleSpec {
  readonly kind: 'evidence_deduction';
  readonly title: string;
  readonly subtitle: string;
  readonly witnessName: string;
  readonly witnessId?: string;
  readonly testimony: string;
  readonly questionPrompt: string;
  readonly clues: readonly EvidenceClueCard[];
  readonly correctClueId: string;
  readonly wrongFeedback: string;
  readonly solvedMessage: string;
}

export interface LanternMatrixPuzzleSpec {
  readonly kind: 'lantern_lights_out';
  readonly title: string;
  readonly subtitle: string;
  /** 3x3 boolean grid (9 entries): true = lit, false = unlit; goal is all 9 lit */
  readonly initialGrid: readonly boolean[];
  readonly hintText: string;
  readonly solvedMessage: string;
}

export interface RhythmChimePuzzleSpec {
  readonly kind: 'rhythm_chime';
  readonly title: string;
  readonly subtitle: string;
  /** 5 bell labels (index 0..4) */
  readonly bellLabels: readonly [string, string, string, string, string];
  /** Sequence of bell indices 0..4 to memorize & play back */
  readonly sequence: readonly number[];
  readonly hintText: string;
  readonly solvedMessage: string;
}

export type StoryPuzzleSpec =
  | OscilloscopePuzzleSpec
  | CompassAlignPuzzleSpec
  | EvidenceDeductionPuzzleSpec
  | LanternMatrixPuzzleSpec
  | RhythmChimePuzzleSpec;

// ---------------------------------------------------------------------------
// Quest Gate Requirements (Instances + Real Town Gameplay Activities)
// ---------------------------------------------------------------------------

export type StoryGameplayMilestoneId =
  | 'valley_hearth' // Cook 1 dish OR harvest 1 crop OR catch 1 fish
  | 'valley_bond' // Build any bond XP with a friend OR gift once OR explore 3 valley zones
  | 'seaside_explore' // Beachcomb / fish / taste seaside cafe dish (or cleared lighthouse)
  | 'coral_explore' // Taste tropical drink / interact on coral island (or cleared ghost ship)
  | 'maple_explore' // Taste taiyaki / interact in maple town (or cleared maple parade)
  | 'aurora_explore' // Drink hot cocoa / ring bell in aurora town (or cleared snowstorm)
  | 'finale_ready'; // Clear 1 dungeon run OR build 2 town prosperity landmarks

export type StoryGateRequirement =
  | { readonly type: 'none' }
  | {
      readonly type: 'gameplay_milestone';
      readonly milestoneId: StoryGameplayMilestoneId;
      readonly targetZone: WorldZone;
      readonly hintText: string;
      readonly actionLabel: string;
    }
  | {
      readonly type: 'instance_cleared';
      readonly instanceId:
        | 'k404_train'
        | 'lighthouse'
        | 'ghost_ship'
        | 'maple_parade'
        | 'snowstorm_manor'
        | 'midnight_zoo'
        | 'dungeon_or_prosperity';
      readonly targetZone: WorldZone;
      readonly hintText: string;
      readonly actionLabel: string;
    };

export interface StoryQuestNode {
  readonly id: StoryQuestNodeId;
  readonly regionId: StoryRegionId;
  /** 1..36 global chronological order */
  readonly order: number;
  /** 1..6 stage within the region */
  readonly stageIndex: 1 | 2 | 3 | 4 | 5 | 6;
  readonly code: string;
  readonly title: string;
  readonly subtitle: string;
  readonly locationLabel: string;
  /** Default HD scene backdrop inside public/scenes/hd/ */
  readonly backdrop: string;
  /** Short dramatic synopsis shown in Quest Log & Passport */
  readonly synopsis: string;
  /** Crisp 1-line live HUD objective shown while this quest is active */
  readonly objectiveLine: string;
  /** Primary target world zone for wayfinding and in-world [!] beacon */
  readonly targetZone: WorldZone;
  /** One or more NPC / hotspot IDs in targetZone that display the golden [!] beacon & trigger this act */
  readonly targetNpcIds: readonly string[];
  readonly targetNpcLabel: string;
  /** Optional real gameplay or mystery-instance gate before triggering this act */
  readonly gate: StoryGateRequirement;
  /** Optional playable interactive puzzle embedded inside this act! */
  readonly puzzle?: StoryPuzzleSpec;
  /** Optional beat index (0-based) after which the puzzle triggers; defaults to mid-act */
  readonly puzzleTriggerBeatIndex?: number;
  /** Characters formally met / updated in the Character Compendium upon completing this node */
  readonly introducesCastIds: readonly string[];
  /** Honey coin reward granted once on first completion */
  readonly rewardCoins: number;
  /** If completing this node unlocks the next major region */
  readonly unlocksRegionId?: StoryRegionId;
  readonly unlocksRegionBanner?: string;
  /** Full multi-beat screenplay */
  readonly beats: readonly StoryBeat[];
}

export interface StoryRegionArcDef {
  readonly regionId: StoryRegionId;
  readonly chapterIndex: 0 | 1 | 2 | 3 | 4 | 5;
  readonly chapterCode: string;
  readonly regionName: string;
  readonly arcTitle: string;
  readonly arcSubtitle: string;
  readonly themeAccent: string;
  readonly entryZone: WorldZone;
  readonly unlockHint: string;
  readonly coverBackdrop: string;
  readonly anchorName: string;
  readonly nodes: readonly StoryQuestNode[];
}

export interface StoryCastEntry {
  readonly id: string;
  readonly name: string;
  readonly title: string;
  readonly regionId: StoryRegionId;
  readonly regionName: string;
  readonly group: 'core' | 'regional';
  readonly teaser: string;
  readonly bondNote: string;
}
