import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Compass,
  DoorOpen,
  Map as MapIcon,
  Music,
  Smile,
  Sparkles,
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
  BUILDING_INTERIOR_COLLISIONS,
  BUILDING_INTERIOR_HOTSPOTS,
  BUILDING_INTERIOR_META,
  BUILDING_INTERIOR_NPCS,
  INTERIOR_H,
  INTERIOR_W,
  claimInteriorNpcDailyGift,
  renderBuildingInteriorScene,
  type BuildingInteriorId,
  type InteriorHotspotDef,
  type InteriorNpcDef,
  type InteriorSpecialTriggerId,
} from '../lib/buildingInteriorScenes';
import {
  claimDailyActivityReward,
  getTownHoneyCoins,
  type DailyCozyActivityId,
} from '../lib/townEconomy';
import {
  PLAYER_EMOTES,
  PLAYER_EMOTE_DURATION_MS,
  type ActivePlayerEmote,
  type PlayerEmoteId,
} from '../lib/playerEmotes';
import {
  WorldInteractionVfxManager,
  type WorldPlayerActionState,
} from '../lib/worldInteractions';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';
import { soundEngine } from '../lib/sound';
import { worldBgmEngine, type WorldBgmStatus } from '../lib/worldBgm';

export interface PixelBuildingInteriorProps {
  buildingId: BuildingInteriorId;
  character: CharacterConfig;
  pet: PetConfig;
  skyMode: SkyMode;
  onExit: () => void;
  onOpenMap?: () => void;
  onTriggerSpecial?: (specialId: InteriorSpecialTriggerId) => void;
}

interface ActiveNpcDialogState {
  npc: InteriorNpcDef;
  text: string;
  dailyGiftEarned: number;
  lineIdx: number;
}

function measureCompactTagWidth(text: string, fontSize: number): number {
  let units = 0;
  for (const ch of text) {
    units += /[\u0020-\u007e]/.test(ch) ? fontSize * 0.56 : fontSize * 1.04;
  }
  return Math.max(38, Math.ceil(units + 10));
}

