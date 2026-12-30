// ============================================================================
// Shared Mystery Instance Wayfinder, Shortest-Path Door Router & Progressive
// Puzzle Hint Engine (Used across all 6 Multi-Room Mystery/Horror Instances)
//
// Solves "经常找不到路" (getting lost across multi-room/multi-floor maps):
//  1. Shortest-path doorway guidance: tells the player EXACTLY which door
//     (← Left / → Right / ↑ Up / ↓ Down) leads toward the next puzzle objective!
//  2. Crisp diegetic 16-bit Canvas Wayfinder overlays (strictly ZERO shadowBlur,
//     ZERO strokeRect): pulsing golden directional chevron on the recommended
//     doorway + optional target-prop beacon when player clicks "解谜提示"!
//  3. Progressive 2-tier hint system (Tier 1: atmospheric riddle nudge;
//     Tier 2: exact room + prop location pulse) — never spoils unless asked!
// ============================================================================

export type WayfinderDoorSide = 'left' | 'right' | 'up' | 'down';

export interface WayfinderDoorTarget {
  side: WayfinderDoorSide;
  /** Short label of the destination room (e.g. "典藏密室书房") */
  targetRoomName: string;
  /** Next adjacent room name along the door (e.g. "二楼钟塔回廊") */
  immediateRoomName?: string;
}

export interface WayfinderPropTarget {
  /** Logical 640x360 center X of the objective prop/NPC/mechanism */
  x: number;
  /** Logical 640x360 top Y of the objective prop/NPC/mechanism */
  y: number;
  /** Crisp short label (e.g. "短波电台" or "声呐总闸") */
  label: string;
  /** Optional accent color */
  accentHex?: string;
}

/**
 * Given a linear ordered list of rooms/zones/floors/decks/carriages,
 * computes whether `targetId` lies to the `'left'` (earlier index) or
 * `'right'` (later index) of `currentId`. Returns `null` if already in target room.
 */
export function computeLinearDoorDirection(
  orderedIds: readonly string[],
  currentId: string,
  targetId: string | null | undefined,
  vertical = false
): WayfinderDoorSide | null {
  if (!Array.isArray(orderedIds) || !targetId || currentId === targetId) return null;
  const curIdx = orderedIds.indexOf(currentId);
  const tgtIdx = orderedIds.indexOf(targetId);
  if (curIdx < 0 || tgtIdx < 0 || curIdx === tgtIdx) return null;
  if (vertical) {
    return tgtIdx > curIdx ? 'up' : 'down';
  }
  return tgtIdx < curIdx ? 'left' : 'right';
}

function fillPixelBoxBorder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  t = 2
): void {
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(w) ||
    !Number.isFinite(h) ||
    !Number.isFinite(t) ||
    w <= 0 ||
    h <= 0
  ) {
    return;
  }
  const thickness = Math.max(1, Math.round(t));
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), thickness);
  ctx.fillRect(Math.round(x), Math.round(y + h - thickness), Math.round(w), thickness);
  ctx.fillRect(Math.round(x), Math.round(y), thickness, Math.round(h));
  ctx.fillRect(Math.round(x + w - thickness), Math.round(y), thickness, Math.round(h));
}

/**
 * Draw crisp diegetic 16-bit Canvas Wayfinder guidance right inside the 640x360
 * scene canvas:
 *  - If the next objective is in ANOTHER room: draws a glowing bouncing directional
 *    signpost arrow right beside the exact doorway (`◄ 往左去「书房」` / `往右去「阁楼」 ►`).
 *  - If the next objective is in THIS room AND `highlightProp` is passed (either
 *    when Wayfinder is ON or player requested a puzzle hint): draws a gentle
 *    bouncing golden pixel diamond & down-chevron above the exact prop without
 *    blocking clicks or covering character faces!
 *
 * Strictly ZERO ctx.shadowBlur and ZERO ctx.strokeRect.
 */
