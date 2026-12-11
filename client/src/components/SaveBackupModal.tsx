import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCopy,
  Database,
  Download,
  FileJson,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
  AlertTriangle,
  X,
} from 'lucide-react';
import { soundEngine } from '../lib/sound';

export interface SaveBackupModalProps {
  open: boolean;
  onClose: () => void;
}

export interface DongdongSaveBackupPayload {
  version: 1;
  app: 'dongdong-cabin';
  exportedAt: string;
  data: Record<string, string>;
}

type BackupCategoryId = 'character_decor' | 'pastoral_collection' | 'arcade_dungeon';

interface ScannedSaveEntry {
  key: string;
  value: string;
  bytes: number;
  label: string;
  category: BackupCategoryId;
}

interface CategorySummary {
  id: BackupCategoryId;
  title: string;
  emoji: string;
  subtitle: string;
  entries: ScannedSaveEntry[];
  totalBytes: number;
}

interface RestoreResult {
  restoredCount: number;
  ignoredCount: number;
  restoredBytes: number;
  exportedAt: string | null;
  sourceName: string;
}

const DONGDONG_KEY_PREFIX = 'dongdong_';
const BACKUP_APP_ID = 'dongdong-cabin';

const CATEGORY_META: Record<
  BackupCategoryId,
  { title: string; emoji: string; subtitle: string; badgeClass: string }
> = {
  character_decor: {
    title: '角色与装修',
    emoji: '🏡',
    subtitle: '角色外观 · 宠物羁绊 · 家具布局 · 偏好设置',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-400/70',
  },
  pastoral_collection: {
    title: '田园生活与收藏',
    emoji: '🌻',
    subtitle: '小镇经济 · 农田花圃 · 料理成就 · 相册八音盒',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-400/70',
  },
  arcade_dungeon: {
    title: '游艺厅与地牢战绩',
    emoji: '🕹️',
    subtitle: '21+ 街机纪录 · 空洞地牢 · 无尽塔 · 躺平发育',
    badgeClass: 'bg-indigo-100 text-indigo-900 border-indigo-400/70',
  },
};

