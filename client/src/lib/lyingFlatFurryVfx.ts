/**
 * Koi-Fish-Grade Native 2x Furry Turret, Building, Projectile & Flashlight Darkness Engine
 * for 《躺平发育：福瑞猛鬼宿舍》 (Lying Flat: Furry Haunted Dormitory).
 *
 * Strictly ZERO ctx.shadowBlur — uses crisp 2x sub-pixel art (`ctx.scale(0.5, 0.5)`)
 * and an offscreen `destination-out` dynamic darkness/flashlight mask for silky 60 FPS!
 */

import {
  FOUNTAIN_BOUNDS,
  TILE_SIZE,
  tileToWorldCenter,
} from './lyingFlatMap';
import {
  getTurretSpec,
  type DormBuilding,
  type DormOccupant,
  type DormRoomState,
  type DreamHunterState,
  type LyingFlatProjectile,
} from './lyingFlatTypes';
import {
  drawMeacDimensionCut,
  drawMeacTaperedKnifeLight,
} from './meacSlashEngine';

const RAINBOW = ['#ff4d6d', '#fb923c', '#facc15', '#4ade80', '#38bdf8', '#a855f7'] as const;

function px2(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function box2(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  outline = '#0b1120',
  hi?: string
) {
  px2(ctx, x - 1, y - 1, w + 2, h + 2, outline);
  px2(ctx, x, y, w, h, fill);
  if (hi && h >= 4) {
    px2(ctx, x, y, w, Math.max(2, Math.floor(h * 0.3)), hi);
  }
}

// ===========================================================================
// 1. NATIVE 2x FURRY-THEMED MAIN TURRETS (Lv.1 -> Lv.10, ZERO HOMOGENEITY!)
// ===========================================================================

export function drawHiResFurryTurret(
  ctx: CanvasRenderingContext2D,
  b: DormBuilding,
  cx: number,
  cy: number,
  now: number,
  skinTrim?: string,
  skinGem?: string
) {
  const spec = getTurretSpec(b.level);
  const recoilPx = Math.min(5, b.recoil * 5);
  const shift = Math.floor(now / 120) % RAINBOW.length;

  ctx.save();
  try {
    ctx.translate(Math.round(cx), Math.round(cy));
    ctx.scale(0.5, 0.5);
    ctx.imageSmoothingEnabled = false;

    // Sculpted octagonal 2x turret base pad with paw-bolt rivets
    box2(ctx, -20, -20, 40, 40, '#1e293b', '#090d16', '#334155');
    px2(ctx, -16, -16, 32, 32, '#0f172a');
    const rivet = skinTrim || spec.color;
    px2(ctx, -17, -17, 4, 4, rivet);
    px2(ctx, 13, -17, 4, 4, rivet);
    px2(ctx, -17, 13, 4, 4, rivet);
    px2(ctx, 13, 13, 4, 4, rivet);

    // Rotating turret carriage + recoil kick
    ctx.rotate(b.aimAngle);
    ctx.translate(Math.round(-recoilPx * 2), 0);

    if (b.level === 1) {
      // Lv.1 绒爪松果炮: Carved oak stump with cute pointed fox-ears & pinecone chute!
      box2(ctx, -12, -12, 24, 24, '#92400e', '#1c0f06', '#d97706');
      // Fox ears perched on turret sides
      box2(ctx, -8, -17, 8, 6, '#b45309', '#1c0f06', '#fbbf24');
      px2(ctx, -6, -15, 4, 3, '#fda4af');
      box2(ctx, -8, 11, 8, 6, '#b45309', '#1c0f06', '#fbbf24');
      px2(ctx, -6, 12, 4, 3, '#fda4af');
      // Wooden spring launcher barrel + loaded pinecone
      box2(ctx, 6, -6, 22, 12, '#78350f', '#1c0f06', '#b45309');
      box2(ctx, 22, -7, 8, 14, '#a16207', '#1c0f06', '#fde68a');
      px2(ctx, -4, -4, 8, 8, '#fde68a'); // paw badge
    } else if (b.level === 2) {
      // Lv.2 柴犬骨叉弩: Shiba-eared heavy crossbow with taut crimson bowstring & bone bolt!
      box2(ctx, -12, -11, 24, 22, '#d97706', '#291002', '#fde68a');
      // Shiba triangular ears
      box2(ctx, -9, -16, 7, 6, '#f59e0b', '#291002', '#fef3c7');
      box2(ctx, -9, 10, 7, 6, '#f59e0b', '#291002', '#fef3c7');
      // Curved crossbow prod arms
      box2(ctx, 6, -18, 7, 36, '#78350f', '#1c0f06', '#b45309');
      px2(ctx, 4, -15, 2, 30, '#f43f5e'); // taut string
      // Ivory bone bolt loaded in rail
      box2(ctx, 2, -4, 26, 8, '#f8fafc', '#1e293b', '#ffffff');
      px2(ctx, 25, -6, 5, 12, '#e2e8f0');
    } else if (b.level === 3) {
      // Lv.3 猫爪鱼干炮: Sleek blue-steel cat-ear launcher firing silver sardine harpoons!
      box2(ctx, -13, -12, 26, 24, '#3b82f6', '#0f172a', '#93c5fd');
      // Pointed cat ears
      box2(ctx, -8, -18, 7, 7, '#60a5fa', '#0f172a', '#dbeafe');
      px2(ctx, -6, -16, 3, 3, '#f472b6');
      box2(ctx, -8, 11, 7, 7, '#60a5fa', '#0f172a', '#dbeafe');
      px2(ctx, -6, 13, 3, 3, '#f472b6');
      // Silver harpoon rail & gleaming fish-fin spearhead
      box2(ctx, 8, -5, 24, 10, '#64748b', '#0f172a', '#cbd5e1');
      box2(ctx, 26, -8, 9, 16, '#38bdf8', '#082f49', '#e0f2fe');
      px2(ctx, 32, -3, 5, 6, '#ffffff');
    } else if (b.level === 4) {
      // Lv.4 水獭泡泡机: Brass-and-aqua otter dome with dual foaming bubble blowers!
      box2(ctx, -13, -13, 26, 26, '#0891b2', '#083344', '#67e8f9');
      // Cute rounded otter ears
      box2(ctx, -7, -17, 7, 5, '#0e7490', '#083344', '#a5f3fc');
      box2(ctx, -7, 12, 7, 5, '#0e7490', '#083344', '#a5f3fc');
      // Brass bubble nozzle & shimmering glass dome
      box2(ctx, 7, -9, 18, 18, '#22d3ee', '#083344', '#cffafe');
      box2(ctx, 24, -10, 6, 20, '#f59e0b', '#451a03', '#fef08a');
      px2(ctx, -5, -5, 10, 10, '#cffafe');
      px2(ctx, -3, -3, 4, 4, '#ffffff');
    } else if (b.level === 5) {
      // Lv.5 狐火射线塔: Kitsune-mask crimson emitter with twin ruby focusing prisms!
      box2(ctx, -14, -13, 28, 26, '#f8fafc', '#1f0711', '#ffffff');
      // Crimson kitsune forehead markings + tall fox ears
      box2(ctx, -10, -20, 9, 8, '#e11d48', '#1f0711', '#fda4af');
      box2(ctx, -10, 12, 9, 8, '#e11d48', '#1f0711', '#fda4af');
      px2(ctx, -6, -8, 12, 3, '#e11d48');
      px2(ctx, -6, 5, 12, 3, '#e11d48');
      // Ruby emitter barrel
      box2(ctx, 8, -7, 25, 14, '#be123c', '#1f0711', '#fb7185');
      px2(ctx, 11, -3, 21, 6, '#ffe4e6');
      px2(ctx, 14, -1, 18, 2, '#ffffff');
    } else if (b.level === 6) {
      // Lv.6 河狸水压炮: Twin-tank pressurized beaver hydro cannon with pulsing pressure gauge!
      box2(ctx, -14, -14, 26, 28, '#0284c7', '#082f49', '#38bdf8');
      // Twin side water tanks
      box2(ctx, -10, -19, 18, 6, '#0ea5e9', '#082f49', '#bae6fd');
      box2(ctx, -10, 13, 18, 6, '#0ea5e9', '#082f49', '#bae6fd');
      // Heavy hydro nozzle
      box2(ctx, 8, -7, 24, 14, '#0369a1', '#082f49', '#7dd3fc');
      box2(ctx, 28, -9, 7, 18, '#38bdf8', '#082f49', '#ffffff');
      px2(ctx, -4, -4, 8, 8, '#facc15');
    } else if (b.level === 7) {
      // Lv.7 雷猫轨道炮: Cat-ear electromagnetic twin-railgun with glowing plasma core!
      box2(ctx, -14, -14, 28, 28, '#1e3a8a', '#090d16', '#3b82f6');
      // Electrified cat-ear antennae
      box2(ctx, -8, -20, 8, 7, '#38bdf8', '#090d16', '#e0f2fe');
      box2(ctx, -8, 13, 8, 7, '#38bdf8', '#090d16', '#e0f2fe');
      // Twin parallel accelerator rails + glowing inner channel
      box2(ctx, 8, -13, 28, 6, '#38bdf8', '#090d16', '#e0f2fe');
      box2(ctx, 8, 7, 28, 6, '#38bdf8', '#090d16', '#e0f2fe');
      const zap = Math.floor(now / 70) % 2 === 0;
      px2(ctx, 8, -4, 24, 8, zap ? '#67e8f9' : '#38bdf8');
      px2(ctx, 10, -2, 22, 4, '#ffffff');
      box2(ctx, -6, -6, 12, 12, '#67e8f9', '#090d16', '#ffffff');
    } else if (b.level === 8) {
      // Lv.8 银狼月脉冲: Crescent-crowned silver-wolf emitter with violet lunar core!
      box2(ctx, -14, -14, 28, 28, '#4c1d95', '#120726', '#8b5cf6');
      // Tall swept wolf ears
      box2(ctx, -10, -21, 10, 8, '#cbd5e1', '#120726', '#ffffff');
      box2(ctx, -10, 13, 10, 8, '#cbd5e1', '#120726', '#ffffff');
      // Crescent lunar barrel cradle
      box2(ctx, 6, -10, 26, 20, '#7c3aed', '#120726', '#c4b5fd');
      px2(ctx, 10, -5, 21, 10, '#f5d0fe');
      px2(ctx, 14, -2, 17, 4, '#ffffff');
      px2(ctx, -5, -5, 10, 10, '#e879f9');
    } else if (b.level === 9) {
      // Lv.9 虹羽棱镜塔: Rotating rainbow-feather crystal prism cannon!
      const c1 = RAINBOW[shift];
      const c2 = RAINBOW[(shift + 2) % RAINBOW.length];
      const c3 = RAINBOW[(shift + 4) % RAINBOW.length];
      box2(ctx, -15, -15, 30, 30, '#312e81', '#0b0820', '#6366f1');
      // Swept feather wings
      box2(ctx, -12, -22, 14, 7, c1, '#0b0820', '#ffffff');
      box2(ctx, -12, 15, 14, 7, c3, '#0b0820', '#ffffff');
      // Faceted prism barrel
      box2(ctx, 6, -11, 26, 22, c1, '#0b0820', '#ffffff');
      px2(ctx, 10, -7, 22, 14, c2);
      px2(ctx, 14, -3, 18, 6, '#ffffff');
      box2(ctx, -6, -6, 12, 12, '#ffffff', '#0b0820');
    } else {
      // Lv.10 九尾星穹炮: Ornate golden nine-tail twin-cannon with radiant solar core!
      box2(ctx, -16, -16, 32, 32, '#b45309', '#2b1304', '#facc15');
      // Fanned golden nine-tail crest behind turret
      for (let t = -2; t <= 2; t++) {
        box2(ctx, -23 + Math.abs(t) * 2, t * 7 - 3, 9, 6, t % 2 === 0 ? '#facc15' : '#fb923c', '#2b1304', '#fef9c3');
      }
      // Twin golden solar cannon barrels
      box2(ctx, 6, -14, 30, 10, '#f59e0b', '#2b1304', '#fef08a');
      box2(ctx, 6, 4, 30, 10, '#f59e0b', '#2b1304', '#fef08a');
      px2(ctx, 10, -4, 24, 8, '#ffffff');
      box2(ctx, -8, -8, 16, 16, '#fef08a', '#2b1304', '#ffffff');
    }

    // Optional equipped dorm skin jewel inlay
    if (skinTrim && skinGem) {
      px2(ctx, -8, -10, 16, 3, skinTrim);
      px2(ctx, -8, 7, 16, 3, skinTrim);
      px2(ctx, -2, -2, 4, 4, skinGem);
    }

    // Blazing 2x Muzzle Flash Burst when firing!
    if (b.recoil > 0.55) {
      const f = Math.min(1, (b.recoil - 0.55) / 0.45);
      const tipX = b.level >= 7 ? 38 : 34;
      const r = Math.round(14 + f * 14);
      ctx.fillStyle = spec.glowColor;
      ctx.globalAlpha = 0.48 * f;
      ctx.beginPath();
      ctx.arc(tipX, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      const arm = Math.round(9 + f * 10);
      px2(ctx, tipX - 2, -arm, 4, arm * 2, spec.glowColor);
      px2(ctx, tipX - 4, -3, arm + 10, 6, spec.color);
      px2(ctx, tipX - 2, -2, arm + 6, 4, '#ffffff');
    }
  } finally {
    ctx.restore();
  }
}

// ===========================================================================
// 2. NATIVE 2x SPECIALTY FURRY TOWERS (4 NEW + 3 UPGRADED + HAMSTER WHEEL!)
// ===========================================================================

export function drawHiResFurrySpecialtyTower(
  ctx: CanvasRenderingContext2D,
  b: DormBuilding,
  cx: number,
  cy: number,
  now: number
): boolean {
  const kind = b.kind;
  if (
    kind !== 'honeyMortar' &&
    kind !== 'flameDragon' &&
    kind !== 'sakuraBlade' &&
    kind !== 'koiBell' &&
    kind !== 'iceTower' &&
    kind !== 'lightningTower' &&
    kind !== 'spellAltar' &&
    !(kind === 'console' && b.level === 1)
  ) {
    return false;
  }

  ctx.save();
  try {
    ctx.translate(Math.round(cx), Math.round(cy));
    ctx.scale(0.5, 0.5);
    ctx.imageSmoothingEnabled = false;

    if (kind === 'console' && b.level === 1) {
      // 仓鼠跑轮发电 (Live spinning brass wheel with running cute pixel hamster!)
      box2(ctx, -20, 12, 40, 10, '#78350f', '#1c0f06', '#b45309');
      // Spinning wheel rim & spokes
      const rot = now * 0.012 + b.tx;
      ctx.save();
      try {
        ctx.translate(0, -2);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(0, 0, 17, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 2;
        for (let i = 0; i < 4; i++) {
          const a = rot + (i * Math.PI) / 4;
          ctx.beginPath();
          ctx.moveTo(Math.round(Math.cos(a) * -15), Math.round(Math.sin(a) * -15));
          ctx.lineTo(Math.round(Math.cos(a) * 15), Math.round(Math.sin(a) * 15));
          ctx.stroke();
        }
      } finally {
        ctx.restore();
      }
      // Cute running chubby golden hamster inside bottom of wheel!
      const hop = Math.abs(Math.sin(now * 0.022 + b.tx)) * 3;
      box2(ctx, -7, Math.round(1 - hop), 14, 10, '#f59e0b', '#291002', '#fde68a');
      px2(ctx, -5, Math.round(-2 - hop), 4, 4, '#f59e0b'); // round ear
      px2(ctx, 2, Math.round(-2 - hop), 4, 4, '#f59e0b');
      px2(ctx, 3, Math.round(4 - hop), 2, 2, '#0f172a'); // eye
      px2(ctx, -2, Math.round(6 - hop), 7, 4, '#fffbeb'); // cream belly
      // Floating golden lightning spark!
      const bob = Math.round(Math.sin(now * 0.01) * 3);
      px2(ctx, 16, -18 + bob, 5, 4, '#fef08a');
      px2(ctx, 14, -14 + bob, 5, 4, '#facc15');
      return true;
    }

    if (kind === 'honeyMortar') {
      // 熊熊蜂蜜炮: Carved wooden bear-faced honey pot with dripping amber honey & orbiting bee!
      box2(ctx, -18, 8, 36, 14, '#78350f', '#1c0f06', '#b45309');
      // Plump golden honey barrel with cute bear ears
      box2(ctx, -15, -16, 8, 8, '#92400e', '#1c0f06', '#d97706');
      box2(ctx, 7, -16, 8, 8, '#92400e', '#1c0f06', '#d97706');
      box2(ctx, -16, -12, 32, 24, '#d97706', '#291002', '#fbbf24');
      // Overflowing golden honey glaze drips!
      px2(ctx, -14, -12, 28, 7, '#facc15');
      px2(ctx, -12, -5, 5, 8, '#facc15');
      px2(ctx, 2, -5, 6, 10, '#f59e0b');
      px2(ctx, -10, -10, 18, 3, '#fef9c3');
      // Cute bear face emblem on pot front
      px2(ctx, -6, 1, 3, 3, '#291002');
      px2(ctx, 3, 1, 3, 3, '#291002');
      px2(ctx, -2, 4, 4, 3, '#451a03');
      // Orbiting tiny bumblebee
      const ba = now * 0.007 + b.tx;
      const bx = Math.round(Math.cos(ba) * 20);
      const by = Math.round(-12 + Math.sin(ba * 1.6) * 6);
      px2(ctx, bx - 3, by - 2, 6, 4, '#facc15');
      px2(ctx, bx - 1, by - 2, 2, 4, '#0f172a');
      px2(ctx, bx - 1, by - 5, 3, 3, '#e0f2fe');
    } else if (kind === 'flameDragon') {
      // 幼龙喷火炉: Chubby pixel dragon-head brazier rotating toward target with glowing throat embers!
      box2(ctx, -18, 8, 36, 14, '#450a0a', '#090d16', '#7f1d1d');
      ctx.rotate(b.aimAngle);
      const kick = Math.round(b.recoil * 6);
      ctx.translate(-kick, 0);
      // Curved golden dragon horns
      box2(ctx, -16, -18, 10, 6, '#facc15', '#291002', '#fef08a');
      box2(ctx, -16, 12, 10, 6, '#facc15', '#291002', '#fef08a');
      // Armored crimson-orange dragon snout
      box2(ctx, -14, -13, 28, 26, '#dc2626', '#1f0711', '#f97316');
      box2(ctx, 10, -10, 16, 20, '#ea580c', '#1f0711', '#fb923c');
      // Fierce glowing golden eyes
      px2(ctx, -2, -9, 5, 4, '#fef08a');
      px2(ctx, -2, 5, 5, 4, '#fef08a');
      px2(ctx, 1, -8, 2, 2, '#ffffff');
      px2(ctx, 1, 6, 2, 2, '#ffffff');
      // Flickering furnace mouth glow
      const flick = Math.floor(now / 65) % 2 === 0;
      px2(ctx, 22, -6, 6, 12, flick ? '#fef08a' : '#fb923c');
      px2(ctx, 25, -3, 4, 6, '#ffffff');
    } else if (kind === 'sakuraBlade') {
      // 樱狼飞刃塔: Ornate dark-cherry shrine pedestal with high-RPM 4-blade sakura shuriken mill!
      box2(ctx, -18, 8, 36, 14, '#831843', '#1f0711', '#db2777');
      px2(ctx, -12, 12, 24, 4, '#fbcfe8');
      // High-speed rotating 4-petal sakura steel windmill
      ctx.save();
      try {
        ctx.translate(0, -4);
        ctx.rotate(now * (b.recoil > 0.2 ? 0.028 : 0.011) + b.tx);
        for (let i = 0; i < 4; i++) {
          ctx.rotate(Math.PI / 2);
          box2(ctx, 4, -5, 18, 10, '#f472b6', '#4a044e', '#fbcfe8');
          px2(ctx, 16, -3, 8, 6, '#ffffff');
        }
        box2(ctx, -6, -6, 12, 12, '#fde047', '#451a03', '#ffffff');
      } finally {
        ctx.restore();
      }
    } else if (kind === 'koiBell') {
      // 锦鲤声波钟: Golden temple bell under crimson torii beam with swaying tassel & resonance rings!
      const sway = Math.sin(now * 0.008 + b.tx) * (b.recoil > 0.2 ? 0.35 : 0.08);
      // Resonance aura ring pulsing smoothly (shows +16% room haste buff!)
      const rp = (now * 0.0014 + b.tx * 0.2) % 1;
      ctx.strokeStyle = '#facc15';
      ctx.globalAlpha = (1 - rp) * 0.55;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, Math.round(14 + rp * 26), 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      // Crimson lacquered torii crossbar
      box2(ctx, -20, -20, 40, 6, '#dc2626', '#24070a', '#f87171');
      box2(ctx, -17, -14, 5, 34, '#991b1b', '#24070a');
      box2(ctx, 12, -14, 5, 34, '#991b1b', '#24070a');
      // Swaying golden koi bell
      ctx.save();
      try {
        ctx.translate(0, -14);
        ctx.rotate(sway);
        box2(ctx, -10, 4, 20, 16, '#eab308', '#451a03', '#fef08a');
        box2(ctx, -12, 18, 24, 5, '#ca8a04', '#451a03', '#fde047');
        px2(ctx, -4, 9, 8, 4, '#fb923c'); // tiny orange koi relief
        px2(ctx, -2, 23, 4, 7, '#ef4444'); // red silk clapper tassel
      } finally {
        ctx.restore();
      }
    } else if (kind === 'iceTower') {
      // 霜狐冰晶塔: Floating faceted crystal fox-mask spire with orbiting snowflakes!
      box2(ctx, -18, 8, 36, 14, '#164e63', '#08202c', '#0891b2');
      const bob = Math.round(Math.sin(now * 0.007 + b.tx) * 3);
      // Crystal fox ears
      box2(ctx, -11, -24 + bob, 7, 10, '#38bdf8', '#08202c', '#e0f2fe');
      box2(ctx, 4, -24 + bob, 7, 10, '#38bdf8', '#08202c', '#e0f2fe');
      // Faceted frost fox prism body
      box2(ctx, -12, -16 + bob, 24, 22, '#0ea5e9', '#08202c', '#7dd3fc');
      px2(ctx, -6, -10 + bob, 12, 12, '#e0f2fe');
      px2(ctx, -5, -7 + bob, 3, 3, '#0284c7');
      px2(ctx, 2, -7 + bob, 3, 3, '#0284c7');
      px2(ctx, -2, -2 + bob, 4, 4, '#ffffff');
      for (let i = 0; i < 3; i++) {
        const a = now * 0.005 + (i * Math.PI * 2) / 3;
        const sx = Math.round(Math.cos(a) * 20);
        const sy = Math.round(-6 + Math.sin(a) * 9);
        px2(ctx, sx - 3, sy - 1, 6, 2, '#bae6fd');
        px2(ctx, sx - 1, sy - 3, 2, 6, '#ffffff');
      }
    } else if (kind === 'lightningTower') {
      // 猫耳电弧塔: Twin copper cat-ear Tesla coils crackling with live cyan-white arcs!
      box2(ctx, -18, 8, 36, 14, '#312e81', '#0b0820', '#4f46e5');
      // Twin angled cat-ear copper Tesla spires
      box2(ctx, -14, -18, 10, 28, '#4338ca', '#0b0820', '#818cf8');
      box2(ctx, 4, -18, 10, 28, '#4338ca', '#0b0820', '#818cf8');
      px2(ctx, -16, -10, 14, 4, '#f59e0b');
      px2(ctx, 2, -10, 14, 4, '#f59e0b');
      px2(ctx, -16, -2, 14, 4, '#fbbf24');
      px2(ctx, 2, -2, 14, 4, '#fbbf24');
      // Glowing electrodes + live jumping arc between the two cat ears!
      box2(ctx, -13, -24, 8, 8, '#38bdf8', '#0b0820', '#ffffff');
      box2(ctx, 5, -24, 8, 8, '#38bdf8', '#0b0820', '#ffffff');
      const midY = -20 + ((Math.floor(now / 55) % 3) - 1) * 4;
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-6, -20);
      ctx.lineTo(0, midY);
      ctx.lineTo(6, -20);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    } else if (kind === 'spellAltar') {
      // 灵狐镇魂灯: Floating kitsune lantern shrine with rotating crimson seal & twin orbiting wisps!
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.65)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 4, 21, 0, Math.PI * 2);
      ctx.stroke();
      box2(ctx, -17, 6, 34, 14, '#7f1d1d', '#1f0711', '#dc2626');
      const bob = Math.round(Math.sin(now * 0.0065) * 4);
      // Floating kitsune talisman lantern
      box2(ctx, -10, -20 + bob, 20, 24, '#fef08a', '#78350f', '#ffffff');
      px2(ctx, -12, -23 + bob, 24, 4, '#dc2626');
      px2(ctx, -12, 3 + bob, 24, 4, '#dc2626');
      // Cinnabar fox seal rune
      px2(ctx, -5, -14 + bob, 10, 2, '#e11d48');
      px2(ctx, -2, -12 + bob, 4, 11, '#e11d48');
      px2(ctx, -6, -7 + bob, 12, 2, '#e11d48');
      // Twin orbiting blue-violet foxfire wisps
      for (let k = 0; k < 2; k++) {
        const a = now * 0.008 + k * Math.PI;
        const wx = Math.round(Math.cos(a) * 20);
        const wy = Math.round(-8 + Math.sin(a) * 8);
        px2(ctx, wx - 3, wy - 3, 6, 6, '#38bdf8');
        px2(ctx, wx - 1, wy - 1, 2, 2, '#ffffff');
      }
    }

    // Firing pulse burst for offensive specialty towers
    if (b.recoil > 0.55) {
      const f = Math.min(1, (b.recoil - 0.55) / 0.45);
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.72 * f;
      const arm = Math.round(10 + f * 12);
      px2(ctx, -arm, -2, arm * 2, 4, '#ffffff');
      px2(ctx, -2, -arm, 4, arm * 2, '#fef08a');
    }
  } finally {
    ctx.restore();
  }
  return true;
}

