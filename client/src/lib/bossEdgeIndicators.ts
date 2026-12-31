import type { BossArenaHazard } from './dungeonBossEngine';
import type { ActiveEnemy } from './dungeonEnemies';
import { isPixelcoreReducedMotion } from './pixelcoreLighting2D';

// ============================================================================
// 《东东的小屋》 Boss Combat Off-Screen Edge Indicators & Lethal Cause Recap
// ============================================================================
// Pure integer pixel art (imageSmoothingEnabled = false, ZERO ctx.shadowBlur).
// ============================================================================

const INK = '#09080f';

// 9x7 crisp pixel-art crown bitmap (0=empty, 1=gold, 2=bright highlight, 3=crimson gem)
const PIXEL_CROWN_9X7 = [
  '200020002',
  '120121021',
  '111111111',
  '131131131',
  '111111111',
  '222222222',
  '111111111',
] as const;

function pxRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawPixelCrown(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  brightPulse: boolean
): void {
  const gold = brightPulse ? '#fde047' : '#f59e0b';
  const hi = brightPulse ? '#ffffff' : '#fef08a';
  const gem = brightPulse ? '#fb7185' : '#e11d48';
  // 1px dark silhouette halo behind crown
  pxRect(ctx, ox - 1, oy, 11, 7, INK);
  pxRect(ctx, ox, oy - 1, 9, 9, INK);
  for (let row = 0; row < PIXEL_CROWN_9X7.length; row++) {
    const line = PIXEL_CROWN_9X7[row];
    for (let col = 0; col < line.length; col++) {
      const ch = line[col];
      if (ch === '0') continue;
      ctx.fillStyle = ch === '2' ? hi : ch === '3' ? gem : gold;
      ctx.fillRect(ox + col, oy + row, 1, 1);
    }
  }
}

/**
 * Draws a crisp integer-aligned pixel arrow pointing left (`dir = -1`) or right (`dir = 1`).
 * Tip is at (tipX, centerY). Total width = 9px, height = 13px.
 */
function drawPixelBossArrow(
  ctx: CanvasRenderingContext2D,
  tipX: number,
  centerY: number,
  dir: -1 | 1,
  outerColor: string,
  innerColor: string,
  coreColor: string
): void {
  const tx = Math.round(tipX);
  const cy = Math.round(centerY);
  // 6 columns from tip backward
  for (let step = 0; step < 6; step++) {
    const x = tx - dir * step;
    const halfH = step + 1;
    // Outer ink border
    pxRect(ctx, x, cy - halfH - 1, 1, halfH * 2 + 3, INK);
    // Main crimson/gold body
    pxRect(ctx, x, cy - halfH, 1, halfH * 2 + 1, outerColor);
    if (step >= 1 && step <= 4) {
      const innerH = Math.max(0, halfH - 1);
      pxRect(ctx, x, cy - innerH, 1, innerH * 2 + 1, innerColor);
    }
    if (step === 2 || step === 3) {
      pxRect(ctx, x, cy - 1, 1, 3, coreColor);
    }
  }
  // Tip cap ink pixel
  pxRect(ctx, tx + dir, cy - 1, 1, 3, INK);
}

/**
 * Draws a compact pulsing amber pixel warning chevron (`<<` or `>>`) pinned to screen edge.
 */
function drawHazardEdgeChevron(
  ctx: CanvasRenderingContext2D,
  edgeX: number,
  centerY: number,
  side: 'left' | 'right',
  isWheel: boolean,
  pulse: boolean
): void {
  const dir: -1 | 1 = side === 'left' ? -1 : 1;
  const cx = Math.round(edgeX);
  const cy = Math.round(centerY);
  const badgeW = 16;
  const badgeH = 14;
  const bx = side === 'left' ? cx : cx - badgeW;
  const by = cy - Math.floor(badgeH / 2);

  // Dark ink plate + pulsing amber border
  const borderCol = pulse ? '#fef08a' : '#f59e0b';
  const fillCol = isWheel ? '#451a03' : '#3b0764';
  const chevCol = pulse ? '#ffffff' : isWheel ? '#fbbf24' : '#f472b6';

  pxRect(ctx, bx, by, badgeW, badgeH, INK);
  pxRect(ctx, bx + 1, by + 1, badgeW - 2, badgeH - 2, borderCol);
  pxRect(ctx, bx + 2, by + 2, badgeW - 4, badgeH - 4, fillCol);

  // Double chevron pointing toward the off-screen hazard (`<<` on left, `>>` on right)
  for (let c = 0; c < 2; c++) {
    const tipX = side === 'left' ? bx + 4 + c * 4 : bx + badgeW - 5 - c * 4;
    for (let dy = -3; dy <= 3; dy++) {
      const pxX = tipX - dir * Math.abs(dy);
      pxRect(ctx, pxX, cy + dy, 2, 1, chevCol);
    }
  }
}

