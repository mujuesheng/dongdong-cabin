import { useEffect, useMemo, useRef, useState } from 'react';
import {
  loadOrCreateCharacter,
  loadOrCreatePet,
} from '../lib/character';
import {
  drawWorldCharacter as drawWorldCharSprite,
  drawWorldPet as drawWorldPetSprite,
} from '../lib/pixelRenderer';
import { EDITION } from '../lib/editionConfig';

export interface PixelLoadingOverlayProps {
  label?: string;
  tone?: 'cabin' | 'dungeon';
  fullscreen?: boolean;
}

const TOWN_TIPS = [
  '小提示：走进樱花温泉水面会自动换上泳装，上岸后自动恢复穿搭',
  '小提示：按 1-7 或右下角「动作」按钮可播放角色真 8 帧趣味动作',
  '小提示：按 Ctrl+K 可随时呼出星穹快捷传送面板，一键前往全镇地标',
  '小提示：给小镇亲友赠送暖茶、拉面或蛋糕可提升羁绊并解锁纪念手札',
  '小提示：精英房肃清后会并排掉落武器箱 + 金币箱双宝箱',
  '小提示：在拍立得相馆可以选择「摆拍」并拉上最多 2 位亲友一起合影',
  '小提示：宝箱房必出武器箱，稀有度会随关卡层数不断提升',
];

const DUNGEON_TIPS = [
  '地牢贴士：普通战斗房清光全部敌人后会刷出金币宝箱',
  '地牢贴士：精英房肃清必定同时掉落武器箱与金币箱',
  '地牢贴士：金武器箱 60% 出金武、30% 出紫武、10% 出蓝武',
  '地牢贴士：按住向下键 + 跳跃键可以快速穿过单向木台下坠',
  '地牢贴士：在众神殿堂阵亡后重试，会锁定同一首领与初装方便练招',
  '地牢贴士：触控攻击键的像素图标会随当前手持武器形态实时变化',
];

/**
 * Handcrafted 16-bit Pixel Loading Screen (Zero AI glassmorphism / zero neon gradients!).
 * Features live 8-frame running character + companion pet on a scrolling pixel road,
 * 8-cell stepped honey-gold progress bar, and contextual world/dungeon tips.
 */
