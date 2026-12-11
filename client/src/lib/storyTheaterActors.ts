// ============================================================================
// Koi-Fish-Density Theater Character & Animation Rigger for 《东东的小屋》
// 640×360 logical resolution rendered at 2× native 1280×720
//
// Craftsmanship Standards:
//  - Strictly ZERO canvas blur filters (pure #120b1e outlines, integer
//    micro-pixel bevels, stepped rounded contours & concentric translucent halos).
//  - 100% anatomically locked joints across all 10 poses & animation frames.
//  - Distinct biological silhouettes across all 17 furry/avian species.
//  - Refined 16+ gender & body-silhouette differentiation (sculpted female
//    hourglass/fitted attire, flowing hairstyles & winged eyelashes vs. broad
//    tailored male shoulders, bold eyebrows & structured garments).
// ============================================================================

import type {
  StoryActorSpecies,
  StoryEmoteId,
  StoryRenderActor,
} from './storyTheaterTypes';

const OUTLINE = '#120b1e';

type EarStyle =
  | 'fox'
  | 'fold_cat'
  | 'persian'
  | 'owl'
  | 'shiba'
  | 'wolf'
  | 'panther'
  | 'bunny'
  | 'lion'
  | 'peacock'
  | 'hyena'
  | 'zombie';

type TailStyle =
  | 'fluffy'
  | 'curl'
  | 'cat'
  | 'owl_feather'
  | 'bunny_puff'
  | 'lion_tuft'
  | 'peacock_fan'
  | 'hyena_tuft'
  | 'zombie_tail';

type AccessoryStyle =
  | 'ribbon'
  | 'pearls'
  | 'glasses'
  | 'hoodie'
  | 'cap_bag'
  | 'badge'
  | 'scarf'
  | 'brows'
  | 'ceo_suit'
  | 'cravat'
  | 'patched_jacket'
  | 'torn_collar';

type HairStyle =
  | 'fox_long'
  | 'fox_updo'
  | 'panther_glam'
  | 'princess_curls'
  | 'persian_coiffure'
  | 'shiba_bob'
  | 'bunny_curls'
  | 'exec_slick'
  | 'peacock_crest'
  | 'wolf_blaze'
  | 'lion_mane'
  | 'shiba_spiky'
  | 'elder_tuft'
  | 'owl_disc'
  | 'hyena_mohawk'
  | 'zombie_tuft';

type FootwearStyle =
  | 'loafers_socks'
  | 'heels_gold'
  | 'mary_janes'
  | 'dress_heels'
  | 'oxfords'
  | 'sneakers'
  | 'boots';

interface SpeciesPalette {
  gender: 'female' | 'male';
  fur: string;
  furShade: string;
  furLight: string;
  innerEar: string;
  hairColor: string;
  hairLight: string;
  hairShade: string;
  outfit: string;
  outfitAccent: string;
  eye: string;
  eyeLight: string;
  lipColor?: string;
  earStyle: EarStyle;
  tailStyle: TailStyle;
  hairStyle: HairStyle;
  footwear: FootwearStyle;
  accessory?: AccessoryStyle;
  spotted?: boolean;
  hairpin?: boolean;
  earCuff?: boolean;
  felineSlit?: boolean;
  shibaMask?: boolean;
  owlDisc?: boolean;
  skirtColor?: string;
}

const SPECIES_PALETTES: Record<StoryActorSpecies, SpeciesPalette> = {
  // ======================= FEMALE CAST (7 SPECIES) =======================
  snow_fox: {
    gender: 'female',
    fur: '#f1f5f9',
    furShade: '#cbd5e1',
    furLight: '#ffffff',
    innerEar: '#bae6fd',
    hairColor: '#e2e8f0',
    hairLight: '#ffffff',
    hairShade: '#94a3b8',
    outfit: '#1e3a8a',
    outfitAccent: '#fbbf24',
    skirtColor: '#172554',
    eye: '#2563eb',
    eyeLight: '#60a5fa',
    lipColor: '#fb7185',
    earStyle: 'fox',
    tailStyle: 'fluffy',
    hairStyle: 'fox_long',
    footwear: 'loafers_socks',
    accessory: 'ribbon',
  },
  fox_mom: {
    gender: 'female',
    fur: '#f8fafc',
    furShade: '#e2e8f0',
    furLight: '#ffffff',
    innerEar: '#fbcfe8',
    hairColor: '#e2e8f0',
    hairLight: '#ffffff',
    hairShade: '#94a3b8',
    outfit: '#881337',
    outfitAccent: '#fef08a',
    skirtColor: '#6b0f2b',
    eye: '#7c3aed',
    eyeLight: '#c084fc',
    lipColor: '#e11d48',
    earStyle: 'fox',
    tailStyle: 'fluffy',
    hairStyle: 'fox_updo',
    footwear: 'dress_heels',
    accessory: 'pearls',
    hairpin: true,
  },
  black_panther: {
    gender: 'female',
    fur: '#232042',
    furShade: '#141229',
    furLight: '#4338ca',
    innerEar: '#5b53a8',
    hairColor: '#16132b',
    hairLight: '#4f46e5',
    hairShade: '#090714',
    outfit: '#241842',
    outfitAccent: '#f59e0b',
    skirtColor: '#191030',
    eye: '#f59e0b',
    eyeLight: '#fef08a',
    lipColor: '#e11d48',
    earStyle: 'panther',
    tailStyle: 'cat',
    hairStyle: 'panther_glam',
    footwear: 'heels_gold',
    accessory: 'badge',
    earCuff: true,
    felineSlit: true,
  },
  fold_cat: {
    gender: 'female',
    fur: '#fff7ed',
    furShade: '#fed7aa',
    furLight: '#ffffff',
    innerEar: '#fbcfe8',
    hairColor: '#ffedd5',
    hairLight: '#ffffff',
    hairShade: '#fdba74',
    outfit: '#f472b6',
    outfitAccent: '#fff1f2',
    skirtColor: '#ec4899',
    eye: '#db2777',
    eyeLight: '#f9a8d4',
    lipColor: '#f43f5e',
    earStyle: 'fold_cat',
    tailStyle: 'cat',
    hairStyle: 'princess_curls',
    footwear: 'mary_janes',
    accessory: 'ribbon',
  },
  persian_cat: {
    gender: 'female',
    fur: '#fef3c7',
    furShade: '#fde68a',
    furLight: '#fffbeb',
    innerEar: '#fda4af',
    hairColor: '#fef9c3',
    hairLight: '#ffffff',
    hairShade: '#eab308',
    outfit: '#881337',
    outfitAccent: '#f8fafc',
    skirtColor: '#6b0f2b',
    eye: '#059669',
    eyeLight: '#6ee7b7',
    lipColor: '#e11d48',
    earStyle: 'persian',
    tailStyle: 'fluffy',
    hairStyle: 'persian_coiffure',
    footwear: 'dress_heels',
    accessory: 'pearls',
  },
  angora_bunny: {
    gender: 'female',
    fur: '#fdf4ff',
    furShade: '#f5d0fe',
    furLight: '#ffffff',
    innerEar: '#f9a8d4',
    hairColor: '#fae8ff',
    hairLight: '#ffffff',
    hairShade: '#e879f9',
    outfit: '#a855f7',
    outfitAccent: '#fbcfe8',
    skirtColor: '#9333ea',
    eye: '#ec4899',
    eyeLight: '#fbcfe8',
    lipColor: '#f472b6',
    earStyle: 'bunny',
    tailStyle: 'bunny_puff',
    hairStyle: 'bunny_curls',
    footwear: 'mary_janes',
    accessory: 'ribbon',
  },
  shiba_friend: {
    gender: 'female',
    fur: '#f59e0b',
    furShade: '#d97706',
    furLight: '#fef3c7',
    innerEar: '#fde68a',
    hairColor: '#fbbf24',
    hairLight: '#fef3c7',
    hairShade: '#b45309',
    outfit: '#facc15',
    outfitAccent: '#ffffff',
    skirtColor: '#1e3a5f',
    eye: '#78350f',
    eyeLight: '#f59e0b',
    lipColor: '#fb7185',
    earStyle: 'shiba',
    tailStyle: 'curl',
    hairStyle: 'shiba_bob',
    footwear: 'sneakers',
    accessory: 'hoodie',
    shibaMask: true,
  },

  // ======================== MALE CAST (10 SPECIES) =======================
  leopard_boss: {
    gender: 'male',
    fur: '#f59e0b',
    furShade: '#b45309',
    furLight: '#fef3c7',
    innerEar: '#fde68a',
    hairColor: '#b45309',
    hairLight: '#fbbf24',
    hairShade: '#78350f',
    outfit: '#111827',
    outfitAccent: '#fbbf24',
    eye: '#d97706',
    eyeLight: '#fde047',
    earStyle: 'panther',
    tailStyle: 'cat',
    hairStyle: 'exec_slick',
    footwear: 'oxfords',
    accessory: 'ceo_suit',
    spotted: true,
    felineSlit: true,
  },
  peacock_fiance: {
    gender: 'male',
    fur: '#0284c7',
    furShade: '#0f766e',
    furLight: '#67e8f9',
    innerEar: '#2dd4bf',
    hairColor: '#0369a1',
    hairLight: '#38bdf8',
    hairShade: '#134e4a',
    outfit: '#1e1b4b',
    outfitAccent: '#9f1239',
    eye: '#f59e0b',
    eyeLight: '#fef08a',
    earStyle: 'peacock',
    tailStyle: 'peacock_fan',
    hairStyle: 'peacock_crest',
    footwear: 'oxfords',
    accessory: 'cravat',
  },
  wolf_officer: {
    gender: 'male',
    fur: '#94a3b8',
    furShade: '#64748b',
    furLight: '#f1f5f9',
    innerEar: '#cbd5e1',
    hairColor: '#64748b',
    hairLight: '#cbd5e1',
    hairShade: '#334155',
    outfit: '#1e293b',
    outfitAccent: '#fbbf24',
    eye: '#0ea5e9',
    eyeLight: '#7dd3fc',
    earStyle: 'wolf',
    tailStyle: 'fluffy',
    hairStyle: 'wolf_blaze',
    footwear: 'boots',
    accessory: 'badge',
  },
  golden_lion: {
    gender: 'male',
    fur: '#fbbf24',
    furShade: '#d97706',
    furLight: '#fef3c7',
    innerEar: '#b45309',
    hairColor: '#b45309',
    hairLight: '#f59e0b',
    hairShade: '#78350f',
    outfit: '#7f1d1d',
    outfitAccent: '#fde047',
    eye: '#b45309',
    eyeLight: '#fcd34d',
    earStyle: 'lion',
    tailStyle: 'lion_tuft',
    hairStyle: 'lion_mane',
    footwear: 'oxfords',
    accessory: 'badge',
  },
  shiba_hero: {
    gender: 'male',
    fur: '#ea580c',
    furShade: '#c2410c',
    furLight: '#ffedd5',
    innerEar: '#fed7aa',
    hairColor: '#ea580c',
    hairLight: '#fdba74',
    hairShade: '#9a3412',
    outfit: '#0f766e',
    outfitAccent: '#ef4444',
    eye: '#1e293b',
    eyeLight: '#64748b',
    earStyle: 'shiba',
    tailStyle: 'curl',
    hairStyle: 'shiba_spiky',
    footwear: 'boots',
    accessory: 'scarf',
    shibaMask: true,
  },
  elder_shiba: {
    gender: 'male',
    fur: '#e2e8f0',
    furShade: '#94a3b8',
    furLight: '#ffffff',
    innerEar: '#cbd5e1',
    hairColor: '#f8fafc',
    hairLight: '#ffffff',
    hairShade: '#cbd5e1',
    outfit: '#7c2d12',
    outfitAccent: '#fbbf24',
    eye: '#1e293b',
    eyeLight: '#64748b',
    earStyle: 'shiba',
    tailStyle: 'curl',
    hairStyle: 'elder_tuft',
    footwear: 'boots',
    accessory: 'brows',
    shibaMask: true,
  },
  owl_teacher: {
    gender: 'male',
    fur: '#b45309',
    furShade: '#78350f',
    furLight: '#fef3c7',
    innerEar: '#d97706',
    hairColor: '#78350f',
    hairLight: '#d97706',
    hairShade: '#451a03',
    outfit: '#475569',
    outfitAccent: '#fbbf24',
    eye: '#f59e0b',
    eyeLight: '#fef08a',
    earStyle: 'owl',
    tailStyle: 'owl_feather',
    hairStyle: 'owl_disc',
    footwear: 'oxfords',
    accessory: 'glasses',
    owlDisc: true,
  },
  courier_owl: {
    gender: 'male',
    fur: '#92400e',
    furShade: '#78350f',
    furLight: '#fef3c7',
    innerEar: '#b45309',
    hairColor: '#78350f',
    hairLight: '#b45309',
    hairShade: '#451a03',
    outfit: '#0284c7',
    outfitAccent: '#bae6fd',
    eye: '#1e293b',
    eyeLight: '#94a3b8',
    earStyle: 'owl',
    tailStyle: 'owl_feather',
    hairStyle: 'owl_disc',
    footwear: 'sneakers',
    accessory: 'cap_bag',
    owlDisc: true,
  },
  hyena_raider: {
    gender: 'male',
    fur: '#c29b61',
    furShade: '#9a7540',
    furLight: '#e6cfa8',
    innerEar: '#374151',
    hairColor: '#1f2937',
    hairLight: '#4b5563',
    hairShade: '#111827',
    outfit: '#4b5563',
    outfitAccent: '#d97706',
    eye: '#f59e0b',
    eyeLight: '#fde047',
    earStyle: 'hyena',
    tailStyle: 'hyena_tuft',
    hairStyle: 'hyena_mohawk',
    footwear: 'boots',
    accessory: 'patched_jacket',
    spotted: true,
  },
  zombie_hound: {
    gender: 'male',
    fur: '#99e2d0',
    furShade: '#5f9ea0',
    furLight: '#ccfbf1',
    innerEar: '#475569',
    hairColor: '#5f9ea0',
    hairLight: '#ccfbf1',
    hairShade: '#1e293b',
    outfit: '#334155',
    outfitAccent: '#ef4444',
    eye: '#ef4444',
    eyeLight: '#fbbf24',
    earStyle: 'zombie',
    tailStyle: 'zombie_tail',
    hairStyle: 'zombie_tuft',
    footwear: 'boots',
    accessory: 'torn_collar',
  },
};

