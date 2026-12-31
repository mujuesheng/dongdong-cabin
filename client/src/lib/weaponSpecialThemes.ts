import { rect, bevelRect } from './pixelRenderer';
import type {
  FurryWeaponDef,
  ZenithSword,
  MeowCatProjectile,
  FallingStarProjectile,
  BlackHoleOrb,
} from './furryWeapons';

const OUTLINE = '#0f172a';
const DASH_4_4: number[] = [4, 4];
const DASH_EMPTY: number[] = [];
const THEME_RAINBOW = [
  '#ff4d6d',
  '#fb923c',
  '#facc15',
  '#4ade80',
  '#38bdf8',
  '#a855f7',
] as const;

function weaponSearchText(weapon: FurryWeaponDef): string {
  return `${weapon.id} ${weapon.name} ${weapon.enName}`.toLowerCase();
}

function drawFourPointSpark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  arm: number,
  color: string
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const a = Math.max(1, Math.round(arm));
  rect(ctx, rx - a, ry, a * 2 + 1, 1, color);
  rect(ctx, rx, ry - a, 1, a * 2 + 1, color);
}

function drawOutlinedCircle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  fill: string,
  outlineColor = OUTLINE,
  outlineWidth = 1.6
) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = outlineWidth;
  ctx.stroke();
}

// =============================================================================
// 1. ZENITH THEMES
// =============================================================================

export type ZenithTheme =
  | 'swords'
  | 'rulers'
  | 'donuts'
  | 'brooms'
  | 'stationery'
  | 'tigerKatanas';

export function resolveZenithTheme(weapon: FurryWeaponDef): ZenithTheme {
  const text = weaponSearchText(weapon);
  if (weapon.id === 'stuPerfectScoreZenithRuler' || /尺|ruler/.test(text)) {
    return 'rulers';
  }
  if (weapon.id === 'cosmicDonutGreatsword' || /甜甜圈|donut/.test(text)) {
    return 'donuts';
  }
  if (weapon.id === 'celestialArchwitchBroom' || /扫把|broom/.test(text)) {
    return 'brooms';
  }
  if (weapon.id === 'genesisCreationPencil' || /神笔|铅笔|pencil/.test(text)) {
    return 'stationery';
  }
  if (weapon.id === 'celestialTigerZenith' || /白虎|tiger/.test(text)) {
    return 'tigerKatanas';
  }
  return 'swords';
}

function drawRulerTrail(
  ctx: CanvasRenderingContext2D,
  sw: ZenithSword,
  variant: number
) {
  if (sw.trail.length < 2) return;
  const palettes = [
    { outer: '#f59e0b', core: '#fef3c7', tick: '#92400e' },
    { outer: '#94a3b8', core: '#f8fafc', tick: '#334155' },
    { outer: '#38bdf8', core: '#e0f2fe', tick: '#0369a1' },
    { outer: '#34d399', core: '#d1fae5', tick: '#047857' },
    { outer: '#facc15', core: '#fef9c3', tick: '#a16207' },
    { outer: '#fde047', core: '#ffffff', tick: '#0f172a' },
  ];
  const pal = palettes[variant % palettes.length];
  ctx.lineCap = 'round';

  for (let i = 0; i < sw.trail.length - 1; i++) {
    const p1 = sw.trail[i];
    const p2 = sw.trail[i + 1];
    const ratio = (i + 1) / sw.trail.length;

    ctx.strokeStyle = pal.outer;
    ctx.globalAlpha = ratio * 0.52;
    ctx.lineWidth = 4 + ratio * 10;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    ctx.strokeStyle = pal.core;
    ctx.globalAlpha = ratio * 0.85;
    ctx.lineWidth = 1.6 + ratio * 3.2;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    // Crisp graduated tick crossbars along the ruler trail
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    if (len > 1.5) {
      const nx = -dy / len;
      const ny = dx / len;
      const tickLen = (i % 2 === 0 ? 5.5 : 3.2) * ratio;
      ctx.strokeStyle = pal.tick;
      ctx.globalAlpha = ratio * 0.78;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(p2.x - nx * tickLen, p2.y - ny * tickLen);
      ctx.lineTo(p2.x + nx * tickLen, p2.y + ny * tickLen);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function drawRulerVariant(
  ctx: CanvasRenderingContext2D,
  variant: number,
  now: number
) {
  const pulse = 0.22 + Math.sin(now / 65 + variant) * 0.08;
  switch (variant) {
    case 0: {
      // 0: Wooden Straight Ruler (木直尺)
      ctx.fillStyle = '#f59e0b';
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      bevelRect(ctx, -19, -5, 38, 10, '#d97706', OUTLINE);
      rect(ctx, -17, -4, 34, 4, '#f59e0b');
      // Wood grain streaks
      rect(ctx, -15, 1, 12, 1, '#b45309');
      rect(ctx, 1, 2, 13, 1, '#b45309');
      rect(ctx, -8, -1, 10, 1, '#fcd34d');
      // Millimeter & centimeter graduation ticks along top edge
      for (let x = -16; x <= 16; x += 2) {
        const isCm = (x + 16) % 8 === 0;
        const isHalf = (x + 16) % 4 === 0;
        const h = isCm ? 5 : isHalf ? 3 : 2;
        rect(ctx, x, -4, 1, h, '#451a03');
      }
      // Little gold rivet
      rect(ctx, -15, 2, 2, 2, '#fef08a');
      break;
    }
    case 1: {
      // 1: Stainless Steel Ruler (铁直尺)
      ctx.fillStyle = '#cbd5e1';
      ctx.globalAlpha = pulse + 0.06;
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Rounded hanging tail
      drawOutlinedCircle(ctx, -17, 0, 4.8, '#cbd5e1', OUTLINE, 1.5);
      bevelRect(ctx, -17, -5, 36, 10, '#cbd5e1', OUTLINE);
      // Metallic sheen band
      rect(ctx, -14, -4, 31, 2, '#f8fafc');
      rect(ctx, -14, 2, 31, 2, '#94a3b8');
      // Specular glint stripe
      rect(ctx, 2, -4, 4, 8, '#ffffff');
      rect(ctx, 6, -4, 2, 8, '#e2e8f0');
      // Hanging hole at left end
      drawOutlinedCircle(ctx, -16, 0, 1.8, '#0f172a', '#475569', 1);
      // Etched steel graduation ticks
      for (let x = -12; x <= 17; x += 2) {
        const isCm = (x + 12) % 8 === 0;
        const isHalf = (x + 12) % 4 === 0;
        const h = isCm ? 5 : isHalf ? 3 : 2;
        rect(ctx, x, -4, 1, h, '#1e293b');
      }
      // Red metric 10cm highlight mark
      rect(ctx, 4, 1, 2, 2, '#ef4444');
      break;
    }
    case 2: {
      // 2: 30°/60° Translucent Blue Set-Square (直角三角尺)
      ctx.fillStyle = '#38bdf8';
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Outer 30-60-90 triangle
      ctx.fillStyle = 'rgba(56, 189, 248, 0.86)';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-16, 9);
      ctx.lineTo(18, 9);
      ctx.lineTo(-16, -12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner bevel highlight along hypotenuse
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-14, -9.5);
      ctx.lineTo(14.5, 7.8);
      ctx.stroke();

      // Hollow inner triangular cutout
      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.strokeStyle = '#0369a1';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-11, 5);
      ctx.lineTo(5, 5);
      ctx.lineTo(-11, -5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Graduation ticks along bottom & vertical legs
      for (let x = -13; x <= 14; x += 3) {
        const h = (x + 13) % 6 === 0 ? 4 : 2;
        rect(ctx, x, 9 - h, 1, h, '#0c4a6e');
      }
      for (let y = -8; y <= 6; y += 3) {
        const w = (y + 8) % 6 === 0 ? 4 : 2;
        rect(ctx, -15, y, w, 1, '#0c4a6e');
      }
      // Crisp right-angle symbol
      rect(ctx, -14, 5, 3, 1, '#ffffff');
      rect(ctx, -12, 5, 1, 3, '#ffffff');
      break;
    }
    case 3: {
      // 3: 45° Emerald Isosceles Set-Square (等腰三角尺)
      ctx.fillStyle = '#34d399';
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Symmetric 45-45-90 right triangle pointing forward
      ctx.fillStyle = 'rgba(52, 211, 153, 0.88)';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-13, -13);
      ctx.lineTo(15, 0);
      ctx.lineTo(-13, 13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Light mint rim
      ctx.strokeStyle = '#d1fae5';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-11.5, -10.5);
      ctx.lineTo(12, 0);
      ctx.stroke();

      // Inner hollow symmetric cutout
      ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.strokeStyle = '#047857';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-8, -6.5);
      ctx.lineTo(6, 0);
      ctx.lineTo(-8, 6.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Ticks along base edge
      for (let y = -10; y <= 10; y += 2) {
        const w = y % 6 === 0 ? 4 : 2;
        rect(ctx, -12, y, w, 1, '#064e3b');
      }
      // Bright emerald sparkle at apex
      rect(ctx, 11, -1, 3, 2, '#ecfdf5');
      break;
    }
    case 4: {
      // 4: Semi-Circle Protractor (半圆量角器)
      ctx.fillStyle = '#facc15';
      ctx.globalAlpha = pulse + 0.05;
      ctx.beginPath();
      ctx.arc(0, 1, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Outer golden-amber semicircle
      ctx.fillStyle = 'rgba(250, 204, 21, 0.88)';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 6, 16, Math.PI, 0, false);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Bright inner highlight rim
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 6, 14.3, Math.PI + 0.12, -0.12, false);
      ctx.stroke();

      // Inner hollow arch cutout
      ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.strokeStyle = '#a16207';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 4, 8.2, Math.PI, 0, false);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Radial degree tick marks (30°, 60°, 90°, 120°, 150°)
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 1.2;
      for (let deg = 15; deg <= 165; deg += 15) {
        const rad = Math.PI + (deg * Math.PI) / 180;
        const major = deg % 30 === 0;
        const rIn = major ? 11.2 : 13.0;
        const rOut = 15.2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(rad) * rIn, 6 + Math.sin(rad) * rIn);
        ctx.lineTo(Math.cos(rad) * rOut, 6 + Math.sin(rad) * rOut);
        ctx.stroke();
      }

      // Flat base scale ticks & center origin crosshair
      for (let x = -13; x <= 13; x += 3) {
        rect(ctx, x, 3, 1, 3, '#713f12');
      }
      rect(ctx, -2, 4, 5, 1, '#dc2626');
      rect(ctx, 0, 2, 1, 4, '#dc2626');
      break;
    }
    default: {
      // 5: Yellow Tape Measure (黄卷尺)
      ctx.fillStyle = '#fde047';
      ctx.globalAlpha = pulse + 0.05;
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Compact dark/red reel casing nub on left
      bevelRect(ctx, -20, -6, 8, 12, '#dc2626', OUTLINE);
      rect(ctx, -18, -4, 4, 8, '#1e293b');
      rect(ctx, -17, -2, 2, 4, '#f8fafc');

      // Bright yellow flexible tape strip
      bevelRect(ctx, -12, -4, 28, 8, '#fde047', OUTLINE);
      rect(ctx, -11, -3, 26, 2, '#fef9c3');

      // Crisp black 5px graduations + red major marks
      for (let x = -10; x <= 14; x += 2) {
        const isMajor = (x + 10) % 6 === 0;
        rect(ctx, x, -3, 1, isMajor ? 4 : 2, isMajor ? '#dc2626' : OUTLINE);
        if (isMajor) {
          rect(ctx, x, 2, 1, 2, OUTLINE);
        }
      }

      // Red/steel hook tip on front right
      bevelRect(ctx, 15, -5, 4, 11, '#ef4444', OUTLINE);
      rect(ctx, 16, -4, 2, 3, '#fca5a5');
      rect(ctx, 16, 4, 3, 2, '#94a3b8');
      break;
    }
  }
}

