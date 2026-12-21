import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { WORLD_LORE_EGG_MAP } from '../lib/storyArcs/worldLoreEggs';
import { soundEngine } from '../lib/sound';
import { PixelUiIcon } from './PixelUiIcons';

export interface WorldLorePickupCardProps {
  eggId: string | null;
  firstCollect: boolean;
  rewardCoinsGranted: number;
  onClose: () => void;
}

/**
 * Compact floating parchment card shown directly over the live overworld
 * whenever the player picks up a shimmering Lore Scroll / Town Easter Egg.
 */
export const WorldLorePickupCard: React.FC<WorldLorePickupCardProps> = ({
  eggId,
  firstCollect,
  rewardCoinsGranted,
  onClose,
}) => {
  const egg = eggId ? WORLD_LORE_EGG_MAP[eggId] ?? null : null;

  useEffect(() => {
    if (!egg) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.defaultPrevented || ev.isComposing || ev.keyCode === 229 || ev.repeat) {
        return;
      }
      if (ev.ctrlKey || ev.metaKey || ev.altKey) {
        return;
      }
      if (ev.key === 'Escape' || ev.key === 'Enter' || ev.key === ' ') {
        if (ev.key === 'Escape' && document.fullscreenElement) {
          return;
        }
        ev.preventDefault();
        ev.stopPropagation();
        soundEngine.playClick();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [egg, onClose]);

  if (!egg) return null;

  const catLabel =
    egg.category === 'easter_egg'
      ? '大世界趣味彩蛋'
      : egg.category === 'diary'
        ? '大世界人物手记'
        : egg.category === 'folklore'
          ? '大世界古卷民俗'
          : '大世界星轨档案';

  return (
    <div
      data-px-theme="cabin"
      data-no-scrim="true"
      className="fixed inset-0 z-[59] flex items-center justify-center bg-[#090604]/42 p-3"
      role="dialog"
      aria-modal="false"
      aria-label={`拾取奇闻残卷：${egg.title}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          e.stopPropagation();
          soundEngine.playClick();
          onClose();
        }
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88%] w-full max-w-[540px] flex-col overflow-hidden border-2 border-[#2a170b] bg-[#fdf5e0] text-[#3b210e]"
        style={{
          boxShadow: 'inset 0 0 0 2px #b87c47, 0 6px 0 rgba(10,6,3,0.75)',
        }}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-[#2a170b] bg-[#5a3217] px-3 py-2 text-[#fff3d1]">
          <div className="flex min-w-0 items-center gap-2">
            <PixelUiIcon name="book" size={14} />
            <div className="min-w-0">
              <div className="truncate text-xs font-black sm:text-sm">{egg.title}</div>
              <div className="truncate text-[10px] font-semibold text-[#f3d8a7]">
                {catLabel} · {egg.regionName} · {egg.locationHint}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            className="px-close !h-6 !w-6"
            aria-label="收起残卷"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="space-y-2.5 overflow-y-auto px-4 py-3 text-xs leading-relaxed font-medium text-[#3b210e]">
          {firstCollect && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-[#15803d] bg-[#dcfce7] px-2.5 py-1.5 text-[11px] font-black text-[#14532d]">
              <span className="inline-flex items-center gap-1">
                <PixelUiIcon name="sparkle" size={12} />
                <span>大世界首次拾取！已永久收录至护照「奇闻彩蛋」</span>
              </span>
              {rewardCoinsGranted > 0 && (
                <span className="inline-flex items-center gap-1 border border-[#b45309] bg-[#fef3c7] px-1.5 py-0.5 text-[#78350f]">
                  <PixelUiIcon name="honey" size={11} />
                  <span>+{rewardCoinsGranted}</span>
                </span>
              )}
            </div>
          )}

          {egg.fullText.map((para, idx) => (
            <p key={idx}>{para}</p>
          ))}
        </div>

        <div className="flex shrink-0 items-center justify-between border-t border-dashed border-[#c8a26a] bg-[#f6e6c4] px-4 py-2 text-[10.5px] font-bold text-[#754a26]">
          <span>Space / Enter / Esc 收起继续探索</span>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            className="px-btn px-btn-accent !min-h-[26px] !px-3 text-[11px] font-black"
          >
            收进手账
          </button>
        </div>
      </div>
    </div>
  );
};
