import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Gift, Sparkles, Star, X } from 'lucide-react';
import {
  GACHA_ITEMS,
  TOWN_RARITY_META,
  getTownHoneyCoins,
  loadTownMeta,
  spinGachapon,
  type GachaItemDef,
  type RarityTier,
  type TownMetaState,
} from '../lib/townEconomy';
import { soundEngine } from '../lib/sound';

export interface GachaponModalProps {
  open: boolean;
  onClose: () => void;
  onOpen3DViewer?: (itemId?: string) => void;
}

interface PullPrize {
  item: GachaItemDef;
  isNew: boolean;
  pullIndex: number;
}

type ShelfFilter = 'all' | 'owned' | 'missing' | 'high';

const SINGLE_COST = 15;
const MULTI_COUNT = 5;
const MULTI_COST = 70; // 5 × 14 = 70 (save 5 coins!)
const MULTI_UNIT_COST = 14;
const SPIN_DURATION_MS = 750;

const DOME_CAPSULES: ReadonlyArray<{
  cx: number;
  cy: number;
  top: string;
  bottom: string;
  rot: number;
  delay: number;
}> = [
  { cx: 56, cy: 102, top: '#f43f5e', bottom: '#fff1f2', rot: -18, delay: 0 },
  { cx: 82, cy: 105, top: '#38bdf8', bottom: '#f0f9ff', rot: 22, delay: 40 },
  { cx: 108, cy: 104, top: '#fbbf24', bottom: '#fefce8', rot: -10, delay: 80 },
  { cx: 134, cy: 102, top: '#a855f7', bottom: '#faf5ff', rot: 28, delay: 20 },
  { cx: 46, cy: 84, top: '#34d399', bottom: '#ecfdf5', rot: 14, delay: 60 },
  { cx: 70, cy: 86, top: '#fb923c', bottom: '#fff7ed', rot: -26, delay: 100 },
  { cx: 96, cy: 86, top: '#ec4899', bottom: '#fdf2f8', rot: 12, delay: 30 },
  { cx: 122, cy: 86, top: '#60a5fa', bottom: '#eff6ff', rot: -15, delay: 70 },
  { cx: 144, cy: 84, top: '#facc15', bottom: '#fefce8', rot: 24, delay: 50 },
  { cx: 58, cy: 66, top: '#c084fc', bottom: '#faf5ff', rot: -20, delay: 90 },
  { cx: 84, cy: 68, top: '#fb7185', bottom: '#fff1f2', rot: 16, delay: 10 },
  { cx: 110, cy: 67, top: '#2dd4bf', bottom: '#f0fdfa', rot: -24, delay: 55 },
  { cx: 134, cy: 66, top: '#f97316', bottom: '#fff7ed', rot: 19, delay: 85 },
  { cx: 74, cy: 50, top: '#fbbf24', bottom: '#fffbeb', rot: -8, delay: 45 },
  { cx: 100, cy: 49, top: '#38bdf8', bottom: '#f0f9ff', rot: 25, delay: 75 },
  { cx: 122, cy: 52, top: '#f472b6', bottom: '#fdf2f8', rot: -14, delay: 25 },
];

function getCapsuleColorForRarity(rarity: RarityTier): { top: string; bottom: string } {
  switch (rarity) {
    case 'legendary':
      return { top: '#fbbf24', bottom: '#fef08a' };
    case 'epic':
      return { top: '#a855f7', bottom: '#f3e8ff' };
    case 'rare':
      return { top: '#38bdf8', bottom: '#e0f2fe' };
    default:
      return { top: '#fb7185', bottom: '#fff1f2' };
  }
}