export function drawBossOffscreenIndicators(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  camX: number,
  camY: number,
  boss: ActiveEnemy | null | undefined,
  hazards: readonly BossArenaHazard[],
  now: number
): void {
  if (
    !Number.isFinite(viewW) ||
    !Number.isFinite(viewH) ||
    !Number.isFinite(camX) ||
    !Number.isFinite(camY)
  ) {
    return;
  }
  const w = Math.round(viewW);
  const h = Math.round(viewH);
  if (w <= 32 || h <= 32) return;
  if (!ctx.canvas || ctx.canvas.width <= 0 || ctx.canvas.height <= 0) return;

  const safeNow = Number.isFinite(now) ? Math.max(0, now) : 0;
  const reducedMotion = isPixelcoreReducedMotion();

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;
    // Guarantee zero shadowBlur
    ctx.shadowBlur = 0;

    const pulseFast = reducedMotion ? true : Math.floor(safeNow / 140) % 2 === 0;
    const bob = reducedMotion ? 0 : Math.round(Math.sin(safeNow * 0.012) * 2);

    // 1) Off-screen Boss Crimson/Gold Pixel Arrow + Crown Tag
    if (boss && boss.hp > 0) {
      const isOffLeft = boss.x < camX + 8;
      const isOffRight = boss.x > camX + w - 8;
      if (isOffLeft || isOffRight) {
        const side: 'left' | 'right' = isOffLeft ? 'left' : 'right';
        const dir: -1 | 1 = isOffLeft ? -1 : 1;
        const bossMidY = boss.y - (boss.h > 0 ? boss.h * 0.5 : 28);
        const clampedY = Math.max(46, Math.min(h - 46, Math.round(bossMidY - camY)));

        const edgePad = 6;
        const tagW = 19;
        const tagH = 17;
        const arrowSpan = 7;

        const outerCol = pulseFast ? '#f43f5e' : '#be123c';
        const innerCol = pulseFast ? '#fde047' : '#f59e0b';
        const coreCol = '#ffffff';

        if (side === 'left') {
          const tipX = edgePad + Math.max(0, -bob);
          const tagX = tipX + arrowSpan + 1;
          const tagY = clampedY - Math.floor(tagH / 2);

          drawPixelBossArrow(ctx, tipX, clampedY, dir, outerCol, innerCol, coreCol);

          // Crimson/Gold Crown Plate
          pxRect(ctx, tagX, tagY, tagW, tagH, INK);
          pxRect(ctx, tagX + 1, tagY + 1, tagW - 2, tagH - 2, innerCol);
          pxRect(ctx, tagX + 2, tagY + 2, tagW - 4, tagH - 4, '#2a0a16');
          pxRect(ctx, tagX + 2, tagY + 2, tagW - 4, 2, outerCol);
          drawPixelCrown(ctx, tagX + 5, tagY + 5, pulseFast);
        } else {
          const tipX = w - edgePad - 1 - Math.max(0, -bob);
          const tagX = tipX - arrowSpan - tagW;
          const tagY = clampedY - Math.floor(tagH / 2);

          drawPixelBossArrow(ctx, tipX, clampedY, dir, outerCol, innerCol, coreCol);

          // Crimson/Gold Crown Plate
          pxRect(ctx, tagX, tagY, tagW, tagH, INK);
          pxRect(ctx, tagX + 1, tagY + 1, tagW - 2, tagH - 2, innerCol);
          pxRect(ctx, tagX + 2, tagY + 2, tagW - 4, tagH - 4, '#2a0a16');
          pxRect(ctx, tagX + 2, tagY + 2, tagW - 4, 2, outerCol);
          drawPixelCrown(ctx, tagX + 5, tagY + 5, pulseFast);
        }
      }
    }

    // 2) Off-screen Inward-Heading Sweeper Wheels & Phantom Clones Warning Chevrons
    const usedLeftYs: number[] = [];
    const usedRightYs: number[] = [];

    for (const hz of hazards) {
      if (hz.kind !== 'sweeper_wheel' && hz.kind !== 'phantom_clone') continue;
      if (hz.ageMs >= hz.telegraphMs + hz.activeMs) continue;

      const offLeft = hz.x < camX + 6 && hz.vx > 0;
      const offRight = hz.x > camX + w - 6 && hz.vx < 0;
      if (!offLeft && !offRight) continue;

      const side: 'left' | 'right' = offLeft ? 'left' : 'right';
      const worldY = hz.kind === 'phantom_clone' ? hz.y - 24 : hz.y;
      let sy = Math.max(32, Math.min(h - 32, Math.round(worldY - camY)));

      // Prevent stacking multiple hazard chevrons directly on top of each other
      const bucket = side === 'left' ? usedLeftYs : usedRightYs;
      while (bucket.some((prevY) => Math.abs(prevY - sy) < 16) && sy > 36) {
        sy -= 16;
      }
      bucket.push(sy);

      const pulseHazard = reducedMotion
        ? true
        : Math.floor((safeNow + (hz.kind === 'phantom_clone' ? 65 : 0)) / 110) % 2 === 0;
      const edgeX = side === 'left' ? 6 + (pulseHazard ? 0 : 2) : w - 6 - (pulseHazard ? 0 : 2);
      drawHazardEdgeChevron(ctx, edgeX, sy, side, hz.kind === 'sweeper_wheel', pulseHazard);
    }
  } finally {
    ctx.restore();
  }
}

