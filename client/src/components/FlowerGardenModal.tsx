import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Droplets,
  Heart,
  Sparkles,
  Sprout,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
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
  harvestFlowerPot,
  loadFlowerGarden,
  plantFlowerInPot,
  previewCrossPollination,
  waterFlowerPot,
  type FlowerGardenState,
  type FlowerPot,
  type FlowerSpeciesDef,
  type FlowerStage,
} from '../lib/flowerGarden';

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
    potIdx: number;
    kind: 'water' | 'plant' | 'breed';
    tick: number;
  } | null>(null);
  const animTimerRef = useRef<number | null>(null);

  const triggerPotAnim = useCallback(
    (potIdx: number, kind: 'water' | 'plant' | 'breed') => {
      if (animTimerRef.current !== null) {
        window.clearTimeout(animTimerRef.current);
      }
      setRecentAnimPot({ potIdx, kind, tick: Date.now() });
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
        res.isNewDiscovery ? '🌱 新花卉入盆！' : '🌱 播种成功',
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
          ? '🌺 花朵绚丽盛放！'
          : res.refreshedSparkle
            ? '✨ 晨雾保鲜闪耀'
            : '💧 细心浇水成长',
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
            '✨ 已锁定隐藏杂交组合！',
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
      res.isNew ? '🎉 发现全新杂交花卉！' : '✨ 花粉杂交成功！',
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
          `💰 花束售出 +${res.coinsEarned} 🍯`,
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
            ? `🐾 萌宠升级至 Lv.${res.petNewLevel}！`
            : `🐾 萌宠好感 +${res.petXpGained} XP`,
          res.message,
          res.species?.rarity
        );
      }
    },
    [pushToast]
  );

  const handleClearPot = useCallback(
    (potIdx: number) => {
      soundEngine.playClick();
      const next = clearFlowerPot(potIdx);
      setGarden(next);
      pushToast('info', '🧺 已清理花盆', `${potIdx + 1} 号陶盆已腾空，可以播种新花啦。`);
    },
    [pushToast]
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/70 backdrop-blur-[2px] p-2 sm:p-4"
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
      <div className="relative flex w-full max-w-4xl max-h-[92vh] flex-col overflow-hidden rounded-xl border-[3px] border-[#6b4226] bg-[#fdf6e3] text-[#3d2817] shadow-[0_12px_0_rgba(45,25,12,0.45)]">
        {/* Top Sunlit Wooden-Glass Greenhouse Banner */}
        <div className="relative shrink-0 border-b-[3px] border-[#8c5a32] bg-gradient-to-r from-[#d8f3dc] via-[#fef9e7] to-[#fde68a] px-4 py-3 sm:px-5">
          {/* Subtle glasshouse mullion accent stripes */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-emerald-500/40 via-amber-400/50 to-rose-400/40" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border-2 border-[#6b4226] bg-[#fffbeb] text-2xl shadow-[2px_2px_0_#6b4226]">
                🌺
              </div>
              <div>
                <h2 className="text-base font-extrabold tracking-wide text-[#422006] sm:text-lg">
                  🌺 阳光花房 · 像素杂交温室
                </h2>
                <p className="text-[11px] font-medium text-[#6b4226] sm:text-xs">
                  播种浇水 · 盛放杂交育稀有花 · 扎花束售卖或赠给萌宠涨好感
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Botanical Codex Progress Pill */}
              <div className="flex items-center gap-2 rounded-lg border-2 border-emerald-600/70 bg-white/90 px-2.5 py-1 text-xs font-bold text-emerald-900">
                <BookOpen className="h-3.5 w-3.5 text-emerald-600" />
                <span>
                  已点亮 {discoveredCount} / {totalSpeciesCount} 种花卉
                </span>
                <div className="hidden h-2 w-14 overflow-hidden rounded-full border border-emerald-500/50 bg-emerald-100 sm:block">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${codexPercent}%` }}
                  />
                </div>
              </div>

              {/* Bouquets Crafted Pill */}
              <div className="hidden items-center gap-1 rounded-lg border-2 border-rose-400/80 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-800 md:flex">
                <span>💐</span>
                <span>{garden.bouquetsCrafted} 束</span>
              </div>

              {/* Live Unified Honey Coin Wallet */}
              <div className="flex items-center gap-1 rounded-lg border-2 border-amber-600 bg-amber-100 px-2.5 py-1 text-xs font-extrabold text-amber-950 shadow-[2px_2px_0_rgba(146,64,14,0.3)]">
                <span>🍯</span>
                <span>{coins}</span>
                <span className="text-[10px] font-bold text-amber-800">
                  蜜罐币
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onClose();
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg border-2 border-[#6b4226] bg-[#fff7ed] text-[#6b4226] transition-colors hover:bg-[#fed7aa]"
                title="关闭阳光花房 (ESC)"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable Greenhouse Interior */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden px-3 py-3.5 sm:px-5 sm:py-4">
          {/* Feedback / Celebration Toast Banner */}
          {toast && (
            <div
              key={toast.id}
              className={`flex items-start justify-between gap-2 rounded-lg border-2 px-3 py-2 text-xs font-medium transition-all ${
                toast.kind === 'discovery'
                  ? 'border-amber-500 bg-gradient-to-r from-amber-100 via-yellow-50 to-pink-100 text-amber-950'
                  : toast.kind === 'bloom'
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-950'
                    : toast.kind === 'pet'
                      ? 'border-rose-400 bg-rose-50 text-rose-950'
                      : toast.kind === 'sell'
                        ? 'border-amber-400 bg-amber-50 text-amber-950'
                        : toast.kind === 'warn'
                          ? 'border-orange-400 bg-orange-50 text-orange-950'
                          : 'border-sky-400 bg-sky-50 text-sky-950'
              }`}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-extrabold">{toast.title}</span>
                {toast.rarity && (
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${RARITY_CARD_STYLE[toast.rarity].badgeBg} ${RARITY_CARD_STYLE[toast.rarity].badgeBorder} ${RARITY_CARD_STYLE[toast.rarity].badgeText}`}
                  >
                    {TOWN_RARITY_META[toast.rarity].label}
                  </span>
                )}
                <span className="opacity-90">{toast.detail}</span>
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="shrink-0 opacity-60 hover:opacity-100"
                aria-label="关闭提示"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Seed & Cutting Selector Bar */}
          <section className="rounded-xl border-2 border-[#c29b6e] bg-[#fbf0d9] p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#5c3a21]">
                <Sprout className="h-4 w-4 text-emerald-600" />
                <span>种子抽屉（选中后点击空陶盆立即播种）</span>
              </div>
              <div className="flex items-center gap-1 rounded-lg border border-[#c29b6e] bg-[#f4e4c1] p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setSeedTab('base');
                    if (!activeSeed.isBaseSeed) {
                      setSelectedSeedId(baseSeeds[0].id);
                    }
                  }}
                  className={`rounded px-2 py-0.5 transition-colors ${
                    seedTab === 'base'
                      ? 'bg-[#6b4226] text-amber-50'
                      : 'text-[#6b4226] hover:bg-amber-100'
                  }`}
                >
                  基础花种 ({baseSeeds.length})
                </button>
                <button
                  type="button"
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
                  className={`rounded px-2 py-0.5 transition-colors ${
                    seedTab === 'cuttings'
                      ? 'bg-emerald-700 text-emerald-50'
                      : 'text-[#6b4226] hover:bg-amber-100'
                  }`}
                >
                  已发现杂交扦插 ({discoveredCuttings.length})
                </button>
              </div>
            </div>

            {seedTab === 'base' ? (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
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
                      className={`flex items-center gap-2 rounded-lg border-2 px-2.5 py-2 text-left transition-all ${
                        selected
                          ? 'border-emerald-600 bg-emerald-50 shadow-[2px_2px_0_#059669]'
                          : 'border-[#d4b48c] bg-[#fffdf7] hover:border-amber-500'
                      }`}
                    >
                      <span className="text-xl leading-none">{sp.emoji}</span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-extrabold text-[#3d2817]">
                          {sp.name}
                        </div>
                        <div
                          className={`text-[10px] font-bold ${
                            sp.seedCost === 0
                              ? 'text-emerald-700'
                              : affordable
                                ? 'text-amber-800'
                                : 'text-rose-600'
                          }`}
                        >
                          {sp.seedCost === 0
                            ? '免费球茎'
                            : `${sp.seedCost} 🍯 / 粒`}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : discoveredCuttings.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#c29b6e] bg-[#fffaf0] px-3 py-2.5 text-center text-xs text-[#7c5634]">
                ✨ 还没有解锁杂交花卉呢！先用 1 号盆「绯红郁金香」+ 2 号盆「晨曦雏菊」试试首次花粉杂交吧～
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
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
                      className={`flex items-center gap-2 rounded-lg border-2 px-2.5 py-1.5 text-left transition-all ${
                        selected
                          ? 'border-emerald-600 bg-emerald-50 shadow-[2px_2px_0_#059669]'
                          : 'border-[#d4b48c] bg-[#fffdf7] hover:border-amber-500'
                      }`}
                    >
                      <span className="text-xl leading-none">{sp.emoji}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <span className="truncate text-xs font-extrabold text-[#3d2817]">
                            {sp.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-[10px] font-bold">
                          <span className={rStyle.badgeText}>
                            {TOWN_RARITY_META[sp.rarity].label}
                          </span>
                          <span className="text-amber-800">
                            · {sp.seedCost} 🍯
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
          <section className="rounded-xl border-[3px] border-[#8c5a32] bg-gradient-to-b from-[#e6f7ec] via-[#f7f4e2] to-[#e9d5b3] p-3 sm:p-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-base">🪴</span>
                <h3 className="text-sm font-extrabold text-[#422006]">
                  阳光红陶花架（6 盆温室栽培位）
                </h3>
              </div>
              <span className="rounded-full border border-emerald-500/40 bg-white/80 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900">
                浇水 2 次即盛放 · 盛放花卉可杂交或扎花束
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {garden.pots.map((pot: FlowerPot) => {
                const species = getFlowerSpeciesById(pot.speciesId);
                const isEmpty = !species || pot.stage === 0;
                const isBlooming = !!species && pot.stage === 3;
                const isParentA = parentPotA === pot.id;
                const isParentB = parentPotB === pot.id;
                const rStyle = species
                  ? RARITY_CARD_STYLE[species.rarity]
                  : RARITY_CARD_STYLE.common;
                const isRecentlyAnimated = recentAnimPot?.potIdx === pot.id;

                return (
                  <div
                    key={pot.id}
                    className={`relative flex min-w-0 flex-col justify-between rounded-xl border-2 p-2.5 transition-all ${
                      isParentA || isParentB
                        ? 'border-fuchsia-500 bg-fuchsia-50/90 shadow-[3px_3px_0_#c026d3]'
                        : isEmpty
                          ? 'border-dashed border-[#b08968] bg-[#fffdf7]/85 hover:border-emerald-600'
                          : `${rStyle.potFrame} ${rStyle.auraBg} shadow-[3px_3px_0_rgba(107,66,38,0.22)]`
                    }`}
                  >
                    {/* Pot Header Row */}
                    <div className="flex items-center justify-between gap-1">
                      <span className="rounded bg-[#6b4226]/10 px-1.5 py-0.5 text-[10px] font-extrabold text-[#6b4226]">
                        #{pot.id + 1} 号盆
                      </span>

                      <div className="flex items-center gap-1">
                        {isParentA && (
                          <span className="rounded border border-fuchsia-500 bg-fuchsia-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                            亲本 A
                          </span>
                        )}
                        {isParentB && (
                          <span className="rounded border border-violet-500 bg-violet-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                            亲本 B
                          </span>
                        )}
                        {species && (
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${rStyle.badgeBg} ${rStyle.badgeBorder} ${rStyle.badgeText}`}
                          >
                            {TOWN_RARITY_META[species.rarity].label}
                          </span>
                        )}
                        {!isEmpty && !isBlooming && (
                          <button
                            type="button"
                            onClick={() => handleClearPot(pot.id)}
                            className="rounded p-0.5 text-stone-400 hover:bg-stone-200/70 hover:text-rose-600"
                            title="清理花盆腾出位置"
                          >
                            <Trash2 className="h-3 w-3" />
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
                      className="my-1.5 flex cursor-pointer items-center gap-2.5 rounded-lg border border-[#d6be9c]/70 bg-gradient-to-b from-white/80 to-[#f5e7ce]/70 px-2.5 py-2 transition-transform active:scale-[0.98]"
                      title={
                        isEmpty
                          ? `点击种下 ${activeSeed.name}`
                          : !isBlooming
                            ? '点击立即浇水促进成长'
                            : '点击选入/取消杂交实验室亲本'
                      }
                    >
                      <div
                        className={`relative flex items-center justify-center rounded-lg border border-[#d9c3a3] bg-[#fffdf8] p-1 ${
                          isRecentlyAnimated ? 'scale-105' : ''
                        } transition-transform`}
                      >
                        <PixelPotSprite
                          species={species}
                          stage={pot.stage}
                          size={66}
                        />
                        {isBlooming && (
                          <span className="pointer-events-none absolute -right-1 -top-1 text-xs">
                            ✨
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        {isEmpty ? (
                          <>
                            <div className="text-xs font-extrabold text-[#7c5634]">
                              空闲红陶盆
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#8c6844]">
                              可种下：{activeSeed.emoji} {activeSeed.name}
                            </div>
                            <div className="mt-1 inline-block rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                              + 点击快速播种
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="truncate text-xs font-extrabold text-[#3d2817]">
                              {species.emoji} {species.name}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5">
                              <span
                                className={`text-[10px] font-bold ${
                                  isBlooming
                                    ? 'text-emerald-700'
                                    : 'text-sky-700'
                                }`}
                              >
                                {STAGE_LABEL[pot.stage]}
                              </span>
                              {/* 3-step pixel growth pips */}
                              <div className="flex gap-0.5">
                                {[1, 2, 3].map((step) => (
                                  <span
                                    key={step}
                                    className={`inline-block h-1.5 w-3 rounded-[2px] border ${
                                      pot.stage >= step
                                        ? isBlooming
                                          ? 'border-amber-600 bg-amber-400'
                                          : 'border-emerald-700 bg-emerald-400'
                                        : 'border-stone-300 bg-stone-200'
                                    }`}
                                  />
                                ))}
                              </div>
                            </div>
                            <div className="mt-1 text-[10px] font-semibold text-[#7c5634]">
                              售价 {species.sellCoins} 🍯 · 赠宠 +{species.petXp}{' '}
                              XP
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
                        className="flex w-full items-center justify-center gap-1 rounded-lg border-2 border-emerald-700 bg-emerald-600 px-2 py-1.5 text-xs font-extrabold text-white transition-colors hover:bg-emerald-500"
                      >
                        <Sprout className="h-3.5 w-3.5" />
                        <span>
                          播种 {activeSeed.emoji}{' '}
                          {activeSeed.seedCost === 0
                            ? '(免费)'
                            : `(-${activeSeed.seedCost}🍯)`}
                        </span>
                      </button>
                    ) : !isBlooming ? (
                      <button
                        type="button"
                        onClick={() => handleWater(pot.id)}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg border-2 border-sky-700 bg-sky-500 px-2 py-1.5 text-xs font-extrabold text-white transition-colors hover:bg-sky-400"
                      >
                        <Droplets className="h-3.5 w-3.5" />
                        <span>
                          💧 浇水催花（{pot.stage === 1 ? '花芽→含苞' : '含苞→盛放!'}
                          ）
                        </span>
                      </button>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleParent(pot.id)}
                            className={`flex items-center justify-center gap-1 rounded-lg border-2 px-2 py-1 text-[11px] font-extrabold transition-colors ${
                              isParentA || isParentB
                                ? 'border-fuchsia-700 bg-fuchsia-600 text-white hover:bg-fuchsia-500'
                                : 'border-purple-400 bg-purple-100 text-purple-900 hover:bg-purple-200'
                            }`}
                          >
                            <Sparkles className="h-3 w-3" />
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
                            className="flex items-center justify-center gap-1 rounded-lg border-2 border-sky-400 bg-sky-100 px-2 py-1 text-[11px] font-extrabold text-sky-900 transition-colors hover:bg-sky-200"
                            title="喷洒晨雾保持闪耀"
                          >
                            <Droplets className="h-3 w-3" />
                            <span>喷雾保鲜</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleHarvest(pot.id, 'sell')}
                            className="flex items-center justify-center gap-1 rounded-lg border-2 border-amber-700 bg-amber-400 px-2 py-1 text-[11px] font-extrabold text-amber-950 transition-colors hover:bg-amber-300"
                          >
                            <span>💰 扎花束</span>
                            <span>+{species.sellCoins}🍯</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleHarvest(pot.id, 'giftPet')}
                            className="flex items-center justify-center gap-1 rounded-lg border-2 border-rose-600 bg-rose-500 px-2 py-1 text-[11px] font-extrabold text-white transition-colors hover:bg-rose-400"
                            title={`送给萌宠获得 +${species.petXp} XP 与 +${Math.max(2, Math.floor(species.sellCoins * 0.4))} 🍯 回礼`}
                          >
                            <Heart className="h-3 w-3" />
                            <span>赠宠 +{species.petXp}XP</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Dedicated Cross-Pollination Lab Panel */}
          <section className="rounded-xl border-[3px] border-purple-700/80 bg-gradient-to-r from-[#faf5ff] via-[#fff7ed] to-[#ecfeff] p-3.5 shadow-[3px_3px_0_rgba(107,33,168,0.2)]">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg border-2 border-purple-600 bg-purple-100 text-sm">
                  ✨
                </span>
                <div>
                  <h3 className="text-sm font-extrabold text-purple-950">
                    ✨ 杂交实验室 · 花粉育种台
                  </h3>
                  <p className="text-[11px] text-purple-800/80">
                    挑选两盆「盛放」花卉采集花粉，培育稀有 / 史诗 / 传说新花种（不会消耗亲本花！）
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleAutoPickParents}
                className="flex items-center gap-1 rounded-lg border-2 border-purple-500 bg-white px-2.5 py-1 text-xs font-extrabold text-purple-900 transition-colors hover:bg-purple-100"
              >
                <Wand2 className="h-3.5 w-3.5 text-purple-600" />
                <span>智能推荐组合</span>
              </button>
            </div>

            <div className="grid grid-cols-1 items-center gap-3 lg:grid-cols-[1fr_auto_1fr_auto_1.3fr]">
              {/* Parent A Slot */}
              <div className="flex min-w-0 items-center gap-2 rounded-lg border-2 border-fuchsia-400 bg-white/95 p-2">
                {potASpecies ? (
                  <>
                    <PixelPotSprite
                      species={potASpecies}
                      stage={3}
                      size={44}
                      showPot={false}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-bold text-fuchsia-700">
                        亲本 A · #{(parentPotA ?? 0) + 1} 号盆
                      </div>
                      <div className="truncate text-xs font-extrabold text-[#3d2817]">
                        {potASpecies.emoji} {potASpecies.name}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setParentPotA(null);
                      }}
                      className="rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                      aria-label="清空亲本 A"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </>
                ) : (
                  <div className="flex w-full items-center justify-center py-2 text-center text-xs font-semibold text-stone-400">
                    亲本 A（点击盛放花盆选入）
                  </div>
                )}
              </div>

              <div className="text-center text-lg font-black text-purple-600">
                +
              </div>

              {/* Parent B Slot */}
              <div className="flex min-w-0 items-center gap-2 rounded-lg border-2 border-violet-400 bg-white/95 p-2">
                {potBSpecies ? (
                  <>
                    <PixelPotSprite
                      species={potBSpecies}
                      stage={3}
                      size={44}
                      showPot={false}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-bold text-violet-700">
                        亲本 B · #{(parentPotB ?? 0) + 1} 号盆
                      </div>
                      <div className="truncate text-xs font-extrabold text-[#3d2817]">
                        {potBSpecies.emoji} {potBSpecies.name}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setParentPotB(null);
                      }}
                      className="rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                      aria-label="清空亲本 B"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </>
                ) : (
                  <div className="flex w-full items-center justify-center py-2 text-center text-xs font-semibold text-stone-400">
                    亲本 B（点击盛放花盆选入）
                  </div>
                )}
              </div>

              <div className="text-center text-lg font-black text-amber-600">
                ➜
              </div>

              {/* Recipe Preview & Breed Action */}
              <div className="flex min-w-0 flex-col gap-2 rounded-lg border-2 border-amber-400 bg-amber-50/90 p-2.5">
                <div className="flex items-center gap-2">
                  {labPreview.valid && labPreview.resultSpecies ? (
                    <>
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-amber-400 bg-white">
                        {labPreview.isAlreadyDiscovered ? (
                          <PixelPotSprite
                            species={labPreview.resultSpecies}
                            stage={3}
                            size={40}
                            showPot={false}
                          />
                        ) : (
                          <span className="text-xl font-black text-purple-600">
                            ❓
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="truncate text-xs font-extrabold text-amber-950">
                            {labPreview.isAlreadyDiscovered
                              ? `${labPreview.resultSpecies.emoji} ${labPreview.resultSpecies.name}`
                              : labPreview.isExactHybrid
                                ? '✨ 未知杂交新品种！'
                                : `${labPreview.resultSpecies.emoji} ${labPreview.resultSpecies.name}`}
                          </span>
                          <span
                            className={`rounded border px-1 py-0.5 text-[9px] font-bold ${
                              RARITY_CARD_STYLE[labPreview.resultSpecies.rarity]
                                .badgeBg
                            } ${
                              RARITY_CARD_STYLE[labPreview.resultSpecies.rarity]
                                .badgeBorder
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
                        <p className="mt-0.5 text-[10px] leading-snug text-amber-900/85">
                          {labPreview.hintText}
                        </p>
                      </div>
                    </>
                  ) : (
                    <p className="text-[11px] font-semibold text-amber-900/80">
                      {labPreview.hintText}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] font-bold text-[#7c5634]">
                    {firstEmptyPotIdx >= 0
                      ? `📍 育芽位：#${firstEmptyPotIdx + 1} 号空盆`
                      : '🧺 花架已满：将直收花篮并点亮图鉴'}
                  </span>

                  <button
                    type="button"
                    disabled={!labPreview.valid}
                    onClick={handleCrossPollinate}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border-2 px-3 py-1.5 text-xs font-extrabold transition-all ${
                      labPreview.valid
                        ? 'border-purple-800 bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white shadow-[2px_2px_0_#581c87] hover:from-fuchsia-500 hover:to-purple-500 active:translate-y-0.5'
                        : 'cursor-not-allowed border-stone-300 bg-stone-200 text-stone-400'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>✨ 立即花粉杂交</span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Bottom Botanical Codex: All 12 Pixel Flowers + Breeding Hints */}
          <section className="rounded-xl border-2 border-[#b08968] bg-[#fffaf0] p-3.5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-emerald-700" />
                <h3 className="text-sm font-extrabold text-[#422006]">
                  📖 12 花卉杂交图鉴（已点亮 {discoveredCount} /{' '}
                  {totalSpeciesCount}）
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-1 text-[11px] font-bold">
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
                    onClick={() => {
                      soundEngine.playClick();
                      setCodexFilter(key);
                    }}
                    className={`rounded-md border px-2 py-0.5 transition-colors ${
                      codexFilter === key
                        ? 'border-[#6b4226] bg-[#6b4226] text-amber-50'
                        : 'border-[#d4b48c] bg-white text-[#6b4226] hover:bg-amber-50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {codexList.map((sp) => {
                const unlocked = garden.discovered.includes(sp.id);
                const harvestCount = garden.harvested[sp.id] ?? 0;
                const rStyle = RARITY_CARD_STYLE[sp.rarity];

                return (
                  <div
                    key={sp.id}
                    className={`flex min-w-0 gap-2.5 rounded-xl border-2 p-2.5 transition-all ${
                      unlocked
                        ? `${rStyle.potFrame} ${rStyle.auraBg}`
                        : 'border-dashed border-stone-300 bg-stone-100/75'
                    }`}
                  >
                    <div
                      className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border ${
                        unlocked
                          ? 'border-[#d9c3a3] bg-white'
                          : 'border-stone-300 bg-stone-200/80'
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
                        <span className="truncate text-xs font-extrabold text-[#3d2817]">
                          {unlocked ? `${sp.emoji} ${sp.name}` : '❓ 未解锁花卉'}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[9px] font-bold ${rStyle.badgeBg} ${rStyle.badgeBorder} ${rStyle.badgeText}`}
                        >
                          {TOWN_RARITY_META[sp.rarity].label}
                        </span>
                      </div>

                      {unlocked ? (
                        <>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] font-bold text-[#6b4226]">
                            <span>💰 {sp.sellCoins} 🍯</span>
                            <span>🐾 +{sp.petXp} XP</span>
                            {harvestCount > 0 && (
                              <span className="text-emerald-700">
                                🧺 已收获 {harvestCount}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-[#5c3a21]/90">
                            {sp.desc}
                          </p>
                          <div className="mt-1 rounded bg-white/75 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-900">
                            {sp.recipeHint}
                          </div>
                        </>
                      ) : (
                        <>
                          <p className="mt-1 text-[10px] font-semibold text-stone-600">
                            价值 {sp.sellCoins} 🍯 · 赠宠 +{sp.petXp} XP
                          </p>
                          <div className="mt-1.5 rounded border border-amber-300/80 bg-amber-50 px-1.5 py-1 text-[10px] font-bold leading-snug text-amber-900">
                            💡 {sp.recipeHint}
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
