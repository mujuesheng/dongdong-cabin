/**
 * Animal-Crossing / Stardew-style Player Pixel Emote System.
 * Renders crisp 640x360 world-coordinate pixel speech pills + rising pixel particles
 * directly above the player's head using pure fillRect pixel art for silky 60fps performance.
 */

import { EDITION } from './editionConfig';

export type PlayerEmoteId = 'wave' | 'heart' | 'music' | 'sparkle' | 'tea' | 'sit' | 'sleepy';

export type PlayerEmotePixelIconName =
  | 'paw'
  | 'heart'
  | 'music'
  | 'firework'
  | 'honey'
  | 'sunset'
  | 'star';

export function getPlayerEmoteIconName(id: PlayerEmoteId): PlayerEmotePixelIconName {
  switch (id) {
    case 'wave':
      return 'paw';
    case 'heart':
      return 'heart';
    case 'music':
      return 'music';
    case 'sparkle':
      return 'firework';
    case 'tea':
      return 'honey';
    case 'sit':
      return 'sunset';
    case 'sleepy':
    default:
      return 'star';
  }
}

export interface PlayerEmoteDef {
  id: PlayerEmoteId;
  key: '1' | '2' | '3' | '4' | '5' | '6' | '7';
  emoji: string;
  label: string;
  bubbleText: string;
  borderColor: string;
  fillColor: string;
  textColor: string;
  accentColor: string;
}

export const PLAYER_EMOTE_DURATION_MS = 2100;

export const PLAYER_EMOTES: readonly PlayerEmoteDef[] = [
  {
    id: 'wave',
    key: '1',
    emoji: '◆',
    label: '打招呼',
    bubbleText: EDITION.isPureGame ? '嗨！欢迎来福瑞小镇～' : '嗨！欢迎来东东小屋～',
    borderColor: '#78350f',
    fillColor: '#fffbeb',
    textColor: '#451a03',
    accentColor: '#f59e0b',
  },
  {
    id: 'heart',
    key: '2',
    emoji: '◆',
    label: '蹲身比心',
    bubbleText: '贴贴！今天也要开心呀～',
    borderColor: '#9f1239',
    fillColor: '#fff1f2',
    textColor: '#881337',
    accentColor: '#f43f5e',
  },
  {
    id: 'music',
    key: '3',
    emoji: '◆',
    label: '跳舞哼歌',
    bubbleText: '跟着节奏摇起来～♪',
    borderColor: '#1e3a8a',
    fillColor: '#eff6ff',
    textColor: '#1e3a8a',
    accentColor: '#38bdf8',
  },
  {
    id: 'sparkle',
    key: '4',
    emoji: '◆',
    label: '欢呼雀跃',
    bubbleText: '太棒啦！星穹好运降临！',
    borderColor: '#6b21a8',
    fillColor: '#faf5ff',
    textColor: '#581c87',
    accentColor: '#eab308',
  },
  {
    id: 'tea',
    key: '5',
    emoji: '◆',
    label: '捧杯喝茶',
    bubbleText: '慢悠悠品一口暖茶～',
    borderColor: '#065f46',
    fillColor: '#ecfdf5',
    textColor: '#064e3b',
    accentColor: '#10b981',
  },
  {
    id: 'sit',
    key: '6',
    emoji: '◆',
    label: '席地小坐',
    bubbleText: '歇会儿吹吹风真舒服～',
    borderColor: '#92400e',
    fillColor: '#fefce8',
    textColor: '#78350f',
    accentColor: '#d97706',
  },
  {
    id: 'sleepy',
    key: '7',
    emoji: '◆',
    label: '犯困摸鱼',
    bubbleText: 'Zzz... 偷懒五分钟',
    borderColor: '#312e81',
    fillColor: '#eef2ff',
    textColor: '#312e81',
    accentColor: '#818cf8',
  },
] as const;

export interface ActivePlayerEmote {
  id: PlayerEmoteId;
  startedAt: number;
  expiresAt: number;
}

const EMOTE_BY_ID: Record<PlayerEmoteId, PlayerEmoteDef> = {
  wave: PLAYER_EMOTES[0],
  heart: PLAYER_EMOTES[1],
  music: PLAYER_EMOTES[2],
  sparkle: PLAYER_EMOTES[3],
  tea: PLAYER_EMOTES[4],
  sit: PLAYER_EMOTES[5],
  sleepy: PLAYER_EMOTES[6],
};

