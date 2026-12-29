import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  api,
  ApiError,
  isAbortError,
  IS_STATIC_MODE,
  STARTER_GUESTBOOK_ENTRIES,
  type CreateGuestbookPayload,
  type GuestbookCardColor,
  type GuestbookEntry,
} from '../lib/api';
import {
  SPECIES_OPTIONS,
  type CharacterConfig,
  type CharacterSpecies,
} from '../lib/character';
import { EDITION } from '../lib/editionConfig';
import { soundEngine } from '../lib/sound';
import {
  getEquippedTitle,
  type PassportTitleDef,
  type PassportTitleId,
} from '../lib/townPassport';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

export interface GuestbookModalProps {
  open: boolean;
  character: CharacterConfig;
  onClose: () => void;
}

const LIKED_STORAGE_KEY = 'dongdong_guestbook_liked_v1';
const LOCAL_GUESTBOOK_STORAGE_KEY = 'dongdong_local_guestbook_v1';

function isValidGuestbookEntry(raw: unknown): raw is GuestbookEntry {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  return (
    typeof obj.id === 'number' &&
    Number.isFinite(obj.id) &&
    typeof obj.nickname === 'string' &&
    typeof obj.message === 'string'
  );
}

function cloneStarterGuestbookEntries(): GuestbookEntry[] {
  return STARTER_GUESTBOOK_ENTRIES.map((entry) => ({ ...entry }));
}

function loadLocalGuestbookEntries(): GuestbookEntry[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return cloneStarterGuestbookEntries();
    }
    const raw = window.localStorage.getItem(LOCAL_GUESTBOOK_STORAGE_KEY);
    if (!raw) {
      return cloneStarterGuestbookEntries();
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return cloneStarterGuestbookEntries();
    }
    const valid = parsed.filter(isValidGuestbookEntry);
    if (valid.length === 0) {
      return cloneStarterGuestbookEntries();
    }
    return valid;
  } catch {
    return cloneStarterGuestbookEntries();
  }
}

function saveLocalGuestbookEntries(entries: GuestbookEntry[]): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        LOCAL_GUESTBOOK_STORAGE_KEY,
        JSON.stringify(entries.slice(0, 60))
      );
    }
  } catch {
    // ignore storage quota / private mode errors
  }
}