/** Crisp illustrated pixel Gachapon machine SVG with dome shake, crank spin & capsule drop */
function PixelGachaponMachine({
  isSpinning,
  dropRarity,
  showDroppedCapsule,
}: {
  isSpinning: boolean;
  dropRarity: RarityTier;
  showDroppedCapsule: boolean;
}) {
  const dropColors = getCapsuleColorForRarity(dropRarity);

  return (
    <div className="relative flex items-center justify-center select-none">
      <svg
        width="190"
        height="244"
        viewBox="0 0 190 244"
        className={`pixel-art overflow-visible drop-shadow-[0_6px_0_rgba(40,20,8,0.35)] ${
          isSpinning ? 'gacha-machine-shake' : ''
        }`}
        aria-hidden="true"
      >
        {/* Warm Festive Night-Market Glow Behind Dome */}
        <defs>
          <radialGradient id="gachaDomeGlow" cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor="#fef9c3" stopOpacity="0.65" />
            <stop offset="70%" stopColor="#bae6fd" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.08" />
          </radialGradient>
          <linearGradient id="gachaBodyRed" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ef4444" />
            <stop offset="55%" stopColor="#dc2626" />
            <stop offset="100%" stopColor="#991b1b" />
          </linearGradient>
          <linearGradient id="gachaGoldTrim" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#f59e0b" />
            <stop offset="50%" stopColor="#fde047" />
            <stop offset="100%" stopColor="#d97706" />
          </linearGradient>
        </defs>

        {/* Top Lantern Finial & Canopy Roof */}
        <rect x="86" y="4" width="18" height="8" rx="3" fill="#fbbf24" stroke="#593318" strokeWidth="3" />
        <rect x="46" y="11" width="98" height="20" rx="6" fill="url(#gachaBodyRed)" stroke="#593318" strokeWidth="3" />
        <rect x="52" y="15" width="86" height="12" rx="3" fill="#451a03" />
        {/* Marquee Bulbs */}
        {[60, 76, 95, 114, 130].map((bx, idx) => (
          <circle
            key={bx}
            cx={bx}
            cy="21"
            r="3"
            fill={idx % 2 === 0 ? '#fde047' : '#fb7185'}
            className={isSpinning ? 'animate-ping' : 'anim-pulse-soft'}
          />
        ))}

        {/* Glass Dome Backing */}
        <rect
          x="28"
          y="30"
          width="134"
          height="92"
          rx="26"
          fill="#e0f2fe"
          stroke="#593318"
          strokeWidth="3.5"
        />
        <rect x="33" y="35" width="124" height="82" rx="22" fill="url(#gachaDomeGlow)" />

        {/* Colorful Capsules Inside Dome */}
        {DOME_CAPSULES.map((cap, idx) => (
          <g
            key={idx}
            className={isSpinning ? 'gacha-capsule-rattle' : ''}
            style={
              isSpinning
                ? { animationDelay: `${cap.delay}ms`, transformOrigin: `${cap.cx}px ${cap.cy}px` }
                : undefined
            }
          >
            <g transform={`translate(${cap.cx}, ${cap.cy}) rotate(${cap.rot})`}>
              <circle cx="0" cy="0" r="11" fill={cap.bottom} stroke="#3d2210" strokeWidth="2" />
              <path d="M -11 0 A 11 11 0 0 1 11 0 Z" fill={cap.top} stroke="#3d2210" strokeWidth="2" />
              <line x1="-10" y1="0" x2="10" y2="0" stroke="#3d2210" strokeWidth="1.8" />
              <circle cx="-4" cy="-4" r="2.2" fill="rgba(255,255,255,0.65)" />
            </g>
          </g>
        ))}

        {/* Glass Specular Reflection */}
        <path
          d="M 42 46 Q 40 66 44 88"
          fill="none"
          stroke="rgba(255,255,255,0.75)"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <circle cx="45" cy="98" r="2.5" fill="rgba(255,255,255,0.75)" />

        {/* Gold Collar Belt */}
        <rect x="24" y="118" width="142" height="12" rx="4" fill="url(#gachaGoldTrim)" stroke="#593318" strokeWidth="3" />

        {/* Lower Red Arcade Cabinet Body */}
        <rect x="30" y="130" width="130" height="96" rx="10" fill="url(#gachaBodyRed)" stroke="#593318" strokeWidth="3.5" />
        {/* Cabinet Panel Highlight */}
        <rect x="38" y="138" width="114" height="80" rx="6" fill="#b91c1c" opacity="0.55" />

        {/* Coin Slot Plate (Left) */}
        <rect x="44" y="146" width="26" height="32" rx="4" fill="#fef3c7" stroke="#593318" strokeWidth="2.5" />
        <rect x="54" y="152" width="6" height="16" rx="2" fill="#3d2210" />
        <text x="57" y="175" textAnchor="middle" fontSize="8" fontWeight="900" fill="#92400e">
          15
        </text>

        {/* Silver Crank Dial (Center-Right) */}
        <circle cx="114" cy="162" r="20" fill="#fde68a" stroke="#593318" strokeWidth="3" />
        <circle cx="114" cy="162" r="14" fill="#f8fafc" stroke="#64748b" strokeWidth="2" />
        <g
          className={isSpinning ? 'gacha-crank-spin' : ''}
          style={{ transformOrigin: '114px 162px' }}
        >
          <rect
            x="98"
            y="157"
            width="32"
            height="10"
            rx="4"
            fill="url(#gachaGoldTrim)"
            stroke="#593318"
            strokeWidth="2.5"
          />
          <circle cx="114" cy="162" r="4" fill="#fffbeb" stroke="#593318" strokeWidth="2" />
        </g>

        {/* Bottom Dispenser Chute */}
        <rect x="52" y="188" width="86" height="30" rx="6" fill="#271409" stroke="#593318" strokeWidth="3" />
        <rect x="58" y="192" width="74" height="8" rx="2" fill="#451a03" opacity="0.85" />

        {/* Dropped Capsule Popping into Chute */}
        {showDroppedCapsule && (
          <g className="gacha-capsule-drop" transform="translate(95, 206)">
            <circle cx="0" cy="0" r="11" fill={dropColors.bottom} stroke="#3d2210" strokeWidth="2.2" />
            <path d="M -11 0 A 11 11 0 0 1 11 0 Z" fill={dropColors.top} stroke="#3d2210" strokeWidth="2.2" />
            <line x1="-10" y1="0" x2="10" y2="0" stroke="#3d2210" strokeWidth="2" />
            <circle cx="-4" cy="-4" r="2.2" fill="rgba(255,255,255,0.8)" />
          </g>
        )}

        {/* Sturdy Wooden / Metal Feet */}
        <rect x="36" y="226" width="24" height="12" rx="4" fill="#593318" />
        <rect x="130" y="226" width="24" height="12" rx="4" fill="#593318" />
      </svg>
    </div>
  );
}

