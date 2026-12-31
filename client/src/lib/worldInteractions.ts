// ============================================================================
// 《东东的小屋》 Unified Physical World Interaction & Action-Pose Engine
// ============================================================================
// Gives the player character tactile, animated physical interactions across
// ALL walkable scenes (Indoor Cabin, Outdoor Town, Seaside Town, Story Plazas):
//   • Seated poses (chairs, benches, tea cushions, docks, cafe seats) with
//     swinging tucked legs
//   • Sipping steaming tea / milk / sea-salt latte with rising steam & blush
//   • Tossing a spinning golden coin into wishing fountains -> parabolic arc,
//     water splash rings & surging aqua-gold fountain jets
//   • Soaking waist-deep inside steaming hot springs with a folded head towel
//     and bobbing yuzu oranges
//   • Warming paws beside fireplaces & campfires with rising embers
//   • Ringing brass bells with concentric golden soundwaves
//   • Skipping pebbles across ponds/sea with 4 bouncing water ripples
//   • Grooving to vinyl/music with squash-and-stretch & floating musical notes
//   • Shaking sakura/pine trees -> showers of drifting petals/leaves
//   • Petting companions & high-fiving NPCs -> bouncing hearts & star bursts
//   • Splashing in tide pools -> sparkling aqua droplets & jumping critters
//   • Peeking through telescopes / reading books with orbiting sparkles
//
// Strictly ZERO `ctx.shadowBlur` — 100% crisp Koi-Density pixel art & layered
// translucent alpha glows!
// ============================================================================

import type { CharacterConfig } from './character';
import type { PlayerEmoteId } from './playerEmotes';
import { drawWorldCharacter, px, rect } from './pixelRenderer';
import { drawNb3ActionPose, drawNb3Sprite, hasReady8fAction, type Nb3ActionPose } from './nb3SpriteEngine';
import { resolvePlayerNb3ActionId, resolvePlayerNb3SpriteId } from './nb3Customization';

export type WorldPlayerActionKind =
  | 'sit'
  | 'sip_tea'
  | 'greet'
  | 'emote_cheer'
  | 'warm_hands'
  | 'coin_toss'
  | 'soak_bath'
  | 'bell_ring'
  | 'dance_groove'
  | 'pet_cuddle'
  | 'telescope_peek'
  | 'skip_stone'
  | 'splash_tide'
  | 'shake_tree'
  | 'open_chest'
  | 'pull_lever';

/** Builds a physical world action (playing true 8-frame strips whenever available!) from a quick emote hotkey/button. */
export function buildEmotePhysicalAction(
  emoteId: PlayerEmoteId,
  x: number,
  y: number,
  facing: 'left' | 'right',
  startedAt: number
): WorldPlayerActionState {
  switch (emoteId) {
    case 'tea':
      return {
        kind: 'sip_tea',
        x,
        y,
        facing,
        startedAt,
        label: '✦ 慢悠悠喝茶中（移动或点起身结束）',
      };
    case 'sit':
      return {
        kind: 'sit',
        x,
        y,
        facing,
        startedAt,
        label: '◆ 席地小坐歇息中',
      };
    case 'music':
      return {
        kind: 'dance_groove',
        x,
        y,
        facing,
        startedAt,
        label: '♪ 随节拍起舞中',
      };
    case 'sparkle':
      return {
        kind: 'emote_cheer',
        x,
        y,
        facing,
        startedAt,
        durationMs: 3200,
        label: '★ 欢呼雀跃！',
      };
    case 'heart':
      return {
        kind: 'pet_cuddle',
        x,
        y,
        facing,
        startedAt,
        durationMs: 2800,
        label: '✦ 蹲身比心贴贴～',
      };
    case 'sleepy':
      return {
        kind: 'sit',
        x,
        y,
        facing,
        startedAt,
        label: '◈ 席地犯困摸鱼中',
      };
    case 'wave':
    default:
      return {
        kind: 'greet',
        x,
        y,
        facing,
        startedAt,
        durationMs: 2200,
        label: '✦ 挥手打招呼！',
      };
  }
}

export interface WorldPlayerActionState {
  kind: WorldPlayerActionKind;
  /** Logical world anchor X where the character performs the action */
  x: number;
  /** Logical world anchor Y (feet/seat reference) */
  y: number;
  facing: 'left' | 'right';
  /** Timestamp (performance.now()) when action started */
  startedAt: number;
  /** Optional duration in ms (undefined = persistent until player moves or stands up) */
  durationMs?: number;
  /** Human-readable status pill shown while active (e.g. '◆ 悠闲落座中') */
  label: string;
  /** Optional target prop id for scene-side animations (e.g. 'fountain', 'fireplace') */
  propId?: string;
  /** Optional secondary modal action button (e.g. { label: '打开笔记', onClick }) */
  secondaryLabel?: string;
  /** Optional prop cup/drink tint color */
  cupColor?: string;
}

interface FloatingParticle {
  kind: 'heart' | 'note' | 'spark' | 'petal' | 'steam' | 'droplet' | 'star' | 'ember' | 'crab';
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  phase: number;
}

