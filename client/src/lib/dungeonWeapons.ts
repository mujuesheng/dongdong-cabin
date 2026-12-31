import { rect } from './pixelRenderer';
import { isPixelcoreReducedMotion } from './pixelcoreLighting2D';

export type WeaponId =
  | 'terraBlade'
  | 'meowmere'
  | 'starfury'
  | 'rainbowGatling'
  | 'prismLaser'
  | 'zenith';

export type GatlingElement = 'fire' | 'ice' | 'poison' | 'lightning' | 'arcane';

export interface WeaponDef {
  id: WeaponId;
  key: string;
  name: string;
  enName: string;
  emoji: string;
  damage: number;
  cooldown: number;
  range: number;
  colorCore: string;
  colorOuter: string;
  glowRgba: string;
  activeBorderClass: string;
  desc: string;
  supportsPogo: boolean;
}

export const RAINBOW_COLORS = [
  '#ff4d6d',
  '#fb923c',
  '#facc15',
  '#4ade80',
  '#38bdf8',
  '#a855f7',
] as const;

export const GATLING_ELEMENTS: {
  element: GatlingElement;
  core: string;
  outer: string;
  spark: string;
}[] = [
  { element: 'fire', core: '#fef08a', outer: '#ef4444', spark: '#fb923c' },
  { element: 'ice', core: '#ecfeff', outer: '#22d3ee', spark: '#67e8f9' },
  { element: 'poison', core: '#dcfce7', outer: '#4ade80', spark: '#86efac' },
  { element: 'lightning', core: '#fefce8', outer: '#facc15', spark: '#fde047' },
  { element: 'arcane', core: '#faf5ff', outer: '#c084fc', spark: '#e879f9' },
];

export const ZENITH_BLADE_PALETTES = [
  { name: 'terra', outer: '#10b981', blade: '#34d399', core: '#d1fae5', hilt: '#facc15' },
  { name: 'meow', outer: '#f472b6', blade: '#f9a8d4', core: '#ffffff', hilt: '#38bdf8' },
  { name: 'star', outer: '#f59e0b', blade: '#fde047', core: '#fefce8', hilt: '#f472b6' },
  { name: 'influx', outer: '#06b6d4', blade: '#38bdf8', core: '#e0f2fe', hilt: '#fbbf24' },
  { name: 'nights', outer: '#9333ea', blade: '#c084fc', core: '#f5d0fe', hilt: '#4ade80' },
] as const;

