import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Compass,
  Map as MapIcon,
  Menu,
  Moon,
  Music,
  Sun,
  Sunset,
  VolumeX,
  X,
} from 'lucide-react';
import type { CharacterConfig, PetConfig } from '../lib/character';
import type { WorldZone } from '../lib/world';
import type { SkyMode } from './PixelCabinExterior';
import {
  computeWalkPath,
  findNearestWalkable,
  isPositionWalkable,
  moveWithCollision,
  type WalkPoint,
} from '../lib/collision';
import {
  updateIsoCamera,
  type IsoCamera,
  type IsoRenderItem,
} from '../lib/isoPixelAtlas';
import {
  VALLEY_CREEK_POINTS,
  VALLEY_DISTRICTS,
  VALLEY_HOTSPOTS,
  VALLEY_ISO_COLLISION,
  VALLEY_NPCS,
  VALLEY_SPAWN_X,
  VALLEY_SPAWN_Y,
  VALLEY_VIEW_H,
  VALLEY_VIEW_W,
  VALLEY_WORLD_H,
  VALLEY_WORLD_W,
  detectValleyDistrict,
  drawValleyIsoNpc,
  renderValleyIsoScene,
  type ValleyDistrictMeta,
  type ValleyHotspotDef,
  type ValleyNpcDef,
  type ValleyNpcId,
} from '../lib/valleyIsoScene';
import { drawWorldPet } from '../lib/pixelRenderer';
import { drawPetSpeechBubble } from '../lib/petEmotes';
import {
  WorldInteractionVfxManager,
  drawInteractiveWorldCharacter,
  type WorldPlayerActionState,
} from '../lib/worldInteractions';
import {
  claimDailyActivityReward,
  getTownHoneyCoins,
  recordHotSpringSoak,
  type DailyCozyActivityId,
} from '../lib/townEconomy';
import {
  cycleTownSeason,
  getTownSeasonMeta,
  type TownSeason,
} from '../lib/townSeason';
import { soundEngine } from '../lib/sound';

export interface PixelValleyIsoMapProps {
  onChangeZone: (zone: WorldZone) => void;
  onOpenMap: () => void;
  onOpenFishing: () => void;
  onOpenGacha: () => void;
  onOpenMenu: () => void;
  onCycleSky: () => void;
  skyMode: SkyMode;
  season: TownSeason;
  character: CharacterConfig;
  pet: PetConfig;
  bgmEnabled: boolean;
  onToggleBgm: () => void;
}

type ValleyModalState =
  | null
  | { kind: 'pond' }
  | { kind: 'station' }
  | { kind: 'arcade' }
  | { kind: 'farm_crops' }
  | { kind: 'notice' }
  | { kind: 'npc'; npc: ValleyNpcDef; quoteIdx: number };

interface ValleyNpcRuntime {
  def: ValleyNpcDef;
  x: number;
  y: number;
  facing: 'left' | 'right';
  dir: 1 | -1;
  moving: boolean;
  pauseTimer: number;
}

const PET_VALLEY_LINES: readonly string[] = [
  '哇～整座东东绒谷连成一片，走过石拱桥不用切屏啦！🐾',
  '东北山谷的飞瀑温泉冒着暖暖的白烟，去泡泡澡吧♨️',
  '西南鱼塘里有四尾胖嘟嘟的锦鲤在莲叶间打转呢🎏',
  '闻到了吗？夜市那边飘来狐狸拉面的豚骨香气🍜',
  '森林车站停着 K404 列车，汽笛好像随时要响起来🚂',
  '农场风车吱呀呀转着，草莓田红彤彤的真好看🍓',
];

function measureCompactTagWidth(text: string, fontSize: number): number {
  let units = 0;
  for (const ch of text) {
    units += /[\u0020-\u007e]/.test(ch) ? fontSize * 0.56 : fontSize * 1.04;
  }
  return Math.max(40, Math.ceil(units + 12));
}

