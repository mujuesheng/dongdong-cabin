import { useEffect, useMemo, useState } from 'react';
import { Check, Dices, Music, Paintbrush, Palette, Sparkles, X } from 'lucide-react';
import {
  THEME_SETS,
  getCompleteFurnitureSet,
  makeThemeDecor,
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
}

interface ThemeVisualMeta {
  tag: string;
  swatch4: [string, string, string, string];
  tagBg: string;
  tagBorder: string;
  tagText: string;
  dotColor: string;
}

const THEME_VISUAL_META: Record<FurnitureStyleId, ThemeVisualMeta> = {
  stardew: {
    tag: '🪵 温馨原木',
    swatch4: ['#f3dfc0', '#c98e5b', '#7c4d2b', '#65a30d'],
    tagBg: '#f6ead4',
    tagBorder: '#c98e5b',
    tagText: '#593318',
    dotColor: '#c98e5b',
  },
  candy: {
    tag: '🍬 糖果梦幻',
    swatch4: ['#ffd6e8', '#fb7185', '#fef08a', '#67e8f9'],
    tagBg: '#ffe8f2',
    tagBorder: '#f472b6',
    tagText: '#9d174d',
    dotColor: '#fb7185',
  },
  space: {
    tag: '🌌 宇宙星舰',
    swatch4: ['#0f172a', '#1e293b', '#22d3ee', '#a855f7'],
    tagBg: '#e0f2fe',
    tagBorder: '#0ea5e9',
    tagText: '#0c4a6e',
    dotColor: '#22d3ee',
  },
  magic: {
    tag: '🔮 魔法秘境',
    swatch4: ['#2e1a47', '#7c3aed', '#eab308', '#34d399'],
    tagBg: '#f3e8ff',
    tagBorder: '#9333ea',
    tagText: '#581c87',
    dotColor: '#9333ea',
  },
  sakura: {
    tag: '🌸 樱花和风',
    swatch4: ['#f7ecd8', '#f472b6', '#9bb56c', '#dc2626'],
    tagBg: '#fce7f3',
    tagBorder: '#ec4899',
    tagText: '#831843',
    dotColor: '#f472b6',
  },
  cyber: {
    tag: '⚡ 赛博霓虹',
    swatch4: ['#0b0e18', '#1e1b4b', '#00f5ff', '#ff2a85'],
    tagBg: '#ecfeff',
    tagBorder: '#06b6d4',
    tagText: '#164e63',
    dotColor: '#00c8d7',
  },
};

