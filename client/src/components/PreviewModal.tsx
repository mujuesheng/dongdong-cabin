import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Download, ExternalLink, RefreshCw, X } from 'lucide-react';
import type { ResourceItem } from '../types';
import { formatBytes } from '../lib/api';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
import { sanitizePreviewUrl, sanitizeSafeResourceUrl } from '../lib/safeUrl';
import { inferEffectiveFileType } from './ResourceCard';

export { sanitizePreviewUrl, sanitizeSafeResourceUrl };

interface PreviewModalProps {
  resource: ResourceItem | null;
  imageUrl?: { src: string; alt?: string } | null;
  onClose: () => void;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])';

function getFocusableElements(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hidden && el.getClientRects().length > 0 && el.tabIndex >= 0
  );
}

export function PreviewModal({ resource, imageUrl, onClose }: PreviewModalProps) {
  const isOpen = Boolean(resource || imageUrl);
  const dialogRootRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const backdropDownRef = useRef(false);
  const [imgError, setImgError] = useState(false);
  const [imgRetryKey, setImgRetryKey] = useState(0);

  const rawViewUrl = resource?.view_url || imageUrl?.src;
  const viewUrl = sanitizeSafeResourceUrl(rawViewUrl);
  const imageViewUrl = sanitizeSafeResourceUrl(rawViewUrl, { allowDataImage: true });

  useEffect(() => {
    setImgError(false);
    setImgRetryKey(0);
  }, [imageViewUrl]);

  useEffect(() => {
    if (!isOpen) return;
    const prevEl =
      typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    previousFocusRef.current = prevEl;

    const focusInitial = () => {
      const target = closeButtonRef.current ?? dialogRootRef.current;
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
      if (e.key === 'Tab') {
        if (!isElementTopmostDialog(dialogRootRef.current)) return;
        const focusables = getFocusableElements(dialogRootRef.current);
        if (focusables.length === 0) {
          e.preventDefault();
          dialogRootRef.current?.focus({ preventScroll: true });
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (!active || !dialogRootRef.current?.contains(active)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
          return;
        }
        if (e.shiftKey && (active === first || active === dialogRootRef.current)) {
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
        if (!isElementTopmostDialog(dialogRootRef.current)) return;
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen]);

  if (!isOpen) return null;

  const effectiveType = resource ? inferEffectiveFileType(resource) : null;
  const title = resource?.title || imageUrl?.alt || '图片预览';
  const downloadUrl = sanitizeSafeResourceUrl(resource?.download_url || imageUrl?.src, {
    allowDataImage: Boolean(imageUrl) || effectiveType === 'image',
  });
  const hasViewUrl = Boolean(viewUrl);
  const hasDownloadUrl = Boolean(downloadUrl);
  const downloadFilename = resource?.original_name || imageUrl?.alt || true;
  const isPdf = effectiveType === 'pdf' && hasViewUrl;
  const isImage = (effectiveType === 'image' || Boolean(imageUrl)) && Boolean(imageViewUrl);

  return (
    <div
      ref={dialogRootRef}
      tabIndex={-1}
      className="no-print safe-modal-pad fixed inset-0 z-[75] flex items-center justify-center bg-black/75 backdrop-blur-sm outline-none"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        backdropDownRef.current = e.button === 0 && e.target === e.currentTarget;
      }}
      onClick={(e) => {
        const startedOnBackdrop = backdropDownRef.current;
        backdropDownRef.current = false;
        if (startedOnBackdrop && e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className={`flex ${isPdf ? 'h-[92dvh] max-h-full' : 'max-h-[min(92dvh,100%)]'} w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-700 dark:bg-zinc-900`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 sm:px-5 sm:py-3.5 [@media(max-height:480px)]:py-2 dark:border-zinc-800">
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold text-zinc-900 dark:text-zinc-100">
              {title}
            </h3>
            {resource && (
              <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                {resource.original_name} · {formatBytes(resource.file_size)}
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {hasViewUrl && (
              <a
                href={viewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                新窗口打开
              </a>
            )}
            {hasDownloadUrl && (
              <a
                href={downloadUrl}
                download={downloadFilename}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-500"
              >
                <Download className="h-3.5 w-3.5" />
                下载原文件
              </a>
            )}
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="关闭预览"
              className="rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div
          className={`min-h-0 flex-1 overscroll-contain bg-zinc-100/80 dark:bg-zinc-950/90 ${
            isPdf ? 'flex flex-col overflow-hidden' : 'overflow-auto'
          }`}
        >
          {isPdf ? (
            <iframe
              src={viewUrl}
              title={title}
              className="min-h-0 w-full flex-1 border-0"
            />
          ) : isImage ? (
            imgError ? (
              <div
                role="alert"
                className="flex min-h-[50dvh] flex-col items-center justify-center gap-4 p-10 text-center [@media(max-height:480px)]:min-h-0 [@media(max-height:480px)]:gap-2.5 [@media(max-height:480px)]:p-4"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
                  <AlertCircle className="h-6 w-6" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">
                    图片加载失败
                  </p>
                  <p className="max-w-md text-xs text-zinc-500 dark:text-zinc-400">
                    图片文件可能不存在、链接已失效，或被目标站点防盗链限制。你可以尝试重新加载、在新窗口打开或下载原文件查看。
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setImgError(false);
                      setImgRetryKey((k) => k + 1);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    重试加载
                  </button>
                  {hasViewUrl && (
                    <a
                      href={viewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      新窗口打开
                    </a>
                  )}
                  {hasDownloadUrl && (
                    <a
                      href={downloadUrl}
                      download={downloadFilename}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-indigo-500"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      下载原文件
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex min-h-[50dvh] items-center justify-center p-6 [@media(max-height:480px)]:min-h-0 [@media(max-height:480px)]:p-2.5">
                <img
                  key={imgRetryKey}
                  src={imageViewUrl}
                  alt={title}
                  onError={() => setImgError(true)}
                  className="max-h-[76dvh] max-w-full rounded-lg object-contain shadow-md [@media(max-height:480px)]:max-h-[calc(92dvh-5.75rem)]"
                />
              </div>
            )
          ) : !hasViewUrl && !hasDownloadUrl ? (
            <div className="flex flex-col items-center justify-center gap-3 p-12 text-center">
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                当前离线版本未包含此原文件
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                请连接本地服务或在包含完整附件的版本中查看与下载。
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-4 p-12 text-center">
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                该格式暂不支持网页直接预览，请点击上方按钮下载到本地查看。
              </p>
              {hasDownloadUrl && (
                <a
                  href={downloadUrl}
                  download={downloadFilename}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-500"
                >
                  <Download className="h-4 w-4" />
                  立即下载
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
