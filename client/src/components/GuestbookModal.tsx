import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Heart, Loader2, RefreshCw, Send, Sparkles, X } from 'lucide-react';
import {
  api,
  type GuestbookCardColor,
  type GuestbookEntry,
} from '../lib/api';
import { SPECIES_OPTIONS, type CharacterConfig } from '../lib/character';
import { soundEngine } from '../lib/sound';
import { getEquippedTitle, type PassportTitleDef } from '../lib/townPassport';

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4"
      onClick={() => {
        soundEngine.playClick();
        onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="东东小屋像素明信片访客留言板"
    >
      {/* Stardew Wooden Corkboard Outer Frame */}
      <div
        className="relative flex w-full max-w-4xl max-h-[92vh] flex-col overflow-hidden rounded-xl border-4 border-[#5c361a] bg-[#8b5a2b]"
        style={{
          boxShadow: '0 8px 0 #3f220e, inset 0 2px 0 #b8814a',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Wooden Top Header Plank */}
        <div
          className="relative flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-4 border-[#5c361a] px-4 py-3 text-[#fef3c7]"
          style={{
            background:
              'repeating-linear-gradient(90deg, #7c4a21 0px, #7c4a21 48px, #72431d 48px, #72431d 96px)',
          }}
        >
          {/* Decorative Brass Corner Rivets */}
          <span className="pointer-events-none absolute left-2 top-2 h-2 w-2 rounded-full border border-[#5c361a] bg-[#fbbf24]" />
          <span className="pointer-events-none absolute right-2 top-2 h-2 w-2 rounded-full border border-[#5c361a] bg-[#fbbf24]" />

          <div className="flex items-center gap-2.5 pl-2">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-lg border-2 border-[#5c361a] bg-[#fef3c7] text-xl"
              style={{ boxShadow: '0 2px 0 #451a03' }}
            >
              📋
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-extrabold tracking-wide text-[#fffbeb] sm:text-lg">
                  东东小屋 · 像素明信片访客留言板
                </h2>
                <span className="rounded-md border-2 border-[#5c361a] bg-[#fde68a] px-2 py-0.5 text-xs font-bold text-[#78350f]">
                  {entries.length} 张明信片
                </span>
              </div>
              <p className="text-xs text-[#fde68a]/90">
                写下一张温暖的像素明信片，用木图钉永久钉在东东小屋的软木墙上吧！
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 pr-2">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                void fetchEntries();
              }}
              disabled={loading}
              title="刷新明信片墙"
              className="flex items-center gap-1 rounded-lg border-2 border-[#5c361a] bg-[#fef3c7] px-2.5 py-1.5 text-xs font-bold text-[#78350f] transition-transform hover:bg-[#fde68a] active:translate-y-0.5 disabled:opacity-60"
              style={{ boxShadow: '0 2px 0 #451a03' }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">刷新</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              title="关闭 (ESC)"
              className="flex h-8 w-8 items-center justify-center rounded-lg border-2 border-[#5c361a] bg-[#ef4444] text-white transition-transform hover:bg-[#dc2626] active:translate-y-0.5"
              style={{ boxShadow: '0 2px 0 #7f1d1d' }}
            >
              <X className="h-4 w-4" />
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
            boxShadow: 'inset 0 4px 0 rgba(69, 26, 3, 0.35)',
          }}
        >
          {/* Top Postcard Composer */}
          <form
            onSubmit={handleSubmit}
            className="relative mb-6 rounded-xl border-[3px] p-3.5 sm:p-4"
            style={{
              backgroundColor: activePaper.cardBg,
              borderColor: activePaper.cardBorder,
              boxShadow: '0 5px 0 rgba(69, 26, 3, 0.42)',
            }}
          >
            {/* Wooden Corner Tacks on Composer */}
            <span
              className="pointer-events-none absolute -top-2.5 left-4 h-4 w-4 rounded-full border-2 border-[#78350f] bg-[#f59e0b]"
              style={{ boxShadow: '0 2px 0 rgba(69, 26, 3, 0.45)' }}
            />
            <span
              className="pointer-events-none absolute -top-2.5 right-4 h-4 w-4 rounded-full border-2 border-[#78350f] bg-[#f59e0b]"
              style={{ boxShadow: '0 2px 0 rgba(69, 26, 3, 0.45)' }}
            />

            {/* Composer Identity & Stamp Preview Row */}
            <div
              className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b-2 border-dashed pb-2.5"
              style={{ borderColor: activePaper.headerBorder }}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 text-lg"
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
                      className="w-36 rounded-md border-2 bg-white/90 px-2 py-0.5 text-sm font-bold outline-none focus:ring-2 focus:ring-amber-400 sm:w-44"
                      style={{
                        borderColor: activePaper.stampBorder,
                        color: activePaper.textColor,
                      }}
                    />
                    <span
                      className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-bold"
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
                className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-md border-2 border-dashed"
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
                      className={`flex items-center gap-1 rounded-md border-2 px-2 py-1 text-xs font-bold transition-transform active:translate-y-0.5 ${
                        selected ? 'scale-[1.03]' : 'opacity-80 hover:opacity-100'
                      }`}
                      style={{
                        backgroundColor: paper.swatch,
                        borderColor: selected ? paper.cardBorder : '#a16207',
                        color: paper.textColor,
                        boxShadow: selected ? `0 2px 0 ${paper.cardBorder}` : 'none',
                      }}
                    >
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-full border"
                        style={{
                          backgroundColor: paper.headerBorder,
                          borderColor: paper.cardBorder,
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
                      className={`flex h-7 w-7 items-center justify-center rounded-md border-2 text-sm transition-transform active:translate-y-0.5 ${
                        selected ? 'scale-110' : 'bg-white/70 hover:bg-white'
                      }`}
                      style={{
                        backgroundColor: selected ? activePaper.stampBg : undefined,
                        borderColor: selected ? activePaper.cardBorder : '#d6b28a',
                        boxShadow: selected ? `0 2px 0 ${activePaper.cardBorder}` : 'none',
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
                className="w-full resize-none rounded-lg border-2 bg-white/85 px-3 py-2 text-sm leading-6 outline-none focus:bg-white focus:ring-2 focus:ring-amber-400"
                style={{
                  borderColor: activePaper.stampBorder,
                  color: activePaper.textColor,
                  backgroundImage: `repeating-linear-gradient(transparent, transparent 23px, ${activePaper.ruleColor} 24px)`,
                }}
              />
            </div>

            {/* Error + Submit Footer */}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <span
                  className={`font-mono font-bold ${
                    charCount > 200 ? 'text-rose-600' : ''
                  }`}
                  style={charCount <= 200 ? { color: activePaper.subTextColor } : undefined}
                >
                  {charCount} / 220 字
                </span>
                {submitError && (
                  <span className="rounded bg-rose-100 px-2 py-0.5 font-bold text-rose-700">
                    ⚠️ {submitError}
                  </span>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting || message.trim().length < 2}
                className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#78350f] bg-[#f59e0b] px-4 py-1.5 text-sm font-extrabold text-[#451a03] transition-transform hover:bg-[#fbbf24] active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-55"
                style={{ boxShadow: '0 3px 0 #78350f' }}
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    正在钉上墙...
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    📮 钉上明信片墙
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Corkboard Section Divider */}
          <div className="mb-4 flex items-center justify-between">
            <div className="inline-flex items-center gap-1.5 rounded-md border-2 border-[#5c361a] bg-[#fef3c7] px-3 py-1 text-xs font-extrabold text-[#78350f]"
              style={{ boxShadow: '0 2px 0 #5c361a' }}
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-600" />
              软木墙访客明信片（最新 {entries.length} 条）
            </div>
            <span className="hidden text-xs font-bold text-[#451a03]/85 sm:inline">
              点击明信片右下角 ❤️ 为喜欢的留言点赞
            </span>
          </div>

          {/* Gallery States */}
          {loading && entries.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#5c361a]/60 bg-[#fef3c7]/80 py-12 text-[#78350f]">
              <Loader2 className="mb-2 h-7 w-7 animate-spin" />
              <p className="text-sm font-bold">正在擦拭软木墙、整理访客明信片...</p>
            </div>
          ) : loadError ? (
            <div className="flex flex-col items-center justify-center rounded-xl border-2 border-[#991b1b] bg-[#fef2f2] p-6 text-center text-[#991b1b]">
              <p className="mb-3 text-sm font-bold">⚠️ {loadError}</p>
              <button
                type="button"
                onClick={() => void fetchEntries()}
                className="rounded-lg border-2 border-[#991b1b] bg-white px-3.5 py-1.5 text-xs font-bold hover:bg-rose-50"
              >
                重新加载明信片墙
              </button>
            </div>
          ) : entries.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#5c361a]/60 bg-[#fffbeb]/85 py-12 text-center text-[#78350f]">
              <span className="mb-2 text-3xl">📮</span>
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
                    className={`group relative flex min-w-0 flex-col justify-between rounded-xl border-[3px] p-3.5 pt-4 transition-transform duration-150 hover:rotate-0 hover:-translate-y-0.5 ${pin.tilt}`}
                    style={{
                      backgroundColor: paper.cardBg,
                      borderColor: paper.cardBorder,
                      boxShadow: '0 4px 0 rgba(69, 26, 3, 0.42)',
                    }}
                  >
                    {/* Playful Pixel Pushpin */}
                    <div
                      className={`pointer-events-none absolute -top-2.5 ${pin.pos} flex flex-col items-center`}
                    >
                      <span
                        className="relative block h-4 w-4 rounded-full border-2"
                        style={{
                          backgroundColor: pin.head,
                          borderColor: pin.rim,
                          boxShadow: '0 2px 0 rgba(40, 20, 6, 0.45)',
                        }}
                      >
                        <span
                          className="absolute left-0.5 top-0.5 h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: pin.highlight }}
                        />
                      </span>
                    </div>

                    {/* Freshly Pinned Ribbon */}
                    {isFresh && (
                      <span
                        className="absolute -right-2 -top-2.5 rounded-md border-2 border-[#78350f] bg-[#fde047] px-2 py-0.5 text-[11px] font-extrabold text-[#78350f]"
                        style={{ boxShadow: '0 2px 0 #78350f' }}
                      >
                        ✨ 刚钉上！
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
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 text-lg"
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
                                className="mt-0.5 inline-block max-w-full truncate rounded border px-1.5 py-0.5 text-[11px] font-bold"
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
                          className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded border-2 border-dashed"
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
                        className="font-mono text-[11px] font-semibold"
                        style={{ color: paper.subTextColor }}
                      >
                        🕒 {entry.created_at}
                      </span>

                      <button
                        type="button"
                        onClick={() => void handleLike(entry.id)}
                        disabled={isLiked || isLiking}
                        title={isLiked ? '你已经给这张明信片点过赞啦' : '给这张明信片点赞'}
                        className={`inline-flex items-center gap-1 rounded-md border-2 px-2.5 py-0.5 text-xs font-extrabold transition-transform ${
                          isLiked
                            ? 'cursor-default border-[#be123c] bg-[#ffe4e6] text-[#be123c]'
                            : 'border-[#9f1239] bg-white/90 text-[#be123c] hover:bg-[#fff1f2] active:translate-y-0.5'
                        }`}
                        style={{
                          boxShadow: isLiked ? 'none' : '0 2px 0 rgba(159, 18, 57, 0.35)',
                        }}
                      >
                        <Heart
                          className={`h-3.5 w-3.5 ${isLiked ? 'fill-[#e11d48] text-[#e11d48]' : ''}`}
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
