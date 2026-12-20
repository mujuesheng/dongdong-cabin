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
  I: 'border-emerald-400/75 bg-emerald-950/85 text-emerald-200',
  II: 'border-sky-400/75 bg-sky-950/85 text-sky-200',
  III: 'border-orange-400/80 bg-orange-950/85 text-orange-200',
  IV: 'border-rose-400/90 bg-rose-950/90 text-rose-200',
};

const MOBILITY_STYLE: Record<BossMobilityLabel, string> = {
  稳固: 'border-slate-500/75 bg-slate-900/85 text-slate-200',
  灵动: 'border-teal-400/70 bg-teal-950/80 text-teal-200',
  狂袭: 'border-fuchsia-400/75 bg-fuchsia-950/80 text-fuchsia-200',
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
  const [selectedBiomeId, setSelectedBiomeId] = useState<string>(
    () => DUNGEON_BIOMES[0]?.id ?? ''
  );
  const [records, setRecords] = useState<Record<string, HallOfGodsBossRecord>>(() =>
    loadHallOfGodsRecords()
  );
  const [summary, setSummary] = useState<HallOfGodsSummary>(() => getHallOfGodsSummary());

  const modalRef = useRef<HTMLDivElement | null>(null);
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
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;

      if (e.key === 'Escape') {
        if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') return;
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
          cardRefs.current[nextBiome.id]?.scrollIntoView({
            block: 'nearest',
            behavior: 'smooth',
          });
        }
        return;
      }

      if (e.key === 'Enter' && !e.altKey && !e.ctrlKey && !e.metaKey) {
        const activeTag = document.activeElement?.tagName;
        if (activeTag === 'BUTTON' && !document.activeElement?.hasAttribute('data-hog-card')) {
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
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('storage', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);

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
        accentClass: 'border-amber-300 bg-amber-950/85 text-amber-100',
      },
      {
        id: 'uncleared',
        label: '未通关',
        count: uncleared,
        accentClass: 'border-rose-400 bg-rose-950/85 text-rose-100',
      },
      {
        id: 'ascended',
        label: '已晋升',
        count: ascended,
        accentClass: 'border-violet-300 bg-violet-950/85 text-violet-100',
      },
      {
        id: 'radiant',
        label: '辐辉无伤',
        count: radiant,
        accentClass: 'border-yellow-300 bg-amber-950/90 text-yellow-200',
      },
      {
        id: 'needRadiant',
        label: '待辐辉',
        count: needRadiant,
        accentClass: 'border-cyan-300 bg-cyan-950/85 text-cyan-100',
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
      aria-label="众神殿堂 24 Boss 雕像单挑"
      data-px-theme="dungeon"
      onClick={() => {
        if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') return;
        handleClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#07060d]/92 p-2 sm:p-3 [@media(max-height:660px)]:p-1.5"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="px-modal my-auto flex max-h-[96dvh] w-full max-w-6xl flex-col outline-none"
      >
        {/* Strictly Single-Line Stone Header (zero <p> subtitle; auto-injected fullscreen btn sits before .px-close) */}
        <div className="px-modal-head flex-nowrap gap-2 px-3.5 py-2 sm:px-4">
          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] shadow-[inset_0_0_0_1px_var(--px-accent)]">
              <PixelUiIcon name="crown" size={16} />
            </div>
            <h1 className="truncate text-sm font-black tracking-wide text-[var(--px-head-fg)] sm:text-base">
              众神殿堂 · 24王雕像
            </h1>
            <span className="px-plate hidden shrink-0 !py-0.5 text-[10px] md:inline-flex">
              单挑试炼
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span
              title={`总勋章进度：${totalMedals}/${totalMaxMedals}（${overallPct}%）`}
              className={`px-plate hidden items-center gap-1 !py-0.5 font-mono text-[11px] font-black tabular-nums sm:inline-flex ${
                isAllRadiant ? 'border-yellow-300 text-yellow-200' : 'text-amber-200'
              }`}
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

        {/* Sleek Hall of Gods Conquest Progress Overview Strip */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--px-ink)] bg-[#191125] px-3 py-1.5 sm:px-4 [[data-px-fullscreen=true]_&]:px-6 [[data-px-fullscreen=true]_&]:py-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {/* Attuned Tier Progress */}
            <div className="flex items-center gap-1.5">
              <PixelUiIcon name="shield" size={13} />
              <span className="text-[11px] font-black text-amber-200">
                普通{' '}
                <span className="font-mono tabular-nums">
                  {summary.attunedCount}/{summary.total}
                </span>
              </span>
              <div className="h-2 w-14 overflow-hidden border border-[var(--px-ink)] bg-[#0c0814] sm:w-16">
                <div
                  style={{ width: `${attunedPct}%` }}
                  className="h-full bg-amber-400 shadow-[inset_0_1px_0_#fef08a] transition-all"
                />
              </div>
              <span className="font-mono text-[10px] font-bold tabular-nums text-amber-300/85">
                {attunedPct}%
              </span>
            </div>

            {/* Ascended Tier Progress */}
            <div className="flex items-center gap-1.5">
              <PixelUiIcon name="star" size={13} />
              <span className="text-[11px] font-black text-violet-200">
                进阶{' '}
                <span className="font-mono tabular-nums">
                  {summary.ascendedCount}/{summary.total}
                </span>
              </span>
              <div className="h-2 w-14 overflow-hidden border border-[var(--px-ink)] bg-[#0c0814] sm:w-16">
                <div
                  style={{ width: `${ascendedPct}%` }}
                  className="h-full bg-violet-400 shadow-[inset_0_1px_0_#e9d5ff] transition-all"
                />
              </div>
              <span className="font-mono text-[10px] font-bold tabular-nums text-violet-300/85">
                {ascendedPct}%
              </span>
            </div>

            {/* Radiant Tier Progress */}
            <div className="flex items-center gap-1.5">
              <PixelUiIcon name="sparkle" size={13} />
              <span className="text-[11px] font-black text-yellow-200">
                辐辉{' '}
                <span className="font-mono tabular-nums">
                  {summary.radiantCount}/{summary.total}
                </span>
              </span>
              <div className="h-2 w-14 overflow-hidden border border-[var(--px-ink)] bg-[#0c0814] sm:w-16">
                <div
                  style={{ width: `${radiantPct}%` }}
                  className="h-full bg-yellow-300 shadow-[inset_0_1px_0_#fef9c3] transition-all"
                />
              </div>
              <span className="font-mono text-[10px] font-bold tabular-nums text-yellow-200/90">
                {radiantPct}%
              </span>
            </div>
          </div>

          <div
            style={
              isAllRadiant
                ? {
                    borderColor: '#facc15',
                    boxShadow: 'inset 0 0 0 1px #fde047',
                  }
                : undefined
            }
            className={`inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-[10px] font-black tabular-nums ${
              isAllRadiant
                ? 'bg-amber-950/90 text-yellow-200'
                : 'border-[var(--px-ink)] bg-[#110b1c] text-slate-200'
            }`}
          >
            <PixelUiIcon name={isAllRadiant ? 'crown' : 'trophy'} size={12} />
            <span>
              {isAllRadiant
                ? '全24王辐辉圆满 · 100%'
                : `总勋章 ${totalMedals}/${totalMaxMedals} (${overallPct}%)`}
            </span>
          </div>
        </div>

        {/* Sticky Control Strip: Class Pills + Quick Radiant + 6-Binding Strip + Stage & Medal Filters */}
        <div className="shrink-0 space-y-1.5 border-b-2 border-[var(--px-ink)] bg-[#140e1d] px-3 py-1.5 sm:px-4 sm:py-2 [[data-px-fullscreen=true]_&]:space-y-2 [[data-px-fullscreen=true]_&]:px-6 [[data-px-fullscreen=true]_&]:py-2.5">
          {/* Row 1: Class Selector Pills + Quick Radiant Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-0.5 text-[10px] font-black tracking-wide text-[var(--px-muted)]">
                职业:
              </span>
              {FURRY_CLASSES.map((cls) => {
                const active = selectedClass === cls.id;
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setSelectedClass(cls.id);
                    }}
                    style={
                      active
                        ? {
                            borderColor: cls.badgeColor,
                            backgroundColor: `${cls.badgeColor}28`,
                            boxShadow: `inset 0 0 0 1px ${cls.badgeColor}`,
                          }
                        : undefined
                    }
                    className={`flex items-center gap-1 border-2 px-2 py-0.5 text-[11px] font-black transition-all ${
                      active
                        ? 'text-white'
                        : 'border-[var(--px-ink)] bg-[#1b1426] text-slate-300 opacity-85 hover:opacity-100'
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
                    style={
                      isActive
                        ? {
                            borderColor: preset.accentHex,
                            backgroundColor: `${preset.accentHex}29`,
                            color: preset.isRadiantPreset ? '#fef08a' : '#ffffff',
                            boxShadow: `inset 0 0 0 1px ${preset.accentHex}, 0 0 8px ${preset.accentHex}44`,
                          }
                        : undefined
                    }
                    className={`inline-flex items-center gap-1 rounded-[2px] border px-2 py-0.5 text-[10px] font-black transition-all ${
                      isActive
                        ? 'brightness-110'
                        : preset.isRadiantPreset
                          ? 'border-yellow-400/60 bg-rose-950/75 text-yellow-200/90 hover:border-yellow-300 hover:brightness-125'
                          : 'border-[var(--px-ink)] bg-[#1e152c] text-slate-300 hover:border-amber-400/70 hover:text-amber-100'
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
                className={`rounded-[2px] border px-2 py-0.5 text-[10px] font-bold transition-all ${
                  bindingRules.count > 0
                    ? 'border-slate-500/80 bg-slate-900/90 text-slate-200 hover:border-slate-300 hover:text-white'
                    : 'cursor-not-allowed border-slate-700/60 bg-slate-950/60 text-slate-500'
                }`}
              >
                清空束缚
              </button>
            </div>
          </div>

          {/* Row 2: Compact 6-Binding Toggle Strip */}
          <div className="flex flex-wrap items-center gap-1">
            <span className="inline-flex items-center gap-1 text-[10px] font-black text-amber-200/90">
              <PixelUiIcon name="lock" size={12} />
              <span>束缚({bindingRules.count}):</span>
            </span>
            {DUNGEON_BINDINGS.map((b) => {
              const active = selectedBindings.includes(b.id);
              return (
                <button
                  key={b.id}
                  type="button"
                  title={`${b.name}（+${b.rewardBonusPct}% 蜜罐币）：${b.detail}`}
                  onClick={() => {
                    soundEngine.playClick();
                    updateBindings(toggleDungeonBinding(selectedBindings, b.id));
                  }}
                  style={
                    active
                      ? {
                          borderColor: b.accentHex,
                          backgroundColor: `${b.accentHex}24`,
                          boxShadow: `inset 0 0 0 1px ${b.accentHex}`,
                        }
                      : undefined
                  }
                  className={`flex items-center gap-1 border px-1.5 py-0.5 text-[10px] font-black transition-all ${
                    active
                      ? 'text-white'
                      : 'border-[var(--px-ink)] bg-[#1d152a] text-slate-300 opacity-80 hover:opacity-100'
                  }`}
                >
                  <PixelUiIcon name={BINDING_ICON_MAP[b.id]} size={11} />
                  <span>{b.name}</span>
                  <span className="font-mono text-[9px] opacity-80">({b.shortName})</span>
                </button>
              );
            })}
            {bindingRules.count > 0 && (
              <span className="ml-auto border border-amber-400/50 bg-amber-950/70 px-1.5 py-0.5 font-mono text-[10px] font-black text-amber-200">
                蜜罐币 ×{bindingRules.honeyMult.toFixed(2)}
                {bindingRules.isRadiant
                  ? ' · 辐辉认证'
                  : bindingRules.count >= 2
                    ? ' · 进阶认证'
                    : ' · 普通认证'}
              </span>
            )}
          </div>

          {/* Row 3: Stage Filter Tabs (Left) + Compact Medal Filter Pills (Right) */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
            <div className="no-scrollbar flex items-center gap-1 overflow-x-auto">
              {stageTabs.map((tab) => {
                const active = stageFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setStageFilter(tab.id);
                    }}
                    className={`shrink-0 border-2 px-2 py-0.5 text-[10px] font-black transition-all ${
                      active
                        ? 'border-amber-300 bg-amber-950/85 text-amber-100 shadow-[0_2px_0_#09080f]'
                        : 'border-[var(--px-ink)] bg-[#1c1528] text-slate-300 hover:text-white'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="ml-1 font-mono text-[9px] opacity-75">({tab.count})</span>
                  </button>
                );
              })}
            </div>

            {/* Compact Conquest / Medal Filter Pills for Radiant Hunters */}
            <div className="no-scrollbar flex items-center gap-1 overflow-x-auto">
              <span className="text-[10px] font-black text-[var(--px-muted)]">筛选:</span>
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
                    className={`shrink-0 border-2 px-2 py-0.5 text-[10px] font-black transition-all ${
                      active
                        ? `${pill.accentClass} shadow-[0_2px_0_#09080f]`
                        : 'border-[var(--px-ink)] bg-[#1b1426] text-slate-300 hover:text-white'
                    }`}
                  >
                    <span>{pill.label}</span>
                    <span className="ml-1 font-mono text-[9px] opacity-80">{pill.count}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Scrollable 24 Boss Statue Cards Grid */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2.5 sm:p-3.5 [[data-px-fullscreen=true]_&]:p-5">
          {filteredBiomes.length === 0 ? (
            <div className="px-card mx-auto my-8 flex max-w-md flex-col items-center gap-2.5 p-6 text-center">
              <PixelUiIcon name="crown" size={28} />
              <div className="text-sm font-black text-[var(--px-head-fg)]">
                当前筛选条件下暂无雕像
              </div>
              <div className="text-xs font-bold text-[var(--px-muted)]">
                该生态层没有符合当前勋章条件的 Boss，可以切换筛选查看其他王座。
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setStageFilter('all');
                  setMedalFilter('all');
                }}
                className="px-btn px-btn-accent mt-1 text-xs"
              >
                显示全部 24 王
              </button>
            </div>
          ) : (
            <div
              ref={gridRef}
              className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 [[data-px-fullscreen=true]_&]:gap-3 [[data-px-fullscreen=true]_&]:xl:grid-cols-4 [[data-px-fullscreen=true]_&]:2xl:grid-cols-5"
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

                // Crisp stepped pixel border hierarchy: Radiant (stepped gold) > Ascended (stepped violet) > Attuned (amber)
                const medalFrameStyle = isRadiantCleared
                  ? {
                      borderColor: '#facc15',
                      backgroundColor: '#241a10',
                      boxShadow: isSelected
                        ? 'inset 0 0 0 2px #92400e, inset 0 0 0 4px #fde047, 0 0 0 2px #fef08a, 3px 3px 0 0 #09080f'
                        : 'inset 0 0 0 2px #92400e, inset 0 0 0 4px #fde047, 3px 3px 0 0 #09080f',
                    }
                  : highest === 'ascended'
                    ? {
                        borderColor: '#c084fc',
                        boxShadow: isSelected
                          ? 'inset 0 0 0 2px #581c87, inset 0 0 0 3px #d8b4fe, 0 0 0 2px #f5d0fe, 3px 3px 0 0 #09080f'
                          : 'inset 0 0 0 2px #581c87, inset 0 0 0 3px #c084fc, 3px 3px 0 0 #09080f',
                      }
                    : highest === 'attuned'
                      ? {
                          borderColor: '#f59e0b',
                          boxShadow: isSelected
                            ? 'inset 0 0 0 1px #fcd34d, 0 0 0 2px #fde68a, 3px 3px 0 0 #09080f'
                            : 'inset 0 0 0 1px #d97706, 3px 3px 0 0 #09080f',
                        }
                      : isSelected
                        ? {
                            borderColor: '#e2e8f0',
                            boxShadow: 'inset 0 0 0 1px #94a3b8, 0 0 0 2px #cbd5e1, 3px 3px 0 0 #09080f',
                          }
                        : undefined;

                return (
                  <div
                    key={biome.id}
                    ref={(el) => {
                      cardRefs.current[biome.id] = el;
                    }}
                    data-hog-card="true"
                    onClick={() => {
                      if (selectedBiomeId !== biome.id) {
                        soundEngine.playClick();
                        setSelectedBiomeId(biome.id);
                      }
                    }}
                    onDoubleClick={() => launchBossDuel(biome.id)}
                    style={medalFrameStyle}
                    className="px-card relative flex cursor-pointer flex-col justify-between gap-2 p-2.5 transition-all hover:brightness-105 sm:p-3"
                  >
                    {/* Card Top: Biome Tag + Radiant Gold Ribbon + 3-Tier Medal Slots */}
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1">
                            <span
                              className={`inline-flex items-center gap-1 text-sm font-black ${
                                isRadiantCleared ? 'text-yellow-200' : 'text-[var(--px-head-fg)]'
                              }`}
                            >
                              <PixelUiIcon
                                name={BIOME_ICON_MAP[biome.backdropStyle] ?? 'dungeon'}
                                size={14}
                              />
                              <span>{biome.name}</span>
                            </span>
                            <span
                              className={`border px-1 py-0.5 font-mono text-[9px] font-black ${
                                biome.isSecret
                                  ? 'border-yellow-300/70 bg-amber-950/85 text-yellow-200'
                                  : 'border-slate-600/80 bg-slate-900/80 text-slate-300'
                              }`}
                            >
                              {biome.isSecret ? `隐藏·S${biome.stage}` : `S${biome.stage}`}
                            </span>
                            {isRadiantCleared && (
                              <span className="inline-flex items-center gap-0.5 border border-yellow-300 bg-amber-900/90 px-1 py-0.5 text-[9px] font-black text-yellow-100">
                                <PixelUiIcon name="crown" size={10} />
                                <span>辐辉</span>
                              </span>
                            )}
                          </div>

                          {repBoss && (
                            <div className="mt-1">
                              <div className="truncate text-xs font-black text-amber-200">
                                {repBoss.name}
                                {biome.bossPool.length > 1 && (
                                  <span className="ml-1 text-[10px] font-normal text-[var(--px-muted)]">
                                    (共{biome.bossPool.length}王)
                                  </span>
                                )}
                              </div>
                              <div className="truncate text-[10px] font-bold text-[var(--px-muted)]">
                                {repBoss.subtitle}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* 3-Tier Statue Medals (Amber / Violet / Stepped Gold) */}
                        <div className="flex shrink-0 items-center gap-1">
                          <span
                            title={rec?.attuned ? '普通勋章：已击破' : '普通勋章：任意配置通关解锁'}
                            className={`flex h-6 w-6 items-center justify-center border text-xs ${
                              rec?.attuned
                                ? 'border-amber-300 bg-amber-500/25 text-amber-200 shadow-[inset_0_0_0_1px_#f59e0b]'
                                : 'border-slate-700 bg-slate-950/80 opacity-30 grayscale'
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
                            className={`flex h-6 w-6 items-center justify-center border text-xs ${
                              rec?.ascended
                                ? 'border-violet-300 bg-violet-500/30 text-violet-200 shadow-[inset_0_0_0_1px_#c084fc]'
                                : 'border-slate-700 bg-slate-950/80 opacity-30 grayscale'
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
                            className={`flex h-6 w-6 items-center justify-center border text-xs ${
                              rec?.radiant
                                ? 'border-yellow-300 bg-amber-500/35 text-yellow-100 shadow-[inset_0_0_0_1px_#fde047]'
                                : 'border-slate-700 bg-slate-950/80 opacity-30 grayscale'
                            }`}
                          >
                            <PixelUiIcon name="sparkle" size={14} />
                          </span>
                        </div>
                      </div>

                      {/* Combat Badge + Best Clear Time Row */}
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span
                          style={{
                            borderColor: `${biome.palette.midAccent}99`,
                            backgroundColor: `${biome.palette.skyMid}`,
                          }}
                          className="inline-flex items-center gap-1 border px-1.5 py-0.5 text-[10px] font-black text-white"
                        >
                          <PixelUiIcon name="skull" size={12} />
                          <span>{aiScript.combatBadge}</span>
                        </span>

                        <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold tabular-nums">
                          <span
                            className={`flex items-center gap-1 ${
                              rec?.bestTimeMs !== null && rec?.bestTimeMs !== undefined
                                ? 'text-emerald-300'
                                : 'text-[var(--px-muted)]'
                            }`}
                            title="最佳单挑通关用时"
                          >
                            <PixelUiIcon name="clock" size={13} />
                            <span>{formatBestTime(rec?.bestTimeMs)}</span>
                          </span>
                          {rec && rec.attempts > 0 && (
                            <span className="text-[var(--px-muted)]">
                              {rec.clears}胜/{rec.attempts}战
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Counterplay Guide Box */}
                      <div className="border border-[var(--px-ink)] bg-[#100b18]/90 px-2 py-1.5 text-[11px] leading-snug text-slate-200">
                        <span className="mr-1 font-black text-amber-300">破招提示:</span>
                        <span>{tip}</span>
                      </div>

                      {/* Compact Boss Tactical Intel Strip */}
                      <div className="space-y-1 border border-[var(--px-ink)] bg-[#140d20]/95 px-2 py-1.5 text-[10px]">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="inline-flex items-center gap-1 font-black tracking-wide text-slate-200">
                            <PixelUiIcon name="warning" size={11} />
                            <span>战术情报</span>
                          </span>
                          <div className="flex flex-wrap items-center gap-1">
                            <span
                              className={`border px-1.5 py-0.5 font-mono text-[9px] font-black tabular-nums ${DANGER_TIER_STYLE[intel.dangerTier]}`}
                            >
                              危险度 {intel.dangerTier}
                            </span>
                            <span className="border border-violet-400/65 bg-violet-950/80 px-1.5 py-0.5 font-mono text-[9px] font-black tabular-nums text-violet-200">
                              {intel.phaseCount}阶段
                            </span>
                            <span
                              className={`border px-1.5 py-0.5 text-[9px] font-black ${MOBILITY_STYLE[intel.mobilityLabel]}`}
                            >
                              {intel.mobilityLabel}
                            </span>
                          </div>
                        </div>
                        <div className="leading-snug text-rose-200/95">
                          <span className="mr-1 font-black text-rose-300">预警:</span>
                          <span>{intel.signatureWarning}</span>
                        </div>
                        <div className="flex items-center gap-1 leading-snug text-cyan-200">
                          <span className="shrink-0 font-black text-cyan-300">克制建议:</span>
                          <span className="truncate font-bold">{intel.recommendedCounter}</span>
                        </div>
                      </div>
                    </div>

                    {/* Challenge Action Button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedBiomeId(biome.id);
                        launchBossDuel(biome.id);
                      }}
                      className={`px-btn w-full justify-center py-1.5 text-xs font-black ${
                        bindingRules.isRadiant
                          ? '!border-yellow-300 !bg-amber-950/90 !text-yellow-100'
                          : isRadiantCleared
                            ? '!border-yellow-400/90 !bg-amber-900/75 !text-yellow-100'
                            : 'px-btn-accent'
                      }`}
                    >
                      <PixelUiIcon name="sword" size={14} />
                      <span className="inline-flex items-center gap-1">
                        <span>{isSelected ? '立即单挑 (Enter)' : '立即单挑'}</span>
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

        {/* Compact Bottom Ergonomics Bar: Selected Boss + Keyboard Shortcuts + Quick Launch */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-t-2 border-[var(--px-ink)] bg-[#140e1d] px-3 py-1.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2 text-[10px] font-bold text-slate-300">
            <PixelUiIcon name="keyboard" size={13} />
            <span className="truncate">
              ↑↓←→ 选王 · Enter / 双击开战 · Alt+Enter 全屏 · ESC 返回
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {selectedBiome && (() => {
              const selIntel = getBossTacticalIntel(selectedBiome.backdropStyle);
              return (
                <>
                  <span
                    title={`克制建议：${selIntel.recommendedCounter}`}
                    className={`hidden shrink-0 items-center gap-1 border px-1.5 py-0.5 font-mono text-[10px] font-black tabular-nums md:inline-flex ${DANGER_TIER_STYLE[selIntel.dangerTier]}`}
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
                    className={`px-btn !px-2.5 !py-1 text-[11px] font-black ${
                      bindingRules.isRadiant
                        ? '!border-yellow-300 !bg-amber-950/90 !text-yellow-200'
                        : 'px-btn-accent'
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
              className="px-btn !px-2.5 !py-1 text-[11px]"
            >
              返回 (ESC)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