const SINGLE_ITEMS: {
  key: keyof RoomDecorConfig;
  shortLabel: string;
  label: string;
  emoji: string;
}[] = [
  { key: 'wallFloor', shortLabel: '墙地', label: '墙面与地板（障子榻榻米 / 赛博光墙）', emoji: '🧱' },
  { key: 'bed', shortLabel: '大床', label: '大床 / 休眠舱 / 樱花被褥 / 电竞舱', emoji: '🛏️' },
  { key: 'rug', shortLabel: '地毯', label: '地毯 / 魔法阵 / 樱花席 / 赛博波纹', emoji: '🧶' },
  { key: 'bookshelf', shortLabel: '书架', label: '书架 / 甜品柜 / 盆景架 / 霓虹展示柜', emoji: '📚' },
  { key: 'desk', shortLabel: '书桌', label: '书桌 / 猫耳电脑 / 书法案 / 三联电竞桌', emoji: '🖥️' },
  { key: 'curtains', shortLabel: '窗户', label: '窗户 / 糖果窗 / 樱花圆窗 / 赛博天际线', emoji: '🪟' },
  { key: 'fireplace', shortLabel: '壁炉', label: '壁炉 / 烤箱 / 禅意石炉 / 等离子暖炉', emoji: '🔥' },
  { key: 'lamp', shortLabel: '台灯', label: '台灯 / 棒棒糖 / 樱花灯笼 / 霓虹光柱', emoji: '💡' },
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
  lastRecipeIndex: number | null
): { next: RoomDecorConfig; recipeIndex: number; label: string } {
  const candidateIndices = HARMONIOUS_MIX_RECIPES.map((_, i) => i).filter(
    (i) => i !== lastRecipeIndex
  );
  const recipeIndex =
    candidateIndices[Math.floor(Math.random() * candidateIndices.length)] ?? 0;
  const recipe = HARMONIOUS_MIX_RECIPES[recipeIndex];

  const generateOnce = (): RoomDecorConfig => {
    const wallFloor =
      recipe.wallPool[Math.floor(Math.random() * recipe.wallPool.length)] ?? recipe.accentPool[0];

    // Guarantee all 3 harmonious themes appear across the 7 furniture slots
    const shuffledSlots = [...FURNITURE_SLOTS].sort(() => Math.random() - 0.5);
    const assigned = {} as Record<keyof RoomDecorConfig, FurnitureStyleId>;
    assigned.wallFloor = wallFloor;

    shuffledSlots.forEach((slot, idx) => {
      if (idx < recipe.accentPool.length) {
        assigned[slot] = recipe.accentPool[idx];
      } else {
        assigned[slot] =
          recipe.accentPool[Math.floor(Math.random() * recipe.accentPool.length)] ??
          recipe.accentPool[0];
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
  const isSameConfig = (a: RoomDecorConfig, b: RoomDecorConfig) =>
    SINGLE_ITEMS.every((item) => a[item.key] === b[item.key]);

  if (isSameConfig(next, current)) {
    // Rotate one slot to ensure visible change
    const rotated = recipe.accentPool.find((style) => style !== next.bed) ?? recipe.accentPool[0];
    next = { ...next, bed: rotated };
  }

  return { next, recipeIndex, label: recipe.label };
}

export function RoomDecoratorModal({
  open,
  decor,
  onChangeDecor,
  onClose,
}: RoomDecoratorModalProps) {
  const [lastRecipeIndex, setLastRecipeIndex] = useState<number | null>(null);
  const [mixToast, setMixToast] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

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
    const activeCabinTrack = completeSet
      ? STUDIO_CABIN_THEME_TRACKS[completeSet]
      : STUDIO_WORLD_TRACKS.living;
    return { counts, distinctCount, completeSet, matchedFullTheme, activeCabinTrack };
  }, [decor]);

  if (!open) return null;

  const applyTheme = (id: FurnitureStyleId) => {
    soundEngine.playSecretUnlock();
    setMixToast(null);
    onChangeDecor(makeThemeDecor(id));
  };

  const applySingle = (key: keyof RoomDecorConfig, style: FurnitureStyleId) => {
    soundEngine.playClick();
    setMixToast(null);
    onChangeDecor({ ...decor, [key]: style });
  };

  const applyRandomMix = () => {
    const { next, recipeIndex, label } = buildHarmoniousMix(decor, lastRecipeIndex);
    soundEngine.playSecretUnlock();
    setLastRecipeIndex(recipeIndex);
    setMixToast(`「${label}」混搭灵感已生效！`);
    onChangeDecor(next);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-2.5 backdrop-blur-xs sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="room-decorator-title"
    >
      <div
        className="stardew-wood flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b-2 border-[#c89454] bg-[#f7e1b5] px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#593318] bg-[#fff5d6] text-xl shadow-[0_2px_0_0_#593318]">
              🛋️
            </div>
            <div className="min-w-0">
              <h2
                id="room-decorator-title"
                className="truncate text-base font-black text-[#3d2210] sm:text-lg"
              >
                小屋家具装修工坊
              </h2>
              <p className="truncate text-xs font-semibold text-[#754822]">
                6 大主题色板一键换装，或点击随机混搭解锁撞色灵感小屋！
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={applyRandomMix}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-[#593318] bg-gradient-to-b from-[#ffe599] to-[#f7c552] px-3 py-1.5 text-xs font-black text-[#3d2210] shadow-[0_2px_0_0_#593318] transition-all hover:brightness-105 active:translate-y-0.5 active:shadow-none"
              title="跨主题智能搭配各部位家具"
            >
              <Dices className="h-3.5 w-3.5 text-[#754822]" />
              <span>🎲 随机混搭</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭装修工坊"
              className="cursor-pointer rounded-lg border border-transparent p-1.5 text-[#593318] transition-colors hover:border-[#c89454] hover:bg-[#593318]/10"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Studio Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-[#fbf3df] p-4 text-[#3d2210] sm:space-y-5 sm:p-5">
          {/* Live Room Composition Strip */}
          <div className="space-y-2 rounded-xl border-2 border-[#d4a66a] bg-[#fff8e7] px-3.5 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-black text-[#593318]">
                <Palette className="h-4 w-4 shrink-0 text-amber-700" />
                <span>当前小屋方案：</span>
                {decorSummary.matchedFullTheme ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#593318]/40 bg-[#fde08d] px-2.5 py-0.5 text-[11px] font-black text-[#3d2210]">
                    <span>{decorSummary.matchedFullTheme.emoji}</span>
                    <span>整套 · {decorSummary.matchedFullTheme.name}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#c89454] bg-[#fef3c7] px-2.5 py-0.5 text-[11px] font-black text-[#754822]">
                    <span>🎨 自由混搭 · {decorSummary.distinctCount} 种风格融合</span>
                  </span>
                )}
                {mixToast && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/60 bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                    <span>✨ {mixToast}</span>
                  </span>
                )}
              </div>

              {/* 8-slot mini live swatch indicator */}
              <div className="flex flex-wrap items-center gap-1" aria-label="当前 8 处家具配色预览">
                {SINGLE_ITEMS.map((item) => {
                  const styleId = decor[item.key];
                  const meta = THEME_VISUAL_META[styleId];
                  const theme = THEME_SETS.find((t) => t.id === styleId);
                  return (
                    <span
                      key={item.key}
                      title={`${item.shortLabel}：${theme?.name ?? styleId}`}
                      className="inline-flex items-center gap-1 rounded-md border border-[#c89454]/80 bg-[#fffdf7] px-1.5 py-0.5 text-[10px] font-bold text-[#593318]"
                    >
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-[2px] border border-[#593318]/40"
                        style={{ backgroundColor: meta.dotColor }}
                      />
                      <span>{item.shortLabel}</span>
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Live Complete-Set BGM Linkage Status Bar */}
            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-[11px] font-bold ${
                decorSummary.completeSet && decorSummary.completeSet !== 'stardew'
                  ? 'border-[#b45309]/50 bg-gradient-to-r from-[#fef3c7] via-[#fde68a]/70 to-[#fffbeb] text-[#593318]'
                  : 'border-[#d4a66a]/80 bg-[#fffdf7] text-[#6b3e1f]'
              }`}
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <Music className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                {decorSummary.completeSet && decorSummary.matchedFullTheme ? (
                  <span className="leading-snug">
                    🎵 已触发「{decorSummary.matchedFullTheme.name}」8件套专属配乐：
                    <span className="font-black text-[#3d2210]">
                      {decorSummary.activeCabinTrack.title}
                    </span>
                    {decorSummary.completeSet === 'stardew' && (
                      <span className="ml-1 text-[10px] font-semibold text-[#8b5a2b]">
                        （初始原木小屋经典配乐）
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="leading-snug">
                    🎵 当前为自由混搭 · 播放初始小屋音乐（集齐任意同系列 8 件家具可触发专属主题配乐）
                  </span>
                )}
              </div>
              <span className="shrink-0 rounded-full border border-[#c89454]/70 bg-[#fff8e7] px-2 py-0.5 text-[10px] font-semibold text-[#754822]">
                {decorSummary.activeCabinTrack.instruments.replace(/\s*\(CC BY 4\.0\)\s*$/, '')}
              </span>
            </div>
          </div>

          {/* One-click full theme palette swatch cards */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-sm font-black text-[#593318]">
                <Sparkles className="h-4 w-4 text-amber-700" />
                <span>一键替换整套家具主题</span>
              </div>
              <span className="rounded-full border border-[#c89454] bg-[#fff5d6] px-2.5 py-0.5 text-[11px] font-bold text-[#754822]">
                共 {THEME_SETS.length} 套手工主题色板
              </span>
            </div>

            <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 sm:gap-3">
              {THEME_SETS.map((theme) => {
                const meta = THEME_VISUAL_META[theme.id];
                const themeTrack = STUDIO_CABIN_THEME_TRACKS[theme.id];
                const matchedSlots = decorSummary.counts.get(theme.id) ?? 0;
                const isFullMatch = matchedSlots === SINGLE_ITEMS.length;

                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => applyTheme(theme.id)}
                    className={`group flex cursor-pointer flex-col justify-between gap-2.5 rounded-xl border-2 p-3 text-left transition-all ${
                      isFullMatch
                        ? 'border-[#593318] bg-[#fde08d] shadow-[0_3px_0_0_#593318]'
                        : 'border-[#d4a66a] bg-[#fffaf0] hover:-translate-y-0.5 hover:border-[#8b5a2b] hover:shadow-[0_3px_0_0_#c89454]'
                    }`}
                  >
                    {/* Card top row: title + status badge */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5 text-sm font-black text-[#3d2210]">
                        <span className="shrink-0 text-base leading-none">{theme.emoji}</span>
                        <span className="truncate">{theme.name}</span>
                      </div>
                      {isFullMatch ? (
                        <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-[#593318] bg-[#fff5d6] px-2 py-0.5 text-[10px] font-black text-[#593318]">
                          <Check className="h-3 w-3" />
                          <span>整套生效</span>
                        </span>
                      ) : matchedSlots > 0 ? (
                        <span className="shrink-0 rounded-full border border-[#c89454] bg-[#fef3c7] px-2 py-0.5 text-[10px] font-bold text-[#754822]">
                          已用 {matchedSlots}/8
                        </span>
                      ) : null}
                    </div>

                    {/* Crisp 4-color mini pixel swatch strip */}
                    <div className="space-y-1.5">
                      <div
                        className="grid h-5 w-full grid-cols-4 overflow-hidden rounded-md border-2 border-[#593318]/70 bg-[#593318]/20 shadow-[inset_0_2px_0_rgba(255,255,255,0.28)]"
                        aria-label={`${theme.name} 四色主题色板`}
                      >
                        {meta.swatch4.map((hex, idx) => (
                          <span
                            key={idx}
                            style={{ backgroundColor: hex }}
                            className={`relative h-full ${
                              idx < 3 ? 'border-r border-[#593318]/35' : ''
                            }`}
                          >
                            <span className="block h-[3px] w-full bg-white/25" />
                          </span>
                        ))}
                      </div>

                      {/* Style description tag */}
                      <div className="flex items-center justify-between gap-2">
                        <span
                          style={{
                            backgroundColor: meta.tagBg,
                            borderColor: meta.tagBorder,
                            color: meta.tagText,
                          }}
                          className="inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-black tracking-wide"
                        >
                          {meta.tag}
                        </span>
                        <span className="text-[10px] font-bold text-[#8b5a2b] opacity-80 group-hover:opacity-100">
                          点击整套换装 →
                        </span>
                      </div>
                    </div>

                    <p className="line-clamp-2 text-[11px] leading-relaxed font-medium text-[#754822]">
                      {theme.desc}
                    </p>

                    <div
                      className={`flex items-center gap-1 truncate rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                        isFullMatch
                          ? 'border-[#593318]/35 bg-[#fff5d6]/90 text-[#3d2210]'
                          : 'border-[#d4a66a]/70 bg-[#fff6e0]/75 text-[#754822]'
                      }`}
                      title={`8件套专属配乐：${themeTrack.title}`}
                    >
                      <span className="shrink-0">🎵</span>
                      <span className="truncate">
                        {theme.id === 'stardew' ? '初始曲：' : '专属曲：'}
                        {themeTrack.title}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Per-furniture individual customization */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-sm font-black text-[#593318]">
                <Paintbrush className="h-4 w-4 text-amber-700" />
                <span>自由混搭单个家具样式</span>
              </div>
              <button
                type="button"
                onClick={applyRandomMix}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#c89454] bg-[#fff5d6] px-2.5 py-1 text-[11px] font-black text-[#593318] transition-colors hover:border-[#8b5a2b] hover:bg-[#fde08d]"
              >
                <span>🎲 换一组随机混搭灵感</span>
              </button>
            </div>

            <div className="mt-2.5 space-y-2">
              {SINGLE_ITEMS.map((item) => {
                const activeStyle = decor[item.key];
                const activeMeta = THEME_VISUAL_META[activeStyle];
                return (
                  <div
                    key={item.key}
                    className="flex flex-col gap-2 rounded-xl border-2 border-[#d4a66a] bg-[#fffaf0] px-3.5 py-2.5 md:flex-row md:items-center md:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-2 text-xs font-black text-[#3d2210]">
                      <span className="shrink-0 text-base leading-none">{item.emoji}</span>
                      <span className="truncate">{item.label}</span>
                      <span
                        className="hidden h-2.5 w-2.5 shrink-0 rounded-[2px] border border-[#593318]/40 sm:inline-block"
                        style={{ backgroundColor: activeMeta.dotColor }}
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {THEME_SETS.map((t) => {
                        const isSelected = activeStyle === t.id;
                        const tMeta = THEME_VISUAL_META[t.id];
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => applySingle(item.key, t.id)}
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition-all ${
                              isSelected
                                ? 'border-2 border-[#593318] bg-[#fde08d] text-[#3d2210] shadow-[0_1px_0_0_#593318]'
                                : 'border border-[#d4a66a] bg-white text-[#6b3e1f] hover:border-[#8b5a2b] hover:bg-[#fcecc9]'
                            }`}
                          >
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-[2px] border border-[#593318]/35"
                              style={{ backgroundColor: tMeta.dotColor }}
                            />
                            <span>{t.emoji}</span>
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

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-[#c89454] bg-[#f7e1b5] px-4 py-2.5 sm:px-5 sm:py-3">
          <span className="text-[11px] font-bold text-[#754822]">
            💡 提示：所有装修改动实时生效并自动保存，按 <kbd className="rounded border border-[#b58042] bg-[#fff5d6] px-1.5 py-0.5 font-mono text-[10px] text-[#593318]">Esc</kbd> 随时关闭
          </span>
          <button
            type="button"
            onClick={onClose}
            className="stardew-btn cursor-pointer rounded-xl px-5 py-1.5 text-xs font-black"
          >
            装修完成，欣赏小屋！
          </button>
        </div>
      </div>
    </div>
  );
}
