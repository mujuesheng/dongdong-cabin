import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { PixelUiIcon } from './PixelUiIcons';
import { soundEngine } from '../lib/sound';
import { getTownHoneyCoins } from '../lib/townEconomy';
import {
  TREASURE_CLUES,
  TREASURE_LOCK_SEQUENCE,
  TREASURE_REWARD_COINS,
  TREASURE_SYMBOLS,
  attemptTreasureUnlock,
  loadTreasureHuntState,
  type TreasureClueDef,
  type TreasureHuntState,
  type TreasureSymbol,
} from '../lib/townTreasureHunt';
import type { WorldZone } from '../lib/world';

export interface TreasureHuntModalProps {
  open: boolean;
  onClose: () => void;
  onJumpToZone?: (zone: WorldZone) => void;
}

const SYMBOL_LABELS: Readonly<Record<TreasureSymbol, string>> = {
  [TREASURE_SYMBOLS[0]]: '樱花',
  [TREASURE_SYMBOLS[1]]: '列车',
  [TREASURE_SYMBOLS[2]]: '灯火',
  [TREASURE_SYMBOLS[3]]: '展馆',
  [TREASURE_SYMBOLS[4]]: '弯月',
  [TREASURE_SYMBOLS[5]]: '星辰',
};

const ORDER_BADGES = ['线索 ①', '线索 ②', '线索 ③', '线索 ④'] as const;
const DEFAULT_UNSOLVED_DIAL: readonly number[] = [4, 5, 4, 5]; // ['', '', '', '']

function getSolvedDialIndices(): number[] {
  return TREASURE_LOCK_SEQUENCE.map((sym) => {
    const idx = TREASURE_SYMBOLS.indexOf(sym);
    return idx >= 0 ? idx : 0;
  });
}