function drawPixelHeart(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string) {
  const x = Math.round(cx);
  const y = Math.round(cy);
  ctx.fillStyle = color;
  ctx.fillRect(x - 2, y - 2, 2, 2);
  ctx.fillRect(x + 1, y - 2, 2, 2);
  ctx.fillRect(x - 3, y - 1, 7, 2);
  ctx.fillRect(x - 2, y + 1, 5, 1);
  ctx.fillRect(x - 1, y + 2, 3, 1);
  ctx.fillRect(x, y + 3, 1, 1);
  // 1px bright specular highlight
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 2, y - 1, 1, 1);
}

function drawPixelNote(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string, doubleNote: boolean) {
  const x = Math.round(cx);
  const y = Math.round(cy);
  ctx.fillStyle = color;
  // Note head
  ctx.fillRect(x - 2, y + 1, 3, 2);
  // Stem
  ctx.fillRect(x, y - 4, 1, 6);
  // Flag / beam
  if (doubleNote) {
    ctx.fillRect(x, y - 4, 5, 1);
    ctx.fillRect(x, y - 3, 5, 1);
    ctx.fillRect(x + 4, y - 4, 1, 6);
    ctx.fillRect(x + 2, y + 1, 3, 2);
  } else {
    ctx.fillRect(x + 1, y - 4, 2, 1);
    ctx.fillRect(x + 2, y - 3, 1, 2);
  }
}

function drawPixelSparkle(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string, big: boolean) {
  const x = Math.round(cx);
  const y = Math.round(cy);
  ctx.fillStyle = color;
  if (big) {
    ctx.fillRect(x, y - 3, 1, 7);
    ctx.fillRect(x - 3, y, 7, 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, 1, 1);
  } else {
    ctx.fillRect(x, y - 2, 1, 5);
    ctx.fillRect(x - 2, y, 5, 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, 1, 1);
  }
}

function drawPixelWaveBurst(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string, idx: number) {
  const x = Math.round(cx);
  const y = Math.round(cy);
  ctx.fillStyle = color;
  if (idx % 2 === 0) {
    // Tiny joyful burst diamond
    ctx.fillRect(x, y - 1, 1, 3);
    ctx.fillRect(x - 1, y, 3, 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, 1, 1);
  } else {
    // Crisp 2x2 confetti pixel with highlight
    ctx.fillRect(x, y, 2, 2);
    ctx.fillStyle = '#fffbeb';
    ctx.fillRect(x, y, 1, 1);
  }
}

function drawPixelZ(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string, large: boolean) {
  const x = Math.round(cx);
  const y = Math.round(cy);
  ctx.fillStyle = color;
  if (large) {
    ctx.fillRect(x - 2, y - 3, 5, 1);
    ctx.fillRect(x + 1, y - 2, 1, 1);
    ctx.fillRect(x, y - 1, 1, 1);
    ctx.fillRect(x - 1, y, 1, 1);
    ctx.fillRect(x - 2, y + 1, 5, 1);
  } else {
    ctx.fillRect(x - 1, y - 2, 4, 1);
    ctx.fillRect(x + 1, y - 1, 1, 1);
    ctx.fillRect(x, y, 1, 1);
    ctx.fillRect(x - 1, y + 1, 4, 1);
  }
}

