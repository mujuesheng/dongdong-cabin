import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  GACHA_ITEMS,
  GACHA_PITY_EPIC_THRESHOLD,
  GACHA_PITY_LEGENDARY_THRESHOLD,
  TOWN_RARITY_META,
  claimGachaCollectionSetBonus,
  getGachaCollectionSetStatus,
  getTownHoneyCoins,
  loadTownMeta,
  spinGachapon,
  type GachaItemDef,
  type RarityTier,
  type TownMetaState,
} from '../lib/townEconomy';
import { soundEngine } from '../lib/sound';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
} from '../lib/externalDialogTracker';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

const GACHA_ICON_MAP: Record<string, PixelUiIconName> = {
  sakura_onsen_duck: 'spring',
  uji_matcha_cat_mug: 'heart',
  furry_taiyaki_charm: 'honey',
  forest_ticket_bookmark: 'passport',
  pixel_carrot_plush: 'summer',
  corgi_instructor_doll: 'shield',
  dongdong_fox_figure: 'paw',
  dream_hunter_chibi_charm: 'skull',
  ramen_fox_apron_cat: 'fortune',
  starlight_bunny_lamp: 'sunset',
  terraria_stardust_dragon: 'sparkle',
  golden_pixel_trophy: 'trophy',
  mini_neon_arcade_model: 'arcade',
  moon_shiba_wizard: 'wand',
  celestial_cat_snowglobe: 'star',
  eternal_dongdong_crown: 'crown',
};

function getGachaItemIcon(item: GachaItemDef): PixelUiIconName {
  if (GACHA_ICON_MAP[item.id]) return GACHA_ICON_MAP[item.id];
  if (item.rarity === 'legendary') return 'crown';
  if (item.rarity === 'epic') return 'sparkle';
  if (item.rarity === 'rare') return 'star';
  return 'treasure';
}

export interface GachaponModalProps {
  open: boolean;
  onClose: () => void;
  onOpen3DViewer?: (itemId?: string) => void;
}

