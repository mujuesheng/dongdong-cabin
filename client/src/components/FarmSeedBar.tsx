import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { FARM_CROPS } from '../lib/townEconomy';
import {
  SPRINKLER_COST,
  formatDurationZh,
  getCropBatchDurationMs,
  getFarmGrowthSummary,
  harvestAllMaturePlots,
  normalizeFarmCropId,
  plantAllEmptyPlots,
  waterAllFarmPlots,
  type FarmSaveState,
} from '../lib/farmState';
import {
  GAMEPLAY_LOOP_CHANGED_EVENT,
  getFreshCropStock,
} from '../lib/townGameplayLoop';
import { soundEngine } from '../lib/sound';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

export interface FarmSeedBarProps {
  farmState: FarmSaveState;
  honeyCoins: number;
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

/**
 * Ultra-compact top-docked collapsible pixel seed bar + 1-click batch QoL strip for Pixel Farm.
 * Leaves the farm ground, crops, and signposts completely unobstructed while showcasing Farm -> Kitchen synergy!
 */
export function FarmSeedBar({
  farmState,
  honeyCoins,
  onSelectSeed,
  onBuySprinkler,
  onToggleAutoFarm,
  onFarmStateChange,
}: FarmSeedBarProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [localFarmState, setLocalFarmState] = useState<FarmSaveState>(farmState);
  const [freshCropStock, setFreshCropStock] = useState<number>(() => getFreshCropStock());
  const [batchToast, setBatchToast] = useState<FarmBatchToast | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setLocalFarmState(farmState);
  }, [farmState]);

  useEffect(() => {
    const syncFreshCrops = () => {
      setFreshCropStock(getFreshCropStock());
    };
    syncFreshCrops();
    window.addEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, syncFreshCrops);
    window.addEventListener('storage', syncFreshCrops);
    return () => {
      window.removeEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, syncFreshCrops);
      window.removeEventListener('storage', syncFreshCrops);
    };
  }, []);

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
  const canAffordSprinkler = honeyCoins >= SPRINKLER_COST;
  const autoOn = Boolean(localFarmState.autoManaged);
  const growthSummary = getFarmGrowthSummary(localFarmState);
  const totalPlots = localFarmState.plots.length;

  let matureCount = 0;
  let plantableCount = 0;
  let waterableCount = 0;
  const plantedCounts = new Map<string, number>();

  for (const plot of localFarmState.plots) {
    if (isEmptyPlot(plot)) {
      plantableCount += 1;
      continue;
    }
    const cid = normalizeFarmCropId(plot.cropId);
    plantedCounts.set(cid, (plantedCounts.get(cid) ?? 0) + 1);
    if (isMaturePlot(plot)) {
      matureCount += 1;
    } else {
      if (plot.stage === 0 && cid !== selectedId) {
        plantableCount += 1;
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
      `一键全收 ×${res.harvestedCount}（+${res.totalCoins} 蜜罐币）`,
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
      res.totalCost > 0
        ? `消耗 ${res.totalCost} 蜜罐币 · ${res.message || '全部空地已播下新苗'}`
        : res.message || '已免费播下新苗'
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
    <div
      className="fixed top-[calc(max(0.45rem,env(safe-area-inset-top))+42px)] left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-1 md:top-3 [@media(max-height:460px)]:top-2"
      aria-label="像素农场选种与一键耕作栏"
    >
      {/* Row 1: Compact Seed Picker + Live 鲜蔬入厨 Plate + Auto-Farm + Sprinkler */}
      <div className="px-hud-bar">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setPickerOpen((v) => !v);
          }}
          data-active={pickerOpen}
          title={`当前种子：${activeCrop.name}（${growthStatusLabel}）· 点击切换作物`}
          className="px-btn"
        >
          <PixelUiIcon name={getCropIcon(activeCrop.id)} size={13} />
          <span>{activeCrop.name}</span>
          <span className="hidden font-mono text-[10px] opacity-85 sm:inline">
            · {growthStatusLabel}
          </span>
          {pickerOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>

        <span
          title={`农场鲜蔬库存 ×${freshCropStock} · 去像素厨房制作农产菜谱免食材费且完美火候 +25%`}
          className={`px-plate inline-flex items-center gap-1 ${
            freshCropStock > 0
              ? '!border-[#15803d] !bg-[#dcfce7] !text-[#14532d]'
              : ''
          }`}
        >
          <PixelUiIcon name="spring" size={12} />
          <span className="font-black">鲜蔬</span>
          <span className="font-mono font-black tabular-nums">×{freshCropStock}</span>
        </span>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onToggleAutoFarm();
          }}
          data-active={autoOn}
          title={
            autoOn
              ? `全自动托管运行中（累计躺赚 +${localFarmState.autoEarnedCoins} 蜜罐币）· 点击暂停`
              : '开启全自动农场托管（自动浇水/收获/售卖/补种）'
          }
          className={`px-btn ${autoOn ? 'px-btn-accent' : ''}`}
        >
          <PixelUiIcon name={autoOn ? 'sparkle' : 'settings'} size={13} />
          <span>{autoOn ? '托管中' : '托管'}</span>
        </button>

        {localFarmState.hasSprinkler ? (
          <span
            title="自动洒水器已启用（生长速度 1.5×）"
            className="px-plate inline-flex items-center gap-1"
          >
            <PixelUiIcon name="rain" size={13} />
            <span className="hidden font-mono sm:inline">1.5×</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onBuySprinkler();
            }}
            title={`购买自动洒水器（${SPRINKLER_COST} 蜜罐币，1.5× 加速）`}
            className={`px-btn ${canAffordSprinkler ? '' : 'opacity-65'}`}
          >
            <PixelUiIcon name="rain" size={13} />
            <PixelUiIcon name="honey" size={12} />
            <span className="font-mono">{SPRINKLER_COST}</span>
          </button>
        )}
      </div>

      {/* Row 2: Ultra-Compact 1-Click Batch Farm QoL Strip */}
      <div className="px-hud-bar !py-0.5">
        <button
          type="button"
          onClick={handleHarvestAll}
          title={
            matureCount > 0
              ? `一键收获全部 ${matureCount} 块成熟作物（触发星级优品与鲜蔬入厨）`
              : '当前暂无成熟作物'
          }
          className={`px-btn !px-2 !py-0.5 !text-[11px] ${
            matureCount > 0 ? 'px-btn-accent' : 'opacity-65'
          }`}
        >
          <PixelUiIcon name="sparkle" size={12} />
          <span className="tabular-nums">一键全收 ({matureCount})</span>
        </button>

        <button
          type="button"
          onClick={handlePlantAll}
          title={`用「${activeCrop.name}」（${activeCrop.seedCost} 币/块）一键播满可种田块${
            plantableCount > 0 ? `（预计 ${plantableCount * activeCrop.seedCost} 币）` : ''
          }`}
          className={`px-btn !px-2 !py-0.5 !text-[11px] ${
            plantableCount > 0 ? 'px-btn-accent' : 'opacity-65'
          }`}
        >
          <PixelUiIcon name={getCropIcon(activeCrop.id)} size={12} />
          <span className="tabular-nums">一键全种 ({plantableCount})</span>
        </button>

        <button
          type="button"
          onClick={handleWaterAll}
          title={
            waterableCount > 0
              ? `一键浇灌 ${waterableCount} 块生长中的菜地，加快成熟`
              : '当前无待浇水的生长中地块'
          }
          className={`px-btn !px-2 !py-0.5 !text-[11px] ${
            waterableCount > 0
              ? '!border-[#0369a1] !bg-[#e0f2fe] !bg-none !text-[#0c4a6e]'
              : 'opacity-65'
          }`}
        >
          <PixelUiIcon name="rain" size={12} />
          <span className="tabular-nums">
            {waterableCount > 0 ? `一键浇水 (${waterableCount})` : '一键浇水'}
          </span>
        </button>
      </div>

      {/* Crisp Dismissible Batch Feedback Toast */}
      {batchToast && (
        <div
          key={batchToast.id}
          role="status"
          aria-live="polite"
          className={`px-card flex max-w-[min(94vw,430px)] items-center gap-1.5 px-2.5 py-1 text-[11px] shadow-lg ${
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
            className="shrink-0"
          />
          <div className="min-w-0 truncate">
            <strong className="font-black">{batchToast.title}</strong>
            {batchToast.detail && (
              <span className="ml-1.5 font-bold opacity-90">{batchToast.detail}</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setBatchToast(null)}
            aria-label="关闭提示"
            className="ml-0.5 shrink-0 border border-current/35 bg-white/45 px-1 text-[10px] font-black hover:bg-white/75"
          >
            ×
          </button>
        </div>
      )}

      {/* Collapsible 3x2 Pixel Seed Bag Popover (opens downward, never blocks bottom!) */}
      {pickerOpen && (
        <div
          data-no-fullscreen="true"
          className="px-modal mt-0.5 w-[min(94vw,364px)]"
        >
          <div className="px-modal-head px-2.5 py-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-black">
              <PixelUiIcon name="spring" size={13} />
              <span>种子袋 · {growthStatusLabel}</span>
            </span>
            <button
              type="button"
              onClick={() => setPickerOpen(false)}
              className="px-close h-6 w-6 text-[10px]"
              aria-label="收起种子袋"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5 p-2">
            {FARM_CROPS.map((crop) => {
              const isSelected = selectedId === crop.id;
              const profit = crop.sellCoins - crop.seedCost;
              const plantedCount = plantedCounts.get(crop.id) ?? 0;
              const batchDuration = formatCompactDuration(
                getCropBatchDurationMs(crop, localFarmState.hasSprinkler)
              );
              const canAfford = honeyCoins >= crop.seedCost;

              return (
                <button
                  key={crop.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onSelectSeed(crop.id);
                    setPickerOpen(false);
                  }}
                  data-active={isSelected}
                  className={`px-btn flex-col items-start gap-1 px-2 py-1.5 text-left ${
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
                        <span className="border border-current/35 bg-black/20 px-1 font-mono text-[9px] leading-tight">
                          ×{plantedCount}
                        </span>
                      )}
                      {isSelected && <PixelUiIcon name="check" size={11} />}
                    </span>
                  </div>
                  <div className="flex w-full items-center justify-between gap-1 font-mono text-[9.5px] font-bold opacity-90">
                    <span className="inline-flex items-center gap-0.5">
                      <PixelUiIcon name="honey" size={10} />
                      <span>
                        {crop.seedCost}→{crop.sellCoins}(+{profit})
                      </span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-0.5 opacity-85">
                      <PixelUiIcon name="clock" size={10} />
                      <span>{batchDuration}</span>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default FarmSeedBar;