// ============================================================================
// Crisp Micro-Pixel Primitives (Strictly Zero Blur)
// ============================================================================

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 100;
}

function rect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string
): void {
  ctx.fillStyle = fill;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function outlinedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  outline = OUTLINE,
  highlight?: string
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  ctx.fillStyle = outline;
  ctx.fillRect(rx - 1, ry - 1, rw + 2, rh + 2);
  ctx.fillStyle = fill;
  ctx.fillRect(rx, ry, rw, rh);
  if (highlight && rh >= 3 && rw >= 3) {
    ctx.fillStyle = highlight;
    ctx.fillRect(rx, ry, rw, 1);
  }
}

/**
 * Stepped rounded pixel box (clipped 1px corners for authentic non-boxy Koi-density chibi art).
 */
function roundedPixelRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  outline = OUTLINE,
  highlight?: string,
  shade?: string
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  // Crisp stepped outline
  ctx.fillStyle = outline;
  ctx.fillRect(rx, ry - 1, rw, rh + 2);
  ctx.fillRect(rx - 1, ry, rw + 2, rh);
  // Inner stepped fill
  ctx.fillStyle = fill;
  ctx.fillRect(rx, ry, rw, rh);
  // Highlight bevel along top
  if (highlight && rw >= 4 && rh >= 4) {
    ctx.fillStyle = highlight;
    ctx.fillRect(rx + 1, ry, rw - 2, 1);
  }
  // Subtle lower shade along bottom
  if (shade && rw >= 4 && rh >= 5) {
    ctx.fillStyle = shade;
    ctx.fillRect(rx + 1, ry + rh - 2, rw - 2, 2);
  }
}

/**
 * Concentric layered translucent halo (zero blur filter).
 */
