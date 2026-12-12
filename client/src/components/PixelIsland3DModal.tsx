import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { ChevronDown, ChevronUp, Compass, MapPin, RotateCcw, Sparkles, X } from 'lucide-react';
import { WORLD_ZONES, type WorldZone } from '../lib/world';
import { soundEngine } from '../lib/sound';
import {
  cycleTownSeason,
  getTownSeasonMeta,
  loadTownSeason,
  type TownSeason,
} from '../lib/townSeason';
import {
  buildOuterArchipelago,
  getOuterArchipelagoMeta,
  type OuterArchipelagoLandmarkId,
} from '../lib/pixelIslandArchipelago3D';

// ---------------------------------------------------------------------------
// Types & Time-of-Day Lighting Presets
// ---------------------------------------------------------------------------

export interface PixelIsland3DModalProps {
  open: boolean;
  currentZone: WorldZone;
  onSelectZone: (zone: WorldZone) => void;
  onClose: () => void;
}

type SkyTimeId = 'day' | 'dusk' | 'night';

type CoreLandmarkZoneId =
  | 'yard'
  | 'pond'
  | 'farm'
  | 'station'
  | 'hotspring'
  | 'market'
  | 'dungeon'
  | 'dorm';

type LandmarkZoneId = CoreLandmarkZoneId | OuterArchipelagoLandmarkId;

type TeleportTabId = 'all' | 'towns' | 'instances' | 'indoor';

interface LandmarkMetaEntry {
  title: string;
  emoji: string;
  subtitle: string;
  accentHex: number;
  beaconPos: readonly [number, number, number];
  ringRadius: number;
  focusTarget?: readonly [number, number, number];
  focusDist?: number;
  purified?: boolean;
}

interface SkyPreset {
  readonly id: SkyTimeId;
  readonly label: string;
  readonly emoji: string;
  readonly bgStyle: string;
  readonly sunColor: number;
  readonly sunIntensity: number;
  readonly sunPos: readonly [number, number, number];
  readonly hemiSky: number;
  readonly hemiGround: number;
  readonly hemiIntensity: number;
  readonly fillColor: number;
  readonly fillIntensity: number;
  readonly ambientGlow: number;
  readonly nightFactor: number;
  readonly orbColor: number;
  readonly orbPos: readonly [number, number, number];
  readonly cloudColor: number;
  readonly cloudEmissive: number;
  readonly cloudOpacity: number;
  readonly exposure: number;
}

const SKY_PRESETS: Readonly<Record<SkyTimeId, SkyPreset>> = {
  day: {
    id: 'day',
    label: '白昼',
    emoji: '☀️',
    bgStyle:
      'linear-gradient(180deg, #1e6fb8 0%, #3b9ee2 42%, #7ccbf6 76%, #cfeefe 100%)',
    sunColor: 0xfff7dd,
    sunIntensity: 2.35,
    sunPos: [9, 13, 8],
    hemiSky: 0xdbeafe,
    hemiGround: 0x4d7c0f,
    hemiIntensity: 1.05,
    fillColor: 0xbae6fd,
    fillIntensity: 0.72,
    ambientGlow: 0.32,
    nightFactor: 0.0,
    orbColor: 0xfef08a,
    orbPos: [10.5, 9.2, -10.5],
    cloudColor: 0xffffff,
    cloudEmissive: 0xe0f2fe,
    cloudOpacity: 0.92,
    exposure: 1.06,
  },
  dusk: {
    id: 'dusk',
    label: '黄昏',
    emoji: '🌇',
    bgStyle:
      'linear-gradient(180deg, #241645 0%, #6d2852 38%, #c24b28 74%, #f59e42 100%)',
    sunColor: 0xff9b54,
    sunIntensity: 2.15,
    sunPos: [-11, 6.2, 7.5],
    hemiSky: 0xfdba74,
    hemiGround: 0x3b1d4a,
    hemiIntensity: 0.85,
    fillColor: 0xc084fc,
    fillIntensity: 0.62,
    ambientGlow: 0.82,
    nightFactor: 0.55,
    orbColor: 0xfb923c,
    orbPos: [-11.5, 4.8, -9.5],
    cloudColor: 0xffd6b3,
    cloudEmissive: 0x9a3412,
    cloudOpacity: 0.86,
    exposure: 1.04,
  },
  night: {
    id: 'night',
    label: '星夜',
    emoji: '🌙',
    bgStyle:
      'radial-gradient(circle at 50% 24%, #1e1b4b 0%, #0f172a 55%, #040712 100%)',
    sunColor: 0x93c5fd,
    sunIntensity: 1.05,
    sunPos: [-8, 12, -6],
    hemiSky: 0x4338ca,
    hemiGround: 0x0f172a,
    hemiIntensity: 0.58,
    fillColor: 0x6366f1,
    fillIntensity: 0.45,
    ambientGlow: 1.45,
    nightFactor: 1.0,
    orbColor: 0xe0e7ff,
    orbPos: [-9.5, 9.4, -10.5],
    cloudColor: 0x475569,
    cloudEmissive: 0x1e293b,
    cloudOpacity: 0.52,
    exposure: 1.12,
  },
};

const SKY_ORDER: readonly SkyTimeId[] = ['day', 'dusk', 'night'];

const SEASON_BTN_STYLES: Readonly<Record<TownSeason, string>> = {
  spring:
    'border-pink-300/80 bg-pink-500/30 text-pink-50 shadow-[0_0_12px_rgba(244,114,182,0.38)] hover:bg-pink-500/45',
  summer:
    'border-emerald-300/80 bg-emerald-500/30 text-emerald-50 shadow-[0_0_12px_rgba(52,211,153,0.38)] hover:bg-emerald-500/45',
  autumn:
    'border-orange-300/80 bg-orange-500/30 text-orange-50 shadow-[0_0_12px_rgba(251,146,60,0.38)] hover:bg-orange-500/45',
  winter:
    'border-sky-300/85 bg-sky-400/30 text-sky-50 shadow-[0_0_14px_rgba(56,189,248,0.42)] hover:bg-sky-400/45',
};

const SEASON_PARTICLE_COUNT = 140;

const SEASON_PALETTE_HEX: Readonly<Record<TownSeason, readonly number[]>> = {
  spring: [0xffb7d5, 0xf9a8d4, 0xfbcfe8, 0xfff5f8, 0xf472b6],
  summer: [0xfef08a, 0xd9f99d, 0x6ee7b7, 0x4ade80, 0xfde047],
  autumn: [0xdc2626, 0xea580c, 0xf97316, 0xf59e0b, 0xfbbf24],
  winter: [0xffffff, 0xf0f9ff, 0xe0f2fe, 0xbae6fd, 0xffffff],
};

function buildPaletteRgb(hexList: readonly number[]): Float32Array {
  const out = new Float32Array(hexList.length * 3);
  const tmp = new THREE.Color();
  for (let i = 0; i < hexList.length; i++) {
    tmp.setHex(hexList[i]);
    out[i * 3] = tmp.r;
    out[i * 3 + 1] = tmp.g;
    out[i * 3 + 2] = tmp.b;
  }
  return out;
}

const SEASON_PALETTE_RGB: Readonly<Record<TownSeason, Float32Array>> = {
  spring: buildPaletteRgb(SEASON_PALETTE_HEX.spring),
  summer: buildPaletteRgb(SEASON_PALETTE_HEX.summer),
  autumn: buildPaletteRgb(SEASON_PALETTE_HEX.autumn),
  winter: buildPaletteRgb(SEASON_PALETTE_HEX.winter),
};

const SUMMER_FIREFLY_ANCHORS: readonly (readonly [number, number, number])[] = [
  [-2.65, 0.72, 1.25], // Pond center
  [-2.05, 0.85, 0.82], // Pond pier
  [-3.25, 0.88, 1.62], // Pond waterfall rim
  [2.55, 1.28, -1.85], // Sakura hot spring
  [1.78, 1.12, -2.2], // Sakura grove west
  [3.22, 1.15, -1.32], // Sakura grove east
  [-1.45, 1.05, -3.15], // North-west pine
  [1.05, 1.0, -3.25], // North-east pine
  [-3.85, 0.96, -2.4], // West pine
  [3.85, 0.95, 1.95], // South-east pine
  [-3.65, 0.92, 2.55], // South-west pine
  [0.0, 0.95, -0.25], // Central meadow
];

const WINTER_HEMI_SKY_TINT = new THREE.Color(0xcffafe);
const WINTER_HEMI_GROUND_TINT = new THREE.Color(0x94a3b8);
const WINTER_FILL_TINT = new THREE.Color(0xbae6fd);

// Pre-allocated 3D WebGL Voxel Fireworks constants & palettes (zero runtime allocations)
const FIREWORK_PARTICLE_COUNT = 240;
const FIREWORK_MAX_SHELLS = 12;
const FIREWORK_BURST_SPARKS = 50;
const FIREWORK_GOLDEN_ANGLE = 2.399963229728653;

const FIREWORK_PALETTE_HEX: readonly (readonly number[])[] = [
  // 0: Sakura Pink & Gold
  [0xff6bb5, 0xf472b6, 0xfbcfe8, 0xfde047, 0xfbbf24],
  // 1: Cyber Cyan & Magenta
  [0x22d3ee, 0x38bdf8, 0xe879f9, 0xf43f5e, 0xfef08a],
  // 2: Starlight Violet & Amber
  [0xa78bfa, 0xc084fc, 0xfbbf24, 0xfb923c, 0xfef9c3],
  // 3: Emerald & Gold
  [0x34d399, 0x4ade80, 0xfde047, 0xf59e0b, 0xd9f99d],
];

const FIREWORK_PALETTES_RGB: readonly Float32Array[] = FIREWORK_PALETTE_HEX.map(
  (hexList) => buildPaletteRgb(hexList)
);

const FIREWORK_FLASH_HEX: readonly number[] = [
  0xff80c4,
  0x38d9ff,
  0xc084fc,
  0x4ade80,
];

interface FireworkVolleySpec {
  readonly delay: number;
  readonly duration: number;
  readonly startX: number;
  readonly startY: number;
  readonly startZ: number;
  readonly targetX: number;
  readonly targetY: number;
  readonly targetZ: number;
  readonly burstSpeed: number;
}

// Staggered 4-shell celebratory volley rising around the floating island
// and bursting high above the cabin, windmill, cherry trees, and central crown.
const FIREWORK_VOLLEY_SPECS: readonly FireworkVolleySpec[] = [
  {
    delay: 0.0,
    duration: 0.62,
    startX: 0.05,
    startY: 1.45,
    startZ: -1.35,
    targetX: 0.0,
    targetY: 5.15,
    targetZ: -1.35,
    burstSpeed: 3.05,
  },
  {
    delay: 0.32,
    duration: 0.64,
    startX: -2.55,
    startY: 1.4,
    startZ: -1.65,
    targetX: -2.45,
    targetY: 4.85,
    targetZ: -1.55,
    burstSpeed: 2.85,
  },
  {
    delay: 0.66,
    duration: 0.64,
    startX: 2.55,
    startY: 1.5,
    startZ: -1.6,
    targetX: 2.45,
    targetY: 4.95,
    targetZ: -1.5,
    burstSpeed: 2.85,
  },
  {
    delay: 1.02,
    duration: 0.7,
    startX: 0.25,
    startY: 1.35,
    startZ: 1.35,
    targetX: 0.2,
    targetY: 5.55,
    targetZ: 0.35,
    burstSpeed: 3.3,
  },
];

const CORE_LANDMARK_META: Readonly<Record<CoreLandmarkZoneId, LandmarkMetaEntry>> = {
  yard: {
    title: '东东小屋',
    emoji: '🏡',
    subtitle: '红顶原木小屋 · 庭院、客厅、阁楼、观星展馆与像素游艺厅',
    accentHex: 0xfbbf24,
    beaconPos: [0, 3.05, -1.55],
    ringRadius: 1.55,
    focusTarget: [0, 0.4, 0],
    focusDist: 13.5,
  },
  pond: {
    title: '绒溪鱼塘',
    emoji: '🎣',
    subtitle: '木栈桥垂钓 · 游动锦鲤与悬空瀑布',
    accentHex: 0x38bdf8,
    beaconPos: [-2.65, 2.05, 1.25],
    ringRadius: 1.35,
    focusTarget: [-2.4, 0.3, 1.1],
    focusDist: 10.5,
  },
  farm: {
    title: '像素农场',
    emoji: '🌾',
    subtitle: '旋转风车、红谷仓、梯田作物与田园小鸡',
    accentHex: 0x84cc16,
    beaconPos: [-2.65, 3.25, -1.85],
    ringRadius: 1.38,
    focusTarget: [-2.5, 0.5, -1.7],
    focusDist: 10.5,
  },
  station: {
    title: '森林车站',
    emoji: '🚉',
    subtitle: '空中环岛列车枢纽 · K404 午夜怪谈列车与观光专列站台',
    accentHex: 0x34d399,
    beaconPos: [0, 2.2, 2.95],
    ringRadius: 1.4,
    focusTarget: [0, 0.4, 2.6],
    focusDist: 10.5,
  },
  hotspring: {
    title: '樱花温泉',
    emoji: '🌸',
    subtitle: '樱树环绕的雾气露天汤池与山顶观星台',
    accentHex: 0xf472b6,
    beaconPos: [2.55, 2.85, -1.85],
    ringRadius: 1.42,
    focusTarget: [2.4, 0.6, -1.7],
    focusDist: 10.5,
  },
  market: {
    title: '福瑞夜市',
    emoji: '🏮',
    subtitle: '红金灯笼街、狐狸拉面奶茶馆、扭蛋机与像素电玩城',
    accentHex: 0xf97316,
    beaconPos: [2.55, 2.45, 1.2],
    ringRadius: 1.38,
    focusTarget: [2.4, 0.5, 1.1],
    focusDist: 10.5,
  },
  dungeon: {
    title: '地下地牢入口',
    emoji: '⚔️',
    subtitle: '崖壁幽蓝水晶秘境拱门 · 5 职业肉鸽地牢与 3-6 荣耀殿堂',
    accentHex: 0x818cf8,
    beaconPos: [-4.15, 1.45, -0.05],
    ringRadius: 1.05,
    focusTarget: [-3.9, 0.2, 0],
    focusDist: 10.0,
  },
  dorm: {
    title: '午夜宿舍塔',
    emoji: '🌙',
    subtitle: '404 诡秘紫光塔楼 · 躺平发育猛鬼宿舍',
    accentHex: 0xc084fc,
    beaconPos: [4.1, 2.35, -0.15],
    ringRadius: 1.05,
    focusTarget: [3.9, 0.5, -0.1],
    focusDist: 10.0,
  },
};

function buildAllLandmarkMeta(): Record<LandmarkZoneId, LandmarkMetaEntry> {
  const outer = getOuterArchipelagoMeta();
  return {
    ...CORE_LANDMARK_META,
    aurora: { ...outer.aurora, focusTarget: outer.aurora.islandPos },
    seaside: { ...outer.seaside, focusTarget: outer.seaside.islandPos },
    maple_town: { ...outer.maple_town, focusTarget: outer.maple_town.islandPos },
    coral_island: { ...outer.coral_island, focusTarget: outer.coral_island.islandPos },
    zoo_plaza: { ...outer.zoo_plaza, focusTarget: outer.zoo_plaza.islandPos },
    school: { ...outer.school, focusTarget: outer.school.islandPos },
    zhaosheng: { ...outer.zhaosheng, focusTarget: outer.zhaosheng.islandPos },
    fortress: { ...outer.fortress, focusTarget: outer.fortress.islandPos },
  };
}

const ARCHIPELAGO_CAMERA_VIEWS: ReadonlyArray<{
  id: 'all' | 'core' | OuterArchipelagoLandmarkId;
  label: string;
  emoji: string;
  target: readonly [number, number, number];
  distance: number;
  pitch?: number;
}> = [
  { id: 'all', label: '全群岛', emoji: '🌍', target: [0, 0.2, 0], distance: 25.2, pitch: 0.55 },
  { id: 'core', label: '东东主岛', emoji: '🏡', target: [0, 0.25, 0], distance: 13.5, pitch: 0.52 },
  { id: 'aurora', label: '雪松镇', emoji: '❄️', target: [-8.6, 1.35, -5.6], distance: 9.6, pitch: 0.46 },
  { id: 'seaside', label: '灯塔镇', emoji: '🌊', target: [-8.4, 0.45, 5.2], distance: 9.6, pitch: 0.46 },
  { id: 'maple_town', label: '赤枫镇', emoji: '🍁', target: [8.6, 1.25, -5.4], distance: 9.6, pitch: 0.46 },
  { id: 'coral_island', label: '珊瑚岛', emoji: '🏝️', target: [8.6, 0.15, 5.2], distance: 9.6, pitch: 0.46 },
  { id: 'zoo_plaza', label: '404动物园', emoji: '🦁', target: [10.4, 0.65, -0.15], distance: 9.2, pitch: 0.46 },
  { id: 'school', label: '学园', emoji: '🏫', target: [-3.7, 1.25, -9.2], distance: 9.0, pitch: 0.48 },
  { id: 'zhaosheng', label: '昭盛大楼', emoji: '🏢', target: [3.7, 1.85, -9.0], distance: 9.8, pitch: 0.46 },
  { id: 'fortress', label: '安全堡垒', emoji: '🏰', target: [0.0, 0.1, 9.2], distance: 9.4, pitch: 0.46 },
];

function mapZoneToLandmark(zone: WorldZone): LandmarkZoneId {
  if (zone === 'living' || zone === 'loft' || zone === 'sunroom' || zone === 'arcade') return 'yard';
  if (zone === 'barn' || zone === 'windmill') return 'farm';
  if (zone === 'ramen_interior') return 'market';
  if (zone === 'train') return 'station';
  if (zone === 'seaside' || zone === 'seaside_cafe' || zone === 'lighthouse_interior' || zone === 'lighthouse_mystery') {
    return 'seaside';
  }
  if (zone === 'aurora' || zone === 'snowstorm_manor') return 'aurora';
  if (zone === 'maple_town' || zone === 'maple_parade') return 'maple_town';
  if (zone === 'coral_island' || zone === 'ghost_ship') return 'coral_island';
  if (zone === 'zoo_plaza' || zone === 'midnight_zoo') return 'zoo_plaza';
  if (zone === 'school' || zone === 'school_interior') return 'school';
  if (zone === 'zhaosheng' || zone === 'zhaosheng_interior') return 'zhaosheng';
  if (zone === 'fortress' || zone === 'fortress_interior') return 'fortress';
  return zone;
}