function formatLocalTimestamp(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

function createLocalGuestbookEntry(
  payload: CreateGuestbookPayload,
  existing: readonly GuestbookEntry[]
): GuestbookEntry {
  const maxExistingId = existing.reduce(
    (acc, item) =>
      Number.isFinite(item.id) && item.id < 100000 ? Math.max(acc, Math.floor(item.id)) : acc,
    0
  );
  const nextId = Math.max(101, maxExistingId + 1);
  return {
    id: nextId,
    nickname: Array.from(payload.nickname.trim()).slice(0, 24).join('') || '绒谷旅人',
    species_emoji: payload.species_emoji || '✦',
    title_badge: payload.title_badge || '小镇访客',
    mood_sticker: payload.mood_sticker || 'sparkle',
    card_color: payload.card_color || 'cream',
    message: Array.from(payload.message.trim()).slice(0, 220).join(''),
    likes: 0,
    created_at: formatLocalTimestamp(),
  };
}

function isOfflineOrUnreachable(err: unknown): boolean {
  if (err instanceof ApiError) {
    // 4xx validation / rate-limit / auth errors are real server responses — never treat as offline
    if (err.status >= 400 && err.status < 500) {
      return err.status === 404 && !err.isJson;
    }
    if (
      !err.isJson &&
      (err.status === 200 || err.status === 502 || err.status === 503 || err.status === 504)
    ) {
      return true;
    }
    return false;
  }
  if (err instanceof TypeError) {
    return true;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  return false;
}

interface PaperTheme {
  id: GuestbookCardColor;
  label: string;
  shortLabel: string;
  swatch: string;
  cardBg: string;
  cardBorder: string;
  headerBorder: string;
  ruleColor: string;
  stampBg: string;
  stampBorder: string;
  textColor: string;
  subTextColor: string;
}

const PAPER_THEMES: readonly PaperTheme[] = [
  {
    id: 'cream',
    label: '奶油信纸',
    shortLabel: '奶油',
    swatch: '#fef3c7',
    cardBg: '#fffbeb',
    cardBorder: '#b45309',
    headerBorder: '#f59e0b',
    ruleColor: 'rgba(180, 83, 9, 0.14)',
    stampBg: '#fef3c7',
    stampBorder: '#d97706',
    textColor: '#451a03',
    subTextColor: '#92400e',
  },
  {
    id: 'sakura',
    label: '樱花粉纸',
    shortLabel: '樱花',
    swatch: '#ffe4e6',
    cardBg: '#fff1f2',
    cardBorder: '#be123c',
    headerBorder: '#fb7185',
    ruleColor: 'rgba(190, 18, 60, 0.13)',
    stampBg: '#ffe4e6',
    stampBorder: '#e11d48',
    textColor: '#4c0519',
    subTextColor: '#9f1239',
  },
  {
    id: 'sky',
    label: '晴空蓝纸',
    shortLabel: '晴空',
    swatch: '#e0f2fe',
    cardBg: '#f0f9ff',
    cardBorder: '#0369a1',
    headerBorder: '#38bdf8',
    ruleColor: 'rgba(3, 105, 161, 0.13)',
    stampBg: '#e0f2fe',
    stampBorder: '#0284c7',
    textColor: '#0c4a6e',
    subTextColor: '#075985',
  },
  {
    id: 'mint',
    label: '薄荷绿纸',
    shortLabel: '薄荷',
    swatch: '#d1fae5',
    cardBg: '#ecfdf5',
    cardBorder: '#047857',
    headerBorder: '#34d399',
    ruleColor: 'rgba(4, 120, 87, 0.13)',
    stampBg: '#d1fae5',
    stampBorder: '#059669',
    textColor: '#064e3b',
    subTextColor: '#065f46',
  },
];

const PAPER_THEME_MAP: Record<GuestbookCardColor, PaperTheme> = {
  cream: PAPER_THEMES[0],
  sakura: PAPER_THEMES[1],
  sky: PAPER_THEMES[2],
  mint: PAPER_THEMES[3],
};

type MoodStickerId = 'sparkle' | 'heart' | 'paw' | 'gamepad' | 'books' | 'spring';

interface MoodStickerDef {
  readonly id: MoodStickerId;
  readonly icon: PixelUiIconName;
  readonly label: string;
  readonly glyph: string;
  /** Wire token compatible with Express ALLOWED_GUESTBOOK_STICKERS & staticApi storage */
  readonly wire: string;
}

const MOOD_STICKERS: readonly MoodStickerDef[] = [
  {
    id: 'sparkle',
    icon: 'sparkle',
    label: '闪亮心情',
    glyph: '✦',
    wire: String.fromCodePoint(0x2728),
  },
  {
    id: 'heart',
    icon: 'heart',
    label: '超级喜欢',
    glyph: '★',
    wire: String.fromCodePoint(0x2764, 0xfe0f),
  },
  {
    id: 'paw',
    icon: 'paw',
    label: '踩个爪印',
    glyph: '◆',
    wire: String.fromCodePoint(0x1f43e),
  },
  {
    id: 'gamepad',
    icon: 'gamepad',
    label: '来局游戏',
    glyph: '★',
    wire: String.fromCodePoint(0x1f3ae),
  },
  {
    id: 'books',
    icon: 'books',
    label: EDITION.hasStudyFeatures ? '翻翻笔记' : '翻翻图鉴',
    glyph: '◆',
    wire: String.fromCodePoint(0x1f4da),
  },
  {
    id: 'spring',
    icon: 'spring',
    label: '春日问候',
    glyph: '✦',
    wire: String.fromCodePoint(0x1f338),
  },
];

const MOOD_STICKER_MAP: Record<MoodStickerId, MoodStickerDef> = {
  sparkle: MOOD_STICKERS[0],
  heart: MOOD_STICKERS[1],
  paw: MOOD_STICKERS[2],
  gamepad: MOOD_STICKERS[3],
  books: MOOD_STICKERS[4],
  spring: MOOD_STICKERS[5],
};

function resolveMoodSticker(raw?: string): MoodStickerDef {
  const value = (raw || '').trim();
  if (!value) return MOOD_STICKER_MAP.sparkle;
  const byId = MOOD_STICKERS.find((st) => st.id === value || st.wire === value);
  if (byId) return byId;
  const cp = value.codePointAt(0);
  if (cp === 0x2764 || cp === 0x1f496 || cp === 0x1f495) return MOOD_STICKER_MAP.heart;
  if (cp === 0x1f43e) return MOOD_STICKER_MAP.paw;
  if (cp === 0x1f3ae || cp === 0x1f579) return MOOD_STICKER_MAP.gamepad;
  if (cp === 0x1f4da || cp === 0x1f4d6 || cp === 0x1f4d3) return MOOD_STICKER_MAP.books;
  if (cp === 0x1f338 || cp === 0x1f33a || cp === 0x1f33c) return MOOD_STICKER_MAP.spring;
  return MOOD_STICKER_MAP.sparkle;
}

const TITLE_ID_ICON_MAP: Readonly<Record<PassportTitleId, PixelUiIconName>> = {
  newcomer: 'spring',
  angler: 'compass',
  farmer: 'sun',
  botanist: 'spring',
  chef: 'honey',
  pet_lover: 'paw',
  photographer: 'camera',
  treasure_hunter: 'map',
  dorm_guardian: 'shield',
  dungeon_hero: 'sword',
  arcade_star: 'arcade',
  town_legend: 'crown',
  starlight_watcher: 'star',
};

const OS_EMOJI_STRIP_RE = /[\p{Extended_Pictographic}\uFE0E\uFE0F\u200D\u20E3]/gu;

function stripOsEmojis(input: string): string {
  return input.replace(OS_EMOJI_STRIP_RE, '').replace(/\s+/g, ' ').trim();
}

function resolveTitleIcon(titleText: string): PixelUiIconName {
  if (titleText.includes('传奇')) return 'crown';
  if (titleText.includes('守望') || titleText.includes('星穹')) return 'star';
  if (titleText.includes('深渊') || titleText.includes('征服')) return 'sword';
  if (titleText.includes('宿管') || titleText.includes('守护')) return 'shield';
  if (titleText.includes('游艺') || titleText.includes('街机')) return 'arcade';
  if (titleText.includes('寻宝') || titleText.includes('秘宝')) return 'map';
  if (titleText.includes('摄影') || titleText.includes('相机')) return 'camera';
  if (titleText.includes('萌宠') || titleText.includes('爪')) return 'paw';
  if (titleText.includes('大厨') || titleText.includes('暖炉')) return 'honey';
  if (titleText.includes('花匠') || titleText.includes('初访')) return 'spring';
  if (titleText.includes('庄主') || titleText.includes('丰收')) return 'sun';
  if (titleText.includes('垂钓')) return 'compass';
  return 'star';
}

function resolveSpeciesIcon(species: CharacterSpecies): PixelUiIconName {
  switch (species) {
    case 'dongdong':
      return 'music';
    case 'cuicuisha':
      return 'star';
    case 'mingsu':
      return 'firework';
    case 'xiaoyu':
    case 'snowleopard':
      return 'winter';
    case 'ramian':
      return 'jukebox';
    case 'rf_cui':
      return 'wand';
    case 'lingxun':
      return 'compass';
    case 'dragon':
    case 'dragonwolf':
      return 'crown';
    case 'deer':
      return 'spring';
    case 'owl':
      return 'book';
    default:
      return 'paw';
  }
}

function resolveEntrySpeciesIcon(entry: GuestbookEntry): PixelUiIconName {
  const nick = entry.nickname || '';
  if (nick.includes('东东')) return 'music';
  if (nick.includes('脆脆鲨')) return 'star';
  if (nick.includes('阿焰')) return 'firework';
  if (nick.includes('拉面')) return 'jukebox';
  if (nick.includes('溟溯')) return 'firework';
  if (nick.includes('萧羽')) return 'winter';
  if (nick.includes('崔铭哲')) return 'wand';
  if (nick.includes('凌巽')) return 'compass';
  if (nick.includes('教官')) return 'shield';
  const cp = (entry.species_emoji || '').codePointAt(0);
  if (cp === 0x1f35c) return 'honey'; // ramen bowl
  if (cp === 0x1f98a) return 'music'; // fox
  if (cp === 0x1f409 || cp === 0x1f432) return 'crown'; // dragon
  if (cp === 0x1f989) return 'book'; // owl
  return 'paw';
}

type GuestbookColorFilter = 'all' | GuestbookCardColor;
type GuestbookSortMode = 'latest' | 'likes';

const PIN_STYLES = [
  { head: '#dc2626', highlight: '#fca5a5', rim: '#7f1d1d', pos: 'left-4', tilt: '-rotate-[0.65deg]' },
  { head: '#d97706', highlight: '#fde68a', rim: '#78350f', pos: 'right-14', tilt: 'rotate-[0.6deg]' },
  { head: '#0284c7', highlight: '#bae6fd', rim: '#0c4a6e', pos: 'left-1/2 -translate-x-1/2', tilt: '-rotate-[0.45deg]' },
  { head: '#059669', highlight: '#a7f3d0', rim: '#064e3b', pos: 'left-5', tilt: 'rotate-[0.55deg]' },
];

function loadLikedIds(): Set<number> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return new Set();
    const raw = window.localStorage.getItem(LIKED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((v): v is number => typeof v === 'number' && Number.isInteger(v)));
  } catch {
    return new Set();
  }
}

function saveLikedIds(ids: Set<number>) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(LIKED_STORAGE_KEY, JSON.stringify(Array.from(ids)));
    }
  } catch {
    // ignore storage quota / private mode errors
  }
}

