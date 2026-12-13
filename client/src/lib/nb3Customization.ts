import type {
  AccessoryType,
  CharacterConfig,
  CharacterSpecies,
  HairStyle,
  OutfitStyle,
  PetConfig,
  PetOutfit,
  PetSpecies,
} from './character';
import { PET_SPECIES_OPTIONS } from './character';

export interface Nb3SpeciesAnchor {
  headTopY: number;
  eyeY: number;
  neckY: number;
  waistY: number;
  footY: number;
  cx: number;
  /** Native NB3 default hex colors (used both for species button defaults & dirty-check skip) */
  nativeHair: string;
  nativeSkin: string;
  nativeOutfit: string;
  nativePants: string;
  nativeOutfitStyle: OutfitStyle;
  nativeAccessory: AccessoryType;
  /** Native RGB samples used to identify hair/fur vs muzzle/skin in the head band */
  srcHairHex: string;
  srcOutfitHex: string;
  srcPantsHex: string;
}

export const SPECIES_NB3_ANCHORS: Readonly<Record<CharacterSpecies, Nb3SpeciesAnchor>> = {
  human: {
    headTopY: 4,
    eyeY: 13,
    neckY: 20,
    waistY: 41,
    footY: 58,
    cx: 33,
    nativeHair: '#3b2214',
    nativeSkin: '#fed7aa',
    nativeOutfit: '#f59e0b',
    nativePants: '#334155',
    nativeOutfitStyle: 'sweater',
    nativeAccessory: 'scarf',
    srcHairHex: '#9a533e',
    srcOutfitHex: '#f4e4bf',
    srcPantsHex: '#364567',
  },
  fox: {
    headTopY: 7,
    eyeY: 16,
    neckY: 23,
    waistY: 42,
    footY: 59,
    cx: 35,
    nativeHair: '#ea580c',
    nativeSkin: '#fff7ed',
    nativeOutfit: '#ef4444',
    nativePants: '#334155',
    nativeOutfitStyle: 'hoodie',
    nativeAccessory: 'scarf',
    srcHairHex: '#f96d16',
    srcOutfitHex: '#dd2624',
    srcPantsHex: '#3b528c',
  },
  cat: {
    headTopY: 5,
    eyeY: 14,
    neckY: 21,
    waistY: 41,
    footY: 58,
    cx: 34,
    nativeHair: '#f8fafc',
    nativeSkin: '#fbcfe8',
    nativeOutfit: '#ec4899',
    nativePants: '#334155',
    nativeOutfitStyle: 'hoodie',
    nativeAccessory: 'none',
    srcHairHex: '#fff4e0',
    srcOutfitHex: '#f27669',
    srcPantsHex: '#3a486b',
  },
  bunny: {
    headTopY: 4,
    eyeY: 14,
    neckY: 23,
    waistY: 41,
    footY: 58,
    cx: 32,
    nativeHair: '#f8fafc',
    nativeSkin: '#fbcfe8',
    nativeOutfit: '#0ea5e9',
    nativePants: '#b45309',
    nativeOutfitStyle: 'overalls',
    nativeAccessory: 'none',
    srcHairHex: '#faeed2',
    srcOutfitHex: '#36a2d8',
    srcPantsHex: '#904933',
  },
  wolf: {
    headTopY: 5,
    eyeY: 13,
    neckY: 21,
    waistY: 41,
    footY: 58,
    cx: 35,
    nativeHair: '#94a3b8',
    nativeSkin: '#f1f5f9',
    nativeOutfit: '#3b82f6',
    nativePants: '#334155',
    nativeOutfitStyle: 'cyber',
    nativeAccessory: 'goggles',
    srcHairHex: '#becfdd',
    srcOutfitHex: '#4538c5',
    srcPantsHex: '#434959',
  },
  bear: {
    headTopY: 5,
    eyeY: 14,
    neckY: 21,
    waistY: 41,
    footY: 58,
    cx: 33,
    nativeHair: '#b45309',
    nativeSkin: '#fde68a',
    nativeOutfit: '#10b981',
    nativePants: '#334155',
    nativeOutfitStyle: 'plaid',
    nativeAccessory: 'none',
    srcHairHex: '#da8a46',
    srcOutfitHex: '#466711',
    srcPantsHex: '#6d4532',
  },
  panda: {
    headTopY: 5,
    eyeY: 14,
    neckY: 21,
    waistY: 41,
    footY: 58,
    cx: 32,
    nativeHair: '#f8fafc',
    nativeSkin: '#f1f5f9',
    nativeOutfit: '#84cc16',
    nativePants: '#334155',
    nativeOutfitStyle: 'hoodie',
    nativeAccessory: 'none',
    srcHairHex: '#f8f4e7',
    srcOutfitHex: '#e7bb8c',
    srcPantsHex: '#525c6a',
  },
  dragon: {
    headTopY: 5,
    eyeY: 13,
    neckY: 20,
    waistY: 41,
    footY: 58,
    cx: 35,
    nativeHair: '#10b981',
    nativeSkin: '#fef08a',
    nativeOutfit: '#3b82f6',
    nativePants: '#3b82f6',
    nativeOutfitStyle: 'cloak',
    nativeAccessory: 'none',
    srcHairHex: '#40b6a3',
    srcOutfitHex: '#244ed4',
    srcPantsHex: '#244ed4',
  },
  deer: {
    headTopY: 6,
    eyeY: 14,
    neckY: 20,
    waistY: 41,
    footY: 59,
    cx: 34,
    nativeHair: '#b45309',
    nativeSkin: '#fed7aa',
    nativeOutfit: '#10b981',
    nativePants: '#334155',
    nativeOutfitStyle: 'cloak',
    nativeAccessory: 'none',
    srcHairHex: '#e9a363',
    srcOutfitHex: '#89ac76',
    srcPantsHex: '#764a40',
  },
};