export function PixelLoadingOverlay({
  label = `正在进入${EDITION.appTitle}...`,
  tone = 'cabin',
  fullscreen = true,
}: PixelLoadingOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [stepIndex, setStepIndex] = useState(() => (reducedMotion ? 5 : 0));
  const [showSlowReload, setShowSlowReload] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setShowSlowReload(true);
    }, 12_000);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    setReducedMotion(mq.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  const isDungeon = tone === 'dungeon' || /地牢|首领|神居|肉鸽/.test(label);

  const tip = useMemo(() => {
    const pool = isDungeon ? DUNGEON_TIPS : TOWN_TIPS;
    return pool[Math.floor(Math.random() * pool.length)];
  }, [isDungeon]);

  // Stepped 8-block pixel progress tick (static bar when reduced-motion is enabled)
  useEffect(() => {
    if (reducedMotion) {
      setStepIndex(5);
      return;
    }
    const id = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setStepIndex((prev) => (prev + 1) % 9);
    }, 180);
    return () => window.clearInterval(id);
  }, [reducedMotion]);

  // Live 60fps crisp pixel runner strip (single static frame under reduced motion; paused when hidden)
  useEffect(() => {
    const character = loadOrCreateCharacter();
    const pet = loadOrCreatePet();
    let raf = 0;

    const drawFrame = (now: number, animated: boolean) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      if (canvas.width <= 0 || canvas.height <= 0) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.imageSmoothingEnabled = false;
      const w = 136;
      const h = 56;

      // Sky / Cavern strip backdrop
      ctx.fillStyle = isDungeon ? '#181524' : '#7dd3fc';
      ctx.fillRect(0, 0, w, h);

      if (isDungeon) {
        // Subtle stone brick stripes + glowing embers
        ctx.fillStyle = '#231e33';
        const brickShift = animated ? Math.floor((now * 0.04) % 16) : 0;
        for (let x = -16; x < w + 16; x += 16) {
          ctx.fillRect(x - brickShift, 8, 14, 7);
          ctx.fillRect(x - brickShift + 8, 18, 14, 7);
        }
        ctx.fillStyle = '#f59e0b';
        for (let i = 0; i < 4; i++) {
          const ex = Math.floor(w - ((animated ? now * 0.05 : 0) + i * 38) % (w + 10));
          const ey = 10 + ((i * 9) % 18);
          ctx.fillRect(ex, ey, 2, 2);
        }
      } else {
        // Drifting pixel clouds & grassy horizon
        ctx.fillStyle = '#e0f2fe';
        const cloudShift = animated ? Math.floor((now * 0.018) % (w + 30)) : 48;
        ctx.fillRect(w - cloudShift, 8, 22, 6);
        ctx.fillRect(w - cloudShift + 4, 5, 14, 3);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(0, 34, w, 10);
      }

      // Scrolling pixel ground path
      ctx.fillStyle = isDungeon ? '#38304d' : '#c99352';
      ctx.fillRect(0, 42, w, 14);
      ctx.fillStyle = isDungeon ? '#241f30' : '#9c6228';
      const tileShift = animated ? Math.floor((now * 0.085) % 12) : 0;
      for (let x = -12; x < w + 12; x += 12) {
        ctx.fillRect(x - tileShift, 44, 6, 3);
        ctx.fillRect(x - tileShift + 5, 49, 5, 2);
      }

      if (animated) {
        // Crisp dust puffs trailing behind running paws
        const dustPhase = Math.floor((now / 120) % 4);
        ctx.fillStyle = isDungeon ? '#9486b3' : '#fef3c7';
        ctx.fillRect(36 - dustPhase * 4, 41 - (dustPhase % 2), 3, 2);
        ctx.fillRect(72 - dustPhase * 4, 41 - ((dustPhase + 1) % 2), 3, 2);
      }

      // Companion pet & protagonist
      drawWorldPetSprite(ctx, 44, 43, pet, 'right', animated ? 'walking' : 'idle', animated ? now : 0);
      drawWorldCharSprite(ctx, 84, 43, character, 'right', animated, animated ? now : 0, false);
    };

    if (reducedMotion) {
      drawFrame(0, false);
      return;
    }

    const draw = (now: number) => {
      if (typeof document !== 'undefined' && document.hidden) {
        raf = 0;
        return;
      }
      drawFrame(now, true);
      raf = window.requestAnimationFrame(draw);
    };

    const handleVisibilityChange = () => {
      if (typeof document === 'undefined') return;
      if (document.hidden) {
        if (raf) {
          window.cancelAnimationFrame(raf);
          raf = 0;
        }
      } else if (!raf) {
        raf = window.requestAnimationFrame(draw);
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    if (typeof document === 'undefined' || !document.hidden) {
      raf = window.requestAnimationFrame(draw);
    } else {
      drawFrame(0, false);
    }

    return () => {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      if (raf) {
        window.cancelAnimationFrame(raf);
        raf = 0;
      }
    };
  }, [isDungeon, reducedMotion]);

  const card = (
    <div
      data-px-theme={isDungeon ? 'dungeon' : 'cabin'}
      className={
        isDungeon
          ? 'px-hud-bar flex max-h-full w-full max-w-[330px] flex-col items-center gap-2.5 overflow-y-auto !p-4 text-center'
          : 'stardew-wood flex max-h-full w-full max-w-[330px] flex-col items-center gap-2.5 overflow-y-auto p-4 text-center'
      }
    >
      <div className="flex w-full items-center justify-between text-[10px] font-black opacity-85">
        <span className="px-plate !py-0.5">{EDITION.appTitle}</span>
        <span>LOADING</span>
      </div>

      {/* Live 8-frame pixel runner viewport */}
      <div className="w-full max-w-[272px] overflow-hidden border-2 border-[#2a170b] bg-[#1b1512]">
        <canvas
          ref={canvasRef}
          width={272}
          height={112}
          aria-hidden="true"
          className="pixel-art block aspect-[272/112] h-auto w-full max-w-[272px]"
        />
      </div>

      <div className="text-xs font-black tracking-wide">{label}</div>

      {/* 8-cell Stepped Pixel Progress Bar */}
      <div className="flex items-center gap-1 border-2 border-[#2a170b] bg-[#26160c] p-1">
        {Array.from({ length: 8 }).map((_, i) => {
          const lit = i < stepIndex || stepIndex === 8;
          return (
            <span
              key={i}
              className={`h-2.5 w-6 border border-[#2a170b] ${
                lit
                  ? isDungeon
                    ? 'bg-[#c084fc]'
                    : 'bg-[#facc15]'
                  : 'bg-[#3e2618]'
              }`}
            />
          );
        })}
      </div>

      <p className="text-balance text-[10px] leading-snug font-bold opacity-80">{tip}</p>

      {showSlowReload && (
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="px-btn mt-0.5 px-2.5 py-1 text-[10px] font-bold"
        >
          加载较慢 · 点击刷新重试
        </button>
      )}
    </div>
  );

  if (!fullscreen) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="mx-auto flex min-h-[50dvh] max-w-6xl items-center justify-center px-4 py-16"
      >
        {card}
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-busy="true"
      aria-label={label}
      className="safe-modal-pad fixed inset-0 z-[92] flex items-center justify-center bg-[#120c08]/88"
    >
      {card}
    </div>
  );
}