// ===========================================================================
// 3. NATIVE 2x BESPOKE FURRY PROJECTILES (ALL 17 STYLES!)
// ===========================================================================

export function drawHiResFurryProjectile(
  ctx: CanvasRenderingContext2D,
  p: LyingFlatProjectile,
  now: number
): boolean {
  const x = Math.round(p.x);
  const y = Math.round(p.y);
  const angle = Math.atan2(p.vy, p.vx);

  if (p.style === 'sakuraBlade') {
    // MEAC Tapered Pink Sakura Crescent Razor Wave!
    drawMeacTaperedKnifeLight(ctx, {
      cx: x,
      cy: y,
      radius: 11,
      aStart: angle - 1.05,
      aEnd: angle + 1.05,
      maxWidth: 7.5,
      colOuter: '#f472b6',
      colCore: '#fbcfe8',
      lifeRatio: 0.92,
      theme: 'sakura',
      now,
      seed: 19,
    });
    return true;
  }

  if (p.style === 'sonicRing') {
    // Golden Koi Expanding Triple Sonic Wave Arcs!
    ctx.save();
    try {
      ctx.translate(x, y);
      ctx.rotate(angle);
      for (let w = 0; w < 3; w++) {
        ctx.strokeStyle = w === 0 ? '#ffffff' : w === 1 ? '#fef08a' : '#f59e0b';
        ctx.globalAlpha = 0.95 - w * 0.22;
        ctx.lineWidth = 3 - w * 0.6;
        ctx.beginPath();
        ctx.arc(Math.round(-3 - w * 3.5), 0, Math.round(7 + w * 4.5), -0.95, 0.95);
        ctx.stroke();
      }
    } finally {
      ctx.restore();
    }
    return true;
  }

  if (p.style === 'flameCone') {
    // Billowing multi-stage pixel dragon-breath fireball with trailing ember wisps!
    ctx.save();
    try {
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.scale(0.5, 0.5);
      ctx.imageSmoothingEnabled = false;
      const flick = Math.floor(now / 50) % 2;
      px2(ctx, -20 - flick * 4, -6, 16, 12, '#dc2626');
      px2(ctx, -12, -10, 22, 20, '#f97316');
      px2(ctx, -6, -7, 18, 14, '#facc15');
      px2(ctx, 2, -4, 12, 8, '#fef9c3');
      px2(ctx, 6, -2, 7, 4, '#ffffff');
      px2(ctx, -16, flick ? -11 : 7, 4, 4, '#fde047');
    } finally {
      ctx.restore();
    }
    return true;
  }

  if (p.style === 'honey') {
    // Dripping glossy amber honey globule with hexagonal sparkle!
    ctx.save();
    try {
      ctx.translate(x, y);
      ctx.rotate(now * 0.015);
      ctx.scale(0.5, 0.5);
      ctx.imageSmoothingEnabled = false;
      box2(ctx, -10, -10, 20, 20, '#f59e0b', '#451a03', '#fef08a');
      px2(ctx, -6, -6, 8, 6, '#fef9c3');
      px2(ctx, -5, -5, 4, 3, '#ffffff');
      px2(ctx, 6, 4, 5, 5, '#facc15');
    } finally {
      ctx.restore();
    }
    return true;
  }

  if (p.style === 'lightning') {
    // Branching fractal cyan-white cat-ear Tesla bolt!
    const backX = Math.round(x - Math.cos(angle) * 24);
    const backY = Math.round(y - Math.sin(angle) * 24);
    const nx = -Math.sin(angle);
    const ny = Math.cos(angle);
    const j1 = Math.sin(now * 0.06 + x) * 6;
    const j2 = Math.cos(now * 0.07 + y) * 5;
    const m1x = Math.round(backX + (x - backX) * 0.35 + nx * j1);
    const m1y = Math.round(backY + (y - backY) * 0.35 + ny * j1);
    const m2x = Math.round(backX + (x - backX) * 0.72 + nx * j2);
    const m2y = Math.round(backY + (y - backY) * 0.72 + ny * j2);
    ctx.save();
    try {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(backX, backY);
      ctx.lineTo(m1x, m1y);
      ctx.lineTo(m2x, m2y);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Side fork
      ctx.strokeStyle = '#a5f3fc';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(m1x, m1y);
      ctx.lineTo(Math.round(m1x + nx * 10), Math.round(m1y + ny * 10));
      ctx.stroke();
    } finally {
      ctx.restore();
    }
    return true;
  }

  if (p.style === 'zenith' || p.style === 'starPulse') {
    // Solar Nine-Tail / Lunar Silver-Wolf MEAC crescent wave + dimension cut glint!
    drawMeacTaperedKnifeLight(ctx, {
      cx: x,
      cy: y,
      radius: p.style === 'zenith' ? 12 : 10,
      aStart: angle - 1.0,
      aEnd: angle + 1.0,
      maxWidth: p.style === 'zenith' ? 9 : 7,
      colOuter: p.color,
      colCore: p.glowColor,
      lifeRatio: 0.95,
      theme: p.style === 'zenith' ? 'holy' : 'cosmic',
      now,
      seed: 31,
    });
    if (p.style === 'zenith') {
      drawMeacDimensionCut(ctx, x, y, angle, 24, 3.2, '#f59e0b', '#fef08a', 0.9, now);
    }
    return true;
  }

  if (p.style === 'broom' || p.style === 'pebble' || p.style === 'harpoon') {
    // 2x Pinecone (Lv.1), Bone Bolt (Lv.2), Silver Sardine Harpoon (Lv.3)!
    ctx.save();
    try {
      ctx.translate(x, y);
      ctx.scale(0.5, 0.5);
      ctx.imageSmoothingEnabled = false;
      if (p.style === 'broom') {
        ctx.rotate(now * 0.02);
        box2(ctx, -8, -6, 16, 12, '#92400e', '#291002', '#d97706');
        px2(ctx, -4, -3, 4, 3, '#fde68a');
        px2(ctx, 2, 1, 4, 3, '#b45309');
      } else if (p.style === 'pebble') {
        ctx.rotate(angle);
        box2(ctx, -10, -4, 20, 8, '#f8fafc', '#1e293b', '#ffffff');
        px2(ctx, -12, -6, 5, 12, '#e2e8f0');
        px2(ctx, 7, -6, 5, 12, '#e2e8f0');
      } else {
        ctx.rotate(angle);
        box2(ctx, -14, -5, 24, 10, '#38bdf8', '#082f49', '#e0f2fe');
        px2(ctx, -18, -8, 6, 16, '#0ea5e9'); // fish tail fin
        px2(ctx, 6, -2, 3, 3, '#0f172a'); // fish eye
        px2(ctx, 10, -2, 6, 4, '#ffffff');
      }
    } finally {
      ctx.restore();
    }
    return true;
  }

  return false;
}

