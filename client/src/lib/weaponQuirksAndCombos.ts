import { rect } from './pixelRenderer';
import type { FurryWeaponDef, MeleeSlashStyle } from './furryWeapons';
import type { SlashMotif } from './weaponSignatureVfx';
import {
  drawMeacDimensionCut,
  drawMeacTaperedKnifeLight,
  hashWeaponSeed,
  resolveMeacElementTheme,
} from './meacSlashEngine';

// ============================================================================
// Weapon Quirks, Passive Traits & Pixelfx-Style Kinetic Combat Renderers
// Covers ALL 500 weapons with meaningful gameplay quirks:
//   - Umbrella Glide (hold Jump in mid-air to deploy canopy & float gently!)
//   - Baseball Bat / Racket Home-Run Bullet Reflect (bats enemy shots back!)
//   - Enchanted Broom Post-Dash Hover (low-gravity starlight glide after dash!)
//   - Musical Instrument 4-Beat Rhythm Resonance (AoE sonic ring + tempo boost!)
//   - Scissors / Dagger / Claw Swift Step & Guaranteed Backstab Crits!
//   - Fruit / Sweet / Snack Kill Recharge (Soul + HP recovery!)
//   - Heavy Hammer / Greatsword Swing Poise (Golden super-armor silhouette!)
//   - Spellbook / Alchemy Flask Arcane Flow (Passive soul regen + orbiting runes!)
// ============================================================================

export type WeaponQuirkKind =
  | 'umbrellaGlide'
  | 'batReflect'
  | 'broomHover'
  | 'musicRhythm'
  | 'swiftBackstab'
  | 'sweetSnack'
  | 'heavyPoise'
  | 'arcaneFlow'
  | 'boomerangShield'
  | 'grapplingHook'
  | 'skateboardBoost'
  | 'cameraFlash'
  | 'none';

export interface WeaponQuirkInfo {
  kind: WeaponQuirkKind;
  emoji: string;
  label: string;
  desc: string;
}

const QUIRK_META: Record<WeaponQuirkKind, WeaponQuirkInfo> = {
  umbrellaGlide: {
    kind: 'umbrellaGlide',
    emoji: '✦',
    label: '撑伞滑翔',
    desc: '空中长按跳跃键自动撑开像素花伞，轻盈缓降滑翔并强化空中微调！',
  },
  batReflect: {
    kind: 'batReflect',
    emoji: '◆',
    label: '全垒打反弹',
    desc: '近战挥击命中敌方弹幕时直接将其抽打反弹回去，对敌人造成高额反击伤害！',
  },
  broomHover: {
    kind: 'broomHover',
    emoji: '»',
    label: '御帚悬停',
    desc: '移速 +10%，且空中冲刺后短暂御帚低重力滑行并留下星尘尾迹！',
  },
  musicRhythm: {
    kind: 'musicRhythm',
    emoji: '♪',
    label: '节拍共鸣',
    desc: '每攻击 4 拍触发金色音波脉冲环震散弹幕，并获得 2.2 秒移速 +16%！',
  },
  swiftBackstab: {
    kind: 'swiftBackstab',
    emoji: '×',
    label: '疾风背刺',
    desc: '手持移速 +12%，从敌人背后发动攻击必定触发背刺暴击（享暴伤加成）！',
  },
  sweetSnack: {
    kind: 'sweetSnack',
    emoji: '+',
    label: '甜蜜补给',
    desc: '每击败 3 名敌人恢复 +14 灵魂；每累计 10 杀额外恢复 +1 HP 生命！',
  },
  heavyPoise: {
    kind: 'heavyPoise',
    emoji: '◈',
    label: '重武霸体',
    desc: '重击挥舞与下砸瞬间获得金色霸体护身，大幅降低击退并震荡四周！',
  },
  arcaneFlow: {
    kind: 'arcaneFlow',
    emoji: '★',
    label: '魔能涌流',
    desc: '手持时持续缓慢回复灵魂，周身浮现奥术星符！',
  },
  boomerangShield: {
    kind: 'boomerangShield',
    emoji: '◇',
    label: '回旋飞盾',
    desc: '每第 2 次攻击掷出贯穿回旋盾自动折返，沿途消弹并回收充能！',
  },
  grapplingHook: {
    kind: 'grapplingHook',
    emoji: '»',
    label: '疾行钩爪',
    desc: '攻击射出像素锁链钩爪，命中敌人瞬间高速拉拽突袭并触发必暴一击！',
  },
  skateboardBoost: {
    kind: 'skateboardBoost',
    emoji: '»',
    label: '滑板涡轮',
    desc: '奔跑自动踏上霓虹滑板触发 +30% 涡轮加速、翻板高跳与高速豚跳撞击！',
  },
  cameraFlash: {
    kind: 'cameraFlash',
    emoji: '✦',
    label: '定格闪光',
    desc: '每第 3 次攻击释放快门闪光扇面，定身冻结敌人 1.8 秒并附加易伤！',
  },
  none: {
    kind: 'none',
    emoji: '',
    label: '',
    desc: '',
  },
};