export const DUNGEON_WEAPONS: WeaponDef[] = [
  {
    id: 'terraBlade',
    key: '1',
    name: '苍翠狼刃',
    enName: 'Terra Blade',
    emoji: '◆',
    damage: 1.5,
    cooldown: 220,
    range: 62,
    colorCore: '#d1fae5',
    colorOuter: '#10b981',
    glowRgba: 'rgba(16, 185, 129, 0.55)',
    activeBorderClass: 'border-emerald-300 bg-emerald-950/85 text-emerald-100',
    desc: '高频翠玉新月斩附带穿透翡翠剑气 · 攻速均衡、清线稳健，空中可下劈弹跳控场',
    supportsPogo: true,
  },
  {
    id: 'meowmere',
    key: '2',
    name: '虹猫刃',
    enName: 'Meowmere',
    emoji: '✦',
    damage: 1.5,
    cooldown: 310,
    range: 58,
    colorCore: '#ffffff',
    colorOuter: '#f472b6',
    glowRgba: 'rgba(244, 114, 182, 0.55)',
    activeBorderClass: 'border-pink-300 bg-pink-950/85 text-pink-100',
    desc: '挥斩发射彩虹猫头弹体 · 撞墙与平台折射弹跳 3 次并爆裂彩纸，窄室清群极强（可下劈弹跳）',
    supportsPogo: true,
  },
  {
    id: 'starfury',
    key: '3',
    name: '落星爪刃',
    enName: 'Starfury',
    emoji: '✦',
    damage: 1.5,
    cooldown: 340,
    range: 58,
    colorCore: '#fef08a',
    colorOuter: '#f472b6',
    glowRgba: 'rgba(250, 204, 21, 0.55)',
    activeBorderClass: 'border-amber-300 bg-amber-950/85 text-amber-100',
    desc: '近身玫金斩击并召唤 2 颗斜坠流星 · 落地引爆星辰冲击波，擅长跨平台定点轰炸（可下劈弹跳）',
    supportsPogo: true,
  },
  {
    id: 'rainbowGatling',
    key: '4',
    name: '彩虹加特林',
    enName: 'Rainbow Gatling',
    emoji: '◆',
    damage: 0.8,
    cooldown: 95,
    range: 40,
    colorCore: '#ffffff',
    colorOuter: '#38bdf8',
    glowRgba: 'rgba(56, 189, 248, 0.55)',
    activeBorderClass: 'border-sky-300 bg-sky-950/85 text-sky-100',
    desc: '长按 J / 左键持续倾泻超高速五彩元素弹幕（火/冰/毒/雷/奥术）· 单发偏轻但火力压制极强，无法下劈弹跳',
    supportsPogo: false,
  },
  {
    id: 'prismLaser',
    key: '5',
    name: '梦幻激光炮',
    enName: 'Prism Laser Cannon',
    emoji: '★',
    damage: 3.5,
    cooldown: 460,
    range: 640,
    colorCore: '#ffffff',
    colorOuter: '#e879f9',
    glowRgba: 'rgba(232, 121, 249, 0.6)',
    activeBorderClass: 'border-fuchsia-300 bg-fuchsia-950/85 text-fuchsia-100',
    desc: '瞬发贯穿全屏的高伤棱镜光束 · 一击洞穿整条直线强敌直抵岩壁；冷却较长，无法下劈弹跳',
    supportsPogo: false,
  },
  {
    id: 'zenith',
    key: '6',
    name: '万刃狐鸣',
    enName: 'Zenith',
    emoji: '★',
    damage: 1.2,
    cooldown: 260,
    range: 64,
    colorCore: '#e0f2fe',
    colorOuter: '#34d399',
    glowRgba: 'rgba(168, 85, 247, 0.6)',
    activeBorderClass: 'border-violet-300 bg-violet-950/85 text-violet-100',
    desc: '挥出 3 把多彩回旋神剑沿椭圆轨迹往返切割 · 对大体型 Boss 与密集敌群多段高频连斩（可下劈弹跳）',
    supportsPogo: true,
  },
];

export interface WeaponSlashVfx {
  weapon: WeaponId;
  x: number;
  y: number;
  facing: -1 | 1;
  angle: number;
  dir: 'side' | 'down';
  life: number;
  maxLife: number;
}

export interface TerraBeam {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  facing: -1 | 1;
  damage: number;
  life: number;
  maxLife: number;
  hitIds: Set<string>;
  trail: { x: number; y: number }[];
}

export interface MeowCatProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  bouncesLeft: number;
  life: number;
  spin: number;
  hitCooldowns: Map<string, number>;
  trail: { x: number; y: number }[];
}

export interface FallingStarProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  damage: number;
  life: number;
  spin: number;
  trail: { x: number; y: number }[];
}

export interface GatlingBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  element: GatlingElement;
  colorCore: string;
  colorOuter: string;
  colorSpark: string;
  life: number;
}

export interface PrismLaserBeam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  angle: number;
  life: number;
  maxLife: number;
  hitWall: boolean;
}

export interface ZenithSword {
  facing: -1 | 1;
  aimAngle: number;
  rx: number;
  ry: number;
  tilt: number;
  dirSign: -1 | 1;
  elapsed: number;
  duration: number;
  damage: number;
  x: number;
  y: number;
  angle: number;
  colorOuter: string;
  colorBlade: string;
  colorCore: string;
  colorHilt: string;
  hitCooldowns: Map<string, number>;
  trail: { x: number; y: number }[];
}

