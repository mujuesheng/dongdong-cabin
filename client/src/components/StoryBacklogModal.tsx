import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDownToLine, ArrowUpToLine, LocateFixed, Search, Star, X } from 'lucide-react';
import {
  PixelPortrait,
  resolveCastPortraitId,
  resolvePortraitId,
  type PortraitExpression,
} from './PixelPortrait';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
import { soundEngine } from '../lib/sound';

export type StoryBacklogTag = 'dialogue' | 'choice' | 'system' | 'clue';

export interface StoryBacklogEntry {
  readonly id: string;
  readonly speaker: string;
  readonly speakerId?: string;
  readonly text: string;
  readonly chapter?: string;
  readonly tag?: StoryBacklogTag;
  readonly expression?: PortraitExpression;
}

export interface StoryBacklogInput {
  speaker?: string | null;
  speakerId?: string | null;
  text?: string | null;
  chapter?: string | null;
  tag?: StoryBacklogTag;
  expression?: PortraitExpression;
}

const OS_EMOJI_RE = /[\p{Extended_Pictographic}\uFE0E\uFE0F\u200D]/gu;

function cleanLabel(raw?: string | null): string {
  if (!raw) return '';
  return raw.replace(OS_EMOJI_RE, '').replace(/\s+/g, ' ').trim();
}

function cleanDialogueText(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .replace(OS_EMOJI_RE, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function escapeRegExp(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderHighlightedText(
  text: string,
  rawQuery: string,
  isWarm: boolean,
): React.ReactNode {
  const q = rawQuery.trim();
  if (!q) return text;
  const re = new RegExp(`(${escapeRegExp(q)})`, 'gi');
  const parts = text.split(re);
  if (parts.length <= 1) return text;
  const markCls = isWarm
    ? 'bg-[#fde047] px-0.5 font-black text-[#2a170b]'
    : 'bg-amber-400/90 px-0.5 font-black text-[#0c1322]';

  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <mark key={i} className={markCls}>
        {part}
      </mark>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    ),
  );
}

/**
 * Reusable dialogue & choice history hook for all Mystery Instances and Story Theater.
 * Automatically deduplicates consecutive identical entries and caps memory cleanly.
 */
export function useStoryBacklog(maxEntries = 240) {
  const [entries, setEntries] = useState<StoryBacklogEntry[]>([]);
  const seqRef = useRef(0);
  const lastSigRef = useRef('');

  const pushEntry = useCallback(
    (input: StoryBacklogInput) => {
      const text = cleanDialogueText(input.text);
      if (!text) return;
      const speaker = cleanLabel(input.speaker) || '旁白';
      const chapter = cleanLabel(input.chapter) || undefined;
      const tag: StoryBacklogTag = input.tag ?? 'dialogue';
      const sig = `${tag}|${speaker}|${text}`;
      if (sig === lastSigRef.current) return;
      lastSigRef.current = sig;

      seqRef.current += 1;
      const nextItem: StoryBacklogEntry = {
        id: `backlog_${seqRef.current}`,
        speaker,
        speakerId: input.speakerId ?? undefined,
        text,
        chapter,
        tag,
        expression: input.expression,
      };
      setEntries((prev) => {
        if (prev.length > 0) {
          const tail = prev[prev.length - 1];
          if (
            tail.speaker === nextItem.speaker &&
            tail.text === nextItem.text &&
            tail.tag === nextItem.tag
          ) {
            return prev;
          }
        }
        const combined = [...prev, nextItem];
        return combined.length > maxEntries
          ? combined.slice(combined.length - maxEntries)
          : combined;
      });
    },
    [maxEntries],
  );

  const clearEntries = useCallback(() => {
    lastSigRef.current = '';
    setEntries([]);
  }, []);

  return {
    entries,
    count: entries.length,
    pushEntry,
    clearEntries,
  };
}

export interface StoryBacklogTriggerButtonProps {
  count: number;
  onClick: () => void;
  variant?: 'mystery' | 'warm' | 'compact';
  className?: string;
}

export const StoryBacklogTriggerButton: React.FC<StoryBacklogTriggerButtonProps> = ({
  count,
  onClick,
  variant = 'mystery',
  className = '',
}) => {
  const baseTone =
    variant === 'warm'
      ? 'border-2 border-[#7c4a1d] bg-[#fff4d4] text-[#451a03] hover:bg-[#fde68a]'
      : 'border border-amber-400/55 bg-[#121926]/90 text-amber-100 hover:bg-amber-950/65 hover:border-amber-300';

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        soundEngine.playClick();
        onClick();
      }}
      title="查看已阅读的剧情对话回放（快捷键 L）"
      className={`inline-flex shrink-0 items-center gap-1 px-2 py-1 text-[11px] font-black transition active:translate-y-[1px] ${baseTone} ${className}`}
    >
      <PixelUiIcon name="book" size={12} />
      <span>{variant === 'compact' ? '回放' : '剧情回放'}</span>
      {count > 0 && (
        <span
          className={`px-1 text-[11px] font-mono tabular-nums ${
            variant === 'warm'
              ? 'bg-[#7c4a1d]/15 text-[#7c2d12]'
              : 'bg-amber-400/20 text-amber-200'
          }`}
        >
          {count}
        </span>
      )}
    </button>
  );
};

export interface StoryBacklogModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  entries: readonly StoryBacklogEntry[];
  theme?: 'mystery' | 'warm';
}

const STORY_BOOKMARKS_STORAGE_KEY = 'dongdong_story_bookmarks_v1';
const MAX_STORED_BOOKMARKS = 500;

function hashBookmarkPayload(raw: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < raw.length; i += 1) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

function buildStoryBookmarkKey(
  scopeTitle: string,
  speaker: string,
  chapter: string | undefined,
  text: string,
): string {
  const scopeHash = hashBookmarkPayload(scopeTitle || 'story');
  const lineHash = hashBookmarkPayload(`${speaker}\0${chapter ?? ''}\0${text}`);
  return `${scopeHash}_${lineHash}_${text.length}`;
}

