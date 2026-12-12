import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Compass,
  DoorOpen,
  Map as MapIcon,
  Menu,
  Music,
  VolumeX,
  X,
} from 'lucide-react';
import { soundEngine } from '../lib/sound';
import { worldBgmEngine, type WorldBgmStatus } from '../lib/worldBgm';
import { HIRES_H, HIRES_W, renderOutdoorHiResOverlay } from '../lib/sceneHiResDetails';
import {
  clearFireworks,
  launchFirework,
  launchFireworkShow,
  updateAndRenderFireworks,
} from '../lib/townFireworks';
import {
  cycleTownSeason,
  getTownSeasonMeta,
  loadTownSeason,
  type TownSeason,
} from '../lib/townSeason';
import {
  createZoneNpcs,
  drawTownNpc,
  getNpcDialogue,
  updateZoneNpcs,
  type TownNpcRuntime,
} from '../lib/townNpcs';
import type { CharacterConfig, PetConfig } from '../lib/character';
import type { WorldZone } from '../lib/world';
import {
  getEquippedTrainSkin,
  isRailwayUnlocked,
  loadAnomalyTrainSave,
  setEquippedTrainSkin,
  type TrainSkinId,
} from '../lib/anomalyTrainData';
import { isMidnightZooCleared } from '../lib/midnightZooScript';
import { K404LuxuryLoungeModal } from './K404LuxuryLoungeModal';
import type { SkyMode } from './PixelCabinExterior';
import { drawWorldPet } from '../lib/pixelRenderer';
import { drawKoiWishingFountain, drawKoiWoodBench } from '../lib/hiResOutdoorProps';
import {
  drawInteractiveWorldCharacter,
  WorldInteractionVfxManager,
  type WorldPlayerActionState,
} from '../lib/worldInteractions';
import { drawPetSpeechBubble, getActivePetBubbleText } from '../lib/petEmotes';
import {
  PLAYER_EMOTES,
  PLAYER_EMOTE_DURATION_MS,
  drawPlayerEmote,
  type ActivePlayerEmote,
  type PlayerEmoteId,
} from '../lib/playerEmotes';
import { discoverTreasureClue } from '../lib/townTreasureHunt';
import { renderOutdoorScene } from '../lib/terrariaScenes';
import {
  applyPixelcoreSceneLighting,
  type PixelcoreLightingPreset,
} from '../lib/pixelcoreLighting2D';
import {
  computeWalkPath,
  findNearestWalkable,
  isPositionWalkable,
  moveWithCollision,
  OUTDOOR_COLLISIONS,
  type WalkPoint,
} from '../lib/collision';
import {
  STAR_CONSTELLATIONS,
  addTownHoneyCoins,
  claimDailyActivityReward,
  getTownHoneyCoins,
  recordHotSpringSoak,
  recordStarDiscovery,
} from '../lib/townEconomy';
import { FishingMiniGameModal } from './FishingMiniGameModal';
import { GachaponModal } from './GachaponModal';
import { FarmSeedBar } from './FarmSeedBar';
import {
  buyAutoSprinkler,
  formatDurationZh,
  getFarmGrowthSummary,
  interactFarmPlot,
  loadFarmSave,
  selectFarmSeed,
  tickAutoFarm,
  tickAutoSprinkler,
  toggleAutoFarm,
  type AutoFarmEvent,
  type FarmSaveState,
} from '../lib/farmState';

export type OutdoorZone = 'pond' | 'farm' | 'yard' | 'station' | 'hotspring' | 'market';

interface PixelOutdoorWorldProps {
  zone: OutdoorZone;
  siteTitle: string;
  stats?: { noteCount: number; resourceCount: number; gameCount?: number };
  skyMode: SkyMode;
  character: CharacterConfig;
  pet: PetConfig;
  onCycleSky: () => void;
  onChangeZone: (zone: WorldZone) => void;
  onOpenStudio: (tab?: 'character' | 'pet') => void;
  onOpenMap: () => void;
  onOpenArcade?: () => void;
  onOpenTrophyHall?: () => void;
  onOpenTreasureHunt?: () => void;
  onOpen3DViewer?: (itemId?: string) => void;
  onOpenDailyFortune?: () => void;
  onOpenPetCare?: () => void;
  onOpenAquarium?: () => void;
  onOpenMusicBox?: () => void;
  onOpenKitchen?: () => void;
  onOpenPassport?: () => void;
  onOpenJukebox?: () => void;
  onOpenGuestbook?: () => void;
  onOpenGuide?: () => void;
  onOpenDailyQuests?: () => void;
  onOpenCSQuiz?: () => void;
  onOpenPomodoro?: () => void;
  onOpenMuralStudio?: () => void;
  onOpenDailyNews?: () => void;
  equippedTitleLabel?: string;
  onTakePhoto?: (snapshotDataUrl: string | null, zoneLabel: string) => void;
  dailyFortuneReady?: boolean;
  unclaimedAchievements?: number;
  menuBadgeDismissed?: boolean;
  onDismissMenuBadge?: () => void;
}

interface Dialogue {
  speaker: string;
  emoji: string;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}

const OUTDOOR_ORDER: OutdoorZone[] = ['pond', 'farm', 'yard', 'station', 'hotspring', 'market'];
const ZONE_LABELS: Record<OutdoorZone, string> = {
  pond: '🎣 绒溪鱼塘',
  farm: '🌾 像素农场',
  yard: '🏡 小屋庭院',
  station: '🚉 森林车站',
  hotspring: '🌸 樱花温泉',
  market: '🏮 福瑞夜市',
};
const ZONE_SHORT_NAMES: Record<OutdoorZone, string> = {
  pond: '绒溪鱼塘',
  farm: '像素农场',
  yard: '小屋庭院',
  station: '森林车站',
  hotspring: '樱花温泉',
  market: '福瑞夜市',
};

function buildOutdoorPixelcoreLighting(
  zone: OutdoorZone,
  skyMode: SkyMode,
  trainDocked: boolean,
  railwayPurified: boolean,
  zooCleared: boolean
): PixelcoreLightingPreset {
  const isDay = skyMode === 'day';
  const isSunset = skyMode === 'sunset';
  const poolScale = isDay ? 0.22 : isSunset ? 0.72 : 1.0;

  const shafts: NonNullable<PixelcoreLightingPreset['shafts']> = isDay
    ? [
        {
          x: 454,
          y: 12,
          width: 78,
          slantX: -124,
          height: 238,
          rgb: '255, 238, 174',
          alpha: 0.085,
          floorLanding: false,
          motes: 5,
          seed: 101,
        },
        {
          x: 248,
          y: 18,
          width: 64,
          slantX: -102,
          height: 214,
          rgb: '255, 240, 184',
          alpha: 0.065,
          floorLanding: false,
          motes: 4,
          seed: 102,
        },
      ]
    : isSunset
      ? [
          {
            x: 458,
            y: 34,
            width: 86,
            slantX: -146,
            height: 224,
            rgb: '255, 182, 108',
            alpha: 0.11,
            floorLanding: false,
            motes: 6,
            seed: 103,
          },
        ]
      : [
          {
            x: 486,
            y: 22,
            width: 72,
            slantX: -116,
            height: 234,
            rgb: '148, 206, 255',
            alpha: 0.11,
            floorLanding: false,
            motes: 6,
            seed: 104,
          },
        ];

  const pools: NonNullable<PixelcoreLightingPreset['pools']> = [];
  const speculars: NonNullable<PixelcoreLightingPreset['speculars']> = [];

  if (zone === 'yard') {
    pools.push(
      { x: 266, y: 176, radius: 52, rgb: '255, 198, 102', intensity: 0.28 * poolScale, aspect: 0.8, flicker: 0.04, seed: 201 },
      { x: 372, y: 176, radius: 52, rgb: '255, 198, 102', intensity: 0.28 * poolScale, aspect: 0.8, flicker: 0.04, seed: 202 },
      { x: 320, y: 214, radius: 58, rgb: '255, 186, 94', intensity: 0.24 * poolScale, aspect: 0.72, flicker: 0.05, seed: 203 },
      { x: 320, y: 248, radius: 74, rgb: '255, 194, 106', intensity: 0.18 * poolScale, aspect: 0.34, seed: 204 },
      { x: 526, y: 238, radius: 46, rgb: '255, 204, 118', intensity: 0.2 * poolScale, aspect: 0.74, flicker: 0.03, seed: 205 }
    );
  } else if (zone === 'farm') {
    pools.push(
      { x: 112, y: 198, radius: 62, rgb: '255, 188, 96', intensity: 0.28 * poolScale, aspect: 0.78, flicker: 0.05, seed: 211 },
      { x: 510, y: 188, radius: 64, rgb: '255, 196, 106', intensity: 0.28 * poolScale, aspect: 0.8, flicker: 0.04, seed: 212 },
      { x: 510, y: 244, radius: 68, rgb: '255, 190, 102', intensity: 0.17 * poolScale, aspect: 0.34, seed: 213 },
      { x: 128, y: 256, radius: 48, rgb: '255, 206, 120', intensity: 0.18 * poolScale, aspect: 0.42, seed: 214 }
    );
  } else if (zone === 'pond') {
    pools.push(
      { x: 414, y: 232, radius: 56, rgb: '255, 196, 104', intensity: 0.27 * poolScale, aspect: 0.76, flicker: 0.06, seed: 221 },
      { x: 470, y: 214, radius: 50, rgb: '255, 190, 96', intensity: 0.24 * poolScale, aspect: 0.78, flicker: 0.05, seed: 222 }
    );
    const waterRgb = isDay ? '220, 248, 255' : isSunset ? '255, 192, 134' : '146, 214, 255';
    speculars.push(
      { x: 184, y: 232, width: 96, height: 18, rgb: waterRgb, alpha: isDay ? 0.18 : 0.22, seed: 223 },
      { x: 298, y: 248, width: 112, height: 22, rgb: waterRgb, alpha: isDay ? 0.18 : 0.24, seed: 224 },
      { x: 386, y: 266, width: 72, height: 14, rgb: isDay ? '255, 244, 196' : '255, 202, 118', alpha: isDay ? 0.14 : 0.22, seed: 225 }
    );
  } else if (zone === 'station') {
    const eerieNightStation = !railwayPurified && skyMode === 'night';
    pools.push(
      {
        x: 232,
        y: 194,
        radius: 60,
        rgb: eerieNightStation ? '164, 214, 152' : '255, 196, 100',
        intensity: (eerieNightStation ? 0.22 : 0.3) * poolScale,
        aspect: 0.78,
        flicker: eerieNightStation ? 0.14 : 0.04,
        seed: 231,
      },
      { x: 188, y: 236, radius: 52, rgb: eerieNightStation ? '148, 196, 178' : '255, 202, 112', intensity: 0.22 * poolScale, aspect: 0.44, seed: 232 },
      {
        x: 318,
        y: 204,
        radius: 50,
        rgb: eerieNightStation ? '186, 224, 148' : '255, 212, 118',
        intensity: (eerieNightStation ? 0.2 : 0.24) * poolScale,
        aspect: 0.76,
        flicker: eerieNightStation ? 0.12 : 0.03,
        seed: 233,
      },
      { x: 417, y: 212, radius: 46, rgb: '108, 232, 255', intensity: 0.24 * poolScale, aspect: 0.82, seed: 234 }
    );
    if (eerieNightStation) {
      pools.push(
        { x: 100, y: 171, radius: 34, rgb: '244, 63, 94', intensity: 0.28, aspect: 0.9, flicker: 0.12, seed: 236 },
        { x: 178, y: 159, radius: 34, rgb: '163, 230, 128', intensity: 0.22, aspect: 0.85, flicker: 0.18, seed: 237 },
        { x: 354, y: 159, radius: 34, rgb: '163, 230, 128', intensity: 0.22, aspect: 0.85, flicker: 0.16, seed: 238 }
      );
    } else if (railwayPurified) {
      pools.push(
        { x: 100, y: 171, radius: 34, rgb: '74, 222, 128', intensity: 0.24 * poolScale, aspect: 0.9, flicker: 0.02, seed: 236 },
        { x: 163, y: 214, radius: 44, rgb: '255, 208, 108', intensity: 0.26 * poolScale, aspect: 0.82, flicker: 0.02, seed: 237 },
        { x: 464, y: 214, radius: 44, rgb: '255, 208, 108', intensity: 0.26 * poolScale, aspect: 0.82, flicker: 0.02, seed: 238 }
      );
    }
    if (trainDocked) {
      pools.push({
        x: 528,
        y: 204,
        radius: 76,
        rgb: '255, 214, 124',
        intensity: 0.26 * poolScale,
        aspect: 0.62,
        flicker: 0.04,
        seed: 235,
      });
    }
  } else if (zone === 'hotspring') {
    pools.push(
      { x: 116, y: 216, radius: 54, rgb: '255, 186, 92', intensity: 0.28 * poolScale, aspect: 0.78, flicker: 0.07, seed: 241 },
      { x: 332, y: 216, radius: 54, rgb: '255, 186, 92', intensity: 0.28 * poolScale, aspect: 0.78, flicker: 0.07, seed: 242 },
      { x: 546, y: 266, radius: 66, rgb: '255, 152, 68', intensity: 0.34 * poolScale, aspect: 0.62, flicker: 0.11, seed: 243 },
      { x: 468, y: 192, radius: 46, rgb: '176, 224, 255', intensity: 0.2 * poolScale, aspect: 0.78, seed: 244 }
    );
    const springRgb = isDay ? '220, 248, 255' : isSunset ? '255, 198, 154' : '168, 228, 255';
    speculars.push(
      { x: 220, y: 234, width: 136, height: 22, rgb: springRgb, alpha: isDay ? 0.16 : 0.22, seed: 245 },
      { x: 224, y: 256, width: 98, height: 14, rgb: '255, 206, 134', alpha: isDay ? 0.1 : 0.2, seed: 246 }
    );
  } else if (zone === 'market') {
    pools.push(
      { x: 130, y: 184, radius: 74, rgb: '255, 186, 90', intensity: 0.32 * poolScale, aspect: 0.76, flicker: 0.05, seed: 251 },
      { x: 314, y: 176, radius: 68, rgb: '255, 204, 114', intensity: 0.3 * poolScale, aspect: 0.78, flicker: 0.04, seed: 252 },
      { x: 456, y: 182, radius: 58, rgb: '92, 228, 255', intensity: 0.26 * poolScale, aspect: 0.8, flicker: 0.04, seed: 253 },
      { x: 544, y: 182, radius: 58, rgb: '232, 118, 255', intensity: 0.26 * poolScale, aspect: 0.8, flicker: 0.05, seed: 254 },
      { x: 378, y: 282, radius: 62, rgb: '132, 224, 255', intensity: 0.22 * poolScale, aspect: 0.44, seed: 255 },
      zooCleared
        ? { x: 610, y: 266, radius: 54, rgb: '255, 206, 114', intensity: 0.28 * poolScale, aspect: 0.84, flicker: 0.03, seed: 257 }
        : { x: 610, y: 266, radius: 48, rgb: '92, 196, 255', intensity: 0.22 * poolScale, aspect: 0.86, flicker: 0.14, seed: 257 }
    );
    speculars.push({
      x: 378,
      y: 286,
      width: 54,
      height: 12,
      rgb: isDay ? '224, 248, 255' : '152, 232, 255',
      alpha: isDay ? 0.16 : 0.24,
      seed: 256,
    });
  }

  return {
    ambientRgb: isSunset ? '44, 18, 50' : '12, 16, 44',
    ambientAlpha: isDay ? 0 : isSunset ? 0.08 : 0.15,
    edgeVignetteAlpha: isDay ? 0 : isSunset ? 0.09 : 0.14,
    gradeRgb: isSunset ? '255, 168, 96' : undefined,
    gradeAlpha: isSunset ? 0.035 : 0,
    shafts,
    pools,
    speculars,
    framing: 'none',
  };
}

