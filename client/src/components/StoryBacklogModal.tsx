import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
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
      const text = (input.text ?? '').trim();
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
          if (tail.speaker === nextItem.speaker && tail.text === nextItem.text && tail.tag === nextItem.tag) {
            return prev;
          }
        }
        const combined = [...prev, nextItem];
        return combined.length > maxEntries ? combined.slice(combined.length - maxEntries) : combined;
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
          className={`px-1 text-[10px] font-mono ${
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

export const StoryBacklogModal: React.FC<StoryBacklogModalProps> = ({
  open,
  onClose,
  title,
  entries,
  theme = 'mystery',
}) => {
  const [filter, setFilter] = useState<BacklogFilter>('all');
  const [query, setQuery] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const prevOpenRef = useRef(false);

  // Play crisp paper page-turn SFX whenever the backlog opens
  useEffect(() => {
    if (open && !prevOpenRef.current) {
      soundEngine.playPageTurn();
    }
    prevOpenRef.current = open;
  }, [open]);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((entry) => {
      if (filter === 'dialogue' && entry.tag && entry.tag !== 'dialogue') return false;
      if (filter === 'events' && (!entry.tag || entry.tag === 'dialogue')) return false;
      if (!q) return true;
      return (
        entry.speaker.toLowerCase().includes(q) ||
        entry.text.toLowerCase().includes(q) ||
        (entry.chapter ?? '').toLowerCase().includes(q)
      );
    });
  }, [entries, filter, query]);

  // Auto-scroll to the most recent line when opening the backlog
  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open, entries.length]);

  // Escape or L cleanly closes the backlog without leaking to the underlying game
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (e.key === 'Escape' || (!inInput && (e.key === 'l' || e.key === 'L'))) {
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

  if (!open) return null;

  const isWarm = theme === 'warm';

  return (
    <div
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
        aria-label={`${title} 剧情回放`}
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden border-[3px] shadow-[6px_6px_0_rgba(0,0,0,0.65)] ${
          isWarm
            ? 'border-[#3d2210] bg-[#fbf1d6] text-[#2a170b]'
            : 'border-amber-400/75 bg-[#0c1322] text-slate-100'
        }`}
      >
        {/* Header */}
        <div
          className={`flex shrink-0 items-center justify-between gap-2 border-b-2 px-3 py-2.5 sm:px-4 ${
            isWarm
              ? 'border-[#7c4a1d]/50 bg-[#f2dfba]'
              : 'border-amber-400/35 bg-[#121d33]'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2">
            <div
              className={`flex h-7 w-7 shrink-0 items-center justify-center border-2 ${
                isWarm
                  ? 'border-[#593318] bg-[#fde68a]'
                  : 'border-amber-400/60 bg-amber-950/70'
              }`}
            >
              <PixelUiIcon name="book" size={15} />
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-black tracking-wide">
                {title} · 剧情对话回放
              </div>
              <div
                className={`text-[11px] font-bold ${
                  isWarm ? 'text-[#754822]' : 'text-amber-200/75'
                }`}
              >
                共记录 {entries.length} 条剧情 · 按 L 或 ESC 快速关闭
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            aria-label="关闭剧情回放"
            className={`flex h-8 w-8 shrink-0 items-center justify-center border-2 transition ${
              isWarm
                ? 'border-[#593318] bg-[#dc2626] text-white hover:brightness-110'
                : 'border-rose-400/70 bg-rose-900/80 text-rose-100 hover:bg-rose-800'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Filter & Search Bar */}
        <div
          className={`flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-2 sm:px-4 ${
            isWarm
              ? 'border-[#d6b888] bg-[#f7ead0]'
              : 'border-slate-700/80 bg-[#0f172a]'
          }`}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `全部 (${entries.length})` },
                { id: 'dialogue', label: '角色对话' },
                { id: 'events', label: '抉择与线索' },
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
                  className={`border px-2.5 py-1 text-[11px] font-black transition ${
                    active
                      ? isWarm
                        ? 'border-[#593318] bg-[#f59e0b] text-[#2a170b]'
                        : 'border-amber-300 bg-amber-400/25 text-amber-100'
                      : isWarm
                        ? 'border-[#c8a26a] bg-[#fffaf0] text-[#6b3e1f] hover:bg-[#fde68a]/60'
                        : 'border-slate-700 bg-slate-900/80 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索角色名、台词或章节..."
            className={`w-full max-w-[230px] border px-2.5 py-1 text-xs font-bold outline-none ${
              isWarm
                ? 'border-[#b4834b] bg-[#fffaf0] text-[#3d2210] placeholder:text-[#9a6b3e] focus:border-[#d97706]'
                : 'border-slate-600 bg-slate-950/90 text-slate-100 placeholder:text-slate-400 focus:border-amber-400'
            }`}
          />
        </div>

        {/* Scrollable Dialogue Timeline */}
        <div
          ref={scrollRef}
          className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-3 sm:p-4"
        >
          {filteredEntries.length === 0 ? (
            <div
              className={`flex flex-col items-center justify-center gap-2 border border-dashed py-12 text-center ${
                isWarm
                  ? 'border-[#c8a26a] bg-[#fffaf0]/60 text-[#754822]'
                  : 'border-slate-700 bg-slate-900/40 text-slate-400'
              }`}
            >
              <PixelUiIcon name="book" size={22} />
              <div className="text-xs font-black">
                {entries.length === 0
                  ? '当前尚未触发剧情对话，继续探索后这里会自动记录每一句台词与线索。'
                  : '没有匹配的剧情记录，试试清空搜索词或切换筛选。'}
              </div>
            </div>
          ) : (
            filteredEntries.map((entry, idx) => {
              const tag = entry.tag ?? 'dialogue';
              const tagMeta = TAG_META[tag];
              const hasHdPortrait = Boolean(
                resolvePortraitId(entry.speakerId, entry.speaker) ||
                  resolveCastPortraitId(entry.speakerId, entry.speaker),
              );

              return (
                <div
                  key={entry.id}
                  className={`flex items-start gap-2.5 border p-2.5 ${
                    isWarm
                      ? 'border-[#d6b888] bg-[#fffaf0]'
                      : 'border-slate-700/80 bg-[#111c32]/90'
                  }`}
                >
                  {hasHdPortrait ? (
                    <PixelPortrait
                      npcId={entry.speakerId}
                      speakerName={entry.speaker}
                      expression={entry.expression}
                      dialogueText={entry.text}
                      size="sm"
                      tone={isWarm ? 'wood' : 'sky'}
                    />
                  ) : (
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center border-2 ${
                        isWarm
                          ? 'border-[#7c4a1d]/60 bg-[#f6e6c4]'
                          : 'border-slate-600 bg-slate-900'
                      }`}
                    >
                      <PixelUiIcon name={tagMeta.icon} size={18} />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-xs font-black ${
                          isWarm ? 'text-[#451a03]' : 'text-amber-200'
                        }`}
                      >
                        {entry.speaker}
                      </span>
                      <span
                        className={`inline-flex items-center gap-0.5 border px-1.5 py-0.2 text-[10px] font-black ${
                          isWarm ? tagMeta.warmCls : tagMeta.mysteryCls
                        }`}
                      >
                        <PixelUiIcon name={tagMeta.icon} size={10} />
                        <span>{tagMeta.label}</span>
                      </span>
                      {entry.chapter && (
                        <span
                          className={`text-[10px] font-bold ${
                            isWarm ? 'text-[#8c5a2b]' : 'text-slate-400'
                          }`}
                        >
                          · {entry.chapter}
                        </span>
                      )}
                      <span
                        className={`ml-auto font-mono text-[10px] ${
                          isWarm ? 'text-[#a1784d]' : 'text-slate-500'
                        }`}
                      >
                        #{String(idx + 1).padStart(2, '0')}
                      </span>
                    </div>
                    <p
                      className={`whitespace-pre-wrap text-xs leading-relaxed font-semibold ${
                        isWarm ? 'text-[#3d2210]' : 'text-slate-100/95'
                      }`}
                    >
                      {entry.text}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div
          className={`flex shrink-0 items-center justify-between border-t px-3 py-2 text-[11px] font-bold sm:px-4 ${
            isWarm
              ? 'border-[#d6b888] bg-[#f2dfba] text-[#6b3e1f]'
              : 'border-slate-700/80 bg-[#0f172a] text-slate-300'
          }`}
        >
          <span>可随时滚动回看前文推理与角色伏笔</span>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            className={`border-2 px-3 py-1 text-xs font-black transition ${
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
