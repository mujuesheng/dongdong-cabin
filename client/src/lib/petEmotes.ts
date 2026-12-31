/**
 * Autonomous Companion Pet Emote & Pixel Speech Bubble Renderer.
 * Zero `shadowBlur` for crisp 60fps canvas rendering across all Outdoor & Indoor zones.
 */

import type { SkyMode } from '../components/PixelCabinExterior';
import type { TownSeason } from './townSeason';
import { EDITION } from './editionConfig';

export type PetEmoteZone =
  | 'pond'
  | 'farm'
  | 'yard'
  | 'station'
  | 'hotspring'
  | 'market'
  | 'living'
  | 'loft'
  | 'sunroom'
  | 'arcade';

const ZONE_EMOTES: Record<PetEmoteZone, readonly string[]> = {
  pond: ['鱼儿咬钩啦!', '涟漪好好玩~', '钓条金鲤鱼!'],
  farm: ['草莓香喷喷~', '帮主人浇水!', '拔个大萝卜!'],
  yard: ['欢迎回家呀~', '巡逻庭院中!', '抓到蝴蝶啦!'],
  station: ['呜呜~小火车!', '下一站去哪?', '想喝草莓奶!'],
  hotspring: ['温泉暖呼呼~', '樱花飘头上!', '星星在眨眼!'],
  market: ['豚骨拉面好香!', '抽个大隐藏!', '想要三色团子!'],
  living: ['烤火真暖和~', EDITION.isPureGame ? '一起听音乐!' : '一起看笔记!', '跟着音乐摇摆~'],
  loft: ['带我一起玩!', '奖杯闪闪发光!', '404门好神秘...'],
  sunroom: ['星星好亮呀!', '下午茶时间~', '阳光好舒服!'],
  arcade: ['我也要投币玩!', '赛车冲鸭冲鸭!', EDITION.isPureGame ? '主人通关加油~' : '主人刷题加油~'],
};

const SKY_EMOTES: Record<SkyMode, readonly string[]> = {
  day: ['晒太阳打滚~', '今天元气满满!'],
  sunset: ['晚霞像橘子糖~', '傍晚散步真好!'],
  night: ['听雨声好治愈~', '晚安星光小镇~'],
};

export interface PetEmoteContext {
  zone: PetEmoteZone;
  skyMode: SkyMode;
  petName: string;
  season?: TownSeason;
  soaking?: boolean;
  resting?: boolean;
  musicOn?: boolean;
  pettingActive?: boolean;
}

/**
 * Deterministically picks an organic, cycling emote bubble for the current
 * wall-clock time so it stays stable during its 3.4s display window without
 * needing extra React state updates.
 */
export function getActivePetBubbleText(ctx: PetEmoteContext, timeMs: number): string | null {
  if (ctx.pettingActive) {
    return `${ctx.petName}超开心!`;
  }

  if (!Number.isFinite(timeMs)) return null;

  // Keep pet bubbles calm and unintrusive: 2.2s whisper every 28s (~7.8% duty cycle)
  // including while soaking or resting so the scene stays clean and peaceful!
  const CYCLE_MS = 28000;
  const SHOW_MS = 2200;
  const offset = ((timeMs % CYCLE_MS) + CYCLE_MS) % CYCLE_MS;
  if (offset > SHOW_MS) return null;

  const cycleIndex = Math.floor(timeMs / CYCLE_MS);

  if (ctx.resting) {
    const phase = ((cycleIndex % 2) + 2) % 2;
    return phase === 0 ? '守夜中...' : '好梦~';
  }
  if (ctx.soaking) {
    const phase = ((cycleIndex % 2) + 2) % 2;
    const seasonSoak =
      ctx.season === 'winter'
        ? '雪见柚子汤~'
        : ctx.season === 'autumn'
          ? '枫叶落汤池~'
          : ctx.season === 'summer'
            ? '夏阴好惬意~'
            : '樱花泡汤~';
    return phase === 0 ? '暖呼呼~' : seasonSoak;
  }

  if (ctx.zone === 'hotspring') {
    const slot = ((cycleIndex % 3) + 3) % 3;
    if (slot === 1) {
      return ctx.season === 'winter'
        ? '下雪泡汤~'
        : ctx.season === 'autumn'
          ? '枫叶温泉~'
          : ctx.season === 'summer'
            ? '夏樱红果~'
            : '樱花飘落~';
    }
  }

  const pool: string[] = [...ZONE_EMOTES[ctx.zone], ...SKY_EMOTES[ctx.skyMode]];
  if (ctx.musicOn) {
    pool.push('♪ 摇尾巴~');
  }

  const rawIdx = cycleIndex * 7 + ctx.zone.length * 3;
  const idx = ((rawIdx % pool.length) + pool.length) % pool.length;
  return pool[idx] ?? null;
}

/**
 * Draws a crisp, compact Stardew-style pixel speech bubble above the pet in 640x360 world coordinates.
 * Strictly avoids `shadowBlur` to preserve 60fps performance.
 */
export function drawPetSpeechBubble(
  ctx: CanvasRenderingContext2D,
  petX: number,
  petY: number,
  rawText: string,
  timeMs: number,
  isHeart = false
): void {
  if (!Number.isFinite(petX) || !Number.isFinite(petY)) return;
  const safeTimeMs = Number.isFinite(timeMs) ? timeMs : 0;
  const text = rawText
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (!text) return;
  ctx.save();
  try {
  ctx.globalAlpha = isHeart ? 0.94 : 0.84;
  ctx.font = 'bold 5.2px "Microsoft YaHei", "PingFang SC", sans-serif';
  const metrics = ctx.measureText(text);
  const padX = 3;
  const boxW = Math.max(22, Math.ceil(metrics.width) + padX * 2);
  const boxH = 9.5;

  const bob = Math.round(Math.sin(safeTimeMs / 360) * 0.7);
  const rawX = Math.round(petX - boxW / 2);
  const bx = Math.max(24, Math.min(616 - boxW, rawX));
  const by = Math.max(8, Math.round(petY - 33 + bob));

  // Crisp 1px pixel drop shadow (no shadowBlur!)
  ctx.fillStyle = 'rgba(45, 22, 8, 0.30)';
  ctx.fillRect(bx + 1, by + 1, boxW, boxH);

  // Outer crisp 1px pixel border
  ctx.fillStyle = isHeart ? '#9f1239' : '#593318';
  ctx.fillRect(bx, by, boxW, boxH);

  // Warm parchment / rose inner fill
  ctx.fillStyle = isHeart ? '#fff1f2' : '#fffbeb';
  ctx.fillRect(bx + 1, by + 1, boxW - 2, boxH - 2);

  // Tiny compact pixel pointer tail pointing toward the pet
  const tailX = Math.max(bx + 4, Math.min(bx + boxW - 5, Math.round(petX)));
  ctx.fillStyle = isHeart ? '#9f1239' : '#593318';
  ctx.fillRect(tailX - 1, by + boxH, 3, 1.5);
  ctx.fillStyle = isHeart ? '#fff1f2' : '#fffbeb';
  ctx.fillRect(tailX, by + boxH - 1, 1, 1.5);

  // Crisp compact text
  ctx.fillStyle = isHeart ? '#be123c' : '#3b200e';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, bx + boxW / 2, by + boxH / 2 + 0.4);
  } finally {
    ctx.restore();
  }
}