const quirkCache = new Map<string, WeaponQuirkInfo>();

export function getWeaponQuirk(w: FurryWeaponDef): WeaponQuirkInfo {
  if (!w || typeof w !== 'object') return QUIRK_META.none;
  const cacheKey = typeof w.id === 'string' && w.id.length > 0 ? w.id : '';
  if (cacheKey) {
    const cached = quirkCache.get(cacheKey);
    if (cached) return cached;
  }

  const safeId = typeof w.id === 'string' ? w.id : '';
  const safeName = typeof w.name === 'string' ? w.name : '';
  const safeEnName = typeof w.enName === 'string' ? w.enName : '';
  const splitId = safeId.replace(/([a-z0-9])([A-Z])/g, '$1 $2');
  const key = `${splitId} ${safeName} ${safeEnName}`.toLowerCase();
  const shape = w.weaponShape;
  let kind: WeaponQuirkKind = 'none';

  if (
    key.includes('camera') ||
    key.includes('polaroid') ||
    key.includes('projector') ||
    /flash\s*light/.test(key) ||
    key.includes('相机') ||
    key.includes('拍立得') ||
    key.includes('闪光灯') ||
    key.includes('投影仪') ||
    key.includes('手电筒')
  ) {
    kind = 'cameraFlash';
  } else if (
    /skate\s*board/.test(key) ||
    key.includes('skate') ||
    key.includes('roller') ||
    key.includes('scooter') ||
    /hover\s*board/.test(key) ||
    key.includes('滑板') ||
    key.includes('轮滑') ||
    key.includes('旱冰')
  ) {
    kind = 'skateboardBoost';
  } else if (
    key.includes('grapple') ||
    /\bhook\b/.test(key) ||
    key.includes('anchor') ||
    key.includes('钩爪') ||
    key.includes('抓钩') ||
    key.includes('铁锚') ||
    key.includes('锁链')
  ) {
    kind = 'grapplingHook';
  } else if (
    shape === 'pan' ||
    key.includes('shield') ||
    key.includes('aegis') ||
    key.includes('frisbee') ||
    key.includes('回旋盾') ||
    key.includes('神盾') ||
    key.includes('圆盾') ||
    key.includes('盾') ||
    key.includes('飞盘') ||
    key.includes('平底锅') ||
    key.includes('锅盖')
  ) {
    kind = 'boomerangShield';
  } else if (
    shape === 'umbrella' ||
    key.includes('umbrella') ||
    key.includes('parasol') ||
    key.includes('伞')
  ) {
    kind = 'umbrellaGlide';
  } else if (
    (w.attackStyle === 'melee' || w.behavior === 'summonWhip') &&
    (shape === 'bat' ||
      shape === 'racket' ||
      key.includes('baseball') ||
      key.includes('racket') ||
      key.includes('tennis') ||
      /ping[\s-]*pong/.test(key) ||
      key.includes('badminton') ||
      /\bgolf\b/.test(key) ||
      key.includes('hockey') ||
      key.includes('棒球') ||
      key.includes('球拍') ||
      key.includes('球棍') ||
      key.includes('网球') ||
      key.includes('乒乓') ||
      key.includes('羽毛球') ||
      key.includes('高尔夫'))
  ) {
    kind = 'batReflect';
  } else if (
    shape === 'broom' ||
    key.includes('broom') ||
    /\bmop\b/.test(key) ||
    key.includes('扫把') ||
    key.includes('扫帚') ||
    key.includes('拖把')
  ) {
    kind = 'broomHover';
  } else if (
    shape === 'guitar' ||
    shape === 'megaphone' ||
    shape === 'whistle' ||
    shape === 'trumpet' ||
    key.includes('trumpet') ||
    /\bhorn\b/.test(key) ||
    key.includes('flute') ||
    key.includes('violin') ||
    key.includes('piano') ||
    /\bdrum\b/.test(key) ||
    key.includes('ukulele') ||
    /\bsax/.test(key) ||
    key.includes('喇叭') ||
    key.includes('吉他') ||
    key.includes('哨') ||
    key.includes('小提琴') ||
    key.includes('长笛') ||
    key.includes('音叉') ||
    key.includes('鼓')
  ) {
    kind = 'musicRhythm';
  } else if (
    shape === 'scissors' ||
    shape === 'dagger' ||
    key.includes('dagger') ||
    key.includes('scissor') ||
    key.includes('kunai') ||
    key.includes('剪刀') ||
    key.includes('匕首') ||
    key.includes('苦无') ||
    key.includes('利爪')
  ) {
    kind = 'swiftBackstab';
  } else if (
    shape === 'fruit' ||
    key.includes('fruit') ||
    key.includes('berry') ||
    /\bapple\b|pineapple/.test(key) ||
    key.includes('banana') ||
    key.includes('melon') ||
    key.includes('peach') ||
    key.includes('lemon') ||
    key.includes('orange') ||
    key.includes('grape') ||
    key.includes('donut') ||
    key.includes('candy') ||
    key.includes('lollipop') ||
    /\bcake\b/.test(key) ||
    /\bmilk\b/.test(key) ||
    key.includes('boba') ||
    /\btea(?:pot)?\b/.test(key) ||
    key.includes('果') ||
    key.includes('瓜') ||
    key.includes('莓') ||
    key.includes('桃') ||
    key.includes('柠') ||
    key.includes('糖') ||
    key.includes('甜甜圈') ||
    key.includes('蛋糕') ||
    key.includes('奶茶')
  ) {
    kind = 'sweetSnack';
  } else if (
    w.attackStyle === 'melee' &&
    (shape === 'axe' ||
      shape === 'greatsword' ||
      w.behavior === 'meleeSlam' ||
      key.includes('hammer') ||
      key.includes('mallet') ||
      key.includes('锤') ||
      key.includes('重斧') ||
      key.includes('巨剑'))
  ) {
    kind = 'heavyPoise';
  } else if (
    shape === 'book' ||
    shape === 'flask' ||
    key.includes('tome') ||
    key.includes('grimoire') ||
    key.includes('秘典') ||
    key.includes('魔典') ||
    key.includes('烧瓶') ||
    key.includes('课本') ||
    key.includes('词典')
  ) {
    kind = 'arcaneFlow';
  }

  const info = QUIRK_META[kind];
  if (cacheKey) {
    quirkCache.set(cacheKey, info);
  }
  return info;
}