function drawEmoteParticles(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  id: PlayerEmoteId,
  elapsed: number,
  envAlpha: number,
  timeMs: number
) {
  const headBaseY = y - 34;

  if (id === 'heart') {
    const colors = ['#f43f5e', '#fb7185', '#f472b6', '#fda4af', '#e11d48'];
    for (let i = 0; i < 5; i++) {
      const p = ((elapsed * 0.00058 + i * 0.21) % 1);
      const alpha = Math.sin(p * Math.PI) * 0.95 * envAlpha;
      if (alpha <= 0.03) continue;
      const spread = (i - 2) * 9;
      const px = x + spread + Math.sin(p * Math.PI * 2.2 + i * 1.4) * 4;
      const py = headBaseY + 6 - p * 34;
      ctx.globalAlpha = alpha;
      drawPixelHeart(ctx, px, py, colors[i % colors.length]);
    }
  } else if (id === 'music') {
    const colors = ['#38bdf8', '#a78bfa', '#f472b6', '#fbbf24'];
    for (let i = 0; i < 4; i++) {
      const p = ((elapsed * 0.00054 + i * 0.25) % 1);
      const alpha = Math.sin(p * Math.PI) * 0.95 * envAlpha;
      if (alpha <= 0.03) continue;
      const side = i % 2 === 0 ? -1 : 1;
      const px = x + side * (11 + (i % 2) * 5) + Math.sin(timeMs / 180 + i * 1.9) * 4;
      const py = headBaseY + 4 - p * 32;
      ctx.globalAlpha = alpha;
      drawPixelNote(ctx, px, py, colors[i % colors.length], i % 2 === 1);
    }
  } else if (id === 'sparkle') {
    const colors = ['#fde047', '#ffffff', '#38bdf8', '#f9a8d4', '#fef08a', '#c084fc'];
    for (let i = 0; i < 6; i++) {
      const p = ((elapsed * 0.00062 + i * 0.17) % 1);
      const twinkle = 0.55 + 0.45 * Math.sin(timeMs / 95 + i * 2.1);
      const alpha = Math.sin(p * Math.PI) * twinkle * envAlpha;
      if (alpha <= 0.03) continue;
      const angle = timeMs * 0.0024 + (i * Math.PI * 2) / 6;
      const radius = 14 + Math.sin(p * Math.PI) * 8;
      const px = x + Math.cos(angle) * radius;
      const py = headBaseY + 8 + Math.sin(angle) * 6 - p * 28;
      ctx.globalAlpha = alpha;
      drawPixelSparkle(ctx, px, py, colors[i % colors.length], i % 2 === 0);
    }
  } else if (id === 'tea') {
    const colors = ['#ffffff', '#fef3c7', '#d1fae5', '#fde68a'];
    for (let i = 0; i < 4; i++) {
      const p = ((elapsed * 0.00048 + i * 0.25) % 1);
      const alpha = Math.sin(p * Math.PI) * 0.86 * envAlpha;
      if (alpha <= 0.03) continue;
      const px = x + (i - 1.5) * 6 + Math.sin(p * Math.PI * 2.4 + i) * 3;
      const py = headBaseY + 12 - p * 26;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = colors[i % colors.length];
      ctx.fillRect(Math.round(px) - 1, Math.round(py) - 1, 3, 2);
      ctx.fillRect(Math.round(px), Math.round(py) - 2, 2, 1);
    }
  } else if (id === 'sit') {
    const colors = ['#fde68a', '#fed7aa', '#fef08a', '#ffffff'];
    for (let i = 0; i < 4; i++) {
      const p = ((elapsed * 0.00042 + i * 0.25) % 1);
      const alpha = Math.sin(p * Math.PI) * 0.85 * envAlpha;
      if (alpha <= 0.03) continue;
      const px = x + (i - 1.5) * 10;
      const py = headBaseY + 4 - p * 22;
      ctx.globalAlpha = alpha;
      drawPixelSparkle(ctx, px, py, colors[i % colors.length], i % 2 === 0);
    }
  } else if (id === 'sleepy') {
    const colors = ['#c4b5fd', '#93c5fd', '#e0e7ff', '#a5b4fc'];
    for (let i = 0; i < 4; i++) {
      const p = ((elapsed * 0.00044 + i * 0.25) % 1);
      const alpha = Math.sin(p * Math.PI) * 0.92 * envAlpha;
      if (alpha <= 0.03) continue;
      const px = x + 10 + p * 10 + Math.sin(p * Math.PI * 2 + i) * 3;
      const py = headBaseY + 2 - p * 30;
      ctx.globalAlpha = alpha;
      drawPixelZ(ctx, px, py, colors[i % colors.length], i % 2 === 0);
    }
  } else {
    // 'wave' — joyful warm confetti & greetings sparkles popping up around the player
    const colors = ['#fbbf24', '#fb923c', '#fde047', '#34d399', '#f472b6'];
    for (let i = 0; i < 5; i++) {
      const p = ((elapsed * 0.00065 + i * 0.2) % 1);
      const alpha = Math.sin(p * Math.PI) * 0.95 * envAlpha;
      if (alpha <= 0.03) continue;
      const fan = (i - 2) * 10;
      const px = x + fan + Math.sin(p * Math.PI * 2 + i) * 3;
      const py = headBaseY + 6 - Math.sin(p * Math.PI * 0.85) * 30;
      ctx.globalAlpha = alpha;
      drawPixelWaveBurst(ctx, px, py, colors[i % colors.length], i);
    }
  }
}

