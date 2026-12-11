import React from 'react';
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
 * Compact floating wooden Stardew Seed, One-Click Auto-Farm & Auto-Sprinkler bar.
 * Designed to dock neatly at the bottom-center inside `PixelOutdoorWorld`
 * when `zone === 'farm'`.
 */
export function FarmSeedBar({
  farmState,
  honeyCoins,
  onSelectSeed,
  onBuySprinkler,
  onToggleAutoFarm,
}: FarmSeedBarProps) {
  const selectedId = normalizeFarmCropId(farmState.selectedSeedId);
  const canAffordSprinkler = honeyCoins >= SPRINKLER_COST;
  const autoOn = Boolean(farmState.autoManaged);
  const growthSummary = getFarmGrowthSummary(farmState);

  return (
    <div
      className="fixed bottom-[max(0.5rem,env(safe-area-inset-bottom))] left-1/2 z-20 w-[calc(100vw-1rem)] max-w-max -translate-x-1/2 px-0.5 md:bottom-2.5 md:w-max md:max-w-[96vw] md:px-1"
      aria-label="像素农场种子与洒水器工具栏"
    >
      <div className="stardew-wood no-scrollbar flex items-center gap-1 overflow-x-auto rounded-2xl px-2 py-1.5 shadow-xl">
        {/* Compact wooden label */}
        <div className="hidden shrink-0 flex-col items-start pr-0.5 leading-tight lg:flex">
          <span className="text-[10px] font-black text-[#593318]">🌱 8小时熟一批</span>
          <span className="text-[9px] font-bold text-[#8c4a18]">{growthSummary.shortLabel}</span>
        </div>

        {/* 6 Plantable Seeds from FARM_CROPS */}
        <div className="flex shrink-0 items-center gap-1">
          {FARM_CROPS.map((crop) => {
            const isSelected = selectedId === crop.id;
            const canAffordSeed = honeyCoins >= crop.seedCost;
            const profit = crop.sellCoins - crop.seedCost;

            return (
              <button
                key={crop.id}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onSelectSeed(crop.id);
                }}
                title={`${crop.emoji} ${crop.name}｜种价 ${crop.seedCost}🍯 · 售价 ${crop.sellCoins}🍯（净赚 +${profit}🍯）${
                  canAffordSeed ? '' : '｜当前蜜罐币不足，收获时将免费补种甜草莓'
                }`}
                className={`group relative flex shrink-0 flex-col items-center rounded-xl border-2 px-1.5 py-1 text-left transition-all duration-100 ${
                  isSelected
                    ? '-translate-y-0.5 border-[#9a3412] bg-[#fff6cf] shadow-[0_3px_0_0_#7c2d12] ring-2 ring-[#f59e0b]/70'
                    : 'border-[#8c5a2b]/75 bg-[#fdf2d2]/90 hover:-translate-y-0.5 hover:border-[#6b3f1a] hover:bg-[#fff8df]'
                }`}
              >
                {/* Active selection dot */}
                {isSelected && (
                  <span
                    className="absolute -top-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-[#593318] bg-[#f59e0b] text-[8px] font-black text-[#fffbeb] shadow-xs"
                    aria-hidden="true"
                  >
                    ✓
                  </span>
                )}

                {/* Crop emoji + name */}
                <div className="flex items-center gap-0.5 whitespace-nowrap">
                  <span className="text-xs leading-none">{crop.emoji}</span>
                  <span className="text-[10px] font-black text-[#3d2210]">{crop.name}</span>
                </div>

                {/* Seed cost & Sell price badges */}
                <div className="mt-0.5 flex items-center gap-0.5 whitespace-nowrap text-[9px] leading-none font-extrabold">
                  <span
                    className={`rounded px-1 py-0.5 ${
                      canAffordSeed
                        ? 'bg-[#f3dfc0] text-[#7c3e0a]'
                        : 'bg-[#e7d4ba]/80 text-[#9a6b48]'
                    }`}
                  >
                    种{crop.seedCost}
                  </span>
                  <span className="rounded bg-[#dcfce7] px-1 py-0.5 text-[#166534]">
                    售{crop.sellCoins}🍯
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Wooden divider */}
        <div className="mx-0.5 h-8 w-[2px] shrink-0 rounded-full bg-[#7c4a1e]/35" />

        {/* One-Click Auto-Farm Manager Toggle (自动浇水 · 自动收获 · 自动售卖 · 自动播种 · 离线躺赚) */}
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onToggleAutoFarm();
          }}
          title={
            autoOn
              ? `一键托管运行中：按 ${
                  farmState.hasSprinkler ? '5小时20分（洒水器1.5×加速）' : '8小时'
                } 成熟一批自动浇水→收获→售卖→补种（累计躺赚 +${farmState.autoEarnedCoins}🍯）｜离开农场和离线也会继续结算！点击可暂停`
              : '一键开启全自动农场托管：按 8 小时成熟一批自动浇水、收获、售卖赚蜜罐币与补种，离开农场或离线都能安稳躺赚！'
          }
          className={`flex shrink-0 cursor-pointer items-center gap-1 rounded-xl border-2 px-2 py-1 text-[10px] font-black whitespace-nowrap transition-all duration-150 ${
            autoOn
              ? 'border-[#15803d] bg-gradient-to-b from-[#dcfce7] to-[#86efac] text-[#14532d] shadow-[inset_0_1px_0_0_#ffffff,0_2px_0_0_#15803d] ring-2 ring-[#22c55e]/55'
              : 'stardew-btn text-[#3d2210] hover:-translate-y-0.5'
          }`}
        >
          <span className={autoOn ? 'anim-bob inline-block' : ''}>🤖</span>
          <span className="flex flex-col items-start leading-tight">
            <span className="flex items-center gap-1">
              <span>{autoOn ? '托管中' : '一键托管'}</span>
              {autoOn && (
                <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-[#16a34a]" />
              )}
            </span>
            <span className="text-[8.5px] font-extrabold opacity-85">
              {autoOn
                ? `躺赚 +${farmState.autoEarnedCoins}🍯${farmState.hasSprinkler ? ' ⚡' : ''}`
                : '自动种收卖'}
            </span>
          </span>
        </button>

        {/* Auto-Sprinkler upgrade button or active badge */}
        {farmState.hasSprinkler ? (
          <div
            title={
              autoOn
                ? '自动洒水器已启用：正在为一键托管提供 1.5× 极速生长加速！'
                : '自动洒水器已启用：每 8 秒自动为一块未成熟菜地浇水生长（开启一键托管可享 1.5× 加速）'
            }
            className="flex shrink-0 items-center gap-1 rounded-xl border-2 border-[#0e7490] bg-gradient-to-b from-[#e0f2fe] to-[#bae6fd] px-2 py-1 text-[10px] font-black whitespace-nowrap text-[#0c4a6e] shadow-[inset_0_1px_0_0_#ffffff,0_2px_0_0_#0e7490]"
          >
            <span className="anim-bob inline-block">💧</span>
            <span>{autoOn ? '1.5×加速' : '洒水中'}</span>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onBuySprinkler();
            }}
            title={
              canAffordSprinkler
                ? `花费 ${SPRINKLER_COST} 🍯 购买自动洒水器，开启一键托管时可享 1.5× 极速循环！`
                : `需要 ${SPRINKLER_COST} 🍯 蜜罐币（还差 ${SPRINKLER_COST - honeyCoins} 🍯）`
            }
            className={`stardew-btn flex shrink-0 items-center gap-1 rounded-xl px-2 py-1 text-[10px] font-black whitespace-nowrap ${
              canAffordSprinkler
                ? 'cursor-pointer'
                : 'cursor-not-allowed opacity-70 saturate-75'
            }`}
          >
            <span>💧</span>
            <span>洒水器({SPRINKLER_COST}🍯)</span>
          </button>
        )}
      </div>
    </div>
  );
}

export default FarmSeedBar;