export function PixelValleyIsoMap({
  onChangeZone,
  onOpenMap,
  onOpenFishing,
  onOpenGacha,
  onOpenMenu,
  onCycleSky,
  skyMode,
  season,
  character,
  pet,
  bgmEnabled,
  onToggleBgm,
}: PixelValleyIsoMapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlaySvgRef = useRef<SVGSVGElement | null>(null);
  const radarDotRef = useRef<SVGCircleElement | null>(null);
  const npcGroupRefs = useRef<Record<string, SVGGElement | null>>({});

  // Low-frequency UI state (zero per-frame React re-renders!)
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [district, setDistrict] = useState<ValleyDistrictMeta>(() =>
    detectValleyDistrict(VALLEY_SPAWN_X, VALLEY_SPAWN_Y)
  );
  const [showAllTags, setShowAllTags] = useState(true);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [nearbyId, setNearbyId] = useState<string | null>(null);
  const [activeModal, setActiveModal] = useState<ValleyModalState>(null);
  const [playerAction, setPlayerAction] = useState<WorldPlayerActionState | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Mutable 60fps simulation refs
  const camRef = useRef<IsoCamera>({
    x: VALLEY_SPAWN_X - VALLEY_VIEW_W * 0.5,
    y: VALLEY_SPAWN_Y - VALLEY_VIEW_H * 0.5,
  });
  const avatarRef = useRef({
    x: VALLEY_SPAWN_X,
    y: VALLEY_SPAWN_Y,
    facing: 'right' as 'left' | 'right',
    moving: false,
  });
  const petRef = useRef({
    x: VALLEY_SPAWN_X - 24,
    y: VALLEY_SPAWN_Y + 4,
    facing: 'right' as 'left' | 'right',
    state: 'idle' as 'idle' | 'walking' | 'sleeping' | 'happy',
  });
  const npcsRef = useRef<ValleyNpcRuntime[]>(
    VALLEY_NPCS.map((def, idx) => ({
      def,
      x: def.homeX,
      y: def.homeY,
      facing: idx % 2 === 0 ? 'right' : 'left',
      dir: idx % 2 === 0 ? 1 : -1,
      moving: false,
      pauseTimer: 1.2 + idx * 0.5,
    }))
  );
  const pathQueueRef = useRef<WalkPoint[]>([]);
  const pendingHotspotRef = useRef<ValleyHotspotDef | null>(null);
  const pendingNpcRef = useRef<ValleyNpcId | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const petBubbleRef = useRef<{ text: string; until: number } | null>(null);
  const playerActionRef = useRef<WorldPlayerActionState | null>(null);
  const preActionSafePosRef = useRef<{ x: number; y: number } | null>(null);
  const vfxRef = useRef<WorldInteractionVfxManager>(new WorldInteractionVfxManager());
  const toastTimerRef = useRef<number | null>(null);
  const districtIdRef = useRef(district.id);

  // Latest prop/state refs read inside rAF
  const hoveredIdRef = useRef<string | null>(null);
  const activeModalRef = useRef<ValleyModalState>(null);
  const skyModeRef = useRef<SkyMode>(skyMode);
  const seasonRef = useRef<TownSeason>(season);
  const characterRef = useRef<CharacterConfig>(character);
  const petConfigRef = useRef<PetConfig>(pet);

  hoveredIdRef.current = hoveredId;
  activeModalRef.current = activeModal;
  skyModeRef.current = skyMode;
  seasonRef.current = season;
  characterRef.current = character;
  petConfigRef.current = pet;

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

  /** Restore verified walkable ground whenever exiting a soaking / campfire pose */
  const clearPlayerAction = useCallback(() => {
    if (playerActionRef.current !== null) {
      playerActionRef.current = null;
      setPlayerAction(null);
    }
    const av = avatarRef.current;
    const saved = preActionSafePosRef.current;
    if (saved && isPositionWalkable(saved.x, saved.y, VALLEY_ISO_COLLISION)) {
      av.x = saved.x;
      av.y = saved.y;
    } else if (!isPositionWalkable(av.x, av.y, VALLEY_ISO_COLLISION)) {
      const safe = findNearestWalkable(av.x, av.y, VALLEY_ISO_COLLISION, 120);
      if (safe) {
        av.x = safe.x;
        av.y = safe.y;
      } else {
        av.x = VALLEY_SPAWN_X;
        av.y = VALLEY_SPAWN_Y;
      }
    }
    preActionSafePosRef.current = null;
  }, []);

  const startPlayerAction = useCallback((next: WorldPlayerActionState) => {
    const av = avatarRef.current;
    if (!playerActionRef.current && isPositionWalkable(av.x, av.y, VALLEY_ISO_COLLISION)) {
      preActionSafePosRef.current = { x: av.x, y: av.y };
    } else if (!preActionSafePosRef.current) {
      const safe = findNearestWalkable(next.x, next.y, VALLEY_ISO_COLLISION, 120);
      preActionSafePosRef.current = safe ?? { x: VALLEY_SPAWN_X, y: VALLEY_SPAWN_Y };
    }
    playerActionRef.current = next;
    setPlayerAction(next);
  }, []);

  const clearPlayerActionRef = useRef(clearPlayerAction);
  clearPlayerActionRef.current = clearPlayerAction;

  // Sync unified Honey Coins across events
  useEffect(() => {
    const syncCoins = () => setCoins(getTownHoneyCoins());
    window.addEventListener('dongdong:coins-changed', syncCoins);
    window.addEventListener('focus', syncCoins);
    return () => {
      window.removeEventListener('dongdong:coins-changed', syncCoins);
      window.removeEventListener('focus', syncCoins);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Activate a district landmark hotspot
  const activateHotspot = useCallback(
    (spot: ValleyHotspotDef) => {
      const now = performance.now();

      switch (spot.id) {
        case 'cabin_home':
          soundEngine.playDoorOpen();
          onChangeZone('living');
          return;
        case 'cabin_notice':
          soundEngine.playClick();
          setActiveModal({ kind: 'notice' });
          return;
        case 'cabin_shrine': {
          soundEngine.playSecretUnlock();
          const reward = claimDailyActivityReward('valley_shrine_wish' as DailyCozyActivityId, 5, 2);
          setCoins(reward.coinsTotal);
          startPlayerAction({
            kind: 'bell_ring',
            x: 956,
            y: 452,
            facing: 'right',
            startedAt: now,
            durationMs: 900,
            label: '⛩️ 道旁古祠摇铃祈福',
            propId: 'cabin_shrine',
          });
          vfxRef.current.spawnBellWave(956, 412, reward.granted ? '⛩️ 祈福成功！+5🍯' : '⛩️ 铃音清脆，好运常伴✨');
          showToast(
            reward.granted
              ? `⛩️ 你摇响道旁古祠的祈福铜铃，清风拂过！获得 +${reward.coinsEarned}🍯（今日 ${reward.usedToday}/${reward.dailyLimit}）`
              : '⛩️ 铜铃叮当回响在绒谷山风里，心中暖洋洋的～'
          );
          return;
        }
        case 'farm_barn':
          soundEngine.playDoorOpen();
          onChangeZone('barn');
          return;
        case 'farm_windmill':
          soundEngine.playDoorOpen();
          onChangeZone('windmill');
          return;
        case 'farm_crops':
          soundEngine.playClick();
          vfxRef.current.spawnPetalShower(280, 424, 14, '🍓 草莓田果香四溢！');
          setActiveModal({ kind: 'farm_crops' });
          return;
        case 'pond_pier':
          soundEngine.playClick();
          setActiveModal({ kind: 'pond' });
          return;
        case 'onsen_pool': {
          // Toggle cozy soaking right inside the turquoise Rotenburo pool + daily Honey Coins!
          if (playerActionRef.current?.propId === 'onsen_pool') {
            soundEngine.playClick();
            clearPlayerAction();
            showToast('♨️ 擦干毛巾起身啦，浑身暖呼呼的！');
            return;
          }
          recordHotSpringSoak();
          const reward = claimDailyActivityReward('hotspring_soak' as DailyCozyActivityId, 10, 2);
          setCoins(reward.coinsTotal);
          startPlayerAction({
            kind: 'soak_bath',
            x: 1252,
            y: 274,
            facing: 'right',
            startedAt: now,
            label: '♨️ 飞瀑露天樱花温泉泡汤中',
            secondaryLabel: '🌸 去经典温泉',
            propId: 'onsen_pool',
          });
          if (reward.granted) {
            soundEngine.playSecretUnlock();
            vfxRef.current.spawnFeedbackPill(1252, 232, `♨️ 飞瀑泡泉舒心！+${reward.coinsEarned}🍯`, '#fbcfe8');
            showToast(
              `♨️ 跳进 41℃ 飞瀑露天樱花温泉！泉水氤氲舒畅，获得 +${reward.coinsEarned}🍯（今日 ${reward.usedToday}/${reward.dailyLimit}）`
            );
          } else {
            soundEngine.playHeal();
            vfxRef.current.spawnFeedbackPill(1252, 232, '♨️ 听着飞瀑与惊鹿声悠闲泡汤～', '#a5f3fc');
            showToast('♨️ 樱花瓣落进温热泉池里，疲惫全消～（今日温泉补贴已领完）');
          }
          return;
        }
        case 'onsen_campfire': {
          if (playerActionRef.current?.propId === 'onsen_campfire') {
            soundEngine.playClick();
            clearPlayerAction();
            return;
          }
          soundEngine.playHeal();
          startPlayerAction({
            kind: 'warm_hands',
            x: 1378,
            y: 382,
            facing: 'right',
            startedAt: now,
            label: '🔥 篝火旁烤棉花糖暖手中',
            propId: 'onsen_campfire',
          });
          vfxRef.current.spawnFeedbackPill(1408, 336, '🔥 噼啪暖火，棉花糖微焦香甜！', '#fdba74');
          showToast('🔥 围坐在温泉林间篝火旁烤棉花糖，暖意融融～');
          return;
        }
        case 'forest_station':
          soundEngine.playClick();
          setActiveModal({ kind: 'station' });
          return;
        case 'market_ramen':
          soundEngine.playDoorOpen();
          onChangeZone('ramen_interior');
          return;
        case 'market_gacha':
          soundEngine.playClick();
          onOpenGacha();
          return;
        case 'market_arcade':
          soundEngine.playClick();
          setActiveModal({ kind: 'arcade' });
          return;
        case 'market_fountain': {
          soundEngine.playSecretUnlock();
          const reward = claimDailyActivityReward('valley_fountain_wish' as DailyCozyActivityId, 5, 2);
          setCoins(reward.coinsTotal);
          startPlayerAction({
            kind: 'coin_toss',
            x: 1260,
            y: 780,
            facing: 'right',
            startedAt: now,
            durationMs: 920,
            label: '⛲ 星愿喷泉抛幸运币许愿',
            propId: 'market_fountain',
          });
          vfxRef.current.spawnCoinToss(1260, 774, 1260, 816);
          if (reward.granted) {
            vfxRef.current.spawnFeedbackPill(1260, 754, '✨ 幸运币闪光！+5🍯', '#fde047');
          }
          showToast(
            reward.granted
              ? `⛲ 你向星愿喷泉抛出一枚幸运币，水花映出金色星辉！获得 +${reward.coinsEarned}🍯`
              : '⛲ 幸运币划出闪亮弧线落入星愿喷泉，愿今日万事顺意！'
          );
          return;
        }
        case 'market_zoo':
          soundEngine.playDoorOpen();
          onChangeZone('zoo_plaza');
          return;
      }
    },
    [clearPlayerAction, onChangeZone, onOpenGacha, showToast, startPlayerAction]
  );

  const openNpcDialog = useCallback((npcId: ValleyNpcId) => {
    const npc = VALLEY_NPCS.find((n) => n.id === npcId);
    if (!npc) return;
    soundEngine.playClick();
    vfxRef.current.spawnHeartBurst(
      npcsRef.current.find((r) => r.def.id === npcId)?.x ?? npc.homeX,
      npcsRef.current.find((r) => r.def.id === npcId)?.y ?? npc.homeY,
      5
    );
    setActiveModal({ kind: 'npc', npc, quoteIdx: 0 });
  }, []);

  const activateHotspotRef = useRef(activateHotspot);
  activateHotspotRef.current = activateHotspot;
  const openNpcDialogRef = useRef(openNpcDialog);
  openNpcDialogRef.current = openNpcDialog;

  // Walk to hotspot (or activate immediately if already close)
  const walkToHotspot = useCallback(
    (spot: ValleyHotspotDef) => {
      if (playerActionRef.current) clearPlayerAction();
      setActiveModal(null);
      const av = avatarRef.current;
      const dist = Math.hypot(av.x - spot.walkX, av.y - spot.walkY);
      if (dist <= 56) {
        pathQueueRef.current = [];
        pendingHotspotRef.current = null;
        pendingNpcRef.current = null;
        activateHotspot(spot);
        return;
      }
      const path = computeWalkPath(av.x, av.y, spot.walkX, spot.walkY, VALLEY_ISO_COLLISION, 12);
      pathQueueRef.current = path;
      pendingHotspotRef.current = spot;
      pendingNpcRef.current = null;
      soundEngine.playClick();
    },
    [activateHotspot, clearPlayerAction]
  );

  // Walk to NPC
  const walkToNpc = useCallback(
    (npcId: ValleyNpcId) => {
      if (playerActionRef.current) clearPlayerAction();
      setActiveModal(null);
      const rt = npcsRef.current.find((r) => r.def.id === npcId);
      if (!rt) return;
      const av = avatarRef.current;
      const dist = Math.hypot(av.x - rt.x, av.y - rt.y);
      if (dist <= 62) {
        pathQueueRef.current = [];
        pendingHotspotRef.current = null;
        pendingNpcRef.current = null;
        openNpcDialog(npcId);
        return;
      }
      const goal = findNearestWalkable(rt.x, rt.y + 18, VALLEY_ISO_COLLISION, 80) ?? { x: rt.x, y: rt.y };
      pathQueueRef.current = computeWalkPath(av.x, av.y, goal.x, goal.y, VALLEY_ISO_COLLISION, 12);
      pendingHotspotRef.current = null;
      pendingNpcRef.current = npcId;
      soundEngine.playClick();
    },
    [clearPlayerAction, openNpcDialog]
  );

  // Quick-walk from Mini-Radar click
  const walkToDistrict = useCallback(
    (d: ValleyDistrictMeta) => {
      if (playerActionRef.current) clearPlayerAction();
      setActiveModal(null);
      const av = avatarRef.current;
      const goal = findNearestWalkable(d.cx, d.cy + 40, VALLEY_ISO_COLLISION, 140) ?? {
        x: VALLEY_SPAWN_X,
        y: VALLEY_SPAWN_Y,
      };
      const path = computeWalkPath(av.x, av.y, goal.x, goal.y, VALLEY_ISO_COLLISION, 12);
      if (path.length > 0) {
        pathQueueRef.current = path;
        pendingHotspotRef.current = null;
        pendingNpcRef.current = null;
        soundEngine.playClick();
        showToast(`🧭 自动寻路前往 ${d.badge}…`);
      }
    },
    [clearPlayerAction, showToast]
  );

  // Quick interact (E / Space / mobile button)
  const triggerNearestInteraction = useCallback(() => {
    if (activeModalRef.current) return;
    const av = avatarRef.current;

    let bestSpot: ValleyHotspotDef | null = null;
    let bestSpotDist = 86;
    for (const sp of VALLEY_HOTSPOTS) {
      const d = Math.hypot(av.x - sp.walkX, av.y - sp.walkY);
      if (d < bestSpotDist) {
        bestSpotDist = d;
        bestSpot = sp;
      }
    }

    let bestNpc: ValleyNpcRuntime | null = null;
    let bestNpcDist = 76;
    for (const rt of npcsRef.current) {
      const d = Math.hypot(av.x - rt.x, av.y - rt.y);
      if (d < bestNpcDist) {
        bestNpcDist = d;
        bestNpc = rt;
      }
    }

    if (bestNpc && (!bestSpot || bestNpcDist < bestSpotDist)) {
      openNpcDialog(bestNpc.def.id);
    } else if (bestSpot) {
      activateHotspot(bestSpot);
    } else {
      // Pet cuddle feedback when standing in open meadow!
      const line = PET_VALLEY_LINES[Math.floor(Math.random() * PET_VALLEY_LINES.length)];
      petBubbleRef.current = { text: line, until: performance.now() + 4200 };
      vfxRef.current.spawnHeartBurst(petRef.current.x, petRef.current.y, 5);
      soundEngine.playCatMeow();
    }
  }, [activateHotspot, openNpcDialog]);

  const triggerNearestRef = useRef(triggerNearestInteraction);
  triggerNearestRef.current = triggerNearestInteraction;

  // Keyboard bindings (WASD / Arrows / E / Space / Esc)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.key === 'Escape') {
        if (activeModalRef.current) {
          setActiveModal(null);
          return;
        }
        if (playerActionRef.current) {
          clearPlayerActionRef.current();
          return;
        }
      }
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
        keysRef.current.add(k);
        pathQueueRef.current = [];
        pendingHotspotRef.current = null;
        pendingNpcRef.current = null;
        if (playerActionRef.current) {
          clearPlayerActionRef.current();
        }
      } else if (k === 'e' || e.key === ' ') {
        if (!activeModalRef.current) {
          e.preventDefault();
          triggerNearestRef.current();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    const onBlur = () => {
      keysRef.current.clear();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // Main 60fps simulation + Y-sorted 2.5D canvas render + zero-rerender SVG viewBox sync!
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let nearCheckAccum = 0;
    let lastSvgX = -9999;
    let lastSvgY = -9999;
    let petChatTimer = 8 + Math.random() * 6;

    // Snap camera immediately on mount
    updateIsoCamera(
      camRef.current,
      avatarRef.current.x,
      avatarRef.current.y,
      VALLEY_VIEW_W,
      VALLEY_VIEW_H,
      VALLEY_WORLD_W,
      VALLEY_WORLD_H,
      0,
      true
    );

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const av = avatarRef.current;
      const pt = petRef.current;
      const cam = camRef.current;

      // Auto-expire timed player actions (bell_ring, coin_toss)
      let activeAction = playerActionRef.current;
      if (
        activeAction &&
        activeAction.durationMs !== undefined &&
        now - activeAction.startedAt >= activeAction.durationMs
      ) {
        clearPlayerActionRef.current();
        activeAction = null;
      }

      // 1. Player Movement (Keyboard WASD/Arrows or A* Click-to-Walk)
      if (!activeModalRef.current && !activeAction) {
        const keys = keysRef.current;
        let mx = 0;
        let my = 0;
        if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
        if (keys.has('d') || keys.has('arrowright')) mx += 1;
        if (keys.has('w') || keys.has('arrowup')) my -= 1;
        if (keys.has('s') || keys.has('arrowdown')) my += 1;

        const speed = 138;
        if (mx !== 0 || my !== 0) {
          const len = Math.hypot(mx, my) || 1;
          const res = moveWithCollision(
            av.x,
            av.y,
            (mx / len) * speed * dt,
            (my / len) * speed * dt,
            VALLEY_ISO_COLLISION
          );
          av.x = res.x;
          av.y = res.y;
          if (mx < 0) av.facing = 'left';
          else if (mx > 0) av.facing = 'right';
          av.moving = res.moved;
        } else if (pathQueueRef.current.length > 0) {
          const nextPt = pathQueueRef.current[0];
          const dx = nextPt.x - av.x;
          const dy = nextPt.y - av.y;
          const dist = Math.hypot(dx, dy);
          const step = speed * dt;
          if (dist <= step + 2) {
            av.x = nextPt.x;
            av.y = nextPt.y;
            pathQueueRef.current.shift();
            av.moving = pathQueueRef.current.length > 0;
          } else {
            const res = moveWithCollision(
              av.x,
              av.y,
              (dx / dist) * step,
              (dy / dist) * step,
              VALLEY_ISO_COLLISION
            );
            if (!res.moved) {
              // Recovery: snap past tiny corner snag or clear stalled queue
              pathQueueRef.current.shift();
            } else {
              av.x = res.x;
              av.y = res.y;
            }
            if (dx < -1) av.facing = 'left';
            else if (dx > 1) av.facing = 'right';
            av.moving = res.moved;
          }

          if (pathQueueRef.current.length === 0) {
            av.moving = false;
            if (pendingHotspotRef.current) {
              const spot = pendingHotspotRef.current;
              pendingHotspotRef.current = null;
              if (Math.hypot(av.x - spot.walkX, av.y - spot.walkY) <= 72) {
                activateHotspotRef.current(spot);
              }
            } else if (pendingNpcRef.current) {
              const nid = pendingNpcRef.current;
              pendingNpcRef.current = null;
              openNpcDialogRef.current(nid);
            }
          }
        } else {
          av.moving = false;
        }
      } else {
        av.moving = false;
      }

      // 2. Collision-Aware Companion Pet Follow (crosses bridges & piers cleanly!)
      const followAnchorX = activeAction ? activeAction.x : av.x;
      const followAnchorY = activeAction ? activeAction.y : av.y;
      const rawPetX = followAnchorX + (av.facing === 'right' ? -24 : 24);
      const rawPetY = followAnchorY + 4;
      const petGoal = isPositionWalkable(rawPetX, rawPetY, VALLEY_ISO_COLLISION)
        ? { x: rawPetX, y: rawPetY }
        : findNearestWalkable(rawPetX, rawPetY, VALLEY_ISO_COLLISION, 72) ??
          findNearestWalkable(av.x, av.y, VALLEY_ISO_COLLISION, 96) ?? { x: pt.x, y: pt.y };
      const pdx = petGoal.x - pt.x;
      const pdy = petGoal.y - pt.y;
      const pdist = Math.hypot(pdx, pdy);

      if (pdist > 220) {
        // Gentle catch-up teleport if pet ever falls far behind across a bridge
        pt.x = petGoal.x;
        pt.y = petGoal.y;
        pt.state = 'idle';
      } else if (pdist > 12) {
        const pStep = Math.min(pdist, 122 * dt);
        let pMoved = moveWithCollision(
          pt.x,
          pt.y,
          (pdx / pdist) * pStep,
          (pdy / pdist) * pStep,
          VALLEY_ISO_COLLISION
        );
        if (!pMoved.moved && pdist > 18) {
          const petPath = computeWalkPath(pt.x, pt.y, petGoal.x, petGoal.y, VALLEY_ISO_COLLISION, 12);
          if (petPath.length > 0) {
            const wdx = petPath[0].x - pt.x;
            const wdy = petPath[0].y - pt.y;
            const wdist = Math.hypot(wdx, wdy) || 1;
            pMoved = moveWithCollision(
              pt.x,
              pt.y,
              (wdx / wdist) * Math.min(wdist, pStep),
              (wdy / wdist) * Math.min(wdist, pStep),
              VALLEY_ISO_COLLISION
            );
          }
        }
        pt.x = pMoved.x;
        pt.y = pMoved.y;
        pt.facing = pdx < 0 ? 'left' : 'right';
        pt.state = pMoved.moved ? 'walking' : 'idle';
      } else {
        pt.state = petBubbleRef.current && now < petBubbleRef.current.until ? 'happy' : 'idle';
      }

      // Occasional cheerful pet chatter
      petChatTimer -= dt;
      if (petChatTimer <= 0) {
        petChatTimer = 18 + Math.random() * 14;
        if (!activeModalRef.current) {
          const line = PET_VALLEY_LINES[Math.floor(Math.random() * PET_VALLEY_LINES.length)];
          petBubbleRef.current = { text: line, until: now + 4500 };
        }
      }

      // 3. Gentle Autonomous Patrol for the 6 Valley NPCs + zero-rerender SVG hitbox sync
      for (const rt of npcsRef.current) {
        const distToPlayer = Math.hypot(av.x - rt.x, av.y - rt.y);
        if (distToPlayer < 52) {
          rt.moving = false;
          rt.facing = av.x >= rt.x ? 'right' : 'left';
        } else if (rt.pauseTimer > 0) {
          rt.pauseTimer -= dt;
          rt.moving = false;
        } else {
          const nextX = rt.x + rt.dir * 22 * dt;
          const minX = rt.def.homeX - rt.def.patrolDx;
          const maxX = rt.def.homeX + rt.def.patrolDx;
          if (nextX <= minX || nextX >= maxX || !isPositionWalkable(nextX, rt.y, VALLEY_ISO_COLLISION)) {
            rt.dir = rt.dir === 1 ? -1 : 1;
            rt.pauseTimer = 1.6 + Math.random() * 2.2;
            rt.moving = false;
          } else {
            rt.x = nextX;
            rt.facing = rt.dir > 0 ? 'right' : 'left';
            rt.moving = true;
          }
        }
        const gEl = npcGroupRefs.current[rt.def.id];
        if (gEl) {
          gEl.setAttribute('transform', `translate(${Math.round(rt.x)}, ${Math.round(rt.y)})`);
        }
      }

      // 4. Smooth Integer-Snapped 640×360 Camera Follow
      const camTargetX = activeAction ? activeAction.x : av.x;
      const camTargetY = activeAction ? activeAction.y : av.y;
      updateIsoCamera(
        cam,
        camTargetX,
        camTargetY,
        VALLEY_VIEW_W,
        VALLEY_VIEW_H,
        VALLEY_WORLD_W,
        VALLEY_WORLD_H,
        dt,
        false
      );

      // Sync SVG overlay viewBox directly in DOM (zero React re-renders!)
      const vx = Math.round(cam.x);
      const vy = Math.round(cam.y);
      if (vx !== lastSvgX || vy !== lastSvgY) {
        lastSvgX = vx;
        lastSvgY = vy;
        overlaySvgRef.current?.setAttribute('viewBox', `${vx} ${vy} ${VALLEY_VIEW_W} ${VALLEY_VIEW_H}`);
      }

      // Sync Mini-Radar Player Dot directly in DOM (zero React re-renders!)
      if (radarDotRef.current) {
        radarDotRef.current.setAttribute('cx', ((av.x / VALLEY_WORLD_W) * 120).toFixed(1));
        radarDotRef.current.setAttribute('cy', ((av.y / VALLEY_WORLD_H) * 78).toFixed(1));
      }

      // 5. Periodic low-frequency checks (district badge + nearby landmark tag highlight)
      nearCheckAccum += dt;
      if (nearCheckAccum >= 0.16) {
        nearCheckAccum = 0;
        const curDist = detectValleyDistrict(av.x, av.y);
        if (curDist.id !== districtIdRef.current) {
          districtIdRef.current = curDist.id;
          setDistrict(curDist);
        }
        let near: string | null = null;
        let best = 78;
        for (const sp of VALLEY_HOTSPOTS) {
          const d = Math.hypot(av.x - sp.walkX, av.y - sp.walkY);
          if (d < best) {
            best = d;
            near = sp.id;
          }
        }
        setNearbyId((prev) => (prev === near ? prev : near));
      }

      vfxRef.current.update(dt, activeAction);

      // 6. Render Native 1280×720 Canvas (2× integer pixel crispness)
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(2, 0, 0, 2, 0, 0);
          ctx.imageSmoothingEnabled = false;

          const bubbleText =
            petBubbleRef.current && now < petBubbleRef.current.until ? petBubbleRef.current.text : null;

          // Build dynamic Y-sorted actors: 6 NPCs + Pet + Player
          const dynamicActors: IsoRenderItem[] = [];

          for (const rt of npcsRef.current) {
            const npcId = `npc_${rt.def.id}`;
            dynamicActors.push({
              sortY: rt.y,
              draw: (c) =>
                drawValleyIsoNpc(
                  c,
                  rt.def,
                  rt.x,
                  rt.y,
                  rt.facing,
                  rt.moving,
                  now,
                  hoveredIdRef.current === npcId
                ),
            });
          }

          dynamicActors.push({
            sortY: pt.y,
            draw: (c) => {
              drawWorldPet(c, pt.x, pt.y, petConfigRef.current, pt.facing, pt.state, now);
              if (bubbleText) {
                drawPetSpeechBubble(c, pt.x, pt.y - 26, bubbleText, VALLEY_WORLD_W);
              }
            },
          });

          const playerSortY = activeAction ? activeAction.y + 0.5 : av.y;
          dynamicActors.push({
            sortY: playerSortY,
            draw: (c) => {
              drawInteractiveWorldCharacter(
                c,
                av.x,
                av.y,
                characterRef.current,
                av.facing,
                av.moving,
                now,
                activeAction
              );
            },
          });

          renderValleyIsoScene(ctx, {
            camX: vx,
            camY: vy,
            skyMode: skyModeRef.current,
            season: seasonRef.current,
            timeMs: now,
            hoveredId: hoveredIdRef.current,
            dynamicActors,
            renderVfx: (c) => vfxRef.current.render(c, now / 1000),
          });
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Click anywhere on the Mini-Radar SVG to A* walk straight to that world coordinate!
  const handleRadarClick = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      e.stopPropagation();
      const bounds = e.currentTarget.getBoundingClientRect();
      if (bounds.width <= 0 || bounds.height <= 0) return;
      const rx = Math.max(0, Math.min(1, (e.clientX - bounds.left) / bounds.width));
      const ry = Math.max(0, Math.min(1, (e.clientY - bounds.top) / bounds.height));
      const worldX = rx * VALLEY_WORLD_W;
      const worldY = ry * VALLEY_WORLD_H;

      if (playerActionRef.current) clearPlayerAction();
      setActiveModal(null);
      const av = avatarRef.current;
      const goal = findNearestWalkable(worldX, worldY, VALLEY_ISO_COLLISION, 160) ?? {
        x: VALLEY_SPAWN_X,
        y: VALLEY_SPAWN_Y,
      };
      const path = computeWalkPath(av.x, av.y, goal.x, goal.y, VALLEY_ISO_COLLISION, 12);
      if (path.length > 0) {
        pathQueueRef.current = path;
        pendingHotspotRef.current = null;
        pendingNpcRef.current = null;
        soundEngine.playClick();
        const targetDist = detectValleyDistrict(goal.x, goal.y);
        showToast(`🧭 自动寻路前往 ${targetDist.badge}…`);
      }
    },
    [clearPlayerAction, showToast]
  );

  // Click empty ground to A* walk
  const handleStageClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (activeModal) return;
    const svg = overlaySvgRef.current;
    if (!svg) return;
    const bounds = svg.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return;

    const relX = (e.clientX - bounds.left) / bounds.width;
    const relY = (e.clientY - bounds.top) / bounds.height;
    const worldX = camRef.current.x + relX * VALLEY_VIEW_W;
    const worldY = camRef.current.y + relY * VALLEY_VIEW_H;

    if (playerActionRef.current) clearPlayerAction();
    const av = avatarRef.current;
    const path = computeWalkPath(av.x, av.y, worldX, worldY, VALLEY_ISO_COLLISION, 12);
    if (path.length > 0) {
      pathQueueRef.current = path;
      pendingHotspotRef.current = null;
      pendingNpcRef.current = null;
      vfxRef.current.spawnSparkBurst(worldX, worldY, '#fde047', 4);
    }
  };

  const seasonMeta = getTownSeasonMeta(season);
  const creekMiniPath = VALLEY_CREEK_POINTS.map(
    (p, idx) => `${idx === 0 ? 'M' : 'L'} ${((p.x / VALLEY_WORLD_W) * 120).toFixed(1)} ${((p.y / VALLEY_WORLD_H) * 78).toFixed(1)}`
  ).join(' ');

  return (
    <div
      data-px-theme="cabin"
      className="px-theme-cabin relative flex h-[100dvh] w-full items-center justify-center overflow-hidden bg-[#182617] select-none"
    >
      {/* ========== FULL-BLEED EDGE-TO-EDGE 16:9 INTEGER PIXEL STAGE (ZERO LETTERBOX BARS!) ========== */}
      <div className="relative h-[max(100dvh,calc(100vw*9/16))] w-[max(100vw,calc(100dvh*16/9))] shrink-0 overflow-hidden">
        <canvas
          ref={canvasRef}
          width={1280}
          height={720}
          className="pixel-art block h-full w-full"
        />

        {/* Live Camera-Synced SVG Interactive Layer (viewBox mutated inside rAF — ZERO React re-renders!) */}
        <svg
          ref={overlaySvgRef}
          viewBox={`${Math.round(VALLEY_SPAWN_X - VALLEY_VIEW_W * 0.5)} ${Math.round(VALLEY_SPAWN_Y - VALLEY_VIEW_H * 0.5)} ${VALLEY_VIEW_W} ${VALLEY_VIEW_H}`}
          preserveAspectRatio="none"
          onClick={handleStageClick}
          className="absolute inset-0 h-full w-full cursor-pointer"
        >
          {/* Clickable 6-District Landmark Hotspots & Floating Pixel Tags */}
          {VALLEY_HOTSPOTS.map((spot) => {
            const isActive = hoveredId === spot.id || nearbyId === spot.id;
            const tagText = `${spot.emoji} ${spot.shortLabel}`;
            const tagW = measureCompactTagWidth(tagText, 8);
            const tagH = 15;
            return (
              <g
                key={spot.id}
                onMouseEnter={() => setHoveredId(spot.id)}
                onMouseLeave={() => setHoveredId((prev) => (prev === spot.id ? null : prev))}
                onClick={(ev) => {
                  ev.stopPropagation();
                  walkToHotspot(spot);
                }}
                className="cursor-pointer"
              >
                <rect
                  x={spot.x}
                  y={spot.y}
                  width={spot.w}
                  height={spot.h}
                  fill="transparent"
                />
                {(showAllTags || isActive) && (
                  <g transform={`translate(${spot.tagX}, ${spot.tagY})`}>
                    <rect
                      x={-tagW / 2 + 1}
                      y={-tagH / 2 + 1.5}
                      width={tagW}
                      height={tagH}
                      rx={3}
                      fill="#1a1008"
                      opacity={0.55}
                    />
                    <rect
                      x={-tagW / 2}
                      y={-tagH / 2}
                      width={tagW}
                      height={tagH}
                      rx={3}
                      fill={isActive ? '#fef08a' : '#fff8e1'}
                      stroke={isActive ? '#dc2626' : '#6b3d1e'}
                      strokeWidth={isActive ? 1.4 : 1}
                    />
                    <text
                      x={0}
                      y={3}
                      textAnchor="middle"
                      fontSize="7.6"
                      fontWeight="900"
                      fill="#2a170b"
                      style={{ userSelect: 'none' }}
                    >
                      {tagText}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Clickable 6 Cheerful Valley NPCs (positions updated directly via DOM refs in rAF!) */}
          {VALLEY_NPCS.map((npc) => {
            const id = `npc_${npc.id}`;
            const isHovered = hoveredId === id;
            const tagW = measureCompactTagWidth(`${npc.emoji} ${npc.name}`, 7.5);
            return (
              <g
                key={npc.id}
                ref={(el) => {
                  npcGroupRefs.current[npc.id] = el;
                }}
                transform={`translate(${npc.homeX}, ${npc.homeY})`}
                onMouseEnter={() => setHoveredId(id)}
                onMouseLeave={() => setHoveredId((prev) => (prev === id ? null : prev))}
                onClick={(ev) => {
                  ev.stopPropagation();
                  walkToNpc(npc.id);
                }}
                className="cursor-pointer"
              >
                <rect x={-14} y={-46} width={28} height={48} fill="transparent" />
                {(showAllTags || isHovered) && (
                  <g transform="translate(0, -52)">
                    <rect
                      x={-tagW / 2}
                      y={-6.5}
                      width={tagW}
                      height={13}
                      rx={3}
                      fill={isHovered ? '#fde047' : '#2a170b'}
                      fillOpacity={isHovered ? 0.96 : 0.82}
                      stroke={isHovered ? '#b45309' : '#f5cd6e'}
                      strokeWidth={0.9}
                    />
                    <text
                      x={0}
                      y={2.5}
                      textAnchor="middle"
                      fontSize="7"
                      fontWeight="900"
                      fill={isHovered ? '#2a170b' : '#fef3c7'}
                      style={{ userSelect: 'none' }}
                    >
                      {npc.emoji} {npc.name}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* ========== TOP-LEFT PIXEL HUD BAR (MAP, CLASSIC TOGGLE, DISTRICT BADGE & COINS) ========== */}
      <div className="px-hud-bar fixed top-[max(0.5rem,env(safe-area-inset-top))] left-2.5 z-20 inline-flex max-w-[calc(100vw-1.25rem)] flex-wrap items-center gap-1 md:top-3 md:left-3">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onOpenMap();
          }}
          className="px-btn"
          title="打开世界地图"
        >
          <MapIcon className="h-3.5 w-3.5 shrink-0" />
          <span>地图</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onChangeZone('yard');
          }}
          className="px-btn"
          title="切换回经典横版小屋庭院"
        >
          <span>🏡 经典横版</span>
        </button>

        <span className="px-plate" title="当前所在 2.5D 全景街区">
          <span>{district.badge}</span>
          <span className="opacity-45">·</span>
          <span>🍯 {coins}</span>
        </span>
      </div>

      {/* ========== TOP-RIGHT PIXEL HUD BAR (TAGS, SKY, SEASON, BGM, MENU) ========== */}
      <div className="px-hud-bar fixed top-[max(0.5rem,env(safe-area-inset-top))] right-2.5 z-20 inline-flex items-center gap-1 md:top-3 md:right-3">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setShowAllTags((v) => !v);
          }}
          data-active={showAllTags}
          title={showAllTags ? '隐藏地标标签' : '显示地标标签'}
          aria-label="切换地标标签"
          className="px-btn px-btn-icon"
        >
          <Compass className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onCycleSky();
          }}
          className="px-btn"
          title="切换昼夜光影"
        >
          {skyMode === 'day' ? (
            <Sun className="h-3.5 w-3.5 shrink-0" />
          ) : skyMode === 'sunset' ? (
            <Sunset className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <Moon className="h-3.5 w-3.5 shrink-0" />
          )}
          <span className="hidden sm:inline">
            {skyMode === 'day' ? '昼' : skyMode === 'sunset' ? '暮' : '夜'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            cycleTownSeason();
          }}
          className="px-btn hidden sm:inline-flex"
          title="切换四季风光"
        >
          <span>{seasonMeta.emoji}</span>
          <span>{seasonMeta.shortLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onToggleBgm();
          }}
          className="px-btn px-btn-icon"
          title={bgmEnabled ? '关闭背景音乐' : '开启背景音乐'}
          aria-label="切换背景音效"
        >
          {bgmEnabled ? <Music className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5 opacity-70" />}
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onOpenMenu();
          }}
          className="px-btn"
          title="打开快捷菜单"
        >
          <Menu className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden sm:inline">菜单</span>
        </button>
      </div>

      {/* ========== BOTTOM-LEFT CRISP 2.5D MINI-RADAR (CLICK ANY DISTRICT TO AUTO-WALK!) ========== */}
      <div className="fixed bottom-[max(0.55rem,env(safe-area-inset-bottom))] left-2.5 z-20 hidden sm:block md:bottom-3 md:left-3">
        <div className="border-2 border-[#2a170b] bg-[#3b210e]/92 p-1 shadow-[0_3px_0_#1a0e06]">
          <div className="mb-0.5 flex items-center justify-between px-1 text-[9px] font-black tracking-wide text-[#fde5a0]">
            <span>🏞️ 东东绒谷全景</span>
            <span className="opacity-75">点区寻路</span>
          </div>
          <svg
            width={120}
            height={78}
            viewBox="0 0 120 78"
            onClick={handleRadarClick}
            className="block cursor-pointer border border-[#8c5a2b] bg-[#3d6b28]"
          >
            {/* SW Koi Pond Lagoon */}
            <ellipse cx={22} cy={57} rx={14} ry={9} fill="#158796" stroke="#083344" strokeWidth={0.8} />
            {/* NE Onsen Pool */}
            <ellipse cx={96} cy={20} rx={9} ry={5} fill="#22d3ee" stroke="#083344" strokeWidth={0.8} />
            {/* Meandering Jade Creek */}
            <path d={creekMiniPath} fill="none" stroke="#2bb5bc" strokeWidth={3} strokeLinecap="round" />
            {/* Southern Railway */}
            <line x1={42} y1={68} x2={82} y2={68} stroke="#cbd5e1" strokeWidth={1.6} strokeDasharray="3 2" />
            {/* 6 Clickable District Beacons (with generous 10px hit targets!) */}
            {VALLEY_DISTRICTS.map((d) => {
              const rx = (d.cx / VALLEY_WORLD_W) * 120;
              const ry = (d.cy / VALLEY_WORLD_H) * 78;
              const active = d.id === district.id;
              return (
                <g
                  key={d.id}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    walkToDistrict(d);
                  }}
                  className="cursor-pointer"
                >
                  <circle cx={rx} cy={ry} r={10} fill="transparent" />
                  <circle
                    cx={rx}
                    cy={ry}
                    r={active ? 4.5 : 3.4}
                    fill={d.accent}
                    stroke="#1a1008"
                    strokeWidth={1.1}
                  />
                  <title>{`点击自动寻路至 ${d.badge}`}</title>
                </g>
              );
            })}
            {/* Live Player Beacon (mutated directly in rAF!) */}
            <circle
              ref={radarDotRef}
              cx={(VALLEY_SPAWN_X / VALLEY_WORLD_W) * 120}
              cy={(VALLEY_SPAWN_Y / VALLEY_WORLD_H) * 78}
              r={3.2}
              fill="#fef08a"
              stroke="#dc2626"
              strokeWidth={1.4}
            />
          </svg>
        </div>
      </div>

      {/* ========== BOTTOM-CENTER PERSISTENT POSE PILL (ONSEN SOAKING / CAMPFIRE WARMING) ========== */}
      {!activeModal && playerAction && playerAction.durationMs === undefined && (
        <div className="px-hud-bar fixed bottom-[max(0.65rem,env(safe-area-inset-bottom))] left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 md:bottom-3.5">
          <span className="px-plate">{playerAction.label}</span>
          {playerAction.propId === 'onsen_pool' && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playDoorOpen();
                onChangeZone('hotspring');
              }}
              className="px-btn"
            >
              <span>🌸 经典温泉</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              clearPlayerAction();
            }}
            className="px-btn"
          >
            <span>起身</span>
          </button>
        </div>
      )}

      {/* ========== BOTTOM-RIGHT QUICK INTERACT BUTTON (E) ========== */}
      {!activeModal && (
        <div className="px-hud-bar fixed right-2.5 bottom-[max(0.55rem,env(safe-area-inset-bottom))] z-20 inline-flex items-center gap-1 md:right-3 md:bottom-3">
          <button
            type="button"
            onClick={() => triggerNearestInteraction()}
            className="px-btn"
            title="与附近地标或居民互动 (快捷键 E)"
          >
            <span>✨ 互动 (E)</span>
          </button>
        </div>
      )}

      {/* ========== FLOATING COZY TOAST BANNER ========== */}
      {toastMsg && (
        <div className="pointer-events-none fixed top-16 left-1/2 z-30 w-[min(92vw,440px)] -translate-x-1/2">
          <div className="border-2 border-[#2a170b] bg-[#fff7dc]/96 px-3.5 py-2 text-center text-xs font-black text-[#3b210e] shadow-[0_4px_0_#2a170b]">
            {toastMsg}
          </div>
        </div>
      )}

      {/* ========== INTERACTIVE PIXEL MODALS (NPC DIALOGUE, POND, STATION, ARCADE, NOTICE) ========== */}
      {activeModal && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-3"
          onClick={() => setActiveModal(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="px-modal w-full max-w-sm"
            onClick={(e) => e.stopPropagation()}
          >
            {activeModal.kind === 'pond' && (
              <>
                <div className="px-modal-head">
                  <span className="text-xs font-black">🎣 绒溪木栈钓台</span>
                  <button type="button" onClick={() => setActiveModal(null)} className="px-close" aria-label="关闭">
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="space-y-3 p-4 text-xs font-bold text-[#3b210e]">
                  <p>碧绿的翡翠溪水在此汇成锦鲤莲塘，浮标微微轻晃，水底闪过几尾金红锦鲤！</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModal(null);
                        soundEngine.playClick();
                        onOpenFishing();
                      }}
                      className="px-btn justify-center py-2"
                    >
                      🎣 立刻垂钓
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModal(null);
                        soundEngine.playDoorOpen();
                        onChangeZone('pond');
                      }}
                      className="px-btn justify-center py-2"
                    >
                      🌊 经典鱼塘
                    </button>
                  </div>
                </div>
              </>
            )}

            {activeModal.kind === 'station' && (
              <>
                <div className="px-modal-head">
                  <span className="text-xs font-black">🚂 东东森林车站 · K404 列车</span>
                  <button type="button" onClick={() => setActiveModal(null)} className="px-close" aria-label="关闭">
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="space-y-3 p-4 text-xs font-bold text-[#3b210e]">
                  <p>深蓝琉璃瓦车站灯火温暖，K404 列车正停靠在南线铁轨上轻吐白烟。要直接登车出发吗？</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModal(null);
                        soundEngine.playDoorOpen();
                        onChangeZone('train');
                      }}
                      className="px-btn justify-center py-2"
                    >
                      🚂 登上 K404
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModal(null);
                        soundEngine.playDoorOpen();
                        onChangeZone('station');
                      }}
                      className="px-btn justify-center py-2"
                    >
                      🚉 经典车站
                    </button>
                  </div>
                </div>
              </>
            )}

            {activeModal.kind === 'arcade' && (
              <>
                <div className="px-modal-head">
                  <span className="text-xs font-black">🕹️ 福瑞夜市 · 霓虹街机亭</span>
                  <button type="button" onClick={() => setActiveModal(null)} className="px-close" aria-label="关闭">
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="space-y-3 p-4 text-xs font-bold text-[#3b210e]">
                  <p>霓虹屏幕闪烁着像素星光！想开启哪一场冒险挑战？</p>
                  <div className="grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModal(null);
                        soundEngine.playDoorOpen();
                        onChangeZone('dungeon');
                      }}
                      className="px-btn justify-center py-2"
                    >
                      🐾 福瑞的地牢冒险
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModal(null);
                        soundEngine.playDoorOpen();
                        onChangeZone('dorm');
                      }}
                      className="px-btn justify-center py-2"
                    >
                      🌙 躺平发育 · 猛鬼宿舍
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModal(null);
                        soundEngine.playDoorOpen();
                        onChangeZone('arcade');
                      }}
                      className="px-btn justify-center py-2"
                    >
                      🕹️ 逛像素游艺厅
                    </button>
                  </div>
                </div>
              </>
            )}

            {activeModal.kind === 'farm_crops' && (
              <>
                <div className="px-modal-head">
                  <span className="text-xs font-black">🍓 像素农场 · 草莓繁花田</span>
                  <button type="button" onClick={() => setActiveModal(null)} className="px-close" aria-label="关闭">
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="space-y-3 p-4 text-xs font-bold text-[#3b210e]">
                  <p>三垄木框花田里种满了香甜草莓、向日葵与郁金香！想浇水赏花，还是前往经典农场精细种植？</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModal(null);
                        soundEngine.playHeal();
                        vfxRef.current.spawnPetalShower(280, 412, 18, '💧 草莓花田喝饱泉水啦！');
                        showToast('💧 你给草莓与向日葵浇上清甜溪水，花叶闪闪发亮！');
                      }}
                      className="px-btn justify-center py-2"
                    >
                      💧 浇水赏花
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModal(null);
                        soundEngine.playDoorOpen();
                        onChangeZone('farm');
                      }}
                      className="px-btn justify-center py-2"
                    >
                      🌾 经典农场
                    </button>
                  </div>
                </div>
              </>
            )}

            {activeModal.kind === 'notice' && (
              <>
                <div className="px-modal-head">
                  <span className="text-xs font-black">📋 东东绒谷 · 2.5D 全景漫游布告</span>
                  <button type="button" onClick={() => setActiveModal(null)} className="px-close" aria-label="关闭">
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="space-y-2 p-4 text-xs font-bold text-[#3b210e]">
                  <p>• 🏡 <strong>中心庭院</strong>：推门进一楼客厅，右侧道旁古祠可摇铃祈福。</p>
                  <p>• 🌾 <strong>西北农场</strong>：红谷仓、旋转风车塔与草莓繁花田连片开放。</p>
                  <p>• 🎣 <strong>西南鱼塘</strong>：跨过朱栏石拱桥直达木栈钓台甩竿垂钓。</p>
                  <p>• ♨️ <strong>东北温泉</strong>：飞瀑、太湖石小岛、露天温泉池与林间篝火。</p>
                  <p>• 🚂 <strong>中南车站</strong>：蓝瓦森林车站与 K404 列车随时发车。</p>
                  <p>• 🏮 <strong>东南夜市</strong>：拉面馆、扭蛋机、霓虹街机、星愿喷泉与 404 动物园！</p>
                </div>
              </>
            )}

            {activeModal.kind === 'npc' && (
              <>
                <div className="px-modal-head">
                  <span className="text-xs font-black">
                    {activeModal.npc.emoji} {activeModal.npc.name} · {activeModal.npc.title}
                  </span>
                  <button type="button" onClick={() => setActiveModal(null)} className="px-close" aria-label="关闭">
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="space-y-3 p-4 text-xs leading-relaxed font-bold text-[#3b210e]">
                  <p>「{activeModal.npc.quotes[activeModal.quoteIdx]}」</p>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setActiveModal({
                          kind: 'npc',
                          npc: activeModal.npc,
                          quoteIdx: (activeModal.quoteIdx + 1) % activeModal.npc.quotes.length,
                        });
                      }}
                      className="px-btn"
                    >
                      💬 再聊一句
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      className="px-btn"
                    >
                      👋 挥手告别
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
