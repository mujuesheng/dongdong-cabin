import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownToLine, ArrowUpToLine, Search, X } from 'lucide-react';
import {
  PixelPortrait,
  resolveCastPortraitId,
  resolvePortraitId,
  type PortraitExpression,
} from './PixelPortrait';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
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
          className={`px-1 text-[10px] font-mono tabular-nums ${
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

type BacklogFilter = 'all' | 'dialogue' | 'events';

interface IndexedBacklogItem {
  readonly entry: StoryBacklogEntry;
  readonly seqNum: number;
  readonly speaker: string;
  readonly chapter?: string;
  readonly text: string;
}

interface SpeakerChipStat {
  readonly speaker: string;
  readonly count: number;
  readonly firstIdx: number;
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
  const [selectedSpeaker, setSelectedSpeaker] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [scrollPos, setScrollPos] = useState<{ atTop: boolean; atBottom: boolean }>({
    atTop: true,
    atBottom: true,
  });
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const prevOpenRef = useRef(false);

  // Play crisp paper page-turn SFX whenever the backlog opens
  useEffect(() => {
    if (open && !prevOpenRef.current) {
      soundEngine.playPageTurn();
    }
    prevOpenRef.current = open;
  }, [open]);

  const normalizedEntries = useMemo<IndexedBacklogItem[]>(
    () =>
      entries.map((entry, idx) => ({
        entry,
        seqNum: idx + 1,
        speaker: cleanLabel(entry.speaker) || '旁白',
        chapter: cleanLabel(entry.chapter) || undefined,
        text: cleanDialogueText(entry.text),
      })),
    [entries],
  );

  const tabCounts = useMemo(() => {
    let dialogue = 0;
    let events = 0;
    for (const item of normalizedEntries) {
      if (!item.entry.tag || item.entry.tag === 'dialogue') {
        dialogue += 1;
      } else {
        events += 1;
      }
    }
    return { all: normalizedEntries.length, dialogue, events };
  }, [normalizedEntries]);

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
      if (activeSpeaker !== 'all' && item.speaker !== activeSpeaker) return false;
      if (!q) return true;
      return (
        item.speaker.toLowerCase().includes(q) ||
        item.text.toLowerCase().includes(q) ||
        (item.chapter ?? '').toLowerCase().includes(q)
      );
    });
  }, [normalizedEntries, filter, activeSpeaker, query]);

  const syncScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const atTop = el.scrollTop <= 18;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 18;
    setScrollPos((prev) =>
      prev.atTop === atTop && prev.atBottom === atBottom ? prev : { atTop, atBottom },
    );
  }, []);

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
  }, [open, entries.length, syncScrollState]);

  // Keep scroll-pill button states synced whenever filters change list length
  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      syncScrollState();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open, filteredEntries.length, syncScrollState]);

  // Escape or L (when not typing in search input) cleanly closes without leaking
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      const isCloseHotkey =
        e.key === 'Escape' ||
        (!inInput &&
          !e.ctrlKey &&
          !e.metaKey &&
          !e.altKey &&
          (e.key === 'l' || e.key === 'L'));
      if (isCloseHotkey) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        soundEngine.playClick();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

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

  const resetAllFilters = useCallback(() => {
    soundEngine.playPageTurn();
    setFilter('all');
    setSelectedSpeaker('all');
    setQuery('');
  }, []);

  if (!open) return null;

  const isWarm = theme === 'warm';
  const safeTitle = cleanLabel(title) || '剧情';
  const trimmedQuery = query.trim();
  const hasActiveFilter =
    filter !== 'all' || activeSpeaker !== 'all' || trimmedQuery.length > 0;
  const showQuickScroll = filteredEntries.length > QUICK_SCROLL_THRESHOLD;

  return (
    <div
      data-px-theme={isWarm ? 'cabin' : 'mystery'}
      className="pointer-events-auto fixed inset-0 z-[130] flex items-center justify-center bg-black/75 p-2 sm:p-4"
      onClick={(e) => {
        e.stopPropagation();
        soundEngine.playClick();
        onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${safeTitle} 剧情回放`}
        onClick={(e) => e.stopPropagation()}
        className="px-modal h-[min(94dvh,720px)] max-h-[96dvh] w-full max-w-3xl"
      >
        {/* Compact Single-Line Pixel Header (zero <p> subtitles, auto-compatible with fullscreen enhancer) */}
        <div className="px-modal-head flex-nowrap gap-2 px-3 py-1.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <div
              className={`flex h-7 w-7 shrink-0 items-center justify-center border-2 ${
                isWarm
                  ? 'border-[#3d2210] bg-[#fde68a]'
                  : 'border-amber-400/65 bg-amber-950/75'
              }`}
            >
              <PixelUiIcon name="book" size={15} />
            </div>
            <h2 className="truncate text-sm font-black tracking-wide sm:text-base">
              {safeTitle} · 剧情回放
            </h2>
            <span className="px-badge shrink-0 text-[10px] font-black tabular-nums">
              {entries.length} 条
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span
              className={`hidden border px-1.5 py-0.5 font-mono text-[10px] font-bold sm:inline-flex ${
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
        <div
          className={`shrink-0 border-b px-3 py-2 sm:px-4 [[data-px-fullscreen=true]_&]:px-6 [[data-px-fullscreen=true]_&]:py-2.5 ${
            isWarm
              ? 'border-[#c8a26a] bg-[#f4e2bf]'
              : 'border-[#3b2d63]/90 bg-[#131020]'
          }`}
        >
          <div className="space-y-1.5 [[data-px-fullscreen=true]_&]:mx-auto [[data-px-fullscreen=true]_&]:max-w-5xl">
            {/* Row 1: Category Tabs + Live Match Counter + Search Input */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: '全部', count: tabCounts.all },
                    { id: 'dialogue', label: '角色对话', count: tabCounts.dialogue },
                    { id: 'events', label: '抉择与线索', count: tabCounts.events },
                  ] as const
                ).map((tab) => {
                  const active = filter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playPageTurn();
                        setFilter(tab.id);
                      }}
                      className={`inline-flex items-center gap-1 border px-2 py-1 text-[11px] font-black transition ${
                        active
                          ? isWarm
                            ? 'border-[#593318] bg-[#f59e0b] text-[#2a170b]'
                            : 'border-amber-300 bg-amber-400/25 text-amber-100'
                          : isWarm
                            ? 'border-[#c8a26a] bg-[#fffaf0] text-[#6b3e1f] hover:bg-[#fde68a]/60'
                            : 'border-slate-700 bg-[#1b162b] text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span className="font-mono text-[10px] opacity-80 tabular-nums">
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-1 items-center justify-end gap-1.5 sm:flex-initial">
                {hasActiveFilter && (
                  <span
                    className={`shrink-0 border px-1.5 py-0.5 font-mono text-[10px] font-black tabular-nums ${
                      filteredEntries.length === 0
                        ? isWarm
                          ? 'border-rose-600/60 bg-rose-100 text-rose-800'
                          : 'border-rose-400/60 bg-rose-950/70 text-rose-200'
                        : isWarm
                          ? 'border-[#b45309]/60 bg-[#fef3c7] text-[#78350f]'
                          : 'border-amber-400/55 bg-amber-950/70 text-amber-200'
                    }`}
                  >
                    命中 {filteredEntries.length}/{entries.length}
                  </span>
                )}

                <div className="relative w-full max-w-[235px] [[data-px-fullscreen=true]_&]:max-w-[300px]">
                  <Search
                    className={`pointer-events-none absolute top-1/2 left-2 h-3.5 w-3.5 -translate-y-1/2 ${
                      isWarm ? 'text-[#8c5a2b]' : 'text-slate-400'
                    }`}
                  />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="搜索角色、台词或章节..."
                    className={`w-full border py-1 pr-6 pl-7 text-xs font-bold outline-none ${
                      isWarm
                        ? 'border-[#b4834b] bg-[#fffaf0] text-[#3d2210] placeholder:text-[#9a6b3e] focus:border-[#d97706]'
                        : 'border-slate-600 bg-[#0c0a15] text-slate-100 placeholder:text-slate-400 focus:border-amber-400'
                    }`}
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setQuery('');
                      }}
                      aria-label="清空搜索关键词"
                      className={`absolute top-1/2 right-1.5 flex h-4 w-4 -translate-y-1/2 items-center justify-center transition ${
                        isWarm
                          ? 'text-[#7c4a1d] hover:text-[#2a170b]'
                          : 'text-slate-400 hover:text-amber-200'
                      }`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Row 2: Speaker Quick-Filter Chips (auto-derived from unique speakers) */}
            {speakerStats.length >= 2 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
                <span
                  className={`inline-flex shrink-0 items-center gap-1 text-[10px] font-black ${
                    isWarm ? 'text-[#754822]' : 'text-slate-400'
                  }`}
                >
                  <PixelUiIcon name="emote" size={11} />
                  <span>角色</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setSelectedSpeaker('all');
                  }}
                  className={`shrink-0 border px-2 py-0.5 text-[10px] font-black transition ${
                    activeSpeaker === 'all'
                      ? isWarm
                        ? 'border-[#593318] bg-[#7c4a1d] text-[#fff4d4]'
                        : 'border-sky-300 bg-sky-500/25 text-sky-100'
                      : isWarm
                        ? 'border-[#c8a26a] bg-[#fffaf0] text-[#6b3e1f] hover:bg-[#fde68a]/60'
                        : 'border-slate-700 bg-[#1b162b] text-slate-300 hover:border-slate-500'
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
                      className={`inline-flex shrink-0 items-center gap-1 border px-2 py-0.5 text-[10px] font-black transition ${
                        active
                          ? isWarm
                            ? 'border-[#593318] bg-[#f59e0b] text-[#2a170b]'
                            : 'border-amber-300 bg-amber-400/25 text-amber-100'
                          : isWarm
                            ? 'border-[#c8a26a] bg-[#fffaf0] text-[#5c3417] hover:bg-[#fde68a]/60'
                            : 'border-slate-700 bg-[#1b162b] text-slate-200 hover:border-amber-400/50'
                      }`}
                    >
                      <span className="max-w-[96px] truncate">{chip.speaker}</span>
                      <span className="font-mono text-[9px] opacity-75 tabular-nums">
                        {chip.count}
                      </span>
                    </button>
                  );
                })}
                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className={`ml-auto shrink-0 border px-2 py-0.5 text-[10px] font-black transition ${
                      isWarm
                        ? 'border-[#b45309]/50 bg-[#fff4d4] text-[#7c2d12] hover:bg-[#fde68a]'
                        : 'border-amber-400/40 bg-amber-950/50 text-amber-200 hover:bg-amber-900/60'
                    }`}
                  >
                    重置筛选
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Scrollable Dialogue Timeline + Floating Quick-Scroll Pill */}
        <div
          className={`relative flex min-h-0 flex-1 flex-col overflow-hidden ${
            isWarm ? 'bg-[#fbf1d6]/95' : 'bg-[#0e0c18]/95'
          }`}
        >
          <div
            ref={scrollRef}
            onScroll={syncScrollState}
            className={`min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4 [[data-px-fullscreen=true]_&]:px-6 [[data-px-fullscreen=true]_&]:py-4 ${
              showQuickScroll ? 'pb-14' : ''
            }`}
          >
            <div className="space-y-2 [[data-px-fullscreen=true]_&]:mx-auto [[data-px-fullscreen=true]_&]:max-w-5xl [[data-px-fullscreen=true]_&]:space-y-2.5">
              {filteredEntries.length === 0 ? (
                <div
                  className={`flex flex-col items-center justify-center gap-2 border border-dashed py-12 text-center ${
                    isWarm
                      ? 'border-[#c8a26a] bg-[#fffaf0]/70 text-[#754822]'
                      : 'border-slate-700 bg-[#161224]/70 text-slate-400'
                  }`}
                >
                  <PixelUiIcon name="book" size={22} />
                  <div className="px-4 text-xs font-black">
                    {entries.length === 0
                      ? '当前尚未触发剧情对话，继续探索后这里会自动记录每一句台词与线索。'
                      : '没有匹配的剧情记录，试试清空搜索词或切换角色筛选。'}
                  </div>
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className={`mt-1 border-2 px-3 py-1 text-[11px] font-black transition ${
                        isWarm
                          ? 'border-[#593318] bg-[#fde08d] text-[#2a170b] hover:brightness-105'
                          : 'border-amber-400/70 bg-amber-500/20 text-amber-100 hover:bg-amber-500/35'
                      }`}
                    >
                      显示全部 {entries.length} 条记录
                    </button>
                  )}
                </div>
              ) : (
                filteredEntries.map((item) => {
                  const { entry, seqNum, speaker, chapter, text } = item;
                  const tag = entry.tag ?? 'dialogue';
                  const tagMeta = TAG_META[tag];
                  const hasHdPortrait = Boolean(
                    resolvePortraitId(entry.speakerId, speaker) ||
                      resolveCastPortraitId(entry.speakerId, speaker),
                  );
                  const isSpeakerFocused = activeSpeaker === speaker;

                  return (
                    <div
                      key={entry.id}
                      className={`flex items-start gap-2.5 border p-2.5 transition [[data-px-fullscreen=true]_&]:gap-3.5 [[data-px-fullscreen=true]_&]:p-3.5 ${
                        isWarm
                          ? 'border-[#d6b888] bg-[#fffaf0]'
                          : 'border-[#352b54] bg-[#161226]/95'
                      }`}
                    >
                      {hasHdPortrait ? (
                        <PixelPortrait
                          npcId={entry.speakerId}
                          speakerName={speaker}
                          expression={entry.expression}
                          dialogueText={text}
                          size="sm"
                          tone={isWarm ? 'wood' : 'sky'}
                        />
                      ) : (
                        <div
                          className={`flex h-11 w-11 shrink-0 items-center justify-center border-2 ${
                            isWarm
                              ? 'border-[#7c4a1d]/60 bg-[#f6e6c4]'
                              : 'border-[#4a3b75] bg-[#1e1833]'
                          }`}
                        >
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
                            className={`text-left text-xs font-black underline-offset-2 hover:underline [[data-px-fullscreen=true]_&]:text-[13px] ${
                              isWarm ? 'text-[#451a03]' : 'text-amber-200'
                            }`}
                          >
                            {renderHighlightedText(speaker, trimmedQuery, isWarm)}
                          </button>
                          <span
                            className={`inline-flex items-center gap-0.5 border px-1.5 py-0.2 text-[10px] font-black ${
                              isWarm ? tagMeta.warmCls : tagMeta.mysteryCls
                            }`}
                          >
                            <PixelUiIcon name={tagMeta.icon} size={10} />
                            <span>{tagMeta.label}</span>
                          </span>
                          {chapter && (
                            <span
                              className={`text-[10px] font-bold ${
                                isWarm ? 'text-[#8c5a2b]' : 'text-slate-400'
                              }`}
                            >
                              · {renderHighlightedText(chapter, trimmedQuery, isWarm)}
                            </span>
                          )}
                          <span
                            className={`ml-auto font-mono text-[10px] tabular-nums ${
                              isWarm ? 'text-[#a1784d]' : 'text-slate-500'
                            }`}
                          >
                            #{String(seqNum).padStart(2, '0')}
                          </span>
                        </div>
                        <div
                          className={`whitespace-pre-wrap text-xs leading-relaxed font-semibold [[data-px-fullscreen=true]_&]:text-[13px] [[data-px-fullscreen=true]_&]:leading-relaxed ${
                            isWarm ? 'text-[#3d2210]' : 'text-slate-100/95'
                          }`}
                        >
                          {renderHighlightedText(text, trimmedQuery, isWarm)}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* 1-Click Quick-Scroll Pill (shown when backlog has >8 entries) */}
          {showQuickScroll && (
            <div className="pointer-events-none absolute right-3 bottom-2.5 z-10 flex justify-end sm:right-4 [[data-px-fullscreen=true]_&]:right-6">
              <div
                className={`pointer-events-auto inline-flex items-center border-2 shadow-[3px_3px_0_rgba(0,0,0,0.5)] ${
                  isWarm
                    ? 'border-[#593318] bg-[#fff4d4] text-[#3d2210]'
                    : 'border-amber-400/75 bg-[#151126]/95 text-amber-100'
                }`}
              >
                <button
                  type="button"
                  onClick={scrollToTop}
                  disabled={scrollPos.atTop}
                  title="一键回到剧情开头"
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-black transition ${
                    scrollPos.atTop
                      ? 'cursor-default opacity-45'
                      : isWarm
                        ? 'hover:bg-[#fde68a]'
                        : 'hover:bg-amber-400/20'
                  }`}
                >
                  <ArrowUpToLine className="h-3.5 w-3.5" />
                  <span>回到开头</span>
                </button>
                <span
                  aria-hidden="true"
                  className={`h-4 w-[1px] ${
                    isWarm ? 'bg-[#b4834b]/60' : 'bg-amber-400/35'
                  }`}
                />
                <button
                  type="button"
                  onClick={scrollToLatest}
                  disabled={scrollPos.atBottom}
                  title="一键跳至最新一句"
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-black transition ${
                    scrollPos.atBottom
                      ? 'cursor-default opacity-45'
                      : isWarm
                        ? 'bg-[#fde08d]/75 hover:bg-[#f59e0b]/45'
                        : 'bg-amber-400/15 hover:bg-amber-400/30'
                  }`}
                >
                  <ArrowDownToLine className="h-3.5 w-3.5" />
                  <span>跳至最新</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Compact Footer */}
        <div
          className={`flex shrink-0 items-center justify-between gap-2 border-t px-3 py-1.5 text-[11px] font-bold sm:px-4 [[data-px-fullscreen=true]_&]:px-6 ${
            isWarm
              ? 'border-[#c8a26a] bg-[#f2dfba] text-[#6b3e1f]'
              : 'border-[#3b2d63]/90 bg-[#131020] text-slate-300'
          }`}
        >
          <span className="truncate">
            {hasActiveFilter
              ? `当前显示 ${filteredEntries.length} / ${entries.length} 条筛选结果 · 点击角色名可快速聚焦`
              : '点击任意角色名可快速聚焦台词 · 支持搜索高亮与全屏阅读'}
          </span>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            className={`shrink-0 border-2 px-3 py-1 text-xs font-black transition ${
              isWarm
                ? 'border-[#593318] bg-[#fde08d] text-[#2a170b] hover:brightness-105'
                : 'border-amber-400/70 bg-amber-500/20 text-amber-100 hover:bg-amber-500/35'
            }`}
          >
            继续游玩
          </button>
        </div>
      </div>
    </div>
  );
};

export default StoryBacklogModal;
