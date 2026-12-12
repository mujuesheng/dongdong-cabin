import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Anchor,
  Camera,
  Compass,
  Gamepad2,
  Map as MapIcon,
  Moon,
  Music,
  Sparkles,
  Sun,
  Sunset,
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
  CORAL_COCONUT_MENU,
  CORAL_COLLISION,
  CORAL_H,
  CORAL_HOTSPOTS,
  CORAL_NPCS,
  CORAL_PEARL_BLESSINGS,
  CORAL_SHIPWRIGHT_CRAFTS,
  CORAL_W,
  drawCoralBambooStool,
  drawCoralBeachBench,
  drawNPC_TurtleShipwright,
  renderCoralForegroundParticles,
  renderCoralIslandScene,
  type CoralBurstPetal,
  type CoralCoconutDrink,
  type CoralHotspotDef,
  type CoralNpcProfile,
  type CoralShipwrightCraft,
} from '../lib/coralIslandScene';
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
import { isGhostShipCleared } from '../lib/ghostShipScript';
import { soundEngine } from '../lib/sound';
import { worldBgmEngine, type WorldBgmStatus } from '../lib/worldBgm';

export interface PixelCoralIslandProps {
  character: CharacterConfig;
  pet: PetConfig;
  skyMode: SkyMode;
  onCycleSky: () => void;
  onOpenMap: () => void;
  onReturnSeaside: () => void;
  onOpenGhostShip: () => void;
  onOpenArcade?: () => void;
  onOpenPhoto?: () => void;
}

type ActiveCoralPanel =
  | null
  | 'coconut_bar_menu'
  | 'ghost_ship_entrance'
  | 'dock_confirm'
  | 'npc_turtle'
  | 'npc_dolphin';

const PET_CORAL_LINES = [
  '哇～泡泡跃出翡翠海面溅起好多亮晶晶的水花！🐬',
  '彩羽调的冰镇青椰奶盖香香甜甜的，我也想喝一口🥥',
  '夜晚潮水里飘着会发光的青蓝色小星星，好浪漫呀✨',
  '青壳老爷爷的小木槌哒哒响，修过的栈桥稳稳当当🐢',
  '巨型珍珠贝壳里面藏着彩虹一样的光芒呢🦪',
  '扶桑花瓣被海风吹在鼻尖上软乎乎的🌺',
];

const HIBISCUS_SHOWER_PALETTE: readonly [string, string][] = [
  ['#f472b6', '#fbcfe8'],
  ['#fb7185', '#ffe4e6'],
  ['#ec4899', '#f9a8d4'],
  ['#fbbf24', '#fef08a'],
  ['#38bdf8', '#e0f2fe'],
];

function measureCompactTagWidth(text: string, fontSize: number): number {
  let units = 0;
  for (const ch of text) {
    units += /[\u0020-\u007e]/.test(ch) ? fontSize * 0.56 : fontSize * 1.04;
  }
  return Math.max(38, Math.ceil(units + 10));
}