export interface MuzzleFlash {
  x: number;
  y: number;
  angle: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

export function getWeaponDef(id: WeaponId): WeaponDef {
  return DUNGEON_WEAPONS.find((w) => w.id === id) || DUNGEON_WEAPONS[0];
}

/**
 * Draws the currently equipped Terraria / Soul Knight pixel weapon tracking the 360° mouse cursor aimAngle!
 */
export function drawEquippedWeapon(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  aimAngle: number,
  weaponId: WeaponId,
  now: number,
  recoil = 0,
  swingOffset = 0
) {
  const handX = Math.round(px);
  const handY = Math.round(py - 18);
  const aimLeft = Math.cos(aimAngle) < 0;

  ctx.save();
  try {
    ctx.translate(handX, handY);
    ctx.rotate(aimAngle);
    if (aimLeft) {
      ctx.scale(1, -1);
    }

    const isSword =
      weaponId === 'terraBlade' ||
      weaponId === 'meowmere' ||
      weaponId === 'starfury' ||
      weaponId === 'zenith';

    if (isSword) {
      // Tilt sword slightly upward in ready stance + dynamic swing kick when attacking
      ctx.rotate(-0.32 + swingOffset);
    }

    const ox = Math.round(8 - recoil);

    if (weaponId === 'terraBlade') {
      // Iconic Terraria Emerald Greatsword pointing along aim ray (+X)
      const pulse = 0.7 + Math.sin(now / 140) * 0.3;
      ctx.fillStyle = `rgba(16, 185, 129, ${0.3 * pulse})`;
      ctx.fillRect(ox + 2, -5, 22, 10);
      // Pommel & grip
      rect(ctx, ox - 4, -1, 6, 3, '#78350f');
      rect(ctx, ox - 5, -1, 2, 3, '#34d399');
      // Golden winged crossguard
      rect(ctx, ox + 1, -5, 3, 11, '#facc15');
      // Emerald broad blade
      rect(ctx, ox + 4, -3, 17, 7, '#059669');
      rect(ctx, ox + 4, -2, 18, 5, '#34d399');
      rect(ctx, ox + 5, -1, 16, 2, '#ecfdf5');
      // Sharp tip
      rect(ctx, ox + 21, -2, 3, 4, '#6ee7b7');
      rect(ctx, ox + 23, -1, 2, 2, '#ffffff');
    } else if (weaponId === 'meowmere') {
      // Silver-Pink Cat-Hilt Greatsword with cycling rainbow gleam
      const rb = RAINBOW_COLORS[Math.floor(now / 90) % RAINBOW_COLORS.length];
      rect(ctx, ox - 4, -1, 6, 3, '#ec4899');
      // Pink cat-ear crossguard
      rect(ctx, ox + 1, -5, 3, 11, '#f472b6');
      rect(ctx, ox + 3, -5, 2, 2, '#f9a8d4');
      rect(ctx, ox + 3, 4, 2, 2, '#f9a8d4');
      // Bright silver blade with rainbow fuller
      rect(ctx, ox + 4, -3, 17, 7, '#cbd5e1');
      rect(ctx, ox + 4, -2, 18, 5, '#ffffff');
      rect(ctx, ox + 6, -1, 13, 2, rb);
      rect(ctx, ox + 21, -1, 3, 3, '#ffffff');
    } else if (weaponId === 'starfury') {
      // Rose-Gold Starfury Blade with glowing golden star crossguard
      rect(ctx, ox - 4, -1, 6, 3, '#9d174d');
      // Golden star crossguard
      rect(ctx, ox + 1, -5, 3, 11, '#fbbf24');
      rect(ctx, ox, -3, 5, 7, '#fef08a');
      // Rose-gold blade
      rect(ctx, ox + 4, -3, 16, 7, '#db2777');
      rect(ctx, ox + 4, -2, 17, 5, '#f472b6');
      rect(ctx, ox + 5, -1, 15, 2, '#fef08a');
      rect(ctx, ox + 20, -1, 3, 3, '#ffffff');
    } else if (weaponId === 'rainbowGatling') {
      // Chunky Soul Knight Rainbow Minigun pointing straight toward cursor
      const spinColor = RAINBOW_COLORS[Math.floor(now / 65) % RAINBOW_COLORS.length];
      const spinColor2 = RAINBOW_COLORS[(Math.floor(now / 65) + 2) % RAINBOW_COLORS.length];
      // Receiver body
      rect(ctx, ox - 3, -4, 10, 8, '#334155');
      rect(ctx, ox - 2, -3, 8, 3, '#94a3b8');
      // Rainbow ammo drum underneath
      rect(ctx, ox - 1, 3, 6, 4, spinColor);
      // Triple rotating barrels
      rect(ctx, ox + 6, -4, 10, 2, spinColor);
      rect(ctx, ox + 6, -1, 10, 2, '#e2e8f0');
      rect(ctx, ox + 6, 2, 10, 2, spinColor2);
      // Golden muzzle clamp
      rect(ctx, ox + 13, -4, 2, 8, '#fbbf24');
    } else if (weaponId === 'prismLaser') {
      // Sleek White & Prism Crystal Laser Cannon pointing straight toward cursor
      const rb = RAINBOW_COLORS[Math.floor(now / 70) % RAINBOW_COLORS.length];
      rect(ctx, ox - 3, -4, 18, 8, '#e2e8f0');
      rect(ctx, ox - 2, -3, 16, 2, '#ffffff');
      rect(ctx, ox, -1, 12, 3, rb);
      rect(ctx, ox + 2, 0, 8, 1, '#ffffff');
      // Glowing prism emitter tip
      rect(ctx, ox + 14, -5, 4, 10, rb);
      rect(ctx, ox + 15, -3, 2, 6, '#ffffff');
    } else if (weaponId === 'zenith') {
      // Cosmic Terraria Zenith Blade with shifting emerald/violet/gold pixels
      const phase = Math.floor(now / 110) % 3;
      const c1 = phase === 0 ? '#34d399' : phase === 1 ? '#38bdf8' : '#c084fc';
      const c2 = phase === 0 ? '#a855f7' : phase === 1 ? '#34d399' : '#f472b6';
      ctx.fillStyle = 'rgba(168, 85, 247, 0.28)';
      ctx.fillRect(ox + 1, -5, 24, 10);
      rect(ctx, ox - 4, -1, 6, 3, '#38bdf8');
      rect(ctx, ox + 1, -5, 3, 11, '#fde047');
      rect(ctx, ox + 4, -3, 18, 7, '#1e1b4b');
      rect(ctx, ox + 4, -2, 19, 5, c1);
      rect(ctx, ox + 10, -3, 4, 7, c2);
      rect(ctx, ox + 6, -1, 14, 2, '#ffffff');
      rect(ctx, ox + 22, -1, 3, 3, '#ffffff');
    }
  } finally {
    ctx.restore();
  }
}

/**
 * Draws flashy weapon-specific 360° crescent slash arcs aimed toward the mouse cursor!
 */
export function drawWeaponSlashVfx(
  ctx: CanvasRenderingContext2D,
  se: WeaponSlashVfx,
  now: number
) {
  if (
    !Number.isFinite(se.x) ||
    !Number.isFinite(se.y) ||
    !Number.isFinite(se.angle) ||
    !Number.isFinite(se.life)
  ) {
    return;
  }
  const safeNow = Number.isFinite(now) ? Math.max(0, now) : 0;
  const maxLife = Math.max(1, Number.isFinite(se.maxLife) ? se.maxLife : 1);
  const t = Math.max(0, Math.min(1, se.life / maxLife));
  ctx.save();
  try {
    ctx.globalAlpha = Math.min(1, t * 1.25);

    const cx = se.x + Math.cos(se.angle) * 10;
    const cy = se.y - 18 + Math.sin(se.angle) * 10;
    const halfArc = se.dir === 'down' ? 0.48 * Math.PI : 0.56 * Math.PI;
    const aStart = se.angle - halfArc;
    const aEnd = se.angle + halfArc;

    if (se.weapon === 'terraBlade') {
      // Double-layered emerald-jade crescent with blazing mint core!
      const radius = 36;
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.5)';
      ctx.lineWidth = 18 * t;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(0.5, radius), aStart, aEnd);
      ctx.stroke();

      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 10 * t;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(0.5, radius + 1), aStart, aEnd);
      ctx.stroke();

