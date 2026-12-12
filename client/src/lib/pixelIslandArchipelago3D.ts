/**
 * pixelIslandArchipelago3D.ts — Outer Floating Voxel Archipelago Builder for 3D Sandbox Diorama
 *
 * Adds 8 handcrafted clickable 3D voxel floating islands around the central Dongdong Town island,
 * reflecting every outer town, mystery horror landmark (with live purified vs. unpurified lighting!),
 * and story-theater landmark, plus an elevated inter-island sky-railway with an orbiting Starlight Sky-Train!
 */

import * as THREE from 'three';
import { isGhostShipCleared } from './ghostShipScript';
import { isLighthouseMysteryCleared } from './lighthouseStoryScript';
import { isMapleParadeCleared } from './mapleParadeScript';
import { isMidnightZooCleared } from './midnightZooScript';
import { isSnowstormManorCleared } from './snowstormManorScript';

export type OuterArchipelagoLandmarkId =
  | 'aurora'
  | 'seaside'
  | 'maple_town'
  | 'coral_island'
  | 'zoo_plaza'
  | 'school'
  | 'zhaosheng'
  | 'fortress';

export interface OuterLandmarkMeta {
  title: string;
  emoji: string;
  subtitle: string;
  accentHex: number;
  islandPos: readonly [number, number, number];
  beaconPos: readonly [number, number, number];
  ringRadius: number;
  focusDist: number;
  /** Optional purification indicator for horror landmarks */
  purified?: boolean;
}

export interface OuterLandmarkHandle {
  zoneId: OuterArchipelagoLandmarkId;
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshStandardMaterial;
  baseY: number;
  hoverAmount: number;
}

export interface ArchipelagoGlowEntry {
  mat: THREE.MeshStandardMaterial;
  dayIntensity: number;
  nightIntensity: number;
  pulseAmp?: number;
  pulseSpeed?: number;
  phase?: number;
}

export interface OuterArchipelagoResult {
  handles: Record<OuterArchipelagoLandmarkId, OuterLandmarkHandle>;
  interactiveRoots: THREE.Object3D[];
  glowEntries: ArchipelagoGlowEntry[];
  animate: (elapsed: number, dt: number, nightFactor: number) => void;
}

export function getOuterArchipelagoMeta(): Record<OuterArchipelagoLandmarkId, OuterLandmarkMeta> {
  const manorPurified = isSnowstormManorCleared();
  const lighthousePurified = isLighthouseMysteryCleared();
  const maplePurified = isMapleParadeCleared();
  const shipPurified = isGhostShipCleared();
  const zooPurified = isMidnightZooCleared();

  return {
    aurora: {
      title: manorPurified ? '极光雪松镇 ✨' : '极光雪松镇',
      emoji: '❄️',
      subtitle: manorPurified
        ? '极光冰湖、祈愿钟楼与已净化的暖灯雪松庄园'
        : '极光冰湖、热可可屋、祈愿钟楼与暴风雪山庄古堡',
      accentHex: manorPurified ? 0xfde047 : 0x7dd3fc,
      islandPos: [-8.6, 0.95, -5.6],
      beaconPos: [-8.6, 3.65, -5.6],
      ringRadius: 2.35,
      focusDist: 9.8,
      purified: manorPurified,
    },
    seaside: {
      title: lighthousePurified ? '潮汐灯塔海滨镇 ✨' : '潮汐灯塔海滨镇',
      emoji: '🌊',
      subtitle: lighthousePurified
        ? '金色沙滩、海獭小馆与已净化的星辉旋转古灯塔'
        : '金色沙滩赶海、木栈桥海钓与旋转光束雾海古灯塔',
      accentHex: lighthousePurified ? 0xfbbf24 : 0x38bdf8,
      islandPos: [-8.4, -0.35, 5.2],
      beaconPos: [-8.4, 3.45, 5.2],
      ringRadius: 2.3,
      focusDist: 9.8,
      purified: lighthousePurified,
    },
    maple_town: {
      title: maplePurified ? '赤枫古镇 ✨' : '赤枫古镇',
      emoji: '🍁',
      subtitle: maplePurified
        ? '红枫石桥、祈愿天灯与已净化的祭典金灯鸟居'
        : '秋日红枫古巷、神社绘马与百鬼夜行朱红鸟居',
      accentHex: maplePurified ? 0xf59e0b : 0xf97316,
      islandPos: [8.6, 0.85, -5.4],
      beaconPos: [8.6, 3.35, -5.4],
      ringRadius: 2.3,
      focusDist: 9.8,
      purified: maplePurified,
    },
    coral_island: {
      title: shipPurified ? '珊瑚珍珠岛 ✨' : '珊瑚珍珠岛',
      emoji: '🏝️',
      subtitle: shipPurified
        ? '荧光珊瑚泻湖、椰林吧与已净化的金帆星潮号'
        : '热带椰林珊瑚礁、珍珠拱门与星潮幽灵古帆船',
      accentHex: shipPurified ? 0x34d399 : 0x22d3ee,
      islandPos: [8.6, -0.45, 5.2],
      beaconPos: [8.6, 2.55, 5.2],
      ringRadius: 2.35,
      focusDist: 9.8,
      purified: shipPurified,
    },
    zoo_plaza: {
      title: zooPurified ? '404 动物园广场 ✨' : '404 午夜动物园',
      emoji: '🦁',
      subtitle: zooPurified
        ? '已净化的星光霓虹园门、蓝鲸水族馆与白狮广场'
        : '00:04 霓虹铁门、幽蓝鲸鱼水族馆与规则怪谈广场',
      accentHex: zooPurified ? 0xfde047 : 0x60a5fa,
      islandPos: [10.4, 0.15, -0.15],
      beaconPos: [10.4, 2.85, -0.15],
      ringRadius: 2.15,
      focusDist: 9.2,
      purified: zooPurified,
    },
    school: {
      title: '绒谷第一学园',
      emoji: '🏫',
      subtitle: '阳光教学楼、钟楼与樱花操场 ·《重启高三》副本',
      accentHex: 0xf472b6,
      islandPos: [-3.7, 0.85, -9.2],
      beaconPos: [-3.7, 3.2, -9.2],
      ringRadius: 2.1,
      focusDist: 9.0,
    },
    zhaosheng: {
      title: '昭盛集团总部大楼',
      emoji: '🏢',
      subtitle: '晶辉玻璃摩天塔、顶层停机坪 ·《真假千金》副本',
      accentHex: 0xfacc15,
      islandPos: [3.7, 1.0, -9.0],
      beaconPos: [3.7, 4.35, -9.0],
      ringRadius: 2.1,
      focusDist: 9.6,
    },
    fortress: {
      title: '雾岭老宅安全堡垒',
      emoji: '🏰',
      subtitle: '三层装甲安全屋、旋转警戒雷达与温室 ·《末世重生》副本',
      accentHex: 0x10b981,
      islandPos: [0.0, -0.55, 9.2],
      beaconPos: [0.0, 2.3, 9.2],
      ringRadius: 2.2,
      focusDist: 9.4,
    },
  };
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
    side?: THREE.Side;
  }
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts?.roughness ?? 0.72,
    metalness: opts?.metalness ?? 0.06,
    emissive:
      opts?.emissive !== undefined
        ? new THREE.Color(opts.emissive)
        : new THREE.Color(0x000000),
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
    flatShading: opts?.flatShading ?? false,
    side: opts?.side ?? THREE.FrontSide,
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

