import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
import {
  FRIEND_PASSIVE_PERKS,
  GAMEPLAY_LOOP_CHANGED_EVENT,
  getPantryDishList,
  giftCookedDishToFriend,
} from '../lib/townGameplayLoop';
import { getTownHoneyCoins } from '../lib/townEconomy';
import { soundEngine } from '../lib/sound';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import {
  FRIEND_MEMORY_CHANGED_EVENT,
  FriendBondMemoryModal,
  isFriendMemoryUnlocked,
} from './FriendBondMemoryModal';

export interface FriendGiftBarProps {
  npcId: string;
  onGiftGiven?: (result: {
    replyText: string;
    reactionAction: FriendReactionAction;
    leveledUp: boolean;
    newLevel: number;
  }) => void;
  onGiftComplete?: (result: {
    replyText: string;
    reactionAction: FriendReactionAction;
    leveledUp: boolean;
    newLevel: number;
  }) => void;
}

export const FriendGiftBar: React.FC<FriendGiftBarProps> = ({
  npcId,
  onGiftGiven,
  onGiftComplete,
}) => {
  const bondable = isBondableFriend(npcId);
  const [info, setInfo] = useState<FriendBondInfo>(() => getFriendBondInfo(npcId));
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [pantryDishes, setPantryDishes] = useState(() => getPantryDishList());
  const [notice, setNotice] = useState<{
    text: string;
    tone: 'ok' | 'gold' | 'warn';
    icon?: PixelUiIconName;
  } | null>(null);
  const [showMaxQuote, setShowMaxQuote] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [memoryUnlocked, setMemoryUnlocked] = useState<boolean>(() => {
    const fid = getFriendBondInfo(npcId).friendId;
    return fid ? isFriendMemoryUnlocked(fid) : false;
  });
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const nextInfo = getFriendBondInfo(npcId);
    setInfo(nextInfo);
    setCoins(getTownHoneyCoins());
    setPantryDishes(getPantryDishList());
    setNotice(null);
    setShowMaxQuote(false);
    setMemoryOpen(false);
    setMemoryUnlocked(nextInfo.friendId ? isFriendMemoryUnlocked(nextInfo.friendId) : false);
  }, [npcId]);

  useEffect(() => {
    if (!bondable) return;
    const syncBond = () => {
      const nextInfo = getFriendBondInfo(npcId);
      setInfo(nextInfo);
      setMemoryUnlocked(nextInfo.friendId ? isFriendMemoryUnlocked(nextInfo.friendId) : false);
    };
    const syncCoins = () => setCoins(getTownHoneyCoins());
    const syncLoop = () => setPantryDishes(getPantryDishList());
    const syncMemory = () => {
      const fid = getFriendBondInfo(npcId).friendId;
      setMemoryUnlocked(fid ? isFriendMemoryUnlocked(fid) : false);
    };
    const syncSlot = () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      const nextInfo = getFriendBondInfo(npcId);
      setInfo(nextInfo);
      setCoins(getTownHoneyCoins());
      setPantryDishes(getPantryDishList());
      setMemoryUnlocked(nextInfo.friendId ? isFriendMemoryUnlocked(nextInfo.friendId) : false);
      setNotice(null);
      setShowMaxQuote(false);
      setMemoryOpen(false);
    };
    window.addEventListener(FRIEND_BOND_CHANGED_EVENT, syncBond);
    window.addEventListener('dongdong:coins-changed', syncCoins);
    window.addEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, syncLoop);
    window.addEventListener(FRIEND_MEMORY_CHANGED_EVENT, syncMemory);
    window.addEventListener('furrytown:save-slot-changed', syncSlot);
    return () => {
      window.removeEventListener(FRIEND_BOND_CHANGED_EVENT, syncBond);
      window.removeEventListener('dongdong:coins-changed', syncCoins);
      window.removeEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, syncLoop);
      window.removeEventListener(FRIEND_MEMORY_CHANGED_EVENT, syncMemory);
      window.removeEventListener('furrytown:save-slot-changed', syncSlot);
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

    const giftPayload = {
      replyText: res.replyText,
      reactionAction: res.reactionAction,
      leveledUp: res.leveledUp,
      newLevel: res.newLevel,
    };
    onGiftGiven?.(giftPayload);
    onGiftComplete?.(giftPayload);
  };

  const friendPerk = info.friendId
    ? FRIEND_PASSIVE_PERKS.find((p) => p.friendId === info.friendId) ?? null
    : null;

  const bestCookedDish = (() => {
    if (pantryDishes.length === 0) return null;
    if (friendPerk) {
      const favoriteMatch = pantryDishes.find((entry) => {
        const combined = `${entry.recipe.id} ${entry.recipe.name}`.toLowerCase();
        return friendPerk.favoriteRecipeKeywords.some((kw) =>
          combined.includes(kw.toLowerCase())
        );
      });
      if (favoriteMatch) {
        return { entry: favoriteMatch, isFavorite: true };
      }
    }
    return { entry: pantryDishes[0], isFavorite: false };
  })();

  const handleGiftCookedDish = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!bestCookedDish || !info.friendId) return;
    const prevLevel = info.level;
    const res = giftCookedDishToFriend(
      info.friendId,
      bestCookedDish.entry.recipe.id
    );
    const nextInfo = getFriendBondInfo(npcId);
    setInfo(nextInfo);
    setCoins(getTownHoneyCoins());
    setPantryDishes(getPantryDishList());

    if (!res.ok) {
      soundEngine.playClick();
      flashNotice(res.reply || '便当盒暂无料理', 'warn');
      return;
    }

    const leveledUp = nextInfo.level > prevLevel;
    if (leveledUp) {
      soundEngine.playLevelUp();
      flashNotice(
        nextInfo.isMax
          ? `满级解锁「${nextInfo.maxBondTitle}」!`
          : `羁绊升级 Lv.${nextInfo.level}!`,
        'gold',
        nextInfo.isMax ? 'crown' : 'sparkle'
      );
    } else {
      soundEngine.playMagicSparkle();
      flashNotice(
        res.isFavorite ? `最爱料理 +${res.xpGained}` : `自制料理 +${res.xpGained}`,
        'gold',
        'sparkle'
      );
    }

    const giftPayload = {
      replyText: res.reply,
      reactionAction: (res.isFavorite ? 'dance_groove' : 'cheer_joy') as FriendReactionAction,
      leveledUp,
      newLevel: nextInfo.level,
    };
    onGiftGiven?.(giftPayload);
    onGiftComplete?.(giftPayload);
  };

  const perkActiveTier: 0 | 1 | 2 = info.level >= 5 ? 2 : info.level >= 3 ? 1 : 0;

  const levelSpan =
    info.nextLevelXp !== null ? Math.max(1, info.nextLevelXp - info.currentLevelXp) : 1;
  const levelProgress =
    info.nextLevelXp !== null
      ? Math.max(0, Math.min(100, Math.round(((info.xp - info.currentLevelXp) / levelSpan) * 100)))
      : 100;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="mt-1.5 cursor-default border-2 border-[#7c4a1d]/75 bg-[#fff8e4]/95 px-2 py-1.5 [@media(max-height:480px)]:mt-0 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-1"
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
            <>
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

              {info.friendId && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    soundEngine.playDoorOpen();
                    setMemoryOpen(true);
                  }}
                  title={
                    memoryUnlocked
                      ? '重温 Lv.5 专属羁绊回忆小剧场'
                      : '触发 Lv.5 专属羁绊回忆小剧场，首次观看可获赠纪念品与 100 蜜罐币'
                  }
                  className={`inline-flex items-center gap-1 border-2 px-1.5 py-0.5 text-[10px] font-black transition active:translate-y-[1px] ${
                    memoryUnlocked
                      ? 'border-[#b45309] bg-[#fef3c7] text-[#78350f] hover:bg-[#fde68a]'
                      : 'border-[#b45309] bg-[#facc15] text-[#451a03] shadow-[0_0_8px_rgba(245,158,11,0.55)] hover:brightness-105'
                  }`}
                >
                  <PixelUiIcon name="book" size={11} />
                  <span>回忆小剧场</span>
                  {memoryUnlocked ? (
                    <span className="inline-flex items-center gap-0.5 border border-[#15803d]/60 bg-[#dcfce7] px-1 text-[10px] font-black text-[#14532d]">
                      <PixelUiIcon name="check" size={9} />
                      <span>已珍藏</span>
                    </span>
                  ) : (
                    <span className="border border-[#7c2d12] bg-[#dc2626] px-1 text-[10px] font-black text-white">
                      新
                    </span>
                  )}
                </button>
              )}
            </>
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

      {/* Compact 1-Line Passive Perk Badge */}
      {friendPerk && (
        <div
          title={`专属被动：${friendPerk.perkTitle} | Lv.3: ${friendPerk.lv3Summary} | Lv.5: ${friendPerk.lv5Summary} | 最爱料理：${friendPerk.favoriteDishLabel}`}
          className={`mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 border px-1.5 py-0.5 text-[10px] font-black sm:flex-nowrap [@media(max-height:480px)]:mt-0.5 [@media(max-height:480px)]:py-0 ${
            perkActiveTier === 2
              ? 'border-[#d97706] bg-[#fef08a] text-[#78350f]'
              : perkActiveTier === 1
                ? 'border-[#eab308] bg-[#fef3c7] text-[#92400e]'
                : 'border-[#c8a26a]/70 bg-[#f6ebd3]/90 text-[#8c5a2b]'
          }`}
        >
          <PixelUiIcon name={perkActiveTier >= 1 ? 'crown' : 'star'} size={11} className="shrink-0" />
          <span className="min-w-0 flex-1 leading-snug sm:truncate">
            {perkActiveTier === 2
              ? `Lv.5 特权生效：${friendPerk.perkTitle}（${friendPerk.lv5Summary}）`
              : perkActiveTier === 1
                ? `Lv.3 特权生效：${friendPerk.perkTitle}（${friendPerk.lv3Summary}）`
                : `Lv.3/Lv.5 特权：${friendPerk.lv3Summary} / ${friendPerk.lv5Summary}`}
          </span>
          {!info.isMax && (
            <span className="ml-auto inline-flex shrink-0 items-center gap-0.5 border border-[#c8a26a] bg-[#fff8e4] px-1 text-[10px] font-black text-[#92400e]">
              <PixelUiIcon name="book" size={9} />
              <span>Lv.5 解锁专属回忆剧场</span>
            </span>
          )}
        </div>
      )}

      {/* Lv.5 Golden Memory Note (click badge to toggle) */}
      {info.isMax && showMaxQuote && (
        <div className="mt-1 flex items-start gap-1 border border-[#d97706]/55 bg-[#fef9c3]/95 px-2 py-1 text-[10px] leading-snug font-bold text-[#78350f]">
          <PixelUiIcon name="sparkle" size={12} className="mt-0.5" />
          <span>金色纪念手札：{info.maxBondQuote}</span>
        </div>
      )}

      {/* 3 Compact Pixel-Icon Gift Buttons + Best Matching Cooked Dish Button (zero OS emojis) */}
      <div className="mt-1 flex flex-wrap items-center gap-1 [@media(max-height:480px)]:mt-0.5">
        {FRIEND_GIFTS.map((gift) => {
          const isFreeTea = gift.id === 'warm_tea';
          const freeTeaExhausted = isFreeTea && info.freeTeaRemainingToday <= 0;
          const affordable = !freeTeaExhausted && (gift.cost === 0 || coins >= gift.cost);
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
              disabled={freeTeaExhausted}
              onClick={(e) => handleGift(e, gift.id)}
              title={
                freeTeaExhausted
                  ? `今日免费暖茶已达上限（${info.freeTeaDailyLimit}/${info.freeTeaDailyLimit}），明天再来或赠礼吧`
                  : isFreeTea
                    ? `${shortTitle}（+${gift.bondXp} 羁绊值 · 今日剩余 ${info.freeTeaRemainingToday}/${info.freeTeaDailyLimit}）`
                    : `${shortTitle}（+${gift.bondXp} 羁绊值）`
              }
              className={`inline-flex items-center gap-1 border-2 px-2 py-0.5 text-[10px] font-black transition active:translate-y-[1px] ${
                freeTeaExhausted
                  ? 'cursor-not-allowed border-[#a8a29e] bg-[#f5f5f4] text-[#78716c] opacity-65'
                  : affordable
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
                <span className="tabular-nums opacity-80">
                  {freeTeaExhausted
                    ? '(今日已满)'
                    : `(免费 ${info.freeTeaRemainingToday}/${info.freeTeaDailyLimit})`}
                </span>
              ) : (
                <span className="inline-flex items-center gap-0.5 opacity-90">
                  ({gift.cost}
                  <PixelUiIcon name="honey" size={10} />)
                </span>
              )}
            </button>
          );
        })}

        {bestCookedDish && (
          <button
            type="button"
            onClick={handleGiftCookedDish}
            title={
              bestCookedDish.isFavorite
                ? `赠送亲手烹制的最爱料理「${bestCookedDish.entry.recipe.name}」（羁绊 +140 起 + 专属点评！）`
                : `赠送厨房自制料理「${bestCookedDish.entry.recipe.name}」（羁绊 +90 起）`
            }
            className={`inline-flex items-center gap-1 border-2 px-2 py-0.5 text-[10px] font-black transition active:translate-y-[1px] ${
              bestCookedDish.isFavorite
                ? 'border-[#b45309] bg-[#fde047] text-[#78350f] shadow-[1px_1px_0_#78350f] hover:brightness-105'
                : 'border-[#15803d] bg-[#dcfce7] text-[#14532d] hover:bg-[#bbf7d0]'
            }`}
          >
            <PixelUiIcon name="sparkle" size={12} />
            <span>
              {bestCookedDish.isFavorite ? '最爱·' : '赠料理·'}
              {bestCookedDish.entry.recipe.name}
            </span>
            <span className="font-mono opacity-85">×{bestCookedDish.entry.count}</span>
          </button>
        )}
      </div>
      {info.isMax &&
        info.friendId &&
        typeof document !== 'undefined' &&
        createPortal(
          <FriendBondMemoryModal
            open={memoryOpen}
            friendId={info.friendId}
            onClose={() => setMemoryOpen(false)}
          />,
          document.body
        )}
    </div>
  );
};

export default FriendGiftBar;