export function renderCanvasWayfinder(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  opts: {
    enabled: boolean;
    doorTarget?: WayfinderDoorTarget | null;
    propTarget?: WayfinderPropTarget | null;
    /** When true (player tapped "提示"), draws an unmistakable pulsing target ring */
    strongPulse?: boolean;
  }
): void {
  if (!opts || !opts.enabled) return;
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return;
  if (
    ctx.canvas &&
    (!Number.isFinite(ctx.canvas.width) ||
      !Number.isFinite(ctx.canvas.height) ||
      ctx.canvas.width <= 0 ||
      ctx.canvas.height <= 0)
  ) {
    return;
  }

  const safeT = Number.isFinite(t) ? t : 0;
  const bob = Math.round(Math.sin(safeT * 5.2) * 3.5);
  const pulse = 0.65 + 0.35 * Math.sin(safeT * 6.4);

  ctx.save();
  try {
    // 1. Cross-Room Doorway Signpost Arrow (slim vertical edge plaque for left/right doors so it NEVER covers room hotspots!)
    if (opts.doorTarget) {
      const { side, targetRoomName } = opts.doorTarget;
      const safeRoomName = typeof targetRoomName === 'string' ? targetRoomName : '';
      const arrowChar =
        side === 'left' ? '◄' : side === 'right' ? '►' : side === 'up' ? '▲' : '▼';

      if (side === 'left' || side === 'right') {
        // Condense "下一节·02餐车" -> "02餐车" for ultra-clean vertical typography hugged tight to the outer door frame
        const rawShort = safeRoomName.includes('·')
          ? (safeRoomName.split('·').pop() ?? safeRoomName)
          : safeRoomName;
        const cleanName = rawShort.replace(/^[^\u4e00-\u9fffA-Za-z0-9]+/, '').trim() || '下一区';
        // Group ASCII digits/letters into compact 2-char lines (e.g. "02") and put CJK chars 1 per line
        const tokens: string[] = [];
        for (const part of cleanName.match(/[A-Za-z0-9]{1,2}|./g) ?? []) {
          if (tokens.length < 6) tokens.push(part);
        }
        const lineH = 11;
        const pillW = 22;
        const pillH = Math.max(46, tokens.length * lineH + 22);
        const slideX = Math.round(Math.sin(safeT * 5.2) * 1.5);
        const pxPos =
          side === 'left'
            ? 4 + Math.max(0, slideX)
            : w - pillW - 4 - Math.max(0, slideX);
        const pyPos = Math.max(36, Math.min(h - pillH - 28, Math.round(h * 0.44 - pillH / 2)));

        // Slim vertical dark-amber pixel doorframe placard
        ctx.fillStyle = 'rgba(20, 14, 6, 0.90)';
        ctx.fillRect(pxPos, pyPos, pillW, pillH);
        fillPixelBoxBorder(
          ctx,
          pxPos,
          pyPos,
          pillW,
          pillH,
          `rgba(251, 191, 36, ${pulse.toFixed(2)})`,
          2
        );

        // Gold accent strip along outer doorway edge
        ctx.fillStyle = '#fde047';
        if (side === 'left') {
          ctx.fillRect(pxPos + 2, pyPos + 3, 2, pillH - 6);
        } else {
          ctx.fillRect(pxPos + pillW - 4, pyPos + 3, 2, pillH - 6);
        }

        // Top directional arrow inside vertical placard
        ctx.font = 'bold 9px "Microsoft YaHei", monospace';
        ctx.fillStyle = '#fde047';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(arrowChar, pxPos + pillW / 2, pyPos + 10);

        // Vertical characters stacked crisply down the placard
        ctx.font = 'bold 9.5px "Microsoft YaHei", monospace';
        ctx.fillStyle = '#fef3c7';
        tokens.forEach((tok, i) => {
          ctx.fillText(tok, pxPos + pillW / 2, pyPos + 22 + i * lineH);
        });
      } else {
        const labelText =
          side === 'up'
            ? `${arrowChar} 上楼·${safeRoomName}`
            : `${arrowChar} 下楼·${safeRoomName}`;
        ctx.font = 'bold 10px "Microsoft YaHei", monospace';
        const textW = Math.ceil(ctx.measureText(labelText).width);
        const pillW = Math.min(168, textW + 16);
        const pillH = 20;
        const pxPos = Math.round(w / 2 - pillW / 2);
        const pyPos = side === 'up' ? 38 + bob : h - 42 - Math.abs(bob);

        ctx.fillStyle = 'rgba(20, 14, 6, 0.9)';
        ctx.fillRect(pxPos, pyPos, pillW, pillH);
        fillPixelBoxBorder(
          ctx,
          pxPos,
          pyPos,
          pillW,
          pillH,
          `rgba(251, 191, 36, ${pulse.toFixed(2)})`,
          2
        );
        ctx.fillStyle = '#fef3c7';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(labelText, pxPos + pillW / 2, pyPos + pillH / 2 + 0.5);
      }
    }

    // 2. Same-Room Objective Floating Chevron Beacon (hovering cleanly above the target prop!)
    if (
      opts.propTarget &&
      Number.isFinite(opts.propTarget.x) &&
      Number.isFinite(opts.propTarget.y)
    ) {
      const { x, y, label, accentHex = '#fbbf24' } = opts.propTarget;
      const cx = Math.max(54, Math.min(w - 54, Math.round(x)));
      const topY = Math.max(36, Math.round(y) - 24 + bob);

      // Compact label pill above chevron (zero OS emojis!)
      ctx.font = 'bold 9px "Microsoft YaHei", monospace';
      const text = `◆ ${label}`;
      const tw = Math.ceil(ctx.measureText(text).width);
      const bw = tw + 12;
      const bh = 16;
      const bx = Math.max(8, Math.min(w - bw - 8, Math.round(cx - bw / 2)));
      const by = Math.max(12, topY - 18);

      ctx.fillStyle = 'rgba(15, 11, 24, 0.88)';
      ctx.fillRect(bx, by, bw, bh);
      fillPixelBoxBorder(ctx, bx, by, bw, bh, accentHex, 1);

      ctx.fillStyle = '#fef3c7';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, bx + bw / 2, by + bh / 2 + 0.5);

      // Crisp 16-bit bouncing down-pointing pixel triangle chevron
      ctx.fillStyle = accentHex;
      ctx.fillRect(cx - 5, topY, 10, 2);
      ctx.fillRect(cx - 3, topY + 2, 6, 2);
      ctx.fillRect(cx - 1, topY + 4, 2, 2);

      // Extra stepped bracket corners when player explicitly requested a strong hint pulse!
      if (opts.strongPulse) {
        const r = 18 + Math.round(Math.sin(safeT * 8) * 3);
        const cy = Math.round(y) + 12;
        ctx.fillStyle = `rgba(253, 224, 71, ${(0.75 * pulse).toFixed(2)})`;
        // 4 crisp L-shaped pixel corner brackets (zero strokeRect!)
        ctx.fillRect(cx - r, cy - r, 8, 2);
        ctx.fillRect(cx - r, cy - r, 2, 8);
        ctx.fillRect(cx + r - 8, cy - r, 8, 2);
        ctx.fillRect(cx + r - 2, cy - r, 2, 8);
        ctx.fillRect(cx - r, cy + r - 2, 8, 2);
        ctx.fillRect(cx - r, cy + r - 8, 2, 8);
        ctx.fillRect(cx + r - 8, cy + r - 2, 8, 2);
        ctx.fillRect(cx + r - 2, cy + r - 8, 2, 8);
      }
    }
  } finally {
    ctx.restore();
  }
}