function buildMiniIslandBase(
  g: THREE.Group,
  topMat: THREE.Material,
  midMat: THREE.Material,
  rockMat: THREE.Material,
  deepMat: THREE.Material,
  crystalHex: number,
  registerGlow: (
    mat: THREE.MeshStandardMaterial,
    dayI: number,
    nightI: number,
    pulseAmp?: number,
    pulseSpeed?: number,
    phase?: number
  ) => void,
  w = 3.8,
  d = 3.4,
  phase = 0
): void {
  addBox(g, w, 0.34, d, 0, -0.17, 0, topMat);
  addBox(g, w * 0.88, 0.45, d * 0.88, 0, -0.56, 0, midMat);
  addBox(g, w * 0.66, 0.58, d * 0.66, 0.08, -1.06, -0.05, rockMat);
  addBox(g, w * 0.4, 0.65, d * 0.4, -0.06, -1.62, 0.06, deepMat);
  // Hanging floating crystal underneath each island
  const cMat = makeMat(crystalHex, {
    emissive: crystalHex,
    emissiveIntensity: 0.75,
    roughness: 0.2,
    metalness: 0.25,
    transparent: true,
    opacity: 0.88,
    flatShading: true,
  });
  registerGlow(cMat, 0.4, 1.35, 0.2, 2.0, phase);
  const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), cMat);
  shard.position.set(0, -2.28, 0);
  shard.scale.set(0.85, 1.65, 0.85);
  g.add(shard);
}

function tagZone(root: THREE.Object3D, zoneId: OuterArchipelagoLandmarkId): void {
  root.traverse((obj) => {
    obj.userData.zoneId = zoneId;
  });
}

