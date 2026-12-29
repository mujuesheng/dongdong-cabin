import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { FARM_CROPS } from '../lib/townEconomy';
import {
  SPRINKLER_COST,
  computeCropAlmanacMetrics,
  formatDurationZh,
  getAllCropAlmanacMetrics,
  getCropBatchDurationMs,
  getFarmGrowthSummary,
  harvestAllMaturePlots,
  normalizeFarmCropId,
  plantAllEmptyPlots,
  waterAllFarmPlots,
  type CropAlmanacMetrics,
  type FarmSaveState,
} from '../lib/farmState';
import {
  GAMEPLAY_LOOP_CHANGED_EVENT,
  getFreshCropStock,
} from '../lib/townGameplayLoop';
import {
  getTownSeasonMeta,
  loadTownSeason,
  type TownSeason,
} from '../lib/townSeason';
import { soundEngine } from '../lib/sound';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

export interface FarmSeedBarProps {
  farmState: FarmSaveState;
  honeyCoins: number;
  currentSeason?: string;
  onSelectSeed: (cropId: string) => void;
  onBuySprinkler: () => void;
  onToggleAutoFarm: () => void;
  onFarmStateChange?: (nextState: FarmSaveState) => void;
}

interface FarmBatchToast {
  id: number;
  kind: 'harvest' | 'plant' | 'water' | 'warn';
  title: string;
  detail?: string;
}

const CROP_ICON_MAP: Readonly<Record<string, PixelUiIconName>> = {
  sweet_strawberry: 'summer',
  sunflower: 'sun',
  crunchy_carrot: 'spring',
  golden_pumpkin: 'autumn',
  moon_blueberry: 'star',
  rainbow_radish: 'sparkle',
};

function getCropIcon(cropId: string): PixelUiIconName {
  return CROP_ICON_MAP[cropId] ?? 'spring';
}

function formatCompactDuration(ms: number): string {
  return formatDurationZh(ms).replace('小时', '时').replace('不到 1 分钟', '<1分');
}

function getRoiTierBadgeClass(tier: CropAlmanacMetrics['roiTier']): string {
  switch (tier) {
    case '高回报':
      return 'border-[#b45309] bg-[#fef3c7] text-[#451a03]';
    case '速生优选':
      return 'border-[#0369a1] bg-[#e0f2fe] text-[#0c4a6e]';
    default:
      return 'border-[#4338ca] bg-[#e0e7ff] text-[#1e1b4b]';
  }
}

function resolveDisplayTownSeason(raw?: string): TownSeason {
  if (typeof raw === 'string') {
    const norm = raw.trim().toLowerCase();
    if (norm === 'summer' || norm.includes('夏')) return 'summer';
    if (norm === 'autumn' || norm === 'fall' || norm.includes('秋')) return 'autumn';
    if (norm === 'winter' || norm.includes('冬')) return 'winter';
    if (norm === 'spring' || norm.includes('春')) return 'spring';
  }
  return 'spring';
}

function isEmptyPlot(plot: FarmSaveState['plots'][number]): boolean {
  const raw = plot as { cropId?: string | null; stage?: number; empty?: boolean };
  return (
    Boolean(raw.empty) ||
    !raw.cropId ||
    (typeof raw.stage === 'number' && raw.stage < 0)
  );
}

function isMaturePlot(plot: FarmSaveState['plots'][number]): boolean {
  if (isEmptyPlot(plot)) return false;
  return plot.stage >= 2;
}

function isWaterablePlot(plot: FarmSaveState['plots'][number]): boolean {
  if (isEmptyPlot(plot)) return false;
  if (plot.stage >= 2) return false;
  const raw = plot as { watered?: boolean; manualBoostedStage?: number };
  if (typeof raw.watered === 'boolean') return !raw.watered;
  return raw.manualBoostedStage !== plot.stage;
}

function isVisibleDialogEl(el: Element): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if (!el.isConnected || el.hidden) return false;
  if (el.closest('[aria-hidden="true"], [hidden], [inert]')) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  return el.getClientRects().length > 0;
}

function getEffectiveDialogZ(el: HTMLElement): number {
  let cur: HTMLElement | null = el;
  let maxZ = 0;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const z = Number.parseInt(window.getComputedStyle(cur).zIndex, 10);
    if (Number.isFinite(z) && z > maxZ) maxZ = z;
    cur = cur.parentElement;
  }
  return maxZ;
}

