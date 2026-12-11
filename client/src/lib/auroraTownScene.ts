/**
 * ❄️ 《极光雪松镇》 (Aurora Pine Town)
 * Koi-Density Micro-Pixel Northern Snow Town Renderer, Collision Map, Hotspots & Exclusive Alpine NPCs
 *
 * Logical resolution: 640x360 (rendered at 2x native 1280x720 crisp HiDPI pixel art).
 * Pure crisp pixel geometry & layered translucent alpha glows only.
 */

import type { SkyMode } from '../components/PixelCabinExterior';
import type { ZoneCollisionMap } from './collision';
import { hash2d } from './pixelRenderer';

export const AURORA_W = 640;
export const AURORA_H = 360;

// ============================================================================
// 1. Hotspots, Exclusive NPC Lore & Cozy Alpine Data (Zero Spoilers)
// ============================================================================

export type AuroraHotspotId =
  | 'auroraStation'
  | 'cocoaStall'
  | 'snowman'
  | 'iceBench'
  | 'frozenLake'
  | 'auroraBell'
  | 'snowstormManor';

export interface AuroraHotspotDef {
  readonly id: AuroraHotspotId;
  readonly emoji: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly subLabel: string;
  readonly accent: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly walkX: number;
  readonly walkY: number;
  readonly tagX: number;
  readonly tagY: number;
}

export const AURORA_HOTSPOTS: readonly AuroraHotspotDef[] = [
  {
    id: 'auroraStation',
    emoji: '🚉',
    label: '极光雪岭车站',
    shortLabel: '雪岭车站',
    subLabel: '乘雪国列车回东东镇',
    accent: '#38bdf8',
    x: 10,
    y: 158,
    w: 112,
    h: 102,
    walkX: 74,
    walkY: 274,
    tagX: 66,
    tagY: 146,
  },
  {
    id: 'cocoaStall',
    emoji: '☕',
    label: '霜糖热可可木屋 · 霜糖',
    shortLabel: '热可可屋',
    subLabel: '坐木凳品热可可 +10🍯',
    accent: '#fb7185',
    x: 132,
    y: 170,
    w: 106,
    h: 102,
    walkX: 214,
    walkY: 278,
    tagX: 184,
    tagY: 156,
  },
  {
    id: 'snowman',
    emoji: '⛄',
    label: '红围巾小雪人',
    shortLabel: '围巾雪人',
    subLabel: '轻拍雪人飘落雪花',
    accent: '#f472b6',
    x: 238,
    y: 266,
    w: 32,
    h: 42,
    walkX: 254,
    walkY: 316,
    tagX: 254,
    tagY: 252,
  },
  {
    id: 'frozenLake',
    emoji: '⛸️',
    label: '星光冰湖 · 圆滚滚',
    shortLabel: '星光冰湖',
    subLabel: '企鹅滑冰教练驻守',
    accent: '#2dd4bf',
    x: 266,
    y: 208,
    w: 134,
    h: 64,
    walkX: 374,
    walkY: 292,
    tagX: 334,
    tagY: 196,
  },
  {
    id: 'iceBench',
    emoji: '🪑',
    label: '冰湖畔极光长椅',
    shortLabel: '湖畔长椅',
    subLabel: '落座赏极光 · 堆小雪人',
    accent: '#67e8f9',
    x: 294,
    y: 280,
    w: 48,
    h: 26,
    walkX: 318,
    walkY: 310,
    tagX: 318,
    tagY: 268,
  },
  {
    id: 'auroraBell',
    emoji: '🔔',
    label: '雪松祈愿钟楼 · 冰岩',
    shortLabel: '祈愿钟楼',
    subLabel: '敲响雪松铜钟祈福',
    accent: '#fde047',
    x: 420,
    y: 112,
    w: 78,
    h: 150,
    walkX: 454,
    walkY: 276,
    tagX: 456,
    tagY: 98,
  },
  {
    id: 'snowstormManor',
    emoji: '🏰',
    label: '暴风雪山庄古堡大门',
    shortLabel: '雪松古堡',
    subLabel: '进入《雪松古堡密室录》',
    accent: '#c084fc',
    x: 508,
    y: 102,
    w: 122,
    h: 156,
    walkX: 556,
    walkY: 278,
    tagX: 568,
    tagY: 88,
  },
];

export const AURORA_COLLISION: ZoneCollisionMap = {
  bounds: { x: 16, y: 256, w: 608, h: 92 },
  blocked: [
    // Starlight Frozen Lake water/ice interior (walk safely around the snowbank shore!)
    { x: 258, y: 214, w: 146, h: 66 },
    // Snowman compact snow-mound footprint
    { x: 245, y: 286, w: 18, h: 16 },
    // Lakeside bench backrest footprint (approach comfortably from south side y=310)
    { x: 300, y: 286, w: 36, h: 12 },
    // Polar Bear Ranger lantern plinth
    { x: 478, y: 254, w: 20, h: 14 },
  ],
  walkableOverrides: [
    // South snow promenade along lake, bench & snowman
    { x: 236, y: 302, w: 176, h: 44 },
    // Cocoa stall front patio & stool approach
    { x: 130, y: 266, w: 112, h: 42 },
    // Bell tower & manor archway snow plaza
    { x: 420, y: 268, w: 196, h: 60 },
  ],
};

export interface AuroraCocoaTreat {
  readonly id: string;
  readonly emoji: string;
  readonly name: string;
  readonly desc: string;
  readonly quote: string;
}

export const AURORA_COCOA_MENU: readonly AuroraCocoaTreat[] = [
  {
    id: 'marshmallow_cocoa',
    emoji: '☕',
    name: '雪顶棉花糖热可可',
    desc: '手煮醇厚可可配烤软云朵棉花糖与肉桂粉，捧在手心瞬间回暖。',
    quote: '霜糖摇着蓬松白尾笑道：“刚煮好的一锅热可可，趁极光最亮时慢喝哟～”',
  },
  {
    id: 'cranberry_latte',
    emoji: '🫐',
    name: '霜莓奶盖可可饮',
    desc: '北境雪蔓越莓果酱点缀绵密海盐奶盖，酸甜与可可香层层绽放。',
    quote: '霜糖整理好奶油色围巾：“这是雪松镇限定款，连冰岩巡逻完都要来一杯！”',
  },
  {
    id: 'ginger_honey_milk',
    emoji: '🍯',
    name: '松针蜂蜜热牛奶',
    desc: '微甜姜汁与林间蜂蜜慢炖鲜奶，暖意一路蔓延到指尖。',
    quote: '霜糖递来木杯：“喝完再去星光冰湖看圆滚滚表演转圈吧！”',
  },
];

export const AURORA_BELL_BLESSINGS: readonly string[] = [
  '极光在钟声中泛起翡翠涟漪：愿你的每一次出发，都有暖灯照亮前路。',
  '檐下积雪簌簌化作星尘：一份意外的小惊喜正穿过松林向你奔来。',
  '雪松铜钟回荡山谷：慢下来喝杯热可可，好灵感会在静谧处悄然降临。',
  '星光与雪瓣同频闪烁：你用心守护的热爱，终将开出最灿烂的冬日之花。',
  '远峰传来清脆回音：今天特别适合结交新朋友，或开启一场酣畅推理！',
];

export interface AuroraNpcProfile {
  readonly id: 'frost_fox' | 'polar_ranger' | 'penguin_coach';
  readonly name: string;
  readonly title: string;
  readonly emoji: string;
  readonly accent: string;
  readonly intro: string;
  readonly quotes: readonly string[];
}

export const AURORA_NPCS: Readonly<Record<AuroraNpcProfile['id'], AuroraNpcProfile>> = {
  frost_fox: {
    id: 'frost_fox',
    name: '霜糖',
    title: '雪狐店主',
    emoji: '🦊',
    accent: '#fb7185',
    intro: '身穿浆果红针织毛衣与奶油色围巾的雪白狐狸，经营着镇上最温暖的热可可木屋。',
    quotes: [
      '欢迎来到极光雪松镇！外面风雪凉，先坐木凳喝杯热可可暖暖手吧～',
      '傍晚和深夜抬头看天空，翡翠与紫罗兰色的极光帷幕最迷人啦！',
      '每天来木屋喝前两杯热可可，还能收获镇里的 10 枚蜜罐币暖心补贴哦！',
    ],
  },
  polar_ranger: {
    id: 'polar_ranger',
    name: '冰岩',
    title: '北极熊守望',
    emoji: '🐻‍❄️',
    accent: '#60a5fa',
    intro: '身披海军蓝毛领巡林大衣、手提黄铜暖灯的高大北极熊，常年守望雪松祈愿钟楼与山岭安宁。',
    quotes: [
      '呼哈哈，风雪越大，钟楼的灯火就越要亮堂。试试敲响祈愿铜钟吧！',
      '东北方雪岭上是古旧的雪松古堡，风雪夜常有离奇谜题传闻，想去探访的话记得带好胆量！',
      '只要有我冰岩提灯巡逻，雪松镇的每一条雪道都平平安安。',
    ],
  },
  penguin_coach: {
    id: 'penguin_coach',
    name: '圆滚滚',
    title: '企鹅滑冰教练',
    emoji: '🐧',
    accent: '#2dd4bf',
    intro: '戴着条纹针织冷帽、挂着亮银哨子的圆润帝企鹅，每天在星光冰湖带领大家练习花滑旋转！',
    quotes: [
      '哔——！膝盖微曲、抬头望极光，跟着星光冰面的弧线滑出一个大圆弧！',
      '滑累了就去湖畔长椅坐一坐，还可以顺手在雪地里堆一只迷你小雪人哦！',
      '极光倒映在冰湖上的时候，连我圆滚滚都能连转三个漂亮的冰上陀螺呢！',
    ],
  },
};

// ============================================================================
// 2. Crisp Micro-Pixel Drawing Helpers (Layered Alpha Only)
// ============================================================================

function fillR(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x * 2) / 2, Math.round(y * 2) / 2, Math.round(w * 2) / 2, Math.round(h * 2) / 2);
}