export interface Nb3PetAnchor {
  headTopY: number;
  eyeY: number;
  neckY: number;
  backY: number;
  cx: number;
  srcFurHex: string;
}

export const PET_NB3_ANCHORS: Readonly<Record<PetSpecies, Nb3PetAnchor>> = {
  cat: { headTopY: 16, eyeY: 23, neckY: 29, backY: 31, cx: 24, srcFurHex: '#f2aa56' },
  shiba: { headTopY: 13, eyeY: 21, neckY: 28, backY: 30, cx: 24, srcFurHex: '#eca95b' },
  bunny: { headTopY: 15, eyeY: 23, neckY: 29, backY: 31, cx: 23, srcFurHex: '#fbf3e5' },
  fox: { headTopY: 8, eyeY: 17, neckY: 26, backY: 29, cx: 25, srcFurHex: '#f07f38' },
  duck: { headTopY: 4, eyeY: 14, neckY: 25, backY: 29, cx: 24, srcFurHex: '#ffe140' },
  dragon: { headTopY: 6, eyeY: 15, neckY: 25, backY: 29, cx: 26, srcFurHex: '#4fb777' },
  panda: { headTopY: 7, eyeY: 17, neckY: 26, backY: 29, cx: 24, srcFurHex: '#f6f0de' },
  penguin: { headTopY: 13, eyeY: 20, neckY: 27, backY: 30, cx: 23, srcFurHex: '#253145' },
};

// =========================================================================
// Color Math Helpers (Luminance-Preserving NB3 4-Stop Shading Recolor!)
// =========================================================================
function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [128, 128, 128];
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rf = r / 255;
  const gf = g / 255;
  const bf = b / 255;
  const max = Math.max(rf, gf, bf);
  const min = Math.min(rf, gf, bf);
  const d = max - min;
  let h = 0;
  if (d > 1e-5) {
    if (max === rf) h = ((gf - bf) / d + (gf < bf ? 6 : 0)) / 6;
    else if (max === gf) h = ((bf - rf) / d + 2) / 6;
    else h = ((rf - gf) / d + 4) / 6;
  }
  const s = max <= 1e-5 ? 0 : d / max;
  return [h, s, max];
}

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const hh = ((h % 1) + 1) % 1;
  const i = Math.floor(hh * 6);
  const f = hh * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  let r = v;
  let g = t;
  let b = p;
  switch (i % 6) {
    case 0: r = v; g = t; b = p; break;
    case 1: r = q; g = v; b = p; break;
    case 2: r = p; g = v; b = t; break;
    case 3: r = p; g = q; b = v; break;
    case 4: r = t; g = p; b = v; break;
    case 5: r = v; g = p; b = q; break;
  }
  return [
    Math.max(0, Math.min(255, Math.round(r * 255))),
    Math.max(0, Math.min(255, Math.round(g * 255))),
    Math.max(0, Math.min(255, Math.round(b * 255))),
  ];
}

