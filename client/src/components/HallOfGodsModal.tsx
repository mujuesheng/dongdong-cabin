import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { DUNGEON_BIOMES, type BiomeBackdropStyle, type BiomeDef } from '../lib/dungeonBiomes';
import { BOSS_AI_CATALOG_24 } from '../lib/dungeonBossCatalog24';
import {
  getBossTacticalIntel,
  type BossDangerTier,
  type BossMobilityLabel,
} from '../lib/dungeonBossIntel';
import {
  DUNGEON_BINDINGS,
  DUNGEON_BINDING_PRESETS,
  loadSavedBindingPrefs,
  matchesBindingPreset,
  normalizeBindings,
  resolveBindingRules,
  saveBindingPrefs,
  toggleDungeonBinding,
  type DungeonBindingId,
} from '../lib/dungeonBindings';
import { FURRY_CLASSES, type FurryClassId } from '../lib/furryWeapons';
import {
  BOSS_COUNTERPLAY_TIPS,
  getHallOfGodsSummary,
  getHighestMedal,
  loadHallOfGodsRecords,
  type HallOfGodsBossRecord,
  type HallOfGodsSummary,
} from '../lib/hallOfGods';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
import { soundEngine } from '../lib/sound';

export interface HallOfGodsModalProps {
  initialClass: FurryClassId;
  initialBindings: DungeonBindingId[];
  onChallengeBoss: (classId: FurryClassId, biomeId: string, bindings: DungeonBindingId[]) => void;
  onClose: () => void;
}

const CLASS_ICON_MAP: Record<FurryClassId, PixelUiIconName> = {
  warrior: 'sword',
  ranger: 'bow',
  mage: 'wand',
  summoner: 'paw',
  student: 'book',
};

const BINDING_ICON_MAP: Record<DungeonBindingId, PixelUiIconName> = {
  nail: 'sword',
  shell: 'shield',
  noHeal: 'heart',
  soul: 'wand',
  noRelics: 'lock',
  radiant: 'skull',
};

const BIOME_ICON_MAP: Record<BiomeBackdropStyle, PixelUiIconName> = {
  forest: 'spring',
  temple: 'hall',
  snow: 'winter',
  fungal: 'sparkle',
  swamp: 'rain',
  candy: 'honey',
  sakura: 'spring',
  toybox: 'cube3d',
  castle: 'shield',
  crystal: 'star',
  school: 'books',
  office: 'notes',
  prison: 'lock',
  pyramid: 'sun',
  steampunk: 'settings',
  library: 'book',
  volcano: 'firework',
  alien: 'wand',
  cyber: 'arcade',
  ocean: 'compass',
  astral: 'star',
  graveyard: 'skull',
  palace: 'crown',
  matrix: 'gamepad',
};

const DANGER_TIER_STYLE: Record<BossDangerTier, string> = {
  I: 'border-[#1E6B52]/40 bg-[#EAF4EF] text-[#1E6B52]',
  II: 'border-[#2C4E73]/40 bg-[#EDF3F9] text-[#2C4E73]',
  III: 'border-[#8C5A14]/45 bg-[#FBF3E2] text-[#8C5A14]',
  IV: 'border-[#B83B3B]/50 bg-[#FCEEEE] text-[#B83B3B]',
};

const MOBILITY_STYLE: Record<BossMobilityLabel, string> = {
  稳固: 'border-[#C8BEA9] bg-[#F1EADC] text-[#5C5346]',
  灵动: 'border-[#1E6B52]/40 bg-[#EAF4EF] text-[#1E6B52]',
  狂袭: 'border-[#5B3A6E]/45 bg-[#F4EEF7] text-[#5B3A6E]',
};

type StageFilter = 'all' | 'stage1' | 'stage2' | 'stage3' | 'secret';
type MedalFilter = 'all' | 'uncleared' | 'ascended' | 'radiant' | 'needRadiant';