/**
 * Draws the active player pixel emote (speech pill + rising pixel particles) in 640x360 world coordinates.
 * Pure crisp pixel rectangles with no blur filters, restoring full canvas state via `ctx.restore()`.
 */
export function drawPlayerEmote(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  emote: ActivePlayerEmote | null,
  timeMs: number
): void {
  if (!emote) return;
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(timeMs) ||
    !Number.isFinite(emote.startedAt) ||
    !Number.isFinite(emote.expiresAt)
  ) {
    return;
  }
  const durationMs = emote.expiresAt - emote.startedAt;
  if (!Number.isFinite(durationMs) || durationMs <= 0) return;
  const remaining = emote.expiresAt - timeMs;
  if (remaining <= 0) return;

  const meta = EMOTE_BY_ID[emote.id];
  if (!meta) return;

  const elapsed = Math.max(0, timeMs - emote.startedAt);
  const fadeIn = Math.min(1, elapsed / 150);
  const fadeOut = remaining < 420 ? Math.max(0, remaining / 420) : 1;
  const envAlpha = Math.min(fadeIn, fadeOut);
  if (envAlpha <= 0.01) return;

  ctx.save();
  try {

  // 1. Animated rising pixel particles around the player
  drawEmoteParticles(ctx, x, y, emote.id, elapsed, envAlpha, timeMs);

  // 2. Compact crisp pixel speech pill right above the player's head
  const fullText = `${meta.emoji} ${meta.bubbleText}`;
  ctx.font = 'bold 6.5px "Microsoft YaHei", "PingFang SC", sans-serif';
  const textWidth = Math.ceil(ctx.measureText(fullText).width);
  const padX = 5;
  const boxW = Math.max(46, textWidth + padX * 2);
  const boxH = 12.5;

  // Snappy pop-in overshoot + gentle idle bob
  const popOffset = elapsed < 160 ? Math.round((1 - elapsed / 160) * 4) : 0;
  const bob = Math.round(Math.sin(timeMs / 240) * 1.0);
  const rawX = Math.round(x - boxW / 2);
  const bx = Math.max(38, Math.min(602 - boxW, rawX));
  const by = Math.max(8, Math.round(y - 62 + popOffset + bob));

  ctx.globalAlpha = envAlpha * 0.92;

  // Crisp 1px pixel drop shadow
  ctx.fillStyle = 'rgba(36, 18, 8, 0.28)';
  ctx.fillRect(bx + 1, by + 1.5, boxW - 1, boxH);

  // Outer pixel pill border
  ctx.fillStyle = meta.borderColor;
  ctx.fillRect(bx + 1, by, boxW - 2, boxH);
  ctx.fillRect(bx, by + 1, boxW, boxH - 2);

  // Inner soft fill
  ctx.fillStyle = meta.fillColor;
  ctx.fillRect(bx + 1, by + 1, boxW - 2, boxH - 2);

  // Speech pointer tail aiming down toward player head
  const tailX = Math.max(bx + 6, Math.min(bx + boxW - 6, Math.round(x)));
  ctx.fillStyle = meta.borderColor;
  ctx.fillRect(tailX - 2, by + boxH, 4, 1.5);
  ctx.fillRect(tailX - 1, by + boxH + 1.5, 2, 1.5);
  ctx.fillStyle = meta.fillColor;
  ctx.fillRect(tailX - 1, by + boxH - 1, 2, 2);

  // Crisp emote text
  ctx.fillStyle = meta.textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(fullText, bx + boxW / 2, by + boxH / 2 + 0.4);
  } finally {
    ctx.restore();
  }
}
