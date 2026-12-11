import React, { useEffect, useRef, useState } from 'react';
import {
  Compass,
  Gamepad2,
  Home,
  Map as MapIcon,
  Menu,
  Music,
  Sparkles,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ARCADE_H,
  ARCADE_STATIONS,
  ARCADE_W,
  renderArcadeHallScene,
  type ArcadeDepthLayer,
  type ArcadeStationDef,
} from '../lib/arcadeRoomScene';
import {
  isPositionWalkable,
  moveWithCollision,
  type ZoneCollisionMap,
} from '../lib/collision';
import type { CharacterConfig, PetConfig } from '../lib/character';
import type { WorldZone } from '../lib/world';
import type { SkyMode } from './PixelCabinExterior';
import { drawWorldCharacter, drawWorldPet } from '../lib/pixelRenderer';
import { drawPetSpeechBubble, getActivePetBubbleText } from '../lib/petEmotes';
import {
  PLAYER_EMOTES,
  PLAYER_EMOTE_DURATION_MS,
  drawPlayerEmote,
  type ActivePlayerEmote,
  type PlayerEmoteId,
} from '../lib/playerEmotes';
import { getTownHoneyCoins } from '../lib/townEconomy';
import { soundEngine } from '../lib/sound';
import { worldBgmEngine, type WorldBgmStatus } from '../lib/worldBgm';

export interface PixelArcadeHallProps {
  skyMode: SkyMode;
  character: CharacterConfig;
  pet: PetConfig;
  onChangeZone: (zone: WorldZone) => void;
  onOpenMap: () => void;
  onOpenArcade: () => void;
  onLaunchArcadeGame: (gameId: string) => void;
  onOpenStudio?: (tab?: 'character' | 'pet') => void;
  onOpenJukebox?: () => void;
  onOpenTrophyHall?: () => void;
  onOpenPetCare?: () => void;
  onOpenGuide?: () => void;
  onTakePhoto?: (snapshotDataUrl: string | null, zoneLabel: string) => void;
  equippedTitleLabel?: string;
}

// 1280x720 collision geometry matching Tier B floor islands & Tier C study desks
const ARCADE_HALL_COLLISION: ZoneCollisionMap = {
  bounds: { x: 40, y: 274, w: 1200, h: 406 },
  blocked: [
    // Tier B central floor islands
    { x: 84, y: 392, w: 184, h: 92 }, // racer
    { x: 342, y: 386, w: 148, h: 98 }, // skyrunner3d
    { x: 568, y: 390, w: 162, h: 94 }, // pinball
    { x: 798, y: 394, w: 172, h: 90 }, // cards_table
    { x: 1026, y: 394, w: 184, h: 90 }, // board_table
    // Tier C lower scholar & geek study desks
    { x: 118, y: 584, w: 268, h: 96 }, // demidovich
    { x: 498, y: 584, w: 288, h: 96 }, // leetcode100
    { x: 898, y: 584, w: 256, h: 96 }, // csquiz
  ],
};

function getDepthLayerForY(y: number): ArcadeDepthLayer {
  if (y < 480) return 'upper';
  if (y < 650) return 'mid';
  return 'lower';
}

function measureCompactTagWidth(text: string, fontSize: number): number {
  let units = 0;
  for (const ch of text) {
    units += /[\u0020-\u007e]/.test(ch) ? fontSize * 0.58 : fontSize * 1.04;
  }
  return Math.max(54, Math.ceil(units + 16));
}