function isTopmostDialog(modalEl: HTMLElement | null): boolean {
  const ownDialog = modalEl?.closest<HTMLElement>('[role="dialog"]') ?? modalEl;
  if (!ownDialog || !ownDialog.isConnected) return true;
  const getStackingChain = (el: HTMLElement): Array<{ el: HTMLElement; z: number }> => {
    const chain: Array<{ el: HTMLElement; z: number }> = [];
    let cur: HTMLElement | null = el;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      const style = window.getComputedStyle(cur);
      if (style.zIndex !== 'auto') {
        const z = Number.parseInt(style.zIndex, 10);
        if (Number.isFinite(z)) {
          chain.push({ el: cur, z });
        }
      }
      cur = cur.parentElement;
    }
    chain.reverse();
    return chain;
  };
  const compareOrder = (a: HTMLElement, b: HTMLElement): number => {
    if (a === b) return 0;
    const chainA = getStackingChain(a);
    const chainB = getStackingChain(b);
    const len = Math.max(chainA.length, chainB.length);
    for (let i = 0; i < len; i += 1) {
      const layerA = chainA[i];
      const layerB = chainB[i];
      if (layerA && layerB && layerA.el === layerB.el) continue;
      const zA = layerA?.z ?? 0;
      const zB = layerB?.z ?? 0;
      if (zA !== zB) return zA - zB;
      break;
    }
    const pos = a.compareDocumentPosition(b);
    if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
    if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
    return 0;
  };
  const dialogs = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]')).filter(
    (el) => {
      if (!el.isConnected || el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
      if ((el as HTMLElement & { inert?: boolean }).inert === true) return false;
      if (el.closest('[hidden], [aria-hidden="true"], [inert]')) return false;
      const style = window.getComputedStyle(el);
      if (
        style.display === 'none' ||
        style.visibility === 'hidden' ||
        style.visibility === 'collapse'
      ) {
        return false;
      }
      return el.getClientRects().length > 0;
    }
  );
  if (dialogs.length <= 1 || !dialogs.includes(ownDialog)) return true;
  let topDialog = dialogs[0];
  for (let i = 1; i < dialogs.length; i += 1) {
    if (compareOrder(topDialog, dialogs[i]) <= 0) {
      topDialog = dialogs[i];
    }
  }
  return topDialog === ownDialog;
}

