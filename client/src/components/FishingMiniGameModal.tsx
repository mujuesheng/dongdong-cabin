import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  FISH_SPECIES,
  TOWN_RARITY_META,
  claimFishingMilestoneReward,
  getDailyFishingForecast,
  getFishingMilestoneStatus,
  getTownHoneyCoins,
  loadTownMeta,
  recordFishCatch,
  rollFishSizeCm,
  rollRandomFishSpecies,
  type FishSpeciesDef,
  type RarityTier,
  type TownMetaState,
} from '../lib/townEconomy';
import { soundEngine } from '../lib/sound';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { isPixelcoreReducedMotion } from '../lib/pixelcoreLighting2D';
import {
  emitKoiBurst,
  emitKoiSplash,
  emitKoiVictoryShower,
  renderKoiParticles,
  spawnKoiParticle,
  updateKoiParticles,
  type KoiParticle,
} from '../lib/koiParticleEngine';
import { PixelUiIcon } from './PixelUiIcons';

export interface FishingMiniGameModalProps {
  open: boolean;
  onClose: () => void;
  onFishCaught?: (fishName: string, coins: number) => void;
  onOpenAquarium?: () => void;
}

type ModalTab = 'play' | 'codex';
type FishingPhase = 'idle' | 'waiting' | 'bite' | 'reeling' | 'caught' | 'escaped';

interface CatchOutcome {
  species: FishSpeciesDef;
  isNew: boolean;
  isPerfect: boolean;
  coinsEarned: number;
  crownBonusCoins: number;
  countOwned: number;
  freshFishAdded: number;
  sizeCm: number;
  isCrownGiant: boolean;
  isNewRecord: boolean;
  bestSizeCm: number;
}

interface WaterBubble {
  x: number;
  y: number;
  r: number;
  vy: number;
  alpha: number;
}

const TANK_WIDTH = 96;
const TANK_HEIGHT = 260;
const FISH_HALF_H = 12;

interface FishingCanvasGradients {
  idleWater: CanvasGradient;
  reelWater: CanvasGradient;
  catchBarLocked: CanvasGradient;
  catchBarIdle: CanvasGradient;
}

const fishingGradientCache = new WeakMap<
  CanvasRenderingContext2D,
  FishingCanvasGradients
>();

function getFishingCanvasGradients(
  ctx: CanvasRenderingContext2D
): FishingCanvasGradients {
  const existing = fishingGradientCache.get(ctx);
  if (existing) return existing;

  const idleWater = ctx.createLinearGradient(0, 0, 0, TANK_HEIGHT);
  idleWater.addColorStop(0, '#38bdf8');
  idleWater.addColorStop(0.28, '#0284c7');
  idleWater.addColorStop(0.75, '#075985');
  idleWater.addColorStop(1, '#082f49');

  const reelWater = ctx.createLinearGradient(0, 0, 0, TANK_HEIGHT);
  reelWater.addColorStop(0, '#38bdf8');
  reelWater.addColorStop(0.26, '#0284c7');
  reelWater.addColorStop(0.74, '#075985');
  reelWater.addColorStop(1, '#082f49');

  const bx = 12;
  const bw = TANK_WIDTH - 24;
  const catchBarLocked = ctx.createLinearGradient(bx, 0, bx + bw, 0);
  catchBarLocked.addColorStop(0, '#34d399');
  catchBarLocked.addColorStop(0.5, '#10b981');
  catchBarLocked.addColorStop(1, '#059669');

  const catchBarIdle = ctx.createLinearGradient(bx, 0, bx + bw, 0);
  catchBarIdle.addColorStop(0, 'rgba(163, 230, 53, 0.72)');
  catchBarIdle.addColorStop(0.5, 'rgba(132, 204, 22, 0.62)');
  catchBarIdle.addColorStop(1, 'rgba(101, 163, 13, 0.72)');

  const created: FishingCanvasGradients = {
    idleWater,
    reelWater,
    catchBarLocked,
    catchBarIdle,
  };
  fishingGradientCache.set(ctx, created);
  return created;
}

function getBarHeightForDifficulty(difficulty: 1 | 2 | 3 | 4 | 5): number {
  switch (difficulty) {
    case 1:
      return 78;
    case 2:
      return 72;
    case 3:
      return 66;
    case 4:
      return 60;
    case 5:
      return 54;
  }
}

type FishArtFamily =
  | 'jellyfish'
  | 'puffer'
  | 'angelfish'
  | 'eel'
  | 'arowana'
  | 'kun'
  | 'clownfish'
  | 'koi'
  | 'streamlined'
  | 'carp';

function getFishArtFamily(speciesId?: string): FishArtFamily {
  switch (speciesId) {
    case 'moonlight_jelly':
      return 'jellyfish';
    case 'blue_moon_puffer':
      return 'puffer';
    case 'rainbow_angelfish':
      return 'angelfish';
    case 'crimson_sakura_eel':
    case 'abyssal_star_eel':
    case 'moss_loach':
      return 'eel';
    case 'golden_arowana':
      return 'arowana';
    case 'starry_kun_hatchling':
      return 'kun';
    case 'coral_clownfish':
      return 'clownfish';
    case 'stardew_koi':
    case 'honey_minnow':
      return 'koi';
    case 'sakura_tetra':
    case 'silver_dace':
    case 'amber_trout':
      return 'streamlined';
    case 'emerald_bass':
    case 'brook_crucian':
    default:
      return 'carp';
  }
}

/** Crisp pixel-art fish SVG with distinct silhouettes per species family */
function PixelFishArt({
  speciesId,
  bodyColor,
  finColor,
  silhouette = false,
  size = 56,
}: {
  speciesId?: string;
  bodyColor: string;
  finColor: string;
  silhouette?: boolean;
  size?: number;
}) {
  const body = silhouette ? '#3b2d22' : bodyColor;
  const fin = silhouette ? '#2a1f17' : finColor;
  const highlight = silhouette ? '#4a382a' : 'rgba(255,255,255,0.45)';
  const eyeBg = silhouette ? '#5c4736' : '#ffffff';
  const eye = silhouette ? '#5c4736' : '#18181b';
  const family = getFishArtFamily(speciesId);

  return (
    <svg
      width={size}
      height={Math.round(size * 0.68)}
      viewBox="0 0 24 16"
      shapeRendering="crispEdges"
      className="pixel-art shrink-0"
      aria-hidden="true"
    >
      {family === 'jellyfish' && (
        <>
          {/* Translucent glowing umbrella bell */}
          <rect x="8" y="1" width="8" height="2" fill={body} />
          <rect x="6" y="3" width="12" height="4" fill={body} />
          <rect x="5" y="6" width="14" height="2" fill={body} />
          {/* Rim scallops */}
          <rect x="6" y="8" width="2" height="1" fill={fin} />
          <rect x="10" y="8" width="4" height="1" fill={fin} />
          <rect x="16" y="8" width="2" height="1" fill={fin} />
          {/* Shimmer highlight on bell */}
          <rect x="8" y="3" width="5" height="2" fill={highlight} />
          {/* Cute glowing eyes */}
          <rect x="9" y="5" width="1" height="1" fill={eye} />
          <rect x="14" y="5" width="1" height="1" fill={eye} />
          {/* Waving pixel tentacles */}
          <rect x="7" y="9" width="1" height="4" fill={fin} />
          <rect x="8" y="12" width="1" height="3" fill={fin} />
          <rect x="11" y="9" width="1" height="5" fill={body} />
          <rect x="10" y="13" width="1" height="2" fill={fin} />
          <rect x="13" y="9" width="1" height="4" fill={fin} />
          <rect x="14" y="12" width="1" height="3" fill={body} />
          <rect x="16" y="9" width="1" height="3" fill={fin} />
          <rect x="17" y="11" width="1" height="3" fill={fin} />
        </>
      )}

      {family === 'puffer' && (
        <>
          {/* Perimeter spikes */}
          <rect x="11" y="1" width="2" height="1" fill={fin} />
          <rect x="7" y="2" width="1" height="1" fill={fin} />
          <rect x="16" y="2" width="1" height="1" fill={fin} />
          <rect x="5" y="7" width="1" height="2" fill={fin} />
          <rect x="18" y="5" width="1" height="1" fill={fin} />
          <rect x="11" y="14" width="2" height="1" fill={fin} />
          <rect x="7" y="13" width="1" height="1" fill={fin} />
          <rect x="16" y="13" width="1" height="1" fill={fin} />
          {/* Tiny fluttering tail */}
          <rect x="2" y="6" width="2" height="4" fill={fin} />
          <rect x="4" y="7" width="2" height="2" fill={fin} />
          {/* Plump round balloon body */}
          <rect x="8" y="2" width="8" height="12" fill={body} />
          <rect x="6" y="4" width="12" height="8" fill={body} />
          <rect x="18" y="7" width="2" height="2" fill={fin} />
          {/* Pale belly & upper highlight */}
          <rect x="9" y="11" width="7" height="2" fill={highlight} />
          <rect x="9" y="4" width="4" height="2" fill={highlight} />
          {/* Side fin & big round eye */}
          <rect x="10" y="8" width="2" height="2" fill={fin} />
          <rect x="14" y="5" width="3" height="3" fill={eyeBg} />
          <rect x="15" y="6" width="2" height="2" fill={eye} />
        </>
      )}

      {family === 'angelfish' && (
        <>
          {/* Dramatic tall trailing dorsal & anal veil fins */}
          <rect x="8" y="0" width="2" height="2" fill={fin} />
          <rect x="9" y="1" width="4" height="2" fill={fin} />
          <rect x="10" y="3" width="5" height="2" fill={fin} />
          <rect x="8" y="14" width="2" height="2" fill={fin} />
          <rect x="9" y="13" width="4" height="2" fill={fin} />
          <rect x="10" y="11" width="5" height="2" fill={fin} />
          {/* Flowing ribbon tail */}
          <rect x="1" y="4" width="3" height="2" fill={fin} />
          <rect x="3" y="6" width="3" height="4" fill={fin} />
          <rect x="1" y="10" width="3" height="2" fill={fin} />
          {/* Tall diamond body */}
          <rect x="6" y="5" width="12" height="6" fill={body} />
          <rect x="9" y="4" width="8" height="8" fill={body} />
          <rect x="18" y="6" width="2" height="4" fill={body} />
          <rect x="20" y="7" width="1" height="2" fill={body} />
          {/* Graceful iridescent vertical stripe & sheen */}
          <rect x="11" y="4" width="2" height="8" fill={fin} />
          <rect x="14" y="5" width="2" height="2" fill={highlight} />
          {/* Eye */}
          <rect x="16" y="6" width="2" height="2" fill={eyeBg} />
          <rect x="17" y="6" width="1" height="2" fill={eye} />
        </>
      )}

      {family === 'eel' && (
        <>
          {/* Flowing dorsal ribbon crest */}
          <rect x="3" y="5" width="5" height="2" fill={fin} />
          <rect x="9" y="3" width="6" height="2" fill={fin} />
          <rect x="15" y="4" width="4" height="2" fill={fin} />
          {/* Sinuous S-curve elongated body */}
          <rect x="1" y="8" width="4" height="3" fill={body} />
          <rect x="4" y="7" width="5" height="4" fill={body} />
          <rect x="8" y="5" width="6" height="4" fill={body} />
          <rect x="13" y="6" width="5" height="4" fill={body} />
          <rect x="17" y="7" width="4" height="3" fill={body} />
          <rect x="21" y="8" width="2" height="2" fill={body} />
          {/* Ribbon tail tip */}
          <rect x="0" y="9" width="2" height="2" fill={fin} />
          {/* Species accent: star spots (abyssal) or whiskers (loach) or sheen */}
          {speciesId === 'abyssal_star_eel' ? (
            <>
              <rect x="6" y="8" width="1" height="1" fill={fin} />
              <rect x="11" y="6" width="1" height="1" fill={fin} />
              <rect x="15" y="7" width="1" height="1" fill={fin} />
            </>
          ) : speciesId === 'moss_loach' ? (
            <>
              <rect x="21" y="10" width="2" height="1" fill={fin} />
              <rect x="22" y="7" width="1" height="1" fill={fin} />
            </>
          ) : (
            <rect x="9" y="6" width="5" height="1" fill={highlight} />
          )}
          {/* Eye */}
          <rect x="18" y="7" width="2" height="2" fill={eyeBg} />
          <rect x="19" y="7" width="1" height="2" fill={eye} />
        </>
      )}

      {family === 'arowana' && (
        <>
          {/* Sweeping rear dorsal & anal fins */}
          <rect x="5" y="3" width="6" height="2" fill={fin} />
          <rect x="6" y="11" width="6" height="2" fill={fin} />
          {/* Fan tail */}
          <rect x="1" y="4" width="2" height="8" fill={fin} />
          <rect x="3" y="5" width="2" height="6" fill={fin} />
          {/* Sleek majestic elongated body */}
          <rect x="5" y="5" width="16" height="6" fill={body} />
          <rect x="19" y="4" width="3" height="5" fill={body} />
          {/* Dragon barbels on upturned chin */}
          <rect x="21" y="9" width="2" height="1" fill={fin} />
          <rect x="22" y="10" width="1" height="2" fill={fin} />
          {/* Metallic scale luster */}
          <rect x="7" y="6" width="10" height="2" fill={highlight} />
          <rect x="13" y="9" width="4" height="2" fill={fin} />
          {/* Regal eye */}
          <rect x="18" y="5" width="2" height="2" fill={eyeBg} />
          <rect x="19" y="5" width="1" height="2" fill={eye} />
        </>
      )}

      {family === 'kun' && (
        <>
          {/* Grand mythical whale-kun fluke tail */}
          <rect x="0" y="3" width="2" height="3" fill={fin} />
          <rect x="1" y="5" width="3" height="6" fill={fin} />
          <rect x="0" y="10" width="2" height="3" fill={fin} />
          {/* Sweeping cosmic wing pectoral fins */}
          <rect x="9" y="1" width="6" height="2" fill={fin} />
          <rect x="11" y="0" width="3" height="1" fill={fin} />
          <rect x="8" y="12" width="6" height="3" fill={fin} />
          <rect x="10" y="15" width="3" height="1" fill={fin} />
          {/* Broad noble whale-kun body */}
          <rect x="4" y="5" width="16" height="7" fill={body} />
          <rect x="7" y="3" width="12" height="10" fill={body} />
          <rect x="19" y="5" width="3" height="6" fill={body} />
          <rect x="22" y="6" width="1" height="4" fill={body} />
          {/* Starry constellation spots & crown glint */}
          <rect x="8" y="6" width="1" height="1" fill={fin} />
          <rect x="11" y="5" width="2" height="1" fill={highlight} />
          <rect x="13" y="8" width="1" height="1" fill={fin} />
          <rect x="16" y="4" width="2" height="1" fill={fin} />
          {/* Luminous eye */}
          <rect x="18" y="6" width="2" height="2" fill={eyeBg} />
          <rect x="19" y="6" width="1" height="2" fill={eye} />
        </>
      )}

      {family === 'clownfish' && (
        <>
          {/* Rounded fan tail & fins */}
          <rect x="2" y="5" width="3" height="6" fill={body} />
          <rect x="1" y="6" width="1" height="4" fill={fin} />
          <rect x="9" y="2" width="6" height="2" fill={body} />
          <rect x="10" y="12" width="5" height="2" fill={body} />
          {/* Plump reef body */}
          <rect x="5" y="4" width="14" height="8" fill={body} />
          <rect x="19" y="5" width="2" height="6" fill={body} />
          {/* Iconic vertical white clownfish bands */}
          <rect x="7" y="4" width="2" height="8" fill={fin} />
          <rect x="12" y="3" width="2" height="10" fill={fin} />
          <rect x="16" y="4" width="1" height="8" fill={fin} />
          {/* Eye */}
          <rect x="18" y="6" width="2" height="2" fill={eyeBg} />
          <rect x="19" y="6" width="1" height="2" fill={eye} />
        </>
      )}

      {family === 'koi' && (
        <>
          {/* Flowing koi tail */}
          <rect x="1" y="3" width="2" height="3" fill={fin} />
          <rect x="2" y="5" width="3" height="6" fill={fin} />
          <rect x="1" y="10" width="2" height="3" fill={fin} />
          {/* Dorsal & ventral fins */}
          <rect x="9" y="2" width="6" height="2" fill={fin} />
          <rect x="10" y="12" width="5" height="2" fill={fin} />
          {/* Plump lucky koi body */}
          <rect x="5" y="5" width="14" height="6" fill={body} />
          <rect x="7" y="4" width="11" height="8" fill={body} />
          <rect x="19" y="6" width="2" height="4" fill={body} />
          {/* Koi calico patches & whisker */}
          <rect x="8" y="4" width="4" height="3" fill={fin} />
          <rect x="13" y="8" width="3" height="3" fill={fin} />
          <rect x="9" y="5" width="6" height="1" fill={highlight} />
          {speciesId === 'stardew_koi' && <rect x="21" y="9" width="2" height="1" fill={fin} />}
          {/* Eye */}
          <rect x="17" y="6" width="2" height="2" fill={eyeBg} />
          <rect x="18" y="6" width="1" height="2" fill={eye} />
        </>
      )}

      {family === 'streamlined' && (
        <>
          {/* Deeply forked swift tail */}
          <rect x="1" y="3" width="2" height="2" fill={fin} />
          <rect x="2" y="5" width="2" height="6" fill={fin} />
          <rect x="1" y="11" width="2" height="2" fill={fin} />
          {/* Sleek dorsal & adipose fins */}
          <rect x="10" y="3" width="4" height="2" fill={fin} />
          <rect x="6" y="4" width="2" height="1" fill={fin} />
          <rect x="10" y="11" width="4" height="2" fill={fin} />
          {/* Slender hydrodynamic body */}
          <rect x="4" y="6" width="16" height="4" fill={body} />
          <rect x="7" y="5" width="11" height="6" fill={body} />
          <rect x="20" y="7" width="2" height="2" fill={body} />
          {/* Bright lateral shimmer stripe */}
          <rect x="6" y="7" width="11" height="2" fill={highlight} />
          <rect x="11" y="9" width="3" height="1" fill={fin} />
          {/* Eye */}
          <rect x="17" y="6" width="2" height="2" fill={eyeBg} />
          <rect x="18" y="6" width="1" height="2" fill={eye} />
        </>
      )}

      {family === 'carp' && (
        <>
          {/* Tail fin */}
          <rect x="1" y="4" width="2" height="2" fill={fin} />
          <rect x="2" y="6" width="3" height="4" fill={fin} />
          <rect x="1" y="10" width="2" height="2" fill={fin} />
          {/* Dorsal fin (spiky crest for bass, smooth arch for crucian) */}
          {speciesId === 'emerald_bass' ? (
            <>
              <rect x="8" y="2" width="2" height="2" fill={fin} />
              <rect x="11" y="1" width="2" height="3" fill={fin} />
              <rect x="14" y="2" width="2" height="2" fill={fin} />
            </>
          ) : (
            <>
              <rect x="9" y="2" width="6" height="2" fill={fin} />
              <rect x="11" y="1" width="3" height="1" fill={fin} />
            </>
          )}
          {/* Ventral fin */}
          <rect x="10" y="12" width="4" height="2" fill={fin} />
          {/* Main sturdy body */}
          <rect x="5" y="5" width="14" height="6" fill={body} />
          <rect x="7" y="4" width="10" height="8" fill={body} />
          <rect x="19" y="6" width="2" height="4" fill={body} />
          <rect x="21" y="7" width="1" height="2" fill={body} />
          {/* Subtle scale highlight */}
          <rect x="8" y="5" width="7" height="2" fill={highlight} />
          {/* Pectoral fin */}
          <rect x="11" y="8" width="3" height="2" fill={fin} />
          {/* Eye */}
          <rect x="16" y="6" width="2" height="2" fill={eyeBg} />
          <rect x="17" y="6" width="1" height="2" fill={eye} />
        </>
      )}
    </svg>
  );
}