export function PixelArcadeHall({
  skyMode,
  character,
  pet,
  onChangeZone,
  onOpenMap,
  onOpenArcade,
  onLaunchArcadeGame,
  onOpenStudio,
  onOpenJukebox,
  onOpenTrophyHall,
  onOpenPetCare,
  onOpenGuide,
  onTakePhoto,
  equippedTitleLabel,
}: PixelArcadeHallProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageScrollRef = useRef<HTMLDivElement | null>(null);

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [nearbyId, setNearbyId] = useState<string | null>('hub_kiosk');
  const [pickerStation, setPickerStation] = useState<ArcadeStationDef | null>(null);
  const [showAllTags, setShowAllTags] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [emotePickerOpen, setEmotePickerOpen] = useState(false);
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [bgmStatus, setBgmStatus] = useState<WorldBgmStatus>(() => worldBgmEngine.getStatus());
  const musicOn = !bgmStatus.muted;

  // Player & companion pet physics in native 1280x720 coordinates
  const avatarRef = useRef({
    x: 552,
    y: 326,
    facing: 'right' as 'left' | 'right',
    moving: false,
  });
  const targetRef = useRef<{ x: number; y: number } | null>(null);
  const pendingStationRef = useRef<{ station: ArcadeStationDef; deadlineMs: number } | null>(null);
  const keysRef = useRef<Set<string>>(new Set());

  const petRef = useRef({
    x: 620,
    y: 332,
    facing: 'left' as 'left' | 'right',
    state: 'idle' as 'idle' | 'walking' | 'sleeping' | 'happy',
  });
  const petTargetRef = useRef<{ x: number; y: number } | null>(null);
  const petFollowUntilRef = useRef<number>(Date.now() + 4500);
  const petPauseUntilRef = useRef<number>(Date.now() + 1200);
  const petHeartUntilRef = useRef<number>(0);
  const activeEmoteRef = useRef<ActivePlayerEmote | null>(null);

  const stateRef = useRef({
    skyMode,
    character,
    pet,
    hoveredId,
    nearbyId,
    musicOn,
  });
  stateRef.current = {
    skyMode,
    character,
    pet,
    hoveredId,
    nearbyId,
    musicOn,
  };

  // Keep BGM status & honey coins synced
  useEffect(() => {
    return worldBgmEngine.subscribe((st) => setBgmStatus(st));
  }, []);

  useEffect(() => {
    const refresh = () => setCoins(getTownHoneyCoins());
    const id = window.setInterval(refresh, 2500);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  // Center horizontal panoramic viewport on mobile mount
  useEffect(() => {
    const el = stageScrollRef.current;
    if (!el) return;
    const raf = window.requestAnimationFrame(() => {
      if (el.scrollWidth > el.clientWidth) {
        el.scrollLeft = Math.round((el.scrollWidth - el.clientWidth) / 2);
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const executeStation = (station: ArcadeStationDef) => {
    setMoreMenuOpen(false);
    setEmotePickerOpen(false);
    if (station.pickerOptions && station.pickerOptions.length > 0) {
      soundEngine.playClick();
      setPickerStation(station);
      return;
    }

    setPickerStation(null);
    switch (station.action) {
      case 'exit_loft':
        soundEngine.playDoorOpen();
        onChangeZone('loft');
        break;
      case 'dungeon':
        soundEngine.playDoorOpen();
        onChangeZone('dungeon');
        break;
      case 'dorm':
        soundEngine.playDoorOpen();
        onChangeZone('dorm');
        break;
      case 'hub':
        soundEngine.playDoorOpen();
        onOpenArcade();
        break;
      default:
        soundEngine.playDoorOpen();
        onLaunchArcadeGame(station.action);
        break;
    }
  };

  const executeStationRef = useRef(executeStation);
  executeStationRef.current = executeStation;

  const handleStationClick = (station: ArcadeStationDef, immediate = false) => {
    const av = avatarRef.current;
    const dist = Math.hypot(av.x - station.walkX, av.y - station.walkY);

    // Picker stations open immediately while walking over for tactile feedback
    if (station.pickerOptions && station.pickerOptions.length > 0) {
      targetRef.current = { x: station.walkX, y: station.walkY };
      pendingStationRef.current = null;
      executeStation(station);
      return;
    }

    // Direct stations: launch immediately if close, or if clicked a second time while walking
    if (
      immediate ||
      dist <= 220 ||
      pendingStationRef.current?.station.id === station.id
    ) {
      pendingStationRef.current = null;
      targetRef.current = { x: station.walkX, y: station.walkY };
      executeStation(station);
      return;
    }

    soundEngine.playClick();
    setPickerStation(null);
    targetRef.current = { x: station.walkX, y: station.walkY };
    pendingStationRef.current = {
      station,
      deadlineMs: performance.now() + 420,
    };
  };

  const triggerPlayerEmote = (id: PlayerEmoteId) => {
    const now = performance.now();
    activeEmoteRef.current = {
      id,
      startedAt: now,
      expiresAt: now + PLAYER_EMOTE_DURATION_MS,
    };
    if (id === 'wave') soundEngine.playClick();
    else if (id === 'heart') soundEngine.playCatMeow();
    else if (id === 'music') soundEngine.playHeal();
    else if (id === 'sparkle') soundEngine.playSecretUnlock();
    else soundEngine.playSleepChime();
    petHeartUntilRef.current = now + 2000;
    petPauseUntilRef.current = Date.now() + 2000;
    petTargetRef.current = null;
    petRef.current.state = 'happy';
    setEmotePickerOpen(false);
  };

  // Keyboard movement + [E] interact + Escape dismissal
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pickerStation) {
          setPickerStation(null);
          return;
        }
        if (moreMenuOpen) {
          setMoreMenuOpen(false);
          return;
        }
        if (emotePickerOpen) {
          setEmotePickerOpen(false);
        }
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const targetEl = e.target as HTMLElement | null;
      if (
        targetEl &&
        (targetEl.tagName === 'INPUT' ||
          targetEl.tagName === 'TEXTAREA' ||
          targetEl.tagName === 'SELECT' ||
          targetEl.isContentEditable)
      ) {
        return;
      }

      if (moreMenuOpen) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        targetRef.current = null;
        pendingStationRef.current = null;
        if (pickerStation) setPickerStation(null);
        keysRef.current.add(k);
      } else if ((k === 'e' || k === ' ' || k === 'enter') && nearbyId && !pickerStation) {
        e.preventDefault();
        const st = ARCADE_STATIONS.find((item) => item.id === nearbyId);
        if (st) handleStationClick(st, true);
      } else if (!e.repeat && !pickerStation) {
        const matched = PLAYER_EMOTES.find((em) => em.key === e.key);
        if (matched) triggerPlayerEmote(matched.id);
      }
    };
    const onUp = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  });

  // Main 60fps Arcade Hall Render + RPG Movement + Companion Pet AI Loop
  useEffect(() => {
    let raf = 0;
    let lastNearbyCheck = 0;

    const loop = (timeMs: number) => {
      const s = stateRef.current;
      const keys = keysRef.current;
      const av = avatarRef.current;
      const pt = petRef.current;

      // 1. Update Player Avatar with smooth sliding collision (native 1280x720)
      let dx = 0;
      let dy = 0;
      const speed = 5.4;
      if (keys.has('a') || keys.has('arrowleft')) dx -= speed;
      if (keys.has('d') || keys.has('arrowright')) dx += speed;
      if (keys.has('w') || keys.has('arrowup')) dy -= speed;
      if (keys.has('s') || keys.has('arrowdown')) dy += speed;

      if (dx !== 0 || dy !== 0) {
        const res = moveWithCollision(av.x, av.y, dx, dy, ARCADE_HALL_COLLISION);
        av.x = res.x;
        av.y = res.y;
        if (dx < 0) av.facing = 'left';
        if (dx > 0) av.facing = 'right';
        av.moving = res.moved;
      } else if (targetRef.current) {
        const tx = targetRef.current.x - av.x;
        const ty = targetRef.current.y - av.y;
        const dist = Math.hypot(tx, ty);
        if (dist <= 7) {
          targetRef.current = null;
          av.moving = false;
        } else {
          const step = 6.4;
          const res = moveWithCollision(
            av.x,
            av.y,
            (tx / dist) * step,
            (ty / dist) * step,
            ARCADE_HALL_COLLISION
          );
          av.x = res.x;
          av.y = res.y;
          av.facing = tx < 0 ? 'left' : 'right';
          av.moving = res.moved;
          if (!res.moved) targetRef.current = null;
        }
      } else {
        av.moving = false;
      }

      // Trigger pending station walk-to-launch once close or after crisp 420ms walk beat
      if (pendingStationRef.current) {
        const { station, deadlineMs } = pendingStationRef.current;
        const dist = Math.hypot(av.x - station.walkX, av.y - station.walkY);
        if (dist <= 36 || timeMs >= deadlineMs || !targetRef.current) {
          pendingStationRef.current = null;
          executeStationRef.current(station);
        }
      }

      // 2. Companion Pet AI (follows player & explores aisles with collision)
      const now = Date.now();
      const petCheering = timeMs < petHeartUntilRef.current;
      const distToPlayer = Math.hypot(av.x - pt.x, av.y - pt.y);
      if (distToPlayer > 175) {
        petFollowUntilRef.current = now + 2600;
      }

      if (petCheering) {
        pt.state = 'happy';
      } else if (now < petFollowUntilRef.current) {
        const goalX = av.x + (pt.x < av.x ? -64 : 64);
        const goalY = Math.max(286, Math.min(660, av.y + 8));
        const pdx = goalX - pt.x;
        const pdy = goalY - pt.y;
        const dist = Math.hypot(pdx, pdy);
        if (dist > 14) {
          const pres = moveWithCollision(
            pt.x,
            pt.y,
            (pdx / dist) * 3.8,
            (pdy / dist) * 3.8,
            ARCADE_HALL_COLLISION
          );
          pt.x = pres.x;
          pt.y = pres.y;
          pt.facing = pdx < 0 ? 'left' : 'right';
          pt.state = pres.moved ? 'walking' : 'happy';
        } else {
          pt.state = 'happy';
        }
      } else if (now >= petPauseUntilRef.current) {
        if (!petTargetRef.current) {
          if (Math.random() < 0.2) {
            petPauseUntilRef.current = now + 2400 + Math.random() * 1800;
            pt.state = 'sleeping';
          } else {
            const rx = Math.max(80, Math.min(1200, av.x + (Math.random() - 0.5) * 260));
            const ry = Math.random() < 0.55 ? 292 + Math.random() * 54 : 504 + Math.random() * 44;
            if (isPositionWalkable(rx, ry, ARCADE_HALL_COLLISION)) {
              petTargetRef.current = { x: rx, y: ry };
            }
          }
        } else {
          const t = petTargetRef.current;
          const pdx = t.x - pt.x;
          const pdy = t.y - pt.y;
          const dist = Math.hypot(pdx, pdy);
          if (dist <= 6) {
            petTargetRef.current = null;
            petPauseUntilRef.current = now + 1400 + Math.random() * 1800;
            pt.state = 'idle';
          } else {
            const pres = moveWithCollision(
              pt.x,
              pt.y,
              (pdx / dist) * 2.2,
              (pdy / dist) * 2.2,
              ARCADE_HALL_COLLISION
            );
            pt.x = pres.x;
            pt.y = pres.y;
            pt.facing = pdx < 0 ? 'left' : 'right';
            pt.state = pres.moved ? 'walking' : 'idle';
            if (!pres.moved) petTargetRef.current = null;
          }
        }
      }

      // 3. Nearest station proximity check every 140ms
      if (timeMs - lastNearbyCheck > 140) {
        lastNearbyCheck = timeMs;
        let bestId: string | null = null;
        let bestDist = 112;
        for (const st of ARCADE_STATIONS) {
          const d = Math.hypot(av.x - st.walkX, av.y - st.walkY);
          if (d < bestDist) {
            bestDist = d;
            bestId = st.id;
          }
        }
        setNearbyId((prev) => (prev === bestId ? prev : bestId));
      }

      // 4. Render 1280x720 Koi-Fish-Density Arcade Hall + Depth-Sorted Character & Pet!
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d')!;
        const avLayer = getDepthLayerForY(av.y);
        const ptLayer = getDepthLayerForY(pt.y);
        const isPettingNow = timeMs < petHeartUntilRef.current;

        const drawPlayerAndEmote = () => {
          ctx.save();
          ctx.setTransform(2, 0, 0, 2, 0, 0);
          ctx.imageSmoothingEnabled = false;
          drawWorldCharacter(
            ctx,
            av.x / 2,
            av.y / 2,
            s.character,
            av.facing,
            av.moving,
            timeMs
          );
          if (activeEmoteRef.current) {
            if (timeMs >= activeEmoteRef.current.expiresAt) {
              activeEmoteRef.current = null;
            } else {
              drawPlayerEmote(ctx, av.x / 2, av.y / 2, activeEmoteRef.current, timeMs);
            }
          }
          ctx.restore();
        };

        const drawPetAndBubble = () => {
          ctx.save();
          ctx.setTransform(2, 0, 0, 2, 0, 0);
          ctx.imageSmoothingEnabled = false;
          drawWorldPet(
            ctx,
            pt.x / 2,
            pt.y / 2,
            s.pet,
            pt.facing,
            pt.state,
            timeMs
          );
          if (isPettingNow) {
            const hProg = 1 - (petHeartUntilRef.current - timeMs) / 2000;
            ctx.fillStyle = '#f43f5e';
            ctx.font = 'bold 14px monospace';
            ctx.fillText('♥', Math.round(pt.x / 2 - 5), Math.round(pt.y / 2 - 26 - hProg * 20));
          }
          const bubbleText = getActivePetBubbleText(
            {
              zone: 'arcade',
              skyMode: s.skyMode,
              petName: s.pet.name,
              musicOn: s.musicOn,
              pettingActive: isPettingNow,
            },
            timeMs
          );
          if (bubbleText) {
            drawPetSpeechBubble(ctx, pt.x / 2, pt.y / 2, bubbleText, timeMs, isPettingNow);
          }
          ctx.restore();
        };

        renderArcadeHallScene(
          ctx,
          timeMs / 1000,
          s.hoveredId ?? s.nearbyId,
          { x: av.x, y: av.y },
          (layer) => {
            const drawAv = avLayer === layer;
            const drawPt = ptLayer === layer;
            if (drawAv && drawPt) {
              if (pt.y < av.y) {
                drawPetAndBubble();
                drawPlayerAndEmote();
              } else {
                drawPlayerAndEmote();
                drawPetAndBubble();
              }
            } else if (drawAv) {
              drawPlayerAndEmote();
            } else if (drawPt) {
              drawPetAndBubble();
            }
          }
        );
      }

      raf = window.requestAnimationFrame(loop);
    };

    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const handleFloorClick = (e: React.MouseEvent<SVGRectElement>) => {
    setPickerStation(null);
    pendingStationRef.current = null;
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const loc = pt.matrixTransform(ctm.inverse());

    // Check if user clicked on the roaming pet!
    const petPos = petRef.current;
    if (Math.hypot(loc.x - petPos.x, loc.y - (petPos.y - 22)) < 48) {
      soundEngine.playCatMeow();
      petHeartUntilRef.current = performance.now() + 2000;
      petFollowUntilRef.current = Date.now() + 7000;
      petPauseUntilRef.current = 0;
      petRef.current.state = 'happy';
      return;
    }

    targetRef.current = {
      x: Math.max(54, Math.min(1226, loc.x)),
      y: Math.max(280, Math.min(672, loc.y)),
    };
  };

  // Canonical left-to-right index for back-wall stations so alternating stagger rows NEVER shift when focused!
  const backWallIndexMap = new Map<string, number>();
  let backWallCount = 0;
  for (const st of ARCADE_STATIONS) {
    if (st.tier === 'back') {
      backWallIndexMap.set(st.id, backWallCount++);
    }
  }

  // Render compact tags: on hover show hovered tag cleanly on top; avoid cluttering two adjacent tags!
  const visibleTags = ARCADE_STATIONS.filter((st) => {
    if (showAllTags) return true;
    if (hoveredId) return st.id === hoveredId;
    return st.id === nearbyId;
  }).sort((a, b) => {
    const rank = (s: ArcadeStationDef) =>
      hoveredId === s.id ? 2 : nearbyId === s.id ? 1 : 0;
    return rank(a) - rank(b);
  });

  // Position floating mini-popover cleanly above/beside the picked station in percentage of 1280x720 stage
  const getPickerPopoverStyle = (st: ArcadeStationDef): React.CSSProperties => {
    const centerPct = ((st.x + st.w / 2) / ARCADE_W) * 100;
    const clampedLeft = Math.max(15, Math.min(85, centerPct));
    const anchorTopPct = (st.y / ARCADE_H) * 100;
    const openBelow = anchorTopPct < 36;
    return openBelow
      ? {
          left: `${clampedLeft}%`,
          top: `${Math.min(72, ((st.y + st.h) / ARCADE_H) * 100 + 1.5)}%`,
          transform: 'translateX(-50%)',
        }
      : {
          left: `${clampedLeft}%`,
          bottom: `${Math.min(82, 100 - anchorTopPct + 1.5)}%`,
          transform: 'translateX(-50%)',
        };
  };

  const indoorTabs: readonly [WorldZone, string][] = [
    ['living', '🛋️ 客厅'],
    ['loft', '🎮 阁楼'],
    ['sunroom', '🔭 展馆'],
    ['arcade', '🕹️ 游艺厅'],
  ];

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#120c1a]">
      {/* Shared 16:9 Stage: panoramic horizontal touch-pan on portrait phones, crisp uncropped 16:9 fit on >= md so all 18 models & labels align 1:1 */}
      <div
        ref={stageScrollRef}
        className="no-scrollbar touch-pan-x-smooth relative flex h-full w-full items-center overflow-x-auto overflow-y-hidden md:justify-center md:overflow-hidden [@media(orientation:landscape)]:justify-center [@media(orientation:landscape)]:overflow-hidden"
      >
        <div
          className="relative aspect-video h-full shrink-0 md:h-auto md:w-[min(100vw,calc(100dvh*16/9))] md:border-y md:border-indigo-900/75 md:shadow-[0_0_32px_rgba(0,0,0,0.7)] [@media(orientation:landscape)]:h-auto [@media(orientation:landscape)]:w-[min(100vw,calc(100dvh*16/9))]"
        >
          <canvas
            ref={canvasRef}
            width={ARCADE_W}
            height={ARCADE_H}
            className="pixel-art block h-full w-full"
            style={{ imageRendering: 'pixelated' }}
          />

          {/* Interactive 1280x720 SVG Hitbox & Crisp Tooltip Layer (preserveAspectRatio="none" keeps 1:1 lock with canvas at every window aspect!) */}
          <svg
            viewBox="0 0 1280 720"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
          >
            {/* Walkable floor click target */}
            <rect
              x="0"
              y="260"
              width="1280"
              height="460"
              fill="transparent"
              onClick={handleFloorClick}
              className="cursor-pointer"
            />

            {/* 18 Miniature Game Station Hitboxes */}
            {ARCADE_STATIONS.map((st) => (
              <rect
                key={st.id}
                x={st.x}
                y={st.y}
                width={st.w}
                height={st.h}
                rx="8"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredId(st.id)}
                onMouseLeave={() => setHoveredId((prev) => (prev === st.id ? null : prev))}
                onClick={(e) => {
                  e.stopPropagation();
                  handleStationClick(st);
                }}
              />
            ))}

            {/* Crisp Compact Floating Nameplates & Hover/Proximity Badges (zero overlap!) */}
            {visibleTags.map((st) => {
              const isNear = nearbyId === st.id;
              const isHovered = hoveredId === st.id;
              const isFocused = isHovered || (!hoveredId && isNear);
              // Compact mode when showing all 18 tags; detailed compact pill when focused
              const useDetail = isFocused && !showAllTags;
              const titleText = useDetail
                ? `${st.emoji} ${st.label}`
                : `${st.emoji}${st.shortLabel}`;
              const hintText = isNear
                ? '按 E / 点击游玩'
                : st.pickerOptions
                  ? `点击挑 ${st.pickerOptions.length} 款`
                  : st.subLabel;

              const titleFs = useDetail ? 10.8 : 9.2;
              const hintFs = 8.4;
              const boxW = Math.min(
                useDetail ? 186 : 92,
                Math.max(
                  measureCompactTagWidth(titleText, titleFs),
                  useDetail ? measureCompactTagWidth(hintText, hintFs) : 0
                )
              );
              const boxH = useDetail ? 31 : 19;
              const rawCx = st.x + st.w / 2;
              const cx = Math.max(boxW / 2 + 8, Math.min(ARCADE_W - boxW / 2 - 8, rawCx));

              // Anchor tightly centered to each model; stagger alternating back-wall pills using canonical left-to-right order!
              let ty: number;
              let pointerBelow = true;
              if (st.tier === 'back') {
                const canonicalIdx = backWallIndexMap.get(st.id) ?? 0;
                const stagger = showAllTags && !isHovered ? (canonicalIdx % 2 === 0 ? 0 : 21) : 0;
                ty = st.y + st.h - 2 + stagger;
                pointerBelow = false;
              } else if (st.tier === 'mid') {
                ty = st.y - boxH - 5;
                pointerBelow = true;
              } else {
                // Lower scholar/geek desks: sit neatly right above the desk top edge
                ty = st.y - boxH - 5;
                pointerBelow = true;
              }
              ty = Math.max(8, Math.min(ARCADE_H - boxH - 8, ty));

              return (
                <g
                  key={`tag-${st.id}`}
                  className={showAllTags && !isFocused ? 'pointer-events-none' : 'cursor-pointer'}
                  onMouseEnter={() => setHoveredId(st.id)}
                  onMouseLeave={() => setHoveredId((prev) => (prev === st.id ? null : prev))}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleStationClick(st, true);
                  }}
                >
                  {/* Subtle pixel drop shadow */}
                  <rect
                    x={cx - boxW / 2 + 1.5}
                    y={ty + 2}
                    width={boxW}
                    height={boxH}
                    rx="5"
                    fill="#070412"
                    opacity="0.55"
                  />
                  {/* Compact neon-trimmed dark arcade pill */}
                  <rect
                    x={cx - boxW / 2}
                    y={ty}
                    width={boxW}
                    height={boxH}
                    rx="5"
                    fill="#120c28"
                    fillOpacity={isFocused ? '0.94' : '0.84'}
                    stroke={isFocused ? st.accent : '#6366f1'}
                    strokeWidth={isFocused ? '1.8' : '1.1'}
                  />
                  {/* Pointer chevron toward model */}
                  {pointerBelow ? (
                    <polygon
                      points={`${cx - 4},${ty + boxH} ${cx + 4},${ty + boxH} ${cx},${ty + boxH + 4.5}`}
                      fill={isFocused ? st.accent : '#6366f1'}
                    />
                  ) : (
                    <polygon
                      points={`${cx - 4},${ty} ${cx + 4},${ty} ${cx},${ty - 4.5}`}
                      fill={isFocused ? st.accent : '#6366f1'}
                    />
                  )}
                  <text
                    x={cx}
                    y={ty + (useDetail ? 13.5 : 13)}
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
                      y={ty + 25.5}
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

          {/* Crisp Floating Mini-Popover for Twin Cabinets & Multi-Game Tables (Desktop/Tablet tall viewports) */}
          {pickerStation && pickerStation.pickerOptions && (
            <div
              style={getPickerPopoverStyle(pickerStation)}
              className="absolute z-30 hidden w-[268px] max-w-[90vw] rounded-2xl border-2 border-amber-300/90 bg-[#130e2b]/96 p-3 text-slate-100 shadow-[0_14px_40px_rgba(0,0,0,0.8)] backdrop-blur-sm md:block [@media(max-height:520px)]:hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-2 flex items-center justify-between gap-2 border-b border-violet-400/35 pb-2">
                <div className="min-w-0">
                  <div className="truncate text-xs font-black text-amber-200">
                    {pickerStation.emoji} {pickerStation.label}
                  </div>
                  <div className="text-[10px] font-bold text-violet-200/80">
                    点击下方任意游戏 · 立即投币开玩
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setPickerStation(null);
                  }}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-violet-400/40 bg-violet-950/80 text-violet-200 hover:bg-violet-900"
                  aria-label="关闭游戏选择浮窗"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid max-h-[240px] grid-cols-1 gap-1.5 overflow-y-auto pr-0.5">
                {pickerStation.pickerOptions.map((opt) => (
                  <button
                    key={opt.gameId}
                    type="button"
                    onClick={() => {
                      soundEngine.playDoorOpen();
                      setPickerStation(null);
                      onLaunchArcadeGame(opt.gameId);
                    }}
                    className="group flex items-center justify-between gap-2 rounded-xl border border-violet-400/40 bg-[#1d1642]/90 px-2.5 py-2 text-left transition hover:border-amber-300 hover:bg-[#2a205c]"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-black/35 text-base">
                        {opt.emoji}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-black text-white group-hover:text-amber-200">
                          {opt.title}
                        </div>
                        <div className="truncate text-[10px] font-semibold text-sky-200/80">
                          {opt.tag}
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md border border-amber-300/60 bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
                      开玩 ▶
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Centered Touch-Friendly Picker Sheet for Portrait Phones (390x844) & Short Landscape (844x390) — Zero Off-Screen Clipping! */}
      {pickerStation && pickerStation.pickerOptions && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-3 backdrop-blur-xs md:hidden [@media(max-height:520px)]:flex"
          onClick={() => {
            soundEngine.playClick();
            setPickerStation(null);
          }}
        >
          <div
            className="flex max-h-[calc(100dvh-24px)] w-full max-w-sm flex-col overflow-hidden rounded-2xl border-2 border-amber-300/90 bg-[#130e2b]/98 p-3 text-slate-100 shadow-[0_14px_40px_rgba(0,0,0,0.85)] [@media(max-height:520px)]:max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex shrink-0 items-center justify-between gap-2 border-b border-violet-400/35 pb-2">
              <div className="min-w-0">
                <div className="truncate text-xs font-black text-amber-200">
                  {pickerStation.emoji} {pickerStation.label}
                </div>
                <div className="text-[10px] font-bold text-violet-200/80">
                  点击下方任意游戏 · 立即投币开玩
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setPickerStation(null);
                }}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-violet-400/40 bg-violet-950/80 text-violet-200 hover:bg-violet-900"
                aria-label="关闭游戏选择浮窗"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid min-h-0 flex-1 grid-cols-1 gap-1.5 overflow-y-auto pr-0.5 [@media(max-height:520px)]:grid-cols-2">
              {pickerStation.pickerOptions.map((opt) => (
                <button
                  key={opt.gameId}
                  type="button"
                  onClick={() => {
                    soundEngine.playDoorOpen();
                    setPickerStation(null);
                    onLaunchArcadeGame(opt.gameId);
                  }}
                  className="group flex min-h-[46px] items-center justify-between gap-2 rounded-xl border border-violet-400/40 bg-[#1d1642]/90 px-2.5 py-2 text-left transition hover:border-amber-300 hover:bg-[#2a205c] active:scale-[0.99]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-black/35 text-base">
                      {opt.emoji}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-black text-white group-hover:text-amber-200">
                        {opt.title}
                      </div>
                      <div className="truncate text-[10px] font-semibold text-sky-200/80">
                        {opt.tag}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-md border border-amber-300/60 bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
                    开玩 ▶
                  </span>
                </button>
              ))}
            </div>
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
              className="stardew-btn inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-black whitespace-nowrap"
            >
              <MapIcon className="h-3.5 w-3.5 shrink-0 text-amber-800" />
              <span>地图</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onOpenArcade();
              }}
              className="stardew-btn inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-black whitespace-nowrap"
            >
              <span>🕹️</span>
              <span>快捷目录</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playDoorOpen();
                onChangeZone('loft');
              }}
              className="stardew-btn inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-black whitespace-nowrap"
            >
              <Home className="h-3.5 w-3.5 shrink-0 text-amber-900" />
              <span>回阁楼</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setMoreMenuOpen((v) => !v);
            }}
            aria-label="展开更多功能"
            className="stardew-btn inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1 rounded-lg px-2.5 text-[11px] font-black whitespace-nowrap"
          >
            {moreMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            <span>更多</span>
          </button>
        </div>

        <div className="pointer-events-none flex items-center justify-between gap-2 px-0.5">
          <div className="pointer-events-auto inline-flex min-w-0 items-center gap-1.5 rounded-lg border border-amber-400/60 bg-[#1a1333]/92 px-2.5 py-0.5 text-[11px] font-black text-amber-200 shadow-sm">
            <span className="truncate">🕹️ 像素游艺厅</span>
            <span className="shrink-0 opacity-40">|</span>
            <span className="shrink-0">🍯 {coins}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setShowAllTags((v) => !v);
            }}
            className={`stardew-btn pointer-events-auto inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-black whitespace-nowrap ${
              showAllTags ? 'ring-2 ring-amber-600' : ''
            }`}
          >
            <Compass className="h-3 w-3" />
            <span>{showAllTags ? '隐藏标签' : '机台标签'}</span>
          </button>
        </div>
      </div>

      {/* ========== DESKTOP COMPACT TOP-LEFT HUD (>= 768px) ========== */}
      <div className="stardew-wood fixed top-3.5 left-3.5 z-20 hidden items-center gap-1 rounded-xl px-1.5 py-1.5 md:flex lg:gap-1.5 lg:px-2 [@media(max-height:460px)]:top-2 [@media(max-height:460px)]:left-2 [@media(max-height:460px)]:py-1">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onOpenMap();
          }}
          className="stardew-btn inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-black whitespace-nowrap [@media(max-height:460px)]:py-1"
        >
          <MapIcon className="h-3.5 w-3.5 shrink-0 text-amber-800" />
          <span><span className="hidden lg:inline">世界</span>地图</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onOpenArcade();
          }}
          title="打开全部27款游艺厅快捷目录面板"
          className="stardew-btn inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-black whitespace-nowrap [@media(max-height:460px)]:py-1"
        >
          <Gamepad2 className="h-3.5 w-3.5 shrink-0 text-fuchsia-800" />
          <span>快捷目录</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playDoorOpen();
            onChangeZone('loft');
          }}
          className="stardew-btn inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-black whitespace-nowrap [@media(max-height:460px)]:py-1"
        >
          <Home className="h-3.5 w-3.5 shrink-0 text-amber-900" />
          <span>回阁楼</span>
        </button>

        <span
          title={`当前位置 · 称号：${equippedTitleLabel || '绒谷初访者'}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-700/40 bg-[#451a03]/10 px-2 py-1 text-xs font-black whitespace-nowrap text-[#3d2210] [@media(max-height:460px)]:py-0.5"
        >
          <span className="hidden lg:inline">🕹️ 像素游艺厅</span>
          <span className="lg:hidden">🕹️ 游艺厅</span>
          <span className="opacity-35">|</span>
          <span className="text-amber-900">🍯 {coins}</span>
        </span>
      </div>

      {/* ========== DESKTOP COMPACT TOP-RIGHT HUD (>= 768px) ========== */}
      <div className="stardew-wood fixed top-3.5 right-3.5 z-20 hidden items-center gap-1 rounded-xl px-1.5 py-1.5 md:flex lg:gap-1.5 lg:px-2 [@media(max-height:460px)]:top-2 [@media(max-height:460px)]:right-2 [@media(max-height:460px)]:py-1">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setShowAllTags((v) => !v);
          }}
          title="显示或隐藏全部 18 台机台与桌游标签"
          className={`stardew-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-black whitespace-nowrap [@media(max-height:460px)]:h-7 ${
            showAllTags ? 'ring-2 ring-amber-600' : ''
          }`}
        >
          <Compass className="h-3.5 w-3.5 shrink-0 text-amber-800" />
          <span>{showAllTags ? '隐藏标签' : '机台标签'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            worldBgmEngine.unlock();
            if (onOpenJukebox) {
              soundEngine.playClick();
              onOpenJukebox();
            } else {
              worldBgmEngine.toggleMute();
            }
          }}
          title={`黑胶点唱机：${bgmStatus.title}`}
          className="stardew-btn flex h-8 w-8 items-center justify-center rounded-lg [@media(max-height:460px)]:h-7 [@media(max-height:460px)]:w-7"
        >
          {musicOn ? (
            <Music className="h-3.5 w-3.5 text-emerald-700" />
          ) : (
            <VolumeX className="h-3.5 w-3.5 opacity-70" />
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setMoreMenuOpen((v) => !v);
          }}
          className="stardew-btn inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-black whitespace-nowrap [@media(max-height:460px)]:h-7 [@media(max-height:460px)]:px-2"
        >
          {moreMenuOpen ? <X className="h-3.5 w-3.5" /> : <Menu className="h-3.5 w-3.5" />}
          <span>{moreMenuOpen ? '收起' : '更多'}</span>
        </button>
      </div>

      {/* ========== UNIFIED "更多" DRAWER (Mobile Bottom Sheet + Desktop Popover) ========== */}
      {moreMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-2.5 backdrop-blur-xs md:items-start md:justify-end md:bg-black/25 md:pt-16 md:pr-4 md:backdrop-blur-[1px] [@media(max-height:520px)]:items-center [@media(max-height:520px)]:justify-center [@media(max-height:520px)]:p-2"
          onClick={() => setMoreMenuOpen(false)}
        >
          <div
            className="stardew-wood safe-pb flex max-h-[calc(100dvh-16px)] w-full max-w-sm flex-col overflow-hidden rounded-2xl shadow-2xl [@media(max-height:520px)]:max-w-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-[#c89454] bg-[#f7e1b5] px-4 py-2.5">
              <div className="flex items-center gap-2 text-sm font-black text-[#3d2210]">
                <Sparkles className="h-4 w-4 text-amber-700" />
                <span>🕹️ 东东像素游艺厅 · 快捷工具</span>
              </div>
              <button
                type="button"
                onClick={() => setMoreMenuOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#b98344]/60 bg-[#fff7e2] text-[#593318]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid min-h-0 flex-1 grid-cols-3 gap-2 overflow-y-auto p-3 [@media(max-height:520px)]:grid-cols-4 [@media(max-height:520px)]:gap-1.5 [@media(max-height:520px)]:p-2">
              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  soundEngine.playClick();
                  onOpenArcade();
                }}
                className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
              >
                <span className="text-base">🕹️</span>
                <span>28款目录</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  soundEngine.playClick();
                  setShowAllTags((v) => !v);
                }}
                className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
              >
                <span className="text-base">🏷️</span>
                <span>{showAllTags ? '隐藏标签' : '全部标签'}</span>
              </button>
              {onOpenStudio && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    soundEngine.playClick();
                    onOpenStudio('character');
                  }}
                  className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                >
                  <span className="text-base">✨</span>
                  <span>角色换装</span>
                </button>
              )}
              {onOpenPetCare && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    soundEngine.playCatMeow();
                    onOpenPetCare();
                  }}
                  className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                >
                  <span className="text-base">🐾</span>
                  <span>萌宠互动</span>
                </button>
              )}
              {onOpenTrophyHall && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    soundEngine.playClick();
                    onOpenTrophyHall();
                  }}
                  className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                >
                  <span className="text-base">🏆</span>
                  <span>成就殿堂</span>
                </button>
              )}
              {onTakePhoto && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    soundEngine.playSecretUnlock();
                    const snap = canvasRef.current ? canvasRef.current.toDataURL('image/png') : null;
                    onTakePhoto(snap, '🕹️ 东东像素游艺厅');
                  }}
                  className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                >
                  <span className="text-base">📸</span>
                  <span>拍立得</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  worldBgmEngine.unlock();
                  if (onOpenJukebox) {
                    soundEngine.playClick();
                    onOpenJukebox();
                  } else {
                    worldBgmEngine.toggleMute();
                  }
                }}
                className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
              >
                <span className="text-base">{musicOn ? '🎵' : '🔇'}</span>
                <span>点唱机</span>
              </button>
              {onOpenGuide && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    soundEngine.playClick();
                    onOpenGuide();
                  }}
                  className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                >
                  <span className="text-base">📖</span>
                  <span>漫游指南</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  soundEngine.playDoorOpen();
                  onChangeZone('yard');
                }}
                className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
              >
                <span className="text-base">🏡</span>
                <span>去庭院</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Desktop Bottom-Left Control Hint */}
      <div className="pointer-events-none fixed bottom-3 left-4 z-20 hidden rounded-lg border border-amber-400/50 bg-[#140e28]/88 px-2.5 py-1 text-[11px] font-bold text-amber-100 shadow-sm xl:block">
        WASD / 点击散步 · 点击任意街机 / 赛车 / 牌桌 / 刷题台直接开玩 ·{' '}
        <span className="rounded bg-amber-400/20 px-1 font-mono font-black text-amber-200">E</span> 互动 ·{' '}
        <span className="rounded bg-amber-400/20 px-1 font-mono font-black text-amber-200">Ctrl+K</span> 传送
      </div>

      {/* Desktop Bottom-Right Emotes + 4-Room Switcher */}
      <div className="fixed right-4 bottom-3 z-20 hidden items-center gap-1.5 md:flex [@media(max-height:460px)]:right-2 [@media(max-height:460px)]:bottom-2">
        <div className="relative">
          {emotePickerOpen && (
            <div className="stardew-wood absolute right-0 bottom-full mb-2 flex w-44 flex-col gap-1 rounded-xl p-1.5 shadow-xl">
              <div className="flex items-center justify-between px-1.5 py-0.5 text-[10px] font-black text-[#6b3e1f]">
                <span>✨ 角色表情</span>
                <span className="font-mono opacity-75">1-5</span>
              </div>
              {PLAYER_EMOTES.map((em) => (
                <button
                  key={em.id}
                  type="button"
                  onClick={() => triggerPlayerEmote(em.id)}
                  className="flex items-center justify-between rounded-lg border border-transparent px-2 py-1 text-left text-xs font-black text-[#451a03] transition-colors hover:border-[#c89242] hover:bg-[#fff8e1]"
                >
                  <span className="flex items-center gap-1.5">
                    <span>{em.emoji}</span>
                    <span>{em.label}</span>
                  </span>
                  <span className="rounded bg-[#593318]/15 px-1.5 py-0.5 font-mono text-[10px] font-black text-[#6b3e1f]">
                    {em.key}
                  </span>
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setEmotePickerOpen((v) => !v);
            }}
            title="角色像素表情动作（快捷键 1–5）"
            className={`stardew-btn inline-flex items-center justify-center rounded-xl border-2 border-[#c89242] bg-[#fdf2d0]/95 px-2.5 py-1.5 text-xs font-black text-[#4a260a] shadow-lg hover:bg-[#fff8e1] ${
              emotePickerOpen ? 'ring-2 ring-amber-500' : ''
            }`}
          >
            <span>😊</span>
          </button>
        </div>

        <div className="stardew-wood flex items-center gap-1 rounded-xl px-2 py-1.5">
          {indoorTabs.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                if (id === 'arcade') return;
                soundEngine.playDoorOpen();
                onChangeZone(id);
              }}
              className={`rounded-lg px-2 py-1 text-[11px] font-black transition-all ${
                id === 'arcade'
                  ? 'border-2 border-[#593318] bg-[#fde08d] text-[#3d2210]'
                  : 'text-[#6b3e1f] hover:bg-[#fcecc9]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Mobile Bottom 4-Room Switcher & Touch Hint (< 768px) */}
      <div className="fixed right-2.5 bottom-[max(0.6rem,env(safe-area-inset-bottom))] left-2.5 z-20 flex flex-col items-center gap-1.5 md:hidden">
        <div className="pointer-events-none rounded-full border border-amber-400/50 bg-[#140e28]/90 px-3 py-0.5 text-[10px] font-bold text-amber-100 shadow-xs">
          点击任意街机模型开玩 · 左右滑动漫步游艺厅
        </div>
        <div className="stardew-wood flex w-full max-w-md items-center justify-between gap-1 rounded-xl px-1.5 py-1.5 shadow-lg">
          {indoorTabs.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                if (id === 'arcade') return;
                soundEngine.playDoorOpen();
                onChangeZone(id);
              }}
              className={`min-h-[40px] flex-1 rounded-lg px-1.5 py-1 text-[11px] font-black whitespace-nowrap transition-all ${
                id === 'arcade'
                  ? 'border-2 border-[#593318] bg-[#fde08d] text-[#3d2210] shadow-xs'
                  : 'text-[#6b3e1f] hover:bg-[#fcecc9]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
