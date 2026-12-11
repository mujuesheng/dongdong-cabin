import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Compass,
  Lock,
  Sparkles,
  Trophy,
  Unlock,
  X,
} from 'lucide-react';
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
  '🌸': '樱花',
  '🚂': '列车',
  '🏮': '灯火',
  '🌿': '花房',
  '🌙': '弯月',
  '⭐': '星辰',
};

const ORDER_BADGES = ['线索 ①', '线索 ②', '线索 ③', '线索 ④'] as const;
const DEFAULT_UNSOLVED_DIAL: readonly number[] = [4, 5, 4, 5]; // ['🌙', '⭐', '🌙', '⭐']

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
          ? '星穹秘宝机关已开启，星辉依然在花房深处闪耀！'
          : `星穹四象共鸣成功！开启秘宝宝箱，获得 +${result.coinsEarned} 🍯 蜜罐币！`,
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-4"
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
          0%, 100% { box-shadow: 0 0 0 0 rgba(245, 158, 11, 0.32), inset 0 0 18px rgba(254, 240, 138, 0.45); }
          50% { box-shadow: 0 0 24px 4px rgba(245, 158, 11, 0.52), inset 0 0 26px rgba(254, 240, 138, 0.72); }
        }
        .treasure-dial-shake {
          animation: treasureDialShake 0.48s cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
        }
        .treasure-chest-glow {
          animation: treasureGlowPulse 2.4s ease-in-out infinite;
        }
      `}</style>

      <div
        className="stardew-wood relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl"
        onClick={(e) => e.stopPropagation()}
        style={{
          background:
            'radial-gradient(circle at 18% 12%, #fff5d6 0%, #f7e1b1 45%, #e8c483 100%)',
        }}
      >
        {/* Decorative parchment corner nails */}
        <span className="pointer-events-none absolute left-2.5 top-2.5 h-2.5 w-2.5 rounded-full border border-[#593318] bg-[#d9a441] shadow-inner" />
        <span className="pointer-events-none absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full border border-[#593318] bg-[#d9a441] shadow-inner" />
        <span className="pointer-events-none absolute bottom-2.5 left-2.5 h-2.5 w-2.5 rounded-full border border-[#593318] bg-[#d9a441] shadow-inner" />
        <span className="pointer-events-none absolute bottom-2.5 right-2.5 h-2.5 w-2.5 rounded-full border border-[#593318] bg-[#d9a441] shadow-inner" />

        {/* Top Banner */}
        <div className="relative shrink-0 border-b-2 border-[#8c5a2b]/60 bg-gradient-to-r from-[#5a3217] via-[#73401c] to-[#5a3217] px-4 py-3.5 text-[#fef3d0] sm:px-5 sm:py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/60 bg-amber-500/25 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-amber-200">
                  <Compass className="h-3.5 w-3.5" />
                  第二章 · 四地联动谜题
                </span>
                {huntState.solved && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-yellow-300 bg-gradient-to-r from-amber-400 to-yellow-300 px-2.5 py-0.5 text-xs font-extrabold text-[#451a03] shadow-sm">
                    🌟 星穹寻宝大师
                  </span>
                )}
              </div>
              <h2 className="mt-1.5 flex items-center gap-2 text-lg font-black tracking-wide text-[#fff7dc] sm:text-xl">
                <span>🗺️</span>
                <span>《星穹秘宝 · 四地联动藏宝图》</span>
              </h2>
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-[#d4a359] bg-[#3f220e] text-[#fde68a] transition hover:bg-[#5c3317]"
              aria-label="关闭藏宝图"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Progress & Reward Strip */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/35 bg-black/25 px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-bold text-amber-200">
                已搜集 {foundCount}/{totalClues} 条星穹线索
              </span>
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
                      className={`inline-flex h-5 w-5 items-center justify-center rounded-full border text-[11px] transition ${
                        found
                          ? 'border-yellow-300 bg-amber-400/90 text-[#451a03] shadow-sm'
                          : 'border-amber-200/35 bg-amber-950/60 text-amber-200/45'
                      }`}
                    >
                      {found ? clue.symbol : '?'}
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-lg border border-amber-300/50 bg-amber-500/20 px-2.5 py-1 font-bold text-yellow-200">
                <Trophy className="h-3.5 w-3.5 text-yellow-300" />
                {huntState.solved
                  ? `已领取 +${TREASURE_REWARD_COINS} 🍯 · 钱包 ${walletCoins} 🍯`
                  : `解开星穹机关即得 +${TREASURE_REWARD_COINS} 🍯 蜜罐币！`}
              </span>
            </div>
          </div>
        </div>

        {/* Scrollable Parchment Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden px-4 py-4 sm:px-5">
          {/* Illustrated Treasure Trail Ribbon */}
          <div className="relative overflow-hidden rounded-xl border-2 border-[#a8753e]/70 bg-[#fbf0d4]/85 px-3 py-2.5 shadow-inner">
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
                      {found ? clue.symbol : '❓'}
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
                  className={`relative min-w-0 overflow-hidden rounded-xl border-2 p-3.5 transition ${
                    found
                      ? 'border-[#b4691e] bg-gradient-to-br from-[#fffbeb] via-[#fef3c7] to-[#fde68a]/85 shadow-md'
                      : 'border-[#9c7244]/75 bg-gradient-to-br from-[#e9d5ab]/90 via-[#dfc592]/90 to-[#d4b47c]/90 shadow-inner'
                  }`}
                >
                  {/* Subtle fog overlay for unfound cards */}
                  {!found && (
                    <div
                      className="pointer-events-none absolute inset-0 opacity-35"
                      style={{
                        backgroundImage:
                          'repeating-linear-gradient(135deg, rgba(120,82,42,0.14) 0px, rgba(120,82,42,0.14) 6px, transparent 6px, transparent 14px)',
                      }}
                    />
                  )}

                  {/* Card Header */}
                  <div className="relative flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-md border px-1.5 py-0.5 text-[11px] font-extrabold ${
                            found
                              ? 'border-amber-700/50 bg-amber-200/90 text-amber-950'
                              : 'border-[#7c5630]/50 bg-[#cbb082]/80 text-[#4e3116]'
                          }`}
                        >
                          {ORDER_BADGES[clue.orderIndex] ?? `线索 ${clue.orderIndex + 1}`}
                        </span>
                        <span className="text-xs font-bold text-[#6e4219]">
                          📍 {clue.zoneName}
                        </span>
                      </div>
                      <h3 className="mt-1 text-sm font-black text-[#3d2210]">
                        {clue.title}
                      </h3>
                    </div>

                    {/* Wax Seal Medallion */}
                    {found ? (
                      <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-[#991b1b] bg-gradient-to-br from-[#dc2626] via-[#b91c1c] to-[#7f1d1d] text-xl shadow-md">
                        <span className="drop-shadow">{clue.symbol}</span>
                        <span
                          className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#fffbeb] bg-emerald-600 text-white shadow"
                          title="线索已破译"
                        >
                          <Check className="h-3 w-3 stroke-[3]" />
                        </span>
                      </div>
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-[#825832] bg-[#cbb181]/80 text-[#6e4722] shadow-inner">
                        <Lock className="h-4 w-4" />
                      </div>
                    )}
                  </div>

                  {/* Card Body */}
                  {found ? (
                    <div className="relative mt-2.5 rounded-lg border border-amber-700/30 bg-[#fffdf4]/85 px-3 py-2 text-xs leading-relaxed text-[#45240e]">
                      <div className="mb-1 flex items-center gap-1 text-[11px] font-bold text-amber-800">
                        <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                        <span>金漆火漆印 · 已破译铭文</span>
                      </div>
                      <p className="font-semibold">{clue.clueText}</p>
                    </div>
                  ) : (
                    <div className="relative mt-2.5 space-y-2.5">
                      <div className="rounded-lg border border-dashed border-[#8a5d32]/55 bg-[#f7ebd1]/65 px-3 py-2 text-xs leading-relaxed text-[#5c3b1e]">
                        <div className="mb-0.5 text-[11px] font-bold text-[#7c4d20]">
                          🌫️ 迷雾线索提示
                        </div>
                        <p>{clue.hint}</p>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-[#6e4a28]">
                          尚未发现铭文符号
                        </span>
                        {onJumpToZone && (
                          <button
                            type="button"
                            onClick={() => handleJump(clue)}
                            className="stardew-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-extrabold"
                          >
                            <span>🧭 前往探索</span>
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
          <div className="relative overflow-hidden rounded-2xl border-2 border-[#78451d] bg-gradient-to-b from-[#4a2811] via-[#3b1f0d] to-[#2c1609] p-4 text-[#fef3d0] shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-400/50 bg-amber-500/20 text-amber-300">
                  {huntState.solved ? (
                    <Unlock className="h-4 w-4" />
                  ) : (
                    <Lock className="h-4 w-4" />
                  )}
                </span>
                <div>
                  <h3 className="text-sm font-black tracking-wide text-amber-100">
                    星穹四象机关锁
                  </h3>
                  <p className="text-[11px] text-amber-200/80">
                    {huntState.solved
                      ? '四象星环已对齐，秘宝金箱永恒开启！'
                      : '点击下方 4 个星盘转轮切换符文，按铭文 ①→②→③→④ 顺序对齐后转动机关'}
                  </p>
                </div>
              </div>

              {!huntState.solved && (
                <span className="rounded-md border border-amber-400/30 bg-amber-950/60 px-2 py-1 text-[11px] text-amber-200/85">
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
                  className={`group relative flex min-w-0 flex-col items-center justify-center rounded-xl border-2 px-2 py-3 transition ${
                    huntState.solved
                      ? 'cursor-default border-yellow-300 bg-gradient-to-b from-amber-500/35 to-amber-900/50 shadow-[0_0_16px_rgba(251,191,36,0.3)]'
                      : 'cursor-pointer border-[#c48b3f] bg-gradient-to-b from-[#693a1a] to-[#47240e] hover:-translate-y-0.5 hover:border-yellow-300 hover:brightness-110 active:translate-y-0.5'
                  }`}
                  aria-label={`星盘第 ${slotIdx + 1} 位，当前符文 ${SYMBOL_LABELS[sym]}`}
                >
                  <span className="text-[10px] font-bold tracking-wider text-amber-300/85">
                    序列第 {slotIdx + 1} 位
                  </span>
                  <div
                    className={`mt-1.5 flex h-12 w-12 items-center justify-center rounded-full border-2 text-2xl shadow-inner sm:h-14 sm:w-14 sm:text-3xl ${
                      huntState.solved
                        ? 'border-yellow-200 bg-amber-300/25'
                        : 'border-amber-400/70 bg-[#271206] group-hover:border-yellow-200'
                    }`}
                  >
                    <span className="select-none">{sym}</span>
                  </div>
                  <span className="mt-1.5 text-xs font-bold text-amber-100">
                    {SYMBOL_LABELS[sym]}
                  </span>
                  {!huntState.solved && (
                    <span className="mt-0.5 text-[10px] text-amber-300/60 group-hover:text-amber-200">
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
                  className="stardew-btn inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-black tracking-wide sm:w-auto sm:min-w-[240px]"
                >
                  <span>✨ 转动星穹机关</span>
                </button>

                {feedback && feedback.type === 'error' && (
                  <div className="w-full rounded-lg border border-rose-400/50 bg-rose-950/60 px-3 py-2 text-center text-xs font-medium text-rose-200">
                    ⚠️ {feedback.text}
                  </div>
                )}
              </div>
            ) : (
              <div className="treasure-chest-glow mt-4 overflow-hidden rounded-xl border-2 border-yellow-300 bg-gradient-to-r from-[#fef08a] via-[#fde047] to-[#fbbf24] p-4 text-[#451a03]">
                <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:text-left">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-[#78350f] bg-gradient-to-br from-[#fffbeb] to-[#fde68a] text-4xl shadow-md">
                    <span className="anim-bob inline-block">🎁</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                      <span className="text-base font-black text-[#451a03]">
                        🎉 星穹秘宝宝箱已开启！
                      </span>
                      <span className="rounded-full border border-[#78350f]/40 bg-[#451a03] px-2.5 py-0.5 text-[11px] font-extrabold text-yellow-300">
                        🌟 星穹寻宝大师
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-bold text-[#713f12]">
                      {justSolvedCoins && justSolvedCoins > 0
                        ? `恭喜解开四地联动星穹机关！+${justSolvedCoins} 🍯 蜜罐币已存入小镇钱包（当前余额：${walletCoins} 🍯）！`
                        : `你已成功破译四地星穹铭文（🌸 → 🚂 → 🏮 → 🌿）并获得 +${TREASURE_REWARD_COINS} 🍯 蜜罐币秘宝奖励！`}
                    </p>
                    {huntState.solvedAt && (
                      <p className="mt-0.5 text-[11px] font-medium text-[#78350f]/80">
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