interface PullPrize {
  item: GachaItemDef;
  isNew: boolean;
  pullIndex: number;
  duplicateRefundCoins: number;
  pityTriggered?: 'epic' | 'legendary' | null;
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
        width="144"
        height="184"
        viewBox="0 0 190 244"
        className={`pixel-art overflow-visible drop-shadow-[0_5px_0_rgba(40,20,8,0.35)] [@media(max-height:480px)_and_(min-width:640px)]:h-[84px] [@media(max-height:480px)_and_(min-width:640px)]:w-[66px] ${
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
            className={isSpinning ? 'animate-ping motion-reduce:animate-none' : 'anim-pulse-soft'}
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
  const [setBonusToast, setSetBonusToast] = useState<{
    id: number;
    title: string;
    reward: number;
  } | null>(null);

  const dialogRootRef = useRef<HTMLDivElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const setsToggleBtnRef = useRef<HTMLButtonElement | null>(null);
  const timersRef = useRef<number[]>([]);
  const setBonusToastTimerRef = useRef<number | null>(null);
  const openRef = useRef(open);
  openRef.current = open;
  const spinningRef = useRef(false);
  const backdropPointerDownRef = useRef(false);

  const clearSetBonusToastTimer = useCallback(() => {
    if (setBonusToastTimerRef.current !== null) {
      window.clearTimeout(setBonusToastTimerRef.current);
      setBonusToastTimerRef.current = null;
    }
  }, []);

  const clearAllTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const handleClose = useCallback(() => {
    clearAllTimers();
    spinningRef.current = false;
    setIsSpinning(false);
    soundEngine.playClick();
    onClose();
  }, [clearAllTimers, onClose]);

  // Refresh balance & collection when modal opens; clean up on close
  useEffect(() => {
    backdropPointerDownRef.current = false;
    if (open) {
      setCoins(getTownHoneyCoins());
      setMeta(loadTownMeta());
      spinningRef.current = false;
      setIsSpinning(false);
      setLowCoinNotice(null);
    } else {
      clearAllTimers();
      clearSetBonusToastTimer();
      setSetBonusToast(null);
      spinningRef.current = false;
      setIsSpinning(false);
    }
  }, [open, clearAllTimers, clearSetBonusToastTimer]);

  // Keep honey coin balance & gachapon inventory live while open
  useEffect(() => {
    if (!open) return;
    const syncCoins = () => {
      setCoins(getTownHoneyCoins());
    };
    const syncStorage = (ev: StorageEvent) => {
      try {
        if (ev.storageArea && ev.storageArea !== window.localStorage) return;
      } catch {
        return;
      }
      if (
        ev.key !== null &&
        ev.key !== 'dongdong_town_meta_v1' &&
        ev.key !== 'dongdong_lying_flat_v1' &&
        ev.key !== 'dongdong_town_honey_coins_v1' &&
        ev.key !== 'furry_town_active_slot_v1'
      ) {
        return;
      }
      const nextMeta = loadTownMeta();
      setCoins(getTownHoneyCoins());
      setMeta(nextMeta);
      setSelectedShelfItem((prev) =>
        prev && (nextMeta.gachaOwned[prev.id] ?? 0) <= 0 ? null : prev
      );
    };
    window.addEventListener('dongdong:coins-changed', syncCoins);
    window.addEventListener('storage', syncStorage);
    return () => {
      window.removeEventListener('dongdong:coins-changed', syncCoins);
      window.removeEventListener('storage', syncStorage);
    };
  }, [open]);

  useEffect(() => {
    return () => {
      clearAllTimers();
      clearSetBonusToastTimer();
    };
  }, [clearAllTimers, clearSetBonusToastTimer]);

  const selectedShelfItemRef = useRef(selectedShelfItem);
  selectedShelfItemRef.current = selectedShelfItem;
  const gachaOwnedRef = useRef(meta.gachaOwned);
  gachaOwnedRef.current = meta.gachaOwned;
  const handleCloseRef = useRef(handleClose);
  handleCloseRef.current = handleClose;

  const closeShelfDetailAndRecoverFocus = useCallback((itemId?: string | null) => {
    setSelectedShelfItem(null);
    window.requestAnimationFrame(() => {
      const modalEl = modalRef.current;
      const ownDialog = modalEl?.closest<HTMLElement>('[role="dialog"]') ?? modalEl;
      if (!ownDialog || !ownDialog.isConnected || !isElementTopmostDialog(ownDialog)) return;
      const active = document.activeElement;
      const dropped =
        !active ||
        active === document.body ||
        active === document.documentElement ||
        !active.isConnected ||
        (active instanceof HTMLButtonElement && active.disabled);
      if (!dropped) return;
      const targetBtn = itemId
        ? modalEl?.querySelector<HTMLButtonElement>(
            `[data-gacha-shelf-item="${itemId}"]`
          )
        : null;
      const target =
        targetBtn ??
        modalEl?.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]') ??
        modalEl;
      if (target && target.isConnected) target.focus({ preventScroll: true });
    });
  }, []);

  // Escape key closes modal (native-fullscreen-first, canonical topmost check, bubble phase)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape' && !e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        const ownDialog =
          dialogRootRef.current ??
          modalRef.current?.closest<HTMLElement>('[role="dialog"]') ??
          null;
        if (ownDialog && !isElementTopmostDialog(ownDialog)) return;
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
          e.preventDefault();
          e.stopPropagation();
          modalRef.current.removeAttribute('data-px-fullscreen');
          const fsBtn = modalRef.current.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          fsBtn?.setAttribute('aria-pressed', 'false');
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        const curShelfItem = selectedShelfItemRef.current;
        if (curShelfItem && (gachaOwnedRef.current[curShelfItem.id] ?? 0) > 0) {
          e.preventDefault();
          e.stopPropagation();
          soundEngine.playClick();
          closeShelfDetailAndRecoverFocus(curShelfItem.id);
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        handleCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const triggerSpin = useCallback(
    (mode: 'single' | 'multi') => {
      if (spinningRef.current || isSpinning) return;
      const needed = mode === 'single' ? SINGLE_COST : MULTI_COST;
      const latestCoins = getTownHoneyCoins();
      setCoins(latestCoins);

      if (latestCoins < needed) {
        soundEngine.playHurt();
        setLowCoinNotice(
          `蜜罐币还差 ${needed - latestCoins} 枚！去鱼塘钓鱼、农场种菜或温泉观星即可快速赚取~`
        );
        return;
      }

      spinningRef.current = true;
      setLowCoinNotice(null);
      clearAllTimers();

      // Commit pulls immediately so coins/prizes are atomically persisted even if closed mid-animation
      const pulls: PullPrize[] = [];
      let remainingCoins = latestCoins;

      if (mode === 'single') {
        const res = spinGachapon(SINGLE_COST);
        remainingCoins = res.coinsLeft;
        if (res.ok && res.item) {
          pulls.push({
            item: res.item,
            isNew: Boolean(res.isNew),
            pullIndex: 0,
            duplicateRefundCoins: res.duplicateRefundCoins,
            pityTriggered: res.pityTriggered,
          });
        }
      } else {
        for (let i = 0; i < MULTI_COUNT; i++) {
          const res = spinGachapon(MULTI_UNIT_COST);
          remainingCoins = res.coinsLeft;
          if (!res.ok || !res.item) break;
          pulls.push({
            item: res.item,
            isNew: Boolean(res.isNew),
            pullIndex: i,
            duplicateRefundCoins: res.duplicateRefundCoins,
            pityTriggered: res.pityTriggered,
          });
        }
      }

      if (pulls.length === 0) {
        spinningRef.current = false;
        setCoins(remainingCoins);
        soundEngine.playHurt();
        setLowCoinNotice(
          '本地存档写入失败（可能是存储空间已满或隐私模式受限），未扣除蜜罐币，请清理存储空间后重试~'
        );
        return;
      }

      if (mode === 'multi' && pulls.length < MULTI_COUNT) {
        soundEngine.playHurt();
        setLowCoinNotice(
          `本地存档空间受限，本次五连抽仅完成 ${pulls.length}/${MULTI_COUNT} 抽（剩余次数未扣币），请清理浏览器存储空间后重试~`
        );
      }

      // Update coins immediately, defer cabinet/prize reveal until 750ms shake finishes
      setCoins(remainingCoins);
      setRevealedPrizes([]);
      setFocusedPrizeIdx(0);
      setIsSpinning(true);

      // Energetic mechanical ratchet audio clicks during the 750ms spin
      const canPlaySpinSfx = () =>
        openRef.current &&
        (typeof document === 'undefined' || !document.hidden) &&
        !isElementOccludedByBlockingDialog(dialogRootRef.current ?? modalRef.current);

      soundEngine.playClick();
      const clickSchedule = [140, 290, 440, 590];
      for (let i = 0; i < clickSchedule.length; i++) {
        const tid = window.setTimeout(() => {
          if (!canPlaySpinSfx()) return;
          soundEngine.playGachaCrank();
        }, clickSchedule[i]);
        timersRef.current.push(tid);
      }

      const finishTimer = window.setTimeout(() => {
        timersRef.current = [];
        spinningRef.current = false;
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

        if (canPlaySpinSfx()) {
          const hasHighOrNew = pulls.some(
            (p) => p.isNew || p.item.rarity === 'epic' || p.item.rarity === 'legendary'
          );
          if (hasHighOrNew) {
            soundEngine.playSecretUnlock();
          } else {
            soundEngine.playHeal();
          }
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

  const { allEpicPlusOwned, allLegendaryOwned } = useMemo(() => {
    const epicPlusItems = GACHA_ITEMS.filter(
      (item) => item.rarity === 'epic' || item.rarity === 'legendary'
    );
    const legendaryItems = GACHA_ITEMS.filter((item) => item.rarity === 'legendary');
    return {
      allEpicPlusOwned:
        epicPlusItems.length > 0 &&
        epicPlusItems.every((item) => (meta.gachaOwned[item.id] ?? 0) > 0),
      allLegendaryOwned:
        legendaryItems.length > 0 &&
        legendaryItems.every((item) => (meta.gachaOwned[item.id] ?? 0) > 0),
    };
  }, [meta.gachaOwned]);

  const collectionSetStatus = useMemo(
    () => getGachaCollectionSetStatus(meta),
    [meta]
  );

  const [setsExpanded, setSetsExpanded] = useState<boolean>(
    () => collectionSetStatus.claimableCount > 0
  );

  useEffect(() => {
    if (collectionSetStatus.claimableCount > 0) {
      setSetsExpanded(true);
    }
  }, [collectionSetStatus.claimableCount]);

  // Unconditionally reset transient gachapon UI & reload slot data on save-slot switch (even when closed)
  useEffect(() => {
    const syncSlot = () => {
      clearAllTimers();
      clearSetBonusToastTimer();
      spinningRef.current = false;
      setIsSpinning(false);
      const nextMeta = loadTownMeta();
      setCoins(getTownHoneyCoins());
      setMeta(nextMeta);
      setRevealedPrizes([]);
      setFocusedPrizeIdx(0);
      setSelectedShelfItem(null);
      setFilter('all');
      setLowCoinNotice(null);
      setSetBonusToast(null);
      setSetsExpanded(getGachaCollectionSetStatus(nextMeta).claimableCount > 0);
    };
    window.addEventListener('furrytown:save-slot-changed', syncSlot);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', syncSlot);
    };
  }, [clearAllTimers, clearSetBonusToastTimer]);

  const handleClaimCollectionSet = useCallback(
    (setId: string, setTitle: string) => {
      const res = claimGachaCollectionSetBonus(setId);
      if (!res.ok) {
        setMeta(res.meta);
        setCoins(res.coinsTotal);
        if ((res.meta.claimedGachaSets ?? []).includes(setId)) {
          return;
        }
        soundEngine.playHurt();
        setLowCoinNotice(
          `领取「${setTitle}」套装赏金失败（本地存档空间受限或已领取），请清理存储空间后重试~`
        );
        return;
      }
      setLowCoinNotice(null);
      soundEngine.playSecretUnlock();
      setMeta(res.meta);
      setCoins(res.coinsTotal);
      clearSetBonusToastTimer();
      setSetBonusToast({ id: Date.now(), title: setTitle, reward: res.reward });
      setBonusToastTimerRef.current = window.setTimeout(() => {
        setSetBonusToast(null);
        setBonusToastTimerRef.current = null;
      }, 3200);
      window.requestAnimationFrame(() => {
        const modalEl = modalRef.current;
        const ownDialog = modalEl?.closest<HTMLElement>('[role="dialog"]') ?? modalEl;
        if (!ownDialog || !ownDialog.isConnected || !isElementTopmostDialog(ownDialog)) return;
        const active = document.activeElement;
        const dropped =
          !active ||
          active === document.body ||
          active === document.documentElement ||
          !active.isConnected ||
          (active instanceof HTMLButtonElement && active.disabled);
        if (!dropped) return;
        const nextClaimBtn = modalEl?.querySelector<HTMLButtonElement>(
          'button[data-gacha-set-claim="true"]'
        );
        const target = nextClaimBtn ?? setsToggleBtnRef.current ?? modalEl;
        if (target && target.isConnected) target.focus({ preventScroll: true });
      });
    },
    [clearSetBonusToastTimer]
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
  const totalMultiDuplicateRefund = revealedPrizes.reduce(
    (sum, prize) => sum + prize.duplicateRefundCoins,
    0
  );

  const modalContent = (
    <div
      ref={dialogRootRef}
      data-px-theme="cabin"
      className="pixel-ui-scope safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/60 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      onPointerDown={(e) => {
        backdropPointerDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const shouldClose =
          backdropPointerDownRef.current &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
        backdropPointerDownRef.current = false;
        if (shouldClose) handleClose();
      }}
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
        @media (prefers-reduced-motion: reduce) {
          .gacha-machine-shake,
          .gacha-capsule-rattle,
          .gacha-crank-spin,
          .gacha-capsule-drop,
          .gacha-prize-pop {
            animation: none !important;
          }
        }
      `}</style>

