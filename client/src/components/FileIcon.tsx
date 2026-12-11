import {
  File,
  FileArchive,
  FileAudio,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Presentation,
} from 'lucide-react';
import type { FileType } from '../types';
import { FILE_TYPE_META } from '../lib/api';

export function FileIcon({ type, className = 'h-5 w-5' }: { type: FileType; className?: string }) {
  const color = FILE_TYPE_META[type]?.colorClass || 'text-zinc-500';
  const cls = `${className} ${color}`;

  switch (type) {
    case 'image':
      return <FileImage className={cls} />;
    case 'pdf':
    case 'word':
    case 'text':
      return <FileText className={cls} />;
    case 'ppt':
      return <Presentation className={cls} />;
    case 'excel':
      return <FileSpreadsheet className={cls} />;
    case 'archive':
      return <FileArchive className={cls} />;
    case 'markdown':
      return <FileCode2 className={cls} />;
    case 'video':
      return <FileVideo className={cls} />;
    case 'audio':
      return <FileAudio className={cls} />;
    default:
      return <File className={cls} />;
  }
}
