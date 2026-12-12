import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Compass,
  Gamepad2,
  Map as MapIcon,
  Moon,
  Music,
  Sparkles,
  Sun,
  Sunset,
  TrainFront,
  VolumeX,
  X,
} from 'lucide-react';
import type { CharacterConfig, PetConfig } from '../lib/character';
import type { SkyMode } from './PixelCabinExterior';
import {
  computeWalkPath,
  findNearestWalkable,
  isPositionWalkable,
  moveWithCollision,
  type WalkPoint,
} from '../lib/collision';
import {
  AURORA_BELL_BLESSINGS,
  AURORA_COCOA_MENU,
  AURORA_COLLISION,
  AURORA_H,
  AURORA_HOTSPOTS,
  AURORA_NPCS,
  AURORA_W,
  drawAuroraCocoaStool,
  drawAuroraLakesideBench,
  drawAuroraSnowman,
  drawNPC_PenguinCoach,
  drawNPC_PolarRanger,
  renderAuroraForegroundParticles,
  renderAuroraTownScene,
  type AuroraCocoaTreat,
  type AuroraHotspotDef,
  type AuroraNpcProfile,
} from '../lib/auroraTownScene';
import {
  claimDailyActivityReward,
  getTownHoneyCoins,
  type DailyCozyActivityId,
} from '../lib/townEconomy';
import {
  drawInteractiveWorldCharacter,
  WorldInteractionVfxManager,
  type WorldPlayerActionState,
} from '../lib/worldInteractions';
import { drawWorldPet } from '../lib/pixelRenderer';
import { drawPetSpeechBubble } from '../lib/petEmotes';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';
import { soundEngine } from '../lib/sound';
import { worldBgmEngine, type WorldBgmStatus } from '../lib/worldBgm';
import { isSnowstormManorCleared } from '../lib/snowstormManorScript';

export interface PixelAuroraTownProps {
  character: CharacterConfig;
  pet: PetConfig;
  skyMode: SkyMode;
  onCycleSky: () => void;
  onOpenMap: () => void;
  onReturnStation: () => void;
  onOpenSnowstormManor: () => void;
  onOpenArcade?: () => void;
  onOpenPhoto?: () => void;
}

type ActiveAuroraPanel =
  | null
  | 'cocoa_menu'
  | 'manor_entrance'
  | 'station_confirm'
  | 'npc_penguin'
  | 'npc_ranger';

const PET_AURORA_LINES = [
  '哇～天上的翡翠紫极光在跳舞呢！✨',
  '霜糖煮的热可可好香，棉花糖软乎乎的☕',
  '圆滚滚在星光冰湖上转圈圈好厉害！🐧',
  '冰岩大叔的黄铜提灯好暖和呀🐻‍❄️',
  '雪花落在鼻尖上冰冰凉凉的❄️',
  '红围巾小雪人的围巾被风吹起来啦⛄',
];

function measureCompactTagWidth(text: string, fontSize: number): number {
  let units = 0;
  for (const ch of text) {
    units += /[\u0020-\u007e]/.test(ch) ? fontSize * 0.56 : fontSize * 1.04;
  }
  return Math.max(38, Math.ceil(units + 10));
}

