import { rect, bevelRect } from './pixelRenderer';
import type { FurryWeaponDef, MinionEntity } from './furryWeapons';

// ============================================================================
// 1. 18 BESPOKE IMPACT BURST STYLES (Zero-Reskin On-Hit Visual Signatures!)
// ============================================================================

export type ImpactBurstStyle =
  | 'juiceSplash'
  | 'chalkPuff'
  | 'inkBlot'
  | 'mathMatrix'
  | 'chemFizz'
  | 'sonicBoom'
  | 'paperFold'
  | 'homeRun'
  | 'sizzleFry'
  | 'yoyoSnap'
  | 'paintSplatter'
  | 'staticArc'
  | 'petalWhirl'
  | 'confettiPop'
  | 'prismShatter'
  | 'clawRend'
  | 'voidImplode'
  | 'holyHalo';

export type MinionVisualSkin =
  | 'default'
  | 'chalkPiece'
  | 'eraserBuddy'
  | 'paperCrane'
  | 'paperJet'
  | 'compassBlade'
  | 'examSheet'
  | 'chemFlask'
  | 'musicNote'
  | 'atomDrone'
  | 'beeSwarm'
  | 'corgiPup'
  | 'bobaCup'
  | 'miniUFO'
  | 'clockGear'
  | 'fruitSprite'
  | 'rubberDuck';

export type WhipVisualStyle =
  | 'leather'
  | 'chalkLine'
  | 'tapeMeasure'
  | 'jumpRope'
  | 'vineThorns'
  | 'fireChain'
  | 'rainbowRibbon'
  | 'rubberBand'
  | 'laserTether'
  | 'musicStaff';

export interface WeaponImpactBurst {
  x: number;
  y: number;
  style: ImpactBurstStyle;
  colorOuter: string;
  colorCore: string;
  angle: number;
  life: number;
  maxLife: number;
  scale?: number;
}

const PAINT_COLORS = ['#ef4444', '#facc15', '#38bdf8', '#4ade80', '#e879f9', '#fb923c'] as const;

/**
 * Renders an unmistakable, non-reskin hit-impact visual signature right where a weapon strikes!
 * Pure 60 FPS pixel-art Canvas primitives (no shadowBlur).
 */
