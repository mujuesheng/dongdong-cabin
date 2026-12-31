import { rect, bevelRect } from './pixelRenderer';
import { RAINBOW_COLORS, type WeaponRarity } from './furryWeapons';
import { WARRIOR_EXTRA_VFX } from './weaponsWarriorExtra';
import { RANGER_EXTRA_VFX } from './weaponsRangerExtra';
import { MAGE_EXTRA_VFX } from './weaponsMageExtra';
import { SUMMONER_EXTRA_VFX } from './weaponsSummonerExtra';
import { STUDENT_VFX } from './weaponsStudentExtra';
import type { ImpactBurstStyle, WhipVisualStyle } from './weaponBespokeFx';

// ============================================================================
// 1. SHAPED PIXEL PARTICLES
// ============================================================================

export type ParticleShape =
  | 'square'
  | 'spark'
  | 'paw'
  | 'leaf'
  | 'petal'
  | 'snowflake'
  | 'flame'
  | 'bubble'
  | 'star'
  | 'bolt'
  | 'bloodDrop'
  | 'thorn'
  | 'bone'
  | 'feather'
  | 'shard'
  | 'confetti'
  | 'rune'
  | 'honey'
  | 'bat'
  | 'smoke'
  | 'crescent'
  | 'prism'
  | 'voidOrb'
  | 'note'
  | 'fruitSlice'
  | 'paintSplat'
  | 'soundRing'
  | 'heart'
  | 'boba'
  | 'chalkDust'
  | 'formula'
  | 'letter'
  | 'paperScrap'
  | 'eraserShaving'
  | 'flaskBubble'
  | 'atomOrbit'
  | 'gearTooth'
  | 'pizzaCrumb'
  | 'sprinkle'
  | 'seed'
  | 'featherPlume'
  | 'inkSplash'
  | 'musicClef'
  | 'dicePip'
  | 'rulerTick';

export interface ShapedParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  color2?: string;
  life: number;
  maxLife: number;
  gravity?: number;
  shape?: ParticleShape;
  spin?: number;
}

function rainbowAt(index: number): string {
  const len = RAINBOW_COLORS.length;
  return RAINBOW_COLORS[((Math.floor(index) % len) + len) % len];
}

/**
 * Draws a crisp, instantly recognizable pixel-art particle for any of the 23 ParticleShapes.
 * Tuned for 60 FPS with 180+ concurrent particles.
 */
export function drawShapedParticle(
  ctx: CanvasRenderingContext2D,
  pt: ShapedParticle,
  now: number
): void {
  const ratio = Math.max(0, Math.min(1, pt.life / Math.max(1, pt.maxLife)));
  if (ratio <= 0.01) return;

  const shape: ParticleShape = pt.shape ?? 'square';
  const s = Math.max(1.5, pt.size);
  const c1 = pt.color;
  const c2 = pt.color2 ?? '#ffffff';
  const spin = pt.spin ?? 0;

  ctx.save();
  try {
  ctx.globalAlpha = Math.min(1, ratio * 1.15);

  switch (shape) {
    case 'square': {
      const sz = Math.max(2, s * (0.55 + ratio * 0.45));
      if (sz >= 4) {
        bevelRect(ctx, pt.x - sz * 0.5, pt.y - sz * 0.5, sz, sz, c1);
      } else {
        rect(ctx, pt.x - sz * 0.5, pt.y - sz * 0.5, sz, sz, c1);
      }
      if (sz >= 3) {
        rect(ctx, pt.x - sz * 0.2, pt.y - sz * 0.2, Math.max(1, sz * 0.4), Math.max(1, sz * 0.4), c2);
      }
      break;
    }

    case 'spark': {
      const spd = Math.hypot(pt.vx, pt.vy);
      const ang = spd > 0.01 ? Math.atan2(pt.vy, pt.vx) : spin;
      const len = Math.max(s * 2.2, Math.min(20, spd * 0.045 + s * 1.6)) * (0.4 + ratio * 0.6);
      ctx.translate(pt.x, pt.y);
      ctx.rotate(ang);
      ctx.strokeStyle = c1;
      ctx.lineWidth = Math.max(1.5, s * 0.65);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-len, 0);
      ctx.lineTo(len * 0.45, 0);
      ctx.stroke();

      ctx.strokeStyle = c2;
      ctx.lineWidth = Math.max(1, s * 0.3);
      ctx.beginPath();
      ctx.moveTo(-len * 0.55, 0);
      ctx.lineTo(len * 0.4, 0);
      ctx.stroke();
      rect(ctx, len * 0.25, -1, 2, 2, '#ffffff');
      break;
    }

    case 'paw': {
      const sc = Math.max(0.75, s * 0.32) * (0.65 + ratio * 0.35);
      ctx.translate(pt.x, pt.y);
      ctx.rotate(spin + (1 - ratio) * 0.6);
      ctx.scale(sc, sc);
      // Main pad
      rect(ctx, -3, 0, 6, 4, c1);
      rect(ctx, -2, -1, 4, 5, c1);
      rect(ctx, -1.5, 1, 3, 2, c2);
      // Three furry toe beans
      rect(ctx, -4.5, -3.5, 2.2, 2.4, c1);
      rect(ctx, -1.1, -5, 2.2, 2.5, c1);
      rect(ctx, 2.3, -3.5, 2.2, 2.4, c1);
      // Tiny toe highlights
      rect(ctx, -3.8, -3, 1, 1, c2);
      rect(ctx, -0.5, -4.4, 1, 1, c2);
      rect(ctx, 2.8, -3, 1, 1, c2);
      break;
    }

    case 'leaf': {
      const flutter = Math.sin(now * 0.014 + spin * 5) * 0.55;
      const sc = Math.max(0.7, s * 0.34);
      ctx.translate(pt.x, pt.y);
      ctx.rotate(spin + flutter);
      ctx.scale(sc, sc * (0.65 + Math.abs(Math.cos(now * 0.012 + spin)) * 0.35));
      // Angled leaf blade
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.moveTo(-5, 0);
      ctx.quadraticCurveTo(0, -4.2, 5.5, 0);
      ctx.quadraticCurveTo(0, 4.2, -5, 0);
      ctx.fill();
      // Center vein & stem
      ctx.strokeStyle = c2;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.lineTo(3.5, 0);
      ctx.stroke();
      break;
    }

    case 'petal': {
      const sway = Math.sin(now * 0.015 + spin * 4) * 0.7;
      const flip = 0.5 + 0.5 * Math.abs(Math.cos(now * 0.011 + spin * 3));
      const sc = Math.max(0.7, s * 0.34);
      ctx.translate(pt.x, pt.y);
      ctx.rotate(spin + sway);
      ctx.scale(sc, sc * flip);
      // Notched cherry blossom petal
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.quadraticCurveTo(-1, -4.2, 4.2, -2.2);
      ctx.lineTo(2.4, 0);
      ctx.lineTo(4.2, 2.2);
      ctx.quadraticCurveTo(-1, 4.2, -4, 0);
      ctx.fill();
      rect(ctx, -2, -1, 3, 2, c2);
      break;
    }

    case 'snowflake': {
      const r = Math.max(3, s * 1.15) * (0.6 + ratio * 0.4);
      ctx.translate(pt.x, pt.y);
      ctx.rotate(spin + now * 0.0025);
      ctx.strokeStyle = c1;
      ctx.lineWidth = Math.max(1, s * 0.26);
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3;
        const dx = Math.cos(a) * r;
        const dy = Math.sin(a) * r;
        ctx.beginPath();
        ctx.moveTo(-dx, -dy);
        ctx.lineTo(dx, dy);
        ctx.stroke();
      }
      // Crisp inner pixel core
      rect(ctx, -1.5, -1.5, 3, 3, c2);
      break;
    }

    case 'flame': {
      const sc = Math.max(0.7, s * 0.34) * (0.55 + ratio * 0.55);
      const flick = Math.sin(now * 0.03 + spin * 7) * 1.2;
      ctx.translate(pt.x, pt.y);
      ctx.scale(sc, sc);
      // Outer flame tongue
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.moveTo(0, -6.5);
      ctx.quadraticCurveTo(4.5, -1, 3, 3.5);
      ctx.quadraticCurveTo(0, 5.2, -3, 3.5);
      ctx.quadraticCurveTo(-4.5, -1, flick * 0.4, -6.5);
      ctx.fill();
      // Hot inner core
      ctx.fillStyle = c2;
      ctx.beginPath();
      ctx.moveTo(0, -3.2);
      ctx.quadraticCurveTo(2.2, 0.5, 1.5, 2.8);
      ctx.quadraticCurveTo(0, 3.8, -1.5, 2.8);
      ctx.quadraticCurveTo(-2.2, 0.5, 0, -3.2);
      ctx.fill();
      break;
    }

    case 'bubble': {
      const r = Math.max(2.5, s * (0.85 + (1 - ratio) * 0.45));
      ctx.fillStyle = c1;
      ctx.globalAlpha = ratio * 0.32;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = Math.min(1, ratio * 0.95);
      ctx.strokeStyle = c1;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.stroke();
      // Crisp white specular dot
      rect(ctx, pt.x - r * 0.45, pt.y - r * 0.45, Math.max(1.5, r * 0.35), Math.max(1.5, r * 0.35), '#ffffff');
      break;
    }

    case 'star': {
      const pulse = 0.8 + 0.25 * Math.sin(now * 0.02 + spin * 6);
      const r = Math.max(3, s * 1.25) * pulse * (0.5 + ratio * 0.5);
      ctx.translate(pt.x, pt.y);
      ctx.rotate(spin * 0.4);
      // 4-point pixel sparkle star
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.28, -r * 0.28);
      ctx.lineTo(r, 0);
      ctx.lineTo(r * 0.28, r * 0.28);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.28, r * 0.28);
      ctx.lineTo(-r, 0);
      ctx.lineTo(-r * 0.28, -r * 0.28);
      ctx.closePath();
      ctx.fill();
      rect(ctx, -r * 0.22, -r * 0.22, r * 0.44, r * 0.44, c2);
      break;
    }

    case 'bolt': {
      const sc = Math.max(0.75, s * 0.36);
      const ang = Math.hypot(pt.vx, pt.vy) > 1 ? Math.atan2(pt.vy, pt.vx) : spin;
      ctx.translate(pt.x, pt.y);
      ctx.rotate(ang);
      ctx.scale(sc, sc);
      ctx.strokeStyle = c1;
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'miter';
      ctx.beginPath();
      ctx.moveTo(-6, -1.5);
      ctx.lineTo(-1.5, 2.2);
      ctx.lineTo(1.5, -2.2);
      ctx.lineTo(6.5, 1.2);
      ctx.stroke();

      ctx.strokeStyle = c2;
      ctx.lineWidth = 1.1;
      ctx.stroke();
      break;
    }

    case 'bloodDrop': {
      const sc = Math.max(0.7, s * 0.34);
      const ang = Math.hypot(pt.vx, pt.vy) > 2 ? Math.atan2(pt.vy, pt.vx) - Math.PI * 0.5 : 0;
      ctx.translate(pt.x, pt.y);
      ctx.rotate(ang * 0.35);
      ctx.scale(sc, sc);
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.moveTo(0, -5.5);
      ctx.quadraticCurveTo(3.8, 0.5, 3, 3.2);
      ctx.arc(0, 2.6, 3, 0, Math.PI, false);
      ctx.quadraticCurveTo(-3.8, 0.5, 0, -5.5);
      ctx.fill();
      rect(ctx, -1.5, 0.5, 1.4, 2, c2);
      break;
    }

    case 'thorn': {
      const sc = Math.max(0.75, s * 0.36);
      const ang = Math.hypot(pt.vx, pt.vy) > 1 ? Math.atan2(pt.vy, pt.vx) : spin;
      ctx.translate(pt.x, pt.y);
      ctx.rotate(ang);
      ctx.scale(sc, sc);
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.moveTo(-4.5, -2.5);
      ctx.quadraticCurveTo(0, -2.2, 6, 0.5);
      ctx.quadraticCurveTo(-1, 2.2, -4.5, 2.5);
      ctx.closePath();
      ctx.fill();
      // Sharp glowing barb tip
      ctx.fillStyle = c2;
      ctx.beginPath();
      ctx.moveTo(1.5, -0.8);
      ctx.lineTo(6, 0.5);
      ctx.lineTo(1.5, 1.1);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'bone': {
      const sc = Math.max(0.75, s * 0.34);
      ctx.translate(pt.x, pt.y);
      ctx.rotate(spin + (1 - ratio) * 4.5);
      ctx.scale(sc, sc);
      // Shaft
      rect(ctx, -4, -1.2, 8, 2.4, c1);
      // Double knobs each end
      rect(ctx, -5.5, -2.6, 2.2, 2.2, c1);
      rect(ctx, -5.5, 0.4, 2.2, 2.2, c1);
      rect(ctx, 3.3, -2.6, 2.2, 2.2, c1);
      rect(ctx, 3.3, 0.4, 2.2, 2.2, c1);
      rect(ctx, -3, -0.6, 6, 1, c2);
      break;
    }

    case 'feather': {
      const sway = Math.sin(now * 0.011 + spin * 5) * 0.45;
      const sc = Math.max(0.75, s * 0.36);
      ctx.translate(pt.x, pt.y);
      ctx.rotate(spin + sway);
      ctx.scale(sc, sc);
      // Curved plumage
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.moveTo(-5.5, 1);
      ctx.quadraticCurveTo(-1, -4, 5.5, -1.2);
      ctx.quadraticCurveTo(1.5, 2.5, -5.5, 1);
      ctx.fill();
      // Quill shaft
      ctx.strokeStyle = c2;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-6.5, 1.4);
      ctx.quadraticCurveTo(0, -0.8, 4.5, -1);
      ctx.stroke();
      break;
    }

    case 'shard': {
      const sc = Math.max(0.75, s * 0.36);
      ctx.translate(pt.x, pt.y);
      ctx.rotate(spin + (1 - ratio) * 2.4);
      ctx.scale(sc, sc);
      // Two-tone angular crystal diamond
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.moveTo(0, -5.5);
      ctx.lineTo(3.4, 0);
      ctx.lineTo(0, 5.5);
      ctx.lineTo(-3.4, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c2;
      ctx.beginPath();
      ctx.moveTo(0, -5.5);
      ctx.lineTo(3.4, 0);
      ctx.lineTo(0, 0.6);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'confetti': {
      const flip = Math.cos(now * 0.02 + spin * 8);
      const w = Math.max(2.5, s * 1.15);
      const h = Math.max(1.2, s * 0.75 * Math.abs(flip));
      ctx.translate(pt.x, pt.y);
      ctx.rotate(spin + now * 0.006);
      rect(ctx, -w * 0.5, -h * 0.5, w, h, flip >= 0 ? c1 : c2);
      break;
    }

    case 'rune': {
      const r = Math.max(3, s * 1.15);
      ctx.translate(pt.x, pt.y);
      ctx.rotate(spin + now * 0.004);
      ctx.strokeStyle = c1;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.85, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.85, 0);
      ctx.closePath();
      ctx.stroke();
      // Inner arcane glyph cross
      rect(ctx, -r * 0.35, -0.6, r * 0.7, 1.2, c2);
      rect(ctx, -0.6, -r * 0.35, 1.2, r * 0.7, c2);
      break;
    }

    case 'honey': {
      const r = Math.max(2.6, s * 0.95);
      ctx.translate(pt.x, pt.y);
      ctx.rotate(spin * 0.3);
      ctx.fillStyle = c1;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 6;
        const hx = Math.cos(a) * r;
        const hy = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = c2;
      ctx.lineWidth = 1;
      ctx.stroke();
      rect(ctx, -r * 0.35, -r * 0.4, Math.max(1.2, r * 0.35), Math.max(1.2, r * 0.35), '#fef9c3');
      break;
    }

    case 'bat': {
      const flap = Math.sin(now * 0.028 + spin * 6) * 2.8;
      const sc = Math.max(0.7, s * 0.34);
      ctx.translate(pt.x, pt.y);
      ctx.scale(sc, sc);
      ctx.fillStyle = c1;
      // Left & right flapping wings
      ctx.beginPath();
      ctx.moveTo(-1, 0);
      ctx.lineTo(-6.5, -2.5 + flap);
      ctx.lineTo(-4.2, 2.2 + flap * 0.4);
      ctx.lineTo(-1, 1.4);
      ctx.lineTo(1, 1.4);
      ctx.lineTo(4.2, 2.2 + flap * 0.4);
      ctx.lineTo(6.5, -2.5 + flap);
      ctx.lineTo(1, 0);
      ctx.closePath();
      ctx.fill();
      // Body & ears
      rect(ctx, -1.6, -2, 3.2, 3.8, c1);
      rect(ctx, -1.6, -3.2, 1, 1.4, c1);
      rect(ctx, 0.6, -3.2, 1, 1.4, c1);
      // Glowing eyes
      rect(ctx, -1, -1, 0.9, 0.9, c2);
      rect(ctx, 0.2, -1, 0.9, 0.9, c2);
      break;
    }

    case 'smoke': {
      const expand = 1 + (1 - ratio) * 1.1;
      const r = Math.max(2.5, s * 0.95 * expand);
      ctx.globalAlpha = ratio * 0.5;
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.arc(pt.x + r * 0.45, pt.y - r * 0.2, r * 0.72, 0, Math.PI * 2);
      ctx.arc(pt.x - r * 0.42, pt.y + r * 0.15, r * 0.68, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'crescent': {
      const r = Math.max(3, s * 1.05);
      ctx.translate(pt.x, pt.y);
      ctx.rotate(spin + now * 0.004);
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.arc(0, 0, r, -Math.PI * 0.65, Math.PI * 0.65, false);
      ctx.quadraticCurveTo(r * 0.15, 0, Math.cos(-Math.PI * 0.65) * r, Math.sin(-Math.PI * 0.65) * r);
      ctx.fill();
      ctx.strokeStyle = c2;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.85, -Math.PI * 0.5, Math.PI * 0.5, false);
      ctx.stroke();
      break;
    }

    case 'prism': {
      const r = Math.max(3, s * 1.15);
      const rb1 = rainbowAt(now / 65 + spin * 3);
      const rb2 = rainbowAt(now / 65 + spin * 3 + 2);
      ctx.translate(pt.x, pt.y);
      ctx.rotate(spin + now * 0.006);
      ctx.fillStyle = rb1;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.85, r * 0.7);
      ctx.lineTo(-r * 0.85, r * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = rb2;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.85, r * 0.7);
      ctx.lineTo(0, r * 0.25);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      break;
    }

    case 'voidOrb': {
      const r = Math.max(2.6, s * 0.95);
      // Event-horizon ring
      ctx.strokeStyle = c1;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r * 1.15, 0, Math.PI * 2);
      ctx.stroke();
      // Pitch-black singularity core
      ctx.fillStyle = '#090312';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r * 0.82, 0, Math.PI * 2);
      ctx.fill();
      // Orbiting bright speck
      const oa = now * 0.015 + spin * 6;
      rect(
        ctx,
        pt.x + Math.cos(oa) * r * 1.25 - 1,
        pt.y + Math.sin(oa) * r * 1.25 - 1,
        2,
        2,
        c2
      );
      break;
    }

    case 'note': {
      const sc = Math.max(0.75, s * 0.32);
      ctx.translate(pt.x, pt.y);
      ctx.rotate(Math.sin(now * 0.016 + spin) * 0.25);
      ctx.scale(sc, sc);
      rect(ctx, -4, 1, 4, 3, c1);
      rect(ctx, -1, -6, 2, 9, c1);
      rect(ctx, 0, -6, 5, 3, c2);
      break;
    }

    case 'fruitSlice': {
      const r = Math.max(2.8, s * 1.05);
      ctx.translate(pt.x, pt.y);
      ctx.rotate(spin + now * 0.008);
      ctx.fillStyle = c2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.78, 0, Math.PI);
      ctx.fill();
      rect(ctx, -1, 1, 1.5, 1.5, '#0f172a');
      break;
    }

    case 'paintSplat': {
      const r = Math.max(2.6, s * 0.95);
      ctx.translate(pt.x, pt.y);
      rect(ctx, -r, -r * 0.7, r * 2, r * 1.4, c1);
      rect(ctx, -r * 0.6, -r, r * 1.2, r * 2, c1);
      rect(ctx, r * 0.8, -r * 0.9, 2, 2, c2);
      rect(ctx, -r * 0.9, r * 0.7, 2, 2, c2);
      break;
    }

    case 'soundRing': {
      const r = Math.max(3, s * (1.2 + (1 - ratio) * 2.2));
      ctx.strokeStyle = c1;
      ctx.lineWidth = 1.6 * ratio;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'heart': {
      const sc = Math.max(0.7, s * 0.34);
      ctx.translate(pt.x, pt.y);
      ctx.scale(sc, sc);
      rect(ctx, -4, -3, 3, 3, c1);
      rect(ctx, 1, -3, 3, 3, c1);
      rect(ctx, -4, -1, 8, 3, c1);
      rect(ctx, -2, 2, 4, 2, c1);
      rect(ctx, -1, 4, 2, 1, c1);
      rect(ctx, -3, -2, 1.5, 1.5, '#ffffff');
      break;
    }

    case 'boba': {
      const r = Math.max(2.4, s * 0.85);
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();
      rect(ctx, pt.x - r * 0.5, pt.y - r * 0.5, 2, 1.5, '#ffffff');
      break;
    }

    case 'chalkDust': {
      const r = Math.max(2.6, s * (0.9 + (1 - ratio) * 1.4));
      ctx.globalAlpha = ratio * 0.72;
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();
      rect(ctx, pt.x - r * 0.4, pt.y - r * 0.4, r * 0.8, r * 0.8, '#ffffff');
      break;
    }

    case 'formula': {
      const sc = Math.max(0.75, s * 0.34);
      ctx.translate(pt.x, pt.y);
      ctx.rotate(Math.sin(now * 0.008 + spin) * 0.25);
      ctx.scale(sc, sc);
      const glyph = Math.abs(Math.floor(spin * 10)) % 3;
      if (glyph === 0) {
        // Pixel Pi (π)
        rect(ctx, -4, -3, 8, 1.6, c1);
        rect(ctx, -2.5, -1.5, 1.6, 5, c1);
        rect(ctx, 1, -1.5, 1.6, 5, c1);
        rect(ctx, -3, -3, 6, 0.8, c2);
      } else if (glyph === 1) {
        // Pixel Plus / Matrix Cross (+)
        rect(ctx, -4, -1, 8, 2, c1);
        rect(ctx, -1, -4, 2, 8, c1);
        rect(ctx, -0.8, -0.8, 1.6, 1.6, '#ffffff');
      } else {
        // Pixel Sigma (∑)
        rect(ctx, -3.5, -3.5, 7, 1.5, c1);
        rect(ctx, -3.5, 2, 7, 1.5, c1);
        rect(ctx, -2, -2, 2, 2, c2);
        rect(ctx, 0, -0.5, 2, 1.5, c2);
        rect(ctx, -2, 0.5, 2, 1.5, c2);
      }
      break;
    }

    case 'letter': {
      const sc = Math.max(0.75, s * 0.34);
      ctx.translate(pt.x, pt.y);
      ctx.rotate(spin * 0.35);
      ctx.scale(sc, sc);
      // Tiny exam grade "A+"
      rect(ctx, -4, -3, 1.5, 6, c1);
      rect(ctx, -0.5, -3, 1.5, 6, c1);
      rect(ctx, -3.5, -3.5, 4, 1.5, c1);
      rect(ctx, -3.5, -0.5, 4, 1.5, c2);
      rect(ctx, 2, -1, 3.5, 1.3, c2);
      rect(ctx, 3.1, -2.2, 1.3, 3.6, c2);
      break;
    }

    case 'paperScrap': {
      const flutter = Math.sin(now * 0.018 + spin * 6) * 0.8;
      ctx.translate(pt.x, pt.y);
      ctx.rotate(spin + flutter);
      ctx.scale(1, 0.5 + 0.5 * Math.abs(Math.cos(now * 0.016 + spin * 4)));
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.moveTo(-s * 1.2, -s * 0.7);
      ctx.lineTo(s * 1.2, -s * 0.3);
      ctx.lineTo(s * 0.6, s * 0.9);
      ctx.lineTo(-s * 1.0, s * 0.6);
      ctx.closePath();
      ctx.fill();
      rect(ctx, -s * 0.5, -0.5, s, 1, c2);
      break;
    }

    case 'eraserShaving': {
      ctx.translate(pt.x, pt.y);
      ctx.rotate(spin + now * 0.012);
      ctx.strokeStyle = c1;
      ctx.lineWidth = Math.max(1.5, s * 0.45);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2, s * 0.7), 0.3, 2.4);
      ctx.stroke();
      break;
    }

    case 'flaskBubble': {
      const r = Math.max(2.6, s * (0.85 + (1 - ratio) * 0.55));
      ctx.strokeStyle = c1;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = c1;
      ctx.globalAlpha = ratio * 0.35;
      ctx.fill();
      ctx.globalAlpha = ratio;
      rect(ctx, pt.x - r * 0.45, pt.y - r * 0.45, 2, 1.5, '#ffffff');
      break;
    }

    case 'atomOrbit': {
      const r = Math.max(3.5, s * 1.2);
      ctx.translate(pt.x, pt.y);
      ctx.rotate(spin + now * 0.008);
      ctx.strokeStyle = c1;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * 0.42, Math.PI * 0.5, 0, Math.PI * 2);
      ctx.stroke();
      rect(ctx, -1.5, -1.5, 3, 3, c2);
      break;
    }

    case 'gearTooth': {
      const r = Math.max(3, s * 1.05);
      ctx.translate(pt.x, pt.y);
      ctx.rotate(spin + now * 0.012);
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.75, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        rect(ctx, Math.cos(a) * r - 1, Math.sin(a) * r - 1, 2, 2, c1);
      }
      rect(ctx, -1.5, -1.5, 3, 3, c2);
      break;
    }

    case 'pizzaCrumb': {
      ctx.translate(pt.x, pt.y);
      ctx.rotate(spin + now * 0.015);
      rect(ctx, -s * 0.7, -s * 0.5, s * 1.4, s * 1.0, c1);
      rect(ctx, -s * 0.3, -s * 0.3, s * 0.7, s * 0.6, c2);
      break;
    }

    case 'sprinkle': {
      ctx.translate(pt.x, pt.y);
      ctx.rotate(spin + now * 0.02);
      rect(ctx, -s * 0.9, -s * 0.35, s * 1.8, s * 0.7, c1);
      rect(ctx, -s * 0.6, -s * 0.2, s * 1.1, s * 0.3, '#ffffff');
      break;
    }

    case 'seed': {
      ctx.translate(pt.x, pt.y);
      ctx.rotate(Math.atan2(pt.vy, pt.vx));
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(2.5, s * 0.85), Math.max(1.4, s * 0.45), 0, 0, Math.PI * 2);
      ctx.fill();
      rect(ctx, -1, -0.5, 1.5, 1, c2);
      break;
    }

    case 'featherPlume': {
      const sway = Math.sin(now * 0.014 + spin * 4) * 0.45;
      ctx.translate(pt.x, pt.y);
      ctx.rotate(spin + sway);
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(4, s * 1.45), Math.max(1.6, s * 0.5), 0, 0, Math.PI * 2);
      ctx.fill();
      rect(ctx, -s * 1.4, -0.4, s * 2.8, 0.8, c2);
      break;
    }

    case 'inkSplash': {
      const r = Math.max(2.6, s * 0.9);
      ctx.translate(pt.x, pt.y);
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      rect(ctx, r * 0.9, -r * 0.8, 2, 2, c1);
      rect(ctx, -r * 1.1, r * 0.6, 1.8, 1.8, c1);
      rect(ctx, -r * 0.35, -r * 0.35, 1.5, 1.5, c2);
      break;
    }

    case 'musicClef': {
      const sc = Math.max(0.75, s * 0.34);
      ctx.translate(pt.x, pt.y + Math.sin(now * 0.014 + spin) * 2);
      ctx.scale(sc, sc);
      rect(ctx, -4, 1, 3.5, 2.5, c1);
      rect(ctx, -1.5, -5, 1.5, 6.5, c1);
      rect(ctx, 1, 0, 3.5, 2.5, c1);
      rect(ctx, 3.5, -6, 1.5, 6.5, c1);
      rect(ctx, -1.5, -6, 6.5, 1.8, c2);
      break;
    }

    case 'dicePip': {
      const sz = Math.max(5, s * 1.6);
      ctx.translate(pt.x, pt.y);
      ctx.rotate(spin + now * 0.015);
      bevelRect(ctx, -sz * 0.5, -sz * 0.5, sz, sz, '#f8fafc', '#0f172a');
      rect(ctx, -sz * 0.25, -sz * 0.25, 1.4, 1.4, c1);
      rect(ctx, sz * 0.1, sz * 0.1, 1.4, 1.4, c1);
      rect(ctx, -0.7, -0.7, 1.4, 1.4, c1);
      break;
    }

    case 'rulerTick': {
      ctx.translate(pt.x, pt.y);
      ctx.rotate(spin + Math.atan2(pt.vy, pt.vx));
      rect(ctx, -s * 1.2, -1, s * 2.4, 2, c1);
      rect(ctx, -s * 0.8, -2.5, 1, 2.5, c2);
      rect(ctx, 0, -3, 1, 3, '#ffffff');
      rect(ctx, s * 0.8, -2.5, 1, 2.5, c2);
      break;
    }
  }
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// 2. UNIQUE PROJECTILE FLIGHT TRAJECTORIES
// ============================================================================

