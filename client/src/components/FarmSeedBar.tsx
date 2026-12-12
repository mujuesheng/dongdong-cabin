import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { FARM_CROPS } from '../lib/townEconomy';
import {
  SPRINKLER_COST,
  getFarmGrowthSummary,
  type FarmSaveState,
  normalizeFarmCropId,
} from '../lib/farmState';
import { soundEngine } from '../lib/sound';

export interface FarmSeedBarProps {
  farmState: FarmSaveState;
  honeyCoins: number;
  onSelectSeed: (cropId: string) => void;
  onBuySprinkler: () => void;
  onToggleAutoFarm: () => void;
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
          title={`当前种子：${activeCrop.name}（${growthSummary.shortLabel}）· 点击切换作物`}
          className="px-btn"
        >
          <span>{activeCrop.emoji}</span>
          <span>{activeCrop.name}</span>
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
              ? `全自动托管运行中（累计躺赚 +${farmState.autoEarnedCoins}🍯）· 点击暂停`
              : '开启全自动农场托管（自动浇水/收获/售卖/补种）'
          }
          className={`px-btn ${autoOn ? 'px-btn-accent' : ''}`}
        >
          <span>🤖</span>
          <span>{autoOn ? '托管中' : '托管'}</span>
        </button>

        {farmState.hasSprinkler ? (
          <span
            title="自动洒水器已启用（生长速度 1.5×）"
            className="px-plate"
          >
            <span>💧</span>
            <span className="hidden sm:inline">1.5×</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onBuySprinkler();
            }}
            title={`购买自动洒水器（${SPRINKLER_COST}🍯，1.5× 加速）`}
            className={`px-btn ${canAffordSprinkler ? '' : 'opacity-65'}`}
          >
            <span>💧</span>
            <span>{SPRINKLER_COST}🍯</span>
          </button>
        )}
      </div>

      {/* Collapsible 3x2 Pixel Seed Bag Popover (opens downward, never blocks bottom!) */}
      {pickerOpen && (
        <div className="px-modal mt-1.5 w-[min(92vw,310px)]">
          <div className="px-modal-head py-1.5 px-2.5">
            <span className="text-[11px] font-black">🌱 选择种子 · {growthSummary.shortLabel}</span>
            <button
              type="button"
              onClick={() => setPickerOpen(false)}
              className="px-close h-6 w-6 text-[10px]"
              aria-label="收起种子袋"
            >
              ✕
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5 p-2">
            {FARM_CROPS.map((crop) => {
              const isSelected = selectedId === crop.id;
              const profit = crop.sellCoins - crop.seedCost;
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
                  className={`px-btn flex-col items-start gap-0.5 px-2 py-1.5 text-left ${
                    isSelected ? 'px-btn-accent' : ''
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1 text-[11px] font-black">
                    <span>
                      {crop.emoji} {crop.name}
                    </span>
                    {isSelected && <span className="text-[10px]">✓</span>}
                  </div>
                  <div className="text-[9.5px] font-bold opacity-80">
                    种{crop.seedCost} → 售{crop.sellCoins}🍯 (+{profit})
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
