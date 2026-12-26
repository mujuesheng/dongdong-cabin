/**
 * Shared 1-line overworld render & interaction helper for ALL 6 outdoor region canvases:
 * - Renders the active Main Story golden starlight ground spot + [!] beacon
 * - Renders all uncollected shimmering Lore Scroll pickups in the current zone
 * - Handles clicking either directly in 640x360 logical world coordinates
 */

import {
  drawCanvasStorySpot,
  getActiveStoryGroundSpotForZone,
  openMainStoryNode,
  triggerMainStoryWayfindZone,
} from '../mainStoryScript';
import { soundEngine } from '../sound';
import type { WorldZone } from '../world';
import {
  drawCanvasLorePickup,
  getUncollectedLorePickupsForZone,
  triggerLorePickupInWorld,
} from './worldLoreEggs';
import {
  getActiveStoryCutscene,
  isStoryCutsceneActive,
  setActiveStoryCutscene,
  STORY_CUTSCENE_CHANGED_EVENT,
  type ActiveStoryCutsceneState,
} from './cutsceneStaging';

export {
  getActiveStoryCutscene,
  isStoryCutsceneActive,
  setActiveStoryCutscene,
  STORY_CUTSCENE_CHANGED_EVENT,
  type ActiveStoryCutsceneState,
};

export function drawZoneStoryAndLoreOverlays(
  ctx: CanvasRenderingContext2D,
  zone: WorldZone,
  tSec: number,
  hoverPt?: { x: number; y: number } | null,
): void {
  // 1. Uncollected Lore Scrolls & Town Easter Eggs on the ground
  const lorePickups = getUncollectedLorePickupsForZone(zone);
  for (const item of lorePickups) {
    const hovered = Boolean(
      hoverPt && Math.hypot(hoverPt.x - item.spot.x, hoverPt.y - item.spot.y) <= 26,
    );
    drawCanvasLorePickup(ctx, item.spot.x, item.spot.y, tSec, item.spot.shortLabel, hovered);
  }

  // 2. Active Main Story golden starlight ground spot + bobbing [!] beacon (hidden while cutscene is playing)
  if (!isStoryCutsceneActive()) {
    const storySpot = getActiveStoryGroundSpotForZone(zone);
    if (storySpot) {
      const hovered = Boolean(
        hoverPt && Math.hypot(hoverPt.x - storySpot.x, hoverPt.y - (storySpot.y - 16)) <= 34,
      );
      drawCanvasStorySpot(
        ctx,
        storySpot.x,
        storySpot.y,
        tSec,
        storySpot.shortLabel,
        storySpot.gateSatisfied,
        hovered,
      );
    }
  }
}

/**
 * Checks if a click (or E-key interact near player) at 640x360 logical coords hits an
 * uncollected Lore Scroll pickup or the active Main Story ground spot.
 * Returns `true` if handled so the caller stops further ground-walk handling.
 */
export function tryInteractZoneStoryOrLore(
  zone: WorldZone,
  x640: number,
  y360: number,
  radiusScale = 1,
): boolean {
  if (isStoryCutsceneActive()) return false;

  // 1. Check shimmering ground Lore Scrolls first
  const lorePickups = getUncollectedLorePickupsForZone(zone);
  for (const item of lorePickups) {
    const dist = Math.hypot(x640 - item.spot.x, y360 - (item.spot.y - 8));
    if (dist <= 26 * radiusScale) {
      soundEngine.playSecretUnlock();
      triggerLorePickupInWorld(item.egg.id);
      return true;
    }
  }

  // 2. Check active Main Story golden [!] ground spot
  const storySpot = getActiveStoryGroundSpotForZone(zone);
  if (storySpot) {
    const dist = Math.hypot(x640 - storySpot.x, y360 - (storySpot.y - 18));
    if (dist <= 34 * radiusScale) {
      if (storySpot.gateSatisfied) {
        soundEngine.playPageTurn();
        openMainStoryNode(storySpot.node.id, {
          xPct: (storySpot.x / 640) * 100,
          yPct: (storySpot.y / 360) * 100,
        });
      } else if (storySpot.node.gate.type !== 'none') {
        soundEngine.playClick();
        triggerMainStoryWayfindZone(storySpot.node.gate.targetZone);
      }
      return true;
    }
  }

  return false;
}