export function PixelCoralIsland({
  character,
  pet,
  skyMode,
  onCycleSky,
  onOpenMap,
  onReturnSeaside,
  onOpenGhostShip,
  onOpenArcade,
  onOpenPhoto,
}: PixelCoralIslandProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageScrollRef = useRef<HTMLDivElement | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);

  // Core UI & HUD state
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [ghostShipCleared, setGhostShipCleared] = useState<boolean>(() => isGhostShipCleared());
  const [bgmStatus, setBgmStatus] = useState<WorldBgmStatus>(() => worldBgmEngine.getStatus());
  const [showAllTags, setShowAllTags] = useState(true);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [nearbyId, setNearbyId] = useState<string | null>(null);
  const [activePanel, setActivePanel] = useState<ActiveCoralPanel>(null);
  const [selectedDrink, setSelectedDrink] = useState<CoralCoconutDrink | null>(null);
  const [selectedCraft, setSelectedCraft] = useState<CoralShipwrightCraft | null>(
    CORAL_SHIPWRIGHT_CRAFTS[0]
  );
  const [npcQuoteIdx, setNpcQuoteIdx] = useState(0);
  const [playerAction, setPlayerAction] = useState<WorldPlayerActionState | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Mutable animation refs for silky 60fps loop
  const avatarRef = useRef({ x: 106, y: 294, facing: 'right' as 'left' | 'right', moving: false });
  const petRef = useRef({
    x: 80,
    y: 300,
    facing: 'right' as 'left' | 'right',
    state: 'idle' as 'idle' | 'walking' | 'sleeping' | 'happy',
  });
  const pathQueueRef = useRef<WalkPoint[]>([]);
  const pendingHotspotRef = useRef<CoralHotspotDef | null>(null);
  const pendingNpcRef = useRef<'turtle' | 'dolphin' | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const petBubbleRef = useRef<{ text: string; until: number } | null>(null);
  const playerActionRef = useRef<WorldPlayerActionState | null>(null);
  const preActionSafePosRef = useRef<{ x: number; y: number } | null>(null);
  const pearlGlowAtRef = useRef<number | null>(null);
  const burstPetalsRef = useRef<CoralBurstPetal[]>([]);
  const vfxRef = useRef<WorldInteractionVfxManager>(new WorldInteractionVfxManager());
  const toastTimerRef = useRef<number | null>(null);

  const hoveredIdRef = useRef<string | null>(null);
  const activePanelRef = useRef<ActiveCoralPanel>(null);
  const skyModeRef = useRef<SkyMode>(skyMode);
  const characterRef = useRef<CharacterConfig>(character);
  const petConfigRef = useRef<PetConfig>(pet);
  const ghostShipClearedRef = useRef<boolean>(ghostShipCleared);

  hoveredIdRef.current = hoveredId;
  activePanelRef.current = activePanel;
  skyModeRef.current = skyMode;
  characterRef.current = character;
  petConfigRef.current = pet;
  ghostShipClearedRef.current = ghostShipCleared;

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 3400);
  }, []);

  /** Spawn crisp layered pink hibiscus petals & golden sparkles from coconut palm shake! */
  const spawnHibiscusShower = useCallback((originX: number, originY: number, count: number) => {
    const arr = burstPetalsRef.current;
    for (let i = 0; i < count; i++) {
      const [color, hiColor] = HIBISCUS_SHOWER_PALETTE[i % HIBISCUS_SHOWER_PALETTE.length];
      const isSparkle = i % 3 === 0;
      arr.push({
        x: originX + (Math.random() - 0.5) * 76,
        y: originY - 26 + (Math.random() - 0.5) * 26,
        vx: -18 + Math.random() * 36,
        vy: 12 + Math.random() * 18,
        life: 0,
        maxLife: 1.85 + Math.random() * 1.15,
        color: isSparkle ? '#fde047' : color,
        hiColor,
        phase: Math.random() * Math.PI * 2,
        size: i % 4 === 0 ? 1.8 : 1.35,
        isSparkle,
      });
    }
    if (arr.length > 96) {
      arr.splice(0, arr.length - 96);
    }
  }, []);

  /** Anti-Stuck Safe Exit: always restore player to verified walkable coral beach ground on stand-up! */
  const clearPlayerAction = useCallback(() => {
    if (playerActionRef.current !== null) {
      playerActionRef.current = null;
      setPlayerAction(null);
    }
    const av = avatarRef.current;
    const saved = preActionSafePosRef.current;
    if (saved && isPositionWalkable(saved.x, saved.y, CORAL_COLLISION)) {
      av.x = saved.x;
      av.y = saved.y;
    } else if (!isPositionWalkable(av.x, av.y, CORAL_COLLISION)) {
      const safe = findNearestWalkable(av.x, av.y, CORAL_COLLISION, 120);
      if (safe) {
        av.x = safe.x;
        av.y = safe.y;
      } else {
        av.x = 106;
        av.y = 294;
      }
    }
    preActionSafePosRef.current = null;
  }, []);

  /** Save verified walkable pre-action position before entering any sit/sip/action pose! */
  const startPlayerAction = useCallback((next: WorldPlayerActionState) => {
    const av = avatarRef.current;
    if (!playerActionRef.current && isPositionWalkable(av.x, av.y, CORAL_COLLISION)) {
      preActionSafePosRef.current = { x: av.x, y: av.y };
    } else if (!preActionSafePosRef.current) {
      const safe = findNearestWalkable(next.x, next.y, CORAL_COLLISION, 120);
      if (safe) {
        preActionSafePosRef.current = safe;
      } else {
        preActionSafePosRef.current = { x: 106, y: 294 };
      }
    }
    playerActionRef.current = next;
    setPlayerAction(next);
  }, []);

  const clearPlayerActionRef = useRef(clearPlayerAction);
  clearPlayerActionRef.current = clearPlayerAction;

  // Subscribe to BGM status, unified Honey Coin updates & ghost_ship purification status
  useEffect(() => {
    setGhostShipCleared(isGhostShipCleared());
    const unsubBgm = worldBgmEngine.subscribe((st) => setBgmStatus(st));
    const onCoinsChanged = () => {
      setCoins(getTownHoneyCoins());
      setGhostShipCleared(isGhostShipCleared());
    };
    window.addEventListener('dongdong:coins-changed', onCoinsChanged);
    window.addEventListener('focus', onCoinsChanged);
    window.addEventListener('storage', onCoinsChanged);
    const interval = window.setInterval(onCoinsChanged, 2500);
    return () => {
      unsubBgm();
      window.removeEventListener('dongdong:coins-changed', onCoinsChanged);
      window.removeEventListener('focus', onCoinsChanged);
      window.removeEventListener('storage', onCoinsChanged);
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
        el.scrollLeft = Math.round((el.scrollWidth - el.clientWidth) * 0.34);
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  // Execute hotspot interaction with authentic physical poses & rewards
  const activateHotspot = useCallback(
    (spot: CoralHotspotDef) => {
      const now = performance.now();

      if (spot.id === 'coralDock') {
        soundEngine.playClick();
        setActivePanel('dock_confirm');
        return;
      }

      if (spot.id === 'coconutBar') {
        // 🥥 彩羽椰汁吧: sit on bamboo barstool, sip chilled tropical coconut juice + daily +10🍯!
        const reward = claimDailyActivityReward('coral_coconut' as DailyCozyActivityId, 10, 2);
        setCoins(reward.coinsTotal);

        startPlayerAction({
          kind: 'sip_tea',
          x: 214,
          y: 272,
          facing: 'left',
          startedAt: now,
          cupColor: '#38bdf8',
          label: '🥥 品尝冰镇海风椰汁中',
          secondaryLabel: '🦜 和彩羽聊聊',
          propId: 'coconutBar',
        });

        if (reward.granted) {
          soundEngine.playSecretUnlock();
          vfxRef.current.spawnFeedbackPill(214, 224, `🥥 冰镇海风椰汁！+${reward.coinsEarned}🍯`, '#fde047');
          koiRef.current?.burst(0.33, 0.72, '#38bdf8', { count: 22, withPaw: true });
          showToast(
            `🦜 彩羽摇出一杯冰爽青椰特调！获得 +${reward.coinsEarned}🍯（今日海岛补贴 ${reward.usedToday}/${reward.dailyLimit}）`
          );
        } else {
          soundEngine.playHeal();
          vfxRef.current.spawnFeedbackPill(214, 224, '🥥 现开冰镇青椰，清甜透凉～', '#67e8f9');
          koiRef.current?.burst(0.33, 0.72, '#fb923c', { count: 14 });
          showToast('🦜 彩羽：“嘎哈！再来一杯海风青椰特调解解暑吧～（今日海岛蜜罐币补贴已领完）”');
        }
        return;
      }

      if (spot.id === 'beachBench') {
        // 🪑 棕榈沙滩椅: sit under swaying coconut palms overlooking the turquoise lagoon!
        soundEngine.playClick();
        startPlayerAction({
          kind: 'sit',
          x: 266,
          y: 314,
          facing: 'right',
          startedAt: now,
          label: '🪑 椰林听涛小憩',
          secondaryLabel: '🥥 轻摇椰子树',
          propId: 'beachBench',
        });
        vfxRef.current.spawnFeedbackPill(266, 272, '🌴 棕榈树荫下听涛吹风～', '#fde047');
        return;
      }

      if (spot.id === 'pearlArch') {
        // 🦪 巨型珍珠贝壳拱门: bell_ring + iridescent pearl shimmer burst!
        soundEngine.playSecretUnlock();
        pearlGlowAtRef.current = now;
        startPlayerAction({
          kind: 'bell_ring',
          x: 384,
          y: 276,
          facing: 'right',
          startedAt: now,
          durationMs: 920,
          label: '🦪 聆听珍珠贝壳星海回音',
          propId: 'pearlArch',
        });
        vfxRef.current.spawnBellWave(384, 208, '🦪 珍珠贝壳洒下星海微光！✨');
        vfxRef.current.spawnSparkBurst(384, 206, '#f472b6', 18);
        koiRef.current?.burst(0.6, 0.56, '#fde047', { count: 24 });
        const blessing =
          CORAL_PEARL_BLESSINGS[Math.floor(Math.random() * CORAL_PEARL_BLESSINGS.length)];
        showToast(`🦪 ${blessing}`);
        return;
      }

      if (spot.id === 'ghostShipPier') {
        // ⛵ 星潮幽灵帆船栈桥: sleek non-spoiler entrance card
        soundEngine.playClick();
        vfxRef.current.spawnSparkBurst(558, 208, '#22d3ee', 16, '⛵ 幽灵帆船青光轻漾…');
        setActivePanel('ghost_ship_entrance');
      }
    },
    [showToast, startPlayerAction]
  );

  // Secondary button handler on bottom-center physical action pill
  const handleSecondaryAction = useCallback(() => {
    const act = playerActionRef.current;
    if (!act) return;
    if (act.propId === 'coconutBar') {
      soundEngine.playClick();
      setSelectedDrink(CORAL_COCONUT_MENU[0]);
      setActivePanel('coconut_bar_menu');
    } else if (act.propId === 'beachBench') {
      soundEngine.playSecretUnlock();
      spawnHibiscusShower(266, 250, 26);
      vfxRef.current.spawnSparkBurst(266, 246, '#fde047', 12, '🌺 扶桑花瓣与星光纷纷飘落！✨');
      koiRef.current?.burst(0.42, 0.72, '#f472b6', { count: 24, withPaw: true });
      showToast('🥥 你轻摇棕榈树干，粉红扶桑花瓣与金色海岛微光纷纷扬扬洒满沙滩！');
    }
  }, [showToast, spawnHibiscusShower]);

  const activateHotspotRef = useRef(activateHotspot);
  activateHotspotRef.current = activateHotspot;

  const openTurtleDialog = useCallback(() => {
    soundEngine.playClick();
    setNpcQuoteIdx((n) => (n + 1) % CORAL_NPCS.turtle_shipwright.quotes.length);
    vfxRef.current.spawnSparkBurst(472, 238, '#34d399', 12, '🐢 青壳：慢工出细活，海潮正佳～');
    setActivePanel('npc_turtle');
  }, []);

  const openDolphinDialog = useCallback(() => {
    soundEngine.playSecretUnlock();
    setNpcQuoteIdx((n) => (n + 1) % CORAL_NPCS.dolphin_guide.quotes.length);
    vfxRef.current.spawnTideSplash(318, 224, '🐬 泡泡跃起溅起晶莹浪花！');
    koiRef.current?.burst(0.5, 0.6, '#38bdf8', { count: 18 });
    setActivePanel('npc_dolphin');
  }, []);

  const openTurtleDialogRef = useRef(openTurtleDialog);
  openTurtleDialogRef.current = openTurtleDialog;
  const openDolphinDialogRef = useRef(openDolphinDialog);
  openDolphinDialogRef.current = openDolphinDialog;

  const handleHotspotClick = (spot: CoralHotspotDef, immediate = false) => {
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
    const path = computeWalkPath(av.x, av.y, spot.walkX, spot.walkY, CORAL_COLLISION, 8);
    pathQueueRef.current = path.length > 0 ? path : [{ x: spot.walkX, y: spot.walkY }];
    pendingHotspotRef.current = spot;
    pendingNpcRef.current = null;
    soundEngine.playClick();
  };

  const handleNpcClick = (npc: 'turtle' | 'dolphin') => {
    const av = avatarRef.current;
    const tx = npc === 'turtle' ? 472 : 318;
    const ty = npc === 'turtle' ? 282 : 266;
    if (Math.hypot(av.x - tx, av.y - ty) < 58) {
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
      pendingNpcRef.current = null;
      if (npc === 'turtle') openTurtleDialog();
      else openDolphinDialog();
      return;
    }
    clearPlayerAction();
    const path = computeWalkPath(av.x, av.y, tx, ty, CORAL_COLLISION, 8);
    pathQueueRef.current = path.length > 0 ? path : [{ x: tx, y: ty }];
    pendingHotspotRef.current = null;
    pendingNpcRef.current = npc;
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
        let closest: CoralHotspotDef | null = null;
        let best = 66;
        for (const sp of CORAL_HOTSPOTS) {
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

  // Main 60fps Coral Pearl Island canvas loop (1280x720 native HiDPI pixel art)
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let nearCheckAccum = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const av = avatarRef.current;
      const pt = petRef.current;

      // Expire timed physical actions (pearl arch chime) with safe-exit verification!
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
            CORAL_COLLISION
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
              } else if (pendingNpcRef.current === 'turtle') {
                pendingNpcRef.current = null;
                openTurtleDialogRef.current();
              } else if (pendingNpcRef.current === 'dolphin') {
                pendingNpcRef.current = null;
                openDolphinDialogRef.current();
              }
            }
          } else {
            const speed = Math.min(dist, 128 * dt);
            const moved = moveWithCollision(
              av.x,
              av.y,
              (dx / dist) * speed,
              (dy / dist) * speed,
              CORAL_COLLISION
            );
            av.x = moved.x;
            av.y = moved.y;
            av.moving = moved.moved;
            if (dx < -0.5) av.facing = 'left';
            if (dx > 0.5) av.facing = 'right';
            if (!moved.moved) {
              const finalGoal = pathQueueRef.current[pathQueueRef.current.length - 1];
              const reroute = finalGoal
                ? computeWalkPath(av.x, av.y, finalGoal.x, finalGoal.y, CORAL_COLLISION, 8)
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
                  } else if (pendingNpcRef.current === 'turtle') {
                    pendingNpcRef.current = null;
                    openTurtleDialogRef.current();
                  } else if (pendingNpcRef.current === 'dolphin') {
                    pendingNpcRef.current = null;
                    openDolphinDialogRef.current();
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

      // Companion pet gentle beach follow
      const desiredPetX = av.x + (av.facing === 'right' ? -24 : 24);
      const desiredPetY = av.y + 3;
      const pdx = desiredPetX - pt.x;
      const pdy = desiredPetY - pt.y;
      const pdist = Math.hypot(pdx, pdy);
      if (pdist > 10) {
        const pStep = Math.min(pdist, 96 * dt);
        pt.x = Math.max(18, Math.min(CORAL_W - 18, pt.x + (pdx / pdist) * pStep));
        pt.y = Math.max(258, Math.min(CORAL_H - 12, pt.y + (pdy / pdist) * pStep));
        pt.facing = pdx < 0 ? 'left' : 'right';
        pt.state = 'walking';
      } else {
        pt.state = petBubbleRef.current && now < petBubbleRef.current.until ? 'happy' : 'idle';
      }

      // Update palm-shake hibiscus petal & sparkle shower particles
      const petals = burstPetalsRef.current;
      for (let i = petals.length - 1; i >= 0; i--) {
        const bp = petals[i];
        bp.life += dt;
        if (bp.life >= bp.maxLife) {
          petals.splice(i, 1);
          continue;
        }
        bp.x += (bp.vx + Math.sin(bp.life * 4.5 + bp.phase) * 20) * dt;
        bp.y += bp.vy * dt;
        bp.vy += (bp.isSparkle ? 2.0 : 4.2) * dt;
      }

      // Periodic proximity check for tag highlight
      nearCheckAccum += dt;
      if (nearCheckAccum >= 0.14) {
        nearCheckAccum = 0;
        let near: string | null = null;
        let best = 62;
        for (const sp of CORAL_HOTSPOTS) {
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

          const pearlGlowElapsedSec =
            pearlGlowAtRef.current !== null ? (now - pearlGlowAtRef.current) / 1000 : null;

          // 1. Tropical sky, turquoise lagoon, leaping fish, dolphin 「泡泡」, palms & all 5 landmarks
          renderCoralIslandScene(ctx, {
            timeMs: now,
            skyMode: skyModeRef.current,
            hoveredId: hoveredIdRef.current,
            pearlGlowElapsedSec,
            ghostShipCleared: ghostShipClearedRef.current,
          });

          // 2. Y-sorted foreground props, Sea-Turtle Shipwright 「青壳」, pet & player!
          const tSec = now / 1000;
          const playerSortY = activeAction ? activeAction.y + 0.5 : av.y;
          const drawables: Array<{ y: number; draw: () => void }> = [
            // Exclusive NPC #2: 海龟老船匠「青壳」 inspecting the docked clipper pier!
            {
              y: 266,
              draw: () => drawNPC_TurtleShipwright(ctx, 472, 266, tSec, skyModeRef.current),
            },
            // Bamboo barstool beside 「彩羽椰汁吧」
            {
              y: 272,
              draw: () =>
                drawCoralBambooStool(
                  ctx,
                  hoveredIdRef.current === 'coconutBar' || activeAction?.propId === 'coconutBar'
                ),
            },
            // Cozy striped wooden palm beach bench
            {
              y: 314,
              draw: () =>
                drawCoralBeachBench(
                  ctx,
                  hoveredIdRef.current === 'beachBench' || activeAction?.propId === 'beachBench'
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

          // 3. Foreground drifting hibiscus petals, palm-shake shower, bioluminescent motes & VFX
          renderCoralForegroundParticles(ctx, now, skyModeRef.current, burstPetalsRef.current);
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
    const x = ((e.clientX - rect.left) / rect.width) * CORAL_W;
    const y = ((e.clientY - rect.top) / rect.height) * CORAL_H;

    // Companion pet pat check
    const pt = petRef.current;
    if (Math.hypot(x - pt.x, y - (pt.y - 10)) < 22) {
      soundEngine.playCatMeow();
      petBubbleRef.current = {
        text: PET_CORAL_LINES[Math.floor(Math.random() * PET_CORAL_LINES.length)],
        until: performance.now() + 3400,
      };
      vfxRef.current.spawnHeartBurst(pt.x, pt.y, 6, '🌺 海岛漫步真开心～');
      koiRef.current?.burst(x / CORAL_W, y / CORAL_H, '#38bdf8', { count: 14, withPaw: true });
      return;
    }

    clearPlayerAction();
    const tx = Math.max(18, Math.min(CORAL_W - 18, x));
    const ty = Math.max(256, Math.min(CORAL_H - 12, y));
    pendingHotspotRef.current = null;
    pendingNpcRef.current = null;
    const av = avatarRef.current;
    const path = computeWalkPath(av.x, av.y, tx, ty, CORAL_COLLISION, 8);
    if (path.length > 0) {
      pathQueueRef.current = path;
    }
  };

  const musicOn = !bgmStatus.muted && bgmStatus.playing;
  const skyLabel = skyMode === 'day' ? '碧海晴空' : skyMode === 'sunset' ? '珊瑚晚霞' : '荧光星海';

  // Hide ALL floating tags while seated/sipping/performing an action so tags NEVER cover the character's face!
  const visibleTags = playerAction
    ? []
    : CORAL_HOTSPOTS.filter((sp) => showAllTags || hoveredId === sp.id || nearbyId === sp.id);

  const activeNpcProfile: CoralNpcProfile | null =
    activePanel === 'npc_turtle'
      ? CORAL_NPCS.turtle_shipwright
      : activePanel === 'npc_dolphin'
        ? CORAL_NPCS.dolphin_guide
        : null;

  return (
    <div className="game-no-select relative h-full w-full overflow-hidden bg-[#041826]">
      {/* ========== SHARED 16:9 STAGE (ZERO-CROP ON TABLETS/DESKTOP/LANDSCAPE, PANNABLE ON PORTRAIT PHONES) ========== */}
      <div
        ref={stageScrollRef}
        className="no-scrollbar touch-pan-x-smooth relative flex h-full w-full items-center overflow-x-auto overflow-y-hidden md:justify-center md:overflow-hidden [@media(orientation:landscape)]:justify-center [@media(orientation:landscape)]:overflow-hidden"
      >
        <div className="relative aspect-video h-full shrink-0 md:h-auto md:w-[min(100vw,calc(100dvh*16/9))] md:border-y md:border-cyan-700/75 md:shadow-[0_0_32px_rgba(0,0,0,0.78)] [@media(orientation:landscape)]:h-auto [@media(orientation:landscape)]:w-[min(100vw,calc(100dvh*16/9))]">
          <canvas
            ref={canvasRef}
            data-webgl2-scene="coastal_water"
            width={CORAL_W * 2}
            height={CORAL_H * 2}
            className="pixel-art block h-full w-full"
            style={{ imageRendering: 'pixelated' }}
          />

          {/* Interactive 640x360 SVG Hitbox & Compact Floating Tag Layer */}
          <svg
            viewBox="0 0 640 360"
            preserveAspectRatio="none"
            className="game-no-select absolute inset-0 h-full w-full"
          >
            {/* Click the Tropical Sky to cycle Day (碧海晴空) / Sunset (珊瑚晚霞) / Night (荧光星海) */}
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

            {/* Walkable coral sand beach, timber boardwalk & pet pat click target */}
            <rect
              x="0"
              y="252"
              width="640"
              height="108"
              fill="transparent"
              onClick={handleGroundClick}
              className="cursor-pointer"
            />

            {/* 5 Interactive Coral Pearl Island Hotspots */}
            {CORAL_HOTSPOTS.map((sp) => {
              const tooltipText =
                sp.id === 'ghostShipPier'
                  ? ghostShipCleared
                    ? '✨ 星潮黄金帆船（已净化）'
                    : '⛵ 星潮幽灵船（迷雾幽影）'
                  : `${sp.emoji} ${sp.label}`;
              return (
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
                >
                  <title>{tooltipText}</title>
                </rect>
              );
            })}

            {/* Dedicated Sea-Turtle Shipwright 「青壳」 direct chat hitbox beside Clipper Pier */}
            <rect
              x="458"
              y="224"
              width="28"
              height="46"
              rx="4"
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoveredId('ghostShipPier')}
              onMouseLeave={() =>
                setHoveredId((prev) => (prev === 'ghostShipPier' ? null : prev))
              }
              onClick={(e) => {
                e.stopPropagation();
                handleNpcClick('turtle');
              }}
            />

            {/* Dedicated Coral Dolphin Guide 「泡泡」 direct splash & chat hitbox in Turquoise Lagoon */}
            <rect
              x="292"
              y="188"
              width="52"
              height="48"
              rx="4"
              fill="transparent"
              className="cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                handleNpcClick('dolphin');
              }}
            />

            {/* Compact Floating Tags (Hidden automatically while seated/sipping/acting!) */}
            {visibleTags.map((sp) => {
              const isNear = nearbyId === sp.id;
              const isHover = hoveredId === sp.id;
              const isFocused = isHover || (!hoveredId && isNear);
              const isShip = sp.id === 'ghostShipPier';
              const useDetail = isHover || (isFocused && !showAllTags);
              const resolvedEmoji = isShip ? (ghostShipCleared ? '✨' : '⛵') : sp.emoji;
              const resolvedLabel = isShip
                ? ghostShipCleared
                  ? '星潮黄金帆船（已净化）'
                  : '星潮幽灵船（迷雾幽影）'
                : sp.label;
              const resolvedShortLabel = isShip
                ? ghostShipCleared
                  ? '星潮黄金帆船（已净化）'
                  : '星潮幽灵船（迷雾幽影）'
                : sp.shortLabel;
              const resolvedSubLabel = isShip
                ? ghostShipCleared
                  ? '已净化 · 重温《星潮幽灵船》'
                  : '迷雾幽影 · 登船《星潮幽灵船》'
                : sp.subLabel;
              const resolvedAccent = isShip
                ? ghostShipCleared
                  ? '#fbbf24'
                  : '#38e8d2'
                : sp.accent;
              const titleText = useDetail
                ? `${resolvedEmoji} ${resolvedLabel}`
                : isShip
                  ? `${resolvedEmoji} ${resolvedShortLabel}`
                  : `${resolvedEmoji}${resolvedShortLabel}`;
              const hintText = isNear ? '按 E / 点击互动' : resolvedSubLabel;

              const titleFs = useDetail ? 6.0 : isShip ? 5.0 : 5.4;
              const hintFs = 4.5;
              const boxW = Math.min(
                useDetail ? 122 : isShip ? 96 : 64,
                Math.max(
                  measureCompactTagWidth(titleText, titleFs),
                  useDetail ? measureCompactTagWidth(hintText, hintFs) : 0
                )
              );
              const boxH = useDetail ? 17.5 : 11.2;
              const cx = Math.max(boxW / 2 + 5, Math.min(CORAL_W - boxW / 2 - 5, sp.tagX));
              const ty = Math.max(6, Math.min(CORAL_H - boxH - 6, sp.tagY));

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
                  <title>{`${resolvedEmoji} ${resolvedLabel}`}</title>
                  <rect
                    x={cx - boxW / 2 + 0.9}
                    y={ty + 1.1}
                    width={boxW}
                    height={boxH}
                    rx="3"
                    fill="#041826"
                    opacity="0.62"
                  />
                  <rect
                    x={cx - boxW / 2}
                    y={ty}
                    width={boxW}
                    height={boxH}
                    rx="3"
                    fill={isShip && ghostShipCleared ? '#2d180a' : '#0b283b'}
                    fillOpacity={isFocused ? '0.96' : '0.88'}
                    stroke={isFocused ? resolvedAccent : isShip ? resolvedAccent : '#38bdf8'}
                    strokeWidth={isFocused ? '1.05' : '0.68'}
                  />
                  <polygon
                    points={`${cx - 2.3},${ty + boxH} ${cx + 2.3},${ty + boxH} ${cx},${ty + boxH + 2.7}`}
                    fill={isFocused ? resolvedAccent : isShip ? resolvedAccent : '#38bdf8'}
                  />
                  <text
                    x={cx}
                    y={ty + (useDetail ? 7.6 : 7.5)}
                    textAnchor="middle"
                    fontSize={titleFs}
                    fontWeight="800"
                    fill={isShip && ghostShipCleared ? '#fef3c7' : '#f0fdfa'}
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
                      fill={isNear ? '#fde047' : '#bae6fd'}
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
                onReturnSeaside();
              }}
              className="stardew-btn inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-black whitespace-nowrap"
            >
              <Anchor className="h-3.5 w-3.5 shrink-0 text-cyan-800" />
              <span>回海滨镇</span>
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
          <div className="pointer-events-auto inline-flex min-w-0 items-center gap-1.5 rounded-lg border border-cyan-400/60 bg-[#0b283b]/92 px-2 py-0.5 text-[11px] font-black text-cyan-50 shadow-sm">
            <span className="truncate">🏝️ 珊瑚珍珠岛</span>
            <span className="shrink-0 opacity-40">|</span>
            <span className="shrink-0 text-amber-300">🍯 {coins}</span>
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
                <Moon className="h-3 w-3 text-cyan-700" />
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
                showAllTags ? 'ring-2 ring-cyan-500' : ''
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
            onReturnSeaside();
          }}
          className="stardew-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-black whitespace-nowrap [@media(max-height:460px)]:h-7"
        >
          <Anchor className="h-3.5 w-3.5 shrink-0 text-cyan-800" />
          <span className="hidden lg:inline">🚢 乘船回海滨镇</span>
          <span className="lg:hidden">回海滨镇</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setShowAllTags((v) => !v);
          }}
          title="显示或隐藏珊瑚珍珠岛场景标签"
          className={`stardew-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-black whitespace-nowrap [@media(max-height:460px)]:h-7 ${
            showAllTags ? 'ring-2 ring-cyan-600' : ''
          }`}
        >
          <Compass className="h-3.5 w-3.5 shrink-0 text-cyan-800" />
          <span>{showAllTags ? '隐藏标签' : '显示标签'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onCycleSky();
          }}
          title="切换碧海晴空 / 珊瑚晚霞 / 荧光星海"
          className="stardew-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-black whitespace-nowrap [@media(max-height:460px)]:h-7"
        >
          {skyMode === 'day' ? (
            <Sun className="h-3.5 w-3.5 text-amber-600" />
          ) : skyMode === 'sunset' ? (
            <Sunset className="h-3.5 w-3.5 text-orange-600" />
          ) : (
            <Moon className="h-3.5 w-3.5 text-cyan-800" />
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
            title="拍一张珊瑚珍珠岛留念照"
            className="stardew-btn inline-flex h-8 w-8 items-center justify-center rounded-lg [@media(max-height:460px)]:h-7 [@media(max-height:460px)]:w-7"
          >
            <Camera className="h-3.5 w-3.5 text-cyan-800" />
          </button>
        )}
      </div>

      {/* ========== DESKTOP COMPACT TOP-RIGHT LOCATION & COIN BADGE ========== */}
      <div className="stardew-wood fixed top-3.5 right-3.5 z-20 hidden items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-black text-[#3d2210] md:flex [@media(max-height:460px)]:top-2 [@media(max-height:460px)]:right-2 [@media(max-height:460px)]:py-1">
        <span>🏝️ 珊瑚珍珠岛</span>
        <span className="opacity-35">|</span>
        <span className="text-amber-900">🍯 {coins}</span>
      </div>

      {/* ========== MODAL 1: 🥥 彩羽椰汁吧 · 热带鹦鹉调饮师「彩羽」 ========== */}
      {activePanel === 'coconut_bar_menu' && (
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
                <span>🦜</span>
                <span>彩羽椰汁吧 · 热带鹦鹉调饮师「彩羽」</span>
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
              <p className="rounded-xl border border-cyan-400/60 bg-cyan-50/85 px-3 py-2 text-xs leading-relaxed font-bold text-cyan-950">
                🦜 彩羽：{CORAL_NPCS.parrot_bartender.intro}
              </p>

              <div className="space-y-2">
                {CORAL_COCONUT_MENU.map((drink) => {
                  const picked = selectedDrink?.id === drink.id;
                  return (
                    <button
                      key={drink.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playHeal();
                        setSelectedDrink(drink);
                        vfxRef.current.spawnFeedbackPill(214, 224, `${drink.emoji} ${drink.name}！`, '#67e8f9');
                        koiRef.current?.burst(0.5, 0.5, '#38bdf8', { count: 16 });
                      }}
                      className={`flex w-full items-start gap-2.5 rounded-xl border-2 px-3 py-2 text-left transition ${
                        picked
                          ? 'border-cyan-500 bg-cyan-100/80 shadow-sm'
                          : 'border-[#d6a76c] bg-[#fff8e7] hover:bg-[#ffefc9]'
                      }`}
                    >
                      <span className="mt-0.5 text-xl">{drink.emoji}</span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-black text-[#3d2210]">{drink.name}</div>
                        <div className="mt-0.5 text-[11px] leading-snug font-semibold text-[#6b4226]">
                          {drink.desc}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedDrink && (
                <div className="rounded-xl border border-amber-400/75 bg-amber-50/90 px-3 py-2 text-xs leading-relaxed font-bold text-amber-950">
                  {selectedDrink.quote}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="stardew-btn rounded-xl px-4 py-1.5 text-xs font-black"
                >
                  继续吹海风品椰汁 ✨
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========== MODAL 2: ⛵ 星潮幽灵帆船栈桥 (NON-SPOILER ENTRANCE CARD) ========== */}
      {activePanel === 'ghost_ship_entrance' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/68 p-3 backdrop-blur-xs"
          onClick={() => setActivePanel(null)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl border-2 border-cyan-400/70 bg-gradient-to-b from-[#071829] via-[#0b273d] to-[#04101c] text-cyan-50 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-cyan-400/35 bg-cyan-950/75 px-4 py-3">
              <div className="flex items-center gap-2 text-sm font-black text-cyan-100">
                <Sparkles className="h-4 w-4 text-cyan-300" />
                <span>
                  {ghostShipCleared
                    ? '✨ 星潮黄金帆船（已净化）· 《星潮幽灵船》'
                    : '⛵ 星潮幽灵船（迷雾幽影）· 《星潮幽灵船》'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActivePanel(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-300/30 bg-cyan-900/50 text-cyan-100 hover:bg-cyan-800/60"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3.5 p-4">
              <div className="rounded-xl border border-cyan-300/30 bg-black/35 p-3 text-xs leading-relaxed text-cyan-100/95">
                荧光海潮轻拍着饱经风霜的珊瑚栈桥，月色下的古老幽灵帆船正微微鼓起青蓝色光帆，船首提灯在雾中摇曳。
                甲板上静静放着一只泛着星辉的珍珠罗盘，一段神秘的海岛航海奇谭即将起航……
              </div>

              <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-bold">
                <div className="rounded-lg border border-cyan-400/30 bg-cyan-950/55 px-2 py-2 text-cyan-200">
                  ⛵ 月下古帆
                </div>
                <div className="rounded-lg border border-teal-400/30 bg-teal-950/50 px-2 py-2 text-teal-200">
                  🧭 珍珠罗盘
                </div>
                <div className="rounded-lg border border-sky-400/30 bg-sky-950/50 px-2 py-2 text-sky-200">
                  🦪 星潮探秘
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setActivePanel(null);
                  }}
                  className="rounded-xl border border-cyan-200/30 bg-slate-900/80 px-3.5 py-2 text-xs font-black text-cyan-100 hover:bg-slate-800/80"
                >
                  先逛珊瑚珍珠岛
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSecretUnlock();
                    setActivePanel(null);
                    onOpenGhostShip();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-300/65 bg-gradient-to-r from-cyan-600 to-teal-500 px-4 py-2 text-xs font-black text-white shadow-lg transition hover:brightness-110"
                >
                  <span>⛵ 登上幽灵帆船</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========== MODAL 3: 🚢 珊瑚帆船码头 RETURN CONFIRMATION ========== */}
      {activePanel === 'dock_confirm' && (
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
                <span>🚢</span>
                <span>珊瑚帆船码头</span>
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
              <p>海风轻拂白帆，珊瑚号小帆船已在木码头备好缆绳，准备扬帆返回明媚的「海滨小镇」吗？</p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="rounded-xl border border-amber-800/35 bg-[#451a03]/10 px-3 py-1.5 text-xs font-black text-[#3d2210]"
                >
                  再听会儿海浪
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playDoorOpen();
                    setActivePanel(null);
                    onReturnSeaside();
                  }}
                  className="stardew-btn rounded-xl px-4 py-1.5 text-xs font-black"
                >
                  🚢 乘船回海滨镇
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========== MODAL 4: EXCLUSIVE CORAL ISLAND NPC CHAT (海龟老船匠「青壳」 / 珊瑚海豚向导「泡泡」) ========== */}
      {activeNpcProfile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-xs"
          onClick={() => setActivePanel(null)}
        >
          <div
            className="stardew-wood w-full max-w-md overflow-hidden rounded-2xl shadow-2xl"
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

              {/* Extra nautical craft showcase when visiting Sea-Turtle Shipwright 「青壳」 */}
              {activeNpcProfile.id === 'turtle_shipwright' && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-black text-[#6b4226]">
                    🔨 轻点赏鉴青壳老船匠的手工航海器物：
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {CORAL_SHIPWRIGHT_CRAFTS.map((craft) => {
                      const picked = selectedCraft?.id === craft.id;
                      return (
                        <button
                          key={craft.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setSelectedCraft(craft);
                            koiRef.current?.burst(0.55, 0.55, craft.accent, { count: 14 });
                          }}
                          className={`flex items-start gap-2 rounded-xl border-2 px-2.5 py-1.5 text-left transition ${
                            picked
                              ? 'border-emerald-500 bg-emerald-50/85'
                              : 'border-[#d6a76c] bg-[#fff8e7] hover:bg-[#ffefc9]'
                          }`}
                        >
                          <span className="text-lg">{craft.emoji}</span>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-black text-[#3d2210]">{craft.name}</div>
                            <div className="text-[11px] leading-snug font-semibold text-[#6b4226]">
                              {craft.desc}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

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
