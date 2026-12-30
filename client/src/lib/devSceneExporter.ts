import { loadOrCreateCharacter, loadOrCreatePet } from './character';
import { loadRoomDecor } from './world';
import { renderIndoorScene, renderOutdoorScene } from './terrariaScenes';
import {
  BUILDING_INTERIOR_NPCS,
  renderBuildingInteriorScene,
  type BuildingInteriorId,
} from './buildingInteriorScenes';
import { renderSeasideTownScene } from './seasideScene';
import { renderAuroraTownScene } from './auroraTownScene';
import { renderMapleTownScene } from './mapleTownScene';
import { renderCoralIslandScene } from './coralIslandScene';
import { renderArcadeHallScene } from './arcadeRoomScene';
import {
  renderStoryLandmarkScene,
  type StoryLandmarkZone,
} from './storyLandmarkScenes';

/**
 * Dev-only clean `1280×720` scene layout exporter.
 * Renders all 27 existing procedural scenes with ZERO characters, ZERO NPCs, ZERO UI,
 * and POSTs each crisp PNG to the local export receiver so GPT 6.3 Astra gets exact
 * pixel-for-pixel layout anchors (doors, furniture, walkable floors, ponds, shops)!
 */
export async function runDevSceneSourceExport(port: number): Promise<void> {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const offscreenChar = loadOrCreateCharacter();
    const offscreenPet = loadOrCreatePet();
    const defaultDecor = loadRoomDecor();
    const tMs = 4500;

    const jobs: Array<{ id: string; draw: () => void }> = [];

    // 1. Dongdong's Cabin 3 Indoor Rooms
    for (const room of ['living', 'loft', 'sunroom'] as const) {
      jobs.push({
        id: `indoor_${room}`,
        draw: () =>
          renderIndoorScene(ctx, {
            room,
            skyMode: room === 'sunroom' ? 'night' : 'day',
            decor: defaultDecor,
            lampOn: true,
            fireOn: true,
            resting: false,
            musicOn: true,
            chestUnlocked: false,
            flowerBloom: 1,
            timeMs: tMs,
          }),
      });
    }

    // 2. Dongdong's Town 6 Outdoor Zones
    for (const zone of ['yard', 'pond', 'farm', 'station', 'hotspring', 'market'] as const) {
      jobs.push({
        id: `outdoor_${zone}`,
        draw: () =>
          renderOutdoorScene(ctx, {
            zone,
            siteTitle: '东东的小屋',
            skyMode: zone === 'market' ? 'night' : 'day',
            hovered: null,
            crops: [3, 3, 2, 3, 2, 3],
            fishing: false,
            trainProgress: null,
            trainDocked: zone === 'station',
            soaking: false,
            marshmallowState: 'idle',
            gachaSpinning: false,
            autoManaged: false,
            season: 'spring',
            timeMs: tMs,
          }),
      });
    }

    // 3. 10 Enterable Building Interiors (player & pet placed off-canvas so scene is 100% character-free!)
    const buildings: BuildingInteriorId[] = [
      'barn',
      'windmill',
      'school_interior',
      'zhaosheng_interior',
      'seaside_cafe',
      'lighthouse_interior',
      'fortress_interior',
      'ramen_interior',
      'magic_shop_interior',
      'tavern_interior',
    ];
    for (const buildingId of buildings) {
      jobs.push({
        id: `building_${buildingId}`,
        draw: () =>
          renderBuildingInteriorScene(ctx, {
            buildingId,
            timeMs: tMs,
            skyMode: buildingId === 'tavern_interior' || buildingId === 'magic_shop_interior' ? 'night' : 'day',
            playerX: -999,
            playerY: -999,
            playerFacing: 'right',
            playerMoving: false,
            character: offscreenChar,
            petX: -999,
            petY: -999,
            petFacing: 'right',
            petState: 'idle',
            pet: offscreenPet,
            petBubbleText: null,
            activeEmote: null,
            hoveredId: null,
            playerAction: null,
            absentInteriorNpcs: new Set(BUILDING_INTERIOR_NPCS[buildingId].map((n) => n.id)),
          }),
      });
    }

    // 4. Outer Towns + Arcade Hall + 3 Story Landmarks
    jobs.push({
      id: 'outer_seaside',
      draw: () =>
        renderSeasideTownScene(ctx, {
          timeMs: tMs,
          skyMode: 'day',
          season: 'summer',
          playerX: -999,
          playerY: -999,
          playerFacing: 'right',
          playerMoving: false,
          character: offscreenChar,
          petX: -999,
          petY: -999,
          petFacing: 'right',
          petState: 'idle',
          pet: offscreenPet,
        }),
    });

    jobs.push({
      id: 'outer_aurora',
      draw: () =>
        renderAuroraTownScene(ctx, {
          timeMs: tMs,
          skyMode: 'night',
          hoveredId: null,
          bellRingElapsedSec: null,
          manorCleared: true,
        }),
    });

    jobs.push({
      id: 'outer_maple',
      draw: () =>
        renderMapleTownScene(ctx, {
          timeMs: tMs,
          skyMode: 'sunset',
          hoveredId: null,
          emaWishElapsedSec: null,
        }),
    });

    jobs.push({
      id: 'outer_coral',
      draw: () =>
        renderCoralIslandScene(ctx, {
          timeMs: tMs,
          skyMode: 'day',
          hoveredId: null,
          pearlGlowElapsedSec: null,
        }),
    });

    jobs.push({
      id: 'outer_arcade',
      draw: () => renderArcadeHallScene(ctx, tMs / 1000, null, null),
    });

    for (const landmark of ['school', 'zhaosheng', 'fortress'] as StoryLandmarkZone[]) {
      jobs.push({
        id: `landmark_${landmark}`,
        draw: () =>
          renderStoryLandmarkScene(ctx, {
            landmark,
            timeMs: tMs,
            skyMode: landmark === 'fortress' ? 'sunset' : 'day',
            season: 'spring',
            playerX: -999,
            playerY: -999,
            playerFacing: 'right',
            playerMoving: false,
            character: offscreenChar,
            petX: -999,
            petY: -999,
            petFacing: 'right',
            petState: 'idle',
            pet: offscreenPet,
            petBubbleText: null,
            activeEmote: null,
            hoveredId: null,
            gaokaoCleared: true,
          }),
      });
    }

    for (const job of jobs) {
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.clearRect(0, 0, 640, 360);
      ctx.imageSmoothingEnabled = false;
      try {
        job.draw();
        const dataUrl = canvas.toDataURL('image/png');
        await fetch(`http://127.0.0.1:${port}/save?id=${encodeURIComponent(job.id)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain' },
          body: dataUrl,
        });
      } catch (err) {
        console.error('[scene-export] failed:', job.id, err);
      }
    }

    try {
      await fetch(`http://127.0.0.1:${port}/done`, { method: 'POST' });
    } catch (err) {
      console.error('[scene-export] done notification failed:', err);
    }
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
