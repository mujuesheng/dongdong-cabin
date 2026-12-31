import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import type { CharacterConfig } from '../lib/character';
import { EDITION } from '../lib/editionConfig';
import {
  GAME_SETTINGS_CHANGED_EVENT,
  loadGameSettings,
  type GameSettings,
} from '../lib/gameSettings';
import type { WorldZone } from '../lib/world';
import {
  BED_LEVELS,
  CONSOLE_LEVELS,
  DOOR_LEVELS,
  DORM_SKINS,
  HONEY_SHOP_UPGRADES,
  MAX_BED_LEVEL,
  MAX_CONSOLE_LEVEL,
  MAX_DOOR_LEVEL,
  MAX_TURRET_LEVEL,
  SPECIAL_BUILDINGS,
  TURRET_LEVELS,
  getBedSpec,
  getConsoleSpec,
  getDoorSpec,
  getDormSkinSpec,
  getFirstShieldDurationMs,
  getHoneyUpgradeCost,
  getHunterLevelStats,
  getNextBedSpec,
  getNextConsoleSpec,
  getNextDoorSpec,
  getNextTurretSpec,
  getSpecialUpgradeCost,
  getTurretSpec,
  loadLyingFlatSave,
  saveLyingFlatSave,
  type BuildingKind,
  type DormBuilding,
  type DormOccupant,
  type DormRoomState,
  type DormSkinId,
  type DormTileType,
  type DreamHunterState,
  type FurrySpecies,
  type HoneyUpgradeKey,
  type LyingFlatMode,
  type LyingFlatParticle,
  type LyingFlatPopup,
  type LyingFlatProjectile,
  type LyingFlatShopState,
  type SpecialBuildingKind,
} from '../lib/lyingFlatTypes';
import {
  AI_ROOMMATE_PRESETS,
  DORM_MAPS,
  MAP_COLS,
  MAP_ROWS,
  TILE_SIZE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  createDormitoryMap,
  findTilePath,
  getDoorInsideTile,
  getDoorOutsideTile,
  getDormMapMeta,
  tileToWorldCenter,
  worldToTile,
  type DormMapId,
} from '../lib/lyingFlatMap';
import { clearStaticDormMapCache, drawLyingFlatWorld, screenToWorld } from '../lib/lyingFlatRenderer';
import { clearCompositedBackdropCache } from '../lib/hdSceneBackdrop';
import { disposePixelcoreLightingResources } from '../lib/pixelcoreLighting2D';
import { resolvePlayerNb3SpriteId } from '../lib/nb3Customization';
import {
  clearLyingFlatLightCanvas,
  drawDormDoorCrisisPing,
  drawHunterSkillTelegraph,
  drawTurretUpgradeSparkle,
  type HoneyPuddle,
} from '../lib/lyingFlatFurryVfx';
import {
  getCachedVisibleDialogs,
  getFreshVisibleDialogs,
  hasCachedVisibleDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { subscribeGamepadFrame } from '../lib/gamepadEngine';
import {
  getBuildingUpgradePreview,
  getLyingFlatMasterySummary,
  loadLyingFlatMapMastery,
  recordLyingFlatMatchResult,
  type LyingFlatEfficiencyBadge,
  type LyingFlatMapMasteryEntry,
  type LyingFlatMasterySummary,
} from '../lib/lyingFlatCodexMeta';
import { PixelFxManager } from '../lib/pixelfxEngine';
import { lyingFlatBgm, type LyingFlatBgmStatus } from '../lib/lyingFlatBgm';
import { soundEngine } from '../lib/sound';
import { tryAddTownHoneyCoins } from '../lib/townEconomy';
import { useVisibilityPause } from '../lib/useVisibilityPause';
import {
  setInstanceAmbientMuted,
  startInstanceAmbient,
  stopInstanceAmbient,
  syncInstanceAmbientVolume,
  unlockInstanceAmbient,
} from '../lib/instanceAmbientAudio';
import { worldBgmEngine } from '../lib/worldBgm';
import {
  DungeonTouchControls,
  type DormQuickAction,
  type TouchDirectionState,
} from './DungeonTouchControls';

interface LyingFlatGameProps {
  character: CharacterConfig;
  returnZone?: WorldZone;
  onExitToWorld: (zone: WorldZone) => void;
  onOpenMap: () => void;
  onVictory?: () => void;
}

const VIEW_W = 1280;
const VIEW_H = 720;
const MIN_CAM_ZOOM = 0.55; // Wide tactical dormitory overview
const MAX_CAM_ZOOM = 2.15; // Crisp close-up dorm inspection
const DEFAULT_CAM_ZOOM = 1.5; // Balanced dorm + corridor default framing
const DRAG_THRESHOLD_PX = 6; // Pointer travel distance to distinguish drag-pan from click/tap
const COUNTDOWN_DURATION_SEC = 28;
const CLASSIC_DAWN_DURATION_SEC = 180; // 3 minutes to survive until dawn (or slay hunter early!)
const HUNTER_COUNTDOWN_DURATION_SEC = 8; // Brief countdown so all 7 AI roommates rush into rooms!
const HUNTER_DAWN_DURATION_SEC = 210; // 3.5 minutes to breach all 7 rooms before dawn!
const EMERGENCY_REPAIR_CD_MS = 28000;
const HUNTER_SKILL_Q_CD_MS = 14000;
const HUNTER_SKILL_Q_DURATION_MS = 5000;
const HUNTER_SKILL_E_CD_MS = 18000;
const HUNTER_SKILL_E_STUN_MS = 3200;
const HUNTER_SKILL_R_CD_MS = 22000;

interface RadarRoomSnap {
  id: string;
  code: string;
  name: string;
  minTx: number;
  minTy: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  status: 'player' | 'ai' | 'attack' | 'breached' | 'empty';
}

interface SpectateTargetSnap {
  id: string;
  kind: 'self' | 'occupant' | 'hunter';
  label: string;
  status: 'self' | 'inBed' | 'hunting' | 'underAttack' | 'minion' | 'hunter' | 'dead';
  roomName?: string;
}

interface UpgradeFlashRing {
  tx: number;
  ty: number;
  lifeMs: number;
  maxLifeMs: number;
  color: string;
}

interface UpgradeSparklePing {
  x: number;
  y: number;
  ageMs: number;
  durationMs: number;
  accentHex: string;
}

interface HunterEnrageBannerState {
  level: number;
  title: string;
  subtitle: string;
  accent: string;
  lifeMs: number;
  maxLifeMs: number;
}

const MAX_UPGRADE_FLASH_RINGS = 16;
const MAX_UPGRADE_SPARKLE_PINGS = 24;
const UPGRADE_SPARKLE_LIFETIME_MS = 450;
const HUNTER_ENRAGE_BANNER_MS = 1600;

interface SimState {
  phase: 'lobby' | 'playing' | 'victory' | 'defeat';
  mode: LyingFlatMode;
  mapId: DormMapId;
  grid: DormTileType[][];
  rooms: DormRoomState[];
  occupants: DormOccupant[];
  hunter: DreamHunterState;
  fountainCenter: { tx: number; ty: number };
  projectiles: LyingFlatProjectile[];
  particles: LyingFlatParticle[];
  popups: LyingFlatPopup[];
  honeyPuddles: HoneyPuddle[];
  upgradeRings: UpgradeFlashRing[];
  hunterBanner: HunterEnrageBannerState | null;
  countdownSec: number;
  elapsedNightSec: number;
  wave: number;
  playerId: string;
  playerRoomId: string | null;
  playerTargetRoomId: string | null;
  playerPath: Array<{ tx: number; ty: number }>;
  minionPaths: Record<string, Array<{ tx: number; ty: number }>>;
  aiRoomPaths: Map<string, Array<{ tx: number; ty: number }>>;
  selectedTile: { tx: number; ty: number } | null;
  hoverTile: { tx: number; ty: number } | null;
  camX: number;
  camY: number;
  zoom: number;
  flashlightAngle: number;
  cameraTarget: { kind: 'self' } | { kind: 'occupant'; id: string } | { kind: 'hunter' } | { kind: 'free' };
  shakeMs: number;
  shakeAmp: number;
  hitstopMs: number;
  emergencyRepairCdMs: number;
  hunterRageCdMs: number;
  hunterRecallCdMs: number;
  hunterRepathCdMs: number;
  roomAttackMs: Record<string, number>;
  keys: Set<string>;
  uidSeq: number;
  victoryReason: string;
  rewardHoney: number;
  totalPlayerDamage: number;
  peakBedLevel: number;
  peakDoorLevel: number;
  turretStunMs: number;
  doorUnderAttackMs: number;
  firstShieldUsed: boolean;
  bannerMsg: { text: string; color: string; ttlMs: number } | null;
}

function mapCharacterToFurrySpecies(ch: CharacterConfig): FurrySpecies {
  const s = (ch.species || '').toLowerCase();
  if (s.includes('fox') || s.includes('狐')) return 'fox';
  if (s.includes('cat') || s.includes('猫')) return 'cat';
  if (s.includes('rabbit') || s.includes('bunny') || s.includes('兔')) return 'bunny';
  if (s.includes('wolf') || s.includes('狼')) return 'wolf';
  if (s.includes('shiba') || s.includes('柴')) return 'shiba';
  return 'corgi';
}

const BUILD_MENU_ORDER: readonly BuildingKind[] = [
  'turret',
  'console',
  'honeyMortar',
  'flameDragon',
  'sakuraBlade',
  'koiBell',
  'repair',
  'atm',
  'thorns',
  'fridge',
  'mine',
  'shield',
  'iceTower',
  'lightningTower',
  'spellAltar',
] as const;

const QUICK_BUILD_KEYS = ['Q', 'E', 'R', 'F'] as const;
const MAX_PROJECTILES = 160;

function pushProjectileCapped(
  projectiles: LyingFlatProjectile[],
  projectile: LyingFlatProjectile
): void {
  if (projectiles.length >= MAX_PROJECTILES) {
    projectiles.splice(0, projectiles.length - MAX_PROJECTILES + 1);
  }
  projectiles.push(projectile);
}

const OFFENSIVE_TURRET_KINDS: ReadonlySet<BuildingKind> = new Set([
  'turret',
  'iceTower',
  'lightningTower',
  'spellAltar',
  'honeyMortar',
  'flameDragon',
  'sakuraBlade',
  'koiBell',
]);

function isEmptyTileModalOpen(sim: SimState): boolean {
  if (sim.phase !== 'playing' || sim.mode === 'hunter' || !sim.playerRoomId || !sim.selectedTile) {
    return false;
  }
  const pl = sim.occupants.find((o) => o.isPlayer);
  if (!pl?.inBed) return false;
  const pRm = sim.rooms.find((r) => r.id === sim.playerRoomId);
  if (!pRm) return false;
  const { tx, ty } = sim.selectedTile;
  if ((tx === pRm.bedTx && ty === pRm.bedTy) || (tx === pRm.doorTx && ty === pRm.doorTy)) {
    return false;
  }
  return (
    pRm.tiles.some((t) => t.tx === tx && t.ty === ty) &&
    !pRm.buildings.some((b) => b.tx === tx && b.ty === ty)
  );
}

function findRoomContainingTile(
  rooms: DormRoomState[],
  tx: number,
  ty: number
): DormRoomState | undefined {
  return rooms.find(
    (r) =>
      (r.doorTx === tx && r.doorTy === ty) ||
      (r.bedTx === tx && r.bedTy === ty) ||
      r.tiles.some((rt) => rt.tx === tx && rt.ty === ty)
  );
}

function canHunterStepAt(sim: SimState, wx: number, wy: number): boolean {
  const offsets = [
    [-9, -9],
    [9, -9],
    [-9, 9],
    [9, 9],
  ];
  for (const [ox, oy] of offsets) {
    const pxPos = wx + ox;
    const pyPos = wy + oy;
    if (
      pxPos < TILE_SIZE ||
      pxPos >= WORLD_WIDTH - TILE_SIZE ||
      pyPos < TILE_SIZE ||
      pyPos >= WORLD_HEIGHT - TILE_SIZE
    ) {
      return false;
    }
    const t = worldToTile(pxPos, pyPos);
    const tile = sim.grid[t.ty]?.[t.tx];
    if (tile === 'hallway' || tile === 'fountain') continue;
    if (tile === 'door' || tile === 'floor' || tile === 'bed') {
      const rm = findRoomContainingTile(sim.rooms, t.tx, t.ty);
      if (rm && (!rm.doorClosed || rm.isBreached)) continue;
    }
    return false;
  }
  return true;
}

function getOpenDoorsForMove(
  rooms: DormRoomState[],
  curTile: { tx: number; ty: number },
  targetRoom?: DormRoomState | null
): Array<{ tx: number; ty: number }> {
  const doors: Array<{ tx: number; ty: number }> = [];
  const curRoom = findRoomContainingTile(rooms, curTile.tx, curTile.ty);
  if (curRoom && !curRoom.doorClosed) {
    doors.push({ tx: curRoom.doorTx, ty: curRoom.doorTy });
  }
  if (
    targetRoom &&
    !targetRoom.doorClosed &&
    (!curRoom || targetRoom.id !== curRoom.id)
  ) {
    doors.push({ tx: targetRoom.doorTx, ty: targetRoom.doorTy });
  }
  return doors;
}

function findHunterPath(
  sim: SimState,
  goalTx: number,
  goalTy: number
): Array<{ tx: number; ty: number }> {
  const curT = worldToTile(sim.hunter.x, sim.hunter.y);
  const insideRm = findRoomContainingTile(sim.rooms, curT.tx, curT.ty);
  const goalRm = findRoomContainingTile(sim.rooms, goalTx, goalTy);
  const allowDoors: Array<{ tx: number; ty: number }> = [];
  if (insideRm && (!insideRm.doorClosed || insideRm.isBreached)) {
    allowDoors.push({ tx: insideRm.doorTx, ty: insideRm.doorTy });
  }
  if (
    goalRm &&
    (!goalRm.doorClosed || goalRm.isBreached) &&
    (!insideRm || goalRm.id !== insideRm.id)
  ) {
    allowDoors.push({ tx: goalRm.doorTx, ty: goalRm.doorTy });
  }
  return findTilePath(sim.grid, curT.tx, curT.ty, goalTx, goalTy, allowDoors);
}

function stepHunterWithCollision(
  sim: SimState,
  vx: number,
  vy: number,
  dtSec: number
): boolean {
  const h = sim.hunter;
  let moved = false;
  if (vx !== 0) {
    const nx = h.x + vx * dtSec;
    if (canHunterStepAt(sim, nx, h.y)) {
      h.x = nx;
      moved = true;
    }
  }
  if (vy !== 0) {
    const ny = h.y + vy * dtSec;
    if (canHunterStepAt(sim, h.x, ny)) {
      h.y = ny;
      moved = true;
    }
  }
  if (Math.abs(vx) > 0.5) {
    h.facing = vx < 0 ? -1 : 1;
  }
  return moved;
}

function steerHunterTowardAdjacentWalkable(
  sim: SimState,
  goalX: number,
  goalY: number,
  speed: number,
  dtSec: number
): boolean {
  const h = sim.hunter;
  const curT = worldToTile(h.x, h.y);
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  let bestTarget: { x: number; y: number; dist: number } | null = null;
  for (const [ox, oy] of dirs) {
    const ntx = curT.tx + ox;
    const nty = curT.ty + oy;
    const tile = sim.grid[nty]?.[ntx];
    if (tile !== 'hallway' && tile !== 'fountain') {
      if (tile === 'floor' || tile === 'bed' || tile === 'door') {
        const rm = findRoomContainingTile(sim.rooms, ntx, nty);
        if (!rm || (rm.doorClosed && !rm.isBreached)) continue;
      } else {
        continue;
      }
    }
    const center = tileToWorldCenter(ntx, nty);
    if (!canHunterStepAt(sim, center.x, center.y)) continue;
    const dist = Math.hypot(goalX - center.x, goalY - center.y);
    if (!bestTarget || dist < bestTarget.dist) {
      bestTarget = { x: center.x, y: center.y, dist };
    }
  }
  if (!bestTarget) return false;
  const dx = bestTarget.x - h.x;
  const dy = bestTarget.y - h.y;
  const d = Math.hypot(dx, dy);
  if (d <= 0.5) return false;
  const stepSpeed = Math.min(speed, d / Math.max(dtSec, 0.001));
  if (stepHunterWithCollision(sim, (dx / d) * stepSpeed, (dy / d) * stepSpeed, dtSec)) {
    return true;
  }
  // If currently wedged on a wall corner, nudge cleanly toward the verified walkable neighbor center
  if (!canHunterStepAt(sim, h.x, h.y)) {
    const step = Math.min(d, speed * dtSec);
    h.x += (dx / d) * step;
    h.y += (dy / d) * step;
    if (Math.abs(dx) > 0.5) h.facing = dx < 0 ? -1 : 1;
    return true;
  }
  return false;
}

const BUILDING_CODEX_TIPS: Readonly<Record<BuildingKind, string>> = {
  turret: '福瑞主力炮台：从绒爪松果炮一路进化至九尾星穹炮！Lv.5 狐火射线塔起需消耗闪电电力。',
  console: '电力生命线：Lv.1 可爱仓鼠跑轮起步，中后期建议铺 2~3 台保证大门与高阶炮台不断电。',
  honeyMortar: '棕熊粘蜜控场：抛射金黄蜂蜜团黏住猛鬼双脚，大幅减速 45% 长达 3.2 秒，前期性价比极高！',
  flameDragon: '近程爆发火炉：幼龙喷吐高频炽热龙息火球，门前近战输出爆表，专治高血量猛鬼挠门！',
  sakuraBlade: '中远程樱刃：四叶樱狼风车挥出渐窄绯樱新月光刃，射程极远可覆盖走廊拐角持续消耗。',
  koiBell: '团队光环核心：每座锦鲤声波钟为全房间炮台永久+16%攻速，并周期性敲出金色音波击退猛鬼！',
  repair: '自动修门神装：与倒刺/护盾形成铁三角，可叠加至 4 座大幅抵消猛鬼持续挠门伤害。',
  atm: '滚雪球神器：搭配高射速炮台或猫耳电弧塔持续刷金币，越早建造中后期经济越宽裕。',
  thorns: '反伤防线：前期低成本消耗猛鬼血量，逼迫低级猛鬼提前撤退回血泉，拖慢其发育节奏。',
  fridge: '减速克星：直接压低猛鬼 20% 挠门攻速，大幅延长房门承伤窗口，高压波次必造。',
  mine: '挂机副经济：升级为铜/银/金矿后每秒稳定产出大量金币，非常适合大房铺开。',
  shield: '保命底牌：门血低于 30% 自动展开 3 秒无敌罩，恰好争取升门满血或击退猛鬼的关键空窗！',
  iceTower: '霜狐风筝控制：六角冰晶降低猛鬼 35% 移速，与熊熊蜂蜜炮联动可将猛鬼牢牢定在走廊！',
  lightningTower: '猫耳高频电弧：0.42s 极速高压雷电打击单体猛鬼，与招财猫金库联动收益极高，瞬间压低猛鬼血线。',
  spellAltar: '灵狐终结者：每 8 秒释放狐火符印击退猛鬼并造成 4.5% 最大生命真伤，后期必造！',
};

const BUILDING_UI_ICONS: Readonly<Record<BuildingKind, PixelUiIconName>> = {
  turret: 'bow',
  console: 'gamepad',
  honeyMortar: 'honey',
  flameDragon: 'firework',
  sakuraBlade: 'sword',
  koiBell: 'musicbox',
  repair: 'settings',
  atm: 'coin',
  thorns: 'warning',
  fridge: 'winter',
  mine: 'treasure',
  shield: 'shield',
  iceTower: 'winter',
  lightningTower: 'sparkle',
  spellAltar: 'wand',
};

function stripLyingFlatUiEmoji(text: string): string {
  return text
    .replace(/\u{1FA99}/gu, 'G')
    .replace(/\u26A1/gu, '电')
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function formatCompactRate(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function formatMasteryTime(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const mins = Math.floor(safe / 60);
  const remSec = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(remSec).padStart(2, '0')}`;
}

function getEfficiencyBadgeClass(badge: LyingFlatEfficiencyBadge): string {
  if (badge === '超高性价比') {
    return 'border-emerald-400/60 bg-emerald-950/75 text-emerald-200';
  }
  if (badge === '高阶质变') {
    return 'border-fuchsia-400/60 bg-fuchsia-950/75 text-fuchsia-200';
  }
  return 'border-sky-400/60 bg-sky-950/75 text-sky-200';
}

function getNextHunterMilestone(level: number): { level: number; label: string } {
  if (level < 3) return { level: 3, label: '狂暴' };
  if (level < 5) return { level: 5, label: '震慑' };
  if (level < 8) return { level: 8, label: '终极' };
  return { level: level + 1, label: '进化' };
}

const HUNTER_CODEX_SKILLS: ReadonlyArray<{
  icon: PixelUiIconName;
  name: string;
  hotkey: string;
  cd: string;
  desc: string;
  tip: string;
  accent: string;
}> = [
  {
    icon: 'sword',
    name: '狂暴利爪',
    hotkey: 'Q 键 / Lv.3+ 升级狂暴',
    cd: '冷却 14s · 持续 5s',
    desc: '利爪燃起血焰，快速撕裂高防钢门！猎梦者模式按 Q 获 +65%攻速 / +30%移速（5s）；防守模式 AI 猛鬼 Lv.3+ 升级触发 +45%攻速 / +28%移速（5.2s）。',
    tip: '防守方听到狂暴咆哮时立即留好【紧急修门】或准备【升门回满血】；猎梦者可配合 E 震慑同步爆发破门。',
    accent: 'border-orange-400/50 bg-orange-950/35 text-orange-100',
  },
  {
    icon: 'sparkle',
    name: '震慑停塔',
    hotkey: 'E 键 / Lv.5+ 咆哮',
    cd: '冷却 18s · 瘫痪 2~3.2s',
    desc: '释放暗影冲击波震慑全场防御炮台，令所有炮台与法塔短暂停火瘫痪。',
    tip: '防守方建议尽早装备【能量护盾】与【维修台】扛过停塔真空期；猎梦者在突入密集炮火房门时果断施放！',
    accent: 'border-fuchsia-400/50 bg-fuchsia-950/35 text-fuchsia-100',
  },
  {
    icon: 'heart',
    name: '血泉回血',
    hotkey: 'R 键 / 残血撤退',
    cd: '冷却 22s · 瞬回 +42% HP',
    desc: '中央血泉庭院可为猎梦者快速恢复生命；扮演猛鬼时按 R 瞬移归位立刻回血 42%，站立泉池内持续回血。',
    tip: '防守方可在猛鬼残血撤退路上用【寒霜冰塔】+【符咒祭坛】远程收割，阻止其安全回泉！',
    accent: 'border-rose-400/50 bg-rose-950/35 text-rose-100',
  },
  {
    icon: 'skull',
    name: '伥鬼转化',
    hotkey: '被动 · 破门触发',
    cd: '永久生效 · 协同围攻',
    desc: '任意宿舍房门被攻破后，失守的福瑞舍友将被暗影同化为紫色伥鬼小弟，自动追踪并围攻剩余幸存者房门！',
    tip: '一旦场上出现多只伥鬼，防线承压会成倍增加——优先稳住大门与修门体系，别让局势滚雪球崩盘！',
    accent: 'border-violet-400/50 bg-violet-950/35 text-violet-100',
  },
];

const HUNTER_MILESTONE_LEVELS = [1, 2, 3, 4, 5, 6, 8, 10, 12] as const;

function createFreshSimulation(
  character: CharacterConfig,
  shop: LyingFlatShopState,
  mode: LyingFlatMode,
  phase: 'lobby' | 'playing',
  mapId: DormMapId = 'classic_dorm'
): SimState {
  const map = createDormitoryMap(mapId);
  const isHunterMode = mode === 'hunter';
  const startGoldBonus = shop.startGoldLv * 25;

  for (const r of map.rooms) {
    r.doorMaxHp = DOOR_LEVELS[0].maxHp;
    r.doorHp = r.doorMaxHp;
  }

  const playerId = 'occ_player';
  const playerOcc: DormOccupant = {
    id: playerId,
    name: EDITION.isPureGame && (!character.nickname || character.nickname === '东东') ? '福瑞旅人' : (character.nickname || '东东'),
    emoji: '◆',
    species: mapCharacterToFurrySpecies(character),
    furColor: character.hairColor || '#f59e0b',
    shirtColor: character.outfitColor || '#38bdf8',
    isPlayer: true,
    x: map.playerSpawn.x,
    y: map.playerSpawn.y,
    targetRoomId: null,
    roomId: null,
    inBed: false,
    alive: true,
    isMinion: false,
    facing: 1,
    animPhase: 0,
    aiThinkMs: 0,
  };

  // In Hunter Mode: spawn all 7 AI Furry Roommates! In Defender modes: 6 AI + 1 Player!
  const aiCount = isHunterMode ? 7 : 6;
  const aiOccupants: DormOccupant[] = AI_ROOMMATE_PRESETS.slice(0, aiCount).map((preset, idx) => {
    const sp = map.aiSpawns[idx % map.aiSpawns.length];
    return {
      id: `occ_ai_${idx}`,
      name: preset.name,
      emoji: '◆',
      species: preset.species,
      furColor: preset.furColor,
      shirtColor: preset.shirtColor,
      isPlayer: false,
      x: sp.x,
      y: sp.y,
      targetRoomId: null,
      roomId: null,
      inBed: false,
      alive: true,
      isMinion: false,
      facing: idx % 2 === 0 ? 1 : -1,
      animPhase: idx * 0.9,
      aiThinkMs: isHunterMode ? 1400 + idx * 320 : 400 + idx * 180,
    };
  });

  // Pre-seed player starting gold (applied when player claims a room)
  void startGoldBonus;

  const fCenter = tileToWorldCenter(map.fountainCenter.tx, map.fountainCenter.ty);
  const hStats = getHunterLevelStats(1);
  const hunter: DreamHunterState = {
    x: fCenter.x,
    y: fCenter.y,
    level: 1,
    xp: 0,
    xpToNext: hStats.xpToNext,
    hp: hStats.maxHp,
    maxHp: hStats.maxHp,
    speed: hStats.speed,
    atkDamage: hStats.atkDamage,
    atkCdMs: 0,
    atkIntervalMs: hStats.atkIntervalMs,
    state: 'waiting',
    targetRoomId: null,
    path: [],
    enragedMs: 0,
    shockCdMs: isHunterMode ? 0 : 14000,
    shockAnimMs: 0,
    slowMs: 0,
    slowPct: 0,
    iceSlowMs: 0,
    honeySlowMs: 0,
    hurtFlashMs: 0,
    swipeAnimMs: 0,
    facing: 1,
  };

  return {
    phase,
    mode,
    mapId,
    grid: map.grid,
    rooms: map.rooms,
    occupants: isHunterMode ? aiOccupants : [playerOcc, ...aiOccupants],
    hunter,
    fountainCenter: map.fountainCenter,
    projectiles: [],
    particles: [],
    popups: [],
    honeyPuddles: [],
    upgradeRings: [],
    hunterBanner: null,
    countdownSec: isHunterMode ? HUNTER_COUNTDOWN_DURATION_SEC : COUNTDOWN_DURATION_SEC,
    elapsedNightSec: 0,
    wave: 1,
    playerId,
    playerRoomId: null,
    playerTargetRoomId: null,
    playerPath: [],
    minionPaths: {},
    aiRoomPaths: new Map(),
    selectedTile: null,
    hoverTile: null,
    camX: isHunterMode ? fCenter.x : map.playerSpawn.x,
    camY: isHunterMode ? fCenter.y : map.playerSpawn.y,
    zoom: DEFAULT_CAM_ZOOM,
    flashlightAngle: -Math.PI * 0.5,
    cameraTarget: isHunterMode ? { kind: 'hunter' } : { kind: 'self' },
    shakeMs: 0,
    shakeAmp: 0,
    hitstopMs: 0,
    emergencyRepairCdMs: 0,
    hunterRageCdMs: 0,
    hunterRecallCdMs: 0,
    hunterRepathCdMs: 0,
    roomAttackMs: {},
    keys: new Set<string>(),
    uidSeq: 1,
    victoryReason: '',
    rewardHoney: 0,
    totalPlayerDamage: 0,
    peakBedLevel: 1,
    peakDoorLevel: 1,
    turretStunMs: 0,
    doorUnderAttackMs: 0,
    firstShieldUsed: false,
    bannerMsg:
      phase === 'playing'
        ? isHunterMode
          ? {
              text: '猎梦者苏醒倒计时！8 秒后全军出击：WASD / 点击移动，Q狂暴 / E震慑 / R血泉回血！',
              color: '#fb7185',
              ttlMs: 4800,
            }
          : {
              text: '倒计时开始！快找一间心仪的大宿舍上床关门躺平！',
              color: '#fde047',
              ttlMs: 4200,
            }
        : null,
  };
}

const roomCodeLabelCache = new Map<string, string>();
function getRoomCodeLabel(roomId: string, roomName: string): string {
  const key = `${roomId}|${roomName}`;
  let code = roomCodeLabelCache.get(key);
  if (code === undefined) {
    const codeMatch = roomName.match(/\d{3}/);
    code = codeMatch ? codeMatch[0] : roomId.slice(-3);
    if (roomCodeLabelCache.size > 64) {
      roomCodeLabelCache.clear();
    }
    roomCodeLabelCache.set(key, code);
  }
  return code;
}

const quantizeHudMs = (ms: number, stepMs = 500): number =>
  ms <= 0 ? 0 : Math.ceil(ms / stepMs) * stepMs;

export function LyingFlatGame({
  character,
  returnZone = 'loft',
  onExitToWorld,
  onOpenMap,
  onVictory,
}: LyingFlatGameProps) {
  const dormRootRef = useRef<HTMLDivElement | null>(null);
  const characterRef = useRef(character);
  characterRef.current = character;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasRectRef = useRef<{ left: number; top: number; width: number; height: number }>({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
  });
  useEffect(() => {
    const syncRect = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        canvasRectRef.current = {
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
        };
      }
    };
    syncRect();
    let ro: ResizeObserver | null = null;
    const canvas = canvasRef.current;
    if (canvas && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(syncRect);
      ro.observe(canvas);
    }
    window.addEventListener('resize', syncRect, { passive: true });
    window.addEventListener('orientationchange', syncRect, { passive: true });
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', syncRect);
      window.removeEventListener('orientationchange', syncRect);
    };
  }, []);
  const NON_BLOCKING_DIALOG_SELECTOR =
    '[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"]';
  const DORM_EXTERNAL_EXCLUDE_SELECTOR =
    `[data-dorm-root="true"], [data-dorm-root="true"] *, ${NON_BLOCKING_DIALOG_SELECTOR}`;
  const isExternalBlockingDialog = useCallback((el: HTMLElement): boolean => {
    const root = dormRootRef.current;
    if (root && (root.contains(el) || el.contains(root))) return false;
    if (
      el.matches(DORM_EXTERNAL_EXCLUDE_SELECTOR) ||
      Boolean(el.closest(DORM_EXTERNAL_EXCLUDE_SELECTOR))
    ) {
      return false;
    }
    return true;
  }, []);
  const hasExternalDialog = useCallback((): boolean => {
    return hasCachedVisibleDialog({
      includePxModal: true,
      excludeSelector: DORM_EXTERNAL_EXCLUDE_SELECTOR,
    });
  }, []);
  const hasFreshExternalDialog = useCallback((): boolean => {
    return getFreshVisibleDialogs(true).some(isExternalBlockingDialog);
  }, [isExternalBlockingDialog]);
  const [shop, setShop] = useState<LyingFlatShopState>(() => loadLyingFlatSave());
  const shopRef = useRef(shop);
  shopRef.current = shop;
  useEffect(() => {
    const onCoinsChanged = (ev: Event) => {
      const detail = (ev as CustomEvent<number | undefined>).detail;
      const fresh = loadLyingFlatSave();
      const nextCoins =
        typeof detail === 'number' && Number.isFinite(detail) ? detail : fresh.honeyCoins;
      if (shopRef.current.honeyCoins === nextCoins) return;
      const next: LyingFlatShopState = {
        ...shopRef.current,
        honeyCoins: nextCoins,
      };
      shopRef.current = next;
      setShop(next);
    };
    window.addEventListener('dongdong:coins-changed', onCoinsChanged);
    return () => window.removeEventListener('dongdong:coins-changed', onCoinsChanged);
  }, []);
  const [mapMastery, setMapMastery] = useState<Record<string, LyingFlatMapMasteryEntry>>(() =>
    loadLyingFlatMapMastery()
  );
  const [masterySummary, setMasterySummary] = useState<LyingFlatMasterySummary>(() =>
    getLyingFlatMasterySummary()
  );
  const refreshMapMastery = useCallback(() => {
    setMapMastery(loadLyingFlatMapMastery());
    setMasterySummary(getLyingFlatMasterySummary());
  }, []);
  const matchRecordedRef = useRef(false);
  const matchEndedAtMsRef = useRef(0);
  const [hoveredBuildKind, setHoveredBuildKind] = useState<BuildingKind | null>(null);
  const onVictoryRef = useRef(onVictory);
  onVictoryRef.current = onVictory;

  const [shopOpen, setShopOpen] = useState(false);
  const [shopTab, setShopTab] = useState<'perks' | 'skins'>('perks');
  const [codexOpen, setCodexOpen] = useState(false);
  const [codexTab, setCodexTab] = useState<'buildings' | 'progression' | 'hunter'>('buildings');
  const shopOpenRef = useRef(shopOpen);
  shopOpenRef.current = shopOpen;
  const codexOpenRef = useRef(codexOpen);
  codexOpenRef.current = codexOpen;
  const [mode, setMode] = useState<LyingFlatMode>('classic');
  const modeRef = useRef<LyingFlatMode>(mode);
  modeRef.current = mode;
  const [selectedMapId, setSelectedMapId] = useState<DormMapId>('classic_dorm');
  const selectedMapIdRef = useRef<DormMapId>('classic_dorm');
  selectedMapIdRef.current = selectedMapId;
  const [bgmStatus, setBgmStatus] = useState<LyingFlatBgmStatus>(() => lyingFlatBgm.getStatus());
  const isExitingRef = useRef(false);
  const rafIdRef = useRef(0);
  const reducedMotionRef = useRef(
    typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (ev: MediaQueryListEvent) => {
      reducedMotionRef.current = ev.matches;
    };
    reducedMotionRef.current = mq.matches;
    mq.addEventListener?.('change', onChange);
    return () => {
      mq.removeEventListener?.('change', onChange);
    };
  }, []);
  const screenShakeEnabledRef = useRef<boolean>(loadGameSettings().screenShakeEnabled);
  useEffect(() => {
    const onSettingsChange = (ev: Event) => {
      const detail = (ev as CustomEvent<GameSettings> | undefined)?.detail;
      screenShakeEnabledRef.current = (detail ?? loadGameSettings()).screenShakeEnabled;
    };
    window.addEventListener(GAME_SETTINGS_CHANGED_EVENT, onSettingsChange);
    return () => {
      window.removeEventListener(GAME_SETTINGS_CHANGED_EVENT, onSettingsChange);
    };
  }, []);
  const [hotkeyToast, setHotkeyToast] = useState<{
    text: string;
    tone: 'success' | 'warn' | 'max' | 'info';
    seq: number;
  } | null>(null);
  const hotkeyToastTimerRef = useRef<number | null>(null);
  const hotkeyToastSeqRef = useRef(0);

  const showHotkeyToast = (
    text: string,
    tone: 'success' | 'warn' | 'max' | 'info',
    durationMs = 1950
  ) => {
    if (isExitingRef.current) return;
    hotkeyToastSeqRef.current += 1;
    setHotkeyToast({ text, tone, seq: hotkeyToastSeqRef.current });
    if (hotkeyToastTimerRef.current !== null) {
      window.clearTimeout(hotkeyToastTimerRef.current);
    }
    hotkeyToastTimerRef.current = window.setTimeout(() => {
      setHotkeyToast(null);
      hotkeyToastTimerRef.current = null;
    }, durationMs);
  };

  const handleExitToCabin = () => {
    if (isExitingRef.current) return;
    isExitingRef.current = true;
    if (rafIdRef.current) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = 0;
    }
    if (hotkeyToastTimerRef.current !== null) {
      window.clearTimeout(hotkeyToastTimerRef.current);
      hotkeyToastTimerRef.current = null;
    }
    lyingFlatBgm.stop(0.18);
    stopInstanceAmbient(0.25);
    pixelFxRef.current?.clear();
    upgradeSparklesRef.current = [];
    clearStaticDormMapCache();
    clearLyingFlatLightCanvas();
    onExitToWorld(returnZone);
  };
  const handleExitRef = useRef(handleExitToCabin);
  handleExitRef.current = handleExitToCabin;

  const simRef = useRef<SimState>(
    createFreshSimulation(character, shop, 'classic', 'lobby', 'classic_dorm')
  );
  const pixelFxRef = useRef<PixelFxManager | null>(null);
  const getPixelFx = (): PixelFxManager => {
    if (!pixelFxRef.current) {
      pixelFxRef.current = new PixelFxManager(12);
    }
    return pixelFxRef.current;
  };
  const upgradeSparklesRef = useRef<UpgradeSparklePing[]>([]);
  const fxThrottleRef = useRef({
    turretHit: 0,
    frostNova: 0,
    clawSwipe: 0,
    shieldBlock: 0,
    doorRegen: 0,
    fountainHeal: 0,
  });

  const resetPixelFx = () => {
    pixelFxRef.current?.clear();
    upgradeSparklesRef.current = [];
    fxThrottleRef.current = {
      turretHit: 0,
      frostNova: 0,
      clawSwipe: 0,
      shieldBlock: 0,
      doorRegen: 0,
      fountainHeal: 0,
    };
  };

  const spawnTurretImpactFx = (pr: LyingFlatProjectile, hitX: number, hitY: number) => {
    const nowMs = performance.now();
    const thr = fxThrottleRef.current;
    if (nowMs - thr.turretHit < 75) return;
    thr.turretHit = nowMs;

    const flip = pr.vx < 0;
    const fx = getPixelFx();
    switch (pr.style) {
      case 'lightning':
      case 'laser':
      case 'ion':
        fx.spawn('zap_hit', hitX, hitY, {
          scale: 0.42,
          flip,
          palette: pr.style === 'laser' ? 'neon' : 'electric',
          speed: 1.35,
        });
        break;
      case 'frost':
        if (nowMs - thr.frostNova >= 280) {
          thr.frostNova = nowMs;
          fx.spawn('frost_nova', hitX, hitY + 12, {
            scale: 0.34,
            palette: 'ice',
            speed: 1.9,
            maxDuration: 0.52,
          });
        } else {
          fx.spawn('hit_spark', hitX, hitY + 8, {
            scale: 0.42,
            flip,
            palette: 'ice',
            speed: 1.3,
          });
        }
        break;
      case 'hydro':
        fx.spawn('hit_spark', hitX, hitY + 8, {
          scale: 0.42,
          flip,
          palette: 'water',
          speed: 1.3,
        });
        break;
      case 'honey':
        fx.spawn('hit_spark', hitX, hitY + 8, {
          scale: 0.42,
          flip,
          palette: 'gold',
          speed: 1.25,
        });
        break;
      case 'zenith':
      case 'starPulse':
      case 'prism':
        fx.spawn('plasma_explosion', hitX, hitY, {
          scale: 0.36,
          palette: pr.style === 'zenith' ? 'gold' : pr.style === 'prism' ? 'neon' : 'arcane',
          speed: 1.4,
        });
        break;
      case 'flameCone':
      case 'talisman':
        fx.spawn('small_explosion', hitX, hitY + 12, {
          scale: 0.28,
          palette: pr.style === 'talisman' ? 'blood' : 'fire',
          speed: 2.0,
          maxDuration: 0.48,
        });
        break;
      case 'sonicRing':
        fx.spawn('hit_spark', hitX, hitY + 8, {
          scale: 0.48,
          flip,
          palette: 'gold',
          speed: 1.3,
        });
        break;
      case 'sakuraBlade':
        fx.spawn('hit_spark', hitX, hitY + 8, {
          scale: 0.44,
          flip,
          palette: 'neon',
          speed: 1.3,
        });
        break;
      case 'bubble':
        fx.spawn('hit_spark', hitX, hitY + 8, {
          scale: 0.4,
          flip,
          palette: 'water',
          speed: 1.25,
        });
        break;
      default:
        fx.spawn('hit_spark', hitX, hitY + 8, {
          scale: 0.4,
          flip,
          palette: 'ember',
          speed: 1.25,
        });
        break;
    }
  };

  // Free Camera Drag-to-Pan & Two-Finger Pinch-to-Zoom State
  const [isPanningCanvas, setIsPanningCanvas] = useState(false);
  const dragStateRef = useRef<{
    activePointers: Map<number, { clientX: number; clientY: number }>;
    primaryPointerId: number | null;
    primaryButton: number;
    startClientX: number;
    startClientY: number;
    lastClientX: number;
    lastClientY: number;
    isDragging: boolean;
    wasPinching: boolean;
    prevPinchDist: number;
    prevPinchMidX: number;
    prevPinchMidY: number;
  }>({
    activePointers: new Map(),
    primaryPointerId: null,
    primaryButton: 0,
    startClientX: 0,
    startClientY: 0,
    lastClientX: 0,
    lastClientY: 0,
    isDragging: false,
    wasPinching: false,
    prevPinchDist: 0,
    prevPinchMidX: 0,
    prevPinchMidY: 0,
  });

  const clampCamZoom = (z: number) =>
    Math.max(MIN_CAM_ZOOM, Math.min(MAX_CAM_ZOOM, Math.round(z * 1000) / 1000));

  const getVisibleCanvasSize = () => {
    const canvas = canvasRef.current;
    if (!canvas) return { visW: VIEW_W, visH: VIEW_H };
    let { width, height } = canvasRectRef.current;
    if (width <= 0 || height <= 0) {
      const rectBox = canvas.getBoundingClientRect();
      width = rectBox.width;
      height = rectBox.height;
      if (width > 0 && height > 0) {
        canvasRectRef.current = { left: rectBox.left, top: rectBox.top, width, height };
      }
    }
    if (width <= 0 || height <= 0) return { visW: VIEW_W, visH: VIEW_H };
    const scale = Math.max(width / VIEW_W, height / VIEW_H);
    return {
      visW: Math.min(VIEW_W, width / scale),
      visH: Math.min(VIEW_H, height / scale),
    };
  };

  const clampCameraToBounds = (x: number, y: number, zoom: number) => {
    const safeZoom = clampCamZoom(zoom);
    const { visW, visH } = getVisibleCanvasSize();
    const halfW = visW / (2 * safeZoom);
    const halfH = visH / (2 * safeZoom);
    // Keep a small comfortable margin (64px) so corner rooms clear HUD overlays, never endless black void!
    const padX = 64;
    const padY = 64;
    const minX = halfW - padX;
    const maxX = WORLD_WIDTH - halfW + padX;
    const minY = halfH - padY;
    const maxY = WORLD_HEIGHT - halfH + padY;
    return {
      x: minX >= maxX ? WORLD_WIDTH * 0.5 : Math.max(minX, Math.min(maxX, x)),
      y: minY >= maxY ? WORLD_HEIGHT * 0.5 : Math.max(minY, Math.min(maxY, y)),
    };
  };

  // Mobile / Touch Thumbstick + Collapsed Top Utility Menu State
  const DORM_TOUCH_PREF_KEY = 'dongdong_dorm_touch_pref_v1';
  const readDormTouchPref = (): boolean | null => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(DORM_TOUCH_PREF_KEY);
      if (raw === '1' || raw === 'true') return true;
      if (raw === '0' || raw === 'false') return false;
    } catch {
      // Ignore storage access errors in private/restricted environments
    }
    return null;
  };
  const writeDormTouchPref = (enabled: boolean) => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(DORM_TOUCH_PREF_KEY, enabled ? '1' : '0');
    } catch {
      // Ignore storage access errors in private/restricted environments
    }
  };
  const detectTouchOrCompactViewport = () => {
    if (typeof window === 'undefined') return false;
    const hasCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
    const hasFinePointer = window.matchMedia('(pointer: fine)').matches;
    if (hasFinePointer && !hasCoarsePointer) return false;
    return hasCoarsePointer;
  };
  const [touchControlsEnabled, setTouchControlsEnabled] = useState<boolean>(
    () => readDormTouchPref() ?? detectTouchOrCompactViewport()
  );
  const [editingTouchLayout, setEditingTouchLayout] = useState(false);
  const editingTouchLayoutRef = useRef(editingTouchLayout);
  editingTouchLayoutRef.current = editingTouchLayout;
  const touchUserOverrodeRef = useRef<boolean>(readDormTouchPref() !== null);
  const [topMenuOpen, setTopMenuOpen] = useState(false);
  const [cameraDockCollapsed, setCameraDockCollapsed] = useState(true);
  const topMenuOpenRef = useRef(topMenuOpen);
  topMenuOpenRef.current = topMenuOpen;
  const topMenuRef = useRef<HTMLDivElement | null>(null);
  const topMenuDialogRef = useRef<HTMLDivElement | null>(null);
  const shopDialogRef = useRef<HTMLDivElement | null>(null);
  const codexDialogRef = useRef<HTMLDivElement | null>(null);
  const shopBackdropDownRef = useRef(false);
  const codexBackdropDownRef = useRef(false);
  const kbDirKeysRef = useRef<Set<string>>(new Set());
  const touchDirKeysRef = useRef<Set<string>>(new Set());
  const gamepadDirKeysRef = useRef<Set<string>>(new Set());

  const clearTouchMovementKeys = useCallback(() => {
    const sim = simRef.current;
    for (const code of touchDirKeysRef.current) {
      if (!gamepadDirKeysRef.current.has(code) && !kbDirKeysRef.current.has(code)) {
        sim.keys.delete(code);
      }
    }
    touchDirKeysRef.current.clear();
  }, []);

  const clearGamepadMovementKeys = useCallback(() => {
    const sim = simRef.current;
    for (const code of gamepadDirKeysRef.current) {
      if (!touchDirKeysRef.current.has(code) && !kbDirKeysRef.current.has(code)) {
        sim.keys.delete(code);
      }
    }
    gamepadDirKeysRef.current.clear();
  }, []);

  const handleTouchDirectionChange = useCallback((dirs: TouchDirectionState) => {
    const sim = simRef.current;
    const mapping: Array<[string, boolean]> = [
      ['KeyW', dirs.up],
      ['KeyS', dirs.down],
      ['KeyA', dirs.left],
      ['KeyD', dirs.right],
    ];
    for (const [code, pressed] of mapping) {
      if (pressed) {
        touchDirKeysRef.current.add(code);
        sim.keys.add(code);
      } else if (touchDirKeysRef.current.has(code)) {
        touchDirKeysRef.current.delete(code);
        if (!gamepadDirKeysRef.current.has(code) && !kbDirKeysRef.current.has(code)) {
          sim.keys.delete(code);
        }
      }
    }
  }, []);

  const toggleTouchControls = useCallback(() => {
    touchUserOverrodeRef.current = true;
    setTouchControlsEnabled((prev) => {
      const next = !prev;
      writeDormTouchPref(next);
      if (!next) {
        clearTouchMovementKeys();
        setEditingTouchLayout(false);
      }
      return next;
    });
  }, [clearTouchMovementKeys]);

  const openTouchLayoutEditor = useCallback(() => {
    touchUserOverrodeRef.current = true;
    writeDormTouchPref(true);
    setTouchControlsEnabled(true);
    setTopMenuOpen(false);
    clearTouchMovementKeys();
    setEditingTouchLayout(true);
  }, [clearTouchMovementKeys]);

  const resetCanvasPointerDrag = useCallback(() => {
    const ds = dragStateRef.current;
    const canvas = canvasRef.current;
    for (const pid of Array.from(ds.activePointers.keys())) {
      try {
        if (canvas?.hasPointerCapture?.(pid)) {
          canvas.releasePointerCapture(pid);
        }
      } catch {
        // Ignore capture release error
      }
    }
    ds.activePointers.clear();
    ds.primaryPointerId = null;
    ds.isDragging = false;
    ds.wasPinching = false;
    setIsPanningCanvas(false);
  }, []);

  useEffect(() => {
    const handleViewport = () => {
      if (!touchUserOverrodeRef.current) {
        const autoTouch = detectTouchOrCompactViewport();
        setTouchControlsEnabled(autoTouch);
        if (!autoTouch) clearTouchMovementKeys();
      }
    };
    const handleBlur = () => {
      kbDirKeysRef.current.clear();
      clearTouchMovementKeys();
      clearGamepadMovementKeys();
      simRef.current.keys.clear();
      resetCanvasPointerDrag();
    };
    const handleWindowPointerEnd = (e: PointerEvent) => {
      const canvas = canvasRef.current;
      if (canvas && e.target instanceof Node && canvas.contains(e.target)) {
        return;
      }
      const ds = dragStateRef.current;
      if (!ds.activePointers.has(e.pointerId) && ds.primaryPointerId !== e.pointerId) {
        return;
      }
      ds.activePointers.delete(e.pointerId);
      try {
        if (canvas?.hasPointerCapture?.(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore capture release error
      }
      if (ds.activePointers.size === 1) {
        const [[remId, remPt]] = Array.from(ds.activePointers.entries());
        ds.primaryPointerId = remId;
        ds.lastClientX = remPt.clientX;
        ds.lastClientY = remPt.clientY;
      } else if (ds.activePointers.size === 0) {
        ds.primaryPointerId = null;
        ds.isDragging = false;
        ds.wasPinching = false;
        setIsPanningCanvas(false);
      }
    };
    window.addEventListener('resize', handleViewport);
    window.addEventListener('orientationchange', handleViewport);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('pointerup', handleWindowPointerEnd, true);
    window.addEventListener('pointercancel', handleWindowPointerEnd, true);
    return () => {
      window.removeEventListener('resize', handleViewport);
      window.removeEventListener('orientationchange', handleViewport);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('pointerup', handleWindowPointerEnd, true);
      window.removeEventListener('pointercancel', handleWindowPointerEnd, true);
      kbDirKeysRef.current.clear();
      clearTouchMovementKeys();
      clearGamepadMovementKeys();
      resetCanvasPointerDrag();
    };
  }, [clearTouchMovementKeys, clearGamepadMovementKeys, resetCanvasPointerDrag]);

  useEffect(() => {
    if (!shopOpen) {
      shopBackdropDownRef.current = false;
    }
  }, [shopOpen]);

  useEffect(() => {
    if (!codexOpen) {
      codexBackdropDownRef.current = false;
    }
  }, [codexOpen]);

  useEffect(() => {
    if (!topMenuOpen) return;
    const handleOutside = (e: PointerEvent) => {
      if (e.button !== 0 || hasFreshExternalDialog()) return;
      if (topMenuRef.current && !topMenuRef.current.contains(e.target as Node)) {
        setTopMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', handleOutside);
    return () => {
      window.removeEventListener('pointerdown', handleOutside);
    };
  }, [topMenuOpen, hasFreshExternalDialog]);

  useEffect(() => {
    let prevExternalDialog = hasExternalDialog();
    return subscribeVisibleDialogs(() => {
      const nextExternalDialog = hasExternalDialog();
      if (!prevExternalDialog && nextExternalDialog) {
        kbDirKeysRef.current.clear();
        simRef.current.keys.clear();
        clearTouchMovementKeys();
        clearGamepadMovementKeys();
        resetCanvasPointerDrag();
      }
      prevExternalDialog = nextExternalDialog;
    });
  }, [hasExternalDialog, clearTouchMovementKeys, clearGamepadMovementKeys, resetCanvasPointerDrag]);

  useVisibilityPause(
    () => {
      if (
        simRef.current.phase === 'playing' &&
        !shopOpenRef.current &&
        !codexOpenRef.current &&
        !topMenuOpenRef.current &&
        !editingTouchLayoutRef.current &&
        !hasFreshExternalDialog() &&
        !isEmptyTileModalOpen(simRef.current)
      ) {
        kbDirKeysRef.current.clear();
        clearTouchMovementKeys();
        clearGamepadMovementKeys();
        simRef.current.keys.clear();
        setTopMenuOpen(true);
      }
    },
    true,
    { includeBlur: true }
  );

  // Lightweight React HUD snapshot synced ~10x/sec (canvas runs smoothly at 60 FPS!)
  const [hud, setHud] = useState({
    phase: 'lobby' as SimState['phase'],
    mode: 'classic' as LyingFlatMode,
    mapId: 'classic_dorm' as DormMapId,
    countdownSec: COUNTDOWN_DURATION_SEC,
    elapsedNightSec: 0,
    wave: 1,
    gold: 0,
    power: 0,
    goldPerSec: 0,
    bedGoldPerSec: 0,
    mineGoldPerSec: 0,
    mineCount: 0,
    consoleCount: 0,
    powerPerSec: 0,
    bedLevel: 1,
    doorLevel: 1,
    doorHp: 120,
    doorMaxHp: 120,
    playerRoomId: null as string | null,
    playerRoomName: '',
    inBed: false,
    aliveHumans: 7,
    minionsCount: 0,
    hunterLevel: 1,
    hunterHp: 280,
    hunterMaxHp: 280,
    hunterXp: 0,
    hunterXpToNext: 90,
    hunterXpPct: 0,
    hunterAttackingPlayer: false,
    hunterApproachingPlayer: false,
    hunterUpgradingSoon: false,
    hunterState: 'waiting' as DreamHunterState['state'],
    hunterEnragedSec: 0,
    hunterEnragedMs: 0,
    hunterRageCdSec: 0,
    hunterRageCdMs: 0,
    hunterShockCdSec: 0,
    hunterShockCdMs: 0,
    hunterRecallCdSec: 0,
    hunterRecallCdMs: 0,
    turretStunSec: 0,
    turretStunMs: 0,
    breachedRooms: 0,
    radarRooms: [] as RadarRoomSnap[],
    radarHunter: { tx: 16, ty: 11, active: false },
    radarMinions: [] as Array<{ id: string; tx: number; ty: number }>,
    radarCam: { x: 0, y: 0, w: MAP_COLS, h: MAP_ROWS },
    spectateTargets: [] as SpectateTargetSnap[],
    activeSpectateKey: 'self',
    activeSpectateLabel: '自己',
    zoom: DEFAULT_CAM_ZOOM,
    emergencyRepairCdSec: 0,
    emergencyRepairCdMs: 0,
    repairBoostMs: 0,
    repairStationCount: 0,
    hasEmptyTile: false,
    needsFirstTurretHint: false,
    selectedTile: null as { tx: number; ty: number } | null,
    selectedKind: null as 'empty' | 'bed' | 'door' | 'building' | null,
    selectedBuilding: null as DormBuilding | null,
    bannerText: '',
    bannerColor: '#fde047',
    victoryReason: '',
    rewardHoney: 0,
    totalPlayerDamage: 0,
    peakBedLevel: 1,
    peakDoorLevel: 1,
  });

  // Subscribe to Lying Flat BGM status & clean exit/unmount audio lifecycle
  useEffect(() => {
    isExitingRef.current = false;
    const unsub = lyingFlatBgm.subscribe((st) => setBgmStatus(st));
    return () => {
      isExitingRef.current = true;
      if (hotkeyToastTimerRef.current !== null) {
        window.clearTimeout(hotkeyToastTimerRef.current);
        hotkeyToastTimerRef.current = null;
      }
      unsub();
      lyingFlatBgm.stop(0.18);
      lyingFlatBgm.dispose();
      stopInstanceAmbient(0.3);
      setInstanceAmbientMuted(worldBgmEngine.getStatus().muted);
      pixelFxRef.current?.dispose();
      pixelFxRef.current = null;
      clearStaticDormMapCache();
      clearLyingFlatLightCanvas();
      clearCompositedBackdropCache();
      disposePixelcoreLightingResources();
    };
  }, []);

  // Procedural midnight dorm corridor ambient bed synced with Dorm BGM mute/externalMute/volume
  useEffect(() => {
    const ambientSilenced = Boolean(
      bgmStatus.muted || bgmStatus.externalMuted || bgmStatus.volume <= 0.001
    );
    setInstanceAmbientMuted(Boolean(bgmStatus.muted));
    syncInstanceAmbientVolume(bgmStatus.volume);
    if (ambientSilenced) {
      stopInstanceAmbient(0.15);
      return;
    }
    if (hud.phase !== 'lobby') {
      unlockInstanceAmbient();
    }
    const ambientScale = Math.min(1.15, Math.max(0, bgmStatus.volume * 1.15));
    startInstanceAmbient('dorm_corridor', ambientScale);
  }, [bgmStatus.muted, bgmStatus.externalMuted, bgmStatus.volume, hud.phase]);

  const syncHudNow = () => {
    const sim = simRef.current;
    const pRoom = sim.playerRoomId
      ? sim.rooms.find((r) => r.id === sim.playerRoomId) ?? null
      : null;
    const player = sim.occupants.find((o) => o.isPlayer);

    let bedGoldPerSec = 0;
    let mineGoldPerSec = 0;
    let mineCount = 0;
    let consoleCount = 0;
    let powerPerSec = 0;
    if (pRoom && player?.inBed) {
      bedGoldPerSec = getBedSpec(pRoom.bedLevel).goldPerSec;
      for (const b of pRoom.buildings) {
        if (b.kind === 'mine') {
          mineCount += 1;
          const mineRates = SPECIAL_BUILDINGS.mine.goldPerSecByLevel ?? [8, 24, 64];
          mineGoldPerSec += mineRates[Math.min(mineRates.length - 1, Math.max(0, b.level - 1))];
        }
        if (b.kind === 'console') {
          consoleCount += 1;
          powerPerSec +=
            getConsoleSpec(b.level).powerPerSec * (1 + shopRef.current.powerBoostLv * 0.12);
        }
      }
    }
    const goldPerSec = bedGoldPerSec + mineGoldPerSec;

    const hunterXpPct = Math.min(
      100,
      Math.round((sim.hunter.xp / Math.max(1, sim.hunter.xpToNext)) * 100)
    );
    const hunterUpgradingSoon = sim.hunter.state !== 'waiting' && hunterXpPct >= 75;
    let hunterAttackingPlayer = false;
    let hunterApproachingPlayer = false;
    if (pRoom && !pRoom.isBreached && sim.hunter.state !== 'waiting') {
      hunterAttackingPlayer =
        (sim.roomAttackMs[pRoom.id] ?? 0) > 0 ||
        (sim.hunter.state === 'attackDoor' && sim.hunter.targetRoomId === pRoom.id);
      if (!hunterAttackingPlayer && sim.hunter.state !== 'retreatHeal') {
        const pDoorPos = tileToWorldCenter(pRoom.doorTx, pRoom.doorTy);
        const hunterDistPx = Math.hypot(sim.hunter.x - pDoorPos.x, sim.hunter.y - pDoorPos.y);
        hunterApproachingPlayer =
          sim.hunter.targetRoomId === pRoom.id || hunterDistPx <= TILE_SIZE * 5.5;
      }
    }

    let selectedKind: 'empty' | 'bed' | 'door' | 'building' | null = null;
    let selectedBuilding: DormBuilding | null = null;
    if (pRoom && sim.selectedTile) {
      const { tx, ty } = sim.selectedTile;
      if (tx === pRoom.bedTx && ty === pRoom.bedTy) {
        selectedKind = 'bed';
      } else if (tx === pRoom.doorTx && ty === pRoom.doorTy) {
        selectedKind = 'door';
      } else {
        const b = pRoom.buildings.find((x) => x.tx === tx && x.ty === ty) ?? null;
        if (b) {
          selectedKind = 'building';
          selectedBuilding = { ...b };
        } else if (pRoom.tiles.some((t) => t.tx === tx && t.ty === ty)) {
          selectedKind = 'empty';
        }
      }
    }

    const aliveHumans = sim.occupants.filter((o) => o.alive && !o.isMinion).length;
    const minionsCount = sim.occupants.filter((o) => o.isMinion).length;
    const breachedRooms = sim.rooms.filter((r) => r.isBreached).length;

    const radarRooms: RadarRoomSnap[] = sim.rooms.map((r) => {
      let minTx = r.bedTx;
      let maxTx = r.bedTx;
      let minTy = r.bedTy;
      let maxTy = r.bedTy;
      for (const t of r.tiles) {
        if (t.tx < minTx) minTx = t.tx;
        if (t.tx > maxTx) maxTx = t.tx;
        if (t.ty < minTy) minTy = t.ty;
        if (t.ty > maxTy) maxTy = t.ty;
      }
      const underAttack = (sim.roomAttackMs[r.id] ?? 0) > 0 && !r.isBreached;
      const status: RadarRoomSnap['status'] = r.isBreached
        ? 'breached'
        : underAttack
          ? 'attack'
          : r.id === sim.playerRoomId
            ? 'player'
            : r.ownerId
              ? 'ai'
              : 'empty';
      return {
        id: r.id,
        code: getRoomCodeLabel(r.id, r.name),
        name: r.name,
        minTx,
        minTy,
        w: maxTx - minTx + 1,
        h: maxTy - minTy + 1,
        cx: ((minTx + maxTx + 1) / 2) * TILE_SIZE,
        cy: ((minTy + maxTy + 1) / 2) * TILE_SIZE,
        status,
      };
    });

    const radarMinions = sim.occupants
      .filter((o) => o.isMinion && o.alive)
      .map((o) => ({
        id: o.id,
        tx: o.x / TILE_SIZE,
        ty: o.y / TILE_SIZE,
      }));

    const { visW, visH } = getVisibleCanvasSize();
    const viewTilesW = visW / (TILE_SIZE * Math.max(MIN_CAM_ZOOM, sim.zoom));
    const viewTilesH = visH / (TILE_SIZE * Math.max(MIN_CAM_ZOOM, sim.zoom));

    const spectateTargets: SpectateTargetSnap[] = [];
    if (sim.mode !== 'hunter') {
      spectateTargets.push({
        id: 'self',
        kind: 'self',
        label: '自己',
        status: 'self',
        roomName: pRoom?.name,
      });
    }
    for (const occ of sim.occupants) {
      if (occ.isPlayer) continue;
      const rm = occ.roomId ? sim.rooms.find((r) => r.id === occ.roomId) : null;
      const underAtk = Boolean(rm && (sim.roomAttackMs[rm.id] ?? 0) > 0 && !rm.isBreached);
      spectateTargets.push({
        id: occ.id,
        kind: 'occupant',
        label: occ.name.slice(0, 4),
        status: !occ.alive
          ? 'dead'
          : occ.isMinion
            ? 'minion'
            : underAtk
              ? 'underAttack'
              : occ.inBed
                ? 'inBed'
                : 'hunting',
        roomName: rm?.name,
      });
    }
    spectateTargets.push({
      id: 'hunter',
      kind: 'hunter',
      label: `Lv.${sim.hunter.level}猛鬼`,
      status: 'hunter',
    });

    const activeSpectateKey =
      sim.cameraTarget.kind === 'occupant'
        ? sim.cameraTarget.id
        : sim.cameraTarget.kind === 'hunter'
          ? 'hunter'
          : sim.cameraTarget.kind === 'free'
            ? 'free'
            : 'self';
    const activeSpectateLabel =
      sim.cameraTarget.kind === 'hunter'
        ? `Lv.${sim.hunter.level} 猎梦者`
        : sim.cameraTarget.kind === 'occupant'
          ? (() => {
              const o = sim.occupants.find((x) => x.id === (sim.cameraTarget as { kind: 'occupant'; id: string }).id);
              return o ? (o.isMinion ? `伥鬼 ${o.name}` : o.name) : '舍友';
            })()
          : sim.cameraTarget.kind === 'free'
            ? '自由视野'
            : '自己宿舍';

    if (pRoom) {
      sim.peakBedLevel = Math.max(sim.peakBedLevel, pRoom.bedLevel);
      sim.peakDoorLevel = Math.max(sim.peakDoorLevel, pRoom.doorLevel);
    }

    const needsFirstTurretHint = Boolean(
      sim.mode !== 'hunter' &&
        pRoom &&
        player?.inBed &&
        !pRoom.isBreached &&
        pRoom.gold >= 8 &&
        !pRoom.buildings.some((b) => OFFENSIVE_TURRET_KINDS.has(b.kind))
    );

    const nextHud = {
      phase: sim.phase,
      mode: sim.mode,
      mapId: sim.mapId,
      countdownSec: Math.ceil(Math.max(0, sim.countdownSec)),
      elapsedNightSec: Math.floor(sim.elapsedNightSec),
      wave: sim.wave,
      gold: pRoom ? Math.floor(pRoom.gold) : 0,
      power: pRoom ? Math.floor(pRoom.power) : 0,
      goldPerSec: Math.round(goldPerSec * 10) / 10,
      bedGoldPerSec: Math.round(bedGoldPerSec * 10) / 10,
      mineGoldPerSec: Math.round(mineGoldPerSec * 10) / 10,
      mineCount,
      consoleCount,
      powerPerSec: Math.round(powerPerSec * 10) / 10,
      bedLevel: pRoom?.bedLevel ?? 1,
      doorLevel: pRoom?.doorLevel ?? 1,
      doorHp: Math.max(0, Math.ceil(pRoom?.doorHp ?? 0)),
      doorMaxHp: Math.ceil(pRoom?.doorMaxHp ?? 120),
      playerRoomId: sim.playerRoomId,
      playerRoomName: pRoom?.name ?? '',
      inBed: Boolean(player?.inBed),
      aliveHumans,
      minionsCount,
      hunterLevel: sim.hunter.level,
      hunterHp: Math.max(0, Math.ceil(sim.hunter.hp)),
      hunterMaxHp: Math.ceil(sim.hunter.maxHp),
      hunterXp: Math.floor(sim.hunter.xp),
      hunterXpToNext: Math.ceil(sim.hunter.xpToNext),
      hunterXpPct,
      hunterAttackingPlayer,
      hunterApproachingPlayer,
      hunterUpgradingSoon,
      hunterState: sim.hunter.state,
      hunterEnragedSec: Math.ceil(Math.max(0, sim.hunter.enragedMs) / 1000),
      hunterEnragedMs: quantizeHudMs(Math.max(0, sim.hunter.enragedMs)),
      hunterRageCdSec: Math.ceil(Math.max(0, sim.hunterRageCdMs) / 1000),
      hunterRageCdMs: quantizeHudMs(Math.max(0, sim.hunterRageCdMs)),
      hunterShockCdSec: Math.ceil(Math.max(0, sim.hunter.shockCdMs) / 1000),
      hunterShockCdMs: quantizeHudMs(Math.max(0, sim.hunter.shockCdMs)),
      hunterRecallCdSec: Math.ceil(Math.max(0, sim.hunterRecallCdMs) / 1000),
      hunterRecallCdMs: quantizeHudMs(Math.max(0, sim.hunterRecallCdMs)),
      turretStunSec: Math.ceil(Math.max(0, sim.turretStunMs) / 1000),
      turretStunMs: quantizeHudMs(Math.max(0, sim.turretStunMs)),
      breachedRooms,
      radarRooms,
      radarHunter: {
        tx: sim.hunter.x / TILE_SIZE,
        ty: sim.hunter.y / TILE_SIZE,
        active: sim.hunter.state !== 'waiting',
      },
      radarMinions,
      radarCam: {
        x: Math.max(0, Math.min(MAP_COLS - viewTilesW, sim.camX / TILE_SIZE - viewTilesW / 2)),
        y: Math.max(0, Math.min(MAP_ROWS - viewTilesH, sim.camY / TILE_SIZE - viewTilesH / 2)),
        w: Math.min(MAP_COLS, viewTilesW),
        h: Math.min(MAP_ROWS, viewTilesH),
      },
      spectateTargets,
      activeSpectateKey,
      activeSpectateLabel,
      zoom: sim.zoom,
      emergencyRepairCdSec: Math.ceil(Math.max(0, sim.emergencyRepairCdMs) / 1000),
      emergencyRepairCdMs: quantizeHudMs(Math.max(0, sim.emergencyRepairCdMs)),
      repairBoostMs: quantizeHudMs(Math.max(0, pRoom?.repairBoostMs ?? 0)),
      repairStationCount: pRoom ? pRoom.buildings.filter((b) => b.kind === 'repair').length : 0,
      hasEmptyTile: pRoom
        ? pRoom.tiles.some((t) => !pRoom.buildings.some((b) => b.tx === t.tx && b.ty === t.ty))
        : false,
      needsFirstTurretHint,
      selectedTile: sim.selectedTile ? { ...sim.selectedTile } : null,
      selectedKind,
      selectedBuilding,
      bannerText: sim.bannerMsg?.text ?? '',
      bannerColor: sim.bannerMsg?.color ?? '#fde047',
      victoryReason: sim.victoryReason,
      rewardHoney: sim.rewardHoney,
      totalPlayerDamage: Math.round(sim.totalPlayerDamage),
      peakBedLevel: sim.peakBedLevel,
      peakDoorLevel: sim.peakDoorLevel,
    };
    setHud((prev) => {
      if (
        prev.phase !== nextHud.phase ||
        prev.mode !== nextHud.mode ||
        prev.mapId !== nextHud.mapId ||
        prev.countdownSec !== nextHud.countdownSec ||
        prev.elapsedNightSec !== nextHud.elapsedNightSec ||
        prev.wave !== nextHud.wave ||
        prev.gold !== nextHud.gold ||
        prev.power !== nextHud.power ||
        prev.goldPerSec !== nextHud.goldPerSec ||
        prev.bedGoldPerSec !== nextHud.bedGoldPerSec ||
        prev.mineGoldPerSec !== nextHud.mineGoldPerSec ||
        prev.mineCount !== nextHud.mineCount ||
        prev.consoleCount !== nextHud.consoleCount ||
        prev.powerPerSec !== nextHud.powerPerSec ||
        prev.bedLevel !== nextHud.bedLevel ||
        prev.doorLevel !== nextHud.doorLevel ||
        prev.doorHp !== nextHud.doorHp ||
        prev.doorMaxHp !== nextHud.doorMaxHp ||
        prev.playerRoomId !== nextHud.playerRoomId ||
        prev.playerRoomName !== nextHud.playerRoomName ||
        prev.inBed !== nextHud.inBed ||
        prev.aliveHumans !== nextHud.aliveHumans ||
        prev.minionsCount !== nextHud.minionsCount ||
        prev.hunterLevel !== nextHud.hunterLevel ||
        prev.hunterHp !== nextHud.hunterHp ||
        prev.hunterMaxHp !== nextHud.hunterMaxHp ||
        prev.hunterXp !== nextHud.hunterXp ||
        prev.hunterXpToNext !== nextHud.hunterXpToNext ||
        prev.hunterXpPct !== nextHud.hunterXpPct ||
        prev.hunterAttackingPlayer !== nextHud.hunterAttackingPlayer ||
        prev.hunterApproachingPlayer !== nextHud.hunterApproachingPlayer ||
        prev.hunterUpgradingSoon !== nextHud.hunterUpgradingSoon ||
        prev.hunterState !== nextHud.hunterState ||
        prev.hunterEnragedSec !== nextHud.hunterEnragedSec ||
        prev.hunterEnragedMs !== nextHud.hunterEnragedMs ||
        prev.hunterRageCdSec !== nextHud.hunterRageCdSec ||
        prev.hunterRageCdMs !== nextHud.hunterRageCdMs ||
        prev.hunterShockCdSec !== nextHud.hunterShockCdSec ||
        prev.hunterShockCdMs !== nextHud.hunterShockCdMs ||
        prev.hunterRecallCdSec !== nextHud.hunterRecallCdSec ||
        prev.hunterRecallCdMs !== nextHud.hunterRecallCdMs ||
        prev.turretStunSec !== nextHud.turretStunSec ||
        prev.turretStunMs !== nextHud.turretStunMs ||
        prev.breachedRooms !== nextHud.breachedRooms ||
        prev.activeSpectateKey !== nextHud.activeSpectateKey ||
        prev.activeSpectateLabel !== nextHud.activeSpectateLabel ||
        prev.zoom !== nextHud.zoom ||
        prev.emergencyRepairCdSec !== nextHud.emergencyRepairCdSec ||
        prev.emergencyRepairCdMs !== nextHud.emergencyRepairCdMs ||
        prev.repairBoostMs !== nextHud.repairBoostMs ||
        prev.repairStationCount !== nextHud.repairStationCount ||
        prev.hasEmptyTile !== nextHud.hasEmptyTile ||
        prev.needsFirstTurretHint !== nextHud.needsFirstTurretHint ||
        prev.selectedKind !== nextHud.selectedKind ||
        prev.bannerText !== nextHud.bannerText ||
        prev.bannerColor !== nextHud.bannerColor ||
        prev.victoryReason !== nextHud.victoryReason ||
        prev.rewardHoney !== nextHud.rewardHoney ||
        prev.totalPlayerDamage !== nextHud.totalPlayerDamage ||
        prev.peakBedLevel !== nextHud.peakBedLevel ||
        prev.peakDoorLevel !== nextHud.peakDoorLevel
      ) {
        return nextHud;
      }
      if (
        (prev.selectedTile === null) !== (nextHud.selectedTile === null) ||
        (prev.selectedTile &&
          nextHud.selectedTile &&
          (prev.selectedTile.tx !== nextHud.selectedTile.tx ||
            prev.selectedTile.ty !== nextHud.selectedTile.ty))
      ) {
        return nextHud;
      }
      if (
        (prev.selectedBuilding === null) !== (nextHud.selectedBuilding === null) ||
        (prev.selectedBuilding &&
          nextHud.selectedBuilding &&
          (prev.selectedBuilding.id !== nextHud.selectedBuilding.id ||
            prev.selectedBuilding.kind !== nextHud.selectedBuilding.kind ||
            prev.selectedBuilding.level !== nextHud.selectedBuilding.level ||
            prev.selectedBuilding.tx !== nextHud.selectedBuilding.tx ||
            prev.selectedBuilding.ty !== nextHud.selectedBuilding.ty))
      ) {
        return nextHud;
      }
      if (
        prev.radarHunter.active !== nextHud.radarHunter.active ||
        Math.round(prev.radarHunter.tx * 4) !== Math.round(nextHud.radarHunter.tx * 4) ||
        Math.round(prev.radarHunter.ty * 4) !== Math.round(nextHud.radarHunter.ty * 4)
      ) {
        return nextHud;
      }
      if (
        Math.round(prev.radarCam.x * 4) !== Math.round(nextHud.radarCam.x * 4) ||
        Math.round(prev.radarCam.y * 4) !== Math.round(nextHud.radarCam.y * 4) ||
        Math.round(prev.radarCam.w * 4) !== Math.round(nextHud.radarCam.w * 4) ||
        Math.round(prev.radarCam.h * 4) !== Math.round(nextHud.radarCam.h * 4)
      ) {
        return nextHud;
      }
      if (prev.radarRooms.length !== nextHud.radarRooms.length) return nextHud;
      for (let i = 0; i < prev.radarRooms.length; i++) {
        const a = prev.radarRooms[i];
        const b = nextHud.radarRooms[i];
        if (a.id !== b.id || a.status !== b.status) return nextHud;
      }
      if (prev.radarMinions.length !== nextHud.radarMinions.length) return nextHud;
      for (let i = 0; i < prev.radarMinions.length; i++) {
        const a = prev.radarMinions[i];
        const b = nextHud.radarMinions[i];
        if (
          a.id !== b.id ||
          Math.round(a.tx * 4) !== Math.round(b.tx * 4) ||
          Math.round(a.ty * 4) !== Math.round(b.ty * 4)
        ) {
          return nextHud;
        }
      }
      if (prev.spectateTargets.length !== nextHud.spectateTargets.length) return nextHud;
      for (let i = 0; i < prev.spectateTargets.length; i++) {
        const a = prev.spectateTargets[i];
        const b = nextHud.spectateTargets[i];
        if (
          a.id !== b.id ||
          a.status !== b.status ||
          a.label !== b.label ||
          a.roomName !== b.roomName
        ) {
          return nextHud;
        }
      }
      return prev;
    });
  };

  useEffect(() => {
    const onSaveSlotChanged = () => {
      const fresh = loadLyingFlatSave();
      shopRef.current = fresh;
      setShop(fresh);
      refreshMapMastery();
      kbDirKeysRef.current.clear();
      clearTouchMovementKeys();
      clearGamepadMovementKeys();
      simRef.current.keys.clear();
      resetCanvasPointerDrag();
      matchRecordedRef.current = false;
      matchEndedAtMsRef.current = 0;
      setHoveredBuildKind(null);
      shopBackdropDownRef.current = false;
      codexBackdropDownRef.current = false;
      setShopOpen(false);
      setCodexOpen(false);
      setTopMenuOpen(false);
      setEditingTouchLayout(false);
      setHotkeyToast(null);
      if (hotkeyToastTimerRef.current !== null) {
        window.clearTimeout(hotkeyToastTimerRef.current);
        hotkeyToastTimerRef.current = null;
      }
      lyingFlatBgm.stop(0.25);
      stopInstanceAmbient(0.25);
      resetPixelFx();
      simRef.current = createFreshSimulation(
        characterRef.current,
        fresh,
        modeRef.current,
        'lobby',
        selectedMapIdRef.current
      );
      syncHudNow();
    };
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    return () => window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshMapMastery]);

  const spawnPopup = (x: number, y: number, text: string, color: string, scale = 1) => {
    const sim = simRef.current;
    if (sim.popups.length > 40) sim.popups.shift();
    sim.popups.push({
      id: `pop_${sim.uidSeq++}`,
      x,
      y,
      vy: -26,
      text,
      color,
      scale,
      lifeMs: 950,
      maxLifeMs: 950,
    });
  };

  const spawnParticles = (
    x: number,
    y: number,
    color: string,
    count: number,
    speed = 70,
    shape: LyingFlatParticle['shape'] = 'square'
  ) => {
    const sim = simRef.current;
    const cap = Math.max(0, 120 - sim.particles.length);
    const n = Math.min(count, cap);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.4 + Math.random() * 0.8);
      sim.particles.push({
        id: `pt_${sim.uidSeq++}`,
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: 3 + Math.floor(Math.random() * 3),
        color,
        alpha: 1,
        lifeMs: 360 + Math.random() * 260,
        maxLifeMs: 620,
        gravity: 35,
        shape,
      });
    }
  };

  const setBanner = (text: string, color = '#fde047', ttlMs = 3400) => {
    simRef.current.bannerMsg = { text, color, ttlMs };
  };

  const spawnUpgradeFlashRing = (tx: number, ty: number, color = '#fde047') => {
    const sim = simRef.current;
    if (sim.upgradeRings.length >= MAX_UPGRADE_FLASH_RINGS) {
      sim.upgradeRings.shift();
    }
    sim.upgradeRings.push({
      tx,
      ty,
      lifeMs: 420,
      maxLifeMs: 420,
      color,
    });
  };

  const spawnUpgradeSparkle = (
    tx: number,
    ty: number,
    accentHex = '#facc15',
    durationMs = UPGRADE_SPARKLE_LIFETIME_MS
  ) => {
    const pos = tileToWorldCenter(tx, ty);
    const list = upgradeSparklesRef.current;
    if (list.length >= MAX_UPGRADE_SPARKLE_PINGS) {
      list.shift();
    }
    list.push({
      x: pos.x,
      y: pos.y,
      ageMs: 0,
      durationMs,
      accentHex,
    });
  };

  const triggerHunterMilestoneBanner = (level: number) => {
    const sim = simRef.current;
    if (level !== 3 && level !== 5 && level < 8) return;
    if (level === 3) {
      sim.hunterBanner = {
        level,
        title: '◆ 猎梦者狂暴进化 LV.3',
        subtitle: '血爪狂暴开启 · 攻速大幅飙升!',
        accent: '#fb923c',
        lifeMs: HUNTER_ENRAGE_BANNER_MS,
        maxLifeMs: HUNTER_ENRAGE_BANNER_MS,
      };
    } else if (level === 5) {
      sim.hunterBanner = {
        level,
        title: '★ 猎梦者暗影觉醒 LV.5',
        subtitle: '解锁震慑咆哮 · 全图炮台将被瘫痪!',
        accent: '#e879f9',
        lifeMs: HUNTER_ENRAGE_BANNER_MS,
        maxLifeMs: HUNTER_ENRAGE_BANNER_MS,
      };
    } else {
      sim.hunterBanner = {
        level,
        title: `★ 终极猎梦者降临 LV.${level}`,
        subtitle: '极危梦魇压境 · 房门承伤极限警报!',
        accent: '#f43f5e',
        lifeMs: HUNTER_ENRAGE_BANNER_MS,
        maxLifeMs: HUNTER_ENRAGE_BANNER_MS,
      };
    }
    if (!lyingFlatBgm.getStatus().externalMuted) {
      try {
        soundEngine.playBossRoar();
      } catch {
        // ignore WebAudio unlock edge cases
      }
    }
  };

  const claimRoomAndSleep = (occ: DormOccupant, room: DormRoomState) => {
    const sim = simRef.current;
    if (room.ownerId && room.ownerId !== occ.id) return false;
    room.ownerId = occ.id;
    room.doorClosed = true;
    occ.roomId = room.id;
    occ.targetRoomId = room.id;
    occ.inBed = true;
    sim.aiRoomPaths.delete(occ.id);
    const bedPos = tileToWorldCenter(room.bedTx, room.bedTy);
    occ.x = bedPos.x;
    occ.y = bedPos.y;

    // Relocate Dream Hunter outside if it was standing inside this newly closed room
    if (sim.hunter.state !== 'waiting') {
      const ht = worldToTile(sim.hunter.x, sim.hunter.y);
      if (findRoomContainingTile(sim.rooms, ht.tx, ht.ty)?.id === room.id) {
        const outT = getDoorOutsideTile(room);
        const outPos = tileToWorldCenter(outT.tx, outT.ty);
        sim.hunter.x = outPos.x;
        sim.hunter.y = outPos.y;
        sim.hunter.path = [];
      }
    }

    // Also eject any other unclaimed occupant (including survivor player) standing inside the newly locked room
    for (const other of sim.occupants) {
      if (other.id === occ.id || !other.alive || other.inBed || other.isMinion) continue;
      const ot = worldToTile(other.x, other.y);
      if (findRoomContainingTile(sim.rooms, ot.tx, ot.ty)?.id === room.id) {
        const outT = getDoorOutsideTile(room);
        const outPos = tileToWorldCenter(outT.tx, outT.ty);
        other.x = outPos.x;
        other.y = outPos.y;
        if (other.isPlayer) {
          sim.playerPath = [];
          sim.playerTargetRoomId = null;
          showHotkeyToast(`【${room.name}】已被舍友抢先锁门，快换一间！`, 'warn', 2100);
        } else {
          sim.aiRoomPaths.delete(other.id);
        }
        if (other.targetRoomId === room.id) {
          other.targetRoomId = null;
        }
      }
    }

    if (occ.isPlayer) {
      const doorArmorMult = sim.mode === 'hunter' ? 1 : 1 + shopRef.current.doorArmorLv * 0.1;
      const baseDoorMaxHp = getDoorSpec(room.doorLevel).maxHp;
      const nextDoorMaxHp = Math.round(baseDoorMaxHp * doorArmorMult);
      if (nextDoorMaxHp !== room.doorMaxHp) {
        const hpRatio =
          room.doorMaxHp > 0 ? Math.min(1, Math.max(0, room.doorHp / room.doorMaxHp)) : 1;
        room.doorMaxHp = nextDoorMaxHp;
        room.doorHp =
          room.doorHp > 0
            ? Math.min(nextDoorMaxHp, Math.max(1, Math.round(nextDoorMaxHp * hpRatio)))
            : 0;
      }
      const bonus = 16 + shopRef.current.startGoldLv * 25;
      const bonusPower = shopRef.current.startPowerLv * 4;
      room.gold += bonus;
      if (bonusPower > 0) {
        room.power += bonusPower;
      }
      sim.playerRoomId = room.id;
      sim.playerTargetRoomId = null;
      sim.playerPath = [];
      sim.peakBedLevel = Math.max(sim.peakBedLevel, room.bedLevel);
      sim.peakDoorLevel = Math.max(sim.peakDoorLevel, room.doorLevel);
      sim.cameraTarget = { kind: 'self' };
      const doorPos = tileToWorldCenter(room.doorTx, room.doorTy);
      const clampedBed = clampCameraToBounds(
        (bedPos.x + doorPos.x) * 0.5,
        (bedPos.y + doorPos.y) * 0.5,
        sim.zoom
      );
      sim.camX = clampedBed.x;
      sim.camY = clampedBed.y;
      lyingFlatBgm.playBuild();
      lyingFlatBgm.setMood('dorm');
      spawnPopup(
        bedPos.x,
        bedPos.y - 16,
        `已躺平！+${bonus}G${bonusPower > 0 ? ` +${bonusPower}电` : ''}`,
        '#fde047',
        1.15
      );
      setBanner(
        `已入驻【${room.name}】(${room.tiles.length}格)${bonusPower > 0 ? ` · 开局附赠 +${bonusPower}电` : ''}！点击床铺/房门/空地开始发育！`,
        '#86efac',
        4200
      );
    } else {
      room.gold += 16;
    }
    return true;
  };

  const handleSelectMap = (nextMapId: DormMapId) => {
    setSelectedMapId(nextMapId);
    selectedMapIdRef.current = nextMapId;
    if (simRef.current.phase === 'lobby') {
      kbDirKeysRef.current.clear();
      clearTouchMovementKeys();
      clearGamepadMovementKeys();
      resetPixelFx();
      simRef.current = createFreshSimulation(
        characterRef.current,
        shopRef.current,
        modeRef.current,
        'lobby',
        nextMapId
      );
      syncHudNow();
    }
  };

  const startGame = (chosenMode: LyingFlatMode) => {
    lyingFlatBgm.unlock();
    lyingFlatBgm.setMood('countdown');
    kbDirKeysRef.current.clear();
    clearTouchMovementKeys();
    clearGamepadMovementKeys();
    resetPixelFx();
    matchRecordedRef.current = false;
    matchEndedAtMsRef.current = 0;
    setHoveredBuildKind(null);
    setCameraDockCollapsed(true);
    setMode(chosenMode);
    modeRef.current = chosenMode;
    setShopOpen(false);
    setCodexOpen(false);
    setHotkeyToast(null);
    if (hotkeyToastTimerRef.current !== null) {
      window.clearTimeout(hotkeyToastTimerRef.current);
      hotkeyToastTimerRef.current = null;
    }
    simRef.current = createFreshSimulation(
      characterRef.current,
      shopRef.current,
      chosenMode,
      'playing',
      selectedMapIdRef.current
    );
    syncHudNow();
  };

  const handleQuickClaimNearestRoom = () => {
    const sim = simRef.current;
    if (sim.phase !== 'playing') return;
    const player = sim.occupants.find((o) => o.isPlayer);
    if (!player || player.inBed || !player.alive) return;

    // Pick best unclaimed room (prefer bottom-wing door-up larger rooms or nearest!)
    const unclaimed = sim.rooms.filter((r) => !r.ownerId && !r.isBreached);
    if (unclaimed.length === 0) return;

    if (sim.countdownSec > 0) {
      unclaimed.sort((a, b) => {
        const ca = tileToWorldCenter(a.bedTx, a.bedTy);
        const cb = tileToWorldCenter(b.bedTx, b.bedTy);
        const da = Math.hypot(ca.x - player.x, ca.y - player.y) - a.tiles.length * 16;
        const db = Math.hypot(cb.x - player.x, cb.y - player.y) - b.tiles.length * 16;
        return da - db;
      });
      const best = unclaimed[0];
      claimRoomAndSleep(player, best);
      syncHudNow();
      return;
    }

    // Countdown already ended: forbid cross-wall instant teleport; BFS pathfind into nearest reachable room!
    unclaimed.sort((a, b) => {
      const ca = tileToWorldCenter(a.bedTx, a.bedTy);
      const cb = tileToWorldCenter(b.bedTx, b.bedTy);
      return (
        Math.hypot(ca.x - player.x, ca.y - player.y) -
        Math.hypot(cb.x - player.x, cb.y - player.y)
      );
    });
    const curT = worldToTile(player.x, player.y);
    for (const candidate of unclaimed) {
      if (curT.tx === candidate.bedTx && curT.ty === candidate.bedTy) {
        claimRoomAndSleep(player, candidate);
        syncHudNow();
        return;
      }
      const path = findTilePath(
        sim.grid,
        curT.tx,
        curT.ty,
        candidate.bedTx,
        candidate.bedTy,
        getOpenDoorsForMove(sim.rooms, curT, candidate)
      );
      if (path.length > 0) {
        sim.playerPath = path;
        sim.playerTargetRoomId = candidate.id;
        showHotkeyToast('倒计时已结束，正在全速奔向最近空宿舍！', 'warn', 2200);
        setBanner(`倒计时已结束！正在全速奔向【${candidate.name}】！`, '#fde047', 2400);
        syncHudNow();
        return;
      }
    }
    showHotkeyToast('附近暂无可达空宿舍，请小心走位撤离！', 'warn', 2000);
    syncHudNow();
  };

  // ---- Player Upgrade & Build Actions ----
  const handleUpgradeBed = () => {
    const sim = simRef.current;
    const clearedBuildPause = Boolean(sim.selectedTile && isEmptyTileModalOpen(sim));
    if (clearedBuildPause) {
      sim.selectedTile = null;
      setHoveredBuildKind(null);
    }
    const room = sim.rooms.find((r) => r.id === sim.playerRoomId);
    if (sim.phase !== 'playing' || !room || room.isBreached) {
      if (clearedBuildPause) syncHudNow();
      return;
    }
    if (room.bedLevel >= MAX_BED_LEVEL) {
      showHotkeyToast(`床铺已达当前最高等级 (Lv.${room.bedLevel})`, 'max', 1800);
      if (clearedBuildPause) syncHudNow();
      return;
    }
    const next = getNextBedSpec(room.bedLevel);
    if (!next) {
      showHotkeyToast('床铺已达当前最高等级', 'max', 1800);
      if (clearedBuildPause) syncHudNow();
      return;
    }
    if (room.gold < next.costGold || room.power < next.costPower) {
      const lackGold = Math.max(0, next.costGold - Math.floor(room.gold));
      const lackPower = Math.max(0, next.costPower - Math.floor(room.power));
      const lackMsg =
        lackGold > 0 && lackPower > 0
          ? `资源不足，升级床铺还差 ${lackGold} · ${lackPower}`
          : lackGold > 0
            ? `金币不足，升级床铺还差 ${lackGold}`
            : `电力不足，升级床铺还差 ${lackPower}`;
      showHotkeyToast(lackMsg, 'warn', 2100);
      syncHudNow();
      return;
    }
    room.gold -= next.costGold;
    room.power -= next.costPower;
    room.bedLevel = next.level;
    const pos = tileToWorldCenter(room.bedTx, room.bedTy);
    lyingFlatBgm.playDoorUpgrade();
    spawnUpgradeFlashRing(room.bedTx, room.bedTy, '#fde047');
    spawnUpgradeSparkle(room.bedTx, room.bedTy, '#facc15');
    getPixelFx().spawn('collect_burst', pos.x, pos.y + 14, {
      scale: 0.52,
      palette: 'gold',
      speed: 1.25,
    });
    spawnParticles(pos.x, pos.y, '#fde047', 12, 75, 'spark');
    spawnPopup(pos.x, pos.y - 16, `Lv.${next.level} (+${next.goldPerSec}/s)`, '#fde047', 1.1);
    const costLabel = `-${next.costGold}G${next.costPower > 0 ? ` -${next.costPower}电` : ''}`;
    showHotkeyToast(`升级成功 Lv.${next.level} (${costLabel})`, 'success', 1900);
    syncHudNow();
  };

  const handleUpgradeDoor = () => {
    const sim = simRef.current;
    const clearedBuildPause = Boolean(sim.selectedTile && isEmptyTileModalOpen(sim));
    if (clearedBuildPause) {
      sim.selectedTile = null;
      setHoveredBuildKind(null);
    }
    const room = sim.rooms.find((r) => r.id === sim.playerRoomId);
    if (sim.phase !== 'playing' || !room || room.isBreached) {
      if (clearedBuildPause) syncHudNow();
      return;
    }
    if (room.doorLevel >= MAX_DOOR_LEVEL) {
      showHotkeyToast(`铁门已达当前最高等级 (Lv.${room.doorLevel})`, 'max', 1800);
      if (clearedBuildPause) syncHudNow();
      return;
    }
    const next = getNextDoorSpec(room.doorLevel);
    if (!next) {
      showHotkeyToast('铁门已达当前最高等级', 'max', 1800);
      if (clearedBuildPause) syncHudNow();
      return;
    }
    if (room.gold < next.costGold || room.power < next.costPower) {
      const lackGold = Math.max(0, next.costGold - Math.floor(room.gold));
      const lackPower = Math.max(0, next.costPower - Math.floor(room.power));
      const lackMsg =
        lackGold > 0 && lackPower > 0
          ? `资源不足，升级铁门还差 ${lackGold} · ${lackPower}`
          : lackGold > 0
            ? `金币不足，升级铁门还差 ${lackGold}`
            : `电力不足，升级铁门还差 ${lackPower}`;
      showHotkeyToast(lackMsg, 'warn', 2100);
      syncHudNow();
      return;
    }
    room.gold -= next.costGold;
    room.power -= next.costPower;
    room.doorLevel = next.level;
    const armorMult = 1 + shopRef.current.doorArmorLv * 0.1;
    room.doorMaxHp = Math.round(next.maxHp * armorMult);
    room.doorHp = room.doorMaxHp; // Authentic mechanic: upgrading door restores 100% HP!
    const pos = tileToWorldCenter(room.doorTx, room.doorTy);
    lyingFlatBgm.playDoorUpgrade();
    spawnUpgradeFlashRing(room.doorTx, room.doorTy, '#fde047');
    spawnUpgradeSparkle(room.doorTx, room.doorTy, '#38bdf8');
    getPixelFx().spawn('collect_burst', pos.x, pos.y + 14, {
      scale: 0.54,
      palette: 'gold',
      speed: 1.25,
    });
    getPixelFx().spawn('heal', pos.x, pos.y + 16, {
      scale: 0.5,
      palette: 'heal',
      speed: 1.3,
    });
    spawnParticles(pos.x, pos.y, '#38bdf8', 14, 80, 'spark');
    spawnPopup(pos.x, pos.y - 14, `${next.name} 满血!`, '#7dd3fc', 1.12);
    const costLabel = `-${next.costGold}G${next.costPower > 0 ? ` -${next.costPower}电` : ''}`;
    showHotkeyToast(`升级成功 Lv.${next.level} (${costLabel}) · 满血!`, 'success', 1900);
    syncHudNow();
  };

  const handleEmergencyRepair = () => {
    const sim = simRef.current;
    const clearedBuildPause = Boolean(sim.selectedTile && isEmptyTileModalOpen(sim));
    if (clearedBuildPause) {
      sim.selectedTile = null;
      setHoveredBuildKind(null);
    }
    const room = sim.rooms.find((r) => r.id === sim.playerRoomId);
    if (
      sim.phase !== 'playing' ||
      !room ||
      room.isBreached ||
      sim.emergencyRepairCdMs > 0 ||
      Math.ceil(room.doorHp) >= Math.ceil(room.doorMaxHp)
    ) {
      if (clearedBuildPause) syncHudNow();
      return;
    }
    sim.emergencyRepairCdMs = EMERGENCY_REPAIR_CD_MS;
    room.repairBoostMs = 4200;
    const healAmt = Math.round(room.doorMaxHp * 0.28);
    room.doorHp = Math.min(room.doorMaxHp, room.doorHp + healAmt);
    const pos = tileToWorldCenter(room.doorTx, room.doorTy);
    lyingFlatBgm.playBuild();
    getPixelFx().spawn('heal', pos.x, pos.y + 16, {
      scale: 0.6,
      palette: 'heal',
      speed: 1.2,
    });
    spawnParticles(pos.x, pos.y, '#4ade80', 14, 70, 'circle');
    spawnPopup(pos.x, pos.y - 16, `紧急抢修 +${healAmt}`, '#86efac', 1.1);
    showHotkeyToast(`紧急抢修成功！铁门 +${healAmt} HP`, 'success', 1900);
    syncHudNow();
  };

  const handleQuickRepairAction = () => {
    const sim = simRef.current;
    const clearedBuildPause = Boolean(sim.selectedTile && isEmptyTileModalOpen(sim));
    if (clearedBuildPause) {
      sim.selectedTile = null;
      setHoveredBuildKind(null);
    }
    const room = sim.rooms.find((r) => r.id === sim.playerRoomId);
    if (sim.phase !== 'playing' || !room || room.isBreached) {
      if (clearedBuildPause) syncHudNow();
      return;
    }

    if (Math.ceil(room.doorHp) < Math.ceil(room.doorMaxHp) && sim.emergencyRepairCdMs <= 0) {
      handleEmergencyRepair();
      return;
    }

    if (sim.emergencyRepairCdMs > 0) {
      const rem = (sim.emergencyRepairCdMs / 1000).toFixed(1);
      showHotkeyToast(`紧急抢修冷却中，还差 ${rem}s`, 'warn', 1750);
      setBanner(`紧急维修门冷却中（剩余 ${rem}s）`, '#cbd5e1', 1600);
      syncHudNow();
      return;
    }

    const repairCount = room.buildings.filter((b) => b.kind === 'repair').length;
    if (repairCount === 0) {
      showHotkeyToast('大门满血，点击房内空地即可建造维修台', 'info', 2100);
      setBanner('大门满血，点击房内空地即可建造【维修台】(64G) 自动持续修门！', '#86efac', 2600);
      syncHudNow();
      return;
    }

    showHotkeyToast(
      `房门满血 （维修台 ×${repairCount} 自动守护中）`,
      'info',
      1900
    );
    setBanner(
      `房门满血（维修台 ×${repairCount} 自动守护中）！掉血时按 [3] 立即抢修 +28% HP`,
      '#86efac',
      2400
    );
    syncHudNow();
  };

  const handleBuildOnSelected = (kind: BuildingKind) => {
    const sim = simRef.current;
    const room = sim.rooms.find((r) => r.id === sim.playerRoomId);
    if (sim.phase !== 'playing' || !room || room.isBreached || !sim.selectedTile) return;
    const { tx, ty } = sim.selectedTile;
    if (!room.tiles.some((t) => t.tx === tx && t.ty === ty)) return;
    if (room.buildings.some((b) => b.tx === tx && b.ty === ty)) return;

    let costGold = 0;
    let costPower = 0;
    let label = '';

    if (kind === 'turret') {
      const sp = TURRET_LEVELS[0];
      costGold = sp.costGold;
      costPower = sp.costPower;
      label = sp.name;
    } else if (kind === 'console') {
      const sp = CONSOLE_LEVELS[0];
      costGold = sp.costGold;
      costPower = sp.costPower;
      label = sp.name;
    } else {
      const sp = SPECIAL_BUILDINGS[kind];
      const existingCount = room.buildings.filter((b) => b.kind === kind).length;
      if (existingCount >= sp.maxPerRoom) {
        showHotkeyToast(`每间宿舍最多建造 ${sp.maxPerRoom} 座【${sp.name}】`, 'max', 1800);
        setBanner(`每间宿舍最多建造 ${sp.maxPerRoom} 座【${sp.name}】！`, '#fcd34d', 2200);
        syncHudNow();
        return;
      }
      costGold = sp.costGold;
      costPower = sp.costPower;
      label = sp.name;
    }

    if (room.gold < costGold || room.power < costPower) {
      const lackGold = Math.max(0, costGold - Math.floor(room.gold));
      const lackPower = Math.max(0, costPower - Math.floor(room.power));
      const lackMsg =
        lackGold > 0 && lackPower > 0
          ? `资源不足，建造【${label}】还差 ${lackGold}G · ${lackPower}电`
          : lackGold > 0
            ? `金币不足，建造【${label}】还差 ${lackGold}G`
            : `电力不足，建造【${label}】还差 ${lackPower}电`;
      showHotkeyToast(lackMsg, 'warn', 2100);
      syncHudNow();
      return;
    }

    room.gold -= costGold;
    room.power -= costPower;
    room.buildings.push({
      id: `bld_${sim.uidSeq++}`,
      kind,
      level: 1,
      tx,
      ty,
      roomId: room.id,
      fireCdMs: 120,
      aimAngle: -Math.PI / 2,
      recoil: 0,
    });
    const pos = tileToWorldCenter(tx, ty);
    lyingFlatBgm.playBuild();
    spawnUpgradeFlashRing(tx, ty, '#fde047');
    const buildSparkleHex =
      kind === 'turret'
        ? TURRET_LEVELS[0].color
        : kind === 'console'
          ? '#38bdf8'
          : '#a78bfa';
    spawnUpgradeSparkle(tx, ty, buildSparkleHex);
    getPixelFx().spawn('collect_burst', pos.x, pos.y + 14, {
      scale: 0.48,
      palette: 'gold',
      speed: 1.3,
    });
    spawnParticles(pos.x, pos.y, '#a5f3fc', 10, 65, 'square');
    spawnPopup(pos.x, pos.y - 12, `建造 ${label}`, '#bae6fd', 1.0);
    const costLabel = `-${costGold}G${costPower > 0 ? ` -${costPower}电` : ''}`;
    showHotkeyToast(`已建造 ${label} (${costLabel})`, 'success', 1750);
    syncHudNow();
  };

  const handleUpgradeSelectedBuilding = () => {
    const sim = simRef.current;
    const room = sim.rooms.find((r) => r.id === sim.playerRoomId);
    if (sim.phase !== 'playing' || !room || room.isBreached || !sim.selectedTile) return;
    const b = room.buildings.find(
      (x) => x.tx === sim.selectedTile!.tx && x.ty === sim.selectedTile!.ty
    );
    if (!b) return;

    const curName =
      b.kind === 'turret'
        ? getTurretSpec(b.level).name
        : b.kind === 'console'
          ? getConsoleSpec(b.level).name
          : SPECIAL_BUILDINGS[b.kind].name;
    let costGold = 0;
    let costPower = 0;
    let nextLabel = '';
    if (b.kind === 'turret') {
      const next = getNextTurretSpec(b.level);
      if (!next) {
        showHotkeyToast(`${curName} 已达最高等级 (Lv.${b.level})`, 'max', 1800);
        return;
      }
      costGold = next.costGold;
      costPower = next.costPower;
      nextLabel = `${next.name} Lv.${next.level}`;
    } else if (b.kind === 'console') {
      const next = getNextConsoleSpec(b.level);
      if (!next) {
        showHotkeyToast(`${curName} 已达最高等级 (Lv.${b.level})`, 'max', 1800);
        return;
      }
      costGold = next.costGold;
      costPower = next.costPower;
      nextLabel = `${next.name} Lv.${next.level}`;
    } else {
      const nextCost = getSpecialUpgradeCost(b.kind, b.level + 1);
      if (!nextCost) {
        showHotkeyToast(`${curName} 已达最高等级 (Lv.${b.level})`, 'max', 1800);
        return;
      }
      costGold = nextCost.gold;
      costPower = nextCost.power;
      nextLabel = `${SPECIAL_BUILDINGS[b.kind].name} Lv.${b.level + 1}`;
    }

    if (room.gold < costGold || room.power < costPower) {
      const lackGold = Math.max(0, costGold - Math.floor(room.gold));
      const lackPower = Math.max(0, costPower - Math.floor(room.power));
      const lackMsg =
        lackGold > 0 && lackPower > 0
          ? `资源不足，升级【${curName}】还差 ${lackGold}G · ${lackPower}电`
          : lackGold > 0
            ? `金币不足，升级【${curName}】还差 ${lackGold}G`
            : `电力不足，升级【${curName}】还差 ${lackPower}电`;
      showHotkeyToast(lackMsg, 'warn', 2100);
      syncHudNow();
      return;
    }

    room.gold -= costGold;
    room.power -= costPower;
    b.level += 1;
    const pos = tileToWorldCenter(b.tx, b.ty);
    lyingFlatBgm.playDoorUpgrade();
    spawnUpgradeFlashRing(b.tx, b.ty, '#fde047');
    const upSparkleHex =
      b.kind === 'turret'
        ? getTurretSpec(b.level).color
        : b.kind === 'console'
          ? '#38bdf8'
          : '#facc15';
    spawnUpgradeSparkle(b.tx, b.ty, upSparkleHex);
    getPixelFx().spawn('collect_burst', pos.x, pos.y + 14, {
      scale: 0.52,
      palette: 'gold',
      speed: 1.25,
    });
    spawnParticles(pos.x, pos.y, '#fde047', 12, 75, 'spark');
    spawnPopup(pos.x, pos.y - 14, `${nextLabel}`, '#fde047', 1.05);
    const costLabel = `-${costGold}G${costPower > 0 ? ` -${costPower}电` : ''}`;
    showHotkeyToast(`升级成功 ${nextLabel} (${costLabel})`, 'success', 1850);
    syncHudNow();
  };

  const handleSellSelectedBuilding = () => {
    const sim = simRef.current;
    const room = sim.rooms.find((r) => r.id === sim.playerRoomId);
    if (sim.phase !== 'playing' || !room || room.isBreached || !sim.selectedTile) return;
    const idx = room.buildings.findIndex(
      (x) => x.tx === sim.selectedTile!.tx && x.ty === sim.selectedTile!.ty
    );
    if (idx < 0) return;
    const b = room.buildings[idx];
    const soldName =
      b.kind === 'turret'
        ? getTurretSpec(b.level).name
        : b.kind === 'console'
          ? getConsoleSpec(b.level).name
          : SPECIAL_BUILDINGS[b.kind].name;
    let totalGold = 0;
    for (let lv = 1; lv <= b.level; lv++) {
      if (b.kind === 'turret') {
        totalGold += TURRET_LEVELS[Math.min(TURRET_LEVELS.length - 1, lv - 1)].costGold;
      } else if (b.kind === 'console') {
        totalGold += CONSOLE_LEVELS[Math.min(CONSOLE_LEVELS.length - 1, lv - 1)].costGold;
      } else {
        totalGold += getSpecialUpgradeCost(b.kind, lv)?.gold ?? 0;
      }
    }
    const refund = Math.round(totalGold * 0.5);
    room.buildings.splice(idx, 1);
    room.gold += refund;
    const pos = tileToWorldCenter(b.tx, b.ty);
    lyingFlatBgm.playBuild();
    spawnParticles(pos.x, pos.y, '#fcd34d', 8, 55, 'square');
    spawnPopup(pos.x, pos.y - 10, `拆除 +${refund}G`, '#fcd34d', 0.95);
    showHotkeyToast(`已拆除【${soldName}】回收 +${refund}G`, 'info', 1750);
    syncHudNow();
  };

  const handleUpgradeSelectedTile = () => {
    const sim = simRef.current;
    if (sim.phase !== 'playing' || sim.mode === 'hunter') return;
    const player = sim.occupants.find((o) => o.isPlayer);
    const room = sim.rooms.find((r) => r.id === sim.playerRoomId);
    if (!room || room.isBreached || !player?.inBed) {
      showHotkeyToast('请先进入宿舍躺下后再使用 [U] 升级', 'info', 1700);
      return;
    }
    if (!sim.selectedTile) {
      showHotkeyToast('请先点选床铺、房门或已建建筑再按 [U] 升级', 'info', 1700);
      return;
    }
    const { tx, ty } = sim.selectedTile;
    if (tx === room.bedTx && ty === room.bedTy) {
      handleUpgradeBed();
      return;
    }
    if (tx === room.doorTx && ty === room.doorTy) {
      handleUpgradeDoor();
      return;
    }
    const b = room.buildings.find((x) => x.tx === tx && x.ty === ty);
    if (b) {
      handleUpgradeSelectedBuilding();
      return;
    }
    showHotkeyToast('当前为空地，可按 [Q/E/R/F] 速建或点选建筑按 [U] 升级', 'info', 1800);
  };

  const handleSellSelectedTile = () => {
    const sim = simRef.current;
    if (sim.phase !== 'playing' || sim.mode === 'hunter') return;
    const player = sim.occupants.find((o) => o.isPlayer);
    const room = sim.rooms.find((r) => r.id === sim.playerRoomId);
    if (!room || !player?.inBed || !sim.selectedTile) return;
    const { tx, ty } = sim.selectedTile;
    if ((tx === room.bedTx && ty === room.bedTy) || (tx === room.doorTx && ty === room.doorTy)) {
      showHotkeyToast('床铺与房门不可拆除', 'warn', 1600);
      return;
    }
    const b = room.buildings.find((x) => x.tx === tx && x.ty === ty);
    if (!b) return;
    handleSellSelectedBuilding();
  };

  const handleBuyHoneyUpgrade = (key: HoneyUpgradeKey) => {
    const spec = HONEY_SHOP_UPGRADES.find((u) => u.key === key);
    if (!spec) return;
    const cur = loadLyingFlatSave();
    const curLv = cur[key];
    const cost = getHoneyUpgradeCost(spec, curLv);
    if (cost === null || cur.honeyCoins < cost) return;
    const next: LyingFlatShopState = {
      ...cur,
      honeyCoins: cur.honeyCoins - cost,
      [key]: curLv + 1,
    };
    if (!saveLyingFlatSave(next)) {
      showHotkeyToast('存档保存失败，请检查存储空间', 'warn');
      return;
    }
    shopRef.current = next;
    setShop(next);
    if (key === 'doorArmorLv') {
      const sim = simRef.current;
      if (sim.phase === 'playing' && sim.mode !== 'hunter' && sim.playerRoomId) {
        const pRoom = sim.rooms.find((r) => r.id === sim.playerRoomId);
        if (pRoom && !pRoom.isBreached) {
          const newArmorMult = 1 + next.doorArmorLv * 0.1;
          const baseMaxHp = getDoorSpec(pRoom.doorLevel).maxHp;
          const nextMaxHp = Math.round(baseMaxHp * newArmorMult);
          const hpRatio =
            pRoom.doorMaxHp > 0 ? Math.min(1, Math.max(0, pRoom.doorHp / pRoom.doorMaxHp)) : 1;
          pRoom.doorMaxHp = nextMaxHp;
          pRoom.doorHp =
            pRoom.doorHp > 0
              ? Math.min(nextMaxHp, Math.max(1, Math.round(nextMaxHp * hpRatio)))
              : 0;
        }
      }
    }
    if (simRef.current.phase === 'playing') {
      syncHudNow();
    }
    window.dispatchEvent(new CustomEvent('dongdong:coins-changed', { detail: next.honeyCoins }));
    window.dispatchEvent(new Event('dongdong:achievement-check'));
    lyingFlatBgm.playDoorUpgrade();
  };

  const handleBuyOrEquipSkin = (skinId: DormSkinId) => {
    const spec = getDormSkinSpec(skinId);
    const cur = loadLyingFlatSave();
    const owned = cur.ownedSkins.includes(skinId);
    if (owned) {
      if (cur.equippedSkin === skinId) return;
      const next: LyingFlatShopState = {
        ...cur,
        equippedSkin: skinId,
      };
      if (!saveLyingFlatSave(next)) {
        showHotkeyToast('存档保存失败，请检查存储空间', 'warn');
        return;
      }
      shopRef.current = next;
      setShop(next);
      lyingFlatBgm.playBuild();
      return;
    }
    if (cur.honeyCoins < spec.cost) return;
    const next: LyingFlatShopState = {
      ...cur,
      honeyCoins: cur.honeyCoins - spec.cost,
      ownedSkins: [...cur.ownedSkins, skinId],
      equippedSkin: skinId,
    };
    if (!saveLyingFlatSave(next)) {
      showHotkeyToast('存档保存失败，请检查存储空间', 'warn');
      return;
    }
    shopRef.current = next;
    setShop(next);
    window.dispatchEvent(new CustomEvent('dongdong:coins-changed', { detail: next.honeyCoins }));
    window.dispatchEvent(new Event('dongdong:achievement-check'));
    lyingFlatBgm.playDoorUpgrade();
  };

  const tryTriggerFirstShield = (room: DormRoomState) => {
    const sim = simRef.current;
    if (
      sim.firstShieldUsed ||
      room.shieldActiveMs > 0 ||
      room.id !== sim.playerRoomId ||
      room.isBreached ||
      !room.doorClosed ||
      shopRef.current.firstShieldLv <= 0
    ) {
      return;
    }
    if (room.doorHp > 0 && room.doorMaxHp > 0 && room.doorHp / room.doorMaxHp < 0.4) {
      const durMs = getFirstShieldDurationMs(shopRef.current.firstShieldLv);
      if (durMs <= 0) return;
      sim.firstShieldUsed = true;
      room.shieldActiveMs = Math.max(room.shieldActiveMs, durMs);
      const dPos = tileToWorldCenter(room.doorTx, room.doorTy);
      lyingFlatBgm.playDoorUpgrade();
      getPixelFx().spawn('shield_block', dPos.x, dPos.y + 14, {
        scale: 0.56,
        palette: 'cyber',
        speed: 1.15,
      });
      spawnParticles(dPos.x, dPos.y, '#38bdf8', 18, 95, 'ring');
      spawnParticles(dPos.x, dPos.y, '#fef08a', 12, 80, 'spark');
      spawnPopup(dPos.x, dPos.y - 20, '圣盾护门已触发！', '#67e8f9', 1.2);
      setBanner(
        `圣盾护门已触发！房门自动展开 ${(durMs / 1000).toFixed(1)} 秒无敌圣盾！`,
        '#67e8f9',
        3600
      );
    }
  };

  const tryTriggerRoomShield = (room: DormRoomState) => {
    const sim = simRef.current;
    if (
      room.isBreached ||
      !room.doorClosed ||
      room.shieldCdMs > 0 ||
      room.shieldActiveMs > 0 ||
      room.doorHp <= 0 ||
      room.doorMaxHp <= 0
    ) {
      return;
    }
    if (!room.buildings.some((b) => b.kind === 'shield')) return;
    if (room.doorHp / room.doorMaxHp < (SPECIAL_BUILDINGS.shield.shieldTriggerHpRatio ?? 0.3)) {
      room.shieldActiveMs = SPECIAL_BUILDINGS.shield.shieldDurationMs ?? 3000;
      room.shieldCdMs = SPECIAL_BUILDINGS.shield.cooldownMs ?? 35000;
      const dPos = tileToWorldCenter(room.doorTx, room.doorTy);
      if (room.id === sim.playerRoomId) {
        lyingFlatBgm.playDoorUpgrade();
      }
      getPixelFx().spawn('shield_block', dPos.x, dPos.y + 14, {
        scale: 0.54,
        palette: 'cyber',
        speed: 1.15,
      });
      spawnParticles(dPos.x, dPos.y, '#22d3ee', 16, 85, 'ring');
      if (room.id === sim.playerRoomId) {
        spawnPopup(dPos.x, dPos.y - 18, '能量罩激活！', '#67e8f9', 1.15);
      }
    }
  };

  // ---- Shared Combat, Progression & Hunter Boss Skill Helpers ----
  const finishGame = (won: boolean, reason: string) => {
    const sim = simRef.current;
    if (sim.phase !== 'playing') return;
    sim.phase = won ? 'victory' : 'defeat';
    sim.selectedTile = null;
    kbDirKeysRef.current.clear();
    sim.keys.clear();
    clearTouchMovementKeys();
    clearGamepadMovementKeys();
    matchEndedAtMsRef.current = performance.now();
    sim.victoryReason = reason;
    const endRoom = sim.playerRoomId
      ? sim.rooms.find((r) => r.id === sim.playerRoomId) ?? null
      : null;
    if (endRoom) {
      sim.peakBedLevel = Math.max(sim.peakBedLevel, endRoom.bedLevel);
      sim.peakDoorLevel = Math.max(sim.peakDoorLevel, endRoom.doorLevel);
    }
    let baseHoney: number;
    if (sim.mode === 'hunter') {
      if (won) {
        baseHoney = 80;
      } else {
        const breachedCount = sim.rooms.filter((r) => r.isBreached).length;
        if (breachedCount === 0 && sim.totalPlayerDamage < 120) {
          baseHoney = 0;
        } else {
          const damageBonus = Math.min(8, Math.floor(sim.totalPlayerDamage / 120));
          baseHoney = Math.min(35, Math.round((breachedCount / 7) * 30) + damageBonus);
        }
      }
    } else if (won) {
      baseHoney = 45 + sim.wave * 18 + sim.hunter.level * 6;
    } else {
      baseHoney =
        sim.elapsedNightSec < 15
          ? 0
          : Math.max(8, Math.floor(sim.elapsedNightSec / 12) + sim.wave * 6);
    }
    const cur = loadLyingFlatSave();
    const progressShop: LyingFlatShopState = {
      ...cur,
      wins: cur.wins + (won ? 1 : 0),
      bestWave: Math.max(cur.bestWave, sim.wave),
    };
    const progressSaved = saveLyingFlatSave(progressShop);
    const baseShop = progressSaved ? progressShop : cur;
    let coinOk = true;
    let nextCoins = baseShop.honeyCoins;
    if (baseHoney > 0) {
      const coinRes = tryAddTownHoneyCoins(baseHoney, { forceArcadeMultiplier: true });
      coinOk = coinRes.ok;
      sim.rewardHoney = coinRes.ok ? coinRes.appliedDelta : 0;
      if (coinRes.ok) {
        nextCoins = coinRes.coins;
      }
    } else {
      sim.rewardHoney = 0;
    }
    if (!progressSaved || !coinOk) {
      showHotkeyToast('存档保存失败，请检查存储空间', 'warn');
    }
    const nextShop: LyingFlatShopState = {
      ...baseShop,
      honeyCoins: nextCoins,
    };
    shopRef.current = nextShop;
    setShop(nextShop);
    window.dispatchEvent(new Event('dongdong:achievement-check'));
    if (!matchRecordedRef.current) {
      matchRecordedRef.current = true;
      recordLyingFlatMatchResult({
        mapId: sim.mapId,
        won,
        elapsedSec: won
          ? Math.max(1, Math.round(sim.elapsedNightSec))
          : Math.max(0, Math.round(sim.elapsedNightSec)),
        hunterLevel: sim.hunter.level,
        wave: sim.mode === 'endless' ? sim.wave : undefined,
        mode: sim.mode,
      });
      refreshMapMastery();
    }
    if (won) {
      sim.hitstopMs = Math.max(sim.hitstopMs, 65);
      lyingFlatBgm.playVictory();
      if (sim.mode === 'hunter') {
        getPixelFx().spawn('dark_explosion', sim.hunter.x, sim.hunter.y + 16, {
          scale: 0.42,
          palette: 'blood',
          speed: 1.15,
        });
        getPixelFx().spawn('firework_burst', sim.hunter.x, sim.hunter.y - 16, {
          scale: 0.5,
          palette: 'blood',
          speed: 1.1,
        });
      } else {
        const pRoom = sim.playerRoomId
          ? sim.rooms.find((r) => r.id === sim.playerRoomId)
          : null;
        const vCenter = pRoom
          ? tileToWorldCenter(pRoom.bedTx, pRoom.bedTy)
          : { x: sim.camX, y: sim.camY };
        getPixelFx().spawn('holy_pillar', vCenter.x, vCenter.y + 16, {
          scale: 0.58,
          palette: 'holy',
          speed: 1.05,
        });
        getPixelFx().spawn('firework_burst', vCenter.x - 32, vCenter.y - 18, {
          scale: 0.48,
          palette: 'gold',
          speed: 1.05,
        });
        getPixelFx().spawn('firework_burst', vCenter.x + 32, vCenter.y - 14, {
          scale: 0.48,
          palette: 'neon',
          speed: 1.12,
        });
      }
      onVictoryRef.current?.();
    } else {
      lyingFlatBgm.playDefeat();
    }
    syncHudNow();
  };

  const grantHunterXp = (amount: number) => {
    const sim = simRef.current;
    const h = sim.hunter;
    if (sim.phase !== 'playing' || h.hp <= 0) return;
    h.xp += amount;
    while (h.xp >= h.xpToNext) {
      h.xp -= h.xpToNext;
      h.level += 1;
      const ns = getHunterLevelStats(h.level);
      const hpRatio = h.hp / Math.max(1, h.maxHp);
      h.maxHp = ns.maxHp;
      h.hp = Math.min(h.maxHp, Math.round(h.maxHp * Math.min(1, hpRatio + 0.35)));
      h.atkDamage = ns.atkDamage;
      h.atkIntervalMs = ns.atkIntervalMs;
      h.speed = ns.speed;
      h.xpToNext = ns.xpToNext;
      if (h.state === 'retreatHeal' && h.hp >= h.maxHp * 0.55) {
        h.state = 'patrol';
        h.path = [];
      }
      if (sim.mode !== 'hunter' && h.level >= 3) {
        h.enragedMs = 5200;
        getPixelFx().spawn('curse', h.x, h.y + 16, {
          scale: 0.52,
          palette: 'shadow',
          speed: 1.4,
        });
      }
      lyingFlatBgm.playGhostRoar();
      triggerHunterMilestoneBanner(h.level);
      spawnParticles(h.x, h.y, '#f43f5e', 12, 95, 'spark');
      spawnParticles(h.x, h.y, '#fb7185', 4, 30, 'ring');
      spawnPopup(h.x, h.y - 26, `进化 Lv.${h.level}!`, '#fde047', 1.25);
    }
  };

  const breachRoom = (targetRoom: DormRoomState) => {
    const sim = simRef.current;
    if (targetRoom.isBreached) return;
    targetRoom.doorClosed = false;
    targetRoom.isBreached = true;
    delete sim.roomAttackMs[targetRoom.id];
    if (sim.hunter.state !== 'retreatHeal') {
      sim.hunter.path = [];
    }
    const dPos = tileToWorldCenter(targetRoom.doorTx, targetRoom.doorTy);
    const victim = sim.occupants.find((o) => o.id === targetRoom.ownerId);
    lyingFlatBgm.playAlarm();
    sim.hitstopMs = Math.max(sim.hitstopMs, 58);
    sim.shakeMs = Math.max(sim.shakeMs, 240);
    sim.shakeAmp = Math.max(sim.shakeAmp, 5.5);
    getPixelFx().spawn('dark_explosion', dPos.x, dPos.y + 16, {
      scale: 0.34,
      palette: 'shadow',
      speed: 1.45,
    });
    spawnParticles(dPos.x, dPos.y, '#ef4444', 22, 115, 'square');
    spawnParticles(dPos.x, dPos.y, '#f43f5e', 3, 28, 'ring');

    if (victim?.isPlayer) {
      victim.alive = false;
      finishGame(false, `【${targetRoom.name}】房门被 Lv.${sim.hunter.level} 猎梦者攻破！`);
      return;
    }

    if (victim) {
      // Authentic 伥鬼 Mechanic: defeated roommate converts to Shadow Minion!
      victim.inBed = false;
      victim.isMinion = true;
      victim.roomId = null;
      victim.targetRoomId = null;
      delete sim.minionPaths[victim.id];
      const inT = getDoorInsideTile(targetRoom);
      const inPos = tileToWorldCenter(inT.tx, inT.ty);
      victim.x = inPos.x;
      victim.y = inPos.y;
      spawnParticles(inPos.x, inPos.y, '#c084fc', 14, 85, 'spark');

      if (sim.mode === 'hunter') {
        const h = sim.hunter;
        const feastHeal = Math.round(h.maxHp * 0.16);
        h.hp = Math.min(h.maxHp, h.hp + feastHeal);
        grantHunterXp(58 + targetRoom.doorLevel * 12);
        sim.shakeMs = 220;
        sim.shakeAmp = 5.5;
        spawnPopup(dPos.x, dPos.y - 20, `攻破！+${feastHeal}HP`, '#e879f9', 1.15);

        const remainingHumans = sim.occupants.filter((o) => o.alive && !o.isMinion).length;
        if (remainingHumans === 0) {
          finishGame(
            true,
            `猎梦大捷！全部 7 位福瑞舍友均被攻破并化作你的伥鬼军团（最终 Lv.${h.level}）！`
          );
          return;
        }
        setBanner(
          `攻破【${targetRoom.name}】！${victim.name} 化作伥鬼助战（剩余 ${remainingHumans} 间宿舍）！`,
          '#f43f5e',
          3800
        );
      } else {
        setBanner(
          `舍友【${victim.name}】房门失守，化为「伥鬼」加入猛鬼阵营！`,
          '#e879f9',
          4200
        );
        if (sim.hunter.targetRoomId === targetRoom.id) {
          sim.hunter.state = 'patrol';
          sim.hunter.targetRoomId = null;
        }
      }
    }
  };

  const syncHunterEffectiveSlow = (h: DreamHunterState) => {
    const iceMs = Math.max(0, h.iceSlowMs ?? 0);
    const honeyMs = Math.max(0, h.honeySlowMs ?? 0);
    h.iceSlowMs = iceMs;
    h.honeySlowMs = honeyMs;
    h.slowPct = honeyMs > 0 ? 0.45 : iceMs > 0 ? 0.35 : 0;
    h.slowMs = Math.max(honeyMs, iceMs);
  };

  const damageHunter = (
    dmg: number,
    sourceRoom: DormRoomState | undefined,
    hitX: number,
    hitY: number,
    color: string,
    slowMs = 0,
    knockbackPx = 0,
    slowPct = 0,
    pushDirX = 0,
    pushDirY = 0
  ) => {
    const sim = simRef.current;
    const h = sim.hunter;
    if (h.state === 'waiting' || sim.phase !== 'playing') return;

    h.hp -= dmg;
    if (sim.mode !== 'hunter' && sourceRoom && sourceRoom.id === sim.playerRoomId) {
      sim.totalPlayerDamage += dmg;
    }
    h.hurtFlashMs = 110;
    if (slowMs > 0) {
      const nextSlowPct = slowPct > 0 ? slowPct : 0.35;
      if (nextSlowPct > 0.36) {
        h.honeySlowMs = Math.max(h.honeySlowMs ?? 0, slowMs);
      } else {
        h.iceSlowMs = Math.max(h.iceSlowMs ?? 0, slowMs);
      }
      syncHunterEffectiveSlow(h);
    }
    if (knockbackPx > 0) {
      let dx = h.x - hitX;
      let dy = h.y - hitY;
      let d = Math.hypot(dx, dy);
      if (d < 0.001) {
        const pd = Math.hypot(pushDirX, pushDirY);
        if (pd > 0.001) {
          dx = pushDirX;
          dy = pushDirY;
          d = pd;
        } else if (sourceRoom) {
          const dPos = tileToWorldCenter(sourceRoom.doorTx, sourceRoom.doorTy);
          dx = h.x - dPos.x;
          dy = h.y - dPos.y;
          d = Math.hypot(dx, dy);
        }
      }
      if (d > 0.001) {
        const ux = dx / d;
        const uy = dy / d;
        const stepSize = 6;
        let rem = knockbackPx;
        while (rem > 0.001) {
          const seg = Math.min(stepSize, rem);
          const nx = Math.max(
            TILE_SIZE * 1.5,
            Math.min(WORLD_WIDTH - TILE_SIZE * 1.5, h.x + ux * seg)
          );
          const ny = Math.max(
            TILE_SIZE * 1.5,
            Math.min(WORLD_HEIGHT - TILE_SIZE * 1.5, h.y + uy * seg)
          );
          let moved = false;
          if (canHunterStepAt(sim, nx, ny)) {
            h.x = nx;
            h.y = ny;
            moved = true;
          } else {
            if (Math.abs(nx - h.x) > 0.001 && canHunterStepAt(sim, nx, h.y)) {
              h.x = nx;
              moved = true;
            }
            if (Math.abs(ny - h.y) > 0.001 && canHunterStepAt(sim, h.x, ny)) {
              h.y = ny;
              moved = true;
            }
          }
          if (!moved) break;
          rem -= seg;
        }
      }
    }
    spawnParticles(h.x, h.y, color, 4, 65, 'spark');
    if (dmg >= 40 || Math.random() < 0.25) {
      spawnParticles(h.x, h.y, color, 1, 14, 'ring');
    }

    // ATM Bonus Gold on Hit!
    if (sourceRoom) {
      const atms = sourceRoom.buildings.filter((b) => b.kind === 'atm');
      if (atms.length > 0) {
        let atmGold = 0;
        for (const a of atms) {
          atmGold += (SPECIAL_BUILDINGS.atm.goldPerHit ?? 4) * a.level;
        }
        sourceRoom.gold += atmGold;
        if (sourceRoom.id === sim.playerRoomId && Math.random() < 0.35) {
          spawnPopup(h.x + (Math.random() - 0.5) * 16, h.y - 18, `+${atmGold}`, '#facc15', 0.85);
        }
      }
    }

    if (h.hp <= 0) {
      getPixelFx().spawn('holy_pillar', h.x, h.y + 16, {
        scale: 0.56,
        palette: 'holy',
        speed: 1.1,
      });
      getPixelFx().spawn('firework_burst', h.x, h.y - 12, {
        scale: 0.48,
        palette: 'gold',
        speed: 1.1,
      });
      spawnParticles(h.x, h.y, '#f43f5e', 24, 130, 'spark');
      spawnParticles(h.x, h.y, '#fb7185', 4, 35, 'ring');
      if (sim.mode === 'hunter') {
        const breached = sim.rooms.filter((r) => r.isBreached).length;
        finishGame(
          false,
          `暗影猎梦者血量耗尽，被宿舍炮火反杀！（已攻破 ${breached}/7 间宿舍，记得善用 E 停塔与 R 血泉回血！）`
        );
      } else if (sim.mode === 'classic') {
        finishGame(true, `火力碾压！成功反杀 Lv.${h.level} 暗影猎梦者！`);
      } else {
        // Endless mode: spawn next Wave stronger Dream Hunter!
        sim.wave += 1;
        const cur = loadLyingFlatSave();
        if (sim.wave > cur.bestWave) {
          const nextShop: LyingFlatShopState = {
            ...cur,
            bestWave: sim.wave,
          };
          if (saveLyingFlatSave(nextShop)) {
            shopRef.current = nextShop;
            setShop(nextShop);
            window.dispatchEvent(new Event('dongdong:achievement-check'));
          } else {
            showHotkeyToast('存档保存失败，请检查存储空间', 'warn');
          }
        }
        const nextLv = Math.max(h.level + 2, sim.wave * 2);
        const st = getHunterLevelStats(nextLv);
        const fc = tileToWorldCenter(sim.fountainCenter.tx, sim.fountainCenter.ty);
        h.x = fc.x;
        h.y = fc.y;
        h.level = nextLv;
        h.hp = st.maxHp;
        h.maxHp = st.maxHp;
        h.atkDamage = st.atkDamage;
        h.atkIntervalMs = st.atkIntervalMs;
        h.speed = st.speed;
        h.xp = 0;
        h.xpToNext = st.xpToNext;
        h.state = 'patrol';
        h.targetRoomId = null;
        h.path = [];
        h.enragedMs = 0;
        h.slowMs = 0;
        h.slowPct = 0;
        h.iceSlowMs = 0;
        h.honeySlowMs = 0;
        h.atkCdMs = 0;
        h.shockCdMs = 14000;
        h.shockAnimMs = 0;
        h.swipeAnimMs = 0;
        h.hurtFlashMs = 0;
        sim.projectiles = [];
        for (const occ of sim.occupants) {
          if (occ.isMinion) {
            occ.alive = false;
            occ.isMinion = false;
            occ.targetRoomId = null;
          }
        }
        sim.minionPaths = {};
        lyingFlatBgm.playGhostRoar();
        triggerHunterMilestoneBanner(nextLv);
        setBanner(`第 ${sim.wave} 波无尽狂潮！Lv.${nextLv} 暗影猎梦者降临血泉！`, '#fb7185', 4200);
      }
    } else if (sim.mode !== 'hunter' && h.hp / h.maxHp < 0.26 && h.state !== 'retreatHeal') {
      h.state = 'retreatHeal';
      h.targetRoomId = null;
      h.path = findHunterPath(sim, sim.fountainCenter.tx, sim.fountainCenter.ty);
      sim.hunterRepathCdMs = 400;
      setBanner('猎梦者被打成残血，正逃回中央血泉回血！', '#f9a8d4', 2800);
    }
  };

  const scratchRoomDoor = (targetRoom: DormRoomState, isPlayerLunge = false) => {
    const sim = simRef.current;
    const h = sim.hunter;
    if (!targetRoom.ownerId || targetRoom.isBreached || !targetRoom.doorClosed) return false;

    const dPos = tileToWorldCenter(targetRoom.doorTx, targetRoom.doorTy);
    h.facing = dPos.x >= h.x ? 1 : -1;

    const fridgeLvSum = targetRoom.buildings
      .filter((b) => b.kind === 'fridge')
      .reduce((sum, b) => sum + b.level, 0);
    const slowFactor =
      Math.pow(1 - (SPECIAL_BUILDINGS.fridge.atkSlowPct ?? 0.2), fridgeLvSum) *
      (h.slowMs > 0 ? 0.72 : 1);
    const rageFactor = h.enragedMs > 0 ? (sim.mode === 'hunter' ? 1.65 : 1.45) : 1;

    const cd = h.atkIntervalMs / (slowFactor * rageFactor);
    h.atkCdMs = Math.max(0, (h.atkCdMs < 0 ? h.atkCdMs : 0) + cd);
    h.swipeAnimMs = 250;
    sim.roomAttackMs[targetRoom.id] = 2400;

    if (targetRoom.shieldActiveMs > 0) {
      const nowMs = performance.now();
      if (nowMs - fxThrottleRef.current.shieldBlock >= 160) {
        fxThrottleRef.current.shieldBlock = nowMs;
        getPixelFx().spawn('shield_block', dPos.x, dPos.y + 14, {
          scale: 0.5,
          flip: h.x < dPos.x,
          palette: 'ice',
          speed: 1.25,
        });
      }
      spawnParticles(dPos.x, dPos.y, '#22d3ee', 8, 70, 'spark');
      spawnParticles(dPos.x, dPos.y, '#67e8f9', 1, 18, 'ring');
      if (targetRoom.id === sim.playerRoomId || sim.mode === 'hunter') {
        spawnPopup(dPos.x, dPos.y - 14, '免疫!', '#67e8f9', 0.95);
      }
      return true;
    } else {
      targetRoom.doorHp = Math.max(0, targetRoom.doorHp - h.atkDamage);
      if (sim.mode === 'hunter') {
        sim.totalPlayerDamage += h.atkDamage;
      }
      tryTriggerFirstShield(targetRoom);
      tryTriggerRoomShield(targetRoom);
      const nowMs = performance.now();
      if (nowMs - fxThrottleRef.current.clawSwipe >= 140) {
        fxThrottleRef.current.clawSwipe = nowMs;
        getPixelFx().spawn('claw_swipe', dPos.x, dPos.y + 14, {
          scale: 0.54,
          flip: dPos.x < h.x,
          palette: h.enragedMs > 0 ? 'blood' : 'shadow',
          speed: 1.25,
        });
      }
      spawnParticles(dPos.x, dPos.y, '#fb923c', 7, 75, 'spark');
      spawnParticles(dPos.x, dPos.y, '#f43f5e', 1, 16, 'ring');

      if (targetRoom.id === sim.playerRoomId || sim.mode === 'hunter') {
        sim.doorUnderAttackMs = 2800;
        sim.shakeMs = isPlayerLunge ? 165 : 135;
        sim.shakeAmp = isPlayerLunge ? 5 : 3.6;
        lyingFlatBgm.playDoorScratch();
        spawnPopup(dPos.x, dPos.y - 12, `-${h.atkDamage}`, '#fb7185', isPlayerLunge ? 1.05 : 0.95);
      }

      // Thorns door armor reflects damage back to Dream Hunter!
      const thorns = targetRoom.buildings.filter((b) => b.kind === 'thorns');
      if (thorns.length > 0) {
        let refl = 0;
        for (const th of thorns) {
          refl += Math.round(
            (h.atkDamage * (SPECIAL_BUILDINGS.thorns.reflectPct ?? 0.35) +
              (SPECIAL_BUILDINGS.thorns.reflectFlatDamage ?? 18)) *
              th.level
          );
        }
        if (refl > 0) {
          const prevWave = sim.wave;
          damageHunter(refl, targetRoom, dPos.x, dPos.y, '#f59e0b');
          if (sim.phase !== 'playing' || h.hp <= 0 || sim.wave !== prevWave) {
            if (sim.phase === 'playing' && targetRoom.doorHp <= 0 && !targetRoom.isBreached) {
              breachRoom(targetRoom);
            }
            return true;
          }
        }
      }
    }

    // Hunter gains XP per scratch & evolves!
    grantHunterXp(sim.mode === 'hunter' ? 22 : 18);

    if (targetRoom.doorHp <= 0) {
      breachRoom(targetRoom);
    }
    return true;
  };

  const triggerHunterLungeScratch = (preferredRoom?: DormRoomState) => {
    const sim = simRef.current;
    if (sim.phase !== 'playing' || sim.mode !== 'hunter' || sim.countdownSec > 0) return false;
    const h = sim.hunter;
    if (h.atkCdMs > 0) return false;

    let target: DormRoomState | null = null;
    if (preferredRoom && preferredRoom.ownerId && !preferredRoom.isBreached && preferredRoom.doorClosed) {
      const outT = getDoorOutsideTile(preferredRoom);
      const outPos = tileToWorldCenter(outT.tx, outT.ty);
      if (Math.hypot(outPos.x - h.x, outPos.y - h.y) <= TILE_SIZE * 1.05) {
        target = preferredRoom;
      }
    }
    if (!target) {
      let bestDist = TILE_SIZE * 1.05;
      for (const r of sim.rooms) {
        if (!r.ownerId || r.isBreached || !r.doorClosed) continue;
        const outT = getDoorOutsideTile(r);
        const outPos = tileToWorldCenter(outT.tx, outT.ty);
        const d = Math.hypot(outPos.x - h.x, outPos.y - h.y);
        if (d <= bestDist && (target === null || d < bestDist)) {
          bestDist = d;
          target = r;
        }
      }
    }
    if (!target) return false;

    // Tiny snappy lunge nudge toward the door's outside tile (collision-gated)
    const outT = getDoorOutsideTile(target);
    const outPos = tileToWorldCenter(outT.tx, outT.ty);
    const nx = h.x + (outPos.x - h.x) * 0.22;
    const ny = h.y + (outPos.y - h.y) * 0.22;
    if (canHunterStepAt(sim, nx, ny)) {
      h.x = nx;
      h.y = ny;
    } else {
      if (canHunterStepAt(sim, nx, h.y)) h.x = nx;
      if (canHunterStepAt(sim, h.x, ny)) h.y = ny;
    }
    return scratchRoomDoor(target, true);
  };

  const handleHunterSkillQ = () => {
    const sim = simRef.current;
    if (sim.phase !== 'playing' || sim.mode !== 'hunter' || sim.countdownSec > 0) return;
    if (sim.hunterRageCdMs > 0) return;
    const h = sim.hunter;
    h.enragedMs = HUNTER_SKILL_Q_DURATION_MS;
    sim.hunterRageCdMs = HUNTER_SKILL_Q_CD_MS;
    sim.shakeMs = 170;
    sim.shakeAmp = 4.5;
    sim.hitstopMs = Math.max(sim.hitstopMs, 42);
    lyingFlatBgm.playGhostRoar();
    getPixelFx().spawn('dark_explosion', h.x, h.y + 16, {
      scale: 0.36,
      palette: 'blood',
      speed: 1.4,
    });
    getPixelFx().spawn('curse', h.x, h.y + 16, {
      scale: 0.56,
      palette: 'blood',
      speed: 1.45,
    });
    spawnParticles(h.x, h.y, '#fb923c', 18, 115, 'spark');
    spawnParticles(h.x, h.y, '#f43f5e', 4, 32, 'ring');
    spawnPopup(h.x, h.y - 24, '狂暴利爪！+65%攻速 +30%移速', '#fde047', 1.15);
    syncHudNow();
  };

  const handleHunterSkillE = () => {
    const sim = simRef.current;
    if (sim.phase !== 'playing' || sim.mode !== 'hunter' || sim.countdownSec > 0) return;
    const h = sim.hunter;
    if (h.shockCdMs > 0) return;
    h.shockAnimMs = 700;
    h.shockCdMs = HUNTER_SKILL_E_CD_MS;
    sim.turretStunMs = HUNTER_SKILL_E_STUN_MS;
    sim.shakeMs = 210;
    sim.shakeAmp = 5;
    sim.hitstopMs = Math.max(sim.hitstopMs, 48);
    lyingFlatBgm.playGhostRoar();
    getPixelFx().spawn('emp_blast', h.x, h.y + 12, {
      scale: 0.65,
      palette: 'arcane',
      speed: 1.35,
    });
    spawnParticles(h.x, h.y, '#c084fc', 18, 120, 'spark');
    spawnParticles(h.x, h.y, '#a855f7', 5, 42, 'ring');
    spawnPopup(h.x, h.y - 24, '震慑咆哮！炮台停火 3.2s', '#e879f9', 1.15);
    syncHudNow();
  };

  const handleHunterSkillR = () => {
    const sim = simRef.current;
    if (sim.phase !== 'playing' || sim.mode !== 'hunter' || sim.countdownSec > 0) return;
    if (sim.hunterRecallCdMs > 0) return;
    const h = sim.hunter;
    const oldX = h.x;
    const oldY = h.y;
    const fc = tileToWorldCenter(sim.fountainCenter.tx, sim.fountainCenter.ty);
    spawnParticles(oldX, oldY, '#e11d48', 18, 100, 'spark');
    spawnParticles(oldX, oldY, '#fb7185', 4, 34, 'ring');
    h.x = fc.x;
    h.y = fc.y;
    h.path = [];
    h.targetRoomId = null;
    sim.projectiles = [];
    const healAmt = Math.round(h.maxHp * 0.42);
    h.hp = Math.min(h.maxHp, h.hp + healAmt);
    sim.hunterRecallCdMs = HUNTER_SKILL_R_CD_MS;
    sim.shakeMs = 150;
    sim.shakeAmp = 4;
    lyingFlatBgm.playDoorUpgrade();
    getPixelFx().spawn('dark_explosion', oldX, oldY + 14, {
      scale: 0.28,
      palette: 'blood',
      speed: 1.6,
    });
    getPixelFx().spawn('heal', fc.x, fc.y + 16, {
      scale: 0.64,
      palette: 'blood',
      speed: 1.2,
    });
    spawnParticles(fc.x, fc.y, '#f43f5e', 24, 120, 'spark');
    spawnParticles(fc.x, fc.y, '#fda4af', 5, 38, 'ring');
    spawnPopup(fc.x, fc.y - 24, `血泉归位 +${healAmt} HP`, '#fda4af', 1.15);
    syncHudNow();
  };

  const handleRadarRoomClick = (roomSnap: RadarRoomSnap) => {
    const sim = simRef.current;
    if (sim.phase !== 'playing') return;
    if (sim.mode === 'hunter') {
      if (sim.countdownSec > 0) return;
      const room = sim.rooms.find((r) => r.id === roomSnap.id);
      if (room && room.ownerId && !room.isBreached) {
        const outT = getDoorOutsideTile(room);
        sim.hunter.path = findHunterPath(sim, outT.tx, outT.ty);
        sim.hunter.targetRoomId = room.id;
        setBanner(`锁定目标【${room.name}】！正在冲往房门...`, '#fb7185', 2200);
      }
      return;
    }
    // Defender modes: lock spectate camera onto clicked room's occupant (or pan freely if empty)!
    const rmObj = sim.rooms.find((r) => r.id === roomSnap.id);
    if (rmObj?.ownerId) {
      if (rmObj.ownerId === sim.playerId) {
        sim.cameraTarget = { kind: 'self' };
      } else {
        sim.cameraTarget = { kind: 'occupant', id: rmObj.ownerId };
      }
    } else {
      sim.cameraTarget = { kind: 'free' };
    }
    const clamped = clampCameraToBounds(roomSnap.cx, roomSnap.cy, sim.zoom);
    sim.camX = clamped.x;
    sim.camY = clamped.y;
    syncHudNow();
  };

  const handleSelectSpectateTarget = (target: SpectateTargetSnap) => {
    const sim = simRef.current;
    if (sim.phase !== 'playing') return;
    if (target.kind === 'self') {
      sim.cameraTarget = { kind: 'self' };
    } else if (target.kind === 'hunter') {
      sim.cameraTarget = { kind: 'hunter' };
    } else {
      sim.cameraTarget = { kind: 'occupant', id: target.id };
    }
    showHotkeyToast(`已切换视角：◆ ${target.label}`, 'info', 1400);
    syncHudNow();
  };

  const handleCycleSpectateTarget = () => {
    const sim = simRef.current;
    if (sim.phase !== 'playing') return;
    const list: Array<{ kind: 'self' } | { kind: 'occupant'; id: string } | { kind: 'hunter' }> = [];
    if (sim.mode !== 'hunter') list.push({ kind: 'self' });
    for (const o of sim.occupants) {
      if (!o.isPlayer && o.alive) list.push({ kind: 'occupant', id: o.id });
    }
    list.push({ kind: 'hunter' });
    if (list.length === 0) return;
    const curIdx = list.findIndex((item) => {
      if (item.kind !== sim.cameraTarget.kind) return false;
      if (item.kind === 'occupant' && sim.cameraTarget.kind === 'occupant') {
        return item.id === sim.cameraTarget.id;
      }
      return true;
    });
    const next = list[(curIdx + 1) % list.length];
    sim.cameraTarget = next;
    const label =
      next.kind === 'self'
        ? '自己'
        : next.kind === 'hunter'
          ? '猎梦者'
          : (() => {
              const o = sim.occupants.find((x) => x.id === next.id);
              return o ? (o.isMinion ? `◆ 伥鬼 ${o.name}` : `◆ ${o.name}`) : '舍友';
            })();
    showHotkeyToast(`切换视角：${label} (Tab 轮切 / C 归位)`, 'info', 1400);
    syncHudNow();
  };

  // ---- Main 60 FPS Simulation & Render Loop ----
  useEffect(() => {
    let disposed = false;
    let raf = 0;
    let lastTime = performance.now();
    let hudSyncAccum = 0;
    const computeOccluded = (): boolean => {
      return getCachedVisibleDialogs(true).some(isExternalBlockingDialog);
    };
    let occluded = computeOccluded();
    let renderedOccludedFrame = false;
    const scheduleNextFrame = () => {
      if (disposed || isExitingRef.current) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (occluded && renderedOccludedFrame) return;
      if (raf) return;
      raf = requestAnimationFrame(tick);
      rafIdRef.current = raf;
    };

    const runAiRoommateUpgrade = (room: DormRoomState, dtMs: number, occ: DormOccupant) => {
      occ.aiThinkMs -= dtMs;
      if (occ.aiThinkMs > 0) return;

      const sim = simRef.current;
      const isHunterMode = sim.mode === 'hunter';
      const nightSec = sim.elapsedNightSec;

      if (isHunterMode) {
        // Balanced escalating AI defenders in Hunter Mode:
        // Gentle early game so player can break 1-2 softer rooms to hit Lv.2-4+, escalating late-game fortresses!
        const aiSeed = Number(occ.id.replace('occ_ai_', '')) || 0;
        const earlyPace = nightSec < 38;
        const midPace = nightSec >= 38 && nightSec < 100;
        const thinkCd = earlyPace
          ? 2000 + aiSeed * 180 + Math.random() * 1100
          : midPace
            ? 1450 + aiSeed * 110 + Math.random() * 850
            : 1000 + Math.random() * 750;
        occ.aiThinkMs = Math.max(0, occ.aiThinkMs + thinkCd);

        const maxDoorLv = earlyPace ? 3 : midPace ? 6 : 9;
        const maxBedLv = earlyPace ? 4 : midPace ? 6 : 8;
        const maxTurrets = earlyPace ? 2 : midPace ? 4 : 6;

        const doorHpRatio = room.doorHp / Math.max(1, room.doorMaxHp);
        const turretCount = room.buildings.filter((b) => b.kind === 'turret').length;
        const consoleCount = room.buildings.filter((b) => b.kind === 'console').length;
        const repairCount = room.buildings.filter((b) => b.kind === 'repair').length;
        const thornsCount = room.buildings.filter((b) => b.kind === 'thorns').length;
        const fridgeCount = room.buildings.filter((b) => b.kind === 'fridge').length;

        // 1. Upgrade Door up to phase cap
        const nextDoor = getNextDoorSpec(room.doorLevel);
        if (
          nextDoor &&
          nextDoor.level <= maxDoorLv &&
          (doorHpRatio < 0.7 || room.doorLevel < room.bedLevel) &&
          room.gold >= nextDoor.costGold &&
          room.power >= nextDoor.costPower
        ) {
          room.gold -= nextDoor.costGold;
          room.power -= nextDoor.costPower;
          room.doorLevel = nextDoor.level;
          room.doorMaxHp = nextDoor.maxHp;
          room.doorHp = room.doorMaxHp;
          return;
        }

        const emptyTile = room.tiles.find(
          (t) => !room.buildings.some((b) => b.tx === t.tx && b.ty === t.ty)
        );

        // 2. Build early turrets
        if (emptyTile && turretCount < Math.min(3, maxTurrets) && room.gold >= TURRET_LEVELS[0].costGold) {
          room.gold -= TURRET_LEVELS[0].costGold;
          room.buildings.push({
            id: `ai_b_${sim.uidSeq++}`,
            kind: 'turret',
            level: 1,
            tx: emptyTile.tx,
            ty: emptyTile.ty,
            roomId: room.id,
            fireCdMs: 320,
            aimAngle: 0,
            recoil: 0,
          });
          return;
        }

        // 3. Upgrade Bed steadily
        const nextBed = getNextBedSpec(room.bedLevel);
        if (
          nextBed &&
          nextBed.level <= maxBedLv &&
          room.gold >= nextBed.costGold &&
          room.power >= nextBed.costPower
        ) {
          room.gold -= nextBed.costGold;
          room.power -= nextBed.costPower;
          room.bedLevel = nextBed.level;
          return;
        }

        // 4. Build Consoles for power once bed >= Lv.3
        if (
          emptyTile &&
          room.bedLevel >= 3 &&
          consoleCount < (earlyPace ? 1 : midPace ? 2 : 3) &&
          room.gold >= CONSOLE_LEVELS[0].costGold
        ) {
          room.gold -= CONSOLE_LEVELS[0].costGold;
          room.buildings.push({
            id: `ai_b_${sim.uidSeq++}`,
            kind: 'console',
            level: 1,
            tx: emptyTile.tx,
            ty: emptyTile.ty,
            roomId: room.id,
            fireCdMs: 0,
            aimAngle: 0,
            recoil: 0,
          });
          return;
        }

        // 4.5 Upgrade lowest-level Console so late-game AI rooms don't power-starve
        const maxConsoleLv = earlyPace ? 2 : midPace ? 3 : 5;
        const upgradableConsole = room.buildings
          .filter((b) => b.kind === 'console' && b.level < maxConsoleLv)
          .sort((a, b) => a.level - b.level)[0];
        if (upgradableConsole) {
          const nc = getNextConsoleSpec(upgradableConsole.level);
          if (nc && room.gold >= nc.costGold && room.power >= nc.costPower) {
            room.gold -= nc.costGold;
            room.power -= nc.costPower;
            upgradableConsole.level = nc.level;
            return;
          }
        }

        // Economy save guard: when door is healthy, save gold for Bed or first Console before turret/utility spending
        if (doorHpRatio >= 0.72) {
          if (
            nextBed &&
            room.bedLevel < maxBedLv &&
            room.power >= nextBed.costPower &&
            room.gold < nextBed.costGold
          ) {
            return;
          }
          if (
            emptyTile &&
            room.bedLevel >= 3 &&
            consoleCount === 0 &&
            room.gold < CONSOLE_LEVELS[0].costGold
          ) {
            return;
          }
        }

        // 5. Build Repair Station in mid/late game
        if (
          !earlyPace &&
          emptyTile &&
          repairCount < (nightSec >= 100 ? 2 : 1) &&
          room.gold >= SPECIAL_BUILDINGS.repair.costGold &&
          room.power >= SPECIAL_BUILDINGS.repair.costPower
        ) {
          room.gold -= SPECIAL_BUILDINGS.repair.costGold;
          room.power -= SPECIAL_BUILDINGS.repair.costPower;
          room.buildings.push({
            id: `ai_b_${sim.uidSeq++}`,
            kind: 'repair',
            level: 1,
            tx: emptyTile.tx,
            ty: emptyTile.ty,
            roomId: room.id,
            fireCdMs: 0,
            aimAngle: 0,
            recoil: 0,
          });
          return;
        }

        // 6. Late-game tactical defenses (Thorns / Fridge)
        if (
          nightSec >= 85 &&
          emptyTile &&
          thornsCount < 1 &&
          room.gold >= SPECIAL_BUILDINGS.thorns.costGold &&
          room.power >= SPECIAL_BUILDINGS.thorns.costPower
        ) {
          room.gold -= SPECIAL_BUILDINGS.thorns.costGold;
          room.power -= SPECIAL_BUILDINGS.thorns.costPower;
          room.buildings.push({
            id: `ai_b_${sim.uidSeq++}`,
            kind: 'thorns',
            level: 1,
            tx: emptyTile.tx,
            ty: emptyTile.ty,
            roomId: room.id,
            fireCdMs: 0,
            aimAngle: 0,
            recoil: 0,
          });
          return;
        }
        if (
          nightSec >= 110 &&
          emptyTile &&
          fridgeCount < 1 &&
          room.gold >= SPECIAL_BUILDINGS.fridge.costGold &&
          room.power >= SPECIAL_BUILDINGS.fridge.costPower
        ) {
          room.gold -= SPECIAL_BUILDINGS.fridge.costGold;
          room.power -= SPECIAL_BUILDINGS.fridge.costPower;
          room.buildings.push({
            id: `ai_b_${sim.uidSeq++}`,
            kind: 'fridge',
            level: 1,
            tx: emptyTile.tx,
            ty: emptyTile.ty,
            roomId: room.id,
            fireCdMs: 0,
            aimAngle: 0,
            recoil: 0,
          });
          return;
        }

        // 7. Upgrade turrets or add more up to cap
        const maxTurretLv = earlyPace ? 2 : midPace ? 5 : 8;
        const upgradableTurret = room.buildings
          .filter((b) => b.kind === 'turret' && b.level < maxTurretLv)
          .sort((a, b) => a.level - b.level)[0];
        if (upgradableTurret) {
          const nt = getNextTurretSpec(upgradableTurret.level);
          if (nt && room.gold >= nt.costGold && room.power >= nt.costPower) {
            room.gold -= nt.costGold;
            room.power -= nt.costPower;
            upgradableTurret.level = nt.level;
            return;
          }
        }
        if (emptyTile && turretCount < maxTurrets && room.gold >= TURRET_LEVELS[0].costGold) {
          room.gold -= TURRET_LEVELS[0].costGold;
          room.buildings.push({
            id: `ai_b_${sim.uidSeq++}`,
            kind: 'turret',
            level: 1,
            tx: emptyTile.tx,
            ty: emptyTile.ty,
            roomId: room.id,
            fireCdMs: 280,
            aimAngle: 0,
            recoil: 0,
          });
        }
        return;
      }

      const thinkCd = 1100 + Math.random() * 900;
      occ.aiThinkMs = Math.max(0, occ.aiThinkMs + thinkCd);

      const doorHpRatio = room.doorHp / Math.max(1, room.doorMaxHp);
      const turretCount = room.buildings.filter((b) => b.kind === 'turret').length;
      const consoleCount = room.buildings.filter((b) => b.kind === 'console').length;
      const repairCount = room.buildings.filter((b) => b.kind === 'repair').length;

      // 1. Emergency door upgrade when hurt!
      const nextDoor = getNextDoorSpec(room.doorLevel);
      if (
        nextDoor &&
        (doorHpRatio < 0.72 || room.doorLevel < room.bedLevel) &&
        room.gold >= nextDoor.costGold &&
        room.power >= nextDoor.costPower
      ) {
        room.gold -= nextDoor.costGold;
        room.power -= nextDoor.costPower;
        room.doorLevel = nextDoor.level;
        room.doorMaxHp = nextDoor.maxHp;
        room.doorHp = room.doorMaxHp;
        return;
      }

      // 2. Build early turrets (target 3-4)
      const emptyTile = room.tiles.find(
        (t) => !room.buildings.some((b) => b.tx === t.tx && b.ty === t.ty)
      );
      if (emptyTile && turretCount < 3 && room.gold >= TURRET_LEVELS[0].costGold) {
        room.gold -= TURRET_LEVELS[0].costGold;
        room.buildings.push({
          id: `ai_b_${simRef.current.uidSeq++}`,
          kind: 'turret',
          level: 1,
          tx: emptyTile.tx,
          ty: emptyTile.ty,
          roomId: room.id,
          fireCdMs: 250,
          aimAngle: 0,
          recoil: 0,
        });
        return;
      }

      // 3. Upgrade Bed for strong economy
      const nextBed = getNextBedSpec(room.bedLevel);
      if (
        nextBed &&
        room.bedLevel < 9 &&
        room.gold >= nextBed.costGold &&
        room.power >= nextBed.costPower
      ) {
        room.gold -= nextBed.costGold;
        room.power -= nextBed.costPower;
        room.bedLevel = nextBed.level;
        return;
      }

      // 4. Build Game Consoles for Power once bed >= Lv.4
      if (
        emptyTile &&
        room.bedLevel >= 4 &&
        consoleCount < 3 &&
        room.gold >= CONSOLE_LEVELS[0].costGold
      ) {
        room.gold -= CONSOLE_LEVELS[0].costGold;
        room.buildings.push({
          id: `ai_b_${simRef.current.uidSeq++}`,
          kind: 'console',
          level: 1,
          tx: emptyTile.tx,
          ty: emptyTile.ty,
          roomId: room.id,
          fireCdMs: 0,
          aimAngle: 0,
          recoil: 0,
        });
        return;
      }

      // 4.5 Upgrade lowest-level Game Console so late-game Classic/Endless AI rooms don't power-starve
      const maxConsoleLv =
        room.bedLevel >= 8 ? MAX_CONSOLE_LEVEL : room.bedLevel >= 6 ? 4 : 2;
      const upgradableConsole = room.buildings
        .filter((b) => b.kind === 'console' && b.level < maxConsoleLv)
        .sort((a, b) => a.level - b.level)[0];
      if (upgradableConsole) {
        const nc = getNextConsoleSpec(upgradableConsole.level);
        if (nc && room.gold >= nc.costGold && room.power >= nc.costPower) {
          room.gold -= nc.costGold;
          room.power -= nc.costPower;
          upgradableConsole.level = nc.level;
          return;
        }
      }

      // Economy save guard: when door is healthy, save gold for Bed or first Console before turret/utility spending
      if (doorHpRatio >= 0.72) {
        if (
          nextBed &&
          room.bedLevel < 9 &&
          room.power >= nextBed.costPower &&
          room.gold < nextBed.costGold
        ) {
          return;
        }
        if (
          emptyTile &&
          room.bedLevel >= 3 &&
          consoleCount === 0 &&
          room.gold < CONSOLE_LEVELS[0].costGold
        ) {
          return;
        }
      }

      // 5. Build Repair Station if damaged
      if (
        emptyTile &&
        repairCount < 1 &&
        room.gold >= SPECIAL_BUILDINGS.repair.costGold &&
        room.power >= SPECIAL_BUILDINGS.repair.costPower
      ) {
        room.gold -= SPECIAL_BUILDINGS.repair.costGold;
        room.power -= SPECIAL_BUILDINGS.repair.costPower;
        room.buildings.push({
          id: `ai_b_${simRef.current.uidSeq++}`,
          kind: 'repair',
          level: 1,
          tx: emptyTile.tx,
          ty: emptyTile.ty,
          roomId: room.id,
          fireCdMs: 0,
          aimAngle: 0,
          recoil: 0,
        });
        return;
      }

      // 5.5 AI Roommates adopt diverse Furry Specialty Towers (makes Spectate Cam lively!)
      if (emptyTile && room.bedLevel >= 3) {
        const favKinds: SpecialBuildingKind[] = ['honeyMortar', 'flameDragon', 'sakuraBlade', 'koiBell'];
        const favKind = favKinds[occ.name.charCodeAt(0) % favKinds.length];
        const favSpec = SPECIAL_BUILDINGS[favKind];
        const favCount = room.buildings.filter((b) => b.kind === favKind).length;
        if (
          favCount < Math.min(2, favSpec.maxPerRoom) &&
          room.gold >= favSpec.costGold &&
          room.power >= favSpec.costPower
        ) {
          room.gold -= favSpec.costGold;
          room.power -= favSpec.costPower;
          room.buildings.push({
            id: `ai_b_${simRef.current.uidSeq++}`,
            kind: favKind,
            level: 1,
            tx: emptyTile.tx,
            ty: emptyTile.ty,
            roomId: room.id,
            fireCdMs: 260,
            aimAngle: 0,
            recoil: 0,
          });
          return;
        }
      }

      // 6. Upgrade existing turret or build more turrets
      const upgradableTurret = room.buildings
        .filter((b) => b.kind === 'turret' && b.level < MAX_TURRET_LEVEL)
        .sort((a, b) => a.level - b.level)[0];
      if (upgradableTurret) {
        const nt = getNextTurretSpec(upgradableTurret.level);
        if (nt && room.gold >= nt.costGold && room.power >= nt.costPower) {
          room.gold -= nt.costGold;
          room.power -= nt.costPower;
          upgradableTurret.level = nt.level;
          return;
        }
      }
      if (emptyTile && turretCount < 6 && room.gold >= TURRET_LEVELS[0].costGold) {
        room.gold -= TURRET_LEVELS[0].costGold;
        room.buildings.push({
          id: `ai_b_${simRef.current.uidSeq++}`,
          kind: 'turret',
          level: 1,
          tx: emptyTile.tx,
          ty: emptyTile.ty,
          roomId: room.id,
          fireCdMs: 250,
          aimAngle: 0,
          recoil: 0,
        });
      }
    };

    const tick = (now: number) => {
      raf = 0;
      rafIdRef.current = 0;
      if (disposed || isExitingRef.current) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (occluded && renderedOccludedFrame) return;
      const dtMs = Math.min(48, Math.max(0, now - lastTime));
      const dtSec = dtMs / 1000;
      lastTime = now;
      const sim = simRef.current;

      const buildModalPaused = isEmptyTileModalOpen(sim);
      const isPausedByModal =
        shopOpenRef.current ||
        codexOpenRef.current ||
        topMenuOpenRef.current ||
        editingTouchLayoutRef.current ||
        buildModalPaused ||
        occluded;

      if (isPausedByModal) {
        kbDirKeysRef.current.clear();
        sim.keys.clear();
        clearTouchMovementKeys();
        clearGamepadMovementKeys();
      }

      if (sim.hitstopMs > 0) {
        sim.hitstopMs = Math.max(0, Math.min(75, sim.hitstopMs) - dtMs);
        if (sim.shakeMs > 0) sim.shakeMs = Math.max(0, sim.shakeMs - dtMs);
      }

      simTick: if (sim.phase === 'playing' && !isPausedByModal && sim.hitstopMs <= 0) {
        if (sim.emergencyRepairCdMs > 0) sim.emergencyRepairCdMs = Math.max(0, sim.emergencyRepairCdMs - dtMs);
        if (sim.hunterRageCdMs > 0) sim.hunterRageCdMs = Math.max(0, sim.hunterRageCdMs - dtMs);
        if (sim.hunterRecallCdMs > 0) sim.hunterRecallCdMs = Math.max(0, sim.hunterRecallCdMs - dtMs);
        if (sim.turretStunMs > 0) sim.turretStunMs = Math.max(0, sim.turretStunMs - dtMs);
        if (sim.doorUnderAttackMs > 0) sim.doorUnderAttackMs = Math.max(0, sim.doorUnderAttackMs - dtMs);
        if (sim.shakeMs > 0) sim.shakeMs = Math.max(0, sim.shakeMs - dtMs);
        for (const rId of Object.keys(sim.roomAttackMs)) {
          sim.roomAttackMs[rId] -= dtMs;
          if (sim.roomAttackMs[rId] <= 0) delete sim.roomAttackMs[rId];
        }
        if (sim.bannerMsg) {
          sim.bannerMsg.ttlMs -= dtMs;
          if (sim.bannerMsg.ttlMs <= 0) sim.bannerMsg = null;
        }

        // ---- 1. Countdown vs Night Timer ----
        if (sim.countdownSec > 0) {
          sim.countdownSec = Math.max(0, sim.countdownSec - dtSec);
          if (sim.countdownSec === 0) {
            sim.hunter.state = 'patrol';
            lyingFlatBgm.playGhostRoar();
            if (sim.mode === 'hunter') {
              // Ensure all 7 AI roommates have claimed rooms & locked doors when the hunt begins!
              for (const occ of sim.occupants) {
                if (!occ.isPlayer && occ.alive && !occ.inBed && !occ.isMinion) {
                  const free = sim.rooms.find((r) => !r.ownerId && !r.isBreached);
                  if (free) claimRoomAndSleep(occ, free);
                }
              }
              setBanner(
                '熄灯开猎！WASD / 点击房门移动，靠近自动挠门或空格猛挠！Q狂暴 / E震慑 / R血泉回血！',
                '#fb7185',
                4800
              );
            } else {
              setBanner('宿舍熄灯！暗影猎梦者已从中央血泉苏醒！', '#f43f5e', 4200);
              const player = sim.occupants.find((o) => o.isPlayer);
              if (player && !player.inBed) {
                setBanner('快进宿舍上床！猎梦者正在走廊巡逻！', '#fb7185', 4500);
              }
            }
          }
        } else {
          sim.elapsedNightSec += dtSec;
          if (sim.mode === 'classic' && sim.elapsedNightSec >= CLASSIC_DAWN_DURATION_SEC) {
            finishGame(true, '天亮了！成功坚守午夜宿舍直到黎明！');
          } else if (sim.mode === 'hunter' && sim.elapsedNightSec >= HUNTER_DAWN_DURATION_SEC) {
            const aliveLeft = sim.occupants.filter((o) => o.alive && !o.isMinion).length;
            if (aliveLeft > 0) {
              finishGame(
                false,
                `天亮了！仍有 ${aliveLeft} 位福瑞舍友坚守宿舍直到黎明！（已攻破 ${7 - aliveLeft}/7 间）`
              );
            }
          }
        }
        if (sim.phase !== 'playing') break simTick;

        // ---- 2. Player Movement / Hunter Control / Camera Pan ----
        const player = sim.occupants.find((o) => o.isPlayer);
        if (sim.mode === 'hunter') {
          const h = sim.hunter;
          if (sim.countdownSec <= 0 && h.state !== 'waiting') {
            let mx = 0;
            let my = 0;
            if (sim.keys.has('KeyW') || sim.keys.has('ArrowUp')) my -= 1;
            if (sim.keys.has('KeyS') || sim.keys.has('ArrowDown')) my += 1;
            if (sim.keys.has('KeyA') || sim.keys.has('ArrowLeft')) mx -= 1;
            if (sim.keys.has('KeyD') || sim.keys.has('ArrowRight')) mx += 1;

            const baseHunterSpeed = Math.max(134, h.speed + 36);
            const effMoveSpeed =
              baseHunterSpeed *
              (h.enragedMs > 0 ? 1.3 : 1) *
              (h.slowMs > 0 ? 1 - (h.slowPct ?? 0.35) : 1);

            if (mx !== 0 || my !== 0) {
              h.path = [];
              h.targetRoomId = null;
              const len = Math.hypot(mx, my) || 1;
              const nx = h.x + (mx / len) * effMoveSpeed * dtSec;
              const ny = h.y + (my / len) * effMoveSpeed * dtSec;
              h.facing = mx < 0 ? -1 : mx > 0 ? 1 : h.facing;
              if (canHunterStepAt(sim, nx, h.y)) h.x = nx;
              if (canHunterStepAt(sim, h.x, ny)) h.y = ny;
            } else if (h.path.length > 0) {
              const nxt = tileToWorldCenter(h.path[0].tx, h.path[0].ty);
              const dx = nxt.x - h.x;
              const dy = nxt.y - h.y;
              const d = Math.hypot(dx, dy);
              if (d < 7) {
                h.path.shift();
              } else {
                const step = Math.min(d, effMoveSpeed * dtSec);
                const nx = h.x + (dx / d) * step;
                const ny = h.y + (dy / d) * step;
                h.facing = dx < 0 ? -1 : 1;
                const prevX = h.x;
                const prevY = h.y;
                if (canHunterStepAt(sim, nx, ny)) {
                  h.x = nx;
                  h.y = ny;
                } else {
                  if (canHunterStepAt(sim, nx, h.y)) h.x = nx;
                  if (canHunterStepAt(sim, h.x, ny)) h.y = ny;
                  if (Math.abs(h.x - prevX) < 0.01 && Math.abs(h.y - prevY) < 0.01) {
                    steerHunterTowardAdjacentWalkable(sim, nxt.x, nxt.y, effMoveSpeed, dtSec);
                  }
                }
              }
            }

            // Passive gentle healing when standing on Blood Fountain courtyard
            const hTile = worldToTile(h.x, h.y);
            if (sim.grid[hTile.ty]?.[hTile.tx] === 'fountain' && h.hp < h.maxHp) {
              h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.08 * dtSec);
              if (Math.random() < 1 - Math.pow(1 - 0.16, dtSec * 60)) spawnParticles(h.x, h.y, '#ef4444', 2, 42, 'circle');
              if (now - fxThrottleRef.current.fountainHeal >= 1300) {
                fxThrottleRef.current.fountainHeal = now;
                getPixelFx().spawn('heal', h.x, h.y + 16, {
                  scale: 0.52,
                  palette: 'blood',
                  speed: 1.25,
                });
              }
            }

            // Auto-scratch any adjacent closed occupied door when cooldown is ready!
            if (h.atkCdMs <= 0) {
              let nearestDoorRoom: DormRoomState | null = null;
              let bestD = TILE_SIZE * 0.85;
              for (const r of sim.rooms) {
                if (!r.ownerId || r.isBreached || !r.doorClosed) continue;
                const outT = getDoorOutsideTile(r);
                const outPos = tileToWorldCenter(outT.tx, outT.ty);
                const d = Math.hypot(outPos.x - h.x, outPos.y - h.y);
                if (d <= bestD && (nearestDoorRoom === null || d < bestD)) {
                  bestD = d;
                  nearestDoorRoom = r;
                }
              }
              if (nearestDoorRoom) {
                scratchRoomDoor(nearestDoorRoom, false);
                if (sim.phase !== 'playing') break simTick;
              } else if (h.atkCdMs < 0) {
                h.atkCdMs = 0;
              }
            }
          }

          // Camera smoothly tracks active target (Hunter / Teammate) unless user dragged into 'free' view!
          if (sim.cameraTarget.kind === 'hunter') {
            sim.camX += (h.x - sim.camX) * Math.min(1, dtSec * 7);
            sim.camY += (h.y - sim.camY) * Math.min(1, dtSec * 7);
          } else if (sim.cameraTarget.kind === 'occupant') {
            const spOcc = sim.occupants.find(
              (o) => o.id === (sim.cameraTarget as { kind: 'occupant'; id: string }).id
            );
            if (spOcc && spOcc.alive) {
              const spRm = spOcc.roomId ? sim.rooms.find((r) => r.id === spOcc.roomId) : null;
              const goalX =
                spOcc.inBed && spRm
                  ? (tileToWorldCenter(spRm.bedTx, spRm.bedTy).x +
                      tileToWorldCenter(spRm.doorTx, spRm.doorTy).x) *
                    0.5
                  : spOcc.x;
              const goalY =
                spOcc.inBed && spRm
                  ? (tileToWorldCenter(spRm.bedTx, spRm.bedTy).y +
                      tileToWorldCenter(spRm.doorTx, spRm.doorTy).y) *
                    0.5
                  : spOcc.y;
              sim.camX += (goalX - sim.camX) * Math.min(1, dtSec * 6.5);
              sim.camY += (goalY - sim.camY) * Math.min(1, dtSec * 6.5);
            } else {
              sim.cameraTarget = { kind: 'hunter' };
            }
          }
        } else if (player && player.alive && !player.inBed) {
          let mx = 0;
          let my = 0;
          if (sim.keys.has('KeyW') || sim.keys.has('ArrowUp')) my -= 1;
          if (sim.keys.has('KeyS') || sim.keys.has('ArrowDown')) my += 1;
          if (sim.keys.has('KeyA') || sim.keys.has('ArrowLeft')) mx -= 1;
          if (sim.keys.has('KeyD') || sim.keys.has('ArrowRight')) mx += 1;

          const pSpeed = 148;
          if (mx !== 0 || my !== 0) {
            sim.playerPath = [];
            sim.playerTargetRoomId = null;
            const len = Math.hypot(mx, my) || 1;
            const nx = player.x + (mx / len) * pSpeed * dtSec;
            const ny = player.y + (my / len) * pSpeed * dtSec;
            player.facing = mx < 0 ? -1 : mx > 0 ? 1 : player.facing;
            player.animPhase += dtSec * 10;
            // Smoothly steer flashlight cone along walking direction!
            const walkAng = Math.atan2(my, mx);
            const diffA = Math.atan2(Math.sin(walkAng - sim.flashlightAngle), Math.cos(walkAng - sim.flashlightAngle));
            sim.flashlightAngle += diffA * Math.min(1, dtSec * 10);

            const isWalkablePoint = (px: number, py: number) => {
              if (
                px < TILE_SIZE ||
                px >= WORLD_WIDTH - TILE_SIZE ||
                py < TILE_SIZE ||
                py >= WORLD_HEIGHT - TILE_SIZE
              ) {
                return false;
              }
              const t = worldToTile(px, py);
              const tile = sim.grid[t.ty]?.[t.tx];
              if (tile === 'hallway' || tile === 'fountain' || tile === 'floor' || tile === 'bed') {
                return true;
              }
              if (tile === 'door') {
                const rm = sim.rooms.find((r) => r.doorTx === t.tx && r.doorTy === t.ty);
                return Boolean(rm && (!rm.doorClosed || rm.ownerId === player.id));
              }
              return false;
            };
            const canStepBox = (wx: number, wy: number) =>
              isWalkablePoint(wx - 6, wy - 6) &&
              isWalkablePoint(wx + 6, wy - 6) &&
              isWalkablePoint(wx - 6, wy + 6) &&
              isWalkablePoint(wx + 6, wy + 6);
            const curBoxValid = canStepBox(player.x, player.y);
            const canStepTo = (wx: number, wy: number) =>
              canStepBox(wx, wy) || (!curBoxValid && isWalkablePoint(wx, wy));
            if (canStepTo(nx, player.y)) player.x = nx;
            if (canStepTo(player.x, ny)) player.y = ny;
          } else if (sim.playerPath.length > 0) {
            const destTile = sim.playerPath[sim.playerPath.length - 1];
            const targetedRoom = sim.playerTargetRoomId
              ? sim.rooms.find((r) => r.id === sim.playerTargetRoomId) ?? null
              : destTile
                ? sim.rooms.find(
                    (r) =>
                      (r.bedTx === destTile.tx && r.bedTy === destTile.ty) ||
                      (r.doorTx === destTile.tx && r.doorTy === destTile.ty) ||
                      r.tiles.some((t) => t.tx === destTile.tx && t.ty === destTile.ty)
                  ) ?? null
                : null;
            if (targetedRoom && (targetedRoom.ownerId !== null || targetedRoom.isBreached)) {
              const unclaimed = sim.rooms.filter((r) => !r.ownerId && !r.isBreached);
              if (unclaimed.length > 0) {
                unclaimed.sort((a, b) => {
                  const ca = tileToWorldCenter(a.bedTx, a.bedTy);
                  const cb = tileToWorldCenter(b.bedTx, b.bedTy);
                  return (
                    Math.hypot(ca.x - player.x, ca.y - player.y) -
                    Math.hypot(cb.x - player.x, cb.y - player.y)
                  );
                });
                const nextBest = unclaimed[0];
                const curT = worldToTile(player.x, player.y);
                const rerouted = findTilePath(
                  sim.grid,
                  curT.tx,
                  curT.ty,
                  nextBest.bedTx,
                  nextBest.bedTy,
                  getOpenDoorsForMove(sim.rooms, curT, nextBest)
                );
                if (rerouted.length > 0) {
                  sim.playerTargetRoomId = nextBest.id;
                  sim.playerPath = rerouted;
                  showHotkeyToast('该宿舍已被抢占，已自动改道最近空房！', 'warn', 2400);
                  setBanner(`该宿舍已被抢占，已自动改道【${nextBest.name}】！`, '#fde047', 2600);
                } else {
                  sim.playerPath = [];
                  sim.playerTargetRoomId = null;
                }
              } else {
                sim.playerPath = [];
                sim.playerTargetRoomId = null;
              }
            }
            if (sim.playerPath.length > 0) {
              const nextT = sim.playerPath[0];
              const target = tileToWorldCenter(nextT.tx, nextT.ty);
              const dx = target.x - player.x;
              const dy = target.y - player.y;
              const d = Math.hypot(dx, dy);
              if (d < 5) {
                sim.playerPath.shift();
                if (sim.playerPath.length === 0) {
                  sim.playerTargetRoomId = null;
                }
              } else {
                player.x += (dx / d) * pSpeed * dtSec;
                player.y += (dy / d) * pSpeed * dtSec;
                player.facing = dx < 0 ? -1 : 1;
                player.animPhase += dtSec * 10;
                const walkAng = Math.atan2(dy, dx);
                const diffA = Math.atan2(
                  Math.sin(walkAng - sim.flashlightAngle),
                  Math.cos(walkAng - sim.flashlightAngle)
                );
                sim.flashlightAngle += diffA * Math.min(1, dtSec * 10);
              }
            }
          }

          // Auto-claim room if player walks onto an unclaimed bed!
          const pt = worldToTile(player.x, player.y);
          const roomAtBed = sim.rooms.find(
            (r) => !r.ownerId && !r.isBreached && Math.abs(r.bedTx - pt.tx) <= 1 && Math.abs(r.bedTy - pt.ty) <= 1 && sim.grid[pt.ty]?.[pt.tx] !== 'hallway'
          );
          if (roomAtBed && pt.tx === roomAtBed.bedTx && pt.ty === roomAtBed.bedTy) {
            claimRoomAndSleep(player, roomAtBed);
          }

          // Smooth camera follow player while running (or active spectate target!), respecting 'free' drag pan!
          if (sim.cameraTarget.kind === 'hunter') {
            sim.camX += (sim.hunter.x - sim.camX) * Math.min(1, dtSec * 6.5);
            sim.camY += (sim.hunter.y - sim.camY) * Math.min(1, dtSec * 6.5);
          } else if (sim.cameraTarget.kind === 'occupant') {
            const spOcc = sim.occupants.find((o) => o.id === (sim.cameraTarget as { kind: 'occupant'; id: string }).id);
            if (spOcc && spOcc.alive) {
              sim.camX += (spOcc.x - sim.camX) * Math.min(1, dtSec * 6.5);
              sim.camY += (spOcc.y - sim.camY) * Math.min(1, dtSec * 6.5);
            } else {
              sim.cameraTarget = { kind: 'self' };
            }
          } else if (sim.cameraTarget.kind === 'self') {
            sim.camX += (player.x - sim.camX) * Math.min(1, dtSec * 6.5);
            sim.camY += (player.y - sim.camY) * Math.min(1, dtSec * 6.5);
          }
        } else {
          // While lying in bed: WASD pans freely (switching to 'free'), otherwise smoothly tracks active Spectate target (Self / Teammate / Ghost)!
          const panSpeed = 360 / Math.max(MIN_CAM_ZOOM, sim.zoom);
          const panUp = sim.keys.has('KeyW') || sim.keys.has('ArrowUp');
          const panDown = sim.keys.has('KeyS') || sim.keys.has('ArrowDown');
          const panLeft = sim.keys.has('KeyA') || sim.keys.has('ArrowLeft');
          const panRight = sim.keys.has('KeyD') || sim.keys.has('ArrowRight');
          if (panUp || panDown || panLeft || panRight) {
            sim.cameraTarget = { kind: 'free' };
            if (panUp) sim.camY -= panSpeed * dtSec;
            if (panDown) sim.camY += panSpeed * dtSec;
            if (panLeft) sim.camX -= panSpeed * dtSec;
            if (panRight) sim.camX += panSpeed * dtSec;
          } else if (sim.cameraTarget.kind === 'hunter') {
            sim.camX += (sim.hunter.x - sim.camX) * Math.min(1, dtSec * 6.5);
            sim.camY += (sim.hunter.y - sim.camY) * Math.min(1, dtSec * 6.5);
          } else if (sim.cameraTarget.kind === 'occupant') {
            const spOcc = sim.occupants.find((o) => o.id === (sim.cameraTarget as { kind: 'occupant'; id: string }).id);
            if (spOcc && spOcc.alive) {
              const spRm = spOcc.roomId ? sim.rooms.find((r) => r.id === spOcc.roomId) : null;
              const goalX = spOcc.inBed && spRm ? (tileToWorldCenter(spRm.bedTx, spRm.bedTy).x + tileToWorldCenter(spRm.doorTx, spRm.doorTy).x) * 0.5 : spOcc.x;
              const goalY = spOcc.inBed && spRm ? (tileToWorldCenter(spRm.bedTx, spRm.bedTy).y + tileToWorldCenter(spRm.doorTx, spRm.doorTy).y) * 0.5 : spOcc.y;
              sim.camX += (goalX - sim.camX) * Math.min(1, dtSec * 6.5);
              sim.camY += (goalY - sim.camY) * Math.min(1, dtSec * 6.5);
            } else {
              sim.cameraTarget = { kind: 'self' };
            }
          } else if (sim.cameraTarget.kind === 'self' && sim.playerRoomId) {
            const pRm = sim.rooms.find((r) => r.id === sim.playerRoomId);
            if (pRm) {
              const bedP = tileToWorldCenter(pRm.bedTx, pRm.bedTy);
              const doorP = tileToWorldCenter(pRm.doorTx, pRm.doorTy);
              const gx = (bedP.x + doorP.x) * 0.5;
              const gy = (bedP.y + doorP.y) * 0.5;
              sim.camX += (gx - sim.camX) * Math.min(1, dtSec * 7.5);
              sim.camY += (gy - sim.camY) * Math.min(1, dtSec * 7.5);
            }
          }
        }

        // Clamp camera gently to world bounds (accounting for live zoom & object-cover visible viewport)
        const clampedCam = clampCameraToBounds(sim.camX, sim.camY, sim.zoom);
        sim.camX = clampedCam.x;
        sim.camY = clampedCam.y;

        // ---- 3. AI Roommates: Sprint to Claim Rooms OR Corrupted 伥鬼 Siege! ----
        for (const occ of sim.occupants) {
          if (occ.isPlayer || !occ.alive) continue;
          if (occ.isMinion) {
            // Corrupted 伥鬼 helps siege surviving occupied doors!
            occ.animPhase += dtSec * 9;
            let targetRoom =
              sim.rooms.find((r) => r.id === occ.targetRoomId && r.ownerId && !r.isBreached) ??
              null;
            if (!targetRoom) {
              let bestDist = Infinity;
              for (const r of sim.rooms) {
                if (!r.ownerId || r.isBreached) continue;
                const rOut = getDoorOutsideTile(r);
                const rOutPos = tileToWorldCenter(rOut.tx, rOut.ty);
                const dist = Math.hypot(rOutPos.x - occ.x, rOutPos.y - occ.y);
                if (dist < bestDist) {
                  bestDist = dist;
                  targetRoom = r;
                }
              }
            }
            if (targetRoom) {
              occ.targetRoomId = targetRoom.id;
              const outTile = getDoorOutsideTile(targetRoom);
              const outPos = tileToWorldCenter(outTile.tx, outTile.ty);
              const distToDoor = Math.hypot(outPos.x - occ.x, outPos.y - occ.y);
              if (distToDoor > 16) {
                let path = sim.minionPaths[occ.id];
                const lastWp = path && path.length > 0 ? path[path.length - 1] : null;
                if (
                  !path ||
                  path.length === 0 ||
                  !lastWp ||
                  lastWp.tx !== outTile.tx ||
                  lastWp.ty !== outTile.ty
                ) {
                  const curT = worldToTile(occ.x, occ.y);
                  const insideRm = findRoomContainingTile(sim.rooms, curT.tx, curT.ty);
                  const allowDoor =
                    insideRm && (!insideRm.doorClosed || insideRm.isBreached)
                      ? { tx: insideRm.doorTx, ty: insideRm.doorTy }
                      : undefined;
                  path = findTilePath(
                    sim.grid,
                    curT.tx,
                    curT.ty,
                    outTile.tx,
                    outTile.ty,
                    allowDoor
                  );
                  sim.minionPaths[occ.id] = path;
                }
                if (path.length > 0) {
                  const nxt = tileToWorldCenter(path[0].tx, path[0].ty);
                  const dx = nxt.x - occ.x;
                  const dy = nxt.y - occ.y;
                  const d = Math.hypot(dx, dy);
                  if (d < 8) {
                    path.shift();
                  } else {
                    occ.x += (dx / d) * 78 * dtSec;
                    occ.y += (dy / d) * 78 * dtSec;
                    occ.facing = dx < 0 ? -1 : 1;
                  }
                } else if (distToDoor <= TILE_SIZE * 1.6) {
                  const dx = outPos.x - occ.x;
                  const dy = outPos.y - occ.y;
                  occ.x += (dx / distToDoor) * 78 * dtSec;
                  occ.y += (dy / distToDoor) * 78 * dtSec;
                  occ.facing = dx < 0 ? -1 : 1;
                }
                if (occ.aiThinkMs < 0) occ.aiThinkMs = 0;
              } else {
                sim.minionPaths[occ.id] = [];
                occ.aiThinkMs -= dtMs;
                if (occ.aiThinkMs <= 0) {
                  const fridgeLvSum = targetRoom.buildings
                    .filter((b) => b.kind === 'fridge')
                    .reduce((sum, b) => sum + b.level, 0);
                  const fridgeSlowFactor = Math.pow(
                    1 - (SPECIAL_BUILDINGS.fridge.atkSlowPct ?? 0.2),
                    fridgeLvSum
                  );
                  const minionIntervalMs = 1150 / Math.max(0.2, fridgeSlowFactor);
                  occ.aiThinkMs = Math.max(0, occ.aiThinkMs + minionIntervalMs);
                  const minionDmg = Math.max(8, Math.round(sim.hunter.atkDamage * 0.35));
                  const dPos = tileToWorldCenter(targetRoom.doorTx, targetRoom.doorTy);
                  if (targetRoom.shieldActiveMs <= 0) {
                    targetRoom.doorHp = Math.max(0, targetRoom.doorHp - minionDmg);
                    tryTriggerFirstShield(targetRoom);
                    tryTriggerRoomShield(targetRoom);
                    sim.roomAttackMs[targetRoom.id] = 2200;
                    if (now - fxThrottleRef.current.clawSwipe >= 200) {
                      fxThrottleRef.current.clawSwipe = now;
                      getPixelFx().spawn('claw_swipe', dPos.x, dPos.y + 14, {
                        scale: 0.42,
                        flip: dPos.x < occ.x,
                        palette: 'shadow',
                        speed: 1.3,
                      });
                    }
                    spawnParticles(dPos.x, dPos.y, '#c084fc', 5, 55, 'spark');
                    if (targetRoom.id === sim.playerRoomId) {
                      sim.doorUnderAttackMs = 2400;
                      lyingFlatBgm.playDoorScratch();
                    }
                    if (targetRoom.doorHp <= 0) {
                      breachRoom(targetRoom);
                      if (sim.phase !== 'playing') break;
                    }
                  } else if (now - fxThrottleRef.current.shieldBlock >= 200) {
                    fxThrottleRef.current.shieldBlock = now;
                    getPixelFx().spawn('shield_block', dPos.x, dPos.y + 14, {
                      scale: 0.44,
                      flip: occ.x < dPos.x,
                      palette: 'ice',
                      speed: 1.3,
                    });
                  }
                }
              }
            }
            continue;
          }

          if (!occ.inBed) {
            // Claim a free room via BFS tile pathfinding (no wall-phasing!)
            let targetRoom = sim.rooms.find(
              (r) => r.id === occ.targetRoomId && !r.ownerId && !r.isBreached
            );
            let reroutedRoom = false;
            if (!targetRoom) {
              const freeRooms = sim.rooms.filter((r) => !r.ownerId && !r.isBreached);
              if (freeRooms.length > 0) {
                freeRooms.sort((a, b) => {
                  const ca = tileToWorldCenter(a.bedTx, a.bedTy);
                  const cb = tileToWorldCenter(b.bedTx, b.bedTy);
                  return Math.hypot(ca.x - occ.x, ca.y - occ.y) - Math.hypot(cb.x - occ.x, cb.y - occ.y);
                });
                targetRoom = freeRooms[0];
                occ.targetRoomId = targetRoom.id;
                sim.aiRoomPaths.delete(occ.id);
                reroutedRoom = true;
              } else {
                occ.targetRoomId = null;
                sim.aiRoomPaths.delete(occ.id);
              }
            }
            if (targetRoom) {
              const bedPos = tileToWorldCenter(targetRoom.bedTx, targetRoom.bedTy);
              const distToBed = Math.hypot(bedPos.x - occ.x, bedPos.y - occ.y);
              if (distToBed < 16) {
                sim.aiRoomPaths.delete(occ.id);
                claimRoomAndSleep(occ, targetRoom);
              } else {
                let path = reroutedRoom ? undefined : sim.aiRoomPaths.get(occ.id);
                const lastWp = path && path.length > 0 ? path[path.length - 1] : null;
                if (
                  !path ||
                  path.length === 0 ||
                  !lastWp ||
                  lastWp.tx !== targetRoom.bedTx ||
                  lastWp.ty !== targetRoom.bedTy
                ) {
                  const curT = worldToTile(occ.x, occ.y);
                  path = findTilePath(
                    sim.grid,
                    curT.tx,
                    curT.ty,
                    targetRoom.bedTx,
                    targetRoom.bedTy,
                    getOpenDoorsForMove(sim.rooms, curT, targetRoom)
                  );
                  sim.aiRoomPaths.set(occ.id, path);
                }
                const sp = sim.mode === 'hunter' ? 185 : 115;
                if (path.length > 0) {
                  const nxt = tileToWorldCenter(path[0].tx, path[0].ty);
                  const dx = nxt.x - occ.x;
                  const dy = nxt.y - occ.y;
                  const d = Math.hypot(dx, dy);
                  if (d < 8) {
                    path.shift();
                  } else {
                    occ.x += (dx / d) * sp * dtSec;
                    occ.y += (dy / d) * sp * dtSec;
                    occ.facing = dx < 0 ? -1 : 1;
                    occ.animPhase += dtSec * 9;
                  }
                } else {
                  const curT = worldToTile(occ.x, occ.y);
                  if (curT.tx === targetRoom.bedTx && curT.ty === targetRoom.bedTy) {
                    sim.aiRoomPaths.delete(occ.id);
                    claimRoomAndSleep(occ, targetRoom);
                  }
                }
              }
            }
          } else if (occ.roomId) {
            const rm = sim.rooms.find((r) => r.id === occ.roomId);
            if (rm && !rm.isBreached) {
              runAiRoommateUpgrade(rm, dtMs, occ);
            }
          }
        }
        if (sim.phase !== 'playing') break simTick;

        // ---- 4. Room Economy, Repair Stations, Energy Shields & Turret Combat ----
        const hasteMult = 1 + shopRef.current.turretHasteLv * 0.06;
        const powerBoostMult = 1 + shopRef.current.powerBoostLv * 0.12;

        for (const room of sim.rooms) {
          if (room.shieldActiveMs > 0) room.shieldActiveMs = Math.max(0, room.shieldActiveMs - dtMs);
          if (room.shieldCdMs > 0) room.shieldCdMs = Math.max(0, room.shieldCdMs - dtMs);
          if (room.repairBoostMs > 0) room.repairBoostMs = Math.max(0, room.repairBoostMs - dtMs);

          const owner = room.ownerId
            ? sim.occupants.find((o) => o.id === room.ownerId && o.alive && o.inBed)
            : null;
          if (!owner || room.isBreached) continue;

          // Bed & Mine Gold/sec
          let gps = getBedSpec(room.bedLevel).goldPerSec;
          let pps = 0;
          let repairPctPerSec = 0;

          for (const b of room.buildings) {
            if (b.recoil > 0) b.recoil = Math.max(0, b.recoil - dtSec * 6);
            if (b.kind === 'mine') {
              const mineRates = SPECIAL_BUILDINGS.mine.goldPerSecByLevel ?? [8, 24, 64];
              gps += mineRates[Math.min(mineRates.length - 1, Math.max(0, b.level - 1))];
            } else if (b.kind === 'console') {
              const mult = room.id === sim.playerRoomId ? powerBoostMult : 1;
              pps += getConsoleSpec(b.level).powerPerSec * mult;
            } else if (b.kind === 'repair') {
              repairPctPerSec += (SPECIAL_BUILDINGS.repair.repairPctPerSec ?? 0.02) * b.level;
            }
          }

          room.goldAccum += gps * dtSec;
          if (room.goldAccum >= 1) {
            const wholeG = Math.floor(room.goldAccum);
            room.gold += wholeG;
            room.goldAccum -= wholeG;
            if (room.id === sim.playerRoomId && wholeG >= 1 && Math.random() < 0.25) {
              const bPos = tileToWorldCenter(room.bedTx, room.bedTy);
              spawnPopup(bPos.x + (Math.random() - 0.5) * 14, bPos.y - 16, `+${wholeG}`, '#fde047', 0.86);
            }
          }

          if (pps > 0) {
            room.powerAccum += pps * dtSec;
            if (room.powerAccum >= 1) {
              const wholeP = Math.floor(room.powerAccum);
              room.power += wholeP;
              room.powerAccum -= wholeP;
            }
          }

          // Auto-Repair Stations + Emergency Repair Boost
          if (room.doorClosed && room.doorHp > 0 && room.doorHp < room.doorMaxHp) {
            const totalHealPct = repairPctPerSec + (room.repairBoostMs > 0 ? 0.045 : 0);
            if (totalHealPct > 0) {
              room.doorHp = Math.min(room.doorMaxHp, room.doorHp + room.doorMaxHp * totalHealPct * dtSec);
              if (room.doorMaxHp - room.doorHp < 0.5) {
                room.doorHp = room.doorMaxHp;
              }
              if (
                room.id === sim.playerRoomId &&
                now - fxThrottleRef.current.doorRegen >= 1250
              ) {
                fxThrottleRef.current.doorRegen = now;
                const dPos = tileToWorldCenter(room.doorTx, room.doorTy);
                getPixelFx().spawn('heal', dPos.x, dPos.y + 16, {
                  scale: 0.46,
                  palette: 'heal',
                  speed: 1.3,
                  alpha: 0.9,
                });
              }
            }
          }

          // Permanent Shop Perk: First-time emergency shield when player's door drops below 40% HP
          tryTriggerFirstShield(room);

          // Energy Shield Auto-Trigger when door HP drops below configured threshold!
          tryTriggerRoomShield(room);

          // Defensive Turrets & Offense Towers Firing at Dream Hunter!
          if (sim.hunter.state !== 'waiting' && sim.turretStunMs <= 0) {
            // Koi Bell resonance aura: each Koi Bell in this room boosts ALL room turrets' fire rate by +16%!
            const koiBellCount = room.buildings.filter((x) => x.kind === 'koiBell').length;
            const koiHasteMult = 1 + koiBellCount * 0.16;

            for (const b of room.buildings) {
              if (
                b.kind !== 'turret' &&
                b.kind !== 'iceTower' &&
                b.kind !== 'lightningTower' &&
                b.kind !== 'spellAltar' &&
                b.kind !== 'honeyMortar' &&
                b.kind !== 'flameDragon' &&
                b.kind !== 'sakuraBlade' &&
                b.kind !== 'koiBell'
              ) {
                continue;
              }
              if (b.fireCdMs > 0) b.fireCdMs -= dtMs;
              if (b.fireCdMs > 0) continue;

              const bPos = tileToWorldCenter(b.tx, b.ty);
              const distPx = Math.hypot(sim.hunter.x - bPos.x, sim.hunter.y - bPos.y);
              const effHaste = (room.id === sim.playerRoomId ? hasteMult : 1) * koiHasteMult;
              let fired = false;

              if (b.kind === 'turret') {
                const sp = getTurretSpec(b.level);
                if (distPx <= sp.rangeTiles * TILE_SIZE) {
                  b.aimAngle = Math.atan2(sim.hunter.y - bPos.y, sim.hunter.x - bPos.x);
                  b.recoil = 1;
                  b.fireCdMs = Math.max(0, b.fireCdMs + sp.fireCooldownMs / effHaste);
                  fired = true;
                  pushProjectileCapped(sim.projectiles, {
                    id: `pr_${sim.uidSeq++}`,
                    x: bPos.x,
                    y: bPos.y,
                    vx: Math.cos(b.aimAngle) * sp.projectileSpeed,
                    vy: Math.sin(b.aimAngle) * sp.projectileSpeed,
                    targetX: sim.hunter.x,
                    targetY: sim.hunter.y,
                    speed: sp.projectileSpeed,
                    damage: sp.damage,
                    style: sp.projectileStyle,
                    color: sp.color,
                    glowColor: sp.glowColor,
                    radius: b.level >= 7 ? 6 : 4,
                    roomId: room.id,
                    sourceKind: 'turret',
                    lifeMs: 1100,
                    maxLifeMs: 1100,
                  });
                  if (room.id === sim.playerRoomId) {
                    lyingFlatBgm.playTurretShot(b.level >= 5 ? 'laser' : 'basic');
                  }
                }
              } else if (b.kind === 'iceTower') {
                const sp = SPECIAL_BUILDINGS.iceTower;
                if (distPx <= (sp.rangeTiles ?? 4.8) * TILE_SIZE) {
                  b.aimAngle = Math.atan2(sim.hunter.y - bPos.y, sim.hunter.x - bPos.x);
                  b.recoil = 1;
                  b.fireCdMs = Math.max(0, b.fireCdMs + (sp.cooldownMs ?? 1250) / effHaste);
                  fired = true;
                  pushProjectileCapped(sim.projectiles, {
                    id: `pr_${sim.uidSeq++}`,
                    x: bPos.x,
                    y: bPos.y,
                    vx: Math.cos(b.aimAngle) * 320,
                    vy: Math.sin(b.aimAngle) * 320,
                    targetX: sim.hunter.x,
                    targetY: sim.hunter.y,
                    speed: 320,
                    damage: (sp.damage ?? 42) * b.level,
                    style: 'frost',
                    color: '#38bdf8',
                    glowColor: '#e0f2fe',
                    radius: 5,
                    roomId: room.id,
                    sourceKind: 'iceTower',
                    slowMs: sp.slowDurationMs ?? 2400,
                    slowPct: sp.moveSlowPct ?? 0.35,
                    lifeMs: 1200,
                    maxLifeMs: 1200,
                  });
                  if (room.id === sim.playerRoomId) lyingFlatBgm.playTurretShot('ice');
                }
              } else if (b.kind === 'lightningTower') {
                const sp = SPECIAL_BUILDINGS.lightningTower;
                if (distPx <= (sp.rangeTiles ?? 5.0) * TILE_SIZE) {
                  b.aimAngle = Math.atan2(sim.hunter.y - bPos.y, sim.hunter.x - bPos.x);
                  b.recoil = 0.8;
                  b.fireCdMs = Math.max(0, b.fireCdMs + (sp.cooldownMs ?? 420) / effHaste);
                  fired = true;
                  // Instant lightning arc hit + visible projectile streak!
                  pushProjectileCapped(sim.projectiles, {
                    id: `pr_${sim.uidSeq++}`,
                    x: bPos.x,
                    y: bPos.y,
                    vx: Math.cos(b.aimAngle) * 640,
                    vy: Math.sin(b.aimAngle) * 640,
                    targetX: sim.hunter.x,
                    targetY: sim.hunter.y,
                    speed: 640,
                    damage: (sp.damage ?? 115) * b.level,
                    style: 'lightning',
                    color: '#818cf8',
                    glowColor: '#e0e7ff',
                    radius: 5,
                    roomId: room.id,
                    sourceKind: 'lightningTower',
                    lifeMs: 900,
                    maxLifeMs: 900,
                  });
                  if (room.id === sim.playerRoomId) lyingFlatBgm.playTurretShot('lightning');
                }
              } else if (b.kind === 'spellAltar') {
                const sp = SPECIAL_BUILDINGS.spellAltar;
                if (distPx <= (sp.rangeTiles ?? 5.6) * TILE_SIZE) {
                  b.aimAngle = Math.atan2(sim.hunter.y - bPos.y, sim.hunter.x - bPos.x);
                  b.recoil = 1;
                  b.fireCdMs = Math.max(0, b.fireCdMs + (sp.cooldownMs ?? 8000) / effHaste);
                  fired = true;
                  const pctDmg = Math.round(sim.hunter.maxHp * (sp.pctMaxHpDamage ?? 0.045));
                  pushProjectileCapped(sim.projectiles, {
                    id: `pr_${sim.uidSeq++}`,
                    x: bPos.x,
                    y: bPos.y,
                    vx: Math.cos(b.aimAngle) * 420,
                    vy: Math.sin(b.aimAngle) * 420,
                    targetX: sim.hunter.x,
                    targetY: sim.hunter.y,
                    speed: 420,
                    damage: (sp.damage ?? 180) * b.level + pctDmg,
                    style: 'talisman',
                    color: '#f43f5e',
                    glowColor: '#fecdd3',
                    radius: 7,
                    roomId: room.id,
                    sourceKind: 'spellAltar',
                    knockbackPx: sp.knockbackPx ?? 54,
                    lifeMs: 1800,
                    maxLifeMs: 1800,
                  });
                  if (room.id === sim.playerRoomId) lyingFlatBgm.playTurretShot('spell');
                }
              } else if (b.kind === 'honeyMortar') {
                const sp = SPECIAL_BUILDINGS.honeyMortar;
                if (distPx <= (sp.rangeTiles ?? 4.8) * TILE_SIZE) {
                  b.aimAngle = Math.atan2(sim.hunter.y - bPos.y, sim.hunter.x - bPos.x);
                  b.recoil = 1;
                  b.fireCdMs = Math.max(0, b.fireCdMs + (sp.cooldownMs ?? 1350) / effHaste);
                  fired = true;
                  pushProjectileCapped(sim.projectiles, {
                    id: `pr_${sim.uidSeq++}`,
                    x: bPos.x,
                    y: bPos.y,
                    vx: Math.cos(b.aimAngle) * 300,
                    vy: Math.sin(b.aimAngle) * 300,
                    targetX: sim.hunter.x,
                    targetY: sim.hunter.y,
                    speed: 300,
                    damage: (sp.damage ?? 34) * b.level,
                    style: 'honey',
                    color: '#f59e0b',
                    glowColor: '#fef08a',
                    radius: 6,
                    roomId: room.id,
                    sourceKind: 'honeyMortar',
                    slowMs: sp.slowDurationMs ?? 3200,
                    slowPct: sp.moveSlowPct ?? 0.45,
                    lifeMs: 1300,
                    maxLifeMs: 1300,
                  });
                  if (room.id === sim.playerRoomId) lyingFlatBgm.playTurretShot('basic');
                }
              } else if (b.kind === 'flameDragon') {
                const sp = SPECIAL_BUILDINGS.flameDragon;
                if (distPx <= (sp.rangeTiles ?? 4.2) * TILE_SIZE) {
                  b.aimAngle = Math.atan2(sim.hunter.y - bPos.y, sim.hunter.x - bPos.x);
                  b.recoil = 0.9;
                  b.fireCdMs = Math.max(0, b.fireCdMs + (sp.cooldownMs ?? 520) / effHaste);
                  fired = true;
                  pushProjectileCapped(sim.projectiles, {
                    id: `pr_${sim.uidSeq++}`,
                    x: bPos.x,
                    y: bPos.y,
                    vx: Math.cos(b.aimAngle) * 390,
                    vy: Math.sin(b.aimAngle) * 390,
                    targetX: sim.hunter.x,
                    targetY: sim.hunter.y,
                    speed: 390,
                    damage: (sp.damage ?? 78) * b.level,
                    style: 'flameCone',
                    color: '#f97316',
                    glowColor: '#fde047',
                    radius: 6,
                    roomId: room.id,
                    sourceKind: 'flameDragon',
                    lifeMs: 950,
                    maxLifeMs: 950,
                  });
                  if (room.id === sim.playerRoomId) lyingFlatBgm.playTurretShot('laser');
                }
              } else if (b.kind === 'sakuraBlade') {
                const sp = SPECIAL_BUILDINGS.sakuraBlade;
                if (distPx <= (sp.rangeTiles ?? 5.4) * TILE_SIZE) {
                  b.aimAngle = Math.atan2(sim.hunter.y - bPos.y, sim.hunter.x - bPos.x);
                  b.recoil = 1;
                  b.fireCdMs = Math.max(0, b.fireCdMs + (sp.cooldownMs ?? 640) / effHaste);
                  fired = true;
                  pushProjectileCapped(sim.projectiles, {
                    id: `pr_${sim.uidSeq++}`,
                    x: bPos.x,
                    y: bPos.y,
                    vx: Math.cos(b.aimAngle) * 480,
                    vy: Math.sin(b.aimAngle) * 480,
                    targetX: sim.hunter.x,
                    targetY: sim.hunter.y,
                    speed: 480,
                    damage: (sp.damage ?? 135) * b.level,
                    style: 'sakuraBlade',
                    color: '#f472b6',
                    glowColor: '#fbcfe8',
                    radius: 7,
                    roomId: room.id,
                    sourceKind: 'sakuraBlade',
                    lifeMs: 1100,
                    maxLifeMs: 1100,
                  });
                  if (room.id === sim.playerRoomId) lyingFlatBgm.playTurretShot('laser');
                }
              } else if (b.kind === 'koiBell') {
                const sp = SPECIAL_BUILDINGS.koiBell;
                if (distPx <= (sp.rangeTiles ?? 5.0) * TILE_SIZE) {
                  b.aimAngle = Math.atan2(sim.hunter.y - bPos.y, sim.hunter.x - bPos.x);
                  b.recoil = 1;
                  b.fireCdMs = Math.max(0, b.fireCdMs + (sp.cooldownMs ?? 2600) / effHaste);
                  fired = true;
                  pushProjectileCapped(sim.projectiles, {
                    id: `pr_${sim.uidSeq++}`,
                    x: bPos.x,
                    y: bPos.y,
                    vx: Math.cos(b.aimAngle) * 350,
                    vy: Math.sin(b.aimAngle) * 350,
                    targetX: sim.hunter.x,
                    targetY: sim.hunter.y,
                    speed: 350,
                    damage: (sp.damage ?? 95) * b.level,
                    style: 'sonicRing',
                    color: '#eab308',
                    glowColor: '#fef9c3',
                    radius: 8,
                    roomId: room.id,
                    sourceKind: 'koiBell',
                    knockbackPx: sp.knockbackPx ?? 26,
                    lifeMs: 1200,
                    maxLifeMs: 1200,
                  });
                  if (room.id === sim.playerRoomId) lyingFlatBgm.playTurretShot('spell');
                }
              }
              if (!fired && b.fireCdMs < 0) {
                b.fireCdMs = 0;
              }
            }
          }
        }

        // ---- 5. Projectiles Update ----
        for (const pr of sim.projectiles) {
          pr.lifeMs -= dtMs;
          // Gentle homing toward Dream Hunter so shots feel crisp and never miss around corners!
          const dx = sim.hunter.x - pr.x;
          const dy = sim.hunter.y - pr.y;
          const d = Math.hypot(dx, dy);
          const step = pr.speed * dtSec;
          if (d <= Math.max(18, step)) {
            pr.lifeMs = 0;
            const srcRoom = sim.rooms.find((r) => r.id === pr.roomId);
            spawnTurretImpactFx(pr, sim.hunter.x, sim.hunter.y);
            const prevWave = sim.wave;
            damageHunter(
              pr.damage,
              srcRoom,
              pr.x,
              pr.y,
              pr.color,
              pr.slowMs ?? 0,
              pr.knockbackPx ?? 0,
              pr.slowPct ?? 0,
              pr.vx,
              pr.vy
            );
            if (sim.phase !== 'playing' || sim.wave !== prevWave) {
              break;
            }
            // Bespoke per-projectile Furry impact bursts!
            if (pr.style === 'honey') {
              if (sim.honeyPuddles.length < 16) {
                sim.honeyPuddles.push({
                  id: `hp_${sim.uidSeq++}`,
                  x: sim.hunter.x,
                  y: sim.hunter.y + 7,
                  radius: 15,
                  lifeMs: 3200,
                  maxLifeMs: 3200,
                });
              }
              spawnParticles(sim.hunter.x, sim.hunter.y, '#f59e0b', 7, 68, 'circle');
              spawnParticles(sim.hunter.x, sim.hunter.y, '#fde047', 4, 48, 'square');
            } else if (pr.style === 'flameCone') {
              spawnParticles(sim.hunter.x, sim.hunter.y, '#f97316', 6, 85, 'spark');
              spawnParticles(sim.hunter.x, sim.hunter.y, '#fef08a', 3, 55, 'circle');
            } else if (pr.style === 'sakuraBlade') {
              spawnParticles(sim.hunter.x, sim.hunter.y, '#f472b6', 8, 92, 'square');
              spawnParticles(sim.hunter.x, sim.hunter.y, '#fbcfe8', 1, 18, 'ring');
            } else if (pr.style === 'sonicRing') {
              spawnParticles(sim.hunter.x, sim.hunter.y, '#eab308', 2, 24, 'ring');
              spawnParticles(sim.hunter.x, sim.hunter.y, '#fef9c3', 6, 75, 'spark');
            } else if (pr.style === 'lightning') {
              spawnParticles(sim.hunter.x, sim.hunter.y, '#38bdf8', 7, 105, 'spark');
              spawnParticles(sim.hunter.x, sim.hunter.y, '#e0f2fe', 1, 16, 'ring');
            }
          } else {
            pr.vx = (dx / d) * pr.speed;
            pr.vy = (dy / d) * pr.speed;
            pr.x += pr.vx * dtSec;
            pr.y += pr.vy * dtSec;
          }
        }
        sim.projectiles = sim.projectiles.filter((p) => p.lifeMs > 0);
        if (sim.phase !== 'playing') break simTick;

        // ---- 6. Dream Hunter Boss AI ----
        const h = sim.hunter;
        if (h.hurtFlashMs > 0) h.hurtFlashMs = Math.max(0, h.hurtFlashMs - dtMs);
        if (h.swipeAnimMs > 0) h.swipeAnimMs = Math.max(0, h.swipeAnimMs - dtMs);
        if (h.enragedMs > 0) h.enragedMs = Math.max(0, h.enragedMs - dtMs);
        if ((h.iceSlowMs ?? 0) > 0) {
          h.iceSlowMs = Math.max(0, (h.iceSlowMs ?? 0) - dtMs);
        }
        if ((h.honeySlowMs ?? 0) > 0) {
          h.honeySlowMs = Math.max(0, (h.honeySlowMs ?? 0) - dtMs);
        }
        if (h.state !== 'waiting' && h.hp > 0 && sim.honeyPuddles.length > 0) {
          for (const pd of sim.honeyPuddles) {
            if (pd.lifeMs <= 0) continue;
            if (Math.hypot(h.x - pd.x, h.y + 7 - pd.y) <= pd.radius) {
              h.honeySlowMs = Math.max(h.honeySlowMs ?? 0, 450);
              break;
            }
          }
        }
        syncHunterEffectiveSlow(h);
        if (h.shockAnimMs > 0) h.shockAnimMs = Math.max(0, h.shockAnimMs - dtMs);
        if (h.atkCdMs > 0) h.atkCdMs -= dtMs;
        if (h.shockCdMs > 0) h.shockCdMs = Math.max(0, h.shockCdMs - dtMs);
        if (sim.hunterRepathCdMs > 0) sim.hunterRepathCdMs = Math.max(0, sim.hunterRepathCdMs - dtMs);

        if (sim.phase === 'playing' && h.hp > 0 && h.state !== 'waiting' && sim.mode !== 'hunter') {
          const effSpeed =
            h.speed * (h.enragedMs > 0 ? 1.28 : 1) * (h.slowMs > 0 ? 1 - (h.slowPct ?? 0.35) : 1);

          // Shared exposed-player catch check before state-specific branches
          if (player && player.alive && !player.inBed && Math.hypot(player.x - h.x, player.y - h.y) < 22) {
            player.alive = false;
            finishGame(false, '未能及时躺平进屋，在走廊被暗影猎梦者抓住了！');
            break simTick;
          }

          if (h.state === 'retreatHeal') {
            const fc = tileToWorldCenter(sim.fountainCenter.tx, sim.fountainCenter.ty);
            if (h.path.length > 0) {
              const nxt = tileToWorldCenter(h.path[0].tx, h.path[0].ty);
              const dx = nxt.x - h.x;
              const dy = nxt.y - h.y;
              const d = Math.hypot(dx, dy);
              if (d < 8) {
                h.path.shift();
              } else {
                const moveSpeed = effSpeed * 1.15;
                const stepSpeed = Math.min(moveSpeed, d / Math.max(dtSec, 0.001));
                const moved = stepHunterWithCollision(
                  sim,
                  (dx / d) * stepSpeed,
                  (dy / d) * stepSpeed,
                  dtSec
                );
                if (!moved) {
                  steerHunterTowardAdjacentWalkable(sim, nxt.x, nxt.y, effSpeed, dtSec);
                  if (sim.hunterRepathCdMs <= 0) {
                    h.path = findHunterPath(sim, sim.fountainCenter.tx, sim.fountainCenter.ty);
                    sim.hunterRepathCdMs = 400;
                  }
                }
              }
            } else {
              const dx = fc.x - h.x;
              const dy = fc.y - h.y;
              const d = Math.hypot(dx, dy);
              if (d > 14) {
                const curT = worldToTile(h.x, h.y);
                const nearFountain =
                  (curT.tx === sim.fountainCenter.tx && curT.ty === sim.fountainCenter.ty) ||
                  d <= TILE_SIZE * 1.25;
                if (nearFountain) {
                  const stepSpeed = Math.min(effSpeed, d / Math.max(dtSec, 0.001));
                  const moved = stepHunterWithCollision(
                    sim,
                    (dx / d) * stepSpeed,
                    (dy / d) * stepSpeed,
                    dtSec
                  );
                  if (!moved) {
                    steerHunterTowardAdjacentWalkable(sim, fc.x, fc.y, effSpeed, dtSec);
                    if (sim.hunterRepathCdMs <= 0) {
                      h.path = findHunterPath(sim, sim.fountainCenter.tx, sim.fountainCenter.ty);
                      sim.hunterRepathCdMs = 400;
                    }
                  }
                } else {
                  if (sim.hunterRepathCdMs <= 0) {
                    h.path = findHunterPath(sim, sim.fountainCenter.tx, sim.fountainCenter.ty);
                    sim.hunterRepathCdMs = 400;
                  }
                  if (h.path.length === 0) {
                    const moved = stepHunterWithCollision(
                      sim,
                      (dx / d) * effSpeed,
                      (dy / d) * effSpeed,
                      dtSec
                    );
                    if (!moved) {
                      steerHunterTowardAdjacentWalkable(sim, fc.x, fc.y, effSpeed, dtSec);
                    }
                  }
                }
              } else {
                // Heal rapidly at Blood Fountain!
                h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.22 * dtSec);
                if (Math.random() < 1 - Math.pow(1 - 0.25, dtSec * 60)) spawnParticles(h.x, h.y, '#ef4444', 2, 45, 'circle');
                if (now - fxThrottleRef.current.fountainHeal >= 1300) {
                  fxThrottleRef.current.fountainHeal = now;
                  getPixelFx().spawn('heal', h.x, h.y + 16, {
                    scale: 0.52,
                    palette: 'blood',
                    speed: 1.25,
                  });
                }
                if (h.hp >= h.maxHp * 0.92) {
                  h.state = 'patrol';
                }
              }
            }
          } else if (h.state === 'patrol') {
            // Prioritize hunting an exposed unsheltered player even when AI rooms are occupied!
            if (player && player.alive && !player.inBed) {
              h.targetRoomId = null;
              const dx = player.x - h.x;
              const dy = player.y - h.y;
              const d = Math.hypot(dx, dy);
              const pTile = worldToTile(player.x, player.y);
              const lastWp = h.path.length > 0 ? h.path[h.path.length - 1] : null;
              if (
                sim.hunterRepathCdMs <= 0 &&
                (!lastWp || lastWp.tx !== pTile.tx || lastWp.ty !== pTile.ty || h.path.length === 0)
              ) {
                h.path = findHunterPath(sim, pTile.tx, pTile.ty);
                sim.hunterRepathCdMs = 400;
              }
              if (h.path.length > 0) {
                const nxt = tileToWorldCenter(h.path[0].tx, h.path[0].ty);
                const wdx = nxt.x - h.x;
                const wdy = nxt.y - h.y;
                const wd = Math.hypot(wdx, wdy);
                if (wd < 8) {
                  h.path.shift();
                } else {
                  const moveSpeed = effSpeed;
                  const stepSpeed = Math.min(moveSpeed, wd / Math.max(dtSec, 0.001));
                  const moved = stepHunterWithCollision(
                    sim,
                    (wdx / wd) * stepSpeed,
                    (wdy / wd) * stepSpeed,
                    dtSec
                  );
                  if (!moved) {
                    steerHunterTowardAdjacentWalkable(sim, nxt.x, nxt.y, effSpeed, dtSec);
                    if (sim.hunterRepathCdMs <= 0) {
                      h.path = findHunterPath(sim, pTile.tx, pTile.ty);
                      sim.hunterRepathCdMs = 400;
                    }
                  }
                }
              } else if (d > 0) {
                const moved = stepHunterWithCollision(
                  sim,
                  (dx / d) * effSpeed,
                  (dy / d) * effSpeed,
                  dtSec
                );
                if (!moved) {
                  steerHunterTowardAdjacentWalkable(sim, player.x, player.y, effSpeed, dtSec);
                }
              }
            } else {
              // Pick a surviving occupied room to hunt!
              const occupied = sim.rooms.filter((r) => r.ownerId && !r.isBreached);
              if (occupied.length > 0) {
                const chosen = occupied[Math.floor(Math.random() * occupied.length)];
                h.targetRoomId = chosen.id;
                const outT = getDoorOutsideTile(chosen);
                h.path = findHunterPath(sim, outT.tx, outT.ty);
                sim.hunterRepathCdMs = 400;
                h.state = 'chaseRoom';
              }
            }
          } else if (h.state === 'chaseRoom') {
            const targetRoom = sim.rooms.find((r) => r.id === h.targetRoomId && r.ownerId && !r.isBreached);
            if (!targetRoom) {
              h.state = 'patrol';
            } else {
              // Catch wandering player if close in hallway!
              if (player && player.alive && !player.inBed && Math.hypot(player.x - h.x, player.y - h.y) < 22) {
                player.alive = false;
                finishGame(false, '在走廊游荡时被暗影猎梦者截住了！');
                break simTick;
              }

              if (h.path.length > 0) {
                const nxt = tileToWorldCenter(h.path[0].tx, h.path[0].ty);
                const dx = nxt.x - h.x;
                const dy = nxt.y - h.y;
                const d = Math.hypot(dx, dy);
                if (d < 8) {
                  h.path.shift();
                } else {
                  const moveSpeed = effSpeed;
                  const stepSpeed = Math.min(moveSpeed, d / Math.max(dtSec, 0.001));
                  const moved = stepHunterWithCollision(
                    sim,
                    (dx / d) * stepSpeed,
                    (dy / d) * stepSpeed,
                    dtSec
                  );
                  if (!moved) {
                    steerHunterTowardAdjacentWalkable(sim, nxt.x, nxt.y, effSpeed, dtSec);
                    if (sim.hunterRepathCdMs <= 0) {
                      const outT = getDoorOutsideTile(targetRoom);
                      h.path = findHunterPath(sim, outT.tx, outT.ty);
                      sim.hunterRepathCdMs = 400;
                    }
                  }
                }
              } else {
                const outT = getDoorOutsideTile(targetRoom);
                const outPos = tileToWorldCenter(outT.tx, outT.ty);
                const dx = outPos.x - h.x;
                const dy = outPos.y - h.y;
                const d = Math.hypot(dx, dy);
                if (d <= 20) {
                  h.state = 'attackDoor';
                  if (targetRoom.id === sim.playerRoomId) {
                    setBanner('暗影猎梦者正在挠你的房门！快升级房门与炮台！', '#fb7185', 3200);
                  }
                } else {
                  const curT = worldToTile(h.x, h.y);
                  if ((curT.tx === outT.tx && curT.ty === outT.ty) || d <= TILE_SIZE * 1.5) {
                    const stepSpeed = Math.min(effSpeed, d / Math.max(dtSec, 0.001));
                    const moved = stepHunterWithCollision(
                      sim,
                      (dx / d) * stepSpeed,
                      (dy / d) * stepSpeed,
                      dtSec
                    );
                    if (!moved) {
                      steerHunterTowardAdjacentWalkable(sim, outPos.x, outPos.y, effSpeed, dtSec);
                      if (sim.hunterRepathCdMs <= 0) {
                        h.path = findHunterPath(sim, outT.tx, outT.ty);
                        sim.hunterRepathCdMs = 400;
                      }
                    }
                  } else {
                    if (sim.hunterRepathCdMs <= 0) {
                      const nextPath = findHunterPath(sim, outT.tx, outT.ty);
                      sim.hunterRepathCdMs = 400;
                      if (nextPath.length > 0) {
                        h.path = nextPath;
                      } else {
                        const altRooms = sim.rooms
                          .filter((r) => r.id !== targetRoom.id && r.ownerId && !r.isBreached)
                          .sort((a, b) => {
                            const pa = tileToWorldCenter(a.doorTx, a.doorTy);
                            const pb = tileToWorldCenter(b.doorTx, b.doorTy);
                            return Math.hypot(pa.x - h.x, pa.y - h.y) - Math.hypot(pb.x - h.x, pb.y - h.y);
                          });
                        for (const alt of altRooms) {
                          const altOut = getDoorOutsideTile(alt);
                          const altPath = findHunterPath(sim, altOut.tx, altOut.ty);
                          if (altPath.length > 0) {
                            h.targetRoomId = alt.id;
                            h.path = altPath;
                            break;
                          }
                        }
                      }
                    }
                    if (h.path.length === 0) {
                      const moved = stepHunterWithCollision(
                        sim,
                        (dx / d) * effSpeed,
                        (dy / d) * effSpeed,
                        dtSec
                      );
                      if (!moved) {
                        steerHunterTowardAdjacentWalkable(sim, outPos.x, outPos.y, effSpeed, dtSec);
                      }
                    }
                  }
                }
              }
            }
          } else if (h.state === 'attackDoor') {
            const targetRoom = sim.rooms.find((r) => r.id === h.targetRoomId && r.ownerId && !r.isBreached);
            if (!targetRoom) {
              h.state = 'patrol';
            } else {
              const outT = getDoorOutsideTile(targetRoom);
              const outPos = tileToWorldCenter(outT.tx, outT.ty);
              if (Math.hypot(outPos.x - h.x, outPos.y - h.y) > 20) {
                h.state = 'chaseRoom';
                h.atkCdMs = Math.max(h.atkCdMs, 420);
                h.path = findHunterPath(sim, outT.tx, outT.ty);
                sim.hunterRepathCdMs = 400;
              } else {
                const dPos = tileToWorldCenter(targetRoom.doorTx, targetRoom.doorTy);
                h.facing = dPos.x >= h.x ? 1 : -1;

                // Trigger Shockwave Stun skill at Lv.5+!
                if (h.level >= 5 && h.shockCdMs <= 0) {
                  h.shockCdMs = 19000;
                  h.shockAnimMs = 680;
                  sim.turretStunMs = 2000;
                  getPixelFx().spawn('emp_blast', h.x, h.y + 12, {
                    scale: 0.62,
                    palette: 'arcane',
                    speed: 1.35,
                  });
                  spawnParticles(h.x, h.y, '#c084fc', 18, 105, 'ring');
                  lyingFlatBgm.playGhostRoar();
                  if (targetRoom.id === sim.playerRoomId) {
                    setBanner('猎梦者释放【震慑咆哮】！炮台短暂停火 2 秒！', '#e879f9', 2600);
                  }
                }

                if (h.atkCdMs <= 0) {
                  scratchRoomDoor(targetRoom, false);
                  if (sim.phase !== 'playing') break simTick;
                }
              }
            }
          }
          if (h.atkCdMs < 0) {
            h.atkCdMs = 0;
          }
        }

        // ---- 7. Dynamic 4-Mood BGM Selection ----
        if (!disposed && !isExitingRef.current) {
          if (sim.countdownSec > 0) {
            lyingFlatBgm.setMood('countdown');
          } else if (sim.mode === 'hunter') {
            if (sim.hunter.enragedMs > 0 || sim.doorUnderAttackMs > 0) {
              lyingFlatBgm.setMood('bossEnraged');
            } else {
              lyingFlatBgm.setMood('underAttack');
            }
          } else if (sim.doorUnderAttackMs > 0 && (sim.hunter.enragedMs > 0 || sim.hunter.level >= 6)) {
            lyingFlatBgm.setMood('bossEnraged');
          } else if (sim.doorUnderAttackMs > 0) {
            lyingFlatBgm.setMood('underAttack');
          } else {
            lyingFlatBgm.setMood('dorm');
          }
        }
      }

      // ---- 8. Update Particles & Floating Popups ----
      if (!isPausedByModal) {
        for (const pt of sim.particles) {
          pt.lifeMs -= dtMs;
          pt.x += pt.vx * dtSec;
          pt.y += pt.vy * dtSec;
          pt.vy += (pt.gravity ?? 0) * dtSec;
          pt.alpha = Math.max(0, pt.lifeMs / pt.maxLifeMs);
        }
        sim.particles = sim.particles.filter((p) => p.lifeMs > 0);

        for (const pop of sim.popups) {
          pop.lifeMs -= dtMs;
          pop.y += pop.vy * dtSec;
        }
        sim.popups = sim.popups.filter((p) => p.lifeMs > 0);

        for (const pd of sim.honeyPuddles) {
          pd.lifeMs -= dtMs;
        }
        sim.honeyPuddles = sim.honeyPuddles.filter((p) => p.lifeMs > 0);

        for (const ring of sim.upgradeRings) {
          ring.lifeMs -= dtMs;
        }
        if (sim.upgradeRings.length > 0) {
          sim.upgradeRings = sim.upgradeRings.filter((r) => r.lifeMs > 0);
        }

        if (upgradeSparklesRef.current.length > 0) {
          for (const sp of upgradeSparklesRef.current) {
            sp.ageMs += dtMs;
          }
          upgradeSparklesRef.current = upgradeSparklesRef.current.filter(
            (sp) => sp.ageMs < sp.durationMs
          );
        }

        if (sim.hunterBanner) {
          sim.hunterBanner.lifeMs -= dtMs;
          if (sim.hunterBanner.lifeMs <= 0) {
            sim.hunterBanner = null;
          }
        }

        pixelFxRef.current?.update(dtSec);
      }

      // ---- 9. Render Canvas ----
      const canvas = canvasRef.current;
      if (canvas && canvas.width > 0 && canvas.height > 0) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.imageSmoothingEnabled = false;
          const allowShake =
            sim.shakeMs > 0 && !reducedMotionRef.current && screenShakeEnabledRef.current;
          const shakeX = allowShake ? (Math.random() - 0.5) * sim.shakeAmp * 2 : 0;
          const shakeY = allowShake ? (Math.random() - 0.5) * sim.shakeAmp * 2 : 0;
          drawLyingFlatWorld(
            ctx,
            {
              grid: sim.grid,
              rooms: sim.rooms,
              occupants: sim.occupants,
              hunter: sim.hunter,
              projectiles: sim.projectiles,
              particles: sim.particles,
              popups: sim.popups,
              camX: sim.camX,
              camY: sim.camY,
              zoom: sim.zoom,
              playerRoomId: sim.playerRoomId,
              selectedTile: sim.selectedTile,
              hoverTile: sim.hoverTile,
              countdownSec: sim.countdownSec,
              dawnProgress:
                sim.mode === 'classic'
                  ? Math.min(1, sim.elapsedNightSec / CLASSIC_DAWN_DURATION_SEC)
                  : sim.mode === 'hunter'
                    ? Math.min(1, sim.elapsedNightSec / HUNTER_DAWN_DURATION_SEC)
                    : (sim.elapsedNightSec % 120) / 120,
              shakeX,
              shakeY,
              isHunterMode: sim.mode === 'hunter',
              turretStunMs: sim.turretStunMs,
              mapId: sim.mapId,
              playerSkin: shopRef.current.equippedSkin,
              flashlightAngle: sim.flashlightAngle,
              spectateKind: sim.cameraTarget.kind,
              spectateOccupantId:
                sim.cameraTarget.kind === 'occupant' ? sim.cameraTarget.id : null,
              honeyPuddles: sim.honeyPuddles,
              playerNb3SpriteId: resolvePlayerNb3SpriteId(characterRef.current),
            },
            VIEW_W,
            VIEW_H,
            now
          );
          if (pixelFxRef.current && pixelFxRef.current.count > 0) {
            const fxZoom = Math.max(0.25, sim.zoom);
            ctx.save();
            try {
              ctx.imageSmoothingEnabled = false;
              ctx.translate(
                Math.round(VIEW_W / 2 + shakeX),
                Math.round(VIEW_H / 2 + shakeY)
              );
              ctx.scale(fxZoom, fxZoom);
              ctx.translate(-Math.round(sim.camX), -Math.round(sim.camY));
              pixelFxRef.current.render(ctx, 0, 0, 1);
            } finally {
              ctx.restore();
            }
          }

          // ---- 9.5 Pure-Integer-Pixel Combat Telemetry & Feedback Overlays (zero shadowBlur) ----
          if (sim.phase === 'playing') {
            const reducedFlash = reducedMotionRef.current;
            const pRoom =
              sim.mode !== 'hunter' && sim.playerRoomId
                ? sim.rooms.find((r) => r.id === sim.playerRoomId)
                : null;
            const doorCriticalUnderAttack = Boolean(
              pRoom &&
                !pRoom.isBreached &&
                pRoom.doorClosed &&
                pRoom.doorMaxHp > 0 &&
                pRoom.doorHp > 0 &&
                pRoom.doorHp / pRoom.doorMaxHp < 0.3 &&
                (sim.doorUnderAttackMs > 0 || (sim.roomAttackMs[pRoom.id] ?? 0) > 0)
            );

            // Intact dorm doors (both player and AI roommates) below 35% HP trigger crisis pings
            const crisisRooms = sim.rooms.filter(
              (r) =>
                !r.isBreached &&
                r.ownerId !== null &&
                r.doorMaxHp > 0 &&
                r.doorHp > 0 &&
                r.doorHp / r.doorMaxHp < 0.35
            );

            // Dream Hunter skill windup / cast / enraged burst telegraph
            let hunterTelegraph: {
              radiusPx: number;
              progress01: number;
              colorHex: string;
            } | null = null;
            const th = sim.hunter;
            if (th.state !== 'waiting' && sim.countdownSec <= 0) {
              if (th.shockAnimMs > 0) {
                const shockTotal = sim.mode === 'hunter' ? 700 : 680;
                hunterTelegraph = {
                  radiusPx: Math.round(TILE_SIZE * 2.15),
                  progress01: Math.max(0, Math.min(1, 1 - th.shockAnimMs / shockTotal)),
                  colorHex: '#e879f9',
                };
              } else if (
                sim.mode !== 'hunter' &&
                th.level >= 5 &&
                th.state === 'attackDoor' &&
                th.shockCdMs > 0 &&
                th.shockCdMs <= 1600
              ) {
                hunterTelegraph = {
                  radiusPx: Math.round(TILE_SIZE * 1.9),
                  progress01: Math.max(0, Math.min(1, 1 - th.shockCdMs / 1600)),
                  colorHex: '#c084fc',
                };
              } else if (th.enragedMs > 0) {
                const rageTotal = sim.mode === 'hunter' ? HUNTER_SKILL_Q_DURATION_MS : 5200;
                const rageElapsed = Math.max(0, rageTotal - th.enragedMs);
                const rageProgress =
                  rageElapsed < 1100
                    ? Math.min(1, rageElapsed / 1100)
                    : Math.max(0.22, (th.enragedMs / rageTotal) * 0.72);
                hunterTelegraph = {
                  radiusPx: Math.round(TILE_SIZE * 1.45),
                  progress01: rageProgress,
                  colorHex: '#fb7185',
                };
              }
            }

            // Empty-tile turret build affordance markers when player is in dorm with >= 8 gold & 0 turrets
            const pOcc = sim.occupants.find((o) => o.isPlayer);
            const buildAffordanceTiles =
              pRoom &&
              pOcc?.inBed &&
              !pRoom.isBreached &&
              pRoom.gold >= 8 &&
              !pRoom.buildings.some((b) => OFFENSIVE_TURRET_KINDS.has(b.kind))
                ? pRoom.tiles
                    .filter((t) => !pRoom.buildings.some((b) => b.tx === t.tx && b.ty === t.ty))
                    .slice()
                    .sort(
                      (a, b) =>
                        Math.hypot(a.tx - pRoom.doorTx, a.ty - pRoom.doorTy) -
                        Math.hypot(b.tx - pRoom.doorTx, b.ty - pRoom.doorTy)
                    )
                    .slice(0, 3)
                : [];

            // World-space pass: Build Affordance + Stunned Turret EMP Static + Upgrade Flash Rings + Sparkles + Hunter Telegraph + Door Crisis Pings
            if (
              buildAffordanceTiles.length > 0 ||
              sim.turretStunMs > 0 ||
              sim.upgradeRings.length > 0 ||
              upgradeSparklesRef.current.length > 0 ||
              crisisRooms.length > 0 ||
              hunterTelegraph !== null ||
              doorCriticalUnderAttack
            ) {
              const ovZoom = Math.max(0.25, sim.zoom);
              ctx.save();
              try {
                ctx.imageSmoothingEnabled = false;
                ctx.translate(
                  Math.round(VIEW_W / 2 + shakeX),
                  Math.round(VIEW_H / 2 + shakeY)
                );
                ctx.scale(ovZoom, ovZoom);
                ctx.translate(-Math.round(sim.camX), -Math.round(sim.camY));

                // 0.5) Empty-Tile Pulsing Integer-Pixel "+ 建塔" Affordance Markers (zero shadowBlur)
                if (buildAffordanceTiles.length > 0) {
                  for (let idx = 0; idx < buildAffordanceTiles.length; idx++) {
                    const t = buildAffordanceTiles[idx];
                    const x0 = Math.round(t.tx * TILE_SIZE);
                    const y0 = Math.round(t.ty * TILE_SIZE);
                    const pulse = reducedFlash ? 0.65 : 0.48 + 0.42 * Math.sin(now * 0.006 + idx * 1.15);
                    const bobY = reducedFlash ? 0 : Math.round(Math.sin(now * 0.006 + idx * 1.15));

                    ctx.globalAlpha = pulse * 0.18;
                    ctx.fillStyle = '#34d399';
                    ctx.fillRect(x0 + 2, y0 + 2, TILE_SIZE - 4, TILE_SIZE - 4);

                    // Crisp 2px integer-pixel emerald corner brackets
                    ctx.globalAlpha = 0.55 + pulse * 0.4;
                    ctx.fillStyle = '#6ee7b7';
                    ctx.fillRect(x0 + 2, y0 + 2, 6, 2);
                    ctx.fillRect(x0 + 2, y0 + 2, 2, 6);
                    ctx.fillRect(x0 + TILE_SIZE - 8, y0 + 2, 6, 2);
                    ctx.fillRect(x0 + TILE_SIZE - 4, y0 + 2, 2, 6);
                    ctx.fillRect(x0 + 2, y0 + TILE_SIZE - 4, 6, 2);
                    ctx.fillRect(x0 + 2, y0 + TILE_SIZE - 8, 2, 6);
                    ctx.fillRect(x0 + TILE_SIZE - 8, y0 + TILE_SIZE - 4, 6, 2);
                    ctx.fillRect(x0 + TILE_SIZE - 4, y0 + TILE_SIZE - 8, 2, 6);

                    // Crisp integer-pixel "+ 建塔" pill tag
                    const pillX = x0;
                    const pillY = y0 + 9 + bobY;
                    const pillW = TILE_SIZE;
                    const pillH = 14;
                    ctx.globalAlpha = 0.92;
                    ctx.fillStyle = '#34d399';
                    ctx.fillRect(pillX, pillY, pillW, pillH);
                    ctx.fillStyle = '#052e16';
                    ctx.fillRect(pillX + 1, pillY + 1, pillW - 2, pillH - 2);
                    ctx.font = 'bold 10px monospace';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillStyle = '#fef08a';
                    ctx.fillText('+ 建塔', x0 + Math.round(TILE_SIZE / 2), pillY + 7);
                  }
                  ctx.globalAlpha = 1;
                }

                // 0.75) Stunned Turrets Crisp Integer-Pixel Purple EMP Static Lines (zero shadowBlur)
                if (sim.turretStunMs > 0) {
                  const staticFrame = reducedFlash ? 0 : Math.floor(now / 70);
                  for (const rm of sim.rooms) {
                    if (rm.isBreached) continue;
                    for (const b of rm.buildings) {
                      if (!OFFENSIVE_TURRET_KINDS.has(b.kind)) continue;
                      const x0 = Math.round(b.tx * TILE_SIZE);
                      const y0 = Math.round(b.ty * TILE_SIZE);
                      const seed = b.tx * 31 + b.ty * 17 + staticFrame;

                      // Subtle violet EMP tint over stunned turret tile
                      ctx.globalAlpha = 0.22;
                      ctx.fillStyle = '#9333ea';
                      ctx.fillRect(x0 + 2, y0 + 2, TILE_SIZE - 4, TILE_SIZE - 4);

                      // Crisp 2px stepped horizontal EMP static scan-lines & violet sparks
                      ctx.globalAlpha = 0.92;
                      for (let row = 0; row < 3; row++) {
                        const hSeed = (seed + row * 13) & 7;
                        const segX = x0 + 3 + (hSeed % 4) * 3;
                        const segY = y0 + 5 + row * 9 + ((hSeed >> 1) & 1) * 2;
                        const segW = 10 + (hSeed % 3) * 4;
                        ctx.fillStyle = row % 2 === 0 ? '#e879f9' : '#c084fc';
                        ctx.fillRect(segX, segY, segW, 2);
                        // Stepped pixel glitch notch
                        ctx.fillStyle = '#fae8ff';
                        ctx.fillRect(segX + Math.round(segW * 0.5), segY - 2, 4, 2);
                      }
                      // Corner static pixels
                      ctx.fillStyle = '#f0abfc';
                      ctx.fillRect(x0 + 3, y0 + 3, 2, 2);
                      ctx.fillRect(x0 + TILE_SIZE - 5, y0 + TILE_SIZE - 5, 2, 2);
                    }
                  }
                  ctx.globalAlpha = 1;
                }

                // 1) Building / Bed / Door Upgrade Pop Flash Rings
                for (const ring of sim.upgradeRings) {
                  const t = Math.max(0, Math.min(1, 1 - ring.lifeMs / ring.maxLifeMs));
                  const ease = 1 - (1 - t) * (1 - t);
                  const cx = Math.round((ring.tx + 0.5) * TILE_SIZE);
                  const cy = Math.round((ring.ty + 0.5) * TILE_SIZE);
                  const half = Math.round(TILE_SIZE * (0.42 + ease * 0.56));
                  const x0 = cx - half;
                  const y0 = cy - half;
                  const size = half * 2;
                  const baseAlpha = Math.max(0, 1 - t) * (reducedFlash ? 0.6 : 0.95);

                  if (t < 0.28) {
                    const flashA = (1 - t / 0.28) * (reducedFlash ? 0.14 : 0.28);
                    ctx.globalAlpha = flashA;
                    ctx.fillStyle = '#fef08a';
                    ctx.fillRect(
                      ring.tx * TILE_SIZE + 2,
                      ring.ty * TILE_SIZE + 2,
                      TILE_SIZE - 4,
                      TILE_SIZE - 4
                    );
                  }

                  // Crisp 2px expanding golden square outline
                  ctx.globalAlpha = baseAlpha;
                  ctx.fillStyle = ring.color;
                  ctx.fillRect(x0, y0, size, 2);
                  ctx.fillRect(x0, y0 + size - 2, size, 2);
                  ctx.fillRect(x0, y0, 2, size);
                  ctx.fillRect(x0 + size - 2, y0, 2, size);

                  // Bright ivory pixel corner sparks
                  const tick = Math.max(2, Math.round(4 * (1 - t * 0.4)));
                  ctx.fillStyle = '#fffbeb';
                  ctx.fillRect(x0 - 1, y0 - 1, tick, 2);
                  ctx.fillRect(x0 - 1, y0 - 1, 2, tick);
                  ctx.fillRect(x0 + size - tick + 1, y0 - 1, tick, 2);
                  ctx.fillRect(x0 + size - 1, y0 - 1, 2, tick);
                  ctx.fillRect(x0 - 1, y0 + size - 1, tick, 2);
                  ctx.fillRect(x0 - 1, y0 + size - tick + 1, 2, tick);
                  ctx.fillRect(x0 + size - tick + 1, y0 + size - 1, tick, 2);
                  ctx.fillRect(x0 + size - 1, y0 + size - tick + 1, 2, tick);
                }
                ctx.globalAlpha = 1;

                // 1.5) Crisp 8-pixel Diamond Upgrade / Build Sparkle Pings (~450ms lifetime)
                for (const sp of upgradeSparklesRef.current) {
                  const p01 = Math.max(0, Math.min(0.999, sp.ageMs / sp.durationMs));
                  drawTurretUpgradeSparkle(ctx, sp.x, sp.y, p01, sp.accentHex);
                }

                // 1.75) Dream Hunter Skill Windup / Cast / Enraged Burst Telegraph
                if (hunterTelegraph) {
                  drawHunterSkillTelegraph(
                    ctx,
                    th.x,
                    th.y,
                    hunterTelegraph.radiusPx,
                    hunterTelegraph.progress01,
                    hunterTelegraph.colorHex,
                    now
                  );
                }

                // 2) Intact Dorm Door Crisis Pings (< 35% HP, both player and AI roommates)
                for (const room of crisisRooms) {
                  const dCenter = tileToWorldCenter(room.doorTx, room.doorTy);
                  drawDormDoorCrisisPing(
                    ctx,
                    dCenter.x,
                    dCenter.y,
                    room.doorHp / room.doorMaxHp,
                    now
                  );
                }

                // 2.5) Player Door Critical Low-HP World Tag (stacked cleanly above crisis `!` badge)
                if (doorCriticalUnderAttack && pRoom) {
                  const dCenter = tileToWorldCenter(pRoom.doorTx, pRoom.doorTy);
                  const bob = reducedFlash ? 0 : Math.round(Math.sin(now * 0.012) * 2);
                  const tagW = 78;
                  const tagH = 16;
                  const tagX = Math.round(dCenter.x - tagW / 2);
                  const tagY = Math.round(dCenter.y - TILE_SIZE * 1.48 - tagH / 2 - bob);
                  ctx.globalAlpha = 0.94;
                  ctx.fillStyle = '#f43f5e';
                  ctx.fillRect(tagX, tagY, tagW, tagH);
                  ctx.fillStyle = '#1f0710';
                  ctx.fillRect(tagX + 1, tagY + 1, tagW - 2, tagH - 2);
                  ctx.font = 'bold 10px monospace';
                  ctx.textAlign = 'center';
                  ctx.textBaseline = 'middle';
                  ctx.fillStyle = '#fff1f2';
                  ctx.fillText('◆ 房门告急!', Math.round(dCenter.x), tagY + 8);
                }

                ctx.globalAlpha = 1;
              } finally {
                ctx.restore();
              }
            }

            // Screen-space pass: Critical Low-HP Crimson Border + Hunter Level-Up / Enrage Banner
            if (doorCriticalUnderAttack || sim.hunterBanner) {
              ctx.save();
              try {
                ctx.imageSmoothingEnabled = false;
                const { visW: rawVisW, visH: rawVisH } = getVisibleCanvasSize();
                const visW = Math.round(rawVisW);
                const visH = Math.round(rawVisH);
                const visLeft = Math.round((VIEW_W - visW) * 0.5);
                const visTop = Math.round((VIEW_H - visH) * 0.5);

                if (doorCriticalUnderAttack) {
                  const pulse = reducedFlash ? 0.45 : 0.5 + 0.5 * Math.sin(now * 0.013);
                  const edgeA = reducedFlash ? 0.24 : 0.16 + 0.24 * pulse;
                  const borderT = 4;
                  ctx.globalAlpha = edgeA;
                  ctx.fillStyle = '#e11d48';
                  ctx.fillRect(visLeft, visTop, visW, borderT);
                  ctx.fillRect(visLeft, visTop + visH - borderT, visW, borderT);
                  ctx.fillRect(visLeft, visTop + borderT, borderT, visH - borderT * 2);
                  ctx.fillRect(visLeft + visW - borderT, visTop + borderT, borderT, visH - borderT * 2);

                  // Crisp pixel corner danger brackets
                  const bLen = 22;
                  ctx.globalAlpha = Math.min(0.85, edgeA + 0.28);
                  ctx.fillStyle = '#fda4af';
                  ctx.fillRect(visLeft + 6, visTop + 6, bLen, 2);
                  ctx.fillRect(visLeft + 6, visTop + 6, 2, bLen);
                  ctx.fillRect(visLeft + visW - 6 - bLen, visTop + 6, bLen, 2);
                  ctx.fillRect(visLeft + visW - 8, visTop + 6, 2, bLen);
                  ctx.fillRect(visLeft + 6, visTop + visH - 8, bLen, 2);
                  ctx.fillRect(visLeft + 6, visTop + visH - 6 - bLen, 2, bLen);
                  ctx.fillRect(visLeft + visW - 6 - bLen, visTop + visH - 8, bLen, 2);
                  ctx.fillRect(visLeft + visW - 8, visTop + visH - 6 - bLen, 2, bLen);
                }

                if (sim.hunterBanner) {
                  const hb = sim.hunterBanner;
                  const elapsed = hb.maxLifeMs - hb.lifeMs;
                  const inP = Math.min(1, elapsed / 160);
                  const outP = Math.min(1, hb.lifeMs / 240);
                  const alpha = Math.max(0, Math.min(1, Math.min(inP, outP)));
                  const bw = 356;
                  const bh = 44;
                  const slideOffset = reducedFlash ? 0 : Math.round((1 - inP) * 18);
                  const bx = Math.round(visLeft + (visW - bw) / 2);
                  const by = visTop + 54 - slideOffset;

                  ctx.globalAlpha = alpha;
                  // Stepped integer-pixel slash backing (zero anti-aliased slopes, zero shadowBlur)
                  ctx.fillStyle = '#2a0d16';
                  ctx.fillRect(bx - 4, by - 2, bw + 8, bh + 4);
                  ctx.fillStyle = '#120714';
                  ctx.fillRect(bx, by, bw, bh);

                  // Top & bottom crisp accent rails
                  ctx.fillStyle = hb.accent;
                  ctx.fillRect(bx - 2, by, bw + 4, 3);
                  ctx.fillRect(bx - 2, by + bh - 3, bw + 4, 3);

                  // Stepped diagonal pixel slash chevrons on both ends
                  const slashShift = reducedFlash ? 0 : Math.floor((elapsed / 90) % 2) * 2;
                  for (let row = 0; row < 4; row++) {
                    const ry = by + 7 + row * 7;
                    ctx.fillStyle = hb.accent;
                    ctx.fillRect(bx + 8 + row * 2 + slashShift, ry, 4, 4);
                    ctx.fillRect(bx + 18 + row * 2 + slashShift, ry, 2, 4);
                    ctx.fillRect(bx + bw - 12 - row * 2 - slashShift, ry, 4, 4);
                    ctx.fillRect(bx + bw - 20 - row * 2 - slashShift, ry, 2, 4);
                  }

                  // Brief clean pixel impact sheen on initial 140ms (skipped under reducedMotion)
                  if (!reducedFlash && elapsed < 140) {
                    ctx.globalAlpha = alpha * (1 - elapsed / 140) * 0.3;
                    ctx.fillStyle = '#fffbeb';
                    ctx.fillRect(bx, by + 3, bw, bh - 6);
                    ctx.globalAlpha = alpha;
                  }

                  // Crisp 2-line integer-positioned warning typography
                  const cx = Math.round(VIEW_W / 2);
                  ctx.textAlign = 'center';
                  ctx.textBaseline = 'middle';
                  ctx.font = 'bold 14px monospace';
                  ctx.fillStyle = '#09050d';
                  ctx.fillText(hb.title, cx + 1, by + 16);
                  ctx.fillStyle = '#fef08a';
                  ctx.fillText(hb.title, cx, by + 15);

                  ctx.font = 'bold 10px monospace';
                  ctx.fillStyle = '#09050d';
                  ctx.fillText(hb.subtitle, cx + 1, by + 33);
                  ctx.fillStyle = '#fecdd3';
                  ctx.fillText(hb.subtitle, cx, by + 32);
                }

                ctx.globalAlpha = 1;
              } finally {
                ctx.restore();
              }
            }
          }
        }
      }

      hudSyncAccum += dtMs;
      if (hudSyncAccum >= 100) {
        hudSyncAccum = 0;
        syncHudNow();
      }

      if (occluded) {
        renderedOccludedFrame = true;
        return;
      }

      scheduleNextFrame();
    };

    const syncLoopSuspend = () => {
      if (disposed || isExitingRef.current) return;
      const prevOccluded = occluded;
      occluded = computeOccluded();
      const hidden = typeof document !== 'undefined' && document.hidden;
      if (hidden) {
        renderedOccludedFrame = false;
        if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
          rafIdRef.current = 0;
        }
        kbDirKeysRef.current.clear();
        simRef.current.keys.clear();
        clearTouchMovementKeys();
        clearGamepadMovementKeys();
        resetCanvasPointerDrag();
        return;
      }
      if (occluded) {
        kbDirKeysRef.current.clear();
        simRef.current.keys.clear();
        clearTouchMovementKeys();
        clearGamepadMovementKeys();
        resetCanvasPointerDrag();
        if (!prevOccluded) {
          renderedOccludedFrame = false;
          lastTime = performance.now();
          scheduleNextFrame();
        } else if (renderedOccludedFrame && raf) {
          cancelAnimationFrame(raf);
          raf = 0;
          rafIdRef.current = 0;
        }
        return;
      }
      renderedOccludedFrame = false;
      if (!raf) {
        lastTime = performance.now();
        scheduleNextFrame();
      }
    };
    document.addEventListener('visibilitychange', syncLoopSuspend);
    const unsubVisibleDialogs = subscribeVisibleDialogs(syncLoopSuspend);

    if (typeof document === 'undefined' || !document.hidden) {
      scheduleNextFrame();
    }
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', syncLoopSuspend);
      unsubVisibleDialogs();
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = 0;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keyboard Listeners (WASD movement/pan + Q/E/R/F quick-build / 1-3 defender shortcuts + U upgrade + X/Del/Backspace sell + C recenter + Esc cascade + Victory/Defeat Enter/R replay)
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      // Respect already-consumed events, IME composition, editable fields & external dialogs first
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      const target = e.target as HTMLElement | null;
      const activeEl =
        typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
      const isEditable = (el: HTMLElement | null) =>
        Boolean(
          el &&
            (el.tagName === 'INPUT' ||
              el.tagName === 'TEXTAREA' ||
              el.tagName === 'SELECT' ||
              el.isContentEditable)
        );
      if (isEditable(target) || isEditable(activeEl)) {
        return;
      }
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'Escape') {
        if (document.fullscreenElement) return;
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        if (editingTouchLayoutRef.current) {
          if (hasFreshExternalDialog()) return;
          e.preventDefault();
          setEditingTouchLayout(false);
          return;
        }
        const exitModalCssFullscreen = (container: HTMLElement | null): boolean => {
          const fsModal = container?.querySelector<HTMLElement>(
            '.px-modal[data-px-fullscreen="true"]'
          );
          if (!fsModal) return false;
          fsModal.removeAttribute('data-px-fullscreen');
          const parentWrapper = fsModal.parentElement;
          if (parentWrapper?.hasAttribute('data-px-fullscreen-backdrop')) {
            parentWrapper.removeAttribute('data-px-fullscreen-backdrop');
          }
          const fsBtn = fsModal.querySelector<HTMLButtonElement>(
            '[data-px-fullscreen-btn], .px-fullscreen-btn'
          );
          fsBtn?.setAttribute('aria-pressed', 'false');
          window.requestAnimationFrame(() => {
            window.dispatchEvent(new Event('resize'));
          });
          return true;
        };
        if (codexOpenRef.current) {
          const activeDialogEl = codexDialogRef.current;
          if (hasFreshExternalDialog() && (!activeDialogEl || !isElementTopmostDialog(activeDialogEl))) {
            return;
          }
          e.preventDefault();
          if (exitModalCssFullscreen(activeDialogEl)) {
            return;
          }
          setCodexOpen(false);
          return;
        }
        if (shopOpenRef.current) {
          const activeDialogEl = shopDialogRef.current;
          if (hasFreshExternalDialog() && (!activeDialogEl || !isElementTopmostDialog(activeDialogEl))) {
            return;
          }
          e.preventDefault();
          if (exitModalCssFullscreen(activeDialogEl)) {
            return;
          }
          setShopOpen(false);
          return;
        }
        if (topMenuOpenRef.current) {
          const activeDialogEl = topMenuDialogRef.current;
          if (hasFreshExternalDialog() && (!activeDialogEl || !isElementTopmostDialog(activeDialogEl))) {
            return;
          }
          e.preventDefault();
          setTopMenuOpen(false);
          return;
        }
        if (hasFreshExternalDialog()) return;
        if (simRef.current.selectedTile) {
          e.preventDefault();
          simRef.current.selectedTile = null;
          syncHudNow();
          return;
        }
        if (simRef.current.phase === 'playing') {
          e.preventDefault();
          kbDirKeysRef.current.clear();
          clearTouchMovementKeys();
          clearGamepadMovementKeys();
          simRef.current.keys.clear();
          setTopMenuOpen(true);
          return;
        }
        if (simRef.current.phase === 'lobby') {
          e.preventDefault();
          handleExitRef.current();
          return;
        }
        return;
      }
      if (hasFreshExternalDialog()) return;
      if (
        shopOpenRef.current ||
        codexOpenRef.current ||
        topMenuOpenRef.current ||
        editingTouchLayoutRef.current
      ) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }

      const sim = simRef.current;
      const focusedBtn =
        (activeEl?.closest?.('button, a, [role="button"]') as HTMLElement | null) ??
        (target?.closest?.('button, a, [role="button"]') as HTMLElement | null);
      const isInHudButtonOutsideModal = Boolean(
        focusedBtn &&
          dormRootRef.current?.contains(focusedBtn) &&
          !focusedBtn.closest('[role="dialog"], .px-modal')
      );
      const isPlayingNoModal =
        sim.phase === 'playing' &&
        !shopOpenRef.current &&
        !codexOpenRef.current &&
        !topMenuOpenRef.current &&
        !editingTouchLayoutRef.current &&
        !isEmptyTileModalOpen(sim);

      let isInteractiveTarget = Boolean(focusedBtn);
      if (isPlayingNoModal && e.code === 'Space' && isInHudButtonOutsideModal) {
        focusedBtn?.blur();
        e.preventDefault();
        isInteractiveTarget = false;
      }

      // Post-match 650ms-graced Enter / R shortcut for "再来一局"
      if ((sim.phase === 'victory' || sim.phase === 'defeat') && !e.repeat) {
        if (
          ((e.code === 'Enter' || e.code === 'NumpadEnter') && !isInteractiveTarget) ||
          e.code === 'KeyR'
        ) {
          if (performance.now() - matchEndedAtMsRef.current >= 650) {
            e.preventDefault();
            startGame(sim.mode);
          }
          return;
        }
      }

      if (!isEmptyTileModalOpen(sim)) {
        if (
          e.code === 'KeyW' ||
          e.code === 'KeyS' ||
          e.code === 'KeyA' ||
          e.code === 'KeyD' ||
          e.code === 'ArrowUp' ||
          e.code === 'ArrowDown' ||
          e.code === 'ArrowLeft' ||
          e.code === 'ArrowRight'
        ) {
          kbDirKeysRef.current.add(e.code);
        }
        sim.keys.add(e.code);
      }

      // Camera recenter (C) & zoom (+ / - / 0) hotkeys work in ALL playing modes!
      const isPausedByOverlay =
        shopOpenRef.current ||
        codexOpenRef.current ||
        topMenuOpenRef.current ||
        editingTouchLayoutRef.current;

      if (sim.phase === 'playing' && !isPausedByOverlay) {
        if (e.code === 'KeyC' && !e.repeat) {
          e.preventDefault();
          handleCenterOnSelf();
          return;
        }
        if ((e.code === 'Equal' || e.code === 'NumpadAdd') && !e.repeat) {
          e.preventDefault();
          handleStepZoom(0.2);
          return;
        }
        if ((e.code === 'Minus' || e.code === 'NumpadSubtract') && !e.repeat) {
          e.preventDefault();
          handleStepZoom(-0.2);
          return;
        }
        if ((e.code === 'Digit0' || e.code === 'Numpad0') && !e.repeat) {
          e.preventDefault();
          handleResetZoom();
          return;
        }
      }

      if (sim.mode === 'hunter' && sim.phase === 'playing') {
        if (e.code === 'Tab' && !e.repeat) {
          e.preventDefault();
          handleCycleSpectateTarget();
          return;
        }
        if (e.code === 'KeyQ' && !e.repeat) {
          e.preventDefault();
          handleHunterSkillQ();
          return;
        }
        if (e.code === 'KeyE' && !e.repeat) {
          e.preventDefault();
          handleHunterSkillE();
          return;
        }
        if (e.code === 'KeyR' && !e.repeat) {
          e.preventDefault();
          handleHunterSkillR();
          return;
        }
        if (e.code === 'Space' && !isInteractiveTarget && !e.repeat) {
          e.preventDefault();
          triggerHunterLungeScratch();
          return;
        }
        return;
      }

      const player = sim.occupants.find((o) => o.isPlayer);
      if (sim.phase === 'playing' && !e.repeat) {
        if (e.code === 'KeyU') {
          e.preventDefault();
          handleUpgradeSelectedTile();
          return;
        }
        if (e.code === 'Backspace' || e.code === 'Delete' || e.code === 'KeyX') {
          const pRoom = sim.playerRoomId
            ? sim.rooms.find((r) => r.id === sim.playerRoomId) ?? null
            : null;
          if (pRoom && player?.inBed && sim.selectedTile) {
            e.preventDefault();
            handleSellSelectedTile();
          }
          return;
        }

        // [1]/[2]/[3] control Bed Upgrade / Door Upgrade / Emergency Repair (blocked while empty-tile build pause is open)
        const defenderDigit =
          e.code === 'Digit1' || e.code === 'Numpad1'
            ? 1
            : e.code === 'Digit2' || e.code === 'Numpad2'
              ? 2
              : e.code === 'Digit3' || e.code === 'Numpad3'
                ? 3
                : 0;
        if (defenderDigit > 0) {
          e.preventDefault();
          if (isEmptyTileModalOpen(sim)) {
            showHotkeyToast('选购建筑暂停中，请先关闭选框 [Esc] 再使用 [1][2][3]', 'info', 1600);
            return;
          }
          if (!sim.playerRoomId || !player?.inBed) {
            showHotkeyToast('请先进入宿舍躺下后再使用 [1][2][3] 升级', 'info', 1800);
            return;
          }
          if (defenderDigit === 1) {
            handleUpgradeBed();
            return;
          }
          if (defenderDigit === 2) {
            handleUpgradeDoor();
            return;
          }
          handleQuickRepairAction();
          return;
        }

        // [Q]/[E]/[R]/[F] strictly bound to empty-tile quick-build when an empty dorm floor tile is selected!
        const quickBuildIdx =
          e.code === 'KeyQ'
            ? 0
            : e.code === 'KeyE'
              ? 1
              : e.code === 'KeyR'
                ? 2
                : e.code === 'KeyF'
                  ? 3
                  : -1;
        if (quickBuildIdx >= 0 && isEmptyTileModalOpen(sim)) {
          e.preventDefault();
          const quickKind = BUILD_MENU_ORDER[quickBuildIdx];
          if (quickKind) {
            handleBuildOnSelected(quickKind);
          }
          return;
        }
      }

      if (e.code === 'Tab' && sim.phase === 'playing' && !e.repeat && !isEmptyTileModalOpen(sim)) {
        e.preventDefault();
        handleCycleSpectateTarget();
        return;
      }
      if (e.code === 'KeyG' && sim.phase === 'playing' && !e.repeat && !isEmptyTileModalOpen(sim)) {
        e.preventDefault();
        sim.cameraTarget = { kind: 'hunter' };
        showHotkeyToast('视角锁定： 猎梦者 (按 C 返回自己)', 'info', 1500);
        syncHudNow();
        return;
      }
      if (
        (e.code === 'KeyE' || (e.code === 'Space' && !isInteractiveTarget)) &&
        sim.phase === 'playing' &&
        !sim.playerRoomId &&
        !e.repeat
      ) {
        e.preventDefault();
        handleQuickClaimNearestRoom();
      }
    };
    const onUp = (e: KeyboardEvent) => {
      kbDirKeysRef.current.delete(e.code);
      if (!touchDirKeysRef.current.has(e.code) && !gamepadDirKeysRef.current.has(e.code)) {
        simRef.current.keys.delete(e.code);
      }
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      kbDirKeysRef.current.clear();
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pixel-exact projection from client pointer coordinates into VIEW_W x VIEW_H (accounts for object-cover!)
  const clientToCanvasXY = (clientX: number, clientY: number) => {
    let rectBox = canvasRectRef.current;
    if (rectBox.width <= 0 || rectBox.height <= 0) {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const measured = canvas.getBoundingClientRect();
      if (measured.width <= 0 || measured.height <= 0) return null;
      rectBox = {
        left: measured.left,
        top: measured.top,
        width: measured.width,
        height: measured.height,
      };
      canvasRectRef.current = rectBox;
    }
    const scale = Math.max(rectBox.width / VIEW_W, rectBox.height / VIEW_H);
    const drawW = VIEW_W * scale;
    const drawH = VIEW_H * scale;
    const offX = (rectBox.width - drawW) * 0.5;
    const offY = (rectBox.height - drawH) * 0.5;
    return {
      sx: (clientX - rectBox.left - offX) / scale,
      sy: (clientY - rectBox.top - offY) / scale,
      scale,
    };
  };

  // Exact world-to-tile hit testing sharing the identical (camX, camY, zoom) transform as drawLyingFlatWorld
  const getCanvasTileFromClient = (clientX: number, clientY: number) => {
    const pt = clientToCanvasXY(clientX, clientY);
    if (!pt) return null;
    const sim = simRef.current;
    const world = screenToWorld(
      pt.sx,
      pt.sy,
      VIEW_W,
      VIEW_H,
      Math.round(sim.camX),
      Math.round(sim.camY),
      sim.zoom
    );
    const tile = worldToTile(world.x, world.y);
    if (tile.tx < 0 || tile.tx >= MAP_COLS || tile.ty < 0 || tile.ty >= MAP_ROWS) return null;
    return tile;
  };

  // Zoom smoothly around any canvas logical focal point (sx, sy), keeping the world tile under it anchored!
  const applyZoomAtCanvasPoint = (
    targetZoom: number,
    sx: number,
    sy: number,
    allowFreeAnchor = true
  ) => {
    const sim = simRef.current;
    if (sim.phase !== 'playing') return;
    const oldZoom = Math.max(MIN_CAM_ZOOM, sim.zoom);
    const newZoom = clampCamZoom(targetZoom);
    if (Math.abs(newZoom - oldZoom) < 0.0005) return;

    const worldBefore = screenToWorld(sx, sy, VIEW_W, VIEW_H, sim.camX, sim.camY, oldZoom);
    const rawCamX = worldBefore.x - (sx - VIEW_W / 2) / newZoom;
    const rawCamY = worldBefore.y - (sy - VIEW_H / 2) / newZoom;
    const clamped = clampCameraToBounds(rawCamX, rawCamY, newZoom);

    sim.zoom = newZoom;
    sim.camX = clamped.x;
    sim.camY = clamped.y;

    // When lying stationary in bed and zooming toward an off-center point, enter 'free' mode so cursor stays anchored!
    if (allowFreeAnchor && sim.cameraTarget.kind === 'self' && sim.mode !== 'hunter') {
      const player = sim.occupants.find((o) => o.isPlayer);
      if (player?.inBed && Math.hypot(sx - VIEW_W / 2, sy - VIEW_H / 2) > 28) {
        sim.cameraTarget = { kind: 'free' };
      }
    }
    syncHudNow();
  };

  const handleStepZoom = (delta: number) => {
    const sim = simRef.current;
    if (sim.phase !== 'playing') return;
    applyZoomAtCanvasPoint(sim.zoom + delta, VIEW_W / 2, VIEW_H / 2, false);
  };

  const handleResetZoom = () => {
    const sim = simRef.current;
    if (sim.phase !== 'playing') return;
    // Toggle cleanly between default comfortable framing (150%) and 100% panoramic overview if already at default!
    const nextZoom = Math.abs(sim.zoom - DEFAULT_CAM_ZOOM) <= 0.03 ? 1.0 : DEFAULT_CAM_ZOOM;
    applyZoomAtCanvasPoint(nextZoom, VIEW_W / 2, VIEW_H / 2, false);
    showHotkeyToast(`视角缩放：${Math.round(nextZoom * 100)}%`, 'info', 1200);
  };

  // Native non-passive wheel listener on <canvas> for smooth cursor-anchored desktop zoom (prevents page scroll!)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      const sim = simRef.current;
      if (
        sim.phase !== 'playing' ||
        shopOpenRef.current ||
        codexOpenRef.current ||
        topMenuOpenRef.current ||
        editingTouchLayoutRef.current ||
        isEmptyTileModalOpen(sim) ||
        hasExternalDialog()
      ) {
        return;
      }
      e.preventDefault();
      const pt = clientToCanvasXY(e.clientX, e.clientY);
      if (!pt) return;
      const rawDy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 120 : e.deltaY;
      const clampedDy = Math.max(-180, Math.min(180, rawDy));
      const factor = Math.exp(-clampedDy * 0.0014);
      applyZoomAtCanvasPoint(sim.zoom * factor, pt.sx, pt.sy, true);
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      canvas.removeEventListener('wheel', onWheel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateCanvasHoverAt = (clientX: number, clientY: number) => {
    const pt = clientToCanvasXY(clientX, clientY);
    const sim = simRef.current;
    if (pt) {
      const world = screenToWorld(
        pt.sx,
        pt.sy,
        VIEW_W,
        VIEW_H,
        Math.round(sim.camX),
        Math.round(sim.camY),
        sim.zoom
      );
      const player = sim.occupants.find((o) => o.isPlayer && o.alive && !o.inBed);
      if (player) {
        sim.flashlightAngle = Math.atan2(world.y - (player.y - 4), world.x - player.x);
      }
      const tile = worldToTile(world.x, world.y);
      sim.hoverTile =
        tile.tx >= 0 && tile.tx < MAP_COLS && tile.ty >= 0 && tile.ty < MAP_ROWS ? tile : null;
    } else {
      sim.hoverTile = null;
    }
  };

  const isCanvasPointerBlocked = () =>
    shopOpenRef.current ||
    codexOpenRef.current ||
    topMenuOpenRef.current ||
    editingTouchLayoutRef.current ||
    hasExternalDialog();

  const handleTileTapAt = (clientX: number, clientY: number) => {
    if (isCanvasPointerBlocked()) return;
    lyingFlatBgm.unlock();
    const sim = simRef.current;
    if (sim.phase !== 'playing') return;
    const tile = getCanvasTileFromClient(clientX, clientY);
    if (!tile) return;

    // Hunter Mode: Left-click a room/door to lunge-scratch (if close) or pathfind straight to it!
    if (sim.mode === 'hunter') {
      if (sim.countdownSec > 0) return;
      const h = sim.hunter;
      const clickedRoom = sim.rooms.find(
        (r) =>
          r.ownerId &&
          !r.isBreached &&
          ((r.doorTx === tile.tx && r.doorTy === tile.ty) ||
            (r.bedTx === tile.tx && r.bedTy === tile.ty) ||
            r.tiles.some((t) => t.tx === tile.tx && t.ty === tile.ty))
      );
      if (clickedRoom) {
        const outT = getDoorOutsideTile(clickedRoom);
        const outPos = tileToWorldCenter(outT.tx, outT.ty);
        if (Math.hypot(outPos.x - h.x, outPos.y - h.y) <= TILE_SIZE * 1.05) {
          if (triggerHunterLungeScratch(clickedRoom)) {
            return;
          }
        }
        h.path = findHunterPath(sim, outT.tx, outT.ty);
        h.targetRoomId = clickedRoom.id;
        return;
      }

      // Click hallway / fountain -> pathfind straight there (or lunge nearest door if very close!)
      const tileType = sim.grid[tile.ty]?.[tile.tx];
      if (tileType === 'hallway' || tileType === 'fountain') {
        h.path = findHunterPath(sim, tile.tx, tile.ty);
        h.targetRoomId = null;
      } else {
        triggerHunterLungeScratch();
      }
      return;
    }

    const player = sim.occupants.find((o) => o.isPlayer);
    if (!player || !player.alive) return;

    // If player hasn't claimed a room yet -> click any unclaimed room to walk in & claim it!
    if (!player.inBed) {
      const clickedRoom = sim.rooms.find(
        (r) =>
          !r.ownerId &&
          !r.isBreached &&
          ((r.bedTx === tile.tx && r.bedTy === tile.ty) ||
            (r.doorTx === tile.tx && r.doorTy === tile.ty) ||
            r.tiles.some((t) => t.tx === tile.tx && t.ty === tile.ty))
      );
      if (clickedRoom) {
        const curT = worldToTile(player.x, player.y);
        if (curT.tx === clickedRoom.bedTx && curT.ty === clickedRoom.bedTy) {
          claimRoomAndSleep(player, clickedRoom);
        } else {
          const path = findTilePath(
            sim.grid,
            curT.tx,
            curT.ty,
            clickedRoom.bedTx,
            clickedRoom.bedTy,
            getOpenDoorsForMove(sim.rooms, curT, clickedRoom)
          );
          if (path.length > 0) {
            sim.playerPath = path;
            sim.playerTargetRoomId = clickedRoom.id;
            setBanner(`正在冲向【${clickedRoom.name}】(${clickedRoom.tiles.length}格)...`, '#fde047', 2200);
          }
        }
        syncHudNow();
        return;
      }
      // Otherwise click-walk on hallway (or exit current room via its open door)
      const curT = worldToTile(player.x, player.y);
      const tileRoom = findRoomContainingTile(sim.rooms, tile.tx, tile.ty);
      sim.playerTargetRoomId = null;
      sim.playerPath = findTilePath(
        sim.grid,
        curT.tx,
        curT.ty,
        tile.tx,
        tile.ty,
        getOpenDoorsForMove(sim.rooms, curT, tileRoom)
      );
      return;
    }

    // Player is in bed -> select tiles inside player's own room!
    const pRoom = sim.rooms.find((r) => r.id === sim.playerRoomId);
    if (!pRoom) return;
    const isMyBed = tile.tx === pRoom.bedTx && tile.ty === pRoom.bedTy;
    const isMyDoor = tile.tx === pRoom.doorTx && tile.ty === pRoom.doorTy;
    const isMyFloor = pRoom.tiles.some((t) => t.tx === tile.tx && t.ty === tile.ty);
    if (isMyBed || isMyDoor || isMyFloor) {
      sim.selectedTile = { tx: tile.tx, ty: tile.ty };
    } else {
      sim.selectedTile = null;
    }
    syncHudNow();
  };

  // Unified Pointer Handlers: 6px Click-vs-Drag Pan + Right/Middle Drag + Two-Finger Touch Pinch-to-Zoom!
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isCanvasPointerBlocked()) return;
    lyingFlatBgm.unlock();
    const activeEl =
      typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
    if (activeEl && dormRootRef.current?.contains(activeEl)) {
      activeEl.blur();
    }
    const sim = simRef.current;
    if (sim.phase !== 'playing') return;
    if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;
    if (e.button === 1) e.preventDefault();

    const ds = dragStateRef.current;
    ds.activePointers.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture failure on synthetic events
    }

    if (ds.activePointers.size === 1) {
      ds.primaryPointerId = e.pointerId;
      ds.primaryButton = e.button;
      ds.startClientX = e.clientX;
      ds.startClientY = e.clientY;
      ds.lastClientX = e.clientX;
      ds.lastClientY = e.clientY;
      ds.isDragging = false;
      ds.wasPinching = false;
    } else if (ds.activePointers.size >= 2) {
      const pts = Array.from(ds.activePointers.values());
      const p1 = pts[0];
      const p2 = pts[1];
      ds.wasPinching = true;
      ds.isDragging = true;
      ds.prevPinchDist = Math.hypot(p2.clientX - p1.clientX, p2.clientY - p1.clientY);
      ds.prevPinchMidX = (p1.clientX + p2.clientX) * 0.5;
      ds.prevPinchMidY = (p1.clientY + p2.clientY) * 0.5;
      sim.cameraTarget = { kind: 'free' };
      sim.hoverTile = null;
      setIsPanningCanvas(true);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isCanvasPointerBlocked()) {
      simRef.current.hoverTile = null;
      return;
    }
    const ds = dragStateRef.current;
    const sim = simRef.current;

    if (!ds.activePointers.has(e.pointerId)) {
      updateCanvasHoverAt(e.clientX, e.clientY);
      return;
    }

    ds.activePointers.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY });
    if (sim.phase !== 'playing') return;

    // Two-finger pinch-to-zoom + midpoint pan!
    if (ds.activePointers.size >= 2) {
      const pts = Array.from(ds.activePointers.values());
      const p1 = pts[0];
      const p2 = pts[1];
      const currDist = Math.hypot(p2.clientX - p1.clientX, p2.clientY - p1.clientY);
      const currMidX = (p1.clientX + p2.clientX) * 0.5;
      const currMidY = (p1.clientY + p2.clientY) * 0.5;

      const prevCanvas = clientToCanvasXY(ds.prevPinchMidX, ds.prevPinchMidY);
      const currCanvas = clientToCanvasXY(currMidX, currMidY);
      if (prevCanvas && currCanvas) {
        const oldZoom = Math.max(MIN_CAM_ZOOM, sim.zoom);
        const ratio = ds.prevPinchDist > 8 && currDist > 8 ? currDist / ds.prevPinchDist : 1;
        const newZoom = clampCamZoom(oldZoom * ratio);
        const worldAnchor = screenToWorld(
          prevCanvas.sx,
          prevCanvas.sy,
          VIEW_W,
          VIEW_H,
          sim.camX,
          sim.camY,
          oldZoom
        );
        const rawCamX = worldAnchor.x - (currCanvas.sx - VIEW_W / 2) / newZoom;
        const rawCamY = worldAnchor.y - (currCanvas.sy - VIEW_H / 2) / newZoom;
        const clamped = clampCameraToBounds(rawCamX, rawCamY, newZoom);
        sim.zoom = newZoom;
        sim.camX = clamped.x;
        sim.camY = clamped.y;
        sim.cameraTarget = { kind: 'free' };
        sim.hoverTile = null;
      }

      ds.prevPinchDist = currDist;
      ds.prevPinchMidX = currMidX;
      ds.prevPinchMidY = currMidY;
      return;
    }

    // Single-pointer drag-to-pan (> 6px threshold distinguishes drag from click/tap!)
    if (e.pointerId !== ds.primaryPointerId) return;

    if (!ds.isDragging) {
      const totalDist = Math.hypot(e.clientX - ds.startClientX, e.clientY - ds.startClientY);
      if (totalDist > DRAG_THRESHOLD_PX) {
        ds.isDragging = true;
        sim.cameraTarget = { kind: 'free' };
        sim.hoverTile = null;
        setIsPanningCanvas(true);
        const canvasPt = clientToCanvasXY(e.clientX, e.clientY);
        if (canvasPt) {
          const denom = canvasPt.scale * Math.max(MIN_CAM_ZOOM, sim.zoom);
          const clamped = clampCameraToBounds(
            sim.camX - (e.clientX - ds.startClientX) / denom,
            sim.camY - (e.clientY - ds.startClientY) / denom,
            sim.zoom
          );
          sim.camX = clamped.x;
          sim.camY = clamped.y;
        }
        ds.lastClientX = e.clientX;
        ds.lastClientY = e.clientY;
      } else {
        updateCanvasHoverAt(e.clientX, e.clientY);
      }
      return;
    }

    const stepDx = e.clientX - ds.lastClientX;
    const stepDy = e.clientY - ds.lastClientY;
    ds.lastClientX = e.clientX;
    ds.lastClientY = e.clientY;
    const canvasPt = clientToCanvasXY(e.clientX, e.clientY);
    if (canvasPt) {
      const denom = canvasPt.scale * Math.max(MIN_CAM_ZOOM, sim.zoom);
      const clamped = clampCameraToBounds(
        sim.camX - stepDx / denom,
        sim.camY - stepDy / denom,
        sim.zoom
      );
      sim.camX = clamped.x;
      sim.camY = clamped.y;
      sim.cameraTarget = { kind: 'free' };
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ds = dragStateRef.current;
    const wasTracked = ds.activePointers.delete(e.pointerId);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore capture release error
    }
    if (!wasTracked) return;

    // If lifting 1 finger from a 2-finger pinch, keep dragging smoothly with the remaining finger without jumping!
    if (ds.activePointers.size === 1) {
      const [[remId, remPt]] = Array.from(ds.activePointers.entries());
      ds.primaryPointerId = remId;
      ds.lastClientX = remPt.clientX;
      ds.lastClientY = remPt.clientY;
      return;
    }

    if (ds.activePointers.size === 0) {
      const shouldTap = !ds.isDragging && !ds.wasPinching && ds.primaryButton === 0;
      ds.primaryPointerId = null;
      ds.isDragging = false;
      ds.wasPinching = false;
      setIsPanningCanvas(false);
      if (shouldTap) {
        handleTileTapAt(e.clientX, e.clientY);
      }
    }
  };

  const handleCanvasPointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ds = dragStateRef.current;
    ds.activePointers.delete(e.pointerId);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore capture release error
    }
    if (ds.activePointers.size === 1) {
      const [[remId, remPt]] = Array.from(ds.activePointers.entries());
      ds.primaryPointerId = remId;
      ds.lastClientX = remPt.clientX;
      ds.lastClientY = remPt.clientY;
    } else if (ds.activePointers.size === 0) {
      ds.primaryPointerId = null;
      ds.isDragging = false;
      ds.wasPinching = false;
      setIsPanningCanvas(false);
    }
  };

  const handleCanvasLostPointerCapture = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ds = dragStateRef.current;
    if (!ds.activePointers.has(e.pointerId) && ds.primaryPointerId !== e.pointerId) {
      return;
    }
    ds.activePointers.delete(e.pointerId);
    if (ds.activePointers.size === 1) {
      const [[remId, remPt]] = Array.from(ds.activePointers.entries());
      ds.primaryPointerId = remId;
      ds.lastClientX = remPt.clientX;
      ds.lastClientY = remPt.clientY;
    } else if (ds.activePointers.size === 0) {
      ds.primaryPointerId = null;
      ds.isDragging = false;
      ds.wasPinching = false;
      setIsPanningCanvas(false);
    }
  };

  const handleCanvasContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
  };

  const nextBed = useMemo(() => getNextBedSpec(hud.bedLevel), [hud.bedLevel]);
  const nextDoor = useMemo(() => getNextDoorSpec(hud.doorLevel), [hud.doorLevel]);
  const activeDawnDuration =
    hud.mode === 'hunter' ? HUNTER_DAWN_DURATION_SEC : CLASSIC_DAWN_DURATION_SEC;
  const dawnRemainingSec = Math.max(0, activeDawnDuration - hud.elapsedNightSec);
  const dawnMin = Math.floor(dawnRemainingSec / 60);
  const dawnSec = dawnRemainingSec % 60;
  const isHunterMode = hud.mode === 'hunter';

  const activeMapMeta = useMemo(() => getDormMapMeta(hud.mapId), [hud.mapId]);
  const equippedSkinSpec = useMemo(() => getDormSkinSpec(shop.equippedSkin), [shop.equippedSkin]);

  const handleCenterOnSelf = () => {
    const sim = simRef.current;
    if (sim.phase !== 'playing') return;
    if (sim.mode === 'hunter') {
      sim.cameraTarget = { kind: 'hunter' };
      showHotkeyToast('◆ 已回中：暗影猎梦者', 'info', 1200);
      syncHudNow();
      return;
    }
    sim.cameraTarget = { kind: 'self' };
    showHotkeyToast(sim.playerRoomId ? '◆ 已回到自己宿舍' : '◆ 已回到角色视角', 'info', 1200);
    syncHudNow();
  };

  const gamepadActionsRef = useRef({
    handleCenterOnSelf,
    triggerHunterLungeScratch,
    handleHunterSkillQ,
    handleHunterSkillE,
    handleHunterSkillR,
    handleQuickClaimNearestRoom,
    handleUpgradeBed,
    handleUpgradeDoor,
    handleQuickRepairAction,
    handleUpgradeSelectedTile,
    showHotkeyToast,
    syncHudNow,
  });
  gamepadActionsRef.current = {
    handleCenterOnSelf,
    triggerHunterLungeScratch,
    handleHunterSkillQ,
    handleHunterSkillE,
    handleHunterSkillR,
    handleQuickClaimNearestRoom,
    handleUpgradeBed,
    handleUpgradeDoor,
    handleQuickRepairAction,
    handleUpgradeSelectedTile,
    showHotkeyToast,
    syncHudNow,
  };

  // Direct Native Gamepad Controls (Left stick/D-pad move, Start pause, A interact/lunge, LB/RB/LT [1]/[2]/[3] or Hunter Q/E/R, X [U]/[R], Y [C] recenter)
  useEffect(() => {
    const isTypingInInput = (): boolean => {
      if (typeof document === 'undefined') return false;
      const el = document.activeElement as HTMLElement | null;
      if (!el) return false;
      const tag = el.tagName;
      return (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        el.isContentEditable
      );
    };

    const unsub = subscribeGamepadFrame(
      (snap) => {
        const sim = simRef.current;
        if (!snap.connected || isTypingInInput() || hasExternalDialog()) {
          clearGamepadMovementKeys();
          return;
        }

        if (snap.justPressed.start) {
          if (editingTouchLayoutRef.current) {
            clearGamepadMovementKeys();
            setEditingTouchLayout(false);
            return;
          }
          if (codexOpenRef.current) {
            clearGamepadMovementKeys();
            setCodexOpen(false);
            return;
          }
          if (shopOpenRef.current) {
            clearGamepadMovementKeys();
            setShopOpen(false);
            return;
          }
          if (topMenuOpenRef.current) {
            clearGamepadMovementKeys();
            setTopMenuOpen(false);
            return;
          }
          if (isEmptyTileModalOpen(sim)) {
            clearGamepadMovementKeys();
            sim.selectedTile = null;
            gamepadActionsRef.current.syncHudNow();
            return;
          }
          if (sim.phase === 'playing') {
            kbDirKeysRef.current.clear();
            clearTouchMovementKeys();
            clearGamepadMovementKeys();
            sim.keys.clear();
            setTopMenuOpen(true);
            return;
          }
        }

        if (
          sim.phase !== 'playing' ||
          topMenuOpenRef.current ||
          shopOpenRef.current ||
          codexOpenRef.current ||
          editingTouchLayoutRef.current ||
          isEmptyTileModalOpen(sim)
        ) {
          clearGamepadMovementKeys();
          return;
        }

        const dirMapping: Array<[string, boolean]> = [
          ['KeyW', snap.moveY < -0.3 || snap.held.dpadUp],
          ['KeyS', snap.moveY > 0.3 || snap.held.dpadDown],
          ['KeyA', snap.moveX < -0.3 || snap.held.dpadLeft],
          ['KeyD', snap.moveX > 0.3 || snap.held.dpadRight],
        ];
        for (const [code, pressed] of dirMapping) {
          if (pressed) {
            gamepadDirKeysRef.current.add(code);
            sim.keys.add(code);
          } else if (gamepadDirKeysRef.current.has(code)) {
            gamepadDirKeysRef.current.delete(code);
            if (!touchDirKeysRef.current.has(code) && !kbDirKeysRef.current.has(code)) {
              sim.keys.delete(code);
            }
          }
        }

        const actions = gamepadActionsRef.current;

        if (snap.justPressed.spell) {
          actions.handleCenterOnSelf();
        }

        if (sim.mode === 'hunter') {
          if (snap.justPressed.confirm) {
            actions.triggerHunterLungeScratch();
          }
          if (snap.justPressed.lb) {
            actions.handleHunterSkillQ();
          }
          if (snap.justPressed.rb) {
            actions.handleHunterSkillE();
          }
          if (snap.justPressed.lt || snap.justPressed.attack) {
            actions.handleHunterSkillR();
          }
          return;
        }

        if (snap.justPressed.confirm && !sim.playerRoomId) {
          actions.handleQuickClaimNearestRoom();
        }

        if (snap.justPressed.attack) {
          actions.handleUpgradeSelectedTile();
        }

        const defenderTrigger = snap.justPressed.lb
          ? 1
          : snap.justPressed.rb
            ? 2
            : snap.justPressed.lt
              ? 3
              : 0;
        if (defenderTrigger > 0) {
          const player = sim.occupants.find((o) => o.isPlayer);
          if (!sim.playerRoomId || !player?.inBed) {
            actions.showHotkeyToast('请先进入宿舍躺下后再使用 [1][2][3] 升级', 'info', 1800);
          } else if (defenderTrigger === 1) {
            actions.handleUpgradeBed();
          } else if (defenderTrigger === 2) {
            actions.handleUpgradeDoor();
          } else {
            actions.handleQuickRepairAction();
          }
        }
      },
      { claimDirectInput: true }
    );

    return () => {
      unsub();
      clearGamepadMovementKeys();
    };
  }, [clearGamepadMovementKeys, clearTouchMovementKeys, hasExternalDialog]);

  const showDormTouchControls =
    (hud.phase === 'playing' &&
      !shopOpen &&
      !codexOpen &&
      !topMenuOpen &&
      touchControlsEnabled &&
      (isHunterMode || !hud.inBed) &&
      hud.selectedKind !== 'empty') ||
    editingTouchLayout;

  const showInBedTouchQuickDock =
    hud.phase === 'playing' &&
    !isHunterMode &&
    hud.inBed &&
    !shopOpen &&
    !codexOpen &&
    !topMenuOpen &&
    !editingTouchLayout &&
    touchControlsEnabled &&
    hud.selectedKind === null;

  useEffect(() => {
    if (!showDormTouchControls) {
      clearTouchMovementKeys();
    }
  }, [showDormTouchControls, clearTouchMovementKeys]);

  const inBedTouchActions: DormQuickAction[] = [
    {
      id: 'spectate',
      emoji: '◆',
      label: '切视角',
      accentClass: 'border-sky-300/75 bg-[var(--px-badge-bg)] text-sky-100',
      onPress: handleCycleSpectateTarget,
    },
    {
      id: 'center',
      emoji: '★',
      label: '回房间',
      accentClass: 'border-emerald-300/80 bg-emerald-950/80 text-emerald-100',
      onPress: handleCenterOnSelf,
    },
  ];

  const dormTouchActions: DormQuickAction[] = isHunterMode
    ? [
        {
          id: 'scratch',
          emoji: '★',
          label: '猛挠破门',
          accentClass:
            'border-rose-300/90 bg-rose-950/80 text-rose-100 shadow-[0_0_16px_rgba(244,63,94,0.38)]',
          onPress: () => triggerHunterLungeScratch(),
          disabled: hud.countdownSec > 0,
        },
        {
          id: 'spectate',
          emoji: '◆',
          label: '切视角',
          accentClass: 'border-indigo-300/75 bg-[var(--px-badge-bg)] text-indigo-100',
          onPress: handleCycleSpectateTarget,
        },
      ]
    : !hud.inBed
      ? [
          {
            id: 'claim',
            emoji: '✦',
            label: '抢房躺床',
            accentClass:
              'border-amber-300/90 bg-amber-950/85 text-amber-100 shadow-[0_0_18px_rgba(251,191,36,0.4)]',
            onPress: handleQuickClaimNearestRoom,
          },
          {
            id: 'spectate',
            emoji: '◆',
            label: '切视角',
            accentClass: 'border-sky-300/75 bg-[var(--px-badge-bg)] text-sky-100',
            onPress: handleCycleSpectateTarget,
          },
        ]
      : inBedTouchActions;

  return (
    <div
      ref={dormRootRef}
      data-dorm-root="true"
      data-px-theme="dorm"
      className="game-no-select relative flex h-full w-full select-none flex-col overflow-hidden bg-[#0a0914] text-[var(--px-fg)]"
    >
      {/* Top Slim Pixel Stage Header Bar */}
      <div
        className={`px-stage-header flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1 pt-[max(0.25rem,var(--safe-top))] pb-1 pl-[max(0.5rem,var(--safe-left))] pr-[max(0.5rem,var(--safe-right))] sm:flex-nowrap sm:pl-[max(0.625rem,var(--safe-left))] sm:pr-[max(0.625rem,var(--safe-right))] ${
          topMenuOpen ? 'z-[65]' : 'z-30'
        }`}
      >
        <div className="order-1 flex min-w-0 flex-1 flex-nowrap items-center gap-1 overflow-x-auto no-scrollbar sm:order-none sm:flex-initial sm:flex-wrap sm:overflow-visible">
          <span
            className={`px-plate shrink-0 !px-2 !py-0.5 text-[11px] sm:text-xs ${
              hud.phase === 'playing' ? 'hidden sm:inline-flex' : 'inline-flex'
            } ${
              isHunterMode ? 'border-rose-500 text-rose-200' : 'text-[var(--px-head-fg)]'
            }`}
          >
            <PixelUiIcon name={isHunterMode ? 'skull' : 'star'} size={13} />
            <span className="lg:hidden">{isHunterMode ? '猎梦者' : '灵夜宿舍'}</span>
            <span className="hidden lg:inline">
              {isHunterMode ? '猎梦者模式' : '灵夜宿舍防线'}
            </span>
          </span>
          <span className="px-plate hidden shrink-0 !px-2 !py-0.5 text-[11px] text-violet-200 2xl:inline-flex">
            <PixelUiIcon name="map" size={13} />
            <span>{activeMapMeta.name}</span>
          </span>

          {/* Priority Status: Ghost Countdown / Dawn Clock + Hunter Milestone Threat Badge (always first & clear of right controls) */}
          {hud.phase === 'playing' && (
            <div className="flex shrink-0 flex-nowrap items-center gap-1 text-[11px] font-black sm:min-w-0 sm:shrink sm:flex-wrap">
              {hud.countdownSec > 0 ? (
                <span className="px-plate !max-w-none shrink-0 whitespace-nowrap border-rose-500 bg-rose-950/90 !px-2 !py-0.5 text-rose-100 tabular-nums">
                  <PixelUiIcon name="clock" size={13} />
                  <span className="sm:hidden">
                    {isHunterMode
                      ? `${hud.countdownSec}s开猎`
                      : `猛鬼Lv.${hud.hunterLevel}·${hud.countdownSec}s`}
                  </span>
                  <span className="hidden sm:inline">
                    {isHunterMode
                      ? `${hud.countdownSec}s 后开猎`
                      : `猛鬼 Lv.${hud.hunterLevel} · ${hud.countdownSec}s 后出击`}
                  </span>
                </span>
              ) : isHunterMode ? (
                <>
                  <span className="px-plate shrink-0 whitespace-nowrap !px-1.5 !py-0.5 text-amber-200 tabular-nums">
                    <PixelUiIcon name="sun" size={13} />
                    {dawnMin}:{dawnSec < 10 ? `0${dawnSec}` : dawnSec}
                  </span>
                  <span className="px-plate shrink-0 whitespace-nowrap !px-1.5 !py-0.5 text-rose-200 tabular-nums">
                    <PixelUiIcon name="door" size={13} />
                    剩 {hud.aliveHumans} 间
                  </span>
                </>
              ) : (
                <>
                  {(() => {
                    const nextMilestone = getNextHunterMilestone(hud.hunterLevel);
                    const isUrgentThreatTag =
                      hud.hunterAttackingPlayer ||
                      hud.hunterApproachingPlayer ||
                      hud.hunterState === 'retreatHeal';
                    const threatTag = hud.hunterAttackingPlayer
                      ? '挠门!'
                      : hud.hunterApproachingPlayer
                        ? '逼近!'
                        : hud.hunterState === 'retreatHeal'
                          ? '回泉'
                          : hud.hunterUpgradingSoon
                            ? `将升Lv.${hud.hunterLevel + 1}`
                            : `下段Lv.${nextMilestone.level}${nextMilestone.label}`;
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          simRef.current.cameraTarget = { kind: 'hunter' };
                          showHotkeyToast('视角锁定：猎梦者 (按 C 返回自己)', 'info', 1500);
                          syncHudNow();
                        }}
                        title={`暗影猎梦者 Lv.${hud.hunterLevel} · HP ${hud.hunterHp}/${hud.hunterMaxHp} · 升级进度 ${hud.hunterXp}/${hud.hunterXpToNext} (${hud.hunterXpPct}%) · 下一阶段 Lv.${nextMilestone.level} ${nextMilestone.label}（点击切换猛鬼视角 [G]）`}
                        className={`px-plate !max-w-none shrink-0 cursor-pointer gap-1 whitespace-nowrap !px-1.5 !py-0.5 tabular-nums transition hover:brightness-115 ${
                          hud.hunterAttackingPlayer
                            ? '!border-rose-400 !bg-rose-950/90 text-rose-100'
                            : hud.hunterApproachingPlayer
                              ? '!border-amber-400/90 !bg-amber-950/85 text-amber-100'
                              : hud.hunterUpgradingSoon
                                ? '!border-fuchsia-400/90 !bg-fuchsia-950/85 text-fuchsia-100'
                                : 'text-rose-200'
                        }`}
                      >
                        <PixelUiIcon
                          name={
                            hud.hunterAttackingPlayer || hud.hunterApproachingPlayer
                              ? 'warning'
                              : 'skull'
                          }
                          size={13}
                        />
                        <span>猛鬼 Lv.{hud.hunterLevel}</span>
                        <span className="text-[11px] font-bold opacity-90">
                          {hud.hunterHp}/{hud.hunterMaxHp}
                        </span>
                        <span
                          className={`${isUrgentThreatTag ? 'inline-flex' : 'hidden sm:inline-flex'} items-center gap-1 rounded-[2px] border px-1 py-0.5 text-[11px] font-black leading-none ${
                            hud.hunterAttackingPlayer
                              ? 'border-rose-300/80 bg-rose-500/35 text-rose-50'
                              : hud.hunterApproachingPlayer
                                ? 'border-amber-300/80 bg-amber-500/30 text-amber-100'
                                : hud.hunterState === 'retreatHeal'
                                  ? 'border-emerald-400/60 bg-emerald-950/70 text-emerald-200'
                                  : hud.hunterUpgradingSoon
                                    ? 'border-fuchsia-300/80 bg-fuchsia-500/30 text-fuchsia-100'
                                    : 'border-rose-400/40 bg-rose-950/60 text-rose-200'
                          }`}
                        >
                          <span>{threatTag}</span>
                          <span className="hidden opacity-85 2xl:inline">{hud.hunterXpPct}%</span>
                        </span>
                      </button>
                    );
                  })()}
                  {hud.mode === 'classic' ? (
                    <span className="px-plate shrink-0 whitespace-nowrap !px-1.5 !py-0.5 text-amber-200 tabular-nums">
                      <PixelUiIcon name="sun" size={13} />
                      {dawnMin}:{dawnSec < 10 ? `0${dawnSec}` : dawnSec}
                    </span>
                  ) : (
                    <span className="px-plate shrink-0 whitespace-nowrap !px-1.5 !py-0.5 text-fuchsia-200 tabular-nums">
                      <PixelUiIcon name="sword" size={13} />
                      第 {hud.wave} 波
                    </span>
                  )}
                  <span className="px-plate hidden shrink-0 !px-1.5 !py-0.5 text-[11px] tabular-nums text-[var(--px-muted)] 2xl:inline-flex">
                    存活 {hud.aliveHumans} · 伥鬼 {hud.minionsCount}
                  </span>
                </>
              )}
              {hud.turretStunSec > 0 && (
                <span
                  title="暗影猎梦者释放了震慑咆哮，所有炮台暂时停火！"
                  className="px-plate shrink-0 !border-fuchsia-400/90 !bg-fuchsia-950/90 !px-1.5 !py-0.5 text-[11px] whitespace-nowrap text-fuchsia-100 tabular-nums"
                >
                  <PixelUiIcon name="sparkle" size={13} />
                  <span>停塔 {hud.turretStunSec}s</span>
                </span>
              )}
            </div>
          )}
        </div>

        {hud.phase === 'playing' && (
          <div className="order-3 flex w-full flex-wrap items-center gap-1 border-t border-white/10 pt-1 sm:order-none sm:w-auto sm:min-w-0 sm:flex-1 sm:border-t-0 sm:pt-0">
            {!isHunterMode ? (
              <>
                <span className="px-plate shrink-0 !px-1.5 !py-0.5 text-[11px] tabular-nums text-amber-200 sm:text-xs">
                  <PixelUiIcon name="coin" size={13} />
                  <span>{hud.gold}</span>
                </span>
                <span className="px-plate shrink-0 !px-1.5 !py-0.5 text-[11px] tabular-nums text-sky-200 sm:text-xs">
                  <PixelUiIcon name="sparkle" size={13} />
                  <span>{hud.power}</span>
                </span>
                {hud.inBed && (
                  <span
                    title={`${hud.playerRoomName} · 房门生命 ${hud.doorHp}/${hud.doorMaxHp}`}
                    className="px-plate !max-w-none shrink-0 items-center gap-1 whitespace-nowrap !px-1.5 !py-0.5 text-[11px] tabular-nums text-emerald-200"
                  >
                    <PixelUiIcon name="door" size={13} />
                    <span className="sm:hidden">
                      {getRoomCodeLabel(hud.playerRoomName, hud.playerRoomName)}
                    </span>
                    <span className="hidden max-w-[78px] truncate sm:inline">
                      {hud.playerRoomName}
                    </span>
                    <span className="shrink-0 whitespace-nowrap font-mono font-black text-emerald-100">
                      · 门 {hud.doorHp}/{hud.doorMaxHp}
                    </span>
                  </span>
                )}
                {hud.inBed && (
                  <span
                    title={`实时净产率：金币 +${formatCompactRate(hud.goldPerSec)}/s（床铺 +${formatCompactRate(hud.bedGoldPerSec)}/s${
                      hud.mineGoldPerSec > 0
                        ? ` · 矿机×${hud.mineCount} +${formatCompactRate(hud.mineGoldPerSec)}/s`
                        : ''
                    }） · 电力 +${formatCompactRate(hud.powerPerSec)}/s${
                      hud.consoleCount > 0
                        ? `（游戏机×${hud.consoleCount}）`
                        : '（建造游戏机产电）'
                    }`}
                    className="px-plate shrink-0 gap-1 border-emerald-500/45 !px-1.5 !py-0.5 text-[11px] tabular-nums"
                  >
                    <span className="inline-flex items-center gap-0.5 font-black text-amber-300">
                      <PixelUiIcon name="coin" size={11} />
                      <span>+{formatCompactRate(hud.goldPerSec)}/s</span>
                    </span>
                    <span className="text-[var(--px-muted)]/70">/</span>
                    <span
                      className={`inline-flex items-center gap-0.5 font-black ${
                        hud.powerPerSec > 0 ? 'text-sky-300' : 'text-[var(--px-muted)]'
                      }`}
                    >
                      <PixelUiIcon name="sparkle" size={11} />
                      <span>+{formatCompactRate(hud.powerPerSec)}/s</span>
                    </span>
                  </span>
                )}
              </>
            ) : (
              <>
                <span className="px-plate shrink-0 !px-1.5 !py-0.5 text-[11px] text-rose-200 sm:text-xs">
                  <PixelUiIcon name="skull" size={13} />
                  Lv.{hud.hunterLevel}
                  <span className="text-[11px] font-bold text-rose-300/85">
                    XP {hud.hunterXp}/{hud.hunterXpToNext}
                  </span>
                </span>
                <span className="px-plate shrink-0 !px-1.5 !py-0.5 text-[11px] text-red-200 sm:text-xs">
                  <PixelUiIcon name="heart" size={13} />
                  {hud.hunterHp}/{hud.hunterMaxHp}
                </span>
                <span className="px-plate shrink-0 !px-1.5 !py-0.5 text-[11px] text-fuchsia-200">
                  <PixelUiIcon name="warning" size={13} />
                  {hud.breachedRooms}/7 · 伥鬼 {hud.minionsCount}
                </span>
              </>
            )}
          </div>
        )}

        {/* Right Controls: Slim BGM Toggle + Click-to-Expand Menu Popover */}
        <div
          ref={topMenuRef}
          className="order-2 relative flex shrink-0 items-center gap-1 sm:order-none sm:ml-auto"
        >
          <button
            type="button"
            data-bgm-mute-toggle="true"
            onClick={() => {
              const nextMuted = !lyingFlatBgm.getStatus().muted;
              lyingFlatBgm.setMuted(nextMuted);
              if (!nextMuted) lyingFlatBgm.unlock();
            }}
            title={`当前配乐：${bgmStatus.title}（${bgmStatus.moodLabel}）`}
            className="px-btn !px-1.5 sm:!px-2"
          >
            <PixelUiIcon name={bgmStatus.muted ? 'mute' : 'volume'} size={14} />
            <span className="hidden 2xl:inline">{bgmStatus.muted ? '静音' : bgmStatus.moodLabel}</span>
          </button>

          <button
            type="button"
            onClick={handleExitToCabin}
            title="返回上一场景"
            aria-label="返回上一场景"
            className="px-btn !px-1.5 sm:!px-2.5"
          >
            <PixelUiIcon name="hall" size={14} />
            <span className="hidden sm:inline">返回</span>
          </button>

          <button
            type="button"
            aria-expanded={topMenuOpen}
            aria-haspopup="menu"
            data-active={topMenuOpen ? 'true' : undefined}
            title="展开/收起宿舍菜单（触控、商店、图鉴、重开、世界地图、小屋）"
            onClick={() => setTopMenuOpen((v) => !v)}
            className={`px-btn !px-1.5 sm:!px-2 ${topMenuOpen ? 'px-btn-accent' : ''}`}
          >
            <PixelUiIcon name="settings" size={14} />
            <span>菜单</span>
          </button>

          {topMenuOpen && (
            <>
              <div
                aria-hidden="true"
                onClick={() => setTopMenuOpen(false)}
                className="fixed inset-0 z-[60] bg-[#06050c]/65"
              />
              <div
                ref={topMenuDialogRef}
                role="dialog"
                aria-modal="true"
                aria-label="暂停菜单"
                data-gamepad-scope="modal"
                className="px-float-drawer fixed top-[calc(3rem+var(--safe-top))] right-[max(0.5rem,var(--safe-right))] z-[65] flex max-h-[calc(100%-3.5rem-var(--safe-top)-var(--safe-bottom))] w-48 flex-col gap-1.5 overflow-y-auto p-2 [@media(max-height:540px)]:grid [@media(max-height:540px)]:w-[min(320px,calc(100%-20px))] [@media(max-height:540px)]:grid-cols-2 [@media(max-height:540px)]:gap-1.5"
              >
              {hud.phase === 'playing' && (
                <button
                  type="button"
                  onClick={() => setTopMenuOpen(false)}
                  className="px-btn px-btn-accent justify-between [@media(max-height:540px)]:col-span-2"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <PixelUiIcon name="play" size={14} />
                    <span>继续守夜</span>
                  </span>
                  <span className="hidden rounded-[2px] border border-slate-950/35 bg-slate-950/20 px-1 py-[1px] text-[11px] font-black md:inline [@media(pointer:coarse)]:hidden">
                    Esc
                  </span>
                </button>
              )}
              <button
                type="button"
                data-active={touchControlsEnabled ? 'true' : undefined}
                aria-pressed={touchControlsEnabled}
                onClick={() => {
                  toggleTouchControls();
                  setTopMenuOpen(false);
                }}
                className="px-btn justify-between"
              >
                <span className="inline-flex items-center gap-1.5">
                  <PixelUiIcon name="gamepad" size={14} />
                  <span>触控</span>
                </span>
                <span
                  className={`rounded-[2px] px-1.5 py-0.5 text-[11px] font-black ${
                    touchControlsEnabled
                      ? 'bg-emerald-400/25 text-emerald-200'
                      : 'bg-black/35 text-[var(--px-muted)]'
                  }`}
                >
                  {touchControlsEnabled ? '开启' : '关闭'}
                </span>
              </button>

              <button
                type="button"
                onClick={openTouchLayoutEditor}
                title="自由拖动并缩放虚拟摇杆与快捷键组的位置和大小"
                className="px-btn justify-between"
              >
                <span className="inline-flex items-center gap-1.5">
                  <PixelUiIcon name="settings" size={14} />
                  <span>摇杆布局</span>
                </span>
                <span className="rounded-[2px] bg-black/35 px-1 py-0.5 text-[11px] font-black text-cyan-200">
                  拖拽
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setTopMenuOpen(false);
                  setShopOpen((v) => !v);
                }}
                className="px-btn justify-start !text-amber-200"
              >
                <PixelUiIcon name="honey" size={14} />
                蜜罐商店
              </button>

              <button
                type="button"
                onClick={() => {
                  setTopMenuOpen(false);
                  setCodexOpen((v) => !v);
                }}
                className="px-btn justify-start"
              >
                <PixelUiIcon name="book" size={14} />
                百科图鉴
              </button>

              <div className="my-0.5 h-[2px] bg-[var(--px-ink)] [@media(max-height:540px)]:col-span-2" />

              <button
                type="button"
                onClick={() => {
                  setTopMenuOpen(false);
                  startGame(mode);
                }}
                className="px-btn justify-start"
              >
                <PixelUiIcon name="play" size={14} />
                重开本局
              </button>

              <button
                type="button"
                onClick={() => {
                  setTopMenuOpen(false);
                  onOpenMap();
                }}
                className="px-btn justify-start"
              >
                <PixelUiIcon name="map" size={14} />
                世界地图
              </button>

              <button
                type="button"
                onClick={() => {
                  setTopMenuOpen(false);
                  handleExitToCabin();
                }}
                className="px-btn px-btn-accent justify-start"
              >
                <PixelUiIcon name="hall" size={14} />
                返回小屋
              </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Main Panoramic Dormitory Canvas */}
      <div className="relative flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden bg-[#070912]">
        <canvas
          ref={canvasRef}
          data-webgl2-scene="action_combat"
          width={VIEW_W}
          height={VIEW_H}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerCancel={handleCanvasPointerCancel}
          onLostPointerCapture={handleCanvasLostPointerCapture}
          onContextMenu={handleCanvasContextMenu}
          className={`pixel-art h-full w-full touch-none object-cover ${
            hud.phase !== 'playing'
              ? 'cursor-default'
              : isPanningCanvas
                ? 'cursor-grabbing'
                : 'cursor-grab'
          }`}
        />

        {/* Live Camera Spectate Switcher + Free Zoom / Re-center Dock */}
        {hud.phase === 'playing' && hud.spectateTargets.length > 0 && (
          <div
            className={`px-hud-bar !flex-col !items-stretch absolute top-2 left-[max(0.5rem,var(--safe-left))] z-20 max-w-[180px] gap-1 p-1.5 sm:top-2.5 sm:left-[max(0.625rem,var(--safe-left))] sm:max-w-[216px] lg:max-w-[248px] [@media(max-height:480px)]:top-2 [@media(max-height:480px)]:left-[max(0.5rem,var(--safe-left))] [@media(max-height:480px)]:max-w-[180px] ${
              hud.selectedKind === 'empty' ? 'max-lg:!hidden [@media(max-height:520px)]:!hidden' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-1.5 px-1 text-[11px] font-black text-amber-200">
              <span className="inline-flex min-w-0 items-center gap-1 truncate">
                <PixelUiIcon name="camera" size={12} />
                <span className="truncate">视角 · {hud.activeSpectateLabel}</span>
              </span>
              <div className="flex shrink-0 items-center gap-1">
                <span className="hidden text-[11px] font-semibold text-[var(--px-muted)] lg:inline [@media(pointer:coarse)]:hidden">
                  拖拽/滚轮 · C
                </span>
                <button
                  type="button"
                  onClick={() => setCameraDockCollapsed((v) => !v)}
                  title={cameraDockCollapsed ? '展开视角切换面板' : '收起视角切换面板'}
                  className="rounded-[2px] border border-[var(--px-card-border)] bg-[var(--px-badge-bg)] px-1 py-[1px] text-[11px] font-black text-[var(--px-fg)] hover:border-amber-300"
                >
                  {cameraDockCollapsed ? '展开' : '收起'}
                </button>
              </div>
            </div>
            {!cameraDockCollapsed && (
              <>
                <div className="flex max-h-[50px] flex-wrap gap-1 overflow-y-auto lg:max-h-none">
                  {hud.spectateTargets.map((t) => {
                    const isActive = hud.activeSpectateKey === t.id;
                    const dotColor =
                      t.status === 'hunter'
                        ? 'bg-rose-500'
                        : t.status === 'underAttack'
                          ? 'bg-red-500'
                          : t.status === 'self'
                            ? 'bg-emerald-400'
                            : t.status === 'inBed'
                              ? 'bg-sky-400'
                              : t.status === 'minion'
                                ? 'bg-violet-400'
                                : t.status === 'dead'
                                  ? 'bg-slate-600'
                                  : 'bg-amber-300';
                    const chipIcon: PixelUiIconName =
                      t.kind === 'hunter'
                        ? 'skull'
                        : t.status === 'underAttack'
                          ? 'warning'
                          : t.status === 'minion'
                            ? 'skull'
                            : 'paw';
                    return (
                      <button
                        key={t.id}
                        type="button"
                        disabled={t.status === 'dead'}
                        onClick={() => handleSelectSpectateTarget(t)}
                        title={`${t.label}${t.roomName ? ` · ${t.roomName}` : ''}`}
                        className={`inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 text-[11px] font-black transition ${
                          t.status === 'dead'
                            ? 'cursor-not-allowed border-[var(--px-ink)] bg-[var(--px-badge-bg)] text-slate-500 line-through opacity-60'
                            : isActive
                              ? 'border-emerald-300 bg-emerald-500/25 text-emerald-100'
                              : t.kind === 'hunter'
                                ? 'border-rose-500/60 bg-rose-950/75 text-rose-200 hover:border-rose-300'
                                : 'border-[var(--px-card-border)] bg-[var(--px-badge-bg)] text-[var(--px-fg)] hover:border-violet-300'
                        }`}
                      >
                        <span className={`inline-block h-1.5 w-1.5 rounded-full ${dotColor}`} />
                        <PixelUiIcon name={chipIcon} size={11} />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>
                {/* Compact Free-Zoom (- / live % / +) & Re-center Controls */}
                <div className="flex items-center justify-between gap-1 border-t border-[var(--px-card-border)]/50 pt-1">
                  <div className="inline-flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => handleStepZoom(-0.2)}
                      disabled={hud.zoom <= MIN_CAM_ZOOM + 0.005}
                      aria-label="缩小视角"
                      title="缩小视角 (- 键 / 鼠标滚轮 / 双指捏合)"
                      className="px-btn !h-6 !min-h-0 !w-6 !p-0 text-xs font-black disabled:cursor-not-allowed disabled:opacity-40 sm:!h-5 sm:!w-5"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      onClick={handleResetZoom}
                      title="点击切换默认缩放 (150%) / 全景 (100%)"
                      className="px-btn !h-6 !min-h-0 min-w-[42px] !px-1.5 text-[10px] tabular-nums sm:!h-5 sm:text-[11px]"
                    >
                      {Math.round(hud.zoom * 100)}%
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStepZoom(0.2)}
                      disabled={hud.zoom >= MAX_CAM_ZOOM - 0.005}
                      aria-label="放大视角"
                      title="放大视角 (+ 键 / 鼠标滚轮 / 双指张开)"
                      className="px-btn !h-6 !min-h-0 !w-6 !p-0 text-xs font-black disabled:cursor-not-allowed disabled:opacity-40 sm:!h-5 sm:!w-5"
                    >
                      +
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleCenterOnSelf}
                    title={isHunterMode ? '回到猎梦者视角 (C 键)' : '回到自己视角 (C 键)'}
                    className={`px-btn !h-6 !min-h-0 shrink-0 !px-1.5 text-[11px] sm:!h-5 ${
                      hud.activeSpectateKey === 'free' ||
                      (isHunterMode ? hud.activeSpectateKey !== 'hunter' : hud.activeSpectateKey !== 'self')
                        ? 'px-btn-accent'
                        : ''
                    }`}
                  >
                    <PixelUiIcon name="compass" size={11} />
                    <span>{isHunterMode ? '回猛鬼' : '回自己'}</span>
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Floating Top Event Banner + Hotkey Toast stacked cleanly inside one safe-gap column so 2-line banners never collide with hotkeyToast or 宿舍雷达 */}
        {hud.phase === 'playing' && (hud.bannerText || hotkeyToast) && (
          <div className="pointer-events-none absolute inset-x-3 top-[158px] z-30 flex flex-col items-center gap-1.5 sm:inset-x-0 sm:top-2 sm:pr-[152px] sm:pl-[234px] [@media(max-height:480px)_and_(min-width:480px)_and_(max-width:639px)]:inset-x-0 [@media(max-height:480px)_and_(min-width:480px)_and_(max-width:639px)]:top-2 [@media(max-height:480px)_and_(min-width:480px)_and_(max-width:639px)]:!pl-[166px] [@media(max-height:480px)_and_(min-width:480px)_and_(max-width:639px)]:!pr-[124px] [@media(max-height:480px)_and_(min-width:640px)]:!pr-[148px] [@media(max-height:480px)_and_(min-width:640px)]:!pl-[198px] lg:top-3 lg:px-[236px]">
            {hud.bannerText && (
              <div
                className="px-hud-bar inline-flex max-w-[min(460px,100%)] items-center justify-center gap-1.5 px-3 py-1 text-center text-[11px] leading-snug font-black sm:px-3.5 sm:text-xs [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10.5px] [@media(max-height:480px)]:leading-tight"
                style={{ color: hud.bannerColor }}
              >
                <PixelUiIcon name={isHunterMode ? 'skull' : 'sparkle'} size={14} className="shrink-0" />
                <span className="min-w-0">{stripLyingFlatUiEmoji(hud.bannerText)}</span>
              </div>
            )}

            {hotkeyToast && (
              <div
                key={hotkeyToast.seq}
                className={`px-hud-bar inline-flex max-w-[min(440px,100%)] items-center justify-center gap-1.5 px-4 py-1.5 text-center text-xs font-black tracking-wide transition-all duration-150 [@media(max-height:480px)]:max-w-full [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10px] [@media(max-height:480px)]:leading-tight ${
                  hotkeyToast.tone === 'success'
                    ? '!text-emerald-200'
                    : hotkeyToast.tone === 'warn'
                      ? '!text-rose-200'
                      : hotkeyToast.tone === 'max'
                        ? '!text-amber-200'
                        : '!text-sky-200'
                }`}
              >
                <PixelUiIcon
                  name={
                    hotkeyToast.tone === 'success'
                      ? 'check'
                      : hotkeyToast.tone === 'warn'
                        ? 'warning'
                        : hotkeyToast.tone === 'max'
                          ? 'crown'
                          : 'sparkle'
                  }
                  size={13}
                  className="shrink-0"
                />
                <span className="min-w-0 break-words">{stripLyingFlatUiEmoji(hotkeyToast.text)}</span>
              </div>
            )}
          </div>
        )}

        {/* Live Dormitory Global Radar Mini-Map (ALL 3 Modes!) */}
        {hud.phase === 'playing' && hud.radarRooms.length > 0 && (
          <div
            className={`px-hud-bar !flex-col !items-stretch absolute top-2 right-[max(0.5rem,var(--safe-right))] z-20 p-1.5 sm:top-2.5 sm:right-[max(0.625rem,var(--safe-right))] [@media(max-height:480px)]:!top-2 [@media(max-height:480px)]:!right-[max(0.5rem,var(--safe-right))] [@media(max-height:480px)]:!p-1 ${
              hud.selectedKind === 'empty' ? 'max-lg:!hidden [@media(max-height:520px)]:!hidden' : ''
            }`}
          >
            <div className="mb-1 flex items-center justify-between gap-1.5 px-0.5 text-[11px] font-black text-violet-200">
              <span className="inline-flex items-center gap-1">
                <PixelUiIcon name="map" size={12} />
                <span>宿舍雷达</span>
              </span>
              <span className="hidden text-[11px] font-semibold text-[var(--px-muted)] lg:inline">
                {isHunterMode ? '点击锁定' : '点击切视角'}
              </span>
            </div>
            <svg
              viewBox={`0 0 ${MAP_COLS} ${MAP_ROWS}`}
              width={164}
              height={116}
              className="block h-auto w-[112px] rounded-[2px] border border-[var(--px-card-border)] bg-[var(--px-card-bg)] lg:w-[164px] [@media(max-height:480px)]:!w-[100px]"
            >
              {/* Corridor faint grid guide (map-aware) */}
              {hud.mapId === 'twin_manor' ? (
                <>
                  <rect x={1} y={10} width={MAP_COLS - 2} height={4} fill="rgba(30, 41, 59, 0.5)" />
                  <rect x={13} y={1} width={8} height={MAP_ROWS - 2} fill="rgba(30, 41, 59, 0.5)" />
                </>
              ) : (
                <rect x={1} y={7} width={MAP_COLS - 2} height={10} fill="rgba(30, 41, 59, 0.45)" />
              )}
              {/* Central Blood Fountain */}
              <rect
                x={15}
                y={10}
                width={4}
                height={4}
                rx={0.5}
                fill="rgba(190, 18, 60, 0.55)"
                stroke="#fb7185"
                strokeWidth={0.28}
              />

              {/* All 8 Dormitory Rooms */}
              {hud.radarRooms.map((rm) => {
                const fill =
                  rm.status === 'attack'
                    ? 'rgba(244, 63, 94, 0.78)'
                    : rm.status === 'player'
                      ? 'rgba(16, 185, 129, 0.72)'
                      : rm.status === 'ai'
                        ? 'rgba(14, 165, 233, 0.62)'
                        : rm.status === 'breached'
                          ? 'rgba(51, 65, 85, 0.65)'
                          : 'rgba(30, 41, 59, 0.5)';
                const stroke =
                  rm.status === 'attack'
                    ? '#fda4af'
                    : rm.status === 'player'
                      ? '#6ee7b7'
                      : rm.status === 'ai'
                        ? '#7dd3fc'
                        : '#475569';
                return (
                  <g
                    key={rm.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`定位到${rm.name}`}
                    onClick={() => handleRadarRoomClick(rm)}
                    onKeyDown={(e) => {
                      if (
                        e.altKey ||
                        e.ctrlKey ||
                        e.metaKey ||
                        e.repeat ||
                        e.nativeEvent.isComposing ||
                        e.keyCode === 229
                      ) {
                        return;
                      }
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleRadarRoomClick(rm);
                      }
                    }}
                    className="cursor-pointer"
                  >
                    <title>
                      {rm.name}（
                      {rm.status === 'attack'
                        ? '正受攻击!'
                        : rm.status === 'player'
                          ? '你的宿舍'
                          : rm.status === 'ai'
                            ? 'AI 舍友'
                            : rm.status === 'breached'
                              ? '已失守'
                              : '空房'}
                      ）
                    </title>
                    <rect
                      x={rm.minTx}
                      y={rm.minTy}
                      width={rm.w}
                      height={rm.h}
                      rx={0.45}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={rm.status === 'attack' || rm.status === 'player' ? 0.45 : 0.25}
                    />
                    <text
                      x={rm.minTx + rm.w / 2}
                      y={rm.minTy + rm.h / 2 + 0.55}
                      textAnchor="middle"
                      fontSize="1.65"
                      fontWeight="bold"
                      fill={rm.status === 'breached' ? '#94a3b8' : '#f8fafc'}
                      className="pointer-events-none select-none"
                    >
                      {rm.code}
                    </text>
                  </g>
                );
              })}

              {/* Live Camera Viewport Frame (reflects live pan & zoom across all modes!) */}
              <rect
                x={hud.radarCam.x}
                y={hud.radarCam.y}
                width={hud.radarCam.w}
                height={hud.radarCam.h}
                fill="none"
                stroke="rgba(255, 255, 255, 0.3)"
                strokeWidth={0.28}
                className="pointer-events-none"
              />

              {/* Live 伥鬼 Minion Dots (Luminous Violet/Lavender) */}
              {hud.radarMinions.map((m) => (
                <circle
                  key={m.id}
                  cx={m.tx}
                  cy={m.ty}
                  r={0.75}
                  fill="#e879f9"
                  stroke="#fdf4ff"
                  strokeWidth={0.22}
                  className="pointer-events-none"
                />
              ))}

              {/* Live Dream Hunter Dot (Crimson) */}
              <g className="pointer-events-none">
                {hud.radarHunter.active && (
                  <circle
                    cx={hud.radarHunter.tx}
                    cy={hud.radarHunter.ty}
                    r={1.65}
                    fill="rgba(244, 63, 94, 0.35)"
                  />
                )}
                <circle
                  cx={hud.radarHunter.tx}
                  cy={hud.radarHunter.ty}
                  r={1.05}
                  fill="#f43f5e"
                  stroke="#ffffff"
                  strokeWidth={0.32}
                />
              </g>
            </svg>
            <div className="mt-1 flex items-center justify-between gap-1 whitespace-nowrap px-0.5 text-[10px] font-bold text-slate-100 sm:text-[11px] [@media(max-height:480px)_and_(min-height:381px)_and_(min-width:520px)]:grid [@media(max-height:480px)_and_(min-width:520px)]:grid-cols-2 [@media(max-height:480px)_and_(min-width:520px)]:gap-x-1 [@media(max-height:480px)_and_(min-width:520px)]:gap-y-0.5 [@media(max-height:480px)]:!text-[10px] [@media(max-height:480px)_and_(max-width:519px)]:hidden [@media(max-height:380px)]:hidden">
              <span className="inline-flex items-center gap-0.5">
                <i className="inline-block h-1.5 w-1.5 rounded-full bg-rose-500" />
                猎梦者
              </span>
              <span className="inline-flex items-center gap-0.5 text-fuchsia-200">
                <i className="inline-block h-1.5 w-1.5 rounded-full bg-[#e879f9] ring-1 ring-fuchsia-200/70" />
                伥鬼
              </span>
              <span className="inline-flex items-center gap-0.5">
                <i className="inline-block h-1.5 w-1.5 rounded-xs bg-sky-400" />
                舍友
              </span>
              {!isHunterMode && (
                <span className="inline-flex items-center gap-0.5">
                  <i className="inline-block h-1.5 w-1.5 rounded-xs bg-emerald-400" />
                  你
                </span>
              )}
            </div>
          </div>
        )}

        {/* Quick Claim Room Button + Live Flashlight Guide during Countdown if not yet in bed (Defender modes only) */}
        {hud.phase === 'playing' && !isHunterMode && !hud.inBed && (
          <div className="absolute bottom-[max(0.625rem,var(--safe-bottom))] left-1/2 z-20 flex max-w-[92vw] -translate-x-1/2 flex-col items-center gap-1.5 sm:bottom-[max(1rem,var(--safe-bottom))]">
            <div className="px-plate pointer-events-none hidden text-[11px] text-amber-200 sm:inline-flex">
              <PixelUiIcon name="sparkle" size={13} />
              <span>
                {hud.countdownSec > 0 ? (
                  <>
                    走廊已熄灯！手电寻房 ·{' '}
                    <span className="[@media(pointer:coarse)]:hidden">WASD 走入空床关门躺平</span>
                    <span className="hidden [@media(pointer:coarse)]:inline">拖动摇杆走入空床关门躺平</span>
                  </>
                ) : (
                  '猛鬼已出动！沿走廊全速跑进最近空宿舍关门！'
                )}
              </span>
            </div>
            <button
              type="button"
              onClick={handleQuickClaimNearestRoom}
              className="px-btn px-btn-accent px-4 py-2 text-xs sm:px-5 sm:text-sm"
            >
              <PixelUiIcon name="door" size={15} />
              <span>{hud.countdownSec > 0 ? '一键冲入最近空宿舍' : '全速奔向最近空宿舍'}</span>
              <span className="hidden md:inline [@media(pointer:coarse)]:hidden">(空格/点击宿舍)</span>
            </button>
          </div>
        )}

        {/* Hunter Mode Crimson Boss Skill Bar */}
        {hud.phase === 'playing' && isHunterMode && (
          <div className="absolute bottom-[max(0.375rem,var(--safe-bottom))] left-1/2 z-20 flex w-[min(96%,calc(100%-var(--safe-left)-var(--safe-right)))] max-w-3xl -translate-x-1/2 flex-col items-center gap-1 sm:bottom-[max(0.75rem,var(--safe-bottom))] sm:gap-1.5">
            <div className="px-hud-bar flex w-full flex-wrap items-center justify-between gap-1.5 px-1.5 py-1 sm:gap-2 sm:px-3 sm:py-2 [@media(max-height:460px)]:py-1">
              <div className="grid flex-1 grid-cols-3 gap-1.5 sm:gap-2">
                {[
                  {
                    key: 'Q',
                    icon: 'sword' as PixelUiIconName,
                    label: '狂暴利爪',
                    desc: '+65%攻速 +30%移速',
                    cdMs: hud.hunterRageCdMs,
                    totalCdMs: HUNTER_SKILL_Q_CD_MS,
                    activeMs: hud.hunterEnragedMs,
                    activeLabel: '狂暴中',
                    onClick: handleHunterSkillQ,
                    readyBtnClass:
                      'border-orange-300/90 bg-gradient-to-b from-rose-950/95 to-orange-950/90 text-orange-50 shadow-[0_0_18px_rgba(251,146,60,0.48)] hover:border-amber-200 hover:from-rose-900/95 hover:to-orange-900/90',
                    activeBtnClass:
                      'border-amber-300 bg-gradient-to-b from-orange-600/95 to-rose-700/95 text-white shadow-[0_0_22px_rgba(251,146,60,0.72)]',
                    keycapReadyClass: 'border-amber-300/80 bg-orange-950 text-amber-200',
                    sweepClass: 'bg-orange-400/15',
                    barFillClass: 'bg-gradient-to-r from-rose-500 via-orange-400 to-amber-300',
                    readyBadgeClass:
                      'border-emerald-300/85 bg-emerald-400/20 text-emerald-200 shadow-[0_0_10px_rgba(52,211,153,0.65)]',
                  },
                  {
                    key: 'E',
                    icon: 'sparkle' as PixelUiIconName,
                    label: '震慑停塔',
                    desc: '全图炮台停火 3.2s',
                    cdMs: hud.hunterShockCdMs,
                    totalCdMs: HUNTER_SKILL_E_CD_MS,
                    activeMs: hud.turretStunMs,
                    activeLabel: '停塔中',
                    onClick: handleHunterSkillE,
                    readyBtnClass:
                      'border-fuchsia-300/90 bg-gradient-to-b from-fuchsia-950/95 to-purple-950/90 text-fuchsia-50 shadow-[0_0_18px_rgba(217,70,239,0.48)] hover:border-fuchsia-200 hover:from-fuchsia-900/95 hover:to-purple-900/90',
                    activeBtnClass:
                      'border-purple-200 bg-gradient-to-b from-purple-600/95 to-fuchsia-700/95 text-white shadow-[0_0_22px_rgba(192,132,252,0.72)]',
                    keycapReadyClass: 'border-fuchsia-300/80 bg-fuchsia-950 text-fuchsia-200',
                    sweepClass: 'bg-fuchsia-400/15',
                    barFillClass: 'bg-gradient-to-r from-purple-500 via-fuchsia-400 to-pink-300',
                    readyBadgeClass:
                      'border-emerald-300/85 bg-emerald-400/20 text-emerald-200 shadow-[0_0_10px_rgba(52,211,153,0.65)]',
                  },
                  {
                    key: 'R',
                    icon: 'heart' as PixelUiIconName,
                    label: '血泉回血',
                    desc: '瞬移回泉 +42%HP',
                    cdMs: hud.hunterRecallCdMs,
                    totalCdMs: HUNTER_SKILL_R_CD_MS,
                    activeMs: 0,
                    activeLabel: '',
                    onClick: handleHunterSkillR,
                    readyBtnClass:
                      'border-rose-300/90 bg-gradient-to-b from-rose-950/95 to-red-950/90 text-rose-50 shadow-[0_0_18px_rgba(244,63,94,0.5)] hover:border-rose-200 hover:from-rose-900/95 hover:to-red-900/90',
                    activeBtnClass:
                      'border-rose-300 bg-gradient-to-b from-rose-600/95 to-red-700/95 text-white shadow-[0_0_22px_rgba(244,63,94,0.7)]',
                    keycapReadyClass: 'border-rose-300/80 bg-red-950 text-rose-200',
                    sweepClass: 'bg-rose-400/15',
                    barFillClass: 'bg-gradient-to-r from-red-600 via-rose-500 to-pink-300',
                    readyBadgeClass:
                      'border-emerald-300/85 bg-emerald-400/20 text-emerald-200 shadow-[0_0_10px_rgba(52,211,153,0.65)]',
                  },
                ].map((sk) => {
                  const isWaiting = hud.countdownSec > 0;
                  const isActive = sk.activeMs > 0;
                  const isOnCd = sk.cdMs > 0;
                  const isReady = !isWaiting && !isOnCd;
                  const fillPct = isWaiting
                    ? 0
                    : isOnCd
                      ? Math.max(0, Math.min(100, ((sk.totalCdMs - sk.cdMs) / sk.totalCdMs) * 100))
                      : 100;
                  const cdText = `${(sk.cdMs / 1000).toFixed(1)}s`;
                  const activeText = `${(sk.activeMs / 1000).toFixed(1)}s`;
                  return (
                    <button
                      key={sk.key}
                      type="button"
                      onClick={sk.onClick}
                      disabled={isWaiting || isOnCd}
                      className={`relative flex flex-col justify-between overflow-hidden border-2 px-2 py-1 text-left transition sm:px-2.5 sm:py-1.5 [@media(max-height:460px)]:py-1 ${
                        isActive
                          ? sk.activeBtnClass
                          : isReady
                            ? sk.readyBtnClass
                            : 'border-[var(--px-card-border)] bg-[var(--px-card-bg)] text-[var(--px-muted)]'
                      }`}
                    >
                      {/* Live recharge background sweep */}
                      {!isWaiting && isOnCd && (
                        <div
                          className={`pointer-events-none absolute inset-y-0 left-0 transition-[width] duration-100 ease-linear ${sk.sweepClass}`}
                          style={{ width: `${fillPct}%` }}
                        />
                      )}

                      <div className="relative z-10 flex items-center justify-between gap-1 sm:gap-1.5">
                        <div className="flex min-w-0 items-center gap-1 sm:gap-1.5">
                          <span
                            className={`hidden h-5 w-5 shrink-0 items-center justify-center rounded-[2px] border text-[11px] font-black md:flex [@media(pointer:coarse)]:hidden ${
                              isReady || isActive
                                ? sk.keycapReadyClass
                                : 'border-[var(--px-card-border)] bg-[var(--px-badge-bg)] text-[var(--px-muted)]'
                            }`}
                          >
                            {sk.key}
                          </span>
                          <span className="inline-flex min-w-0 items-center gap-1 truncate text-[11px] font-black tracking-tight sm:text-xs">
                            <PixelUiIcon name={sk.icon} size={13} className="hidden shrink-0 sm:inline-block" />
                            <span className="truncate">{sk.label}</span>
                          </span>
                        </div>
                        {isWaiting ? (
                          <span className="shrink-0 rounded-[2px] border border-[var(--px-card-border)] bg-[var(--px-badge-bg)] px-1 py-0.5 text-[10px] font-black tabular-nums text-[var(--px-muted)] sm:px-1.5 sm:text-[11px]">
                            {hud.countdownSec}s
                          </span>
                        ) : isActive ? (
                          <span className="shrink-0 rounded-[2px] border border-amber-200/90 bg-amber-300/25 px-1 py-0.5 text-[10px] font-black tabular-nums text-amber-100 sm:px-1.5 sm:text-[11px]">
                            {sk.activeLabel} {activeText}
                          </span>
                        ) : isOnCd ? (
                          <span className="shrink-0 rounded-[2px] border border-[var(--px-card-border)] bg-[var(--px-badge-bg)] px-1 py-0.5 text-[10px] font-black tabular-nums text-rose-200 sm:px-1.5">
                            {cdText}
                          </span>
                        ) : (
                          <span
                            className={`shrink-0 rounded-[2px] border px-1 py-0.5 text-[10px] font-black tracking-wide sm:px-1.5 sm:text-[11px] ${sk.readyBadgeClass}`}
                          >
                            就绪!
                          </span>
                        )}
                      </div>

                      <div className="relative z-10 mt-0.5 hidden items-center justify-between gap-1 text-[11px] font-bold sm:flex [@media(max-height:460px)]:hidden">
                        <span className={`hidden sm:block [@media(max-height:460px)]:hidden ${isReady || isActive ? 'opacity-90' : 'text-[var(--px-muted)]'}`}>
                          {sk.desc}
                        </span>
                        {isActive && isOnCd && (
                          <span className="tabular-nums text-white/85">冷却 {cdText}</span>
                        )}
                      </div>

                      {/* Bottom live visual cooldown fill progress bar */}
                      <div className="relative z-10 mt-1 h-1.5 w-full overflow-hidden rounded-[1px] border border-[var(--px-card-border)] bg-[var(--px-badge-bg)]">
                        <div
                          className={`h-full transition-[width] duration-100 ease-linear ${
                            isReady
                              ? 'bg-gradient-to-r from-emerald-400 via-teal-300 to-emerald-200 shadow-[inset_0_1px_0_#d1fae5]'
                              : sk.barFillClass
                          }`}
                          style={{ width: `${fillPct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="hidden text-right text-[10px] font-semibold text-rose-200/80 md:block [@media(pointer:coarse)]:hidden">
                <div>
                  <b className="text-amber-200">WASD / 左键</b> 移动追击
                </div>
                <div>
                  <b className="text-amber-200">空格 / 点击房门</b> 猛挠破门
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Contextual Bottom Build / Upgrade Dock when in bed (Defender modes only) */}
        {hud.phase === 'playing' && !isHunterMode && hud.inBed && (
          <div
            className={`absolute right-[max(0.75rem,var(--safe-right))] left-[max(0.75rem,var(--safe-left))] flex flex-col gap-1.5 ${
              hud.selectedKind === 'empty'
                ? 'z-40 bottom-[max(0.375rem,var(--safe-bottom))] max-h-[calc(100%-8px)]'
                : 'z-20 bottom-[max(0.625rem,var(--safe-bottom))] max-h-[calc(100%-12px)]'
            }`}
          >
            {/* Crisp 1-Line Turret Onboarding Hint when player has >= 8 gold & 0 turrets */}
            {hud.needsFirstTurretHint && hud.selectedKind !== 'empty' && (
              <div className="px-plate pointer-events-none mx-auto inline-flex items-center gap-1.5 border-emerald-400/80 bg-emerald-950/92 px-3 py-1 text-[11px] font-black whitespace-nowrap text-emerald-200">
                <PixelUiIcon name="sparkle" size={13} />
                <span>点击寝室内空地建造炮台防线</span>
              </div>
            )}

            {/* Tile-Specific Contextual Drawer */}
            {hud.selectedKind === 'empty' && (
              <div
                data-no-fullscreen="true"
                className="px-modal flex min-h-0 flex-1 max-h-[min(280px,100%)] w-full flex-col overflow-hidden p-2 [@media(max-height:500px)]:p-1.5"
              >
                {(() => {
                  const previewKind: BuildingKind = hoveredBuildKind ?? 'turret';
                  const previewName =
                    previewKind === 'turret'
                      ? TURRET_LEVELS[0].name
                      : previewKind === 'console'
                        ? CONSOLE_LEVELS[0].name
                        : SPECIAL_BUILDINGS[previewKind].name;
                  const buildPreview = getBuildingUpgradePreview(previewKind, 0);
                  return (
                    <div className="mb-1.5 flex shrink-0 flex-col gap-1 px-1 text-[11px] font-black text-[var(--px-head-fg)]">
                      <div className="flex flex-nowrap items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-1 flex-nowrap items-center gap-1.5 overflow-x-auto whitespace-nowrap">
                          <PixelUiIcon name="decor" size={14} className="shrink-0" />
                          <span className="shrink-0 whitespace-nowrap">选择建筑建造于当前空地</span>
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-[2px] border border-cyan-300/75 bg-cyan-950/90 px-1.5 py-0.5 text-[10px] leading-none font-black whitespace-nowrap text-cyan-200">
                            <PixelUiIcon name="clock" size={11} />
                            <span>选购中已暂停</span>
                          </span>
                          <span className="hidden shrink-0 rounded-[2px] border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-0.5 text-[11px] leading-none font-black whitespace-nowrap text-amber-300 md:inline [@media(pointer:coarse)]:hidden">
                            [Q][E][R][F] 速建 · [Esc] 取消
                          </span>
                          {buildPreview && (
                            <span className="hidden shrink-0 items-center gap-1.5 rounded-[2px] border border-[var(--px-card-border)] bg-[var(--px-badge-bg)] px-2 py-0.5 text-[10px] leading-none font-bold whitespace-nowrap tabular-nums sm:inline-flex">
                              <span className="whitespace-nowrap text-[var(--px-fg)]">{previewName}</span>
                              <span className="whitespace-nowrap text-emerald-300">
                                {buildPreview.deltaLabel}
                              </span>
                              {buildPreview.dpsPer100Gold !== null && (
                                <span className="whitespace-nowrap text-amber-200">
                                  {buildPreview.dpsPer100Gold} DPS/100金
                                </span>
                              )}
                              <span
                                className={`rounded-[2px] border px-1 py-0.5 text-[11px] leading-none font-black whitespace-nowrap ${getEfficiencyBadgeClass(
                                  buildPreview.efficiencyBadge
                                )}`}
                              >
                                {buildPreview.efficiencyBadge}
                              </span>
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            simRef.current.selectedTile = null;
                            setHoveredBuildKind(null);
                            syncHudNow();
                          }}
                          className="px-btn shrink-0 whitespace-nowrap !min-h-[24px] !px-2 !py-0.5 text-[10px]"
                        >
                          <span>关闭</span>
                          <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [Esc]</span>
                        </button>
                      </div>
                      {buildPreview && (
                        <div className="flex w-full flex-wrap items-center gap-1.5 rounded-[2px] border border-[var(--px-card-border)] bg-[var(--px-badge-bg)] px-2 py-0.5 text-[10px] leading-none font-bold tabular-nums sm:hidden">
                          <span className="whitespace-nowrap text-[var(--px-fg)]">{previewName}</span>
                          <span className="whitespace-nowrap text-emerald-300">
                            {buildPreview.deltaLabel}
                          </span>
                          {buildPreview.dpsPer100Gold !== null && (
                            <span className="whitespace-nowrap text-amber-200">
                              {buildPreview.dpsPer100Gold} DPS/100金
                            </span>
                          )}
                          <span
                            className={`rounded-[2px] border px-1 py-0.5 text-[10px] leading-none font-black whitespace-nowrap ${getEfficiencyBadgeClass(
                              buildPreview.efficiencyBadge
                            )}`}
                          >
                            {buildPreview.efficiencyBadge}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })()}
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                  <div className="grid grid-cols-3 gap-1 sm:grid-cols-5 lg:grid-cols-8">
                  {BUILD_MENU_ORDER.map((kind, idx) => {
                    const isTurret = kind === 'turret';
                    const isConsole = kind === 'console';
                    const name = isTurret
                      ? TURRET_LEVELS[0].name
                      : isConsole
                      ? CONSOLE_LEVELS[0].name
                      : SPECIAL_BUILDINGS[kind].name;
                    const iconName = BUILDING_UI_ICONS[kind];
                    const cGold = isTurret
                      ? TURRET_LEVELS[0].costGold
                      : isConsole
                      ? CONSOLE_LEVELS[0].costGold
                      : SPECIAL_BUILDINGS[kind].costGold;
                    const cPower = isTurret
                      ? TURRET_LEVELS[0].costPower
                      : isConsole
                      ? CONSOLE_LEVELS[0].costPower
                      : SPECIAL_BUILDINGS[kind].costPower;
                    const desc = isTurret
                      ? '自动射鬼'
                      : isConsole
                      ? '+1电力/秒'
                      : SPECIAL_BUILDINGS[kind].shortDesc;
                    const canAfford = hud.gold >= cGold && hud.power >= cPower;
                    const quickKey = idx < QUICK_BUILD_KEYS.length ? QUICK_BUILD_KEYS[idx] : null;
                    return (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => handleBuildOnSelected(kind)}
                        onMouseEnter={() => setHoveredBuildKind(kind)}
                        onFocus={() => setHoveredBuildKind(kind)}
                        onMouseLeave={() =>
                          setHoveredBuildKind((cur) => (cur === kind ? null : cur))
                        }
                        title={
                          quickKey !== null
                            ? `快捷键 [${quickKey}]：建造 ${name}`
                            : `建造 ${name}`
                        }
                        className={`px-card relative flex flex-col items-center px-1 py-1 text-center transition ${
                          canAfford
                            ? 'hover:-translate-y-0.5 hover:brightness-115'
                            : 'opacity-50'
                        }`}
                      >
                        {quickKey !== null && (
                          <span className="pointer-events-none absolute top-0.5 right-0.5 hidden rounded-[2px] border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1 text-[11px] leading-tight font-black text-amber-300 md:inline [@media(pointer:coarse)]:hidden">
                            [{quickKey}]
                          </span>
                        )}
                        <PixelUiIcon name={iconName} size={16} />
                        <span className="mt-0.5 max-w-full truncate text-[10px] font-black text-white">{name}</span>
                        <span className="line-clamp-1 w-full text-[11px] text-[var(--px-muted)]">{desc}</span>
                        <span className="mt-0.5 inline-flex items-center gap-0.5 font-mono text-[11px] font-black text-amber-300">
                          <span>{cGold}</span>
                          <PixelUiIcon name="coin" size={9} />
                          {cPower > 0 && (
                            <>
                              <span className="ml-0.5">{cPower}</span>
                              <PixelUiIcon name="sparkle" size={9} />
                            </>
                          )}
                        </span>
                      </button>
                    );
                  })}
                  </div>
                </div>
              </div>
            )}

            {(hud.selectedKind === 'bed' || hud.selectedKind === 'door') && (
              <div className="px-hud-bar mx-auto flex-wrap gap-2 px-3 py-1.5 text-xs">
                {(() => {
                  const isBedSel = hud.selectedKind === 'bed';
                  const curLv = isBedSel ? hud.bedLevel : hud.doorLevel;
                  const title = isBedSel
                    ? `${getBedSpec(curLv).name} Lv.${curLv}`
                    : `${getDoorSpec(curLv).name} Lv.${curLv}`;
                  const upgradePreview = getBuildingUpgradePreview(hud.selectedKind, curLv);
                  const canUp = upgradePreview
                    ? hud.gold >= upgradePreview.goldCost &&
                      hud.power >= upgradePreview.energyCost
                    : false;
                  return (
                    <>
                      <span className="inline-flex items-center gap-1.5 font-black text-amber-200">
                        <PixelUiIcon name={isBedSel ? 'star' : 'door'} size={15} />
                        <span>{title}</span>
                      </span>
                      {upgradePreview ? (
                        <>
                          <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--px-card-border)] bg-[var(--px-badge-bg)] px-2 py-0.5 text-[10px] leading-none font-bold whitespace-nowrap tabular-nums">
                            <span className="whitespace-nowrap text-emerald-300">
                              {upgradePreview.deltaLabel}
                            </span>
                            {upgradePreview.dpsPer100Gold !== null && (
                              <span className="whitespace-nowrap text-amber-200">
                                {upgradePreview.dpsPer100Gold} DPS/100金
                              </span>
                            )}
                            <span
                              className={`rounded-[2px] border px-1 py-0.5 text-[11px] leading-none font-black whitespace-nowrap ${getEfficiencyBadgeClass(
                                upgradePreview.efficiencyBadge
                              )}`}
                            >
                              {upgradePreview.efficiencyBadge}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={isBedSel ? handleUpgradeBed : handleUpgradeDoor}
                            title={`快捷键 [U]：升级 ${title} → Lv.${upgradePreview.nextLevel}`}
                            className={`px-btn ${canUp ? 'px-btn-accent' : 'opacity-65'}`}
                          >
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <PixelUiIcon name="star" size={12} />
                              <span>
                                升级 Lv.{upgradePreview.nextLevel} ({upgradePreview.goldCost}
                              </span>
                              <PixelUiIcon name="coin" size={11} />
                              {upgradePreview.energyCost > 0 && (
                                <>
                                  <span>+{upgradePreview.energyCost}</span>
                                  <PixelUiIcon name="sparkle" size={11} />
                                </>
                              )}
                              <span>)</span>
                              <span
                                className={`ml-0.5 hidden rounded-[2px] border px-1 text-[11px] font-black md:inline [@media(pointer:coarse)]:hidden ${
                                  canUp
                                    ? 'border-slate-950/35 bg-slate-950/20 text-slate-950'
                                    : 'border-[var(--px-ink)] bg-[var(--px-badge-bg)] text-amber-300'
                                }`}
                              >
                                [U]
                              </span>
                            </span>
                          </button>
                        </>
                      ) : (
                        <span className="px-plate text-[11px] text-amber-200">
                          <PixelUiIcon name="sparkle" size={13} />
                          已满级
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          simRef.current.selectedTile = null;
                          syncHudNow();
                        }}
                        title="取消选中 (Esc)"
                        className="px-btn !px-2 text-[10px]"
                      >
                        <span>关闭</span>
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [Esc]</span>
                      </button>
                    </>
                  );
                })()}
              </div>
            )}

            {hud.selectedKind === 'building' && hud.selectedBuilding && (
              <div className="px-hud-bar mx-auto flex-wrap gap-2 px-3 py-2 text-xs">
                {(() => {
                  const b = hud.selectedBuilding;
                  const mineTierName =
                    b.kind === 'mine'
                      ? SPECIAL_BUILDINGS.mine.tierNames?.[
                          Math.min(
                            (SPECIAL_BUILDINGS.mine.tierNames?.length ?? 1) - 1,
                            Math.max(0, b.level - 1)
                          )
                        ]
                      : null;
                  const title =
                    b.kind === 'turret'
                      ? `${getTurretSpec(b.level).name} Lv.${b.level}`
                      : b.kind === 'console'
                      ? `${getConsoleSpec(b.level).name} Lv.${b.level}`
                      : mineTierName
                        ? `${mineTierName} Lv.${b.level}`
                        : `${SPECIAL_BUILDINGS[b.kind].name} Lv.${b.level}`;
                  const upgradePreview = getBuildingUpgradePreview(b.kind, b.level);
                  const nextCost =
                    b.kind === 'turret'
                      ? getNextTurretSpec(b.level)
                        ? {
                            gold: getNextTurretSpec(b.level)!.costGold,
                            power: getNextTurretSpec(b.level)!.costPower,
                            label: getNextTurretSpec(b.level)!.name,
                          }
                        : null
                      : b.kind === 'console'
                      ? getNextConsoleSpec(b.level)
                        ? {
                            gold: getNextConsoleSpec(b.level)!.costGold,
                            power: getNextConsoleSpec(b.level)!.costPower,
                            label: getNextConsoleSpec(b.level)!.name,
                          }
                        : null
                      : (() => {
                          const c = getSpecialUpgradeCost(b.kind as SpecialBuildingKind, b.level + 1);
                          const nextMineTier =
                            b.kind === 'mine'
                              ? SPECIAL_BUILDINGS.mine.tierNames?.[b.level] ?? null
                              : null;
                          return c ? { ...c, label: nextMineTier ?? `Lv.${b.level + 1}` } : null;
                        })();
                  const canUp = nextCost ? hud.gold >= nextCost.gold && hud.power >= nextCost.power : false;
                  return (
                    <>
                      <span className="inline-flex items-center gap-1.5 font-black text-amber-200">
                        <PixelUiIcon name={BUILDING_UI_ICONS[b.kind]} size={15} />
                        <span>{title}</span>
                      </span>
                      {upgradePreview && (
                        <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--px-card-border)] bg-[var(--px-badge-bg)] px-2 py-0.5 text-[10px] leading-none font-bold whitespace-nowrap tabular-nums">
                          <span className="whitespace-nowrap text-emerald-300">
                            {upgradePreview.deltaLabel}
                          </span>
                          {upgradePreview.dpsPer100Gold !== null && (
                            <span className="whitespace-nowrap text-amber-200">
                              {upgradePreview.dpsPer100Gold} DPS/100金
                            </span>
                          )}
                          <span
                            className={`rounded-[2px] border px-1 py-0.5 text-[11px] leading-none font-black whitespace-nowrap ${getEfficiencyBadgeClass(
                              upgradePreview.efficiencyBadge
                            )}`}
                          >
                            {upgradePreview.efficiencyBadge}
                          </span>
                        </span>
                      )}
                      {nextCost ? (
                        <button
                          type="button"
                          onClick={handleUpgradeSelectedBuilding}
                          title={`快捷键 [U]：升级 ${title} → ${nextCost.label}`}
                          className={`px-btn ${canUp ? 'px-btn-accent' : 'opacity-65'}`}
                        >
                          <span className="inline-flex items-center gap-1">
                            <PixelUiIcon name="star" size={12} />
                            <span>升级 {nextCost.label} ({nextCost.gold}</span>
                            <PixelUiIcon name="coin" size={11} />
                            {nextCost.power > 0 && (
                              <>
                                <span>+{nextCost.power}</span>
                                <PixelUiIcon name="sparkle" size={11} />
                              </>
                            )}
                            <span>)</span>
                            <span
                              className={`ml-0.5 hidden rounded-[2px] border px-1 text-[11px] font-black md:inline [@media(pointer:coarse)]:hidden ${
                                canUp
                                  ? 'border-slate-950/35 bg-slate-950/20 text-slate-950'
                                  : 'border-[var(--px-ink)] bg-[var(--px-badge-bg)] text-amber-300'
                              }`}
                            >
                              [U]
                            </span>
                          </span>
                        </button>
                      ) : (
                        <span className="px-plate text-[11px] text-amber-200">
                          <PixelUiIcon name="sparkle" size={13} />
                          已满级
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={handleSellSelectedBuilding}
                        title="快捷键 [X] / [Delete] / [Backspace]：拆除回收 50% 金币"
                        className="px-btn !text-rose-200"
                      >
                        <span>拆除回收</span>
                        <span className="hidden rounded-[2px] border border-rose-400/40 bg-rose-950/60 px-1 text-[11px] font-black text-rose-200 md:inline [@media(pointer:coarse)]:hidden">
                          [X/Del]
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          simRef.current.selectedTile = null;
                          syncHudNow();
                        }}
                        title="取消选中 (Esc)"
                        className="px-btn !px-2 text-[10px]"
                      >
                        <span>关闭</span>
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [Esc]</span>
                      </button>
                    </>
                  );
                })()}
              </div>
            )}

            {/* Always-Accessible Quick Upgrade Action Bar */}
            {hud.selectedKind !== 'empty' && (() => {
              const doorHpPct =
                hud.doorMaxHp > 0
                  ? Math.max(0, Math.min(100, Math.round((hud.doorHp / hud.doorMaxHp) * 100)))
                  : 0;
              const doorLowHp = doorHpPct < 60;
              const doorDamaged = hud.doorHp < hud.doorMaxHp;
              const canUpgradeBed = Boolean(
                nextBed && hud.gold >= nextBed.costGold && hud.power >= nextBed.costPower
              );
              const canUpgradeDoor = Boolean(
                nextDoor && hud.gold >= nextDoor.costGold && hud.power >= nextDoor.costPower
              );
              const repairOnCd = hud.emergencyRepairCdMs > 0;
              const repairReadyPct = repairOnCd
                ? Math.max(
                    0,
                    Math.min(
                      100,
                      ((EMERGENCY_REPAIR_CD_MS - hud.emergencyRepairCdMs) /
                        EMERGENCY_REPAIR_CD_MS) *
                        100
                    )
                  )
                : 100;
              const curDoorSpec = getDoorSpec(hud.doorLevel);

              return (
                <div className="px-hud-bar flex w-full shrink-0 flex-wrap items-center justify-between gap-2 px-2 py-1.5 text-xs md:px-3 md:py-2 [@media(max-height:460px)]:gap-1 [@media(max-height:460px)]:px-1.5 [@media(max-height:460px)]:py-1">
                  <div className="grid w-full grid-cols-3 gap-1.5 md:flex md:w-auto md:flex-wrap md:items-stretch md:gap-2">
                    {/* [1] 升级床铺 */}
                    <button
                      type="button"
                      onClick={handleUpgradeBed}
                      aria-disabled={!nextBed}
                      title={
                        nextBed
                          ? `快捷键 [1]${hud.selectedKind === 'bed' ? ' / [U]' : ''}：升级床铺 Lv.${hud.bedLevel} → Lv.${nextBed.level}（${nextBed.name}），产金提升至 +${nextBed.goldPerSec}/s`
                          : `床铺已满级（Lv.${hud.bedLevel}）`
                      }
                      className={`flex min-w-0 flex-col justify-between rounded-[2px] border-2 px-1.5 py-1 text-left shadow-[0_2px_0_0_var(--px-ink)] transition active:translate-y-[1px] md:min-w-[176px] md:px-2.5 md:py-1.5 ${
                        hud.selectedKind === 'bed' ? 'ring-2 ring-amber-300/90' : ''
                      } ${
                        !nextBed
                          ? 'border-[var(--px-ink)] bg-amber-950/60 text-amber-200'
                          : canUpgradeBed
                            ? 'border-[var(--px-ink)] bg-gradient-to-b from-emerald-400 to-emerald-600 text-slate-950 shadow-[inset_0_2px_0_rgba(255,255,255,0.4),0_2px_0_0_var(--px-ink)] hover:brightness-108'
                            : 'border-[var(--px-ink)] bg-[var(--px-card-bg)] text-[var(--px-fg)] hover:brightness-110'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 whitespace-nowrap font-black tracking-tight">
                          <PixelUiIcon name="star" size={14} />
                          <span>升级床铺</span>
                        </span>
                        <span
                          className={`hidden rounded-[2px] border px-1.5 py-[1px] text-[10px] font-black leading-tight md:inline [@media(pointer:coarse)]:hidden ${
                            canUpgradeBed
                              ? 'border-slate-950/35 bg-slate-950/20 text-slate-950'
                              : 'border-[var(--px-ink)] bg-[var(--px-badge-bg)] text-amber-300'
                          }`}
                        >
                          {hud.selectedKind === 'bed' ? '[1 / U]' : '[1]'}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-col items-start gap-0.5 text-[10px] font-extrabold md:flex-row md:items-center md:justify-between md:gap-2">
                        <span className="whitespace-nowrap">
                          {nextBed ? `Lv.${hud.bedLevel} → Lv.${nextBed.level}` : `Lv.${hud.bedLevel} 满级`}
                        </span>
                        {nextBed ? (
                          <span
                            className={`inline-flex items-center gap-0.5 whitespace-nowrap ${
                              canUpgradeBed
                                ? 'text-slate-950/90'
                                : 'text-amber-300'
                            }`}
                          >
                            <span>{nextBed.costGold}</span>
                            <PixelUiIcon name="coin" size={10} />
                            {nextBed.costPower > 0 && (
                              <>
                                <span>+{nextBed.costPower}</span>
                                <PixelUiIcon name="sparkle" size={10} />
                              </>
                            )}
                            <span className="whitespace-nowrap">· +{nextBed.goldPerSec}/s</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap text-amber-300">
                            <PixelUiIcon name="crown" size={12} />
                            MAX
                          </span>
                        )}
                      </div>
                    </button>

                    {/* [2] 升级铁门 */}
                    <button
                      type="button"
                      onClick={handleUpgradeDoor}
                      aria-disabled={!nextDoor}
                      title={
                        nextDoor
                          ? `快捷键 [2]${hud.selectedKind === 'door' ? ' / [U]' : ''}：升级房门（当前 ${curDoorSpec.name} Lv.${hud.doorLevel} → Lv.${nextDoor.level} ${nextDoor.name}），升级立刻回满 HP！`
                          : `房门已满级（${curDoorSpec.name} Lv.${hud.doorLevel}）`
                      }
                      className={`flex min-w-0 flex-col justify-between rounded-[2px] border-2 px-1.5 py-1 text-left shadow-[0_2px_0_0_var(--px-ink)] transition active:translate-y-[1px] md:min-w-[202px] md:px-2.5 md:py-1.5 ${
                        hud.selectedKind === 'door' ? 'ring-2 ring-sky-300/90' : ''
                      } ${
                        doorLowHp && canUpgradeDoor
                          ? 'border-amber-200 bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 shadow-[inset_0_2px_0_rgba(255,255,255,0.5),0_2px_0_0_var(--px-ink)] hover:brightness-108'
                          : doorLowHp
                            ? 'border-amber-400 bg-amber-950/90 text-amber-100'
                            : !nextDoor
                              ? 'border-[var(--px-ink)] bg-sky-950/60 text-sky-200'
                              : canUpgradeDoor
                                ? 'border-[var(--px-ink)] bg-gradient-to-b from-emerald-400 to-teal-600 text-slate-950 shadow-[inset_0_2px_0_rgba(255,255,255,0.4),0_2px_0_0_var(--px-ink)] hover:brightness-108'
                                : 'border-[var(--px-ink)] bg-[var(--px-card-bg)] text-[var(--px-fg)] hover:brightness-110'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 whitespace-nowrap font-black tracking-tight">
                          <PixelUiIcon name="door" size={14} />
                          <span>升级铁门</span>
                          {doorLowHp && (
                            <span
                              className={`ml-1 hidden rounded-[2px] px-1 py-[1px] text-[11px] font-black sm:inline ${
                                canUpgradeDoor
                                  ? 'bg-slate-950/20 text-slate-950'
                                  : 'bg-amber-400/25 text-amber-200'
                              }`}
                            >
                              危急!
                            </span>
                          )}
                        </span>
                        <span
                          className={`hidden rounded-[2px] border px-1.5 py-[1px] text-[10px] font-black leading-tight md:inline [@media(pointer:coarse)]:hidden ${
                            canUpgradeDoor
                              ? 'border-slate-950/35 bg-slate-950/20 text-slate-950'
                              : doorLowHp
                                ? 'border-amber-300/70 bg-amber-950 text-amber-200'
                                : 'border-[var(--px-ink)] bg-[var(--px-badge-bg)] text-sky-300'
                          }`}
                        >
                          {hud.selectedKind === 'door' ? '[2 / U]' : '[2]'}
                        </span>
                      </div>

                      <div className="mt-0.5 flex flex-col items-start gap-0.5 text-[10px] font-extrabold md:flex-row md:items-center md:justify-between md:gap-2">
                        <span className="whitespace-nowrap">
                          {nextDoor ? `Lv.${hud.doorLevel} → Lv.${nextDoor.level}` : `Lv.${hud.doorLevel} 满级`}
                        </span>
                        {nextDoor ? (
                          <span
                            className={`inline-flex items-center gap-0.5 whitespace-nowrap ${
                              canUpgradeDoor
                                ? 'text-slate-950/90'
                                : doorLowHp
                                  ? 'text-amber-200'
                                  : 'text-sky-300'
                            }`}
                          >
                            <span>{nextDoor.costGold}</span>
                            <PixelUiIcon name="coin" size={10} />
                            {nextDoor.costPower > 0 && (
                              <>
                                <span>+{nextDoor.costPower}</span>
                                <PixelUiIcon name="sparkle" size={10} />
                              </>
                            )}
                            <span className="whitespace-nowrap">· 满血</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap text-sky-300">
                            <PixelUiIcon name="crown" size={12} />
                            MAX
                          </span>
                        )}
                      </div>

                      {/* Live Door HP Mini Bar + % */}
                      <div className="mt-1 flex items-center gap-1.5">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-[1px] border border-[var(--px-card-border)] bg-[var(--px-badge-bg)]">
                          <div
                            className={`h-full transition-[width] duration-150 ${
                              doorHpPct < 30
                                ? 'bg-rose-500'
                                : doorLowHp
                                  ? 'bg-amber-400'
                                  : 'bg-emerald-400'
                            }`}
                            style={{ width: `${doorHpPct}%` }}
                          />
                        </div>
                        <span
                          className={`text-[11px] font-black tabular-nums ${
                            canUpgradeDoor
                              ? 'text-slate-950'
                              : doorLowHp
                                ? 'text-amber-200'
                                : 'text-emerald-300'
                          }`}
                        >
                          HP {doorHpPct}%
                        </span>
                      </div>
                    </button>

                    {/* [3] 紧急维修门 */}
                    <button
                      type="button"
                      onClick={handleQuickRepairAction}
                      disabled={repairOnCd}
                      title={
                        hud.repairStationCount > 0
                          ? `快捷键 [3]：立即抢修房门 +28% HP 并加速修门 4.2s（当前已有 ${hud.repairStationCount} 座维修台自动守护）`
                          : '快捷键 [3]：房门掉血时立即抢修 +28% HP；满血时可点击房内空地建造【维修台】(64金币)！'
                      }
                      className={`relative flex min-w-0 flex-col justify-between overflow-hidden rounded-[2px] border-2 px-2 py-1 text-left shadow-[0_2px_0_0_var(--px-ink)] transition active:translate-y-[1px] md:min-w-[162px] md:px-2.5 md:py-1.5 ${
                        hud.repairBoostMs > 0
                          ? 'border-[var(--px-ink)] bg-emerald-500 text-slate-950'
                          : !repairOnCd && doorDamaged
                            ? doorLowHp
                              ? 'border-[var(--px-ink)] bg-gradient-to-b from-emerald-400 to-emerald-600 text-slate-950 hover:brightness-108'
                              : 'border-emerald-400 bg-emerald-950/90 text-emerald-100 hover:brightness-110'
                            : !repairOnCd
                              ? 'border-[var(--px-ink)] bg-[var(--px-card-bg)] text-[var(--px-fg)] hover:brightness-110'
                              : 'border-[var(--px-ink)] bg-[var(--px-bg-2)] text-[var(--px-muted)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 font-black tracking-tight">
                          <PixelUiIcon name="shield" size={14} />
                          <span>紧急维修门</span>
                        </span>
                        <span
                          className={`hidden rounded-[2px] border px-1.5 py-[1px] text-[10px] font-black leading-tight md:inline [@media(pointer:coarse)]:hidden ${
                            (!repairOnCd && doorLowHp) || hud.repairBoostMs > 0
                              ? 'border-slate-950/35 bg-slate-950/20 text-slate-950'
                              : 'border-[var(--px-ink)] bg-[var(--px-badge-bg)] text-emerald-300'
                          }`}
                        >
                          [3]
                        </span>
                      </div>

                      <div className="mt-0.5 flex items-center justify-between gap-1.5 text-[10px] font-bold">
                        {hud.repairBoostMs > 0 ? (
                          <span className="tabular-nums font-black">
                            抢修中 {(hud.repairBoostMs / 1000).toFixed(1)}s
                          </span>
                        ) : repairOnCd ? (
                          <span className="tabular-nums text-[var(--px-muted)]">
                            冷却 {(hud.emergencyRepairCdMs / 1000).toFixed(1)}s
                          </span>
                        ) : doorDamaged ? (
                          <span className="font-black">就绪! +28%HP</span>
                        ) : hud.repairStationCount > 0 ? (
                          <span className="text-emerald-300">维修台 ×{hud.repairStationCount}</span>
                        ) : hud.hasEmptyTile ? (
                          <span className="text-emerald-300">满血 · 建维修台</span>
                        ) : (
                          <span className="text-[var(--px-muted)]">满血待命</span>
                        )}
                        {hud.repairStationCount > 0 && (doorDamaged || repairOnCd) && (
                          <span className="text-[11px] opacity-85">台×{hud.repairStationCount}</span>
                        )}
                      </div>

                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-[1px] border border-[var(--px-card-border)] bg-[var(--px-badge-bg)]">
                        <div
                          className={`h-full transition-[width] duration-100 ease-linear ${
                            repairOnCd
                              ? 'bg-gradient-to-r from-emerald-600 to-teal-400'
                              : 'bg-gradient-to-r from-emerald-400 to-lime-300'
                          }`}
                          style={{ width: `${repairReadyPct}%` }}
                        />
                      </div>
                    </button>
                  </div>

                  <div className="hidden text-right text-[10px] font-semibold text-[var(--px-muted)] xl:block [@media(pointer:coarse)]:hidden">
                    <div>
                      <b className="text-emerald-300">[1]</b> 升床 ·{' '}
                      <b className="text-amber-300">[2]</b> 升门 ·{' '}
                      <b className="text-teal-300">[3]</b> 修门 ·{' '}
                      <b className="text-sky-300">[U]</b> 升选定
                    </div>
                    <div>
                      <b className="text-rose-300">[X/Del]</b> 拆建筑 ·{' '}
                      <b className="text-slate-200">WASD</b> 视角 ·{' '}
                      <b className="text-slate-200">C</b> 归位 ·{' '}
                      <b className="text-slate-200">Esc</b> 暂停
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* Mobile / Touch Virtual Left Thumbstick + Compact Dorm Quick Actions + Live Drag/Scale Editor */}
        {showDormTouchControls && (
          <DungeonTouchControls
            mode="dorm"
            enabled={touchControlsEnabled}
            onDirectionChange={handleTouchDirectionChange}
            dormActions={dormTouchActions}
            bottomOffsetPx={isHunterMode ? 84 : hud.inBed ? 96 : 86}
            editMode={editingTouchLayout}
            onCloseEdit={() => setEditingTouchLayout(false)}
          />
        )}

        {/* Compact Right-Side Touch Spectate/Recenter Quick Dock when lying in bed on touch screens (no redundant thumbstick) */}
        {showInBedTouchQuickDock && (
          <div className="absolute right-[max(0.625rem,var(--safe-right))] bottom-[calc(92px+var(--safe-bottom))] z-20 flex flex-col gap-1.5 [@media(max-height:460px)]:bottom-[calc(76px+var(--safe-bottom))] [@media(max-height:460px)]:flex-row">
            {inBedTouchActions.map((act) => (
              <button
                key={act.id}
                type="button"
                disabled={act.disabled}
                onClick={act.onPress}
                className={`inline-flex min-h-[40px] min-w-[44px] touch-none items-center justify-center gap-1 rounded-[2px] border-2 px-2.5 py-1.5 text-[11px] font-black shadow-[0_2px_0_0_var(--px-ink)] active:translate-y-[1px] [@media(max-height:460px)]:min-h-[34px] ${act.accentClass ?? ''}`}
              >
                <PixelUiIcon name={act.id === 'center' ? 'hall' : 'compass'} size={13} />
                <span>{act.label}</span>
              </button>
            ))}
          </div>
        )}

        {/* Lobby Overlay (compact-adaptive on 16:9 stages & mobile landscape screens!) */}
        {hud.phase === 'lobby' && (
          <div className="safe-modal-pad absolute inset-0 z-30 flex items-center justify-center overflow-hidden bg-[#06050c]/80 [@media(max-height:460px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:460px)]:pb-[max(0.25rem,var(--safe-bottom))]">
            <div
              role="dialog"
              aria-modal="true"
              aria-label="灵夜宿舍防线大厅"
              data-no-fullscreen="true"
              data-gamepad-scope="modal"
              className="px-modal flex max-h-full w-full max-w-4xl flex-col overflow-hidden"
            >
              <div className="px-modal-head shrink-0 flex-nowrap px-3 py-1.5 sm:px-4 [@media(max-height:460px)]:py-1">
                <div className="flex min-w-0 items-center gap-2">
                  <PixelUiIcon name="star" size={16} />
                  <h2 className="truncate text-sm font-black tracking-wide text-[var(--px-head-fg)] sm:text-base">
                    灵夜宿舍防线
                    <span className="hidden sm:inline"> · 午夜寝室守卫战</span>
                  </h2>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className="inline-flex shrink-0 items-center rounded-[2px] border border-amber-400/55 bg-amber-950/65 px-2 py-0.5 text-[11px] font-black whitespace-nowrap text-amber-200 tabular-nums"
                    title={`已三星精通 ${masterySummary.masteredMaps}/${DORM_MAPS.length} 张地图 · 累计胜场 ${masterySummary.totalWins}`}
                  >
                    地图精通 {masterySummary.totalStars}/{masterySummary.maxStars} ★
                  </span>
                  <button
                    type="button"
                    onClick={handleExitToCabin}
                    title="关闭并返回上一场景 (ESC)"
                    aria-label="关闭灵夜宿舍防线"
                    className="px-close"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-1.5 text-center sm:px-3.5 sm:py-2 [@media(max-height:460px)]:py-1">
                <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-black [@media(max-height:460px)]:gap-1 [@media(max-height:460px)]:text-[10px]">
                  <span className="px-plate !py-0.5 text-amber-200">
                    <PixelUiIcon name="honey" size={13} />
                    {shop.honeyCoins}
                  </span>
                  <span className="px-plate !py-0.5 text-emerald-200">
                    <PixelUiIcon name="trophy" size={13} />
                    胜场 {shop.wins}
                  </span>
                  <span className="px-plate !py-0.5 text-fuchsia-200">
                    <PixelUiIcon name="sword" size={13} />
                    最高 {shop.bestWave} 波
                  </span>
                  <span className={`px-plate !py-0.5 ${equippedSkinSpec.badgeClass}`}>
                    <PixelUiIcon name="dressup" size={13} />
                    {equippedSkinSpec.name}
                  </span>
                </div>

                {/* Map Selector */}
                <div className="mt-1.5 text-left [@media(max-height:460px)]:mt-1">
                  <div className="mb-0.5 flex items-center justify-between px-0.5 text-[10.5px] font-black text-violet-200 [@media(max-height:460px)]:mb-0">
                    <span className="inline-flex items-center gap-1">
                      <PixelUiIcon name="map" size={13} />
                      <span>选择宿舍地图</span>
                    </span>
                    <span className="text-[10.5px] font-semibold text-violet-100">实时预览</span>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 min-[480px]:grid-cols-3 [@media(max-height:460px)]:gap-1">
                    {DORM_MAPS.map((m) => {
                      const active = selectedMapId === m.id;
                      const mastery = mapMastery[m.id];
                      const stars = mastery?.stars ?? 0;
                      const wins = mastery?.wins ?? 0;
                      const fastestWinSec = mastery?.fastestWinSec ?? null;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => handleSelectMap(m.id)}
                          className={`px-card flex flex-col justify-between gap-1 px-2 py-1.5 text-left transition [@media(max-height:460px)]:gap-0.5 [@media(max-height:460px)]:py-1 ${
                            active
                              ? '!border-emerald-400 brightness-115'
                              : '!border-white/25 hover:!border-violet-300/70 hover:brightness-108'
                          }`}
                        >
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center justify-between gap-1">
                              <span
                                className={`inline-flex shrink-0 items-center rounded-[2px] border border-[var(--px-ink)] px-1.5 py-0.5 text-[10.5px] font-black leading-none ${
                                  active
                                    ? 'bg-emerald-400 text-slate-950'
                                    : 'bg-[var(--px-badge-bg)] text-violet-200'
                                }`}
                              >
                                {active ? (
                                  <span className="inline-flex items-center gap-0.5">
                                    <PixelUiIcon name="check" size={10} />
                                    <span>已选 · {m.badge}</span>
                                  </span>
                                ) : (
                                  m.badge
                                )}
                              </span>
                              <span className="shrink-0 font-mono text-[10.5px] font-bold text-slate-300">
                                {m.roomCount}间
                              </span>
                            </div>
                            <div className="flex items-center gap-1 text-xs leading-tight font-black text-white">
                              <span className="shrink-0">
                                <PixelUiIcon name="map" size={13} />
                              </span>
                              <span className="min-w-0 truncate">{m.name}</span>
                            </div>
                            <div className="text-[11px] leading-snug text-slate-200 [@media(max-height:460px)]:hidden">
                              {m.subtitle}
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-1 border-t border-white/10 pt-0.5 text-[10.5px] font-bold tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <span
                                className="inline-flex items-center gap-0.5 tracking-tight"
                                aria-label={`地图精通 ${stars}/3 星`}
                              >
                                {[1, 2, 3].map((pip) => (
                                  <span
                                    key={pip}
                                    className={
                                      pip <= stars ? 'text-amber-300' : 'text-slate-400'
                                    }
                                  >
                                    ★
                                  </span>
                                ))}
                              </span>
                              <span className={wins > 0 ? 'text-emerald-200' : 'text-slate-200'}>
                                {wins > 0 ? `胜 ${wins} 局` : '待首胜'}
                              </span>
                            </span>
                            <span
                              className={`font-mono ${
                                fastestWinSec !== null
                                  ? 'text-amber-200'
                                  : 'text-slate-300'
                              }`}
                            >
                              {fastestWinSec !== null
                                ? `最快 ${formatMasteryTime(fastestWinSec)}`
                                : '最快 --:--'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-1.5 grid grid-cols-1 gap-1.5 min-[480px]:grid-cols-3 [@media(max-height:460px)]:mt-1 [@media(max-height:460px)]:gap-1">
                  <button
                    type="button"
                    onClick={() => startGame('classic')}
                    className="px-card flex flex-col justify-between !border-emerald-400 !bg-emerald-950/75 px-2.5 py-1.5 text-left transition hover:-translate-y-0.5 hover:brightness-115 [@media(max-height:460px)]:px-2 [@media(max-height:460px)]:py-1"
                  >
                    <div className="flex items-center justify-between gap-1.5 [@media(max-height:460px)]:gap-1">
                      <div className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-black text-emerald-200 sm:text-[13px] [@media(max-height:460px)]:gap-1 [@media(max-height:460px)]:text-[11px]">
                        <PixelUiIcon name="shield" size={14} />
                        <span>开始 · 经典防守</span>
                      </div>
                      <span className="shrink-0 whitespace-nowrap border border-emerald-300/70 bg-emerald-500/25 px-1.5 py-0.5 text-[10px] leading-none font-black text-emerald-100 [@media(max-height:460px)]:px-1 [@media(max-height:460px)]:text-[10px]">
                        推荐开局
                      </span>
                    </div>
                    <div className="mt-0.5 line-clamp-2 text-[10.5px] leading-tight font-bold text-emerald-100/85 [@media(max-height:460px)]:hidden">
                      坚守 3 分钟到天亮或反杀猛鬼，与 6 名舍友并肩守夜
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => startGame('endless')}
                    className="px-card flex flex-col justify-between !border-fuchsia-400 !bg-fuchsia-950/70 px-2.5 py-1.5 text-left transition hover:-translate-y-0.5 hover:brightness-115 [@media(max-height:460px)]:px-2 [@media(max-height:460px)]:py-1"
                  >
                    <div className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-black text-fuchsia-200 sm:text-[13px] [@media(max-height:460px)]:text-[11px]">
                      <PixelUiIcon name="sword" size={14} />
                      <span>无尽狂潮</span>
                    </div>
                    <div className="mt-0.5 line-clamp-2 text-[10.5px] leading-tight font-bold text-fuchsia-100/85 [@media(max-height:460px)]:hidden">
                      逐波迎战狂潮猛鬼，极限塔防爽刷蜜罐币
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => startGame('hunter')}
                    className="px-card flex flex-col justify-between !border-rose-400 !bg-rose-950/80 px-2.5 py-1.5 text-left transition hover:-translate-y-0.5 hover:brightness-115 [@media(max-height:460px)]:px-2 [@media(max-height:460px)]:py-1"
                  >
                    <div className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-black text-rose-200 sm:text-[13px] [@media(max-height:460px)]:text-[11px]">
                      <PixelUiIcon name="skull" size={14} />
                      <span>猎梦者模式</span>
                    </div>
                    <div className="mt-0.5 line-clamp-2 text-[10.5px] leading-tight font-bold text-rose-100/85 [@media(max-height:460px)]:hidden">
                      扮演猛鬼释放 Q/E/R 技能，天亮前攻破全部 7 间宿舍
                    </div>
                  </button>
                </div>
              </div>

              <div className="relative z-10 flex shrink-0 flex-wrap items-center justify-center gap-1.5 border-t-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3 py-1.5 sm:gap-2 [@media(max-height:460px)]:py-1">
                <button
                  type="button"
                  onClick={() => {
                    setShopTab('perks');
                    setShopOpen(true);
                  }}
                  className="px-btn px-btn-accent !min-h-[28px] !py-1 text-xs"
                >
                  <PixelUiIcon name="honey" size={13} />
                  蜜罐商店
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShopTab('skins');
                    setShopOpen(true);
                  }}
                  className="px-btn !min-h-[28px] !py-1 text-xs"
                >
                  <PixelUiIcon name="dressup" size={13} />
                  <span>皮肤 ({shop.ownedSkins.length}/{DORM_SKINS.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCodexOpen(true)}
                  className="px-btn !min-h-[28px] !py-1 text-xs"
                >
                  <PixelUiIcon name="book" size={13} />
                  建筑百科
                </button>
                <button
                  type="button"
                  onClick={handleExitToCabin}
                  className="px-btn !min-h-[28px] !py-1 text-xs"
                >
                  <PixelUiIcon name="hall" size={13} />
                  返回
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Victory / Defeat Overlay */}
        {(hud.phase === 'victory' || hud.phase === 'defeat') && (
          <div className="safe-modal-pad absolute inset-0 z-30 flex items-center justify-center overflow-y-auto bg-[#06050c]/80">
            <div
              role="dialog"
              aria-modal="true"
              aria-label={hud.phase === 'victory' ? '守夜胜利结算' : '守夜失败结算'}
              data-no-fullscreen="true"
              data-gamepad-scope="modal"
              className="px-modal my-auto max-h-[calc(100%-12px)] w-full max-w-md text-center"
            >
              <div className="px-modal-head flex-nowrap justify-center py-2">
                <h3 className="flex items-center justify-center gap-1.5 text-base font-black text-[var(--px-head-fg)]">
                  <PixelUiIcon
                    name={hud.phase === 'victory' ? 'trophy' : 'skull'}
                    size={18}
                  />
                  {isHunterMode
                    ? hud.phase === 'victory'
                      ? '猎梦大捷！'
                      : '猎梦失败…'
                    : hud.phase === 'victory'
                      ? '守夜大捷！'
                      : '宿舍失守…'}
                </h3>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-4 [@media(max-height:460px)]:p-2.5">
                <div className="flex items-center justify-center gap-3 [@media(max-height:460px)]:hidden">
                  {isHunterMode ? (
                    hud.phase === 'victory' ? (
                      <>
                        <PixelUiIcon name="skull" size={38} />
                        <PixelUiIcon name="trophy" size={38} />
                      </>
                    ) : (
                      <>
                        <PixelUiIcon name="sun" size={38} />
                        <PixelUiIcon name="skull" size={38} />
                      </>
                    )
                  ) : hud.phase === 'victory' ? (
                    <>
                      <PixelUiIcon name="sun" size={38} />
                      <PixelUiIcon name="trophy" size={38} />
                    </>
                  ) : (
                    <>
                      <PixelUiIcon name="skull" size={38} />
                      <PixelUiIcon name="warning" size={38} />
                    </>
                  )}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--px-fg)]/90">
                  {stripLyingFlatUiEmoji(hud.victoryReason)}
                </p>

                {/* 3-Chip Tactical Match Summary */}
                {(() => {
                  const sMin = Math.floor(hud.elapsedNightSec / 60);
                  const sSec = hud.elapsedNightSec % 60;
                  const survivalText = `${String(sMin).padStart(2, '0')}:${String(sSec).padStart(2, '0')}`;
                  return (
                    <div className="mt-3 grid grid-cols-3 gap-1.5 text-center [@media(max-height:460px)]:mt-2">
                      <div className="px-card flex flex-col items-center gap-0.5 px-2 py-1.5">
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[var(--px-muted)]">
                          <PixelUiIcon name="clock" size={11} />
                          <span>生存时间</span>
                        </span>
                        <span className="font-mono text-xs font-black tabular-nums text-cyan-200">
                          {survivalText}
                        </span>
                      </div>
                      <div className="px-card flex flex-col items-center gap-0.5 px-2 py-1.5">
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[var(--px-muted)]">
                          <PixelUiIcon name={isHunterMode ? 'skull' : 'door'} size={11} />
                          <span>{isHunterMode ? '最高等级/破门' : '最高床&门等级'}</span>
                        </span>
                        <span className="font-mono text-xs font-black tabular-nums text-amber-200">
                          {isHunterMode
                            ? `Lv.${hud.hunterLevel} · ${hud.breachedRooms}/7`
                            : `Lv.${hud.peakBedLevel} / Lv.${hud.peakDoorLevel}`}
                        </span>
                      </div>
                      <div className="px-card flex flex-col items-center gap-0.5 px-2 py-1.5">
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[var(--px-muted)]">
                          <PixelUiIcon name="sword" size={11} />
                          <span>累计输出</span>
                        </span>
                        <span className="font-mono text-xs font-black tabular-nums text-rose-200">
                          {hud.totalPlayerDamage.toLocaleString()}
                        </span>
                      </div>
                    </div>
                  );
                })()}

                <div className="px-plate mt-3 text-xs text-amber-200">
                  <PixelUiIcon name="honey" size={14} />
                  {hud.rewardHoney > 0 ? (
                    <span>本局 +{hud.rewardHoney} 蜜罐币（当前 {shop.honeyCoins}）</span>
                  ) : (
                    <span>
                      本局 +0 蜜罐币（{isHunterMode ? '需破门或造成足够输出' : '需坚守满 15 秒'}方可获得奖励 · 当前 {shop.honeyCoins}）
                    </span>
                  )}
                </div>
                <div className="mt-5 flex flex-wrap justify-center gap-2 [@media(max-height:460px)]:mt-2">
                  <button
                    type="button"
                    onClick={() => startGame(hud.mode)}
                    title="快捷键 [Enter] 或 [R] 立即再来一局"
                    className="px-btn px-btn-accent px-5 py-2 text-xs"
                  >
                    <span>再来一局</span>
                    <span className="hidden rounded-[2px] border border-slate-950/35 bg-slate-950/20 px-1 py-[1px] text-[11px] font-black text-slate-950 md:inline [@media(pointer:coarse)]:hidden">
                      [Enter/R]
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      lyingFlatBgm.stop(0.3);
                      kbDirKeysRef.current.clear();
                      clearTouchMovementKeys();
                      clearGamepadMovementKeys();
                      resetPixelFx();
                      simRef.current = createFreshSimulation(
                        characterRef.current,
                        shopRef.current,
                        hud.mode,
                        'lobby',
                        selectedMapIdRef.current
                      );
                      syncHudNow();
                    }}
                    className="px-btn px-4 py-2 text-xs"
                  >
                    回大厅强化
                  </button>
                  <button
                    type="button"
                    onClick={handleExitToCabin}
                    className="px-btn px-4 py-2 text-xs"
                  >
                    回小屋
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Honey Coin Permanent Shop & Dormitory Skins Modal */}
        {shopOpen && (
          <div
            ref={shopDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="蜜罐币商店"
            className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#06050c]/82"
            onMouseDown={(e) => {
              shopBackdropDownRef.current =
                e.button === 0 &&
                e.target === e.currentTarget &&
                !e.currentTarget.querySelector('.px-modal[data-px-fullscreen="true"]');
            }}
            onClick={(e) => {
              const shouldClose = shopBackdropDownRef.current;
              shopBackdropDownRef.current = false;
              if (
                shouldClose &&
                e.target === e.currentTarget &&
                !e.currentTarget.querySelector('.px-modal[data-px-fullscreen="true"]')
              ) {
                setShopOpen(false);
              }
            }}
          >
            <div
              className="px-modal my-auto max-h-[calc(100%-16px)] w-full max-w-4xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="px-modal-head flex-nowrap px-4 py-2">
                <div className="flex min-w-0 items-center gap-2">
                  <PixelUiIcon name="honey" size={18} />
                  <h3 className="truncate text-base font-black tracking-wide text-[var(--px-head-fg)]">
                    蜜罐币商店 · 强化与皮肤
                  </h3>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="px-plate text-xs text-amber-200">
                    <PixelUiIcon name="honey" size={14} />
                    {shop.honeyCoins}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShopOpen(false)}
                    aria-label="关闭商店"
                    className="px-close"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Modal Tabs */}
              <div role="tablist" className="flex flex-wrap items-center gap-2 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-4 py-1.5">
                <button
                  type="button"
                  role="tab"
                  aria-selected={shopTab === 'perks'}
                  data-active={shopTab === 'perks' ? 'true' : undefined}
                  onClick={() => setShopTab('perks')}
                  className={`px-btn ${shopTab === 'perks' ? 'px-btn-accent' : ''}`}
                >
                  <PixelUiIcon name="settings" size={14} />
                  <span>永久强化 ({HONEY_SHOP_UPGRADES.length})</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={shopTab === 'skins'}
                  data-active={shopTab === 'skins' ? 'true' : undefined}
                  onClick={() => setShopTab('skins')}
                  className={`px-btn ${shopTab === 'skins' ? 'px-btn-accent' : ''}`}
                >
                  <PixelUiIcon name="dressup" size={14} />
                  <span>宿舍皮肤 ({shop.ownedSkins.length}/{DORM_SKINS.length})</span>
                </button>
              </div>

              {/* Scrollable Content */}
              <div className="min-h-0 flex-1 overflow-y-auto p-2.5 sm:p-3">
                {shopTab === 'perks' && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {HONEY_SHOP_UPGRADES.map((u) => {
                      const lv = shop[u.key];
                      const cost = getHoneyUpgradeCost(u, lv);
                      const canBuy = cost !== null && shop.honeyCoins >= cost;
                      const isNewPerk = u.key === 'startPowerLv' || u.key === 'firstShieldLv';
                      const curBonusNode: React.ReactNode =
                        u.key === 'startGoldLv' ? (
                          <span className="inline-flex items-center gap-1">
                            <span>当前：开局 +{lv * 25}</span>
                            <PixelUiIcon name="coin" size={11} />
                          </span>
                        ) : u.key === 'doorArmorLv' ? (
                          `当前：房门血量 +${lv * 10}%`
                        ) : u.key === 'turretHasteLv' ? (
                          `当前：炮台射速 +${lv * 6}%`
                        ) : u.key === 'powerBoostLv' ? (
                          `当前：发电速率 +${lv * 12}%`
                        ) : u.key === 'startPowerLv' ? (
                          <span className="inline-flex items-center gap-1">
                            <span>当前：开局附赠 +{lv * 4}</span>
                            <PixelUiIcon name="sparkle" size={11} />
                          </span>
                        ) : lv > 0 ? (
                          `当前：首次<40%门血触发 ${(getFirstShieldDurationMs(lv) / 1000).toFixed(1)}s 无敌`
                        ) : (
                          '当前：未解锁（Lv.1 起 2.5s 无敌）'
                        );
                      return (
                        <div
                          key={u.key}
                          className={`px-card flex flex-col justify-between p-2.5 ${
                            isNewPerk ? '!border-sky-400/70' : ''
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1.5 text-xs font-black text-white">
                              <span className="flex min-w-0 items-center gap-1">
                                <PixelUiIcon
                                  name={
                                    u.key === 'startGoldLv'
                                      ? 'coin'
                                      : u.key === 'doorArmorLv'
                                        ? 'shield'
                                        : u.key === 'turretHasteLv'
                                          ? 'sword'
                                          : u.key === 'powerBoostLv' || u.key === 'startPowerLv'
                                            ? 'sparkle'
                                            : 'crown'
                                  }
                                  size={14}
                                />
                                <span className="truncate">{u.name}</span>
                                {isNewPerk && (
                                  <span className="px-plate shrink-0 text-[11px] text-sky-200">
                                    新天赋
                                  </span>
                                )}
                              </span>
                              <span className="px-plate shrink-0 font-mono text-[10px] text-amber-300">
                                Lv.{lv}/{u.maxLevel}
                              </span>
                            </div>
                            <p className="mt-1 text-[10px] leading-snug text-[var(--px-fg)]/85">
                              {u.description}
                            </p>
                            <div className="mt-1.5 rounded-[2px] border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                              {curBonusNode}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleBuyHoneyUpgrade(u.key)}
                            disabled={!canBuy}
                            className={`px-btn mt-2 w-full py-1 text-xs ${
                              cost === null
                                ? '!text-emerald-200 opacity-85'
                                : canBuy
                                  ? 'px-btn-accent'
                                  : 'opacity-55'
                            }`}
                          >
                            {cost !== null ? (
                              <span className="inline-flex items-center gap-1">
                                <span>花费 {cost}</span>
                                <PixelUiIcon name="honey" size={12} />
                                <span>升级至 Lv.{lv + 1}</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1">
                                <PixelUiIcon name="sparkle" size={12} />
                                <span>已满级</span>
                              </span>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {shopTab === 'skins' && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {DORM_SKINS.map((skin) => {
                      const owned = shop.ownedSkins.includes(skin.id);
                      const equipped = shop.equippedSkin === skin.id;
                      const canBuy = !owned && shop.honeyCoins >= skin.cost;
                      return (
                        <div
                          key={skin.id}
                          className={`px-card flex flex-col justify-between p-2.5 ${
                            equipped ? '!border-emerald-400 brightness-110' : ''
                          }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="flex h-8 w-8 items-center justify-center rounded-[2px] border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)]">
                                  <PixelUiIcon name="decor" size={18} />
                                </span>
                                <div>
                                  <div className="flex items-center gap-1.5 text-xs font-black text-white sm:text-sm">
                                    <span>{skin.name}</span>
                                  </div>
                                  <div className="text-[10px] font-bold text-[var(--px-muted)]">
                                    {skin.tagline}
                                  </div>
                                </div>
                              </div>
                              <span
                                className={`px-plate shrink-0 text-[10px] ${
                                  equipped
                                    ? 'border-emerald-400 text-emerald-200'
                                    : owned
                                      ? 'text-violet-200'
                                      : 'text-amber-200'
                                }`}
                              >
                                {equipped ? (
                                  <span className="inline-flex items-center gap-0.5">
                                    <PixelUiIcon name="check" size={10} />
                                    <span>已装备</span>
                                  </span>
                                ) : owned ? (
                                  '已拥有'
                                ) : (
                                  <span className="inline-flex items-center gap-0.5">
                                    <span>{skin.cost}</span>
                                    <PixelUiIcon name="honey" size={10} />
                                  </span>
                                )}
                              </span>
                            </div>

                            <p className="mt-1.5 text-[10px] leading-snug text-[var(--px-fg)]/85">
                              {skin.description}
                            </p>

                            {/* Door / Bed / Turret palette swatches */}
                            <div className="mt-1.5 flex items-center gap-2 rounded-[2px] border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-2 py-1 text-[10px] font-bold text-[var(--px-fg)]">
                              <span className="text-[var(--px-muted)]">涂装：</span>
                              <span className="inline-flex items-center gap-1">
                                <i
                                  className="inline-block h-2.5 w-2.5 rounded-[1px] border border-white/40"
                                  style={{ backgroundColor: skin.previewColors[0] }}
                                />
                                房门
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <i
                                  className="inline-block h-2.5 w-2.5 rounded-[1px] border border-white/40"
                                  style={{ backgroundColor: skin.previewColors[1] }}
                                />
                                床饰
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <i
                                  className="inline-block h-2.5 w-2.5 rounded-[1px] border border-white/40"
                                  style={{ backgroundColor: skin.previewColors[2] }}
                                />
                                炮台
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleBuyOrEquipSkin(skin.id)}
                            disabled={equipped || (!owned && !canBuy)}
                            className={`px-btn mt-2 w-full py-1 text-xs ${
                              equipped
                                ? '!text-emerald-200 opacity-85'
                                : owned || canBuy
                                  ? 'px-btn-accent'
                                  : 'opacity-55'
                            }`}
                          >
                            {equipped ? (
                              <span className="inline-flex items-center gap-1">
                                <PixelUiIcon name="check" size={12} />
                                <span>当前已装备</span>
                              </span>
                            ) : owned ? (
                              <span className="inline-flex items-center gap-1">
                                <PixelUiIcon name="decor" size={12} />
                                <span>立即装备</span>
                              </span>
                            ) : canBuy ? (
                              <span className="inline-flex items-center gap-1">
                                <PixelUiIcon name="honey" size={12} />
                                <span>花费 {skin.cost} 购买并装备</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1">
                                <span>蜜罐币不足（需 {skin.cost}</span>
                                <PixelUiIcon name="honey" size={11} />
                                <span>）</span>
                              </span>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Interactive Dormitory Buildings & Dream Hunter Encyclopedia Modal */}
        {codexOpen && (
          <div
            ref={codexDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="宿舍建筑与猎梦者百科"
            className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#06050c]/82"
            onMouseDown={(e) => {
              codexBackdropDownRef.current =
                e.button === 0 &&
                e.target === e.currentTarget &&
                !e.currentTarget.querySelector('.px-modal[data-px-fullscreen="true"]');
            }}
            onClick={(e) => {
              const shouldClose = codexBackdropDownRef.current;
              codexBackdropDownRef.current = false;
              if (
                shouldClose &&
                e.target === e.currentTarget &&
                !e.currentTarget.querySelector('.px-modal[data-px-fullscreen="true"]')
              ) {
                setCodexOpen(false);
              }
            }}
          >
            <div
              className="px-modal my-auto max-h-[calc(100%-16px)] w-full max-w-5xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="px-modal-head flex-nowrap px-4 py-2">
                <div className="flex min-w-0 items-center gap-2">
                  <PixelUiIcon name="book" size={18} />
                  <h3 className="truncate text-base font-black tracking-wide text-[var(--px-head-fg)]">
                    宿舍建筑与猎梦者百科
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setCodexOpen(false)}
                  aria-label="关闭百科"
                  className="px-close shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Modal Tabs */}
              <div role="tablist" className="flex flex-wrap items-center gap-1.5 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-4 py-1.5">
                <button
                  type="button"
                  role="tab"
                  aria-selected={codexTab === 'buildings'}
                  data-active={codexTab === 'buildings' ? 'true' : undefined}
                  onClick={() => setCodexTab('buildings')}
                  className={`px-btn ${codexTab === 'buildings' ? 'px-btn-accent' : ''}`}
                >
                  <PixelUiIcon name="decor" size={14} />
                  <span>{BUILD_MENU_ORDER.length}大建筑</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={codexTab === 'progression'}
                  data-active={codexTab === 'progression' ? 'true' : undefined}
                  onClick={() => setCodexTab('progression')}
                  className={`px-btn ${codexTab === 'progression' ? 'px-btn-accent' : ''}`}
                >
                  <PixelUiIcon name="door" size={14} />
                  <span>床铺 &amp; 房门 (Lv.1~12)</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={codexTab === 'hunter'}
                  data-active={codexTab === 'hunter' ? 'true' : undefined}
                  onClick={() => setCodexTab('hunter')}
                  className={`px-btn ${codexTab === 'hunter' ? 'px-btn-accent' : ''}`}
                >
                  <PixelUiIcon name="skull" size={14} />
                  <span>猎梦者档案</span>
                </button>
              </div>

              {/* Scrollable Content Body */}
              <div className="min-h-0 flex-1 overflow-y-auto p-2.5 sm:p-3">
                {codexTab === 'buildings' && (
                  <div className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-3">
                    {BUILD_MENU_ORDER.map((kind) => {
                      const tip = BUILDING_CODEX_TIPS[kind];
                      if (kind === 'turret') {
                        const lv1 = TURRET_LEVELS[0];
                        const lvMax = TURRET_LEVELS[TURRET_LEVELS.length - 1];
                        return (
                          <div key={kind} className="px-card p-2">
                            <div className="flex items-start justify-between gap-1.5">
                              <div className="flex items-center gap-1.5">
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)]">
                                  <PixelUiIcon name={BUILDING_UI_ICONS.turret} size={16} />
                                </span>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1 text-xs font-black text-white">
                                    <span>防御炮台</span>
                                    <span className="rounded-[2px] bg-rose-500/25 px-1 py-[1px] text-[11px] font-bold text-rose-200">
                                      Lv.1~{MAX_TURRET_LEVEL}
                                    </span>
                                  </div>
                                  <div className="truncate text-[11px] font-semibold text-[var(--px-muted)]">
                                    {lv1.name} → {lvMax.name}
                                  </div>
                                </div>
                              </div>
                              <div className="shrink-0 text-right text-[10px] font-black text-amber-300">
                                <div className="inline-flex items-center justify-end gap-0.5">
                                  <span>{lv1.costGold}</span>
                                  <PixelUiIcon name="coin" size={10} />
                                </div>
                                <div className="flex items-center justify-end gap-0.5 text-[11px] text-sky-300">
                                  <span>Lv.5+需</span>
                                  <PixelUiIcon name="sparkle" size={8} />
                                </div>
                              </div>
                            </div>
                            <div className="mt-1.5 flex flex-wrap gap-1 text-[11px] font-bold">
                              <span className="px-plate text-[11px] text-amber-200">
                                伤害 {lv1.damage}→{lvMax.damage}
                              </span>
                              <span className="px-plate text-[11px] text-emerald-200">
                                DPS {lv1.dps}→{lvMax.dps}
                              </span>
                              <span className="px-plate text-[11px] text-sky-200">
                                射程 {lv1.rangeTiles}→{lvMax.rangeTiles}格
                              </span>
                            </div>
                            <p className="mt-1.5 flex items-start gap-1 rounded-[2px] border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-2 py-1 text-[11px] leading-snug text-[var(--px-fg)]/85">
                              <PixelUiIcon name="guide" size={10} className="mt-0.5 shrink-0" />
                              <span>{tip}</span>
                            </p>
                          </div>
                        );
                      }

                      if (kind === 'console') {
                        const lv1 = CONSOLE_LEVELS[0];
                        const lvMax = CONSOLE_LEVELS[CONSOLE_LEVELS.length - 1];
                        return (
                          <div key={kind} className="px-card p-2">
                            <div className="flex items-start justify-between gap-1.5">
                              <div className="flex items-center gap-1.5">
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)]">
                                  <PixelUiIcon name={BUILDING_UI_ICONS.console} size={16} />
                                </span>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1 text-xs font-black text-white">
                                    <span>游戏机</span>
                                    <span className="rounded-[2px] bg-sky-500/25 px-1 py-[1px] text-[11px] font-bold text-sky-200">
                                      Lv.1~{MAX_CONSOLE_LEVEL}
                                    </span>
                                  </div>
                                  <div className="truncate text-[11px] font-semibold text-[var(--px-muted)]">
                                    {lv1.name} → {lvMax.name}
                                  </div>
                                </div>
                              </div>
                              <div className="shrink-0 text-right text-[10px] font-black text-amber-300">
                                <div className="inline-flex items-center justify-end gap-0.5">
                                  <span>{lv1.costGold}</span>
                                  <PixelUiIcon name="coin" size={10} />
                                </div>
                                <div className="flex items-center justify-end gap-0.5 text-[11px] text-sky-300">
                                  <span>Lv.3+需</span>
                                  <PixelUiIcon name="sparkle" size={8} />
                                </div>
                              </div>
                            </div>
                            <div className="mt-1.5 flex flex-wrap gap-1 text-[11px] font-bold">
                              <span className="px-plate inline-flex items-center gap-0.5 text-[11px] text-sky-200">
                                <span>发电 +{lv1.powerPerSec}→+{lvMax.powerPerSec}</span>
                                <PixelUiIcon name="sparkle" size={9} />
                                <span>/s</span>
                              </span>
                              <span className="px-plate text-[11px] text-violet-200">
                                无上限
                              </span>
                            </div>
                            <p className="mt-1.5 flex items-start gap-1 rounded-[2px] border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-2 py-1 text-[11px] leading-snug text-[var(--px-fg)]/85">
                              <PixelUiIcon name="guide" size={10} className="mt-0.5 shrink-0" />
                              <span>{tip}</span>
                            </p>
                          </div>
                        );
                      }

                      const sp = SPECIAL_BUILDINGS[kind];
                      const catLabel =
                        sp.category === 'economy'
                          ? '经济增产'
                          : sp.category === 'defense'
                            ? '防线守御'
                            : sp.category === 'offense'
                              ? '特种塔防'
                              : '辅助控场';
                      const catCls =
                        sp.category === 'economy'
                          ? 'bg-amber-500/25 text-amber-200'
                          : sp.category === 'defense'
                            ? 'bg-emerald-500/25 text-emerald-200'
                            : sp.category === 'offense'
                              ? 'bg-rose-500/25 text-rose-200'
                              : 'bg-cyan-500/25 text-cyan-200';

                      const statChips: string[] = [];
                      if (sp.repairPctPerSec) statChips.push(`修门 +${Math.round(sp.repairPctPerSec * 100)}%/s·级`);
                      if (sp.goldPerHit) statChips.push(`命中 +${sp.goldPerHit}G·级`);
                      if (sp.reflectPct) statChips.push(`反伤 (${Math.round(sp.reflectPct * 100)}%+${sp.reflectFlatDamage ?? 0})×级`);
                      if (sp.atkSlowPct) statChips.push(`降攻速 -${Math.round(sp.atkSlowPct * 100)}%`);
                      if (kind === 'fridge') statChips.push('全房光环');
                      if (kind === 'koiBell') statChips.push('全房攻速 +16%');
                      if (sp.goldPerSecByLevel) statChips.push(`产金 ${sp.goldPerSecByLevel.join('/')}G/s`);
                      if (sp.shieldDurationMs) statChips.push(`<30%HP ${(sp.shieldDurationMs / 1000).toFixed(0)}s无敌`);
                      if (sp.damage) statChips.push(`伤 ${sp.damage}×级`);
                      if (sp.moveSlowPct) statChips.push(`移速 -${Math.round(sp.moveSlowPct * 100)}%`);
                      if (sp.pctMaxHpDamage) statChips.push(`+${(sp.pctMaxHpDamage * 100).toFixed(1)}%最大生命`);
                      if (sp.knockbackPx) statChips.push(`击退 ${sp.knockbackPx}px`);
                      if (sp.rangeTiles && kind !== 'fridge') statChips.push(`${sp.rangeTiles}格`);
                      if (sp.cooldownMs)
                        statChips.push(
                          `${(sp.cooldownMs / 1000).toFixed(sp.cooldownMs % 1000 === 0 ? 0 : sp.cooldownMs < 2000 ? 2 : 1)}s`
                        );

                      return (
                        <div key={kind} className="px-card p-2">
                          <div className="flex items-start justify-between gap-1.5">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] border-2"
                                style={{
                                  borderColor: sp.accentColor,
                                  backgroundColor: `${sp.accentColor}22`,
                                }}
                              >
                                <PixelUiIcon name={BUILDING_UI_ICONS[kind]} size={16} />
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1 text-xs font-black text-white">
                                  <span>{sp.name}</span>
                                  <span className={`rounded-[2px] px-1 py-[1px] text-[11px] font-bold ${catCls}`}>
                                    {catLabel}
                                  </span>
                                </div>
                                <div className="truncate text-[11px] font-semibold text-[var(--px-muted)]">
                                  {sp.description}
                                </div>
                              </div>
                            </div>
                            <div className="shrink-0 text-right text-[11px] font-black">
                              <div className="inline-flex items-center justify-end gap-0.5 text-amber-300">
                                <span>{sp.costGold}</span>
                                <PixelUiIcon name="coin" size={9} />
                                {sp.costPower > 0 && (
                                  <>
                                    <span>+{sp.costPower}</span>
                                    <PixelUiIcon name="sparkle" size={9} />
                                  </>
                                )}
                              </div>
                              <div className="text-[11px] text-[var(--px-muted)]">
                                上限{sp.maxPerRoom} · Lv.{sp.maxLevel}
                              </div>
                            </div>
                          </div>
                          <div className="mt-1.5 flex flex-wrap gap-1 text-[11px] font-bold">
                            {statChips.map((chip) => (
                              <span key={chip} className="px-plate text-[11px]">
                                {chip}
                              </span>
                            ))}
                          </div>
                          <p className="mt-1.5 flex items-start gap-1 rounded-[2px] border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-2 py-1 text-[11px] leading-snug text-[var(--px-fg)]/85">
                            <PixelUiIcon name="guide" size={10} className="mt-0.5 shrink-0" />
                            <span>{tip}</span>
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {codexTab === 'progression' && (
                  <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
                    {/* 12 Bed Levels */}
                    <div className="px-card p-2">
                      <div className="mb-1.5 flex items-center justify-between">
                        <h4 className="inline-flex items-center gap-1.5 text-xs font-black text-amber-200">
                          <PixelUiIcon name="coin" size={13} />
                          <span>床铺成长（Lv.1 → Lv.{MAX_BED_LEVEL}）</span>
                        </h4>
                        <span className="px-plate inline-flex items-center gap-0.5 text-[11px] text-amber-300">
                          <span>Lv.7+ 需</span>
                          <PixelUiIcon name="sparkle" size={9} />
                        </span>
                      </div>
                      <div className="space-y-0.5">
                        {BED_LEVELS.map((bed) => (
                          <div
                            key={bed.level}
                            className="flex items-center justify-between rounded-[2px] border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-2 py-0.5 text-[10px]"
                          >
                            <div className="flex items-center gap-1.5 font-black text-white">
                              <PixelUiIcon name="star" size={11} />
                              <span className="text-amber-300">Lv.{bed.level}</span>
                              <span>{bed.name}</span>
                            </div>
                            <div className="flex items-center gap-2 font-bold">
                              <span className="inline-flex items-center gap-0.5 text-emerald-300">
                                <span>+{bed.goldPerSec}</span>
                                <PixelUiIcon name="coin" size={9} />
                                <span>/s</span>
                              </span>
                              <span className="inline-flex w-24 items-center justify-end gap-0.5 text-[10px] text-[var(--px-muted)]">
                                {bed.level === 1 ? (
                                  '初始免费'
                                ) : (
                                  <>
                                    <span>{bed.costGold}</span>
                                    <PixelUiIcon name="coin" size={9} />
                                    {bed.costPower > 0 && (
                                      <>
                                        <span>+{bed.costPower}</span>
                                        <PixelUiIcon name="sparkle" size={9} />
                                      </>
                                    )}
                                  </>
                                )}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* 12 Door Levels */}
                    <div className="px-card p-2">
                      <div className="mb-1.5 flex items-center justify-between">
                        <h4 className="inline-flex items-center gap-1.5 text-xs font-black text-sky-200">
                          <PixelUiIcon name="door" size={13} />
                          <span>房门防御（Lv.1 → Lv.{MAX_DOOR_LEVEL}）</span>
                        </h4>
                        <span className="px-plate text-[11px] text-sky-300">
                          升级瞬回满血
                        </span>
                      </div>
                      <div className="space-y-0.5">
                        {DOOR_LEVELS.map((door) => (
                          <div
                            key={door.level}
                            className="flex items-center justify-between rounded-[2px] border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-2 py-0.5 text-[10px]"
                          >
                            <div className="flex items-center gap-1.5 font-black text-white">
                              <span
                                className="inline-block h-3 w-3 rounded-[1px] border border-white/40"
                                style={{ backgroundColor: door.palette[1] }}
                              />
                              <span className="text-sky-300">Lv.{door.level}</span>
                              <span>{door.name}</span>
                            </div>
                            <div className="flex items-center gap-2 font-bold">
                              <span className="text-rose-300">HP {door.maxHp.toLocaleString()}</span>
                              <span className="inline-flex w-24 items-center justify-end gap-0.5 text-[10px] text-[var(--px-muted)]">
                                {door.level === 1 ? (
                                  '初始免费'
                                ) : (
                                  <>
                                    <span>{door.costGold}</span>
                                    <PixelUiIcon name="coin" size={9} />
                                    {door.costPower > 0 && (
                                      <>
                                        <span>+{door.costPower}</span>
                                        <PixelUiIcon name="sparkle" size={9} />
                                      </>
                                    )}
                                  </>
                                )}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {codexTab === 'hunter' && (
                  <div className="space-y-2.5">
                    {/* Dream Hunter 4 Signature Skills */}
                    <div>
                      <h4 className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-black text-rose-200">
                        <PixelUiIcon name="skull" size={14} />
                        <span>暗影猎梦者 · 四大核心技能</span>
                      </h4>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                        {HUNTER_CODEX_SKILLS.map((sk) => (
                          <div key={sk.name} className={`px-card flex flex-col justify-between p-2 ${sk.accent}`}>
                            <div>
                              <div className="flex items-center justify-between gap-1">
                                <div className="flex items-center gap-1 text-xs font-black">
                                  <PixelUiIcon name={sk.icon} size={14} />
                                  <span>{sk.name}</span>
                                </div>
                                <span className="px-plate text-[11px]">
                                  {sk.hotkey}
                                </span>
                              </div>
                              <div className="mt-0.5 text-[11px] font-bold opacity-85">{sk.cd}</div>
                              <p className="mt-1 text-[10px] leading-snug opacity-95">{sk.desc}</p>
                            </div>
                            <p className="mt-1.5 flex items-start gap-1 rounded-[2px] border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-1 text-[11px] leading-snug text-[var(--px-fg)]">
                              <PixelUiIcon name="sword" size={10} className="mt-0.5 shrink-0" />
                              <span>{sk.tip}</span>
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Evolution Table */}
                    <div className="px-card p-2">
                      <div className="mb-1 flex flex-wrap items-center justify-between gap-1">
                        <h4 className="inline-flex items-center gap-1.5 text-xs font-black text-rose-200">
                          <PixelUiIcon name="star" size={13} />
                          <span>猎梦者进化成长曲线</span>
                        </h4>
                        <span className="text-[11px] font-bold text-[var(--px-muted)]">
                          挠门与破门积累 XP 升级回血
                        </span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-[10px]">
                          <thead>
                            <tr className="border-b-2 border-[var(--px-ink)] text-violet-300">
                              <th className="px-2 py-1 font-black">等级</th>
                              <th className="px-2 py-1 font-black">最大生命 HP</th>
                              <th className="px-2 py-1 font-black">单次挠门伤害</th>
                              <th className="px-2 py-1 font-black">攻击间隔</th>
                              <th className="px-2 py-1 font-black">移动速度</th>
                              <th className="px-2 py-1 font-black">升级所需 XP</th>
                            </tr>
                          </thead>
                          <tbody>
                            {HUNTER_MILESTONE_LEVELS.map((lv) => {
                              const st = getHunterLevelStats(lv);
                              return (
                                <tr
                                  key={lv}
                                  className="border-b border-[var(--px-ink)]/60 odd:bg-[var(--px-badge-bg)]/60"
                                >
                                  <td className="px-2 py-0.5 font-black text-rose-300">
                                    Lv.{st.level}
                                    {lv === 5 && (
                                      <span className="ml-1 rounded-[2px] bg-fuchsia-600/40 px-1 py-[1px] text-[11px] text-fuchsia-200">
                                        解锁震慑
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-2 py-0.5 font-bold text-red-200">
                                    {st.maxHp.toLocaleString()}
                                  </td>
                                  <td className="px-2 py-0.5 font-bold text-amber-200">
                                    {st.atkDamage.toLocaleString()}
                                  </td>
                                  <td className="px-2 py-0.5 font-bold text-sky-200">
                                    {(st.atkIntervalMs / 1000).toFixed(2)}s
                                  </td>
                                  <td className="px-2 py-0.5 font-bold text-emerald-200">
                                    {st.speed} px/s
                                  </td>
                                  <td className="px-2 py-0.5 font-bold text-violet-200">
                                    {st.xpToNext.toLocaleString()}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
