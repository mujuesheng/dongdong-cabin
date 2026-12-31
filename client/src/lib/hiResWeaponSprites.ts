/**
 * Koi-Fish-Grade Native 2x In-Hand Weapon Sprite Renderer (ALL 509 Weapons!)
 * -------------------------------------------------------------------------
 * Renders every weapon at 2x native sub-pixel density (`ctx.scale(0.5, 0.5)`)
 * with crisp 1px dark outlines, metallic bevels, fuller grooves, wrapped hilts,
 * inlaid gems, AND deterministic per-weapon silhouette ornaments & live elemental
 * idle animations so NO two weapons look like flat color-swaps!
 *
 * Strictly ZERO ctx.shadowBlur for silky 60fps performance.
 */

import type { FurryWeaponDef } from './furryWeapons';
import {
  hashWeaponSeed,
  resolveMeacElementTheme,
  type MeacElementTheme,
} from './meacSlashEngine';

const RAINBOW_COLS = [
  '#ff4d6d',
  '#fb923c',
  '#facc15',
  '#4ade80',
  '#38bdf8',
  '#a855f7',
] as const;

function px(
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

function outlinedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  outline = '#0b1120',
  highlight?: string
) {
  px(ctx, x - 1, y - 1, w + 2, h + 2, outline);
  px(ctx, x, y, w, h, fill);
  if (highlight && h >= 3) {
    px(ctx, x, y, w, Math.max(1, Math.floor(h * 0.34)), highlight);
  }
}

/** Draws a unique per-weapon crossguard / collar / crest ornament at 2x koi-fish pixel density! */
function drawWeaponSignatureCrest(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  seed: number,
  theme: MeacElementTheme,
  mainCol: string,
  accentCol: string,
  trimCol: string,
  now: number
) {
  const crestKind = seed % 8;
  const dark = '#0b1120';

  if (crestKind === 0) {
    // Cute Furry Cat/Fox-Ear Guard with pink inner ears!
    px(ctx, gx - 2, gy - 12, 6, 5, dark);
    px(ctx, gx - 1, gy - 11, 4, 4, trimCol);
    px(ctx, gx, gy - 10, 2, 2, '#f472b6');
    px(ctx, gx - 2, gy + 7, 6, 5, dark);
    px(ctx, gx - 1, gy + 7, 4, 4, trimCol);
    px(ctx, gx, gy + 8, 2, 2, '#f472b6');
  } else if (crestKind === 1) {
    // Swept Angel / Feather Wing Guard
    px(ctx, gx - 3, gy - 13, 8, 5, dark);
    px(ctx, gx - 2, gy - 12, 6, 3, '#f8fafc');
    px(ctx, gx + 1, gy - 14, 4, 3, accentCol);
    px(ctx, gx - 3, gy + 8, 8, 5, dark);
    px(ctx, gx - 2, gy + 9, 6, 3, '#f8fafc');
    px(ctx, gx + 1, gy + 11, 4, 3, accentCol);
  } else if (crestKind === 2) {
    // Curved Dragon / Wolf-Fang Prongs
    px(ctx, gx, gy - 12, 8, 3, dark);
    px(ctx, gx + 1, gy - 11, 6, 2, accentCol);
    px(ctx, gx + 6, gy - 10, 3, 2, '#ffffff');
    px(ctx, gx, gy + 9, 8, 3, dark);
    px(ctx, gx + 1, gy + 9, 6, 2, accentCol);
    px(ctx, gx + 6, gy + 8, 3, 2, '#ffffff');
  } else if (crestKind === 3) {
    // Diamond Crystal Crown & Inlaid Core Gem
    px(ctx, gx - 2, gy - 10, 5, 20, dark);
    px(ctx, gx - 1, gy - 9, 3, 18, trimCol);
    px(ctx, gx - 2, gy - 3, 5, 6, dark);
    px(ctx, gx - 1, gy - 2, 3, 4, mainCol);
    px(ctx, gx, gy - 1, 2, 2, '#ffffff');
  } else if (crestKind === 4) {
    // Sakura / Botanical Leaf Collar
    const petalCol = theme === 'nature' ? '#4ade80' : '#f472b6';
    px(ctx, gx - 2, gy - 10, 6, 6, dark);
    px(ctx, gx - 1, gy - 9, 4, 4, petalCol);
    px(ctx, gx, gy - 8, 2, 2, '#ffffff');
    px(ctx, gx - 2, gy + 4, 6, 6, dark);
    px(ctx, gx - 1, gy + 5, 4, 4, petalCol);
    px(ctx, gx, gy + 6, 2, 2, '#ffffff');
  } else if (crestKind === 5) {
    // Twin Lightning / Cyber Fin Coils
    const glow = Math.floor(now / 120) % 2 === 0 ? '#ffffff' : accentCol;
    px(ctx, gx - 2, gy - 11, 6, 4, dark);
    px(ctx, gx - 1, gy - 10, 4, 2, glow);
    px(ctx, gx - 2, gy + 7, 6, 4, dark);
    px(ctx, gx - 1, gy + 8, 4, 2, glow);
  } else if (crestKind === 6) {
    // Cute Paw-Pad Medallion Emblem
    px(ctx, gx - 3, gy - 5, 7, 10, dark);
    px(ctx, gx - 2, gy - 4, 5, 8, trimCol);
    px(ctx, gx - 1, gy - 2, 3, 4, mainCol);
    px(ctx, gx, gy - 1, 2, 2, accentCol);
  } else {
    // Crescent Moon Ring Collar
    px(ctx, gx - 2, gy - 11, 5, 22, dark);
    px(ctx, gx - 1, gy - 10, 3, 20, trimCol);
    px(ctx, gx + 1, gy - 11, 4, 3, accentCol);
    px(ctx, gx + 1, gy + 8, 4, 3, accentCol);
  }
}