function DifficultyStars({ difficulty }: { difficulty: number }) {
  return (
    <span className="inline-flex items-center gap-0.5 text-[11px] leading-none">
      {[1, 2, 3, 4, 5].map((i) => (
        <span
          key={i}
          className={i <= difficulty ? 'text-amber-500' : 'text-[#c9b08a]'}
        >
          ★
        </span>
      ))}
    </span>
  );
}

export function FishingMiniGameModal({
  open,
  onClose,
  onFishCaught,
  onOpenAquarium,
}: FishingMiniGameModalProps) {
  const [tab, setTab] = useState<ModalTab>('play');
  const [phase, setPhase] = useState<FishingPhase>('idle');
  const [coins, setCoins] = useState<number>(0);
  const [meta, setMeta] = useState<TownMetaState>(() => loadTownMeta());
  const [activeFish, setActiveFish] = useState<FishSpeciesDef | null>(null);
  const [outcome, setOutcome] = useState<CatchOutcome | null>(null);
  const [selectedCodexFish, setSelectedCodexFish] = useState<FishSpeciesDef | null>(null);

  // Live HUD state synced smoothly from rAF
  const [progressPct, setProgressPct] = useState<number>(30);
  const [isOverlapping, setIsOverlapping] = useState<boolean>(true);
  const [isHoldingInput, setIsHoldingInput] = useState<boolean>(false);
  const [sessionCatches, setSessionCatches] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [milestoneNotice, setMilestoneNotice] = useState<string | null>(null);
  const [milestoneNoticeTone, setMilestoneNoticeTone] = useState<'ok' | 'err'>('ok');

  const dailyForecast = useMemo(() => {
    void open;
    return getDailyFishingForecast();
  }, [open]);

  const dailyForecastRef = useRef(dailyForecast);
  dailyForecastRef.current = dailyForecast;

  const dialogRootRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef<boolean>(false);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const playTabRef = useRef<HTMLButtonElement | null>(null);
  const codexTabRef = useRef<HTMLButtonElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const koiParticlesRef = useRef<KoiParticle[]>([]);
  const holdingRef = useRef<boolean>(false);
  const pointerHoldingRef = useRef<boolean>(false);
  const heldKeysRef = useRef<Set<string>>(new Set());
  const timersRef = useRef<number[]>([]);
  const deferredCleanupsRef = useRef<Set<() => void>>(new Set());
  const milestoneNoticeTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const windowBlurredRef = useRef<boolean>(false);
  const openRef = useRef<boolean>(open);
  openRef.current = open;
  const onFishCaughtRef = useRef(onFishCaught);
  onFishCaughtRef.current = onFishCaught;

  const clearAllTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
    for (const cleanup of deferredCleanupsRef.current) {
      cleanup();
    }
    deferredCleanupsRef.current.clear();
  }, []);

  const scheduleWhenActive = useCallback((fn: () => void) => {
    const isBlocked = () =>
      windowBlurredRef.current ||
      (typeof document !== 'undefined' && document.hidden) ||
      isElementOccludedByBlockingDialog(modalRef.current);
    if (!openRef.current) return;
    if (!isBlocked()) {
      fn();
      return;
    }
    const tryResume = () => {
      if (!openRef.current) {
        cleanup();
        return;
      }
      if (isBlocked()) return;
      cleanup();
      fn();
    };
    const onFocusResume = () => {
      windowBlurredRef.current = false;
      tryResume();
    };
    const unsubDialogs = subscribeVisibleDialogs(tryResume);
    document.addEventListener('visibilitychange', tryResume);
    window.addEventListener('focus', onFocusResume);
    const cleanup = () => {
      unsubDialogs();
      document.removeEventListener('visibilitychange', tryResume);
      window.removeEventListener('focus', onFocusResume);
      deferredCleanupsRef.current.delete(cleanup);
    };
    deferredCleanupsRef.current.add(cleanup);
  }, []);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const syncHoldState = useCallback(() => {
    const nextHolding = pointerHoldingRef.current || heldKeysRef.current.size > 0;
    holdingRef.current = nextHolding;
    setIsHoldingInput(nextHolding);
  }, []);

  const setPointerHoldState = useCallback(
    (holding: boolean) => {
      pointerHoldingRef.current = holding;
      syncHoldState();
    },
    [syncHoldState]
  );

  const setKeyHoldState = useCallback(
    (code: string, holding: boolean) => {
      if (holding) {
        heldKeysRef.current.add(code);
      } else {
        heldKeysRef.current.delete(code);
      }
      syncHoldState();
    },
    [syncHoldState]
  );

  const clearAllHoldStates = useCallback(() => {
    pointerHoldingRef.current = false;
    heldKeysRef.current.clear();
    holdingRef.current = false;
    setIsHoldingInput(false);
  }, []);

  const handleClose = useCallback(() => {
    clearAllTimers();
    stopLoop();
    clearAllHoldStates();
    soundEngine.playClick();
    onClose();
  }, [clearAllTimers, stopLoop, clearAllHoldStates, onClose]);

  // Track window blur/focus across waiting/bite/reeling phases while modal is open
  useEffect(() => {
    if (!open) {
      windowBlurredRef.current = false;
      return;
    }
    windowBlurredRef.current = false;
    const onBlur = () => {
      windowBlurredRef.current = true;
    };
    const onFocus = () => {
      windowBlurredRef.current = false;
    };
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      windowBlurredRef.current = false;
    };
  }, [open]);

  // Sync wallet & codex whenever modal opens (and live across cross-modal/tab updates); clean up on close
  useEffect(() => {
    if (open) {
      const syncWalletAndCodex = () => {
        setCoins(getTownHoneyCoins());
        setMeta(loadTownMeta());
      };
      const onStorage = (ev: StorageEvent) => {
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
        syncWalletAndCodex();
      };
      syncWalletAndCodex();
      setPhase('idle');
      setActiveFish(null);
      setOutcome(null);
      setProgressPct(30);
      setIsOverlapping(true);
      clearAllHoldStates();
      setMilestoneNotice(null);
      koiParticlesRef.current = [];
      window.addEventListener('dongdong:coins-changed', syncWalletAndCodex);
      window.addEventListener('storage', onStorage);
      return () => {
        window.removeEventListener('dongdong:coins-changed', syncWalletAndCodex);
        window.removeEventListener('storage', onStorage);
      };
    } else {
      clearAllTimers();
      stopLoop();
      if (milestoneNoticeTimerRef.current !== null) {
        window.clearTimeout(milestoneNoticeTimerRef.current);
        milestoneNoticeTimerRef.current = null;
      }
      clearAllHoldStates();
      koiParticlesRef.current = [];
    }
  }, [open, clearAllTimers, stopLoop, clearAllHoldStates]);

  // Reset full fishing session, codex selection, tab, wallet & timers unconditionally on save-slot switch (even when closed)
  useEffect(() => {
    const handleSlotChanged = () => {
      clearAllTimers();
      stopLoop();
      if (milestoneNoticeTimerRef.current !== null) {
        window.clearTimeout(milestoneNoticeTimerRef.current);
        milestoneNoticeTimerRef.current = null;
      }
      setCoins(getTownHoneyCoins());
      setMeta(loadTownMeta());
      setTab('play');
      setPhase('idle');
      setActiveFish(null);
      setOutcome(null);
      setSelectedCodexFish(null);
      setProgressPct(30);
      setIsOverlapping(true);
      clearAllHoldStates();
      setSessionCatches(0);
      setStreak(0);
      setMilestoneNotice(null);
      koiParticlesRef.current = [];
    };
    window.addEventListener('furrytown:save-slot-changed', handleSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', handleSlotChanged);
    };
  }, [clearAllTimers, stopLoop, clearAllHoldStates]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearAllTimers();
      stopLoop();
      if (milestoneNoticeTimerRef.current !== null) {
        window.clearTimeout(milestoneNoticeTimerRef.current);
        milestoneNoticeTimerRef.current = null;
      }
    };
  }, [clearAllTimers, stopLoop]);

  // Start casting the line
  const castLine = useCallback(() => {
    clearAllTimers();
    stopLoop();
    clearAllHoldStates();
    setOutcome(null);
    setProgressPct(30);
    setIsOverlapping(true);
    setPhase('waiting');
    soundEngine.playWaterSplash();
    // Bobber cast splash: sculpted curved water drops + iridescent bubbles + ripple ring
    emitKoiSplash(koiParticlesRef.current, TANK_WIDTH / 2, 26, '#38bdf8', 14);

    const rolled = rollRandomFishSpecies();
    setActiveFish(rolled);

    // Suspenseful bobber ripple: 0.7s - 1.4s
    const waitMs = 700 + Math.floor(Math.random() * 700);
    const biteTimer = window.setTimeout(() => {
      if (!openRef.current) return;
      scheduleWhenActive(() => {
        if (!openRef.current) return;
        setPhase('bite');
        soundEngine.playCatMeow();
        // Dramatic bite splash + golden alert star glints
        emitKoiSplash(koiParticlesRef.current, TANK_WIDTH / 2, 42, '#7dd3fc', 18);
        emitKoiBurst(koiParticlesRef.current, TANK_WIDTH / 2, 42, '#facc15', {
          count: 8,
          speed: 88,
          coreColor: '#ffffff',
          kind: 'starGlint',
          gravity: 55,
          ringRadius: 24,
        });

        const reelTimer = window.setTimeout(() => {
          if (!openRef.current) return;
          scheduleWhenActive(() => {
            if (!openRef.current) return;
            setPhase('reeling');
          });
        }, 420);
        timersRef.current.push(reelTimer);
      });
    }, waitMs);
    timersRef.current.push(biteTimer);
  }, [clearAllTimers, stopLoop, clearAllHoldStates, scheduleWhenActive]);

  const hookBiteNow = useCallback(
    (source?: { kind: 'pointer' } | { kind: 'key'; code: string }) => {
      clearAllTimers();
      setPhase('reeling');
      if (source?.kind === 'key') {
        setKeyHoldState(source.code, true);
      } else if (source?.kind === 'pointer') {
        setPointerHoldState(true);
      } else {
        syncHoldState();
      }
    },
    [clearAllTimers, setKeyHoldState, setPointerHoldState, syncHoldState]
  );

  // Synced refs for stable [open]-only global keyboard/pointer listener effect
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const selectedCodexFishRef = useRef(selectedCodexFish);
  selectedCodexFishRef.current = selectedCodexFish;
  const handleCloseRef = useRef(handleClose);
  handleCloseRef.current = handleClose;
  const hookBiteNowRef = useRef(hookBiteNow);
  hookBiteNowRef.current = hookBiteNow;
  const setKeyHoldStateRef = useRef(setKeyHoldState);
  setKeyHoldStateRef.current = setKeyHoldState;
  const setPointerHoldStateRef = useRef(setPointerHoldState);
  setPointerHoldStateRef.current = setPointerHoldState;
  const clearAllHoldStatesRef = useRef(clearAllHoldStates);
  clearAllHoldStatesRef.current = clearAllHoldStates;
  const castLineRef = useRef(castLine);
  castLineRef.current = castLine;

  // Keyboard controls: Space / Enter / ArrowUp / W for full cast → bite hook → hold-to-reel → quick re-cast loop; Esc to close
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      const ownDialog =
        dialogRootRef.current ??
        modalRef.current?.closest<HTMLElement>('[role="dialog"]') ??
        modalRef.current;
      if (!isElementTopmostDialog(ownDialog)) return;
      const target = e.target as HTMLElement | null;
      const inInput =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);

      const curTab = tabRef.current;
      const curPhase = phaseRef.current;

      if (e.key === 'Escape' && !e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        // Native-fullscreen-first Escape
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
          e.preventDefault();
          e.stopPropagation();
          modalRef.current.removeAttribute('data-px-fullscreen');
          modalRef.current
            .querySelector<HTMLButtonElement>('.px-fullscreen-btn')
            ?.setAttribute('aria-pressed', 'false');
          soundEngine.playClick();
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        if (curTab === 'codex' && selectedCodexFishRef.current) {
          e.preventDefault();
          e.stopPropagation();
          soundEngine.playClick();
          setSelectedCodexFish(null);
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        handleCloseRef.current();
        return;
      }

      if (inInput || e.altKey || e.ctrlKey || e.metaKey) return;
      if (curTab !== 'play') return;

      const focusedControl = target?.closest?.(
        'button, a, [role="button"], [role="tab"]'
      ) as HTMLElement | null;
      const onInteractiveControl =
        Boolean(focusedControl) &&
        !Boolean(target?.closest?.('[data-fishing-action="true"]'));
      if (
        onInteractiveControl &&
        (e.code === 'Enter' ||
          (e.code === 'Space' && curPhase !== 'reeling' && curPhase !== 'bite'))
      ) {
        return;
      }
      if (e.code === 'Space') {
        if (onInteractiveControl) {
          focusedControl?.blur();
        } else if (
          document.activeElement instanceof HTMLElement &&
          document.activeElement.closest('button, a, [role="button"], [role="tab"]') &&
          !document.activeElement.closest('[data-fishing-action="true"]')
        ) {
          document.activeElement.blur();
        }
      }

      const isReelKey =
        e.code === 'Space' ||
        e.code === 'Enter' ||
        e.code === 'ArrowUp' ||
        e.code === 'KeyW';
      const isCastKey = e.code === 'Space' || e.code === 'Enter';

      if (curPhase === 'bite' && isReelKey) {
        e.preventDefault();
        if (!e.repeat) {
          hookBiteNowRef.current({ kind: 'key', code: e.code });
        } else {
          setKeyHoldStateRef.current(e.code, true);
        }
      } else if (curPhase === 'reeling' && isReelKey) {
        e.preventDefault();
        setKeyHoldStateRef.current(e.code, true);
      } else if (curPhase === 'waiting' && isCastKey) {
        e.preventDefault();
      } else if (
        (curPhase === 'idle' || curPhase === 'caught' || curPhase === 'escaped') &&
        isCastKey
      ) {
        e.preventDefault();
        if (!e.repeat) {
          castLineRef.current();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' ||
        e.code === 'Enter' ||
        e.code === 'ArrowUp' ||
        e.code === 'KeyW'
      ) {
        setKeyHoldStateRef.current(e.code, false);
      }
    };

    const releasePointerHold = () => setPointerHoldStateRef.current(false);
    const releaseAllHolds = () => clearAllHoldStatesRef.current();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', releaseAllHolds);
    window.addEventListener('pointerup', releasePointerHold);
    window.addEventListener('pointercancel', releasePointerHold);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', releaseAllHolds);
      window.removeEventListener('pointerup', releasePointerHold);
      window.removeEventListener('pointercancel', releasePointerHold);
    };
  }, [open]);

  // Draw peaceful idle/waiting tank preview when not actively reeling
  useEffect(() => {
    if (!open || tab !== 'play' || phase === 'reeling') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width <= 0 || canvas.height <= 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isOccluded = () =>
      isElementOccludedByBlockingDialog(modalRef.current);

    let frameId = 0;
    let cancelled = false;
    let pausedByOcclusion = isOccluded();
    const startTs = performance.now();
    let lastAmbientTs = startTs;
    let celebrationSparkAccum = 0;

    const drawAmbient = (now: number) => {
      frameId = 0;
      if (cancelled || document.hidden || pausedByOcclusion) return;
      if (canvas.width <= 0 || canvas.height <= 0) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastAmbientTs) / 1000));
      lastAmbientTs = now;
      const t = (now - startTs) / 1000;

      // Ongoing shimmer fountain for rare/epic/legendary catches right after landing!
      if (phase === 'caught' && t < 1.35) {
        celebrationSparkAccum += dt;
        if (celebrationSparkAccum >= 0.14) {
          celebrationSparkAccum = 0;
          const rarity = activeFish?.rarity ?? 'common';
          const burstColor =
            rarity === 'legendary'
              ? '#facc15'
              : rarity === 'epic'
                ? '#c084fc'
                : rarity === 'rare'
                  ? '#38bdf8'
                  : '#34d399';
          spawnKoiParticle(koiParticlesRef.current, {
            kind: Math.random() < 0.45 ? 'starGlint' : Math.random() < 0.7 ? 'petal' : 'goldCoin',
            x: 16 + Math.random() * (TANK_WIDTH - 32),
            y: 34 + Math.random() * 140,
            vx: (Math.random() - 0.5) * 44,
            vy: -36 - Math.random() * 52,
            color: burstColor,
            coreColor: '#fef9c3',
            size: 4 + Math.random() * 2,
            maxLife: 0.7 + Math.random() * 0.4,
            gravity: 68,
            drag: 0.96,
          });
        }
      }

      updateKoiParticles(koiParticlesRef.current, dt);
      ctx.clearRect(0, 0, TANK_WIDTH, TANK_HEIGHT);

      const fxT = isPixelcoreReducedMotion() ? 0 : t;
      const grads = getFishingCanvasGradients(ctx);

      // Water column gradient (cached per ctx)
      ctx.fillStyle = grads.idleWater;
      ctx.fillRect(0, 0, TANK_WIDTH, TANK_HEIGHT);

      // Sunbeams
      ctx.fillStyle = 'rgba(186, 230, 253, 0.12)';
      for (let i = 0; i < 3; i++) {
        const bx = 14 + i * 28 + Math.sin(fxT * 0.9 + i) * 4;
        ctx.fillRect(bx, 0, 10, 120 - i * 18);
      }

      // Surface foam
      ctx.fillStyle = 'rgba(224, 242, 254, 0.45)';
      for (let x = 0; x < TANK_WIDTH; x += 8) {
        const wy = Math.round(Math.sin(fxT * 3 + x * 0.14) * 2);
        ctx.fillRect(x, 4 + wy, 6, 3);
      }

      // Lakebed & swaying pixel kelp
      ctx.fillStyle = '#1e3a5f';
      ctx.fillRect(0, TANK_HEIGHT - 16, TANK_WIDTH, 16);
      ctx.fillStyle = '#334155';
      ctx.fillRect(8, TANK_HEIGHT - 12, 16, 6);
      ctx.fillRect(62, TANK_HEIGHT - 10, 22, 6);

      const kelpXs = [14, 30, 72, 84];
      for (let k = 0; k < kelpXs.length; k++) {
        const kx = kelpXs[k];
        const segs = 4 + (k % 2);
        for (let s = 0; s < segs; s++) {
          const sway = Math.round(Math.sin(fxT * 2.2 + k + s * 0.6) * 2);
          ctx.fillStyle = s % 2 === 0 ? '#15803d' : '#22c55e';
          ctx.fillRect(kx + sway, TANK_HEIGHT - 18 - s * 9, 4, 8);
        }
      }

      // Ambient drifting bubbles
      ctx.fillStyle = 'rgba(224, 242, 254, 0.35)';
      for (let b = 0; b < 5; b++) {
        const by = TANK_HEIGHT - 20 - ((t * 22 + b * 54) % (TANK_HEIGHT - 28));
        const bx = 16 + ((b * 19) % 64) + Math.sin(t * 2 + b) * 3;
        ctx.fillRect(Math.round(bx), Math.round(by), 3, 3);
      }

      // Bobber in waiting / bite phase
      if (phase === 'waiting' || phase === 'bite') {
        const dunk = phase === 'bite' ? 16 : Math.sin(t * 5.2) * 3;
        const bobY = 26 + dunk;
        // Fishing line
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(TANK_WIDTH / 2, 0);
        ctx.lineTo(TANK_WIDTH / 2, bobY);
        ctx.stroke();

        // Ripple rings
        const ringR = phase === 'bite' ? 24 : 8 + ((t * 24) % 18);
        ctx.strokeStyle =
          phase === 'bite' ? 'rgba(254, 240, 138, 0.9)' : 'rgba(224, 242, 254, 0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(TANK_WIDTH / 2, bobY + 4, ringR, ringR * 0.32, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Red & white pixel bobber
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(TANK_WIDTH / 2 - 5, bobY - 5, 10, 5);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(TANK_WIDTH / 2 - 5, bobY, 10, 5);
        ctx.fillStyle = '#1f2937';
        ctx.fillRect(TANK_WIDTH / 2 - 1, bobY - 8, 2, 3);
      }

      // Koi-density micro-pixel splashes, bubbles & catch celebration particles
      renderKoiParticles(ctx, koiParticlesRef.current, now);

      if (!cancelled && !document.hidden && !pausedByOcclusion) {
        frameId = window.requestAnimationFrame(drawAmbient);
      }
    };

    const startAmbient = () => {
      if (cancelled || frameId || document.hidden || pausedByOcclusion) return;
      lastAmbientTs = performance.now();
      frameId = window.requestAnimationFrame(drawAmbient);
    };

    const stopAmbient = () => {
      if (frameId) {
        window.cancelAnimationFrame(frameId);
        frameId = 0;
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopAmbient();
      } else {
        startAmbient();
      }
    };

    const onVisibleDialogsChange = () => {
      const occluded = isOccluded();
      if (occluded === pausedByOcclusion) return;
      pausedByOcclusion = occluded;
      if (pausedByOcclusion) {
        stopAmbient();
      } else {
        startAmbient();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    const unsubDialogs = subscribeVisibleDialogs(onVisibleDialogsChange);
    startAmbient();
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      unsubDialogs();
      stopAmbient();
    };
  }, [open, tab, phase, activeFish]);

  // Main 60 FPS Stardew-style Fishing Reeling Loop
  useEffect(() => {
    if (!open || tab !== 'play' || phase !== 'reeling' || !activeFish) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width <= 0 || canvas.height <= 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const species = activeFish;
    const diff = species.difficulty;
    const barH = getBarHeightForDifficulty(diff);
    const topLimit = 12;
    const bottomLimit = TANK_HEIGHT - 16;

    // Physics state (y measured from top of canvas)
    let barY = bottomLimit - barH - 28;
    let barVy = 0;

    let fishY = TANK_HEIGHT * 0.56;
    let fishVy = 0;
    let fishTargetY = TANK_HEIGHT * 0.4;
    let fishAiTimer = 0.65;
    let fishFacingRight = true;

    let progress = 30;
    let totalOverlapSec = 0;
    let totalElapsedSec = 0;
    let finished = false;
    let hudSyncAccum = 0;
    let bubbleSpawnAccum = 0;
    let glintSpawnAccum = 0;
    const bubbles: WaterBubble[] = [];

    // Difficulty-tuned AI parameters (fun, expressive, fair)
    const aiProfiles: Record<
      1 | 2 | 3 | 4 | 5,
      {
        minHold: number;
        maxHold: number;
        maxSpeed: number;
        accel: number;
        dartChance: number;
        fillRate: number;
        drainRate: number;
      }
    > = {
      1: {
        minHold: 1.05,
        maxHold: 1.85,
        maxSpeed: 88,
        accel: 230,
        dartChance: 0.1,
        fillRate: 30,
        drainRate: 12,
      },
      2: {
        minHold: 0.85,
        maxHold: 1.55,
        maxSpeed: 120,
        accel: 320,
        dartChance: 0.2,
        fillRate: 28,
        drainRate: 13.5,
      },
      3: {
        minHold: 0.65,
        maxHold: 1.3,
        maxSpeed: 155,
        accel: 430,
        dartChance: 0.34,
        fillRate: 27,
        drainRate: 15,
      },
      4: {
        minHold: 0.45,
        maxHold: 1.05,
        maxSpeed: 192,
        accel: 560,
        dartChance: 0.5,
        fillRate: 26,
        drainRate: 16.5,
      },
      5: {
        minHold: 0.36,
        maxHold: 0.88,
        maxSpeed: 224,
        accel: 680,
        dartChance: 0.62,
        fillRate: 25,
        drainRate: 17.5,
      },
    };
    const ai = aiProfiles[diff];

    let lastTime = performance.now();

    const drawPixelFishOnCanvas = (
      cx: number,
      cy: number,
      t: number,
      overlapping: boolean,
      facingRight: boolean
    ) => {
      ctx.save();
      try {
        ctx.translate(Math.round(cx), Math.round(cy));
        if (!facingRight) ctx.scale(-1, 1);

        const wag = Math.sin(t * (10 + diff * 3)) * 1.8;

        // Rarity shimmer aura for epic/legendary
        if (species.rarity === 'epic' || species.rarity === 'legendary') {
          ctx.fillStyle =
            species.rarity === 'legendary'
              ? 'rgba(251, 191, 36, 0.28)'
              : 'rgba(192, 132, 252, 0.26)';
          ctx.beginPath();
          ctx.arc(0, 0, 15 + Math.sin(t * 7) * 2, 0, Math.PI * 2);
          ctx.fill();
        }

        // Catch glow ring when inside green bar
        if (overlapping) {
          ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(0, 0, 13, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Pixel tail fin (animated wag)
        ctx.fillStyle = species.finColor;
        ctx.fillRect(-13, Math.round(-4 + wag * 0.5), 4, 8);
        ctx.fillRect(-15, Math.round(-6 + wag), 3, 4);
        ctx.fillRect(-15, Math.round(2 + wag), 3, 4);

        // Top & bottom fins
        ctx.fillRect(-4, -9, 7, 3);
        ctx.fillRect(-3, 6, 5, 3);

        // Main fish body
        ctx.fillStyle = species.bodyColor;
        ctx.fillRect(-9, -5, 18, 10);
        ctx.fillRect(-6, -7, 12, 14);
        ctx.fillRect(9, -3, 3, 6);

        // Specular pixel highlight
        ctx.fillStyle = 'rgba(255,255,255,0.42)';
        ctx.fillRect(-5, -5, 8, 2);

        // Pixel eye
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(4, -3, 3, 3);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(5, -2, 2, 2);
      } finally {
        ctx.restore();
      }
    };

    const isOccludedByDialog = () => {
      const ownDialog =
        dialogRootRef.current ??
        modalRef.current?.closest<HTMLElement>('[role="dialog"]') ??
        modalRef.current;
      return isElementOccludedByBlockingDialog(ownDialog);
    };

    let pausedByBlur = windowBlurredRef.current;
    let pausedByOcclusion = isOccludedByDialog();

    const tick = (now: number) => {
      rafRef.current = null;
      if (finished || document.hidden || pausedByBlur || pausedByOcclusion) return;
      if (canvas.width <= 0 || canvas.height <= 0) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const t = now / 1000;
      totalElapsedSec += dt;

      // 1. Update Green Catch Bar with Stardew-style buoyancy & soft bottom bounce
      const liftAccel = -780;
      const gravityAccel = 690;
      barVy += (holdingRef.current ? liftAccel : gravityAccel) * dt;
      barVy *= Math.pow(0.92, dt * 60); // gentle water drag
      barVy = Math.max(-320, Math.min(340, barVy));
      barY += barVy * dt;

      if (barY < topLimit) {
        barY = topLimit;
        if (barVy < 0) barVy = 0;
      } else if (barY + barH > bottomLimit) {
        barY = bottomLimit - barH;
        if (barVy > 45) {
          barVy = -barVy * 0.42; // springy bounce off lakebed!
        } else {
          barVy = 0;
        }
      }

      // 2. Update Pixel Fish AI
      fishAiTimer -= dt;
      if (fishAiTimer <= 0) {
        fishAiTimer = ai.minHold + Math.random() * (ai.maxHold - ai.minHold);
        const minFishY = topLimit + FISH_HALF_H + 4;
        const maxFishY = bottomLimit - FISH_HALF_H - 4;
        const span = maxFishY - minFishY;

        if (Math.random() < ai.dartChance) {
          // Playful dart to opposite side or sudden jump
          const jump = (Math.random() > 0.5 ? 1 : -1) * (48 + Math.random() * 78);
          fishTargetY = Math.max(minFishY, Math.min(maxFishY, fishY + jump));
          // Sculpted water wake droplets when fish darts sharply
          for (let d = 0; d < 4; d++) {
            spawnKoiParticle(koiParticlesRef.current, {
              kind: d === 0 ? 'bubble' : 'waterDrop',
              x: TANK_WIDTH / 2 + (Math.random() - 0.5) * 16,
              y: fishY,
              vx: (Math.random() - 0.5) * 65,
              vy: (jump > 0 ? -1 : 1) * (35 + Math.random() * 55),
              color: '#7dd3fc',
              coreColor: '#ffffff',
              size: 3.2 + Math.random() * 1.8,
              maxLife: 0.38 + Math.random() * 0.25,
              gravity: d === 0 ? -24 : 180,
              drag: 0.96,
            });
          }
        } else {
          // Smooth patrol hover
          fishTargetY = minFishY + Math.random() * span;
        }
        fishFacingRight = Math.random() > 0.35 ? !fishFacingRight : fishFacingRight;
      }

      const toTarget = fishTargetY - fishY;
      const desiredVy = Math.max(-ai.maxSpeed, Math.min(ai.maxSpeed, toTarget * 3.8));
      const dv = desiredVy - fishVy;
      const maxDv = ai.accel * dt;
      fishVy += Math.max(-maxDv, Math.min(maxDv, dv));
      // Add subtle organic wiggle
      fishY += (fishVy + Math.sin(t * (3.2 + diff * 0.6)) * (8 + diff * 3)) * dt;

      const minFishY = topLimit + FISH_HALF_H;
      const maxFishY = bottomLimit - FISH_HALF_H;
      if (fishY < minFishY) {
        fishY = minFishY;
        fishVy = Math.abs(fishVy) * 0.4;
      } else if (fishY > maxFishY) {
        fishY = maxFishY;
        fishVy = -Math.abs(fishVy) * 0.4;
      }

      // 3. Check overlap & update catch progress
      const fishTop = fishY - FISH_HALF_H + 3;
      const fishBot = fishY + FISH_HALF_H - 3;
      const overlapping = fishBot >= barY && fishTop <= barY + barH;

      if (overlapping) {
        progress = Math.min(100, progress + ai.fillRate * dt);
        totalOverlapSec += dt;
        bubbleSpawnAccum += dt;
        glintSpawnAccum += dt;
        if (bubbleSpawnAccum >= 0.09) {
          bubbleSpawnAccum = 0;
          bubbles.push({
            x: 16 + Math.random() * (TANK_WIDTH - 32),
            y: barY + barH * (0.2 + Math.random() * 0.7),
            r: 1.5 + Math.random() * 2.5,
            vy: 38 + Math.random() * 44,
            alpha: 0.9,
          });
        }
        // Reeling tension in green zone: sparkling cyan/gold starGlint + sculpted waterDrop spray + iridescent bubbles!
        if (glintSpawnAccum >= 0.075) {
          glintSpawnAccum = 0;
          const sprayX = TANK_WIDTH / 2 + (Math.random() - 0.5) * 38;
          const sprayY = Math.max(barY + 6, Math.min(barY + barH - 6, fishY + (Math.random() - 0.5) * 16));
          const isGoldGlint =
            species.rarity === 'legendary' || Math.random() < 0.45;
          spawnKoiParticle(koiParticlesRef.current, {
            kind: 'starGlint',
            x: sprayX,
            y: sprayY,
            vx: (Math.random() - 0.5) * 46,
            vy: -32 - Math.random() * 46,
            color: isGoldGlint ? '#fde047' : '#38bdf8',
            coreColor: '#ffffff',
            size: 3.4 + Math.random() * 2.2,
            maxLife: 0.34 + Math.random() * 0.24,
            gravity: -18,
            drag: 0.94,
          });
          spawnKoiParticle(koiParticlesRef.current, {
            kind: Math.random() < 0.38 ? 'bubble' : 'waterDrop',
            x: TANK_WIDTH / 2 + (Math.random() - 0.5) * 28,
            y: sprayY,
            vx: (Math.random() - 0.5) * 62,
            vy: -48 - Math.random() * 58,
            color: '#7dd3fc',
            coreColor: '#ffffff',
            size: 3 + Math.random() * 2,
            maxLife: 0.4 + Math.random() * 0.26,
            gravity: 165,
            drag: 0.965,
          });
        }
      } else {
        progress = Math.max(0, progress - ai.drainRate * dt);
      }

      // Advance koi-density micro-pixel particles
      updateKoiParticles(koiParticlesRef.current, dt);

      // Update bubbles
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.y -= b.vy * dt;
        b.alpha -= dt * 0.75;
        if (b.alpha <= 0 || b.y < 6) {
          bubbles.splice(i, 1);
        }
      }

      // 4. Render water column at crisp 60 FPS
      ctx.clearRect(0, 0, TANK_WIDTH, TANK_HEIGHT);

      const fxT = isPixelcoreReducedMotion() ? 0 : t;
      const grads = getFishingCanvasGradients(ctx);

      // Water backdrop (cached per ctx)
      ctx.fillStyle = grads.reelWater;
      ctx.fillRect(0, 0, TANK_WIDTH, TANK_HEIGHT);

      // Caustic shafts
      ctx.fillStyle = 'rgba(186, 230, 253, 0.11)';
      for (let i = 0; i < 3; i++) {
        const bx = 12 + i * 28 + Math.sin(fxT * 1.1 + i) * 4;
        ctx.fillRect(bx, 0, 10, 125 - i * 16);
      }

      // Depth guide ticks
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      for (let gy = 36; gy < TANK_HEIGHT - 20; gy += 32) {
        ctx.fillRect(4, gy, 6, 2);
        ctx.fillRect(TANK_WIDTH - 10, gy, 6, 2);
      }

      // Water surface ripple
      ctx.fillStyle = 'rgba(224, 242, 254, 0.5)';
      for (let x = 0; x < TANK_WIDTH; x += 8) {
        const wy = Math.round(Math.sin(fxT * 4.5 + x * 0.16) * 1.5);
        ctx.fillRect(x, 4 + wy, 6, 3);
      }

      // Lakebed & swaying kelp
      ctx.fillStyle = '#1e3a5f';
      ctx.fillRect(0, bottomLimit, TANK_WIDTH, TANK_HEIGHT - bottomLimit);
      const kelpXs = [12, 26, 74, 84];
      for (let k = 0; k < kelpXs.length; k++) {
        const kx = kelpXs[k];
        for (let s = 0; s < 4; s++) {
          const sway = Math.round(Math.sin(fxT * 2.8 + k + s * 0.7) * 2);
          ctx.fillStyle = s % 2 === 0 ? '#15803d' : '#22c55e';
          ctx.fillRect(kx + sway, bottomLimit - 6 - s * 8, 3, 7);
        }
      }

      // Green Catch Bar
      const bx = 12;
      const bw = TANK_WIDTH - 24;
      const by = Math.round(barY);

      if (overlapping) {
        // Radiant emerald glow when locking onto the fish
        ctx.fillStyle = 'rgba(52, 211, 153, 0.32)';
        ctx.fillRect(bx - 3, by - 3, bw + 6, barH + 6);
      }

      ctx.fillStyle = overlapping ? grads.catchBarLocked : grads.catchBarIdle;
      ctx.fillRect(bx, by, bw, barH);

      // Pixel bevel border on green catch bar (4 crisp integer 2px fillRects, zero strokeRect)
      ctx.fillStyle = overlapping ? '#ecfdf5' : '#fef08a';
      ctx.fillRect(bx, by, bw, 2);
      ctx.fillRect(bx, by + barH - 2, bw, 2);
      ctx.fillRect(bx, by + 2, 2, Math.max(0, barH - 4));
      ctx.fillRect(bx + bw - 2, by + 2, 2, Math.max(0, barH - 4));

      // Inner grip lines on bar
      ctx.fillStyle = overlapping ? 'rgba(236,253,245,0.45)' : 'rgba(255,255,255,0.22)';
      ctx.fillRect(bx + 5, by + 4, bw - 10, 2);
      ctx.fillRect(bx + 5, by + barH - 6, bw - 10, 2);

      // Rising bubbles
      for (const b of bubbles) {
        ctx.fillStyle = `rgba(224, 242, 254, ${Math.max(0, b.alpha).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw pixel fish
      const swimX = TANK_WIDTH / 2 + Math.sin(t * (2.4 + diff * 0.45)) * 7;
      drawPixelFishOnCanvas(swimX, fishY, t, overlapping, fishFacingRight);

      // Render koi-density micro-pixel water spray, bubbles & golden glints
      renderKoiParticles(ctx, koiParticlesRef.current, now);

      // Sync React HUD at ~20Hz so progress bar feels buttery without React churn
      hudSyncAccum += dt;
      if (hudSyncAccum >= 0.045) {
        hudSyncAccum = 0;
        setProgressPct(Math.round(progress));
        setIsOverlapping(overlapping);
      }

      // 5. Win / Lose checks
      if (progress >= 100) {
        finished = true;
        rafRef.current = null;
        clearAllHoldStates();
        setProgressPct(100);
        const overlapRatio = totalElapsedSec > 0 ? totalOverlapSec / totalElapsedSec : 0;
        const isPerfect = overlapRatio >= 0.92;
        const bonusCoins = isPerfect ? 3 : 0;
        const sizeRoll = rollFishSizeCm(species.id, dailyForecastRef.current.giantSizeBoost);
        const res = recordFishCatch(species.id, {
          bonusCoins,
          sizeCm: sizeRoll.sizeCm,
          isCrownGiant: sizeRoll.isCrownGiant,
        });
        setMeta(res.meta);
        setCoins(res.coinsTotal);
        if (res.ok === false) {
          setPhase('idle');
          soundEngine.playHurt();
          setMilestoneNoticeTone('err');
          setMilestoneNotice('存档写入失败，未能保存本次渔获，请清理存储空间后重试');
          if (milestoneNoticeTimerRef.current !== null) {
            window.clearTimeout(milestoneNoticeTimerRef.current);
          }
          milestoneNoticeTimerRef.current = window.setTimeout(() => {
            setMilestoneNotice(null);
            milestoneNoticeTimerRef.current = null;
          }, 3600);
          return;
        }
        setSessionCatches((n) => n + 1);
        setStreak((s) => s + 1);
        setOutcome({
          species,
          isNew: res.isNew,
          isPerfect,
          coinsEarned: res.coinsEarned,
          crownBonusCoins: res.crownBonusCoins,
          countOwned: res.meta.caughtFish[species.id] ?? 1,
          freshFishAdded: res.freshFishAdded,
          sizeCm: res.sizeCm,
          isCrownGiant: res.isCrownGiant,
          isNewRecord: res.isNewRecord,
          bestSizeCm: res.bestSizeCm,
        });
        // Dazzling catch splash + koi victory shower (gold coins, sakura petals, paw prints, star glints)!
        const isHighRarity =
          species.rarity === 'rare' ||
          species.rarity === 'epic' ||
          species.rarity === 'legendary';
        emitKoiSplash(
          koiParticlesRef.current,
          TANK_WIDTH / 2,
          30,
          res.isCrownGiant ? '#facc15' : '#38bdf8',
          isHighRarity || res.isCrownGiant ? 24 : 16
        );
        emitKoiVictoryShower(
          koiParticlesRef.current,
          TANK_WIDTH / 2,
          TANK_HEIGHT * 0.52,
          res.isCrownGiant || species.rarity === 'legendary'
            ? 44
            : species.rarity === 'epic'
              ? 34
              : species.rarity === 'rare'
                ? 28
                : 22
        );
        if (isHighRarity || isPerfect || res.isCrownGiant) {
          emitKoiBurst(
            koiParticlesRef.current,
            TANK_WIDTH / 2,
            Math.max(48, Math.min(TANK_HEIGHT - 48, fishY)),
            res.isCrownGiant || species.rarity === 'legendary'
              ? '#facc15'
              : species.rarity === 'epic'
                ? '#c084fc'
                : '#38bdf8',
            {
              count: res.isCrownGiant ? 18 : 14,
              speed: 115,
              coreColor: '#fef9c3',
              kind: 'starGlint',
              gravity: 80,
              ringRadius: 28,
              withPaw: true,
            }
          );
        }
        setPhase('caught');
        soundEngine.playFishCatch();
        onFishCaughtRef.current?.(species.name, res.coinsEarned);
        return;
      }

      if (progress <= 0) {
        finished = true;
        rafRef.current = null;
        clearAllHoldStates();
        setProgressPct(0);
        setStreak(0);
        // Tail-flick water splash as the fish escapes
        emitKoiSplash(koiParticlesRef.current, TANK_WIDTH / 2, Math.max(26, fishY), '#38bdf8', 14);
        setPhase('escaped');
        soundEngine.playHurt();
        return;
      }

      if (!finished && !document.hidden && !pausedByBlur && !pausedByOcclusion) {
        rafRef.current = window.requestAnimationFrame(tick);
      }
    };

    const startReelLoop = () => {
      if (
        finished ||
        rafRef.current !== null ||
        document.hidden ||
        pausedByBlur ||
        pausedByOcclusion
      ) {
        return;
      }
      lastTime = performance.now();
      rafRef.current = window.requestAnimationFrame(tick);
    };

    const pauseReelLoop = () => {
      stopLoop();
      clearAllHoldStates();
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        pauseReelLoop();
      } else if (!pausedByBlur && !pausedByOcclusion) {
        startReelLoop();
      }
    };

    const onWindowBlur = () => {
      windowBlurredRef.current = true;
      pausedByBlur = true;
      pauseReelLoop();
    };

    const onWindowFocus = () => {
      windowBlurredRef.current = false;
      pausedByBlur = false;
      if (!document.hidden && !pausedByOcclusion) {
        startReelLoop();
      }
    };

    const onVisibleDialogsChange = () => {
      const occluded = isOccludedByDialog();
      if (occluded === pausedByOcclusion) return;
      pausedByOcclusion = occluded;
      if (pausedByOcclusion) {
        pauseReelLoop();
      } else if (!document.hidden && !pausedByBlur) {
        startReelLoop();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('focus', onWindowFocus);
    const unsubDialogs = subscribeVisibleDialogs(onVisibleDialogsChange);
    startReelLoop();
    return () => {
      finished = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('focus', onWindowFocus);
      unsubDialogs();
      stopLoop();
    };
  }, [open, tab, phase, activeFish, stopLoop, clearAllHoldStates]);

  const unlockedCount = useMemo(
    () => FISH_SPECIES.filter((f) => (meta.caughtFish[f.id] ?? 0) > 0).length,
    [meta.caughtFish]
  );

  const crownedSpeciesCount = useMemo(
    () => FISH_SPECIES.filter((f) => (meta.fishCrownCounts?.[f.id] ?? 0) > 0).length,
    [meta.fishCrownCounts]
  );

  const rarityCounts = useMemo(() => {
    const tiers: RarityTier[] = ['common', 'rare', 'epic', 'legendary'];
    return tiers.map((tier) => {
      const total = FISH_SPECIES.filter((f) => f.rarity === tier).length;
      const owned = FISH_SPECIES.filter(
        (f) => f.rarity === tier && (meta.caughtFish[f.id] ?? 0) > 0
      ).length;
      return { tier, owned, total };
    });
  }, [meta.caughtFish]);

  const milestoneStatus = useMemo(
    () => getFishingMilestoneStatus(meta),
    [meta]
  );

  const handleClaimMilestone = useCallback((tierId: string) => {
    const res = claimFishingMilestoneReward(tierId);
    setMeta(res.meta);
    setCoins(res.coinsTotal);
    if (res.ok) {
      soundEngine.playHeal();
      const matched = milestoneStatus.milestones.find(
        (entry) => entry.milestone.id === tierId
      );
      const titleLabel = matched?.milestone.badgeTitle ?? '图鉴里程碑';
      setMilestoneNoticeTone('ok');
      setMilestoneNotice(`已领取「${titleLabel}」奖励 +${res.reward} 蜜罐币！`);
      if (milestoneNoticeTimerRef.current !== null) {
        window.clearTimeout(milestoneNoticeTimerRef.current);
      }
      milestoneNoticeTimerRef.current = window.setTimeout(() => {
        setMilestoneNotice(null);
        milestoneNoticeTimerRef.current = null;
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
          'button[data-fishing-milestone-claim="true"]:not(:disabled)'
        );
        const activeTabEl =
          tabRef.current === 'codex' ? codexTabRef.current : playTabRef.current;
        const target = nextClaimBtn ?? activeTabEl ?? modalEl;
        if (target && target.isConnected) target.focus({ preventScroll: true });
      });
    } else {
      soundEngine.playHurt();
      setMilestoneNoticeTone('err');
      setMilestoneNotice(res.reason || '存档写入失败，请清理存储空间后重试');
      if (milestoneNoticeTimerRef.current !== null) {
        window.clearTimeout(milestoneNoticeTimerRef.current);
      }
      milestoneNoticeTimerRef.current = window.setTimeout(() => {
        setMilestoneNotice(null);
        milestoneNoticeTimerRef.current = null;
      }, 3600);
    }
  }, [milestoneStatus.milestones]);

  if (!open) return null;

  const progressColor =
    progressPct >= 75
      ? 'from-emerald-400 to-green-500'
      : progressPct >= 40
        ? 'from-amber-400 to-lime-400'
        : 'from-rose-500 to-amber-500';

  const switchTab = (next: ModalTab) => {
    soundEngine.playClick();
    if (next === 'play') {
      const activeEl = document.activeElement;
      if (activeEl instanceof HTMLElement) {
        activeEl.blur();
      }
    }
    if (next === 'codex' && (phase === 'waiting' || phase === 'bite' || phase === 'reeling')) {
      clearAllTimers();
      stopLoop();
      clearAllHoldStates();
      setPhase('idle');
    }
    setTab(next);
  };

  const featuredRarity = TOWN_RARITY_META[dailyForecast.featuredSpecies.rarity];
  const rarePct = Math.round(dailyForecast.rareBiteBoost * 100);
  const giantPct = Math.round(dailyForecast.giantSizeBoost * 100);

  const modalContent = (
    <div
      ref={dialogRootRef}
      data-px-theme="seaside"
      className="pixel-ui-scope safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/60 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      onMouseDown={(e) => {
        backdropDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const startedOnBackdrop = backdropDownRef.current;
        backdropDownRef.current = false;
        if (
          startedOnBackdrop &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true'
        ) {
          handleClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label="绒溪鱼塘 · 像素垂钓挑战"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="px-modal flex max-h-full w-full max-w-[820px] flex-col overflow-hidden outline-none [@media(max-height:480px)]:h-full [@media(max-height:480px)]:max-h-full"
      >
        {/* Header (strict single-line, zero subtitle) */}
        <div className="px-modal-head shrink-0 flex-nowrap gap-2 px-2.5 py-1.5 sm:px-4 [@media(max-height:480px)]:py-1">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[#59a6d4] shadow-[inset_0_2px_0_#bae6fd,inset_0_-2px_0_#153c59] sm:h-8 sm:w-8">
              <PixelUiIcon name="compass" size={16} />
            </div>
            <h2 className="truncate text-sm font-black text-[var(--px-head-fg)] sm:text-base">
              绒溪鱼塘<span className="hidden sm:inline"> · 像素垂钓</span>
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {onOpenAquarium && (
              <button
                type="button"
                onClick={() => {
                  handleClose();
                  onOpenAquarium();
                }}
                title="像素水族馆"
                aria-label="打开像素水族馆"
                className="px-btn !px-2 sm:!px-3"
              >
                <PixelFishArt speciesId="stardew_koi" bodyColor="#38bdf8" finColor="#fef08a" size={16} />
                <span className="text-[11px] sm:text-xs">
                  <span className="hidden sm:inline">像素</span>水族馆
                </span>
              </button>
            )}
            <div className="px-plate !px-2 text-xs sm:!px-2.5 sm:text-sm">
              <PixelUiIcon name="honey" size={14} />
              <span className="tabular-nums">{coins}</span>
              <span className="hidden text-[10px] font-bold opacity-80 sm:inline">蜜罐币</span>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="px-close text-sm font-black"
              aria-label="关闭垂钓弹窗"
            >
              ×
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3.5 py-1.5 sm:px-4 [@media(max-height:480px)]:py-1">
          <div
            role="tablist"
            aria-label="垂钓弹窗分页"
            onKeyDown={(e) => {
              if (e.defaultPrevented || e.nativeEvent.isComposing || e.keyCode === 229) return;
              if (e.altKey || e.ctrlKey || e.metaKey) return;
              const order: readonly ModalTab[] = ['play', 'codex'];
              const tabs = Array.from(
                e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')
              );
              const focusedIdx = tabs.findIndex((btn) => btn === document.activeElement);
              const curIdx = focusedIdx >= 0 ? focusedIdx : order.indexOf(tab);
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
              switchTab(order[nextIdx]);
              tabs[nextIdx]?.focus({ preventScroll: true });
            }}
            className="flex gap-2"
          >
            <button
              ref={playTabRef}
              id="fishing-tab-play"
              type="button"
              role="tab"
              aria-selected={tab === 'play'}
              aria-controls={tab === 'play' ? 'fishing-panel-play' : undefined}
              tabIndex={tab === 'play' ? 0 : -1}
              data-active={tab === 'play' ? 'true' : undefined}
              onClick={() => switchTab('play')}
              className="px-tab px-3 py-1 text-xs sm:text-sm"
            >
              <PixelUiIcon name="play" size={14} />
              <span>垂钓挑战</span>
            </button>
            <button
              ref={codexTabRef}
              id="fishing-tab-codex"
              type="button"
              role="tab"
              aria-selected={tab === 'codex'}
              aria-controls={tab === 'codex' ? 'fishing-panel-codex' : undefined}
              tabIndex={tab === 'codex' ? 0 : -1}
              data-active={tab === 'codex' ? 'true' : undefined}
              onClick={() => switchTab('codex')}
              className="px-tab px-3 py-1 text-xs sm:text-sm"
            >
              <PixelUiIcon name="books" size={14} />
              <span>
                鱼类图鉴 ({unlockedCount}/{FISH_SPECIES.length})
              </span>
            </button>
          </div>

          <div className="hidden items-center gap-2 text-[11px] font-bold sm:flex">
            <span className="px-plate">本次钓获: {sessionCatches} 条</span>
            {crownedSpeciesCount > 0 && (
              <span className="px-badge border-[#92400e] bg-[#fef08a] text-[#78350f]">
                <PixelUiIcon name="crown" size={12} />
                <span>
                  ★ 皇冠 {crownedSpeciesCount}/{FISH_SPECIES.length}
                </span>
              </span>
            )}
            {streak >= 2 && (
              <span className="px-badge border-[#2a170b] bg-[#fde047] text-[#3b210e]">
                <PixelUiIcon name="firework" size={12} />
                <span>{streak} 连中</span>
              </span>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-2.5 text-[var(--px-fg)] sm:p-3 [@media(max-height:480px)]:p-1.5">
          {tab === 'play' ? (
            <div
              id="fishing-panel-play"
              role="tabpanel"
              aria-labelledby="fishing-tab-play"
              className="grid grid-cols-1 gap-2.5 md:grid-cols-[232px_1fr] [@media(min-height:361px)_and_(max-height:480px)]:gap-1.5 [@media(max-height:360px)]:gap-1.5 [@media(max-height:360px)_and_(min-width:768px)]:grid-cols-[310px_1fr]"
            >
              {/* Left Column: Vertical Water Tank + Progress Column */}
              <div className="px-card flex flex-col items-center bg-[var(--px-bg-2)] p-2.5 [@media(max-height:480px)]:p-1.5">
                <div className="flex w-full flex-col items-center [@media(max-height:360px)]:flex-row [@media(max-height:360px)]:items-center [@media(max-height:360px)]:justify-center [@media(max-height:360px)]:gap-3">
                {/* Water Column + Progress Bar Side by Side */}
                <div className="flex shrink-0 items-stretch justify-center gap-3 select-none">
                  {/* Interactive Water Column */}
                  <div
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      if (phase === 'bite') {
                        e.preventDefault();
                        try {
                          e.currentTarget.setPointerCapture(e.pointerId);
                        } catch {
                          // Ignore pointer capture errors
                        }
                        hookBiteNow({ kind: 'pointer' });
                      } else if (phase === 'reeling') {
                        e.preventDefault();
                        try {
                          e.currentTarget.setPointerCapture(e.pointerId);
                        } catch {
                          // Ignore pointer capture errors
                        }
                        setPointerHoldState(true);
                      }
                    }}
                    onPointerUp={() => setPointerHoldState(false)}
                    onPointerCancel={() => setPointerHoldState(false)}
                    onLostPointerCapture={() => setPointerHoldState(false)}
                    className={`relative overflow-hidden border-[3px] border-[var(--px-ink)] bg-[#082f49] shadow-[inset_0_0_12px_rgba(0,0,0,0.45),3px_3px_0_0_var(--px-ink)] [@media(max-height:480px)]:!h-[154px] ${
                      phase === 'reeling' || phase === 'bite' ? 'cursor-pointer touch-none' : ''
                    }`}
                    style={{ width: TANK_WIDTH + 6, height: TANK_HEIGHT + 6 }}
                  >
                    <canvas
                      ref={canvasRef}
                      width={TANK_WIDTH}
                      height={TANK_HEIGHT}
                      className="pixel-art block [@media(max-height:480px)]:!h-full"
                      style={{ width: TANK_WIDTH, height: TANK_HEIGHT }}
                    />

                    {/* Bite Exclamation Overlay */}
                    {phase === 'bite' && (
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-amber-400/20">
                        <div className="animate-bounce border-2 border-[var(--px-ink)] bg-[#fef08a] px-3 py-1 text-2xl font-black text-red-700 shadow-[3px_3px_0_0_var(--px-ink)]">
                          !
                        </div>
                        <span className="mt-1 border border-[var(--px-ink)] bg-[#0f2c42] px-2 py-0.5 text-[11px] font-black text-[#fde699]">
                          咬钩了！
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Vertical Catch Progress Bar (height: 260px) */}
                  <div className="flex flex-col items-center justify-between">
                    <div
                      className="relative flex w-7 flex-col justify-end overflow-hidden border-[3px] border-[var(--px-ink)] bg-[#0a1f30] p-0.5 shadow-[3px_3px_0_0_var(--px-ink)] [@media(max-height:480px)]:!h-[154px]"
                      style={{ height: TANK_HEIGHT + 6 }}
                      title={`进度 ${progressPct}%`}
                    >
                      <div
                        className={`w-full bg-gradient-to-t ${progressColor} transition-[height] duration-75`}
                        style={{ height: `${Math.max(0, Math.min(100, progressPct))}%` }}
                      />
                      {/* Gauge notch ticks */}
                      <div className="pointer-events-none absolute inset-x-0 top-1/4 h-px bg-white/25" />
                      <div className="pointer-events-none absolute inset-x-0 top-2/4 h-px bg-white/30" />
                      <div className="pointer-events-none absolute inset-x-0 top-3/4 h-px bg-white/25" />
                    </div>
                  </div>
                </div>

                {/* Status Banner + Progress Readout + Action CTA */}
                <div className="mt-1.5 flex w-full flex-col items-center [@media(max-height:360px)]:mt-0 [@media(max-height:360px)]:min-w-0 [@media(max-height:360px)]:flex-1">
                {/* Status Banner */}
                <div
                  role="status"
                  aria-live="polite"
                  className="mb-1.5 flex h-6 w-full items-center justify-center [@media(max-height:480px)]:mb-1 [@media(max-height:480px)]:h-5"
                >
                  {phase === 'idle' && (
                    <span className="px-badge border-[var(--px-ink)] bg-[#e0f2fe] text-xs text-[#0c4a6e]">
                      <PixelUiIcon name="rain" size={12} />
                      <span>湖面微风拂过</span>
                    </span>
                  )}
                  {phase === 'waiting' && (
                    <span className="px-badge border-[#075985] bg-[#bae6fd] text-xs text-[#0c4a6e]">
                      <PixelUiIcon name="clock" size={12} />
                      <span>浮标轻颤，等待咬钩...</span>
                    </span>
                  )}
                  {phase === 'bite' && (
                    <span className="px-badge animate-bounce border-[#7f1d1d] bg-[#fde047] px-3 text-xs text-[#7f1d1d]">
                      <PixelUiIcon name="warning" size={12} />
                      <span>咬钩了！快提竿！</span>
                    </span>
                  )}
                  {phase === 'reeling' && (
                    <span
                      className={`px-badge text-xs transition-colors ${
                        isOverlapping
                          ? 'border-[#166534] bg-[#dcfce7] text-[#14532d]'
                          : 'border-[#92400e] bg-[#fef3c7] text-[#78350f]'
                      }`}
                    >
                      <PixelUiIcon name={isOverlapping ? 'check' : 'warning'} size={12} />
                      <span>{isOverlapping ? '绿条锁定中！' : '快追上小鱼！'}</span>
                    </span>
                  )}
                  {phase === 'caught' && (
                    <span className="px-badge border-[#166534] bg-[#bbf7d0] text-xs text-[#14532d]">
                      <PixelUiIcon name="trophy" size={12} />
                      <span>成功钓起！</span>
                    </span>
                  )}
                  {phase === 'escaped' && (
                    <span className="px-badge border-[#991b1b] bg-[#fee2e2] text-xs text-[#7f1d1d]">
                      <PixelUiIcon name="warning" size={12} />
                      <span>鱼儿挣脱了！</span>
                    </span>
                  )}
                </div>

                {/* Numeric progress + Hold Action Button */}
                <div className="mt-1 w-full space-y-1.5 [@media(max-height:480px)]:mt-0.5 [@media(max-height:480px)]:space-y-1">
                  <div className="flex items-center justify-between px-1 text-[11px] font-black text-[var(--px-fg)]">
                    <span>收竿进度</span>
                    <span className="tabular-nums">
                      {phase === 'idle' || phase === 'waiting' ? '—' : `${progressPct}%`}
                    </span>
                  </div>

                  {phase === 'reeling' || phase === 'bite' ? (
                    <button
                      type="button"
                      data-fishing-action="true"
                      onContextMenu={(e) => e.preventDefault()}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        try {
                          e.currentTarget.setPointerCapture(e.pointerId);
                        } catch {
                          // Ignore pointer capture errors
                        }
                        if (phase === 'bite') {
                          hookBiteNow({ kind: 'pointer' });
                        } else {
                          setPointerHoldState(true);
                        }
                      }}
                      onPointerUp={() => setPointerHoldState(false)}
                      onPointerCancel={() => setPointerHoldState(false)}
                      onLostPointerCapture={() => setPointerHoldState(false)}
                      className={`w-full touch-none select-none border-2 border-[var(--px-ink)] px-3 py-2 text-xs font-black transition-all [@media(max-height:480px)]:py-1.5 ${
                        isHoldingInput
                          ? 'translate-y-0.5 bg-[#34d399] text-[#052e16] shadow-[inset_0_2px_0_#047857,0_1px_0_0_var(--px-ink)]'
                          : 'bg-[#4ade80] text-[#052e16] shadow-[inset_0_3px_0_#bbf7d0,inset_0_-4px_0_#15803d,0_3px_0_0_var(--px-ink)] hover:brightness-105'
                      }`}
                    >
                      {phase === 'bite' ? (
                        <>
                          ▲ 咬钩提竿!
                          <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> (空格 / 回车)</span>
                        </>
                      ) : isHoldingInput ? (
                        '▲ 正在上浮！'
                      ) : (
                        <>
                          ▲ 按住上浮
                          <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> (空格 / 回车)</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-fishing-action="true"
                      disabled={phase === 'waiting'}
                      onClick={castLine}
                      className={`px-btn px-btn-accent w-full py-2 text-sm [@media(max-height:480px)]:py-1.5 ${
                        phase === 'waiting' ? 'cursor-wait opacity-70' : ''
                      }`}
                    >
                      <PixelUiIcon name={phase === 'waiting' ? 'clock' : 'play'} size={14} />
                      <span>
                        {phase === 'waiting' ? (
                          '浮标漂荡中...'
                        ) : phase === 'caught' || phase === 'escaped' ? (
                          <>
                            再来一竿!
                            <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> (空格)</span>
                          </>
                        ) : (
                          <>
                            抛竿垂钓!
                            <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> (空格)</span>
                          </>
                        )}
                      </span>
                    </button>
                  )}
                </div>
                </div>
                </div>
              </div>

              {/* Right Column: Daily Tide Forecast Strip + Catch / Radar / Guide + Codex Summary */}
              <div className="flex min-w-0 flex-col justify-between gap-2.5">
                {/* Compact Daily Fishing Tide Forecast Strip */}
                <div className="px-card border-[#0369a1] bg-gradient-to-r from-[#e0f2fe] via-[#f0f9ff] to-[#fef9c3] px-3 py-2">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 text-[11px] font-black text-[#0c4a6e]">
                        <PixelUiIcon name="sparkle" size={13} />
                        <span>今日渔汛预报</span>
                      </span>
                      <span className="border border-[#0c4a6e] bg-[#0c4a6e] px-1.5 py-0.5 text-[11px] font-black text-[#fef08a]">
                        {dailyForecast.title}
                      </span>
                      <span
                        className="border px-1.5 py-0.5 text-[11px] font-black"
                        style={{
                          backgroundColor: featuredRarity.bgColor,
                          borderColor: featuredRarity.borderColor,
                          color: featuredRarity.textColor,
                        }}
                      >
                        主推 · {dailyForecast.featuredSpecies.name}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <span className="border border-[#0284c7] bg-[#bae6fd] px-1.5 py-0.5 text-[10px] font-black text-[#0c4a6e]">
                        稀有鱼上钩率↑ +{rarePct}%
                      </span>
                      <span className="border border-[#b45309] bg-[#fde68a] px-1.5 py-0.5 text-[10px] font-black text-[#78350f]">
                        巨物率↑ +{giantPct}%
                      </span>
                    </div>
                  </div>
                  <p
                    className="mt-1 line-clamp-2 text-[11px] leading-snug font-medium text-[#0c4a6e]/85"
                    title={dailyForecast.description}
                  >
                    {dailyForecast.description}
                  </p>
                </div>

                {phase === 'caught' && outcome ? (
                  /* Catch Celebration Card */
                  <div
                    className="px-card relative overflow-hidden p-3"
                    style={{
                      borderColor: outcome.isCrownGiant
                        ? '#d97706'
                        : TOWN_RARITY_META[outcome.species.rarity].borderColor,
                      boxShadow: outcome.isCrownGiant
                        ? '0 0 0 2px #fef08a, 3px 3px 0 0 #78350f'
                        : undefined,
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="px-badge text-[11px]"
                          style={{
                            backgroundColor: TOWN_RARITY_META[outcome.species.rarity].bgColor,
                            borderColor: TOWN_RARITY_META[outcome.species.rarity].borderColor,
                            color: TOWN_RARITY_META[outcome.species.rarity].textColor,
                          }}
                        >
                          {TOWN_RARITY_META[outcome.species.rarity].label}鱼种
                        </span>
                        <span className="px-badge border-[#0369a1] bg-[#e0f2fe] text-[11px] tabular-nums text-[#0c4a6e]">
                          体长 {outcome.sizeCm.toFixed(1)} cm
                        </span>
                        {outcome.isCrownGiant && (
                          <span className="px-badge border-[#92400e] bg-gradient-to-r from-[#fef08a] via-[#fde047] to-[#f59e0b] text-[11px] font-black text-[#451a03] shadow-[0_0_8px_rgba(250,204,21,0.65)]">
                            <PixelUiIcon name="crown" size={11} />
                            <span>★ 皇冠巨物 (+25% 蜜罐币)</span>
                          </span>
                        )}
                        {outcome.isNewRecord && (
                          <span className="px-badge border-[#047857] bg-[#a7f3d0] text-[11px] font-black text-[#064e3b]">
                            <PixelUiIcon name="trophy" size={11} />
                            <span>新纪录!</span>
                          </span>
                        )}
                        {outcome.isNew && (
                          <span className="px-badge animate-bounce border-[#2a170b] bg-[#fde047] text-[11px] text-[#3b210e]">
                            <PixelUiIcon name="sparkle" size={11} />
                            <span>NEW 图鉴解锁!</span>
                          </span>
                        )}
                        {outcome.isPerfect && (
                          <span className="px-badge border-[#166534] bg-[#dcfce7] text-[11px] text-[#14532d]">
                            <PixelUiIcon name="star" size={11} />
                            <span>完美钓获 +3</span>
                          </span>
                        )}
                      </div>
                      <DifficultyStars difficulty={outcome.species.difficulty} />
                    </div>

                    {/* Fish Visual Showcase */}
                    <div className="my-2.5 flex items-center gap-3.5 border-2 border-[var(--px-card-border)] bg-[var(--px-bg)] p-2.5">
                      <div
                        className="relative flex h-[72px] w-[88px] shrink-0 items-center justify-center border-2"
                        style={{
                          borderColor: outcome.isCrownGiant
                            ? '#f59e0b'
                            : TOWN_RARITY_META[outcome.species.rarity].borderColor,
                          background: outcome.isCrownGiant
                            ? 'radial-gradient(circle at 50% 45%, rgba(250,204,21,0.42), #0c2d48)'
                            : `radial-gradient(circle at 50% 45%, ${TOWN_RARITY_META[outcome.species.rarity].color}33, #0c2d48)`,
                        }}
                      >
                        <div className="anim-bob">
                          <PixelFishArt
                            speciesId={outcome.species.id}
                            bodyColor={outcome.species.bodyColor}
                            finColor={outcome.species.finColor}
                            size={60}
                          />
                        </div>
                        <span
                          className={`absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center border-2 border-[var(--px-ink)] ${
                            outcome.isCrownGiant ? 'bg-[#fde047]' : 'bg-[#fff5d6]'
                          }`}
                        >
                          <PixelUiIcon
                            name={
                              outcome.isCrownGiant || outcome.species.rarity === 'legendary'
                                ? 'crown'
                                : outcome.species.rarity === 'epic'
                                  ? 'sparkle'
                                  : outcome.species.rarity === 'rare'
                                    ? 'star'
                                    : 'trophy'
                            }
                            size={14}
                          />
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <h3 className="text-base font-black text-[var(--px-fg)]">
                            {outcome.species.name}
                          </h3>
                          <span className="text-xs font-black tabular-nums text-[#0369a1]">
                            {outcome.sizeCm.toFixed(1)} cm
                          </span>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-xs leading-snug font-medium text-[var(--px-muted)]">
                          {outcome.species.desc}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <span className="px-plate text-xs">
                            <PixelUiIcon name="honey" size={12} />
                            <span>+{outcome.coinsEarned} 蜜罐币</span>
                          </span>
                          {outcome.freshFishAdded > 0 && (
                            <span className="inline-flex items-center gap-1 border-2 border-[#0369a1] bg-[#e0f2fe] px-2 py-0.5 text-[11px] font-black text-[#0c4a6e]">
                              <PixelUiIcon name="sparkle" size={11} />
                              <span>+{outcome.freshFishAdded} 鲜鱼入厨</span>
                            </span>
                          )}
                          <span className="text-[11px] font-bold tabular-nums text-[var(--px-muted)]">
                            最高 {outcome.bestSizeCm.toFixed(1)} cm · 累计 ×{outcome.countOwned}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        data-fishing-action="true"
                        onClick={castLine}
                        className="px-btn px-btn-accent flex-1 py-2 text-sm"
                      >
                        <PixelUiIcon name="play" size={14} />
                        <span>再来一竿</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => switchTab('codex')}
                        className="px-btn py-2 text-xs"
                      >
                        <PixelUiIcon name="books" size={14} />
                        <span>
                          查看图鉴 ({unlockedCount}/{FISH_SPECIES.length})
                        </span>
                      </button>
                    </div>
                  </div>
                ) : phase === 'escaped' ? (
                  /* Escaped Card */
                  <div className="px-card border-[#991b1b] bg-[#fff5f5] p-3.5 text-center">
                    <div className="flex justify-center">
                      <PixelUiIcon name="warning" size={24} />
                    </div>
                    <h3 className="mt-1.5 text-sm font-black text-rose-900">
                      哎呀，鱼儿一个摆尾挣脱跑掉了！
                    </h3>
                    <p className="mt-1 text-xs font-medium text-rose-700">
                      小技巧：
                      <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                        轻点空格或间歇按住鼠标
                      </span>
                      <span className="md:hidden [@media(pointer:coarse)]:inline">
                        间歇按住水柱或上浮按钮
                      </span>
                      ，可以让绿条稳稳悬停在鱼身附近，碰到池底还会弹性缓冲哦！
                    </p>
                    <button
                      type="button"
                      data-fishing-action="true"
                      onClick={castLine}
                      className="px-btn px-btn-accent mt-3 px-5 py-2 text-sm"
                    >
                      <PixelUiIcon name="play" size={14} />
                      <span>不服气，再来一竿！</span>
                    </button>
                  </div>
                ) : phase === 'reeling' && activeFish ? (
                  /* Live Reeling Radar Card */
                  <div className="px-card p-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <PixelUiIcon name="compass" size={15} />
                        <span className="text-sm font-black text-[var(--px-fg)]">
                          正在与水下猎物角力！
                        </span>
                        {activeFish.id === dailyForecast.featuredSpeciesId && (
                          <span className="border border-[#b45309] bg-[#fef08a] px-1.5 py-0.5 text-[10px] font-black text-[#78350f]">
                            今日主推波动!
                          </span>
                        )}
                      </div>
                      <DifficultyStars difficulty={activeFish.difficulty} />
                    </div>

                    <div className="mt-2.5 flex items-center gap-3 border-2 border-[var(--px-card-border)] bg-[var(--px-bg)] p-2.5">
                      <div className="flex h-12 w-16 items-center justify-center border-2 border-[var(--px-ink)] bg-[#0c2d48]">
                        <PixelFishArt
                          speciesId={activeFish.id}
                          bodyColor={activeFish.bodyColor}
                          finColor={activeFish.finColor}
                          silhouette
                          size={42}
                        />
                      </div>
                      <div className="text-xs">
                        <div className="font-black text-[var(--px-fg)]">
                          神秘鱼影 ·{' '}
                          <span style={{ color: TOWN_RARITY_META[activeFish.rarity].borderColor }}>
                            {TOWN_RARITY_META[activeFish.rarity].label}波动
                          </span>
                        </div>
                        <p className="mt-0.5 font-medium text-[var(--px-muted)]">
                          {activeFish.difficulty <= 2
                            ? '游动节奏温和，稳稳托住绿条即可轻松拉起！'
                            : activeFish.difficulty === 3
                              ? '力道不错！注意预判它的中段加速。'
                              : '高能大物出没！它会快速上下冲刺，稳住节奏别慌！'}
                        </p>
                      </div>
                    </div>

                    <div className="mt-2.5 grid grid-cols-2 gap-2 text-center text-xs">
                      <div className="border-2 border-[var(--px-card-border)] bg-[var(--px-bg)] p-1.5">
                        <div className="text-[11px] font-bold text-[var(--px-muted)]">当前状态</div>
                        <div
                          className={`mt-0.5 inline-flex items-center gap-1 font-black ${
                            isOverlapping ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          <PixelUiIcon name={isOverlapping ? 'check' : 'warning'} size={12} />
                          <span>{isOverlapping ? '进度上涨中' : '进度流失中'}</span>
                        </div>
                      </div>
                      <div className="border-2 border-[var(--px-card-border)] bg-[var(--px-bg)] p-1.5">
                        <div className="text-[11px] font-bold text-[var(--px-muted)]">操作方式</div>
                        <div className="mt-0.5 font-black text-[var(--px-fg)]">
                          长按水柱
                          <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                            {' '}/ 空格 / 回车
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* Idle / Waiting Welcome Card */
                  <div className="px-card p-3">
                    <div className="flex items-center gap-2 text-sm font-black text-[var(--px-fg)]">
                      <PixelUiIcon name="guide" size={15} />
                      <span>绒溪鱼塘垂钓指南</span>
                    </div>
                    <ol className="mt-2 space-y-1 text-xs font-medium text-[var(--px-muted)]">
                      <li>
                        <strong className="text-[var(--px-fg)]">1. 抛竿等待：</strong>
                        点击 <strong>「抛竿垂钓!」</strong>
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                          {' '}或按 <strong>空格 / 回车键</strong>
                        </span>
                        ，浮标下沉时可立即提竿。
                      </li>
                      <li>
                        <strong className="text-[var(--px-fg)]">2. 控条博弈：</strong>
                        按住{' '}
                        <strong className="hidden md:inline [@media(pointer:coarse)]:hidden">
                          鼠标左键 / 空格 / 回车 / 触屏
                        </strong>
                        <strong className="md:hidden [@media(pointer:coarse)]:inline">
                          水柱或上浮按钮
                        </strong>{' '}
                        让绿色浮条上升，松开缓缓下沉。
                      </li>
                      <li>
                        <strong className="text-[var(--px-fg)]">3. 巨物赏金：</strong>
                        顺应今日渔汛钓起 <strong>★ 皇冠巨物</strong> 可额外获得 <strong>+25% 蜜罐币</strong> 并刷新图鉴最高体长纪录！
                      </li>
                    </ol>
                  </div>
                )}

                {/* Pond Codex Progress, Collection Milestones & Rarity Summary Card */}
                <div className="px-card p-2">
                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs font-black text-[var(--px-fg)]">
                    <span className="flex items-center gap-1.5">
                      <PixelUiIcon name="trophy" size={14} />
                      <span className="tabular-nums">
                        鱼种图鉴 {unlockedCount}/{FISH_SPECIES.length}
                      </span>
                      {milestoneStatus.highestUnlockedTitle && (
                        <span className="border border-[#0369a1] bg-[#e0f2fe] px-1.5 py-0.5 text-[10px] font-black text-[#0c4a6e]">
                          {milestoneStatus.highestUnlockedTitle}
                        </span>
                      )}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="border border-[#b45309] bg-[#fef08a] px-1.5 py-0.5 text-[10px] font-black tabular-nums text-[#78350f]">
                        ★ 皇冠 {crownedSpeciesCount}/{FISH_SPECIES.length}
                      </span>
                      {milestoneStatus.nextClaimable ? (
                        <button
                          type="button"
                          data-fishing-milestone-claim="true"
                          onClick={() =>
                            handleClaimMilestone(milestoneStatus.nextClaimable!.milestone.id)
                          }
                          className="px-btn px-btn-accent !px-2 !py-0.5 !text-[10px] tabular-nums"
                        >
                          <PixelUiIcon name="honey" size={11} />
                          <span>
                            领取 +{milestoneStatus.nextClaimable.milestone.rewardCoins} 蜜罐币
                          </span>
                        </button>
                      ) : milestoneStatus.nextMilestone && !milestoneStatus.nextMilestone.claimed ? (
                        <span className="border border-[var(--px-card-border)] bg-[var(--px-bg)] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[var(--px-muted)]">
                          下一档 {milestoneStatus.nextMilestone.targetCount} 种 · +
                          {milestoneStatus.nextMilestone.milestone.rewardCoins}
                        </span>
                      ) : (
                        <span className="border border-[#166534] bg-[#dcfce7] px-1.5 py-0.5 text-[10px] font-black text-[#14532d]">
                          里程碑全领 ✓
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="px-bar mt-1.5 h-2 w-full">
                    <div
                      className="px-bar-fill bg-gradient-to-r from-sky-400 via-emerald-400 to-amber-400 transition-all duration-300"
                      style={{ width: `${(unlockedCount / FISH_SPECIES.length) * 100}%` }}
                    />
                  </div>
                  {/* Compact 4-Tier Collection Milestone Strip */}
                  <div className="mt-1.5 grid grid-cols-2 gap-1 sm:grid-cols-4">
                    {milestoneStatus.milestones.map((entry) => {
                      const { milestone, claimed, claimable } = entry;
                      return (
                        <button
                          key={milestone.id}
                          type="button"
                          disabled={!claimable}
                          data-fishing-milestone-claim={claimable ? 'true' : undefined}
                          onClick={() => {
                            if (claimable) handleClaimMilestone(milestone.id);
                          }}
                          title={`${milestone.badgeTitle}：${milestone.desc}（+${milestone.rewardCoins} 蜜罐币）`}
                          className={`flex items-center justify-between gap-1 border px-1.5 py-0.5 text-[10px] font-black tabular-nums transition ${
                            claimable
                              ? 'cursor-pointer border-[#b45309] bg-[#fef08a] text-[#451a03] shadow-[inset_0_1px_0_#fffbeb] hover:brightness-105'
                              : claimed
                                ? 'cursor-default border-[#166534] bg-[#dcfce7] text-[#14532d]'
                                : 'cursor-default border-[var(--px-card-border)] bg-[var(--px-bg)] text-[var(--px-muted)]'
                          }`}
                        >
                          <span>{milestone.targetCount}种</span>
                          <span>
                            {claimable
                              ? `领+${milestone.rewardCoins}`
                              : claimed
                                ? '已领 ✓'
                                : `+${milestone.rewardCoins}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {milestoneNotice && (
                    <div
                      role={milestoneNoticeTone === 'err' ? 'alert' : 'status'}
                      className={
                        milestoneNoticeTone === 'err'
                          ? 'mt-1 border border-[#991b1b] bg-[#fee2e2] px-2 py-0.5 text-[10px] font-black text-[#7f1d1d]'
                          : 'mt-1 border border-[#166534] bg-[#dcfce7] px-2 py-0.5 text-[10px] font-black text-[#14532d]'
                      }
                    >
                      {milestoneNotice}
                    </div>
                  )}
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {rarityCounts.map(({ tier, owned, total }) => {
                      const rm = TOWN_RARITY_META[tier];
                      return (
                        <div
                          key={tier}
                          className="border-2 px-2 py-0.5 text-center"
                          style={{
                            borderColor: rm.borderColor,
                            backgroundColor: `${rm.color}18`,
                          }}
                        >
                          <div
                            className="text-[10px] font-black"
                            style={{ color: tier === 'common' ? '#334155' : rm.borderColor }}
                          >
                            {rm.label}
                          </div>
                          <div className="text-xs font-black tabular-nums text-[var(--px-fg)]">
                            {owned}/{total}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* 鱼类图鉴 Tab (4x4 Illustrated Grid) */
            <div
              id="fishing-panel-codex"
              role="tabpanel"
              aria-labelledby="fishing-tab-codex"
              className="space-y-3"
            >
              {/* Top Progress Banner */}
              <div className="px-card flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
                <div className="flex flex-wrap items-center gap-2 text-sm font-black text-[var(--px-fg)]">
                  <PixelUiIcon name="books" size={16} />
                  <span className="tabular-nums">
                    鱼种图鉴 {unlockedCount}/{FISH_SPECIES.length}
                  </span>
                  <span className="px-badge border-[#92400e] bg-[#fef08a] text-[11px] tabular-nums text-[#78350f]">
                    <PixelUiIcon name="crown" size={11} />
                    <span>
                      ★ 皇冠 {crownedSpeciesCount}/{FISH_SPECIES.length}
                    </span>
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {rarityCounts.map(({ tier, owned, total }) => {
                    const rm = TOWN_RARITY_META[tier];
                    return (
                      <span
                        key={tier}
                        className="px-badge text-[11px] tabular-nums"
                        style={{
                          backgroundColor: rm.bgColor,
                          borderColor: rm.borderColor,
                          color: rm.textColor,
                        }}
                      >
                        {rm.label} {owned}/{total}
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Compact Collection Milestones Strip in Codex */}
              <div className="px-card grid grid-cols-2 gap-1.5 p-2 sm:grid-cols-4">
                {milestoneStatus.milestones.map((entry) => {
                  const { milestone, currentCount, targetCount, claimed, claimable } = entry;
                  return (
                    <div
                      key={milestone.id}
                      className={`flex flex-col justify-between gap-1 border-2 px-2 py-1.5 ${
                        claimable
                          ? 'border-[#b45309] bg-[#fef9c3]'
                          : claimed
                            ? 'border-[#166534] bg-[#dcfce7]'
                            : 'border-[var(--px-card-border)] bg-[var(--px-bg)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-[10px] font-black">
                        <span className="truncate text-[var(--px-fg)]">{milestone.badgeTitle}</span>
                        <span className="shrink-0 tabular-nums text-[var(--px-muted)]">
                          {currentCount}/{targetCount}
                        </span>
                      </div>
                      {claimable ? (
                        <button
                          type="button"
                          data-fishing-milestone-claim="true"
                          onClick={() => handleClaimMilestone(milestone.id)}
                          className="px-btn px-btn-accent w-full justify-center !py-0.5 !text-[10px] tabular-nums"
                        >
                          <PixelUiIcon name="honey" size={10} />
                          <span>领取 +{milestone.rewardCoins}</span>
                        </button>
                      ) : (
                        <div className="flex items-center justify-between text-[10px] font-bold tabular-nums">
                          <span className={claimed ? 'text-[#14532d]' : 'text-[var(--px-muted)]'}>
                            {claimed ? '已领取 ✓' : `需 ${targetCount} 种`}
                          </span>
                          <span className="inline-flex items-center gap-0.5 font-black text-[#92400e]">
                            <PixelUiIcon name="honey" size={10} />
                            <span>+{milestone.rewardCoins}</span>
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {milestoneNotice && (
                <div
                  role={milestoneNoticeTone === 'err' ? 'alert' : 'status'}
                  className={
                    milestoneNoticeTone === 'err'
                      ? 'border-2 border-[#991b1b] bg-[#fee2e2] px-2.5 py-1 text-xs font-black text-[#7f1d1d]'
                      : 'border-2 border-[#166534] bg-[#dcfce7] px-2.5 py-1 text-xs font-black text-[#14532d]'
                  }
                >
                  {milestoneNotice}
                </div>
              )}

              {/* Selected Fish Spotlight (when user clicks a caught fish) */}
              {selectedCodexFish && (meta.caughtFish[selectedCodexFish.id] ?? 0) > 0 && (() => {
                const spotlightBest = meta.fishRecordSizes?.[selectedCodexFish.id];
                const spotlightCrowns = meta.fishCrownCounts?.[selectedCodexFish.id] ?? 0;
                return (
                  <div
                    className="px-card flex flex-wrap items-center justify-between gap-3 p-2.5"
                    style={{ borderColor: TOWN_RARITY_META[selectedCodexFish.rarity].borderColor }}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-12 w-14 items-center justify-center border-2"
                        style={{
                          borderColor: TOWN_RARITY_META[selectedCodexFish.rarity].borderColor,
                          backgroundColor: TOWN_RARITY_META[selectedCodexFish.rarity].bgColor,
                        }}
                      >
                        <PixelFishArt
                          speciesId={selectedCodexFish.id}
                          bodyColor={selectedCodexFish.bodyColor}
                          finColor={selectedCodexFish.finColor}
                          size={44}
                        />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-black text-[var(--px-fg)]">
                            {selectedCodexFish.name}
                          </span>
                          <span
                            className="px-badge text-[10px]"
                            style={{
                              backgroundColor: TOWN_RARITY_META[selectedCodexFish.rarity].bgColor,
                              borderColor: TOWN_RARITY_META[selectedCodexFish.rarity].borderColor,
                              color: TOWN_RARITY_META[selectedCodexFish.rarity].textColor,
                            }}
                          >
                            {TOWN_RARITY_META[selectedCodexFish.rarity].label}
                          </span>
                          {spotlightCrowns > 0 && (
                            <span className="px-badge border-[#92400e] bg-[#fef08a] text-[10px] font-black text-[#451a03]">
                              <PixelUiIcon name="crown" size={10} />
                              <span>★ 皇冠巨物 ×{spotlightCrowns}</span>
                            </span>
                          )}
                          <DifficultyStars difficulty={selectedCodexFish.difficulty} />
                        </div>
                        <p className="mt-0.5 text-xs font-medium text-[var(--px-muted)]">
                          {selectedCodexFish.desc}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 text-right text-xs font-black text-[var(--px-fg)]">
                      <span className="px-plate text-xs">
                        <PixelUiIcon name="honey" size={12} />
                        <span>+{selectedCodexFish.coins}</span>
                      </span>
                      <div className="text-[11px] tabular-nums text-[var(--px-muted)]">
                        {typeof spotlightBest === 'number' && spotlightBest > 0
                          ? `最高纪录 ${spotlightBest.toFixed(1)} cm · `
                          : ''}
                        已钓获 ×{meta.caughtFish[selectedCodexFish.id]}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* 4x4 Fish Species Grid */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {FISH_SPECIES.map((fish) => {
                  const count = meta.caughtFish[fish.id] ?? 0;
                  const caught = count > 0;
                  const bestSizeCm = meta.fishRecordSizes?.[fish.id];
                  const crownCount = meta.fishCrownCounts?.[fish.id] ?? 0;
                  const isTodayFeatured = fish.id === dailyForecast.featuredSpeciesId;
                  const rm = TOWN_RARITY_META[fish.rarity];
                  const isSelected = selectedCodexFish?.id === fish.id;

                  return (
                    <button
                      key={fish.id}
                      type="button"
                      aria-pressed={isSelected}
                      aria-label={!caught ? `未解锁鱼种（${rm.label}）` : undefined}
                      onClick={() => {
                        if (caught) {
                          soundEngine.playClick();
                          setSelectedCodexFish(fish);
                        }
                      }}
                      className={`group relative flex flex-col items-center border-2 p-2 text-center transition-transform ${
                        caught
                          ? 'cursor-pointer bg-[var(--px-card-bg)] hover:-translate-y-0.5'
                          : 'cursor-default border-[#7ba4be] bg-[#dcebf4] opacity-85'
                      }`}
                      style={
                        caught
                          ? {
                              borderColor: isSelected ? '#0a1f30' : rm.borderColor,
                              boxShadow: isSelected
                                ? '0 0 0 2px #e5a938, 3px 3px 0 0 #0a1f30'
                                : `2px 2px 0 0 ${rm.borderColor}`,
                            }
                          : undefined
                      }
                    >
                      {/* Crown Giant mark (top-left) */}
                      {caught && crownCount > 0 && (
                        <span
                          className="absolute left-1.5 top-1.5 inline-flex items-center gap-0.5 border border-[#92400e] bg-gradient-to-r from-[#fef08a] to-[#f59e0b] px-1 py-0.5 text-[10px] font-black leading-none text-[#451a03]"
                          title={`皇冠巨物 ×${crownCount}`}
                        >
                          <PixelUiIcon name="crown" size={10} />
                          <span>★{crownCount > 1 ? `×${crownCount}` : ''}</span>
                        </span>
                      )}

                      {/* Today's Featured tag when not crowned */}
                      {isTodayFeatured && (!caught || crownCount === 0) && (
                        <span className="absolute left-1.5 top-1.5 border border-[#0c4a6e] bg-[#0c4a6e] px-1 py-0.5 text-[10px] font-black leading-none text-[#fef08a]">
                          今日主推
                        </span>
                      )}

                      {/* Catch count pill (top-right) */}
                      {caught && (
                        <span className="absolute right-1.5 top-1.5 border border-[var(--px-ink)] bg-[#fde08d] px-1.5 py-0.5 text-[10px] font-black leading-none text-[#2a170b]">
                          ×{count}
                        </span>
                      )}

                      {/* Fish Pixel Artwork */}
                      <div
                        className="mt-1 flex h-12 w-full items-center justify-center border-2"
                        style={
                          caught
                            ? {
                                borderColor: crownCount > 0 ? '#f59e0b' : rm.borderColor,
                                background: `radial-gradient(circle at 50% 45%, ${rm.color}2b, #0c2d48)`,
                              }
                            : {
                                borderColor: '#5c87a3',
                                backgroundColor: '#c3dceb',
                              }
                        }
                      >
                        <PixelFishArt
                          speciesId={fish.id}
                          bodyColor={fish.bodyColor}
                          finColor={fish.finColor}
                          silhouette={!caught}
                          size={44}
                        />
                      </div>

                      {/* Name & Rarity */}
                      <div className="mt-1.5 line-clamp-1 text-xs font-black text-[var(--px-fg)]">
                        {caught ? fish.name : '???'}
                      </div>

                      <div className="mt-1 flex items-center justify-center gap-1.5">
                        <span
                          className="border px-1.5 py-0.5 text-[10px] font-black"
                          style={
                            caught
                              ? {
                                  backgroundColor: rm.bgColor,
                                  borderColor: rm.borderColor,
                                  color: rm.textColor,
                                }
                              : {
                                  backgroundColor: '#b7d1e0',
                                  borderColor: '#4e8ab0',
                                  color: '#102a40',
                                }
                          }
                        >
                          {rm.label}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[var(--px-muted)]">
                          {caught ? (
                            <>
                              <PixelUiIcon name="honey" size={10} />
                              <span>+{fish.coins}</span>
                            </>
                          ) : (
                            '未解锁'
                          )}
                        </span>
                      </div>

                      {/* Personal Best Length & Crown Status */}
                      <div className="mt-1 flex w-full items-center justify-center gap-1 border-t border-[var(--px-card-border)]/60 pt-1 text-[10px] font-bold tabular-nums text-[var(--px-muted)]">
                        {caught ? (
                          typeof bestSizeCm === 'number' && bestSizeCm > 0 ? (
                            <span className={crownCount > 0 ? 'font-black text-[#92400e]' : ''}>
                              {crownCount > 0 ? '★ ' : ''}最高 {bestSizeCm.toFixed(1)} cm
                            </span>
                          ) : (
                            <span>纪录 -- cm</span>
                          )
                        ) : (
                          <span>体长未记录</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
}