function drawLayeredHalo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  maxR: number,
  rgb: string,
  peakAlpha: number,
  rings = 4
) {
  for (let i = rings; i >= 1; i--) {
    const frac = i / rings;
    const r = maxR * frac;
    const a = peakAlpha * (1 - frac * 0.7) * (1 / rings) * 2.05;
    ctx.fillStyle = `rgba(${rgb}, ${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBevelBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  hi: string,
  sh: string,
  outline = '#141b2d'
) {
  fillR(ctx, x, y, w, h, outline);
  if (w > 2 && h > 2) {
    fillR(ctx, x + 1, y + 1, w - 2, h - 2, base);
    fillR(ctx, x + 1, y + 1, w - 2, 1.5, hi);
    fillR(ctx, x + 1, y + 1, 1.5, h - 2, hi);
    fillR(ctx, x + 1, y + h - 2.5, w - 2, 1.5, sh);
    fillR(ctx, x + w - 2.5, y + 1, 1.5, h - 2, sh);
  }
}

// ============================================================================
// 3. Dynamic Alpine Sky, Shimmering Emerald-Violet Aurora & Snow Peaks
// ============================================================================

function drawAlpineSkyAndAurora(ctx: CanvasRenderingContext2D, t: number, skyMode: SkyMode) {
  // 1. Stepped crisp alpine winter sky gradient bands
  const bands: readonly { y: number; h: number; color: string }[] =
    skyMode === 'day'
      ? [
          { y: 0, h: 28, color: '#2b5f94' },
          { y: 28, h: 30, color: '#4583b8' },
          { y: 58, h: 34, color: '#6eaad8' },
          { y: 92, h: 38, color: '#a2d2f0' },
          { y: 130, h: 42, color: '#d7effc' },
        ]
      : skyMode === 'sunset'
        ? [
            { y: 0, h: 28, color: '#141436' },
            { y: 28, h: 30, color: '#2b1e54' },
            { y: 58, h: 32, color: '#602d6d' },
            { y: 90, h: 36, color: '#b24b72' },
            { y: 126, h: 46, color: '#eb9678' },
          ]
        : [
            { y: 0, h: 30, color: '#05091a' },
            { y: 30, h: 32, color: '#0a1432' },
            { y: 62, h: 34, color: '#11224c' },
            { y: 96, h: 36, color: '#183264' },
            { y: 132, h: 40, color: '#204278' },
          ];

  for (const b of bands) {
    fillR(ctx, 0, b.y, AURORA_W, b.h, b.color);
  }

  // 2. Twinkling northern stars (vivid at night, emerging at sunset)
  if (skyMode !== 'day') {
    const starCount = skyMode === 'night' ? 88 : 38;
    for (let i = 0; i < starCount; i++) {
      const sx = Math.floor(hash2d(i, 19) * AURORA_W);
      const sy = Math.floor(hash2d(i, 41) * (skyMode === 'night' ? 124 : 78));
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * (1.8 + (i % 4) * 0.7) + i * 2.1));
      const a = (skyMode === 'night' ? 0.92 : 0.58) * tw;
      const col =
        i % 7 === 0
          ? `rgba(167, 243, 208, ${a.toFixed(2)})`
          : i % 5 === 0
            ? `rgba(216, 180, 254, ${a.toFixed(2)})`
            : `rgba(248, 250, 252, ${a.toFixed(2)})`;
      const sz = i % 11 === 0 ? 2 : 1;
      fillR(ctx, sx, sy, sz, sz, col);
      if (i % 13 === 0 && tw > 0.78) {
        fillR(ctx, sx - 1.5, sy, 4, 0.8, col);
        fillR(ctx, sx, sy - 1.5, 0.8, 4, col);
      }
    }
  }

  // 3. Celestial body (Winter sun / Alpenglow sun / Arctic crescent moon)
  if (skyMode === 'day') {
    drawLayeredHalo(ctx, 294, 46, 36, '255, 251, 224', 0.36, 4);
    fillR(ctx, 286, 38, 16, 16, '#fffbeb');
    fillR(ctx, 288, 40, 12, 12, '#ffffff');
  } else if (skyMode === 'sunset') {
    drawLayeredHalo(ctx, 310, 108, 46, '253, 186, 116', 0.34, 4);
    fillR(ctx, 299, 97, 22, 22, '#fed7aa');
    fillR(ctx, 302, 100, 16, 16, '#fff7ed');
  } else {
    drawLayeredHalo(ctx, 514, 38, 26, '186, 230, 253', 0.28, 4);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(514, 38, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#08112a';
    ctx.beginPath();
    ctx.arc(518, 35, 8.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Shimmering Animated Emerald-Violet Aurora Borealis Curtains!
  // Crisp vertical pixel shimmer columns rippling smoothly across the alpine sky.
  const auroraIntensity = skyMode === 'night' ? 1.0 : skyMode === 'sunset' ? 0.78 : 0.22;
  const ribbons = [
    {
      xStart: 22,
      xEnd: 468,
      baseY: 44,
      amp1: 14,
      amp2: 7,
      speed: 0.75,
      colHeight: 46,
      phase: 0.0,
    },
    {
      xStart: 158,
      xEnd: 622,
      baseY: 32,
      amp1: 12,
      amp2: 6,
      speed: 0.58,
      colHeight: 38,
      phase: 2.35,
    },
  ] as const;

  for (let r = 0; r < ribbons.length; r++) {
    const rb = ribbons[r];
    for (let x = rb.xStart; x <= rb.xEnd; x += 3) {
      const u = (x - rb.xStart) / (rb.xEnd - rb.xStart);
      const edgeFade = Math.sin(u * Math.PI);
      const wave =
        Math.sin(u * 6.8 - t * rb.speed + rb.phase) * rb.amp1 +
        Math.sin(u * 13.5 + t * (rb.speed * 1.45) + rb.phase * 1.7) * rb.amp2;
      const shimmer = 0.55 + 0.45 * Math.sin(x * 0.14 - t * 2.9 + r * 1.9);
      const bottomY = rb.baseY + wave + Math.sin(u * 3.2) * 8;
      const h = rb.colHeight * (0.68 + 0.36 * shimmer) * (0.45 + 0.55 * edgeFade);
      const alphaScale = auroraIntensity * edgeFade * (0.42 + 0.58 * shimmer);
      if (alphaScale < 0.03) continue;

      // Stepped vertical pixel aurora curtain: luminous emerald base -> teal -> violet -> rose tip
      const emeraldH = Math.max(3, h * 0.28);
      const tealH = Math.max(3, h * 0.28);
      const violetH = Math.max(3, h * 0.28);
      const roseH = Math.max(2, h * 0.16);

      // Luminous bright emerald lower fold
      fillR(
        ctx,
        x,
        bottomY - emeraldH,
        2.5,
        emeraldH,
        `rgba(52, 211, 153, ${(0.46 * alphaScale).toFixed(3)})`
      );
      fillR(
        ctx,
        x,
        bottomY - 3,
        2.5,
        3,
        `rgba(167, 243, 208, ${(0.62 * alphaScale).toFixed(3)})`
      );
      // Mid cyan-teal shimmer column
      fillR(
        ctx,
        x,
        bottomY - emeraldH - tealH,
        2.5,
        tealH,
        `rgba(45, 212, 191, ${(0.34 * alphaScale).toFixed(3)})`
      );
      // Upper aurora violet curtain
      fillR(
        ctx,
        x,
        bottomY - emeraldH - tealH - violetH,
        2.5,
        violetH,
        `rgba(168, 85, 247, ${(0.30 * alphaScale).toFixed(3)})`
      );
      // Ethereal magenta-violet top wisps
      fillR(
        ctx,
        x,
        bottomY - emeraldH - tealH - violetH - roseH,
        2.5,
        roseH,
        `rgba(244, 114, 182, ${(0.20 * alphaScale).toFixed(3)})`
      );
    }
  }
}

function drawLayeredSnowPeaks(ctx: CanvasRenderingContext2D, skyMode: SkyMode) {
  // Far glacier peaks (soft crisp silhouettes with lit snow faces)
  const farBase = skyMode === 'day' ? '#8ab4d8' : skyMode === 'sunset' ? '#6d457c' : '#1b2f59';
  const farSnow = skyMode === 'day' ? '#f1f9ff' : skyMode === 'sunset' ? '#fde2d2' : '#9cc0e6';
  const farShade = skyMode === 'day' ? '#6b9ac4' : skyMode === 'sunset' ? '#4a2b5e' : '#122040';

  const farPeaks = [
    { cx: 56, peakY: 96, hw: 86 },
    { cx: 178, peakY: 78, hw: 108 },
    { cx: 318, peakY: 92, hw: 112 },
    { cx: 452, peakY: 74, hw: 106 },
    { cx: 584, peakY: 88, hw: 98 },
  ];

  for (const pk of farPeaks) {
    // Full peak triangle
    ctx.fillStyle = farBase;
    ctx.beginPath();
    ctx.moveTo(pk.cx - pk.hw, 174);
    ctx.lineTo(pk.cx, pk.peakY);
    ctx.lineTo(pk.cx + pk.hw, 174);
    ctx.closePath();
    ctx.fill();

    // Right shaded ridge
    ctx.fillStyle = farShade;
    ctx.beginPath();
    ctx.moveTo(pk.cx, pk.peakY);
    ctx.lineTo(pk.cx + pk.hw, 174);
    ctx.lineTo(pk.cx + pk.hw * 0.08, 174);
    ctx.closePath();
    ctx.fill();

    // Jagged sunlit snow cap
    ctx.fillStyle = farSnow;
    ctx.beginPath();
    ctx.moveTo(pk.cx, pk.peakY);
    ctx.lineTo(pk.cx - pk.hw * 0.36, pk.peakY + 30);
    ctx.lineTo(pk.cx - pk.hw * 0.14, pk.peakY + 23);
    ctx.lineTo(pk.cx - 2, pk.peakY + 34);
    ctx.lineTo(pk.cx + pk.hw * 0.16, pk.peakY + 22);
    ctx.lineTo(pk.cx + pk.hw * 0.28, pk.peakY + 26);
    ctx.closePath();
    ctx.fill();
  }

  // Midground alpine pine ridge
  const midRidge = skyMode === 'day' ? '#4d7a9c' : skyMode === 'sunset' ? '#3d2c59' : '#132544';
  const midSnow = skyMode === 'day' ? '#dbeafe' : skyMode === 'sunset' ? '#e2c2d9' : '#6f93bd';
  ctx.fillStyle = midRidge;
  ctx.beginPath();
  ctx.moveTo(0, 184);
  ctx.lineTo(0, 146);
  ctx.lineTo(94, 128);
  ctx.lineTo(192, 148);
  ctx.lineTo(298, 132);
  ctx.lineTo(418, 146);
  ctx.lineTo(526, 118);
  ctx.lineTo(640, 134);
  ctx.lineTo(640, 184);
  ctx.closePath();
  ctx.fill();

  // Snow blanket along midground ridge crest
  ctx.fillStyle = midSnow;
  ctx.beginPath();
  ctx.moveTo(0, 146);
  ctx.lineTo(94, 128);
  ctx.lineTo(192, 148);
  ctx.lineTo(298, 132);
  ctx.lineTo(418, 146);
  ctx.lineTo(526, 118);
  ctx.lineTo(640, 134);
  ctx.lineTo(640, 142);
  ctx.lineTo(526, 127);
  ctx.lineTo(418, 154);
  ctx.lineTo(298, 141);
  ctx.lineTo(192, 156);
  ctx.lineTo(94, 137);
  ctx.lineTo(0, 154);
  ctx.closePath();
  ctx.fill();
}

function drawFrostedSprucePine(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  scale: number,
  t: number,
  seed: number,
  skyMode: SkyMode
) {
  const sway = Math.sin(t * 1.35 + seed) * 1.15 * scale;
  const trunkW = Math.max(2, Math.round(4 * scale));
  const trunkH = Math.max(5, Math.round(9 * scale));

  // Ground shadow
  ctx.fillStyle = 'rgba(15, 29, 54, 0.24)';
  ctx.beginPath();
  ctx.ellipse(x, baseY + 1, 9 * scale, 2.6 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bark trunk
  fillR(ctx, x - trunkW / 2, baseY - trunkH, trunkW, trunkH, '#452718');
  fillR(ctx, x - trunkW / 2 + 0.5, baseY - trunkH, Math.max(1, trunkW * 0.4), trunkH, '#6b3e26');

  const leafDark = skyMode === 'night' ? '#0f2c33' : skyMode === 'sunset' ? '#1c3b42' : '#14443e';
  const leafMid = skyMode === 'night' ? '#18464d' : skyMode === 'sunset' ? '#25555b' : '#1e6358';
  const snowHi = skyMode === 'night' ? '#c8e4fa' : skyMode === 'sunset' ? '#fce7f3' : '#ffffff';
  const snowMid = skyMode === 'night' ? '#8ab4dc' : skyMode === 'sunset' ? '#d8b4fe' : '#dbeafe';

  const tiers = [
    { yOff: 8, hw: 13, h: 12, swayMul: 0.2 },
    { yOff: 17, hw: 11, h: 12, swayMul: 0.48 },
    { yOff: 26, hw: 8.5, h: 11, swayMul: 0.78 },
    { yOff: 34, hw: 5.5, h: 10, swayMul: 1.0 },
  ];

  for (const tr of tiers) {
    const ty = baseY - tr.yOff * scale;
    const hw = tr.hw * scale;
    const h = tr.h * scale;
    const sx = x + sway * tr.swayMul;

    // Dark pine silhouette
    ctx.fillStyle = leafDark;
    ctx.beginPath();
    ctx.moveTo(sx, ty - h);
    ctx.lineTo(sx - hw, ty);
    ctx.lineTo(sx + hw, ty);
    ctx.closePath();
    ctx.fill();

    // Lit left foliage bevel
    ctx.fillStyle = leafMid;
    ctx.beginPath();
    ctx.moveTo(sx, ty - h);
    ctx.lineTo(sx - hw * 0.85, ty);
    ctx.lineTo(sx + hw * 0.15, ty);
    ctx.closePath();
    ctx.fill();

    // Frosted snow blanket resting on pine needles
    ctx.fillStyle = snowMid;
    ctx.beginPath();
    ctx.moveTo(sx, ty - h);
    ctx.lineTo(sx - hw * 0.78, ty - h * 0.25);
    ctx.lineTo(sx - hw * 0.3, ty - h * 0.4);
    ctx.lineTo(sx, ty - h * 0.2);
    ctx.lineTo(sx + hw * 0.42, ty - h * 0.42);
    ctx.lineTo(sx + hw * 0.72, ty - h * 0.26);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = snowHi;
    ctx.beginPath();
    ctx.moveTo(sx, ty - h);
    ctx.lineTo(sx - hw * 0.56, ty - h * 0.36);
    ctx.lineTo(sx - hw * 0.12, ty - h * 0.48);
    ctx.lineTo(sx + hw * 0.32, ty - h * 0.44);
    ctx.closePath();
    ctx.fill();
  }
}

// ============================================================================
// 4. Snow Ground, Cobblestone Winter Path & Starlight Frozen Lake
// ============================================================================

function drawSnowTerrainAndFrozenLake(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hoveredId: string | null
) {
  const snowTop = skyMode === 'night' ? '#b8d4ec' : skyMode === 'sunset' ? '#f6dce8' : '#f4faff';
  const snowMid = skyMode === 'night' ? '#95b9dc' : skyMode === 'sunset' ? '#dfbdd4' : '#e0f0fc';
  const snowDeep = skyMode === 'night' ? '#6f95bd' : skyMode === 'sunset' ? '#bc94b6' : '#c0ddf5';

  // Upper snowy foothills shelf (y: 164..260)
  fillR(ctx, 0, 166, AURORA_W, 92, snowMid);
  fillR(ctx, 0, 166, AURORA_W, 18, snowTop);
  // Subtle undulating drifts
  for (let x = 0; x < AURORA_W; x += 40) {
    const h = 4 + Math.floor(hash2d(x, 71) * 6);
    fillR(ctx, x, 182, 42, h, snowDeep);
  }

  // Main town snow plaza (y: 244..360)
  fillR(ctx, 0, 244, AURORA_W, 116, snowTop);
  fillR(ctx, 0, 328, AURORA_W, 32, snowMid);
  // Subtle crisp snow sparkle flecks across the snowy meadow
  for (let i = 0; i < 42; i++) {
    const sx = Math.floor(hash2d(i, 91) * AURORA_W);
    const sy = 250 + Math.floor(hash2d(i, 97) * 102);
    const gl = Math.sin(t * 2.6 + i * 1.7);
    if (gl > 0.55) {
      fillR(ctx, sx, sy, 1.5, 1.5, '#ffffff');
    } else {
      fillR(ctx, sx, sy, 3, 1.2, snowDeep);
    }
  }

  // Warm cleared flagstone snow-path winding across the town (station -> cocoa -> lakefront -> bell -> manor)
  const stoneBase = skyMode === 'night' ? '#5e6f8c' : skyMode === 'sunset' ? '#8c7a8e' : '#94a3b8';
  const stoneHi = skyMode === 'night' ? '#8195b5' : skyMode === 'sunset' ? '#b8a3b8' : '#cbd5e1';
  const stoneGap = skyMode === 'night' ? '#36435c' : '#57657a';

  // Main horizontal promenade stones along y: 274..304 (left), dipping below bench to y: 306..328 (center), back up to y: 272..298 (right)
  for (let px = 28; px < 608; px += 15) {
    const centerDip =
      px > 230 && px < 416 ? Math.sin(((px - 230) / 186) * Math.PI) * 32 : 0;
    const py = 276 + centerDip;
    const w = 11 + Math.floor(hash2d(px, 111) * 3);
    fillR(ctx, px, py, w, 7, stoneGap);
    fillR(ctx, px + 0.5, py + 0.5, w - 1, 5.5, stoneBase);
    fillR(ctx, px + 1, py + 1, w - 3, 1.5, stoneHi);
    // Second parallel stone row
    fillR(ctx, px + 5, py + 9, w - 1, 6.5, stoneGap);
    fillR(ctx, px + 5.5, py + 9.5, w - 2, 5, stoneBase);
    fillR(ctx, px + 6, py + 10, w - 4, 1.5, stoneHi);
  }

  // === ⛸️ STARLIGHT FROZEN LAKE (cx=332, cy=246, rx=70, ry=26) ===
  const lcx = 332;
  const lcy = 246;
  const lrx = 70;
  const lry = 26;
  const hoverLake = hoveredId === 'frozenLake';

  // Snow-banked shoreline rim
  ctx.fillStyle = snowDeep;
  ctx.beginPath();
  ctx.ellipse(lcx, lcy + 2, lrx + 5, lry + 4, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1e3a5f';
  ctx.beginPath();
  ctx.ellipse(lcx, lcy, lrx + 1.5, lry + 1.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Crystalline turquoise-indigo frozen ice mirror
  ctx.fillStyle = skyMode === 'night' ? '#1c4f78' : skyMode === 'sunset' ? '#3d6b99' : '#63b3df';
  ctx.beginPath();
  ctx.ellipse(lcx, lcy, lrx, lry, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = skyMode === 'night' ? '#286c96' : skyMode === 'sunset' ? '#5f8bb8' : '#8fd3f4';
  ctx.beginPath();
  ctx.ellipse(lcx - 4, lcy - 2, lrx * 0.84, lry * 0.78, 0, 0, Math.PI * 2);
  ctx.fill();

  // Mirrored emerald-violet aurora shimmer bands reflected across the ice!
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(lcx, lcy, lrx - 2, lry - 2, 0, 0, Math.PI * 2);
  ctx.clip();

  const reflAlpha = skyMode === 'night' ? 0.36 : skyMode === 'sunset' ? 0.28 : 0.14;
  for (let rx = lcx - 58; rx <= lcx + 58; rx += 6) {
    const wave = Math.sin(rx * 0.08 - t * 1.4) * 5;
    fillR(ctx, rx, lcy - 10 + wave, 4, 9, `rgba(52, 211, 153, ${reflAlpha.toFixed(2)})`);
    fillR(ctx, rx + 2, lcy - 2 + wave * 0.7, 4, 8, `rgba(192, 132, 252, ${(reflAlpha * 0.85).toFixed(2)})`);
  }

  // Crisp figure-skating blade swirl etchings on the polished ice
  ctx.strokeStyle = 'rgba(240, 249, 255, 0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(lcx - 16, lcy + 2, 22, 8, -0.15, 0, Math.PI * 1.65);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(lcx + 18, lcy - 1, 19, 7, 0.2, 0.3, Math.PI * 1.8);
  ctx.stroke();

  // Swirling animated starlight skating sparkles across the frozen lake!
  for (let s = 0; s < 10; s++) {
    const ang = t * (0.9 + (s % 3) * 0.25) + s * 0.7;
    const radX = 16 + (s % 4) * 12;
    const radY = 6 + (s % 3) * 4.5;
    const sx = lcx + Math.cos(ang) * radX;
    const sy = lcy + Math.sin(ang) * radY;
    const pulse = 0.35 + 0.65 * Math.abs(Math.sin(t * 4.2 + s * 1.9));
    const col = s % 2 === 0 ? `rgba(255, 255, 255, ${pulse.toFixed(2)})` : `rgba(167, 243, 208, ${pulse.toFixed(2)})`;
    fillR(ctx, sx - 1.5, sy, 3.5, 0.9, col);
    fillR(ctx, sx, sy - 1.5, 0.9, 3.5, col);
  }
  ctx.restore();

  // Glossy icy shoreline specular highlight
  ctx.strokeStyle = hoverLake ? '#fde047' : 'rgba(224, 242, 254, 0.75)';
  ctx.lineWidth = hoverLake ? 1.5 : 1;
  ctx.beginPath();
  ctx.ellipse(lcx, lcy, lrx, lry, 0, 0, Math.PI * 2);
  ctx.stroke();
}

// ============================================================================
// 5. Alpine Buildings & Landmarks (Station, Cocoa Cabin, Bell Tower, Manor)
// ============================================================================

function drawAuroraStation(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean
) {
  // Elevated snow-frosted timber rail bed & steel tracks entering from left (x: 0..122, y: 170..250)
  fillR(ctx, 0, 224, 120, 12, '#334155');
  for (let tx = 4; tx < 116; tx += 9) {
    fillR(ctx, tx, 225, 4, 10, '#5c3a21');
  }
  fillR(ctx, 0, 226, 118, 1.5, '#cbd5e1');
  fillR(ctx, 0, 232, 118, 1.5, '#94a3b8');

  // Waiting Northern Express timber-and-emerald carriage nose on tracks (x: 2..68, y: 192..226)
  drawBevelBox(ctx, 2, 194, 62, 30, '#0f4c5c', '#2dd4bf', '#0a303b', '#0f172a');
  fillR(ctx, 2, 212, 62, 3, '#f59e0b'); // golden trim band
  // Warm lit passenger windows
  for (const wx of [10, 26, 42]) {
    drawBevelBox(ctx, wx, 200, 11, 10, '#fef08a', '#ffffff', '#f59e0b', '#1e293b');
    if (skyMode !== 'day') {
      drawLayeredHalo(ctx, wx + 5.5, 205, 11, '254, 240, 138', 0.25, 2);
    }
  }
  // Snow cap on carriage roof + gentle rising steam puff
  fillR(ctx, 3, 191, 60, 4, '#f8fafc');
  for (let s = 0; s < 3; s++) {
    const p = ((t * 0.65 + s * 0.33) % 1);
    const sx = 54 + p * 12 + Math.sin(t * 2 + s) * 2;
    const sy = 186 - p * 18;
    const r = 2.5 + p * 3.5;
    ctx.fillStyle = `rgba(241, 245, 249, ${(0.55 * (1 - p)).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Train headlight beam glow
  fillR(ctx, 62, 214, 3, 4, '#fef9c3');
  drawLayeredHalo(ctx, 64, 216, 12, '254, 240, 138', skyMode === 'night' ? 0.42 : 0.22, 3);

  // Timber Alpine Platform & Snow-Roofed Shelter Canopy (x: 56..120, y: 174..256)
  drawBevelBox(ctx, 18, 236, 102, 18, '#8c5a36', '#c68b59', '#54331b', '#24140a');
  for (let px = 22; px < 116; px += 12) {
    fillR(ctx, px, 238, 1, 14, '#5e391e');
  }
  // Platform steps down to snow plaza
  drawBevelBox(ctx, 64, 250, 26, 6, '#a06c44', '#d69f70', '#633c20', '#24140a');

  // Shelter timber posts
  fillR(ctx, 62, 190, 4, 46, '#4a2c16');
  fillR(ctx, 110, 190, 4, 46, '#4a2c16');
  // Steep alpine gable shelter roof with thick snow blanket
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(52, 194);
  ctx.lineTo(88, 168);
  ctx.lineTo(124, 194);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#1e3a5f';
  ctx.beginPath();
  ctx.moveTo(55, 193);
  ctx.lineTo(88, 171);
  ctx.lineTo(121, 193);
  ctx.closePath();
  ctx.fill();
  // Thick snow drift on gable roof
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(51, 192);
  ctx.lineTo(88, 166);
  ctx.lineTo(125, 192);
  ctx.lineTo(120, 194);
  ctx.lineTo(88, 173);
  ctx.lineTo(56, 194);
  ctx.closePath();
  ctx.fill();

  // Station wooden signboard & glowing alpine clock
  drawBevelBox(ctx, 70, 194, 36, 13, '#1e3a5f', '#38bdf8', '#0f172a', '#0c1624');
  fillR(ctx, 74, 199, 28, 3, '#fef08a');
  // Station brass platform lantern
  const lx = 112;
  const ly = 200;
  fillR(ctx, lx - 2, ly, 4, 6, '#fde047');
  drawLayeredHalo(ctx, lx, ly + 3, skyMode === 'night' ? 20 : 13, '253, 224, 71', skyMode === 'night' ? 0.38 : 0.22, 3);

  if (hovered) {
    drawLayeredHalo(ctx, 68, 214, 48, '56, 189, 248', 0.22, 3);
  }
}

function drawCocoaTimberStall(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean
) {
  const sx = 140;
  const sy = 186;

  // Chimney with curling cozy hearth smoke
  drawBevelBox(ctx, sx + 62, sy - 16, 11, 22, '#64748b', '#94a3b8', '#334155', '#1e293b');
  fillR(ctx, sx + 61, sy - 18, 13, 3, '#f8fafc');
  for (let i = 0; i < 4; i++) {
    const p = (t * 0.45 + i * 0.25) % 1;
    const cx = sx + 67 + Math.sin(t * 2 + i * 1.4) * 4 + p * 8;
    const cy = sy - 20 - p * 24;
    ctx.fillStyle = `rgba(248, 250, 252, ${(0.5 * (1 - p)).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(cx, cy, 2.2 + p * 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Warm honey-cedar log cabin walls
  drawBevelBox(ctx, sx, sy + 12, 82, 54, '#8c532b', '#ba7845', '#5c3318', '#261409');
  // Horizontal log texture lines
  for (let ly = sy + 18; ly < sy + 64; ly += 6) {
    fillR(ctx, sx + 2, ly, 78, 1, '#5c3318');
    fillR(ctx, sx + 2, ly + 1, 78, 0.8, '#a6683a');
  }
  // Corner log-end notches
  for (let ly = sy + 14; ly < sy + 62; ly += 6) {
    fillR(ctx, sx - 2, ly, 3, 4, '#6e3d1c');
    fillR(ctx, sx + 81, ly, 3, 4, '#6e3d1c');
  }

  // Glowing warm amber serving window (x: sx+10..sx+72, y: sy+24..sy+46)
  drawBevelBox(
    ctx,
    sx + 10,
    sy + 24,
    62,
    24,
    skyMode === 'night' ? '#fef08a' : '#fde68a',
    '#fffbeb',
    '#f59e0b',
    '#3b1b0a'
  );
  // Warm interior glow halo spilling out into the snow
  drawLayeredHalo(
    ctx,
    sx + 41,
    sy + 38,
    skyMode === 'night' ? 38 : 24,
    '253, 224, 71',
    skyMode === 'night' ? 0.34 : 0.18,
    4
  );

  // === EXCLUSIVE NPC #1: 雪狐店主「霜糖」 (🦊) INSIDE THE COCOA STALL! ===
  drawNPC_FrostFox(ctx, sx + 40, sy + 46, t);

  // Wooden serving counter sill + steaming copper cocoa kettle & marshmallow mug
  drawBevelBox(ctx, sx + 6, sy + 45, 70, 5.5, '#a16207', '#eab308', '#713f12', '#261409');
  // Steaming brass kettle
  fillR(ctx, sx + 14, sy + 39, 7, 6, '#d97706');
  fillR(ctx, sx + 15, sy + 40, 3, 3, '#fde047');
  fillR(ctx, sx + 16, sy + 38, 3, 1.5, '#92400e');
  // Hot cocoa mug with white marshmallows
  fillR(ctx, sx + 60, sy + 40, 5, 5, '#e11d48');
  fillR(ctx, sx + 61, sy + 39, 3, 1.5, '#fffbeb');
  // Rising pixel hot cocoa steam puffs from kettle & mug!
  for (let st = 0; st < 3; st++) {
    const sp = (t * 0.9 + st * 0.33) % 1;
    const stx = sx + 17 + Math.sin(t * 3.5 + st * 2) * 2;
    const sty = sy + 37 - sp * 15;
    fillR(ctx, stx, sty, 2, 2, `rgba(255, 255, 255, ${(0.75 * (1 - sp)).toFixed(2)})`);
    const stx2 = sx + 62 + Math.cos(t * 3.2 + st * 2) * 1.5;
    const sty2 = sy + 38 - sp * 12;
    fillR(ctx, stx2, sty2, 1.5, 1.5, `rgba(255, 255, 255, ${(0.7 * (1 - sp)).toFixed(2)})`);
  }

  // Berry-red & cream festive striped awning
  drawBevelBox(ctx, sx + 4, sy + 14, 74, 11, '#be123c', '#fb7185', '#881337', '#2b0d14');
  for (let ax = sx + 6; ax < sx + 74; ax += 10) {
    fillR(ctx, ax, sy + 15, 5, 9, '#fff7ed');
    fillR(ctx, ax, sy + 24, 5, 2, '#fed7aa');
    fillR(ctx, ax + 5, sy + 24, 5, 2, '#9f1239');
  }

  // Steep snow-laden cabin roof
  ctx.fillStyle = '#261409';
  ctx.beginPath();
  ctx.moveTo(sx - 10, sy + 16);
  ctx.lineTo(sx + 41, sy - 14);
  ctx.lineTo(sx + 92, sy + 16);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#9f1239';
  ctx.beginPath();
  ctx.moveTo(sx - 6, sy + 15);
  ctx.lineTo(sx + 41, sy - 11);
  ctx.lineTo(sx + 88, sy + 15);
  ctx.closePath();
  ctx.fill();
  // Plush thick snow blanket & icicles on roof eaves
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(sx - 10, sy + 14);
  ctx.lineTo(sx + 41, sy - 16);
  ctx.lineTo(sx + 92, sy + 14);
  ctx.lineTo(sx + 84, sy + 16);
  ctx.lineTo(sx + 41, sy - 7);
  ctx.lineTo(sx - 2, sy + 16);
  ctx.closePath();
  ctx.fill();
  // Sparkling pixel icicles along eaves
  for (let ix = sx - 2; ix <= sx + 82; ix += 9) {
    const icH = 2.5 + (ix % 3);
    fillR(ctx, ix, sy + 15, 1.5, icH, '#bae6fd');
  }

  // Hanging swaying warm brass lanterns on both sides of the cocoa eaves!
  for (let side = 0; side < 2; side++) {
    const anchorX = side === 0 ? sx + 2 : sx + 80;
    const swing = Math.sin(t * 2.6 + side * 1.4) * 1.6;
    const lx = anchorX + swing;
    const ly = sy + 23;
    fillR(ctx, anchorX, sy + 16, 1, 7, '#1e293b');
    drawBevelBox(ctx, lx - 2.5, ly, 5, 6.5, '#fde047', '#ffffff', '#d97706', '#291508');
    drawLayeredHalo(
      ctx,
      lx,
      ly + 3,
      skyMode === 'night' ? 19 : 12,
      '251, 191, 36',
      skyMode === 'night' ? 0.38 : 0.2,
      3
    );
  }

  // Cozy wooden cocoa barrel table beside the stall (right side, x=230, y=262)
  drawBevelBox(ctx, 229, 252, 12, 13, '#854d0e', '#ca8a04', '#422006', '#24140a');
  fillR(ctx, 230, 256, 10, 1.5, '#475569');
  fillR(ctx, 230, 260, 10, 1.5, '#475569');
  drawBevelBox(ctx, 226, 249, 18, 4, '#b45309', '#f59e0b', '#78350f', '#24140a');
  // Small glowing candle & cocoa mug on table
  fillR(ctx, 231, 245, 3, 4, '#e11d48');
  fillR(ctx, 238, 245, 2.5, 4, '#fef08a');
  drawLayeredHalo(ctx, 239, 246, 10, '253, 224, 71', skyMode === 'night' ? 0.34 : 0.18, 2);

  if (hovered) {
    drawLayeredHalo(ctx, sx + 44, sy + 28, 46, '251, 146, 60', 0.22, 3);
  }
}

function drawAuroraBellTower(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean,
  bellRingElapsedSec: number | null
) {
  const cx = 454;
  const baseY = 256;
  const isRinging = bellRingElapsedSec !== null && bellRingElapsedSec >= 0 && bellRingElapsedSec < 2.2;

  // Stone alpine plinth base
  drawBevelBox(ctx, cx - 26, baseY - 22, 52, 22, '#64748b', '#94a3b8', '#334155', '#1e293b');
  for (let bx = cx - 22; bx < cx + 22; bx += 11) {
    fillR(ctx, bx, baseY - 19, 9, 6, '#94a3b8');
    fillR(ctx, bx + 2, baseY - 11, 9, 6, '#475569');
  }
  // Arched stone base doorway with warm interior glow
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(cx, baseY - 8, 8, Math.PI, 0);
  ctx.lineTo(cx + 8, baseY);
  ctx.lineTo(cx - 8, baseY);
  ctx.closePath();
  ctx.fill();
  fillR(ctx, cx - 5, baseY - 11, 10, 11, '#78350f');
  fillR(ctx, cx - 2.5, baseY - 9, 5, 4, '#fde047');
  drawLayeredHalo(ctx, cx, baseY - 7, 14, '254, 240, 138', skyMode === 'night' ? 0.3 : 0.16, 3);

  // Carved timber mid-tower shaft (y: 184..234)
  drawBevelBox(ctx, cx - 19, baseY - 72, 38, 52, '#7c4a26', '#ad6f3e', '#4f2c14', '#24140a');
  // Decorative alpine cross-bracing beams
  fillR(ctx, cx - 16, baseY - 70, 3, 48, '#542f16');
  fillR(ctx, cx + 13, baseY - 70, 3, 48, '#542f16');
  // Warm golden diamond window in mid-shaft
  drawBevelBox(ctx, cx - 5, baseY - 56, 10, 16, '#fef08a', '#ffffff', '#f59e0b', '#291508');
  fillR(ctx, cx - 0.5, baseY - 55, 1, 14, '#78350f');
  fillR(ctx, cx - 4, baseY - 48, 8, 1, '#78350f');
  if (skyMode !== 'day') {
    drawLayeredHalo(ctx, cx, baseY - 48, 18, '254, 240, 138', 0.28, 3);
  }

  // Open timber belfry chamber (y: 150..184)
  drawBevelBox(ctx, cx - 21, baseY - 75, 42, 5, '#5c3318', '#9a5b2d', '#3b1e0c', '#1c0f08');
  // Belfry dark backdrop & 4 carved timber corner posts
  fillR(ctx, cx - 16, baseY - 106, 32, 32, '#141e33');
  fillR(ctx, cx - 18, baseY - 108, 4, 34, '#6b3e1d');
  fillR(ctx, cx + 14, baseY - 108, 4, 34, '#6b3e1d');
  // Warm belfry backlight
  drawLayeredHalo(
    ctx,
    cx,
    baseY - 90,
    isRinging ? 26 : 16,
    '253, 224, 71',
    isRinging ? 0.45 : skyMode === 'night' ? 0.28 : 0.16,
    3
  );

  // Swinging gleaming brass alpine bell!
  const swingAmp = isRinging
    ? Math.max(0.6, 5.2 * (1 - (bellRingElapsedSec ?? 0) / 2.2))
    : 0.55;
  const swingFreq = isRinging ? 15.5 : 1.9;
  const swing = Math.sin(t * swingFreq) * swingAmp;
  const bellX = Math.round(cx + swing);
  const bellY = baseY - 98;
  // Bell beam & yoke
  fillR(ctx, cx - 14, baseY - 105, 28, 3, '#451a03');
  fillR(ctx, cx - 1.5, baseY - 103, 3, 6, '#334155');
  // Bell body
  fillR(ctx, bellX - 6, bellY, 12, 11, '#451a03');
  fillR(ctx, bellX - 8, bellY + 9, 16, 4, '#451a03');
  fillR(ctx, bellX - 5, bellY + 1, 10, 9, '#f59e0b');
  fillR(ctx, bellX - 7, bellY + 9, 14, 3, '#fbbf24');
  fillR(ctx, bellX - 3, bellY + 2, 3, 8, '#fef08a'); // gleaming highlight
  fillR(ctx, bellX - 1.5 + Math.round(swing * 0.5), bellY + 12, 3, 3, '#78350f'); // clapper

  // Tall steep alpine bell-tower spire roof with snow blanket (y: 112..150)
  ctx.fillStyle = '#141e33';
  ctx.beginPath();
  ctx.moveTo(cx - 27, baseY - 104);
  ctx.lineTo(cx, baseY - 144);
  ctx.lineTo(cx + 27, baseY - 104);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#1e3a5f';
  ctx.beginPath();
  ctx.moveTo(cx - 24, baseY - 105);
  ctx.lineTo(cx, baseY - 140);
  ctx.lineTo(cx + 24, baseY - 105);
  ctx.closePath();
  ctx.fill();
  // Heavy snow cap on spire
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(cx - 27, baseY - 105);
  ctx.lineTo(cx, baseY - 145);
  ctx.lineTo(cx + 27, baseY - 105);
  ctx.lineTo(cx + 19, baseY - 104);
  ctx.lineTo(cx, baseY - 134);
  ctx.lineTo(cx - 19, baseY - 104);
  ctx.closePath();
  ctx.fill();
  // Golden snowflake finial atop the spire
  fillR(ctx, cx - 1, baseY - 153, 2, 9, '#f59e0b');
  fillR(ctx, cx - 3.5, baseY - 150, 7, 1.5, '#fef08a');
  fillR(ctx, cx - 2, baseY - 152, 4, 4, '#fde047');

  // Snow puffs tumbling down from the bell tower eaves when rung!
  if (isRinging && bellRingElapsedSec !== null) {
    const p = Math.min(1, bellRingElapsedSec / 1.45);
    for (let i = 0; i < 16; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const spread = 8 + hash2d(i, 401) * 22;
      const delay = hash2d(i, 409) * 0.28;
      const lp = Math.max(0, Math.min(1, (p - delay) / (1 - delay)));
      if (lp <= 0) continue;
      const px = cx + side * (spread + lp * 10) + Math.sin(lp * 8 + i) * 3;
      const py = baseY - 104 + lp * lp * 96;
      const sz = (1 - lp * 0.4) * (i % 3 === 0 ? 3.5 : 2.5);
      ctx.fillStyle = `rgba(248, 250, 252, ${(0.92 * (1 - lp)).toFixed(2)})`;
      ctx.fillRect(Math.round(px), Math.round(py), Math.ceil(sz), Math.ceil(sz));
    }
  }

  if (hovered) {
    drawLayeredHalo(ctx, cx, baseY - 76, 42, '253, 224, 71', 0.22, 3);
  }
}

function drawSnowstormManorGate(
  ctx: CanvasRenderingContext2D,
  t: number,
  skyMode: SkyMode,
  hovered: boolean
) {
  const mx = 568;
  const baseY = 258;

  // Rocky snowbound cliff pedestal behind the manor
  ctx.fillStyle = skyMode === 'night' ? '#2c3d59' : '#536782';
  ctx.beginPath();
  ctx.moveTo(506, baseY);
  ctx.lineTo(520, 212);
  ctx.lineTo(632, 206);
  ctx.lineTo(640, baseY);
  ctx.closePath();
  ctx.fill();
  // Snow ledges on cliff
  fillR(ctx, 514, 212, 122, 6, skyMode === 'night' ? '#b8d4ec' : '#f1f5f9');

  // Imposing twin granite manor turrets & central gothic archway (x: 520..616, y: 112..254)
  const stoneMain = skyMode === 'night' ? '#3b4a66' : '#586985';
  const stoneHi = skyMode === 'night' ? '#627699' : '#8da0bd';
  const stoneDark = skyMode === 'night' ? '#1e283b' : '#323f54';

  // Left & Right pointed turret towers
  for (const tx of [mx - 36, mx + 20]) {
    drawBevelBox(ctx, tx, 146, 18, 104, stoneMain, stoneHi, stoneDark, '#0f172a');
    // Battlement crenels
    fillR(ctx, tx - 2, 142, 22, 5, stoneDark);
    for (let c = 0; c < 3; c++) {
      fillR(ctx, tx - 1 + c * 8, 138, 5, 5, stoneHi);
    }
    // Tall steep slate-indigo spire capped with snow
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(tx - 3, 140);
    ctx.lineTo(tx + 9, 108);
    ctx.lineTo(tx + 21, 140);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#312e81';
    ctx.beginPath();
    ctx.moveTo(tx - 1, 139);
    ctx.lineTo(tx + 9, 111);
    ctx.lineTo(tx + 19, 139);
    ctx.closePath();
    ctx.fill();
    // Snow streak on left slope of spire
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.moveTo(tx - 2, 138);
    ctx.lineTo(tx + 9, 109);
    ctx.lineTo(tx + 11, 114);
    ctx.lineTo(tx + 4, 138);
    ctx.closePath();
    ctx.fill();

    // Glowing gothic lancet window
    drawBevelBox(ctx, tx + 6, 162, 6, 14, '#fef08a', '#ffffff', '#f59e0b', '#0f172a');
    drawLayeredHalo(ctx, tx + 9, 169, 12, '251, 191, 36', skyMode === 'night' ? 0.28 : 0.14, 2);
  }

  // Central stone gatehouse facade
  drawBevelBox(ctx, mx - 20, 162, 42, 88, stoneMain, stoneHi, stoneDark, '#0f172a');
  // Stone brick mortar detail
  for (let by = 170; by < 246; by += 8) {
    fillR(ctx, mx - 18, by, 38, 1, stoneDark);
  }
  // Ornate gothic rose/stained-glass window above archway
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(mx + 1, 182, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#a855f7';
  ctx.beginPath();
  ctx.arc(mx + 1, 182, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(mx + 1, 182, 4, 0, Math.PI * 2);
  ctx.fill();
  drawLayeredHalo(ctx, mx + 1, 182, 16, '192, 132, 252', skyMode === 'night' ? 0.34 : 0.18, 3);

  // Heavy arched wrought-iron manor gates
  ctx.fillStyle = '#090d1a';
  ctx.beginPath();
  ctx.arc(mx + 1, 224, 15, Math.PI, 0);
  ctx.lineTo(mx + 16, 250);
  ctx.lineTo(mx - 14, 250);
  ctx.closePath();
  ctx.fill();
  // Warm enigmatic inner vestibule glow behind wrought-iron bars
  drawLayeredHalo(ctx, mx + 1, 232, 16, '251, 146, 60', 0.26 + 0.08 * Math.sin(t * 4.2), 3);
  for (let gx = mx - 10; gx <= mx + 12; gx += 4.5) {
    fillR(ctx, gx, 212, 1.3, 38, '#334155');
  }
  fillR(ctx, mx - 13, 228, 28, 1.5, '#475569');
  fillR(ctx, mx - 13, 240, 28, 1.5, '#475569');
  // Snow-dusted stone steps descending from the archway
  drawBevelBox(ctx, mx - 20, 248, 42, 6, '#94a3b8', '#e2e8f0', '#475569', '#1e293b');
  drawBevelBox(ctx, mx - 24, 253, 50, 6, '#cbd5e1', '#f8fafc', '#64748b', '#1e293b');

  // Flickering twin storm torches flanking the manor gate!
  for (let side = 0; side < 2; side++) {
    const fx = side === 0 ? mx - 24 : mx + 26;
    const fy = 228;
    const flicker = Math.sin(t * 14 + side * 2.4) * 1.4;
    // Iron sconce bracket & torch handle
    fillR(ctx, fx - 1.5, fy, 3, 12, '#1e293b');
    fillR(ctx, fx - 3, fy - 2, 6, 3, '#475569');
    // Flickering multi-tone flame
    drawLayeredHalo(
      ctx,
      fx,
      fy - 6,
      (skyMode === 'night' ? 20 : 13) + flicker,
      '251, 146, 60',
      skyMode === 'night' ? 0.44 : 0.26,
      3
    );
    fillR(ctx, fx - 2.5, fy - 7, 5, 5, '#ea580c');
    fillR(ctx, fx - 1.8 + flicker * 0.3, fy - 10, 3.6, 5, '#f59e0b');
    fillR(ctx, fx - 1 + flicker * 0.4, fy - 11, 2, 4, '#fef08a');
  }

  // Swirling horizontal snow wisps sweeping dramatically across the manor ridge!
  for (let w = 0; w < 6; w++) {
    const p = (t * (0.48 + (w % 3) * 0.14) + w * 0.19) % 1;
    const wx = 504 + p * 134;
    const wy = 136 + w * 18 + Math.sin(p * Math.PI * 2 + w) * 6;
    const env = Math.sin(p * Math.PI);
    fillR(ctx, wx, wy, 14 + (w % 3) * 6, 1.5, `rgba(241, 245, 249, ${(0.45 * env).toFixed(2)})`);
  }

  if (hovered) {
    drawLayeredHalo(ctx, 569, 184, 54, '192, 132, 252', 0.24, 3);
  }
}

// ============================================================================
// 6. Strictly Exclusive Alpine Snow Town NPCs (NEVER in Dongdong or Seaside!)
//    1) 雪狐店主「霜糖」 (🦊 Snow-white fox in berry-red knit sweater & cream scarf)
//    2) 北极熊守望「冰岩」 (🐻‍❄️ Broad white polar bear in navy fur coat & brass lantern)
//    3) 企鹅滑冰教练「圆滚滚」 (🐧 Chubby emperor penguin in striped beanie & whistle)
// ============================================================================

/** NPC #1: 雪狐店主「霜糖」 (🦊) — inside Hot Cocoa Timber Stall */
function drawNPC_FrostFox(ctx: CanvasRenderingContext2D, cx: number, cy: number, t: number) {
  const bob = Math.sin(t * 2.8) * 0.6;
  const wave = Math.sin(t * 4.8) * 1.8;
  const rx = Math.round(cx);
  const ry = Math.round(cy + bob);

  // Fluffy snow-white fox tail peeking behind shoulder
  fillR(ctx, rx - 11, ry - 11, 6, 7, '#cbd5e1');
  fillR(ctx, rx - 10, ry - 12, 5, 6, '#ffffff');

  // Berry-red knit sweater torso + cable knit pixel details
  drawBevelBox(ctx, rx - 6, ry - 8, 12, 8, '#be123c', '#f43f5e', '#881337', '#2b0d14');
  fillR(ctx, rx - 3, ry - 6, 1.5, 4, '#fda4af');
  fillR(ctx, rx + 1.5, ry - 6, 1.5, 4, '#fda4af');

  // Cream cozy wrapped scarf around neck with dangling tail
  fillR(ctx, rx - 6, ry - 10, 12, 3, '#fff7ed');
  fillR(ctx, rx - 5, ry - 9, 10, 1.5, '#fde68a');
  fillR(ctx, rx + 2.5, ry - 8, 2.5, 5, '#fff7ed');

  // Snowy white fox head with frost-tipped pointed ears
  drawBevelBox(ctx, rx - 6.5, ry - 20, 13, 10.5, '#f8fafc', '#ffffff', '#cbd5e1', '#334155');
  // Pointed tall snow-fox ears with soft pink inner ear
  fillR(ctx, rx - 6.5, ry - 25, 4, 6, '#cbd5e1');
  fillR(ctx, rx - 5.5, ry - 24, 2.5, 5, '#ffffff');
  fillR(ctx, rx - 5, ry - 23, 1.5, 3, '#fbcfe8');
  fillR(ctx, rx + 2.5, ry - 25, 4, 6, '#cbd5e1');
  fillR(ctx, rx + 3, ry - 24, 2.5, 5, '#ffffff');
  fillR(ctx, rx + 3.5, ry - 23, 1.5, 3, '#fbcfe8');

  // Warm smiling fox eyes, rosy cheeks & tiny dark nose
  fillR(ctx, rx - 4, ry - 15.5, 1.8, 1.8, '#1e293b');
  fillR(ctx, rx + 2.2, ry - 15.5, 1.8, 1.8, '#1e293b');
  fillR(ctx, rx - 5.2, ry - 13.5, 2, 1.2, '#fda4af');
  fillR(ctx, rx + 3.2, ry - 13.5, 2, 1.2, '#fda4af');
  fillR(ctx, rx - 1, ry - 13.5, 2, 1.4, '#334155');

  // Cheerful waving paw offering warm cocoa
  fillR(ctx, rx + 5.5, ry - 8 + wave * 0.5, 3, 2.5, '#ffffff');
}

/** NPC #2: 北极熊守望「冰岩」 (🐻‍❄️) — guarding Alpine Bell Tower with brass lantern */
export function drawNPC_PolarRanger(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: number,
  skyMode: SkyMode
) {
  const bob = Math.sin(t * 2.1) * 0.5;
  const rx = Math.round(x);
  const ry = Math.round(y + bob);

  // Soft snow shadow
  ctx.fillStyle = 'rgba(15, 29, 54, 0.28)';
  ctx.beginPath();
  ctx.ellipse(x, y + 1, 11, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Sturdy winter ranger boots
  fillR(ctx, rx - 5.5, ry - 4.5, 4, 5, '#291508');
  fillR(ctx, rx + 1.5, ry - 4.5, 4, 5, '#291508');
  fillR(ctx, rx - 5, ry - 4, 3, 1.5, '#78350f');
  fillR(ctx, rx + 2, ry - 4, 3, 1.5, '#78350f');

  // Broad navy fur-trimmed alpine ranger coat with gold buttons & leather belt
  drawBevelBox(ctx, rx - 8.5, ry - 20, 17, 16, '#1e3a5f', '#3b6ca8', '#0f1f38', '#090f1d');
  // Fluffy white fur trim along hem & collar
  fillR(ctx, rx - 8, ry - 6, 16, 2.5, '#f1f5f9');
  fillR(ctx, rx - 7.5, ry - 20, 15, 3, '#ffffff');
  // Leather belt & golden buckle + buttons
  fillR(ctx, rx - 8, ry - 11, 16, 2, '#5c3318');
  fillR(ctx, rx - 1.5, ry - 11.5, 3, 3, '#fbbf24');
  fillR(ctx, rx - 1, ry - 16, 2, 1.5, '#fde047');
  fillR(ctx, rx - 1, ry - 13.5, 2, 1.5, '#fde047');

  // Broad friendly snowy-white polar bear head & round ears
  drawBevelBox(ctx, rx - 7.5, ry - 32, 15, 12.5, '#f8fafc', '#ffffff', '#cbd5e1', '#1e293b');
  fillR(ctx, rx - 8.5, ry - 33.5, 4, 4, '#cbd5e1');
  fillR(ctx, rx - 7.5, ry - 32.5, 2.5, 2.5, '#ffffff');
  fillR(ctx, rx + 4.5, ry - 33.5, 4, 4, '#cbd5e1');
  fillR(ctx, rx + 5, ry - 32.5, 2.5, 2.5, '#ffffff');
  // Gentle eyes & stout bear snout
  fillR(ctx, rx - 4, ry - 27.5, 1.8, 1.8, '#0f172a');
  fillR(ctx, rx + 2.2, ry - 27.5, 1.8, 1.8, '#0f172a');
  fillR(ctx, rx - 3, ry - 25.5, 6, 4, '#e2e8f0');
  fillR(ctx, rx - 1.5, ry - 25, 3, 2, '#1e293b');

  // Outstretched arm holding a swaying warm brass lantern!
  const lanternSway = Math.sin(t * 2.4) * 1.1;
  fillR(ctx, rx + 7.5, ry - 17, 5, 3, '#1e3a5f');
  fillR(ctx, rx + 11.5, ry - 17, 2.5, 2.5, '#ffffff');
  const lx = rx + 13 + lanternSway;
  const ly = ry - 14;
  fillR(ctx, rx + 12.5, ry - 15, 1, 3, '#78350f');
  drawBevelBox(ctx, lx - 2.5, ly, 5, 6.5, '#fde047', '#ffffff', '#d97706', '#291508');
  drawLayeredHalo(
    ctx,
    lx,
    ly + 3,
    skyMode === 'night' ? 22 : 14,
    '253, 224, 71',
    skyMode === 'night' ? 0.42 : 0.22,
    4
  );
}

/** NPC #3: 企鹅滑冰教练「圆滚滚」 (🐧) — gliding beside Starlight Frozen Lake */
export function drawNPC_PenguinCoach(ctx: CanvasRenderingContext2D, baseX: number, baseY: number, t: number) {
  // Smooth cheerful figure-eight skating glide on the Starlight Frozen Lake!
  const gx = baseX + Math.sin(t * 0.95) * 16;
  const gy = baseY + Math.sin(t * 1.9) * 3.5;
  const tilt = Math.cos(t * 0.95);
  const flap = Math.sin(t * 5.6) * 2.2;
  const rx = Math.round(gx);
  const ry = Math.round(gy);

  // Sparkling skate trail behind feet
  const trailDir = tilt >= 0 ? -1 : 1;
  fillR(ctx, rx + trailDir * 8, ry + 1, 5, 1, 'rgba(255,255,255,0.65)');
  fillR(ctx, rx + trailDir * 14, ry + 1.5, 3, 1, 'rgba(167,243,208,0.55)');

  // Ice shadow
  ctx.fillStyle = 'rgba(12, 34, 62, 0.26)';
  ctx.beginPath();
  ctx.ellipse(gx, gy + 1.5, 8.5, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Orange webbed feet & silver ice-skate blades
  fillR(ctx, rx - 4.5, ry - 2.5, 3.5, 2.5, '#f97316');
  fillR(ctx, rx + 1, ry - 2.5, 3.5, 2.5, '#f97316');
  fillR(ctx, rx - 5, ry, 4.5, 1.2, '#e2e8f0');
  fillR(ctx, rx + 0.5, ry, 4.5, 1.2, '#e2e8f0');

  // Chubby charcoal-navy emperor penguin body & snow-white belly
  drawBevelBox(ctx, rx - 7.5, ry - 17, 15, 15, '#1e293b', '#334155', '#0f172a', '#090d16');
  fillR(ctx, rx - 4.5, ry - 14.5, 9, 11.5, '#ffffff');
  fillR(ctx, rx - 3.5, ry - 14.5, 7, 2.5, '#fef08a'); // warm emperor golden chest tint

  // Flapping flippers!
  fillR(ctx, rx - 10, ry - 13 + flap * 0.4, 3, 6, '#1e293b');
  fillR(ctx, rx + 7, ry - 13 - flap * 0.4, 3, 6, '#1e293b');

  // Head + golden-orange emperor ear patches + cute orange beak
  drawBevelBox(ctx, rx - 6, ry - 25, 12, 9.5, '#1e293b', '#334155', '#0f172a', '#090d16');
  fillR(ctx, rx - 5, ry - 20, 2.2, 3, '#fbbf24'); // golden ear patch
  fillR(ctx, rx + 2.8, ry - 20, 2.2, 3, '#fbbf24');
  // Sparkling eyes & beak
  fillR(ctx, rx - 3.5, ry - 21.5, 1.5, 1.5, '#ffffff');
  fillR(ctx, rx + 2, ry - 21.5, 1.5, 1.5, '#ffffff');
  fillR(ctx, rx - 1.5, ry - 19.5, 3, 2, '#f97316');

  // Striped knit beanie (teal & crimson) with bouncy pom-pom!
  fillR(ctx, rx - 6.5, ry - 28.5, 13, 4.5, '#0d9488');
  fillR(ctx, rx - 6.5, ry - 26.5, 13, 1.5, '#f43f5e');
  fillR(ctx, rx - 5, ry - 30.5, 10, 2.5, '#14b8a6');
  fillR(ctx, rx - 1.5, ry - 33, 3.5, 3, '#fff1f2'); // fluffy pom-pom

  // Silver coach whistle dangling on red lanyard around neck!
  fillR(ctx, rx - 3, ry - 15.5, 6, 1, '#ef4444');
  fillR(ctx, rx - 0.5, ry - 15, 1, 3.5, '#ef4444');
  fillR(ctx, rx - 1.5, ry - 12, 3.5, 2, '#cbd5e1');
  fillR(ctx, rx - 0.5, ry - 12, 1.5, 1, '#ffffff');
}

// ============================================================================
// 7. Y-Sortable Interactive Props (Cocoa Stool, Lakeside Bench, Scarf Snowman)
// ============================================================================

/** Cozy snow-dusted wooden stool beside Shuangtang's Hot Cocoa Stall (x=216, y=268) */
export function drawAuroraCocoaStool(ctx: CanvasRenderingContext2D, highlighted: boolean) {
  const x = 216;
  const y = 268;
  ctx.fillStyle = 'rgba(15, 29, 54, 0.26)';
  ctx.fillRect(x - 7, y + 3, 14, 3);
  // Timber legs
  fillR(ctx, x - 5, y, 2, 5, '#451a03');
  fillR(ctx, x + 3, y, 2, 5, '#451a03');
  fillR(ctx, x - 4, y + 2, 8, 1, '#78350f');
  // Cushioned berry-red wool stool seat
  fillR(ctx, x - 7, y - 3, 14, 4, highlighted ? '#fef08a' : '#291508');
  fillR(ctx, x - 6, y - 2, 12, 2, '#b45309');
  fillR(ctx, x - 5, y - 3, 10, 2, '#fb7185');
  fillR(ctx, x - 4, y - 3, 6, 1, '#ffe4e6');
}

/** Alpine cedar bench overlooking the Starlight Frozen Lake & Aurora (x=318, y=294) */
export function drawAuroraLakesideBench(ctx: CanvasRenderingContext2D, highlighted: boolean) {
  const cx = 318;
  const y = 294;
  ctx.fillStyle = 'rgba(15, 29, 54, 0.26)';
  ctx.fillRect(cx - 21, y + 3, 42, 4);

  // Dark wrought-iron bench legs
  fillR(ctx, cx - 18, y - 8, 3, 13, '#1e293b');
  fillR(ctx, cx + 15, y - 8, 3, 13, '#1e293b');

  // Backrest timber slats (with subtle frosted snow dusting on top edge)
  drawBevelBox(
    ctx,
    cx - 20,
    y - 11,
    40,
    5,
    '#92400e',
    highlighted ? '#fef08a' : '#d97706',
    '#5c2b0a',
    '#24140a'
  );
  fillR(ctx, cx - 19, y - 12, 14, 1.5, '#f8fafc'); // tiny snow dusting on left end
  fillR(ctx, cx + 7, y - 12, 11, 1.5, '#f8fafc');

  // Bench seat plank
  drawBevelBox(
    ctx,
    cx - 21,
    y - 4,
    42,
    5,
    '#b45309',
    highlighted ? '#fef08a' : '#f59e0b',
    '#78350f',
    '#24140a'
  );
}

/** Cute animated pixel snowman with fluttering red scarf (x=254, y=298) */
export function drawAuroraSnowman(
  ctx: CanvasRenderingContext2D,
  t: number,
  highlighted: boolean
) {
  const cx = 254;
  const baseY = 298;
  const wind = Math.sin(t * 5.2) * 2.2;
  const wind2 = Math.sin(t * 5.2 - 0.9) * 2.8;

  // Snow shadow
  ctx.fillStyle = 'rgba(15, 29, 54, 0.25)';
  ctx.beginPath();
  ctx.ellipse(cx, baseY + 1, 11, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Lower snowball body
  ctx.fillStyle = highlighted ? '#f472b6' : '#64748b';
  ctx.beginPath();
  ctx.arc(cx, baseY - 8, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e2f1fc';
  ctx.beginPath();
  ctx.arc(cx, baseY - 8, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx - 2, baseY - 10, 5.5, 0, Math.PI * 2);
  ctx.fill();
  // Coal buttons
  fillR(ctx, cx - 1, baseY - 11, 2, 2, '#1e293b');
  fillR(ctx, cx - 1, baseY - 7, 2, 2, '#1e293b');

  // Twig arms
  fillR(ctx, cx - 13, baseY - 13, 5, 1.5, '#6b3e1d');
  fillR(ctx, cx - 14, baseY - 15, 2, 2, '#6b3e1d');
  fillR(ctx, cx + 8, baseY - 13, 5, 1.5, '#6b3e1d');
  fillR(ctx, cx + 12, baseY - 15, 2, 2, '#6b3e1d');

  // Upper snowball head
  ctx.fillStyle = highlighted ? '#f472b6' : '#64748b';
  ctx.beginPath();
  ctx.arc(cx, baseY - 21, 7.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f1f9ff';
  ctx.beginPath();
  ctx.arc(cx, baseY - 21, 6.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx - 1.5, baseY - 22.5, 4, 0, Math.PI * 2);
  ctx.fill();

  // Coal eyes & bright carrot nose!
  fillR(ctx, cx - 3, baseY - 22.5, 1.6, 1.6, '#0f172a');
  fillR(ctx, cx + 1.5, baseY - 22.5, 1.6, 1.6, '#0f172a');
  fillR(ctx, cx - 0.5, baseY - 20.5, 4.5, 1.8, '#f97316');
  fillR(ctx, cx + 2.5, baseY - 20.3, 2, 1.2, '#fb923c');

  // Cozy knit crimson-red scarf fluttering lively in the northern breeze!
  fillR(ctx, cx - 6.5, baseY - 16, 13, 3, '#dc2626');
  fillR(ctx, cx - 5.5, baseY - 15.5, 11, 1, '#fca5a5');
  // Fluttering scarf tail segments
  fillR(ctx, cx + 5, baseY - 15 + wind * 0.25, 4.5, 2.5, '#dc2626');
  fillR(ctx, cx + 8.5, baseY - 14.5 + wind2 * 0.45, 4.5, 2.2, '#ef4444');
  fillR(ctx, cx + 12.5, baseY - 14.2 + wind2 * 0.65, 2, 2, '#fef08a'); // tassel

  // Tiny cozy winter bucket hat / red earmuffs
  fillR(ctx, cx - 5.5, baseY - 27.5, 11, 2, '#1e293b');
  fillR(ctx, cx - 4, baseY - 31.5, 8, 4.5, '#334155');
  fillR(ctx, cx - 4, baseY - 28.5, 8, 1.3, '#ef4444');
}

// ============================================================================
// 8. Two-Layer Snowfall & Glittering Frost Dust Particles
// ============================================================================

function drawFarSnowLayer(ctx: CanvasRenderingContext2D, t: number) {
  for (let i = 0; i < 38; i++) {
    const seedX = hash2d(i, 501) * AURORA_W;
    const speedY = 12 + hash2d(i, 509) * 10;
    const x = (seedX + t * 5.5 + Math.sin(t * 1.1 + i) * 7) % AURORA_W;
    const y = (hash2d(i, 521) * 260 + t * speedY) % 260;
    fillR(ctx, x, y, 1.2, 1.2, 'rgba(226, 242, 255, 0.55)');
  }
}

export function renderAuroraForegroundParticles(
  ctx: CanvasRenderingContext2D,
  timeMs: number,
  skyMode: SkyMode
) {
  const t = timeMs / 1000;

  // Foreground gentle falling pixel snowflakes
  for (let i = 0; i < 30; i++) {
    const seedX = hash2d(i, 601) * AURORA_W;
    const speedY = 20 + hash2d(i, 607) * 16;
    const x = (seedX + t * 9.5 + Math.sin(t * 1.6 + i * 1.7) * 11 + AURORA_W) % AURORA_W;
    const y = (hash2d(i, 613) * AURORA_H + t * speedY) % AURORA_H;
    const isCrystal = i % 4 === 0;
    const alpha = isCrystal ? 0.88 : 0.72;
    const col = `rgba(255, 255, 255, ${alpha})`;
    if (isCrystal) {
      fillR(ctx, x - 1, y, 3, 1, col);
      fillR(ctx, x, y - 1, 1, 3, col);
    } else {
      fillR(ctx, x, y, 1.8, 1.8, col);
    }
  }

  // Glittering frost dust motes drifting across the plaza & lake
  const moteCount = skyMode === 'night' ? 24 : 16;
  for (let m = 0; m < moteCount; m++) {
    const mx = (hash2d(m, 701) * AURORA_W + Math.sin(t * 0.7 + m * 2.1) * 14 + AURORA_W) % AURORA_W;
    const my = 150 + ((hash2d(m, 709) * 190 - t * 4.5 + 190) % 190);
    const tw = 0.25 + 0.75 * Math.abs(Math.sin(t * 3.4 + m * 2.3));
    const col =
      m % 3 === 0
        ? `rgba(167, 243, 208, ${(tw * 0.78).toFixed(2)})`
        : m % 3 === 1
          ? `rgba(186, 230, 253, ${(tw * 0.82).toFixed(2)})`
          : `rgba(254, 240, 138, ${(tw * 0.72).toFixed(2)})`;
    fillR(ctx, mx, my, 1.5, 1.5, col);
    if (m % 5 === 0 && tw > 0.75) {
      fillR(ctx, mx - 1.5, my, 4, 0.8, col);
      fillR(ctx, mx + 0.3, my - 1.5, 0.8, 4, col);
    }
  }
}

// ============================================================================
// 9. Main Backdrop Scene Renderer (640x360 Logical Canvas)
// ============================================================================

export interface RenderAuroraSceneParams {
  timeMs: number;
  skyMode: SkyMode;
  hoveredId: string | null;
  bellRingElapsedSec: number | null;
}

export function renderAuroraTownScene(
  ctx: CanvasRenderingContext2D,
  params: RenderAuroraSceneParams
): void {
  const { timeMs, skyMode, hoveredId, bellRingElapsedSec } = params;
  const t = timeMs / 1000;

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // 1. Dynamic Alpine Sky & Shimmering Aurora Borealis
  drawAlpineSkyAndAurora(ctx, t, skyMode);

  // 2. Layered Snow-Capped Northern Peaks
  drawLayeredSnowPeaks(ctx, skyMode);

  // 3. Far snowfall layer behind buildings & pines
  drawFarSnowLayer(ctx, t);

  // 4. Snow Ground, Cobblestone Winter Path & Starlight Frozen Lake
  drawSnowTerrainAndFrozenLake(ctx, t, skyMode, hoveredId);

  // 5. Background Frosted Spruce Pines framing the town & swaying in the mountain breeze
  const bgPines: readonly [number, number, number, number][] = [
    [16, 198, 1.05, 0.2],
    [42, 192, 0.88, 1.1],
    [126, 204, 1.18, 2.0],
    [244, 202, 1.12, 3.1],
    [274, 194, 0.86, 4.2],
    [396, 198, 1.08, 5.0],
    [418, 206, 0.92, 5.8],
    [504, 208, 1.14, 6.4],
    [624, 202, 1.02, 7.2],
  ];
  for (const [px, py, sc, sd] of bgPines) {
    drawFrostedSprucePine(ctx, px, py, sc, t, sd, skyMode);
  }

  // 6. Alpine Landmarks & Buildings (Back-to-Front)
  drawAuroraStation(ctx, t, skyMode, hoveredId === 'auroraStation');
  drawCocoaTimberStall(ctx, t, skyMode, hoveredId === 'cocoaStall');
  drawAuroraBellTower(ctx, t, skyMode, hoveredId === 'auroraBell', bellRingElapsedSec);
  drawSnowstormManorGate(ctx, t, skyMode, hoveredId === 'snowstormManor');

  // 7. Cozy Warm Alpine Street Lanterns along the winter snow plaza
  const lampSpots: readonly [number, number][] = [
    [128, 266],
    [276, 294],
    [414, 272],
    [516, 276],
  ];
  for (let i = 0; i < lampSpots.length; i++) {
    const [lx, ly] = lampSpots[i];
    const shimmer = 0.86 + 0.14 * Math.sin(t * 4.8 + i * 1.9);
    fillR(ctx, lx - 1, ly - 20, 2.2, 20, '#1e293b');
    fillR(ctx, lx - 2.5, ly - 2, 5, 2.5, '#0f172a');
    drawBevelBox(
      ctx,
      lx - 3,
      ly - 26,
      6,
      6.5,
      shimmer > 0.94 ? '#fef9c3' : '#fde047',
      '#ffffff',
      '#d97706',
      '#241508'
    );
    fillR(ctx, lx - 3.5, ly - 27.5, 7, 2, '#f8fafc'); // cute little snow cap on lamp
    drawLayeredHalo(
      ctx,
      lx,
      ly - 23,
      (skyMode === 'night' ? 24 : 14) * (0.94 + shimmer * 0.08),
      '253, 224, 71',
      (skyMode === 'night' ? 0.36 : 0.2) * shimmer,
      4
    );
    if (skyMode !== 'day') {
      ctx.fillStyle = `rgba(254, 240, 138, ${((skyMode === 'night' ? 0.14 : 0.08) * shimmer).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(lx, ly + 1, 14, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 8. Foreground edge spruce framing on far bottom corners (adds rich depth without blocking paths)
  drawFrostedSprucePine(ctx, 8, 344, 0.82, t, 8.1, skyMode);
  drawFrostedSprucePine(ctx, 632, 342, 0.86, t, 9.3, skyMode);

  ctx.restore();
}