// ===========================================================================
// 4. PITCH-DARK HAUNTED DORMITORY LIGHTING & DIRECTIONAL FLASHLIGHT CONES!
//    Uses a cached offscreen canvas (`destination-out`) with ZERO shadowBlur!
// ===========================================================================

let cachedLightCanvas: HTMLCanvasElement | null = null;
let cachedUnitRadialLightCanvas: HTMLCanvasElement | null = null;
let cachedUnitFlashlightConeCanvas: HTMLCanvasElement | null = null;
let cachedUnitWarmBeamCanvas: HTMLCanvasElement | null = null;
let cachedUnitExitGlowCanvas: HTMLCanvasElement | null = null;

const UNIT_CONE_SIZE = 256;
const UNIT_CONE_HALF = UNIT_CONE_SIZE / 2;
const UNIT_CONE_SPREAD = 0.46;
const UNIT_WARM_BEAM_SPREAD = 0.44;

export function clearLyingFlatLightCanvas(): void {
  if (cachedLightCanvas) {
    cachedLightCanvas.width = 0;
    cachedLightCanvas.height = 0;
    cachedLightCanvas = null;
  }
  if (cachedUnitRadialLightCanvas) {
    cachedUnitRadialLightCanvas.width = 0;
    cachedUnitRadialLightCanvas.height = 0;
    cachedUnitRadialLightCanvas = null;
  }
  if (cachedUnitFlashlightConeCanvas) {
    cachedUnitFlashlightConeCanvas.width = 0;
    cachedUnitFlashlightConeCanvas.height = 0;
    cachedUnitFlashlightConeCanvas = null;
  }
  if (cachedUnitWarmBeamCanvas) {
    cachedUnitWarmBeamCanvas.width = 0;
    cachedUnitWarmBeamCanvas.height = 0;
    cachedUnitWarmBeamCanvas = null;
  }
  if (cachedUnitExitGlowCanvas) {
    cachedUnitExitGlowCanvas.width = 0;
    cachedUnitExitGlowCanvas.height = 0;
    cachedUnitExitGlowCanvas = null;
  }
}

