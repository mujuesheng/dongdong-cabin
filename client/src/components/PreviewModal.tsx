import { useEffect } from 'react';
import { Download, ExternalLink, X } from 'lucide-react';
import type { ResourceItem } from '../types';
import { formatBytes } from '../lib/api';

interface PreviewModalProps {
  resource: ResourceItem | null;
  imageUrl?: { src: string; alt?: string } | null;
  onClose: () => void;
}

export function PreviewModal({ resource, imageUrl, onClose }: PreviewModalProps) {
  const isOpen = Boolean(resource || imageUrl);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isPdf = resource?.file_type === 'pdf';
  const isImage = resource?.file_type === 'image' || Boolean(imageUrl);
  const title = resource?.title || imageUrl?.alt || '图片预览';
  const viewUrl = resource?.view_url || imageUrl?.src || '';
  const downloadUrl = resource?.download_url || imageUrl?.src || '';

  return (
    <div
      className="no-print fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-3 sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-700 dark:bg-zinc-900"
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
            <a
              href={viewUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              新窗口打开
            </a>
            <a
              href={downloadUrl}
              download
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-500"
            >
              <Download className="h-3.5 w-3.5" />
              下载原文件
            </a>
            <button
              type="button"
              onClick={onClose}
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
              className="h-[78vh] w-full border-0"
            />
          ) : isImage ? (
            <div className="flex min-h-[50vh] items-center justify-center p-6">
              <img
                src={viewUrl}
                alt={title}
                className="max-h-[76vh] max-w-full rounded-lg object-contain shadow-md"
              />
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-4 p-12 text-center">
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                该格式暂不支持网页直接预览，请点击上方按钮下载到本地查看。
              </p>
              <a
                href={downloadUrl}
                download
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-500"
              >
                <Download className="h-4 w-4" />
                立即下载
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
