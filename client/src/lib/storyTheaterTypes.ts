// ============================================================================
// Guardian-Tales-Style Furry Transmigration Story Theater — Shared Types & Save
// Reusable across 《重启高三》《真假千金》《末世重生》
// ============================================================================

export type StoryBookId = 'gaokao' | 'zhenjiaqianjin' | 'moshi';

export type StoryActorSpecies =
  | 'snow_fox'
  | 'fox_mom'
  | 'fold_cat'
  | 'persian_cat'
  | 'owl_teacher'
  | 'shiba_friend'
  | 'courier_owl'
  | 'wolf_officer'
  | 'black_panther'
  | 'leopard_boss'
  | 'angora_bunny'
  | 'golden_lion'
  | 'shiba_hero'
  | 'elder_shiba'
  | 'peacock_fiance'
  | 'hyena_raider'
  | 'zombie_hound';

export type StoryEmoteId =
  | 'none'
  | 'shock'
  | 'sweat'
  | 'anger'
  | 'idea'
  | 'heartbreak'
  | 'sparkle'
  | 'music'
  | 'pact';

export type StoryActorPose =
  | 'idle'
  | 'walk'
  | 'sleep_desk'
  | 'hold_tray'
  | 'hold_tablet'
  | 'hold_mic'
  | 'hold_envelope'
  | 'shock_jump'
  | 'kneel_defeat'
  | 'wave';

export type StoryStageTheme =
  | 'bedroom_night'
  | 'school_gate'
  | 'exam_hall'
  | 'computer_midnight'
  | 'rainy_street'
  | 'backstage_mirror'
  | 'banquet_hall'
  | 'airport_dawn'
  | 'mansion_living'
  | 'attic_guestroom'
  | 'boardroom_glass'
  | 'crystal_ballroom'
  | 'supermarket_rush'
  | 'homestead_yard'
  | 'fortress_rooftop'
  | 'winter_watch'
  | 'spring_dawn';

export type StoryDeathGagAnim =
  | 'truck'
  | 'zap'
  | 'security'
  | 'collapse'
  | 'freeze';

export interface StoryActorInit {
  id: string;
  name: string;
  title: string;
  species: StoryActorSpecies;
  x: number;
  y: number;
  facing: 'left' | 'right';
  pose?: StoryActorPose;
  emote?: StoryEmoteId;
  isPlayer?: boolean;
  /** Optional outfit tint override */
  outfitColor?: string;
  /** Physical depth placement: 'behind_bars' renders actor outside windows/vents/gates/doors behind stage iron bars! */
  layer?: 'stage' | 'behind_bars';
}

export interface StoryRenderActor {
  id: string;
  name: string;
  title: string;
  species: StoryActorSpecies;
  x: number;
  y: number;
  facing: 'left' | 'right';
  pose: StoryActorPose;
  emote: StoryEmoteId;
  isPlayer?: boolean;
  outfitColor?: string;
  layer?: 'stage' | 'behind_bars';
  walking: boolean;
  hopOffset: number;
  isSpeaking?: boolean;
  /** Smooth horizontal velocity (px/s) for leaning & footstep dust */
  vx?: number;
  /** Smooth vertical velocity (px/s) */
  vy?: number;
  /** Squash-and-stretch factor (1.0 = neutral, <1 = squash on land, >1 = stretch on jump) */
  squashY?: number;
}

export interface StoryBeatActorAction {
  actorId: string;
  moveToX?: number;
  moveToY?: number;
  facing?: 'left' | 'right';
  pose?: StoryActorPose;
  emote?: StoryEmoteId;
  hop?: boolean;
}

export interface StoryDialogueBeat {
  speakerId?: string;
  speakerName: string;
  speakerEmoji: string;
  text: string;
  /** Optional snarky Transmigration System toast shown on top */
  systemNote?: string;
  /** Choreographed actor movements / emotes / poses triggered on this beat */
  actions?: StoryBeatActorAction[];
  /** Optional dramatic visual cue */
  fx?: 'none' | 'shake' | 'spotlight' | 'pact_glitch' | 'projector_reveal' | 'confetti';
  /** Optional sound cue */
  sfx?: 'none' | 'click' | 'shock' | 'pact' | 'heal' | 'triumph' | 'cat';
}

