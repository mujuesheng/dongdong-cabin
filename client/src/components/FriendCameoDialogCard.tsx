import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { TriggerCameoResult } from '../lib/friendCameoEvents';
import { PixelPortrait, useTypewriterText } from './PixelPortrait';
import { PixelUiIcon } from './PixelUiIcons';
import { soundEngine } from '../lib/sound';

export interface FriendCameoDialogCardProps {
  result: TriggerCameoResult | null;
  onClose: () => void;
  modal?: boolean;
}

/**
 * Shared 16-bit floating dialogue box for Cross-Scene Friend Cameos & Duo Easter Eggs.
 * Renders bespoke HD expression portraits, first-discovery +35 Honey Coin reward badges,
 * and supports Space/Enter/Click line advancement and ESC dismissal.
 */
export const FriendCameoDialogCard: React.FC<FriendCameoDialogCardProps> = ({
  result,
  onClose,
  modal = true,
}) => {
  const [lineIdx, setLineIdx] = useState(0);
  const [revealSignal, setRevealSignal] = useState(0);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const advanceBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setLineIdx(0);
    setRevealSignal(0);
    if (result) {
      if (result.isFirstDiscovery) {
        soundEngine.playEasterEggChime();
      } else {
        soundEngine.playClick();
      }
    }
  }, [result]);

  useEffect(() => {
    if (!result) return;
    const onSaveSlotChanged = () => {
      onClose();
    };
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    };
  }, [result, onClose]);

  useEffect(() => {
    if (!result) return;
    const rafId = window.requestAnimationFrame(() => {
      advanceBtnRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [result, lineIdx]);

  const currentLine = result?.lines[lineIdx] ?? null;
  const { visibleText, isTyping } = useTypewriterText(
    result && currentLine ? currentLine.text : '',
    22,
    currentLine?.speakerId ?? null,
    revealSignal,
  );

  const isLast = !result || lineIdx >= result.lines.length - 1;

  const handleAdvance = () => {
    if (!result) return;
    if (isTyping) {
      setRevealSignal((s) => s + 1);
      return;
    }
    if (!isLast) {
      soundEngine.playClick();
      setLineIdx((i) => i + 1);
      return;
    }
    soundEngine.playClick();
    onClose();
  };

  useEffect(() => {
    if (!result) return;
    const isEditableElement = (el: EventTarget | null): boolean => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    };
    const isTopmostDialog = (): boolean => {
      const ownDialog = dialogRef.current;
      if (!ownDialog) return true;
      const getDialogZChain = (el: HTMLElement): number[] => {
        const chain: number[] = [];
        let cur: HTMLElement | null = el;
        while (cur && cur !== document.body && cur !== document.documentElement) {
          const z = Number.parseInt(window.getComputedStyle(cur).zIndex, 10);
          if (Number.isFinite(z)) chain.push(z);
          cur = cur.parentElement;
        }
        if (chain.length === 0) return [0];
        chain.reverse();
        return chain;
      };
      const compareZChains = (a: readonly number[], b: readonly number[]): number => {
        const len = Math.max(a.length, b.length);
        for (let i = 0; i < len; i += 1) {
          const av = a[i] ?? 0;
          const bv = b[i] ?? 0;
          if (av !== bv) return av - bv;
        }
        return 0;
      };
      const allDialogs = Array.from(
        document.querySelectorAll<HTMLElement>(
          '[role="dialog"], [role="alertdialog"], [aria-modal="true"], .px-modal',
        ),
      ).filter((el) => {
        if (el.closest('[aria-hidden="true"], [hidden], [inert]')) return false;
        if (el.getClientRects().length === 0) return false;
        const style = window.getComputedStyle(el);
        return (
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          style.visibility !== 'collapse' &&
          Number.parseFloat(style.opacity) !== 0
        );
      });
      const ownIdx = allDialogs.indexOf(ownDialog);
      if (ownIdx < 0) return true;
      const ownChain = getDialogZChain(ownDialog);
      return !allDialogs.some((other, idx) => {
        if (other === ownDialog || other.contains(ownDialog)) return false;
        if (ownDialog.contains(other)) return true;
        const cmp = compareZChains(getDialogZChain(other), ownChain);
        return cmp > 0 || (cmp === 0 && idx > ownIdx);
      });
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') {
        if (e.repeat || document.fullscreenElement) return;
        if (!isTopmostDialog()) return;
        e.preventDefault();
        e.stopPropagation();
        soundEngine.playClick();
        onClose();
      } else if (e.key === ' ' || e.key === 'Enter') {
        if (!isTopmostDialog()) return;
        const isInteractiveInsideDialog =
          e.target instanceof HTMLElement &&
          Boolean(dialogRef.current?.contains(e.target)) &&
          Boolean(e.target.closest('button, a[href], [role="button"]'));
        if (
          e.repeat ||
          e.ctrlKey ||
          e.metaKey ||
          e.altKey ||
          isEditableElement(e.target) ||
          isEditableElement(document.activeElement) ||
          isInteractiveInsideDialog
        ) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        if (isTyping) {
          setRevealSignal((s) => s + 1);
        } else if (!isLast) {
          soundEngine.playClick();
          setLineIdx((i) => i + 1);
        } else {
          soundEngine.playClick();
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [result, isTyping, isLast, onClose]);

  if (!result || !currentLine) return null;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-[max(0.75rem,var(--safe-bottom))] z-[65] flex justify-center pl-[max(0.75rem,var(--safe-left))] pr-[max(0.75rem,var(--safe-right))] sm:bottom-[max(1.25rem,var(--safe-bottom))] [@media(max-height:460px)]:bottom-[max(0.5rem,var(--safe-bottom))]"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal={modal ? 'true' : 'false'}
        aria-label={`奇遇彩蛋：${result.cameo.title}`}
        data-cameo-dialog="true"
        onClick={(e) => {
          e.stopPropagation();
          handleAdvance();
        }}
        className="pointer-events-auto max-h-[calc(100dvh-1.5rem-var(--safe-top)-var(--safe-bottom))] w-full max-w-2xl cursor-pointer overflow-y-auto border-[3px] border-[#3b1e0a] bg-[#fff7e2]/96 p-3 text-[#2d1609] shadow-[5px_5px_0_rgba(24,12,5,0.68)]"
      >
        {/* Top Cameo Title & Reward Ribbon */}
        <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5 border-b border-[#d4ae76] pb-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 border border-[#b45309] bg-[#fde047] px-1.5 py-0.5 text-[10px] font-black text-[#451a03]">
              <PixelUiIcon name={result.cameo.icon} size={11} />
              <span>奇遇彩蛋 · {result.cameo.title}</span>
            </span>
            {result.isSecretVariant && (
              <span className="inline-flex items-center gap-1 border border-[#7c3aed] bg-[#ede9fe] px-1.5 py-0.5 text-[10px] font-black text-[#4c1d95]">
                <PixelUiIcon name="sparkle" size={11} />
                <span>限定条件触发</span>
              </span>
            )}
            {result.isFirstDiscovery && (
              <span className="inline-flex items-center gap-1 border border-[#15803d] bg-[#dcfce7] px-1.5 py-0.5 text-[10px] font-black text-[#14532d]">
                <PixelUiIcon name="honey" size={11} />
                <span>
                首次发现 +{result.rewardCoins} 蜜罐币
                {result.rewardBondXp ? ` · +${result.rewardBondXp} 羁绊` : ''} ({result.totalDiscovered}/{result.totalCameos ?? 20})
              </span>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              soundEngine.playClick();
              onClose();
            }}
            aria-label="关闭奇遇对话"
            className="flex h-6 w-6 items-center justify-center border border-[#7c4a1d] bg-[#f3dfc0] text-[#451a03] hover:bg-[#fde68a]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Portrait + Dialogue Body */}
        <div className="flex items-start gap-3">
          <PixelPortrait
            npcId={currentLine.speakerId}
            speakerName={currentLine.speakerName}
            expression={currentLine.expression}
            dialogueText={currentLine.text}
            size="md"
            tone="amber"
          />

          <div className="min-w-0 flex-1">
            <div className="mb-1 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-black text-[#451a03]">
                  {currentLine.speakerName}
                </span>
                <span className="text-[10px] font-bold text-[#8c5a2b]">
                  · {result.cameo.zoneLabel}
                </span>
              </div>
              <span className="font-mono text-[10px] font-bold text-[#8c5a2b]">
                {lineIdx + 1} / {result.lines.length}
              </span>
            </div>

            <p className="min-h-[40px] text-xs leading-relaxed font-bold text-[#3d2210] sm:text-[13px]">
              {visibleText}
            </p>

            <div className="mt-1.5 flex items-center justify-between text-[10px] font-bold text-[#8c5a2b]">
              <span>
                <span className="hidden md:inline [@media(pointer:coarse)]:!hidden">
                  点击对话框或按 Space 继续 · ESC 关闭
                </span>
                <span className="md:hidden [@media(pointer:coarse)]:!inline">
                  轻触对话框继续
                </span>
              </span>
              <button
                ref={advanceBtnRef}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleAdvance();
                }}
                className="inline-flex cursor-pointer items-center gap-1 border border-[#b45309]/60 bg-[#fef3c7] px-2 py-0.5 text-[10px] font-black text-[#78350f] transition-colors hover:bg-[#fde68a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b45309]"
              >
                <PixelUiIcon name="play" size={10} />
                <span>{isLast ? '收进手账' : '下一句'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default FriendCameoDialogCard;
