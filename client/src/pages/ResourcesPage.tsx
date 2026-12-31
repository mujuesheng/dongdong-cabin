import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUpDown,
  Download,
  FolderDown,
  Home,
  Layers,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { api, isAbortError } from '../lib/api';
import type { Category, ResourceItem } from '../types';
import { ResourceCard } from '../components/ResourceCard';
import { PreviewModal } from '../components/PreviewModal';

type GradeFilter = 'all' | 'grade3' | 'grade2' | 'grade1' | 'other';
type SortMode = 'default' | 'downloads' | 'newest' | 'size_desc';

const GRADE_FILTERS: { id: GradeFilter; icon: string; label: string; allCatLabel: string }[] = [
  { id: 'all', icon: '📚', label: '全部资料', allCatLabel: '全部分类' },
  { id: 'grade3', icon: '🎓', label: '大三核心课', allCatLabel: '全部大三课程' },
  { id: 'grade2', icon: '📘', label: '大二核心课', allCatLabel: '全部大二课程' },
  { id: 'grade1', icon: '🌱', label: '大一基础课', allCatLabel: '全部大一课程' },
  { id: 'other', icon: '🗂️', label: '综合与归档', allCatLabel: '全部综合归档' },
];

const TYPE_FILTERS = [
  { id: 'all', label: '全部格式' },
  { id: 'pdf', label: 'PDF' },
  { id: 'word', label: 'Word' },
  { id: 'ppt', label: 'PPT' },
  { id: 'image', label: '图片' },
  { id: 'excel', label: '表格' },
  { id: 'archive', label: '压缩包' },
  { id: 'other', label: '其他' },
];

const SORT_OPTIONS: { id: SortMode; label: string }[] = [
  { id: 'default', label: '默认课程序' },
  { id: 'downloads', label: '最多下载' },
  { id: 'newest', label: '最新上架' },
  { id: 'size_desc', label: '文件体积' },
];

function matchesGrade(categoryName: string | null | undefined, grade: GradeFilter): boolean {
  const name = (categoryName || '').trim();
  if (grade === 'all') return true;
  if (grade === 'grade3') return name.startsWith('大三');
  if (grade === 'grade2') return name.startsWith('大二');
  if (grade === 'grade1') return name.startsWith('大一');
  return !name.startsWith('大三') && !name.startsWith('大二') && !name.startsWith('大一');
}

function parseTimestamp(dateStr?: string): number {
  if (!dateStr) return 0;
  const normalized = dateStr.includes('T') ? dateStr : dateStr.replace(' ', 'T');
  const ms = Date.parse(normalized);
  return Number.isNaN(ms) ? 0 : ms;
}