/**
 * Maps every melee weapon into one of 9 distinct, high-impact kinetic movesets:
 * sword (Left->Right->Thrust), dagger, katana, greatsword, axe,
 * spear (Dragon Thrusts), scythe (Lunar Hook Reap), hammer (Home-Run Crater Slam), fan (Lotus Wind Bloom).
 */
export function resolveMeleeSlashStyle(w: FurryWeaponDef): MeleeSlashStyle {
  if (!w || typeof w !== 'object') return 'sword';
  const safeId = typeof w.id === 'string' ? w.id : '';
  const safeName = typeof w.name === 'string' ? w.name : '';
  const safeEnName = typeof w.enName === 'string' ? w.enName : '';
  const key = `${safeId} ${safeName} ${safeEnName}`.toLowerCase();
  const shape = w.weaponShape;

  if (
    key.includes('scythe') ||
    key.includes('sickle') ||
    key.includes('reaper') ||
    key.includes('grapple') ||
    key.includes('hook') ||
    key.includes('anchor') ||
    key.includes('镰') ||
    key.includes('钩') ||
    key.includes('锚')
  ) {
    return 'scythe';
  }
  if (
    key.includes('spear') ||
    key.includes('lance') ||
    key.includes('trident') ||
    key.includes('halberd') ||
    key.includes('pike') ||
    key.includes('mop') ||
    key.includes('broom') ||
    key.includes('长矛') ||
    key.includes('长枪') ||
    key.includes('三叉戟') ||
    key.includes('戟') ||
    key.includes('标枪') ||
    key.includes('扫把') ||
    key.includes('拖把') ||
    shape === 'ruler' ||
    shape === 'pencil'
  ) {
    return 'spear';
  }
  if (
    shape === 'bat' ||
    shape === 'pan' ||
    shape === 'guitar' ||
    shape === 'megaphone' ||
    w.behavior === 'meleeSlam' ||
    key.includes('hammer') ||
    key.includes('mallet') ||
    key.includes('club') ||
    key.includes('baseball') ||
    key.includes('skate') ||
    key.includes('shield') ||
    key.includes('锤') ||
    key.includes('棒球') ||
    key.includes('平底锅') ||
    key.includes('滑板') ||
    key.includes('盾')
  ) {
    return 'hammer';
  }
  if (
    shape === 'umbrella' ||
    shape === 'racket' ||
    shape === 'scissors' ||
    shape === 'paintbrush' ||
    shape === 'chalk' ||
    key.includes('fan') ||
    key.includes('feather') ||
    key.includes('扇') ||
    key.includes('伞') ||
    key.includes('拍') ||
    key.includes('剪') ||
    key.includes('画笔')
  ) {
    return 'fan';
  }
  if (
    shape === 'dagger' ||
    shape === 'katana' ||
    shape === 'greatsword' ||
    shape === 'axe' ||
    shape === 'sword'
  ) {
    return shape;
  }
  if (shape === 'fruit' || shape === 'ball' || shape === 'book' || shape === 'flask') {
    return 'hammer';
  }
  return 'sword';
}

