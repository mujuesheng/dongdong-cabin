import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Undo2, X } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import {
  COZY_ROOM_PRESETS,
  THEME_SETS,
  applyCozyRoomPreset,
  cloneRoomDecor,
  findMatchingCozyPreset,
  getCompleteFurnitureSet,
  isRoomDecorEqual,
  makeThemeDecor,
  type CozyRoomPreset,
  type CozyRoomPresetId,
  type FurnitureStyleId,
  type RoomDecorConfig,
} from '../lib/world';
import { STUDIO_CABIN_THEME_TRACKS, STUDIO_WORLD_TRACKS } from '../lib/studioMusicCatalog';
import { soundEngine } from '../lib/sound';

interface RoomDecoratorModalProps {
  open: boolean;
  decor: RoomDecorConfig;
  onChangeDecor: (next: RoomDecorConfig) => void;
  onClose: () => void;
  /** Optional unlocked furniture style set (defaults to all catalog styles unlocked). */
  unlockedStyles?: ReadonlySet<FurnitureStyleId>;
}

interface ThemeVisualMeta {
  icon: PixelUiIconName;
  tag: string;
  swatch4: [string, string, string, string];
  tagBg: string;
  tagBorder: string;
  tagText: string;
  dotColor: string;
}

interface PresetUndoEntry {
  snapshot: RoomDecorConfig;
  label: string;
}

const MAX_UNDO_STEPS = 12;

const PRESET_VISUAL_ICON: Record<CozyRoomPresetId, PixelUiIconName> = {
  'warm-vinyl-cabin': 'music',
  'aurora-starry-study': 'star',
  'sakura-teahouse': 'spring',
};

const THEME_VISUAL_META: Record<FurnitureStyleId, ThemeVisualMeta> = {
  stardew: {
    icon: 'decor',
    tag: '温馨原木',
    swatch4: ['#f3dfc0', '#c98e5b', '#7c4d2b', '#65a30d'],
    tagBg: '#f6ead4',
    tagBorder: '#8b5a2b',
    tagText: '#593318',
    dotColor: '#c98e5b',
  },
  candy: {
    icon: 'sparkle',
    tag: '糖果梦幻',
    swatch4: ['#ffd6e8', '#fb7185', '#fef08a', '#67e8f9'],
    tagBg: '#ffe8f2',
    tagBorder: '#db2777',
    tagText: '#9d174d',
    dotColor: '#fb7185',
  },
  space: {
    icon: 'star',
    tag: '宇宙星舰',
    swatch4: ['#0f172a', '#1e293b', '#22d3ee', '#a855f7'],
    tagBg: '#e0f2fe',
    tagBorder: '#0284c7',
    tagText: '#0c4a6e',
    dotColor: '#22d3ee',
  },
  magic: {
    icon: 'wand',
    tag: '魔法秘境',
    swatch4: ['#2e1a47', '#7c3aed', '#eab308', '#34d399'],
    tagBg: '#f3e8ff',
    tagBorder: '#7c3aed',
    tagText: '#581c87',
    dotColor: '#9333ea',
  },
  sakura: {
    icon: 'spring',
    tag: '樱花和风',
    swatch4: ['#f7ecd8', '#f472b6', '#9bb56c', '#dc2626'],
    tagBg: '#fce7f3',
    tagBorder: '#db2777',
    tagText: '#831843',
    dotColor: '#f472b6',
  },
  cyber: {
    icon: 'arcade',
    tag: '赛博霓虹',
    swatch4: ['#0b0e18', '#1e1b4b', '#00f5ff', '#ff2a85'],
    tagBg: '#ecfeff',
    tagBorder: '#0891b2',
    tagText: '#164e63',
    dotColor: '#00c8d7',
  },
};

const SINGLE_ITEMS: {
  key: keyof RoomDecorConfig;
  shortLabel: string;
  midLabel: string;
  label: string;
  icon: PixelUiIconName;
}[] = [
  { key: 'wallFloor', shortLabel: '墙地', midLabel: '墙面与地板', label: '墙面与地板（障子榻榻米 / 赛博光墙）', icon: 'hall' },
  { key: 'bed', shortLabel: '大床', midLabel: '大床 / 休眠舱', label: '大床 / 休眠舱 / 樱花被褥 / 电竞舱', icon: 'decor' },
  { key: 'rug', shortLabel: '地毯', midLabel: '地毯 / 魔法阵', label: '地毯 / 魔法阵 / 樱花席 / 赛博波纹', icon: 'sparkle' },
  { key: 'bookshelf', shortLabel: '书架', midLabel: '书架 / 展示柜', label: '书架 / 甜品柜 / 盆景架 / 霓虹展示柜', icon: 'books' },
  { key: 'desk', shortLabel: '书桌', midLabel: '书桌 / 电脑桌', label: '书桌 / 猫耳电脑 / 书法案 / 三联电竞桌', icon: 'gamepad' },
  { key: 'curtains', shortLabel: '窗户', midLabel: '窗户 / 窗景', label: '窗户 / 糖果窗 / 樱花圆窗 / 赛博天际线', icon: 'sun' },
  { key: 'fireplace', shortLabel: '壁炉', midLabel: '壁炉 / 暖炉', label: '壁炉 / 烤箱 / 禅意石炉 / 等离子暖炉', icon: 'firework' },
  { key: 'lamp', shortLabel: '台灯', midLabel: '台灯 / 氛围灯', label: '台灯 / 棒棒糖 / 樱花灯笼 / 霓虹光柱', icon: 'star' },
];