function getUnitFlashlightConeCanvas(): HTMLCanvasElement {
  if (!cachedUnitFlashlightConeCanvas) {
    const c = document.createElement('canvas');
    c.width = UNIT_CONE_SIZE;
    c.height = UNIT_CONE_SIZE;
    const uctx = c.getContext('2d');
    if (uctx) {
      const g = uctx.createRadialGradient(0, UNIT_CONE_HALF, 12, 0, UNIT_CONE_HALF, UNIT_CONE_SIZE);
      g.addColorStop(0, 'rgba(0,0,0,0.98)');
      g.addColorStop(0.58, 'rgba(0,0,0,0.84)');
      g.addColorStop(0.86, 'rgba(0,0,0,0.38)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      uctx.fillStyle = g;
      uctx.beginPath();
      uctx.moveTo(0, UNIT_CONE_HALF);
      uctx.arc(0, UNIT_CONE_HALF, UNIT_CONE_SIZE, -UNIT_CONE_SPREAD, UNIT_CONE_SPREAD);
      uctx.closePath();
      uctx.fill();
    }
    cachedUnitFlashlightConeCanvas = c;
  }
  return cachedUnitFlashlightConeCanvas;
}

function getUnitWarmBeamCanvas(): HTMLCanvasElement {
  if (!cachedUnitWarmBeamCanvas) {
    const c = document.createElement('canvas');
    c.width = UNIT_CONE_SIZE;
    c.height = UNIT_CONE_SIZE;
    const uctx = c.getContext('2d');
    if (uctx) {
      const g = uctx.createRadialGradient(0, UNIT_CONE_HALF, 9, 0, UNIT_CONE_HALF, UNIT_CONE_SIZE);
      g.addColorStop(0, 'rgba(254, 240, 138, 0.22)');
      g.addColorStop(0.55, 'rgba(253, 224, 71, 0.09)');
      g.addColorStop(1, 'rgba(253, 224, 71, 0)');
      uctx.fillStyle = g;
      uctx.beginPath();
      uctx.moveTo(0, UNIT_CONE_HALF);
      uctx.arc(0, UNIT_CONE_HALF, UNIT_CONE_SIZE, -UNIT_WARM_BEAM_SPREAD, UNIT_WARM_BEAM_SPREAD);
      uctx.closePath();
      uctx.fill();
    }
    cachedUnitWarmBeamCanvas = c;
  }
  return cachedUnitWarmBeamCanvas;
}

function getUnitExitGlowCanvas(): HTMLCanvasElement {
  if (!cachedUnitExitGlowCanvas) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const uctx = c.getContext('2d');
    if (uctx) {
      const g = uctx.createRadialGradient(32, 32, 3, 32, 32, 32);
      g.addColorStop(0, 'rgba(239, 68, 68, 1)');
      g.addColorStop(1, 'rgba(239, 68, 68, 0)');
      uctx.fillStyle = g;
      uctx.beginPath();
      uctx.arc(32, 32, 32, 0, Math.PI * 2);
      uctx.fill();
    }
    cachedUnitExitGlowCanvas = c;
  }
  return cachedUnitExitGlowCanvas;
}

function getUnitRadialLightCanvas(): HTMLCanvasElement {
  if (!cachedUnitRadialLightCanvas) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const uctx = c.getContext('2d');
    if (uctx) {
      const g = uctx.createRadialGradient(64, 64, 10, 64, 64, 64);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.6, 'rgba(0,0,0,0.62)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      uctx.fillStyle = g;
      uctx.beginPath();
      uctx.arc(64, 64, 64, 0, Math.PI * 2);
      uctx.fill();
    }
    cachedUnitRadialLightCanvas = c;
  }
  return cachedUnitRadialLightCanvas;
}

function getLightCanvas(w: number, h: number): HTMLCanvasElement {
  if (!cachedLightCanvas) {
    cachedLightCanvas = document.createElement('canvas');
  }
  if (cachedLightCanvas.width !== w || cachedLightCanvas.height !== h) {
    cachedLightCanvas.width = w;
    cachedLightCanvas.height = h;
  }
  return cachedLightCanvas;
}

export interface DormLightingInput {
  viewW: number;
  viewH: number;
  camX: number;
  camY: number;
  zoom: number;
  shakeX: number;
  shakeY: number;
  rooms: DormRoomState[];
  occupants: DormOccupant[];
  hunter: DreamHunterState;
  projectiles: LyingFlatProjectile[];
  playerRoomId: string | null;
  playerInBed: boolean;
  flashlightAngle: number;
  spectateKind: 'self' | 'occupant' | 'hunter' | 'free';
  spectateOccupantId?: string | null;
  countdownSec: number;
  dawnProgress: number;
  isHunterMode?: boolean;
  now: number;
}

/**
 * Renders deep atmospheric haunted-dorm darkness over the scene, carving out crisp live
 * pools of light for:
 *  - Player's directional flickering flashlight cone (essential when hunting for a room in the dark!)
 *  - Wandering AI teammates' directional flashlight beams
 *  - Lit dorm rooms (warm cozy interior light once lying in bed, plus spectated teammate's room!)
 *  - Firing turrets, bright projectiles, central Blood Fountain, and Dream Hunter's eerie crimson glow!
 */
export function drawDormDarknessAndFlashlights(
  ctx: CanvasRenderingContext2D,
  inp: DormLightingInput
) {
  const {
    viewW,
    viewH,
    camX,
    camY,
    zoom,
    shakeX,
    shakeY,
    rooms,
    occupants,
    hunter,
    projectiles,
    playerRoomId,
    playerInBed,
    flashlightAngle,
    spectateKind,
    spectateOccupantId,
    countdownSec,
    dawnProgress,
    isHunterMode,
    now,
  } = inp;

  // Compute offscreen light canvas at half resolution for ultra-fast silky 60fps & soft edges!
  const lw = Math.max(160, Math.round(viewW * 0.5));
  const lh = Math.max(90, Math.round(viewH * 0.5));
  const lightCanvas = getLightCanvas(lw, lh);
  const lctx = lightCanvas.getContext('2d');
  if (!lctx) return;

  const dawnEase = Math.max(0, Math.min(1, dawnProgress)) * 0.24;
  // Opening room-hunting phase is PITCH DARK so your flashlight genuinely guides you!
  const baseDarkness = isHunterMode
    ? 0.72 - dawnEase
    : !playerInBed
      ? 0.935
      : Math.max(0.58, 0.84 - dawnEase);

  lctx.save();
  try {
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, lw, lh);
    lctx.fillStyle = `rgba(4, 6, 15, ${baseDarkness.toFixed(3)})`;
    lctx.fillRect(0, 0, lw, lh);

    // Align world coordinates into the half-res offscreen light mask
    lctx.translate(
      Math.round((viewW / 2 + shakeX) * 0.5),
      Math.round((viewH / 2 + shakeY) * 0.5)
    );
    lctx.scale(zoom * 0.5, zoom * 0.5);
    lctx.translate(-Math.round(camX), -Math.round(camY));

    lctx.globalCompositeOperation = 'destination-out';

    const unitRadial = getUnitRadialLightCanvas();
    const unitCone = getUnitFlashlightConeCanvas();
    const punchRadial = (wx: number, wy: number, _rInner: number, rOuter: number, strength = 1) => {
      const clampedStrength = Math.max(0, Math.min(1, strength));
      if (clampedStrength <= 0 || rOuter <= 0) return;
      lctx.save();
      try {
        lctx.globalAlpha = clampedStrength;
        lctx.drawImage(unitRadial, wx - rOuter, wy - rOuter, rOuter * 2, rOuter * 2);
      } finally {
        lctx.restore();
      }
    };

    const punchFlashlightCone = (
      wx: number,
      wy: number,
      ang: number,
      reach: number,
      spreadRad: number,
      strength = 1
    ) => {
      const clampedStrength = Math.max(0, Math.min(1, strength));
      if (clampedStrength <= 0 || reach <= 0) return;
      const flicker = 0.96 + Math.sin(now * 0.021) * 0.025 + Math.sin(now * 0.053) * 0.015;
      const effReach = reach * flicker;
      // Soft personal lantern rim right around the character's feet
      punchRadial(wx, wy, 10, 58, clampedStrength * 0.92);

      // Directional conical flashlight beam via pre-baked unit cone sprite (zero per-frame gradient alloc!)
      const sx = effReach / UNIT_CONE_SIZE;
      const sy = sx * (spreadRad / UNIT_CONE_SPREAD);
      lctx.save();
      try {
        lctx.translate(wx, wy);
        lctx.rotate(ang);
        lctx.scale(sx, sy);
        lctx.globalAlpha = clampedStrength;
        lctx.drawImage(unitCone, 0, -UNIT_CONE_HALF);
      } finally {
        lctx.restore();
      }
    };

    // 1. Walking Survivors' Live Directional Flashlights!
    for (const occ of occupants) {
      if (!occ.alive || occ.inBed || occ.isMinion) continue;
      if (occ.isPlayer) {
        punchFlashlightCone(occ.x, occ.y - 4, flashlightAngle, 228, 0.46, 1.0);
      } else {
        const aiAng = occ.facing >= 0 ? 0 : Math.PI;
        const isSpectated = spectateKind === 'occupant' && spectateOccupantId === occ.id;
        punchFlashlightCone(occ.x, occ.y - 4, aiAng, isSpectated ? 210 : 145, 0.42, isSpectated ? 0.96 : 0.72);
      }
    }

    // 2. Lit Occupied Rooms (Player's own room + spectated teammate's room + dim glow in other occupied rooms!)
    const spectatedOcc =
      spectateKind === 'occupant' && spectateOccupantId
        ? occupants.find((o) => o.id === spectateOccupantId)
        : null;

    for (const room of rooms) {
      const isPlayerRm = room.id === playerRoomId;
      const isSpectatedRm = Boolean(spectatedOcc && spectatedOcc.roomId === room.id);
      if (!room.ownerId || room.isBreached) {
        // Unclaimed rooms have a tiny faint glowing doorway lure so flashlight search spots doors!
        if (!playerInBed) {
          const dp = tileToWorldCenter(room.doorTx, room.doorTy);
          punchRadial(dp.x, dp.y, 4, 42, 0.42);
        }
        continue;
      }

      const bedPos = tileToWorldCenter(room.bedTx, room.bedTy);
      const doorPos = tileToWorldCenter(room.doorTx, room.doorTy);
      const roomCx = (bedPos.x + doorPos.x) * 0.5;
      const roomCy = (bedPos.y + doorPos.y) * 0.5;

      if (isPlayerRm || isSpectatedRm) {
        // Cozy full-room warm bedside lamp illumination + doorway corridor spill!
        punchRadial(roomCx, roomCy, 32, 168, 0.98);
        punchRadial(doorPos.x, doorPos.y, 12, 96, 0.86);
      } else {
        // Neighboring teammates' rooms softly glow when your camera peeks near them
        punchRadial(roomCx, roomCy, 14, 118, 0.68);
      }

      // Active firing turrets carve crisp light flashes!
      for (const b of room.buildings) {
        if (b.recoil > 0.35 || b.kind === 'koiBell' || b.kind === 'spellAltar' || b.kind === 'lightningTower') {
          const bp = tileToWorldCenter(b.tx, b.ty);
          punchRadial(bp.x, bp.y, 4, b.recoil > 0.35 ? 68 : 42, b.recoil > 0.35 ? 0.72 : 0.36);
        }
      }
    }

    // 3. Dream Hunter (猎梦者) eerie spotlight (full spotlight if spectating Hunter or Hunter Mode!)
    if (countdownSec <= 0 || isHunterMode || spectateKind === 'hunter') {
      const hunterRad =
        isHunterMode || spectateKind === 'hunter'
          ? 185
          : hunter.enragedMs > 0
            ? 112
            : 78;
      punchRadial(hunter.x, hunter.y, 16, hunterRad, isHunterMode || spectateKind === 'hunter' ? 0.98 : 0.72);
    }

    // 4. Central Blood Fountain eerie crimson pool
    const fc = tileToWorldCenter(
      (FOUNTAIN_BOUNDS.minTx + FOUNTAIN_BOUNDS.maxTx) * 0.5,
      (FOUNTAIN_BOUNDS.minTy + FOUNTAIN_BOUNDS.maxTy) * 0.5
    );
    punchRadial(fc.x, fc.y, 18, 108, 0.65);

    // 5. Glowing Projectiles carve live moving trails through the dark!
    for (const pr of projectiles) {
      punchRadial(pr.x, pr.y, 3, pr.style === 'flameCone' || pr.style === 'zenith' ? 54 : 34, 0.62);
    }
  } finally {
    lctx.restore();
  }

  // Composite the carved darkness layer cleanly onto the main canvas!
  ctx.save();
  try {
    ctx.drawImage(lightCanvas, 0, 0, viewW, viewH);

    // Add a warm golden volumetric flashlight dust-beam tint over the player's cone (pure translucent polygon!)
    const player = occupants.find((o) => o.isPlayer && o.alive && !o.inBed);
    if (player) {
      ctx.save();
      try {
        ctx.translate(Math.round(viewW / 2 + shakeX), Math.round(viewH / 2 + shakeY));
        ctx.scale(zoom, zoom);
        ctx.translate(-Math.round(camX), -Math.round(camY));
        const px = Math.round(player.x);
        const py = Math.round(player.y - 4);
        const warmBeam = getUnitWarmBeamCanvas();
        const beamScale = 220 / UNIT_CONE_SIZE;
        ctx.save();
        try {
          ctx.translate(px, py);
          ctx.rotate(flashlightAngle);
          ctx.scale(beamScale, beamScale);
          ctx.drawImage(warmBeam, 0, -UNIT_CONE_HALF);
        } finally {
          ctx.restore();
        }

        // Floating dust motes sparkling inside the flashlight beam!
        ctx.fillStyle = '#fef9c3';
        for (let i = 0; i < 8; i++) {
          const dist = 34 + ((i * 29 + now * 0.025) % 160);
          const da = Math.sin(now * 0.002 + i * 2.1) * 0.34;
          const mx = Math.round(px + Math.cos(flashlightAngle + da) * dist);
          const my = Math.round(py + Math.sin(flashlightAngle + da) * dist);
          ctx.globalAlpha = Math.max(0.06, 0.28 + 0.35 * Math.sin(now * 0.008 + i));
          ctx.fillRect(mx, my, 2, 2);
        }
      } finally {
        ctx.restore();
      }
    }
  } finally {
    ctx.restore();
  }
}