/** Draws per-weapon live elemental idle VFX at 2x pixel density (petals, sparks, frost, runes, chalk)! */
function drawWeaponLiveElementalAura(
  ctx: CanvasRenderingContext2D,
  tipX: number,
  tipY: number,
  theme: MeacElementTheme,
  rarity: FurryWeaponDef['rarity'],
  mainCol: string,
  accentCol: string,
  seed: number,
  now: number
) {
  const isLegendary = rarity === 'legendary';
  const isEpic = rarity === 'epic';
  const count = isLegendary ? 4 : isEpic ? 3 : rarity === 'fine' ? 2 : 1;

  for (let i = 0; i < count; i++) {
    const phase = now * 0.0045 + i * ((Math.PI * 2) / count) + (seed % 11);
    const orbitR = isLegendary ? 15 : 11;
    const mx = Math.round(tipX + Math.cos(phase) * orbitR);
    const my = Math.round(tipY + Math.sin(phase) * (orbitR * 0.72));

    if (theme === 'flame') {
      px(ctx, mx - 1, my - 3, 3, 5, '#fb923c');
      px(ctx, mx, my - 2, 2, 3, '#fef08a');
    } else if (theme === 'frost') {
      px(ctx, mx - 3, my, 6, 1, '#7dd3fc');
      px(ctx, mx, my - 3, 1, 6, '#7dd3fc');
      px(ctx, mx, my, 1, 1, '#ffffff');
    } else if (theme === 'lightning') {
      if (Math.floor(now / 70 + i) % 2 === 0) {
        px(ctx, mx - 2, my - 1, 4, 1, '#fef08a');
        px(ctx, mx + 1, my, 3, 1, '#ffffff');
      }
    } else if (theme === 'sakura') {
      px(ctx, mx - 2, my - 1, 4, 3, '#f472b6');
      px(ctx, mx - 1, my - 1, 2, 1, '#fbcfe8');
    } else if (theme === 'stationery') {
      const cols = ['#ffffff', '#f472b6', '#38bdf8', '#facc15'];
      px(ctx, mx - 1, my - 1, 3, 3, cols[(i + seed) % cols.length]);
    } else if (theme === 'music') {
      px(ctx, mx - 2, my + 1, 3, 2, accentCol);
      px(ctx, mx, my - 3, 1, 5, '#ffffff');
      px(ctx, mx + 1, my - 3, 2, 1, mainCol);
    } else if (theme === 'rainbow') {
      const rc = RAINBOW_COLS[(Math.floor(now / 65) + i * 2) % RAINBOW_COLS.length];
      px(ctx, mx - 2, my, 4, 1, rc);
      px(ctx, mx, my - 2, 1, 4, '#ffffff');
    } else {
      px(ctx, mx - 2, my, 4, 1, accentCol);
      px(ctx, mx, my - 2, 1, 4, mainCol);
      px(ctx, mx, my, 1, 1, '#ffffff');
    }
  }

  // Legendary 4-point blinking blade-tip glint star!
  if (isLegendary && Math.floor(now / 150) % 2 === 0) {
    px(ctx, tipX - 7, tipY - 1, 14, 2, accentCol);
    px(ctx, tipX - 1, tipY - 7, 2, 14, accentCol);
    px(ctx, tipX - 5, tipY, 10, 1, '#ffffff');
    px(ctx, tipX, tipY - 5, 1, 10, '#ffffff');
  }
}

/**
 * Koi-Fish-Grade Native 2x Equipped Weapon Renderer!
 * Renders all 36 WeaponShapes at 2x pixel density (exact same world footprint as before!)
 * with per-weapon bespoke ornaments, surface engravings, and live elemental idle VFX.
 */