export function PixelBuildingInterior({
  buildingId,
  character,
  pet,
  skyMode,
  onExit,
  onOpenMap,
  onTriggerSpecial,
}: PixelBuildingInteriorProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageScrollRef = useRef<HTMLDivElement | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);

  const meta = BUILDING_INTERIOR_META[buildingId];
  const hotspots = BUILDING_INTERIOR_HOTSPOTS[buildingId];
  const collisionMap = BUILDING_INTERIOR_COLLISIONS[buildingId];
  const npcs = BUILDING_INTERIOR_NPCS[buildingId];

  // Core UI state
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [bgmStatus, setBgmStatus] = useState<WorldBgmStatus>(() => worldBgmEngine.getStatus());
  const [showAllTags, setShowAllTags] = useState(true);
  const [emoteBarOpen, setEmoteBarOpen] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [nearbyId, setNearbyId] = useState<string | null>(null);
  const [playerAction, setPlayerAction] = useState<WorldPlayerActionState | null>(null);
  const [activeNpcDialog, setActiveNpcDialog] = useState<ActiveNpcDialogState | null>(null);
  const [logbookModalOpen, setLogbookModalOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Per-NPC cycling dialogue index
  const npcLineCursorRef = useRef<Record<string, number>>({});
  const chalkFoxDrawnRef = useRef<boolean>(false);

  // 60fps animation refs
  const avatarRef = useRef({
    x: meta.spawnX,
    y: meta.spawnY,
    facing: 'right' as 'left' | 'right',
    moving: false,
  });
  const petRef = useRef({
    x: meta.petSpawnX,
    y: meta.petSpawnY,
    facing: 'right' as 'left' | 'right',
    state: 'idle' as 'idle' | 'walking' | 'sleeping' | 'happy',
  });
  const pathQueueRef = useRef<WalkPoint[]>([]);
  const pendingHotspotRef = useRef<InteriorHotspotDef | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const petBubbleRef = useRef<{ text: string; until: number } | null>(null);
  const activeEmoteRef = useRef<ActivePlayerEmote | null>(null);
  const playerActionRef = useRef<WorldPlayerActionState | null>(null);
  const vfxRef = useRef<WorldInteractionVfxManager>(new WorldInteractionVfxManager());
  const pendingDialogTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Live prop refs for rAF loop
  const buildingIdRef = useRef<BuildingInteriorId>(buildingId);
  const skyModeRef = useRef<SkyMode>(skyMode);
  const characterRef = useRef<CharacterConfig>(character);
  const petConfigRef = useRef<PetConfig>(pet);
  const hoveredIdRef = useRef<string | null>(hoveredId);
  const modalOpenRef = useRef<boolean>(false);

  buildingIdRef.current = buildingId;
  skyModeRef.current = skyMode;
  characterRef.current = character;
  petConfigRef.current = pet;
  hoveredIdRef.current = hoveredId;
  modalOpenRef.current = Boolean(activeNpcDialog || logbookModalOpen);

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

  const clearPendingDialogTimer = useCallback(() => {
    if (pendingDialogTimerRef.current !== null) {
      window.clearTimeout(pendingDialogTimerRef.current);
      pendingDialogTimerRef.current = null;
    }
  }, []);

  const preActionSafePosRef = useRef<{ x: number; y: number } | null>(null);

  const clearPlayerAction = useCallback(() => {
    clearPendingDialogTimer();
    if (playerActionRef.current !== null) {
      playerActionRef.current = null;
      setPlayerAction(null);
    }
    const col = BUILDING_INTERIOR_COLLISIONS[buildingIdRef.current];
    const av = avatarRef.current;
    if (!isPositionWalkable(av.x, av.y, col)) {
      const saved = preActionSafePosRef.current;
      if (saved && isPositionWalkable(saved.x, saved.y, col)) {
        av.x = saved.x;
        av.y = saved.y;
      } else {
        const safe = findNearestWalkable(av.x, av.y, col, 120);
        if (safe) {
          av.x = safe.x;
          av.y = safe.y;
        }
      }
    }
    preActionSafePosRef.current = null;
  }, [clearPendingDialogTimer]);

  const startPlayerAction = useCallback((next: WorldPlayerActionState) => {
    const col = BUILDING_INTERIOR_COLLISIONS[buildingIdRef.current];
    const av = avatarRef.current;
    if (!playerActionRef.current && isPositionWalkable(av.x, av.y, col)) {
      preActionSafePosRef.current = { x: av.x, y: av.y };
    } else if (!preActionSafePosRef.current) {
      const safe = findNearestWalkable(next.x, next.y, col, 120);
      if (safe) preActionSafePosRef.current = safe;
    }
    playerActionRef.current = next;
    setPlayerAction(next);
  }, []);

  const clearPlayerActionRef = useRef(clearPlayerAction);
  clearPlayerActionRef.current = clearPlayerAction;
  const onExitRef = useRef(onExit);
  onExitRef.current = onExit;

  // Reset spawn & atmosphere when entering a building
  useEffect(() => {
    const nextMeta = BUILDING_INTERIOR_META[buildingId];
    avatarRef.current = {
      x: nextMeta.spawnX,
      y: nextMeta.spawnY,
      facing: buildingId === 'school_interior' ? 'left' : 'right',
      moving: false,
    };
    petRef.current = {
      x: nextMeta.petSpawnX,
      y: nextMeta.petSpawnY,
      facing: buildingId === 'school_interior' ? 'left' : 'right',
      state: 'idle',
    };
    pathQueueRef.current = [];
    pendingHotspotRef.current = null;
    keysRef.current.clear();
    petBubbleRef.current = null;
    clearPendingDialogTimer();
    playerActionRef.current = null;
    setPlayerAction(null);
    setActiveNpcDialog(null);
    setLogbookModalOpen(false);
    setHoveredId(null);
    setNearbyId(null);
    setEmoteBarOpen(false);
    vfxRef.current.clear();
    showToast(nextMeta.welcomeToast);

    if (!worldBgmEngine.getStatus().muted) {
      worldBgmEngine.playZone(nextMeta.bgmZone);
    }

    const el = stageScrollRef.current;
    if (el) {
      const raf = window.requestAnimationFrame(() => {
        if (el.scrollWidth > el.clientWidth) {
          el.scrollLeft = Math.round((el.scrollWidth - el.clientWidth) * 0.5);
        }
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [buildingId, showToast, clearPendingDialogTimer]);

  // Sync unified Honey Coins & BGM state
  useEffect(() => {
    const unsubBgm = worldBgmEngine.subscribe((st) => setBgmStatus(st));
    const syncCoins = () => setCoins(getTownHoneyCoins());
    window.addEventListener('dongdong:coins-changed', syncCoins);
    const timer = window.setInterval(syncCoins, 2500);
    return () => {
      unsubBgm();
      window.removeEventListener('dongdong:coins-changed', syncCoins);
      window.clearInterval(timer);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (pendingDialogTimerRef.current !== null) window.clearTimeout(pendingDialogTimerRef.current);
    };
  }, []);

  // Trigger physical interaction or NPC dialogue when arriving at a hotspot
  const activateHotspot = useCallback(
    (spot: InteriorHotspotDef) => {
      setEmoteBarOpen(false);
      clearPendingDialogTimer();
      const curBuilding = buildingIdRef.current;
      const now = performance.now();

      // 1. Exit Door -> step right back outside!
      if (spot.kind === 'exit' || spot.id === 'exitDoor') {
        soundEngine.playDoorOpen();
        onExitRef.current();
        return;
      }

      // 2. Interior-Exclusive Furry NPC -> Physical High-Five + Daily Honey-Coin Gift + Dialog!
      if (spot.kind === 'npc' && spot.npcId) {
        const npc = BUILDING_INTERIOR_NPCS[curBuilding].find((n) => n.id === spot.npcId);
        if (!npc) return;

        const facingNpc: 'left' | 'right' = spot.walkX <= npc.x ? 'right' : 'left';
        soundEngine.playJump();
        startPlayerAction({
          kind: 'pet_cuddle',
          x: spot.walkX,
          y: spot.walkY,
          facing: facingNpc,
          startedAt: now,
          durationMs: 760,
          label: `${npc.emoji} 与${npc.shortName}热情击掌打招呼`,
          propId: npc.id,
        });
        vfxRef.current.spawnHeartBurst(npc.x, npc.y - 16, 7, `${npc.emoji} ${npc.shortName}：欢迎光临～`);
        koiRef.current?.burst(npc.x / INTERIOR_W, (npc.y - 20) / INTERIOR_H, npc.accent, {
          count: 14,
          withPaw: true,
        });

        const gift = claimInteriorNpcDailyGift(npc.id, npc.dailyGiftCoins);
        setCoins(gift.coinsTotal);
        if (gift.granted) {
          soundEngine.playSecretUnlock();
          vfxRef.current.spawnSparkBurst(npc.x, npc.y - 26, '#fde047', 12, `🍯 +${gift.coinsEarned} 问候见面礼！`);
        }

        const prevCursor = npcLineCursorRef.current[npc.id] ?? -1;
        const text =
          prevCursor < 0
            ? npc.greeting
            : npc.lines[prevCursor % npc.lines.length]!;
        npcLineCursorRef.current[npc.id] = prevCursor + 1;

        pendingDialogTimerRef.current = window.setTimeout(() => {
          pendingDialogTimerRef.current = null;
          setActiveNpcDialog({
            npc,
            text,
            dailyGiftEarned: gift.granted ? gift.coinsEarned : 0,
            lineIdx: Math.max(0, prevCursor),
          });
        }, 380);
        return;
      }

      // 3. Per-Building Bespoke Physical Props!
      if (curBuilding === 'barn') {
        if (spot.id === 'hayBale') {
          soundEngine.playClick();
          startPlayerAction({
            kind: 'sit',
            x: 96,
            y: 258,
            facing: 'right',
            startedAt: now,
            label: '🌾 坐软绵绵干草垛小憩',
            propId: 'hayBale',
          });
          vfxRef.current.spawnSparkBurst(96, 236, '#facc15', 10, '🌾 软绵绵的干草散发太阳香气～');
          return;
        }
        if (spot.id === 'milkBucket') {
          const res = claimDailyActivityReward('barn_milk' as DailyCozyActivityId, 6, 2);
          setCoins(res.coinsTotal);
          soundEngine.playHeal();
          startPlayerAction({
            kind: 'pet_cuddle',
            x: 500,
            y: 256,
            facing: 'right',
            startedAt: now,
            durationMs: 900,
            label: '🥛 挤鲜奶与手打奶油中！',
            propId: 'milkBucket',
          });
          const pill = res.granted
            ? `🥛 鲜奶奶油打好啦！+${res.coinsEarned}🍯 (${res.usedToday}/${res.dailyLimit})`
            : '🥛 香浓奶油打好啦！（今日奖励已领完）';
          vfxRef.current.spawnSparkBurst(548, 224, '#e0f2fe', 14, pill);
          if (res.granted) {
            koiRef.current?.burst(548 / INTERIOR_W, 224 / INTERIOR_H, '#fde047', { count: 16 });
          }
          return;
        }
        if (spot.id === 'barnCow') {
          soundEngine.playJump();
          startPlayerAction({
            kind: 'pet_cuddle',
            x: 246,
            y: 236,
            facing: 'right',
            startedAt: now,
            durationMs: 850,
            label: '🐮 摸摸黑白花牛与小绵羊',
            propId: 'barnCow',
          });
          vfxRef.current.spawnHeartBurst(246, 184, 10, '🐮 哞～🐑 咩～开心甩尾巴！');
          return;
        }
      }

      if (curBuilding === 'windmill') {
        if (spot.id === 'millstone') {
          const res = claimDailyActivityReward('windmill_grind' as DailyCozyActivityId, 6, 2);
          setCoins(res.coinsTotal);
          soundEngine.playSecretUnlock();
          startPlayerAction({
            kind: 'shake_tree',
            x: 228,
            y: 274,
            facing: 'right',
            startedAt: now,
            durationMs: 920,
            label: '⚙️ 推动青石磨盘研磨金小麦！',
            propId: 'millstone',
          });
          const pill = res.granted
            ? `🌾 磨出香喷喷金面粉！+${res.coinsEarned}🍯 (${res.usedToday}/${res.dailyLimit})`
            : '🌾 石磨轰隆转动，麦香四溢！（今日奖励已领完）';
          vfxRef.current.spawnSparkBurst(228, 218, '#fde047', 16, pill);
          if (res.granted) {
            koiRef.current?.burst(228 / INTERIOR_W, 218 / INTERIOR_H, '#facc15', { count: 18 });
          }
          return;
        }
        if (spot.id === 'lookoutWindow') {
          soundEngine.playClick();
          startPlayerAction({
            kind: 'telescope_peek',
            x: 388,
            y: 234,
            facing: 'right',
            startedAt: now,
            label: '🪟 凭窗远眺绒谷田野与旋转风帆',
            propId: 'lookoutWindow',
          });
          vfxRef.current.spawnFeedbackPill(388, 174, '🌬️ 清风拂面，满目绒谷翠野～', '#7dd3fc');
          return;
        }
        if (spot.id === 'millBench') {
          soundEngine.playClick();
          startPlayerAction({
            kind: 'sit',
            x: 98,
            y: 282,
            facing: 'right',
            startedAt: now,
            label: '🪑 坐面粉袋旁长凳听齿轮滴答',
            propId: 'millBench',
          });
          vfxRef.current.spawnFeedbackPill(98, 240, '⚙️ 咔哒、咔哒……齿轮节拍好解压～', '#fde047');
          return;
        }
      }

      if (curBuilding === 'school_interior') {
        if (spot.id === 'studentDesk') {
          soundEngine.playClick();
          startPlayerAction({
            kind: 'sit',
            x: 286,
            y: 272,
            facing: 'right',
            startedAt: now,
            label: '📖 坐进课桌静心温习功课',
            secondaryLabel: onTriggerSpecial ? '📖 重温学园副本' : undefined,
            propId: 'studentDesk',
          });
          vfxRef.current.spawnFeedbackPill(286, 232, '✏️ 翻开笔记，午后自习专注力 +100%！', '#7dd3fc');
          return;
        }
        if (spot.id === 'chalkboard') {
          chalkFoxDrawnRef.current = true;
          soundEngine.playSecretUnlock();
          startPlayerAction({
            kind: 'bell_ring',
            x: 312,
            y: 230,
            facing: 'right',
            startedAt: now,
            durationMs: 850,
            label: '🖍️ 在黑板画一只小狐狸简笔画！',
            propId: 'chalkboard',
          });
          vfxRef.current.spawnSparkBurst(368, 144, '#fef08a', 14, '🦊 嚓嚓～黑板角落多了一只可爱小狐狸！');
          return;
        }
        if (spot.id === 'waterDispenser') {
          soundEngine.playHeal();
          startPlayerAction({
            kind: 'sip_tea',
            x: 484,
            y: 244,
            facing: 'left',
            startedAt: now,
            label: '💧 接一杯温开水润润喉',
            propId: 'waterDispenser',
            cupColor: '#e0f2fe',
          });
          vfxRef.current.spawnFeedbackPill(484, 204, '💧 咕噜咕噜～课间补充水分真舒服！', '#67e8f9');
          return;
        }
      }

      if (curBuilding === 'zhaosheng_interior') {
        if (spot.id === 'velvetSofa') {
          soundEngine.playClick();
          startPlayerAction({
            kind: 'sit',
            x: 98,
            y: 282,
            facing: 'right',
            startedAt: now,
            label: '🛋️ 落座晶辉大堂丝绒沙发',
            secondaryLabel: onTriggerSpecial ? '🎬 进入昭盛剧情' : undefined,
            propId: 'velvetSofa',
          });
          vfxRef.current.spawnFeedbackPill(98, 240, '✨ 水晶吊灯光影轻拂，从容优雅～', '#e9d5ff');
          return;
        }
        if (spot.id === 'espressoBar') {
          soundEngine.playHeal();
          startPlayerAction({
            kind: 'sip_tea',
            x: 486,
            y: 274,
            facing: 'right',
            startedAt: now,
            label: '☕ 品尝现磨黑巧美式咖啡',
            propId: 'espressoBar',
            cupColor: '#451a03',
          });
          vfxRef.current.spawnFeedbackPill(486, 232, '☕ 丝滑微苦带黑巧回甘，精神焕发！', '#fde68a');
          return;
        }
        if (spot.id === 'holoCrest') {
          soundEngine.playSecretUnlock();
          startPlayerAction({
            kind: 'bell_ring',
            x: 320,
            y: 284,
            facing: 'right',
            startedAt: now,
            durationMs: 850,
            label: '💠 轻触全息集团徽章底座！',
            propId: 'holoCrest',
          });
          vfxRef.current.spawnSparkBurst(320, 214, '#38bdf8', 16, '💠 青金全息星芒绚丽绽放！');
          koiRef.current?.burst(320 / INTERIOR_W, 214 / INTERIOR_H, '#38bdf8', { count: 16 });
          return;
        }
      }

      if (curBuilding === 'seaside_cafe') {
        if (spot.id === 'cafeStool') {
          const res = claimDailyActivityReward('seaside_latte' as DailyCozyActivityId, 8, 2);
          setCoins(res.coinsTotal);
          soundEngine.playHeal();
          startPlayerAction({
            kind: 'sip_tea',
            x: 144,
            y: 260,
            facing: 'right',
            startedAt: now,
            label: '☕ 吧台细品海盐焦糖拿铁',
            propId: 'cafeStool',
            cupColor: '#fef3c7',
          });
          const pill = res.granted
            ? `☕ 海盐焦糖拿铁真治愈！+${res.coinsEarned}🍯 (${res.usedToday}/${res.dailyLimit})`
            : '☕ 绵密奶泡配窗外海浪，太惬意啦～';
          vfxRef.current.spawnFeedbackPill(144, 218, pill, '#7dd3fc');
          if (res.granted) {
            koiRef.current?.burst(144 / INTERIOR_W, 238 / INTERIOR_H, '#22d3ee', { count: 16 });
          }
          return;
        }
        if (spot.id === 'cafeVinyl') {
          soundEngine.playJump();
          startPlayerAction({
            kind: 'dance_groove',
            x: 496,
            y: 274,
            facing: 'right',
            startedAt: now,
            label: '🎵 伴着海风爵士黑胶轻松摇摆',
            propId: 'cafeVinyl',
          });
          vfxRef.current.spawnFeedbackPill(496, 224, '🎷 慵懒海岸爵士响起，跟着节拍摇摆～', '#f472b6');
          return;
        }
        if (spot.id === 'pastryCase') {
          soundEngine.playHeal();
          startPlayerAction({
            kind: 'pet_cuddle',
            x: 302,
            y: 266,
            facing: 'right',
            startedAt: now,
            durationMs: 850,
            label: '🥐 闻一闻刚出炉的黄油可颂',
            propId: 'pastryCase',
          });
          vfxRef.current.spawnSparkBurst(302, 194, '#fbbf24', 14, '🥐 酥脆黄油与浆果挞香气扑鼻而来✨');
          return;
        }
      }

      if (curBuilding === 'lighthouse_interior') {
        if (spot.id === 'keeperChair') {
          soundEngine.playClick();
          startPlayerAction({
            kind: 'sit',
            x: 96,
            y: 278,
            facing: 'right',
            startedAt: now,
            label: '🪑 坐灯塔守夜扶手椅听海涛',
            propId: 'keeperChair',
          });
          vfxRef.current.spawnFeedbackPill(96, 236, '🌊 提灯暖光摇曳，听远海潮汐声～', '#fda4af');
          return;
        }
        if (spot.id === 'lighthouseTelescope') {
          soundEngine.playSecretUnlock();
          startPlayerAction({
            kind: 'telescope_peek',
            x: 212,
            y: 236,
            facing: 'left',
            startedAt: now,
            label: '🔭 透过黄铜望远镜眺望雾海航线',
            propId: 'lighthouseTelescope',
          });
          vfxRef.current.spawnSparkBurst(210, 174, '#7dd3fc', 12, '🔭 雾海深处闪过一抹金色航标微光✨');
          return;
        }
        if (spot.id === 'nauticalTable') {
          soundEngine.playSecretUnlock();
          startPlayerAction({
            kind: 'bell_ring',
            x: 338,
            y: 290,
            facing: 'right',
            startedAt: now,
            durationMs: 720,
            label: '🧭 翻阅《雾海守夜人航海志》',
            propId: 'nauticalTable',
          });
          vfxRef.current.spawnSparkBurst(356, 244, '#fde047', 16, '🧭 泛黄海图泛起星穹金辉！');
          pendingDialogTimerRef.current = window.setTimeout(() => {
            pendingDialogTimerRef.current = null;
            setLogbookModalOpen(true);
          }, 360);
        }
      }

      if (curBuilding === 'fortress_interior') {
        if (spot.id === 'bunkerStove') {
          const res = claimDailyActivityReward('fortress_soup' as DailyCozyActivityId, 8, 2);
          setCoins(res.coinsTotal);
          soundEngine.playHeal();
          startPlayerAction({
            kind: 'warm_hands',
            x: 482,
            y: 274,
            facing: 'right',
            startedAt: now,
            label: '🔥 铁炉烤手煮热汤',
            propId: 'bunkerStove',
          });
          const pill = res.granted
            ? `🍲 铜壶热汤暖进心坎！+${res.coinsEarned}🍯 (${res.usedToday}/${res.dailyLimit})`
            : '🔥 铸铁炉火噼啪作响，双手暖烘烘～';
          vfxRef.current.spawnSparkBurst(534, 224, '#fb923c', 14, pill);
          if (res.granted) {
            koiRef.current?.burst(534 / INTERIOR_W, 224 / INTERIOR_H, '#fb923c', { count: 16 });
          }
          return;
        }
        if (spot.id === 'radarMonitor') {
          soundEngine.playSecretUnlock();
          startPlayerAction({
            kind: 'telescope_peek',
            x: 292,
            y: 238,
            facing: 'right',
            startedAt: now,
            label: '📡 检查外围警戒雷达',
            secondaryLabel: onTriggerSpecial ? '🛡️ 进入末世剧情' : undefined,
            propId: 'radarMonitor',
          });
          vfxRef.current.spawnSparkBurst(292, 146, '#34d399', 16, '📡 警戒雷达扫描正常，太阳能蓄电满格！');
          koiRef.current?.burst(292 / INTERIOR_W, 146 / INTERIOR_H, '#34d399', { count: 16 });
          return;
        }
        if (spot.id === 'bunkerBench') {
          soundEngine.playClick();
          startPlayerAction({
            kind: 'sit',
            x: 104,
            y: 278,
            facing: 'right',
            startedAt: now,
            label: '🛋️ 坐毛毯长凳整理物资清单',
            propId: 'bunkerBench',
          });
          vfxRef.current.spawnFeedbackPill(104, 236, '📋 桃子罐头与净水齐备，安全感满满～', '#a7f3d0');
          return;
        }
      }

      if (curBuilding === 'ramen_interior') {
        if (spot.id === 'ramenStool') {
          const res = claimDailyActivityReward('market_ramen' as DailyCozyActivityId, 8, 2);
          setCoins(res.coinsTotal);
          soundEngine.playHeal();
          startPlayerAction({
            kind: 'sip_tea',
            x: 152,
            y: 260,
            facing: 'right',
            startedAt: now,
            label: '🍜 吧台嗦热腾腾豚骨拉面',
            propId: 'ramenStool',
            cupColor: '#fef3c7',
          });
          const pill = res.granted
            ? `🍜 豚骨浓汤配溏心蛋太香啦！+${res.coinsEarned}🍯 (${res.usedToday}/${res.dailyLimit})`
            : '🍜 热腾腾的豚骨拉面暖胃又治愈～';
          vfxRef.current.spawnFeedbackPill(152, 218, pill, '#fde68a');
          if (res.granted) {
            koiRef.current?.burst(152 / INTERIOR_W, 238 / INTERIOR_H, '#fb923c', { count: 16 });
          }
          return;
        }
        if (spot.id === 'bobaCounter') {
          soundEngine.playSecretUnlock();
          startPlayerAction({
            kind: 'shake_tree',
            x: 336,
            y: 264,
            facing: 'right',
            startedAt: now,
            durationMs: 880,
            label: '🧋 摇一杯黑糖波霸珍珠奶茶！',
            propId: 'bobaCounter',
          });
          vfxRef.current.spawnSparkBurst(336, 194, '#f59e0b', 16, '🧋 沙沙摇匀！琥珀黑糖波霸奶茶出杯✨');
          koiRef.current?.burst(336 / INTERIOR_W, 194 / INTERIOR_H, '#fbbf24', { count: 16 });
          return;
        }
        if (spot.id === 'lanternCorner') {
          soundEngine.playJump();
          startPlayerAction({
            kind: 'dance_groove',
            x: 492,
            y: 274,
            facing: 'right',
            startedAt: now,
            label: '🎵 听着夜市轻音乐随节拍摇摆',
            propId: 'lanternCorner',
          });
          vfxRef.current.spawnFeedbackPill(492, 224, '🏮 红灯笼轻晃配夜市旋律，心情飞扬～', '#f472b6');
          return;
        }
      }
    },
    [clearPendingDialogTimer, onTriggerSpecial, startPlayerAction]
  );

  const activateHotspotRef = useRef(activateHotspot);
  activateHotspotRef.current = activateHotspot;

  const handleSecondaryAction = useCallback(() => {
    const act = playerActionRef.current;
    if (!act || !onTriggerSpecial) return;
    soundEngine.playSecretUnlock();
    if (act.propId === 'studentDesk') {
      onTriggerSpecial('school_story');
    } else if (act.propId === 'velvetSofa') {
      onTriggerSpecial('zhaosheng_story');
    } else if (act.propId === 'radarMonitor') {
      onTriggerSpecial('fortress_story');
    }
  }, [onTriggerSpecial]);

  const handleHotspotClick = (spot: InteriorHotspotDef, immediate = false) => {
    if (activeNpcDialog || logbookModalOpen) return;
    const av = avatarRef.current;
    const dist = Math.hypot(av.x - spot.walkX, av.y - spot.walkY);
    if (immediate || dist < 56) {
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
      activateHotspot(spot);
      return;
    }
    clearPlayerAction();
    const path = computeWalkPath(av.x, av.y, spot.walkX, spot.walkY, collisionMap, 8);
    pathQueueRef.current = path.length > 0 ? path : [{ x: spot.walkX, y: spot.walkY }];
    pendingHotspotRef.current = spot;
    soundEngine.playClick();
  };

  // Keyboard WASD/Arrows + E/Enter interact + ESC stand-up / close / exit!
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.key === 'Escape') {
        if (modalOpenRef.current) {
          setActiveNpcDialog(null);
          setLogbookModalOpen(false);
        } else if (playerActionRef.current) {
          soundEngine.playClick();
          clearPlayerActionRef.current();
        } else {
          soundEngine.playDoorOpen();
          onExitRef.current();
        }
        return;
      }

      if (modalOpenRef.current) return;

      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
        clearPlayerActionRef.current();
        keysRef.current.add(k);
        pathQueueRef.current = [];
        pendingHotspotRef.current = null;
      } else if (k === 'e' || k === 'enter') {
        const av = avatarRef.current;
        const spots = BUILDING_INTERIOR_HOTSPOTS[buildingIdRef.current];
        let closest: InteriorHotspotDef | null = null;
        let best = 74;
        for (const sp of spots) {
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

  // Main 60fps Koi-Density Native 1280×720 Render & Physics Loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let nearAccum = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const curId = buildingIdRef.current;
      const curCol = BUILDING_INTERIOR_COLLISIONS[curId];
      const curSpots = BUILDING_INTERIOR_HOTSPOTS[curId];
      const curMeta = BUILDING_INTERIOR_META[curId];
      const av = avatarRef.current;
      const pt = petRef.current;

      // Expire timed physical actions
      const curAct = playerActionRef.current;
      if (curAct?.durationMs !== undefined && now - curAct.startedAt >= curAct.durationMs) {
        playerActionRef.current = null;
        setPlayerAction(null);
      }
      const activeAction = playerActionRef.current;

      // Movement & A* pathing
      if (activeAction) {
        av.x = activeAction.x;
        av.y = activeAction.y;
        av.facing = activeAction.facing;
        av.moving = false;
      } else if (!modalOpenRef.current) {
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
          const moved = moveWithCollision(av.x, av.y, (vx / len) * speed, (vy / len) * speed, curCol);
          av.x = moved.x;
          av.y = moved.y;
          av.moving = moved.moved;
          if (vx < 0) av.facing = 'left';
          if (vx > 0) av.facing = 'right';
        } else if (pathQueueRef.current.length > 0) {
          const wp = pathQueueRef.current[0]!;
          const dx = wp.x - av.x;
          const dy = wp.y - av.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 4) {
            av.x = wp.x;
            av.y = wp.y;
            pathQueueRef.current.shift();
            av.moving = pathQueueRef.current.length > 0;
            if (pathQueueRef.current.length === 0 && pendingHotspotRef.current) {
              const spot = pendingHotspotRef.current;
              pendingHotspotRef.current = null;
              activateHotspotRef.current(spot);
            }
          } else {
            const speed = Math.min(dist, 128 * dt);
            const moved = moveWithCollision(
              av.x,
              av.y,
              (dx / dist) * speed,
              (dy / dist) * speed,
              curCol
            );
            av.x = moved.x;
            av.y = moved.y;
            av.moving = moved.moved;
            if (dx < -0.5) av.facing = 'left';
            if (dx > 0.5) av.facing = 'right';
            if (!moved.moved) {
              pathQueueRef.current.shift();
              if (pathQueueRef.current.length === 0 && pendingHotspotRef.current) {
                const spot = pendingHotspotRef.current;
                pendingHotspotRef.current = null;
                if (Math.hypot(av.x - spot.walkX, av.y - spot.walkY) < 92) {
                  activateHotspotRef.current(spot);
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

      // Smooth companion pet follow
      const targetPetX = av.x + (av.facing === 'right' ? -26 : 26);
      const targetPetY = av.y + 4;
      const pdx = targetPetX - pt.x;
      const pdy = targetPetY - pt.y;
      const pdist = Math.hypot(pdx, pdy);
      if (pdist > 10) {
        const pStep = Math.min(pdist, 92 * dt);
        pt.x = Math.max(36, Math.min(INTERIOR_W - 36, pt.x + (pdx / pdist) * pStep));
        pt.y = Math.max(curMeta.walkFloorMinY, Math.min(INTERIOR_H - 16, pt.y + (pdy / pdist) * pStep));
        pt.facing = pdx < 0 ? 'left' : 'right';
        pt.state = 'walking';
      } else {
        pt.state = petBubbleRef.current && now < petBubbleRef.current.until ? 'happy' : 'idle';
      }

      // Periodic nearby hotspot highlight check
      nearAccum += dt;
      if (nearAccum >= 0.14) {
        nearAccum = 0;
        let near: string | null = null;
        let best = 66;
        for (const sp of curSpots) {
          const d = Math.hypot(av.x - sp.walkX, av.y - sp.walkY);
          if (d < best) {
            best = d;
            near = sp.id;
          }
        }
        setNearbyId((prev) => (prev === near ? prev : near));
      }

      if (activeEmoteRef.current && now >= activeEmoteRef.current.expiresAt) {
        activeEmoteRef.current = null;
      }
      const bubbleText =
        petBubbleRef.current && now < petBubbleRef.current.until ? petBubbleRef.current.text : null;

      vfxRef.current.update(dt, activeAction);

      // Render 2× native 1280×720 pixel art canvas
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(2, 0, 0, 2, 0, 0);
          renderBuildingInteriorScene(ctx, {
            buildingId: curId,
            timeMs: now,
            skyMode: skyModeRef.current,
            playerX: av.x,
            playerY: av.y,
            playerFacing: av.facing,
            playerMoving: av.moving,
            character: characterRef.current,
            petX: pt.x,
            petY: pt.y,
            petFacing: pt.facing,
            petState: pt.state,
            pet: petConfigRef.current,
            petBubbleText: bubbleText,
            activeEmote: activeEmoteRef.current,
            hoveredId: hoveredIdRef.current,
            playerAction: activeAction,
            chalkFoxDrawn: chalkFoxDrawnRef.current,
          });
          ctx.save();
          ctx.imageSmoothingEnabled = false;
          vfxRef.current.render(ctx, now / 1000);
          ctx.restore();
        }
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Click-to-walk on room floor + pat companion pet
  const handleGroundClick = (e: React.MouseEvent<SVGRectElement>) => {
    if (activeNpcDialog || logbookModalOpen) return;
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const r = svg.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * INTERIOR_W;
    const y = ((e.clientY - r.top) / r.height) * INTERIOR_H;

    // Pat pet!
    const pt = petRef.current;
    if (Math.hypot(x - pt.x, y - (pt.y - 10)) < 22) {
      soundEngine.playCatMeow();
      const lines = meta.petLines;
      petBubbleRef.current = {
        text: lines[Math.floor(Math.random() * lines.length)]!,
        until: performance.now() + 3400,
      };
      vfxRef.current.spawnHeartBurst(pt.x, pt.y, 6, '💕 摸摸头～');
      koiRef.current?.burst(x / INTERIOR_W, y / INTERIOR_H, '#f472b6', { count: 14, withPaw: true });
      return;
    }

    // Auto stand-up on empty-floor click!
    clearPlayerAction();
    const tx = Math.max(36, Math.min(INTERIOR_W - 36, x));
    const ty = Math.max(meta.walkFloorMinY, Math.min(INTERIOR_H - 16, y));
    pendingHotspotRef.current = null;
    const av = avatarRef.current;
    const path = computeWalkPath(av.x, av.y, tx, ty, collisionMap, 8);
    if (path.length > 0) {
      pathQueueRef.current = path;
    }
  };

  const triggerEmote = (id: PlayerEmoteId) => {
    soundEngine.playClick();
    const now = performance.now();
    activeEmoteRef.current = {
      id,
      startedAt: now,
      expiresAt: now + PLAYER_EMOTE_DURATION_MS,
    };
    setEmoteBarOpen(false);
  };

  const cycleNpcLine = () => {
    if (!activeNpcDialog) return;
    soundEngine.playClick();
    const nextIdx = (activeNpcDialog.lineIdx + 1) % activeNpcDialog.npc.lines.length;
    setActiveNpcDialog({
      ...activeNpcDialog,
      text: activeNpcDialog.npc.lines[nextIdx]!,
      lineIdx: nextIdx,
    });
  };

  const musicOn = !bgmStatus.muted && bgmStatus.playing;

  // Hide prop tag while seated/sipping so floating labels NEVER cover the seated character's face!
  // Also skip static overhead SVG tags for NPCs (they already have a crisp canvas nameplate below
  // their feet) unless hovered or nearby so there is never duplicate floating text!
  const visibleTags = hotspots.filter((sp) => {
    if (
      playerAction?.propId === sp.id &&
      (playerAction.kind === 'sit' ||
        playerAction.kind === 'sip_tea' ||
        playerAction.kind === 'warm_hands' ||
        playerAction.kind === 'telescope_peek' ||
        playerAction.kind === 'dance_groove')
    ) {
      return false;
    }
    const isHover = hoveredId === sp.id;
    const isNear = nearbyId === sp.id;
    if (sp.kind === 'npc') {
      return isHover || isNear;
    }
    return showAllTags || isHover || isNear;
  });

  return (
    <div
      className="game-no-select relative h-full w-full overflow-hidden"
      style={{ backgroundColor: meta.bgHex }}
    >
      {/* ========== RESPONSIVE 16:9 STAGE (DESKTOP/TABLET/LANDSCAPE ZERO-CROP + PORTRAIT PAN) ========== */}
      <div
        ref={stageScrollRef}
        className="no-scrollbar touch-pan-x-smooth relative flex h-full w-full items-center overflow-x-auto overflow-y-hidden md:justify-center md:overflow-hidden [@media(orientation:landscape)]:justify-center [@media(orientation:landscape)]:overflow-hidden"
      >
        <div
          className={`relative aspect-video h-full shrink-0 md:h-auto md:w-[min(100vw,calc(100dvh*16/9))] md:border-y ${meta.borderClass} md:shadow-[0_0_32px_rgba(0,0,0,0.7)] [@media(orientation:landscape)]:h-auto [@media(orientation:landscape)]:w-[min(100vw,calc(100dvh*16/9))]`}
        >
          <canvas
            ref={canvasRef}
            width={INTERIOR_W * 2}
            height={INTERIOR_H * 2}
            className="pixel-art block h-full w-full"
            style={{ imageRendering: 'pixelated' }}
          />

          {/* Interactive 640×360 SVG Hitboxes & Floating Tags */}
          <svg
            viewBox="0 0 640 360"
            preserveAspectRatio="none"
            className="game-no-select absolute inset-0 h-full w-full"
          >
            {/* Walkable indoor floor + pet pat target */}
            <rect
              x="0"
              y="214"
              width="640"
              height="146"
              fill="transparent"
              onClick={handleGroundClick}
              className="cursor-pointer"
            />

            {/* Hotspot Hitboxes (Props, Interior NPCs, Exit Door) */}
            {hotspots.map((sp) => (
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

            {/* Floating Compact SVG Tags (auto-hidden when seated/sipping on that prop!) */}
            {visibleTags.map((sp) => {
              const isNear = nearbyId === sp.id;
              const isHover = hoveredId === sp.id;
              const isFocused = isHover || (!hoveredId && isNear);
              const useDetail = isFocused && (!showAllTags || sp.kind === 'npc');
              const titleText = useDetail ? `${sp.emoji} ${sp.label}` : `${sp.emoji}${sp.shortLabel}`;
              const hintText = isNear ? '按 E / 点击互动' : sp.subLabel;

              const titleFs = useDetail ? 6.2 : 5.4;
              const hintFs = 4.6;
              const boxW = Math.min(
                useDetail ? 116 : 68,
                Math.max(
                  measureCompactTagWidth(titleText, titleFs),
                  useDetail ? measureCompactTagWidth(hintText, hintFs) : 0
                )
              );
              const boxH = useDetail ? 17.5 : 11.2;
              const cx = Math.max(boxW / 2 + 5, Math.min(INTERIOR_W - boxW / 2 - 5, sp.tagX));
              const ty = Math.max(6, Math.min(INTERIOR_H - boxH - 6, sp.tagY));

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
                    fill="#080c18"
                    opacity="0.58"
                  />
                  <rect
                    x={cx - boxW / 2}
                    y={ty}
                    width={boxW}
                    height={boxH}
                    rx="3"
                    fill="#14182b"
                    fillOpacity={isFocused ? '0.96' : '0.86'}
                    stroke={isFocused ? sp.accent : meta.accentHex}
                    strokeWidth={isFocused ? '1.05' : '0.65'}
                  />
                  <polygon
                    points={`${cx - 2.3},${ty + boxH} ${cx + 2.3},${ty + boxH} ${cx},${ty + boxH + 2.7}`}
                    fill={isFocused ? sp.accent : meta.accentHex}
                  />
                  <text
                    x={cx}
                    y={ty + (useDetail ? 7.6 : 7.5)}
                    textAnchor="middle"
                    fontSize={titleFs}
                    fontWeight="800"
                    fill="#fef9c3"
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
                      fill={isNear ? '#67e8f9' : '#cbd5e1'}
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

      {/* ========== BOTTOM-CENTER PHYSICAL ACTION PILL ========== */}
      {!activeNpcDialog && !logbookModalOpen && playerAction && (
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

      {/* ========== WELCOME / FEEDBACK TOAST BANNER ========== */}
      {toastMsg && !playerAction && !activeNpcDialog && !logbookModalOpen && (
        <div className="pointer-events-none fixed bottom-4 left-1/2 z-30 w-[min(92vw,480px)] -translate-x-1/2">
          <div className="stardew-wood rounded-xl px-3.5 py-2 text-center text-xs font-black text-[#3d2210] shadow-xl">
            {toastMsg}
          </div>
        </div>
      )}

      {/* ========== MOBILE COMPACT TOP HUD (< 768px) ========== */}
      <div className="fixed top-[max(0.5rem,env(safe-area-inset-top))] right-2 left-2 z-20 flex flex-col gap-1.5 md:hidden">
        <div className="stardew-wood flex items-center justify-between gap-1 rounded-xl px-1.5 py-1.5 shadow-lg">
          <button
            type="button"
            onClick={() => {
              soundEngine.playDoorOpen();
              onExit();
            }}
            className="stardew-btn inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg px-2.5 text-[11px] font-black whitespace-nowrap"
          >
            <DoorOpen className="h-3.5 w-3.5 shrink-0 text-emerald-800" />
            <span>🚪 走出建筑</span>
          </button>

          {onOpenMap && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onOpenMap();
              }}
              className="stardew-btn inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg px-2 text-[11px] font-black whitespace-nowrap"
            >
              <MapIcon className="h-3.5 w-3.5 shrink-0 text-amber-800" />
              <span>地图</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setShowAllTags((v) => !v);
            }}
            className={`stardew-btn inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg px-2 text-[11px] font-black whitespace-nowrap ${
              showAllTags ? 'ring-2 ring-amber-600' : ''
            }`}
          >
            <Compass className="h-3.5 w-3.5 shrink-0 text-amber-800" />
            <span>{showAllTags ? '隐藏标签' : '显示标签'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setEmoteBarOpen((v) => !v);
            }}
            aria-label="角色表情"
            className="stardew-btn inline-flex min-h-[38px] items-center justify-center rounded-lg px-2 text-[11px] font-black"
          >
            <Smile className="h-4 w-4 text-amber-800" />
          </button>
        </div>

        <div className="pointer-events-none flex items-center justify-between px-0.5">
          <div className="pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border border-amber-300/60 bg-[#14172b]/92 px-2.5 py-0.5 text-[11px] font-black text-amber-200 shadow-sm">
            <span>
              {meta.emoji} {meta.shortName}
            </span>
            <span className="opacity-40">|</span>
            <span>🍯 {coins}</span>
          </div>
          <div className="pointer-events-auto inline-flex items-center gap-1 rounded-lg border border-slate-500/50 bg-[#14172b]/88 px-2 py-0.5 text-[10px] font-bold text-slate-200">
            <span>专属常驻：{npcs.map((n) => `${n.emoji}${n.shortName}`).join(' · ')}</span>
          </div>
        </div>
      </div>

      {/* ========== DESKTOP TOP-LEFT HUD (>= 768px) ========== */}
      <div className="stardew-wood fixed top-3.5 left-3.5 z-20 hidden items-center gap-1.5 rounded-xl px-2 py-1.5 md:flex">
        <button
          type="button"
          onClick={() => {
            soundEngine.playDoorOpen();
            onExit();
          }}
          className="stardew-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-black"
        >
          <DoorOpen className="h-3.5 w-3.5 text-emerald-800" />
          <span>🚪 走出建筑 · {meta.returnZoneLabel}</span>
        </button>

        {onOpenMap && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onOpenMap();
            }}
            className="stardew-btn inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-black"
          >
            <MapIcon className="h-3.5 w-3.5 text-amber-800" />
            <span>世界地图</span>
          </button>
        )}

        <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-700/40 bg-[#451a03]/10 px-2 py-1 text-xs font-black whitespace-nowrap text-[#3d2210]">
          <span>
            {meta.emoji} {meta.name}
          </span>
          <span className="opacity-35">|</span>
          <span className="text-amber-900">🍯 {coins}</span>
        </span>
      </div>

      {/* ========== DESKTOP TOP-RIGHT HUD (>= 768px) ========== */}
      <div className="stardew-wood fixed top-3.5 right-3.5 z-20 hidden items-center gap-1.5 rounded-xl px-2 py-1.5 md:flex">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setShowAllTags((v) => !v);
          }}
          className={`stardew-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-black ${
            showAllTags ? 'ring-2 ring-amber-600' : ''
          }`}
        >
          <Compass className="h-3.5 w-3.5 text-amber-800" />
          <span>{showAllTags ? '隐藏标签' : '显示标签'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setEmoteBarOpen((v) => !v);
          }}
          className="stardew-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-black"
        >
          <Smile className="h-3.5 w-3.5 text-amber-800" />
          <span>表情</span>
        </button>

        <button
          type="button"
          onClick={() => {
            worldBgmEngine.unlock();
            worldBgmEngine.toggleMute();
          }}
          title={musicOn ? '静音背景音乐' : '开启背景音乐'}
          className="stardew-btn flex h-8 w-8 items-center justify-center rounded-lg"
        >
          {musicOn ? (
            <Music className="h-3.5 w-3.5 text-emerald-700" />
          ) : (
            <VolumeX className="h-3.5 w-3.5 opacity-70" />
          )}
        </button>
      </div>

      {/* ========== QUICK EMOTE PICKER POPOVER ========== */}
      {emoteBarOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/30 p-3 md:items-start md:justify-end md:pt-16 md:pr-4"
          onClick={() => setEmoteBarOpen(false)}
        >
          <div
            className="stardew-wood rounded-2xl p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 text-xs font-black text-[#3d2210]">🎭 角色气泡表情</div>
            <div className="flex flex-wrap gap-1.5">
              {PLAYER_EMOTES.map((em) => (
                <button
                  key={em.id}
                  type="button"
                  onClick={() => triggerEmote(em.id)}
                  className="stardew-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-black"
                >
                  <span>{em.emoji}</span>
                  <span>{em.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========== EXCLUSIVE INTERIOR NPC DIALOGUE MODAL ========== */}
      {activeNpcDialog && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-3 sm:items-center"
          onClick={() => setActiveNpcDialog(null)}
        >
          <div
            className="stardew-wood w-full max-w-md overflow-hidden rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-[#c89454] bg-[#f7e1b5] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xl">{activeNpcDialog.npc.emoji}</span>
                <div>
                  <div className="text-sm font-black text-[#3d2210]">
                    {activeNpcDialog.npc.name}
                  </div>
                  <div className="text-[11px] font-bold text-[#7c4d24]">
                    {activeNpcDialog.npc.title}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveNpcDialog(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#b98344]/60 bg-[#fff7e2] text-[#593318]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-4">
              {activeNpcDialog.dailyGiftEarned > 0 && (
                <div className="flex items-center gap-1.5 rounded-xl border border-amber-500/60 bg-amber-100 px-3 py-1.5 text-xs font-black text-amber-900">
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>
                    每日首次问候礼：获赠 +{activeNpcDialog.dailyGiftEarned} 🍯 蜜罐币！
                  </span>
                </div>
              )}

              <p className="rounded-xl border border-[#d6aa6d]/70 bg-[#fff8e7] p-3 text-sm leading-relaxed font-bold text-[#3d2210]">
                「{activeNpcDialog.text}」
              </p>

              <div className="flex flex-wrap items-center justify-end gap-2">
                {activeNpcDialog.npc.specialAction && onTriggerSpecial && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playSecretUnlock();
                      const specialId = activeNpcDialog.npc.specialAction!.specialId;
                      setActiveNpcDialog(null);
                      onTriggerSpecial(specialId);
                    }}
                    className="stardew-btn inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-black ring-2 ring-amber-500"
                  >
                    <span>{activeNpcDialog.npc.specialAction.label}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={cycleNpcLine}
                  className="stardew-btn rounded-xl px-3 py-2 text-xs font-black"
                >
                  💬 继续聊聊
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setActiveNpcDialog(null);
                  }}
                  className="rounded-xl border border-amber-800/40 bg-[#451a03]/12 px-3 py-2 text-xs font-black text-[#3d2210] transition hover:bg-[#451a03]/22"
                >
                  再见
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========== LIGHTHOUSE NAUTICAL LOGBOOK MODAL ========== */}
      {logbookModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3"
          onClick={() => setLogbookModalOpen(false)}
        >
          <div
            className="stardew-wood w-full max-w-md overflow-hidden rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-[#c89454] bg-[#f7e1b5] px-4 py-2.5">
              <div className="flex items-center gap-2 text-sm font-black text-[#3d2210]">
                <span>🧭</span>
                <span>《雾海守夜人航海志》</span>
              </div>
              <button
                type="button"
                onClick={() => setLogbookModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#b98344]/60 bg-[#fff7e2] text-[#593318]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-4">
              <p className="rounded-xl border border-[#d6aa6d]/70 bg-[#fff8e7] p-3 text-xs leading-relaxed font-bold text-[#3d2210]">
                泛黄的航海羊皮纸上密密麻麻记着潮汐时刻与航标倾角，夹页里留着老海鸥船长「白帆」手绘的星穹罗盘——每当浓雾笼罩绒海，古灯塔顶层的菲涅耳透镜便会映出一段来自旧时光的温暖回声……
              </p>
              <div className="flex flex-wrap items-center justify-end gap-2">
                {onTriggerSpecial && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playSecretUnlock();
                      setLogbookModalOpen(false);
                      onTriggerSpecial('lighthouse_mystery');
                    }}
                    className="stardew-btn rounded-xl px-3.5 py-2 text-xs font-black ring-2 ring-amber-500"
                  >
                    🗼 探索《雾海灯塔 · 守夜人回声》
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setLogbookModalOpen(false);
                  }}
                  className="rounded-xl border border-amber-800/40 bg-[#451a03]/12 px-3 py-2 text-xs font-black text-[#3d2210]"
                >
                  合上航海志
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