export interface StoryWalkObjective {
  targetX: number;
  targetY: number;
  radius: number;
  emoji: string;
  label: string;
  hint: string;
}

export interface StoryChoiceOption {
  id: string;
  text: string;
  sublabel?: string;
  correct: boolean;
  /** Played when correct === true before advancing to next act */
  successBeats?: StoryDialogueBeat[];
  /** Played when correct === false: hilarious pixel death gag + Death Gallery unlock! */
  deathId?: string;
  deathTitle?: string;
  deathDesc?: string;
  deathComment?: string;
  deathGag?: StoryDeathGagAnim;
}

export interface StoryActDef {
  id: number;
  chapter: string;
  title: string;
  stage: StoryStageTheme;
  /** Optional bgm mood for studioAudioPlayer */
  bgmMood: 'cozy' | 'tense' | 'dramatic' | 'triumph';
  /** Floor walkable band in 640x360 coordinates */
  walkBounds: { minX: number; maxX: number; minY: number; maxY: number };
  actors: StoryActorInit[];
  /** Opening cutscene beats before walk objective (if any) or directly before choices */
  introBeats: StoryDialogueBeat[];
  /** Optional Guardian-Tales playable exploration step before the act's climax choice! */
  walkObjective?: StoryWalkObjective;
  /** Beats played right after reaching walkObjective, leading into the choice */
  postWalkBeats?: StoryDialogueBeat[];
  /** Prompt header above choices */
  choicePrompt: string;
  options: StoryChoiceOption[];
  /** Optional giant screen text shown in banquet/computer stages */
  screenDisplayText?: string;
}

export interface StoryDeathEntryMeta {
  id: string;
  actNumber: number;
  title: string;
  desc: string;
  comment: string;
  gag: StoryDeathGagAnim;
}

export interface StoryBookDef {
  id: StoryBookId;
  title: string;
  subtitle: string;
  emoji: string;
  landmarkName: string;
  protagonistName: string;
  protagonistSpeciesLabel: string;
  accentHex: string;
  clearRewardCoins: number;
  trophyId: string;
  trophyTitle: string;
  trophyEmoji: string;
  brief: string;
  acts: StoryActDef[];
  endingTitle: string;
  endingSubtitle: string;
  endingParagraphs: string[];
  endingSystemRoast: string;
}

export interface StoryTheaterSaveState {
  clearedBooks: StoryBookId[];
  rewardClaimedBooks: StoryBookId[];
  climaxRewardBookIds?: string[];
  unlockedTrophies: string[];
  discoveredDeaths: Record<StoryBookId, string[]>;
  checkpointAct: Record<StoryBookId, number>;
}

const STORY_SAVE_KEY = 'dongdong_story_theater_save_v1';

export const VALID_STORY_BOOK_IDS: ReadonlySet<string> = new Set<StoryBookId>([
  'gaokao',
  'zhenjiaqianjin',
  'moshi',
]);

function isValidStoryBookId(id: unknown): id is StoryBookId {
  return typeof id === 'string' && VALID_STORY_BOOK_IDS.has(id);
}

function sanitizeBookIdList(raw: unknown): StoryBookId[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<StoryBookId>();
  for (const item of raw) {
    if (isValidStoryBookId(item)) {
      seen.add(item);
    }
  }
  return Array.from(seen);
}

function sanitizeNonEmptyStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string' && item.trim().length > 0) {
      seen.add(item.trim());
    }
  }
  return Array.from(seen);
}

function sanitizeCheckpointAct(raw: unknown): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
}

export const DEFAULT_STORY_SAVE: StoryTheaterSaveState = {
  clearedBooks: [],
  rewardClaimedBooks: [],
  climaxRewardBookIds: [],
  unlockedTrophies: [],
  discoveredDeaths: {
    gaokao: [],
    zhenjiaqianjin: [],
    moshi: [],
  },
  checkpointAct: {
    gaokao: 0,
    zhenjiaqianjin: 0,
    moshi: 0,
  },
};