const KNOWN_KEY_DIRECTORY: Record<string, { label: string; category: BackupCategoryId }> = {
  // 角色与装修
  dongdong_cabin_character_v1: { label: '冒险者形象与昵称', category: 'character_decor' },
  dongdong_cabin_pet_v1: { label: '伙伴宠物形象与名字', category: 'character_decor' },
  dongdong_pet_bond_v1: { label: '宠物亲密度与等级', category: 'character_decor' },
  dongdong_cabin_decor_v2: { label: '小屋装修与家具摆放', category: 'character_decor' },
  dongdong_cabin_explore_v1: { label: '小屋探索与交互记录', category: 'character_decor' },
  dongdong_equipped_title_v1: { label: '护照当前佩戴称号', category: 'character_decor' },
  dongdong_custom_mural_v1: { label: '自定义像素壁画作品', category: 'character_decor' },
  dongdong_mural_rewarded_v1: { label: '像素壁画奖励状态', category: 'character_decor' },
  dongdong_audio_prefs_v1: { label: '全站音效与音量偏好', category: 'character_decor' },
  dongdong_world_bgm_v1: { label: '世界背景音乐配置', category: 'character_decor' },
  dongdong_dungeon_bgm_muted: { label: '地牢音乐静音开关', category: 'character_decor' },
  dongdong_dungeon_bgm_vol: { label: '地牢音乐音量设置', category: 'character_decor' },
  dongdong_dungeon_keybinds_v1: { label: '地牢自定义键位方案', category: 'character_decor' },
  dongdong_pomodoro_v1: { label: '番茄钟学习专注记录', category: 'character_decor' },

  // 田园生活与收藏
  dongdong_town_meta_v1: { label: '小镇蜂蜜币经济与扭蛋图鉴', category: 'pastoral_collection' },
  dongdong_farm_v1: { label: '像素农场与作物成长', category: 'pastoral_collection' },
  dongdong_flower_garden_v1: { label: '温室花圃与花种收藏', category: 'pastoral_collection' },
  dongdong_cooking_v1: { label: '像素厨房料理与食谱', category: 'pastoral_collection' },
  dongdong_claimed_ach_v1: { label: '已领取成就奖杯记录', category: 'pastoral_collection' },
  dongdong_daily_quests_v1: { label: '每日小镇委托任务', category: 'pastoral_collection' },
  dongdong_daily_fortune_v1: { label: '每日神龛占卜运势', category: 'pastoral_collection' },
  dongdong_treasure_hunt_v1: { label: '小镇寻宝探险进度', category: 'pastoral_collection' },
  dongdong_photo_album_v1: { label: '像素照相馆珍藏相册', category: 'pastoral_collection' },
  dongdong_musicbox_v1: { label: '像素八音盒自编乐谱', category: 'pastoral_collection' },
  dongdong_guestbook_liked_v1: { label: '小镇留言板点赞记录', category: 'pastoral_collection' },

  // 游艺厅与地牢战绩
  dongdong_hollow_save_v1: { label: '空洞地牢冒险进度存档', category: 'arcade_dungeon' },
  dongdong_dungeon_relics_v1: { label: '地牢已发现遗物图鉴', category: 'arcade_dungeon' },
  dongdong_endless_tower_best_v1: { label: '无尽试炼塔最高层数', category: 'arcade_dungeon' },
  dongdong_lying_flat_v1: { label: '躺平发育 / 猛鬼宿舍存档', category: 'arcade_dungeon' },
  dongdong_archery_best_v1: { label: '森林射箭最高纪录', category: 'arcade_dungeon' },
  dongdong_breakout_best_v1: { label: '霓虹打砖块最高纪录', category: 'arcade_dungeon' },
  dongdong_csquiz_best_v1: { label: 'CS 知识问答最高纪录', category: 'arcade_dungeon' },
  dongdong_furry2048_best_v1: { label: '萌宠 2048 最高纪录', category: 'arcade_dungeon' },
  dongdong_galaga_best_v1: { label: '太空侵略者最高纪录', category: 'arcade_dungeon' },
  dongdong_gomoku_stats_v1: { label: '五子棋对弈胜负统计', category: 'arcade_dungeon' },
  dongdong_mahjong_best_v1: { label: '麻将连连看最佳成绩', category: 'arcade_dungeon' },
  dongdong_memory_best_v1: { label: '记忆翻牌最佳成绩', category: 'arcade_dungeon' },
  dongdong_minesweeper_best_v1: { label: '像素扫雷最快通关', category: 'arcade_dungeon' },
  dongdong_monopoly_best_v1: { label: '小镇大富翁最佳战绩', category: 'arcade_dungeon' },
  dongdong_neonsnake_best_v1: { label: '霓虹贪吃蛇最高纪录', category: 'arcade_dungeon' },
  dongdong_racer_best_v1: { label: '像素极速赛车最快纪录', category: 'arcade_dungeon' },
  dongdong_rhythm_best_v1: { label: '节奏大师最高连击分', category: 'arcade_dungeon' },
  dongdong_skyrunner3d_best_v1: { label: '3D 空中跑酷最高纪录', category: 'arcade_dungeon' },
  dongdong_spooky_pacman_best_v1: { label: '幽灵吃豆人最高纪录', category: 'arcade_dungeon' },
  dongdong_tetris_best_v1: { label: '经典俄罗斯方块最高分', category: 'arcade_dungeon' },
  dongdong_whack_best_v1: { label: '像素打地鼠最高纪录', category: 'arcade_dungeon' },
};

function getUtf8ByteLength(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  return text.length * 2;
}

function formatKb(bytes: number): string {
  if (bytes <= 0) return '0.00 KB';
  const kb = bytes / 1024;
  if (kb < 0.01) return '<0.01 KB';
  return `${kb.toFixed(2)} KB`;
}

