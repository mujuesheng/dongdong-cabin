import React, { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import rehypeHighlight from 'rehype-highlight';
import { Check, Copy } from 'lucide-react';

const SAFE_MARKDOWN_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

export function sanitizeMarkdownUrl(url: string, key?: string): string {
  if (typeof url !== 'string') return '';
  if (/[\u0000-\u001f\u007f]/.test(url)) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('//') || trimmed.includes('\\')) return '';
  const isSrc = key === 'src';
  if (trimmed.startsWith('#')) return isSrc ? '' : trimmed;

  const colonIdx = trimmed.indexOf(':');
  if (colonIdx !== -1) {
    const firstDelimIdx = trimmed.search(/[/?#]/);
    if (firstDelimIdx === -1 || colonIdx < firstDelimIdx) {
      const protocol = trimmed.slice(0, colonIdx + 1).toLowerCase();
      if (!SAFE_MARKDOWN_PROTOCOLS.has(protocol)) {
        return '';
      }
      if (isSrc && protocol === 'mailto:') {
        return '';
      }
      if ((protocol === 'http:' || protocol === 'https:') && !/^https?:\/\/[^/\\]/i.test(trimmed)) {
        return '';
      }
      return trimmed;
    }
  }

  return trimmed;
}

export interface TocHeading {
  id: string;
  text: string;
  level: 1 | 2 | 3;
  line?: number;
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

export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\u4e00-\u9fa5a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function extractHeadings(markdown: string): TocHeading[] {
  const lines = markdown.split(/\r?\n/);
  const headings: TocHeading[] = [];
  const used = new Map<string, number>();
  const claimed = new Set<string>();
  let fenceChar: '`' | '~' | null = null;
  let fenceLen = 0;

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const line = lines[lineIdx];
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
      let count = used.get(base) || 0;
      let id = count === 0 ? base : `${base}-${count}`;
      while (claimed.has(id)) {
        count += 1;
        id = `${base}-${count}`;
      }
      used.set(base, count + 1);
      claimed.add(id);
      headings.push({ id, text, level, line: lineIdx + 1 });
    }
  }
  return headings;
}

function extractKatexAnnotation(node: React.ReactNode): string {
  if (Array.isArray(node)) return node.map(extractKatexAnnotation).join('');
  if (React.isValidElement(node)) {
    const props = node.props as { children?: React.ReactNode };
    if (node.type === 'annotation') {
      return getNodeText(props.children);
    }
    return extractKatexAnnotation(props.children);
  }
  return '';
}

export function getHeadingNodeText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(getHeadingNodeText).join('');
  if (React.isValidElement(node)) {
    const props = node.props as {
      children?: React.ReactNode;
      className?: string;
      alt?: string;
    };
    const cls = typeof props.className === 'string' ? props.className : '';
    if (cls.includes('katex-html')) return '';
    if (cls.includes('katex-mathml')) {
      const tex = extractKatexAnnotation(props.children).trim();
      return tex ? cleanHeadingMarkdown(`$${tex}$`) : '';
    }
    if (node.type === 'img') {
      return typeof props.alt === 'string' ? props.alt : '';
    }
    return getHeadingNodeText(props.children);
  }
  return '';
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

function CodeBlockWrapper({ children }: { children: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  const handleCopy = async () => {
    const text = getNodeText(children);
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!mountedRef.current) return;
    if (!ok && typeof document !== 'undefined') {
      const ta = document.createElement('textarea');
      try {
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-9999px';
        ta.style.opacity = '0';
        ta.style.pointerEvents = 'none';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      } finally {
        if (ta.parentNode) {
          ta.parentNode.removeChild(ta);
        }
      }
    }
    if (!ok || !mountedRef.current) return;
    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      if (mountedRef.current) {
        setCopied(false);
      }
    }, 1800);
  };

  return (
    <div className="study-code-block group relative my-4 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 shadow-sm">
      <button
        type="button"
        onClick={handleCopy}
        aria-label="复制代码"
        className="no-print absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800/90 px-2 py-1 text-xs text-zinc-300 transition-opacity hover:bg-zinc-700 max-sm:opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100"
      >
        {copied ? (
          <>
            <Check className="h-3.5 w-3.5 text-emerald-400" />
            已复制
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5" />
            复制
          </>
        )}
      </button>
      <pre className="!my-0 max-w-full overflow-x-auto !bg-transparent !p-4 text-sm leading-relaxed">{children}</pre>
    </div>
  );
}

