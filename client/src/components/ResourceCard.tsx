import { Link } from 'react-router-dom';
import { Download, Eye, FileText } from 'lucide-react';
import type { FileType, ResourceItem } from '../types';
import { FILE_TYPE_META, formatBytes, formatDate } from '../lib/api';
import { FileIcon } from './FileIcon';
import { sanitizeSafeResourceUrl } from './PreviewModal';

interface ResourceCardProps {
  resource: ResourceItem;
  onPreview?: (resource: ResourceItem) => void;
  compact?: boolean;
  onDownloaded?: () => void;
}

const CARD_TYPE_STYLES: Partial<
  Record<FileType, { label: string; pillClass: string; dotClass: string; iconWrapClass: string }>
> = {
  pdf: {
    label: 'PDF',
    pillClass:
      'border-rose-200/90 bg-rose-50 text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300',
    dotClass: 'bg-rose-500',
    iconWrapClass: 'border-rose-200/70 bg-rose-50/80 dark:border-rose-900/60 dark:bg-rose-950/40',
  },
  ppt: {
    label: 'PPT',
    pillClass:
      'border-amber-200/90 bg-amber-50 text-amber-700 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300',
    dotClass: 'bg-amber-500',
    iconWrapClass:
      'border-amber-200/70 bg-amber-50/80 dark:border-amber-900/60 dark:bg-amber-950/40',
  },
  word: {
    label: 'Word',
    pillClass:
      'border-blue-200/90 bg-blue-50 text-blue-700 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300',
    dotClass: 'bg-blue-500',
    iconWrapClass: 'border-blue-200/70 bg-blue-50/80 dark:border-blue-900/60 dark:bg-blue-950/40',
  },
  image: {
    label: '图片',
    pillClass:
      'border-emerald-200/90 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300',
    dotClass: 'bg-emerald-500',
    iconWrapClass:
      'border-emerald-200/70 bg-emerald-50/80 dark:border-emerald-900/60 dark:bg-emerald-950/40',
  },
  archive: {
    label: '压缩包',
    pillClass:
      'border-violet-200/90 bg-violet-50 text-violet-700 dark:border-violet-800/70 dark:bg-violet-950/60 dark:text-violet-300',
    dotClass: 'bg-violet-500',
    iconWrapClass:
      'border-violet-200/70 bg-violet-50/80 dark:border-violet-900/60 dark:bg-violet-950/40',
  },
  excel: {
    label: '表格',
    pillClass:
      'border-teal-200/90 bg-teal-50 text-teal-700 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-300',
    dotClass: 'bg-teal-500',
    iconWrapClass: 'border-teal-200/70 bg-teal-50/80 dark:border-teal-900/60 dark:bg-teal-950/40',
  },
};

export function inferEffectiveFileType(resource: ResourceItem): FileType {
  if (
    resource.file_type &&
    resource.file_type !== 'other' &&
    Object.prototype.hasOwnProperty.call(FILE_TYPE_META, resource.file_type)
  ) {
    return resource.file_type;
  }
  const probe = `${resource.original_name || ''} ${resource.title || ''}`.toLowerCase();
  if (/\.pptx?\b/.test(probe)) return 'ppt';
  if (/\.docx?\b/.test(probe)) return 'word';
  if (/\.xlsx?\b|\.csv\b/.test(probe)) return 'excel';
  if (/\.pdf\b/.test(probe)) return 'pdf';
  if (/\.(zip|rar|7z|tar|gz)\b/.test(probe)) return 'archive';
  if (/\.(png|jpe?g|webp|gif|svg)\b/.test(probe)) return 'image';
  const rawType = String(resource.file_type || '').toLowerCase();
  if (rawType === 'document') return 'word';
  if (rawType === 'presentation') return 'ppt';
  return 'other';
}

