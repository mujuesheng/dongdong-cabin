import React, { useEffect, useRef, useState } from 'react';
import type { CharacterConfig, PetConfig } from '../lib/character';
import { HIRES_CHAR_H, HIRES_CHAR_W } from '../lib/hiResCharacterSprites';
import { HIRES_PET_H, HIRES_PET_W } from '../lib/hiResPetSprites';
import {
  drawNb3ActionPose,
  drawNb3SleepingHead,
  drawNb3Sprite,
  hasReady8fAction,
  isNb3ActionPoseReady,
  isNb3SleepingHeadReady,
  isNb3SpriteReady,
  preloadPetWardrobeNb3,
  preloadPlayerOutfit,
  resolvePetNb3SpriteId,
  type Nb3ActionPose,
} from '../lib/nb3SpriteEngine';
import { resolvePlayerNb3ActionId, resolvePlayerNb3SpriteId } from '../lib/nb3Customization';
import {
  isElementOccludedByBlockingDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { isPixelcoreReducedMotion } from '../lib/pixelcoreLighting2D';
import { getCharacterSpriteCanvas, getPetSpriteCanvas } from '../lib/pixelRenderer';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

type CharPreviewMode =
  | 'idle'
  | 'walk'
  | 'sit'
  | 'greet'
  | 'crouch'
  | 'hold'
  | 'cheer'
  | 'dance'
  | 'sleep';

const CHAR_PREVIEW_TABS: readonly { id: CharPreviewMode; label: string; icon: PixelUiIconName }[] = [
  { id: 'idle', label: '站立', icon: 'paw' },
  { id: 'walk', label: '走路', icon: 'compass' },
  { id: 'sit', label: '坐姿', icon: 'decor' },
  { id: 'greet', label: '打招呼', icon: 'emote' },
  { id: 'hold', label: '喝茶', icon: 'honey' },
  { id: 'crouch', label: '蹲身', icon: 'star' },
  { id: 'cheer', label: '欢呼', icon: 'sparkle' },
  { id: 'dance', label: '跳舞', icon: 'music' },
  { id: 'sleep', label: '睡觉', icon: 'sunset' },
];

const SINGLE_ACTION_POSE_MAP: Partial<Record<CharPreviewMode, Nb3ActionPose>> = {
  sit: 'sit_a',
  greet: 'reach_high',
  crouch: 'crouch_interact',
  hold: 'hold_item',
  cheer: 'cheer_joy',
  dance: 'dance_b',
};

export function CharacterPreviewCanvas({ config }: { config: CharacterConfig }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const [previewMode, setPreviewMode] = useState<CharPreviewMode>('idle');

  useEffect(() => {
    if (config.mode !== 'imageSprite') preloadPlayerOutfit(config.species, config.outfitStyle);
  }, [config.mode, config.species, config.outfitStyle]);

  useEffect(() => {
    const el = ref.current;
    if (el && (el.width === 0 || el.height === 0)) {
      el.width = 256;
      el.height = 288;
    }
    return () => {
      if (el) {
        el.width = 0;
        el.height = 0;
      }
    };
  }, []);

  useEffect(() => {
    let raf = 0;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;
    let inViewport = true;
    const canvasEl = ref.current;
    const ownDialog = canvasEl?.closest<HTMLElement>('[role="dialog"], .px-modal') ?? null;
    let occluded = isElementOccludedByBlockingDialog(ownDialog);

    const drawFrame = (t: number): boolean => {
      const el = ref.current;
      if (!el) return true;
      const ctx = el.getContext('2d');
      if (!ctx) return true;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, el.width, el.height);

      // Render at true 4x native HD backing resolution (256x288) so native 256x256 NB3 sprites
      // display at full crystal-clear in-game detail instead of being crushed to 64x72!
      let primaryReady = config.mode === 'imageSprite';
      ctx.save();
      try {
        ctx.scale(4, 4);
        ctx.imageSmoothingEnabled = false;

        const reducedMotion = isPixelcoreReducedMotion();
        const isMoving = previewMode === 'walk';
        const outfitSpriteId = resolvePlayerNb3SpriteId(config);
        const actionSpriteId = resolvePlayerNb3ActionId(config);
        const baseSpriteId = config.species === 'ramian' ? 'town_ramian_bluepanda' : `player_${config.species}`;
        const baseActionId = `player_${config.species}`;
        let drewNb3 = false;

      if (config.mode !== 'imageSprite') {
        if (previewMode === 'sleep') {
          // Cozy vertical mini pixel bed: headboard + plump pillow BEHIND sleeper, patchwork quilt ON TOP!
          ctx.fillStyle = '#3b1e0a';
          ctx.fillRect(11, 16, 42, 46);
          ctx.fillStyle = '#6b3e22';
          ctx.fillRect(12, 17, 40, 12);
          ctx.fillStyle = '#fefce8';
          ctx.fillRect(13, 25, 38, 35);
          // Plump pixel pillow
          ctx.fillStyle = '#94a3b8';
          ctx.fillRect(16, 25, 32, 11);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(17, 26, 30, 9);
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(17, 33, 30, 2);

          // Sleeping head & clothed upper shoulders tucked onto pillow
          drewNb3 =
            drawNb3SleepingHead(ctx, outfitSpriteId, 32, 34, {
              facing: 'right',
              timeMs: t,
              scale: 0.92,
              tiltRad: 0.04,
              characterConfig: config,
            }) ||
            (outfitSpriteId !== baseSpriteId &&
              drawNb3SleepingHead(ctx, baseSpriteId, 32, 34, {
                facing: 'right',
                timeMs: t,
                scale: 0.92,
                tiltRad: 0.04,
                characterConfig: config,
              }));
          primaryReady = isNb3SleepingHeadReady(outfitSpriteId, config);

          // Cozy folded quilt collar + blue patchwork blanket drawn OVER lower chest!
          ctx.fillStyle = '#1e3a8a';
          ctx.fillRect(12, 39, 40, 22);
          ctx.fillStyle = '#fefce8';
          ctx.fillRect(13, 39, 38, 4);
          ctx.fillStyle = '#bfdbfe';
          ctx.fillRect(13, 42, 38, 1);
          ctx.fillStyle = '#3b82f6';
          ctx.fillRect(13, 43, 38, 17);
          // Subtle patchwork grid on quilt
          ctx.fillStyle = '#60a5fa';
          ctx.fillRect(15, 45, 8, 6);
          ctx.fillRect(31, 45, 8, 6);
          ctx.fillRect(23, 51, 8, 6);
          ctx.fillRect(39, 51, 8, 6);
          // Floating Zzz
          const zf = (t / 70) % 10;
          ctx.fillStyle = '#fef08a';
          ctx.font = 'bold 6px monospace';
          ctx.fillText('Z', 44, Math.round(24 - zf));
          ctx.fillStyle = '#bae6fd';
          ctx.font = 'bold 5px monospace';
          ctx.fillText('z', 49, Math.round(19 - ((zf + 5) % 10)));
        } else if (SINGLE_ACTION_POSE_MAP[previewMode]) {
          const pose = SINGLE_ACTION_POSE_MAP[previewMode]!;
          const isTrue8f = hasReady8fAction(actionSpriteId, pose, config);
          const seatedPreview =
            previewMode === 'sit' ||
            (previewMode === 'hold' &&
              (isTrue8f || config.species === 'dongdong' || config.species === 'mingsu'));
          if (seatedPreview) {
            // Subtle wooden pixel bench/stool behind character so seated posture reads naturally
            ctx.fillStyle = 'rgba(24, 14, 8, 0.22)';
            ctx.fillRect(17, 62, 30, 3);
            ctx.fillStyle = '#3b1e0a';
            ctx.fillRect(20, 50, 22, 4);
            ctx.fillStyle = '#9a6338';
            ctx.fillRect(21, 51, 20, 2);
            ctx.fillStyle = '#5c341d';
            ctx.fillRect(22, 54, 3, 9);
            ctx.fillRect(37, 54, 3, 9);
          }

          // Every action displays its true 8-frame animation strip if ready, or its single dedicated sprite with gentle bob!
          const danceBobY =
            !isTrue8f && previewMode === 'dance' ? (Math.floor(t / 340) % 2 === 0 ? -1 : 0) : 0;

          const actOpts = {
            facing: 'right' as const,
            scale: 1.15,
            drawShadow: !seatedPreview,
            offsetY: danceBobY,
            timeMs: t,
            breathe: previewMode !== 'dance',
            characterConfig: config,
          };
          drewNb3 =
            drawNb3ActionPose(ctx, actionSpriteId, pose, 32, 64, actOpts) ||
            (actionSpriteId !== baseActionId &&
              drawNb3ActionPose(ctx, baseActionId, pose, 32, 64, actOpts));
          primaryReady = isNb3ActionPoseReady(actionSpriteId, pose, config);

          if (previewMode === 'dance') {
            // Crisp integer-grid pixel musical notes bouncing during dance preview
            const ny1 = Math.round(16 - ((t / 65) % 8));
            const ny2 = Math.round(20 - (((t / 65) + 4) % 8));
            // Single eighth-note (pink)
            ctx.fillStyle = '#f472b6';
            ctx.fillRect(50, ny1 - 5, 1, 5);
            ctx.fillRect(51, ny1 - 5, 2, 1);
            ctx.fillRect(52, ny1 - 4, 1, 1);
            ctx.fillRect(48, ny1 - 2, 3, 2);
            // Double beamed note (sky)
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect(13, ny2 - 5, 5, 1);
            ctx.fillRect(13, ny2 - 5, 1, 4);
            ctx.fillRect(17, ny2 - 5, 1, 4);
            ctx.fillRect(11, ny2 - 2, 3, 2);
            ctx.fillRect(15, ny2 - 2, 3, 2);
          }
        }

        if (!drewNb3 && previewMode !== 'sleep') {
          drewNb3 =
            drawNb3Sprite(ctx, outfitSpriteId, 32, 64, {
              facing: 'right',
              moving: isMoving,
              timeMs: t,
              walkFrame: isMoving ? Math.floor(t / 115) % 8 : undefined,
              deterministicStatic: reducedMotion,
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
                deterministicStatic: reducedMotion,
                scale: 1.15,
                drawShadow: true,
                shadowHalfW: 11,
                entityKey: `studio_char_${config.species}_${previewMode}`,
                characterConfig: config,
              }));
          if (!SINGLE_ACTION_POSE_MAP[previewMode]) {
            primaryReady = isNb3SpriteReady(outfitSpriteId);
          }
        }
      }

      if (!drewNb3) {
        const phase = isMoving ? Math.floor(t / 210) % 4 : 0;
        const sprite = getCharacterSpriteCanvas(config, phase, previewMode === 'sleep');
        ctx.fillStyle = 'rgba(24, 14, 8, 0.25)';
        ctx.fillRect(18, 62, 28, 4);
        if (sprite.width > 0 && sprite.height > 0) {
          ctx.drawImage(sprite, 0, 0, HIRES_CHAR_W, HIRES_CHAR_H, 8, 4, 48, 64);
        }
      }
      } finally {
        ctx.restore();
      }
      return primaryReady;
    };

    const stopLoop = () => {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      if (retryTimer !== null) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
    };

    const render = (t: number) => {
      raf = 0;
      if (stopped || !inViewport || occluded || (typeof document !== 'undefined' && document.hidden)) return;
      drawFrame(t);
      if (!isPixelcoreReducedMotion()) {
        raf = requestAnimationFrame(render);
      }
    };

    const startOrDrawStatic = () => {
      stopLoop();
      if (stopped || !inViewport || occluded || (typeof document !== 'undefined' && document.hidden)) return;
      if (isPixelcoreReducedMotion()) {
        if (!drawFrame(0)) {
          let attempt = 0;
          const retryStatic = () => {
            retryTimer = null;
            if (stopped || !inViewport || occluded || (typeof document !== 'undefined' && document.hidden)) return;
            if (!isPixelcoreReducedMotion()) {
              raf = requestAnimationFrame(render);
              return;
            }
            if (drawFrame(0)) return;
            attempt += 1;
            if (attempt <= 12) {
              const delayMs = Math.min(4000, Math.round(120 * Math.pow(1.5, attempt - 1)));
              retryTimer = setTimeout(retryStatic, delayMs);
            }
          };
          retryTimer = setTimeout(retryStatic, 120);
        }
        return;
      }
      raf = requestAnimationFrame(render);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startOrDrawStatic();
      }
    };

    let io: IntersectionObserver | null = null;
    if (canvasEl && typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          const nextVisible = Boolean(entry?.isIntersecting);
          if (nextVisible === inViewport) return;
          inViewport = nextVisible;
          if (!inViewport) {
            stopLoop();
          } else {
            startOrDrawStatic();
          }
        },
        { threshold: 0 }
      );
      io.observe(canvasEl);
    }

    const unsubDialogs = subscribeVisibleDialogs(() => {
      if (stopped) return;
      const nextOccluded = isElementOccludedByBlockingDialog(
        ownDialog ?? canvasEl?.closest<HTMLElement>('[role="dialog"], .px-modal') ?? null
      );
      if (nextOccluded === occluded) return;
      occluded = nextOccluded;
      if (occluded) {
        stopLoop();
      } else {
        startOrDrawStatic();
      }
    });

    startOrDrawStatic();
    document.addEventListener('visibilitychange', onVisibilityChange);

    let mql: MediaQueryList | null = null;
    const onMotionChange = () => {
      startOrDrawStatic();
    };
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      mql = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', onMotionChange);
      } else if (typeof mql.addListener === 'function') {
        mql.addListener(onMotionChange);
      }
    }

    return () => {
      stopped = true;
      stopLoop();
      unsubDialogs();
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (mql) {
        if (typeof mql.removeEventListener === 'function') {
          mql.removeEventListener('change', onMotionChange);
        } else if (typeof mql.removeListener === 'function') {
          mql.removeListener(onMotionChange);
        }
      }
    };
  }, [config, previewMode]);

  return (
    <div className="flex flex-col items-center">
      <canvas
        ref={ref}
        width={256}
        height={288}
        className="pixel-art h-36 w-32"
        style={{ imageRendering: 'pixelated' }}
      />
      <div className="mt-0.5 grid grid-cols-3 gap-0.5 border-2 border-[var(--px-ink)] bg-[#fffaf0]/95 p-0.5 [[data-px-fullscreen=true]_&]:mt-1">
        {CHAR_PREVIEW_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setPreviewMode(tab.id)}
            className={`inline-flex min-h-[24px] items-center justify-center gap-1 px-1.5 py-1 text-[10px] font-black leading-none transition-colors [@media(max-height:480px)]:min-h-[20px] [@media(max-height:480px)]:gap-0.5 [@media(max-height:480px)]:px-1 [@media(max-height:480px)]:py-0.5 ${
              previewMode === tab.id
                ? 'bg-[#fde08d] text-[#3d2210]'
                : 'text-[#754822] hover:bg-[#f7ebd2]'
            }`}
          >
            <PixelUiIcon name={tab.icon} size={11} />
            <span>{tab.label}</span>
          </button>
        ))}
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
    const el = ref.current;
    if (el && (el.width === 0 || el.height === 0)) {
      el.width = 256;
      el.height = 256;
    }
    return () => {
      if (el) {
        el.width = 0;
        el.height = 0;
      }
    };
  }, []);

  useEffect(() => {
    let raf = 0;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;
    let inViewport = true;
    const canvasEl = ref.current;
    const ownDialog = canvasEl?.closest<HTMLElement>('[role="dialog"], .px-modal') ?? null;
    let occluded = isElementOccludedByBlockingDialog(ownDialog);

    const drawFrame = (t: number): boolean => {
      const el = ref.current;
      if (!el) return true;
      const ctx = el.getContext('2d');
      if (!ctx) return true;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, el.width, el.height);

      const petSpriteId = resolvePetNb3SpriteId(config);
      ctx.save();
      try {
        ctx.scale(4, 4);
        ctx.imageSmoothingEnabled = false;

        const reducedMotion = isPixelcoreReducedMotion();
        const isMoving = previewMode === 'walk';
        const petFallbackId = `pet_${config.species}`;
      const petOpts = {
        facing: 'right' as const,
        moving: isMoving,
        timeMs: t,
        deterministicStatic: reducedMotion,
        scale: 1.36,
        drawShadow: true,
        shadowHalfW: 12,
        entityKey: `studio_pet_${config.species}_${previewMode}`,
        petConfig: config,
      };
      const drewNb3 =
        drawNb3Sprite(ctx, petSpriteId, 32, 56, petOpts) ||
        (petSpriteId !== petFallbackId && drawNb3Sprite(ctx, petFallbackId, 32, 56, petOpts));

      if (!drewNb3) {
        const phase = isMoving ? Math.floor(t / 200) % 4 : 0;
        const sprite = getPetSpriteCanvas(config, isMoving ? 'walking' : 'idle', phase);
        ctx.fillStyle = 'rgba(24, 14, 8, 0.24)';
        ctx.fillRect(16, 52, 32, 4);
        if (sprite.width > 0 && sprite.height > 0) {
          ctx.drawImage(sprite, 0, 0, HIRES_PET_W, HIRES_PET_H, 8, 16, 48, 36);
        }
      }
      } finally {
        ctx.restore();
      }
      return isNb3SpriteReady(petSpriteId);
    };

    const stopLoop = () => {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      if (retryTimer !== null) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
    };

    const render = (t: number) => {
      raf = 0;
      if (stopped || !inViewport || occluded || (typeof document !== 'undefined' && document.hidden)) return;
      drawFrame(t);
      if (!isPixelcoreReducedMotion()) {
        raf = requestAnimationFrame(render);
      }
    };

    const startOrDrawStatic = () => {
      stopLoop();
      if (stopped || !inViewport || occluded || (typeof document !== 'undefined' && document.hidden)) return;
      if (isPixelcoreReducedMotion()) {
        if (!drawFrame(0)) {
          let attempt = 0;
          const retryStatic = () => {
            retryTimer = null;
            if (stopped || !inViewport || occluded || (typeof document !== 'undefined' && document.hidden)) return;
            if (!isPixelcoreReducedMotion()) {
              raf = requestAnimationFrame(render);
              return;
            }
            if (drawFrame(0)) return;
            attempt += 1;
            if (attempt <= 12) {
              const delayMs = Math.min(4000, Math.round(120 * Math.pow(1.5, attempt - 1)));
              retryTimer = setTimeout(retryStatic, delayMs);
            }
          };
          retryTimer = setTimeout(retryStatic, 120);
        }
        return;
      }
      raf = requestAnimationFrame(render);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startOrDrawStatic();
      }
    };

    let io: IntersectionObserver | null = null;
    if (canvasEl && typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          const nextVisible = Boolean(entry?.isIntersecting);
          if (nextVisible === inViewport) return;
          inViewport = nextVisible;
          if (!inViewport) {
            stopLoop();
          } else {
            startOrDrawStatic();
          }
        },
        { threshold: 0 }
      );
      io.observe(canvasEl);
    }

    const unsubDialogs = subscribeVisibleDialogs(() => {
      if (stopped) return;
      const nextOccluded = isElementOccludedByBlockingDialog(
        ownDialog ?? canvasEl?.closest<HTMLElement>('[role="dialog"], .px-modal') ?? null
      );
      if (nextOccluded === occluded) return;
      occluded = nextOccluded;
      if (occluded) {
        stopLoop();
      } else {
        startOrDrawStatic();
      }
    });

    startOrDrawStatic();
    document.addEventListener('visibilitychange', onVisibilityChange);

    let mql: MediaQueryList | null = null;
    const onMotionChange = () => {
      startOrDrawStatic();
    };
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      mql = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', onMotionChange);
      } else if (typeof mql.addListener === 'function') {
        mql.addListener(onMotionChange);
      }
    }

    return () => {
      stopped = true;
      stopLoop();
      unsubDialogs();
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (mql) {
        if (typeof mql.removeEventListener === 'function') {
          mql.removeEventListener('change', onMotionChange);
        } else if (typeof mql.removeListener === 'function') {
          mql.removeListener(onMotionChange);
        }
      }
    };
  }, [config, previewMode]);

  return (
    <div className="flex flex-col items-center">
      <canvas
        ref={ref}
        width={256}
        height={256}
        className="pixel-art h-40 w-40"
        style={{ imageRendering: 'pixelated' }}
      />
      <div className="mt-1 [@media(max-height:480px)]:mt-0.5 inline-flex items-center gap-1 rounded-[2px] border-2 border-[var(--px-ink)] bg-[#fffaf0]/95 p-0.5">
        <button
          type="button"
          onClick={() => setPreviewMode('idle')}
          className={`inline-flex min-h-[24px] items-center gap-1 rounded-[1px] px-2 py-0.5 [@media(max-height:480px)]:px-1.5 text-[10px] [@media(max-height:480px)]:text-[10px] font-black transition-colors ${
            previewMode === 'idle'
              ? 'bg-[#fde08d] text-[#3d2210]'
              : 'text-[#754822] hover:bg-[#f7ebd2]'
          }`}
        >
          <PixelUiIcon name="paw" size={11} />
          <span>乖巧待机</span>
        </button>
        <button
          type="button"
          onClick={() => setPreviewMode('walk')}
          className={`inline-flex min-h-[24px] items-center gap-1 rounded-[1px] px-2 py-0.5 [@media(max-height:480px)]:px-1.5 text-[10px] [@media(max-height:480px)]:text-[10px] font-black transition-colors ${
            previewMode === 'walk'
              ? 'bg-[#fde08d] text-[#3d2210]'
              : 'text-[#754822] hover:bg-[#f7ebd2]'
          }`}
        >
          <PixelUiIcon name="sparkle" size={11} />
          <span>撒欢小跑</span>
        </button>
      </div>
    </div>
  );
}
