import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Fish, RotateCcw, Sparkles, Trophy, Waves, X } from 'lucide-react';
import {
  FISH_SPECIES,
  TOWN_RARITY_META,
  getTownHoneyCoins,
  loadTownMeta,
  recordFishCatch,
  rollRandomFishSpecies,
  type FishSpeciesDef,
  type RarityTier,
  type TownMetaState,
} from '../lib/townEconomy';
import { soundEngine } from '../lib/sound';
import {
  emitKoiBurst,
  emitKoiSplash,
  emitKoiVictoryShower,
  renderKoiParticles,
  spawnKoiParticle,
  updateKoiParticles,
  type KoiParticle,
} from '../lib/koiParticleEngine';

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
  countOwned: number;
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

/** Crisp pixel-art fish SVG using species bodyColor & finColor */
function PixelFishArt({
  bodyColor,
  finColor,
  silhouette = false,
  size = 56,
}: {
  bodyColor: string;
  finColor: string;
  silhouette?: boolean;
  size?: number;
}) {
  const body = silhouette ? '#3b2d22' : bodyColor;
  const fin = silhouette ? '#2a1f17' : finColor;
  const highlight = silhouette ? '#4a382a' : 'rgba(255,255,255,0.45)';
  const eye = silhouette ? '#5c4736' : '#18181b';

  return (
    <svg
      width={size}
      height={Math.round(size * 0.68)}
      viewBox="0 0 24 16"
      className="pixel-art shrink-0"
      aria-hidden="true"
    >
      {/* Tail fin */}
      <rect x="1" y="4" width="2" height="2" fill={fin} />
      <rect x="2" y="6" width="3" height="4" fill={fin} />
      <rect x="1" y="10" width="2" height="2" fill={fin} />
      {/* Dorsal fin */}
      <rect x="9" y="2" width="6" height="2" fill={fin} />
      <rect x="11" y="1" width="3" height="1" fill={fin} />
      {/* Ventral fin */}
      <rect x="10" y="12" width="4" height="2" fill={fin} />
      {/* Main fish body */}
      <rect x="5" y="5" width="14" height="6" fill={body} />
      <rect x="7" y="4" width="10" height="8" fill={body} />
      <rect x="19" y="6" width="2" height="4" fill={body} />
      <rect x="21" y="7" width="1" height="2" fill={body} />
      {/* Subtle scale highlight */}
      <rect x="8" y="5" width="7" height="2" fill={highlight} />
      {/* Pectoral fin */}
      <rect x="11" y="8" width="3" height="2" fill={fin} />
      {/* Eye */}
      <rect x="16" y="6" width="2" height="2" fill={silhouette ? eye : '#ffffff'} />
      <rect x="17" y="6" width="1" height="2" fill={eye} />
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

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const koiParticlesRef = useRef<KoiParticle[]>([]);
  const holdingRef = useRef<boolean>(false);
  const timersRef = useRef<number[]>([]);
  const rafRef = useRef<number | null>(null);
  const openRef = useRef<boolean>(open);
  openRef.current = open;
  const onFishCaughtRef = useRef(onFishCaught);
  onFishCaughtRef.current = onFishCaught;

  const clearAllTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const handleClose = useCallback(() => {
    clearAllTimers();
    stopLoop();
    holdingRef.current = false;
    setIsHoldingInput(false);
    soundEngine.playClick();
    onClose();
  }, [clearAllTimers, stopLoop, onClose]);

  // Sync wallet & codex whenever modal opens; clean up on close
  useEffect(() => {
    if (open) {
      setCoins(getTownHoneyCoins());
      setMeta(loadTownMeta());
      setPhase('idle');
      setActiveFish(null);
      setOutcome(null);
      setProgressPct(30);
      setIsOverlapping(true);
      holdingRef.current = false;
      setIsHoldingInput(false);
      koiParticlesRef.current = [];
    } else {
      clearAllTimers();
      stopLoop();
      holdingRef.current = false;
      setIsHoldingInput(false);
      koiParticlesRef.current = [];
    }
  }, [open, clearAllTimers, stopLoop]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearAllTimers();
      stopLoop();
    };
  }, [clearAllTimers, stopLoop]);

  const setHoldState = useCallback((holding: boolean) => {
    holdingRef.current = holding;
    setIsHoldingInput(holding);
  }, []);

  // Start casting the line
  const castLine = useCallback(() => {
    clearAllTimers();
    stopLoop();
    holdingRef.current = false;
    setIsHoldingInput(false);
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
        setPhase('reeling');
      }, 420);
      timersRef.current.push(reelTimer);
    }, waitMs);
    timersRef.current.push(biteTimer);
  }, [clearAllTimers, stopLoop]);

  // Keyboard controls: Space / ArrowUp / W to lift bar; Space/Enter to cast when idle/done; Esc to close
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
        return;
      }

      if (tab !== 'play') return;

      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        if (phase === 'reeling' || phase === 'bite') {
          e.preventDefault();
          setHoldState(true);
        } else if (
          !e.repeat &&
          (phase === 'idle' || phase === 'caught' || phase === 'escaped') &&
          e.code === 'Space'
        ) {
          e.preventDefault();
          castLine();
        }
      } else if (
        e.code === 'Enter' &&
        !e.repeat &&
        (phase === 'idle' || phase === 'caught' || phase === 'escaped')
      ) {
        e.preventDefault();
        castLine();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        setHoldState(false);
      }
    };

    const releaseHold = () => setHoldState(false);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', releaseHold);
    window.addEventListener('pointerup', releaseHold);
    window.addEventListener('pointercancel', releaseHold);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', releaseHold);
      window.removeEventListener('pointerup', releaseHold);
      window.removeEventListener('pointercancel', releaseHold);
    };
  }, [open, tab, phase, handleClose, setHoldState, castLine]);

  // Draw peaceful idle/waiting tank preview when not actively reeling
  useEffect(() => {
    if (!open || tab !== 'play' || phase === 'reeling') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let frameId = 0;
    let cancelled = false;
    const startTs = performance.now();
    let lastAmbientTs = startTs;
    let celebrationSparkAccum = 0;

    const drawAmbient = (now: number) => {
      if (cancelled) return;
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

      // Water column gradient
      const grad = ctx.createLinearGradient(0, 0, 0, TANK_HEIGHT);
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(0.28, '#0284c7');
      grad.addColorStop(0.75, '#075985');
      grad.addColorStop(1, '#082f49');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, TANK_WIDTH, TANK_HEIGHT);

      // Sunbeams
      ctx.fillStyle = 'rgba(186, 230, 253, 0.12)';
      for (let i = 0; i < 3; i++) {
        const bx = 14 + i * 28 + Math.sin(t * 0.9 + i) * 4;
        ctx.fillRect(bx, 0, 10, 120 - i * 18);
      }

      // Surface foam
      ctx.fillStyle = 'rgba(224, 242, 254, 0.45)';
      for (let x = 0; x < TANK_WIDTH; x += 8) {
        const wy = Math.round(Math.sin(t * 3 + x * 0.14) * 2);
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
          const sway = Math.round(Math.sin(t * 2.2 + k + s * 0.6) * 2);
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

      frameId = window.requestAnimationFrame(drawAmbient);
    };

    frameId = window.requestAnimationFrame(drawAmbient);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frameId);
    };
  }, [open, tab, phase, activeFish]);

  // Main 60 FPS Stardew-style Fishing Reeling Loop
  useEffect(() => {
    if (!open || tab !== 'play' || phase !== 'reeling' || !activeFish) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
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

      ctx.restore();
    };

    const tick = (now: number) => {
      if (finished) return;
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

      // Water backdrop
      const grad = ctx.createLinearGradient(0, 0, 0, TANK_HEIGHT);
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(0.26, '#0284c7');
      grad.addColorStop(0.74, '#075985');
      grad.addColorStop(1, '#082f49');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, TANK_WIDTH, TANK_HEIGHT);

      // Caustic shafts
      ctx.fillStyle = 'rgba(186, 230, 253, 0.11)';
      for (let i = 0; i < 3; i++) {
        const bx = 12 + i * 28 + Math.sin(t * 1.1 + i) * 4;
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
        const wy = Math.round(Math.sin(t * 4.5 + x * 0.16) * 1.5);
        ctx.fillRect(x, 4 + wy, 6, 3);
      }

      // Lakebed & swaying kelp
      ctx.fillStyle = '#1e3a5f';
      ctx.fillRect(0, bottomLimit, TANK_WIDTH, TANK_HEIGHT - bottomLimit);
      const kelpXs = [12, 26, 74, 84];
      for (let k = 0; k < kelpXs.length; k++) {
        const kx = kelpXs[k];
        for (let s = 0; s < 4; s++) {
          const sway = Math.round(Math.sin(t * 2.8 + k + s * 0.7) * 2);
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

      const barGrad = ctx.createLinearGradient(bx, by, bx + bw, by);
      if (overlapping) {
        barGrad.addColorStop(0, '#34d399');
        barGrad.addColorStop(0.5, '#10b981');
        barGrad.addColorStop(1, '#059669');
      } else {
        barGrad.addColorStop(0, 'rgba(163, 230, 53, 0.72)');
        barGrad.addColorStop(0.5, 'rgba(132, 204, 22, 0.62)');
        barGrad.addColorStop(1, 'rgba(101, 163, 13, 0.72)');
      }
      ctx.fillStyle = barGrad;
      ctx.fillRect(bx, by, bw, barH);

      // Pixel bevel border on green catch bar
      ctx.strokeStyle = overlapping ? '#ecfdf5' : '#fef08a';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx + 1, by + 1, bw - 2, barH - 2);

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
        holdingRef.current = false;
        setIsHoldingInput(false);
        setProgressPct(100);
        const overlapRatio = totalElapsedSec > 0 ? totalOverlapSec / totalElapsedSec : 0;
        const isPerfect = overlapRatio >= 0.92;
        const bonusCoins = isPerfect ? 3 : 0;
        const res = recordFishCatch(species.id, bonusCoins);
        setMeta(res.meta);
        setCoins(res.coinsTotal);
        setSessionCatches((n) => n + 1);
        setStreak((s) => s + 1);
        setOutcome({
          species,
          isNew: res.isNew,
          isPerfect,
          coinsEarned: res.coinsEarned,
          countOwned: res.meta.caughtFish[species.id] ?? 1,
        });
        // Dazzling catch splash + koi victory shower (gold coins, sakura petals, paw prints, star glints)!
        const isHighRarity =
          species.rarity === 'rare' ||
          species.rarity === 'epic' ||
          species.rarity === 'legendary';
        emitKoiSplash(koiParticlesRef.current, TANK_WIDTH / 2, 30, '#38bdf8', isHighRarity ? 22 : 16);
        emitKoiVictoryShower(
          koiParticlesRef.current,
          TANK_WIDTH / 2,
          TANK_HEIGHT * 0.52,
          species.rarity === 'legendary'
            ? 42
            : species.rarity === 'epic'
              ? 34
              : species.rarity === 'rare'
                ? 28
                : 22
        );
        if (isHighRarity || isPerfect) {
          emitKoiBurst(
            koiParticlesRef.current,
            TANK_WIDTH / 2,
            Math.max(48, Math.min(TANK_HEIGHT - 48, fishY)),
            species.rarity === 'legendary'
              ? '#facc15'
              : species.rarity === 'epic'
                ? '#c084fc'
                : '#38bdf8',
            {
              count: 14,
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
        holdingRef.current = false;
        setIsHoldingInput(false);
        setProgressPct(0);
        setStreak(0);
        // Tail-flick water splash as the fish escapes
        emitKoiSplash(koiParticlesRef.current, TANK_WIDTH / 2, Math.max(26, fishY), '#38bdf8', 14);
        setPhase('escaped');
        soundEngine.playHurt();
        return;
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      finished = true;
      stopLoop();
    };
  }, [open, tab, phase, activeFish, stopLoop]);

  const unlockedCount = useMemo(
    () => FISH_SPECIES.filter((f) => (meta.caughtFish[f.id] ?? 0) > 0).length,
    [meta.caughtFish]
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

  if (!open) return null;

  const progressColor =
    progressPct >= 75
      ? 'from-emerald-400 to-green-500'
      : progressPct >= 40
        ? 'from-amber-400 to-lime-400'
        : 'from-rose-500 to-amber-500';

  const switchTab = (next: ModalTab) => {
    soundEngine.playClick();
    if (next === 'codex' && (phase === 'waiting' || phase === 'bite' || phase === 'reeling')) {
      clearAllTimers();
      stopLoop();
      holdingRef.current = false;
      setIsHoldingInput(false);
      setPhase('idle');
    }
    setTab(next);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs sm:p-5"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="绒溪鱼塘 · 像素垂钓挑战"
    >
      <div
        className="stardew-wood flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-[#c89454] bg-[#f7e1b5] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#593318] bg-[#dbeafe] text-xl shadow-[0_2px_0_0_#593318]">
              🎣
            </div>
            <div>
              <h2 className="text-base font-black text-[#3d2210] sm:text-lg">
                绒溪鱼塘 · 像素垂钓挑战
              </h2>
              <p className="text-[11px] font-semibold text-[#754822] sm:text-xs">
                按住鼠标 / 空格键 / 触屏让绿条上浮，稳稳套住游动的小鱼即可收竿！
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onOpenAquarium && (
              <button
                type="button"
                onClick={() => {
                  handleClose();
                  onOpenAquarium();
                }}
                className="inline-flex items-center gap-1 rounded-xl border-2 border-cyan-600 bg-gradient-to-b from-cyan-500 to-teal-600 px-3 py-1 text-xs font-black text-white shadow-sm transition hover:brightness-110"
              >
                <span>🐠</span>
                <span>像素水族馆</span>
              </button>
            )}
            <div className="stardew-tag flex items-center gap-1.5 rounded-xl px-3 py-1 text-xs font-black sm:text-sm">
              <span>🍯</span>
              <span>{coins}</span>
              <span className="hidden text-[11px] font-bold text-[#754822] sm:inline">蜜罐币</span>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="rounded-lg p-1.5 text-[#593318] transition-colors hover:bg-[#593318]/10"
              aria-label="关闭垂钓弹窗"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-[#d4a66a] bg-[#f3d9a4] px-4 py-2 sm:px-5">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => switchTab('play')}
              className={`flex items-center gap-1.5 rounded-xl border-2 px-3.5 py-1.5 text-xs font-black transition-all sm:text-sm ${
                tab === 'play'
                  ? 'border-[#593318] bg-[#fde08d] text-[#3d2210] shadow-[0_2px_0_0_#593318]'
                  : 'border-[#c89454] bg-[#fff5dc]/80 text-[#754822] hover:bg-[#fff5dc]'
              }`}
            >
              <Fish className="h-4 w-4" />
              <span>🎣 垂钓挑战</span>
            </button>
            <button
              type="button"
              onClick={() => switchTab('codex')}
              className={`flex items-center gap-1.5 rounded-xl border-2 px-3.5 py-1.5 text-xs font-black transition-all sm:text-sm ${
                tab === 'codex'
                  ? 'border-[#593318] bg-[#fde08d] text-[#3d2210] shadow-[0_2px_0_0_#593318]'
                  : 'border-[#c89454] bg-[#fff5dc]/80 text-[#754822] hover:bg-[#fff5dc]'
              }`}
            >
              <BookOpen className="h-4 w-4" />
              <span>
                📖 鱼类图鉴 ({unlockedCount}/{FISH_SPECIES.length})
              </span>
            </button>
          </div>

          <div className="hidden items-center gap-2 text-[11px] font-bold text-[#6e421f] sm:flex">
            <span>本次钓获: {sessionCatches} 条</span>
            {streak >= 2 && (
              <span className="rounded-md border border-amber-700/40 bg-amber-200/80 px-1.5 py-0.5 text-amber-900">
                🔥 {streak} 连中
              </span>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden bg-[#fbf3df] p-4 sm:p-5">
          {tab === 'play' ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-[240px_1fr]">
              {/* Left Column: Vertical Water Tank + Progress Column */}
              <div className="flex flex-col items-center rounded-2xl border-2 border-[#b98344] bg-gradient-to-b from-[#e8c688] to-[#dcaf66] p-3.5 shadow-[inset_0_2px_0_rgba(255,248,225,0.6)]">
                {/* Status Banner */}
                <div className="mb-2.5 flex h-7 w-full items-center justify-center">
                  {phase === 'idle' && (
                    <span className="rounded-full border border-[#593318]/40 bg-[#fff5d6] px-3 py-0.5 text-xs font-extrabold text-[#593318]">
                      🌊 湖面微风拂过
                    </span>
                  )}
                  {phase === 'waiting' && (
                    <span className="animate-pulse rounded-full border border-sky-700/50 bg-sky-100 px-3 py-0.5 text-xs font-extrabold text-sky-900">
                      🫧 浮标轻颤，等待咬钩...
                    </span>
                  )}
                  {phase === 'bite' && (
                    <span className="animate-bounce rounded-full border-2 border-red-700 bg-amber-300 px-3.5 py-0.5 text-xs font-black text-red-800 shadow-sm">
                      ❗ 咬钩了！快提竿！
                    </span>
                  )}
                  {phase === 'reeling' && (
                    <span
                      className={`rounded-full border px-3 py-0.5 text-xs font-black transition-colors ${
                        isOverlapping
                          ? 'border-emerald-700 bg-emerald-100 text-emerald-800'
                          : 'border-amber-700 bg-amber-100 text-amber-900'
                      }`}
                    >
                      {isOverlapping ? '✅ 绿条锁定中！' : '⚠️ 快追上小鱼！'}
                    </span>
                  )}
                  {phase === 'caught' && (
                    <span className="rounded-full border border-emerald-700 bg-emerald-200 px-3 py-0.5 text-xs font-black text-emerald-900">
                      🎉 成功钓起！
                    </span>
                  )}
                  {phase === 'escaped' && (
                    <span className="rounded-full border border-rose-700 bg-rose-100 px-3 py-0.5 text-xs font-black text-rose-800">
                      💨 鱼儿挣脱了！
                    </span>
                  )}
                </div>

                {/* Water Column + Progress Bar Side by Side */}
                <div className="flex items-stretch justify-center gap-3 select-none">
                  {/* Interactive Water Column */}
                  <div
                    onPointerDown={(e) => {
                      if (phase === 'reeling' || phase === 'bite') {
                        e.preventDefault();
                        setHoldState(true);
                      }
                    }}
                    onPointerUp={() => setHoldState(false)}
                    onPointerLeave={() => setHoldState(false)}
                    onPointerCancel={() => setHoldState(false)}
                    className={`relative overflow-hidden rounded-xl border-[3px] border-[#593318] bg-[#082f49] shadow-[inset_0_0_12px_rgba(0,0,0,0.45),0_3px_0_0_#593318] ${
                      phase === 'reeling' ? 'cursor-pointer touch-none' : ''
                    }`}
                    style={{ width: TANK_WIDTH + 6, height: TANK_HEIGHT + 6 }}
                  >
                    <canvas
                      ref={canvasRef}
                      width={TANK_WIDTH}
                      height={TANK_HEIGHT}
                      className="pixel-art block"
                      style={{ width: TANK_WIDTH, height: TANK_HEIGHT }}
                    />

                    {/* Bite Exclamation Overlay */}
                    {phase === 'bite' && (
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-amber-400/20">
                        <div className="animate-bounce rounded-xl border-2 border-[#593318] bg-[#fef08a] px-3 py-1 text-2xl font-black text-red-600 shadow-[0_3px_0_0_#593318]">
                          !
                        </div>
                        <span className="mt-1 rounded bg-[#3d2210]/85 px-2 py-0.5 text-[11px] font-black text-amber-200">
                          咬钩了！
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Vertical Catch Progress Bar (height: 260px) */}
                  <div className="flex flex-col items-center justify-between">
                    <div
                      className="relative flex w-7 flex-col justify-end overflow-hidden rounded-xl border-[3px] border-[#593318] bg-[#2a1a0e] p-0.5 shadow-[0_3px_0_0_#593318]"
                      style={{ height: TANK_HEIGHT + 6 }}
                      title={`进度 ${progressPct}%`}
                    >
                      <div
                        className={`w-full rounded-md bg-gradient-to-t ${progressColor} transition-[height] duration-75`}
                        style={{ height: `${Math.max(0, Math.min(100, progressPct))}%` }}
                      />
                      {/* Gauge notch ticks */}
                      <div className="pointer-events-none absolute inset-x-0 top-1/4 h-px bg-white/20" />
                      <div className="pointer-events-none absolute inset-x-0 top-2/4 h-px bg-white/25" />
                      <div className="pointer-events-none absolute inset-x-0 top-3/4 h-px bg-white/20" />
                    </div>
                  </div>
                </div>

                {/* Numeric progress + Hold Action Button */}
                <div className="mt-3 w-full space-y-2">
                  <div className="flex items-center justify-between px-1 text-[11px] font-black text-[#593318]">
                    <span>收竿进度</span>
                    <span>{phase === 'idle' || phase === 'waiting' ? '—' : `${progressPct}%`}</span>
                  </div>

                  {phase === 'reeling' || phase === 'bite' ? (
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        setHoldState(true);
                      }}
                      onPointerUp={() => setHoldState(false)}
                      onPointerLeave={() => setHoldState(false)}
                      onPointerCancel={() => setHoldState(false)}
                      className={`w-full touch-none select-none rounded-xl border-2 border-[#593318] px-3 py-2.5 text-xs font-black transition-all ${
                        isHoldingInput
                          ? 'translate-y-0.5 bg-emerald-400 text-[#052e16] shadow-[0_1px_0_0_#593318]'
                          : 'bg-gradient-to-b from-[#86efac] to-[#34d399] text-[#052e16] shadow-[0_3px_0_0_#593318] hover:brightness-105'
                      }`}
                    >
                      {isHoldingInput ? '⬆️ 正在上浮！' : '⬆️ 按住上浮 (空格 / 长按)'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={phase === 'waiting'}
                      onClick={castLine}
                      className={`stardew-btn flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-black ${
                        phase === 'waiting' ? 'cursor-wait opacity-70' : ''
                      }`}
                    >
                      <span>🎣</span>
                      <span>
                        {phase === 'waiting'
                          ? '浮标漂荡中...'
                          : phase === 'caught' || phase === 'escaped'
                            ? '再来一竿!'
                            : '抛竿垂钓!'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Right Column: Catch Celebration Card / Live Fish Radar / Pond Guide */}
              <div className="flex min-w-0 flex-col justify-between gap-3">
                {phase === 'caught' && outcome ? (
                  /* Catch Celebration Card */
                  <div
                    className="relative overflow-hidden rounded-2xl border-[3px] p-4 shadow-[0_4px_0_0_rgba(40,20,8,0.28)]"
                    style={{
                      borderColor: TOWN_RARITY_META[outcome.species.rarity].borderColor,
                      background: 'linear-gradient(180deg, #fffdf5 0%, #fef3d6 100%)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="rounded-lg border px-2 py-0.5 text-[11px] font-black"
                          style={{
                            backgroundColor: TOWN_RARITY_META[outcome.species.rarity].bgColor,
                            borderColor: TOWN_RARITY_META[outcome.species.rarity].borderColor,
                            color: TOWN_RARITY_META[outcome.species.rarity].textColor,
                          }}
                        >
                          {TOWN_RARITY_META[outcome.species.rarity].label}鱼种
                        </span>
                        {outcome.isNew && (
                          <span className="animate-bounce rounded-lg border-2 border-amber-700 bg-gradient-to-r from-amber-300 to-yellow-200 px-2 py-0.5 text-[11px] font-black text-amber-950">
                            ✨ NEW 图鉴解锁!
                          </span>
                        )}
                        {outcome.isPerfect && (
                          <span className="rounded-lg border border-emerald-700 bg-emerald-100 px-2 py-0.5 text-[11px] font-black text-emerald-800">
                            🌟 完美钓获 +3 🍯
                          </span>
                        )}
                      </div>
                      <DifficultyStars difficulty={outcome.species.difficulty} />
                    </div>

                    {/* Fish Visual Showcase */}
                    <div className="my-3.5 flex items-center gap-4 rounded-xl border-2 border-[#d4a66a] bg-[#fffaf0] p-3.5">
                      <div
                        className="relative flex h-20 w-24 shrink-0 items-center justify-center rounded-xl border-2"
                        style={{
                          borderColor: TOWN_RARITY_META[outcome.species.rarity].borderColor,
                          background: `radial-gradient(circle at 50% 45%, ${TOWN_RARITY_META[outcome.species.rarity].color}33, #0c2d48)`,
                        }}
                      >
                        <div className="anim-bob">
                          <PixelFishArt
                            bodyColor={outcome.species.bodyColor}
                            finColor={outcome.species.finColor}
                            size={64}
                          />
                        </div>
                        <span className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#593318] bg-[#fff5d6] text-base shadow-sm">
                          {outcome.species.emoji}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <h3 className="text-lg font-black text-[#3d2210]">
                          {outcome.species.name}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed font-medium text-[#6e421f]">
                          {outcome.species.desc}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-lg border-2 border-amber-700 bg-[#fde08d] px-2.5 py-0.5 text-xs font-black text-[#3d2210]">
                            +{outcome.coinsEarned} 🍯 蜜罐币
                          </span>
                          <span className="text-[11px] font-bold text-[#754822]">
                            累计钓获 ×{outcome.countOwned}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={castLine}
                        className="stardew-btn flex flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-black"
                      >
                        <RotateCcw className="h-4 w-4" />
                        <span>再来一竿</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => switchTab('codex')}
                        className="rounded-xl border-2 border-[#8b5a2b] bg-[#fff5dc] px-3.5 py-2.5 text-xs font-black text-[#593318] transition-colors hover:bg-[#fde9b8]"
                      >
                        查看图鉴 ({unlockedCount}/16)
                      </button>
                    </div>
                  </div>
                ) : phase === 'escaped' ? (
                  /* Escaped Card */
                  <div className="rounded-2xl border-2 border-rose-400 bg-[#fff5f5] p-4 text-center">
                    <div className="text-4xl">💦🐟</div>
                    <h3 className="mt-2 text-base font-black text-rose-900">
                      哎呀，鱼儿一个摆尾挣脱跑掉了！
                    </h3>
                    <p className="mt-1 text-xs font-medium text-rose-700">
                      小技巧：轻点空格或间歇按住鼠标，可以让绿条稳稳悬停在鱼身附近，碰到池底还会弹性缓冲哦！
                    </p>
                    <button
                      type="button"
                      onClick={castLine}
                      className="stardew-btn mt-4 inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-sm font-black"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>不服气，再来一竿！</span>
                    </button>
                  </div>
                ) : phase === 'reeling' && activeFish ? (
                  /* Live Reeling Radar Card */
                  <div className="rounded-2xl border-2 border-[#8b5a2b] bg-[#fffaf0] p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Waves className="h-4 w-4 text-sky-600" />
                        <span className="text-sm font-black text-[#3d2210]">正在与水下猎物角力！</span>
                      </div>
                      <DifficultyStars difficulty={activeFish.difficulty} />
                    </div>

                    <div className="mt-3 flex items-center gap-3 rounded-xl border border-[#d4a66a] bg-[#fdf4df] p-3">
                      <div className="flex h-14 w-16 items-center justify-center rounded-lg border-2 border-[#593318]/40 bg-[#0c2d48]">
                        <PixelFishArt
                          bodyColor={activeFish.bodyColor}
                          finColor={activeFish.finColor}
                          silhouette
                          size={44}
                        />
                      </div>
                      <div className="text-xs">
                        <div className="font-black text-[#3d2210]">
                          神秘鱼影 ·{' '}
                          <span style={{ color: TOWN_RARITY_META[activeFish.rarity].borderColor }}>
                            {TOWN_RARITY_META[activeFish.rarity].label}波动
                          </span>
                        </div>
                        <p className="mt-0.5 font-medium text-[#754822]">
                          {activeFish.difficulty <= 2
                            ? '游动节奏温和，稳稳托住绿条即可轻松拉起！'
                            : activeFish.difficulty === 3
                              ? '力道不错！注意预判它的中段加速。'
                              : '高能大物出没！它会快速上下冲刺，稳住节奏别慌！'}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 text-center text-xs">
                      <div className="rounded-xl border border-[#d4a66a] bg-[#fffdf7] p-2">
                        <div className="text-[11px] font-bold text-[#754822]">当前状态</div>
                        <div
                          className={`mt-0.5 font-black ${
                            isOverlapping ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {isOverlapping ? '🟢 进度上涨中' : '🟠 进度流失中'}
                        </div>
                      </div>
                      <div className="rounded-xl border border-[#d4a66a] bg-[#fffdf7] p-2">
                        <div className="text-[11px] font-bold text-[#754822]">操作方式</div>
                        <div className="mt-0.5 font-black text-[#3d2210]">
                          长按水柱 / 按钮 / 空格
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* Idle / Waiting Welcome Card */
                  <div className="rounded-2xl border-2 border-[#d4a66a] bg-[#fffaf0] p-4">
                    <div className="flex items-center gap-2 text-sm font-black text-[#3d2210]">
                      <Sparkles className="h-4 w-4 text-amber-600" />
                      <span>绒溪鱼塘垂钓指南</span>
                    </div>
                    <ol className="mt-2.5 space-y-1.5 text-xs font-medium text-[#6e421f]">
                      <li>
                        <strong className="text-[#3d2210]">1. 抛竿等待：</strong>
                        点击 <strong>「抛竿垂钓!」</strong> 或按 <strong>空格键</strong>，静候浮标下沉咬钩。
                      </li>
                      <li>
                        <strong className="text-[#3d2210]">2. 控条博弈：</strong>
                        按住 <strong>鼠标左键 / 空格键 / 触屏</strong> 让绿色浮条上升，松开则缓缓下沉。
                      </li>
                      <li>
                        <strong className="text-[#3d2210]">3. 收竿领奖：</strong>
                        让绿条持续包裹游动的小鱼，右侧进度条满 <strong>100%</strong> 即可解锁图鉴并赚取{' '}
                        <strong>🍯 蜜罐币</strong>！
                      </li>
                    </ol>
                  </div>
                )}

                {/* Pond Codex Progress & Rarity Summary Card */}
                <div className="rounded-2xl border-2 border-[#d4a66a] bg-[#fff8e7] p-3.5">
                  <div className="flex items-center justify-between text-xs font-black text-[#593318]">
                    <span className="flex items-center gap-1.5">
                      <Trophy className="h-4 w-4 text-amber-600" />
                      鱼塘图鉴收集进度
                    </span>
                    <span>
                      {unlockedCount} / {FISH_SPECIES.length} 种
                    </span>
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full border border-[#8b5a2b]/50 bg-[#e7d2a8]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-400 via-emerald-400 to-amber-400 transition-all duration-300"
                      style={{ width: `${(unlockedCount / FISH_SPECIES.length) * 100}%` }}
                    />
                  </div>
                  <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                    {rarityCounts.map(({ tier, owned, total }) => {
                      const rm = TOWN_RARITY_META[tier];
                      return (
                        <div
                          key={tier}
                          className="rounded-lg border px-2 py-1 text-center"
                          style={{
                            borderColor: `${rm.borderColor}80`,
                            backgroundColor: `${rm.color}18`,
                          }}
                        >
                          <div
                            className="text-[10px] font-black"
                            style={{ color: tier === 'common' ? '#475569' : rm.borderColor }}
                          >
                            {rm.label}
                          </div>
                          <div className="text-xs font-black text-[#3d2210]">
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
            /* 📖 鱼类图鉴 Tab (4x4 Illustrated Grid) */
            <div className="space-y-3.5">
              {/* Top Progress Banner */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-[#d4a66a] bg-[#fffaf0] px-4 py-2.5">
                <div className="flex items-center gap-2 text-sm font-black text-[#3d2210]">
                  <span>📖</span>
                  <span>
                    绒溪鱼塘全图鉴：{unlockedCount} / {FISH_SPECIES.length}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {rarityCounts.map(({ tier, owned, total }) => {
                    const rm = TOWN_RARITY_META[tier];
                    return (
                      <span
                        key={tier}
                        className="rounded-md border px-2 py-0.5 text-[11px] font-black"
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

              {/* Selected Fish Spotlight (when user clicks a caught fish) */}
              {selectedCodexFish && (meta.caughtFish[selectedCodexFish.id] ?? 0) > 0 && (
                <div
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 bg-[#fffdf5] p-3"
                  style={{ borderColor: TOWN_RARITY_META[selectedCodexFish.rarity].borderColor }}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-14 w-16 items-center justify-center rounded-xl border-2"
                      style={{
                        borderColor: TOWN_RARITY_META[selectedCodexFish.rarity].borderColor,
                        backgroundColor: TOWN_RARITY_META[selectedCodexFish.rarity].bgColor,
                      }}
                    >
                      <PixelFishArt
                        bodyColor={selectedCodexFish.bodyColor}
                        finColor={selectedCodexFish.finColor}
                        size={46}
                      />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-black text-[#3d2210]">
                          {selectedCodexFish.emoji} {selectedCodexFish.name}
                        </span>
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-black"
                          style={{
                            backgroundColor: TOWN_RARITY_META[selectedCodexFish.rarity].bgColor,
                            color: TOWN_RARITY_META[selectedCodexFish.rarity].textColor,
                          }}
                        >
                          {TOWN_RARITY_META[selectedCodexFish.rarity].label}
                        </span>
                        <DifficultyStars difficulty={selectedCodexFish.difficulty} />
                      </div>
                      <p className="mt-0.5 text-xs font-medium text-[#6e421f]">
                        {selectedCodexFish.desc}
                      </p>
                    </div>
                  </div>
                  <div className="text-right text-xs font-black text-[#593318]">
                    <div>+{selectedCodexFish.coins} 🍯</div>
                    <div className="text-[11px] text-[#754822]">
                      已钓获 ×{meta.caughtFish[selectedCodexFish.id]}
                    </div>
                  </div>
                </div>
              )}

              {/* 4x4 Fish Species Grid */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {FISH_SPECIES.map((fish) => {
                  const count = meta.caughtFish[fish.id] ?? 0;
                  const caught = count > 0;
                  const rm = TOWN_RARITY_META[fish.rarity];
                  const isSelected = selectedCodexFish?.id === fish.id;

                  return (
                    <button
                      key={fish.id}
                      type="button"
                      onClick={() => {
                        if (caught) {
                          soundEngine.playClick();
                          setSelectedCodexFish(fish);
                        }
                      }}
                      className={`group relative flex flex-col items-center rounded-xl border-2 p-2.5 text-center transition-all ${
                        caught
                          ? `cursor-pointer bg-[#fffdf6] hover:-translate-y-0.5 ${
                              isSelected ? 'ring-2 ring-amber-400' : ''
                            }`
                          : 'cursor-default border-[#ccb289] bg-[#efe1c2]/80 opacity-85'
                      }`}
                      style={
                        caught
                          ? {
                              borderColor: rm.borderColor,
                              boxShadow:
                                fish.rarity === 'legendary'
                                  ? `0 0 12px ${rm.color}55, 0 3px 0 0 ${rm.borderColor}`
                                  : fish.rarity === 'epic'
                                    ? `0 0 8px ${rm.color}40, 0 2px 0 0 ${rm.borderColor}`
                                    : `0 2px 0 0 ${rm.borderColor}`,
                            }
                          : undefined
                      }
                    >
                      {/* Catch count pill */}
                      {caught && (
                        <span className="absolute right-1.5 top-1.5 rounded-md border border-[#593318]/40 bg-[#fde08d] px-1.5 py-0.5 text-[10px] font-black text-[#3d2210]">
                          ×{count}
                        </span>
                      )}

                      {/* Fish Pixel Artwork */}
                      <div
                        className="mt-1 flex h-14 w-full items-center justify-center rounded-lg border"
                        style={
                          caught
                            ? {
                                borderColor: `${rm.borderColor}66`,
                                background: `radial-gradient(circle at 50% 45%, ${rm.color}2b, #0c2d48)`,
                              }
                            : {
                                borderColor: '#bba078',
                                backgroundColor: '#d9c49d',
                              }
                        }
                      >
                        <PixelFishArt
                          bodyColor={fish.bodyColor}
                          finColor={fish.finColor}
                          silhouette={!caught}
                          size={46}
                        />
                      </div>

                      {/* Name & Rarity */}
                      <div className="mt-2 line-clamp-1 text-xs font-black text-[#3d2210]">
                        {caught ? `${fish.emoji} ${fish.name}` : '???'}
                      </div>

                      <div className="mt-1 flex items-center justify-center gap-1.5">
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-black"
                          style={
                            caught
                              ? {
                                  backgroundColor: rm.bgColor,
                                  color: rm.textColor,
                                }
                              : {
                                  backgroundColor: '#c7b18b',
                                  color: '#593318',
                                }
                          }
                        >
                          {rm.label}
                        </span>
                        <span className="text-[10px] font-bold text-[#754822]">
                          {caught ? `+${fish.coins}🍯` : '未解锁'}
                        </span>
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
}
