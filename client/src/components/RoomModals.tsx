import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FolderDown,
  Gamepad2,
  Paperclip,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { api, FILE_TYPE_META, formatBytes, formatDate, getNoteDownloadUrl } from '../lib/api';
import { EDITION } from '../lib/editionConfig';
import { useApp } from '../context/AppContext';
import type { Category, GameItem, NoteSummary, ResourceItem } from '../types';
import { FileIcon } from './FileIcon';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { PreviewModal } from './PreviewModal';

export type ActiveRoomModal = null | 'bookshelf' | 'desk' | 'games';

type GradeFilter = 'all' | 'grade3' | 'grade2' | 'grade1' | 'other';

interface GradeFilterOption {
  id: GradeFilter;
  icon: PixelUiIconName;
  bookshelfLabel: string;
  deskLabel: string;
  allCatLabel: string;
}

const GRADE_FILTER_OPTIONS: GradeFilterOption[] = [
  {
    id: 'all',
    icon: 'books',
    bookshelfLabel: '全部资料',
    deskLabel: '全部笔记',
    allCatLabel: '全部分类',
  },
  {
    id: 'grade3',
    icon: 'crown',
    bookshelfLabel: '大三核心课',
    deskLabel: '大三核心课',
    allCatLabel: '全部大三课程',
  },
  {
    id: 'grade2',
    icon: 'book',
    bookshelfLabel: '大二核心课',
    deskLabel: '大二核心课',
    allCatLabel: '全部大二课程',
  },
  {
    id: 'grade1',
    icon: 'spring',
    bookshelfLabel: '大一基础课',
    deskLabel: '大一基础课',
    allCatLabel: '全部大一课程',
  },
  {
    id: 'other',
    icon: 'notes',
    bookshelfLabel: '综合与归档',
    deskLabel: '综合与归档',
    allCatLabel: '全部综合归档',
  },
];

function matchesGrade(categoryName: string | null | undefined, grade: GradeFilter): boolean {
  const name = (categoryName || '').trim();
  if (grade === 'all') return true;
  if (grade === 'grade3') return name.startsWith('大三');
  if (grade === 'grade2') return name.startsWith('大二');
  if (grade === 'grade1') return name.startsWith('大一');
  return !name.startsWith('大三') && !name.startsWith('大二') && !name.startsWith('大一');
}

function getGradePrefixIcon(categoryName: string): PixelUiIconName | null {
  const name = categoryName.trim();
  if (name.startsWith('大三')) return 'crown';
  if (name.startsWith('大二')) return 'book';
  if (name.startsWith('大一')) return 'spring';
  return null;
}

interface RoomModalsProps {
  active: ActiveRoomModal;
  onClose: () => void;
  onOpenCSQuiz?: () => void;
  onOpenPomodoro?: () => void;
}

