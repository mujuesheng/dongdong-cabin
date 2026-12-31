import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Flame,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import type { CharacterConfig, CharacterSpecies } from '../lib/character';
import { getTownHoneyCoins, tryAddTownHoneyCoins } from '../lib/townEconomy';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { soundEngine } from '../lib/sound';
import { isPixelcoreReducedMotion } from '../lib/pixelcoreLighting2D';
import { useVisibilityPause } from '../lib/useVisibilityPause';
import { PixelArcadeCartridgeIcon } from './PixelArcadeIcons';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

// ---------------------------------------------------------------------------
// Constants, Types & 5-Stage Cosmic Biome Definitions
// ---------------------------------------------------------------------------

const VIEWPORT_W = 880;
const VIEWPORT_H = 520;
const BEST_STORAGE_KEY = 'dongdong_skyrunner3d_best_v1';

const LANES = [-2.8, 0, 2.8] as const;
const GRAVITY = -36;
const JUMP_VELOCITY = 13.8;
const DOUBLE_JUMP_VELOCITY = 12.8;
const BOOST_DURATION = 3.8;
const INVULN_DURATION = 1.8;
const MAX_HEARTS = 3;

const SLAB_COUNT = 16;
const SLAB_LENGTH = 10;
const ISLAND_COUNT = 14;
const STAR_COUNT = 500;
const TRAIL_COUNT = 140;

type GamePhase = 'ready' | 'playing' | 'paused' | 'gameover';
type SkyRunnerRank = 'S' | 'A' | 'B' | 'C';

const SKYRUNNER_RANK_STYLES: Readonly<
  Record<SkyRunnerRank, { badgeClass: string; subtitle: string }>
> = {
  S: {
    badgeClass: 'from-amber-300 via-yellow-200 to-orange-400 text-slate-950 border-yellow-200',
    subtitle: '星穹传说',
  },
  A: {
    badgeClass: 'from-sky-300 via-cyan-200 to-blue-400 text-slate-950 border-sky-200',
    subtitle: '光轨王牌',
  },
  B: {
    badgeClass: 'from-emerald-300 via-teal-200 to-green-400 text-slate-950 border-emerald-200',
    subtitle: '稳健滑手',
  },
  C: {
    badgeClass: 'from-rose-400 via-pink-300 to-rose-500 text-slate-950 border-rose-200',
    subtitle: '初试星轨',
  },
};

function computeSkyRunnerRank(distance: number, score: number): SkyRunnerRank {
  if (distance >= 1400 || score >= 12000) return 'S';
  if (distance >= 800 || score >= 6000) return 'A';
  if (distance >= 350 || score >= 2500) return 'B';
  return 'C';
}

interface ZoneConfig {
  readonly id: number;
  readonly name: string;
  readonly icon: PixelUiIconName;
  readonly minDist: number;
  readonly baseSpeed: number;
  readonly scoreMult: number;
  readonly spawnInterval: number; // world units between pattern rows
  readonly skyHex: number;
  readonly fogHex: number;
  readonly fogDensity: number;
  readonly sunHex: number;
  readonly hemiSkyHex: number;
  readonly hemiGroundHex: number;
  readonly trackNeonHex: number;
  readonly deckHex: number;
  readonly accentHex: number;
  readonly badgeClass: string;
}

const ZONES: readonly ZoneConfig[] = [
  {
    id: 1,
    name: '晨曦云海',
    icon: 'sunset',
    minDist: 0,
    baseSpeed: 18,
    scoreMult: 1.0,
    spawnInterval: 18.5,
    skyHex: 0x1b1e3f,
    fogHex: 0x2a2554,
    fogDensity: 0.013,
    sunHex: 0xffd29d,
    hemiSkyHex: 0xffb88c,
    hemiGroundHex: 0x2d2a5c,
    trackNeonHex: 0x38bdf8,
    deckHex: 0x1e2547,
    accentHex: 0xfbbf24,
    badgeClass: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
  },
  {
    id: 2,
    name: '樱花浮岛',
    icon: 'spring',
    minDist: 350,
    baseSpeed: 22,
    scoreMult: 1.3,
    spawnInterval: 17.0,
    skyHex: 0x2b1739,
    fogHex: 0x451f4c,
    fogDensity: 0.0135,
    sunHex: 0xffb3d9,
    hemiSkyHex: 0xf9a8d4,
    hemiGroundHex: 0x3b1846,
    trackNeonHex: 0xf472b6,
    deckHex: 0x291a3d,
    accentHex: 0xfde047,
    badgeClass: 'border-pink-400/50 bg-pink-500/20 text-pink-200',
  },
  {
    id: 3,
    name: '紫晶星环',
    icon: 'fortune',
    minDist: 800,
    baseSpeed: 26,
    scoreMult: 1.6,
    spawnInterval: 15.8,
    skyHex: 0x130d2e,
    fogHex: 0x231454,
    fogDensity: 0.014,
    sunHex: 0xc4b5fd,
    hemiSkyHex: 0xa78bfa,
    hemiGroundHex: 0x1b103f,
    trackNeonHex: 0xa855f7,
    deckHex: 0x1b143b,
    accentHex: 0x38bdf8,
    badgeClass: 'border-violet-400/50 bg-violet-500/20 text-violet-200',
  },
  {
    id: 4,
    name: '赛博光轨',
    icon: 'sparkle',
    minDist: 1400,
    baseSpeed: 30,
    scoreMult: 2.0,
    spawnInterval: 14.8,
    skyHex: 0x071426,
    fogHex: 0x0b1f3b,
    fogDensity: 0.0145,
    sunHex: 0x67e8f9,
    hemiSkyHex: 0x22d3ee,
    hemiGroundHex: 0x3b0764,
    trackNeonHex: 0x06b6d4,
    deckHex: 0x0d1b33,
    accentHex: 0xe879f9,
    badgeClass: 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200',
  },
  {
    id: 5,
    name: '极光深空',
    icon: 'star',
    minDist: 2200,
    baseSpeed: 33,
    scoreMult: 2.5,
    spawnInterval: 13.8,
    skyHex: 0x05151a,
    fogHex: 0x0b262d,
    fogDensity: 0.014,
    sunHex: 0x6ee7b7,
    hemiSkyHex: 0x34d399,
    hemiGroundHex: 0x2e1065,
    trackNeonHex: 0x10b981,
    deckHex: 0x0a1f29,
    accentHex: 0xc084fc,
    badgeClass: 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200',
  },
];

function getZoneIndexForDistance(distance: number): number {
  for (let i = ZONES.length - 1; i >= 0; i--) {
    if (distance >= ZONES[i].minDist) return i;
  }
  return 0;
}

function getSpeedForDistance(distance: number, zoneIndex: number): number {
  const zone = ZONES[zoneIndex];
  if (zoneIndex < ZONES.length - 1) {
    const nextZone = ZONES[zoneIndex + 1];
    const progress = Math.max(
      0,
      Math.min(1, (distance - zone.minDist) / Math.max(1, nextZone.minDist - zone.minDist))
    );
    return zone.baseSpeed + (nextZone.baseSpeed - zone.baseSpeed) * progress * 0.45;
  }
  // Zone 5 endless ramp: 33 -> 42 u/s
  const extra = Math.min(9, ((distance - zone.minDist) / 1800) * 9);
  return zone.baseSpeed + extra;
}

function getMultiplierForDistance(distance: number, zoneIndex: number): number {
  const base = ZONES[zoneIndex].scoreMult;
  if (zoneIndex === ZONES.length - 1) {
    return Number((base + Math.min(1.0, (distance - 2200) / 2500)).toFixed(1));
  }
  return base;
}

interface BestRecord {
  bestDistance: number;
  bestScore: number;
}

function loadBestRecord(): BestRecord {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { bestDistance: 0, bestScore: 0 };
    }
    const raw = window.localStorage.getItem(BEST_STORAGE_KEY);
    if (!raw) return { bestDistance: 0, bestScore: 0 };
    const asNum = Number(raw);
    if (Number.isFinite(asNum) && asNum > 0) {
      return { bestDistance: Math.floor(asNum), bestScore: 0 };
    }
    const parsed = JSON.parse(raw) as Partial<BestRecord> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { bestDistance: 0, bestScore: 0 };
    }
    return {
      bestDistance:
        typeof parsed.bestDistance === 'number' && Number.isFinite(parsed.bestDistance)
          ? Math.max(0, Math.floor(parsed.bestDistance))
          : 0,
      bestScore:
        typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore)
          ? Math.max(0, Math.floor(parsed.bestScore))
          : 0,
    };
  } catch {
    return { bestDistance: 0, bestScore: 0 };
  }
}

function saveBestRecord(record: BestRecord): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(BEST_STORAGE_KEY, JSON.stringify(record));
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new Event('dongdong:achievement-check'));
      } catch {}
    }
    return true;
  } catch {
    return false;
  }
}

function parseColorSafe(hex: string | undefined, fallback: number): THREE.Color {
  try {
    if (hex && /^#?[0-9a-fA-F]{6}$/.test(hex.trim())) {
      return new THREE.Color(hex.trim().startsWith('#') ? hex.trim() : `#${hex.trim()}`);
    }
  } catch {
    // fallback
  }
  return new THREE.Color(fallback);
}

// ---------------------------------------------------------------------------
// Entity & Runtime Scene Types
// ---------------------------------------------------------------------------

type ObstacleKind = 'lowBarrier' | 'tallPillar' | 'plasmaGate';
type CollectibleKind = 'starRing' | 'honeyCube' | 'shieldOrb';

interface ActiveObstacle {
  id: number;
  kind: ObstacleKind;
  mesh: THREE.Group;
  lane: number;
  x: number;
  z: number;
  hit: boolean;
  oscPhase: number;
  oscFreq: number;
  oscAmp: number;
}

interface ActiveCollectible {
  id: number;
  kind: CollectibleKind;
  mesh: THREE.Group;
  x: number;
  y: number;
  baseY: number;
  z: number;
  collected: boolean;
  bobPhase: number;
}

interface FloatingIsland {
  group: THREE.Group;
  crystalMat: THREE.MeshStandardMaterial;
  side: number;
  baseY: number;
  bobPhase: number;
}

interface HudState {
  phase: GamePhase;
  distance: number;
  score: number;
  combo: number;
  maxCombo: number;
  hearts: number;
  hasShield: boolean;
  boostCharge: number; // 0..100
  boostActive: boolean;
  zoneIndex: number;
  honeyCrystals: number;
  bestDistance: number;
  bestScore: number;
  isNewBest: boolean;
  coinsEarnedRun: number;
  coinSaveFailed: boolean;
  bestSaveFailed: boolean;
  walletCoins: number;
  zoneToast: string | null;
  eventToast: string | null;
}

interface TrailParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  r: number;
  g: number;
  b: number;
}

// ---------------------------------------------------------------------------
// Procedural Voxel-3D Furry Pilot & Hoverboard Builder
// ---------------------------------------------------------------------------

interface PilotRig {
  root: THREE.Group;
  tiltGroup: THREE.Group;
  bodyGroup: THREE.Group;
  tailGroup: THREE.Group;
  leftFlame: THREE.Mesh;
  rightFlame: THREE.Mesh;
  boardGlowMat: THREE.MeshStandardMaterial;
  shieldMesh: THREE.Mesh;
  boostAuraMesh: THREE.Mesh;
  hoverLight: THREE.PointLight;
}

type PilotEarArchetype =
  | 'human_ahoge'
  | 'fox_tall'
  | 'wolf_erect'
  | 'dragon_wolf'
  | 'cat_perky'
  | 'corgi_big'
  | 'shiba_tri'
  | 'bunny_long'
  | 'bear_round'
  | 'panda_round'
  | 'bigcat_round'
  | 'raccoon_rim'
  | 'otter_side'
  | 'dragon_horns'
  | 'frost_beast'
  | 'deer_antlers'
  | 'owl_tufts';

const PILOT_SPECIES_EAR_ARCHETYPE: Readonly<Record<CharacterSpecies, PilotEarArchetype>> = {
  human: 'human_ahoge',
  dongdong: 'fox_tall',
  fox: 'fox_tall',
  cuicuisha: 'fox_tall',
  wolf: 'wolf_erect',
  rf_cui: 'wolf_erect',
  mingsu: 'wolf_erect',
  dragonwolf: 'dragon_wolf',
  cat: 'cat_perky',
  corgi: 'corgi_big',
  shiba: 'shiba_tri',
  bunny: 'bunny_long',
  bear: 'bear_round',
  panda: 'panda_round',
  ramian: 'panda_round',
  tiger: 'bigcat_round',
  snowleopard: 'bigcat_round',
  panther: 'bigcat_round',
  raccoon: 'raccoon_rim',
  otter: 'otter_side',
  dragon: 'dragon_horns',
  lingxun: 'dragon_horns',
  xiaoyu: 'frost_beast',
  deer: 'deer_antlers',
  owl: 'owl_tufts',
};

type PilotTailArchetype =
  | 'human_scarf'
  | 'bushy'
  | 'cat_long'
  | 'shiba_curl'
  | 'dragon_spade'
  | 'puff'
  | 'raccoon_ringed'
  | 'otter_paddle'
  | 'owl_feathers';

const PILOT_SPECIES_TAIL_ARCHETYPE: Readonly<Record<CharacterSpecies, PilotTailArchetype>> = {
  human: 'human_scarf',
  dongdong: 'bushy',
  fox: 'bushy',
  cuicuisha: 'bushy',
  wolf: 'bushy',
  rf_cui: 'bushy',
  mingsu: 'bushy',
  dragonwolf: 'dragon_spade',
  cat: 'cat_long',
  tiger: 'cat_long',
  snowleopard: 'cat_long',
  panther: 'cat_long',
  shiba: 'shiba_curl',
  corgi: 'puff',
  bunny: 'puff',
  bear: 'puff',
  panda: 'puff',
  ramian: 'puff',
  deer: 'puff',
  dragon: 'dragon_spade',
  lingxun: 'dragon_spade',
  xiaoyu: 'dragon_spade',
  raccoon: 'raccoon_ringed',
  otter: 'otter_paddle',
  owl: 'owl_feathers',
};

type PilotAppearance = Pick<
  CharacterConfig,
  'species' | 'hairColor' | 'skinColor' | 'outfitColor' | 'pantsColor' | 'accessory'
>;