export function ResourceCard({
  resource,
  onPreview,
  compact = false,
  onDownloaded,
}: ResourceCardProps) {
  const effectiveType = inferEffectiveFileType(resource);
  const meta = FILE_TYPE_META[effectiveType] || FILE_TYPE_META.other;
  const typeStyle = CARD_TYPE_STYLES[effectiveType];
  const pillLabel = typeStyle?.label || meta.label;
  const pillClass = typeStyle?.pillClass || meta.badgeClass;
  const dotClass = typeStyle?.dotClass || 'bg-zinc-400';
  const iconWrapClass =
    typeStyle?.iconWrapClass ||
    'border-zinc-200/70 bg-zinc-100/90 dark:border-zinc-700/70 dark:bg-zinc-800';
  const safeImageViewUrl = sanitizeSafeResourceUrl(resource.view_url, { allowDataImage: true });
  const safeViewUrl =
    effectiveType === 'image' ? safeImageViewUrl : sanitizeSafeResourceUrl(resource.view_url);
  const safeDownloadUrl = sanitizeSafeResourceUrl(resource.download_url);
  const hasViewUrl = Boolean(safeViewUrl);
  const hasDownloadUrl = Boolean(safeDownloadUrl);
  const canPreview =
    Boolean(onPreview) &&
    hasViewUrl &&
    (effectiveType === 'pdf' || effectiveType === 'image' || meta.canPreview);

  return (
    <div className="group flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-zinc-200/90 bg-white transition-all hover:border-indigo-300/80 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-indigo-700/70">
      {!compact && effectiveType === 'image' && Boolean(safeImageViewUrl) &&
        (onPreview ? (
          <button
            type="button"
            onClick={() => onPreview(resource)}
            className="relative h-40 w-full overflow-hidden border-b border-zinc-100 bg-zinc-100 text-left dark:border-zinc-800 dark:bg-zinc-950"
          >
            <img
              src={safeImageViewUrl}
              alt={resource.title}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-lg bg-black/65 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-sm">
              <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>点击预览</span>
            </span>
          </button>
        ) : (
          <div className="relative h-40 w-full overflow-hidden border-b border-zinc-100 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950">
            <img
              src={safeImageViewUrl}
              alt={resource.title}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          </div>
        ))}

      <div className="flex min-w-0 flex-1 flex-col p-4">
        <div className="flex min-w-0 items-start gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${iconWrapClass}`}
          >
            <FileIcon type={effectiveType} className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold tracking-wide ${pillClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
                <span>{pillLabel}</span>
              </span>
              <span className="inline-flex shrink-0 items-center rounded-md bg-zinc-100/90 px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 tabular-nums dark:bg-zinc-800 dark:text-zinc-300">
                {formatBytes(resource.file_size)}
              </span>
              <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-medium text-zinc-500 tabular-nums dark:text-zinc-400">
                <Download className="h-3 w-3 opacity-75" />
                <span>{resource.downloads} 次</span>
              </span>
            </div>
            <h3
              className="mt-1.5 line-clamp-2 break-words text-sm font-semibold leading-snug text-zinc-900 dark:text-zinc-100"
              title={resource.title}
            >
              {resource.title}
            </h3>
            <p
              className="mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400"
              title={resource.original_name}
            >
              {resource.original_name}
            </p>
          </div>
        </div>

        {resource.description && (
          <p className="mt-3 line-clamp-2 break-words text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
            {resource.description}
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-zinc-600 dark:text-zinc-400">
          {resource.category_name && (
            <span className="max-w-full truncate rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
              {resource.category_name}
            </span>
          )}
          {!compact && resource.note_id && resource.note_title && (
            <Link
              to={`/notes/${resource.note_id}`}
              className="inline-flex max-w-full items-center gap-1 text-indigo-600 hover:underline dark:text-indigo-400"
            >
              <FileText className="h-3 w-3 shrink-0" />
              <span className="max-w-[140px] truncate">{resource.note_title}</span>
            </Link>
          )}
          <span className="tabular-nums">{formatDate(resource.created_at)}</span>
        </div>
      </div>

      <div className="flex items-center gap-2 border-t border-zinc-100 bg-zinc-50/75 px-3.5 py-2.5 dark:border-zinc-800/80 dark:bg-zinc-950/40">
        {canPreview && onPreview && (
          <button
            type="button"
            onClick={() => onPreview(resource)}
            className="inline-flex min-h-[40px] min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-indigo-200/90 bg-indigo-50/90 px-3 py-2 text-xs font-semibold text-indigo-700 transition-colors hover:border-indigo-300 hover:bg-indigo-100 active:scale-[0.99] sm:min-h-0 dark:border-indigo-700/70 dark:bg-indigo-950/60 dark:text-indigo-200 dark:hover:border-indigo-500 dark:hover:bg-indigo-900/70"
          >
            <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>在线预览</span>
          </button>
        )}
        {hasDownloadUrl ? (
          <a
            href={safeDownloadUrl}
            download={resource.original_name || true}
            onClick={() => onDownloaded?.()}
            className="inline-flex min-h-[40px] min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-indigo-500 active:scale-[0.99] sm:min-h-0"
          >
            <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>下载</span>
          </a>
        ) : (
          <span className="inline-flex min-h-[40px] min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-zinc-200/90 bg-zinc-100/90 px-3 py-2 text-xs font-medium text-zinc-500 sm:min-h-0 dark:border-zinc-700/70 dark:bg-zinc-800/80 dark:text-zinc-400">
            离线未收录
          </span>
        )}
      </div>
    </div>
  );
}
