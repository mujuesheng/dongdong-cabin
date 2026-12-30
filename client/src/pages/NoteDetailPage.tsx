import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import rehypeHighlight from 'rehype-highlight';
import {
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Calendar,
  ChevronDown,
  Clock,
  Download,
  Eye,
  FileText,
  Home,
  List,
  Paperclip,
  PenSquare,
  Share2,
  X,
} from 'lucide-react';
import { api, formatDate, getNoteDownloadUrl, isAbortError, IS_STATIC_MODE } from '../lib/api';
import { EDITION } from '../lib/editionConfig';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
import { useApp } from '../context/AppContext';
import type { NoteDetail, NoteSummary, ResourceItem } from '../types';
import { ResourceCard } from '../components/ResourceCard';
import { PreviewModal } from '../components/PreviewModal';
import { sanitizeMarkdownUrl } from '../components/MarkdownRenderer';

interface TocHeading {
  id: string;
  text: string;
  level: 1 | 2 | 3;
}

interface ReadingStats {
  totalCount: number;
  minutes: number;
}

function cleanHeadingMarkdown(raw: string): string {
  return raw
    .replace(/\s+#*$/, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\$([^$]+)\$/g, (_, m: string) =>
      m
        .replace(/\\to\b|\\rightarrow\b/g, '→')
        .replace(/\\times\b/g, '×')
        .replace(/\\cdot\b/g, '·')
        .replace(/\\text\{([^}]*)\}/g, '$1')
        .replace(/\\[a-zA-Z]+/g, '')
        .replace(/[{}]/g, '')
        .trim()
    )
    .replace(/[*_`~]/g, '')
    .trim();
}

function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\u4e00-\u9fa5a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function extractHeadings(markdown: string): TocHeading[] {
  const lines = markdown.split(/\r?\n/);
  const headings: TocHeading[] = [];
  const used = new Map<string, number>();
  let fenceChar: '`' | '~' | null = null;
  let fenceLen = 0;

  for (const line of lines) {
    if (fenceChar === null) {
      const openMatch = /^\s*(`{3,}|~{3,})(.*)$/.exec(line);
      if (openMatch) {
        const marker = openMatch[1];
        const char = marker[0] as '`' | '~';
        const info = openMatch[2] || '';
        if (char !== '`' || !info.includes('`')) {
          fenceChar = char;
          fenceLen = marker.length;
          continue;
        }
      }
    } else {
      const closeMatch = /^\s*(`{3,}|~{3,})\s*$/.exec(line);
      if (closeMatch && closeMatch[1][0] === fenceChar && closeMatch[1].length >= fenceLen) {
        fenceChar = null;
        fenceLen = 0;
      }
      continue;
    }

    const match = /^(#{1,3})\s+(.+)$/.exec(line.trim());
    if (match) {
      const level = match[1].length as 1 | 2 | 3;
      const text = cleanHeadingMarkdown(match[2]);
      if (!text) continue;
      const base = slugifyHeading(text) || `section-${headings.length + 1}`;
      const count = used.get(base) || 0;
      used.set(base, count + 1);
      const id = count === 0 ? base : `${base}-${count}`;
      headings.push({ id, text, level });
    }
  }
  return headings;
}

function computeReadingStats(markdown: string): ReadingStats {
  const cleaned = markdown
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/```[^\n]*\n?/g, ' ')
    .replace(/[#>*_`~|-]/g, ' ');

  const cjkMatches = cleaned.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g);
  const cjkCount = cjkMatches ? cjkMatches.length : 0;

  const withoutCjk = cleaned.replace(/[\u4e00-\u9fff\u3400-\u4dbf]/g, ' ');
  const wordMatches = withoutCjk.match(/[A-Za-z0-9_]+/g);
  const wordCount = wordMatches ? wordMatches.length : 0;

  const totalCount = cjkCount + wordCount;
  const minutes = Math.max(1, Math.ceil(cjkCount / 320 + wordCount / 200));

  return { totalCount, minutes };
}

function getNodeText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(getNodeText).join('');
  if (React.isValidElement(node)) {
    const props = node.props as { children?: React.ReactNode };
    return getNodeText(props.children);
  }
  return '';
}

function extractCodeLanguage(node: React.ReactNode): string {
  if (React.isValidElement(node)) {
    const props = node.props as { className?: string };
    const className = props.className || '';
    const match = /language-([a-zA-Z0-9_+-]+)/.exec(className);
    if (match) return match[1].toUpperCase();
  }
  return '';
}

function StudyCodeBlock({ children }: { children: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const language = extractCodeLanguage(children);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    const text = getNodeText(children).replace(/\n$/, '');
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      if (!mountedRef.current) return;
      const textarea = document.createElement('textarea');
      try {
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.top = '-9999px';
        textarea.style.opacity = '0';
        textarea.style.pointerEvents = 'none';
        document.body.appendChild(textarea);
        textarea.select();
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      } finally {
        if (textarea.parentNode) {
          textarea.parentNode.removeChild(textarea);
        }
      }
    }

    if (!mountedRef.current) return;
    if (ok) {
      setCopied(true);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        if (mountedRef.current) {
          setCopied(false);
        }
      }, 1800);
    }
  };

  return (
    <div className="group relative my-5 max-w-full overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 shadow-sm">
      <div className="no-print flex items-center justify-between gap-2 border-b border-zinc-800/90 bg-zinc-900/90 px-3 py-2 sm:px-3.5">
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500/75" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400/75" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/75" />
          </span>
          <span className="ml-1 font-mono text-[11px] font-semibold tracking-wider text-zinc-400">
            {language || 'CODE'}
          </span>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          aria-label="复制代码片段"
          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-all ${
            copied
              ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-300'
              : 'border-zinc-700/90 bg-zinc-800/90 text-zinc-200 hover:border-amber-400/60 hover:bg-zinc-700 hover:text-white'
          }`}
        >
          {copied ? '✓ 已复制' : '📋 复制代码'}
        </button>
      </div>
      <pre className="!my-0 max-w-full overflow-x-auto !bg-transparent !p-3.5 text-[13px] leading-relaxed sm:!p-4 sm:text-sm">
        {children}
      </pre>
    </div>
  );
}

interface StudyMarkdownRendererProps {
  content: string;
  headings: TocHeading[];
  onImageClick: (src: string, alt?: string) => void;
}

const StudyMarkdownRenderer = React.memo(function StudyMarkdownRenderer({
  content,
  headings,
  onImageClick,
}: StudyMarkdownRendererProps) {
  const proseRef = useRef<HTMLDivElement>(null);

  React.useLayoutEffect(() => {
    const prose = proseRef.current;
    if (!prose?.querySelector('.katex') || !document.fonts) return;
    // Resolve layout first so the browser requests only the faces this note uses.
    // Keep fallback glyph widths out of the first visible frame on a cold deep link.
    void prose.offsetHeight;
    if (document.fonts.status === 'loaded') return;
    prose.style.visibility = 'hidden';
    let active = true;
    const reveal = () => {
      if (!active) return;
      active = false;
      window.clearTimeout(timeout);
      prose.style.removeProperty('visibility');
    };
    const timeout = window.setTimeout(reveal, 2500);
    void document.fonts.ready.then(reveal, reveal);
    return reveal;
  }, [content]);

  const assignedIds = new WeakMap<object, string>();
  let headingCursor = 0;
  const nextHeadingId = (
    level: 1 | 2 | 3,
    children: React.ReactNode,
    node?: object
  ): string | undefined => {
    if (node && assignedIds.has(node)) {
      return assignedIds.get(node)!;
    }
    const text = getNodeText(children).trim();
    const normalized = slugifyHeading(text);
    let id: string | undefined;
    for (let i = headingCursor; i < headings.length; i++) {
      if (
        headings[i].level === level &&
        (headings[i].text === text ||
          (normalized !== '' && slugifyHeading(headings[i].text) === normalized))
      ) {
        headingCursor = i + 1;
        id = headings[i].id;
        break;
      }
    }
    if (id === undefined) {
      for (let i = headingCursor; i < headings.length; i++) {
        if (headings[i].level === level) {
          headingCursor = i + 1;
          id = headings[i].id;
          break;
        }
      }
    }
    if (id === undefined) {
      id = normalized || undefined;
    }
    if (node && id !== undefined) {
      assignedIds.set(node, id);
    }
    return id;
  };

  return (
    <div ref={proseRef} className="prose prose-sm prose-zinc min-w-0 w-full max-w-none break-words sm:prose-base dark:prose-invert prose-headings:scroll-mt-32 md:prose-headings:scroll-mt-24 prose-headings:font-bold prose-a:text-indigo-600 prose-a:break-words dark:prose-a:text-indigo-400 prose-img:max-w-full prose-img:rounded-xl prose-img:border prose-img:border-zinc-200 dark:prose-img:border-zinc-800 prose-blockquote:rounded-r-lg prose-blockquote:border-l-indigo-500 prose-blockquote:bg-indigo-50/40 prose-blockquote:px-3.5 prose-blockquote:py-1 sm:prose-blockquote:px-4 dark:prose-blockquote:bg-indigo-950/20">
      <ReactMarkdown
        urlTransform={(url, key) => sanitizeMarkdownUrl(url, key)}
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[
          [rehypeKatex, { strict: false, throwOnError: false, macros: { '\\oiint': '\\iint' } }],
          rehypeHighlight,
        ]}
        components={{
          h1: ({ node, children, ...props }) => (
            <h1 id={nextHeadingId(1, children, node)} {...props}>
              {children}
            </h1>
          ),
          h2: ({ node, children, ...props }) => (
            <h2 id={nextHeadingId(2, children, node)} {...props}>
              {children}
            </h2>
          ),
          h3: ({ node, children, ...props }) => (
            <h3 id={nextHeadingId(3, children, node)} {...props}>
              {children}
            </h3>
          ),
          table: ({ node: _node, children, ...props }) => (
            <div className="my-5 w-full min-w-0 max-w-full overflow-x-auto rounded-xl border border-zinc-200/80 dark:border-zinc-800">
              <table className="!my-0 w-max min-w-full" {...props}>
                {children}
              </table>
            </div>
          ),
          pre: ({ node: _node, children }) => <StudyCodeBlock>{children}</StudyCodeBlock>,
          img: ({ node: _node, src, alt, onKeyDown, ...props }) => {
            if (!src) return null;
            return (
              <img
                src={src}
                alt={alt || ''}
                loading="lazy"
                role="button"
                tabIndex={0}
                onClick={() => onImageClick(src, alt)}
                onKeyDown={(e) => {
                  onKeyDown?.(e);
                  if (e.defaultPrevented) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onImageClick(src, alt);
                  }
                }}
                className="cursor-zoom-in transition-opacity hover:opacity-95"
                {...props}
              />
            );
          },
          a: ({ node: _node, href, children, onClick, ...props }) => {
            const isExternal = Boolean(href && /^(https?:)?\/\//i.test(href));
            const isHashAnchor = Boolean(href && href.startsWith('#'));
            return (
              <a
                href={href || undefined}
                target={isExternal ? '_blank' : undefined}
                rel={isExternal ? 'noopener noreferrer' : undefined}
                onClick={(e) => {
                  onClick?.(e);
                  if (e.defaultPrevented || !isHashAnchor || !href) return;
                  e.preventDefault();
                  const rawId = href.slice(1);
                  if (!rawId) return;
                  let decodedId = rawId;
                  try {
                    decodedId = decodeURIComponent(rawId);
                  } catch {
                    decodedId = rawId;
                  }
                  const targetEl =
                    document.getElementById(decodedId) ||
                    document.getElementById(rawId) ||
                    document.getElementById(slugifyHeading(decodedId));
                  targetEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                {...props}
              >
                {children}
              </a>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
});

export function NoteDetailPage() {
  const { id } = useParams();
  const { auth, notify } = useApp();
  const [note, setNote] = useState<NoteDetail | null>(null);
  const [relatedNotes, setRelatedNotes] = useState<NoteSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [scrollProgress, setScrollProgress] = useState(0);
  const [activeHeadingId, setActiveHeadingId] = useState('');
  const [showFloatingToc, setShowFloatingToc] = useState(false);
  const [mobileTocOpen, setMobileTocOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const inlineTocRef = useRef<HTMLDivElement | null>(null);
  const drawerRootRef = useRef<HTMLDivElement | null>(null);
  const drawerCloseBtnRef = useRef<HTMLButtonElement | null>(null);
  const drawerPrevFocusRef = useRef<HTMLElement | null>(null);
  const backdropDownRef = useRef<boolean>(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const [previewResource, setPreviewResource] = useState<ResourceItem | null>(null);
  const [previewImage, setPreviewImage] = useState<{ src: string; alt?: string } | null>(null);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    setNote(null);
    setPreviewResource(null);
    setPreviewImage(null);
    setLoading(true);
    setError('');
    setRelatedNotes([]);
    setScrollProgress(0);
    setActiveHeadingId('');
    setShowFloatingToc(false);
    setMobileTocOpen(false);
    setMobileDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });

    api
      .getNote(id, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setNote(data);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) return;
        setError(err instanceof Error ? err.message : '加载笔记失败');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [id]);

  // Fetch up to 3 related notes in the same subject/category
  useEffect(() => {
    if (!note || note.category_id === null) {
      setRelatedNotes([]);
      return;
    }
    const controller = new AbortController();
    api
      .getNotes(
        {
          category: String(note.category_id),
          status: 'published',
        },
        { signal: controller.signal }
      )
      .then((list) => {
        if (controller.signal.aborted) return;
        const filtered = list.filter((item) => item.id !== note.id).slice(0, 3);
        setRelatedNotes(filtered);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) return;
        setRelatedNotes([]);
      });

    return () => {
      controller.abort();
    };
  }, [note?.id, note?.category_id]);

  const headings = useMemo(() => (note ? extractHeadings(note.content) : []), [note]);
  const readingStats = useMemo(
    () => (note ? computeReadingStats(note.content) : { totalCount: 0, minutes: 1 }),
    [note]
  );

  // Track live reading progress (0% -> 100%) and active TOC section on scroll
  useEffect(() => {
    if (!note) return;

    let rafId: number | null = null;

    const updateScrollState = () => {
      rafId = null;
      const docEl = document.documentElement;
      const scrollTop = window.scrollY || docEl.scrollTop || 0;
      const scrollableHeight = docEl.scrollHeight - window.innerHeight;
      const pct =
        scrollableHeight <= 0 ? 100 : Math.min(100, Math.max(0, (scrollTop / scrollableHeight) * 100));
      setScrollProgress(pct);

      const inlineRect = inlineTocRef.current?.getBoundingClientRect();
      const hasVisibleInlineToc = Boolean(
        inlineRect && (inlineRect.width > 0 || inlineRect.height > 0)
      );
      setShowFloatingToc(hasVisibleInlineToc ? inlineRect!.bottom < 64 : scrollTop > 160);

      if (headings.length === 0) return;

      const isAtBottom = scrollableHeight > 0 && scrollTop >= scrollableHeight - 24;
      if (isAtBottom) {
        setActiveHeadingId(headings[headings.length - 1].id);
        return;
      }

      const threshold = 132;
      let currentId = headings[0].id;
      for (const h of headings) {
        const el = document.getElementById(h.id);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= threshold) {
          currentId = h.id;
        } else {
          break;
        }
      }
      setActiveHeadingId(currentId);
    };

    const scheduleUpdate = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(updateScrollState);
      }
    };

    updateScrollState();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    return () => {
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [note, headings]);

  const isMobileDrawerActive = mobileDrawerOpen && headings.length > 0;

  useEffect(() => {
    if (!isMobileDrawerActive) return;
    drawerPrevFocusRef.current =
      typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const rafId = window.requestAnimationFrame(() => {
      const target = drawerCloseBtnRef.current ?? drawerRootRef.current;
      target?.focus({ preventScroll: true });
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      const restoreTarget = drawerPrevFocusRef.current;
      drawerPrevFocusRef.current = null;
      if (restoreTarget && restoreTarget.isConnected) {
        restoreTarget.focus({ preventScroll: true });
      }
    };
  }, [isMobileDrawerActive]);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    if (typeof window === 'undefined') return;
    if (window.innerWidth >= 1024) {
      setMobileDrawerOpen(false);
      return;
    }
    if (typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia('(min-width: 1024px)');
    if (mql.matches) {
      setMobileDrawerOpen(false);
      return;
    }
    const onMediaChange = (ev: MediaQueryListEvent) => {
      if (ev.matches) {
        setMobileDrawerOpen(false);
      }
    };
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onMediaChange);
      return () => mql.removeEventListener('change', onMediaChange);
    }
    mql.addListener(onMediaChange);
    return () => mql.removeListener(onMediaChange);
  }, [mobileDrawerOpen]);

  useEffect(() => {
    if (!isMobileDrawerActive) return;
    const FOCUSABLE_SELECTOR =
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        e.keyCode === 229 ||
        previewResource ||
        previewImage
      ) {
        return;
      }
      if (e.key === 'Tab') {
        const container = drawerRootRef.current;
        if (!container || !isElementTopmostDialog(container)) return;
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => !el.hidden && el.getClientRects().length > 0 && el.tabIndex >= 0);
        if (focusables.length === 0) {
          e.preventDefault();
          container.focus({ preventScroll: true });
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (!active || !container.contains(active)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
          return;
        }
        if (e.shiftKey && (active === first || active === container)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
        return;
      }
      if (e.repeat) {
        return;
      }
      if (e.key === 'Escape') {
        if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
        if (typeof document !== 'undefined' && Boolean(document.fullscreenElement)) return;
        if (!isElementTopmostDialog(drawerRootRef.current)) return;
        e.preventDefault();
        e.stopPropagation();
        setMobileDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMobileDrawerActive, previewResource, previewImage]);

  const handleTocClick = useCallback((e: React.MouseEvent<HTMLButtonElement>, targetId: string) => {
    e.preventDefault();
    const el = document.getElementById(targetId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActiveHeadingId(targetId);
      setMobileTocOpen(false);
      setMobileDrawerOpen(false);
      if (!IS_STATIC_MODE) {
        window.history.replaceState(window.history.state, '', `#${targetId}`);
      }
    }
  }, []);

  const handleImageClick = useCallback((src: string, alt?: string) => {
    setPreviewImage({ src, alt });
  }, []);

  const handleCopyLink = async () => {
    const url = window.location.href;
    let copied = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(url);
        copied = true;
      } catch {
        copied = false;
      }
    }
    if (!mountedRef.current) return;
    if (!copied) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = url;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        textarea.style.pointerEvents = 'none';
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }
    if (!mountedRef.current) return;
    if (copied) {
      notify('已复制笔记分享链接');
    } else {
      notify('复制失败，请手动复制浏览器地址栏链接', 'error');
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleScrollTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="h-96 animate-pulse rounded-3xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900" />
      </div>
    );
  }

  if (error || !note) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
          {error || '找不到这篇笔记'}
        </h2>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/notes"
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-500"
          >
            <ArrowLeft className="h-4 w-4" />
            返回笔记列表
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-amber-950 bg-amber-300 px-4 py-2 text-sm font-bold text-amber-950 shadow-[2px_2px_0_0_#451a03] transition-all hover:-translate-y-0.5 hover:bg-amber-200 dark:border-amber-300/80 dark:bg-amber-400 dark:hover:bg-amber-300"
          >
            <Home className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>返回东东小屋</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Top viewport live reading progress bar */}
      <div
        className="no-print pointer-events-none fixed top-0 right-0 left-0 z-50 h-1 bg-zinc-200/40 dark:bg-zinc-800/40"
        role="progressbar"
        aria-label="阅读进度"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(scrollProgress)}
      >
        <div
          className="h-full bg-gradient-to-r from-amber-400 via-orange-500 to-indigo-600 transition-[width] duration-75 ease-out dark:from-amber-400 dark:via-indigo-400 dark:to-indigo-500"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

      <div className="mx-auto w-full max-w-6xl overflow-x-clip px-3 py-5 pb-20 sm:px-6 sm:py-8 lg:pb-10">
        {/* Top action toolbar */}
        <div className="no-print mb-5 flex flex-col gap-2.5 sm:mb-6 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/notes"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-zinc-200/90 bg-white px-3 py-2 text-xs font-medium text-zinc-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50/60 hover:text-indigo-700 sm:min-h-0 sm:rounded-lg sm:py-1.5 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              返回笔记列表
            </Link>

            <Link
              to="/"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 border-amber-950 bg-amber-300 px-3 py-1.5 text-xs font-extrabold tracking-wide text-amber-950 shadow-[2px_2px_0_0_#451a03] transition-all hover:-translate-y-0.5 hover:bg-amber-200 hover:shadow-[3px_3px_0_0_#451a03] active:translate-y-0 sm:min-h-0 sm:rounded-lg sm:py-1 dark:border-amber-300/80 dark:bg-amber-400 dark:text-amber-950 dark:shadow-[2px_2px_0_0_rgba(251,191,36,0.35)] dark:hover:bg-amber-300"
            >
              <Home className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>返回东东小屋</span>
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 sm:min-h-0 sm:rounded-lg sm:px-3 sm:py-1.5 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Share2 className="h-3.5 w-3.5" />
              分享链接
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-xs font-medium text-zinc-700 transition-colors hover:border-amber-300 hover:bg-amber-50/70 hover:text-amber-900 sm:min-h-0 sm:rounded-lg sm:px-3 sm:py-1.5 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-amber-700 dark:hover:bg-zinc-800 dark:hover:text-amber-300"
            >
              🖨️ 打印/PDF
            </button>

            <a
              href={getNoteDownloadUrl(note.id)}
              download={`${note.title}.md`}
              onClick={() =>
                setNote((prev) => (prev ? { ...prev, downloads: prev.downloads + 1 } : prev))
              }
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-indigo-600 px-2.5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-indigo-500 sm:min-h-0 sm:rounded-lg sm:px-3.5 sm:py-1.5"
            >
              <Download className="h-3.5 w-3.5" />
              下载 Markdown
            </a>

            {EDITION.hasAdminFeatures && !IS_STATIC_MODE && auth.authenticated && (
              <Link
                to={`/admin/notes/${note.id}/edit`}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-zinc-900 px-2.5 py-2 text-xs font-medium text-white transition-colors hover:bg-zinc-700 sm:min-h-0 sm:rounded-lg sm:px-3 sm:py-1.5 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
              >
                <PenSquare className="h-3.5 w-3.5" />
                编辑
              </Link>
            )}
          </div>
        </div>

        {/* Mobile / tablet collapsible TOC */}
        {headings.length > 0 && (
          <div ref={inlineTocRef} className="no-print mb-5 lg:hidden">
            <div className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white dark:border-zinc-800 dark:bg-zinc-900">
              <button
                type="button"
                aria-expanded={mobileTocOpen}
                onClick={() => setMobileTocOpen((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold text-zinc-900 dark:text-zinc-100"
              >
                <span className="flex items-center gap-2">
                  <List className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                  <span>本篇目录</span>
                  <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                    {headings.length} 节
                  </span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-zinc-500 transition-transform ${
                    mobileTocOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {mobileTocOpen && (
                <nav className="max-h-64 space-y-1 overflow-y-auto border-t border-zinc-100 px-3 py-2.5 text-xs dark:border-zinc-800">
                  {headings.map((h) => {
                    const isActive = activeHeadingId === h.id;
                    return (
                      <button
                        key={h.id}
                        type="button"
                        onClick={(e) => handleTocClick(e, h.id)}
                        className={`block w-full truncate rounded-md py-1.5 text-left transition-colors ${
                          h.level === 1
                            ? 'px-2.5 font-semibold'
                            : h.level === 2
                            ? 'pr-2.5 pl-5'
                            : 'pr-2.5 pl-8'
                        } ${
                          isActive
                            ? 'bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                            : 'text-zinc-600 hover:bg-zinc-100 hover:text-indigo-600 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-indigo-400'
                        }`}
                      >
                        {h.text}
                      </button>
                    );
                  })}
                </nav>
              )}
            </div>
          </div>
        )}

        <div className="grid min-w-0 w-full grid-cols-1 gap-6 sm:gap-8 lg:grid-cols-12">
          {/* Main article */}
          <article className="min-w-0 w-full max-w-full overflow-hidden rounded-3xl border border-zinc-200/90 bg-white p-4 shadow-xs sm:p-8 lg:col-span-9 lg:p-10 dark:border-zinc-800 dark:bg-zinc-900">
            {/* Header metadata */}
            <header className="border-b border-zinc-200/80 pb-6 dark:border-zinc-800">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {!note.is_published && (
                  <span className="rounded-md bg-amber-100 px-2 py-0.5 font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                    草稿（仅管理员可见）
                  </span>
                )}
                {note.category_name && (
                  <span className="rounded-md bg-indigo-50 px-2.5 py-0.5 font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                    {note.category_name}
                  </span>
                )}
                {/* Reading stats pill */}
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/90 bg-amber-50/90 px-2.5 py-0.5 font-medium text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300">
                  <Clock className="h-3 w-3" />
                  <span>约 {readingStats.minutes} 分钟阅读</span>
                  <span className="opacity-45">·</span>
                  <FileText className="h-3 w-3" />
                  <span>{readingStats.totalCount.toLocaleString()} 字</span>
                </span>
                {note.tags.map((t) => (
                  <span
                    key={t}
                    className="rounded-md bg-zinc-100 px-2 py-0.5 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                  >
                    #{t}
                  </span>
                ))}
              </div>

              <h1 className="mt-3.5 break-words text-2xl font-extrabold tracking-tight text-zinc-900 sm:text-3xl dark:text-zinc-50">
                {note.title}
              </h1>

              {note.summary && (
                <p className="mt-3 break-words text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {note.summary}
                </p>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" />
                  更新于 {formatDate(note.updated_at)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Eye className="h-3.5 w-3.5" />
                  {note.views} 次阅读
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Download className="h-3.5 w-3.5" />
                  {note.downloads} 次下载
                </span>
              </div>
            </header>

            {/* Markdown body */}
            <div className="mt-7 min-w-0 w-full max-w-full">
              <StudyMarkdownRenderer
                content={note.content}
                headings={headings}
                onImageClick={handleImageClick}
              />
            </div>

            {/* Attachments section */}
            {note.attachments && note.attachments.length > 0 && (
              <section className="no-print mt-12 border-t border-zinc-200/80 pt-8 dark:border-zinc-800">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-base font-bold text-zinc-900 dark:text-zinc-100">
                    <Paperclip className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <span>本篇关联资料与附件 ({note.attachments.length})</span>
                  </h2>
                </div>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {note.attachments.map((res) => (
                    <ResourceCard
                      key={res.id}
                      resource={res}
                      compact
                      onPreview={(r) => setPreviewResource(r)}
                      onDownloaded={() =>
                        setNote((prev) =>
                          prev
                            ? {
                                ...prev,
                                attachments: prev.attachments.map((a) =>
                                  a.id === res.id ? { ...a, downloads: a.downloads + 1 } : a
                                ),
                              }
                            : prev
                        )
                      }
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Related Notes in the same subject/category */}
            {relatedNotes.length > 0 && (
              <section className="no-print mt-12 border-t border-zinc-200/80 pt-8 dark:border-zinc-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-base font-bold text-zinc-900 dark:text-zinc-100">
                    <BookOpen className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                    <span>同科目相关笔记</span>
                    {note.category_name && (
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                        {note.category_name}
                      </span>
                    )}
                  </h2>
                  <Link
                    to="/notes"
                    className="text-xs font-medium text-indigo-600 transition-colors hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300"
                  >
                    浏览全部笔记 →
                  </Link>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                  {relatedNotes.map((rel) => (
                    <Link
                      key={rel.id}
                      to={`/notes/${rel.id}`}
                      className="group flex flex-col justify-between rounded-2xl border border-zinc-200/90 bg-stone-50/70 p-4 transition-all hover:-translate-y-0.5 hover:border-indigo-300 hover:bg-white hover:shadow-sm dark:border-zinc-800 dark:bg-zinc-950/60 dark:hover:border-indigo-700 dark:hover:bg-zinc-900"
                    >
                      <div>
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                          <BookOpen className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{rel.category_name || '学习笔记'}</span>
                        </div>
                        <h3 className="mt-2 line-clamp-2 text-sm font-bold leading-snug text-zinc-900 transition-colors group-hover:text-indigo-600 dark:text-zinc-100 dark:group-hover:text-indigo-400">
                          {rel.title}
                        </h3>
                        {rel.summary && (
                          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                            {rel.summary}
                          </p>
                        )}
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-zinc-200/70 pt-2.5 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                        <span>{formatDate(rel.updated_at)}</span>
                        <span className="inline-flex items-center gap-1">
                          <Eye className="h-3 w-3" />
                          {rel.views}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </article>

          {/* Desktop sticky Table of Contents */}
          <aside className="no-print hidden lg:col-span-3 lg:block">
            <div className="sticky top-24 space-y-4">
              <div className="rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    <List className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                    <span>本篇目录</span>
                  </div>
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 tabular-nums dark:bg-amber-950/60 dark:text-amber-300">
                    {Math.round(scrollProgress)}%
                  </span>
                </div>

                {/* Mini reading progress bar inside TOC card */}
                <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-400 to-indigo-600 transition-[width] duration-100"
                    style={{ width: `${scrollProgress}%` }}
                  />
                </div>

                {headings.length === 0 ? (
                  <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
                    当前笔记暂无多级标题
                  </p>
                ) : (
                  <nav
                    aria-label="文章目录"
                    className="mt-3.5 max-h-[60dvh] space-y-1 overflow-y-auto pr-1 text-xs"
                  >
                    {headings.map((h) => {
                      const isActive = activeHeadingId === h.id;
                      return (
                        <button
                          key={h.id}
                          type="button"
                          onClick={(e) => handleTocClick(e, h.id)}
                          title={h.text}
                          className={`block w-full truncate rounded-r-md border-l-2 py-1.5 text-left transition-all ${
                            h.level === 1
                              ? 'px-2.5 font-semibold'
                              : h.level === 2
                              ? 'pr-2 pl-4'
                              : 'pr-2 pl-6.5'
                          } ${
                            isActive
                              ? 'border-indigo-600 bg-indigo-50/90 font-semibold text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-300'
                              : 'border-transparent text-zinc-600 hover:border-zinc-300 hover:bg-zinc-100/80 hover:text-indigo-600 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:bg-zinc-800/70 dark:hover:text-indigo-400'
                          }`}
                        >
                          {h.text}
                        </button>
                      );
                    })}
                  </nav>
                )}

                {scrollProgress > 12 && (
                  <button
                    type="button"
                    onClick={handleScrollTop}
                    className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-zinc-300 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                    回到顶部
                  </button>
                )}
              </div>
            </div>
          </aside>
        </div>

        {/* Floating Mobile / Tablet TOC Trigger & Back-to-Top (< 1024px) */}
        {((showFloatingToc && headings.length > 0) || scrollProgress > 12) && (
          <div className="no-print fixed right-[max(0.875rem,var(--safe-right))] bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 flex items-center gap-2 lg:hidden">
            {scrollProgress > 12 && (
              <button
                type="button"
                onClick={handleScrollTop}
                aria-label="回到顶部"
                className="flex h-11 w-11 items-center justify-center rounded-full border border-zinc-200/90 bg-white/95 text-zinc-700 shadow-lg backdrop-blur-md transition-transform active:scale-95 dark:border-zinc-700 dark:bg-zinc-900/95 dark:text-zinc-200"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            )}
            {showFloatingToc && headings.length > 0 && (
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                aria-label="打开本篇目录"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border-2 border-indigo-500/80 bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-indigo-600/25 transition-transform active:scale-95 dark:border-indigo-400/70 dark:bg-indigo-500"
              >
                <List className="h-4 w-4 shrink-0" />
                <span>目录</span>
                <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums">
                  {Math.round(scrollProgress)}%
                </span>
              </button>
            )}
          </div>
        )}

        {/* Mobile / Tablet Slide-Up Table of Contents Drawer (< 1024px) */}
        {mobileDrawerOpen && headings.length > 0 && (
          <div
            ref={drawerRootRef}
            tabIndex={-1}
            className="no-print fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs outline-none lg:hidden"
            onMouseDown={(e) => {
              backdropDownRef.current = e.button === 0 && e.target === e.currentTarget;
            }}
            onClick={(e) => {
              const shouldClose = backdropDownRef.current;
              backdropDownRef.current = false;
              if (shouldClose && e.target === e.currentTarget) {
                setMobileDrawerOpen(false);
              }
            }}
            role="dialog"
            aria-modal="true"
            aria-label="本篇目录导航"
          >
            <div
              className="safe-pb flex max-h-[78dvh] w-full max-w-xl flex-col overflow-hidden overscroll-contain rounded-t-3xl border-t border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-center justify-between border-b border-zinc-200/80 px-5 py-3.5 dark:border-zinc-800">
                <div className="flex items-center gap-2">
                  <List className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                  <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    本篇目录
                  </span>
                  <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-600 tabular-nums dark:bg-zinc-800 dark:text-zinc-300">
                    {headings.length} 节 · {Math.round(scrollProgress)}%
                  </span>
                </div>
                <button
                  ref={drawerCloseBtnRef}
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-label="关闭目录"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="h-1 w-full shrink-0 bg-zinc-100 dark:bg-zinc-800">
                <div
                  className="h-full bg-gradient-to-r from-amber-400 to-indigo-600 transition-[width] duration-100"
                  style={{ width: `${scrollProgress}%` }}
                />
              </div>

              <nav
                aria-label="移动端文章目录"
                className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-4 py-3 text-sm"
              >
                {headings.map((h) => {
                  const isActive = activeHeadingId === h.id;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={(e) => handleTocClick(e, h.id)}
                      className={`flex min-h-[42px] w-full items-center rounded-xl border-l-2 py-2 text-left transition-colors ${
                        h.level === 1
                          ? 'px-3 font-bold'
                          : h.level === 2
                          ? 'pr-3 pl-5 font-medium'
                          : 'pr-3 pl-8 text-xs'
                      } ${
                        isActive
                          ? 'border-indigo-600 bg-indigo-50/90 font-semibold text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'border-transparent text-zinc-700 hover:bg-zinc-100/80 dark:text-zinc-300 dark:hover:bg-zinc-800/70'
                      }`}
                    >
                      <span className="truncate">{h.text}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="flex shrink-0 items-center justify-between gap-2 border-t border-zinc-200/80 px-4 py-2.5 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    handleScrollTop();
                  }}
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                  回到顶部
                </button>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white"
                >
                  继续阅读
                </button>
              </div>
            </div>
          </div>
        )}

        <PreviewModal
          resource={previewResource}
          imageUrl={previewImage}
          onClose={() => {
            setPreviewResource(null);
            setPreviewImage(null);
          }}
        />
      </div>
    </>
  );
}