function formatSolvedDate(ts?: number): string {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleString('zh-CN', {
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function TreasureHuntModal({
  open,
  onClose,
  onJumpToZone,
}: TreasureHuntModalProps) {
  const [huntState, setHuntState] = useState<TreasureHuntState>(() =>
    loadTreasureHuntState()
  );
  const [walletCoins, setWalletCoins] = useState<number>(() =>
    getTownHoneyCoins()
  );
  const [dialIndices, setDialIndices] = useState<number[]>(() =>
    loadTreasureHuntState().solved
      ? getSolvedDialIndices()
      : [...DEFAULT_UNSOLVED_DIAL]
  );
  const [isShaking, setIsShaking] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);
  const [justSolvedCoins, setJustSolvedCoins] = useState<number | null>(null);

  const shakeTimerRef = useRef<number | null>(null);
  const shakeRafRef = useRef<number | null>(null);

  const clearShakeAnimation = useCallback(() => {
    if (shakeRafRef.current !== null) {
      window.cancelAnimationFrame(shakeRafRef.current);
      shakeRafRef.current = null;
    }
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
  }, []);

  const refreshState = useCallback(() => {
    const next = loadTreasureHuntState();
    setHuntState(next);
    setWalletCoins(getTownHoneyCoins());
    if (next.solved) {
      setDialIndices(getSolvedDialIndices());
    }
  }, []);

  useEffect(() => {
    if (!open) {
      clearShakeAnimation();
      setIsShaking(false);
      return;
    }
    refreshState();
    setFeedback(null);
    setJustSolvedCoins(null);
    setIsShaking(false);

    const onStorage = () => refreshState();
    const onCoinsChanged = () => setWalletCoins(getTownHoneyCoins());
    window.addEventListener('storage', onStorage);
    window.addEventListener('dongdong:coins-changed', onCoinsChanged);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('dongdong:coins-changed', onCoinsChanged);
      clearShakeAnimation();
    };
  }, [open, refreshState, clearShakeAnimation]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        soundEngine.playClick();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      clearShakeAnimation();
    };
  }, [clearShakeAnimation]);

  const foundSet = useMemo(
    () => new Set(huntState.foundClues),
    [huntState.foundClues]
  );
  const foundCount = huntState.foundClues.length;
  const totalClues = TREASURE_CLUES.length;

  const currentSymbols: TreasureSymbol[] = useMemo(
    () => dialIndices.map((idx) => TREASURE_SYMBOLS[idx % TREASURE_SYMBOLS.length]),
    [dialIndices]
  );

  const handleCycleDial = (slotIndex: number, step = 1) => {
    if (huntState.solved) return;
    soundEngine.playClick();
    setFeedback(null);
    setDialIndices((prev) => {
      const next = [...prev];
      const len = TREASURE_SYMBOLS.length;
      next[slotIndex] = ((next[slotIndex] ?? 0) + step + len) % len;
      return next;
    });
  };

  const handleAttemptUnlock = () => {
    const result = attemptTreasureUnlock(currentSymbols);
    setHuntState(result.state);
    setWalletCoins(result.coinsTotal);

    if (result.ok) {
      soundEngine.playSecretUnlock();
      setIsShaking(false);
      setJustSolvedCoins(result.coinsEarned);
      setFeedback({
        type: 'success',
        text: result.alreadySolved
          ? '星穹秘宝机关已开启，星辉依然在星穹观星展馆深处闪耀！'
          : `星穹四象共鸣成功！开启秘宝宝箱，获得 +${result.coinsEarned} 蜜罐币！`,
      });
      return;
    }

    soundEngine.playHurt();
    clearShakeAnimation();
    setIsShaking(false);
    // Re-trigger CSS keyframe animation cleanly on next frame
    shakeRafRef.current = window.requestAnimationFrame(() => {
      shakeRafRef.current = null;
      setIsShaking(true);
      shakeTimerRef.current = window.setTimeout(() => {
        setIsShaking(false);
        shakeTimerRef.current = null;
      }, 520);
    });
    setFeedback({
      type: 'error',
      text:
        foundCount < totalClues
          ? `机关纹丝不动，星象序列还不正确…目前已找到 ${foundCount}/${totalClues} 条线索，去四个景点看看吧！`
          : '机关发出低沉卡顿声，符文顺序似乎有误，请对照铭文 ①→②→③→④ 的顺序排列！',
    });
  };

  const handleJump = (clue: TreasureClueDef) => {
    if (!onJumpToZone) return;
    soundEngine.playDoorOpen();
    onJumpToZone(clue.zone);
    onClose();
  };

  if (!open) return null;

  const clueProgressPct = Math.round((foundCount / Math.max(1, totalClues)) * 100);

  return (
    <div
      data-px-theme="cabin"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4"
      onClick={() => {
        soundEngine.playClick();
        onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="星穹秘宝 · 四地联动藏宝图"
    >
      <style>{`
        @keyframes treasureDialShake {
          0%, 100% { transform: translateX(0); }
          16% { transform: translateX(-8px) rotate(-1deg); }
          34% { transform: translateX(8px) rotate(1deg); }
          52% { transform: translateX(-6px) rotate(-0.6deg); }
          70% { transform: translateX(6px) rotate(0.6deg); }
          86% { transform: translateX(-3px); }
        }
        @keyframes treasureGlowPulse {
          0%, 100% { box-shadow: inset 0 0 0 2px #b45309, 4px 4px 0 0 #2a170b; }
          50% { box-shadow: inset 0 0 0 2px #fef08a, 4px 4px 0 0 #2a170b; }
        }
        .treasure-dial-shake {
          animation: treasureDialShake 0.48s cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
        }
        .treasure-chest-glow {
          animation: treasureGlowPulse 2.4s steps(2) infinite;
        }
      `}</style>

      <div
        className="px-modal max-h-[92vh] w-full max-w-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Pixel RPG Header */}
        <div className="px-modal-head flex-wrap gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-[#2a170b] bg-[#462410] shadow-[inset_0_2px_0_rgba(255,255,255,0.18)]">
              <PixelUiIcon name="map" size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="px-badge">
                  <PixelUiIcon name="compass" size={12} />
                  <span>第二章 · 四地联动谜题</span>
                </span>
                {huntState.solved && (
                  <span className="px-badge !bg-[#f6c953] !text-[#2a170b]">
                    <PixelUiIcon name="crown" size={12} />
                    <span>星穹寻宝大师</span>
                  </span>
                )}
              </div>
              <h2 className="mt-1 flex items-center gap-1.5 text-base font-black tracking-wide text-[#fff3d1] sm:text-lg">
                <span>《星穹秘宝 · 四地联动藏宝图》</span>
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-plate">
              <PixelUiIcon name="trophy" size={14} />
              <span>
                {huntState.solved
                  ? `已领 +${TREASURE_REWARD_COINS} · 余额 ${walletCoins}`
                  : `奖励 +${TREASURE_REWARD_COINS}`}
              </span>
              <PixelUiIcon name="honey" size={13} />
            </span>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="px-close"
              aria-label="关闭藏宝图"
            >
              <X className="h-4 w-4 stroke-[3]" />
            </button>
          </div>
        </div>

        {/* Progress & Clue Medallions Bar */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 border-b-2 border-[#2a170b] bg-[#ebd1a1] px-4 py-2 text-xs sm:px-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1 font-black text-[#3b210e]">
              <PixelUiIcon name="treasure" size={14} />
              <span>已搜集 {foundCount}/{totalClues} 条星穹线索</span>
            </span>
            <div className="px-bar h-2.5 w-24">
              <div
                className="px-bar-fill bg-[#e7a93b]"
                style={{ width: `${clueProgressPct}%` }}
              />
            </div>
            <div
              className="flex items-center gap-1"
              aria-label={`线索进度 ${foundCount} / ${totalClues}`}
            >
              {TREASURE_CLUES.map((clue) => {
                const found = foundSet.has(clue.id);
                return (
                  <span
                    key={clue.id}
                    title={`${clue.zoneName} · ${found ? '已找到' : '未发现'}`}
                    className={`inline-flex h-6 w-6 items-center justify-center border-2 border-[#2a170b] text-xs font-black ${
                      found
                        ? 'bg-[#fae094] text-[#3b210e]'
                        : 'bg-[#462410] text-[#fde59c]/60'
                    }`}
                  >
                    {found ? clue.symbol : '?'}
                  </span>
                );
              })}
            </div>
          </div>

          <span className="text-[11px] font-bold text-[#754a26]">
            {huntState.solved
              ? '四地铭文已全部破译并开启秘宝！'
              : `解开星穹机关即得 +${TREASURE_REWARD_COINS} 蜜罐币！`}
          </span>
        </div>

        {/* Scrollable Parchment Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden px-4 py-4 sm:px-5">
          {/* Illustrated Treasure Trail Ribbon */}
          <div className="px-card relative overflow-hidden px-3 py-2.5">
            <svg
              viewBox="0 0 680 64"
              className="h-14 w-full"
              role="img"
              aria-label="四地藏宝路线示意图"
            >
              {/* Dashed vintage map path */}
              <path
                d="M 75 34 Q 165 10, 255 34 T 435 34 T 605 34"
                fill="none"
                stroke="#8b5a2b"
                strokeWidth="2.5"
                strokeDasharray="6 6"
                opacity="0.7"
              />
              {/* Compass watermark */}
              <g transform="translate(26, 32)" opacity="0.45">
                <circle cx="0" cy="0" r="14" fill="none" stroke="#8b5a2b" strokeWidth="1.5" />
                <polygon points="0,-11 3,0 0,11 -3,0" fill="#8b5a2b" />
                <polygon points="-11,0 0,-3 11,0 0,3" fill="#b47b3a" />
              </g>
              {TREASURE_CLUES.map((clue, idx) => {
                const cx = 75 + idx * 176.6;
                const found = foundSet.has(clue.id);
                return (
                  <g key={clue.id} transform={`translate(${cx}, 32)`}>
                    {found && (
                      <circle
                        cx="0"
                        cy="0"
                        r="19"
                        fill="#fbbf24"
                        opacity="0.25"
                      />
                    )}
                    <circle
                      cx="0"
                      cy="0"
                      r="14"
                      fill={found ? '#fef08a' : '#e7d2a8'}
                      stroke={found ? '#b45309' : '#8b5a2b'}
                      strokeWidth="2"
                    />
                    <text
                      x="0"
                      y="5"
                      textAnchor="middle"
                      fontSize="14"
                    >
                      {found ? clue.symbol : '?'}
                    </text>
                    <text
                      x="0"
                      y="27"
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill={found ? '#78350f' : '#7c5c3b'}
                    >
                      {clue.zoneName}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* 2x2 Clue Cards Grid */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {TREASURE_CLUES.map((clue) => {
              const found = foundSet.has(clue.id);
              return (
                <div
                  key={clue.id}
                  className={`px-card relative min-w-0 overflow-hidden p-3.5 ${
                    found
                      ? '!bg-[#fff7d6]'
                      : '!bg-[#e6cf9f]'
                  }`}
                >
                  {/* Subtle parchment hatch for unfound cards */}
                  {!found && (
                    <div
                      className="pointer-events-none absolute inset-0 opacity-30"
                      style={{
                        backgroundImage:
                          'repeating-linear-gradient(135deg, rgba(120,82,42,0.16) 0px, rgba(120,82,42,0.16) 6px, transparent 6px, transparent 14px)',
                      }}
                    />
                  )}

                  {/* Card Header */}
                  <div className="relative flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-badge ${
                            found
                              ? '!bg-[#e7a93b] !text-[#2a170b]'
                              : ''
                          }`}
                        >
                          {ORDER_BADGES[clue.orderIndex] ?? `线索 ${clue.orderIndex + 1}`}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#6e4219]">
                          <PixelUiIcon name="compass" size={12} />
                          <span>{clue.zoneName}</span>
                        </span>
                      </div>
                      <h3 className="mt-1 text-sm font-black text-[#3b210e]">
                        {clue.title}
                      </h3>
                    </div>

                    {/* Pixel Wax Seal Medallion */}
                    {found ? (
                      <div className="relative flex h-11 w-11 shrink-0 items-center justify-center border-2 border-[#2a170b] bg-[#b91c1c] text-xl shadow-[inset_0_2px_0_#f87171,inset_0_-3px_0_#7f1d1d,2px_2px_0_#2a170b]">
                        <span>{clue.symbol}</span>
                        <span
                          className="absolute -bottom-1.5 -right-1.5 flex h-5 w-5 items-center justify-center border-2 border-[#2a170b] bg-[#248f55] text-white"
                          title="线索已破译"
                        >
                          <PixelUiIcon name="check" size={11} />
                        </span>
                      </div>
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center border-2 border-[#2a170b] bg-[#cbb181] text-[#6e4722] shadow-[inset_0_2px_0_rgba(0,0,0,0.2)]">
                        <PixelUiIcon name="lock" size={16} />
                      </div>
                    )}
                  </div>

                  {/* Card Body */}
                  {found ? (
                    <div className="relative mt-2.5 border-2 border-[#2a170b] bg-[#fffdf4] px-3 py-2 text-xs leading-relaxed text-[#3b210e]">
                      <div className="mb-1 flex items-center gap-1 text-[11px] font-black text-[#9a3412]">
                        <PixelUiIcon name="sparkle" size={13} />
                        <span>金漆火漆印 · 已破译铭文</span>
                      </div>
                      <p className="font-bold">{clue.clueText}</p>
                    </div>
                  ) : (
                    <div className="relative mt-2.5 space-y-2.5">
                      <div className="border-2 border-dashed border-[#6b3d1e] bg-[#f7ebd1] px-3 py-2 text-xs leading-relaxed text-[#5c3b1e]">
                        <div className="mb-0.5 flex items-center gap-1 text-[11px] font-black text-[#7c4d20]">
                          <PixelUiIcon name="guide" size={12} />
                          <span>迷雾线索提示</span>
                        </div>
                        <p>{clue.hint}</p>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[#6e4a28]">
                          尚未发现铭文符号
                        </span>
                        {onJumpToZone && (
                          <button
                            type="button"
                            onClick={() => handleJump(clue)}
                            className="px-btn"
                          >
                            <PixelUiIcon name="compass" size={13} />
                            <span>前往探索</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Bottom 4-Slot Star Lock Dial OR Golden Treasure Celebration */}
          <div className="relative overflow-hidden border-[3px] border-[#2a170b] bg-[#3b1f0d] p-4 text-[#fef3d0] shadow-[inset_0_0_0_2px_#6b3d1e,inset_0_0_0_4px_#b87c47,4px_4px_0_0_rgba(10,6,4,0.5)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[#2a170b] bg-[#6b3d1e] shadow-[inset_0_2px_0_rgba(255,255,255,0.2)]">
                  <PixelUiIcon name={huntState.solved ? 'unlock' : 'lock'} size={18} />
                </span>
                <div>
                  <h3 className="text-sm font-black tracking-wide text-[#fff3d1]">
                    星穹四象机关锁
                  </h3>
                  <p className="text-[11px] text-[#fde59c]/85">
                    {huntState.solved
                      ? '四象星环已对齐，秘宝金箱永恒开启！'
                      : '点击下方 4 个星盘转轮切换符文，按铭文 ①→②→③→④ 顺序对齐后转动机关'}
                  </p>
                </div>
              </div>

              {!huntState.solved && (
                <span className="px-plate !text-[10px]">
                  左键正向切换 · 右键反向
                </span>
              )}
            </div>

            {/* 4-Slot Star Lock Dial Row */}
            <div
              className={`mt-4 grid grid-cols-4 gap-2.5 sm:gap-3.5 ${
                isShaking ? 'treasure-dial-shake' : ''
              }`}
            >
              {currentSymbols.map((sym, slotIdx) => (
                <button
                  key={slotIdx}
                  type="button"
                  disabled={huntState.solved}
                  onClick={() => handleCycleDial(slotIdx, 1)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    handleCycleDial(slotIdx, -1);
                  }}
                  className={`group relative flex min-w-0 flex-col items-center justify-center border-2 border-[#2a170b] px-2 py-3 transition-transform ${
                    huntState.solved
                      ? 'cursor-default bg-[#78451d] shadow-[inset_0_0_0_2px_#f6cf70,0_3px_0_0_#2a170b]'
                      : 'cursor-pointer bg-[#5c3216] shadow-[inset_0_3px_0_#9a5b2c,inset_0_-4px_0_#361b09,0_3px_0_0_#2a170b] hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0.5'
                  }`}
                  aria-label={`星盘第 ${slotIdx + 1} 位，当前符文 ${SYMBOL_LABELS[sym]}`}
                >
                  <span className="text-[10px] font-black tracking-wider text-[#fde59c]">
                    序列第 {slotIdx + 1} 位
                  </span>
                  <div
                    className={`mt-1.5 flex h-12 w-12 items-center justify-center border-2 border-[#2a170b] text-2xl shadow-[inset_0_2px_0_rgba(0,0,0,0.45)] sm:h-14 sm:w-14 sm:text-3xl ${
                      huntState.solved
                        ? 'bg-[#e7a93b]/35'
                        : 'bg-[#271206] group-hover:bg-[#381b0a]'
                    }`}
                  >
                    <span className="select-none">{sym}</span>
                  </div>
                  <span className="mt-1.5 text-xs font-black text-[#fff3d1]">
                    {SYMBOL_LABELS[sym]}
                  </span>
                  {!huntState.solved && (
                    <span className="mt-0.5 text-[10px] font-bold text-[#fde59c]/70 group-hover:text-[#fef08a]">
                      点击切换
                    </span>
                  )}
                </button>
              ))}
            </div>

            {/* Action Button or Golden Treasure Chest Celebration Card */}
            {!huntState.solved ? (
              <div className="mt-4 flex flex-col items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleAttemptUnlock}
                  className="px-btn px-btn-accent w-full !py-2.5 !text-sm sm:w-auto sm:min-w-[240px]"
                >
                  <PixelUiIcon name="sparkle" size={16} />
                  <span>转动星穹机关</span>
                </button>

                {feedback && feedback.type === 'error' && (
                  <div className="flex w-full items-center justify-center gap-1.5 border-2 border-[#2a170b] bg-[#7f1d1d] px-3 py-2 text-center text-xs font-bold text-[#fecdd3]">
                    <PixelUiIcon name="warning" size={14} />
                    <span>{feedback.text}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="treasure-chest-glow mt-4 overflow-hidden border-2 border-[#2a170b] bg-[#f8d47c] p-4 text-[#3b210e]">
                <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:text-left">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center border-2 border-[#2a170b] bg-[#fff6e0] shadow-[inset_0_2px_0_#ffffff,2px_2px_0_#2a170b]">
                    <PixelUiIcon name="chest" size={34} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                      <span className="inline-flex items-center gap-1.5 text-base font-black text-[#3b210e]">
                        <PixelUiIcon name="sparkle" size={16} />
                        <span>星穹秘宝宝箱已开启！</span>
                      </span>
                      <span className="px-badge">
                        <PixelUiIcon name="crown" size={12} />
                        <span>星穹寻宝大师</span>
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-bold text-[#5e3519]">
                      {justSolvedCoins && justSolvedCoins > 0
                        ? `恭喜解开四地联动星穹机关！+${justSolvedCoins} 蜜罐币已存入小镇钱包（当前余额：${walletCoins}）！`
                        : `你已成功破译四地星穹铭文（ → → → ）并获得 +${TREASURE_REWARD_COINS} 蜜罐币秘宝奖励！`}
                    </p>
                    {huntState.solvedAt && (
                      <p className="mt-0.5 text-[11px] font-bold text-[#754a26]">
                        解锁时刻：{formatSolvedDate(huntState.solvedAt)}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