function formatLocalDateStamp(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatIsoTimestamp(iso: string | null): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function classifySaveKey(key: string): { label: string; category: BackupCategoryId } {
  const known = KNOWN_KEY_DIRECTORY[key];
  if (known) return known;

  const lower = key.toLowerCase();
  if (
    /(_best_|_stats_|dungeon|hollow|lying_flat|tower|relic|arcade|game|landlord|liar|poker|chess|pacman|tetris|snake|racer|rhythm|breakout|archery|mahjong|memory|minesweeper|monopoly|gomoku|galaga|whack|skyrunner|2048|quiz)/.test(
      lower
    )
  ) {
    return { label: key.replace(/^dongdong_/, ''), category: 'arcade_dungeon' };
  }

  if (
    /(farm|flower|garden|cook|kitchen|fish|aquarium|town|ach|quest|fortune|treasure|photo|album|music|gacha|guestbook|trophy|passport)/.test(
      lower
    )
  ) {
    return { label: key.replace(/^dongdong_/, ''), category: 'pastoral_collection' };
  }

  return { label: key.replace(/^dongdong_/, ''), category: 'character_decor' };
}

function scanLocalStorageSaves(): ScannedSaveEntry[] {
  if (typeof window === 'undefined') return [];
  const entries: ScannedSaveEntry[] = [];
  try {
    const storage = window.localStorage;
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key || !key.startsWith(DONGDONG_KEY_PREFIX)) continue;
      const value = storage.getItem(key);
      if (value === null) continue;
      const { label, category } = classifySaveKey(key);
      entries.push({
        key,
        value,
        bytes: getUtf8ByteLength(key) + getUtf8ByteLength(value),
        label,
        category,
      });
    }
  } catch {
    return [];
  }

  entries.sort((a, b) => a.key.localeCompare(b.key));
  return entries;
}

function buildBackupPayload(entries: ScannedSaveEntry[]): DongdongSaveBackupPayload {
  const data: Record<string, string> = {};
  for (const entry of entries) {
    data[entry.key] = entry.value;
  }
  return {
    version: 1,
    app: BACKUP_APP_ID,
    exportedAt: new Date().toISOString(),
    data,
  };
}

interface ParsedValidationResult {
  ok: true;
  safeEntries: Array<[string, string]>;
  ignoredCount: number;
  exportedAt: string | null;
}

interface ParsedValidationError {
  ok: false;
  error: string;
}

function validateBackupJson(rawText: string): ParsedValidationResult | ParsedValidationError {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { ok: false, error: '存档内容为空，请先选择 JSON 文件或粘贴完整的备份代码。' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: 'JSON 格式解析失败，请确认粘贴或导入的是完整的东东小镇存档文件。' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: '存档根节点格式无效，必须为标准 JSON 对象。' };
  }

  const record = parsed as Record<string, unknown>;
  if (record.app !== BACKUP_APP_ID) {
    return {
      ok: false,
      error: `存档校验失败：app 字段必须为 "${BACKUP_APP_ID}"（当前文件不是东东小镇官方备份）。`,
    };
  }

  if (
    !record.data ||
    typeof record.data !== 'object' ||
    Array.isArray(record.data)
  ) {
    return {
      ok: false,
      error: '存档校验失败：缺少有效的 data 存档字典对象。',
    };
  }

  if (record.version !== undefined && (typeof record.version !== 'number' || !Number.isFinite(record.version))) {
    return {
      ok: false,
      error: '存档校验失败：version 版本字段格式异常。',
    };
  }

  const safeEntries: Array<[string, string]> = [];
  let ignoredCount = 0;

  for (const [k, v] of Object.entries(record.data as Record<string, unknown>)) {
    if (
      typeof k === 'string' &&
      k.startsWith(DONGDONG_KEY_PREFIX) &&
      typeof v === 'string'
    ) {
      safeEntries.push([k, v]);
    } else {
      ignoredCount++;
    }
  }

  if (safeEntries.length === 0) {
    return {
      ok: false,
      error: '该备份文件中未包含任何合法的 dongdong_* 存档条目，已取消写入以保护当前数据。',
    };
  }

  const exportedAt = typeof record.exportedAt === 'string' ? record.exportedAt : null;
  return {
    ok: true,
    safeEntries,
    ignoredCount,
    exportedAt,
  };
}

