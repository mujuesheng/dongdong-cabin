import React, { useEffect, useRef } from 'react';
import type { CharacterConfig, PetConfig } from '../lib/character';
import { HIRES_CHAR_H, HIRES_CHAR_W } from '../lib/hiResCharacterSprites';
import { HIRES_PET_H, HIRES_PET_W } from '../lib/hiResPetSprites';
import { getCharacterSpriteCanvas, getPetSpriteCanvas } from '../lib/pixelRenderer';

export function CharacterPreviewCanvas({ config }: { config: CharacterConfig }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let raf = 0;
    const render = (t: number) => {
      const el = ref.current;
      if (el) {
        const ctx = el.getContext('2d')!;
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, el.width, el.height);
        const phase = Math.floor(t / 210) % 4;
        const sprite = getCharacterSpriteCanvas(config, phase, false);
        const shadowHalfW =
          config.species === 'bear' || config.species === 'panda'
            ? 20
            : config.species === 'wolf'
            ? 18
            : config.species === 'bunny' || config.species === 'deer'
            ? 15
            : 17;
        ctx.fillStyle = 'rgba(24, 14, 8, 0.25)';
        ctx.fillRect(36 - shadowHalfW, 88, shadowHalfW * 2, 5);
        ctx.fillRect(36 - (shadowHalfW - 4), 86, (shadowHalfW - 4) * 2, 8);
        ctx.drawImage(sprite, 0, 0, HIRES_CHAR_W, HIRES_CHAR_H);
      }
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [config]);

  return (
    <canvas
      ref={ref}
      width={HIRES_CHAR_W}
      height={HIRES_CHAR_H}
      className="pixel-art h-48 w-36"
      style={{ imageRendering: 'pixelated' }}
    />
  );
}

export function PetPreviewCanvas({ config }: { config: PetConfig }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let raf = 0;
    const render = (t: number) => {
      const el = ref.current;
      if (el) {
        const ctx = el.getContext('2d')!;
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, el.width, el.height);
        const phase = Math.floor(t / 200) % 4;
        const sprite = getPetSpriteCanvas(config, 'walking', phase);
        const shadowHalfW = config.species === 'penguin' ? 14 : config.species === 'panda' ? 21 : 19;
        ctx.fillStyle = 'rgba(24, 14, 8, 0.24)';
        ctx.fillRect(34 - shadowHalfW, 45, shadowHalfW * 2, 4);
        ctx.fillRect(34 - (shadowHalfW - 4), 44, (shadowHalfW - 4) * 2, 6);
        ctx.drawImage(sprite, 0, 0, HIRES_PET_W, HIRES_PET_H);
      }
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [config]);

  return (
    <canvas
      ref={ref}
      width={HIRES_PET_W}
      height={HIRES_PET_H}
      className="pixel-art h-36 w-48"
      style={{ imageRendering: 'pixelated' }}
    />
  );
}