function rgbLum(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function hueDist(h1: number, h2: number): number {
  const d = Math.abs(h1 - h2);
  return Math.min(d, 1 - d);
}

/**
 * Remaps a source NB3 pixel's luminance onto the target hex color while preserving
 * rich Studio-64 highlight/midtone/shadow shading (slight cool shift in shadows, warm lift in highlights).
 */
function recolorPixelPreserveShade(
  srcLum: number,
  targetHex: string,
  refMidLum = 148
): [number, number, number] {
  const [tr, tg, tb] = hexToRgb(targetHex);
  const [th, ts, tv] = rgbToHsv(tr, tg, tb);
  // Relative shading factor in [0.46 .. 1.32]
  const shadeRatio = Math.max(0.46, Math.min(1.32, srcLum / Math.max(48, refMidLum)));
  const hueShift = shadeRatio < 0.85 ? -0.025 * (0.85 - shadeRatio) : 0.02 * (shadeRatio - 1);
  const nextV = Math.max(0.18, Math.min(0.99, tv * (0.35 + 0.68 * shadeRatio)));
  // Keep white/near-white pale targets clean without over-saturating; keep dark targets readable
  const nextS =
    ts < 0.14
      ? ts * (shadeRatio < 0.85 ? 1.25 : 0.9)
      : Math.max(0.08, Math.min(1, ts * (shadeRatio < 0.85 ? 1.14 : shadeRatio > 1.12 ? 0.84 : 1)));
  return hsvToRgb(th + hueShift, nextS, nextV);
}

function sameHex(a?: string, b?: string): boolean {
  return (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();
}

// =========================================================================
// Crisp 1px-Outlined Studio-64 Character Accessories & Outfit Details
// =========================================================================
function pRect(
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

function drawBackWings64(
  ctx: CanvasRenderingContext2D,
  cx: number,
  neckY: number,
  frameIdx: number
) {
  const flap = frameIdx % 4 === 1 || frameIdx % 4 === 2 ? -1 : 0;
  const wy = neckY + 4 + flap;
  // Left & right luminous angel wings behind torso (1px slate outline + ice-blue shading + pure white feathers)
  for (const side of [-1, 1] as const) {
    const bx = side < 0 ? cx - 17 : cx + 7;
    // Outer silhouette outline
    pRect(ctx, bx, wy, 10, 4, '#334155');
    pRect(ctx, side < 0 ? bx + 1 : bx, wy + 4, 9, 4, '#334155');
    pRect(ctx, side < 0 ? bx + 3 : bx, wy + 8, 7, 3, '#334155');
    // Feather fill (white top + sky tint lower feathers)
    pRect(ctx, bx + 1, wy + 1, 8, 2, '#ffffff');
    pRect(ctx, side < 0 ? bx + 2 : bx + 1, wy + 3, 7, 2, '#e0f2fe');
    pRect(ctx, side < 0 ? bx + 3 : bx + 1, wy + 5, 6, 2, '#bae6fd');
    pRect(ctx, side < 0 ? bx + 4 : bx + 1, wy + 7, 5, 2, '#ffffff');
    pRect(ctx, side < 0 ? bx + 4 : bx + 1, wy + 9, 4, 1, '#93c5fd');
  }
}

function drawHumanHairAccent64(
  ctx: CanvasRenderingContext2D,
  style: HairStyle,
  hairColor: string,
  cx: number,
  headTopY: number,
  eyeY: number
) {
  if (style === 'short') return;
  const [r, g, b] = hexToRgb(hairColor);
  const dark = `rgb(${Math.round(r * 0.58)},${Math.round(g * 0.58)},${Math.round(b * 0.58)})`;
  const hi = `rgb(${Math.min(255, Math.round(r * 1.2 + 18))},${Math.min(255, Math.round(g * 1.2 + 18))},${Math.min(255, Math.round(b * 1.2 + 18))})`;

  if (style === 'ahoge') {
    const ay = Math.max(0, headTopY - 3);
    pRect(ctx, cx - 2, ay, 5, 4, '#1f1618');
    pRect(ctx, cx - 1, ay + 1, 3, 3, hairColor);
    pRect(ctx, cx, ay, 2, 1, hi);
  } else if (style === 'twintails') {
    for (const side of [-1, 1] as const) {
      const tx = side < 0 ? cx - 12 : cx + 8;
      pRect(ctx, tx, eyeY - 2, 5, 11, '#1f1618');
      pRect(ctx, tx + 1, eyeY - 1, 3, 9, hairColor);
      pRect(ctx, tx + 1, eyeY, 2, 3, hi);
      pRect(ctx, tx + 1, eyeY + 6, 3, 2, dark);
      // Cute ribbon tie
      pRect(ctx, tx + 1, eyeY - 2, 3, 2, '#f43f5e');
    }
  } else if (style === 'curly') {
    for (const side of [-1, 1] as const) {
      const tx = side < 0 ? cx - 11 : cx + 7;
      pRect(ctx, tx, eyeY - 1, 5, 6, '#1f1618');
      pRect(ctx, tx + 1, eyeY, 3, 4, hairColor);
      pRect(ctx, tx + 1, eyeY, 2, 2, hi);
    }
  } else if (style === 'bob') {
    for (const side of [-1, 1] as const) {
      const tx = side < 0 ? cx - 10 : cx + 7;
      pRect(ctx, tx, eyeY + 1, 4, 6, '#1f1618');
      pRect(ctx, tx + 1, eyeY + 2, 2, 4, hairColor);
      pRect(ctx, tx + 1, eyeY + 4, 2, 2, dark);
    }
  }
}

function drawOutfitDetail64(
  ctx: CanvasRenderingContext2D,
  style: OutfitStyle,
  nativeStyle: OutfitStyle,
  outfitColor: string,
  cx: number,
  neckY: number,
  waistY: number
) {
  if (style === nativeStyle) return;
  const ty = neckY + 3;
  if (style === 'overalls') {
    // Crisp overall straps + golden brass buttons
    pRect(ctx, cx - 5, ty, 2, 9, '#1e293b');
    pRect(ctx, cx + 3, ty, 2, 9, '#1e293b');
    pRect(ctx, cx - 4, ty + 1, 1, 7, '#3b82f6');
    pRect(ctx, cx + 4, ty + 1, 1, 7, '#3b82f6');
    pRect(ctx, cx - 5, ty + 7, 2, 2, '#facc15');
    pRect(ctx, cx + 3, ty + 7, 2, 2, '#facc15');
  } else if (style === 'cloak') {
    // Royal mantle shoulder trim + gold clasp
    pRect(ctx, cx - 8, ty, 16, 4, '#1e1b2e');
    pRect(ctx, cx - 7, ty + 1, 14, 2, outfitColor);
    pRect(ctx, cx - 2, ty + 1, 4, 3, '#1e1b2e');
    pRect(ctx, cx - 1, ty + 1, 2, 2, '#fde047');
  } else if (style === 'plaid') {
    // Subtle dark woven plaid grid over chest
    ctx.fillStyle = 'rgba(20, 14, 18, 0.32)';
    ctx.fillRect(cx - 5, ty + 4, 10, 1);
    ctx.fillRect(cx - 5, ty + 8, 10, 1);
    ctx.fillRect(cx - 2, ty + 2, 1, 9);
    ctx.fillRect(cx + 2, ty + 2, 1, 9);
  } else if (style === 'sweater') {
    // Cozy cream ribbed V-collar & hem
    pRect(ctx, cx - 4, ty, 8, 3, '#fef3c7');
    pRect(ctx, cx - 2, ty + 2, 4, 2, '#fde68a');
    pRect(ctx, cx - 6, waistY - 2, 12, 2, '#fef3c7');
  } else if (style === 'cyber') {
    // Glowing cyan cyber chest core & shoulder light strips
    pRect(ctx, cx - 3, ty + 4, 6, 5, '#0f172a');
    pRect(ctx, cx - 2, ty + 5, 4, 3, '#06b6d4');
    pRect(ctx, cx - 1, ty + 5, 2, 2, '#cffafe');
    pRect(ctx, cx - 7, ty + 2, 2, 4, '#22d3ee');
    pRect(ctx, cx + 5, ty + 2, 2, 4, '#22d3ee');
  } else if (style === 'hoodie') {
    // Crisp white hoodie drawstrings + collar fold
    pRect(ctx, cx - 3, ty + 1, 1, 5, '#f8fafc');
    pRect(ctx, cx + 2, ty + 1, 1, 5, '#f8fafc');
  }
}

function drawFrontAccessory64(
  ctx: CanvasRenderingContext2D,
  acc: AccessoryType,
  anchor: Nb3SpeciesAnchor,
  frameIdx: number
) {
  if (acc === 'none' || acc === 'wings') return;
  const cx = anchor.cx;
  const topY = anchor.headTopY;
  const eyeY = anchor.eyeY;
  const neckY = anchor.neckY;
  const flutter = frameIdx % 4 === 1 || frameIdx % 4 === 2 ? 1 : 0;

  switch (acc) {
    case 'glasses': {
      // Crisp 1px pixel spectacles right over eyes
      pRect(ctx, cx - 7, eyeY - 2, 6, 5, '#1e293b');
      pRect(ctx, cx + 1, eyeY - 2, 6, 5, '#1e293b');
      pRect(ctx, cx - 1, eyeY, 2, 1, '#1e293b');
      ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
      ctx.fillRect(cx - 6, eyeY - 1, 4, 3);
      ctx.fillRect(cx + 2, eyeY - 1, 4, 3);
      pRect(ctx, cx - 5, eyeY - 1, 1, 1, '#ffffff');
      pRect(ctx, cx + 3, eyeY - 1, 1, 1, '#ffffff');
      break;
    }
    case 'goggles': {
      // Cyber glowing teal/amber goggles resting across forehead
      const gy = Math.max(2, eyeY - 5);
      pRect(ctx, cx - 8, gy, 16, 5, '#0f172a');
      pRect(ctx, cx - 7, gy + 1, 6, 3, '#06b6d4');
      pRect(ctx, cx + 1, gy + 1, 6, 3, '#06b6d4');
      pRect(ctx, cx - 6, gy + 1, 2, 1, '#ecfeff');
      pRect(ctx, cx + 2, gy + 1, 2, 1, '#ecfeff');
      pRect(ctx, cx - 1, gy + 2, 2, 1, '#fbbf24');
      break;
    }
    case 'crown': {
      const cy = Math.max(0, topY - 3);
      pRect(ctx, cx - 5, cy + 2, 10, 4, '#29170b');
      pRect(ctx, cx - 5, cy, 2, 3, '#29170b');
      pRect(ctx, cx - 1, cy - 1, 3, 4, '#29170b');
      pRect(ctx, cx + 3, cy, 2, 3, '#29170b');
      pRect(ctx, cx - 4, cy + 3, 8, 2, '#f59e0b');
      pRect(ctx, cx - 4, cy + 1, 1, 2, '#fde047');
      pRect(ctx, cx, cy, 1, 3, '#fde047');
      pRect(ctx, cx + 3, cy + 1, 1, 2, '#fde047');
      pRect(ctx, cx - 1, cy + 3, 2, 2, '#ef4444'); // ruby gem
      break;
    }
    case 'bow': {
      const by = Math.max(1, topY + 1);
      const bx = cx - 4;
      pRect(ctx, bx - 4, by, 10, 5, '#4c0519');
      pRect(ctx, bx - 3, by + 1, 3, 3, '#fb7185');
      pRect(ctx, bx + 2, by + 1, 3, 3, '#fb7185');
      pRect(ctx, bx, by + 1, 2, 3, '#f43f5e');
      pRect(ctx, bx - 2, by + 1, 1, 1, '#ffe4e6');
      pRect(ctx, bx + 3, by + 1, 1, 1, '#ffe4e6');
      break;
    }
    case 'flower': {
      const fy = Math.max(0, topY);
      const fx = cx + 4;
      pRect(ctx, fx - 2, fy, 5, 5, '#3b2214');
      pRect(ctx, fx - 1, fy, 3, 1, '#fef08a');
      pRect(ctx, fx - 1, fy + 4, 3, 1, '#fef08a');
      pRect(ctx, fx - 2, fy + 1, 1, 3, '#fef08a');
      pRect(ctx, fx + 2, fy + 1, 1, 3, '#fef08a');
      pRect(ctx, fx - 1, fy + 1, 3, 3, '#ffffff');
      pRect(ctx, fx, fy + 2, 1, 1, '#f59e0b');
      pRect(ctx, fx + 2, fy + 4, 2, 1, '#22c55e');
      break;
    }
    case 'wizardHat': {
      const hy = Math.max(0, topY - 4);
      // Brim
      pRect(ctx, cx - 9, hy + 6, 18, 3, '#0f172a');
      pRect(ctx, cx - 8, hy + 7, 16, 1, '#312e81');
      // Cone
      pRect(ctx, cx - 6, hy + 3, 12, 4, '#0f172a');
      pRect(ctx, cx - 5, hy + 4, 10, 2, '#4338ca');
      pRect(ctx, cx - 4, hy + 1, 8, 3, '#0f172a');
      pRect(ctx, cx - 3, hy + 2, 6, 2, '#4f46e5');
      pRect(ctx, cx - 1, hy, 4, 2, '#6366f1');
      // Gold band + star buckle
      pRect(ctx, cx - 5, hy + 5, 10, 1, '#f59e0b');
      pRect(ctx, cx - 1, hy + 5, 2, 2, '#fde047');
      break;
    }
    case 'headphones': {
      const hy = Math.max(0, topY - 1);
      // Headband
      pRect(ctx, cx - 8, hy, 16, 2, '#0f172a');
      pRect(ctx, cx - 6, hy, 12, 1, '#38bdf8');
      // Earcups
      pRect(ctx, cx - 10, eyeY - 3, 4, 7, '#0f172a');
      pRect(ctx, cx + 6, eyeY - 3, 4, 7, '#0f172a');
      pRect(ctx, cx - 9, eyeY - 2, 2, 5, '#0ea5e9');
      pRect(ctx, cx + 7, eyeY - 2, 2, 5, '#0ea5e9');
      pRect(ctx, cx - 9, eyeY - 1, 1, 2, '#bae6fd');
      pRect(ctx, cx + 8, eyeY - 1, 1, 2, '#bae6fd');
      break;
    }
    case 'catphones': {
      const hy = Math.max(0, topY - 2);
      // Neon cat-ear headband
      pRect(ctx, cx - 8, hy + 2, 16, 2, '#1e1b4b');
      pRect(ctx, cx - 7, hy, 3, 3, '#1e1b4b');
      pRect(ctx, cx + 4, hy, 3, 3, '#1e1b4b');
      pRect(ctx, cx - 6, hy + 1, 1, 2, '#f472b6');
      pRect(ctx, cx + 5, hy + 1, 1, 2, '#f472b6');
      pRect(ctx, cx - 6, hy + 2, 12, 1, '#c084fc');
      // Glowing earcups
      pRect(ctx, cx - 10, eyeY - 3, 4, 7, '#1e1b4b');
      pRect(ctx, cx + 6, eyeY - 3, 4, 7, '#1e1b4b');
      pRect(ctx, cx - 9, eyeY - 2, 2, 5, '#ec4899');
      pRect(ctx, cx + 7, eyeY - 2, 2, 5, '#ec4899');
      pRect(ctx, cx - 9, eyeY - 1, 1, 2, '#22d3ee');
      pRect(ctx, cx + 8, eyeY - 1, 1, 2, '#22d3ee');
      break;
    }
    case 'scarf': {
      // Cozy red knitted scarf with gently fluttering tail
      pRect(ctx, cx - 7, neckY, 14, 4, '#450a0a');
      pRect(ctx, cx - 6, neckY + 1, 12, 2, '#ef4444');
      pRect(ctx, cx - 4, neckY + 1, 8, 1, '#fca5a5');
      // Fluttering scarf tail
      pRect(ctx, cx + 2 + flutter, neckY + 3, 4, 6, '#450a0a');
      pRect(ctx, cx + 3 + flutter, neckY + 4, 2, 4, '#dc2626');
      pRect(ctx, cx + 3 + flutter, neckY + 7, 2, 1, '#fde047');
      break;
    }
  }
}

// =========================================================================
// Crisp 1px-Outlined Cozy-48 Pet Outfits
// =========================================================================
function drawPetBackWings48(
  ctx: CanvasRenderingContext2D,
  anchor: Nb3PetAnchor,
  frameIdx: number
) {
  const flap = frameIdx % 2 === 1 ? -1 : 0;
  const wy = anchor.backY - 5 + flap;
  for (const side of [-1, 1] as const) {
    const bx = side < 0 ? anchor.cx - 13 : anchor.cx + 6;
    pRect(ctx, bx, wy, 7, 4, '#334155');
    pRect(ctx, side < 0 ? bx + 1 : bx, wy + 4, 6, 3, '#334155');
    pRect(ctx, bx + 1, wy + 1, 5, 2, '#ffffff');
    pRect(ctx, side < 0 ? bx + 2 : bx + 1, wy + 3, 4, 2, '#bae6fd');
  }
}

function drawPetFrontOutfit48(
  ctx: CanvasRenderingContext2D,
  outfit: PetOutfit,
  anchor: Nb3PetAnchor,
  frameIdx: number
) {
  if (outfit === 'none' || outfit === 'wings') return;
  const cx = anchor.cx;
  const topY = anchor.headTopY;
  const eyeY = anchor.eyeY;
  const neckY = anchor.neckY;
  const bob = frameIdx % 2 === 1 ? 1 : 0;

  switch (outfit) {
    case 'scarf':
      pRect(ctx, cx - 6, neckY, 12, 4, '#450a0a');
      pRect(ctx, cx - 5, neckY + 1, 10, 2, '#ef4444');
      pRect(ctx, cx + 2, neckY + 3, 4, 4 + bob, '#450a0a');
      pRect(ctx, cx + 3, neckY + 4, 2, 2 + bob, '#dc2626');
      break;
    case 'bowtie':
      pRect(ctx, cx - 4, neckY, 8, 4, '#4c0519');
      pRect(ctx, cx - 3, neckY + 1, 2, 2, '#f43f5e');
      pRect(ctx, cx + 1, neckY + 1, 2, 2, '#f43f5e');
      pRect(ctx, cx - 1, neckY + 1, 2, 2, '#fda4af');
      break;
    case 'crown': {
      const cy = Math.max(0, topY - 3);
      pRect(ctx, cx - 4, cy + 1, 8, 4, '#29170b');
      pRect(ctx, cx - 3, cy + 2, 6, 2, '#f59e0b');
      pRect(ctx, cx - 3, cy, 1, 2, '#fde047');
      pRect(ctx, cx, cy, 1, 2, '#fde047');
      pRect(ctx, cx + 2, cy, 1, 2, '#fde047');
      pRect(ctx, cx - 1, cy + 2, 2, 1, '#ef4444');
      break;
    }
    case 'hat':
    case 'tophat': {
      const hy = Math.max(0, topY - 5);
      pRect(ctx, cx - 6, hy + 4, 12, 2, '#0f172a');
      pRect(ctx, cx - 4, hy, 8, 5, '#0f172a');
      pRect(ctx, cx - 3, hy + 1, 6, 3, outfit === 'hat' ? '#4338ca' : '#334155');
      pRect(ctx, cx - 3, hy + 3, 6, 1, outfit === 'hat' ? '#fbbf24' : '#ef4444');
      break;
    }
    case 'shades':
      pRect(ctx, cx - 6, eyeY - 1, 12, 4, '#09090b');
      pRect(ctx, cx - 5, eyeY, 4, 2, '#1e293b');
      pRect(ctx, cx + 1, eyeY, 4, 2, '#1e293b');
      pRect(ctx, cx - 4, eyeY, 1, 1, '#38bdf8');
      pRect(ctx, cx + 2, eyeY, 1, 1, '#38bdf8');
      break;
    case 'backpack':
      pRect(ctx, cx - 8, anchor.backY - 2, 7, 8, '#3b2214');
      pRect(ctx, cx - 7, anchor.backY - 1, 5, 6, '#d97706');
      pRect(ctx, cx - 7, anchor.backY - 1, 5, 2, '#f59e0b');
      pRect(ctx, cx - 5, anchor.backY + 1, 2, 2, '#fde047');
      break;
  }
}

// =========================================================================
// Cached Offscreen Sheet Builders (60fps Zero-Overhead Playback!)
// =========================================================================
const MAX_CACHE_ENTRIES = 48;
const customSheetCache = new Map<string, HTMLCanvasElement>();

function putCache(key: string, canvas: HTMLCanvasElement) {
  if (customSheetCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = customSheetCache.keys().next().value;
    if (oldest) customSheetCache.delete(oldest);
  }
  customSheetCache.set(key, canvas);
}

/**
 * Checks whether the player's CharacterConfig differs from the species' pristine NB3 defaults.
 * If identical, we return `null` so `drawNb3Sprite` renders the raw NB3 image directly!
 */
export function needsCharacterCustomization(config: CharacterConfig): boolean {
  const a = SPECIES_NB3_ANCHORS[config.species];
  if (!a) return false;
  return (
    !sameHex(config.hairColor, a.nativeHair) ||
    !sameHex(config.skinColor, a.nativeSkin) ||
    !sameHex(config.outfitColor, a.nativeOutfit) ||
    !sameHex(config.pantsColor, a.nativePants) ||
    config.outfitStyle !== a.nativeOutfitStyle ||
    (config.accessory !== 'none' && config.accessory !== a.nativeAccessory) ||
    (config.species === 'human' && config.hairStyle !== 'short')
  );
}

export function getCustomizedNb3CharacterCanvas(
  baseImg: HTMLImageElement,
  config: CharacterConfig,
  variant: 'walk' | 'actions'
): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || !baseImg.complete || baseImg.naturalWidth <= 0) {
    return null;
  }
  if (!needsCharacterCustomization(config)) return null;

  const anchor = SPECIES_NB3_ANCHORS[config.species];
  const key = [
    'char',
    variant,
    config.species,
    config.hairStyle,
    config.hairColor,
    config.skinColor,
    config.outfitStyle,
    config.outfitColor,
    config.pantsColor,
    config.accessory,
    baseImg.naturalWidth,
  ].join('|');

  const hit = customSheetCache.get(key);
  if (hit) return hit;

  const w = baseImg.naturalWidth;
  const h = baseImg.naturalHeight;
  const cell = 64;
  const nFrames = Math.max(1, Math.floor(w / cell));

  // Step 1: Recolor base NB3 pixels per zone (preserving dark 1px outlines & eyes!)
  const recolorCanvas = document.createElement('canvas');
  recolorCanvas.width = w;
  recolorCanvas.height = h;
  const rctx = recolorCanvas.getContext('2d', { willReadFrequently: true });
  if (!rctx) return null;
  rctx.imageSmoothingEnabled = false;
  rctx.drawImage(baseImg, 0, 0);

  const hairChanged = !sameHex(config.hairColor, anchor.nativeHair);
  const skinChanged = !sameHex(config.skinColor, anchor.nativeSkin);
  const outfitChanged = !sameHex(config.outfitColor, anchor.nativeOutfit);
  const pantsChanged = !sameHex(config.pantsColor, anchor.nativePants);

  if (hairChanged || skinChanged || outfitChanged || pantsChanged) {
    const imgData = rctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    const [shR, shG, shB] = hexToRgb(anchor.srcHairHex);
    const [srcHairH, srcHairS] = rgbToHsv(shR, shG, shB);
    const [soR, soG, soB] = hexToRgb(anchor.srcOutfitHex);
    const [srcOutH, srcOutS] = rgbToHsv(soR, soG, soB);
    const [spR, spG, spB] = hexToRgb(anchor.srcPantsHex);
    const [srcPantH, srcPantS] = rgbToHsv(spR, spG, spB);

    for (let f = 0; f < nFrames; f++) {
      const fx0 = f * cell;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < cell; x++) {
          const idx = (y * w + (fx0 + x)) * 4;
          const a = data[idx + 3];
          if (a < 128) continue;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const lum = rgbLum(r, g, b);
          // Never recolor crisp dark 1px outlines or deep black pupils!
          if (lum < 58) continue;

          const [ph, ps, pv] = rgbToHsv(r, g, b);

          // 1) HEAD / HAIR / FUR BAND (also tail protruding left x <= anchor.cx - 11 on torso/lower)
          const isTailPixel = y > anchor.neckY + 2 && y < anchor.footY - 4 && x <= anchor.cx - 11;
          if (y <= anchor.neckY + 1 || isTailPixel) {
            // Preserve crisp pure-white eye sclera / sparkle pixels right at eye band!
            const isEyeWhite =
              !isTailPixel &&
              y >= anchor.eyeY - 2 &&
              y <= anchor.eyeY + 2 &&
              x >= anchor.cx - 6 &&
              x <= anchor.cx + 7 &&
              ps < 0.14 &&
              pv > 0.88;
            if (isEyeWhite) continue;

            // Detect whether pixel is primary hair/fur vs light muzzle/face skin
            const matchesHair =
              srcHairS < 0.16
                ? ps < 0.24 && lum > 135
                : hueDist(ph, srcHairH) < 0.14 && ps > 0.18;

            const isFaceMuzzleBand =
              !isTailPixel &&
              y >= anchor.eyeY - 1 &&
              y <= anchor.neckY &&
              x >= anchor.cx - 7 &&
              x <= anchor.cx + 8;

            if (hairChanged && (matchesHair || isTailPixel || y < anchor.eyeY - 2)) {
              const [nr, ng, nb] = recolorPixelPreserveShade(lum, config.hairColor, 152);
              data[idx] = nr;
              data[idx + 1] = ng;
              data[idx + 2] = nb;
            } else if (skinChanged && isFaceMuzzleBand && !matchesHair) {
              const [nr, ng, nb] = recolorPixelPreserveShade(lum, config.skinColor, 198);
              data[idx] = nr;
              data[idx + 1] = ng;
              data[idx + 2] = nb;
            }
            continue;
          }

          // 2) TORSO / OUTFIT BAND
          if (y > anchor.neckY + 1 && y <= anchor.waistY) {
            if (outfitChanged) {
              const matchesOutfit =
                srcOutS < 0.16
                  ? ps < 0.28
                  : hueDist(ph, srcOutH) < 0.16 && ps > 0.14;
              // Recolor main outfit fabric (or center chest pixels) while preserving fur paws/straps
              const isCenterChest = x >= anchor.cx - 8 && x <= anchor.cx + 8 && ps > 0.12;
              if (matchesOutfit || isCenterChest) {
                const [nr, ng, nb] = recolorPixelPreserveShade(lum, config.outfitColor, 146);
                data[idx] = nr;
                data[idx + 1] = ng;
                data[idx + 2] = nb;
              }
            }
            continue;
          }

          // 3) PANTS / LOWER OUTFIT BAND (keep shoes/boots at bottom 4px intact!)
          if (y > anchor.waistY && y <= anchor.footY - 4) {
            if (pantsChanged) {
              const matchesPants =
                srcPantS < 0.18 ? true : hueDist(ph, srcPantH) < 0.20;
              if (matchesPants && x >= anchor.cx - 10 && x <= anchor.cx + 10) {
                const [nr, ng, nb] = recolorPixelPreserveShade(lum, config.pantsColor, 128);
                data[idx] = nr;
                data[idx + 1] = ng;
                data[idx + 2] = nb;
              }
            }
          }
        }
      }
    }
    rctx.putImageData(imgData, 0, 0);
  }

  // Step 2: Composite back wings -> recolored NB3 body -> outfit details, hair accents & front accessories!
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return recolorCanvas;
  ctx.imageSmoothingEnabled = false;

  const drawAcc = config.accessory !== 'none' && config.accessory !== anchor.nativeAccessory;

  for (let f = 0; f < nFrames; f++) {
    const fx = f * cell;
    // Slight vertical bob matching Studio-64 idle/walk rhythm
    const bobY = variant === 'walk' && (f === 1 || f === 5 || f === 9 || f === 10) ? 1 : 0;

    ctx.save();
    ctx.beginPath();
    ctx.rect(fx, 0, cell, cell);
    ctx.clip();
    ctx.translate(fx, 0);

    // Layer A: Back Angel Wings (behind body!)
    if (drawAcc && config.accessory === 'wings') {
      drawBackWings64(ctx, anchor.cx, anchor.neckY + bobY, f);
    }

    // Layer B: Recolored NB3 Studio-64 frame
    ctx.drawImage(recolorCanvas, fx, 0, cell, cell, 0, 0, cell, cell);

    // Layer C: Outfit Style detail accent (overalls/cloak/plaid/sweater/cyber/hoodie)
    drawOutfitDetail64(
      ctx,
      config.outfitStyle,
      anchor.nativeOutfitStyle,
      config.outfitColor,
      anchor.cx,
      anchor.neckY + bobY,
      anchor.waistY + bobY
    );

    // Layer D: Human Hair Style accent (ahoge/twintails/curly/bob)
    if (config.species === 'human' && config.hairStyle !== 'short') {
      drawHumanHairAccent64(
        ctx,
        config.hairStyle,
        config.hairColor,
        anchor.cx,
        anchor.headTopY + bobY,
        anchor.eyeY + bobY
      );
    }

    // Layer E: Front Headgear / Glasses / Scarf / Headphones / Crown / Bow
    if (drawAcc && config.accessory !== 'wings') {
      drawFrontAccessory64(
        ctx,
        config.accessory,
        {
          ...anchor,
          headTopY: anchor.headTopY + bobY,
          eyeY: anchor.eyeY + bobY,
          neckY: anchor.neckY + bobY,
        },
        f
      );
    }

    ctx.restore();
  }

  putCache(key, out);
  return out;
}