function drawLayeredHalo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  maxAlpha: number
): void {
  const steps = 4;
  ctx.save();
  for (let i = steps; i >= 1; i--) {
    const frac = i / steps;
    ctx.globalAlpha = maxAlpha * (1.15 - frac) * 0.65;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(2, Math.round(rx * frac)), Math.max(2, Math.round(ry * frac)), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Night Market far-right 404 Zoo Entrance Archway (native 1280×720 pixel art).
 * Unpurified: dark wrought iron, glitch-flickering cyan-red "404" neon plaque, creeping cyan-violet mist.
 * Purified: warm cream-limestone & gold-trimmed park gate, steady gold/sky-blue plaque, festive bunting & warm amber lanterns.
 * Strictly zero ctx.shadowBlur and zero ctx.strokeRect.
 */
function drawMarketZooGateArchway(
  ctx: CanvasRenderingContext2D,
  zooCleared: boolean,
  skyMode: SkyMode,
  timeMs: number,
  isHovered: boolean
): void {
  ctx.save();
  ctx.scale(0.5, 0.5);
  ctx.imageSmoothingEnabled = false;

  const leftX = 1170;
  const rightX = 1256;
  const postW = 14;
  const baseY = 602;
  const postTopY = 486;
  const cx = Math.round((leftX + rightX + postW) / 2); // 1220
  const glowMult = skyMode === 'night' ? 1.0 : skyMode === 'sunset' ? 0.85 : 0.58;

  // Ground contact shadow
  ctx.save();
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.ellipse(cx, baseY + 4, 58, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (!zooCleared) {
    // ================= UNPURIFIED / EERIE 404 IRON ARCHWAY =================
    // Dim eerie cyan-violet ambient halo behind plaque
    const glitchWave = Math.sin(timeMs / 95) * Math.sin(timeMs / 243);
    const glitchActive = glitchWave > 0.72;
    const glitchShift = glitchActive ? (Math.floor(timeMs / 60) % 2 === 0 ? -3 : 3) : 0;
    const neonDim = glitchActive ? 0.45 : 0.85 + 0.15 * Math.sin(timeMs / 320);

    drawLayeredHalo(ctx, cx, 474, 56, 30, '#22d3ee', 0.22 * glowMult * neonDim);
    drawLayeredHalo(ctx, cx + 8, 478, 44, 24, '#a855f7', 0.16 * glowMult * neonDim);

    // Dark charcoal iron archway crossbar & decorative spear rail
    ctx.fillStyle = '#09090b';
    ctx.fillRect(leftX + 2, 484, rightX - leftX + postW - 4, 12);
    ctx.fillStyle = '#27272a';
    ctx.fillRect(leftX + 4, 486, rightX - leftX + postW - 8, 8);
    ctx.fillStyle = '#3f3f46';
    ctx.fillRect(leftX + 6, 486, rightX - leftX + postW - 12, 2);

    // Subtle arched iron scrollwork above lintel
    for (let i = 0; i < 9; i++) {
      const sx = leftX + 12 + i * 10;
      const archH = Math.round(Math.sin((i / 8) * Math.PI) * 14);
      ctx.fillStyle = '#18181b';
      ctx.fillRect(sx, 484 - archH, 3, archH);
      ctx.fillStyle = '#52525b';
      ctx.fillRect(sx + 1, 484 - archH, 1, Math.max(2, archH - 2));
    }

    // Left & right dark charcoal iron gateposts
    for (const px0 of [leftX, rightX]) {
      // Stepped dark stone plinth
      ctx.fillStyle = '#09090b';
      ctx.fillRect(px0 - 4, baseY - 12, postW + 8, 14);
      ctx.fillStyle = '#27272a';
      ctx.fillRect(px0 - 2, baseY - 10, postW + 4, 10);
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(px0 - 1, baseY - 10, postW + 2, 2);

      // Vertical wrought-iron pillar
      ctx.fillStyle = '#09090b';
      ctx.fillRect(px0, postTopY, postW, baseY - postTopY - 10);
      ctx.fillStyle = '#18181b';
      ctx.fillRect(px0 + 2, postTopY + 2, postW - 4, baseY - postTopY - 14);
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(px0 + 3, postTopY + 4, 3, baseY - postTopY - 18);
      // Iron rivets & collar bands
      for (const ry of [postTopY + 22, postTopY + 56, postTopY + 86]) {
        ctx.fillStyle = '#27272a';
        ctx.fillRect(px0 - 1, ry, postW + 2, 4);
        ctx.fillStyle = '#52525b';
        ctx.fillRect(px0 + 2, ry + 1, 3, 2);
        ctx.fillRect(px0 + postW - 5, ry + 1, 3, 2);
      }

      // Eerie flickering cyan-violet iron post lantern atop each gatepost
      const lanX = px0 + Math.floor(postW / 2);
      const lanFlicker = Math.sin(timeMs / 170 + px0) > -0.78 ? 1 : 0.35;
      drawLayeredHalo(ctx, lanX, postTopY - 12, 18, 18, '#38bdf8', 0.24 * glowMult * lanFlicker);
      ctx.fillStyle = '#09090b';
      ctx.fillRect(lanX - 6, postTopY - 18, 12, 16);
      ctx.fillStyle = lanFlicker > 0.6 ? '#22d3ee' : '#312e81';
      ctx.fillRect(lanX - 4, postTopY - 15, 8, 10);
      ctx.fillStyle = lanFlicker > 0.6 ? '#cffafe' : '#6366f1';
      ctx.fillRect(lanX - 2, postTopY - 13, 4, 6);
      // Pointed Gothic iron spire finial
      ctx.fillStyle = '#18181b';
      ctx.fillRect(lanX - 7, postTopY - 21, 14, 3);
      ctx.fillRect(lanX - 3, postTopY - 26, 6, 5);
      ctx.fillRect(lanX - 1, postTopY - 31, 2, 5);
    }

    // Glitch-flickering "404" cyan-red neon plaque
    const plX = leftX + 4;
    const plY = 450;
    const plW = rightX - leftX + postW - 8; // 92
    const plH = 34;
    ctx.fillStyle = '#09090b';
    ctx.fillRect(plX - 2, plY - 2, plW + 4, plH + 4);
    ctx.fillStyle = isHovered ? '#1e1b4b' : '#111827';
    ctx.fillRect(plX, plY, plW, plH);
    // Neon split top & bottom border strips (cyan & crimson)
    ctx.fillStyle = glitchActive ? '#f43f5e' : '#22d3ee';
    ctx.fillRect(plX + 2, plY + 2, plW - 4, 2);
    ctx.fillStyle = glitchActive ? '#22d3ee' : '#f43f5e';
    ctx.fillRect(plX + 2, plY + plH - 4, plW - 4, 2);

    // Chromatic cyan-red glitching "404" text
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(244, 63, 94, 0.85)';
    ctx.fillText('404', cx - 2 + glitchShift, plY + 14);
    ctx.fillStyle = 'rgba(34, 211, 238, 0.9)';
    ctx.fillText('404', cx + 2 - glitchShift, plY + 14);
    ctx.fillStyle = glitchActive ? '#fecdd3' : '#ecfeff';
    ctx.fillText('404', cx + glitchShift, plY + 14);

    // Subtle glitch scanline bar + ominous ZOO sub-label
    if (glitchActive) {
      ctx.fillStyle = 'rgba(244, 63, 94, 0.55)';
      ctx.fillRect(plX + 4, plY + 12, plW - 8, 2);
    }
    ctx.font = 'bold 9px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = glitchActive ? '#fda4af' : '#a5b4fc';
    ctx.fillText('午夜动物园', cx, plY + 27);
    ctx.textBaseline = 'alphabetic';

    // Creeping ghostly cyan-violet mist wisps drifting at the gate base
    for (let m = 0; m < 6; m++) {
      const phase = ((timeMs / 2400 + m * 0.17) % 1);
      const mx = leftX - 10 + phase * 116;
      const my = baseY - 2 + Math.sin(timeMs / 620 + m * 1.9) * 5;
      const rx = 14 + (m % 3) * 6;
      const ry = 4 + (m % 2) * 2;
      const alpha = Math.sin(phase * Math.PI) * (skyMode === 'night' ? 0.34 : 0.22);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = m % 2 === 0 ? '#38bdf8' : '#a855f7';
      ctx.beginPath();
      ctx.ellipse(Math.round(mx), Math.round(my), rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = alpha * 0.7;
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.ellipse(Math.round(mx - 3), Math.round(my - 1), Math.round(rx * 0.55), Math.max(2, ry - 2), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else {
    // ================= PURIFIED / RESTORED WARM PARK GATE =================
    // Warm inviting golden-amber halo around top archway
    drawLayeredHalo(ctx, cx, 474, 62, 34, '#fde047', 0.22 * glowMult);
    drawLayeredHalo(ctx, cx, 488, 52, 26, '#fb923c', 0.14 * glowMult);

    // Cream-limestone & gold-trimmed archway lintel beam
    ctx.fillStyle = '#593318';
    ctx.fillRect(leftX - 2, 482, rightX - leftX + postW + 4, 15);
    ctx.fillStyle = '#f5e6c8';
    ctx.fillRect(leftX, 484, rightX - leftX + postW, 11);
    ctx.fillStyle = '#fffbeb';
    ctx.fillRect(leftX + 2, 484, rightX - leftX + postW - 4, 3);
    // Burnished gold trim strip along lintel
    ctx.fillStyle = '#d97706';
    ctx.fillRect(leftX, 492, rightX - leftX + postW, 3);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(leftX + 4, 492, rightX - leftX + postW - 8, 1);

    // Left & right cream-limestone & gold-trimmed gateposts
    for (const px0 of [leftX, rightX]) {
      // Limestone base plinth
      ctx.fillStyle = '#593318';
      ctx.fillRect(px0 - 4, baseY - 12, postW + 8, 14);
      ctx.fillStyle = '#e7d5b5';
      ctx.fillRect(px0 - 2, baseY - 10, postW + 4, 10);
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(px0 - 1, baseY - 10, postW + 2, 2);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(px0 - 2, baseY - 12, postW + 4, 2);

      // Ashlar cream-limestone pillar body
      ctx.fillStyle = '#593318';
      ctx.fillRect(px0, postTopY, postW, baseY - postTopY - 10);
      ctx.fillStyle = '#f5e6c8';
      ctx.fillRect(px0 + 2, postTopY + 2, postW - 4, baseY - postTopY - 14);
      ctx.fillStyle = '#fffbeb';
      ctx.fillRect(px0 + 2, postTopY + 2, 3, baseY - postTopY - 14);
      ctx.fillStyle = '#d6c3a5';
      ctx.fillRect(px0 + postW - 4, postTopY + 2, 2, baseY - postTopY - 14);

      // Ashlar mortar courses + gold capital trim
      for (let by = postTopY + 18; by < baseY - 16; by += 18) {
        ctx.fillStyle = '#c9b28d';
        ctx.fillRect(px0 + 2, by, postW - 4, 1);
      }
      ctx.fillStyle = '#d97706';
      ctx.fillRect(px0 - 2, postTopY + 2, postW + 4, 4);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(px0 - 1, postTopY + 2, postW + 2, 2);

      // Warm steady amber globe lantern atop each limestone gatepost
      const lanX = px0 + Math.floor(postW / 2);
      const warmPulse = 0.92 + 0.08 * Math.sin(timeMs / 560 + px0);
      drawLayeredHalo(ctx, lanX, postTopY - 12, 22, 22, '#fde047', 0.3 * glowMult * warmPulse);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(lanX - 4, postTopY - 4, 8, 4);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(lanX - 6, postTopY - 16, 12, 12);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(lanX - 5, postTopY - 15, 10, 10);
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(lanX - 3, postTopY - 13, 6, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(lanX - 2, postTopY - 12, 3, 3);
      // Gilded dome cap
      ctx.fillStyle = '#b45309';
      ctx.fillRect(lanX - 7, postTopY - 19, 14, 3);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(lanX - 4, postTopY - 22, 8, 3);
      ctx.fillRect(lanX - 1, postTopY - 25, 2, 3);
    }

    // Tiny colorful festive bunting flags strung across the archway top/underside!
    const buntingCols = ['#ef4444', '#facc15', '#38bdf8', '#f472b6', '#22c55e', '#fb923c'];
    const spanStart = leftX + postW - 2;
    const spanEnd = rightX + 2;
    // Delicate gold cord arc
    for (let bx = spanStart; bx <= spanEnd; bx += 2) {
      const u = (bx - spanStart) / Math.max(1, spanEnd - spanStart);
      const sag = Math.round(Math.sin(u * Math.PI) * 9);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(bx, 496 + sag, 2, 1);
    }
    for (let i = 0; i < 6; i++) {
      const u = (i + 0.5) / 6;
      const fx = Math.round(spanStart + u * (spanEnd - spanStart));
      const fy = 497 + Math.round(Math.sin(u * Math.PI) * 9);
      const sway = Math.round(Math.sin(timeMs / 480 + i * 0.9) * 1.1);
      const col = buntingCols[i % buntingCols.length];
      ctx.fillStyle = col;
      ctx.fillRect(fx - 4 + sway, fy, 8, 3);
      ctx.fillRect(fx - 3 + sway, fy + 3, 6, 3);
      ctx.fillRect(fx - 1 + sway, fy + 6, 2, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(fx - 2 + sway, fy + 1, 2, 1);
    }

    // Steady warm golden-and-sky-blue plaque ("404 · 星海动物园")
    const plX = leftX + 2;
    const plY = 448;
    const plW = rightX - leftX + postW - 4; // 96
    const plH = 36;
    ctx.fillStyle = '#78350f';
    ctx.fillRect(plX - 2, plY - 2, plW + 4, plH + 4);
    ctx.fillStyle = isHovered ? '#facc15' : '#eab308';
    ctx.fillRect(plX, plY, plW, plH);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(plX + 3, plY + 3, plW - 6, plH - 6);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(plX + 4, plY + 4, plW - 8, 5);
    // Corner golden stars
    for (const [sx, sy] of [
      [plX + 6, plY + 6],
      [plX + plW - 9, plY + 6],
      [plX + 6, plY + plH - 9],
      [plX + plW - 9, plY + plH - 9],
    ]) {
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(sx, sy, 3, 3);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 14px monospace';
    ctx.fillStyle = '#78350f';
    ctx.fillText('404', cx + 1, plY + 13);
    ctx.fillStyle = '#fef08a';
    ctx.fillText('404', cx, plY + 12);
    ctx.font = 'bold 10px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('星海动物园', cx, plY + 26);
    ctx.textBaseline = 'alphabetic';
  }

  ctx.restore();
}

/**
 * Forest Station exterior platform purification overlay (native 1280×720 pixel art).
 * Unpurified night: creeping midnight rail-fog wisps, cold flickering pale-green/amber eaves bulbs, red caution signal lamp.
 * Purified: warm golden platform lanterns, steady emerald-gold signal lamp, celebratory astral star-pennant garland on roof eaves.
 * Strictly zero ctx.shadowBlur and zero ctx.strokeRect.
 */
function drawStationPurificationOverlay(
  ctx: CanvasRenderingContext2D,
  railwayPurified: boolean,
  skyMode: SkyMode,
  timeMs: number
): void {
  ctx.save();
  ctx.scale(0.5, 0.5);
  ctx.imageSmoothingEnabled = false;

  if (!railwayPurified && skyMode === 'night') {
    // 1. Subtle eerie creeping midnight rail-fog wisps drifting along the track bed (y=448..500)
    for (let i = 0; i < 10; i++) {
      const speed = 14 + (i % 4) * 5;
      const fx = ((i * 142 + (timeMs / 1000) * speed) % 1380) - 50;
      const fy = 456 + (i % 4) * 11 + Math.sin(timeMs / 780 + i * 1.5) * 4;
      const rx = 38 + (i % 3) * 18;
      const ry = 7 + (i % 2) * 3;
      const alpha = 0.14 + 0.08 * Math.sin(timeMs / 900 + i * 1.3);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = i % 3 === 0 ? '#5eead4' : i % 2 === 0 ? '#818cf8' : '#a5b4fc';
      ctx.beginPath();
      ctx.ellipse(Math.round(fx), Math.round(fy), rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = alpha * 0.65;
      ctx.fillStyle = '#e0e7ff';
      ctx.beginPath();
      ctx.ellipse(Math.round(fx - 6), Math.round(fy - 1), Math.round(rx * 0.55), Math.max(2, ry - 3), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. Red caution signal lamp on semaphore post (cx=199, cy=342)
    const redPulse = 0.72 + 0.28 * Math.sin(timeMs / 240);
    drawLayeredHalo(ctx, 199, 342, 26, 26, '#ef4444', 0.42 * redPulse);
    ctx.fillStyle = '#18181b';
    ctx.fillRect(193, 336, 12, 12);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(195, 338, 8, 8);
    ctx.fillStyle = redPulse > 0.8 ? '#fecaca' : '#f87171';
    ctx.fillRect(197, 340, 4, 4);

    // 3. Cold flickering pale-green / dim amber eaves platform bulbs (lx=356, 708)
    for (let li = 0; li < 2; li++) {
      const lx = li === 0 ? 356 : 708;
      const buzz = Math.sin(timeMs / 115 + li * 2.7) * Math.sin(timeMs / 310 + li);
      const dimmed = buzz > 0.62;
      const bulbCol = dimmed ? '#854d0e' : li === 0 ? '#a3e635' : '#86efac';
      const coreCol = dimmed ? '#ca8a04' : '#ecfccb';
      drawLayeredHalo(ctx, lx, 318, dimmed ? 16 : 32, dimmed ? 16 : 32, bulbCol, dimmed ? 0.14 : 0.28);
      ctx.fillStyle = '#18181b';
      ctx.fillRect(lx - 6, 310, 12, 14);
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(lx - 5, 311, 10, 12);
      ctx.fillStyle = bulbCol;
      ctx.fillRect(lx - 3, 313, 6, 8);
      ctx.fillStyle = coreCol;
      ctx.fillRect(lx - 1, 315, 2, 4);
    }
  } else if (railwayPurified) {
    const glowMult = skyMode === 'night' ? 1.0 : skyMode === 'sunset' ? 0.82 : 0.52;

    // 1. Steady bright emerald-gold signal lamp on semaphore post (cx=199, cy=342)
    drawLayeredHalo(ctx, 199, 342, 24, 24, '#34d399', 0.34 * glowMult);
    drawLayeredHalo(ctx, 199, 342, 14, 14, '#fef08a', 0.26 * glowMult);
    ctx.fillStyle = '#18181b';
    ctx.fillRect(193, 336, 12, 12);
    ctx.fillStyle = '#10b981';
    ctx.fillRect(195, 338, 8, 8);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(197, 340, 4, 4);

    // 2. Celebratory astral star-pennant garland draped neatly along left & right station roof eaves
    // (Leaves center "东东森林站" signboard 412..652 completely unobstructed!)
    const spans: ReadonlyArray<readonly [number, number]> = [
      [314, 410],
      [654, 750],
    ];
    const astralCols = ['#facc15', '#38bdf8', '#a855f7', '#fde047', '#f472b6'];
    for (let si = 0; si < spans.length; si++) {
      const [sx0, sx1] = spans[si];
      for (let gx = sx0; gx <= sx1; gx += 2) {
        const u = (gx - sx0) / (sx1 - sx0);
        const sag = Math.round(Math.sin(u * Math.PI) * 10);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(gx, 304 + sag, 2, 2);
      }
      for (let p = 0; p < 5; p++) {
        const u = (p + 0.5) / 5;
        const px0 = Math.round(sx0 + u * (sx1 - sx0));
        const py0 = 306 + Math.round(Math.sin(u * Math.PI) * 10);
        const sway = Math.round(Math.sin(timeMs / 520 + p * 1.1 + si * 2) * 1.2);
        const col = astralCols[(p + si * 2) % astralCols.length];
        ctx.fillStyle = '#1e1b4b';
        ctx.fillRect(px0 - 5 + sway, py0, 10, 3);
        ctx.fillStyle = col;
        ctx.fillRect(px0 - 4 + sway, py0, 8, 4);
        ctx.fillRect(px0 - 3 + sway, py0 + 4, 6, 3);
        ctx.fillRect(px0 - 1 + sway, py0 + 7, 2, 3);
        // Tiny golden star charm on every second pennant
        if ((p + si) % 2 === 0) {
          const twinkle = Math.sin(timeMs / 360 + p * 1.7) > 0;
          ctx.fillStyle = twinkle ? '#ffffff' : '#fef08a';
          ctx.fillRect(px0 - 1 + sway, py0 + 2, 2, 2);
        }
      }
    }

    // 3. Crisp warm golden glowing eaves lanterns (enhanced steady warmth)
    for (let li = 0; li < 2; li++) {
      const lx = li === 0 ? 356 : 708;
      drawLayeredHalo(ctx, lx, 318, 34, 34, '#fde047', 0.3 * glowMult);
      ctx.fillStyle = '#451a03';
      ctx.fillRect(lx - 7, 309, 14, 16);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(lx - 6, 310, 12, 14);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(lx - 4, 312, 8, 10);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(lx - 2, 314, 4, 5);
    }

    // 4. Twin wrought-iron & golden globe platform edge lanterns (left x=326, right x=928)
    for (const postX of [326, 928]) {
      // Base pedestal & lamp post
      ctx.fillStyle = '#18181b';
      ctx.fillRect(postX - 5, 490, 10, 6);
      ctx.fillRect(postX - 2, 434, 4, 56);
      ctx.fillStyle = '#52525b';
      ctx.fillRect(postX - 1, 436, 1, 52);
      ctx.fillStyle = '#ca8a04';
      ctx.fillRect(postX - 4, 432, 8, 3);
      // Warm golden lantern globe
      drawLayeredHalo(ctx, postX, 424, 24, 24, '#fde047', 0.32 * glowMult);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(postX - 6, 417, 12, 14);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(postX - 5, 418, 10, 12);
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(postX - 3, 420, 6, 8);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(postX - 1, 422, 2, 4);
      // Finial cap
      ctx.fillStyle = '#78350f';
      ctx.fillRect(postX - 7, 415, 14, 2);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(postX - 3, 412, 6, 3);
    }
  }

  ctx.restore();
}

export function PixelOutdoorWorld({
  zone,
  siteTitle,
  stats,
  skyMode,
  character,
  pet,
  onCycleSky,
  onChangeZone,
  onOpenStudio,
  onOpenMap,
  onOpenArcade,
  onOpenTrophyHall,
  onOpenTreasureHunt,
  onOpen3DViewer,
  onOpenDailyFortune,
  onOpenPetCare,
  onOpenAquarium,
  onOpenMusicBox,
  onOpenKitchen,
  onOpenPassport,
  onOpenJukebox,
  onOpenGuestbook,
  onOpenGuide,
  onOpenDailyQuests,
  onOpenCSQuiz,
  onOpenPomodoro,
  onOpenMuralStudio: _onOpenMuralStudio,
  onOpenDailyNews,
  equippedTitleLabel,
  onTakePhoto,
  dailyFortuneReady = false,
  unclaimedAchievements = 0,
  menuBadgeDismissed = false,
  onDismissMenuBadge,
}: PixelOutdoorWorldProps) {
  const navigate = useNavigate();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [entering, setEntering] = useState(false);
  const [bgmStatus, setBgmStatus] = useState<WorldBgmStatus>(() => worldBgmEngine.getStatus());
  const [hovered, setHovered] = useState<string | null>(null);
  const [dialogue, setDialogue] = useState<Dialogue | null>(null);

  const [farmState, setFarmState] = useState<FarmSaveState>(() => loadFarmSave());
  const crops = farmState.plots.map((p) => p.stage);
  const [fishingModalOpen, setFishingModalOpen] = useState(false);
  const [gachaModalOpen, setGachaModalOpen] = useState(false);
  const [soaking, setSoaking] = useState(false);
  const [marshmallowState, setMarshmallowState] = useState<'idle' | 'roasting' | 'golden'>('idle');
  const [honeyCoins, setHoneyCoins] = useState<number>(() => getTownHoneyCoins());
  const [season, setSeason] = useState<TownSeason>(() => loadTownSeason());
  const [trainProgress, setTrainProgress] = useState<number | null>(null);
  const [trainPhase, setTrainPhase] = useState<'absent' | 'arriving' | 'docked' | 'departing'>('absent');
  const [stationBoardOpen, setStationBoardOpen] = useState(false);
  const [trainSkin, setTrainSkin] = useState<TrainSkinId>(() => getEquippedTrainSkin());
  const [k404LoungeOpen, setK404LoungeOpen] = useState(false);
  const [zooCleared, setZooCleared] = useState<boolean>(() => isMidnightZooCleared());
  const [railwayPurified, setRailwayPurified] = useState<boolean>(() => isRailwayUnlocked());
  const petHeartUntilRef = useRef<number>(0);
  const activeEmoteRef = useRef<ActivePlayerEmote | null>(null);
  const [emotePickerOpen, setEmotePickerOpen] = useState(false);
  const [showAllTags, setShowAllTags] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeAction, setActiveAction] = useState<WorldPlayerActionState | null>(null);
  const stageScrollRef = useRef<HTMLDivElement | null>(null);
  const interactionVfxRef = useRef<WorldInteractionVfxManager>(new WorldInteractionVfxManager());
  const activeActionRef = useRef<WorldPlayerActionState | null>(null);
  const pendingActionRef = useRef<{ trigger: () => void } | null>(null);
  const secondaryActionHandlerRef = useRef<(() => void) | null>(null);
  const clearActiveActionRef = useRef<(restoreSafePos?: boolean) => void>(() => {});

  // Center the 16:9 panoramic stage on narrow portrait screens whenever the zone changes
  useEffect(() => {
    setMobileMenuOpen(false);
    const el = stageScrollRef.current;
    if (!el) return;
    const raf = window.requestAnimationFrame(() => {
      if (el.scrollWidth > el.clientWidth) {
        el.scrollLeft = Math.round((el.scrollWidth - el.clientWidth) / 2);
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [zone]);

  // Keep top-left wallet badge & purification flags synced in real time across every modal, game & zone transition!
  useEffect(() => {
    setHoneyCoins(getTownHoneyCoins());
    setZooCleared(isMidnightZooCleared());
    setRailwayPurified(isRailwayUnlocked());
  }, [unclaimedAchievements, dailyFortuneReady, zone]);

  useEffect(() => {
    const syncCoins = () => setHoneyCoins(getTownHoneyCoins());
    const syncSeason = () => setSeason(loadTownSeason());
    const syncPurification = () => {
      setZooCleared(isMidnightZooCleared());
      setRailwayPurified(isRailwayUnlocked());
    };
    window.addEventListener('dongdong:coins-changed', syncCoins);
    window.addEventListener('dongdong:season-changed', syncSeason);
    window.addEventListener('storage', syncCoins);
    window.addEventListener('storage', syncSeason);
    window.addEventListener('storage', syncPurification);
    window.addEventListener('focus', syncPurification);
    return () => {
      window.removeEventListener('dongdong:coins-changed', syncCoins);
      window.removeEventListener('dongdong:season-changed', syncSeason);
      window.removeEventListener('storage', syncCoins);
      window.removeEventListener('storage', syncSeason);
      window.removeEventListener('storage', syncPurification);
      window.removeEventListener('focus', syncPurification);
    };
  }, []);

  // Live animation refs in 640x360 world coordinates
  const avatarRef = useRef({ x: 272, y: 300, facing: 'right' as 'left' | 'right', moving: false });
  const pathQueueRef = useRef<WalkPoint[]>([]);
  const petRef = useRef({
    x: 224,
    y: 304,
    facing: 'right' as 'left' | 'right',
    state: 'idle' as 'idle' | 'walking' | 'happy',
  });
  const keysRef = useRef<Set<string>>(new Set());
  const zoneCooldownRef = useRef<number>(0);
  const npcsRef = useRef<TownNpcRuntime[]>(createZoneNpcs(zone));
  const hoveredNpcIdRef = useRef<string | null>(null);
  const lastFrameMsRef = useRef<number>(0);
  const quickInteractRef = useRef<() => void>(() => {});
  const farmPopupsRef = useRef<
    Array<{
      id: number;
      plotIndex: number;
      text: string;
      bg: string;
      border: string;
      fg: string;
      createdAt: number;
    }>
  >([]);
  const farmPopupSeqRef = useRef<number>(1);

  const pushFarmEvents = (events: AutoFarmEvent[]) => {
    const now = performance.now();
    for (const ev of events) {
      const id = farmPopupSeqRef.current++;
      if (ev.type === 'harvested') {
        const netLabel = ev.netCoins >= 0 ? `+${ev.netCoins}🍯` : `${ev.netCoins}🍯`;
        farmPopupsRef.current.push({
          id,
          plotIndex: ev.plotIndex,
          text: `${ev.crop.emoji} 售出 ${netLabel}`,
          bg: '#fef9c3',
          border: '#a16207',
          fg: '#713f12',
          createdAt: now,
        });
      } else {
        farmPopupsRef.current.push({
          id,
          plotIndex: ev.plotIndex,
          text: '💧 自动浇水',
          bg: '#e0f2fe',
          border: '#0369a1',
          fg: '#0c4a6e',
          createdAt: now,
        });
      }
    }
    if (farmPopupsRef.current.length > 14) {
      farmPopupsRef.current = farmPopupsRef.current.slice(-14);
    }
  };

  // Sync latest React props/state into a ref for smooth 60fps canvas loop
  const stateRef = useRef({
    zone,
    siteTitle,
    skyMode,
    hovered,
    crops,
    autoManaged: farmState.autoManaged,
    fishing: fishingModalOpen,
    soaking,
    marshmallowState,
    gachaSpinning: gachaModalOpen,
    trainProgress,
    trainDocked: trainPhase === 'docked',
    character,
    pet,
    bgmMuted: bgmStatus.muted,
    season,
    hasDialogue: Boolean(dialogue),
    emotePickerOpen,
    zooCleared,
    railwayPurified,
  });
  stateRef.current = {
    zone,
    siteTitle,
    skyMode,
    hovered,
    crops,
    autoManaged: farmState.autoManaged,
    fishing: fishingModalOpen,
    soaking,
    marshmallowState,
    gachaSpinning: gachaModalOpen,
    trainProgress,
    trainDocked: trainPhase === 'docked',
    character,
    pet,
    bgmMuted: bgmStatus.muted,
    season,
    hasDialogue: Boolean(dialogue),
    emotePickerOpen,
    zooCleared,
    railwayPurified,
  };

  const triggerPlayerEmote = (id: PlayerEmoteId) => {
    const now = performance.now();
    activeEmoteRef.current = {
      id,
      startedAt: now,
      expiresAt: now + PLAYER_EMOTE_DURATION_MS,
    };
    if (id === 'wave') {
      soundEngine.playClick();
    } else if (id === 'heart') {
      soundEngine.playCatMeow();
    } else if (id === 'music') {
      soundEngine.playHeal();
    } else if (id === 'sparkle') {
      soundEngine.playSecretUnlock();
    } else {
      soundEngine.playSleepChime();
    }
    petHeartUntilRef.current = now + 2000;
    petRef.current.state = 'happy';
    setEmotePickerOpen(false);
  };

  const clearActiveAction = (restoreSafePos = true) => {
    pendingActionRef.current = null;
    const prev = activeActionRef.current;
    if (prev?.kind === 'soak_bath') {
      setSoaking(false);
      if (restoreSafePos) {
        avatarRef.current.x = 352;
        avatarRef.current.y = 266;
      }
    }
    if (prev) {
      activeActionRef.current = null;
      setActiveAction(null);
      secondaryActionHandlerRef.current = null;
      if (restoreSafePos) {
        const col = OUTDOOR_COLLISIONS[stateRef.current.zone];
        if (!isPositionWalkable(avatarRef.current.x, avatarRef.current.y, col)) {
          const safe = findNearestWalkable(avatarRef.current.x, avatarRef.current.y, col, 120);
          if (safe) {
            avatarRef.current.x = safe.x;
            avatarRef.current.y = safe.y;
          }
        }
      }
    }
  };
  clearActiveActionRef.current = clearActiveAction;

  const startPhysicalAction = (action: WorldPlayerActionState, onSecondary?: () => void) => {
    pendingActionRef.current = null;
    activeActionRef.current = action;
    setActiveAction(action);
    secondaryActionHandlerRef.current = onSecondary ?? null;
    avatarRef.current.facing = action.facing;
    avatarRef.current.moving = false;
    if (action.kind === 'soak_bath') {
      avatarRef.current.x = 352;
      avatarRef.current.y = 266;
    } else if (isPositionWalkable(action.x, action.y, OUTDOOR_COLLISIONS[stateRef.current.zone])) {
      avatarRef.current.x = action.x;
      avatarRef.current.y = action.y;
    }
  };

  const walkThenTrigger = (
    targetX: number,
    targetY: number,
    onArrive: () => void,
    snapDist = 26
  ) => {
    if (activeActionRef.current) {
      clearActiveAction(true);
    }
    pendingActionRef.current = null;
    const av = avatarRef.current;
    if (Math.hypot(av.x - targetX, av.y - targetY) <= snapDist) {
      pathQueueRef.current = [];
      onArrive();
      return;
    }
    const path = computeWalkPath(av.x, av.y, targetX, targetY, OUTDOOR_COLLISIONS[zone], 8);
    if (path.length === 0) {
      onArrive();
      return;
    }
    pathQueueRef.current = path;
    pendingActionRef.current = { trigger: onArrive };
  };

  useEffect(() => {
    setSoaking(false);
    setMarshmallowState('idle');
    const autoRes = tickAutoFarm(Date.now());
    setFarmState(autoRes.state);
    setHoneyCoins(autoRes.coinsTotal);
    if (zone === 'farm' && autoRes.offlineSettled && autoRes.harvestedCount > 0) {
      soundEngine.playSecretUnlock();
      setDialogue({
        speaker: `🤖 农场一键托管收益结算！+${autoRes.netCoinsDelta} 🍯`,
        emoji: '🌾',
        text: `在你离开期间，农夫小助手自动完成了 ${autoRes.wateredCount} 次浇水、${autoRes.harvestedCount} 次收获售卖与自动补种，共帮你躺赚 +${autoRes.netCoinsDelta} 🍯 蜜罐币（托管累计已赚 +${autoRes.state.autoEarnedCoins} 🍯）！`,
      });
    } else if (zone === 'farm' && autoRes.events.length > 0) {
      pushFarmEvents(autoRes.events);
    }
  }, [zone]);

  // One-Click Auto-Farm Manager live ticker (runs seamlessly across outdoor zones & spawns plot FX in farm!)
  useEffect(() => {
    if (!farmState.autoManaged) return;
    const id = window.setInterval(() => {
      const res = tickAutoFarm(Date.now());
      if (res.ticked) {
        setFarmState(res.state);
        setHoneyCoins(res.coinsTotal);
        if (zone === 'farm' && res.events.length > 0) {
          pushFarmEvents(res.events);
        }
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [zone, farmState.autoManaged, farmState.hasSprinkler]);

  // Standalone Auto-Sprinkler background tick when visiting the Pixel Farm without Auto-Manager!
  useEffect(() => {
    if (zone !== 'farm' || !farmState.hasSprinkler || farmState.autoManaged) return;
    const id = window.setInterval(() => {
      const res = tickAutoSprinkler(Date.now());
      if (res.ticked) {
        setFarmState(res.state);
      }
    }, 2000);
    return () => window.clearInterval(id);
  }, [zone, farmState.hasSprinkler, farmState.autoManaged]);

  useEffect(() => {
    return worldBgmEngine.subscribe((st) => setBgmStatus(st));
  }, []);

  useEffect(() => {
    pathQueueRef.current = [];
    pendingActionRef.current = null;
    activeActionRef.current = null;
    setActiveAction(null);
    secondaryActionHandlerRef.current = null;
    interactionVfxRef.current.clear();
    setDialogue(null);
    setEmotePickerOpen(false);
    if (zone !== 'station') {
      setTrainPhase('absent');
      setTrainProgress(null);
    }
    npcsRef.current = createZoneNpcs(zone);
    hoveredNpcIdRef.current = null;
    clearFireworks();
    // Ensure character & pet always spawn on valid dry walkable land when entering a zone (e.g. pond!)
    const colMap = OUTDOOR_COLLISIONS[zone];
    if (!isPositionWalkable(avatarRef.current.x, avatarRef.current.y, colMap)) {
      avatarRef.current.x = zone === 'pond' ? 548 : 320;
      avatarRef.current.y = 304;
    }
    if (!isPositionWalkable(petRef.current.x, petRef.current.y, colMap)) {
      petRef.current.x = zone === 'pond' ? 580 : 284;
      petRef.current.y = 308;
    }
  }, [zone]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (stateRef.current.emotePickerOpen) {
          setEmotePickerOpen(false);
          return;
        }
        if (
          stateRef.current.hasDialogue &&
          !stateRef.current.fishing &&
          !stateRef.current.gachaSpinning &&
          !document.querySelector('[role="dialog"]')
        ) {
          setDialogue(null);
          return;
        }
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

      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        pathQueueRef.current = [];
        if (pendingActionRef.current || activeActionRef.current) {
          clearActiveActionRef.current(true);
        }
        keysRef.current.add(k);
        return;
      }

      if (
        !e.repeat &&
        !stateRef.current.hasDialogue &&
        !stateRef.current.fishing &&
        !stateRef.current.gachaSpinning &&
        !document.querySelector('[role="dialog"]')
      ) {
        if (k === 'e') {
          e.preventDefault();
          quickInteractRef.current();
          return;
        }
        const matchedEmote = PLAYER_EMOTES.find((em) => em.key === e.key);
        if (matchedEmote) {
          triggerPlayerEmote(matchedEmote.id);
        }
      }
    };
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  // Smooth realistic train physics: Arriving (ease-out braking) -> Docked at platform -> Departing!
  const TRAIN_DOCK_PROGRESS = 188;
  useEffect(() => {
    if (trainPhase !== 'arriving' && trainPhase !== 'departing') return;
    const timer = window.setInterval(() => {
      setTrainProgress((prev) => {
        if (prev === null) return null;
        if (trainPhase === 'arriving') {
          const remaining = TRAIN_DOCK_PROGRESS - prev;
          if (remaining <= 0.65) {
            setTrainPhase('docked');
            soundEngine.playSecretUnlock();
            return TRAIN_DOCK_PROGRESS;
          }
          const step = Math.max(0.65, Math.min(4.8, remaining * 0.065));
          return prev + step;
        }
        // Departing: smooth acceleration rightward out of Forest Station
        const distOut = Math.max(0, prev - TRAIN_DOCK_PROGRESS);
        const step = Math.min(6.2, 1.1 + distOut * 0.045);
        const next = prev + step;
        if (next > 385) {
          setTrainPhase('absent');
          return null;
        }
        return next;
      });
    }, 30);
    return () => window.clearInterval(timer);
  }, [trainPhase]);

  // Unified 60fps movement + high-res 640x360 Terraria pixel render loop
  useEffect(() => {
    let raf = 0;
    const loop = (timeMs: number) => {
      const dtMs = lastFrameMsRef.current ? Math.min(50, Math.max(4, timeMs - lastFrameMsRef.current)) : 16.67;
      lastFrameMsRef.current = timeMs;
      const s = stateRef.current;
      const keys = keysRef.current;
      const av = avatarRef.current;
      const pt = petRef.current;
      updateZoneNpcs(npcsRef.current, dtMs / 1000);

      let dx = 0;
      let dy = 0;
      const speed = 2.8;
      if (keys.has('a') || keys.has('arrowleft')) dx -= speed;
      if (keys.has('d') || keys.has('arrowright')) dx += speed;
      if (keys.has('w') || keys.has('arrowup')) dy -= speed;
      if (keys.has('s') || keys.has('arrowdown')) dy += speed;

      const colMap = OUTDOOR_COLLISIONS[s.zone];

      // Auto-expire short timed physical actions (coin toss, bell ring, tree shake, high-five, skip stone)
      const curAct = activeActionRef.current;
      if (curAct && curAct.durationMs !== undefined && timeMs - curAct.startedAt >= curAct.durationMs) {
        activeActionRef.current = null;
        setActiveAction(null);
        secondaryActionHandlerRef.current = null;
      }

      if (dx !== 0 || dy !== 0) {
        if (pendingActionRef.current || activeActionRef.current) {
          clearActiveActionRef.current(true);
        }
        const res = moveWithCollision(av.x, av.y, dx, dy, colMap);
        av.x = res.x;
        av.y = res.y;
        if (dx < 0) av.facing = 'left';
        if (dx > 0) av.facing = 'right';
        av.moving = res.moved;
      } else if (pathQueueRef.current.length > 0) {
        const wp = pathQueueRef.current[0];
        const tx = wp.x - av.x;
        const ty = wp.y - av.y;
        const dist = Math.hypot(tx, ty);
        if (dist <= 3.6) {
          av.x = wp.x;
          av.y = wp.y;
          pathQueueRef.current.shift();
          av.moving = pathQueueRef.current.length > 0;
          if (pathQueueRef.current.length === 0 && pendingActionRef.current) {
            const nextTrigger = pendingActionRef.current.trigger;
            pendingActionRef.current = null;
            nextTrigger();
          }
        } else {
          const step = Math.min(dist, 3.15);
          const stepX = (tx / dist) * step;
          const stepY = (ty / dist) * step;
          const res = moveWithCollision(av.x, av.y, stepX, stepY, colMap);
          av.x = res.x;
          av.y = res.y;
          av.facing = tx < 0 ? 'left' : 'right';
          av.moving = res.moved;
          if (!res.moved) {
            // Re-route cleanly around obstacle instead of stalling!
            const finalGoal = pathQueueRef.current[pathQueueRef.current.length - 1];
            const reroute = finalGoal
              ? computeWalkPath(av.x, av.y, finalGoal.x, finalGoal.y, colMap, 8)
              : [];
            if (reroute.length > 0 && Math.hypot(reroute[0].x - wp.x, reroute[0].y - wp.y) > 2) {
              pathQueueRef.current = reroute;
            } else {
              pathQueueRef.current.shift();
              if (pathQueueRef.current.length === 0 && pendingActionRef.current) {
                const nextTrigger = pendingActionRef.current.trigger;
                pendingActionRef.current = null;
                nextTrigger();
              }
            }
          }
        }
      } else {
        av.moving = false;
      }

      interactionVfxRef.current.update(dtMs / 1000, activeActionRef.current);

      // Edge-of-screen walking between adjacent outdoor zones
      const now = Date.now();
      const curIdx = OUTDOOR_ORDER.indexOf(s.zone);
      if (now > zoneCooldownRef.current) {
        if (av.x <= 18 && curIdx > 0) {
          zoneCooldownRef.current = now + 700;
          pathQueueRef.current = [];
          av.x = 592;
          av.y = 304;
          pt.x = 612;
          pt.y = 308;
          soundEngine.playClick();
          onChangeZone(OUTDOOR_ORDER[curIdx - 1]);
        } else if (av.x >= 622 && curIdx < OUTDOOR_ORDER.length - 1) {
          zoneCooldownRef.current = now + 700;
          pathQueueRef.current = [];
          av.x = 44;
          av.y = 304;
          pt.x = 24;
          pt.y = 308;
          soundEngine.playClick();
          onChangeZone(OUTDOOR_ORDER[curIdx + 1]);
        }
      }

      // Pet trails playfully behind character outdoors while respecting pond & obstacle collisions!
      const desiredX = av.x + (pt.x <= av.x ? -38 : 38);
      const desiredY = Math.max(262, Math.min(344, av.y + 4));
      const pdx = desiredX - pt.x;
      const pdy = desiredY - pt.y;
      const pdist = Math.hypot(pdx, pdy);
      const petExcited = performance.now() < petHeartUntilRef.current;
      if (pdist > 10) {
        const pres = moveWithCollision(pt.x, pt.y, (pdx / pdist) * 2.0, (pdy / pdist) * 2.0, colMap);
        pt.x = pres.x;
        pt.y = pres.y;
        pt.facing = pdx < 0 ? 'left' : 'right';
        pt.state = pres.moved ? 'walking' : petExcited ? 'happy' : 'idle';
      } else {
        pt.state = petExcited ? 'happy' : 'idle';
      }

      // Draw crisp 2x HiDPI (1280x720) pixel frame + living micro-ecology & lighting overlay!
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d')!;
        ctx.setTransform(2, 0, 0, 2, 0, 0);
        ctx.imageSmoothingEnabled = false;
        renderOutdoorScene(ctx, {
          zone: s.zone,
          siteTitle: s.siteTitle,
          skyMode: s.skyMode,
          hovered: s.hovered,
          crops: s.crops,
          autoManaged: s.autoManaged,
          fishing: s.fishing,
          soaking: s.soaking,
          marshmallowState: s.marshmallowState,
          gachaSpinning: s.gachaSpinning,
          trainProgress: s.trainProgress,
          trainDocked: s.trainDocked,
          season: s.season,
          timeMs,
        });

        // Forest Station before/after purification exterior atmosphere (creeping rail-fog & red signal vs. golden lanterns & astral garland)
        if (s.zone === 'station') {
          drawStationPurificationOverlay(ctx, s.railwayPurified, s.skyMode, timeMs);
        }

        // Depth-sort interactive Koi-Density props, character, pet, and wandering Town NPCs by Y
        const act = activeActionRef.current;
        const drawCharX = act ? act.x : s.zone === 'hotspring' && s.soaking ? 220 : av.x;
        const drawCharY = act ? act.y : s.zone === 'hotspring' && s.soaking ? 250 : av.y;
        const tSec = timeMs / 1000;
        const entities: Array<{ y: number; draw: () => void }> = [
          {
            y: pt.y,
            draw: () => drawWorldPet(ctx, pt.x, pt.y, s.pet, pt.facing, pt.state, timeMs),
          },
          {
            y: drawCharY,
            draw: () =>
              drawInteractiveWorldCharacter(
                ctx,
                drawCharX,
                drawCharY,
                s.character,
                act ? act.facing : av.facing,
                !act && av.moving,
                timeMs,
                act
              ),
          },
        ];

        // Koi-Density interactive landmarks (benches & wishing fountain) depth-sorted seamlessly with characters!
        if (s.zone === 'yard') {
          entities.push({
            y: 258,
            draw: () => drawKoiWoodBench(ctx, 528, 266, 'park'),
          });
        } else if (s.zone === 'farm') {
          entities.push({
            y: 260,
            draw: () => drawKoiWoodBench(ctx, 128, 268, 'park'),
          });
        } else if (s.zone === 'pond') {
          entities.push({
            y: 260,
            draw: () => drawKoiWoodBench(ctx, 414, 268, 'dock'),
          });
        } else if (s.zone === 'station') {
          entities.push({
            y: 264,
            draw: () => drawKoiWoodBench(ctx, 188, 272, 'station'),
          });
        } else if (s.zone === 'hotspring') {
          entities.push({
            y: 258,
            draw: () => drawKoiWoodBench(ctx, 444, 266, 'onsen'),
          });
        } else if (s.zone === 'market') {
          entities.push({
            y: 296,
            draw: () => drawKoiWishingFountain(ctx, 378, 300, tSec),
          });
          entities.push({
            y: 298,
            draw: () =>
              drawMarketZooGateArchway(
                ctx,
                s.zooCleared,
                s.skyMode,
                timeMs,
                s.hovered === 'marketZoo'
              ),
          });
        }

        for (const npc of npcsRef.current) {
          entities.push({
            y: npc.y,
            draw: () => drawTownNpc(ctx, npc, timeMs, hoveredNpcIdRef.current === npc.id),
          });
        }
        entities.sort((a, b) => a.y - b.y);
        for (const ent of entities) {
          ent.draw();
        }

        // Pixelcore 2D time-of-day lighting, sun/moon shafts, practical lantern/window pools & water speculars (640x360 world pass, before floating bubbles/popups)
        applyPixelcoreSceneLighting(
          ctx,
          640,
          360,
          tSec,
          buildOutdoorPixelcoreLighting(
            s.zone,
            s.skyMode,
            s.trainDocked,
            s.railwayPurified,
            s.zooCleared
          )
        );

        // Physical interaction VFX (flying wishing coins, surging fountain jets, skipping stones,
        // acoustic bell rings, sakura petal showers, hearts, embers, floating pixel feedback pills!)
        interactionVfxRef.current.render(ctx, tSec);

        // Autonomous cute companion pet speech/emote bubble (reacts to zone, weather, soaking & petting!)
        const isPettingNow = performance.now() < petHeartUntilRef.current;
        const petBubble = getActivePetBubbleText(
          {
            zone: s.zone,
            skyMode: s.skyMode,
            petName: s.pet.name,
            season: s.season,
            soaking: s.zone === 'hotspring' && s.soaking,
            musicOn: !s.bgmMuted,
            pettingActive: isPettingNow,
          },
          timeMs
        );
        if (petBubble) {
          drawPetSpeechBubble(ctx, pt.x, pt.y, petBubble, timeMs, isPettingNow);
        }

        // Player pixel emote pill + rising pixel particles (640x360 world pass, captured by Polaroid snapshots!)
        if (activeEmoteRef.current) {
          if (timeMs >= activeEmoteRef.current.expiresAt) {
            activeEmoteRef.current = null;
          } else {
            drawPlayerEmote(ctx, drawCharX, drawCharY, activeEmoteRef.current, timeMs);
          }
        }

        // Floating pixel Auto-Farm harvest/water popups right above tended crop plots (zero shadowBlur!)
        if (s.zone === 'farm' && farmPopupsRef.current.length > 0) {
          const nowP = performance.now();
          const alive: typeof farmPopupsRef.current = [];
          ctx.save();
          ctx.font = 'bold 8.5px "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          for (const pop of farmPopupsRef.current) {
            const age = nowP - pop.createdAt;
            if (age > 1750) continue;
            alive.push(pop);
            const prog = age / 1750;
            const alpha = prog < 0.15 ? prog / 0.15 : prog > 0.72 ? (1 - prog) / 0.28 : 1;
            const col = pop.plotIndex % 3;
            const row = Math.floor(pop.plotIndex / 3);
            const cx = 243 + col * 78;
            const cy = Math.round(212 + row * 30 - prog * 26);
            const tw = Math.ceil(ctx.measureText(pop.text).width);
            const bw = Math.max(46, tw + 10);
            const bh = 14;
            const bx = Math.round(cx - bw / 2);
            const by = Math.round(cy - bh / 2);
            ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
            ctx.fillStyle = pop.border;
            ctx.fillRect(bx, by, bw, bh);
            ctx.fillStyle = pop.bg;
            ctx.fillRect(bx + 1, by + 1, bw - 2, bh - 2);
            ctx.fillStyle = pop.fg;
            ctx.fillText(pop.text, cx, cy + 0.5);
          }
          ctx.restore();
          farmPopupsRef.current = alive;
        }

        // Native 1280x720 HiDPI crisp pixel-art atmosphere, koi fish, butterflies, sunbeams, rain & interactive fireworks!
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.imageSmoothingEnabled = false;
        renderOutdoorHiResOverlay(ctx, {
          zone: s.zone,
          skyMode: s.skyMode,
          timeMs,
          musicPlaying: !s.bgmMuted,
          season: s.season,
        });
        updateAndRenderFireworks(ctx, HIRES_W, HIRES_H, dtMs);
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [onChangeZone]);

  const handleSkyClick = (e: React.MouseEvent<SVGRectElement>) => {
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const loc = pt.matrixTransform(ctm.inverse());
    launchFirework(loc.x / 640, loc.y / 360, undefined, !bgmStatus.muted);
  };

  const handleGroundMove = (e: React.MouseEvent<SVGRectElement>) => {
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const loc = pt.matrixTransform(ctm.inverse());
    const hitNpc = npcsRef.current.find((n) => Math.hypot(loc.x - n.x, loc.y - (n.y - 18)) < 28);
    hoveredNpcIdRef.current = hitNpc ? hitNpc.id : null;
  };

  const handleGroundClick = (e: React.MouseEvent<SVGRectElement>) => {
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const loc = pt.matrixTransform(ctm.inverse());
    // Clicking directly on a wandering Town NPC walks over for a physical high-five/wave + hearts + conversation!
    const hitNpc = npcsRef.current.find((n) => Math.hypot(loc.x - n.x, loc.y - (n.y - 18)) < 28);
    if (hitNpc) {
      const av = avatarRef.current;
      const side = av.x <= hitNpc.x ? -1 : 1;
      const meetX = Math.max(24, Math.min(616, hitNpc.x + side * 24));
      const meetY = hitNpc.y;
      walkThenTrigger(
        meetX,
        meetY,
        () => {
          const facingNpc: 'left' | 'right' = avatarRef.current.x <= hitNpc.x ? 'right' : 'left';
          const nowMs = performance.now();
          if (hitNpc.id === 'bear_scrub_master') {
            startPhysicalAction({
              kind: 'pet_cuddle',
              x: avatarRef.current.x,
              y: avatarRef.current.y,
              facing: facingNpc,
              startedAt: nowMs,
              durationMs: 950,
              label: '🐻 与大熊师傅热血击掌',
              propId: 'bearMaster',
            });
            interactionVfxRef.current.spawnWarmEmbers(hitNpc.x, hitNpc.y - 6, 10);
            interactionVfxRef.current.spawnHeartBurst(
              hitNpc.x,
              hitNpc.y - 10,
              8,
              '🐻 大熊师傅：哈哈！击掌松松筋骨～'
            );
          } else if (hitNpc.id === 'fox_shopkeeper') {
            startPhysicalAction({
              kind: 'pet_cuddle',
              x: avatarRef.current.x,
              y: avatarRef.current.y,
              facing: facingNpc,
              startedAt: nowMs,
              durationMs: 900,
              label: '🦊 与阿东元气击掌',
              propId: 'adong',
            });
            interactionVfxRef.current.spawnHeartBurst(
              hitNpc.x,
              hitNpc.y - 8,
              8,
              '🦊 阿东：击掌！今天也要元气满满～'
            );
          } else {
            startPhysicalAction({
              kind: 'pet_cuddle',
              x: avatarRef.current.x,
              y: avatarRef.current.y,
              facing: facingNpc,
              startedAt: nowMs,
              durationMs: 900,
              label: `🐾 与${hitNpc.name}击掌互动`,
              propId: hitNpc.id,
            });
            interactionVfxRef.current.spawnHeartBurst(
              hitNpc.x,
              hitNpc.y - 8,
              7,
              `${hitNpc.emoji} 击掌成功！元气满满～`
            );
          }

          const dlg = getNpcDialogue(hitNpc, skyMode);
          if (dlg.dailyGiftCoins && dlg.dailyGiftCoins > 0) {
            addTownHoneyCoins(dlg.dailyGiftCoins);
            setHoneyCoins(getTownHoneyCoins());
            soundEngine.playSecretUnlock();
          } else {
            soundEngine.playHeal();
          }
          const actionMap: Record<string, (() => void) | undefined> = {
            arcade: () => {
              setDialogue(null);
              onOpenArcade?.();
            },
            dungeon: () => {
              setDialogue(null);
              onChangeZone('dungeon');
            },
            map: () => {
              setDialogue(null);
              onOpenMap();
            },
            fireworks: () => {
              setDialogue(null);
              launchFireworkShow(6, !bgmStatus.muted);
            },
            guide: () => {
              setDialogue(null);
              onOpenGuide?.();
            },
            study: () => {
              setDialogue(null);
              if (onOpenCSQuiz) onOpenCSQuiz();
              else onOpenPomodoro?.();
            },
          };
          setDialogue({
            speaker: dlg.speaker,
            emoji: dlg.emoji,
            text: dlg.text,
            actionLabel: dlg.actionLabel,
            onAction: dlg.actionKey ? actionMap[dlg.actionKey] : undefined,
          });
        },
        36
      );
      return;
    }
    // Clicking directly on the roaming pet outdoors triggers physical cuddle hop + floating hearts!
    const petPos = petRef.current;
    if (Math.hypot(loc.x - petPos.x, loc.y - (petPos.y - 12)) < 26) {
      soundEngine.playCatMeow();
      petHeartUntilRef.current = performance.now() + 2200;
      petPos.state = 'happy';
      const facingPet: 'left' | 'right' = avatarRef.current.x <= petPos.x ? 'right' : 'left';
      startPhysicalAction({
        kind: 'pet_cuddle',
        x: avatarRef.current.x,
        y: avatarRef.current.y,
        facing: facingPet,
        startedAt: performance.now(),
        durationMs: 850,
        label: `🐾 摸摸${pet.name}`,
      });
      interactionVfxRef.current.spawnHeartBurst(petPos.x, petPos.y - 6, 6, `🐾 ${pet.name}开心蹭蹭！`);
      return;
    }
    // Empty floor click immediately stands up / clears active pose before walking!
    if (activeActionRef.current || pendingActionRef.current) {
      clearActiveAction(true);
    }
    const colMap = OUTDOOR_COLLISIONS[zone];
    if (!isPositionWalkable(loc.x, loc.y, colMap)) {
      if (zone === 'pond' && loc.x < 495 && loc.y < 314) {
        soundEngine.playLampSwitch(false);
        setDialogue({
          speaker: '绒溪鱼塘',
          emoji: '🌊',
          text: '池塘水很深，不能直接踩进水里哦！可以沿着右边的木栈桥走上去小坐打水漂或钓鱼～',
        });
        return;
      }
    }
    const av = avatarRef.current;
    const path = computeWalkPath(av.x, av.y, loc.x, loc.y, colMap, 8);
    if (path.length > 0) {
      pathQueueRef.current = path;
    }
  };

  const handleEnterCabin = () => {
    if (entering) return;
    clearActiveAction(true);
    soundEngine.playDoorOpen();
    setEntering(true);
    setTimeout(() => {
      setEntering(false);
      onChangeZone('living');
    }, 440);
  };

  // ---- ZONE 1: YARD (小屋庭院) PHYSICAL INTERACTIONS ----
  const handleShakeYardTree = () => {
    setDialogue(null);
    walkThenTrigger(516, 246, () => {
      soundEngine.playHeal();
      startPhysicalAction({
        kind: 'shake_tree',
        x: 516,
        y: 246,
        facing: 'right',
        startedAt: performance.now(),
        durationMs: 950,
        label: '🌸 轻摇樱花树干',
        propId: 'sakuraTree',
      });
      interactionVfxRef.current.spawnPetalShower(544, 210, 24, '🌸 花瓣纷纷扬扬飘落满院～');
    });
  };

  const handleSitYardBench = () => {
    setDialogue(null);
    walkThenTrigger(528, 266, () => {
      soundEngine.playClick();
      startPhysicalAction(
        {
          kind: 'sit',
          x: 528,
          y: 263,
          facing: 'left',
          startedAt: performance.now(),
          label: '🪑 在樱花树下长椅小憩',
          propId: 'yardBench',
          secondaryLabel: '🌸 摇樱花树',
        },
        handleShakeYardTree
      );
      interactionVfxRef.current.spawnFeedbackPill(528, 232, '🪑 微风拂面，好惬意～', '#fbcfe8');
    });
  };

  const handleTapMailbox = (openQuestsDirect = false) => {
    walkThenTrigger(
      376,
      270,
      () => {
        soundEngine.playSecretUnlock();
        startPhysicalAction({
          kind: 'pet_cuddle',
          x: 376,
          y: 270,
          facing: 'right',
          startedAt: performance.now(),
          durationMs: 700,
          label: '📮 查看红邮筒',
          propId: 'mailbox',
        });
        interactionVfxRef.current.spawnSparkBurst(400, 244, '#fde047', 12, '📮 信箱闪烁暖光！');
        if (openQuestsDirect && onOpenDailyQuests) {
          onOpenDailyQuests();
          return;
        }
        setDialogue({
          speaker: '门前小红邮筒',
          emoji: '📮',
          text: `叮咚！信箱里躺着新鲜来信～ 屋里共有 ${stats?.noteCount ?? 0} 篇笔记、${stats?.resourceCount ?? 0} 份资料、${stats?.gameCount ?? 0} 个游戏名片。想翻看访客留言还是每日悬赏？`,
          actionLabel: onOpenGuestbook
            ? '📮 打开访客留言板'
            : onOpenDailyQuests
            ? '📜 查看今日悬赏'
            : undefined,
          onAction: onOpenGuestbook
            ? () => {
                setDialogue(null);
                onOpenGuestbook();
              }
            : onOpenDailyQuests
            ? () => {
                setDialogue(null);
                onOpenDailyQuests();
              }
            : undefined,
        });
      },
      30
    );
  };

  // ---- ZONE 2: POND (绒溪鱼塘) PHYSICAL INTERACTIONS ----
  const handleSkipPondStone = () => {
    setDialogue(null);
    soundEngine.playClick();
    startPhysicalAction({
      kind: 'skip_stone',
      x: 398,
      y: 264,
      facing: 'left',
      startedAt: performance.now(),
      durationMs: 950,
      label: '🪨 池塘打水漂中',
      propId: 'pondBench',
    });
    interactionVfxRef.current.spawnSkipStone(386, 276, -1);
    window.setTimeout(() => soundEngine.playHeal(), 260);
  };

  const handleSitPondDock = () => {
    setDialogue(null);
    walkThenTrigger(414, 265, () => {
      soundEngine.playClick();
      startPhysicalAction(
        {
          kind: 'sit',
          x: 414,
          y: 265,
          facing: 'left',
          startedAt: performance.now(),
          label: '🪑 坐看锦鲤戏水',
          propId: 'pondBench',
          secondaryLabel: '🪨 打水漂',
        },
        handleSkipPondStone
      );
      interactionVfxRef.current.spawnFeedbackPill(414, 232, '🐟 脚尖轻点清凉池水～', '#7dd3fc');
    });
  };

  // ---- ZONE 3: FARM (像素农场) PHYSICAL INTERACTIONS ----
  const handleSitFarmBench = () => {
    setDialogue(null);
    walkThenTrigger(128, 268, () => {
      soundEngine.playClick();
      startPhysicalAction({
        kind: 'sit',
        x: 128,
        y: 265,
        facing: 'right',
        startedAt: performance.now(),
        label: '🪑 农场长椅看风车',
        propId: 'farmBench',
      });
      interactionVfxRef.current.spawnFeedbackPill(128, 234, '🌾 悠闲看着风车缓缓转动～', '#fef08a');
    });
  };

  const handlePetFarmChicken = () => {
    setDialogue(null);
    walkThenTrigger(462, 278, () => {
      soundEngine.playCatMeow();
      startPhysicalAction({
        kind: 'pet_cuddle',
        x: 462,
        y: 278,
        facing: 'right',
        startedAt: performance.now(),
        durationMs: 850,
        label: '🐔 逗逗农场小鸡',
      });
      interactionVfxRef.current.spawnHeartBurst(468, 260, 6, '🐔 咯咯哒！小鸡开心蹦起来啦～');
    });
  };

  const handleCropClick = (idx: number) => {
    const res = interactFarmPlot(idx);
    setFarmState(res.state);
    setHoneyCoins(res.coinsTotal);
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const plotCx = 243 + col * 78;
    const plotCy = 222 + row * 30;
    const etaText = res.remainingToMatureMs ? formatDurationZh(res.remainingToMatureMs) : '';
    if (res.action === 'watered') {
      soundEngine.playClick();
      interactionVfxRef.current.spawnSparkBurst(plotCx, plotCy, '#38bdf8', 10, '💧 清甜山泉浇灌！');
      setDialogue({
        speaker: `像素农场 · ${res.crop.emoji} ${res.crop.name}`,
        emoji: '💧',
        text:
          res.plot.stage === 1
            ? `浇了清甜山泉水，「${res.crop.name}」顺利抽叶进入成长阶段啦！预计还需 ${etaText} 成熟（整批周期 8 小时）～`
            : `「${res.crop.name}」已经结出饱满果实！快点击收获赚取 ${res.crop.sellCoins} 🍯 蜜罐币！`,
      });
    } else if (res.action === 'boosted') {
      soundEngine.playClick();
      interactionVfxRef.current.spawnSparkBurst(plotCx, plotCy, '#7dd3fc', 10, '💧 加速生长 -30分！');
      setDialogue({
        speaker: `像素农场 · 💧 贴心浇水加速 (-30分)`,
        emoji: res.crop.emoji,
        text: `给「${res.crop.name}」浇了一桶清甜山泉水，加速了 30 分钟生长！距离成熟预计还需 ${etaText}（开启🤖一键托管后离线也会按 8 小时周期自动收卖补种）。`,
      });
    } else if (res.action === 'already_watered') {
      soundEngine.playClick();
      interactionVfxRef.current.spawnFeedbackPill(plotCx, plotCy - 12, '🌱 土壤湿润润的～', '#86efac');
      setDialogue({
        speaker: `像素农场 · ${res.crop.emoji} ${res.crop.name}`,
        emoji: '🌱',
        text: `这块田本阶段已经浇过水啦～土壤湿润润的，距离成熟预计还需 ${etaText}（安装洒水器可提速 1.5× 哦）。`,
      });
    } else if (res.action === 'harvested') {
      soundEngine.playSecretUnlock();
      interactionVfxRef.current.spawnSparkBurst(
        plotCx,
        plotCy,
        '#fde047',
        14,
        `${res.crop.emoji} 丰收 +${res.coinsEarned}🍯!`
      );
      setDialogue({
        speaker: `农场丰收！+${res.coinsEarned} 🍯`,
        emoji: res.crop.emoji,
        text: `收获了成熟的「${res.crop.name}」（净赚 ${res.netCoins >= 0 ? `+${res.netCoins}` : res.netCoins} 🍯）！已自动补种下一茬作物（预计 ${etaText} 后成熟，累计丰收 ${res.state.totalHarvested} 次）`,
      });
    }
  };

  const handleCastFishing = () => {
    clearActiveAction(true);
    soundEngine.playClick();
    setDialogue(null);
    setFishingModalOpen(true);
  };

  // ---- ZONE 5: HOTSPRING (樱花温泉) PHYSICAL INTERACTIONS ----
  const handleSitSpringBench = () => {
    setDialogue(null);
    walkThenTrigger(444, 266, () => {
      soundEngine.playHeal();
      startPhysicalAction(
        {
          kind: 'sip_tea',
          x: 444,
          y: 263,
          facing: 'left',
          startedAt: performance.now(),
          label: '🥛 泡完汤喝冰牛奶',
          propId: 'springBench',
          cupColor: '#fff7ed',
          secondaryLabel: '♨️ 去泡温泉',
        },
        handleToggleSoak
      );
      interactionVfxRef.current.spawnFeedbackPill(444, 232, '🥛 冰镇果味牛奶好爽口！', '#fef08a');
    });
  };

  const handleToggleSoak = () => {
    if (soaking || activeActionRef.current?.kind === 'soak_bath') {
      soundEngine.playClick();
      clearActiveAction(true);
      interactionVfxRef.current.spawnFeedbackPill(352, 238, '🧖 暖洋洋上岸擦干啦！', '#fbcfe8');
      return;
    }
    setDialogue(null);
    walkThenTrigger(
      348,
      262,
      () => {
        soundEngine.playHeal();
        setSoaking(true);
        const res = recordHotSpringSoak(12);
        const clueRes = discoverTreasureClue('hotspring_lantern');
        setHoneyCoins(res.coinsTotal);
        startPhysicalAction(
          {
            kind: 'soak_bath',
            x: 220,
            y: 250,
            facing: 'right',
            startedAt: performance.now(),
            label: '♨️ 暖呼呼樱花泡汤中',
            propId: 'springPool',
            secondaryLabel: '🍶 喝冰牛奶',
          },
          handleSitSpringBench
        );
        interactionVfxRef.current.spawnWarmEmbers(
          220,
          236,
          8,
          res.coinsEarned > 0
            ? `♨️ 暖呼呼泡汤！+${res.coinsEarned}🍯 (${res.usedToday}/${res.dailyLimit})`
            : '♨️ 暖呼呼樱花泡汤中～'
        );
        if (clueRes.newlyFound) {
          setDialogue({
            speaker: '🌸 樱花露天温泉 · 发现星穹线索①！',
            emoji: '♨️',
            text: `哗啦～ 泡进热气腾腾的樱花温泉时，你瞥见石灯笼底座刻着：「${clueRes.clue?.clueText}」（已记入顶部✨藏宝图！）`,
          });
        }
      },
      30
    );
  };

  const handleStargaze = () => {
    walkThenTrigger(
      458,
      242,
      () => {
        soundEngine.playSecretUnlock();
        const star = STAR_CONSTELLATIONS[Math.floor(Math.random() * STAR_CONSTELLATIONS.length)];
        const res = recordStarDiscovery(star.id);
        const clueRes = discoverTreasureClue('hotspring_lantern');
        setHoneyCoins(getTownHoneyCoins());
        startPhysicalAction(
          {
            kind: 'telescope_peek',
            x: 458,
            y: 242,
            facing: 'right',
            startedAt: performance.now(),
            label: `🔭 观星中 · ${star.name}`,
            propId: 'stargaze',
            secondaryLabel: '✨ 换颗星看',
          },
          handleStargaze
        );
        interactionVfxRef.current.spawnSparkBurst(
          488,
          160,
          '#fde047',
          12,
          `🔭 发现 ${star.name}！`
        );
        setDialogue({
          speaker: `🔭 观星发现：${star.emoji} ${star.name}${res.isNew ? ` (NEW +${star.rewardCoins}🍯)` : ''}`,
          emoji: star.emoji,
          text: `${star.desc}（已点亮 ${res.meta.discoveredStars.length}/${STAR_CONSTELLATIONS.length} 个像素星座！${clueRes.newlyFound ? ` 顺便记下了星穹线索①！` : ''}）`,
        });
      },
      34
    );
  };

  const handleRoastMarshmallow = () => {
    walkThenTrigger(
      512,
      276,
      () => {
        soundEngine.playClick();
        startPhysicalAction(
          {
            kind: 'warm_hands',
            x: 512,
            y: 276,
            facing: 'right',
            startedAt: performance.now(),
            label: '🔥 围炉暖手烤棉花糖',
            propId: 'campfire',
            secondaryLabel: '🍡 翻面火候',
          },
          handleRoastMarshmallow
        );
        interactionVfxRef.current.spawnWarmEmbers(546, 264, 10);
        if (marshmallowState === 'idle') {
          setMarshmallowState('roasting');
          interactionVfxRef.current.spawnFeedbackPill(546, 242, '🍡 滋滋烤制中…再点翻面！', '#fdba74');
        } else if (marshmallowState === 'roasting') {
          soundEngine.playSecretUnlock();
          setMarshmallowState('golden');
          const reward = claimDailyActivityReward('campfire_marshmallow', 5, 2);
          setHoneyCoins(reward.coinsTotal);
          interactionVfxRef.current.spawnSparkBurst(
            546,
            252,
            '#fde047',
            12,
            reward.granted ? `🍡 金黄棉花糖！+${reward.coinsEarned}🍯` : '🍡 金黄拉丝好香甜！'
          );
          setDialogue({
            speaker: reward.granted
              ? `✨ 完美金黄烤棉花糖！+${reward.coinsEarned} 🍯`
              : '✨ 完美金黄烤棉花糖！',
            emoji: '🍡',
            text: reward.granted
              ? `外焦里嫩、拉丝香甜！和小宠物一人一半分享完啦，获得今日露营赏金（第 ${reward.usedToday}/${reward.dailyLimit} 次）+${reward.coinsEarned} 🍯！`
              : `外焦里嫩、拉丝香甜！和小宠物一人一半分享完啦～（今日前 ${reward.dailyLimit} 次露营赏金已领完，随时可以继续免费烤棉花糖！）`,
          });
        } else {
          setMarshmallowState('idle');
          interactionVfxRef.current.spawnFeedbackPill(546, 242, '🔥 烤盘收好啦，继续暖暖手～', '#fdba74');
        }
      },
      34
    );
  };

  // ---- ZONE 4: STATION (森林车站) PHYSICAL INTERACTIONS ----
  const handleRingStationBell = () => {
    setDialogue(null);
    walkThenTrigger(
      318,
      258,
      () => {
        startPhysicalAction({
          kind: 'bell_ring',
          x: 318,
          y: 258,
          facing: 'right',
          startedAt: performance.now(),
          durationMs: 850,
          label: '🔔 敲响车站黄铜铃',
          propId: 'bell',
        });
        interactionVfxRef.current.spawnBellWave(318, 206, '🔔 叮当——信号传向森林！');
        handleSummonTrain();
      },
      28
    );
  };

  const handleSitStationBench = () => {
    setDialogue(null);
    walkThenTrigger(188, 272, () => {
      soundEngine.playClick();
      startPhysicalAction(
        {
          kind: 'sit',
          x: 188,
          y: 269,
          facing: 'right',
          startedAt: performance.now(),
          label: '🪑 月台候车听风中',
          propId: 'stationBench',
          secondaryLabel: '🔔 摇铃招车',
        },
        handleRingStationBell
      );
      interactionVfxRef.current.spawnFeedbackPill(188, 238, '🚉 悠闲等车听林间清风～', '#bae6fd');
    });
  };

  const handleVisitStationAgent = () => {
    setDialogue(null);
    walkThenTrigger(
      232,
      258,
      () => {
        soundEngine.playSecretUnlock();
        startPhysicalAction({
          kind: 'pet_cuddle',
          x: 232,
          y: 258,
          facing: 'right',
          startedAt: performance.now(),
          durationMs: 800,
          label: '🦉 与售票员阿彻打招呼',
          propId: 'stationAgent',
        });
        interactionVfxRef.current.spawnSparkBurst(232, 198, '#fde047', 12, '🎫 阿彻咔嚓盖好车票章！');
        setTrainSkin(getEquippedTrainSkin());
        setStationBoardOpen(true);
      },
      30
    );
  };

  const handleUseVendingMachine = () => {
    setDialogue(null);
    walkThenTrigger(
      417,
      264,
      () => {
        soundEngine.playSecretUnlock();
        const drinks: Array<{ name: string; color: string }> = [
          { name: '🍓 冰镇草莓牛奶', color: '#fbcfe8' },
          { name: '🍵 像素宇治抹茶', color: '#bbf7d0' },
          { name: '🍋 气泡柠檬苏打', color: '#fef08a' },
          { name: '☕ 热焦糖拿铁', color: '#fed7aa' },
        ];
        const picked = drinks[Math.floor(Math.random() * drinks.length)];
        interactionVfxRef.current.spawnSparkBurst(417, 232, '#38bdf8', 12, `🥤 掉落 ${picked.name}！`);
        startPhysicalAction({
          kind: 'sip_tea',
          x: 417,
          y: 266,
          facing: 'left',
          startedAt: performance.now(),
          label: `🥤 畅饮 ${picked.name}`,
          cupColor: picked.color,
        });
      },
      28
    );
  };

  // ---- ZONE 6: NIGHT MARKET (福瑞夜市) PHYSICAL INTERACTIONS ----
  const handleTossFountainCoin = () => {
    setDialogue(null);
    const standX = avatarRef.current.x <= 378 ? 332 : 424;
    const standY = 298;
    walkThenTrigger(
      standX,
      standY,
      () => {
        const faceDir: 'left' | 'right' = standX <= 378 ? 'right' : 'left';
        soundEngine.playSecretUnlock();
        startPhysicalAction({
          kind: 'coin_toss',
          x: standX,
          y: standY,
          facing: faceDir,
          startedAt: performance.now(),
          durationMs: 1100,
          label: '🪙 向星愿喷泉投币许愿',
          propId: 'fountain',
        });
        interactionVfxRef.current.spawnCoinToss(standX, standY, 378, 289);
        window.setTimeout(() => {
          soundEngine.playHeal();
          interactionVfxRef.current.spawnFeedbackPill(378, 242, '🪙 许愿币入池！好运+1✨', '#7dd3fc');
        }, 720);
      },
      30
    );
  };

  const handleSipMarketBoba = () => {
    setDialogue(null);
    walkThenTrigger(
      135,
      248,
      () => {
        soundEngine.playHeal();
        const clueRes = discoverTreasureClue('market_riddle');
        startPhysicalAction(
          {
            kind: 'sip_tea',
            x: 135,
            y: 246,
            facing: 'right',
            startedAt: performance.now(),
            label: '🧋 逛夜市嗦珍珠奶茶中',
            propId: 'marketStall',
            cupColor: '#fde68a',
            secondaryLabel: onOpenKitchen ? '🍳 借灶台烹饪' : '🍜 再来一碗',
          },
          () => {
            if (onOpenKitchen) {
              soundEngine.playClick();
              onOpenKitchen();
            } else {
              soundEngine.playHeal();
              interactionVfxRef.current.spawnHeartBurst(135, 224, 6, '🍜 热气腾腾猪骨拉面加满！');
            }
          }
        );
        interactionVfxRef.current.spawnHeartBurst(135, 224, 6, '🧋 夜市黑糖波霸好香甜！');
        if (clueRes.newlyFound) {
          setDialogue({
            speaker: '🏮 狐狸拉面铺 · 发现星穹线索③！',
            emoji: '🦊',
            text: `狐狸老板递给你一杯热腾腾的黑糖波霸奶茶，还在杯套上写着秘密：「${clueRes.clue?.clueText}」（已自动记入✨藏宝图！）`,
          });
        }
      },
      30
    );
  };

  const handleMarketGacha = () => {
    setDialogue(null);
    walkThenTrigger(
      314,
      248,
      () => {
        soundEngine.playSecretUnlock();
        interactionVfxRef.current.spawnSparkBurst(314, 204, '#fde047', 14, '🎰 扭蛋机叮当转起来！');
        setGachaModalOpen(true);
      },
      36
    );
  };

  const handleMarketLanternDance = () => {
    setDialogue(null);
    walkThenTrigger(
      268,
      304,
      () => {
        soundEngine.playHeal();
        startPhysicalAction(
          {
            kind: 'dance_groove',
            x: 268,
            y: 304,
            facing: 'right',
            startedAt: performance.now(),
            label: '🏮 夜市灯笼欢快起舞',
            propId: 'marketDance',
            secondaryLabel: '🎆 放烟花助兴',
          },
          () => {
            soundEngine.playSecretUnlock();
            launchFireworkShow(6, !bgmStatus.muted);
            interactionVfxRef.current.spawnSparkBurst(268, 274, '#fde047', 12, '🎆 夜市烟花秀绽放！');
          }
        );
        interactionVfxRef.current.spawnSparkBurst(268, 276, '#f472b6', 12, '🎵 霓虹灯笼舞步开跳！');
      },
      28
    );
  };

  const handleBoardDockedTrain = () => {
    clearActiveAction(true);
    const cleared = isRailwayUnlocked();
    const curSkin = getEquippedTrainSkin();
    setTrainSkin(curSkin);
    if (!cleared && skyMode === 'night') {
      soundEngine.playDoorOpen();
      onChangeZone('train');
      return;
    }
    // Always open the Forest Station multi-destination departure board so players can pick ANY rail destination!
    soundEngine.playClick();
    setStationBoardOpen(true);
  };

  const handleSummonTrain = () => {
    soundEngine.playDoorOpen();
    const clueRes = discoverTreasureClue('station_timetable');
    const cleared = isRailwayUnlocked();
    const curSkin = getEquippedTrainSkin();
    setTrainSkin(curSkin);

    // If a train is already docked at the platform, ringing the bell dispatches it smoothly!
    if (trainPhase === 'docked') {
      setTrainPhase('departing');
      setDialogue({
        speaker: '🔔 森林车站 · 列车鸣笛离站',
        emoji: '🚂',
        text: '呜——哐当哐当～ 停靠在站台的列车缓缓驶离车站啦！随时可以再次摇铃召唤下一班进站停靠～',
      });
      return;
    }
    if (trainPhase === 'arriving') {
      return;
    }

    // Summon train from the left and brake smoothly to dock at platform!
    setTrainProgress(-122);
    setTrainPhase('arriving');

    if (!cleared && skyMode === 'night') {
      setDialogue({
        speaker: '🕯️ 午夜森林车站 · K404 次列车进站停靠！',
        emoji: '🚂',
        text: clueRes.newlyFound
          ? `幽雾翻涌，蓝黑涂装的 K404 午夜列车正减速停靠站台！旧时刻表背面飘落星穹线索②：「${clueRes.clue?.clueText}」——列车停稳后直接点击车厢即可登车挑战规则怪谈支线！`
          : '铛——铛——夜雾中，诡异的「K404 次午夜列车」正缓缓减速停靠在站台右侧！车门亮灯后直接点击停靠的列车即可登车挑战（通关解锁超炫酷 404 星穹专列与豪华观景车厢！）。',
      });
      return;
    }
    if (cleared && curSkin === 'k404_express') {
      setDialogue({
        speaker: '⚡ 森林车站 · K404 星穹幻影专列进站停靠！',
        emoji: '✨',
        text: '紫金流光划破森林铁道！【K404 星穹幻影专列】正平稳减速停靠在站台右侧——停稳后点击车厢即可自由选择目的地（海滨镇 / 极光雪松镇 / 赤枫古镇 / 珊瑚珍珠岛）或进入豪华观景车厢！',
      });
      return;
    }
    setDialogue({
      speaker: clueRes.newlyFound ? '东东森林车站 · 发现星穹线索②！' : '东东森林车站 · 联邦快线进站停靠',
      emoji: '🚂',
      text: clueRes.newlyFound
        ? `叮咚叮咚～ 复古观光专列正减速停靠站台！旧时刻表背面飘落星穹纸条：「${clueRes.clue?.clueText}」（已记入✨藏宝图！）列车停稳后点击车厢即可选择前往海滨镇、极光雪松镇、赤枫古镇或珊瑚珍珠岛！`
        : !cleared
          ? '叮咚叮咚～ 联邦观光专列正减速停靠站台右侧！停稳打开车门后，点击停靠的列车或售票窗即可自由选择目的地（海滨镇 / 雪松镇 / 赤枫古镇 / 珊瑚岛）；把时间调成【星夜】再摇铃还能召来 K404 午夜列车！'
          : '叮咚叮咚～ 联邦观光专列正平稳停靠站台右侧！点击车厢即可自由选择前往任意开放小镇；点击站牌还能随时切换成炫酷【⚡ K404 星穹专列】！',
    });
  };

  const handleToggleStationSignboard = () => {
    const cleared = isRailwayUnlocked();
    if (cleared) {
      const next: TrainSkinId = getEquippedTrainSkin() === 'k404_express' ? 'normal' : 'k404_express';
      setEquippedTrainSkin(next);
      setTrainSkin(next);
      soundEngine.playSecretUnlock();
      interactionVfxRef.current.spawnSparkBurst(279, 192, '#fde047', 10, next === 'k404_express' ? '⚡ 切换404专列！' : '🚂 切换观光列车！');
      setDialogue({
        speaker: '🪧 森林车站站牌 · 列车已切换',
        emoji: next === 'k404_express' ? '⚡' : '🚂',
        text:
          next === 'k404_express'
            ? '已切换为【⚡ 超炫酷 K404 星穹幻影专列】！现在摇铃进站、前往潮汐海滨镇以及乘车窗景全部升级为星金紫霓虹炫酷涂装！'
            : '已切换为【🚂 经典复古田园观光列车】！点击站牌随时可再换回炫酷 K404 星穹专列～',
      });
    } else {
      soundEngine.playClick();
      setDialogue({
        speaker: '🪧 森林车站站牌 · 时刻表',
        emoji: skyMode === 'night' ? '🕯️' : '📋',
        text:
          skyMode === 'night'
            ? '站牌在夜色下渗出微弱暗红字迹：「00:00 · K404 次午夜列车（此刻摇铃即可召唤）」。通关 K404 诡异支线后，即可点击此站牌自由切换炫酷 404 专列皮肤！'
            : '当前班次：【🚂 普通观海列车（直达潮汐灯塔海滨镇）】。提示：把时间调到【星夜】并摇铃，将会召唤神秘的 K404 午夜列车支线；通关后可在此站牌自由切车！',
      });
    }
  };

  // Stardew-style contextual E-key quick interaction across all 6 outdoor zones
  quickInteractRef.current = () => {
    setEmotePickerOpen(false);
    if (zone === 'yard') {
      handleEnterCabin();
    } else if (zone === 'pond') {
      handleCastFishing();
    } else if (zone === 'farm') {
      const ripeIdx = crops.findIndex((stage) => stage === 2);
      const targetIdx = ripeIdx !== -1 ? ripeIdx : crops.findIndex((stage) => stage < 2);
      if (targetIdx !== -1) {
        handleCropClick(targetIdx);
      }
    } else if (zone === 'station') {
      handleRingStationBell();
    } else if (zone === 'hotspring') {
      handleToggleSoak();
    } else if (zone === 'market') {
      handleTossFountainCoin();
    }
  };

  const weatherName = skyMode === 'day' ? '晴朗午后' : skyMode === 'sunset' ? '温柔黄昏' : '星空雨夜';
  const curIdx = OUTDOOR_ORDER.indexOf(zone);
  const leftZone = curIdx > 0 ? OUTDOOR_ORDER[curIdx - 1] : null;
  const rightZone = curIdx < OUTDOOR_ORDER.length - 1 ? OUTDOOR_ORDER[curIdx + 1] : null;

  const showAchBadge = unclaimedAchievements > 0 && !menuBadgeDismissed;
  const showFortuneBadge = dailyFortuneReady && !menuBadgeDismissed;
  const hasMobileBadge = showAchBadge || showFortuneBadge;

  const measureCompactOutdoorTagWidth = (text: string, fontSize = 5.0): number => {
    let units = 0;
    for (const ch of text) {
      units += /[\u0020-\u007e]/.test(ch) ? fontSize * 0.58 : fontSize * 1.05;
    }
    return Math.max(34, Math.ceil(units + 9));
  };

  const renderOutdoorTag = (opts: {
    id: string;
    cx: number;
    y: number;
    text: string;
    fill?: string;
    stroke?: string;
    textColor?: string;
    onClick?: () => void;
    pointer?: boolean;
  }) => {
    // Hide the floating bench/chair label while the character is physically seated on that prop (never cover the character's face!)
    if (
      activeAction?.propId === opts.id &&
      (activeAction.kind === 'sit' || activeAction.kind === 'sip_tea')
    ) {
      return null;
    }
    const isHovered = hovered === opts.id;
    if (!showAllTags && !isHovered) return null;
    const fs = isHovered ? 5.3 : 4.9;
    const boxH = isHovered ? 11.5 : 10.5;
    const boxW = measureCompactOutdoorTagWidth(opts.text, fs);
    const clampedX = Math.max(boxW / 2 + 8, Math.min(632 - boxW / 2, opts.cx));
    const fill = opts.fill ?? '#fef3c7';
    const stroke = opts.stroke ?? '#78350f';
    const textColor = opts.textColor ?? '#451a03';
    return (
      <g
        key={`otag-${opts.id}`}
        className={opts.onClick ? 'cursor-pointer' : undefined}
        pointerEvents={opts.onClick ? undefined : 'none'}
        onMouseEnter={opts.onClick ? () => setHovered(opts.id) : undefined}
        onMouseLeave={opts.onClick ? () => setHovered(null) : undefined}
        onClick={
          opts.onClick
            ? (e) => {
                e.stopPropagation();
                opts.onClick!();
              }
            : undefined
        }
      >
        <rect
          x={clampedX - boxW / 2 + 0.8}
          y={opts.y + 1}
          width={boxW}
          height={boxH}
          rx="2.6"
          fill="#1a0d04"
          opacity="0.45"
        />
        <rect
          x={clampedX - boxW / 2}
          y={opts.y}
          width={boxW}
          height={boxH}
          rx="2.6"
          fill={fill}
          fillOpacity={isHovered ? '0.96' : '0.88'}
          stroke={stroke}
          strokeWidth={isHovered ? '0.95' : '0.65'}
        />
        {opts.pointer !== false && (
          <polygon
            points={`${clampedX - 2.2},${opts.y + boxH} ${clampedX + 2.2},${opts.y + boxH} ${clampedX},${opts.y + boxH + 2.5}`}
            fill={stroke}
          />
        )}
        <text
          x={clampedX}
          y={opts.y + boxH * 0.69}
          textAnchor="middle"
          fontSize={fs}
          fontWeight="800"
          fill={textColor}
          style={{ userSelect: 'none' }}
        >
          {opts.text}
        </text>
      </g>
    );
  };

  return (
    <div className={`game-no-select relative h-full w-full overflow-hidden bg-[#1a1410] ${entering ? 'anim-cabin-enter' : ''}`}>
      {/* Shared 16:9 stage: touch-pannable panorama on portrait phones, full zero-crop 16:9 contain on tablets/desktop/landscape (0px hitbox drift!) */}
      <div
        ref={stageScrollRef}
        className="no-scrollbar touch-pan-x-smooth relative flex h-full w-full items-center overflow-x-auto overflow-y-hidden md:justify-center md:overflow-hidden [@media(orientation:landscape)]:justify-center [@media(orientation:landscape)]:overflow-hidden"
      >
        <div className="relative aspect-video h-full shrink-0 md:h-auto md:w-[min(100vw,calc(100dvh*16/9))] md:border-y md:border-[#593318]/75 md:shadow-[0_0_32px_rgba(0,0,0,0.65)] [@media(orientation:landscape)]:h-auto [@media(orientation:landscape)]:w-[min(100vw,calc(100dvh*16/9))]">
        <canvas
          ref={canvasRef}
          data-webgl2-scene={zone === 'pond' || zone === 'hotspring' ? 'coastal_water' : 'vivid_outdoor'}
          width={HIRES_W}
          height={HIRES_H}
          className="pixel-art block h-full w-full"
          style={{ imageRendering: 'pixelated' }}
        />

        {/* Crisp interactive hitboxes & floating compact arcade-scale labels */}
        <svg viewBox="0 0 640 360" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
          {/* Open-sky click target: launches an interactive pixel firework right where you click! */}
          <rect
            x="0"
            y="0"
            width="640"
            height="200"
            fill="transparent"
            onClick={handleSkyClick}
            className="cursor-crosshair"
          />

          {/* Ground walk & NPC interaction click target */}
          <rect
            x="0"
            y="200"
            width="640"
            height="160"
            fill="transparent"
            onClick={handleGroundClick}
            onMouseMove={handleGroundMove}
            onMouseLeave={() => {
              hoveredNpcIdRef.current = null;
            }}
            className="cursor-pointer"
          />

          {/* Sun/Moon weather click */}
          <rect
            x="496"
            y="18"
            width="52"
            height="48"
            fill="transparent"
            className="cursor-pointer"
            onClick={() => {
              soundEngine.playClick();
              onCycleSky();
            }}
          />

          {/* YARD HITBOXES (1:1 synced with hiResOutdoorProps.ts 1280x720 ÷ 2) */}
          {zone === 'yard' && (
            <>
              {/* Timber Cabin + Oak Front Door (drawn x=428..852, y=160..496 -> 214..426, 80..248) */}
              <rect
                x="214"
                y="80"
                width="212"
                height="168"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('cabin')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleEnterCabin}
              />
              {renderOutdoorTag({
                id: 'cabin',
                cx: 320,
                y: 66,
                text: '▶ 推门进屋',
                onClick: handleEnterCabin,
              })}
              {/* Curved-Hood Red Pixel Mailbox (drawn x=776..824, y=462..544 -> 388..412, 231..272) */}
              <rect
                x="386"
                y="228"
                width="28"
                height="46"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('dailyQuests')}
                onMouseLeave={() => setHovered(null)}
                onClick={() => handleTapMailbox(false)}
              />
              {renderOutdoorTag({
                id: 'dailyQuests',
                cx: 400,
                y: 214,
                text: onOpenDailyQuests ? '📮 邮筒·悬赏' : '📮 门前邮筒',
                stroke: '#7c2d12',
                onClick: () => handleTapMailbox(Boolean(onOpenDailyQuests)),
              })}
              {/* Sculpted Sakura / Apple Tree (drawn cx=1088, groundY=464 -> cx=544, groundY=232) */}
              <rect
                x="496"
                y="138"
                width="96"
                height="96"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('sakuraTree')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleShakeYardTree}
              />
              {renderOutdoorTag({
                id: 'sakuraTree',
                cx: 544,
                y: 126,
                text: '🌸 摇树赏花',
                fill: '#fce7f3',
                stroke: '#9d174d',
                textColor: '#831843',
                onClick: handleShakeYardTree,
              })}
              {/* Koi-Density Cherry Wood Bench beneath Sakura Tree (drawn cx=528, groundY=266) */}
              <rect
                x="500"
                y="244"
                width="56"
                height="28"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('yardBench')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleSitYardBench}
              />
              {renderOutdoorTag({
                id: 'yardBench',
                cx: 528,
                y: 234,
                text: '🪑 樱花长椅',
                fill: '#fef3c7',
                stroke: '#78350f',
                textColor: '#451a03',
                onClick: handleSitYardBench,
              })}
            </>
          )}

          {/* FARM HITBOXES */}
          {zone === 'farm' && (
            <>
              {crops.map((_, idx) => {
                const col = idx % 3;
                const row = Math.floor(idx / 3);
                return (
                  <rect
                    key={idx}
                    x={212 + col * 78}
                    y={210 + row * 30}
                    width="62"
                    height="24"
                    fill="transparent"
                    className="cursor-pointer"
                    onClick={() => handleCropClick(idx)}
                  />
                );
              })}
              {renderOutdoorTag({
                id: 'farmStatus',
                cx: 322,
                y: 184,
                text: farmState.autoManaged
                  ? `🤖 托管中·${getFarmGrowthSummary(farmState).shortLabel} +${farmState.autoEarnedCoins}🍯`
                  : `🌾 ${getFarmGrowthSummary(farmState).shortLabel}·点击浇水`,
                fill: farmState.autoManaged ? '#dcfce7' : '#fef3c7',
                stroke: farmState.autoManaged ? '#14532d' : '#78350f',
                textColor: farmState.autoManaged ? '#14532d' : '#451a03',
                pointer: false,
              })}
              {/* Red Barn Enterable Doorway (drawn x=44..178, y=148..246 -> door around cx=111, y=216) */}
              <rect
                x="66"
                y="156"
                width="92"
                height="84"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('barnDoor')}
                onMouseLeave={() => setHovered(null)}
                onClick={() => {
                  walkThenTrigger(
                    112,
                    254,
                    () => {
                      soundEngine.playDoorOpen();
                      onChangeZone('barn');
                    },
                    34
                  );
                }}
              />
              {renderOutdoorTag({
                id: 'barnDoor',
                cx: 112,
                y: 146,
                text: '🐄 推门进红谷仓',
                fill: '#fee2e2',
                stroke: '#991b1b',
                textColor: '#7f1d1d',
                onClick: () => {
                  walkThenTrigger(
                    112,
                    254,
                    () => {
                      soundEngine.playDoorOpen();
                      onChangeZone('barn');
                    },
                    34
                  );
                },
              })}
              {/* Windmill Tower Enterable Doorway (drawn x=478..542, y=126..246 -> door around cx=510, y=216) */}
              <rect
                x="478"
                y="162"
                width="64"
                height="84"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('windmillDoor')}
                onMouseLeave={() => setHovered(null)}
                onClick={() => {
                  walkThenTrigger(
                    510,
                    254,
                    () => {
                      soundEngine.playDoorOpen();
                      onChangeZone('windmill');
                    },
                    34
                  );
                }}
              />
              {renderOutdoorTag({
                id: 'windmillDoor',
                cx: 510,
                y: 146,
                text: '⚙️ 进入风车塔',
                fill: '#fef3c7',
                stroke: '#92400e',
                textColor: '#78350f',
                onClick: () => {
                  walkThenTrigger(
                    510,
                    254,
                    () => {
                      soundEngine.playDoorOpen();
                      onChangeZone('windmill');
                    },
                    34
                  );
                },
              })}
              {/* Koi-Density Farm Bench beside Barn (drawn cx=128, groundY=268) */}
              <rect
                x="100"
                y="246"
                width="56"
                height="28"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('farmBench')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleSitFarmBench}
              />
              {renderOutdoorTag({
                id: 'farmBench',
                cx: 128,
                y: 236,
                text: '🪑 观风车长椅',
                onClick: handleSitFarmBench,
              })}
              {/* Animated Pixel Hen & Chick (drawn x=452..480, y=253..274) */}
              <rect
                x="450"
                y="250"
                width="36"
                height="28"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('farmChicken')}
                onMouseLeave={() => setHovered(null)}
                onClick={handlePetFarmChicken}
              />
              {renderOutdoorTag({
                id: 'farmChicken',
                cx: 468,
                y: 238,
                text: '🐔 逗小鸡',
                onClick: handlePetFarmChicken,
              })}
            </>
          )}

          {/* POND HITBOXES (1:1 synced with hiResOutdoorProps.ts) */}
          {zone === 'pond' && (
            <>
              {onOpenAquarium && (
                <rect
                  x="104"
                  y="196"
                  width="176"
                  height="94"
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHovered('aquarium')}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => {
                    soundEngine.playClick();
                    onOpenAquarium();
                  }}
                />
              )}
              {/* Dock Bench / Sitting Spot dangling legs over koi water (drawn cx=414, groundY=268) */}
              <rect
                x="386"
                y="244"
                width="54"
                height="30"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('pondBench')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleSitPondDock}
              />
              {/* Fishing Pier Tackle & Casting Zone (keeps 🎣 开始垂钓 100% accessible!) */}
              <rect
                x="442"
                y="190"
                width="58"
                height="84"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('pondFish')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleCastFishing}
              />
              <rect
                x="340"
                y="190"
                width="102"
                height="52"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('pondFish')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleCastFishing}
              />
              {renderOutdoorTag({
                id: 'pondBench',
                cx: 404,
                y: 230,
                text: '🪑 栈台小坐·打水漂',
                fill: '#e0f2fe',
                stroke: '#0369a1',
                textColor: '#0c4a6e',
                onClick: handleSitPondDock,
              })}
              {renderOutdoorTag({
                id: 'pondFish',
                cx: 468,
                y: 176,
                text: '🎣 开始垂钓',
                onClick: handleCastFishing,
              })}
              {onOpenAquarium &&
                renderOutdoorTag({
                  id: 'aquarium',
                  cx: 192,
                  y: 184,
                  text: '🐠 像素水族馆',
                  fill: '#cffafe',
                  stroke: '#0e7490',
                  textColor: '#164e63',
                  onClick: () => {
                    soundEngine.playClick();
                    onOpenAquarium();
                  },
                })}
            </>
          )}

          {/* STATION HITBOXES */}
          {zone === 'station' && (
            <>
              {/* Ticket Window & Koi-Density Owl Ticket Agent 阿彻 */}
              <rect
                x="204"
                y="168"
                width="56"
                height="44"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('stationAgent')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleVisitStationAgent}
              />
              {renderOutdoorTag({
                id: 'stationAgent',
                cx: 232,
                y: 162,
                text: isRailwayUnlocked()
                  ? '🦉 站长阿彻 · 专列售票'
                  : skyMode === 'night'
                    ? '🦉 诡异售票员 (K404)'
                    : '🦉 售票员阿彻',
                onClick: handleVisitStationAgent,
              })}

              {/* Station Signboard: Switch Train Skin (Normal <-> Ultra-Cool K404 Express) */}
              <rect
                x="264"
                y="172"
                width="30"
                height="36"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('stationSignboard')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleToggleStationSignboard}
              />
              {renderOutdoorTag({
                id: 'stationSignboard',
                cx: 279,
                y: 214,
                text: isRailwayUnlocked()
                  ? trainSkin === 'k404_express'
                    ? '🪧 站牌: ⚡404专列'
                    : '🪧 站牌: 🚂普通列车'
                  : '🪧 站牌时刻表',
                onClick: handleToggleStationSignboard,
              })}

              {/* Brass Station Bell: Physical paw swing + golden acoustic rings + Summons/Dispatches Train */}
              <rect
                x="300"
                y="186"
                width="36"
                height="40"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('stationBell')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleRingStationBell}
              />
              {renderOutdoorTag({
                id: 'stationBell',
                cx: 318,
                y: 170,
                text:
                  trainPhase === 'docked'
                    ? '🔔 摇铃发车离站'
                    : trainPhase === 'arriving'
                      ? '🚂 列车进站中…'
                      : !isRailwayUnlocked() && skyMode === 'night'
                        ? '🔔 摇铃招 K404'
                        : '🔔 摇铃召唤列车',
                onClick: handleRingStationBell,
              })}

              {/* Koi-Density Station Platform Waiting Bench (drawn cx=188, groundY=272) */}
              <rect
                x="160"
                y="250"
                width="56"
                height="28"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('stationBench')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleSitStationBench}
              />
              {renderOutdoorTag({
                id: 'stationBench',
                cx: 188,
                y: 239,
                text: '🪑 候车长椅',
                onClick: handleSitStationBench,
              })}

              {/* Docked Train Click-to-Board Hitbox & Always-Visible Boarding Beacon! */}
              {trainPhase === 'docked' && (
                <>
                  <rect
                    x="448"
                    y="166"
                    width="174"
                    height="72"
                    rx="6"
                    fill="transparent"
                    stroke={hovered === 'dockedTrain' ? '#fde047' : 'transparent'}
                    strokeWidth="1.6"
                    strokeDasharray="4 3"
                    className="cursor-pointer"
                    onMouseEnter={() => setHovered('dockedTrain')}
                    onMouseLeave={() => setHovered(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleBoardDockedTrain();
                    }}
                  />
                  {(() => {
                    const cleared = isRailwayUnlocked();
                    const isEerie = !cleared && skyMode === 'night';
                    const isK404Exp = cleared && trainSkin === 'k404_express';
                    const label = isEerie
                      ? '🕯️ 点击登车 · 进入K404'
                      : isK404Exp
                        ? '⚡ 点击登车 · K404专列'
                        : '🚂 点击登车 · 去海滨镇';
                    const fs = hovered === 'dockedTrain' ? 5.6 : 5.2;
                    const boxH = 12.5;
                    const boxW = measureCompactOutdoorTagWidth(label, fs);
                    const cx = Math.min(632 - boxW / 2, 532);
                    const ty = 152;
                    const fillCol = isEerie ? '#2e1065' : isK404Exp ? '#1e1b4b' : '#ecfdf5';
                    const strokeCol = isEerie ? '#f43f5e' : isK404Exp ? '#facc15' : '#059669';
                    const textCol = isEerie ? '#fecdd3' : isK404Exp ? '#fef08a' : '#065f46';
                    return (
                      <g
                        className="anim-bob cursor-pointer"
                        onMouseEnter={() => setHovered('dockedTrain')}
                        onMouseLeave={() => setHovered(null)}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleBoardDockedTrain();
                        }}
                      >
                        <rect
                          x={cx - boxW / 2 + 0.8}
                          y={ty + 1.1}
                          width={boxW}
                          height={boxH}
                          rx="3"
                          fill="#09090b"
                          opacity="0.5"
                        />
                        <rect
                          x={cx - boxW / 2}
                          y={ty}
                          width={boxW}
                          height={boxH}
                          rx="3"
                          fill={fillCol}
                          stroke={strokeCol}
                          strokeWidth="1.05"
                        />
                        <polygon
                          points={`${cx - 2.4},${ty + boxH} ${cx + 2.4},${ty + boxH} ${cx},${ty + boxH + 2.8}`}
                          fill={strokeCol}
                        />
                        <text
                          x={cx}
                          y={ty + boxH * 0.7}
                          textAnchor="middle"
                          fontSize={fs}
                          fontWeight="900"
                          fill={textCol}
                          style={{ userSelect: 'none' }}
                        >
                          {label}
                        </text>
                      </g>
                    );
                  })()}
                </>
              )}
              <rect
                x="390"
                y="180"
                width="54"
                height="70"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('vending')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleUseVendingMachine}
              />
              {renderOutdoorTag({
                id: 'vending',
                cx: 417,
                y: 170,
                text: '🥤 冰饮贩卖机',
                onClick: handleUseVendingMachine,
              })}
            </>
          )}

          {/* HOTSPRING HITBOXES */}
          {zone === 'hotspring' && (
            <>
              <rect
                x="92"
                y="186"
                width="256"
                height="108"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('onsen')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleToggleSoak}
              />
              {renderOutdoorTag({
                id: 'onsen',
                cx: 220,
                y: 172,
                text: soaking ? '🧖 上岸擦干' : '♨️ 樱花泡汤(+12🍯)',
                onClick: handleToggleSoak,
              })}
              {/* Koi-Density Hinoki Onsen Rest Bench (drawn cx=444, groundY=266) */}
              <rect
                x="416"
                y="244"
                width="56"
                height="28"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('springBench')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleSitSpringBench}
              />
              {renderOutdoorTag({
                id: 'springBench',
                cx: 444,
                y: 234,
                text: '🥛 休憩喝牛奶',
                fill: '#fff7ed',
                stroke: '#9a3412',
                textColor: '#7c2d12',
                onClick: handleSitSpringBench,
              })}
              <rect
                x="418"
                y="142"
                width="102"
                height="86"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('stargaze')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleStargaze}
              />
              {renderOutdoorTag({
                id: 'stargaze',
                cx: 469,
                y: 128,
                text: '🔭 山顶观星',
                onClick: handleStargaze,
              })}
              <rect
                x="500"
                y="236"
                width="94"
                height="62"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('marshmallow')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleRoastMarshmallow}
              />
              {renderOutdoorTag({
                id: 'marshmallow',
                cx: 547,
                y: 222,
                text: '🔥 暖手烤棉花糖',
                onClick: handleRoastMarshmallow,
              })}
            </>
          )}

          {/* NIGHT MARKET HITBOXES */}
          {zone === 'market' && (
            <>
              <rect
                x="44"
                y="122"
                width="170"
                height="124"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('marketKitchen')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleSipMarketBoba}
              />
              {renderOutdoorTag({
                id: 'marketKitchen',
                cx: 130,
                y: 106,
                text: '🧋 嗦奶茶·厨房',
                onClick: handleSipMarketBoba,
              })}
              <rect
                x="242"
                y="112"
                width="144"
                height="126"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('marketGacha')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleMarketGacha}
              />
              {renderOutdoorTag({
                id: 'marketGacha',
                cx: 314,
                y: 96,
                text: '🎰 扭蛋屋(15🍯)',
                fill: '#fef08a',
                onClick: handleMarketGacha,
              })}
              {/* Left Arcade Cabinet -> Dungeon */}
              <rect
                x="416"
                y="118"
                width="84"
                height="120"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('marketDungeon')}
                onMouseLeave={() => setHovered(null)}
                onClick={() => {
                  clearActiveAction(true);
                  soundEngine.playDoorOpen();
                  onChangeZone('dungeon');
                }}
              />
              {renderOutdoorTag({
                id: 'marketDungeon',
                cx: 456,
                y: 102,
                text: '🐾 地牢街机',
                fill: '#e0f2fe',
                stroke: '#1e3a8a',
                textColor: '#1e3a8a',
                onClick: () => {
                  clearActiveAction(true);
                  soundEngine.playDoorOpen();
                  onChangeZone('dungeon');
                },
              })}
              {/* Right Arcade Cabinet -> Lying Flat Dorm */}
              <rect
                x="500"
                y="118"
                width="84"
                height="120"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('marketDorm')}
                onMouseLeave={() => setHovered(null)}
                onClick={() => {
                  clearActiveAction(true);
                  soundEngine.playDoorOpen();
                  onChangeZone('dorm');
                }}
              />
              {renderOutdoorTag({
                id: 'marketDorm',
                cx: 544,
                y: 102,
                text: '🌙 猛鬼宿舍',
                fill: '#fae8ff',
                stroke: '#581c87',
                textColor: '#581c87',
                onClick: () => {
                  clearActiveAction(true);
                  soundEngine.playDoorOpen();
                  onChangeZone('dorm');
                },
              })}
              {/* Koi-Density Wishing Fountain (✨ 星愿喷泉, drawn cx=378, groundY=300) */}
              <rect
                x="342"
                y="250"
                width="72"
                height="56"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('marketFountain')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleTossFountainCoin}
              />
              {renderOutdoorTag({
                id: 'marketFountain',
                cx: 378,
                y: 240,
                text: '✨ 星愿喷泉·投币',
                fill: '#e0f2fe',
                stroke: '#0369a1',
                textColor: '#0c4a6e',
                onClick: handleTossFountainCoin,
              })}
              {/* Night Market Lantern Dance Plaza Spot (drawn cx=268, y=304) */}
              <rect
                x="244"
                y="286"
                width="48"
                height="28"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('marketDance')}
                onMouseLeave={() => setHovered(null)}
                onClick={handleMarketLanternDance}
              />
              {renderOutdoorTag({
                id: 'marketDance',
                cx: 268,
                y: 274,
                text: '🏮 灯笼舞步',
                fill: '#fce7f3',
                stroke: '#be185d',
                textColor: '#831843',
                onClick: handleMarketLanternDance,
              })}
              {/* Midnight 404 Zoo Grand Plaza Portal Archway on far-right of Night Market */}
              <rect
                x="578"
                y="222"
                width="60"
                height="86"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('marketZoo')}
                onMouseLeave={() => setHovered(null)}
                onClick={() => {
                  clearActiveAction(true);
                  soundEngine.playDoorOpen();
                  onChangeZone('zoo_plaza');
                }}
              />
              {renderOutdoorTag({
                id: 'marketZoo',
                cx: 604,
                y: 208,
                text: zooCleared ? '✨ 404星海动物园' : '🦁 404午夜动物园',
                fill: zooCleared ? '#fef3c7' : '#1e1b4b',
                stroke: zooCleared ? '#d97706' : '#38bdf8',
                textColor: zooCleared ? '#78350f' : '#e0f2fe',
                onClick: () => {
                  clearActiveAction(true);
                  soundEngine.playDoorOpen();
                  onChangeZone('zoo_plaza');
                },
              })}
              {/* Enterable Ramen & Boba Shop Interior Doorway on left side of Night Market */}
              <rect
                x="56"
                y="186"
                width="44"
                height="48"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHovered('marketRamenDoor')}
                onMouseLeave={() => setHovered(null)}
                onClick={() => {
                  clearActiveAction(true);
                  soundEngine.playDoorOpen();
                  onChangeZone('ramen_interior');
                }}
              />
              {renderOutdoorTag({
                id: 'marketRamenDoor',
                cx: 86,
                y: 236,
                text: '🍜 进拉面馆内',
                fill: '#ffedd5',
                stroke: '#9a3412',
                textColor: '#7c2d12',
                onClick: () => {
                  clearActiveAction(true);
                  soundEngine.playDoorOpen();
                  onChangeZone('ramen_interior');
                },
              })}
            </>
          )}

        </svg>

        {/* ========== STAGE-ANCHORED WOODEN ROAD SIGNPOSTS (Tablets, Landscape & Desktop: planted along roadside meadow well above bottom HUD bars!) ========== */}
        {!dialogue && leftZone && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onChangeZone(leftZone);
            }}
            title={`前往左侧区域：${ZONE_LABELS[leftZone]}`}
            className="group absolute bottom-[13%] left-[1.1%] z-10 hidden w-[11.5%] min-w-[78px] max-w-[132px] cursor-pointer border-0 bg-transparent p-0 transition-transform duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-y-0 md:block xl:bottom-[12%] [@media(orientation:landscape)]:block"
          >
            <svg
              viewBox="0 0 136 68"
              shapeRendering="crispEdges"
              className="block h-auto w-full drop-shadow-[0_3px_0_rgba(35,18,8,0.45)]"
            >
              {/* Planted wooden post & seasonal base tuft */}
              <rect x="64" y="34" width="12" height="30" fill="#2b160a" />
              <rect x="66" y="34" width="8" height="28" fill="#7c4a26" />
              <rect x="66" y="34" width="2" height="28" fill="#a4693b" />
              <rect x="72" y="34" width="2" height="28" fill="#593318" />
              <rect x="56" y="60" width="28" height="4" fill={season === 'winter' ? '#cbd5e1' : season === 'autumn' ? '#b45309' : season === 'spring' ? '#16a34a' : '#15803d'} />
              <rect x="58" y="58" width="6" height="4" fill={season === 'winter' ? '#f1f5f9' : season === 'autumn' ? '#d97706' : season === 'spring' ? '#4ade80' : '#22c55e'} />
              <rect x="74" y="58" width="8" height="4" fill={season === 'winter' ? '#e2e8f0' : season === 'autumn' ? '#ea580c' : season === 'spring' ? '#f9a8d4' : '#22c55e'} />
              <rect x="62" y="56" width="4" height="4" fill={season === 'winter' ? '#ffffff' : season === 'autumn' ? '#f59e0b' : season === 'spring' ? '#fbcfe8' : '#4ade80'} />
              <rect x="76" y="56" width="4" height="4" fill={season === 'winter' ? '#ffffff' : season === 'autumn' ? '#dc2626' : '#4ade80'} />
              {/* Pointed-left wooden arrow board */}
              <polygon points="18,4 132,4 132,36 18,36 4,20" fill="#2b160a" />
              <polygon points="20,6 130,6 130,34 20,34 8,20" fill="#9a5e2f" />
              <polygon points="20,6 130,6 130,9 20,9 11,18" fill="#cfa06b" />
              <polygon points="20,31 130,31 130,34 20,34 11,22" fill="#6b3e1d" />
              {season === 'winter' && (
                <>
                  <rect x="18" y="3" width="114" height="4" fill="#f8fafc" />
                  <rect x="24" y="7" width="22" height="2" fill="#e2e8f0" />
                  <rect x="82" y="7" width="32" height="2" fill="#e2e8f0" />
                </>
              )}
              {/* Warm parchment inset plaque */}
              <polygon points="22,10 126,10 126,30 22,30 13,20" fill="#fef3c7" />
              <rect x="22" y="10" width="104" height="2" fill="#ffffff" />
              {/* Tiny iron nail rivets */}
              <rect x="120" y="13" width="3" height="3" fill="#593318" />
              <rect x="120" y="24" width="3" height="3" fill="#593318" />
              <text
                x="73"
                y="24"
                textAnchor="middle"
                fontSize="13.5"
                fontWeight="bold"
                fill="#451a03"
                style={{ fontFamily: '"Microsoft YaHei", "PingFang SC", sans-serif' }}
              >
                ← {ZONE_SHORT_NAMES[leftZone]}
              </text>
            </svg>
          </button>
        )}
        {!dialogue && rightZone && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onChangeZone(rightZone);
            }}
            title={`前往右侧区域：${ZONE_LABELS[rightZone]}`}
            className="group absolute right-[1.1%] bottom-[13%] z-10 hidden w-[11.5%] min-w-[78px] max-w-[132px] cursor-pointer border-0 bg-transparent p-0 transition-transform duration-150 hover:translate-x-0.5 hover:-translate-y-0.5 active:translate-y-0 md:block xl:bottom-[12%] [@media(orientation:landscape)]:block"
          >
            <svg
              viewBox="0 0 136 68"
              shapeRendering="crispEdges"
              className="block h-auto w-full drop-shadow-[0_3px_0_rgba(35,18,8,0.45)]"
            >
              {/* Planted wooden post & seasonal base tuft */}
              <rect x="60" y="34" width="12" height="30" fill="#2b160a" />
              <rect x="62" y="34" width="8" height="28" fill="#7c4a26" />
              <rect x="62" y="34" width="2" height="28" fill="#a4693b" />
              <rect x="68" y="34" width="2" height="28" fill="#593318" />
              <rect x="52" y="60" width="28" height="4" fill={season === 'winter' ? '#cbd5e1' : season === 'autumn' ? '#b45309' : season === 'spring' ? '#16a34a' : '#15803d'} />
              <rect x="54" y="58" width="8" height="4" fill={season === 'winter' ? '#f1f5f9' : season === 'autumn' ? '#d97706' : season === 'spring' ? '#4ade80' : '#22c55e'} />
              <rect x="70" y="58" width="6" height="4" fill={season === 'winter' ? '#e2e8f0' : season === 'autumn' ? '#ea580c' : season === 'spring' ? '#f9a8d4' : '#22c55e'} />
              <rect x="56" y="56" width="4" height="4" fill={season === 'winter' ? '#ffffff' : season === 'autumn' ? '#f59e0b' : season === 'spring' ? '#fbcfe8' : '#4ade80'} />
              <rect x="70" y="56" width="4" height="4" fill={season === 'winter' ? '#ffffff' : season === 'autumn' ? '#dc2626' : '#4ade80'} />
              {/* Pointed-right wooden arrow board */}
              <polygon points="4,4 118,4 132,20 118,36 4,36" fill="#2b160a" />
              <polygon points="6,6 116,6 128,20 116,34 6,34" fill="#9a5e2f" />
              <polygon points="6,6 116,6 125,18 116,9 6,9" fill="#cfa06b" />
              <polygon points="6,31 116,31 125,22 116,34 6,34" fill="#6b3e1d" />
              {season === 'winter' && (
                <>
                  <rect x="4" y="3" width="114" height="4" fill="#f8fafc" />
                  <rect x="14" y="7" width="28" height="2" fill="#e2e8f0" />
                  <rect x="76" y="7" width="24" height="2" fill="#e2e8f0" />
                </>
              )}
              {/* Warm parchment inset plaque */}
              <polygon points="10,10 114,10 123,20 114,30 10,30" fill="#fef3c7" />
              <rect x="10" y="10" width="104" height="2" fill="#ffffff" />
              {/* Tiny iron nail rivets */}
              <rect x="13" y="13" width="3" height="3" fill="#593318" />
              <rect x="13" y="24" width="3" height="3" fill="#593318" />
              <text
                x="63"
                y="24"
                textAnchor="middle"
                fontSize="13.5"
                fontWeight="bold"
                fill="#451a03"
                style={{ fontFamily: '"Microsoft YaHei", "PingFang SC", sans-serif' }}
              >
                {ZONE_SHORT_NAMES[rightZone]} →
              </text>
            </svg>
          </button>
        )}
        </div>
      </div>

      {/* ========== PORTRAIT-PHONE-ONLY FIXED ROAD SIGNPOSTS (Full-height panoramic scroll on narrow phones, hidden on tablets/landscape/desktop) ========== */}
      {!dialogue && leftZone && (
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onChangeZone(leftZone);
          }}
          title={`前往左侧区域：${ZONE_LABELS[leftZone]}`}
          className={`group fixed left-2 z-10 cursor-pointer border-0 bg-transparent p-0 transition-transform duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-y-0 md:hidden [@media(orientation:landscape)]:hidden ${
            zone === 'farm'
              ? 'bottom-[calc(8.4rem+env(safe-area-inset-bottom))]'
              : 'bottom-[calc(4.3rem+env(safe-area-inset-bottom))]'
          }`}
        >
          <svg
            width="92"
            height="46"
            viewBox="0 0 136 68"
            shapeRendering="crispEdges"
            className="block h-[46px] w-[92px] drop-shadow-[0_3px_0_rgba(35,18,8,0.45)]"
          >
            {/* Planted wooden post & seasonal base tuft */}
            <rect x="64" y="34" width="12" height="30" fill="#2b160a" />
            <rect x="66" y="34" width="8" height="28" fill="#7c4a26" />
            <rect x="66" y="34" width="2" height="28" fill="#a4693b" />
            <rect x="72" y="34" width="2" height="28" fill="#593318" />
            <rect x="56" y="60" width="28" height="4" fill={season === 'winter' ? '#cbd5e1' : season === 'autumn' ? '#b45309' : season === 'spring' ? '#16a34a' : '#15803d'} />
            <rect x="58" y="58" width="6" height="4" fill={season === 'winter' ? '#f1f5f9' : season === 'autumn' ? '#d97706' : season === 'spring' ? '#4ade80' : '#22c55e'} />
            <rect x="74" y="58" width="8" height="4" fill={season === 'winter' ? '#e2e8f0' : season === 'autumn' ? '#ea580c' : season === 'spring' ? '#f9a8d4' : '#22c55e'} />
            <rect x="62" y="56" width="4" height="4" fill={season === 'winter' ? '#ffffff' : season === 'autumn' ? '#f59e0b' : season === 'spring' ? '#fbcfe8' : '#4ade80'} />
            <rect x="76" y="56" width="4" height="4" fill={season === 'winter' ? '#ffffff' : season === 'autumn' ? '#dc2626' : '#4ade80'} />
            {/* Pointed-left wooden arrow board */}
            <polygon points="18,4 132,4 132,36 18,36 4,20" fill="#2b160a" />
            <polygon points="20,6 130,6 130,34 20,34 8,20" fill="#9a5e2f" />
            <polygon points="20,6 130,6 130,9 20,9 11,18" fill="#cfa06b" />
            <polygon points="20,31 130,31 130,34 20,34 11,22" fill="#6b3e1d" />
            {season === 'winter' && (
              <>
                <rect x="18" y="3" width="114" height="4" fill="#f8fafc" />
                <rect x="24" y="7" width="22" height="2" fill="#e2e8f0" />
                <rect x="82" y="7" width="32" height="2" fill="#e2e8f0" />
              </>
            )}
            {/* Warm parchment inset plaque */}
            <polygon points="22,10 126,10 126,30 22,30 13,20" fill="#fef3c7" />
            <rect x="22" y="10" width="104" height="2" fill="#ffffff" />
            {/* Tiny iron nail rivets */}
            <rect x="120" y="13" width="3" height="3" fill="#593318" />
            <rect x="120" y="24" width="3" height="3" fill="#593318" />
            <text
              x="73"
              y="24"
              textAnchor="middle"
              fontSize="13.5"
              fontWeight="bold"
              fill="#451a03"
              style={{ fontFamily: '"Microsoft YaHei", "PingFang SC", sans-serif' }}
            >
              ← {ZONE_SHORT_NAMES[leftZone]}
            </text>
          </svg>
        </button>
      )}
      {!dialogue && rightZone && (
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onChangeZone(rightZone);
          }}
          title={`前往右侧区域：${ZONE_LABELS[rightZone]}`}
          className={`group fixed right-2 z-10 cursor-pointer border-0 bg-transparent p-0 transition-transform duration-150 hover:translate-x-0.5 hover:-translate-y-0.5 active:translate-y-0 md:hidden [@media(orientation:landscape)]:hidden ${
            zone === 'farm'
              ? 'bottom-[calc(8.4rem+env(safe-area-inset-bottom))]'
              : 'bottom-[calc(4.3rem+env(safe-area-inset-bottom))]'
          }`}
        >
          <svg
            width="92"
            height="46"
            viewBox="0 0 136 68"
            shapeRendering="crispEdges"
            className="block h-[46px] w-[92px] drop-shadow-[0_3px_0_rgba(35,18,8,0.45)]"
          >
            {/* Planted wooden post & seasonal base tuft */}
            <rect x="60" y="34" width="12" height="30" fill="#2b160a" />
            <rect x="62" y="34" width="8" height="28" fill="#7c4a26" />
            <rect x="62" y="34" width="2" height="28" fill="#a4693b" />
            <rect x="68" y="34" width="2" height="28" fill="#593318" />
            <rect x="52" y="60" width="28" height="4" fill={season === 'winter' ? '#cbd5e1' : season === 'autumn' ? '#b45309' : season === 'spring' ? '#16a34a' : '#15803d'} />
            <rect x="54" y="58" width="8" height="4" fill={season === 'winter' ? '#f1f5f9' : season === 'autumn' ? '#d97706' : season === 'spring' ? '#4ade80' : '#22c55e'} />
            <rect x="70" y="58" width="6" height="4" fill={season === 'winter' ? '#e2e8f0' : season === 'autumn' ? '#ea580c' : season === 'spring' ? '#f9a8d4' : '#22c55e'} />
            <rect x="56" y="56" width="4" height="4" fill={season === 'winter' ? '#ffffff' : season === 'autumn' ? '#f59e0b' : season === 'spring' ? '#fbcfe8' : '#4ade80'} />
            <rect x="70" y="56" width="4" height="4" fill={season === 'winter' ? '#ffffff' : season === 'autumn' ? '#dc2626' : '#4ade80'} />
            {/* Pointed-right wooden arrow board */}
            <polygon points="4,4 118,4 132,20 118,36 4,36" fill="#2b160a" />
            <polygon points="6,6 116,6 128,20 116,34 6,34" fill="#9a5e2f" />
            <polygon points="6,6 116,6 125,18 116,9 6,9" fill="#cfa06b" />
            <polygon points="6,31 116,31 125,22 116,34 6,34" fill="#6b3e1d" />
            {season === 'winter' && (
              <>
                <rect x="4" y="3" width="114" height="4" fill="#f8fafc" />
                <rect x="14" y="7" width="28" height="2" fill="#e2e8f0" />
                <rect x="76" y="7" width="24" height="2" fill="#e2e8f0" />
              </>
            )}
            {/* Warm parchment inset plaque */}
            <polygon points="10,10 114,10 123,20 114,30 10,30" fill="#fef3c7" />
            <rect x="10" y="10" width="104" height="2" fill="#ffffff" />
            {/* Tiny iron nail rivets */}
            <rect x="13" y="13" width="3" height="3" fill="#593318" />
            <rect x="13" y="24" width="3" height="3" fill="#593318" />
            <text
              x="63"
              y="24"
              textAnchor="middle"
              fontSize="13.5"
              fontWeight="bold"
              fill="#451a03"
              style={{ fontFamily: '"Microsoft YaHei", "PingFang SC", sans-serif' }}
            >
              {ZONE_SHORT_NAMES[rightZone]} →
            </text>
          </svg>
        </button>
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

            {onOpenArcade && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onOpenArcade();
                }}
                className="stardew-btn inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-black whitespace-nowrap"
              >
                <span>🕹️</span>
                <span>游艺</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                navigate('/notes');
              }}
              className="stardew-btn inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-black whitespace-nowrap"
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0 text-indigo-800" />
              <span>笔记</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (zone === 'yard') {
                  handleEnterCabin();
                } else {
                  soundEngine.playDoorOpen();
                  onChangeZone('living');
                }
              }}
              className="stardew-btn inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-black whitespace-nowrap"
            >
              <DoorOpen className="h-3.5 w-3.5 shrink-0 text-amber-900" />
              <span>进屋</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setMobileMenuOpen((v) => !v);
            }}
            aria-label="展开更多功能菜单"
            aria-expanded={mobileMenuOpen}
            className="stardew-btn relative inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1 rounded-lg px-2.5 text-[11px] font-black whitespace-nowrap"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            <span>更多</span>
            {hasMobileBadge && !mobileMenuOpen && (
              <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full border border-[#fffbeb] bg-rose-600 shadow animate-pulse" />
            )}
          </button>
        </div>

        {/* Compact mobile zone & honey coin pill */}
        <div className="pointer-events-none flex items-center justify-between gap-1.5 px-0.5">
          <div className="pointer-events-auto inline-flex min-w-0 items-center gap-1.5 rounded-lg border border-[#8c5a2b]/80 bg-[#fdf2d0]/92 px-2 py-0.5 text-[11px] font-black text-[#451a03] shadow-sm backdrop-blur-xs">
            <span className="truncate">{ZONE_LABELS[zone]}</span>
            <span className="shrink-0 opacity-35">|</span>
            <span className="shrink-0">🍯 {honeyCoins}</span>
            <span className="shrink-0 opacity-35">|</span>
            <span className="shrink-0">{getTownSeasonMeta(season).emoji}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setShowAllTags((v) => !v);
              }}
              className={`stardew-btn pointer-events-auto inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-black whitespace-nowrap ${
                showAllTags ? 'ring-2 ring-amber-700' : ''
              }`}
            >
              <Compass className="h-3 w-3 shrink-0 text-amber-800" />
              <span>{showAllTags ? '隐藏标签' : '显示标签'}</span>
            </button>
            {zone !== 'yard' && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onChangeZone('yard');
                }}
                className="stardew-btn pointer-events-auto inline-flex min-h-[32px] shrink-0 items-center rounded-lg px-2 py-0.5 text-[11px] font-black whitespace-nowrap"
              >
                🏡 回庭院
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ========== UNIFIED "更多功能" DRAWER (Mobile Bottom Sheet + Desktop Top-Right Popover) ========== */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-2.5 backdrop-blur-xs md:items-start md:justify-end md:bg-black/25 md:pt-16 md:pr-4 md:backdrop-blur-[1px] [@media(max-height:520px)]:items-center [@media(max-height:520px)]:justify-center [@media(max-height:520px)]:p-2"
          onClick={() => setMobileMenuOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="更多小镇功能"
        >
          <div
            className="stardew-wood safe-pb flex max-h-[84dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl shadow-2xl [@media(max-height:520px)]:max-h-[calc(100dvh-16px)] [@media(max-height:520px)]:max-w-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between border-b-2 border-[#c89454] bg-[#f7e1b5] px-4 py-2.5">
              <div className="flex items-center gap-2 text-sm font-black text-[#3d2210]">
                <span>🧭 更多小镇功能</span>
                <span className="rounded-md border border-[#b98344] bg-[#fff7dc] px-1.5 py-0.5 text-[11px] font-black text-[#7c3e0a]">
                  🍯 {honeyCoins}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#b98344]/60 bg-[#fff7e2] text-[#593318]"
                aria-label="关闭功能菜单"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3 [@media(max-height:520px)]:p-2">
              {hasMobileBadge && (
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-rose-400/70 bg-rose-50/95 px-2.5 py-2 text-[11px] font-black text-rose-950 shadow-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex h-2 w-2 rounded-full bg-rose-600 animate-pulse" />
                    <span>待领提醒：</span>
                    {showAchBadge && onOpenTrophyHall && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          soundEngine.playClick();
                          onOpenTrophyHall();
                        }}
                        className="rounded-md border border-rose-500/50 bg-white px-2 py-0.5 text-[10px] font-black text-rose-700 hover:bg-rose-100"
                      >
                        🏆 成就待领 ({unclaimedAchievements})
                      </button>
                    )}
                    {showFortuneBadge && onOpenDailyFortune && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          soundEngine.playClick();
                          onOpenDailyFortune();
                        }}
                        className="rounded-md border border-rose-500/50 bg-white px-2 py-0.5 text-[10px] font-black text-rose-700 hover:bg-rose-100"
                      >
                        🎋 今日免费签/转盘
                      </button>
                    )}
                  </div>
                  {onDismissMenuBadge && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onDismissMenuBadge();
                      }}
                      className="shrink-0 rounded-md border border-[#b98344]/70 bg-[#fff7dc] px-2 py-0.5 text-[10px] font-black text-[#6b3e1f] hover:bg-[#fde68a]"
                    >
                      ✕ 消红点
                    </button>
                  )}
                </div>
              )}
              <div className="grid grid-cols-3 gap-2 [@media(max-height:520px)]:grid-cols-4 [@media(max-height:520px)]:gap-1.5">
                {onOpenTrophyHall && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenTrophyHall();
                    }}
                    className="stardew-btn relative flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                  >
                    <span className="text-base">🏆</span>
                    <span>成就殿堂</span>
                    {showAchBadge && (
                      <span className="absolute top-1 right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-[#fef08a] bg-rose-600 px-1 text-[9px] font-black text-white shadow">
                        {unclaimedAchievements}
                      </span>
                    )}
                  </button>
                )}
                {onOpenDailyFortune && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenDailyFortune();
                    }}
                    className="stardew-btn relative flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                  >
                    <span className="text-base">🎋</span>
                    <span>每日签筒</span>
                    {showFortuneBadge && (
                      <span className="absolute top-1 right-1 flex h-4 items-center justify-center rounded-full border border-[#fef08a] bg-rose-600 px-1 text-[9px] font-black text-white shadow animate-pulse">
                        免费
                      </span>
                    )}
                  </button>
                )}
                {onOpenTreasureHunt && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenTreasureHunt();
                    }}
                    className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                  >
                    <span className="text-base">🗺️</span>
                    <span>星穹秘宝</span>
                  </button>
                )}
                {onOpenPassport && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenPassport();
                    }}
                    className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                  >
                    <span className="text-base">🪪</span>
                    <span>居民护照</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    soundEngine.playClick();
                    onOpenStudio('character');
                  }}
                  className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                >
                  <span className="text-base">✨</span>
                  <span>角色换装</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    soundEngine.playCatMeow();
                    if (onOpenPetCare) onOpenPetCare();
                    else onOpenStudio('pet');
                  }}
                  className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                >
                  <span className="text-base">🐾</span>
                  <span>萌宠小屋</span>
                </button>
                {onOpen3DViewer && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpen3DViewer('avatar');
                    }}
                    className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                  >
                    <span className="text-base">🧊</span>
                    <span>3D 展柜</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onCycleSky();
                  }}
                  className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                >
                  <span className="text-base">{skyMode === 'day' ? '☀️' : skyMode === 'sunset' ? '🌇' : '🌧️'}</span>
                  <span>{weatherName}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setSeason(cycleTownSeason());
                  }}
                  className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                >
                  <span className="text-base">{getTownSeasonMeta(season).emoji}</span>
                  <span>四季·{getTownSeasonMeta(season).shortLabel}</span>
                </button>
                {onTakePhoto && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playSecretUnlock();
                      const snap = canvasRef.current ? canvasRef.current.toDataURL('image/png') : null;
                      onTakePhoto(snap, ZONE_LABELS[zone]);
                    }}
                    className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                  >
                    <span className="text-base">📸</span>
                    <span>拍立得</span>
                  </button>
                )}
                {onOpenMusicBox && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenMusicBox();
                    }}
                    className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                  >
                    <span className="text-base">🎹</span>
                    <span>八音盒</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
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
                  <span className="text-base">{bgmStatus.muted ? '🔇' : '🎵'}</span>
                  <span>点唱机</span>
                </button>
                {onOpenDailyNews && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenDailyNews();
                    }}
                    className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                  >
                    <span className="text-base">📰</span>
                    <span>小镇日报</span>
                  </button>
                )}
                {onOpenGuestbook && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      soundEngine.playClick();
                      onOpenGuestbook();
                    }}
                    className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                  >
                    <span className="text-base">📮</span>
                    <span>访客留言</span>
                  </button>
                )}
                {onOpenGuide && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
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
                    setMobileMenuOpen(false);
                    soundEngine.playClick();
                    navigate('/resources');
                  }}
                  className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                >
                  <span className="text-base">📁</span>
                  <span>资料库</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    soundEngine.playClick();
                    launchFireworkShow(6, !bgmStatus.muted);
                  }}
                  className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                >
                  <span className="text-base">🎆</span>
                  <span>放烟花</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    soundEngine.playClick();
                    navigate('/admin');
                  }}
                  className="stardew-btn flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-black"
                >
                  <span className="text-base">🔑</span>
                  <span>屋主后台</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========== DESKTOP COMPACT TOP-LEFT STARDEW WORLD HUD (>= 768px) ========== */}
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

        {onOpenArcade && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onOpenArcade();
            }}
            title="打开东东福瑞像素游艺厅（26款完整内置游戏含吉米多维奇LaTeX刷题）"
            className="stardew-btn inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-black whitespace-nowrap [@media(max-height:460px)]:py-1"
          >
            <span>🕹️</span>
            <span>游艺厅</span>
          </button>
        )}

        <span className="px-1 text-xs font-black whitespace-nowrap text-[#451a03]">{ZONE_LABELS[zone]}</span>

        <span
          title={`全镇通用蜜罐币 · 当前称号：${equippedTitleLabel || '绒谷初访者'}`}
          className="inline-flex items-center gap-1 rounded-md border border-[#b98344] bg-[#fff7dc] px-1.5 py-0.5 text-[11px] font-black whitespace-nowrap text-[#7c3e0a]"
        >
          🍯 {honeyCoins}
        </span>

        {zone !== 'yard' && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onChangeZone('yard');
            }}
            className="stardew-btn inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-black whitespace-nowrap"
          >
            回小屋
          </button>
        )}
      </div>

      {/* ========== DESKTOP COLLAPSIBLE TOP-RIGHT STARDEW HUD (>= 768px) ========== */}
      <div className="stardew-wood fixed top-3.5 right-3.5 z-20 hidden items-center gap-1 rounded-xl px-1.5 py-1.5 md:flex lg:gap-1.5 lg:px-2 [@media(max-height:460px)]:top-2 [@media(max-height:460px)]:right-2 [@media(max-height:460px)]:py-1">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setShowAllTags((v) => !v);
          }}
          title="显示或隐藏所有户外地标互动标签"
          className={`stardew-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-black whitespace-nowrap [@media(max-height:460px)]:h-7 ${
            showAllTags ? 'ring-2 ring-amber-700' : ''
          }`}
        >
          <Compass className="h-3.5 w-3.5 shrink-0 text-amber-800" />
          <span className="hidden lg:inline">{showAllTags ? '隐藏标签' : '显示标签'}</span>
          <span className="lg:hidden">{showAllTags ? '隐标' : '标签'}</span>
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
          title={`黑胶点唱机与调音台：${bgmStatus.title}（${bgmStatus.instruments} · ${bgmStatus.skyLabel}）`}
          className="stardew-btn flex h-8 w-8 items-center justify-center rounded-lg [@media(max-height:460px)]:h-7 [@media(max-height:460px)]:w-7"
        >
          {!bgmStatus.muted ? (
            <Music className="h-3.5 w-3.5 text-emerald-700" />
          ) : (
            <VolumeX className="h-3.5 w-3.5 opacity-70" />
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setMobileMenuOpen((v) => !v);
          }}
          aria-expanded={mobileMenuOpen}
          title="展开或收起全部小镇功能（成就/签筒/换装/萌宠/天气/拍立得/八音盒/留言板等）"
          className="stardew-btn relative inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-black whitespace-nowrap [@media(max-height:460px)]:h-7 [@media(max-height:460px)]:px-2"
        >
          {mobileMenuOpen ? <X className="h-3.5 w-3.5" /> : <Menu className="h-3.5 w-3.5" />}
          <span className="hidden lg:inline">{mobileMenuOpen ? '收起菜单' : '更多功能'}</span>
          <span className="lg:hidden">{mobileMenuOpen ? '收起' : '更多'}</span>
          {hasMobileBadge && !mobileMenuOpen && (
            <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-[#fef08a] bg-rose-600 px-1 text-[9px] font-black text-white shadow animate-pulse">
              {showAchBadge ? unclaimedAchievements : '!'}
            </span>
          )}
        </button>
      </div>

      {!dialogue && zone !== 'farm' && (
        <div className="pointer-events-none fixed bottom-3 left-4 z-10 hidden rounded-lg border border-[#593318]/60 bg-[#fdf2d0]/85 px-2.5 py-1 text-[11px] font-bold text-[#451a03] shadow-sm xl:block">
          WASD 散步 · <span className="rounded bg-[#593318]/15 px-1 font-mono font-black">E</span> 场景互动 ·{' '}
          <span className="rounded bg-[#593318]/15 px-1 font-mono font-black">1–5</span> 表情 · 点天空放烟花 ·{' '}
          <span className="rounded bg-[#593318]/15 px-1 font-mono font-black">Ctrl+K</span> 传送
        </div>
      )}

      {/* Sleek Bottom-Center Persistent Physical Pose Pill (never overlaps mobile bottom dock or FarmSeedBar!) */}
      {!dialogue &&
        activeAction &&
        activeAction.durationMs === undefined &&
        (activeAction.kind === 'sit' ||
          activeAction.kind === 'sip_tea' ||
          activeAction.kind === 'soak_bath' ||
          activeAction.kind === 'warm_hands' ||
          activeAction.kind === 'dance_groove' ||
          activeAction.kind === 'telescope_peek') && (
          <div
            className={`stardew-wood fixed left-1/2 z-20 flex max-w-[94vw] -translate-x-1/2 items-center gap-1.5 rounded-full border-2 border-[#c89242] bg-[#fdf2d0]/95 px-3 py-1.5 shadow-xl backdrop-blur-xs ${
              zone === 'farm'
                ? 'bottom-[calc(8.35rem+env(safe-area-inset-bottom))] md:bottom-[4.75rem]'
                : 'bottom-[calc(3.85rem+env(safe-area-inset-bottom))] md:bottom-3.5'
            }`}
          >
            <span className="truncate text-xs font-black text-[#451a03]">{activeAction.label}</span>
            {activeAction.secondaryLabel && secondaryActionHandlerRef.current && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  secondaryActionHandlerRef.current?.();
                }}
                className="stardew-btn shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-black whitespace-nowrap"
              >
                {activeAction.secondaryLabel}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                clearActiveAction(true);
              }}
              className="shrink-0 rounded-full border border-[#8c4a18]/70 bg-[#fff7dc] px-2.5 py-0.5 text-[11px] font-black whitespace-nowrap text-[#7c2d12] transition hover:bg-[#fde68a]"
            >
              起身
            </button>
          </div>
        )}

      {/* Mobile Compact Bottom Action Dock (< 768px) */}
      {!dialogue && (
        <div
          className={`fixed right-2.5 left-2.5 z-20 flex items-center justify-between gap-2 md:hidden ${
            zone === 'farm'
              ? 'bottom-[calc(4.65rem+env(safe-area-inset-bottom))]'
              : 'bottom-[max(0.6rem,env(safe-area-inset-bottom))]'
          }`}
        >
          <div className="pointer-events-none min-w-0 truncate rounded-lg border border-[#593318]/55 bg-[#fdf2d0]/88 px-2.5 py-1.5 text-[11px] font-bold text-[#451a03] shadow-sm backdrop-blur-xs">
            点击场景物件互动 · 左右滑动探索
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                quickInteractRef.current();
              }}
              className="stardew-btn inline-flex min-h-[40px] items-center gap-1 rounded-xl px-3 text-xs font-black whitespace-nowrap shadow-lg"
            >
              <span>✨</span>
              <span>快捷互动</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                launchFireworkShow(6, !bgmStatus.muted);
              }}
              aria-label="放烟花"
              className="stardew-btn inline-flex h-[40px] w-[40px] items-center justify-center rounded-xl border-2 border-amber-400/80 bg-[#2b143b]/90 text-sm text-amber-100 shadow-lg"
            >
              🎆
            </button>
          </div>
        </div>
      )}

      {!dialogue && (
        <div
          className={`fixed right-4 z-20 hidden items-center gap-1.5 md:flex [@media(max-height:460px)]:right-2 [@media(max-height:460px)]:gap-1 ${
            zone === 'farm' ? 'bottom-[4.35rem] 2xl:bottom-3' : 'bottom-3 [@media(max-height:460px)]:bottom-2'
          }`}
        >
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
          {onOpenDailyNews && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onOpenDailyNews();
              }}
              title="打开《📰 东东小镇日报 · 今日精选》（今日主打游戏/学习精选/每日打卡清单）"
              className="stardew-btn inline-flex items-center gap-1 rounded-xl border-2 border-[#c89242] bg-[#fdf2d0]/95 px-2.5 py-1.5 text-xs font-black text-[#4a260a] shadow-lg hover:bg-[#fff8e1]"
            >
              <span>📰</span>
              <span className="hidden sm:inline">日报</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setSeason(cycleTownSeason());
            }}
            title={`切换四季气候（当前：${getTownSeasonMeta(season).label} · ${getTownSeasonMeta(season).desc}）`}
            className="stardew-btn inline-flex items-center gap-1 rounded-xl border-2 border-sky-300/80 bg-[#14253b]/90 px-2.5 py-1.5 text-xs font-black text-sky-100 shadow-lg hover:bg-[#1e3758]"
          >
            <span>{getTownSeasonMeta(season).emoji}</span>
            <span className="hidden sm:inline">{getTownSeasonMeta(season).shortLabel}季</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              launchFireworkShow(6, !bgmStatus.muted);
            }}
            title="在夜空绽放 6 连发像素烟花秀（也可以直接点击天空任意位置单发！）"
            className="stardew-btn inline-flex items-center gap-1 rounded-xl border-2 border-amber-400/80 bg-[#2b143b]/90 px-3 py-1.5 text-xs font-black text-amber-100 shadow-lg hover:bg-[#3e1d57]"
          >
            <span>🎆</span>
            <span>放烟花</span>
          </button>
        </div>
      )}

      {dialogue && (
        <div
          onClick={() => setDialogue(null)}
          className="stardew-wood fixed right-3 bottom-[max(1rem,env(safe-area-inset-bottom))] left-3 z-30 mx-auto max-w-2xl cursor-pointer rounded-2xl p-3.5 sm:right-4 sm:bottom-5 sm:left-4 sm:p-4 [@media(max-height:460px)]:bottom-2 [@media(max-height:460px)]:p-2.5"
        >
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[#593318] bg-[#fff5d6] text-2xl">
              {dialogue.emoji}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-black text-[#8c4a18]">{dialogue.speaker}</div>
              <p className="mt-1 text-sm leading-relaxed font-bold">{dialogue.text}</p>
              {dialogue.actionLabel && dialogue.onAction && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    dialogue.onAction?.();
                  }}
                  className="stardew-btn mt-2 inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-black"
                >
                  {dialogue.actionLabel}
                </button>
              )}
            </div>
            <span className="anim-bob self-end text-xs font-black text-[#8c4a18]">▼ 关闭</span>
          </div>
        </div>
      )}
      {zone === 'farm' && !dialogue && (
        <FarmSeedBar
          farmState={farmState}
          honeyCoins={honeyCoins}
          onSelectSeed={(cropId) => {
            soundEngine.playClick();
            setFarmState(selectFarmSeed(cropId));
          }}
          onToggleAutoFarm={() => {
            const next = toggleAutoFarm();
            setFarmState(next);
            if (next.autoManaged) {
              soundEngine.playSecretUnlock();
              const immediate = tickAutoFarm(Date.now());
              setFarmState(immediate.state);
              setHoneyCoins(immediate.coinsTotal);
              if (immediate.events.length > 0) {
                pushFarmEvents(immediate.events);
              }
            } else {
              soundEngine.playClick();
            }
          }}
          onBuySprinkler={() => {
            const res = buyAutoSprinkler();
            setFarmState(res.state);
            setHoneyCoins(res.coinsLeft);
            if (res.ok && !res.alreadyOwned) {
              soundEngine.playSecretUnlock();
              setDialogue({
                speaker: '💧 自动山泉洒水器已安装！',
                emoji: '✨',
                text: res.state.autoManaged
                  ? '洒水器已与「一键托管」联动生效，托管速度提升 1.5×，躺着赚蜜罐币更快啦！'
                  : '以后在农场里每 8 秒就会自动浇水催熟；搭配旁边的「🤖 一键托管」还能享 1.5× 极速全自动种收卖哦！',
              });
            }
          }}
        />
      )}

      <FishingMiniGameModal
        open={fishingModalOpen}
        onClose={() => {
          setFishingModalOpen(false);
          setHoneyCoins(getTownHoneyCoins());
        }}
        onOpenAquarium={onOpenAquarium}
        onFishCaught={(fishName, coins) => {
          setHoneyCoins(getTownHoneyCoins());
          setDialogue({
            speaker: `🎣 钓获 ${fishName}！+${coins} 🍯`,
            emoji: '🐟',
            text: `太棒啦！成功钓起「${fishName}」并赚得 +${coins} 蜜罐币！可以继续挑战解锁全部 16 种鱼类图鉴～`,
          });
        }}
      />

      {/* ========== FOREST STATION TICKET AGENT 阿彻 & TRAIN DISPATCH BOARD ========== */}
      {zone === 'station' && stationBoardOpen && (() => {
        const trainSave = loadAnomalyTrainSave();
        const cleared = isRailwayUnlocked();
        const activeSkin = getEquippedTrainSkin();
        const isNight = skyMode === 'night';
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-xs"
            onClick={() => setStationBoardOpen(false)}
          >
            <div
              className="game-no-select max-h-[calc(100dvh-20px)] w-full max-w-lg overflow-y-auto rounded-2xl border-2 border-amber-400/70 bg-[#101324] p-4 text-slate-100 shadow-[0_0_45px_rgba(245,158,11,0.28)]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Ticket Agent Header (Eerie before clear -> Cheerful Stationmaster after clear!) */}
              <div className="flex items-start justify-between gap-2 border-b border-slate-700/80 pb-2.5">
                <div className="flex items-start gap-2.5">
                  <span
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border text-2xl ${
                      cleared
                        ? 'border-amber-300/80 bg-blue-900/70'
                        : isNight
                          ? 'border-purple-400/70 bg-purple-950/80'
                          : 'border-slate-500/70 bg-slate-800/80'
                    }`}
                  >
                    🦉
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-sm font-black text-amber-200 sm:text-base">
                        {cleared ? '站长阿彻 · 森林车站专列售票处' : '售票员阿彻 · 森林车站窗口'}
                      </h3>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-black ${
                          cleared
                            ? 'bg-emerald-500/25 text-emerald-200'
                            : 'bg-purple-500/25 text-purple-200'
                        }`}
                      >
                        {cleared ? '✨ 已恢复正常' : isNight ? '🕯️ 午夜诡异态' : '👀 略显诡异'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-300">
                      {cleared
                        ? '「欢迎乘车！迷雾彻底散去啦～你可以随时坐普通列车，或者切换我为你整备好的【⚡ 超炫酷 K404 星穹幻影专列】去潮汐灯塔海滨镇！」'
                        : isNight
                          ? '「……滴答。已经入夜了，摇铃会唤来 404 号午夜旧列车。去海滨镇的普通车票随时免费出票；但若你真想踏上 K404 支线……千万守好车厢里的规矩。」'
                          : '「……去海滨镇的普通观海列车随时都能免费坐。只是……千万别在把时间调到【星夜】后去摇站台铜铃，否则 404 号列车会进站……」'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStationBoardOpen(false)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:border-amber-400 hover:text-white"
                  aria-label="关闭售票窗"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Train Skin Switcher Bar (Unlocked after K404 side-quest!) */}
              {cleared && (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-fuchsia-400/50 bg-fuchsia-950/35 px-3 py-2">
                  <div className="text-[11px] font-bold text-fuchsia-100">
                    🚂 当前乘车涂装：
                    <span className="ml-1 text-amber-300">
                      {activeSkin === 'k404_express' ? '⚡ K404 星穹幻影专列（炫酷版）' : '🚂 经典田园观光列车'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setEquippedTrainSkin('normal');
                        setTrainSkin('normal');
                      }}
                      className={`rounded-lg border px-2 py-1 text-[10px] font-black transition ${
                        activeSkin === 'normal'
                          ? 'border-sky-300 bg-sky-600 text-white'
                          : 'border-slate-600 bg-slate-900 text-slate-300 hover:border-sky-400'
                      }`}
                    >
                      🚂 普通列车
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playSecretUnlock();
                        setEquippedTrainSkin('k404_express');
                        setTrainSkin('k404_express');
                      }}
                      className={`rounded-lg border px-2 py-1 text-[10px] font-black transition ${
                        activeSkin === 'k404_express'
                          ? 'border-amber-300 bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white'
                          : 'border-slate-600 bg-slate-900 text-slate-300 hover:border-fuchsia-400'
                      }`}
                    >
                      ⚡ K404 炫酷专列
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-3 max-h-[54vh] space-y-2.5 overflow-y-auto pr-1">
                {/* FEDERATION RAIL NETWORK: 4 OPEN DESTINATION TOWNS */}
                <div className="text-[11px] font-black tracking-wide text-amber-300/90">
                  🚆 绒星联邦铁路网 · 选择乘车目的地（全线免费发车）
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {/* 1. Seaside Town */}
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playDoorOpen();
                      setStationBoardOpen(false);
                      onChangeZone('seaside');
                    }}
                    className="flex items-start gap-2.5 rounded-xl border-2 border-cyan-400/80 bg-gradient-to-r from-cyan-950/90 via-sky-950/90 to-indigo-950/85 p-2.5 text-left transition hover:border-cyan-300 hover:brightness-110"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-900/40 text-xl">
                      🌊
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-xs font-black text-cyan-100">潮汐灯塔海滨镇</span>
                        <span className="rounded bg-cyan-500/25 px-1 py-0.5 text-[9px] font-black text-cyan-200">
                          海滨干线
                        </span>
                      </div>
                      <p className="mt-0.5 text-[10px] leading-snug text-slate-300">
                        金色沙滩赶海、栈桥海钓、海獭小馆与《雾海灯塔》副本。
                      </p>
                    </div>
                  </button>

                  {/* 2. Aurora Pine Snow Town */}
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playDoorOpen();
                      setStationBoardOpen(false);
                      onChangeZone('aurora');
                    }}
                    className="flex items-start gap-2.5 rounded-xl border-2 border-sky-400/80 bg-gradient-to-r from-slate-900/95 via-sky-950/90 to-indigo-950/85 p-2.5 text-left transition hover:border-sky-300 hover:brightness-110"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-400/40 bg-sky-900/40 text-xl">
                      ❄️
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-xs font-black text-sky-100">极光雪松镇</span>
                        <span className="rounded bg-sky-500/25 px-1 py-0.5 text-[9px] font-black text-sky-200">
                          北境雪线
                        </span>
                      </div>
                      <p className="mt-0.5 text-[10px] leading-snug text-slate-300">
                        极光飘带、热可可木屋、冰湖滑冰与《暴风雪山庄》推理副本。
                      </p>
                    </div>
                  </button>

                  {/* 3. Maple Autumn Town */}
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playDoorOpen();
                      setStationBoardOpen(false);
                      onChangeZone('maple_town');
                    }}
                    className="flex items-start gap-2.5 rounded-xl border-2 border-orange-400/80 bg-gradient-to-r from-amber-950/90 via-orange-950/85 to-rose-950/85 p-2.5 text-left transition hover:border-orange-300 hover:brightness-110"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-orange-400/40 bg-orange-900/40 text-xl">
                      🍁
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-xs font-black text-orange-100">赤枫古镇</span>
                        <span className="rounded bg-orange-500/25 px-1 py-0.5 text-[9px] font-black text-orange-200">
                          赤枫高原线
                        </span>
                      </div>
                      <p className="mt-0.5 text-[10px] leading-snug text-slate-300">
                        丹枫锦鲤桥、天灯放飞、鲷鱼烧与《赤枫百鬼夜行》副本。
                      </p>
                    </div>
                  </button>

                  {/* 4. Coral Pearl Island */}
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playDoorOpen();
                      setStationBoardOpen(false);
                      onChangeZone('coral_island');
                    }}
                    className="flex items-start gap-2.5 rounded-xl border-2 border-teal-400/80 bg-gradient-to-r from-teal-950/90 via-emerald-950/85 to-cyan-950/85 p-2.5 text-left transition hover:border-teal-300 hover:brightness-110"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-teal-400/40 bg-teal-900/40 text-xl">
                      🏝️
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-xs font-black text-teal-100">珊瑚珍珠岛</span>
                        <span className="rounded bg-teal-500/25 px-1 py-0.5 text-[9px] font-black text-teal-200">
                          海铁联运线
                        </span>
                      </div>
                      <p className="mt-0.5 text-[10px] leading-snug text-slate-300">
                        荧光蓝海环礁、彩羽椰汁吧、潜水拾珠与《星潮幽灵船》副本。
                      </p>
                    </div>
                  </button>
                </div>

                {/* EXTRA UNLOCKABLE INTERIOR SCENE: K404 Starlight Luxury Lounge */}
                {cleared && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playSecretUnlock();
                      setStationBoardOpen(false);
                      setK404LoungeOpen(true);
                    }}
                    className="flex w-full items-start gap-3 rounded-xl border-2 border-amber-400/80 bg-gradient-to-r from-violet-950/90 via-fuchsia-950/80 to-indigo-950/90 p-3 text-left transition hover:border-amber-300 hover:brightness-110"
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-300/60 bg-violet-900/60 text-2xl">
                      ✨
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-black text-amber-200">
                          登车进入 · K404 星穹幻影豪华观景车厢
                        </span>
                        <span className="rounded bg-amber-400/25 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
                          支线通关专属内部场景
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-fuchsia-100/85">
                        净化后的紫金丝绒星穹观景车厢！全景极光星海车窗、复古星辉留声机，每日免费品尝星穹特调饮品（+12 🍯）！
                      </p>
                    </div>
                  </button>
                )}

                {/* SIDE QUEST: K404 Rule-Horror Train */}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playDoorOpen();
                    setStationBoardOpen(false);
                    onChangeZone('train');
                  }}
                  className="flex w-full items-start gap-3 rounded-xl border-2 border-rose-500/70 bg-gradient-to-r from-rose-950/85 via-slate-900/95 to-indigo-950/85 p-3 text-left transition hover:border-rose-400 hover:brightness-110"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-rose-400/50 bg-rose-900/50 text-2xl">
                    🚂
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-black text-rose-100">
                        [诡异支线] K404 次 · 午夜规则怪谈列车
                      </span>
                      <span className="rounded bg-rose-500/30 px-1.5 py-0.5 text-[10px] font-black text-rose-200">
                        {cleared ? '已净化 · 可重温收集' : '通关解锁炫酷404专列+豪华车厢'}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                      高自由度中式微恐规则怪谈支线（不卡主线进度、无贴脸吓人）· 6 节可漫步车厢、真假守则推理与 3 重结局。
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] font-bold text-amber-200/90">
                      <span>📖 异常档案 {trainSave.discoveredAnomalies.length}/18</span>
                      <span>🏆 结局 {trainSave.unlockedEndings.length}/3</span>
                      {trainSave.checkpointCarriage > 0 && (
                        <span>🔖 检查点：0{trainSave.checkpointCarriage + 1}号车厢</span>
                      )}
                    </div>
                  </div>
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setStationBoardOpen(false);
                      handleSummonTrain();
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-950/60 px-2.5 py-1.5 text-xs font-black text-amber-200 hover:bg-amber-900/70"
                  >
                    <span>🔔</span>
                    <span>{!cleared && isNight ? '摇铃召唤 K404' : '摇铃看车进站'}</span>
                  </button>
                  {!cleared && !isNight && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onCycleSky();
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-400/50 bg-indigo-950/60 px-2.5 py-1.5 text-xs font-black text-indigo-200 hover:bg-indigo-900/70"
                      title="切换昼夜时间（夜晚摇铃会召唤 K404 午夜列车）"
                    >
                      <span>🌙</span>
                      <span>切换时间</span>
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setStationBoardOpen(false)}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-700"
                >
                  留在站台
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {k404LoungeOpen && (
        <K404LuxuryLoungeModal
          open={k404LoungeOpen}
          character={character}
          pet={pet}
          currentZone="station"
          onClose={() => {
            setK404LoungeOpen(false);
            setHoneyCoins(getTownHoneyCoins());
          }}
          onTravelTo={(target) => {
            setK404LoungeOpen(false);
            onChangeZone(target);
          }}
        />
      )}

      <GachaponModal
        open={gachaModalOpen}
        onClose={() => {
          setGachaModalOpen(false);
          setHoneyCoins(getTownHoneyCoins());
        }}
        onOpen3DViewer={onOpen3DViewer}
      />
    </div>
  );
}
