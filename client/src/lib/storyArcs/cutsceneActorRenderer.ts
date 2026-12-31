/**
 * Shared Overworld Cutscene Ensemble Actor Spawner & Renderer (640x360 world coords).
 *
 * Ensures that whenever a Main Story or Side Quest plays in ANY of the 6 outdoor regions:
 * - Every speaking character in that scene is PHYSICALLY PRESENT on-stage!
 * - Characters already in the zone (resident NPCs / cameos) or matching the player's own
 *   species are REUSED directly (zero duplicate clones!).
 * - Visiting/off-schedule cast members (e.g. 拉面 at the Pond, 脆脆鲨/东东 in Yard, 崔铭哲
 *   at the Station) spawn neatly onto collision-verified walkable ground beside the trigger
 *   spot, face the conversation, display a crisp name badge + soft golden speaking ring,
 *   and cleanly step off-stage the instant dialogue closes.
 * - Reports exact (x, y) positions of all on-stage speakers so Guardian-Tales speech bubble
 *   tails lock directly onto the speaking character's head!
 */

import {
  findNearestWalkable,
  isPositionWalkable,
  type ZoneCollisionMap,
} from '../collision';
import type { WorldZone } from '../world';
import { drawNb3Sprite, preloadNb3Sprites } from '../nb3SpriteEngine';
import {
  CUTSCENE_SPEAKER_SPRITE_MAP,
  getActiveStoryCutscene,
  reportCutsceneSpeakerPositions,
} from './cutsceneStaging';

export interface ExistingStageActor {
  readonly id: string;
  readonly x: number;
  readonly y: number;
}

export interface StagedCutsceneExtra {
  readonly speakerId: string;
  readonly name: string;
  readonly spriteId: string;
  readonly x: number;
  readonly y: number;
  readonly facing: 'left' | 'right';
  readonly isSpeaking: boolean;
}

export interface CutsceneStageEntity {
  readonly y: number;
  readonly draw: (ctx: CanvasRenderingContext2D) => void;
}

/** Fan offsets around the trigger/player spot for natural semicircle group staging */
const STAGE_FAN_OFFSETS: readonly { dx: number; dy: number }[] = [
  { dx: -34, dy: 4 },
  { dx: 34, dy: 4 },
  { dx: -66, dy: 10 },
  { dx: 66, dy: 10 },
  { dx: -44, dy: 28 },
  { dx: 44, dy: 28 },
  { dx: -94, dy: 14 },
  { dx: 94, dy: 14 },
  { dx: -22, dy: 42 },
  { dx: 22, dy: 42 },
  { dx: -76, dy: 40 },
  { dx: 76, dy: 40 },
  { dx: -120, dy: 26 },
  { dx: 120, dy: 26 },
];

function isClearOfOccupied(
  x: number,
  y: number,
  occupied: readonly { x: number; y: number }[],
  minDist = 24,
): boolean {
  for (const pt of occupied) {
    if (Math.hypot(x - pt.x, y - pt.y) < minDist) return false;
  }
  return true;
}

function findStageSpot(
  anchorX: number,
  anchorY: number,
  colMap: ZoneCollisionMap,
  occupied: readonly { x: number; y: number }[],
): { x: number; y: number } {
  // Pass 1: Preferred semicircle fan around the conversation anchor
  for (const off of STAGE_FAN_OFFSETS) {
    const cx = Math.max(28, Math.min(612, Math.round(anchorX + off.dx)));
    const cy = Math.max(198, Math.min(342, Math.round(anchorY + off.dy)));
    if (isPositionWalkable(cx, cy, colMap) && isClearOfOccupied(cx, cy, occupied, 24)) {
      return { x: cx, y: cy };
    }
  }
  // Pass 2: Wider fallback scan (handles narrow docks like Pond -> steps cleanly onto dry shore!)
  for (let radius = 32; radius <= 130; radius += 18) {
    for (let deg = 0; deg < 360; deg += 30) {
      const rad = (deg * Math.PI) / 180;
      const cx = Math.max(28, Math.min(612, Math.round(anchorX + Math.cos(rad) * radius)));
      const cy = Math.max(198, Math.min(342, Math.round(anchorY + Math.sin(rad) * radius * 0.65)));
      if (isPositionWalkable(cx, cy, colMap) && isClearOfOccupied(cx, cy, occupied, 22)) {
        return { x: cx, y: cy };
      }
    }
  }
  // Pass 3: Guaranteed walkable fallback near anchor
  const safe = findNearestWalkable(anchorX, anchorY, colMap, 96);
  if (safe && Number.isFinite(safe.x) && Number.isFinite(safe.y)) {
    return safe;
  }
  return { x: Math.max(28, Math.min(612, anchorX)), y: Math.max(200, Math.min(340, anchorY)) };
}