function drawLayeredHalo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  r: number,
  g: number,
  b: number,
  maxAlpha: number,
  layers = 3
): void {
  for (let i = layers; i >= 1; i--) {
    const frac = i / layers;
    const alpha = (maxAlpha / layers) * (1.28 - frac * 0.55);
    ctx.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(
      Math.round(cx),
      Math.round(cy),
      Math.max(1, rx * frac),
      Math.max(1, ry * frac),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
}

function shadeHexColor(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = clamp(Math.round(((num >> 16) & 255) * factor), 0, 255);
  const g = clamp(Math.round(((num >> 8) & 255) * factor), 0, 255);
  const b = clamp(Math.round((num & 255) * factor), 0, 255);
  return `rgb(${r},${g},${b})`;
}

function drawPixelTextOutlined(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  size = 10,
  align: CanvasTextAlign = 'center',
  outlineColor = OUTLINE
): void {
  ctx.save();
  ctx.font = `bold ${size}px "Microsoft YaHei", "PingFang SC", monospace`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = outlineColor;
  const rx = Math.round(x);
  const ry = Math.round(y);
  ctx.fillText(text, rx - 1, ry);
  ctx.fillText(text, rx + 1, ry);
  ctx.fillText(text, rx, ry - 1);
  ctx.fillText(text, rx, ry + 1);
  ctx.fillStyle = color;
  ctx.fillText(text, rx, ry);
  ctx.restore();
}

// ============================================================================
// Shared Actor Kinematics (Synchronizes Body & Layer 5 Overlay to the Pixel)
// ============================================================================

interface ActorKinematics {
  x: number;
  y: number;
  dir: -1 | 1;
  speed: number;
  isWalking: boolean;
  walkCycle: number;
  totalLift: number;
  headY: number;
  sx: number;
  sy: number;
  lean: number;
  seed: number;
}

function computeActorKinematics(actor: StoryRenderActor, time: number): ActorKinematics {
  const seed = hashSeed(actor.id || actor.name || actor.species);
  const dir: -1 | 1 = actor.facing === 'right' ? 1 : -1;
  const vx = actor.vx ?? 0;
  const vy = actor.vy ?? 0;
  const speed = Math.hypot(vx, vy);
  const isWalking = actor.walking || actor.pose === 'walk' || speed > 12;

  const walkCycle = isWalking ? Math.sin(time * 12 + seed * 1.7) : 0;
  const walkBob = isWalking
    ? Math.abs(Math.sin(time * 12 + seed * 1.7)) * 3.2
    : Math.sin(time * 2.9 + seed) * 0.85;
  const shockLift = actor.pose === 'shock_jump' ? 8 + Math.abs(Math.sin(time * 18)) * 5 : 0;
  const kneelDrop = actor.pose === 'kneel_defeat' ? 6 : 0;
  const sleepDrop = actor.pose === 'sleep_desk' ? 5 : 0;
  const totalLift = actor.hopOffset + walkBob + shockLift - kneelDrop - sleepDrop;

  const sy = actor.squashY ?? 1;
  const sx = 1 / Math.sqrt(Math.max(0.75, Math.min(1.25, sy)));
  const lean = clamp(vx * 0.00055, -0.075, 0.075);

  // Head Y guarantees chin (headY + 22) always overlaps torso collar (y = -24) by >= 2px!
  const headY = actor.pose === 'sleep_desk' ? -37 : -44;

  return {
    x: Math.round(actor.x),
    y: Math.round(actor.y),
    dir,
    speed,
    isWalking,
    walkCycle,
    totalLift,
    headY,
    sx,
    sy,
    lean,
    seed,
  };
}

// ============================================================================
// Sub-Rig Helpers: Tail, Hair, Footwear, Gendered Torso, Arms, Head & Eyes
// ============================================================================

function drawTail(
  ctx: CanvasRenderingContext2D,
  pal: SpeciesPalette,
  tdir: -1 | 1,
  isWalking: boolean,
  time: number,
  seed: number
): void {
  const tailWag = Math.sin(time * (isWalking ? 11 : 4.2) + seed) * 2.2;
  // Every tail root is anchored at x = tdir * 7, y = -13 (deep inside torso silhouette!)
  const rootX = tdir * 7;

  if (pal.tailStyle === 'fluffy') {
    const tw = Math.round(tailWag * 0.45);
    // Lush curved snow-fox / persian / wolf tail firmly rooted into rear hip
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.ellipse(tdir * 11, -14 + tw, 10.5, 6.4, tdir * -0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.fur;
    ctx.beginPath();
    ctx.ellipse(tdir * 11, -14 + tw, 9.2, 5.1, tdir * -0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.furShade;
    ctx.beginPath();
    ctx.ellipse(tdir * 9.5, -12.5 + tw, 6, 3, tdir * -0.42, 0, Math.PI * 2);
    ctx.fill();
    // Bright white fluffy brush tip
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(tdir * 16.5, -17.5 + tw, 4.4, 3, tdir * -0.42, 0, Math.PI * 2);
    ctx.fill();
  } else if (pal.tailStyle === 'curl') {
    const tw = Math.round(tailWag * 0.35);
    // Classic curled fluffy Shiba tail firmly anchored at rear hip
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(tdir * 10, -16 + tw, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.fur;
    ctx.beginPath();
    ctx.arc(tdir * 10, -16 + tw, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.furLight;
    ctx.beginPath();
    ctx.arc(tdir * 11, -17.5 + tw, 2.6, 0, Math.PI * 2);
    ctx.fill();
    rect(ctx, tdir * 9 - 1, -16 + tw, 2, 2, pal.furShade);
  } else if (pal.tailStyle === 'cat') {
    const tw = Math.sin(time * (isWalking ? 10 : 3.8) + seed) * 2.6;
    // Sleek sinuous S-curved feline tail (black panther, leopard boss, fold cat)
    ctx.lineCap = 'round';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.moveTo(rootX, -13);
    ctx.quadraticCurveTo(tdir * 15, -12 + tw * 0.6, tdir * 17, -22 + tw);
    ctx.stroke();

    ctx.strokeStyle = pal.fur;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(rootX, -13);
    ctx.quadraticCurveTo(tdir * 15, -12 + tw * 0.6, tdir * 17, -22 + tw);
    ctx.stroke();

    // Rim sheen along feline tail
    ctx.strokeStyle = pal.furLight;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(rootX + tdir, -13.5);
    ctx.quadraticCurveTo(tdir * 14.5, -13 + tw * 0.6, tdir * 16.5, -22 + tw);
    ctx.stroke();

    if (pal.spotted) {
      rect(ctx, tdir * 14 - 1, -15 + tw * 0.6, 2, 2, '#451a03');
      rect(ctx, tdir * 16 - 1, -20 + tw * 0.9, 2, 2, '#451a03');
    }
  } else if (pal.tailStyle === 'bunny_puff') {
    const tw = Math.round(tailWag * 0.25);
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(tdir * 9.5, -13 + tw, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(tdir * 9.5, -13 + tw, 3.8, 0, Math.PI * 2);
    ctx.fill();
    rect(ctx, tdir * 9.5 - 1, -15 + tw, 2, 1, '#fce7f3');
  } else if (pal.tailStyle === 'lion_tuft') {
    const tw = Math.sin(time * (isWalking ? 9 : 3.4) + seed) * 2.2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(rootX, -13);
    ctx.quadraticCurveTo(tdir * 14, -12 + tw * 0.5, tdir * 16, -19 + tw);
    ctx.stroke();
    ctx.strokeStyle = pal.fur;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(rootX, -13);
    ctx.quadraticCurveTo(tdir * 14, -12 + tw * 0.5, tdir * 16, -19 + tw);
    ctx.stroke();
    // Dark chestnut tuft tip
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(tdir * 16.5, -20 + tw, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.arc(tdir * 16.5, -20 + tw, 3, 0, Math.PI * 2);
    ctx.fill();
    rect(ctx, tdir * 16.5 - 1, -21 + tw, 2, 1, '#d97706');
  } else if (pal.tailStyle === 'owl_feather') {
    roundedPixelRect(ctx, tdir > 0 ? 5 : -12, -16, 7, 7, pal.furShade, OUTLINE, pal.fur);
    rect(ctx, tdir > 0 ? 7 : -10, -14, 3, 2, pal.furLight);
  } else if (pal.tailStyle === 'peacock_fan') {
    // Ornate emerald-sapphire fanned peacock plumes with golden eyespots!
    const fanAngles = [-1.06, -0.54, 0, 0.54, 1.06];
    const fanSway = Math.sin(time * 3.1 + seed) * 0.055;
    for (let i = 0; i < fanAngles.length; i++) {
      const ang = fanAngles[i] + fanSway;
      const fx = Math.sin(ang) * 24;
      const fy = -22 - Math.cos(ang) * 20;
      const plumeCol = i % 2 === 0 ? '#0d9488' : '#0284c7';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 5.6;
      ctx.beginPath();
      ctx.moveTo(0, -15);
      ctx.lineTo(fx, fy);
      ctx.stroke();
      ctx.strokeStyle = plumeCol;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, -15);
      ctx.lineTo(fx, fy);
      ctx.stroke();
      // Layered eyespot medallion
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.arc(fx, fy, 5.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(fx, fy, 4.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(fx, fy, 2.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.arc(fx, fy, 1.4, 0, Math.PI * 2);
      ctx.fill();
      if (Math.sin(time * 5.8 + i * 1.4 + seed) > 0.62) {
        rect(ctx, fx - 1, fy - 1, 2, 2, '#fef08a');
      }
    }
  } else if (pal.tailStyle === 'hyena_tuft') {
    const tw = Math.round(tailWag * 0.35);
    roundedPixelRect(ctx, rootX - 2, -19 + tw, 6, 9, pal.fur, OUTLINE, pal.furLight);
    roundedPixelRect(ctx, rootX + tdir * 3 - 3, -22 + tw, 7, 7, '#1f2937', OUTLINE, '#4b5563');
  } else if (pal.tailStyle === 'zombie_tail') {
    const tw = Math.round(tailWag * 0.3);
    roundedPixelRect(ctx, rootX - 2, -19 + tw, 5, 9, pal.furShade, OUTLINE, pal.fur);
    rect(ctx, rootX + tdir * 2 - 2, -22 + tw, 4, 4, '#ccfbf1');
  }
}

/**
 * Flowing feminine back-hair silhouette drawn cleanly behind torso & shoulders,
 * anchored directly to the back of the head so it never detaches!
 */
function drawBackHair(
  ctx: CanvasRenderingContext2D,
  pal: SpeciesPalette,
  headY: number,
  dir: -1 | 1,
  walkCycle: number,
  time: number,
  seed: number
): void {
  const sway = Math.round(Math.sin(time * 3.4 + seed) * 0.9 - walkCycle * 0.9);
  if (pal.hairStyle === 'panther_glam') {
    // Sleek glamorous long wavy black-indigo panther hair cascading past shoulders!
    roundedPixelRect(
      ctx,
      -13 + sway * 0.4,
      headY + 12,
      26,
      21,
      pal.hairColor,
      OUTLINE,
      undefined,
      pal.hairShade
    );
    // Flowing lower wavy curls draping over shoulder line
    roundedPixelRect(ctx, -14 + sway, headY + 23, 8, 11, pal.hairColor, OUTLINE, pal.hairLight);
    roundedPixelRect(ctx, 6 + sway, headY + 23, 8, 11, pal.hairColor, OUTLINE, pal.hairLight);
    // Glossy midnight-indigo sheen ribbons
    rect(ctx, -11 + sway, headY + 25, 2, 6, pal.hairLight);
    rect(ctx, 9 + sway, headY + 25, 2, 6, pal.hairLight);
  } else if (pal.hairStyle === 'fox_long') {
    // Silvery-white flowing snow-fox long locks behind shoulders
    roundedPixelRect(
      ctx,
      -13 + sway * 0.3,
      headY + 13,
      26,
      19,
      pal.hairColor,
      OUTLINE,
      undefined,
      pal.hairShade
    );
    roundedPixelRect(ctx, -13 + sway, headY + 22, 6, 10, pal.hairColor, OUTLINE, pal.hairLight);
    roundedPixelRect(ctx, 7 + sway, headY + 22, 6, 10, pal.hairColor, OUTLINE, pal.hairLight);
  } else if (pal.hairStyle === 'fox_updo') {
    // Elegant regal chignon bun anchored behind upper crown
    const bunX = -dir * 7;
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(bunX, headY + 3, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.hairColor;
    ctx.beginPath();
    ctx.arc(bunX, headY + 3, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.hairLight;
    ctx.beginPath();
    ctx.arc(bunX - 1, headY + 1.5, 2.4, 0, Math.PI * 2);
    ctx.fill();
    // Gold hair-tie ribbon wrapping chignon
    rect(ctx, bunX - 3, headY + 5, 6, 2, '#fbbf24');
  } else if (pal.hairStyle === 'princess_curls' || pal.hairStyle === 'bunny_curls') {
    // Twin fluffy princess ringlets framing back & shoulders
    roundedPixelRect(ctx, -14 + sway, headY + 15, 7, 15, pal.hairColor, OUTLINE, pal.hairLight, pal.hairShade);
    roundedPixelRect(ctx, 7 + sway, headY + 15, 7, 15, pal.hairColor, OUTLINE, pal.hairLight, pal.hairShade);
    rect(ctx, -13 + sway, headY + 21, 5, 1, pal.hairShade);
    rect(ctx, 8 + sway, headY + 21, 5, 1, pal.hairShade);
  } else if (pal.hairStyle === 'persian_coiffure') {
    // Voluminous aristocratic curly coiffure
    roundedPixelRect(ctx, -15 + sway * 0.4, headY + 12, 30, 16, pal.hairColor, OUTLINE, pal.hairLight, pal.hairShade);
  } else if (pal.hairStyle === 'shiba_bob') {
    // Cute sporty bob silhouette behind jaw
    roundedPixelRect(ctx, -13 + sway * 0.3, headY + 14, 26, 11, pal.hairColor, OUTLINE, pal.hairLight, pal.hairShade);
  }
}

function drawLegsAndFootwear(
  ctx: CanvasRenderingContext2D,
  pal: SpeciesPalette,
  pose: StoryRenderActor['pose'],
  walkCycle: number,
  outfitDark: string
): void {
  if (pose === 'kneel_defeat') {
    // Kneeling legs firmly tucked underneath torso hem (y = -7)
    roundedPixelRect(ctx, -11, -9, 9, 8, outfitDark, OUTLINE);
    roundedPixelRect(ctx, 2, -9, 9, 8, outfitDark, OUTLINE);
    rect(ctx, -10, -3, 4, 2, '#1e293b');
    rect(ctx, 6, -3, 4, 2, '#1e293b');
    return;
  }

  const stride = Math.round(walkCycle * 1.8);
  const isFemale = pal.gender === 'female';
  // Hips ALWAYS stay locked at y = -11 (deep inside torso/skirt hem y = -7) — ZERO walk detachment!
  const legW = isFemale ? 4 : 5;
  const lx = isFemale ? -6 : -7;
  const rx = 2;
  const leftH = 10 + stride;
  const rightH = 10 - stride;

  const drawSingleLeg = (x: number, h: number) => {
    const legTop = -11;
    const footY = legTop + h;
    if (pal.footwear === 'loafers_socks') {
      // Crisp white school knee-high socks + dark brown academy loafers
      outlinedRect(ctx, x, legTop, legW, Math.max(4, h - 2), '#f8fafc', OUTLINE, '#ffffff');
      rect(ctx, x, legTop + 2, legW, 1, '#cbd5e1');
      outlinedRect(ctx, x - 1, footY - 2, legW + 2, 3, '#451a03', OUTLINE, '#78350f');
    } else if (pal.footwear === 'heels_gold') {
      // Sleek obsidian sheer stockings + glamorous gold-buckled heels (沈昭宁!)
      outlinedRect(ctx, x, legTop, legW, Math.max(4, h - 2), '#1e1b38', OUTLINE, '#3b3466');
      outlinedRect(ctx, x - 1, footY - 2, legW + 2, 3, '#18181b', OUTLINE, '#3f3f46');
      rect(ctx, x, footY - 2, 2, 2, '#fbbf24'); // gold heel buckle glint
    } else if (pal.footwear === 'mary_janes') {
      // White lace-trim socks + glossy Mary-Jane shoes with strap
      outlinedRect(ctx, x, legTop, legW, Math.max(4, h - 2), '#fff1f2', OUTLINE, '#ffffff');
      outlinedRect(ctx, x - 1, footY - 2, legW + 2, 3, '#881337', OUTLINE, '#e11d48');
      rect(ctx, x, footY - 2, legW, 1, '#fbcfe8');
    } else if (pal.footwear === 'dress_heels') {
      // Graceful tights + burgundy/gold evening heels
      outlinedRect(ctx, x, legTop, legW, Math.max(4, h - 2), '#2e1a29', OUTLINE, '#4c2c45');
      outlinedRect(ctx, x - 1, footY - 2, legW + 2, 3, '#7f1d1d', OUTLINE, '#fbbf24');
    } else if (pal.footwear === 'sneakers') {
      // Sporty white socks (female) or joggers (male) + dual-tone sneakers
      const sockCol = isFemale ? '#f8fafc' : '#334155';
      outlinedRect(ctx, x, legTop, legW, Math.max(4, h - 2), sockCol, OUTLINE, isFemale ? '#ffffff' : '#475569');
      outlinedRect(ctx, x - 1, footY - 2, legW + 2, 3, '#0284c7', OUTLINE, '#38bdf8');
      rect(ctx, x - 1, footY, legW + 2, 1, '#ffffff'); // white sneaker sole
    } else if (pal.footwear === 'oxfords') {
      // Tailored straight suit slacks + polished dark leather oxfords
      outlinedRect(ctx, x, legTop, legW, Math.max(4, h - 2), '#1f2937', OUTLINE, '#374151');
      outlinedRect(ctx, x - 1, footY - 2, legW + 2, 3, '#0f172a', OUTLINE, '#64748b');
    } else {
      // Rugged tactical/survival trousers + heavy snow/combat boots
      outlinedRect(ctx, x, legTop, legW, Math.max(4, h - 3), '#334155', OUTLINE, '#475569');
      outlinedRect(ctx, x - 1, footY - 3, legW + 2, 4, '#292524', OUTLINE, '#57534e');
    }
  };

  drawSingleLeg(lx, leftH);
  drawSingleLeg(rx, rightH);
}

/**
 * Tailored 16+ Gender-Differentiated Torso & Multi-Layer Outfit
 * - Female: Narrower shoulders (-9..+9), sculpted upper bust contour highlight,
 *   cinched tapered waist (-7..+7), flared pleated skirt / evening gown / trench-dress (-11..+11).
 * - Male: Broad structured shoulders (-12..+12), strong straight/V-tapered chest,
 *   tailored lapels / tactical vest / cardigan / rugged jacket.
 */
function drawTorsoAndOutfit(
  ctx: CanvasRenderingContext2D,
  pal: SpeciesPalette,
  outfitMain: string,
  outfitLight: string,
  outfitDark: string,
  hasOutfitOverride: boolean,
  dir: -1 | 1,
  time: number,
  seed: number
): void {
  if (pal.gender === 'female') {
    const skirtBase = hasOutfitOverride ? outfitMain : pal.skirtColor || outfitMain;
    const skirtCol = hasOutfitOverride ? shadeHexColor(skirtBase, 0.84) : shadeHexColor(skirtBase, 1);
    const skirtHi = shadeHexColor(skirtBase, 1.15);
    const skirtSh = shadeHexColor(skirtBase, 0.68);

    // 1. Flared Fitted Skirt / Dress Lower Hem (y = -15..-6, flares out -11..+11!)
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.moveTo(-8, -16);
    ctx.lineTo(8, -16);
    ctx.lineTo(12, -5);
    ctx.lineTo(-12, -5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = skirtCol;
    ctx.beginPath();
    ctx.moveTo(-7, -15);
    ctx.lineTo(7, -15);
    ctx.lineTo(10.6, -6.2);
    ctx.lineTo(-10.6, -6.2);
    ctx.closePath();
    ctx.fill();

    // Skirt highlight & vertical pleats / lace hem
    rect(ctx, -8, -10, 16, 1, skirtHi);
    rect(ctx, -5, -14, 1, 7, skirtSh);
    rect(ctx, 0, -14, 1, 7, skirtSh);
    rect(ctx, 5, -14, 1, 7, skirtSh);
    if (pal.accessory === 'ribbon' && (pal.earStyle === 'fold_cat' || pal.earStyle === 'bunny')) {
      // Delicate white lace scallop hem for princess dresses
      for (let lx = -9; lx <= 7; lx += 3) {
        rect(ctx, lx, -7, 2, 1, '#fff1f2');
      }
    } else if (pal.earStyle === 'panther') {
      // Subtle burnished gold hemline trim on 沈昭宁's executive blazer-dress!
      rect(ctx, -9, -7, 18, 1, '#d97706');
    }

    // 2. Fitted Upper Bodice with Narrower Shoulders (-9..+9) & Cinched Waist (-7..+7)!
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.moveTo(-9, -25);
    ctx.lineTo(9, -25);
    ctx.lineTo(10, -21);
    ctx.lineTo(8, -14);
    ctx.lineTo(-8, -14);
    ctx.lineTo(-10, -21);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = outfitMain;
    ctx.beginPath();
    ctx.moveTo(-8, -24);
    ctx.lineTo(8, -24);
    ctx.lineTo(9, -20.5);
    ctx.lineTo(7, -15);
    ctx.lineTo(-7, -15);
    ctx.lineTo(-9, -20.5);
    ctx.closePath();
    ctx.fill();

    // Top shoulder bevel
    rect(ctx, -7, -24, 14, 1, outfitLight);
    // Tasteful 16+ sculpted bust contour shading (soft upper light curve + subtle under-bust shadow)
    rect(ctx, -6, -21, 4, 2, outfitLight);
    rect(ctx, 2, -21, 4, 2, outfitLight);
    rect(ctx, -6, -18, 12, 1, outfitDark);
    // Cinched waist accent shade
    rect(ctx, -6, -16, 12, 1, outfitDark);

    // 3. Species-Tailored Female Outfit Details
    if (pal.earStyle === 'panther') {
      // 沈昭宁: Glamorous obsidian-plum executive blazer-dress + crimson silk V-neck + gold lapels + gold-buckled belt!
      // Tasteful crimson silk V-neck blouse
      ctx.fillStyle = '#9f1239';
      ctx.beginPath();
      ctx.moveTo(-4, -24);
      ctx.lineTo(4, -24);
      ctx.lineTo(0, -17);
      ctx.closePath();
      ctx.fill();
      rect(ctx, -2, -22, 4, 2, '#e11d48'); // silk sheen on blouse
      // Burnished gold tailored lapels framing the V-neck
      rect(ctx, -5, -24, 2, 7, '#f59e0b');
      rect(ctx, 3, -24, 2, 7, '#f59e0b');
      rect(ctx, -5, -24, 1, 3, '#fef08a');
      rect(ctx, 4, -24, 1, 3, '#fef08a');
      // Cinched waist leather belt + gleaming gold buckle!
      rect(ctx, -7, -16, 14, 2, '#090612');
      outlinedRect(ctx, -2, -16, 4, 2, '#fde047', '#78350f');
      // Subtle golden crest pin on left lapel
      rect(ctx, 5, -21, 2, 2, '#fef08a');
    } else if (pal.accessory === 'ribbon') {
      // Academy blazer collar + crimson/rose ribbon bow + golden crest pin (or princess sweetheart bodice)
      if (pal.earStyle === 'fox') {
        // White V-collar + pleated blazer lapels
        rect(ctx, -4, -24, 8, 5, '#ffffff');
        rect(ctx, -5, -24, 2, 7, outfitLight);
        rect(ctx, 3, -24, 2, 7, outfitLight);
        // Crimson academy bow ribbon with twin tails
        outlinedRect(ctx, -3, -21, 6, 3, '#e11d48', OUTLINE, '#fda4af');
        rect(ctx, -2, -18, 1, 3, '#be123c');
        rect(ctx, 1, -18, 1, 3, '#be123c');
        // Golden school crest & waist blazer buttons
        rect(ctx, 4, -21, 2, 2, '#fde047');
        rect(ctx, -1, -16, 2, 1, '#fbbf24');
      } else {
        // Sweetheart princess dress collar + satin bow + cinched ribbon sash!
        rect(ctx, -5, -24, 10, 4, '#fff1f2');
        outlinedRect(ctx, -3, -21, 6, 3, '#f43f5e', OUTLINE, '#fecdd3');
        rect(ctx, -7, -16, 14, 2, '#fff1f2'); // satin waist ribbon sash
        rect(ctx, -2, -16, 4, 2, '#fbbf24');
      }
    } else if (pal.accessory === 'pearls') {
      // Draped ivory fur/silk shawl across narrow shoulders + luminous 5-bead golden pearl necklace + waist sash
      roundedPixelRect(ctx, -10, -24, 20, 6, '#f8fafc', OUTLINE, '#ffffff', '#e2e8f0');
      rect(ctx, -5, -19, 2, 2, '#fef08a');
      rect(ctx, -2, -18, 2, 2, '#fde047');
      rect(ctx, 1, -18, 2, 2, '#fde047');
      rect(ctx, 4, -19, 2, 2, '#fef08a');
      // Cinched golden-champagne waist sash
      rect(ctx, -7, -16, 14, 2, '#fbbf24');
      rect(ctx, -2, -16, 4, 2, '#fef9c3');
    } else if (pal.accessory === 'hoodie') {
      // Cute cropped sporty hoodie (小夏!) with hood collar, white drawstrings & cinched ribbed hem
      rect(ctx, -5, -24, 10, 3, outfitLight);
      rect(ctx, -3, -22, 1, 5, '#ffffff');
      rect(ctx, 2, -22, 1, 5, '#ffffff');
      rect(ctx, -7, -16, 14, 2, '#ffffff'); // crisp sporty waist rib
    }
    return;
  }

  // ==================== MALE BROAD STRUCTURED SILHOUETTE ====================
  // Broad crisp shoulders (-12..+12) tapering gently to strong waist (-10..+10)
  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.moveTo(-12, -25);
  ctx.lineTo(12, -25);
  ctx.lineTo(13, -19);
  ctx.lineTo(11, -6);
  ctx.lineTo(-11, -6);
  ctx.lineTo(-13, -19);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = outfitMain;
  ctx.beginPath();
  ctx.moveTo(-11, -24);
  ctx.lineTo(11, -24);
  ctx.lineTo(12, -19);
  ctx.lineTo(10, -7);
  ctx.lineTo(-10, -7);
  ctx.lineTo(-12, -19);
  ctx.closePath();
  ctx.fill();

  // Structured shoulder highlight bevel + lower coat hem shadow
  rect(ctx, -10, -24, 20, 2, outfitLight);
  rect(ctx, -10, -10, 20, 3, outfitDark);
  // Crisp inner dress shirt V-neck base
  rect(ctx, -4, -24, 8, 6, '#f8fafc');

  if (pal.accessory === 'ceo_suit') {
    // Broad executive double-breasted suit + peaked lapels + golden silk tie + double brass buttons + pocket square
    rect(ctx, -7, -24, 3, 12, '#334155');
    rect(ctx, 4, -24, 3, 12, '#334155');
    rect(ctx, -2, -23, 4, 13, '#f59e0b');
    rect(ctx, -1, -22, 2, 4, '#fef08a'); // silk tie sheen
    rect(ctx, -2, -16, 4, 1, '#fef9c3'); // gold tie-bar
    // Double-breasted brass buttons
    rect(ctx, -5, -14, 2, 2, '#fbbf24');
    rect(ctx, 3, -14, 2, 2, '#fbbf24');
    rect(ctx, -5, -10, 2, 2, '#fbbf24');
    rect(ctx, 3, -10, 2, 2, '#fbbf24');
    rect(ctx, 6, -20, 4, 2, '#f8fafc'); // crisp pocket square
  } else if (pal.accessory === 'cravat') {
    // Aristocratic midnight-indigo tuxedo + peaked satin lapels + burgundy silk cravat with emerald-gold gem!
    rect(ctx, -7, -24, 3, 13, '#312e81');
    rect(ctx, 4, -24, 3, 13, '#312e81');
    outlinedRect(ctx, -4, -22, 8, 7, '#9f1239', OUTLINE, '#f43f5e');
    rect(ctx, -1, -20, 2, 2, '#fde047'); // golden cravat jewel
    rect(ctx, 0, -20, 1, 1, '#34d399'); // emerald core
    rect(ctx, -2, -14, 4, 2, '#fbbf24'); // gold tuxedo clasp
    rect(ctx, 6, -19, 3, 2, '#e11d48'); // crimson pocket square
  } else if (pal.accessory === 'badge') {
    // Broad officer/lion coat with golden epaulets, lapel trim, brass chest badge & leather belt
    rect(ctx, -11, -24, 5, 3, '#fbbf24');
    rect(ctx, 6, -24, 5, 3, '#fbbf24');
    rect(ctx, -2, -23, 4, 11, pal.outfitAccent);
    rect(ctx, 5, -19, 4, 4, '#fbbf24');
    rect(ctx, 6, -18, 2, 2, '#fef08a');
    rect(ctx, -10, -12, 20, 2, '#0f172a');
    rect(ctx, -2, -12, 4, 2, '#fbbf24');
  } else if (pal.accessory === 'scarf') {
    // Athletic tactical utility vest over warm center knit + hero crimson scarf with fluttering tail!
    rect(ctx, -3, -23, 6, 15, '#d97706'); // warm knit under-layer
    rect(ctx, -9, -15, 5, 5, outfitDark); // utility pocket L
    rect(ctx, 4, -15, 5, 5, outfitDark); // utility pocket R
    rect(ctx, -8, -14, 3, 1, '#94a3b8');
    rect(ctx, 5, -14, 3, 1, '#94a3b8');
    // Snug crimson hero scarf wrapped around neck
    roundedPixelRect(ctx, -11, -25, 22, 5, '#ef4444', OUTLINE, '#fca5a5', '#b91c1c');
    const flutter = Math.round(Math.sin(time * 5.2 + seed) * 1.2);
    // Scarf tail anchored directly into collar wrap
    outlinedRect(ctx, -dir * 8 + flutter * 0.4, -21, 5, 10, '#dc2626', OUTLINE, '#f87171');
  } else if (pal.accessory === 'brows') {
    // Warm knitted grandpa cardigan + cream undershirt + wooden buttons + cozy amber scarf
    rect(ctx, -3, -23, 6, 15, '#fef3c7');
    rect(ctx, -1, -19, 2, 2, '#b45309');
    rect(ctx, -1, -15, 2, 2, '#b45309');
    rect(ctx, -1, -11, 2, 2, '#b45309');
    roundedPixelRect(ctx, -10, -25, 20, 4, '#f59e0b', OUTLINE, '#fde047', '#b45309');
    rect(ctx, 3, -21, 4, 6, '#d97706');
  } else if (pal.accessory === 'glasses') {
    // Academic tweed blazer + warm sweater vest + striped tie + red grading pen
    rect(ctx, -6, -24, 3, 11, outfitLight);
    rect(ctx, 3, -24, 3, 11, outfitLight);
    rect(ctx, -2, -23, 4, 11, '#b45309');
    rect(ctx, -2, -20, 4, 1, '#fde047');
    rect(ctx, -2, -16, 4, 1, '#fde047');
    rect(ctx, 6, -19, 1, 4, '#ef4444'); // red pen in breast pocket
  } else if (pal.accessory === 'cap_bag') {
    // Sky-blue zippered courier jacket + diagonal leather strap + stitched hip mailbag
    rect(ctx, -1, -23, 2, 15, '#e0f2fe'); // center zipper
    rect(ctx, -10, -23, 20, 3, '#78350f');
    outlinedRect(ctx, -dir * 3 + 3, -15, 8, 8, '#92400e', OUTLINE, '#d97706');
    rect(ctx, -dir * 3 + 5, -12, 4, 2, '#fde047');
  } else if (pal.accessory === 'patched_jacket') {
    // Rugged wide-shoulder distressed winter survival jacket + faux-fur collar + stitched patches
    roundedPixelRect(ctx, -12, -25, 24, 4, '#d6d3d1', OUTLINE, '#f5f5f4', '#a8a29e');
    rect(ctx, -1, -21, 2, 14, '#1f2937');
    outlinedRect(ctx, -9, -17, 6, 5, '#b45309', '#1f2937', '#d97706');
    outlinedRect(ctx, 4, -14, 5, 5, '#78350f', '#1f2937');
  } else if (pal.accessory === 'torn_collar') {
    // Tattered frost-encrusted survival coat + torn crimson dog collar + broken steel chain
    roundedPixelRect(ctx, -11, -25, 22, 4, '#7f1d1d', OUTLINE, '#ef4444');
    rect(ctx, -2, -21, 4, 4, '#94a3b8'); // broken collar tag
    rect(ctx, -1, -17, 2, 3, '#cbd5e1');
    rect(ctx, -10, -10, 4, 3, '#ccfbf1'); // frost shreds
    rect(ctx, 5, -10, 5, 3, '#ccfbf1');
  } else {
    rect(ctx, -2, -21, 4, 10, pal.outfitAccent);
  }
}

/**
 * Shoulder-anchored animated arms & facing-aware held props.
 * Every arm overlaps torso shoulder edge by >= 2px — ZERO detachment in any pose!
 */
function drawArmsAndProps(
  ctx: CanvasRenderingContext2D,
  pal: SpeciesPalette,
  actor: StoryRenderActor,
  outfitMain: string,
  outfitLight: string,
  dir: -1 | 1,
  isWalking: boolean,
  walkCycle: number,
  time: number
): void {
  const isFemale = pal.gender === 'female';
  // True shoulder socket coordinates tucked INSIDE the torso silhouette (female ±7, male ±10)
  // so every single arm & pose is mathematically impossible to detach from the shoulder!
  const shInner = isFemale ? 7 : 10;
  const armW = isFemale ? 4 : 5;
  const rightArmX = shInner;
  const leftArmX = -shInner - armW;
  const frontArmX = dir > 0 ? rightArmX : leftArmX;
  const backArmX = dir > 0 ? leftArmX : rightArmX;
  const frontPivotX = dir * shInner;
  const pivotY = -21;

  // Helper: draws one continuous connected sleeve + fur paw pivoted directly at shoulder socket (px, py)
  const drawPivotedArm = (px: number, py: number, angleRad: number, len = 10) => {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angleRad);
    // Sleeve anchored from y = -2 (inside shoulder socket) down to len - 2
    roundedPixelRect(ctx, -armW / 2, -2, armW, len, outfitMain, OUTLINE, outfitLight);
    // Fur paw tip connected cleanly at cuff
    roundedPixelRect(ctx, -armW / 2, len - 3, armW, 4, pal.fur, OUTLINE, pal.furLight);
    ctx.restore();
  };

  if (actor.pose === 'wave') {
    const waveAng = Math.sin(time * 10) * 0.22;
    // Resting back arm firmly anchored into shoulder socket
    roundedPixelRect(ctx, backArmX, -22, armW, 10, outfitMain, OUTLINE, outfitLight);
    rect(ctx, backArmX + 1, -13, armW - 2, 2, pal.fur);
    // Continuous shoulder-pivoted waving front arm (ZERO dislocation possible!)
    drawPivotedArm(frontPivotX, pivotY, dir * (-2.38 + waveAng), 10);
    // Subtle motion sparkles near raised paw
    const spX = frontPivotX + dir * 10;
    const spY = pivotY - 10 + Math.round(Math.sin(time * 10) * 1.5);
    rect(ctx, spX, spY, 2, 2, '#fef08a');
    rect(ctx, spX + dir * 2, spY + 4, 2, 2, '#fef08a');
  } else if (actor.pose === 'shock_jump') {
    // Both arms cleanly pivoted upward from shoulder sockets!
    drawPivotedArm(-shInner, pivotY, 2.45, 10);
    drawPivotedArm(shInner, pivotY, -2.45, 10);
  } else if (actor.pose === 'kneel_defeat') {
    // Slumped drooping arms firmly anchored at shoulders
    roundedPixelRect(ctx, leftArmX, -21, armW, 11, outfitMain, OUTLINE, outfitLight);
    rect(ctx, leftArmX + 1, -11, armW - 2, 2, pal.fur);
    roundedPixelRect(ctx, rightArmX, -21, armW, 11, outfitMain, OUTLINE, outfitLight);
    rect(ctx, rightArmX + 1, -11, armW - 2, 2, pal.fur);
  } else if (actor.pose === 'sleep_desk') {
    // Cozy tucked arms folded across chest/desk
    roundedPixelRect(ctx, leftArmX + 1, -19, armW + 2, 7, outfitMain, OUTLINE, outfitLight);
    roundedPixelRect(ctx, rightArmX - 3, -19, armW + 2, 7, outfitMain, OUTLINE, outfitLight);
    rect(ctx, -3, -15, 6, 3, pal.fur);
  } else if (actor.pose === 'hold_tray') {
    roundedPixelRect(ctx, leftArmX, -22, armW, 10, outfitMain, OUTLINE, outfitLight);
    roundedPixelRect(ctx, rightArmX, -22, armW, 10, outfitMain, OUTLINE, outfitLight);
    // Front paw supports silver fruit platter directly!
    const tx = dir * (shInner + 3);
    roundedPixelRect(ctx, frontArmX + dir * 1, -18, armW, 4, pal.fur, OUTLINE, pal.furLight);
    outlinedRect(ctx, tx - 10, -20, 20, 4, '#e2e8f0', OUTLINE, '#ffffff');
    outlinedRect(ctx, tx - 7, -25, 6, 5, '#22c55e', OUTLINE, '#86efac');
    outlinedRect(ctx, tx - 1, -26, 6, 6, '#a855f7', OUTLINE, '#d8b4fe');
    outlinedRect(ctx, tx + 4, -24, 5, 4, '#ef4444', OUTLINE, '#fca5a5');
  } else if (actor.pose === 'hold_tablet') {
    roundedPixelRect(ctx, backArmX, -22, armW, 10, outfitMain, OUTLINE, outfitLight);
    rect(ctx, backArmX + 1, -13, armW - 2, 2, pal.fur);
    roundedPixelRect(ctx, frontArmX, -22, armW, 9, outfitMain, OUTLINE, outfitLight);
    // Glowing equity/intel tablet physically gripped by front paw
    const tx = dir * (shInner + 3);
    outlinedRect(ctx, tx - 7, -26, 14, 11, '#0f172a', OUTLINE, '#475569');
    rect(ctx, tx - 5, -24, 10, 7, '#0284c7');
    rect(ctx, tx - 4, -23, 5, 2, '#34d399');
    rect(ctx, tx - 4, -20, 7, 1, '#fde047');
    rect(ctx, tx - 4, -18, 4, 1, '#e0f2fe');
    roundedPixelRect(ctx, frontArmX + dir * 1, -19, 3, 4, pal.fur, OUTLINE, pal.furLight);
    drawLayeredHalo(ctx, tx, -21, 13, 11, 56, 189, 248, 0.28, 2);
  } else if (actor.pose === 'hold_mic') {
    // Facing-aware mic hand so arm, paw & mic stay 100% locked together!
    roundedPixelRect(ctx, backArmX, -22, armW, 10, outfitMain, OUTLINE, outfitLight);
    rect(ctx, backArmX + 1, -13, armW - 2, 2, pal.fur);
    roundedPixelRect(ctx, frontArmX, -23, armW, 10, outfitMain, OUTLINE, outfitLight);
    const mx = dir * (shInner + 3);
    outlinedRect(ctx, mx - 2, -31, 4, 11, '#334155', OUTLINE, '#64748b');
    outlinedRect(ctx, mx - 4, -36, 8, 6, '#cbd5e1', OUTLINE, '#ffffff');
    rect(ctx, mx - 3, -34, 6, 1, '#64748b');
    rect(ctx, mx - 3, -32, 6, 1, '#64748b');
    roundedPixelRect(ctx, mx - 2, -25, 4, 4, pal.fur, OUTLINE, pal.furLight);
  } else if (actor.pose === 'hold_envelope') {
    roundedPixelRect(ctx, backArmX, -22, armW, 10, outfitMain, OUTLINE, outfitLight);
    roundedPixelRect(ctx, frontArmX, -22, armW, 10, outfitMain, OUTLINE, outfitLight);
    const ex = dir * (shInner + 3);
    outlinedRect(ctx, ex - 8, -24, 16, 11, '#fef9c3', OUTLINE, '#ffffff');
    rect(ctx, ex - 6, -22, 12, 1, '#fde68a');
    rect(ctx, ex - 2, -20, 4, 4, '#dc2626');
    rect(ctx, ex - 1, -19, 2, 2, '#f87171');
    roundedPixelRect(ctx, frontArmX + dir * 1, -19, 3, 4, pal.fur, OUTLINE, pal.furLight);
    drawLayeredHalo(ctx, ex, -19, 13, 10, 251, 191, 36, 0.3, 2);
  } else {
    // Standard idle / walk arms smoothly pivoted at shoulders (ZERO detachment!)
    const shIdle = isFemale ? 8.5 : 11.5;
    const swingAng = isWalking ? walkCycle * 0.28 : 0;
    drawPivotedArm(-shIdle, pivotY, swingAng, 10);
    drawPivotedArm(shIdle, pivotY, -swingAng, 10);
  }
}

/**
 * Biological species ears with subtle periodic ear twitch (always embedded cleanly into crown!).
 */
function drawSpeciesEars(
  ctx: CanvasRenderingContext2D,
  pal: SpeciesPalette,
  headY: number,
  pose: StoryRenderActor['pose'],
  time: number,
  seed: number
): void {
  // Subtle organic ear twitch every ~4.6 seconds (suppressed when sleeping or defeated)
  const twitchPhase = (time + seed * 1.3) % 4.6;
  const twitchR = pose !== 'sleep_desk' && pose !== 'kneel_defeat' && twitchPhase < 0.16 ? 1 : 0;

  if (pal.earStyle === 'fox') {
    // Sharp angled triangular snow-fox ears with crisp silver-slate tips & inner ear triangle
    const drawFoxEar = (side: -1 | 1, twitch: number) => {
      const baseInnerX = side * 3;
      const baseOuterX = side * 13;
      const tipX = side * 12.5;
      const tipY = headY - 12 + twitch;
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.moveTo(baseInnerX - side * 1, headY + 3);
      ctx.lineTo(baseOuterX + side * 2, headY + 4);
      ctx.lineTo(tipX + side * 1.1, tipY - 2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = pal.fur;
      ctx.beginPath();
      ctx.moveTo(baseInnerX, headY + 2);
      ctx.lineTo(baseOuterX, headY + 2);
      ctx.lineTo(tipX, tipY);
      ctx.closePath();
      ctx.fill();

      // Signature silver-slate snow-fox ear tip
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(tipX - side * 3, tipY + 4.2);
      ctx.lineTo(tipX + side * 0.7, tipY + 4.2);
      ctx.lineTo(tipX, tipY);
      ctx.closePath();
      ctx.fill();

      // Inner ear triangle
      ctx.fillStyle = pal.innerEar;
      ctx.beginPath();
      ctx.moveTo(baseInnerX + side * 2.4, headY + 1);
      ctx.lineTo(baseOuterX - side * 2.4, headY + 1);
      ctx.lineTo(tipX - side * 1, tipY + 5);
      ctx.closePath();
      ctx.fill();
    };
    drawFoxEar(-1, 0);
    drawFoxEar(1, twitchR);
  } else if (pal.earStyle === 'wolf') {
    const drawWolfEar = (side: -1 | 1, twitch: number) => {
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.moveTo(side * 4, headY + 3);
      ctx.lineTo(side * 14, headY + 3);
      ctx.lineTo(side * 11, headY - 12 + twitch);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pal.fur;
      ctx.beginPath();
      ctx.moveTo(side * 5, headY + 2);
      ctx.lineTo(side * 12.6, headY + 2);
      ctx.lineTo(side * 10.6, headY - 10 + twitch);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pal.innerEar;
      ctx.beginPath();
      ctx.moveTo(side * 6.5, headY + 1);
      ctx.lineTo(side * 11, headY + 1);
      ctx.lineTo(side * 10, headY - 6 + twitch);
      ctx.closePath();
      ctx.fill();
    };
    drawWolfEar(-1, 0);
    drawWolfEar(1, twitchR);
  } else if (pal.earStyle === 'shiba') {
    const drawShibaEar = (side: -1 | 1, twitch: number) => {
      const h = pal.accessory === 'brows' ? 8 : 10;
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.moveTo(side * 4, headY + 3);
      ctx.lineTo(side * 13.5, headY + 3);
      ctx.lineTo(side * 10.5, headY - h + twitch);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pal.fur;
      ctx.beginPath();
      ctx.moveTo(side * 5, headY + 2);
      ctx.lineTo(side * 12.2, headY + 2);
      ctx.lineTo(side * 10, headY - h + 2 + twitch);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pal.innerEar;
      ctx.beginPath();
      ctx.moveTo(side * 6.5, headY + 1);
      ctx.lineTo(side * 10.8, headY + 1);
      ctx.lineTo(side * 9.6, headY - h + 5 + twitch);
      ctx.closePath();
      ctx.fill();
    };
    drawShibaEar(-1, 0);
    drawShibaEar(1, twitchR);
  } else if (pal.earStyle === 'fold_cat') {
    // Cute folded-down rounded ears hugging upper sides of head!
    roundedPixelRect(ctx, -15, headY - 1, 7, 8, pal.fur, OUTLINE, pal.furLight, pal.furShade);
    roundedPixelRect(ctx, 8, headY - 1 + twitchR, 7, 8, pal.fur, OUTLINE, pal.furLight, pal.furShade);
    rect(ctx, -13, headY + 3, 4, 3, pal.innerEar);
    rect(ctx, 9, headY + 3 + twitchR, 4, 3, pal.innerEar);
  } else if (pal.earStyle === 'persian') {
    roundedPixelRect(ctx, -12, headY - 6, 7, 8, pal.fur, OUTLINE, pal.furLight);
    roundedPixelRect(ctx, 5, headY - 6 + twitchR, 7, 8, pal.fur, OUTLINE, pal.furLight);
    rect(ctx, -10, headY - 4, 3, 4, pal.innerEar);
    rect(ctx, 7, headY - 4 + twitchR, 3, 4, pal.innerEar);
  } else if (pal.earStyle === 'panther' || pal.earStyle === 'lion') {
    // Rounded sleek feline ears (with gold ear-cuff on Black Panther 沈昭宁!)
    const drawRoundFelineEar = (cx: number, cy: number, cuff: boolean) => {
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.arc(cx, cy, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.fur;
      ctx.beginPath();
      ctx.arc(cx, cy, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.innerEar;
      ctx.beginPath();
      ctx.arc(cx, cy + 0.5, 1.8, 0, Math.PI * 2);
      ctx.fill();
      if (cuff) {
        // Glamorous shimmering gold ear-cuff!
        rect(ctx, cx - 4, cy - 1, 2, 3, '#fbbf24');
        rect(ctx, cx - 4, cy - 1, 1, 1, '#fef9c3');
      }
    };
    drawRoundFelineEar(-9, headY - 1, Boolean(pal.earCuff));
    drawRoundFelineEar(9, headY - 1 + twitchR, false);
  } else if (pal.earStyle === 'bunny') {
    // Long tall fluffy Angora rabbit ears with soft rounded tips!
    roundedPixelRect(ctx, -10, headY - 16, 6, 18, pal.fur, OUTLINE, pal.furLight);
    rect(ctx, -8, headY - 13, 2, 12, pal.innerEar);
    roundedPixelRect(ctx, 4, headY - 16 + twitchR, 6, 18, pal.fur, OUTLINE, pal.furLight);
    rect(ctx, 6, headY - 13 + twitchR, 2, 12, pal.innerEar);
    // Cute pink hair ribbons tied right at bunny ear bases!
    outlinedRect(ctx, -11, headY - 3, 5, 3, '#f472b6', OUTLINE, '#fbcfe8');
    outlinedRect(ctx, 6, headY - 3, 5, 3, '#f472b6', OUTLINE, '#fbcfe8');
  } else if (pal.earStyle === 'owl') {
    roundedPixelRect(ctx, -14, headY - 6, 6, 8, pal.furShade, OUTLINE, pal.fur);
    roundedPixelRect(ctx, 8, headY - 6 + twitchR, 6, 8, pal.furShade, OUTLINE, pal.fur);
  } else if (pal.earStyle === 'peacock') {
    // Ornate 3-stem golden feather crown tuft!
    const tuftStems = [
      { dx: -5, h: 10 },
      { dx: 0, h: 13 },
      { dx: 5, h: 10 },
    ];
    const tuftSway = Math.round(Math.sin(time * 4 + seed) * 0.8);
    for (const s of tuftStems) {
      rect(ctx, s.dx - 1 + tuftSway * 0.4, headY - s.h, 2, s.h + 2, '#0f766e');
      outlinedRect(ctx, s.dx - 2 + tuftSway, headY - s.h - 3, 4, 4, '#fbbf24', OUTLINE, '#fef08a');
      rect(ctx, s.dx - 1 + tuftSway, headY - s.h - 2, 2, 2, '#10b981');
    }
  } else if (pal.earStyle === 'hyena') {
    // Rounded spotted hyena ears + spiked dark charcoal mohawk crest!
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(-10, headY - 1, 5.2, 0, Math.PI * 2);
    ctx.arc(10, headY - 1 + twitchR, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.fur;
    ctx.beginPath();
    ctx.arc(-10, headY - 1, 4, 0, Math.PI * 2);
    ctx.arc(10, headY - 1 + twitchR, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.innerEar;
    ctx.beginPath();
    ctx.arc(-10, headY, 2.1, 0, Math.PI * 2);
    ctx.arc(10, headY + twitchR, 2.1, 0, Math.PI * 2);
    ctx.fill();
    // Scruffy charcoal mohawk
    roundedPixelRect(ctx, -5, headY - 8, 10, 9, '#1f2937', OUTLINE, '#4b5563');
    rect(ctx, -4, headY - 11, 3, 4, '#1f2937');
    rect(ctx, 1, headY - 12, 3, 5, '#1f2937');
  } else if (pal.earStyle === 'zombie') {
    // Jagged hound ears with distinctive missing tattered notch on right ear!
    roundedPixelRect(ctx, -13, headY - 10, 7, 12, pal.fur, OUTLINE, pal.furLight);
    rect(ctx, -11, headY - 7, 3, 6, pal.innerEar);
    roundedPixelRect(ctx, 6, headY - 9 + twitchR, 7, 11, pal.fur, OUTLINE, pal.furLight);
    rect(ctx, 8, headY - 6 + twitchR, 3, 5, pal.innerEar);
    // Tattered notch cut
    rect(ctx, 10, headY - 7 + twitchR, 4, 3, OUTLINE);
    rect(ctx, 11, headY - 7 + twitchR, 3, 2, '#1e293b');
  }
}

/**
 * Dynamic mood eyebrows driven by `actor.emote` and `actor.pose`,
 * styled cleanly for female (graceful arched) vs male (strong bold).
 */
function drawDynamicEyebrows(
  ctx: CanvasRenderingContext2D,
  pal: SpeciesPalette,
  actor: StoryRenderActor,
  eyeShift: number,
  headY: number
): void {
  if (actor.pose === 'sleep_desk') return;

  const browY = headY + 5;
  const isFemale = pal.gender === 'female';
  const browCol =
    pal.accessory === 'brows'
      ? '#ffffff'
      : pal.earStyle === 'hyena' || pal.earStyle === 'panther'
      ? '#111827'
      : pal.hairShade;

  const angry = actor.emote === 'anger' || actor.emote === 'pact';
  const worried =
    actor.emote === 'sweat' || actor.emote === 'heartbreak' || actor.pose === 'kneel_defeat';
  const surprised =
    actor.emote === 'shock' || actor.emote === 'idea' || actor.pose === 'shock_jump';
  const happy = actor.emote === 'sparkle' || actor.emote === 'music' || actor.pose === 'wave';

  // Signature Elder Shiba fluffy white grandpa eyebrows (dynamically tilted!)
  if (pal.accessory === 'brows') {
    const tilt = angry ? 1 : worried ? -1 : 0;
    outlinedRect(ctx, -10 + eyeShift, browY - 1 - (surprised ? 1 : 0), 7, 3, '#ffffff', OUTLINE);
    outlinedRect(ctx, 3 + eyeShift, browY - 1 - (surprised ? 1 : 0), 7, 3, '#ffffff', OUTLINE);
    if (tilt !== 0) {
      rect(ctx, -4 + eyeShift, browY + tilt, 2, 2, '#ffffff');
      rect(ctx, 2 + eyeShift, browY + tilt, 2, 2, '#ffffff');
    }
    return;
  }

  // Classic Shiba cream brow dots (for Shiba Hero & Shiba Friend) + expressive mood overlay
  if (pal.shibaMask) {
    rect(ctx, -7 + eyeShift, browY - 1, 3, 2, '#fffbeb');
    rect(ctx, 4 + eyeShift, browY - 1, 3, 2, '#fffbeb');
  }

  const h = isFemale ? 1 : 2;
  if (angry) {
    // Fierce inward-slanted V-brows (\ /)
    rect(ctx, -9 + eyeShift, browY - 1, 3, h, browCol);
    rect(ctx, -6 + eyeShift, browY, 3, h, browCol);
    rect(ctx, 6 + eyeShift, browY - 1, 3, h, browCol);
    rect(ctx, 3 + eyeShift, browY, 3, h, browCol);
  } else if (worried) {
    // Outward-drooping worried brows (/ \)
    rect(ctx, -9 + eyeShift, browY, 3, h, browCol);
    rect(ctx, -6 + eyeShift, browY - 1, 3, h, browCol);
    rect(ctx, 3 + eyeShift, browY - 1, 3, h, browCol);
    rect(ctx, 6 + eyeShift, browY, 3, h, browCol);
  } else if (surprised) {
    // High arched startled brows
    rect(ctx, -8 + eyeShift, browY - 2, 4, h, browCol);
    rect(ctx, 4 + eyeShift, browY - 2, 4, h, browCol);
  } else if (happy) {
    // Cheerful lifted arched brows
    rect(ctx, -8 + eyeShift, browY - 1, 4, h, browCol);
    rect(ctx, 4 + eyeShift, browY - 1, 4, h, browCol);
  } else if (pal.earStyle === 'hyena') {
    // Default mischievous angled hyena brows
    rect(ctx, -9 + eyeShift, browY, 5, 2, '#1f2937');
    rect(ctx, 4 + eyeShift, browY, 5, 2, '#1f2937');
  } else if (!pal.shibaMask) {
    // Calm gender-styled brows (delicate arc for female, strong straight bar for male)
    if (isFemale) {
      rect(ctx, -8 + eyeShift, browY, 4, 1, browCol);
      rect(ctx, 4 + eyeShift, browY, 4, 1, browCol);
    } else {
      rect(ctx, -9 + eyeShift, browY, 5, 2, browCol);
      rect(ctx, 4 + eyeShift, browY, 5, 2, browCol);
    }
  }
}

/**
 * Multi-layered expressive anime-pixel eyes with dual catchlights,
 * winged eyelashes on female cast, feline vertical slits on Panther/Leopard,
 * and glowing crimson-amber layered eyes on Zombie Hound!
 */
function drawEyes(
  ctx: CanvasRenderingContext2D,
  pal: SpeciesPalette,
  actor: StoryRenderActor,
  eyeShift: number,
  headY: number,
  time: number,
  seed: number
): void {
  const isFemale = pal.gender === 'female';
  const blink =
    Math.sin(time * 0.95 + seed * 3.1) > 0.972 &&
    actor.pose !== 'shock_jump' &&
    actor.pose !== 'sleep_desk';

  if (actor.pose === 'sleep_desk') {
    // Peaceful curved closed eyes
    rect(ctx, -8 + eyeShift, headY + 11, 5, 1, OUTLINE);
    rect(ctx, -7 + eyeShift, headY + 12, 3, 1, OUTLINE);
    rect(ctx, 3 + eyeShift, headY + 11, 5, 1, OUTLINE);
    rect(ctx, 4 + eyeShift, headY + 12, 3, 1, OUTLINE);
    return;
  }

  if (actor.pose === 'shock_jump') {
    // Comic wide startled white sclera eyes with pinprick pupils!
    outlinedRect(ctx, -9 + eyeShift, headY + 7, 6, 7, '#ffffff', OUTLINE);
    outlinedRect(ctx, 3 + eyeShift, headY + 7, 6, 7, '#ffffff', OUTLINE);
    rect(ctx, -7 + eyeShift, headY + 9, 2, 3, OUTLINE);
    rect(ctx, 5 + eyeShift, headY + 9, 2, 3, OUTLINE);
    return;
  }

  if (actor.pose === 'kneel_defeat') {
    // Comedic squished > < eyes + vertical forehead gloom lines
    rect(ctx, -8 + eyeShift, headY + 9, 4, 2, OUTLINE);
    rect(ctx, -6 + eyeShift, headY + 11, 3, 1, OUTLINE);
    rect(ctx, 4 + eyeShift, headY + 9, 4, 2, OUTLINE);
    rect(ctx, 3 + eyeShift, headY + 11, 3, 1, OUTLINE);
    rect(ctx, -10, headY + 2, 2, 5, '#475569');
    rect(ctx, -6, headY + 2, 2, 4, '#475569');
    rect(ctx, -2, headY + 2, 2, 5, '#475569');
    return;
  }

  if (blink) {
    rect(ctx, -8 + eyeShift, headY + 10, 5, 2, OUTLINE);
    rect(ctx, 3 + eyeShift, headY + 10, 5, 2, OUTLINE);
    if (isFemale) {
      // Crisp winged lash flick even on blink
      rect(ctx, -9 + eyeShift, headY + 9, 1, 1, OUTLINE);
      rect(ctx, 8 + eyeShift, headY + 9, 1, 1, OUTLINE);
    }
    return;
  }

  if (pal.earStyle === 'zombie') {
    // Glowing crimson-amber layered pixel eyes (concentric halos, zero blur!)
    drawLayeredHalo(ctx, -6 + eyeShift, headY + 10, 7, 6, 239, 68, 68, 0.42, 2);
    drawLayeredHalo(ctx, 5 + eyeShift, headY + 10, 7, 6, 239, 68, 68, 0.42, 2);
    rect(ctx, -8 + eyeShift, headY + 7, 5, 6, OUTLINE);
    rect(ctx, -7 + eyeShift, headY + 8, 3, 4, '#ef4444');
    rect(ctx, -6 + eyeShift, headY + 9, 2, 2, '#fbbf24');
    rect(ctx, 3 + eyeShift, headY + 7, 5, 6, OUTLINE);
    rect(ctx, 4 + eyeShift, headY + 8, 3, 4, '#ef4444');
    rect(ctx, 5 + eyeShift, headY + 9, 2, 2, '#fbbf24');
    return;
  }

  if (pal.felineSlit) {
    // Fierce golden-amber feline slit eyes (Black Panther 沈昭宁 & Leopard Boss!)
    const drawFelineEye = (ex: number, isLeft: boolean) => {
      rect(ctx, ex, headY + 7, 5, 5, OUTLINE);
      rect(ctx, ex + 1, headY + 8, 3, 3, pal.eye);
      rect(ctx, ex + 1, headY + 10, 3, 1, pal.eyeLight); // lower luminous amber rim
      rect(ctx, ex + 2, headY + 8, 1, 3, '#090714'); // sharp feline vertical slit pupil!
      rect(ctx, ex, headY + 7, 2, 1, '#ffffff'); // primary catchlight
      rect(ctx, ex + 3, headY + 10, 1, 1, '#fef9c3'); // secondary micro-sparkle
      if (isFemale) {
        // Glamorous sharp winged eyeliner flick on outer corners!
        if (isLeft) {
          rect(ctx, ex - 2, headY + 7, 2, 1, OUTLINE);
          rect(ctx, ex - 1, headY + 6, 1, 1, OUTLINE);
        } else {
          rect(ctx, ex + 5, headY + 7, 2, 1, OUTLINE);
          rect(ctx, ex + 5, headY + 6, 1, 1, OUTLINE);
        }
      }
    };
    drawFelineEye(-8 + eyeShift, true);
    drawFelineEye(3 + eyeShift, false);
    return;
  }

  // Elder Shiba warm crinkled smile when calm/happy
  if (
    pal.accessory === 'brows' &&
    actor.emote !== 'anger' &&
    actor.emote !== 'shock' &&
    actor.emote !== 'pact'
  ) {
    rect(ctx, -8 + eyeShift, headY + 10, 5, 2, OUTLINE);
    rect(ctx, -7 + eyeShift, headY + 9, 3, 1, OUTLINE);
    rect(ctx, 3 + eyeShift, headY + 10, 5, 2, OUTLINE);
    rect(ctx, 4 + eyeShift, headY + 9, 3, 1, OUTLINE);
    return;
  }

  // Multi-layered Guardian-Tales / Koi-density anime-pixel eyes with dual catchlights!
  const drawAnimeEye = (ex: number, isLeft: boolean) => {
    rect(ctx, ex, headY + 7, 5, 6, OUTLINE);
    rect(ctx, ex + 1, headY + 8, 3, 4, pal.eye);
    rect(ctx, ex + 1, headY + 11, 3, 1, pal.eyeLight); // lower iris glow
    rect(ctx, ex + 2, headY + 9, 1, 2, OUTLINE); // pupil depth
    rect(ctx, ex, headY + 7, 2, 2, '#ffffff'); // primary catchlight
    rect(ctx, ex + 3, headY + 11, 1, 1, '#ffffff'); // secondary micro-catchlight
    if (isFemale) {
      // Crisp curved upper winged eyelashes!
      rect(ctx, ex, headY + 6, 5, 1, OUTLINE);
      if (isLeft) {
        rect(ctx, ex - 2, headY + 7, 2, 1, OUTLINE);
        rect(ctx, ex - 1, headY + 6, 1, 1, OUTLINE);
      } else {
        rect(ctx, ex + 5, headY + 7, 2, 1, OUTLINE);
        rect(ctx, ex + 5, headY + 6, 1, 1, OUTLINE);
      }
    }
  };
  drawAnimeEye(-8 + eyeShift, true);
  drawAnimeEye(3 + eyeShift, false);
}

/**
 * Hair bangs, side-locks & head accessories framing the sculpted chibi face.
 */
function drawFrontHairAndHeadGear(
  ctx: CanvasRenderingContext2D,
  pal: SpeciesPalette,
  headY: number,
  dir: -1 | 1,
  eyeShift: number
): void {
  if (pal.hairStyle === 'panther_glam') {
    // Sleek side-swept dark-indigo bangs + glamorous cheek side-lock for 沈昭宁!
    rect(ctx, -11, headY + 1, 22, 4, pal.hairColor);
    rect(ctx, -9, headY + 4, 8, 2, pal.hairColor);
    rect(ctx, 2, headY + 4, 9, 3, pal.hairColor);
    rect(ctx, -7, headY + 2, 14, 1, pal.hairLight); // glossy sheen
    // Side-locks framing face cleanly
    outlinedRect(ctx, -13, headY + 6, 3, 13, pal.hairColor, OUTLINE, pal.hairLight);
    outlinedRect(ctx, 10, headY + 6, 3, 13, pal.hairColor, OUTLINE, pal.hairLight);
  } else if (pal.hairStyle === 'fox_long') {
    // Silvery-white swept bangs & soft cheek side-locks for 苏晴!
    rect(ctx, -11, headY + 1, 22, 3, pal.hairColor);
    rect(ctx, -8, headY + 3, 4, 3, pal.hairColor);
    rect(ctx, -1, headY + 3, 3, 2, pal.hairLight);
    rect(ctx, 4, headY + 3, 5, 3, pal.hairColor);
    rect(ctx, -13, headY + 8, 3, 11, pal.hairColor);
    rect(ctx, 10, headY + 8, 3, 11, pal.hairColor);
    rect(ctx, -12, headY + 9, 1, 6, pal.hairLight);
    rect(ctx, 11, headY + 9, 1, 6, pal.hairLight);
  } else if (pal.hairStyle === 'fox_updo') {
    // Graceful parted silver bangs + golden pearl & ruby hairpin!
    rect(ctx, -10, headY + 1, 20, 3, pal.hairColor);
    rect(ctx, -11, headY + 3, 5, 3, pal.hairColor);
    rect(ctx, 6, headY + 3, 5, 3, pal.hairColor);
  } else if (pal.hairStyle === 'princess_curls' || pal.hairStyle === 'bunny_curls') {
    // Fluffy princess bangs + cheek-framing ringlet locks
    rect(ctx, -11, headY + 1, 22, 4, pal.hairColor);
    rect(ctx, -9, headY + 2, 18, 1, pal.hairLight);
    rect(ctx, -13, headY + 7, 3, 12, pal.hairColor);
    rect(ctx, 10, headY + 7, 3, 12, pal.hairColor);
    if (pal.earStyle === 'fold_cat') {
      // Cute pink side ribbon hairbow
      outlinedRect(ctx, 5, headY - 1, 6, 3, '#f43f5e', OUTLINE, '#fecdd3');
    }
  } else if (pal.hairStyle === 'persian_coiffure') {
    rect(ctx, -11, headY + 1, 22, 3, pal.hairColor);
    rect(ctx, -9, headY + 2, 18, 1, '#ffffff');
    // Pearl hair ornament
    outlinedRect(ctx, 5, headY - 1, 5, 3, '#fef08a', OUTLINE, '#ffffff');
  } else if (pal.hairStyle === 'shiba_bob') {
    // Fluffy sporty bangs + cute sky-blue side hair-clip!
    rect(ctx, -10, headY + 1, 20, 3, pal.hairColor);
    rect(ctx, -12, headY + 9, 3, 8, pal.hairColor);
    rect(ctx, 9, headY + 9, 3, 8, pal.hairColor);
    outlinedRect(ctx, 4, headY + 1, 5, 2, '#38bdf8', OUTLINE, '#e0f2fe');
  } else if (pal.hairStyle === 'exec_slick') {
    // Slicked-back executive crown hair (Leopard Boss)
    rect(ctx, -11, headY, 22, 3, pal.hairColor);
    rect(ctx, -8, headY + 1, 12, 1, pal.hairLight);
  } else if (pal.hairStyle === 'peacock_crest') {
    // Swept noble sapphire bangs
    rect(ctx, -11, headY + 1, 22, 3, pal.hairColor);
    rect(ctx, -5, headY + 3, 10, 2, pal.hairLight);
  } else if (pal.hairStyle === 'wolf_blaze') {
    // Crisp silver wolf forehead blaze
    rect(ctx, -3, headY + 1, 6, 5, pal.furLight);
    rect(ctx, -1, headY + 5, 2, 3, pal.furLight);
  } else if (pal.hairStyle === 'shiba_spiky') {
    // Spiky energetic forehead fur tuft
    rect(ctx, -4, headY - 1, 8, 3, pal.hairColor);
    rect(ctx, -2, headY - 2, 4, 2, pal.hairLight);
  } else if (pal.hairStyle === 'elder_tuft') {
    // Soft silver-white crown tuft + dignified elder chin beard!
    rect(ctx, -5, headY - 1, 10, 3, '#ffffff');
    roundedPixelRect(ctx, -4, headY + 19, 8, 4, '#f8fafc', OUTLINE, '#ffffff');
  }

  // Graceful Golden Pearl Hairpin for Fox Mom
  if (pal.hairpin) {
    outlinedRect(ctx, 6, headY - 2, 6, 4, '#fbbf24', OUTLINE, '#fef9c3');
    rect(ctx, 8, headY - 1, 2, 2, '#f43f5e');
  }

  // Round Golden Spectacles for Owl Teacher
  if (pal.accessory === 'glasses') {
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-10 + eyeShift, headY + 6, 8, 8);
    ctx.strokeRect(2 + eyeShift, headY + 6, 8, 8);
    rect(ctx, -2 + eyeShift, headY + 9, 4, 1, '#fbbf24');
  }

  // Courier Owl Sky-Blue Cap (facing-aware visor brim!)
  if (pal.accessory === 'cap_bag') {
    roundedPixelRect(ctx, -14, headY - 4, 28, 7, '#0284c7', OUTLINE, '#38bdf8', '#0369a1');
    outlinedRect(ctx, dir > 0 ? -2 : -16, headY + 1, 18, 3, '#0369a1', OUTLINE);
    rect(ctx, -3, headY - 2, 6, 2, '#fef08a'); // express badge on cap front
  }
}

/**
 * Sculpted rounded Koi-Density chibi head with species cheek fur, muzzle/mask,
 * spots, dynamic eyes, eyebrows, blush, nose/beak, lip tint & talking mouth!
 */
function drawSculptedHead(
  ctx: CanvasRenderingContext2D,
  pal: SpeciesPalette,
  actor: StoryRenderActor,
  kin: ActorKinematics,
  time: number
): void {
  const { headY, dir, seed } = kin;
  const isFemale = pal.gender === 'female';
  const headW = isFemale ? 26 : 28;
  const headX = -headW / 2;

  // Lion lush scalloped mane behind head (drawn before ears & head!)
  if (pal.earStyle === 'lion') {
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(0, headY + 11, 19.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.arc(0, headY + 11, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.arc(0, headY + 10, 16, 0, Math.PI * 2);
    ctx.fill();
    // Warm sunlit mane ridge
    rect(ctx, -10, headY - 5, 20, 3, '#d97706');
  }

  // Species Ears (with subtle organic twitch!)
  drawSpeciesEars(ctx, pal, headY, actor.pose, time, seed);

  // Sculpted Stepped-Rounded Chibi Head Silhouette (never a sharp rectangle!)
  const rx = Math.round(headX);
  const ry = Math.round(headY);
  const rw = Math.round(headW);
  const rh = 22;
  // Stepped rounded outline (2px clipped corners)
  ctx.fillStyle = OUTLINE;
  ctx.fillRect(rx + 2, ry - 1, rw - 4, rh + 2);
  ctx.fillRect(rx, ry + 1, rw, rh - 2);
  ctx.fillRect(rx - 1, ry + 3, rw + 2, rh - 6);
  // Main fur fill
  ctx.fillStyle = pal.fur;
  ctx.fillRect(rx + 2, ry, rw - 4, rh);
  ctx.fillRect(rx, ry + 2, rw, rh - 4);
  // Crown specular fur sheen & lower jaw shade
  rect(ctx, rx + 4, ry, rw - 8, 2, pal.furLight);
  rect(ctx, rx + 3, ry + rh - 2, rw - 6, 2, pal.furShade);

  // Soft cheek fur tufts (extra fluffy on Persian/Fox/Wolf)
  const fluff = pal.earStyle === 'persian' ? 3 : 2;
  rect(ctx, rx - fluff, ry + 11, fluff + 1, 6, pal.fur);
  rect(ctx, rx + rw - 1, ry + 11, fluff + 1, 6, pal.fur);
  rect(ctx, rx - fluff, ry + 15, fluff, 2, pal.furShade);
  rect(ctx, rx + rw, ry + 15, fluff, 2, pal.furShade);

  // Species facial masks / muzzles / cheek markings
  if (pal.shibaMask) {
    // Signature Shiba Inu cream cheeks & jaw mask!
    rect(ctx, rx + 2, ry + 12, rw - 4, 9, pal.furLight);
    rect(ctx, rx + 6, ry + 10, rw - 12, 4, pal.furLight);
  } else if (pal.owlDisc) {
    // Classic Owl cream heart-shaped facial disc
    rect(ctx, rx + 3, ry + 5, rw - 6, 14, pal.furLight);
    rect(ctx, -1, ry + 5, 2, 4, pal.fur);
  } else if (pal.earStyle === 'fox') {
    // Dainty pointed fox muzzle bright highlight
    rect(ctx, -6, ry + 13, 12, 7, pal.furLight);
    rect(ctx, -4, ry + 11, 8, 3, pal.furLight);
  } else if (pal.earStyle === 'panther' && !pal.spotted) {
    // Sleek subtle dark-slate feline muzzle on Black Panther
    rect(ctx, -5, ry + 13, 10, 6, '#312c59');
  } else if (
    pal.earStyle === 'wolf' ||
    pal.earStyle === 'peacock' ||
    pal.earStyle === 'zombie' ||
    pal.spotted
  ) {
    rect(ctx, -9, ry + 12, 18, 8, pal.furLight);
  }

  // Leopard Rosettes / Hyena Charcoal Spots / Zombie Ice Cracks
  if (pal.spotted) {
    const spotCol = pal.earStyle === 'hyena' ? '#1f2937' : '#451a03';
    rect(ctx, -10, ry + 3, 3, 2, spotCol);
    rect(ctx, -3, ry + 2, 3, 2, spotCol);
    rect(ctx, 5, ry + 3, 3, 2, spotCol);
    rect(ctx, 9, ry + 7, 2, 2, spotCol);
    rect(ctx, -11, ry + 7, 2, 2, spotCol);
    if (pal.earStyle === 'hyena') {
      rect(ctx, -9, ry + 14, 2, 2, spotCol);
      rect(ctx, 7, ry + 15, 2, 2, spotCol);
    }
  } else if (pal.earStyle === 'zombie') {
    // Subtle pale-cyan frost fracture lines on cheek
    rect(ctx, -10, ry + 13, 3, 1, '#e0f2fe');
    rect(ctx, -8, ry + 14, 2, 2, '#67e8f9');
  }

  const eyeShift = dir * 2;

  // Dynamic Mood Eyebrows & Multi-Layered Expressive Eyes
  drawDynamicEyebrows(ctx, pal, actor, eyeShift, headY);
  drawEyes(ctx, pal, actor, eyeShift, headY, time, seed);

  // Rosy Cheeks (warmer/brighter on cheerful emotes & female cast)
  const cheekAlpha =
    actor.emote === 'sparkle' || actor.emote === 'music' || actor.pose === 'wave'
      ? 0.72
      : isFemale
      ? 0.62
      : 0.36;
  const cheekCol =
    pal.earStyle === 'panther'
      ? `rgba(244,63,94,${(cheekAlpha * 0.65).toFixed(2)})`
      : `rgba(244,114,182,${cheekAlpha.toFixed(2)})`;
  rect(ctx, -11 + eyeShift, headY + 13, 3, 2, cheekCol);
  rect(ctx, 8 + eyeShift, headY + 13, 3, 2, cheekCol);

  // Tiny anime cheek sweatdrop when emote === 'sweat'
  if (actor.emote === 'sweat') {
    const dropY = Math.round((time * 8) % 3);
    outlinedRect(ctx, -dir * 9, headY + 7 + dropY, 2, 4, '#38bdf8', '#0284c7');
  }

  // Nose / Avian Beak / Expressive Animated Mouth
  const talkingOpen = actor.isSpeaking && Math.floor(time * 10) % 2 === 0;
  if (pal.earStyle === 'owl' || pal.earStyle === 'peacock') {
    // Sculpted golden diamond beak
    outlinedRect(ctx, -2 + eyeShift, headY + 12, 4, 4, '#fbbf24', OUTLINE, '#fef08a');
    if (talkingOpen || actor.pose === 'shock_jump') {
      rect(ctx, -1 + eyeShift, headY + 15, 2, 2, '#b45309');
    }
  } else if (pal.earStyle === 'hyena') {
    rect(ctx, -2 + eyeShift, headY + 13, 4, 2, '#1f2937');
    // Mischievous toothy hyena grin!
    rect(ctx, -5 + eyeShift, headY + 16, 10, 2, OUTLINE);
    rect(ctx, -4 + eyeShift, headY + 16, 2, 2, '#ffffff');
    rect(ctx, 2 + eyeShift, headY + 16, 2, 2, '#ffffff');
  } else {
    // Dainty feline/fox nose vs bolder canine/lion nose
    const noseW = isFemale ? 3 : 4;
    const noseX = isFemale ? -1.5 : -2;
    const noseCol = pal.earStyle === 'panther' ? '#52525b' : '#1e1b4b';
    rect(ctx, noseX + eyeShift, headY + 13, noseW, 2, noseCol);

    // Expressive Mouth & Subtle Female Lip Tint
    if (actor.pose === 'shock_jump') {
      outlinedRect(ctx, -2 + eyeShift, headY + 16, 4, 3, '#e11d48', OUTLINE);
    } else if (talkingOpen) {
      rect(ctx, -2 + eyeShift, headY + 16, 4, 3, pal.lipColor || '#e11d48');
      rect(ctx, -1 + eyeShift, headY + 16, 2, 1, '#fecdd3');
    } else if (actor.pose === 'kneel_defeat' || actor.emote === 'heartbreak') {
      rect(ctx, -2 + eyeShift, headY + 17, 4, 1, '#64748b');
    } else if (actor.emote === 'sparkle' || actor.emote === 'music' || actor.pose === 'wave') {
      rect(ctx, -2 + eyeShift, headY + 16, 4, 2, pal.lipColor || '#fb7185');
      rect(ctx, -3 + eyeShift, headY + 15, 1, 1, OUTLINE);
      rect(ctx, 2 + eyeShift, headY + 15, 1, 1, OUTLINE);
    } else if (isFemale && pal.lipColor) {
      // Subtle tasteful 16+ feminine lip tint accent (especially iconic on 沈昭宁!)
      rect(ctx, -2 + eyeShift, headY + 16, 4, 1, pal.lipColor);
      rect(ctx, -1 + eyeShift, headY + 17, 2, 1, pal.lipColor);
    } else {
      rect(ctx, -1 + eyeShift, headY + 16, 2, 1, '#64748b');
    }
  }

  // Front Hair Bangs, Feminine Side-Locks & Head Gear
  drawFrontHairAndHeadGear(ctx, pal, headY, dir, eyeShift);
}

// ============================================================================
// Walking Footstep Dust Puffs (Crisp Layered Micro-Pixels)
// ============================================================================

function drawFootstepDust(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: -1 | 1,
  time: number,
  seed: number
): void {
  const trailDir = -dir;
  for (let i = 0; i < 3; i++) {
    const phase = (time * 3.8 + i * 0.33 + seed) % 1;
    const dx = trailDir * (7 + phase * 15) + Math.sin(phase * 6 + i) * 1.5;
    const dy = 1 - phase * 6;
    const alpha = (1 - phase) * 0.58;
    const size = phase < 0.45 ? 4 : phase < 0.78 ? 3 : 2;
    ctx.fillStyle = `rgba(241, 232, 214, ${alpha.toFixed(2)})`;
    ctx.fillRect(Math.round(x + dx - size / 2), Math.round(y + dy - size / 2), size, size);
    if (size >= 3) {
      ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.75).toFixed(2)})`;
      ctx.fillRect(Math.round(x + dx - 1), Math.round(y + dy - 1), 1, 1);
    }
  }
}

// ============================================================================
// EXPORT 1: drawKoiActorBody
// ============================================================================

export function drawKoiActorBody(
  ctx: CanvasRenderingContext2D,
  actor: StoryRenderActor,
  time: number
): void {
  const pal = SPECIES_PALETTES[actor.species] ?? SPECIES_PALETTES.snow_fox;
  const outfitMain = actor.outfitColor || pal.outfit;
  const outfitDark = shadeHexColor(outfitMain, 0.7);
  const outfitLight = shadeHexColor(outfitMain, 1.24);
  const kin = computeActorKinematics(actor, time);

  // 1. Ground Contact Shadow (subtly tightens when jumping high)
  const liftScale = clamp(1 - Math.max(0, kin.totalLift) * 0.016, 0.68, 1.05);
  const shadowRx = (actor.pose === 'kneel_defeat' ? 18 : pal.gender === 'female' ? 14 : 15) * liftScale;
  ctx.fillStyle = 'rgba(15,10,30,0.42)';
  ctx.beginPath();
  ctx.ellipse(kin.x, kin.y + 2, shadowRx, 4.8 * liftScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. Active Speaker Golden Ground Aura (layered concentric halos, zero blur!)
  if (actor.isSpeaking) {
    const pulse = 0.88 + 0.12 * Math.sin(time * 5.2);
    drawLayeredHalo(ctx, kin.x, kin.y + 2, 23 * pulse, 8.2 * pulse, 251, 191, 36, 0.38, 3);
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.72)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(kin.x, kin.y + 2, 18 * pulse, 5.8 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 3. Zombie Hound Icy Paw Mist (layered frost halo + rising frost vapor pixels)
  if (pal.earStyle === 'zombie') {
    drawLayeredHalo(ctx, kin.x, kin.y + 1, 20, 7, 103, 232, 249, 0.25, 3);
    for (let i = 0; i < 6; i++) {
      const mx = kin.x - 14 + ((i * 6 + Math.sin(time * 2.4 + i) * 5) % 28);
      const my = kin.y + 2 - ((time * 10 + i * 5) % 14);
      rect(
        ctx,
        mx,
        my,
        2,
        2,
        i % 2 === 0 ? 'rgba(165,243,252,0.8)' : 'rgba(204,251,241,0.68)'
      );
    }
  }

  // 4. Walking Footstep Dust Puffs (when walking or horizontal/vertical speed > 12 px/s)
  if (actor.walking || kin.speed > 12) {
    drawFootstepDust(ctx, kin.x, kin.y + 1, kin.dir, time, kin.seed);
  }

  // 5. Squash-and-Stretch + Subtle Velocity Lean anchored at foot pivot (x, y - totalLift)
  ctx.save();
  ctx.translate(kin.x, Math.round(kin.y - kin.totalLift));
  if (kin.lean !== 0) {
    ctx.rotate(kin.lean);
  }
  if (kin.sx !== 1 || kin.sy !== 1) {
    ctx.scale(kin.sx, kin.sy);
  }

  // Back-to-Front Layered Koi-Density Rig:
  // Tail -> Flowing Back Hair -> Locked Legs/Footwear -> Gendered Torso/Outfit -> Locked Arms/Props -> Sculpted Head
  drawTail(ctx, pal, (-kin.dir) as -1 | 1, kin.isWalking, time, kin.seed);
  drawBackHair(ctx, pal, kin.headY, kin.dir, kin.walkCycle, time, kin.seed);
  drawLegsAndFootwear(ctx, pal, actor.pose, kin.walkCycle, outfitDark);
  drawTorsoAndOutfit(
    ctx,
    pal,
    outfitMain,
    outfitLight,
    outfitDark,
    Boolean(actor.outfitColor),
    kin.dir,
    time,
    kin.seed
  );
  drawArmsAndProps(ctx, pal, actor, outfitMain, outfitLight, kin.dir, kin.isWalking, kin.walkCycle, time);
  drawSculptedHead(ctx, pal, actor, kin, time);

  ctx.restore();
}

// ============================================================================
// Guardian-Tales Animated Emote Bubble (Zero Blur, Crisp Rounded Pixel Craft)
// ============================================================================

function drawEmoteBubble(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  emote: StoryEmoteId,
  time: number
): void {
  const bob = Math.sin(time * 6.5) * 2.1;
  const bx = Math.round(cx);
  const by = Math.round(cy + bob);

  const isPact = emote === 'pact';
  const bg = isPact ? '#2e1065' : '#fffdf7';
  const border = isPact ? '#e879f9' : OUTLINE;
  const topHi = isPact ? '#7e22ce' : '#ffffff';
  const botSh = isPact ? '#1e0b42' : '#f1e7d5';

  // Crisp stepped rounded speech bubble
  roundedPixelRect(ctx, bx - 12, by - 11, 24, 19, bg, border, topHi, botSh);
  // Speech pointer tail
  rect(ctx, bx - 2, by + 8, 4, 3, border);
  rect(ctx, bx - 1, by + 8, 2, 2, bg);

  switch (emote) {
    case 'shock': {
      const pop = Math.abs(Math.sin(time * 13)) * 2.2;
      rect(ctx, bx - 2, by - 8 - pop * 0.5, 4, 9, '#ef4444');
      rect(ctx, bx - 2, by + 3, 4, 3, '#ef4444');
      rect(ctx, bx - 1, by - 7 - pop * 0.4, 1, 4, '#fecaca');
      // Subtle shock side accent ticks
      if (pop > 1.1) {
        rect(ctx, bx - 8, by - 5, 2, 1, '#f97316');
        rect(ctx, bx + 6, by - 5, 2, 1, '#f97316');
      }
      break;
    }
    case 'sweat': {
      const drop = (time * 14) % 7;
      outlinedRect(ctx, bx - 6, by - 7 + drop * 0.5, 4, 6, '#38bdf8', '#0284c7');
      rect(ctx, bx - 5, by - 6 + drop * 0.5, 1, 2, '#e0f2fe');
      outlinedRect(ctx, bx + 2, by - 5 + ((drop + 3) % 7) * 0.5, 4, 6, '#38bdf8', '#0284c7');
      rect(ctx, bx + 3, by - 4 + ((drop + 3) % 7) * 0.5, 1, 2, '#e0f2fe');
      break;
    }
    case 'anger': {
      const pulse = Math.sin(time * 11) > 0 ? 1 : 0;
      const c = '#dc2626';
      rect(ctx, bx - 6 - pulse, by - 3, 12 + pulse * 2, 2, c);
      rect(ctx, bx - 6 - pulse, by + 1, 12 + pulse * 2, 2, c);
      rect(ctx, bx - 3, by - 7 - pulse, 2, 12 + pulse * 2, c);
      rect(ctx, bx + 1, by - 7 - pulse, 2, 12 + pulse * 2, c);
      break;
    }
    case 'idea': {
      const glow = 0.85 + 0.15 * Math.sin(time * 9);
      drawLayeredHalo(ctx, bx, by - 2, 12 * glow, 12 * glow, 251, 191, 36, 0.38, 2);
      roundedPixelRect(ctx, bx - 4, by - 7, 8, 8, '#fde047', '#b45309', '#ffffff');
      rect(ctx, bx - 2, by + 2, 4, 3, '#64748b');
      // Animated radiating idea rays
      const rOff = Math.floor(time * 6) % 2;
      rect(ctx, bx, by - 10 - rOff, 1, 2, '#f59e0b');
      rect(ctx, bx - 8 - rOff, by - 4, 2, 1, '#f59e0b');
      rect(ctx, bx + 6 + rOff, by - 4, 2, 1, '#f59e0b');
      break;
    }
    case 'heartbreak': {
      const split = Math.sin(time * 6.5) * 1.3;
      rect(ctx, bx - 7 - split, by - 6, 5, 5, '#ec4899');
      rect(ctx, bx - 5 - split, by - 1, 4, 4, '#ec4899');
      rect(ctx, bx + 2 + split, by - 6, 5, 5, '#ec4899');
      rect(ctx, bx + 1 + split, by - 1, 4, 4, '#ec4899');
      rect(ctx, bx - 1, by - 5, 2, 9, '#1e1b4b'); // jagged crack
      break;
    }
    case 'sparkle': {
      const rot = Math.floor(time * 6.5) % 2;
      const drawStar = (sx: number, sy: number, r: number, col: string) => {
        rect(ctx, sx - r, sy, r * 2 + 1, 1, col);
        rect(ctx, sx, sy - r, 1, r * 2 + 1, col);
      };
      drawStar(bx - 3, by - 2, 3 + rot, '#f59e0b');
      drawStar(bx + 5, by - 5, 2 - rot * 0.5, '#fbbf24');
      drawStar(bx + 4, by + 3, 2, '#38bdf8');
      break;
    }
    case 'music': {
      const m1 = Math.sin(time * 8) * 2;
      const m2 = Math.cos(time * 8) * 2;
      rect(ctx, bx - 6, by - 6 + m1, 2, 8, '#7c3aed');
      rect(ctx, bx - 8, by + m1, 4, 3, '#7c3aed');
      rect(ctx, bx + 3, by - 7 + m2, 2, 8, '#ec4899');
      rect(ctx, bx + 1, by - 1 + m2, 4, 3, '#ec4899');
      rect(ctx, bx - 5, by - 6 + m1, 9, 2, '#7c3aed');
      break;
    }
    case 'pact': {
      const jit = Math.sin(time * 32) > 0 ? 1 : -1;
      rect(ctx, bx - 1 + jit, by - 8, 4, 4, '#f43f5e');
      rect(ctx, bx - 4 - jit, by - 4, 7, 3, '#e879f9');
      rect(ctx, bx - 1 + jit, by - 1, 5, 3, '#f43f5e');
      rect(ctx, bx - 3, by + 2, 4, 4, '#c084fc');
      break;
    }
    default:
      break;
  }
}

// ============================================================================
// EXPORT 2: drawKoiActorOverlay (Layer 5 — Strictly On Top of Props & Weather)
// ============================================================================

export function drawKoiActorOverlay(
  ctx: CanvasRenderingContext2D,
  actor: StoryRenderActor,
  time: number
): void {
  const pal = SPECIES_PALETTES[actor.species] ?? SPECIES_PALETTES.snow_fox;
  const kin = computeActorKinematics(actor, time);
  const headWorldY = Math.round(kin.y - kin.totalLift + kin.headY);

  // 1. Floating Zzz for sleep_desk pose
  if (actor.pose === 'sleep_desk') {
    for (let i = 0; i < 3; i++) {
      const p = (time * 0.65 + i * 0.33) % 1;
      const zx = kin.x + 12 + p * 12 + Math.sin(time * 3 + i) * 3;
      const zy = headWorldY - 4 - p * 26;
      drawPixelTextOutlined(
        ctx,
        i === 2 ? 'Z' : 'z',
        zx,
        zy,
        '#bae6fd',
        8 + i * 2,
        'center',
        OUTLINE
      );
    }
  }

  // 2. Animated Guardian-Tales Emote Bubble (clears tall rabbit ears & peacock crown!)
  if (actor.emote && actor.emote !== 'none') {
    const earClearance =
      pal.earStyle === 'bunny' ? 7 : pal.earStyle === 'peacock' ? 5 : pal.earStyle === 'fox' ? 2 : 0;
    drawEmoteBubble(ctx, kin.x, headWorldY - 22 - earClearance, actor.emote, time);
  }

  // 3. Crisp Stepped Rounded Nameplate Pill below feet
  const label = actor.name;
  ctx.save();
  ctx.font = 'bold 9px "Microsoft YaHei", "PingFang SC", monospace';
  const tw = Math.ceil(ctx.measureText(label).width);
  const pillW = Math.max(36, tw + (actor.isSpeaking ? 16 : 12));
  const pillH = 13;
  const pillX = Math.round(kin.x - pillW / 2);
  const pillY = Math.round(kin.y + 6);

  const borderCol = actor.isSpeaking
    ? '#fbbf24'
    : actor.isPlayer
    ? '#38bdf8'
    : '#475569';
  const topHighlight = actor.isSpeaking
    ? 'rgba(254, 240, 138, 0.7)'
    : actor.isPlayer
    ? 'rgba(125, 211, 252, 0.4)'
    : 'rgba(148, 163, 184, 0.25)';

  // Stepped rounded nameplate pill
  ctx.fillStyle = borderCol;
  ctx.fillRect(pillX, pillY - 1, pillW, pillH + 2);
  ctx.fillRect(pillX - 1, pillY, pillW + 2, pillH);
  ctx.fillStyle = actor.isSpeaking ? 'rgba(28, 18, 44, 0.92)' : 'rgba(15, 10, 28, 0.84)';
  ctx.fillRect(pillX, pillY, pillW, pillH);
  // Subtle inner golden/sky top rim highlight
  ctx.fillStyle = topHighlight;
  ctx.fillRect(pillX + 1, pillY, pillW - 2, 1);

  if (actor.isSpeaking) {
    // Subtle pulsing golden diamond pips flanking speaker name
    const blinkPip = Math.sin(time * 7.5) > -0.2 ? '#fef08a' : '#f59e0b';
    rect(ctx, pillX + 3, pillY + 6, 2, 2, blinkPip);
    rect(ctx, pillX + pillW - 5, pillY + 6, 2, 2, blinkPip);
  }

  ctx.fillStyle = actor.isSpeaking ? '#fef08a' : actor.isPlayer ? '#e0f2fe' : '#f1f5f9';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, kin.x, pillY + 7);
  ctx.restore();
}