export function loadStoryTheaterSave(): StoryTheaterSaveState {
  try {
    const raw = localStorage.getItem(STORY_SAVE_KEY);
    if (!raw) return structuredClone(DEFAULT_STORY_SAVE);
    const parsed = JSON.parse(raw) as Partial<StoryTheaterSaveState> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return structuredClone(DEFAULT_STORY_SAVE);
    }
    const rawDeaths =
      parsed.discoveredDeaths &&
      typeof parsed.discoveredDeaths === 'object' &&
      !Array.isArray(parsed.discoveredDeaths)
        ? parsed.discoveredDeaths
        : undefined;
    const rawCheckpoints =
      parsed.checkpointAct &&
      typeof parsed.checkpointAct === 'object' &&
      !Array.isArray(parsed.checkpointAct)
        ? parsed.checkpointAct
        : undefined;
    return {
      clearedBooks: sanitizeBookIdList(parsed.clearedBooks),
      rewardClaimedBooks: sanitizeBookIdList(parsed.rewardClaimedBooks),
      climaxRewardBookIds: sanitizeBookIdList(parsed.climaxRewardBookIds),
      unlockedTrophies: sanitizeNonEmptyStringList(parsed.unlockedTrophies),
      discoveredDeaths: {
        gaokao:
          rawDeaths && Object.prototype.hasOwnProperty.call(rawDeaths, 'gaokao')
            ? sanitizeNonEmptyStringList(rawDeaths.gaokao)
            : [],
        zhenjiaqianjin:
          rawDeaths && Object.prototype.hasOwnProperty.call(rawDeaths, 'zhenjiaqianjin')
            ? sanitizeNonEmptyStringList(rawDeaths.zhenjiaqianjin)
            : [],
        moshi:
          rawDeaths && Object.prototype.hasOwnProperty.call(rawDeaths, 'moshi')
            ? sanitizeNonEmptyStringList(rawDeaths.moshi)
            : [],
      },
      checkpointAct: {
        gaokao:
          rawCheckpoints && Object.prototype.hasOwnProperty.call(rawCheckpoints, 'gaokao')
            ? sanitizeCheckpointAct(rawCheckpoints.gaokao)
            : 0,
        zhenjiaqianjin:
          rawCheckpoints && Object.prototype.hasOwnProperty.call(rawCheckpoints, 'zhenjiaqianjin')
            ? sanitizeCheckpointAct(rawCheckpoints.zhenjiaqianjin)
            : 0,
        moshi:
          rawCheckpoints && Object.prototype.hasOwnProperty.call(rawCheckpoints, 'moshi')
            ? sanitizeCheckpointAct(rawCheckpoints.moshi)
            : 0,
      },
    };
  } catch {
    return structuredClone(DEFAULT_STORY_SAVE);
  }
}

export function trySaveStoryTheaterSave(next: StoryTheaterSaveState): boolean {
  try {
    localStorage.setItem(STORY_SAVE_KEY, JSON.stringify(next));
    try {
      window.dispatchEvent(new Event('dongdong:story-theater-changed'));
    } catch {
      // Ignore post-write event dispatch errors
    }
    return true;
  } catch {
    return false;
  }
}

export function saveStoryTheaterSave(next: StoryTheaterSaveState): StoryTheaterSaveState {
  trySaveStoryTheaterSave(next);
  return next;
}

export function recordStoryDeath(bookId: StoryBookId, deathId: string): {
  save: StoryTheaterSaveState;
  isNew: boolean;
} {
  const cur = loadStoryTheaterSave();
  if (!isValidStoryBookId(bookId) || typeof deathId !== 'string' || deathId.trim().length === 0) {
    return { save: cur, isNew: false };
  }
  const cleanDeathId = deathId.trim();
  const list = Object.prototype.hasOwnProperty.call(cur.discoveredDeaths, bookId)
    ? cur.discoveredDeaths[bookId]
    : [];
  if (list.includes(cleanDeathId)) {
    return { save: cur, isNew: false };
  }
  const next: StoryTheaterSaveState = {
    ...cur,
    discoveredDeaths: {
      ...cur.discoveredDeaths,
      [bookId]: [...list, cleanDeathId],
    },
  };
  const persisted = trySaveStoryTheaterSave(next);
  return { save: persisted ? next : cur, isNew: persisted };
}

