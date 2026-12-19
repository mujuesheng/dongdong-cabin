import { useState } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { FARM_CROPS } from '../lib/townEconomy';
import {
  SPRINKLER_COST,
  formatDurationZh,
  getCropBatchDurationMs,
  getFarmGrowthSummary,
  type FarmSaveState,
  normalizeFarmCropId,
} from '../lib/farmState';
import { soundEngine } from '../lib/sound';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

export interface FarmSeedBarProps {
  farmState: FarmSaveState;
  honeyCoins: number;
  onSelectSeed: (cropId: string) => void;
  onBuySprinkler: () => void;
  onToggleAutoFarm: () => void;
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

/**
 * Ultra-compact top-docked collapsible pixel seed bar for Pixel Farm.
 * Leaves 100% of the farm ground, crops, and signposts completely unobstructed!
 */
export function FarmSeedBar({
  farmState,
  honeyCoins,
  onSelectSeed,
  onBuySprinkler,
  onToggleAutoFarm,
}: FarmSeedBarProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const selectedId = normalizeFarmCropId(farmState.selectedSeedId);
  const activeCrop = FARM_CROPS.find((c) => c.id === selectedId) ?? FARM_CROPS[0];
  const canAffordSprinkler = honeyCoins >= SPRINKLER_COST;
  const autoOn = Boolean(farmState.autoManaged);
  const growthSummary = getFarmGrowthSummary(farmState);
  const totalPlots = farmState.plots.length;

  const growthStatusLabel =
    growthSummary.readyCount > 0
      ? `${growthSummary.readyCount}/${totalPlots}块可收`
      : `${formatCompactDuration(growthSummary.earliestMatureMs)}后熟`;

  const plantedCounts = new Map<string, number>();
  for (const plot of farmState.plots) {
    const cid = normalizeFarmCropId(plot.cropId);
    plantedCounts.set(cid, (plantedCounts.get(cid) ?? 0) + 1);
  }

  return (
    <div
      className="fixed top-[calc(max(0.45rem,env(safe-area-inset-top))+42px)] left-1/2 z-20 -translate-x-1/2 md:top-3 [@media(max-height:460px)]:top-2"
      aria-label="像素农场选种与托管栏"
    >
      {/* Compact single-row top pixel control bar */}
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

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onToggleAutoFarm();
          }}
          data-active={autoOn}
          title={
            autoOn
              ? `全自动托管运行中（累计躺赚 +${farmState.autoEarnedCoins} 蜜罐币）· 点击暂停`
              : '开启全自动农场托管（自动浇水/收获/售卖/补种）'
          }
          className={`px-btn ${autoOn ? 'px-btn-accent' : ''}`}
        >
          <PixelUiIcon name={autoOn ? 'sparkle' : 'settings'} size={13} />
          <span>{autoOn ? '托管中' : '托管'}</span>
        </button>

        {farmState.hasSprinkler ? (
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

      {/* Collapsible 3x2 Pixel Seed Bag Popover (opens downward, never blocks bottom!) */}
      {pickerOpen && (
        <div
          data-no-fullscreen="true"
          className="px-modal mt-1.5 w-[min(94vw,364px)]"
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
                getCropBatchDurationMs(crop, farmState.hasSprinkler)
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