// ============================================================================
// 1. Crisp Pixel-Art Deployed Gliding Umbrella Canopy (Over Player Head!)
// ============================================================================
export function drawGlidingUmbrella(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  vx: number,
  w: FurryWeaponDef,
  now: number
): void {
  const sway = Math.max(-0.22, Math.min(0.22, vx * 0.045)) + Math.sin(now * 0.008) * 0.04;
  const cx = Math.round(px);
  const handY = Math.round(py - 22);
  const colOuter = w.colorOuter || '#f472b6';
  const colCore = w.colorCore || '#fbcfe8';

  ctx.save();
  try {
    ctx.translate(cx, handY);
  ctx.rotate(sway);

  // Umbrella wooden/metallic pole reaching down to character's hand
  rect(ctx, -1, -24, 3, 25, '#0f172a');
  rect(ctx, 0, -23, 1, 23, '#e2e8f0');
  // Ferrule tip at top
  rect(ctx, -1, -28, 3, 5, '#0f172a');
  rect(ctx, 0, -27, 1, 3, '#facc15');

  // Layered pixel-snapped umbrella dome (36px wide, crisp outline + alternating panels!)
  // Outline silhouette
  rect(ctx, -19, -15, 38, 5, '#0f172a');
  rect(ctx, -17, -19, 34, 5, '#0f172a');
  rect(ctx, -13, -22, 26, 4, '#0f172a');
  rect(ctx, -8, -24, 16, 3, '#0f172a');

  // Main canopy fill
  rect(ctx, -18, -14, 36, 3, colOuter);
  rect(ctx, -16, -18, 32, 4, colOuter);
  rect(ctx, -12, -21, 24, 3, colOuter);
  rect(ctx, -7, -23, 14, 2, colCore);

  // Alternating bright stripes (Kirby / Terraria parasol charm!)
  rect(ctx, -11, -18, 6, 7, colCore);
  rect(ctx, 5, -18, 6, 7, colCore);
  rect(ctx, -3, -21, 6, 10, '#ffffff');

  // Scalloped ruffled edge + dark rib seams
  for (let i = -16; i <= 14; i += 6) {
    rect(ctx, i, -11, 4, 2, '#ffffff');
    rect(ctx, i + 4, -18, 1, 7, '#0f172a');
  }

  // Gentle updraft air-cushion lines beneath the canopy (pixelfx style!)
  const drift = Math.floor(now / 70) % 4;
  ctx.globalAlpha = 0.65;
  rect(ctx, -14, -7 + drift, 5, 1, '#e0f2fe');
  rect(ctx, 9, -5 + ((drift + 2) % 4), 5, 1, '#e0f2fe');
  rect(ctx, -3, -8 + ((drift + 1) % 4), 6, 1, '#ffffff');
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// 2. Pixelfx-Inspired Passive Quirk Aura Overlays (Poise / Rhythm / Arcane / Broom)
// ============================================================================
export function drawWeaponQuirkAura(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  quirk: WeaponQuirkKind,
  opts: {
    poiseActive: boolean;
    musicBoostMs: number;
    broomHoverMs: number;
    colorOuter: string;
    colorCore: string;
  },
  now: number
): void {
  const cx = Math.round(px);
  const cy = Math.round(py - 18);

  if (opts.poiseActive && quirk === 'heavyPoise') {
    // Crisp golden pixel super-armor brackets around player during heavy swings!
    const pulse = Math.floor(now / 55) % 2 === 0;
    const col = pulse ? '#fef08a' : '#f59e0b';
    rect(ctx, cx - 15, cy - 16, 2, 32, col);
    rect(ctx, cx + 13, cy - 16, 2, 32, col);
    rect(ctx, cx - 13, cy - 18, 6, 2, '#ffffff');
    rect(ctx, cx + 7, cy - 18, 6, 2, '#ffffff');
  }

  if (opts.musicBoostMs > 0) {
    // Orbiting pixel eighth-notes ♪ during tempo boost!
    for (let i = 0; i < 2; i++) {
      const a = now * 0.007 + i * Math.PI;
      const nx = Math.round(cx + Math.cos(a) * 18);
      const ny = Math.round(cy - 4 + Math.sin(a * 1.4) * 9);
      const nc = i === 0 ? '#fde047' : '#f472b6';
      rect(ctx, nx - 1, ny, 3, 2, nc);
      rect(ctx, nx + 1, ny - 5, 1, 6, nc);
      rect(ctx, nx + 2, ny - 5, 2, 2, '#ffffff');
    }
  }

  if (opts.broomHoverMs > 0 && quirk === 'broomHover') {
    // Sparkling horizontal broomstick starlight cushion under feet!
    const flicker = Math.floor(now / 50) % 3;
    rect(ctx, cx - 14, Math.round(py - 2), 28, 2, opts.colorOuter);
    rect(ctx, cx - 8 + flicker * 3, Math.round(py - 1), 6, 1, '#ffffff');
  }

  if (quirk === 'arcaneFlow') {
    // Subtle orbiting 2px arcane rune specks
    const a = now * 0.0042;
    const rx = Math.round(cx + Math.cos(a) * 16);
    const ry = Math.round(cy + Math.sin(a * 2) * 8);
    rect(ctx, rx - 1, ry - 1, 3, 3, opts.colorCore);
    rect(ctx, rx, ry, 1, 1, '#ffffff');
  }
}

// ============================================================================
// 3. Pixelfx-Style Fluid 3-Hit Sword Choreography Renderer
//    Hit 0: Left-to-Right Sweeping Crescent (progressive pixel-snapped smear)
//    Hit 1: Right-to-Left Reverse Backhand Crescent (seamless X-flow!)
//    Hit 2: Forward Piercing Lunge Thrust (tapered lance cone + 3 sonic rings!)
// ============================================================================
export function drawPixelfxSwordCombo(
  ctx: CanvasRenderingContext2D,
  se: {
    x: number;
    y: number;
    angle: number;
    radius: number;
    life: number;
    maxLife: number;
    comboStep?: number;
    colorCore: string;
    colorOuter: string;
    rainbow?: boolean;
    weaponId?: string;
    weaponName?: string;
    slashMotif?: SlashMotif;
  },
  colOuter: string,
  colCore: string,
  now: number
): void {
  if (
    !Number.isFinite(se.x) ||
    !Number.isFinite(se.y) ||
    !Number.isFinite(se.angle) ||
    !Number.isFinite(se.maxLife) ||
    se.maxLife <= 0 ||
    !Number.isFinite(se.life)
  ) {
    return;
  }
  const safeNow = Number.isFinite(now) ? Math.max(0, now) : 0;
  const safeRadius = Number.isFinite(se.radius) && se.radius > 0 ? se.radius : 42;
  const t = Math.max(0, Math.min(1, se.life / se.maxLife));
  const progress = 1 - t;
  const step = se.comboStep ?? 0;
  const r = Math.max(32, safeRadius * 0.88);
  const thickBoost = Math.min(2.0, Math.max(1, r / 66));
  const theme = resolveMeacElementTheme({
    weaponId: se.weaponId,
    weaponName: se.weaponName,
    slashMotif: se.slashMotif,
    colorOuter: se.colorOuter,
    colorCore: se.colorCore,
    rainbow: se.rainbow,
  });
  const seed = hashWeaponSeed(se.weaponId || se.colorOuter || 'sword');

  ctx.save();
  try {
    ctx.translate(Math.round(se.x), Math.round(se.y));
  ctx.rotate(se.angle);

  // ---- HIT 3 (step === 2): FORWARD PIERCING LUNGE THRUST! ----
  if (step === 2) {
    const ext = 0.45 + Math.min(1, progress * 2.1) * 0.65;
    const len = Math.max(58, r * 1.62) * ext;
    const halfBase = (13 + (1 - t) * 4) * thickBoost * t;

    // 1) Color-buffer outer dark ink silhouette for crisp pixel readability
    ctx.globalAlpha = Math.min(0.85, t * 1.1);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(4, -halfBase - 2);
    ctx.lineTo(len + 6, 0);
    ctx.lineTo(4, halfBase + 2);
    ctx.lineTo(14, 0);
    ctx.closePath();
    ctx.fill();

    // 2) Vibrant midtone thrust cone
    ctx.globalAlpha = Math.min(0.95, t * 1.25);
    ctx.fillStyle = colOuter;
    ctx.beginPath();
    ctx.moveTo(6, -halfBase);
    ctx.lineTo(len + 3, 0);
    ctx.lineTo(6, halfBase);
    ctx.lineTo(18, 0);
    ctx.closePath();
    ctx.fill();

    // 3) Bright inner spear core
    ctx.fillStyle = colCore;
    ctx.beginPath();
    ctx.moveTo(10, -halfBase * 0.55);
    ctx.lineTo(len + 1, 0);
    ctx.lineTo(10, halfBase * 0.55);
    ctx.lineTo(22, 0);
    ctx.closePath();
    ctx.fill();

    // 4) Additive-feel pure white-hot central needle beam!
    ctx.globalAlpha = Math.min(1, t * 1.5);
    ctx.fillStyle = '#ffffff';
    const needleH = Math.max(2, Math.round(4 * thickBoost * t));
    ctx.fillRect(10, -Math.floor(needleH / 2), Math.round(len - 8), needleH);

    // 5) Three expanding angled sonic-boom rings sliding down the thrust!
    const ringSpecs = [
      { frac: 0.24, ry: 12 + progress * 14, col: colOuter },
      { frac: 0.54, ry: 16 + progress * 18, col: colCore },
      { frac: 0.82, ry: 9 + progress * 10, col: '#ffffff' },
    ];
    for (const rs of ringSpecs) {
      ctx.strokeStyle = rs.col;
      ctx.globalAlpha = Math.min(1, t * 1.15);
      ctx.lineWidth = Math.max(1.5, 2.6 * thickBoost * t);
      ctx.beginPath();
      ctx.ellipse(
        len * rs.frac,
        0,
        Math.max(0.5, 4.5 * thickBoost),
        Math.max(0.5, rs.ry * thickBoost * t),
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }

    // 6) Pixel-snapped trailing speed sparks bursting from the spearhead!
    const sparkSeed = Math.floor(safeNow / 36);
    for (let i = 0; i < 6; i++) {
      const spX = Math.round(len * (0.35 + ((i * 0.13 + progress * 0.5) % 0.65)));
      const spY = Math.round(((i % 2 === 0 ? -1 : 1) * (4 + ((i * 5 + sparkSeed) % 10))) * thickBoost);
      const spW = Math.max(3, Math.round((7 - i * 0.6) * t));
      rect(ctx, spX, spY, spW, 2, i % 2 === 0 ? '#ffffff' : colCore);
    }

    // 7) MEAC SCCut.fx Spatial Dimension-Cut Flash right through the piercing lunge core!
    drawMeacDimensionCut(ctx, len * 0.56, 0, 0, len * 1.05, 5.5 * thickBoost, colOuter, colCore, t, safeNow);

    // 8) Starburst glint right at the piercing tip
    const tipFlash = Math.round(11 * thickBoost * t);
    rect(ctx, Math.round(len) - tipFlash, -1, tipFlash * 2, 2, '#ffffff');
    rect(ctx, Math.round(len) - 1, -tipFlash, 2, tipFlash * 2, colCore);

    return;
  }

  // ---- HIT 1 (step === 0: Left-to-Right) & HIT 2 (step === 1: Right-to-Left Reverse!) ----
  // MEAC KnifeLight.fx + MeleeWeaponEffects 3D-tilted tapered crescent ribbon with 16 elemental 2x edge motifs!
  const dir: -1 | 1 = step === 0 ? 1 : -1;
  const sweepSpan = step === 1 ? 2.32 : 2.12;
  const leadFrac = Math.min(1, progress * 2.45);
  const tailFrac = Math.max(0, (progress - 0.14) * 1.18);
  const a0 = (-sweepSpan * 0.5 + tailFrac * sweepSpan) * dir;
  const a1 = (-sweepSpan * 0.5 + leadFrac * sweepSpan) * dir;
  const arcStart = Math.min(a0, a1);
  const arcEnd = Math.max(a0, a1);

  const cx = 10;
  const radOuter = r * (step === 1 ? 1.1 : 1.02);
  drawMeacTaperedKnifeLight(ctx, {
    cx,
    cy: 0,
    radius: radOuter * 0.92,
    aStart: arcStart,
    aEnd: arcEnd,
    maxWidth: (step === 1 ? 20 : 17) * thickBoost,
    colOuter,
    colCore,
    lifeRatio: t,
    theme,
    now: safeNow,
    flipDir: dir,
    perspectiveY: step === 1 ? 0.78 : 0.88,
    planeAngle: step === 1 ? -0.18 : 0.15,
    seed,
  });

  // Secondary harmonic echo crescent on Hit 2 (Right Backhand Slash) for silky X-flow!
  if (step === 1) {
    drawMeacTaperedKnifeLight(ctx, {
      cx: cx - 4,
      cy: 0,
      radius: radOuter * 0.68,
      aStart: arcStart + 0.15,
      aEnd: arcEnd - 0.12,
      maxWidth: 9 * thickBoost,
      colOuter: colCore,
      colCore: '#ffffff',
      lifeRatio: t * 0.78,
      theme,
      now: safeNow,
      flipDir: dir,
      perspectiveY: 0.72,
      planeAngle: 0.22,
      seed: seed + 17,
    });
  }
  } finally {
    ctx.restore();
  }
}