function buildVoxelFurryPilot(
  character: PilotAppearance,
  trackDisposable: <T extends THREE.BufferGeometry | THREE.Material>(item: T) => T
): PilotRig {
  const root = new THREE.Group();
  const tiltGroup = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(tiltGroup);
  tiltGroup.add(bodyGroup);

  const furCol = parseColorSafe(character.hairColor, 0xf97316);
  const skinCol = parseColorSafe(character.skinColor, 0xfff7ed);
  const outfitCol = parseColorSafe(character.outfitColor, 0x3b82f6);
  const pantsCol = parseColorSafe(character.pantsColor, 0x1e3a8a);

  const furMat = trackDisposable(
    new THREE.MeshStandardMaterial({ color: furCol, roughness: 0.65, metalness: 0.05 })
  );
  const skinMat = trackDisposable(
    new THREE.MeshStandardMaterial({ color: skinCol, roughness: 0.72, metalness: 0.02 })
  );
  const outfitMat = trackDisposable(
    new THREE.MeshStandardMaterial({ color: outfitCol, roughness: 0.55, metalness: 0.1 })
  );
  const pantsMat = trackDisposable(
    new THREE.MeshStandardMaterial({ color: pantsCol, roughness: 0.7, metalness: 0.05 })
  );
  const darkMat = trackDisposable(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.25 })
  );
  const whiteMat = trackDisposable(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.15,
      roughness: 0.3,
    })
  );
  const boardBodyMat = trackDisposable(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.3,
      metalness: 0.75,
    })
  );
  const boardGlowMat = trackDisposable(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.65,
      roughness: 0.2,
      metalness: 0.3,
    })
  );
  const flameMat = trackDisposable(
    new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.9,
    })
  );

  // --- Hoverboard ---
  const boardGroup = new THREE.Group();
  boardGroup.position.set(0, 0.22, 0);
  tiltGroup.add(boardGroup);

  const deckGeo = trackDisposable(new THREE.BoxGeometry(0.95, 0.12, 2.05));
  const deckMesh = new THREE.Mesh(deckGeo, boardBodyMat);
  deckMesh.castShadow = true;
  deckMesh.receiveShadow = true;
  boardGroup.add(deckMesh);

  // Tapered front nose
  const noseGeo = trackDisposable(new THREE.ConeGeometry(0.48, 0.55, 4));
  const noseMesh = new THREE.Mesh(noseGeo, boardBodyMat);
  noseMesh.rotation.x = -Math.PI / 2;
  noseMesh.rotation.y = Math.PI / 4;
  noseMesh.scale.set(1.0, 1.0, 0.18);
  noseMesh.position.set(0, 0, -1.25);
  noseMesh.castShadow = true;
  boardGroup.add(noseMesh);

  // Glowing side neon rails & under-glow strip
  const railGeo = trackDisposable(new THREE.BoxGeometry(0.08, 0.08, 1.98));
  const leftRail = new THREE.Mesh(railGeo, boardGlowMat);
  leftRail.position.set(-0.48, 0.02, 0);
  const rightRail = new THREE.Mesh(railGeo, boardGlowMat);
  rightRail.position.set(0.48, 0.02, 0);
  boardGroup.add(leftRail, rightRail);

  const underGlowGeo = trackDisposable(new THREE.BoxGeometry(0.68, 0.05, 1.55));
  const underGlow = new THREE.Mesh(underGlowGeo, boardGlowMat);
  underGlow.position.set(0, -0.07, 0);
  boardGroup.add(underGlow);

  // Twin rear thruster pods + glowing flames
  const podGeo = trackDisposable(new THREE.CylinderGeometry(0.11, 0.14, 0.34, 8));
  const leftPod = new THREE.Mesh(podGeo, boardBodyMat);
  leftPod.rotation.x = Math.PI / 2;
  leftPod.position.set(-0.28, -0.02, 1.04);
  const rightPod = new THREE.Mesh(podGeo, boardBodyMat);
  rightPod.rotation.x = Math.PI / 2;
  rightPod.position.set(0.28, -0.02, 1.04);
  boardGroup.add(leftPod, rightPod);

  const flameGeo = trackDisposable(new THREE.ConeGeometry(0.12, 0.72, 6));
  const leftFlame = new THREE.Mesh(flameGeo, flameMat);
  leftFlame.rotation.x = Math.PI / 2;
  leftFlame.position.set(-0.28, -0.02, 1.52);
  const rightFlame = new THREE.Mesh(flameGeo, flameMat);
  rightFlame.rotation.x = Math.PI / 2;
  rightFlame.position.set(0.28, -0.02, 1.52);
  boardGroup.add(leftFlame, rightFlame);

  // Pulsing point light attached to hoverboard
  const hoverLight = new THREE.PointLight(0x38bdf8, 3.2, 11, 1.5);
  hoverLight.position.set(0, 0.55, 0.4);
  boardGroup.add(hoverLight);

  // --- Voxel Furry Pilot Body (mounted slightly sideways-forward surfer stance) ---
  bodyGroup.position.set(0, 0.3, 0);

  const isFurry = character.species !== 'human';
  const headBaseMat = isFurry ? furMat : skinMat;

  // Boots / Legs
  const legGeo = trackDisposable(new THREE.BoxGeometry(0.2, 0.36, 0.22));
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.16, 0.18, -0.18);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.16, 0.18, 0.22);
  rightLeg.castShadow = true;
  bodyGroup.add(leftLeg, rightLeg);

  // Torso (outfit)
  const torsoGeo = trackDisposable(new THREE.BoxGeometry(0.56, 0.58, 0.38));
  const torso = new THREE.Mesh(torsoGeo, outfitMat);
  torso.position.set(0, 0.62, 0);
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Chest accent / scarf strip
  const scarfGeo = trackDisposable(new THREE.BoxGeometry(0.6, 0.12, 0.42));
  const scarf = new THREE.Mesh(scarfGeo, skinMat);
  scarf.position.set(0, 0.88, 0);
  bodyGroup.add(scarf);

  // Outstretched balancing arms
  const armGeo = trackDisposable(new THREE.BoxGeometry(0.16, 0.42, 0.16));
  const leftArm = new THREE.Mesh(armGeo, outfitMat);
  leftArm.position.set(-0.42, 0.66, -0.04);
  leftArm.rotation.z = 0.72;
  leftArm.castShadow = true;
  const rightArm = new THREE.Mesh(armGeo, outfitMat);
  rightArm.position.set(0.42, 0.66, 0.04);
  rightArm.rotation.z = -0.72;
  rightArm.castShadow = true;
  bodyGroup.add(leftArm, rightArm);

  // Cute paws / hands
  const pawGeo = trackDisposable(new THREE.BoxGeometry(0.15, 0.14, 0.15));
  const leftPaw = new THREE.Mesh(pawGeo, headBaseMat);
  leftPaw.position.set(-0.56, 0.52, -0.04);
  const rightPaw = new THREE.Mesh(pawGeo, headBaseMat);
  rightPaw.position.set(0.56, 0.52, 0.04);
  bodyGroup.add(leftPaw, rightPaw);

  // Head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.24, -0.03);
  bodyGroup.add(headGroup);

  const headGeo = trackDisposable(new THREE.BoxGeometry(0.66, 0.62, 0.62));
  const head = new THREE.Mesh(headGeo, headBaseMat);
  head.castShadow = true;
  headGroup.add(head);

  if (isFurry) {
    // Furry muzzle + cute nose (facing forward -Z, plus cute cheeks visible from rear/3/4!)
    const muzzleGeo = trackDisposable(new THREE.BoxGeometry(0.32, 0.2, 0.18));
    const muzzle = new THREE.Mesh(muzzleGeo, skinMat);
    muzzle.position.set(0, -0.1, -0.34);
    headGroup.add(muzzle);

    const noseGeo = trackDisposable(new THREE.BoxGeometry(0.1, 0.07, 0.06));
    const nose = new THREE.Mesh(noseGeo, darkMat);
    nose.position.set(0, -0.04, -0.43);
    headGroup.add(nose);

    // Side fluff tufts (visible from camera behind!)
    const fluffGeo = trackDisposable(new THREE.BoxGeometry(0.12, 0.18, 0.24));
    const leftFluff = new THREE.Mesh(fluffGeo, skinMat);
    leftFluff.position.set(-0.36, -0.1, 0.02);
    const rightFluff = new THREE.Mesh(fluffGeo, skinMat);
    rightFluff.position.set(0.36, -0.1, 0.02);
    headGroup.add(leftFluff, rightFluff);
  } else {
    // Human voxel hair cap & back hair
    const hairTopGeo = trackDisposable(new THREE.BoxGeometry(0.7, 0.22, 0.68));
    const hairTop = new THREE.Mesh(hairTopGeo, furMat);
    hairTop.position.set(0, 0.24, 0.02);
    headGroup.add(hairTop);

    const hairBackGeo = trackDisposable(new THREE.BoxGeometry(0.68, 0.44, 0.16));
    const hairBack = new THREE.Mesh(hairBackGeo, furMat);
    hairBack.position.set(0, 0.02, 0.28);
    headGroup.add(hairBack);
  }

  // Expressive Eyes (front -Z, plus glowing side-visable goggles/band)
  const eyeWhiteGeo = trackDisposable(new THREE.BoxGeometry(0.12, 0.14, 0.04));
  const pupilGeo = trackDisposable(new THREE.BoxGeometry(0.07, 0.1, 0.05));
  for (const sx of [-0.16, 0.16]) {
    const ew = new THREE.Mesh(eyeWhiteGeo, whiteMat);
    ew.position.set(sx, 0.05, -0.31);
    const ep = new THREE.Mesh(pupilGeo, darkMat);
    ep.position.set(sx, 0.04, -0.32);
    headGroup.add(ew, ep);
  }

  // Species-Specific 3D Voxel Ears (exhaustive across all 24 furry CharacterSpecies + human)
  const earArchetype = PILOT_SPECIES_EAR_ARCHETYPE[character.species];
  switch (earArchetype) {
    case 'bunny_long': {
      const earGeo = trackDisposable(new THREE.BoxGeometry(0.15, 0.56, 0.14));
      const innerGeo = trackDisposable(new THREE.BoxGeometry(0.08, 0.42, 0.06));
      const leftEar = new THREE.Mesh(earGeo, furMat);
      leftEar.position.set(-0.18, 0.56, 0.02);
      leftEar.rotation.z = 0.08;
      leftEar.castShadow = true;
      const leftInner = new THREE.Mesh(innerGeo, skinMat);
      leftInner.position.set(-0.18, 0.55, -0.04);
      leftInner.rotation.z = 0.08;

      const rightEar = new THREE.Mesh(earGeo, furMat);
      rightEar.position.set(0.18, 0.54, 0.02);
      rightEar.rotation.z = -0.18;
      rightEar.rotation.x = 0.15;
      rightEar.castShadow = true;
      const rightInner = new THREE.Mesh(innerGeo, skinMat);
      rightInner.position.set(0.18, 0.53, -0.04);
      rightInner.rotation.z = -0.18;
      rightInner.rotation.x = 0.15;

      headGroup.add(leftEar, leftInner, rightEar, rightInner);
      break;
    }
    case 'bear_round': {
      const earGeo = trackDisposable(new THREE.BoxGeometry(0.22, 0.22, 0.14));
      const innerGeo = trackDisposable(new THREE.BoxGeometry(0.12, 0.12, 0.08));
      for (const sx of [-0.26, 0.26]) {
        const ear = new THREE.Mesh(earGeo, furMat);
        ear.position.set(sx, 0.34, 0.02);
        ear.castShadow = true;
        const inner = new THREE.Mesh(innerGeo, skinMat);
        inner.position.set(sx, 0.34, -0.04);
        headGroup.add(ear, inner);
      }
      break;
    }
    case 'panda_round': {
      const isRamian = character.species === 'ramian';
      const earGeo = trackDisposable(new THREE.BoxGeometry(0.22, 0.22, 0.14));
      const innerGeo = trackDisposable(new THREE.BoxGeometry(0.12, 0.12, 0.08));
      const earMat = isRamian
        ? trackDisposable(new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.55 }))
        : darkMat;
      const innerMat = isRamian
        ? trackDisposable(new THREE.MeshStandardMaterial({ color: 0x60a5fa, roughness: 0.55 }))
        : darkMat;
      for (const sx of [-0.26, 0.26]) {
        const ear = new THREE.Mesh(earGeo, earMat);
        ear.position.set(sx, 0.34, 0.02);
        ear.castShadow = true;
        const inner = new THREE.Mesh(innerGeo, innerMat);
        inner.position.set(sx, 0.34, -0.04);
        headGroup.add(ear, inner);
      }
      break;
    }
    case 'bigcat_round': {
      const earGeo = trackDisposable(new THREE.BoxGeometry(0.21, 0.2, 0.14));
      const rimGeo = trackDisposable(new THREE.BoxGeometry(0.19, 0.06, 0.15));
      const innerGeo = trackDisposable(new THREE.BoxGeometry(0.11, 0.11, 0.07));
      const rimMat =
        character.species === 'panther'
          ? trackDisposable(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.48 }))
          : darkMat;
      for (const sx of [-0.26, 0.26]) {
        const ear = new THREE.Mesh(earGeo, furMat);
        ear.position.set(sx, 0.34, 0.02);
        ear.rotation.z = sx < 0 ? 0.16 : -0.16;
        ear.castShadow = true;
        const rim = new THREE.Mesh(rimGeo, rimMat);
        rim.position.set(sx * 1.04, 0.43, 0.03);
        rim.rotation.z = sx < 0 ? 0.16 : -0.16;
        const inner = new THREE.Mesh(innerGeo, skinMat);
        inner.position.set(sx, 0.33, -0.04);
        inner.rotation.z = sx < 0 ? 0.16 : -0.16;
        headGroup.add(ear, rim, inner);
      }
      break;
    }
    case 'raccoon_rim': {
      const earGeo = trackDisposable(new THREE.BoxGeometry(0.2, 0.22, 0.13));
      const rimGeo = trackDisposable(new THREE.BoxGeometry(0.22, 0.05, 0.14));
      const innerGeo = trackDisposable(new THREE.BoxGeometry(0.1, 0.12, 0.06));
      for (const sx of [-0.25, 0.25]) {
        const ear = new THREE.Mesh(earGeo, darkMat);
        ear.position.set(sx, 0.35, 0.02);
        ear.rotation.z = sx < 0 ? 0.18 : -0.18;
        ear.castShadow = true;
        const rim = new THREE.Mesh(rimGeo, whiteMat);
        rim.position.set(sx * 1.05, 0.45, 0.02);
        rim.rotation.z = sx < 0 ? 0.18 : -0.18;
        const inner = new THREE.Mesh(innerGeo, skinMat);
        inner.position.set(sx, 0.34, -0.04);
        inner.rotation.z = sx < 0 ? 0.18 : -0.18;
        headGroup.add(ear, rim, inner);
      }
      break;
    }
    case 'otter_side': {
      const earGeo = trackDisposable(new THREE.BoxGeometry(0.16, 0.16, 0.12));
      const innerGeo = trackDisposable(new THREE.BoxGeometry(0.09, 0.09, 0.06));
      for (const sx of [-0.34, 0.34]) {
        const ear = new THREE.Mesh(earGeo, furMat);
        ear.position.set(sx, 0.2, 0.02);
        ear.castShadow = true;
        const inner = new THREE.Mesh(innerGeo, skinMat);
        inner.position.set(sx, 0.2, -0.04);
        headGroup.add(ear, inner);
      }
      break;
    }
    case 'dragon_horns': {
      const hornMat = trackDisposable(
        new THREE.MeshStandardMaterial({
          color: character.species === 'lingxun' ? 0xfacc15 : 0xf59e0b,
          metalness: 0.35,
          roughness: 0.32,
        })
      );
      const hornGeo = trackDisposable(new THREE.ConeGeometry(0.11, 0.38, 4));
      const finGeo = trackDisposable(new THREE.BoxGeometry(0.2, 0.09, 0.1));
      for (const sx of [-0.2, 0.2]) {
        const side = sx < 0 ? -1 : 1;
        const horn = new THREE.Mesh(hornGeo, hornMat);
        horn.position.set(sx, 0.44, 0.02);
        horn.rotation.z = -side * 0.26;
        horn.castShadow = true;
        const fin = new THREE.Mesh(finGeo, furMat);
        fin.position.set(side * 0.36, 0.14, 0.02);
        fin.rotation.z = side * 0.28;
        headGroup.add(horn, fin);
      }
      break;
    }
    case 'frost_beast': {
      const crystalMat = trackDisposable(
        new THREE.MeshStandardMaterial({
          color: 0x7dd3fc,
          emissive: 0x0284c7,
          emissiveIntensity: 0.45,
          roughness: 0.2,
          metalness: 0.3,
        })
      );
      const hornGeo = trackDisposable(new THREE.ConeGeometry(0.1, 0.38, 4));
      const earGeo = trackDisposable(new THREE.BoxGeometry(0.24, 0.12, 0.11));
      const innerGeo = trackDisposable(new THREE.BoxGeometry(0.16, 0.07, 0.06));
      for (const sx of [-0.18, 0.18]) {
        const side = sx < 0 ? -1 : 1;
        const horn = new THREE.Mesh(hornGeo, crystalMat);
        horn.position.set(sx, 0.45, 0.02);
        horn.rotation.z = -side * 0.22;
        horn.rotation.x = 0.16;
        horn.castShadow = true;
        const ear = new THREE.Mesh(earGeo, furMat);
        ear.position.set(side * 0.36, 0.18, 0.02);
        ear.rotation.z = side * 0.24;
        const inner = new THREE.Mesh(innerGeo, crystalMat);
        inner.position.set(side * 0.37, 0.18, -0.03);
        inner.rotation.z = side * 0.24;
        headGroup.add(horn, ear, inner);
      }
      break;
    }
    case 'dragon_wolf': {
      const hornMat = trackDisposable(
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.45, roughness: 0.3 })
      );
      const earGeo = trackDisposable(new THREE.ConeGeometry(0.14, 0.36, 4));
      const innerGeo = trackDisposable(new THREE.ConeGeometry(0.08, 0.22, 4));
      const hornGeo = trackDisposable(new THREE.ConeGeometry(0.08, 0.34, 4));
      for (const sx of [-0.24, 0.24]) {
        const side = sx < 0 ? -1 : 1;
        const ear = new THREE.Mesh(earGeo, furMat);
        ear.position.set(sx, 0.44, 0.02);
        ear.rotation.y = Math.PI / 4;
        ear.rotation.z = -side * 0.2;
        ear.castShadow = true;
        const inner = new THREE.Mesh(innerGeo, skinMat);
        inner.position.set(sx, 0.41, -0.04);
        inner.rotation.y = Math.PI / 4;
        inner.rotation.z = -side * 0.2;
        const horn = new THREE.Mesh(hornGeo, hornMat);
        horn.position.set(side * 0.13, 0.46, 0.08);
        horn.rotation.z = -side * 0.18;
        horn.rotation.x = 0.2;
        horn.castShadow = true;
        headGroup.add(ear, inner, horn);
      }
      break;
    }
    case 'deer_antlers': {
      const antlerMat = trackDisposable(
        new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.7 })
      );
      const stemGeo = trackDisposable(new THREE.BoxGeometry(0.07, 0.42, 0.07));
      const tineGeo = trackDisposable(new THREE.BoxGeometry(0.06, 0.22, 0.06));
      const earGeo = trackDisposable(new THREE.BoxGeometry(0.16, 0.1, 0.08));
      for (const sx of [-0.2, 0.2]) {
        const side = sx < 0 ? -1 : 1;
        const stem = new THREE.Mesh(stemGeo, antlerMat);
        stem.position.set(sx, 0.46, 0.02);
        stem.rotation.z = -side * 0.18;
        const tine = new THREE.Mesh(tineGeo, antlerMat);
        tine.position.set(sx * 1.45, 0.52, 0.02);
        tine.rotation.z = -side * 0.55;
        const ear = new THREE.Mesh(earGeo, furMat);
        ear.position.set(side * 0.35, 0.22, 0.02);
        ear.rotation.z = -side * 0.2;
        headGroup.add(stem, tine, ear);
      }
      break;
    }
    case 'owl_tufts': {
      const beakMat = trackDisposable(
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 })
      );
      const tuftGeo = trackDisposable(new THREE.BoxGeometry(0.18, 0.24, 0.12));
      const tipGeo = trackDisposable(new THREE.BoxGeometry(0.1, 0.16, 0.09));
      for (const sx of [-0.24, 0.24]) {
        const side = sx < 0 ? -1 : 1;
        const tuft = new THREE.Mesh(tuftGeo, furMat);
        tuft.position.set(sx, 0.37, 0.02);
        tuft.rotation.z = -side * 0.42;
        tuft.castShadow = true;
        const tip = new THREE.Mesh(tipGeo, skinMat);
        tip.position.set(sx * 1.24, 0.45, 0.0);
        tip.rotation.z = -side * 0.42;
        headGroup.add(tuft, tip);
      }
      const beakGeo = trackDisposable(new THREE.ConeGeometry(0.08, 0.14, 4));
      const beak = new THREE.Mesh(beakGeo, beakMat);
      beak.position.set(0, -0.05, -0.42);
      beak.rotation.x = -Math.PI / 2;
      headGroup.add(beak);
      break;
    }
    case 'corgi_big': {
      const innerPinkMat = trackDisposable(
        new THREE.MeshStandardMaterial({ color: 0xfda4af, roughness: 0.55 })
      );
      const earGeo = trackDisposable(new THREE.ConeGeometry(0.2, 0.44, 4));
      const innerGeo = trackDisposable(new THREE.ConeGeometry(0.12, 0.3, 4));
      for (const sx of [-0.24, 0.24]) {
        const side = sx < 0 ? -1 : 1;
        const ear = new THREE.Mesh(earGeo, furMat);
        ear.position.set(sx, 0.48, 0.02);
        ear.rotation.y = Math.PI / 4;
        ear.rotation.z = -side * 0.26;
        ear.castShadow = true;
        const inner = new THREE.Mesh(innerGeo, innerPinkMat);
        inner.position.set(sx, 0.45, -0.04);
        inner.rotation.y = Math.PI / 4;
        inner.rotation.z = -side * 0.26;
        headGroup.add(ear, inner);
      }
      break;
    }
    case 'shiba_tri': {
      const earGeo = trackDisposable(new THREE.ConeGeometry(0.16, 0.34, 4));
      const innerGeo = trackDisposable(new THREE.ConeGeometry(0.09, 0.22, 4));
      for (const sx of [-0.23, 0.23]) {
        const side = sx < 0 ? -1 : 1;
        const ear = new THREE.Mesh(earGeo, furMat);
        ear.position.set(sx, 0.44, 0.0);
        ear.rotation.y = Math.PI / 4;
        ear.rotation.z = -side * 0.18;
        ear.rotation.x = -0.12;
        ear.castShadow = true;
        const inner = new THREE.Mesh(innerGeo, skinMat);
        inner.position.set(sx, 0.42, -0.05);
        inner.rotation.y = Math.PI / 4;
        inner.rotation.z = -side * 0.18;
        inner.rotation.x = -0.12;
        headGroup.add(ear, inner);
      }
      break;
    }
    case 'fox_tall':
    case 'wolf_erect':
    case 'cat_perky': {
      const earHeight = earArchetype === 'cat_perky' ? 0.32 : earArchetype === 'fox_tall' ? 0.44 : 0.42;
      const earRadius = earArchetype === 'wolf_erect' ? 0.15 : 0.17;
      const earGeo = trackDisposable(new THREE.ConeGeometry(earRadius, earHeight, 4));
      const innerGeo = trackDisposable(new THREE.ConeGeometry(earRadius * 0.56, earHeight * 0.65, 4));
      const tipMat =
        earArchetype === 'fox_tall'
          ? character.species === 'cuicuisha'
            ? trackDisposable(new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.5 }))
            : darkMat
          : null;
      const tipGeo = tipMat ? trackDisposable(new THREE.ConeGeometry(earRadius * 0.42, earHeight * 0.34, 4)) : null;
      for (const sx of [-0.22, 0.22]) {
        const ear = new THREE.Mesh(earGeo, furMat);
        ear.position.set(sx, 0.3 + earHeight * 0.42, 0.02);
        ear.rotation.y = Math.PI / 4;
        ear.rotation.z = sx < 0 ? 0.14 : -0.14;
        ear.castShadow = true;
        const inner = new THREE.Mesh(innerGeo, skinMat);
        inner.position.set(sx, 0.28 + earHeight * 0.36, -0.04);
        inner.rotation.y = Math.PI / 4;
        inner.rotation.z = sx < 0 ? 0.14 : -0.14;
        headGroup.add(ear, inner);
        if (tipMat && tipGeo) {
          const tip = new THREE.Mesh(tipGeo, tipMat);
          tip.position.set(sx * 1.09, 0.3 + earHeight * 0.78, 0.02);
          tip.rotation.y = Math.PI / 4;
          tip.rotation.z = sx < 0 ? 0.14 : -0.14;
          headGroup.add(tip);
        }
      }
      break;
    }
    case 'human_ahoge': {
      // Reserved strictly for character.species === 'human'
      const ahogeGeo = trackDisposable(new THREE.ConeGeometry(0.08, 0.24, 4));
      const ahoge = new THREE.Mesh(ahogeGeo, furMat);
      ahoge.position.set(0, 0.44, 0.02);
      ahoge.rotation.z = -0.2;
      headGroup.add(ahoge);
      break;
    }
  }

  // Optional cute accessory highlight
  if (character.accessory === 'crown') {
    const crownMat = trackDisposable(
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.4,
        metalness: 0.7,
        roughness: 0.25,
      })
    );
    const crownGeo = trackDisposable(new THREE.CylinderGeometry(0.18, 0.2, 0.16, 6));
    const crown = new THREE.Mesh(crownGeo, crownMat);
    crown.position.set(0, 0.4, 0);
    headGroup.add(crown);
  } else if (character.accessory === 'headphones') {
    const hpMat = trackDisposable(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.5,
      })
    );
    const cupGeo = trackDisposable(new THREE.BoxGeometry(0.1, 0.22, 0.2));
    const lCup = new THREE.Mesh(cupGeo, hpMat);
    lCup.position.set(-0.37, 0.02, 0);
    const rCup = new THREE.Mesh(cupGeo, hpMat);
    rCup.position.set(0.37, 0.02, 0);
    headGroup.add(lCup, rCup);
  } else if (character.accessory === 'wizardHat') {
    const hatMat = trackDisposable(
      new THREE.MeshStandardMaterial({ color: 0x4c1d95, roughness: 0.6 })
    );
    const brimGeo = trackDisposable(new THREE.CylinderGeometry(0.45, 0.45, 0.06, 8));
    const coneGeo = trackDisposable(new THREE.ConeGeometry(0.28, 0.56, 8));
    const brim = new THREE.Mesh(brimGeo, hatMat);
    brim.position.set(0, 0.34, 0);
    const cone = new THREE.Mesh(coneGeo, hatMat);
    cone.position.set(0, 0.62, 0.04);
    cone.rotation.x = 0.14;
    headGroup.add(brim, cone);
  }

  // --- Wagging 3D Tail (exhaustive across all 24 furry CharacterSpecies + human) ---
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 0.48, 0.22);
  bodyGroup.add(tailGroup);

  const tailArchetype = PILOT_SPECIES_TAIL_ARCHETYPE[character.species];
  switch (tailArchetype) {
    case 'puff': {
      const puffMat =
        character.species === 'bunny' || character.species === 'deer' || character.species === 'corgi'
          ? whiteMat
          : character.species === 'panda'
            ? darkMat
            : character.species === 'ramian'
              ? trackDisposable(new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.55 }))
              : furMat;
      const pomGeo = trackDisposable(
        new THREE.BoxGeometry(
          character.species === 'bunny' ? 0.24 : 0.21,
          character.species === 'bunny' ? 0.24 : 0.21,
          character.species === 'bunny' ? 0.24 : 0.2
        )
      );
      const pom = new THREE.Mesh(pomGeo, puffMat);
      pom.position.set(0, 0.02, 0.16);
      pom.castShadow = true;
      tailGroup.add(pom);
      break;
    }
    case 'cat_long': {
      const seg1Geo = trackDisposable(new THREE.BoxGeometry(0.12, 0.12, 0.42));
      const seg2Geo = trackDisposable(new THREE.BoxGeometry(0.11, 0.36, 0.11));
      const seg1 = new THREE.Mesh(seg1Geo, furMat);
      seg1.position.set(0, 0.05, 0.22);
      seg1.rotation.x = 0.25;
      seg1.castShadow = true;
      const seg2 = new THREE.Mesh(seg2Geo, furMat);
      seg2.position.set(0, 0.24, 0.4);
      seg2.castShadow = true;
      tailGroup.add(seg1, seg2);
      break;
    }
    case 'bushy': {
      const baseGeo = trackDisposable(new THREE.BoxGeometry(0.24, 0.24, 0.46));
      const tipGeo = trackDisposable(new THREE.BoxGeometry(0.22, 0.22, 0.24));
      const base = new THREE.Mesh(baseGeo, furMat);
      base.position.set(0, 0.06, 0.24);
      base.rotation.x = 0.22;
      base.castShadow = true;
      const tip = new THREE.Mesh(tipGeo, skinMat);
      tip.position.set(0, 0.12, 0.56);
      tip.rotation.x = 0.22;
      tip.castShadow = true;
      tailGroup.add(base, tip);
      break;
    }
    case 'shiba_curl': {
      const curlGeo = trackDisposable(new THREE.TorusGeometry(0.14, 0.065, 6, 12, Math.PI * 1.5));
      const curl = new THREE.Mesh(curlGeo, furMat);
      curl.position.set(0, 0.16, 0.18);
      curl.rotation.y = Math.PI / 2;
      curl.castShadow = true;
      tailGroup.add(curl);
      break;
    }
    case 'dragon_spade': {
      const tipMat =
        character.species === 'xiaoyu'
          ? trackDisposable(
              new THREE.MeshStandardMaterial({
                color: 0x7dd3fc,
                emissive: 0x0284c7,
                emissiveIntensity: 0.4,
                roughness: 0.25,
              })
            )
          : trackDisposable(
              new THREE.MeshStandardMaterial({
                color: 0xfbbf24,
                metalness: 0.55,
                roughness: 0.3,
              })
            );
      const baseGeo = trackDisposable(new THREE.BoxGeometry(0.16, 0.16, 0.48));
      const tipGeo = trackDisposable(new THREE.BoxGeometry(0.2, 0.2, 0.2));
      const base = new THREE.Mesh(baseGeo, furMat);
      base.position.set(0, 0.05, 0.25);
      base.rotation.x = 0.2;
      base.castShadow = true;
      const tip = new THREE.Mesh(tipGeo, tipMat);
      tip.position.set(0, 0.14, 0.52);
      tip.rotation.x = 0.35;
      tip.castShadow = true;
      tailGroup.add(base, tip);
      break;
    }
    case 'raccoon_ringed': {
      const segGeo = trackDisposable(new THREE.BoxGeometry(0.22, 0.22, 0.15));
      const tipGeo = trackDisposable(new THREE.BoxGeometry(0.19, 0.19, 0.14));
      const s1 = new THREE.Mesh(segGeo, furMat);
      s1.position.set(0, 0.04, 0.14);
      s1.rotation.x = 0.22;
      s1.castShadow = true;
      const s2 = new THREE.Mesh(segGeo, darkMat);
      s2.position.set(0, 0.09, 0.29);
      s2.rotation.x = 0.26;
      s2.castShadow = true;
      const s3 = new THREE.Mesh(segGeo, furMat);
      s3.position.set(0, 0.14, 0.44);
      s3.rotation.x = 0.3;
      s3.castShadow = true;
      const s4 = new THREE.Mesh(tipGeo, darkMat);
      s4.position.set(0, 0.19, 0.58);
      s4.rotation.x = 0.32;
      s4.castShadow = true;
      tailGroup.add(s1, s2, s3, s4);
      break;
    }
    case 'otter_paddle': {
      const baseGeo = trackDisposable(new THREE.BoxGeometry(0.2, 0.12, 0.48));
      const tipGeo = trackDisposable(new THREE.BoxGeometry(0.16, 0.09, 0.22));
      const base = new THREE.Mesh(baseGeo, furMat);
      base.position.set(0, 0.02, 0.25);
      base.rotation.x = 0.16;
      base.castShadow = true;
      const tip = new THREE.Mesh(tipGeo, skinMat);
      tip.position.set(0, 0.07, 0.54);
      tip.rotation.x = 0.2;
      tip.castShadow = true;
      tailGroup.add(base, tip);
      break;
    }
    case 'owl_feathers': {
      const fan1Geo = trackDisposable(new THREE.BoxGeometry(0.3, 0.09, 0.24));
      const fan2Geo = trackDisposable(new THREE.BoxGeometry(0.22, 0.07, 0.18));
      const fan1 = new THREE.Mesh(fan1Geo, furMat);
      fan1.position.set(0, 0.04, 0.14);
      fan1.rotation.x = -0.32;
      fan1.castShadow = true;
      const fan2 = new THREE.Mesh(fan2Geo, skinMat);
      fan2.position.set(0, 0.01, 0.27);
      fan2.rotation.x = -0.38;
      tailGroup.add(fan1, fan2);
      break;
    }
    case 'human_scarf': {
      // Reserved strictly for character.species === 'human'
      const ribbonGeo = trackDisposable(new THREE.BoxGeometry(0.18, 0.08, 0.52));
      const ribbon = new THREE.Mesh(ribbonGeo, outfitMat);
      ribbon.position.set(0, 0.32, 0.28);
      tailGroup.add(ribbon);
      break;
    }
  }

  // --- Energy Shield Bubble (visible when shielded) ---
  const shieldGeo = trackDisposable(new THREE.IcosahedronGeometry(1.22, 1));
  const shieldMat = trackDisposable(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.48,
    })
  );
  const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
  shieldMesh.position.set(0, 0.95, 0);
  shieldMesh.visible = false;
  root.add(shieldMesh);

  // --- Turbo Boost Aura Cone ---
  const auraGeo = trackDisposable(new THREE.ConeGeometry(1.08, 2.5, 12, 1, true));
  const auraMat = trackDisposable(
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      wireframe: true,
    })
  );
  const boostAuraMesh = new THREE.Mesh(auraGeo, auraMat);
  boostAuraMesh.rotation.x = -Math.PI / 2;
  boostAuraMesh.position.set(0, 0.9, -0.35);
  boostAuraMesh.visible = false;
  tiltGroup.add(boostAuraMesh);

  return {
    root,
    tiltGroup,
    bodyGroup,
    tailGroup,
    leftFlame,
    rightFlame,
    boardGlowMat,
    shieldMesh,
    boostAuraMesh,
    hoverLight,
  };
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export function FurrySkyRunner3DModal({
  open,
  character,
  onClose,
}: {
  open: boolean;
  character: CharacterConfig;
  onClose: () => void;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const wakeLoopRef = useRef<(() => void) | null>(null);
  const stopLoopRef = useRef<(() => void) | null>(null);
  const occludedRef = useRef<boolean>(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const contextLostRef = useRef(false);
  const [muted, setMuted] = useState(false);
  const [showTouchPad, setShowTouchPad] = useState(false);
  const mutedRef = useRef(false);
  mutedRef.current = muted;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const { species, hairColor, skinColor, outfitColor, pantsColor, accessory } = character;
  const pilotAppearance = useMemo<PilotAppearance>(
    () => ({
      species,
      hairColor,
      skinColor,
      outfitColor,
      pantsColor,
      accessory,
    }),
    [species, hairColor, skinColor, outfitColor, pantsColor, accessory]
  );

  const [hud, setHud] = useState<HudState>(() => {
    const best = loadBestRecord();
    return {
      phase: 'ready',
      distance: 0,
      score: 0,
      combo: 0,
      maxCombo: 0,
      hearts: MAX_HEARTS,
      hasShield: false,
      boostCharge: 0,
      boostActive: false,
      zoneIndex: 0,
      honeyCrystals: 0,
      bestDistance: best.bestDistance,
      bestScore: best.bestScore,
      isNewBest: false,
      coinsEarnedRun: 0,
      coinSaveFailed: false,
      bestSaveFailed: false,
      walletCoins: getTownHoneyCoins(),
      zoneToast: null,
      eventToast: null,
    };
  });

  // Shared game controller refs so React UI buttons & keyboard drive the Three.js loop directly
  const controlsRef = useRef<{
    moveLane: (delta: -1 | 1) => void;
    jump: () => void;
    triggerBoost: () => void;
    startRun: () => void;
    togglePause: () => void;
    pauseIfPlaying: () => void;
  }>({
    moveLane: () => {},
    jump: () => {},
    triggerBoost: () => {},
    startRun: () => {},
    togglePause: () => {},
    pauseIfPlaying: () => {},
  });

  useVisibilityPause(
    () => {
      controlsRef.current.pauseIfPlaying();
    },
    open,
    { includeBlur: true }
  );

  useEffect(() => {
    if (!open) {
      occludedRef.current = false;
      return;
    }
    const checkOcclusion = () => {
      const occluded = isElementOccludedByBlockingDialog(modalRef.current);
      const wasOccluded = occludedRef.current;
      occludedRef.current = occluded;
      if (occluded) {
        controlsRef.current.pauseIfPlaying();
        stopLoopRef.current?.();
      } else if (wasOccluded) {
        wakeLoopRef.current?.();
      }
    };
    checkOcclusion();
    return subscribeVisibleDialogs(checkOcclusion);
  }, [open]);

  const playSfx = useCallback((fn: () => void) => {
    if (!mutedRef.current) {
      try {
        fn();
      } catch {
        // Ignore audio errors when context is locked
      }
    }
  }, []);

  // Ensure Escape still closes the modal cleanly when WebGL initialization falls back to error UI
  useEffect(() => {
    if (!open || !webglError) return;
    const onFallbackKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'Escape') {
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
          e.preventDefault();
          e.stopPropagation();
          modalRef.current.removeAttribute('data-px-fullscreen');
          const fsBtn = modalRef.current.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          fsBtn?.setAttribute('aria-pressed', 'false');
          playSfx(() => soundEngine.playClick());
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        playSfx(() => soundEngine.playClick());
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onFallbackKeyDown);
    return () => window.removeEventListener('keydown', onFallbackKeyDown);
  }, [open, webglError, playSfx]);

  // Main Three.js lifecycle (mounts when `open` becomes true, disposes completely on close/unmount)
  useEffect(() => {
    if (!open) return;
    const container = mountRef.current;
    if (!container) return;

    setWebglError(null);
    contextLostRef.current = false;

    // Track every allocated geometry and material for guaranteed 100% disposal
    const disposableGeometries = new Set<THREE.BufferGeometry>();
    const disposableMaterials = new Set<THREE.Material>();

    function track<T extends THREE.BufferGeometry | THREE.Material>(item: T): T {
      if (item instanceof THREE.BufferGeometry) {
        disposableGeometries.add(item);
      } else {
        disposableMaterials.add(item);
      }
      return item;
    }

    // 1. Renderer
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
    } catch {
      setWebglError('当前浏览器环境暂不支持 WebGL 3D 渲染，请开启硬件加速后重试。');
      return;
    }

    const initWidth = Math.max(Math.floor(container.clientWidth || VIEWPORT_W), 240);
    const initHeight = Math.max(Math.floor(container.clientHeight || VIEWPORT_H), 180);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initWidth, initHeight, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const canvasEl = renderer.domElement;
    canvasEl.setAttribute('data-webgl2-ignore', 'true');
    canvasEl.style.width = '100%';
    canvasEl.style.height = '100%';
    canvasEl.style.display = 'block';
    container.replaceChildren(canvasEl);

    // 2. Scene, Fog & Camera
    const initialZone = ZONES[0];
    const scene = new THREE.Scene();
    const bgColor = new THREE.Color(initialZone.skyHex);
    scene.background = bgColor;
    const fog = new THREE.FogExp2(initialZone.fogHex, initialZone.fogDensity);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(62, initWidth / initHeight, 0.2, 260);
    camera.position.set(0, 4.3, 7.6);
    camera.lookAt(0, 1.4, -14);

    // 3. Dynamic Lighting (Key Directional with PCFSoftShadowMap + Hemisphere Fill)
    const hemiLight = new THREE.HemisphereLight(
      initialZone.hemiSkyHex,
      initialZone.hemiGroundHex,
      1.15
    );
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(initialZone.sunHex, 1.85);
    sunLight.position.set(12, 22, 10);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 75;
    sunLight.shadow.camera.left = -16;
    sunLight.shadow.camera.right = 16;
    sunLight.shadow.camera.top = 24;
    sunLight.shadow.camera.bottom = -16;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    // 4. Giant Rotating Celestial Planet & Planetary Rings on Horizon
    const planetGroup = new THREE.Group();
    planetGroup.position.set(16, 24, -125);
    scene.add(planetGroup);

    const planetGeo = track(new THREE.SphereGeometry(14, 24, 20));
    const planetMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x312e81,
        emissive: 0x4f46e5,
        emissiveIntensity: 0.35,
        roughness: 0.7,
      })
    );
    const planetMesh = new THREE.Mesh(planetGeo, planetMat);
    planetGroup.add(planetMesh);

    const ringOuterGeo = track(new THREE.TorusGeometry(23, 0.9, 10, 48));
    const ringOuterMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.55,
      })
    );
    const ringOuter = new THREE.Mesh(ringOuterGeo, ringOuterMat);
    ringOuter.rotation.x = Math.PI * 0.42;
    ringOuter.rotation.y = 0.25;
    planetGroup.add(ringOuter);

    const ringInnerGeo = track(new THREE.TorusGeometry(19.2, 0.45, 8, 40));
    const ringInnerMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.65,
      })
    );
    const ringInner = new THREE.Mesh(ringInnerGeo, ringInnerMat);
    ringInner.rotation.x = Math.PI * 0.42;
    ringInner.rotation.y = 0.25;
    planetGroup.add(ringInner);

    // 5. 500-Star 3D Parallax Starfield (THREE.Points)
    const starPositions = new Float32Array(STAR_COUNT * 3);
    const starColors = new Float32Array(STAR_COUNT * 3);
    const starPalette = [
      new THREE.Color(0xffffff),
      new THREE.Color(0xbae6fd),
      new THREE.Color(0xfef08a),
      new THREE.Color(0xf9a8d4),
      new THREE.Color(0xc4b5fd),
    ];

    for (let i = 0; i < STAR_COUNT; i++) {
      const spreadX = (Math.random() - 0.5) * 140;
      const spreadY = Math.random() * 68 - 10;
      const spreadZ = -Math.random() * 190 + 15;
      starPositions[i * 3] = spreadX;
      starPositions[i * 3 + 1] = spreadY;
      starPositions[i * 3 + 2] = spreadZ;

      const c = starPalette[i % starPalette.length];
      starColors[i * 3] = c.r;
      starColors[i * 3 + 1] = c.g;
      starColors[i * 3 + 2] = c.b;
    }

    const starGeo = track(new THREE.BufferGeometry());
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMat = track(
      new THREE.PointsMaterial({
        size: 0.65,
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        sizeAttenuation: true,
        depthWrite: false,
      })
    );
    const starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);

    // 6. Endless Pooled Floating Sky-Track Slabs + Side Pylons
    const deckMat = track(
      new THREE.MeshStandardMaterial({
        color: initialZone.deckHex,
        roughness: 0.45,
        metalness: 0.35,
      })
    );
    const neonRailMat = track(
      new THREE.MeshStandardMaterial({
        color: initialZone.trackNeonHex,
        emissive: initialZone.trackNeonHex,
        emissiveIntensity: 1.45,
        roughness: 0.25,
      })
    );
    const laneLineMat = track(
      new THREE.MeshStandardMaterial({
        color: initialZone.accentHex,
        emissive: initialZone.accentHex,
        emissiveIntensity: 0.85,
        roughness: 0.3,
      })
    );
    const pylonBodyMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.5,
        metalness: 0.6,
      })
    );

    const slabGeo = track(new THREE.BoxGeometry(9.4, 0.55, SLAB_LENGTH - 0.14));
    const sideRailGeo = track(new THREE.BoxGeometry(0.2, 0.28, SLAB_LENGTH));
    const laneStripGeo = track(new THREE.BoxGeometry(0.09, 0.04, SLAB_LENGTH - 0.6));
    const crossBarGeo = track(new THREE.BoxGeometry(9.0, 0.04, 0.12));
    const pylonGeo = track(new THREE.BoxGeometry(0.42, 2.9, 0.42));
    const pylonCapGeo = track(new THREE.BoxGeometry(0.56, 0.3, 0.56));

    const trackSlabs: THREE.Group[] = [];
    for (let i = 0; i < SLAB_COUNT; i++) {
      const slabGroup = new THREE.Group();
      slabGroup.position.set(0, -0.28, 12 - i * SLAB_LENGTH);

      const deck = new THREE.Mesh(slabGeo, deckMat);
      deck.receiveShadow = true;
      slabGroup.add(deck);

      // Left & right neon rails
      const lRail = new THREE.Mesh(sideRailGeo, neonRailMat);
      lRail.position.set(-4.72, 0.25, 0);
      const rRail = new THREE.Mesh(sideRailGeo, neonRailMat);
      rRail.position.set(4.72, 0.25, 0);
      slabGroup.add(lRail, rRail);

      // Inner lane dividers (between -2.8 | 0 | +2.8 => at x = -1.4 and +1.4)
      const divL = new THREE.Mesh(laneStripGeo, laneLineMat);
      divL.position.set(-1.4, 0.285, 0);
      const divR = new THREE.Mesh(laneStripGeo, laneLineMat);
      divR.position.set(1.4, 0.285, 0);
      slabGroup.add(divL, divR);

      // Horizontal speed-sense cross rib
      const rib = new THREE.Mesh(crossBarGeo, neonRailMat);
      rib.position.set(0, 0.28, 0);
      slabGroup.add(rib);

      // Side pylons on every other slab
      if (i % 2 === 0) {
        for (const sx of [-5.25, 5.25]) {
          const pylon = new THREE.Mesh(pylonGeo, pylonBodyMat);
          pylon.position.set(sx, 1.05, 0);
          pylon.castShadow = true;
          const cap = new THREE.Mesh(pylonCapGeo, neonRailMat);
          cap.position.set(sx, 2.55, 0);
          slabGroup.add(pylon, cap);
        }
      }

      scene.add(slabGroup);
      trackSlabs.push(slabGroup);
    }

    // 7. Distant Floating Voxel Sky-Islands
    const islandRockMat = track(
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85, metalness: 0.1 })
    );
    const islandTopMat = track(
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.75, metalness: 0.1 })
    );
    const islandBaseGeo = track(new THREE.BoxGeometry(3.6, 1.5, 3.6));
    const islandTipGeo = track(new THREE.ConeGeometry(2.1, 2.8, 4));
    const islandCrystalGeo = track(new THREE.OctahedronGeometry(0.95, 0));

    const floatingIslands: FloatingIsland[] = [];
    for (let i = 0; i < ISLAND_COUNT; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const g = new THREE.Group();
      const x = side * (11.5 + Math.random() * 16);
      const y = -2.5 + Math.random() * 11;
      const z = -i * 11 - Math.random() * 8;
      g.position.set(x, y, z);
      const s = 0.7 + Math.random() * 0.9;
      g.scale.setScalar(s);

      const topBlock = new THREE.Mesh(islandBaseGeo, islandTopMat);
      const bottomSpike = new THREE.Mesh(islandTipGeo, islandRockMat);
      bottomSpike.rotation.x = Math.PI;
      bottomSpike.rotation.y = Math.PI / 4;
      bottomSpike.position.set(0, -2.0, 0);

      const crystalMat = track(
        new THREE.MeshStandardMaterial({
          color: initialZone.accentHex,
          emissive: initialZone.accentHex,
          emissiveIntensity: 0.9,
          roughness: 0.25,
        })
      );
      const crystal = new THREE.Mesh(islandCrystalGeo, crystalMat);
      crystal.position.set(0, 1.65, 0);
      crystal.rotation.y = Math.random() * Math.PI;

      g.add(topBlock, bottomSpike, crystal);
      scene.add(g);
      floatingIslands.push({
        group: g,
        crystalMat,
        side,
        baseY: y,
        bobPhase: Math.random() * Math.PI * 2,
      });
    }

    // 8. Build Voxel-3D Furry Pilot on Glowing Hoverboard
    const pilot = buildVoxelFurryPilot(pilotAppearance, track);
    scene.add(pilot.root);

    // 9. Hoverboard Thruster & Burst Particle Ribbon (THREE.Points)
    const trailParticles: TrailParticle[] = Array.from({ length: TRAIL_COUNT }, () => ({
      x: 0,
      y: -999,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 1,
      r: 0.4,
      g: 0.9,
      b: 1.0,
    }));
    let trailCursor = 0;

    const trailPosArr = new Float32Array(TRAIL_COUNT * 3);
    const trailColArr = new Float32Array(TRAIL_COUNT * 3);
    const trailGeo = track(new THREE.BufferGeometry());
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPosArr, 3));
    trailGeo.setAttribute('color', new THREE.BufferAttribute(trailColArr, 3));
    const trailMat = track(
      new THREE.PointsMaterial({
        size: 0.42,
        vertexColors: true,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const trailPoints = new THREE.Points(trailGeo, trailMat);
    scene.add(trailPoints);

    function emitParticle(
      x: number,
      y: number,
      z: number,
      vx: number,
      vy: number,
      vz: number,
      maxLife: number,
      r: number,
      g: number,
      b: number
    ) {
      const p = trailParticles[trailCursor];
      trailCursor = (trailCursor + 1) % TRAIL_COUNT;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = vx;
      p.vy = vy;
      p.vz = vz;
      p.life = maxLife;
      p.maxLife = maxLife;
      p.r = r;
      p.g = g;
      p.b = b;
    }

    function emitBurst(x: number, y: number, z: number, count: number, r: number, g: number, b: number) {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const speed = 2.4 + Math.random() * 4.5;
        emitParticle(
          x,
          y,
          z,
          Math.cos(angle) * speed,
          1.2 + Math.random() * 3.8,
          Math.sin(angle) * speed + 2,
          0.35 + Math.random() * 0.3,
          r,
          g,
          b
        );
      }
    }

    // 10. Shared Geometries & Materials for Obstacles & Collectibles
    const starRingGeo = track(new THREE.TorusGeometry(0.68, 0.14, 10, 22));
    const starRingMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.15,
        metalness: 0.75,
        roughness: 0.2,
      })
    );

    const honeyCubeGeo = track(new THREE.BoxGeometry(0.76, 0.76, 0.76));
    const honeyCubeMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 1.05,
        metalness: 0.35,
        roughness: 0.18,
      })
    );
    const honeyHaloGeo = track(new THREE.TorusGeometry(0.66, 0.06, 8, 18));
    const honeyHaloMat = track(
      new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.8 })
    );

    const shieldOrbGeo = track(new THREE.OctahedronGeometry(0.62, 1));
    const shieldOrbMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.35,
        metalness: 0.4,
        roughness: 0.15,
      })
    );
    const shieldRingGeo = track(new THREE.TorusGeometry(0.84, 0.06, 8, 20));
    const shieldRingMat = track(
      new THREE.MeshBasicMaterial({ color: 0x6ee7b7, transparent: true, opacity: 0.85 })
    );

    const laserPostGeo = track(new THREE.BoxGeometry(0.28, 1.32, 0.28));
    const laserBarGeo = track(new THREE.BoxGeometry(2.15, 0.22, 0.18));
    const laserDarkMat = track(
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.35 })
    );
    const laserRedMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xe11d48,
        emissiveIntensity: 1.85,
        roughness: 0.2,
      })
    );

    const pillarCoreGeo = track(new THREE.BoxGeometry(1.42, 4.3, 0.92));
    const pillarBandGeo = track(new THREE.BoxGeometry(1.58, 0.28, 1.04));
    const pillarBodyMat = track(
      new THREE.MeshStandardMaterial({ color: 0x26122c, metalness: 0.55, roughness: 0.4 })
    );

    const plasmaGateBarGeo = track(new THREE.BoxGeometry(2.25, 2.35, 0.32));
    const plasmaGateFrameGeo = track(new THREE.BoxGeometry(2.55, 0.26, 0.5));
    const plasmaMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xec4899,
        emissiveIntensity: 1.9,
        transparent: true,
        opacity: 0.82,
        roughness: 0.15,
      })
    );

    function createObstacleMesh(kind: ObstacleKind): THREE.Group {
      const g = new THREE.Group();
      if (kind === 'lowBarrier') {
        const lPost = new THREE.Mesh(laserPostGeo, laserDarkMat);
        lPost.position.set(-1.02, 0.66, 0);
        lPost.castShadow = true;
        const rPost = new THREE.Mesh(laserPostGeo, laserDarkMat);
        rPost.position.set(1.02, 0.66, 0);
        rPost.castShadow = true;
        const barTop = new THREE.Mesh(laserBarGeo, laserRedMat);
        barTop.position.set(0, 1.0, 0);
        const barMid = new THREE.Mesh(laserBarGeo, laserRedMat);
        barMid.position.set(0, 0.52, 0);
        g.add(lPost, rPost, barTop, barMid);
      } else if (kind === 'tallPillar') {
        const core = new THREE.Mesh(pillarCoreGeo, pillarBodyMat);
        core.position.set(0, 2.15, 0);
        core.castShadow = true;
        g.add(core);
        for (const by of [0.7, 1.8, 2.9, 3.9]) {
          const band = new THREE.Mesh(pillarBandGeo, laserRedMat);
          band.position.set(0, by, 0);
          g.add(band);
        }
      } else {
        // Moving Plasma Gate
        const core = new THREE.Mesh(plasmaGateBarGeo, plasmaMat);
        core.position.set(0, 1.28, 0);
        const topF = new THREE.Mesh(plasmaGateFrameGeo, laserDarkMat);
        topF.position.set(0, 2.52, 0);
        const botF = new THREE.Mesh(plasmaGateFrameGeo, laserDarkMat);
        botF.position.set(0, 0.13, 0);
        g.add(core, topF, botF);
      }
      return g;
    }

    function createCollectibleMesh(kind: CollectibleKind): THREE.Group {
      const g = new THREE.Group();
      if (kind === 'starRing') {
        const ring = new THREE.Mesh(starRingGeo, starRingMat);
        ring.castShadow = true;
        g.add(ring);
      } else if (kind === 'honeyCube') {
        const cube = new THREE.Mesh(honeyCubeGeo, honeyCubeMat);
        cube.rotation.set(Math.PI / 4, Math.PI / 4, 0);
        cube.castShadow = true;
        const halo = new THREE.Mesh(honeyHaloGeo, honeyHaloMat);
        halo.rotation.x = Math.PI / 2;
        g.add(cube, halo);
      } else {
        const orb = new THREE.Mesh(shieldOrbGeo, shieldOrbMat);
        const ring = new THREE.Mesh(shieldRingGeo, shieldRingMat);
        ring.rotation.x = Math.PI / 3;
        g.add(orb, ring);
      }
      return g;
    }

    // -----------------------------------------------------------------------
    // Mutable Simulation State (runs strictly at 60fps inside RAF without React thrashing)
    // -----------------------------------------------------------------------
    let nextEntityId = 1;
    const obstacles: ActiveObstacle[] = [];
    const collectibles: ActiveCollectible[] = [];

    const bestInitial = loadBestRecord();
    const sim = {
      phase: 'ready' as GamePhase,
      laneIndex: 1, // 0, 1, 2
      playerX: 0,
      playerY: 0,
      vy: 0,
      jumpsUsed: 0,
      flipTimer: 0, // >0 while doing double-jump 360° flip
      distance: 0,
      score: 0,
      combo: 0,
      maxCombo: 0,
      comboDecayTimer: 0,
      hearts: MAX_HEARTS,
      hasShield: false,
      invulnTimer: 0,
      shakeTimer: 0,
      boostCharge: 0,
      boostActive: false,
      boostTimer: 0,
      zoneIndex: 0,
      honeyCrystals: 0,
      spawnCooldown: 8,
      rowCount: 0,
      elapsed: 0,
      bestDistance: bestInitial.bestDistance,
      bestScore: bestInitial.bestScore,
      isNewBest: false,
      coinsEarnedRun: 0,
      coinSaveFailed: false,
      bestSaveFailed: false,
      walletCoins: getTownHoneyCoins(),
      runDeposited: false,
      zoneToast: null as string | null,
      zoneToastTimer: 0,
      eventToast: null as string | null,
      eventToastTimer: 0,
      lastHudSync: 0,
      endedAtPerfMs: 0,
    };

    const targetSky = new THREE.Color(ZONES[0].skyHex);
    const targetFog = new THREE.Color(ZONES[0].fogHex);
    const targetSun = new THREE.Color(ZONES[0].sunHex);
    const targetHemiSky = new THREE.Color(ZONES[0].hemiSkyHex);
    const targetHemiGround = new THREE.Color(ZONES[0].hemiGroundHex);
    const targetTrackNeon = new THREE.Color(ZONES[0].trackNeonHex);
    const targetDeck = new THREE.Color(ZONES[0].deckHex);
    const targetAccent = new THREE.Color(ZONES[0].accentHex);
    const targetBoardGlow = new THREE.Color(ZONES[0].trackNeonHex);

    // Sync initial Ready HUD cleanly whenever modal opens
    syncHudNow();

    function syncHudNow() {
      setHud({
        phase: sim.phase,
        distance: Math.floor(sim.distance),
        score: Math.floor(sim.score),
        combo: sim.combo,
        maxCombo: sim.maxCombo,
        hearts: sim.hearts,
        hasShield: sim.hasShield,
        boostCharge: Math.round(sim.boostCharge),
        boostActive: sim.boostActive,
        zoneIndex: sim.zoneIndex,
        honeyCrystals: sim.honeyCrystals,
        bestDistance: sim.bestDistance,
        bestScore: sim.bestScore,
        isNewBest: sim.isNewBest,
        coinsEarnedRun: sim.coinsEarnedRun,
        coinSaveFailed: sim.coinSaveFailed,
        bestSaveFailed: sim.bestSaveFailed,
        walletCoins: sim.walletCoins,
        zoneToast: sim.zoneToast,
        eventToast: sim.eventToast,
      });
    }

    function showEventToast(text: string, duration = 1.45) {
      sim.eventToast = text;
      sim.eventToastTimer = duration;
    }

    function clearWorldEntities() {
      for (const o of obstacles) scene.remove(o.mesh);
      obstacles.length = 0;
      for (const c of collectibles) scene.remove(c.mesh);
      collectibles.length = 0;
    }

    function spawnObstacle(kind: ObstacleKind, lane: number, z: number, oscPhase = 0) {
      const mesh = createObstacleMesh(kind);
      const x = LANES[lane];
      mesh.position.set(x, 0, z);
      scene.add(mesh);
      obstacles.push({
        id: nextEntityId++,
        kind,
        mesh,
        lane,
        x,
        z,
        hit: false,
        oscPhase,
        oscFreq: 1.9 + Math.random() * 0.9,
        oscAmp: 2.95,
      });
    }

    function spawnCollectible(kind: CollectibleKind, lane: number, y: number, z: number) {
      const mesh = createCollectibleMesh(kind);
      const x = LANES[lane];
      mesh.position.set(x, y, z);
      scene.add(mesh);
      collectibles.push({
        id: nextEntityId++,
        kind,
        mesh,
        x,
        y,
        baseY: y,
        z,
        collected: false,
        bobPhase: Math.random() * Math.PI * 2,
      });
    }

    function spawnPatternRow(zStart: number) {
      sim.rowCount += 1;
      const zIdx = sim.zoneIndex;
      const r = Math.random();

      // Periodic shield orb helper in Zone 2+ (or low hearts)
      const wantsShield =
        !sim.hasShield &&
        sim.rowCount > 4 &&
        ((sim.hearts < MAX_HEARTS && Math.random() < 0.16) ||
          (zIdx >= 2 && Math.random() < 0.085));

      const openLane = Math.floor(Math.random() * 3);
      const otherLanes = [0, 1, 2].filter((l) => l !== openLane);

      if (zIdx === 0) {
        // Zone 1: Gentle warm-up — mostly Star Rings + single low barriers & occasional honey crystal
        if (r < 0.35) {
          // Pure welcoming ring trail
          for (let k = 0; k < 4; k++) {
            spawnCollectible('starRing', openLane, 1.15, zStart - k * 3.2);
          }
          if (Math.random() < 0.35) {
            spawnCollectible('honeyCube', openLane, 1.35, zStart - 13.2);
          }
        } else if (r < 0.78) {
          // 1 low barrier + overhead jump ring arc!
          const barrierLane = otherLanes[0];
          spawnObstacle('lowBarrier', barrierLane, zStart);
          spawnCollectible('starRing', barrierLane, 2.55, zStart);
          spawnCollectible('starRing', openLane, 1.15, zStart - 3.0);
          spawnCollectible('starRing', openLane, 1.15, zStart - 6.0);
        } else {
          // 1 tall pillar + rings on safe lane
          spawnObstacle('tallPillar', otherLanes[0], zStart);
          for (let k = 0; k < 3; k++) {
            spawnCollectible('starRing', openLane, 1.15, zStart - k * 3.0);
          }
        }
      } else if (zIdx === 1) {
        // Zone 2: Sakura Floating Islands — double-lane barriers + honey crystals
        if (r < 0.35) {
          // Double low barriers + open lane with honey crystal
          spawnObstacle('lowBarrier', otherLanes[0], zStart);
          spawnObstacle('lowBarrier', otherLanes[1], zStart);
          spawnCollectible('honeyCube', openLane, 1.3, zStart);
          spawnCollectible('starRing', otherLanes[0], 2.6, zStart);
        } else if (r < 0.72) {
          // Tall pillar + low barrier combo (always >=1 open lane + 1 jumpable lane)
          spawnObstacle('tallPillar', otherLanes[0], zStart);
          spawnObstacle('lowBarrier', otherLanes[1], zStart);
          spawnCollectible('starRing', openLane, 1.15, zStart);
          spawnCollectible('starRing', openLane, 1.15, zStart - 3.4);
          spawnCollectible('honeyCube', otherLanes[1], 2.75, zStart);
        } else {
          // Elevated double-jump bonus line
          spawnObstacle('lowBarrier', openLane, zStart);
          spawnCollectible('starRing', openLane, 2.5, zStart);
          spawnCollectible('honeyCube', openLane, 3.3, zStart - 3.6);
          spawnCollectible('starRing', openLane, 2.2, zStart - 7.0);
        }
      } else if (zIdx === 2) {
        // Zone 3: Amethyst Star Rings — jump hurdles + rhythmic slalom + shields
        if (r < 0.36) {
          // Triple low hurdle wall! Jump over ANY lane for a dramatic sky-leap!
          for (const l of [0, 1, 2]) {
            spawnObstacle('lowBarrier', l, zStart);
          }
          spawnCollectible('starRing', openLane, 2.65, zStart);
          spawnCollectible('honeyCube', openLane, 3.1, zStart - 3.2);
        } else if (r < 0.72) {
          // Double tall pillars leaving 1 thrilling corridor
          spawnObstacle('tallPillar', otherLanes[0], zStart);
          spawnObstacle('tallPillar', otherLanes[1], zStart);
          for (let k = 0; k < 3; k++) {
            spawnCollectible('starRing', openLane, 1.15, zStart - k * 2.8);
          }
        } else {
          // Staggered pillar + low barrier weave
          spawnObstacle('tallPillar', otherLanes[0], zStart);
          spawnObstacle('lowBarrier', openLane, zStart - 5.5);
          spawnCollectible('starRing', openLane, 1.15, zStart);
          spawnCollectible('starRing', openLane, 2.65, zStart - 5.5);
        }
      } else {
        // Zone 4 & 5: Cyber Neon Rail & Aurora Deep Space — oscillating plasma gates + intense gauntlets!
        if (r < 0.36) {
          // Moving side-to-side plasma gate!
          spawnObstacle('plasmaGate', 1, zStart, Math.random() * Math.PI * 2);
          spawnCollectible('starRing', openLane, 1.2, zStart - 5.0);
          spawnCollectible('honeyCube', openLane, 1.35, zStart - 8.2);
        } else if (r < 0.68) {
          // Double tall pillars + quick follow-up low barrier
          spawnObstacle('tallPillar', otherLanes[0], zStart);
          spawnObstacle('tallPillar', otherLanes[1], zStart);
          spawnCollectible('starRing', openLane, 1.2, zStart);
          spawnObstacle('lowBarrier', openLane, zStart - 6.8);
          spawnCollectible('honeyCube', openLane, 2.8, zStart - 6.8);
        } else if (r < 0.86) {
          // Triple hurdle + double-jump honey crown
          for (const l of [0, 1, 2]) {
            spawnObstacle('lowBarrier', l, zStart);
          }
          spawnCollectible('starRing', otherLanes[0], 2.65, zStart);
          spawnCollectible('honeyCube', openLane, 3.4, zStart - 2.6);
        } else {
          // Twin staggered oscillating gates in Zone 5, or gate + pillar in Zone 4
          spawnObstacle('plasmaGate', 1, zStart, 0);
          if (zIdx >= 4) {
            spawnObstacle('lowBarrier', otherLanes[0], zStart - 7.5);
            spawnCollectible('honeyCube', openLane, 1.35, zStart - 7.5);
          } else {
            spawnCollectible('starRing', 0, 1.2, zStart - 5.2);
            spawnCollectible('starRing', 2, 1.2, zStart - 5.2);
          }
        }
      }

      if (wantsShield) {
        spawnCollectible('shieldOrb', openLane, 1.35, zStart - 6.4);
      }
    }

    function triggerGameOver() {
      if (sim.phase === 'gameover') return;
      sim.phase = 'gameover';
      sim.endedAtPerfMs = performance.now();
      sim.boostActive = false;
      sim.boostTimer = 0;

      const finalDist = Math.floor(sim.distance);
      const finalScore = Math.floor(sim.score);
      const freshBest = loadBestRecord();
      const mergedBest: BestRecord = {
        bestDistance: Math.max(freshBest.bestDistance, finalDist),
        bestScore: Math.max(freshBest.bestScore, finalScore),
      };
      const beatFresh =
        (finalDist > 0 && finalDist > freshBest.bestDistance) ||
        (finalScore > 0 && finalScore > freshBest.bestScore);
      if (beatFresh) {
        const saved = saveBestRecord(mergedBest);
        if (saved) {
          sim.bestDistance = mergedBest.bestDistance;
          sim.bestScore = mergedBest.bestScore;
          sim.isNewBest = true;
          sim.bestSaveFailed = false;
        } else {
          sim.bestDistance = freshBest.bestDistance;
          sim.bestScore = freshBest.bestScore;
          sim.isNewBest = false;
          sim.bestSaveFailed = true;
        }
      } else {
        sim.bestDistance = freshBest.bestDistance;
        sim.bestScore = freshBest.bestScore;
        sim.isNewBest = false;
        sim.bestSaveFailed = false;
      }

      if (!sim.runDeposited) {
        const hasGenuineProgress =
          !(finalDist < 60 && sim.honeyCrystals === 0 && finalScore < 200);
        const distCoins = Math.floor(finalDist / 35);
        const crystalCoins = sim.honeyCrystals * 2;
        const scoreCoins = Math.floor(finalScore / 450);
        const totalCoins = hasGenuineProgress
          ? Math.min(120, Math.max(3, distCoins + crystalCoins + scoreCoins))
          : 0;
        if (totalCoins > 0) {
          const credit = tryAddTownHoneyCoins(totalCoins);
          sim.runDeposited = credit.ok;
          sim.coinSaveFailed = !credit.ok;
          sim.coinsEarnedRun = credit.ok ? credit.appliedDelta : 0;
          sim.walletCoins = credit.coins;
        } else {
          sim.runDeposited = true;
          sim.coinSaveFailed = false;
          sim.coinsEarnedRun = 0;
          sim.walletCoins = getTownHoneyCoins();
        }
      }

      playSfx(() => soundEngine.playHurt());
      syncHudNow();
    }

    // Loop lifecycle controls (hoisted so run start / pause / resume can wake/freeze rAF cleanly)
    let rafId = 0;
    let lastTime = performance.now();
    let destroyed = false;
    let contextLost = false;
    let pausedByVisibility = typeof document !== 'undefined' ? document.hidden : false;
    let renderedPausedFrame = false;
    let startAnimationLoop = () => {};

    function resetAndStartRun() {
      if (contextLostRef.current) return;
      clearWorldEntities();
      sim.phase = 'playing';
      renderedPausedFrame = false;
      sim.laneIndex = 1;
      sim.playerX = 0;
      sim.playerY = 0;
      sim.vy = 0;
      sim.jumpsUsed = 0;
      sim.flipTimer = 0;
      sim.distance = 0;
      sim.score = 0;
      sim.combo = 0;
      sim.maxCombo = 0;
      sim.comboDecayTimer = 0;
      sim.hearts = MAX_HEARTS;
      sim.hasShield = false;
      sim.invulnTimer = 0;
      sim.shakeTimer = 0;
      sim.boostCharge = 20; // friendly starter boost charge!
      sim.boostActive = false;
      sim.boostTimer = 0;
      sim.zoneIndex = 0;
      sim.honeyCrystals = 0;
      sim.spawnCooldown = 4;
      sim.rowCount = 0;
      const freshBest = loadBestRecord();
      sim.bestDistance = freshBest.bestDistance;
      sim.bestScore = freshBest.bestScore;
      sim.isNewBest = false;
      sim.coinsEarnedRun = 0;
      sim.coinSaveFailed = false;
      sim.bestSaveFailed = false;
      sim.runDeposited = false;
      sim.walletCoins = getTownHoneyCoins();
      sim.zoneToast = `Zone 1 · ${ZONES[0].name}`;
      sim.zoneToastTimer = 2.0;
      sim.eventToast = null;
      sim.eventToastTimer = 0;
      sim.endedAtPerfMs = 0;

      // Pre-populate first few inviting rows ahead on track
      for (let z = -34; z >= -114; z -= 20) {
        spawnPatternRow(z);
      }

      playSfx(() => soundEngine.playDoorOpen());
      syncHudNow();
      startAnimationLoop();
    }

    function handleMoveLane(delta: -1 | 1) {
      if (sim.phase !== 'playing') return;
      const next = Math.max(0, Math.min(2, sim.laneIndex + delta));
      if (next !== sim.laneIndex) {
        sim.laneIndex = next;
        playSfx(() => soundEngine.playSlash());
      }
    }

    function handleJump() {
      if (sim.phase === 'ready') {
        resetAndStartRun();
        return;
      }
      if (sim.phase !== 'playing') return;
      if (sim.jumpsUsed === 0) {
        sim.vy = JUMP_VELOCITY;
        sim.jumpsUsed = 1;
        playSfx(() => soundEngine.playJump());
        emitBurst(sim.playerX, sim.playerY + 0.2, 0.3, 12, 0.35, 0.85, 1.0);
      } else if (sim.jumpsUsed === 1) {
        sim.vy = DOUBLE_JUMP_VELOCITY;
        sim.jumpsUsed = 2;
        sim.flipTimer = 0.48;
        playSfx(() => soundEngine.playDash());
        emitBurst(sim.playerX, sim.playerY + 0.3, 0.2, 18, 0.98, 0.85, 0.25);
        showEventToast('二段空翻！', 0.9);
      }
    }

    function handleFastFall() {
      if (sim.phase !== 'playing') return;
      if (sim.playerY > 0.05) {
        sim.vy = Math.min(sim.vy, -24);
        sim.flipTimer = 0;
        playSfx(() => soundEngine.playSlash());
      }
    }

    function handleTriggerBoost() {
      if (sim.phase !== 'playing') return;
      if (sim.boostActive) return;
      if (sim.boostCharge < 100) return;
      sim.boostActive = true;
      sim.boostTimer = BOOST_DURATION;
      sim.boostCharge = 100;
      sim.shakeTimer = 0.22;
      playSfx(() => soundEngine.playSecretUnlock());
      emitBurst(sim.playerX, sim.playerY + 0.7, 0.4, 28, 1.0, 0.85, 0.2);
      showEventToast('涡轮星穹冲刺 · 无敌撞击！', 1.8);
      syncHudNow();
    }

    function handleTogglePause() {
      if (contextLostRef.current) return;
      if (sim.phase === 'playing') {
        sim.phase = 'paused';
        renderedPausedFrame = false;
        playSfx(() => soundEngine.playClick());
        syncHudNow();
      } else if (sim.phase === 'paused') {
        sim.phase = 'playing';
        renderedPausedFrame = false;
        playSfx(() => soundEngine.playClick());
        syncHudNow();
        startAnimationLoop();
      }
    }

    function handlePauseIfPlaying() {
      if (sim.phase === 'playing') {
        sim.phase = 'paused';
        renderedPausedFrame = false;
        syncHudNow();
      }
    }

    controlsRef.current = {
      moveLane: handleMoveLane,
      jump: handleJump,
      triggerBoost: handleTriggerBoost,
      startRun: resetAndStartRun,
      togglePause: handleTogglePause,
      pauseIfPlaying: handlePauseIfPlaying,
    };

    // Keyboard Controls
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.altKey || e.ctrlKey || e.metaKey) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'Escape') {
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
          e.preventDefault();
          e.stopPropagation();
          modalRef.current.removeAttribute('data-px-fullscreen');
          const fsBtn = modalRef.current.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          fsBtn?.setAttribute('aria-pressed', 'false');
          playSfx(() => soundEngine.playClick());
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        if (sim.phase === 'playing') {
          handleTogglePause();
        } else {
          onCloseRef.current();
        }
        return;
      }

      if ((e.code === 'KeyP' || e.key === 'p' || e.key === 'P') && !e.repeat) {
        if (sim.phase === 'playing' || sim.phase === 'paused') {
          e.preventDefault();
          handleTogglePause();
        }
        return;
      }

      const gameoverGraceReady =
        sim.phase !== 'gameover' || performance.now() - sim.endedAtPerfMs >= 650;

      if ((e.code === 'KeyR' || e.key === 'r' || e.key === 'R') && !e.repeat) {
        if (sim.phase === 'paused' || (sim.phase === 'gameover' && gameoverGraceReady)) {
          e.preventDefault();
          resetAndStartRun();
        } else if (sim.phase === 'gameover') {
          e.preventDefault();
        }
        return;
      }

      if ((e.code === 'Space' || e.key === ' ') && sim.phase === 'playing') {
        e.preventDefault();
        if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
          document.activeElement.blur();
        }
        if (!e.repeat) {
          handleJump();
        }
        return;
      }

      if ((e.code === 'Enter' || e.key === 'Enter') && sim.phase === 'playing') {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur?.();
        return;
      }

      const isInteractiveControl = Boolean(
        target?.closest?.('button, a[href], summary, [role="button"], [role="tab"]')
      );

      if (e.key === 'Enter' && (sim.phase === 'ready' || sim.phase === 'gameover')) {
        if (isInteractiveControl) return;
        e.preventDefault();
        if (!e.repeat && gameoverGraceReady) {
          resetAndStartRun();
        }
        return;
      }

      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        e.preventDefault();
        if (!e.repeat) handleMoveLane(-1);
        return;
      }
      if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        e.preventDefault();
        if (!e.repeat) handleMoveLane(1);
        return;
      }
      if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') {
        e.preventDefault();
        if (!e.repeat) handleFastFall();
        return;
      }
      if (e.code === 'Space' || e.key === ' ') {
        if (isInteractiveControl) return;
        e.preventDefault();
        if (!e.repeat) {
          if (sim.phase === 'gameover') {
            if (gameoverGraceReady) resetAndStartRun();
          } else {
            handleJump();
          }
        }
        return;
      }
      if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!e.repeat && sim.phase === 'playing') {
          handleJump();
        }
        return;
      }
      if (e.key === 'Shift') {
        e.preventDefault();
        if (!e.repeat) handleTriggerBoost();
      }
    };

    window.addEventListener('keydown', onKeyDown);

    // -----------------------------------------------------------------------
    // 60 FPS Animation Loop + Responsive Sizing + WebGL Context Loss Recovery
    // -----------------------------------------------------------------------
    const stopAnimationLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    let lastW = 0;
    let lastH = 0;
    let lastDpr = 0;
    const syncViewportSize = (rawW: number, rawH: number) => {
      if (
        destroyed ||
        contextLost ||
        !Number.isFinite(rawW) ||
        !Number.isFinite(rawH) ||
        rawW <= 0 ||
        rawH <= 0
      ) {
        return;
      }
      const w = Math.max(Math.floor(rawW), 240);
      const h = Math.max(Math.floor(rawH), 180);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (w === lastW && h === lastH && dpr === lastDpr) {
        return;
      }
      lastW = w;
      lastH = h;
      lastDpr = dpr;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      if (!pausedByVisibility && !occludedRef.current) {
        renderer.render(scene, camera);
        if (sim.phase === 'paused') {
          renderedPausedFrame = true;
        }
      } else if (sim.phase === 'paused') {
        renderedPausedFrame = false;
      }
    };

    const syncFromContainer = () => {
      const rect = container.getBoundingClientRect();
      syncViewportSize(rect.width || container.clientWidth, rect.height || container.clientHeight);
    };

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const cr = entry.contentRect;
        syncViewportSize(cr.width, cr.height);
      }
    });
    resizeObserver.observe(container);

    let fsResizeRaf1 = 0;
    let fsResizeRaf2 = 0;
    const scheduleFullscreenDprSync = () => {
      if (fsResizeRaf1) window.cancelAnimationFrame(fsResizeRaf1);
      if (fsResizeRaf2) window.cancelAnimationFrame(fsResizeRaf2);
      fsResizeRaf1 = window.requestAnimationFrame(() => {
        syncFromContainer();
        fsResizeRaf2 = window.requestAnimationFrame(() => {
          syncFromContainer();
        });
      });
    };

    const modalEl = modalRef.current;
    const fsObserver = modalEl
      ? new MutationObserver(() => {
          scheduleFullscreenDprSync();
        })
      : null;
    if (fsObserver && modalEl) {
      fsObserver.observe(modalEl, { attributes: true, attributeFilter: ['data-px-fullscreen'] });
    }

    window.addEventListener('resize', syncFromContainer);
    document.addEventListener('fullscreenchange', scheduleFullscreenDprSync);

    let thrusterAccum = 0;

    const animate = (now: number) => {
      if (destroyed || contextLost || pausedByVisibility || occludedRef.current) {
        rafId = 0;
        return;
      }

      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      // Cleanly freeze Three.js run simulation, obstacles, timers & particles while paused;
      // render at most one paused frame and stop spinning rAF until resumed or resized
      if (sim.phase === 'paused') {
        if (!renderedPausedFrame) {
          renderedPausedFrame = true;
          renderer.render(scene, camera);
        }
        rafId = 0;
        return;
      }

      renderedPausedFrame = false;
      rafId = window.requestAnimationFrame(animate);

      sim.elapsed += dt;

      const isPlaying = sim.phase === 'playing';
      const isReady = sim.phase === 'ready';

      // Determine active zone & speed
      const nextZoneIdx = getZoneIndexForDistance(sim.distance);
      if (isPlaying && nextZoneIdx !== sim.zoneIndex) {
        sim.zoneIndex = nextZoneIdx;
        const zCfg = ZONES[sim.zoneIndex];
        sim.zoneToast = `进入 Zone ${zCfg.id} · ${zCfg.name}`;
        sim.zoneToastTimer = 2.6;
        playSfx(() => soundEngine.playSecretUnlock());
        syncHudNow();
      }

      const zone = ZONES[sim.zoneIndex];
      const baseSpeed = isPlaying
        ? getSpeedForDistance(sim.distance, sim.zoneIndex)
        : isReady
          ? 12
          : 0;
      const forwardSpeed = sim.boostActive && isPlaying ? baseSpeed * 1.55 : baseSpeed;

      // Smoothly lerp atmosphere colors across the 5 cosmic biomes!
      targetSky.setHex(zone.skyHex);
      targetFog.setHex(zone.fogHex);
      targetSun.setHex(zone.sunHex);
      targetHemiSky.setHex(zone.hemiSkyHex);
      targetHemiGround.setHex(zone.hemiGroundHex);
      targetTrackNeon.setHex(zone.trackNeonHex);
      targetDeck.setHex(zone.deckHex);
      targetAccent.setHex(zone.accentHex);

      const lerpFactor = 1 - Math.exp(-1.9 * dt);
      bgColor.lerp(targetSky, lerpFactor);
      fog.color.lerp(targetFog, lerpFactor);
      fog.density += (zone.fogDensity - fog.density) * lerpFactor;
      sunLight.color.lerp(targetSun, lerpFactor);
      hemiLight.color.lerp(targetHemiSky, lerpFactor);
      hemiLight.groundColor.lerp(targetHemiGround, lerpFactor);
      neonRailMat.color.lerp(targetTrackNeon, lerpFactor);
      neonRailMat.emissive.lerp(targetTrackNeon, lerpFactor);
      deckMat.color.lerp(targetDeck, lerpFactor);
      laneLineMat.color.lerp(targetAccent, lerpFactor);
      laneLineMat.emissive.lerp(targetAccent, lerpFactor);

      // Rotate distant celestial planet & rings
      planetMesh.rotation.y += dt * 0.08;
      ringOuter.rotation.z += dt * 0.14;
      ringInner.rotation.z -= dt * 0.22;

      // Scroll 500-star parallax field
      const starAttr = starGeo.getAttribute('position') as THREE.BufferAttribute;
      const starSpeed = isPlaying ? forwardSpeed * (sim.boostActive ? 1.5 : 0.72) : isReady ? 6 : 0.8;
      for (let i = 0; i < STAR_COUNT; i++) {
        let sz = starAttr.getZ(i) + starSpeed * dt;
        if (sz > 18) {
          sz = -175 - Math.random() * 20;
          starAttr.setX(i, (Math.random() - 0.5) * 140);
          starAttr.setY(i, Math.random() * 68 - 10);
        }
        starAttr.setZ(i, sz);
      }
      starAttr.needsUpdate = true;

      // Scroll endless track slabs seamlessly
      if (forwardSpeed > 0) {
        const dz = forwardSpeed * dt;
        for (const slab of trackSlabs) {
          slab.position.z += dz;
          if (slab.position.z > 18) {
            slab.position.z -= SLAB_COUNT * SLAB_LENGTH;
          }
        }

        // Scroll distant voxel sky-islands
        for (const island of floatingIslands) {
          island.group.position.z += dz * 0.62;
          island.group.position.y = island.baseY + Math.sin(sim.elapsed * 1.3 + island.bobPhase) * 0.55;
          island.crystalMat.color.lerp(targetAccent, lerpFactor);
          island.crystalMat.emissive.lerp(targetAccent, lerpFactor);
          if (island.group.position.z > 22) {
            island.group.position.z -= ISLAND_COUNT * 11.5;
            island.group.position.x = island.side * (11.5 + Math.random() * 16);
          }
        }
      }

      // Update Pilot Movement, Physics, Tilt & Animations
      if (isPlaying) {
        const moveDist = forwardSpeed * dt;
        sim.distance += moveDist * 0.82; // crisp readable meter pacing
        const mult = getMultiplierForDistance(sim.distance, sim.zoneIndex);
        sim.score += moveDist * 1.45 * mult;

        // Timers
        if (sim.invulnTimer > 0) sim.invulnTimer = Math.max(0, sim.invulnTimer - dt);
        if (sim.shakeTimer > 0) sim.shakeTimer = Math.max(0, sim.shakeTimer - dt);
        if (sim.zoneToastTimer > 0) {
          sim.zoneToastTimer -= dt;
          if (sim.zoneToastTimer <= 0) sim.zoneToast = null;
        }
        if (sim.eventToastTimer > 0) {
          sim.eventToastTimer -= dt;
          if (sim.eventToastTimer <= 0) sim.eventToast = null;
        }

        if (sim.combo > 0) {
          sim.comboDecayTimer -= dt;
          if (sim.comboDecayTimer <= 0) {
            sim.combo = 0;
          }
        }

        if (sim.boostActive) {
          sim.boostTimer -= dt;
          sim.boostCharge = Math.max(0, (sim.boostTimer / BOOST_DURATION) * 100);
          if (sim.boostTimer <= 0) {
            sim.boostActive = false;
            sim.boostTimer = 0;
            sim.boostCharge = 0;
          }
        } else {
          // Slow passive recharge + collectibles fill it fast!
          sim.boostCharge = Math.min(100, sim.boostCharge + dt * 3.2);
        }

        // Smooth lane interpolation
        const targetX = LANES[sim.laneIndex];
        const dx = targetX - sim.playerX;
        sim.playerX += dx * (1 - Math.exp(-15.5 * dt));

        // Banking roll based on lateral velocity
        const targetRoll = THREE.MathUtils.clamp(-dx * 0.24, -0.45, 0.45);
        pilot.tiltGroup.rotation.z += (targetRoll - pilot.tiltGroup.rotation.z) * (1 - Math.exp(-14 * dt));

        // Jump & Double-Jump physics
        if (sim.playerY > 0 || sim.vy !== 0) {
          sim.vy += GRAVITY * dt;
          sim.playerY += sim.vy * dt;
          if (sim.playerY <= 0) {
            sim.playerY = 0;
            sim.vy = 0;
            sim.jumpsUsed = 0;
            sim.flipTimer = 0;
          }
        }

        // Pitch upward on jump, or spin 360° during double-jump flip!
        if (sim.flipTimer > 0) {
          sim.flipTimer = Math.max(0, sim.flipTimer - dt);
          const progress = 1 - sim.flipTimer / 0.48;
          pilot.tiltGroup.rotation.x = progress * Math.PI * 2;
        } else {
          const targetPitch = sim.playerY > 0.05 ? THREE.MathUtils.clamp(sim.vy * 0.032, -0.25, 0.38) : 0;
          pilot.tiltGroup.rotation.x += (targetPitch - pilot.tiltGroup.rotation.x) * (1 - Math.exp(-12 * dt));
        }

        // Spawn pattern rows dynamically based on distance travelled
        sim.spawnCooldown -= moveDist;
        if (sim.spawnCooldown <= 0) {
          spawnPatternRow(-122);
          sim.spawnCooldown = zone.spawnInterval * (0.9 + Math.random() * 0.22);
        }

        // Update Obstacles & Check Swept-Z Collisions (prevents Zone 5 high-speed Z-tunneling!)
        for (let i = obstacles.length - 1; i >= 0; i--) {
          const ob = obstacles[i];
          const prevZ = ob.z;
          ob.z += moveDist;

          if (ob.kind === 'plasmaGate') {
            ob.x = Math.sin(sim.elapsed * ob.oscFreq + ob.oscPhase) * ob.oscAmp;
          }
          ob.mesh.position.set(ob.x, 0, ob.z);

          if (!ob.hit && prevZ <= 0.92 && ob.z >= -0.92) {
            const dxHit = Math.abs(sim.playerX - ob.x);
            let collided = false;

            if (ob.kind === 'lowBarrier') {
              collided = dxHit < 1.02 && sim.playerY < 1.04;
            } else if (ob.kind === 'tallPillar') {
              collided = dxHit < 0.9 && sim.playerY < 4.1;
            } else {
              // Plasma gate
              collided = dxHit < 1.18 && sim.playerY < 2.38;
            }

            if (collided) {
              ob.hit = true;
              if (sim.boostActive) {
                // Smash through obstacle during Turbo Boost!
                scene.remove(ob.mesh);
                obstacles.splice(i, 1);
                sim.score += 100 * mult;
                sim.shakeTimer = 0.14;
                emitBurst(ob.x, 1.2, ob.z, 22, 1.0, 0.45, 0.25);
                playSfx(() => soundEngine.playHit());
                showEventToast(`粉碎障碍 +${Math.round(100 * mult)}！`, 1.0);
                continue;
              } else if (sim.invulnTimer <= 0) {
                if (sim.hasShield) {
                  sim.hasShield = false;
                  sim.invulnTimer = 1.25;
                  sim.shakeTimer = 0.22;
                  scene.remove(ob.mesh);
                  obstacles.splice(i, 1);
                  emitBurst(sim.playerX, sim.playerY + 1.0, 0, 26, 0.22, 0.85, 1.0);
                  playSfx(() => soundEngine.playHeal());
                  showEventToast('护盾抵挡了撞击！', 1.4);
                  syncHudNow();
                  continue;
                } else {
                  sim.hearts -= 1;
                  sim.combo = 0;
                  sim.invulnTimer = INVULN_DURATION;
                  sim.shakeTimer = 0.34;
                  emitBurst(sim.playerX, sim.playerY + 0.9, 0, 24, 0.98, 0.25, 0.35);
                  playSfx(() => soundEngine.playHurt());
                  showEventToast('碰撞受损！注意闪避', 1.3);
                  if (sim.hearts <= 0) {
                    triggerGameOver();
                    break;
                  } else {
                    syncHudNow();
                  }
                }
              }
            }
          }

          if (ob.z > 16) {
            scene.remove(ob.mesh);
            obstacles.splice(i, 1);
          }
        }

        // Update Collectibles & Swept-Z Pickup Detection
        if (sim.phase === 'playing') {
          for (let i = collectibles.length - 1; i >= 0; i--) {
            const col = collectibles[i];
            const prevZ = col.z;
            col.z += moveDist;

            // Turbo boost magnetic pull!
            if (sim.boostActive && col.z > -12 && col.z < 2.2) {
              const magLerp = 1 - Math.exp(-11 * dt);
              col.x += (sim.playerX - col.x) * magLerp;
              col.baseY += (sim.playerY + 1.0 - col.baseY) * magLerp;
              col.y = col.baseY;
            } else {
              col.y = col.baseY + Math.sin(sim.elapsed * 4.2 + col.bobPhase) * 0.22;
            }

            col.mesh.position.set(col.x, col.y, col.z);
            col.mesh.rotation.y += dt * (col.kind === 'starRing' ? 3.2 : 2.6);
            if (col.kind === 'honeyCube') {
              col.mesh.rotation.x += dt * 1.4;
            }

            if (!col.collected) {
              const distX = Math.abs(sim.playerX - col.x);
              const distY = Math.abs(sim.playerY + 0.9 - col.y);
              if (distX < 1.32 && distY < 1.45 && prevZ <= 1.4 && col.z >= -1.4) {
                col.collected = true;
                scene.remove(col.mesh);
                collectibles.splice(i, 1);

                sim.combo += 1;
                sim.maxCombo = Math.max(sim.maxCombo, sim.combo);
                sim.comboDecayTimer = 5.5;

                const comboBonus = Math.min(2.5, 1 + sim.combo * 0.08);
                if (col.kind === 'starRing') {
                  const pts = Math.round(50 * mult * comboBonus);
                  sim.score += pts;
                  if (!sim.boostActive) {
                    sim.boostCharge = Math.min(100, sim.boostCharge + 7.5);
                  }
                  emitBurst(col.x, col.y, col.z, 14, 1.0, 0.85, 0.25);
                  playSfx(() => soundEngine.playClick());
                } else if (col.kind === 'honeyCube') {
                  sim.honeyCrystals += 1;
                  const pts = Math.round(120 * mult * comboBonus);
                  sim.score += pts;
                  if (!sim.boostActive) {
                    sim.boostCharge = Math.min(100, sim.boostCharge + 14);
                  }
                  emitBurst(col.x, col.y, col.z, 20, 1.0, 0.65, 0.12);
                  playSfx(() => soundEngine.playHeal());
                  showEventToast('蜜晶 +2 蜜罐币！', 1.1);
                } else {
                  // Shield Orb
                  if (sim.hasShield) {
                    sim.score += Math.round(180 * mult);
                    if (!sim.boostActive) sim.boostCharge = Math.min(100, sim.boostCharge + 25);
                    showEventToast('护盾充能 +180分！', 1.2);
                  } else {
                    sim.hasShield = true;
                    showEventToast('能量护盾已激活！', 1.4);
                  }
                  emitBurst(col.x, col.y, col.z, 22, 0.25, 0.9, 1.0);
                  playSfx(() => soundEngine.playSecretUnlock());
                  syncHudNow();
                }
                continue;
              }
            }

            if (col.z > 14) {
              scene.remove(col.mesh);
              collectibles.splice(i, 1);
            }
          }
        }
      } else if (isReady) {
        // Gentle idle showcase bobbing on title screen
        sim.playerX = Math.sin(sim.elapsed * 0.9) * 0.85;
        pilot.tiltGroup.rotation.z = -Math.cos(sim.elapsed * 0.9) * 0.14;
        pilot.tiltGroup.rotation.x = 0;
      }

      // Position Pilot + Hover Bob + Tail Wag + Thruster Flames + Invuln Blink
      const hoverBob = sim.playerY <= 0.01 ? Math.sin(sim.elapsed * 6.5) * 0.08 : 0;
      pilot.root.position.set(sim.playerX, sim.playerY + hoverBob, 0);

      // Cute furry tail wag!
      pilot.tailGroup.rotation.y = Math.sin(sim.elapsed * (sim.boostActive ? 18 : 9.5)) * 0.42;

      // Invulnerability blink visibility
      if (sim.invulnTimer > 0 && isPlaying) {
        pilot.bodyGroup.visible = Math.floor(sim.elapsed * 18) % 2 === 0;
      } else {
        pilot.bodyGroup.visible = true;
      }

      // Shield & Turbo Boost Visuals
      pilot.shieldMesh.visible = sim.hasShield;
      if (sim.hasShield) {
        pilot.shieldMesh.rotation.y += dt * 1.4;
        pilot.shieldMesh.rotation.x += dt * 0.8;
      }
      pilot.boostAuraMesh.visible = sim.boostActive;
      if (sim.boostActive) {
        pilot.boostAuraMesh.rotation.y += dt * 7;
      }

      // Twin Thruster Flame Scale & Hoverboard Pulsing Light
      const flamePulse = 0.85 + Math.sin(sim.elapsed * 32) * 0.22;
      const boostScale = sim.boostActive ? 2.25 : 1.0;
      pilot.leftFlame.scale.set(1.0, flamePulse * boostScale, 1.0);
      pilot.rightFlame.scale.set(1.0, flamePulse * boostScale, 1.0);

      const boardColorHex = sim.boostActive ? 0xfde047 : zone.trackNeonHex;
      targetBoardGlow.setHex(boardColorHex);
      const glowLerp = 1 - Math.exp(-8 * dt);
      pilot.boardGlowMat.color.lerp(targetBoardGlow, glowLerp);
      pilot.boardGlowMat.emissive.lerp(targetBoardGlow, glowLerp);
      pilot.hoverLight.color.copy(pilot.boardGlowMat.color);
      pilot.hoverLight.intensity = (sim.boostActive ? 5.2 : 3.0) + Math.sin(sim.elapsed * 12) * 0.45;

      // Emit Thruster Particle Ribbon behind twin jets at fixed 60Hz cadence
      if (isPlaying || isReady) {
        thrusterAccum += dt;
        if (thrusterAccum >= 1 / 60) {
          thrusterAccum %= 1 / 60;
          const emitColor: [number, number, number] = sim.boostActive
            ? [1.0, 0.82, 0.22]
            : [0.25, 0.85, 1.0];
          for (const sx of [-0.28, 0.28]) {
            emitParticle(
              sim.playerX + sx + (Math.random() - 0.5) * 0.08,
              sim.playerY + 0.22 + hoverBob + (Math.random() - 0.5) * 0.06,
              1.32,
              (Math.random() - 0.5) * 0.65,
              (Math.random() - 0.5) * 0.45,
              forwardSpeed * 0.68 + 4,
              sim.boostActive ? 0.42 : 0.28,
              emitColor[0],
              emitColor[1],
              emitColor[2]
            );
          }
        }
      }

      // Update Particle Ribbon Buffer
      const pPos = trailGeo.getAttribute('position') as THREE.BufferAttribute;
      const pCol = trailGeo.getAttribute('color') as THREE.BufferAttribute;
      for (let i = 0; i < TRAIL_COUNT; i++) {
        const p = trailParticles[i];
        if (p.life > 0) {
          p.life -= dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
          const fade = Math.max(0, p.life / p.maxLife);
          pPos.setXYZ(i, p.x, p.y, p.z);
          pCol.setXYZ(i, p.r * fade, p.g * fade, p.b * fade);
        } else {
          pPos.setXYZ(i, 0, -999, 0);
          pCol.setXYZ(i, 0, 0, 0);
        }
      }
      pPos.needsUpdate = true;
      pCol.needsUpdate = true;

      // Dynamic Camera Tracking, FOV Warp on Turbo Boost & Hit Shake
      const reducedMotion = isPixelcoreReducedMotion();
      const targetFov = reducedMotion
        ? 62
        : sim.boostActive
          ? 77
          : 62 + Math.min(5, (forwardSpeed - 18) * 0.2);
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-6.5 * dt));
        camera.updateProjectionMatrix();
      }

      const shakeX =
        !reducedMotion && sim.shakeTimer > 0
          ? (Math.random() - 0.5) * 0.48 * (sim.shakeTimer / 0.34)
          : 0;
      const shakeY =
        !reducedMotion && sim.shakeTimer > 0
          ? (Math.random() - 0.5) * 0.42 * (sim.shakeTimer / 0.34)
          : 0;

      const desiredCamX = sim.playerX * 0.42 + shakeX;
      const desiredCamY = 4.25 + sim.playerY * 0.28 + shakeY;
      const camLerp = 1 - Math.exp(-8 * dt);
      camera.position.x += (desiredCamX - camera.position.x) * camLerp;
      camera.position.y += (desiredCamY - camera.position.y) * camLerp;
      camera.position.z = !reducedMotion && sim.boostActive ? 8.15 : 7.6;
      camera.lookAt(sim.playerX * 0.26, 1.35 + sim.playerY * 0.16, -15);

      // Render Three.js Scene
      renderer.render(scene, camera);

      // Throttled HUD Sync (~12 Hz while playing so React never bottlenecks 60 FPS WebGL)
      if (isPlaying && now - sim.lastHudSync > 80) {
        sim.lastHudSync = now;
        syncHudNow();
      }
    };

    startAnimationLoop = () => {
      if (destroyed || contextLost || pausedByVisibility || occludedRef.current || rafId) return;
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(animate);
    };

    wakeLoopRef.current = () => {
      renderedPausedFrame = false;
      startAnimationLoop();
    };
    stopLoopRef.current = stopAnimationLoop;

    const onVisibilityChange = () => {
      if (destroyed) return;
      pausedByVisibility = document.hidden;
      if (pausedByVisibility) {
        stopAnimationLoop();
        if (sim.phase === 'paused') {
          renderedPausedFrame = false;
        }
      } else if (!contextLost) {
        occludedRef.current = isElementOccludedByBlockingDialog(modalRef.current);
        if (occludedRef.current) {
          stopAnimationLoop();
          return;
        }
        if (sim.phase === 'paused') {
          if (!renderedPausedFrame) {
            renderedPausedFrame = true;
            renderer.render(scene, camera);
          }
        } else {
          startAnimationLoop();
        }
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      contextLostRef.current = true;
      setWebglError('3D 渲染上下文暂时中断，正在等待 GPU 自动恢复…');
      stopAnimationLoop();
      if (sim.phase === 'playing') {
        sim.phase = 'paused';
        renderedPausedFrame = false;
        syncHudNow();
      }
    };

    const onContextRestored = () => {
      if (destroyed) return;
      contextLost = false;
      contextLostRef.current = false;
      renderedPausedFrame = false;
      lastW = 0;
      setWebglError(null);
      lastTime = performance.now();
      syncFromContainer();
      if (!pausedByVisibility && !occludedRef.current && sim.phase !== 'paused') {
        startAnimationLoop();
      }
    };

    const onSaveSlotChanged = () => {
      if (destroyed) return;
      clearWorldEntities();
      sim.phase = 'ready';
      renderedPausedFrame = false;
      sim.laneIndex = 1;
      sim.playerX = 0;
      sim.playerY = 0;
      sim.vy = 0;
      sim.jumpsUsed = 0;
      sim.flipTimer = 0;
      sim.distance = 0;
      sim.score = 0;
      sim.combo = 0;
      sim.maxCombo = 0;
      sim.comboDecayTimer = 0;
      sim.hearts = MAX_HEARTS;
      sim.hasShield = false;
      sim.invulnTimer = 0;
      sim.shakeTimer = 0;
      sim.boostCharge = 0;
      sim.boostActive = false;
      sim.boostTimer = 0;
      sim.zoneIndex = 0;
      sim.honeyCrystals = 0;
      sim.spawnCooldown = 8;
      sim.rowCount = 0;
      sim.isNewBest = false;
      sim.coinsEarnedRun = 0;
      sim.coinSaveFailed = false;
      sim.bestSaveFailed = false;
      sim.runDeposited = false;
      sim.zoneToast = null;
      sim.zoneToastTimer = 0;
      sim.eventToast = null;
      sim.eventToastTimer = 0;
      sim.endedAtPerfMs = 0;
      const nextBest = loadBestRecord();
      sim.bestDistance = nextBest.bestDistance;
      sim.bestScore = nextBest.bestScore;
      sim.walletCoins = getTownHoneyCoins();
      syncHudNow();
      if (!pausedByVisibility && !contextLost && !occludedRef.current) {
        startAnimationLoop();
      }
    };

    const onCoinsChanged = (e: Event) => {
      if (destroyed) return;
      const detail = (e as CustomEvent<unknown>).detail;
      sim.walletCoins =
        typeof detail === 'number' && Number.isFinite(detail)
          ? Math.max(0, Math.trunc(detail))
          : getTownHoneyCoins();
      syncHudNow();
    };

    const onStorage = (ev: StorageEvent) => {
      if (destroyed || ev.storageArea !== window.localStorage) return;
      let changed = false;
      if (ev.key === null || ev.key === BEST_STORAGE_KEY) {
        const nextBest = loadBestRecord();
        sim.bestDistance = nextBest.bestDistance;
        sim.bestScore = nextBest.bestScore;
        changed = true;
      }
      if (ev.key === null || ev.key === 'dongdong_lying_flat_v1') {
        sim.walletCoins = getTownHoneyCoins();
        changed = true;
      }
      if (changed) syncHudNow();
    };

    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    window.addEventListener('dongdong:coins-changed', onCoinsChanged);
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', onVisibilityChange);
    canvasEl.addEventListener('webglcontextlost', onContextLost, false);
    canvasEl.addEventListener('webglcontextrestored', onContextRestored, false);

    occludedRef.current = isElementOccludedByBlockingDialog(modalRef.current);
    if (!pausedByVisibility && !occludedRef.current) {
      startAnimationLoop();
    }

    // Full WebGL & Memory Cleanup on Close / Unmount
    return () => {
      destroyed = true;
      contextLostRef.current = false;
      wakeLoopRef.current = null;
      stopLoopRef.current = null;
      stopAnimationLoop();
      if (fsResizeRaf1) window.cancelAnimationFrame(fsResizeRaf1);
      if (fsResizeRaf2) window.cancelAnimationFrame(fsResizeRaf2);
      fsObserver?.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener('resize', syncFromContainer);
      document.removeEventListener('fullscreenchange', scheduleFullscreenDprSync);
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
      window.removeEventListener('dongdong:coins-changed', onCoinsChanged);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      canvasEl.removeEventListener('webglcontextlost', onContextLost);
      canvasEl.removeEventListener('webglcontextrestored', onContextRestored);
      window.removeEventListener('keydown', onKeyDown);

      controlsRef.current = {
        moveLane: () => {},
        jump: () => {},
        triggerBoost: () => {},
        startRun: () => {},
        togglePause: () => {},
        pauseIfPlaying: () => {},
      };

      clearWorldEntities();
      sunLight.shadow.dispose();
      scene.clear();

      for (const geo of disposableGeometries) {
        geo.dispose();
      }
      disposableGeometries.clear();

      for (const mat of disposableMaterials) {
        for (const value of Object.values(mat)) {
          if (value && typeof value === 'object' && 'isTexture' in value && (value as THREE.Texture).isTexture) {
            (value as THREE.Texture).dispose();
          }
        }
        mat.dispose();
      }
      disposableMaterials.clear();

      renderer.dispose();
      try {
        renderer.forceContextLoss();
      } catch {
        // Ignore WebGL context loss errors during teardown
      }
      canvasEl.width = 0;
      canvasEl.height = 0;
      if (canvasEl.parentNode === container) {
        container.removeChild(canvasEl);
      }
    };
  }, [open, pilotAppearance, playSfx]);

  if (!open) return null;

  const currentZone = ZONES[hud.zoneIndex] ?? ZONES[0];
  const boostReady = hud.boostCharge >= 100 && !hud.boostActive;
  const runRank = computeSkyRunnerRank(hud.distance, hud.score);
  const runRankStyle = SKYRUNNER_RANK_STYLES[runRank];

  return (
    <div
      data-px-theme="arcade"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#090814]/88"
      role="dialog"
      aria-modal="true"
      aria-label="Three.js 3D 星穹滑翔跑酷"
    >
      <div
        ref={modalRef}
        className="px-modal max-h-[96dvh] h-[min(94dvh,720px)] w-full max-w-[920px] text-slate-100 [@media(max-height:480px)]:h-full [@media(max-height:480px)]:max-h-full"
      >
        {/* Top Header HUD */}
        <div className="px-modal-head shrink-0 flex-nowrap items-center justify-between gap-1.5 px-2.5 py-1.5 sm:gap-2 sm:px-3 [@media(max-height:480px)]:!py-1">
          <div className="flex min-w-0 items-center gap-2">
            <PixelArcadeCartridgeIcon id="skyrunner3d" size={24} className="!h-7 !w-7 shrink-0" />
            <h2 className="truncate whitespace-nowrap text-sm sm:text-base font-black tracking-wide text-[var(--px-head-fg)]">
              星穹滑翔跑酷 3D
            </h2>
            <span
              className={`hidden md:inline-flex shrink-0 items-center gap-1 whitespace-nowrap border-2 px-2 py-0.5 text-[10px] font-bold ${currentZone.badgeClass}`}
            >
              <PixelUiIcon name={currentZone.icon} size={12} />
              <span>Zone {currentZone.id} · {currentZone.name}</span>
            </span>
          </div>

          {/* Live Telemetry Stats */}
          <div className="flex shrink-0 flex-nowrap items-center gap-1 whitespace-nowrap text-xs sm:gap-1.5">
            {/* Hearts + Shield */}
            <div className="px-plate hidden shrink-0 py-0.5 sm:inline-flex">
              {Array.from({ length: MAX_HEARTS }).map((_, idx) => (
                <Heart
                  key={idx}
                  className={`h-3.5 w-3.5 transition-transform ${
                    idx < hud.hearts
                      ? 'fill-rose-500 text-rose-400 scale-100'
                      : 'text-slate-700 scale-90'
                  }`}
                />
              ))}
              {hud.hasShield && (
                <span className="ml-1 inline-flex items-center gap-0.5 border border-sky-400/70 bg-sky-500/25 px-1 py-0.5 text-[10px] font-bold text-sky-200">
                  <Shield className="h-3 w-3" />
                  护盾
                </span>
              )}
            </div>

            {/* Distance */}
            <div className="px-plate hidden shrink-0 py-0.5 text-xs sm:inline-flex">
              <span className="text-[10px] text-indigo-300/85">距离</span>
              <span className="font-mono font-black text-white">{hud.distance}m</span>
            </div>

            {/* Score & Combo */}
            <div className="px-plate hidden shrink-0 py-0.5 text-xs sm:inline-flex">
              <span className="text-[10px] text-amber-200/85">分</span>
              <span className="font-mono font-black text-amber-300">{hud.score}</span>
              {hud.combo >= 2 && (
                <span className="border border-amber-400/60 bg-amber-400/25 px-1 font-mono text-[10px] font-black text-amber-200">
                  x{hud.combo}
                </span>
              )}
            </div>

            {/* Honey Wallet */}
            <div className="px-plate hidden lg:inline-flex [[data-px-fullscreen=true]_&]:lg:inline-flex shrink-0 items-center gap-1 py-0.5 font-mono text-xs text-amber-200">
              <PixelUiIcon name="honey" size={13} />
              <span>{hud.walletCoins}</span>
              {hud.honeyCrystals > 0 && (
                <span className="border border-amber-400/60 bg-amber-400/25 px-1 text-[10px] text-amber-100">
                  +{hud.honeyCrystals * 2}
                </span>
              )}
            </div>

            {/* Audio / Pause / Close */}
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                data-bgm-mute-toggle="true"
                onClick={(e) => {
                  if (e.detail > 0) e.currentTarget.blur();
                  setMuted((m) => !m);
                }}
                title={muted ? '开启音效' : '静音'}
                aria-label={muted ? '开启音效' : '静音'}
                className="px-btn px-btn-icon shrink-0"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  if (e.detail > 0) e.currentTarget.blur();
                  controlsRef.current.togglePause();
                }}
                disabled={Boolean(webglError) || (hud.phase !== 'playing' && hud.phase !== 'paused')}
                title={hud.phase === 'paused' ? '继续滑翔 (P)' : '暂停游戏 (P)'}
                aria-label={hud.phase === 'paused' ? '继续滑翔 (P)' : '暂停游戏 (P)'}
                className="px-btn shrink-0 px-2 py-1 text-[11px] max-sm:w-[28px] max-sm:px-0 disabled:opacity-40"
              >
                {hud.phase === 'paused' ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">
                  {hud.phase === 'paused' ? '继续' : '暂停'}
                  <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [P]</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  playSfx(() => soundEngine.playClick());
                  onClose();
                }}
                aria-label="关闭窗口"
                title="关闭 (Esc)"
                className="px-close shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Compact Mobile Telemetry Sub-Strip (<sm) */}
        <div className="flex shrink-0 items-center justify-between gap-1.5 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-2.5 py-1 text-xs sm:hidden [@media(max-height:480px)]:py-0.5">
          <div className="px-plate shrink-0 py-0.5">
            {Array.from({ length: MAX_HEARTS }).map((_, idx) => (
              <Heart
                key={idx}
                className={`h-3.5 w-3.5 transition-transform ${
                  idx < hud.hearts
                    ? 'fill-rose-500 text-rose-400 scale-100'
                    : 'text-slate-700 scale-90'
                }`}
              />
            ))}
            {hud.hasShield && (
              <span className="ml-1 inline-flex items-center gap-0.5 border border-sky-400/70 bg-sky-500/25 px-1 py-0.5 text-[10px] font-bold text-sky-200">
                <Shield className="h-3 w-3" />
                护盾
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <div className="px-plate shrink-0 py-0.5 text-[11px]">
              <span className="text-[10px] text-indigo-300/85">距离</span>
              <span className="font-mono font-black text-white">{hud.distance}m</span>
            </div>
            <div className="px-plate shrink-0 py-0.5 text-[11px]">
              <span className="text-[10px] text-amber-200/85">分</span>
              <span className="font-mono font-black text-amber-300">{hud.score}</span>
              {hud.combo >= 2 && (
                <span className="border border-amber-400/60 bg-amber-400/25 px-1 font-mono text-[10px] font-black text-amber-200">
                  x{hud.combo}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* 3D WebGL Viewport Container */}
        <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden bg-[#060916] p-2 [@media(max-height:480px)]:p-1">
          <div
            className="relative flex min-h-0 w-full flex-1 items-center justify-center [@media(max-height:480px)]:h-full [@media(max-height:480px)]:max-h-full"
            style={{ containerType: 'size' }}
          >
            <div
              className="relative aspect-[880/520] w-[min(100cqw,calc(100cqh_*_880_/_520))] overflow-hidden border-2 border-[var(--px-ink)] bg-[#090814] shadow-[4px_4px_0_0_#070412] [[data-px-fullscreen=true]_&]:aspect-auto [[data-px-fullscreen=true]_&]:h-full [[data-px-fullscreen=true]_&]:w-full"
            >
              {/* Three.js Canvas Mount */}
              <div ref={mountRef} className="h-full w-full" />

              {/* In-Game Floating HUD Overlays (Boost Meter + Toasts) */}
              {hud.phase === 'playing' && !webglError && (
              <>
                {/* Zone Transition Banner */}
                {hud.zoneToast && (
                  <div className="pointer-events-none absolute top-4 left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5 border-2 border-[var(--px-frame-hi)] bg-[#0e0c1d]/92 px-5 py-1.5 text-sm font-black tracking-wide text-white shadow-[4px_4px_0_0_#070412]">
                    <PixelUiIcon name={currentZone.icon} size={15} />
                    <span>{hud.zoneToast}</span>
                  </div>
                )}

                {/* Event Pop Toast */}
                {hud.eventToast && (
                  <div className="pointer-events-none absolute top-14 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 border-2 border-amber-400 bg-[#1a1208]/92 px-3 py-1 text-xs font-black text-amber-100 shadow-[3px_3px_0_0_#070412]">
                    <PixelUiIcon name="sparkle" size={12} />
                    <span>{hud.eventToast}</span>
                  </div>
                )}

                {/* Turbo Boost Bar (Bottom-Left inside viewport) */}
                <div className="pointer-events-none absolute bottom-2 left-2 flex flex-col gap-1 border-2 border-[var(--px-ink)] bg-[#0e0c1d]/92 px-2 py-1 shadow-[3px_3px_0_0_#070412] sm:bottom-3 sm:left-3 sm:px-3 sm:py-2">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-bold sm:gap-3 sm:text-[11px]">
                    <span className="flex items-center gap-1 text-cyan-200">
                      <Zap className="h-3.5 w-3.5 text-amber-300" />
                      {hud.boostActive ? (
                        '涡轮无敌冲刺中！'
                      ) : boostReady ? (
                        <>
                          <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                            按 Shift 激活涡轮冲刺！
                          </span>
                          <span className="md:hidden [@media(pointer:coarse)]:inline">
                            <span className="sm:hidden">点击涡轮！</span>
                            <span className="hidden sm:inline">点击涡轮按钮冲刺！</span>
                          </span>
                        </>
                      ) : (
                        '涡轮能量'
                      )}
                    </span>
                    <span className="font-mono text-amber-200">{hud.boostCharge}%</span>
                  </div>
                  <div className="px-bar h-2.5 w-28 sm:w-44">
                    <div
                      className={`px-bar-fill transition-all duration-100 ${
                        hud.boostActive
                          ? 'bg-gradient-to-r from-amber-300 via-yellow-200 to-cyan-300'
                          : boostReady
                            ? 'bg-gradient-to-r from-cyan-400 to-amber-300'
                            : 'bg-gradient-to-r from-sky-500 to-cyan-300'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, hud.boostCharge))}%` }}
                    />
                  </div>
                </div>

                {/* Live Best Distance Pill (Bottom-Right inside viewport) */}
                <div className="pointer-events-none absolute bottom-2 right-2 px-plate bg-[#0e0c1d]/92 px-2 py-1 text-[10px] font-bold text-slate-200 sm:bottom-3 sm:right-3 sm:px-3 sm:py-1.5 sm:text-[11px]">
                  <Trophy className="h-3.5 w-3.5 text-amber-300" />
                  <span>最佳：{Math.max(hud.bestDistance, hud.distance)}m</span>
                </div>
              </>
            )}
            </div>
          </div>

          {/* WebGL Fallback Error */}
          {webglError && (
            <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#090814]/95 p-6 text-center">
              <PixelArcadeCartridgeIcon id="skyrunner3d" size={32} />
              <p className="mt-3 max-w-md text-sm font-bold text-rose-300">{webglError}</p>
              <button
                type="button"
                onClick={onClose}
                className="px-btn mt-4 px-4 py-2 text-xs"
              >
                返回小镇
              </button>
            </div>
          )}

          {/* Ready / Title Overlay (Live 3D Pilot hovering behind pixel card) */}
          {hud.phase === 'ready' && !webglError && (
            <div className="absolute inset-0 z-20 flex flex-col items-center overflow-y-auto bg-[#090814]/75 p-2 sm:p-3 [@media(max-height:460px)]:p-1.5">
                <div className="px-card my-auto w-full max-w-lg bg-[#0e0c1d]/94 px-4 py-2.5 text-center [@media(max-height:460px)]:px-3 [@media(max-height:460px)]:py-1.5">
                  <div className="mb-1 flex justify-center [@media(max-height:460px)]:hidden">
                    <PixelArcadeCartridgeIcon id="skyrunner3d" size={26} />
                  </div>
                  <div className="px-plate inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] text-cyan-200 [@media(max-height:460px)]:hidden">
                    <Sparkles className="h-3.5 w-3.5" />
                    Three.js 3D 实时光影 · 5 大星穹生态递进
                  </div>
                  <h3 className="mt-1 text-lg sm:text-xl font-black tracking-tight text-white [@media(max-height:460px)]:mt-0 [@media(max-height:460px)]:text-base">
                    光影星穹滑翔跑酷
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-300 [@media(max-height:460px)]:text-[11px] [@media(max-height:460px)]:leading-snug">
                    脚踏双涡轮霓虹滑板，穿越 5 大宇宙星域！收集金星环与
                    <PixelUiIcon name="honey" size={12} className="mx-0.5 align-[-2px]" />
                    蜜晶晶体，蓄满能量开启无敌涡轮冲刺！
                  </p>

                  {/* 5-Zone Preview Strip */}
                  <div className="mt-2 grid grid-cols-2 min-[380px]:grid-cols-3 sm:grid-cols-5 [@media(max-height:460px)_and_(min-width:520px)]:grid-cols-5 gap-1.5 text-[10px] [@media(max-height:460px)]:mt-1.5 [@media(max-height:460px)]:gap-1">
                    {ZONES.map((z) => (
                      <div
                        key={z.id}
                        className="min-w-0 border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-1 py-1 [@media(max-height:460px)]:py-0.5"
                      >
                        <div className="flex justify-center">
                          <PixelUiIcon name={z.icon} size={14} />
                        </div>
                        <div className="mt-0.5 font-bold text-slate-200 truncate">{z.name}</div>
                        <div className="font-mono text-[10px] text-slate-400 [@media(max-height:460px)]:leading-tight">{z.minDist}m+</div>
                      </div>
                    ))}
                  </div>

                  {/* Quick Legend */}
                  <div className="mt-2 hidden flex-wrap items-center justify-center gap-1.5 text-[11px] text-slate-300 md:flex [@media(pointer:coarse)]:hidden [@media(max-height:460px)]:!hidden">
                    <span className="border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-2 py-0.5">
                      <b className="text-cyan-300">A/D 或 ←/→</b> 切换三轨
                    </span>
                    <span className="border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-2 py-0.5">
                      <b className="text-amber-300">Space / W / ↑</b> 跳 · <b className="text-sky-300">S / ↓</b> 速降
                    </span>
                    <span className="border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-2 py-0.5">
                      <b className="text-pink-300">Shift</b> 满能涡轮 · <b className="text-emerald-300">P</b> 暂停
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5 text-[11px] text-slate-300 md:hidden [@media(pointer:coarse)]:flex [@media(max-height:460px)]:!hidden">
                    <span className="border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-2 py-0.5">
                      <b className="text-cyan-300">左右键</b> 切三轨 · <b className="text-amber-300">跳跃</b> 二段跳 · <b className="text-pink-300">涡轮</b> 满能冲刺
                    </span>
                  </div>

                  {hud.bestDistance > 0 && (
                    <div className="px-plate mt-1.5 inline-flex items-center gap-1.5 px-3 py-0.5 text-xs text-amber-200 [@media(max-height:460px)]:mt-1 [@media(max-height:460px)]:text-[11px]">
                      <Trophy className="h-3.5 w-3.5" />
                      历史最远纪录：{hud.bestDistance}m（最高分 {hud.bestScore}）
                    </div>
                  )}

                  <div className="mt-2.5 [@media(max-height:460px)]:mt-1.5">
                    <button
                      type="button"
                      onClick={() => controlsRef.current.startRun()}
                      className="px-btn px-btn-accent px-7 py-1.5 text-sm [@media(max-height:460px)]:py-1 [@media(max-height:460px)]:text-xs"
                    >
                      <Flame className="h-4 w-4" />
                      <span>
                        启动滑板出发！
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden">(Space)</span>
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Paused Overlay */}
            {hud.phase === 'paused' && !webglError && (
              <div className="absolute inset-0 z-20 flex flex-col items-center overflow-y-auto bg-[#090814]/88 p-3 sm:p-4">
                <div className="px-card my-auto flex w-full max-w-sm flex-col items-center bg-[#0e0c1d]/95 px-6 py-4 text-center shadow-[4px_4px_0_0_#070412]">
                  <div className="mb-1.5 flex h-11 w-11 items-center justify-center border-2 border-[#1c1018] bg-[#11214a] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                    <Pause className="h-5 w-5 text-cyan-200" />
                  </div>
                  <h3 className="mt-0.5 text-base font-black tracking-wide text-cyan-200 sm:text-lg">
                    游戏已暂停
                    <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> · [P] 继续 · [R] 重开</span>
                  </h3>
                  <p className="mt-1 inline-flex items-center justify-center gap-1 text-xs text-slate-300">
                    <PixelUiIcon name={currentZone.icon} size={13} />
                    <span className="tabular-nums">
                      Zone {currentZone.id} {currentZone.name} · {hud.distance}m · {hud.score} 分
                    </span>
                  </p>
                  <div className="mt-3.5 flex items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => controlsRef.current.togglePause()}
                      className="px-btn px-btn-accent px-5 py-1.5 text-xs"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>
                        继续滑翔
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [P]</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => controlsRef.current.startRun()}
                      className="px-btn px-4 py-1.5 text-xs"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>
                        重新开始
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [R]</span>
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Game Over Overlay */}
            {hud.phase === 'gameover' && !webglError && (
              <div className="absolute inset-0 z-20 flex flex-col items-center overflow-y-auto bg-[#090814]/90 p-2.5 sm:p-3.5">
                <div className="px-card my-auto w-full max-w-md bg-[#0e0c1d]/95 px-4 py-3 text-center">
                  <div className="mb-1.5 flex items-center justify-center gap-3">
                    <div
                      className={`flex h-16 w-16 shrink-0 flex-col items-center justify-center border-2 bg-gradient-to-br shadow-[3px_3px_0_0_#070412] ${runRankStyle.badgeClass}`}
                    >
                      <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-80">
                        RANK
                      </span>
                      <span className="font-mono text-3xl font-black leading-none">
                        {runRank}
                      </span>
                    </div>
                    <div className="text-left">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-plate inline-flex items-center gap-1 border-amber-400 px-2 py-0.5 text-[11px] text-amber-200">
                          <PixelUiIcon name={currentZone.icon} size={12} />
                          <span>星穹结算 · {runRankStyle.subtitle}</span>
                        </span>
                        {hud.isNewBest && (
                          <span className="inline-flex items-center gap-1 border-2 border-yellow-200 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 px-2 py-0.5 text-[10px] font-black text-slate-950 shadow-[2px_2px_0_0_#070412]">
                            ★ 刷新最高纪录!
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1 text-xl font-black leading-none text-white tabular-nums">
                        {hud.distance} m · {hud.score} 分
                      </h3>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        抵达 Zone {currentZone.id} · {currentZone.name}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-xs">
                    <div className="border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] p-2">
                      <div className="text-[11px] text-slate-400">滑翔距离</div>
                      <div className="mt-0.5 font-mono text-base font-black text-cyan-300">
                        {hud.distance} m
                      </div>
                    </div>
                    <div className="border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] p-2">
                      <div className="text-[11px] text-slate-400">历史最远</div>
                      <div className="mt-0.5 font-mono text-base font-black text-yellow-200">
                        {hud.bestDistance} m
                      </div>
                    </div>
                    <div className="border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] p-2">
                      <div className="text-[11px] text-slate-400">最高连击 / 得分</div>
                      <div className="mt-0.5 font-mono text-sm font-black text-violet-300">
                        {hud.maxCombo} 连击 · {hud.score}
                      </div>
                    </div>
                    <div className="border-2 border-amber-500/70 bg-amber-950/60 p-2">
                      <div className="text-[11px] text-amber-200/90">已入账蜜罐币</div>
                      <div className="mt-0.5 inline-flex items-center justify-center gap-1 font-mono text-base font-black text-amber-300">
                        <span>+{hud.coinsEarnedRun}</span>
                        <PixelUiIcon name="honey" size={14} />
                      </div>
                    </div>
                  </div>

                  {hud.coinSaveFailed && (
                    <div className="px-plate mt-2 inline-flex flex-wrap items-center justify-center gap-1 border-rose-400 px-3 py-1 text-[11px] font-bold text-rose-200">
                      <span>× 账本存储写入失败，本局蜜罐币暂未入账，请释放存储空间后重试</span>
                    </div>
                  )}
                  {hud.bestSaveFailed && (
                    <div
                      role="alert"
                      className="px-plate mt-2 inline-flex flex-wrap items-center justify-center gap-1 border-amber-400 px-3 py-1 text-[11px] font-bold text-amber-200"
                    >
                      <span>⚠ 浏览器存储空间不足，本次最高纪录未能写入本地存档</span>
                    </div>
                  )}

                  <div className="mt-2 inline-flex flex-wrap items-center justify-center gap-1 text-[11px] text-slate-400">
                    <span>收集</span>
                    <PixelUiIcon name="honey" size={12} />
                    <span>蜜晶晶体 {hud.honeyCrystals} 颗 · 当前小镇钱包：{hud.walletCoins}</span>
                    <PixelUiIcon name="honey" size={12} />
                  </div>

                  <div className="mt-3 flex items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => controlsRef.current.startRun()}
                      className="px-btn px-btn-accent px-5 py-2 text-xs sm:text-sm"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>
                        再来一局
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [Space / R]</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playSfx(() => soundEngine.playClick());
                        onClose();
                      }}
                      className="px-btn px-4 py-2 text-xs"
                    >
                      返回小镇
                    </button>
                  </div>
                </div>
              </div>
            )}
        </div>

        {/* Bottom Controls + Mobile Touch Interactive Buttons */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-3.5 py-1.5 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--px-muted)] md:hidden [@media(pointer:coarse)]:flex [@media(max-height:480px)]:!hidden">
            <span>触控左右切道 · 跳跃二段跳 · 满能涡轮</span>
          </div>
          <div className="hidden flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--px-muted)] md:flex [@media(pointer:coarse)]:hidden">
            <span className="inline-flex items-center gap-1">
              <span className="border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-0.5 font-mono text-[10px] text-slate-200">
                A/D · ←/→
              </span>
              <span>切道</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-0.5 font-mono text-[10px] text-slate-200">
                Space/W/↑
              </span>
              <span>二段跳</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-0.5 font-mono text-[10px] text-slate-200">
                S/↓
              </span>
              <span>速降</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-0.5 font-mono text-[10px] text-slate-200">
                Shift
              </span>
              <span>涡轮</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1.5 py-0.5 font-mono text-[10px] text-slate-200">
                P / R
              </span>
              <span>暂停/重开</span>
            </span>
            <span className="hidden text-slate-600 lg:inline">•</span>
            <span className="hidden items-center gap-1 text-slate-400 lg:inline-flex">
              <PixelUiIcon name="star" size={11} />
              <span>金星环连击</span>
            </span>
            <span className="hidden items-center gap-1 text-slate-400 lg:inline-flex">
              <PixelUiIcon name="honey" size={11} />
              <span>蜜晶赚币</span>
            </span>
            <span className="hidden items-center gap-1 text-slate-400 lg:inline-flex">
              <PixelUiIcon name="shield" size={11} />
              <span>护盾抵伤</span>
            </span>
          </div>

          <div className="flex w-full shrink-0 items-center justify-end gap-2 sm:w-auto">
            <button
              type="button"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                setShowTouchPad((prev) => !prev);
              }}
              className="px-btn hidden shrink-0 px-2 py-0.5 text-[10px] [@media(pointer:fine)]:inline-flex"
              title="显示或隐藏屏幕触控按键"
            >
              {showTouchPad ? '隐藏触控键' : '触控按键'}
            </button>

            {/* Clickable / Touch Pilot Controls (Auto on mobile/coarse; toggleable on desktop pointer:fine) */}
            <div
              className={
                showTouchPad
                  ? 'flex w-full justify-between items-center gap-1.5 select-none sm:w-auto sm:justify-end'
                  : 'flex w-full justify-between items-center gap-1.5 select-none md:hidden [@media(pointer:coarse)]:flex sm:w-auto sm:justify-end'
              }
            >
              <button
                type="button"
                aria-label="向左切道"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  controlsRef.current.moveLane(-1);
                }}
                onClick={(e) => {
                  if (e.detail === 0) controlsRef.current.moveLane(-1);
                }}
                className="px-btn h-11 touch-none select-none px-3 text-xs [@media(max-height:480px)]:!min-h-0 [@media(max-height:480px)]:h-8 [@media(max-height:480px)]:py-0.5"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline">左轨</span>
              </button>

              <button
                type="button"
                aria-label="跳跃或二段跳"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  controlsRef.current.jump();
                }}
                onClick={(e) => {
                  if (e.detail === 0) controlsRef.current.jump();
                }}
                className="px-btn px-btn-accent h-11 touch-none select-none px-3.5 text-xs [@media(max-height:480px)]:!min-h-0 [@media(max-height:480px)]:h-8 [@media(max-height:480px)]:py-0.5"
              >
                <ArrowUp className="h-4 w-4" />
                <span>跳跃</span>
              </button>

              <button
                type="button"
                aria-label="涡轮加速"
                disabled={!boostReady}
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  controlsRef.current.triggerBoost();
                }}
                onClick={(e) => {
                  if (e.detail === 0) controlsRef.current.triggerBoost();
                }}
                className={`px-btn h-11 touch-none select-none px-3 text-xs [@media(max-height:480px)]:!min-h-0 [@media(max-height:480px)]:h-8 [@media(max-height:480px)]:py-0.5 ${
                  boostReady
                    ? 'px-btn-accent'
                    : 'opacity-45 cursor-not-allowed'
                }`}
              >
                <Zap className="h-4 w-4" />
                <span>涡轮</span>
              </button>

              <button
                type="button"
                aria-label="向右切道"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  controlsRef.current.moveLane(1);
                }}
                onClick={(e) => {
                  if (e.detail === 0) controlsRef.current.moveLane(1);
                }}
                className="px-btn h-11 touch-none select-none px-3 text-xs [@media(max-height:480px)]:!min-h-0 [@media(max-height:480px)]:h-8 [@media(max-height:480px)]:py-0.5"
              >
                <span className="hidden sm:inline">右轨</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
