import React, { useEffect, useRef, useState } from 'react';
import type { CharacterConfig, PetConfig } from '../lib/character';
import { HIRES_CHAR_H, HIRES_CHAR_W } from '../lib/hiResCharacterSprites';
import { HIRES_PET_H, HIRES_PET_W } from '../lib/hiResPetSprites';
import {
  drawNb3Sprite,
  preloadPetWardrobeNb3,
  preloadSpeciesWardrobeNb3,
  resolvePetNb3SpriteId,
} from '../lib/nb3SpriteEngine';
import { resolvePlayerNb3SpriteId } from '../lib/nb3Customization';
import { getCharacterSpriteCanvas, getPetSpriteCanvas } from '../lib/pixelRenderer';

export function CharacterPreviewCanvas({ config }: { config: CharacterConfig }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const [previewMode, setPreviewMode] = useState<'idle' | 'walk'>('idle');

  useEffect(() => {
    preloadSpeciesWardrobeNb3(config.species);
  }, [config.species]);

  useEffect(() => {
    let raf = 0;
    const render = (t: number) => {
      const el = ref.current;
      if (el) {
        const ctx = el.getContext('2d')!;
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, el.width, el.height);

        // Render at true 4x native HD backing resolution (256x288) so native 256x256 NB3 sprites
        // display at full crystal-clear in-game detail instead of being crushed to 64x72!
        ctx.save();
        ctx.scale(4, 4);
        ctx.imageSmoothingEnabled = false;

        const isMoving = previewMode === 'walk';
        const outfitSpriteId = resolvePlayerNb3SpriteId(config);
        const baseSpriteId = `player_${config.species}`;
        const drewNb3 =
          config.mode !== 'imageSprite' &&
          (drawNb3Sprite(ctx, outfitSpriteId, 32, 64, {
            facing: 'right',
            moving: isMoving,
            timeMs: t,
            walkFrame: isMoving ? Math.floor(t / 115) % 8 : undefined,
            scale: 1.15,
            drawShadow: true,
            shadowHalfW: 11,
            entityKey: `studio_char_${config.species}_${previewMode}`,
            characterConfig: config,
          }) ||
            (outfitSpriteId !== baseSpriteId &&
              drawNb3Sprite(ctx, baseSpriteId, 32, 64, {
                facing: 'right',
                moving: isMoving,
                timeMs: t,
                walkFrame: isMoving ? Math.floor(t / 115) % 8 : undefined,
                scale: 1.15,
                drawShadow: true,
                shadowHalfW: 11,
                entityKey: `studio_char_${config.species}_${previewMode}`,
                characterConfig: config,
              })));

        if (!drewNb3) {
          const phase = isMoving ? Math.floor(t / 210) % 4 : 0;
          const sprite = getCharacterSpriteCanvas(config, phase, false);
          ctx.fillStyle = 'rgba(24, 14, 8, 0.25)';
          ctx.fillRect(18, 62, 28, 4);
          ctx.drawImage(sprite, 0, 0, HIRES_CHAR_W, HIRES_CHAR_H, 8, 4, 48, 64);
        }
        ctx.restore();
      }
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [config, previewMode]);

  return (
    <div className="flex flex-col items-center">
      <canvas
        ref={ref}
        width={256}
        height={288}
        className="pixel-art h-48 w-44"
        style={{ imageRendering: 'pixelated' }}
      />
      <div className="mt-1 inline-flex items-center gap-1 rounded-[2px] border-2 border-[var(--px-ink)] bg-[#fffaf0]/95 p-0.5">
        <button
          type="button"
          onClick={() => setPreviewMode('idle')}
          className={`rounded-[1px] px-2 py-0.5 text-[10px] font-black transition-colors ${
            previewMode === 'idle'
              ? 'bg-[#fde08d] text-[#3d2210]'
              : 'text-[#754822] hover:bg-[#f7ebd2]'
          }`}
        >
          🧍 正面待机
        </button>
        <button
          type="button"
          onClick={() => setPreviewMode('walk')}
          className={`rounded-[1px] px-2 py-0.5 text-[10px] font-black transition-colors ${
            previewMode === 'walk'
              ? 'bg-[#fde08d] text-[#3d2210]'
              : 'text-[#754822] hover:bg-[#f7ebd2]'
          }`}
        >
          🚶 迈步预览
        </button>
      </div>
    </div>
  );
}

export function PetPreviewCanvas({ config }: { config: PetConfig }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const [previewMode, setPreviewMode] = useState<'idle' | 'walk'>('walk');

  useEffect(() => {
    preloadPetWardrobeNb3(config.species);
  }, [config.species]);

  useEffect(() => {
    let raf = 0;
    const render = (t: number) => {
      const el = ref.current;
      if (el) {
        const ctx = el.getContext('2d')!;
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, el.width, el.height);

        ctx.save();
        ctx.scale(4, 4);
        ctx.imageSmoothingEnabled = false;

        const isMoving = previewMode === 'walk';
        const petSpriteId = resolvePetNb3SpriteId(config);
        const petFallbackId = `pet_${config.species}`;
        const petOpts = {
          facing: 'right' as const,
          moving: isMoving,
          timeMs: t,
          scale: 1.16,
          drawShadow: true,
          shadowHalfW: 10,
          entityKey: `studio_pet_${config.species}_${previewMode}`,
          petConfig: config,
        };
        const drewNb3 =
          drawNb3Sprite(ctx, petSpriteId, 28, 44, petOpts) ||
          (petSpriteId !== petFallbackId && drawNb3Sprite(ctx, petFallbackId, 28, 44, petOpts));

        if (!drewNb3) {
          const phase = isMoving ? Math.floor(t / 200) % 4 : 0;
          const sprite = getPetSpriteCanvas(config, isMoving ? 'walking' : 'idle', phase);
          ctx.fillStyle = 'rgba(24, 14, 8, 0.24)';
          ctx.fillRect(14, 42, 28, 4);
          ctx.drawImage(sprite, 0, 0, HIRES_PET_W, HIRES_PET_H, 4, 8, 48, 36);
        }
        ctx.restore();
      }
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [config, previewMode]);

  return (
    <div className="flex flex-col items-center">
      <canvas
        ref={ref}
        width={224}
        height={208}
        className="pixel-art h-36 w-40"
        style={{ imageRendering: 'pixelated' }}
      />
      <div className="mt-1 inline-flex items-center gap-1 rounded-[2px] border-2 border-[var(--px-ink)] bg-[#fffaf0]/95 p-0.5">
        <button
          type="button"
          onClick={() => setPreviewMode('idle')}
          className={`rounded-[1px] px-2 py-0.5 text-[10px] font-black transition-colors ${
            previewMode === 'idle'
              ? 'bg-[#fde08d] text-[#3d2210]'
              : 'text-[#754822] hover:bg-[#f7ebd2]'
          }`}
        >
          🐾 乖巧待机
        </button>
        <button
          type="button"
          onClick={() => setPreviewMode('walk')}
          className={`rounded-[1px] px-2 py-0.5 text-[10px] font-black transition-colors ${
            previewMode === 'walk'
              ? 'bg-[#fde08d] text-[#3d2210]'
              : 'text-[#754822] hover:bg-[#f7ebd2]'
          }`}
        >
          🚶 撒欢小跑
        </button>
      </div>
    </div>
  );
}