function formatBestTime(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '--:--';
  const totalTenths = Math.max(0, Math.round(ms / 100));
  const minutes = Math.floor(totalTenths / 600);
  const seconds = Math.floor((totalTenths % 600) / 10);
  const tenths = totalTenths % 10;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${tenths}`;
}

function pctOf(count: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((count / total) * 100);
}

function matchesMedalFilter(
  rec: HallOfGodsBossRecord | undefined,
  filter: MedalFilter,
): boolean {
  switch (filter) {
    case 'uncleared':
      return !rec?.attuned;
    case 'ascended':
      return Boolean(rec?.ascended);
    case 'radiant':
      return Boolean(rec?.radiant);
    case 'needRadiant':
      return !rec?.radiant;
    case 'all':
    default:
      return true;
  }
}

export function HallOfGodsModal({
  initialClass,
  initialBindings,
  onChallengeBoss,
  onClose,
}: HallOfGodsModalProps) {
  const [selectedClass, setSelectedClass] = useState<FurryClassId>(initialClass);
  const [selectedBindings, setSelectedBindings] = useState<DungeonBindingId[]>(() =>
    normalizeBindings(initialBindings)
  );
  const [stageFilter, setStageFilter] = useState<StageFilter>('all');
  const [medalFilter, setMedalFilter] = useState<MedalFilter>('all');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [selectedBiomeId, setSelectedBiomeId] = useState<string>(
    () => DUNGEON_BIOMES[0]?.id ?? ''
  );
  const [records, setRecords] = useState<Record<string, HallOfGodsBossRecord>>(() =>
    loadHallOfGodsRecords()
  );
  const [summary, setSummary] = useState<HallOfGodsSummary>(() => getHallOfGodsSummary());

  const modalRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef<boolean>(false);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const bindingRules = resolveBindingRules(selectedBindings);

  const updateBindings = (next: DungeonBindingId[]) => {
    const normalized = normalizeBindings(next);
    setSelectedBindings(normalized);
    saveBindingPrefs(normalized);
  };

  const launchBossDuel = useCallback(
    (biomeId: string) => {
      soundEngine.playSecretUnlock();
      onChallengeBoss(selectedClass, biomeId, selectedBindings);
    },
    [onChallengeBoss, selectedClass, selectedBindings]
  );

  const stageBiomes: BiomeDef[] = useMemo(() => {
    switch (stageFilter) {
      case 'stage1':
        return DUNGEON_BIOMES.filter((b) => b.stage === 1);
      case 'stage2':
        return DUNGEON_BIOMES.filter((b) => b.stage === 2);
      case 'stage3':
        return DUNGEON_BIOMES.filter((b) => b.stage === 3);
      case 'secret':
        return DUNGEON_BIOMES.filter((b) => Boolean(b.isSecret));
      case 'all':
      default:
        return DUNGEON_BIOMES;
    }
  }, [stageFilter]);

  const filteredBiomes: BiomeDef[] = useMemo(
    () => stageBiomes.filter((b) => matchesMedalFilter(records[b.id], medalFilter)),
    [stageBiomes, records, medalFilter]
  );

  // Keep selectedBiomeId synced whenever filter hides the previously selected statue
  useEffect(() => {
    if (filteredBiomes.length === 0) return;
    if (!filteredBiomes.some((b) => b.id === selectedBiomeId)) {
      setSelectedBiomeId(filteredBiomes[0].id);
    }
  }, [filteredBiomes, selectedBiomeId]);

  const selectedBiome = useMemo(
    () => filteredBiomes.find((b) => b.id === selectedBiomeId) ?? filteredBiomes[0] ?? null,
    [filteredBiomes, selectedBiomeId]
  );

  // Keep latest values in refs for crisp keyboard navigation & Esc fullscreen-first exit
  const navStateRef = useRef({
    filteredBiomes,
    selectedBiome,
    launchBossDuel,
  });
  navStateRef.current = { filteredBiomes, selectedBiome, launchBossDuel };

  useEffect(() => {
    modalRef.current?.focus({ preventScroll: true });
    const refresh = () => {
      setRecords(loadHallOfGodsRecords());
      setSummary(getHallOfGodsSummary());
      setSelectedBindings(loadSavedBindingPrefs());
    };
    const handleSaveSlotChanged = () => {
      backdropDownRef.current = false;
      setStageFilter('all');
      setMedalFilter('all');
      setMobileFiltersOpen(false);
      refresh();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (!isElementTopmostDialog(modalRef.current)) return;

      if (e.key === 'Escape') {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.repeat) return;
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
          e.preventDefault();
          e.stopPropagation();
          modalRef.current.removeAttribute('data-px-fullscreen');
          modalRef.current
            .querySelector<HTMLButtonElement>('[data-px-fullscreen-btn], .px-fullscreen-btn')
            ?.setAttribute('aria-pressed', 'false');
          soundEngine.playClick();
          window.requestAnimationFrame(() => {
            window.dispatchEvent(new Event('resize'));
          });
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        soundEngine.playClick();
        onCloseRef.current();
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTextInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (isTextInput) return;

      const { filteredBiomes: list, selectedBiome: activeBiome, launchBossDuel: launch } =
        navStateRef.current;
      if (list.length === 0) return;

      if (
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight' ||
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown'
      ) {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        const curIdx = activeBiome
          ? Math.max(
              0,
              list.findIndex((b) => b.id === activeBiome.id)
            )
          : 0;

        let cols = 1;
        if (gridRef.current) {
          const tpl = window.getComputedStyle(gridRef.current).gridTemplateColumns;
          const count = tpl
            .split(' ')
            .map((s) => s.trim())
            .filter(Boolean).length;
          if (count > 0) cols = count;
        }

        let nextIdx = curIdx;
        if (e.key === 'ArrowRight') nextIdx = Math.min(list.length - 1, curIdx + 1);
        if (e.key === 'ArrowLeft') nextIdx = Math.max(0, curIdx - 1);
        if (e.key === 'ArrowDown') nextIdx = Math.min(list.length - 1, curIdx + cols);
        if (e.key === 'ArrowUp') nextIdx = Math.max(0, curIdx - cols);

        if (nextIdx !== curIdx) {
          const nextBiome = list[nextIdx];
          soundEngine.playClick();
          setSelectedBiomeId(nextBiome.id);
          const nextCard = cardRefs.current[nextBiome.id];
          nextCard?.scrollIntoView({
            block: 'nearest',
            behavior: 'smooth',
          });
          nextCard?.querySelector<HTMLButtonElement>('button[data-hog-card]')?.focus({
            preventScroll: true,
          });
        }
        return;
      }

      if (e.key === 'Enter' && !e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.repeat) return;
        const activeEl = document.activeElement;
        const activeTag = activeEl?.tagName;
        if (activeTag === 'BUTTON' && !activeEl?.hasAttribute('data-hog-card')) {
          return;
        }
        const focusedBiomeId = activeEl?.hasAttribute('data-hog-card')
          ? activeEl.getAttribute('data-hog-biome-id')
          : null;
        if (focusedBiomeId && focusedBiomeId !== activeBiome?.id) {
          e.preventDefault();
          soundEngine.playClick();
          setSelectedBiomeId(focusedBiomeId);
          return;
        }
        if (activeBiome) {
          e.preventDefault();
          launch(activeBiome.id);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('storage', refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    return () => {
      backdropDownRef.current = false;
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('storage', refresh);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    };
  }, []);

  const stageTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const stageTabs: Array<{ id: StageFilter; label: string; count: number }> = useMemo(
    () => [
      { id: 'all', label: '全部生态', count: DUNGEON_BIOMES.length },
      { id: 'stage1', label: '一大层', count: DUNGEON_BIOMES.filter((b) => b.stage === 1).length },
      { id: 'stage2', label: '二大层', count: DUNGEON_BIOMES.filter((b) => b.stage === 2).length },
      { id: 'stage3', label: '三大层', count: DUNGEON_BIOMES.filter((b) => b.stage === 3).length },
      {
        id: 'secret',
        label: '隐藏',
        count: DUNGEON_BIOMES.filter((b) => Boolean(b.isSecret)).length,
      },
    ],
    []
  );

  const medalPills: Array<{
    id: MedalFilter;
    label: string;
    count: number;
    accentClass: string;
  }> = useMemo(() => {
    const uncleared = stageBiomes.filter((b) => !records[b.id]?.attuned).length;
    const ascended = stageBiomes.filter((b) => Boolean(records[b.id]?.ascended)).length;
    const radiant = stageBiomes.filter((b) => Boolean(records[b.id]?.radiant)).length;
    const needRadiant = stageBiomes.filter((b) => !records[b.id]?.radiant).length;
    return [
      {
        id: 'all',
        label: '全部',
        count: stageBiomes.length,
        accentClass: 'border-[#1E6B52] bg-[#1E6B52] text-[#FAF6EE]',
      },
      {
        id: 'uncleared',
        label: '未通关',
        count: uncleared,
        accentClass: 'border-[#B83B3B] bg-[#B83B3B] text-[#FAF6EE]',
      },
      {
        id: 'ascended',
        label: '已晋升',
        count: ascended,
        accentClass: 'border-[#5B3A6E] bg-[#5B3A6E] text-[#FAF6EE]',
      },
      {
        id: 'radiant',
        label: '辐辉无伤',
        count: radiant,
        accentClass: 'border-[#8C5A14] bg-[#8C5A14] text-[#FAF6EE]',
      },
      {
        id: 'needRadiant',
        label: '待辐辉',
        count: needRadiant,
        accentClass: 'border-[#2C4E73] bg-[#2C4E73] text-[#FAF6EE]',
      },
    ];
  }, [stageBiomes, records]);

  const attunedPct = pctOf(summary.attunedCount, summary.total);
  const ascendedPct = pctOf(summary.ascendedCount, summary.total);
  const radiantPct = pctOf(summary.radiantCount, summary.total);
  const totalMedals = summary.attunedCount + summary.ascendedCount + summary.radiantCount;
  const totalMaxMedals = summary.total * 3;
  const overallPct = pctOf(totalMedals, totalMaxMedals);
  const isAllRadiant = summary.total > 0 && summary.radiantCount >= summary.total;

  const handleClose = () => {
    soundEngine.playClick();
    onCloseRef.current();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`众神殿堂 ${DUNGEON_BIOMES.length} Boss 雕像单挑`}
      data-px-theme="cabin"
      onMouseDown={(e) => {
        backdropDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const shouldClose = backdropDownRef.current;
        backdropDownRef.current = false;
        if (
          shouldClose &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true'
        ) {
          handleClose();
        }
      }}
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#120d08]/72 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="px-modal my-auto flex max-h-[96%] w-full max-w-6xl flex-col overflow-hidden outline-none [@media(max-height:480px)]:max-h-full"
      >
        {/* Strictly Single-Line Warm-Oak Header */}
        <div className="px-modal-head shrink-0 flex-nowrap gap-2 px-3.5 py-2 sm:px-4 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1">
          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] shadow-[inset_0_0_0_1px_var(--px-accent)]">
              <PixelUiIcon name="crown" size={16} />
            </div>
            <h1 className="truncate text-sm font-black tracking-wide text-[var(--px-head-fg)] sm:text-base">
              众神殿堂 · {DUNGEON_BIOMES.length}王雕像
            </h1>
            <span className="px-plate hidden shrink-0 !py-0.5 text-[11px] md:inline-flex">
              单挑试炼
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span
              title={`总勋章进度：${totalMedals}/${totalMaxMedals}（${overallPct}%）`}
              className="px-plate hidden items-center gap-1 !py-0.5 font-mono text-[11px] font-black tabular-nums sm:inline-flex"
            >
              <PixelUiIcon name="trophy" size={13} />
              <span>征服 {overallPct}%</span>
            </span>

            <button
              type="button"
              onClick={handleClose}
              title="关闭众神殿堂 (ESC)"
              aria-label="关闭众神殿堂"
              className="px-close shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* ==================== Editorial Cream Paper Interior ==================== */}
        <div className="editorial-surface flex min-h-0 flex-1 flex-col overflow-hidden bg-[#F8F3E8] text-[#1F1B16]">
          {/* Single Scrollable Body: Progress + Class/Binding/Filter Controls + 24 Boss Cards Grid */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {/* Mobile-Only Compact Summary + Collapsible Filter Drawer Toggle */}
            <div className="flex items-center justify-between gap-1.5 border-b border-[#DFD6C5] bg-[#F1EADC] px-2.5 py-1.5 sm:hidden [@media(max-height:480px)]:flex [@media(max-height:480px)]:py-1">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1 text-[11px]">
                <span className="inline-flex shrink-0 items-center gap-1 border border-[#1E6B52]/40 bg-[#EAF4EF] px-1.5 py-0.5 font-semibold text-[#1E6B52]">
                  <PixelUiIcon name={CLASS_ICON_MAP[selectedClass]} size={11} />
                  <span>{FURRY_CLASSES.find((c) => c.id === selectedClass)?.name ?? selectedClass}</span>
                </span>
                <span
                  className={`inline-flex shrink-0 items-center gap-0.5 border px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                    bindingRules.count > 0
                      ? bindingRules.isRadiant
                        ? 'border-[#B83B3B]/45 bg-[#FCEEEE] text-[#B83B3B]'
                        : 'border-[#8C5A14]/45 bg-[#FBF3E2] text-[#8C5A14]'
                      : 'border-[#D8CEBC] bg-[#FFFDF8] text-[#5C5346]'
                  }`}
                >
                  {bindingRules.count > 0
                    ? `${bindingRules.count}束缚 ×${bindingRules.honeyMult.toFixed(2)}`
                    : '无束缚'}
                </span>
                <span className="truncate font-mono text-[10px] font-semibold tabular-nums text-[#5C5346]">
                  {filteredBiomes.length}王 · 勋章{totalMedals}/{totalMaxMedals}
                </span>
              </div>
              <button
                type="button"
                aria-expanded={mobileFiltersOpen}
                onClick={() => {
                  soundEngine.playClick();
                  setMobileFiltersOpen((v) => !v);
                }}
                className="shrink-0 cursor-pointer border border-[#8C5A14] bg-[#FFFDF8] px-2 py-1 text-[11px] font-semibold text-[#5C3D12] transition hover:bg-[#FBF3E2]"
              >
                {mobileFiltersOpen ? '收起筛选' : '展开筛选'}
              </button>
            </div>

            <div className={mobileFiltersOpen ? 'block' : 'hidden sm:block [@media(max-height:480px)]:hidden'}>
            {/* Conquest Progress Overview Strip */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-[#DFD6C5] bg-[#F1EADC] px-3 py-1.5 sm:px-4 [[data-px-fullscreen=true]_&]:px-6">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              {/* Attuned Tier Progress */}
              <div className="flex items-center gap-1.5">
                <PixelUiIcon name="shield" size={13} />
                <span className="text-[11px] font-semibold text-[#1E6B52]">
                  普通{' '}
                  <span className="font-mono tabular-nums">
                    {summary.attunedCount}/{summary.total}
                  </span>
                </span>
                <div className="h-1.5 w-14 overflow-hidden bg-[#DFD6C5] sm:w-16">
                  <div
                    style={{ width: `${attunedPct}%` }}
                    className="h-full bg-[#1E6B52] transition-all"
                  />
                </div>
                <span className="font-mono text-[11px] font-medium tabular-nums text-[#5C5346]">
                  {attunedPct}%
                </span>
              </div>

              {/* Ascended Tier Progress */}
              <div className="flex items-center gap-1.5">
                <PixelUiIcon name="star" size={13} />
                <span className="text-[11px] font-semibold text-[#5B3A6E]">
                  进阶{' '}
                  <span className="font-mono tabular-nums">
                    {summary.ascendedCount}/{summary.total}
                  </span>
                </span>
                <div className="h-1.5 w-14 overflow-hidden bg-[#DFD6C5] sm:w-16">
                  <div
                    style={{ width: `${ascendedPct}%` }}
                    className="h-full bg-[#5B3A6E] transition-all"
                  />
                </div>
                <span className="font-mono text-[11px] font-medium tabular-nums text-[#5C5346]">
                  {ascendedPct}%
                </span>
              </div>

              {/* Radiant Tier Progress */}
              <div className="flex items-center gap-1.5">
                <PixelUiIcon name="sparkle" size={13} />
                <span className="text-[11px] font-semibold text-[#8C5A14]">
                  辐辉{' '}
                  <span className="font-mono tabular-nums">
                    {summary.radiantCount}/{summary.total}
                  </span>
                </span>
                <div className="h-1.5 w-14 overflow-hidden bg-[#DFD6C5] sm:w-16">
                  <div
                    style={{ width: `${radiantPct}%` }}
                    className="h-full bg-[#8C5A14] transition-all"
                  />
                </div>
                <span className="font-mono text-[11px] font-medium tabular-nums text-[#5C5346]">
                  {radiantPct}%
                </span>
              </div>
            </div>

            <div
              className={`inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                isAllRadiant
                  ? 'border-[#8C5A14] bg-[#FBF3E2] text-[#8C5A14]'
                  : 'border-[#D8CEBC] bg-[#FFFDF8] text-[#5C5346]'
              }`}
            >
              <PixelUiIcon name={isAllRadiant ? 'crown' : 'trophy'} size={12} />
              <span>
                {isAllRadiant
                  ? `全${DUNGEON_BIOMES.length}王辐辉圆满 · 100%`
                  : `总勋章 ${totalMedals}/${totalMaxMedals} (${overallPct}%)`}
              </span>
            </div>
          </div>

            {/* Compact Control Strip: Class Pills + Presets + 6-Binding Strip + Stage & Medal Filters */}
            <div className="space-y-1.5 border-b border-[#DFD6C5] bg-[#F8F3E8] px-3 py-1.5 sm:px-4 [[data-px-fullscreen=true]_&]:px-6">
            {/* Row 1: Class Selector Pills + Binding Presets */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1" role="group" aria-label="出战职业选择">
                <span className="mr-0.5 text-[11px] font-semibold text-[#6B6052]">
                  职业:
                </span>
                {FURRY_CLASSES.map((cls) => {
                  const active = selectedClass === cls.id;
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        soundEngine.playClick();
                        setSelectedClass(cls.id);
                      }}
                      className={`flex cursor-pointer items-center gap-1 border px-2 py-1 text-[11px] font-semibold transition ${
                        active
                          ? 'border-[#1E6B52] bg-[#1E6B52] text-[#FAF6EE]'
                          : 'border-[#D8CEBC] bg-[#FFFDF8] text-[#5C5346] hover:border-[#1E6B52] hover:text-[#1F1B16]'
                      }`}
                    >
                      <PixelUiIcon name={CLASS_ICON_MAP[cls.id]} size={13} />
                      <span>{cls.name}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1" role="group" aria-label="束缚一键预设">
                {DUNGEON_BINDING_PRESETS.map((preset) => {
                  const isActive = matchesBindingPreset(selectedBindings, preset.bindings);
                  const presetRules = resolveBindingRules(preset.bindings);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={isActive}
                      title={`${preset.name}：${preset.tagline}（蜜罐币 ×${presetRules.honeyMult.toFixed(2)}）`}
                      onClick={() => {
                        if (preset.isRadiantPreset && !isActive) {
                          soundEngine.playSecretUnlock();
                        } else {
                          soundEngine.playClick();
                        }
                        updateBindings([...preset.bindings]);
                      }}
                      className={`inline-flex cursor-pointer items-center gap-1 border px-2 py-1 text-[11px] font-semibold transition ${
                        isActive
                          ? preset.isRadiantPreset
                            ? 'border-[#B83B3B] bg-[#B83B3B] text-[#FAF6EE]'
                            : 'border-[#8C5A14] bg-[#8C5A14] text-[#FAF6EE]'
                          : preset.isRadiantPreset
                            ? 'border-[#B83B3B]/50 bg-[#FCEEEE] text-[#B83B3B] hover:border-[#B83B3B]'
                            : 'border-[#D8CEBC] bg-[#FFFDF8] text-[#5C5346] hover:border-[#8C5A14] hover:text-[#1F1B16]'
                      }`}
                    >
                      {preset.isRadiantPreset && <PixelUiIcon name="sparkle" size={11} />}
                      <span>{preset.name}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  disabled={bindingRules.count === 0}
                  title={bindingRules.count > 0 ? '清空全部已选束缚契约' : '当前未启用任何束缚'}
                  onClick={() => {
                    soundEngine.playClick();
                    updateBindings([]);
                  }}
                  className={`border px-2 py-1 text-[11px] font-medium transition ${
                    bindingRules.count > 0
                      ? 'cursor-pointer border-[#C8BEA9] bg-[#FFFDF8] text-[#5C5346] hover:border-[#B83B3B] hover:text-[#B83B3B]'
                      : 'cursor-not-allowed border-[#DFD6C5] bg-[#F1EADC] text-[#6B6052]'
                  }`}
                >
                  清空束缚
                </button>
              </div>
            </div>

            {/* Row 2: Compact 6-Binding Toggle Strip */}
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="束缚契约开关">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8C5A14]">
                <PixelUiIcon name="lock" size={12} />
                <span>束缚({bindingRules.count}):</span>
              </span>
              {DUNGEON_BINDINGS.map((b) => {
                const active = selectedBindings.includes(b.id);
                return (
                  <button
                    key={b.id}
                    type="button"
                    aria-pressed={active}
                    title={`${b.name}（+${b.rewardBonusPct}% 蜜罐币）：${b.detail}`}
                    onClick={() => {
                      soundEngine.playClick();
                      updateBindings(toggleDungeonBinding(selectedBindings, b.id));
                    }}
                    className={`flex cursor-pointer items-center gap-1 border px-2 py-0.5 text-[11px] font-semibold transition ${
                      active
                        ? b.id === 'radiant'
                          ? 'border-[#B83B3B] bg-[#B83B3B] text-[#FAF6EE]'
                          : 'border-[#8C5A14] bg-[#8C5A14] text-[#FAF6EE]'
                        : 'border-[#D8CEBC] bg-[#FFFDF8] text-[#5C5346] hover:border-[#8C5A14] hover:text-[#1F1B16]'
                    }`}
                  >
                    <PixelUiIcon name={BINDING_ICON_MAP[b.id]} size={11} />
                    <span>{b.name}</span>
                    <span className="font-mono text-[11px] opacity-80">({b.shortName})</span>
                  </button>
                );
              })}
              {bindingRules.count > 0 && (
                <span className="ml-auto border border-[#8C5A14]/45 bg-[#FBF3E2] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#8C5A14]">
                  蜜罐币 ×{bindingRules.honeyMult.toFixed(2)}
                  {bindingRules.isRadiant
                    ? ' · 辐辉认证'
                    : bindingRules.count >= 2
                      ? ' · 进阶认证'
                      : ' · 普通认证'}
                </span>
              )}
            </div>

          </div>
            </div>

            {/* Row 3: Stage Filter Tabs (Left) + Compact Medal Filter Pills (Right) */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-[#DFD6C5] bg-[#F8F3E8] px-3 py-1.5 sm:px-4 [[data-px-fullscreen=true]_&]:px-6 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1">
              <div
                role="tablist"
                aria-label="生态大层筛选"
                className="flex flex-wrap items-center gap-1"
              >
                {stageTabs.map((tab, idx) => {
                  const active = stageFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      id={`hog-stage-tab-${tab.id}`}
                      ref={(el) => {
                        stageTabRefs.current[idx] = el;
                      }}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-controls="hog-statue-panel"
                      tabIndex={active ? 0 : -1}
                      onKeyDown={(e) => {
                        if (
                          e.altKey ||
                          e.ctrlKey ||
                          e.metaKey ||
                          e.nativeEvent.isComposing ||
                          e.keyCode === 229
                        ) {
                          return;
                        }
                        let nextIdx: number | null = null;
                        if (e.key === 'ArrowRight') {
                          nextIdx = (idx + 1) % stageTabs.length;
                        } else if (e.key === 'ArrowLeft') {
                          nextIdx = (idx - 1 + stageTabs.length) % stageTabs.length;
                        } else if (e.key === 'Home') {
                          nextIdx = 0;
                        } else if (e.key === 'End') {
                          nextIdx = stageTabs.length - 1;
                        }
                        if (nextIdx !== null) {
                          e.preventDefault();
                          soundEngine.playClick();
                          setStageFilter(stageTabs[nextIdx].id);
                          stageTabRefs.current[nextIdx]?.focus();
                        }
                      }}
                      onClick={() => {
                        soundEngine.playClick();
                        setStageFilter(tab.id);
                      }}
                      className={`shrink-0 cursor-pointer border px-2.5 py-1 text-[11px] font-semibold transition [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10px] ${
                        active
                          ? 'border-[#1E6B52] bg-[#1E6B52] text-[#FAF6EE]'
                          : 'border-[#D8CEBC] bg-[#FFFDF8] text-[#5C5346] hover:border-[#1E6B52] hover:text-[#1F1B16]'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span className="ml-1 font-mono text-[11px] opacity-80 [@media(max-height:480px)]:text-[10px]">({tab.count})</span>
                    </button>
                  );
                })}
              </div>

              {/* Compact Conquest / Medal Filter Pills */}
              <div className="flex flex-wrap items-center gap-1">
                <span className="shrink-0 text-[11px] font-semibold text-[#6B6052] [@media(max-height:480px)]:text-[10px]">筛选:</span>
                {medalPills.map((pill) => {
                  const active = medalFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        soundEngine.playClick();
                        setMedalFilter(pill.id);
                      }}
                      className={`shrink-0 cursor-pointer border px-2 py-1 text-[11px] font-semibold transition [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10px] ${
                        active
                          ? pill.accentClass
                          : 'border-[#D8CEBC] bg-[#FFFDF8] text-[#5C5346] hover:border-[#8C5A14] hover:text-[#1F1B16]'
                      }`}
                    >
                      <span>{pill.label}</span>
                      <span className="ml-1 font-mono text-[11px] opacity-85 [@media(max-height:480px)]:text-[10px]">{pill.count}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 24 Boss Statue Cards Grid */}
            <div
              id="hog-statue-panel"
              role="tabpanel"
              aria-labelledby={`hog-stage-tab-${stageFilter}`}
              className="p-2.5 sm:p-3.5 [[data-px-fullscreen=true]_&]:p-5 [@media(max-height:480px)]:p-2"
            >
            {filteredBiomes.length === 0 ? (
              <div className="mx-auto my-8 flex max-w-md flex-col items-center gap-2.5 border border-dashed border-[#C8BEA9] bg-[#FFFDF8] p-6 text-center">
                <PixelUiIcon name="crown" size={28} />
                <div className="text-sm font-semibold text-[#1F1B16]">
                  当前筛选条件下暂无雕像
                </div>
                <div className="text-xs text-[#5C5346]">
                  该生态层没有符合当前勋章条件的 Boss，可以切换筛选查看其他王座。
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setStageFilter('all');
                    setMedalFilter('all');
                    window.requestAnimationFrame(() => {
                      const modalEl = modalRef.current;
                      const ownDialog =
                        modalEl?.closest<HTMLElement>('[role="dialog"]') ?? modalEl;
                      if (
                        !ownDialog ||
                        !ownDialog.isConnected ||
                        !isElementTopmostDialog(ownDialog)
                      ) {
                        return;
                      }
                      const active = document.activeElement;
                      const dropped =
                        !active ||
                        active === document.body ||
                        active === document.documentElement ||
                        !active.isConnected ||
                        (active instanceof HTMLButtonElement && active.disabled);
                      if (!dropped) return;
                      const target = stageTabRefs.current[0];
                      if (target && target.isConnected) {
                        target.focus({ preventScroll: true });
                      }
                    });
                  }}
                  className="mt-1 cursor-pointer border border-[#1E6B52] bg-[#1E6B52] px-4 py-1.5 text-xs font-semibold text-[#FAF6EE] hover:bg-[#175540]"
                >
                  显示全部 {DUNGEON_BIOMES.length} 王
                </button>
              </div>
            ) : (
              <div
                ref={gridRef}
                className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 [[data-px-fullscreen=true]_&]:gap-3.5 [[data-px-fullscreen=true]_&]:xl:grid-cols-4 [[data-px-fullscreen=true]_&]:2xl:grid-cols-5 [@media(max-height:480px)_and_(min-width:480px)]:grid-cols-2 [@media(max-height:480px)]:gap-2"
              >
                {filteredBiomes.map((biome) => {
                  const repBoss = biome.bossPool[0];
                  const aiScript = BOSS_AI_CATALOG_24[biome.backdropStyle];
                  const intel = getBossTacticalIntel(biome.backdropStyle);
                  const rec = records[biome.id];
                  const highest = getHighestMedal(rec);
                  const isRadiantCleared = highest === 'radiant';
                  const isSelected = selectedBiome?.id === biome.id;
                  const tip =
                    BOSS_COUNTERPLAY_TIPS[biome.id] ??
                    BOSS_COUNTERPLAY_TIPS[biome.backdropStyle] ??
                    '观察Boss红色预警线与技能前摇，利用冲刺无敌帧与空中下劈弹刀反击。';

                  const cardBorderClass = isRadiantCleared
                    ? 'border-[#8C5A14] bg-[#FBF6EA]'
                    : highest === 'ascended'
                      ? 'border-[#5B3A6E]/60 bg-[#FAF6FC]'
                      : highest === 'attuned'
                        ? 'border-[#1E6B52]/60 bg-[#F4FAF7]'
                        : 'border-[#D8CEBC] bg-[#FFFDF8]';

                  return (
                    <div
                      key={biome.id}
                      ref={(el) => {
                        cardRefs.current[biome.id] = el;
                      }}
                      className={`relative flex flex-col justify-between gap-2.5 border p-3 transition [@media(max-height:480px)]:gap-1.5 [@media(max-height:480px)]:p-2 ${cardBorderClass} ${
                        isSelected
                          ? 'ring-2 ring-[#1E6B52] ring-offset-1 ring-offset-[#F8F3E8]'
                          : 'hover:border-[#8C5A14]'
                      }`}
                    >
                      {/* Card Top: Biome Tag + Radiant Ribbon + 3-Tier Medal Slots */}
                      <button
                        type="button"
                        data-hog-card="true"
                        data-hog-biome-id={biome.id}
                        aria-pressed={isSelected}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (selectedBiomeId !== biome.id) {
                            soundEngine.playClick();
                            setSelectedBiomeId(biome.id);
                          }
                        }}
                        onDoubleClick={() => launchBossDuel(biome.id)}
                        className="block w-full cursor-pointer space-y-2 text-left focus-visible:outline-2 focus-visible:outline-amber-400 focus-visible:outline-offset-2 [@media(max-height:480px)]:space-y-1"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-semibold ${
                                  isRadiantCleared ? 'text-[#8C5A14]' : 'text-[#1F1B16]'
                                }`}
                              >
                                <PixelUiIcon
                                  name={BIOME_ICON_MAP[biome.backdropStyle] ?? 'dungeon'}
                                  size={14}
                                  className="shrink-0"
                                />
                                <span>{biome.name}</span>
                              </span>
                              <span
                                className={`shrink-0 whitespace-nowrap border px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none ${
                                  biome.isSecret
                                    ? 'border-[#5B3A6E]/45 bg-[#F4EEF7] text-[#5B3A6E]'
                                    : 'border-[#D8CEBC] bg-[#F1EADC] text-[#5C5346]'
                                }`}
                              >
                                {biome.isSecret ? `隐藏·S${biome.stage}` : `S${biome.stage}`}
                              </span>
                              {isRadiantCleared && (
                                <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap border border-[#8C5A14] bg-[#8C5A14] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-[#FAF6EE]">
                                  <PixelUiIcon name="crown" size={10} className="shrink-0" />
                                  <span>辐辉</span>
                                </span>
                              )}
                            </div>

                            {repBoss && (
                              <div className="mt-1">
                                <div className="truncate text-xs font-semibold text-[#8C5A14]">
                                  {repBoss.name}
                                  {biome.bossPool.length > 1 && (
                                    <span className="ml-1 text-[11px] font-normal text-[#6B6052]">
                                      (共{biome.bossPool.length}王)
                                    </span>
                                  )}
                                </div>
                                <div className="truncate text-[11px] text-[#6B6052]">
                                  {repBoss.subtitle}
                                </div>
                              </div>
                            )}
                          </div>

                          {/* 3-Tier Statue Medals */}
                          <div className="flex shrink-0 items-center gap-1">
                            <span
                              title={rec?.attuned ? '普通勋章：已击破' : '普通勋章：任意配置通关解锁'}
                              className={`flex h-6 w-6 items-center justify-center border ${
                                rec?.attuned
                                  ? 'border-[#1E6B52] bg-[#EAF4EF] text-[#1E6B52]'
                                  : 'border-[#D8CEBC] bg-[#F1EADC] opacity-40 grayscale'
                              }`}
                            >
                              <PixelUiIcon name="shield" size={14} />
                            </span>
                            <span
                              title={
                                rec?.ascended
                                  ? '进阶勋章：已击破'
                                  : '进阶勋章：开启 ≥2 个束缚通关解锁'
                              }
                              className={`flex h-6 w-6 items-center justify-center border ${
                                rec?.ascended
                                  ? 'border-[#5B3A6E] bg-[#F4EEF7] text-[#5B3A6E]'
                                  : 'border-[#D8CEBC] bg-[#F1EADC] opacity-40 grayscale'
                              }`}
                            >
                              <PixelUiIcon name="star" size={14} />
                            </span>
                            <span
                              title={
                                rec?.radiant
                                  ? '辐辉无伤勋章：已击破'
                                  : '辐辉无伤勋章：开启「辐辉之锁 1 生命」无伤通关解锁'
                              }
                              className={`flex h-6 w-6 items-center justify-center border ${
                                rec?.radiant
                                  ? 'border-[#8C5A14] bg-[#F6E6C4] text-[#8C5A14]'
                                  : 'border-[#D8CEBC] bg-[#F1EADC] opacity-40 grayscale'
                              }`}
                            >
                              <PixelUiIcon name="sparkle" size={14} />
                            </span>
                          </div>
                        </div>

                        {/* Combat Badge + Best Clear Time Row */}
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="inline-flex items-center gap-1 border border-[#D8CEBC] bg-[#F1EADC] px-1.5 py-0.5 text-[11px] font-semibold text-[#1F1B16]">
                            <PixelUiIcon name="skull" size={12} />
                            <span>{aiScript.combatBadge}</span>
                          </span>

                          <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold tabular-nums">
                            <span
                              className={`flex items-center gap-1 ${
                                rec?.bestTimeMs !== null && rec?.bestTimeMs !== undefined
                                  ? 'text-[#1E6B52]'
                                  : 'text-[#6B6052]'
                              }`}
                              title="最佳单挑通关用时"
                            >
                              <PixelUiIcon name="clock" size={13} />
                              <span>{formatBestTime(rec?.bestTimeMs)}</span>
                            </span>
                            {rec && rec.attempts > 0 && (
                              <span className="text-[#6B6052]">
                                {rec.clears}胜/{rec.attempts}战
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Counterplay Guide Box */}
                        <div className="border border-[#DFD6C5] bg-[#F8F3E8] px-2.5 py-1.5 text-[11px] leading-relaxed text-[#1F1B16] [@media(max-height:480px)_and_(min-width:480px)]:line-clamp-1 [@media(max-height:480px)_and_(max-width:479px)]:line-clamp-2 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:text-[10px]">
                          <span className="mr-1 font-semibold text-[#8C5A14]">破招提示:</span>
                          <span>{tip}</span>
                        </div>

                        {/* Compact Boss Tactical Intel Strip */}
                        <div className="space-y-1 border border-[#DFD6C5] bg-[#F1EADC] px-2.5 py-1.5 text-[11px] [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:text-[10px]">
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <span className="inline-flex items-center gap-1 font-semibold text-[#1F1B16]">
                              <PixelUiIcon name="warning" size={11} />
                              <span>战术情报</span>
                            </span>
                            <div className="flex flex-wrap items-center gap-1">
                              <span
                                className={`border px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none tabular-nums ${DANGER_TIER_STYLE[intel.dangerTier]}`}
                              >
                                危险度 {intel.dangerTier}
                              </span>
                              <span className="border border-[#5B3A6E]/40 bg-[#F4EEF7] px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none tabular-nums text-[#5B3A6E]">
                                {intel.phaseCount}阶段
                              </span>
                              <span
                                className={`border px-1.5 py-0.5 text-[11px] font-semibold leading-none ${MOBILITY_STYLE[intel.mobilityLabel]}`}
                              >
                                {intel.mobilityLabel}
                              </span>
                            </div>
                          </div>
                          <div className="leading-snug text-[#B83B3B] [@media(max-height:480px)]:hidden">
                            <span className="mr-1 font-semibold">预警:</span>
                            <span>{intel.signatureWarning}</span>
                          </div>
                          <div className="flex items-center gap-1 leading-snug text-[#1E6B52] [@media(max-height:480px)]:hidden">
                            <span className="shrink-0 font-semibold">克制建议:</span>
                            <span className="truncate font-medium">{intel.recommendedCounter}</span>
                          </div>
                        </div>
                      </button>

                      {/* Challenge Action Button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedBiomeId(biome.id);
                          launchBossDuel(biome.id);
                        }}
                        className={`inline-flex w-full cursor-pointer items-center justify-center gap-1.5 border py-1.5 text-xs font-semibold transition [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:text-[11px] ${
                          bindingRules.isRadiant
                            ? 'border-[#B83B3B] bg-[#B83B3B] text-[#FAF6EE] hover:bg-[#992E2E]'
                            : isRadiantCleared
                              ? 'border-[#8C5A14] bg-[#8C5A14] text-[#FAF6EE] hover:bg-[#70470E]'
                              : 'border-[#1E6B52] bg-[#1E6B52] text-[#FAF6EE] hover:bg-[#175540]'
                        }`}
                      >
                        <PixelUiIcon name="sword" size={14} />
                        <span className="inline-flex items-center gap-1">
                          <span>
                            立即单挑
                            {isSelected && (
                              <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                                {' '}(Enter)
                              </span>
                            )}
                          </span>
                          {bindingRules.isRadiant ? (
                            <span className="inline-flex items-center gap-0.5">
                              <span>· 辐辉 1</span>
                              <PixelUiIcon name="heart" size={11} />
                            </span>
                          ) : bindingRules.count > 0 ? (
                            <span>· {bindingRules.count}锁</span>
                          ) : null}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
            </div>
          </div>

          {/* Compact Bottom Ergonomics Bar: Selected Boss + Keyboard Shortcuts + Quick Launch */}
          <div className="relative z-10 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-[#C7B79C] bg-[#E9DFCA] px-3 py-1.5 sm:px-4 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1">
            <div className="hidden min-w-0 items-center gap-2 text-[11px] font-medium text-[#5C5346] md:flex [@media(pointer:coarse)]:hidden">
              <PixelUiIcon name="keyboard" size={13} />
              <span className="truncate">
                ↑↓←→ 选王 · Enter / 双击开战 · Alt+Enter 全屏 · ESC 返回
              </span>
            </div>
            <div className="flex min-w-0 items-center gap-1.5 text-[11px] font-medium text-[#5C5346] md:hidden [@media(pointer:coarse)]:flex">
              <PixelUiIcon name="sword" size={13} />
              <span className="truncate">轻触雕像选王 · 点击立即单挑</span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {selectedBiome && (() => {
                const selIntel = getBossTacticalIntel(selectedBiome.backdropStyle);
                return (
                  <>
                    <span
                      title={`克制建议：${selIntel.recommendedCounter}`}
                      className={`hidden shrink-0 items-center gap-1 border px-2 py-1 font-mono text-[11px] font-semibold tabular-nums md:inline-flex ${DANGER_TIER_STYLE[selIntel.dangerTier]}`}
                    >
                      <span>危险度 {selIntel.dangerTier}</span>
                      <span className="opacity-65">·</span>
                      <span>{selIntel.phaseCount}阶段</span>
                      <span className="opacity-65">·</span>
                      <span>{selIntel.mobilityLabel}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => launchBossDuel(selectedBiome.id)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 border px-3 py-1 text-xs font-semibold transition ${
                        bindingRules.isRadiant
                          ? 'border-[#B83B3B] bg-[#B83B3B] text-[#FAF6EE] hover:bg-[#992E2E]'
                          : 'border-[#1E6B52] bg-[#1E6B52] text-[#FAF6EE] hover:bg-[#175540]'
                      }`}
                    >
                      <PixelUiIcon name="sword" size={12} />
                      <span>挑战 · {selectedBiome.name}</span>
                    </button>
                  </>
                );
              })()}
              <button
                type="button"
                onClick={handleClose}
                className="cursor-pointer border border-[#C8BEA9] bg-[#FFFDF8] px-3 py-1 text-xs font-semibold text-[#1F1B16] transition hover:border-[#8C5A14]"
              >
                返回
                <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> (ESC)</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