function drawDonutTrail(
  ctx: CanvasRenderingContext2D,
  sw: ZenithSword,
  variant: number
) {
  if (sw.trail.length < 2) return;
  const glazeColors = [
    '#f472b6',
    '#6366f1',
    '#4ade80',
    '#fbbf24',
    '#60a5fa',
    '#ec4899',
  ];
  const col = glazeColors[variant % glazeColors.length];
  ctx.lineCap = 'round';
  for (let i = 0; i < sw.trail.length - 1; i++) {
    const p1 = sw.trail[i];
    const p2 = sw.trail[i + 1];
    const ratio = (i + 1) / sw.trail.length;
    ctx.strokeStyle =
      variant === 5 ? THEME_RAINBOW[i % THEME_RAINBOW.length] : col;
    ctx.globalAlpha = ratio * 0.58;
    ctx.lineWidth = 4 + ratio * 10;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    // Floating sprinkles along trail
    if (i % 2 === 0) {
      const sc = THEME_RAINBOW[(i + variant) % THEME_RAINBOW.length];
      ctx.globalAlpha = ratio * 0.92;
      rect(ctx, p2.x - 1, p2.y - 3 + (i % 3) * 2, 3, 2, sc);
    }
  }
  ctx.globalAlpha = 1;
}

function drawDonutVariant(
  ctx: CanvasRenderingContext2D,
  variant: number,
  now: number
) {
  ctx.rotate(now * 0.012 + variant * 1.1);
  const outerR = 11.5;
  const innerR = 4.0;

  // Soft sweet aura
  const auraCols = ['#f472b6', '#818cf8', '#4ade80', '#fbbf24', '#38bdf8', '#f472b6'];
  ctx.fillStyle = auraCols[variant % auraCols.length];
  ctx.globalAlpha = 0.26;
  ctx.beginPath();
  ctx.arc(0, 0, 14.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Golden fried dough ring with crisp dark outline
  drawOutlinedCircle(ctx, 0, 0, outerR, '#d97706', OUTLINE, 1.8);
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(-0.5, -0.5, outerR - 1.4, 0, Math.PI * 2);
  ctx.fill();

  // Glaze layer per variant
  if (variant === 5) {
    // Rainbow 6-slice icing
    for (let s = 0; s < 6; s++) {
      const a0 = (s * Math.PI) / 3;
      const a1 = a0 + Math.PI / 3 + 0.04;
      ctx.fillStyle = THEME_RAINBOW[s];
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, outerR - 2.1, a0, a1);
      ctx.closePath();
      ctx.fill();
    }
    // White sparkle pixels
    rect(ctx, -7, -5, 2, 2, '#ffffff');
    rect(ctx, 5, -6, 2, 2, '#ffffff');
    rect(ctx, 4, 6, 2, 2, '#ffffff');
    rect(ctx, -6, 5, 2, 2, '#ffffff');
  } else {
    const glazes = ['#f472b6', '#312e81', '#4ade80', '#fbbf24', '#60a5fa'];
    const glaze = glazes[variant % glazes.length];
    ctx.fillStyle = glaze;
    ctx.beginPath();
    ctx.arc(0, 0, outerR - 2.1, 0, Math.PI * 2);
    ctx.fill();

    if (variant === 0) {
      // Pink strawberry with rainbow sprinkles
      rect(ctx, -7, -4, 3, 1, '#fde047');
      rect(ctx, 3, -7, 1, 3, '#38bdf8');
      rect(ctx, 5, 2, 3, 1, '#4ade80');
      rect(ctx, -5, 5, 3, 1, '#ffffff');
      rect(ctx, -2, -8, 2, 2, '#fb7185');
      rect(ctx, -8, 1, 2, 2, '#a855f7');
    } else if (variant === 1) {
      // Dark galaxy chocolate with nebula & stars
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 7.2, 0.3, 2.5);
      ctx.stroke();
      ctx.strokeStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(0, 0, 6.8, 3.4, 5.4);
      ctx.stroke();
      drawFourPointSpark(ctx, -6, -5, 2, '#fef08a');
      drawFourPointSpark(ctx, 6, 4, 2, '#ffffff');
      rect(ctx, 5, -6, 2, 2, '#e879f9');
    } else if (variant === 2) {
      // Matcha green mochi with cream drizzle
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = 1.5;
      for (let i = -6; i <= 6; i += 4) {
        ctx.beginPath();
        ctx.moveTo(i - 2, -7);
        ctx.lineTo(i + 2, 7);
        ctx.stroke();
      }
      rect(ctx, -7, -3, 2, 2, '#ffffff');
      rect(ctx, 5, 4, 2, 2, '#ffffff');
    } else if (variant === 3) {
      // Golden honey cruller ridges
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1.4;
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 4.5, Math.sin(a) * 4.5);
        ctx.lineTo(Math.cos(a + 0.35) * 9.5, Math.sin(a + 0.35) * 9.5);
        ctx.stroke();
      }
      rect(ctx, -6, -6, 3, 2, '#fefce8');
      rect(ctx, 4, -5, 2, 2, '#fefce8');
    } else {
      // Blueberry swirl
      ctx.strokeStyle = '#c4b5fd';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 7.2, 0, Math.PI * 1.4);
      ctx.stroke();
      drawOutlinedCircle(ctx, -6, -4, 1.8, '#1d4ed8', '#1e3a8a', 0.8);
      drawOutlinedCircle(ctx, 6, 3, 1.8, '#1d4ed8', '#1e3a8a', 0.8);
      drawOutlinedCircle(ctx, 2, -7, 1.6, '#3b82f6', '#1e3a8a', 0.8);
    }
  }

  // Glossy specular shine arc
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, 8.2, -2.5, -1.5);
  ctx.stroke();

  // Donut center hole (cut dark outline + deep shadow)
  drawOutlinedCircle(ctx, 0, 0, innerR, '#1e1b4b', OUTLINE, 1.6);
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.arc(0, 0, innerR - 1.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawBroomTrail(
  ctx: CanvasRenderingContext2D,
  sw: ZenithSword,
  variant: number,
  now: number
) {
  if (sw.trail.length < 2) return;
  const cols = ['#818cf8', '#38bdf8', '#facc15', '#f472b6'];
  const col = cols[variant % cols.length];
  ctx.lineCap = 'round';
  for (let i = 0; i < sw.trail.length - 1; i++) {
    const p1 = sw.trail[i];
    const p2 = sw.trail[i + 1];
    const ratio = (i + 1) / sw.trail.length;
    ctx.strokeStyle =
      variant === 3 ? THEME_RAINBOW[(i + Math.floor(now / 60)) % 6] : col;
    ctx.globalAlpha = ratio * 0.65;
    ctx.lineWidth = 3 + ratio * 8.5;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    if (i % 2 === 1) {
      ctx.globalAlpha = ratio * 0.95;
      drawFourPointSpark(ctx, p2.x, p2.y, 2, '#fef08a');
    }
  }
  ctx.globalAlpha = 1;
}

function drawBroomVariant(
  ctx: CanvasRenderingContext2D,
  variant: number,
  now: number
) {
  const glowCols = ['#6366f1', '#22d3ee', '#f59e0b', '#ec4899'];
  ctx.fillStyle = glowCols[variant % glowCols.length];
  ctx.globalAlpha = 0.24 + Math.sin(now / 60) * 0.08;
  ctx.beginPath();
  ctx.ellipse(0, 0, 21, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  if (variant === 0) {
    // 0: Starlight witch broom
    bevelRect(ctx, -18, -2, 23, 4, '#581c87', OUTLINE);
    rect(ctx, -17, -1, 20, 1, '#a855f7');
    // Golden star pommel at front tip
    drawFourPointSpark(ctx, 18, 0, 3, '#fef08a');
    // Golden collar band
    bevelRect(ctx, 3, -4, 4, 8, '#facc15', OUTLINE);
    // Starry violet bristles sweeping back/forward as broom head at +X
    bevelRect(ctx, 6, -6, 11, 12, '#6366f1', OUTLINE);
    rect(ctx, 7, -5, 9, 2, '#c084fc');
    rect(ctx, 8, -1, 9, 2, '#818cf8');
    rect(ctx, 7, 3, 9, 2, '#4f46e5');
    rect(ctx, 16, -5, 3, 2, '#fef08a');
    rect(ctx, 17, 0, 3, 1, '#e0e7ff');
    rect(ctx, 16, 3, 3, 2, '#fef08a');
  } else if (variant === 1) {
    // 1: Crescent-moon broom
    bevelRect(ctx, -17, -2, 22, 4, '#1e293b', OUTLINE);
    rect(ctx, -15, -1, 18, 1, '#94a3b8');
    // Glowing crescent moon pommel at tail
    drawOutlinedCircle(ctx, -18, 0, 4.2, '#fef08a', OUTLINE, 1.3);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-16.4, -0.5, 3.0, 0, Math.PI * 2);
    ctx.fill();
    // Silver collar & luminous cyan bristles
    bevelRect(ctx, 3, -4, 4, 8, '#e2e8f0', OUTLINE);
    bevelRect(ctx, 6, -6, 12, 12, '#22d3ee', OUTLINE);
    rect(ctx, 7, -5, 10, 2, '#ecfeff');
    rect(ctx, 8, -1, 10, 2, '#67e8f9');
    rect(ctx, 7, 3, 10, 2, '#0284c7');
    rect(ctx, 17, -4, 3, 2, '#ffffff');
    rect(ctx, 17, 2, 3, 2, '#ffffff');
  } else if (variant === 2) {
    // 2: Golden straw sweeper
    bevelRect(ctx, -18, -2, 23, 4, '#92400e', OUTLINE);
    rect(ctx, -16, -1, 20, 1, '#d97706');
    // Crimson ribbon collar
    bevelRect(ctx, 3, -4, 4, 8, '#dc2626', OUTLINE);
    rect(ctx, 4, -3, 2, 6, '#f87171');
    // Lush golden wheat straw fan
    bevelRect(ctx, 6, -7, 12, 14, '#eab308', OUTLINE);
    rect(ctx, 7, -6, 10, 2, '#fef08a');
    rect(ctx, 8, -2, 10, 2, '#facc15');
    rect(ctx, 8, 2, 10, 2, '#ca8a04');
    rect(ctx, 7, 5, 10, 1, '#a16207');
    rect(ctx, 17, -6, 3, 2, '#fde047');
    rect(ctx, 18, -1, 3, 2, '#fef08a');
    rect(ctx, 17, 4, 3, 2, '#eab308');
  } else {
    // 3: Rainbow feather duster
    bevelRect(ctx, -18, -2, 22, 4, '#f59e0b', OUTLINE);
    rect(ctx, -16, -1, 18, 1, '#fef3c7');
    bevelRect(ctx, 2, -4, 4, 8, '#ffffff', OUTLINE);
    // 6-color iridescent feather plume
    for (let f = 0; f < 6; f++) {
      const fy = -7 + f * 2.4;
      const fw = 12 + (f === 2 || f === 3 ? 4 : f === 1 || f === 4 ? 2 : 0);
      bevelRect(ctx, 5, Math.round(fy), fw, 3, THEME_RAINBOW[f], OUTLINE);
    }
    rect(ctx, 17, -1, 3, 2, '#ffffff');
  }
}

function drawStationeryTrail(
  ctx: CanvasRenderingContext2D,
  sw: ZenithSword,
  variant: number
) {
  if (sw.trail.length < 2) return;
  const inkCols = [
    '#facc15',
    '#f59e0b',
    '#f472b6',
    '#38bdf8',
    '#ef4444',
    '#cbd5e1',
  ];
  const col = inkCols[variant % inkCols.length];
  ctx.lineCap = 'round';
  for (let i = 0; i < sw.trail.length - 1; i++) {
    const p1 = sw.trail[i];
    const p2 = sw.trail[i + 1];
    const ratio = (i + 1) / sw.trail.length;
    ctx.strokeStyle =
      variant === 3 ? THEME_RAINBOW[i % THEME_RAINBOW.length] : col;
    ctx.globalAlpha = ratio * 0.72;
    ctx.lineWidth = 2.6 + ratio * 7.5;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = ratio * 0.55;
    ctx.lineWidth = 1 + ratio * 2;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawStationeryVariant(
  ctx: CanvasRenderingContext2D,
  variant: number,
  now: number
) {
  const pulse = 0.24 + Math.sin(now / 65 + variant) * 0.08;
  ctx.fillStyle = THEME_RAINBOW[variant % THEME_RAINBOW.length];
  ctx.globalAlpha = pulse;
  ctx.beginPath();
  ctx.ellipse(0, 0, 21, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  switch (variant) {
    case 0: {
      // 0: Yellow 2B Pencil
      bevelRect(ctx, -18, -3, 5, 6, '#f472b6', OUTLINE); // pink eraser
      bevelRect(ctx, -13, -3, 4, 6, '#cbd5e1', OUTLINE); // metal ferrule
      bevelRect(ctx, -9, -3, 20, 6, '#facc15', OUTLINE); // yellow wood shaft
      rect(ctx, -8, -1, 18, 2, '#eab308');
      rect(ctx, -8, -2, 18, 1, '#fef08a');
      // Sharpened wood cone
      ctx.fillStyle = '#fde68a';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(11, -3);
      ctx.lineTo(20, 0);
      ctx.lineTo(11, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Graphite lead tip
      rect(ctx, 16, -1, 4, 2, '#1e293b');
      break;
    }
    case 1: {
      // 1: Gold Calligraphy Fountain Pen
      bevelRect(ctx, -18, -3, 23, 6, '#1e3a8a', OUTLINE);
      rect(ctx, -16, -2, 19, 1, '#60a5fa');
      bevelRect(ctx, -6, -4, 3, 8, '#facc15', OUTLINE); // gold center band
      bevelRect(ctx, 4, -4, 3, 8, '#facc15', OUTLINE);
      // Gleaming golden nib
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(7, -3.5);
      ctx.lineTo(14, -2.5);
      ctx.lineTo(20, 0);
      ctx.lineTo(14, 2.5);
      ctx.lineTo(7, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      rect(ctx, 10, 0, 8, 1, OUTLINE); // ink slit
      rect(ctx, 11, -1, 2, 2, '#0f172a'); // breather hole
      break;
    }
    case 2: {
      // 2: Neon Pink/Cyan Highlighter
      bevelRect(ctx, -17, -5, 22, 10, '#f472b6', OUTLINE);
      rect(ctx, -15, -3, 18, 3, '#fbcfe8');
      rect(ctx, -11, 0, 12, 3, '#38bdf8');
      bevelRect(ctx, 4, -4, 5, 8, '#1e293b', OUTLINE); // black collar
      // Chisel fluorescent tip
      ctx.fillStyle = '#22d3ee';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(9, -3.5);
      ctx.lineTo(18, -4.5);
      ctx.lineTo(19, 1.5);
      ctx.lineTo(9, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      rect(ctx, 12, -3, 5, 2, '#ecfeff');
      break;
    }
    case 3: {
      // 3: Artist Watercolor Paintbrush
      bevelRect(ctx, -19, -2, 21, 4, '#0d9488', OUTLINE);
      rect(ctx, -17, -1, 18, 1, '#5eead4');
      bevelRect(ctx, 1, -3, 6, 6, '#e2e8f0', OUTLINE); // silver ferrule
      // Tapered brush bristles dipped in vibrant paint
      ctx.fillStyle = '#ec4899';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(7, -3.5);
      ctx.quadraticCurveTo(14, -4.5, 20, 0);
      ctx.quadraticCurveTo(14, 4.5, 7, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      rect(ctx, 8, -2, 5, 4, '#a855f7');
      rect(ctx, 14, -1, 5, 2, '#38bdf8');
      rect(ctx, 18, -1, 2, 2, '#fef08a');
      break;
    }
    case 4: {
      // 4: Red Teacher Grading Pen
      bevelRect(ctx, -18, -3, 24, 6, '#dc2626', OUTLINE);
      rect(ctx, -16, -2, 20, 1, '#fca5a5');
      // Silver pocket clip
      rect(ctx, -14, -5, 11, 2, '#e2e8f0');
      rect(ctx, -14, -5, 11, 1, OUTLINE);
      // Tapered cone + fine red ballpoint tip
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(6, -3);
      ctx.lineTo(17, -1);
      ctx.lineTo(17, 1);
      ctx.lineTo(6, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      rect(ctx, 16, -1, 4, 2, '#ef4444');
      drawFourPointSpark(ctx, 20, 0, 2, '#fca5a5');
      break;
    }
    default: {
      // 5: Silver Mechanical Pencil
      bevelRect(ctx, -19, -2, 4, 4, '#64748b', OUTLINE); // clicker cap
      bevelRect(ctx, -15, -3, 20, 6, '#cbd5e1', OUTLINE);
      rect(ctx, -14, -2, 18, 1, '#ffffff');
      // Knurled metal grip ridges
      bevelRect(ctx, 4, -3, 7, 6, '#94a3b8', OUTLINE);
      for (let gx = 5; gx <= 9; gx += 2) {
        rect(ctx, gx, -2, 1, 4, '#334155');
      }
      // Precision silver cone & needle sleeve
      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(11, -3);
      ctx.lineTo(17, -1);
      ctx.lineTo(17, 1);
      ctx.lineTo(11, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      rect(ctx, 17, -1, 4, 1, '#38bdf8');
      break;
    }
  }
}

function drawTigerKatanaTrail(
  ctx: CanvasRenderingContext2D,
  sw: ZenithSword,
  now: number
) {
  if (sw.trail.length < 2) return;
  ctx.lineCap = 'round';
  for (let i = 0; i < sw.trail.length - 1; i++) {
    const p1 = sw.trail[i];
    const p2 = sw.trail[i + 1];
    const ratio = (i + 1) / sw.trail.length;

    ctx.strokeStyle = '#38bdf8';
    ctx.globalAlpha = ratio * 0.52;
    ctx.lineWidth = 4 + ratio * 10;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    ctx.strokeStyle = '#fef9c3';
    ctx.globalAlpha = ratio * 0.88;
    ctx.lineWidth = 1.6 + ratio * 3.5;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    // Jagged white-gold tiger lightning snap along trail
    if (i % 2 === 0) {
      const zig = Math.sin(now * 0.03 + i * 2.7) * 5 * ratio;
      ctx.strokeStyle = '#facc15';
      ctx.globalAlpha = ratio * 0.85;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo((p1.x + p2.x) * 0.5 + zig, (p1.y + p2.y) * 0.5 - zig);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function drawTigerKatana(
  ctx: CanvasRenderingContext2D,
  variantIdx: number,
  now: number
) {
  // Luminous cyan-gold aura
  ctx.fillStyle = variantIdx % 2 === 0 ? '#38bdf8' : '#facc15';
  ctx.globalAlpha = 0.25 + Math.sin(now / 55) * 0.08;
  ctx.beginPath();
  ctx.ellipse(2, -1, 23, 7.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Wrapped Eastern tsuka hilt
  bevelRect(ctx, -18, -2, 10, 4, '#1e3a8a', OUTLINE);
  rect(ctx, -16, -1, 2, 2, '#facc15');
  rect(ctx, -12, -1, 2, 2, '#facc15');
  rect(ctx, -19, -2, 2, 4, '#f59e0b'); // kashira pommel

  // Crescent golden tsuba guard
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(-8, 0, 2.5, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  rect(ctx, -9, -4, 1, 8, '#fef08a');

  // Curved slender Eastern tachi/katana blade
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-6, -2.5);
  ctx.quadraticCurveTo(7, -4.2, 21, -2.2);
  ctx.lineTo(17, 1.5);
  ctx.quadraticCurveTo(6, 0.2, -6, 1.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sharp cyan-white hamon edge highlight
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-5, 0.4);
  ctx.quadraticCurveTo(7, -0.6, 17, 0.4);
  ctx.stroke();

  // White-gold tiger-stripe lightning arcs crackling along the blade
  const phase = Math.floor(now / 55 + variantIdx) % 3;
  ctx.strokeStyle = phase === 0 ? '#fef08a' : '#facc15';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-3, -1);
  ctx.lineTo(2, -5.5 + phase);
  ctx.lineTo(6, 1.5);
  ctx.lineTo(11, -5 + (2 - phase));
  ctx.lineTo(16, -1);
  ctx.stroke();
  drawFourPointSpark(ctx, 20, -2, 2, '#ffffff');
}

export function drawThemedZenithItem(
  ctx: CanvasRenderingContext2D,
  sw: ZenithSword,
  theme: ZenithTheme,
  variantIdx: number,
  now: number
): boolean {
  if (theme === 'swords') return false;

  ctx.save();
  try {
  const v = Math.abs(Math.floor(variantIdx));

  if (theme === 'rulers') {
    const rv = v % 6;
    drawRulerTrail(ctx, sw, rv);
    ctx.translate(Math.round(sw.x), Math.round(sw.y));
    ctx.rotate(sw.angle);
    drawRulerVariant(ctx, rv, now);
  } else if (theme === 'donuts') {
    const dv = v % 6;
    drawDonutTrail(ctx, sw, dv);
    ctx.translate(Math.round(sw.x), Math.round(sw.y));
    drawDonutVariant(ctx, dv, now);
  } else if (theme === 'brooms') {
    const bv = v % 4;
    drawBroomTrail(ctx, sw, bv, now);
    ctx.translate(Math.round(sw.x), Math.round(sw.y));
    ctx.rotate(sw.angle);
    drawBroomVariant(ctx, bv, now);
  } else if (theme === 'stationery') {
    const sv = v % 6;
    drawStationeryTrail(ctx, sw, sv);
    ctx.translate(Math.round(sw.x), Math.round(sw.y));
    ctx.rotate(sw.angle);
    drawStationeryVariant(ctx, sv, now);
  } else if (theme === 'tigerKatanas') {
    drawTigerKatanaTrail(ctx, sw, now);
    ctx.translate(Math.round(sw.x), Math.round(sw.y));
    ctx.rotate(sw.angle);
    drawTigerKatana(ctx, v, now);
  }
  } finally {
    ctx.restore();
  }
  return true;
}

// =============================================================================
// 2. BOUNCE PROJECTILE THEMES
// =============================================================================

export type BounceVisualKind =
  | 'meowCat'
  | 'rainbowBaseball'
  | 'abacusBead'
  | 'discoBowling';

export function resolveBounceVisualKind(weapon: FurryWeaponDef): BounceVisualKind {
  const text = weaponSearchText(weapon);
  if (/棒球|本垒打|baseball|homerun/.test(text)) {
    return 'rainbowBaseball';
  }
  if (/算盘|abacus/.test(text)) {
    return 'abacusBead';
  }
  if (/保龄|迪斯科|bowling|disco/.test(text)) {
    return 'discoBowling';
  }
  return 'meowCat';
}

export function drawThemedBounceObject(
  ctx: CanvasRenderingContext2D,
  cat: MeowCatProjectile,
  kind: BounceVisualKind,
  now: number
): boolean {
  if (kind === 'meowCat') return false;

  ctx.save();
  try {
    if (kind === 'rainbowBaseball') {
    // 6-color rainbow home-run ribbon trail
    if (cat.trail.length > 1) {
      ctx.lineCap = 'round';
      for (let c = 0; c < THEME_RAINBOW.length; c++) {
        const yOff = (c - 2.5) * 2.1;
        ctx.strokeStyle = THEME_RAINBOW[c];
        ctx.lineWidth = 2.3;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        for (let i = 0; i < cat.trail.length; i++) {
          const pt = cat.trail[i];
          if (i === 0) ctx.moveTo(pt.x, pt.y + yOff);
          else ctx.lineTo(pt.x, pt.y + yOff);
        }
        ctx.lineTo(cat.x, cat.y + yOff);
        ctx.stroke();
      }
      // Home-run sparkle stars along trail
      ctx.globalAlpha = 0.9;
      const mid = cat.trail[Math.floor(cat.trail.length * 0.5)];
      if (mid) drawFourPointSpark(ctx, mid.x, mid.y - 6, 2, '#fef08a');
    }

    ctx.globalAlpha = 1;
    ctx.translate(Math.round(cat.x), Math.round(cat.y));
    ctx.rotate(cat.spin);

    // Warm golden aura
    ctx.fillStyle = '#fde047';
    ctx.globalAlpha = 0.3;
    ctx.beginPath();
    ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Crisp white baseball with dark outline
    drawOutlinedCircle(ctx, 0, 0, 9.8, '#f8fafc', OUTLINE, 1.8);
    // Subtle lower-right shading crescent
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 7.6, 0.25, 1.85);
    ctx.stroke();

    // Two unmistakable curved red stitch seams
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(-8.5, 0, 7.5, -0.78, 0.78);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(8.5, 0, 7.5, Math.PI - 0.78, Math.PI + 0.78);
    ctx.stroke();

    // Cross-stitch tick marks along seams
    for (let s = -2; s <= 2; s++) {
      const sy = s * 2.5;
      const sxOff = Math.round(Math.sqrt(Math.max(0, 56 - sy * sy)));
      rect(ctx, -8.5 + sxOff - 1, sy, 3, 1, '#ef4444');
      rect(ctx, 8.5 - sxOff - 1, sy, 3, 1, '#ef4444');
    }
    // Crisp white specular dot
    rect(ctx, -4, -6, 3, 2, '#ffffff');
  } else if (kind === 'abacusBead') {
    // Golden spark trail
    if (cat.trail.length > 1) {
      ctx.lineCap = 'round';
      for (let i = 0; i < cat.trail.length - 1; i++) {
        const a = cat.trail[i];
        const b = cat.trail[i + 1];
        const ratio = (i + 1) / cat.trail.length;
        ctx.strokeStyle = ratio > 0.5 ? '#fde047' : '#d97706';
        ctx.globalAlpha = ratio * 0.78;
        ctx.lineWidth = 2 + ratio * 6;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        if (i % 2 === 0) {
          ctx.globalAlpha = ratio * 0.95;
          drawFourPointSpark(
            ctx,
            b.x + Math.sin(now * 0.02 + i * 3) * 4,
            b.y + Math.cos(now * 0.02 + i * 2) * 4,
            2,
            '#fef08a'
          );
        }
      }
    }

    ctx.globalAlpha = 1;
    ctx.translate(Math.round(cat.x), Math.round(cat.y));
    ctx.rotate(cat.spin);

    // Golden glow halo
    ctx.fillStyle = '#f59e0b';
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Diamond-beveled hexagonal mahogany abacus bead
    ctx.fillStyle = '#92400e';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-11, 0);
    ctx.lineTo(-5, -8);
    ctx.lineTo(5, -8);
    ctx.lineTo(11, 0);
    ctx.lineTo(5, 8);
    ctx.lineTo(-5, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Warm sunlit upper mahogany bevel
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.moveTo(-9.5, -0.5);
    ctx.lineTo(-4.5, -6.8);
    ctx.lineTo(4.5, -6.8);
    ctx.lineTo(9.5, -0.5);
    ctx.closePath();
    ctx.fill();

    // Rich shaded lower bevel
    ctx.fillStyle = '#78350f';
    ctx.beginPath();
    ctx.moveTo(-9.5, 0.5);
    ctx.lineTo(9.5, 0.5);
    ctx.lineTo(4.5, 6.8);
    ctx.lineTo(-4.5, 6.8);
    ctx.closePath();
    ctx.fill();

    // Gleaming central golden ridge band
    rect(ctx, -10, -1, 20, 2, '#facc15');
    rect(ctx, -7, -1, 14, 1, '#fef08a');
    // Glossy wood highlight
    rect(ctx, -4, -5, 7, 2, '#f59e0b');
    // Center abacus rod hole
    drawOutlinedCircle(ctx, 0, 0, 2.2, '#0f172a', '#fde047', 1);
  } else if (kind === 'discoBowling') {
    // Neon rainbow confetti trail
    if (cat.trail.length > 1) {
      ctx.lineCap = 'round';
      for (let i = 0; i < cat.trail.length - 1; i++) {
        const a = cat.trail[i];
        const b = cat.trail[i + 1];
        const ratio = (i + 1) / cat.trail.length;
        const col = THEME_RAINBOW[(i + Math.floor(now / 65)) % THEME_RAINBOW.length];
        ctx.strokeStyle = col;
        ctx.globalAlpha = ratio * 0.65;
        ctx.lineWidth = 3 + ratio * 7;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        // Fluttering pixel confetti tiles
        const cx = b.x + Math.sin(now * 0.02 + i * 2.3) * 7;
        const cy = b.y + Math.cos(now * 0.02 + i * 3.1) * 7;
        ctx.globalAlpha = ratio * 0.95;
        rect(
          ctx,
          cx - 1,
          cy - 1,
          3,
          2,
          THEME_RAINBOW[(i + 2) % THEME_RAINBOW.length]
        );
      }
    }

    ctx.globalAlpha = 1;
    ctx.translate(Math.round(cat.x), Math.round(cat.y));

    // Pulsing disco spotlight aura
    const rb = Math.floor(now / 80) % THEME_RAINBOW.length;
    ctx.fillStyle = THEME_RAINBOW[rb];
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.save();
    try {
      ctx.rotate(cat.spin);

      // Base sphere clipped for checkered mirror tiles
      ctx.beginPath();
      ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
      ctx.fillStyle = '#1e1b4b';
      ctx.fill();

      ctx.save();
      try {
        ctx.clip();
        const tilePalette = ['#e0f2fe', '#f472b6', '#fde047', '#38bdf8', '#c084fc', '#ffffff'];
        const shift = Math.floor(now / 95);
        for (let ty = -10; ty <= 8; ty += 4) {
          for (let tx = -10; tx <= 8; tx += 4) {
            const idx = Math.abs((tx + ty) / 4 + shift) % tilePalette.length;
            rect(ctx, tx, ty, 3, 3, tilePalette[idx]);
          }
        }
      } finally {
        ctx.restore();
      }

      // Crisp dark bowling ball outline
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
      ctx.stroke();

      // 3 classic bowling ball finger holes
      drawOutlinedCircle(ctx, -3, -3.5, 1.7, '#09090b', '#f8fafc', 0.9);
      drawOutlinedCircle(ctx, 2.2, -4, 1.7, '#09090b', '#f8fafc', 0.9);
      drawOutlinedCircle(ctx, -0.5, 1.2, 2.0, '#09090b', '#f8fafc', 0.9);
    } finally {
      ctx.restore();
    }

    // Spinning disco light glints outside the sphere
    const gAng = now * 0.008;
    drawFourPointSpark(ctx, Math.cos(gAng) * 11, Math.sin(gAng) * 11, 3, '#ffffff');
    drawFourPointSpark(
      ctx,
      Math.cos(gAng + Math.PI) * 10,
      Math.sin(gAng + Math.PI) * 10,
      2,
      '#fef08a'
    );
  }
  } finally {
    ctx.restore();
  }
  return true;
}

// =============================================================================
// 3. METEOR THEMES
// =============================================================================

export type MeteorVisualTheme =
  | 'default'
  | 'examBook'
  | 'musicNote'
  | 'hotpot'
  | 'hourglass'
  | 'umbrella'
  | 'parabolaMath'
  | 'chemFlask';

export function resolveMeteorVisualTheme(weapon: FurryWeaponDef): MeteorVisualTheme {
  const text = weaponSearchText(weapon);
  if (/高考|试卷|exam/.test(text)) return 'examBook';
  if (/交响|指挥|音|maestro|music/.test(text)) return 'musicNote';
  if (/火锅|hotpot/.test(text)) return 'hotpot';
  if (/沙漏|时空|hourglass|chrono/.test(text)) return 'hourglass';
  if (/伞|umbrella|parasol/.test(text)) return 'umbrella';
  if (/函数|抛物|数学|quadratic|parabola|math/.test(text)) return 'parabolaMath';
  if (/元素|烧瓶|化学|periodic|flask/.test(text)) return 'chemFlask';
  return 'default';
}

export function drawThemedMeteor(
  ctx: CanvasRenderingContext2D,
  star: FallingStarProjectile,
  theme: MeteorVisualTheme,
  now: number
): boolean {
  if (theme === 'default') return false;

  ctx.save();
  try {
  const velAngle = Math.atan2(star.vy || 1, star.vx || 0);

  // ---- THEMED FALLING TRAILS ----
  if (star.trail.length > 1) {
    ctx.lineCap = 'round';
    if (theme === 'examBook') {
      for (let i = 0; i < star.trail.length - 1; i++) {
        const a = star.trail[i];
        const b = star.trail[i + 1];
        const ratio = (i + 1) / star.trail.length;
        ctx.strokeStyle = ratio > 0.5 ? '#60a5fa' : '#1d4ed8';
        ctx.globalAlpha = ratio * 0.72;
        ctx.lineWidth = 2.5 + ratio * 6.5;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        // Fluttering tiny white exam paper sheets
        if (i % 2 === 0) {
          const jx = Math.sin(now * 0.015 + i * 2.4) * 7;
          ctx.globalAlpha = ratio * 0.92;
          bevelRect(ctx, a.x + jx - 3, a.y - 4, 6, 7, '#f8fafc', OUTLINE);
          rect(ctx, a.x + jx - 2, a.y - 2, 4, 1, '#ef4444');
        }
      }
    } else if (theme === 'musicNote') {
      // Shimmering 5-line golden musical staff ribbon
      const perpX = -Math.sin(velAngle);
      const perpY = Math.cos(velAngle);
      for (let line = -2; line <= 2; line++) {
        const off = line * 2.6;
        ctx.strokeStyle = line === 0 ? '#fef08a' : '#f59e0b';
        ctx.lineWidth = 1.2;
        ctx.globalAlpha = 0.65;
        ctx.beginPath();
        for (let i = 0; i < star.trail.length; i++) {
          const pt = star.trail[i];
          const wave = Math.sin(now * 0.014 - i * 0.6) * 2.2;
          const px = pt.x + perpX * (off + wave);
          const py = pt.y + perpY * (off + wave);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    } else if (theme === 'hotpot') {
      // Fiery spicy broth glow & rising pixel steam puffs
      for (let i = 0; i < star.trail.length - 1; i++) {
        const a = star.trail[i];
        const b = star.trail[i + 1];
        const ratio = (i + 1) / star.trail.length;
        ctx.strokeStyle = ratio > 0.6 ? '#fb923c' : '#dc2626';
        ctx.globalAlpha = ratio * 0.85;
        ctx.lineWidth = 3 + ratio * 10;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        if (i % 2 === 0) {
          ctx.globalAlpha = ratio * 0.6;
          const sx = a.x + Math.sin(now * 0.02 + i * 2) * 6;
          ctx.fillStyle = '#fef3c7';
          ctx.beginPath();
          ctx.arc(sx, a.y - 3, 2.5 + (1 - ratio) * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (theme === 'hourglass') {
      // Flowing cyan-gold chronal sand ribbon
      for (let i = 0; i < star.trail.length - 1; i++) {
        const a = star.trail[i];
        const b = star.trail[i + 1];
        const ratio = (i + 1) / star.trail.length;
        ctx.strokeStyle = i % 2 === 0 ? '#38bdf8' : '#facc15';
        ctx.globalAlpha = ratio * 0.8;
        ctx.lineWidth = 2.5 + ratio * 7;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    } else if (theme === 'umbrella') {
      // Sparkling neon rainbow rain streaks
      for (let i = 0; i < star.trail.length - 1; i++) {
        const a = star.trail[i];
        const b = star.trail[i + 1];
        const ratio = (i + 1) / star.trail.length;
        ctx.strokeStyle =
          THEME_RAINBOW[(i + Math.floor(now / 70)) % THEME_RAINBOW.length];
        ctx.globalAlpha = ratio * 0.82;
        ctx.lineWidth = 2 + ratio * 6.5;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        if (i % 2 === 0) {
          ctx.globalAlpha = ratio * 0.9;
          rect(ctx, a.x + ((i % 3) - 1) * 7, a.y - 2, 2, 5, '#e0f2fe');
        }
      }
    } else if (theme === 'parabolaMath') {
      // Neon cyan & gold mathematical coordinate sparks
      for (let i = 0; i < star.trail.length - 1; i++) {
        const a = star.trail[i];
        const b = star.trail[i + 1];
        const ratio = (i + 1) / star.trail.length;
        ctx.strokeStyle = ratio > 0.55 ? '#fde047' : '#22d3ee';
        ctx.globalAlpha = ratio * 0.78;
        ctx.lineWidth = 2 + ratio * 6;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        if (i % 2 === 0) {
          rect(ctx, a.x - 1, a.y - 1, 3, 3, '#fef08a');
        }
      }
    } else if (theme === 'chemFlask') {
      // Bubbling neon green & purple reagent vapor
      for (let i = 0; i < star.trail.length - 1; i++) {
        const a = star.trail[i];
        const b = star.trail[i + 1];
        const ratio = (i + 1) / star.trail.length;
        ctx.strokeStyle = i % 2 === 0 ? '#4ade80' : '#c084fc';
        ctx.globalAlpha = ratio * 0.78;
        ctx.lineWidth = 3 + ratio * 7.5;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        if (i % 2 === 0) {
          const bx = a.x + Math.sin(now * 0.02 + i * 2.5) * 6;
          drawOutlinedCircle(
            ctx,
            bx,
            a.y,
            2.2 + (1 - ratio) * 2.2,
            i % 4 === 0 ? '#86efac' : '#e879f9',
            OUTLINE,
            1
          );
        }
      }
    }
  }

  ctx.globalAlpha = 1;
  ctx.translate(Math.round(star.x), Math.round(star.y));
  if (star.visualScale && star.visualScale > 1.02) {
    ctx.scale(star.visualScale, star.visualScale);
  }

  // ---- THEMED FALLING HEADS ----
  if (theme === 'examBook') {
    ctx.rotate(star.spin * 0.55);
    // Glow backdrop
    ctx.fillStyle = '#3b82f6';
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Thick blue/white "五年高考" booklet
    bevelRect(ctx, -12, -13, 20, 25, '#1d4ed8', OUTLINE);
    rect(ctx, -10, -11, 3, 21, '#1e3a8a'); // spine
    rect(ctx, -6, -10, 12, 6, '#f8fafc'); // white title banner
    rect(ctx, -5, -8, 10, 2, '#2563eb'); // title pixel bars
    rect(ctx, -4, -1, 8, 2, '#facc15'); // gold seal bar
    rect(ctx, -3, 3, 6, 4, '#60a5fa'); // emblem
    rect(ctx, 7, -11, 2, 21, '#e2e8f0'); // page edges

    // Fluttering white "100" exam sheet peeking out
    ctx.save();
    try {
      ctx.translate(7, -4);
      ctx.rotate(0.28 + Math.sin(now * 0.02) * 0.12);
      bevelRect(ctx, -6, -8, 13, 16, '#ffffff', OUTLINE);
      // Crisp red "100" pixel digits
      rect(ctx, -4, -5, 1, 5, '#dc2626'); // '1'
      rect(ctx, -1, -5, 3, 5, '#dc2626'); // '0'
      rect(ctx, 0, -4, 1, 3, '#ffffff');
      rect(ctx, 3, -5, 3, 5, '#dc2626'); // '0'
      rect(ctx, 4, -4, 1, 3, '#ffffff');
      // Score underline & faint test lines
      rect(ctx, -4, 1, 9, 1, '#ef4444');
      rect(ctx, -4, 4, 8, 1, '#94a3b8');
      rect(ctx, -4, 6, 6, 1, '#94a3b8');
    } finally {
      ctx.restore();
    }
  } else if (theme === 'musicNote') {
    ctx.rotate(Math.sin(now * 0.012 + star.spin) * 0.22);
    ctx.fillStyle = '#facc15';
    ctx.globalAlpha = 0.32;
    ctx.beginPath();
    ctx.arc(0, 0, 16.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Double-beamed golden eighth-notes
    // Stems
    bevelRect(ctx, -6, -12, 4, 19, '#f59e0b', OUTLINE);
    bevelRect(ctx, 7, -15, 4, 19, '#f59e0b', OUTLINE);
    // Angled golden top beam + lower sub-beam
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-6, -12);
    ctx.lineTo(11, -15.5);
    ctx.lineTo(11, -11);
    ctx.lineTo(-6, -7.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-5, -6);
    ctx.lineTo(10, -9.2);
    ctx.lineTo(10, -6.5);
    ctx.lineTo(-5, -3.3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Two plump beveled oval noteheads
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(-7, 7, 5.5, 4.2, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(6, 4, 5.5, 4.2, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Specular shine dots & sparkles
    rect(ctx, -9, 5, 3, 2, '#fefce8');
    rect(ctx, 4, 2, 3, 2, '#fefce8');
    drawFourPointSpark(ctx, -12, -8, 2, '#ffffff');
    drawFourPointSpark(ctx, 13, -12, 2, '#fef08a');
  } else if (theme === 'hotpot') {
    // Sizzling spicy broth aura
    ctx.fillStyle = '#ef4444';
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(0, 0, 16.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.rotate(star.spin * 0.45);
    // Fiery curved Sichuan chili pepper
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-9, -8);
    ctx.quadraticCurveTo(4, -10, 12, 5);
    ctx.quadraticCurveTo(13, 12, 6, 11);
    ctx.quadraticCurveTo(-3, 5, -10, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bright crimson highlight along chili curve
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-6, -5);
    ctx.quadraticCurveTo(3, -5, 8, 5);
    ctx.stroke();
    rect(ctx, -4, -6, 3, 2, '#fef08a');

    // Green chili calyx & stem
    bevelRect(ctx, -13, -10, 6, 5, '#22c55e', OUTLINE);
    rect(ctx, -15, -12, 3, 3, '#16a34a');

    // Bobbing creamy-white striped fishball beside the chili
    const bob = Math.sin(now * 0.025) * 1.5;
    drawOutlinedCircle(ctx, -5, 7 + bob, 5.2, '#fef9c3', OUTLINE, 1.5);
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(-5, 7 + bob, 2.8, 0.2, Math.PI * 1.5);
    ctx.stroke();
    rect(ctx, -7, 4 + bob, 2, 2, '#ffffff');
  } else if (theme === 'hourglass') {
    ctx.rotate(Math.sin(now * 0.01) * 0.16);
    // Chronal cyan-gold aura
    ctx.fillStyle = '#38bdf8';
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Rotating ring of 8 golden clock ticks
    ctx.save();
    try {
      ctx.rotate(now * 0.004);
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        rect(
          ctx,
          Math.cos(a) * 14.5 - 1,
          Math.sin(a) * 14.5 - 1,
          2,
          2,
          k % 2 === 0 ? '#fde047' : '#38bdf8'
        );
      }
    } finally {
      ctx.restore();
    }

    // Twin glass bulbs
    ctx.fillStyle = 'rgba(186, 230, 253, 0.85)';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-8, -10);
    ctx.lineTo(8, -10);
    ctx.lineTo(2, 0);
    ctx.lineTo(8, 10);
    ctx.lineTo(-8, 10);
    ctx.lineTo(-2, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Upper golden sand & lower sand mound
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(-5.5, -7);
    ctx.lineTo(5.5, -7);
    ctx.lineTo(0, -1);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(-6, 9);
    ctx.lineTo(0, 3);
    ctx.lineTo(6, 9);
    ctx.closePath();
    ctx.fill();

    // Pouring central sand stream
    rect(ctx, -1, -2, 2, 10, '#fef08a');

    // Ornate golden top & bottom caps + side pillars
    bevelRect(ctx, -10, -13, 20, 4, '#f59e0b', OUTLINE);
    bevelRect(ctx, -10, 9, 20, 4, '#f59e0b', OUTLINE);
    rect(ctx, -8, -12, 16, 1, '#fef08a');
    rect(ctx, -8, 10, 16, 1, '#fef08a');
    rect(ctx, -8, -9, 1, 18, '#d97706');
    rect(ctx, 7, -9, 1, 18, '#d97706');
  } else if (theme === 'umbrella') {
    // Orient plunging downward along velocity vector
    ctx.rotate(velAngle + Math.PI / 2);

    // Neon glow
    const rb = Math.floor(now / 70) % THEME_RAINBOW.length;
    ctx.fillStyle = THEME_RAINBOW[rb];
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Shaft & curved golden J-handle trailing behind (+Y)
    bevelRect(ctx, -2, -16, 4, 29, '#facc15', OUTLINE);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(2.5, 13, 3.8, 0, Math.PI);
    ctx.stroke();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(2.5, 13, 3.8, 0, Math.PI);
    ctx.stroke();

    // Open 6-panel neon rainbow canopy pointing toward plunge tip (-Y)
    const panels = [
      { x0: -15, x1: -10, c: THEME_RAINBOW[0] },
      { x0: -10, x1: -5, c: THEME_RAINBOW[1] },
      { x0: -5, x1: 0, c: THEME_RAINBOW[2] },
      { x0: 0, x1: 5, c: THEME_RAINBOW[3] },
      { x0: 5, x1: 10, c: THEME_RAINBOW[4] },
      { x0: 10, x1: 15, c: THEME_RAINBOW[5] },
    ];
    for (const p of panels) {
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(p.x0, 2);
      ctx.lineTo(p.x1, 2);
      ctx.closePath();
      ctx.fill();
    }

    // Crisp outer canopy dome & scalloped bottom rim outline
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-15, 2);
    ctx.quadraticCurveTo(0, -19, 15, 2);
    ctx.quadraticCurveTo(10, -1, 5, 2);
    ctx.quadraticCurveTo(0, -1, -5, 2);
    ctx.quadraticCurveTo(-10, -1, -15, 2);
    ctx.closePath();
    ctx.stroke();

    // Bright glowing tip ferrule
    rect(ctx, -1, -18, 2, 5, '#ffffff');
    drawFourPointSpark(ctx, 0, -18, 2, '#e0f2fe');
  } else if (theme === 'parabolaMath') {
    ctx.rotate(Math.sin(now * 0.009) * 0.14);
    // Neon cyan-gold coordinate board
    ctx.fillStyle = '#22d3ee';
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    bevelRect(ctx, -14, -14, 28, 28, '#0f172a', '#22d3ee');
    // Subtle grid lines
    for (let g = -8; g <= 8; g += 4) {
      rect(ctx, g, -12, 1, 24, 'rgba(34, 211, 238, 0.22)');
      rect(ctx, -12, g, 24, 1, 'rgba(34, 211, 238, 0.22)');
    }
    // Bright cyan X & Y axes
    rect(ctx, -12, 4, 24, 1, '#38bdf8');
    rect(ctx, 0, -12, 1, 24, '#38bdf8');

    // Smooth glowing golden y = ax² parabola arc
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let px = -10; px <= 10; px += 1) {
      const py = 5 - (px * px) * 0.145;
      if (px === -10) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    // Vertex highlight dot
    rect(ctx, -1, 4, 3, 3, '#ffffff');

    // Crisp pixel golden "π" glyph in top-left corner
    rect(ctx, -11, -11, 7, 2, '#facc15');
    rect(ctx, -10, -9, 2, 5, '#facc15');
    rect(ctx, -7, -9, 2, 5, '#facc15');
    rect(ctx, -5, -5, 1, 1, '#facc15');
  } else if (theme === 'chemFlask') {
    ctx.rotate(star.spin * 0.5);
    // Luminescent toxic-green / violet aura
    ctx.fillStyle = '#4ade80';
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.arc(0, 2, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Glass Erlenmeyer conical flask silhouette
    ctx.fillStyle = 'rgba(224, 242, 254, 0.88)';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-4, -13);
    ctx.lineTo(4, -13);
    ctx.lineTo(4, -5);
    ctx.lineTo(12, 10);
    ctx.quadraticCurveTo(12, 13, 9, 13);
    ctx.lineTo(-9, 13);
    ctx.quadraticCurveTo(-12, 13, -12, 10);
    ctx.lineTo(-4, -5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing bubbling neon-green & purple reagent inside
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.moveTo(-6, 1);
    ctx.lineTo(6, 1);
    ctx.lineTo(10.5, 10);
    ctx.quadraticCurveTo(10.5, 11.5, 8.5, 11.5);
    ctx.lineTo(-8.5, 11.5);
    ctx.quadraticCurveTo(-10.5, 11.5, -10.5, 10);
    ctx.closePath();
    ctx.fill();

    // Purple reactive glow band & bubbles
    rect(ctx, -7, 6, 14, 4, '#a855f7');
    rect(ctx, -5, 2, 10, 2, '#86efac');
    const b1 = ((now * 0.02) % 8);
    drawOutlinedCircle(ctx, -2, 8 - b1, 1.8, '#dcfce7', '#15803d', 0.8);
    drawOutlinedCircle(ctx, 3, 10 - ((b1 + 4) % 8), 1.5, '#f5d0fe', '#7e22ce', 0.8);

    // Flask lip rim & glass highlight
    bevelRect(ctx, -6, -15, 12, 3, '#cbd5e1', OUTLINE);
    rect(ctx, -3, -11, 1, 7, '#ffffff');
    rect(ctx, -8, 3, 2, 6, 'rgba(255, 255, 255, 0.72)');
  }
  } finally {
    ctx.restore();
  }
  return true;
}

// =============================================================================
// 4. BLACK HOLE THEMES
// =============================================================================

export type BlackHoleTheme =
  | 'cosmicVoid'
  | 'eraser'
  | 'bassWave'
  | 'cyclone'
  | 'eightBall'
  | 'yoyoVortex'
  | 'dictionary'
  | 'newtonApple'
  | 'yarnBall';

export function resolveBlackHoleTheme(weapon: FurryWeaponDef): BlackHoleTheme {
  const text = weaponSearchText(weapon);
  if (/橡皮|eraser/.test(text)) return 'eraser';
  if (/贝斯|吉他|bass|guitar/.test(text)) return 'bassWave';
  if (/吸尘|旋风|vacuum|cyclone/.test(text)) return 'cyclone';
  if (/黑八|台球|eightball|billiard/.test(text)) return 'eightBall';
  if (/溜溜球|悠悠|yoyo/.test(text)) return 'yoyoVortex';
  if (/词典|字典|oxford|dict/.test(text)) return 'dictionary';
  if (/牛顿|苹果|newton|apple/.test(text)) return 'newtonApple';
  if (/绒球|毛线|yarn/.test(text)) return 'yarnBall';
  return 'cosmicVoid';
}

export function drawThemedBlackHole(
  ctx: CanvasRenderingContext2D,
  bh: BlackHoleOrb,
  theme: BlackHoleTheme,
  now: number
): boolean {
  if (theme === 'cosmicVoid') return false;

  const t = Math.max(0, Math.min(1, bh.life / Math.max(1, bh.maxLife)));
  const fade = Math.min(1, t * 4);
  const pulse = 0.92 + Math.sin(now / 75) * 0.08;
  const r = Math.max(6, bh.radius * fade * pulse);

  ctx.save();
  try {
    ctx.translate(Math.round(bh.x), Math.round(bh.y));

    if (theme === 'eraser') {
    // Erasure void ring
    ctx.strokeStyle = '#94a3b8';
    ctx.globalAlpha = 0.36 * fade;
    ctx.lineWidth = 2;
    ctx.setLineDash(DASH_4_4);
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash(DASH_EMPTY);

    // Soft pale-blue erasure haze
    ctx.fillStyle = '#e0f2fe';
    ctx.globalAlpha = 0.22 * fade;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.25, 0, Math.PI * 2);
    ctx.fill();

    // Swirling white & sky-blue rubber eraser shavings
    ctx.globalAlpha = 0.95 * fade;
    for (let i = 0; i < 8; i++) {
      const ang = bh.spin * 1.6 + (i * Math.PI) / 4;
      const dist = r * (0.95 + (i % 3) * 0.28);
      const sx = Math.cos(ang) * dist;
      const sy = Math.sin(ang) * dist;
      ctx.save();
      try {
        ctx.translate(sx, sy);
        ctx.rotate(ang + Math.PI / 2);
        bevelRect(
          ctx,
          -3,
          -1,
          6,
          3,
          i % 2 === 0 ? '#f8fafc' : '#38bdf8',
          OUTLINE
        );
      } finally {
        ctx.restore();
      }
    }

    // Spinning 2-tone school rubber eraser core
    ctx.rotate(bh.spin * 0.7);
    const ew = Math.max(14, r * 1.05);
    const eh = Math.max(10, r * 0.72);
    bevelRect(ctx, -ew * 0.5, -eh * 0.5, ew, eh, '#f8fafc', OUTLINE);
    bevelRect(
      ctx,
      -ew * 0.5,
      -eh * 0.5,
      ew * 0.56,
      eh,
      '#2563eb',
      OUTLINE
    );
    rect(ctx, -ew * 0.4, -eh * 0.2, ew * 0.36, 2, '#93c5fd');
  } else if (theme === 'bassWave') {
    // Expanding concentric neon soundwave rings
    for (let ring = 0; ring < 3; ring++) {
      const phase = ((now * 0.0025 + ring * 0.33) % 1);
      const rr = r * (0.75 + phase * 1.45);
      ctx.strokeStyle = ring % 2 === 0 ? '#38bdf8' : '#c084fc';
      ctx.globalAlpha = (1 - phase) * 0.75 * fade;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Circular equalizer bars around the speaker
    ctx.save();
    try {
      ctx.rotate(bh.spin * 0.5);
      ctx.globalAlpha = 0.9 * fade;
      for (let b = 0; b < 12; b++) {
        const a = (b * Math.PI) / 6;
        const barH = 3 + Math.abs(Math.sin(now * 0.02 + b * 1.3)) * (r * 0.42);
        const rIn = r * 0.85;
        ctx.strokeStyle = b % 2 === 0 ? '#22d3ee' : '#e879f9';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
        ctx.lineTo(Math.cos(a) * (rIn + barH), Math.sin(a) * (rIn + barH));
        ctx.stroke();
      }
    } finally {
      ctx.restore();
    }

    // Pulsing heavy-metal woofer speaker cone core
    ctx.globalAlpha = fade;
    const bassBeat = 1 + Math.sin(now * 0.03) * 0.1;
    drawOutlinedCircle(ctx, 0, 0, r * 0.78 * bassBeat, '#1e293b', OUTLINE, 2);
    drawOutlinedCircle(ctx, 0, 0, r * 0.58 * bassBeat, '#334155', '#38bdf8', 1.5);
    drawOutlinedCircle(ctx, 0, 0, r * 0.28 * bassBeat, '#0f172a', '#e879f9', 1.6);
    rect(ctx, -2, -3, 3, 2, '#f8fafc');
  } else if (theme === 'cyclone') {
    // Silver spiral wind funnel
    ctx.fillStyle = '#cbd5e1';
    ctx.globalAlpha = 0.2 * fade;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.75, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    try {
      ctx.rotate(bh.spin * 1.8);
      ctx.lineCap = 'round';
      for (let arm = 0; arm < 4; arm++) {
        const baseA = (arm * Math.PI) / 2;
        ctx.strokeStyle = arm % 2 === 0 ? '#f8fafc' : '#38bdf8';
        ctx.globalAlpha = 0.88 * fade;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let s = 0; s <= 12; s++) {
          const f = s / 12;
          const ang = baseA + f * 2.5;
          const rad = r * (0.28 + f * 1.55);
          const px = Math.cos(ang) * rad;
          const py = Math.sin(ang) * rad;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }

      // Suction dust motes
      for (let d = 0; d < 6; d++) {
        const da = d * 1.05 + bh.spin * 0.9;
        const dr = r * (0.85 + (d % 3) * 0.35);
        rect(
          ctx,
          Math.cos(da) * dr - 1,
          Math.sin(da) * dr - 1,
          3,
          3,
          d % 2 === 0 ? '#e2e8f0' : '#bae6fd'
        );
      }

      // Metallic turbine suction hub core
      ctx.globalAlpha = fade;
      drawOutlinedCircle(ctx, 0, 0, r * 0.52, '#64748b', OUTLINE, 1.8);
      drawOutlinedCircle(ctx, 0, 0, r * 0.25, '#e0f2fe', '#0284c7', 1.4);
    } finally {
      ctx.restore();
    }
  } else if (theme === 'eightBall') {
    // Pool-table emerald & gold gravity border
    ctx.strokeStyle = '#16a34a';
    ctx.globalAlpha = 0.42 * fade;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.85, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#facc15';
    ctx.globalAlpha = 0.32 * fade;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.35, 0, Math.PI * 2);
    ctx.stroke();

    // 4 orbiting mini colored pool balls
    const miniCols = ['#facc15', '#2563eb', '#dc2626', '#9333ea'];
    ctx.globalAlpha = fade;
    for (let i = 0; i < 4; i++) {
      const a = bh.spin * 1.3 + (i * Math.PI) / 2;
      const dist = r * 1.35;
      const bx = Math.cos(a) * dist;
      const by = Math.sin(a) * dist;
      drawOutlinedCircle(ctx, bx, by, Math.max(3.5, r * 0.22), miniCols[i], OUTLINE, 1.3);
      rect(ctx, bx - 1, by - 1, 2, 2, '#ffffff');
    }

    // Giant glossy black #8 billiard ball
    const ballR = Math.max(10, r * 0.78);
    drawOutlinedCircle(ctx, 0, 0, ballR, '#09090b', OUTLINE, 2);
    // Glossy specular crescent
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, ballR * 0.74, -2.5, -1.6);
    ctx.stroke();

    // White center badge + crisp pixel "8"
    const badgeR = Math.max(5, ballR * 0.46);
    drawOutlinedCircle(ctx, 0, 0, badgeR, '#f8fafc', '#cbd5e1', 1);
    rect(ctx, -2, -4, 5, 2, OUTLINE);
    rect(ctx, -2, -1, 5, 2, OUTLINE);
    rect(ctx, -2, 2, 5, 2, OUTLINE);
    rect(ctx, -3, -3, 2, 2, OUTLINE);
    rect(ctx, 2, -3, 2, 2, OUTLINE);
    rect(ctx, -3, 0, 2, 3, OUTLINE);
    rect(ctx, 2, 0, 2, 3, OUTLINE);
  } else if (theme === 'yoyoVortex') {
    // Coiled glowing neon string spiral rings
    ctx.save();
    try {
      ctx.rotate(bh.spin * 1.5);
      for (let s = 0; s < 3; s++) {
        ctx.strokeStyle = THEME_RAINBOW[(s * 2 + Math.floor(now / 70)) % 6];
        ctx.globalAlpha = 0.75 * fade;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        const base = (s * Math.PI * 2) / 3;
        ctx.arc(0, 0, r * (0.95 + s * 0.34), base, base + Math.PI * 1.35);
        ctx.stroke();
      }

      // Fast-spinning neon yo-yo core
      ctx.globalAlpha = fade;
      const yr = Math.max(9, r * 0.72);
      drawOutlinedCircle(ctx, 0, 0, yr, '#ec4899', OUTLINE, 2);
      drawOutlinedCircle(ctx, 0, 0, yr * 0.72, '#1e1b4b', '#38bdf8', 1.6);
      // Star spokes inside yo-yo cap
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.6;
      for (let k = 0; k < 5; k++) {
        const a = (k * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * yr * 0.65, Math.sin(a) * yr * 0.65);
        ctx.stroke();
      }
      drawOutlinedCircle(ctx, 0, 0, yr * 0.24, '#ffffff', '#f472b6', 1.4);
    } finally {
      ctx.restore();
    }
  } else if (theme === 'dictionary') {
    // Warm parchment-gold gravity field
    ctx.strokeStyle = '#f59e0b';
    ctx.globalAlpha = 0.38 * fade;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.85, 0, Math.PI * 2);
    ctx.stroke();

    // Orbiting white A-Z pages
    ctx.globalAlpha = 0.95 * fade;
    for (let i = 0; i < 6; i++) {
      const a = bh.spin * 1.15 + (i * Math.PI) / 3;
      const dist = r * (1.1 + (i % 2) * 0.34);
      const px = Math.cos(a) * dist;
      const py = Math.sin(a) * dist;
      ctx.save();
      try {
        ctx.translate(px, py);
        ctx.rotate(a + Math.PI / 2);
        bevelRect(ctx, -4, -5, 8, 10, '#fffbeb', OUTLINE);
        // Tiny pixel letter mark (A / B / Z feel)
        const glyphCol = i % 2 === 0 ? '#b91c1c' : '#1e3a8a';
        rect(ctx, -2, -3, 4, 1, glyphCol);
        rect(ctx, -2, -1, 4, 1, glyphCol);
        rect(ctx, -2, 1, 3, 1, '#64748b');
      } finally {
        ctx.restore();
      }
    }

    // Spinning open hardcover red & gold dictionary core
    ctx.save();
    try {
      ctx.rotate(Math.sin(bh.spin * 0.6) * 0.35);
      const bw = Math.max(16, r * 1.25);
      const bhH = Math.max(12, r * 0.85);
      bevelRect(ctx, -bw * 0.55, -bhH * 0.5, bw * 1.1, bhH, '#991b1b', OUTLINE);
      bevelRect(ctx, -bw * 0.48, -bhH * 0.44, bw * 0.46, bhH * 0.84, '#fffbeb', OUTLINE);
      bevelRect(ctx, bw * 0.02, -bhH * 0.44, bw * 0.46, bhH * 0.84, '#fffbeb', OUTLINE);
      // Gold bookmark ribbon & page text lines
      rect(ctx, -1, -bhH * 0.45, 2, bhH * 1.05, '#facc15');
      rect(ctx, -bw * 0.38, -2, bw * 0.28, 1, '#64748b');
      rect(ctx, -bw * 0.38, 1, bw * 0.25, 1, '#64748b');
      rect(ctx, bw * 0.1, -2, bw * 0.28, 1, '#64748b');
      rect(ctx, bw * 0.1, 1, bw * 0.25, 1, '#64748b');
    } finally {
      ctx.restore();
    }
  } else if (theme === 'newtonApple') {
    // Golden gravity-well contour rings
    for (let ring = 0; ring < 3; ring++) {
      ctx.strokeStyle = ring === 0 ? '#fde047' : '#f59e0b';
      ctx.globalAlpha = (0.58 - ring * 0.14) * fade;
      ctx.lineWidth = ring === 0 ? 2.2 : 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, r * (1.05 + ring * 0.42), 0, Math.PI * 2);
      ctx.stroke();
    }

    // 3 orbiting mini apples
    ctx.globalAlpha = fade;
    for (let i = 0; i < 3; i++) {
      const a = bh.spin * 1.4 + (i * Math.PI * 2) / 3;
      const dist = r * 1.38;
      const ax = Math.cos(a) * dist;
      const ay = Math.sin(a) * dist;
      drawOutlinedCircle(
        ctx,
        ax,
        ay,
        Math.max(3.4, r * 0.2),
        i === 1 ? '#4ade80' : '#ef4444',
        OUTLINE,
        1.2
      );
      rect(ctx, ax - 1, ay - Math.max(3.4, r * 0.2) - 2, 2, 2, '#22c55e');
    }

    // Central gleaming crimson Newton apple
    const ar = Math.max(8, r * 0.64);
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(0, -ar * 0.65);
    ctx.bezierCurveTo(ar * 0.9, -ar * 1.25, ar * 1.25, ar * 0.35, 0, ar * 0.98);
    ctx.bezierCurveTo(-ar * 1.25, ar * 0.35, -ar * 0.9, -ar * 1.25, 0, -ar * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bright red highlight & crisp white shine
    rect(ctx, -ar * 0.45, -ar * 0.35, 3, 4, '#fca5a5');
    rect(ctx, -ar * 0.42, -ar * 0.32, 2, 2, '#ffffff');
    // Stem & emerald leaf
    rect(ctx, -1, -ar * 1.15, 2, Math.max(4, ar * 0.52), '#78350f');
    bevelRect(ctx, 1, -ar * 1.1, 6, 4, '#22c55e', OUTLINE);
  } else if (theme === 'yarnBall') {
    // Deep violet-magenta nebula pull halo
    ctx.fillStyle = '#a855f7';
    ctx.globalAlpha = 0.24 * fade;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.55, 0, Math.PI * 2);
    ctx.fill();

    // Loose wavy yarn tails whipping outward
    ctx.save();
    try {
      ctx.rotate(bh.spin * 0.9);
      const tailCols = ['#f472b6', '#38bdf8', '#fde047', '#c084fc'];
      ctx.lineCap = 'round';
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2;
        ctx.strokeStyle = tailCols[k];
        ctx.globalAlpha = 0.85 * fade;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6);
        const midA = a + 0.55 + Math.sin(now * 0.015 + k) * 0.2;
        const endA = a + 1.15;
        ctx.quadraticCurveTo(
          Math.cos(midA) * r * 1.35,
          Math.sin(midA) * r * 1.35,
          Math.cos(endA) * r * 1.75,
          Math.sin(endA) * r * 1.75
        );
        ctx.stroke();
      }

      // Plump crisscrossed furry yarn ball core
      ctx.globalAlpha = fade;
      const yr = Math.max(9, r * 0.78);
      drawOutlinedCircle(ctx, 0, 0, yr, '#9333ea', OUTLINE, 2);

      ctx.save();
      try {
        ctx.beginPath();
        ctx.arc(0, 0, yr - 1.2, 0, Math.PI * 2);
        ctx.clip();
        const strandCols = ['#f472b6', '#c084fc', '#38bdf8', '#fde047'];
        for (let s = 0; s < 4; s++) {
          ctx.save();
          try {
            ctx.rotate((s * Math.PI) / 4);
            ctx.strokeStyle = strandCols[s];
            ctx.lineWidth = 2.1;
            for (let off = -yr * 0.55; off <= yr * 0.55; off += yr * 0.36) {
              ctx.beginPath();
              ctx.arc(0, off * 1.6, yr * 1.05, 0, Math.PI * 2);
              ctx.stroke();
            }
          } finally {
            ctx.restore();
          }
        }
      } finally {
        ctx.restore();
      }

      // Re-stroke crisp dark outer silhouette
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, yr, 0, Math.PI * 2);
      ctx.stroke();
    } finally {
      ctx.restore();
    }
  }
  } finally {
    ctx.restore();
  }
  return true;
}
