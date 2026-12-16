import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  api,
  type GuestbookCardColor,
  type GuestbookEntry,
} from '../lib/api';
import { SPECIES_OPTIONS, type CharacterConfig } from '../lib/character';
import { soundEngine } from '../lib/sound';
import { getEquippedTitle, type PassportTitleDef } from '../lib/townPassport';
import { PixelUiIcon } from './PixelUiIcons';

export interface GuestbookModalProps {
  open: boolean;
  character: CharacterConfig;
  onClose: () => void;
}

const LIKED_STORAGE_KEY = 'dongdong_guestbook_liked_v1';

interface PaperTheme {
  id: GuestbookCardColor;
  label: string;
  swatch: string;
  cardBg: string;
  cardBorder: string;
  headerBorder: string;
  ruleColor: string;
  stampBg: string;
  stampBorder: string;
  textColor: string;
  subTextColor: string;
}

const PAPER_THEMES: readonly PaperTheme[] = [
  {
    id: 'cream',
    label: '奶油信纸',
    swatch: '#fef3c7',
    cardBg: '#fffbeb',
    cardBorder: '#b45309',
    headerBorder: '#f59e0b',
    ruleColor: 'rgba(180, 83, 9, 0.14)',
    stampBg: '#fef3c7',
    stampBorder: '#d97706',
    textColor: '#451a03',
    subTextColor: '#92400e',
  },
  {
    id: 'sakura',
    label: '樱花粉纸',
    swatch: '#ffe4e6',
    cardBg: '#fff1f2',
    cardBorder: '#be123c',
    headerBorder: '#fb7185',
    ruleColor: 'rgba(190, 18, 60, 0.13)',
    stampBg: '#ffe4e6',
    stampBorder: '#e11d48',
    textColor: '#4c0519',
    subTextColor: '#9f1239',
  },
  {
    id: 'sky',
    label: '晴空蓝纸',
    swatch: '#e0f2fe',
    cardBg: '#f0f9ff',
    cardBorder: '#0369a1',
    headerBorder: '#38bdf8',
    ruleColor: 'rgba(3, 105, 161, 0.13)',
    stampBg: '#e0f2fe',
    stampBorder: '#0284c7',
    textColor: '#0c4a6e',
    subTextColor: '#075985',
  },
  {
    id: 'mint',
    label: '薄荷绿纸',
    swatch: '#d1fae5',
    cardBg: '#ecfdf5',
    cardBorder: '#047857',
    headerBorder: '#34d399',
    ruleColor: 'rgba(4, 120, 87, 0.13)',
    stampBg: '#d1fae5',
    stampBorder: '#059669',
    textColor: '#064e3b',
    subTextColor: '#065f46',
  },
];

const PAPER_THEME_MAP: Record<GuestbookCardColor, PaperTheme> = {
  cream: PAPER_THEMES[0],
  sakura: PAPER_THEMES[1],
  sky: PAPER_THEMES[2],
  mint: PAPER_THEMES[3],
};

const MOOD_STICKERS: readonly { emoji: string; label: string }[] = [
  { emoji: '✨', label: '闪亮心情' },
  { emoji: '❤️', label: '超级喜欢' },
  { emoji: '🐾', label: '踩个爪印' },
  { emoji: '🎮', label: '来局游戏' },
  { emoji: '📚', label: '翻翻笔记' },
  { emoji: '🌸', label: '春日问候' },
];

const PIN_STYLES = [
  { head: '#dc2626', highlight: '#fca5a5', rim: '#7f1d1d', pos: 'left-4', tilt: '-rotate-[0.65deg]' },
  { head: '#d97706', highlight: '#fde68a', rim: '#78350f', pos: 'right-14', tilt: 'rotate-[0.6deg]' },
  { head: '#0284c7', highlight: '#bae6fd', rim: '#0c4a6e', pos: 'left-1/2 -translate-x-1/2', tilt: '-rotate-[0.45deg]' },
  { head: '#059669', highlight: '#a7f3d0', rim: '#064e3b', pos: 'left-5', tilt: 'rotate-[0.55deg]' },
];

function loadLikedIds(): Set<number> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return new Set();
    const raw = window.localStorage.getItem(LIKED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((v): v is number => typeof v === 'number' && Number.isInteger(v)));
  } catch {
    return new Set();
  }
}

function saveLikedIds(ids: Set<number>) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(LIKED_STORAGE_KEY, JSON.stringify(Array.from(ids)));
    }
  } catch {
    // ignore storage quota / private mode errors
  }
}