export function GuestbookModal({ open, character, onClose }: GuestbookModalProps) {
  const [entries, setEntries] = useState<GuestbookEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [nickname, setNickname] = useState(character.nickname || '绒谷旅人');
  const [cardColor, setCardColor] = useState<GuestbookCardColor>('cream');
  const [moodStickerId, setMoodStickerId] = useState<MoodStickerId>('sparkle');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [justPinnedId, setJustPinnedId] = useState<number | null>(null);
  const [colorFilter, setColorFilter] = useState<GuestbookColorFilter>('all');
  const [sortMode, setSortMode] = useState<GuestbookSortMode>('latest');

  const [likedIds, setLikedIds] = useState<Set<number>>(() => loadLikedIds());
  const [likingIds, setLikingIds] = useState<Set<number>>(() => new Set());
  const [equippedTitle, setEquippedTitle] = useState<PassportTitleDef>(() => getEquippedTitle());
  const [isTouchOrNarrow, setIsTouchOrNarrow] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.innerWidth < 768 ||
      Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches)
    );
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const coarseMq = window.matchMedia ? window.matchMedia('(pointer: coarse)') : null;
    const syncTouchOrNarrow = () => {
      setIsTouchOrNarrow(window.innerWidth < 768 || Boolean(coarseMq?.matches));
    };
    syncTouchOrNarrow();
    window.addEventListener('resize', syncTouchOrNarrow);
    if (coarseMq?.addEventListener) {
      coarseMq.addEventListener('change', syncTouchOrNarrow);
    } else if (coarseMq?.addListener) {
      coarseMq.addListener(syncTouchOrNarrow);
    }
    return () => {
      window.removeEventListener('resize', syncTouchOrNarrow);
      if (coarseMq?.removeEventListener) {
        coarseMq.removeEventListener('change', syncTouchOrNarrow);
      } else if (coarseMq?.removeListener) {
        coarseMq.removeListener(syncTouchOrNarrow);
      }
    };
  }, []);

  const modalRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef<boolean>(false);
  const messageTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const justPinnedTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);
  const offlineFallbackRef = useRef<boolean>(false);
  const fetchSeqRef = useRef(0);
  const sessionGenRef = useRef(0);
  const fetchAbortRef = useRef<AbortController | null>(null);
  const submittingRef = useRef(false);
  const likingIdsRef = useRef<Set<number>>(new Set());
  const entriesRef = useRef<GuestbookEntry[]>(entries);
  entriesRef.current = entries;
  const likedIdsRef = useRef<Set<number>>(likedIds);
  likedIdsRef.current = likedIds;
  const openRef = useRef<boolean>(open);
  openRef.current = open;

  const clearPinnedTimer = useCallback(() => {
    if (justPinnedTimerRef.current !== null) {
      window.clearTimeout(justPinnedTimerRef.current);
      justPinnedTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      fetchSeqRef.current += 1;
      sessionGenRef.current += 1;
      fetchAbortRef.current?.abort();
      fetchAbortRef.current = null;
      clearPinnedTimer();
    };
  }, [clearPinnedTimer]);

  const speciesLabel = useMemo(() => {
    const found = SPECIES_OPTIONS.find((opt) => opt.id === character.species);
    return found?.label || '福瑞旅人';
  }, [character.species]);

  const speciesIcon = useMemo<PixelUiIconName>(
    () => resolveSpeciesIcon(character.species),
    [character.species]
  );

  const equippedTitleIcon = useMemo<PixelUiIconName>(
    () => TITLE_ID_ICON_MAP[equippedTitle.id] ?? resolveTitleIcon(equippedTitle.name),
    [equippedTitle]
  );

  const activeSticker = MOOD_STICKER_MAP[moodStickerId];

  const colorCounts = useMemo<Record<GuestbookCardColor, number>>(() => {
    const counts: Record<GuestbookCardColor, number> = {
      cream: 0,
      sakura: 0,
      sky: 0,
      mint: 0,
    };
    for (const item of entries) {
      const key: GuestbookCardColor = item.card_color in counts ? item.card_color : 'cream';
      counts[key] += 1;
    }
    return counts;
  }, [entries]);

  const displayedEntries = useMemo(() => {
    const filtered =
      colorFilter === 'all'
        ? entries
        : entries.filter((item) => (item.card_color || 'cream') === colorFilter);
    if (sortMode === 'likes') {
      return [...filtered].sort((a, b) => b.likes - a.likes || b.id - a.id);
    }
    return filtered;
  }, [entries, colorFilter, sortMode]);

  const fetchEntries = useCallback(async () => {
    fetchAbortRef.current?.abort();
    fetchAbortRef.current = null;
    const seq = ++fetchSeqRef.current;
    setLoading(true);
    setLoadError('');

    const controller = new AbortController();
    fetchAbortRef.current = controller;

    try {
      const data = await api.getGuestbook({ signal: controller.signal });
      if (!isMountedRef.current || seq !== fetchSeqRef.current) return;
      offlineFallbackRef.current = false;
      const valid = Array.isArray(data) ? data.filter(isValidGuestbookEntry) : [];
      entriesRef.current = valid;
      setEntries(valid);
    } catch (err: unknown) {
      if (
        isAbortError(err) ||
        controller.signal.aborted ||
        !isMountedRef.current ||
        seq !== fetchSeqRef.current
      ) {
        return;
      }
      if (isOfflineOrUnreachable(err)) {
        offlineFallbackRef.current = true;
        const localList = loadLocalGuestbookEntries();
        entriesRef.current = localList;
        setEntries(localList);
        return;
      }
      offlineFallbackRef.current = false;
      setLoadError(err instanceof Error ? err.message : '加载明信片墙失败，请稍后重试');
    } finally {
      if (fetchAbortRef.current === controller) {
        fetchAbortRef.current = null;
      }
      if (isMountedRef.current && seq === fetchSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  // Always-active save-slot change sync: cancel in-flight requests, clear draft/filter state, reload slot-scoped state
  useEffect(() => {
    const onSaveSlotChanged = () => {
      fetchSeqRef.current += 1;
      sessionGenRef.current += 1;
      fetchAbortRef.current?.abort();
      fetchAbortRef.current = null;
      submittingRef.current = false;
      setSubmitting(false);
      likingIdsRef.current.clear();
      setLikingIds(new Set());
      clearPinnedTimer();
      setMessage('');
      setCardColor('cream');
      setMoodStickerId('sparkle');
      setColorFilter('all');
      setSortMode('latest');
      setSubmitError('');
      setJustPinnedId(null);
      const nextLiked = loadLikedIds();
      likedIdsRef.current = nextLiked;
      setLikedIds(nextLiked);
      setEquippedTitle(getEquippedTitle());
      if (openRef.current) {
        void fetchEntries();
      } else {
        setLoading(false);
      }
    };
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    };
  }, [clearPinnedTimer, fetchEntries]);

  // Sync character info, equipped title, liked set, and fetch latest postcards when opened
  useEffect(() => {
    if (!open) {
      fetchSeqRef.current += 1;
      sessionGenRef.current += 1;
      fetchAbortRef.current?.abort();
      fetchAbortRef.current = null;
      submittingRef.current = false;
      setSubmitting(false);
      likingIdsRef.current.clear();
      setLikingIds(new Set());
      setLoading(false);
      clearPinnedTimer();
      setJustPinnedId(null);
      return;
    }
    setNickname((character.nickname || '绒谷旅人').slice(0, 24));
    setEquippedTitle(getEquippedTitle());
    const initialLiked = loadLikedIds();
    likedIdsRef.current = initialLiked;
    setLikedIds(initialLiked);
    setSubmitError('');
    void fetchEntries();
  }, [open, character.nickname, fetchEntries, clearPinnedTimer]);

  // Fullscreen-first ESC key close (guard IME composition; blur active input inside modal -> exit fullscreen -> close)
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229 || e.defaultPrevented) return;
      if (e.key !== 'Escape') return;
      if (e.repeat) return;
      if (typeof document !== 'undefined' && document.fullscreenElement) return;
      if (!isTopmostDialog(modalRef.current)) return;

      const modalEl = modalRef.current;
      const activeEl = document.activeElement as HTMLElement | null;
      if (
        activeEl &&
        modalEl?.contains(activeEl) &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT' ||
          activeEl.isContentEditable)
      ) {
        e.preventDefault();
        e.stopPropagation();
        activeEl.blur();
        return;
      }
      if (modalEl?.getAttribute('data-px-fullscreen') === 'true') {
        e.preventDefault();
        e.stopPropagation();
        modalEl.removeAttribute('data-px-fullscreen');
        const fsBtn = modalEl.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
        fsBtn?.setAttribute('aria-pressed', 'false');
        soundEngine.playClick();
        window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      soundEngine.playClick();
      onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const charCount = useMemo(() => Array.from(message).length, [message]);
  const activePaper = PAPER_THEME_MAP[cardColor];

  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (submittingRef.current || submitting) return;

    const cleanNick = nickname.trim();
    const cleanMsg = message.trim();

    if (Array.from(cleanNick).length < 1 || Array.from(cleanNick).length > 24) {
      setSubmitError('请填写 1~24 个字的访客昵称哦～');
      return;
    }
    if (Array.from(cleanMsg).length < 2) {
      setSubmitError('明信片至少写 2 个字再钉上墙吧～');
      return;
    }
    if (Array.from(cleanMsg).length > 220) {
      setSubmitError('明信片内容最多 220 个字哦～');
      return;
    }

    const gen = sessionGenRef.current;
    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError('');
    setLoadError('');
    const payload: CreateGuestbookPayload = {
      nickname: cleanNick,
      species_emoji: '✦',
      title_badge: equippedTitle.name,
      mood_sticker: activeSticker.wire,
      card_color: cardColor,
      message: cleanMsg,
    };

    const commitCreated = (created: GuestbookEntry, persistLocally: boolean) => {
      if (!isMountedRef.current || !openRef.current || gen !== sessionGenRef.current) return;
      fetchSeqRef.current += 1;
      fetchAbortRef.current?.abort();
      fetchAbortRef.current = null;
      setLoading(false);
      soundEngine.playSecretUnlock();
      setLoadError('');
      const prev = entriesRef.current;
      const base = prev.length > 0 ? prev : persistLocally ? loadLocalGuestbookEntries() : [];
      const next = [created, ...base.filter((item) => item.id !== created.id)].slice(0, 60);
      entriesRef.current = next;
      if (persistLocally) {
        saveLocalGuestbookEntries(next);
      }
      setEntries(next);
      setMessage('');
      if (colorFilter !== 'all' && colorFilter !== cardColor) {
        setColorFilter('all');
      }
      setJustPinnedId(created.id);
      clearPinnedTimer();
      justPinnedTimerRef.current = window.setTimeout(() => {
        justPinnedTimerRef.current = null;
        if (!isMountedRef.current || gen !== sessionGenRef.current) return;
        setJustPinnedId((curr) => (curr === created.id ? null : curr));
      }, 4500);
    };

    try {
      const created = await api.postGuestbook(payload);
      if (!isMountedRef.current || !openRef.current || gen !== sessionGenRef.current) return;
      if (!isValidGuestbookEntry(created)) {
        setSubmitError('服务器返回的数据格式异常，请稍后重试');
        return;
      }
      offlineFallbackRef.current = false;
      commitCreated(created, false);
    } catch (err: unknown) {
      if (!isMountedRef.current || !openRef.current || gen !== sessionGenRef.current) return;
      if (!IS_STATIC_MODE && isOfflineOrUnreachable(err)) {
        offlineFallbackRef.current = true;
        const localCurrent =
          entriesRef.current.length > 0 ? entriesRef.current : loadLocalGuestbookEntries();
        const created = createLocalGuestbookEntry(payload, localCurrent);
        commitCreated(created, true);
        return;
      }
      setSubmitError(err instanceof Error ? err.message : '发送明信片失败，请稍后重试');
    } finally {
      if (gen === sessionGenRef.current) {
        submittingRef.current = false;
        if (isMountedRef.current) {
          setSubmitting(false);
        }
      }
    }
  };

  const handleNicknameKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter' && message.trim().length < 2) {
      e.preventDefault();
      messageTextareaRef.current?.focus();
    }
  };

  const handleTextareaKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing || e.repeat) return;
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const handleLike = async (entryId: number) => {
    if (likedIdsRef.current.has(entryId) || likingIdsRef.current.has(entryId)) return;

    const gen = sessionGenRef.current;
    soundEngine.playClick();
    likingIdsRef.current.add(entryId);
    setLikingIds(new Set(likingIdsRef.current));

    const persistLiked = () => {
      const nextLiked = new Set(likedIdsRef.current);
      nextLiked.add(entryId);
      likedIdsRef.current = nextLiked;
      saveLikedIds(nextLiked);
      setLikedIds(nextLiked);
    };

    // Optimistic update while request is in flight
    const optimisticEntries = entriesRef.current.map((item) =>
      item.id === entryId ? { ...item, likes: item.likes + 1 } : item
    );
    entriesRef.current = optimisticEntries;
    setEntries(optimisticEntries);

    try {
      const updated = await api.likeGuestbook(entryId);
      if (!isMountedRef.current || !openRef.current || gen !== sessionGenRef.current) return;
      offlineFallbackRef.current = false;
      if (isValidGuestbookEntry(updated)) {
        const syncedEntries = entriesRef.current.map((item) =>
          item.id === entryId ? updated : item
        );
        entriesRef.current = syncedEntries;
        setEntries(syncedEntries);
      }
      persistLiked();
    } catch (err: unknown) {
      if (!isMountedRef.current || !openRef.current || gen !== sessionGenRef.current) return;
      if (isOfflineOrUnreachable(err) || offlineFallbackRef.current) {
        offlineFallbackRef.current = true;
        saveLocalGuestbookEntries(entriesRef.current);
        persistLiked();
        return;
      }
      // Server rejected (e.g. 400 / 404 / 429): rollback optimistic increment and surface error
      const rolledBack = entriesRef.current.map((item) =>
        item.id === entryId ? { ...item, likes: Math.max(0, item.likes - 1) } : item
      );
      entriesRef.current = rolledBack;
      setEntries(rolledBack);
      setSubmitError(err instanceof Error ? err.message : '点赞失败，请稍后重试');
    } finally {
      if (gen === sessionGenRef.current) {
        likingIdsRef.current.delete(entryId);
        if (isMountedRef.current) {
          setLikingIds(new Set(likingIdsRef.current));
        }
      }
    }
  };

  if (!open) return null;

  return (
    <div
      data-px-theme="cabin"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/60 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      onMouseDown={(e) => {
        backdropDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const shouldClose = backdropDownRef.current;
        backdropDownRef.current = false;
        if (
          shouldClose &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true'
        ) {
          soundEngine.playClick();
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label={EDITION.isPureGame ? '福瑞小镇像素明信片访客留言板' : '东东小屋像素明信片访客留言板'}
    >
      {/* Handcrafted 16-bit Pixel RPG Modal Shell */}
      <div
        ref={modalRef}
        className="px-modal group/modal h-[min(95dvh,740px)] max-h-full w-full max-w-5xl [@media(max-height:480px)]:h-full"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Compact Single-Line Pixel Wooden Header */}
        <div className="px-modal-head shrink-0 flex-nowrap gap-2 !py-1.5 px-3 sm:px-4 [@media(max-height:480px)]:!py-1">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[#fae094] shadow-[inset_0_2px_0_#fff7d6,inset_0_-2px_0_#b47822]">
              <PixelUiIcon name="mail" size={16} />
            </span>
            <h2 className="truncate text-sm font-black tracking-wide text-[var(--px-head-fg)] sm:text-base">
              访客留言板
            </h2>
            <span className="px-plate hidden shrink-0 !py-0.5 text-[11px] tabular-nums sm:inline-flex">
              <PixelUiIcon name="sparkle" size={11} />
              <span>
                {colorFilter === 'all'
                  ? `${entries.length} 张明信片`
                  : `${displayedEntries.length} / ${entries.length} 张明信片`}
              </span>
            </span>
            <span className="px-plate hidden shrink-0 !py-0.5 text-[11px] md:inline-flex">
              <PixelUiIcon name={speciesIcon} size={11} />
              <span>{speciesLabel}</span>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                void fetchEntries();
              }}
              disabled={loading}
              title="刷新明信片墙"
              aria-label="刷新留言板"
              className="px-btn !min-h-[26px] !px-2.5 !py-1 text-[11px] disabled:opacity-60"
            >
              <PixelUiIcon
                name="backup"
                size={13}
                className={loading ? 'animate-pulse' : ''}
              />
              <span className="hidden sm:inline">{loading ? '刷新中' : '刷新'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              title="关闭 (ESC)"
              aria-label="关闭访客留言板"
              className="px-close !h-7 !w-7 text-xs font-black"
            >
              ×
            </button>
          </div>
        </div>

        {/* Inner Warm Corkboard Two-Column Workspace (1280x610 zero-scroll balanced + Fullscreen 3-col) */}
        <div
          className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-2.5 sm:p-3 lg:overflow-hidden [@media(max-height:480px)]:!p-2 [@media(max-height:480px)_and_(min-width:640px)]:overflow-hidden group-data-[px-fullscreen=true]/modal:p-4"
          style={{
            backgroundColor: '#c99359',
            backgroundImage:
              'radial-gradient(rgba(92, 54, 26, 0.22) 1.25px, transparent 1.25px), radial-gradient(rgba(254, 243, 199, 0.22) 1px, transparent 1px)',
            backgroundSize: '18px 18px',
            backgroundPosition: '0 0, 9px 9px',
            boxShadow: 'inset 0 4px 0 rgba(42, 23, 11, 0.35)',
          }}
        >
          <div className="grid grid-cols-1 gap-3 lg:h-full lg:grid-cols-[336px_minmax(0,1fr)] [@media(max-height:480px)_and_(min-width:640px)]:h-full [@media(max-height:480px)_and_(min-width:640px)]:grid-cols-[348px_minmax(0,1fr)] [@media(max-height:480px)_and_(min-width:640px)]:gap-2 group-data-[px-fullscreen=true]/modal:gap-4 group-data-[px-fullscreen=true]/modal:lg:grid-cols-[364px_minmax(0,1fr)]">
            {/* ==================== Left Column: Compact Postcard Composer ==================== */}
            <div className="pt-2 lg:min-h-0 lg:overflow-y-auto lg:pt-2.5 lg:pr-1 [@media(max-height:480px)]:pt-1.5 [@media(max-height:480px)_and_(min-width:640px)]:min-h-0 [@media(max-height:480px)_and_(min-width:640px)]:overflow-y-auto [@media(max-height:480px)_and_(min-width:640px)]:pr-1">
              <form
                onSubmit={handleSubmit}
                className="relative border-[3px] p-3 [@media(max-height:480px)]:p-2"
                style={{
                  backgroundColor: activePaper.cardBg,
                  borderColor: '#2a170b',
                  boxShadow: `inset 0 0 0 2px ${activePaper.cardBorder}, 4px 4px 0 rgba(42, 23, 11, 0.45)`,
                }}
              >
                {/* Square Pixel Brass Corner Tacks on Composer */}
                <span
                  className="pointer-events-none absolute -top-2 left-4 h-3 w-3 border-2 border-[#2a170b] bg-[#f59e0b]"
                  style={{ boxShadow: '0 2px 0 rgba(42, 23, 11, 0.45)' }}
                />
                <span
                  className="pointer-events-none absolute -top-2 right-4 h-3 w-3 border-2 border-[#2a170b] bg-[#f59e0b]"
                  style={{ boxShadow: '0 2px 0 rgba(42, 23, 11, 0.45)' }}
                />

                {/* Composer Identity & Stamp Preview Row */}
                <div
                  className="mb-2.5 flex items-center justify-between gap-2 border-b-2 border-dashed pb-2 [@media(max-height:480px)]:mb-1.5 [@media(max-height:480px)]:pb-1.5"
                  style={{ borderColor: activePaper.headerBorder }}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center border-2"
                      style={{
                        backgroundColor: activePaper.stampBg,
                        borderColor: activePaper.stampBorder,
                      }}
                      title={`当前角色：${speciesLabel}`}
                    >
                      <PixelUiIcon name={speciesIcon} size={18} />
                    </span>

                    <div className="min-w-0 flex-1">
                      <label
                        htmlFor="guestbook-nickname"
                        className="block text-[10px] font-black leading-tight"
                        style={{ color: activePaper.subTextColor }}
                      >
                        寄件访客
                      </label>
                      <input
                        id="guestbook-nickname"
                        type="text"
                        value={nickname}
                        maxLength={24}
                        onChange={(e) => setNickname(e.target.value)}
                        onKeyDown={handleNicknameKeyDown}
                        placeholder="你的昵称"
                        className="mt-0.5 w-full min-w-0 border-2 border-[#2a170b] bg-white/95 px-2 py-0.5 text-xs font-extrabold focus-visible:outline-2 focus-visible:outline-[#f59e0b] focus:border-[#b47822] focus:bg-white"
                        style={{
                          color: activePaper.textColor,
                        }}
                      />
                    </div>
                  </div>

                  {/* Perforated Postage Stamp Preview */}
                  <div
                    className="flex h-10 w-10 shrink-0 flex-col items-center justify-center border-2 border-dashed [@media(max-height:480px)]:h-8 [@media(max-height:480px)]:w-8"
                    style={{
                      backgroundColor: activePaper.stampBg,
                      borderColor: activePaper.stampBorder,
                    }}
                    title={`邮票贴纸：${activeSticker.label}`}
                  >
                    <PixelUiIcon name={activeSticker.icon} size={17} />
                    <span
                      className="mt-0.5 text-[10px] font-extrabold tracking-tight leading-none"
                      style={{ color: activePaper.subTextColor }}
                    >
                      POST
                    </span>
                  </div>
                </div>

                {/* Character Species + Equipped Passport Title Tag Badges */}
                <div className="mb-2.5 flex flex-wrap items-center gap-1.5 [@media(max-height:480px)]:hidden">
                  <span
                    className="inline-flex max-w-full items-center gap-1 truncate border px-1.5 py-0.5 text-[10px] font-black"
                    style={{
                      backgroundColor: activePaper.stampBg,
                      borderColor: activePaper.stampBorder,
                      color: activePaper.subTextColor,
                    }}
                  >
                    <span>◆</span>
                    <span className="truncate">{speciesLabel}</span>
                  </span>
                  <span
                    className="inline-flex max-w-full items-center gap-1 truncate border-2 px-1.5 py-0.5 text-[10px] font-black"
                    style={{
                      backgroundColor: equippedTitle.bg,
                      color: equippedTitle.color,
                      borderColor: equippedTitle.color,
                    }}
                    title={`来自${EDITION.isPureGame ? '全镇' : '全站'}冒险者护照的当前佩戴称号`}
                  >
                    <PixelUiIcon name={equippedTitleIcon} size={11} />
                    <span className="truncate">{equippedTitle.name}</span>
                  </span>
                </div>

                {/* 4 Pastel Paper Theme Options + 6 Mood Stickers (2-col on short landscape) */}
                <div className="[@media(max-height:480px)]:mb-1.5 [@media(max-height:480px)_and_(min-width:640px)]:grid [@media(max-height:480px)_and_(min-width:640px)]:grid-cols-2 [@media(max-height:480px)_and_(min-width:640px)]:gap-1.5">
                  <div className="mb-2 [@media(max-height:480px)_and_(min-width:640px)]:mb-0">
                    <div className="mb-1 flex items-center justify-between text-[10px] font-black">
                      <span style={{ color: activePaper.subTextColor }}>选择信纸</span>
                      <span style={{ color: activePaper.textColor }}>✦ {activePaper.label}</span>
                    </div>
                    <div className="grid grid-cols-4 gap-1 [@media(max-height:480px)]:gap-0.5">
                      {PAPER_THEMES.map((paper) => {
                        const selected = paper.id === cardColor;
                        return (
                          <button
                            key={paper.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => {
                              soundEngine.playClick();
                              setCardColor(paper.id);
                            }}
                            className={`flex cursor-pointer items-center justify-center gap-1 border-2 px-1.5 py-1 text-[11px] font-black transition-transform active:translate-y-0.5 [@media(max-height:480px)]:px-0.5 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10px] ${
                              selected ? '-translate-y-0.5' : 'opacity-85 hover:opacity-100'
                            }`}
                            style={{
                              backgroundColor: paper.swatch,
                              borderColor: selected ? '#2a170b' : paper.cardBorder,
                              color: paper.textColor,
                              boxShadow: selected ? '0 2px 0 #2a170b' : 'none',
                            }}
                          >
                            <span
                              className="inline-block h-2 w-2 shrink-0 border [@media(max-height:480px)]:hidden"
                              style={{
                                backgroundColor: paper.headerBorder,
                                borderColor: '#2a170b',
                              }}
                            />
                            <span>{paper.shortLabel}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 6 Crisp Pixel Mood Stickers */}
                  <div className="mb-2.5 [@media(max-height:480px)_and_(min-width:640px)]:mb-0">
                    <div className="mb-1 flex items-center justify-between text-[10px] font-black">
                      <span style={{ color: activePaper.subTextColor }}>邮票贴纸</span>
                      <span style={{ color: activePaper.textColor }}>
                        {activeSticker.glyph} {activeSticker.label}
                      </span>
                    </div>
                    <div className="grid grid-cols-6 gap-1 [@media(max-height:480px)]:gap-0.5">
                      {MOOD_STICKERS.map((st) => {
                        const selected = st.id === moodStickerId;
                        return (
                          <button
                            key={st.id}
                            type="button"
                            title={st.label}
                            aria-label={`选择贴纸：${st.label}`}
                            aria-pressed={selected}
                            onClick={() => {
                              soundEngine.playClick();
                              setMoodStickerId(st.id);
                            }}
                            className={`flex h-7 cursor-pointer items-center justify-center border-2 transition-transform active:translate-y-0.5 [@media(max-height:480px)]:h-6 ${
                              selected ? '-translate-y-0.5' : 'bg-white/75 hover:bg-white'
                            }`}
                            style={{
                              backgroundColor: selected ? activePaper.stampBg : undefined,
                              borderColor: selected ? '#2a170b' : activePaper.stampBorder,
                              boxShadow: selected ? '0 2px 0 #2a170b' : 'none',
                            }}
                          >
                            <PixelUiIcon name={st.icon} size={15} />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Postcard Message Textarea */}
                <div className="relative">
                  <textarea
                    ref={messageTextareaRef}
                    aria-label="明信片留言内容"
                    value={message}
                    maxLength={220}
                    rows={4}
                    onChange={(e) => {
                      setMessage(e.target.value);
                      if (submitError) setSubmitError('');
                    }}
                    onKeyDown={handleTextareaKeyDown}
                    placeholder={
                      isTouchOrNarrow
                        ? '写下你的来访感言、心情小记、钓鱼战绩或好友码～'
                        : '写下你的来访感言、心情小记、钓鱼战绩或好友码～（Ctrl+Enter 快捷钉上墙）'
                    }
                    className="w-full resize-none border-2 border-[#2a170b] bg-white/90 px-2.5 py-1.5 text-[13px] leading-6 focus-visible:outline-2 focus-visible:outline-[#f59e0b] focus:border-[#b47822] focus:bg-white [@media(max-height:480px)]:h-[52px] [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:text-xs [@media(max-height:480px)]:leading-5"
                    style={{
                      color: activePaper.textColor,
                      backgroundImage: `repeating-linear-gradient(transparent, transparent 23px, ${activePaper.ruleColor} 24px)`,
                    }}
                  />
                </div>

                {/* Error + Submit Footer */}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 [@media(max-height:480px)]:mt-1.5">
                  <span
                    className={`font-mono text-[11px] font-black tabular-nums ${
                      charCount > 200 ? 'text-rose-700' : ''
                    }`}
                    style={charCount <= 200 ? { color: activePaper.subTextColor } : undefined}
                  >
                    {charCount} / 220 字
                  </span>

                  <button
                    type="submit"
                    disabled={submitting || message.trim().length < 2}
                    className="px-btn px-btn-accent !min-h-[30px] !px-3.5 !py-1 text-xs disabled:cursor-not-allowed disabled:opacity-55"
                  >
                    {submitting ? (
                      <>
                        <PixelUiIcon name="clock" size={13} className="animate-pulse" />
                        <span>正在钉上墙...</span>
                      </>
                    ) : (
                      <>
                        <PixelUiIcon name="mail" size={13} />
                        <span>钉上明信片墙</span>
                      </>
                    )}
                  </button>
                </div>

                {submitError && (
                  <div className="mt-2 flex items-center gap-1 border-2 border-[#991b1b] bg-rose-100 px-2 py-1 text-[11px] font-bold text-rose-800">
                    <PixelUiIcon name="warning" size={13} />
                    <span>{submitError}</span>
                  </div>
                )}
              </form>
            </div>

            {/* ==================== Right Column: Filter Tag Badges + Postcard Wall ==================== */}
            <div className="flex min-h-0 flex-col">
              {/* Filter & Sort Tag Bar */}
              <div className="mb-2.5 flex shrink-0 flex-wrap items-center justify-between gap-1.5 [@media(max-height:480px)]:mb-1.5">
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    aria-pressed={colorFilter === 'all'}
                    onClick={() => {
                      soundEngine.playClick();
                      setColorFilter('all');
                    }}
                    className={`inline-flex cursor-pointer items-center gap-1 border-2 px-2 py-0.5 text-[11px] font-black transition-transform active:translate-y-0.5 ${
                      colorFilter === 'all'
                        ? 'border-[#2a170b] bg-[#462410] text-[#fde59c]'
                        : 'border-[#5c361a] bg-[#f8e7c2] text-[#451a03] hover:bg-[#fffbeb]'
                    }`}
                  >
                    <span>★ 全部</span>
                    <span className="font-mono text-[10px] tabular-nums opacity-85">{entries.length}</span>
                  </button>

                  {PAPER_THEMES.map((paper) => {
                    const active = colorFilter === paper.id;
                    const count = colorCounts[paper.id];
                    return (
                      <button
                        key={paper.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          soundEngine.playClick();
                          setColorFilter(active ? 'all' : paper.id);
                        }}
                        className={`inline-flex cursor-pointer items-center gap-1 border-2 px-1.5 py-0.5 text-[11px] font-black transition-transform active:translate-y-0.5 ${
                          active ? '-translate-y-0.5' : 'opacity-90 hover:opacity-100'
                        }`}
                        style={{
                          backgroundColor: paper.swatch,
                          borderColor: active ? '#2a170b' : paper.cardBorder,
                          color: paper.textColor,
                          boxShadow: active ? '0 2px 0 #2a170b' : 'none',
                        }}
                      >
                        <span
                          className="inline-block h-2 w-2 border"
                          style={{
                            backgroundColor: paper.headerBorder,
                            borderColor: '#2a170b',
                          }}
                        />
                        <span>{paper.shortLabel}</span>
                        <span className="font-mono text-[10px] tabular-nums opacity-80">{count}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Sort Toggle Pills */}
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    aria-pressed={sortMode === 'latest'}
                    onClick={() => {
                      soundEngine.playClick();
                      setSortMode('latest');
                    }}
                    className={`inline-flex cursor-pointer items-center gap-1 border-2 px-2 py-0.5 text-[10px] font-black ${
                      sortMode === 'latest'
                        ? 'border-[#2a170b] bg-[#fae094] text-[#381e0c]'
                        : 'border-[#5c361a] bg-[#f6e4bc]/85 text-[#5c3010] hover:bg-[#fffbeb]'
                    }`}
                  >
                    <PixelUiIcon name="clock" size={11} />
                    <span>最新</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={sortMode === 'likes'}
                    onClick={() => {
                      soundEngine.playClick();
                      setSortMode('likes');
                    }}
                    className={`inline-flex cursor-pointer items-center gap-1 border-2 px-2 py-0.5 text-[10px] font-black ${
                      sortMode === 'likes'
                        ? 'border-[#2a170b] bg-[#ffe4e6] text-[#9f1239]'
                        : 'border-[#5c361a] bg-[#f6e4bc]/85 text-[#5c3010] hover:bg-[#fffbeb]'
                    }`}
                  >
                    <PixelUiIcon name="heart" size={11} />
                    <span>最热</span>
                  </button>
                </div>
              </div>

              {/* Scrollable Postcard Gallery */}
              <div className="min-h-0 flex-1 pt-3.5 lg:overflow-y-auto lg:pr-2 [@media(max-height:480px)]:pt-2 [@media(max-height:480px)_and_(min-width:640px)]:overflow-y-auto [@media(max-height:480px)_and_(min-width:640px)]:pr-1.5">
                {loading && entries.length === 0 ? (
                  <div className="px-card flex flex-col items-center justify-center py-10 text-[var(--px-muted)]">
                    <PixelUiIcon name="clock" size={24} className="mb-2 animate-pulse" />
                    <p className="text-xs font-bold">正在擦拭软木墙、整理访客明信片...</p>
                  </div>
                ) : loadError ? (
                  <div className="px-card flex flex-col items-center justify-center border-[#991b1b] bg-[#fef2f2] p-5 text-center text-[#991b1b]">
                    <p className="mb-3 inline-flex items-center gap-1.5 text-xs font-bold">
                      <PixelUiIcon name="warning" size={15} />
                      <span>{loadError}</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => void fetchEntries()}
                      className="px-btn"
                    >
                      <PixelUiIcon name="backup" size={13} />
                      <span>重新加载明信片墙</span>
                    </button>
                  </div>
                ) : entries.length === 0 ? (
                  <div className="px-card flex flex-col items-center justify-center py-10 text-center text-[var(--px-muted)]">
                    <PixelUiIcon name="mail" size={26} className="mb-2" />
                    <p className="text-xs font-bold">软木墙还是空空的，来钉上第一张像素明信片吧！</p>
                  </div>
                ) : displayedEntries.length === 0 ? (
                  <div className="px-card flex flex-col items-center justify-center gap-2 py-8 text-center text-[var(--px-muted)]">
                    <PixelUiIcon name="sparkle" size={22} />
                    <p className="text-xs font-bold">该信纸色系暂时还没有访客明信片～</p>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setColorFilter('all');
                      }}
                      className="px-btn text-xs"
                    >
                      <span>查看全部 {entries.length} 张明信片</span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 pb-1 sm:grid-cols-2 group-data-[px-fullscreen=true]/modal:gap-3.5 group-data-[px-fullscreen=true]/modal:xl:grid-cols-3">
                    {displayedEntries.map((entry) => {
                      const paper = PAPER_THEME_MAP[entry.card_color] || PAPER_THEME_MAP.cream;
                      const pin = PIN_STYLES[entry.id % PIN_STYLES.length];
                      const isLiked = likedIds.has(entry.id);
                      const isLiking = likingIds.has(entry.id);
                      const isFresh = justPinnedId === entry.id;
                      const entrySticker = resolveMoodSticker(entry.mood_sticker);
                      const entrySpeciesIcon = resolveEntrySpeciesIcon(entry);
                      const cleanTitle = stripOsEmojis(entry.title_badge || '');
                      const titleIcon = resolveTitleIcon(cleanTitle);

                      return (
                        <article
                          key={entry.id}
                          className={`group relative flex min-w-0 flex-col justify-between border-[3px] p-3 pt-3.5 transition-transform duration-150 hover:rotate-0 hover:-translate-y-0.5 ${pin.tilt}`}
                          style={{
                            backgroundColor: paper.cardBg,
                            borderColor: '#2a170b',
                            boxShadow: `inset 0 0 0 2px ${paper.cardBorder}, 3px 3px 0 rgba(42, 23, 11, 0.45)`,
                          }}
                        >
                          {/* Playful Square Pixel Pushpin */}
                          <div
                            className={`pointer-events-none absolute -top-2 ${pin.pos} flex flex-col items-center`}
                          >
                            <span
                              className="relative block h-3 w-3 border-2"
                              style={{
                                backgroundColor: pin.head,
                                borderColor: '#2a170b',
                                boxShadow: '0 2px 0 rgba(40, 20, 6, 0.45)',
                              }}
                            >
                              <span
                                className="absolute left-0.5 top-0.5 h-1 w-1"
                                style={{ backgroundColor: pin.highlight }}
                              />
                            </span>
                          </div>

                          {/* Freshly Pinned Ribbon */}
                          {isFresh && (
                            <span className="px-badge absolute -top-2 right-1 border-[#2a170b] bg-[#fde047] text-[10px] text-[#3b210e]">
                              <PixelUiIcon name="sparkle" size={10} />
                              <span>刚钉上！</span>
                            </span>
                          )}

                          {/* Top Identity + Perforated Stamp */}
                          <div>
                            <div
                              className="mb-2 flex items-start justify-between gap-2 border-b-2 border-dashed pb-1.5"
                              style={{ borderColor: paper.headerBorder }}
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <span
                                  className="flex h-8 w-8 shrink-0 items-center justify-center border-2"
                                  style={{
                                    backgroundColor: paper.stampBg,
                                    borderColor: paper.stampBorder,
                                  }}
                                >
                                  <PixelUiIcon name={entrySpeciesIcon} size={17} />
                                </span>
                                <div className="min-w-0">
                                  <div
                                    className="truncate text-[13px] font-black leading-tight"
                                    style={{ color: paper.textColor }}
                                  >
                                    {entry.nickname}
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-1">
                                    {cleanTitle ? (
                                      <span
                                        className="inline-flex max-w-full items-center gap-1 truncate border px-1.5 py-0.5 text-[10px] font-black leading-none"
                                        style={{
                                          backgroundColor: paper.stampBg,
                                          borderColor: paper.stampBorder,
                                          color: paper.subTextColor,
                                        }}
                                      >
                                        <PixelUiIcon name={titleIcon} size={10} />
                                        <span className="truncate">{cleanTitle}</span>
                                      </span>
                                    ) : (
                                      <span
                                        className="inline-flex items-center gap-1 border px-1.5 py-0.5 text-[10px] font-bold leading-none"
                                        style={{
                                          backgroundColor: paper.stampBg,
                                          borderColor: paper.stampBorder,
                                          color: paper.subTextColor,
                                        }}
                                      >
                                        <span>◆ 小镇访客</span>
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Corner Mood Postage Stamp */}
                              <div
                                className="flex h-9 min-w-[2.25rem] w-auto max-w-[3.75rem] shrink-0 flex-col items-center justify-center overflow-hidden border-2 border-dashed px-1"
                                style={{
                                  backgroundColor: paper.stampBg,
                                  borderColor: paper.stampBorder,
                                }}
                                title={entrySticker.label}
                              >
                                <PixelUiIcon name={entrySticker.icon} size={15} />
                                <span
                                  className="mt-0.5 max-w-full truncate font-mono text-[10px] font-extrabold tracking-tight tabular-nums leading-none"
                                  style={{ color: paper.subTextColor }}
                                >
                                  {entry.id > 9999 ? `#${String(entry.id).slice(-4)}` : `#${entry.id}`}
                                </span>
                              </div>
                            </div>

                            {/* Postcard Ruled Message Body */}
                            <p
                              className="min-h-[54px] whitespace-pre-wrap break-words px-0.5 text-[13px] leading-6 font-medium"
                              style={{
                                color: paper.textColor,
                                backgroundImage: `repeating-linear-gradient(transparent, transparent 23px, ${paper.ruleColor} 24px)`,
                              }}
                            >
                              {entry.message}
                            </p>
                          </div>

                          {/* Footer: Timestamp + Paper Badge + Interactive Like Button */}
                          <div
                            className="mt-2 flex items-center justify-between gap-2 border-t pt-1.5 text-xs"
                            style={{ borderColor: paper.ruleColor }}
                          >
                            <span
                              className="inline-flex min-w-0 items-center gap-1 truncate font-mono text-[10px] font-semibold tabular-nums"
                              style={{ color: paper.subTextColor }}
                            >
                              <PixelUiIcon name="clock" size={11} />
                              <span className="truncate">{entry.created_at}</span>
                            </span>

                            <button
                              type="button"
                              onClick={() => void handleLike(entry.id)}
                              disabled={isLiked || isLiking}
                              title={isLiked ? '你已经给这张明信片点过赞啦' : '给这张明信片点赞'}
                              className={`inline-flex shrink-0 cursor-pointer items-center gap-1 border-2 px-2 py-0.5 text-[11px] font-extrabold transition-transform ${
                                isLiked
                                  ? 'cursor-default border-[#2a170b] bg-[#ffe4e6] text-[#be123c]'
                                  : 'border-[#2a170b] bg-white/95 text-[#be123c] hover:bg-[#fff1f2] active:translate-y-0.5'
                              }`}
                              style={{
                                boxShadow: isLiked ? 'none' : '0 2px 0 #2a170b',
                              }}
                            >
                              <PixelUiIcon
                                name="heart"
                                size={12}
                                className={isLiked ? '' : 'opacity-75'}
                              />
                              <span>{isLiked ? '已赞' : '点赞'}</span>
                              <span className="font-mono tabular-nums">{entry.likes}</span>
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