// ---------------------------------------------------------------------------
// Three.js Geometry & Material Helpers + 100% Recursive Disposal
// ---------------------------------------------------------------------------

function disposeObject3D(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  const collectMaterial = (m: THREE.Material) => {
    materials.add(m);
    for (const value of Object.values(m)) {
      if (value && typeof value === 'object' && 'isTexture' in value && (value as THREE.Texture).isTexture) {
        textures.add(value as THREE.Texture);
      }
    }
  };

  root.traverse((obj) => {
    const renderable = obj as THREE.Mesh | THREE.Points | THREE.Line;
    if (renderable.geometry && typeof renderable.geometry.dispose === 'function') {
      geometries.add(renderable.geometry);
    }
    const mat = (renderable as THREE.Mesh).material;
    if (Array.isArray(mat)) {
      for (const m of mat) {
        if (m && typeof m.dispose === 'function') collectMaterial(m);
      }
    } else if (mat && typeof mat.dispose === 'function') {
      collectMaterial(mat);
    }
    const shadowLight = obj as { shadow?: { dispose?: () => void } };
    if (shadowLight.shadow && typeof shadowLight.shadow.dispose === 'function') {
      shadowLight.shadow.dispose();
    }
  });

  textures.forEach((t) => t.dispose());
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
}

function makeMat(
  color: THREE.ColorRepresentation,
  opts?: {
    roughness?: number;
    metalness?: number;
    emissive?: THREE.ColorRepresentation;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    flatShading?: boolean;
  }
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts?.roughness ?? 0.72,
    metalness: opts?.metalness ?? 0.05,
    emissive:
      opts?.emissive !== undefined
        ? new THREE.Color(opts.emissive)
        : new THREE.Color(0x000000),
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
    flatShading: opts?.flatShading ?? false,
  });
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  rot?: [number, number, number],
  castShadow = true
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addCyl(
  parent: THREE.Object3D,
  rt: number,
  rb: number,
  h: number,
  seg: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  rot?: [number, number, number],
  castShadow = true
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  mesh.position.set(x, y, z);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function tagZoneRecursive(root: THREE.Object3D, zoneId: LandmarkZoneId): void {
  root.traverse((child) => {
    child.userData.zoneId = zoneId;
  });
}

// ---------------------------------------------------------------------------
// Diorama Builder
// ---------------------------------------------------------------------------

interface LandmarkHandle {
  zoneId: LandmarkZoneId;
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshStandardMaterial;
  baseY: number;
  hoverAmount: number;
}

interface GlowEntry {
  mat: THREE.MeshStandardMaterial;
  dayIntensity: number;
  nightIntensity: number;
  pulseAmp?: number;
  pulseSpeed?: number;
  phase?: number;
}

interface FloatingParticle {
  mesh: THREE.Mesh;
  origin: THREE.Vector3;
  phase: number;
  speed: number;
  maxRise: number;
  driftX: number;
  driftZ: number;
  baseScale: number;
}

interface CrystalShard {
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  bobAmp: number;
  phase: number;
  spinSpeed: number;
}

interface DioramaContext {
  scene: THREE.Scene;
  applySky: (preset: SkyPreset, season: TownSeason) => void;
  setSeason: (season: TownSeason) => void;
  setHoveredLandmark: (zoneId: LandmarkZoneId | null) => void;
  setActiveZone: (zone: WorldZone) => void;
  launchFireworks: () => void;
  getInteractiveRoots: () => THREE.Object3D[];
}

function buildVoxelPine(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  scale = 1,
  trunkMat: THREE.Material,
  leafDark: THREE.Material,
  leafBright: THREE.Material
): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);
  addBox(g, 0.16, 0.36, 0.16, 0, 0.18, 0, trunkMat);
  addBox(g, 0.62, 0.28, 0.62, 0, 0.44, 0, leafDark);
  addBox(g, 0.48, 0.26, 0.48, 0, 0.68, 0, leafBright);
  addBox(g, 0.3, 0.24, 0.3, 0, 0.9, 0, leafBright);
  addBox(g, 0.14, 0.14, 0.14, 0, 1.07, 0, leafBright);
  parent.add(g);
}

function buildSakuraTree(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  scale: number,
  trunkMat: THREE.Material,
  pinkMain: THREE.Material,
  pinkLight: THREE.Material,
  pinkDeep: THREE.Material
): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);
  addBox(g, 0.18, 0.52, 0.18, 0, 0.26, 0, trunkMat);
  addBox(g, 0.12, 0.24, 0.12, 0.12, 0.48, 0.04, trunkMat, [0, 0, -0.4]);
  addBox(g, 0.78, 0.34, 0.72, 0, 0.68, 0, pinkMain);
  addBox(g, 0.56, 0.28, 0.56, -0.14, 0.9, 0.08, pinkLight);
  addBox(g, 0.48, 0.24, 0.48, 0.22, 0.82, -0.12, pinkDeep);
  addBox(g, 0.34, 0.2, 0.34, 0.04, 1.08, 0, pinkLight);
  parent.add(g);
}