const FURNITURE_SLOTS: (keyof RoomDecorConfig)[] = [
  'bed',
  'rug',
  'bookshelf',
  'desk',
  'curtains',
  'fireplace',
  'lamp',
];

const HARMONIOUS_MIX_RECIPES: {
  label: string;
  wallPool: FurnitureStyleId[];
  accentPool: [FurnitureStyleId, FurnitureStyleId, FurnitureStyleId];
}[] = [
  {
    label: '樱林暖木茶居',
    wallPool: ['sakura', 'stardew'],
    accentPool: ['sakura', 'stardew', 'candy'],
  },
  {
    label: '星际霓虹电竞舱',
    wallPool: ['space', 'cyber'],
    accentPool: ['space', 'cyber', 'magic'],
  },
  {
    label: '蜜桃樱花甜品屋',
    wallPool: ['candy', 'sakura'],
    accentPool: ['candy', 'sakura', 'stardew'],
  },
  {
    label: '秘境星界炼金塔',
    wallPool: ['magic', 'space'],
    accentPool: ['magic', 'space', 'cyber'],
  },
  {
    label: '森林魔药手作房',
    wallPool: ['stardew', 'magic'],
    accentPool: ['stardew', 'magic', 'sakura'],
  },
  {
    label: '赛博甜酷潮玩屋',
    wallPool: ['cyber', 'candy'],
    accentPool: ['cyber', 'candy', 'space'],
  },
];

function buildHarmoniousMix(
  current: RoomDecorConfig,
  lastRecipeIndex: number | null,
  unlockedStyles?: ReadonlySet<FurnitureStyleId>
): { next: RoomDecorConfig; recipeIndex: number; label: string } {
  const isAllowed = (id: FurnitureStyleId) => !unlockedStyles || unlockedStyles.has(id);
  const availableThemes = THEME_SETS.map((t) => t.id).filter(isAllowed);
  const fallbackStyle = availableThemes[0] ?? current.wallFloor;

  const candidateIndices = HARMONIOUS_MIX_RECIPES.map((_, i) => i).filter(
    (i) => i !== lastRecipeIndex
  );
  const recipeIndex =
    candidateIndices[Math.floor(Math.random() * candidateIndices.length)] ?? 0;
  const recipe = HARMONIOUS_MIX_RECIPES[recipeIndex];

  const allowedWallPool = recipe.wallPool.filter(isAllowed);
  const allowedAccentPool = recipe.accentPool.filter(isAllowed);
  const effectiveWallPool = allowedWallPool.length > 0 ? allowedWallPool : [fallbackStyle];
  const effectiveAccentPool =
    allowedAccentPool.length > 0
      ? allowedAccentPool
      : availableThemes.length > 0
        ? availableThemes
        : [fallbackStyle];

  const generateOnce = (): RoomDecorConfig => {
    const wallFloor =
      effectiveWallPool[Math.floor(Math.random() * effectiveWallPool.length)] ?? fallbackStyle;

    // Guarantee available harmonious themes appear across the 7 furniture slots
    const shuffledSlots = [...FURNITURE_SLOTS].sort(() => Math.random() - 0.5);
    const assigned = {} as Record<keyof RoomDecorConfig, FurnitureStyleId>;
    assigned.wallFloor = wallFloor;

    shuffledSlots.forEach((slot, idx) => {
      if (idx < effectiveAccentPool.length) {
        assigned[slot] = effectiveAccentPool[idx];
      } else {
        assigned[slot] =
          effectiveAccentPool[Math.floor(Math.random() * effectiveAccentPool.length)] ??
          fallbackStyle;
      }
    });

    return {
      wallFloor: assigned.wallFloor,
      bed: assigned.bed,
      rug: assigned.rug,
      bookshelf: assigned.bookshelf,
      curtains: assigned.curtains,
      lamp: assigned.lamp,
      desk: assigned.desk,
      fireplace: assigned.fireplace,
    };
  };

  let next = generateOnce();

  if (isRoomDecorEqual(next, current) && effectiveAccentPool.length > 1) {
    // Rotate one slot to ensure visible change
    const rotated =
      effectiveAccentPool.find((style) => style !== next.bed) ?? effectiveAccentPool[0];
    next = { ...next, bed: rotated };
  }

  return { next, recipeIndex, label: recipe.label };
}

const SEMANTIC_DIALOG_SELECTOR = '[role="dialog"], [role="alertdialog"], [aria-modal="true"]';
const DIALOG_SELECTOR = '[role="dialog"], [role="alertdialog"], [aria-modal="true"], .px-modal';

function isTopmostDialog(modalEl: HTMLElement | null): boolean {
  if (!modalEl || typeof document === 'undefined' || typeof window === 'undefined') {
    return true;
  }
  const ownDialog = modalEl.closest<HTMLElement>(SEMANTIC_DIALOG_SELECTOR) ?? modalEl;
  const getEffectiveZ = (el: HTMLElement): number => {
    let cur: HTMLElement | null = el;
    let maxZ = 0;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      const zStr = window.getComputedStyle(cur).zIndex;
      if (zStr && zStr !== 'auto') {
        const z = Number.parseInt(zStr, 10);
        if (Number.isFinite(z) && z > maxZ) maxZ = z;
      }
      cur = cur.parentElement;
    }
    return maxZ;
  };
  const allDialogs = Array.from(document.querySelectorAll<HTMLElement>(DIALOG_SELECTOR)).filter(
    (el) => {
      if (!el.isConnected || el.hidden) return false;
      if (el.closest('[aria-hidden="true"], [hidden], [inert]')) return false;
      if (
        el.classList.contains('px-modal') &&
        !el.matches(SEMANTIC_DIALOG_SELECTOR) &&
        el.closest(SEMANTIC_DIALOG_SELECTOR)
      ) {
        return false;
      }
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      return el.getClientRects().length > 0;
    }
  );
  const ownIdx = allDialogs.indexOf(ownDialog);
  if (ownIdx < 0) return true;
  const ownZ = getEffectiveZ(ownDialog);
  return !allDialogs.some((other, idx) => {
    if (other === ownDialog) return false;
    const otherZ = getEffectiveZ(other);
    return otherZ > ownZ || (otherZ === ownZ && idx > ownIdx);
  });
}

