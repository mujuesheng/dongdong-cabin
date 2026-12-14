/**
 * Autonomous Companion Pet Emote & Pixel Speech Bubble Renderer.
 * Zero `shadowBlur` for crisp 60fps canvas rendering across all Outdoor & Indoor zones.
 */

import type { SkyMode } from '../components/PixelCabinExterior';
import type { TownSeason } from './townSeason';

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
  pond: ['🐟 鱼儿咬钩啦!', '💧 涟漪好好玩~', '🎣 钓条金鲤鱼!'],
  farm: ['🍓 草莓香喷喷~', '🌱 帮主人浇水!', '🥕 拔个大萝卜!'],
  yard: ['🏡 欢迎回家呀~', '🐾 巡逻庭院中!', '🦋 抓到蝴蝶啦!'],
  station: ['🚂 呜呜~小火车!', '🎫 下一站去哪?', '🥤 想喝草莓奶!'],
  hotspring: ['♨️ 温泉暖呼呼~', '🌸 樱花飘头上!', '🔭 星星在眨眼!'],
  market: ['🍜 豚骨拉面好香!', '🎰 抽个大隐藏!', '🍡 想要三色团子!'],
  living: ['🔥 烤火真暖和~', '📚 一起看笔记!', '🎵 跟着音乐摇摆~'],
  loft: ['🎮 带我一起玩!', '🏆 奖杯闪闪发光!', '🌙 404门好神秘...'],
  sunroom: ['🌺 花朵全开啦!', '🍵 下午茶时间~', '☀️ 阳光好舒服!'],
  arcade: ['🕹️ 我也要投币玩!', '🏎️ 赛车冲鸭冲鸭!', '💻 主人刷题加油~'],
};

const SKY_EMOTES: Record<SkyMode, readonly string[]> = {
  day: ['☀️ 晒太阳打滚~', '✨ 今天元气满满!'],
  sunset: ['🌇 晚霞像橘子糖~', '🧡 傍晚散步真好!'],
  night: ['🌧️ 听雨声好治愈~', '🌟 晚安星光小镇~'],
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
    return `♥ ${ctx.petName}超开心!`;
  }
  if (ctx.resting) {
    const phase = Math.floor(timeMs / 4500) % 3;
    return phase === 0 ? '💤 乖乖守夜中...' : phase === 2 ? '🌙 祝主人好梦~' : null;
  }
  if (ctx.soaking) {
    const phase = Math.floor(timeMs / 4000) % 2;
    const seasonSoak =
      ctx.season === 'winter'
        ? '🍊 雪见柚子汤真暖!'
        : ctx.season === 'autumn'
          ? '🍁 红叶落汤池啦!'
          : ctx.season === 'summer'
            ? '🍒 夏叶阴凉好舒服!'
            : '🌸 头顶樱花瓣!';
    return phase === 0 ? '♨️ 泡温泉好惬意~' : seasonSoak;
  }

  // Show a bubble for 3.4 seconds every 8.2 seconds
  const CYCLE_MS = 8200;
  const SHOW_MS = 3400;
  const offset = timeMs % CYCLE_MS;
  if (offset > SHOW_MS) return null;

  if (ctx.zone === 'hotspring') {
    const slot = Math.floor(timeMs / CYCLE_MS) % 3;
    if (slot === 1) {
      return ctx.season === 'winter'
        ? '❄️ 下雪泡汤最棒!'
        : ctx.season === 'autumn'
          ? '🍁 枫叶温泉好美!'
          : ctx.season === 'summer'
            ? '🍒 夏樱结红果啦!'
            : '🌸 樱花飘头上!';
    }
  }

  const pool: string[] = [...ZONE_EMOTES[ctx.zone], ...SKY_EMOTES[ctx.skyMode]];
  if (ctx.musicOn) {
    pool.push('♪ 哼着小曲摇尾巴~');
  }

  const slot = Math.floor(timeMs / CYCLE_MS);
  const idx = (slot * 7 + ctx.zone.length * 3) % pool.length;
  return pool[idx] ?? null;
}

/**
 * Draws a crisp Stardew-style pixel speech bubble above the pet in 640x360 world coordinates.
 * Strictly avoids `shadowBlur` to preserve 60fps performance.
 */
export function drawPetSpeechBubble(
  ctx: CanvasRenderingContext2D,
  petX: number,
  petY: number,
  text: string,
  timeMs: number,
  isHeart = false
): void {
  ctx.save();
  ctx.font = 'bold 6.5px "Microsoft YaHei", "PingFang SC", sans-serif';
  const metrics = ctx.measureText(text);
  const padX = 4;
  const boxW = Math.max(28, Math.ceil(metrics.width) + padX * 2);
  const boxH = 12;

  const bob = Math.round(Math.sin(timeMs / 260) * 1.2);
  const rawX = Math.round(petX - boxW / 2);
  const bx = Math.max(24, Math.min(616 - boxW, rawX));
  const by = Math.max(8, Math.round(petY - 36 + bob));

  // Crisp 1px pixel drop shadow (no shadowBlur!)
  ctx.fillStyle = 'rgba(45, 22, 8, 0.42)';
  ctx.fillRect(bx + 1, by + 1, boxW, boxH);

  // Outer crisp 1px pixel border
  ctx.fillStyle = isHeart ? '#9f1239' : '#3b200e';
  ctx.fillRect(bx, by, boxW, boxH);

  // Warm parchment / rose inner fill
  ctx.fillStyle = isHeart ? '#fff1f2' : '#fffbeb';
  ctx.fillRect(bx + 1, by + 1, boxW - 2, boxH - 2);

  // Top inner highlight pixel line
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bx + 1, by + 1, boxW - 2, 1);

  // Tiny compact pixel pointer tail pointing toward the pet
  const tailX = Math.max(bx + 4, Math.min(bx + boxW - 5, Math.round(petX)));
  ctx.fillStyle = isHeart ? '#9f1239' : '#3b200e';
  ctx.fillRect(tailX - 1, by + boxH, 3, 2);
  ctx.fillRect(tailX, by + boxH + 2, 1, 1);
  ctx.fillStyle = isHeart ? '#fff1f2' : '#fffbeb';
  ctx.fillRect(tailX, by + boxH - 1, 1, 2);

  // Crisp compact text
  ctx.fillStyle = isHeart ? '#be123c' : '#3b200e';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, bx + boxW / 2, by + boxH / 2 + 0.5);

  ctx.restore();
}