export function needsPetCustomization(config: PetConfig): boolean {
  const meta = PET_SPECIES_OPTIONS.find((p) => p.id === config.species);
  if (!meta) return config.outfit !== 'none';
  return (
    config.outfit !== 'none' ||
    !sameHex(config.furColor, meta.defaultFur) ||
    !sameHex(config.accentColor, meta.defaultAccent)
  );
}

export function getCustomizedNb3PetCanvas(
  baseImg: HTMLImageElement,
  config: PetConfig
): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || !baseImg.complete || baseImg.naturalWidth <= 0) {
    return null;
  }
  if (!needsPetCustomization(config)) return null;

  const anchor = PET_NB3_ANCHORS[config.species];
  const meta = PET_SPECIES_OPTIONS.find((p) => p.id === config.species);
  const key = [
    'pet',
    config.species,
    config.furColor,
    config.accentColor,
    config.outfit,
    baseImg.naturalWidth,
  ].join('|');

  const hit = customSheetCache.get(key);
  if (hit) return hit;

  const w = baseImg.naturalWidth;
  const h = baseImg.naturalHeight;
  const cell = 48;
  const nFrames = Math.max(1, Math.floor(w / cell));

  const recolorCanvas = document.createElement('canvas');
  recolorCanvas.width = w;
  recolorCanvas.height = h;
  const rctx = recolorCanvas.getContext('2d', { willReadFrequently: true });
  if (!rctx) return null;
  rctx.imageSmoothingEnabled = false;
  rctx.drawImage(baseImg, 0, 0);

  const furChanged = meta ? !sameHex(config.furColor, meta.defaultFur) : false;
  const accentChanged = meta ? !sameHex(config.accentColor, meta.defaultAccent) : false;

  if (furChanged || accentChanged) {
    const imgData = rctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const [sfR, sfG, sfB] = hexToRgb(anchor.srcFurHex);
    const [srcFurH, srcFurS] = rgbToHsv(sfR, sfG, sfB);

    for (let f = 0; f < nFrames; f++) {
      const fx0 = f * cell;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < cell; x++) {
          const idx = (y * w + (fx0 + x)) * 4;
          if (data[idx + 3] < 128) continue;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const lum = rgbLum(r, g, b);
          if (lum < 56) continue;

          const [ph, ps, pv] = rgbToHsv(r, g, b);
          // Protect tiny white eye sparkle
          if (y >= anchor.eyeY - 2 && y <= anchor.eyeY + 2 && ps < 0.12 && pv > 0.90) continue;

          const isMainFur =
            srcFurS < 0.18
              ? ps < 0.22 && lum > 130
              : hueDist(ph, srcFurH) < 0.16 && ps > 0.16;

          if (furChanged && isMainFur) {
            const [nr, ng, nb] = recolorPixelPreserveShade(lum, config.furColor, 160);
            data[idx] = nr;
            data[idx + 1] = ng;
            data[idx + 2] = nb;
          } else if (accentChanged && !isMainFur && y >= anchor.eyeY + 2) {
            const [nr, ng, nb] = recolorPixelPreserveShade(lum, config.accentColor, 195);
            data[idx] = nr;
            data[idx + 1] = ng;
            data[idx + 2] = nb;
          }
        }
      }
    }
    rctx.putImageData(imgData, 0, 0);
  }

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return recolorCanvas;
  ctx.imageSmoothingEnabled = false;

  for (let f = 0; f < nFrames; f++) {
    const fx = f * cell;
    ctx.save();
    ctx.beginPath();
    ctx.rect(fx, 0, cell, cell);
    ctx.clip();
    ctx.translate(fx, 0);

    if (config.outfit === 'wings') {
      drawPetBackWings48(ctx, anchor, f);
    }
    ctx.drawImage(recolorCanvas, fx, 0, cell, cell, 0, 0, cell, cell);
    if (config.outfit !== 'none' && config.outfit !== 'wings') {
      drawPetFrontOutfit48(ctx, config.outfit, anchor, f);
    }
    ctx.restore();
  }

  putCache(key, out);
  return out;
}