export function RoomModals({ active, onClose, onOpenCSQuiz, onOpenPomodoro }: RoomModalsProps) {
  const { notify } = useApp();
  const [notes, setNotes] = useState<NoteSummary[]>([]);
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [games, setGames] = useState<GameItem[]>([]);
  const [loading, setLoading] = useState(false);

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [gradeFilter, setGradeFilter] = useState<GradeFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<number | 'all'>('all');
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [previewResource, setPreviewResource] = useState<ResourceItem | null>(null);
  const [previewImage, setPreviewImage] = useState<{ src: string; alt?: string } | null>(null);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape' && !previewResource && !previewImage) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, onClose, previewResource, previewImage]);

  useEffect(() => {
    if (!active) {
      setPreviewResource(null);
      setPreviewImage(null);
      return;
    }
    setQuery('');
    setTypeFilter('all');
    setGradeFilter('all');
    setCategoryFilter('all');
    setPreviewResource(null);
    setPreviewImage(null);
    setLoading(true);

    if (active === 'bookshelf') {
      Promise.all([
        api.getResources().catch(() => [] as ResourceItem[]),
        api.getCategories().catch(() => [] as Category[]),
      ])
        .then(([resList, catList]) => {
          setResources(resList);
          setCategories(catList);
        })
        .finally(() => setLoading(false));
    } else if (active === 'desk') {
      Promise.all([
        api.getNotes({ status: 'published' }).catch(() => [] as NoteSummary[]),
        api.getCategories().catch(() => [] as Category[]),
      ])
        .then(([noteList, catList]) => {
          setNotes(noteList);
          setCategories(catList);
        })
        .finally(() => setLoading(false));
    } else if (active === 'games') {
      api
        .getGames()
        .then(setGames)
        .catch(() => setGames([]))
        .finally(() => setLoading(false));
    }
  }, [active]);

  const categoryNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const cat of categories) {
      map.set(cat.id, cat.name);
    }
    return map;
  }, [categories]);

  const gradeCounts = useMemo(() => {
    const counts: Record<GradeFilter, number> = {
      all: 0,
      grade3: 0,
      grade2: 0,
      grade1: 0,
      other: 0,
    };
    const items = active === 'bookshelf' ? resources : active === 'desk' ? notes : [];
    for (const item of items) {
      const catName =
        item.category_name ||
        (item.category_id != null ? categoryNameById.get(item.category_id) : '') ||
        '';
      const trimmed = catName.trim();
      counts.all += 1;
      if (trimmed.startsWith('大三')) counts.grade3 += 1;
      else if (trimmed.startsWith('大二')) counts.grade2 += 1;
      else if (trimmed.startsWith('大一')) counts.grade1 += 1;
      else counts.other += 1;
    }
    return counts;
  }, [active, resources, notes, categoryNameById]);

  if (!active) return null;

  const filteredResources = resources.filter((r) => {
    const resolvedCatName =
      r.category_name || (r.category_id != null ? categoryNameById.get(r.category_id) : '');
    const matchGrade = matchesGrade(resolvedCatName, gradeFilter);
    const matchType = typeFilter === 'all' || r.file_type === typeFilter;
    const matchCat = categoryFilter === 'all' || r.category_id === categoryFilter;
    const kw = query.trim().toLowerCase();
    const matchQuery =
      !kw ||
      r.title.toLowerCase().includes(kw) ||
      r.original_name.toLowerCase().includes(kw) ||
      r.description.toLowerCase().includes(kw) ||
      (resolvedCatName || '').toLowerCase().includes(kw);
    return matchGrade && matchType && matchCat && matchQuery;
  });

  const filteredNotes = notes.filter((n) => {
    const resolvedCatName =
      n.category_name || (n.category_id != null ? categoryNameById.get(n.category_id) : '');
    const matchGrade = matchesGrade(resolvedCatName, gradeFilter);
    const matchCat = categoryFilter === 'all' || n.category_id === categoryFilter;
    const kw = query.trim().toLowerCase();
    const matchQuery =
      !kw ||
      n.title.toLowerCase().includes(kw) ||
      n.summary.toLowerCase().includes(kw) ||
      (resolvedCatName || '').toLowerCase().includes(kw) ||
      n.tags.some((t) => t.toLowerCase().includes(kw));
    return matchGrade && matchCat && matchQuery;
  });

  const visibleCategories = categories.filter((c) => {
    if (!matchesGrade(c.name, gradeFilter)) return false;
    return active === 'bookshelf'
      ? resources.some((r) => r.category_id === c.id)
      : notes.some((n) => n.category_id === c.id);
  });

  const visibleGradeOptions = GRADE_FILTER_OPTIONS.filter(
    (g) => g.id !== 'other' || gradeCounts.other > 0 || gradeFilter === 'other'
  );
  const currentGradeMeta =
    GRADE_FILTER_OPTIONS.find((g) => g.id === gradeFilter) || GRADE_FILTER_OPTIONS[0];
  const hasFilter = Boolean(
    query.trim() ||
      gradeFilter !== 'all' ||
      categoryFilter !== 'all' ||
      (active === 'bookshelf' && typeFilter !== 'all')
  );

  const handleSelectGrade = (grade: GradeFilter) => {
    setGradeFilter(grade);
    setCategoryFilter('all');
  };

  const clearFilters = () => {
    setQuery('');
    setTypeFilter('all');
    setGradeFilter('all');
    setCategoryFilter('all');
  };

  const handleCopyAccount = async (game: GameItem) => {
    if (!game.account_id) return;
    try {
      await navigator.clipboard.writeText(game.account_id);
      setCopiedId(game.id);
      notify(`已复制 ${game.name} 账号：${game.account_id}`);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      notify('复制失败，请手动选中复制', 'error');
    }
  };

  const modalHeader = {
    bookshelf: {
      icon: FolderDown,
      title: EDITION.isPureGame ? '小屋书架 · 资料与文档下载' : '东东的书架 · 资料与文档下载',
      subtitle: 'PDF / Word / PPT / 图片 / 压缩包均可直接预览或一键下载',
      fullLink: '/resources',
      fullLinkLabel: '打开完整资料库',
      accentBg: 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300',
    },
    desk: {
      icon: BookOpen,
      title: EDITION.isPureGame ? '小屋书桌 · 在线学习笔记' : '东东的书桌 · 在线学习笔记',
      subtitle: '点击「深度阅读器」直达目录导航、代码一键复制与 Markdown / PDF 导出',
      fullLink: '/notes',
      fullLinkLabel: '打开全部笔记页',
      accentBg: 'bg-indigo-100 text-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300',
    },
    games: {
      icon: Gamepad2,
      title: EDITION.isPureGame ? '复古游戏机 · 账号名片与截图墙' : '东东的游戏机 · 账号名片与截图墙',
      subtitle: '欢迎复制 UID / 好友码加我一起开黑！点击截图可放大查看',
      fullLink: '/games',
      fullLinkLabel: '独立游戏墙页面',
      accentBg: 'bg-rose-100 text-rose-900 dark:bg-rose-950/60 dark:text-rose-300',
    },
  }[active];

  const HeaderIcon = modalHeader.icon;

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={modalHeader.title}
        data-room-inline-dialog="room-modals"
        data-px-theme="cabin"
        className="safe-pt safe-pb fixed inset-0 z-40 flex items-center justify-center bg-black/58 p-2 sm:p-4"
        onClick={onClose}
      >
        <div
          className="px-modal max-h-[96dvh] w-full max-w-4xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="px-modal-head flex-wrap [@media(max-height:660px)]:!py-1.5">
            <div className="flex items-center gap-2.5">
              <HeaderIcon className="h-4 w-4 shrink-0 text-[#f5cd6e]" />
              <h2 className="text-sm font-black sm:text-base">
                {modalHeader.title}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {EDITION.hasStudyFeatures && onOpenPomodoro && active !== 'games' && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPomodoro();
                  }}
                  className="px-btn"
                >
                  <PixelUiIcon name="clock" size={14} />
                  <span>番茄钟</span>
                </button>
              )}
              {EDITION.hasStudyFeatures && onOpenCSQuiz && active !== 'games' && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenCSQuiz();
                  }}
                  title="打开计科期末刷题擂台 · 100 道计科期末真题"
                  aria-label="刷题擂台 · 100 道计科期末真题"
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border-2 border-indigo-600 bg-gradient-to-b from-indigo-500 to-indigo-700 px-2.5 py-1.5 text-xs font-black text-white shadow-xs transition hover:brightness-110"
                >
                  <PixelUiIcon name="trophy" size={14} />
                  <span>刷题擂台 · 100 道计科期末真题</span>
                </button>
              )}
              {EDITION.hasStudyFeatures && (
                <Link
                  to={modalHeader.fullLink}
                  onClick={onClose}
                  className="stardew-btn inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-black"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  {modalHeader.fullLinkLabel}
                </Link>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭"
                className="px-close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Search / Filter bar for bookshelf & desk */}
          {active !== 'games' && (
            <div className="shrink-0 space-y-2 border-b border-[#d4a66a] bg-[#fbf0d6] px-4 py-2.5 sm:px-5 sm:py-3 [@media(max-height:660px)]:space-y-1.5 [@media(max-height:660px)]:px-3 [@media(max-height:660px)]:py-2">
              {/* Grade Quick-Filter Chips (大三 / 大二 / 大一) */}
              <div className="flex flex-wrap items-center gap-1.5">
                {visibleGradeOptions.map((grade) => {
                  const isActive = gradeFilter === grade.id;
                  const label = active === 'bookshelf' ? grade.bookshelfLabel : grade.deskLabel;
                  const count = gradeCounts[grade.id];
                  const inactiveStyle =
                    grade.id === 'grade3'
                      ? 'border border-amber-600/70 bg-amber-100/90 text-amber-950 hover:bg-amber-200/80'
                      : grade.id === 'grade2'
                        ? 'border border-sky-600/60 bg-sky-50/95 text-sky-950 hover:bg-sky-100'
                        : grade.id === 'grade1'
                          ? 'border border-emerald-600/60 bg-emerald-50/95 text-emerald-950 hover:bg-emerald-100'
                          : 'border border-[#c89454] bg-[#fffaf0] text-[#6b3e1f] hover:bg-[#fcecc9]';
                  const activeStyle =
                    grade.id === 'grade2'
                      ? 'border-2 border-sky-900 bg-sky-600 text-white shadow-2xs'
                      : grade.id === 'grade1'
                        ? 'border-2 border-emerald-900 bg-emerald-600 text-white shadow-2xs'
                        : 'border-2 border-[#593318] bg-[#f3b94c] text-[#3d2210] shadow-2xs';
                  return (
                    <button
                      key={grade.id}
                      type="button"
                      onClick={() => handleSelectGrade(grade.id)}
                      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-black transition-all ${
                        isActive ? activeStyle : inactiveStyle
                      }`}
                    >
                      <PixelUiIcon name={grade.icon} size={13} />
                      <span>{label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none font-extrabold tabular-nums ${
                          isActive
                            ? grade.id === 'grade2' || grade.id === 'grade1'
                              ? 'bg-white/25 text-white'
                              : 'bg-[#593318]/15 text-[#3d2210]'
                            : 'bg-black/10 text-current'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}

                {hasFilter && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="ml-auto inline-flex items-center gap-1 rounded-lg border border-[#c89454] bg-[#fffaf0] px-2 py-1 text-[11px] font-bold text-[#754822] transition-colors hover:bg-[#fcecc9]"
                  >
                    <X className="h-3 w-3" />
                    重置筛选
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[190px] flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8c5a2b]" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={
                      active === 'bookshelf'
                        ? '搜索资料名称、学科分类或文件格式...'
                        : '搜索笔记标题、学科分类、摘要或标签...'
                    }
                    className="w-full rounded-xl border-2 border-[#b8864b] bg-[#fffaf0] py-1.5 pr-3 pl-9 text-sm text-[#3d2210] outline-none placeholder:text-[#9c7248] focus:border-[#593318]"
                  />
                </div>

                {active === 'bookshelf' && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      ['all', '全部格式'],
                      ['pdf', 'PDF'],
                      ['word', 'Word'],
                      ['ppt', 'PPT'],
                      ['image', '图片'],
                      ['archive', '压缩包'],
                    ].map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setTypeFilter(id)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                          typeFilter === id
                            ? 'border-2 border-[#593318] bg-[#f3b94c] text-[#3d2210]'
                            : 'border border-[#c89454] bg-[#fff8e7] text-[#6b3e1f] hover:bg-[#fcecc9]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}

                <span className="rounded-lg border border-[#d4a66a] bg-[#fff8e7] px-2 py-1 text-[11px] font-extrabold tabular-nums text-[#754822]">
                  {active === 'bookshelf'
                    ? `共 ${filteredResources.length} 份资料`
                    : `共 ${filteredNotes.length} 篇笔记`}
                </span>
              </div>

              {/* Subject / Course Category Chips (scoped to active grade filter) */}
              {visibleCategories.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter('all')}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-black transition-colors ${
                      categoryFilter === 'all'
                        ? 'border-2 border-[#593318] bg-[#fde08d] text-[#3d2210]'
                        : 'border border-[#c89454] bg-[#fffaf0] text-[#6b3e1f] hover:bg-[#fcecc9]'
                    }`}
                  >
                    <PixelUiIcon name={currentGradeMeta.icon} size={12} />
                    <span>
                      {currentGradeMeta.allCatLabel} ({gradeCounts[gradeFilter]})
                    </span>
                  </button>
                  {visibleCategories.map((cat) => {
                    const count =
                      active === 'bookshelf'
                        ? resources.filter((r) => r.category_id === cat.id).length
                        : notes.filter((n) => n.category_id === cat.id).length;
                    const isJunior = cat.name.startsWith('大三');
                    const isSophomore = cat.name.startsWith('大二');
                    const isFreshman = cat.name.startsWith('大一');
                    const isActive = categoryFilter === cat.id;
                    const prefixIcon = getGradePrefixIcon(cat.name);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategoryFilter(cat.id)}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-black transition-colors ${
                          isActive
                            ? 'border-2 border-[#593318] bg-[#f3b94c] text-[#3d2210]'
                            : isJunior
                              ? 'border border-amber-600/70 bg-amber-100/90 text-amber-950 hover:bg-amber-200/80'
                              : isSophomore
                                ? 'border border-sky-600/50 bg-sky-50/90 text-sky-950 hover:bg-sky-100'
                                : isFreshman
                                  ? 'border border-emerald-600/50 bg-emerald-50/90 text-emerald-950 hover:bg-emerald-100'
                                  : 'border border-[#c89454] bg-[#fffaf0] text-[#6b3e1f] hover:bg-[#fcecc9]'
                        }`}
                      >
                        {prefixIcon && <PixelUiIcon name={prefixIcon} size={12} />}
                        <span>
                          {cat.name} ({count})
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Scrollable Body */}
          <div className="min-h-0 flex-1 overflow-y-auto bg-[#fbf3df] p-4 text-[#3d2210] sm:p-5 [@media(max-height:660px)]:p-3">
            {loading ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-32 animate-pulse rounded-xl bg-zinc-200/70 dark:bg-zinc-800" />
                ))}
              </div>
            ) : active === 'bookshelf' ? (
              filteredResources.length === 0 ? (
                <div className="py-12 text-center text-sm text-zinc-500">
                  <p>书架上暂时没有符合条件的资料，可在管理后台上传 PDF / Word / PPT / 图片等文件！</p>
                  {hasFilter && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="stardew-btn mt-3 inline-flex items-center gap-1 rounded-lg px-3.5 py-1.5 text-xs font-black"
                    >
                      查看全部资料
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {filteredResources.map((res) => {
                    const meta = FILE_TYPE_META[res.file_type] || FILE_TYPE_META.other;
                    return (
                      <div
                        key={res.id}
                        className="flex flex-col justify-between rounded-xl border-2 border-[#c89454] bg-[#fffaf0] p-4 transition-colors hover:border-[#593318]"
                      >
                        <div>
                          <div className="flex items-start gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#d4a66a] bg-[#f7e7c4]">
                              <FileIcon type={res.file_type} className="h-5 w-5" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className={`rounded border px-1.5 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}>
                                  {meta.label}
                                </span>
                                {res.category_name && (
                                  <span className="rounded border border-[#d4a66a] bg-[#f7e7c4] px-1.5 py-0.5 text-[10px] font-extrabold text-[#593318]">
                                    {res.category_name}
                                  </span>
                                )}
                                <span className="text-xs font-semibold text-[#8c5a2b]">{formatBytes(res.file_size)}</span>
                              </div>
                              <h3 className="mt-1 truncate text-sm font-black text-[#3d2210]">
                                {res.title}
                              </h3>
                              <p className="truncate text-xs text-[#7c5029]">{res.original_name}</p>
                            </div>
                          </div>
                          {res.description && (
                            <p className="mt-2.5 line-clamp-2 text-xs text-[#6b4423]">
                              {res.description}
                            </p>
                          )}
                        </div>

                        <div className="mt-3.5 flex items-center gap-2 border-t border-[#e5c998] pt-3">
                          {meta.canPreview && (
                            <button
                              type="button"
                              onClick={() => setPreviewResource(res)}
                              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border-2 border-[#b8864b] bg-[#fff5db] px-3 py-1.5 text-xs font-bold text-[#451a03] hover:bg-[#fcecc9]"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              在线预览
                            </button>
                          )}
                          <a
                            href={res.download_url}
                            download
                            className="stardew-btn inline-flex flex-1 items-center justify-center gap-1 rounded-lg px-3 py-1.5 text-xs font-black"
                          >
                            <Download className="h-3.5 w-3.5" />
                            下载 ({res.downloads})
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : active === 'desk' ? (
              filteredNotes.length === 0 ? (
                <div className="py-12 text-center text-sm text-zinc-500">
                  <p>书桌上还没有匹配的笔记。</p>
                  {hasFilter && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="stardew-btn mt-3 inline-flex items-center gap-1 rounded-lg px-3.5 py-1.5 text-xs font-black"
                    >
                      查看全部笔记
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredNotes.map((note) => (
                    <div
                      key={note.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border-2 border-[#c89454] bg-[#fffaf0] p-4 transition-colors hover:border-[#593318] sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          {note.category_name && (
                            <span className="rounded border border-[#d4a66a] bg-[#f7e7c4] px-2 py-0.5 font-bold text-[#593318]">
                              {note.category_name}
                            </span>
                          )}
                          {note.attachment_count > 0 && (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800">
                              <Paperclip className="h-3 w-3" />
                              {note.attachment_count} 个附件
                            </span>
                          )}
                          <span className="text-[#8c5a2b]">{formatDate(note.updated_at)}</span>
                        </div>
                        <Link
                          to={`/notes/${note.id}`}
                          onClick={onClose}
                          className="mt-1.5 block text-base font-black text-[#3d2210] hover:text-[#9a3412]"
                        >
                          {note.title}
                        </Link>
                        {note.summary && (
                          <p className="mt-1 line-clamp-2 text-xs text-[#6b4423]">
                            {note.summary}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <a
                          href={getNoteDownloadUrl(note.id)}
                          download={`${note.title}.md`}
                          className="inline-flex items-center gap-1 rounded-lg border-2 border-[#b8864b] bg-[#fff5db] px-3 py-1.5 text-xs font-bold text-[#451a03] hover:bg-[#fcecc9]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          下载 .md
                        </a>
                        <Link
                          to={`/notes/${note.id}`}
                          onClick={onClose}
                          title="进入沉浸深度阅读器（目录导航 · 阅读进度 · 代码一键复制）"
                          className="stardew-btn inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-black"
                        >
                          <PixelUiIcon name="guide" size={13} />
                          <span>深度阅读器</span>
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : games.length === 0 ? (
              <div className="py-12 text-center text-sm text-zinc-500">
                游戏机里还没有添加游戏名片，进入管理后台即可上传你的游戏账号截图！
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                {games.map((game) => (
                  <div
                    key={game.id}
                    className="overflow-hidden rounded-2xl border-2 border-[#c89454] bg-[#fffaf0] shadow-xs transition-all hover:border-[#593318]"
                  >
                    {game.screenshot_url ? (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewImage({
                            src: game.screenshot_url!,
                            alt: `${game.name} 账号截图`,
                          })
                        }
                        className="group relative block h-44 w-full overflow-hidden bg-zinc-900"
                      >
                        <img
                          src={game.screenshot_url}
                          alt={game.name}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                        <span className="absolute right-2.5 bottom-2.5 rounded-md bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white">
                          点击放大截图
                        </span>
                      </button>
                    ) : (
                      <div className="flex h-36 items-center justify-center bg-gradient-to-br from-rose-500/20 to-indigo-500/20 text-zinc-500">
                        <Gamepad2 className="h-10 w-10 opacity-40" />
                      </div>
                    )}

                    <div className="p-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-black text-[#3d2210]">
                          {game.name}
                        </h3>
                        <span className="rounded-md border border-[#d4a66a] bg-[#f7e7c4] px-2 py-0.5 text-[11px] font-bold text-[#593318]">
                          {game.platform}
                        </span>
                      </div>

                      {game.server_info && (
                        <p className="mt-1 flex items-center gap-1 text-xs font-bold text-[#9a3412]">
                          <Sparkles className="h-3 w-3" />
                          {game.server_info}
                        </p>
                      )}

                      {game.account_id && (
                        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border-2 border-[#d4a66a] bg-[#fbf0d6] px-3 py-2">
                          <div className="min-w-0">
                            <div className="text-[10px] font-bold uppercase text-[#8c5a2b]">
                              好友码 / 游戏 ID
                            </div>
                            <div className="truncate font-mono text-sm font-black text-[#3d2210]">
                              {game.account_id}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyAccount(game)}
                            className="stardew-btn inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-black"
                          >
                            {copiedId === game.id ? (
                              <>
                                <Check className="h-3.5 w-3.5" />
                                已复制
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                复制
                              </>
                            )}
                          </button>
                        </div>
                      )}

                      {game.description && (
                        <p className="mt-2.5 text-xs leading-relaxed text-[#6b4423]">
                          {game.description}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <PreviewModal
        resource={previewResource}
        imageUrl={previewImage}
        onClose={() => {
          setPreviewResource(null);
          setPreviewImage(null);
        }}
      />
    </>
  );
}