/**
 * Computes temporary ensemble cutscene actors for the currently active story cutscene,
 * reports ALL on-stage speaker coordinates to the bubble anchor bus, and returns
 * Y-sortable draw entries so every outdoor canvas can interleave them naturally with
 * the player and resident NPCs.
 */
export function buildCutsceneStageEntities(opts: {
  colMap: ZoneCollisionMap;
  playerX: number;
  playerY: number;
  playerSpecies: string;
  existingActors: readonly ExistingStageActor[];
  timeMs: number;
  currentZone?: WorldZone;
}): CutsceneStageEntity[] {
  const cutscene = getActiveStoryCutscene();
  if (
    !cutscene.active ||
    (cutscene.zone && opts.currentZone && cutscene.zone !== opts.currentZone)
  ) {
    return [];
  }

  const safePlayerX = Number.isFinite(opts.playerX) ? opts.playerX : 320;
  const safePlayerY = Number.isFinite(opts.playerY) ? opts.playerY : 274;
  const safeTimeMs = Number.isFinite(opts.timeMs) ? Math.max(0, opts.timeMs) : 0;

  const rawAnchorX = cutscene.zone ? cutscene.triggerX : safePlayerX;
  const rawAnchorY = cutscene.zone ? cutscene.triggerY : safePlayerY;
  const anchorX = Number.isFinite(rawAnchorX) ? rawAnchorX : safePlayerX;
  const anchorY = Number.isFinite(rawAnchorY) ? rawAnchorY : safePlayerY;

  const occupied: { x: number; y: number }[] = [
    { x: safePlayerX, y: safePlayerY },
    ...opts.existingActors
      .filter((a) => Number.isFinite(a.x) && Number.isFinite(a.y))
      .map((a) => ({ x: a.x, y: a.y })),
  ];
  const reportedPos: Record<string, { x: number; y: number }> = Object.create(null);
  const extras: StagedCutsceneExtra[] = [];
  const spritesToPreload: string[] = [];

  // Map existing resident actors by lowercase id for instant lookup
  const existingMap = new Map<string, ExistingStageActor>();
  for (const a of opts.existingActors) {
    existingMap.set(a.id.toLowerCase(), a);
  }

  // Ensure all speakers in this act/side quest are accounted for on-stage (deduplicated)
  const seenSpeakerIds = new Set<string>();
  const speakersToProcess: Array<{ speakerId: string; name?: string }> = [];
  for (const sp of cutscene.castSpeakers) {
    if (!sp.speakerId || seenSpeakerIds.has(sp.speakerId)) continue;
    seenSpeakerIds.add(sp.speakerId);
    speakersToProcess.push(sp);
  }
  if (cutscene.activeSpeakerId && !seenSpeakerIds.has(cutscene.activeSpeakerId)) {
    const spec = Object.prototype.hasOwnProperty.call(
      CUTSCENE_SPEAKER_SPRITE_MAP,
      cutscene.activeSpeakerId,
    )
      ? CUTSCENE_SPEAKER_SPRITE_MAP[cutscene.activeSpeakerId]
      : undefined;
    if (spec) {
      seenSpeakerIds.add(cutscene.activeSpeakerId);
      speakersToProcess.push({
        speakerId: cutscene.activeSpeakerId,
        name: spec.defaultName,
      });
    }
  }

  for (const sp of speakersToProcess) {
    const spec = Object.prototype.hasOwnProperty.call(
      CUTSCENE_SPEAKER_SPRITE_MAP,
      sp.speakerId,
    )
      ? CUTSCENE_SPEAKER_SPRITE_MAP[sp.speakerId]
      : undefined;
    if (!spec) continue;

    // 1. If the player themselves IS this character species, anchor bubble directly to player (ZERO clone!)
    if (spec.playerSpecies && spec.playerSpecies === opts.playerSpecies) {
      reportedPos[sp.speakerId] = { x: safePlayerX, y: safePlayerY };
      continue;
    }

    // 2. If this character is already present as a resident NPC / cameo in this zone, reuse them (ZERO clone!)
    let resident: ExistingStageActor | undefined = existingMap.get(sp.speakerId.toLowerCase());
    if (!resident && spec.residentIds) {
      for (const rid of spec.residentIds) {
        const hit = existingMap.get(rid.toLowerCase());
        if (hit) {
          resident = hit;
          break;
        }
      }
    }
    if (resident) {
      reportedPos[sp.speakerId] =
        Number.isFinite(resident.x) && Number.isFinite(resident.y)
          ? { x: resident.x, y: resident.y }
          : { x: anchorX, y: anchorY };
      continue;
    }

    // 3. Character is off-schedule / visiting from another zone -> spawn temporarily on walkable ground!
    // Limit simultaneous extra crowd to 12 so ensemble scenes stay rich yet readable, ALWAYS prioritizing active speaker!
    if (extras.length >= 12 && sp.speakerId !== cutscene.activeSpeakerId) {
      continue;
    }
    const pt = findStageSpot(anchorX, anchorY, opts.colMap, occupied);
    occupied.push(pt);
    reportedPos[sp.speakerId] = pt;
    spritesToPreload.push(spec.spriteId);
    extras.push({
      speakerId: sp.speakerId,
      name: sp.name || spec.defaultName,
      spriteId: spec.spriteId,
      x: pt.x,
      y: pt.y,
      facing: safePlayerX < pt.x ? 'left' : 'right',
      isSpeaking: cutscene.activeSpeakerId === sp.speakerId,
    });
  }

  if (spritesToPreload.length > 0) {
    preloadNb3Sprites(spritesToPreload);
  }

  reportCutsceneSpeakerPositions(reportedPos);

  const tSec = safeTimeMs / 1000;
  return extras.map((actor) => ({
    y: actor.y,
    draw: (ctx: CanvasRenderingContext2D) => {
      if (!Number.isFinite(actor.x) || !Number.isFinite(actor.y)) return;
      const cx = Math.round(actor.x);
      const by = Math.round(actor.y);
      ctx.save();
      try {
        // Gentle golden highlight ring underfoot when this actor is currently speaking
        if (actor.isSpeaking) {
          const rawPulse = 0.65 + 0.35 * Math.sin(tSec * 5.2);
          const pulse = Number.isFinite(rawPulse) ? rawPulse : 0.65;
          ctx.fillStyle = `rgba(250, 204, 21, ${(0.22 * pulse).toFixed(2)})`;
          ctx.beginPath();
          ctx.ellipse(cx, by, 16, 6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = `rgba(254, 240, 138, ${(0.85 * pulse).toFixed(2)})`;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.ellipse(cx, by, 14, 5, 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Draw crisp studio-grade NB3 8-frame character sprite (standing calmly with subtle breathing)
        drawNb3Sprite(ctx, actor.spriteId, cx, by, {
          facing: actor.facing,
          moving: false,
          timeMs: safeTimeMs,
        });

        // Crisp 16-bit name pill above head (warm amber highlight when speaking!)
        ctx.font = 'bold 9px "Microsoft YaHei", sans-serif';
        const tw = Math.ceil(ctx.measureText(actor.name).width) + 10;
        const px = Math.round(cx - tw / 2);
        const py = by - 56;
        ctx.fillStyle = actor.isSpeaking ? 'rgba(59, 30, 10, 0.94)' : 'rgba(20, 14, 10, 0.82)';
        ctx.fillRect(px, py, tw, 13);
        ctx.fillStyle = actor.isSpeaking ? '#fde047' : 'rgba(253, 230, 138, 0.55)';
        ctx.fillRect(px, py, tw, 1);
        ctx.fillRect(px, py + 12, tw, 1);
        ctx.fillRect(px, py + 1, 1, 11);
        ctx.fillRect(px + tw - 1, py + 1, 1, 11);
        ctx.fillStyle = actor.isSpeaking ? '#fef08a' : '#fff7ed';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(actor.name, cx, py + 6.5);
      } finally {
        ctx.restore();
      }
    },
  }));
}