export function RoomDecoratorModal({
  open,
  decor,
  onChangeDecor,
  onClose,
  unlockedStyles,
}: RoomDecoratorModalProps) {
  const modalRef = useRef<HTMLDivElement | null>(null);
  const exitPeekBtnRef = useRef<HTMLButtonElement | null>(null);
  const backdropDownRef = useRef(false);
  const [lastRecipeIndex, setLastRecipeIndex] = useState<number | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<PresetUndoEntry[]>([]);
  const [isPeekPreview, setIsPeekPreview] = useState(false);

  useEffect(() => {
    const modalEl = modalRef.current as (HTMLDivElement & { inert?: boolean }) | null;
    if (modalEl) {
      modalEl.inert = isPeekPreview;
      if (isPeekPreview) {
        modalEl.setAttribute('inert', '');
      } else {
        modalEl.removeAttribute('inert');
      }
    }
    if (open && isPeekPreview) {
      const rafId = window.requestAnimationFrame(() => {
        exitPeekBtnRef.current?.focus({ preventScroll: true });
      });
      return () => window.cancelAnimationFrame(rafId);
    }
  }, [open, isPeekPreview]);

  useEffect(() => {
    backdropDownRef.current = false;
    if (!open) {
      setUndoStack([]);
      setStatusToast(null);
      setIsPeekPreview(false);
    }
  }, [open]);

  // Prevent cross-slot Ctrl+Z / undo bleed when the player switches save slots
  useEffect(() => {
    const handleSaveSlotChanged = () => {
      setUndoStack([]);
      setStatusToast(null);
      setLastRecipeIndex(null);
    };
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    };
  }, []);

  const handleUndoPreset = useCallback(() => {
    if (undoStack.length === 0) return;
    const latest = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    soundEngine.playClick();
    setStatusToast(`已撤销「${latest.label}」，恢复先前布局`);
    onChangeDecor(cloneRoomDecor(latest.snapshot));
  }, [onChangeDecor, undoStack]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.defaultPrevented) return;
      if (!isTopmostDialog(modalRef.current)) return;
      if (e.key === 'Escape') {
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        if (isPeekPreview) {
          e.preventDefault();
          e.stopPropagation();
          setIsPeekPreview(false);
          soundEngine.playClick();
          return;
        }
        if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
          e.preventDefault();
          e.stopPropagation();
          modalRef.current.removeAttribute('data-px-fullscreen');
          const fsBtn = modalRef.current.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          if (fsBtn) {
            fsBtn.setAttribute('aria-pressed', 'false');
          }
          soundEngine.playClick();
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        e.preventDefault();
        e.stopPropagation();
        soundEngine.playClick();
        onClose();
        return;
      }
      if (!e.repeat && (e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && undoStack.length > 0) {
        const target = e.target as HTMLElement | null;
        if (
          target instanceof HTMLInputElement ||
          target instanceof HTMLTextAreaElement ||
          target instanceof HTMLSelectElement ||
          Boolean(target?.isContentEditable)
        ) {
          return;
        }
        e.preventDefault();
        handleUndoPreset();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose, undoStack.length, handleUndoPreset, isPeekPreview]);

  const decorSummary = useMemo(() => {
    const counts = new Map<FurnitureStyleId, number>();
    for (const item of SINGLE_ITEMS) {
      const style = decor[item.key];
      counts.set(style, (counts.get(style) ?? 0) + 1);
    }
    const distinctCount = counts.size;
    const completeSet = getCompleteFurnitureSet(decor);
    const matchedFullTheme = completeSet
      ? THEME_SETS.find((t) => t.id === completeSet) ?? null
      : null;
    const matchedCozyPreset = findMatchingCozyPreset(decor);
    const activeCabinTrack = completeSet
      ? STUDIO_CABIN_THEME_TRACKS[completeSet]
      : STUDIO_WORLD_TRACKS.living;
    return {
      counts,
      distinctCount,
      completeSet,
      matchedFullTheme,
      matchedCozyPreset,
      activeCabinTrack,
    };
  }, [decor]);

  if (!open) return null;

  const isStyleUnlocked = (id: FurnitureStyleId) => !unlockedStyles || unlockedStyles.has(id);
  const unlockedStyleCount = unlockedStyles
    ? THEME_SETS.filter((t) => unlockedStyles.has(t.id)).length
    : THEME_SETS.length;

  const pushUndoSnapshot = (label: string) => {
    const snapshot = cloneRoomDecor(decor);
    setUndoStack((prev) => [...prev.slice(-(MAX_UNDO_STEPS - 1)), { snapshot, label }]);
  };

  const applyCozyPreset = (preset: CozyRoomPreset) => {
    const { next, appliedCount, lockedCount, totalCount } = applyCozyRoomPreset(
      decor,
      preset,
      unlockedStyles
    );
    if (appliedCount === 0) {
      soundEngine.playClick();
      setStatusToast(`「${preset.name}」所需系列暂未解锁`);
      return;
    }
    if (isRoomDecorEqual(decor, next)) {
      soundEngine.playClick();
      setStatusToast(
        lockedCount > 0
          ? `已应用「${preset.name}」全部已解锁部件（${appliedCount}/${totalCount}）`
          : `当前已是「${preset.name}」布局`
      );
      return;
    }
    pushUndoSnapshot(preset.name);
    soundEngine.playSecretUnlock();
    setStatusToast(
      lockedCount > 0
        ? `已套用「${preset.name}」${appliedCount}/${totalCount} 件（${lockedCount} 件待解锁）`
        : `已套用「${preset.name}」（点撤销可还原）`
    );
    onChangeDecor(next);
  };

  const applyTheme = (id: FurnitureStyleId) => {
    if (!isStyleUnlocked(id)) {
      soundEngine.playClick();
      setStatusToast('该家具系列暂未解锁');
      return;
    }
    const next = makeThemeDecor(id);
    const theme = THEME_SETS.find((t) => t.id === id);
    if (isRoomDecorEqual(decor, next)) {
      soundEngine.playClick();
      setStatusToast(`当前已是「${theme?.name ?? id}」整套主题`);
      return;
    }
    pushUndoSnapshot(theme?.name ?? id);
    soundEngine.playSecretUnlock();
    setStatusToast(`已整套换装「${theme?.name ?? id}」`);
    onChangeDecor(next);
  };

  const applySingle = (key: keyof RoomDecorConfig, style: FurnitureStyleId) => {
    if (!isStyleUnlocked(style)) {
      soundEngine.playClick();
      setStatusToast('该家具系列暂未解锁');
      return;
    }
    if (decor[key] === style) {
      soundEngine.playClick();
      return;
    }
    const itemMeta = SINGLE_ITEMS.find((it) => it.key === key);
    const themeMeta = THEME_SETS.find((t) => t.id === style);
    pushUndoSnapshot(`${itemMeta?.shortLabel ?? key}·${themeMeta?.shortName ?? style}`);
    soundEngine.playClick();
    setStatusToast(null);
    onChangeDecor({ ...decor, [key]: style });
  };

  const applyRandomMix = () => {
    const { next, recipeIndex, label } = buildHarmoniousMix(
      decor,
      lastRecipeIndex,
      unlockedStyles
    );
    if (!isRoomDecorEqual(decor, next)) {
      pushUndoSnapshot(`随机混搭·${label}`);
    }
    soundEngine.playSecretUnlock();
    setLastRecipeIndex(recipeIndex);
    setStatusToast(`「${label}」混搭灵感已生效`);
    onChangeDecor(next);
  };

  const latestUndoEntry = undoStack.length > 0 ? undoStack[undoStack.length - 1] : null;

  return (
    <div
      data-px-theme="cabin"
      data-no-scrim={isPeekPreview ? 'true' : undefined}
      className={`safe-modal-pad fixed inset-0 z-50 flex items-center justify-center transition-colors duration-200 ${
        isPeekPreview ? '!bg-transparent' : 'bg-black/60'
      }`}
      onMouseDown={(e) => {
        backdropDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          (isPeekPreview || modalRef.current?.getAttribute('data-px-fullscreen') !== 'true');
      }}
      onClick={(e) => {
        const startedOnBackdrop = backdropDownRef.current;
        backdropDownRef.current = false;
        if (!startedOnBackdrop || e.target !== e.currentTarget) return;
        if (isPeekPreview) {
          soundEngine.playClick();
          setIsPeekPreview(false);
          return;
        }
        if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') return;
        onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="room-decorator-title"
    >
      {isPeekPreview && (
        <div
          className="fixed bottom-5 left-1/2 z-[75] flex max-w-[calc(100vw-20px)] -translate-x-1/2 items-center gap-2 border-2 border-[#2a170b] bg-[#fae094] px-3 py-1.5 text-xs font-black text-[#2a170b] shadow-[3px_3px_0_0_#2a170b]"
        >
          <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 truncate whitespace-nowrap">
            透视预览中<span className="hidden sm:inline"> · 实时欣赏小屋</span>
          </span>
          <button
            ref={exitPeekBtnRef}
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setIsPeekPreview(false);
            }}
            className="px-btn px-btn-accent shrink-0 !min-h-[24px] !px-2.5 !py-0.5 text-[11px]"
          >
            <PixelUiIcon name="decor" size={12} />
            <span>返回装修</span>
          </button>
        </div>
      )}

      <div
        ref={modalRef}
        aria-hidden={isPeekPreview ? 'true' : undefined}
        style={
          isPeekPreview
            ? { animation: 'none', opacity: 0.12, filter: 'none' }
            : undefined
        }
        className={`px-modal max-h-[97dvh] w-full max-w-6xl transition-opacity duration-200 ${
          isPeekPreview ? 'pointer-events-none !opacity-[0.12]' : 'opacity-100'
        }`}
      >
        {/* Strictly Single-Line Header (zero <p> subtitle) */}
        <div className="px-modal-head shrink-0 flex-nowrap gap-1.5 !px-2.5 !py-1.5 sm:gap-2 sm:!px-4">
          <div className="flex min-w-0 items-center gap-2">
            <PixelUiIcon name="decor" size={16} />
            <h2
              id="room-decorator-title"
              className="truncate text-sm font-black sm:text-[15px]"
            >
              小屋家具工坊
            </h2>
            {decorSummary.matchedCozyPreset ? (
              <span className="hidden shrink-0 items-center gap-1 border-2 border-[#2a170b] bg-[#fae094] px-2 py-0.5 text-[10px] font-black text-[#381e0c] sm:inline-flex">
                <PixelUiIcon
                  name={PRESET_VISUAL_ICON[decorSummary.matchedCozyPreset.id]}
                  size={12}
                />
                <span>精选预设 · {decorSummary.matchedCozyPreset.name}</span>
              </span>
            ) : decorSummary.matchedFullTheme ? (
              <span className="hidden shrink-0 items-center gap-1 border-2 border-[#2a170b] bg-[#fae094] px-2 py-0.5 text-[10px] font-black text-[#381e0c] sm:inline-flex">
                <PixelUiIcon
                  name={THEME_VISUAL_META[decorSummary.matchedFullTheme.id].icon}
                  size={12}
                />
                <span>整套 · {decorSummary.matchedFullTheme.name}</span>
              </span>
            ) : (
              <span className="hidden shrink-0 items-center gap-1 border-2 border-[#2a170b] bg-[#f6e6c4] px-2 py-0.5 text-[10px] font-black text-[#593318] sm:inline-flex">
                <PixelUiIcon name="wand" size={12} />
                <span>自由混搭 · {decorSummary.distinctCount} 种风格</span>
              </span>
            )}
            {statusToast && (
              <span className="px-plate hidden max-w-[260px] shrink-0 truncate text-[10px] lg:inline-flex">
                <PixelUiIcon name="sparkle" size={11} />
                <span className="truncate">{statusToast}</span>
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setIsPeekPreview((prev) => !prev);
              }}
              aria-pressed={isPeekPreview}
              data-active={isPeekPreview ? 'true' : undefined}
              className={`px-btn !min-h-[26px] !px-1.5 !py-0.5 text-[11px] sm:!px-2.5 ${
                isPeekPreview ? 'px-btn-accent' : ''
              }`}
              title="暂时淡化窗口，透视查看背后实时小屋装修效果"
            >
              <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="sm:hidden">透视</span>
              <span className="hidden sm:inline">透视预览</span>
            </button>
            <button
              type="button"
              onClick={applyRandomMix}
              className="px-btn !min-h-[26px] !px-1.5 !py-0.5 text-[11px] sm:!px-2.5"
              title="跨主题智能搭配各部位家具"
            >
              <PixelUiIcon name="sparkle" size={13} />
              <span className="sm:hidden">混搭</span>
              <span className="hidden sm:inline">随机混搭</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              aria-label="关闭装修工坊"
              className="px-close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Compact Zero-Overflow Body at 1280×610 + Generous Fullscreen Breathing Room */}
        <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto overflow-x-hidden bg-[#f6e6c4] p-1.5 text-[#3b210e] sm:p-2 [[data-px-fullscreen=true]_&]:space-y-3 [[data-px-fullscreen=true]_&]:p-4">
          {/* Strip 1: Compact Single-Row Live Swatch & BGM Linkage */}
          <div className="px-card flex flex-wrap items-center justify-between gap-1.5 px-2 py-1 xl:flex-nowrap [[data-px-fullscreen=true]_&]:px-3.5 [[data-px-fullscreen=true]_&]:py-2">
            <div className="flex flex-wrap items-center gap-1" aria-label="当前 8 处家具配色预览">
              <span className="mr-0.5 hidden items-center gap-1 text-[10px] font-black text-[#3b210e] xl:inline-flex">
                <PixelUiIcon name="decor" size={12} />
                <span>配色：</span>
              </span>
              {SINGLE_ITEMS.map((item) => {
                const styleId = decor[item.key];
                const meta = THEME_VISUAL_META[styleId];
                const theme = THEME_SETS.find((t) => t.id === styleId);
                return (
                  <span
                    key={item.key}
                    title={`${item.shortLabel}：${theme?.name ?? styleId}`}
                    className="inline-flex items-center gap-1 border-2 border-[#2a170b] bg-[#fffaf0] px-1.5 py-0.5 text-[10px] leading-none font-bold text-[#3b210e]"
                  >
                    <span
                      className="h-2 w-2 shrink-0 border border-[#2a170b]"
                      style={{ backgroundColor: meta.dotColor }}
                    />
                    <span>{item.shortLabel}</span>
                  </span>
                );
              })}
            </div>

            <div
              className={`flex min-w-0 items-center gap-1.5 border-2 border-[#2a170b] px-2 py-0.5 text-[10px] font-bold ${
                decorSummary.completeSet && decorSummary.completeSet !== 'stardew'
                  ? 'bg-[#fae094] text-[#381e0c]'
                  : 'bg-[#f6e6c4] text-[#593318]'
              }`}
              title={
                decorSummary.completeSet && decorSummary.matchedFullTheme
                  ? `已触发「${decorSummary.matchedFullTheme.name}」8件套专属配乐：${decorSummary.activeCabinTrack.title}`
                  : '当前为自由混搭 · 集齐任意同系列 8 件家具可触发专属主题配乐'
              }
            >
              <PixelUiIcon name="music" size={12} />
              {decorSummary.completeSet && decorSummary.matchedFullTheme ? (
                <span className="truncate leading-tight">
                  专属曲：<span className="font-black text-[#2a170b]">{decorSummary.activeCabinTrack.title}</span>
                </span>
              ) : (
                <span className="truncate leading-tight">
                  混搭默认曲（同系列 8 件触发专属配乐）
                </span>
              )}
              <span className="hidden shrink-0 border-l border-[#2a170b]/30 pl-1.5 text-[10px] font-semibold opacity-80 xl:inline">
                {decorSummary.activeCabinTrack.instruments.replace(/\s*\(CC BY 4\.0\)\s*$/, '')}
              </span>
            </div>
          </div>

          {/* Strip 2: 3 Curated 1-Click Cozy Theme Presets + Undo Safety Buffer */}
          <div className="px-card px-2 py-1.5 [[data-px-fullscreen=true]_&]:px-3.5 [[data-px-fullscreen=true]_&]:py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <PixelUiIcon name="crown" size={13} />
                <span className="text-[11px] font-black text-[#3b210e] [[data-px-fullscreen=true]_&]:text-xs">
                  精选一键温馨预设
                </span>
                <span className="hidden items-center gap-1 border border-[#2a170b] bg-[#f6e6c4] px-1.5 py-0 text-[10px] font-black text-[#593318] sm:inline-flex">
                  <PixelUiIcon
                    name={unlockedStyleCount === THEME_SETS.length ? 'unlock' : 'lock'}
                    size={10}
                  />
                  <span>
                    {unlockedStyleCount === THEME_SETS.length
                      ? `全系列 ${THEME_SETS.length}/${THEME_SETS.length} 免费已解锁`
                      : `已解锁 ${unlockedStyleCount}/${THEME_SETS.length} 系列`}
                  </span>
                </span>
              </div>

              <button
                type="button"
                onClick={handleUndoPreset}
                disabled={!latestUndoEntry}
                title={
                  latestUndoEntry
                    ? `恢复到「${latestUndoEntry.label}」前的布局（Ctrl+Z，共 ${undoStack.length} 步可撤销）`
                    : '应用预设、整套主题或单件修改后，可在此 1 键恢复原布局'
                }
                className={`px-btn !min-h-[23px] !px-2 !py-0.5 text-[10px] [[data-px-fullscreen=true]_&]:!min-h-[28px] [[data-px-fullscreen=true]_&]:!px-3 [[data-px-fullscreen=true]_&]:text-[11px] ${
                  latestUndoEntry
                    ? 'px-btn-accent'
                    : 'cursor-not-allowed opacity-55'
                }`}
              >
                <Undo2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>
                  撤销上一步
                  {undoStack.length > 1 ? ` (${undoStack.length})` : ''}
                </span>
              </button>
            </div>

            <div className="mt-1 grid grid-cols-1 gap-1.5 sm:grid-cols-3 [[data-px-fullscreen=true]_&]:mt-2 [[data-px-fullscreen=true]_&]:gap-2.5">
              {COZY_ROOM_PRESETS.map((preset) => {
                const isActive = decorSummary.matchedCozyPreset?.id === preset.id;
                const { appliedCount, lockedCount, totalCount } = applyCozyRoomPreset(
                  decor,
                  preset,
                  unlockedStyles
                );
                const isFullyLocked = appliedCount === 0;

                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => applyCozyPreset(preset)}
                    disabled={isFullyLocked}
                    title={
                      lockedCount > 0
                        ? `${preset.name}：${preset.subtitle}（当前可应用 ${appliedCount}/${totalCount} 件，${lockedCount} 件待解锁）`
                        : `一键套用「${preset.name}」：${preset.subtitle}（自动备份当前布局，随时可撤销）`
                    }
                    className={`group flex flex-col justify-between gap-1 border-2 border-[#2a170b] px-2 py-1 text-left transition-transform [[data-px-fullscreen=true]_&]:gap-1.5 [[data-px-fullscreen=true]_&]:px-3 [[data-px-fullscreen=true]_&]:py-2 ${
                      isFullyLocked
                        ? 'cursor-not-allowed bg-[#e8d6b3] opacity-60'
                        : isActive
                          ? 'cursor-pointer bg-[#fae094] shadow-[inset_0_0_0_1px_#b47822,inset_0_2px_0_0_#fff7d6,2px_2px_0_0_#2a170b]'
                          : 'cursor-pointer bg-[#fffaf0] shadow-[2px_2px_0_0_#2a170b] hover:-translate-y-0.5 hover:bg-[#fff3d1] active:translate-y-0.5'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex min-w-0 items-center gap-1 text-[11px] font-black text-[#2a170b] [[data-px-fullscreen=true]_&]:text-xs">
                        <PixelUiIcon name={PRESET_VISUAL_ICON[preset.id]} size={13} />
                        <span className="truncate">{preset.name}</span>
                      </div>
                      {isActive ? (
                        <span className="px-plate shrink-0 !px-1.5 !py-0 text-[10px] leading-tight">
                          <PixelUiIcon name="check" size={9} />
                          <span>生效</span>
                        </span>
                      ) : lockedCount > 0 ? (
                        <span className="inline-flex shrink-0 items-center gap-0.5 border border-[#2a170b] bg-[#f6e6c4] px-1 py-0 text-[10px] font-black text-[#593318]">
                          <PixelUiIcon name="lock" size={9} />
                          <span>{appliedCount}/{totalCount}</span>
                        </span>
                      ) : (
                        <span className="shrink-0 border border-[#2a170b] bg-[#f6e6c4] px-1 py-0 text-[10px] font-black text-[#593318]">
                          {preset.badge}
                        </span>
                      )}
                    </div>

                    <div
                      className="grid h-1.5 w-full grid-cols-4 overflow-hidden border border-[#2a170b] [[data-px-fullscreen=true]_&]:h-2.5"
                      aria-hidden="true"
                    >
                      {preset.swatch4.map((hex, idx) => (
                        <span
                          key={idx}
                          style={{ backgroundColor: hex }}
                          className={idx < 3 ? 'border-r border-[#2a170b]/45' : ''}
                        />
                      ))}
                    </div>

                    <div className="flex items-start justify-between gap-1 text-[10px] leading-snug font-semibold text-[#593318] [[data-px-fullscreen=true]_&]:text-[11px]">
                      <span className="line-clamp-2 whitespace-normal">{preset.subtitle}</span>
                      <span className="shrink-0 text-[10px] font-black text-[#754a26] opacity-85 group-hover:opacity-100">
                        套用 →
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2-Column Workbench on Desktop (1280×610 Zero-Overflow) */}
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-12 [[data-px-fullscreen=true]_&]:gap-4">
            {/* Left Column: One-click full theme palette swatch cards (3×2 grid) */}
            <div className="flex flex-col lg:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-black text-[#3b210e] [[data-px-fullscreen=true]_&]:text-sm">
                  <PixelUiIcon name="sparkle" size={13} />
                  <span>一键替换整套主题</span>
                </div>
                <span className="px-plate !py-0 text-[10px] [[data-px-fullscreen=true]_&]:!py-0.5">
                  共 {THEME_SETS.length} 套色板
                </span>
              </div>

              <div className="mt-1 grid grid-cols-1 gap-1.5 sm:grid-cols-2 [[data-px-fullscreen=true]_&]:mt-2 [[data-px-fullscreen=true]_&]:gap-2.5">
                {THEME_SETS.map((theme) => {
                  const meta = THEME_VISUAL_META[theme.id];
                  const themeTrack = STUDIO_CABIN_THEME_TRACKS[theme.id];
                  const matchedSlots = decorSummary.counts.get(theme.id) ?? 0;
                  const isFullMatch = matchedSlots === SINGLE_ITEMS.length;
                  const unlocked = isStyleUnlocked(theme.id);

                  return (
                    <button
                      key={theme.id}
                      type="button"
                      aria-pressed={isFullMatch}
                      onClick={() => applyTheme(theme.id)}
                      disabled={!unlocked}
                      title={`${theme.name}：${theme.desc}`}
                      className={`px-card group flex flex-col justify-between gap-0.5 p-1.5 text-left transition-transform [[data-px-fullscreen=true]_&]:gap-2 [[data-px-fullscreen=true]_&]:p-3 ${
                        !unlocked
                          ? 'cursor-not-allowed opacity-55'
                          : isFullMatch
                            ? 'cursor-pointer !bg-[#fae094] shadow-[inset_0_0_0_2px_#b47822,inset_0_3px_0_0_#fff7d6,3px_3px_0_0_#2a170b]'
                            : 'cursor-pointer hover:-translate-y-0.5 hover:!bg-[#fffaf0] active:translate-y-0.5'
                      }`}
                    >
                      {/* Card top row: title + status badge */}
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex min-w-0 items-center gap-1 text-[11px] font-black text-[#2a170b] [[data-px-fullscreen=true]_&]:text-sm">
                          <PixelUiIcon name={meta.icon} size={13} />
                          <span className="truncate">{theme.name}</span>
                        </div>
                        {!unlocked ? (
                          <span className="inline-flex shrink-0 items-center gap-0.5 border border-[#2a170b] bg-[#f6e6c4] px-1 py-0 text-[10px] font-black text-[#593318]">
                            <PixelUiIcon name="lock" size={9} />
                            <span>未解锁</span>
                          </span>
                        ) : isFullMatch ? (
                          <span className="px-plate shrink-0 !px-1.5 !py-0 text-[10px] leading-tight">
                            <PixelUiIcon name="check" size={9} />
                            <span>生效</span>
                          </span>
                        ) : matchedSlots > 0 ? (
                          <span className="shrink-0 border border-[#2a170b] bg-[#f6e6c4] px-1 py-0 text-[10px] font-black text-[#593318]">
                            {matchedSlots}/8
                          </span>
                        ) : null}
                      </div>

                      {/* Crisp 4-color mini pixel swatch strip */}
                      <div
                        className="grid h-2.5 w-full grid-cols-4 overflow-hidden border-2 border-[#2a170b] bg-[#2a170b]/20 [[data-px-fullscreen=true]_&]:h-5"
                        aria-label={`${theme.name} 四色主题色板`}
                      >
                        {meta.swatch4.map((hex, idx) => (
                          <span
                            key={idx}
                            style={{ backgroundColor: hex }}
                            className={`relative h-full ${
                              idx < 3 ? 'border-r-2 border-[#2a170b]/50' : ''
                            }`}
                          >
                            <span className="block h-[2px] w-full bg-white/25" />
                          </span>
                        ))}
                      </div>

                      {/* Style tag + action hint */}
                      <div className="flex items-center justify-between gap-1">
                        <span
                          style={{
                            backgroundColor: meta.tagBg,
                            borderColor: meta.tagBorder,
                            color: meta.tagText,
                          }}
                          className="inline-flex items-center gap-0.5 border px-1 py-0 text-[10px] leading-tight font-black"
                        >
                          <PixelUiIcon name={meta.icon} size={9} />
                          <span>{meta.tag}</span>
                        </span>
                        <span className="text-[10px] font-black text-[#754a26] opacity-85 group-hover:opacity-100">
                          整套换装 →
                        </span>
                      </div>

                      <div className="line-clamp-2 whitespace-normal text-[10px] leading-snug font-semibold text-[#593318] [[data-px-fullscreen=true]_&]:text-[11px]">
                        {theme.desc}
                      </div>

                      <div
                        className={`flex items-start gap-1 border border-[#2a170b] px-1.5 py-0.5 text-[10px] leading-snug font-bold ${
                          isFullMatch
                            ? 'bg-[#fff7d6] text-[#2a170b]'
                            : 'bg-[#f6e6c4] text-[#593318]'
                        }`}
                        title={`8件套专属配乐：${themeTrack.title}`}
                      >
                        <PixelUiIcon name="music" size={10} className="mt-0.5 shrink-0" />
                        <span className="line-clamp-2 whitespace-normal break-words">
                          {theme.id === 'stardew' ? '初始曲：' : '专属曲：'}
                          {themeTrack.title}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Column: Per-furniture individual customization (8 crisp rows) */}
            <div className="flex flex-col lg:col-span-7">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-black text-[#3b210e] [[data-px-fullscreen=true]_&]:text-sm">
                  <PixelUiIcon name="wand" size={13} />
                  <span>自由混搭单个家具样式</span>
                </div>
                <button
                  type="button"
                  onClick={applyRandomMix}
                  className="px-btn !min-h-[20px] !px-2 !py-0 text-[10px] [[data-px-fullscreen=true]_&]:!min-h-[24px] [[data-px-fullscreen=true]_&]:!py-0.5"
                >
                  <PixelUiIcon name="sparkle" size={11} />
                  <span>换一组混搭灵感</span>
                </button>
              </div>

              <div className="mt-1 space-y-[4px] [[data-px-fullscreen=true]_&]:mt-2 [[data-px-fullscreen=true]_&]:space-y-2">
                {SINGLE_ITEMS.map((item) => {
                  const activeStyle = decor[item.key];
                  const activeMeta = THEME_VISUAL_META[activeStyle];
                  return (
                    <div
                      key={item.key}
                      title={item.label}
                      className="px-card flex flex-col gap-1 px-2 py-[3px] sm:flex-row sm:items-center sm:justify-between [[data-px-fullscreen=true]_&]:px-3.5 [[data-px-fullscreen=true]_&]:py-2"
                    >
                      <div className="flex min-w-0 items-center gap-1.5 text-[11px] font-black text-[#3b210e] [[data-px-fullscreen=true]_&]:text-xs">
                        <PixelUiIcon name={item.icon} size={13} />
                        <span className="truncate [[data-px-fullscreen=true]_&]:hidden">{item.midLabel}</span>
                        <span className="hidden truncate [[data-px-fullscreen=true]_&]:inline">{item.label}</span>
                        <span
                          className="h-2 w-2 shrink-0 border border-[#2a170b]"
                          style={{ backgroundColor: activeMeta.dotColor }}
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-1 sm:grid-cols-6 lg:grid-cols-3 xl:flex xl:shrink-0 xl:flex-nowrap [[data-px-fullscreen=true]_&]:gap-1.5">
                        {THEME_SETS.map((t) => {
                          const isSelected = activeStyle === t.id;
                          const tMeta = THEME_VISUAL_META[t.id];
                          const unlocked = isStyleUnlocked(t.id);
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => applySingle(item.key, t.id)}
                              disabled={!unlocked}
                              data-active={isSelected ? 'true' : undefined}
                              aria-pressed={isSelected}
                              aria-label={`${item.label}：${t.name}`}
                              className={`px-btn !min-h-[23px] !px-1.5 !py-0 text-[10px] [[data-px-fullscreen=true]_&]:!min-h-[28px] [[data-px-fullscreen=true]_&]:!px-2.5 [[data-px-fullscreen=true]_&]:text-[11px] ${
                                !unlocked
                                  ? 'cursor-not-allowed opacity-50'
                                  : isSelected
                                    ? 'px-btn-accent'
                                    : ''
                              }`}
                            >
                              <span
                                className="h-2 w-2 shrink-0 border border-[#2a170b]"
                                style={{ backgroundColor: tMeta.dotColor }}
                              />
                              <PixelUiIcon name={tMeta.icon} size={11} />
                              <span>{t.shortName}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Compact Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-[3px] border-[#2a170b] bg-[#e9ce9c] px-3 py-1 sm:px-4 [[data-px-fullscreen=true]_&]:py-2.5">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-[#593318] sm:text-[11px]">
            <PixelUiIcon name="guide" size={12} />
            <span>
              变动实时保存 · <span className="hidden sm:inline">单件与预设变动均</span>支持撤销
              <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                （
                <kbd className="border-2 border-[#2a170b] bg-[#fff6e0] px-1 py-0 font-mono text-[10px] font-black text-[#3b210e]">
                  Ctrl+Z
                </kbd>
                ），按{' '}
                <kbd className="border-2 border-[#2a170b] bg-[#fff6e0] px-1 py-0 font-mono text-[10px] font-black text-[#3b210e]">
                  Esc
                </kbd>{' '}
                退出全屏/关闭
              </span>
            </span>
          </span>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            className="px-btn px-btn-accent !min-h-[24px] !px-3.5 !py-0.5 text-[11px] [[data-px-fullscreen=true]_&]:!min-h-[28px] [[data-px-fullscreen=true]_&]:text-xs"
          >
            <PixelUiIcon name="check" size={12} />
            <span>装修完成，欣赏小屋！</span>
          </button>
        </div>
      </div>
    </div>
  );
}