// ===========================================================================
// 5. HAUNTED DORMITORY HALLWAY PROPS (2x Lockers, EXIT Signs, Claw Marks, Plants)
//    + HELD PIXEL FLASHLIGHT + STICKY HONEYCOMB SLOW-PUDDLES!
// ===========================================================================

export interface HoneyPuddle {
  id: string;
  x: number;
  y: number;
  radius: number;
  lifeMs: number;
  maxLifeMs: number;
}

/**
 * Draws crisp 2x haunted dormitory corridor details (student steel lockers, glowing red EXIT signs,
 * claw scratches near the central Blood Fountain, wilting potted plants, and flickering corridor puddles).
 * Zero shadowBlur!
 */
export function drawHauntedHallwayProps(
  ctx: CanvasRenderingContext2D,
  mapId: string,
  now: number
) {
  const T = TILE_SIZE;
  // Student steel lockers mounted flush against hallway masonry walls
  const lockers: ReadonlyArray<{ tx: number; ty: number }> =
    mapId === 'twin_manor'
      ? [
          { tx: 2, ty: 9.75 },
          { tx: 10, ty: 9.75 },
          { tx: 23, ty: 9.75 },
          { tx: 30, ty: 9.75 },
        ]
      : [
          { tx: 4, ty: 6.78 },
          { tx: 13, ty: 6.78 },
          { tx: 20, ty: 6.78 },
          { tx: 29, ty: 6.78 },
        ];

  for (let i = 0; i < lockers.length; i++) {
    const lx = Math.round(lockers[i].tx * T);
    const ly = Math.round(lockers[i].ty * T);
    ctx.save();
    try {
      ctx.translate(lx, ly);
      ctx.scale(0.5, 0.5);
      ctx.imageSmoothingEnabled = false;
      // Double steel locker bank (44×28 sub-pixels = 22×14 world px)
      box2(ctx, 0, -8, 44, 28, '#334155', '#0b0f1e', '#64748b');
      px2(ctx, 21, -6, 2, 24, '#0f172a'); // center seam
      // Louvered air vents on both doors
      for (let v = 0; v < 3; v++) {
        px2(ctx, 5, -3 + v * 4, 12, 2, '#0f172a');
        px2(ctx, 27, -3 + v * 4, 12, 2, '#0f172a');
      }
      // Little furry paw sticker & brass padlock handle
      px2(ctx, 16, 10, 3, 5, '#fbbf24');
      px2(ctx, 25, 10, 3, 5, '#fbbf24');
      px2(ctx, 7, 11, 5, 4, i % 2 === 0 ? '#f472b6' : '#38bdf8'); // cute dorm sticker
    } finally {
      ctx.restore();
    }
  }

  // Glowing crimson emergency EXIT signs mounted flush on real masonry wall faces
  const exits: ReadonlyArray<{ x: number; y: number }> =
    mapId === 'twin_manor'
      ? [
          // Twin North & South cloister pillars at tx=16..17, ty=4 and ty=19
          { x: 17 * T, y: 4.55 * T },
          { x: 17 * T, y: 19.55 * T },
        ]
      : [
          // Room 102 south masonry wall (tx=9, ty=6) & Room 203 north masonry wall (tx=23, ty=17)
          { x: 9.5 * T, y: 6.55 * T },
          { x: 23.5 * T, y: 17.45 * T },
        ];

  const exitPulse = 0.72 + 0.28 * Math.sin(now * 0.008);
  const exitGlow = getUnitExitGlowCanvas();
  for (const ex of exits) {
    const sx = Math.round(ex.x);
    const sy = Math.round(ex.y);
    // Soft crimson glow halo via cached unit sprite (zero shadowBlur, zero per-frame gradient!)
    ctx.save();
    try {
      ctx.globalAlpha = 0.34 * exitPulse;
      ctx.drawImage(exitGlow, sx - 22, sy - 22, 44, 44);
    } finally {
      ctx.restore();
    }

    ctx.save();
    try {
      ctx.translate(sx, sy);
      ctx.scale(0.5, 0.5);
      ctx.imageSmoothingEnabled = false;
      box2(ctx, -18, -7, 36, 14, '#7f1d1d', '#1c0508', '#f87171');
      px2(ctx, -15, -4, 30, 8, '#dc2626');
      // Crisp pixel "EXIT" glyphs
      px2(ctx, -12, -2, 4, 5, '#fef2f2');
      px2(ctx, -6, -2, 4, 5, '#fef2f2');
      px2(ctx, 1, -2, 2, 5, '#fef2f2');
      px2(ctx, 6, -2, 5, 2, '#fef2f2');
      px2(ctx, 8, 0, 2, 3, '#fef2f2');
    } finally {
      ctx.restore();
    }
  }

  // Eerie Nightmare Claw Marks & Wet Rain Puddles near the central Blood Fountain
  const claws: ReadonlyArray<{ x: number; y: number }> = [
    { x: (FOUNTAIN_BOUNDS.minTx - 0.5) * T, y: (FOUNTAIN_BOUNDS.minTy + 1.5) * T },
    { x: (FOUNTAIN_BOUNDS.maxTx + 1.5) * T, y: (FOUNTAIN_BOUNDS.maxTy - 0.5) * T },
    { x: 17 * T, y: (FOUNTAIN_BOUNDS.minTy - 0.7) * T },
  ];
  ctx.save();
  try {
    for (const cl of claws) {
      const clx = Math.round(cl.x);
      const cly = Math.round(cl.y);
      ctx.strokeStyle = 'rgba(225, 29, 72, 0.36)';
      ctx.lineWidth = 1.4;
      for (let s = -1; s <= 1; s++) {
        ctx.beginPath();
        ctx.moveTo(clx - 8 + s * 3, cly - 5 + s * 2);
        ctx.lineTo(clx + 8 + s * 3, cly + 5 + s * 2);
        ctx.stroke();
      }
    }
  } finally {
    ctx.restore();
  }

  // Wilting hallway potted plants at corridor corners
  const plants: ReadonlyArray<{ x: number; y: number }> =
    mapId === 'twin_manor'
      ? [
          { x: 13.5 * T, y: 10.2 * T },
          { x: 20.5 * T, y: 10.2 * T },
          { x: 13.5 * T, y: 13.8 * T },
          { x: 20.5 * T, y: 13.8 * T },
        ]
      : [
          { x: 6.5 * T, y: 7.45 * T },
          { x: 27.5 * T, y: 7.45 * T },
          { x: 6.5 * T, y: 16.55 * T },
          { x: 27.5 * T, y: 16.55 * T },
        ];
  for (const pl of plants) {
    ctx.save();
    try {
      ctx.translate(Math.round(pl.x), Math.round(pl.y));
      ctx.scale(0.5, 0.5);
      ctx.imageSmoothingEnabled = false;
      // Terracotta pot
      box2(ctx, -8, 2, 16, 12, '#9a3412', '#2b0d05', '#ea580c');
      px2(ctx, -10, 0, 20, 4, '#c2410c');
      // Drooping pixel fern fronds
      const sway = Math.round(Math.sin(now * 0.003 + pl.x) * 1.5);
      px2(ctx, -10 + sway, -8, 8, 8, '#15803d');
      px2(ctx, 2 + sway, -9, 9, 8, '#16a34a');
      px2(ctx, -4 + sway, -13, 8, 10, '#22c55e');
      px2(ctx, -2 + sway, -11, 3, 4, '#86efac');
    } finally {
      ctx.restore();
    }
  }
}

/**
 * Draws a crisp 2x handheld pixel flashlight gripped by walking furry survivors,
 * pointing smoothly along their aim / movement direction.
 */
