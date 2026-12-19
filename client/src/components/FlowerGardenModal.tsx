import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { PixelUiIcon } from './PixelUiIcons';
import { soundEngine } from '../lib/sound';
import {
  getTownHoneyCoins,
  TOWN_RARITY_META,
  type RarityTier,
} from '../lib/townEconomy';
import {
  FLOWER_SPECIES,
  clearFlowerPot,
  crossPollinatePots,
  getFlowerSpeciesById,
  harvestAllBloomingPots,
  harvestFlowerPot,
  harvestFlowerPotForFriend,
  loadFlowerGarden,
  plantFlowerInPot,
  previewCrossPollination,
  waterAllFlowerPots,
  waterFlowerPot,
  type FlowerGardenState,
  type FlowerPot,
  type FlowerSpeciesDef,
  type FlowerStage,
} from '../lib/flowerGarden';
import {
  FRIEND_BOND_IDS,
  FRIEND_BOND_PROFILES,
  type FriendBondId,
} from '../lib/friendBonding';
import { isFriendFavoriteFlower } from '../lib/townGameplayLoop';

export interface FlowerGardenModalProps {
  open: boolean;
  onClose: () => void;
}

interface GardenBannerToast {
  id: number;
  kind: 'info' | 'water' | 'bloom' | 'discovery' | 'sell' | 'pet' | 'warn';
  title: string;
  detail: string;
  rarity?: RarityTier;
}

const STAGE_LABEL: Record<FlowerStage, string> = {
  0: '空陶盆',
  1: '嫩绿花芽',
  2: '饱满含苞',
  3: '绚丽盛放',
};

const RARITY_CARD_STYLE: Record<
  RarityTier,
  {
    badgeBg: string;
    badgeBorder: string;
    badgeText: string;
    potFrame: string;
    auraBg: string;
  }
> = {
  common: {
    badgeBg: 'bg-stone-100',
    badgeBorder: 'border-stone-400',
    badgeText: 'text-stone-700',
    potFrame: 'border-[#b08968]',
    auraBg: 'bg-[#fef9ef]',
  },
  rare: {
    badgeBg: 'bg-sky-100',
    badgeBorder: 'border-sky-400',
    badgeText: 'text-sky-800',
    potFrame: 'border-sky-500',
    auraBg: 'bg-sky-50/90',
  },
  epic: {
    badgeBg: 'bg-purple-100',
    badgeBorder: 'border-purple-400',
    badgeText: 'text-purple-800',
    potFrame: 'border-purple-500',
    auraBg: 'bg-purple-50/90',
  },
  legendary: {
    badgeBg: 'bg-amber-100',
    badgeBorder: 'border-amber-500',
    badgeText: 'text-amber-900',
    potFrame: 'border-amber-500',
    auraBg: 'bg-amber-50/95',
  },
};

// ---------------------------------------------------------------------------
// Crisp Pixel SVG Sprites (shapeRendering="crispEdges", zero blur filters)
// ---------------------------------------------------------------------------

interface PixelBloomArtProps {
  species: FlowerSpeciesDef;
  locked?: boolean;
}

function PixelBloomHead({ species, locked = false }: PixelBloomArtProps) {
  const p = locked ? '#3b5249' : species.petalColor;
  const a = locked ? '#4f6b5f' : species.petalAccent;
  const c = locked ? '#6b8a7b' : species.centerColor;
  const l = locked ? '#2d4038' : species.leafColor;

  switch (species.shape) {
    case 'tulip':
      return (
        <>
          <rect x="8" y="4" width="2" height="5" fill={p} />
          <rect x="11" y="3" width="2" height="6" fill={a} />
          <rect x="14" y="4" width="2" height="5" fill={p} />
          <rect x="8" y="6" width="8" height="4" fill={p} />
          <rect x="9" y="10" width="6" height="2" fill={p} />
          <rect x="10" y="7" width="2" height="2" fill={a} />
          <rect x="11" y="5" width="2" height="1" fill={c} />
        </>
      );

    case 'daisy':
      return (
        <>
          <rect x="10" y="3" width="4" height="2" fill={p} />
          <rect x="10" y="11" width="4" height="2" fill={p} />
          <rect x="6" y="6" width="3" height="4" fill={p} />
          <rect x="15" y="6" width="3" height="4" fill={p} />
          <rect x="8" y="4" width="2" height="2" fill={a} />
          <rect x="14" y="4" width="2" height="2" fill={a} />
          <rect x="8" y="10" width="2" height="2" fill={a} />
          <rect x="14" y="10" width="2" height="2" fill={a} />
          <rect x="9" y="6" width="6" height="4" fill={c} />
          <rect x="10" y="7" width="2" height="1" fill="#fef08a" />
        </>
      );

    case 'bluebell':
      return (
        <>
          <rect x="11" y="3" width="3" height="2" fill={l} />
          <rect x="13" y="4" width="2" height="2" fill={l} />
          <rect x="7" y="5" width="5" height="4" fill={p} />
          <rect x="6" y="8" width="2" height="2" fill={a} />
          <rect x="9" y="9" width="2" height="2" fill={c} />
          <rect x="13" y="6" width="5" height="4" fill={p} />
          <rect x="17" y="9" width="2" height="2" fill={a} />
          <rect x="14" y="10" width="2" height="2" fill={c} />
          <rect x="8" y="6" width="2" height="2" fill={a} />
          <rect x="14" y="7" width="2" height="2" fill={a} />
        </>
      );

    case 'lily':
      return (
        <>
          <rect x="11" y="2" width="2" height="4" fill={p} />
          <rect x="6" y="5" width="4" height="3" fill={p} />
          <rect x="14" y="5" width="4" height="3" fill={p} />
          <rect x="8" y="8" width="8" height="3" fill={p} />
          <rect x="7" y="10" width="3" height="2" fill={a} />
          <rect x="14" y="10" width="3" height="2" fill={a} />
          <rect x="10" y="6" width="4" height="3" fill={a} />
          <rect x="11" y="6" width="2" height="2" fill={c} />
          <rect x="10" y="5" width="1" height="1" fill={c} />
          <rect x="13" y="5" width="1" height="1" fill={c} />
        </>
      );

    case 'lotus':
      return (
        <>
          <rect x="10" y="3" width="4" height="3" fill={a} />
          <rect x="7" y="5" width="10" height="4" fill={p} />
          <rect x="5" y="7" width="14" height="3" fill={a} />
          <rect x="7" y="9" width="10" height="3" fill={p} />
          <rect x="9" y="5" width="6" height="4" fill={a} />
          <rect x="10" y="6" width="4" height="2" fill={c} />
        </>
      );

    case 'lavender':
      return (
        <>
          <rect x="11" y="2" width="2" height="2" fill={a} />
          <rect x="10" y="4" width="4" height="2" fill={p} />
          <rect x="9" y="6" width="6" height="2" fill={a} />
          <rect x="10" y="8" width="4" height="2" fill={p} />
          <rect x="9" y="10" width="6" height="2" fill={p} />
          <rect x="10" y="5" width="1" height="1" fill={c} />
          <rect x="13" y="7" width="1" height="1" fill={c} />
          <rect x="11" y="9" width="1" height="1" fill={c} />
        </>
      );

    case 'sunflower':
      return (
        <>
          <rect x="9" y="2" width="6" height="2" fill={a} />
          <rect x="7" y="4" width="10" height="8" fill={p} />
          <rect x="5" y="6" width="14" height="4" fill={a} />
          <rect x="9" y="12" width="6" height="2" fill={a} />
          <rect x="9" y="5" width="6" height="6" fill={c} />
          <rect x="10" y="6" width="2" height="2" fill="#b45309" />
          <rect x="13" y="8" width="1" height="1" fill="#fde047" />
        </>
      );

    case 'clover':
      return (
        <>
          <rect x="7" y="3" width="4" height="4" fill={p} />
          <rect x="13" y="3" width="4" height="4" fill={p} />
          <rect x="7" y="8" width="4" height="4" fill={p} />
          <rect x="13" y="8" width="4" height="4" fill={p} />
          <rect x="8" y="4" width="2" height="2" fill={a} />
          <rect x="14" y="4" width="2" height="2" fill={a} />
          <rect x="8" y="9" width="2" height="2" fill={a} />
          <rect x="14" y="9" width="2" height="2" fill={a} />
          <rect x="11" y="7" width="2" height="2" fill={c} />
        </>
      );

    case 'rose':
      return (
        <>
          <rect x="8" y="3" width="8" height="2" fill={a} />
          <rect x="6" y="5" width="12" height="5" fill={p} />
          <rect x="8" y="10" width="8" height="2" fill={p} />
          <rect x="8" y="5" width="8" height="4" fill="#be123c" />
          <rect x="9" y="6" width="6" height="2" fill={a} />
          <rect x="11" y="6" width="2" height="2" fill={c} />
          <rect x="7" y="4" width="1" height="1" fill={c} />
          <rect x="16" y="5" width="1" height="1" fill={c} />
        </>
      );

    case 'orchid':
      return (
        <>
          <rect x="10" y="2" width="4" height="3" fill={a} />
          <rect x="5" y="5" width="5" height="4" fill={p} />
          <rect x="14" y="5" width="5" height="4" fill={p} />
          <rect x="8" y="6" width="8" height="4" fill={a} />
          <rect x="9" y="10" width="6" height="3" fill={p} />
          <rect x="10" y="7" width="4" height="2" fill={c} />
          <rect x="11" y="7" width="2" height="1" fill="#ffffff" />
        </>
      );

    case 'rainbow':
      return (
        <>
          <rect x="10" y="2" width="4" height="3" fill={locked ? p : '#ef4444'} />
          <rect x="14" y="4" width="4" height="3" fill={locked ? a : '#f59e0b'} />
          <rect x="14" y="8" width="4" height="3" fill={locked ? p : '#10b981'} />
          <rect x="10" y="10" width="4" height="3" fill={locked ? a : '#3b82f6'} />
          <rect x="6" y="8" width="4" height="3" fill={locked ? p : '#8b5cf6'} />
          <rect x="6" y="4" width="4" height="3" fill={locked ? a : '#ec4899'} />
          <rect x="9" y="5" width="6" height="5" fill={locked ? c : '#fef08a'} />
          <rect x="11" y="6" width="2" height="3" fill={locked ? a : '#ffffff'} />
        </>
      );

    case 'crown':
      return (
        <>
          <rect x="6" y="4" width="2" height="6" fill={p} />
          <rect x="11" y="2" width="2" height="8" fill={a} />
          <rect x="16" y="4" width="2" height="6" fill={p} />
          <rect x="8" y="6" width="8" height="4" fill={p} />
          <rect x="7" y="10" width="10" height="2" fill="#d97706" />
          <rect x="6" y="3" width="2" height="1" fill={c} />
          <rect x="11" y="1" width="2" height="1" fill={c} />
          <rect x="16" y="3" width="2" height="1" fill={c} />
          <rect x="9" y="8" width="2" height="2" fill="#38bdf8" />
          <rect x="13" y="8" width="2" height="2" fill="#f43f5e" />
        </>
      );
  }
}