export type BossLethalCauseKind = BossArenaHazard['kind'] | 'boss_body' | 'projectile';

const BOSS_HAZARD_CAUSE_MAP: Readonly<
  Record<BossLethalCauseKind, { title: string; tip: string }>
> = {
  laser_line: {
    title: '被「激光网格」命中',
    tip: '红白激光预警线出现时立即移出交叉格，或在亮光瞬发刹那用冲刺无敌帧穿线。',
  },
  sweep_beam: {
    title: '被「旋转巨型死光」扫中',
    tip: '贴近 Boss 身体顺着光束旋转方向绕行，比在远处硬跑更容易跟上扫射角速度。',
  },
  pillar: {
    title: '被「冲天元素柱」击飞',
    tip: '紧盯地面红线与落点警示标，在火柱/藤柱升起前果断横向跨步离开危险列。',
  },
  rift_circle: {
    title: '被「裂隙闪现斩」伏击',
    tip: '脚下或身侧出现虚空裂隙圆环时立刻向反方向冲刺拉开身位，切忌原地贪刀。',
  },
  dash_rail: {
    title: '被「高速突进冲锋」撞穿',
    tip: '沿预警红线提前跳起下劈弹刀，或在 Boss 掠过瞬间反向冲刺借无敌帧穿身。',
  },
  arc_rail: {
    title: '被「弧线俯冲/折斩」击倒',
    tip: '观察弧形轨迹预警线的最低点或折角，在 Boss 掠过弧底时向反方向贴底冲刺。',
  },
  gravity_vortex: {
    title: '被「引力漩涡黑洞」吞噬',
    tip: '漩涡吸力启动后持续向反方向轻跳与短冲抗牵引，绝不要被拖入中心高伤核心区。',
  },
  floor_zone: {
    title: '踩入「元素封地灾区」倒下',
    tip: '地面变色预警时立刻跃上悬浮平台或利用下劈弹刀滞空，待 4 秒封地消散再落地。',
  },
  sweeper_wheel: {
    title: '被「全屏巨型滚轮」碾压',
    tip: '看到屏幕边缘橙色警示箭头立刻起跳，对滚轮向下攻击可触发空洞式下劈弹刀滞空！',
  },
  phantom_clone: {
    title: '被「镜像幻影夹击」合围',
    tip: '左右两侧亮起幻影警告时切勿平地横逃，果断垂直二段跳滞空即可越过双向冲锋。',
  },
  time_stop_field: {
    title: '被「时停几何刀笼」封杀',
    tip: '八边形时停结界冻结期间立刻寻找弹幕环上的缺口方向，在碎裂发射前果断冲出！',
  },
  boss_body: {
    title: '与「Boss 本体」剧烈碰撞',
    tip: '注意 Boss 转向与落地前摇，输出两刀即撤半步，优先保持中近距离可控身位。',
  },
  projectile: {
    title: '被「Boss 弹幕轨迹」击落',
    tip: '小幅微操穿缝躲避常规弹幕；见棱镜瞄准线定格或故障弹白闪时，立即垂直方向变向！',
  },
};

export function describeBossHazardCause(
  hazardKind: BossLethalCauseKind
): { title: string; tip: string } {
  return Object.prototype.hasOwnProperty.call(BOSS_HAZARD_CAUSE_MAP, hazardKind)
    ? BOSS_HAZARD_CAUSE_MAP[hazardKind]
    : BOSS_HAZARD_CAUSE_MAP.projectile;
}