export type TrajectoryKind =
  | 'straight'
  | 'sineWave'
  | 'helixTwin'
  | 'accelerate'
  | 'boomerang'
  | 'zigzagBolt'
  | 'lobArc'
  | 'orbitPulse';

// ============================================================================
// 3. 27 BESPOKE WARRIOR SLASH MOTIFS
// ============================================================================

export type SlashMotif =
  | 'pawStamp'
  | 'bambooLeaves'
  | 'rockSmash'
  | 'copperClaws'
  | 'thornSpikes'
  | 'wolfFangs'
  | 'emberFlames'
  | 'frostIcicles'
  | 'foxfireTails'
  | 'bloodBats'
  | 'mantisScythes'
  | 'thunderArcs'
  | 'sakuraStorm'
  | 'honeyHex'
  | 'sharkTeeth'
  | 'terraRunes'
  | 'rainbowPaws'
  | 'vampireTendrils'
  | 'shadowRifts'
  | 'magmaFissure'
  | 'auroraCurtain'
  | 'astralConstellation'
  | 'starZenith'
  | 'tigerLightning'
  | 'solarCorona'
  | 'abyssEclipse'
  | 'omegaCrown';

function drawMiniPaw(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  scale: number,
  color: string,
  core: string
): void {
  ctx.save();
  try {
    ctx.translate(px, py);
    ctx.scale(scale, scale);
    rect(ctx, -3, 0, 6, 4, color);
    rect(ctx, -2, -1, 4, 5, color);
    rect(ctx, -1.5, 0.8, 3, 2, core);
    rect(ctx, -4.6, -3.6, 2.2, 2.4, color);
    rect(ctx, -1.1, -5.2, 2.2, 2.5, color);
    rect(ctx, 2.4, -3.6, 2.2, 2.4, color);
  } finally {
    ctx.restore();
  }
}

function drawFourStar(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  r: number,
  outer: string,
  core: string
): void {
  ctx.fillStyle = outer;
  ctx.beginPath();
  ctx.moveTo(sx, sy - r);
  ctx.lineTo(sx + r * 0.25, sy - r * 0.25);
  ctx.lineTo(sx + r, sy);
  ctx.lineTo(sx + r * 0.25, sy + r * 0.25);
  ctx.lineTo(sx, sy + r);
  ctx.lineTo(sx - r * 0.25, sy + r * 0.25);
  ctx.lineTo(sx - r, sy);
  ctx.lineTo(sx - r * 0.25, sy - r * 0.25);
  ctx.closePath();
  ctx.fill();
  rect(ctx, sx - r * 0.2, sy - r * 0.2, r * 0.4, r * 0.4, core);
}

/**
 * Renders the Warrior weapon's signature visual motif directly along its melee slash arc.
 * Scales smoothly with `radius` across all rarity tiers (1x / 2x / 3x / 4x).
 */