export function drawHeldFlashlight(
  ctx: CanvasRenderingContext2D,
  wx: number,
  wy: number,
  angle: number,
  isPlayer: boolean,
  now: number
) {
  ctx.save();
  try {
    ctx.translate(Math.round(wx), Math.round(wy - 4));
    ctx.rotate(angle);
    ctx.scale(0.5, 0.5);
    ctx.imageSmoothingEnabled = false;

    // Cylindrical aluminum flashlight body held forward from paw
    box2(ctx, 8, -4, 14, 8, isPlayer ? '#475569' : '#334155', '#0f172a', '#94a3b8');
    px2(ctx, 11, -2, 4, 4, isPlayer ? '#f59e0b' : '#38bdf8'); // power switch button
    // Flared bezel head + glowing lens glass
    box2(ctx, 20, -6, 6, 12, '#64748b', '#0f172a', '#cbd5e1');
    const flick = 0.85 + 0.15 * Math.sin(now * 0.025);
    px2(ctx, 25, -5, 3, 10, '#fef08a');
    px2(ctx, 26, -3, 2, 6, '#ffffff');

    // Crisp forward micro-cone flare right at the lens
    ctx.fillStyle = `rgba(254, 249, 195, ${(0.45 * flick).toFixed(2)})`;
    ctx.beginPath();
    ctx.moveTo(28, -5);
    ctx.lineTo(54, -18);
    ctx.lineTo(54, 18);
    ctx.lineTo(28, 5);
    ctx.closePath();
    ctx.fill();
  } finally {
    ctx.restore();
  }
}

/**
 * Draws lingering glowing amber honeycomb puddles splashed on corridor floors by 熊熊蜂蜜炮!
 */
