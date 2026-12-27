import { useEffect, useRef } from 'react';
import { Download, ExternalLink, X } from 'lucide-react';
import type { ResourceItem } from '../types';
import { formatBytes } from '../lib/api';
import { inferEffectiveFileType } from './ResourceCard';

function isDialogElementVisible(el: Element): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if (!el.isConnected || el.hidden) return false;
  if (el.closest('[aria-hidden="true"], [hidden], [inert]')) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  return el.getClientRects().length > 0;
}

function getEffectiveDialogZ(el: HTMLElement): number {
  let cur: HTMLElement | null = el;
  let maxZ = 0;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const z = Number.parseInt(window.getComputedStyle(cur).zIndex, 10);
    if (Number.isFinite(z) && z > maxZ) maxZ = z;
    cur = cur.parentElement;
  }
  return maxZ;
}

function sanitizePreviewUrl(raw: string | null | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed || /[\u0000-\u001f\u007f]/.test(trimmed)) return '';
  if (trimmed.startsWith('//') || trimmed.startsWith('\\')) return '';
  if (trimmed.startsWith('/') || trimmed.startsWith('./') || trimmed.startsWith('../')) {
    return trimmed;
  }
  if (/^https?:\/\//i.test(trimmed) || /^blob:/i.test(trimmed)) {
    return trimmed;
  }
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return trimmed;
  }
  return '';
}

interface PreviewModalProps {
  resource: ResourceItem | null;
  imageUrl?: { src: string; alt?: string } | null;
  onClose: () => void;
}

export function PreviewModal({ resource, imageUrl, onClose }: PreviewModalProps) {
  const isOpen = Boolean(resource || imageUrl);
  const dialogRootRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      backdropDownRef.current = false;
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        e.keyCode === 229 ||
        e.repeat ||
        (typeof document !== 'undefined' && Boolean(document.fullscreenElement))
      ) {
        return;
      }
      if (e.key === 'Escape') {
        const ownDialog = dialogRootRef.current;
        if (ownDialog && typeof document !== 'undefined') {
          const allDialogs = Array.from(
            document.querySelectorAll('[role="dialog"], [role="alertdialog"], [aria-modal="true"]')
          ).filter(isDialogElementVisible);
          const ownIdx = allDialogs.indexOf(ownDialog);
          if (ownIdx >= 0) {
            const ownZ = getEffectiveDialogZ(ownDialog);
            const hasHigherOrLater = allDialogs.some((other, idx) => {
              if (other === ownDialog || ownDialog.contains(other)) return false;
              const otherZ = getEffectiveDialogZ(other);
              return otherZ > ownZ || (otherZ === ownZ && idx > ownIdx);
            });
            if (hasHigherOrLater) return;
          }
        }
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const effectiveType = resource ? inferEffectiveFileType(resource) : null;
  const title = resource?.title || imageUrl?.alt || '图片预览';
  const viewUrl = sanitizePreviewUrl(resource?.view_url || imageUrl?.src);
  const downloadUrl = sanitizePreviewUrl(resource?.download_url || imageUrl?.src);
  const hasViewUrl = Boolean(viewUrl);
  const hasDownloadUrl = Boolean(downloadUrl);
  const downloadFilename = resource?.original_name || imageUrl?.alt || true;
  const isPdf = effectiveType === 'pdf' && hasViewUrl;
  const isImage = (effectiveType === 'image' || Boolean(imageUrl)) && hasViewUrl;

  return (
    <div
      ref={dialogRootRef}
      className="no-print fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-3 sm:p-4 backdrop-blur-sm"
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
        className="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-700 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 sm:px-5 sm:py-3.5 dark:border-zinc-800">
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
              type="button"
              onClick={onClose}
              aria-label="关闭预览"
              className="rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-zinc-100/80 dark:bg-zinc-950/90">
          {isPdf ? (
            <iframe
              src={viewUrl}
              title={title}
              className="h-[78dvh] w-full border-0"
            />
          ) : isImage ? (
            <div className="flex min-h-[50vh] items-center justify-center p-6">
              <img
                src={viewUrl}
                alt={title}
                className="max-h-[76dvh] max-w-full rounded-lg object-contain shadow-md"
              />
            </div>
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