export function saveStoryCheckpoint(bookId: StoryBookId, actIndex: number): StoryTheaterSaveState {
  const cur = loadStoryTheaterSave();
  if (!isValidStoryBookId(bookId)) {
    return cur;
  }
  const safeActIndex = sanitizeCheckpointAct(actIndex);
  const prevAct = Object.prototype.hasOwnProperty.call(cur.checkpointAct, bookId)
    ? sanitizeCheckpointAct(cur.checkpointAct[bookId])
    : 0;
  const next: StoryTheaterSaveState = {
    ...cur,
    checkpointAct: {
      ...cur.checkpointAct,
      [bookId]: Math.max(prevAct, safeActIndex),
    },
  };
  return saveStoryTheaterSave(next);
}

export function recordStoryClimaxReward(bookId: StoryBookId): {
  save: StoryTheaterSaveState;
  prev: StoryTheaterSaveState;
  newlyClaimed: boolean;
  persisted: boolean;
} {
  const cur = loadStoryTheaterSave();
  if (!isValidStoryBookId(bookId)) {
    return { save: cur, prev: cur, newlyClaimed: false, persisted: false };
  }
  const claimed = Array.isArray(cur.climaxRewardBookIds) ? cur.climaxRewardBookIds : [];
  if (claimed.includes(bookId)) {
    return { save: cur, prev: cur, newlyClaimed: false, persisted: true };
  }
  const next: StoryTheaterSaveState = {
    ...cur,
    climaxRewardBookIds: [...claimed, bookId],
  };
  const persisted = trySaveStoryTheaterSave(next);
  return {
    save: persisted ? next : cur,
    prev: cur,
    newlyClaimed: persisted,
    persisted,
  };
}

export function recordStoryClear(book: StoryBookDef): {
  save: StoryTheaterSaveState;
  prev: StoryTheaterSaveState;
  firstClear: boolean;
  persisted: boolean;
} {
  const cur = loadStoryTheaterSave();
  if (!book || !isValidStoryBookId(book.id)) {
    return { save: cur, prev: cur, firstClear: false, persisted: false };
  }
  const wouldBeFirstClear = !cur.rewardClaimedBooks.includes(book.id);
  const trophyId = typeof book.trophyId === 'string' ? book.trophyId.trim() : '';
  const actCount = Array.isArray(book.acts) ? book.acts.length : 0;
  const next: StoryTheaterSaveState = {
    ...cur,
    clearedBooks: cur.clearedBooks.includes(book.id) ? cur.clearedBooks : [...cur.clearedBooks, book.id],
    rewardClaimedBooks: wouldBeFirstClear ? [...cur.rewardClaimedBooks, book.id] : cur.rewardClaimedBooks,
    unlockedTrophies:
      trophyId && !cur.unlockedTrophies.includes(trophyId)
        ? [...cur.unlockedTrophies, trophyId]
        : cur.unlockedTrophies,
    checkpointAct: {
      ...cur.checkpointAct,
      [book.id]: Math.max(0, actCount - 1),
    },
  };
  const persisted = trySaveStoryTheaterSave(next);
  return {
    save: persisted ? next : cur,
    prev: cur,
    firstClear: persisted && wouldBeFirstClear,
    persisted,
  };
}

export function collectAllDeathsFromBook(book: StoryBookDef): StoryDeathEntryMeta[] {
  const res: StoryDeathEntryMeta[] = [];
  for (const act of book.acts) {
    for (const opt of act.options) {
      if (!opt.correct && opt.deathId && opt.deathTitle) {
        res.push({
          id: opt.deathId,
          actNumber: act.id,
          title: opt.deathTitle,
          desc: opt.deathDesc || '',
          comment: opt.deathComment || '死因：剧本杀翻车',
          gag: opt.deathGag || 'collapse',
        });
      }
    }
  }
  return res;
}