export function GuestbookModal({ open, character, onClose }: GuestbookModalProps) {
  const [entries, setEntries] = useState<GuestbookEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [nickname, setNickname] = useState(character.nickname || '绒谷旅人');
  const [cardColor, setCardColor] = useState<GuestbookCardColor>('cream');
  const [moodSticker, setMoodSticker] = useState<string>('✨');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [justPinnedId, setJustPinnedId] = useState<number | null>(null);

  const [likedIds, setLikedIds] = useState<Set<number>>(() => loadLikedIds());
  const [likingIds, setLikingIds] = useState<Set<number>>(() => new Set());
  const [equippedTitle, setEquippedTitle] = useState<PassportTitleDef>(() => getEquippedTitle());

  const justPinnedTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);

  const clearPinnedTimer = useCallback(() => {
    if (justPinnedTimerRef.current !== null) {
      window.clearTimeout(justPinnedTimerRef.current);
      justPinnedTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearPinnedTimer();
    };
  }, [clearPinnedTimer]);

  const speciesEmoji = useMemo(() => {
    const found = SPECIES_OPTIONS.find((opt) => opt.id === character.species);
    return found?.emoji || '🦊';
  }, [character.species]);

  const formattedTitleBadge = useMemo(
    () => `${equippedTitle.emoji} ${equippedTitle.name}`.trim(),
    [equippedTitle]
  );

  const fetchEntries = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await api.getGuestbook();
      if (!isMountedRef.current) return;
      setEntries(data);
    } catch (err) {
      if (!isMountedRef.current) return;
      setLoadError(err instanceof Error ? err.message : '加载明信片墙失败，请稍后重试');
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  // Sync character info, equipped title, liked set, and fetch latest postcards when opened
  useEffect(() => {
    if (!open) {
      clearPinnedTimer();
      setJustPinnedId(null);
      return;
    }
    setNickname((character.nickname || '绒谷旅人').slice(0, 24));
    setEquippedTitle(getEquippedTitle());
    setLikedIds(loadLikedIds());
    setSubmitError('');
    void fetchEntries();
  }, [open, character.nickname, fetchEntries, clearPinnedTimer]);

  // ESC key close (guard IME composition; blur active input/textarea first, close on second ESC)
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') {
        const activeEl = document.activeElement as HTMLElement | null;
        if (
          activeEl &&
          (activeEl.tagName === 'INPUT' ||
            activeEl.tagName === 'TEXTAREA' ||
            activeEl.isContentEditable)
        ) {
          e.preventDefault();
          activeEl.blur();
          return;
        }
        e.preventDefault();
        soundEngine.playClick();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const charCount = useMemo(() => Array.from(message).length, [message]);
  const activePaper = PAPER_THEME_MAP[cardColor];

  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (submitting) return;

    const cleanNick = nickname.trim();
    const cleanMsg = message.trim();

    if (Array.from(cleanNick).length < 1 || Array.from(cleanNick).length > 24) {
      setSubmitError('请填写 1~24 个字的访客昵称哦～');
      return;
    }
    if (Array.from(cleanMsg).length < 2) {
      setSubmitError('明信片至少写 2 个字再钉上墙吧～');
      return;
    }
    if (Array.from(cleanMsg).length > 220) {
      setSubmitError('明信片内容最多 220 个字哦～');
      return;
    }

    setSubmitting(true);
    setSubmitError('');
    try {
      const created = await api.postGuestbook({
        nickname: cleanNick,
        species_emoji: speciesEmoji,
        title_badge: formattedTitleBadge,
        mood_sticker: moodSticker,
        card_color: cardColor,
        message: cleanMsg,
      });
      if (!isMountedRef.current) return;
      soundEngine.playSecretUnlock();
      setEntries((prev) => [created, ...prev.filter((item) => item.id !== created.id)].slice(0, 60));
      setMessage('');
      setJustPinnedId(created.id);
      clearPinnedTimer();
      justPinnedTimerRef.current = window.setTimeout(() => {
        justPinnedTimerRef.current = null;
        if (!isMountedRef.current) return;
        setJustPinnedId((curr) => (curr === created.id ? null : curr));
      }, 4500);
    } catch (err) {
      if (!isMountedRef.current) return;
      setSubmitError(err instanceof Error ? err.message : '钉上明信片失败，请重试');
    } finally {
      if (isMountedRef.current) {
        setSubmitting(false);
      }
    }
  };

  const handleTextareaKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const handleLike = async (entryId: number) => {
    if (likedIds.has(entryId) || likingIds.has(entryId)) return;

    soundEngine.playClick();
    setLikingIds((prev) => new Set(prev).add(entryId));

    // Optimistic update
    setEntries((prev) =>
      prev.map((item) => (item.id === entryId ? { ...item, likes: item.likes + 1 } : item))
    );

    try {
      const updated = await api.likeGuestbook(entryId);
      if (!isMountedRef.current) return;
      setEntries((prev) => prev.map((item) => (item.id === entryId ? updated : item)));
      setLikedIds((prev) => {
        const next = new Set(prev);
        next.add(entryId);
        saveLikedIds(next);
        return next;
      });
    } catch {
      if (!isMountedRef.current) return;
      // Roll back optimistic increment on failure
      setEntries((prev) =>
        prev.map((item) =>
          item.id === entryId ? { ...item, likes: Math.max(0, item.likes - 1) } : item
        )
      );
    } finally {
      if (isMountedRef.current) {
        setLikingIds((prev) => {
          const next = new Set(prev);
          next.delete(entryId);
          return next;
        });
      }
    }
  };

  if (!open) return null;

  return (
    <div
      data-px-theme="cabin"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4"
      onClick={() => {
        soundEngine.playClick();
        onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="东东小屋像素明信片访客留言板"
    >
      {/* Handcrafted 16-bit Pixel RPG Modal Shell */}
      <div
        className="px-modal max-h-[92vh] w-full max-w-4xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pixel Wooden Header */}
        <div className="px-modal-head flex-wrap px-4 py-2.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[#fae094] shadow-[inset_0_2px_0_#fff7d6,inset_0_-2px_0_#b47822]">
              <PixelUiIcon name="mail" size={18} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-black tracking-wide text-[var(--px-head-fg)] sm:text-lg">
                  东东小屋 · 像素明信片访客留言板
                </h2>
                <span className="px-plate text-xs">
                  {entries.length} 张明信片
                </span>
              </div>
              <p className="text-[11px] font-semibold text-[var(--px-head-fg)]/80 sm:text-xs">
                写下一张温暖的像素明信片，用木图钉永久钉在东东小屋的软木墙上吧！
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                void fetchEntries();
              }}
              disabled={loading}
              title="刷新明信片墙"
              className="px-btn disabled:opacity-60"
            >
              <PixelUiIcon
                name="backup"
                size={14}
                className={loading ? 'animate-pulse' : ''}
              />
              <span className="hidden sm:inline">{loading ? '刷新中' : '刷新'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              title="关闭 (ESC)"
              aria-label="关闭访客留言板"
              className="px-close text-sm font-black"
            >
              ×
            </button>
          </div>
        </div>

        {/* Inner Warm Corkboard Area */}
        <div
          className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-5"
          style={{
            backgroundColor: '#c99359',
            backgroundImage:
              'radial-gradient(rgba(92, 54, 26, 0.22) 1.25px, transparent 1.25px), radial-gradient(rgba(254, 243, 199, 0.22) 1px, transparent 1px)',
            backgroundSize: '18px 18px',
            backgroundPosition: '0 0, 9px 9px',
            boxShadow: 'inset 0 4px 0 rgba(42, 23, 11, 0.35)',
          }}
        >
          {/* Top Postcard Composer */}
          <form
            onSubmit={handleSubmit}
            className="relative mb-6 border-[3px] p-3.5 sm:p-4"
            style={{
              backgroundColor: activePaper.cardBg,
              borderColor: '#2a170b',
              boxShadow: `inset 0 0 0 2px ${activePaper.cardBorder}, 4px 4px 0 rgba(42, 23, 11, 0.45)`,
            }}
          >
            {/* Square Pixel Brass Corner Tacks on Composer */}
            <span
              className="pointer-events-none absolute -top-2 left-4 h-3.5 w-3.5 border-2 border-[#2a170b] bg-[#f59e0b]"
              style={{ boxShadow: '0 2px 0 rgba(42, 23, 11, 0.45)' }}
            />
            <span
              className="pointer-events-none absolute -top-2 right-4 h-3.5 w-3.5 border-2 border-[#2a170b] bg-[#f59e0b]"
              style={{ boxShadow: '0 2px 0 rgba(42, 23, 11, 0.45)' }}
            />

            {/* Composer Identity & Stamp Preview Row */}
            <div
              className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b-2 border-dashed pb-2.5"
              style={{ borderColor: activePaper.headerBorder }}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center border-2 text-lg"
                  style={{
                    backgroundColor: activePaper.stampBg,
                    borderColor: activePaper.stampBorder,
                  }}
                  title="当前角色物种"
                >
                  {speciesEmoji}
                </span>

                <div className="flex flex-col">
                  <label
                    htmlFor="guestbook-nickname"
                    className="text-[11px] font-bold"
                    style={{ color: activePaper.subTextColor }}
                  >
                    寄件访客（自动读取你的冒险者档案）
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      id="guestbook-nickname"
                      type="text"
                      value={nickname}
                      maxLength={24}
                      onChange={(e) => setNickname(e.target.value)}
                      placeholder="你的昵称"
                      className="w-36 border-2 bg-white/95 px-2 py-0.5 text-sm font-bold outline-none focus:bg-white sm:w-44"
                      style={{
                        borderColor: '#2a170b',
                        color: activePaper.textColor,
                      }}
                    />
                    <span
                      className="inline-flex items-center gap-1 border-2 px-2 py-0.5 text-xs font-bold"
                      style={{
                        backgroundColor: equippedTitle.bg,
                        color: equippedTitle.color,
                        borderColor: equippedTitle.color,
                      }}
                      title="来自全站冒险者护照的当前佩戴称号"
                    >
                      {formattedTitleBadge}
                    </span>
                  </div>
                </div>
              </div>

              {/* Perforated Postage Stamp Preview */}
              <div
                className="flex h-11 w-11 shrink-0 flex-col items-center justify-center border-2 border-dashed"
                style={{
                  backgroundColor: activePaper.stampBg,
                  borderColor: activePaper.stampBorder,
                }}
                title="明信片邮票贴纸预览"
              >
                <span className="text-xl leading-none">{moodSticker}</span>
                <span
                  className="mt-0.5 text-[8px] font-extrabold tracking-tighter"
                  style={{ color: activePaper.subTextColor }}
                >
                  POST
                </span>
              </div>
            </div>

            {/* Paper Color + Mood Sticker Selectors */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
              {/* 4 Pastel Paper Options */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className="text-xs font-bold"
                  style={{ color: activePaper.subTextColor }}
                >
                  信纸：
                </span>
                {PAPER_THEMES.map((paper) => {
                  const selected = paper.id === cardColor;
                  return (
                    <button
                      key={paper.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setCardColor(paper.id);
                      }}
                      className={`flex cursor-pointer items-center gap-1 border-2 px-2 py-1 text-xs font-bold transition-transform active:translate-y-0.5 ${
                        selected ? '-translate-y-0.5' : 'opacity-85 hover:opacity-100'
                      }`}
                      style={{
                        backgroundColor: paper.swatch,
                        borderColor: selected ? '#2a170b' : paper.cardBorder,
                        color: paper.textColor,
                        boxShadow: selected ? '0 2px 0 #2a170b' : 'none',
                      }}
                    >
                      <span
                        className="inline-block h-2.5 w-2.5 border"
                        style={{
                          backgroundColor: paper.headerBorder,
                          borderColor: '#2a170b',
                        }}
                      />
                      {paper.label}
                    </button>
                  );
                })}
              </div>

              {/* 6 Cute Mood Stickers */}
              <div className="flex flex-wrap items-center gap-1">
                <span
                  className="text-xs font-bold"
                  style={{ color: activePaper.subTextColor }}
                >
                  贴纸：
                </span>
                {MOOD_STICKERS.map((st) => {
                  const selected = st.emoji === moodSticker;
                  return (
                    <button
                      key={st.emoji}
                      type="button"
                      title={st.label}
                      onClick={() => {
                        soundEngine.playClick();
                        setMoodSticker(st.emoji);
                      }}
                      className={`flex h-7 w-7 cursor-pointer items-center justify-center border-2 text-sm transition-transform active:translate-y-0.5 ${
                        selected ? '-translate-y-0.5' : 'bg-white/75 hover:bg-white'
                      }`}
                      style={{
                        backgroundColor: selected ? activePaper.stampBg : undefined,
                        borderColor: selected ? '#2a170b' : activePaper.stampBorder,
                        boxShadow: selected ? '0 2px 0 #2a170b' : 'none',
                      }}
                    >
                      {st.emoji}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Postcard Message Textarea */}
            <div className="relative">
              <textarea
                value={message}
                maxLength={220}
                rows={3}
                onChange={(e) => {
                  setMessage(e.target.value);
                  if (submitError) setSubmitError('');
                }}
                onKeyDown={handleTextareaKeyDown}
                placeholder="写下你的来访感言、心情小记、钓鱼战绩或游戏好友码吧～（Ctrl+Enter 快捷钉上墙）"
                className="w-full resize-none border-2 bg-white/90 px-3 py-2 text-sm leading-6 outline-none focus:bg-white"
                style={{
                  borderColor: '#2a170b',
                  color: activePaper.textColor,
                  backgroundImage: `repeating-linear-gradient(transparent, transparent 23px, ${activePaper.ruleColor} 24px)`,
                }}
              />
            </div>

            {/* Error + Submit Footer */}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={`font-mono font-bold ${
                    charCount > 200 ? 'text-rose-700' : ''
                  }`}
                  style={charCount <= 200 ? { color: activePaper.subTextColor } : undefined}
                >
                  {charCount} / 220 字
                </span>
                {submitError && (
                  <span className="inline-flex items-center gap-1 border-2 border-[#991b1b] bg-rose-100 px-2 py-0.5 font-bold text-rose-800">
                    <PixelUiIcon name="warning" size={13} />
                    <span>{submitError}</span>
                  </span>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting || message.trim().length < 2}
                className="px-btn px-btn-accent px-4 py-1.5 text-sm disabled:cursor-not-allowed disabled:opacity-55"
              >
                {submitting ? (
                  <>
                    <PixelUiIcon name="clock" size={14} className="animate-pulse" />
                    <span>正在钉上墙...</span>
                  </>
                ) : (
                  <>
                    <PixelUiIcon name="mail" size={14} />
                    <span>钉上明信片墙</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Corkboard Section Divider */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="px-plate text-xs">
              <PixelUiIcon name="sparkle" size={13} />
              <span>软木墙访客明信片（最新 {entries.length} 条）</span>
            </div>
            <span className="hidden items-center gap-1 text-xs font-bold text-[#3b210e] sm:inline-flex">
              <span>点击明信片右下角</span>
              <PixelUiIcon name="heart" size={13} />
              <span>为喜欢的留言点赞</span>
            </span>
          </div>

          {/* Gallery States */}
          {loading && entries.length === 0 ? (
            <div className="px-card flex flex-col items-center justify-center py-12 text-[var(--px-muted)]">
              <PixelUiIcon name="clock" size={26} className="mb-2 animate-pulse" />
              <p className="text-sm font-bold">正在擦拭软木墙、整理访客明信片...</p>
            </div>
          ) : loadError ? (
            <div className="px-card flex flex-col items-center justify-center border-[#991b1b] bg-[#fef2f2] p-6 text-center text-[#991b1b]">
              <p className="mb-3 inline-flex items-center gap-1.5 text-sm font-bold">
                <PixelUiIcon name="warning" size={16} />
                <span>{loadError}</span>
              </p>
              <button
                type="button"
                onClick={() => void fetchEntries()}
                className="px-btn"
              >
                <PixelUiIcon name="backup" size={13} />
                <span>重新加载明信片墙</span>
              </button>
            </div>
          ) : entries.length === 0 ? (
            <div className="px-card flex flex-col items-center justify-center py-12 text-center text-[var(--px-muted)]">
              <PixelUiIcon name="mail" size={28} className="mb-2" />
              <p className="text-sm font-bold">软木墙还是空空的，来钉上第一张像素明信片吧！</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {entries.map((entry) => {
                const paper = PAPER_THEME_MAP[entry.card_color] || PAPER_THEME_MAP.cream;
                const pin = PIN_STYLES[entry.id % PIN_STYLES.length];
                const isLiked = likedIds.has(entry.id);
                const isLiking = likingIds.has(entry.id);
                const isFresh = justPinnedId === entry.id;

                return (
                  <article
                    key={entry.id}
                    className={`group relative flex min-w-0 flex-col justify-between border-[3px] p-3.5 pt-4 transition-transform duration-150 hover:rotate-0 hover:-translate-y-0.5 ${pin.tilt}`}
                    style={{
                      backgroundColor: paper.cardBg,
                      borderColor: '#2a170b',
                      boxShadow: `inset 0 0 0 2px ${paper.cardBorder}, 4px 4px 0 rgba(42, 23, 11, 0.45)`,
                    }}
                  >
                    {/* Playful Square Pixel Pushpin */}
                    <div
                      className={`pointer-events-none absolute -top-2 ${pin.pos} flex flex-col items-center`}
                    >
                      <span
                        className="relative block h-3.5 w-3.5 border-2"
                        style={{
                          backgroundColor: pin.head,
                          borderColor: '#2a170b',
                          boxShadow: '0 2px 0 rgba(40, 20, 6, 0.45)',
                        }}
                      >
                        <span
                          className="absolute left-0.5 top-0.5 h-1 w-1"
                          style={{ backgroundColor: pin.highlight }}
                        />
                      </span>
                    </div>

                    {/* Freshly Pinned Ribbon */}
                    {isFresh && (
                      <span className="px-badge absolute -right-2 -top-2.5 border-[#2a170b] bg-[#fde047] text-[11px] text-[#3b210e]">
                        <PixelUiIcon name="sparkle" size={11} />
                        <span>刚钉上！</span>
                      </span>
                    )}

                    {/* Top Identity + Perforated Stamp */}
                    <div>
                      <div
                        className="mb-2.5 flex items-start justify-between gap-2 border-b-2 border-dashed pb-2"
                        style={{ borderColor: paper.headerBorder }}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="flex h-9 w-9 shrink-0 items-center justify-center border-2 text-lg"
                            style={{
                              backgroundColor: paper.stampBg,
                              borderColor: paper.stampBorder,
                            }}
                          >
                            {entry.species_emoji || '🦊'}
                          </span>
                          <div className="min-w-0">
                            <div
                              className="truncate text-sm font-extrabold"
                              style={{ color: paper.textColor }}
                            >
                              {entry.nickname}
                            </div>
                            {entry.title_badge ? (
                              <span
                                className="mt-0.5 inline-block max-w-full truncate border px-1.5 py-0.5 text-[11px] font-bold"
                                style={{
                                  backgroundColor: paper.stampBg,
                                  borderColor: paper.stampBorder,
                                  color: paper.subTextColor,
                                }}
                              >
                                {entry.title_badge}
                              </span>
                            ) : (
                              <span
                                className="text-[11px] font-semibold"
                                style={{ color: paper.subTextColor }}
                              >
                                小镇访客
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Corner Mood Postage Stamp */}
                        <div
                          className="flex h-10 w-10 shrink-0 flex-col items-center justify-center border-2 border-dashed"
                          style={{
                            backgroundColor: paper.stampBg,
                            borderColor: paper.stampBorder,
                          }}
                        >
                          <span className="text-lg leading-none">{entry.mood_sticker || '✨'}</span>
                          <span
                            className="mt-0.5 text-[7px] font-extrabold tracking-tight"
                            style={{ color: paper.subTextColor }}
                          >
                            #{entry.id}
                          </span>
                        </div>
                      </div>

                      {/* Postcard Ruled Message Body */}
                      <p
                        className="min-h-[66px] whitespace-pre-wrap break-words px-0.5 text-sm leading-6 font-medium"
                        style={{
                          color: paper.textColor,
                          backgroundImage: `repeating-linear-gradient(transparent, transparent 23px, ${paper.ruleColor} 24px)`,
                        }}
                      >
                        {entry.message}
                      </p>
                    </div>

                    {/* Footer: Timestamp + Interactive Like Button */}
                    <div
                      className="mt-3 flex items-center justify-between border-t pt-2 text-xs"
                      style={{ borderColor: paper.ruleColor }}
                    >
                      <span
                        className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold"
                        style={{ color: paper.subTextColor }}
                      >
                        <PixelUiIcon name="clock" size={12} />
                        <span>{entry.created_at}</span>
                      </span>

                      <button
                        type="button"
                        onClick={() => void handleLike(entry.id)}
                        disabled={isLiked || isLiking}
                        title={isLiked ? '你已经给这张明信片点过赞啦' : '给这张明信片点赞'}
                        className={`inline-flex cursor-pointer items-center gap-1 border-2 px-2.5 py-0.5 text-xs font-extrabold transition-transform ${
                          isLiked
                            ? 'cursor-default border-[#2a170b] bg-[#ffe4e6] text-[#be123c]'
                            : 'border-[#2a170b] bg-white/95 text-[#be123c] hover:bg-[#fff1f2] active:translate-y-0.5'
                        }`}
                        style={{
                          boxShadow: isLiked ? 'none' : '0 2px 0 #2a170b',
                        }}
                      >
                        <PixelUiIcon
                          name="heart"
                          size={13}
                          className={isLiked ? '' : 'opacity-75'}
                        />
                        <span>{isLiked ? '已赞' : '点赞'}</span>
                        <span className="font-mono">{entry.likes}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