export function ResourcesPage() {
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [unfilteredResources, setUnfilteredResources] = useState<ResourceItem[] | null>(null);
  const [baselineTick, setBaselineTick] = useState(-1);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedGrade, setSelectedGrade] = useState<GradeFilter>('all');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedType, setSelectedType] = useState('all');
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [previewResource, setPreviewResource] = useState<ResourceItem | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query.trim()), 220);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    api
      .getCategories({ publicOnly: true, signal: controller.signal })
      .then((cats) => {
        if (controller.signal.aborted) return;
        setCategories(cats);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) return;
      });
    return () => {
      controller.abort();
    };
  }, [reloadTick]);

  const isUnfiltered = !debouncedQuery && selectedCategory === 'all' && selectedType === 'all';

  // Dedicated baseline effect for unfiltered grade counts:
  // Skips when the main filter effect is already fetching unfiltered data on this reloadTick,
  // or when unfiltered baseline has already been populated for this reloadTick.
  useEffect(() => {
    if (isUnfiltered || baselineTick === reloadTick) return;
    const controller = new AbortController();
    api
      .getResources({}, { signal: controller.signal })
      .then((list) => {
        if (controller.signal.aborted) return;
        setUnfilteredResources(list);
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
      .getResources(
        {
          q: debouncedQuery,
          category: selectedCategory,
          type: selectedType,
        },
        { signal: controller.signal }
      )
      .then((list) => {
        if (controller.signal.aborted) return;
        setResources(list);
        if (isUnfiltered) {
          setUnfilteredResources(list);
          setBaselineTick(reloadTick);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) return;
        setResources([]);
        setLoadError(err instanceof Error ? err.message : '加载资料库失败，请稍后重试');
      })
      .finally(() => {
        if (controller.signal.aborted) return;
        setLoading(false);
      });
    return () => {
      controller.abort();
    };
  }, [debouncedQuery, selectedCategory, selectedType, reloadTick, isUnfiltered]);

  const gradeCounts = useMemo(() => {
    const counts: Record<GradeFilter, number> = {
      all: 0,
      grade3: 0,
      grade2: 0,
      grade1: 0,
      other: 0,
    };
    if (unfilteredResources !== null) {
      for (const res of unfilteredResources) {
        const name = (res.category_name || '').trim();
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
      const count = typeof cat.resource_count === 'number' ? cat.resource_count : 0;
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
  }, [categories, unfilteredResources]);

  const visibleCategories = useMemo(() => {
    return categories.filter((cat) => {
      if (!matchesGrade(cat.name, selectedGrade)) return false;
      if (selectedCategory === String(cat.id)) return true;
      return typeof cat.resource_count !== 'number' || cat.resource_count > 0;
    });
  }, [categories, selectedGrade, selectedCategory]);

  const categoryOrderMap = useMemo(() => {
    const map = new Map<number, number>();
    categories.forEach((cat, idx) => {
      const sortOrder = typeof cat.sort_order === 'number' ? cat.sort_order : idx;
      map.set(cat.id, sortOrder * 10000 + idx);
    });
    return map;
  }, [categories]);

  const filteredResources = useMemo(() => {
    const gradeMatched =
      selectedGrade === 'all'
        ? resources
        : resources.filter((res) => matchesGrade(res.category_name, selectedGrade));

    const list = [...gradeMatched];

    if (sortMode === 'downloads') {
      list.sort((a, b) => (b.downloads || 0) - (a.downloads || 0) || b.id - a.id);
    } else if (sortMode === 'newest') {
      list.sort(
        (a, b) => parseTimestamp(b.created_at) - parseTimestamp(a.created_at) || b.id - a.id
      );
    } else if (sortMode === 'size_desc') {
      list.sort((a, b) => (b.file_size || 0) - (a.file_size || 0) || b.id - a.id);
    } else {
      list.sort((a, b) => {
        const orderA =
          a.category_id !== null && categoryOrderMap.has(a.category_id)
            ? (categoryOrderMap.get(a.category_id) as number)
            : Number.MAX_SAFE_INTEGER;
        const orderB =
          b.category_id !== null && categoryOrderMap.has(b.category_id)
            ? (categoryOrderMap.get(b.category_id) as number)
            : Number.MAX_SAFE_INTEGER;
        if (orderA !== orderB) return orderA - orderB;
        const titleDiff = (a.title || '').localeCompare(b.title || '', 'zh-CN', { numeric: true });
        if (titleDiff !== 0) return titleDiff;
        return a.id - b.id;
      });
    }

    return list;
  }, [resources, selectedGrade, sortMode, categoryOrderMap]);

  const totalDownloads = useMemo(
    () => filteredResources.reduce((sum, item) => sum + (item.downloads || 0), 0),
    [filteredResources]
  );

  const handleSelectGrade = (grade: GradeFilter) => {
    setSelectedGrade(grade);
    setSelectedCategory('all');
  };

  const clearFilters = () => {
    setQuery('');
    setDebouncedQuery('');
    setSelectedGrade('all');
    setSelectedCategory('all');
    setSelectedType('all');
    setSortMode('default');
    searchInputRef.current?.focus({ preventScroll: true });
  };

  const hasFilter = Boolean(
    query.trim() ||
      selectedGrade !== 'all' ||
      selectedCategory !== 'all' ||
      selectedType !== 'all' ||
      sortMode !== 'default'
  );
  const currentGradeMeta =
    GRADE_FILTERS.find((g) => g.id === selectedGrade) || GRADE_FILTERS[0];

  return (
    <div className="mx-auto w-full max-w-6xl overflow-x-clip px-3.5 py-6 sm:px-6 sm:py-10">
      <div className="min-w-0 overflow-hidden rounded-3xl border border-zinc-200/90 bg-white p-4 shadow-xs sm:p-8 dark:border-zinc-800 dark:bg-zinc-900">
        {/* Header top bar */}
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200/80 bg-indigo-50/90 px-3 py-1 text-xs font-semibold text-indigo-600 dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-300">
                <FolderDown className="h-3.5 w-3.5" />
                <span>文档资料中心</span>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/90 px-2.5 py-1 text-xs font-semibold text-emerald-700 tabular-nums dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                <Layers className="h-3.5 w-3.5" />
                <span>已匹配 {filteredResources.length} 份资料</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/80 bg-amber-50/90 px-2.5 py-1 text-xs font-semibold text-amber-800 tabular-nums dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300">
                <Download className="h-3.5 w-3.5" />
                <span>累计下载 {totalDownloads} 次</span>
              </span>
            </div>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-zinc-900 sm:text-3xl dark:text-zinc-50">
              资料下载库
            </h1>
            <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
              PDF 与图片支持在线直接预览，Word、PPT、表格、压缩包等各类整理资料均可一键下载。
            </p>
          </div>

          <div className="flex w-full shrink-0 flex-col gap-3 md:w-auto md:items-end">
            <Link
              to="/"
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 self-start whitespace-nowrap rounded-xl border-2 border-amber-950 bg-amber-300 px-4 py-2 text-xs font-black tracking-wide text-amber-950 shadow-[3px_3px_0_0_#451a03] transition-all hover:-translate-y-0.5 hover:bg-amber-200 hover:shadow-[4px_4px_0_0_#451a03] active:translate-y-0 active:shadow-[1px_1px_0_0_#451a03] md:min-h-0 md:self-end dark:border-amber-300/80 dark:bg-amber-400 dark:text-amber-950 dark:shadow-[3px_3px_0_0_rgba(251,191,36,0.35)] dark:hover:bg-amber-300"
            >
              <Home className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>返回像素小屋</span>
            </Link>

            <div className="relative w-full md:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                ref={searchInputRef}
                type="text"
                aria-label="搜索资料"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索资料名称或说明..."
                className="min-h-[42px] w-full rounded-xl border border-zinc-200 bg-zinc-50/70 py-2 pr-10 pl-10 text-sm text-zinc-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:bg-zinc-900"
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
          </div>
        </div>

        {/* Grade Quick-Filter Pills */}
        <div className="mt-5 border-t border-zinc-100 pt-4 sm:mt-6 sm:pt-5 dark:border-zinc-800">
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

          {/* Category, Format & Sort Filters */}
          <div className="mt-3.5 flex flex-col gap-3 sm:mt-4">
            {visibleCategories.length > 0 && (
              <div>
                <div className="mb-1.5 text-[11px] font-semibold text-zinc-500 sm:hidden dark:text-zinc-400">
                  课程分类（左右滑动筛选）
                </div>
                <div className="no-scrollbar flex w-full min-w-0 max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:gap-2 sm:overflow-visible sm:pb-0">
                  <span className="hidden text-xs font-medium text-zinc-500 sm:inline dark:text-zinc-400">
                    课程分类：
                  </span>
                  <button
                    type="button"
                    aria-pressed={selectedCategory === 'all'}
                    onClick={() => setSelectedCategory('all')}
                    className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors sm:min-h-0 sm:max-w-full sm:py-1 ${
                      selectedCategory === 'all'
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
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
                      className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors sm:min-h-0 sm:max-w-full sm:py-1 ${
                        selectedCategory === String(cat.id)
                          ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                          : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                      }`}
                    >
                      <span>{cat.name}</span>
                      {typeof cat.resource_count === 'number' && (
                        <span className="shrink-0 tabular-nums opacity-75">{cat.resource_count}</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-3 border-t border-zinc-100/90 pt-3 lg:flex-row lg:items-center lg:justify-between dark:border-zinc-800/80">
              <div className="no-scrollbar flex w-full min-w-0 max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:gap-2 sm:overflow-visible sm:pb-0">
                <span className="shrink-0 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  格式：
                </span>
                {TYPE_FILTERS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={selectedType === t.id}
                    onClick={() => setSelectedType(t.id)}
                    className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors sm:min-h-0 sm:px-3 sm:py-1 ${
                      selectedType === t.id
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex min-w-0 flex-wrap items-center gap-2 lg:shrink-0">
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  <ArrowUpDown className="h-3.5 w-3.5" />
                  <span>排序：</span>
                </span>
                <div
                  role="group"
                  aria-label="资料排序方式"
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

                {hasFilter && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-xl border border-indigo-200 bg-indigo-50/90 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition-colors hover:border-indigo-300 hover:bg-indigo-100 active:scale-[0.98] dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:border-indigo-500 dark:hover:bg-indigo-900/60"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>一键清空筛选</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Resource grid */}
      <div className="mt-7">
        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-52 animate-pulse rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
              />
            ))}
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50/80 p-10 text-center dark:border-rose-900/70 dark:bg-rose-950/30"
          >
            <AlertCircle className="mx-auto h-10 w-10 text-rose-500 dark:text-rose-400" />
            <p className="mt-3 text-sm font-semibold text-rose-800 dark:text-rose-200">
              资料库加载失败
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
        ) : filteredResources.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center sm:p-14 dark:border-zinc-700 dark:bg-zinc-900">
            <FolderDown className="mx-auto h-10 w-10 text-zinc-300 dark:text-zinc-600" />
            <p className="mt-3 text-sm font-medium text-zinc-700 dark:text-zinc-300">
              当前条件下暂无可下载资料
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              可以切换年级/格式筛选，或清除关键词查看全部资料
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
            {filteredResources.map((res) => (
              <ResourceCard
                key={res.id}
                resource={res}
                onPreview={(r) => setPreviewResource(r)}
                onDownloaded={() =>
                  setResources((prev) =>
                    prev.map((item) =>
                      item.id === res.id ? { ...item, downloads: item.downloads + 1 } : item
                    )
                  )
                }
              />
            ))}
          </div>
        )}
      </div>

      <PreviewModal resource={previewResource} onClose={() => setPreviewResource(null)} />
    </div>
  );
}
