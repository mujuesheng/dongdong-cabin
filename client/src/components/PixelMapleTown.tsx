import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Compass,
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
  updateIsoCamera,
  type IsoCamera,
  type IsoRenderItem,
} from '../lib/isoPixelAtlas';
import {
  MAPLE_BENCH_POS,
  MAPLE_COLLISION,
  MAPLE_EMA_WISHES,
  MAPLE_FOX_MIKO_POS,
  MAPLE_H,
  MAPLE_HOTSPOTS,
  MAPLE_NOTICE_BULLETINS,
  MAPLE_NPCS,
  MAPLE_SHRINE_BLESSINGS,
  MAPLE_SPAWN,
  MAPLE_TAIYAKI_MENU,
  MAPLE_TAIYAKI_STOOL_POS,
  MAPLE_UMBRELLA_WORKS,
  MAPLE_W,
  MAPLE_WORLD_H,
  MAPLE_WORLD_W,
  renderMapleTownScene,
  type MapleBurstLeaf,
  type MapleHotspotDef,
  type MapleNpcProfile,
  type MapleTaiyakiTreat,
  type MapleUmbrellaArt,
} from '../lib/mapleTownScene';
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
import { isMapleParadeCleared } from '../lib/mapleParadeScript';
import { soundEngine } from '../lib/sound';
import { worldBgmEngine, type WorldBgmStatus } from '../lib/worldBgm';

export interface PixelMapleTownProps {
  character: CharacterConfig;
  pet: PetConfig;
  skyMode: SkyMode;
  onCycleSky: () => void;
  onOpenMap: () => void;
  onReturnStation: () => void;
  onOpenMapleParade: () => void;
  onOpenArcade?: () => void;
  onOpenPhoto?: () => void;
}

type ActiveMaplePanel =
  | null
  | 'taiyaki_menu'
  | 'parade_entrance'
  | 'station_confirm'
  | 'npc_fox_miko'
  | 'npc_raccoon';

const PET_MAPLE_LINES = [
  '哇～朱红拱桥下面有橙金小锦鲤在吐泡泡呢！🎏',
  '东北边的飞瀑水潭好凉爽，还有粉红荷花和小石灯呢！🌊',
  '团子丸烤的红豆鲷鱼烧香喷喷的，口水要流下来啦🍡',
  '天灯缓缓升起来，像一盏盏会飞的小太阳🏮',
  '绯樱姐姐的金铃叮当作响，真好听呀🦊',
  '油纸君画的红枫油纸伞转起来像盛开的大红花☂️',
  '飘落的红枫叶落在鼻尖上暖融融的🍁',
];

const BURST_LEAF_PALETTE: readonly [string, string][] = [
  ['#dc2626', '#fca5a5'],
  ['#ef4444', '#fed7aa'],
  ['#ea580c', '#fdba74'],
  ['#f59e0b', '#fef08a'],
  ['#b91c1c', '#f87171'],
];

const FOX_MIKO_WALK = { x: MAPLE_FOX_MIKO_POS.x, y: MAPLE_FOX_MIKO_POS.y + 20 } as const;

function measureCompactTagWidth(text: string, fontSize: number): number {
  let units = 0;
  for (const ch of text) {
    units += /[\u0020-\u007e]/.test(ch) ? fontSize * 0.56 : fontSize * 1.04;
  }
  return Math.max(38, Math.ceil(units + 10));
}

