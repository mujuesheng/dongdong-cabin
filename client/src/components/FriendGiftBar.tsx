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
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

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
  const [notice, setNotice] = useState<{
    text: string;
    tone: 'ok' | 'gold' | 'warn';
    icon?: PixelUiIconName;
  } | null>(null);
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

  const flashNotice = (text: string, tone: 'ok' | 'gold' | 'warn', icon?: PixelUiIconName) => {
    setNotice({ text, tone, icon });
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
          ? `满级解锁「${res.rewardTitle}」!`
          : `羁绊升级 Lv.${res.newLevel}!`,
        'gold',
        res.rewardTitle ? 'crown' : 'sparkle'
      );
    } else if (giftId === 'honey_cake') {
      soundEngine.playMagicSparkle();
      flashNotice(`+${res.xpGained ?? 60}`, 'gold', 'heart');
    } else {
      soundEngine.playTavernClink();
      flashNotice(`+${res.xpGained ?? 15}`, 'ok', 'heart');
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
      className="mt-1.5 cursor-default border-2 border-[#7c4a1d]/75 bg-[#fff8e4]/95 px-2 py-1.5"
    >
      {/* Top Bond Level & Progress Row */}
      <div className="flex flex-wrap items-center justify-between gap-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="inline-flex shrink-0 items-center gap-1 border border-[#b45309]/50 bg-[#fde68a]/85 px-1.5 py-0.5 text-[10px] font-black text-[#7c2d12]">
            <PixelUiIcon name="heart" size={11} />
            <span>羁绊 Lv.{info.level}</span>
          </span>

          {/* Segmented Pixel Progress Bar */}
          <div
            className="px-bar h-2.5 w-16 sm:w-20"
            title={
              info.isMax
                ? `已满级 Lv.5 (${info.xp} 羁绊值)`
                : `羁绊进度 ${info.xp} / ${info.nextLevelXp}`
            }
          >
            <div
              className={`px-bar-fill transition-all duration-300 ${
                info.isMax ? 'bg-[#f59e0b]' : 'bg-[#f43f5e]'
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
              className="inline-flex items-center gap-1 border border-[#d97706] bg-[#fde047] px-1.5 py-0.5 text-[10px] font-black text-[#78350f] hover:brightness-105"
            >
              <PixelUiIcon name="crown" size={11} />
              <span>{info.maxBondTitle}</span>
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
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 ${
                notice.tone === 'warn'
                  ? 'bg-[#fee2e2] text-[#b91c1c]'
                  : notice.tone === 'gold'
                    ? 'bg-[#fef3c7] text-[#b45309]'
                    : 'bg-[#dcfce7] text-[#15803d]'
              }`}
            >
              {notice.icon && <PixelUiIcon name={notice.icon} size={11} />}
              <span>{notice.text}</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1 text-[#8c4a18]/85" title="当前持有蜜罐币">
            <PixelUiIcon name="honey" size={12} />
            <span>{coins}</span>
          </span>
        </div>
      </div>

      {/* Lv.5 Golden Memory Note (click badge to toggle) */}
      {info.isMax && showMaxQuote && (
        <div className="mt-1 flex items-start gap-1 border border-[#d97706]/55 bg-[#fef9c3]/95 px-2 py-1 text-[10px] leading-snug font-bold text-[#78350f]">
          <PixelUiIcon name="sparkle" size={12} className="mt-0.5" />
          <span>金色纪念手札：{info.maxBondQuote}</span>
        </div>
      )}

      {/* 3 Compact Pixel-Icon Gift Buttons (zero OS emojis) */}
      <div className="mt-1 flex flex-wrap items-center gap-1">
        {FRIEND_GIFTS.map((gift) => {
          const affordable = gift.cost === 0 || coins >= gift.cost;
          const giftIcon: PixelUiIconName =
            gift.id === 'honey_cake'
              ? 'heart'
              : gift.id === 'ramen_bowl'
                ? 'star'
                : 'sparkle';
          const shortTitle =
            gift.id === 'honey_cake'
              ? '蜂蜜蛋糕'
              : gift.id === 'ramen_bowl'
                ? '招牌拉面'
                : '暖茶';
          return (
            <button
              key={gift.id}
              type="button"
              onClick={(e) => handleGift(e, gift.id)}
              title={`${shortTitle}（+${gift.bondXp} 羁绊值）`}
              className={`inline-flex items-center gap-1 border-2 px-2 py-0.5 text-[10px] font-black transition active:translate-y-[1px] ${
                affordable
                  ? gift.id === 'honey_cake'
                    ? 'border-[#b45309] bg-[#fef3c7] text-[#78350f] hover:bg-[#fde68a]'
                    : gift.id === 'ramen_bowl'
                      ? 'border-[#9a3412] bg-[#ffedd5] text-[#7c2d12] hover:bg-[#fed7aa]'
                      : 'border-[#593318] bg-[#fffbeb] text-[#593318] hover:bg-[#fef3c7]'
                  : 'border-[#a8a29e] bg-[#f5f5f4] text-[#78716c] opacity-75 hover:opacity-90'
              }`}
            >
              <PixelUiIcon name={giftIcon} size={11} />
              <span>{shortTitle}</span>
              {gift.cost === 0 ? (
                <span className="opacity-80">(免费)</span>
              ) : (
                <span className="inline-flex items-center gap-0.5 opacity-90">
                  ({gift.cost}
                  <PixelUiIcon name="honey" size={10} />)
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default FriendGiftBar;