      <div
        ref={modalRef}
        tabIndex={-1}
        className="px-modal max-h-full w-full max-w-4xl outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-modal-head flex-nowrap gap-2 px-3 py-2 sm:px-5 [@media(max-height:480px)]:py-1">
          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[#fae094] shadow-[inset_0_2px_0_#fff7d6,inset_0_-2px_0_#b47822] sm:h-9 sm:w-9">
              <PixelUiIcon name="treasure" size={18} />
            </div>
            <h2 className="truncate text-sm font-black text-[var(--px-head-fg)] sm:text-lg">
              幸运扭蛋机
            </h2>
          </div>

          <div className="flex shrink-0 flex-nowrap items-center gap-1.5 sm:gap-2">
            {onOpen3DViewer && (
              <button
                type="button"
                onClick={() => {
                  clearAllTimers();
                  spinningRef.current = false;
                  setIsSpinning(false);
                  soundEngine.playClick();
                  onClose();
                  onOpen3DViewer(focusedPrize?.item.id ?? 'avatar');
                }}
                title="3D 展柜"
                aria-label="打开 3D 展柜"
                className="px-btn !px-2 sm:!px-3"
              >
                <PixelUiIcon name="cube3d" size={14} />
                <span className="hidden sm:inline">3D 展柜</span>
              </button>
            )}
            <div className="px-plate !px-2 text-xs sm:!px-2.5 sm:text-sm">
              <PixelUiIcon name="honey" size={14} />
              <span className="tabular-nums">{coins}</span>
            </div>
            <span className="px-plate hidden text-[11px] sm:inline-flex">
              累计扭蛋 {meta.gachaSpins} 次
            </span>
            <button
              type="button"
              onClick={handleClose}
              className="px-close text-sm font-black"
              aria-label="关闭扭蛋机弹窗"
            >
              ×
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overflow-x-hidden p-2.5 text-[var(--px-fg)] sm:p-3 [@media(max-height:480px)]:space-y-1.5 [@media(max-height:480px)]:p-1.5">
          {/* Top Stage: Pixel Machine + Prize Reveal */}
          <div className="grid grid-cols-1 gap-2.5 [@media(max-height:480px)_and_(min-width:640px)]:grid-cols-[236px_1fr] lg:grid-cols-[252px_1fr]">
            {/* Left: Illustrated Pixel Gachapon Machine & Spin Buttons */}
            <div className="px-card flex flex-col items-center justify-between bg-gradient-to-b from-[#3b1c26] via-[#2c1522] to-[#1e101c] p-2.5 text-amber-50 [@media(max-height:480px)_and_(min-width:640px)]:p-1.5">
              <div className="px-badge mb-0.5 border-[#2a170b] bg-[#4a1013] text-[#fde59c] [@media(max-height:480px)_and_(min-width:640px)]:mb-0 [@media(max-height:480px)_and_(min-width:640px)]:py-0 [@media(max-height:480px)_and_(min-width:640px)]:text-[10px]">
                <PixelUiIcon name="sparkle" size={12} />
                <span>夜市限定 · 100% 有奖</span>
              </div>

              <PixelGachaponMachine
                isSpinning={isSpinning}
                dropRarity={topDropRarity}
                showDroppedCapsule={!isSpinning && revealedPrizes.length > 0}
              />

              {/* Spin Controls */}
              <div className="mt-2 w-full space-y-1.5 [@media(max-height:480px)_and_(min-width:640px)]:mt-1 [@media(max-height:480px)_and_(min-width:640px)]:space-y-1">
                <div className="space-y-1.5 [@media(max-height:480px)_and_(min-width:640px)]:grid [@media(max-height:480px)_and_(min-width:640px)]:grid-cols-2 [@media(max-height:480px)_and_(min-width:640px)]:gap-1 [@media(max-height:480px)_and_(min-width:640px)]:space-y-0">
                  <button
                    type="button"
                    disabled={isSpinning || coins < SINGLE_COST}
                    onClick={() => triggerSpin('single')}
                    className={`px-btn w-full py-2 text-sm [@media(max-height:480px)_and_(min-width:640px)]:!px-1 [@media(max-height:480px)_and_(min-width:640px)]:py-1 [@media(max-height:480px)_and_(min-width:640px)]:text-[10.5px] ${
                      isSpinning || coins < SINGLE_COST ? 'cursor-not-allowed opacity-55' : ''
                    }`}
                  >
                    <PixelUiIcon name={isSpinning ? 'clock' : 'coin'} size={15} className="[@media(max-height:480px)_and_(min-width:640px)]:h-3 [@media(max-height:480px)_and_(min-width:640px)]:w-3" />
                    <span className="truncate">{isSpinning ? '扭蛋滚动中...' : '扭一次 (15 币)'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSpinning || coins < MULTI_COST}
                    onClick={() => triggerSpin('multi')}
                    className={`px-btn px-btn-accent w-full py-2 text-sm [@media(max-height:480px)_and_(min-width:640px)]:!px-1 [@media(max-height:480px)_and_(min-width:640px)]:py-1 [@media(max-height:480px)_and_(min-width:640px)]:text-[10.5px] ${
                      isSpinning || coins < MULTI_COST ? 'cursor-not-allowed opacity-55' : ''
                    }`}
                  >
                    <PixelUiIcon name="sparkle" size={15} className="[@media(max-height:480px)_and_(min-width:640px)]:h-3 [@media(max-height:480px)_and_(min-width:640px)]:w-3" />
                    <span className="truncate">五连抽 (70 币)</span>
                    <span className="px-badge text-[10px] [@media(max-height:480px)_and_(min-width:640px)]:hidden">省 5</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 pt-0.5 text-[10px] font-semibold text-amber-200/85 [@media(max-height:480px)_and_(min-width:640px)]:pt-0 [@media(max-height:480px)_and_(min-width:640px)]:text-[10px] [@media(max-height:480px)_and_(min-width:640px)]:leading-tight">
                  <span className="whitespace-nowrap">概率：</span>
                  <span className="whitespace-nowrap">普通 52%</span>
                  <span className="whitespace-nowrap">稀有 30%</span>
                  <span className="whitespace-nowrap">史诗 14%</span>
                  <span className="whitespace-nowrap">传说 4%</span>
                </div>
                <div className="border-2 border-[#593318] bg-[#241019] px-2 py-1 text-center text-[10px] font-black text-[#fde68a] [@media(max-height:480px)_and_(min-width:640px)]:px-1.5 [@media(max-height:480px)_and_(min-width:640px)]:py-0.5 [@media(max-height:480px)_and_(min-width:640px)]:text-[10px] [@media(max-height:480px)_and_(min-width:640px)]:leading-tight">
                  {allEpicPlusOwned
                    ? '史诗+已集齐'
                    : `史诗保底 ${meta.gachaPityEpic}/${GACHA_PITY_EPIC_THRESHOLD}`}{' '}
                  ·{' '}
                  {allLegendaryOwned
                    ? '传说已集齐'
                    : `传说保底 ${meta.gachaPityLegendary}/${GACHA_PITY_LEGENDARY_THRESHOLD}`}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 text-[10px] font-semibold text-amber-100/75 [@media(max-height:480px)_and_(min-width:640px)]:text-[10px] [@media(max-height:480px)_and_(min-width:640px)]:leading-tight">
                  <span className="whitespace-nowrap">重复返币：</span>
                  <span className="whitespace-nowrap">普通 +3</span>
                  <span className="whitespace-nowrap">稀有 +5</span>
                  <span className="whitespace-nowrap">史诗 +8</span>
                  <span className="whitespace-nowrap">传说 +12</span>
                </div>
              </div>
            </div>

            {/* Right: Prize Reveal Showcase */}
            <div className="px-card flex min-w-0 flex-col justify-between p-4 [@media(max-height:480px)_and_(min-width:640px)]:p-2.5">
              {lowCoinNotice && (
                <div
                  role="alert"
                  className="mb-3 flex items-center gap-2 border-2 border-[var(--px-ink)] bg-[#fde68a] px-3 py-2 text-xs font-black text-[#3b210e]"
                >
                  <PixelUiIcon name="warning" size={14} />
                  <span>{lowCoinNotice}</span>
                </div>
              )}

              {isSpinning ? (
                /* 750ms Energetic Capsule Shake & Drop Stage */
                <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
                  <div className="gacha-machine-shake px-keep-circle relative flex h-24 w-24 items-center justify-center border-4 border-[var(--px-ink)] bg-gradient-to-b from-rose-400 via-rose-400 to-amber-50 shadow-[0_5px_0_0_rgba(42,23,11,0.35)]">
                    <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 bg-[var(--px-ink)]" />
                    <div className="px-keep-circle relative z-10 flex h-8 w-8 items-center justify-center border-2 border-[var(--px-ink)] bg-amber-200 text-sm font-black text-[#3d2210]">
                      ?
                    </div>
                  </div>
                  <div className="mt-4 text-base font-black text-[var(--px-fg)]">
                    咔嗒咔嗒……扭蛋滚出中！
                  </div>
                  <p className="mt-1 text-xs font-semibold text-[var(--px-muted)]">
                    会开出传说隐藏款吗？屏住呼吸！
                  </p>
                </div>
              ) : revealedPrizes.length === 1 && focusedPrize ? (
                /* Single Pull Dramatic Reveal Card */
                <div
                  key={`${focusedPrize.item.id}-${meta.gachaSpins}`}
                  className="gacha-prize-pop flex flex-1 flex-col items-center justify-center border-[3px] p-5 text-center"
                  style={{
                    borderColor: TOWN_RARITY_META[focusedPrize.item.rarity].borderColor,
                    background: `radial-gradient(circle at 50% 25%, ${TOWN_RARITY_META[focusedPrize.item.rarity].color}28, #fffdf6 72%)`,
                    boxShadow: `3px 3px 0 0 ${TOWN_RARITY_META[focusedPrize.item.rarity].borderColor}`,
                  }}
                >
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <span
                      className="px-badge text-xs"
                      style={{
                        backgroundColor: TOWN_RARITY_META[focusedPrize.item.rarity].bgColor,
                        borderColor: TOWN_RARITY_META[focusedPrize.item.rarity].borderColor,
                        color: TOWN_RARITY_META[focusedPrize.item.rarity].textColor,
                      }}
                    >
                      {TOWN_RARITY_META[focusedPrize.item.rarity].label}
                    </span>
                    {focusedPrize.isNew ? (
                      <span className="px-badge animate-bounce motion-reduce:animate-none border-[#2a170b] bg-[#fde047] text-xs text-[#3b210e]">
                        <PixelUiIcon name="sparkle" size={12} />
                        <span>新收藏!</span>
                      </span>
                    ) : (
                      <>
                        <span className="px-badge border-[#2a170b] bg-[#f7e7c4] text-[11px] text-[#3b210e]">
                          已拥有 ×{meta.gachaOwned[focusedPrize.item.id] ?? 1}
                        </span>
                        {focusedPrize.duplicateRefundCoins > 0 && (
                          <span className="px-badge border-[#2a170b] bg-[#fef08a] text-[11px] text-[#78350f]">
                            <PixelUiIcon name="honey" size={11} />
                            <span>+{focusedPrize.duplicateRefundCoins} 重复返币</span>
                          </span>
                        )}
                      </>
                    )}
                    {focusedPrize.pityTriggered && (
                      <span className="px-badge border-[#2a170b] bg-[#ede9fe] text-[11px] text-[#5b21b6]">
                        <PixelUiIcon name="star" size={11} />
                        <span>
                          {focusedPrize.pityTriggered === 'legendary'
                            ? '传说保底触发'
                            : '史诗保底触发'}
                        </span>
                      </span>
                    )}
                  </div>

                  {/* Prize Pedestal */}
                  <div
                    className="mt-4 flex h-24 w-24 items-center justify-center border-[3px] text-5xl"
                    style={{
                      borderColor: TOWN_RARITY_META[focusedPrize.item.rarity].borderColor,
                      backgroundColor: `${TOWN_RARITY_META[focusedPrize.item.rarity].bgColor}`,
                      boxShadow: `3px 3px 0 0 #2a170b`,
                    }}
                  >
                    <span className="anim-bob inline-flex items-center justify-center">
                      <PixelUiIcon name={getGachaItemIcon(focusedPrize.item)} size={48} />
                    </span>
                  </div>

                  <h3 className="mt-3.5 text-lg font-black text-[var(--px-fg)]">
                    {focusedPrize.item.name}
                  </h3>
                  <p className="mt-1 max-w-md text-xs leading-relaxed font-medium text-[var(--px-muted)]">
                    {focusedPrize.item.desc}
                  </p>
                  <p className="mt-2 border-2 border-[var(--px-card-border)] bg-[#fff5dc] px-3 py-1.5 text-xs font-bold italic text-[#7c4a1d]">
                    {focusedPrize.item.flavor}
                  </p>
                </div>
              ) : revealedPrizes.length > 1 && focusedPrize ? (
                /* 5-Pull Multi Showcase */
                <div className="flex flex-1 flex-col justify-between gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-sm font-black text-[var(--px-fg)]">
                      <PixelUiIcon name="treasure" size={16} />
                      <span>五连抽开蛋结果！</span>
                      {totalMultiDuplicateRefund > 0 && (
                        <span className="px-badge border-[#2a170b] bg-[#fef08a] text-[10px] text-[#78350f]">
                          <PixelUiIcon name="honey" size={10} />
                          <span>+{totalMultiDuplicateRefund} 重复返币</span>
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-bold text-[var(--px-muted)]">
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
                          aria-pressed={active}
                          onClick={() => {
                            soundEngine.playClick();
                            setFocusedPrizeIdx(idx);
                          }}
                          style={{
                            animationDelay: `${idx * 75}ms`,
                            borderColor: active ? '#2a170b' : rm.borderColor,
                            background: `linear-gradient(180deg, ${rm.color}24 0%, #fffdf8 100%)`,
                            boxShadow: active
                              ? '0 0 0 2px #f59e0b, 3px 3px 0 0 #2a170b'
                              : `2px 2px 0 0 ${rm.borderColor}`,
                          }}
                          className="gacha-prize-pop relative flex min-w-0 cursor-pointer flex-col items-center border-2 p-2 text-center transition-transform hover:-translate-y-0.5"
                        >
                          {prize.isNew ? (
                            <span className="px-badge absolute -right-1 -top-2 border-[#2a170b] bg-[#fde047] px-1 py-0.5 text-[10px] text-[#3b210e]">
                              NEW
                            </span>
                          ) : (
                            prize.duplicateRefundCoins > 0 && (
                              <span className="px-badge absolute -right-1 -top-2 border-[#2a170b] bg-[#fef3c7] !px-1 !py-0 text-[10px] text-[#78350f]">
                                +{prize.duplicateRefundCoins}币
                              </span>
                            )
                          )}
                          <span className="inline-flex h-8 w-8 items-center justify-center">
                            <PixelUiIcon name={getGachaItemIcon(prize.item)} size={26} />
                          </span>
                          <span className="mt-1 line-clamp-1 text-[10px] font-black text-[var(--px-fg)]">
                            {prize.item.name}
                          </span>
                          <span
                            className="mt-1 border px-1.5 py-0.5 text-[10px] font-black"
                            style={{
                              backgroundColor: rm.bgColor,
                              borderColor: rm.borderColor,
                              color: rm.textColor,
                            }}
                          >
                            {rm.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Focused Prize Detail Strip */}
                  <div
                    className="border-2 bg-[#fffdf7] p-3"
                    style={{
                      borderColor: TOWN_RARITY_META[focusedPrize.item.rarity].borderColor,
                      boxShadow: '2px 2px 0 0 rgba(42,23,11,0.28)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center border border-[var(--px-ink)] bg-[#fdf2d0]">
                          <PixelUiIcon name={getGachaItemIcon(focusedPrize.item)} size={22} />
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-black text-[var(--px-fg)]">
                              {focusedPrize.item.name}
                            </span>
                            <span
                              className="px-badge text-[10px]"
                              style={{
                                backgroundColor: TOWN_RARITY_META[focusedPrize.item.rarity].bgColor,
                                borderColor: TOWN_RARITY_META[focusedPrize.item.rarity].borderColor,
                                color: TOWN_RARITY_META[focusedPrize.item.rarity].textColor,
                              }}
                            >
                              {TOWN_RARITY_META[focusedPrize.item.rarity].label}
                            </span>
                            {focusedPrize.isNew ? (
                              <span className="px-badge border-[#2a170b] bg-[#fde047] text-[10px] text-[#3b210e]">
                                <PixelUiIcon name="sparkle" size={10} />
                                <span>新收藏!</span>
                              </span>
                            ) : (
                              focusedPrize.duplicateRefundCoins > 0 && (
                                <span className="px-badge border-[#2a170b] bg-[#fef08a] text-[10px] text-[#78350f]">
                                  <PixelUiIcon name="honey" size={10} />
                                  <span>+{focusedPrize.duplicateRefundCoins} 重复返币</span>
                                </span>
                              )
                            )}
                            {focusedPrize.pityTriggered && (
                              <span className="px-badge border-[#2a170b] bg-[#ede9fe] text-[10px] text-[#5b21b6]">
                                <PixelUiIcon name="star" size={10} />
                                <span>
                                  {focusedPrize.pityTriggered === 'legendary'
                                    ? '传说保底'
                                    : '史诗保底'}
                                </span>
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs font-medium text-[var(--px-muted)]">
                            {focusedPrize.item.desc}
                          </p>
                        </div>
                      </div>
                    </div>
                    <p className="mt-2 border border-[var(--px-card-border)] bg-[#fdf2d0] px-2.5 py-1 text-[11px] font-bold italic text-[#7c4a1d]">
                      {focusedPrize.item.flavor}
                    </p>
                  </div>
                </div>
              ) : (
                /* Idle Welcome Showcase */
                <div className="flex flex-1 flex-col justify-between gap-3 [@media(max-height:480px)_and_(min-width:640px)]:gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-black text-[var(--px-fg)]">
                      <PixelUiIcon name="star" size={16} />
                      <span>本期夜市精选隐藏传说款</span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-[var(--px-muted)]">
                      投下蜜罐币转动摇杆即可开出惊喜像素玩偶！五连抽立省 5 枚蜜罐币，欧皇附体还能一发入魂！
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 [@media(max-height:480px)_and_(min-width:640px)]:gap-2">
                    {GACHA_ITEMS.filter((g) => g.rarity === 'legendary').map((leg) => {
                      const rm = TOWN_RARITY_META[leg.rarity];
                      const owned = (meta.gachaOwned[leg.id] ?? 0) > 0;
                      return (
                        <div
                          key={leg.id}
                          className="flex items-center gap-3 border-2 p-3 [@media(max-height:480px)_and_(min-width:640px)]:gap-2 [@media(max-height:480px)_and_(min-width:640px)]:p-2"
                          style={{
                            borderColor: rm.borderColor,
                            background: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)',
                            boxShadow: '2px 2px 0 0 rgba(42,23,11,0.3)',
                          }}
                        >
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[#451a03]">
                            <PixelUiIcon name={getGachaItemIcon(leg)} size={28} />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-black text-[var(--px-fg)]">
                                {leg.name}
                              </span>
                              {owned && (
                                <span className="px-badge shrink-0 border-[#166534] bg-[#dcfce7] px-1 py-0.5 text-[10px] text-[#14532d]">
                                  已拥有
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 line-clamp-2 text-[11px] font-medium text-[var(--px-muted)]">
                              {leg.desc}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-start gap-2 border-2 border-[var(--px-card-border)] bg-[#fff5dc] px-3 py-2 text-[11px] font-semibold text-[var(--px-muted)] [@media(max-height:480px)_and_(min-width:640px)]:px-2.5 [@media(max-height:480px)_and_(min-width:640px)]:py-1.5">
                    <PixelUiIcon name="guide" size={14} className="mt-0.5" />
                    <span>
                      蜜罐币不足？可以去 <strong>绒溪鱼塘垂钓</strong>、<strong>像素农场收获</strong>、
                      <strong>温泉观星</strong> 或 <strong>猛鬼宿舍</strong> 赚取通用蜜罐币！
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Section: 我的扭蛋收藏柜 (X/16) */}
          <div className="px-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-black text-[var(--px-fg)] sm:text-base">
                  <PixelUiIcon name="chest" size={16} />
                  <span>我的扭蛋收藏柜</span>
                  <span className="px-plate text-xs">
                    {ownedUniqueCount}/{GACHA_ITEMS.length}
                  </span>
                </h3>
              </div>

              {/* Filter Tabs */}
              <div
                role="tablist"
                aria-label="扭蛋收藏筛选"
                onKeyDown={(e) => {
                  if (e.defaultPrevented || e.nativeEvent.isComposing || e.keyCode === 229) return;
                  if (e.altKey || e.ctrlKey || e.metaKey) return;
                  const order: readonly ('all' | 'owned' | 'missing' | 'high')[] = [
                    'all',
                    'owned',
                    'missing',
                    'high',
                  ];
                  const tabs = Array.from(
                    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')
                  );
                  const focusedIdx = tabs.findIndex((btn) => btn === document.activeElement);
                  const curIdx = focusedIdx >= 0 ? focusedIdx : order.indexOf(filter);
                  let nextIdx: number | null = null;
                  if (e.key === 'ArrowRight') {
                    nextIdx = (curIdx + 1) % order.length;
                  } else if (e.key === 'ArrowLeft') {
                    nextIdx = (curIdx - 1 + order.length) % order.length;
                  } else if (e.key === 'Home') {
                    nextIdx = 0;
                  } else if (e.key === 'End') {
                    nextIdx = order.length - 1;
                  }
                  if (nextIdx === null) return;
                  e.preventDefault();
                  e.stopPropagation();
                  soundEngine.playClick();
                  setFilter(order[nextIdx]);
                  tabs[nextIdx]?.focus({ preventScroll: true });
                }}
                className="flex flex-wrap gap-1.5"
              >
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
                    id={`gacha-shelf-tab-${f.id}`}
                    type="button"
                    role="tab"
                    aria-selected={filter === f.id}
                    aria-controls="gacha-shelf-panel"
                    tabIndex={filter === f.id ? 0 : -1}
                    data-active={filter === f.id ? 'true' : undefined}
                    onClick={() => {
                      soundEngine.playClick();
                      setFilter(f.id);
                    }}
                    className="px-tab px-2.5 py-1 text-[11px]"
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Collection Progress Bar */}
            <div className="px-bar mt-2.5 h-3 w-full">
              <div
                className="px-bar-fill bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-300 transition-all duration-300"
                style={{ width: `${(ownedUniqueCount / GACHA_ITEMS.length) * 100}%` }}
              />
            </div>

            {/* 4 Themed Gachapon Collection Sets Bonus Strip (+315 Coins Total) */}
            <div className="mt-3 border-2 border-[var(--px-card-border)] bg-[#fff9ea]">
              <button
                ref={setsToggleBtnRef}
                type="button"
                aria-expanded={setsExpanded}
                onClick={() => {
                  soundEngine.playClick();
                  setSetsExpanded((prev) => !prev);
                }}
                className="flex min-h-[34px] w-full flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 text-left transition-colors hover:bg-[#fef3c7]/60"
              >
                <div className="flex items-center gap-1.5 text-xs font-black text-[var(--px-fg)]">
                  <PixelUiIcon name="crown" size={14} />
                  <span>主题手办套装赏金</span>
                  <span className="px-plate text-[10px] tabular-nums">
                    已集齐 {collectionSetStatus.completedCount}/{collectionSetStatus.totalSets}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--px-muted)]">
                  {collectionSetStatus.claimableCount > 0 ? (
                    <span className="px-badge border-[#2a170b] bg-[#fde047] text-[10px] text-[#3b210e]">
                      <PixelUiIcon name="sparkle" size={10} />
                      <span>{collectionSetStatus.claimableCount} 套可领赏</span>
                    </span>
                  ) : (
                    <span>集齐 4 套最高共得 +315 蜜罐币</span>
                  )}
                  <span className="inline-flex shrink-0 items-center border border-[var(--px-ink)] bg-[#f7e7c4] px-1.5 py-0.5 text-[10px] font-black text-[#3b210e]">
                    {setsExpanded ? '收起' : '展开'}
                  </span>
                </div>
              </button>

              {setBonusToast && (
                <div
                  key={setBonusToast.id}
                  role="status"
                  aria-live="polite"
                  className="mx-2.5 mb-2 flex items-center justify-between gap-2 border-2 border-[#166534] bg-[#dcfce7] px-2.5 py-1.5 text-xs font-black text-[#14532d]"
                >
                  <span className="flex items-center gap-1.5">
                    <PixelUiIcon name="check" size={13} />
                    <span>已领取「{setBonusToast.title}」套装奖励！</span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
                    <span>+{setBonusToast.reward}</span>
                    <PixelUiIcon name="honey" size={12} />
                  </span>
                </div>
              )}

              {setsExpanded && (
                <div className="border-t border-[var(--px-card-border)]/60 p-2.5 pt-2">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {collectionSetStatus.sets.map((entry) => {
                      const pct =
                        entry.totalCount > 0
                          ? Math.round((entry.ownedCount / entry.totalCount) * 100)
                          : 0;
                      return (
                        <div
                          key={entry.set.id}
                          title={`${entry.set.title}：${entry.set.subtitle}`}
                          className={`flex min-w-0 flex-col justify-between gap-1.5 border-2 p-2 transition-colors ${
                            entry.claimable
                              ? 'border-[#b45309] bg-[#fef3c7] shadow-[2px_2px_0_0_#78350f]'
                              : entry.claimed
                                ? 'border-[#166534] bg-[#ecfdf5]'
                                : 'border-[var(--px-card-border)] bg-[#fffdf8]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-1.5">
                            <div className="min-w-0">
                              <div className="truncate text-[11px] font-black text-[var(--px-fg)]">
                                {entry.set.title}
                              </div>
                              <div className="mt-0.5 text-[10px] leading-snug font-medium text-[var(--px-muted)]">
                                {entry.set.subtitle}
                              </div>
                            </div>
                            <span
                              className="shrink-0 border border-[var(--px-ink)] px-1 py-0.5 font-mono text-[10px] font-black tabular-nums"
                              style={{
                                backgroundColor: entry.completed ? '#dcfce7' : '#f7e7c4',
                                color: entry.completed ? '#14532d' : '#3b210e',
                              }}
                            >
                              {entry.ownedCount}/{entry.totalCount}
                            </span>
                          </div>

                          <div className="h-1.5 w-full overflow-hidden border border-[#2a170b]/40 bg-[#e7d6b5]">
                            <div
                              className="h-full transition-all duration-300"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: entry.claimed
                                  ? '#16a34a'
                                  : entry.set.accentColor,
                              }}
                            />
                          </div>

                          <div className="flex items-center justify-between gap-1">
                            {entry.claimed ? (
                              <span className="inline-flex w-full items-center justify-center gap-1 border border-[#166534] bg-[#dcfce7] px-2 py-0.5 text-[10px] font-black text-[#14532d] tabular-nums">
                                <PixelUiIcon name="check" size={11} />
                                <span>已领 +{entry.set.rewardCoins}</span>
                                <PixelUiIcon name="honey" size={10} />
                              </span>
                            ) : entry.claimable ? (
                              <button
                                type="button"
                                data-gacha-set-claim="true"
                                onClick={() =>
                                  handleClaimCollectionSet(entry.set.id, entry.set.title)
                                }
                                className="px-btn px-btn-accent w-full !py-1 text-[11px] tabular-nums"
                              >
                                <PixelUiIcon name="chest" size={12} />
                                <span>领取 +{entry.set.rewardCoins}</span>
                                <PixelUiIcon name="honey" size={11} />
                              </button>
                            ) : (
                              <span className="inline-flex w-full items-center justify-center gap-1 border border-[#b89b6e] bg-[#f5e9ce] px-2 py-0.5 text-[10px] font-bold text-[#6b4a23] tabular-nums">
                                <PixelUiIcon name="honey" size={10} />
                                <span>集齐赏 +{entry.set.rewardCoins}</span>
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Selected Shelf Item Detail Banner */}
            {selectedShelfItem && (meta.gachaOwned[selectedShelfItem.id] ?? 0) > 0 && (
              <div
                className="mt-3 flex flex-wrap items-center justify-between gap-2 border-2 bg-[#fffdf7] p-3"
                style={{
                  borderColor: TOWN_RARITY_META[selectedShelfItem.rarity].borderColor,
                  boxShadow: '3px 3px 0 0 rgba(42,23,11,0.32)',
                }}
              >
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center border-2 text-2xl"
                    style={{
                      borderColor: TOWN_RARITY_META[selectedShelfItem.rarity].borderColor,
                      backgroundColor: TOWN_RARITY_META[selectedShelfItem.rarity].bgColor,
                    }}
                  >
                    <PixelUiIcon name={getGachaItemIcon(selectedShelfItem)} size={26} />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-black text-[var(--px-fg)]">
                        {selectedShelfItem.name}
                      </span>
                      <span
                        className="px-badge text-[10px]"
                        style={{
                          backgroundColor: TOWN_RARITY_META[selectedShelfItem.rarity].bgColor,
                          borderColor: TOWN_RARITY_META[selectedShelfItem.rarity].borderColor,
                          color: TOWN_RARITY_META[selectedShelfItem.rarity].textColor,
                        }}
                      >
                        {TOWN_RARITY_META[selectedShelfItem.rarity].label}
                      </span>
                      <span className="text-[11px] font-bold text-[var(--px-muted)]">
                        ×{meta.gachaOwned[selectedShelfItem.id]}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-[var(--px-muted)]">
                      {selectedShelfItem.desc}
                    </p>
                    <p className="mt-0.5 text-[11px] font-bold italic text-[#8a511e]">
                      {selectedShelfItem.flavor}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => closeShelfDetailAndRecoverFocus(selectedShelfItem.id)}
                  className="px-btn px-btn-icon text-xs"
                  aria-label="收起藏品详情"
                >
                  ×
                </button>
              </div>
            )}

            {/* 16-Item Plushie & Souvenir Cabinet Grid */}
            <div
              id="gacha-shelf-panel"
              role="tabpanel"
              aria-labelledby={`gacha-shelf-tab-${filter}`}
              className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4"
            >
              {filteredShelfItems.map((item) => {
                const count = meta.gachaOwned[item.id] ?? 0;
                const owned = count > 0;
                const rm = TOWN_RARITY_META[item.rarity];
                const isSelected = selectedShelfItem?.id === item.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    data-gacha-shelf-item={item.id}
                    aria-pressed={isSelected}
                    onClick={() => {
                      if (owned) {
                        soundEngine.playClick();
                        setSelectedShelfItem(isSelected ? null : item);
                      }
                    }}
                    className={`relative flex min-w-0 flex-col items-start border-2 p-2.5 text-left transition-transform ${
                      owned
                        ? 'cursor-pointer bg-[#fffdf8] hover:-translate-y-0.5'
                        : 'cursor-default border-[#b89b6e] bg-[#efe2c6]/85 opacity-85'
                    }`}
                    style={
                      owned
                        ? {
                            borderColor: isSelected ? '#2a170b' : rm.borderColor,
                            boxShadow: isSelected
                              ? '0 0 0 2px #f59e0b, 3px 3px 0 0 #2a170b'
                              : `2px 2px 0 0 ${rm.borderColor}`,
                          }
                        : undefined
                    }
                  >
                    {/* Top Row: Emoji + Rarity + Count */}
                    <div className="flex w-full items-center justify-between gap-1">
                      <div
                        className="flex h-10 w-10 items-center justify-center border-2 text-xl"
                        style={
                          owned
                            ? {
                                borderColor: rm.borderColor,
                                backgroundColor: rm.bgColor,
                              }
                            : {
                                borderColor: '#8c724c',
                                backgroundColor: '#dbc7a2',
                              }
                        }
                      >
                        {owned ? (
                          <PixelUiIcon name={getGachaItemIcon(item)} size={22} />
                        ) : (
                          <PixelUiIcon name="lock" size={16} className="opacity-65" />
                        )}
                      </div>

                      <div className="flex flex-col items-end gap-1">
                        <span
                          className="border px-1.5 py-0.5 text-[10px] font-black"
                          style={
                            owned
                              ? {
                                  backgroundColor: rm.bgColor,
                                  borderColor: rm.borderColor,
                                  color: rm.textColor,
                                }
                              : {
                                  backgroundColor: '#c7b18b',
                                  borderColor: '#754a26',
                                  color: '#3b210e',
                                }
                          }
                        >
                          {rm.label}
                        </span>
                        {owned && (
                          <span className="border border-[#2a170b] bg-[#fde08d] px-1.5 py-0.5 text-[10px] font-black text-[#2a170b]">
                            ×{count}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Name & Witty Description */}
                    <div className="mt-2 line-clamp-1 w-full text-xs font-black text-[var(--px-fg)]">
                      {owned ? item.name : '未解锁藏品'}
                    </div>
                    <p className="mt-0.5 line-clamp-2 w-full text-[10px] leading-snug font-medium text-[var(--px-muted)]">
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
              <div className="py-6 text-center text-xs font-bold text-[var(--px-muted)]">
                当前筛选分类下暂无藏品~
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
}