export function PixelMapleTown({
  character,
  pet,
  skyMode,
  onCycleSky,
  onOpenMap,
  onReturnStation,
  onOpenMapleParade,
  onOpenArcade: _onOpenArcade,
  onOpenPhoto: _onOpenPhoto,
}: PixelMapleTownProps) {
  void _onOpenArcade;
  void _onOpenPhoto;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const stageScrollRef = useRef<HTMLDivElement | null>(null);
  const koiRef = useRef<KoiOverlayHandle | null>(null);

  // Core UI & HUD state
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [mapleParadeCleared, setMapleParadeCleared] = useState<boolean>(() => isMapleParadeCleared());
  const [bgmStatus, setBgmStatus] = useState<WorldBgmStatus>(() => worldBgmEngine.getStatus());
  const [showAllTags, setShowAllTags] = useState(true);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [nearbyId, setNearbyId] = useState<string | null>(null);
  const [activePanel, setActivePanel] = useState<ActiveMaplePanel>(null);
  const [selectedTaiyaki, setSelectedTaiyaki] = useState<MapleTaiyakiTreat | null>(null);
  const [selectedUmbrella, setSelectedUmbrella] = useState<MapleUmbrellaArt | null>(
    MAPLE_UMBRELLA_WORKS[0]
  );
  const [npcQuoteIdx, setNpcQuoteIdx] = useState(0);
  const [playerAction, setPlayerAction] = useState<WorldPlayerActionState | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Mutable animation & camera refs for zero-rerender 60fps 2.5D scrolling loop
  const avatarRef = useRef({
    x: MAPLE_SPAWN.x as number,
    y: MAPLE_SPAWN.y as number,
    facing: 'right' as 'left' | 'right',
    moving: false,
  });
  const petRef = useRef({
    x: MAPLE_SPAWN.x - 24,
    y: MAPLE_SPAWN.y + 4,
    facing: 'right' as 'left' | 'right',
    state: 'idle' as 'idle' | 'walking' | 'sleeping' | 'happy',
  });
  const camRef = useRef<IsoCamera>({
    x: Math.max(0, Math.min(MAPLE_WORLD_W - MAPLE_W, MAPLE_SPAWN.x - MAPLE_W * 0.5)),
    y: Math.max(0, Math.min(MAPLE_WORLD_H - MAPLE_H, MAPLE_SPAWN.y - MAPLE_H * 0.5)),
  });
  const pathQueueRef = useRef<WalkPoint[]>([]);
  const pendingHotspotRef = useRef<MapleHotspotDef | null>(null);
  const pendingNpcRef = useRef<'fox_miko' | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const petBubbleRef = useRef<{ text: string; until: number } | null>(null);
  const playerActionRef = useRef<WorldPlayerActionState | null>(null);
  const preActionSafePosRef = useRef<{ x: number; y: number } | null>(null);
  const emaWishAtRef = useRef<number | null>(null);
  const noticeIdxRef = useRef<number>(0);
  const burstLeavesRef = useRef<MapleBurstLeaf[]>([]);
  const vfxRef = useRef<WorldInteractionVfxManager>(new WorldInteractionVfxManager());
  const toastTimerRef = useRef<number | null>(null);

  const hoveredIdRef = useRef<string | null>(null);
  const activePanelRef = useRef<ActiveMaplePanel>(null);
  const skyModeRef = useRef<SkyMode>(skyMode);
  const characterRef = useRef<CharacterConfig>(character);
  const petConfigRef = useRef<PetConfig>(pet);
  const mapleParadeClearedRef = useRef<boolean>(mapleParadeCleared);

  hoveredIdRef.current = hoveredId;
  activePanelRef.current = activePanel;
  skyModeRef.current = skyMode;
  characterRef.current = character;
  petConfigRef.current = pet;
  mapleParadeClearedRef.current = mapleParadeCleared;

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 3600);
  }, []);

  /** Convert world coordinates to normalized viewport coordinates for KoiParticleOverlay bursts */
  const burstAtWorld = useCallback(
    (
      worldX: number,
      worldY: number,
      color: string,
      opts?: { count?: number; withPaw?: boolean }
    ) => {
      const sx = Math.max(0.06, Math.min(0.94, (worldX - camRef.current.x) / MAPLE_W));
      const sy = Math.max(0.06, Math.min(0.94, (worldY - camRef.current.y) / MAPLE_H));
      koiRef.current?.burst(sx, sy, color, opts);
    },
    []
  );

  /** Spawn crisp layered crimson & gold maple leaf shower particles in world space! */
  const spawnMapleLeafShower = useCallback((originX: number, originY: number, count: number) => {
    const arr = burstLeavesRef.current;
    for (let i = 0; i < count; i++) {
      const [color, hiColor] = BURST_LEAF_PALETTE[i % BURST_LEAF_PALETTE.length];
      arr.push({
        x: originX + (Math.random() - 0.5) * 68,
        y: originY - 24 + (Math.random() - 0.5) * 24,
        vx: -18 + Math.random() * 36,
        vy: 14 + Math.random() * 20,
        life: 0,
        maxLife: 1.9 + Math.random() * 1.1,
        color,
        hiColor,
        phase: Math.random() * Math.PI * 2,
        size: i % 3 === 0 ? 1.8 : 1.3,
      });
    }
    if (arr.length > 96) {
      arr.splice(0, arr.length - 96);
    }
  }, []);

  /** Anti-Stuck Safe Exit: always restore player to verified walkable ochre/flagstone ground on stand-up! */
  const clearPlayerAction = useCallback(() => {
    if (playerActionRef.current !== null) {
      playerActionRef.current = null;
      setPlayerAction(null);
    }
    const av = avatarRef.current;
    const saved = preActionSafePosRef.current;
    if (saved && isPositionWalkable(saved.x, saved.y, MAPLE_COLLISION)) {
      av.x = saved.x;
      av.y = saved.y;
    } else if (!isPositionWalkable(av.x, av.y, MAPLE_COLLISION)) {
      const safe = findNearestWalkable(av.x, av.y, MAPLE_COLLISION, 120);
      if (safe) {
        av.x = safe.x;
        av.y = safe.y;
      } else {
        av.x = MAPLE_SPAWN.x;
        av.y = MAPLE_SPAWN.y;
      }
    }
    preActionSafePosRef.current = null;
  }, []);

  /** Save verified walkable pre-action position before entering any sit/sip/action pose! */
  const startPlayerAction = useCallback((next: WorldPlayerActionState) => {
    const av = avatarRef.current;
    if (!playerActionRef.current && isPositionWalkable(av.x, av.y, MAPLE_COLLISION)) {
      preActionSafePosRef.current = { x: av.x, y: av.y };
    } else if (!preActionSafePosRef.current) {
      const safe = findNearestWalkable(next.x, next.y, MAPLE_COLLISION, 120);
      if (safe) {
        preActionSafePosRef.current = safe;
      } else {
        preActionSafePosRef.current = { x: MAPLE_SPAWN.x, y: MAPLE_SPAWN.y };
      }
    }
    playerActionRef.current = next;
    setPlayerAction(next);
  }, []);

  const clearPlayerActionRef = useRef(clearPlayerAction);
  clearPlayerActionRef.current = clearPlayerAction;

  // Subscribe to BGM status, unified Honey Coin updates & maple_parade purification status
  useEffect(() => {
    setMapleParadeCleared(isMapleParadeCleared());
    const unsubBgm = worldBgmEngine.subscribe((st) => setBgmStatus(st));
    const onCoinsChanged = () => {
      setCoins(getTownHoneyCoins());
      setMapleParadeCleared(isMapleParadeCleared());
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
        el.scrollLeft = Math.round((el.scrollWidth - el.clientWidth) * 0.5);
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  // Execute hotspot interaction with authentic physical poses & rewards
  const activateHotspot = useCallback(
    (spot: MapleHotspotDef) => {
      const now = performance.now();

      if (spot.id === 'mapleStation') {
        soundEngine.playClick();
        setActivePanel('station_confirm');
        return;
      }

      if (spot.id === 'roadsideShrine') {
        // ⛩️ 竹林古石龛: cozy autumn blessing toast + daily +8🍯 incense offering reward!
        const reward = claimDailyActivityReward('maple_shrine_blessing' as DailyCozyActivityId, 8, 1);
        setCoins(reward.coinsTotal);
        const blessing =
          MAPLE_SHRINE_BLESSINGS[Math.floor(Math.random() * MAPLE_SHRINE_BLESSINGS.length)];

        vfxRef.current.spawnBellWave(170, 224, reward.granted ? `⛩️ 古石龛赐福！+${reward.coinsEarned}🍯` : '⛩️ 竹林古石龛 · 香烟袅袅✨');
        vfxRef.current.spawnSparkBurst(170, 220, '#fde047', 16);
        burstAtWorld(170, 224, '#fde047', { count: 18, withPaw: reward.granted });

        if (reward.granted) {
          soundEngine.playSecretUnlock();
          showToast(`⛩️ ${blessing}（上香祈福获赠 +${reward.coinsEarned}🍯）`);
        } else {
          soundEngine.playHeal();
          showToast(`⛩️ ${blessing}`);
        }
        return;
      }

      if (spot.id === 'noticeBoard') {
        // 📋 赤枫古镇告示栏: cycle charming Maple Town seasonal bulletins!
        soundEngine.playClick();
        const msg = MAPLE_NOTICE_BULLETINS[noticeIdxRef.current % MAPLE_NOTICE_BULLETINS.length];
        noticeIdxRef.current += 1;
        vfxRef.current.spawnFeedbackPill(1065, 588, '📋 浏览赤枫古镇告示栏', '#fdba74');
        burstAtWorld(1065, 606, '#fdba74', { count: 10 });
        showToast(msg);
        return;
      }

      if (spot.id === 'taiyakiStall') {
        // 🍡 团子丸鲷鱼烧抹茶摊: sit on wooden stool, sip warm matcha + taiyaki + daily +10🍯!
        const reward = claimDailyActivityReward('maple_taiyaki' as DailyCozyActivityId, 10, 2);
        setCoins(reward.coinsTotal);

        startPlayerAction({
          kind: 'sip_tea',
          x: MAPLE_TAIYAKI_STOOL_POS.x,
          y: MAPLE_TAIYAKI_STOOL_POS.y,
          facing: 'left',
          startedAt: now,
          cupColor: '#15803d',
          label: '🍡 品尝热抹茶与鲷鱼烧中',
          secondaryLabel: '🐕 和团子丸聊聊',
          propId: 'taiyakiStall',
        });

        if (reward.granted) {
          soundEngine.playSecretUnlock();
          vfxRef.current.spawnFeedbackPill(
            MAPLE_TAIYAKI_STOOL_POS.x,
            MAPLE_TAIYAKI_STOOL_POS.y - 46,
            `🍡 热鲷鱼烧配抹茶！+${reward.coinsEarned}🍯`,
            '#fde047'
          );
          burstAtWorld(MAPLE_TAIYAKI_STOOL_POS.x, MAPLE_TAIYAKI_STOOL_POS.y - 12, '#f97316', {
            count: 22,
            withPaw: true,
          });
          showToast(
            `🐕 团子丸递来刚烤好的红豆鲷鱼烧与热抹茶！获得 +${reward.coinsEarned}🍯（今日秋日补贴 ${reward.usedToday}/${reward.dailyLimit}）`
          );
        } else {
          soundEngine.playHeal();
          vfxRef.current.spawnFeedbackPill(
            MAPLE_TAIYAKI_STOOL_POS.x,
            MAPLE_TAIYAKI_STOOL_POS.y - 46,
            '🍵 现点热抹茶与鲷鱼烧，香气四溢～',
            '#86efac'
          );
          burstAtWorld(MAPLE_TAIYAKI_STOOL_POS.x, MAPLE_TAIYAKI_STOOL_POS.y - 12, '#fb923c', {
            count: 14,
          });
          showToast('🐕 团子丸：“汪！再来一尾酥脆鲷鱼烧配热抹茶吧～（今日秋日蜜罐币补贴已领完）”');
        }
        return;
      }

      if (spot.id === 'mapleBench') {
        // 🪑 红叶茶亭木长椅: sit in the autumn village square & shake falling maple leaves!
        soundEngine.playClick();
        startPlayerAction({
          kind: 'sit',
          x: MAPLE_BENCH_POS.x,
          y: MAPLE_BENCH_POS.y - 2,
          facing: 'right',
          startedAt: now,
          label: '🪑 广场赏枫听溪',
          secondaryLabel: '🍁 轻摇红枫树',
          propId: 'mapleBench',
        });
        vfxRef.current.spawnFeedbackPill(
          MAPLE_BENCH_POS.x,
          MAPLE_BENCH_POS.y - 42,
          '🍁 红叶长椅小坐，静赏漫镇秋色～',
          '#fbbf24'
        );
        return;
      }

      if (spot.id === 'umbrellaStall') {
        // ☂️ 油纸伞小摊 · 浣熊纸伞匠「油纸君」
        soundEngine.playClick();
        spawnMapleLeafShower(866, 535, 14);
        vfxRef.current.spawnPetalShower(866, 540, 12, '☂️ 油纸君：红枫油纸伞刚上完桐油！');
        burstAtWorld(866, 535, '#fb7185', { count: 18 });
        setNpcQuoteIdx((n) => (n + 1) % MAPLE_NPCS.raccoon_artisan.quotes.length);
        setActivePanel('npc_raccoon');
        return;
      }

      if (spot.id === 'emaRack') {
        // 🎋 古社绘马祈愿架: bell_ring + wish sparkle burst!
        soundEngine.playSecretUnlock();
        emaWishAtRef.current = now;
        startPlayerAction({
          kind: 'bell_ring',
          x: 990,
          y: 460,
          facing: 'right',
          startedAt: now,
          durationMs: 920,
          label: '🎋 挂上心愿绘马祈福中',
          propId: 'emaRack',
        });
        vfxRef.current.spawnBellWave(990, 396, '🎋 挂上心愿绘马！好运常伴✨');
        vfxRef.current.spawnSparkBurst(990, 390, '#fde047', 16);
        burstAtWorld(990, 410, '#fde047', { count: 22 });
        const wish = MAPLE_EMA_WISHES[Math.floor(Math.random() * MAPLE_EMA_WISHES.length)];
        showToast(`🎋 ${wish}`);
        return;
      }

      if (spot.id === 'lanternParadeGate') {
        // 🏮 赤枫百鬼夜行鸟居门: sleek non-spoiler entrance card
        soundEngine.playClick();
        vfxRef.current.spawnSparkBurst(
          1165,
          388,
          mapleParadeClearedRef.current ? '#fde047' : '#fb923c',
          14,
          mapleParadeClearedRef.current
            ? '✨ 赤枫祈愿鸟居暖光轻漾…'
            : '🏮 朱红鸟居灯火微明…'
        );
        setActivePanel('parade_entrance');
      }
    },
    [burstAtWorld, showToast, spawnMapleLeafShower, startPlayerAction]
  );

  // Secondary button handler on bottom-center physical action pill
  const handleSecondaryAction = useCallback(() => {
    const act = playerActionRef.current;
    if (!act) return;
    if (act.propId === 'taiyakiStall') {
      soundEngine.playClick();
      setSelectedTaiyaki(MAPLE_TAIYAKI_MENU[0]);
      setActivePanel('taiyaki_menu');
    } else if (act.propId === 'mapleBench') {
      soundEngine.playSecretUnlock();
      spawnMapleLeafShower(MAPLE_BENCH_POS.x + 16, MAPLE_BENCH_POS.y - 46, 24);
      vfxRef.current.spawnFeedbackPill(
        MAPLE_BENCH_POS.x,
        MAPLE_BENCH_POS.y - 50,
        '🍁 24片赤金红枫纷纷飘落！✨',
        '#fb923c'
      );
      burstAtWorld(MAPLE_BENCH_POS.x, MAPLE_BENCH_POS.y - 26, '#ef4444', {
        count: 24,
        withPaw: true,
      });
      showToast('🍁 你轻摇广场红枫枝，漫天赤红与金黄的枫叶旋舞着洒满石板路与清溪！');
    }
  }, [burstAtWorld, showToast, spawnMapleLeafShower]);

  const activateHotspotRef = useRef(activateHotspot);
  activateHotspotRef.current = activateHotspot;

  const openFoxMikoDialog = useCallback(() => {
    soundEngine.playClick();
    setNpcQuoteIdx((n) => (n + 1) % MAPLE_NPCS.fox_miko.quotes.length);
    vfxRef.current.spawnSparkBurst(
      MAPLE_FOX_MIKO_POS.x,
      MAPLE_FOX_MIKO_POS.y - 26,
      '#fde047',
      12,
      '🦊 绯樱：神乐金铃轻响，愿秋安～'
    );
    setActivePanel('npc_fox_miko');
  }, []);

  const openFoxMikoDialogRef = useRef(openFoxMikoDialog);
  openFoxMikoDialogRef.current = openFoxMikoDialog;

  const handleHotspotClick = (spot: MapleHotspotDef, immediate = false) => {
    const av = avatarRef.current;
    const dist = Math.hypot(av.x - spot.walkX, av.y - spot.walkY);
    if (immediate || dist < 60) {
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
      pendingNpcRef.current = null;
      activateHotspot(spot);
      return;
    }
    clearPlayerAction();
    const path = computeWalkPath(av.x, av.y, spot.walkX, spot.walkY, MAPLE_COLLISION, 12);
    pathQueueRef.current = path.length > 0 ? path : [{ x: spot.walkX, y: spot.walkY }];
    pendingHotspotRef.current = spot;
    pendingNpcRef.current = null;
    soundEngine.playClick();
  };

  const handleFoxMikoClick = () => {
    const av = avatarRef.current;
    if (Math.hypot(av.x - FOX_MIKO_WALK.x, av.y - FOX_MIKO_WALK.y) < 62) {
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
      pendingNpcRef.current = null;
      openFoxMikoDialog();
      return;
    }
    clearPlayerAction();
    const path = computeWalkPath(
      av.x,
      av.y,
      FOX_MIKO_WALK.x,
      FOX_MIKO_WALK.y,
      MAPLE_COLLISION,
      12
    );
    pathQueueRef.current = path.length > 0 ? path : [{ x: FOX_MIKO_WALK.x, y: FOX_MIKO_WALK.y }];
    pendingHotspotRef.current = null;
    pendingNpcRef.current = 'fox_miko';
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
        let closest: MapleHotspotDef | null = null;
        let closestNpc: 'fox_miko' | null = null;
        let best = 72;
        for (const sp of MAPLE_HOTSPOTS) {
          const d = Math.hypot(av.x - sp.walkX, av.y - sp.walkY);
          if (d < best) {
            best = d;
            closest = sp;
            closestNpc = null;
          }
        }
        const dFoxMiko = Math.hypot(av.x - FOX_MIKO_WALK.x, av.y - FOX_MIKO_WALK.y);
        if (dFoxMiko < best) {
          best = dFoxMiko;
          closest = null;
          closestNpc = 'fox_miko';
        }
        if (closestNpc === 'fox_miko') {
          e.preventDefault();
          openFoxMikoDialogRef.current();
        } else if (closest) {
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

  // Main 60fps 2.5D Maple Lantern Town loop (1280×840 Seamless World -> 640×360 Smooth Camera -> 1280×720 Canvas)
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let nearCheckAccum = 0;

    // Snap camera immediately on mount so the diagonal arch bridge, maples, ginkgo & waterfall frame the opening view
    updateIsoCamera(
      camRef.current,
      avatarRef.current.x,
      avatarRef.current.y,
      MAPLE_W,
      MAPLE_H,
      MAPLE_WORLD_W,
      MAPLE_WORLD_H,
      0,
      true
    );

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const av = avatarRef.current;
      const pt = petRef.current;

      // Expire timed physical actions (ema wish bell_ring) with safe-exit verification!
      const curAction = playerActionRef.current;
      if (curAction?.durationMs !== undefined && now - curAction.startedAt >= curAction.durationMs) {
        clearPlayerActionRef.current();
      }
      const activeAction = playerActionRef.current;

      // Update player position in 1280×840 world space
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
          const speed = 134 * dt;
          const moved = moveWithCollision(
            av.x,
            av.y,
            (vx / len) * speed,
            (vy / len) * speed,
            MAPLE_COLLISION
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
          if (dist < 4.5) {
            av.x = wp.x;
            av.y = wp.y;
            pathQueueRef.current.shift();
            av.moving = pathQueueRef.current.length > 0;
            if (pathQueueRef.current.length === 0) {
              if (pendingHotspotRef.current) {
                const spot = pendingHotspotRef.current;
                pendingHotspotRef.current = null;
                activateHotspotRef.current(spot);
              } else if (pendingNpcRef.current === 'fox_miko') {
                pendingNpcRef.current = null;
                openFoxMikoDialogRef.current();
              }
            }
          } else {
            const speed = Math.min(dist, 146 * dt);
            const moved = moveWithCollision(
              av.x,
              av.y,
              (dx / dist) * speed,
              (dy / dist) * speed,
              MAPLE_COLLISION
            );
            av.x = moved.x;
            av.y = moved.y;
            av.moving = moved.moved;
            if (dx < -0.5) av.facing = 'left';
            if (dx > 0.5) av.facing = 'right';
            if (!moved.moved) {
              const finalGoal = pathQueueRef.current[pathQueueRef.current.length - 1];
              const reroute = finalGoal
                ? computeWalkPath(av.x, av.y, finalGoal.x, finalGoal.y, MAPLE_COLLISION, 12)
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
                  } else if (pendingNpcRef.current === 'fox_miko') {
                    pendingNpcRef.current = null;
                    openFoxMikoDialogRef.current();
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

      // Collision-aware companion pet follow (crosses diagonal arch bridge smoothly!)
      const rawPetX = av.x + (av.facing === 'right' ? -24 : 24);
      const rawPetY = av.y + 4;
      const petGoal = isPositionWalkable(rawPetX, rawPetY, MAPLE_COLLISION)
        ? { x: rawPetX, y: rawPetY }
        : findNearestWalkable(rawPetX, rawPetY, MAPLE_COLLISION, 72) ??
          findNearestWalkable(av.x, av.y, MAPLE_COLLISION, 96) ?? { x: pt.x, y: pt.y };
      const pdx = petGoal.x - pt.x;
      const pdy = petGoal.y - pt.y;
      const pdist = Math.hypot(pdx, pdy);
      if (pdist > 10) {
        const pStep = Math.min(pdist, 114 * dt);
        let pMoved = moveWithCollision(
          pt.x,
          pt.y,
          (pdx / pdist) * pStep,
          (pdy / pdist) * pStep,
          MAPLE_COLLISION
        );
        if (!pMoved.moved && pdist > 16) {
          const petPath = computeWalkPath(pt.x, pt.y, petGoal.x, petGoal.y, MAPLE_COLLISION, 14);
          if (petPath.length > 0) {
            const wdx = petPath[0].x - pt.x;
            const wdy = petPath[0].y - pt.y;
            const wdist = Math.hypot(wdx, wdy) || 1;
            pMoved = moveWithCollision(
              pt.x,
              pt.y,
              (wdx / wdist) * Math.min(wdist, pStep),
              (wdy / wdist) * Math.min(wdist, pStep),
              MAPLE_COLLISION
            );
          }
        }
        pt.x = pMoved.x;
        pt.y = pMoved.y;
        pt.facing = pdx < 0 ? 'left' : 'right';
        pt.state = pMoved.moved ? 'walking' : 'idle';
      } else {
        if (!isPositionWalkable(pt.x, pt.y, MAPLE_COLLISION)) {
          const safe = findNearestWalkable(pt.x, pt.y, MAPLE_COLLISION, 72);
          if (safe) {
            pt.x = safe.x;
            pt.y = safe.y;
          }
        }
        pt.state = petBubbleRef.current && now < petBubbleRef.current.until ? 'happy' : 'idle';
      }

      // Smooth-follow 2.5D camera & zero-rerender SVG viewBox synchronization
      updateIsoCamera(
        camRef.current,
        av.x,
        av.y,
        MAPLE_W,
        MAPLE_H,
        MAPLE_WORLD_W,
        MAPLE_WORLD_H,
        dt
      );
      const camX = Math.round(camRef.current.x);
      const camY = Math.round(camRef.current.y);
      if (svgRef.current) {
        svgRef.current.setAttribute('viewBox', `${camX} ${camY} ${MAPLE_W} ${MAPLE_H}`);
      }

      // Update tree-shake maple leaf burst particles
      const leaves = burstLeavesRef.current;
      for (let i = leaves.length - 1; i >= 0; i--) {
        const lf = leaves[i];
        lf.life += dt;
        if (lf.life >= lf.maxLife) {
          leaves.splice(i, 1);
          continue;
        }
        lf.x += (lf.vx + Math.sin(lf.life * 4.5 + lf.phase) * 22) * dt;
        lf.y += lf.vy * dt;
        lf.vy += 4.5 * dt;
      }

      // Periodic proximity check for tag highlight
      nearCheckAccum += dt;
      if (nearCheckAccum >= 0.14) {
        nearCheckAccum = 0;
        let near: string | null = null;
        let best = 68;
        for (const sp of MAPLE_HOTSPOTS) {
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

          const tSec = now / 1000;
          const emaWishElapsedSec =
            emaWishAtRef.current !== null ? (now - emaWishAtRef.current) / 1000 : null;

          const playerSortY = activeAction ? activeAction.y + 0.5 : av.y;
          const dynamicActors: IsoRenderItem[] = [
            {
              sortY: pt.y,
              draw: (c) => {
                drawWorldPet(c, pt.x, pt.y, petConfigRef.current, pt.facing, pt.state, now);
                if (bubbleText) {
                  drawPetSpeechBubble(c, pt.x, pt.y - 26, bubbleText, now);
                }
              },
            },
            {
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
            },
          ];

          renderMapleTownScene(ctx, {
            timeMs: now,
            skyMode: skyModeRef.current,
            hoveredId: hoveredIdRef.current,
            emaWishElapsedSec,
            mapleParadeCleared: mapleParadeClearedRef.current,
            camX,
            camY,
            extraItems: dynamicActors,
            activePropId: activeAction?.propId ?? null,
            burstLeaves: burstLeavesRef.current,
            onRenderWorldVfx: (c) => vfxRef.current.render(c, tSec),
          });
        }
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Ground click-to-walk in 1280×840 world coordinates + pet patting + automatic stand-up
  const handleGroundClick = (e: React.MouseEvent<SVGRectElement>) => {
    if (activePanel) return;
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const vx = ((e.clientX - rect.left) / rect.width) * MAPLE_W;
    const vy = ((e.clientY - rect.top) / rect.height) * MAPLE_H;
    const worldX = Math.round(camRef.current.x) + vx;
    const worldY = Math.round(camRef.current.y) + vy;

    // Companion pet pat check
    const pt = petRef.current;
    if (Math.hypot(worldX - pt.x, worldY - (pt.y - 10)) < 24) {
      soundEngine.playCatMeow();
      petBubbleRef.current = {
        text: PET_MAPLE_LINES[Math.floor(Math.random() * PET_MAPLE_LINES.length)],
        until: performance.now() + 3400,
      };
      vfxRef.current.spawnHeartBurst(pt.x, pt.y, 6, '🍁 一起赏红枫～');
      burstAtWorld(pt.x, pt.y - 8, '#fb923c', { count: 14, withPaw: true });
      return;
    }

    clearPlayerAction();
    const { bounds } = MAPLE_COLLISION;
    const tx = Math.max(bounds.x + 2, Math.min(bounds.x + bounds.w - 2, worldX));
    const ty = Math.max(bounds.y + 2, Math.min(bounds.y + bounds.h - 2, worldY));
    pendingHotspotRef.current = null;
    pendingNpcRef.current = null;
    const av = avatarRef.current;
    const path = computeWalkPath(av.x, av.y, tx, ty, MAPLE_COLLISION, 12);
    if (path.length > 0) {
      pathQueueRef.current = path;
    }
  };

  const musicOn = !bgmStatus.muted && bgmStatus.playing;
  const skyLabel = skyMode === 'day' ? '红叶昼' : skyMode === 'sunset' ? '赤枫暮' : '灯火夜';

  // Hide ALL floating tags while seated/sipping/performing an action so tags NEVER cover the character's face!
  const visibleTags = playerAction
    ? []
    : MAPLE_HOTSPOTS.filter((sp) => showAllTags || hoveredId === sp.id || nearbyId === sp.id);

  const activeNpcProfile: MapleNpcProfile | null =
    activePanel === 'npc_fox_miko'
      ? MAPLE_NPCS.fox_miko
      : activePanel === 'npc_raccoon'
        ? MAPLE_NPCS.raccoon_artisan
        : null;

  const initViewBox = `${Math.round(camRef.current.x)} ${Math.round(camRef.current.y)} ${MAPLE_W} ${MAPLE_H}`;

  return (
    <div
      data-px-theme="maple"
      className="game-no-select relative h-full w-full overflow-hidden bg-[#1e2d18]"
    >
      {/* ========== FULL-BLEED EDGE-TO-EDGE 16:9 STAGE ON DESKTOP/LANDSCAPE, PANNABLE ON PORTRAIT PHONES ========== */}
      <div
        ref={stageScrollRef}
        className="no-scrollbar touch-pan-x-smooth relative flex h-full w-full items-center overflow-x-auto overflow-y-hidden md:justify-center md:overflow-hidden [@media(orientation:landscape)]:justify-center [@media(orientation:landscape)]:overflow-hidden"
      >
        <div className="relative aspect-video h-full shrink-0 md:h-[max(100dvh,calc(100vw*9/16))] md:w-[max(100vw,calc(100dvh*16/9))] [@media(orientation:landscape)]:h-[max(100dvh,calc(100vw*9/16))] [@media(orientation:landscape)]:w-[max(100vw,calc(100dvh*16/9))]">
          <canvas
            ref={canvasRef}
            data-webgl2-scene="coastal_water"
            width={MAPLE_W * 2}
            height={MAPLE_H * 2}
            className="pixel-art block h-full w-full"
            style={{ imageRendering: 'pixelated' }}
          />

          {/* World-Locked Interactive SVG Overlay (viewBox updated via ref at 60fps, zero React re-renders!) */}
          <svg
            ref={svgRef}
            viewBox={initViewBox}
            preserveAspectRatio="none"
            className="game-no-select absolute inset-0 h-full w-full"
          >
            {/* Full 1280×840 Walkable World & Pet Pat Click Target */}
            <rect
              x="0"
              y="0"
              width={MAPLE_WORLD_W}
              height={MAPLE_WORLD_H}
              fill="transparent"
              onClick={handleGroundClick}
              className="cursor-pointer"
            />

            {/* 8 Interactive 2.5D Maple Lantern Town Hotspots */}
            {MAPLE_HOTSPOTS.map((sp) => {
              const tooltipText =
                sp.id === 'lanternParadeGate'
                  ? mapleParadeCleared
                    ? '✨ 赤枫祈愿鸟居（已净化）'
                    : '⛩️ 百鬼鸟居（异象封印）'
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

            {/* Dedicated Shrine Maiden Fox 「绯樱」 direct chat hitbox beside the Grand Vermilion Torii */}
            <rect
              x={MAPLE_FOX_MIKO_POS.x - 14}
              y={MAPLE_FOX_MIKO_POS.y - 44}
              width="28"
              height="48"
              rx="4"
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoveredId('fox_miko')}
              onMouseLeave={() =>
                setHoveredId((prev) => (prev === 'fox_miko' ? null : prev))
              }
              onClick={(e) => {
                e.stopPropagation();
                handleFoxMikoClick();
              }}
            >
              <title>🦊 赤狐巫女 · 绯樱</title>
            </rect>

            {hoveredId === 'fox_miko' && !playerAction && (
              <g className="pointer-events-none">
                <rect
                  x={MAPLE_FOX_MIKO_POS.x - 27.1}
                  y={MAPLE_FOX_MIKO_POS.y - 59.9}
                  width="54"
                  height="14.5"
                  rx="3"
                  fill="#18080a"
                  opacity="0.62"
                />
                <rect
                  x={MAPLE_FOX_MIKO_POS.x - 28}
                  y={MAPLE_FOX_MIKO_POS.y - 61}
                  width="54"
                  height="14.5"
                  rx="3"
                  fill="#2b1014"
                  fillOpacity="0.96"
                  stroke="#fb923c"
                  strokeWidth="1"
                />
                <polygon
                  points={`${MAPLE_FOX_MIKO_POS.x - 2.3},${MAPLE_FOX_MIKO_POS.y - 46.5} ${MAPLE_FOX_MIKO_POS.x + 2.3},${MAPLE_FOX_MIKO_POS.y - 46.5} ${MAPLE_FOX_MIKO_POS.x},${MAPLE_FOX_MIKO_POS.y - 43.8}`}
                  fill="#fb923c"
                />
                <text
                  x={MAPLE_FOX_MIKO_POS.x}
                  y={MAPLE_FOX_MIKO_POS.y - 51.8}
                  textAnchor="middle"
                  fontSize="5.4"
                  fontWeight="800"
                  fill="#fff7ed"
                  style={{ userSelect: 'none' }}
                >
                  🦊 绯樱 · 对话
                </text>
              </g>
            )}

            {/* Compact World-Locked Floating Tags (Hidden automatically while seated/sipping/acting!) */}
            {visibleTags.map((sp) => {
              const isNear = nearbyId === sp.id;
              const isHover = hoveredId === sp.id;
              const isFocused = isHover || (!hoveredId && isNear);
              const isTorii = sp.id === 'lanternParadeGate';
              const useDetail = isHover || (isFocused && !showAllTags);
              const resolvedEmoji = isTorii ? (mapleParadeCleared ? '✨' : '⛩️') : sp.emoji;
              const resolvedLabel = isTorii
                ? mapleParadeCleared
                  ? '赤枫祈愿鸟居（已净化）'
                  : '百鬼鸟居（异象封印）'
                : sp.label;
              const resolvedShortLabel = isTorii
                ? mapleParadeCleared
                  ? '赤枫祈愿鸟居（已净化）'
                  : '百鬼鸟居（异象封印）'
                : sp.shortLabel;
              const resolvedSubLabel = isTorii
                ? mapleParadeCleared
                  ? '已净化 · 重温《赤枫百鬼夜行》'
                  : '异象封印 · 进入《赤枫百鬼夜行》'
                : sp.subLabel;
              const resolvedAccent = isTorii
                ? mapleParadeCleared
                  ? '#fbbf24'
                  : '#ef4444'
                : sp.accent;
              const titleText = useDetail
                ? `${resolvedEmoji} ${resolvedLabel}`
                : isTorii
                  ? `${resolvedEmoji} ${resolvedShortLabel}`
                  : `${resolvedEmoji}${resolvedShortLabel}`;
              const hintText = isNear ? '按 E / 点击互动' : resolvedSubLabel;

              const titleFs = useDetail ? 6.0 : isTorii ? 5.0 : 5.4;
              const hintFs = 4.5;
              const boxW = Math.min(
                useDetail ? 124 : isTorii ? 98 : 62,
                Math.max(
                  measureCompactTagWidth(titleText, titleFs),
                  useDetail ? measureCompactTagWidth(hintText, hintFs) : 0
                )
              );
              const boxH = useDetail ? 17.5 : 11.2;
              const cx = Math.max(
                boxW / 2 + 8,
                Math.min(MAPLE_WORLD_W - boxW / 2 - 8, sp.tagX)
              );
              const ty = Math.max(8, Math.min(MAPLE_WORLD_H - boxH - 8, sp.tagY));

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
                    fill="#18080a"
                    opacity="0.62"
                  />
                  <rect
                    x={cx - boxW / 2}
                    y={ty}
                    width={boxW}
                    height={boxH}
                    rx="3"
                    fill={isTorii && !mapleParadeCleared ? '#1e0812' : '#2b1014'}
                    fillOpacity={isFocused ? '0.96' : '0.88'}
                    stroke={isFocused ? resolvedAccent : isTorii ? resolvedAccent : '#f59e0b'}
                    strokeWidth={isFocused ? '1.05' : '0.68'}
                  />
                  <polygon
                    points={`${cx - 2.3},${ty + boxH} ${cx + 2.3},${ty + boxH} ${cx},${ty + boxH + 2.7}`}
                    fill={isFocused ? resolvedAccent : isTorii ? resolvedAccent : '#f59e0b'}
                  />
                  <text
                    x={cx}
                    y={ty + (useDetail ? 7.6 : 7.5)}
                    textAnchor="middle"
                    fontSize={titleFs}
                    fontWeight="800"
                    fill={isTorii && !mapleParadeCleared ? '#fecaca' : '#fff7ed'}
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
                      fill={isNear ? '#fde047' : '#fed7aa'}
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
          <div className="px-hud-bar pointer-events-auto flex-wrap justify-center gap-1.5 px-3 py-1.5">
            <span className="text-xs font-black whitespace-nowrap text-[var(--px-fg)]">
              {playerAction.label}
            </span>
            {playerAction.secondaryLabel && (
              <button
                type="button"
                onClick={handleSecondaryAction}
                className="px-btn px-btn-accent"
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
                className="px-btn"
              >
                起身
              </button>
            )}
          </div>
        </div>
      )}

      {/* ========== FLOATING TOAST BANNER ========== */}
      {toastMsg && !playerAction && (
        <div className="pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-30 w-[min(92vw,480px)] -translate-x-1/2">
          <div className="px-hud-bar w-full justify-center px-3.5 py-2 text-center text-xs font-black text-[var(--px-fg)]">
            {toastMsg}
          </div>
        </div>
      )}

      {/* ========== SLIM SINGLE-ROW TOP HUD (MOBILE & DESKTOP) ========== */}
      <div className="pointer-events-none fixed top-[max(0.5rem,env(safe-area-inset-top))] right-2 left-2 z-20 flex items-center justify-between gap-1.5 md:top-3 md:right-3 md:left-3 [@media(max-height:460px)]:top-1.5">
        <div className="px-hud-bar pointer-events-auto min-w-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onOpenMap();
            }}
            title="世界地图"
            className="px-btn"
          >
            <MapIcon className="h-3.5 w-3.5 shrink-0" />
            <span>地图</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playDoorOpen();
              onReturnStation();
            }}
            title="乘车返回东东森林车站"
            className="px-btn"
          >
            <TrainFront className="h-3.5 w-3.5 shrink-0" />
            <span>返回</span>
          </button>

          <span className="px-plate min-w-0">
            <span className="truncate">🍁 赤枫镇</span>
            <span className="shrink-0 opacity-45">·</span>
            <span className="shrink-0">🍯 {coins}</span>
          </span>
        </div>

        <div className="px-hud-bar pointer-events-auto shrink-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onCycleSky();
            }}
            title={`切换天色（当前：${skyLabel}）`}
            aria-label={`切换天色（当前：${skyLabel}）`}
            className="px-btn px-btn-icon"
          >
            {skyMode === 'day' ? (
              <Sun className="h-3.5 w-3.5" />
            ) : skyMode === 'sunset' ? (
              <Sunset className="h-3.5 w-3.5" />
            ) : (
              <Moon className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setShowAllTags((v) => !v);
            }}
            data-active={showAllTags ? 'true' : undefined}
            title={showAllTags ? '隐藏场景标签' : '显示场景标签'}
            aria-label={showAllTags ? '隐藏场景标签' : '显示场景标签'}
            className="px-btn px-btn-icon"
          >
            <Compass className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              worldBgmEngine.unlock();
              worldBgmEngine.toggleMute();
            }}
            data-active={musicOn ? 'true' : undefined}
            title={musicOn ? `静音音乐（${bgmStatus.title}）` : '开启背景音乐'}
            aria-label={musicOn ? '静音音乐' : '开启背景音乐'}
            className="px-btn px-btn-icon"
          >
            {musicOn ? <Music className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5 opacity-75" />}
          </button>
        </div>
      </div>

      {/* ========== MODAL 1: 🍡 团子丸鲷鱼烧抹茶摊 · 柴犬师傅「团子丸」 ========== */}
      {activePanel === 'taiyaki_menu' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3"
          onClick={() => setActivePanel(null)}
        >
          <div
            data-px-theme="maple"
            className="px-modal w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head">
              <div className="flex items-center gap-2 text-sm font-black">
                <span>🐕</span>
                <span>团子丸鲷鱼烧抹茶摊 · 「团子丸」</span>
              </div>
              <button
                type="button"
                onClick={() => setActivePanel(null)}
                aria-label="关闭"
                className="px-close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-4 text-[var(--px-fg)]">
              <p className="px-card px-3 py-2 text-xs leading-relaxed font-bold">
                🐕 团子丸：{MAPLE_NPCS.shiba_chef.intro}
              </p>

              <div className="space-y-2">
                {MAPLE_TAIYAKI_MENU.map((treat) => {
                  const picked = selectedTaiyaki?.id === treat.id;
                  return (
                    <button
                      key={treat.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playHeal();
                        setSelectedTaiyaki(treat);
                        vfxRef.current.spawnFeedbackPill(
                          MAPLE_TAIYAKI_STOOL_POS.x,
                          MAPLE_TAIYAKI_STOOL_POS.y - 46,
                          `${treat.emoji} ${treat.name}！`,
                          '#fdba74'
                        );
                        koiRef.current?.burst(0.5, 0.5, '#f97316', { count: 16 });
                      }}
                      className={`px-card flex w-full cursor-pointer items-start gap-2.5 px-3 py-2 text-left transition hover:brightness-110 ${
                        picked ? 'ring-2 ring-[var(--px-accent)]' : ''
                      }`}
                    >
                      <span className="mt-0.5 text-xl">{treat.emoji}</span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-black text-[var(--px-fg)]">{treat.name}</div>
                        <div className="mt-0.5 text-[11px] leading-snug font-semibold text-[var(--px-muted)]">
                          {treat.desc}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedTaiyaki && (
                <div className="px-card border-[var(--px-accent)] px-3 py-2 text-xs leading-relaxed font-bold">
                  {selectedTaiyaki.quote}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="px-btn px-btn-accent px-4 py-1.5 text-xs"
                >
                  继续赏枫品茶 ✨
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========== MODAL 2: 🏮 赤枫百鬼夜行鸟居门 (NON-SPOILER ENTRANCE CARD) ========== */}
      {activePanel === 'parade_entrance' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3"
          onClick={() => setActivePanel(null)}
        >
          <div
            data-px-theme="parade"
            className="px-modal w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head">
              <div className="flex items-center gap-2 text-sm font-black">
                <Sparkles className="h-4 w-4 text-[var(--px-accent)]" />
                <span>
                  {mapleParadeCleared
                    ? '赤枫祈愿鸟居（已净化）· 《赤枫百鬼夜行》'
                    : '百鬼鸟居（异象封印）· 《赤枫百鬼夜行》'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActivePanel(null)}
                aria-label="关闭"
                className="px-close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3.5 p-4 text-[var(--px-fg)]">
              <div className="px-card p-3 text-xs leading-relaxed font-semibold">
                {mapleParadeCleared
                  ? '异象封印早已散去，澄澈秋霞与暖金百灯洒满赤枫石阶。朱红古鸟居下神乐铃声清越，古镇重归温暖与安宁——随时可再访此间，重温那场奇幻的百灯夜行。'
                  : '暮色漫过赤枫山岭，高耸的朱红古鸟居下悬满摇曳红灯笼，点点暖琥珀萤火在石阶间浮沉。一纸泛黄的红灯笼古镇守则静静候在门前，一场东方志怪沉浸式夜行探秘正悄然启幕……'}
              </div>

              <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-black">
                {mapleParadeCleared ? (
                  <>
                    <div className="px-card px-2 py-2">✨ 暖灯祈愿</div>
                    <div className="px-card px-2 py-2">🍁 澄澈古道</div>
                    <div className="px-card px-2 py-2">🦊 绯樱守望</div>
                  </>
                ) : (
                  <>
                    <div className="px-card px-2 py-2">🏮 红灯古道</div>
                    <div className="px-card px-2 py-2">📜 守则怪谈</div>
                    <div className="px-card px-2 py-2">🦊 辨明真伪</div>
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
                  className="px-btn px-3.5 py-1.5 text-xs"
                >
                  先逛古镇
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSecretUnlock();
                    setActivePanel(null);
                    onOpenMapleParade();
                  }}
                  className="px-btn px-btn-accent px-4 py-1.5 text-xs"
                >
                  <span>{mapleParadeCleared ? '✨ 重温百灯夜行' : '🏮 踏入朱红鸟居'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========== MODAL 3: 🚉 赤枫古巷车站 RETURN CONFIRMATION ========== */}
      {activePanel === 'station_confirm' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3"
          onClick={() => setActivePanel(null)}
        >
          <div
            className="px-modal w-full max-w-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head">
              <div className="flex items-center gap-2 text-sm font-black">
                <span>🚉</span>
                <span>赤枫古巷车站</span>
              </div>
              <button
                type="button"
                onClick={() => setActivePanel(null)}
                aria-label="关闭"
                className="px-close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-4 text-xs leading-relaxed font-bold text-[var(--px-fg)]">
              <p className="px-card p-3">
                秋枫红金专列已在木质站台鸣笛候发，准备搭乘列车返回温暖的「东东森林车站」吗？
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="px-btn px-3 py-1.5 text-xs"
                >
                  再赏红枫
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playDoorOpen();
                    setActivePanel(null);
                    onReturnStation();
                  }}
                  className="px-btn px-btn-accent px-4 py-1.5 text-xs"
                >
                  🚉 乘车返回
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========== MODAL 4: EXCLUSIVE AUTUMN NPC CHAT (赤狐巫女「绯樱」 / 浣熊纸伞匠「油纸君」) ========== */}
      {activeNpcProfile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3"
          onClick={() => setActivePanel(null)}
        >
          <div
            className="px-modal w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-modal-head">
              <div className="flex items-center gap-2 text-sm font-black">
                <span>{activeNpcProfile.emoji}</span>
                <span>
                  {activeNpcProfile.title}「{activeNpcProfile.name}」
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActivePanel(null)}
                aria-label="关闭"
                className="px-close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-4 text-[var(--px-fg)]">
              <p className="text-[11px] leading-relaxed font-semibold text-[var(--px-muted)]">
                {activeNpcProfile.intro}
              </p>

              <div className="px-card px-3 py-2.5 text-xs leading-relaxed font-black">
                “{activeNpcProfile.quotes[npcQuoteIdx % activeNpcProfile.quotes.length]}”
              </div>

              {/* Extra wagasa showcase cards when visiting Raccoon Artisan 「油纸君」 */}
              {activeNpcProfile.id === 'raccoon_artisan' && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-black text-[var(--px-muted)]">
                    ☂️ 轻点赏鉴油纸君的手绘油纸伞：
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {MAPLE_UMBRELLA_WORKS.map((work) => {
                      const picked = selectedUmbrella?.id === work.id;
                      return (
                        <button
                          key={work.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setSelectedUmbrella(work);
                            spawnMapleLeafShower(866, 535, 10);
                            koiRef.current?.burst(0.55, 0.55, work.palette, { count: 14 });
                          }}
                          className={`px-card flex cursor-pointer items-start gap-2 px-2.5 py-1.5 text-left transition hover:brightness-110 ${
                            picked ? 'ring-2 ring-[var(--px-accent)]' : ''
                          }`}
                        >
                          <span className="text-lg">{work.emoji}</span>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-black text-[var(--px-fg)]">{work.name}</div>
                            <div className="text-[11px] leading-snug font-semibold text-[var(--px-muted)]">
                              {work.desc}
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
                  className="px-btn px-3 py-1.5 text-xs"
                >
                  换句聊聊 💬
                </button>
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="px-btn px-btn-accent px-4 py-1.5 text-xs"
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
