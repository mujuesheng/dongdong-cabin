import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { WORLD_LORE_EGG_MAP } from '../lib/storyArcs/worldLoreEggs';
import { soundEngine } from '../lib/sound';
import { subscribeGamepadFrame } from '../lib/gamepadEngine';
import { PixelUiIcon } from './PixelUiIcons';

const TOPMOST_DIALOG_SELECTOR =
  '[role="dialog"], [role="alertdialog"], [aria-modal="true"], .px-modal';

function getDialogZChain(el: HTMLElement): number[] {
  const chain: number[] = [];
  let cur: HTMLElement | null = el;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const z = Number.parseInt(window.getComputedStyle(cur).zIndex, 10);
    if (Number.isFinite(z)) {
      chain.push(z);
    }
    cur = cur.parentElement;
  }
  if (chain.length === 0) return [0];
  chain.reverse();
  return chain;
}

function compareDialogZChains(a: readonly number[], b: readonly number[]): number {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    if (av !== bv) return av - bv;
  }
  return 0;
}

function isTopmostDialog(ownDialog: HTMLElement | null): boolean {
  if (!ownDialog || typeof document === 'undefined' || typeof window === 'undefined') {
    return true;
  }
  const dialogs = Array.from(
    document.querySelectorAll<HTMLElement>(TOPMOST_DIALOG_SELECTOR),
  ).filter((el) => {
    if (!el.isConnected || el.hidden) return false;
    if (el.closest('[aria-hidden="true"], [hidden], [inert]')) return false;
    if (el.getClientRects().length === 0) return false;
    const style = window.getComputedStyle(el);
    if (
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      style.visibility === 'collapse' ||
      Number.parseFloat(style.opacity) === 0
    ) {
      return false;
    }
    return true;
  });
  if (
    dialogs.some(
      (other) => other !== ownDialog && other.getAttribute('aria-modal') === 'true',
    )
  ) {
    return false;
  }
  const ownIdx = dialogs.indexOf(ownDialog);
  if (ownIdx < 0) return true;
  const ownChain = getDialogZChain(ownDialog);
  return !dialogs.some((other, idx) => {
    if (other === ownDialog || other.contains(ownDialog)) return false;
    if (ownDialog.contains(other)) return true;
    const cmp = compareDialogZChains(getDialogZChain(other), ownChain);
    return cmp > 0 || (cmp === 0 && idx > ownIdx);
  });
}

function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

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
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef(false);

  useEffect(() => {
    backdropDownRef.current = false;
    if (!egg) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.defaultPrevented || ev.isComposing || ev.keyCode === 229 || ev.repeat) {
        return;
      }
      if (ev.ctrlKey || ev.metaKey || ev.altKey) {
        return;
      }
      if (!isTopmostDialog(dialogRef.current)) {
        return;
      }
      if (ev.key === 'Escape') {
        if (document.fullscreenElement) {
          return;
        }
        ev.preventDefault();
        ev.stopPropagation();
        soundEngine.playClick();
        onClose();
        return;
      }
      if (ev.key === 'Enter' || ev.key === ' ') {
        const target = ev.target instanceof HTMLElement ? ev.target : null;
        if (
          target &&
          (target.isContentEditable ||
            target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.closest('button, a[href], [role="button"]'))
        ) {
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

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!egg) return;
    const onSaveSlotChanged = () => {
      onCloseRef.current();
    };
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    };
  }, [egg]);

  useEffect(() => {
    if (!egg) return;
    return subscribeGamepadFrame((snap) => {
      if (!snap.connected) return;
      if (!isTopmostDialog(dialogRef.current)) return;
      if (isEditableKeyboardTarget(document.activeElement)) return;
      if (snap.justPressed.confirm || snap.justPressed.cancel) {
        soundEngine.playClick();
        onCloseRef.current();
      }
    });
  }, [egg]);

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
      ref={dialogRef}
      data-px-theme="cabin"
      data-no-scrim="true"
      data-gamepad-owned="true"
      className="safe-modal-pad fixed inset-0 z-[46] flex items-center justify-center bg-[#090604]/42"
      role="dialog"
      aria-modal="false"
      aria-label={`拾取奇闻残卷：${egg.title}`}
      onMouseDown={(e) => {
        backdropDownRef.current = e.target === e.currentTarget && e.button === 0;
      }}
      onClick={(e) => {
        const startedOnBackdrop = backdropDownRef.current;
        backdropDownRef.current = false;
        if (startedOnBackdrop && e.target === e.currentTarget) {
          e.stopPropagation();
          soundEngine.playClick();
          onClose();
        }
      }}
    >
      <div
        data-gamepad-scope="modal"
        data-gamepad-owned="true"
        onClick={(e) => e.stopPropagation()}
        className="pointer-events-auto flex max-h-[88%] w-full max-w-[540px] flex-col overflow-hidden border-2 border-[#2a170b] bg-[#fdf5e0] text-[#3b210e]"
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