export function drawHoneyPuddles(
  ctx: CanvasRenderingContext2D,
  puddles: HoneyPuddle[],
  now: number
) {
  for (const pd of puddles) {
    if (pd.lifeMs <= 0) continue;
    const ratio = Math.max(0, Math.min(1, pd.lifeMs / pd.maxLifeMs));
    const fade = ratio < 0.25 ? ratio / 0.25 : 1;
    const r = Math.round(pd.radius * (0.92 + 0.08 * Math.sin(now * 0.008 + pd.x)));

    ctx.save();
    try {
      ctx.globalAlpha = 0.78 * fade;
      ctx.translate(Math.round(pd.x), Math.round(pd.y));
      ctx.imageSmoothingEnabled = false;

      // Warm golden honey splash pool
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.ellipse(0, 2, r + 2, Math.round((r + 2) * 0.58), 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.ellipse(0, 1, r, Math.round(r * 0.54), 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.ellipse(Math.round(-r * 0.18), -1, Math.round(r * 0.56), Math.round(r * 0.28), 0, 0, Math.PI * 2);
      ctx.fill();

      // Animated rising sticky honey bubbles (2x pixel dots)
      const bPhase = (now * 0.006 + pd.x) % 1;
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(Math.round(-4 + Math.sin(pd.y) * 5), Math.round(-2 - bPhase * 4), 2, 2);
      ctx.fillRect(Math.round(4 - Math.cos(pd.x) * 4), Math.round(1 - ((bPhase + 0.5) % 1) * 4), 2, 2);
    } finally {
      ctx.restore();
    }
  }
}

// ===========================================================================
// 6. 2x FURRY-THEMED UTILITY & DEFENSE BUILDINGS (All 6 Support Buildings!)
//    浣熊维修台 / 招财猫金库 / 刺猬反伤桩 / 企鹅制冷柜 / 鼹鼠矿车 / 玄龟星盾仪
// ===========================================================================

export function drawHiResFurrySupportBuilding(
  ctx: CanvasRenderingContext2D,
  b: DormBuilding,
  room: DormRoomState,
  cx: number,
  cy: number,
  now: number
): boolean {
  // 1. 浣熊维修台 (Raccoon Mechanic Station + live green laser repair beam to damaged door!)
  if (b.kind === 'repair') {
    const doorNeedsHeal = room.doorClosed && !room.isBreached && room.doorHp < room.doorMaxHp;
    if (doorNeedsHeal) {
      const dp = tileToWorldCenter(room.doorTx, room.doorTy);
      const pulse = 0.55 + 0.35 * Math.sin(now * 0.015);
      ctx.save();
      try {
        ctx.strokeStyle = `rgba(52, 211, 153, ${pulse.toFixed(2)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(Math.round(cx), Math.round(cy - 4));
        ctx.lineTo(Math.round(dp.x), Math.round(dp.y));
        ctx.stroke();
        ctx.strokeStyle = '#d1fae5';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } finally {
        ctx.restore();
      }
    }
    ctx.save();
    try {
      ctx.translate(Math.round(cx), Math.round(cy));
      ctx.scale(0.5, 0.5);
      ctx.imageSmoothingEnabled = false;
      // Steel workbench base
      box2(ctx, -22, 4, 44, 18, '#065f46', '#022c22', '#34d399');
      px2(ctx, -18, 8, 36, 4, '#10b981');
      // Cute mechanic raccoon head behind workbench with goggles!
      const bob = Math.round(Math.sin(now * 0.009 + b.tx) * 1.5);
      box2(ctx, -14, -18 + bob, 28, 22, '#64748b', '#0f172a', '#cbd5e1');
      // Raccoon rounded ears
      px2(ctx, -16, -24 + bob, 8, 8, '#475569');
      px2(ctx, -14, -22 + bob, 4, 4, '#e2e8f0');
      px2(ctx, 8, -24 + bob, 8, 8, '#475569');
      px2(ctx, 10, -22 + bob, 4, 4, '#e2e8f0');
      // Classic raccoon mask + glowing emerald mechanic goggles
      px2(ctx, -12, -12 + bob, 24, 7, '#1e293b');
      px2(ctx, -10, -11 + bob, 7, 5, '#34d399');
      px2(ctx, 3, -11 + bob, 7, 5, '#34d399');
      px2(ctx, -8, -10 + bob, 3, 2, '#ffffff');
      px2(ctx, 5, -10 + bob, 3, 2, '#ffffff');
      // Waving wrench paw
      const swing = Math.round(Math.sin(now * 0.016) * 4);
      px2(ctx, 12, -8 + swing, 8, 4, '#cbd5e1');
      px2(ctx, 18, -12 + swing, 4, 10, '#f8fafc');
    } finally {
      ctx.restore();
    }
    return true;
  }

  // 2. 招财猫金库 (Lucky Maneki-Neko Vault with waving golden paw!)
  if (b.kind === 'atm') {
    ctx.save();
    try {
      ctx.translate(Math.round(cx), Math.round(cy));
      ctx.scale(0.5, 0.5);
      ctx.imageSmoothingEnabled = false;
      // Red lacquered velvet cushion plinth
      box2(ctx, -22, 8, 44, 14, '#b91c1c', '#450a0a', '#f87171');
      px2(ctx, -20, 12, 40, 3, '#facc15');
      // Chubby golden/cream Maneki-Neko body + gold Koban coin belly
      box2(ctx, -16, -10, 32, 22, '#fffbeb', '#451a03', '#fef3c7');
      box2(ctx, -9, -2, 18, 12, '#f59e0b', '#78350f', '#fde047');
      px2(ctx, -5, 1, 10, 6, '#fef9c3'); // Koban coin gleam
      // Cat head + red bell collar + perked ears
      px2(ctx, -14, -10, 28, 4, '#dc2626');
      px2(ctx, -3, -9, 6, 5, '#facc15'); // jingle bell
      box2(ctx, -14, -24, 28, 16, '#fffbeb', '#451a03', '#ffffff');
      px2(ctx, -15, -30, 8, 8, '#f59e0b');
      px2(ctx, -13, -28, 4, 4, '#fda4af');
      px2(ctx, 7, -30, 8, 8, '#f59e0b');
      px2(ctx, 9, -28, 4, 4, '#fda4af');
      // Happy curved eyes & rosy blush
      px2(ctx, -9, -18, 5, 2, '#1e1b2e');
      px2(ctx, 4, -18, 5, 2, '#1e1b2e');
      px2(ctx, -11, -14, 4, 2, '#fda4af');
      px2(ctx, 7, -14, 4, 2, '#fda4af');
      // Animated waving lucky paw!
      const waveY = Math.round(Math.sin(now * 0.011 + b.tx) * 5);
      box2(ctx, 14, -20 + waveY, 9, 14, '#fef3c7', '#451a03', '#ffffff');
      px2(ctx, 16, -18 + waveY, 4, 3, '#fda4af');
      // Sparkling floating coin glint
      const spY = -30 - Math.round((now * 0.02 + b.tx * 7) % 10);
      px2(ctx, 18, spY, 4, 4, '#fde047');
    } finally {
      ctx.restore();
    }
    return true;
  }

  // 3. 刺猬反伤桩 (Hedgehog Crystal-Quill Reflector!)
  if (b.kind === 'thorns') {
    ctx.save();
    try {
      ctx.translate(Math.round(cx), Math.round(cy));
      ctx.scale(0.5, 0.5);
      ctx.imageSmoothingEnabled = false;
      const bristle = Math.sin(now * 0.01 + b.tx) > 0 ? 2 : 0;
      // Wooden stump base
      box2(ctx, -20, 6, 40, 14, '#78350f', '#271103', '#b45309');
      // Radiating emerald-lime crystal quills fan
      const quillAngles = [-2.5, -2.0, -1.57, -1.14, -0.64];
      for (const qa of quillAngles) {
        const qx = Math.round(Math.cos(qa) * (18 + bristle));
        const qy = Math.round(Math.sin(qa) * (18 + bristle)) + 2;
        ctx.strokeStyle = '#65a30d';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(0, 2);
        ctx.lineTo(qx, qy);
        ctx.stroke();
        ctx.strokeStyle = '#d9f99d';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      // Cute round hedgehog body + cream snout
      box2(ctx, -14, -10, 28, 18, '#a16207', '#291002', '#d97706');
      box2(ctx, -8, -4, 16, 11, '#fef3c7', '#451a03', '#ffffff');
      px2(ctx, -2, -1, 4, 3, '#1c1917'); // nose
      px2(ctx, -6, -6, 3, 3, '#0f172a');
      px2(ctx, 3, -6, 3, 3, '#0f172a');
    } finally {
      ctx.restore();
    }
    return true;
  }

  // 4. 企鹅制冷柜 (Penguin Cryo-Chiller Cabinet with mist!)
  if (b.kind === 'fridge') {
    ctx.save();
    try {
      ctx.translate(Math.round(cx), Math.round(cy));
      ctx.scale(0.5, 0.5);
      ctx.imageSmoothingEnabled = false;
      // Crisp frost aura ring
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.42)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 2, Math.round(24 + Math.sin(now * 0.008) * 2), 0, Math.PI * 2);
      ctx.stroke();
      // Rounded arctic chiller body (looks like a chubby penguin!)
      box2(ctx, -18, -22, 36, 44, '#0284c7', '#082f49', '#38bdf8');
      // White penguin belly glass door
      box2(ctx, -12, -6, 24, 24, '#e0f2fe', '#0369a1', '#ffffff');
      // Cute penguin eyes + golden beak on top freezer lid
      px2(ctx, -10, -16, 5, 5, '#0f172a');
      px2(ctx, -9, -15, 2, 2, '#ffffff');
      px2(ctx, 5, -16, 5, 5, '#0f172a');
      px2(ctx, 6, -15, 2, 2, '#ffffff');
      box2(ctx, -5, -12, 10, 5, '#f59e0b', '#78350f', '#fde047'); // beak
      // Animated drifting cold mist pixels
      const mShift = Math.round((now * 0.02 + b.tx * 5) % 14);
      px2(ctx, -10 + (mShift % 8), -26 - (mShift >> 1), 4, 4, '#bae6fd');
      px2(ctx, 6 - (mShift % 6), -24 - (mShift >> 1), 4, 4, '#ffffff');
    } finally {
      ctx.restore();
    }
    return true;
  }

  // 5. 鼹鼠矿车 (Mole Miner Cart with animated pickaxe & copper/silver/gold ore!)
  if (b.kind === 'mine') {
    ctx.save();
    try {
      ctx.translate(Math.round(cx), Math.round(cy));
      ctx.scale(0.5, 0.5);
      ctx.imageSmoothingEnabled = false;
      const oreCol = b.level >= 3 ? '#facc15' : b.level === 2 ? '#e2e8f0' : '#ea580c';
      const oreHi = b.level >= 3 ? '#fef9c3' : b.level === 2 ? '#ffffff' : '#fdba74';
      // Iron rails + minecart tub
      px2(ctx, -24, 18, 48, 4, '#475569');
      box2(ctx, -20, -2, 40, 20, '#334155', '#0f172a', '#64748b');
      // Wheels
      box2(ctx, -16, 14, 10, 10, '#1e293b', '#020617', '#94a3b8');
      box2(ctx, 6, 14, 10, 10, '#1e293b', '#020617', '#94a3b8');
      // Glittering ore heap inside cart
      box2(ctx, -14, -10, 28, 12, oreCol, '#451a03', oreHi);
      px2(ctx, -6, -8, 6, 4, '#ffffff');
      // Cute helmeted mole head peeking out with headlamp!
      const bob = Math.round(Math.sin(now * 0.012 + b.tx) * 2);
      box2(ctx, -10, -22 + bob, 20, 14, '#78716c', '#1c1917', '#a8a29e');
      box2(ctx, -11, -26 + bob, 22, 8, '#eab308', '#713f12', '#fef08a'); // miner helmet
      px2(ctx, -3, -25 + bob, 6, 5, '#ffffff'); // headlamp
      px2(ctx, -3, -15 + bob, 6, 4, '#fda4af'); // pink mole snout
      // Animated swinging pickaxe
      const pick = Math.round(Math.sin(now * 0.014) * 5);
      px2(ctx, 14, -18 + pick, 4, 16, '#92400e');
      px2(ctx, 10, -20 + pick, 14, 5, oreHi);
    } finally {
      ctx.restore();
    }
    return true;
  }

  // 6. 玄龟星盾仪 (Celestial Turtle-Shell Hex Shield Emitter!)
  if (b.kind === 'shield') {
    const active = room.shieldActiveMs > 0;
    ctx.save();
    try {
      ctx.translate(Math.round(cx), Math.round(cy));
      ctx.scale(0.5, 0.5);
      ctx.imageSmoothingEnabled = false;
      // Expanding hex energy aura
      ctx.strokeStyle = active ? 'rgba(34, 211, 238, 0.85)' : 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = active ? 3 : 2;
      ctx.beginPath();
      ctx.arc(0, 0, active ? 26 : 20, 0, Math.PI * 2);
      ctx.stroke();
      // Carved jade-cobalt turtle shell dome!
      box2(ctx, -20, -4, 40, 22, '#0f766e', '#042f2e', '#2dd4bf');
      // Hexagonal shell plates
      box2(ctx, -12, -2, 24, 14, '#14b8a6', '#115e59', '#99f6e4');
      px2(ctx, -4, 1, 8, 8, '#cffafe');
      // Cute turtle head poking south + levitating cyan crystal above shell
      box2(ctx, -6, 14, 12, 9, '#4ade80', '#064e3b', '#bbf7d0');
      px2(ctx, -4, 17, 2, 2, '#0f172a');
      px2(ctx, 2, 17, 2, 2, '#0f172a');
      const bob = Math.round(Math.sin(now * 0.009) * 3);
      box2(ctx, -7, -24 + bob, 14, 18, '#0284c7', '#082f49', '#67e8f9');
      px2(ctx, -3, -20 + bob, 6, 10, '#ffffff');
    } finally {
      ctx.restore();
    }
    return true;
  }

  return false;
}

// ===========================================================================
// 7. CRISP INTEGER-PIXEL TACTICAL TELEGRAPHS & CRISIS VFX (STRICT ZERO BLUR!)
//    - drawHunterSkillTelegraph: Bresenham segmented ring + 4 cardinal chevrons
//    - drawDormDoorCrisisPing: Compact pixel `!` warning chevron & crimson bracket
//    - drawTurretUpgradeSparkle: Expanding 8-pixel diamond sparkle burst
// ===========================================================================

const TWO_PI = Math.PI * 2;

function drawBresenhamSegmentedCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  dashCount: number,
  dutyCycle: number,
  phaseRad: number,
  color: string
) {
  const r = Math.max(2, Math.round(radius));
  const icx = Math.round(cx);
  const icy = Math.round(cy);

  ctx.fillStyle = color;

  const plotIfActive = (ox: number, oy: number, angleRad: number) => {
    if (dashCount > 0 && dutyCycle < 1) {
      let norm = ((angleRad + phaseRad) % TWO_PI) / TWO_PI;
      if (norm < 0) norm += 1;
      const segPhase = (norm * dashCount) % 1;
      if (segPhase >= dutyCycle) return;
    }
    ctx.fillRect(icx + ox, icy + oy, 1, 1);
  };

  let dx = r;
  let dy = 0;
  let err = 1 - r;

  while (dx >= dy) {
    const a = Math.atan2(dy, dx);
    if (dy === 0) {
      plotIfActive(dx, 0, 0);
      plotIfActive(0, dx, Math.PI * 0.5);
      plotIfActive(-dx, 0, Math.PI);
      plotIfActive(0, -dx, Math.PI * 1.5);
    } else if (dx === dy) {
      plotIfActive(dx, dy, a);
      plotIfActive(-dx, dy, Math.PI - a);
      plotIfActive(-dx, -dy, Math.PI + a);
      plotIfActive(dx, -dy, TWO_PI - a);
    } else {
      plotIfActive(dx, dy, a);
      plotIfActive(dy, dx, Math.PI * 0.5 - a);
      plotIfActive(-dy, dx, Math.PI * 0.5 + a);
      plotIfActive(-dx, dy, Math.PI - a);
      plotIfActive(-dx, -dy, Math.PI + a);
      plotIfActive(-dy, -dx, Math.PI * 1.5 - a);
      plotIfActive(dy, -dx, Math.PI * 1.5 + a);
      plotIfActive(dx, -dy, TWO_PI - a);
    }

    dy += 1;
    if (err < 0) {
      err += 2 * dy + 1;
    } else {
      dx -= 1;
      err += 2 * (dy - dx + 1);
    }
  }
}

function drawPixelDangerChevron(
  ctx: CanvasRenderingContext2D,
  tipX: number,
  tipY: number,
  dir: 'up' | 'down' | 'left' | 'right',
  span: number,
  fillColor: string,
  highlightColor: string
) {
  const tx = Math.round(tipX);
  const ty = Math.round(tipY);
  const steps = Math.max(2, Math.round(span));

  const stampChevron = (color: string, pad: number) => {
    ctx.fillStyle = color;
    const s = 1 + pad * 2;
    for (let i = 0; i <= steps; i++) {
      if (dir === 'down') {
        ctx.fillRect(tx - i - pad, ty - i - pad, s, s + 1);
        if (i > 0) ctx.fillRect(tx + i - pad, ty - i - pad, s, s + 1);
      } else if (dir === 'up') {
        ctx.fillRect(tx - i - pad, ty + i - 1 - pad, s, s + 1);
        if (i > 0) ctx.fillRect(tx + i - pad, ty + i - 1 - pad, s, s + 1);
      } else if (dir === 'right') {
        ctx.fillRect(tx - i - 1 - pad, ty - i - pad, s + 1, s);
        if (i > 0) ctx.fillRect(tx - i - 1 - pad, ty + i - pad, s + 1, s);
      } else {
        ctx.fillRect(tx + i - pad, ty - i - pad, s + 1, s);
        if (i > 0) ctx.fillRect(tx + i - pad, ty + i - pad, s + 1, s);
      }
    }
  };

  // Crisp 1px dark contrast backing so chevrons pop over any dark/lit tile
  stampChevron('#090d16', 1);
  stampChevron(fillColor, 0);

  // Bright highlight tip core
  ctx.fillStyle = highlightColor;
  if (dir === 'down') {
    ctx.fillRect(tx, ty, 1, 2);
    ctx.fillRect(tx - 1, ty - 1, 1, 1);
    ctx.fillRect(tx + 1, ty - 1, 1, 1);
  } else if (dir === 'up') {
    ctx.fillRect(tx, ty - 1, 1, 2);
    ctx.fillRect(tx - 1, ty + 1, 1, 1);
    ctx.fillRect(tx + 1, ty + 1, 1, 1);
  } else if (dir === 'right') {
    ctx.fillRect(tx - 1, ty, 2, 1);
    ctx.fillRect(tx - 2, ty - 1, 1, 1);
    ctx.fillRect(tx - 2, ty + 1, 1, 1);
  } else {
    ctx.fillRect(tx, ty, 2, 1);
    ctx.fillRect(tx + 2, ty - 1, 1, 1);
    ctx.fillRect(tx + 2, ty + 1, 1, 1);
  }
}

function drawPixelDiamondSpark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  coreColor: string
) {
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const r = Math.max(1, Math.round(radius));

  ctx.fillStyle = color;
  for (let dy = -r; dy <= r; dy++) {
    const span = r - Math.abs(dy);
    ctx.fillRect(icx - span, icy + dy, span * 2 + 1, 1);
  }

  const rCore = Math.max(0, r - 2);
  ctx.fillStyle = coreColor;
  if (rCore === 0) {
    ctx.fillRect(icx, icy, 1, 1);
  } else {
    for (let dy = -rCore; dy <= rCore; dy++) {
      const span = rCore - Math.abs(dy);
      ctx.fillRect(icx - span, icy + dy, span * 2 + 1, 1);
    }
  }
}

/**
 * Renders a crisp segmented Bresenham integer-pixel warning circle + 4 cardinal danger
 * chevrons pulsing around the Dream Hunter during skill windup/cast (Rage/Shockwave/EMP).
 * Strictly zero ctx.shadowBlur and 100% integer-pixel aligned.
 */
export function drawHunterSkillTelegraph(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radiusPx: number,
  progress01: number,
  skillColorHex: string,
  timeMs: number
): void {
  if (!Number.isFinite(radiusPx) || radiusPx <= 2) return;
  const p = Math.max(0, Math.min(1, Number.isFinite(progress01) ? progress01 : 0));
  const cx = Math.round(x);
  const cy = Math.round(y);
  const rOuter = Math.max(6, Math.round(radiusPx));
  const skillCol = skillColorHex || '#f43f5e';
  const imminent = p >= 0.78;
  const flashBright = imminent && Math.floor(timeMs / 65) % 2 === 0;
  const ringCol = flashBright ? '#fffbeb' : skillCol;
  const phase = timeMs * (imminent ? 0.0042 : 0.0022);
  const dashCount = rOuter >= 44 ? 12 : 8;

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;

    // 1. Subtle integer-pixel scanline danger fill inside the blast radius (zero blur, zero overdraw)
    ctx.globalAlpha = 0.1 + p * 0.14;
    ctx.fillStyle = skillCol;
    const scanStep = rOuter >= 56 ? 3 : 2;
    const rFill = Math.max(2, rOuter - 2);
    const rFillSq = rFill * rFill;
    for (let dy = -rFill; dy <= rFill; dy += scanStep) {
      const halfW = Math.round(Math.sqrt(Math.max(0, rFillSq - dy * dy)));
      if (halfW > 0) {
        ctx.fillRect(cx - halfW, cy + dy, halfW * 2, 1);
      }
    }

    // 2. Crisp dark backing + 2px-thick segmented Bresenham outer warning ring
    ctx.globalAlpha = 0.82;
    drawBresenhamSegmentedCircle(ctx, cx, cy, rOuter + 1, dashCount, 0.64, phase, '#090d16');
    ctx.globalAlpha = 0.96;
    drawBresenhamSegmentedCircle(ctx, cx, cy, rOuter, dashCount, 0.62, phase, ringCol);
    if (rOuter >= 10) {
      drawBresenhamSegmentedCircle(ctx, cx, cy, rOuter - 1, dashCount, 0.62, phase, ringCol);
    }

    // 3. Expanding inner windup charge ring tracking exact progress01 -> 1.0
    const rCharge = Math.max(4, Math.round(rOuter * (0.22 + 0.78 * p)));
    if (rCharge < rOuter - 2) {
      ctx.globalAlpha = 0.55 + 0.35 * p;
      drawBresenhamSegmentedCircle(
        ctx,
        cx,
        cy,
        rCharge,
        dashCount * 2,
        0.52,
        -phase * 1.4,
        flashBright ? '#ffffff' : skillCol
      );
    }

    // 4. 4 Cardinal danger chevrons pulsing inward toward the Hunter along N/S/E/W
    const pulseOffset = Math.round(Math.sin(timeMs * 0.016) * 2.5 - p * 3);
    const chevDist = Math.max(rOuter + 2, rOuter + 5 + pulseOffset);
    const chevHighlight = flashBright ? '#ffffff' : '#fef08a';
    ctx.globalAlpha = 0.98;
    drawPixelDangerChevron(ctx, cx, cy - chevDist, 'down', 4, ringCol, chevHighlight);
    drawPixelDangerChevron(ctx, cx, cy + chevDist, 'up', 4, ringCol, chevHighlight);
    drawPixelDangerChevron(ctx, cx - chevDist, cy, 'right', 4, ringCol, chevHighlight);
    drawPixelDangerChevron(ctx, cx + chevDist, cy, 'left', 4, ringCol, chevHighlight);
  } finally {
    ctx.restore();
  }
}

/**
 * Renders an urgent compact pixel `!` warning chevron & segmented crimson bracket over a
 * roommate's or player's door when `hpRatio < 0.35`, giving unmistakable spatial awareness
 * of which dorm is under siege. Strictly zero ctx.shadowBlur.
 */
export function drawDormDoorCrisisPing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  hpRatio: number,
  timeMs: number
): void {
  if (!Number.isFinite(hpRatio) || hpRatio <= 0 || hpRatio >= 0.35) return;

  const cx = Math.round(x);
  const cy = Math.round(y);
  const urgency = Math.max(0, Math.min(1, (0.35 - hpRatio) / 0.35));
  const blinkPeriod = urgency > 0.55 ? 160 : 250;
  const flashOn = Math.floor(timeMs / blinkPeriod) % 2 === 0;
  const bobY = Math.round(Math.sin(timeMs * (0.011 + urgency * 0.006)) * 2);

  const half = Math.round(TILE_SIZE * 0.5) + 2;
  const bHalf = half + (flashOn ? 1 : 0);
  const arm = Math.max(6, Math.round(TILE_SIZE * 0.28));
  const mainCol = flashOn ? '#fb7185' : '#e11d48';
  const darkCol = '#140308';
  const hiCol = flashOn ? '#ffffff' : '#fef08a';

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;

    // 1. Segmented crimson corner brackets framing the besieged door tile
    const drawCorner = (bx: number, by: number, sx: 1 | -1, sy: 1 | -1) => {
      const hx = sx > 0 ? bx : bx - arm;
      const hy = sy > 0 ? by : by - 2;
      const vx = sx > 0 ? bx : bx - 2;
      const vy = sy > 0 ? by : by - arm;

      // 1px dark contrast backing
      ctx.fillStyle = darkCol;
      ctx.fillRect(hx - 1, hy - 1, arm + 2, 4);
      ctx.fillRect(vx - 1, vy - 1, 4, arm + 2);

      // 2px crisp crimson bracket bars
      ctx.fillStyle = mainCol;
      ctx.fillRect(hx, hy, arm, 2);
      ctx.fillRect(vx, vy, 2, arm);

      // Bright corner vertex tick on flash beat
      if (flashOn) {
        ctx.fillStyle = '#fff1f2';
        ctx.fillRect(sx > 0 ? bx : bx - 2, sy > 0 ? by : by - 2, 2, 2);
      }
    };

    ctx.globalAlpha = 0.94;
    drawCorner(cx - bHalf, cy - bHalf, 1, 1);
    drawCorner(cx + bHalf, cy - bHalf, -1, 1);
    drawCorner(cx - bHalf, cy + bHalf, 1, -1);
    drawCorner(cx + bHalf, cy + bHalf, -1, -1);

    // Mid-edge segmented crimson dashes along all 4 sides
    ctx.globalAlpha = flashOn ? 0.82 : 0.52;
    ctx.fillStyle = darkCol;
    ctx.fillRect(cx - 4, cy - bHalf - 1, 8, 4);
    ctx.fillRect(cx - 4, cy + bHalf - 3, 8, 4);
    ctx.fillRect(cx - bHalf - 1, cy - 4, 4, 8);
    ctx.fillRect(cx + bHalf - 3, cy - 4, 4, 8);
    ctx.fillStyle = mainCol;
    ctx.fillRect(cx - 3, cy - bHalf, 6, 2);
    ctx.fillRect(cx - 3, cy + bHalf - 2, 6, 2);
    ctx.fillRect(cx - bHalf, cy - 3, 2, 6);
    ctx.fillRect(cx + bHalf - 2, cy - 3, 2, 6);

    // 2. Floating compact pixel `!` warning badge + downward warning chevron above the door
    const badgeX = cx;
    const badgeY = cy - half - 14 + bobY;
    ctx.globalAlpha = 0.98;

    // Beveled 13x13 pixel warning plaque with 1px dark outline
    ctx.fillStyle = darkCol;
    ctx.fillRect(badgeX - 5, badgeY - 7, 11, 15);
    ctx.fillRect(badgeX - 7, badgeY - 5, 15, 11);

    ctx.fillStyle = flashOn ? '#f43f5e' : '#be123c';
    ctx.fillRect(badgeX - 4, badgeY - 6, 9, 13);
    ctx.fillRect(badgeX - 6, badgeY - 4, 13, 9);

    // Top highlight bevel
    ctx.fillStyle = '#fda4af';
    ctx.fillRect(badgeX - 4, badgeY - 6, 9, 1);

    // Crisp pixel `!` glyph (dark drop-shadow + high-contrast ivory/gold core)
    ctx.fillStyle = '#4c0519';
    ctx.fillRect(badgeX - 1, badgeY - 3, 3, 5);
    ctx.fillRect(badgeX - 1, badgeY + 3, 3, 2);
    ctx.fillStyle = hiCol;
    ctx.fillRect(badgeX - 1, badgeY - 4, 3, 5);
    ctx.fillRect(badgeX - 1, badgeY + 2, 3, 2);

    // Compact downward pixel chevron pointing directly at the threatened door
    drawPixelDangerChevron(ctx, badgeX, badgeY + 11, 'down', 3, mainCol, hiCol);
  } finally {
    ctx.restore();
  }
}

/**
 * Renders a crisp expanding 8-pixel diamond sparkle burst when placing or upgrading a
 * turret or dormitory building. Strictly zero ctx.shadowBlur and integer-pixel aligned.
 */
export function drawTurretUpgradeSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  progress01: number,
  accentHex: string
): void {
  if (!Number.isFinite(progress01) || progress01 < 0 || progress01 >= 1) return;

  const p = Math.max(0, Math.min(1, progress01));
  const easeOut = 1 - (1 - p) * (1 - p);
  const fade = p < 0.24 ? 1 : Math.max(0, 1 - (p - 0.24) / 0.76);
  const cx = Math.round(x);
  const cy = Math.round(y);
  const accent = accentHex || '#facc15';

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;

    // 1. Expanding integer-pixel diamond shock ring (zero overdraw along all 4 edges)
    const rRing = Math.max(4, Math.round(5 + easeOut * (TILE_SIZE * 0.56)));
    ctx.globalAlpha = fade * 0.88;
    ctx.fillStyle = accent;
    for (let k = 0; k < rRing; k++) {
      ctx.fillRect(cx + k, cy - (rRing - k), 1, 1);
      ctx.fillRect(cx + (rRing - k), cy + k, 1, 1);
      ctx.fillRect(cx - k, cy + (rRing - k), 1, 1);
      ctx.fillRect(cx - (rRing - k), cy - k, 1, 1);
    }
    if (p < 0.55 && rRing > 5) {
      const rInner = rRing - 1;
      ctx.fillStyle = '#fffbeb';
      ctx.globalAlpha = fade * 0.65;
      for (let k = 0; k < rInner; k += 2) {
        ctx.fillRect(cx + k, cy - (rInner - k), 1, 1);
        ctx.fillRect(cx + (rInner - k), cy + k, 1, 1);
        ctx.fillRect(cx - k, cy + (rInner - k), 1, 1);
        ctx.fillRect(cx - (rInner - k), cy - k, 1, 1);
      }
    }

    // 2. Early-pop central pixel star glint
    if (p < 0.38) {
      const flashT = 1 - p / 0.38;
      const arm = Math.max(2, Math.round(flashT * 10));
      ctx.globalAlpha = flashT * 0.92;
      ctx.fillStyle = accent;
      ctx.fillRect(cx - arm, cy - 1, arm * 2 + 1, 3);
      ctx.fillRect(cx - 1, cy - arm, 3, arm * 2 + 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - arm + 1, cy, Math.max(1, arm * 2 - 1), 1);
      ctx.fillRect(cx, cy - arm + 1, 1, Math.max(1, arm * 2 - 1));
    }

    // 3. 8 Expanding pixel-diamond sparkles (4 cardinal 8-px diamonds + 4 diagonal 6-px diamonds)
    ctx.globalAlpha = Math.min(1, fade * 1.05);
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      const isCardinal = i % 2 === 0;
      const dist =
        (isCardinal ? 7 : 5) + easeOut * (TILE_SIZE * (isCardinal ? 0.66 : 0.5));
      const sx = Math.round(cx + Math.cos(angle) * dist);
      const sy = Math.round(cy + Math.sin(angle) * dist);
      const maxR = isCardinal ? 4 : 3;
      const rSpark = Math.max(1, Math.round(maxR * (1 - p * 0.72)));
      drawPixelDiamondSpark(ctx, sx, sy, rSpark, accent, '#ffffff');

      // Trailing micro pixel dust along diagonal rays
      if (!isCardinal && p > 0.12 && p < 0.82) {
        const tx = Math.round(cx + Math.cos(angle) * (dist * 0.54));
        const ty = Math.round(cy + Math.sin(angle) * (dist * 0.54));
        ctx.fillStyle = '#fffbeb';
        ctx.fillRect(tx, ty, 2, 2);
      }
    }
  } finally {
    ctx.restore();
  }
}
