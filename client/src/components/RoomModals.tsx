import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FolderDown,
  Gamepad2,
  Paperclip,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { api, FILE_TYPE_META, formatBytes, formatDate, getNoteDownloadUrl, isAbortError } from '../lib/api';
import { EDITION } from '../lib/editionConfig';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
import { useApp } from '../context/AppContext';
import type { Category, GameItem, NoteSummary, ResourceItem } from '../types';
import { FileIcon } from './FileIcon';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { PreviewModal, sanitizeSafeResourceUrl } from './PreviewModal';
import { inferEffectiveFileType } from './ResourceCard';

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

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])';

function getFocusableElements(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hidden && el.getClientRects().length > 0 && el.tabIndex >= 0
  );
}

interface RoomModalsProps {
  active: ActiveRoomModal;
  onClose: () => void;
  onOpenCSQuiz?: () => void;
  onOpenPomodoro?: () => void;
}

export function RoomModals({ active, onClose, onOpenCSQuiz, onOpenPomodoro }: RoomModalsProps) {
  const { notify } = useApp();
  const isOpen = Boolean(active);
  const [notes, setNotes] = useState<NoteSummary[]>([]);
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [games, setGames] = useState<GameItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [gradeFilter, setGradeFilter] = useState<GradeFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<number | 'all'>('all');
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [previewResource, setPreviewResource] = useState<ResourceItem | null>(null);
  const [previewImage, setPreviewImage] = useState<{ src: string; alt?: string } | null>(null);
  const dialogRootRef = useRef<HTMLDivElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const queryRef = useRef(query);
  const previewResourceRef = useRef(previewResource);
  const previewImageRef = useRef(previewImage);
  onCloseRef.current = onClose;
  queryRef.current = query;
  previewResourceRef.current = previewResource;
  previewImageRef.current = previewImage;
  const backdropDownRef = useRef(false);
  const copyTimerRef = useRef<number | null>(null);
  const copySeqRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      copySeqRef.current += 1;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const prevEl =
      typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    previousFocusRef.current = prevEl;

    const focusInitial = () => {
      const focusables = getFocusableElements(dialogRootRef.current);
      const target = closeButtonRef.current ?? focusables[0] ?? dialogRootRef.current;
      target?.focus({ preventScroll: true });
    };
    const rafId = window.requestAnimationFrame(focusInitial);

    return () => {
      window.cancelAnimationFrame(rafId);
      const restoreTarget = previousFocusRef.current;
      previousFocusRef.current = null;
      if (restoreTarget && restoreTarget.isConnected) {
        restoreTarget.focus({ preventScroll: true });
      }
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      backdropDownRef.current = false;
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) {
        return;
      }
      if (e.key === 'Tab' && !previewResourceRef.current && !previewImageRef.current) {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        const ownDialog = dialogRootRef.current;
        if (!ownDialog || !isElementTopmostDialog(ownDialog)) return;
        const focusables = getFocusableElements(ownDialog);
        if (focusables.length === 0) {
          e.preventDefault();
          ownDialog.focus({ preventScroll: true });
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const activeEl = document.activeElement as HTMLElement | null;
        if (!activeEl || !ownDialog.contains(activeEl)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
          return;
        }
        if (e.shiftKey && (activeEl === first || activeEl === ownDialog)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && activeEl === last) {
          e.preventDefault();
          first.focus();
        }
        return;
      }
      if (
        e.repeat ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        (typeof document !== 'undefined' && Boolean(document.fullscreenElement))
      ) {
        return;
      }
      if (e.key === 'Escape' && !previewResourceRef.current && !previewImageRef.current) {
        const ownDialog = dialogRootRef.current;
        if (ownDialog && !isElementTopmostDialog(ownDialog)) {
          return;
        }
        const activeEl =
          typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
        if (
          activeEl &&
          modalRef.current?.contains(activeEl) &&
          (activeEl.tagName === 'INPUT' ||
            activeEl.tagName === 'TEXTAREA' ||
            activeEl.tagName === 'SELECT' ||
            activeEl.isContentEditable)
        ) {
          e.preventDefault();
          e.stopPropagation();
          if (queryRef.current.length > 0) {
            setQuery('');
          } else {
            activeEl.blur();
          }
          return;
        }
        if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
          e.preventDefault();
          e.stopPropagation();
          modalRef.current.removeAttribute('data-px-fullscreen');
          const fsBtn = modalRef.current.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          fsBtn?.setAttribute('aria-pressed', 'false');
          window.requestAnimationFrame(() => {
            window.dispatchEvent(new Event('resize'));
          });
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen]);

  useEffect(() => {
    if (active !== 'games') {
      copySeqRef.current += 1;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      setCopiedId(null);
    }
    if (!active) {
      setPreviewResource(null);
      setPreviewImage(null);
      setLoadError(null);
      return;
    }
    setQuery('');
    setTypeFilter('all');
    setGradeFilter('all');
    setCategoryFilter('all');
    setPreviewResource(null);
    setPreviewImage(null);
  }, [active]);

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);

    if (active === 'bookshelf') {
      Promise.all([
        api.getResources({}, { signal: controller.signal }),
        api.getCategories({ publicOnly: true, signal: controller.signal }).catch((err: unknown) => {
          if (controller.signal.aborted || isAbortError(err)) throw err;
          return [] as Category[];
        }),
      ])
        .then(([resList, catList]) => {
          if (controller.signal.aborted) return;
          setResources(resList);
          setCategories(catList);
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted || isAbortError(err)) return;
          setResources([]);
          setCategories([]);
          setLoadError(err instanceof Error ? err.message : '加载书架资料失败，请稍后重试');
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    } else if (active === 'desk') {
      Promise.all([
        api.getNotes({ status: 'published' }, { signal: controller.signal }),
        api.getCategories({ publicOnly: true, signal: controller.signal }).catch((err: unknown) => {
          if (controller.signal.aborted || isAbortError(err)) throw err;
          return [] as Category[];
        }),
      ])
        .then(([noteList, catList]) => {
          if (controller.signal.aborted) return;
          setNotes(noteList);
          setCategories(catList);
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted || isAbortError(err)) return;
          setNotes([]);
          setCategories([]);
          setLoadError(err instanceof Error ? err.message : '加载学习笔记失败，请稍后重试');
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    } else if (active === 'games') {
      api
        .getGames({ signal: controller.signal })
        .then((gameList) => {
          if (controller.signal.aborted) return;
          setGames(gameList);
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted || isAbortError(err)) return;
          setGames([]);
          setLoadError(err instanceof Error ? err.message : '加载游戏账号名片失败，请稍后重试');
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }

    return () => {
      controller.abort();
    };
  }, [active, reloadTick]);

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
    const matchType = typeFilter === 'all' || inferEffectiveFileType(r) === typeFilter;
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
    searchInputRef.current?.focus({ preventScroll: true });
  };

  const handleCopyAccount = async (game: GameItem) => {
    if (!game.account_id) return;
    const seq = ++copySeqRef.current;
    let copied = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(game.account_id);
        copied = true;
      } catch {
        copied = false;
      }
    }
    if (!mountedRef.current || seq !== copySeqRef.current) return;
    if (!copied) {
      const textarea = document.createElement('textarea');
      try {
        textarea.value = game.account_id;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        textarea.style.pointerEvents = 'none';
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      } finally {
        if (textarea.parentNode) {
          textarea.parentNode.removeChild(textarea);
        }
      }
    }
    if (!mountedRef.current || seq !== copySeqRef.current) return;
    if (copied) {
      setCopiedId(game.id);
      notify(`已复制 ${game.name} 账号：${game.account_id}`);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        if (mountedRef.current && seq === copySeqRef.current) {
          setCopiedId(null);
        }
      }, 2000);
    } else {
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
      accentBg: 'bg-[#F8F3E8] text-[#1F1B16]',
    },
    desk: {
      icon: BookOpen,
      title: EDITION.isPureGame ? '小屋书桌 · 冒险手账' : '东东的书桌 · 在线学习笔记',
      subtitle: '点击「深度阅读器」直达目录导航、代码一键复制与 Markdown / PDF 导出',
      fullLink: '/notes',
      fullLinkLabel: '打开全部笔记页',
      accentBg: 'bg-[#F8F3E8] text-[#1F1B16]',
    },
    games: {
      icon: Gamepad2,
      title: EDITION.isPureGame ? '复古游戏机 · 账号名片与截图墙' : '东东的游戏机 · 账号名片与截图墙',
      subtitle: '欢迎复制 UID / 好友码加我一起开黑！点击截图可放大查看',
      fullLink: '/games',
      fullLinkLabel: '独立游戏墙页面',
      accentBg: 'bg-[#F8F3E8] text-[#1F1B16]',
    },
  }[active];

  const HeaderIcon = modalHeader.icon;

  if (typeof document === 'undefined') return null;

  return createPortal(
    <>
      <div
        ref={dialogRootRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={modalHeader.title}
        data-room-inline-dialog="room-modals"
        data-px-theme="cabin"
        className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/58 outline-none"
        onMouseDown={(e) => {
          backdropDownRef.current =
            e.button === 0 &&
            e.target === e.currentTarget &&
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
            onClose();
          }
        }}
      >
        <div
          ref={modalRef}
          className="px-modal max-h-[min(96dvh,100%)] w-full max-w-4xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="px-modal-head flex-nowrap !px-2.5 sm:!px-4 [@media(min-height:481px)_and_(max-height:660px)]:!py-1.5 [@media(max-height:480px)]:!py-1">
            <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2.5">
              <HeaderIcon className="h-4 w-4 shrink-0 text-[#f5cd6e]" />
              <h2 className="truncate text-sm font-black sm:text-base">
                {modalHeader.title}
              </h2>
            </div>

            <div className="flex shrink-0 flex-nowrap items-center gap-1 sm:gap-1.5">
              {EDITION.hasStudyFeatures && onOpenPomodoro && active !== 'games' && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPomodoro();
                  }}
                  title="番茄钟"
                  aria-label="番茄钟"
                  className="px-btn !px-2 sm:!px-3"
                >
                  <PixelUiIcon name="clock" size={14} />
                  <span className="hidden sm:inline">番茄钟</span>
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
                  aria-label="刷题擂台"
                  className="px-btn px-btn-accent whitespace-nowrap !px-2 sm:!px-3"
                >
                  <PixelUiIcon name="trophy" size={14} />
                  <span className="hidden sm:inline">
                    刷题擂台 · 100 道计科期末真题
                  </span>
                </button>
              )}
              {EDITION.hasStudyFeatures && (
                <Link
                  to={modalHeader.fullLink}
                  onClick={onClose}
                  className="px-btn whitespace-nowrap !px-2 sm:!px-3"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{modalHeader.fullLinkLabel}</span>
                  <span className="sm:hidden">完整页</span>
                </Link>
              )}
              <button
                ref={closeButtonRef}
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
            <div className="editorial-surface shrink-0 space-y-2 border-b border-[#d4c3a3] bg-[#F8F3E8] px-4 py-2.5 text-[#1F1B16] sm:px-5 sm:py-3 [@media(max-height:660px)]:space-y-1.5 [@media(max-height:660px)]:px-3 [@media(min-height:481px)_and_(max-height:660px)]:py-2 [@media(max-height:480px)]:py-1">
              {/* Grade Quick-Filter Chips (大三 / 大二 / 大一) */}
              <div className="flex flex-wrap items-center gap-1.5">
                {visibleGradeOptions.map((grade) => {
                  const isActive = gradeFilter === grade.id;
                  const label = active === 'bookshelf' ? grade.bookshelfLabel : grade.deskLabel;
                  const count = gradeCounts[grade.id];
                  const inactiveStyle =
                    grade.id === 'grade3'
                      ? 'border border-[#b8864b] bg-[#FFFDF8] text-[#593318] hover:bg-[#f3e6cc]'
                      : grade.id === 'grade2'
                        ? 'border border-[#6a8fa5] bg-[#FFFDF8] text-[#1f445c] hover:bg-[#eaf2f7]'
                        : grade.id === 'grade1'
                          ? 'border border-[#5c8f73] bg-[#FFFDF8] text-[#1e5237] hover:bg-[#e8f4ec]'
                          : 'border border-[#cbb899] bg-[#FFFDF8] text-[#4a3520] hover:bg-[#f3e6cc]';
                  const activeStyle =
                    grade.id === 'grade2'
                      ? 'border-2 border-[#1F1B16] bg-[#2a5c78] text-[#FFFDF8]'
                      : grade.id === 'grade1'
                        ? 'border-2 border-[#1F1B16] bg-[#1e6b52] text-[#FFFDF8]'
                        : 'border-2 border-[#1F1B16] bg-[#e5a93c] text-[#1F1B16]';
                  return (
                    <button
                      key={grade.id}
                      type="button"
                      onClick={() => handleSelectGrade(grade.id)}
                      className={`inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-1 text-xs font-bold transition-colors ${
                        isActive ? activeStyle : inactiveStyle
                      }`}
                    >
                      <PixelUiIcon name={grade.icon} size={13} />
                      <span>{label}</span>
                      <span
                        className={`px-1.5 py-0.5 text-[11px] leading-none font-bold tabular-nums ${
                          isActive
                            ? grade.id === 'grade2' || grade.id === 'grade1'
                              ? 'bg-white/20 text-[#FFFDF8]'
                              : 'bg-[#1F1B16]/12 text-[#1F1B16]'
                            : 'bg-[#1F1B16]/8 text-current'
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
                    className="px-btn ml-auto !min-h-[26px] !px-2 text-[11px]"
                  >
                    <X className="h-3 w-3" />
                    <span>重置筛选</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[190px] flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7c5c39]" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    aria-label={
                      active === 'bookshelf' ? '搜索书架资料' : '搜索书桌笔记'
                    }
                    placeholder={
                      active === 'bookshelf'
                        ? '搜索资料名称、学科分类或文件格式...'
                        : '搜索笔记标题、学科分类、摘要或标签...'
                    }
                    className="w-full border-2 border-[#b8864b] bg-[#FFFDF8] py-1.5 pr-3 pl-9 text-sm text-[#1F1B16] outline-none placeholder:text-[#8c7355] focus:border-[#593318]"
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
                        className={`px-2.5 py-1 text-xs font-bold transition-colors ${
                          typeFilter === id
                            ? 'border-2 border-[#1F1B16] bg-[#e5a93c] text-[#1F1B16]'
                            : 'border border-[#cbb899] bg-[#FFFDF8] text-[#4a3520] hover:bg-[#f3e6cc]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}

                <span className="border border-[#cbb899] bg-[#FFFDF8] px-2 py-1 text-[11px] font-bold tabular-nums text-[#5c4328]">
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
                    className={`inline-flex shrink-0 items-center gap-1 px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      categoryFilter === 'all'
                        ? 'border-2 border-[#1F1B16] bg-[#f3d48c] text-[#1F1B16]'
                        : 'border border-[#cbb899] bg-[#FFFDF8] text-[#4a3520] hover:bg-[#f3e6cc]'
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
                        className={`inline-flex shrink-0 items-center gap-1 px-2.5 py-1 text-[11px] font-bold transition-colors ${
                          isActive
                            ? 'border-2 border-[#1F1B16] bg-[#e5a93c] text-[#1F1B16]'
                            : isJunior
                              ? 'border border-[#b8864b] bg-[#FFFDF8] text-[#593318] hover:bg-[#f3e6cc]'
                              : isSophomore
                                ? 'border border-[#6a8fa5] bg-[#FFFDF8] text-[#1f445c] hover:bg-[#eaf2f7]'
                                : isFreshman
                                  ? 'border border-[#5c8f73] bg-[#FFFDF8] text-[#1e5237] hover:bg-[#e8f4ec]'
                                  : 'border border-[#cbb899] bg-[#FFFDF8] text-[#4a3520] hover:bg-[#f3e6cc]'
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
          <div className="editorial-surface min-h-0 flex-1 overflow-y-auto bg-[#F8F3E8] p-4 text-[#1F1B16] sm:p-5 [@media(max-height:660px)]:p-3">
            {loading ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-32 border-2 border-[#d9ccb4] bg-[#EFE6D5] opacity-80"
                  />
                ))}
              </div>
            ) : loadError ? (
              <div
                role="alert"
                className="mx-auto my-6 max-w-md border-2 border-[#c2594b] bg-[#FFF5F3] p-6 text-center text-[#5c1e16]"
              >
                <AlertCircle className="mx-auto h-9 w-9 text-[#b93829]" aria-hidden="true" />
                <p className="mt-2.5 text-sm font-black">
                  {active === 'bookshelf'
                    ? '书架资料加载失败'
                    : active === 'desk'
                      ? '学习笔记加载失败'
                      : '游戏名片加载失败'}
                </p>
                <p className="mt-1 text-xs text-[#7a362c]">{loadError}</p>
                <button
                  type="button"
                  onClick={() => setReloadTick((t) => t + 1)}
                  className="px-btn px-btn-accent mt-4 inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>重新加载</span>
                </button>
              </div>
            ) : active === 'bookshelf' ? (
              filteredResources.length === 0 ? (
                <div className="py-12 text-center text-sm text-[#6b5a46]">
                  <p>
                    {EDITION.hasAdminFeatures
                      ? '书架上暂时没有符合条件的资料，可在管理后台上传 PDF / Word / PPT / 图片等文件！'
                      : '书架上暂时没有符合条件的资料。'}
                  </p>
                  {hasFilter && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="px-btn px-btn-accent mt-3"
                    >
                      查看全部资料
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {filteredResources.map((res) => {
                    const effectiveType = inferEffectiveFileType(res);
                    const meta = FILE_TYPE_META[effectiveType] || FILE_TYPE_META.other;
                    const safeViewUrl = sanitizeSafeResourceUrl(res.view_url, {
                      allowDataImage: effectiveType === 'image',
                    });
                    const safeDownloadUrl = sanitizeSafeResourceUrl(res.download_url);
                    const canPreview = Boolean(safeViewUrl) && meta.canPreview;
                    const hasDownloadUrl = Boolean(safeDownloadUrl);
                    return (
                      <div
                        key={res.id}
                        className="flex flex-col justify-between border-2 border-[#cbb899] bg-[#FFFDF8] p-4 text-[#1F1B16] transition-colors hover:border-[#593318]"
                      >
                        <div>
                          <div className="flex items-start gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center border border-[#d4c3a3] bg-[#F8F3E8]">
                              <FileIcon type={effectiveType} className="h-5 w-5" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className={`border px-1.5 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}>
                                  {meta.label}
                                </span>
                                {res.category_name && (
                                  <span className="border border-[#d4c3a3] bg-[#F8F3E8] px-1.5 py-0.5 text-[11px] font-bold text-[#593318]">
                                    {res.category_name}
                                  </span>
                                )}
                                <span className="text-xs font-semibold text-[#755a3b]">{formatBytes(res.file_size)}</span>
                              </div>
                              <h3 className="mt-1 truncate text-sm font-black text-[#1F1B16]">
                                {res.title}
                              </h3>
                              <p className="truncate text-xs text-[#6b5338]">{res.original_name}</p>
                            </div>
                          </div>
                          {res.description && (
                            <p className="mt-2.5 line-clamp-2 text-xs text-[#59432c]">
                              {res.description}
                            </p>
                          )}
                        </div>

                        <div className="mt-3.5 flex items-center gap-2 border-t border-[#e3d6be] pt-3">
                          {canPreview && (
                            <button
                              type="button"
                              onClick={() => setPreviewResource(res)}
                              className="px-btn flex-1 justify-center"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>在线预览</span>
                            </button>
                          )}
                          {hasDownloadUrl ? (
                            <a
                              href={safeDownloadUrl}
                              download={res.original_name || true}
                              className="px-btn px-btn-accent flex-1 justify-center"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span>下载 ({res.downloads})</span>
                            </a>
                          ) : (
                            <span className="inline-flex flex-1 items-center justify-center border-2 border-[#d4c3a3] bg-[#F1E8D8] px-3 py-1.5 text-xs font-bold text-[#755a3b]">
                              离线未收录
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : active === 'desk' ? (
              filteredNotes.length === 0 ? (
                <div className="py-12 text-center text-sm text-[#6b5a46]">
                  <p>书桌上还没有匹配的笔记。</p>
                  {hasFilter && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="px-btn px-btn-accent mt-3"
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
                      className="flex flex-col justify-between gap-3 border-2 border-[#cbb899] bg-[#FFFDF8] p-4 text-[#1F1B16] transition-colors hover:border-[#593318] sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          {note.category_name && (
                            <span className="border border-[#d4c3a3] bg-[#F8F3E8] px-2 py-0.5 font-bold text-[#593318]">
                              {note.category_name}
                            </span>
                          )}
                          {note.attachment_count > 0 && (
                            <span className="inline-flex items-center gap-1 border border-[#5c8f73]/60 bg-[#e8f4ec] px-2 py-0.5 font-semibold text-[#1e5237]">
                              <Paperclip className="h-3 w-3" />
                              {note.attachment_count} 个附件
                            </span>
                          )}
                          <span className="text-[#755a3b]">{formatDate(note.updated_at)}</span>
                        </div>
                        <Link
                          to={`/notes/${note.id}`}
                          onClick={onClose}
                          className="mt-1.5 block text-base font-black text-[#1F1B16] hover:text-[#9a3412]"
                        >
                          {note.title}
                        </Link>
                        {note.summary && (
                          <p className="mt-1 line-clamp-2 text-xs text-[#59432c]">
                            {note.summary}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <a
                          href={getNoteDownloadUrl(note.id)}
                          download={`${note.title}.md`}
                          className="px-btn"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>下载 .md</span>
                        </a>
                        <Link
                          to={`/notes/${note.id}`}
                          onClick={onClose}
                          title="进入沉浸深度阅读器（目录导航 · 阅读进度 · 代码一键复制）"
                          className="px-btn px-btn-accent whitespace-nowrap"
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
              <div className="py-12 text-center text-sm text-[#6b5a46]">
                {EDITION.hasAdminFeatures
                  ? '游戏机里还没有添加游戏名片，进入管理后台即可上传你的游戏账号截图！'
                  : '游戏机里还没有添加游戏名片。'}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                {games.map((game) => {
                  const safeScreenshotUrl = sanitizeSafeResourceUrl(game.screenshot_url, {
                    allowDataImage: true,
                  });
                  return (
                  <div
                    key={game.id}
                    className="overflow-hidden border-2 border-[#cbb899] bg-[#FFFDF8] text-[#1F1B16] transition-colors hover:border-[#593318]"
                  >
                    {safeScreenshotUrl ? (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewImage({
                            src: safeScreenshotUrl,
                            alt: `${game.name} 账号截图`,
                          })
                        }
                        className="group relative block h-44 w-full overflow-hidden bg-[#1F1B16]"
                      >
                        <img
                          src={safeScreenshotUrl}
                          alt={game.name}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                        <span className="absolute right-2.5 bottom-2.5 border border-[#d4a66a]/70 bg-[#1F1B16]/85 px-2 py-0.5 text-[11px] font-semibold text-[#FFFDF8]">
                          点击放大截图
                        </span>
                      </button>
                    ) : (
                      <div className="flex h-36 items-center justify-center bg-[#EFE6D5] text-[#7c5c39]">
                        <Gamepad2 className="h-10 w-10 opacity-45" />
                      </div>
                    )}

                    <div className="p-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-black text-[#1F1B16]">
                          {game.name}
                        </h3>
                        <span className="border border-[#d4c3a3] bg-[#F8F3E8] px-2 py-0.5 text-[11px] font-bold text-[#593318]">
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
                        <div className="mt-3 flex items-center justify-between gap-2 border-2 border-[#d4c3a3] bg-[#F8F3E8] px-3 py-2">
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold uppercase text-[#755a3b]">
                              好友码 / 游戏 ID
                            </div>
                            <div className="truncate font-mono text-sm font-black text-[#1F1B16]">
                              {game.account_id}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyAccount(game)}
                            className="px-btn px-btn-accent shrink-0"
                          >
                            {copiedId === game.id ? (
                              <>
                                <Check className="h-3.5 w-3.5" />
                                <span>已复制</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                <span>复制</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}

                      {game.description && (
                        <p className="mt-2.5 text-xs leading-relaxed text-[#59432c]">
                          {game.description}
                        </p>
                      )}
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="pixel-ui-scope" data-px-theme="cabin">
        <PreviewModal
          resource={previewResource}
          imageUrl={previewImage}
          onClose={() => {
            setPreviewResource(null);
            setPreviewImage(null);
          }}
        />
      </div>
    </>,
    document.body
  );
}
