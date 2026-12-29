import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  HORROR_DEATH_DEFS,
  horrorAudio,
  loadHorrorDeaths,
  recordHorrorDeath,
  type HorrorDeathDef,
  type HorrorDeathId,
} from '../lib/horrorTheaterEngine';
import {
  GAME_SETTINGS_CHANGED_EVENT,
  loadGameSettings,
  type GameSettings,
} from '../lib/gameSettings';
import { PixelUiIcon } from './PixelUiIcons';
import { drawKoiHorrorFurryWraith } from '../lib/horrorChaseEngine';
import { PixelFxManager } from '../lib/pixelfxEngine';
import type { CharacterConfig } from '../lib/character';
import {
  SPECIES_NB3_ANCHORS,
  resolvePlayerNb3ActionId,
  resolvePlayerNb3SpriteId,
} from '../lib/nb3Customization';
import { drawNb3ActionPose, drawNb3Sprite, preloadNb3Sprites } from '../lib/nb3SpriteEngine';

export interface HorrorDeathSequenceModalProps {
  deathId: HorrorDeathId | null;
  onRetry: () => void;
  onExit?: () => void;
  /** Optional live protagonist appearance so the executed pixel character matches the player */
  character?: CharacterConfig;
  /** Optional mute flag to suppress WebAudio death SFX when the host game is muted */
  muted?: boolean;
}

const STAGE_W = 640;
const STAGE_H = 360;
const TOTAL_DEATH_CODEX = Object.keys(HORROR_DEATH_DEFS).length;
const HORROR_DEATHS_SEEN_KEY = 'dongdong_horror_deaths_seen_v1';

function getEffectiveDialogZIndex(el: Element): number {
  let maxZ = 0;
  let cur: Element | null = el;
  while (cur && cur !== document.documentElement) {
    const zStr = window.getComputedStyle(cur).zIndex;
    if (zStr && zStr !== 'auto') {
      const parsed = Number.parseInt(zStr, 10);
      if (Number.isFinite(parsed) && parsed > maxZ) {
        maxZ = parsed;
      }
    }
    cur = cur.parentElement;
  }
  return maxZ;
}

function isTopmostDialog(modalEl: HTMLElement | null): boolean {
  if (!modalEl || typeof document === 'undefined' || typeof window === 'undefined') {
    return true;
  }
  const selfDialog =
    modalEl.closest<HTMLElement>('[role="dialog"], [role="alertdialog"], [aria-modal="true"]') ??
    modalEl;
  const rawDialogs = Array.from(
    document.querySelectorAll<HTMLElement>(
      '[role="dialog"], [role="alertdialog"], [aria-modal="true"], .px-modal'
    )
  );
  const seen = new Set<HTMLElement>();
  const dialogs: HTMLElement[] = [];
  for (const el of rawDialogs) {
    const canonical =
      el.closest<HTMLElement>('[role="dialog"], [role="alertdialog"], [aria-modal="true"]') ?? el;
    if (!seen.has(canonical)) {
      seen.add(canonical);
      dialogs.push(canonical);
    }
  }
  if (dialogs.length <= 1) return true;
  let topDialog: HTMLElement | null = null;
  let topZ = -Infinity;
  for (const dlg of dialogs) {
    if (
      !dlg.isConnected ||
      dlg.getAttribute('aria-hidden') === 'true' ||
      dlg.closest('[aria-hidden="true"], [hidden], [inert]') ||
      dlg.getClientRects().length === 0
    ) {
      continue;
    }
    const style = window.getComputedStyle(dlg);
    if (style.display === 'none' || style.visibility === 'hidden') continue;
    const z = getEffectiveDialogZIndex(dlg);
    if (z >= topZ) {
      topZ = z;
      topDialog = dlg;
    }
  }
  return !topDialog || topDialog === selfDialog;
}

function readSeenHorrorDeaths(): HorrorDeathId[] {
  const merged = new Set<HorrorDeathId>(loadHorrorDeaths());
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(HORROR_DEATHS_SEEN_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (let i = 0; i < parsed.length; i++) {
            const item = parsed[i];
            if (typeof item === 'string' && item in HORROR_DEATH_DEFS) {
              merged.add(item as HorrorDeathId);
            }
          }
        }
      }
    }
  } catch {
    // ignore storage read / JSON errors (private mode or blocked storage)
  }
  return Array.from(merged);
}

function recordSeenHorrorDeath(id: HorrorDeathId): { deaths: HorrorDeathId[]; isNew: boolean } {
  const before = readSeenHorrorDeaths();
  const wasSeenBefore = before.includes(id);
  const theaterRec = recordHorrorDeath(id);
  const merged = new Set<HorrorDeathId>(before);
  for (let i = 0; i < theaterRec.deaths.length; i++) {
    merged.add(theaterRec.deaths[i]);
  }
  merged.add(id);
  const next = Array.from(merged);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(HORROR_DEATHS_SEEN_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore storage quota / private mode errors
  }
  return { deaths: next, isNew: !wasSeenBefore || theaterRec.isNew };
}

// ============================================================================
// Crisp 16-Bit Pixel Toolkit (Strictly ZERO ctx.shadowBlur & ZERO ctx.strokeRect)
// ============================================================================

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function easeOutCubic(x: number): number {
  const c = clamp(x, 0, 1);
  return 1 - (1 - c) * (1 - c) * (1 - c);
}

function easeInExpo(x: number): number {
  const c = clamp(x, 0, 1);
  return c === 0 ? 0 : Math.pow(2, 10 * c - 10);
}

function hash01(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.fillRect(
    Math.round(x),
    Math.round(y),
    Math.max(1, Math.round(w)),
    Math.max(1, Math.round(h))
  );
}

function drawPixLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  size: number,
  color: string
): void {
  ctx.fillStyle = color;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(
    1,
    Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / Math.max(1, size * 0.75))
  );
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    ctx.fillRect(
      Math.round(x0 + dx * f - size * 0.5),
      Math.round(y0 + dy * f - size * 0.5),
      Math.max(1, Math.round(size)),
      Math.max(1, Math.round(size))
    );
  }
}

function drawPixDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  step: number,
  color: string
): void {
  if (rx <= 0 || ry <= 0) return;
  ctx.fillStyle = color;
  const s = Math.max(1, Math.round(step));
  const top = Math.floor(-ry / s) * s;
  const bot = Math.ceil(ry / s) * s;
  for (let y = top; y <= bot; y += s) {
    const ny = y / ry;
    const rem = 1 - ny * ny;
    if (rem <= 0) continue;
    const halfW = Math.floor((Math.sqrt(rem) * rx) / s) * s;
    if (halfW <= 0) continue;
    ctx.fillRect(Math.round(cx - halfW), Math.round(cy + y), halfW * 2, s);
  }
}