function buildIslandDiorama(
  scene: THREE.Scene,
  landmarkMeta: Record<LandmarkZoneId, LandmarkMetaEntry>
) {
  const islandRoot = new THREE.Group();
  scene.add(islandRoot);

  const glowEntries: GlowEntry[] = [];
  const landmarks: Record<LandmarkZoneId, LandmarkHandle> = {} as Record<
    LandmarkZoneId,
    LandmarkHandle
  >;

  const registerGlow = (
    mat: THREE.MeshStandardMaterial,
    dayIntensity: number,
    nightIntensity: number,
    pulseAmp = 0,
    pulseSpeed = 2.0,
    phase = 0
  ) => {
    glowEntries.push({
      mat,
      dayIntensity,
      nightIntensity,
      pulseAmp,
      pulseSpeed,
      phase,
    });
  };

  // Shared Terrain & Foliage Materials
  const grassTopMat = makeMat(0x5ea83b, { roughness: 0.85 });
  const grassBrightMat = makeMat(0x76c043, { roughness: 0.82 });
  const grassEdgeMat = makeMat(0x4b8f2f, { roughness: 0.86 });
  const pathStoneMat = makeMat(0xd6c7a9, { roughness: 0.88 });
  const pathAccentMat = makeMat(0xbba987, { roughness: 0.9 });
  const dirtMat = makeMat(0x8b5a34, { roughness: 0.92 });
  const clayMat = makeMat(0x73462a, { roughness: 0.9 });
  const rockMat = makeMat(0x5c6472, { roughness: 0.86 });
  const deepRockMat = makeMat(0x3b4252, { roughness: 0.88 });
  const trunkMat = makeMat(0x6b4226, { roughness: 0.85 });
  const pineDarkMat = makeMat(0x2d6a4f, { roughness: 0.82 });
  const pineBrightMat = makeMat(0x40916c, { roughness: 0.8 });

  // -------------------------------------------------------------------------
  // 1. Stepped Floating Voxel Sky-Island Base + Layered Underside + Crystals
  // -------------------------------------------------------------------------
  const terrainGroup = new THREE.Group();
  islandRoot.add(terrainGroup);

  // Main stepped grass top (surface at y = 0)
  addBox(terrainGroup, 7.6, 0.44, 7.2, 0, -0.22, 0, grassTopMat);
  addBox(terrainGroup, 8.6, 0.4, 5.4, 0, -0.24, -0.1, grassEdgeMat);
  addBox(terrainGroup, 6.2, 0.4, 8.1, 0, -0.24, 0.15, grassTopMat);

  // Sculpted grass tufts / slight contour patches
  addBox(terrainGroup, 2.5, 0.08, 2.1, -2.55, 0.02, -1.8, grassBrightMat, undefined, false);
  addBox(terrainGroup, 2.2, 0.06, 2.0, 2.45, 0.01, 1.15, pathAccentMat, undefined, false);
  addBox(terrainGroup, 1.8, 0.06, 1.5, 0, 0.01, -0.15, pathStoneMat, undefined, false);

  // Elevated Northeast Sakura Hot Spring Terrace
  addBox(terrainGroup, 3.0, 0.36, 2.8, 2.55, 0.18, -1.85, grassBrightMat);
  addBox(terrainGroup, 2.5, 0.36, 3.1, 2.55, 0.18, -1.85, grassTopMat);
  // Stepping stone stairs up to hot spring terrace
  addBox(terrainGroup, 0.62, 0.14, 0.32, 1.28, 0.07, -1.25, pathStoneMat);
  addBox(terrainGroup, 0.56, 0.24, 0.32, 1.55, 0.12, -1.48, pathStoneMat);

  // Cobblestone voxel paths radiating from Cabin Yard
  const pathTiles: [number, number, number, number][] = [
    [0, 0.72, 0.9, 1.55],
    [0, 1.9, 0.8, 1.35],
    [-1.25, -0.65, 1.45, 0.65],
    [-1.35, 0.55, 1.45, 0.62],
    [1.25, 0.55, 1.55, 0.64],
    [1.15, -0.75, 1.15, 0.6],
  ];
  for (const [px, pz, pw, pd] of pathTiles) {
    addBox(terrainGroup, pw, 0.05, pd, px, 0.015, pz, pathStoneMat, undefined, false);
  }

  // Layered earth & tapered stone underside
  addBox(terrainGroup, 7.8, 0.62, 6.8, 0, -0.74, 0, dirtMat);
  addBox(terrainGroup, 8.3, 0.55, 4.9, 0, -0.72, -0.1, dirtMat);
  addBox(terrainGroup, 6.6, 0.78, 5.9, 0.1, -1.42, -0.05, clayMat);
  addBox(terrainGroup, 5.2, 0.88, 4.7, -0.15, -2.2, 0.08, rockMat);
  addBox(terrainGroup, 3.6, 0.92, 3.3, 0.12, -3.02, -0.08, deepRockMat);
  addBox(terrainGroup, 1.9, 0.95, 1.8, 0.0, -3.82, 0.04, deepRockMat);

  // Asymmetric rocky crags underneath for organic floating-island silhouette
  const crags: [number, number, number, number, number, number, THREE.Material][] = [
    [1.8, 1.35, 1.5, -2.9, -1.35, 1.8, rockMat],
    [1.5, 1.4, 1.6, 2.8, -1.4, -1.9, rockMat],
    [1.4, 1.5, 1.3, 2.5, -1.7, 1.6, deepRockMat],
    [1.3, 1.25, 1.4, -2.5, -1.65, -2.1, clayMat],
    [1.1, 1.45, 1.1, -1.2, -2.75, -1.5, deepRockMat],
    [1.2, 1.2, 1.0, 1.4, -2.85, 1.2, rockMat],
  ];
  for (const [w, h, d, x, y, z, mat] of crags) {
    addBox(terrainGroup, w, h, d, x, y, z, mat);
  }

  // Cliffside Ledges for Dungeon (West) & Dorm Turret (East)
  addBox(terrainGroup, 1.75, 0.65, 2.1, -4.15, -0.78, -0.05, rockMat);
  addBox(terrainGroup, 1.35, 0.85, 1.65, -4.2, -1.42, -0.05, deepRockMat);
  addBox(terrainGroup, 1.75, 0.65, 2.05, 4.1, -0.58, -0.15, rockMat);
  addBox(terrainGroup, 1.3, 0.85, 1.55, 4.15, -1.22, -0.15, deepRockMat);

  // Decorative voxel pine trees & wildflowers around island rim
  buildVoxelPine(terrainGroup, -1.45, 0, -3.15, 0.92, trunkMat, pineDarkMat, pineBrightMat);
  buildVoxelPine(terrainGroup, 1.05, 0, -3.25, 0.82, trunkMat, pineDarkMat, pineBrightMat);
  buildVoxelPine(terrainGroup, -3.85, 0, -2.4, 0.75, trunkMat, pineDarkMat, pineBrightMat);
  buildVoxelPine(terrainGroup, 3.85, 0, 1.95, 0.72, trunkMat, pineDarkMat, pineBrightMat);
  buildVoxelPine(terrainGroup, -3.65, 0, 2.55, 0.7, trunkMat, pineDarkMat, pineBrightMat);

  const flowerColors = [0xfef08a, 0xf472b6, 0x60a5fa, 0xfb923c, 0xffffff];
  const flowerCoords: [number, number][] = [
    [-1.4, -0.15],
    [-1.1, 1.65],
    [1.2, 1.75],
    [1.35, -0.1],
    [-0.95, -2.65],
    [0.85, -2.55],
    [-3.4, 0.35],
    [3.55, 0.25],
  ];
  flowerCoords.forEach(([fx, fz], idx) => {
    const fMat = makeMat(flowerColors[idx % flowerColors.length], { roughness: 0.5 });
    addBox(terrainGroup, 0.12, 0.12, 0.12, fx, 0.08, fz, fMat, undefined, false);
    addBox(terrainGroup, 0.07, 0.08, 0.07, fx + 0.12, 0.06, fz + 0.09, grassBrightMat, undefined, false);
  });

  // Outer Floating Archipelago (8 new clickable town/story/mystery islands + sky-railway + orbiting sky-train!)
  const satIslets: { group: THREE.Group; baseY: number; phase: number }[] = [];
  const outerArch = buildOuterArchipelago(islandRoot, getOuterArchipelagoMeta());
  for (const key of Object.keys(outerArch.handles) as OuterArchipelagoLandmarkId[]) {
    landmarks[key] = outerArch.handles[key];
  }
  for (const ge of outerArch.glowEntries) {
    glowEntries.push(ge);
  }

  // Floating Crystal Shards Underneath the Island
  const crystalShards: CrystalShard[] = [];
  const crystalPalette = [0x38bdf8, 0xa78bfa, 0x22d3ee, 0xf472b6, 0x818cf8, 0x34d399];
  const crystalGeo = new THREE.OctahedronGeometry(0.32, 0);
  const shardSpecs: [number, number, number, number, number][] = [
    [0.0, -4.75, 0.0, 1.25, 2.05],
    [-1.75, -3.95, 1.15, 0.75, 1.5],
    [1.85, -4.05, -0.95, 0.8, 1.65],
    [-1.35, -4.3, -1.55, 0.65, 1.45],
    [1.4, -4.15, 1.55, 0.72, 1.55],
    [-2.95, -2.95, 0.2, 0.58, 1.35],
    [2.95, -2.85, 0.3, 0.62, 1.4],
    [0.15, -4.45, 2.05, 0.55, 1.3],
    [-0.25, -4.5, -2.1, 0.52, 1.28],
  ];
  shardSpecs.forEach(([cx, cy, cz, sx, sy], idx) => {
    const hex = crystalPalette[idx % crystalPalette.length];
    const cMat = makeMat(hex, {
      emissive: hex,
      emissiveIntensity: 0.75,
      roughness: 0.18,
      metalness: 0.25,
      transparent: true,
      opacity: 0.9,
      flatShading: true,
    });
    registerGlow(cMat, 0.45, 1.45, 0.22, 2.1, idx * 0.9);
    const mesh = new THREE.Mesh(crystalGeo, cMat);
    mesh.position.set(cx, cy, cz);
    mesh.scale.set(sx, sy, sx);
    islandRoot.add(mesh);
    crystalShards.push({
      mesh,
      basePos: new THREE.Vector3(cx, cy, cz),
      bobAmp: 0.14 + (idx % 3) * 0.05,
      phase: idx * 0.85,
      spinSpeed: (idx % 2 === 0 ? 1 : -1) * (0.45 + (idx % 4) * 0.15),
    });
  });

  // Helper to create an interactive landmark group with ground hover ring
  const createLandmark = (
    zoneId: CoreLandmarkZoneId,
    x: number,
    y: number,
    z: number
  ): THREE.Group => {
    const meta = landmarkMeta[zoneId];
    const group = new THREE.Group();
    group.position.set(x, y, z);
    islandRoot.add(group);

    const ringMat = makeMat(meta.accentHex, {
      emissive: meta.accentHex,
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.0,
      roughness: 0.25,
    });
    const ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(meta.ringRadius - 0.12, meta.ringRadius, 32),
      ringMat
    );
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.045;
    ringMesh.receiveShadow = false;
    group.add(ringMesh);

    landmarks[zoneId] = {
      zoneId,
      group,
      ringMesh,
      ringMat,
      baseY: y,
      hoverAmount: 0,
    };

    return group;
  };

  // -------------------------------------------------------------------------
  // Landmark 1: 🏡 东东小屋 (`yard` / `living`)
  // -------------------------------------------------------------------------
  const smokeParticles: FloatingParticle[] = [];
  {
    const g = createLandmark('yard', 0, 0, -1.55);
    const foundationMat = makeMat(0x78716c, { roughness: 0.9 });
    const wallMat = makeMat(0xedd7b7, { roughness: 0.78 });
    const timberMat = makeMat(0x7c4724, { roughness: 0.82 });
    const roofMat = makeMat(0xc8553d, { roughness: 0.68 });
    const roofTrimMat = makeMat(0x9e3b28, { roughness: 0.72 });
    const winGlowMat = makeMat(0xfef08a, {
      emissive: 0xf59e0b,
      emissiveIntensity: 0.8,
      roughness: 0.2,
    });
    registerGlow(winGlowMat, 0.35, 1.85, 0.16, 2.2, 0.2);

    const glassMat = makeMat(0xbae6fd, {
      emissive: 0x38bdf8,
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.68,
      roughness: 0.12,
    });
    registerGlow(glassMat, 0.15, 0.65, 0.08, 1.8, 1.1);

    // Foundation & main timber cabin walls
    addBox(g, 2.15, 0.22, 1.75, 0, 0.11, 0, foundationMat);
    addBox(g, 1.95, 1.12, 1.52, 0, 0.78, 0, wallMat);

    // Corner timber beams
    for (const sx of [-0.96, 0.96]) {
      for (const sz of [-0.74, 0.74]) {
        addBox(g, 0.14, 1.16, 0.14, sx, 0.78, sz, timberMat);
      }
    }

    // Cozy front porch + door + porch lamp
    addBox(g, 0.92, 0.14, 0.52, 0, 0.07, 1.04, timberMat);
    addBox(g, 0.46, 0.76, 0.08, 0, 0.58, 0.76, timberMat);
    addBox(g, 0.12, 0.12, 0.12, 0.34, 0.98, 0.88, winGlowMat, undefined, false);

    // Warm glowing front, side, and loft gable windows
    addBox(g, 0.34, 0.34, 0.07, -0.56, 0.78, 0.77, winGlowMat, undefined, false);
    addBox(g, 0.34, 0.34, 0.07, 0.56, 0.78, 0.77, winGlowMat, undefined, false);
    addBox(g, 0.07, 0.34, 0.42, 0.98, 0.78, 0, winGlowMat, undefined, false);
    addBox(g, 0.34, 0.26, 0.08, 0, 1.56, 0.66, winGlowMat, undefined, false);

    // Miniature Sunroom glass conservatory bay on the west wall
    addBox(g, 0.62, 0.72, 0.96, -1.24, 0.46, 0.06, glassMat);
    addBox(g, 0.68, 0.08, 1.02, -1.24, 0.84, 0.06, timberMat);
    addBox(g, 0.22, 0.22, 0.22, -1.22, 0.26, 0.08, pineBrightMat);

    // Stepped Voxel Terracotta Gable Roof
    addBox(g, 2.38, 0.22, 1.88, 0, 1.4, 0, roofTrimMat);
    addBox(g, 2.02, 0.24, 1.58, 0, 1.62, 0, roofMat);
    addBox(g, 1.54, 0.24, 1.24, 0, 1.84, 0, roofMat);
    addBox(g, 1.0, 0.22, 0.92, 0, 2.06, 0, roofTrimMat);
    addBox(g, 0.46, 0.18, 0.64, 0, 2.24, 0, roofMat);

    // Brick chimney
    const chimneyMat = makeMat(0x8c3b2b, { roughness: 0.85 });
    addBox(g, 0.34, 0.85, 0.34, 0.58, 2.05, -0.34, chimneyMat);
    addBox(g, 0.42, 0.1, 0.42, 0.58, 2.5, -0.34, foundationMat);

    // Cute red mailbox in front yard
    addBox(g, 0.08, 0.34, 0.08, 0.78, 0.17, 1.18, timberMat);
    addBox(g, 0.22, 0.16, 0.16, 0.78, 0.38, 1.18, makeMat(0xef4444, { roughness: 0.45 }));

    // Rising white voxel chimney smoke cubes
    const smokeGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const smokeMat = makeMat(0xffffff, {
      emissive: 0xe2e8f0,
      emissiveIntensity: 0.22,
      transparent: true,
      opacity: 0.78,
      roughness: 0.9,
    });
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(smokeGeo, smokeMat);
      m.castShadow = false;
      g.add(m);
      smokeParticles.push({
        mesh: m,
        origin: new THREE.Vector3(0.58, 2.58, -0.34),
        phase: i / 6,
        speed: 0.34,
        maxRise: 1.55,
        driftX: 0.32,
        driftZ: -0.18,
        baseScale: 0.65 + (i % 3) * 0.22,
      });
    }

    tagZoneRecursive(g, 'yard');
  }

  // -------------------------------------------------------------------------
  // Landmark 2: 🎣 绒溪鱼塘 (`pond`) + Circling Koi + Mini Waterfall
  // -------------------------------------------------------------------------
  let koiPivot: THREE.Group | null = null;
  let koiTail: THREE.Mesh | null = null;
  const waterfallDrops: FloatingParticle[] = [];
  {
    const g = createLandmark('pond', -2.65, 0, 1.25);
    const stoneRimMat = makeMat(0x94a3b8, { roughness: 0.85 });
    const waterMat = makeMat(0x22d3ee, {
      emissive: 0x0284c7,
      emissiveIntensity: 0.38,
      roughness: 0.15,
      metalness: 0.1,
      transparent: true,
      opacity: 0.82,
    });
    registerGlow(waterMat, 0.28, 0.85, 0.12, 2.4, 0.4);

    const pierWoodMat = makeMat(0x9a6338, { roughness: 0.8 });
    const lilyMat = makeMat(0x22c55e, { roughness: 0.65 });
    const lotusMat = makeMat(0xf472b6, { emissive: 0xdb2777, emissiveIntensity: 0.25 });

    // Pond stone basin & translucent cyan water
    addBox(g, 2.25, 0.16, 1.95, 0, 0.08, 0, stoneRimMat);
    addBox(g, 1.95, 0.19, 1.65, 0, 0.095, 0, waterMat, undefined, false);

    // Lily pads & pink lotus
    addBox(g, 0.34, 0.04, 0.34, -0.45, 0.2, -0.35, lilyMat, [0, 0.3, 0], false);
    addBox(g, 0.28, 0.04, 0.28, 0.52, 0.2, 0.36, lilyMat, [0, -0.4, 0], false);
    addBox(g, 0.15, 0.12, 0.15, -0.45, 0.26, -0.35, lotusMat, undefined, false);

    // Wooden pier jutting into the pond
    addBox(g, 0.96, 0.08, 0.46, 0.65, 0.25, -0.25, pierWoodMat);
    addBox(g, 0.1, 0.28, 0.1, 0.24, 0.14, -0.44, pierWoodMat);
    addBox(g, 0.1, 0.28, 0.1, 0.24, 0.14, -0.06, pierWoodMat);
    addBox(g, 0.1, 0.48, 0.1, 1.04, 0.36, -0.44, pierWoodMat);
    const pierLampMat = makeMat(0xfef08a, {
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
    });
    registerGlow(pierLampMat, 0.35, 1.7, 0.15, 3.0, 0.6);
    addBox(g, 0.14, 0.16, 0.14, 1.04, 0.64, -0.44, pierLampMat, undefined, false);

    // Tiny circling orange koi voxel
    koiPivot = new THREE.Group();
    koiPivot.position.set(-0.08, 0.17, 0.08);
    g.add(koiPivot);

    const koiBodyMat = makeMat(0xf97316, {
      emissive: 0xea580c,
      emissiveIntensity: 0.35,
      roughness: 0.35,
    });
    const koiWhiteMat = makeMat(0xfff7ed, { roughness: 0.4 });
    const koiGroup = new THREE.Group();
    koiGroup.position.set(0.42, 0, 0);
    addBox(koiGroup, 0.13, 0.09, 0.24, 0, 0, 0, koiBodyMat, undefined, false);
    addBox(koiGroup, 0.14, 0.08, 0.09, 0, 0.01, 0.04, koiWhiteMat, undefined, false);
    koiTail = addBox(koiGroup, 0.07, 0.08, 0.12, 0, 0, -0.16, koiBodyMat, undefined, false);
    koiPivot.add(koiGroup);

    // Scenic voxel waterfall spilling off the pond's southwest cliff rim!
    addBox(g, 0.48, 0.14, 0.35, -1.05, 0.06, 0.62, waterMat, undefined, false);
    addBox(g, 0.42, 1.9, 0.22, -1.16, -0.92, 0.72, waterMat, undefined, false);
    const dropGeo = new THREE.BoxGeometry(0.14, 0.22, 0.14);
    const foamMat = makeMat(0xe0f2fe, {
      emissive: 0x7dd3fc,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.82,
    });
    for (let i = 0; i < 6; i++) {
      const dm = new THREE.Mesh(dropGeo, foamMat);
      dm.castShadow = false;
      g.add(dm);
      waterfallDrops.push({
        mesh: dm,
        origin: new THREE.Vector3(-1.16 + ((i % 3) - 1) * 0.12, -0.05, 0.76),
        phase: i / 6,
        speed: 0.72,
        maxRise: -2.55,
        driftX: -0.06,
        driftZ: 0.1,
        baseScale: 0.85,
      });
    }

    tagZoneRecursive(g, 'pond');
  }

  // -------------------------------------------------------------------------
  // Landmark 3: 🌾 像素农场 (`farm`) + Continuously Spinning Windmill
  // -------------------------------------------------------------------------
  let windmillBladesPivot: THREE.Group | null = null;
  let chickenGroup: THREE.Group | null = null;
  {
    const g = createLandmark('farm', -2.65, 0, -1.85);
    const soilMat = makeMat(0x5c3a21, { roughness: 0.94 });
    const wheatMat = makeMat(0xeab308, { roughness: 0.72 });
    const sproutMat = makeMat(0x4ade80, { roughness: 0.75 });
    const pumpkinMat = makeMat(0xf97316, { roughness: 0.62 });
    const fenceMat = makeMat(0xb08253, { roughness: 0.85 });
    const millWoodMat = makeMat(0xc99662, { roughness: 0.78 });
    const millRoofMat = makeMat(0x9a3412, { roughness: 0.7 });
    const sailMat = makeMat(0xfef3c7, { roughness: 0.65 });
    const millWinMat = makeMat(0xfef08a, {
      emissive: 0xf59e0b,
      emissiveIntensity: 0.7,
    });
    registerGlow(millWinMat, 0.25, 1.6, 0.12, 2.0, 0.7);

    // Crop rows (tilled soil + wheat, sprouts & pumpkins)
    for (let row = 0; row < 3; row++) {
      const rz = 0.22 + row * 0.42;
      addBox(g, 1.68, 0.1, 0.28, 0.22, 0.05, rz, soilMat);
      for (let col = 0; col < 5; col++) {
        const cx = -0.42 + col * 0.32;
        if (row === 0) {
          addBox(g, 0.18, 0.24, 0.18, cx, 0.2, rz, wheatMat);
        } else if (row === 1) {
          addBox(g, 0.16, 0.14, 0.16, cx, 0.15, rz, sproutMat);
        } else if (col % 2 === 0) {
          addBox(g, 0.22, 0.2, 0.22, cx, 0.18, rz, pumpkinMat);
          addBox(g, 0.06, 0.08, 0.06, cx, 0.3, rz, sproutMat);
        } else {
          addBox(g, 0.16, 0.22, 0.16, cx, 0.19, rz, wheatMat);
        }
      }
    }

    // Picket fence along farm front/left
    for (let i = 0; i < 4; i++) {
      addBox(g, 0.08, 0.28, 0.08, -0.58 + i * 0.52, 0.14, 1.32, fenceMat);
    }
    addBox(g, 1.66, 0.06, 0.05, 0.2, 0.2, 1.32, fenceMat);

    // Cute voxel chicken
    chickenGroup = new THREE.Group();
    chickenGroup.position.set(0.75, 0.1, -0.35);
    const whiteMat = makeMat(0xffffff, { roughness: 0.6 });
    const redMat = makeMat(0xef4444, { roughness: 0.5 });
    addBox(chickenGroup, 0.2, 0.18, 0.24, 0, 0.1, 0, whiteMat);
    addBox(chickenGroup, 0.14, 0.14, 0.14, 0, 0.22, 0.1, whiteMat);
    addBox(chickenGroup, 0.06, 0.06, 0.08, 0, 0.2, 0.19, pumpkinMat);
    addBox(chickenGroup, 0.05, 0.07, 0.07, 0, 0.31, 0.1, redMat);
    g.add(chickenGroup);

    // Charming Wooden Windmill Tower
    const millX = -0.32;
    const millZ = -0.45;
    addBox(g, 0.92, 0.38, 0.92, millX, 0.19, millZ, makeMat(0x78716c, { roughness: 0.9 }));
    addBox(g, 0.78, 0.75, 0.78, millX, 0.75, millZ, millWoodMat);
    addBox(g, 0.64, 0.75, 0.64, millX, 1.5, millZ, millWoodMat);
    addBox(g, 0.74, 0.26, 0.74, millX, 2.0, millZ, millRoofMat);
    addBox(g, 0.46, 0.24, 0.46, millX, 2.25, millZ, millRoofMat);
    addBox(g, 0.24, 0.24, 0.06, millX, 1.25, millZ + 0.37, millWinMat, undefined, false);

    // Rotating 4-Blade Windmill Hub
    windmillBladesPivot = new THREE.Group();
    windmillBladesPivot.position.set(millX, 1.72, millZ + 0.38);
    g.add(windmillBladesPivot);
    addBox(windmillBladesPivot, 0.18, 0.18, 0.16, 0, 0, 0, trunkMat);

    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group();
      arm.rotation.z = (i * Math.PI) / 2;
      addBox(arm, 0.07, 1.05, 0.05, 0, 0.54, 0.05, trunkMat);
      addBox(arm, 0.28, 0.8, 0.03, 0.15, 0.62, 0.07, sailMat);
      windmillBladesPivot.add(arm);
    }

    tagZoneRecursive(g, 'farm');
  }

  // -------------------------------------------------------------------------
  // Landmark 4: 🚉 森林车站 (`station`) + Animated Voxel Steam Train
  // -------------------------------------------------------------------------
  let trainGroup: THREE.Group | null = null;
  let trainWheels: THREE.Mesh[] = [];
  const trainSteamParticles: FloatingParticle[] = [];
  {
    const g = createLandmark('station', 0, 0, 2.95);
    const platMat = makeMat(0xa8a29e, { roughness: 0.85 });
    const canopyMat = makeMat(0x047857, { roughness: 0.65 });
    const pillarMat = makeMat(0x78350f, { roughness: 0.82 });
    const railMat = makeMat(0x94a3b8, { roughness: 0.35, metalness: 0.7 });
    const sleeperMat = makeMat(0x5c3a21, { roughness: 0.9 });
    const lampMat = makeMat(0xfef08a, {
      emissive: 0xfbbf24,
      emissiveIntensity: 0.85,
    });
    registerGlow(lampMat, 0.3, 1.8, 0.15, 2.3, 1.2);

    // Station platform & timber roof canopy
    addBox(g, 2.55, 0.22, 0.96, 0, 0.11, -0.18, platMat);
    addBox(g, 2.3, 0.12, 0.88, 0, 1.04, -0.22, canopyMat);
    addBox(g, 1.9, 0.12, 0.66, 0, 1.15, -0.22, makeMat(0x059669, { roughness: 0.65 }));
    for (const px of [-0.92, 0, 0.92]) {
      addBox(g, 0.1, 0.82, 0.1, px, 0.62, -0.48, pillarMat);
    }
    addBox(g, 0.45, 0.22, 0.06, 0, 0.94, 0.22, makeMat(0xfef3c7, { emissive: 0xf59e0b, emissiveIntensity: 0.25 }));

    // Cute vending machine & glowing station lamp on platform
    const vendMat = makeMat(0x38bdf8, { roughness: 0.35 });
    const vendScreenMat = makeMat(0xe0f2fe, {
      emissive: 0x38bdf8,
      emissiveIntensity: 0.75,
    });
    registerGlow(vendScreenMat, 0.4, 1.5, 0.12, 3.2, 0.5);
    addBox(g, 0.32, 0.54, 0.26, -0.78, 0.49, -0.32, vendMat);
    addBox(g, 0.22, 0.24, 0.04, -0.78, 0.56, -0.18, vendScreenMat, undefined, false);
    addBox(g, 0.07, 0.66, 0.07, 0.95, 0.55, 0.08, pillarMat);
    addBox(g, 0.16, 0.16, 0.16, 0.95, 0.94, 0.08, lampMat, undefined, false);

    // Scenic railway track stretching across the southern edge
    const trackZ = 0.65;
    addBox(g, 6.2, 0.1, 0.72, 0, 0.02, trackZ, makeMat(0x57534e, { roughness: 0.92 }));
    for (let i = -14; i <= 14; i++) {
      addBox(g, 0.1, 0.05, 0.56, i * 0.21, 0.08, trackZ, sleeperMat, undefined, false);
    }
    addBox(g, 6.1, 0.05, 0.06, 0, 0.11, trackZ - 0.17, railMat, undefined, false);
    addBox(g, 6.1, 0.05, 0.06, 0, 0.11, trackZ + 0.17, railMat, undefined, false);

    // Cute brick tunnel arches at West & East ends of track for seamless wrap-around
    const tunnelStone = makeMat(0x64748b, { roughness: 0.88 });
    const tunnelDark = makeMat(0x0f172a, { roughness: 0.95 });
    for (const side of [-1, 1]) {
      const tx = side * 3.05;
      addBox(g, 0.55, 0.78, 0.84, tx, 0.4, trackZ, tunnelStone);
      addBox(g, 0.62, 0.14, 0.92, tx, 0.82, trackZ, makeMat(0x475569));
      addBox(g, 0.58, 0.52, 0.48, tx - side * 0.02, 0.32, trackZ, tunnelDark, undefined, false);
    }

    // Miniature Animated Voxel Steam Train (Locomotive + Cozy Carriage)
    trainGroup = new THREE.Group();
    trainGroup.position.set(0, 0.15, trackZ);
    g.add(trainGroup);

    const locoRed = makeMat(0xdc2626, { roughness: 0.45 });
    const locoDark = makeMat(0x1e293b, { roughness: 0.5 });
    const goldTrim = makeMat(0xfbbf24, { roughness: 0.3, metalness: 0.65 });
    const coachTeal = makeMat(0x0d9488, { roughness: 0.5 });
    const trainWinMat = makeMat(0xfef08a, {
      emissive: 0xf59e0b,
      emissiveIntensity: 0.95,
    });
    registerGlow(trainWinMat, 0.4, 1.9, 0.1, 2.5, 0.3);

    // Locomotive (facing +X)
    addBox(trainGroup, 0.78, 0.28, 0.36, 0.42, 0.24, 0, locoRed);
    addBox(trainGroup, 0.36, 0.44, 0.38, 0.16, 0.34, 0, locoDark);
    addBox(trainGroup, 0.42, 0.08, 0.44, 0.16, 0.58, 0, goldTrim);
    addBox(trainGroup, 0.12, 0.26, 0.12, 0.66, 0.48, 0, locoDark); // smokestack
    addBox(trainGroup, 0.14, 0.06, 0.14, 0.66, 0.62, 0, goldTrim);
    addBox(trainGroup, 0.08, 0.12, 0.14, 0.82, 0.26, 0, trainWinMat, undefined, false); // headlight

    // Passenger carriage behind locomotive
    addBox(trainGroup, 0.22, 0.06, 0.08, -0.08, 0.18, 0, locoDark);
    addBox(trainGroup, 0.78, 0.36, 0.36, -0.54, 0.3, 0, coachTeal);
    addBox(trainGroup, 0.84, 0.07, 0.4, -0.54, 0.5, 0, makeMat(0xfef3c7));
    for (const wx of [-0.74, -0.54, -0.34]) {
      addBox(trainGroup, 0.12, 0.14, 0.38, wx, 0.34, 0, trainWinMat, undefined, false);
    }

    // Wheels
    trainWheels = [];
    const wheelGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.42, 10);
    const wheelPositions = [0.64, 0.38, 0.12, -0.3, -0.76];
    for (const wx of wheelPositions) {
      const wMesh = new THREE.Mesh(wheelGeo, locoDark);
      wMesh.rotation.x = Math.PI / 2;
      wMesh.position.set(wx, 0.09, 0);
      trainGroup.add(wMesh);
      trainWheels.push(wMesh);
    }

    // Tiny train steam puffs rising from smokestack
    const puffGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    const puffMat = makeMat(0xffffff, {
      transparent: true,
      opacity: 0.78,
      emissive: 0xe2e8f0,
      emissiveIntensity: 0.2,
    });
    for (let i = 0; i < 4; i++) {
      const pm = new THREE.Mesh(puffGeo, puffMat);
      pm.castShadow = false;
      trainGroup.add(pm);
      trainSteamParticles.push({
        mesh: pm,
        origin: new THREE.Vector3(0.66, 0.68, 0),
        phase: i / 4,
        speed: 0.85,
        maxRise: 0.72,
        driftX: -0.45,
        driftZ: 0.06,
        baseScale: 0.65,
      });
    }

    tagZoneRecursive(g, 'station');
  }

  // -------------------------------------------------------------------------
  // Landmark 5: 🌸 樱花温泉 (`hotspring`) + Sakura Trees + Rising Steam
  // -------------------------------------------------------------------------
  const steamParticles: FloatingParticle[] = [];
  const sakuraPetals: FloatingParticle[] = [];
  {
    const g = createLandmark('hotspring', 2.55, 0.36, -1.85);
    const rockRimMat = makeMat(0x64748b, { roughness: 0.88 });
    const darkRockMat = makeMat(0x475569, { roughness: 0.9 });
    const springWaterMat = makeMat(0x2dd4bf, {
      emissive: 0x0d9488,
      emissiveIntensity: 0.55,
      roughness: 0.12,
      transparent: true,
      opacity: 0.86,
    });
    registerGlow(springWaterMat, 0.42, 1.25, 0.18, 2.0, 1.5);

    const bambooMat = makeMat(0x65a30d, { roughness: 0.68 });
    const pinkMain = makeMat(0xf472b6, { roughness: 0.65 });
    const pinkLight = makeMat(0xfbcfe8, {
      emissive: 0xf472b6,
      emissiveIntensity: 0.16,
      roughness: 0.6,
    });
    const pinkDeep = makeMat(0xec4899, { roughness: 0.7 });
    registerGlow(pinkLight, 0.1, 0.42, 0.06, 1.8, 0.3);

    // Hot spring stone pool & turquoise steaming water
    addBox(g, 1.72, 0.24, 1.52, -0.08, 0.12, 0.12, rockRimMat);
    addBox(g, 1.38, 0.26, 1.18, -0.08, 0.13, 0.12, springWaterMat, undefined, false);

    // Accent boulders around pool edge
    addBox(g, 0.36, 0.34, 0.34, -0.82, 0.22, -0.45, darkRockMat);
    addBox(g, 0.32, 0.28, 0.32, 0.66, 0.2, 0.68, rockRimMat);
    addBox(g, 0.24, 0.22, 0.24, 0.68, 0.18, -0.42, darkRockMat);

    // Hinoki wooden bath bucket & tiny stone lantern
    addCyl(g, 0.11, 0.1, 0.14, 10, -0.68, 0.31, 0.66, makeMat(0xd97706, { roughness: 0.7 }));
    addBox(g, 0.18, 0.34, 0.18, 0.78, 0.17, 0.22, darkRockMat);
    const lanternCore = makeMat(0xfef08a, { emissive: 0xf59e0b, emissiveIntensity: 0.9 });
    registerGlow(lanternCore, 0.35, 1.8, 0.18, 2.5, 2.0);
    addBox(g, 0.14, 0.16, 0.14, 0.78, 0.42, 0.22, lanternCore, undefined, false);
    addBox(g, 0.26, 0.08, 0.26, 0.78, 0.54, 0.22, darkRockMat);

    // Bamboo privacy screen along back edge
    for (let i = 0; i < 6; i++) {
      addCyl(g, 0.045, 0.045, 0.64, 6, -0.58 + i * 0.22, 0.32, -0.78, bambooMat);
    }

    // 3 Ringing Pink Voxel Sakura Trees
    buildSakuraTree(g, -0.92, 0, -0.66, 1.05, trunkMat, pinkMain, pinkLight, pinkDeep);
    buildSakuraTree(g, 0.86, 0, -0.68, 0.95, trunkMat, pinkMain, pinkLight, pinkDeep);
    buildSakuraTree(g, 0.92, 0, 0.72, 0.78, trunkMat, pinkMain, pinkLight, pinkDeep);

    // Rising white voxel steam cubes from the turquoise hot spring
    const steamGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    const steamMat = makeMat(0xffffff, {
      emissive: 0xccfbf1,
      emissiveIntensity: 0.32,
      transparent: true,
      opacity: 0.72,
      roughness: 0.9,
    });
    for (let i = 0; i < 8; i++) {
      const sm = new THREE.Mesh(steamGeo, steamMat);
      sm.castShadow = false;
      g.add(sm);
      steamParticles.push({
        mesh: sm,
        origin: new THREE.Vector3(
          -0.48 + (i % 4) * 0.28,
          0.32,
          -0.22 + Math.floor(i / 4) * 0.52
        ),
        phase: i / 8,
        speed: 0.38 + (i % 3) * 0.06,
        maxRise: 1.15,
        driftX: 0.14 * (i % 2 === 0 ? 1 : -1),
        driftZ: -0.1,
        baseScale: 0.58 + (i % 3) * 0.18,
      });
    }

    // Drifting pink sakura blossom voxel petals
    const petalGeo = new THREE.BoxGeometry(0.08, 0.04, 0.08);
    const petalMat = makeMat(0xf9a8d4, {
      emissive: 0xf472b6,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.9,
    });
    for (let i = 0; i < 6; i++) {
      const pm = new THREE.Mesh(petalGeo, petalMat);
      pm.castShadow = false;
      g.add(pm);
      sakuraPetals.push({
        mesh: pm,
        origin: new THREE.Vector3(-0.7 + (i % 3) * 0.75, 1.35, -0.5 + Math.floor(i / 3) * 0.9),
        phase: i / 6,
        speed: 0.26,
        maxRise: -1.1,
        driftX: 0.45,
        driftZ: 0.35,
        baseScale: 1.0,
      });
    }

    tagZoneRecursive(g, 'hotspring');
  }

  // -------------------------------------------------------------------------
  // Landmark 6: 🏮 福瑞夜市 (`market`) + Glowing Red/Gold Lanterns & Stalls
  // -------------------------------------------------------------------------
  const marketLanterns: { mesh: THREE.Mesh; baseX: number; phase: number }[] = [];
  {
    const g = createLandmark('market', 2.55, 0, 1.2);
    const woodDarkMat = makeMat(0x5c3317, { roughness: 0.8 });
    const stallRedMat = makeMat(0xdc2626, { roughness: 0.62 });
    const stallCreamMat = makeMat(0xfef3c7, { roughness: 0.68 });
    const stallTealMat = makeMat(0x0284c7, { roughness: 0.55 });
    const counterWarmMat = makeMat(0xfef08a, {
      emissive: 0xf97316,
      emissiveIntensity: 0.7,
    });
    registerGlow(counterWarmMat, 0.3, 1.55, 0.14, 2.4, 0.8);

    const redLanternMat = makeMat(0xef4444, {
      emissive: 0xe11d48,
      emissiveIntensity: 1.15,
      roughness: 0.3,
    });
    registerGlow(redLanternMat, 0.55, 2.1, 0.24, 2.7, 0.2);

    const goldLanternMat = makeMat(0xfbbf24, {
      emissive: 0xf59e0b,
      emissiveIntensity: 1.15,
      roughness: 0.3,
    });
    registerGlow(goldLanternMat, 0.55, 2.1, 0.24, 2.7, 1.6);

    // Stall 1: Fox Ramen Stall (North-East of plaza)
    addBox(g, 1.05, 0.44, 0.64, -0.38, 0.22, -0.42, woodDarkMat);
    addBox(g, 0.92, 0.08, 0.54, -0.38, 0.48, -0.42, counterWarmMat, undefined, false);
    for (const sx of [-0.84, 0.08]) {
      addBox(g, 0.07, 0.96, 0.07, sx, 0.48, -0.68, woodDarkMat);
      addBox(g, 0.07, 0.88, 0.07, sx, 0.44, -0.16, woodDarkMat);
    }
    // Striped festive awning
    addBox(g, 1.18, 0.14, 0.78, -0.38, 0.98, -0.42, stallRedMat, [0.16, 0, 0]);
    addBox(g, 0.34, 0.15, 0.8, -0.38, 0.99, -0.42, stallCreamMat, [0.16, 0, 0]);

    // Stall 2: Milk Tea & Gacha Stall (South of plaza)
    addBox(g, 0.96, 0.42, 0.6, 0.46, 0.21, 0.38, woodDarkMat);
    for (const sx of [0.04, 0.88]) {
      addBox(g, 0.07, 0.9, 0.07, sx, 0.45, 0.14, woodDarkMat);
      addBox(g, 0.07, 0.84, 0.07, sx, 0.42, 0.62, woodDarkMat);
    }
    addBox(g, 1.1, 0.14, 0.74, 0.46, 0.92, 0.38, stallTealMat, [-0.14, 0, 0]);
    addBox(g, 0.32, 0.15, 0.76, 0.46, 0.93, 0.38, stallCreamMat, [-0.14, 0, 0]);

    // Miniature glowing Gacha Capsule Machine beside stall
    const gachaGlassMat = makeMat(0xf9a8d4, {
      emissive: 0xec4899,
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.88,
    });
    registerGlow(gachaGlassMat, 0.35, 1.5, 0.2, 3.1, 0.5);
    addBox(g, 0.32, 0.34, 0.32, -0.68, 0.17, 0.48, makeMat(0xf43f5e, { roughness: 0.4 }));
    addBox(g, 0.3, 0.3, 0.3, -0.68, 0.49, 0.48, gachaGlassMat, undefined, false);
    addBox(g, 0.34, 0.08, 0.34, -0.68, 0.68, 0.48, goldLanternMat);

    // Archway String of 6 Glowing Red & Gold Voxel Lanterns
    addBox(g, 0.08, 1.38, 0.08, -0.96, 0.69, 0.08, woodDarkMat);
    addBox(g, 0.08, 1.38, 0.08, 0.96, 0.69, -0.18, woodDarkMat);
    addBox(g, 2.02, 0.06, 0.06, 0, 1.34, -0.05, woodDarkMat, [0, 0.13, 0]);

    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const lx = -0.78 + t * 1.56;
      const lz = 0.05 - t * 0.2;
      const sag = Math.sin(t * Math.PI) * 0.12;
      const lMat = i % 2 === 0 ? redLanternMat : goldLanternMat;
      const lMesh = addBox(
        g,
        0.16,
        0.22,
        0.16,
        lx,
        1.16 - sag,
        lz,
        lMat,
        undefined,
        false
      );
      marketLanterns.push({ mesh: lMesh, baseX: lx, phase: i * 1.05 });
    }

    tagZoneRecursive(g, 'market');
  }

  // -------------------------------------------------------------------------
  // Landmark 7: ⚔️ 地下地牢入口 (`dungeon`) — Glowing Indigo Crystal Cavern Arch
  // -------------------------------------------------------------------------
  const dungeonCrystals: { mesh: THREE.Mesh; baseY: number }[] = [];
  {
    const g = createLandmark('dungeon', -4.15, -0.45, -0.05);
    const darkStoneMat = makeMat(0x312e45, { roughness: 0.88 });
    const runeStoneMat = makeMat(0x433d63, { roughness: 0.82 });
    const portalMat = makeMat(0x6366f1, {
      emissive: 0x4f46e5,
      emissiveIntensity: 1.35,
      transparent: true,
      opacity: 0.9,
      roughness: 0.15,
    });
    registerGlow(portalMat, 0.85, 2.35, 0.35, 3.2, 0.0);

    const crystalMat = makeMat(0x818cf8, {
      emissive: 0x6366f1,
      emissiveIntensity: 1.15,
      roughness: 0.18,
      metalness: 0.3,
      flatShading: true,
    });
    registerGlow(crystalMat, 0.65, 2.0, 0.28, 2.6, 1.1);

    const torchGlow = makeMat(0x38bdf8, {
      emissive: 0x06b6d4,
      emissiveIntensity: 1.3,
    });
    registerGlow(torchGlow, 0.7, 2.2, 0.25, 4.2, 0.4);

    // Carved rocky cavern arch
    addBox(g, 0.72, 1.25, 0.32, 0.08, 0.62, -0.58, darkStoneMat);
    addBox(g, 0.72, 1.25, 0.32, 0.08, 0.62, 0.58, darkStoneMat);
    addBox(g, 0.82, 0.38, 1.48, 0.08, 1.34, 0, runeStoneMat);
    addBox(g, 0.62, 0.24, 1.02, 0.08, 1.6, 0, darkStoneMat);

    // Glowing indigo cavern portal energy inside arch
    addBox(g, 0.18, 1.05, 0.86, 0.05, 0.58, 0, portalMat, undefined, false);

    // Twin glowing arcane torches & floating indigo crystals
    for (const side of [-1, 1]) {
      addBox(g, 0.12, 0.45, 0.12, -0.42, 0.22, side * 0.62, runeStoneMat);
      addBox(g, 0.14, 0.18, 0.14, -0.42, 0.52, side * 0.62, torchGlow, undefined, false);

      const cMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), crystalMat);
      const cy = 1.05 + (side === 1 ? 0.22 : 0);
      cMesh.position.set(-0.22, cy, side * 0.74);
      cMesh.scale.set(0.75, 1.55, 0.75);
      g.add(cMesh);
      dungeonCrystals.push({ mesh: cMesh, baseY: cy });
    }
    const topCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), crystalMat);
    topCrystal.position.set(0.05, 1.98, 0);
    topCrystal.scale.set(0.72, 1.5, 0.72);
    g.add(topCrystal);
    dungeonCrystals.push({ mesh: topCrystal, baseY: 1.98 });

    tagZoneRecursive(g, 'dungeon');
  }

  // -------------------------------------------------------------------------
  // Landmark 8: 🌙 午夜宿舍塔 (`dorm`) — Eerie Purple 404 Dormitory Turret
  // -------------------------------------------------------------------------
  const dormWisps: THREE.Mesh[] = [];
  {
    const g = createLandmark('dorm', 4.1, -0.25, -0.15);
    const towerMat = makeMat(0x2e1f47, { roughness: 0.82 });
    const towerTrimMat = makeMat(0x4c1d95, { roughness: 0.72 });
    const spireMat = makeMat(0x1e1b4b, { roughness: 0.7 });
    const eerieWinMat = makeMat(0xe879f9, {
      emissive: 0xa855f7,
      emissiveIntensity: 1.3,
      roughness: 0.2,
    });
    registerGlow(eerieWinMat, 0.65, 2.25, 0.32, 3.0, 0.7);

    const moonGoldMat = makeMat(0xfde047, {
      emissive: 0xfacc15,
      emissiveIntensity: 1.2,
      roughness: 0.25,
    });
    registerGlow(moonGoldMat, 0.55, 2.0, 0.2, 2.2, 1.4);

    // Tall voxel dormitory turret body
    addBox(g, 1.08, 0.34, 1.08, 0, 0.17, 0, makeMat(0x1f1635, { roughness: 0.9 }));
    addBox(g, 0.92, 1.38, 0.92, 0, 1.02, 0, towerMat);
    addBox(g, 1.06, 0.16, 1.06, 0, 1.74, 0, towerTrimMat);

    // Battlement merlons
    for (const bx of [-0.42, 0.42]) {
      for (const bz of [-0.42, 0.42]) {
        addBox(g, 0.18, 0.16, 0.18, bx, 1.88, bz, towerTrimMat);
      }
    }

    // Pointed stepped wizard/dorm spire roof
    addBox(g, 0.86, 0.26, 0.86, 0, 1.98, 0, spireMat);
    addBox(g, 0.6, 0.28, 0.6, 0, 2.24, 0, spireMat);
    addBox(g, 0.34, 0.28, 0.34, 0, 2.5, 0, spireMat);
    addBox(g, 0.14, 0.22, 0.14, 0, 2.74, 0, towerTrimMat);

    // Crescent moon finial atop the spire
    addBox(g, 0.24, 0.24, 0.08, 0, 2.98, 0, moonGoldMat, [0, 0.4, 0.3], false);

    // Eerie glowing purple dorm windows on all sides
    addBox(g, 0.22, 0.32, 0.06, 0, 1.24, 0.47, eerieWinMat, undefined, false);
    addBox(g, 0.22, 0.32, 0.06, 0, 1.24, -0.47, eerieWinMat, undefined, false);
    addBox(g, 0.06, 0.32, 0.22, 0.47, 1.24, 0, eerieWinMat, undefined, false);
    addBox(g, 0.06, 0.32, 0.22, -0.47, 1.24, 0, eerieWinMat, undefined, false);
    addBox(g, 0.2, 0.24, 0.06, 0, 0.68, 0.47, moonGoldMat, undefined, false);

    // Orbiting ghostly purple wisps
    const wispGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
    const wispMat = makeMat(0xd8b4fe, {
      emissive: 0xc084fc,
      emissiveIntensity: 1.5,
      transparent: true,
      opacity: 0.88,
    });
    registerGlow(wispMat, 0.7, 2.2, 0.3, 3.6, 0.2);
    for (let i = 0; i < 3; i++) {
      const wm = new THREE.Mesh(wispGeo, wispMat);
      wm.castShadow = false;
      g.add(wm);
      dormWisps.push(wm);
    }

    tagZoneRecursive(g, 'dorm');
  }

  // -------------------------------------------------------------------------
  // Current-Zone Floating Golden Location Beacon
  // -------------------------------------------------------------------------
  const beaconGroup = new THREE.Group();
  islandRoot.add(beaconGroup);
  const beaconMat = makeMat(0xfef08a, {
    emissive: 0xf59e0b,
    emissiveIntensity: 1.2,
    roughness: 0.2,
    metalness: 0.4,
  });
  const beaconDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), beaconMat);
  beaconDiamond.scale.set(0.85, 1.35, 0.85);
  beaconGroup.add(beaconDiamond);
  const beaconHalo = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.03, 10, 24),
    makeMat(0xfde047, {
      emissive: 0xfbbf24,
      emissiveIntensity: 1.1,
      transparent: true,
      opacity: 0.85,
    })
  );
  beaconHalo.rotation.x = Math.PI / 2;
  beaconGroup.add(beaconHalo);

  // -------------------------------------------------------------------------
  // Sky Props: Voxel Clouds, Sun/Moon Orb, Starfield & Night Fireflies
  // -------------------------------------------------------------------------
  const skyPropGroup = new THREE.Group();
  scene.add(skyPropGroup);

  // Sun / Moon Voxel Orb
  const orbMat = makeMat(0xfef08a, {
    emissive: 0xfef08a,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const celestialOrb = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.45, 1.45), orbMat);
  celestialOrb.position.set(10.5, 9.2, -10.5);
  celestialOrb.rotation.set(0.35, 0.45, 0.15);
  skyPropGroup.add(celestialOrb);

  // Drifting Voxel Clouds
  const cloudMat = makeMat(0xffffff, {
    emissive: 0xe0f2fe,
    emissiveIntensity: 0.2,
    transparent: true,
    opacity: 0.9,
    roughness: 0.9,
  });
  interface CloudData {
    group: THREE.Group;
    radius: number;
    angle: number;
    speed: number;
    baseY: number;
  }
  const clouds: CloudData[] = [];
  for (let i = 0; i < 8; i++) {
    const cg = new THREE.Group();
    const s = 0.88 + (i % 3) * 0.28;
    addBox(cg, 1.4 * s, 0.36 * s, 0.78 * s, 0, 0, 0, cloudMat, undefined, false);
    addBox(cg, 0.82 * s, 0.32 * s, 0.62 * s, -0.2 * s, 0.26 * s, 0, cloudMat, undefined, false);
    addBox(cg, 0.62 * s, 0.24 * s, 0.56 * s, 0.38 * s, 0.18 * s, 0.08 * s, cloudMat, undefined, false);
    const radius = 14.5 + (i % 3) * 2.4;
    const angle = (i / 8) * Math.PI * 2 + 0.3;
    const baseY = 4.6 + (i % 4) * 0.95;
    cg.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);
    skyPropGroup.add(cg);
    clouds.push({ group: cg, radius, angle, speed: 0.024 + (i % 3) * 0.008, baseY });
  }

  // 3D Starfield (fades in at Dusk & full brilliance at Night)
  const starCount = 140;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = (i * 2.39996) % (Math.PI * 2);
    const phi = 0.25 + ((i * 37) % 100) / 145;
    const r = 28 + (i % 5) * 2.8;
    starPositions[i * 3] = Math.cos(theta) * Math.sin(phi) * r;
    starPositions[i * 3 + 1] = Math.cos(phi) * r * 0.8 + 2.5;
    starPositions[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xfef9c3,
    size: 0.22,
    transparent: true,
    opacity: 0.0,
    sizeAttenuation: true,
  });
  const starField = new THREE.Points(starGeo, starMat);
  skyPropGroup.add(starField);

  // Floating Warm Fireflies / Sparkles around the Island
  const fireflyGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
  const fireflyMat = makeMat(0xfef08a, {
    emissive: 0xfbbf24,
    emissiveIntensity: 1.5,
    transparent: true,
    opacity: 0.85,
  });
  const fireflies: { mesh: THREE.Mesh; r: number; a: number; y: number; spd: number; ph: number }[] = [];
  for (let i = 0; i < 24; i++) {
    const fm = new THREE.Mesh(fireflyGeo, fireflyMat);
    fm.castShadow = false;
    islandRoot.add(fm);
    fireflies.push({
      mesh: fm,
      r: 3.1 + ((i * 31) % 100) / 36,
      a: (i / 24) * Math.PI * 2,
      y: 0.45 + ((i * 47) % 100) / 48,
      spd: 0.16 + (i % 5) * 0.04,
      ph: i * 0.9,
    });
  }

  // -------------------------------------------------------------------------
  // 3D WebGL 4-Season Voxel Particle System (THREE.Points + BufferGeometry)
  // -------------------------------------------------------------------------
  const seasonPositions = new Float32Array(SEASON_PARTICLE_COUNT * 3);
  const seasonColors = new Float32Array(SEASON_PARTICLE_COUNT * 3);

  // Pre-allocated flat per-particle state arrays (zero per-frame allocations!)
  const spX = new Float32Array(SEASON_PARTICLE_COUNT);
  const spY = new Float32Array(SEASON_PARTICLE_COUNT);
  const spZ = new Float32Array(SEASON_PARTICLE_COUNT);
  const spHomeX = new Float32Array(SEASON_PARTICLE_COUNT);
  const spHomeY = new Float32Array(SEASON_PARTICLE_COUNT);
  const spHomeZ = new Float32Array(SEASON_PARTICLE_COUNT);
  const spSpeed = new Float32Array(SEASON_PARTICLE_COUNT);
  const spPhase = new Float32Array(SEASON_PARTICLE_COUNT);
  const spFreq = new Float32Array(SEASON_PARTICLE_COUNT);
  const spAmp = new Float32Array(SEASON_PARTICLE_COUNT);
  const spOrbitR = new Float32Array(SEASON_PARTICLE_COUNT);
  const spColorSlot = new Uint8Array(SEASON_PARTICLE_COUNT);

  const hash01 = (seed: number) => {
    const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return s - Math.floor(s);
  };

  for (let i = 0; i < SEASON_PARTICLE_COUNT; i++) {
    const r1 = hash01(i * 7 + 1);
    const r2 = hash01(i * 7 + 2);
    const r3 = hash01(i * 7 + 3);
    const r4 = hash01(i * 7 + 4);
    const r5 = hash01(i * 7 + 5);
    const r6 = hash01(i * 7 + 6);

    spX[i] = (r1 - 0.5) * 10.6;
    spY[i] = -0.3 + r2 * 5.6;
    spZ[i] = (r3 - 0.5) * 10.2;

    const anchor = SUMMER_FIREFLY_ANCHORS[i % SUMMER_FIREFLY_ANCHORS.length];
    spHomeX[i] = anchor[0] + (r4 - 0.5) * 1.15;
    spHomeY[i] = anchor[1] + (r5 - 0.25) * 1.25;
    spHomeZ[i] = anchor[2] + (r6 - 0.5) * 1.15;

    spSpeed[i] = 0.55 + r4 * 0.7;
    spPhase[i] = r5 * Math.PI * 2;
    spFreq[i] = 0.85 + r6 * 1.45;
    spAmp[i] = 0.22 + r1 * 0.5;
    spOrbitR[i] = 0.35 + r2 * 0.95;
    spColorSlot[i] = i % 5;

    const i3 = i * 3;
    seasonPositions[i3] = spX[i];
    seasonPositions[i3 + 1] = spY[i];
    seasonPositions[i3 + 2] = spZ[i];
  }

  const seasonGeo = new THREE.BufferGeometry();
  const seasonPosAttr = new THREE.BufferAttribute(seasonPositions, 3);
  seasonPosAttr.setUsage(THREE.DynamicDrawUsage);
  const seasonColAttr = new THREE.BufferAttribute(seasonColors, 3);
  seasonColAttr.setUsage(THREE.DynamicDrawUsage);
  seasonGeo.setAttribute('position', seasonPosAttr);
  seasonGeo.setAttribute('color', seasonColAttr);

  const seasonMat = new THREE.PointsMaterial({
    size: 0.21,
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    sizeAttenuation: true,
    depthWrite: false,
  });

  const seasonPoints = new THREE.Points(seasonGeo, seasonMat);
  seasonPoints.frustumCulled = false;
  islandRoot.add(seasonPoints);

  // -------------------------------------------------------------------------
  // Real 3D WebGL Voxel Fireworks Pool (THREE.Points + Pre-Allocated Buffers)
  // -------------------------------------------------------------------------
  const fireworkPositions = new Float32Array(FIREWORK_PARTICLE_COUNT * 3);
  const fireworkColors = new Float32Array(FIREWORK_PARTICLE_COUNT * 4);

  // Pre-allocated flat per-particle & per-shell state arrays (ZERO per-frame allocations!)
  const fwActive = new Uint8Array(FIREWORK_PARTICLE_COUNT); // 0=idle, 1=spark, 2=rocket head
  const fwX = new Float32Array(FIREWORK_PARTICLE_COUNT);
  const fwY = new Float32Array(FIREWORK_PARTICLE_COUNT);
  const fwZ = new Float32Array(FIREWORK_PARTICLE_COUNT);
  const fwVx = new Float32Array(FIREWORK_PARTICLE_COUNT);
  const fwVy = new Float32Array(FIREWORK_PARTICLE_COUNT);
  const fwVz = new Float32Array(FIREWORK_PARTICLE_COUNT);
  const fwR = new Float32Array(FIREWORK_PARTICLE_COUNT);
  const fwG = new Float32Array(FIREWORK_PARTICLE_COUNT);
  const fwB = new Float32Array(FIREWORK_PARTICLE_COUNT);
  const fwAge = new Float32Array(FIREWORK_PARTICLE_COUNT);
  const fwLife = new Float32Array(FIREWORK_PARTICLE_COUNT);
  const fwDrag = new Float32Array(FIREWORK_PARTICLE_COUNT);
  const fwGravity = new Float32Array(FIREWORK_PARTICLE_COUNT);
  const fwTwinkle = new Float32Array(FIREWORK_PARTICLE_COUNT);

  for (let i = 0; i < FIREWORK_PARTICLE_COUNT; i++) {
    const i3 = i * 3;
    fireworkPositions[i3] = 0;
    fireworkPositions[i3 + 1] = -9999;
    fireworkPositions[i3 + 2] = 0;
  }

  const fireworkGeo = new THREE.BufferGeometry();
  const fireworkPosAttr = new THREE.BufferAttribute(fireworkPositions, 3);
  fireworkPosAttr.setUsage(THREE.DynamicDrawUsage);
  const fireworkColAttr = new THREE.BufferAttribute(fireworkColors, 4);
  fireworkColAttr.setUsage(THREE.DynamicDrawUsage);
  fireworkGeo.setAttribute('position', fireworkPosAttr);
  fireworkGeo.setAttribute('color', fireworkColAttr);

  const fireworkMat = new THREE.PointsMaterial({
    size: 0.29,
    vertexColors: true,
    transparent: true,
    opacity: 1.0,
    sizeAttenuation: true,
    depthWrite: false,
  });

  const fireworkPoints = new THREE.Points(fireworkGeo, fireworkMat);
  fireworkPoints.frustumCulled = false;
  scene.add(fireworkPoints);

  // Single pre-allocated burst flash light that briefly bathes the voxel island below
  const fireworkLight = new THREE.PointLight(0xffd27d, 0, 15, 1.5);
  fireworkLight.position.set(0, 5.2, 0);
  scene.add(fireworkLight);

  // Pre-allocated shell pool
  const shState = new Uint8Array(FIREWORK_MAX_SHELLS); // 0=idle, 1=queued, 2=ascending
  const shDelay = new Float32Array(FIREWORK_MAX_SHELLS);
  const shX = new Float32Array(FIREWORK_MAX_SHELLS);
  const shY = new Float32Array(FIREWORK_MAX_SHELLS);
  const shZ = new Float32Array(FIREWORK_MAX_SHELLS);
  const shStartX = new Float32Array(FIREWORK_MAX_SHELLS);
  const shStartY = new Float32Array(FIREWORK_MAX_SHELLS);
  const shStartZ = new Float32Array(FIREWORK_MAX_SHELLS);
  const shTargetX = new Float32Array(FIREWORK_MAX_SHELLS);
  const shTargetY = new Float32Array(FIREWORK_MAX_SHELLS);
  const shTargetZ = new Float32Array(FIREWORK_MAX_SHELLS);
  const shProgress = new Float32Array(FIREWORK_MAX_SHELLS);
  const shDuration = new Float32Array(FIREWORK_MAX_SHELLS);
  const shTrailAccum = new Float32Array(FIREWORK_MAX_SHELLS);
  const shBurstSpeed = new Float32Array(FIREWORK_MAX_SHELLS);
  const shPaletteIdx = new Uint8Array(FIREWORK_MAX_SHELLS);
  const shHeadSlot = new Int16Array(FIREWORK_MAX_SHELLS);
  shHeadSlot.fill(-1);

  let fwCursor = 0;
  let shellCursor = 0;
  let volleyCount = 0;
  let fireworksActiveFlag = false;

  const allocFireworkSlot = (): number => {
    for (let step = 0; step < FIREWORK_PARTICLE_COUNT; step++) {
      const idx = (fwCursor + step) % FIREWORK_PARTICLE_COUNT;
      if (fwActive[idx] === 0) {
        fwCursor = (idx + 1) % FIREWORK_PARTICLE_COUNT;
        return idx;
      }
    }
    // Pool saturated during rapid clicking: recycle oldest non-rocket-head spark
    for (let step = 0; step < FIREWORK_PARTICLE_COUNT; step++) {
      const idx = (fwCursor + step) % FIREWORK_PARTICLE_COUNT;
      if (fwActive[idx] !== 2) {
        fwCursor = (idx + 1) % FIREWORK_PARTICLE_COUNT;
        return idx;
      }
    }
    const idx = fwCursor;
    fwCursor = (fwCursor + 1) % FIREWORK_PARTICLE_COUNT;
    return idx;
  };

  const clearFireworkSlot = (idx: number) => {
    fwActive[idx] = 0;
    const i3 = idx * 3;
    const i4 = idx * 4;
    fireworkPositions[i3] = 0;
    fireworkPositions[i3 + 1] = -9999;
    fireworkPositions[i3 + 2] = 0;
    fireworkColors[i4] = 0;
    fireworkColors[i4 + 1] = 0;
    fireworkColors[i4 + 2] = 0;
    fireworkColors[i4 + 3] = 0;
  };

  const spawnFireworkSpark = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    r: number,
    g: number,
    b: number,
    life: number,
    drag: number,
    gravity: number,
    twinkle: number
  ) => {
    const idx = allocFireworkSlot();
    fwActive[idx] = 1;
    fwX[idx] = x;
    fwY[idx] = y;
    fwZ[idx] = z;
    fwVx[idx] = vx;
    fwVy[idx] = vy;
    fwVz[idx] = vz;
    fwR[idx] = r;
    fwG[idx] = g;
    fwB[idx] = b;
    fwAge[idx] = 0;
    fwLife[idx] = life;
    fwDrag[idx] = drag;
    fwGravity[idx] = gravity;
    fwTwinkle[idx] = twinkle;

    const i3 = idx * 3;
    const i4 = idx * 4;
    fireworkPositions[i3] = x;
    fireworkPositions[i3 + 1] = y;
    fireworkPositions[i3 + 2] = z;
    fireworkColors[i4] = r;
    fireworkColors[i4 + 1] = g;
    fireworkColors[i4 + 2] = b;
    fireworkColors[i4 + 3] = 1.0;
  };

  const burstFireworkShell = (
    bx: number,
    by: number,
    bz: number,
    paletteIdx: number,
    burstSpeed: number
  ) => {
    const palette = FIREWORK_PALETTES_RGB[paletteIdx % FIREWORK_PALETTES_RGB.length];
    const outerCount = FIREWORK_BURST_SPARKS - 8;
    const spinOffset = Math.random() * Math.PI * 2;
    const tilt = (Math.random() - 0.5) * 0.5;
    const cosTilt = Math.cos(tilt);
    const sinTilt = Math.sin(tilt);

    // Outer 3D spherical chrysanthemum shell (42 sparks)
    for (let k = 0; k < outerCount; k++) {
      const yDir = 1 - (2 * (k + 0.5)) / outerCount;
      const rad = Math.sqrt(Math.max(0, 1 - yDir * yDir));
      const theta = k * FIREWORK_GOLDEN_ANGLE + spinOffset;

      const dx0 = Math.cos(theta) * rad;
      const dy0 = yDir;
      const dz0 = Math.sin(theta) * rad;

      // Subtle random axis tilt for organic 3D variety
      const dx = dx0;
      const dy = dy0 * cosTilt - dz0 * sinTilt;
      const dz = dy0 * sinTilt + dz0 * cosTilt;

      const speed = burstSpeed * (0.82 + Math.random() * 0.34);
      const colorSlot = (k % 5) * 3;
      spawnFireworkSpark(
        bx,
        by,
        bz,
        dx * speed,
        dy * speed + 0.35,
        dz * speed,
        palette[colorSlot],
        palette[colorSlot + 1],
        palette[colorSlot + 2],
        1.25 + Math.random() * 0.5,
        1.75,
        2.15,
        k * 1.37
      );
    }

    // Inner bright golden core ring (8 sparks)
    for (let k = 0; k < 8; k++) {
      const yDir = 1 - (2 * (k + 0.5)) / 8;
      const rad = Math.sqrt(Math.max(0, 1 - yDir * yDir));
      const theta = k * FIREWORK_GOLDEN_ANGLE + spinOffset * 1.7;
      const speed = burstSpeed * (0.42 + Math.random() * 0.18);
      spawnFireworkSpark(
        bx,
        by,
        bz,
        Math.cos(theta) * rad * speed,
        yDir * speed + 0.25,
        Math.sin(theta) * rad * speed,
        1.0,
        0.95,
        0.65,
        0.78 + Math.random() * 0.32,
        1.9,
        1.65,
        k * 2.1
      );
    }

    // Warm flash illumination onto the 3D voxel island below
    fireworkLight.position.set(bx, Math.max(2.8, by - 0.6), bz);
    fireworkLight.color.setHex(FIREWORK_FLASH_HEX[paletteIdx % FIREWORK_FLASH_HEX.length]);
    fireworkLight.intensity = 5.4 + currentNightFactor * 3.8;

    soundEngine.playClick();
  };

  const launchFireworks = () => {
    const paletteOffset = volleyCount % FIREWORK_PALETTES_RGB.length;
    volleyCount += 1;

    for (let v = 0; v < FIREWORK_VOLLEY_SPECS.length; v++) {
      const spec = FIREWORK_VOLLEY_SPECS[v];
      let slot = -1;
      for (let s = 0; s < FIREWORK_MAX_SHELLS; s++) {
        if (shState[s] === 0) {
          slot = s;
          break;
        }
      }
      if (slot === -1) {
        slot = shellCursor;
        shellCursor = (shellCursor + 1) % FIREWORK_MAX_SHELLS;
        if (shHeadSlot[slot] >= 0) {
          clearFireworkSlot(shHeadSlot[slot]);
          shHeadSlot[slot] = -1;
        }
      }

      const jx = (Math.random() - 0.5) * 0.65;
      const jy = (Math.random() - 0.5) * 0.38;
      const jz = (Math.random() - 0.5) * 0.65;

      shState[slot] = 1;
      shDelay[slot] = spec.delay;
      shStartX[slot] = spec.startX + jx * 0.5;
      shStartY[slot] = spec.startY;
      shStartZ[slot] = spec.startZ + jz * 0.5;
      shX[slot] = shStartX[slot];
      shY[slot] = shStartY[slot];
      shZ[slot] = shStartZ[slot];
      shTargetX[slot] = spec.targetX + jx;
      shTargetY[slot] = spec.targetY + jy;
      shTargetZ[slot] = spec.targetZ + jz;
      shProgress[slot] = 0;
      shDuration[slot] = spec.duration;
      shTrailAccum[slot] = 0;
      shBurstSpeed[slot] = spec.burstSpeed;
      shPaletteIdx[slot] = (v + paletteOffset) % FIREWORK_PALETTES_RGB.length;
      shHeadSlot[slot] = -1;
    }

    fireworksActiveFlag = true;
  };

  const disposeFireworks = () => {
    scene.remove(fireworkPoints);
    scene.remove(fireworkLight);
    fireworkGeo.dispose();
    fireworkMat.dispose();
    fireworkLight.dispose();
  };

  // Interactive roots for raycasting
  const interactiveRoots = Object.values(landmarks).map((l) => l.group);

  let activeLandmarkId: LandmarkZoneId = 'yard';
  let hoveredLandmarkId: LandmarkZoneId | null = null;
  let currentNightFactor = 0;
  let currentSeason: TownSeason = 'spring';

  const applySeasonPalette = (season: TownSeason) => {
    const palette = SEASON_PALETTE_RGB[season];
    for (let i = 0; i < SEASON_PARTICLE_COUNT; i++) {
      const s3 = spColorSlot[i] * 3;
      const i3 = i * 3;
      seasonColors[i3] = palette[s3];
      seasonColors[i3 + 1] = palette[s3 + 1];
      seasonColors[i3 + 2] = palette[s3 + 2];
    }
    seasonColAttr.needsUpdate = true;

    if (season === 'spring') {
      seasonMat.size = 0.21;
      seasonMat.opacity = 0.92;
    } else if (season === 'summer') {
      seasonMat.size = 0.23;
      seasonMat.opacity = 0.95;
    } else if (season === 'autumn') {
      seasonMat.size = 0.23;
      seasonMat.opacity = 0.94;
    } else {
      seasonMat.size = 0.2;
      seasonMat.opacity = 0.96;
    }
  };

  applySeasonPalette(currentSeason);

  const setSeason = (season: TownSeason) => {
    currentSeason = season;
    applySeasonPalette(season);
  };

  const disposeSeasonalParticles = () => {
    islandRoot.remove(seasonPoints);
    seasonGeo.dispose();
    seasonMat.dispose();
  };

  const setHoveredLandmark = (id: LandmarkZoneId | null) => {
    hoveredLandmarkId = id;
  };

  const setActiveZone = (zone: WorldZone) => {
    activeLandmarkId = mapZoneToLandmark(zone);
  };

  const setNightFactor = (nf: number) => {
    currentNightFactor = nf;
  };

  // Helper to update rising/falling voxel particle
  const updateParticle = (p: FloatingParticle, elapsed: number) => {
    const progress = (elapsed * p.speed + p.phase) % 1;
    p.mesh.position.set(
      p.origin.x + p.driftX * progress,
      p.origin.y + p.maxRise * progress,
      p.origin.z + p.driftZ * progress
    );
    const fade = Math.sin(progress * Math.PI);
    p.mesh.scale.setScalar(Math.max(0.05, p.baseScale * (0.45 + 0.8 * fade)));
    p.mesh.rotation.y = elapsed * 1.1 + p.phase * 6;
  };

  // Per-frame animation callback
  const animate = (elapsed: number, dt: number) => {
    // Gentle sky-island bobbing
    islandRoot.position.y = Math.sin(elapsed * 1.1) * 0.13;

    // Satellite mini-islets bobbing
    for (const sat of satIslets) {
      sat.group.position.y = sat.baseY + Math.sin(elapsed * 1.35 + sat.phase) * 0.16;
      sat.group.rotation.y = Math.sin(elapsed * 0.35 + sat.phase) * 0.08;
    }

    // Floating underside crystal shards
    for (const shard of crystalShards) {
      shard.mesh.position.y =
        shard.basePos.y + Math.sin(elapsed * 1.9 + shard.phase) * shard.bobAmp;
      shard.mesh.rotation.y = elapsed * shard.spinSpeed;
    }

    // Windmill blades continuous spin
    if (windmillBladesPivot) {
      windmillBladesPivot.rotation.z -= dt * 1.85;
    }

    // Farm chicken gentle pecking hop
    if (chickenGroup) {
      chickenGroup.position.y = 0.1 + Math.abs(Math.sin(elapsed * 3.4)) * 0.05;
      chickenGroup.rotation.y = Math.sin(elapsed * 0.9) * 0.6;
    }

    // Pond koi circling smoothly + wagging tail
    if (koiPivot) {
      koiPivot.rotation.y = elapsed * 0.95;
    }
    if (koiTail) {
      koiTail.rotation.y = Math.sin(elapsed * 9.0) * 0.45;
    }

    // Steam train gliding along southern rail track (pauses briefly at station!)
    if (trainGroup) {
      const cycle = (elapsed * 0.24) % 1; // ~4.16s per pass
      // Smooth stop in the middle [0.42 .. 0.56]
      let u: number;
      if (cycle < 0.42) {
        const s = cycle / 0.42;
        u = 0.5 * (1 - Math.pow(1 - s, 1.55));
      } else if (cycle < 0.56) {
        u = 0.5;
      } else {
        const s = (cycle - 0.56) / 0.44;
        u = 0.5 + 0.5 * Math.pow(s, 1.55);
      }
      const xPos = -2.95 + u * 5.9;
      trainGroup.position.x = xPos;
      // Scale cleanly down inside the west/east tunnels so wrap-around is seamless
      const edgeFade = Math.min(1, Math.max(0, (3.0 - Math.abs(xPos)) / 0.55));
      trainGroup.scale.set(edgeFade, edgeFade, edgeFade);
      const wheelSpin = cycle >= 0.42 && cycle < 0.56 ? 0 : dt * 6.5;
      for (const w of trainWheels) {
        w.rotation.y += wheelSpin;
      }
    }

    // Chimney smoke, hot spring steam, sakura petals, waterfall drops, train steam
    for (const sp of smokeParticles) updateParticle(sp, elapsed);
    for (const st of steamParticles) updateParticle(st, elapsed);
    for (const pt of sakuraPetals) updateParticle(pt, elapsed);
    for (const wd of waterfallDrops) updateParticle(wd, elapsed);
    for (const ts of trainSteamParticles) updateParticle(ts, elapsed);

    // Market glowing lanterns gentle breeze sway
    for (const ln of marketLanterns) {
      ln.mesh.rotation.z = Math.sin(elapsed * 2.4 + ln.phase) * 0.14;
      ln.mesh.position.x = ln.baseX + Math.sin(elapsed * 2.4 + ln.phase) * 0.025;
    }

    // Dungeon crystals & Dorm wisps
    dungeonCrystals.forEach((c, i) => {
      c.mesh.rotation.y = elapsed * (1.2 + i * 0.25);
      c.mesh.position.y = c.baseY + Math.sin(elapsed * 2.6 + i) * 0.08;
    });
    dormWisps.forEach((w, i) => {
      const a = elapsed * 1.45 + (i / dormWisps.length) * Math.PI * 2;
      w.position.set(
        Math.cos(a) * 0.82,
        1.4 + Math.sin(elapsed * 2.6 + i * 1.4) * 0.38,
        Math.sin(a) * 0.82
      );
      w.rotation.x = elapsed * 2.0;
      w.rotation.y = elapsed * 1.5;
    });

    // Current-location floating golden beacon
    const bPos = landmarkMeta[activeLandmarkId].beaconPos;
    beaconGroup.position.set(
      bPos[0],
      bPos[1] + Math.sin(elapsed * 3.0) * 0.14,
      bPos[2]
    );
    beaconDiamond.rotation.y = elapsed * 1.8;
    beaconHalo.rotation.z = -elapsed * 1.4;
    const beaconScale = 0.92 + Math.sin(elapsed * 3.6) * 0.1;
    beaconHalo.scale.setScalar(beaconScale);

    // Landmark hover lift & glowing selection ring
    const hoverDamp = 1 - Math.exp(-dt * 12);
    for (const key of Object.keys(landmarks) as LandmarkZoneId[]) {
      const lm = landmarks[key];
      const isHovered = hoveredLandmarkId === key;
      const isCurrent = activeLandmarkId === key;
      const targetHover = isHovered ? 1 : 0;
      lm.hoverAmount += (targetHover - lm.hoverAmount) * hoverDamp;

      lm.group.position.y = lm.baseY + lm.hoverAmount * 0.12;
      const sc = 1 + lm.hoverAmount * 0.055;
      lm.group.scale.setScalar(sc);

      const ringOpacity = isHovered
        ? 0.88
        : isCurrent
          ? 0.42 + Math.sin(elapsed * 3.0) * 0.14
          : 0.0;
      lm.ringMat.opacity += (ringOpacity - lm.ringMat.opacity) * hoverDamp;
      lm.ringMesh.rotation.z = elapsed * (isHovered ? 1.2 : 0.45);
    }

    // Animate all 8 outer floating archipelago islands + rotating lighthouse beam + ghost ship + blue whale + radar + sky-train!
    outerArch.animate(elapsed, dt, currentNightFactor);

    // Dynamic emissive glow response to Day / Dusk / Night
    for (const g of glowEntries) {
      const base =
        g.dayIntensity + (g.nightIntensity - g.dayIntensity) * currentNightFactor;
      const pulse = g.pulseAmp
        ? Math.sin(elapsed * (g.pulseSpeed ?? 2) + (g.phase ?? 0)) * g.pulseAmp
        : 0;
      g.mat.emissiveIntensity = Math.max(0, base + pulse);
    }

    // Drifting sky clouds
    for (const cl of clouds) {
      const a = cl.angle + elapsed * cl.speed;
      cl.group.position.set(
        Math.cos(a) * cl.radius,
        cl.baseY + Math.sin(elapsed * 0.7 + cl.angle) * 0.14,
        Math.sin(a) * cl.radius
      );
      cl.group.rotation.y = -a;
    }

    // Twinkling stars & fireflies
    starField.rotation.y = elapsed * 0.018;
    starMat.opacity = Math.max(0, currentNightFactor * 0.95 - 0.05);
    celestialOrb.rotation.y = elapsed * 0.25;

    const fireflyVis = 0.22 + currentNightFactor * 0.78;
    fireflyMat.opacity = fireflyVis;
    for (const f of fireflies) {
      const a = f.a + elapsed * f.spd;
      f.mesh.position.set(
        Math.cos(a) * f.r,
        f.y + Math.sin(elapsed * 2.2 + f.ph) * 0.28,
        Math.sin(a) * f.r
      );
      const s = (0.55 + 0.55 * Math.sin(elapsed * 4.2 + f.ph)) * (0.45 + currentNightFactor * 0.65);
      f.mesh.scale.setScalar(Math.max(0.05, s));
    }

    // 3D WebGL 4-Season Voxel Particles (in-place buffer updates, zero allocations)
    if (currentSeason === 'summer') {
      const palette = SEASON_PALETTE_RGB.summer;
      for (let i = 0; i < SEASON_PARTICLE_COUNT; i++) {
        const i3 = i * 3;
        const ph = spPhase[i];
        const freq = spFreq[i];
        const r = spOrbitR[i];
        const angle = elapsed * (0.35 + spSpeed[i] * 0.35) + ph;

        seasonPositions[i3] = spHomeX[i] + Math.cos(angle) * r;
        seasonPositions[i3 + 1] =
          spHomeY[i] + Math.sin(elapsed * (1.25 + freq * 0.55) + ph) * 0.42;
        seasonPositions[i3 + 2] = spHomeZ[i] + Math.sin(angle * 0.9 + ph) * r;

        const glow = 0.58 + 0.42 * (0.5 + 0.5 * Math.sin(elapsed * (2.6 + freq) + ph * 1.7));
        const s3 = spColorSlot[i] * 3;
        seasonColors[i3] = palette[s3] * glow;
        seasonColors[i3 + 1] = palette[s3 + 1] * glow;
        seasonColors[i3 + 2] = palette[s3 + 2] * glow;
      }
      seasonPosAttr.needsUpdate = true;
      seasonColAttr.needsUpdate = true;
    } else if (currentSeason === 'spring') {
      for (let i = 0; i < SEASON_PARTICLE_COUNT; i++) {
        const ph = spPhase[i];
        const freq = spFreq[i];
        const spd = spSpeed[i];

        spX[i] += (0.42 + Math.sin(elapsed * 0.7 + ph) * 0.14) * dt;
        spY[i] -= (0.46 * spd) * dt;
        spZ[i] += (0.2 + Math.cos(elapsed * 0.6 + ph) * 0.1) * dt;

        if (spY[i] < -0.45) spY[i] = 5.25;
        if (spX[i] > 5.5) spX[i] = -5.5;
        if (spZ[i] > 5.3) spZ[i] = -5.3;

        const i3 = i * 3;
        seasonPositions[i3] = spX[i] + Math.sin(elapsed * freq + ph) * spAmp[i] * 0.55;
        seasonPositions[i3 + 1] = spY[i];
        seasonPositions[i3 + 2] = spZ[i] + Math.cos(elapsed * (freq * 0.85) + ph) * spAmp[i] * 0.45;
      }
      seasonPosAttr.needsUpdate = true;
    } else if (currentSeason === 'autumn') {
      for (let i = 0; i < SEASON_PARTICLE_COUNT; i++) {
        const ph = spPhase[i];
        const freq = spFreq[i];
        const spd = spSpeed[i];

        spX[i] += (-0.28 + Math.sin(elapsed * (freq * 0.9) + ph) * 0.25) * dt;
        spY[i] -= (0.58 * spd) * dt;
        spZ[i] += (0.24 + Math.cos(elapsed * (freq * 0.75) + ph) * 0.22) * dt;

        if (spY[i] < -0.45) spY[i] = 5.25;
        if (spX[i] < -5.5) spX[i] = 5.5;
        if (spX[i] > 5.5) spX[i] = -5.5;
        if (spZ[i] > 5.3) spZ[i] = -5.3;
        if (spZ[i] < -5.3) spZ[i] = 5.3;

        const i3 = i * 3;
        seasonPositions[i3] = spX[i] + Math.sin(elapsed * (freq * 1.45) + ph) * spAmp[i] * 0.75;
        seasonPositions[i3 + 1] = spY[i] + Math.sin(elapsed * (freq * 2.1) + ph) * 0.08;
        seasonPositions[i3 + 2] = spZ[i] + Math.cos(elapsed * (freq * 1.25) + ph) * spAmp[i] * 0.65;
      }
      seasonPosAttr.needsUpdate = true;
    } else {
      // winter: crisp sparkling ice-white 3D snowflakes drifting continuously
      const palette = SEASON_PALETTE_RGB.winter;
      for (let i = 0; i < SEASON_PARTICLE_COUNT; i++) {
        const ph = spPhase[i];
        const freq = spFreq[i];
        const spd = spSpeed[i];

        spX[i] += (0.14 + Math.sin(elapsed * 0.55 + ph) * 0.16) * dt;
        spY[i] -= (0.86 * spd) * dt;
        spZ[i] += (0.12 + Math.cos(elapsed * 0.5 + ph) * 0.14) * dt;

        if (spY[i] < -0.55) spY[i] = 5.35;
        if (spX[i] > 5.5) spX[i] = -5.5;
        if (spX[i] < -5.5) spX[i] = 5.5;
        if (spZ[i] > 5.3) spZ[i] = -5.3;
        if (spZ[i] < -5.3) spZ[i] = 5.3;

        const i3 = i * 3;
        seasonPositions[i3] = spX[i] + Math.sin(elapsed * (freq * 0.85) + ph) * spAmp[i] * 0.42;
        seasonPositions[i3 + 1] = spY[i];
        seasonPositions[i3 + 2] = spZ[i] + Math.cos(elapsed * (freq * 0.8) + ph) * spAmp[i] * 0.38;

        const sparkle = 0.82 + 0.18 * (0.5 + 0.5 * Math.sin(elapsed * 4.2 + ph * 2.3));
        const s3 = spColorSlot[i] * 3;
        seasonColors[i3] = palette[s3] * sparkle;
        seasonColors[i3 + 1] = palette[s3 + 1] * sparkle;
        seasonColors[i3 + 2] = palette[s3 + 2] * sparkle;
      }
      seasonPosAttr.needsUpdate = true;
      seasonColAttr.needsUpdate = true;
    }

    // Real 3D WebGL Voxel Fireworks simulation (in-place typed-array updates, zero allocations)
    if (fireworksActiveFlag) {
      let anyRunning = false;

      // 1. Update queued & ascending firework shells
      for (let s = 0; s < FIREWORK_MAX_SHELLS; s++) {
        const state = shState[s];
        if (state === 0) continue;

        if (state === 1) {
          shDelay[s] -= dt;
          if (shDelay[s] <= 0) {
            shState[s] = 2;
            const headIdx = allocFireworkSlot();
            fwActive[headIdx] = 2;
            shHeadSlot[s] = headIdx;
            const i3 = headIdx * 3;
            const i4 = headIdx * 4;
            fireworkPositions[i3] = shStartX[s];
            fireworkPositions[i3 + 1] = shStartY[s];
            fireworkPositions[i3 + 2] = shStartZ[s];
            fireworkColors[i4] = 1.0;
            fireworkColors[i4 + 1] = 0.94;
            fireworkColors[i4 + 2] = 0.62;
            fireworkColors[i4 + 3] = 1.0;
          }
          anyRunning = true;
          continue;
        }

        // state === 2: ascending bright golden voxel rocket
        shProgress[s] += dt / shDuration[s];
        const u = shProgress[s] >= 1 ? 1 : shProgress[s];
        const inv = 1 - u;
        const easedY = 1 - inv * inv * Math.sqrt(inv);
        const wobble = Math.sin(u * 10.5 + s * 1.9) * 0.055 * inv;

        const curX = shStartX[s] + (shTargetX[s] - shStartX[s]) * u + wobble;
        const curY = shStartY[s] + (shTargetY[s] - shStartY[s]) * easedY;
        const curZ = shStartZ[s] + (shTargetZ[s] - shStartZ[s]) * u - wobble * 0.7;
        shX[s] = curX;
        shY[s] = curY;
        shZ[s] = curZ;

        const headIdx = shHeadSlot[s];
        if (headIdx >= 0) {
          const i3 = headIdx * 3;
          const i4 = headIdx * 4;
          fireworkPositions[i3] = curX;
          fireworkPositions[i3 + 1] = curY;
          fireworkPositions[i3 + 2] = curZ;
          const glint = 0.88 + 0.12 * Math.sin(elapsed * 32 + s);
          fireworkColors[i4] = 1.0;
          fireworkColors[i4 + 1] = 0.92 * glint;
          fireworkColors[i4 + 2] = 0.56 * glint;
          fireworkColors[i4 + 3] = 1.0;
        }

        shTrailAccum[s] += dt;
        if (shTrailAccum[s] >= 0.036 && u < 0.95) {
          shTrailAccum[s] = 0;
          spawnFireworkSpark(
            curX,
            curY - 0.06,
            curZ,
            (Math.random() - 0.5) * 0.45,
            -0.6 - Math.random() * 0.35,
            (Math.random() - 0.5) * 0.45,
            1.0,
            0.78 + Math.random() * 0.16,
            0.35,
            0.24 + Math.random() * 0.14,
            1.35,
            0.95,
            s * 3.1
          );
        }

        if (u >= 1) {
          if (headIdx >= 0) {
            clearFireworkSlot(headIdx);
            shHeadSlot[s] = -1;
          }
          shState[s] = 0;
          burstFireworkShell(
            shTargetX[s],
            shTargetY[s],
            shTargetZ[s],
            shPaletteIdx[s],
            shBurstSpeed[s]
          );
        }
        anyRunning = true;
      }

      // 2. Integrate active 3D voxel sparks with air drag, 3D gravity droop & smooth fade-out
      for (let i = 0; i < FIREWORK_PARTICLE_COUNT; i++) {
        const mode = fwActive[i];
        if (mode === 0) continue;
        if (mode === 2) {
          anyRunning = true;
          continue;
        }

        const age = fwAge[i] + dt;
        const life = fwLife[i];
        if (age >= life) {
          clearFireworkSlot(i);
          continue;
        }

        fwAge[i] = age;
        const dragDamp = Math.exp(-fwDrag[i] * dt);
        const vx = fwVx[i] * dragDamp;
        const vy = fwVy[i] * dragDamp - fwGravity[i] * dt;
        const vz = fwVz[i] * dragDamp;
        fwVx[i] = vx;
        fwVy[i] = vy;
        fwVz[i] = vz;

        const nx = fwX[i] + vx * dt;
        const ny = fwY[i] + vy * dt;
        const nz = fwZ[i] + vz * dt;
        fwX[i] = nx;
        fwY[i] = ny;
        fwZ[i] = nz;

        const i3 = i * 3;
        fireworkPositions[i3] = nx;
        fireworkPositions[i3 + 1] = ny;
        fireworkPositions[i3 + 2] = nz;

        const t = age / life;
        const remain = 1 - t;
        const hotFlash = t < 0.1 ? (1 - t * 10) * 0.52 : 0;
        const twinkle =
          t > 0.62 ? 0.62 + 0.38 * Math.sin(elapsed * 26 + fwTwinkle[i]) : 1.0;
        const alpha = Math.min(1, remain * 1.48) * remain * twinkle;

        const i4 = i * 4;
        fireworkColors[i4] = fwR[i] + (1 - fwR[i]) * hotFlash;
        fireworkColors[i4 + 1] = fwG[i] + (1 - fwG[i]) * hotFlash;
        fireworkColors[i4 + 2] = fwB[i] + (0.94 - fwB[i]) * hotFlash;
        fireworkColors[i4 + 3] = alpha;

        anyRunning = true;
      }

      // 3. Smoothly decay burst PointLight intensity back to 0
      if (fireworkLight.intensity > 0.02) {
        fireworkLight.intensity *= Math.exp(-dt * 4.4);
        if (fireworkLight.intensity <= 0.02) {
          fireworkLight.intensity = 0;
        } else {
          anyRunning = true;
        }
      }

      fireworkPosAttr.needsUpdate = true;
      fireworkColAttr.needsUpdate = true;
      fireworksActiveFlag = anyRunning;
    }
  };

  return {
    interactiveRoots,
    orbMat,
    celestialOrb,
    cloudMat,
    setHoveredLandmark,
    setActiveZone,
    setNightFactor,
    setSeason,
    launchFireworks,
    disposeSeasonalParticles,
    disposeFireworks,
    animate,
  };
}

