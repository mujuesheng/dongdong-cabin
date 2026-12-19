/**
 * Lightweight zero-dependency Cutscene Actor Staging & AI Freeze state bus.
 *
 * Broadcasts when a Main Story or Side Quest Guardian-Tales floating speech bubble
 * is active so every outdoor world canvas can:
 * - Freeze wandering NPCs immediately (calm idle breathing, zero walking)
 * - Stage the quest-giver NPC(s) & player cleanly at the trigger location facing each other
 * - Suppress accidental WASD movement and hide [!] ground/overhead beacons while reading
 * - Seamlessly resume normal living-world strolling the instant dialogue ends
 */

import type { WorldZone } from '../world';

export const STORY_CUTSCENE_CHANGED_EVENT = 'furrytown:story-cutscene-changed';

export interface ActiveStoryCutsceneState {
  readonly active: boolean;
  readonly kind: 'main' | 'side' | null;
  readonly zone: WorldZone | null;
  readonly triggerX: number;
  readonly triggerY: number;
  readonly targetNpcIds: readonly string[];
  readonly activeSpeakerId: string | null;
}

const INACTIVE_CUTSCENE: ActiveStoryCutsceneState = Object.freeze({
  active: false,
  kind: null,
  zone: null,
  triggerX: 320,
  triggerY: 274,
  targetNpcIds: [],
  activeSpeakerId: null,
});

let currentCutscene: ActiveStoryCutsceneState = INACTIVE_CUTSCENE;

export function getActiveStoryCutscene(): ActiveStoryCutsceneState {
  return currentCutscene;
}

export function isStoryCutsceneActive(): boolean {
  return currentCutscene.active;
}

export function setActiveStoryCutscene(next: ActiveStoryCutsceneState | null): void {
  const normalized: ActiveStoryCutsceneState =
    next && next.active
      ? {
          active: true,
          kind: next.kind,
          zone: next.zone,
          triggerX: Number.isFinite(next.triggerX) ? next.triggerX : 320,
          triggerY: Number.isFinite(next.triggerY) ? next.triggerY : 274,
          targetNpcIds: next.targetNpcIds,
          activeSpeakerId: next.activeSpeakerId,
        }
      : INACTIVE_CUTSCENE;

  const changed =
    currentCutscene.active !== normalized.active ||
    currentCutscene.kind !== normalized.kind ||
    currentCutscene.zone !== normalized.zone ||
    currentCutscene.triggerX !== normalized.triggerX ||
    currentCutscene.triggerY !== normalized.triggerY ||
    currentCutscene.activeSpeakerId !== normalized.activeSpeakerId;

  currentCutscene = normalized;

  if (changed && typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(STORY_CUTSCENE_CHANGED_EVENT, { detail: currentCutscene }),
    );
  }
}