function blurButtonOnMouseClick(e: React.MouseEvent<HTMLButtonElement>) {
  if (e.detail > 0) {
    e.currentTarget.blur();
  }
}

/**
 * Ultra-compact top-docked collapsible pixel seed bar + 1-click batch QoL strip for Pixel Farm.
 * Leaves the farm ground, crops, and signposts completely unobstructed while showcasing Farm -> Kitchen synergy!
 */
export function FarmSeedBar({
  farmState,
  honeyCoins,
  currentSeason,
  onSelectSeed,
  onBuySprinkler,
  onToggleAutoFarm,
  onFarmStateChange,
}: FarmSeedBarProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [seedPillHovered, setSeedPillHovered] = useState(false);
  const [hoveredSeedId, setHoveredSeedId] = useState<string | null>(null);
  const [townSeason, setTownSeason] = useState<TownSeason>(() => loadTownSeason());
  const [localFarmState, setLocalFarmState] = useState<FarmSaveState>(farmState);
  const [freshCropStock, setFreshCropStock] = useState<number>(() => getFreshCropStock());
  const [batchToast, setBatchToast] = useState<FarmBatchToast | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const toastTimerRef = useRef<number | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setLocalFarmState(farmState);
    setNowTick(Date.now());
  }, [farmState]);

  useEffect(() => {
    const syncFreshCrops = () => {
      setFreshCropStock(getFreshCropStock());
    };
    const syncSeason = (evt?: Event) => {
      const detail = (evt as CustomEvent<TownSeason> | undefined)?.detail;
      if (detail === 'spring' || detail === 'summer' || detail === 'autumn' || detail === 'winter') {
        setTownSeason(detail);
        return;
      }
      setTownSeason(loadTownSeason());
    };
    const onSlotChanged = () => {
      setFreshCropStock(getFreshCropStock());
      setTownSeason(loadTownSeason());
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      setBatchToast(null);
      setPickerOpen(false);
      setHoveredSeedId(null);
    };
    syncFreshCrops();
    syncSeason();
    window.addEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, syncFreshCrops);
    window.addEventListener('dongdong:season-changed', syncSeason);
    window.addEventListener('furrytown:save-slot-changed', onSlotChanged);
    window.addEventListener('storage', syncFreshCrops);
    window.addEventListener('storage', syncSeason);
    return () => {
      window.removeEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, syncFreshCrops);
      window.removeEventListener('dongdong:season-changed', syncSeason);
      window.removeEventListener('furrytown:save-slot-changed', onSlotChanged);
      window.removeEventListener('storage', syncFreshCrops);
      window.removeEventListener('storage', syncSeason);
    };
  }, []);

  useEffect(() => {
    if (!pickerOpen) {
      setHoveredSeedId(null);
      return;
    }
    const handleKeyDown = (evt: KeyboardEvent) => {
      if (
        evt.defaultPrevented ||
        evt.isComposing ||
        evt.keyCode === 229 ||
        evt.repeat ||
        (typeof document !== 'undefined' && Boolean(document.fullscreenElement))
      ) {
        return;
      }
      if (evt.key === 'Escape') {
        if (typeof document !== 'undefined') {
          const ownPopover = popoverRef.current;
          const ownZ = ownPopover ? getEffectiveDialogZ(ownPopover) : 20;
          const visibleDialogs = Array.from(
            document.querySelectorAll(
              '[role="dialog"], [role="alertdialog"], [aria-modal="true"], .px-modal'
            )
          ).filter(isVisibleDialogEl);
          const ownIdx = ownPopover ? visibleDialogs.indexOf(ownPopover) : -1;
          const hasHigherDialog = visibleDialogs.some((other, idx) => {
            if (ownPopover && (other === ownPopover || ownPopover.contains(other))) {
              return false;
            }
            const otherZ = getEffectiveDialogZ(other);
            return otherZ > ownZ || (otherZ === ownZ && (ownIdx < 0 || idx > ownIdx));
          });
          if (hasHigherDialog) {
            return;
          }
        }
        evt.preventDefault();
        evt.stopPropagation();
        setPickerOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [pickerOpen]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showBatchToast = useCallback(
    (kind: FarmBatchToast['kind'], title: string, detail?: string) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setBatchToast({ id: Date.now(), kind, title, detail });
      toastTimerRef.current = window.setTimeout(() => {
        setBatchToast(null);
      }, 4200);
    },
    []
  );

  const commitBatchState = useCallback(
    (nextState: FarmSaveState) => {
      setLocalFarmState(nextState);
      setNowTick(Date.now());
      setFreshCropStock(getFreshCropStock());
      if (onFarmStateChange) {
        onFarmStateChange(nextState);
      } else {
        onSelectSeed(normalizeFarmCropId(nextState.selectedSeedId));
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('dongdong:coins-changed'));
      }
    },
    [onFarmStateChange, onSelectSeed]
  );

  const selectedId = normalizeFarmCropId(localFarmState.selectedSeedId);
  const activeCrop = FARM_CROPS.find((c) => c.id === selectedId) ?? FARM_CROPS[0];
  const activeSeason = currentSeason ?? townSeason;
  const seasonMeta = getTownSeasonMeta(resolveDisplayTownSeason(activeSeason));
  const almanacById = useMemo(() => {
    const list = getAllCropAlmanacMetrics(activeSeason);
    return new Map<string, CropAlmanacMetrics>(list.map((item) => [item.cropId, item]));
  }, [activeSeason]);
  const selectedMetrics =
    almanacById.get(selectedId) ?? computeCropAlmanacMetrics(selectedId, activeSeason);
  const previewCropId = hoveredSeedId ?? selectedId;
  const previewCrop = FARM_CROPS.find((c) => c.id === previewCropId) ?? activeCrop;
  const previewMetrics =
    almanacById.get(previewCrop.id) ?? computeCropAlmanacMetrics(previewCrop.id, activeSeason);

  const getDisplayGrowMinutes = (cropId: string, baseGrowMinutes: number): number => {
    if (!localFarmState.hasSprinkler) return baseGrowMinutes;
    return Math.max(1, Math.round(getCropBatchDurationMs(cropId, true) / 60_000));
  };

  const selectedGrowMinutes = selectedMetrics
    ? getDisplayGrowMinutes(selectedMetrics.cropId, selectedMetrics.growMinutes)
    : Math.max(1, Math.round(getCropBatchDurationMs(activeCrop, localFarmState.hasSprinkler) / 60_000));
  const previewGrowMinutes = previewMetrics
    ? getDisplayGrowMinutes(previewMetrics.cropId, previewMetrics.growMinutes)
    : selectedGrowMinutes;
  const previewProfitPerHour = previewMetrics
    ? localFarmState.hasSprinkler
      ? (previewMetrics.netProfit * 60) / previewGrowMinutes
      : previewMetrics.profitPerHour
    : 0;

  const canAffordSprinkler = honeyCoins >= SPRINKLER_COST;
  const autoOn = Boolean(localFarmState.autoManaged);
  const growthSummary = getFarmGrowthSummary(localFarmState, nowTick);
  const readyCount = growthSummary.readyCount;
  const totalPlots = localFarmState.plots.length;

  useEffect(() => {
    if (readyCount > 0) return;
    const timer = window.setInterval(() => {
      setNowTick(Date.now());
    }, 30_000);
    return () => {
      window.clearInterval(timer);
    };
  }, [readyCount]);

  let matureCount = 0;
  let plantableCount = 0;
  let plantableNetCost = 0;
  let waterableCount = 0;
  const plantedCounts = new Map<string, number>();

  for (const plot of localFarmState.plots) {
    if (isEmptyPlot(plot)) {
      plantableCount += 1;
      plantableNetCost += activeCrop.seedCost;
      continue;
    }
    const cid = normalizeFarmCropId(plot.cropId);
    plantedCounts.set(cid, (plantedCounts.get(cid) ?? 0) + 1);
    if (isMaturePlot(plot)) {
      matureCount += 1;
    } else {
      if (plot.stage === 0 && cid !== selectedId) {
        const prevCrop = FARM_CROPS.find((c) => c.id === cid);
        const prevRefund = prevCrop
          ? Math.max(0, Math.min(prevCrop.seedCost, plot.paidSeedCost ?? 0))
          : 0;
        plantableCount += 1;
        plantableNetCost += activeCrop.seedCost - prevRefund;
      }
      if (isWaterablePlot(plot)) {
        waterableCount += 1;
      }
    }
  }

  const growthStatusLabel =
    matureCount > 0
      ? `${matureCount}/${totalPlots}块可收`
      : `${formatCompactDuration(growthSummary.earliestMatureMs)}后熟`;

  const handleHarvestAll = () => {
    const res = harvestAllMaturePlots(Date.now());
    commitBatchState(res.state);
    if (!res.ok || res.harvestedCount <= 0) {
      soundEngine.playClick();
      showBatchToast(
        'warn',
        '暂无成熟作物',
        res.message || '等待作物成熟，或点击「一键浇水」加速成长'
      );
      return;
    }
    soundEngine.playCoinPickup();
    if (res.starCount > 0 || res.freshCropsAdded > 0) {
      soundEngine.playMagicSparkle();
    }
    const detailParts: string[] = [];
    if (res.seedCostSpent > 0) {
      detailParts.push(`售 +${res.totalCoins} / 补种 -${res.seedCostSpent}`);
    }
    if (res.starCount > 0) {
      detailParts.push(`星级优品 ×${res.starCount} 加成`);
    }
    if (res.freshCropsAdded > 0) {
      detailParts.push(`+${res.freshCropsAdded} 鲜蔬入厨`);
    }
    const detail =
      detailParts.length > 0 ? detailParts.join(' · ') : res.message || undefined;
    showBatchToast(
      'harvest',
      res.seedCostSpent > 0
        ? `一键全收 ×${res.harvestedCount}（净 ${res.netCoins >= 0 ? '+' : ''}${res.netCoins} 蜜罐币）`
        : `一键全收 ×${res.harvestedCount}（+${res.totalCoins} 蜜罐币）`,
      detail
    );
  };

  const handlePlantAll = () => {
    const res = plantAllEmptyPlots(
      selectedId as Parameters<typeof plantAllEmptyPlots>[0],
      Date.now()
    );
    commitBatchState(res.state);
    if (!res.ok || res.plantedCount <= 0) {
      const coinShortage =
        (plantableCount > 0 && honeyCoins < activeCrop.seedCost) ||
        res.message.includes('不足') ||
        res.message.includes('币');
      if (coinShortage) {
        soundEngine.playHurt();
      } else {
        soundEngine.playClick();
      }
      showBatchToast(
        'warn',
        coinShortage ? '蜜罐币不足，无法补种' : '暂无可替换播种的田块',
        res.message ||
          (coinShortage
            ? `种植「${activeCrop.name}」每块需 ${activeCrop.seedCost} 蜜罐币`
            : '切换其他作物种子或收获成熟地块后即可一键全种')
      );
      return;
    }
    soundEngine.playShopBuy();
    showBatchToast(
      'plant',
      `一键全种「${activeCrop.name}」×${res.plantedCount}`,
      res.message || '全部空地已播下新苗'
    );
  };

  const handleWaterAll = () => {
    const res = waterAllFarmPlots(Date.now());
    commitBatchState(res.state);
    if (!res.ok || res.wateredCount <= 0) {
      soundEngine.playClick();
      showBatchToast(
        'warn',
        '暂无需浇水',
        res.message || '生长中的菜地本阶段已润泽完毕'
      );
      return;
    }
    soundEngine.playPlantWater();
    showBatchToast(
      'water',
      `一键浇水 ×${res.wateredCount} 块`,
      res.message || '清泉润泽菜田，成熟倒计时已集体提速'
    );
  };

  return (
    <>
      <div
        className={`pointer-events-none fixed top-[calc(max(0.45rem,var(--safe-top))+46px)] left-[max(0.5rem,var(--safe-left))] right-[calc(max(0.5rem,var(--safe-right))+42px)] ${
          pickerOpen ? 'z-30' : 'z-20'
        } flex flex-col items-center gap-1 md:left-1/2 md:right-auto md:w-max md:max-w-[calc(100%-16px)] md:-translate-x-1/2 md:top-[calc(max(0.75rem,var(--safe-top))+44px)] [@media(max-height:460px)]:top-[calc(max(0.45rem,var(--safe-top))+42px)] [@media(max-height:460px)]:gap-0.5 [@media(min-width:1180px)_and_(max-height:460px)]:top-[max(0.5rem,var(--safe-top))] [@media(min-width:1536px)_and_(min-height:860px)]:top-3`}
        aria-label="像素农场选种与一键耕作栏"
      >
      {/* Row 1: Compact Seed Picker + Live 鲜蔬入厨 Plate + Auto-Farm + Sprinkler */}
      <div className="px-hud-bar no-scrollbar pointer-events-auto max-w-full flex-nowrap overflow-x-auto max-sm:!gap-1 max-sm:!px-1.5">
        <button
          type="button"
          onClick={(e) => {
            blurButtonOnMouseClick(e);
            soundEngine.playClick();
            setPickerOpen((v) => !v);
          }}
          onMouseEnter={() => setSeedPillHovered(true)}
          onMouseLeave={() => setSeedPillHovered(false)}
          onFocus={() => setSeedPillHovered(true)}
          onBlur={() => setSeedPillHovered(false)}
          aria-expanded={pickerOpen}
          aria-controls="farm-seed-almanac-popover"
          data-active={pickerOpen}
          title={
            selectedMetrics
              ? `当前种子：${activeCrop.name}（${growthStatusLabel}）· 净利 +${selectedMetrics.netProfit} · 约 ${selectedGrowMinutes}分 · ${selectedMetrics.roiTier}${
                  selectedMetrics.seasonBonusLabel ? ` · ${selectedMetrics.seasonBonusLabel}` : ''
                } · 点击切换作物`
              : `当前种子：${activeCrop.name}（${growthStatusLabel}）· 点击切换作物`
          }
          className="px-btn shrink-0 whitespace-nowrap max-sm:!px-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f59e0b]"
        >
          <PixelUiIcon name={getCropIcon(activeCrop.id)} size={13} />
          <span>{activeCrop.name}</span>
          <span className="hidden font-mono text-[10px] tabular-nums opacity-85 sm:inline">
            · {growthStatusLabel}
          </span>
          {selectedMetrics?.seasonBonusLabel && (
            <span className="hidden border border-[#15803d] bg-[#dcfce7] px-1 py-[1px] text-[9px] leading-none font-black text-[#14532d] sm:inline-flex">
              当季加成
            </span>
          )}
          {pickerOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>

        <span
          title={`农场鲜蔬库存 ×${freshCropStock} · 去像素厨房制作农产菜谱免食材费且完美火候 +25%`}
          className={`px-plate inline-flex shrink-0 items-center gap-1 whitespace-nowrap max-sm:!px-1.5 ${
            freshCropStock > 0
              ? '!border-[#15803d] !bg-[#dcfce7] !text-[#14532d]'
              : ''
          }`}
        >
          <PixelUiIcon name="spring" size={12} />
          <span className="hidden font-black sm:inline">鲜蔬</span>
          <span className="font-mono font-black tabular-nums">×{freshCropStock}</span>
        </span>

        <button
          type="button"
          onClick={(e) => {
            blurButtonOnMouseClick(e);
            soundEngine.playClick();
            onToggleAutoFarm();
          }}
          data-active={autoOn}
          title={
            autoOn
              ? `全自动托管运行中（累计躺赚 +${localFarmState.autoEarnedCoins} 蜜罐币）· 点击暂停`
              : '开启全自动农场托管（自动浇水/收获/售卖/补种）'
          }
          className={`px-btn shrink-0 whitespace-nowrap max-sm:!px-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f59e0b] ${autoOn ? 'px-btn-accent' : ''}`}
        >
          <PixelUiIcon name={autoOn ? 'sparkle' : 'settings'} size={13} />
          <span>{autoOn ? '托管中' : '托管'}</span>
        </button>

        {localFarmState.hasSprinkler ? (
          <span
            title="自动洒水器已启用（生长速度 1.5×）"
            className="px-plate inline-flex shrink-0 items-center gap-1 whitespace-nowrap max-sm:!px-1.5"
          >
            <PixelUiIcon name="rain" size={13} />
            <span className="hidden font-mono sm:inline">1.5×</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              blurButtonOnMouseClick(e);
              soundEngine.playClick();
              onBuySprinkler();
            }}
            title={`购买自动洒水器（${SPRINKLER_COST} 蜜罐币，全田生长速度 1.5×）`}
            className={`px-btn shrink-0 whitespace-nowrap max-sm:!px-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f59e0b] ${canAffordSprinkler ? '' : 'opacity-65'}`}
          >
            <PixelUiIcon name="rain" size={13} />
            <span className="whitespace-nowrap">洒水</span>
            <span className="font-mono whitespace-nowrap tabular-nums">{SPRINKLER_COST}币</span>
          </button>
        )}
      </div>

      {/* Row 2: Ultra-Compact 1-Click Batch Farm QoL Strip */}
      <div className="px-hud-bar no-scrollbar pointer-events-auto max-w-full flex-nowrap overflow-x-auto !py-0.5 max-sm:!gap-1 max-sm:!px-1.5">
        <button
          type="button"
          onClick={(e) => {
            blurButtonOnMouseClick(e);
            handleHarvestAll();
          }}
          title={
            matureCount > 0
              ? `一键收获全部 ${matureCount} 块成熟作物（触发星级优品与鲜蔬入厨）`
              : '当前暂无成熟作物'
          }
          className={`px-btn shrink-0 whitespace-nowrap !px-2 !py-0.5 !text-[11px] max-sm:!gap-0.5 max-sm:!px-1.5 max-sm:!text-[10px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f59e0b] ${
            matureCount > 0 ? 'px-btn-accent' : 'opacity-65'
          }`}
        >
          <PixelUiIcon name="sparkle" size={12} />
          <span className="tabular-nums">一键全收({matureCount})</span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            blurButtonOnMouseClick(e);
            handlePlantAll();
          }}
          title={`用「${activeCrop.name}」（${activeCrop.seedCost} 币/块）一键替换新苗田块${
            plantableCount > 0
              ? plantableNetCost < 0
                ? `（退还旧苗差价 +${Math.abs(plantableNetCost)} 币）`
                : `（自动退还旧苗费 · 预计净消耗 ${plantableNetCost} 币）`
              : ''
          }`}
          className={`px-btn shrink-0 whitespace-nowrap !px-2 !py-0.5 !text-[11px] max-sm:!gap-0.5 max-sm:!px-1.5 max-sm:!text-[10px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f59e0b] ${
            plantableCount > 0 ? 'px-btn-accent' : 'opacity-65'
          }`}
        >
          <PixelUiIcon name={getCropIcon(activeCrop.id)} size={12} />
          <span className="tabular-nums">一键全种({plantableCount})</span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            blurButtonOnMouseClick(e);
            handleWaterAll();
          }}
          title={
            waterableCount > 0
              ? `一键浇灌 ${waterableCount} 块生长中的菜地，加快成熟`
              : '当前无待浇水的生长中地块'
          }
          className={`px-btn shrink-0 whitespace-nowrap !px-2 !py-0.5 !text-[11px] max-sm:!gap-0.5 max-sm:!px-1.5 max-sm:!text-[10px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f59e0b] ${
            waterableCount > 0
              ? '!border-[#0369a1] !bg-[#e0f2fe] !bg-none !text-[#0c4a6e]'
              : 'opacity-65'
          }`}
        >
          <PixelUiIcon name="rain" size={12} />
          <span className="tabular-nums">
            {waterableCount > 0 ? `一键浇水(${waterableCount})` : '一键浇水'}
          </span>
        </button>
      </div>

      {/* Non-shifting Hover/Focus Selected-Seed ROI Telemetry Pill (compact when popover closed) */}
      {!pickerOpen && seedPillHovered && selectedMetrics && !batchToast && (
        <div
          role="status"
          aria-live="polite"
          className="px-card pointer-events-none absolute top-full left-1/2 z-30 mt-1 flex max-w-[min(94vw,460px)] -translate-x-1/2 items-center gap-1.5 whitespace-nowrap !border-[#78350f] !bg-[#fef9ec] px-2.5 py-1 text-[10.5px] font-bold !text-[#2a170b] shadow-lg"
        >
          <PixelUiIcon name={getCropIcon(activeCrop.id)} size={12} />
          <span className="font-mono font-bold tabular-nums">
            净利 +{selectedMetrics.netProfit} · 约 {selectedGrowMinutes}分 ·
          </span>
          <span
            className={`border px-1 py-[1px] text-[9.5px] leading-none font-black ${getRoiTierBadgeClass(selectedMetrics.roiTier)}`}
          >
            {selectedMetrics.roiTier}
          </span>
          {selectedMetrics.seasonBonusLabel && (
            <span className="inline-flex items-center gap-0.5 border border-[#15803d] bg-[#dcfce7] px-1 py-[1px] text-[9.5px] leading-none font-black text-[#14532d]">
              <PixelUiIcon name={seasonMeta.iconId} size={10} />
              <span>当季加成</span>
            </span>
          )}
        </div>
      )}

      {/* Collapsible 3x2 Pixel Seed Bag & Crop Almanac Popover (opens downward, never blocks bottom!) */}
      {pickerOpen && (
        <div
          ref={popoverRef}
          id="farm-seed-almanac-popover"
          role="dialog"
          aria-modal="false"
          aria-label="种子袋"
          data-farm-seed-popover="true"
          data-outdoor-inline-dialog="farm-seed"
          data-no-fullscreen="true"
          className="px-modal pointer-events-auto mt-0.5 flex max-h-[calc(100dvh-180px)] w-[min(94vw,408px)] max-w-full flex-col overflow-hidden"
        >
          <div className="px-modal-head shrink-0 px-2.5 py-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-black">
              <PixelUiIcon name="spring" size={13} />
              <span className="tabular-nums">种子袋 · {growthStatusLabel}</span>
              <span className="inline-flex items-center gap-0.5 border border-current/30 bg-black/15 px-1 py-[1px] text-[9.5px] leading-none font-bold">
                <PixelUiIcon name={seasonMeta.iconId} size={10} />
                <span>{seasonMeta.shortLabel}季</span>
              </span>
            </span>
            <button
              type="button"
              onClick={(e) => {
                blurButtonOnMouseClick(e);
                setPickerOpen(false);
              }}
              className="px-close h-6 w-6 text-[10px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f59e0b]"
              aria-label="收起种子袋"
            >
              <X className="h-3 w-3" />
            </button>
          </div>

          {/* Live Hovered / Selected Seed ROI & Seasonal Almanac Telemetry Strip */}
          {previewMetrics && (
            <div
              className="flex shrink-0 flex-wrap items-center gap-x-1.5 gap-y-1 border-b-2 border-[#78350f]/40 bg-[#fef9ec] px-2.5 py-1 text-[10px] font-bold text-[#2a170b] [@media(max-height:460px)]:hidden"
              aria-live="polite"
            >
              <span className="inline-flex items-center gap-1 font-black">
                <PixelUiIcon name={getCropIcon(previewCrop.id)} size={12} />
                <span>{previewCrop.name}</span>
              </span>
              <span className="font-mono tabular-nums">
                净利 +{previewMetrics.netProfit} · 约 {previewGrowMinutes}分 ·
              </span>
              <span
                className={`border px-1 py-[1px] text-[9px] leading-none font-black ${getRoiTierBadgeClass(previewMetrics.roiTier)}`}
              >
                {previewMetrics.roiTier}
              </span>
              {previewMetrics.seasonBonusLabel && (
                <span
                  title={previewMetrics.seasonBonusLabel}
                  className="inline-flex items-center gap-0.5 border border-[#15803d] bg-[#dcfce7] px-1 py-[1px] text-[9px] leading-none font-black text-[#14532d]"
                >
                  <PixelUiIcon name={seasonMeta.iconId} size={9} />
                  <span>当季加成</span>
                </span>
              )}
              <span className="ml-auto font-mono text-[9.5px] font-bold text-[#78350f] tabular-nums">
                +{previewProfitPerHour.toFixed(1)}币/时
              </span>
            </div>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5 sm:p-2">
            <div className="grid grid-cols-2 auto-rows-max content-start gap-1.5">
              {FARM_CROPS.map((crop) => {
              const isSelected = selectedId === crop.id;
              const metrics =
                almanacById.get(crop.id) ?? computeCropAlmanacMetrics(crop.id, activeSeason);
              const profit = metrics ? metrics.netProfit : crop.sellCoins - crop.seedCost;
              const cropGrowMinutes = metrics
                ? getDisplayGrowMinutes(crop.id, metrics.growMinutes)
                : Math.max(1, Math.round(getCropBatchDurationMs(crop, localFarmState.hasSprinkler) / 60_000));
              const plantedCount = plantedCounts.get(crop.id) ?? 0;
              const canAfford = honeyCoins >= crop.seedCost;

              return (
                <button
                  key={crop.id}
                  type="button"
                  onClick={(e) => {
                    blurButtonOnMouseClick(e);
                    soundEngine.playClick();
                    onSelectSeed(crop.id);
                    setPickerOpen(false);
                  }}
                  onMouseEnter={() => setHoveredSeedId(crop.id)}
                  onMouseLeave={() => setHoveredSeedId((prev) => (prev === crop.id ? null : prev))}
                  onFocus={() => setHoveredSeedId(crop.id)}
                  onBlur={() => setHoveredSeedId((prev) => (prev === crop.id ? null : prev))}
                  data-active={isSelected}
                  title={
                    metrics
                      ? `${crop.name}：种子 ${metrics.seedCost} → 售价 ${metrics.baseSell}（净利 +${metrics.netProfit} · 约 ${cropGrowMinutes}分 · ${metrics.roiTier}${
                          metrics.seasonBonusLabel ? ` · ${metrics.seasonBonusLabel}` : ''
                        }）`
                      : crop.name
                  }
                  className={`px-btn h-auto min-h-0 flex-col items-start gap-1 px-1.5 py-1 sm:px-2 sm:py-1.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f59e0b] ${
                    isSelected ? 'px-btn-accent' : ''
                  } ${!canAfford && !isSelected ? 'opacity-75' : ''}`}
                >
                  <div className="flex w-full items-center justify-between gap-1 text-[11px] font-black">
                    <span className="inline-flex min-w-0 items-center gap-1 truncate">
                      <PixelUiIcon name={getCropIcon(crop.id)} size={13} />
                      <span className="truncate">{crop.name}</span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1">
                      {plantedCount > 0 && (
                        <span className="border border-current/35 bg-black/20 px-1 font-mono text-[9px] leading-tight tabular-nums">
                          ×{plantedCount}
                        </span>
                      )}
                      {isSelected && <PixelUiIcon name="check" size={11} />}
                    </span>
                  </div>
                  <div className="flex w-full items-center justify-between gap-1 font-mono text-[9.5px] font-bold tabular-nums opacity-95">
                    <span className="truncate">
                      <span className="hidden sm:inline">净利 </span>+{profit} ·{' '}
                      <span className="hidden sm:inline">约 </span>
                      {cropGrowMinutes}分
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-0.5 opacity-85">
                      <PixelUiIcon name="honey" size={10} />
                      <span>
                        {crop.seedCost}→{crop.sellCoins}
                      </span>
                    </span>
                  </div>
                  {metrics && (
                    <div className="flex w-full items-center gap-1">
                      <span
                        className={`border px-1 py-[1px] text-[9px] leading-none font-black ${getRoiTierBadgeClass(metrics.roiTier)}`}
                      >
                        {metrics.roiTier}
                      </span>
                      {metrics.seasonBonusLabel && (
                        <span
                          title={metrics.seasonBonusLabel}
                          className="inline-flex items-center gap-0.5 border border-[#15803d] bg-[#dcfce7] px-1 py-[1px] text-[9px] leading-none font-black text-[#14532d]"
                        >
                          <PixelUiIcon name={seasonMeta.iconId} size={9} />
                          <span>当季加成</span>
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
            </div>
          </div>
        </div>
      )}
      </div>

      {/* Crisp Dismissible Batch Feedback Toast (mounted outside transformed wrapper so fixed is viewport-relative) */}
      {batchToast && (
        <div
          key={batchToast.id}
          role="status"
          aria-live="polite"
          className={`px-card fixed bottom-[calc(7.25rem+var(--safe-bottom))] left-1/2 z-30 flex max-w-[min(94vw,430px)] -translate-x-1/2 items-start gap-1.5 px-2.5 py-1.5 text-[11px] shadow-lg sm:items-center sm:py-1 md:bottom-[max(1rem,var(--safe-bottom))] [@media(max-height:460px)]:bottom-[calc(3.5rem+var(--safe-bottom))] ${
            batchToast.kind === 'harvest'
              ? '!bg-[#fef3c7] !text-[#451a03]'
              : batchToast.kind === 'plant'
                ? '!bg-[#dcfce7] !text-[#14532d]'
                : batchToast.kind === 'water'
                  ? '!bg-[#e0f2fe] !text-[#0c4a6e]'
                  : '!bg-[#fee2e2] !text-[#7f1d1d]'
          }`}
        >
          <PixelUiIcon
            name={
              batchToast.kind === 'harvest'
                ? 'coin'
                : batchToast.kind === 'plant'
                  ? 'spring'
                  : batchToast.kind === 'water'
                    ? 'rain'
                    : 'warning'
            }
            size={13}
            className="mt-0.5 shrink-0 sm:mt-0"
          />
          <div className="min-w-0 leading-snug whitespace-normal break-words">
            <strong className="font-black">{batchToast.title}</strong>
            {batchToast.detail && (
              <span className="block font-bold opacity-90 sm:ml-1.5 sm:inline">{batchToast.detail}</span>
            )}
          </div>
          <button
            type="button"
            onClick={(e) => {
              blurButtonOnMouseClick(e);
              setBatchToast(null);
            }}
            aria-label="关闭提示"
            className="ml-0.5 shrink-0 border border-current/35 bg-white/45 px-1 text-[10px] font-black hover:bg-white/75 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#f59e0b]"
          >
            ×
          </button>
        </div>
      )}
    </>
  );
}

export default FarmSeedBar;
