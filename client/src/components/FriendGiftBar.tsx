import React, { useEffect, useRef, useState } from 'react';
import {
  FRIEND_BOND_CHANGED_EVENT,
  FRIEND_GIFTS,
  getFriendBondInfo,
  giveFriendGift,
  isBondableFriend,
  type FriendBondInfo,
  type FriendGiftId,
  type FriendReactionAction,
} from '../lib/friendBonding';
import { getTownHoneyCoins } from '../lib/townEconomy';
import { soundEngine } from '../lib/sound';

export interface FriendGiftBarProps {
  npcId: string;
  onGiftGiven?: (result: {
    replyText: string;
    reactionAction: FriendReactionAction;
    leveledUp: boolean;
    newLevel: number;
  }) => void;
}

export const FriendGiftBar: React.FC<FriendGiftBarProps> = ({ npcId, onGiftGiven }) => {
  const bondable = isBondableFriend(npcId);
  const [info, setInfo] = useState<FriendBondInfo>(() => getFriendBondInfo(npcId));
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [notice, setNotice] = useState<{ text: string; tone: 'ok' | 'gold' | 'warn' } | null>(null);
  const [showMaxQuote, setShowMaxQuote] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    setInfo(getFriendBondInfo(npcId));
    setCoins(getTownHoneyCoins());
    setNotice(null);
    setShowMaxQuote(false);
  }, [npcId]);

  useEffect(() => {
    if (!bondable) return;
    const syncBond = () => setInfo(getFriendBondInfo(npcId));
    const syncCoins = () => setCoins(getTownHoneyCoins());
    window.addEventListener(FRIEND_BOND_CHANGED_EVENT, syncBond);
    window.addEventListener('dongdong:coins-changed', syncCoins);
    return () => {
      window.removeEventListener(FRIEND_BOND_CHANGED_EVENT, syncBond);
      window.removeEventListener('dongdong:coins-changed', syncCoins);
    };
  }, [bondable, npcId]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  if (!bondable) return null;

  const flashNotice = (text: string, tone: 'ok' | 'gold' | 'warn') => {
    setNotice({ text, tone });
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setNotice(null);
      timerRef.current = null;
    }, 2400);
  };

  const handleGift = (e: React.MouseEvent, giftId: FriendGiftId) => {
    e.stopPropagation();
    const res = giveFriendGift(npcId, giftId);
    setInfo(getFriendBondInfo(npcId));
    setCoins(getTownHoneyCoins());

    if (!res.ok) {
      soundEngine.playClick();
      flashNotice(res.error ?? '蜜罐币不足', 'warn');
      return;
    }

    if (res.leveledUp) {
      soundEngine.playLevelUp();
      flashNotice(
        res.rewardTitle
          ? `👑 满级解锁「${res.rewardTitle}」!`
          : `✨ 羁绊升级 Lv.${res.newLevel}!`,
        'gold'
      );
    } else if (giftId === 'honey_cake') {
      soundEngine.playMagicSparkle();
      flashNotice(`+${res.xpGained ?? 60} ❤️`, 'gold');
    } else {
      soundEngine.playTavernClink();
      flashNotice(`+${res.xpGained ?? 15} ❤️`, 'ok');
    }

    onGiftGiven?.({
      replyText: res.replyText,
      reactionAction: res.reactionAction,
      leveledUp: res.leveledUp,
      newLevel: res.newLevel,
    });
  };

  const levelSpan =
    info.nextLevelXp !== null ? Math.max(1, info.nextLevelXp - info.currentLevelXp) : 1;
  const levelProgress =
    info.nextLevelXp !== null
      ? Math.max(0, Math.min(100, Math.round(((info.xp - info.currentLevelXp) / levelSpan) * 100)))
      : 100;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="mt-2.5 cursor-default rounded-xl border-2 border-[#7c4a1d]/70 bg-[#fff8e4]/90 px-2.5 py-2 shadow-inner"
    >
      {/* Top Bond Level & Progress Row */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-[#b45309]/40 bg-[#fde68a]/80 px-1.5 py-0.5 text-[11px] font-black text-[#7c2d12]">
            ❤️ 羁绊 Lv.{info.level}
          </span>

          {/* Tiny Pixel Progress Bar */}
          <div
            className="h-2 w-20 overflow-hidden rounded-full border border-[#7c4a1d]/60 bg-[#e7d3ad] sm:w-24"
            title={
              info.isMax
                ? `已满级 Lv.5 (${info.xp} 羁绊值)`
                : `羁绊进度 ${info.xp} / ${info.nextLevelXp}`
            }
          >
            <div
              className={`h-full transition-all duration-300 ${
                info.isMax
                  ? 'bg-gradient-to-r from-[#f59e0b] via-[#fbbf24] to-[#fde047]'
                  : 'bg-gradient-to-r from-[#f43f5e] to-[#fb7185]'
              }`}
              style={{ width: `${levelProgress}%` }}
            />
          </div>

          <span className="text-[10px] font-bold text-[#8c4a18]">
            {info.isMax ? 'MAX' : `${info.xp}/${info.nextLevelXp}`}
          </span>

          {info.isMax ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playClick();
                setShowMaxQuote((prev) => !prev);
              }}
              title={info.maxBondQuote}
              className="inline-flex items-center gap-0.5 rounded-md border border-[#d97706] bg-gradient-to-r from-[#fef08a] to-[#fde047] px-1.5 py-0.5 text-[10px] font-black text-[#78350f] shadow-sm transition hover:brightness-105"
            >
              👑 {info.maxBondTitle}
            </button>
          ) : (
            <span className="hidden text-[10px] font-bold text-[#9a5b25] sm:inline">
              · {info.title}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-[10px] font-black">
          {notice && (
            <span
              className={`rounded px-1.5 py-0.5 ${
                notice.tone === 'warn'
                  ? 'bg-[#fee2e2] text-[#b91c1c]'
                  : notice.tone === 'gold'
                    ? 'bg-[#fef3c7] text-[#b45309]'
                    : 'bg-[#dcfce7] text-[#15803d]'
              }`}
            >
              {notice.text}
            </span>
          )}
          <span className="text-[#8c4a18]/85" title="当前持有蜜罐币">
            🍯 {coins}
          </span>
        </div>
      </div>

      {/* Lv.5 Golden Memory Note (click badge to toggle) */}
      {info.isMax && showMaxQuote && (
        <div className="mt-1.5 rounded-lg border border-[#d97706]/50 bg-[#fef9c3]/90 px-2 py-1 text-[11px] leading-snug font-bold text-[#78350f]">
          ✨ 金色纪念手札：{info.maxBondQuote}
        </div>
      )}

      {/* 3 Compact Gift Buttons */}
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {FRIEND_GIFTS.map((gift) => {
          const affordable = gift.cost === 0 || coins >= gift.cost;
          return (
            <button
              key={gift.id}
              type="button"
              onClick={(e) => handleGift(e, gift.id)}
              title={`${gift.label}（+${gift.bondXp} 羁绊值）`}
              className={`inline-flex items-center gap-1 rounded-lg border-2 px-2 py-1 text-[11px] font-black transition active:translate-y-[1px] ${
                affordable
                  ? gift.id === 'honey_cake'
                    ? 'border-[#b45309] bg-[#fef3c7] text-[#78350f] hover:bg-[#fde68a]'
                    : gift.id === 'ramen_bowl'
                      ? 'border-[#9a3412] bg-[#ffedd5] text-[#7c2d12] hover:bg-[#fed7aa]'
                      : 'border-[#593318] bg-[#fffbeb] text-[#593318] hover:bg-[#fef3c7]'
                  : 'border-[#a8a29e] bg-[#f5f5f4] text-[#78716c] opacity-75 hover:opacity-90'
              }`}
            >
              <span>{gift.buttonLabel}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default FriendGiftBar;
