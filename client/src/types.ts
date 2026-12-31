export interface SiteStats {
  noteCount: number;
  resourceCount: number;
  categoryCount: number;
  gameCount?: number;
  totalViews: number;
  totalDownloads: number;
  totalStorageBytes: number;
}

export interface GameItem {
  id: number;
  name: string;
  platform: string;
  account_id: string;
  server_info: string;
  description: string;
  screenshot_resource_id: number | null;
  screenshot_name?: string | null;
  screenshot_url: string | null;
  screenshot_download_url: string | null;
  sort_order: number;
  is_public: boolean;
  created_at: string;
}

export interface SiteSettings {
  site_title: string;
  site_subtitle: string;
  owner_name: string;
  footer_text: string;
  stats: SiteStats;
}

export interface AuthState {
  authenticated: boolean;
  isDefaultPassword: boolean;
  loading: boolean;
}

export interface Category {
  id: number;
  name: string;
  description: string;
  sort_order: number;
  created_at: string;
  note_count?: number;
  resource_count?: number;
}

export interface TagItem {
  name: string;
  count: number;
}

export type FileType =
  | 'image'
  | 'pdf'
  | 'word'
  | 'ppt'
  | 'excel'
  | 'archive'
  | 'markdown'
  | 'text'
  | 'video'
  | 'audio'
  | 'other';

export interface ResourceItem {
  id: number;
  title: string;
  description: string;
  original_name: string;
  stored_name?: string;
  mime_type: string;
  file_ext: string;
  file_size: number;
  file_type: FileType;
  note_id: number | null;
  note_title?: string | null;
  category_id: number | null;
  category_name?: string | null;
  is_public: boolean;
  is_inline_asset?: boolean;
  downloads: number;
  created_at: string;
  view_url: string;
  download_url: string;
}

export interface NoteSummary {
  id: number;
  title: string;
  summary: string;
  category_id: number | null;
  category_name: string | null;
  tags: string[];
  is_published: boolean;
  is_pinned: boolean;
  views: number;
  downloads: number;
  attachment_count: number;
  created_at: string;
  updated_at: string;
}

export interface NoteDetail extends NoteSummary {
  content: string;
  attachments: ResourceItem[];
}