interface MarkdownRendererProps {
  content: string;
  onImageClick?: (src: string, alt?: string) => void;
}

export function MarkdownRenderer({ content, onImageClick }: MarkdownRendererProps) {
  const headingIds = useMemo(() => {
    const list = extractHeadings(content);
    return list;
  }, [content]);

  const assignedIds = new WeakMap<object, string>();
  const claimedIds = new Set<string>(headingIds.map((h) => h.id));
  const fallbackUsed = new Map<string, number>();
  let headingCursor = 0;
  const nextHeadingId = (
    level: number,
    children: React.ReactNode,
    node?: { position?: { start?: { line?: number } } }
  ): string | undefined => {
    if (node && assignedIds.has(node)) {
      return assignedIds.get(node)!;
    }
    const startLine = node?.position?.start?.line;
    let id: string | undefined;
    if (typeof startLine === 'number') {
      for (let i = headingCursor; i < headingIds.length; i++) {
        if (headingIds[i].level === level && headingIds[i].line === startLine) {
          headingCursor = i + 1;
          id = headingIds[i].id;
          break;
        }
      }
    }
    const text = getHeadingNodeText(children).trim();
    const normalized = slugifyHeading(text);
    if (id === undefined) {
      for (let i = headingCursor; i < headingIds.length; i++) {
        if (
          headingIds[i].level === level &&
          (headingIds[i].text === text ||
            (normalized !== '' && slugifyHeading(headingIds[i].text) === normalized))
        ) {
          headingCursor = i + 1;
          id = headingIds[i].id;
          break;
        }
      }
    }
    if (id === undefined && normalized) {
      let count = fallbackUsed.get(normalized) || 0;
      let candidate = count === 0 ? normalized : `${normalized}-${count}`;
      while (claimedIds.has(candidate)) {
        count += 1;
        candidate = `${normalized}-${count}`;
      }
      fallbackUsed.set(normalized, count + 1);
      claimedIds.add(candidate);
      id = candidate;
    }
    if (node && id !== undefined) {
      assignedIds.set(node, id);
    }
    return id;
  };

  return (
    <div className="prose prose-zinc min-w-0 w-full max-w-none break-words dark:prose-invert prose-headings:scroll-mt-24 prose-headings:font-bold prose-a:text-indigo-600 prose-a:break-words dark:prose-a:text-indigo-400 prose-img:max-w-full prose-img:rounded-xl prose-img:border prose-img:border-zinc-200 dark:prose-img:border-zinc-800 prose-blockquote:border-l-indigo-500 prose-blockquote:bg-indigo-50/40 dark:prose-blockquote:bg-indigo-950/20 prose-blockquote:py-1 prose-blockquote:px-4 prose-blockquote:rounded-r-lg prose-table:rounded-lg">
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
          pre: ({ node: _node, children }) => <CodeBlockWrapper>{children}</CodeBlockWrapper>,
          img: ({ node: _node, src, alt, onKeyDown, ...props }) => {
            if (!src) return null;
            const clickable = Boolean(onImageClick);
            return (
              <img
                src={src}
                alt={alt || ''}
                aria-label={
                  clickable ? (alt ? `放大预览图片：${alt}` : '放大预览图片') : undefined
                }
                loading="lazy"
                role={clickable ? 'button' : undefined}
                tabIndex={clickable ? 0 : undefined}
                onClick={clickable ? () => onImageClick!(src, alt) : undefined}
                onKeyDown={
                  clickable
                    ? (e) => {
                        onKeyDown?.(e);
                        if (
                          e.defaultPrevented ||
                          e.repeat ||
                          e.altKey ||
                          e.ctrlKey ||
                          e.metaKey ||
                          e.nativeEvent.isComposing ||
                          e.keyCode === 229
                        ) {
                          return;
                        }
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onImageClick!(src, alt);
                        }
                      }
                    : onKeyDown
                }
                className={
                  clickable ? 'cursor-zoom-in transition-opacity hover:opacity-95' : undefined
                }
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
}