interface ExpandingRing {
  x: number;
  y: number;
  rx: number;
  ry: number;
  maxRx: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

interface CoinArcFx {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  peakH: number;
  elapsed: number;
  duration: number;
  splashed: boolean;
}

interface FountainSurgeFx {
  x: number;
  y: number;
  elapsed: number;
  duration: number;
}

interface SkippingStoneFx {
  startX: number;
  y: number;
  dir: -1 | 1;
  elapsed: number;
  duration: number;
  lastBounceIdx: number;
}

interface FloatingFeedbackPill {
  x: number;
  y: number;
  text: string;
  color: string;
  elapsed: number;
  duration: number;
}

interface CarFlashFx {
  x: number;
  y: number;
  elapsed: number;
  duration: number;
}

const NOTE_COLORS = ['#fde047', '#38bdf8', '#f472b6', '#a78bfa', '#34d399'];
const PETAL_COLORS = ['#fbcfe8', '#f9a8d4', '#fda4af', '#fff1f2'];

function drawLayeredAlphaGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rgb: string,
  maxAlpha: number,
  steps = 3
) {
  for (let i = steps; i >= 1; i--) {
    const frac = i / steps;
    const alpha = (maxAlpha / steps) * (1.25 - frac * 0.5);
    ctx.fillStyle = `rgba(${rgb},${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(
      Math.round(cx),
      Math.round(cy),
      Math.max(1, Math.round(rx * frac)),
      Math.max(1, Math.round(ry * frac)),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
}

function drawPixelHeart(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string) {
  const x = Math.round(cx);
  const y = Math.round(cy);
  ctx.fillStyle = '#4c0519';
  ctx.fillRect(x - 3, y - 3, 2, 1);
  ctx.fillRect(x + 1, y - 3, 2, 1);
  ctx.fillRect(x - 4, y - 2, 8, 3);
  ctx.fillRect(x - 3, y + 1, 6, 1);
  ctx.fillRect(x - 2, y + 2, 4, 1);
  ctx.fillRect(x - 1, y + 3, 2, 1);

  ctx.fillStyle = color;
  ctx.fillRect(x - 3, y - 2, 2, 2);
  ctx.fillRect(x + 1, y - 2, 2, 2);
  ctx.fillRect(x - 3, y - 1, 6, 2);
  ctx.fillRect(x - 2, y + 1, 4, 1);
  ctx.fillRect(x - 1, y + 2, 2, 1);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 2, y - 2, 1, 1);
}

function drawPixelNote(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string) {
  const x = Math.round(cx);
  const y = Math.round(cy);
  ctx.fillStyle = '#1e1b4b';
  ctx.fillRect(x - 3, y, 4, 3);
  ctx.fillRect(x, y - 6, 2, 8);
  ctx.fillRect(x + 1, y - 6, 4, 2);

  ctx.fillStyle = color;
  ctx.fillRect(x - 2, y + 1, 2, 2);
  ctx.fillRect(x, y - 5, 1, 7);
  ctx.fillRect(x + 1, y - 5, 3, 1);
}

function drawPixelStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, color: string) {
  const x = Math.round(cx);
  const y = Math.round(cy);
  const r = Math.max(1, Math.round(size));
  ctx.fillStyle = color;
  ctx.fillRect(x - r, y, r * 2 + 1, 1);
  ctx.fillRect(x, y - r, 1, r * 2 + 1);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, 1, 1);
}

/**
 * Per-scene interactive VFX manager (coin toss arcs, surging fountain jets,
 * skipping stones, bell acoustic rings, petal showers, floating hearts/notes/steam).
 * Lightweight, zero-allocation hot path, strictly zero `ctx.shadowBlur`.
 */
export class WorldInteractionVfxManager {
  private static readonly MAX_PARTICLES = 160;
  private static readonly MAX_RINGS = 32;
  private static readonly MAX_COIN_ARCS = 8;
  private static readonly MAX_FOUNTAIN_SURGES = 8;
  private static readonly MAX_SKIPPING_STONES = 8;
  private static readonly MAX_CAR_FLASHES = 8;

  private particles: FloatingParticle[] = [];
  private rings: ExpandingRing[] = [];
  private coinArcs: CoinArcFx[] = [];
  private fountainSurges: FountainSurgeFx[] = [];
  private skippingStones: SkippingStoneFx[] = [];
  private carFlashes: CarFlashFx[] = [];
  private pills: FloatingFeedbackPill[] = [];
  private ambientAccum = 0;

  private pushCapped<T>(arr: T[], item: T, max: number): void {
    while (arr.length >= max) {
      arr.shift();
    }
    arr.push(item);
  }

  public clear(): void {
    this.particles = [];
    this.rings = [];
    this.coinArcs = [];
    this.fountainSurges = [];
    this.skippingStones = [];
    this.carFlashes = [];
    this.pills = [];
  }

  public spawnCarWelcomeLight(carX: number, carY: number, pillText?: string): void {
    this.pushCapped(
      this.carFlashes,
      { x: carX, y: carY, elapsed: 0, duration: 2.2 },
      WorldInteractionVfxManager.MAX_CAR_FLASHES
    );
    // Twin musical horn acoustic rings ("哔哔!")
    for (let i = 0; i < 2; i++) {
      this.pushCapped(
        this.rings,
        {
          x: carX - 24,
          y: carY - 12,
          rx: 5,
          ry: 5,
          maxRx: 36 + i * 12,
          life: -i * 0.22,
          maxLife: 0.72,
          color: '#fde047',
          lineWidth: 1.5,
        },
        WorldInteractionVfxManager.MAX_RINGS
      );
    }
    // Violet-gold starlight welcome sparkles + tiny tailpipe puffs
    for (let i = 0; i < 16; i++) {
      const ang = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
      const spd = 28 + Math.random() * 50;
      this.pushCapped(
        this.particles,
        {
          kind: i % 3 === 0 ? 'note' : 'star',
          x: carX + (Math.random() - 0.5) * 48,
          y: carY - 14 + (Math.random() - 0.5) * 10,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 8,
          gravity: 22,
          life: 0,
          maxLife: 0.85 + Math.random() * 0.4,
          size: 2,
          color: i % 2 === 0 ? '#fde047' : '#c084fc',
          phase: Math.random() * 6.28,
        },
        WorldInteractionVfxManager.MAX_PARTICLES
      );
    }
    for (let i = 0; i < 4; i++) {
      this.pushCapped(
        this.particles,
        {
          kind: 'steam',
          x: carX + 34 + i * 2,
          y: carY - 4,
          vx: 16 + Math.random() * 14,
          vy: -8 - Math.random() * 8,
          gravity: -2,
          life: 0,
          maxLife: 0.75,
          size: 3,
          color: '#e2e8f0',
          phase: Math.random() * 6.28,
        },
        WorldInteractionVfxManager.MAX_PARTICLES
      );
    }
    if (pillText) {
      this.spawnFeedbackPill(carX, carY - 34, pillText, '#fde047');
    }
  }

  public spawnFeedbackPill(x: number, y: number, text: string, color = '#fef08a'): void {
    // Keep at most 1 active floating pill so rapid interactions never clutter/stack over the scene!
    this.pills = [
      {
        x,
        y,
        text,
        color,
        elapsed: 0,
        duration: 1.35,
      },
    ];
  }

  public spawnCoinToss(fromX: number, fromY: number, basinX: number, basinY: number): void {
    this.pushCapped(
      this.coinArcs,
      {
        startX: fromX,
        startY: fromY - 24,
        endX: basinX,
        endY: basinY,
        peakH: 48,
        elapsed: 0,
        duration: 0.72,
        splashed: false,
      },
      WorldInteractionVfxManager.MAX_COIN_ARCS
    );
    this.spawnFeedbackPill(basinX, basinY - 38, '✦ 许愿币入池！✦', '#fde047');
  }

  public spawnFountainSurge(x: number, y: number): void {
    this.pushCapped(
      this.fountainSurges,
      { x, y, elapsed: 0, duration: 2.6 },
      WorldInteractionVfxManager.MAX_FOUNTAIN_SURGES
    );
    this.pushCapped(
      this.rings,
      {
        x,
        y: y + 2,
        rx: 6,
        ry: 2,
        maxRx: 34,
        life: 0,
        maxLife: 0.75,
        color: 'rgba(186, 230, 253, 0.9)',
        lineWidth: 1.5,
      },
      WorldInteractionVfxManager.MAX_RINGS
    );
    for (let i = 0; i < 14; i++) {
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * 1.1;
      const spd = 48 + Math.random() * 58;
      this.pushCapped(
        this.particles,
        {
          kind: i % 3 === 0 ? 'star' : 'droplet',
          x: x + (Math.random() - 0.5) * 8,
          y: y - 4,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          gravity: i % 3 === 0 ? 18 : 145,
          life: 0,
          maxLife: 0.75 + Math.random() * 0.45,
          size: i % 3 === 0 ? 2 : 2,
          color: i % 3 === 0 ? '#fef08a' : '#7dd3fc',
          phase: Math.random() * 6.28,
        },
        WorldInteractionVfxManager.MAX_PARTICLES
      );
    }
  }

  public spawnBellWave(x: number, y: number, label = '♪ 叮当——'): void {
    for (let i = 0; i < 3; i++) {
      this.pushCapped(
        this.rings,
        {
          x,
          y,
          rx: 4 + i * 4,
          ry: 4 + i * 4,
          maxRx: 44 + i * 12,
          life: -i * 0.14,
          maxLife: 0.85,
          color: 'rgba(253, 224, 71, 0.88)',
          lineWidth: 1.6,
        },
        WorldInteractionVfxManager.MAX_RINGS
      );
    }
    for (let i = 0; i < 6; i++) {
      this.pushCapped(
        this.particles,
        {
          kind: 'note',
          x: x + (Math.random() - 0.5) * 16,
          y: y - 4,
          vx: (Math.random() - 0.5) * 28,
          vy: -26 - Math.random() * 20,
          gravity: -4,
          life: 0,
          maxLife: 1.2 + Math.random() * 0.5,
          size: 2,
          color: NOTE_COLORS[i % NOTE_COLORS.length],
          phase: Math.random() * 6.28,
        },
        WorldInteractionVfxManager.MAX_PARTICLES
      );
    }
    this.spawnFeedbackPill(x, y - 22, label, '#fde047');
  }

  public spawnPetalShower(x: number, y: number, count = 22, label = '✦ 花瓣纷纷落下～'): void {
    for (let i = 0; i < count; i++) {
      this.pushCapped(
        this.particles,
        {
          kind: 'petal',
          x: x + (Math.random() - 0.5) * 74,
          y: y - 34 + (Math.random() - 0.5) * 28,
          vx: -14 + Math.random() * 34,
          vy: 14 + Math.random() * 18,
          gravity: 5,
          life: 0,
          maxLife: 1.8 + Math.random() * 1.1,
          size: 2,
          color: PETAL_COLORS[i % PETAL_COLORS.length],
          phase: Math.random() * 6.28,
        },
        WorldInteractionVfxManager.MAX_PARTICLES
      );
    }
    this.spawnFeedbackPill(x, y - 46, label, '#fbcfe8');
  }

  public spawnHeartBurst(x: number, y: number, count = 6, label?: string): void {
    for (let i = 0; i < count; i++) {
      this.pushCapped(
        this.particles,
        {
          kind: i % 2 === 0 ? 'heart' : 'star',
          x: x + (Math.random() - 0.5) * 24,
          y: y - 24 + (Math.random() - 0.5) * 10,
          vx: (Math.random() - 0.5) * 24,
          vy: -24 - Math.random() * 24,
          gravity: -3,
          life: 0,
          maxLife: 1.0 + Math.random() * 0.45,
          size: 2,
          color: i % 2 === 0 ? '#fb7185' : '#fde047',
          phase: Math.random() * 6.28,
        },
        WorldInteractionVfxManager.MAX_PARTICLES
      );
    }
    if (label) {
      this.spawnFeedbackPill(x, y - 44, label, '#fda4af');
    }
  }

  public spawnSkipStone(startX: number, waterY: number, dir: -1 | 1): void {
    this.pushCapped(
      this.skippingStones,
      {
        startX,
        y: waterY,
        dir,
        elapsed: 0,
        duration: 1.45,
        lastBounceIdx: -1,
      },
      WorldInteractionVfxManager.MAX_SKIPPING_STONES
    );
    this.spawnFeedbackPill(startX + dir * 48, waterY - 24, '◆ 啪嗒×4 漂亮水漂！', '#7dd3fc');
  }

  public spawnTideSplash(x: number, y: number, label = '✦ 晶莹浪花溅起！'): void {
    this.pushCapped(
      this.rings,
      {
        x,
        y: y + 2,
        rx: 4,
        ry: 1.8,
        maxRx: 28,
        life: 0,
        maxLife: 0.65,
        color: 'rgba(125, 211, 252, 0.9)',
        lineWidth: 1.4,
      },
      WorldInteractionVfxManager.MAX_RINGS
    );
    for (let i = 0; i < 12; i++) {
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * 1.4;
      const spd = 34 + Math.random() * 44;
      this.pushCapped(
        this.particles,
        {
          kind: i === 0 ? 'crab' : 'droplet',
          x: x + (Math.random() - 0.5) * 10,
          y: y - 2,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          gravity: 130,
          life: 0,
          maxLife: 0.65 + Math.random() * 0.35,
          size: 2,
          color: i === 0 ? '#fb7185' : '#38bdf8',
          phase: 0,
        },
        WorldInteractionVfxManager.MAX_PARTICLES
      );
    }
    this.spawnFeedbackPill(x, y - 30, label, '#7dd3fc');
  }

  public spawnWarmEmbers(x: number, y: number, count = 8, label?: string): void {
    for (let i = 0; i < count; i++) {
      this.pushCapped(
        this.particles,
        {
          kind: 'ember',
          x: x + (Math.random() - 0.5) * 26,
          y: y - 10,
          vx: (Math.random() - 0.5) * 16,
          vy: -22 - Math.random() * 24,
          gravity: -4,
          life: 0,
          maxLife: 0.9 + Math.random() * 0.55,
          size: 2,
          color: i % 2 === 0 ? '#fb923c' : '#fde047',
          phase: Math.random() * 6.28,
        },
        WorldInteractionVfxManager.MAX_PARTICLES
      );
    }
    if (label) {
      this.spawnFeedbackPill(x, y - 42, label, '#fdba74');
    }
  }

  public spawnSparkBurst(x: number, y: number, color = '#38bdf8', count = 10, label?: string): void {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.3;
      const spd = 28 + Math.random() * 34;
      this.pushCapped(
        this.particles,
        {
          kind: 'star',
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 8,
          gravity: 20,
          life: 0,
          maxLife: 0.65 + Math.random() * 0.35,
          size: 2,
          color,
          phase: Math.random() * 6.28,
        },
        WorldInteractionVfxManager.MAX_PARTICLES
      );
    }
    if (label) {
      this.spawnFeedbackPill(x, y - 34, label, color);
    }
  }

  /** Advance active VFX + emit gentle ambient particles while a persistent pose is active. */
  public update(dt: number, activeAction: WorldPlayerActionState | null): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const safeDt = Math.min(0.05, dt);

    // 1. Emit continuous gentle ambient particles for persistent poses
    if (activeAction) {
      this.ambientAccum += safeDt;
      if (activeAction.kind === 'sip_tea' && this.ambientAccum >= 0.42) {
        this.ambientAccum = 0;
        const dir = activeAction.facing === 'right' ? 1 : -1;
        this.pushCapped(
          this.particles,
          {
            kind: 'steam',
            x: activeAction.x + dir * 9 + (Math.random() - 0.5) * 3,
            y: activeAction.y - 20,
            vx: (Math.random() - 0.5) * 6,
            vy: -15 - Math.random() * 8,
            gravity: -2,
            life: 0,
            maxLife: 1.0,
            size: 2,
            color: '#ffffff',
            phase: Math.random() * 6.28,
          },
          WorldInteractionVfxManager.MAX_PARTICLES
        );
      } else if (activeAction.kind === 'warm_hands' && this.ambientAccum >= 0.28) {
        this.ambientAccum = 0;
        this.pushCapped(
          this.particles,
          {
            kind: 'ember',
            x: activeAction.x + (Math.random() - 0.5) * 24,
            y: activeAction.y - 16,
            vx: (Math.random() - 0.5) * 12,
            vy: -18 - Math.random() * 14,
            gravity: -4,
            life: 0,
            maxLife: 0.85,
            size: 1.5,
            color: Math.random() > 0.4 ? '#fb923c' : '#fde047',
            phase: Math.random() * 6.28,
          },
          WorldInteractionVfxManager.MAX_PARTICLES
        );
      } else if (activeAction.kind === 'dance_groove' && this.ambientAccum >= 0.45) {
        this.ambientAccum = 0;
        this.pushCapped(
          this.particles,
          {
            kind: 'note',
            x: activeAction.x + (Math.random() - 0.5) * 20,
            y: activeAction.y - 36,
            vx: (Math.random() - 0.5) * 16,
            vy: -22 - Math.random() * 12,
            gravity: -3,
            life: 0,
            maxLife: 1.15,
            size: 2,
            color: NOTE_COLORS[Math.floor(Math.random() * NOTE_COLORS.length)],
            phase: Math.random() * 6.28,
          },
          WorldInteractionVfxManager.MAX_PARTICLES
        );
      } else if (activeAction.kind === 'soak_bath' && this.ambientAccum >= 0.34) {
        this.ambientAccum = 0;
        this.pushCapped(
          this.particles,
          {
            kind: 'steam',
            x: activeAction.x + (Math.random() - 0.5) * 28,
            y: activeAction.y - 10,
            vx: (Math.random() - 0.5) * 8,
            vy: -14 - Math.random() * 10,
            gravity: -2,
            life: 0,
            maxLife: 1.25,
            size: 3,
            color: '#f8fafc',
            phase: Math.random() * 6.28,
          },
          WorldInteractionVfxManager.MAX_PARTICLES
        );
      } else if (activeAction.kind === 'telescope_peek' && this.ambientAccum >= 0.48) {
        this.ambientAccum = 0;
        this.pushCapped(
          this.particles,
          {
            kind: 'star',
            x: activeAction.x + (Math.random() - 0.5) * 26,
            y: activeAction.y - 38 + (Math.random() - 0.5) * 12,
            vx: (Math.random() - 0.5) * 10,
            vy: -12 - Math.random() * 10,
            gravity: 0,
            life: 0,
            maxLife: 0.95,
            size: 2,
            color: Math.random() > 0.5 ? '#fde047' : '#7dd3fc',
            phase: Math.random() * 6.28,
          },
          WorldInteractionVfxManager.MAX_PARTICLES
        );
      }
    } else {
      this.ambientAccum = 0;
    }

    // 2. Coin arcs -> trigger fountain surge on landing
    for (let i = this.coinArcs.length - 1; i >= 0; i--) {
      const c = this.coinArcs[i];
      c.elapsed += safeDt;
      if (c.elapsed >= c.duration) {
        if (!c.splashed) {
          c.splashed = true;
          this.spawnFountainSurge(c.endX, c.endY);
        }
        this.coinArcs.splice(i, 1);
      }
    }

    // 3. Fountain surges emit glittering aqua droplets while active
    for (let i = this.fountainSurges.length - 1; i >= 0; i--) {
      const f = this.fountainSurges[i];
      f.elapsed += safeDt;
      if (Math.random() < safeDt * 16) {
        const ang = -Math.PI / 2 + (Math.random() - 0.5) * 0.65;
        const spd = 46 + Math.random() * 40;
        this.pushCapped(
          this.particles,
          {
            kind: Math.random() < 0.25 ? 'star' : 'droplet',
            x: f.x + (Math.random() - 0.5) * 6,
            y: f.y - 12,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            gravity: 135,
            life: 0,
            maxLife: 0.68,
            size: 2,
            color: Math.random() < 0.3 ? '#fef08a' : '#bae6fd',
            phase: Math.random() * 6.28,
          },
          WorldInteractionVfxManager.MAX_PARTICLES
        );
      }
      if (f.elapsed >= f.duration) {
        this.fountainSurges.splice(i, 1);
      }
    }

    // 4. Skipping stones -> 4 bouncing ripples across water
    for (let i = this.skippingStones.length - 1; i >= 0; i--) {
      const s = this.skippingStones[i];
      s.elapsed += safeDt;
      const p = Math.min(1, s.elapsed / s.duration);
      const bounceIdx = Math.min(3, Math.floor(p * 4));
      if (bounceIdx > s.lastBounceIdx) {
        s.lastBounceIdx = bounceIdx;
        const bx = s.startX + s.dir * (24 + bounceIdx * 28);
        this.pushCapped(
          this.rings,
          {
            x: bx,
            y: s.y,
            rx: 3,
            ry: 1.4,
            maxRx: 22 - bounceIdx * 2,
            life: 0,
            maxLife: 0.65,
            color: 'rgba(186, 230, 253, 0.9)',
            lineWidth: 1.3,
          },
          WorldInteractionVfxManager.MAX_RINGS
        );
      }
      if (s.elapsed >= s.duration) {
        this.skippingStones.splice(i, 1);
      }
    }

    // 5. Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life += safeDt;
      if (pt.life >= pt.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy += pt.gravity * safeDt;
      pt.x += pt.vx * safeDt;
      if (pt.kind === 'petal' || pt.kind === 'steam') {
        pt.x += Math.sin(pt.life * 4.5 + pt.phase) * 14 * safeDt;
      }
      pt.y += pt.vy * safeDt;
    }

    // 6. Update rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life += safeDt;
      if (r.life >= r.maxLife) {
        this.rings.splice(i, 1);
      }
    }

    // 6b. Update car welcome headlight & double-flash hazards
    for (let i = this.carFlashes.length - 1; i >= 0; i--) {
      const cf = this.carFlashes[i];
      cf.elapsed += safeDt;
      if (cf.elapsed >= cf.duration) {
        this.carFlashes.splice(i, 1);
      }
    }

    // 7. Update floating pills
    for (let i = this.pills.length - 1; i >= 0; i--) {
      const pl = this.pills[i];
      pl.elapsed += safeDt;
      if (pl.elapsed >= pl.duration) {
        this.pills.splice(i, 1);
      }
    }
  }

  /** Render all active physical interaction VFX onto the 640×360 pixel canvas. */
  public render(ctx: CanvasRenderingContext2D, timeSec: number): void {
    // 1. Expanding rings (water ripples, bell waves)
    for (const r of this.rings) {
      if (r.life < 0) continue;
      const t = Math.min(1, r.life / r.maxLife);
      const curRx = r.rx + (r.maxRx - r.rx) * t;
      const curRy = (r.ry / Math.max(1, r.rx)) * curRx;
      ctx.save();
      try {
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.strokeStyle = r.color;
        ctx.lineWidth = r.lineWidth;
        ctx.beginPath();
        ctx.ellipse(Math.round(r.x), Math.round(r.y), Math.max(1, Math.round(curRx)), Math.max(1, Math.round(curRy)), 0, 0, Math.PI * 2);
        ctx.stroke();
      } finally {
        ctx.restore();
      }
    }

    // 2. Active fountain surges (layered shimmering water plume!)
    for (const f of this.fountainSurges) {
      const env = Math.sin(Math.min(1, f.elapsed / f.duration) * Math.PI);
      const plumeH = 22 + 16 * env + Math.sin(timeSec * 14) * 3;
      drawLayeredAlphaGlow(ctx, f.x, f.y - plumeH * 0.45, 16, plumeH * 0.6, '125,211,252', 0.36 * env, 3);
      rect(ctx, f.x - 3, f.y - plumeH, 6, plumeH, 'rgba(186, 230, 253, 0.85)');
      rect(ctx, f.x - 1, f.y - plumeH - 3, 2, plumeH + 3, '#ffffff');
      drawPixelStar(ctx, f.x + Math.sin(timeSec * 9) * 6, f.y - plumeH - 4, 2, '#fef08a');
    }

    // 3. Flying wishing coins (parabolic spinning gold coin!)
    for (const c of this.coinArcs) {
      const t = Math.min(1, c.elapsed / c.duration);
      const cx = c.startX + (c.endX - c.startX) * t;
      const cy = c.startY + (c.endY - c.startY) * t - Math.sin(t * Math.PI) * c.peakH;
      const spinW = Math.max(1.5, Math.abs(Math.cos(t * Math.PI * 6)) * 5);
      drawLayeredAlphaGlow(ctx, cx, cy, 7, 7, '253,224,71', 0.42, 2);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(Math.round(cx - spinW / 2) - 1, Math.round(cy - 3), Math.round(spinW) + 2, 7);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(Math.round(cx - spinW / 2), Math.round(cy - 2), Math.max(1, Math.round(spinW)), 5);
      px(ctx, cx, cy - 1, '#ffffff');
    }

    // 4. Skipping stones
    for (const s of this.skippingStones) {
      const p = Math.min(1, s.elapsed / s.duration);
      const seg = (p * 4) % 1;
      const hopH = Math.sin(seg * Math.PI) * (16 * (1 - p * 0.65));
      const sx = s.startX + s.dir * (10 + p * 114);
      const sy = s.y - hopH;
      rect(ctx, sx - 2, sy - 1, 5, 2, '#e2e8f0');
      px(ctx, sx, sy - 1, '#ffffff');
    }

    // 4b. Luxury car sweeping headlights + double-flash amber hazards (zero shadowBlur!)
    for (const cf of this.carFlashes) {
      const env = Math.sin(Math.min(1, cf.elapsed / cf.duration) * Math.PI);
      const blinkOn = Math.floor(cf.elapsed * 6.5) % 2 === 0;
      // Warm sweeping left headlight cone
      ctx.save();
      try {
        ctx.fillStyle = `rgba(254, 240, 138, ${(0.28 * env).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(Math.round(cf.x - 32), Math.round(cf.y - 10));
        ctx.lineTo(Math.round(cf.x - 98), Math.round(cf.y - 24));
        ctx.lineTo(Math.round(cf.x - 98), Math.round(cf.y + 4));
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.22 * env).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(Math.round(cf.x - 32), Math.round(cf.y - 10));
        ctx.lineTo(Math.round(cf.x - 74), Math.round(cf.y - 16));
        ctx.lineTo(Math.round(cf.x - 74), Math.round(cf.y - 4));
        ctx.closePath();
        ctx.fill();
      } finally {
        ctx.restore();
      }
      // Blinking front & rear amber double-flash hazard glow
      if (blinkOn) {
        drawLayeredAlphaGlow(ctx, cf.x - 32, cf.y - 10, 11, 7, '251,191,36', 0.65 * env, 3);
        drawLayeredAlphaGlow(ctx, cf.x + 32, cf.y - 10, 10, 6, '251,146,60', 0.58 * env, 3);
        rect(ctx, cf.x - 35, cf.y - 12, 4, 4, '#fef9c3');
        rect(ctx, cf.x + 31, cf.y - 12, 4, 4, '#fb923c');
      }
      // Subtle starry roof crest pulse
      drawPixelStar(ctx, cf.x, cf.y - 24, blinkOn ? 3 : 2, '#fde047');
    }

    // 5. Particles
    for (const pt of this.particles) {
      const t = pt.life / pt.maxLife;
      const alpha = Math.max(0, 1 - t * t);
      ctx.save();
      try {
        ctx.globalAlpha = alpha;
        if (pt.kind === 'heart') {
          drawPixelHeart(ctx, pt.x, pt.y, pt.color);
        } else if (pt.kind === 'note') {
          drawPixelNote(ctx, pt.x, pt.y, pt.color);
        } else if (pt.kind === 'star') {
          drawPixelStar(ctx, pt.x, pt.y, pt.size, pt.color);
        } else if (pt.kind === 'steam') {
          const r = pt.size + t * 2.5;
          ctx.fillStyle = `rgba(255,255,255,${(alpha * 0.45).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(Math.round(pt.x), Math.round(pt.y), r, 0, Math.PI * 2);
          ctx.fill();
        } else if (pt.kind === 'petal') {
          ctx.fillStyle = pt.color;
          ctx.fillRect(Math.round(pt.x), Math.round(pt.y), 3, 2);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(Math.round(pt.x), Math.round(pt.y), 1, 1);
        } else if (pt.kind === 'crab') {
          // Cute jumping little coral crab!
          rect(ctx, pt.x - 3, pt.y - 2, 6, 4, '#f43f5e');
          px(ctx, pt.x - 2, pt.y - 3, '#1e293b');
          px(ctx, pt.x + 1, pt.y - 3, '#1e293b');
          px(ctx, pt.x - 4, pt.y - 2, '#fb7185');
          px(ctx, pt.x + 3, pt.y - 2, '#fb7185');
        } else {
          ctx.fillStyle = pt.color;
          ctx.fillRect(Math.round(pt.x), Math.round(pt.y), Math.max(1, Math.round(pt.size)), Math.max(1, Math.round(pt.size)));
        }
      } finally {
        ctx.restore();
      }
    }

    // 6. Floating compact pixel feedback pill (max 1 active, subtle and non-obstructive)
    for (const pl of this.pills) {
      const t = pl.elapsed / pl.duration;
      const alpha = (t < 0.14 ? t / 0.14 : t > 0.68 ? Math.max(0, (1 - t) / 0.32) : 1) * 0.9;
      const py = pl.y - t * 13;
      ctx.save();
      try {
        ctx.globalAlpha = alpha;
        ctx.font = 'bold 6.2px "Microsoft YaHei", "PingFang SC", sans-serif';
        const tw = measureInteractionPillTextWidth(ctx, pl.text);
        const pw = tw + 8;
        const ph = 11;
        const px0 = Math.max(6, Math.min(634 - pw, Math.round(pl.x - pw / 2)));
        const py0 = Math.max(12, Math.round(py - 6));
        ctx.fillStyle = 'rgba(15, 12, 30, 0.80)';
        ctx.fillRect(px0, py0, pw, ph);
        ctx.fillStyle = pl.color;
        ctx.fillRect(px0, py0, pw, 1);
        ctx.fillRect(px0, py0 + ph - 1, pw, 1);
        ctx.fillRect(px0, py0 + 1, 1, ph - 2);
        ctx.fillRect(px0 + pw - 1, py0 + 1, 1, ph - 2);
        ctx.textBaseline = 'middle';
        ctx.fillText(pl.text, px0 + 4, py0 + ph / 2 + 0.4);
      } finally {
        ctx.restore();
      }
    }
  }
}

const INTERACTION_PILL_WIDTH_CACHE = new Map<string, number>();
const INTERACTION_PILL_WIDTH_CACHE_MAX = 256;

function measureInteractionPillTextWidth(ctx: CanvasRenderingContext2D, text: string): number {
  const key = `${ctx.font}|${text}`;
  const cached = INTERACTION_PILL_WIDTH_CACHE.get(key);
  if (cached !== undefined) return cached;
  const width = Math.ceil(ctx.measureText(text).width);
  if (INTERACTION_PILL_WIDTH_CACHE.size >= INTERACTION_PILL_WIDTH_CACHE_MAX) {
    const oldestKey = INTERACTION_PILL_WIDTH_CACHE.keys().next().value;
    if (oldestKey !== undefined) INTERACTION_PILL_WIDTH_CACHE.delete(oldestKey);
  }
  INTERACTION_PILL_WIDTH_CACHE.set(key, width);
  return width;
}

/**
 * Draws the player character performing any physical WorldPlayerActionKind
 * (seated with swinging legs, sipping tea, soaking in hot spring with head towel,
 * warming hands, dancing, hopping to ring bell / toss coin / cuddle pet).
 * Falls back cleanly to standard `drawWorldCharacter` when `action === null`.
 */
export function drawInteractiveWorldCharacter(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  config: CharacterConfig,
  facing: 'left' | 'right',
  moving: boolean,
  timeMs: number,
  action: WorldPlayerActionState | null
): void {
  if (!action) {
    drawWorldCharacter(ctx, x, y, config, facing, moving, timeMs, false);
    return;
  }

  const tSec = timeMs / 1000;
  const elapsedSec = Math.max(0, (timeMs - action.startedAt) / 1000);
  const dir = action.facing === 'right' ? 1 : -1;
  const playerNb3Id = resolvePlayerNb3ActionId(config);
  const playerOutfitNb3Id = resolvePlayerNb3SpriteId(config);
  const canUseNb3Pose = config.mode !== 'imageSprite';

  // ---- 1A. CALM SEATED POSE (Chairs, Benches, Sofas, Desks, Docks — `sit_a` ONLY!) ----
  if (action.kind === 'sit') {
    const seatX = Math.round(action.x);
    const seatY = Math.round(action.y);

    // Subtle seated contact shadow right on chair/bench cushion
    ctx.fillStyle = 'rgba(20, 12, 8, 0.24)';
    ctx.fillRect(seatX - 9, seatY - 6, 18, 3);

    // Calm seated pose (`sit_a` only — gentle breathing bob, no waving!)
    const drewSeatedNb3 =
      canUseNb3Pose &&
      drawNb3ActionPose(ctx, playerNb3Id, 'sit_a', seatX, seatY + 1, {
        facing: action.facing,
        drawShadow: false,
        timeMs,
        characterConfig: config,
      });

    if (!drewSeatedNb3) {
      const breathBob = Math.sin(tSec * 2.4) * 0.6;
      const legSwingL = Math.sin(tSec * 2.8) * 1.3;
      const legSwingR = Math.sin(tSec * 2.8 + Math.PI) * 1.3;
      ctx.save();
      try {
        ctx.beginPath();
        ctx.rect(seatX - 24, seatY - 56, 48, 47);
        ctx.clip();
        drawWorldCharacter(ctx, seatX, seatY + 4 + breathBob, config, action.facing, false, timeMs, false);
      } finally {
        ctx.restore();
      }

      const pantsFill = config.pantsColor || '#334155';
      const shoeColor =
        config.species === 'fox' || config.species === 'panda'
          ? '#1e293b'
          : config.species === 'deer'
            ? '#451a03'
            : '#3f2718';
      const hipY = seatY - 9;
      const swL = Math.round(legSwingL);
      const swR = Math.round(legSwingR);

      rect(ctx, seatX - 6 + dir, hipY, 12, 3, '#21130d');
      rect(ctx, seatX - 5 + dir, hipY, 10, 2, pantsFill);
      const lx = seatX - 5 + dir * 2;
      const ly = hipY + 2 + swL;
      rect(ctx, lx, ly, 4, 5, '#21130d');
      rect(ctx, lx + 1, ly, 2, 2, pantsFill);
      rect(ctx, lx + (dir > 0 ? 1 : 0), ly + 2, 3, 2, shoeColor);
      const rx = seatX + 1 + dir * 2;
      const ry = hipY + 2 + swR;
      rect(ctx, rx, ry, 4, 5, '#21130d');
      rect(ctx, rx + 1, ry, 2, 2, pantsFill);
      rect(ctx, rx + (dir > 0 ? 1 : 0), ry + 2, 3, 2, shoeColor);
    }
    return;
  }

  // ---- 1B. DRINKING TEA / MILK / LATTE / COCOA / BOBA (`hold_item` bespoke mug pose!) ----
  if (action.kind === 'sip_tea') {
    const sipX = Math.round(action.x);
    const sipY = Math.round(action.y);
    const drewSip =
      canUseNb3Pose &&
      drawNb3ActionPose(ctx, playerNb3Id, 'hold_item', sipX, sipY + 1, {
        facing: action.facing,
        drawShadow: true,
        timeMs,
        characterConfig: config,
      });

    if (!drewSip) {
      drawWorldCharacter(ctx, sipX, sipY, config, action.facing, false, timeMs, false);
      const cupX = sipX + dir * 10;
      const cupY = sipY - 18;
      const cupFill = action.cupColor || '#f8fafc';
      rect(ctx, cupX - 3, cupY - 3, 6, 6, '#3d2210');
      rect(ctx, cupX - 2, cupY - 2, 4, 4, cupFill);
      rect(ctx, cupX - 2, cupY - 2, 4, 1, '#fbbf24');
      px(ctx, cupX + dir * 3, cupY - 1, '#3d2210');
    }
    return;
  }

  // ---- 2. HOT SPRING SOAK (Bare Natural Animal / Towel Human + Submerged Waist-Down + Towel + Yuzu!) ----
  if (action.kind === 'soak_bath') {
    const bob = Math.round(Math.sin(tSec * 2.1));
    const bx = Math.round(action.x);
    const by = Math.round(action.y);
    const onsenConfig: CharacterConfig = { ...config, outfitStyle: 'none' };
    const onsenSpriteId = resolvePlayerNb3SpriteId(onsenConfig);
    const onsenActionId = resolvePlayerNb3ActionId(onsenConfig);

    // Clip cleanly at chest waterline so NB3 swimwear sprite soaks naturally inside steaming spring!
    // Prefer true 8-frame `none` swimwear `sit_idle` animation when available!
    ctx.save();
    try {
      ctx.beginPath();
      ctx.rect(bx - 28, by - 54, 56, 45);
      ctx.clip();
      const drewOnsen8f =
        canUseNb3Pose &&
        hasReady8fAction(onsenActionId, 'sit_a', onsenConfig) &&
        drawNb3ActionPose(ctx, onsenActionId, 'sit_a', bx, by + 13 + bob, {
          facing: action.facing,
          drawShadow: false,
          timeMs,
          characterConfig: onsenConfig,
        });
      const drewFrontSoak =
        drewOnsen8f ||
        (canUseNb3Pose &&
          drawNb3Sprite(ctx, onsenSpriteId, bx, by + 13 + bob, {
            facing: action.facing,
            moving: false,
            timeMs,
            drawShadow: false,
            speaking: true, // keeps 3/4 front view facing viewer warmly in the bath!
            entityKey: `${playerNb3Id}_bath`,
            characterConfig: onsenConfig,
          }));
      if (!drewFrontSoak) {
        drawWorldCharacter(ctx, bx, by + 11 + bob, onsenConfig, action.facing, false, timeMs, false);
      }
    } finally {
      ctx.restore();
    }

    // Cute folded white spa towel balanced neatly atop the NB3 head!
    const towelY = Math.round(by - 35 + bob);
    rect(ctx, bx - 6, towelY - 3, 12, 4, '#64748b');
    rect(ctx, bx - 5, towelY - 2, 10, 3, '#f8fafc');
    rect(ctx, bx - 4, towelY - 2, 8, 1, '#ffffff');
    // Warm rosy spa blush
    ctx.fillStyle = 'rgba(251, 113, 133, 0.50)';
    ctx.fillRect(bx - 5, Math.round(by - 20 + bob), 3, 2);
    ctx.fillRect(bx + 3, Math.round(by - 20 + bob), 3, 2);

    // Shimmering hot-spring water ripples right across chest waterline!
    const ripW = 16 + Math.round(Math.sin(tSec * 3.2) * 2.5);
    ctx.fillStyle = 'rgba(186, 230, 253, 0.76)';
    ctx.fillRect(bx - ripW, by - 9, ripW * 2, 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillRect(bx - ripW + 4, by - 8, 8, 1);
    ctx.fillRect(bx + 3, by - 7, 7, 1);

    // Bobbing golden yuzu citrus floating beside the player!
    const yuzuX = bx + dir * 17;
    const yuzuY = by - 9 + Math.round(Math.sin(tSec * 2.8 + 1) * 1.5);
    rect(ctx, yuzuX - 2, yuzuY - 2, 5, 4, '#b45309');
    rect(ctx, yuzuX - 1, yuzuY - 1, 3, 2, '#facc15');
    px(ctx, yuzuX, yuzuY - 2, '#22c55e');
    return;
  }

  // ---- 3. WARMING HANDS BY FIREPLACE / CAMPFIRE (Single Crouch Pose + Gentle Breath Bob) ----
  if (action.kind === 'warm_hands') {
    const wx = Math.round(action.x);
    const wy = Math.round(action.y);
    drawLayeredAlphaGlow(ctx, wx + dir * 10, wy - 16, 22, 15, '251,146,60', 0.25, 3);
    const drewCrouch =
      canUseNb3Pose &&
      drawNb3ActionPose(ctx, playerNb3Id, 'crouch_interact', wx, wy, {
        facing: action.facing,
        timeMs,
        characterConfig: config,
      });
    if (!drewCrouch) {
      const sway = Math.floor(tSec * 2.2) % 2 === 1 ? -1 : 0;
      drawWorldCharacter(ctx, wx, wy + sway, config, action.facing, false, timeMs, false);
    }
    return;
  }

  // ---- 4. GROOVING TO MUSIC / VINYL (True 8-frame dance_loop when ready, else dedicated pose + hop) ----
  if (action.kind === 'dance_groove') {
    const is8fDance = canUseNb3Pose && hasReady8fAction(playerNb3Id, 'dance_b', config);
    const hop = is8fDance ? 0 : Math.floor(tSec * 3.2) % 2 === 0 ? -1 : 0;
    const drewDance =
      canUseNb3Pose &&
      drawNb3ActionPose(ctx, playerNb3Id, 'dance_b', action.x, action.y, {
        facing: action.facing,
        offsetY: hop,
        timeMs,
        breathe: false,
        characterConfig: config,
      });
    if (!drewDance) {
      drawWorldCharacter(ctx, action.x, action.y + hop, config, action.facing, false, timeMs, false);
    }
    return;
  }

  // ---- 5. TELESCOPE PEEK / READING / ADMIRING BOARD OR MURAL (Calm Standing Observation!) ----
  if (action.kind === 'telescope_peek') {
    const tx = Math.round(action.x);
    const ty = Math.round(action.y);
    drawLayeredAlphaGlow(ctx, tx, ty - 28, 18, 18, '125,211,252', 0.2, 2);
    const drewObserve =
      canUseNb3Pose &&
      drawNb3Sprite(ctx, playerOutfitNb3Id, tx + dir, ty, {
        facing: action.facing,
        moving: false,
        timeMs,
        drawShadow: true,
        entityKey: `${playerNb3Id}_observe`,
        characterConfig: config,
      });
    if (!drewObserve) {
      drawWorldCharacter(ctx, tx + dir, ty, config, action.facing, false, timeMs, false);
    }
    return;
  }

  // ---- 6. SINGLE-POSE INTERACTIVE ACTIONS (1-to-1 Semantic Pose + Gentle Breath Bob Only!) ----
  const dur = Math.max(0.45, (action.durationMs ?? 900) / 1000);
  const p = Math.min(1, elapsedSec / dur);

  // Each interaction locks cleanly to its ONE dedicated semantic pose (just like standing idle!)
  let actionPose: Nb3ActionPose = 'reach_high';
  let nudgeX = 0;

  if (action.kind === 'open_chest' || action.kind === 'pet_cuddle' || action.kind === 'splash_tide') {
    // Dedicated crouch pose only (kneeling to open chest, cuddle pet/farm critter, or splash tide pool)
    actionPose = 'crouch_interact';
  } else if (action.kind === 'coin_toss' || action.kind === 'emote_cheer') {
    // Dedicated joyful wish/cheer pose (plays true 8-frame cheer_joy jump!)
    actionPose = 'cheer_joy';
  } else if (
    action.kind === 'greet' ||
    action.kind === 'pull_lever' ||
    action.kind === 'bell_ring' ||
    action.kind === 'shake_tree' ||
    action.kind === 'skip_stone'
  ) {
    // Dedicated wave / greet / reach pose only!
    actionPose = 'reach_high';
    nudgeX = action.kind === 'shake_tree' ? Math.round(Math.sin(p * Math.PI * 4) * dir * 1) : 0;
  }

  const drewAction =
    canUseNb3Pose &&
    drawNb3ActionPose(ctx, playerNb3Id, actionPose, action.x + nudgeX, action.y, {
      facing: action.facing,
      timeMs,
      characterConfig: config,
    });

  if (!drewAction) {
    drawWorldCharacter(
      ctx,
      action.x + nudgeX,
      action.y,
      config,
      action.facing,
      false,
      timeMs,
      false
    );
  }
}
