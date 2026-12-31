import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUpDown,
  BookOpen,
  Calendar,
  Download,
  Eye,
  FolderDown,
  Home,
  Paperclip,
  Pin,
  RotateCcw,
  Search,
  Tag,
  X,
} from 'lucide-react';
import { api, formatDate, getNoteDownloadUrl, isAbortError } from '../lib/api';
import { useApp } from '../context/AppContext';
import type { Category, NoteSummary, TagItem } from '../types';

type GradeFilter = 'all' | 'grade3' | 'grade2' | 'grade1' | 'other';
type SortMode = 'default' | 'newest' | 'views' | 'title';

const GRADE_FILTERS: { id: GradeFilter; icon: string; label: string; allCatLabel: string }[] = [
  { id: 'all', icon: '📚', label: '全部笔记', allCatLabel: '全部分类' },
  { id: 'grade3', icon: '🎓', label: '大三路线与笔记', allCatLabel: '全部大三课程' },
  { id: 'grade2', icon: '📘', label: '大二核心笔记', allCatLabel: '全部大二课程' },
  { id: 'grade1', icon: '🌱', label: '大一基础笔记', allCatLabel: '全部大一课程' },
  { id: 'other', icon: '🗂️', label: '其他笔记', allCatLabel: '全部其他分类' },
];

const SORT_OPTIONS: { id: SortMode; label: string }[] = [
  { id: 'default', label: '默认推荐' },
  { id: 'newest', label: '最新发布' },
  { id: 'views', label: '最多阅读' },
  { id: 'title', label: '按标题排序' },
];

function matchesGrade(categoryName: string | null | undefined, grade: GradeFilter): boolean {
  const name = (categoryName || '').trim();
  if (grade === 'all') return true;
  if (grade === 'grade3') return name.startsWith('大三');
  if (grade === 'grade2') return name.startsWith('大二');
  if (grade === 'grade1') return name.startsWith('大一');
  return !name.startsWith('大三') && !name.startsWith('大二') && !name.startsWith('大一');
}

function getGradeBadgeStyle(categoryName: string | null | undefined): {
  pillClass: string;
  dotClass: string;
} {
  const name = (categoryName || '').trim();
  if (name.startsWith('大三')) {
    return {
      pillClass:
        'border-indigo-200/80 bg-indigo-50/90 text-indigo-700 dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-300',
      dotClass: 'bg-indigo-500',
    };
  }
  if (name.startsWith('大二')) {
    return {
      pillClass:
        'border-sky-200/80 bg-sky-50/90 text-sky-700 dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-300',
      dotClass: 'bg-sky-500',
    };
  }
  if (name.startsWith('大一')) {
    return {
      pillClass:
        'border-emerald-200/80 bg-emerald-50/90 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300',
      dotClass: 'bg-emerald-500',
    };
  }
  return {
    pillClass:
      'border-amber-200/80 bg-amber-50/90 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300',
    dotClass: 'bg-amber-500',
  };
}

function parseTimestamp(dateStr?: string): number {
  if (!dateStr) return 0;
  const normalized = dateStr.includes('T') ? dateStr : dateStr.replace(' ', 'T');
  const ms = Date.parse(normalized);
  return Number.isNaN(ms) ? 0 : ms;
}