export function PixelAuroraTown({
  character,
  pet,
  skyMode,
  onCycleSky,
  onOpenMap,
  onReturnStation,
  onOpenSnowstormManor,
  onOpenArcade,
  onOpenPhoto,
}: PixelAuroraTownProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageScrollRef = useRef<HTMLDivElement | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);

  // Core UI & HUD state
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [manorCleared, setManorCleared] = useState<boolean>(() => isSnowstormManorCleared());
  const [bgmStatus, setBgmStatus] = useState<WorldBgmStatus>(() => worldBgmEngine.getStatus());
  const [showAllTags, setShowAllTags] = useState(true);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [nearbyId, setNearbyId] = useState<string | null>(null);
  const [activePanel, setActivePanel] = useState<ActiveAuroraPanel>(null);
  const [selectedCocoa, setSelectedCocoa] = useState<AuroraCocoaTreat | null>(null);
  const [npcQuoteIdx, setNpcQuoteIdx] = useState(0);
  const [playerAction, setPlayerAction] = useState<WorldPlayerActionState | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Mutable animation refs for silky 60fps loop
  const avatarRef = useRef({ x: 112, y: 292, facing: 'right' as 'left' | 'right', moving: false });
  const petRef = useRef({
    x: 84,
    y: 298,
    facing: 'right' as 'left' | 'right',
    state: 'idle' as 'idle' | 'walking' | 'sleeping' | 'happy',
  });
  const pathQueueRef = useRef<WalkPoint[]>([]);
  const pendingHotspotRef = useRef<AuroraHotspotDef | null>(null);
  const pendingNpcRef = useRef<'ranger' | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const petBubbleRef = useRef<{ text: string; until: number } | null>(null);
  const playerActionRef = useRef<WorldPlayerActionState | null>(null);
  const preActionSafePosRef = useRef<{ x: number; y: number } | null>(null);
  const bellRingAtRef = useRef<number | null>(null);
  const vfxRef = useRef<WorldInteractionVfxManager>(new WorldInteractionVfxManager());
  const toastTimerRef = useRef<number | null>(null);

  const hoveredIdRef = useRef<string | null>(null);
  const activePanelRef = useRef<ActiveAuroraPanel>(null);
  const skyModeRef = useRef<SkyMode>(skyMode);
  const characterRef = useRef<CharacterConfig>(character);
  const petConfigRef = useRef<PetConfig>(pet);
  const manorClearedRef = useRef<boolean>(manorCleared);

  hoveredIdRef.current = hoveredId;
  activePanelRef.current = activePanel;
  skyModeRef.current = skyMode;
  characterRef.current = character;
  petConfigRef.current = pet;
  manorClearedRef.current = manorCleared;

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  /** Anti-Stuck Safe Exit: always restore player to verified walkable snow ground on stand-up! */
  const clearPlayerAction = useCallback(() => {
    if (playerActionRef.current !== null) {
      playerActionRef.current = null;
      setPlayerAction(null);
    }
    const av = avatarRef.current;
    const saved = preActionSafePosRef.current;
    if (saved && isPositionWalkable(saved.x, saved.y, AURORA_COLLISION)) {
      av.x = saved.x;
      av.y = saved.y;
    } else if (!isPositionWalkable(av.x, av.y, AURORA_COLLISION)) {
      const safe = findNearestWalkable(av.x, av.y, AURORA_COLLISION, 120);
      if (safe) {
        av.x = safe.x;
        av.y = safe.y;
      } else {
        av.x = 112;
        av.y = 292;
      }
    }
    preActionSafePosRef.current = null;
  }, []);

  /** Save verified walkable pre-action position before entering any sit/sip/action pose! */
  const startPlayerAction = useCallback((next: WorldPlayerActionState) => {
    const av = avatarRef.current;
    if (!playerActionRef.current && isPositionWalkable(av.x, av.y, AURORA_COLLISION)) {
      preActionSafePosRef.current = { x: av.x, y: av.y };
    } else if (!preActionSafePosRef.current) {
      const safe = findNearestWalkable(next.x, next.y, AURORA_COLLISION, 120);
      if (safe) {
        preActionSafePosRef.current = safe;
      } else {
        preActionSafePosRef.current = { x: 112, y: 292 };
      }
    }
    playerActionRef.current = next;
    setPlayerAction(next);
  }, []);

  const clearPlayerActionRef = useRef(clearPlayerAction);
  clearPlayerActionRef.current = clearPlayerAction;

  // Subscribe to BGM status, unified Honey Coin updates & Snowstorm Manor purification state
  useEffect(() => {
    const unsubBgm = worldBgmEngine.subscribe((st) => setBgmStatus(st));
    const syncProgress = () => {
      setCoins(getTownHoneyCoins());
      setManorCleared(isSnowstormManorCleared());
    };
    const onVisibility = () => {
      if (!document.hidden) syncProgress();
    };
    syncProgress();
    window.addEventListener('dongdong:coins-changed', syncProgress);
    window.addEventListener('dongdong:snowstorm-manor-changed', syncProgress);
    window.addEventListener('storage', syncProgress);
    window.addEventListener('focus', syncProgress);
    document.addEventListener('visibilitychange', onVisibility);
    const interval = window.setInterval(syncProgress, 2000);
    return () => {
      unsubBgm();
      window.removeEventListener('dongdong:coins-changed', syncProgress);
      window.removeEventListener('dongdong:snowstorm-manor-changed', syncProgress);
      window.removeEventListener('storage', syncProgress);
      window.removeEventListener('focus', syncProgress);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(interval);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Center panoramic viewport gently on portrait phones
  useEffect(() => {
    const el = stageScrollRef.current;
    if (!el) return;
    const raf = window.requestAnimationFrame(() => {
      if (el.scrollWidth > el.clientWidth) {
        el.scrollLeft = Math.round((el.scrollWidth - el.clientWidth) * 0.3);
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  // Execute hotspot interaction with authentic physical poses & rewards
  const activateHotspot = useCallback(
    (spot: AuroraHotspotDef) => {
      const now = performance.now();

      if (spot.id === 'auroraStation') {
        soundEngine.playClick();
        setActivePanel('station_confirm');
        return;
      }

      if (spot.id === 'cocoaStall') {
        // ☕ 霜糖热可可木屋: sit on wooden snow-stool, sip warm cocoa + daily +10🍯!
        const reward = claimDailyActivityReward('aurora_cocoa' as DailyCozyActivityId, 10, 2);
        setCoins(reward.coinsTotal);

        startPlayerAction({
          kind: 'sip_tea',
          x: 216,
          y: 268,
          facing: 'left',
          startedAt: now,
          cupColor: '#7c2d12',
          label: '☕ 霜糖热可可木屋暖手中',
          secondaryLabel: '🦊 和霜糖聊聊',
          propId: 'cocoaStall',
        });

        if (reward.granted) {
          soundEngine.playSecretUnlock();
          vfxRef.current.spawnFeedbackPill(216, 224, `☕ 热可可超暖胃！+${reward.coinsEarned}🍯`, '#fde047');
          koiRef.current?.burst(0.34, 0.72, '#fb7185', { count: 22, withPaw: true });
          showToast(
            `🦊 霜糖端来热腾腾的棉花糖可可！获得 +${reward.coinsEarned}🍯（今日补贴 ${reward.usedToday}/${reward.dailyLimit}）`
          );
        } else {
          soundEngine.playHeal();
          vfxRef.current.spawnFeedbackPill(216, 224, '☕ 霜糖特调热可可，暖呼呼的～', '#fed7aa');
          koiRef.current?.burst(0.34, 0.72, '#fed7aa', { count: 14 });
          showToast('🦊 霜糖：“再来一杯热可可暖暖手吧～（今日暖心蜜罐币补贴已领完）”');
        }
        return;
      }

      if (spot.id === 'iceBench') {
        // 🪑 冰湖畔极光长椅: sit facing the aurora & frozen lake + secondary ❄️ 堆小雪人!
        soundEngine.playClick();
        startPlayerAction({
          kind: 'sit',
          x: 318,
          y: 294,
          facing: 'right',
          startedAt: now,
          label: '🪑 冰湖畔赏极光',
          secondaryLabel: '❄️ 堆小雪人',
          propId: 'iceBench',
        });
        vfxRef.current.spawnFeedbackPill(318, 254, '🌌 静坐冰湖畔，仰望翡翠极光～', '#67e8f9');
        return;
      }

      if (spot.id === 'frozenLake') {
        // ⛸️ 星光冰湖 · 企鹅滑冰教练「圆滚滚」
        soundEngine.playClick();
        vfxRef.current.spawnSparkBurst(356, 246, '#2dd4bf', 14, '🐧 圆滚滚：哔——冰面状态超棒！');
        koiRef.current?.burst(0.55, 0.68, '#2dd4bf', { count: 18 });
        setNpcQuoteIdx((n) => (n + 1) % AURORA_NPCS.penguin_coach.quotes.length);
        setActivePanel('npc_penguin');
        return;
      }

      if (spot.id === 'auroraBell') {
        // 🔔 雪松祈愿钟楼: ring the brass bell + golden acoustic waves + snow puffs falling from eaves!
        soundEngine.playSecretUnlock();
        bellRingAtRef.current = now;
        startPlayerAction({
          kind: 'bell_ring',
          x: 454,
          y: 274,
          facing: 'right',
          startedAt: now,
          durationMs: 920,
          label: '🔔 敲响雪松祈愿铜钟',
          propId: 'auroraBell',
        });
        vfxRef.current.spawnBellWave(454, 166, '🔔 铛——雪松祈愿钟声回荡极光山谷！');
        vfxRef.current.spawnSparkBurst(454, 152, '#e0f2fe', 16);
        koiRef.current?.burst(0.71, 0.45, '#fde047', { count: 22 });
        const blessing =
          AURORA_BELL_BLESSINGS[Math.floor(Math.random() * AURORA_BELL_BLESSINGS.length)];
        showToast(`🔔 ${blessing}`);
        return;
      }

      if (spot.id === 'snowman') {
        // ⛄ 围巾雪人: pet_cuddle + heart & snow sparkle burst!
        soundEngine.playHeal();
        startPlayerAction({
          kind: 'pet_cuddle',
          x: 254,
          y: 314,
          facing: 'right',
          startedAt: now,
          durationMs: 880,
          label: '⛄ 轻拍红围巾小雪人',
          propId: 'snowman',
        });
        vfxRef.current.spawnHeartBurst(254, 286, 8, '⛄ 红围巾随风扬起，雪人超开心！');
        vfxRef.current.spawnSparkBurst(254, 282, '#e0f2fe', 14);
        koiRef.current?.burst(0.4, 0.8, '#f472b6', { count: 18, withPaw: true });
        showToast('⛄ 你轻轻拂去小雪人帽檐的新雪，它的红围巾欢快地飘了起来！');
        return;
      }

      if (spot.id === 'snowstormManor') {
        // 🏰 暴风雪山庄古堡大门 / ✨ 雪松暖庄（已净化）
        soundEngine.playClick();
        const clearedNow = isSnowstormManorCleared();
        setManorCleared(clearedNow);
        vfxRef.current.spawnSparkBurst(
          568,
          224,
          clearedNow ? '#fde047' : '#c084fc',
          12,
          clearedNow ? '✨ 雪松暖庄的壁炉暖灯正迎接你…' : '❄️ 雪松古堡大门缓缓浮现…'
        );
        setActivePanel('manor_entrance');
      }
    },
    [showToast, startPlayerAction]
  );

  // Secondary button handler on bottom-center physical action pill
  const handleSecondaryAction = useCallback(() => {
    const act = playerActionRef.current;
    if (!act) return;
    if (act.propId === 'cocoaStall') {
      soundEngine.playClick();
      setSelectedCocoa(AURORA_COCOA_MENU[0]);
      setActivePanel('cocoa_menu');
    } else if (act.propId === 'iceBench') {
      soundEngine.playSecretUnlock();
      vfxRef.current.spawnSparkBurst(336, 294, '#e0f2fe', 18, '⛄ 堆出了一只迷你极光小雪人！✨');
      vfxRef.current.spawnHeartBurst(324, 284, 6);
      koiRef.current?.burst(0.52, 0.8, '#67e8f9', { count: 24, withPaw: true });
      showToast('❄️ 你顺手在湖畔长椅边堆了一只圆滚滚的迷你小雪人，还给它戴上了松果帽！');
    }
  }, [showToast]);

  const activateHotspotRef = useRef(activateHotspot);
  activateHotspotRef.current = activateHotspot;

  const openRangerDialog = useCallback(() => {
    soundEngine.playClick();
    setNpcQuoteIdx((n) => (n + 1) % AURORA_NPCS.polar_ranger.quotes.length);
    vfxRef.current.spawnSparkBurst(492, 240, '#fde047', 10, '🐻‍❄️ 冰岩：雪夜路滑，提灯照亮！');
    setActivePanel('npc_ranger');
  }, []);

  const openRangerDialogRef = useRef(openRangerDialog);
  openRangerDialogRef.current = openRangerDialog;

  const handleHotspotClick = (spot: AuroraHotspotDef, immediate = false) => {
    const av = avatarRef.current;
    const dist = Math.hypot(av.x - spot.walkX, av.y - spot.walkY);
    if (immediate || dist < 56) {
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
      pendingNpcRef.current = null;
      activateHotspot(spot);
      return;
    }
    clearPlayerAction();
    const path = computeWalkPath(av.x, av.y, spot.walkX, spot.walkY, AURORA_COLLISION, 8);
    pathQueueRef.current = path.length > 0 ? path : [{ x: spot.walkX, y: spot.walkY }];
    pendingHotspotRef.current = spot;
    pendingNpcRef.current = null;
    soundEngine.playClick();
  };

  const handleRangerClick = () => {
    const av = avatarRef.current;
    const tx = 482;
    const ty = 278;
    if (Math.hypot(av.x - tx, av.y - ty) < 58) {
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
      pendingNpcRef.current = null;
      openRangerDialog();
      return;
    }
    clearPlayerAction();
    const path = computeWalkPath(av.x, av.y, tx, ty, AURORA_COLLISION, 8);
    pathQueueRef.current = path.length > 0 ? path : [{ x: tx, y: ty }];
    pendingHotspotRef.current = null;
    pendingNpcRef.current = 'ranger';
    soundEngine.playClick();
  };

  // Keyboard movement + E/Enter interact + Escape stand-up/close
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        if (activePanelRef.current) {
          setActivePanel(null);
        } else if (playerActionRef.current) {
          soundEngine.playClick();
          clearPlayerActionRef.current();
        }
        return;
      }

      if (activePanelRef.current) return;

      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
        clearPlayerActionRef.current();
        keysRef.current.add(k);
        pathQueueRef.current = [];
        pendingHotspotRef.current = null;
        pendingNpcRef.current = null;
      } else if (k === 'e' || k === 'enter') {
        const av = avatarRef.current;
        let closest: AuroraHotspotDef | null = null;
        let best = 66;
        for (const sp of AURORA_HOTSPOTS) {
          const d = Math.hypot(av.x - sp.walkX, av.y - sp.walkY);
          if (d < best) {
            best = d;
            closest = sp;
          }
        }
        if (closest) {
          e.preventDefault();
          activateHotspotRef.current(closest);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Main 60fps Aurora Pine Town canvas loop (1280x720 native HiDPI pixel art)
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let nearCheckAccum = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const av = avatarRef.current;
      const pt = petRef.current;

      // Expire timed physical actions (bell_ring, pet_cuddle) with safe-exit verification!
      const curAction = playerActionRef.current;
      if (curAction?.durationMs !== undefined && now - curAction.startedAt >= curAction.durationMs) {
        clearPlayerActionRef.current();
      }
      const activeAction = playerActionRef.current;

      // Update player position
      if (activeAction) {
        av.x = activeAction.x;
        av.y = activeAction.y;
        av.facing = activeAction.facing;
        av.moving = false;
      } else if (!activePanelRef.current) {
        let vx = 0;
        let vy = 0;
        const keys = keysRef.current;
        if (keys.has('a') || keys.has('arrowleft')) vx -= 1;
        if (keys.has('d') || keys.has('arrowright')) vx += 1;
        if (keys.has('w') || keys.has('arrowup')) vy -= 1;
        if (keys.has('s') || keys.has('arrowdown')) vy += 1;

        if (vx !== 0 || vy !== 0) {
          const len = Math.hypot(vx, vy) || 1;
          const speed = 116 * dt;
          const moved = moveWithCollision(
            av.x,
            av.y,
            (vx / len) * speed,
            (vy / len) * speed,
            AURORA_COLLISION
          );
          av.x = moved.x;
          av.y = moved.y;
          av.moving = moved.moved;
          if (vx < 0) av.facing = 'left';
          if (vx > 0) av.facing = 'right';
        } else if (pathQueueRef.current.length > 0) {
          const wp = pathQueueRef.current[0];
          const dx = wp.x - av.x;
          const dy = wp.y - av.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 4) {
            av.x = wp.x;
            av.y = wp.y;
            pathQueueRef.current.shift();
            av.moving = pathQueueRef.current.length > 0;
            if (pathQueueRef.current.length === 0) {
              if (pendingHotspotRef.current) {
                const spot = pendingHotspotRef.current;
                pendingHotspotRef.current = null;
                activateHotspotRef.current(spot);
              } else if (pendingNpcRef.current === 'ranger') {
                pendingNpcRef.current = null;
                openRangerDialogRef.current();
              }
            }
          } else {
            const speed = Math.min(dist, 128 * dt);
            const moved = moveWithCollision(
              av.x,
              av.y,
              (dx / dist) * speed,
              (dy / dist) * speed,
              AURORA_COLLISION
            );
            av.x = moved.x;
            av.y = moved.y;
            av.moving = moved.moved;
            if (dx < -0.5) av.facing = 'left';
            if (dx > 0.5) av.facing = 'right';
            if (!moved.moved) {
              const finalGoal = pathQueueRef.current[pathQueueRef.current.length - 1];
              const reroute = finalGoal
                ? computeWalkPath(av.x, av.y, finalGoal.x, finalGoal.y, AURORA_COLLISION, 8)
                : [];
              if (reroute.length > 0 && Math.hypot(reroute[0].x - wp.x, reroute[0].y - wp.y) > 2) {
                pathQueueRef.current = reroute;
              } else {
                pathQueueRef.current.shift();
                if (pathQueueRef.current.length === 0) {
                  if (pendingHotspotRef.current) {
                    const spot = pendingHotspotRef.current;
                    pendingHotspotRef.current = null;
                    if (Math.hypot(av.x - spot.walkX, av.y - spot.walkY) < 95) {
                      activateHotspotRef.current(spot);
                    }
                  } else if (pendingNpcRef.current === 'ranger') {
                    pendingNpcRef.current = null;
                    openRangerDialogRef.current();
                  }
                }
              }
            }
          }
        } else {
          av.moving = false;
        }
      } else {
        av.moving = false;
      }

      // Companion pet gentle snowy follow
      const desiredPetX = av.x + (av.facing === 'right' ? -26 : 26);
      const desiredPetY = av.y + 4;
      const pdx = desiredPetX - pt.x;
      const pdy = desiredPetY - pt.y;
      const pdist = Math.hypot(pdx, pdy);
      if (pdist > 10) {
        const pStep = Math.min(pdist, 92 * dt);
        pt.x = Math.max(18, Math.min(AURORA_W - 18, pt.x + (pdx / pdist) * pStep));
        pt.y = Math.max(258, Math.min(AURORA_H - 12, pt.y + (pdy / pdist) * pStep));
        pt.facing = pdx < 0 ? 'left' : 'right';
        pt.state = 'walking';
      } else {
        pt.state = petBubbleRef.current && now < petBubbleRef.current.until ? 'happy' : 'idle';
      }

      // Periodic proximity check for tag highlight
      nearCheckAccum += dt;
      if (nearCheckAccum >= 0.14) {
        nearCheckAccum = 0;
        let near: string | null = null;
        let best = 62;
        for (const sp of AURORA_HOTSPOTS) {
          const d = Math.hypot(av.x - sp.walkX, av.y - sp.walkY);
          if (d < best) {
            best = d;
            near = sp.id;
          }
        }
        setNearbyId((prev) => (prev === near ? prev : near));
      }

      const bubbleText =
        petBubbleRef.current && now < petBubbleRef.current.until ? petBubbleRef.current.text : null;

      vfxRef.current.update(dt, activeAction);

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(2, 0, 0, 2, 0, 0);
          ctx.imageSmoothingEnabled = false;

          const bellRingElapsedSec =
            bellRingAtRef.current !== null ? (now - bellRingAtRef.current) / 1000 : null;

          // 1. Backdrop sky, aurora, peaks, frozen lake, buildings & street lamps
          renderAuroraTownScene(ctx, {
            timeMs: now,
            skyMode: skyModeRef.current,
            hoveredId: hoveredIdRef.current,
            bellRingElapsedSec,
            manorCleared: manorClearedRef.current,
          });

          // 2. Y-sorted foreground props, exclusive outdoor NPCs, companion pet & interactive player!
          const tSec = now / 1000;
          const playerSortY = activeAction ? activeAction.y + 0.5 : av.y;
          const drawables: Array<{ y: number; draw: () => void }> = [
            // Exclusive NPC #3: 企鹅滑冰教练「圆滚滚」 gliding on Starlight Frozen Lake
            {
              y: 252,
              draw: () => drawNPC_PenguinCoach(ctx, 356, 250, tSec),
            },
            // Exclusive NPC #2: 北极熊守望「冰岩」 guarding Alpine Bell Tower with warm brass lantern
            {
              y: 264,
              draw: () => drawNPC_PolarRanger(ctx, 488, 264, tSec, skyModeRef.current),
            },
            // Cocoa timber stall wooden snow-stool
            {
              y: 268,
              draw: () =>
                drawAuroraCocoaStool(
                  ctx,
                  hoveredIdRef.current === 'cocoaStall' || activeAction?.propId === 'cocoaStall'
                ),
            },
            // Starlight Lakeside Wooden Bench
            {
              y: 294,
              draw: () =>
                drawAuroraLakesideBench(
                  ctx,
                  hoveredIdRef.current === 'iceBench' || activeAction?.propId === 'iceBench'
                ),
            },
            // Cute fluttering red-scarf Snowman
            {
              y: 298,
              draw: () =>
                drawAuroraSnowman(
                  ctx,
                  tSec,
                  hoveredIdRef.current === 'snowman' || activeAction?.propId === 'snowman'
                ),
            },
            // Companion Pet
            {
              y: pt.y,
              draw: () => {
                drawWorldPet(ctx, pt.x, pt.y, petConfigRef.current, pt.facing, pt.state, now);
                if (bubbleText) {
                  drawPetSpeechBubble(ctx, pt.x, pt.y - 26, bubbleText, now);
                }
              },
            },
            // Interactive Player Character
            {
              y: playerSortY,
              draw: () => {
                drawInteractiveWorldCharacter(
                  ctx,
                  av.x,
                  av.y,
                  characterRef.current,
                  av.facing,
                  av.moving,
                  now,
                  activeAction
                );
              },
            },
          ];

          drawables.sort((a, b) => a.y - b.y);
          for (const d of drawables) {
            d.draw();
          }

          // 3. Foreground falling snowflakes, glittering frost dust & physical VFX
          renderAuroraForegroundParticles(ctx, now, skyModeRef.current);
          vfxRef.current.render(ctx, tSec);
        }
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Ground click-to-walk + pet patting + automatic stand-up
  const handleGroundClick = (e: React.MouseEvent<SVGRectElement>) => {
    if (activePanel) return;
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * AURORA_W;
    const y = ((e.clientY - rect.top) / rect.height) * AURORA_H;

    // Companion pet pat check
    const pt = petRef.current;
    if (Math.hypot(x - pt.x, y - (pt.y - 10)) < 22) {
      soundEngine.playCatMeow();
      petBubbleRef.current = {
        text: PET_AURORA_LINES[Math.floor(Math.random() * PET_AURORA_LINES.length)],
        until: performance.now() + 3400,
      };
      vfxRef.current.spawnHeartBurst(pt.x, pt.y, 6, '💕 贴贴取暖～');
      koiRef.current?.burst(x / AURORA_W, y / AURORA_H, '#f472b6', { count: 14, withPaw: true });
      return;
    }

    clearPlayerAction();
    const tx = Math.max(20, Math.min(AURORA_W - 20, x));
    const ty = Math.max(258, Math.min(AURORA_H - 12, y));
    pendingHotspotRef.current = null;
    pendingNpcRef.current = null;
    const av = avatarRef.current;
    const path = computeWalkPath(av.x, av.y, tx, ty, AURORA_COLLISION, 8);
    if (path.length > 0) {
      pathQueueRef.current = path;
    }
  };

  const musicOn = !bgmStatus.muted && bgmStatus.playing;
  const skyLabel = skyMode === 'day' ? '晴昼' : skyMode === 'sunset' ? '极光暮' : '极光夜';

  // Hide ALL floating tags while seated/sipping/performing an action so tags NEVER cover the character's face!
  const visibleTags = playerAction
    ? []
    : AURORA_HOTSPOTS.filter((sp) => showAllTags || hoveredId === sp.id || nearbyId === sp.id);

  const activeNpcProfile: AuroraNpcProfile | null =
    activePanel === 'npc_penguin'
      ? AURORA_NPCS.penguin_coach
      : activePanel === 'npc_ranger'
        ? AURORA_NPCS.polar_ranger
        : null;

  return (
    <div className="game-no-select relative h-full w-full overflow-hidden bg-[#071124]">
      {/* ========== SHARED 16:9 STAGE (ZERO-CROP ON TABLETS/DESKTOP/LANDSCAPE, PANNABLE ON PORTRAIT PHONES) ========== */}
      <div
        ref={stageScrollRef}
        className="no-scrollbar touch-pan-x-smooth relative flex h-full w-full items-center overflow-x-auto overflow-y-hidden md:justify-center md:overflow-hidden [@media(orientation:landscape)]:justify-center [@media(orientation:landscape)]:overflow-hidden"
      >
        <div className="relative aspect-video h-full shrink-0 md:h-auto md:w-[min(100vw,calc(100dvh*16/9))] md:border-y md:border-cyan-900/75 md:shadow-[0_0_32px_rgba(0,0,0,0.75)] [@media(orientation:landscape)]:h-auto [@media(orientation:landscape)]:w-[min(100vw,calc(100dvh*16/9))]">
          <canvas
            ref={canvasRef}
            data-webgl2-scene="vivid_outdoor"
            width={AURORA_W * 2}
            height={AURORA_H * 2}
            className="pixel-art block h-full w-full"
            style={{ imageRendering: 'pixelated' }}
          />

          {/* Interactive 640x360 SVG Hitbox & Compact Floating Tag Layer */}
          <svg
            viewBox="0 0 640 360"
            preserveAspectRatio="none"
            className="game-no-select absolute inset-0 h-full w-full"
          >
            {/* Click the Aurora Sky to cycle Day / Sunset / Night */}
            <rect
              x="160"
              y="8"
              width="320"
              height="92"
              fill="transparent"
              className="cursor-pointer"
              onClick={() => {
                soundEngine.playClick();
                onCycleSky();
              }}
            />

            {/* Walkable snow ground & pet pat click target */}
            <rect
              x="0"
              y="248"
              width="640"
              height="112"
              fill="transparent"
              onClick={handleGroundClick}
              className="cursor-pointer"
            />

            {/* 7 Interactive Aurora Pine Town Hotspots */}
            {AURORA_HOTSPOTS.map((sp) => (
              <rect
                key={sp.id}
                x={sp.x}
                y={sp.y}
                width={sp.w}
                height={sp.h}
                rx="4"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredId(sp.id)}
                onMouseLeave={() => setHoveredId((prev) => (prev === sp.id ? null : prev))}
                onClick={(e) => {
                  e.stopPropagation();
                  handleHotspotClick(sp);
                }}
              />
            ))}

            {/* Dedicated Polar Bear Ranger 「冰岩」 direct chat hitbox */}
            <rect
              x="474"
              y="224"
              width="32"
              height="44"
              rx="4"
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoveredId('auroraBell')}
              onMouseLeave={() => setHoveredId((prev) => (prev === 'auroraBell' ? null : prev))}
              onClick={(e) => {
                e.stopPropagation();
                handleRangerClick();
              }}
            />

            {/* Compact Floating Tags (Hidden automatically while seated/sipping/acting!) */}
            {visibleTags.map((sp) => {
              const isNear = nearbyId === sp.id;
              const isHover = hoveredId === sp.id;
              const isFocused = isHover || (!hoveredId && isNear);
              const useDetail = isFocused && !showAllTags;
              const isPurifiedManor = sp.id === 'snowstormManor' && manorCleared;
              const tagEmoji = isPurifiedManor ? '✨' : sp.emoji;
              const tagLabel = isPurifiedManor ? '雪松暖庄（已净化）' : sp.label;
              const tagShort = isPurifiedManor ? '雪松暖庄（已净化）' : sp.shortLabel;
              const tagSub = isPurifiedManor ? '重温《雪松古堡密室录》' : sp.subLabel;
              const tagAccent = isPurifiedManor ? '#fbbf24' : sp.accent;

              const titleText = useDetail ? `${tagEmoji} ${tagLabel}` : `${tagEmoji} ${tagShort}`;
              const hintText = isNear ? '按 E / 点击互动' : tagSub;

              const titleFs = useDetail ? 6.2 : 5.4;
              const hintFs = 4.6;
              const maxCompactW = isPurifiedManor ? 82 : 60;
              const boxW = Math.min(
                useDetail ? 114 : maxCompactW,
                Math.max(
                  measureCompactTagWidth(titleText, titleFs),
                  useDetail ? measureCompactTagWidth(hintText, hintFs) : 0
                )
              );
              const boxH = useDetail ? 17.5 : 11.2;
              const cx = Math.max(boxW / 2 + 5, Math.min(AURORA_W - boxW / 2 - 5, sp.tagX));
              const ty = Math.max(6, Math.min(AURORA_H - boxH - 6, sp.tagY));

              return (
                <g
                  key={`tag-${sp.id}`}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredId(sp.id)}
                  onMouseLeave={() => setHoveredId((prev) => (prev === sp.id ? null : prev))}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleHotspotClick(sp, true);
                  }}
                >
                  <rect
                    x={cx - boxW / 2 + 0.9}
                    y={ty + 1.1}
                    width={boxW}
                    height={boxH}
                    rx="3"
                    fill="#061020"
                    opacity="0.58"
                  />
                  <rect
                    x={cx - boxW / 2}
                    y={ty}
                    width={boxW}
                    height={boxH}
                    rx="3"
                    fill={isPurifiedManor ? '#33200c' : '#0b1d36'}
                    fillOpacity={isFocused ? '0.96' : '0.88'}
                    stroke={isFocused ? tagAccent : isPurifiedManor ? '#fbbf24' : '#34d399'}
                    strokeWidth={isFocused ? '1.05' : '0.68'}
                  />
                  <polygon
                    points={`${cx - 2.3},${ty + boxH} ${cx + 2.3},${ty + boxH} ${cx},${ty + boxH + 2.7}`}
                    fill={isFocused ? tagAccent : isPurifiedManor ? '#fbbf24' : '#34d399'}
                  />
                  <text
                    x={cx}
                    y={ty + (useDetail ? 7.6 : 7.5)}
                    textAnchor="middle"
                    fontSize={titleFs}
                    fontWeight="800"
                    fill={isPurifiedManor ? '#fef3c7' : '#ecfeff'}
                    style={{ userSelect: 'none' }}
                  >
                    {titleText}
                  </text>
                  {useDetail && (
                    <text
                      x={cx}
                      y={ty + 14.3}
                      textAnchor="middle"
                      fontSize={hintFs}
                      fontWeight="700"
                      fill={isNear ? '#6ee7b7' : isPurifiedManor ? '#fde68a' : '#cbd5e1'}
                      style={{ userSelect: 'none' }}
                    >
                      {hintText}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* ========== KOI-DENSITY PARTICLE BURST OVERLAY ========== */}
      <KoiParticleOverlay ref={koiRef} zIndexClass="z-40" />

      {/* ========== COMPACT BOTTOM-CENTER PHYSICAL ACTION PILL ========== */}
      {playerAction && !activePanel && (
        <div className="pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-30 flex max-w-[94vw] -translate-x-1/2 items-center justify-center">
          <div className="stardew-wood pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-2xl px-3 py-1.5 shadow-2xl">
            <span className="text-xs font-black whitespace-nowrap text-[#3d2210]">
              {playerAction.label}
            </span>
            {playerAction.secondaryLabel && (
              <button
                type="button"
                onClick={handleSecondaryAction}
                className="stardew-btn rounded-lg px-2.5 py-1 text-[11px] font-black whitespace-nowrap"
              >
                {playerAction.secondaryLabel}
              </button>
            )}
            {playerAction.durationMs === undefined && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  clearPlayerAction();
                }}
                className="rounded-lg border border-amber-800/40 bg-[#451a03]/15 px-2.5 py-1 text-[11px] font-black whitespace-nowrap text-[#3d2210] transition hover:bg-[#451a03]/25"
              >
                起身
              </button>
            )}
          </div>
        </div>
      )}

      {/* ========== FLOATING TOAST BANNER ========== */}
      {toastMsg && !playerAction && (
        <div className="pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-30 w-[min(92vw,460px)] -translate-x-1/2">
          <div className="stardew-wood rounded-xl px-3.5 py-2 text-center text-xs font-black text-[#3d2210] shadow-xl">
            {toastMsg}
          </div>
        </div>
      )}

      {/* ========== MOBILE COMPACT TOP HUD (< 768px) ========== */}
      <div className="fixed top-[max(0.5rem,env(safe-area-inset-top))] right-2 left-2 z-20 flex flex-col gap-1.5 md:hidden">
        <div className="stardew-wood flex items-center justify-between gap-1 rounded-xl px-1.5 py-1.5 shadow-lg">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onOpenMap();
              }}
              className="stardew-btn inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-black whitespace-nowrap"
            >
              <MapIcon className="h-3.5 w-3.5 shrink-0 text-amber-800" />
              <span>世界地图</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playDoorOpen();
                onReturnStation();
              }}
              className="stardew-btn inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-black whitespace-nowrap"
            >
              <TrainFront className="h-3.5 w-3.5 shrink-0 text-sky-800" />
              <span>回东东镇</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              worldBgmEngine.unlock();
              worldBgmEngine.toggleMute();
            }}
            aria-label="切换背景音乐"
            className="stardew-btn inline-flex min-h-[38px] w-9 shrink-0 items-center justify-center rounded-lg"
          >
            {musicOn ? (
              <Music className="h-3.5 w-3.5 text-emerald-700" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 opacity-70" />
            )}
          </button>
        </div>

        <div className="pointer-events-none flex items-center justify-between gap-1 px-0.5">
          <div className="pointer-events-auto inline-flex min-w-0 items-center gap-1.5 rounded-lg border border-emerald-300/60 bg-[#0b1f38]/92 px-2 py-0.5 text-[11px] font-black text-emerald-200 shadow-sm">
            <span className="truncate">❄️ 极光雪松镇</span>
            <span className="shrink-0 opacity-40">|</span>
            <span className="shrink-0 text-amber-200">🍯 {coins}</span>
          </div>

          <div className="pointer-events-auto flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onCycleSky();
              }}
              className="stardew-btn inline-flex min-h-[30px] items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-black whitespace-nowrap"
            >
              {skyMode === 'day' ? (
                <Sun className="h-3 w-3 text-amber-600" />
              ) : skyMode === 'sunset' ? (
                <Sunset className="h-3 w-3 text-orange-600" />
              ) : (
                <Moon className="h-3 w-3 text-indigo-700" />
              )}
              <span>{skyLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setShowAllTags((v) => !v);
              }}
              className={`stardew-btn inline-flex min-h-[30px] items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-black whitespace-nowrap ${
                showAllTags ? 'ring-2 ring-emerald-500' : ''
              }`}
            >
              <Compass className="h-3 w-3" />
              <span>{showAllTags ? '隐藏标签' : '显示标签'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ========== DESKTOP PROMINENT TOP-LEFT CONTROLS (>= 768px) ========== */}
      <div className="stardew-wood fixed top-3.5 left-3.5 z-20 hidden flex-wrap items-center gap-1 rounded-xl px-1.5 py-1.5 md:flex lg:gap-1.5 lg:px-2 [@media(max-height:460px)]:top-2 [@media(max-height:460px)]:left-2 [@media(max-height:460px)]:py-1">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onOpenMap();
          }}
          className="stardew-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-black whitespace-nowrap [@media(max-height:460px)]:h-7"
        >
          <MapIcon className="h-3.5 w-3.5 shrink-0 text-amber-800" />
          <span>🗺️ 世界地图</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playDoorOpen();
            onReturnStation();
          }}
          className="stardew-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-black whitespace-nowrap [@media(max-height:460px)]:h-7"
        >
          <TrainFront className="h-3.5 w-3.5 shrink-0 text-sky-800" />
          <span className="hidden lg:inline">🚉 乘车回东东镇</span>
          <span className="lg:hidden">回东东镇</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setShowAllTags((v) => !v);
          }}
          title="显示或隐藏极光雪松镇场景标签"
          className={`stardew-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-black whitespace-nowrap [@media(max-height:460px)]:h-7 ${
            showAllTags ? 'ring-2 ring-emerald-600' : ''
          }`}
        >
          <Compass className="h-3.5 w-3.5 shrink-0 text-teal-800" />
          <span>{showAllTags ? '隐藏标签' : '显示标签'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onCycleSky();
          }}
          title="切换晴昼 / 极光暮 / 极光夜"
          className="stardew-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-black whitespace-nowrap [@media(max-height:460px)]:h-7"
        >
          {skyMode === 'day' ? (
            <Sun className="h-3.5 w-3.5 text-amber-600" />
          ) : skyMode === 'sunset' ? (
            <Sunset className="h-3.5 w-3.5 text-orange-600" />
          ) : (
            <Moon className="h-3.5 w-3.5 text-indigo-800" />
          )}
          <span>{skyLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            worldBgmEngine.unlock();
            worldBgmEngine.toggleMute();
          }}
          title={musicOn ? `静音 BGM（当前：${bgmStatus.title}）` : '开启背景音乐'}
          className="stardew-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-black whitespace-nowrap [@media(max-height:460px)]:h-7"
        >
          {musicOn ? (
            <Music className="h-3.5 w-3.5 text-emerald-700" />
          ) : (
            <VolumeX className="h-3.5 w-3.5 opacity-70" />
          )}
          <span className="hidden xl:inline">{musicOn ? '音乐开' : '静音'}</span>
        </button>

        {onOpenArcade && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onOpenArcade();
            }}
            className="stardew-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-black whitespace-nowrap [@media(max-height:460px)]:h-7"
          >
            <Gamepad2 className="h-3.5 w-3.5 shrink-0 text-fuchsia-800" />
            <span className="hidden lg:inline">游艺厅</span>
          </button>
        )}

        {onOpenPhoto && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onOpenPhoto();
            }}
            title="拍一张极光雪松镇留念照"
            className="stardew-btn inline-flex h-8 w-8 items-center justify-center rounded-lg [@media(max-height:460px)]:h-7 [@media(max-height:460px)]:w-7"
          >
            <Camera className="h-3.5 w-3.5 text-sky-800" />
          </button>
        )}
      </div>

      {/* ========== DESKTOP COMPACT TOP-RIGHT LOCATION & COIN BADGE ========== */}
      <div className="stardew-wood fixed top-3.5 right-3.5 z-20 hidden items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-black text-[#3d2210] md:flex [@media(max-height:460px)]:top-2 [@media(max-height:460px)]:right-2 [@media(max-height:460px)]:py-1">
        <span>❄️ 极光雪松镇</span>
        <span className="opacity-35">|</span>
        <span className="text-amber-900">🍯 {coins}</span>
      </div>

      {/* ========== MODAL 1: ☕ 霜糖热可可木屋 · 雪狐店主「霜糖」 ========== */}
      {activePanel === 'cocoa_menu' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs"
          onClick={() => setActivePanel(null)}
        >
          <div
            className="stardew-wood w-full max-w-md overflow-hidden rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-[#c89454] bg-[#f7e1b5] px-4 py-2.5">
              <div className="flex items-center gap-2 text-sm font-black text-[#3d2210]">
                <span>🦊</span>
                <span>霜糖热可可木屋 · 雪狐店主「霜糖」</span>
              </div>
              <button
                type="button"
                onClick={() => setActivePanel(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#b98344]/60 bg-[#fff7e2] text-[#593318]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-4 text-[#3d2210]">
              <p className="rounded-xl border border-rose-300/70 bg-rose-50/80 px-3 py-2 text-xs leading-relaxed font-bold text-rose-950">
                🦊 霜糖：{AURORA_NPCS.frost_fox.intro}
              </p>

              <div className="space-y-2">
                {AURORA_COCOA_MENU.map((treat) => {
                  const picked = selectedCocoa?.id === treat.id;
                  return (
                    <button
                      key={treat.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playHeal();
                        setSelectedCocoa(treat);
                        vfxRef.current.spawnFeedbackPill(216, 224, `${treat.emoji} ${treat.name}！`, '#fda4af');
                        koiRef.current?.burst(0.5, 0.5, '#fb7185', { count: 16 });
                      }}
                      className={`flex w-full items-start gap-2.5 rounded-xl border-2 px-3 py-2 text-left transition ${
                        picked
                          ? 'border-rose-500 bg-rose-100/80 shadow-sm'
                          : 'border-[#d6a76c] bg-[#fff8e7] hover:bg-[#ffefc9]'
                      }`}
                    >
                      <span className="mt-0.5 text-xl">{treat.emoji}</span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-black text-[#3d2210]">{treat.name}</div>
                        <div className="mt-0.5 text-[11px] leading-snug font-semibold text-[#6b4226]">
                          {treat.desc}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedCocoa && (
                <div className="rounded-xl border border-amber-400/70 bg-amber-50/90 px-3 py-2 text-xs leading-relaxed font-bold text-amber-950">
                  {selectedCocoa.quote}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="stardew-btn rounded-xl px-4 py-1.5 text-xs font-black"
                >
                  继续赏极光喝可可 ✨
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========== MODAL 2: 🏰 暴风雪山庄古堡大门 / ✨ 雪松暖庄（已净化） ========== */}
      {activePanel === 'manor_entrance' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-xs"
          onClick={() => setActivePanel(null)}
        >
          <div
            className={`w-full max-w-md overflow-hidden rounded-2xl border-2 shadow-2xl ${
              manorCleared
                ? 'border-amber-300/80 bg-gradient-to-b from-[#3b2514] via-[#2b1c12] to-[#20140d] text-amber-50'
                : 'border-indigo-400/70 bg-gradient-to-b from-[#131d36] via-[#192647] to-[#11192e] text-slate-100'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`flex items-center justify-between border-b px-4 py-3 ${
                manorCleared
                  ? 'border-amber-300/35 bg-amber-950/60'
                  : 'border-indigo-400/35 bg-indigo-950/60'
              }`}
            >
              <div
                className={`flex items-center gap-2 text-sm font-black ${
                  manorCleared ? 'text-amber-100' : 'text-indigo-100'
                }`}
              >
                <Sparkles className={`h-4 w-4 ${manorCleared ? 'text-amber-300' : 'text-purple-300'}`} />
                <span>
                  {manorCleared
                    ? '✨ 雪松暖庄（已净化） · 暴风雪山庄'
                    : '❄️ 《暴风雪山庄 · 雪松古堡密室录》'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActivePanel(null)}
                className={`flex h-8 w-8 items-center justify-center rounded-lg border ${
                  manorCleared
                    ? 'border-amber-300/35 bg-amber-900/50 text-amber-100 hover:bg-amber-800/60'
                    : 'border-indigo-300/30 bg-indigo-900/50 text-indigo-100 hover:bg-indigo-800/60'
                }`}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3.5 p-4">
              <div
                className={`rounded-xl border p-3 text-xs leading-relaxed ${
                  manorCleared
                    ? 'border-amber-300/35 bg-amber-950/45 text-amber-100/95'
                    : 'border-purple-400/35 bg-slate-900/65 text-indigo-100/95'
                }`}
              >
                {manorCleared
                  ? '笼罩雪松古堡的镜魅阴霾已随黎明彻底散去！温暖的橡木双开门大敞，壁炉炊烟袅袅升起，彩灯与冬青花环点亮了整座阿尔卑斯暖庄——你可以随时推门重温那场精彩的推理传奇！'
                  : '大雪封山的极光之夜，雪岭高处的花岗岩古堡灯火摇曳。风雪火把在铁门两侧猎猎作响，受邀而来的访客们正等候着一场沉浸式冬夜推理探险……'}
              </div>

              <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-bold">
                {manorCleared ? (
                  <>
                    <div className="rounded-lg border border-amber-300/35 bg-amber-900/40 px-2 py-2 text-amber-200">
                      🔥 暖炉炊烟
                    </div>
                    <div className="rounded-lg border border-emerald-300/30 bg-emerald-950/45 px-2 py-2 text-emerald-200">
                      🎄 已净化开放
                    </div>
                    <div className="rounded-lg border border-yellow-300/35 bg-yellow-900/35 px-2 py-2 text-yellow-200">
                      🏆 破案名侦探
                    </div>
                  </>
                ) : (
                  <>
                    <div className="rounded-lg border border-sky-400/25 bg-sky-950/45 px-2 py-2 text-sky-200">
                      ❄️ 孤悬雪岭
                    </div>
                    <div className="rounded-lg border border-purple-400/25 bg-purple-950/45 px-2 py-2 text-purple-200">
                      🕯️ 现场搜证
                    </div>
                    <div className="rounded-lg border border-amber-400/25 bg-amber-950/45 px-2 py-2 text-amber-200">
                      🔍 逻辑破局
                    </div>
                  </>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setActivePanel(null);
                  }}
                  className="rounded-xl border border-slate-500/50 bg-slate-800/80 px-3.5 py-2 text-xs font-black text-slate-200 hover:bg-slate-700/80"
                >
                  先逛雪松镇
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSecretUnlock();
                    setActivePanel(null);
                    onOpenSnowstormManor();
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-black shadow-lg transition hover:brightness-110 ${
                    manorCleared
                      ? 'border-amber-200/80 bg-gradient-to-r from-amber-500 to-yellow-400 text-amber-950'
                      : 'border-purple-300/60 bg-gradient-to-r from-indigo-600 to-purple-600 text-white'
                  }`}
                >
                  <span>{manorCleared ? '✨ 拜访雪松暖庄（重温）' : '🏰 推开古堡大门'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========== MODAL 3: 🚉 极光雪岭车站 RETURN CONFIRMATION ========== */}
      {activePanel === 'station_confirm' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs"
          onClick={() => setActivePanel(null)}
        >
          <div
            className="stardew-wood w-full max-w-sm overflow-hidden rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-[#c89454] bg-[#f7e1b5] px-4 py-2.5">
              <div className="flex items-center gap-2 text-sm font-black text-[#3d2210]">
                <span>🚉</span>
                <span>极光雪岭车站</span>
              </div>
              <button
                type="button"
                onClick={() => setActivePanel(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#b98344]/60 bg-[#fff7e2] text-[#593318]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-4 text-xs leading-relaxed font-bold text-[#3d2210]">
              <p>雪国蒸汽专列已在站台鸣笛候发，准备搭乘列车返回温暖的「东东森林车站」吗？</p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="rounded-xl border border-amber-800/35 bg-[#451a03]/10 px-3 py-1.5 text-xs font-black text-[#3d2210]"
                >
                  再赏会儿极光
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playDoorOpen();
                    setActivePanel(null);
                    onReturnStation();
                  }}
                  className="stardew-btn rounded-xl px-4 py-1.5 text-xs font-black"
                >
                  🚉 乘车回东东镇
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========== MODAL 4: EXCLUSIVE ALPINE NPC CHAT (圆滚滚 / 冰岩) ========== */}
      {activeNpcProfile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-xs"
          onClick={() => setActivePanel(null)}
        >
          <div
            className="stardew-wood w-full max-w-sm overflow-hidden rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-[#c89454] bg-[#f7e1b5] px-4 py-2.5">
              <div className="flex items-center gap-2 text-sm font-black text-[#3d2210]">
                <span>{activeNpcProfile.emoji}</span>
                <span>
                  {activeNpcProfile.title}「{activeNpcProfile.name}」
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActivePanel(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#b98344]/60 bg-[#fff7e2] text-[#593318]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-4 text-[#3d2210]">
              <p className="text-[11px] leading-relaxed font-semibold text-[#6b4226]">
                {activeNpcProfile.intro}
              </p>
              <div className="rounded-xl border-2 border-[#d6a76c] bg-[#fff8e7] px-3 py-2.5 text-xs leading-relaxed font-black">
                “{activeNpcProfile.quotes[npcQuoteIdx % activeNpcProfile.quotes.length]}”
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setNpcQuoteIdx((n) => (n + 1) % activeNpcProfile.quotes.length);
                  }}
                  className="rounded-xl border border-amber-800/35 bg-[#451a03]/10 px-3 py-1.5 text-xs font-black text-[#3d2210]"
                >
                  换句聊聊 💬
                </button>
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="stardew-btn rounded-xl px-4 py-1.5 text-xs font-black"
                >
                  挥手告别 ✨
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