export function drawWeaponImpactBurst(
  ctx: CanvasRenderingContext2D,
  fx: WeaponImpactBurst,
  now: number
): void {
  if (
    !Number.isFinite(fx.x) ||
    !Number.isFinite(fx.y) ||
    !Number.isFinite(fx.angle) ||
    !Number.isFinite(fx.life)
  ) {
    return;
  }
  const safeNow = Number.isFinite(now) ? Math.max(0, now) : 0;
  const safeMaxLife = Math.max(1, Number.isFinite(fx.maxLife) ? fx.maxLife : 1);
  const ratio = Math.max(0, Math.min(1, fx.life / safeMaxLife));
  if (ratio <= 0.01) return;
  const progress = 1 - ratio;
  const sc = typeof fx.scale === 'number' && Number.isFinite(fx.scale) && fx.scale > 0 ? fx.scale : 1;
  const c1 = fx.colorOuter;
  const c2 = fx.colorCore;

  ctx.save();
  try {
  ctx.translate(Math.round(fx.x), Math.round(fx.y));
  ctx.globalAlpha = Math.min(1, ratio * 1.25);

  switch (fx.style) {
    case 'juiceSplash': {
      // Bursting fruit juice droplets + flying seeds + curved rind splash arcs!
      const r = (10 + progress * 22) * sc;
      for (let i = 0; i < 6; i++) {
        const a = fx.angle + (i * Math.PI) / 3 + progress * 0.25;
        const dx = Math.cos(a) * r;
        const dy = Math.sin(a) * r;
        ctx.fillStyle = i % 2 === 0 ? c1 : c2;
        ctx.beginPath();
        ctx.arc(dx, dy, Math.max(1.8, (3.8 - progress * 2) * sc), 0, Math.PI * 2);
        ctx.fill();
        // Little black teardrop fruit seed
        rect(ctx, dx * 0.65 - 1, dy * 0.65 - 1, 2, 2.5, '#0f172a');
      }
      ctx.strokeStyle = c1;
      ctx.lineWidth = 2.2 * ratio;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.5, r * 0.72), fx.angle - 1.1, fx.angle + 1.1);
      ctx.stroke();
      break;
    }

    case 'chalkPuff': {
      // Classroom chalk powder cloud bursting outward + chalk tick marks!
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5 + fx.angle;
        const dist = (6 + progress * 18) * sc;
        const pr = (5 + progress * 5) * sc * ratio;
        ctx.fillStyle = i % 2 === 0 ? '#f8fafc' : c2;
        ctx.globalAlpha = ratio * 0.75;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * dist, Math.sin(a) * dist, Math.max(2, pr), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = ratio;
      // Crisp white blackboard check/cross chalk glint
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2 * sc;
      ctx.beginPath();
      ctx.moveTo(-7 * sc, 0);
      ctx.lineTo(-2 * sc, 5 * sc);
      ctx.lineTo(8 * sc, -6 * sc);
      ctx.stroke();
      break;
    }

    case 'inkBlot': {
      // Dramatic calligraphy ink blot ring + radial droplets!
      const r = (7 + progress * 16) * sc;
      ctx.fillStyle = c1;
      ctx.globalAlpha = ratio * 0.85;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.5, r * 0.55), 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 7; i++) {
        const a = fx.angle + (i * Math.PI * 2) / 7;
        const d = r * (0.75 + (i % 3) * 0.25);
        rect(ctx, Math.cos(a) * d - 2, Math.sin(a) * d - 2, 4 * sc, 3 * sc, i % 2 === 0 ? c1 : '#0f172a');
      }
      ctx.strokeStyle = c2;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.5, r * 0.9), 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'mathMatrix': {
      // Glowing neon math coordinate axes + rotating pixel Pi/Sigma!
      const r = (12 + progress * 18) * sc;
      ctx.strokeStyle = c1;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-r, 0);
      ctx.lineTo(r, 0);
      ctx.moveTo(0, -r);
      ctx.lineTo(0, r);
      ctx.stroke();
      // Axis tick marks
      for (let t = -r * 0.6; t <= r * 0.6; t += r * 0.3) {
        rect(ctx, t - 0.5, -2.5, 1, 5, c2);
        rect(ctx, -2.5, t - 0.5, 5, 1, c2);
      }
      // Corner bracket
      const bx = Math.round(-r * 0.55);
      const bs = Math.max(4, Math.round(r * 1.1));
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx, bx, bs, 2);
      ctx.fillRect(bx, bx + bs - 2, bs, 2);
      ctx.fillRect(bx, bx + 2, 2, Math.max(0, bs - 4));
      ctx.fillRect(bx + bs - 2, bx + 2, 2, Math.max(0, bs - 4));
      break;
    }

    case 'chemFizz': {
      // Bubbling Erlenmeyer chemical reaction rings + rising fizz bubbles!
      const r = (8 + progress * 20) * sc;
      ctx.strokeStyle = c1;
      ctx.lineWidth = 2.2 * ratio;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.5, r), 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + progress * 0.8;
        const bx = Math.cos(a) * r * 0.78;
        const by = Math.sin(a) * r * 0.78 - progress * 8;
        const br = (2.5 + (i % 3)) * sc * ratio;
        ctx.strokeStyle = i % 2 === 0 ? c2 : '#ffffff';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(bx, by, Math.max(1.5, br), 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }

    case 'sonicBoom': {
      // Triple concentric acoustic pressure wave rings!
      for (let ring = 0; ring < 3; ring++) {
        const rr = (6 + progress * 26 - ring * 5.5) * sc;
        if (rr <= 2) continue;
        ctx.strokeStyle = ring === 0 ? '#ffffff' : ring === 1 ? c2 : c1;
        ctx.lineWidth = (2.6 - ring * 0.6) * ratio;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(0.5, rr), 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }

    case 'paperFold': {
      // Tumbling folded origami triangles & paper creases bursting out!
      const r = (8 + progress * 22) * sc;
      for (let i = 0; i < 5; i++) {
        const a = fx.angle + (i * Math.PI * 2) / 5 + progress * 0.9;
        ctx.save();
        try {
          ctx.translate(Math.cos(a) * r, Math.sin(a) * r);
          ctx.rotate(a + progress * 4);
          ctx.fillStyle = i % 2 === 0 ? '#f8fafc' : c2;
          ctx.beginPath();
          ctx.moveTo(5 * sc, 0);
          ctx.lineTo(-4 * sc, -3.5 * sc);
          ctx.lineTo(-3 * sc, 3.5 * sc);
          ctx.closePath();
          ctx.fill();
        } finally {
          ctx.restore();
        }
      }
      break;
    }

    case 'homeRun': {
      // Comic-book golden starburst spikes + spinning impact stars!
      const outerR = (14 + progress * 20) * sc;
      const innerR = outerR * 0.44;
      ctx.fillStyle = c2;
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = fx.angle + (i * Math.PI) / 6;
        const rad = i % 2 === 0 ? outerR : innerR;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = c1;
      ctx.lineWidth = 2;
      ctx.stroke();
      rect(ctx, -3 * sc, -3 * sc, 6 * sc, 6 * sc, '#ffffff');
      break;
    }

    case 'sizzleFry': {
      // Sizzling golden pan oil sparks + rising pixel steam curls!
      const r = (9 + progress * 18) * sc;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + safeNow * 0.005;
        const sx = Math.cos(a) * r;
        const sy = Math.sin(a) * r - progress * 6;
        rect(ctx, sx - 2, sy - 2, 4, 4, i % 2 === 0 ? '#fef08a' : c1);
      }
      // Rising steam S-curves
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.8 * ratio;
      for (const ox of [-5, 5]) {
        ctx.beginPath();
        ctx.moveTo(ox * sc, 4 * sc - progress * 14);
        ctx.quadraticCurveTo((ox + 4) * sc, -3 * sc - progress * 14, ox * sc, -10 * sc - progress * 14);
        ctx.stroke();
      }
      break;
    }

    case 'yoyoSnap': {
      // Taut diamond string tension flash + spinning bearing sparks!
      const r = (12 + progress * 18) * sc;
      ctx.rotate(fx.angle + progress * 1.4);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2 * ratio;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r, 0);
      ctx.closePath();
      ctx.stroke();
      ctx.strokeStyle = c1;
      ctx.lineWidth = 2.6 * ratio;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.5, r * 0.52), 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'paintSplatter': {
      // Multi-color vivid art paint globs splashing radially!
      const r = (8 + progress * 22) * sc;
      for (let i = 0; i < PAINT_COLORS.length; i++) {
        const a = fx.angle + (i * Math.PI * 2) / PAINT_COLORS.length;
        const d = r * (0.65 + (i % 2) * 0.35);
        ctx.fillStyle = PAINT_COLORS[i];
        ctx.beginPath();
        ctx.arc(Math.cos(a) * d, Math.sin(a) * d, Math.max(2, (4.2 - progress * 1.8) * sc), 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'staticArc': {
      // 4 jagged branching high-voltage lightning bolts!
      const r = (12 + progress * 18) * sc;
      for (let b = 0; b < 4; b++) {
        const a = fx.angle + (b * Math.PI) / 2 + Math.sin(safeNow * 0.04 + b) * 0.3;
        const mx = Math.cos(a) * r * 0.55 + Math.cos(a + 1.57) * 5 * (b % 2 === 0 ? 1 : -1);
        const my = Math.sin(a) * r * 0.55 + Math.sin(a + 1.57) * 5 * (b % 2 === 0 ? 1 : -1);
        ctx.strokeStyle = c1;
        ctx.lineWidth = 3 * ratio;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(mx, my);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.3 * ratio;
        ctx.stroke();
      }
      break;
    }

    case 'petalWhirl': {
      // Swirling blossom petals in a spinning floral ring!
      const r = (9 + progress * 20) * sc;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + progress * 2.4;
        ctx.save();
        try {
          ctx.translate(Math.cos(a) * r, Math.sin(a) * r);
          ctx.rotate(a + Math.PI * 0.4);
          ctx.fillStyle = i % 2 === 0 ? c1 : c2;
          ctx.beginPath();
          ctx.ellipse(0, 0, Math.max(0.5, 4.5 * sc), Math.max(0.5, 2.2 * sc), 0, 0, Math.PI * 2);
          ctx.fill();
        } finally {
          ctx.restore();
        }
      }
      break;
    }

    case 'confettiPop': {
      // Festive colorful party streamers & pixel confetti!
      const r = (8 + progress * 24) * sc;
      for (let i = 0; i < 8; i++) {
        const a = fx.angle + (i * Math.PI) / 4 + progress * 0.4;
        ctx.save();
        try {
          ctx.translate(Math.cos(a) * r, Math.sin(a) * r + progress * 5);
          ctx.rotate(a + progress * 5);
          rect(ctx, -3 * sc, -1.5 * sc, 6 * sc, 3 * sc, PAINT_COLORS[i % PAINT_COLORS.length]);
        } finally {
          ctx.restore();
        }
      }
      break;
    }

    case 'prismShatter': {
      // Sharp faceted diamond crystal shards fracturing outward!
      const r = (10 + progress * 22) * sc;
      for (let i = 0; i < 6; i++) {
        const a = fx.angle + (i * Math.PI) / 3;
        ctx.save();
        try {
          ctx.translate(Math.cos(a) * r, Math.sin(a) * r);
          ctx.rotate(a);
          ctx.fillStyle = i % 2 === 0 ? c1 : c2;
          ctx.beginPath();
          ctx.moveTo(6 * sc, 0);
          ctx.lineTo(0, -3 * sc);
          ctx.lineTo(-4 * sc, 0);
          ctx.lineTo(0, 3 * sc);
          ctx.closePath();
          ctx.fill();
        } finally {
          ctx.restore();
        }
      }
      break;
    }

    case 'clawRend': {
      // 3 fierce diagonal parallel furry claw gouges!
      ctx.rotate(fx.angle);
      const len = (14 + progress * 14) * sc;
      for (const oy of [-7, 0, 7]) {
        const l = oy === 0 ? len * 1.15 : len * 0.85;
        ctx.strokeStyle = c1;
        ctx.lineWidth = (3.4 - Math.abs(oy) * 0.14) * ratio;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-l * 0.5, oy * sc);
        ctx.lineTo(l * 0.5, oy * sc);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2 * ratio;
        ctx.stroke();
      }
      break;
    }

    case 'voidImplode': {
      // Contracting dark event horizon + bright accretion sparks!
      const r = Math.max(3, (22 - progress * 16) * sc);
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.5, r * 0.55), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = c1;
      ctx.lineWidth = 2.6 * ratio;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.5, r), 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = c2;
      ctx.lineWidth = 1.3 * ratio;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.5, r * 1.32), progress * 3, progress * 3 + Math.PI * 1.2);
      ctx.stroke();
      break;
    }

    case 'holyHalo': {
      // Celestial golden cross-flare + radiant ring!
      const r = (12 + progress * 18) * sc;
      ctx.strokeStyle = c1;
      ctx.lineWidth = 2.2 * ratio;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.5, r * 0.78), 0, Math.PI * 2);
      ctx.stroke();
      // 4-point radiant cross flare
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.15);
      ctx.lineTo(3 * sc, -3 * sc);
      ctx.lineTo(r * 1.15, 0);
      ctx.lineTo(3 * sc, 3 * sc);
      ctx.lineTo(0, r * 1.15);
      ctx.lineTo(-3 * sc, 3 * sc);
      ctx.lineTo(-r * 1.15, 0);
      ctx.lineTo(-3 * sc, -3 * sc);
      ctx.closePath();
      ctx.fill();
      break;
    }
  }
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// 2. 16 BESPOKE SUMMONED MINION PIXEL SKINS (No Recolored Finch/Slime Clones!)
// ============================================================================