function loadStoryBookmarks(): Set<string> {
  if (typeof window === 'undefined') {
    return new Set();
  }
  try {
    const storage = window.localStorage;
    if (!storage) return new Set();
    const raw = storage.getItem(STORY_BOOKMARKS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    const list = Array.isArray(parsed)
      ? parsed
      : parsed &&
          typeof parsed === 'object' &&
          Array.isArray((parsed as { keys?: unknown }).keys)
        ? (parsed as { keys: unknown[] }).keys
        : [];
    const next = new Set<string>();
    for (const item of list) {
      if (typeof item === 'string' && item.trim().length > 0) {
        next.add(item);
      }
    }
    return next;
  } catch {
    return new Set();
  }
}

function saveStoryBookmarks(keys: ReadonlySet<string>): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const storage = window.localStorage;
    if (!storage) return false;
    const arr = Array.from(keys);
    const trimmed =
      arr.length > MAX_STORED_BOOKMARKS
        ? arr.slice(arr.length - MAX_STORED_BOOKMARKS)
        : arr;
    storage.setItem(STORY_BOOKMARKS_STORAGE_KEY, JSON.stringify(trimmed));
    return true;
  } catch {
    return false;
  }
}

type BacklogFilter = 'all' | 'dialogue' | 'events';

interface IndexedBacklogItem {
  readonly entry: StoryBacklogEntry;
  readonly seqNum: number;
  readonly speaker: string;
  readonly chapter?: string;
  readonly text: string;
  readonly bookmarkKey: string;
}

interface SpeakerChipStat {
  readonly speaker: string;
  readonly count: number;
  readonly firstIdx: number;
}

interface ChapterStat {
  readonly chapter: string;
  readonly count: number;
  readonly firstIdx: number;
  readonly firstSeq: number;
}

const TAG_META: Record<
  StoryBacklogTag,
  { label: string; icon: PixelUiIconName; mysteryCls: string; warmCls: string }
> = {
  dialogue: {
    label: '对话',
    icon: 'emote',
    mysteryCls: 'border-sky-400/45 bg-sky-950/70 text-sky-200',
    warmCls: 'border-[#b45309]/45 bg-[#fef3c7] text-[#78350f]',
  },
  choice: {
    label: '抉择',
    icon: 'star',
    mysteryCls: 'border-amber-400/60 bg-amber-950/75 text-amber-200',
    warmCls: 'border-[#d97706] bg-[#fde047]/80 text-[#78350f]',
  },
  clue: {
    label: '线索',
    icon: 'sparkle',
    mysteryCls: 'border-emerald-400/55 bg-emerald-950/75 text-emerald-200',
    warmCls: 'border-[#15803d]/55 bg-[#dcfce7] text-[#14532d]',
  },
  system: {
    label: '事件',
    icon: 'guide',
    mysteryCls: 'border-violet-400/55 bg-violet-950/75 text-violet-200',
    warmCls: 'border-[#7c3aed]/45 bg-[#ede9fe] text-[#4c1d95]',
  },
};

const QUICK_SCROLL_THRESHOLD = 8;
const MAX_SPEAKER_CHIPS = 8;