export function HomePage() {
  const { settings } = useApp();
  const [notes, setNotes] = useState<NoteSummary[]>([]);
  const [unfilteredNotes, setUnfilteredNotes] = useState<NoteSummary[] | null>(null);
  const [baselineTick, setBaselineTick] = useState(-1);
  const [categories, setCategories] = useState<Category[]>([]);
  const [tags, setTags] = useState<TagItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedGrade, setSelectedGrade] = useState<GradeFilter>('all');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedTag, setSelectedTag] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query.trim()), 220);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      api.getCategories({ publicOnly: true, signal: controller.signal }),
      api.getTags({ publicOnly: true, signal: controller.signal }),
    ])
      .then(([cats, tagList]) => {
        if (controller.signal.aborted) return;
        setCategories(cats);
        setTags(tagList);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) return;
      });
    return () => {
      controller.abort();
    };
  }, [reloadTick]);

  const isUnfiltered = !debouncedQuery && selectedCategory === 'all' && !selectedTag;

  // Dedicated baseline effect for unfiltered grade counts:
  // Skips when the main filter effect is already fetching unfiltered data on this reloadTick,
  // or when unfiltered baseline has already been populated for this reloadTick.
  useEffect(() => {
    if (isUnfiltered || baselineTick === reloadTick) return;
    const controller = new AbortController();
    api
      .getNotes({ status: 'published' }, { signal: controller.signal })
      .then((list) => {
        if (controller.signal.aborted) return;
        setUnfilteredNotes(list);
        setBaselineTick(reloadTick);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) return;
      });
    return () => {
      controller.abort();
    };
  }, [reloadTick, isUnfiltered, baselineTick]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);
    api
      .getNotes(
        {
          q: debouncedQuery,
          category: selectedCategory,
          tag: selectedTag,
          status: 'published',
        },
        { signal: controller.signal }
      )
      .then((list) => {
        if (controller.signal.aborted) return;
        setNotes(list);
        if (isUnfiltered) {
          setUnfilteredNotes(list);
          setBaselineTick(reloadTick);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) return;
        setNotes([]);
        setLoadError(err instanceof Error ? err.message : '加载笔记列表失败，请稍后重试');
      })
      .finally(() => {
        if (controller.signal.aborted) return;
        setLoading(false);
      });
    return () => {
      controller.abort();
    };
  }, [debouncedQuery, selectedCategory, selectedTag, reloadTick, isUnfiltered]);

  const gradeCounts = useMemo(() => {
    const counts: Record<GradeFilter, number> = {
      all: 0,
      grade3: 0,
      grade2: 0,
      grade1: 0,
      other: 0,
    };
    if (unfilteredNotes !== null) {
      for (const note of unfilteredNotes) {
        const name = (note.category_name || '').trim();
        counts.all += 1;
        if (name.startsWith('大三')) {
          counts.grade3 += 1;
        } else if (name.startsWith('大二')) {
          counts.grade2 += 1;
        } else if (name.startsWith('大一')) {
          counts.grade1 += 1;
        } else {
          counts.other += 1;
        }
      }
      return counts;
    }
    for (const cat of categories) {
      const count = typeof cat.note_count === 'number' ? cat.note_count : 0;
      const name = (cat.name || '').trim();
      counts.all += count;
      if (name.startsWith('大三')) {
        counts.grade3 += count;
      } else if (name.startsWith('大二')) {
        counts.grade2 += count;
      } else if (name.startsWith('大一')) {
        counts.grade1 += count;
      } else {
        counts.other += count;
      }
    }
    return counts;
  }, [categories, unfilteredNotes]);

  const visibleCategories = useMemo(() => {
    return categories.filter((cat) => {
      if (!matchesGrade(cat.name, selectedGrade)) return false;
      if (selectedCategory === String(cat.id)) return true;
      return typeof cat.note_count !== 'number' || cat.note_count > 0;
    });
  }, [categories, selectedGrade, selectedCategory]);

  const filteredNotes = useMemo(() => {
    const gradeMatched =
      selectedGrade === 'all'
        ? notes
        : notes.filter((note) => matchesGrade(note.category_name, selectedGrade));

    const list = [...gradeMatched];

    if (sortMode === 'newest') {
      list.sort(
        (a, b) =>
          parseTimestamp(b.updated_at || b.created_at) -
            parseTimestamp(a.updated_at || a.created_at) || b.id - a.id
      );
    } else if (sortMode === 'views') {
      list.sort(
        (a, b) =>
          (b.views || 0) - (a.views || 0) ||
          parseTimestamp(b.updated_at || b.created_at) -
            parseTimestamp(a.updated_at || a.created_at) ||
          b.id - a.id
      );
    } else if (sortMode === 'title') {
      list.sort(
        (a, b) => (a.title || '').localeCompare(b.title || '', 'zh-CN', { numeric: true }) || a.id - b.id
      );
    } else {
      list.sort((a, b) => {
        const pinDiff = Number(Boolean(b.is_pinned)) - Number(Boolean(a.is_pinned));
        if (pinDiff !== 0) return pinDiff;
        const timeDiff =
          parseTimestamp(b.updated_at || b.created_at) -
          parseTimestamp(a.updated_at || a.created_at);
        if (timeDiff !== 0) return timeDiff;
        return b.id - a.id;
      });
    }

    return list;
  }, [notes, selectedGrade, sortMode]);

  const handleSelectGrade = (grade: GradeFilter) => {
    setSelectedGrade(grade);
    setSelectedCategory('all');
  };

  const clearFilters = () => {
    setQuery('');
    setDebouncedQuery('');
    setSelectedGrade('all');
    setSelectedCategory('all');
    setSelectedTag('');
    setSortMode('default');
    searchInputRef.current?.focus({ preventScroll: true });
  };

  const hasFilter = Boolean(
    query.trim() ||
      selectedGrade !== 'all' ||
      selectedCategory !== 'all' ||
      selectedTag ||
      sortMode !== 'default'
  );
  const currentGradeMeta =
    GRADE_FILTERS.find((g) => g.id === selectedGrade) || GRADE_FILTERS[0];

  return (
    <div className="mx-auto w-full max-w-6xl overflow-x-clip px-3.5 py-6 sm:px-6 sm:py-10">
      {/* Hero section */}
      <section className="relative overflow-hidden rounded-3xl border border-zinc-200/90 bg-gradient-to-br from-white via-indigo-50/40 to-stone-100/70 p-4 shadow-xs sm:p-9 dark:border-zinc-800 dark:from-zinc-900 dark:via-indigo-950/20 dark:to-zinc-900">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="min-w-0 max-w-3xl">
            <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-indigo-200/80 bg-indigo-50/90 px-3 py-1 text-xs font-medium text-indigo-700 dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-300">
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">开放查阅 · 支持在线阅读与文件下载</span>
            </div>
            <h1 className="mt-3.5 text-2xl font-extrabold tracking-tight text-zinc-900 sm:mt-4 sm:text-4xl dark:text-zinc-50">
              {settings?.site_title || '个人知识库'}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 sm:mt-2.5 sm:text-base dark:text-zinc-400">
              {settings?.site_subtitle || '记录学习笔记、整理技术文档与开放资料下载'}
            </p>
          </div>

          <Link
            to="/"
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 self-start rounded-xl border-2 border-amber-950 bg-amber-300 px-4 py-2 text-xs font-black tracking-wide text-amber-950 shadow-[3px_3px_0_0_#451a03] transition-all hover:-translate-y-0.5 hover:bg-amber-200 hover:shadow-[4px_4px_0_0_#451a03] active:translate-y-0 active:shadow-[1px_1px_0_0_#451a03] dark:border-amber-300/80 dark:bg-amber-400 dark:text-amber-950 dark:shadow-[3px_3px_0_0_rgba(251,191,36,0.35)] dark:hover:bg-amber-300"
          >
            <Home className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>返回像素小屋</span>
          </Link>
        </div>

        {/* Search bar */}
        <div className="mt-5 flex max-w-3xl flex-col gap-2.5 sm:mt-6 sm:flex-row sm:gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              ref={searchInputRef}
              type="text"
              aria-label="搜索笔记"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索笔记标题、正文关键词或标签..."
              className="min-h-[42px] w-full rounded-xl border border-zinc-200 bg-white py-2.5 pr-10 pl-10 text-sm text-zinc-900 shadow-2xs outline-none transition-all placeholder:text-zinc-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  searchInputRef.current?.focus({ preventScroll: true });
                }}
                aria-label="清空搜索"
                className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <Link
            to="/resources"
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-sm font-medium text-zinc-800 shadow-2xs transition-colors hover:border-indigo-300 hover:text-indigo-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-indigo-600 dark:hover:text-indigo-300"
          >
            <FolderDown className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <span>浏览资料下载库</span>
          </Link>
        </div>

        {/* Quick stats */}
        {settings?.stats && (
          <div className="mt-7 grid grid-cols-3 gap-3 border-t border-zinc-200/70 pt-5 sm:max-w-lg dark:border-zinc-800/80">
            <div>
              <div className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
                {settings.stats.noteCount}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">公开笔记</div>
            </div>
            <div>
              <div className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
                {settings.stats.resourceCount}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">可下载资料</div>
            </div>
            <div>
              <div className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
                {settings.stats.totalDownloads}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">累计下载</div>
            </div>
          </div>
        )}
      </section>

      {/* Main layout: Notes list + Sidebar */}
      <div className="mt-6 grid grid-cols-1 gap-6 sm:mt-8 sm:gap-8 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-8 xl:col-span-9">
          {/* Grade & Category quick-filter panel */}
          <div className="min-w-0 overflow-hidden rounded-2xl border border-zinc-200/90 bg-white p-3.5 shadow-2xs sm:p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="no-scrollbar flex w-full min-w-0 max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:gap-2 sm:overflow-visible sm:pb-0">
              {GRADE_FILTERS.map((grade) => {
                const active = selectedGrade === grade.id;
                return (
                  <button
                    key={grade.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectGrade(grade.id)}
                    className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all sm:min-h-0 sm:gap-2 sm:px-3.5 sm:py-2 sm:text-sm ${
                      active
                        ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs dark:border-indigo-500 dark:bg-indigo-500'
                        : 'border-zinc-200/90 bg-zinc-50/80 text-zinc-700 hover:border-indigo-300 hover:bg-indigo-50/70 hover:text-indigo-700 dark:border-zinc-700/80 dark:bg-zinc-800/70 dark:text-zinc-200 dark:hover:border-indigo-600 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-300'
                    }`}
                  >
                    <span>{grade.icon}</span>
                    <span>{grade.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-zinc-200/80 text-zinc-600 dark:bg-zinc-700/80 dark:text-zinc-300'
                      }`}
                    >
                      {gradeCounts[grade.id]}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Category pills (horizontal scroll strip on mobile, multi-row wrap on >= sm) */}
            {visibleCategories.length > 0 && (
              <div className="mt-3 border-t border-zinc-100 pt-3 sm:mt-3.5 sm:pt-3.5 dark:border-zinc-800">
                <div className="mb-1.5 flex items-center justify-between sm:hidden">
                  <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                    课程分类（左右滑动筛选）
                  </span>
                </div>
                <div className="no-scrollbar flex w-full min-w-0 max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:gap-2 sm:overflow-visible sm:pb-0">
                  <span className="hidden text-xs font-medium text-zinc-500 sm:inline dark:text-zinc-400">
                    课程分类：
                  </span>
                  <button
                    type="button"
                    aria-pressed={selectedCategory === 'all'}
                    onClick={() => setSelectedCategory('all')}
                    className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors sm:min-h-0 sm:max-w-full sm:py-1 ${
                      selectedCategory === 'all'
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : 'border border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-500 dark:hover:text-zinc-100'
                    }`}
                  >
                    <span>{currentGradeMeta.allCatLabel}</span>
                    <span className="shrink-0 tabular-nums opacity-75">{gradeCounts[selectedGrade]}</span>
                  </button>
                  {visibleCategories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      aria-pressed={selectedCategory === String(cat.id)}
                      onClick={() => setSelectedCategory(String(cat.id))}
                      className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors sm:min-h-0 sm:max-w-full sm:py-1 ${
                        selectedCategory === String(cat.id)
                          ? 'bg-indigo-600 text-white'
                          : 'border border-zinc-200 bg-white text-zinc-600 hover:border-indigo-300 hover:text-indigo-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-indigo-700 dark:hover:text-indigo-300'
                      }`}
                    >
                      <span>{cat.name}</span>
                      {typeof cat.note_count === 'number' && (
                        <span className="shrink-0 tabular-nums opacity-75">{cat.note_count}</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Smart Sort Bar & Status/Reset Row */}
            <div className="mt-3 flex flex-col gap-2.5 border-t border-zinc-100 pt-3 sm:mt-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:pt-3.5 dark:border-zinc-800">
              <div className="flex min-w-0 items-center gap-2">
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  <ArrowUpDown className="h-3.5 w-3.5" />
                  <span>排序：</span>
                </span>
                <div
                  role="group"
                  aria-label="笔记排序方式"
                  className="no-scrollbar flex min-w-0 max-w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-xl border border-zinc-200/90 bg-zinc-50/90 p-1 sm:flex-wrap sm:overflow-visible dark:border-zinc-700/80 dark:bg-zinc-800/70"
                >
                  {SORT_OPTIONS.map((opt) => {
                    const active = sortMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSortMode(opt.id)}
                        aria-pressed={active}
                        className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition-all sm:min-h-0 ${
                          active
                            ? 'bg-indigo-600 text-white shadow-xs dark:bg-indigo-500'
                            : 'text-zinc-600 hover:bg-white hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-700/80 dark:hover:text-zinc-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
                <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-emerald-200/80 bg-emerald-50/90 px-2.5 py-1 text-xs font-semibold text-emerald-700 tabular-nums dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                  已匹配 {filteredNotes.length} 篇
                </span>
                {hasFilter && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-indigo-200 bg-indigo-50/90 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition-colors hover:border-indigo-300 hover:bg-indigo-100 active:scale-[0.98] dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:border-indigo-500 dark:hover:bg-indigo-900/60"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>一键清空筛选</span>
                  </button>
                )}
              </div>
            </div>

            {selectedTag && (
              <div className="mt-3 flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                <span>当前标签：</span>
                <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                  #{selectedTag}
                  <button
                    type="button"
                    aria-label="移除标签筛选"
                    onClick={() => {
                      setSelectedTag('');
                      searchInputRef.current?.focus({ preventScroll: true });
                    }}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              </div>
            )}
          </div>

          {/* Notes list */}
          <div className="mt-5 space-y-4">
            {loading ? (
              Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="h-36 animate-pulse rounded-2xl border border-zinc-200 bg-white/70 p-5 dark:border-zinc-800 dark:bg-zinc-900/60"
                />
              ))
            ) : loadError ? (
              <div
                role="alert"
                className="rounded-2xl border border-rose-200 bg-rose-50/80 p-8 text-center dark:border-rose-900/70 dark:bg-rose-950/30"
              >
                <AlertCircle className="mx-auto h-9 w-9 text-rose-500 dark:text-rose-400" />
                <p className="mt-3 text-sm font-semibold text-rose-800 dark:text-rose-200">
                  笔记加载失败
                </p>
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-300">{loadError}</p>
                <button
                  type="button"
                  onClick={() => setReloadTick((t) => t + 1)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-500"
                >
                  <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>重新加载</span>
                </button>
              </div>
            ) : filteredNotes.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-12 text-center dark:border-zinc-700 dark:bg-zinc-900">
                <BookOpen className="mx-auto h-9 w-9 text-zinc-300 dark:text-zinc-600" />
                <p className="mt-3 text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  没有找到匹配的笔记
                </p>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  可以换个关键词或清除筛选条件试试
                </p>
                {hasFilter && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-500"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>一键清空筛选</span>
                  </button>
                )}
              </div>
            ) : (
              filteredNotes.map((note) => {
                const gradeBadge = note.category_name
                  ? getGradeBadgeStyle(note.category_name)
                  : null;
                return (
                  <article
                    key={note.id}
                    className="group relative min-w-0 rounded-2xl border border-zinc-200/90 bg-white p-4 transition-all hover:border-indigo-300 hover:shadow-md sm:p-5 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-indigo-700/80"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {note.is_pinned && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-200/80 bg-amber-50/90 px-2.5 py-0.5 font-semibold text-amber-700 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300">
                          <Pin className="h-3 w-3" />
                          置顶
                        </span>
                      )}
                      {note.category_name && gradeBadge && (
                        <span
                          className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-semibold ${gradeBadge.pillClass}`}
                        >
                          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${gradeBadge.dotClass}`} />
                          <span className="truncate">{note.category_name}</span>
                        </span>
                      )}
                      {note.attachment_count > 0 && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-teal-200/80 bg-teal-50/90 px-2.5 py-0.5 font-medium text-teal-700 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-300">
                          <Paperclip className="h-3 w-3" />
                          含 {note.attachment_count} 个可下载附件
                        </span>
                      )}
                    </div>

                  <Link to={`/notes/${note.id}`} className="mt-2.5 block">
                    <h2 className="break-words text-base font-bold tracking-tight text-zinc-900 transition-colors group-hover:text-indigo-600 sm:text-lg dark:text-zinc-100 dark:group-hover:text-indigo-400">
                      {note.title}
                    </h2>
                    {note.summary && (
                      <p className="mt-1.5 line-clamp-2 break-words text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                        {note.summary}
                      </p>
                    )}
                  </Link>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-3.5 dark:border-zinc-800/80">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatDate(note.updated_at)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Eye className="h-3.5 w-3.5" />
                        {note.views} 阅读
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Download className="h-3.5 w-3.5" />
                        {note.downloads} 下载
                      </span>
                      {note.tags.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {note.tags.slice(0, 4).map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => setSelectedTag(t)}
                              className="rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] text-zinc-600 transition-colors hover:bg-indigo-50 hover:text-indigo-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300"
                            >
                              #{t}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex w-full shrink-0 items-center gap-2 sm:ml-auto sm:w-auto">
                      <a
                        href={getNoteDownloadUrl(note.id)}
                        download={`${note.title}.md`}
                        title="直接下载该笔记 (.md)"
                        className="inline-flex min-h-[38px] flex-1 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 sm:min-h-0 sm:flex-initial sm:px-2.5 sm:py-1 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-300"
                      >
                        <Download className="h-3.5 w-3.5" />
                        下载 .md
                      </a>
                      <Link
                        to={`/notes/${note.id}`}
                        className="inline-flex min-h-[38px] flex-1 shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-600 sm:min-h-0 sm:flex-initial sm:px-3 sm:py-1 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-indigo-400 dark:hover:text-white"
                      >
                        阅读全文
                      </Link>
                    </div>
                  </div>
                </article>
                );
              })
            )}
          </div>
        </div>

        {/* Sidebar */}
        <aside className="min-w-0 space-y-6 lg:col-span-4 xl:col-span-3">
          {/* Tag cloud */}
          <div className="rounded-2xl border border-zinc-200/90 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              <Tag className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <span>热门标签</span>
            </div>
            {tags.length === 0 ? (
              <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">暂无标签</p>
            ) : (
              <div className="mt-3.5 flex flex-wrap gap-2">
                {tags.map((tag) => (
                  <button
                    key={tag.name}
                    type="button"
                    aria-pressed={selectedTag === tag.name}
                    onClick={() => setSelectedTag(selectedTag === tag.name ? '' : tag.name)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                      selectedTag === tag.name
                        ? 'bg-indigo-600 text-white'
                        : 'bg-zinc-100 text-zinc-700 hover:bg-indigo-50 hover:text-indigo-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300'
                    }`}
                  >
                    <span>#{tag.name}</span>
                    <span className="opacity-65">{tag.count}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Resource download promo */}
          <div className="rounded-2xl border border-indigo-200/70 bg-indigo-50/50 p-5 dark:border-indigo-900/60 dark:bg-indigo-950/20">
            <div className="flex items-center gap-2 text-sm font-semibold text-indigo-950 dark:text-indigo-200">
              <FolderDown className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <span>文档与课件资料库</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
              汇总所有 PDF 讲义、Word 文档、PPT 课件、高清图解与压缩包资源，支持按类型筛选、在线预览及原文件下载。
            </p>
            <Link
              to="/resources"
              className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-indigo-500"
            >
              <FolderDown className="h-3.5 w-3.5" />
              进入资料下载专区
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