interface PixelPotSpriteProps {
  species: FlowerSpeciesDef | undefined;
  stage: FlowerStage;
  size?: number;
  locked?: boolean;
  showPot?: boolean;
}

function PixelPotSprite({
  species,
  stage,
  size = 76,
  locked = false,
  showPot = true,
}: PixelPotSpriteProps) {
  const leafColor = locked ? '#2d4038' : (species?.leafColor ?? '#22c55e');
  const petalColor = locked ? '#475569' : (species?.petalColor ?? '#f43f5e');
  const accentColor = locked ? '#64748b' : (species?.petalAccent ?? '#fda4af');
  const glowColor = species?.glowColor ?? '#fbbf24';
  const showRaritySparkles =
    !locked && stage === 3 && species && species.rarity !== 'common';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      shapeRendering="crispEdges"
      className="select-none shrink-0"
      aria-hidden="true"
    >
      {/* Crisp pixel rarity sparkle stars (no blur!) */}
      {showRaritySparkles && (
        <>
          <rect x="3" y="3" width="1" height="3" fill={glowColor} />
          <rect x="2" y="4" width="3" height="1" fill={glowColor} />
          <rect x="20" y="4" width="1" height="3" fill={glowColor} />
          <rect x="19" y="5" width="3" height="1" fill={glowColor} />
          {species.rarity === 'legendary' && (
            <>
              <rect x="3" y="11" width="1" height="1" fill="#fde047" />
              <rect x="20" y="11" width="1" height="1" fill="#fde047" />
              <rect x="11" y="0" width="2" height="1" fill="#fef08a" />
            </>
          )}
        </>
      )}

      {/* Stage 1: Tender pixel sprout */}
      {stage === 1 && species && (
        <>
          <rect x="11" y="12" width="2" height="5" fill={leafColor} />
          <rect x="8" y="10" width="3" height="2" fill={leafColor} />
          <rect x="13" y="10" width="3" height="2" fill={leafColor} />
          <rect x="9" y="10" width="1" height="1" fill="#bbf7d0" />
          <rect x="14" y="10" width="1" height="1" fill="#bbf7d0" />
          {/* Tiny dew drop */}
          <rect x="16" y="12" width="1" height="2" fill="#38bdf8" />
        </>
      )}

      {/* Stage 2: Leafy stem + colorful closed bud */}
      {stage === 2 && species && (
        <>
          <rect x="11" y="10" width="2" height="7" fill={leafColor} />
          <rect x="8" y="13" width="3" height="2" fill={leafColor} />
          <rect x="13" y="12" width="3" height="2" fill={leafColor} />
          {/* Closed bud */}
          <rect x="9" y="7" width="6" height="4" fill={petalColor} />
          <rect x="10" y="6" width="4" height="1" fill={accentColor} />
          <rect x="10" y="8" width="2" height="2" fill={accentColor} />
          <rect x="9" y="10" width="2" height="1" fill={leafColor} />
          <rect x="13" y="10" width="2" height="1" fill={leafColor} />
        </>
      )}

      {/* Stage 3: Full pixel bloom */}
      {stage === 3 && species && (
        <>
          <rect x="11" y="11" width="2" height="6" fill={leafColor} />
          <rect x="7" y="13" width="4" height="2" fill={leafColor} />
          <rect x="13" y="13" width="4" height="2" fill={leafColor} />
          <rect x="8" y="14" width="2" height="1" fill="#86efac" />
          <PixelBloomHead species={species} locked={locked} />
        </>
      )}

      {/* Terracotta Greenhouse Pot */}
      {showPot && (
        <>
          {/* Rich potting soil */}
          <rect x="6" y="16" width="12" height="2" fill="#5c3a21" />
          <rect x="8" y="16" width="3" height="1" fill="#7c4d2b" />
          <rect x="13" y="16" width="2" height="1" fill="#432818" />
          {/* Terracotta rim */}
          <rect x="5" y="17" width="14" height="2" fill="#d97742" />
          <rect x="6" y="17" width="5" height="1" fill="#f3a678" />
          <rect x="16" y="17" width="3" height="2" fill="#b4532a" />
          {/* Terracotta body */}
          <rect x="6" y="19" width="12" height="4" fill="#c25930" />
          <rect x="7" y="19" width="3" height="3" fill="#e07a47" />
          <rect x="15" y="19" width="3" height="4" fill="#9a3e1f" />
          {/* Base shadow pixel line */}
          <rect x="7" y="23" width="10" height="1" fill="#6b2e19" />
        </>
      )}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export const FlowerGardenModal: React.FC<FlowerGardenModalProps> = ({
  open,
  onClose,
}) => {
  const [garden, setGarden] = useState<FlowerGardenState>(() =>
    loadFlowerGarden()
  );
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [selectedSeedId, setSelectedSeedId] = useState<string>('tulip_red');
  const [parentPotA, setParentPotA] = useState<number | null>(null);
  const [parentPotB, setParentPotB] = useState<number | null>(null);
  const [codexFilter, setCodexFilter] = useState<'all' | RarityTier>('all');
  const [seedTab, setSeedTab] = useState<'base' | 'cuttings'>('base');
  const [toast, setToast] = useState<GardenBannerToast | null>(null);
  const [recentAnimPot, setRecentAnimPot] = useState<{
    potIndices: number[];
    kind: 'water' | 'plant' | 'breed';
    tick: number;
  } | null>(null);
  const animTimerRef = useRef<number | null>(null);

  const triggerPotAnim = useCallback(
    (potIdx: number | number[], kind: 'water' | 'plant' | 'breed') => {
      if (animTimerRef.current !== null) {
        window.clearTimeout(animTimerRef.current);
      }
      const potIndices = Array.isArray(potIdx) ? potIdx : [potIdx];
      setRecentAnimPot({ potIndices, kind, tick: Date.now() });
      animTimerRef.current = window.setTimeout(() => {
        setRecentAnimPot(null);
        animTimerRef.current = null;
      }, 280);
    },
    []
  );

  const pushToast = useCallback(
    (
      kind: GardenBannerToast['kind'],
      title: string,
      detail: string,
      rarity?: RarityTier
    ) => {
      setToast({
        id: Date.now() + Math.floor(Math.random() * 1000),
        kind,
        title,
        detail,
        rarity,
      });
    },
    []
  );

  // Sync fresh state whenever modal opens; clean transient animations on close
  useEffect(() => {
    if (!open) {
      if (animTimerRef.current !== null) {
        window.clearTimeout(animTimerRef.current);
        animTimerRef.current = null;
      }
      setRecentAnimPot(null);
      setToast(null);
      return;
    }
    const fresh = loadFlowerGarden();
    setGarden(fresh);
    setCoins(getTownHoneyCoins());

    // Convenience: if 2+ pots are already blooming and no parents selected yet, pre-fill A & B!
    const bloomingIndices = fresh.pots
      .filter((p) => p.stage === 3 && p.speciesId !== null)
      .map((p) => p.id);
    if (bloomingIndices.length >= 2) {
      setParentPotA((prev) => (prev === null ? bloomingIndices[0] : prev));
      setParentPotB((prev) => (prev === null ? bloomingIndices[1] : prev));
    }
  }, [open]);

  // Cleanup animation timer on unmount
  useEffect(() => {
    return () => {
      if (animTimerRef.current !== null) {
        window.clearTimeout(animTimerRef.current);
        animTimerRef.current = null;
      }
    };
  }, []);

  // ESC to close
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        soundEngine.playClick();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  // Keep parent selections valid if a pot is harvested or cleared
  useEffect(() => {
    if (
      parentPotA !== null &&
      (!garden.pots[parentPotA]?.speciesId ||
        garden.pots[parentPotA]?.stage !== 3)
    ) {
      setParentPotA(null);
    }
    if (
      parentPotB !== null &&
      (!garden.pots[parentPotB]?.speciesId ||
        garden.pots[parentPotB]?.stage !== 3)
    ) {
      setParentPotB(null);
    }
  }, [garden.pots, parentPotA, parentPotB]);

  const baseSeeds = useMemo(
    () => FLOWER_SPECIES.filter((s) => s.isBaseSeed),
    []
  );

  const discoveredCuttings = useMemo(
    () =>
      FLOWER_SPECIES.filter(
        (s) => !s.isBaseSeed && garden.discovered.includes(s.id)
      ),
    [garden.discovered]
  );

  const activeSeed = useMemo(
    () => getFlowerSpeciesById(selectedSeedId) ?? FLOWER_SPECIES[0],
    [selectedSeedId]
  );

  const potASpecies =
    parentPotA !== null
      ? getFlowerSpeciesById(garden.pots[parentPotA]?.speciesId)
      : undefined;
  const potBSpecies =
    parentPotB !== null
      ? getFlowerSpeciesById(garden.pots[parentPotB]?.speciesId)
      : undefined;

  const labPreview = useMemo(
    () =>
      previewCrossPollination(
        potASpecies?.id ?? null,
        potBSpecies?.id ?? null,
        garden.discovered
      ),
    [potASpecies, potBSpecies, garden.discovered]
  );

  const firstEmptyPotIdx = useMemo(
    () => garden.pots.findIndex((p) => p.speciesId === null && p.stage === 0),
    [garden.pots]
  );

  const { waterableCount, bloomingCount, bloomingSellCoins } = useMemo(() => {
    let waterable = 0;
    let blooming = 0;
    let sellSum = 0;
    for (const pot of garden.pots) {
      const sp = getFlowerSpeciesById(pot.speciesId);
      if (!sp) continue;
      if (pot.stage > 0 && pot.stage < 3) {
        waterable += 1;
      } else if (pot.stage === 3) {
        blooming += 1;
        sellSum += sp.sellCoins;
      }
    }
    return {
      waterableCount: waterable,
      bloomingCount: blooming,
      bloomingSellCoins: sellSum,
    };
  }, [garden.pots]);

  const codexList = useMemo(() => {
    if (codexFilter === 'all') return FLOWER_SPECIES;
    return FLOWER_SPECIES.filter((s) => s.rarity === codexFilter);
  }, [codexFilter]);

  const discoveredCount = garden.discovered.length;
  const totalSpeciesCount = FLOWER_SPECIES.length;
  const codexPercent = Math.round((discoveredCount / totalSpeciesCount) * 100);

  // Handlers
  const handlePlant = useCallback(
    (potIdx: number) => {
      const res = plantFlowerInPot(potIdx, activeSeed.id);
      setGarden(res.state);
      setCoins(res.coinsLeft);
      if (!res.ok) {
        soundEngine.playClick();
        pushToast('warn', '暂时无法播种', res.message);
        return;
      }
      if (res.isNewDiscovery) {
        soundEngine.playSecretUnlock();
      } else {
        soundEngine.playClick();
      }
      triggerPotAnim(potIdx, 'plant');
      pushToast(
        res.isNewDiscovery ? 'discovery' : 'info',
        res.isNewDiscovery ? '新花卉入盆！' : '播种成功',
        res.message,
        res.species?.rarity
      );
    },
    [activeSeed.id, pushToast, triggerPotAnim]
  );

  const handleWater = useCallback(
    (potIdx: number) => {
      const res = waterFlowerPot(potIdx);
      setGarden(res.state);
      if (!res.ok) {
        soundEngine.playClick();
        pushToast('warn', '无法浇水', res.message);
        return;
      }
      if (res.justBloomed) {
        soundEngine.playLevelUp();
      } else {
        soundEngine.playPlantWater();
      }
      triggerPotAnim(potIdx, 'water');
      pushToast(
        res.justBloomed ? 'bloom' : 'water',
        res.justBloomed
          ? '花朵绚丽盛放！'
          : res.refreshedSparkle
            ? '晨雾保鲜闪耀'
            : '细心浇水成长',
        res.message,
        res.species?.rarity
      );
    },
    [pushToast, triggerPotAnim]
  );

  const handleToggleParent = useCallback(
    (potIdx: number) => {
      const pot = garden.pots[potIdx];
      if (!pot || !pot.speciesId || pot.stage !== 3) return;
      soundEngine.playClick();

      if (parentPotA === potIdx) {
        setParentPotA(null);
        return;
      }
      if (parentPotB === potIdx) {
        setParentPotB(null);
        return;
      }
      if (parentPotA === null) {
        setParentPotA(potIdx);
      } else if (parentPotB === null) {
        setParentPotB(potIdx);
      } else {
        // Replace slot B smoothly so clicking feels effortless
        setParentPotB(potIdx);
      }
    },
    [garden.pots, parentPotA, parentPotB]
  );

  const handleAutoPickParents = useCallback(() => {
    const blooming = garden.pots.filter(
      (p) => p.stage === 3 && p.speciesId !== null
    );
    if (blooming.length < 2) {
      soundEngine.playClick();
      pushToast(
        'warn',
        '盛放花卉不足',
        '需要至少 2 盆处于「盛放」阶段的花卉才能进行花粉杂交，先给花芽浇浇水吧！'
      );
      return;
    }

    // Prefer an undiscovered exact hybrid pair if available!
    for (let i = 0; i < blooming.length; i++) {
      for (let j = i + 1; j < blooming.length; j++) {
        const preview = previewCrossPollination(
          blooming[i].speciesId,
          blooming[j].speciesId,
          garden.discovered
        );
        if (preview.isExactHybrid && !preview.isAlreadyDiscovered) {
          soundEngine.playClick();
          setParentPotA(blooming[i].id);
          setParentPotB(blooming[j].id);
          pushToast(
            'info',
            '已锁定隐藏杂交组合！',
            `已自动选入 ${blooming[i].id + 1} 号盆与 ${blooming[j].id + 1} 号盆，快点击「立即花粉杂交」试试看！`
          );
          return;
        }
      }
    }

    // Otherwise prefer any exact hybrid pair
    for (let i = 0; i < blooming.length; i++) {
      for (let j = i + 1; j < blooming.length; j++) {
        const preview = previewCrossPollination(
          blooming[i].speciesId,
          blooming[j].speciesId,
          garden.discovered
        );
        if (preview.isExactHybrid) {
          soundEngine.playClick();
          setParentPotA(blooming[i].id);
          setParentPotB(blooming[j].id);
          return;
        }
      }
    }

    soundEngine.playClick();
    setParentPotA(blooming[0].id);
    setParentPotB(blooming[1].id);
  }, [garden.pots, garden.discovered, pushToast]);

  const handleCrossPollinate = useCallback(() => {
    if (parentPotA === null || parentPotB === null) {
      soundEngine.playClick();
      pushToast(
        'warn',
        '请先选择两株亲本花',
        '点击花架上「盛放」花盆的「选为亲本」按钮，凑齐亲本 A 与亲本 B 即可杂交！'
      );
      return;
    }

    const res = crossPollinatePots(
      parentPotA,
      parentPotB,
      firstEmptyPotIdx >= 0 ? firstEmptyPotIdx : undefined
    );
    setGarden(res.state);
    setCoins(res.coinsLeft);

    if (!res.ok) {
      soundEngine.playClick();
      pushToast('warn', '杂交未触发', res.message);
      return;
    }

    if (res.isNew || res.resultSpecies?.rarity === 'legendary' || res.resultSpecies?.rarity === 'epic') {
      soundEngine.playSecretUnlock();
    } else {
      soundEngine.playHeal();
    }

    if (res.placedInPotIdx !== null) {
      triggerPotAnim(res.placedInPotIdx, 'breed');
    }

    pushToast(
      res.isNew ? 'discovery' : 'bloom',
      res.isNew ? '发现全新杂交花卉！' : '花粉杂交成功！',
      res.message,
      res.resultSpecies?.rarity
    );
  }, [parentPotA, parentPotB, firstEmptyPotIdx, pushToast, triggerPotAnim]);

  const handleHarvest = useCallback(
    (potIdx: number, mode: 'sell' | 'giftPet') => {
      const res = harvestFlowerPot(potIdx, mode);
      setGarden(res.state);
      setCoins(res.coinsTotal);
      if (!res.ok) {
        soundEngine.playClick();
        pushToast('warn', '暂时无法收获', res.message);
        return;
      }

      if (mode === 'sell') {
        soundEngine.playDoorOpen();
        pushToast(
          'sell',
          `花束售出 +${res.coinsEarned} 蜂蜜币`,
          res.message,
          res.species?.rarity
        );
      } else {
        if (res.petLeveledUp) {
          soundEngine.playSecretUnlock();
        } else {
          soundEngine.playCatMeow();
        }
        pushToast(
          'pet',
          res.petLeveledUp
            ? `萌宠升级至 Lv.${res.petNewLevel}！`
            : `萌宠好感 +${res.petXpGained} XP`,
          res.message,
          res.species?.rarity
        );
      }
    },
    [pushToast]
  );

  const [giftFriendPotIdx, setGiftFriendPotIdx] = useState<number | null>(null);

  const handleGiftFriend = useCallback(
    (potIdx: number, friendId: FriendBondId) => {
      const res = harvestFlowerPotForFriend(potIdx, friendId);
      setGarden(res.state);
      setGiftFriendPotIdx(null);
      if (!res.ok) {
        soundEngine.playClick();
        pushToast('warn', '暂时无法赠花', res.message);
        return;
      }
      if (res.isFavorite) {
        soundEngine.playSecretUnlock();
      } else {
        soundEngine.playHeal();
      }
      pushToast(
        'pet',
        res.isFavorite
          ? `${res.friendName}超爱这束花！羁绊 +${res.xpGained}`
          : `已赠给${res.friendName} · 羁绊 +${res.xpGained}`,
        res.message,
        res.species?.rarity
      );
    },
    [pushToast]
  );

  const handleClearPot = useCallback(
    (potIdx: number) => {
      soundEngine.playClick();
      const next = clearFlowerPot(potIdx);
      setGarden(next);
      pushToast('info', '已清理花盆', `${potIdx + 1} 号陶盆已腾空，可以播种新花啦。`);
    },
    [pushToast]
  );

  const handleWaterAll = useCallback(() => {
    const res = waterAllFlowerPots();
    setGarden(res.state);
    if (!res.ok) {
      soundEngine.playClick();
      pushToast('warn', '无需浇水', res.message);
      return;
    }
    if (res.newlyBloomedCount > 0) {
      soundEngine.playLevelUp();
    } else {
      soundEngine.playPlantWater();
    }
    if (res.wateredPotIndices.length > 0) {
      triggerPotAnim(res.wateredPotIndices, 'water');
    }
    pushToast(
      res.newlyBloomedCount > 0 ? 'bloom' : 'water',
      res.newlyBloomedCount > 0
        ? `一键浇水 · ${res.newlyBloomedCount} 盆盛放！`
        : `一键浇水完成 (${res.wateredCount} 盆)`,
      res.message
    );
  }, [pushToast, triggerPotAnim]);

  const handleHarvestAll = useCallback(() => {
    const res = harvestAllBloomingPots();
    setGarden(res.state);
    setCoins(res.coinsTotal);
    setGiftFriendPotIdx(null);
    if (!res.ok) {
      soundEngine.playClick();
      pushToast('warn', '暂无可收花卉', res.message);
      return;
    }
    if (res.hybridCount > 0) {
      soundEngine.playSecretUnlock();
    } else {
      soundEngine.playDoorOpen();
    }
    pushToast(
      'sell',
      `一键全收 +${res.totalCoins} 蜂蜜币`,
      res.message,
      res.hybridCount > 0 ? 'rare' : undefined
    );
  }, [pushToast]);

  if (!open) return null;

  return (
    <div
      data-px-theme="cabin"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-1.5 sm:p-2.5"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          soundEngine.playClick();
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label="阳光花房·像素植物杂交与花束图鉴工坊"
    >
      <div className="px-modal w-full max-w-4xl max-h-[96dvh]">
        {/* Compact Single-Line Wooden-Glass Greenhouse Header */}
        <div className="px-modal-head flex-nowrap gap-2 px-3 py-1.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[#2a170b] bg-[#462410]">
              <PixelUiIcon name="spring" size={16} />
            </div>
            <h2 className="truncate text-sm font-black tracking-wide text-[#fff3d1] sm:text-[15px]">
              阳光花房
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {/* Botanical Codex Progress Plate */}
            <div className="px-plate py-0.5 text-xs">
              <PixelUiIcon name="books" size={13} />
              <span className="tabular-nums">
                图鉴 {discoveredCount}/{totalSpeciesCount}
              </span>
              <div className="px-bar hidden h-2 w-12 sm:block">
                <div
                  className="px-bar-fill bg-[#3bb873]"
                  style={{ width: `${codexPercent}%` }}
                />
              </div>
            </div>

            {/* Live Unified Honey Coin Wallet */}
            <div className="px-plate py-0.5">
              <PixelUiIcon name="honey" size={13} />
              <span className="text-xs font-black tabular-nums text-[#fef08a]">{coins}</span>
              <span className="hidden text-[10px] font-bold text-[#fdba74] sm:inline">蜜罐币</span>
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="px-close"
              title="关闭阳光花房 (ESC)"
              aria-label="关闭阳光花房"
            >
              <X className="h-4 w-4 stroke-[3]" />
            </button>
          </div>
        </div>

        {/* Scrollable Greenhouse Interior */}
        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overflow-x-hidden px-3 py-2.5 sm:px-4 sm:py-3 [[data-px-fullscreen=true]_&]:space-y-4 [[data-px-fullscreen=true]_&]:px-6 [[data-px-fullscreen=true]_&]:py-4">
          {/* Feedback / Celebration Toast Banner */}
          {toast && (
            <div
              key={toast.id}
              className={`px-card flex items-start justify-between gap-2 px-3 py-2 text-xs font-bold ${
                toast.kind === 'discovery'
                  ? '!bg-[#fef3c7] !text-[#451a03]'
                  : toast.kind === 'bloom'
                    ? '!bg-[#dcfce7] !text-[#14532d]'
                    : toast.kind === 'pet'
                      ? '!bg-[#ffe4e6] !text-[#881337]'
                      : toast.kind === 'sell'
                        ? '!bg-[#fef9c3] !text-[#451a03]'
                        : toast.kind === 'warn'
                          ? '!bg-[#ffedd5] !text-[#7c2d12]'
                          : '!bg-[#e0f2fe] !text-[#0c4a6e]'
              }`}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-black">{toast.title}</span>
                {toast.rarity && (
                  <span
                    className={`border-2 border-[#2a170b] px-1.5 py-0.5 text-[10px] font-black ${RARITY_CARD_STYLE[toast.rarity].badgeBg} ${RARITY_CARD_STYLE[toast.rarity].badgeText}`}
                  >
                    {TOWN_RARITY_META[toast.rarity].label}
                  </span>
                )}
                <span className="opacity-90">{toast.detail}</span>
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="shrink-0 opacity-70 hover:opacity-100 cursor-pointer"
                aria-label="关闭提示"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Seed & Cutting Selector Bar */}
          <section className="px-card p-2.5 [[data-px-fullscreen=true]_&]:p-3.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-black text-[#3b210e]">
                <PixelUiIcon name="spring" size={14} />
                <span>种子抽屉（选中后点击空陶盆立即播种）</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  data-active={seedTab === 'base'}
                  onClick={() => {
                    soundEngine.playClick();
                    setSeedTab('base');
                    if (!activeSeed.isBaseSeed) {
                      setSelectedSeedId(baseSeeds[0].id);
                    }
                  }}
                  className="px-tab !px-2.5 !py-1 !text-[11px]"
                >
                  基础花种 ({baseSeeds.length})
                </button>
                <button
                  type="button"
                  data-active={seedTab === 'cuttings'}
                  onClick={() => {
                    soundEngine.playClick();
                    setSeedTab('cuttings');
                    if (
                      discoveredCuttings.length > 0 &&
                      activeSeed.isBaseSeed
                    ) {
                      setSelectedSeedId(discoveredCuttings[0].id);
                    }
                  }}
                  className="px-tab !px-2.5 !py-1 !text-[11px]"
                >
                  已发现杂交扦插 ({discoveredCuttings.length})
                </button>
              </div>
            </div>

            {seedTab === 'base' ? (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 [[data-px-fullscreen=true]_&]:gap-3">
                {baseSeeds.map((sp) => {
                  const selected = selectedSeedId === sp.id;
                  const affordable = coins >= sp.seedCost;
                  return (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setSelectedSeedId(sp.id);
                      }}
                      className={`flex items-center gap-2 border-2 px-2 py-1.5 text-left transition-transform cursor-pointer [[data-px-fullscreen=true]_&]:px-2.5 [[data-px-fullscreen=true]_&]:py-2 ${
                        selected
                          ? 'border-[#2a170b] bg-[#dcfce7] shadow-[2px_2px_0_0_#2a170b] -translate-y-0.5'
                          : 'border-[#ba8447] bg-[#fffdf7] hover:border-[#2a170b]'
                      }`}
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center border border-[#2a170b]/70 bg-white">
                        <PixelPotSprite
                          species={sp}
                          stage={3}
                          size={28}
                          showPot={false}
                        />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-black text-[#3b210e]">
                          {sp.name}
                        </div>
                        <div
                          className={`inline-flex items-center gap-0.5 text-[10px] font-bold ${
                            sp.seedCost === 0
                              ? 'text-[#15803d]'
                              : affordable
                                ? 'text-[#92400e]'
                                : 'text-[#be123c]'
                          }`}
                        >
                          {sp.seedCost === 0 ? (
                            <span>免费球茎</span>
                          ) : (
                            <>
                              <span>{sp.seedCost}</span>
                              <PixelUiIcon name="honey" size={10} />
                              <span>/ 粒</span>
                            </>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : discoveredCuttings.length === 0 ? (
              <div className="border-2 border-dashed border-[#ba8447] bg-[#fffaf0] px-3 py-2 text-center text-xs font-bold text-[#754a26]">
                还没有解锁杂交花卉呢！先用 1 号盆「绯红郁金香」+ 2 号盆「晨曦雏菊」试试首次花粉杂交吧～
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 [[data-px-fullscreen=true]_&]:gap-3">
                {discoveredCuttings.map((sp) => {
                  const selected = selectedSeedId === sp.id;
                  const rStyle = RARITY_CARD_STYLE[sp.rarity];
                  return (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setSelectedSeedId(sp.id);
                      }}
                      className={`flex items-center gap-2 border-2 px-2 py-1.5 text-left transition-transform cursor-pointer [[data-px-fullscreen=true]_&]:px-2.5 [[data-px-fullscreen=true]_&]:py-2 ${
                        selected
                          ? 'border-[#2a170b] bg-[#dcfce7] shadow-[2px_2px_0_0_#2a170b] -translate-y-0.5'
                          : 'border-[#ba8447] bg-[#fffdf7] hover:border-[#2a170b]'
                      }`}
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center border border-[#2a170b]/70 bg-white">
                        <PixelPotSprite
                          species={sp}
                          stage={3}
                          size={28}
                          showPot={false}
                        />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <span className="truncate text-xs font-black text-[#3b210e]">
                            {sp.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-[10px] font-bold">
                          <span className={rStyle.badgeText}>
                            {TOWN_RARITY_META[sp.rarity].label}
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-[#92400e]">
                            · {sp.seedCost}
                            <PixelUiIcon name="honey" size={10} />
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* 6-Pot Terracotta Greenhouse Shelf (3x2 grid) */}
          <section className="px-card !bg-[#eef7e8] p-2.5 sm:p-3 [[data-px-fullscreen=true]_&]:p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <PixelUiIcon name="decor" size={15} />
                <h3 className="truncate text-xs font-black text-[#3b210e] sm:text-sm">
                  阳光红陶花架（6 盆温室栽培位）
                </h3>
                <span className="px-badge hidden !bg-[#248f55] !text-[10px] !text-white md:inline-flex">
                  浇水 2 次盛放
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={waterableCount === 0}
                  onClick={handleWaterAll}
                  className={`px-btn !px-2 !py-1 !text-[11px] ${
                    waterableCount > 0
                      ? '!bg-[#4596e8] !bg-none !text-white'
                      : '!cursor-not-allowed !opacity-45'
                  }`}
                  title={
                    waterableCount > 0
                      ? `一键为 ${waterableCount} 盆生长中的花卉浇水催花`
                      : '当前没有待浇水的幼苗或花苞'
                  }
                >
                  <PixelUiIcon name="rain" size={12} />
                  <span>一键浇水 ({waterableCount})</span>
                </button>

                <button
                  type="button"
                  disabled={bloomingCount === 0}
                  onClick={handleHarvestAll}
                  className={`px-btn !px-2 !py-1 !text-[11px] ${
                    bloomingCount > 0
                      ? 'px-btn-accent'
                      : '!cursor-not-allowed !opacity-45'
                  }`}
                  title={
                    bloomingCount > 0
                      ? `一键收获 ${bloomingCount} 盆盛放花卉售出（共 +${bloomingSellCoins} 蜂蜜币）；如需赠亲友请点击单盆「赠亲友」`
                      : '当前没有盛放花卉可供收获'
                  }
                >
                  <PixelUiIcon name="coin" size={12} />
                  <span>
                    一键全收 ({bloomingCount})
                    {bloomingCount > 0 ? ` +${bloomingSellCoins}` : ''}
                  </span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 [[data-px-fullscreen=true]_&]:gap-3.5">
              {garden.pots.map((pot: FlowerPot) => {
                const species = getFlowerSpeciesById(pot.speciesId);
                const isEmpty = !species || pot.stage === 0;
                const isBlooming = !!species && pot.stage === 3;
                const isParentA = parentPotA === pot.id;
                const isParentB = parentPotB === pot.id;
                const rStyle = species
                  ? RARITY_CARD_STYLE[species.rarity]
                  : RARITY_CARD_STYLE.common;
                const isRecentlyAnimated =
                  recentAnimPot?.potIndices.includes(pot.id) ?? false;

                return (
                  <div
                    key={pot.id}
                    className={`px-card relative flex min-w-0 flex-col justify-between p-2.5 ${
                      isParentA || isParentB
                        ? '!bg-[#fae8ff] ring-2 ring-[#a21caf]'
                        : isEmpty
                          ? '!bg-[#fffdf7]'
                          : ''
                    }`}
                  >
                    {/* Pot Header Row */}
                    <div className="flex items-center justify-between gap-1">
                      <span className="px-badge !text-[10px]">
                        #{pot.id + 1} 号盆
                      </span>

                      <div className="flex items-center gap-1">
                        {isParentA && (
                          <span className="border-2 border-[#2a170b] bg-[#c026d3] px-1.5 py-0.5 text-[10px] font-black text-white">
                            亲本 A
                          </span>
                        )}
                        {isParentB && (
                          <span className="border-2 border-[#2a170b] bg-[#7c3aed] px-1.5 py-0.5 text-[10px] font-black text-white">
                            亲本 B
                          </span>
                        )}
                        {species && (
                          <span
                            className={`border-2 border-[#2a170b] px-1.5 py-0.5 text-[10px] font-black ${rStyle.badgeBg} ${rStyle.badgeText}`}
                          >
                            {TOWN_RARITY_META[species.rarity].label}
                          </span>
                        )}
                        {!isEmpty && !isBlooming && (
                          <button
                            type="button"
                            onClick={() => handleClearPot(pot.id)}
                            className="border border-[#2a170b] bg-[#fee2e2] p-0.5 text-[#991b1b] hover:bg-[#fecaca] cursor-pointer"
                            title="清理花盆腾出位置"
                          >
                            <PixelUiIcon name="trash" size={12} />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Pixel Sprite Stage Showcase */}
                    <div
                      onClick={() => {
                        if (isEmpty) {
                          handlePlant(pot.id);
                        } else if (!isBlooming) {
                          handleWater(pot.id);
                        } else {
                          handleToggleParent(pot.id);
                        }
                      }}
                      className="my-1.5 flex cursor-pointer items-center gap-2.5 border-2 border-[#2a170b] bg-[#f7ebd1] px-2.5 py-2 transition-transform active:translate-y-0.5"
                      title={
                        isEmpty
                          ? `点击种下 ${activeSeed.name}`
                          : !isBlooming
                            ? '点击立即浇水促进成长'
                            : '点击选入/取消杂交实验室亲本'
                      }
                    >
                      <div
                        className={`relative flex items-center justify-center border-2 border-[#2a170b] bg-[#fffdf8] p-1 ${
                          isRecentlyAnimated ? 'scale-105' : ''
                        } transition-transform`}
                      >
                        <PixelPotSprite
                          species={species}
                          stage={pot.stage}
                          size={66}
                        />
                        {isBlooming && (
                          <span className="pointer-events-none absolute -right-1 -top-1">
                            <PixelUiIcon name="sparkle" size={13} />
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        {isEmpty ? (
                          <>
                            <div className="text-xs font-black text-[#5e3519]">
                              空闲红陶盆
                            </div>
                            <div className="mt-0.5 truncate text-[11px] font-bold text-[#754a26]">
                              可种下：{activeSeed.name}
                            </div>
                            <div className="mt-1 inline-block border border-[#2a170b] bg-[#dcfce7] px-1.5 py-0.5 text-[10px] font-black text-[#14532d]">
                              + 点击快速播种
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="truncate text-xs font-black text-[#3b210e]">
                              {species.name}
                            </div>
                            <div className="mt-1 flex items-center gap-1.5">
                              <span
                                className={`text-[10px] font-black ${
                                  isBlooming
                                    ? 'text-[#15803d]'
                                    : 'text-[#0369a1]'
                                }`}
                              >
                                {STAGE_LABEL[pot.stage]}
                              </span>
                              {/* 3-step pixel growth bar */}
                              <div className="px-bar h-2 w-14">
                                <div
                                  className={`px-bar-fill ${
                                    isBlooming ? 'bg-[#e7a93b]' : 'bg-[#3bb873]'
                                  }`}
                                  style={{ width: `${Math.round((pot.stage / 3) * 100)}%` }}
                                />
                              </div>
                            </div>
                            <div className="mt-1 flex items-center gap-1 text-[10px] font-bold text-[#754a26]">
                              <span>售价 {species.sellCoins}</span>
                              <PixelUiIcon name="honey" size={10} />
                              <span>· 赠宠 +{species.petXp} XP</span>
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Pot Action Controls */}
                    {isEmpty ? (
                      <button
                        type="button"
                        onClick={() => handlePlant(pot.id)}
                        className="px-btn w-full !bg-[#3bb873] !bg-none !text-white"
                      >
                        <PixelUiIcon name="spring" size={14} />
                        <span>
                          播种 {activeSeed.name}{' '}
                          {activeSeed.seedCost === 0
                            ? '(免费)'
                            : `(-${activeSeed.seedCost})`}
                        </span>
                      </button>
                    ) : !isBlooming ? (
                      <button
                        type="button"
                        onClick={() => handleWater(pot.id)}
                        className="px-btn w-full !bg-[#4596e8] !bg-none !text-white"
                      >
                        <PixelUiIcon name="rain" size={14} />
                        <span>
                          浇水催花（{pot.stage === 1 ? '花芽→含苞' : '含苞→盛放!'}）
                        </span>
                      </button>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleParent(pot.id)}
                            data-active={isParentA || isParentB}
                            className={`px-btn !px-1.5 !text-[10.5px] ${
                              isParentA || isParentB
                                ? '!bg-[#9362e8] !bg-none !text-white'
                                : ''
                            }`}
                          >
                            <PixelUiIcon name="sparkle" size={12} />
                            <span>
                              {isParentA
                                ? '已选亲本A'
                                : isParentB
                                  ? '已选亲本B'
                                  : '选为亲本'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleWater(pot.id)}
                            className="px-btn !px-1.5 !text-[10.5px] !bg-[#4596e8] !bg-none !text-white"
                            title="喷洒晨雾保持闪耀"
                          >
                            <PixelUiIcon name="rain" size={12} />
                            <span>喷雾保鲜</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-3 gap-1">
                          <button
                            type="button"
                            onClick={() => handleHarvest(pot.id, 'sell')}
                            className="px-btn px-btn-accent !px-1 !text-[10.5px]"
                          >
                            <PixelUiIcon name="coin" size={11} />
                            <span>+{species.sellCoins}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleHarvest(pot.id, 'giftPet')}
                            className="px-btn !px-1 !text-[10.5px] !bg-[#e8587a] !bg-none !text-white"
                            title={`送给萌宠获得 +${species.petXp} XP`}
                          >
                            <PixelUiIcon name="heart" size={11} />
                            <span>赠宠</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setGiftFriendPotIdx((prev) => (prev === pot.id ? null : pot.id))
                            }
                            className="px-btn !px-1 !text-[10.5px] !bg-[#7c3aed] !bg-none !text-white"
                            title="扎成鲜花束赠给 7 位核心亲友，送中偏爱花种获 1.6 倍羁绊 XP！"
                          >
                            <PixelUiIcon name="sparkle" size={11} />
                            <span>赠亲友</span>
                          </button>
                        </div>

                        {giftFriendPotIdx === pot.id && (
                          <div className="mt-1.5 border-2 border-[#4c1d95] bg-[#f5f3ff] p-1.5">
                            <div className="mb-1 flex items-center justify-between text-[10px] font-black text-[#4c1d95]">
                              <span>选择收花亲友（★ 为偏爱花种）</span>
                              <button
                                type="button"
                                onClick={() => setGiftFriendPotIdx(null)}
                                className="px-1 text-[#6d28d9] hover:text-black"
                              >
                                ×
                              </button>
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {FRIEND_BOND_IDS.map((fid) => {
                                const fp = FRIEND_BOND_PROFILES[fid];
                                const fav = isFriendFavoriteFlower(fid, species.id);
                                return (
                                  <button
                                    key={fid}
                                    type="button"
                                    onClick={() => handleGiftFriend(pot.id, fid)}
                                    className={`border px-1.5 py-0.5 text-[10px] font-black transition ${
                                      fav
                                        ? 'border-[#d97706] bg-[#fef3c7] text-[#92400e] hover:bg-[#fde68a]'
                                        : 'border-[#c4b5fd] bg-white text-[#4c1d95] hover:bg-[#ede9fe]'
                                    }`}
                                  >
                                    {fav ? '★ ' : ''}
                                    {fp.shortName}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Dedicated Cross-Pollination Lab Panel */}
          <section className="px-card !bg-[#f6edff] p-3 [[data-px-fullscreen=true]_&]:p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center border-2 border-[#2a170b] bg-[#9362e8] shadow-[inset_0_2px_0_rgba(255,255,255,0.28)]">
                  <PixelUiIcon name="wand" size={16} />
                </span>
                <div>
                  <h3 className="text-sm font-black text-[#3b0764]">
                    杂交实验室 · 花粉育种台
                  </h3>
                  <p className="text-[11px] font-bold text-[#6b21a8]">
                    挑选两盆「盛放」花卉采集花粉，培育稀有 / 史诗 / 传说新花种（不会消耗亲本花！）
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleAutoPickParents}
                className="px-btn"
              >
                <PixelUiIcon name="wand" size={14} />
                <span>智能推荐组合</span>
              </button>
            </div>

            <div className="grid grid-cols-1 items-center gap-3 lg:grid-cols-[1fr_auto_1fr_auto_1.3fr]">
              {/* Parent A Slot */}
              <div className="flex min-w-0 items-center gap-2 border-2 border-[#2a170b] bg-[#fffdf8] p-2 shadow-[2px_2px_0_0_rgba(42,23,11,0.25)]">
                {potASpecies ? (
                  <>
                    <PixelPotSprite
                      species={potASpecies}
                      stage={3}
                      size={44}
                      showPot={false}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-black text-[#a21caf]">
                        亲本 A · #{(parentPotA ?? 0) + 1} 号盆
                      </div>
                      <div className="truncate text-xs font-black text-[#3b210e]">
                        {potASpecies.name}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setParentPotA(null);
                      }}
                      className="border border-[#2a170b] bg-[#f5e3be] p-1 text-[#3b210e] hover:bg-[#fae094] cursor-pointer"
                      aria-label="清空亲本 A"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </>
                ) : (
                  <div className="flex w-full items-center justify-center py-2 text-center text-xs font-bold text-[#754a26]">
                    亲本 A（点击盛放花盆选入）
                  </div>
                )}
              </div>

              <div className="text-center text-lg font-black text-[#6b21a8]">
                +
              </div>

              {/* Parent B Slot */}
              <div className="flex min-w-0 items-center gap-2 border-2 border-[#2a170b] bg-[#fffdf8] p-2 shadow-[2px_2px_0_0_rgba(42,23,11,0.25)]">
                {potBSpecies ? (
                  <>
                    <PixelPotSprite
                      species={potBSpecies}
                      stage={3}
                      size={44}
                      showPot={false}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-black text-[#6d28d9]">
                        亲本 B · #{(parentPotB ?? 0) + 1} 号盆
                      </div>
                      <div className="truncate text-xs font-black text-[#3b210e]">
                        {potBSpecies.name}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setParentPotB(null);
                      }}
                      className="border border-[#2a170b] bg-[#f5e3be] p-1 text-[#3b210e] hover:bg-[#fae094] cursor-pointer"
                      aria-label="清空亲本 B"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </>
                ) : (
                  <div className="flex w-full items-center justify-center py-2 text-center text-xs font-bold text-[#754a26]">
                    亲本 B（点击盛放花盆选入）
                  </div>
                )}
              </div>

              <div className="text-center text-lg font-black text-[#b45309]">
                →
              </div>

              {/* Recipe Preview & Breed Action */}
              <div className="flex min-w-0 flex-col gap-2 border-2 border-[#2a170b] bg-[#fff5db] p-2.5 shadow-[2px_2px_0_0_rgba(42,23,11,0.25)]">
                <div className="flex items-center gap-2">
                  {labPreview.valid && labPreview.resultSpecies ? (
                    <>
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center border-2 border-[#2a170b] bg-white">
                        {labPreview.isAlreadyDiscovered ? (
                          <PixelPotSprite
                            species={labPreview.resultSpecies}
                            stage={3}
                            size={40}
                            showPot={false}
                          />
                        ) : (
                          <PixelUiIcon name="sparkle" size={22} />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="truncate text-xs font-black text-[#3b210e]">
                            {labPreview.isAlreadyDiscovered
                              ? labPreview.resultSpecies.name
                              : labPreview.isExactHybrid
                                ? '未知杂交新品种！'
                                : labPreview.resultSpecies.name}
                          </span>
                          <span
                            className={`border border-[#2a170b] px-1 py-0.5 text-[9px] font-black ${
                              RARITY_CARD_STYLE[labPreview.resultSpecies.rarity]
                                .badgeBg
                            } ${
                              RARITY_CARD_STYLE[labPreview.resultSpecies.rarity]
                                .badgeText
                            }`}
                          >
                            {
                              TOWN_RARITY_META[labPreview.resultSpecies.rarity]
                                .label
                            }
                          </span>
                        </div>
                        <p className="mt-0.5 text-[10px] font-bold leading-snug text-[#754a26]">
                          {labPreview.hintText}
                        </p>
                      </div>
                    </>
                  ) : (
                    <p className="text-[11px] font-bold text-[#754a26]">
                      {labPreview.hintText}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#754a26]">
                    <PixelUiIcon name={firstEmptyPotIdx >= 0 ? 'compass' : 'chest'} size={12} />
                    <span>
                      {firstEmptyPotIdx >= 0
                        ? `育芽位：#${firstEmptyPotIdx + 1} 号空盆`
                        : '花架已满：将直收花篮并点亮图鉴'}
                    </span>
                  </span>

                  <button
                    type="button"
                    disabled={!labPreview.valid}
                    onClick={handleCrossPollinate}
                    className={`px-btn ${
                      labPreview.valid
                        ? '!bg-[#9362e8] !bg-none !text-white'
                        : '!cursor-not-allowed !opacity-50'
                    }`}
                  >
                    <PixelUiIcon name="sparkle" size={14} />
                    <span>立即花粉杂交</span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Bottom Botanical Codex: All 12 Pixel Flowers + Breeding Hints */}
          <section className="px-card p-3 [[data-px-fullscreen=true]_&]:p-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <PixelUiIcon name="books" size={16} />
                <h3 className="text-sm font-black text-[#3b210e]">
                  12 花卉杂交图鉴（已点亮 {discoveredCount} / {totalSpeciesCount}）
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    ['all', '全部 12'],
                    ['common', '普通 4'],
                    ['rare', '稀有 4'],
                    ['epic', '史诗 2'],
                    ['legendary', '传说 2'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    data-active={codexFilter === key}
                    onClick={() => {
                      soundEngine.playClick();
                      setCodexFilter(key);
                    }}
                    className="px-tab !px-2 !py-1 !text-[10.5px]"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 [[data-px-fullscreen=true]_&]:gap-3 [[data-px-fullscreen=true]_&]:xl:grid-cols-4">
              {codexList.map((sp) => {
                const unlocked = garden.discovered.includes(sp.id);
                const harvestCount = garden.harvested[sp.id] ?? 0;
                const rStyle = RARITY_CARD_STYLE[sp.rarity];

                return (
                  <div
                    key={sp.id}
                    className={`flex min-w-0 gap-2.5 border-2 p-2.5 ${
                      unlocked
                        ? 'border-[#2a170b] bg-[#fffdf7] shadow-[2px_2px_0_0_rgba(42,23,11,0.28)]'
                        : 'border-dashed border-[#8c6844] bg-[#e9d8b8]/70'
                    }`}
                  >
                    <div
                      className={`flex h-14 w-14 shrink-0 items-center justify-center border-2 border-[#2a170b] ${
                        unlocked
                          ? 'bg-white'
                          : 'bg-[#d8c7a8]'
                      }`}
                    >
                      <PixelPotSprite
                        species={sp}
                        stage={3}
                        size={50}
                        locked={!unlocked}
                        showPot={false}
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-1 truncate text-xs font-black text-[#3b210e]">
                          {!unlocked && <PixelUiIcon name="lock" size={11} />}
                          <span>{unlocked ? sp.name : '未解锁花卉'}</span>
                        </span>
                        <span
                          className={`border border-[#2a170b] px-1.5 py-0.5 text-[9px] font-black ${rStyle.badgeBg} ${rStyle.badgeText}`}
                        >
                          {TOWN_RARITY_META[sp.rarity].label}
                        </span>
                      </div>

                      {unlocked ? (
                        <>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] font-bold text-[#6b4226]">
                            <span className="inline-flex items-center gap-0.5">
                              <PixelUiIcon name="coin" size={10} />
                              <span>{sp.sellCoins}</span>
                            </span>
                            <span className="inline-flex items-center gap-0.5">
                              <PixelUiIcon name="paw" size={10} />
                              <span>+{sp.petXp} XP</span>
                            </span>
                            {harvestCount > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[#15803d]">
                                <PixelUiIcon name="chest" size={10} />
                                <span>已收 {harvestCount}</span>
                              </span>
                            )}
                          </div>
                          <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-[#5c3a21]">
                            {sp.desc}
                          </p>
                          <div className="mt-1 border border-[#ba8447] bg-[#f5e7ce] px-1.5 py-0.5 text-[10px] font-bold text-[#14532d]">
                            {sp.recipeHint}
                          </div>
                        </>
                      ) : (
                        <>
                          <p className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-[#5c3a21]">
                            <span>价值 {sp.sellCoins}</span>
                            <PixelUiIcon name="honey" size={10} />
                            <span>· 赠宠 +{sp.petXp} XP</span>
                          </p>
                          <div className="mt-1.5 flex items-start gap-1 border border-[#ba8447] bg-[#fff5db] px-1.5 py-1 text-[10px] font-bold leading-snug text-[#78350f]">
                            <PixelUiIcon name="guide" size={11} className="mt-0.5" />
                            <span>{sp.recipeHint}</span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default FlowerGardenModal;