function drawPixelHand(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  angleRad: number,
  fillColor: string,
  shadeColor: string,
  clawColor?: string
): void {
  ctx.save();
  ctx.translate(Math.round(cx), Math.round(cy));
  ctx.rotate(angleRad);
  const s = scale;
  px(ctx, -10 * s, 10 * s, 20 * s, 22 * s, shadeColor);
  px(ctx, -14 * s, -12 * s, 28 * s, 26 * s, fillColor);
  const fingers: Array<[number, number, number, number, number]> = [
    [-22, -4, 7, 18, -0.55],
    [-14, -36, 6, 26, -0.18],
    [-4, -42, 6, 32, -0.02],
    [6, -38, 6, 28, 0.14],
    [14, -28, 5, 22, 0.32],
  ];
  for (const [fx, fy, fw, fh, rot] of fingers) {
    ctx.save();
    ctx.translate(fx * s, (fy + fh) * s);
    ctx.rotate(rot);
    px(ctx, 0, -fh * s, fw * s, fh * s, fillColor);
    if (clawColor) {
      px(ctx, 1 * s, -(fh + 7) * s, Math.max(2, (fw - 2) * s), 8 * s, clawColor);
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawCrtScanlines(ctx: CanvasRenderingContext2D, alpha = 0.2): void {
  ctx.fillStyle = `rgba(0, 0, 0, ${alpha.toFixed(3)})`;
  for (let y = 0; y < STAGE_H; y += 3) {
    ctx.fillRect(0, y, STAGE_W, 1);
  }
}

function drawSteppedVignette(ctx: CanvasRenderingContext2D, rgb: string, strength: number): void {
  const s = clamp(strength, 0, 1);
  if (s <= 0.01) return;
  const bands = [
    { inset: 0, thick: 22, a: 0.52 * s },
    { inset: 22, thick: 26, a: 0.3 * s },
  ];
  for (const b of bands) {
    ctx.fillStyle = `rgba(${rgb}, ${b.a.toFixed(3)})`;
    ctx.fillRect(b.inset, b.inset, STAGE_W - b.inset * 2, b.thick);
    ctx.fillRect(b.inset, STAGE_H - b.inset - b.thick, STAGE_W - b.inset * 2, b.thick);
    ctx.fillRect(b.inset, b.inset + b.thick, b.thick, STAGE_H - (b.inset + b.thick) * 2);
    ctx.fillRect(STAGE_W - b.inset - b.thick, b.inset + b.thick, b.thick, STAGE_H - (b.inset + b.thick) * 2);
  }
}

// ============================================================================
// House-Style Direct In-Scene Pixel Character Execution Engine
// 13-for-13 100% Bespoke Instance-Specific Pixel Protagonist Executions!
// Transparently overlaid on the LIVE room (ZERO cheap full-screen face jumpscare!)
// ============================================================================

interface VictimPalette {
  fur: string;
  furLight: string;
  coat: string;
  scarf: string;
}

function resolveVictimPalette(character?: CharacterConfig): VictimPalette {
  const c = character as unknown as Record<string, string | undefined> | undefined;
  return {
    fur: c?.furColor || c?.hairColor || '#ea580c',
    furLight: '#fff7ed',
    coat: c?.outfitColor || c?.shirtColor || '#dc2626',
    scarf: '#fbbf24',
  };
}

function drawPixelVictimSprite(
  ctx: CanvasRenderingContext2D,
  cx: number,
  footY: number,
  pal: VictimPalette,
  pose: 'tremble' | 'snapped' | 'collapsed' | 'dragged' | 'dissolving',
  t: number,
  extra = 0,
  character?: CharacterConfig,
  reducedMotion = false
): void {
  const species = character?.species ?? 'fox';
  const nb3Id = character ? resolvePlayerNb3SpriteId(character) : 'player_fox';
  const nb3ActionId = character ? resolvePlayerNb3ActionId(character) : 'player_fox';
  const anchor = SPECIES_NB3_ANCHORS[species] ?? SPECIES_NB3_ANCHORS.fox;
  const nb3Scale = 1.42;
  const nb3PxScale = (52 * nb3Scale) / 64;
  const canUseNb3 = !character || character.mode !== 'imageSprite';

  if (canUseNb3) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    if (pose === 'collapsed') {
      // Fallen lifeless NB3 protagonist slumped flat across the floorboards!
      const fy = Math.round(footY - 11);
      ctx.save();
      ctx.translate(Math.round(cx - 2), fy);
      ctx.rotate(-1.5);
      const ok = drawNb3Sprite(ctx, nb3Id, 0, 28, {
        facing: 'right',
        moving: false,
        timeMs: 0,
        scale: 1.38,
        drawShadow: false,
        entityKey: `horror_dead_${species}`,
        characterConfig: character,
      });
      if (ok) {
        // Crisp lifeless dark X_X eye overlay & subtle crimson collar stain on slumped NB3 sprite
        const headEyeY = Math.round(28 - (59 - anchor.eyeY) * ((52 * 1.38) / 64));
        px(ctx, -6, headEyeY - 2, 4, 4, '#09090b');
        px(ctx, 2, headEyeY - 2, 4, 4, '#09090b');
        px(ctx, -5, headEyeY - 1, 2, 2, '#991b1b');
        px(ctx, 3, headEyeY - 1, 2, 2, '#991b1b');
        ctx.restore();
        ctx.restore();
        return;
      }
      ctx.restore();
    } else {
      const jitterX = !reducedMotion && pose === 'tremble' ? Math.round(Math.sin(t * 54) * 2.5) : 0;
      const x = Math.round(cx) + jitterX;
      const y = Math.round(footY) + (pose === 'dragged' ? Math.round(extra) : 0);

      if (pose === 'dragged') {
        ctx.beginPath();
        ctx.rect(x - 56, footY - 118, 112, 118);
        ctx.clip();
      }
      const dissolveAlpha = pose === 'dissolving' ? clamp(1 - extra, 0, 1) : 1;

      if (pose === 'snapped') {
        // Bespoke 2-piece NB3 neck-snap execution: lower torso frozen upright while head twists sharply +48deg!
        const neckWorldY = Math.round(y - (59 - anchor.neckY) * nb3PxScale);
        // 1) Upright lower body & torso
        ctx.save();
        ctx.beginPath();
        ctx.rect(x - 56, neckWorldY - 1, 112, 120);
        ctx.clip();
        const okBody = drawNb3Sprite(ctx, nb3Id, x, y, {
          facing: 'right',
          moving: false,
          timeMs: 0,
          scale: nb3Scale,
          drawShadow: true,
          shadowHalfW: 15,
          entityKey: `horror_snap_b_${species}`,
          characterConfig: character,
        });
        ctx.restore();

        if (okBody) {
          // 2) Violently twisted head pivoted right at the NB3 neck joint!
          const spasm = reducedMotion ? 0 : Math.sin(t * 62) * 0.05;
          ctx.save();
          ctx.translate(x, neckWorldY);
          ctx.rotate(0.84 + spasm);
          ctx.beginPath();
          ctx.rect(-56, -84, 112, 86);
          ctx.clip();
          drawNb3Sprite(ctx, nb3Id, 0, y - neckWorldY, {
            facing: 'right',
            moving: false,
            timeMs: 0,
            scale: nb3Scale,
            drawShadow: false,
            entityKey: `horror_snap_h_${species}`,
            characterConfig: character,
          });
          // Crimson slash & terrified pale eyes on snapped NB3 head
          const relEyeY = Math.round((anchor.eyeY - anchor.neckY) * nb3PxScale);
          px(ctx, -6, relEyeY - 2, 5, 4, '#f8fafc');
          px(ctx, 2, relEyeY - 2, 5, 4, '#f8fafc');
          px(ctx, -4, relEyeY - 1, 2, 2, '#b91c1c');
          px(ctx, 4, relEyeY - 1, 2, 2, '#b91c1c');
          ctx.restore();
          // Crimson streak at snapped neck seam
          px(ctx, x - 9, neckWorldY - 2, 18, 4, '#991b1b');
          px(ctx, x - 6, neckWorldY - 1, 12, 2, '#ef4444');
          ctx.restore();
          return;
        }
      } else {
        // Single panicked pose when dragged; trembling / dissolving NB3 front pose otherwise!
        let ok = false;
        if (pose === 'dragged') {
          ok = drawNb3ActionPose(ctx, nb3ActionId, 'cheer_joy', x, y, {
            facing: 'right',
            scale: nb3Scale,
            drawShadow: false,
            alpha: dissolveAlpha,
            characterConfig: character,
          });
        }
        if (!ok) {
          ok = drawNb3Sprite(ctx, nb3Id, x, y, {
            facing: 'right',
            moving: false,
            timeMs: Math.round(t * 1000),
            scale: nb3Scale,
            drawShadow: pose !== 'dragged',
            shadowHalfW: 15,
            alpha: dissolveAlpha,
            entityKey: `horror_v_${species}`,
            characterConfig: character,
          });
        }
        if (ok) {
          if (pose === 'tremble' || pose === 'dragged') {
            // Panicked cold-blue pixel sweat drop flying off temple
            const swY = Math.round(y - (59 - anchor.eyeY) * nb3PxScale - 8 + (Math.floor(t * 14) % 4));
            px(ctx, x + 15, swY, 3, 5, '#38bdf8');
            px(ctx, x + 16, swY + 1, 1, 2, '#e0f2fe');
          } else if (pose === 'dissolving' && extra > 0.05) {
            // Spirit-fire cyan ash streaks peeling upward from NB3 silhouette
            for (let i = 0; i < 8; i++) {
              const ax = x - 16 + ((i * 7 + Math.floor(t * 32)) % 32);
              const ay = y - 14 - ((i * 9 + Math.floor(t * 48)) % 56);
              px(ctx, ax, ay, 3, 2, i % 2 === 0 ? '#e0f2fe' : '#38bdf8');
            }
          }
          ctx.restore();
          return;
        }
      }
    }
    ctx.restore();
  }

  ctx.save();
  if (pose === 'collapsed') {
    // Koi-grade fallen Furry protagonist on the floorboards (pointed fox ears, cheek ruffs, fluffy tail!)
    const fy = Math.round(footY - 5);
    // Outstretched boots & fluffy white-tipped fox tail
    px(ctx, cx - 35, fy - 4, 14, 6, '#1e293b');
    px(ctx, cx - 44, fy - 10, 15, 8, '#18181b');
    px(ctx, cx - 43, fy - 9, 13, 6, pal.fur);
    px(ctx, cx - 45, fy - 8, 6, 4, pal.furLight);
    // Layered coat torso + golden scarf
    px(ctx, cx - 22, fy - 12, 26, 14, '#18181b');
    px(ctx, cx - 20, fy - 10, 22, 10, pal.coat);
    px(ctx, cx - 18, fy - 8, 16, 4, '#991b1b');
    px(ctx, cx + 1, fy - 11, 4, 12, pal.scarf);
    // Rounded Furry fox head with cheek tufts, pointed ears & tapered snout (zero square box!)
    px(ctx, cx + 5, fy - 16, 22, 17, '#18181b');
    px(ctx, cx + 7, fy - 15, 18, 15, pal.fur);
    px(ctx, cx + 10, fy - 7, 15, 6, pal.furLight);
    px(ctx, cx + 23, fy - 6, 4, 4, pal.furLight); // tapered snout tip
    px(ctx, cx + 26, fy - 5, 2, 2, '#09090b'); // dark nose
    // Pointed furry ears slumped backward
    px(ctx, cx + 10, fy - 21, 7, 6, '#18181b');
    px(ctx, cx + 11, fy - 20, 5, 5, pal.fur);
    px(ctx, cx + 12, fy - 19, 3, 3, '#fda4af');
    px(ctx, cx + 19, fy - 20, 7, 6, '#18181b');
    px(ctx, cx + 20, fy - 19, 5, 5, pal.fur);
    // Lifeless crossed eyes
    px(ctx, cx + 13, fy - 12, 2, 2, '#09090b');
    px(ctx, cx + 17, fy - 12, 2, 2, '#09090b');
    px(ctx, cx + 15, fy - 10, 2, 2, '#09090b');
    ctx.restore();
    return;
  }

  const jitterX = !reducedMotion && pose === 'tremble' ? Math.round(Math.sin(t * 54) * 2.5) : 0;
  const x = Math.round(cx) + jitterX;
  const y = Math.round(footY) + (pose === 'dragged' ? Math.round(extra) : 0);

  if (pose === 'dragged') {
    ctx.beginPath();
    ctx.rect(x - 40, footY - 96, 80, 96);
    ctx.clip();
  }
  if (pose === 'dissolving') {
    ctx.globalAlpha = clamp(1 - extra, 0, 1);
  }

  px(ctx, x - 14, y - 4, 28, 6, 'rgba(0, 0, 0, 0.52)');
  px(ctx, x - 8, y - 15, 6, 14, '#1e293b');
  px(ctx, x + 2, y - 15, 6, 14, '#1e293b');
  // Fluffy curved Furry tail
  px(ctx, x - 24, y - 24, 14, 10, '#18181b');
  px(ctx, x - 23, y - 23, 12, 8, pal.fur);
  px(ctx, x - 25, y - 22, 6, 5, pal.furLight);
  // Layered coat + scarf
  px(ctx, x - 12, y - 37, 24, 23, '#18181b');
  px(ctx, x - 10, y - 35, 20, 19, pal.coat);
  px(ctx, x - 10, y - 35, 20, 4, pal.scarf);
  if (pose === 'tremble' || pose === 'dragged') {
    px(ctx, x - 18, y - 43, 6, 13, pal.coat);
    px(ctx, x + 12, y - 43, 6, 13, pal.coat);
  } else {
    px(ctx, x - 16, y - 33, 5, 15, pal.coat);
    px(ctx, x + 11, y - 33, 5, 15, pal.coat);
  }

  // Rounded Koi-grade Furry head with pointed pink-inner ears & cheek tufts
  ctx.save();
  ctx.translate(x, y - 41);
  if (pose === 'snapped') {
    ctx.rotate(0.95);
  }
  // Pointed fox ears
  px(ctx, -13, -31, 8, 12, '#18181b');
  px(ctx, -12, -29, 6, 9, pal.fur);
  px(ctx, -11, -27, 4, 6, '#fda4af');
  px(ctx, 5, -31, 8, 12, '#18181b');
  px(ctx, 6, -29, 6, 9, pal.fur);
  px(ctx, 7, -27, 4, 6, '#fda4af');
  // Rounded head + flared cheek ruffs
  px(ctx, -13, -22, 26, 21, '#18181b');
  px(ctx, -16, -12, 5, 6, '#18181b');
  px(ctx, 11, -12, 5, 6, '#18181b');
  px(ctx, -11, -20, 22, 17, pal.fur);
  px(ctx, -15, -11, 5, 4, pal.furLight);
  px(ctx, 10, -11, 5, 4, pal.furLight);
  px(ctx, -9, -10, 18, 7, pal.furLight);
  px(ctx, -2, -9, 4, 2, '#09090b'); // dark nose
  if (pose === 'snapped') {
    px(ctx, -8, -16, 5, 4, '#f8fafc');
    px(ctx, 3, -16, 5, 4, '#f8fafc');
    px(ctx, -6, -15, 1, 1, '#991b1b');
    px(ctx, 5, -15, 1, 1, '#991b1b');
  } else {
    px(ctx, -8, -17, 5, 5, '#f8fafc');
    px(ctx, 3, -17, 5, 5, '#f8fafc');
    px(ctx, -6, -15, 2, 2, '#09090b');
    px(ctx, 5, -15, 2, 2, '#09090b');
  }
  ctx.restore();
  ctx.restore();
}

function drawCrimsonSplatterBurst(
  ctx: CanvasRenderingContext2D,
  cx: number,
  floorY: number,
  burstP: number,
  seed = 17,
  primaryHex = '#b91c1c',
  brightHex = '#ef4444'
): void {
  if (burstP <= 0.01) return;
  const p = easeOutCubic(clamp(burstP, 0, 1));
  drawPixDisc(ctx, cx, floorY + 2, 18 + p * 68, 5 + p * 17, 3, '#4c0519');
  drawPixDisc(ctx, cx + 10, floorY + 3, 12 + p * 48, 4 + p * 12, 3, primaryHex);
  for (let i = 0; i < 42; i++) {
    const ang = -Math.PI * 0.92 + hash01(i * 13.7 + seed) * Math.PI * 0.84;
    const speed = 32 + hash01(i * 29.3 + seed) * 128;
    const flightT = clamp(burstP * 1.45, 0, 1);
    const dx = Math.cos(ang) * speed * flightT;
    const dy = Math.sin(ang) * speed * 0.72 * flightT + 155 * flightT * flightT;
    const bx = Math.round(cx + dx);
    const by = Math.min(floorY + 18 + Math.round(hash01(i * 5.1) * 14), Math.round(floorY - 34 + dy));
    const sz = i % 3 === 0 ? 4 : i % 2 === 0 ? 3 : 2;
    px(ctx, bx, by, sz, sz, i % 4 === 0 ? brightHex : i % 2 === 0 ? primaryHex : '#7f1d1d');
  }
}

function drawPixelStalkerExecutioner(
  ctx: CanvasRenderingContext2D,
  cx: number,
  footY: number,
  _grabProgress: number,
  snapped: boolean,
  t: number
): void {
  // Reuse our Koi-grade Corrupted Horror Furry Stag-Wolf Wraith (ZERO goofy blocks!)
  drawKoiHorrorFurryWraith(ctx, cx, footY, {
    kind: 'fireplace_wraith',
    facing: 1,
    t,
    scale: 1.24,
    mode: snapped ? 'execute_loom' : 'execute_grab',
  });
}

function drawPixelClockGear(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  angle: number,
  bodyCol: string,
  rimCol: string
): void {
  ctx.save();
  ctx.translate(Math.round(cx), Math.round(cy));
  ctx.rotate(angle);
  drawPixDisc(ctx, 0, 0, r, r, 4, rimCol);
  drawPixDisc(ctx, 0, 0, r - 6, r - 6, 4, bodyCol);
  drawPixDisc(ctx, 0, 0, Math.max(6, r * 0.28), Math.max(6, r * 0.28), 3, '#0f172a');
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const tx = Math.cos(a) * (r + 5);
    const ty = Math.sin(a) * (r + 5);
    px(ctx, tx - 6, ty - 6, 12, 12, rimCol);
  }
  ctx.restore();
}

function triggerDeathBeatFx(
  fxMgr: PixelFxManager,
  visualKind: HorrorDeathDef['visualKind'],
  beat: 'buildup' | 'strike',
  cx: number,
  floorY: number
): void {
  switch (visualKind) {
    // Beast / Claw / Neck-snap executions
    case 'neck_snap_crimson':
      if (beat === 'buildup') {
        fxMgr.spawn('grasping_hands', cx, floorY + 4, {
          palette: 'shadow',
          scale: 0.85,
          alpha: 0.72,
          speed: 1.35,
        });
      } else {
        fxMgr.spawn('claw_swipe', cx - 46, floorY + 2, {
          palette: 'blood',
          scale: 1.25,
          alpha: 0.95,
          speed: 1.25,
        });
        fxMgr.spawn('crit_hit', cx, floorY, {
          palette: 'blood',
          scale: 0.9,
          alpha: 0.95,
          speed: 1.2,
        });
      }
      break;

    // Abyssal whale maw bite & shattered aquarium glass
    case 'whale_maw':
      if (beat === 'buildup') {
        fxMgr.spawn('frost_nova', cx, floorY + 4, {
          palette: 'water',
          scale: 0.8,
          alpha: 0.8,
          speed: 1.35,
        });
      } else {
        fxMgr.spawn('claw_swipe', cx - 42, floorY - 4, {
          palette: 'blood',
          scale: 1.25,
          alpha: 0.95,
          speed: 1.2,
        });
        fxMgr.spawn('crit_hit', cx, floorY - 6, {
          palette: 'ice',
          scale: 0.9,
          alpha: 0.95,
          speed: 1.2,
        });
      }
      break;

    // Shadow / Cloaked cleaners encirclement
    case 'cloak_gaze':
      if (beat === 'buildup') {
        fxMgr.spawn('grasping_hands', cx, floorY + 4, {
          palette: 'shadow',
          scale: 1.1,
          alpha: 0.86,
          speed: 1.25,
        });
      } else {
        fxMgr.spawn('dark_explosion', cx, floorY, {
          palette: 'shadow',
          scale: 0.76,
          alpha: 0.86,
          speed: 1.35,
        });
        fxMgr.spawn('crit_hit', cx, floorY, {
          palette: 'blood',
          scale: 0.85,
          alpha: 0.92,
          speed: 1.2,
        });
      }
      break;

    // Poisoned wine curse & shatter
    case 'poison_shatter':
      if (beat === 'buildup') {
        fxMgr.spawn('curse', cx, floorY, {
          palette: 'poison',
          scale: 1.05,
          alpha: 0.86,
          speed: 1.35,
        });
      } else {
        fxMgr.spawn('dark_explosion', cx + 6, floorY, {
          palette: 'shadow',
          scale: 0.68,
          alpha: 0.84,
          speed: 1.4,
        });
        fxMgr.spawn('hit_spark', cx + 6, floorY - 4, {
          palette: 'blood',
          scale: 0.95,
          alpha: 0.95,
          speed: 1.2,
        });
      }
      break;

    // Chimney guillotine blade chop
    case 'chimney_blade':
      if (beat === 'buildup') {
        fxMgr.spawn('grasping_hands', cx, floorY + 4, {
          palette: 'shadow',
          scale: 0.9,
          alpha: 0.74,
          speed: 1.3,
        });
      } else {
        fxMgr.spawn('scythe_reap', cx, floorY, {
          palette: 'blood',
          scale: 1.15,
          alpha: 0.95,
          speed: 1.35,
        });
        fxMgr.spawn('crit_hit', cx, floorY, {
          palette: 'blood',
          scale: 0.9,
          alpha: 0.95,
          speed: 1.25,
        });
      }
      break;

    // Train seat 44 conductor iron clamp & curse
    case 'seat44_conductor':
      if (beat === 'buildup') {
        fxMgr.spawn('grasping_hands', cx, floorY + 4, {
          palette: 'shadow',
          scale: 1.1,
          alpha: 0.84,
          speed: 1.25,
        });
      } else {
        fxMgr.spawn('curse', cx, floorY, {
          palette: 'blood',
          scale: 1.1,
          alpha: 0.88,
          speed: 1.35,
        });
        fxMgr.spawn('crit_hit', cx, floorY, {
          palette: 'blood',
          scale: 0.9,
          alpha: 0.94,
          speed: 1.25,
        });
      }
      break;

    // Train floor vent black mist grasping hands
    case 'mist_hands':
      if (beat === 'buildup') {
        fxMgr.spawn('grasping_hands', cx, floorY + 4, {
          palette: 'shadow',
          scale: 1.15,
          alpha: 0.9,
          speed: 1.2,
        });
      } else {
        fxMgr.spawn('dark_explosion', cx, floorY, {
          palette: 'shadow',
          scale: 0.76,
          alpha: 0.86,
          speed: 1.35,
        });
      }
      break;

    // Lighthouse sea hatch abyssal flood
    case 'sea_hatch_flood':
      if (beat === 'buildup') {
        fxMgr.spawn('grasping_hands', cx, floorY + 6, {
          palette: 'water',
          scale: 1.05,
          alpha: 0.84,
          speed: 1.25,
        });
      } else {
        fxMgr.spawn('frost_nova', cx, floorY + 4, {
          palette: 'ice',
          scale: 0.9,
          alpha: 0.86,
          speed: 1.3,
        });
        fxMgr.spawn('hit_spark', cx, floorY - 6, {
          palette: 'ice',
          scale: 1.0,
          alpha: 0.95,
          speed: 1.2,
        });
      }
      break;

    // Lighthouse clockwork bronze gears crush
    case 'gear_teeth':
      if (beat === 'buildup') {
        fxMgr.spawn('hit_spark', cx, floorY - 10, {
          palette: 'gold',
          scale: 0.9,
          alpha: 0.92,
          speed: 1.2,
        });
      } else {
        fxMgr.spawn('scythe_reap', cx, floorY, {
          palette: 'blood',
          scale: 1.15,
          alpha: 0.92,
          speed: 1.35,
        });
        fxMgr.spawn('crit_hit', cx, floorY, {
          palette: 'blood',
          scale: 0.92,
          alpha: 0.95,
          speed: 1.25,
        });
      }
      break;

    // Maple night cracked fox mask soul curse
    case 'cracked_fox_mask':
      if (beat === 'buildup') {
        fxMgr.spawn('grasping_hands', cx, floorY + 4, {
          palette: 'shadow',
          scale: 1.1,
          alpha: 0.85,
          speed: 1.25,
        });
      } else {
        fxMgr.spawn('curse', cx, floorY, {
          palette: 'blood',
          scale: 1.12,
          alpha: 0.88,
          speed: 1.35,
        });
        fxMgr.spawn('claw_swipe', cx - 42, floorY, {
          palette: 'blood',
          scale: 1.1,
          alpha: 0.92,
          speed: 1.25,
        });
      }
      break;

    // Maple night 100th white flame spirit lantern
    case 'white_flame_lantern':
      if (beat === 'buildup') {
        fxMgr.spawn('curse', cx, floorY, {
          palette: 'ice',
          scale: 1.05,
          alpha: 0.86,
          speed: 1.25,
        });
      } else {
        fxMgr.spawn('frost_nova', cx, floorY + 2, {
          palette: 'ice',
          scale: 0.92,
          alpha: 0.86,
          speed: 1.35,
        });
        fxMgr.spawn('scythe_reap', cx, floorY, {
          palette: 'ice',
          scale: 1.15,
          alpha: 0.92,
          speed: 1.25,
        });
      }
      break;

    // Ghost ship cursed blood-sealed chest
    case 'cursed_chest_eyes':
      if (beat === 'buildup') {
        fxMgr.spawn('grasping_hands', cx + 8, floorY + 4, {
          palette: 'shadow',
          scale: 1.1,
          alpha: 0.86,
          speed: 1.25,
        });
      } else {
        fxMgr.spawn('scythe_reap', cx + 10, floorY, {
          palette: 'ice',
          scale: 1.15,
          alpha: 0.92,
          speed: 1.3,
        });
        fxMgr.spawn('dark_explosion', cx + 10, floorY, {
          palette: 'shadow',
          scale: 0.72,
          alpha: 0.84,
          speed: 1.35,
        });
      }
      break;

    // Ghost ship abyssal anchor chains
    case 'abyssal_chains':
      if (beat === 'buildup') {
        fxMgr.spawn('grasping_hands', cx, floorY + 4, {
          palette: 'water',
          scale: 1.1,
          alpha: 0.84,
          speed: 1.25,
        });
      } else {
        fxMgr.spawn('scythe_reap', cx, floorY, {
          palette: 'ice',
          scale: 1.15,
          alpha: 0.92,
          speed: 1.3,
        });
        fxMgr.spawn('hit_spark', cx, floorY - 4, {
          palette: 'ice',
          scale: 1.05,
          alpha: 0.95,
          speed: 1.2,
        });
      }
      break;
  }
}

function renderInScenePixelExecution(
  ctx: CanvasRenderingContext2D,
  def: HorrorDeathDef,
  pal: VictimPalette,
  t: number,
  fxMgr: PixelFxManager,
  character?: CharacterConfig,
  reducedMotion = false
): void {
  // Keep canvas TRANSPARENT so the LIVE room stays visible right behind the execution!
  ctx.clearRect(0, 0, STAGE_W, STAGE_H);

  const EXEC_T = 0.65;
  const cx = STAGE_W / 2;
  const floorY = 220;

  // 1. Sudden dramatic spotlight darkening over the LIVE room
  const darkIn = easeOutCubic(clamp(t / 0.45, 0, 1));
  const spotR = t < EXEC_T ? 152 - darkIn * 26 : 122;
  const grad = ctx.createRadialGradient(cx, floorY - 30, 34, cx, floorY - 30, spotR * 2.1);
  grad.addColorStop(0, `rgba(12, 3, 8, ${(0.1 * darkIn).toFixed(3)})`);
  grad.addColorStop(0.55, `rgba(8, 2, 7, ${(0.62 * darkIn).toFixed(3)})`);
  grad.addColorStop(1, `rgba(4, 1, 5, ${(0.92 * darkIn).toFixed(3)})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  const prepP = clamp(t / EXEC_T, 0, 1);
  const strikeElapsed = Math.max(0, t - EXEC_T);
  const executed = t >= EXEC_T;
  const collapseP = clamp((t - (EXEC_T + 0.34)) / 0.35, 0, 1);
  const collapsed = t >= EXEC_T + 0.34;
  const burstP = clamp(strikeElapsed / 0.72, 0, 1);

  ctx.save();
  const camZoom = 1.0 + easeOutCubic(clamp(t / 0.88, 0, 1)) * (reducedMotion ? 0.08 : 0.36);
  ctx.translate(cx, floorY - 28);
  ctx.scale(camZoom, camZoom);
  ctx.translate(-cx, -(floorY - 28));

  switch (def.visualKind) {
    // 1. 壁炉/暗渠追逐 — 血眼诡异折颈猩红处决
    case 'neck_snap_crimson': {
      if (executed) drawCrimsonSplatterBurst(ctx, cx, floorY, burstP, 44);
      const stalkerOffset = executed ? 0 : (1 - prepP) * 44;
      drawPixelStalkerExecutioner(ctx, cx - stalkerOffset, floorY - 4, prepP, executed, t);
      drawPixelVictimSprite(ctx, cx + (collapsed ? 8 : 0), floorY, pal, collapsed ? 'collapsed' : executed ? 'snapped' : 'tremble', t, 0, character, reducedMotion);
      break;
    }

    // 2. 暴风雪山庄 — 黑莓毒酒碎杯吐血倒地
    case 'poison_shatter': {
      if (executed) drawCrimsonSplatterBurst(ctx, cx + 6, floorY, burstP * 0.9, 21, '#7e22ce', '#dc2626');
      const cupY = executed ? floorY - 2 : floorY - 34 + prepP * 30;
      px(ctx, cx + 22, cupY, 8, 5, '#c084fc');
      px(ctx, cx + 24, cupY + 4, 4, 4, '#fbbf24');
      if (executed) {
        px(ctx, cx + 15, floorY + 1, 6, 3, '#a855f7');
        px(ctx, cx + 31, floorY + 2, 5, 3, '#e9d5ff');
        px(ctx, cx + 24, floorY + 5, 4, 2, '#dc2626');
      }
      // Rising purple-green poison vapors around protagonist
      for (let i = 0; i < 6; i++) {
        const py = floorY - 30 - ((t * 40 + i * 11) % 34);
        const pxPos = cx - 12 + i * 5 + Math.round(Math.sin(t * 6 + i) * 3);
        px(ctx, pxPos, py, 3, 3, 'rgba(192, 132, 252, 0.72)');
      }
      drawPixelVictimSprite(ctx, cx, floorY, pal, collapsed ? 'collapsed' : 'tremble', t, 0, character, reducedMotion);
      break;
    }

    // 3. 暴风雪山庄 — 烟道钢刃断头台斩落
    case 'chimney_blade': {
      if (executed) drawCrimsonSplatterBurst(ctx, cx, floorY, burstP, 88);
      drawPixelVictimSprite(ctx, cx, floorY, pal, collapsed ? 'collapsed' : executed ? 'snapped' : 'tremble', t, 0, character, reducedMotion);
      const bladeDrop = executed ? 1 : easeInExpo(prepP) * 0.3;
      const bladeY = Math.round(-44 + bladeDrop * (floorY - 6));
      px(ctx, cx - 2, -40, 4, Math.max(0, bladeY + 40), '#64748b');
      px(ctx, cx - 36, bladeY - 24, 72, 24, '#cbd5e1');
      px(ctx, cx - 32, bladeY - 5, 64, 6, '#f8fafc');
      if (executed) px(ctx, cx - 30, bladeY - 7, 60, 8, '#b91c1c');
      break;
    }

    // 4. 404动物园 — 鲸鱼馆防弹玻璃爆裂 + 深海巨鲸利齿吞噬
    case 'whale_maw': {
      // Dark abyssal seawater surging from behind shattered aquarium glass
      const floodH = executed ? easeOutCubic(burstP) * 145 : prepP * 32;
      px(ctx, 40, floorY + 26 - floodH, STAGE_W - 80, floodH + 40, 'rgba(7, 32, 58, 0.72)');
      if (executed) drawCrimsonSplatterBurst(ctx, cx, floorY, burstP * 0.85, 11, '#0369a1', '#ef4444');
      // Colossal jagged abyssal blue-whale upper & lower jaws clamping over protagonist!
      const jawGap = executed ? Math.max(0, 62 - easeOutCubic(burstP * 1.6) * 58) : 68;
      // Upper jaw descending
      px(ctx, cx - 78, floorY - 102 - jawGap * 0.5, 156, 36, '#0c2438');
      px(ctx, cx - 74, floorY - 74 - jawGap * 0.5, 148, 8, '#1e3a5f');
      // Glowing cyan abyssal compound eyes on whale brow
      px(ctx, cx - 48, floorY - 94 - jawGap * 0.5, 10, 6, '#38bdf8');
      px(ctx, cx + 38, floorY - 94 - jawGap * 0.5, 10, 6, '#38bdf8');
      // Jagged whale teeth
      for (let i = -5; i <= 5; i++) {
        px(ctx, cx + i * 13 - 3, floorY - 66 - jawGap * 0.5, 6, 14, '#e0f2fe');
      }
      if (!collapsed) {
        drawPixelVictimSprite(ctx, cx, floorY, pal, executed ? 'snapped' : 'tremble', t, 0, character, reducedMotion);
      }
      // Flying shattered blue glass shards
      for (let s = 0; s < 16; s++) {
        const sx = cx + Math.cos(s * 1.9) * (24 + burstP * 120);
        const sy = floorY - 40 + Math.sin(s * 2.3) * (18 + burstP * 70);
        px(ctx, sx, sy, 6, 4, 'rgba(186, 230, 253, 0.82)');
      }
      break;
    }

    // 5. 404动物园 — 七名无瞳黑衣清道夫左右合围吞噬
    case 'cloak_gaze': {
      if (executed) drawCrimsonSplatterBurst(ctx, cx, floorY, burstP, 33, '#881337', '#ef4444');
      drawPixelVictimSprite(ctx, cx, floorY, pal, collapsed ? 'collapsed' : 'tremble', t, 0, character, reducedMotion);
      // Four tall faceless black-cloaked cleaners marching inward from left & right!
      const closeIn = executed ? 1 : prepP * 0.7;
      const slots = [
        { side: -1, dist: 105 - closeIn * 78 },
        { side: 1, dist: 105 - closeIn * 78 },
        { side: -1, dist: 148 - closeIn * 92 },
        { side: 1, dist: 148 - closeIn * 92 },
      ];
      for (const cl of slots) {
        const x = Math.round(cx + cl.side * cl.dist);
        px(ctx, x - 18, floorY - 82, 36, 84, '#050408');
        px(ctx, x - 14, floorY - 94, 28, 18, '#09070f');
        // Blank pupil-less pale white eyes glaring from inside the hood
        px(ctx, x - 8, floorY - 86, 5, 3, '#f8fafc');
        px(ctx, x + 3, floorY - 86, 5, 3, '#f8fafc');
      }
      break;
    }

    // 6. K404列车 — 44号座无头检票员铁钳处决
    case 'seat44_conductor': {
      if (executed) drawCrimsonSplatterBurst(ctx, cx, floorY, burstP, 44);
      // Retro headless brass-button conductor stepping behind protagonist
      const condX = Math.round(cx - (executed ? 18 : 68 - prepP * 44));
      px(ctx, condX - 18, floorY - 68, 36, 70, '#0f172a');
      px(ctx, condX - 14, floorY - 64, 28, 46, '#1e293b');
      // Brass uniform buttons + glowing 00:04 red badge on empty collar
      for (let b = 0; b < 3; b++) px(ctx, condX - 2, floorY - 52 + b * 11, 4, 4, '#fbbf24');
      px(ctx, condX - 10, floorY - 72, 20, 6, '#991b1b');
      // Floating glowing 00:04 pocketwatch above empty neck
      drawPixDisc(ctx, condX, floorY - 86, 12, 12, 2, '#f59e0b');
      drawPixDisc(ctx, condX, floorY - 86, 9, 9, 2, '#09090b');
      px(ctx, condX - 1, floorY - 92, 2, 7, '#ef4444');
      px(ctx, condX, floorY - 86, 6, 2, '#ef4444');
      // Giant steel ticket-punch clamp slamming onto victim!
      const clampX = executed ? cx - 6 : condX + 18;
      px(ctx, clampX, floorY - 46, 28, 7, '#94a3b8');
      px(ctx, clampX + 18, floorY - 52, 10, 18, '#e2e8f0');
      if (executed) px(ctx, cx - 2, floorY - 48, 8, 8, '#ef4444');
      drawPixelVictimSprite(ctx, cx + (collapsed ? 10 : 0), floorY, pal, collapsed ? 'collapsed' : executed ? 'snapped' : 'tremble', t, 0, character, reducedMotion);
      break;
    }

    // 7. K404列车 — 地板通风口黑雾惨白群手拖拽吞噬
    case 'mist_hands': {
      const dragSink = executed ? easeOutCubic(clamp(strikeElapsed / 0.85, 0, 1)) * 62 : 0;
      // Expanding black-mist grate fissure right under the protagonist's boots
      drawPixDisc(ctx, cx, floorY + 2, 30 + clamp(t / 0.8, 0, 1) * 58, 9 + clamp(t / 0.8, 0, 1) * 15, 3, '#050208');
      if (executed) drawCrimsonSplatterBurst(ctx, cx, floorY, burstP * 0.72, 63);
      drawPixelVictimSprite(ctx, cx, floorY, pal, executed ? 'dragged' : 'tremble', t, dragSink, character, reducedMotion);
      // Four pale mist hands erupting upward from the carriage floor vent to yank victim down!
      drawPixelHand(ctx, cx - 26, floorY - 16 + dragSink * 0.35, 0.78, 0.42, '#cbd5e1', '#475569', '#dc2626');
      drawPixelHand(ctx, cx + 26, floorY - 14 + dragSink * 0.35, 0.78, -0.42, '#cbd5e1', '#475569', '#dc2626');
      drawPixelHand(ctx, cx - 10, floorY - 2 + dragSink * 0.25, 0.68, 0.15, '#94a3b8', '#334155', '#991b1b');
      drawPixelHand(ctx, cx + 12, floorY - 4 + dragSink * 0.25, 0.68, -0.18, '#94a3b8', '#334155', '#991b1b');
      break;
    }

    // 8. 潮雾灯塔 — 海底暗舱爆裂灌水吞没
    case 'sea_hatch_flood': {
      const surge = executed ? easeOutCubic(burstP) : prepP * 0.2;
      // Circular iron sea-hatch burst open beneath protagonist
      drawPixDisc(ctx, cx, floorY + 4, 48, 14, 3, '#1e293b');
      drawPixDisc(ctx, cx, floorY + 4, 40, 10, 3, '#041221');
      // Gushing dark-teal seawater geyser + drowning drag
      const geyserH = 20 + surge * 130;
      px(ctx, cx - 34, floorY - geyserH, 68, geyserH + 8, 'rgba(14, 116, 144, 0.55)');
      px(ctx, cx - 22, floorY - geyserH - 12, 44, geyserH + 16, 'rgba(8, 47, 73, 0.78)');
      drawPixelVictimSprite(ctx, cx, floorY, pal, executed ? 'dragged' : 'tremble', t, surge * 54, character, reducedMotion);
      // Swirling white foam + ghostly cyan drowned-sailor wisps
      for (let f = 0; f < 14; f++) {
        const fx = cx - 44 + ((f * 19 + Math.floor(t * 40)) % 88);
        const fy = floorY - Math.round(hash01(f * 7.1) * geyserH);
        px(ctx, fx, fy, 5, 3, f % 2 === 0 ? '#bae6fd' : '#38bdf8');
      }
      break;
    }

    // 9. 潮雾灯塔 — 钟楼双巨型青铜齿轮合拢碾压
    case 'gear_teeth': {
      if (executed) drawCrimsonSplatterBurst(ctx, cx, floorY, burstP, 77);
      const gearOffset = executed ? 28 : 96 - prepP * 58;
      drawPixelVictimSprite(ctx, cx, floorY, pal, collapsed ? 'collapsed' : executed ? 'snapped' : 'tremble', t, 0, character, reducedMotion);
      drawPixelClockGear(ctx, cx - gearOffset - 32, floorY - 36, 44, t * 2.8, '#92400e', '#f59e0b');
      drawPixelClockGear(ctx, cx + gearOffset + 32, floorY - 36, 44, -t * 2.8, '#78350f', '#fbbf24');
      // Flying brass friction sparks on crush!
      if (executed) {
        for (let sp = 0; sp < 14; sp++) {
          const sx = cx + Math.cos(sp * 2.1) * (10 + burstP * 74);
          const sy = floorY - 36 + Math.sin(sp * 2.7) * (10 + burstP * 60);
          px(ctx, sx, sy, 3, 3, '#fde047');
        }
      }
      break;
    }

    // 10. 枫夜百鬼行 — 裂纹狐面强扣噬魂 + 血枫旋风
    case 'cracked_fox_mask': {
      if (executed) drawCrimsonSplatterBurst(ctx, cx, floorY, burstP, 55, '#be123c', '#fb7185');
      drawPixelVictimSprite(ctx, cx, floorY, pal, collapsed ? 'collapsed' : executed ? 'snapped' : 'tremble', t, 0, character, reducedMotion);
      // Cursed white-and-vermilion fox mask descending onto protagonist's face & cracking!
      const maskY = executed ? floorY - 56 : floorY - 122 + prepP * 62;
      px(ctx, cx - 18, maskY - 14, 36, 26, '#f8fafc');
      px(ctx, cx - 18, maskY - 24, 10, 12, '#f8fafc');
      px(ctx, cx + 8, maskY - 24, 10, 12, '#f8fafc');
      px(ctx, cx - 14, maskY - 20, 4, 7, '#dc2626');
      px(ctx, cx + 10, maskY - 20, 4, 7, '#dc2626');
      px(ctx, cx - 11, maskY - 4, 8, 4, '#09090b');
      px(ctx, cx + 3, maskY - 4, 8, 4, '#09090b');
      if (executed) {
        // Jagged black-crimson crack down the mask center + swirling crimson maple leaves!
        drawPixLine(ctx, cx, maskY - 14, cx - 3, maskY + 12, 3, '#991b1b');
        for (let l = 0; l < 18; l++) {
          const ang = t * 4 + l * 0.65;
          const r = 20 + burstP * 72 + (l % 3) * 12;
          px(ctx, cx + Math.cos(ang) * r, floorY - 38 + Math.sin(ang) * r * 0.45, 6, 4, l % 2 === 0 ? '#e11d48' : '#fb7185');
        }
      }
      break;
    }

    // 11. 枫夜百鬼行 — 第一百盏白焰鬼灯降临焚魂化灰
    case 'white_flame_lantern': {
      // Ghostly pale-white spirit lantern lowering from above
      const lanY = executed ? floorY - 108 : floorY - 155 + prepP * 45;
      px(ctx, cx - 1, -40, 2, Math.max(0, lanY + 40), '#cbd5e1');
      px(ctx, cx - 18, lanY - 16, 36, 36, '#f1f5f9');
      px(ctx, cx - 14, lanY - 20, 28, 5, '#0f172a');
      px(ctx, cx - 14, lanY + 19, 28, 5, '#0f172a');
      px(ctx, cx - 6, lanY - 6, 12, 16, '#38bdf8');
      // Icy white-cyan pillar of spirit fire incinerating the pixel protagonist into drifting silver ash!
      if (executed) {
        const pillarW = Math.round(52 * (1 - burstP * 0.25));
        px(ctx, cx - pillarW / 2, lanY + 20, pillarW, floorY - lanY - 14, 'rgba(224, 242, 254, 0.55)');
        px(ctx, cx - pillarW / 4, lanY + 20, pillarW / 2, floorY - lanY - 14, 'rgba(255, 255, 255, 0.82)');
        for (let a = 0; a < 28; a++) {
          const ax = cx + (hash01(a * 11.3) - 0.5) * 86;
          const ay = floorY - ((t * 55 + hash01(a * 19.7) * 90) % 120);
          px(ctx, ax, ay, 3, 3, a % 2 === 0 ? '#f8fafc' : '#7dd3fc');
        }
      }
      drawPixelVictimSprite(ctx, cx, floorY, pal, executed ? 'dissolving' : 'tremble', t, executed ? clamp(burstP * 1.1, 0, 0.92) : 0, character, reducedMotion);
      break;
    }

    // 12. 星潮幽灵船 — 血封财箱弹开 + 幽绿海藤触手缠杀
    case 'cursed_chest_eyes': {
      if (executed) drawCrimsonSplatterBurst(ctx, cx + 12, floorY, burstP, 61, '#0f766e', '#14b8a6');
      // Iron-bound cursed strongbox snapping open beside the protagonist!
      const bx = cx - 64;
      px(ctx, bx - 22, floorY - 28, 44, 28, '#3f2314');
      px(ctx, bx - 24, floorY - (executed ? 46 : 34), 48, 12, '#5c331c');
      // Venomous glowing teal eyes inside open chest lid
      if (executed) {
        px(ctx, bx - 10, floorY - 34, 6, 4, '#2dd4bf');
        px(ctx, bx + 4, floorY - 34, 6, 4, '#2dd4bf');
        // Dark kelp tentacles shooting from chest and coiling tightly around protagonist!
        for (let k = 0; k < 4; k++) {
          drawPixLine(ctx, bx + 16, floorY - 24 + k * 4, cx + 10, floorY - 46 + k * 12, 4, k % 2 === 0 ? '#0d9488' : '#134e4a');
        }
      }
      drawPixelVictimSprite(ctx, cx + 12, floorY, pal, collapsed ? 'collapsed' : executed ? 'snapped' : 'tremble', t, 0, character, reducedMotion);
      break;
    }

    // 13. 星潮幽灵船 — 锈蚀铁锚链破甲板缠绕拖入海底
    case 'abyssal_chains': {
      const dragSink = executed ? easeOutCubic(clamp(strikeElapsed / 0.85, 0, 1)) * 58 : 0;
      // Splintered deck hole beneath protagonist
      drawPixDisc(ctx, cx, floorY + 2, 42, 12, 3, '#020617');
      if (executed) drawCrimsonSplatterBurst(ctx, cx, floorY, burstP * 0.78, 73, '#0e7490', '#ef4444');
      drawPixelVictimSprite(ctx, cx, floorY, pal, executed ? 'dragged' : 'tremble', t, dragSink, character, reducedMotion);
      // Heavy rusted pixel iron anchor chains wrapping & yanking straight down!
      for (const side of [-1, 1]) {
        for (let link = 0; link < 7; link++) {
          const lx = cx + side * (22 - link * 2);
          const ly = floorY - 6 - link * 8 + dragSink * 0.4;
          px(ctx, lx - 4, ly - 3, 8, 6, link % 2 === 0 ? '#475569' : '#94a3b8');
          px(ctx, lx - 2, ly - 1, 4, 2, '#0f172a');
        }
      }
      break;
    }
  }

  // 2. Crisp procedural pixelfx execution bursts layered right over the victim/monster strike
  if (fxMgr.count > 0) {
    fxMgr.render(ctx, 0, 0, 1);
  }

  ctx.restore();

  // 3. Brief crisp execution impact flash (0.65s..0.77s) — softened when prefers-reduced-motion is active
  if (t >= EXEC_T && t <= EXEC_T + 0.12) {
    const peakAlpha = reducedMotion ? 0.14 : 0.55;
    const f = (1 - (t - EXEC_T) / 0.12) * peakAlpha;
    px(ctx, 0, 0, STAGE_W, STAGE_H, `rgba(220, 38, 38, ${f.toFixed(3)})`);
  }

  drawCrtScanlines(ctx, reducedMotion ? 0.12 : 0.2);
  if (collapseP > 0.05) {
    drawSteppedVignette(ctx, '127, 29, 29', 0.36 * collapseP);
  }
}

// ============================================================================
// Main Component — Direct In-Scene Pixel Character Execution Overlay
// ============================================================================

export function HorrorDeathSequenceModal({
  deathId,
  onRetry,
  onExit,
  character,
  muted = false,
}: HorrorDeathSequenceModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageWrapRef = useRef<HTMLDivElement | null>(null);
  const lastRecordedRef = useRef<HorrorDeathId | null>(null);
  const strikeTimerRef = useRef<number | null>(null);
  const revealTimerRef = useRef<number | null>(null);
  const skippedRef = useRef<boolean>(false);

  const [codexCount, setCodexCount] = useState<number>(() => readSeenHorrorDeaths().length);
  const [isNewCodex, setIsNewCodex] = useState<boolean>(false);
  const [showDeathCard, setShowDeathCard] = useState<boolean>(false);
  const [typedEpitaphLen, setTypedEpitaphLen] = useState<number>(0);

  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [gameSettings, setGameSettings] = useState<GameSettings>(() => loadGameSettings());

  const def: HorrorDeathDef | null = deathId ? HORROR_DEATH_DEFS[deathId] : null;
  const victimPal = resolveVictimPalette(character);
  const reducedMotion = prefersReducedMotion;
  const allowShake = !prefersReducedMotion && gameSettings.screenShakeEnabled;
  const epitaphFull = def?.epitaph ?? '';
  const epitaphDone = !epitaphFull || typedEpitaphLen >= epitaphFull.length;

  const characterRef = useRef<CharacterConfig | undefined>(character);
  const victimPalRef = useRef<VictimPalette>(victimPal);
  const allowShakeRef = useRef<boolean>(allowShake);
  const reducedMotionRef = useRef<boolean>(reducedMotion);
  const mutedRef = useRef<boolean>(muted);
  characterRef.current = character;
  victimPalRef.current = victimPal;
  allowShakeRef.current = allowShake;
  reducedMotionRef.current = reducedMotion;
  mutedRef.current = muted;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (ev: MediaQueryListEvent) => setPrefersReducedMotion(ev.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onSettingsChanged = (ev: Event) => {
      const detail = (ev as CustomEvent<GameSettings>).detail;
      setGameSettings(detail ?? loadGameSettings());
    };
    const onSaveSlotChanged = () => {
      lastRecordedRef.current = null;
      setCodexCount(readSeenHorrorDeaths().length);
    };
    window.addEventListener(GAME_SETTINGS_CHANGED_EVENT, onSettingsChanged);
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    return () => {
      window.removeEventListener(GAME_SETTINGS_CHANGED_EVENT, onSettingsChanged);
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    };
  }, []);

  const revealDeathCardNow = useCallback(
    (completeEpitaph = false) => {
      skippedRef.current = true;
      if (strikeTimerRef.current !== null) {
        window.clearTimeout(strikeTimerRef.current);
        strikeTimerRef.current = null;
      }
      if (revealTimerRef.current !== null) {
        window.clearTimeout(revealTimerRef.current);
        revealTimerRef.current = null;
      }
      if (stageWrapRef.current) {
        stageWrapRef.current.style.transform = 'translate3d(0px, 0px, 0)';
      }
      setShowDeathCard(true);
      if (completeEpitaph && def) {
        setTypedEpitaphLen(def.epitaph.length);
      }
    },
    [def]
  );

  useEffect(() => {
    skippedRef.current = false;
    if (!deathId) {
      lastRecordedRef.current = null;
      setShowDeathCard(false);
      setTypedEpitaphLen(0);
      setIsNewCodex(false);
      if (strikeTimerRef.current !== null) {
        window.clearTimeout(strikeTimerRef.current);
        strikeTimerRef.current = null;
      }
      if (revealTimerRef.current !== null) {
        window.clearTimeout(revealTimerRef.current);
        revealTimerRef.current = null;
      }
      if (stageWrapRef.current) {
        stageWrapRef.current.style.transform = 'translate3d(0px, 0px, 0)';
      }
      return;
    }

    if (lastRecordedRef.current !== deathId) {
      lastRecordedRef.current = deathId;
      if (!mutedRef.current) {
        horrorAudio.playHeartbeat();
      }
      const rec = recordSeenHorrorDeath(deathId);
      setCodexCount(rec.deaths.length);
      setIsNewCodex(rec.isNew);
    }

    setShowDeathCard(false);
    setTypedEpitaphLen(0);
    strikeTimerRef.current = window.setTimeout(() => {
      strikeTimerRef.current = null;
      if (!mutedRef.current) {
        const kind = HORROR_DEATH_DEFS[deathId]?.visualKind;
        if (kind === 'poison_shatter') {
          horrorAudio.playGlassChime();
        } else if (kind === 'gear_teeth' || kind === 'chimney_blade' || kind === 'seat44_conductor') {
          horrorAudio.playMetalClank();
        } else if (kind === 'abyssal_chains' || kind === 'sea_hatch_flood') {
          horrorAudio.playMetalGateLift(0.9);
        }
        horrorAudio.playBoneSnap();
        horrorAudio.playStaticBurst(0.24);
      }
    }, 650);

    revealTimerRef.current = window.setTimeout(() => {
      revealTimerRef.current = null;
      setShowDeathCard(true);
    }, 1750);

    return () => {
      if (strikeTimerRef.current !== null) {
        window.clearTimeout(strikeTimerRef.current);
        strikeTimerRef.current = null;
      }
      if (revealTimerRef.current !== null) {
        window.clearTimeout(revealTimerRef.current);
        revealTimerRef.current = null;
      }
    };
  }, [deathId]);

  // Crisp epitaph typewriter reveal (respects reducedMotion & gameSettings.typewriterSpeed)
  useEffect(() => {
    if (!deathId || !def || !showDeathCard) return;
    const fullLen = def.epitaph.length;
    if (reducedMotion || gameSettings.typewriterSpeed === 'instant') {
      setTypedEpitaphLen(fullLen);
      return;
    }
    const charMs = gameSettings.typewriterSpeed === 'fast' ? 14 : 26;
    const timer = window.setInterval(() => {
      setTypedEpitaphLen((prev) => {
        if (prev >= fullLen) {
          window.clearInterval(timer);
          return prev;
        }
        const next = prev + 1;
        if (next >= fullLen) {
          window.clearInterval(timer);
        }
        return next;
      });
    }, charMs);
    return () => window.clearInterval(timer);
  }, [deathId, def, showDeathCard, reducedMotion, gameSettings.typewriterSpeed]);

  const nb3SpriteId = character ? resolvePlayerNb3SpriteId(character) : 'player_fox';
  useEffect(() => {
    if (!deathId) return;
    preloadNb3Sprites([nb3SpriteId]);
  }, [deathId, nb3SpriteId]);

  useEffect(() => {
    if (!deathId) return;
    const activeDef = HORROR_DEATH_DEFS[deathId];
    if (!activeDef) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let disposed = false;
    const startMs = performance.now();
    let lastMs = startMs;
    const EXEC_T = 0.65;
    const BUILDUP_T = 0.14;
    const STAGE_CX = STAGE_W / 2;
    const STAGE_FLOOR_Y = 220;

    const fxMgr = new PixelFxManager(8);
    let buildupFired = false;
    let strikeFired = false;

    const SETTLED_T = EXEC_T + 0.72;
    const renderFrame = (nowMs: number) => {
      rafId = 0;
      if (disposed || document.hidden) return;
      const skipped = skippedRef.current;
      const rawT = (nowMs - startMs) / 1000;
      const t = skipped ? Math.max(rawT, SETTLED_T) : rawT;
      const dt = Math.min(0.05, Math.max(0, (nowMs - lastMs) / 1000));
      lastMs = nowMs;
      ctx.imageSmoothingEnabled = false;

      if (skipped) {
        buildupFired = true;
        strikeFired = true;
        if (fxMgr.count > 0) {
          fxMgr.clear();
        }
      } else {
        if (!buildupFired && t >= BUILDUP_T) {
          buildupFired = true;
          triggerDeathBeatFx(fxMgr, activeDef.visualKind, 'buildup', STAGE_CX, STAGE_FLOOR_Y);
        }
        if (!strikeFired && t >= EXEC_T) {
          strikeFired = true;
          triggerDeathBeatFx(fxMgr, activeDef.visualKind, 'strike', STAGE_CX, STAGE_FLOOR_Y);
        }
        if (fxMgr.count > 0) {
          fxMgr.update(dt);
        }
      }

      let shakeAmp = 0;
      if (!skipped && allowShakeRef.current && t >= EXEC_T && t < EXEC_T + 0.42) {
        shakeAmp = 10 * (1 - (t - EXEC_T) / 0.42);
      }

      if (stageWrapRef.current) {
        if (shakeAmp > 0.25) {
          const snapTick = Math.floor(nowMs / 36);
          const sx = Math.round((hash01(snapTick * 0.37) * 2 - 1) * shakeAmp);
          const sy = Math.round((hash01(snapTick * 0.73 + 19) * 2 - 1) * shakeAmp);
          stageWrapRef.current.style.transform = `translate3d(${sx}px, ${sy}px, 0)`;
        } else {
          stageWrapRef.current.style.transform = 'translate3d(0px, 0px, 0)';
        }
      }

      renderInScenePixelExecution(
        ctx,
        activeDef,
        victimPalRef.current,
        t,
        fxMgr,
        characterRef.current,
        reducedMotionRef.current
      );
      if (!disposed && !document.hidden) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    const startLoop = () => {
      if (disposed || rafId || document.hidden) return;
      lastMs = performance.now();
      rafId = window.requestAnimationFrame(renderFrame);
    };

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    startLoop();
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      stopLoop();
      fxMgr.dispose();
    };
  }, [deathId]);

  useEffect(() => {
    if (!deathId || !def) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.repeat) return;
      if (!isTopmostDialog(dialogRef.current)) return;

      if (e.key === ' ' || e.code === 'Space' || e.key === 'Enter') {
        if (
          showDeathCard &&
          epitaphDone &&
          e.target instanceof HTMLElement &&
          e.target.closest('button, a[href], [role="button"]')
        ) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        if (!showDeathCard) {
          revealDeathCardNow(true);
        } else if (!epitaphDone) {
          setTypedEpitaphLen(def.epitaph.length);
        } else {
          onRetry();
        }
        return;
      }

      if (e.key === 'r' || e.key === 'R' || e.code === 'KeyR') {
        e.preventDefault();
        e.stopPropagation();
        onRetry();
        return;
      }

      if (e.key === 'Escape') {
        // Fullscreen-first Escape exit: exit native or pixel-modal fullscreen before leaving the death screen
        if (typeof document !== 'undefined' && document.fullscreenElement) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          document.exitFullscreen?.().catch(() => {});
          return;
        }
        const fsModal =
          typeof document !== 'undefined'
            ? document.querySelector<HTMLElement>('.px-modal[data-px-fullscreen="true"]')
            : null;
        if (fsModal) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          const fsBtn = fsModal.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          if (fsBtn) {
            fsBtn.click();
          } else {
            fsModal.removeAttribute('data-px-fullscreen');
            window.dispatchEvent(new Event('resize'));
          }
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (onExit) {
          onExit();
        } else {
          onRetry();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [deathId, def, showDeathCard, epitaphDone, onRetry, onExit, revealDeathCardNow]);

  const handleDialogClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (
        e.target instanceof Element &&
        e.target.closest('button, a[href], [role="button"]')
      ) {
        return;
      }
      if (!showDeathCard) {
        revealDeathCardNow(true);
      } else if (!epitaphDone) {
        setTypedEpitaphLen(epitaphFull.length);
      }
    },
    [showDeathCard, epitaphDone, epitaphFull.length, revealDeathCardNow]
  );

  if (!deathId || !def) return null;

  const visibleEpitaph = epitaphFull.slice(0, typedEpitaphLen);

  return (
    <div
      ref={dialogRef}
      onClick={handleDialogClick}
      className="fixed inset-0 z-[82] overflow-hidden select-none bg-transparent"
      role="dialog"
      aria-modal="true"
      aria-label={`${def.code} ${def.title}`}
      data-no-fullscreen="true"
    >
      {/* Edge-to-edge transparent in-scene pixel protagonist execution stage (ZERO modal card / ZERO face jumpscare!) */}
      <div
        ref={stageWrapRef}
        className="relative w-full h-full will-change-transform"
      >
        <canvas
          ref={canvasRef}
          data-webgl2-ignore="true"
          width={STAGE_W}
          height={STAGE_H}
          className="block w-full h-full object-cover max-md:portrait:object-contain max-md:portrait:bg-black/45"
          style={{ imageRendering: 'pixelated' }}
        />
      </div>

      {/* Subtle skip hint before epitaph card fades in */}
      {!showDeathCard && (
        <div className="pointer-events-none absolute bottom-[max(0.75rem,var(--safe-bottom))] right-[max(1rem,var(--safe-right))] z-10 bg-black/65 px-2.5 py-1 text-[11px] font-mono tracking-wider text-slate-200/85 whitespace-nowrap">
          <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
            [Space / Enter] 跳过演出 · [R] 立即重试
          </span>
          <span className="md:hidden [@media(pointer:coarse)]:inline">轻触屏幕跳过演出</span>
        </div>
      )}

      {/* Frameless bottom crimson epitaph overlay (sibling of shaking canvas so UI never jitters or clips at 1280×610) */}
      <div
        className={`absolute inset-0 flex flex-col justify-between overflow-hidden pt-[max(0.625rem,var(--safe-top))] pb-[max(0.75rem,var(--safe-bottom))] pl-[max(1rem,var(--safe-left))] pr-[max(1rem,var(--safe-right))] sm:pt-[max(0.75rem,var(--safe-top))] sm:pl-[max(1.5rem,var(--safe-left))] sm:pr-[max(1.5rem,var(--safe-right))] transition-opacity ${
          reducedMotion ? 'duration-200' : 'duration-700'
        } ${
          showDeathCard
            ? 'opacity-100 pointer-events-auto bg-gradient-to-b from-black/50 via-transparent to-black/90'
            : 'opacity-0 pointer-events-none'
        }`}
      >
        <div
          className="px-modal-head shrink-0 flex-nowrap items-center justify-between gap-2 !bg-none !bg-black/75 !border-b !border-rose-500/40 !px-3 !py-1.5 !shadow-none"
          style={{ minHeight: 0 }}
        >
          <div className="min-w-0 flex items-center gap-2 whitespace-nowrap">
            <span className="inline-flex shrink-0 items-center gap-1.5 border-l-2 border-rose-500 pl-2">
              <PixelUiIcon name="skull" size={14} />
              <span className="font-mono text-xs font-bold tracking-wider sm:tracking-[0.18em] text-rose-200 tabular-nums">
                {def.code}
              </span>
            </span>
            {isNewCodex && (
              <span
                className={`inline-flex shrink-0 items-center gap-1 border border-amber-300/75 bg-amber-950/90 px-1.5 py-0.5 text-[11px] font-bold tracking-wide text-amber-200 whitespace-nowrap ${
                  reducedMotion ? '' : 'animate-pulse'
                }`}
              >
                <span aria-hidden="true">★</span>
                <span>
                  新收录<span className="hidden sm:inline">怪谈死法</span>
                </span>
              </span>
            )}
          </div>

          <div className="shrink-0 inline-flex items-center gap-2 whitespace-nowrap text-xs font-medium text-slate-200">
            <PixelUiIcon name="book" size={13} />
            <span className="whitespace-nowrap">
              <span className="hidden sm:inline">已收录死法 </span>
              <span className="font-mono font-bold text-rose-200 tabular-nums">
                {codexCount}/{TOTAL_DEATH_CODEX}
              </span>
            </span>
            <span
              className="hidden sm:inline-flex items-center w-16 h-2 bg-slate-950 border border-slate-600/80 overflow-hidden"
              aria-hidden="true"
            >
              <span
                className="block h-full"
                style={{
                  width: `${Math.round((codexCount / Math.max(1, TOTAL_DEATH_CODEX)) * 100)}%`,
                  backgroundColor: def.accentHex,
                }}
              />
            </span>
          </div>
        </div>

        <div className="min-h-0 max-h-[84%] overflow-y-auto mx-auto w-full max-w-3xl space-y-1.5 sm:space-y-2 pb-0.5 [@media(max-height:460px)]:space-y-1">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 [@media(max-height:460px)]:gap-1.5">
            <div className="min-w-0">
              <h2
                className="text-lg sm:text-2xl font-black tracking-[0.12em] leading-tight text-white [@media(max-height:460px)]:text-base"
                style={{ textShadow: `0 2px 18px ${def.accentHex}, 0 2px 6px #000` }}
              >
                {def.title}
              </h2>
              <p className="mt-0.5 text-xs sm:text-sm font-medium leading-snug text-rose-200/90 [@media(max-height:460px)]:text-xs">
                {def.subtitle}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0 [@media(max-height:460px)]:gap-1.5">
              {onExit && (
                <button
                  type="button"
                  onClick={onExit}
                  className="inline-flex items-center gap-1.5 border border-slate-500/70 bg-black/75 px-3 py-1.5 text-xs sm:text-sm font-semibold text-slate-200 hover:bg-slate-900 hover:text-white transition-colors cursor-pointer [@media(max-height:460px)]:px-2.5 [@media(max-height:460px)]:py-1 [@media(max-height:460px)]:text-xs"
                >
                  <PixelUiIcon name="quit" size={14} />
                  <span>退出副本</span>
                  <span className="ml-0.5 hidden font-mono text-[10px] text-slate-400 md:inline [@media(pointer:coarse)]:hidden">
                    [Esc]
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 border px-3.5 py-1.5 text-xs sm:text-sm font-bold text-white transition-transform active:scale-95 hover:brightness-110 cursor-pointer [@media(max-height:460px)]:px-2.5 [@media(max-height:460px)]:py-1 [@media(max-height:460px)]:text-xs"
                style={{
                  backgroundColor: def.accentHex,
                  borderColor: '#ffffff66',
                }}
              >
                <span>↺ 回到机关前重试</span>
                <span className="ml-0.5 hidden font-mono text-[10px] text-white/80 md:inline [@media(pointer:coarse)]:hidden">
                  [R]
                </span>
              </button>
            </div>
          </div>

          <div
            className="grid border-l-4 bg-black/70 px-3 py-1.5 text-xs sm:text-sm leading-snug text-slate-100 italic cursor-pointer [@media(max-height:460px)]:px-2.5 [@media(max-height:460px)]:py-1 [@media(max-height:460px)]:text-xs"
            style={{ borderLeftColor: def.accentHex }}
            onClick={() => {
              if (!epitaphDone) setTypedEpitaphLen(epitaphFull.length);
            }}
          >
            {/* Full-text invisible sizer prevents any vertical reflow during typewriter reveal */}
            <span className="col-start-1 row-start-1 invisible select-none" aria-hidden="true">
              “{epitaphFull}”
            </span>
            <span className="col-start-1 row-start-1">
              “{visibleEpitaph}
              {!epitaphDone ? '▌' : '”'}
            </span>
          </div>

          <div className="flex items-start gap-1.5 bg-amber-950/65 border-l-2 border-amber-400 px-3 py-1.5 text-xs text-amber-100 leading-snug [@media(max-height:460px)]:px-2.5 [@media(max-height:460px)]:py-1 [@media(max-height:460px)]:text-[11px]">
            <PixelUiIcon name="warning" size={13} className="mt-0.5" />
            <span>
              <strong className="text-amber-300">避死提示：</strong>
              {def.hint}
            </span>
          </div>

          <div className="hidden items-center justify-between gap-2 whitespace-nowrap px-1 text-[11px] font-mono text-slate-300/75 md:flex [@media(pointer:coarse)]:hidden">
            <span className="truncate">
              {epitaphDone ? '[Space / Enter / R] 立即重试' : '[Space / Enter] 补全遗言 · [R] 立即重试'}
            </span>
            <span className="shrink-0">{onExit ? '[Esc] 退出副本' : '[Esc] 回到机关前重试'}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