export function buildOuterArchipelago(
  islandRoot: THREE.Group,
  metaMap: Record<OuterArchipelagoLandmarkId, OuterLandmarkMeta>
): OuterArchipelagoResult {
  const handles = {} as Record<OuterArchipelagoLandmarkId, OuterLandmarkHandle>;
  const interactiveRoots: THREE.Object3D[] = [];
  const glowEntries: ArchipelagoGlowEntry[] = [];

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

  const rockMat = makeMat(0x5c6472, { roughness: 0.88 });
  const deepRockMat = makeMat(0x363d4d, { roughness: 0.9 });
  const dirtMat = makeMat(0x845736, { roughness: 0.92 });
  const woodMat = makeMat(0x7c4a26, { roughness: 0.82 });

  const createOuterIsland = (zoneId: OuterArchipelagoLandmarkId): THREE.Group => {
    const m = metaMap[zoneId];
    const group = new THREE.Group();
    group.position.set(m.islandPos[0], m.islandPos[1], m.islandPos[2]);
    islandRoot.add(group);

    const ringMat = makeMat(m.accentHex, {
      emissive: m.accentHex,
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.0,
      roughness: 0.25,
    });
    const ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(m.ringRadius - 0.14, m.ringRadius, 36),
      ringMat
    );
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.05;
    ringMesh.receiveShadow = false;
    group.add(ringMesh);

    handles[zoneId] = {
      zoneId,
      group,
      ringMesh,
      ringMat,
      baseY: m.islandPos[1],
      hoverAmount: 0,
    };
    return group;
  };

  // Animated handles
  let auroraRibbon: THREE.Mesh | null = null;
  let lighthouseBeamPivot: THREE.Group | null = null;
  let ghostShipPivot: THREE.Group | null = null;
  let zooWhalePivot: THREE.Group | null = null;
  let fortressRadarPivot: THREE.Group | null = null;
  const floatingSkyLanterns: { mesh: THREE.Mesh; baseY: number; phase: number }[] = [];

  // =========================================================================
  // 1. ❄️ 极光雪松镇 & 暴风雪山庄 (`aurora`)
  // =========================================================================
  {
    const g = createOuterIsland('aurora');
    const purified = Boolean(metaMap.aurora.purified);
    const snowMat = makeMat(0xf1f5f9, { roughness: 0.72 });
    const iceMat = makeMat(0x7dd3fc, { roughness: 0.18, metalness: 0.15, emissive: 0x0284c7, emissiveIntensity: 0.2 });
    const castleWall = makeMat(purified ? 0xd6cfc2 : 0x525b70, { roughness: 0.82 });
    const castleRoof = makeMat(purified ? 0x3b82f6 : 0x312e81, { roughness: 0.65 });
    const winGlow = makeMat(purified ? 0xfef08a : 0xc084fc, {
      emissive: purified ? 0xf59e0b : 0xa855f7,
      emissiveIntensity: 1.0,
      roughness: 0.2,
    });
    registerGlow(winGlow, purified ? 0.55 : 0.75, 1.95, 0.22, 2.3, 0.4);

    buildMiniIslandBase(g, snowMat, makeMat(0xcbd5e1), rockMat, deepRockMat, 0x38bdf8, registerGlow, 4.1, 3.6, 0.5);

    // Frozen Starlight Ice Pond
    addBox(g, 1.35, 0.06, 1.05, -0.95, 0.02, 0.65, iceMat, undefined, false);
    // Snowstorm Manor Twin-Turret Castle (East side of island)
    addBox(g, 1.45, 1.05, 1.1, 0.75, 0.52, -0.35, castleWall);
    addBox(g, 0.45, 1.55, 0.45, 0.18, 0.78, -0.35, castleWall);
    addBox(g, 0.45, 1.55, 0.45, 1.32, 0.78, -0.35, castleWall);
    addCyl(g, 0.04, 0.34, 0.58, 4, 0.18, 1.84, -0.35, castleRoof, [0, Math.PI / 4, 0]);
    addCyl(g, 0.04, 0.34, 0.58, 4, 1.32, 1.84, -0.35, castleRoof, [0, Math.PI / 4, 0]);
    // Manor Door & Glowing Windows
    addBox(g, 0.38, 0.52, 0.08, 0.75, 0.28, 0.22, winGlow, undefined, false);
    addBox(g, 0.22, 0.22, 0.08, 0.18, 1.05, -0.1, winGlow, undefined, false);
    addBox(g, 0.22, 0.22, 0.08, 1.32, 1.05, -0.1, winGlow, undefined, false);
    // Wooden Bell Tower (North-West)
    addBox(g, 0.46, 1.12, 0.46, -0.85, 0.56, -0.75, woodMat);
    addBox(g, 0.58, 0.18, 0.58, -0.85, 1.2, -0.75, snowMat);
    addBox(g, 0.16, 0.18, 0.16, -0.85, 0.92, -0.52, winGlow, undefined, false);
    // Snowy Pines
    const snowPine = makeMat(0x1e4d3b, { roughness: 0.82 });
    for (const [tx, tz, sc] of [[-1.55, -0.85, 0.9], [-1.5, 0.1, 0.75], [1.62, 0.75, 0.85]] as const) {
      addBox(g, 0.14 * sc, 0.32 * sc, 0.14 * sc, tx, 0.16 * sc, tz, woodMat);
      addBox(g, 0.54 * sc, 0.26 * sc, 0.54 * sc, tx, 0.4 * sc, tz, snowPine);
      addBox(g, 0.42 * sc, 0.2 * sc, 0.42 * sc, tx, 0.62 * sc, tz, snowMat);
    }
    // Glowing Sky Aurora Ribbon overhead (wide flowing northern lights curtain)
    const auroraMat = makeMat(0x34d399, {
      emissive: 0x22d3ee,
      emissiveIntensity: 0.95,
      transparent: true,
      opacity: 0.46,
      side: THREE.DoubleSide,
      roughness: 0.15,
    });
    registerGlow(auroraMat, 0.32, 1.65, 0.25, 1.6, 1.1);
    auroraRibbon = new THREE.Mesh(
      new THREE.CylinderGeometry(1.85, 1.95, 0.58, 22, 1, true, -Math.PI * 0.42, Math.PI * 0.84),
      auroraMat
    );
    auroraRibbon.position.set(0, 2.35, -0.3);
    auroraRibbon.rotation.set(0.18, 0.35, 0.08);
    g.add(auroraRibbon);

    tagZone(g, 'aurora');
    interactiveRoots.push(g);
  }

  // =========================================================================
  // 2. 🌊 潮汐灯塔海滨镇 (`seaside`)
  // =========================================================================
  {
    const g = createOuterIsland('seaside');
    const purified = Boolean(metaMap.seaside.purified);
    const sandMat = makeMat(0xf5d08a, { roughness: 0.85 });
    const seaMat = makeMat(0x0ea5e9, {
      roughness: 0.16,
      metalness: 0.18,
      emissive: 0x0369a1,
      emissiveIntensity: 0.22,
      transparent: true,
      opacity: 0.88,
    });
    const whiteMat = makeMat(0xf8fafc, { roughness: 0.6 });
    const redMat = makeMat(purified ? 0xe11d48 : 0x9f1239, { roughness: 0.62 });
    const lampMat = makeMat(purified ? 0xfef08a : 0x67e8f9, {
      emissive: purified ? 0xfacc15 : 0x22d3ee,
      emissiveIntensity: 1.4,
      roughness: 0.1,
    });
    registerGlow(lampMat, 0.75, 2.3, 0.3, 2.6, 0.7);

    buildMiniIslandBase(g, sandMat, makeMat(0xd4a35d), rockMat, deepRockMat, 0x0ea5e9, registerGlow, 4.0, 3.5, 1.2);

    // Turquoise Cove + Wooden Pier
    addBox(g, 1.8, 0.08, 2.2, -0.95, 0.01, 0.3, seaMat, undefined, false);
    addBox(g, 1.15, 0.09, 0.42, -0.45, 0.07, 0.45, woodMat);
    // Iconic Red & White Striped Tidefog Lighthouse
    addCyl(g, 0.48, 0.56, 0.45, 8, 0.85, 0.22, -0.25, whiteMat);
    addCyl(g, 0.42, 0.48, 0.45, 8, 0.85, 0.67, -0.25, redMat);
    addCyl(g, 0.36, 0.42, 0.45, 8, 0.85, 1.12, -0.25, whiteMat);
    addCyl(g, 0.31, 0.36, 0.45, 8, 0.85, 1.57, -0.25, redMat);
    addCyl(g, 0.42, 0.42, 0.1, 8, 0.85, 1.84, -0.25, makeMat(0x334155));
    addCyl(g, 0.26, 0.26, 0.36, 8, 0.85, 2.06, -0.25, lampMat);
    addCyl(g, 0.04, 0.34, 0.34, 8, 0.85, 2.41, -0.25, redMat);

    // Rotating 3D Golden Spotlight Cone sweeping the sky!
    lighthouseBeamPivot = new THREE.Group();
    lighthouseBeamPivot.position.set(0.85, 2.06, -0.25);
    const beamMat = makeMat(purified ? 0xfef08a : 0x67e8f9, {
      emissive: purified ? 0xfacc15 : 0x38bdf8,
      emissiveIntensity: 1.0,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
    });
    registerGlow(beamMat, 0.25, 1.25, 0.1, 2.0, 0.3);
    const beamCone = new THREE.Mesh(new THREE.ConeGeometry(0.65, 3.2, 12, 1, true), beamMat);
    beamCone.rotation.z = Math.PI / 2;
    beamCone.position.set(1.6, 0, 0);
    lighthouseBeamPivot.add(beamCone);
    g.add(lighthouseBeamPivot);

    // Otter Seaside Café Cottage
    addBox(g, 0.95, 0.62, 0.82, -0.35, 0.31, -0.9, makeMat(0xfff1dc));
    addBox(g, 1.1, 0.24, 0.96, -0.35, 0.72, -0.9, makeMat(0x0284c7));
    addBox(g, 0.26, 0.22, 0.06, -0.35, 0.34, -0.47, lampMat, undefined, false);

    tagZone(g, 'seaside');
    interactiveRoots.push(g);
  }

  // =========================================================================
  // 3. 🍁 赤枫古镇 & 朱红鸟居 (`maple_town`)
  // =========================================================================
  {
    const g = createOuterIsland('maple_town');
    const purified = Boolean(metaMap.maple_town.purified);
    const autumnGrass = makeMat(0xb45309, { roughness: 0.86 });
    const toriiRed = makeMat(0xdc2626, { roughness: 0.55 });
    const shrineRoof = makeMat(0x27272a, { roughness: 0.7 });
    const mapleRed = makeMat(0xef4444, { roughness: 0.72 });
    const mapleOrange = makeMat(0xf97316, { roughness: 0.75 });
    const lanternMat = makeMat(purified ? 0xfef08a : 0xfb7185, {
      emissive: purified ? 0xf59e0b : 0xe11d48,
      emissiveIntensity: 1.25,
      roughness: 0.18,
    });
    registerGlow(lanternMat, 0.55, 2.0, 0.25, 2.8, 1.6);

    buildMiniIslandBase(g, autumnGrass, dirtMat, rockMat, deepRockMat, 0xf97316, registerGlow, 4.0, 3.5, 2.1);

    // Vermilion Torii Gate (Front-Right iconic landmark)
    addCyl(g, 0.08, 0.1, 1.28, 6, -0.52, 0.64, 0.75, toriiRed);
    addCyl(g, 0.08, 0.1, 1.28, 6, 0.52, 0.64, 0.75, toriiRed);
    addBox(g, 1.56, 0.14, 0.2, 0, 1.26, 0.75, toriiRed);
    addBox(g, 1.66, 0.08, 0.24, 0, 1.36, 0.75, shrineRoof);
    addBox(g, 1.22, 0.1, 0.14, 0, 0.96, 0.75, toriiRed);
    addBox(g, 0.22, 0.24, 0.16, 0, 1.1, 0.75, makeMat(0x1c1917));

    // Curved Autumn Shrine Pavilion (North)
    addBox(g, 1.35, 0.74, 1.0, 0, 0.37, -0.75, makeMat(0xf5e6d3));
    addBox(g, 1.68, 0.2, 1.32, 0, 0.84, -0.75, shrineRoof);
    addBox(g, 1.24, 0.2, 0.96, 0, 1.04, -0.75, shrineRoof);
    addBox(g, 0.34, 0.4, 0.08, 0, 0.3, -0.23, lanternMat, undefined, false);

    // Blazing Maple Trees
    for (const [mx, mz, sc] of [[-1.35, -0.45, 0.95], [1.35, -0.35, 0.9], [1.25, 0.85, 0.78]] as const) {
      addBox(g, 0.16 * sc, 0.48 * sc, 0.16 * sc, mx, 0.24 * sc, mz, woodMat);
      addBox(g, 0.78 * sc, 0.34 * sc, 0.72 * sc, mx, 0.64 * sc, mz, mapleRed);
      addBox(g, 0.56 * sc, 0.26 * sc, 0.54 * sc, mx + 0.1, 0.88 * sc, mz - 0.06, mapleOrange);
    }

    // Floating Rising Sky Lanterns
    for (let i = 0; i < 4; i++) {
      const lm = addBox(
        g,
        0.16,
        0.22,
        0.16,
        -0.9 + i * 0.62,
        1.45 + (i % 2) * 0.45,
        -0.2 + (i % 3) * 0.45,
        lanternMat,
        undefined,
        false
      );
      floatingSkyLanterns.push({ mesh: lm, baseY: lm.position.y, phase: i * 1.4 });
    }

    tagZone(g, 'maple_town');
    interactiveRoots.push(g);
  }

  // =========================================================================
  // 4. 🏝️ 珊瑚珍珠岛 & 星潮幽灵船 (`coral_island`)
  // =========================================================================
  {
    const g = createOuterIsland('coral_island');
    const purified = Boolean(metaMap.coral_island.purified);
    const lagoonMat = makeMat(0x06b6d4, {
      roughness: 0.14,
      metalness: 0.15,
      emissive: 0x0891b2,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.86,
    });
    registerGlow(lagoonMat, 0.2, 0.85, 0.1, 1.8, 2.3);
    const sandMat = makeMat(0xfde68a, { roughness: 0.82 });
    const palmLeaf = makeMat(0x22c55e, { roughness: 0.75 });
    const sailMat = makeMat(purified ? 0xfef3c7 : 0x67e8f9, {
      emissive: purified ? 0xf59e0b : 0x22d3ee,
      emissiveIntensity: purified ? 0.55 : 0.95,
      transparent: true,
      opacity: purified ? 0.96 : 0.78,
      side: THREE.DoubleSide,
    });
    registerGlow(sailMat, 0.35, 1.55, 0.2, 2.2, 2.9);

    buildMiniIslandBase(g, lagoonMat, sandMat, rockMat, deepRockMat, 0x22d3ee, registerGlow, 4.2, 3.6, 2.8);

    // Sandy Coral Atoll Shore (West) + Vibrant Corals
    addBox(g, 1.65, 0.16, 2.6, -1.1, 0.08, 0, sandMat);
    addBox(g, 0.24, 0.28, 0.24, -1.55, 0.28, 0.85, makeMat(0xf472b6, { emissive: 0xec4899, emissiveIntensity: 0.4 }));
    addBox(g, 0.22, 0.24, 0.22, -1.35, 0.26, -0.95, makeMat(0xfb923c, { emissive: 0xf97316, emissiveIntensity: 0.4 }));
    // Tropical Palm Tree
    addBox(g, 0.15, 0.95, 0.15, -1.15, 0.58, -0.35, woodMat, [0.1, 0, -0.15]);
    addBox(g, 0.9, 0.12, 0.26, -1.25, 1.08, -0.35, palmLeaf, [0, 0.3, 0.18]);
    addBox(g, 0.26, 0.12, 0.9, -1.25, 1.08, -0.35, palmLeaf, [0.18, 0.2, 0]);

    // Gently Bobbing 3D Voxel Star-Tide Ghost Ship Galleon!
    ghostShipPivot = new THREE.Group();
    ghostShipPivot.position.set(0.65, 0.16, 0.08);
    const hullMat = makeMat(purified ? 0x92400e : 0x1e293b, { roughness: 0.75 });
    const trimGold = makeMat(0xfacc15, { metalness: 0.5, roughness: 0.35 });
    addBox(ghostShipPivot, 1.75, 0.38, 0.76, 0, 0.14, 0, hullMat);
    addBox(ghostShipPivot, 0.52, 0.34, 0.74, -0.62, 0.44, 0, hullMat);
    addBox(ghostShipPivot, 1.82, 0.06, 0.8, 0, 0.34, 0, trimGold);
    // Main Mast + Glowing Billowing Sails
    addCyl(ghostShipPivot, 0.05, 0.06, 1.55, 6, 0.08, 1.02, 0, woodMat);
    addBox(ghostShipPivot, 0.08, 0.72, 1.02, 0.14, 1.15, 0, sailMat, [0, 0, 0.12], false);
    addBox(ghostShipPivot, 0.06, 0.42, 0.68, 0.12, 1.62, 0, sailMat, [0, 0, 0.08], false);
    g.add(ghostShipPivot);

    tagZone(g, 'coral_island');
    interactiveRoots.push(g);
  }

  // =========================================================================
  // 5. 🦁 404 午夜动物园广场 (`zoo_plaza`)
  // =========================================================================
  {
    const g = createOuterIsland('zoo_plaza');
    const purified = Boolean(metaMap.zoo_plaza.purified);
    const plazaStone = makeMat(0x475569, { roughness: 0.82 });
    const neonMat = makeMat(purified ? 0xfef08a : 0x38bdf8, {
      emissive: purified ? 0xf59e0b : 0x0ea5e9,
      emissiveIntensity: 1.3,
      roughness: 0.15,
    });
    registerGlow(neonMat, 0.65, 2.1, 0.25, 3.0, 3.4);

    buildMiniIslandBase(g, plazaStone, makeMat(0x334155), rockMat, deepRockMat, 0x38bdf8, registerGlow, 3.8, 3.4, 3.4);

    // Grand Arched "404" Iron Zoo Entrance Gate
    addBox(g, 0.22, 1.35, 0.22, -0.82, 0.68, 0.85, makeMat(0x1e293b));
    addBox(g, 0.22, 1.35, 0.22, 0.82, 0.68, 0.85, makeMat(0x1e293b));
    addBox(g, 2.05, 0.28, 0.26, 0, 1.38, 0.85, makeMat(0x0f172a));
    addBox(g, 1.45, 0.14, 0.08, 0, 1.38, 1.0, neonMat, undefined, false);

    // Glass Dome Blue-Whale Aquarium (Center-North)
    const domeMat = makeMat(0x38bdf8, {
      emissive: 0x0284c7,
      emissiveIntensity: 0.32,
      transparent: true,
      opacity: 0.42,
      roughness: 0.1,
    });
    addCyl(g, 0.92, 0.98, 0.24, 12, 0, 0.12, -0.35, makeMat(0x1e3a5f));
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.88, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      domeMat
    );
    dome.position.set(0, 0.22, -0.35);
    g.add(dome);

    // Orbiting Voxel Blue Whale swimming inside the aquarium dome!
    zooWhalePivot = new THREE.Group();
    zooWhalePivot.position.set(0, 0.56, -0.35);
    const whaleMat = makeMat(0x60a5fa, { emissive: 0x3b82f6, emissiveIntensity: 0.65 });
    addBox(zooWhalePivot, 0.44, 0.18, 0.22, 0.35, 0, 0, whaleMat, undefined, false);
    addBox(zooWhalePivot, 0.16, 0.06, 0.28, 0.08, 0.02, 0, whaleMat, undefined, false);
    g.add(zooWhalePivot);

    tagZone(g, 'zoo_plaza');
    interactiveRoots.push(g);
  }

  // =========================================================================
  // 6. 🏫 绒谷第一学园 (`school`)
  // =========================================================================
  {
    const g = createOuterIsland('school');
    const campusGrass = makeMat(0x4d9c3c, { roughness: 0.84 });
    const brickMat = makeMat(0xd97757, { roughness: 0.78 });
    const creamMat = makeMat(0xfef3c7, { roughness: 0.75 });
    const winMat = makeMat(0xbae6fd, { emissive: 0xfef08a, emissiveIntensity: 0.65, roughness: 0.2 });
    registerGlow(winMat, 0.3, 1.55, 0.1, 2.0, 4.1);

    buildMiniIslandBase(g, campusGrass, dirtMat, rockMat, deepRockMat, 0xf472b6, registerGlow, 3.8, 3.3, 4.1);

    // Main Academic Hall + Clock Tower
    addBox(g, 2.2, 0.92, 0.92, 0, 0.46, -0.55, creamMat);
    addBox(g, 2.34, 0.24, 1.06, 0, 1.02, -0.55, brickMat);
    addBox(g, 0.62, 0.66, 0.62, 0, 1.38, -0.55, creamMat);
    addBox(g, 0.74, 0.2, 0.74, 0, 1.76, -0.55, brickMat);
    addBox(g, 0.24, 0.24, 0.06, 0, 1.42, -0.22, winMat, undefined, false);
    for (const wx of [-0.72, -0.26, 0.26, 0.72]) {
      addBox(g, 0.26, 0.26, 0.06, wx, 0.56, -0.07, winMat, undefined, false);
    }
    // Miniature Red Sports Track & Green Field
    addBox(g, 1.65, 0.05, 0.92, 0, 0.03, 0.78, makeMat(0xc2410c), undefined, false);
    addBox(g, 1.18, 0.06, 0.54, 0, 0.035, 0.78, makeMat(0x22c55e), undefined, false);
    // Pink Sakura Campus Trees
    const sakuraMat = makeMat(0xf9a8d4, { roughness: 0.75 });
    for (const tx of [-1.45, 1.45]) {
      addBox(g, 0.14, 0.42, 0.14, tx, 0.21, 0.45, woodMat);
      addBox(g, 0.58, 0.34, 0.58, tx, 0.56, 0.45, sakuraMat);
    }

    tagZone(g, 'school');
    interactiveRoots.push(g);
  }

  // =========================================================================
  // 7. 🏢 昭盛集团总部大楼 (`zhaosheng`)
  // =========================================================================
  {
    const g = createOuterIsland('zhaosheng');
    const plazaMat = makeMat(0x334155, { roughness: 0.75 });
    const glassTower = makeMat(0x1e293b, { roughness: 0.18, metalness: 0.55 });
    const goldAccent = makeMat(0xfacc15, { emissive: 0xca8a04, emissiveIntensity: 0.65, metalness: 0.65, roughness: 0.25 });
    registerGlow(goldAccent, 0.45, 1.65, 0.15, 2.2, 4.9);

    buildMiniIslandBase(g, plazaMat, makeMat(0x1e293b), rockMat, deepRockMat, 0xfacc15, registerGlow, 3.6, 3.3, 4.9);

    // Towering Obsidian-Glass & Gold Corporate Flagship Skyscraper
    addBox(g, 1.48, 0.45, 1.38, 0, 0.22, -0.15, makeMat(0x475569));
    addBox(g, 1.16, 2.25, 1.06, 0, 1.52, -0.15, glassTower);
    addBox(g, 0.84, 0.48, 0.78, 0, 2.86, -0.15, glassTower);
    // Glowing Gold Horizontal Window Bands
    for (let wy = 0.76; wy <= 2.48; wy += 0.34) {
      addBox(g, 1.2, 0.08, 1.1, 0, wy, -0.15, goldAccent, undefined, false);
    }
    // Crown Spire & Front Star Fountain
    addCyl(g, 0.03, 0.08, 0.72, 6, 0, 3.44, -0.15, goldAccent);
    addCyl(g, 0.52, 0.58, 0.12, 10, 0, 0.06, 0.95, makeMat(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 0.55 }));

    tagZone(g, 'zhaosheng');
    interactiveRoots.push(g);
  }

  // =========================================================================
  // 8. 🏰 雾岭老宅安全堡垒 (`fortress`)
  // =========================================================================
  {
    const g = createOuterIsland('fortress');
    const slateGround = makeMat(0x4b5563, { roughness: 0.88 });
    const concreteMat = makeMat(0x64748b, { roughness: 0.84 });
    const steelMat = makeMat(0x334155, { roughness: 0.45, metalness: 0.55 });
    const emeraldBeacon = makeMat(0x34d399, {
      emissive: 0x10b981,
      emissiveIntensity: 1.15,
      roughness: 0.18,
    });
    registerGlow(emeraldBeacon, 0.55, 1.85, 0.28, 3.2, 5.5);

    buildMiniIslandBase(g, slateGround, makeMat(0x374151), rockMat, deepRockMat, 0x10b981, registerGlow, 3.9, 3.4, 5.5);

    // Armored 3-Story Survival Bunker Fortress
    addBox(g, 1.95, 0.65, 1.45, -0.15, 0.32, -0.1, concreteMat);
    addBox(g, 1.55, 0.52, 1.15, -0.15, 0.9, -0.1, concreteMat);
    addBox(g, 1.65, 0.12, 1.25, -0.15, 1.2, -0.1, steelMat);
    // Reinforced Steel Blast Door + Status Strip
    addBox(g, 0.46, 0.44, 0.08, -0.15, 0.24, 0.65, steelMat);
    addBox(g, 0.88, 0.1, 0.06, -0.15, 0.92, 0.5, emeraldBeacon, undefined, false);
    // Mini Greenhouse Supply Dome (East)
    const greenDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.48, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
      makeMat(0x86efac, { transparent: true, opacity: 0.58, roughness: 0.15 })
    );
    greenDome.position.set(1.22, 0.04, 0.32);
    g.add(greenDome);
    // Rotating Rooftop Alert Radar Dish!
    fortressRadarPivot = new THREE.Group();
    fortressRadarPivot.position.set(-0.35, 1.38, -0.1);
    addCyl(fortressRadarPivot, 0.06, 0.08, 0.28, 6, 0, 0.05, 0, steelMat);
    addBox(fortressRadarPivot, 0.58, 0.26, 0.08, 0.08, 0.24, 0, makeMat(0x94a3b8), [0.35, 0, 0]);
    addBox(fortressRadarPivot, 0.1, 0.1, 0.1, 0.08, 0.28, 0.14, emeraldBeacon, undefined, false);
    g.add(fortressRadarPivot);

    tagZone(g, 'fortress');
    interactiveRoots.push(g);
  }

  // =========================================================================
  // 9. 🚆 Inter-Island Glowing Sky-Railway Ring & Orbiting Starlight Sky-Train!
  // =========================================================================
  const railRingGroup = new THREE.Group();
  islandRoot.add(railRingGroup);
  const railRadius = 6.75;
  const railY = 0.08;
  const railMat = makeMat(0xfbbf24, {
    emissive: 0xf59e0b,
    emissiveIntensity: 0.55,
    metalness: 0.45,
    roughness: 0.3,
    transparent: true,
    opacity: 0.78,
  });
  registerGlow(railMat, 0.3, 1.25, 0.12, 1.8, 0.2);

  // Twin parallel floating golden rail rings
  for (const rOff of [-0.14, 0.14]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(railRadius + rOff, 0.032, 6, 64), railMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = railY;
    railRingGroup.add(ring);
  }
  // Wooden/stone sky sleepers spaced around the ring
  const sleeperMat = makeMat(0x64748b, { roughness: 0.85, transparent: true, opacity: 0.72 });
  for (let i = 0; i < 42; i++) {
    const ang = (i / 42) * Math.PI * 2;
    const sl = addBox(
      railRingGroup,
      0.44,
      0.04,
      0.11,
      Math.cos(ang) * railRadius,
      railY - 0.03,
      Math.sin(ang) * railRadius,
      sleeperMat,
      [0, -ang, 0],
      false
    );
    sl.castShadow = false;
  }

  // Subtle luminous sky-bridge tethers from central island out toward the outer archipelago
  const bridgeBeamMat = makeMat(0x38bdf8, {
    emissive: 0x38bdf8,
    emissiveIntensity: 0.5,
    transparent: true,
    opacity: 0.34,
  });
  registerGlow(bridgeBeamMat, 0.22, 0.9, 0.1, 1.6, 1.0);
  for (const key of Object.keys(metaMap) as OuterArchipelagoLandmarkId[]) {
    const pos = metaMap[key].islandPos;
    const len = Math.hypot(pos[0], pos[2]) - 4.8;
    if (len > 1.0) {
      const ang = Math.atan2(pos[2], pos[0]);
      const midDist = 4.1 + len * 0.5;
      addBox(
        railRingGroup,
        len,
        0.045,
        0.16,
        Math.cos(ang) * midDist,
        pos[1] * 0.45 - 0.1,
        Math.sin(ang) * midDist,
        bridgeBeamMat,
        [0, -ang, 0],
        false
      );
    }
  }

  // Orbiting 3-Car Starlight Express / K404 Sky-Train gliding along the sky-railway!
  const skyTrainCars: THREE.Group[] = [];
  const trainBodyMat = makeMat(0x1e3a5f, { roughness: 0.4, metalness: 0.35 });
  const trainRoofMat = makeMat(0xfacc15, { roughness: 0.35, metalness: 0.45 });
  const trainWinMat = makeMat(0xfef08a, { emissive: 0xf59e0b, emissiveIntensity: 1.4 });
  registerGlow(trainWinMat, 0.7, 2.2, 0.2, 3.0, 0.9);

  for (let c = 0; c < 3; c++) {
    const car = new THREE.Group();
    addBox(car, 0.34, 0.34, 0.72, 0, 0.22, 0, trainBodyMat);
    addBox(car, 0.38, 0.08, 0.76, 0, 0.42, 0, trainRoofMat);
    addBox(car, 0.36, 0.12, 0.54, 0, 0.26, 0, trainWinMat, undefined, false);
    if (c === 0) {
      // Glowing front headlight cone on locomotive
      addBox(car, 0.16, 0.12, 0.08, 0, 0.2, 0.38, trainWinMat, undefined, false);
    }
    railRingGroup.add(car);
    skyTrainCars.push(car);
  }

  const animate = (elapsed: number, _dt: number, _nightFactor: number) => {
    // Gentle independent floating bob for outer archipelago islands (preserves hover lift cleanly)
    let idx = 0;
    for (const key of Object.keys(handles) as OuterArchipelagoLandmarkId[]) {
      const h = handles[key];
      const bob = Math.sin(elapsed * 1.05 + idx * 0.95) * 0.11;
      h.group.position.y = h.baseY + bob + h.hoverAmount * 0.16;
      idx++;
    }

    if (auroraRibbon) {
      auroraRibbon.rotation.z = 0.15 + Math.sin(elapsed * 0.9) * 0.12;
      auroraRibbon.position.y = 2.25 + Math.sin(elapsed * 1.4) * 0.08;
    }
    if (lighthouseBeamPivot) {
      lighthouseBeamPivot.rotation.y = elapsed * 1.15;
    }
    if (ghostShipPivot) {
      ghostShipPivot.position.y = 0.16 + Math.sin(elapsed * 1.9) * 0.06;
      ghostShipPivot.rotation.z = Math.sin(elapsed * 1.35) * 0.06;
      ghostShipPivot.rotation.x = Math.cos(elapsed * 1.1) * 0.035;
    }
    if (zooWhalePivot) {
      zooWhalePivot.rotation.y = -elapsed * 0.95;
      zooWhalePivot.position.y = 0.56 + Math.sin(elapsed * 2.1) * 0.04;
    }
    if (fortressRadarPivot) {
      fortressRadarPivot.rotation.y = elapsed * 1.65;
    }
    for (const ln of floatingSkyLanterns) {
      ln.mesh.position.y = ln.baseY + ((elapsed * 0.32 + ln.phase) % 1.45);
    }

    // Orbit the 3-car Starlight Sky-Train smoothly along the floating golden railway ring!
    const headAngle = elapsed * 0.26;
    for (let c = 0; c < skyTrainCars.length; c++) {
      const a = headAngle - c * 0.135;
      const car = skyTrainCars[c];
      car.position.set(
        Math.cos(a) * railRadius,
        railY + 0.02 + Math.sin(elapsed * 3.0 + c) * 0.012,
        Math.sin(a) * railRadius
      );
      // Tangent heading along clockwise/counter-clockwise circle
      car.rotation.y = -a;
    }
  };

  return {
    handles,
    interactiveRoots,
    glowEntries,
    animate,
  };
}