export function drawWarriorSlashMotif(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  radius: number,
  lifeRatio: number,
  motif: SlashMotif,
  colorOuter: string,
  colorCore: string,
  rainbow: boolean,
  flipDir: number,
  now: number
): void {
  if (lifeRatio <= 0.02 || radius <= 4) return;

  const progress = 1 - lifeRatio;
  const dir = flipDir >= 0 ? 1 : -1;
  const arcHalf = 1.05;
  const scale = Math.max(0.75, radius / 48);
  const rbIdx = Math.floor(now / 55);
  const outer = rainbow ? rainbowAt(rbIdx) : colorOuter;
  const core = rainbow ? rainbowAt(rbIdx + 2) : colorCore;

  ctx.save();
  try {
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha = Math.min(1, lifeRatio * 1.25);

  switch (motif) {
    case 'pawStamp': {
      // Three warm wooden claw marks + a cute furry paw stamp at the swing apex
      for (let i = -1; i <= 1; i++) {
        ctx.strokeStyle = i === 0 ? core : outer;
        ctx.lineWidth = Math.max(1.5, 2.2 * scale);
        ctx.beginPath();
        ctx.arc(0, 0, radius * (0.72 + i * 0.11), -arcHalf * 0.8, arcHalf * 0.8);
        ctx.stroke();
      }
      const pawA = dir * (-0.35 + progress * 0.85);
      ctx.save();
      try {
        ctx.translate(Math.cos(pawA) * radius * 0.86, Math.sin(pawA) * radius * 0.86);
        ctx.rotate(pawA + Math.PI * 0.5);
        drawMiniPaw(ctx, 0, 0, 1.35 * scale, outer, core);
      } finally {
        ctx.restore();
      }
      break;
    }

    case 'bambooLeaves': {
      // Crisp emerald bamboo leaves & sliced node rings fluttering off the arc
      const count = Math.min(10, Math.max(5, Math.round(5 * scale)));
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        const a = dir * (-arcHalf + t * arcHalf * 2);
        const dist = radius * (0.78 + (i % 3) * 0.1 + progress * 0.16);
        const lx = Math.cos(a) * dist;
        const ly = Math.sin(a) * dist;
        ctx.save();
        try {
          ctx.translate(lx, ly);
          ctx.rotate(a + Math.sin(now * 0.015 + i * 2) * 0.45);
          const lsz = (5 + (i % 2) * 2.5) * scale;
          ctx.fillStyle = i % 2 === 0 ? outer : core;
          ctx.beginPath();
          ctx.moveTo(-lsz, 0);
          ctx.quadraticCurveTo(0, -lsz * 0.48, lsz, 0);
          ctx.quadraticCurveTo(0, lsz * 0.48, -lsz, 0);
          ctx.fill();
          ctx.strokeStyle = '#ecfccb';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(-lsz * 0.8, 0);
          ctx.lineTo(lsz * 0.7, 0);
          ctx.stroke();
        } finally {
          ctx.restore();
        }
      }
      break;
    }

    case 'rockSmash': {
      // Heavy jagged stone shockwave wedges & tumbling bevel boulders
      const chunks = Math.min(9, Math.max(5, Math.round(5 * scale)));
      for (let i = 0; i < chunks; i++) {
        const t = i / (chunks - 1);
        const a = dir * (-arcHalf * 0.85 + t * arcHalf * 1.7);
        const r = radius * (0.8 + progress * 0.25 + (i % 2) * 0.08);
        const bx = Math.cos(a) * r;
        const by = Math.sin(a) * r;
        const bsz = (4.5 + (i % 3) * 2) * scale;
        bevelRect(ctx, bx - bsz * 0.5, by - bsz * 0.5, bsz, bsz, i % 2 === 0 ? outer : core);
      }
      // Impact shockwave cracks
      ctx.strokeStyle = core;
      ctx.lineWidth = Math.max(1.5, 2 * scale);
      for (let k = -2; k <= 2; k++) {
        const a = k * 0.34;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * radius * 0.55, Math.sin(a) * radius * 0.55);
        ctx.lineTo(Math.cos(a + 0.07) * radius * 0.82, Math.sin(a + 0.07) * radius * 0.82);
        ctx.lineTo(Math.cos(a - 0.04) * radius * 1.06, Math.sin(a - 0.04) * radius * 1.06);
        ctx.stroke();
      }
      break;
    }

    case 'copperClaws': {
      // Gleaming metallic triple-claw scratch arcs with warm specular sparks
      const offsets = [-0.14, 0, 0.14];
      for (let i = 0; i < offsets.length; i++) {
        const rr = radius * (0.86 + offsets[i]);
        ctx.strokeStyle = i === 1 ? core : outer;
        ctx.lineWidth = Math.max(2, (i === 1 ? 3.5 : 2.2) * scale);
        ctx.beginPath();
        ctx.arc(0, 0, rr, -arcHalf * 0.92, arcHalf * 0.92);
        ctx.stroke();
      }
      // Metallic glint stars at leading tips
      for (let i = 0; i < offsets.length; i++) {
        const a = dir * (arcHalf * 0.72 - progress * 0.25);
        const rr = radius * (0.86 + offsets[i]);
        drawFourStar(ctx, Math.cos(a) * rr, Math.sin(a) * rr, 4.5 * scale, core, '#ffffff');
      }
      break;
    }

    case 'thornSpikes': {
      // Barbed briar spikes sprouting radially along the slash rim
      const thorns = Math.min(13, Math.max(7, Math.round(7 * scale)));
      for (let i = 0; i < thorns; i++) {
        const t = i / (thorns - 1);
        const a = dir * (-arcHalf + t * arcHalf * 2);
        const baseR = radius * 0.78;
        const tipR = radius * (1.06 + (i % 2) * 0.14);
        const perp = a + Math.PI * 0.5;
        const bw = 2.6 * scale;
        ctx.fillStyle = i % 2 === 0 ? outer : core;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * baseR + Math.cos(perp) * bw, Math.sin(a) * baseR + Math.sin(perp) * bw);
        ctx.lineTo(Math.cos(a + dir * 0.06) * tipR, Math.sin(a + dir * 0.06) * tipR);
        ctx.lineTo(Math.cos(a) * baseR - Math.cos(perp) * bw, Math.sin(a) * baseR - Math.sin(perp) * bw);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }

    case 'wolfFangs': {
      // Twin opposing rows of snapping silver wolf fangs converging at the apex
      const fangs = 5;
      for (let row = -1; row <= 1; row += 2) {
        for (let i = 0; i < fangs; i++) {
          const t = (i + 0.5) / fangs;
          const a = -0.75 + t * 1.5;
          const baseR = radius * (0.88 + row * (0.14 - progress * 0.07));
          const tipR = baseR - row * (10 + (i === 2 ? 5 : 0)) * scale;
          const perp = a + Math.PI * 0.5;
          const w = 3.2 * scale;
          ctx.fillStyle = i === 2 ? '#ffffff' : core;
          ctx.strokeStyle = outer;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * baseR + Math.cos(perp) * w, Math.sin(a) * baseR + Math.sin(perp) * w);
          ctx.lineTo(Math.cos(a) * tipR, Math.sin(a) * tipR);
          ctx.lineTo(Math.cos(a) * baseR - Math.cos(perp) * w, Math.sin(a) * baseR - Math.sin(perp) * w);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      break;
    }

    case 'emberFlames': {
      // Blazing flame tongues licking outward from the outer arc rim
      const tongues = Math.min(12, Math.max(6, Math.round(7 * scale)));
      for (let i = 0; i < tongues; i++) {
        const t = i / (tongues - 1);
        const a = dir * (-arcHalf + t * arcHalf * 2);
        const flick = Math.sin(now * 0.03 + i * 2.1) * 0.08;
        const r0 = radius * 0.76;
        const r1 = radius * (1.06 + (i % 3) * 0.09 + progress * 0.12);
        const perp = a + Math.PI * 0.5;
        const w = 4.2 * scale;
        ctx.fillStyle = outer;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r0 + Math.cos(perp) * w, Math.sin(a) * r0 + Math.sin(perp) * w);
        ctx.quadraticCurveTo(
          Math.cos(a + flick) * ((r0 + r1) * 0.52),
          Math.sin(a + flick) * ((r0 + r1) * 0.52),
          Math.cos(a + dir * 0.1) * r1,
          Math.sin(a + dir * 0.1) * r1
        );
        ctx.lineTo(Math.cos(a) * r0 - Math.cos(perp) * w, Math.sin(a) * r0 - Math.sin(perp) * w);
        ctx.closePath();
        ctx.fill();
        // Hot core dot
        rect(ctx, Math.cos(a) * (r0 + 4 * scale) - 2, Math.sin(a) * (r0 + 4 * scale) - 2, 4 * scale * 0.7, 4 * scale * 0.7, core);
      }
      break;
    }

    case 'frostIcicles': {
      // Crystalline jagged icicle spears + spinning 6-point frost crystals
      const icicles = Math.min(11, Math.max(6, Math.round(6 * scale)));
      for (let i = 0; i < icicles; i++) {
        const t = i / (icicles - 1);
        const a = dir * (-arcHalf + t * arcHalf * 2);
        const r0 = radius * 0.74;
        const r1 = radius * (1.08 + (i % 2) * 0.15);
        const perp = a + Math.PI * 0.5;
        const w = 3 * scale;
        ctx.fillStyle = i % 2 === 0 ? outer : '#bae6fd';
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r0 + Math.cos(perp) * w, Math.sin(a) * r0 + Math.sin(perp) * w);
        ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.lineTo(Math.cos(a) * r0 - Math.cos(perp) * w, Math.sin(a) * r0 - Math.sin(perp) * w);
        ctx.closePath();
        ctx.fill();
        // Highlight edge
        ctx.strokeStyle = core;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
        ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.stroke();
      }
      // Central frost star
      const ca = dir * (0.25 - progress * 0.3);
      drawFourStar(ctx, Math.cos(ca) * radius * 0.9, Math.sin(ca) * radius * 0.9, 7 * scale, '#e0f2fe', '#ffffff');
      break;
    }

    case 'foxfireTails': {
      // Three undulating kitsune flame tails curling along the sweep curve
      for (let tail = -1; tail <= 1; tail++) {
        ctx.strokeStyle = tail === 0 ? core : outer;
        ctx.lineWidth = Math.max(2, (tail === 0 ? 4.2 : 2.8) * scale) * lifeRatio;
        ctx.lineCap = 'round';
        ctx.beginPath();
        const segs = 14;
        for (let i = 0; i <= segs; i++) {
          const t = i / segs;
          const a = dir * (-arcHalf + t * arcHalf * 2);
          const wave = Math.sin(t * Math.PI * 3 + now * 0.02 + tail * 1.4) * (5 * scale);
          const rr = radius * (0.86 + tail * 0.11) + wave;
          const px = Math.cos(a) * rr;
          const py = Math.sin(a) * rr;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      break;
    }

    case 'bloodBats': {
      // Flock of flapping crimson pixel bats bursting along the arc with scarlet droplets
      const bats = Math.min(7, Math.max(4, Math.round(4 * scale)));
      const flap = Math.sin(now * 0.032) * 3.2;
      for (let i = 0; i < bats; i++) {
        const t = i / (bats - 1);
        const a = dir * (-arcHalf * 0.85 + t * arcHalf * 1.7);
        const r = radius * (0.82 + progress * 0.26 + (i % 2) * 0.1);
        const bx = Math.cos(a) * r;
        const by = Math.sin(a) * r;
        ctx.save();
        try {
          ctx.translate(bx, by);
          ctx.rotate(a + Math.PI * 0.5);
          const bs = 0.85 * scale;
          ctx.scale(bs, bs);
          ctx.fillStyle = outer;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(-7, -2 + flap);
          ctx.lineTo(-4, 2.5);
          ctx.lineTo(0, 1.5);
          ctx.lineTo(4, 2.5);
          ctx.lineTo(7, -2 + flap);
          ctx.closePath();
          ctx.fill();
          rect(ctx, -1.5, -2, 3, 3.5, '#1f0510');
          rect(ctx, -1, -1, 1, 1, core);
          rect(ctx, 0.3, -1, 1, 1, core);
        } finally {
          ctx.restore();
        }
      }
      break;
    }

    case 'mantisScythes': {
      // Twin razor-sharp emerald scissor-cross X-slashes intersecting the arc
      const crossPts = [-0.48, 0, 0.48];
      for (let i = 0; i < crossPts.length; i++) {
        const a = crossPts[i];
        const cx = Math.cos(a) * radius * 0.88;
        const cy = Math.sin(a) * radius * 0.88;
        const len = (11 + (i === 1 ? 5 : 0)) * scale;
        ctx.save();
        try {
          ctx.translate(cx, cy);
          ctx.rotate(a);
          ctx.strokeStyle = outer;
          ctx.lineWidth = Math.max(2, 2.8 * scale);
          ctx.beginPath();
          ctx.moveTo(-len, -len * 0.55);
          ctx.lineTo(len, len * 0.55);
          ctx.moveTo(-len, len * 0.55);
          ctx.lineTo(len, -len * 0.55);
          ctx.stroke();
          ctx.strokeStyle = core;
          ctx.lineWidth = Math.max(1, 1.2 * scale);
          ctx.stroke();
        } finally {
          ctx.restore();
        }
      }
      break;
    }

    case 'thunderArcs': {
      // Crackling forked lightning arcs leaping along & across the slash
      ctx.strokeStyle = outer;
      ctx.lineWidth = Math.max(2, 2.8 * scale);
      ctx.lineJoin = 'miter';
      ctx.beginPath();
      const segs = 12;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const a = dir * (-arcHalf + t * arcHalf * 2);
        const jitter = (Math.sin(i * 19.3 + Math.floor(now / 45) * 7.1) > 0 ? 1 : -1) * (7 * scale);
        const rr = radius * 0.88 + (i === 0 || i === segs ? 0 : jitter);
        const px = Math.cos(a) * rr;
        const py = Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1, 1.2 * scale);
      ctx.stroke();
      break;
    }

    case 'sakuraStorm': {
      // Swirling pink cherry blossom petals & pale wind-stream ribbons
      ctx.strokeStyle = '#fbcfe8';
      ctx.lineWidth = Math.max(1.2, 1.8 * scale);
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.94, -arcHalf * 0.95, arcHalf * 0.95);
      ctx.stroke();

      const petals = Math.min(12, Math.max(6, Math.round(7 * scale)));
      for (let i = 0; i < petals; i++) {
        const t = i / (petals - 1);
        const a = dir * (-arcHalf + t * arcHalf * 2) + progress * dir * 0.25;
        const r = radius * (0.72 + (i % 3) * 0.14 + progress * 0.18);
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        ctx.save();
        try {
          ctx.translate(px, py);
          ctx.rotate(a + now * 0.008 + i);
          const ps = (3.8 + (i % 2) * 1.6) * scale;
          ctx.fillStyle = i % 2 === 0 ? outer : core;
          ctx.beginPath();
          ctx.moveTo(-ps, 0);
          ctx.quadraticCurveTo(0, -ps * 0.8, ps, -ps * 0.4);
          ctx.lineTo(ps * 0.55, 0);
          ctx.lineTo(ps, ps * 0.4);
          ctx.quadraticCurveTo(0, ps * 0.8, -ps, 0);
          ctx.fill();
        } finally {
          ctx.restore();
        }
      }
      break;
    }

    case 'honeyHex': {
      // Interlocking golden honeycomb hexagons tiled along the arc
      const hexes = Math.min(8, Math.max(5, Math.round(5 * scale)));
      const hr = 5.5 * scale;
      for (let i = 0; i < hexes; i++) {
        const t = i / (hexes - 1);
        const a = dir * (-arcHalf * 0.88 + t * arcHalf * 1.76);
        const r = radius * (0.85 + (i % 2) * 0.09);
        const hx = Math.cos(a) * r;
        const hy = Math.sin(a) * r;
        ctx.fillStyle = i % 2 === 0 ? outer : core;
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const ha = (k * Math.PI) / 3;
          const vx = hx + Math.cos(ha) * hr;
          const vy = hy + Math.sin(ha) * hr;
          if (k === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      break;
    }

    case 'sharkTeeth': {
      // Serrated cobalt shark-saw teeth lining the outer blade + aqua sea-foam dots
      const teeth = Math.min(14, Math.max(8, Math.round(9 * scale)));
      ctx.fillStyle = core;
      ctx.strokeStyle = outer;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i <= teeth; i++) {
        const t = i / teeth;
        const a = dir * (-arcHalf + t * arcHalf * 2);
        const rr = i % 2 === 0 ? radius * 0.84 : radius * 1.12;
        const tx = Math.cos(a) * rr;
        const ty = Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(tx, ty);
        else ctx.lineTo(tx, ty);
      }
      ctx.stroke();
      // Sea-foam spray dots
      for (let i = 0; i < 6; i++) {
        const a = -0.8 + i * 0.32;
        const r = radius * (1.05 + progress * 0.22 + (i % 2) * 0.08);
        rect(ctx, Math.cos(a) * r - 1.5, Math.sin(a) * r - 1.5, 3 * scale * 0.8, 3 * scale * 0.8, '#e0f2fe');
      }
      break;
    }

    case 'terraRunes': {
      // Glowing emerald Terra diamond glyphs & forward energy chevrons
      const glyphs = Math.min(9, Math.max(5, Math.round(5 * scale)));
      for (let i = 0; i < glyphs; i++) {
        const t = i / (glyphs - 1);
        const a = dir * (-arcHalf * 0.85 + t * arcHalf * 1.7);
        const r = radius * 0.88;
        const gx = Math.cos(a) * r;
        const gy = Math.sin(a) * r;
        const gr = 5 * scale;
        ctx.save();
        try {
          ctx.translate(gx, gy);
          ctx.rotate(a + Math.PI * 0.25);
          const gx0 = Math.round(-gr * 0.7);
          const gs = Math.max(4, Math.round(gr * 1.4));
          ctx.fillStyle = outer;
          ctx.fillRect(gx0, gx0, gs, 2);
          ctx.fillRect(gx0, gx0 + gs - 2, gs, 2);
          ctx.fillRect(gx0, gx0 + 2, 2, Math.max(0, gs - 4));
          ctx.fillRect(gx0 + gs - 2, gx0 + 2, 2, Math.max(0, gs - 4));
          rect(ctx, -gr * 0.3, -gr * 0.3, gr * 0.6, gr * 0.6, core);
        } finally {
          ctx.restore();
        }
      }
      break;
    }

    case 'rainbowPaws': {
      // 6-band spectral rainbow arc stamped with glowing cat paws & twinkling stars
      for (let c = 0; c < RAINBOW_COLORS.length; c++) {
        ctx.strokeStyle = rainbowAt(rbIdx + c);
        ctx.lineWidth = Math.max(1.5, 2.2 * scale);
        ctx.beginPath();
        ctx.arc(0, 0, radius * (0.72 + c * 0.065), -arcHalf * 0.92, arcHalf * 0.92);
        ctx.stroke();
      }
      const paws = 3;
      for (let i = 0; i < paws; i++) {
        const a = -0.58 + i * 0.58;
        const r = radius * 0.9;
        ctx.save();
        try {
          ctx.translate(Math.cos(a) * r, Math.sin(a) * r);
          ctx.rotate(a + Math.PI * 0.5);
          drawMiniPaw(ctx, 0, 0, 1.15 * scale, rainbowAt(rbIdx + i * 2), '#ffffff');
        } finally {
          ctx.restore();
        }
      }
      break;
    }

    case 'vampireTendrils': {
      // Writhing dark-crimson shadow tendrils & scarlet siphon rings
      for (let k = -1; k <= 1; k++) {
        ctx.strokeStyle = k === 0 ? '#1f0410' : outer;
        ctx.lineWidth = Math.max(2, (k === 0 ? 4.2 : 2.2) * scale);
        ctx.beginPath();
        for (let i = 0; i <= 14; i++) {
          const t = i / 14;
          const a = dir * (-arcHalf + t * arcHalf * 2);
          const curl = Math.sin(t * Math.PI * 4 + k * 2 + now * 0.025) * (6 * scale);
          const rr = radius * (0.85 + k * 0.09) + curl;
          if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
          else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.stroke();
      }
      // Blood diamond sigil at apex
      drawFourStar(ctx, radius * 0.92, 0, 7 * scale, outer, core);
      break;
    }

    case 'shadowRifts': {
      // Pitch-black dimensional tear slits rimmed with neon iaijutsu flash lines
      ctx.strokeStyle = outer;
      ctx.lineWidth = Math.max(3, 5.5 * scale) * lifeRatio;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.92, -arcHalf * 0.95, arcHalf * 0.95);
      ctx.stroke();
      ctx.strokeStyle = '#090314';
      ctx.lineWidth = Math.max(1.8, 3 * scale) * lifeRatio;
      ctx.stroke();
      // Sharp tangential iaijutsu flash cuts
      for (let i = -1; i <= 1; i++) {
        const a = i * 0.45;
        const cx = Math.cos(a) * radius * 0.9;
        const cy = Math.sin(a) * radius * 0.9;
        const tang = a + Math.PI * 0.5;
        const len = 14 * scale;
        ctx.strokeStyle = core;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx - Math.cos(tang) * len, cy - Math.sin(tang) * len);
        ctx.lineTo(cx + Math.cos(tang) * len, cy + Math.sin(tang) * len);
        ctx.stroke();
      }
      break;
    }

    case 'magmaFissure': {
      // Cracked dark obsidian plates oozing molten orange-gold lava seams
      const plates = Math.min(8, Math.max(5, Math.round(5 * scale)));
      for (let i = 0; i < plates; i++) {
        const t = i / (plates - 1);
        const a = dir * (-arcHalf * 0.85 + t * arcHalf * 1.7);
        const r = radius * 0.88;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        const ps = 6.5 * scale;
        ctx.save();
        try {
          ctx.translate(px, py);
          ctx.rotate(a);
          bevelRect(ctx, -ps * 0.5, -ps * 0.5, ps, ps, '#292524', outer);
          // Glowing lava crack right across the plate
          ctx.strokeStyle = core;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(-ps * 0.45, -ps * 0.15);
          ctx.lineTo(0, ps * 0.18);
          ctx.lineTo(ps * 0.45, -ps * 0.1);
          ctx.stroke();
        } finally {
          ctx.restore();
        }
      }
      break;
    }

    case 'auroraCurtain': {
      // Shimmering northern-lights ribbon bands rippling in cyan/emerald/violet
      const auroraPalette = ['#38bdf8', '#34d399', '#a78bfa', '#e0f2fe'];
      const ribbons = Math.min(14, Math.max(8, Math.round(9 * scale)));
      for (let i = 0; i < ribbons; i++) {
        const t = i / (ribbons - 1);
        const a = dir * (-arcHalf + t * arcHalf * 2);
        const wave = Math.sin(t * 7 + now * 0.015) * 0.1;
        const rInner = radius * (0.64 + wave);
        const rOuter = radius * (1.08 + wave * 0.5);
        ctx.strokeStyle = auroraPalette[i % auroraPalette.length];
        ctx.lineWidth = Math.max(2, 3.2 * scale);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * rInner, Math.sin(a) * rInner);
        ctx.lineTo(Math.cos(a) * rOuter, Math.sin(a) * rOuter);
        ctx.stroke();
      }
      break;
    }

    case 'astralConstellation': {
      // Connected star-map constellation nodes spanning the slash arc
      const nodes = 6;
      const pts: [number, number][] = [];
      for (let i = 0; i < nodes; i++) {
        const t = i / (nodes - 1);
        const a = dir * (-arcHalf * 0.9 + t * arcHalf * 1.8);
        const r = radius * (0.78 + ((i * 37) % 3) * 0.12);
        pts.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      ctx.strokeStyle = core;
      ctx.lineWidth = Math.max(1, 1.4 * scale);
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
        else ctx.lineTo(pts[i][0], pts[i][1]);
      }
      ctx.stroke();
      for (let i = 0; i < pts.length; i++) {
        const col = rainbow ? rainbowAt(rbIdx + i) : outer;
        drawFourStar(ctx, pts[i][0], pts[i][1], (i % 2 === 0 ? 5.5 : 3.8) * scale, col, '#ffffff');
      }
      break;
    }

    case 'starZenith': {
      // Phantom zenith sword silhouettes fanning across the arc + golden star flares
      const blades = 5;
      for (let i = 0; i < blades; i++) {
        const t = i / (blades - 1);
        const a = dir * (-arcHalf * 0.85 + t * arcHalf * 1.7);
        const col = rainbowAt(rbIdx + i);
        ctx.save();
        try {
          ctx.rotate(a);
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(radius * 0.52, -2.2 * scale);
          ctx.lineTo(radius * 1.08, 0);
          ctx.lineTo(radius * 0.52, 2.2 * scale);
          ctx.closePath();
          ctx.fill();
          rect(ctx, radius * 0.55, -0.7 * scale, radius * 0.36, 1.4 * scale, '#ffffff');
        } finally {
          ctx.restore();
        }
      }
      drawFourStar(ctx, radius * 0.96, 0, 8 * scale, outer, '#ffffff');
      break;
    }

    case 'tigerLightning': {
      // White-tiger slash stripes + heavenly cyan-gold lightning forks
      for (let s = -2; s <= 2; s++) {
        const a = s * 0.36;
        ctx.strokeStyle = s % 2 === 0 ? '#ffffff' : outer;
        ctx.lineWidth = Math.max(1.8, 2.6 * scale);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * radius * 0.62, Math.sin(a) * radius * 0.62);
        ctx.lineTo(Math.cos(a + 0.08) * radius * 0.85, Math.sin(a + 0.08) * radius * 0.85);
        ctx.lineTo(Math.cos(a - 0.06) * radius * 1.12, Math.sin(a - 0.06) * radius * 1.12);
        ctx.stroke();
      }
      // Twin celestial claw arcs
      ctx.strokeStyle = core;
      ctx.lineWidth = Math.max(1.5, 2.2 * scale);
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.8, -arcHalf * 0.8, arcHalf * 0.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.98, -arcHalf * 0.9, arcHalf * 0.9);
      ctx.stroke();
      break;
    }

    case 'solarCorona': {
      // Blazing golden solar prominences & radiant sun needles bursting outward
      const rays = Math.min(13, Math.max(7, Math.round(8 * scale)));
      for (let i = 0; i < rays; i++) {
        const t = i / (rays - 1);
        const a = dir * (-arcHalf + t * arcHalf * 2);
        const r0 = radius * 0.72;
        const r1 = radius * (i % 2 === 0 ? 1.18 : 1.02);
        ctx.strokeStyle = i % 2 === 0 ? core : outer;
        ctx.lineWidth = Math.max(1.6, (i % 2 === 0 ? 2.8 : 1.8) * scale);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
        ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.stroke();
      }
      // Sun crest at apex
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(radius * 0.88, 0, 5.5 * scale, 0, Math.PI * 2);
      ctx.fill();
      drawFourStar(ctx, radius * 0.88, 0, 9.5 * scale, outer, '#ffffff');
      break;
    }

    case 'abyssEclipse': {
      // Eclipsed pitch-black void crescent ringed by crimson-violet corona & dark runes
      ctx.strokeStyle = outer;
      ctx.lineWidth = Math.max(3.5, 6 * scale) * lifeRatio;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.9, -arcHalf, arcHalf);
      ctx.stroke();
      ctx.strokeStyle = '#07020c';
      ctx.lineWidth = Math.max(2, 3.6 * scale) * lifeRatio;
      ctx.stroke();
      // Eclipsed dark orb at apex with crimson halo
      const ox = radius * 0.9;
      ctx.strokeStyle = core;
      ctx.lineWidth = Math.max(1.5, 2.2 * scale);
      ctx.beginPath();
      ctx.arc(ox, 0, 7 * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#090210';
      ctx.beginPath();
      ctx.arc(ox, 0, 5.8 * scale, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'omegaCrown': {
      // Prismatic rainbow rings + floating pixel crown at the slash apex + diamond flares
      for (let c = 0; c < RAINBOW_COLORS.length; c++) {
        ctx.strokeStyle = rainbowAt(rbIdx + c);
        ctx.lineWidth = Math.max(1.4, 2 * scale);
        ctx.beginPath();
        ctx.arc(0, 0, radius * (0.72 + c * 0.06), -arcHalf * 0.95, arcHalf * 0.95);
        ctx.stroke();
      }
      // Pixel Omega Crown at apex
      ctx.save();
      try {
        ctx.translate(radius * 0.94, 0);
        ctx.rotate(Math.PI * 0.5);
        const cs = 1.25 * scale;
        ctx.scale(cs, cs);
        bevelRect(ctx, -7, 1, 14, 4, '#facc15', '#78350f');
        // 3 crown spires
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.moveTo(-7, 1);
        ctx.lineTo(-6, -5);
        ctx.lineTo(-2.5, 1);
        ctx.lineTo(0, -7);
        ctx.lineTo(2.5, 1);
        ctx.lineTo(6, -5);
        ctx.lineTo(7, 1);
        ctx.closePath();
        ctx.fill();
        // Rainbow crown jewels
        rect(ctx, -4.5, 2, 2, 2, rainbowAt(rbIdx));
        rect(ctx, -1, 2, 2, 2, rainbowAt(rbIdx + 2));
        rect(ctx, 2.5, 2, 2, 2, rainbowAt(rbIdx + 4));
      } finally {
        ctx.restore();
      }
      // Flanking prism stars
      drawFourStar(ctx, Math.cos(-0.62) * radius * 0.92, Math.sin(-0.62) * radius * 0.92, 6 * scale, rainbowAt(rbIdx + 1), '#ffffff');
      drawFourStar(ctx, Math.cos(0.62) * radius * 0.92, Math.sin(0.62) * radius * 0.92, 6 * scale, rainbowAt(rbIdx + 4), '#ffffff');
      break;
    }
  }
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// 4. 16 BESPOKE CAST / MUZZLE / SUMMON SIGILS
// ============================================================================

export type CastSigilKind =
  | 'none'
  | 'magicCircle'
  | 'bowSonic'
  | 'shotgunCone'
  | 'railCoil'
  | 'natureBloom'
  | 'frostHex'
  | 'voidRift'
  | 'solarFlare'
  | 'prismRefract'
  | 'pawBurst'
  | 'honeyPop'
  | 'bubblePop'
  | 'confettiPop'
  | 'thunderBurst'
  | 'flameVortex'
  | 'summonRing';

export interface CastSigilVfx {
  x: number;
  y: number;
  angle: number;
  kind: CastSigilKind;
  colorOuter: string;
  colorCore: string;
  rainbow?: boolean;
  scale?: number;
  rarity?: WeaponRarity;
  life: number;
  maxLife: number;
}

/**
 * Draws crisp, bespoke cast/muzzle/summon bursts at weapon tips.
 */
export function drawCastSigilVfx(
  ctx: CanvasRenderingContext2D,
  cs: CastSigilVfx,
  now: number
): void {
  if (cs.kind === 'none') return;
  if (
    !Number.isFinite(cs.x) ||
    !Number.isFinite(cs.y) ||
    !Number.isFinite(cs.angle) ||
    !Number.isFinite(cs.life)
  ) {
    return;
  }
  const safeNow = Number.isFinite(now) ? Math.max(0, now) : 0;
  const safeMaxLife = Math.max(1, Number.isFinite(cs.maxLife) ? cs.maxLife : 1);
  const ratio = Math.max(0, Math.min(1, cs.life / safeMaxLife));
  if (ratio <= 0.01) return;

  const progress = 1 - ratio;
  const sc = typeof cs.scale === 'number' && Number.isFinite(cs.scale) && cs.scale > 0 ? cs.scale : 1;
  const rbIdx = Math.floor(safeNow / 50);
  const outer = cs.rainbow ? rainbowAt(rbIdx) : cs.colorOuter;
  const core = cs.rainbow ? rainbowAt(rbIdx + 2) : cs.colorCore;

  ctx.save();
  try {
  ctx.translate(cs.x, cs.y);
  ctx.rotate(cs.angle);
  ctx.globalAlpha = Math.min(1, ratio * 1.25);

  switch (cs.kind) {
    case 'magicCircle': {
      // Foreshortened rotating arcane hexagram rune ring facing aim direction
      const r = (12 + progress * 8) * sc;
      ctx.scale(0.55, 1);
      ctx.strokeStyle = outer;
      ctx.lineWidth = 2 * sc;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.5, r), 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = core;
      ctx.lineWidth = 1.2 * sc;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.5, r * 0.72), 0, Math.PI * 2);
      ctx.stroke();

      const rot = safeNow * 0.008;
      for (let tri = 0; tri < 2; tri++) {
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const a = rot * (tri === 0 ? 1 : -1) + (i * Math.PI * 2) / 3 + (tri * Math.PI) / 3;
          const vx = Math.cos(a) * r * 0.85;
          const vy = Math.sin(a) * r * 0.85;
          if (i === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.closePath();
        ctx.stroke();
      }
      break;
    }

    case 'bowSonic': {
      // Twin curved sonic shockwave chevrons expanding forward + string snap flash
      for (let i = 0; i < 2; i++) {
        const push = (4 + progress * 14 + i * 6) * sc;
        const rad = Math.max(0.5, (9 + progress * 9 + i * 3) * sc);
        ctx.strokeStyle = i === 0 ? core : outer;
        ctx.lineWidth = Math.max(1.2, (2.4 - i * 0.8) * sc);
        ctx.beginPath();
        ctx.arc(push - rad * 0.65, 0, rad, -0.78, 0.78);
        ctx.stroke();
      }
      // Vertical bowstring recoil gleam
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(0, -10 * sc * ratio);
      ctx.lineTo(0, 10 * sc * ratio);
      ctx.stroke();
      break;
    }

    case 'shotgunCone': {
      // Blazing multi-tongue shotgun muzzle blast cone + pellet tracer streaks
      const len = (18 + progress * 12) * sc;
      const halfSpread = 0.42;
      ctx.fillStyle = outer;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(-halfSpread) * len, Math.sin(-halfSpread) * len);
      ctx.lineTo(len * 0.78, -len * 0.12);
      ctx.lineTo(len * 1.12, 0);
      ctx.lineTo(len * 0.78, len * 0.12);
      ctx.lineTo(Math.cos(halfSpread) * len, Math.sin(halfSpread) * len);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(len * 0.62, -len * 0.18);
      ctx.lineTo(len * 0.82, 0);
      ctx.lineTo(len * 0.62, len * 0.18);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'railCoil': {
      // Three concentric electromagnetic acceleration rings spaced forward along aim axis
      for (let i = 0; i < 3; i++) {
        const dist = (5 + i * 9 + progress * 10) * sc;
        const ry = Math.max(0.5, (10 - i * 1.8 + progress * 4) * sc);
        const rx = Math.max(0.5, ry * 0.36);
        ctx.strokeStyle = cs.rainbow ? rainbowAt(rbIdx + i * 2) : i === 0 ? core : outer;
        ctx.lineWidth = Math.max(1.3, (2.2 - i * 0.3) * sc);
        ctx.beginPath();
        ctx.ellipse(dist, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Central rail flash line
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6 * sc * ratio;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo((28 + progress * 12) * sc, 0);
      ctx.stroke();
      break;
    }

    case 'natureBloom': {
      // 6-leaf botanical bloom expanding outward with bright seed core
      const r = (6 + progress * 12) * sc;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + progress * 0.7;
        ctx.save();
        try {
          ctx.rotate(a);
          ctx.fillStyle = i % 2 === 0 ? outer : core;
          ctx.beginPath();
          ctx.moveTo(r * 0.25, 0);
          ctx.quadraticCurveTo(r * 0.65, -3.5 * sc, r, 0);
          ctx.quadraticCurveTo(r * 0.65, 3.5 * sc, r * 0.25, 0);
          ctx.fill();
        } finally {
          ctx.restore();
        }
      }
      rect(ctx, -2 * sc, -2 * sc, 4 * sc, 4 * sc, '#fef08a');
      break;
    }

    case 'frostHex': {
      // Crisp hexagonal ice sigil with 6 radiating frost needles
      const r = (8 + progress * 11) * sc;
      ctx.rotate(progress * 0.6);
      ctx.strokeStyle = outer;
      ctx.lineWidth = 1.8 * sc;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const vx = Math.cos(a) * r;
        const vy = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.stroke();

      ctx.strokeStyle = core;
      ctx.lineWidth = 1.3 * sc;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * r * 1.35, Math.sin(a) * r * 1.35);
        ctx.stroke();
      }
      break;
    }

    case 'voidRift': {
      // Jagged dark singularity tear ringed by swirling violet accretion arcs
      const r = (9 + progress * 10) * sc;
      ctx.fillStyle = '#07020f';
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(0.5, r * 0.55), Math.max(0.5, r * 1.15), 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = outer;
      ctx.lineWidth = 2.2 * sc;
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(0.5, r * 0.62), Math.max(0.5, r * 1.22), 0, 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < 3; i++) {
        const a = safeNow * 0.015 + (i * Math.PI * 2) / 3;
        ctx.strokeStyle = core;
        ctx.lineWidth = 1.2 * sc;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(0.5, r * 1.25), a, a + 1.1);
        ctx.stroke();
      }
      break;
    }

    case 'solarFlare': {
      // Radiant 8-ray golden sun burst with coronal ring
      const r = (10 + progress * 13) * sc;
      ctx.strokeStyle = outer;
      ctx.lineWidth = 1.8 * sc;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.5, r * 0.62), 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + progress * 0.4;
        const len = i % 2 === 0 ? r * 1.35 : r * 0.9;
        ctx.strokeStyle = i % 2 === 0 ? core : outer;
        ctx.lineWidth = (i % 2 === 0 ? 2.2 : 1.3) * sc;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.25, Math.sin(a) * r * 0.25);
        ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
        ctx.stroke();
      }
      break;
    }

    case 'prismRefract': {
      // Crystal focal diamond splitting into a fan of rainbow spectral light rays
      const len = (18 + progress * 14) * sc;
      for (let i = 0; i < RAINBOW_COLORS.length; i++) {
        const spread = ((i / (RAINBOW_COLORS.length - 1)) - 0.5) * 0.95;
        ctx.strokeStyle = rainbowAt(rbIdx + i);
        ctx.lineWidth = 2 * sc * ratio;
        ctx.beginPath();
        ctx.moveTo(2 * sc, 0);
        ctx.lineTo(Math.cos(spread) * len, Math.sin(spread) * len);
        ctx.stroke();
      }
      // Central prism diamond
      const pr = 5.5 * sc;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -pr);
      ctx.lineTo(pr, 0);
      ctx.lineTo(0, pr);
      ctx.lineTo(-pr, 0);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'pawBurst': {
      // Energetic furry paw-print shockwave popping outward
      const scPop = (0.95 + progress * 0.9) * sc;
      ctx.rotate(Math.PI * 0.5);
      drawMiniPaw(ctx, 0, 0, scPop * 1.5, outer, core);
      ctx.strokeStyle = core;
      ctx.lineWidth = 1.4 * sc;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.5, (10 + progress * 10) * sc), 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'honeyPop': {
      // Golden honeycomb ring + 3 splashing nectar droplets
      const r = (7 + progress * 10) * sc;
      ctx.strokeStyle = outer;
      ctx.lineWidth = 2 * sc;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const hx = Math.cos(a) * r;
        const hy = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.stroke();
      for (let i = 0; i < 3; i++) {
        const a = -0.6 + i * 0.6;
        const d = (8 + progress * 12) * sc;
        rect(ctx, Math.cos(a) * d - 2, Math.sin(a) * d - 2, 4 * sc, 4 * sc, core);
      }
      break;
    }

    case 'bubblePop': {
      // Cluster of popping iridescent bubble rings with specular sparkles
      const bubbles: [number, number, number][] = [
        [4, 0, 6.5],
        [10, -6, 4],
        [10, 6, 4.2],
      ];
      for (let i = 0; i < bubbles.length; i++) {
        const [bx, by, br] = bubbles[i];
        const rr = Math.max(0.5, (br + progress * 6) * sc);
        const px = (bx + progress * 6) * sc;
        const py = by * (1 + progress * 0.7) * sc;
        ctx.strokeStyle = i === 0 ? core : outer;
        ctx.lineWidth = 1.4 * sc;
        ctx.beginPath();
        ctx.arc(px, py, rr, 0, Math.PI * 2);
        ctx.stroke();
        rect(ctx, px - rr * 0.4, py - rr * 0.4, 2 * sc, 2 * sc, '#ffffff');
      }
      break;
    }

    case 'confettiPop': {
      // Festive party-popper burst of colorful tumbling squares
      for (let i = 0; i < 7; i++) {
        const spread = ((i / 6) - 0.5) * 1.1;
        const d = (6 + progress * 18 + (i % 2) * 4) * sc;
        const cx = Math.cos(spread) * d;
        const cy = Math.sin(spread) * d;
        rect(ctx, cx - 2 * sc, cy - 1.5 * sc, 4 * sc, 3 * sc, rainbowAt(rbIdx + i));
      }
      break;
    }

    case 'thunderBurst': {
      // 5 forked electric arcs snapping outward from a blinding spark core
      for (let i = 0; i < 5; i++) {
        const a = -0.85 + i * 0.42;
        const d1 = (7 + progress * 6) * sc;
        const d2 = (14 + progress * 12) * sc;
        ctx.strokeStyle = i % 2 === 0 ? core : outer;
        ctx.lineWidth = 1.8 * sc;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a + 0.14) * d1, Math.sin(a + 0.14) * d1);
        ctx.lineTo(Math.cos(a - 0.08) * d2, Math.sin(a - 0.08) * d2);
        ctx.stroke();
      }
      drawFourStar(ctx, 0, 0, 6 * sc * ratio, core, '#ffffff');
      break;
    }

    case 'flameVortex': {
      // Spiraling fire-whirlpool swirl with 3 curling flame arms
      const r = (7 + progress * 11) * sc;
      for (let arm = 0; arm < 3; arm++) {
        const baseA = (arm * Math.PI * 2) / 3 + progress * 3.2;
        ctx.strokeStyle = arm === 0 ? core : outer;
        ctx.lineWidth = 2.2 * sc * ratio;
        ctx.beginPath();
        for (let step = 0; step <= 6; step++) {
          const t = step / 6;
          const a = baseA + t * 1.4;
          const rr = r * t;
          const vx = Math.cos(a) * rr;
          const vy = Math.sin(a) * rr;
          if (step === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.stroke();
      }
      break;
    }

    case 'summonRing': {
      // Mystical summoning covenant circle with rotating rune ticks & central star
      const r = (11 + progress * 12) * sc;
      ctx.rotate(-cs.angle); // Keep summoning circle upright & majestic
      ctx.strokeStyle = outer;
      ctx.lineWidth = 2 * sc;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.5, r), 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = core;
      ctx.lineWidth = 1.2 * sc;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.5, r * 0.68), 0, Math.PI * 2);
      ctx.stroke();

      // 8 rotating covenant rune pips
      const rot = safeNow * 0.006;
      for (let i = 0; i < 8; i++) {
        const a = rot + (i * Math.PI) / 4;
        const px = Math.cos(a) * r * 0.84;
        const py = Math.sin(a) * r * 0.84;
        rect(ctx, px - 1.5 * sc, py - 1.5 * sc, 3 * sc, 3 * sc, cs.rainbow ? rainbowAt(rbIdx + i) : core);
      }
      drawFourStar(ctx, 0, 0, 7 * sc * ratio, outer, '#ffffff');
      break;
    }
  }

  // Rarity Visual Escalation overlay on cast/muzzle sigils (pure integer fillRect, ZERO shadowBlur!)
  if (cs.rarity && cs.rarity !== 'common') {
    const rBase = (13 + progress * 11) * sc;
    if (cs.rarity === 'legendary') {
      // Dual-layer golden-white luminous pixel afterimage crescent + 4 stardust motes
      const steps = 11;
      for (let i = 0; i < steps; i++) {
        const t = i / (steps - 1);
        const a = -0.95 + t * 1.9;
        const ox = Math.round(Math.cos(a) * (rBase + 4));
        const oy = Math.round(Math.sin(a) * (rBase + 4));
        const ix = Math.round(Math.cos(a) * (rBase - 1));
        const iy = Math.round(Math.sin(a) * (rBase - 1));
        ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#fef08a';
        ctx.fillRect(ox - 1, oy - 1, 2, 2);
        if (i > 1 && i < steps - 2) {
          ctx.fillStyle = i % 3 === 0 ? '#ffffff' : '#fef9c3';
          ctx.fillRect(ix - 1, iy - 1, 2, 2);
        }
      }
      for (let m = 0; m < 4; m++) {
        const ma = -0.75 + m * 0.5 + progress * 0.45;
        const md = rBase + 6 + progress * 8 + (m % 2) * 3;
        const mx = Math.round(Math.cos(ma) * md);
        const my = Math.round(Math.sin(ma) * md);
        ctx.fillStyle = m % 2 === 0 ? '#fef08a' : '#ffffff';
        ctx.fillRect(mx - 1, my - 1, 2, 2);
      }
    } else if (cs.rarity === 'epic') {
      // Rich arcane violet outer pixel rim + twin violet glint sparks
      const steps = 9;
      for (let i = 0; i < steps; i++) {
        const t = i / (steps - 1);
        const a = -0.82 + t * 1.64;
        const ox = Math.round(Math.cos(a) * (rBase + 3));
        const oy = Math.round(Math.sin(a) * (rBase + 3));
        ctx.fillStyle = i % 2 === 0 ? '#a855f7' : '#d8b4fe';
        ctx.fillRect(ox - 1, oy - 1, 2, 2);
      }
      const gA = -0.45 + progress * 0.9;
      const gx = Math.round(Math.cos(gA) * (rBase + 5));
      const gy = Math.round(Math.sin(gA) * (rBase + 5));
      ctx.fillStyle = '#f5d0fe';
      ctx.fillRect(gx - 2, gy, 5, 1);
      ctx.fillRect(gx, gy - 2, 1, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(gx, gy, 1, 1);
    } else if (cs.rarity === 'fine') {
      // Crisp frost-cyan edge gleam spark
      const gA = -0.5 + progress * 1.0;
      const gx = Math.round(Math.cos(gA) * (rBase + 2));
      const gy = Math.round(Math.sin(gA) * (rBase + 2));
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(gx - 2, gy, 5, 1);
      ctx.fillRect(gx, gy - 2, 1, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(gx, gy, 1, 1);
    }
  }
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// 5. 117 EXPLICIT PER-WEAPON SIGNATURE VFX PROFILES
// ============================================================================

export interface WeaponVfxProfile {
  particleShape: ParticleShape;
  secondaryShape?: ParticleShape;
  particleColor2?: string;
  castParticleCount: number;
  hitParticleCount: number;
  trailParticleEveryMs?: number;
  trajectory: TrajectoryKind;
  waveAmp?: number;
  waveFreq?: number;
  slashMotif?: SlashMotif;
  castSigil: CastSigilKind;
  trailStyle?:
    | 'normal'
    | 'ribbon'
    | 'dotted'
    | 'electric'
    | 'flame'
    | 'starlight'
    | 'rainbow'
    | 'bubble';
  impactStyle?: ImpactBurstStyle;
  whipStyle?: WhipVisualStyle;
  minionSkin?: string;
}

export const WEAPON_VFX_PROFILES: Record<string, WeaponVfxProfile> = Object.assign(
  Object.create(null),
  {
  // ==========================================================================
  // WARRIOR (27 weapons — 1-to-1 bespoke SlashMotif for every single blade!)
  // ==========================================================================
  woodPawSword: {
    particleShape: 'paw',
    secondaryShape: 'leaf',
    particleColor2: '#fef3c7',
    castParticleCount: 4,
    hitParticleCount: 6,
    trajectory: 'straight',
    slashMotif: 'pawStamp',
    castSigil: 'pawBurst',
    trailStyle: 'normal',
  },
  bambooClawDagger: {
    particleShape: 'leaf',
    secondaryShape: 'spark',
    particleColor2: '#d9f99d',
    castParticleCount: 4,
    hitParticleCount: 6,
    trajectory: 'straight',
    slashMotif: 'bambooLeaves',
    castSigil: 'natureBloom',
    trailStyle: 'ribbon',
  },
  stoneBearCleaver: {
    particleShape: 'shard',
    secondaryShape: 'smoke',
    particleColor2: '#d6d3d1',
    castParticleCount: 6,
    hitParticleCount: 9,
    trajectory: 'straight',
    slashMotif: 'rockSmash',
    castSigil: 'pawBurst',
    trailStyle: 'normal',
  },
  copperClawBlade: {
    particleShape: 'spark',
    secondaryShape: 'paw',
    particleColor2: '#fed7aa',
    castParticleCount: 5,
    hitParticleCount: 7,
    trajectory: 'straight',
    slashMotif: 'copperClaws',
    castSigil: 'pawBurst',
    trailStyle: 'ribbon',
  },
  thornHedgehogSword: {
    particleShape: 'thorn',
    secondaryShape: 'leaf',
    particleColor2: '#bbf7d0',
    castParticleCount: 5,
    hitParticleCount: 8,
    trajectory: 'straight',
    slashMotif: 'thornSpikes',
    castSigil: 'natureBloom',
    trailStyle: 'dotted',
  },
  ironWolfDagger: {
    particleShape: 'spark',
    secondaryShape: 'bone',
    particleColor2: '#f1f5f9',
    castParticleCount: 4,
    hitParticleCount: 7,
    trajectory: 'straight',
    slashMotif: 'wolfFangs',
    castSigil: 'bowSonic',
    trailStyle: 'ribbon',
  },
  emberPawHatchet: {
    particleShape: 'flame',
    secondaryShape: 'smoke',
    particleColor2: '#fef08a',
    castParticleCount: 6,
    hitParticleCount: 9,
    trajectory: 'straight',
    slashMotif: 'emberFlames',
    castSigil: 'flameVortex',
    trailStyle: 'flame',
  },
  frostWolfFang: {
    particleShape: 'snowflake',
    secondaryShape: 'shard',
    particleColor2: '#e0f2fe',
    castParticleCount: 6,
    hitParticleCount: 9,
    trailParticleEveryMs: 42,
    trajectory: 'accelerate',
    slashMotif: 'frostIcicles',
    castSigil: 'frostHex',
    trailStyle: 'starlight',
  },
  flameFoxOdachi: {
    particleShape: 'flame',
    secondaryShape: 'spark',
    particleColor2: '#fde047',
    castParticleCount: 7,
    hitParticleCount: 10,
    trailParticleEveryMs: 36,
    trajectory: 'sineWave',
    waveAmp: 12,
    waveFreq: 7,
    slashMotif: 'foxfireTails',
    castSigil: 'flameVortex',
    trailStyle: 'flame',
  },
  crimsonBatSickle: {
    particleShape: 'bat',
    secondaryShape: 'bloodDrop',
    particleColor2: '#fda4af',
    castParticleCount: 6,
    hitParticleCount: 9,
    trajectory: 'straight',
    slashMotif: 'bloodBats',
    castSigil: 'voidRift',
    trailStyle: 'ribbon',
  },
  jadeMantisSabers: {
    particleShape: 'leaf',
    secondaryShape: 'shard',
    particleColor2: '#a7f3d0',
    castParticleCount: 5,
    hitParticleCount: 8,
    trajectory: 'straight',
    slashMotif: 'mantisScythes',
    castSigil: 'natureBloom',
    trailStyle: 'ribbon',
  },
  thunderTigerAxe: {
    particleShape: 'bolt',
    secondaryShape: 'spark',
    particleColor2: '#fef9c3',
    castParticleCount: 7,
    hitParticleCount: 11,
    trajectory: 'straight',
    slashMotif: 'thunderArcs',
    castSigil: 'thunderBurst',
    trailStyle: 'electric',
  },
  sakuraFoxKatana: {
    particleShape: 'petal',
    secondaryShape: 'star',
    particleColor2: '#fce7f3',
    castParticleCount: 8,
    hitParticleCount: 10,
    trailParticleEveryMs: 38,
    trajectory: 'sineWave',
    waveAmp: 14,
    waveFreq: 6,
    slashMotif: 'sakuraStorm',
    castSigil: 'natureBloom',
    trailStyle: 'ribbon',
  },
  honeyBadgerHammer: {
    particleShape: 'honey',
    secondaryShape: 'spark',
    particleColor2: '#fef08a',
    castParticleCount: 7,
    hitParticleCount: 11,
    trajectory: 'straight',
    slashMotif: 'honeyHex',
    castSigil: 'honeyPop',
    trailStyle: 'dotted',
  },
  cobaltSharkSaw: {
    particleShape: 'bubble',
    secondaryShape: 'shard',
    particleColor2: '#bae6fd',
    castParticleCount: 6,
    hitParticleCount: 9,
    trajectory: 'straight',
    slashMotif: 'sharkTeeth',
    castSigil: 'bubblePop',
    trailStyle: 'bubble',
  },
  jadeFurryTerra: {
    particleShape: 'rune',
    secondaryShape: 'leaf',
    particleColor2: '#d1fae5',
    castParticleCount: 8,
    hitParticleCount: 11,
    trailParticleEveryMs: 32,
    trajectory: 'accelerate',
    slashMotif: 'terraRunes',
    castSigil: 'magicCircle',
    trailStyle: 'starlight',
  },
  rainbowCatGreatsword: {
    particleShape: 'paw',
    secondaryShape: 'star',
    particleColor2: '#ffffff',
    castParticleCount: 9,
    hitParticleCount: 12,
    trailParticleEveryMs: 30,
    trajectory: 'sineWave',
    waveAmp: 11,
    waveFreq: 8,
    slashMotif: 'rainbowPaws',
    castSigil: 'prismRefract',
    trailStyle: 'rainbow',
  },
  vampireLynxReaper: {
    particleShape: 'bloodDrop',
    secondaryShape: 'bat',
    particleColor2: '#fecdd3',
    castParticleCount: 7,
    hitParticleCount: 11,
    trajectory: 'straight',
    slashMotif: 'vampireTendrils',
    castSigil: 'voidRift',
    trailStyle: 'ribbon',
  },
  phantomPantherKatana: {
    particleShape: 'crescent',
    secondaryShape: 'voidOrb',
    particleColor2: '#f5d0fe',
    castParticleCount: 7,
    hitParticleCount: 10,
    trailParticleEveryMs: 34,
    trajectory: 'accelerate',
    slashMotif: 'shadowRifts',
    castSigil: 'voidRift',
    trailStyle: 'ribbon',
  },
  magmaDragonCleaver: {
    particleShape: 'flame',
    secondaryShape: 'shard',
    particleColor2: '#fde047',
    castParticleCount: 8,
    hitParticleCount: 13,
    trajectory: 'straight',
    slashMotif: 'magmaFissure',
    castSigil: 'flameVortex',
    trailStyle: 'flame',
  },
  auroraWolfClaymore: {
    particleShape: 'prism',
    secondaryShape: 'snowflake',
    particleColor2: '#e0f2fe',
    castParticleCount: 8,
    hitParticleCount: 11,
    trailParticleEveryMs: 34,
    trajectory: 'sineWave',
    waveAmp: 13,
    waveFreq: 5.5,
    slashMotif: 'auroraCurtain',
    castSigil: 'prismRefract',
    trailStyle: 'rainbow',
  },
  astralCatTwinblade: {
    particleShape: 'star',
    secondaryShape: 'paw',
    particleColor2: '#e9d5ff',
    castParticleCount: 8,
    hitParticleCount: 11,
    trailParticleEveryMs: 32,
    trajectory: 'helixTwin',
    waveAmp: 12,
    waveFreq: 8,
    slashMotif: 'astralConstellation',
    castSigil: 'magicCircle',
    trailStyle: 'starlight',
  },
  starFoxZenith: {
    particleShape: 'star',
    secondaryShape: 'prism',
    particleColor2: '#fef08a',
    castParticleCount: 10,
    hitParticleCount: 14,
    trailParticleEveryMs: 26,
    trajectory: 'orbitPulse',
    waveAmp: 14,
    waveFreq: 9,
    slashMotif: 'starZenith',
    castSigil: 'solarFlare',
    trailStyle: 'rainbow',
  },
  celestialTigerZenith: {
    particleShape: 'bolt',
    secondaryShape: 'star',
    particleColor2: '#e0f2fe',
    castParticleCount: 10,
    hitParticleCount: 14,
    trailParticleEveryMs: 26,
    trajectory: 'zigzagBolt',
    waveAmp: 13,
    waveFreq: 10,
    slashMotif: 'tigerLightning',
    castSigil: 'thunderBurst',
    trailStyle: 'electric',
  },
  solarKitsuneExcalibur: {
    particleShape: 'flame',
    secondaryShape: 'star',
    particleColor2: '#fef9c3',
    castParticleCount: 10,
    hitParticleCount: 14,
    trailParticleEveryMs: 28,
    trajectory: 'accelerate',
    slashMotif: 'solarCorona',
    castSigil: 'solarFlare',
    trailStyle: 'flame',
  },
  abyssalWolfBloodblade: {
    particleShape: 'voidOrb',
    secondaryShape: 'bloodDrop',
    particleColor2: '#f43f5e',
    castParticleCount: 9,
    hitParticleCount: 13,
    trajectory: 'straight',
    slashMotif: 'abyssEclipse',
    castSigil: 'voidRift',
    trailStyle: 'ribbon',
  },
  prismaticMeowOmega: {
    particleShape: 'prism',
    secondaryShape: 'paw',
    particleColor2: '#ffffff',
    castParticleCount: 12,
    hitParticleCount: 16,
    trailParticleEveryMs: 24,
    trajectory: 'helixTwin',
    waveAmp: 14,
    waveFreq: 9,
    slashMotif: 'omegaCrown',
    castSigil: 'prismRefract',
    trailStyle: 'rainbow',
  },

  // ==========================================================================
  // RANGER (27 weapons — unique trajectories, muzzle sigils & shaped trails)
  // ==========================================================================
  acornSlingshot: {
    particleShape: 'leaf',
    secondaryShape: 'smoke',
    particleColor2: '#fde68a',
    castParticleCount: 3,
    hitParticleCount: 5,
    trailParticleEveryMs: 75,
    trajectory: 'lobArc',
    castSigil: 'natureBloom',
    trailStyle: 'dotted',
  },
  pineconeSling: {
    particleShape: 'thorn',
    secondaryShape: 'leaf',
    particleColor2: '#d9f99d',
    castParticleCount: 4,
    hitParticleCount: 6,
    trailParticleEveryMs: 70,
    trajectory: 'lobArc',
    castSigil: 'natureBloom',
    trailStyle: 'dotted',
  },
  oakRabbitBow: {
    particleShape: 'feather',
    secondaryShape: 'leaf',
    particleColor2: '#fef3c7',
    castParticleCount: 4,
    hitParticleCount: 6,
    trailParticleEveryMs: 55,
    trajectory: 'straight',
    castSigil: 'bowSonic',
    trailStyle: 'ribbon',
  },
  pebbleBounceSling: {
    particleShape: 'shard',
    secondaryShape: 'spark',
    particleColor2: '#e2e8f0',
    castParticleCount: 4,
    hitParticleCount: 6,
    trailParticleEveryMs: 65,
    trajectory: 'straight',
    castSigil: 'pawBurst',
    trailStyle: 'dotted',
  },
  barkBlunderbuss: {
    particleShape: 'smoke',
    secondaryShape: 'leaf',
    particleColor2: '#fdba74',
    castParticleCount: 7,
    hitParticleCount: 6,
    trailParticleEveryMs: 70,
    trajectory: 'straight',
    castSigil: 'shotgunCone',
    trailStyle: 'normal',
  },
  scrapFerretPistol: {
    particleShape: 'spark',
    secondaryShape: 'smoke',
    particleColor2: '#fef08a',
    castParticleCount: 3,
    hitParticleCount: 5,
    trailParticleEveryMs: 60,
    trajectory: 'straight',
    castSigil: 'shotgunCone',
    trailStyle: 'normal',
  },
  emberAcornLauncher: {
    particleShape: 'flame',
    secondaryShape: 'smoke',
    particleColor2: '#fde047',
    castParticleCount: 6,
    hitParticleCount: 11,
    trailParticleEveryMs: 40,
    trajectory: 'lobArc',
    castSigil: 'flameVortex',
    trailStyle: 'flame',
  },
  fluffShotgun: {
    particleShape: 'paw',
    secondaryShape: 'smoke',
    particleColor2: '#fff1f2',
    castParticleCount: 7,
    hitParticleCount: 6,
    trailParticleEveryMs: 65,
    trajectory: 'straight',
    castSigil: 'shotgunCone',
    trailStyle: 'dotted',
  },
  starFoxBow: {
    particleShape: 'star',
    secondaryShape: 'spark',
    particleColor2: '#fef9c3',
    castParticleCount: 6,
    hitParticleCount: 9,
    trailParticleEveryMs: 36,
    trajectory: 'accelerate',
    castSigil: 'bowSonic',
    trailStyle: 'starlight',
  },
  confettiSmg: {
    particleShape: 'confetti',
    secondaryShape: 'star',
    particleColor2: '#f472b6',
    castParticleCount: 4,
    hitParticleCount: 7,
    trailParticleEveryMs: 42,
    trajectory: 'sineWave',
    waveAmp: 8,
    waveFreq: 11,
    castSigil: 'confettiPop',
    trailStyle: 'rainbow',
  },
  frostHareCrossbow: {
    particleShape: 'snowflake',
    secondaryShape: 'shard',
    particleColor2: '#e0f2fe',
    castParticleCount: 5,
    hitParticleCount: 8,
    trailParticleEveryMs: 45,
    trajectory: 'sineWave',
    waveAmp: 10,
    waveFreq: 8,
    castSigil: 'frostHex',
    trailStyle: 'starlight',
  },
  boomerangShibaDisc: {
    particleShape: 'paw',
    secondaryShape: 'spark',
    particleColor2: '#fef3c7',
    castParticleCount: 5,
    hitParticleCount: 8,
    trailParticleEveryMs: 38,
    trajectory: 'boomerang',
    castSigil: 'pawBurst',
    trailStyle: 'ribbon',
  },
  honeybeeMinigun: {
    particleShape: 'honey',
    secondaryShape: 'spark',
    particleColor2: '#fef08a',
    castParticleCount: 3,
    hitParticleCount: 6,
    trailParticleEveryMs: 45,
    trajectory: 'sineWave',
    waveAmp: 9,
    waveFreq: 14,
    castSigil: 'honeyPop',
    trailStyle: 'dotted',
  },
  pumpkinCatMortar: {
    particleShape: 'flame',
    secondaryShape: 'bat',
    particleColor2: '#fde047',
    castParticleCount: 7,
    hitParticleCount: 13,
    trailParticleEveryMs: 36,
    trajectory: 'lobArc',
    castSigil: 'flameVortex',
    trailStyle: 'flame',
  },
  cobaltLynxCarbine: {
    particleShape: 'spark',
    secondaryShape: 'shard',
    particleColor2: '#bae6fd',
    castParticleCount: 5,
    hitParticleCount: 8,
    trailParticleEveryMs: 38,
    trajectory: 'accelerate',
    castSigil: 'railCoil',
    trailStyle: 'ribbon',
  },
  thunderCheetahRifle: {
    particleShape: 'bolt',
    secondaryShape: 'spark',
    particleColor2: '#fefce8',
    castParticleCount: 8,
    hitParticleCount: 12,
    trailParticleEveryMs: 28,
    trajectory: 'zigzagBolt',
    waveAmp: 12,
    waveFreq: 14,
    castSigil: 'thunderBurst',
    trailStyle: 'electric',
  },
  rainbowGatling: {
    particleShape: 'confetti',
    secondaryShape: 'star',
    particleColor2: '#38bdf8',
    castParticleCount: 4,
    hitParticleCount: 7,
    trailParticleEveryMs: 36,
    trajectory: 'straight',
    castSigil: 'confettiPop',
    trailStyle: 'rainbow',
  },
  crimsonWolfScattergun: {
    particleShape: 'bloodDrop',
    secondaryShape: 'spark',
    particleColor2: '#fecdd3',
    castParticleCount: 9,
    hitParticleCount: 8,
    trailParticleEveryMs: 55,
    trajectory: 'straight',
    castSigil: 'shotgunCone',
    trailStyle: 'flame',
  },
  plasmaOtterLauncher: {
    particleShape: 'bubble',
    secondaryShape: 'spark',
    particleColor2: '#a5f3fc',
    castParticleCount: 8,
    hitParticleCount: 14,
    trailParticleEveryMs: 32,
    trajectory: 'helixTwin',
    waveAmp: 12,
    waveFreq: 9,
    castSigil: 'bubblePop',
    trailStyle: 'bubble',
  },
  moonlightDeerLongbow: {
    particleShape: 'crescent',
    secondaryShape: 'star',
    particleColor2: '#e0e7ff',
    castParticleCount: 7,
    hitParticleCount: 10,
    trailParticleEveryMs: 32,
    trajectory: 'accelerate',
    castSigil: 'bowSonic',
    trailStyle: 'starlight',
  },
  ricochetFerretSMG: {
    particleShape: 'spark',
    secondaryShape: 'prism',
    particleColor2: '#67e8f9',
    castParticleCount: 4,
    hitParticleCount: 7,
    trailParticleEveryMs: 40,
    trajectory: 'zigzagBolt',
    waveAmp: 7,
    waveFreq: 13,
    castSigil: 'railCoil',
    trailStyle: 'electric',
  },
  solarFoxRailgun: {
    particleShape: 'flame',
    secondaryShape: 'star',
    particleColor2: '#fef08a',
    castParticleCount: 9,
    hitParticleCount: 13,
    trailParticleEveryMs: 26,
    trajectory: 'accelerate',
    castSigil: 'solarFlare',
    trailStyle: 'flame',
  },
  nebulaPrismCannon: {
    particleShape: 'prism',
    secondaryShape: 'star',
    particleColor2: '#f5d0fe',
    castParticleCount: 10,
    hitParticleCount: 14,
    trailParticleEveryMs: 24,
    trajectory: 'straight',
    castSigil: 'prismRefract',
    trailStyle: 'rainbow',
  },
  sdmgSpaceDolphin: {
    particleShape: 'bubble',
    secondaryShape: 'star',
    particleColor2: '#e0f2fe',
    castParticleCount: 5,
    hitParticleCount: 8,
    trailParticleEveryMs: 34,
    trajectory: 'sineWave',
    waveAmp: 7,
    waveFreq: 12,
    castSigil: 'bubblePop',
    trailStyle: 'starlight',
  },
  phantasmFoxBow: {
    particleShape: 'star',
    secondaryShape: 'crescent',
    particleColor2: '#ccfbf1',
    castParticleCount: 8,
    hitParticleCount: 11,
    trailParticleEveryMs: 28,
    trajectory: 'helixTwin',
    waveAmp: 13,
    waveFreq: 9,
    castSigil: 'bowSonic',
    trailStyle: 'starlight',
  },
  supernovaBearBazooka: {
    particleShape: 'flame',
    secondaryShape: 'star',
    particleColor2: '#fef9c3',
    castParticleCount: 11,
    hitParticleCount: 18,
    trailParticleEveryMs: 26,
    trajectory: 'lobArc',
    castSigil: 'solarFlare',
    trailStyle: 'flame',
  },
  auroraRailPrism: {
    particleShape: 'prism',
    secondaryShape: 'bolt',
    particleColor2: '#e0f2fe',
    castParticleCount: 11,
    hitParticleCount: 15,
    trailParticleEveryMs: 22,
    trajectory: 'straight',
    castSigil: 'railCoil',
    trailStyle: 'rainbow',
  },

  // ==========================================================================
  // MAGE (27 weapons — arcane circles, elemental trajectories & spell bursts)
  // ==========================================================================
  pawGlowWand: {
    particleShape: 'paw',
    secondaryShape: 'star',
    particleColor2: '#fef9c3',
    castParticleCount: 5,
    hitParticleCount: 7,
    trailParticleEveryMs: 46,
    trajectory: 'orbitPulse',
    waveAmp: 9,
    waveFreq: 8,
    castSigil: 'pawBurst',
    trailStyle: 'starlight',
  },
  amberSparkWand: {
    particleShape: 'flame',
    secondaryShape: 'spark',
    particleColor2: '#fef08a',
    castParticleCount: 5,
    hitParticleCount: 7,
    trailParticleEveryMs: 44,
    trajectory: 'sineWave',
    waveAmp: 10,
    waveFreq: 9,
    castSigil: 'flameVortex',
    trailStyle: 'flame',
  },
  dewdropOtterWand: {
    particleShape: 'bubble',
    secondaryShape: 'spark',
    particleColor2: '#e0f2fe',
    castParticleCount: 5,
    hitParticleCount: 8,
    trailParticleEveryMs: 42,
    trajectory: 'sineWave',
    waveAmp: 11,
    waveFreq: 7,
    castSigil: 'bubblePop',
    trailStyle: 'bubble',
  },
  leafSquirrelTome: {
    particleShape: 'leaf',
    secondaryShape: 'petal',
    particleColor2: '#bbf7d0',
    castParticleCount: 6,
    hitParticleCount: 8,
    trailParticleEveryMs: 44,
    trajectory: 'sineWave',
    waveAmp: 13,
    waveFreq: 6.5,
    castSigil: 'natureBloom',
    trailStyle: 'ribbon',
  },
  glowShroomOrb: {
    particleShape: 'rune',
    secondaryShape: 'bubble',
    particleColor2: '#ddd6fe',
    castParticleCount: 6,
    hitParticleCount: 9,
    trailParticleEveryMs: 42,
    trajectory: 'orbitPulse',
    waveAmp: 11,
    waveFreq: 7,
    castSigil: 'magicCircle',
    trailStyle: 'dotted',
  },
  staticBunnyWand: {
    particleShape: 'bolt',
    secondaryShape: 'spark',
    particleColor2: '#fef9c3',
    castParticleCount: 6,
    hitParticleCount: 9,
    trailParticleEveryMs: 36,
    trajectory: 'zigzagBolt',
    waveAmp: 10,
    waveFreq: 14,
    castSigil: 'thunderBurst',
    trailStyle: 'electric',
  },
  pebbleRuneStaff: {
    particleShape: 'rune',
    secondaryShape: 'shard',
    particleColor2: '#fde68a',
    castParticleCount: 6,
    hitParticleCount: 9,
    trailParticleEveryMs: 42,
    trajectory: 'accelerate',
    castSigil: 'magicCircle',
    trailStyle: 'dotted',
  },
  bubbleWaterTome: {
    particleShape: 'bubble',
    secondaryShape: 'star',
    particleColor2: '#cffafe',
    castParticleCount: 7,
    hitParticleCount: 9,
    trailParticleEveryMs: 38,
    trajectory: 'sineWave',
    waveAmp: 12,
    waveFreq: 8,
    castSigil: 'bubblePop',
    trailStyle: 'bubble',
  },
  frostFoxScepter: {
    particleShape: 'snowflake',
    secondaryShape: 'shard',
    particleColor2: '#e0f2fe',
    castParticleCount: 7,
    hitParticleCount: 10,
    trailParticleEveryMs: 36,
    trajectory: 'accelerate',
    castSigil: 'frostHex',
    trailStyle: 'starlight',
  },
  starfallFoxStaff: {
    particleShape: 'star',
    secondaryShape: 'flame',
    particleColor2: '#fef08a',
    castParticleCount: 8,
    hitParticleCount: 13,
    trailParticleEveryMs: 30,
    trajectory: 'straight',
    castSigil: 'solarFlare',
    trailStyle: 'starlight',
  },
  willOWispOrb: {
    particleShape: 'flame',
    secondaryShape: 'voidOrb',
    particleColor2: '#a5f3fc',
    castParticleCount: 7,
    hitParticleCount: 10,
    trailParticleEveryMs: 36,
    trajectory: 'orbitPulse',
    waveAmp: 13,
    waveFreq: 7.5,
    castSigil: 'flameVortex',
    trailStyle: 'flame',
  },
  emeraldVineTome: {
    particleShape: 'leaf',
    secondaryShape: 'thorn',
    particleColor2: '#86efac',
    castParticleCount: 7,
    hitParticleCount: 10,
    trailParticleEveryMs: 36,
    trajectory: 'helixTwin',
    waveAmp: 13,
    waveFreq: 8,
    castSigil: 'natureBloom',
    trailStyle: 'ribbon',
  },
  sparkLynxStaff: {
    particleShape: 'bolt',
    secondaryShape: 'star',
    particleColor2: '#bae6fd',
    castParticleCount: 7,
    hitParticleCount: 11,
    trailParticleEveryMs: 32,
    trajectory: 'zigzagBolt',
    waveAmp: 11,
    waveFreq: 15,
    castSigil: 'thunderBurst',
    trailStyle: 'electric',
  },
  crystalPinballOrb: {
    particleShape: 'prism',
    secondaryShape: 'shard',
    particleColor2: '#f5d0fe',
    castParticleCount: 7,
    hitParticleCount: 11,
    trailParticleEveryMs: 34,
    trajectory: 'zigzagBolt',
    waveAmp: 9,
    waveFreq: 11,
    castSigil: 'prismRefract',
    trailStyle: 'starlight',
  },
  crimsonMeteorTome: {
    particleShape: 'flame',
    secondaryShape: 'bloodDrop',
    particleColor2: '#fca5a5',
    castParticleCount: 9,
    hitParticleCount: 15,
    trailParticleEveryMs: 28,
    trajectory: 'straight',
    castSigil: 'magicCircle',
    trailStyle: 'flame',
  },
  thunderCatStaff: {
    particleShape: 'bolt',
    secondaryShape: 'paw',
    particleColor2: '#fef08a',
    castParticleCount: 8,
    hitParticleCount: 12,
    trailParticleEveryMs: 30,
    trajectory: 'zigzagBolt',
    waveAmp: 13,
    waveFreq: 15,
    castSigil: 'thunderBurst',
    trailStyle: 'electric',
  },
  blackHoleYarnTome: {
    particleShape: 'voidOrb',
    secondaryShape: 'rune',
    particleColor2: '#e879f9',
    castParticleCount: 9,
    hitParticleCount: 13,
    trailParticleEveryMs: 32,
    trajectory: 'orbitPulse',
    waveAmp: 10,
    waveFreq: 6,
    castSigil: 'voidRift',
    trailStyle: 'ribbon',
  },
  razorpineSnowTome: {
    particleShape: 'snowflake',
    secondaryShape: 'thorn',
    particleColor2: '#cffafe',
    castParticleCount: 7,
    hitParticleCount: 9,
    trailParticleEveryMs: 34,
    trajectory: 'zigzagBolt',
    waveAmp: 8,
    waveFreq: 12,
    castSigil: 'frostHex',
    trailStyle: 'dotted',
  },
  nebulaArcanumOrb: {
    particleShape: 'star',
    secondaryShape: 'voidOrb',
    particleColor2: '#f0abfc',
    castParticleCount: 9,
    hitParticleCount: 13,
    trailParticleEveryMs: 28,
    trajectory: 'helixTwin',
    waveAmp: 14,
    waveFreq: 8.5,
    castSigil: 'magicCircle',
    trailStyle: 'starlight',
  },
  cometKitsuneStaff: {
    particleShape: 'flame',
    secondaryShape: 'star',
    particleColor2: '#bae6fd',
    castParticleCount: 10,
    hitParticleCount: 15,
    trailParticleEveryMs: 26,
    trajectory: 'accelerate',
    castSigil: 'solarFlare',
    trailStyle: 'starlight',
  },
  prismaticBounceOrb: {
    particleShape: 'prism',
    secondaryShape: 'bubble',
    particleColor2: '#ffffff',
    castParticleCount: 9,
    hitParticleCount: 13,
    trailParticleEveryMs: 28,
    trajectory: 'helixTwin',
    waveAmp: 12,
    waveFreq: 9,
    castSigil: 'prismRefract',
    trailStyle: 'rainbow',
  },
  voidVortexStaff: {
    particleShape: 'voidOrb',
    secondaryShape: 'crescent',
    particleColor2: '#c084fc',
    castParticleCount: 10,
    hitParticleCount: 14,
    trailParticleEveryMs: 28,
    trajectory: 'orbitPulse',
    waveAmp: 12,
    waveFreq: 7,
    castSigil: 'voidRift',
    trailStyle: 'ribbon',
  },
  lastPrismCodex: {
    particleShape: 'prism',
    secondaryShape: 'star',
    particleColor2: '#ffffff',
    castParticleCount: 12,
    hitParticleCount: 16,
    trailParticleEveryMs: 22,
    trajectory: 'straight',
    castSigil: 'prismRefract',
    trailStyle: 'rainbow',
  },
  lunarFlareFoxTome: {
    particleShape: 'crescent',
    secondaryShape: 'star',
    particleColor2: '#a5f3fc',
    castParticleCount: 11,
    hitParticleCount: 16,
    trailParticleEveryMs: 24,
    trajectory: 'accelerate',
    castSigil: 'magicCircle',
    trailStyle: 'starlight',
  },
  stormEmperorScepter: {
    particleShape: 'bolt',
    secondaryShape: 'rune',
    particleColor2: '#fef08a',
    castParticleCount: 11,
    hitParticleCount: 16,
    trailParticleEveryMs: 24,
    trajectory: 'zigzagBolt',
    waveAmp: 14,
    waveFreq: 16,
    castSigil: 'thunderBurst',
    trailStyle: 'electric',
  },
  cosmicSingularityOrb: {
    particleShape: 'voidOrb',
    secondaryShape: 'star',
    particleColor2: '#38bdf8',
    castParticleCount: 12,
    hitParticleCount: 17,
    trailParticleEveryMs: 24,
    trajectory: 'orbitPulse',
    waveAmp: 14,
    waveFreq: 8,
    castSigil: 'voidRift',
    trailStyle: 'starlight',
  },
  celestialPrismScepter: {
    particleShape: 'prism',
    secondaryShape: 'rune',
    particleColor2: '#fef08a',
    castParticleCount: 13,
    hitParticleCount: 18,
    trailParticleEveryMs: 20,
    trajectory: 'straight',
    castSigil: 'prismRefract',
    trailStyle: 'rainbow',
  },

  // ==========================================================================
  // SUMMONER — 9 WHIPS (unique crack sigils & lash particles)
  // ==========================================================================
  leatherPawWhip: {
    particleShape: 'paw',
    secondaryShape: 'spark',
    particleColor2: '#fde68a',
    castParticleCount: 5,
    hitParticleCount: 7,
    trajectory: 'straight',
    castSigil: 'pawBurst',
    trailStyle: 'normal',
  },
  snapthornVineWhip: {
    particleShape: 'thorn',
    secondaryShape: 'leaf',
    particleColor2: '#bef264',
    castParticleCount: 6,
    hitParticleCount: 9,
    trajectory: 'straight',
    castSigil: 'natureBloom',
    trailStyle: 'ribbon',
  },
  spinalBoneWhip: {
    particleShape: 'bone',
    secondaryShape: 'shard',
    particleColor2: '#f5f5f4',
    castParticleCount: 6,
    hitParticleCount: 9,
    trajectory: 'straight',
    castSigil: 'bowSonic',
    trailStyle: 'dotted',
  },
  firecrackerFoxWhip: {
    particleShape: 'flame',
    secondaryShape: 'confetti',
    particleColor2: '#fef08a',
    castParticleCount: 8,
    hitParticleCount: 12,
    trajectory: 'straight',
    castSigil: 'flameVortex',
    trailStyle: 'flame',
  },
  coolFrostWhip: {
    particleShape: 'snowflake',
    secondaryShape: 'shard',
    particleColor2: '#e0f2fe',
    castParticleCount: 7,
    hitParticleCount: 10,
    trajectory: 'straight',
    castSigil: 'frostHex',
    trailStyle: 'starlight',
  },
  durendalHolyWhip: {
    particleShape: 'star',
    secondaryShape: 'spark',
    particleColor2: '#fef9c3',
    castParticleCount: 8,
    hitParticleCount: 11,
    trajectory: 'straight',
    castSigil: 'solarFlare',
    trailStyle: 'starlight',
  },
  darkHarvestShadowWhip: {
    particleShape: 'voidOrb',
    secondaryShape: 'crescent',
    particleColor2: '#e9d5ff',
    castParticleCount: 9,
    hitParticleCount: 12,
    trajectory: 'straight',
    castSigil: 'voidRift',
    trailStyle: 'ribbon',
  },
  morningStarWhip: {
    particleShape: 'spark',
    secondaryShape: 'star',
    particleColor2: '#fed7aa',
    castParticleCount: 9,
    hitParticleCount: 13,
    trajectory: 'straight',
    castSigil: 'solarFlare',
    trailStyle: 'flame',
  },
  kaleidoscopePrismWhip: {
    particleShape: 'prism',
    secondaryShape: 'star',
    particleColor2: '#ffffff',
    castParticleCount: 11,
    hitParticleCount: 15,
    trajectory: 'straight',
    castSigil: 'prismRefract',
    trailStyle: 'rainbow',
  },

  // ==========================================================================
  // SUMMONER — 27 SUMMON STAVES (species-matched summon circles & particles)
  // ==========================================================================
  finchStaff: {
    particleShape: 'feather',
    secondaryShape: 'leaf',
    particleColor2: '#fef3c7',
    castParticleCount: 7,
    hitParticleCount: 6,
    trailParticleEveryMs: 65,
    trajectory: 'straight',
    castSigil: 'summonRing',
    trailStyle: 'dotted',
  },
  fluffSlimeStaff: {
    particleShape: 'bubble',
    secondaryShape: 'paw',
    particleColor2: '#bae6fd',
    castParticleCount: 7,
    hitParticleCount: 6,
    trailParticleEveryMs: 65,
    trajectory: 'lobArc',
    castSigil: 'bubblePop',
    trailStyle: 'bubble',
  },
  honeyBeeStaff: {
    particleShape: 'honey',
    secondaryShape: 'spark',
    particleColor2: '#fef08a',
    castParticleCount: 7,
    hitParticleCount: 7,
    trailParticleEveryMs: 55,
    trajectory: 'sineWave',
    waveAmp: 8,
    waveFreq: 12,
    castSigil: 'honeyPop',
    trailStyle: 'dotted',
  },
  owlWhistleStaff: {
    particleShape: 'feather',
    secondaryShape: 'crescent',
    particleColor2: '#e2e8f0',
    castParticleCount: 7,
    hitParticleCount: 7,
    trailParticleEveryMs: 55,
    trajectory: 'sineWave',
    waveAmp: 9,
    waveFreq: 7,
    castSigil: 'summonRing',
    trailStyle: 'ribbon',
  },
  blueJayStaff: {
    particleShape: 'feather',
    secondaryShape: 'spark',
    particleColor2: '#bae6fd',
    castParticleCount: 7,
    hitParticleCount: 7,
    trailParticleEveryMs: 52,
    trajectory: 'accelerate',
    castSigil: 'summonRing',
    trailStyle: 'ribbon',
  },
  berrySlimeStaff: {
    particleShape: 'bubble',
    secondaryShape: 'petal',
    particleColor2: '#fbcfe8',
    castParticleCount: 7,
    hitParticleCount: 7,
    trailParticleEveryMs: 58,
    trajectory: 'lobArc',
    castSigil: 'bubblePop',
    trailStyle: 'bubble',
  },
  lavaPupStaff: {
    particleShape: 'flame',
    secondaryShape: 'paw',
    particleColor2: '#fde047',
    castParticleCount: 8,
    hitParticleCount: 9,
    trailParticleEveryMs: 44,
    trajectory: 'straight',
    castSigil: 'flameVortex',
    trailStyle: 'flame',
  },
  frostBunnyStaff: {
    particleShape: 'snowflake',
    secondaryShape: 'paw',
    particleColor2: '#e0f2fe',
    castParticleCount: 8,
    hitParticleCount: 8,
    trailParticleEveryMs: 48,
    trajectory: 'lobArc',
    castSigil: 'frostHex',
    trailStyle: 'starlight',
  },
  nightBatStaff: {
    particleShape: 'bat',
    secondaryShape: 'crescent',
    particleColor2: '#ddd6fe',
    castParticleCount: 8,
    hitParticleCount: 8,
    trailParticleEveryMs: 50,
    trajectory: 'sineWave',
    waveAmp: 10,
    waveFreq: 9,
    castSigil: 'summonRing',
    trailStyle: 'ribbon',
  },
  crimsonBatStaff: {
    particleShape: 'bat',
    secondaryShape: 'bloodDrop',
    particleColor2: '#fda4af',
    castParticleCount: 8,
    hitParticleCount: 9,
    trailParticleEveryMs: 48,
    trajectory: 'sineWave',
    waveAmp: 11,
    waveFreq: 9.5,
    castSigil: 'voidRift',
    trailStyle: 'ribbon',
  },
  shadowRavenStaff: {
    particleShape: 'feather',
    secondaryShape: 'voidOrb',
    particleColor2: '#c084fc',
    castParticleCount: 8,
    hitParticleCount: 9,
    trailParticleEveryMs: 46,
    trajectory: 'accelerate',
    castSigil: 'voidRift',
    trailStyle: 'ribbon',
  },
  starMothStaff: {
    particleShape: 'star',
    secondaryShape: 'petal',
    particleColor2: '#fef08a',
    castParticleCount: 9,
    hitParticleCount: 9,
    trailParticleEveryMs: 42,
    trajectory: 'orbitPulse',
    waveAmp: 11,
    waveFreq: 8,
    castSigil: 'summonRing',
    trailStyle: 'starlight',
  },
  spiritBladeStaff: {
    particleShape: 'shard',
    secondaryShape: 'spark',
    particleColor2: '#cffafe',
    castParticleCount: 8,
    hitParticleCount: 10,
    trailParticleEveryMs: 40,
    trajectory: 'accelerate',
    castSigil: 'summonRing',
    trailStyle: 'ribbon',
  },
  frostKunaiStaff: {
    particleShape: 'snowflake',
    secondaryShape: 'shard',
    particleColor2: '#e0f2fe',
    castParticleCount: 8,
    hitParticleCount: 10,
    trailParticleEveryMs: 38,
    trajectory: 'accelerate',
    castSigil: 'frostHex',
    trailStyle: 'starlight',
  },
  jadeFangBladeStaff: {
    particleShape: 'shard',
    secondaryShape: 'leaf',
    particleColor2: '#a7f3d0',
    castParticleCount: 9,
    hitParticleCount: 10,
    trailParticleEveryMs: 38,
    trajectory: 'helixTwin',
    waveAmp: 10,
    waveFreq: 9,
    castSigil: 'natureBloom',
    trailStyle: 'ribbon',
  },
  solarChakramStaff: {
    particleShape: 'flame',
    secondaryShape: 'crescent',
    particleColor2: '#fef08a',
    castParticleCount: 9,
    hitParticleCount: 11,
    trailParticleEveryMs: 36,
    trajectory: 'boomerang',
    castSigil: 'solarFlare',
    trailStyle: 'flame',
  },
  foxFireWispStaff: {
    particleShape: 'flame',
    secondaryShape: 'rune',
    particleColor2: '#fed7aa',
    castParticleCount: 9,
    hitParticleCount: 11,
    trailParticleEveryMs: 36,
    trajectory: 'orbitPulse',
    waveAmp: 12,
    waveFreq: 7.5,
    castSigil: 'flameVortex',
    trailStyle: 'flame',
  },
  thunderCloudCatStaff: {
    particleShape: 'bolt',
    secondaryShape: 'paw',
    particleColor2: '#fef9c3',
    castParticleCount: 9,
    hitParticleCount: 11,
    trailParticleEveryMs: 34,
    trajectory: 'zigzagBolt',
    waveAmp: 11,
    waveFreq: 14,
    castSigil: 'thunderBurst',
    trailStyle: 'electric',
  },
  miniStarshipStaff: {
    particleShape: 'spark',
    secondaryShape: 'star',
    particleColor2: '#7dd3fc',
    castParticleCount: 9,
    hitParticleCount: 11,
    trailParticleEveryMs: 34,
    trajectory: 'accelerate',
    castSigil: 'railCoil',
    trailStyle: 'electric',
  },
  crystalTurretStaff: {
    particleShape: 'shard',
    secondaryShape: 'prism',
    particleColor2: '#f5d0fe',
    castParticleCount: 9,
    hitParticleCount: 11,
    trailParticleEveryMs: 34,
    trajectory: 'straight',
    castSigil: 'prismRefract',
    trailStyle: 'starlight',
  },
  moonlightTotemStaff: {
    particleShape: 'crescent',
    secondaryShape: 'rune',
    particleColor2: '#e0e7ff',
    castParticleCount: 10,
    hitParticleCount: 12,
    trailParticleEveryMs: 34,
    trajectory: 'orbitPulse',
    waveAmp: 12,
    waveFreq: 7,
    castSigil: 'summonRing',
    trailStyle: 'starlight',
  },
  prismSaberStaff: {
    particleShape: 'prism',
    secondaryShape: 'shard',
    particleColor2: '#ffffff',
    castParticleCount: 10,
    hitParticleCount: 13,
    trailParticleEveryMs: 30,
    trajectory: 'accelerate',
    castSigil: 'prismRefract',
    trailStyle: 'rainbow',
  },
  jadeSerpentDragonStaff: {
    particleShape: 'rune',
    secondaryShape: 'leaf',
    particleColor2: '#a7f3d0',
    castParticleCount: 11,
    hitParticleCount: 13,
    trailParticleEveryMs: 30,
    trajectory: 'sineWave',
    waveAmp: 14,
    waveFreq: 7,
    castSigil: 'summonRing',
    trailStyle: 'ribbon',
  },
  stardustDragonStaff: {
    particleShape: 'star',
    secondaryShape: 'spark',
    particleColor2: '#bae6fd',
    castParticleCount: 12,
    hitParticleCount: 15,
    trailParticleEveryMs: 26,
    trajectory: 'helixTwin',
    waveAmp: 14,
    waveFreq: 8,
    castSigil: 'summonRing',
    trailStyle: 'starlight',
  },
  abyssalDragonStaff: {
    particleShape: 'voidOrb',
    secondaryShape: 'flame',
    particleColor2: '#e879f9',
    castParticleCount: 12,
    hitParticleCount: 15,
    trailParticleEveryMs: 26,
    trajectory: 'sineWave',
    waveAmp: 14,
    waveFreq: 8,
    castSigil: 'voidRift',
    trailStyle: 'ribbon',
  },
  starlightValkyrieStaff: {
    particleShape: 'feather',
    secondaryShape: 'star',
    particleColor2: '#fef08a',
    castParticleCount: 12,
    hitParticleCount: 15,
    trailParticleEveryMs: 26,
    trajectory: 'accelerate',
    castSigil: 'solarFlare',
    trailStyle: 'starlight',
  },
  furryTerraprisma: {
    particleShape: 'prism',
    secondaryShape: 'star',
    particleColor2: '#ffffff',
    castParticleCount: 14,
    hitParticleCount: 17,
    trailParticleEveryMs: 22,
    trajectory: 'helixTwin',
    waveAmp: 14,
    waveFreq: 9,
    castSigil: 'prismRefract',
    trailStyle: 'rainbow',
  },

  // ==========================================================================
  // EPIC QUIRK WEAPONS (4 signature action-roguelike quirk weapons)
  // ==========================================================================
  aegisBoomerangShield: {
    particleShape: 'star',
    secondaryShape: 'spark',
    particleColor2: '#fef9c3',
    castParticleCount: 8,
    hitParticleCount: 12,
    trailParticleEveryMs: 30,
    trajectory: 'boomerang',
    slashMotif: 'solarCorona',
    castSigil: 'solarFlare',
    trailStyle: 'starlight',
  },
  shadowGrappleClaw: {
    particleShape: 'crescent',
    secondaryShape: 'voidOrb',
    particleColor2: '#e0f2fe',
    castParticleCount: 7,
    hitParticleCount: 11,
    trailParticleEveryMs: 32,
    trajectory: 'accelerate',
    slashMotif: 'shadowRifts',
    castSigil: 'voidRift',
    trailStyle: 'ribbon',
  },
  neonTurboSkateboard: {
    particleShape: 'spark',
    secondaryShape: 'confetti',
    particleColor2: '#f0abfc',
    castParticleCount: 8,
    hitParticleCount: 12,
    trailParticleEveryMs: 28,
    trajectory: 'accelerate',
    slashMotif: 'auroraCurtain',
    castSigil: 'thunderBurst',
    trailStyle: 'electric',
  },
  polaroidFlashCamera: {
    particleShape: 'star',
    secondaryShape: 'confetti',
    particleColor2: '#fef9c3',
    castParticleCount: 9,
    hitParticleCount: 13,
    trailParticleEveryMs: 30,
    trajectory: 'straight',
    castSigil: 'confettiPop',
    trailStyle: 'starlight',
  },
  ...WARRIOR_EXTRA_VFX,
  ...RANGER_EXTRA_VFX,
  ...MAGE_EXTRA_VFX,
  ...SUMMONER_EXTRA_VFX,
  ...STUDENT_VFX,
  }
);

const DEFAULT_WEAPON_VFX_PROFILE: WeaponVfxProfile = {
  particleShape: 'spark',
  secondaryShape: 'star',
  particleColor2: '#ffffff',
  castParticleCount: 5,
  hitParticleCount: 8,
  trailParticleEveryMs: 50,
  trajectory: 'straight',
  castSigil: 'none',
  trailStyle: 'normal',
};

/**
 * Returns the handcrafted signature VFX profile for any weapon ID, with a safe fallback.
 */
export function getWeaponVfxProfile(weaponId: string): WeaponVfxProfile {
  return Object.prototype.hasOwnProperty.call(WEAPON_VFX_PROFILES, weaponId)
    ? WEAPON_VFX_PROFILES[weaponId]
    : DEFAULT_WEAPON_VFX_PROFILE;
}

// ============================================================================
// 6. WEAPON RARITY VISUAL ESCALATION (ZERO shadowBlur, PURE INTEGER fillRect)
//    Legendary (Gold) > Epic (Purple) > Fine/Rare (Blue) > Common (Clean)
// ============================================================================

function normalizeRarityTier(rarity?: WeaponRarity | 'rare'): 'common' | 'rare' | 'epic' | 'legendary' {
  if (rarity === 'legendary') return 'legendary';
  if (rarity === 'epic') return 'epic';
  if (rarity === 'fine' || rarity === 'rare') return 'rare';
  return 'common';
}

function getHeldWeaponTipDistance(weaponShape: string): number {
  if (
    weaponShape === 'greatsword' ||
    weaponShape === 'staff' ||
    weaponShape === 'whip' ||
    weaponShape === 'broom' ||
    weaponShape === 'umbrella'
  ) {
    return 32;
  }
  if (
    weaponShape === 'gatling' ||
    weaponShape === 'rifle' ||
    weaponShape === 'cannon' ||
    weaponShape === 'katana' ||
    weaponShape === 'guitar' ||
    weaponShape === 'summonStaff'
  ) {
    return 28;
  }
  if (
    weaponShape === 'ball' ||
    weaponShape === 'fruit' ||
    weaponShape === 'orb' ||
    weaponShape === 'book' ||
    weaponShape === 'flask'
  ) {
    return 15;
  }
  if (weaponShape === 'dagger' || weaponShape === 'chalk' || weaponShape === 'whistle') {
    return 20;
  }
  return 25;
}

/**
 * Renders crisp, bounded 16-bit rarity ambient motes/glints on the player's held weapon.
 * Uses strictly integer `fillRect` primitives with ZERO `shadowBlur`.
 */
export function drawEquippedWeaponRarityAura(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  aimAngle: number,
  rarity: WeaponRarity | 'rare' | undefined,
  weaponShape: string,
  now: number,
  recoil = 0,
  swingOffset = 0,
  isSwinging = false
): void {
  const tier = normalizeRarityTier(rarity);
  if (tier === 'common') return;

  const ang = aimAngle + swingOffset;
  const cosA = Math.cos(ang);
  const sinA = Math.sin(ang);
  const perpX = -sinA;
  const perpY = cosA;
  const tipDist = Math.max(10, getHeldWeaponTipDistance(weaponShape) - recoil);
  const handX = px;
  const handY = py - 18;
  const tipX = handX + cosA * tipDist;
  const tipY = handY + sinA * tipDist;

  ctx.save();
  try {
  if (tier === 'legendary') {
    // 4 orbiting & trailing 2x2 golden stardust pixel motes around the held weapon tip
    const orbitR = isSwinging ? 8.5 : 6.2;
    const baseRot = now * 0.0046;
    for (let i = 0; i < 4; i++) {
      const phase = baseRot + (i * Math.PI) / 2;
      const trailLag = ((now * 0.003 + i * 0.25) % 1);
      const ox =
        tipX +
        Math.cos(phase) * orbitR -
        cosA * (trailLag * (isSwinging ? 9 : 4.5));
      const oy =
        tipY +
        Math.sin(phase) * (orbitR * 0.78) -
        sinA * (trailLag * (isSwinging ? 9 : 4.5)) -
        trailLag * 3.5;
      const ix = Math.round(ox);
      const iy = Math.round(oy);
      const fade = 1 - trailLag * 0.55;
      ctx.globalAlpha = Math.max(0.28, Math.min(0.96, fade));
      ctx.fillStyle = i === 0 ? '#ffffff' : i % 2 === 1 ? '#fef08a' : '#facc15';
      ctx.fillRect(ix - 1, iy - 1, 2, 2);
    }

    // Crisp pulsing 4-point golden-white star glint right at weapon tip
    const glintPulse = Math.sin(now * 0.011);
    if (isSwinging || glintPulse > 0.18) {
      const tx = Math.round(tipX);
      const ty = Math.round(tipY);
      const arm = isSwinging || glintPulse > 0.72 ? 3 : 2;
      ctx.globalAlpha = isSwinging ? 0.95 : 0.75;
      ctx.fillStyle = '#facc15';
      ctx.fillRect(tx - arm, ty, arm * 2 + 1, 1);
      ctx.fillRect(tx, ty - arm, 1, arm * 2 + 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(tx - 1, ty, 3, 1);
      ctx.fillRect(tx, ty - 1, 1, 3);
    }
  } else if (tier === 'epic') {
    // 3 crisp arcane violet pixel glint sparks along the blade/muzzle
    const bladeFrac = [0.56, 0.78, 0.96];
    for (let i = 0; i < 3; i++) {
      const blink = Math.sin(now * 0.0085 + i * 2.15);
      if (!isSwinging && blink < -0.15) continue;
      const dist = tipDist * bladeFrac[i];
      const lateral = Math.sin(now * 0.006 + i * 2.4) * (isSwinging ? 3.5 : 2.4);
      const gx = Math.round(handX + cosA * dist + perpX * lateral);
      const gy = Math.round(handY + sinA * dist + perpY * lateral);
      ctx.globalAlpha = isSwinging ? 0.92 : 0.48 + Math.max(0, blink) * 0.45;
      ctx.fillStyle = i === 2 ? '#e9d5ff' : '#c084fc';
      ctx.fillRect(gx - 1, gy - 1, 2, 2);
      if (i === 2 && (isSwinging || blink > 0.55)) {
        ctx.fillStyle = '#a855f7';
        ctx.fillRect(gx - 2, gy, 5, 1);
        ctx.fillRect(gx, gy - 2, 1, 5);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(gx, gy, 1, 1);
      }
    }
  } else if (tier === 'rare') {
    // Frost-cyan blade edge gleam spark (subtle idle sweep, crisp flare on swing)
    const sweepT = (now * 0.0011) % 1;
    if (isSwinging || sweepT < 0.36) {
      const frac = isSwinging ? 0.94 : 0.52 + (sweepT / 0.36) * 0.46;
      const gx = Math.round(handX + cosA * (tipDist * frac) + perpX * 1.5);
      const gy = Math.round(handY + sinA * (tipDist * frac) + perpY * 1.5);
      ctx.globalAlpha = isSwinging ? 0.92 : Math.sin((sweepT / 0.36) * Math.PI) * 0.82;
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(gx - 2, gy, 5, 1);
      ctx.fillRect(gx, gy - 2, 1, 5);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(gx - 1, gy - 1, 2, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(gx, gy, 1, 1);
    }
  }
  } finally {
    ctx.restore();
  }
}

/**
 * Renders pure integer-pixel rarity escalation arcs & sparks directly on melee swings.
 * - Legendary (Gold): Dual-layer golden-white luminous slash afterimage arc + 5 stardust motes
 * - Epic (Purple): Rich violet outer slash rim + 3 arcane glint crosses
 * - Fine/Rare (Blue): Crisp frost-cyan edge gleam spark travelling along the swing edge
 * Strictly ZERO `shadowBlur`.
 */
export function drawSlashRarityEscalation(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  radius: number,
  lifeRatio: number,
  rarity: WeaponRarity | 'rare' | undefined,
  flipDir: number,
  now: number
): void {
  const tier = normalizeRarityTier(rarity);
  if (tier === 'common' || lifeRatio <= 0.03 || radius <= 8) return;

  const dir = flipDir >= 0 ? 1 : -1;
  const progress = 1 - lifeRatio;
  const arcHalf = 1.04;

  ctx.save();
  try {
  if (tier === 'legendary') {
    // Layer 1: Outer trailing golden luminous afterimage arc (stepped integer 3x3 / 2x2 pixels)
    const outerSteps = 16;
    const outerR = radius * 1.07;
    const outerLag = -dir * (0.14 + progress * 0.1);
    ctx.globalAlpha = Math.min(0.95, lifeRatio * 1.15);
    for (let i = 0; i < outerSteps; i++) {
      const t = i / (outerSteps - 1);
      const a = angle + outerLag + dir * (-arcHalf + t * arcHalf * 2);
      const px = Math.round(x + Math.cos(a) * outerR);
      const py = Math.round(y + Math.sin(a) * outerR);
      const isEdge = i === 0 || i === outerSteps - 1;
      const sz = isEdge ? 2 : 3;
      ctx.fillStyle = i % 3 === 0 ? '#fef08a' : '#facc15';
      ctx.fillRect(px - 1, py - 1, sz, sz);
    }

    // Layer 2: Inner white-gold luminous slash afterimage arc
    const innerSteps = 14;
    const innerR = radius * 0.93;
    const innerLag = -dir * (0.06 + progress * 0.06);
    ctx.globalAlpha = Math.min(1, lifeRatio * 1.3);
    for (let i = 0; i < innerSteps; i++) {
      const t = i / (innerSteps - 1);
      const a = angle + innerLag + dir * (-arcHalf * 0.88 + t * arcHalf * 1.76);
      const px = Math.round(x + Math.cos(a) * innerR);
      const py = Math.round(y + Math.sin(a) * innerR);
      ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#fef9c3';
      ctx.fillRect(px - 1, py - 1, 2, 2);
    }

    // 5 trailing 2x2 golden stardust pixel motes drifting outward
    ctx.globalAlpha = Math.min(0.95, lifeRatio * 1.1);
    for (let m = 0; m < 5; m++) {
      const frac = (m + 0.5) / 5;
      const ma = angle + dir * (-arcHalf * 0.85 + frac * arcHalf * 1.7);
      const drift = radius * (1.02 + progress * 0.24) + ((m * 5 + Math.floor(now / 60)) % 4);
      const mx = Math.round(x + Math.cos(ma) * drift);
      const my = Math.round(y + Math.sin(ma) * drift - progress * 5);
      ctx.fillStyle = m % 2 === 0 ? '#fef08a' : '#ffffff';
      ctx.fillRect(mx - 1, my - 1, 2, 2);
    }
  } else if (tier === 'epic') {
    // Rich arcane violet outer pixel slash rim
    const steps = 13;
    const rimR = radius * 1.05;
    ctx.globalAlpha = Math.min(0.92, lifeRatio * 1.15);
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      const a = angle + dir * (-arcHalf * 0.95 + t * arcHalf * 1.9);
      const px = Math.round(x + Math.cos(a) * rimR);
      const py = Math.round(y + Math.sin(a) * rimR);
      ctx.fillStyle = i % 3 === 0 ? '#e9d5ff' : i % 2 === 0 ? '#c084fc' : '#a855f7';
      ctx.fillRect(px - 1, py - 1, 2, 2);
    }
    // 3 crisp arcane violet pixel glint crosses along the outer rim
    for (let g = 0; g < 3; g++) {
      const ga = angle + dir * (-0.55 + g * 0.55 + progress * 0.2);
      const gx = Math.round(x + Math.cos(ga) * (rimR + 3 + progress * 4));
      const gy = Math.round(y + Math.sin(ga) * (rimR + 3 + progress * 4));
      ctx.fillStyle = '#c084fc';
      ctx.fillRect(gx - 2, gy, 5, 1);
      ctx.fillRect(gx, gy - 2, 1, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(gx, gy, 1, 1);
    }
  } else if (tier === 'rare') {
    // Crisp frost-cyan edge gleam spark travelling along the swing tip
    const leadA = angle + dir * (-arcHalf * 0.6 + progress * arcHalf * 1.45);
    const tipR = radius * 1.03;
    const gx = Math.round(x + Math.cos(leadA) * tipR);
    const gy = Math.round(y + Math.sin(leadA) * tipR);
    ctx.globalAlpha = Math.min(0.95, lifeRatio * 1.25);
    // 2 trailing frost-cyan pixel pips behind the gleam
    for (let k = 1; k <= 2; k++) {
      const ta = leadA - dir * (k * 0.14);
      const tx = Math.round(x + Math.cos(ta) * tipR);
      const ty = Math.round(y + Math.sin(ta) * tipR);
      ctx.fillStyle = k === 1 ? '#7dd3fc' : '#38bdf8';
      ctx.fillRect(tx - 1, ty - 1, 2, 2);
    }
    // Crisp 4-point frost-cyan + white gleam cross
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(gx - 3, gy, 7, 1);
    ctx.fillRect(gx, gy - 3, 1, 7);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(gx - 1, gy - 1, 3, 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(gx, gy, 1, 1);
  }
  } finally {
    ctx.restore();
  }
}