export function SaveBackupModal({ open, onClose }: SaveBackupModalProps) {
  const [entries, setEntries] = useState<ScannedSaveEntry[]>([]);
  const [expandedCategory, setExpandedCategory] = useState<BackupCategoryId | null>(null);
  const [copiedBadge, setCopiedBadge] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [pasteText, setPasteText] = useState('');
  const [showPasteArea, setShowPasteArea] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [restoreResult, setRestoreResult] = useState<RestoreResult | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const exportTimerRef = useRef<number | null>(null);

  const refreshScan = useCallback(() => {
    setEntries(scanLocalStorageSaves());
  }, []);

  useEffect(() => {
    if (!open) return;
    refreshScan();
    setImportError(null);
    setRestoreResult(null);
    setCopiedBadge(false);
    setExportNotice(null);
  }, [open, refreshScan]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        soundEngine.playClick();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (exportTimerRef.current !== null) window.clearTimeout(exportTimerRef.current);
    };
  }, []);

  const categories: CategorySummary[] = useMemo(() => {
    const order: BackupCategoryId[] = [
      'character_decor',
      'pastoral_collection',
      'arcade_dungeon',
    ];
    return order.map((id) => {
      const catEntries = entries.filter((item) => item.category === id);
      const totalBytes = catEntries.reduce((sum, item) => sum + item.bytes, 0);
      const meta = CATEGORY_META[id];
      return {
        id,
        title: meta.title,
        emoji: meta.emoji,
        subtitle: meta.subtitle,
        entries: catEntries,
        totalBytes,
      };
    });
  }, [entries]);

  const totalBytes = useMemo(
    () => entries.reduce((sum, item) => sum + item.bytes, 0),
    [entries]
  );

  const handleExportDownload = useCallback(() => {
    const latest = scanLocalStorageSaves();
    setEntries(latest);
    const payload = buildBackupPayload(latest);
    const jsonText = JSON.stringify(payload, null, 2);
    const filename = `dongdong-cabin-save-${formatLocalDateStamp(new Date())}.json`;

    try {
      const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);

      soundEngine.playSecretUnlock();
      setExportNotice(`已导出 ${filename}（${latest.length} 项存档 · ${formatKb(getUtf8ByteLength(jsonText))}）`);
      if (exportTimerRef.current !== null) window.clearTimeout(exportTimerRef.current);
      exportTimerRef.current = window.setTimeout(() => setExportNotice(null), 4500);
    } catch {
      setImportError('浏览器阻止了文件下载，请改用「复制存档代码」手动保存。');
    }
  }, []);

  const handleCopyJson = useCallback(async () => {
    const latest = scanLocalStorageSaves();
    setEntries(latest);
    const payload = buildBackupPayload(latest);
    const jsonText = JSON.stringify(payload, null, 2);

    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(jsonText);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = jsonText;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      soundEngine.playClick();
      setCopiedBadge(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedBadge(false), 2600);
    } else {
      setImportError('剪贴板写入失败，请尝试点击「导出全站 JSON 存档文件」。');
    }
  }, []);

  const applyValidatedImport = useCallback(
    (rawText: string, sourceName: string) => {
      setImportError(null);
      setRestoreResult(null);

      const validation = validateBackupJson(rawText);
      if (!validation.ok) {
        soundEngine.playHurt();
        setImportError(validation.error);
        return;
      }

      let restoredBytes = 0;
      try {
        for (const [key, value] of validation.safeEntries) {
          // Double guard: strictly only write dongdong_* keys
          if (!key.startsWith(DONGDONG_KEY_PREFIX)) continue;
          window.localStorage.setItem(key, value);
          restoredBytes += getUtf8ByteLength(key) + getUtf8ByteLength(value);
        }
      } catch {
        soundEngine.playHurt();
        setImportError(
          '写入浏览器本地存储时发生异常（可能超出存储空间上限），部分条目未写入。'
        );
        return;
      }

      refreshScan();
      soundEngine.playSecretUnlock();
      setRestoreResult({
        restoredCount: validation.safeEntries.length,
        ignoredCount: validation.ignoredCount,
        restoredBytes,
        exportedAt: validation.exportedAt,
        sourceName,
      });
      setPasteText('');
      setShowPasteArea(false);
    },
    [refreshScan]
  );

  const handleFileSelected = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      // Reset input so re-selecting the same file still fires onChange
      e.target.value = '';
      if (!file) return;

      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        applyValidatedImport(text, file.name);
      };
      reader.onerror = () => {
        soundEngine.playHurt();
        setImportError(`无法读取文件「${file.name}」，请重试或改用粘贴代码恢复。`);
      };
      reader.readAsText(file, 'utf-8');
    },
    [applyValidatedImport]
  );

  const handlePasteRestore = useCallback(() => {
    applyValidatedImport(pasteText, '粘贴的存档代码');
  }, [applyValidatedImport, pasteText]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-backup-vault-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          soundEngine.playClick();
          onClose();
        }
      }}
    >
      {/* Stardew Wood-and-Brass Vault Container */}
      <div
        className="relative flex w-full max-w-2xl max-h-[90vh] flex-col overflow-hidden rounded-2xl border-[4px] border-[#c68a28]"
        style={{
          background:
            'linear-gradient(180deg, #542817 0%, #3d1b0e 24%, #2c1209 100%)',
          boxShadow:
            '0 24px 60px rgba(0, 0, 0, 0.78), inset 0 0 0 2px rgba(254, 240, 138, 0.28)',
        }}
      >
        {/* Decorative Brass Corner Rivets */}
        <span className="pointer-events-none absolute top-2 left-2 z-20 h-2.5 w-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#b45309]" />
        <span className="pointer-events-none absolute top-2 right-2 z-20 h-2.5 w-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#b45309]" />
        <span className="pointer-events-none absolute bottom-2 left-2 z-20 h-2.5 w-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#b45309]" />
        <span className="pointer-events-none absolute bottom-2 right-2 z-20 h-2.5 w-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#b45309]" />

        {/* ==================== Brass Vault Header ==================== */}
        <div
          className="relative shrink-0 border-b-2 border-[#b4741a]/80 px-4 py-3.5 sm:px-5"
          style={{
            background:
              'linear-gradient(135deg, #65301a 0%, #492011 55%, #34140a 100%)',
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#fef08a] bg-gradient-to-br from-[#fde047] via-[#f59e0b] to-[#b45309] text-xl">
                💾
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    id="save-backup-vault-title"
                    className="truncate text-base font-black tracking-wide text-[#fef3c7] sm:text-lg"
                  >
                    东东小镇 · 全站存档备份与云端迁移舱
                  </h2>
                  <span className="hidden items-center gap-1 rounded-full border border-[#fbbf24]/50 bg-[#fbbf24]/20 px-2 py-0.5 text-[10px] font-extrabold text-[#fde68a] sm:inline-flex">
                    <ShieldCheck className="h-3 w-3" />
                    SAFE VAULT v1
                  </span>
                </div>
                <p className="truncate text-[11px] text-[#e7c79a]/90 sm:text-xs">
                  自动扫描全部 <code className="font-mono text-[#fde68a]">dongdong_*</code> 本地档案 · 一键打包迁移与安全校验恢复
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border-2 border-[#b4741a]/75 bg-[#2a120a]/85 text-[#fde68a] transition-colors hover:border-[#fbbf24] hover:bg-[#7c2d12]"
              aria-label="关闭存档备份舱"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* ==================== Parchment Vault Body ==================== */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4">
          <div
            className="flex flex-col gap-3.5 rounded-xl border-2 border-[#a16207]/80 p-3.5 sm:p-4"
            style={{
              background:
                'linear-gradient(180deg, #fdf6e3 0%, #f7ebd0 52%, #efe0be 100%)',
            }}
          >
            {/* Celebratory Restored Banner */}
            {restoreResult && (
              <div className="rounded-xl border-2 border-emerald-600 bg-gradient-to-r from-emerald-50 via-amber-50 to-emerald-50 p-3.5 text-emerald-950">
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2.5">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-500 bg-emerald-600 text-white">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-black text-emerald-900">
                        🎉 存档安全恢复成功！已写入 {restoreResult.restoredCount} 项东东小镇档案
                      </div>
                      <p className="mt-0.5 text-[11px] font-medium text-emerald-800/90">
                        来源：{restoreResult.sourceName} · 恢复体积 {formatKb(restoreResult.restoredBytes)}
                        {formatIsoTimestamp(restoreResult.exportedAt)
                          ? ` · 备份时间 ${formatIsoTimestamp(restoreResult.exportedAt)}`
                          : ''}
                        {restoreResult.ignoredCount > 0
                          ? `（已安全拦截 ${restoreResult.ignoredCount} 项非 dongdong_* 键）`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playDoorOpen();
                      window.location.reload();
                    }}
                    className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border-2 border-emerald-800 bg-gradient-to-b from-emerald-500 to-emerald-700 px-3.5 py-2 text-xs font-black text-white transition-transform hover:brightness-105 active:scale-[0.98]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    🔄 立即刷新生效
                  </button>
                </div>
              </div>
            )}

            {/* Validation / IO Error Alert */}
            {importError && (
              <div className="flex items-start gap-2.5 rounded-xl border-2 border-rose-500/80 bg-rose-50 px-3.5 py-2.5 text-rose-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <div className="flex-1 text-xs font-bold leading-relaxed">{importError}</div>
                <button
                  type="button"
                  onClick={() => setImportError(null)}
                  className="cursor-pointer rounded p-0.5 text-rose-500 hover:bg-rose-100 hover:text-rose-800"
                  aria-label="关闭错误提示"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Export Notice */}
            {exportNotice && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-500/80 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900">
                <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                <span className="truncate">{exportNotice}</span>
              </div>
            )}

            {/* ==================== Section 1: Auto-Discovered Summary Table ==================== */}
            <section className="rounded-xl border-2 border-[#c8a26a] bg-[#fffbeb]/85 p-3">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#c8a26a] pb-2">
                <div className="flex items-center gap-2">
                  <Database className="h-4 w-4 text-[#92400e]" />
                  <h3 className="text-xs font-black tracking-wide text-[#451a03] sm:text-sm">
                    当前浏览器全站存档清单
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#c68a28]/70 bg-[#fef3c7] px-2.5 py-0.5 text-[11px] font-extrabold text-[#78350f]">
                    <HardDrive className="h-3 w-3" />
                    {entries.length} 项键位 · {formatKb(totalBytes)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      refreshScan();
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#c8a26a] bg-[#fdf6e3] px-2 py-0.5 text-[11px] font-bold text-[#78350f] transition-colors hover:bg-[#fef3c7]"
                    title="重新扫描 localStorage"
                  >
                    <RefreshCw className="h-3 w-3" />
                    刷新
                  </button>
                </div>
              </div>

              {/* Categorized Summary Table */}
              <div className="overflow-hidden rounded-lg border border-[#d4b581]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="bg-[#f3e1bc] text-[11px] font-extrabold text-[#78350f]">
                      <th className="px-3 py-2">存档分类</th>
                      <th className="w-20 px-2 py-2 text-right">条目数</th>
                      <th className="w-24 px-3 py-2 text-right">占用空间</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e6cfa3] bg-[#fffdf5]">
                    {categories.map((cat) => {
                      const isExpanded = expandedCategory === cat.id;
                      const meta = CATEGORY_META[cat.id];
                      return (
                        <FragmentRow
                          key={cat.id}
                          category={cat}
                          badgeClass={meta.badgeClass}
                          expanded={isExpanded}
                          onToggle={() => {
                            soundEngine.playClick();
                            setExpandedCategory(isExpanded ? null : cat.id);
                          }}
                        />
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-[#d4b581] bg-[#f7ebd0] font-black text-[#451a03]">
                      <td className="px-3 py-2 text-xs">
                        📦 全部 <code className="font-mono text-[11px] text-[#92400e]">dongdong_*</code> 存档合计
                      </td>
                      <td className="px-2 py-2 text-right font-mono text-xs">
                        {entries.length} 项
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-xs">
                        {formatKb(totalBytes)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {entries.length === 0 && (
                <p className="mt-2 text-center text-[11px] font-medium text-[#92400e]">
                  当前浏览器尚未检测到任何 <code className="font-mono">dongdong_*</code> 存档，您仍可直接导入旧设备的 JSON 备份文件。
                </p>
              )}
            </section>

            {/* ==================== Section 2: One-Click Export ==================== */}
            <section className="rounded-xl border-2 border-[#c8a26a] bg-[#fffbeb]/85 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileJson className="h-4 w-4 text-[#92400e]" />
                  <h3 className="text-xs font-black tracking-wide text-[#451a03] sm:text-sm">
                    一键备份导出（跨设备 / 换浏览器迁移）
                  </h3>
                </div>
                {copiedBadge && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500 bg-emerald-100 px-2.5 py-0.5 text-[11px] font-black text-emerald-800">
                    <Check className="h-3 w-3" />
                    已复制到剪贴板
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={handleExportDownload}
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-[#78350f] bg-gradient-to-b from-[#fcd34d] via-[#f59e0b] to-[#d97706] px-4 py-2.5 text-xs font-black text-[#3b1506] transition-transform hover:brightness-105 active:scale-[0.98] sm:text-sm"
                >
                  <Download className="h-4 w-4 shrink-0" />
                  <span>📥 导出全站 JSON 存档文件</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-[#92400e] bg-gradient-to-b from-[#fef3c7] to-[#fde68a] px-4 py-2.5 text-xs font-black text-[#451a03] transition-colors hover:from-[#fef9c3] hover:to-[#fcd34d] active:scale-[0.98] sm:text-sm"
                >
                  {copiedBadge ? (
                    <>
                      <Check className="h-4 w-4 shrink-0 text-emerald-700" />
                      <span className="text-emerald-800">✅ 已复制存档代码！</span>
                    </>
                  ) : (
                    <>
                      <ClipboardCopy className="h-4 w-4 shrink-0" />
                      <span>📋 复制存档代码</span>
                    </>
                  )}
                </button>
              </div>
            </section>

            {/* ==================== Section 3: Safe Validated Import ==================== */}
            <section className="rounded-xl border-2 border-[#c8a26a] bg-[#fffbeb]/85 p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Upload className="h-4 w-4 text-[#92400e]" />
                  <h3 className="text-xs font-black tracking-wide text-[#451a03] sm:text-sm">
                    安全校验导入与存档恢复
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/60 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                  <ShieldCheck className="h-3 w-3" />
                  仅写入 dongdong_* 键位
                </span>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileSelected}
                className="hidden"
              />

              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    fileInputRef.current?.click();
                  }}
                  className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-[#3f6212] bg-gradient-to-b from-[#84cc16] to-[#4d7c0f] px-4 py-2.5 text-xs font-black text-white transition-transform hover:brightness-105 active:scale-[0.98] sm:text-sm"
                >
                  <Upload className="h-4 w-4 shrink-0" />
                  <span>📤 导入 JSON 存档恢复</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setShowPasteArea((prev) => !prev);
                    setImportError(null);
                  }}
                  className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border-2 border-[#b4741a] bg-[#fdf6e3] px-3.5 py-2.5 text-xs font-extrabold text-[#78350f] transition-colors hover:bg-[#fef3c7]"
                >
                  {showPasteArea ? '收起粘贴框' : '📝 粘贴 JSON 代码恢复'}
                </button>
              </div>

              {showPasteArea && (
                <div className="mt-2.5 flex flex-col gap-2 rounded-lg border border-[#d4b581] bg-[#fdf6e3] p-2.5">
                  <textarea
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    rows={4}
                    placeholder='在此粘贴完整的东东小镇存档 JSON（例如 {"version":1,"app":"dongdong-cabin","exportedAt":...,"data":{...}}）'
                    className="w-full resize-y rounded-lg border border-[#c8a26a] bg-[#fffdf5] p-2 font-mono text-[11px] text-[#451a03] placeholder:text-[#a16207]/60 focus:border-[#b45309] focus:outline-none"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-medium text-[#92400e]">
                      将严格校验 <code className="font-mono">app === &quot;dongdong-cabin&quot;</code> 与键名前缀
                    </span>
                    <button
                      type="button"
                      disabled={!pasteText.trim()}
                      onClick={handlePasteRestore}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-2 border-[#78350f] bg-[#d97706] px-3 py-1.5 text-xs font-black text-white transition-colors hover:bg-[#b45309] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      校验并恢复存档
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>

        {/* ==================== Brass Vault Footer ==================== */}
        <div
          className="flex shrink-0 items-center justify-between gap-2 border-t-2 border-[#b4741a]/75 px-4 py-2.5 text-[11px] text-[#e7c79a]/90 sm:px-5"
          style={{
            background:
              'linear-gradient(135deg, #3a180c 0%, #2b1108 100%)',
          }}
        >
          <span className="truncate">
            💡 建议定期导出 JSON 备份；恢复存档后点击「立即刷新生效」即可载入全部进度
          </span>
          <span className="hidden shrink-0 font-mono text-[10px] text-[#fde68a]/80 sm:inline">
            ESC 关闭
          </span>
        </div>
      </div>
    </div>
  );
}

interface FragmentRowProps {
  category: CategorySummary;
  badgeClass: string;
  expanded: boolean;
  onToggle: () => void;
}

function FragmentRow({ category, badgeClass, expanded, onToggle }: FragmentRowProps) {
  const hasEntries = category.entries.length > 0;
  return (
    <>
      <tr
        onClick={hasEntries ? onToggle : undefined}
        className={
          hasEntries
            ? 'cursor-pointer transition-colors hover:bg-[#fef3c7]/75'
            : 'opacity-70'
        }
      >
        <td className="px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="text-[#92400e]">
              {hasEntries ? (
                expanded ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )
              ) : (
                <span className="inline-block h-3.5 w-3.5" />
              )}
            </span>
            <span className="text-sm">{category.emoji}</span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-extrabold text-[#451a03]">{category.title}</span>
                <span
                  className={`hidden rounded-full border px-1.5 py-0.5 text-[10px] font-bold sm:inline-block ${badgeClass}`}
                >
                  {hasEntries ? '点击展开明细' : '暂无记录'}
                </span>
              </div>
              <div className="truncate text-[10px] text-[#92400e]/85">
                {category.subtitle}
              </div>
            </div>
          </div>
        </td>
        <td className="px-2 py-2 text-right font-mono font-bold text-[#78350f]">
          {category.entries.length} 项
        </td>
        <td className="px-3 py-2 text-right font-mono font-bold text-[#78350f]">
          {formatKb(category.totalBytes)}
        </td>
      </tr>

      {expanded && hasEntries && (
        <tr>
          <td colSpan={3} className="bg-[#fdf6e3] px-3 py-2">
            <div className="max-h-36 overflow-y-auto rounded-lg border border-[#e0c38e] bg-[#fffdf7] divide-y divide-[#f1dfb9]">
              {category.entries.map((entry) => (
                <div
                  key={entry.key}
                  className="flex items-center justify-between gap-2 px-2.5 py-1 text-[11px]"
                >
                  <div className="min-w-0 flex items-center gap-1.5">
                    <span className="font-bold text-[#451a03] truncate">{entry.label}</span>
                    <code className="hidden truncate font-mono text-[10px] text-[#92400e]/80 sm:inline">
                      {entry.key}
                    </code>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] font-semibold text-[#78350f]">
                    {formatKb(entry.bytes)}
                  </span>
                </div>
              ))}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