export function GachaponModal({ open, onClose, onOpen3DViewer }: GachaponModalProps) {
  const [coins, setCoins] = useState<number>(0);
  const [meta, setMeta] = useState<TownMetaState>(() => loadTownMeta());
  const [isSpinning, setIsSpinning] = useState<boolean>(false);
  const [revealedPrizes, setRevealedPrizes] = useState<PullPrize[]>([]);
  const [focusedPrizeIdx, setFocusedPrizeIdx] = useState<number>(0);
  const [selectedShelfItem, setSelectedShelfItem] = useState<GachaItemDef | null>(null);
  const [filter, setFilter] = useState<ShelfFilter>('all');
  const [lowCoinNotice, setLowCoinNotice] = useState<string | null>(null);

  const timersRef = useRef<number[]>([]);
  const openRef = useRef(open);
  openRef.current = open;

  const clearAllTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const handleClose = useCallback(() => {
    clearAllTimers();
    setIsSpinning(false);
    soundEngine.playClick();
    onClose();
  }, [clearAllTimers, onClose]);

  // Refresh balance & collection when modal opens; clean up on close
  useEffect(() => {
    if (open) {
      setCoins(getTownHoneyCoins());
      setMeta(loadTownMeta());
      setIsSpinning(false);
      setLowCoinNotice(null);
    } else {
      clearAllTimers();
      setIsSpinning(false);
    }
  }, [open, clearAllTimers]);

  useEffect(() => {
    return () => clearAllTimers();
  }, [clearAllTimers]);

  // Escape key closes modal
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, handleClose]);

  const triggerSpin = useCallback(
    (mode: 'single' | 'multi') => {
      if (isSpinning) return;
      const needed = mode === 'single' ? SINGLE_COST : MULTI_COST;
      const latestCoins = getTownHoneyCoins();
      setCoins(latestCoins);

      if (latestCoins < needed) {
        soundEngine.playHurt();
        setLowCoinNotice(
          `蜜罐币还差 ${needed - latestCoins} 🍯！去鱼塘钓鱼、农场种菜或温泉观星即可快速赚取~`
        );
        return;
      }

      setLowCoinNotice(null);
      clearAllTimers();

      // Commit pulls immediately so coins/prizes are atomically persisted even if closed mid-animation
      const pulls: PullPrize[] = [];
      let remainingCoins = latestCoins;

      if (mode === 'single') {
        const res = spinGachapon(SINGLE_COST);
        if (!res.ok || !res.item) {
          setCoins(res.coinsLeft);
          return;
        }
        remainingCoins = res.coinsLeft;
        pulls.push({ item: res.item, isNew: Boolean(res.isNew), pullIndex: 0 });
      } else {
        for (let i = 0; i < MULTI_COUNT; i++) {
          const res = spinGachapon(MULTI_UNIT_COST);
          if (!res.ok || !res.item) break;
          remainingCoins = res.coinsLeft;
          pulls.push({ item: res.item, isNew: Boolean(res.isNew), pullIndex: i });
        }
      }

      if (pulls.length === 0) return;

      // Update coins immediately, defer cabinet/prize reveal until 750ms shake finishes
      setCoins(remainingCoins);
      setRevealedPrizes([]);
      setFocusedPrizeIdx(0);
      setIsSpinning(true);

      // Energetic mechanical ratchet audio clicks during the 750ms spin
      soundEngine.playClick();
      const clickSchedule = [140, 290, 440, 590];
      for (let i = 0; i < clickSchedule.length; i++) {
        const tid = window.setTimeout(() => {
          if (!openRef.current) return;
          soundEngine.playGachaCrank();
        }, clickSchedule[i]);
        timersRef.current.push(tid);
      }

      const finishTimer = window.setTimeout(() => {
        timersRef.current = [];
        if (!openRef.current) return;
        setIsSpinning(false);
        setRevealedPrizes(pulls);
        // Auto-focus highest-rarity prize in 5-pull showcase
        const tierRank: Record<RarityTier, number> = {
          common: 0,
          rare: 1,
          epic: 2,
          legendary: 3,
        };
        let bestIdx = 0;
        for (let i = 1; i < pulls.length; i++) {
          if (tierRank[pulls[i].item.rarity] > tierRank[pulls[bestIdx].item.rarity]) {
            bestIdx = i;
          }
        }
        setFocusedPrizeIdx(bestIdx);
        setMeta(loadTownMeta());

        const hasHighOrNew = pulls.some(
          (p) => p.isNew || p.item.rarity === 'epic' || p.item.rarity === 'legendary'
        );
        if (hasHighOrNew) {
          soundEngine.playSecretUnlock();
        } else {
          soundEngine.playHeal();
        }
      }, SPIN_DURATION_MS);

      timersRef.current.push(finishTimer);
    },
    [isSpinning, clearAllTimers]
  );

  const ownedUniqueCount = useMemo(
    () => GACHA_ITEMS.filter((item) => (meta.gachaOwned[item.id] ?? 0) > 0).length,
    [meta.gachaOwned]
  );

  const filteredShelfItems = useMemo(() => {
    return GACHA_ITEMS.filter((item) => {
      const owned = (meta.gachaOwned[item.id] ?? 0) > 0;
      if (filter === 'owned') return owned;
      if (filter === 'missing') return !owned;
      if (filter === 'high') return item.rarity === 'epic' || item.rarity === 'legendary';
      return true;
    });
  }, [filter, meta.gachaOwned]);

  const topDropRarity: RarityTier = useMemo(() => {
    if (revealedPrizes.length === 0) return 'rare';
    const rank: Record<RarityTier, number> = { common: 0, rare: 1, epic: 2, legendary: 3 };
    return revealedPrizes.reduce<RarityTier>(
      (best, p) => (rank[p.item.rarity] > rank[best] ? p.item.rarity : best),
      'common'
    );
  }, [revealedPrizes]);

  if (!open) return null;

  const focusedPrize = revealedPrizes[focusedPrizeIdx] ?? revealedPrizes[0] ?? null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs sm:p-5"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="风语酒馆幸运扭蛋机"
    >
      {/* Scoped keyframes for capsule shake, rattle, crank spin, drop & pop reveal */}
      <style>{`
        @keyframes gachaMachineShake {
          0%, 100% { transform: translate(0, 0) rotate(0deg); }
          15% { transform: translate(-4px, -2px) rotate(-2.4deg); }
          30% { transform: translate(4px, 1px) rotate(2.4deg); }
          45% { transform: translate(-4px, 2px) rotate(-2deg); }
          60% { transform: translate(4px, -2px) rotate(2deg); }
          75% { transform: translate(-3px, 1px) rotate(-1.5deg); }
          90% { transform: translate(2px, -1px) rotate(1deg); }
        }
        @keyframes gachaCapsuleRattle {
          0%, 100% { transform: translate(0, 0); }
          25% { transform: translate(-4px, -6px); }
          50% { transform: translate(4px, -3px); }
          75% { transform: translate(-2px, -7px); }
        }
        @keyframes gachaCrankSpin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes gachaCapsuleDrop {
          0% { transform: translate(95px, 178px) scale(0.6); opacity: 0; }
          55% { transform: translate(95px, 210px) scale(1.08); opacity: 1; }
          78% { transform: translate(95px, 202px) scale(0.95); opacity: 1; }
          100% { transform: translate(95px, 206px) scale(1); opacity: 1; }
        }
        @keyframes gachaPrizePop {
          0% { transform: scale(0.72) translateY(10px); opacity: 0; }
          65% { transform: scale(1.05) translateY(-2px); opacity: 1; }
          100% { transform: scale(1) translateY(0); opacity: 1; }
        }
        .gacha-machine-shake { animation: gachaMachineShake 0.28s ease-in-out infinite; }
        .gacha-capsule-rattle { animation: gachaCapsuleRattle 0.24s ease-in-out infinite; }
        .gacha-crank-spin { animation: gachaCrankSpin 0.72s cubic-bezier(0.3, 0.7, 0.4, 1.1) infinite; }
        .gacha-capsule-drop { animation: gachaCapsuleDrop 0.36s ease-out forwards; }
        .gacha-prize-pop { animation: gachaPrizePop 0.36s cubic-bezier(0.22, 1, 0.36, 1) both; }
      `}</style>

      <div
        className="stardew-wood flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-[#c89454] bg-gradient-to-r from-[#f8dfac] via-[#fae7bf] to-[#f8dfac] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#593318] bg-[#fee2e2] text-xl shadow-[0_2px_0_0_#593318]">
              🏮
            </div>
            <div>
              <h2 className="text-base font-black text-[#3d2210] sm:text-lg">
                🏮 风语酒馆 · 幸运扭蛋机
              </h2>
              <p className="text-[11px] font-semibold text-[#754822] sm:text-xs">
                转动像素摇杆，抽取 16 款限定毛绒玩偶与小镇纪念品！
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onOpen3DViewer && (
              <button
                type="button"
                onClick={() => {
                  clearAllTimers();
                  setIsSpinning(false);
                  soundEngine.playClick();
                  onClose();
                  onOpen3DViewer(focusedPrize?.item.id ?? 'avatar');
                }}
                className="inline-flex items-center gap-1 rounded-xl border-2 border-indigo-400 bg-gradient-to-r from-indigo-600 to-fuchsia-600 px-3 py-1 text-xs font-black text-white shadow-sm transition hover:brightness-110"
              >
                <span>🧊</span>
                <span>3D 旋转展柜</span>
              </button>
            )}
            <div className="stardew-tag flex items-center gap-1.5 rounded-xl px-3 py-1 text-xs font-black sm:text-sm">
              <span>🍯</span>
              <span>{coins}</span>
              <span className="hidden text-[11px] font-bold text-[#754822] sm:inline">蜜罐币</span>
            </div>
            <span className="hidden rounded-lg border border-[#c89454] bg-[#fff5d6] px-2.5 py-1 text-[11px] font-extrabold text-[#6e421f] sm:inline-block">
              累计扭蛋 {meta.gachaSpins} 次
            </span>
            <button
              type="button"
              onClick={handleClose}
              className="rounded-lg p-1.5 text-[#593318] transition-colors hover:bg-[#593318]/10"
              aria-label="关闭扭蛋机弹窗"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overflow-x-hidden bg-[#fbf3df] p-4 sm:p-5">
          {/* Top Stage: Pixel Machine + Prize Reveal */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[268px_1fr]">
            {/* Left: Illustrated Pixel Gachapon Machine & Spin Buttons */}
            <div className="flex flex-col items-center justify-between rounded-2xl border-2 border-[#b98344] bg-gradient-to-b from-[#3b1c26] via-[#2c1522] to-[#1e101c] p-4 text-amber-50 shadow-[inset_0_0_24px_rgba(251,191,36,0.14)]">
              <div className="mb-1 flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-500/15 px-3 py-0.5 text-[11px] font-black text-amber-200">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                <span>夜市限定 · 100% 有奖</span>
              </div>

              <PixelGachaponMachine
                isSpinning={isSpinning}
                dropRarity={topDropRarity}
                showDroppedCapsule={!isSpinning && revealedPrizes.length > 0}
              />

              {/* Spin Controls */}
              <div className="mt-3 w-full space-y-2">
                <button
                  type="button"
                  disabled={isSpinning || coins < SINGLE_COST}
                  onClick={() => triggerSpin('single')}
                  className={`stardew-btn flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-black ${
                    isSpinning || coins < SINGLE_COST ? 'cursor-not-allowed opacity-55' : ''
                  }`}
                >
                  <span>{isSpinning ? '🌀 扭蛋滚动中...' : '🎰 扭一次 (15 🍯)'}</span>
                </button>

                <button
                  type="button"
                  disabled={isSpinning || coins < MULTI_COST}
                  onClick={() => triggerSpin('multi')}
                  className={`flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-[#593318] bg-gradient-to-b from-[#f472b6] to-[#db2777] px-3 py-2.5 text-sm font-black text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.4),0_3px_0_0_#593318] transition-all ${
                    isSpinning || coins < MULTI_COST
                      ? 'cursor-not-allowed opacity-55'
                      : 'hover:brightness-110 active:translate-y-0.5 active:shadow-[0_1px_0_0_#593318]'
                  }`}
                >
                  <span>✨ 五连抽 (70 🍯)</span>
                  <span className="rounded-md bg-amber-300 px-1.5 py-0.5 text-[10px] font-black text-[#3d2210]">
                    省 5 🍯
                  </span>
                </button>

                <div className="pt-1 text-center text-[10px] font-semibold text-amber-200/80">
                  概率：普通 52% · 稀有 30% · 史诗 14% · 传说 4%
                </div>
              </div>
            </div>

            {/* Right: Prize Reveal Showcase */}
            <div className="flex min-w-0 flex-col justify-between rounded-2xl border-2 border-[#d4a66a] bg-[#fffaf0] p-4">
              {lowCoinNotice && (
                <div className="mb-3 rounded-xl border border-amber-500/60 bg-amber-100 px-3 py-2 text-xs font-bold text-amber-950">
                  🍯 {lowCoinNotice}
                </div>
              )}

              {isSpinning ? (
                /* 750ms Energetic Capsule Shake & Drop Stage */
                <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
                  <div className="gacha-machine-shake relative flex h-24 w-24 items-center justify-center rounded-full border-4 border-[#593318] bg-gradient-to-b from-rose-400 via-rose-400 to-amber-50 shadow-[0_6px_0_0_rgba(89,51,24,0.28)]">
                    <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 bg-[#593318]" />
                    <div className="relative z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#593318] bg-amber-200 text-sm font-black text-[#3d2210]">
                      ?
                    </div>
                  </div>
                  <div className="mt-4 text-base font-black text-[#3d2210]">
                    咔嗒咔嗒……扭蛋滚出中！
                  </div>
                  <p className="mt-1 text-xs font-semibold text-[#754822]">
                    会开出传说隐藏款吗？屏住呼吸！
                  </p>
                </div>
              ) : revealedPrizes.length === 1 && focusedPrize ? (
                /* Single Pull Dramatic Reveal Card */
                <div
                  key={`${focusedPrize.item.id}-${meta.gachaSpins}`}
                  className="gacha-prize-pop flex flex-1 flex-col items-center justify-center rounded-xl border-[3px] p-5 text-center"
                  style={{
                    borderColor: TOWN_RARITY_META[focusedPrize.item.rarity].borderColor,
                    background: `radial-gradient(circle at 50% 25%, ${TOWN_RARITY_META[focusedPrize.item.rarity].color}28, #fffdf6 72%)`,
                    boxShadow: `0 0 22px ${TOWN_RARITY_META[focusedPrize.item.rarity].color}45`,
                  }}
                >
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <span
                      className="rounded-lg border px-2.5 py-0.5 text-xs font-black"
                      style={{
                        backgroundColor: TOWN_RARITY_META[focusedPrize.item.rarity].bgColor,
                        borderColor: TOWN_RARITY_META[focusedPrize.item.rarity].borderColor,
                        color: TOWN_RARITY_META[focusedPrize.item.rarity].textColor,
                      }}
                    >
                      {TOWN_RARITY_META[focusedPrize.item.rarity].label}
                    </span>
                    {focusedPrize.isNew ? (
                      <span className="animate-bounce rounded-lg border-2 border-amber-700 bg-gradient-to-r from-amber-300 to-yellow-200 px-2.5 py-0.5 text-xs font-black text-amber-950">
                        ✨ 新收藏!
                      </span>
                    ) : (
                      <span className="rounded-lg border border-[#c89454] bg-[#f7e7c4] px-2 py-0.5 text-[11px] font-bold text-[#6e421f]">
                        已拥有 ×{meta.gachaOwned[focusedPrize.item.id] ?? 1}
                      </span>
                    )}
                  </div>

                  {/* Prize Pedestal */}
                  <div
                    className="mt-4 flex h-24 w-24 items-center justify-center rounded-2xl border-[3px] text-5xl shadow-inner"
                    style={{
                      borderColor: TOWN_RARITY_META[focusedPrize.item.rarity].borderColor,
                      backgroundColor: `${TOWN_RARITY_META[focusedPrize.item.rarity].bgColor}`,
                      boxShadow: `0 0 20px ${TOWN_RARITY_META[focusedPrize.item.rarity].color}66`,
                    }}
                  >
                    <span className="anim-bob">{focusedPrize.item.emoji}</span>
                  </div>

                  <h3 className="mt-3.5 text-lg font-black text-[#3d2210]">
                    {focusedPrize.item.name}
                  </h3>
                  <p className="mt-1 max-w-md text-xs leading-relaxed font-medium text-[#6e421f]">
                    {focusedPrize.item.desc}
                  </p>
                  <p className="mt-2 rounded-lg border border-[#e3c898] bg-[#fff5dc] px-3 py-1.5 text-xs font-bold italic text-[#7c4a1d]">
                    {focusedPrize.item.flavor}
                  </p>
                </div>
              ) : revealedPrizes.length > 1 && focusedPrize ? (
                /* 5-Pull Multi Showcase */
                <div className="flex flex-1 flex-col justify-between gap-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-sm font-black text-[#3d2210]">
                      <Gift className="h-4 w-4 text-pink-600" />
                      <span>五连抽开蛋结果！</span>
                    </div>
                    <span className="text-[11px] font-bold text-[#754822]">
                      点击任意奖品查看台词
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {revealedPrizes.map((prize, idx) => {
                      const rm = TOWN_RARITY_META[prize.item.rarity];
                      const active = idx === focusedPrizeIdx;
                      return (
                        <button
                          key={`${prize.item.id}-${idx}-${meta.gachaSpins}`}
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setFocusedPrizeIdx(idx);
                          }}
                          style={{
                            animationDelay: `${idx * 75}ms`,
                            borderColor: rm.borderColor,
                            background: `linear-gradient(180deg, ${rm.color}24 0%, #fffdf8 100%)`,
                            boxShadow:
                              prize.item.rarity === 'legendary' || prize.item.rarity === 'epic'
                                ? `0 0 12px ${rm.color}66`
                                : undefined,
                          }}
                          className={`gacha-prize-pop relative flex min-w-0 flex-col items-center rounded-xl border-2 p-2 text-center transition-transform hover:-translate-y-0.5 ${
                            active ? 'ring-2 ring-[#593318] ring-offset-1' : ''
                          }`}
                        >
                          {prize.isNew && (
                            <span className="absolute -right-1 -top-2 rounded-md border border-amber-800 bg-amber-300 px-1 py-0.5 text-[9px] font-black text-amber-950 shadow-xs">
                              ✨新!
                            </span>
                          )}
                          <span className="text-2xl sm:text-3xl">{prize.item.emoji}</span>
                          <span className="mt-1 line-clamp-1 text-[10px] font-black text-[#3d2210]">
                            {prize.item.name}
                          </span>
                          <span
                            className="mt-1 rounded px-1.5 py-0.5 text-[9px] font-black"
                            style={{ backgroundColor: rm.bgColor, color: rm.textColor }}
                          >
                            {rm.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Focused Prize Detail Strip */}
                  <div
                    className="rounded-xl border-2 p-3"
                    style={{
                      borderColor: TOWN_RARITY_META[focusedPrize.item.rarity].borderColor,
                      backgroundColor: '#fffdf7',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-2xl">{focusedPrize.item.emoji}</span>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-black text-[#3d2210]">
                              {focusedPrize.item.name}
                            </span>
                            <span
                              className="rounded px-1.5 py-0.5 text-[10px] font-black"
                              style={{
                                backgroundColor: TOWN_RARITY_META[focusedPrize.item.rarity].bgColor,
                                color: TOWN_RARITY_META[focusedPrize.item.rarity].textColor,
                              }}
                            >
                              {TOWN_RARITY_META[focusedPrize.item.rarity].label}
                            </span>
                            {focusedPrize.isNew && (
                              <span className="rounded bg-amber-300 px-1.5 py-0.5 text-[10px] font-black text-amber-950">
                                ✨ 新收藏!
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs font-medium text-[#6e421f]">
                            {focusedPrize.item.desc}
                          </p>
                        </div>
                      </div>
                    </div>
                    <p className="mt-2 rounded-lg bg-[#fdf2d0] px-2.5 py-1 text-[11px] font-bold italic text-[#7c4a1d]">
                      {focusedPrize.item.flavor}
                    </p>
                  </div>
                </div>
              ) : (
                /* Idle Welcome Showcase */
                <div className="flex flex-1 flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-black text-[#3d2210]">
                      <Star className="h-4 w-4 text-amber-500" />
                      <span>本期夜市精选隐藏传说款</span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-[#754822]">
                      投下 🍯 蜜罐币转动摇杆即可开出惊喜像素玩偶！五连抽立省 5 🍯 蜜罐币，欧皇附体还能一发入魂！
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {GACHA_ITEMS.filter((g) => g.rarity === 'legendary').map((leg) => {
                      const rm = TOWN_RARITY_META[leg.rarity];
                      const owned = (meta.gachaOwned[leg.id] ?? 0) > 0;
                      return (
                        <div
                          key={leg.id}
                          className="flex items-center gap-3 rounded-xl border-2 p-3"
                          style={{
                            borderColor: rm.borderColor,
                            background: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)',
                          }}
                        >
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-amber-500 bg-[#451a03] text-2xl shadow-sm">
                            {leg.emoji}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-black text-[#3d2210]">
                                {leg.name}
                              </span>
                              {owned && (
                                <span className="shrink-0 rounded bg-emerald-100 px-1 py-0.5 text-[9px] font-black text-emerald-800">
                                  已拥有
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 line-clamp-2 text-[11px] font-medium text-[#754822]">
                              {leg.desc}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="rounded-xl border border-[#e2c696] bg-[#fff5dc] px-3 py-2 text-[11px] font-semibold text-[#6e421f]">
                    💡 蜜罐币不足？可以去 <strong>🎣 绒溪鱼塘垂钓</strong>、<strong>🌾 像素农场收获</strong>、
                    <strong>♨️ 温泉观星</strong> 或 <strong>🛏️ 猛鬼宿舍</strong> 赚取通用蜜罐币！
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Section: 🧸 我的扭蛋收藏柜 (X/16) */}
          <div className="rounded-2xl border-2 border-[#c89454] bg-[#fff8e8] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-black text-[#3d2210] sm:text-base">
                  <span>🧸 我的扭蛋收藏柜</span>
                  <span className="rounded-lg border border-[#8b5a2b]/40 bg-[#fde08d] px-2 py-0.5 text-xs font-black text-[#3d2210]">
                    {ownedUniqueCount}/{GACHA_ITEMS.length}
                  </span>
                </h3>
              </div>

              {/* Filter Pills */}
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: '全部' },
                    { id: 'owned', label: `已拥有 (${ownedUniqueCount})` },
                    { id: 'missing', label: `未获得 (${GACHA_ITEMS.length - ownedUniqueCount})` },
                    { id: 'high', label: '史诗 & 传说' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setFilter(f.id);
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-black transition-colors ${
                      filter === f.id
                        ? 'border-[#593318] bg-[#fde08d] text-[#3d2210]'
                        : 'border-[#d4a66a] bg-[#fffdf7] text-[#754822] hover:bg-[#fdf2d0]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Collection Progress Bar */}
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full border border-[#c89454] bg-[#e9d5aa]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-rose-400 via-amber-400 to-purple-500 transition-all duration-300"
                style={{ width: `${(ownedUniqueCount / GACHA_ITEMS.length) * 100}%` }}
              />
            </div>

            {/* Selected Shelf Item Detail Banner */}
            {selectedShelfItem && (meta.gachaOwned[selectedShelfItem.id] ?? 0) > 0 && (
              <div
                className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 bg-[#fffdf7] p-3"
                style={{ borderColor: TOWN_RARITY_META[selectedShelfItem.rarity].borderColor }}
              >
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 text-2xl"
                    style={{
                      borderColor: TOWN_RARITY_META[selectedShelfItem.rarity].borderColor,
                      backgroundColor: TOWN_RARITY_META[selectedShelfItem.rarity].bgColor,
                    }}
                  >
                    {selectedShelfItem.emoji}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-black text-[#3d2210]">
                        {selectedShelfItem.name}
                      </span>
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-black"
                        style={{
                          backgroundColor: TOWN_RARITY_META[selectedShelfItem.rarity].bgColor,
                          color: TOWN_RARITY_META[selectedShelfItem.rarity].textColor,
                        }}
                      >
                        {TOWN_RARITY_META[selectedShelfItem.rarity].label}
                      </span>
                      <span className="text-[11px] font-bold text-[#754822]">
                        ×{meta.gachaOwned[selectedShelfItem.id]}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-[#6e421f]">
                      {selectedShelfItem.desc}
                    </p>
                    <p className="mt-0.5 text-[11px] font-bold italic text-[#8a511e]">
                      {selectedShelfItem.flavor}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedShelfItem(null)}
                  className="rounded-lg p-1 text-[#754822] hover:bg-[#593318]/10"
                  aria-label="收起藏品详情"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* 16-Item Plushie & Souvenir Cabinet Grid */}
            <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {filteredShelfItems.map((item) => {
                const count = meta.gachaOwned[item.id] ?? 0;
                const owned = count > 0;
                const rm = TOWN_RARITY_META[item.rarity];
                const isSelected = selectedShelfItem?.id === item.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (owned) {
                        soundEngine.playClick();
                        setSelectedShelfItem(isSelected ? null : item);
                      }
                    }}
                    className={`relative flex min-w-0 flex-col items-start rounded-xl border-2 p-2.5 text-left transition-all ${
                      owned
                        ? `cursor-pointer bg-[#fffdf8] hover:-translate-y-0.5 ${
                            isSelected ? 'ring-2 ring-amber-400' : ''
                          }`
                        : 'cursor-default border-[#d1b993] bg-[#efe2c6]/80 opacity-85'
                    }`}
                    style={
                      owned
                        ? {
                            borderColor: rm.borderColor,
                            boxShadow:
                              item.rarity === 'legendary'
                                ? `0 0 12px ${rm.color}55, 0 2px 0 0 ${rm.borderColor}`
                                : item.rarity === 'epic'
                                  ? `0 0 8px ${rm.color}40, 0 2px 0 0 ${rm.borderColor}`
                                  : `0 2px 0 0 ${rm.borderColor}`,
                          }
                        : undefined
                    }
                  >
                    {/* Top Row: Emoji + Rarity + Count */}
                    <div className="flex w-full items-center justify-between gap-1">
                      <div
                        className="flex h-10 w-10 items-center justify-center rounded-lg border text-xl"
                        style={
                          owned
                            ? {
                                borderColor: `${rm.borderColor}80`,
                                backgroundColor: rm.bgColor,
                              }
                            : {
                                borderColor: '#bda57e',
                                backgroundColor: '#dbc7a2',
                              }
                        }
                      >
                        <span className={owned ? '' : 'opacity-30 grayscale blur-[1px]'}>
                          {owned ? item.emoji : '❔'}
                        </span>
                      </div>

                      <div className="flex flex-col items-end gap-1">
                        <span
                          className="rounded px-1.5 py-0.5 text-[9px] font-black"
                          style={
                            owned
                              ? { backgroundColor: rm.bgColor, color: rm.textColor }
                              : { backgroundColor: '#c7b18b', color: '#593318' }
                          }
                        >
                          {rm.label}
                        </span>
                        {owned && (
                          <span className="rounded bg-[#fde08d] px-1.5 py-0.5 text-[10px] font-black text-[#3d2210]">
                            ×{count}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Name & Witty Description */}
                    <div className="mt-2 line-clamp-1 w-full text-xs font-black text-[#3d2210]">
                      {owned ? item.name : '未解锁藏品'}
                    </div>
                    <p className="mt-0.5 line-clamp-2 w-full text-[10px] leading-snug font-medium text-[#754822]">
                      {owned ? item.desc : '在风语酒馆的幸运扭蛋机中试试手气即可收入囊中~'}
                    </p>
                    {owned && (
                      <p className="mt-1 line-clamp-1 w-full text-[10px] font-semibold italic text-[#925621]">
                        {item.flavor}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>

            {filteredShelfItems.length === 0 && (
              <div className="py-6 text-center text-xs font-bold text-[#754822]">
                当前筛选分类下暂无藏品~
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