export const StoryBacklogModal: React.FC<StoryBacklogModalProps> = ({
  open,
  onClose,
  title,
  entries,
  theme = 'mystery',
}) => {
  const [filter, setFilter] = useState<BacklogFilter>('all');
  const [onlyBookmarked, setOnlyBookmarked] = useState<boolean>(false);
  const [selectedChapter, setSelectedChapter] = useState<string>('all');
  const [selectedSpeaker, setSelectedSpeaker] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [bookmarkedKeys, setBookmarkedKeys] = useState<Set<string>>(() =>
    loadStoryBookmarks(),
  );
  const [storageError, setStorageError] = useState<string | null>(null);
  const bookmarkedKeysRef = useRef<Set<string>>(bookmarkedKeys);
  bookmarkedKeysRef.current = bookmarkedKeys;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [scrollPos, setScrollPos] = useState<{ atTop: boolean; atBottom: boolean }>({
    atTop: true,
    atBottom: true,
  });
  const modalRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const chapterAnchorRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const pendingJumpChapterRef = useRef<string | null>(null);
  const prevOpenRef = useRef(false);
  const prevFocusedRef = useRef<HTMLElement | null>(null);
  const restoreFocusRafRef = useRef<number | null>(null);

  const safeTitle = cleanLabel(title) || '剧情';
  const modalHeading = safeTitle.includes('回放') ? safeTitle : `${safeTitle} · 剧情回放`;

  // Play crisp paper page-turn SFX, re-sync persisted bookmarks, and manage focus restoration
  useEffect(() => {
    if (restoreFocusRafRef.current !== null) {
      window.cancelAnimationFrame(restoreFocusRafRef.current);
      restoreFocusRafRef.current = null;
    }
    if (!open) {
      backdropDownRef.current = false;
      setStorageError(null);
      if (prevOpenRef.current) {
        const target = prevFocusedRef.current;
        prevFocusedRef.current = null;
        if (target && target.isConnected) {
          restoreFocusRafRef.current = window.requestAnimationFrame(() => {
            restoreFocusRafRef.current = null;
            if (target.isConnected) {
              try {
                target.focus({ preventScroll: true });
              } catch {
                target.focus();
              }
            }
          });
        }
      }
    }
    if (open && !prevOpenRef.current) {
      if (typeof document !== 'undefined') {
        const active = document.activeElement;
        prevFocusedRef.current = active instanceof HTMLElement ? active : null;
      }
      soundEngine.playPageTurn();
      setBookmarkedKeys(loadStoryBookmarks());
    }
    prevOpenRef.current = open;
  }, [open]);

  // Restore focus safely if the component unmounts while open
  useEffect(() => {
    return () => {
      if (restoreFocusRafRef.current !== null) {
        window.cancelAnimationFrame(restoreFocusRafRef.current);
        restoreFocusRafRef.current = null;
      }
      const wasOpen = prevOpenRef.current;
      prevOpenRef.current = false;
      const target = prevFocusedRef.current;
      prevFocusedRef.current = null;
      if (wasOpen && target && target.isConnected) {
        try {
          target.focus({ preventScroll: true });
        } catch {
          target.focus();
        }
      }
    };
  }, []);

  useEffect(() => {
    const onSaveSlotChanged = () => {
      setBookmarkedKeys(loadStoryBookmarks());
      setStorageError(null);
      setFilter('all');
      setOnlyBookmarked(false);
      setSelectedChapter('all');
      setSelectedSpeaker('all');
      setQuery('');
    };
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORY_BOOKMARKS_STORAGE_KEY) {
        setBookmarkedKeys(loadStoryBookmarks());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [open]);

  const normalizedEntries = useMemo<IndexedBacklogItem[]>(
    () =>
      entries.map((entry, idx) => {
        const speaker = cleanLabel(entry.speaker) || '旁白';
        const chapter = cleanLabel(entry.chapter) || undefined;
        const text = cleanDialogueText(entry.text);
        return {
          entry,
          seqNum: idx + 1,
          speaker,
          chapter,
          text,
          bookmarkKey: buildStoryBookmarkKey(safeTitle, speaker, chapter, text),
        };
      }),
    [entries, safeTitle],
  );

  const tabCounts = useMemo(() => {
    let dialogue = 0;
    let events = 0;
    let bookmarked = 0;
    for (const item of normalizedEntries) {
      if (!item.entry.tag || item.entry.tag === 'dialogue') {
        dialogue += 1;
      } else {
        events += 1;
      }
      if (bookmarkedKeys.has(item.bookmarkKey)) {
        bookmarked += 1;
      }
    }
    return { all: normalizedEntries.length, dialogue, events, bookmarked };
  }, [normalizedEntries, bookmarkedKeys]);

  // Auto-derive chronological unique chapters/acts for quick chapter jumping & filtering
  const chapterStats = useMemo<ChapterStat[]>(() => {
    const map = new Map<string, { count: number; firstIdx: number; firstSeq: number }>();
    normalizedEntries.forEach((item, idx) => {
      if (!item.chapter) return;
      const existing = map.get(item.chapter);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(item.chapter, { count: 1, firstIdx: idx, firstSeq: item.seqNum });
      }
    });
    return Array.from(map.entries()).map(([chapter, info]) => ({
      chapter,
      count: info.count,
      firstIdx: info.firstIdx,
      firstSeq: info.firstSeq,
    }));
  }, [normalizedEntries]);

  const activeChapter = useMemo(() => {
    if (selectedChapter === 'all') return 'all';
    return chapterStats.some((c) => c.chapter === selectedChapter) ? selectedChapter : 'all';
  }, [selectedChapter, chapterStats]);

  // Auto-derive unique speaker quick-filter chips ranked by line frequency
  const speakerStats = useMemo<SpeakerChipStat[]>(() => {
    const map = new Map<string, { count: number; firstIdx: number }>();
    normalizedEntries.forEach((item, idx) => {
      const existing = map.get(item.speaker);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(item.speaker, { count: 1, firstIdx: idx });
      }
    });
    return Array.from(map.entries())
      .map(([speaker, info]) => ({ speaker, count: info.count, firstIdx: info.firstIdx }))
      .sort((a, b) => b.count - a.count || a.firstIdx - b.firstIdx);
  }, [normalizedEntries]);

  const activeSpeaker = useMemo(() => {
    if (selectedSpeaker === 'all') return 'all';
    return speakerStats.some((s) => s.speaker === selectedSpeaker) ? selectedSpeaker : 'all';
  }, [selectedSpeaker, speakerStats]);

  const topSpeakerChips = useMemo(() => {
    const top = speakerStats.slice(0, MAX_SPEAKER_CHIPS);
    if (
      activeSpeaker !== 'all' &&
      !top.some((s) => s.speaker === activeSpeaker)
    ) {
      const extra = speakerStats.find((s) => s.speaker === activeSpeaker);
      if (extra) return [...top.slice(0, MAX_SPEAKER_CHIPS - 1), extra];
    }
    return top;
  }, [speakerStats, activeSpeaker]);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return normalizedEntries.filter((item) => {
      const tag = item.entry.tag;
      if (filter === 'dialogue' && tag && tag !== 'dialogue') return false;
      if (filter === 'events' && (!tag || tag === 'dialogue')) return false;
      if (onlyBookmarked && !bookmarkedKeys.has(item.bookmarkKey)) return false;
      if (activeChapter !== 'all' && item.chapter !== activeChapter) return false;
      if (activeSpeaker !== 'all' && item.speaker !== activeSpeaker) return false;
      if (!q) return true;
      return (
        item.speaker.toLowerCase().includes(q) ||
        item.text.toLowerCase().includes(q) ||
        (item.chapter ?? '').toLowerCase().includes(q)
      );
    });
  }, [
    normalizedEntries,
    filter,
    onlyBookmarked,
    bookmarkedKeys,
    activeChapter,
    activeSpeaker,
    query,
  ]);

  const syncScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const atTop = el.scrollTop <= 18;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 18;
    setScrollPos((prev) =>
      prev.atTop === atTop && prev.atBottom === atBottom ? prev : { atTop, atBottom },
    );
  }, []);

  const lastEntryId = entries[entries.length - 1]?.id ?? '';

  // Auto-scroll to the most recent line when opening the backlog or new lines arrive
  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        syncScrollState();
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open, lastEntryId, syncScrollState]);

  // Smoothly scroll to a target chapter anchor when jumping into the full timeline
  useEffect(() => {
    if (!open || !pendingJumpChapterRef.current) return;
    const targetChapter = pendingJumpChapterRef.current;
    pendingJumpChapterRef.current = null;
    const raf = window.requestAnimationFrame(() => {
      const targetEl = chapterAnchorRefs.current.get(targetChapter);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      syncScrollState();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open, activeChapter, filteredEntries.length, syncScrollState]);

  // Keep scroll-pill button states synced whenever filters change list length
  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      syncScrollState();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open, filteredEntries.length, syncScrollState]);

  // Fullscreen-first Escape handling + L hotkey (when not typing in search/select)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.repeat) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      const target = e.target as HTMLElement | null;
      const active = document.activeElement as HTMLElement | null;
      const isEditable = (el: HTMLElement | null) =>
        Boolean(
          el &&
            (el.tagName === 'INPUT' ||
              el.tagName === 'TEXTAREA' ||
              el.tagName === 'SELECT' ||
              el.isContentEditable),
        );
      const inInput = isEditable(target) || isEditable(active);

      if (e.key === 'Escape') {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        if (typeof document !== 'undefined' && document.fullscreenElement) {
          return;
        }
        if (inInput) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          const editable = isEditable(target) ? target : active;
          if (editable instanceof HTMLInputElement && editable.value.length > 0) {
            setQuery('');
          } else {
            editable?.blur();
          }
          soundEngine.playClick();
          return;
        }
        if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          modalRef.current.removeAttribute('data-px-fullscreen');
          const fsBtn =
            modalRef.current.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          fsBtn?.setAttribute('aria-pressed', 'false');
          soundEngine.playClick();
          window.requestAnimationFrame(() => {
            window.dispatchEvent(new Event('resize'));
          });
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        soundEngine.playClick();
        onCloseRef.current();
        return;
      }

      if (
        !inInput &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        (e.key === 'l' || e.key === 'L')
      ) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        soundEngine.playClick();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open]);

  const toggleBookmark = useCallback((bookmarkKey: string) => {
    const prevKeys = bookmarkedKeysRef.current;
    const next = new Set(prevKeys);
    const removing = next.has(bookmarkKey);
    if (removing) {
      next.delete(bookmarkKey);
    } else {
      next.add(bookmarkKey);
    }
    bookmarkedKeysRef.current = next;
    if (!saveStoryBookmarks(next)) {
      bookmarkedKeysRef.current = prevKeys;
      setBookmarkedKeys(prevKeys);
      setStorageError('本地存储空间不足或已被禁用，书签未能保存。');
      soundEngine.playClick();
      return;
    }
    setStorageError(null);
    if (removing) {
      soundEngine.playClick();
    } else {
      soundEngine.playPageTurn();
    }
    setBookmarkedKeys(next);
  }, []);

  const handleSelectChapter = useCallback((chapterVal: string) => {
    soundEngine.playPageTurn();
    setSelectedChapter(chapterVal);
    window.requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }, []);

  const handleJumpChapterInTimeline = useCallback((chapterName: string) => {
    soundEngine.playClick();
    pendingJumpChapterRef.current = chapterName;
    setSelectedChapter('all');
  }, []);

  const scrollToTop = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    soundEngine.playClick();
    el.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const scrollToLatest = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    soundEngine.playClick();
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, []);

  const categoryTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const resetAllFilters = useCallback(() => {
    soundEngine.playPageTurn();
    setFilter('all');
    setOnlyBookmarked(false);
    setSelectedChapter('all');
    setSelectedSpeaker('all');
    setQuery('');
  }, []);

  if (!open) return null;

  const isWarm = theme === 'warm';
  const trimmedQuery = query.trim();
  const hasActiveFilter =
    filter !== 'all' ||
    onlyBookmarked ||
    activeChapter !== 'all' ||
    activeSpeaker !== 'all' ||
    trimmedQuery.length > 0;
  const showQuickScroll = filteredEntries.length > QUICK_SCROLL_THRESHOLD;
  chapterAnchorRefs.current.clear();

  const content = (
    <div
      data-px-theme={isWarm ? 'cabin' : 'mystery'}
      className="pixel-ui-scope safe-modal-pad pointer-events-auto fixed inset-0 z-[75] flex items-center justify-center bg-black/75"
      onMouseDown={(e) => {
        backdropDownRef.current =
          e.target === e.currentTarget &&
          e.button === 0 &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const startedOnBackdrop = backdropDownRef.current;
        backdropDownRef.current = false;
        if (
          startedOnBackdrop &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true'
        ) {
          e.stopPropagation();
          soundEngine.playClick();
          onClose();
        }
      }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label={modalHeading}
        onClick={(e) => e.stopPropagation()}
        className="px-modal h-[min(94%,720px)] max-h-[96%] w-full max-w-3xl [@media(max-height:460px)]:h-[96%]"
      >
        {/* Compact Single-Line Pixel Header (zero <p> subtitles, auto-compatible with fullscreen enhancer) */}
        <div className="px-modal-head flex-nowrap gap-2 px-3 py-1.5 sm:px-4 [@media(max-height:460px)]:!px-2.5 [@media(max-height:460px)]:!py-1">
          <div className="flex min-w-0 items-center gap-2 [@media(max-height:460px)]:gap-1.5">
            <div
              className={`flex h-7 w-7 shrink-0 items-center justify-center border-2 [@media(max-height:460px)]:h-6 [@media(max-height:460px)]:w-6 ${
                isWarm
                  ? 'border-[#3d2210] bg-[#fde68a]'
                  : 'border-amber-400/65 bg-amber-950/75'
              }`}
            >
              <PixelUiIcon name="book" size={15} />
            </div>
            <h2 className="truncate text-sm font-black tracking-wide sm:text-base [@media(max-height:460px)]:text-xs">
              {modalHeading}
            </h2>
            <span className="px-badge shrink-0 text-[11px] font-black tabular-nums [@media(max-height:460px)]:text-[10px]">
              {entries.length} 条
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span
              className={`hidden border px-1.5 py-0.5 font-mono text-[11px] font-bold sm:inline-flex ${
                isWarm
                  ? 'border-[#b87c47]/70 bg-[#3e210e]/70 text-[#fde59c]'
                  : 'border-amber-400/40 bg-[#120d21]/80 text-amber-200/85'
              }`}
            >
              L / ESC
            </span>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              aria-label="关闭剧情回放"
              className="px-close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Category Filter + Search Bar + Speaker Quick-Filter Chips */}
        <div className="editorial-surface shrink-0 border-b border-[#d4c3a3] bg-[#F1EADC] px-3 py-2 text-[#1F1B16] sm:px-4 [@media(max-height:460px)]:px-2.5 [@media(max-height:460px)]:py-1 [[data-px-fullscreen=true]_&]:px-6 [[data-px-fullscreen=true]_&]:py-2.5">
          <div className="space-y-1.5 [@media(max-height:460px)]:space-y-1 [[data-px-fullscreen=true]_&]:mx-auto [[data-px-fullscreen=true]_&]:max-w-5xl">
            {/* Row 1: Category Tabs + Bookmark Toggle + Live Match Counter + Search Input */}
            <div className="flex flex-wrap items-center justify-between gap-2 [@media(max-height:460px)]:gap-1">
              <div className="flex flex-wrap items-center gap-1.5 [@media(max-height:460px)]:gap-1">
                <div
                  role="tablist"
                  aria-label="剧情回放分类筛选"
                  className="flex flex-wrap items-center gap-1.5 [@media(max-height:460px)]:gap-1"
                >
                  {(
                    [
                      { id: 'all', label: '全部', count: tabCounts.all },
                      { id: 'dialogue', label: '角色对话', count: tabCounts.dialogue },
                      { id: 'events', label: '抉择与线索', count: tabCounts.events },
                    ] as const
                  ).map((tab, idx, arr) => {
                    const active = filter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        ref={(el) => {
                          categoryTabRefs.current[idx] = el;
                        }}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        data-active={active ? 'true' : undefined}
                        tabIndex={active ? 0 : -1}
                        onKeyDown={(e) => {
                          if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing || e.keyCode === 229) return;
                          let nextIdx: number | null = null;
                          if (e.key === 'ArrowRight') {
                            nextIdx = (idx + 1) % arr.length;
                          } else if (e.key === 'ArrowLeft') {
                            nextIdx = (idx - 1 + arr.length) % arr.length;
                          } else if (e.key === 'Home') {
                            nextIdx = 0;
                          } else if (e.key === 'End') {
                            nextIdx = arr.length - 1;
                          }
                          if (nextIdx !== null) {
                            e.preventDefault();
                            soundEngine.playPageTurn();
                            setFilter(arr[nextIdx].id);
                            categoryTabRefs.current[nextIdx]?.focus();
                          }
                        }}
                        onClick={() => {
                          soundEngine.playPageTurn();
                          setFilter(tab.id);
                        }}
                        className="px-tab !px-2 !py-1 !text-[11px] [@media(max-height:460px)]:!px-1.5 [@media(max-height:460px)]:!py-0.5 [@media(max-height:460px)]:!text-[10px]"
                      >
                        <span>{tab.label}</span>
                        <span className="font-mono text-[11px] opacity-80 tabular-nums [@media(max-height:460px)]:text-[10px]">
                          {tab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  aria-pressed={onlyBookmarked}
                  onClick={() => {
                    soundEngine.playPageTurn();
                    setOnlyBookmarked((prev) => !prev);
                  }}
                  title={
                    onlyBookmarked
                      ? '取消仅看已收藏的伏笔与台词'
                      : '只看已收藏的伏笔与台词（自动保存在本地）'
                  }
                  className={`inline-flex items-center gap-1 border px-2 py-1 text-[11px] font-black transition [@media(max-height:460px)]:px-1.5 [@media(max-height:460px)]:py-0.5 [@media(max-height:460px)]:text-[10px] ${
                    onlyBookmarked
                      ? 'border-[#78350f] bg-[#fde047] text-[#1F1B16]'
                      : 'border-[#cbb899] bg-[#FFFDF8] text-[#7c370f] hover:bg-[#f3e6cc]'
                  }`}
                >
                  <Star
                    className={`h-3 w-3 shrink-0 ${
                      onlyBookmarked || tabCounts.bookmarked > 0 ? 'fill-current' : ''
                    }`}
                  />
                  <span>已收藏</span>
                  <span className="font-mono text-[11px] opacity-85 tabular-nums [@media(max-height:460px)]:text-[10px]">
                    ({tabCounts.bookmarked})
                  </span>
                </button>
              </div>

              <div className="flex flex-1 items-center justify-end gap-1.5 sm:flex-initial [@media(max-height:460px)]:gap-1">
                {hasActiveFilter && (
                  <>
                    <span
                      className={`shrink-0 border px-1.5 py-0.5 font-mono text-[11px] font-black tabular-nums [@media(max-height:460px)]:py-0 [@media(max-height:460px)]:text-[10px] ${
                        filteredEntries.length === 0
                          ? 'border-rose-600/60 bg-rose-100 text-rose-800'
                          : 'border-[#b45309]/60 bg-[#fef3c7] text-[#78350f]'
                      }`}
                    >
                      命中 {filteredEntries.length}/{entries.length}
                    </span>
                    {chapterStats.length < 2 && speakerStats.length < 2 && (
                      <button
                        type="button"
                        onClick={resetAllFilters}
                        className="shrink-0 border border-[#b45309]/50 bg-[#FFFDF8] px-1.5 py-0.5 text-[11px] font-black text-[#7c2d12] transition hover:bg-[#fde68a] [@media(max-height:460px)]:py-0 [@media(max-height:460px)]:text-[10px]"
                      >
                        重置
                      </button>
                    )}
                  </>
                )}

                <div className="relative w-full max-w-[235px] [@media(max-height:460px)]:max-w-[165px] [[data-px-fullscreen=true]_&]:max-w-[300px]">
                  <Search className="pointer-events-none absolute top-1/2 left-2 h-3.5 w-3.5 -translate-y-1/2 text-[#7c5c39]" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    aria-label="搜索剧情对话记录"
                    placeholder="搜索角色、台词或章节..."
                    className="w-full border border-[#b4834b] bg-[#FFFDF8] py-1 pr-6 pl-7 text-xs font-semibold text-[#1F1B16] outline-none placeholder:text-[#8c7355] focus:border-[#593318] [@media(max-height:460px)]:py-0.5 [@media(max-height:460px)]:text-[11px]"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setQuery('');
                      }}
                      aria-label="清空搜索关键词"
                      className="absolute top-1/2 right-1.5 flex h-4 w-4 -translate-y-1/2 items-center justify-center text-[#7c4a1d] transition hover:text-[#1F1B16]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Row 2: Chapter Quick-Jump Selector (shown whenever multiple chapters/acts exist) */}
            {chapterStats.length >= 2 && (
              <div className="flex flex-wrap items-center gap-1.5 [@media(max-height:460px)]:flex-nowrap [@media(max-height:460px)]:gap-1">
                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-black text-[#5c4328] [@media(max-height:460px)]:text-[10px]">
                  <PixelUiIcon name="books" size={11} />
                  <span>章节跳转</span>
                </span>
                <select
                  aria-label="按章节或幕次快速跳转筛选"
                  value={activeChapter}
                  onChange={(e) => handleSelectChapter(e.target.value)}
                  className="min-w-0 max-w-[280px] flex-1 border border-[#b4834b] bg-[#FFFDF8] px-2 py-0.5 text-[11px] font-bold text-[#1F1B16] tabular-nums outline-none focus:border-[#593318] sm:flex-initial sm:min-w-[220px] [@media(max-height:460px)]:py-0 [@media(max-height:460px)]:text-[10px] [[data-px-fullscreen=true]_&]:max-w-[380px]"
                >
                  <option value="all" className="bg-[#FFFDF8] text-[#1F1B16]">
                    全部章节（{chapterStats.length} 章 · {entries.length} 条）
                  </option>
                  {chapterStats.map((ch) => (
                    <option
                      key={ch.chapter}
                      value={ch.chapter}
                      className="bg-[#FFFDF8] text-[#1F1B16]"
                    >
                      {ch.chapter}（{ch.count} 条 · #{String(ch.firstSeq).padStart(2, '0')}）
                    </option>
                  ))}
                </select>
                {activeChapter !== 'all' && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleJumpChapterInTimeline(activeChapter)}
                      title={`退出单章筛选，并在完整时间线中直接定位到「${activeChapter}」`}
                      className="inline-flex shrink-0 items-center gap-1 border border-[#b45309]/55 bg-[#fef3c7] px-2 py-0.5 text-[11px] font-black text-[#78350f] transition hover:bg-[#fde68a] [@media(max-height:460px)]:px-1.5 [@media(max-height:460px)]:py-0 [@media(max-height:460px)]:text-[10px]"
                    >
                      <LocateFixed className="h-3 w-3 shrink-0" />
                      <span>全文定位</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectChapter('all')}
                      title="显示全部章节"
                      className="inline-flex shrink-0 items-center gap-0.5 border border-[#cbb899] bg-[#FFFDF8] px-1.5 py-0.5 text-[11px] font-black text-[#4a3520] transition hover:bg-[#f3e6cc] [@media(max-height:460px)]:py-0 [@media(max-height:460px)]:text-[10px]"
                    >
                      <X className="h-3 w-3 shrink-0" />
                      <span>全部章</span>
                    </button>
                  </>
                )}
                {speakerStats.length < 2 && hasActiveFilter && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="ml-auto shrink-0 border border-[#b45309]/50 bg-[#FFFDF8] px-2 py-0.5 text-[11px] font-black text-[#7c2d12] transition hover:bg-[#fde68a] [@media(max-height:460px)]:px-1.5 [@media(max-height:460px)]:py-0 [@media(max-height:460px)]:text-[10px]"
                  >
                    重置筛选
                  </button>
                )}
              </div>
            )}

            {/* Row 3: Speaker Quick-Filter Chips (auto-derived from unique speakers) */}
            {speakerStats.length >= 2 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0 [@media(max-height:460px)]:!flex-nowrap [@media(max-height:460px)]:!overflow-x-auto [@media(max-height:460px)]:gap-1 [@media(max-height:460px)]:!pb-0">
                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-black text-[#5c4328] [@media(max-height:460px)]:text-[10px]">
                  <PixelUiIcon name="emote" size={11} />
                  <span>角色</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setSelectedSpeaker('all');
                  }}
                  className={`shrink-0 border px-2 py-0.5 text-[11px] font-black transition [@media(max-height:460px)]:px-1.5 [@media(max-height:460px)]:py-0 [@media(max-height:460px)]:text-[10px] ${
                    activeSpeaker === 'all'
                      ? 'border-[#593318] bg-[#593318] text-[#FFFDF8]'
                      : 'border-[#cbb899] bg-[#FFFDF8] text-[#4a3520] hover:bg-[#f3e6cc]'
                  }`}
                >
                  全部
                </button>
                {topSpeakerChips.map((chip) => {
                  const active = activeSpeaker === chip.speaker;
                  return (
                    <button
                      key={chip.speaker}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setSelectedSpeaker(active ? 'all' : chip.speaker);
                      }}
                      title={
                        active
                          ? `取消筛选「${chip.speaker}」`
                          : `只看「${chip.speaker}」的 ${chip.count} 条记录`
                      }
                      className={`inline-flex shrink-0 items-center gap-1 border px-2 py-0.5 text-[11px] font-black transition [@media(max-height:460px)]:px-1.5 [@media(max-height:460px)]:py-0 [@media(max-height:460px)]:text-[10px] ${
                        active
                          ? 'border-[#593318] bg-[#e5a93c] text-[#1F1B16]'
                          : 'border-[#cbb899] bg-[#FFFDF8] text-[#4a3520] hover:bg-[#f3e6cc]'
                      }`}
                    >
                      <span className="max-w-[96px] truncate">{chip.speaker}</span>
                      <span className="font-mono text-[11px] opacity-75 tabular-nums [@media(max-height:460px)]:text-[10px]">
                        {chip.count}
                      </span>
                    </button>
                  );
                })}
                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="ml-auto shrink-0 border border-[#b45309]/50 bg-[#FFFDF8] px-2 py-0.5 text-[11px] font-black text-[#7c2d12] transition hover:bg-[#fde68a] [@media(max-height:460px)]:px-1.5 [@media(max-height:460px)]:py-0 [@media(max-height:460px)]:text-[10px]"
                  >
                    重置筛选
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {storageError && (
          <div
            role="alert"
            className="editorial-surface flex shrink-0 items-center justify-between gap-2 border-b border-rose-600/45 bg-rose-100 px-3 py-1.5 text-xs font-bold text-rose-900 sm:px-4"
          >
            <span>{storageError}</span>
            <button
              type="button"
              onClick={() => setStorageError(null)}
              aria-label="关闭存储提示"
              className="shrink-0 p-0.5 text-rose-800 transition hover:text-rose-950"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Scrollable Dialogue Timeline (Editorial Warm-Cream Paper) + Floating Quick-Scroll Pill */}
        <div className="editorial-surface relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#F8F3E8] text-[#1F1B16]">
          <div
            ref={scrollRef}
            onScroll={syncScrollState}
            className={`min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4 [@media(max-height:460px)]:p-2 [[data-px-fullscreen=true]_&]:px-6 [[data-px-fullscreen=true]_&]:py-4 ${
              showQuickScroll ? 'pb-14 [@media(max-height:460px)]:pb-9' : ''
            }`}
          >
            <div className="space-y-2 [@media(max-height:460px)]:space-y-1.5 [[data-px-fullscreen=true]_&]:mx-auto [[data-px-fullscreen=true]_&]:max-w-5xl [[data-px-fullscreen=true]_&]:space-y-2.5">
              {filteredEntries.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 border border-dashed border-[#cbb899] bg-[#FFFDF8]/85 py-12 text-center text-[#5c4328]">
                  <PixelUiIcon name="book" size={22} />
                  <div className="px-4 text-xs font-bold">
                    {entries.length === 0
                      ? '当前尚未触发剧情对话，继续探索后这里会自动记录每一句台词与线索。'
                      : onlyBookmarked && tabCounts.bookmarked === 0
                        ? '当前回放还没有收藏的伏笔台词，点击任意台词右上角「收藏伏笔」即可永久标记。'
                        : '没有匹配的剧情记录，试试清空搜索词、取消书签筛选或切换章节/角色。'}
                  </div>
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="px-btn px-btn-accent mt-1 text-[11px] tabular-nums"
                    >
                      显示全部 {entries.length} 条记录
                    </button>
                  )}
                </div>
              ) : (
                filteredEntries.map((item, visibleIdx) => {
                  const { entry, seqNum, speaker, chapter, text, bookmarkKey } = item;
                  const tag = entry.tag ?? 'dialogue';
                  const tagMeta = TAG_META[tag];
                  const hasHdPortrait =
                    tag === 'dialogue' &&
                    Boolean(
                      resolvePortraitId(entry.speakerId, speaker) ||
                        resolveCastPortraitId(entry.speakerId, speaker),
                    );
                  const isSpeakerFocused = activeSpeaker === speaker;
                  const isChapterFocused = Boolean(chapter && activeChapter === chapter);
                  const isBookmarked = bookmarkedKeys.has(bookmarkKey);
                  const prevChapter =
                    visibleIdx > 0 ? filteredEntries[visibleIdx - 1].chapter : undefined;
                  const showChapterDivider = Boolean(
                    chapter &&
                      chapterStats.length >= 2 &&
                      activeChapter === 'all' &&
                      chapter !== prevChapter,
                  );

                  return (
                    <React.Fragment key={entry.id}>
                      {showChapterDivider && chapter && (
                        <div
                          ref={(node) => {
                            if (node && !chapterAnchorRefs.current.has(chapter)) {
                              chapterAnchorRefs.current.set(chapter, node);
                            }
                          }}
                          className="flex items-center gap-2 pt-1.5 pb-0.5 text-[11px] font-black text-[#6b4423]"
                        >
                          <span
                            aria-hidden="true"
                            className="h-[1px] flex-1 bg-[#cbb899]"
                          />
                          <button
                            type="button"
                            onClick={() => handleSelectChapter(chapter)}
                            title={`只看「${chapter}」的全部记录`}
                            className="inline-flex max-w-[75%] items-center gap-1 border border-[#c8a26a] bg-[#F1EADC] px-2 py-0.5 text-[#3d2210] transition hover:bg-[#fde68a]"
                          >
                            <PixelUiIcon name="books" size={11} />
                            <span className="truncate">
                              {renderHighlightedText(chapter, trimmedQuery, true)}
                            </span>
                            <span className="shrink-0 font-mono text-[11px] opacity-75 tabular-nums">
                              #{String(seqNum).padStart(2, '0')}
                            </span>
                          </button>
                          <span
                            aria-hidden="true"
                            className="h-[1px] flex-1 bg-[#cbb899]"
                          />
                        </div>
                      )}

                      <div
                        ref={(node) => {
                          if (
                            node &&
                            chapter &&
                            !showChapterDivider &&
                            !chapterAnchorRefs.current.has(chapter)
                          ) {
                            chapterAnchorRefs.current.set(chapter, node);
                          }
                        }}
                        className={`flex items-start gap-2.5 border p-3 transition [[data-px-fullscreen=true]_&]:gap-3.5 [[data-px-fullscreen=true]_&]:p-3.5 ${
                          isBookmarked
                            ? 'border-[#d4c3a3] border-l-[3px] border-l-[#B47A24] bg-[#FFF8E1]'
                            : 'border-[#d9ccb4] bg-[#FFFDF8]'
                        }`}
                      >
                        {hasHdPortrait ? (
                          <PixelPortrait
                            npcId={entry.speakerId}
                            speakerName={speaker}
                            expression={entry.expression}
                            dialogueText={text}
                            size="sm"
                            tone="wood"
                          />
                        ) : (
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center border-2 border-[#b8864b]/70 bg-[#F1EADC]">
                            <PixelUiIcon name={tagMeta.icon} size={18} />
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="mb-1 flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                soundEngine.playClick();
                                setSelectedSpeaker(isSpeakerFocused ? 'all' : speaker);
                              }}
                              title={
                                isSpeakerFocused
                                  ? '点击取消角色筛选'
                                  : `点击只看「${speaker}」的全部台词`
                              }
                              className="text-left text-xs font-black text-[#3d2210] underline-offset-2 hover:underline [[data-px-fullscreen=true]_&]:text-[13px]"
                            >
                              {renderHighlightedText(speaker, trimmedQuery, true)}
                            </button>
                            <span
                              className={`inline-flex items-center gap-0.5 border px-1.5 py-0.2 text-[11px] font-bold ${tagMeta.warmCls}`}
                            >
                              <PixelUiIcon name={tagMeta.icon} size={11} />
                              <span>{tagMeta.label}</span>
                            </span>
                            {chapter &&
                              (chapterStats.length >= 2 ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSelectChapter(isChapterFocused ? 'all' : chapter)
                                  }
                                  title={
                                    isChapterFocused
                                      ? '点击取消章节筛选'
                                      : `点击只看「${chapter}」的全部记录`
                                  }
                                  className={`max-w-[180px] truncate text-left text-[11px] font-bold underline-offset-2 hover:underline ${
                                    isChapterFocused ? 'text-[#9a4b12]' : 'text-[#6e5235]'
                                  }`}
                                >
                                  · {renderHighlightedText(chapter, trimmedQuery, true)}
                                </button>
                              ) : (
                                <span className="text-[11px] font-bold text-[#6e5235]">
                                  · {renderHighlightedText(chapter, trimmedQuery, true)}
                                </span>
                              ))}

                            <div className="ml-auto flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                aria-label="收藏伏笔"
                                aria-pressed={isBookmarked}
                                onClick={() => toggleBookmark(bookmarkKey)}
                                title={
                                  isBookmarked
                                    ? '点击取消收藏该条伏笔台词'
                                    : '收藏此条台词或伏笔，便于后续推理复盘'
                                }
                                className={`inline-flex items-center gap-1 border px-1.5 py-[1px] text-[11px] font-bold transition ${
                                  isBookmarked
                                    ? 'border-[#b45309] bg-[#fde68a] text-[#3d2210]'
                                    : 'border-[#d4c3a3] bg-[#F8F3E8] text-[#6e5235] hover:border-[#b45309] hover:bg-[#fef3c7] hover:text-[#3d2210]'
                                }`}
                              >
                                <Star
                                  className={`h-3 w-3 shrink-0 ${
                                    isBookmarked ? 'fill-current' : ''
                                  }`}
                                />
                                <span>{isBookmarked ? '已收藏' : '收藏伏笔'}</span>
                              </button>
                              <span className="font-mono text-[11px] text-[#7c6244] tabular-nums">
                                #{String(seqNum).padStart(2, '0')}
                              </span>
                            </div>
                          </div>
                          <div className="whitespace-pre-wrap text-[13px] leading-relaxed font-medium text-[#1F1B16] [[data-px-fullscreen=true]_&]:text-sm [[data-px-fullscreen=true]_&]:leading-relaxed">
                            {renderHighlightedText(text, trimmedQuery, true)}
                          </div>
                        </div>
                      </div>
                    </React.Fragment>
                  );
                })
              )}
            </div>
          </div>

          {/* 1-Click Quick-Scroll Pill (shown when backlog has >8 entries) */}
          {showQuickScroll && (
            <div className="pointer-events-none absolute right-3 bottom-2.5 z-10 flex justify-end sm:right-4 [@media(max-height:460px)]:bottom-1.5 [[data-px-fullscreen=true]_&]:right-6">
              <div className="pointer-events-auto inline-flex items-center border-2 border-[#593318] bg-[#FFF8EA] text-[#1F1B16] shadow-[3px_3px_0_rgba(43,28,18,0.4)]">
                <button
                  type="button"
                  onClick={scrollToTop}
                  disabled={scrollPos.atTop}
                  title="一键回到剧情开头"
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-black transition [@media(max-height:460px)]:px-2 [@media(max-height:460px)]:py-0.5 [@media(max-height:460px)]:text-[10px] ${
                    scrollPos.atTop ? 'cursor-default opacity-45' : 'hover:bg-[#fde68a]'
                  }`}
                >
                  <ArrowUpToLine className="h-3.5 w-3.5 [@media(max-height:460px)]:h-3 [@media(max-height:460px)]:w-3" />
                  <span>回到开头</span>
                </button>
                <span aria-hidden="true" className="h-4 w-[1px] bg-[#cbb899]" />
                <button
                  type="button"
                  onClick={scrollToLatest}
                  disabled={scrollPos.atBottom}
                  title="一键跳至最新一句"
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-black transition [@media(max-height:460px)]:px-2 [@media(max-height:460px)]:py-0.5 [@media(max-height:460px)]:text-[10px] ${
                    scrollPos.atBottom
                      ? 'cursor-default opacity-45'
                      : 'bg-[#fde08d]/75 hover:bg-[#e5a93c]/60'
                  }`}
                >
                  <ArrowDownToLine className="h-3.5 w-3.5 [@media(max-height:460px)]:h-3 [@media(max-height:460px)]:w-3" />
                  <span>跳至最新</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Compact Footer */}
        <div className="editorial-surface flex shrink-0 items-center justify-between gap-2 border-t border-[#d4c3a3] bg-[#F1EADC] px-3 py-1.5 text-[11px] font-bold text-[#5c4328] sm:px-4 [@media(max-height:460px)]:px-2.5 [@media(max-height:460px)]:py-1 [@media(max-height:460px)]:text-[10px] [[data-px-fullscreen=true]_&]:px-6">
          <span className="truncate tabular-nums">
            {hasActiveFilter
              ? `当前显示 ${filteredEntries.length} / ${entries.length} 条筛选结果 · 已收藏 ${tabCounts.bookmarked} 条伏笔`
              : `已收藏 ${tabCounts.bookmarked} 条伏笔 · 点击角色或章节可快速聚焦`}
          </span>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            className="px-btn px-btn-accent shrink-0 [@media(max-height:460px)]:!min-h-[26px] [@media(max-height:460px)]:!px-2.5 [@media(max-height:460px)]:!py-0.5 [@media(max-height:460px)]:!text-[11px]"
          >
            继续游玩
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};

export default StoryBacklogModal;