      ctx.strokeStyle = '#ecfdf5';
      ctx.lineWidth = 4 * t;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(0.5, radius + 3), aStart, aEnd);
      ctx.stroke();
    } else if (se.weapon === 'meowmere') {
      // Multi-stripe rainbow crescent arc!
      const baseR = 31;
      for (let i = 0; i < RAINBOW_COLORS.length; i++) {
        ctx.strokeStyle = RAINBOW_COLORS[i];
        ctx.lineWidth = 3.2 * t;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(0.5, baseR + i * 2.1), aStart, aEnd);
        ctx.stroke();
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5 * t;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(0.5, baseR + 12), aStart, aEnd);
      ctx.stroke();
    } else if (se.weapon === 'starfury') {
      // Rose-gold glowing slash with golden star glints along the arc
      const radius = 34;
      ctx.strokeStyle = '#ec4899';
      ctx.lineWidth = 13 * t;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(0.5, radius), aStart, aEnd);
      ctx.stroke();

      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 5 * t;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(0.5, radius + 2), aStart, aEnd);
      ctx.stroke();

      // Little golden 4-point star sparkles along arc
      for (let i = 0; i < 3; i++) {
        const ang = aStart + ((aEnd - aStart) * (i + 0.5)) / 3;
        const sx = cx + Math.cos(ang) * (radius + 3);
        const sy = cy + Math.sin(ang) * (radius + 3);
        rect(ctx, sx - 3, sy - 1, 6, 2, '#fef08a');
        rect(ctx, sx - 1, sy - 3, 2, 6, '#ffffff');
      }
    } else if (se.weapon === 'zenith') {
      // Cosmic dual-tone emerald + violet + white crescent
      const radius = 38;
      const shift = isPixelcoreReducedMotion() ? true : Math.floor(safeNow / 50) % 2 === 0;
      ctx.strokeStyle = shift ? '#a855f7' : '#10b981';
      ctx.lineWidth = 14 * t;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(0.5, radius), aStart, aEnd);
      ctx.stroke();

      ctx.strokeStyle = shift ? '#34d399' : '#38bdf8';
      ctx.lineWidth = 7 * t;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(0.5, radius + 2), aStart, aEnd);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3 * t;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(0.5, radius + 4), aStart, aEnd);
      ctx.stroke();
    }
  } finally {
    ctx.restore();
  }
}