// ---------------------------------------------------------------------------
// Main Component: PixelIsland3DModal
// ---------------------------------------------------------------------------

export function PixelIsland3DModal({
  open,
  currentZone,
  onSelectZone,
  onClose,
}: PixelIsland3DModalProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);

  const [skyTime, setSkyTime] = useState<SkyTimeId>('day');
  const [season, setSeason] = useState<TownSeason>(() => loadTownSeason());
  const [autoOrbit, setAutoOrbit] = useState(true);
  const [hoveredLandmark, setHoveredLandmark] = useState<LandmarkZoneId | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [focusViewId, setFocusViewId] = useState<'all' | 'core' | OuterArchipelagoLandmarkId>('all');
  const [teleportTab, setTeleportTab] = useState<TeleportTabId>('all');
  const [teleportBarCollapsed, setTeleportBarCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight <= 480 : false
  );

  const landmarkMeta = useMemo(() => buildAllLandmarkMeta(), [open]);
  const landmarkMetaRef = useRef(landmarkMeta);
  landmarkMetaRef.current = landmarkMeta;

  const skyTimeRef = useRef<SkyTimeId>(skyTime);
  const seasonRef = useRef<TownSeason>(season);
  const autoOrbitRef = useRef<boolean>(autoOrbit);
  const currentZoneRef = useRef<WorldZone>(currentZone);
  const onSelectZoneRef = useRef(onSelectZone);
  const onCloseRef = useRef(onClose);

  const orbitRef = useRef({
    yaw: 0.42,
    pitch: 0.52,
    distance: 23.0,
    targetYaw: 0.42,
    targetPitch: 0.52,
    targetDistance: 23.0,
    lookX: 0,
    lookY: 0.35,
    lookZ: 0,
    targetLookX: 0,
    targetLookY: 0.35,
    targetLookZ: 0,
    dragging: false,
    downX: 0,
    downY: 0,
    lastX: 0,
    lastY: 0,
    movedDist: 0,
  });

  const sceneCtxRef = useRef<DioramaContext | null>(null);

  // Sync live 4-season state across tabs & components
  useEffect(() => {
    const onSeasonChanged = (e: Event) => {
      const custom = e as CustomEvent<TownSeason>;
      if (
        custom.detail === 'spring' ||
        custom.detail === 'summer' ||
        custom.detail === 'autumn' ||
        custom.detail === 'winter'
      ) {
        setSeason(custom.detail);
      } else {
        setSeason(loadTownSeason());
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === 'dongdong_town_season_v1') {
        setSeason(loadTownSeason());
      }
    };
    window.addEventListener('dongdong:season-changed', onSeasonChanged);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('dongdong:season-changed', onSeasonChanged);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  useEffect(() => {
    skyTimeRef.current = skyTime;
    seasonRef.current = season;
    if (sceneCtxRef.current) {
      sceneCtxRef.current.applySky(SKY_PRESETS[skyTime], season);
      sceneCtxRef.current.setSeason(season);
    }
  }, [skyTime, season]);

  useEffect(() => {
    autoOrbitRef.current = autoOrbit;
  }, [autoOrbit]);

  useEffect(() => {
    currentZoneRef.current = currentZone;
    if (sceneCtxRef.current) {
      sceneCtxRef.current.setActiveZone(currentZone);
    }
  }, [currentZone]);

  useEffect(() => {
    onSelectZoneRef.current = onSelectZone;
  }, [onSelectZone]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Reset camera & hover state on open
  useEffect(() => {
    if (!open) return;
    setSeason(loadTownSeason());
    setHoveredLandmark(null);
    setTooltipPos(null);
    setFocusViewId('all');
    orbitRef.current.targetYaw = 0.42;
    orbitRef.current.targetPitch = 0.55;
    orbitRef.current.targetDistance = 25.2;
    orbitRef.current.targetLookX = 0;
    orbitRef.current.targetLookY = 0.2;
    orbitRef.current.targetLookZ = 0;
  }, [open]);

  // ESC key closes modal
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') {
        soundEngine.playClick();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  // Mount & manage the Three.js WebGL Floating Island Diorama
  useEffect(() => {
    if (!open) return;
    const container = stageRef.current;
    if (!container) return;

    setWebglError(null);

    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 200);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('当前浏览器环境暂不支持 WebGL 3D 渲染，请开启硬件加速后重试。');
      return;
    }

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 160);
    const lookTarget = new THREE.Vector3(0, 0.35, 0);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = SKY_PRESETS[skyTimeRef.current].exposure;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.replaceChildren(renderer.domElement);

    // Real-time 3D Lights
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x4d7c0f, 1.05);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff7dd, 2.35);
    sunLight.position.set(9, 13, 8);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 56;
    const shadowExtent = 16.5;
    sunLight.shadow.camera.left = -shadowExtent;
    sunLight.shadow.camera.right = shadowExtent;
    sunLight.shadow.camera.top = shadowExtent;
    sunLight.shadow.camera.bottom = -shadowExtent;
    sunLight.shadow.bias = -0.0007;
    scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(0xbae6fd, 0.72);
    fillLight.position.set(-8, 6, -7);
    scene.add(fillLight);

    // Localized atmospheric point lights (ramp up at Dusk/Night)
    const cabinWarmLight = new THREE.PointLight(0xffb454, 0.5, 6.5);
    cabinWarmLight.position.set(0, 1.4, -0.6);
    scene.add(cabinWarmLight);

    const marketGlowLight = new THREE.PointLight(0xf97316, 0.6, 5.5);
    marketGlowLight.position.set(2.55, 1.5, 1.2);
    scene.add(marketGlowLight);

    const dungeonGlowLight = new THREE.PointLight(0x6366f1, 0.8, 5.0);
    dungeonGlowLight.position.set(-4.35, 0.6, -0.05);
    scene.add(dungeonGlowLight);

    const dormGlowLight = new THREE.PointLight(0xc084fc, 0.8, 5.0);
    dormGlowLight.position.set(4.15, 1.4, -0.15);
    scene.add(dormGlowLight);

    // Build the full Floating Voxel Archipelago Diorama (Central Dongdong Island + 8 Outer Islands + Sky-Railway)
    const diorama = buildIslandDiorama(scene, landmarkMetaRef.current);
    diorama.setActiveZone(currentZoneRef.current);
    diorama.setSeason(seasonRef.current);

    const applySky = (preset: SkyPreset, activeSeason: TownSeason) => {
      sunLight.color.setHex(preset.sunColor);
      sunLight.intensity = preset.sunIntensity;
      sunLight.position.set(preset.sunPos[0], preset.sunPos[1], preset.sunPos[2]);

      hemiLight.color.setHex(preset.hemiSky);
      hemiLight.groundColor.setHex(preset.hemiGround);
      hemiLight.intensity = preset.hemiIntensity;

      fillLight.color.setHex(preset.fillColor);
      fillLight.intensity = preset.fillIntensity;

      // Subtle cool icy tint on ambient sky & fill lights in Winter
      if (activeSeason === 'winter') {
        hemiLight.color.lerp(WINTER_HEMI_SKY_TINT, 0.42);
        hemiLight.groundColor.lerp(WINTER_HEMI_GROUND_TINT, 0.28);
        hemiLight.intensity = preset.hemiIntensity * 1.08;
        fillLight.color.lerp(WINTER_FILL_TINT, 0.35);
        fillLight.intensity = preset.fillIntensity * 1.1;
        sunLight.color.lerp(WINTER_FILL_TINT, 0.14);
      }

      diorama.orbMat.color.setHex(preset.orbColor);
      diorama.orbMat.emissive.setHex(preset.orbColor);
      diorama.celestialOrb.position.set(
        preset.orbPos[0],
        preset.orbPos[1],
        preset.orbPos[2]
      );

      diorama.cloudMat.color.setHex(preset.cloudColor);
      diorama.cloudMat.emissive.setHex(preset.cloudEmissive);
      diorama.cloudMat.opacity = preset.cloudOpacity;

      cabinWarmLight.intensity = 0.35 + preset.ambientGlow * 1.45;
      marketGlowLight.intensity = 0.4 + preset.ambientGlow * 1.65;
      dungeonGlowLight.intensity = 0.65 + preset.ambientGlow * 1.4;
      dormGlowLight.intensity = 0.65 + preset.ambientGlow * 1.4;

      renderer.toneMappingExposure = preset.exposure;
      diorama.setNightFactor(preset.nightFactor);
    };

    applySky(SKY_PRESETS[skyTimeRef.current], seasonRef.current);

    sceneCtxRef.current = {
      scene,
      applySky,
      setSeason: diorama.setSeason,
      setHoveredLandmark: diorama.setHoveredLandmark,
      setActiveZone: diorama.setActiveZone,
      launchFireworks: diorama.launchFireworks,
      getInteractiveRoots: () => diorama.interactiveRoots,
    };

    // Raycaster for 3D landmark hover & click-to-teleport
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const dom = renderer.domElement;

    const pickLandmark = (clientX: number, clientY: number): LandmarkZoneId | null => {
      const rect = dom.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(diorama.interactiveRoots, true);
      for (const hit of hits) {
        const zid = hit.object.userData.zoneId as LandmarkZoneId | undefined;
        if (zid) return zid;
      }
      return null;
    };

    let lastHovered: LandmarkZoneId | null = null;
    const activeTouchPointers = new Map<number, { x: number; y: number }>();
    let prevPinchDist: number | null = null;

    const getPinchDistance = (): number | null => {
      if (activeTouchPointers.size < 2) return null;
      const pts = Array.from(activeTouchPointers.values());
      return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    };

    const onPointerDown = (e: PointerEvent) => {
      activeTouchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activeTouchPointers.size >= 2) {
        orbitRef.current.dragging = false;
        prevPinchDist = getPinchDistance();
        return;
      }
      const orb = orbitRef.current;
      orb.dragging = true;
      orb.downX = e.clientX;
      orb.downY = e.clientY;
      orb.lastX = e.clientX;
      orb.lastY = e.clientY;
      orb.movedDist = 0;
      try {
        dom.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic capture errors
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (activeTouchPointers.has(e.pointerId)) {
        activeTouchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (activeTouchPointers.size >= 2) {
        const curDist = getPinchDistance();
        if (curDist !== null && prevPinchDist !== null) {
          const delta = (prevPinchDist - curDist) * 0.045;
          orbitRef.current.targetDistance = Math.max(
            6.5,
            Math.min(34.0, orbitRef.current.targetDistance + delta)
          );
        }
        prevPinchDist = curDist;
        return;
      }
      const orb = orbitRef.current;
      if (orb.dragging) {
        const dx = e.clientX - orb.lastX;
        const dy = e.clientY - orb.lastY;
        orb.lastX = e.clientX;
        orb.lastY = e.clientY;
        orb.movedDist += Math.hypot(dx, dy);

        orb.targetYaw -= dx * 0.0095;
        orb.targetPitch = Math.max(
          0.16,
          Math.min(1.18, orb.targetPitch + dy * 0.0075)
        );
        if (orb.movedDist > 6 && lastHovered !== null) {
          lastHovered = null;
          diorama.setHoveredLandmark(null);
          setHoveredLandmark(null);
          setTooltipPos(null);
        }
        return;
      }

      // Raycast hover detection
      const picked = pickLandmark(e.clientX, e.clientY);
      if (picked !== lastHovered) {
        lastHovered = picked;
        diorama.setHoveredLandmark(picked);
        setHoveredLandmark(picked);
      }
      if (picked) {
        const rect = container.getBoundingClientRect();
        setTooltipPos({
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
        });
      } else {
        setTooltipPos(null);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      activeTouchPointers.delete(e.pointerId);
      if (activeTouchPointers.size < 2) {
        prevPinchDist = null;
      }
      const orb = orbitRef.current;
      const wasClick = orb.dragging && orb.movedDist < 6;
      orb.dragging = false;
      if (dom.hasPointerCapture(e.pointerId)) {
        dom.releasePointerCapture(e.pointerId);
      }
      if (wasClick) {
        const picked = pickLandmark(e.clientX, e.clientY);
        if (picked) {
          soundEngine.playDoorOpen();
          onSelectZoneRef.current(picked);
          onCloseRef.current();
        }
      }
    };

    const onPointerLeave = () => {
      if (!orbitRef.current.dragging && lastHovered !== null) {
        lastHovered = null;
        diorama.setHoveredLandmark(null);
        setHoveredLandmark(null);
        setTooltipPos(null);
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY * 0.0085;
      orbitRef.current.targetDistance = Math.max(
        6.5,
        Math.min(34.0, orbitRef.current.targetDistance + delta)
      );
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerUp);
    dom.addEventListener('pointerleave', onPointerLeave);
    dom.addEventListener('wheel', onWheel, { passive: false });

    // Main Render & Animation Loop + Graceful WebGL Context Loss Recovery
    let rafId = 0;
    let destroyed = false;
    let contextLost = false;
    let lastTime = performance.now();
    let elapsed = 0;

    const syncViewportSize = (rawW: number, rawH: number) => {
      if (destroyed || contextLost) return;
      const w = Math.max(Math.floor(rawW), 200);
      const h = Math.max(Math.floor(rawH), 200);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
    };

    const tick = (now: number) => {
      if (destroyed || contextLost) {
        rafId = 0;
        return;
      }
      rafId = window.requestAnimationFrame(tick);
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;

      const orb = orbitRef.current;
      if (autoOrbitRef.current && !orb.dragging) {
        orb.targetYaw += dt * 0.22;
      }

      const damp = 1 - Math.exp(-dt * 9.5);
      orb.yaw += (orb.targetYaw - orb.yaw) * damp;
      orb.pitch += (orb.targetPitch - orb.pitch) * damp;
      orb.distance += (orb.targetDistance - orb.distance) * damp;
      orb.lookX += (orb.targetLookX - orb.lookX) * damp;
      orb.lookY += (orb.targetLookY - orb.lookY) * damp;
      orb.lookZ += (orb.targetLookZ - orb.lookZ) * damp;

      lookTarget.set(orb.lookX, orb.lookY, orb.lookZ);
      const horiz = Math.cos(orb.pitch) * orb.distance;
      camera.position.set(
        lookTarget.x + Math.sin(orb.yaw) * horiz,
        lookTarget.y + Math.sin(orb.pitch) * orb.distance,
        lookTarget.z + Math.cos(orb.yaw) * horiz
      );
      camera.lookAt(lookTarget);

      diorama.animate(elapsed, dt);
      renderer.render(scene, camera);
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onContextRestored = () => {
      if (destroyed) return;
      contextLost = false;
      lastTime = performance.now();
      syncViewportSize(container.clientWidth, container.clientHeight);
      if (!rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    dom.addEventListener('webglcontextlost', onContextLost, false);
    dom.addEventListener('webglcontextrestored', onContextRestored, false);

    // Responsive ResizeObserver
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const cr = entry.contentRect;
        syncViewportSize(cr.width, cr.height);
      }
    });
    resizeObserver.observe(container);

    rafId = window.requestAnimationFrame(tick);

    return () => {
      destroyed = true;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      resizeObserver.disconnect();
      dom.removeEventListener('webglcontextlost', onContextLost);
      dom.removeEventListener('webglcontextrestored', onContextRestored);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerUp);
      dom.removeEventListener('pointerleave', onPointerLeave);
      dom.removeEventListener('wheel', onWheel);

      diorama.disposeSeasonalParticles();
      diorama.disposeFireworks();
      disposeObject3D(scene);
      scene.clear();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneCtxRef.current = null;
    };
  }, [open]);

  const currentZoneInfo = useMemo(
    () => WORLD_ZONES.find((z) => z.id === currentZone) ?? WORLD_ZONES[2],
    [currentZone]
  );

  const handleResetView = () => {
    soundEngine.playClick();
    setFocusViewId('all');
    orbitRef.current.targetYaw = 0.42;
    orbitRef.current.targetPitch = 0.55;
    orbitRef.current.targetDistance = 25.2;
    orbitRef.current.targetLookX = 0;
    orbitRef.current.targetLookY = 0.2;
    orbitRef.current.targetLookZ = 0;
  };

  const handleFocusIsland = (viewId: 'all' | 'core' | OuterArchipelagoLandmarkId) => {
    soundEngine.playClick();
    setFocusViewId(viewId);
    const v = ARCHIPELAGO_CAMERA_VIEWS.find((item) => item.id === viewId);
    if (!v) return;
    orbitRef.current.targetLookX = v.target[0];
    orbitRef.current.targetLookY = v.target[1];
    orbitRef.current.targetLookZ = v.target[2];
    orbitRef.current.targetDistance = v.distance;
    if (v.pitch !== undefined) {
      orbitRef.current.targetPitch = v.pitch;
    }
    if (viewId !== 'all' && viewId !== 'core') {
      sceneCtxRef.current?.setHoveredLandmark(viewId);
    } else {
      sceneCtxRef.current?.setHoveredLandmark(null);
    }
  };

  const filteredZones = useMemo(() => {
    if (teleportTab === 'all') return WORLD_ZONES;
    if (teleportTab === 'towns') return WORLD_ZONES.filter((z) => z.group === 'outdoor');
    if (teleportTab === 'instances') return WORLD_ZONES.filter((z) => z.group === 'underground');
    return WORLD_ZONES.filter((z) => z.group === 'indoor');
  }, [teleportTab]);

  const handleTeleport = (zone: WorldZone) => {
    soundEngine.playDoorOpen();
    onSelectZone(zone);
    onClose();
  };

  const handleCycleSeason = () => {
    soundEngine.playClick();
    const next = cycleTownSeason();
    setSeason(next);
  };

  const handleLaunchFireworks = () => {
    soundEngine.playSecretUnlock();
    sceneCtxRef.current?.launchFireworks();
  };

  if (!open) return null;

  const activeSky = SKY_PRESETS[skyTime];
  const seasonMeta = getTownSeasonMeta(season);
  const hoveredMeta = hoveredLandmark ? landmarkMeta[hoveredLandmark] : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 backdrop-blur-sm sm:p-3 [@media(max-height:500px)]:p-0"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          soundEngine.playClick();
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label="3D 东东浮空群岛微缩沙盘全景"
    >
      <div className="flex h-[min(90dvh,780px)] max-h-[96dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border-2 border-emerald-400/40 bg-[#121622] text-stone-100 shadow-[0_24px_64px_rgba(0,0,0,0.78)] [@media(max-height:500px)]:h-dvh [@media(max-height:500px)]:max-h-dvh [@media(max-height:500px)]:rounded-none [@media(max-height:500px)]:border-0">
        {/* Top Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#171d2c] px-3 py-2 sm:px-4 sm:py-2.5 [@media(max-height:500px)]:py-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-emerald-400/45 bg-emerald-500/20 text-emerald-300 sm:h-8 sm:w-8">
              <Compass className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-xs font-bold tracking-wide text-emerald-100 sm:text-base">
                🌍 3D 东东浮空群岛 · 9 岛空中铁路微缩沙盘
              </h2>
              <p className="truncate text-[10px] text-stone-400 sm:text-[11px] [@media(max-height:460px)]:hidden">
                WebGL 实时 9 座浮空岛 + 空中环岛列车 · 16 处可点击 3D 地标 · {WORLD_ZONES.length} 大场景一键瞬移
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-200 sm:inline-flex">
              <MapPin className="h-3.5 w-3.5" />
              当前：{currentZoneInfo.emoji} {currentZoneInfo.name}
            </span>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-stone-300 transition hover:bg-white/15 hover:text-white"
              aria-label="关闭 3D 沙盘"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 3D WebGL Floating Sky-Island Stage */}
        <div
          className="relative min-h-0 flex-1 overflow-hidden select-none transition-[background] duration-500"
          style={{ background: activeSky.bgStyle }}
        >
          {/* Three.js Canvas Mount */}
          <div
            ref={stageRef}
            className={`h-full w-full ${
              hoveredLandmark
                ? 'cursor-pointer'
                : 'cursor-grab active:cursor-grabbing'
            }`}
          />

          {/* WebGL Fallback Notice */}
          {webglError && (
            <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#121622]/95 p-6 text-center">
              <div className="text-3xl">🌍</div>
              <p className="mt-2 max-w-md text-xs font-semibold text-rose-300 sm:text-sm">
                {webglError}
              </p>
            </div>
          )}

          {/* Top Overlay HUD: Day/Dusk/Night Switcher + Auto-Orbit / Reset */}
          <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-center justify-between gap-2">
            <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
              {SKY_ORDER.map((sid) => {
                const p = SKY_PRESETS[sid];
                const active = skyTime === sid;
                return (
                  <button
                    key={sid}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setSkyTime(sid);
                    }}
                    className={`rounded-full border px-2.5 py-1 text-xs font-semibold backdrop-blur-md transition ${
                      active
                        ? 'border-amber-300/85 bg-amber-400/30 text-amber-50 shadow-[0_0_14px_rgba(251,191,36,0.4)]'
                        : 'border-white/20 bg-black/45 text-stone-200 hover:border-white/40 hover:bg-black/65'
                    }`}
                  >
                    {p.emoji} {p.label}
                  </button>
                );
              })}

              <span
                className="mx-0.5 hidden h-4 w-px bg-white/20 sm:inline-block"
                aria-hidden="true"
              />

              <button
                type="button"
                onClick={handleCycleSeason}
                title={`${seasonMeta.label} · ${seasonMeta.desc}（点击切换四季）`}
                aria-label={`当前季节：${seasonMeta.shortLabel}季，点击切换下一季节`}
                className={`rounded-full border px-2.5 py-1 text-xs font-semibold backdrop-blur-md transition ${SEASON_BTN_STYLES[season]}`}
              >
                {seasonMeta.emoji} {seasonMeta.shortLabel}季
              </button>

              <button
                type="button"
                onClick={handleLaunchFireworks}
                title="在 3D 浮空岛上空燃放体素烟花秀（支持连点叠放）"
                aria-label="燃放 3D 岛屿烟花秀"
                className="rounded-full border border-fuchsia-300/80 bg-gradient-to-r from-fuchsia-500/35 via-rose-500/35 to-amber-400/35 px-2.5 py-1 text-xs font-semibold text-amber-50 shadow-[0_0_14px_rgba(244,114,182,0.42)] backdrop-blur-md transition hover:scale-[1.03] hover:border-amber-200/90 hover:from-fuchsia-500/50 hover:via-rose-500/50 hover:to-amber-400/50 active:scale-95"
              >
                🎆 烟花秀
              </button>
            </div>

            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setAutoOrbit((prev) => !prev);
                }}
                className={`rounded-full border px-2.5 py-1 text-xs font-semibold backdrop-blur-md transition ${
                  autoOrbit
                    ? 'border-emerald-300/80 bg-emerald-500/30 text-emerald-50 shadow-[0_0_12px_rgba(52,211,153,0.35)]'
                    : 'border-white/20 bg-black/45 text-stone-200 hover:bg-black/65'
                }`}
              >
                🔄 自动环绕
              </button>
              <button
                type="button"
                onClick={handleResetView}
                title="重置视角"
                className="flex items-center gap-1 rounded-full border border-white/20 bg-black/45 px-2.5 py-1 text-xs font-medium text-stone-100 backdrop-blur-md transition hover:border-white/40 hover:bg-black/65"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">重置</span>
              </button>
            </div>
          </div>

          {/* Raycast Hover Floating Landmark Tooltip */}
          {hoveredMeta && tooltipPos && (
            <div
              className="pointer-events-none absolute z-20 max-w-[230px] -translate-x-1/2 -translate-y-[calc(100%+14px)] rounded-xl border border-amber-300/60 bg-[#121622]/92 px-3 py-2 shadow-[0_10px_28px_rgba(0,0,0,0.65)] backdrop-blur-md"
              style={{
                left: Math.min(
                  Math.max(tooltipPos.x, 125),
                  Math.max(125, (stageRef.current?.clientWidth ?? 900) - 125)
                ),
                top: Math.max(tooltipPos.y, 82),
              }}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-100">
                <span>{hoveredMeta.emoji}</span>
                <span>{hoveredMeta.title}</span>
              </div>
              <p className="mt-0.5 text-[11px] leading-snug text-stone-300">
                {hoveredMeta.subtitle}
              </p>
              <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300">
                <Sparkles className="h-3 w-3" />
                点击 3D 地标立即瞬移
              </div>
            </div>
          )}

          {/* Bottom Overlay: Quick 3D Camera Focus Strip + Hints */}
          <div className="pointer-events-none absolute inset-x-2.5 bottom-2 flex flex-col gap-1.5">
            <div className="no-scrollbar pointer-events-auto flex items-center gap-1 overflow-x-auto pb-0.5 sm:flex-wrap sm:justify-center sm:overflow-visible">
              {ARCHIPELAGO_CAMERA_VIEWS.map((view) => {
                const active = focusViewId === view.id;
                return (
                  <button
                    key={view.id}
                    type="button"
                    onClick={() => handleFocusIsland(view.id)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold backdrop-blur-md transition sm:px-2.5 sm:text-[11px] ${
                      active
                        ? 'border-sky-300 bg-sky-500/35 text-white shadow-[0_0_12px_rgba(56,189,248,0.45)]'
                        : 'border-white/20 bg-black/50 text-stone-200 hover:border-sky-300/60 hover:bg-black/70'
                    }`}
                  >
                    <span>{view.emoji}</span>
                    <span>{view.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="hidden flex-wrap items-center justify-between gap-2 sm:flex [@media(max-height:480px)]:hidden">
              <div className="rounded-full border border-white/15 bg-black/45 px-3 py-1 text-[11px] text-stone-100/95 backdrop-blur-sm">
                🖱️ 拖拽 360° 环绕 · 滚轮/双指缩放 · 点击任意 3D 浮空岛瞬移 · ESC 关闭
              </div>
              <div className="hidden rounded-full border border-amber-300/30 bg-black/45 px-2.5 py-1 text-[11px] text-amber-200 backdrop-blur-sm md:block">
                ✨ 金色棱晶标示当前所在岛屿 · 已净化副本散发暖金辉光
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Quick-Teleport Pill Bar (Categorized & Collapsible on Mobile Landscape!) */}
        <div className="max-h-[28vh] shrink-0 overflow-y-auto border-t border-white/10 bg-[#161b29] px-3 py-2 sm:px-3.5 sm:py-2.5 [@media(max-height:500px)]:py-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-stone-400">
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'all', label: `全部 (${WORLD_ZONES.length})` },
                  { id: 'towns', label: '🗺️ 城镇群岛' },
                  { id: 'instances', label: '👻 副本与地牢' },
                  { id: 'indoor', label: '🏠 室内场景' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setTeleportTab(tab.id);
                    if (teleportBarCollapsed) setTeleportBarCollapsed(false);
                  }}
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold transition ${
                    teleportTab === tab.id && !teleportBarCollapsed
                      ? 'border-emerald-300/80 bg-emerald-500/25 text-emerald-100'
                      : 'border-white/12 bg-white/[0.04] text-stone-300 hover:border-white/30'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setTeleportBarCollapsed((v) => !v);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-bold text-stone-200 hover:border-sky-300/60"
            >
              {teleportBarCollapsed ? (
                <>
                  <ChevronUp className="h-3 w-3" />
                  <span>展开传送栏</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3 w-3" />
                  <span>收起</span>
                </>
              )}
            </button>
          </div>
          {!teleportBarCollapsed && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {filteredZones.map((z) => {
                const isCurrent = z.id === currentZone;
                const isUnderground = z.group === 'underground';
                const isIndoor = z.group === 'indoor';
                const mappedLandmark = mapZoneToLandmark(z.id);

                return (
                  <button
                    key={z.id}
                    type="button"
                    title={z.desc}
                    onMouseEnter={() => {
                      sceneCtxRef.current?.setHoveredLandmark(mappedLandmark);
                    }}
                    onMouseLeave={() => {
                      sceneCtxRef.current?.setHoveredLandmark(null);
                    }}
                    onClick={() => handleTeleport(z.id)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                      isCurrent
                        ? 'border-amber-300 bg-amber-400/25 text-amber-100 shadow-[0_0_12px_rgba(251,191,36,0.32)]'
                        : isUnderground
                          ? 'border-purple-400/30 bg-purple-500/12 text-purple-200 hover:border-purple-300/70 hover:bg-purple-500/25'
                          : isIndoor
                            ? 'border-sky-400/25 bg-sky-500/10 text-sky-200 hover:border-sky-300/65 hover:bg-sky-500/22'
                            : 'border-white/12 bg-white/[0.05] text-stone-200 hover:border-emerald-300/65 hover:bg-emerald-500/20 hover:text-emerald-50'
                    }`}
                  >
                    <span>{z.emoji}</span>
                    <span>{z.name}</span>
                    {isCurrent && (
                      <span className="ml-0.5 rounded-full bg-amber-300/25 px-1.5 text-[10px] font-bold text-amber-200">
                        当前
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