export function drawBespokeMinionSkin(
  ctx: CanvasRenderingContext2D,
  skin: MinionVisualSkin,
  m: MinionEntity,
  now: number
): boolean {
  if (skin === 'default') return false;

  const cA = m.colorA || '#f8fafc';
  const cB = m.colorB || '#38bdf8';
  const hover = Math.sin(now / 150 + m.hueOffset * 5) * 2.5;
  const cx = Math.round(m.x);
  const cy = Math.round(m.y + hover);

  ctx.save();
  try {
  ctx.translate(cx, cy);

  switch (skin) {
    case 'chalkPiece': {
      // Spinning flying classroom chalk stick with chalk powder aura & speed glint!
      ctx.rotate(m.angle + now * 0.014);
      ctx.fillStyle = cB;
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      bevelRect(ctx, -9, -3.5, 18, 7, cA, '#334155');
      rect(ctx, -7, -2.5, 14, 2, '#ffffff');
      rect(ctx, -8, 1.5, 16, 1.5, cB);
      // Powdery tip & wake dots
      rect(ctx, 8, -1.5, 3, 3, '#ffffff');
      rect(ctx, -12, -2, 2, 2, '#f8fafc');
      rect(ctx, -14, 1, 2, 2, cB);
      break;
    }

    case 'eraserBuddy': {
      // Cute 2B blue-and-red rubber eraser with googly pixel eyes!
      const tilt = Math.sin(now / 110 + m.hueOffset * 4) * 0.16;
      ctx.rotate(tilt);
      bevelRect(ctx, -9, -6, 18, 12, '#f8fafc', '#0f172a');
      rect(ctx, -8, -5, 6, 10, '#ef4444');
      rect(ctx, 2, -5, 6, 10, '#3b82f6');
      rect(ctx, -2, -5, 4, 10, cB);
      // Cute eyes!
      rect(ctx, -4, -2, 2, 3, '#0f172a');
      rect(ctx, 2, -2, 2, 3, '#0f172a');
      rect(ctx, -4, -2, 1, 1, '#ffffff');
      rect(ctx, 2, -2, 1, 1, '#ffffff');
      break;
    }

    case 'paperCrane': {
      // Flapping folded origami paper crane!
      const flap = Math.sin(now / 75 + m.hueOffset * 6) * 5;
      if (Math.cos(m.angle) < 0) ctx.scale(-1, 1);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(11, -2);
      ctx.lineTo(3, 4);
      ctx.lineTo(-10, -4);
      ctx.lineTo(-3, 5);
      ctx.closePath();
      ctx.fill();
      // Body & head
      ctx.fillStyle = cA;
      ctx.beginPath();
      ctx.moveTo(10, -2);
      ctx.lineTo(3, 3);
      ctx.lineTo(-9, -3);
      ctx.lineTo(-2, 4);
      ctx.closePath();
      ctx.fill();
      // Flapping origami wing
      ctx.fillStyle = cB;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(4, 0);
      ctx.lineTo(-1, -10 + flap);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'paperJet': {
      // Squadron folded paper fighter jet darting toward enemies!
      ctx.rotate(m.angle);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(13, 0);
      ctx.lineTo(-10, -8);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-10, 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(-8, -6);
      ctx.lineTo(-5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = cA;
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-8, 6);
      ctx.closePath();
      ctx.fill();
      // Wing stripe & afterburner spark
      rect(ctx, -4, -1, 7, 2, cB);
      rect(ctx, -11, -1, 3, 2, '#facc15');
      break;
    }

    case 'compassBlade': {
      // Whirling steel drafting compass & set-square blade!
      ctx.rotate(m.angle + now * 0.016);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(-9, -7);
      ctx.moveTo(11, 0);
      ctx.lineTo(-9, 7);
      ctx.stroke();
      ctx.strokeStyle = cA;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      bevelRect(ctx, 5, -3, 6, 6, cB, '#0f172a');
      rect(ctx, 11, -1, 4, 2, '#ffffff');
      break;
    }

    case 'examSheet': {
      // Floating glowing 100-score exam paper minion!
      const sway = Math.sin(now / 130 + m.hueOffset * 5) * 0.14;
      ctx.rotate(sway);
      bevelRect(ctx, -8, -10, 16, 20, '#f8fafc', '#1e293b');
      rect(ctx, -6, -7, 8, 1.5, '#64748b');
      rect(ctx, -6, -4, 10, 1.5, '#94a3b8');
      rect(ctx, -6, -1, 7, 1.5, '#94a3b8');
      // Bright red "100" stamp!
      rect(ctx, -5, 2, 2, 5, '#ef4444');
      rect(ctx, -1, 2, 3, 5, '#ef4444');
      rect(ctx, 0, 3, 1, 3, '#f8fafc');
      rect(ctx, 3, 2, 3, 5, '#ef4444');
      rect(ctx, 4, 3, 1, 3, '#f8fafc');
      break;
    }

    case 'chemFlask': {
      // Hovering bubbling Erlenmeyer potion buddy with cute eyes!
      rect(ctx, -2, -11, 4, 3, '#b45309');
      rect(ctx, -3, -8, 6, 4, '#e2e8f0');
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(-4, -4);
      ctx.lineTo(4, -4);
      ctx.lineTo(10, 8);
      ctx.lineTo(-10, 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(-3, -3);
      ctx.lineTo(3, -3);
      ctx.lineTo(8, 7);
      ctx.lineTo(-8, 7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = cA;
      ctx.beginPath();
      ctx.moveTo(-5, 1);
      ctx.lineTo(5, 1);
      ctx.lineTo(8, 7);
      ctx.lineTo(-8, 7);
      ctx.closePath();
      ctx.fill();
      // Cute eyes + fizz bubble
      rect(ctx, -3, 2, 2, 2, '#0f172a');
      rect(ctx, 2, 2, 2, 2, '#0f172a');
      rect(ctx, 0, -2 + Math.round(Math.sin(now / 90) * 2), 2, 2, cB);
      break;
    }

    case 'musicNote': {
      // Bouncing golden/neon beamed eighth-note minion!
      const bounce = Math.sin(now / 100 + m.hueOffset * 4) * 0.18;
      ctx.rotate(bounce);
      ctx.fillStyle = cA;
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      bevelRect(ctx, -9, 2, 7, 5, cA, '#0f172a');
      bevelRect(ctx, 2, 0, 7, 5, cA, '#0f172a');
      rect(ctx, -4, -9, 2.5, 12, cA);
      rect(ctx, 7, -11, 2.5, 12, cA);
      rect(ctx, -4, -11, 13.5, 3.5, cB);
      rect(ctx, -3, -10, 11, 1.5, '#ffffff');
      break;
    }

    case 'atomDrone': {
      // Miniature Bohr atom physics drone with orbiting glowing electrons!
      ctx.strokeStyle = cA;
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 3; i++) {
        ctx.save();
        try {
          ctx.rotate((i * Math.PI) / 3 + now * 0.002);
          ctx.beginPath();
          ctx.ellipse(0, 0, 11, 4.5, 0, 0, Math.PI * 2);
          ctx.stroke();
          const ea = now * 0.009 + i * 2.1;
          rect(ctx, Math.cos(ea) * 11 - 1.5, Math.sin(ea) * 4.5 - 1.5, 3, 3, '#ffffff');
        } finally {
          ctx.restore();
        }
      }
      bevelRect(ctx, -4, -4, 8, 8, cB, '#0f172a');
      rect(ctx, -2, -2, 4, 4, '#ffffff');
      break;
    }

    case 'beeSwarm': {
      // Fuzzy striped honeybee with rapid translucent pixel wings!
      if (Math.cos(m.angle) < 0) ctx.scale(-1, 1);
      const wingUp = Math.floor(now / 45) % 2 === 0;
      ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
      ctx.fillRect(-3, wingUp ? -10 : -7, 7, 5);
      bevelRect(ctx, -7, -4, 14, 9, '#facc15', '#0f172a');
      rect(ctx, -3, -4, 2.5, 9, '#0f172a');
      rect(ctx, 2, -4, 2.5, 9, '#0f172a');
      rect(ctx, 5, -2, 2, 2, '#0f172a');
      rect(ctx, -9, 0, 3, 2, '#0f172a');
      break;
    }

    case 'corgiPup': {
      // Fluffy pixel corgi/shiba pup with pointy ears & wagging tail!
      if (Math.cos(m.angle) < 0) ctx.scale(-1, 1);
      const wag = Math.round(Math.sin(now / 70) * 2);
      // Wagging nub tail
      rect(ctx, -10, -2 + wag, 4, 3, '#ffffff');
      // Body & white belly
      bevelRect(ctx, -7, -3, 14, 9, cA, '#0f172a');
      rect(ctx, -5, 2, 10, 3, '#ffffff');
      // Fluffy head + pointy ears
      bevelRect(ctx, 2, -8, 9, 8, cA, '#0f172a');
      rect(ctx, 3, -11, 3, 4, cA);
      rect(ctx, 8, -11, 3, 4, cA);
      rect(ctx, 4, -10, 1.5, 2, '#fda4af');
      rect(ctx, 9, -10, 1.5, 2, '#fda4af');
      // Scarf & eyes
      rect(ctx, 1, -1, 8, 2.5, cB);
      rect(ctx, 6, -5, 2, 2, '#0f172a');
      rect(ctx, 10, -4, 2, 1.5, '#0f172a');
      break;
    }

    case 'bobaCup': {
      // Hovering milk-tea cup with wide straw & dark tapioca pearls!
      rect(ctx, 1, -12, 3, 6, cB);
      bevelRect(ctx, -7, -6, 14, 14, cA, '#0f172a');
      rect(ctx, -8, -7, 16, 3, '#f8fafc');
      // Tapioca pearls at bottom
      rect(ctx, -5, 4, 2.5, 2.5, '#1c1917');
      rect(ctx, -1, 5, 2.5, 2.5, '#1c1917');
      rect(ctx, 3, 4, 2.5, 2.5, '#1c1917');
      // Cute smile eyes
      rect(ctx, -3, -2, 2, 2, '#0f172a');
      rect(ctx, 2, -2, 2, 2, '#0f172a');
      break;
    }

    case 'miniUFO': {
      // Glowing miniature pixel flying saucer with pulsing beam!
      ctx.fillStyle = cB;
      ctx.globalAlpha = 0.25 + 0.15 * Math.sin(now / 90);
      ctx.beginPath();
      ctx.moveTo(-4, 4);
      ctx.lineTo(4, 4);
      ctx.lineTo(9, 14);
      ctx.lineTo(-9, 14);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      // Glass dome
      bevelRect(ctx, -5, -7, 10, 6, cB, '#0f172a');
      rect(ctx, -3, -5, 3, 2, '#ffffff');
      // Saucer rim + blinking lights
      bevelRect(ctx, -11, -2, 22, 6, cA, '#0f172a');
      const blink = Math.floor(now / 120) % 3;
      rect(ctx, -7, 0, 2.5, 2, blink === 0 ? '#facc15' : '#ffffff');
      rect(ctx, -1, 0, 2.5, 2, blink === 1 ? '#facc15' : '#ffffff');
      rect(ctx, 5, 0, 2.5, 2, blink === 2 ? '#facc15' : '#ffffff');
      break;
    }

    case 'clockGear': {
      // Whirring brass clockwork gear sentinel with glowing core!
      ctx.rotate(now * 0.008);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = cA;
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        rect(ctx, Math.cos(a) * 9 - 1.5, Math.sin(a) * 9 - 1.5, 3, 3, cA);
      }
      bevelRect(ctx, -4, -4, 8, 8, cB, '#0f172a');
      rect(ctx, -2, -2, 4, 4, '#ffffff');
      break;
    }

    case 'fruitSprite': {
      // Bouncy pixel fruit spirit with leafy crown & cute eyes!
      rect(ctx, -2, -10, 4, 4, '#4ade80');
      rect(ctx, -5, -9, 3, 2, '#22c55e');
      rect(ctx, 2, -9, 3, 2, '#22c55e');
      bevelRect(ctx, -7, -6, 14, 13, cA, '#0f172a');
      rect(ctx, -5, -4, 4, 3, cB);
      rect(ctx, -3, 0, 2, 2, '#0f172a');
      rect(ctx, 2, 0, 2, 2, '#0f172a');
      rect(ctx, -1, 3, 3, 1.5, '#0f172a');
      break;
    }

    case 'rubberDuck': {
      // Squeaky yellow rubber ducky minion!
      if (Math.cos(m.angle) < 0) ctx.scale(-1, 1);
      bevelRect(ctx, -8, -1, 14, 8, '#facc15', '#0f172a');
      bevelRect(ctx, 0, -8, 8, 8, '#facc15', '#0f172a');
      rect(ctx, 7, -5, 4, 3, '#f97316');
      rect(ctx, 4, -6, 2, 2, '#0f172a');
      rect(ctx, -4, 1, 6, 3, '#fef08a');
      break;
    }
  }
  } finally {
    ctx.restore();
  }
  return true;
}

// ============================================================================
// 3. YO-YO STRING TETHER & BESPOKE WHIP CORD RENDERER
// ============================================================================

export function drawYoyoTether(
  ctx: CanvasRenderingContext2D,
  handX: number,
  handY: number,
  orbX: number,
  orbY: number,
  colorCore: string,
  colorOuter: string,
  now: number
): void {
  ctx.save();
  try {
    const midX = (handX + orbX) * 0.5;
    const midY = (handY + orbY) * 0.5 + Math.sin(now * 0.025) * 3;
    // Subtle glow underlay
    ctx.strokeStyle = colorOuter;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    ctx.quadraticCurveTo(midX, midY, orbX, orbY);
    ctx.stroke();
    // Crisp taut pixel cord
    ctx.strokeStyle = colorCore || '#ffffff';
    ctx.globalAlpha = 0.92;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    ctx.quadraticCurveTo(midX, midY, orbX, orbY);
    ctx.stroke();
  } finally {
    ctx.restore();
  }
}

/**
 * Draws an extra bespoke visual ornament overlay along a whip curve (tape ticks, chalk dashes,
 * jump-rope beads, music notes, vine thorns, glowing laser nodes, etc.) so every whip looks distinct!
 */
export function drawWhipStyleOrnament(
  ctx: CanvasRenderingContext2D,
  style: WhipVisualStyle,
  pts: Array<{ x: number; y: number }>,
  colorOuter: string,
  colorCore: string,
  alpha: number,
  now: number
): void {
  if (pts.length < 3 || style === 'leather') return;
  ctx.save();
  try {
  ctx.globalAlpha = alpha;

  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const prev = pts[i - 1];
    const ang = Math.atan2(p.y - prev.y, p.x - prev.x);

    if (style === 'tapeMeasure') {
      // Yellow ruler tick marks perpendicular to whip cord
      ctx.save();
      try {
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        rect(ctx, -3, -3, 6, 6, '#facc15');
        rect(ctx, -1, -3, 1.5, i % 2 === 0 ? 4 : 2.5, '#0f172a');
      } finally {
        ctx.restore();
      }
    } else if (style === 'chalkLine') {
      // Powdery white chalk puffs along the snap!
      ctx.fillStyle = i % 2 === 0 ? '#ffffff' : colorCore;
      ctx.beginPath();
      ctx.arc(p.x, p.y, i % 2 === 0 ? 4.2 : 2.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (style === 'jumpRope') {
      // Colorful plastic jump-rope beads!
      const col = PAINT_COLORS[i % PAINT_COLORS.length];
      bevelRect(ctx, p.x - 3, p.y - 3, 6, 6, col, '#0f172a');
    } else if (style === 'vineThorns') {
      // Sharp emerald thorns & tiny leaves sprouting along the lash!
      const side = i % 2 === 0 ? 1 : -1;
      const nx = Math.cos(ang + Math.PI * 0.5) * side * 5;
      const ny = Math.sin(ang + Math.PI * 0.5) * side * 5;
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + nx, p.y + ny);
      ctx.lineTo(p.x + Math.cos(ang) * 4, p.y + Math.sin(ang) * 4);
      ctx.closePath();
      ctx.fill();
    } else if (style === 'fireChain') {
      // Glowing molten chain links with sparks!
      const lx = Math.round(p.x - 4);
      const ly = Math.round(p.y - 3);
      ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#fb923c';
      ctx.fillRect(lx, ly, 8, 2);
      ctx.fillRect(lx, ly + 4, 8, 2);
      ctx.fillRect(lx, ly + 2, 2, 2);
      ctx.fillRect(lx + 6, ly + 2, 2, 2);
    } else if (style === 'rainbowRibbon') {
      const col = PAINT_COLORS[(i + Math.floor(now / 60)) % PAINT_COLORS.length];
      rect(ctx, p.x - 3.5, p.y - 3.5, 7, 7, col);
      rect(ctx, p.x - 1.5, p.y - 1.5, 3, 3, '#ffffff');
    } else if (style === 'rubberBand') {
      // Stretched knotted yellow/pink rubber-band loops!
      ctx.strokeStyle = i % 2 === 0 ? '#facc15' : '#f472b6';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 4.5, 2.2, ang, 0, Math.PI * 2);
      ctx.stroke();
    } else if (style === 'laserTether') {
      // High-tech energy conduit nodes
      rect(ctx, p.x - 2.5, p.y - 2.5, 5, 5, '#ffffff');
      rect(ctx, p.x - 1, p.y - 1, 2, 2, colorOuter);
    } else if (style === 'musicStaff') {
      // Dancing pixel eighth-notes along the melody whip!
      if (i % 2 === 0) {
        rect(ctx, p.x - 2.5, p.y - 2, 4, 3, colorCore);
        rect(ctx, p.x + 0.5, p.y - 7, 1.5, 6, colorOuter);
        rect(ctx, p.x + 1, p.y - 7, 4, 2, '#ffffff');
      }
    }
  }
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// 4. INTELLIGENT PER-WEAPON DETAIL RESOLVERS (Pairs with Explicit Profiles!)
// ============================================================================

function buildWeaponMatchText(weapon: FurryWeaponDef): string {
  const splitId = weapon.id.replace(/([a-z0-9])([A-Z])/g, '$1 $2');
  return `${splitId} ${weapon.name} ${weapon.enName}`.toLowerCase();
}

export function resolveWeaponImpactStyle(
  weapon: FurryWeaponDef,
  explicit?: ImpactBurstStyle
): ImpactBurstStyle {
  if (explicit) return explicit;
  const txt = buildWeaponMatchText(weapon);

  if (/chalk|粉笔|黑板/.test(txt)) return 'chalkPuff';
  if (/math|calc|\bpi\b|matrix|\bgeo\b|微积分|几何|公式|数学|三角|方程|圆规|直尺|尺/.test(txt)) return 'mathMatrix';
  if (/chem|flask|acid|lab|化学|烧瓶|试剂|试管|滴管|炼金/.test(txt)) return 'chemFizz';
  if (/ink|pen|callig|poem|liter|墨|钢笔|毛笔|语文|诗词|作文|字典|书|试卷|考卷|英语/.test(txt)) return 'inkBlot';
  if (/paper|origami|plane|card|纸|折纸|卡片|牌/.test(txt)) return 'paperFold';
  if (/yoyo|悠悠/.test(txt)) return 'yoyoSnap';
  if (/paint|brush|palette|\bart\b|crayon|画|颜料|调色|美术|彩笔|蜡笔/.test(txt)) return 'paintSplatter';
  if (/trumpet|\bhorn\b|music|flute|guitar|bell|\bdrum\b|whistle|megaphone|sonic|喇叭|号|音|笛|吉他|哨|铃|鼓|歌/.test(txt)) return 'sonicBoom';
  if (
    weapon.weaponShape === 'bat' ||
    weapon.weaponShape === 'racket' ||
    (/\bbat\b/.test(txt) && !/血蝠|夜蝠|蝙蝠|blood\s*bat|vampire|crimson\s*bat|night\s*bat/.test(txt)) ||
    /baseball|basketball|volleyball|dodgeball|soccer|rugby|billiard|tennis|badminton|bowling|racket|ping[\s-]*pong|homerun|home[\s-]*run|slugger|grand[\s-]*slam|eight[\s-]*ball|8-ball|nine[\s-]*ball|棒球|球棒|球棍|全垒|满贯|篮球|足球|排球|橄榄球|榄球|躲避球|乒乓|台球|网球|羽毛球|羽球|保龄|球拍/.test(txt)
  ) {
    return 'homeRun';
  }
  if (/\bpan\b|wok|chili|pizza|\bfry\b|bbq|kitchen|锅|平底|辣椒|披萨|烤|厨|灶/.test(txt)) return 'sizzleFry';
  if (/melon|banana|\bapple\b|pineapple|berry|orange|lemon|mango|grape|peach|fruit|carrot|boba|\btea(?:pot)?\b|donut|candy|西瓜|香蕉|苹果|草莓|橘|柠檬|芒果|葡萄|桃|果|胡萝卜|奶茶|波霸|甜甜圈|糖/.test(txt)) return 'juiceSplash';
  if (/thunder|volt|spark|lightning|static|magnet|rail|plasma|cyber|雷|电|磁|离子|激光/.test(txt)) return 'staticArc';
  if (/万花筒|kaleido|prism|rainbow|棱镜|彩虹/.test(txt)) return 'prismShatter';
  if (/sakura|petal|flower|rose|bloom|leaf|bamboo|樱|花|瓣|叶|竹/.test(txt)) return 'petalWhirl';
  if (/confetti|party|balloon|toy|dice|firework|礼花|派对|气球|玩具|骰|烟花/.test(txt)) return 'confettiPop';
  if (/crystal|diamond|ice|frost|snow|glass|晶|钻|冰|霜|雪/.test(txt)) return 'prismShatter';
  if (/void|black\s*hole|abyss|eclipse|shadow|gravity|黑洞|虚空|深渊|影|引力/.test(txt)) return 'voidImplode';
  if (/holy|star|solar|angel|zenith|crown|celestial|圣|星|太阳|光|苍穹|王冠/.test(txt)) return 'holyHalo';
  return 'clawRend';
}

export function resolveMinionSkin(
  weapon: FurryWeaponDef,
  explicit?: MinionVisualSkin
): MinionVisualSkin {
  if (explicit && explicit !== 'default') return explicit;
  const txt = buildWeaponMatchText(weapon);

  if (/chalk|粉笔/.test(txt)) return 'chalkPiece';
  if (/eraser|橡皮|板擦/.test(txt)) return 'eraserBuddy';
  if (/crane|千纸鹤|纸鹤/.test(txt)) return 'paperCrane';
  if (/plane|\bjet\b|纸飞机/.test(txt)) return 'paperJet';
  if (/compass|ruler|triangle|圆规|尺|三角/.test(txt)) return 'compassBlade';
  if (/exam|paper|book|test|homework|试卷|考卷|作业|课本|字典/.test(txt)) return 'examSheet';
  if (/flask|chem|potion|acid|烧瓶|化学|试管|试剂/.test(txt)) return 'chemFlask';
  if (/music|\bnote\b|violin|piano|flute|音符|音乐|乐|笛|琴/.test(txt)) return 'musicNote';
  if (/\batom\b|physics|quantum|drone|robot|mech|原子|物理|量子|无人机|机甲/.test(txt)) return 'atomDrone';
  if (/\bbee\b|wasp|honey|蜂|蜜/.test(txt)) return 'beeSwarm';
  if (/corgi|shiba|puppy|\bdog\b|\bwolf\b|柯基|柴犬|小狗|汪/.test(txt)) return 'corgiPup';
  if (/boba|\bmilk\b|\btea\b|coffee|奶茶|波霸|咖啡/.test(txt)) return 'bobaCup';
  if (/\bufo\b|alien|saucer|飞碟|外星/.test(txt)) return 'miniUFO';
  if (/clock|\bgear\b|steam|watch|钟|齿轮|发条|蒸汽/.test(txt)) return 'clockGear';
  if (/fruit|melon|\bapple\b|pineapple|berry|lemon|peach|banana|果|瓜|苹果|草莓|桃|蕉/.test(txt)) return 'fruitSprite';
  if (/\bduck|鸭/.test(txt)) return 'rubberDuck';
  return 'default';
}

export function resolveWhipStyle(
  weapon: FurryWeaponDef,
  explicit?: WhipVisualStyle
): WhipVisualStyle {
  if (explicit) return explicit;
  const txt = buildWeaponMatchText(weapon);

  if (/chalk|粉笔|黑板/.test(txt)) return 'chalkLine';
  if (/tape|ruler|measure|卷尺|直尺|戒尺|尺/.test(txt)) return 'tapeMeasure';
  if (/jump|rope|跳绳|绳/.test(txt)) return 'jumpRope';
  if (/rubber|band|橡皮筋|皮筋/.test(txt)) return 'rubberBand';
  if (/万花筒|kaleido|prism|rainbow|neon|彩虹|棱镜|霓虹/.test(txt)) return 'rainbowRibbon';
  if (/vine|\bthorn\b|leaf|rose|藤|荆棘|叶|花/.test(txt)) return 'vineThorns';
  if (/fire|flame|cracker|magma|lava|火|焰|爆竹|熔/.test(txt)) return 'fireChain';
  if (/laser|volt|thunder|plasma|cyber|雷|电|激光|磁/.test(txt)) return 'laserTether';
  if (/music|\bnote\b|string|violin|音|弦|乐/.test(txt)) return 'musicStaff';
  return 'leather';
}