/**
 * Draws the piercing emerald-jade Terra Sword Beam with sparkling trail!
 */
export function drawTerraBeam(ctx: CanvasRenderingContext2D, beam: TerraBeam, now: number) {
  ctx.save();
  try {
    // Glowing emerald ribbon trail along 360° trajectory
    if (beam.trail.length > 1) {
      for (let i = 0; i < beam.trail.length - 1; i++) {
        const p1 = beam.trail[i];
        const p2 = beam.trail[i + 1];
        const ratio = (i + 1) / beam.trail.length;
        ctx.strokeStyle = '#10b981';
        ctx.globalAlpha = ratio * 0.55;
        ctx.lineWidth = 4 + ratio * 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        ctx.strokeStyle = '#a7f3d0';
        ctx.globalAlpha = ratio * 0.75;
        ctx.lineWidth = 1.5 + ratio * 3;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
    }

    // Main glowing 360° rotated Terra Sword silhouette!
    ctx.globalAlpha = 1;
    ctx.translate(Math.round(beam.x), Math.round(beam.y));
    ctx.rotate(beam.angle);

    // Outer emerald bloom
    ctx.fillStyle = 'rgba(16, 185, 129, 0.38)';
    ctx.beginPath();
    ctx.ellipse(2, 0, 22, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pixel sword beam body pointing right (+X)
    rect(ctx, -14, -4, 24, 8, '#059669');
    rect(ctx, -12, -3, 24, 6, '#34d399');
    rect(ctx, -8, -1, 22, 2, '#ffffff');
    // Pointed glowing tip
    rect(ctx, 10, -2, 6, 4, '#6ee7b7');
    rect(ctx, 14, -1, 5, 2, '#ffffff');
    // Crossguard flare
    rect(ctx, -12, -9, 4, 18, '#34d399');
    rect(ctx, -11, -7, 2, 14, '#ecfdf5');

    // Twinkling sparkle
    if (Math.floor(now / 60) % 2 === 0) {
      rect(ctx, 6, -8, 2, 4, '#ffffff');
      rect(ctx, 5, -7, 4, 2, '#6ee7b7');
    }
  } finally {
    ctx.restore();
  }
}

/**
 * Draws the bouncing Meowmere pixel cat head with multi-color rainbow trail!
 */
export function drawMeowCat(ctx: CanvasRenderingContext2D, cat: MeowCatProjectile, now: number) {
  ctx.save();
  try {
    // Vibrant 6-band Rainbow Ribbon Trail!
    if (cat.trail.length > 1) {
      for (let c = 0; c < RAINBOW_COLORS.length; c++) {
        const yOff = (c - 2.5) * 2.2;
        ctx.strokeStyle = RAINBOW_COLORS[c];
        ctx.lineWidth = 2.4;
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
    }

    // Cute glowing Pixel Cat Head!
    ctx.globalAlpha = 1;
    ctx.translate(Math.round(cat.x), Math.round(cat.y));
    ctx.rotate(cat.spin);

    const auraCol = RAINBOW_COLORS[Math.floor(now / 70) % RAINBOW_COLORS.length];
    ctx.fillStyle = auraCol;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Cat Ears
    rect(ctx, -8, -10, 4, 4, '#f8fafc');
    rect(ctx, -7, -9, 2, 2, '#f472b6');
    rect(ctx, 4, -10, 4, 4, '#f8fafc');
    rect(ctx, 5, -9, 2, 2, '#f472b6');

    // Cat Face Outline & Fill
    rect(ctx, -9, -6, 18, 13, '#1e1b4b');
    rect(ctx, -8, -5, 16, 11, '#ffffff');
    rect(ctx, -7, -6, 14, 1, '#f8fafc');
    // Cute Pink Cheeks
    rect(ctx, -7, 1, 3, 2, '#f472b6');
    rect(ctx, 4, 1, 3, 2, '#f472b6');
    // Sparkling Eyes
    rect(ctx, -5, -2, 3, 3, '#0f172a');
    rect(ctx, -4, -2, 1, 1, '#ffffff');
    rect(ctx, 2, -2, 3, 3, '#0f172a');
    rect(ctx, 3, -2, 1, 1, '#ffffff');
    // Little Pink Nose & Mouth
    rect(ctx, -1, 1, 2, 2, '#fb7185');
    rect(ctx, -2, 3, 4, 1, '#fda4af');
  } finally {
    ctx.restore();
  }
}

/**
 * Draws a falling diagonal Starfury pixel shooting star with rose-gold comet trail!
 */
export function drawFallingStar(
  ctx: CanvasRenderingContext2D,
  star: FallingStarProjectile,
  now: number
) {
  ctx.save();
  try {
    // Glowing pink-to-gold comet tail
    if (star.trail.length > 1) {
      for (let i = 0; i < star.trail.length - 1; i++) {
        const a = star.trail[i];
        const b = star.trail[i + 1];
        const ratio = (i + 1) / star.trail.length;
        ctx.strokeStyle = ratio > 0.55 ? '#fde047' : '#f472b6';
        ctx.globalAlpha = ratio * 0.85;
        ctx.lineWidth = 2 + ratio * 7;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    // Spinning bright pixel star
    ctx.globalAlpha = 1;
    ctx.translate(Math.round(star.x), Math.round(star.y));
    ctx.rotate(star.spin);

    // Rose-gold outer halo
    ctx.fillStyle = Math.floor(now / 60) % 2 === 0 ? 'rgba(250, 204, 21, 0.45)' : 'rgba(244, 114, 182, 0.45)';
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();

    // 5-point crisp star polygon
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 11 : 4.8;
      const ang = (i * Math.PI) / 5 - Math.PI / 2;
      const sx = Math.cos(ang) * r;
      const sy = Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fill();

    // White star core
    rect(ctx, -3, -3, 6, 6, '#ffffff');
    rect(ctx, -5, -1, 10, 2, '#fef9c3');
    rect(ctx, -1, -5, 2, 10, '#fef9c3');
  } finally {
    ctx.restore();
  }
}

/**
 * Draws a vibrant Soul Knight Rainbow Gatling elemental pixel bullet!
 */
export function drawGatlingBullet(ctx: CanvasRenderingContext2D, b: GatlingBullet) {
  ctx.save();
  try {
    const ang = Math.atan2(b.vy, b.vx);
    ctx.translate(Math.round(b.x), Math.round(b.y));
    ctx.rotate(ang);

    // Streak tail
    ctx.globalAlpha = 0.5;
    rect(ctx, -12, -2, 10, 4, b.colorOuter);
    ctx.globalAlpha = 1;
    // Bright capsule bullet
    rect(ctx, -4, -3, 10, 6, b.colorOuter);
    rect(ctx, -2, -1, 7, 2, b.colorCore);
    rect(ctx, 4, -2, 3, 4, '#ffffff');
  } finally {
    ctx.restore();
  }
}

/**
 * Draws the 360° dazzling Prism Laser Cannon beam with pulsing rainbow aura & white core!
 */
export function drawPrismLaser(ctx: CanvasRenderingContext2D, laser: PrismLaserBeam, now: number) {
  if (
    !Number.isFinite(laser.x1) ||
    !Number.isFinite(laser.y1) ||
    !Number.isFinite(laser.x2) ||
    !Number.isFinite(laser.y2) ||
    !Number.isFinite(laser.angle) ||
    !Number.isFinite(laser.life)
  ) {
    return;
  }
  const safeNow = Number.isFinite(now) ? Math.max(0, now) : 0;
  const reducedMotion = isPixelcoreReducedMotion();
  const maxLife = Math.max(1, Number.isFinite(laser.maxLife) ? laser.maxLife : 1);
  const t = Math.max(0, Math.min(1, laser.life / maxLife));
  const pulse = reducedMotion ? 0.92 : 0.85 + Math.sin(safeNow / 18) * 0.2;
  const rawLen = Math.hypot(laser.x2 - laser.x1, laser.y2 - laser.y1);
  const len = Number.isFinite(rawLen) ? Math.max(6, rawLen) : 6;
  const scaleW = Math.max(0.1, (0.35 + 0.65 * Math.sin(Math.min(1, t * 1.4) * (Math.PI / 2))) * pulse);
  const rcLen = RAINBOW_COLORS.length;
  const shift = reducedMotion ? 0 : (((Math.floor(safeNow / 35) % rcLen) + rcLen) % rcLen);

  ctx.save();
  try {
    ctx.translate(laser.x1, laser.y1);
    ctx.rotate(laser.angle);

    // 1. Wide atmospheric prism bloom
    ctx.globalAlpha = 0.28 * t;
    const outerH = 34 * scaleW;
    const grad = ctx.createLinearGradient(0, -outerH / 2, 0, outerH / 2);
    for (let i = 0; i < rcLen; i++) {
      grad.addColorStop(i / (rcLen - 1), RAINBOW_COLORS[(i + shift) % rcLen]);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, -outerH / 2, len, outerH);

    // 2. Crisp vibrant rainbow spectrum bands
    ctx.globalAlpha = 0.92 * t;
    const bandTotalH = 20 * scaleW;
    const bandH = bandTotalH / rcLen;
    for (let i = 0; i < rcLen; i++) {
      const col = RAINBOW_COLORS[(i + shift) % rcLen];
      ctx.fillStyle = col;
      ctx.fillRect(0, -bandTotalH / 2 + i * bandH, len, bandH + 0.6);
    }

    // 3. Blazing pure white core
    ctx.globalAlpha = Math.min(1, t * 1.4);
    const coreH = Math.max(2, 8 * scaleW);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, -coreH / 2, len, coreH);

    // 4. Traveling prism energy rings along the angled ray
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.7 * t;
    const spacing = 46;
    const travel = reducedMotion ? 0 : (safeNow * 0.55) % spacing;
    const ringRy = Math.max(0.5, 11 * scaleW);
    for (let rx = 14 + travel * 0.4; rx < len - 12; rx += spacing) {
      ctx.beginPath();
      ctx.ellipse(rx, 0, 4, ringRy, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 5. Starburst Muzzle Flare at origin (0, 0)
    ctx.globalAlpha = Math.min(1, t * 1.3);
    const mfR = Math.max(0.5, 16 * scaleW);
    ctx.fillStyle = RAINBOW_COLORS[shift];
    ctx.beginPath();
    ctx.arc(0, 0, mfR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(0.5, mfR * 0.55), 0, Math.PI * 2);
    ctx.fill();
    rect(ctx, -2, -mfR * 1.25, 4, mfR * 2.5, '#ffffff');

    // 6. Sizzling Wall Impact Burst at endpoint (len, 0)
    if (laser.hitWall) {
      const impR = Math.max(0.5, 19 * scaleW);
      ctx.fillStyle = RAINBOW_COLORS[(shift + 3) % rcLen];
      ctx.beginPath();
      ctx.arc(len, 0, impR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(len, 0, Math.max(0.5, impR * 0.52), 0, Math.PI * 2);
      ctx.fill();
    }
  } finally {
    ctx.restore();
  }
}

/**
 * Draws a swirling Terraria Zenith boomerang pixel sword with glowing multi-color ribbon trail!
 */
export function drawZenithSword(ctx: CanvasRenderingContext2D, sw: ZenithSword, now: number) {
  ctx.save();
  try {
    // Multi-layered sweeping glowing ribbon trail
    if (sw.trail.length > 1) {
      for (let i = 0; i < sw.trail.length - 1; i++) {
        const p1 = sw.trail[i];
        const p2 = sw.trail[i + 1];
        const ratio = (i + 1) / sw.trail.length;

        // Outer colored aura ribbon
        ctx.strokeStyle = sw.colorOuter;
        ctx.globalAlpha = ratio * 0.55;
        ctx.lineWidth = 3 + ratio * 11;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        // Inner bright core ribbon
        ctx.strokeStyle = sw.colorCore;
        ctx.globalAlpha = ratio * 0.85;
        ctx.lineWidth = 1.5 + ratio * 4;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
    }

    // Flying rotated pixel Terraria sword sprite!
    ctx.globalAlpha = 1;
    ctx.translate(Math.round(sw.x), Math.round(sw.y));
    ctx.rotate(sw.angle);

    // Glow halo around blade
    ctx.fillStyle = sw.colorOuter;
    ctx.globalAlpha = 0.28 + Math.sin(now / 50) * 0.1;
    ctx.beginPath();
    ctx.ellipse(2, 0, 18, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Hilt & Crossguard
    rect(ctx, -14, -2, 5, 4, sw.colorHilt);
    rect(ctx, -9, -6, 3, 12, sw.colorHilt);
    // Blade
    rect(ctx, -6, -3, 18, 6, sw.colorOuter);
    rect(ctx, -5, -2, 18, 4, sw.colorBlade);
    rect(ctx, -3, -1, 17, 2, sw.colorCore);
    // Sharp Tip
    rect(ctx, 12, -2, 4, 4, sw.colorBlade);
    rect(ctx, 15, -1, 4, 2, '#ffffff');
  } finally {
    ctx.restore();
  }
}

/**
 * Draws a crisp starburst muzzle flash rotated along the weapon aim angle.
 */
export function drawMuzzleFlash(ctx: CanvasRenderingContext2D, mf: MuzzleFlash) {
  if (
    !Number.isFinite(mf.x) ||
    !Number.isFinite(mf.y) ||
    !Number.isFinite(mf.angle) ||
    !Number.isFinite(mf.size) ||
    mf.size <= 0 ||
    !Number.isFinite(mf.life)
  ) {
    return;
  }
  const maxLife = Math.max(1, Number.isFinite(mf.maxLife) ? mf.maxLife : 1);
  const t = Math.max(0, Math.min(1, mf.life / maxLife));
  ctx.save();
  try {
    ctx.globalAlpha = t;
    ctx.translate(Math.round(mf.x), Math.round(mf.y));
    ctx.rotate(mf.angle);
    const r = Math.max(0.5, mf.size * (0.6 + 0.5 * t));
    ctx.fillStyle = mf.color;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    rect(ctx, -r * 1.4, -1.5, r * 2.8, 3, '#ffffff');
    rect(ctx, -1.5, -r * 1.4, 3, r * 2.8, '#ffffff');
  } finally {
    ctx.restore();
  }
}

/**
 * Draws a crisp Terraria / Soul Knight style animated pixel aiming reticle at the cursor.
 */
export function drawAimReticle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  colorOuter: string,
  colorCore: string,
  now: number,
  isFiring = false
) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const safeNow = Number.isFinite(now) ? Math.max(0, now) : 0;
  const rx = Math.round(x);
  const ry = Math.round(y);
  const spread = Math.round((isFiring ? 7 : 5) + Math.sin(safeNow / 160) * 1.1);

  ctx.save();
  try {
    // Subtle glow ring
    ctx.strokeStyle = colorOuter;
    ctx.globalAlpha = isFiring ? 0.85 : 0.55;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(rx, ry, Math.max(0.5, spread + 2), 0, Math.PI * 2);
    ctx.stroke();

    // Dark outline + colored pixel crosshair ticks (N/S/E/W)
    ctx.globalAlpha = 1;
    // Top
    rect(ctx, rx - 2, ry - spread - 5, 4, 5, '#090d16');
    rect(ctx, rx - 1, ry - spread - 4, 2, 3, colorOuter);
    // Bottom
    rect(ctx, rx - 2, ry + spread, 4, 5, '#090d16');
    rect(ctx, rx - 1, ry + spread + 1, 2, 3, colorOuter);
    // Left
    rect(ctx, rx - spread - 5, ry - 2, 5, 4, '#090d16');
    rect(ctx, rx - spread - 4, ry - 1, 3, 2, colorOuter);
    // Right
    rect(ctx, rx + spread, ry - 2, 5, 4, '#090d16');
    rect(ctx, rx + spread + 1, ry - 1, 3, 2, colorOuter);

    // Crisp center pixel dot
    rect(ctx, rx - 2, ry - 2, 4, 4, '#090d16');
    rect(ctx, rx - 1, ry - 1, 2, 2, colorCore);
  } finally {
    ctx.restore();
  }
}