export function drawHiResEquippedWeapon(
  ctx: CanvasRenderingContext2D,
  pxWorld: number,
  pyWorld: number,
  aimAngle: number,
  weapon: FurryWeaponDef,
  now: number,
  recoil = 0,
  swingOffset = 0
) {
  const handX = Math.round(pxWorld);
  const handY = Math.round(pyWorld - 18);
  const aimLeft = Math.cos(aimAngle) < 0;

  ctx.save();
  try {
  ctx.translate(handX, handY);
  ctx.rotate(aimAngle);
  if (aimLeft) {
    ctx.scale(1, -1);
  }

  if (weapon.attackStyle === 'melee') {
    ctx.rotate(-0.32 + swingOffset);
  } else if (weapon.weaponShape === 'whip') {
    ctx.rotate(-0.28 + swingOffset * 1.15);
  } else if (weapon.attackStyle === 'summon') {
    ctx.rotate(-0.14 + swingOffset * 0.65);
  } else if (weapon.attackStyle === 'mage') {
    ctx.rotate(swingOffset * 0.45);
  }

  // Enter native 2x koi-fish pixel coordinate space!
  ctx.scale(0.5, 0.5);
  ctx.imageSmoothingEnabled = false;

  const ox = Math.round((8 - recoil) * 2);
  const pulse = 0.72 + Math.sin(now / 120) * 0.28;
  const rbIdx = Math.floor(now / 80) % RAINBOW_COLS.length;
  const rb = RAINBOW_COLS[rbIdx];
  const rb2 = RAINBOW_COLS[(rbIdx + 2) % RAINBOW_COLS.length];
  const seed = hashWeaponSeed(weapon.id);
  const theme = resolveMeacElementTheme({
    weaponId: weapon.id,
    weaponName: `${weapon.name} ${weapon.enName}`,
    colorOuter: weapon.colorOuter,
    colorCore: weapon.colorCore,
    rainbow: weapon.rainbow,
    burn: weapon.burn,
  });

  const isHighTier = weapon.rarity === 'epic' || weapon.rarity === 'legendary';
  const mainCol = weapon.rainbow ? rb : weapon.colorOuter;
  const accentCol = weapon.rainbow ? rb2 : weapon.colorCore;
  const darkRim = '#0b1120';
  const trimCol =
    weapon.rarity === 'legendary'
      ? '#facc15'
      : weapon.rarity === 'epic'
      ? '#f0abfc'
      : weapon.rarity === 'fine'
      ? '#bae6fd'
      : '#cbd5e1';

  // Soft translucent rarity aura (zero shadowBlur!)
  if (isHighTier) {
    ctx.fillStyle = weapon.glowRgba;
    ctx.globalAlpha = (weapon.rarity === 'legendary' ? 0.34 : 0.22) * pulse;
    ctx.fillRect(ox + 2, -12, 46, 24);
    ctx.globalAlpha = 1;
  }

  const shape = weapon.weaponShape;
  const bladeStyle = seed % 4; // 0: fuller-rune, 1: serrated teeth, 2: inlaid crystal gems, 3: twin-edge gleam
  let tipX = ox + 36;
  let tipY = 0;

  // =========================================================================
  // 1. MELEE BLADES & WEAPONS (2x KOI-FISH PIXEL DENSITY)
  // =========================================================================
  if (shape === 'dagger') {
    // Pommel + leather cross-wrap grip
    outlinedRect(ctx, ox - 8, -3, 4, 6, trimCol, darkRim, '#ffffff');
    outlinedRect(ctx, ox - 4, -2, 8, 4, '#57534e', darkRim, '#78716c');
    px(ctx, ox - 2, -2, 2, 4, trimCol);
    // Curved guard
    drawWeaponSignatureCrest(ctx, ox + 4, 0, seed, theme, mainCol, accentCol, trimCol, now);
    // Razor tapered stiletto blade with fuller groove
    outlinedRect(ctx, ox + 7, -4, 21, 8, mainCol, darkRim, accentCol);
    px(ctx, ox + 9, -1, 16, 2, '#ffffff');
    outlinedRect(ctx, ox + 27, -3, 7, 6, mainCol, darkRim, accentCol);
    px(ctx, ox + 32, -2, 5, 4, accentCol);
    px(ctx, ox + 36, -1, 3, 2, '#ffffff');
    if (bladeStyle === 1) {
      for (let tx = 11; tx <= 24; tx += 4) px(ctx, ox + tx, -6, 2, 2, accentCol);
    } else if (bladeStyle === 2) {
      px(ctx, ox + 14, -2, 3, 4, '#ffffff');
      px(ctx, ox + 21, -2, 3, 4, trimCol);
    }
    tipX = ox + 37;
  } else if (shape === 'sword') {
    // Ornate pommel gem + wrapped leather hilt
    outlinedRect(ctx, ox - 12, -3, 5, 6, trimCol, darkRim, '#ffffff');
    px(ctx, ox - 11, -1, 3, 2, mainCol);
    outlinedRect(ctx, ox - 7, -2, 11, 5, '#57534e', darkRim, '#a8a29e');
    px(ctx, ox - 5, -2, 2, 5, '#292524');
    px(ctx, ox - 1, -2, 2, 5, '#292524');
    // Bespoke per-weapon crossguard crest!
    drawWeaponSignatureCrest(ctx, ox + 4, 0, seed, theme, mainCol, accentCol, trimCol, now);
    // Sculpted 2x broadsword blade with bevels, fuller, and keen spear point
    outlinedRect(ctx, ox + 8, -6, 30, 12, mainCol, darkRim, accentCol);
    px(ctx, ox + 9, -5, 28, 3, accentCol);
    px(ctx, ox + 10, -1, 25, 2, '#0b1120'); // recessed fuller shadow
    px(ctx, ox + 10, 0, 26, 2, '#ffffff'); // razor ridge gleam
    outlinedRect(ctx, ox + 37, -4, 8, 8, mainCol, darkRim, accentCol);
    px(ctx, ox + 43, -3, 5, 6, accentCol);
    px(ctx, ox + 47, -1, 4, 2, '#ffffff');
    if (bladeStyle === 1) {
      for (let tx = 12; tx <= 32; tx += 5) px(ctx, ox + tx, -8, 3, 2, trimCol);
    } else if (bladeStyle === 2) {
      for (let tx = 14; tx <= 30; tx += 8) {
        px(ctx, ox + tx, -2, 4, 4, darkRim);
        px(ctx, ox + tx + 1, -1, 2, 2, '#ffffff');
      }
    }
    tipX = ox + 48;
  } else if (shape === 'greatsword') {
    // Heavy jewel pommel + two-handed wrapped hilt
    outlinedRect(ctx, ox - 14, -4, 6, 8, trimCol, darkRim, '#ffffff');
    px(ctx, ox - 12, -2, 2, 4, mainCol);
    outlinedRect(ctx, ox - 8, -3, 13, 6, '#334155', darkRim, '#64748b');
    px(ctx, ox - 6, -3, 2, 6, trimCol);
    px(ctx, ox - 1, -3, 2, 6, trimCol);
    drawWeaponSignatureCrest(ctx, ox + 5, 0, seed, theme, mainCol, accentCol, trimCol, now);
    // Colossal beveled buster blade with glowing rune core & serrated spine notches
    outlinedRect(ctx, ox + 9, -9, 36, 18, mainCol, darkRim, accentCol);
    px(ctx, ox + 11, -7, 32, 4, accentCol);
    px(ctx, ox + 11, -3, 30, 6, darkRim);
    px(ctx, ox + 12, -2, 29, 4, weapon.rainbow ? rb2 : accentCol);
    px(ctx, ox + 13, -1, 28, 2, '#ffffff');
    // Signature beast-claw notches along upper spine
    px(ctx, ox + 18, -11, 4, 3, darkRim);
    px(ctx, ox + 19, -10, 2, 2, trimCol);
    px(ctx, ox + 30, -11, 4, 3, darkRim);
    px(ctx, ox + 31, -10, 2, 2, trimCol);
    // Tapered colossal blade tip
    outlinedRect(ctx, ox + 44, -6, 8, 12, mainCol, darkRim, accentCol);
    px(ctx, ox + 50, -4, 5, 8, accentCol);
    px(ctx, ox + 54, -2, 4, 4, '#ffffff');
    tipX = ox + 55;
  } else if (shape === 'katana') {
    // Tsuka diamond-braided grip + ornate tsuba guard
    outlinedRect(ctx, ox - 12, -2, 15, 5, '#1e293b', darkRim, '#475569');
    for (let wx = -10; wx <= 0; wx += 4) {
      px(ctx, ox + wx, -1, 2, 3, mainCol);
    }
    outlinedRect(ctx, ox + 3, -7, 4, 14, trimCol, darkRim, '#ffffff');
    // Sleek gracefully curved 2x katana blade with hamon wave temper line!
    outlinedRect(ctx, ox + 7, -4, 24, 7, mainCol, darkRim, accentCol);
    outlinedRect(ctx, ox + 29, -6, 18, 7, mainCol, darkRim, '#ffffff');
    // Tempered hamon wave shimmer along blade edge
    for (let hx = 10; hx <= 42; hx += 4) {
      const waveY = hx < 29 ? -3 : -5;
      px(ctx, ox + hx, waveY, 3, 2, '#ffffff');
      px(ctx, ox + hx + 1, waveY + 2, 2, 1, accentCol);
    }
    px(ctx, ox + 46, -7, 6, 5, accentCol);
    px(ctx, ox + 50, -6, 4, 3, '#ffffff');
    tipX = ox + 51;
    tipY = -5;
  } else if (shape === 'axe') {
    // Long iron-banded war-axe / war-hammer haft
    outlinedRect(ctx, ox - 12, -3, 44, 6, '#78350f', darkRim, '#b45309');
    px(ctx, ox - 11, -3, 4, 6, trimCol);
    px(ctx, ox + 4, -3, 5, 6, trimCol);
    px(ctx, ox + 18, -3, 4, 6, trimCol);
    // Double-beveled crescent battle-axe head with glowing rune cheek
    outlinedRect(ctx, ox + 21, -15, 18, 30, mainCol, darkRim, accentCol);
    px(ctx, ox + 24, -12, 11, 24, mainCol);
    // Razor gleaming outer cutting crescent
    px(ctx, ox + 35, -16, 6, 32, darkRim);
    px(ctx, ox + 36, -15, 4, 30, accentCol);
    px(ctx, ox + 38, -13, 2, 26, '#ffffff');
    // Center inlaid emblem on axe cheek
    outlinedRect(ctx, ox + 26, -5, 6, 10, trimCol, darkRim, '#ffffff');
    px(ctx, ox + 28, -2, 2, 4, accentCol);
    tipX = ox + 39;

    // =========================================================================
    // 2. WHIMSICAL / STUDENT / NOVELTY SHAPES (2x KOI-FISH PIXEL DENSITY)
    // =========================================================================
  } else if (shape === 'bat') {
    outlinedRect(ctx, ox - 12, -4, 5, 8, trimCol, darkRim, '#ffffff');
    outlinedRect(ctx, ox - 7, -2, 14, 4, '#1e293b', darkRim, '#475569');
    px(ctx, ox - 4, -2, 2, 4, '#f8fafc');
    px(ctx, ox + 1, -2, 2, 4, '#f8fafc');
    outlinedRect(ctx, ox + 7, -4, 14, 8, mainCol, darkRim, accentCol);
    outlinedRect(ctx, ox + 20, -6, 23, 12, mainCol, darkRim, accentCol);
    px(ctx, ox + 22, -4, 18, 3, '#ffffff');
    // Signature star/stripe band on bat barrel
    px(ctx, ox + 32, -6, 4, 12, trimCol);
    px(ctx, ox + 42, -4, 3, 8, accentCol);
    tipX = ox + 42;
  } else if (shape === 'yoyo') {
    const bob = Math.round(Math.sin(now / 85) * 5);
    px(ctx, ox - 2, 0, 24, 2, '#f8fafc');
    ctx.fillStyle = weapon.glowRgba;
    ctx.globalAlpha = 0.36 * pulse;
    ctx.beginPath();
    ctx.arc(ox + 28, bob, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    outlinedRect(ctx, ox + 18, -10 + bob, 20, 20, mainCol, darkRim, accentCol);
    px(ctx, ox + 21, -7 + bob, 14, 14, accentCol);
    // Spinning star bearing hub
    const sp = Math.floor(now / 60) % 2;
    px(ctx, ox + 23, -2 + bob, 10, 4, sp ? '#ffffff' : trimCol);
    px(ctx, ox + 26, -5 + bob, 4, 10, sp ? '#ffffff' : trimCol);
    px(ctx, ox + 27, -1 + bob, 2, 2, darkRim);
    tipX = ox + 34;
    tipY = bob;
  } else if (shape === 'broom') {
    outlinedRect(ctx, ox - 12, -2, 34, 4, '#92400e', darkRim, '#d97706');
    outlinedRect(ctx, ox + 18, -6, 6, 12, trimCol, darkRim, '#ffffff');
    // Layered sweeping bristle fan with ribbon tie
    outlinedRect(ctx, ox + 23, -11, 22, 22, mainCol, darkRim, accentCol);
    for (let by = -9; by <= 9; by += 4) {
      px(ctx, ox + 25, by, 18, 2, accentCol);
      px(ctx, ox + 41, by, 4, 2, '#ffffff');
    }
    px(ctx, ox + 20, 6, 4, 8, '#f43f5e'); // fluttering witch ribbon
    tipX = ox + 44;
  } else if (shape === 'pencil') {
    // Pink rubber eraser + crimped silver ferrule + hexagonal painted shaft + sharpened wood cone + lead tip!
    outlinedRect(ctx, ox - 12, -5, 9, 10, '#f472b6', darkRim, '#fbcfe8');
    outlinedRect(ctx, ox - 3, -5, 6, 10, '#cbd5e1', darkRim, '#ffffff');
    px(ctx, ox - 1, -5, 1, 10, '#64748b');
    outlinedRect(ctx, ox + 3, -5, 29, 10, mainCol, darkRim, accentCol);
    px(ctx, ox + 4, -1, 27, 2, accentCol);
    px(ctx, ox + 4, 2, 27, 2, darkRim); // hexagonal facet seam
    // Wood cone & sharpened graphite/rainbow lead
    outlinedRect(ctx, ox + 32, -4, 8, 8, '#fde68a', darkRim, '#fef9c3');
    outlinedRect(ctx, ox + 39, -2, 6, 4, weapon.rainbow ? rb : '#1e293b', darkRim);
    px(ctx, ox + 43, -1, 3, 2, '#ffffff');
    tipX = ox + 44;
  } else if (shape === 'trumpet') {
    outlinedRect(ctx, ox - 8, -2, 22, 5, mainCol, darkRim, accentCol);
    // 3 gleaming brass piston valves!
    for (let vx = 0; vx <= 8; vx += 4) {
      outlinedRect(ctx, ox + vx, -9, 3, 7, trimCol, darkRim, '#ffffff');
    }
    outlinedRect(ctx, ox + 14, -6, 12, 13, mainCol, darkRim, accentCol);
    outlinedRect(ctx, ox + 25, -12, 11, 25, mainCol, darkRim, accentCol);
    px(ctx, ox + 31, -10, 4, 21, accentCol);
    px(ctx, ox + 34, -7, 3, 15, '#ffffff');
    tipX = ox + 36;
  } else if (shape === 'pan') {
    outlinedRect(ctx, ox - 12, -3, 22, 6, '#334155', darkRim, '#94a3b8');
    px(ctx, ox - 9, -1, 4, 2, darkRim); // hang hole
    outlinedRect(ctx, ox + 10, -12, 26, 24, mainCol, darkRim, accentCol);
    px(ctx, ox + 14, -8, 18, 16, accentCol);
    px(ctx, ox + 17, -6, 6, 4, '#ffffff'); // sizzle gleam
    tipX = ox + 34;
  } else if (shape === 'umbrella') {
    outlinedRect(ctx, ox - 12, -2, 44, 4, trimCol, darkRim, '#ffffff');
    outlinedRect(ctx, ox - 14, 0, 4, 7, trimCol, darkRim);
    // Scalloped parasols dome with crisp rib panels
    outlinedRect(ctx, ox + 12, -14, 20, 28, mainCol, darkRim, accentCol);
    px(ctx, ox + 15, -11, 14, 7, accentCol);
    px(ctx, ox + 15, 4, 14, 7, weapon.rainbow ? rb2 : accentCol);
    px(ctx, ox + 12, 0, 20, 2, darkRim);
    px(ctx, ox + 32, -4, 9, 8, mainCol);
    px(ctx, ox + 39, -2, 5, 4, '#ffffff');
    tipX = ox + 42;
  } else if (shape === 'fruit') {
    outlinedRect(ctx, ox - 8, -3, 14, 6, '#78350f', darkRim, '#b45309');
    outlinedRect(ctx, ox + 6, -12, 28, 24, mainCol, darkRim, accentCol);
    px(ctx, ox + 10, -8, 20, 16, accentCol);
    // Glossy specular shine & dark pixel fruit seeds
    px(ctx, ox + 11, -7, 6, 4, '#ffffff');
    px(ctx, ox + 15, 2, 3, 4, darkRim);
    px(ctx, ox + 22, -2, 3, 4, darkRim);
    px(ctx, ox + 25, 4, 3, 3, darkRim);
    // Crisp leafy green crown
    outlinedRect(ctx, ox + 32, -8, 6, 5, '#22c55e', '#052e16', '#4ade80');
    outlinedRect(ctx, ox + 32, 3, 6, 5, '#22c55e', '#052e16', '#4ade80');
    tipX = ox + 36;
  } else if (shape === 'ball') {
    const bob = Math.round(Math.sin(now / 110) * 3);
    ctx.fillStyle = weapon.glowRgba;
    ctx.globalAlpha = 0.36 * pulse;
    ctx.beginPath();
    ctx.arc(ox + 20, bob, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    outlinedRect(ctx, ox + 8, -12 + bob, 24, 24, mainCol, darkRim, accentCol);
    px(ctx, ox + 11, -9 + bob, 18, 18, accentCol);
    px(ctx, ox + 9, bob - 1, 22, 2, darkRim);
    px(ctx, ox + 19, -11 + bob, 2, 22, darkRim);
    px(ctx, ox + 13, -8 + bob, 6, 4, '#ffffff');
    tipX = ox + 28;
    tipY = bob;

    // =========================================================================
    // 3. RANGER SHAPES (2x KOI-FISH PIXEL DENSITY)
    // =========================================================================
  } else if (shape === 'slingshot') {
    outlinedRect(ctx, ox - 6, -3, 14, 6, '#78350f', darkRim, '#b45309');
    outlinedRect(ctx, ox + 7, -11, 10, 5, '#92400e', darkRim, '#d97706');
    outlinedRect(ctx, ox + 7, 6, 10, 5, '#92400e', darkRim, '#d97706');
    px(ctx, ox + 12, -8, 2, 16, '#fde68a'); // elastic band
    outlinedRect(ctx, ox + 8, -4, 8, 8, mainCol, darkRim, accentCol);
    px(ctx, ox + 10, -2, 3, 3, '#ffffff');
    tipX = ox + 18;
  } else if (shape === 'bow') {
    // Sculpted recurve bow limbs with ornate grip & glowing nocked energy arrow!
    outlinedRect(ctx, ox + 3, -17, 6, 6, trimCol, darkRim, '#ffffff');
    outlinedRect(ctx, ox + 7, -13, 6, 9, mainCol, darkRim, accentCol);
    outlinedRect(ctx, ox + 11, -5, 6, 10, trimCol, darkRim, '#ffffff');
    outlinedRect(ctx, ox + 7, 4, 6, 9, mainCol, darkRim, accentCol);
    outlinedRect(ctx, ox + 3, 11, 6, 6, trimCol, darkRim, '#ffffff');
    // Taut luminous bowstring
    px(ctx, ox + 4, -14, 2, 28, accentCol);
    px(ctx, ox + 4, -12, 1, 24, '#ffffff');
    // Detailed fletched pixel arrow
    px(ctx, ox + 2, -2, 28, 3, darkRim);
    px(ctx, ox + 3, -1, 26, 2, accentCol);
    px(ctx, ox + 2, -5, 6, 3, mainCol);
    px(ctx, ox + 2, 2, 6, 3, mainCol);
    // Razor broadhead arrowhead
    outlinedRect(ctx, ox + 26, -4, 7, 8, mainCol, darkRim, accentCol);
    px(ctx, ox + 31, -2, 5, 4, '#ffffff');
    tipX = ox + 35;
  } else if (shape === 'shotgun') {
    outlinedRect(ctx, ox - 9, -4, 16, 9, '#78350f', '#291002', '#b45309');
    outlinedRect(ctx, ox + 7, -8, 27, 6, '#475569', darkRim, '#94a3b8');
    outlinedRect(ctx, ox + 7, -1, 27, 6, '#334155', darkRim, '#64748b');
    outlinedRect(ctx, ox + 20, -9, 7, 13, mainCol, darkRim, accentCol); // pump grip
    px(ctx, ox + 33, -7, 4, 11, accentCol);
    px(ctx, ox + 4, 6, 6, 5, accentCol); // furry pom-pom charm
    tipX = ox + 36;
  } else if (shape === 'smg') {
    outlinedRect(ctx, ox - 7, -8, 24, 14, mainCol, darkRim, accentCol);
    px(ctx, ox - 3, -4, 16, 4, accentCol);
    outlinedRect(ctx, ox + 2, 6, 8, 10, trimCol, darkRim, '#ffffff'); // extended mag
    outlinedRect(ctx, ox + 17, -6, 15, 6, '#334155', darkRim, '#94a3b8');
    px(ctx, ox + 29, -6, 5, 6, weapon.rainbow ? rb2 : accentCol);
    tipX = ox + 34;
  } else if (shape === 'rifle') {
    outlinedRect(ctx, ox - 9, -6, 20, 12, mainCol, darkRim, accentCol);
    outlinedRect(ctx, ox + 11, -6, 31, 10, '#1e293b', darkRim, '#475569');
    // Glowing railgun accelerator channel + twin cooling coils
    px(ctx, ox + 13, -2, 27, 4, accentCol);
    px(ctx, ox + 15, -1, 25, 2, '#ffffff');
    outlinedRect(ctx, ox + 18, -8, 5, 14, mainCol, darkRim, accentCol);
    outlinedRect(ctx, ox + 28, -8, 5, 14, mainCol, darkRim, accentCol);
    outlinedRect(ctx, ox + 40, -6, 6, 10, trimCol, darkRim, '#ffffff');
    // Precision optic scope
    outlinedRect(ctx, ox + 3, -12, 16, 4, '#334155', darkRim, '#94a3b8');
    px(ctx, ox + 18, -12, 3, 4, accentCol);
    tipX = ox + 45;
  } else if (shape === 'gatling') {
    const spin = Math.floor(now / 60) % 2;
    outlinedRect(ctx, ox - 7, -8, 20, 16, '#334155', darkRim, '#94a3b8');
    outlinedRect(ctx, ox - 3, 8, 12, 8, mainCol, darkRim, accentCol); // rotary ammo drum
    // 3 animated rotating rotary barrels!
    outlinedRect(ctx, ox + 13, -8 + spin * 2, 24, 4, mainCol, darkRim, accentCol);
    outlinedRect(ctx, ox + 13, -2, 24, 4, accentCol, darkRim, '#ffffff');
    outlinedRect(ctx, ox + 13, 4 - spin * 2, 24, 4, weapon.rainbow ? rb2 : mainCol, darkRim);
    outlinedRect(ctx, ox + 27, -9, 5, 18, trimCol, darkRim, '#ffffff');
    tipX = ox + 37;
  } else if (shape === 'cannon') {
    outlinedRect(ctx, ox - 7, -10, 36, 20, '#334155', darkRim, '#94a3b8');
    px(ctx, ox - 1, -3, 24, 6, mainCol);
    px(ctx, ox + 3, -1, 18, 2, accentCol);
    // Heavy flared cannon muzzle + glowing energy chamber
    outlinedRect(ctx, ox + 28, -12, 10, 24, mainCol, darkRim, accentCol);
    px(ctx, ox + 32, -8, 5, 16, accentCol);
    px(ctx, ox + 35, -4, 3, 8, '#ffffff');
    tipX = ox + 38;

    // =========================================================================
    // 4. MAGE & SUMMONER SHAPES (2x KOI-FISH PIXEL DENSITY)
    // =========================================================================
  } else if (shape === 'wand') {
    outlinedRect(ctx, ox - 6, -2, 28, 5, '#4c1d95', darkRim, '#7c3aed');
    px(ctx, ox, -1, 18, 2, mainCol);
    drawWeaponSignatureCrest(ctx, ox + 20, 0, seed, theme, mainCol, accentCol, trimCol, now);
    // Faceted glowing wand crystal head
    outlinedRect(ctx, ox + 23, -7, 12, 14, mainCol, darkRim, accentCol);
    px(ctx, ox + 26, -4, 6, 8, accentCol);
    px(ctx, ox + 28, -2, 3, 4, '#ffffff');
    tipX = ox + 34;
  } else if (shape === 'staff') {
    outlinedRect(ctx, ox - 8, -3, 33, 6, '#312e81', darkRim, '#6366f1');
    px(ctx, ox + 4, -3, 18, 2, trimCol);
    drawWeaponSignatureCrest(ctx, ox + 22, 0, seed, theme, mainCol, accentCol, trimCol, now);
    // Pronged furry-ear crystal cradle holding pulsing arcane core!
    outlinedRect(ctx, ox + 25, -10, 12, 20, mainCol, darkRim, accentCol);
    px(ctx, ox + 29, -14, 6, 5, accentCol);
    px(ctx, ox + 29, 9, 6, 5, accentCol);
    const orbBob = Math.round(Math.sin(now * 0.01) * 2);
    outlinedRect(ctx, ox + 28, -4 + orbBob, 8, 8, accentCol, darkRim, '#ffffff');
    px(ctx, ox + 30, -2 + orbBob, 4, 4, '#ffffff');
    tipX = ox + 37;
  } else if (shape === 'tome') {
    // Layered open spellbook with fluttering pages + levitating cast rune!
    outlinedRect(ctx, ox - 2, -12, 22, 24, mainCol, darkRim, accentCol);
    px(ctx, ox + 2, -9, 14, 18, '#f8fafc');
    px(ctx, ox + 8, -9, 2, 18, mainCol);
    px(ctx, ox + 3, -5, 4, 2, mainCol);
    px(ctx, ox + 11, -3, 4, 2, accentCol);
    px(ctx, ox + 3, 2, 4, 2, accentCol);
    const bob = Math.round(Math.sin(now / 130) * 4);
    outlinedRect(ctx, ox + 24, -5 + bob, 10, 10, weapon.rainbow ? rb2 : mainCol, darkRim, accentCol);
    px(ctx, ox + 27, -2 + bob, 4, 4, '#ffffff');
    tipX = ox + 32;
    tipY = bob;
  } else if (shape === 'orb') {
    const bob = Math.round(Math.sin(now / 120) * 3);
    const ringOff = Math.round(Math.cos(now / 95) * 9);
    px(ctx, ox + 18 + ringOff, -13 + bob, 4, 4, trimCol);
    px(ctx, ox + 18 - ringOff, 10 + bob, 4, 4, trimCol);
    outlinedRect(ctx, ox + 10, -10 + bob, 20, 20, mainCol, darkRim, accentCol);
    px(ctx, ox + 13, -7 + bob, 14, 14, accentCol);
    px(ctx, ox + 15, -5 + bob, 7, 7, '#ffffff');
    tipX = ox + 26;
    tipY = bob;
  } else if (shape === 'summonStaff') {
    const mA = weapon.rainbow ? rb : weapon.minionColorA || mainCol;
    const mB = weapon.rainbow ? rb2 : weapon.minionColorB || accentCol;
    const mk = weapon.minionKind || 'finch';
    const wTag = `${weapon.id} ${weapon.name} ${weapon.enName}`.toLowerCase();

    outlinedRect(ctx, ox - 8, -3, 31, 6, '#475569', darkRim, '#94a3b8');
    px(ctx, ox + 4, -3, 14, 2, trimCol);

    if (/chalk|粉笔/.test(wTag)) {
      outlinedRect(ctx, ox + 20, -8, 8, 16, '#eab308', darkRim, '#fef08a');
      outlinedRect(ctx, ox + 28, -6, 20, 12, mA, '#475569', '#ffffff');
      const d = Math.round(Math.sin(now / 95) * 4);
      px(ctx, ox + 50, -6 + d, 3, 3, '#ffffff');
      px(ctx, ox + 52, 4 - d, 3, 3, mB);
    } else if (/owl|猫头鹰|夜枭|鸮/.test(wTag)) {
      outlinedRect(ctx, ox + 21, -12, 20, 24, mA, darkRim, mB);
      px(ctx, ox + 24, -16, 6, 5, mA);
      px(ctx, ox + 24, 11, 6, 5, mA);
      px(ctx, ox + 26, -8, 10, 16, mB);
      const blink = Math.floor(now / 1800) % 10 === 0;
      px(ctx, ox + 30, -6, 4, blink ? 2 : 4, '#facc15');
      px(ctx, ox + 30, 2, 4, blink ? 2 : 4, '#facc15');
      px(ctx, ox + 36, -2, 4, 4, '#f97316');
    } else if (/crane|plane|纸鹤|纸飞机|折纸/.test(wTag)) {
      ctx.fillStyle = darkRim;
      ctx.beginPath();
      ctx.moveTo(ox + 48, 0);
      ctx.lineTo(ox + 20, -14);
      ctx.lineTo(ox + 26, 0);
      ctx.lineTo(ox + 20, 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(ox + 44, 0);
      ctx.lineTo(ox + 24, -10);
      ctx.lineTo(ox + 28, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = mB;
      ctx.beginPath();
      ctx.moveTo(ox + 44, 0);
      ctx.lineTo(ox + 28, 0);
      ctx.lineTo(ox + 24, 10);
      ctx.closePath();
      ctx.fill();
    } else if (/eraser|橡皮|板擦/.test(wTag)) {
      outlinedRect(ctx, ox + 22, -10, 22, 20, '#f8fafc', darkRim);
      px(ctx, ox + 23, -9, 9, 18, '#ef4444');
      px(ctx, ox + 34, -9, 9, 18, '#3b82f6');
      px(ctx, ox + 32, -9, 2, 18, '#facc15');
    } else if (/bee|蜂|蜜/.test(wTag)) {
      outlinedRect(ctx, ox + 22, -8, 20, 16, '#facc15', darkRim, '#fef08a');
      px(ctx, ox + 28, -8, 4, 16, darkRim);
      px(ctx, ox + 36, -8, 4, 16, darkRim);
      outlinedRect(ctx, ox + 28, -14, 8, 6, '#e0f2fe', '#0284c7', '#ffffff');
    } else if (/atom|quantum|ufo|clock|gear|原子|量子|飞碟|齿轮/.test(wTag)) {
      ctx.strokeStyle = mA;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(ox + 32, 0, 14, 0, Math.PI * 2);
      ctx.stroke();
      const ea = now * 0.01;
      px(ctx, ox + 32 + Math.cos(ea) * 14 - 2, Math.sin(ea) * 14 - 2, 5, 5, '#ffffff');
      outlinedRect(ctx, ox + 28, -4, 8, 8, mB, darkRim, '#ffffff');
    } else if (mk === 'finch') {
      outlinedRect(ctx, ox + 22, -8, 16, 16, mA, darkRim, mB);
      px(ctx, ox + 24, -12, 6, 4, mB);
      px(ctx, ox + 32, -4, 4, 4, darkRim);
      px(ctx, ox + 33, -4, 2, 2, '#ffffff');
      outlinedRect(ctx, ox + 38, -2, 6, 4, '#f97316', darkRim);
    } else if (mk === 'blade' || mk === 'terraprisma') {
      outlinedRect(ctx, ox + 20, -10, 6, 20, trimCol, darkRim, '#ffffff');
      outlinedRect(ctx, ox + 26, -6, 18, 12, mA, darkRim, mB);
      px(ctx, ox + 28, -3, 15, 6, '#ffffff');
      px(ctx, ox + 43, -2, 5, 4, mB);
    } else {
      // Sculpted beast/dragon/foxfire/bat/slime finial with twin ear/horn tufts & glowing gem core!
      outlinedRect(ctx, ox + 22, -10, 16, 20, mA, darkRim, mB);
      px(ctx, ox + 25, -14, 5, 5, mB);
      px(ctx, ox + 25, 9, 5, 5, mB);
      outlinedRect(ctx, ox + 27, -5, 8, 10, mB, darkRim, '#ffffff');
      px(ctx, ox + 30, -2, 4, 4, '#ffffff');
    }
    tipX = ox + 40;
  } else if (shape === 'whip') {
    const lashGlow = weapon.rainbow ? rb : mainCol;
    const lashCore = weapon.rainbow ? rb2 : accentCol;
    const bob = Math.round(Math.sin(now / 140) * 2);
    outlinedRect(ctx, ox - 14, -4, 6, 8, trimCol, darkRim, lashCore);
    outlinedRect(ctx, ox - 8, -4, 18, 8, '#78350f', darkRim, '#b45309');
    px(ctx, ox - 4, -4, 3, 8, trimCol);
    px(ctx, ox + 2, -4, 3, 8, trimCol);
    outlinedRect(ctx, ox + 10, -6, 5, 12, trimCol, darkRim, '#ffffff');
    // Coiled glowing 2x whip lash loop + animated flicking cracker tail
    outlinedRect(ctx, ox + 16, -11 + bob, 18, 4, lashGlow, darkRim, lashCore);
    outlinedRect(ctx, ox + 16, 7 + bob, 18, 4, lashGlow, darkRim, lashCore);
    outlinedRect(ctx, ox + 30, -9 + bob, 5, 18, lashGlow, darkRim, '#ffffff');
    outlinedRect(ctx, ox + 15, -7 + bob, 4, 14, lashGlow, darkRim, lashCore);
    px(ctx, ox + 35, -4 + bob, 6, 4, lashGlow);
    px(ctx, ox + 39, -6 + bob, 6, 4, lashCore);
    px(ctx, ox + 43, -6 + bob, 4, 4, '#ffffff');
    tipX = ox + 44;
    tipY = -4 + bob;
  } else if (shape === 'ruler') {
    outlinedRect(ctx, ox - 8, -6, 56, 12, mainCol, darkRim, accentCol);
    for (let tx = 0; tx <= 48; tx += 4) {
      px(ctx, ox - 5 + tx, -6, 2, tx % 8 === 0 ? 7 : 4, darkRim);
    }
    px(ctx, ox + 44, -2, 4, 4, '#ffffff');
    tipX = ox + 48;
  } else if (shape === 'scissors') {
    const snip = Math.round(Math.sin(now / 120) * 2.5);
    outlinedRect(ctx, ox - 14, -8, 12, 7, mainCol, darkRim, accentCol);
    px(ctx, ox - 11, -6, 6, 3, darkRim);
    outlinedRect(ctx, ox - 14, 1, 12, 7, mainCol, darkRim, accentCol);
    px(ctx, ox - 11, 3, 6, 3, darkRim);
    outlinedRect(ctx, ox - 2, -4, 8, 8, '#475569', darkRim, '#facc15');
    outlinedRect(ctx, ox + 6, -6 - snip, 34, 4, '#cbd5e1', darkRim, '#ffffff');
    outlinedRect(ctx, ox + 6, 2 + snip, 34, 4, '#94a3b8', darkRim, '#e2e8f0');
    tipX = ox + 40;
  } else if (shape === 'book') {
    outlinedRect(ctx, ox - 6, -14, 30, 28, mainCol, darkRim, accentCol);
    px(ctx, ox - 4, -12, 6, 24, '#1e293b');
    px(ctx, ox + 4, -10, 18, 20, '#f8fafc');
    px(ctx, ox + 6, -6, 12, 2, mainCol);
    px(ctx, ox + 6, 0, 14, 2, '#64748b');
    px(ctx, ox + 6, 5, 10, 2, accentCol);
    px(ctx, ox + 14, 12, 4, 8, '#ef4444');
    tipX = ox + 26;
  } else if (shape === 'flask') {
    outlinedRect(ctx, ox + 4, -16, 12, 6, '#b45309', darkRim, '#d97706');
    outlinedRect(ctx, ox + 2, -10, 16, 10, '#cbd5e1', darkRim, '#ffffff');
    outlinedRect(ctx, ox - 6, 0, 32, 18, '#e2e8f0', darkRim, '#ffffff');
    px(ctx, ox - 3, 6, 26, 10, mainCol);
    px(ctx, ox - 1, 6, 22, 4, accentCol);
    const bub = Math.round(Math.sin(now / 110) * 4);
    px(ctx, ox + 6, 2 + bub, 4, 4, '#ffffff');
    px(ctx, ox + 14, -2 - bub, 4, 4, accentCol);
    tipX = ox + 22;
  } else if (shape === 'chalk') {
    outlinedRect(ctx, ox - 10, -6, 20, 12, '#334155', darkRim, '#64748b');
    px(ctx, ox + 6, -6, 6, 12, '#facc15');
    outlinedRect(ctx, ox + 12, -5, 26, 10, mainCol, '#475569', '#ffffff');
    const d = Math.round(Math.sin(now / 100) * 4);
    px(ctx, ox + 40, -6 + d, 3, 3, '#f8fafc');
    px(ctx, ox + 44, 2 - d, 3, 3, accentCol);
    tipX = ox + 40;
  } else if (shape === 'paintbrush') {
    outlinedRect(ctx, ox - 14, -4, 34, 8, '#b45309', darkRim, '#d97706');
    outlinedRect(ctx, ox + 20, -5, 8, 10, '#eab308', darkRim, '#fef08a');
    outlinedRect(ctx, ox + 28, -7, 14, 14, mainCol, darkRim, accentCol);
    px(ctx, ox + 36, -4, 9, 8, accentCol);
    px(ctx, ox + 42, -2, 5, 4, '#ffffff');
    tipX = ox + 45;
  } else if (shape === 'whistle') {
    px(ctx, ox - 14, -2, 12, 4, '#ef4444');
    outlinedRect(ctx, ox - 2, -8, 24, 16, mainCol, darkRim, '#ffffff');
    outlinedRect(ctx, ox + 22, -6, 12, 8, accentCol, darkRim, '#ffffff');
    tipX = ox + 34;
  } else if (shape === 'racket') {
    outlinedRect(ctx, ox - 12, -4, 24, 8, '#1e293b', darkRim, accentCol);
    outlinedRect(ctx, ox + 12, -16, 32, 32, mainCol, darkRim, accentCol);
    px(ctx, ox + 16, -12, 24, 24, darkRim);
    for (let gx = ox + 19; gx <= ox + 37; gx += 5) px(ctx, gx, -12, 1, 24, '#e2e8f0');
    for (let gy = -9; gy <= 9; gy += 5) px(ctx, ox + 16, gy, 24, 1, '#e2e8f0');
    px(ctx, ox + 24, -4, 8, 8, accentCol);
    tipX = ox + 44;
  } else if (shape === 'guitar') {
    outlinedRect(ctx, ox - 14, -14, 26, 28, mainCol, darkRim, accentCol);
    px(ctx, ox - 10, -10, 18, 20, accentCol);
    outlinedRect(ctx, ox - 6, -6, 8, 12, '#0f172a', darkRim, '#ffffff');
    outlinedRect(ctx, ox + 12, -4, 28, 8, '#78350f', darkRim, '#d97706');
    px(ctx, ox + 12, -2, 28, 1, '#e2e8f0');
    px(ctx, ox + 12, 1, 28, 1, '#cbd5e1');
    outlinedRect(ctx, ox + 40, -7, 10, 14, mainCol, darkRim, accentCol);
    px(ctx, ox + 42, -10, 4, 4, '#facc15');
    px(ctx, ox + 42, 6, 4, 4, '#facc15');
    tipX = ox + 50;
  } else if (shape === 'megaphone') {
    outlinedRect(ctx, ox - 8, 4, 10, 14, '#334155', darkRim, '#64748b');
    outlinedRect(ctx, ox - 10, -8, 20, 16, mainCol, darkRim, accentCol);
    ctx.fillStyle = darkRim;
    ctx.beginPath();
    ctx.moveTo(ox + 8, -10);
    ctx.lineTo(ox + 40, -20);
    ctx.lineTo(ox + 40, 20);
    ctx.lineTo(ox + 8, 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = accentCol;
    ctx.beginPath();
    ctx.moveTo(ox + 10, -6);
    ctx.lineTo(ox + 36, -16);
    ctx.lineTo(ox + 36, 16);
    ctx.lineTo(ox + 10, 6);
    ctx.closePath();
    ctx.fill();
    px(ctx, ox + 34, -16, 6, 32, mainCol);
    px(ctx, ox + 38, -10, 4, 20, '#ffffff');
    tipX = ox + 42;
  } else {
    // Generic fallback blade at 2x
    outlinedRect(ctx, ox + 4, -5, 28, 10, mainCol, darkRim, accentCol);
    px(ctx, ox + 30, -3, 6, 6, '#ffffff');
  }

  // Live elemental idle aura & glints for every Fine / Epic / Legendary / Rainbow / Elemental weapon!
  if (weapon.rarity !== 'common' || weapon.rainbow || weapon.burn) {
    drawWeaponLiveElementalAura(ctx, tipX, tipY, theme, weapon.rarity, mainCol, accentCol, seed, now);
  }
  } finally {
    ctx.restore();
  }
}
