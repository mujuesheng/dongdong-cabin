import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Lock, Minus, Pause, Play, Plus, RotateCcw, User, X } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import {
  SPECIES_OPTIONS,
  type CharacterConfig,
  type CharacterSpecies,
} from '../lib/character';
import {
  GACHA_DUPLICATE_REFUND_COINS,
  GACHA_ITEMS,
  GACHA_PITY_EPIC_THRESHOLD,
  GACHA_PITY_LEGENDARY_THRESHOLD,
  TOWN_RARITY_META,
  claimGachaCollectionSetBonus,
  getGachaCollectionSetStatus,
  getTownHoneyCoins,
  loadTownMeta,
  type GachaItemDef,
  type RarityTier,
  type TownMetaState,
} from '../lib/townEconomy';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { isPixelcoreReducedMotion } from '../lib/pixelcoreLighting2D';
import { soundEngine } from '../lib/sound';

// ---------------------------------------------------------------------------
// Types & Studio Lighting Presets
// ---------------------------------------------------------------------------

export interface GachaViewer3DModalProps {
  open: boolean;
  character: CharacterConfig;
  initialItemId?: string | 'avatar';
  onClose: () => void;
  onOpenGachaMachine?: () => void;
}

type StudioPresetId = 'warmwood' | 'neon' | 'starlight';
type RarityFilter = 'all' | RarityTier;

const GACHA_LIGHTING_STORAGE_KEY = 'dongdong_gacha_lighting_v1';
const HERO_CAMERA_YAW = 0.42;
const HERO_CAMERA_PITCH = 0.36;
const HERO_CAMERA_DISTANCE = 4.5;

function getHeroFraming(stageHeight: number): { lookTargetY: number; distance: number } {
  if (stageHeight > 0 && stageHeight < 220) {
    return { lookTargetY: 1.02, distance: 5.25 };
  }
  return { lookTargetY: 0.88, distance: HERO_CAMERA_DISTANCE };
}

const RARITY_FILTER_OPTIONS: ReadonlyArray<{ readonly id: RarityFilter; readonly label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'common', label: '普通' },
  { id: 'rare', label: '稀有' },
  { id: 'epic', label: '史诗' },
  { id: 'legendary', label: '传说' },
];

function loadSavedLightingPreset(): StudioPresetId {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'warmwood';
    const raw = window.localStorage.getItem(GACHA_LIGHTING_STORAGE_KEY);
    if (raw === 'warmwood' || raw === 'neon' || raw === 'starlight') return raw;
    if (raw === 'cozy') return 'warmwood';
    if (raw === 'cyber') return 'neon';
    if (raw === 'sakura') return 'starlight';
  } catch {
    // Ignore storage access errors in restricted/private environments
  }
  return 'warmwood';
}

function saveLightingPreset(id: StudioPresetId): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(GACHA_LIGHTING_STORAGE_KEY, id);
  } catch {
    // Ignore storage quota or private-browsing errors
  }
}

const SPECIES_UI_ICON: Readonly<Record<CharacterSpecies, PixelUiIconName>> = {
  human: 'dressup',
  dongdong: 'crown',
  fox: 'autumn',
  cat: 'heart',
  bunny: 'spring',
  wolf: 'winter',
  bear: 'honey',
  panda: 'summer',
  dragon: 'star',
  deer: 'spring',
  snowleopard: 'winter',
  dragonwolf: 'sparkle',
  tiger: 'firework',
  owl: 'book',
  corgi: 'sun',
  panther: 'sword',
  shiba: 'paw',
  raccoon: 'compass',
  otter: 'rain',
  ramian: 'star',
  rf_cui: 'wand',
  lingxun: 'sparkle',
  cuicuisha: 'shield',
  xiaoyu: 'star',
  mingsu: 'compass',
};

const GACHA_ICON_MAP: Readonly<Record<string, PixelUiIconName>> = {
  sakura_onsen_duck: 'spring',
  uji_matcha_cat_mug: 'heart',
  furry_taiyaki_charm: 'honey',
  forest_ticket_bookmark: 'passport',
  pixel_carrot_plush: 'summer',
  corgi_instructor_doll: 'shield',
  dongdong_fox_figure: 'paw',
  dream_hunter_chibi_charm: 'skull',
  ramen_fox_apron_cat: 'fortune',
  starlight_bunny_lamp: 'sunset',
  terraria_stardust_dragon: 'sparkle',
  golden_pixel_trophy: 'trophy',
  mini_neon_arcade_model: 'arcade',
  moon_shiba_wizard: 'wand',
  celestial_cat_snowglobe: 'star',
  eternal_dongdong_crown: 'crown',
};

function getGachaItemIcon(item: GachaItemDef): PixelUiIconName {
  if (GACHA_ICON_MAP[item.id]) return GACHA_ICON_MAP[item.id];
  if (item.rarity === 'legendary') return 'crown';
  if (item.rarity === 'epic') return 'sparkle';
  if (item.rarity === 'rare') return 'star';
  return 'treasure';
}

interface StudioPreset {
  readonly id: StudioPresetId;
  readonly label: string;
  readonly icon: PixelUiIconName;
  readonly bgStyle: string;
  readonly ambientColor: number;
  readonly ambientIntensity: number;
  readonly keyColor: number;
  readonly keyIntensity: number;
  readonly fillColor: number;
  readonly fillIntensity: number;
  readonly rimLeftColor: number;
  readonly rimLeftIntensity: number;
  readonly rimRightColor: number;
  readonly rimRightIntensity: number;
  readonly hemiSky: number;
  readonly hemiGround: number;
  readonly hemiIntensity: number;
  readonly spotColor: number;
  readonly spotIntensity: number;
  readonly exposure: number;
  readonly pedestalBody: number;
  readonly pedestalTop: number;
  readonly pedestalTrim: number;
  readonly trimEmissive: number;
  readonly sparkleColors: readonly number[];
  readonly showCyberGrid: boolean;
}

const STUDIO_PRESETS: Readonly<Record<StudioPresetId, StudioPreset>> = {
  warmwood: {
    id: 'warmwood',
    label: '暖木展柜',
    icon: 'sun',
    bgStyle:
      'radial-gradient(circle at 50% 35%, #5c3317 0%, #2d180c 58%, #160c07 100%)',
    ambientColor: 0xffe8c2,
    ambientIntensity: 0.42,
    keyColor: 0xffd194,
    keyIntensity: 2.35,
    fillColor: 0xfff3d6,
    fillIntensity: 1.05,
    rimLeftColor: 0xf59e0b,
    rimLeftIntensity: 1.35,
    rimRightColor: 0xfdba74,
    rimRightIntensity: 0.9,
    hemiSky: 0xffe4b5,
    hemiGround: 0x3b1f0e,
    hemiIntensity: 0.85,
    spotColor: 0xffe2a8,
    spotIntensity: 2.6,
    exposure: 1.08,
    pedestalBody: 0x3f2314,
    pedestalTop: 0x59331d,
    pedestalTrim: 0xf59e0b,
    trimEmissive: 0xb45309,
    sparkleColors: [0xfde047, 0xfbbf24, 0xffedd5, 0xfb923c],
    showCyberGrid: false,
  },
  neon: {
    id: 'neon',
    label: '霓虹剧场',
    icon: 'sparkle',
    bgStyle:
      'radial-gradient(circle at 50% 32%, #1d1448 0%, #0d102b 58%, #060714 100%)',
    ambientColor: 0x38bdf8,
    ambientIntensity: 0.32,
    keyColor: 0xe0f2fe,
    keyIntensity: 1.78,
    fillColor: 0x38bdf8,
    fillIntensity: 0.98,
    rimLeftColor: 0x22d3ee,
    rimLeftIntensity: 2.45,
    rimRightColor: 0xe879f9,
    rimRightIntensity: 2.35,
    hemiSky: 0x67e8f9,
    hemiGround: 0x1e1b4b,
    hemiIntensity: 0.78,
    spotColor: 0xa5f3fc,
    spotIntensity: 2.9,
    exposure: 1.12,
    pedestalBody: 0x151933,
    pedestalTop: 0x1e254d,
    pedestalTrim: 0x22d3ee,
    trimEmissive: 0x06b6d4,
    sparkleColors: [0x22d3ee, 0xe879f9, 0x818cf8, 0xfef08a],
    showCyberGrid: true,
  },
  starlight: {
    id: 'starlight',
    label: '星穹暗房',
    icon: 'star',
    bgStyle:
      'radial-gradient(circle at 50% 28%, #1e1640 0%, #0b091c 56%, #04030c 100%)',
    ambientColor: 0x818cf8,
    ambientIntensity: 0.22,
    keyColor: 0xe0e7ff,
    keyIntensity: 1.95,
    fillColor: 0xa5b4fc,
    fillIntensity: 0.65,
    rimLeftColor: 0xc084fc,
    rimLeftIntensity: 2.2,
    rimRightColor: 0x60a5fa,
    rimRightIntensity: 2.05,
    hemiSky: 0xc7d2fe,
    hemiGround: 0x0f0b24,
    hemiIntensity: 0.58,
    spotColor: 0xe9d5ff,
    spotIntensity: 3.15,
    exposure: 1.04,
    pedestalBody: 0x121024,
    pedestalTop: 0x1c1836,
    pedestalTrim: 0xc084fc,
    trimEmissive: 0x7c3aed,
    sparkleColors: [0xe0e7ff, 0xc084fc, 0x7dd3fc, 0xfef08a],
    showCyberGrid: false,
  },
};

const STUDIO_ORDER: readonly StudioPresetId[] = ['warmwood', 'neon', 'starlight'];

interface FigurineBuildResult {
  group: THREE.Group;
  animate: (t: number, dt: number) => void;
}

// ---------------------------------------------------------------------------
// Three.js Geometry & Material Helpers + Safe Recursive Disposal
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
    const mesh = obj as THREE.Mesh | THREE.Points | THREE.Line;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      geometries.add(mesh.geometry);
    }
    const mat = (mesh as THREE.Mesh).material;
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
  }
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts?.roughness ?? 0.55,
    metalness: opts?.metalness ?? 0.08,
    emissive: opts?.emissive !== undefined ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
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
  rot?: [number, number, number]
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.castShadow = true;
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
  rot?: [number, number, number]
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  mesh.position.set(x, y, z);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addSphere(
  parent: THREE.Object3D,
  r: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  scale?: [number, number, number]
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 14), mat);
  mesh.position.set(x, y, z);
  if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addTorus(
  parent: THREE.Object3D,
  r: number,
  tube: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  rot?: [number, number, number],
  arc = Math.PI * 2
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 12, 32, arc), mat);
  mesh.position.set(x, y, z);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addCuteEyes(
  parent: THREE.Object3D,
  y: number,
  z: number,
  spacing = 0.21,
  blush = true
): void {
  const eyeMat = makeMat(0x18181b, { roughness: 0.2, metalness: 0.1 });
  const shineMat = makeMat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.45 });
  const blushMat = makeMat(0xfb7185, { roughness: 0.65, transparent: true, opacity: 0.78 });

  for (const side of [-1, 1]) {
    addBox(parent, 0.11, 0.14, 0.04, side * spacing, y, z, eyeMat);
    addBox(parent, 0.04, 0.045, 0.045, side * spacing + 0.025, y + 0.032, z + 0.01, shineMat);
    if (blush) {
      addBox(parent, 0.11, 0.055, 0.03, side * (spacing + 0.11), y - 0.09, z - 0.005, blushMat);
    }
  }
}

function addRarityHalo(
  root: THREE.Group,
  rarity: RarityTier | 'avatar'
): (t: number) => void {
  const haloGroup = new THREE.Group();
  root.add(haloGroup);

  if (rarity === 'common') {
    const ringMat = makeMat(0x94a3b8, {
      emissive: 0x64748b,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.6,
    });
    const r1 = addTorus(haloGroup, 1.05, 0.02, 0, 0.04, 0, ringMat, [Math.PI / 2, 0, 0]);
    r1.castShadow = false;
    return (t) => {
      haloGroup.rotation.y = t * 0.4;
    };
  }

  if (rarity === 'avatar') {
    const ringMat = makeMat(0xfbbf24, {
      emissive: 0xf59e0b,
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.75,
    });
    const r1 = addTorus(haloGroup, 1.12, 0.026, 0, 0.05, 0, ringMat, [Math.PI / 2, 0, 0]);
    r1.castShadow = false;
    const starMat = makeMat(0xfef08a, { emissive: 0xfbbf24, emissiveIntensity: 0.9 });
    const stars: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.065), starMat);
      s.position.set(Math.cos(a) * 1.12, 0.25 + (i % 2) * 0.25, Math.sin(a) * 1.12);
      haloGroup.add(s);
      stars.push(s);
    }
    return (t) => {
      haloGroup.rotation.y = t * 0.65;
      stars.forEach((s, i) => {
        s.position.y = 0.28 + Math.sin(t * 2.4 + i * 1.5) * 0.14;
        s.rotation.y = t * 2.0;
      });
    };
  }

  if (rarity === 'rare') {
    const ringMat = makeMat(0x38bdf8, {
      emissive: 0x0284c7,
      emissiveIntensity: 0.85,
      transparent: true,
      opacity: 0.8,
    });
    const r1 = addTorus(haloGroup, 1.1, 0.026, 0, 0.06, 0, ringMat, [Math.PI / 2, 0, 0]);
    r1.castShadow = false;
    const beads: THREE.Mesh[] = [];
    const beadMat = makeMat(0xbae6fd, { emissive: 0x38bdf8, emissiveIntensity: 1.0 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const b = addBox(haloGroup, 0.07, 0.07, 0.07, Math.cos(a) * 1.1, 0.14, Math.sin(a) * 1.1, beadMat);
      b.castShadow = false;
      beads.push(b);
    }
    return (t) => {
      haloGroup.rotation.y = t * 0.7;
      beads.forEach((b, i) => {
        b.rotation.x = t * 1.6 + i;
        b.position.y = 0.16 + Math.sin(t * 2.8 + i) * 0.08;
      });
    };
  }

  if (rarity === 'epic') {
    const matA = makeMat(0xc084fc, {
      emissive: 0x9333ea,
      emissiveIntensity: 1.05,
      transparent: true,
      opacity: 0.85,
    });
    const matB = makeMat(0xe879f9, {
      emissive: 0xa855f7,
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.75,
    });
    const r1 = addTorus(haloGroup, 1.14, 0.028, 0, 0.08, 0, matA, [Math.PI / 2, 0, 0]);
    const r2 = addTorus(haloGroup, 1.24, 0.022, 0, 0.95, 0, matB, [Math.PI / 2 + 0.35, 0.25, 0]);
    r1.castShadow = false;
    r2.castShadow = false;
    return (t) => {
      r1.rotation.z = t * 0.85;
      r2.rotation.z = -t * 1.1;
      r2.rotation.y = t * 0.5;
    };
  }

  // Legendary double golden-prismatic halo + floating crystals
  const goldMat = makeMat(0xfbbf24, {
    emissive: 0xf59e0b,
    emissiveIntensity: 1.25,
    metalness: 0.75,
    roughness: 0.2,
  });
  const prismMat = makeMat(0xfef08a, {
    emissive: 0xfbbf24,
    emissiveIntensity: 1.1,
    transparent: true,
    opacity: 0.88,
  });
  const r1 = addTorus(haloGroup, 1.16, 0.032, 0, 0.08, 0, goldMat, [Math.PI / 2, 0, 0]);
  const r2 = addTorus(haloGroup, 1.28, 0.022, 0, 1.02, 0, prismMat, [Math.PI / 2 + 0.38, 0, 0]);
  const r3 = addTorus(haloGroup, 1.28, 0.022, 0, 1.02, 0, prismMat, [Math.PI / 2 - 0.38, 0, 0]);
  r1.castShadow = false;
  r2.castShadow = false;
  r3.castShadow = false;

  const gems: THREE.Mesh[] = [];
  const gemPalette = [0xf43f5e, 0xfbbf24, 0x34d399, 0x38bdf8, 0xc084fc, 0xf472b6];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const gm = makeMat(gemPalette[i], {
      emissive: gemPalette[i],
      emissiveIntensity: 0.9,
      roughness: 0.15,
      metalness: 0.3,
    });
    const g = new THREE.Mesh(new THREE.OctahedronGeometry(0.08), gm);
    g.position.set(Math.cos(a) * 1.2, 0.65, Math.sin(a) * 1.2);
    haloGroup.add(g);
    gems.push(g);
  }

  return (t) => {
    haloGroup.rotation.y = t * 0.55;
    r2.rotation.y = t * 0.8;
    r3.rotation.y = -t * 0.8;
    gems.forEach((g, i) => {
      g.position.y = 0.65 + Math.sin(t * 2.5 + i * 1.05) * 0.25;
      g.rotation.y = t * 2.2;
      g.rotation.x = t * 1.3;
    });
  };
}

// ---------------------------------------------------------------------------
// Builder 0: 3D Voxel Furry Character Avatar
// ---------------------------------------------------------------------------

type AvatarEarArchetype =
  | 'human_side'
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

const SPECIES_EAR_ARCHETYPE: Readonly<Record<CharacterSpecies, AvatarEarArchetype>> = {
  human: 'human_side',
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

type AvatarTailArchetype =
  | 'backpack'
  | 'bushy'
  | 'cat_long'
  | 'shiba_curl'
  | 'dragon_spade'
  | 'puff'
  | 'raccoon_ringed'
  | 'otter_paddle'
  | 'owl_feathers';

const SPECIES_TAIL_ARCHETYPE: Readonly<Record<CharacterSpecies, AvatarTailArchetype>> = {
  human: 'backpack',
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

function resolveAvatarColor(raw: string | undefined, fallback: string): string {
  if (!raw || raw === 'native') return fallback;
  return raw;
}

function buildAvatarFigurine(character: CharacterConfig): FigurineBuildResult {
  const root = new THREE.Group();
  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);

  const isFurry = character.species !== 'human';
  const furMat = makeMat(resolveAvatarColor(character.hairColor, '#ea580c'), { roughness: 0.62 });
  const skinMat = makeMat(resolveAvatarColor(character.skinColor, '#fed7aa'), { roughness: 0.6 });
  const outfitMat = makeMat(resolveAvatarColor(character.outfitColor, '#f59e0b'), { roughness: 0.55 });
  const pantsMat = makeMat(resolveAvatarColor(character.pantsColor, '#1e3a8a'), { roughness: 0.65 });
  const darkMat = makeMat(0x27272a, { roughness: 0.45 });
  const whiteMat = makeMat(0xfffbeb, { roughness: 0.5 });
  const goldMat = makeMat(0xfbbf24, { roughness: 0.25, metalness: 0.72 });

  // Feet & Legs
  addBox(bodyRoot, 0.25, 0.14, 0.34, -0.17, 0.07, 0.04, darkMat);
  addBox(bodyRoot, 0.25, 0.14, 0.34, 0.17, 0.07, 0.04, darkMat);
  addBox(bodyRoot, 0.24, 0.34, 0.24, -0.17, 0.3, 0, pantsMat);
  addBox(bodyRoot, 0.24, 0.34, 0.24, 0.17, 0.3, 0, pantsMat);

  // Torso
  addBox(bodyRoot, 0.66, 0.66, 0.42, 0, 0.78, 0, outfitMat);

  // Outfit style flourishes
  if (character.outfitStyle === 'hoodie') {
    addBox(bodyRoot, 0.42, 0.22, 0.06, 0, 0.62, 0.22, whiteMat);
    addBox(bodyRoot, 0.05, 0.2, 0.04, -0.1, 0.94, 0.22, whiteMat);
    addBox(bodyRoot, 0.05, 0.2, 0.04, 0.1, 0.94, 0.22, whiteMat);
    addBox(bodyRoot, 0.56, 0.14, 0.18, 0, 1.07, -0.2, outfitMat);
  } else if (character.outfitStyle === 'overalls') {
    addBox(bodyRoot, 0.56, 0.32, 0.45, 0, 0.64, 0.01, pantsMat);
    addBox(bodyRoot, 0.1, 0.34, 0.45, -0.18, 0.94, 0.01, pantsMat);
    addBox(bodyRoot, 0.1, 0.34, 0.45, 0.18, 0.94, 0.01, pantsMat);
    addBox(bodyRoot, 0.07, 0.07, 0.05, -0.18, 0.82, 0.23, goldMat);
    addBox(bodyRoot, 0.07, 0.07, 0.05, 0.18, 0.82, 0.23, goldMat);
  } else if (character.outfitStyle === 'cloak') {
    addBox(bodyRoot, 0.74, 0.72, 0.12, 0, 0.76, -0.24, outfitMat, [0.14, 0, 0]);
    addBox(bodyRoot, 0.14, 0.1, 0.08, 0, 1.03, 0.22, goldMat);
  } else if (character.outfitStyle === 'cyber') {
    const cyanMat = makeMat(0x22d3ee, { emissive: 0x06b6d4, emissiveIntensity: 1.1 });
    addBox(bodyRoot, 0.22, 0.16, 0.06, 0, 0.86, 0.22, cyanMat);
    addBox(bodyRoot, 0.68, 0.05, 0.44, 0, 0.56, 0, cyanMat);
  } else if (character.outfitStyle === 'plaid') {
    addBox(bodyRoot, 0.68, 0.07, 0.44, 0, 0.86, 0, darkMat);
    addBox(bodyRoot, 0.68, 0.07, 0.44, 0, 0.66, 0, darkMat);
    addBox(bodyRoot, 0.08, 0.66, 0.44, 0, 0.78, 0, darkMat);
  } else {
    // Sweater collar
    addBox(bodyRoot, 0.44, 0.1, 0.44, 0, 1.09, 0, whiteMat);
  }

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.44, 1.0, 0);
  addBox(leftArm, 0.2, 0.46, 0.22, 0, -0.18, 0, outfitMat);
  addBox(leftArm, 0.18, 0.14, 0.18, 0, -0.44, 0, isFurry ? furMat : skinMat);
  bodyRoot.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.44, 1.0, 0);
  addBox(rightArm, 0.2, 0.46, 0.22, 0, -0.18, 0, outfitMat);
  addBox(rightArm, 0.18, 0.14, 0.18, 0, -0.44, 0, isFurry ? furMat : skinMat);
  bodyRoot.add(rightArm);

  // Head Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.54, 0);
  bodyRoot.add(headGroup);

  const headBaseMat = isFurry ? furMat : skinMat;
  addBox(headGroup, 0.84, 0.76, 0.78, 0, 0, 0, headBaseMat);

  if (isFurry) {
    // Fluffy cheeks & muzzle
    addBox(headGroup, 0.94, 0.28, 0.56, 0, -0.12, 0.04, furMat);
    addBox(headGroup, 0.44, 0.25, 0.22, 0, -0.16, 0.4, skinMat);
    addBox(headGroup, 0.12, 0.08, 0.06, 0, -0.09, 0.51, darkMat);
    // Cute head tuft
    addBox(headGroup, 0.22, 0.12, 0.18, 0, 0.42, 0.16, furMat, [0.2, 0, -0.12]);
  } else {
    // Human voxel hair cap & bangs
    addBox(headGroup, 0.88, 0.24, 0.84, 0, 0.34, -0.02, furMat);
    addBox(headGroup, 0.88, 0.6, 0.22, 0, 0.08, -0.34, furMat);
    addBox(headGroup, 0.22, 0.14, 0.1, -0.26, 0.22, 0.41, furMat);
    addBox(headGroup, 0.26, 0.18, 0.1, 0.05, 0.24, 0.41, furMat);
    addBox(headGroup, 0.2, 0.14, 0.1, 0.31, 0.22, 0.41, furMat);
    if (character.hairStyle === 'ahoge') {
      addBox(headGroup, 0.08, 0.26, 0.08, 0.04, 0.54, 0.06, furMat, [0, 0, -0.35]);
    } else if (character.hairStyle === 'twintails') {
      addBox(headGroup, 0.18, 0.58, 0.2, -0.52, -0.04, -0.1, furMat, [0, 0, 0.15]);
      addBox(headGroup, 0.18, 0.58, 0.2, 0.52, -0.04, -0.1, furMat, [0, 0, -0.15]);
    } else if (character.hairStyle === 'bob') {
      addBox(headGroup, 0.14, 0.48, 0.5, -0.45, -0.05, -0.08, furMat);
      addBox(headGroup, 0.14, 0.48, 0.5, 0.45, -0.05, -0.08, furMat);
    }
  }

  addCuteEyes(headGroup, 0.03, 0.4, 0.21, true);

  // Species Ears (exhaustive across all 25 CharacterSpecies)
  const earGroup = new THREE.Group();
  headGroup.add(earGroup);
  const earArchetype = SPECIES_EAR_ARCHETYPE[character.species];

  switch (earArchetype) {
    case 'human_side': {
      for (const side of [-1, 1]) {
        addBox(earGroup, 0.1, 0.2, 0.12, side * 0.45, -0.02, -0.02, skinMat);
      }
      break;
    }
    case 'fox_tall': {
      const tipMat = character.species === 'cuicuisha' ? makeMat(0x1e3a8a, { roughness: 0.5 }) : darkMat;
      const earH = 0.42;
      for (const side of [-1, 1]) {
        const ear = new THREE.Group();
        ear.position.set(side * 0.28, 0.38, 0.04);
        ear.rotation.z = -side * 0.18;
        addBox(ear, 0.24, earH * 0.55, 0.16, 0, earH * 0.25, 0, furMat);
        addBox(ear, 0.15, earH * 0.45, 0.13, 0, earH * 0.65, 0, tipMat);
        addBox(ear, 0.12, earH * 0.42, 0.05, 0, earH * 0.26, 0.07, skinMat);
        earGroup.add(ear);
      }
      break;
    }
    case 'wolf_erect': {
      const earH = 0.38;
      for (const side of [-1, 1]) {
        const ear = new THREE.Group();
        ear.position.set(side * 0.28, 0.38, 0.04);
        ear.rotation.z = -side * 0.15;
        addBox(ear, 0.24, earH * 0.56, 0.16, 0, earH * 0.26, 0, furMat);
        addBox(ear, 0.14, earH * 0.44, 0.13, 0, earH * 0.66, 0, furMat);
        addBox(ear, 0.12, earH * 0.42, 0.05, 0, earH * 0.26, 0.07, skinMat);
        earGroup.add(ear);
      }
      break;
    }
    case 'dragon_wolf': {
      const hornMat = makeMat(0x38bdf8, { metalness: 0.45, roughness: 0.3 });
      for (const side of [-1, 1]) {
        const ear = new THREE.Group();
        ear.position.set(side * 0.32, 0.36, 0.04);
        ear.rotation.z = -side * 0.24;
        addBox(ear, 0.22, 0.24, 0.14, 0, 0.12, 0, furMat);
        addBox(ear, 0.13, 0.15, 0.11, 0, 0.28, 0, furMat);
        addBox(ear, 0.11, 0.16, 0.04, 0, 0.12, 0.06, skinMat);
        earGroup.add(ear);

        const horn = new THREE.Group();
        horn.position.set(side * 0.18, 0.4, -0.04);
        horn.rotation.z = -side * 0.22;
        horn.rotation.x = -0.22;
        addBox(horn, 0.11, 0.24, 0.11, 0, 0.12, 0, hornMat);
        addBox(horn, 0.08, 0.18, 0.08, side * 0.03, 0.3, -0.02, goldMat);
        earGroup.add(horn);
      }
      break;
    }
    case 'cat_perky': {
      for (const side of [-1, 1]) {
        const ear = new THREE.Group();
        ear.position.set(side * 0.28, 0.38, 0.06);
        ear.rotation.z = -side * 0.22;
        addBox(ear, 0.24, 0.22, 0.14, 0, 0.1, 0, furMat);
        addBox(ear, 0.14, 0.12, 0.12, 0, 0.24, 0, furMat);
        addBox(ear, 0.12, 0.14, 0.04, 0, 0.1, 0.07, skinMat);
        earGroup.add(ear);
      }
      break;
    }
    case 'corgi_big': {
      const innerPink = makeMat(0xfda4af, { roughness: 0.55 });
      for (const side of [-1, 1]) {
        const ear = new THREE.Group();
        ear.position.set(side * 0.32, 0.36, 0.02);
        ear.rotation.z = -side * 0.28;
        addBox(ear, 0.28, 0.32, 0.14, 0, 0.16, 0, furMat);
        addBox(ear, 0.2, 0.16, 0.12, 0, 0.36, 0, furMat);
        addBox(ear, 0.15, 0.24, 0.04, 0, 0.18, 0.07, innerPink);
        earGroup.add(ear);
      }
      break;
    }
    case 'shiba_tri': {
      for (const side of [-1, 1]) {
        const ear = new THREE.Group();
        ear.position.set(side * 0.29, 0.38, 0.06);
        ear.rotation.z = -side * 0.2;
        ear.rotation.x = 0.12;
        addBox(ear, 0.24, 0.22, 0.14, 0, 0.11, 0, furMat);
        addBox(ear, 0.15, 0.14, 0.12, 0, 0.26, 0, furMat);
        addBox(ear, 0.12, 0.16, 0.04, 0, 0.12, 0.07, skinMat);
        earGroup.add(ear);
      }
      break;
    }
    case 'bunny_long': {
      for (const side of [-1, 1]) {
        const ear = new THREE.Group();
        ear.position.set(side * 0.22, 0.38, 0.02);
        ear.rotation.z = side === 1 ? -0.22 : 0.08;
        ear.rotation.x = side === 1 ? 0.16 : 0;
        addBox(ear, 0.2, 0.62, 0.14, 0, 0.31, 0, furMat);
        addBox(ear, 0.1, 0.46, 0.04, 0, 0.3, 0.07, skinMat);
        earGroup.add(ear);
      }
      break;
    }
    case 'bear_round': {
      for (const side of [-1, 1]) {
        addBox(earGroup, 0.26, 0.24, 0.16, side * 0.36, 0.36, 0, furMat);
        addBox(earGroup, 0.14, 0.14, 0.05, side * 0.36, 0.36, 0.08, skinMat);
      }
      break;
    }
    case 'panda_round': {
      const isRamian = character.species === 'ramian';
      const earMat = isRamian ? makeMat(0x1e3a8a, { roughness: 0.55 }) : makeMat(0x1e293b);
      const innerEarMat = isRamian ? makeMat(0x60a5fa, { roughness: 0.55 }) : makeMat(0x334155);
      for (const side of [-1, 1]) {
        addBox(earGroup, 0.26, 0.24, 0.16, side * 0.36, 0.36, 0, earMat);
        addBox(earGroup, 0.14, 0.14, 0.05, side * 0.36, 0.36, 0.08, innerEarMat);
      }
      break;
    }
    case 'bigcat_round': {
      const rimMat = character.species === 'panther' ? makeMat(0x334155, { roughness: 0.48 }) : darkMat;
      for (const side of [-1, 1]) {
        const ear = new THREE.Group();
        ear.position.set(side * 0.33, 0.36, 0.03);
        ear.rotation.z = -side * 0.18;
        addBox(ear, 0.25, 0.22, 0.15, 0, 0.08, 0, furMat);
        addBox(ear, 0.22, 0.07, 0.16, 0, 0.19, -0.01, rimMat);
        addBox(ear, 0.13, 0.13, 0.04, 0, 0.08, 0.07, skinMat);
        earGroup.add(ear);
      }
      break;
    }
    case 'raccoon_rim': {
      for (const side of [-1, 1]) {
        const ear = new THREE.Group();
        ear.position.set(side * 0.31, 0.36, 0.04);
        ear.rotation.z = -side * 0.2;
        addBox(ear, 0.24, 0.24, 0.14, 0, 0.1, 0, darkMat);
        addBox(ear, 0.26, 0.06, 0.15, 0, 0.22, 0, whiteMat);
        addBox(ear, 0.12, 0.14, 0.04, 0, 0.1, 0.07, skinMat);
        earGroup.add(ear);
      }
      break;
    }
    case 'otter_side': {
      for (const side of [-1, 1]) {
        addBox(earGroup, 0.18, 0.18, 0.14, side * 0.42, 0.22, 0, furMat);
        addBox(earGroup, 0.1, 0.1, 0.05, side * 0.42, 0.22, 0.07, skinMat);
      }
      break;
    }
    case 'dragon_horns': {
      const hornMat =
        character.species === 'lingxun'
          ? makeMat(0xfacc15, { metalness: 0.45, roughness: 0.28 })
          : makeMat(0xf59e0b, { metalness: 0.35, roughness: 0.35 });
      for (const side of [-1, 1]) {
        const horn = new THREE.Group();
        horn.position.set(side * 0.24, 0.38, 0.02);
        horn.rotation.z = -side * 0.32;
        addBox(horn, 0.14, 0.26, 0.14, 0, 0.13, 0, hornMat);
        addBox(horn, 0.1, 0.2, 0.1, side * 0.04, 0.32, -0.02, goldMat);
        earGroup.add(horn);
        // Pointed side dragon fin-ears
        addBox(earGroup, 0.24, 0.11, 0.1, side * 0.44, 0.14, -0.02, furMat, [0, 0, side * 0.28]);
        addBox(earGroup, 0.16, 0.07, 0.06, side * 0.48, 0.14, 0.02, skinMat, [0, 0, side * 0.28]);
      }
      break;
    }
    case 'frost_beast': {
      const crystalMat = makeMat(0x7dd3fc, {
        emissive: 0x0284c7,
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.3,
      });
      for (const side of [-1, 1]) {
        const horn = new THREE.Group();
        horn.position.set(side * 0.2, 0.4, 0.02);
        horn.rotation.z = -side * 0.24;
        horn.rotation.x = -0.18;
        addBox(horn, 0.12, 0.26, 0.12, 0, 0.13, 0, crystalMat);
        addBox(horn, 0.08, 0.2, 0.08, side * 0.03, 0.32, -0.02, whiteMat);
        earGroup.add(horn);
        // Swept frost-beast side ears
        addBox(earGroup, 0.3, 0.14, 0.12, side * 0.44, 0.2, -0.02, furMat, [0, 0, side * 0.24]);
        addBox(earGroup, 0.2, 0.08, 0.05, side * 0.46, 0.2, 0.04, crystalMat, [0, 0, side * 0.24]);
      }
      break;
    }
    case 'deer_antlers': {
      const antlerMat = makeMat(0x92400e, { roughness: 0.7 });
      for (const side of [-1, 1]) {
        const antler = new THREE.Group();
        antler.position.set(side * 0.24, 0.4, 0.02);
        addBox(antler, 0.08, 0.48, 0.08, 0, 0.24, 0, antlerMat, [0, 0, -side * 0.16]);
        addBox(antler, 0.07, 0.24, 0.07, side * 0.14, 0.32, 0, antlerMat, [0, 0, -side * 0.55]);
        addBox(antler, 0.18, 0.12, 0.08, side * 0.22, -0.08, 0, furMat, [0, 0, -side * 0.2]);
        earGroup.add(antler);
      }
      break;
    }
    case 'owl_tufts': {
      const tuftAccent = makeMat(0xf59e0b, { roughness: 0.5 });
      for (const side of [-1, 1]) {
        const tuft = new THREE.Group();
        tuft.position.set(side * 0.3, 0.37, 0.06);
        tuft.rotation.z = -side * 0.42;
        addBox(tuft, 0.22, 0.26, 0.14, 0, 0.12, 0, furMat);
        addBox(tuft, 0.12, 0.18, 0.1, side * 0.04, 0.24, 0.02, skinMat);
        earGroup.add(tuft);
      }
      // Subtle owl beak on front face
      addBox(headGroup, 0.14, 0.12, 0.12, 0, -0.08, 0.48, tuftAccent);
      break;
    }
  }

  // Accessories
  if (character.accessory === 'crown') {
    addBox(headGroup, 0.36, 0.12, 0.32, 0, 0.45, 0.06, goldMat);
    addBox(headGroup, 0.08, 0.14, 0.08, -0.14, 0.56, 0.16, goldMat);
    addBox(headGroup, 0.09, 0.18, 0.09, 0, 0.58, 0.16, goldMat);
    addBox(headGroup, 0.08, 0.14, 0.08, 0.14, 0.56, 0.16, goldMat);
    addBox(headGroup, 0.07, 0.07, 0.05, 0, 0.46, 0.23, makeMat(0xf43f5e, { emissive: 0xe11d48, emissiveIntensity: 0.7 }));
  } else if (character.accessory === 'glasses') {
    const frameMat = makeMat(0x1e293b, { metalness: 0.6, roughness: 0.25 });
    const lensMat = makeMat(0xbae6fd, { transparent: true, opacity: 0.45, roughness: 0.1 });
    for (const side of [-1, 1]) {
      addBox(headGroup, 0.26, 0.18, 0.05, side * 0.21, 0.03, 0.43, frameMat);
      addBox(headGroup, 0.2, 0.12, 0.06, side * 0.21, 0.03, 0.43, lensMat);
    }
    addBox(headGroup, 0.18, 0.04, 0.05, 0, 0.04, 0.43, frameMat);
  } else if (character.accessory === 'goggles') {
    const frameMat = makeMat(0x0f172a, { metalness: 0.6, roughness: 0.25 });
    const visorMat = makeMat(0x22d3ee, { emissive: 0x06b6d4, emissiveIntensity: 0.65, roughness: 0.15 });
    for (const side of [-1, 1]) {
      addBox(headGroup, 0.28, 0.19, 0.08, side * 0.2, 0.04, 0.44, frameMat);
      addBox(headGroup, 0.22, 0.13, 0.09, side * 0.2, 0.04, 0.44, visorMat);
    }
    addBox(headGroup, 0.16, 0.06, 0.07, 0, 0.04, 0.44, frameMat);
  } else if (character.accessory === 'bow') {
    const bowMat = makeMat(0xf43f5e, { roughness: 0.4 });
    addBox(headGroup, 0.18, 0.14, 0.08, 0.22, 0.42, 0.26, bowMat, [0, 0, 0.22]);
    addBox(headGroup, 0.18, 0.14, 0.08, 0.36, 0.38, 0.26, bowMat, [0, 0, -0.22]);
    addBox(headGroup, 0.09, 0.09, 0.1, 0.29, 0.4, 0.27, makeMat(0xfda4af));
  } else if (character.accessory === 'headphones' || character.accessory === 'catphones') {
    const isCatHp = character.accessory === 'catphones';
    const hpMat = makeMat(isCatHp ? 0x1e293b : 0x38bdf8, { metalness: 0.4, roughness: 0.3 });
    const glowMat = makeMat(0xf472b6, { emissive: 0xec4899, emissiveIntensity: 0.65 });
    addTorus(headGroup, 0.48, 0.045, 0, 0.04, 0, hpMat, [0, 0, 0], Math.PI);
    addBox(headGroup, 0.12, 0.28, 0.24, -0.48, 0.02, 0, isCatHp ? makeMat(0x22d3ee, { emissive: 0x06b6d4, emissiveIntensity: 0.5 }) : hpMat);
    addBox(headGroup, 0.12, 0.28, 0.24, 0.48, 0.02, 0, isCatHp ? makeMat(0x22d3ee, { emissive: 0x06b6d4, emissiveIntensity: 0.5 }) : hpMat);
    if (isCatHp) {
      for (const side of [-1, 1]) {
        addBox(headGroup, 0.14, 0.16, 0.08, side * 0.28, 0.5, 0, hpMat);
        addBox(headGroup, 0.08, 0.1, 0.09, side * 0.28, 0.5, 0.01, glowMat);
      }
    }
  } else if (character.accessory === 'scarf') {
    const scarfMat = makeMat(0xdc2626, { roughness: 0.7 });
    addBox(headGroup, 0.62, 0.14, 0.56, 0, -0.4, 0.02, scarfMat);
    addBox(headGroup, 0.16, 0.34, 0.08, 0.18, -0.58, 0.28, scarfMat);
  } else if (character.accessory === 'wings') {
    const wingMat = makeMat(0xf8fafc, { emissive: 0xe0f2fe, emissiveIntensity: 0.25 });
    for (const side of [-1, 1]) {
      addBox(bodyRoot, 0.42, 0.24, 0.08, side * 0.48, 0.92, -0.22, wingMat, [0, -side * 0.25, side * 0.18]);
      addBox(bodyRoot, 0.3, 0.18, 0.08, side * 0.42, 0.74, -0.22, makeMat(0xbae6fd), [0, -side * 0.25, side * 0.1]);
    }
  } else if (character.accessory === 'wizardHat') {
    const hatMat = makeMat(0x312e81, { roughness: 0.65 });
    addCyl(headGroup, 0.62, 0.66, 0.07, 12, 0, 0.42, 0, hatMat);
    addCyl(headGroup, 0.05, 0.38, 0.66, 10, 0, 0.76, -0.04, hatMat, [-0.14, 0, 0.08]);
    addTorus(headGroup, 0.37, 0.035, 0, 0.47, 0, goldMat, [Math.PI / 2, 0, 0]);
  } else if (character.accessory === 'flower') {
    const petalMat = makeMat(0xfde047, { emissive: 0xf59e0b, emissiveIntensity: 0.25 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      addBox(headGroup, 0.1, 0.06, 0.1, 0.22 + Math.cos(a) * 0.09, 0.44, 0.18 + Math.sin(a) * 0.09, petalMat);
    }
    addBox(headGroup, 0.09, 0.08, 0.09, 0.22, 0.45, 0.18, makeMat(0xf97316));
  }

  // Fluffy Wagging Tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.56, -0.22);
  bodyRoot.add(tailPivot);

  const tailArchetype = SPECIES_TAIL_ARCHETYPE[character.species];

  switch (tailArchetype) {
    case 'bushy': {
      addBox(tailPivot, 0.3, 0.3, 0.48, 0, 0.06, -0.24, furMat, [0.35, 0, 0]);
      addBox(tailPivot, 0.34, 0.34, 0.34, 0, 0.24, -0.52, whiteMat, [0.55, 0, 0]);
      break;
    }
    case 'cat_long': {
      addBox(tailPivot, 0.14, 0.14, 0.42, 0, 0.06, -0.2, furMat, [0.35, 0, 0]);
      addBox(tailPivot, 0.13, 0.34, 0.13, 0, 0.26, -0.4, furMat, [-0.2, 0, 0]);
      break;
    }
    case 'shiba_curl': {
      addTorus(tailPivot, 0.16, 0.08, 0, 0.16, -0.18, furMat, [0, Math.PI / 2, 0], Math.PI * 1.5);
      break;
    }
    case 'dragon_spade': {
      const tipMat =
        character.species === 'xiaoyu'
          ? makeMat(0x7dd3fc, { emissive: 0x0284c7, emissiveIntensity: 0.4 })
          : goldMat;
      addBox(tailPivot, 0.18, 0.18, 0.52, 0, 0.06, -0.26, furMat, [0.25, 0, 0]);
      addBox(tailPivot, 0.22, 0.22, 0.22, 0, 0.18, -0.54, tipMat, [0.4, 0, 0]);
      break;
    }
    case 'puff': {
      const puffMat =
        character.species === 'bunny' || character.species === 'deer' || character.species === 'corgi'
          ? whiteMat
          : character.species === 'panda'
            ? makeMat(0x1e293b)
            : character.species === 'ramian'
              ? makeMat(0x1e3a8a)
              : furMat;
      addSphere(tailPivot, 0.2, 0, 0.04, -0.14, puffMat);
      break;
    }
    case 'raccoon_ringed': {
      addBox(tailPivot, 0.26, 0.26, 0.22, 0, 0.05, -0.14, furMat, [0.28, 0, 0]);
      addBox(tailPivot, 0.27, 0.27, 0.14, 0, 0.12, -0.32, darkMat, [0.35, 0, 0]);
      addBox(tailPivot, 0.26, 0.26, 0.14, 0, 0.18, -0.46, furMat, [0.42, 0, 0]);
      addBox(tailPivot, 0.22, 0.22, 0.14, 0, 0.24, -0.58, darkMat, [0.45, 0, 0]);
      break;
    }
    case 'otter_paddle': {
      addBox(tailPivot, 0.22, 0.14, 0.54, 0, 0.02, -0.26, furMat, [0.18, 0, 0]);
      addBox(tailPivot, 0.18, 0.1, 0.24, 0, 0.08, -0.56, skinMat, [0.22, 0, 0]);
      break;
    }
    case 'owl_feathers': {
      addBox(tailPivot, 0.34, 0.1, 0.26, 0, 0.04, -0.14, furMat, [-0.35, 0, 0]);
      addBox(tailPivot, 0.24, 0.08, 0.2, 0, 0.02, -0.28, skinMat, [-0.42, 0, 0]);
      break;
    }
    case 'backpack': {
      // Cozy traveler mini backpack for human
      addBox(tailPivot, 0.44, 0.44, 0.2, 0, 0.22, -0.06, makeMat(0x92400e));
      addBox(tailPivot, 0.46, 0.1, 0.22, 0, 0.38, -0.06, goldMat);
      break;
    }
  }

  const animateHalo = addRarityHalo(root, 'avatar');

  return {
    group: root,
    animate: (t) => {
      bodyRoot.position.y = Math.sin(t * 2.4) * 0.045;
      headGroup.rotation.z = Math.sin(t * 1.6) * 0.04;
      leftArm.rotation.x = Math.sin(t * 2.4) * 0.12;
      rightArm.rotation.x = -Math.sin(t * 2.4) * 0.12;
      if (isFurry) {
        tailPivot.rotation.y = Math.sin(t * 5.2) * 0.34;
        earGroup.rotation.x = Math.sin(t * 3.1) * 0.05;
      }
      animateHalo(t);
    },
  };
}

// ---------------------------------------------------------------------------
// Builder 1: Mysterious Locked Crystal Silhouette (Unowned Gacha)
// ---------------------------------------------------------------------------

function buildLockedCrystalFigurine(rarity: RarityTier): FigurineBuildResult {
  const root = new THREE.Group();
  const crystalGroup = new THREE.Group();
  root.add(crystalGroup);

  const rarityColor = new THREE.Color(TOWN_RARITY_META[rarity].color);
  const darkFrostMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e1b2e,
    emissive: rarityColor,
    emissiveIntensity: 0.24,
    roughness: 0.22,
    metalness: 0.2,
    transparent: true,
    opacity: 0.78,
    clearcoat: 0.85,
    clearcoatRoughness: 0.15,
  });
  const coreMat = makeMat(rarityColor, {
    emissive: rarityColor,
    emissiveIntensity: 0.9,
    transparent: true,
    opacity: 0.75,
  });

  // Main faceted crystal spire
  const mainCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), darkFrostMat);
  mainCrystal.position.set(0, 1.08, 0);
  mainCrystal.scale.set(0.95, 1.38, 0.95);
  mainCrystal.castShadow = true;
  crystalGroup.add(mainCrystal);

  // Inner mystery "?" voxel glyph
  const qGroup = new THREE.Group();
  qGroup.position.set(0, 1.1, 0);
  addBox(qGroup, 0.28, 0.09, 0.09, 0, 0.26, 0, coreMat);
  addBox(qGroup, 0.09, 0.16, 0.09, 0.1, 0.14, 0, coreMat);
  addBox(qGroup, 0.16, 0.09, 0.09, 0.04, 0.04, 0, coreMat);
  addBox(qGroup, 0.09, 0.12, 0.09, 0, -0.05, 0, coreMat);
  addBox(qGroup, 0.1, 0.1, 0.1, 0, -0.24, 0, coreMat);
  crystalGroup.add(qGroup);

  // Orbiting frosted shards
  const shards: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), darkFrostMat);
    shard.position.set(Math.cos(a) * 0.95, 0.85 + (i % 3) * 0.25, Math.sin(a) * 0.95);
    shard.scale.set(0.7, 1.4, 0.7);
    root.add(shard);
    shards.push(shard);
  }

  return {
    group: root,
    animate: (t) => {
      crystalGroup.position.y = Math.sin(t * 2.1) * 0.08;
      mainCrystal.rotation.y = t * 0.4;
      qGroup.rotation.y = -t * 0.8;
      darkFrostMat.emissiveIntensity = 0.2 + Math.sin(t * 3.2) * 0.12;
      shards.forEach((s, i) => {
        const a = t * 0.75 + (i / shards.length) * Math.PI * 2;
        s.position.set(
          Math.cos(a) * 0.96,
          0.95 + Math.sin(t * 2.4 + i) * 0.22,
          Math.sin(a) * 0.96
        );
        s.rotation.y = t * 1.5;
      });
    },
  };
}

// ---------------------------------------------------------------------------
// Builder 2: All 16 Distinct Owned Gacha Collectibles
// ---------------------------------------------------------------------------

function buildGachaFigurine(item: GachaItemDef): FigurineBuildResult {
  const root = new THREE.Group();
  const main = new THREE.Group();
  root.add(main);

  let customAnimate: (t: number, dt: number) => void = (t) => {
    main.position.y = Math.sin(t * 2.2) * 0.04;
  };

  switch (item.id) {
    // 1. 樱花温泉小鸭
    case 'sakura_onsen_duck': {
      const woodMat = makeMat(0x92400e, { roughness: 0.7 });
      const waterMat = makeMat(0x38bdf8, {
        emissive: 0x0284c7,
        emissiveIntensity: 0.35,
        roughness: 0.15,
        transparent: true,
        opacity: 0.85,
      });
      const duckMat = makeMat(0xfacc15, { roughness: 0.45 });
      const billMat = makeMat(0xf97316, { roughness: 0.4 });
      const petalMat = makeMat(0xf9a8d4, { emissive: 0xf472b6, emissiveIntensity: 0.25 });

      // Mini hinoki tub base & rippling hot spring water
      addCyl(root, 0.92, 0.84, 0.28, 16, 0, 0.14, 0, woodMat);
      addCyl(root, 0.84, 0.84, 0.06, 16, 0, 0.27, 0, waterMat);
      addTorus(root, 0.89, 0.04, 0, 0.27, 0, makeMat(0xd97706, { metalness: 0.5 }), [Math.PI / 2, 0, 0]);

      // Plump voxel bath duck
      const duck = new THREE.Group();
      duck.position.set(0, 0.26, 0);
      addBox(duck, 0.82, 0.54, 0.96, 0, 0.28, -0.04, duckMat);
      addBox(duck, 0.94, 0.26, 0.54, 0, 0.3, -0.06, duckMat); // wings
      addBox(duck, 0.28, 0.24, 0.24, 0, 0.5, -0.52, duckMat, [0.45, 0, 0]); // tail
      addBox(duck, 0.62, 0.56, 0.6, 0, 0.78, 0.2, duckMat); // head
      addBox(duck, 0.32, 0.13, 0.22, 0, 0.71, 0.56, billMat); // bill
      addCuteEyes(duck, 0.82, 0.51, 0.17, true);

      // Sakura blossom perched on head
      const flower = new THREE.Group();
      flower.position.set(0.06, 1.1, 0.22);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        addBox(flower, 0.14, 0.05, 0.16, Math.cos(a) * 0.13, 0, Math.sin(a) * 0.13, petalMat, [0, -a, 0]);
      }
      addBox(flower, 0.09, 0.07, 0.09, 0, 0.02, 0, makeMat(0xfef08a, { emissive: 0xfacc15, emissiveIntensity: 0.4 }));
      duck.add(flower);
      main.add(duck);

      customAnimate = (t) => {
        duck.position.y = 0.26 + Math.sin(t * 2.8) * 0.05;
        duck.rotation.z = Math.sin(t * 2.1) * 0.05;
        flower.rotation.y = t * 0.8;
      };
      break;
    }

    // 2. 宇治抹茶猫杯
    case 'uji_matcha_cat_mug': {
      const ceramicMat = makeMat(0xfefce8, { roughness: 0.25, metalness: 0.05 });
      const matchaMat = makeMat(0x65a30d, { emissive: 0x3f6212, emissiveIntensity: 0.25, roughness: 0.3 });
      const foamMat = makeMat(0xecfccb, { roughness: 0.5 });
      const earInnerMat = makeMat(0xf9a8d4, { roughness: 0.45 });
      const whiskerMat = makeMat(0x3f2314);
      const steamMat = makeMat(0xffffff, { transparent: true, opacity: 0.48, emissive: 0xfef9c3, emissiveIntensity: 0.25 });

      addCyl(main, 0.62, 0.54, 1.05, 16, 0, 0.54, 0, ceramicMat);
      addCyl(main, 0.54, 0.54, 0.06, 16, 0, 1.04, 0, matchaMat);
      // Matcha swirl latte art
      addTorus(main, 0.24, 0.04, 0, 1.08, 0, foamMat, [Math.PI / 2, 0, 0]);
      addSphere(main, 0.09, 0, 1.09, 0, foamMat);
      // C-handle
      addTorus(main, 0.3, 0.075, 0.62, 0.56, 0, ceramicMat, [0, 0, -Math.PI / 2], Math.PI);
      // Cat ears on mug rim
      for (const side of [-1, 1]) {
        addBox(main, 0.22, 0.24, 0.14, side * 0.36, 1.15, 0.08, ceramicMat, [0, 0, -side * 0.22]);
        addBox(main, 0.11, 0.14, 0.05, side * 0.36, 1.14, 0.15, earInnerMat, [0, 0, -side * 0.22]);
      }
      // Cat face & whiskers on cup front
      addCuteEyes(main, 0.62, 0.58, 0.2, true);
      addBox(main, 0.08, 0.06, 0.04, 0, 0.53, 0.59, earInnerMat);
      for (const side of [-1, 1]) {
        addBox(main, 0.18, 0.025, 0.03, side * 0.35, 0.54, 0.55, whiskerMat, [0, -side * 0.35, side * 0.1]);
        addBox(main, 0.18, 0.025, 0.03, side * 0.35, 0.47, 0.55, whiskerMat, [0, -side * 0.35, -side * 0.08]);
      }
      // Rising steam puffs
      const steams: THREE.Mesh[] = [];
      for (let i = 0; i < 4; i++) {
        const puff = addBox(main, 0.14, 0.14, 0.14, (i - 1.5) * 0.14, 1.25 + i * 0.18, 0, steamMat);
        puff.castShadow = false;
        steams.push(puff);
      }

      customAnimate = (t) => {
        steams.forEach((s, i) => {
          const cycle = (t * 0.7 + i * 0.25) % 1;
          s.position.y = 1.15 + cycle * 0.72;
          s.position.x = Math.sin(t * 2 + i * 1.4) * 0.18;
          const sc = Math.sin(cycle * Math.PI) * 1.15;
          s.scale.setScalar(Math.max(0.01, sc));
        });
      };
      break;
    }

    // 3. 福瑞鲷鱼烧挂坠
    case 'furry_taiyaki_charm': {
      const pastryMat = makeMat(0xd97706, { roughness: 0.65 });
      const crispMat = makeMat(0x92400e, { roughness: 0.7 });
      const beanMat = makeMat(0x7f1d1d, { roughness: 0.45 });
      const goldMat = makeMat(0xfbbf24, { metalness: 0.85, roughness: 0.2 });

      const fish = new THREE.Group();
      fish.position.set(0, 0.88, 0);
      // Plump taiyaki body
      addBox(fish, 1.05, 0.72, 0.34, -0.05, 0, 0, pastryMat);
      addBox(fish, 0.76, 0.88, 0.28, -0.05, 0, 0, pastryMat);
      // Tail fin
      addBox(fish, 0.38, 0.58, 0.18, 0.58, 0, 0, pastryMat, [0, 0, 0.1]);
      addBox(fish, 0.26, 0.36, 0.14, 0.74, 0.16, 0, pastryMat, [0, 0, -0.35]);
      addBox(fish, 0.26, 0.36, 0.14, 0.74, -0.16, 0, pastryMat, [0, 0, 0.35]);
      // Waffle scale pattern ridges
      for (let i = -2; i <= 2; i++) {
        addBox(fish, 0.05, 0.62, 0.37, i * 0.17 - 0.05, 0, 0, crispMat);
      }
      for (let j = -1; j <= 1; j++) {
        addBox(fish, 0.9, 0.05, 0.37, -0.05, j * 0.22, 0, crispMat);
      }
      // Peeking sweet red bean paste
      addBox(fish, 0.22, 0.26, 0.24, -0.56, -0.04, 0, beanMat);
      // Cute kawaii eyes on front face
      const eyeMat = makeMat(0x18181b);
      addBox(fish, 0.1, 0.1, 0.06, -0.32, 0.12, 0.18, eyeMat);
      addBox(fish, 0.1, 0.1, 0.06, -0.32, 0.12, -0.18, eyeMat);
      // Keyring charm loop & red bead
      addTorus(fish, 0.18, 0.035, 0, 0.62, 0, goldMat, [0, 0, 0]);
      addSphere(fish, 0.09, -0.18, 0.66, 0, makeMat(0xf43f5e, { roughness: 0.2 }));
      main.add(fish);

      customAnimate = (t) => {
        fish.position.y = 0.92 + Math.sin(t * 2.5) * 0.07;
        fish.rotation.z = Math.sin(t * 1.8) * 0.09;
      };
      break;
    }

    // 4. 森林站车票书签
    case 'forest_ticket_bookmark': {
      const cardMat = makeMat(0xfef3c7, { roughness: 0.6 });
      const forestMat = makeMat(0x15803d, { roughness: 0.55 });
      const goldMat = makeMat(0xfbbf24, { metalness: 0.7, roughness: 0.25 });
      const trainBlack = makeMat(0x1e293b, { roughness: 0.4 });
      const trainRed = makeMat(0xdc2626, { roughness: 0.45 });
      const tasselMat = makeMat(0xe11d48, { roughness: 0.55 });

      const ticket = new THREE.Group();
      ticket.position.set(0, 0.92, 0);
      ticket.rotation.z = -0.08;
      // Ticket card body
      addBox(ticket, 1.38, 0.84, 0.08, 0, 0, 0, cardMat);
      addBox(ticket, 1.28, 0.72, 0.09, 0, 0, 0, forestMat);
      addBox(ticket, 1.16, 0.58, 0.1, 0, 0, 0, cardMat);
      // Embossed 3D mini steam train silhouette
      addBox(ticket, 0.58, 0.26, 0.14, -0.06, -0.06, 0.04, trainBlack);
      addBox(ticket, 0.26, 0.34, 0.16, 0.24, 0.0, 0.04, trainRed);
      addCyl(ticket, 0.06, 0.05, 0.22, 8, -0.24, 0.15, 0.04, goldMat);
      addSphere(ticket, 0.08, -0.26, 0.32, 0.05, makeMat(0xffffff, { transparent: true, opacity: 0.85 }));
      for (const wx of [-0.26, -0.04, 0.22]) {
        addCyl(ticket, 0.09, 0.09, 0.08, 10, wx, -0.2, 0.09, goldMat, [Math.PI / 2, 0, 0]);
      }
      // Corner crimson bookmark tassel
      addTorus(ticket, 0.09, 0.025, 0.58, 0.34, 0.02, goldMat);
      addCyl(ticket, 0.04, 0.11, 0.44, 8, 0.62, 0.06, 0.02, tasselMat);
      main.add(ticket);

      customAnimate = (t) => {
        ticket.position.y = 0.94 + Math.sin(t * 2.1) * 0.06;
        ticket.rotation.z = -0.08 + Math.sin(t * 1.5) * 0.05;
      };
      break;
    }

    // 5. 像素胡萝卜抱枕
    case 'pixel_carrot_plush': {
      const orangeMat = makeMat(0xf97316, { roughness: 0.72 });
      const stripeMat = makeMat(0xea580c, { roughness: 0.75 });
      const leafMat = makeMat(0x22c55e, { roughness: 0.65 });
      const leafBright = makeMat(0x4ade80, { roughness: 0.65 });

      const carrot = new THREE.Group();
      // Stepped voxel plush carrot body
      addBox(carrot, 0.32, 0.22, 0.32, 0, 0.15, 0, orangeMat);
      addBox(carrot, 0.52, 0.28, 0.46, 0, 0.38, 0, orangeMat);
      addBox(carrot, 0.68, 0.34, 0.56, 0, 0.68, 0, orangeMat);
      addBox(carrot, 0.78, 0.36, 0.62, 0, 1.0, 0, orangeMat);
      addBox(carrot, 0.62, 0.18, 0.5, 0, 1.24, 0, orangeMat);
      // Seam stripes
      addBox(carrot, 0.72, 0.05, 0.59, 0, 0.66, 0, stripeMat);
      addBox(carrot, 0.56, 0.05, 0.49, 0, 0.4, 0, stripeMat);
      // Kawaii face
      addCuteEyes(carrot, 0.98, 0.32, 0.16, true);
      // Lush leafy crown
      addBox(carrot, 0.16, 0.48, 0.16, 0, 1.52, 0, leafMat);
      addBox(carrot, 0.15, 0.42, 0.15, -0.18, 1.46, 0.06, leafBright, [0.1, 0, 0.38]);
      addBox(carrot, 0.15, 0.42, 0.15, 0.18, 1.46, -0.06, leafBright, [-0.1, 0, -0.38]);
      addBox(carrot, 0.14, 0.36, 0.14, 0.04, 1.44, 0.18, leafMat, [0.35, 0, 0]);
      addBox(carrot, 0.14, 0.36, 0.14, -0.04, 1.44, -0.18, leafMat, [-0.35, 0, 0]);
      main.add(carrot);

      customAnimate = (t) => {
        carrot.position.y = Math.abs(Math.sin(t * 2.6)) * 0.07;
        carrot.rotation.z = Math.sin(t * 2.6) * 0.06;
      };
      break;
    }

    // 6. 柯基教官公仔
    case 'corgi_instructor_doll': {
      const tanMat = makeMat(0xd97706, { roughness: 0.6 });
      const whiteMat = makeMat(0xfffbeb, { roughness: 0.58 });
      const capMat = makeMat(0x1e3a8a, { roughness: 0.45 });
      const goldMat = makeMat(0xfbbf24, { metalness: 0.75, roughness: 0.2 });
      const silverMat = makeMat(0xe2e8f0, { metalness: 0.85, roughness: 0.18 });
      const redMat = makeMat(0xef4444);

      const corgi = new THREE.Group();
      // Short stubby legs
      for (const sx of [-0.26, 0.26]) {
        for (const sz of [-0.32, 0.32]) {
          addBox(corgi, 0.2, 0.24, 0.2, sx, 0.12, sz, whiteMat);
        }
      }
      // Iconic loaf body & fluffy white chest
      addBox(corgi, 0.74, 0.52, 0.98, 0, 0.48, -0.04, tanMat);
      addBox(corgi, 0.76, 0.24, 0.94, 0, 0.34, -0.02, whiteMat);
      addBox(corgi, 0.54, 0.38, 0.16, 0, 0.5, 0.44, whiteMat); // chest fluff
      // Cute peach-shaped corgi butt puff
      addSphere(corgi, 0.16, 0, 0.56, -0.54, whiteMat);

      // Head
      const head = new THREE.Group();
      head.position.set(0, 0.98, 0.34);
      addBox(head, 0.68, 0.58, 0.62, 0, 0, 0, tanMat);
      addBox(head, 0.42, 0.26, 0.22, 0, -0.11, 0.34, whiteMat); // muzzle
      addBox(head, 0.12, 0.08, 0.06, 0, -0.05, 0.46, makeMat(0x18181b));
      addCuteEyes(head, 0.04, 0.32, 0.18, true);
      // Big perky corgi ears
      for (const side of [-1, 1]) {
        addBox(head, 0.24, 0.36, 0.12, side * 0.28, 0.36, -0.02, tanMat, [0, 0, -side * 0.22]);
        addBox(head, 0.13, 0.24, 0.04, side * 0.28, 0.35, 0.05, makeMat(0xfda4af), [0, 0, -side * 0.22]);
      }
      // Instructor cap with gold emblem
      addBox(head, 0.52, 0.18, 0.48, 0, 0.38, 0.04, capMat);
      addBox(head, 0.54, 0.05, 0.24, 0, 0.29, 0.32, makeMat(0x0f172a));
      addBox(head, 0.12, 0.1, 0.05, 0, 0.4, 0.29, goldMat);
      corgi.add(head);

      // Red lanyard & shiny silver whistle
      addTorus(corgi, 0.24, 0.028, 0, 0.72, 0.34, redMat, [Math.PI / 2 + 0.4, 0, 0]);
      addBox(corgi, 0.12, 0.09, 0.2, 0, 0.54, 0.56, silverMat);
      main.add(corgi);

      customAnimate = (t) => {
        head.rotation.z = Math.sin(t * 2.8) * 0.07;
        corgi.position.y = Math.abs(Math.sin(t * 3.2)) * 0.04;
      };
      break;
    }

    // 7. 东东小狐狸手办
    case 'dongdong_fox_figure': {
      const foxOrange = makeMat(0xea580c, { roughness: 0.55 });
      const creamMat = makeMat(0xfff7ed, { roughness: 0.55 });
      const darkTip = makeMat(0x27272a, { roughness: 0.5 });
      const scarfMat = makeMat(0xdc2626, { roughness: 0.6 });
      const goldMat = makeMat(0xfbbf24, { metalness: 0.7, roughness: 0.25 });

      const fox = new THREE.Group();
      // Base mat
      addCyl(fox, 0.72, 0.78, 0.1, 14, 0, 0.05, 0, makeMat(0x78350f));
      // Seated fox body
      addBox(fox, 0.62, 0.62, 0.56, 0, 0.42, 0.02, foxOrange);
      addBox(fox, 0.42, 0.48, 0.12, 0, 0.42, 0.28, creamMat);
      // Paws
      addBox(fox, 0.18, 0.16, 0.28, -0.22, 0.18, 0.32, darkTip);
      addBox(fox, 0.18, 0.16, 0.28, 0.22, 0.18, 0.32, darkTip);
      // Cozy red cabin scarf + gold acorn pendant
      addBox(fox, 0.68, 0.14, 0.6, 0, 0.74, 0.02, scarfMat);
      addBox(fox, 0.16, 0.32, 0.08, 0.22, 0.56, 0.34, scarfMat, [0, 0, -0.15]);
      addSphere(fox, 0.07, 0, 0.68, 0.34, goldMat);

      // Head
      const head = new THREE.Group();
      head.position.set(0, 1.12, 0.06);
      addBox(head, 0.78, 0.66, 0.68, 0, 0, 0, foxOrange);
      addBox(head, 0.88, 0.24, 0.46, 0, -0.12, 0.05, creamMat);
      addBox(head, 0.34, 0.2, 0.22, 0, -0.13, 0.4, creamMat);
      addBox(head, 0.11, 0.08, 0.05, 0, -0.07, 0.52, darkTip);
      addCuteEyes(head, 0.04, 0.35, 0.2, true);
      // Tall dark-tipped fox ears
      for (const side of [-1, 1]) {
        addBox(head, 0.24, 0.3, 0.16, side * 0.26, 0.42, 0, foxOrange, [0, 0, -side * 0.16]);
        addBox(head, 0.16, 0.2, 0.14, side * 0.3, 0.6, 0, darkTip, [0, 0, -side * 0.16]);
        addBox(head, 0.12, 0.22, 0.04, side * 0.26, 0.42, 0.09, creamMat, [0, 0, -side * 0.16]);
      }
      fox.add(head);

      // Extra-fluffy curled tail wrapping around base
      const tail = new THREE.Group();
      tail.position.set(0, 0.32, -0.26);
      addBox(tail, 0.38, 0.36, 0.62, 0.14, 0.06, -0.24, foxOrange, [0.25, -0.4, 0]);
      addBox(tail, 0.44, 0.42, 0.44, 0.44, 0.22, -0.32, creamMat, [0.35, -0.7, 0]);
      fox.add(tail);
      main.add(fox);

      customAnimate = (t) => {
        tail.rotation.y = Math.sin(t * 4.2) * 0.2;
        head.rotation.z = Math.sin(t * 2.0) * 0.05;
      };
      break;
    }

    // 8. 猛鬼猎梦者Q版挂件
    case 'dream_hunter_chibi_charm': {
      const cloakMat = makeMat(0x312e81, { roughness: 0.55 });
      const darkCloak = makeMat(0x1e1b4b, { roughness: 0.6 });
      const glowEye = makeMat(0x22d3ee, { emissive: 0x22d3ee, emissiveIntensity: 1.5 });
      const wispMat = makeMat(0xc084fc, { emissive: 0xa855f7, emissiveIntensity: 1.3 });
      const clawMat = makeMat(0xe0e7ff, { roughness: 0.4 });

      const ghost = new THREE.Group();
      ghost.position.set(0, 0.35, 0);
      // Floating scalloped ghostly robe
      addCyl(ghost, 0.34, 0.58, 0.72, 8, 0, 0.42, 0, cloakMat);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        addBox(ghost, 0.2, 0.18, 0.2, Math.cos(a) * 0.46, 0.08, Math.sin(a) * 0.46, darkCloak);
      }
      // Chibi hooded head
      addBox(ghost, 0.74, 0.66, 0.68, 0, 1.04, 0, cloakMat);
      addBox(ghost, 0.56, 0.42, 0.12, 0, 1.0, 0.31, makeMat(0x09090b));
      // Glowing mischievous eyes
      addBox(ghost, 0.14, 0.1, 0.06, -0.14, 1.03, 0.37, glowEye, [0, 0, -0.18]);
      addBox(ghost, 0.14, 0.1, 0.06, 0.14, 1.03, 0.37, glowEye, [0, 0, 0.18]);
      // Cute dark horns
      for (const side of [-1, 1]) {
        addBox(ghost, 0.14, 0.28, 0.14, side * 0.28, 1.46, 0.02, darkCloak, [0, 0, -side * 0.32]);
      }
      // Tiny stubby floating claws
      const leftClaw = addBox(ghost, 0.2, 0.18, 0.24, -0.52, 0.66, 0.24, clawMat);
      const rightClaw = addBox(ghost, 0.2, 0.18, 0.24, 0.52, 0.66, 0.24, clawMat);

      // Orbiting soul wisp
      const wisp = new THREE.Mesh(new THREE.OctahedronGeometry(0.12), wispMat);
      ghost.add(wisp);
      main.add(ghost);

      customAnimate = (t) => {
        ghost.position.y = 0.38 + Math.sin(t * 2.8) * 0.12;
        leftClaw.position.y = 0.66 + Math.sin(t * 4.5) * 0.06;
        rightClaw.position.y = 0.66 - Math.sin(t * 4.5) * 0.06;
        wisp.position.set(Math.cos(t * 2.4) * 0.78, 1.15 + Math.sin(t * 3.4) * 0.18, Math.sin(t * 2.4) * 0.78);
        wisp.rotation.y = t * 3;
      };
      break;
    }

    // 9. 狐狸拉面店招财猫
    case 'ramen_fox_apron_cat': {
      const catWhite = makeMat(0xfffbeb, { roughness: 0.5 });
      const orangeSpot = makeMat(0xf97316, { roughness: 0.55 });
      const apronRed = makeMat(0xdc2626, { roughness: 0.55 });
      const bowlMat = makeMat(0x1e293b, { roughness: 0.3 });
      const brothMat = makeMat(0xfde68a, { emissive: 0xf59e0b, emissiveIntensity: 0.2 });

      const cat = new THREE.Group();
      // Plump Maneki-neko body
      addBox(cat, 0.76, 0.72, 0.66, 0, 0.38, 0, catWhite);
      // Red & white ramen apron
      addBox(cat, 0.68, 0.52, 0.08, 0, 0.34, 0.35, apronRed);
      addBox(cat, 0.54, 0.1, 0.09, 0, 0.56, 0.35, catWhite);
      // Head + hachimaki headband
      addBox(cat, 0.74, 0.62, 0.64, 0, 1.02, 0, catWhite);
      addBox(cat, 0.32, 0.24, 0.24, -0.24, 1.16, 0.08, orangeSpot);
      addBox(cat, 0.78, 0.1, 0.68, 0, 1.24, 0, catWhite);
      addBox(cat, 0.18, 0.12, 0.06, 0, 1.24, 0.35, apronRed);
      addCuteEyes(cat, 1.02, 0.33, 0.18, true);
      // Cat ears
      for (const side of [-1, 1]) {
        addBox(cat, 0.22, 0.24, 0.14, side * 0.26, 1.4, 0, side < 0 ? orangeSpot : catWhite, [0, 0, -side * 0.18]);
      }
      // Left paw cradling a steaming tonkotsu ramen bowl
      addBox(cat, 0.2, 0.22, 0.32, -0.44, 0.56, 0.24, catWhite);
      const bowl = new THREE.Group();
      bowl.position.set(-0.46, 0.64, 0.44);
      addCyl(bowl, 0.28, 0.16, 0.2, 12, 0, 0, 0, bowlMat);
      addCyl(bowl, 0.25, 0.25, 0.04, 12, 0, 0.09, 0, brothMat);
      addSphere(bowl, 0.07, -0.07, 0.13, 0.04, makeMat(0xf59e0b)); // soft-boiled egg
      addCyl(bowl, 0.07, 0.07, 0.03, 10, 0.08, 0.12, -0.04, makeMat(0xfda4af)); // naruto
      addBox(bowl, 0.03, 0.03, 0.42, 0.05, 0.16, 0.04, makeMat(0x92400e), [0.15, 0.4, 0]);
      cat.add(bowl);

      // Right beckoning paw (animated!)
      const beckonPaw = new THREE.Group();
      beckonPaw.position.set(0.46, 0.68, 0.1);
      addBox(beckonPaw, 0.2, 0.44, 0.2, 0, 0.2, 0.04, catWhite);
      addBox(beckonPaw, 0.16, 0.12, 0.06, 0, 0.38, 0.14, makeMat(0xfda4af));
      cat.add(beckonPaw);
      main.add(cat);

      customAnimate = (t) => {
        beckonPaw.rotation.x = -0.25 + Math.sin(t * 4.2) * 0.38;
      };
      break;
    }

    // 10. 绒兔小夜灯
    case 'starlight_bunny_lamp': {
      const bunnyMat = makeMat(0xfff1f2, { roughness: 0.45 });
      const earPink = makeMat(0xf9a8d4, { roughness: 0.5 });
      const moonMat = makeMat(0xfef08a, {
        emissive: 0xfbbf24,
        emissiveIntensity: 1.15,
        roughness: 0.25,
      });

      const lamp = new THREE.Group();
      // Glowing crescent moon
      const moon = addTorus(lamp, 0.68, 0.16, -0.1, 0.88, -0.06, moonMat, [0, 0, 0.65], Math.PI * 1.32);
      // Warm night-lamp glow light
      const lampGlow = new THREE.PointLight(0xfde047, 1.4, 4.2);
      lampGlow.position.set(0, 0.9, 0.3);
      lamp.add(lampGlow);

      // Cute bunny hugging the crescent moon
      addBox(lamp, 0.48, 0.48, 0.44, 0.18, 0.38, 0.12, bunnyMat);
      addBox(lamp, 0.52, 0.46, 0.46, 0.18, 0.8, 0.16, bunnyMat);
      addCuteEyes(lamp, 0.82, 0.4, 0.13, true);
      // Long bunny ears
      for (const side of [-1, 1]) {
        addBox(lamp, 0.14, 0.46, 0.11, 0.18 + side * 0.14, 1.24, 0.12, bunnyMat, [0, 0, -side * 0.16]);
        addBox(lamp, 0.07, 0.34, 0.04, 0.18 + side * 0.14, 1.23, 0.18, earPink, [0, 0, -side * 0.16]);
      }
      // Hugging arms
      addBox(lamp, 0.16, 0.14, 0.24, -0.08, 0.5, 0.26, bunnyMat);
      addBox(lamp, 0.16, 0.14, 0.24, 0.42, 0.5, 0.26, bunnyMat);
      // Floating mini stars
      const stars: THREE.Mesh[] = [];
      for (let i = 0; i < 4; i++) {
        const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.08), moonMat);
        lamp.add(s);
        stars.push(s);
      }
      main.add(lamp);

      customAnimate = (t) => {
        lamp.position.y = Math.sin(t * 2.0) * 0.05;
        moonMat.emissiveIntensity = 1.05 + Math.sin(t * 3.0) * 0.22;
        moon.rotation.z = 0.65 + Math.sin(t * 1.4) * 0.04;
        stars.forEach((s, i) => {
          const a = t * 1.1 + (i * Math.PI) / 2;
          s.position.set(Math.cos(a) * 0.82, 1.15 + Math.sin(t * 2.5 + i) * 0.2, Math.sin(a) * 0.62);
          s.rotation.y = t * 2.5;
        });
      };
      break;
    }

    // 11. 云霄龙玩偶
    case 'terraria_stardust_dragon': {
      const cyanMat = makeMat(0x38bdf8, { emissive: 0x0284c7, emissiveIntensity: 0.65, roughness: 0.3 });
      const goldMat = makeMat(0xfbbf24, { emissive: 0xd97706, emissiveIntensity: 0.4, metalness: 0.75, roughness: 0.22 });
      const scaleMat = makeMat(0x0ea5e9, { roughness: 0.35 });
      const eyeMat = makeMat(0xfef08a, { emissive: 0xfef08a, emissiveIntensity: 1.5 });

      const segments: THREE.Group[] = [];
      const count = 11;
      for (let i = 0; i < count; i++) {
        const seg = new THREE.Group();
        const progress = i / (count - 1);
        const angle = progress * Math.PI * 2.35;
        const radius = 0.56 - progress * 0.14;
        const y = 0.22 + progress * 1.38;
        seg.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
        seg.rotation.y = -angle;

        const size = i === count - 1 ? 0.38 : 0.32 - (1 - progress) * 0.08;
        if (i === count - 1) {
          // Iconic Dragon Head
          addBox(seg, 0.44, 0.36, 0.56, 0, 0, 0.06, cyanMat);
          addBox(seg, 0.34, 0.18, 0.32, 0, -0.05, 0.42, scaleMat); // snout
          addBox(seg, 0.08, 0.08, 0.08, -0.18, 0.08, 0.32, eyeMat);
          addBox(seg, 0.08, 0.08, 0.08, 0.18, 0.08, 0.32, eyeMat);
          // Golden horns & whiskers
          addBox(seg, 0.08, 0.34, 0.08, -0.18, 0.26, -0.12, goldMat, [-0.45, 0, 0.22]);
          addBox(seg, 0.08, 0.34, 0.08, 0.18, 0.26, -0.12, goldMat, [-0.45, 0, -0.22]);
          addBox(seg, 0.36, 0.04, 0.04, -0.28, -0.06, 0.44, goldMat, [0, 0.3, -0.2]);
          addBox(seg, 0.36, 0.04, 0.04, 0.28, -0.06, 0.44, goldMat, [0, -0.3, 0.2]);
        } else {
          // Segmented body + gold spine fin
          addBox(seg, size, size * 0.9, size * 1.15, 0, 0, 0, i % 2 === 0 ? cyanMat : scaleMat);
          addBox(seg, 0.06, size * 0.72, size * 0.6, 0, size * 0.58, 0, goldMat);
          if (i % 3 === 1) {
            addBox(seg, size * 1.6, 0.06, size * 0.6, 0, 0.05, 0, goldMat);
          }
        }
        main.add(seg);
        segments.push(seg);
      }

      customAnimate = (t) => {
        segments.forEach((seg, i) => {
          const progress = i / (segments.length - 1);
          const baseY = 0.22 + progress * 1.38;
          seg.position.y = baseY + Math.sin(t * 3.2 - i * 0.55) * 0.07;
        });
        main.rotation.y = Math.sin(t * 0.8) * 0.25;
      };
      break;
    }

    // 12. 黄金像素奖杯
    case 'golden_pixel_trophy': {
      const goldMat = makeMat(0xfbbf24, { metalness: 0.88, roughness: 0.18, emissive: 0xb45309, emissiveIntensity: 0.22 });
      const brightGold = makeMat(0xfef08a, { metalness: 0.8, roughness: 0.15, emissive: 0xf59e0b, emissiveIntensity: 0.45 });
      const plinthMat = makeMat(0x271911, { roughness: 0.45 });

      // Plinth & brass nameplate
      addBox(main, 0.86, 0.2, 0.86, 0, 0.1, 0, plinthMat);
      addBox(main, 0.68, 0.14, 0.68, 0, 0.27, 0, plinthMat);
      addBox(main, 0.48, 0.12, 0.05, 0, 0.12, 0.44, goldMat);
      // Stem
      addBox(main, 0.26, 0.34, 0.26, 0, 0.5, 0, goldMat);
      addBox(main, 0.42, 0.1, 0.42, 0, 0.68, 0, brightGold);
      // Stepped 8-bit chalice cup
      addBox(main, 0.68, 0.24, 0.68, 0, 0.84, 0, goldMat);
      addBox(main, 0.84, 0.46, 0.84, 0, 1.18, 0, goldMat);
      addBox(main, 0.94, 0.1, 0.94, 0, 1.44, 0, brightGold);
      // Recessed cup interior
      addBox(main, 0.68, 0.12, 0.68, 0, 1.45, 0, makeMat(0x92400e, { metalness: 0.7 }));
      // Twin pixel C-handles
      for (const side of [-1, 1]) {
        addBox(main, 0.12, 0.44, 0.14, side * 0.62, 1.14, 0, goldMat);
        addBox(main, 0.22, 0.1, 0.14, side * 0.52, 1.32, 0, goldMat);
        addBox(main, 0.22, 0.1, 0.14, side * 0.52, 0.96, 0, goldMat);
      }
      // Front pixel star emblem
      addBox(main, 0.24, 0.24, 0.06, 0, 1.16, 0.44, brightGold, [0, 0, Math.PI / 4]);
      addBox(main, 0.24, 0.24, 0.06, 0, 1.16, 0.44, brightGold);

      // Levitating crown star above cup
      const topStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), brightGold);
      topStar.position.set(0, 1.72, 0);
      main.add(topStar);

      customAnimate = (t) => {
        topStar.position.y = 1.72 + Math.sin(t * 3.0) * 0.08;
        topStar.rotation.y = t * 2.0;
      };
      break;
    }

    // 13. 迷你霓虹街机模型
    case 'mini_neon_arcade_model': {
      const cabMat = makeMat(0x1e1b4b, { roughness: 0.4, metalness: 0.25 });
      const neonPink = makeMat(0xf43f5e, { emissive: 0xf43f5e, emissiveIntensity: 1.25 });
      const neonCyan = makeMat(0x22d3ee, { emissive: 0x06b6d4, emissiveIntensity: 1.2 });
      const screenMat = makeMat(0x0f172a, { emissive: 0x1d4ed8, emissiveIntensity: 0.65, roughness: 0.15 });
      const pixelGold = makeMat(0xfde047, { emissive: 0xfacc15, emissiveIntensity: 1.2 });

      // Cabinet base & upper CRT housing
      addBox(main, 0.86, 0.78, 0.74, 0, 0.39, 0, cabMat);
      addBox(main, 0.86, 0.84, 0.62, 0, 1.18, -0.06, cabMat);
      // Marquee glowing header
      addBox(main, 0.84, 0.22, 0.18, 0, 1.56, 0.24, neonPink);
      // Neon T-molding side trims
      for (const side of [-1, 1]) {
        addBox(main, 0.05, 1.62, 0.06, side * 0.44, 0.81, 0.28, neonCyan);
      }
      // CRT screen + tiny glowing pixel spaceship/invader
      addBox(main, 0.66, 0.52, 0.06, 0, 1.14, 0.25, screenMat, [-0.16, 0, 0]);
      const invader = addBox(main, 0.16, 0.12, 0.05, 0, 1.18, 0.29, pixelGold, [-0.16, 0, 0]);
      addBox(main, 0.12, 0.08, 0.05, -0.14, 1.04, 0.31, neonPink, [-0.16, 0, 0]);
      addBox(main, 0.12, 0.08, 0.05, 0.14, 1.04, 0.31, neonCyan, [-0.16, 0, 0]);
      // Control deck + animated ball-top joystick + arcade buttons
      addBox(main, 0.86, 0.12, 0.38, 0, 0.78, 0.34, makeMat(0x312e81));
      const stickPivot = new THREE.Group();
      stickPivot.position.set(-0.2, 0.84, 0.36);
      addCyl(stickPivot, 0.025, 0.025, 0.16, 8, 0, 0.08, 0, makeMat(0xe2e8f0, { metalness: 0.9 }));
      addSphere(stickPivot, 0.07, 0, 0.18, 0, neonPink);
      main.add(stickPivot);

      addCyl(main, 0.055, 0.055, 0.04, 10, 0.12, 0.86, 0.34, neonCyan);
      addCyl(main, 0.055, 0.055, 0.04, 10, 0.26, 0.86, 0.38, pixelGold);
      // Coin slot
      addBox(main, 0.26, 0.28, 0.05, 0, 0.42, 0.38, makeMat(0x0f172a));
      addBox(main, 0.07, 0.1, 0.06, -0.05, 0.45, 0.39, neonPink);

      customAnimate = (t) => {
        stickPivot.rotation.z = Math.sin(t * 4.5) * 0.28;
        stickPivot.rotation.x = Math.cos(t * 3.1) * 0.22;
        invader.position.x = Math.sin(t * 2.8) * 0.18;
      };
      break;
    }

    // 14. 月影柴犬巫师偶
    case 'moon_shiba_wizard': {
      const shibaTan = makeMat(0xd97706, { roughness: 0.6 });
      const creamMat = makeMat(0xfffbeb, { roughness: 0.58 });
      const robeMat = makeMat(0x1e1b4b, { roughness: 0.55 });
      const goldMat = makeMat(0xfbbf24, { metalness: 0.78, roughness: 0.2, emissive: 0xb45309, emissiveIntensity: 0.25 });
      const orbMat = makeMat(0x2dd4bf, { emissive: 0x14b8a6, emissiveIntensity: 1.4, roughness: 0.1 });

      // Starry wizard robe body
      addCyl(main, 0.3, 0.56, 0.76, 10, 0, 0.38, 0, robeMat);
      addBox(main, 0.18, 0.72, 0.08, 0, 0.38, 0.42, goldMat);
      // Shiba head
      addBox(main, 0.68, 0.58, 0.6, 0, 1.02, 0.02, shibaTan);
      addBox(main, 0.54, 0.26, 0.24, 0, 0.9, 0.32, creamMat);
      addBox(main, 0.11, 0.08, 0.05, 0, 0.96, 0.45, makeMat(0x18181b));
      addCuteEyes(main, 1.06, 0.33, 0.17, true);
      for (const side of [-1, 1]) {
        addBox(main, 0.18, 0.22, 0.12, side * 0.28, 1.32, 0, shibaTan, [0, 0, -side * 0.25]);
      }
      // Crooked starry pointed wizard hat + gold crescent
      addCyl(main, 0.62, 0.68, 0.07, 14, 0, 1.34, 0, robeMat);
      addCyl(main, 0.04, 0.38, 0.72, 10, -0.04, 1.72, -0.04, robeMat, [-0.14, 0, 0.16]);
      addTorus(main, 0.11, 0.03, 0, 1.54, 0.28, goldMat, [0, 0, 0.6], Math.PI * 1.35);
      // Curly shiba tail
      addTorus(main, 0.16, 0.07, 0, 0.44, -0.44, shibaTan, [0, Math.PI / 2, 0], Math.PI * 1.5);

      // Wizard staff with levitating arcane crystal orb
      addCyl(main, 0.045, 0.05, 1.28, 8, 0.54, 0.66, 0.16, makeMat(0x78350f));
      addTorus(main, 0.14, 0.03, 0.54, 1.38, 0.16, goldMat);
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), orbMat);
      orb.position.set(0.54, 1.38, 0.16);
      main.add(orb);

      customAnimate = (t) => {
        orb.rotation.y = t * 2.5;
        orb.position.y = 1.38 + Math.sin(t * 3.4) * 0.07;
        main.position.y = Math.sin(t * 2.0) * 0.04;
      };
      break;
    }

    // 15. 传说·星穹神猫水晶球
    case 'celestial_cat_snowglobe': {
      const basePurple = makeMat(0x3b0764, { roughness: 0.35, metalness: 0.3 });
      const goldMat = makeMat(0xfbbf24, { metalness: 0.85, roughness: 0.18, emissive: 0xb45309, emissiveIntensity: 0.3 });
      const catMat = makeMat(0xc4b5fd, { emissive: 0x7c3aed, emissiveIntensity: 0.35, roughness: 0.4 });
      const wingMat = makeMat(0xfef08a, { emissive: 0xfbbf24, emissiveIntensity: 0.75 });
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0xe0e7ff,
        roughness: 0.06,
        metalness: 0.05,
        transparent: true,
        opacity: 0.28,
        clearcoat: 1.0,
      });

      // Ornate carved base
      addCyl(main, 0.68, 0.82, 0.32, 16, 0, 0.16, 0, basePurple);
      addTorus(main, 0.72, 0.045, 0, 0.32, 0, goldMat, [Math.PI / 2, 0, 0]);
      addTorus(main, 0.82, 0.04, 0, 0.04, 0, goldMat, [Math.PI / 2, 0, 0]);

      // Crystal globe sphere
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.76, 28, 24), glassMat);
      globe.position.set(0, 1.02, 0);
      main.add(globe);

      // Inside: Sleeping celestial cat on a golden crescent cloud
      const inner = new THREE.Group();
      inner.position.set(0, 0.92, 0);
      addTorus(inner, 0.34, 0.09, 0, -0.14, 0, goldMat, [Math.PI / 2, 0, 0.4], Math.PI * 1.4);
      addBox(inner, 0.46, 0.28, 0.38, 0, 0.02, 0, catMat);
      addBox(inner, 0.34, 0.3, 0.32, 0.14, 0.2, 0.08, catMat);
      addBox(inner, 0.1, 0.14, 0.08, 0.04, 0.4, 0.08, catMat);
      addBox(inner, 0.1, 0.14, 0.08, 0.24, 0.4, 0.08, catMat);
      // Tiny golden celestial wings & halo
      addBox(inner, 0.26, 0.12, 0.04, -0.26, 0.16, -0.1, wingMat, [0, 0.4, 0.35]);
      addBox(inner, 0.26, 0.12, 0.04, -0.26, 0.16, 0.1, wingMat, [0, -0.4, 0.35]);
      addTorus(inner, 0.16, 0.022, 0.14, 0.5, 0.08, wingMat, [Math.PI / 2, 0, 0]);
      main.add(inner);

      // Swirling golden/violet stardust inside the globe
      const dustGroup = new THREE.Group();
      dustGroup.position.set(0, 1.02, 0);
      const dustParticles: { mesh: THREE.Mesh; r: number; a: number; y: number; speed: number }[] = [];
      const dGold = makeMat(0xfef08a, { emissive: 0xfbbf24, emissiveIntensity: 1.4 });
      const dViolet = makeMat(0xe879f9, { emissive: 0xc084fc, emissiveIntensity: 1.4 });
      for (let i = 0; i < 24; i++) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.045), i % 2 === 0 ? dGold : dViolet);
        const r = 0.28 + ((i * 37) % 100) / 280;
        const a = (i / 24) * Math.PI * 2;
        const y = (((i * 53) % 100) / 100 - 0.5) * 0.9;
        dustGroup.add(m);
        dustParticles.push({ mesh: m, r, a, y, speed: 0.6 + (i % 4) * 0.25 });
      }
      main.add(dustGroup);

      customAnimate = (t) => {
        inner.position.y = 0.92 + Math.sin(t * 2.2) * 0.04;
        dustParticles.forEach((p, idx) => {
          const ang = p.a + t * p.speed;
          p.mesh.position.set(
            Math.cos(ang) * p.r,
            p.y + Math.sin(t * 1.8 + idx) * 0.12,
            Math.sin(ang) * p.r
          );
          p.mesh.rotation.y = t * 2.2;
        });
      };
      break;
    }

    // 16. 传说·永恒东东金皇冠
    case 'eternal_dongdong_crown': {
      const velvetMat = makeMat(0x9f1239, { roughness: 0.78 });
      const goldMat = makeMat(0xfbbf24, { metalness: 0.9, roughness: 0.16, emissive: 0xb45309, emissiveIntensity: 0.3 });
      const brightGold = makeMat(0xfef08a, { metalness: 0.85, roughness: 0.14, emissive: 0xf59e0b, emissiveIntensity: 0.6 });

      // Royal velvet cushion plinth
      addBox(main, 1.15, 0.24, 1.15, 0, 0.12, 0, velvetMat);
      for (const sx of [-0.56, 0.56]) {
        for (const sz of [-0.56, 0.56]) {
          addSphere(main, 0.08, sx, 0.12, sz, goldMat);
        }
      }

      // Grand Sculpted Mayor's Crown
      const crown = new THREE.Group();
      crown.position.set(0, 0.44, 0);
      // Inner plush crimson dome
      addSphere(crown, 0.52, 0, 0.22, 0, velvetMat, [1, 0.72, 1]);
      // Thick gold ring band
      addCyl(crown, 0.62, 0.56, 0.34, 16, 0, 0.16, 0, goldMat);
      addTorus(crown, 0.59, 0.055, 0, 0.02, 0, brightGold, [Math.PI / 2, 0, 0]);
      addTorus(crown, 0.62, 0.05, 0, 0.32, 0, brightGold, [Math.PI / 2, 0, 0]);

      // 7 Ornate Gold Spires + Rainbow Pixel Gemstones
      const gemColors = [0xf43f5e, 0xf97316, 0xfacc15, 0x34d399, 0x38bdf8, 0x818cf8, 0xe879f9];
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const gx = Math.cos(a) * 0.62;
        const gz = Math.sin(a) * 0.62;
        // Spire
        addBox(crown, 0.16, 0.44, 0.1, Math.cos(a) * 0.57, 0.52, Math.sin(a) * 0.57, goldMat, [0, -a + Math.PI / 2, 0]);
        addSphere(crown, 0.085, Math.cos(a) * 0.57, 0.78, Math.sin(a) * 0.57, brightGold);
        // Rainbow pixel gem on band
        const gMat = makeMat(gemColors[i], {
          emissive: gemColors[i],
          emissiveIntensity: 1.0,
          roughness: 0.12,
          metalness: 0.2,
        });
        addBox(crown, 0.14, 0.14, 0.1, gx, 0.17, gz, gMat, [0, -a + Math.PI / 2, Math.PI / 4]);
      }
      // Top cross-orb finial
      addSphere(crown, 0.14, 0, 0.74, 0, brightGold);
      addBox(crown, 0.06, 0.24, 0.06, 0, 0.96, 0, brightGold);
      addBox(crown, 0.2, 0.06, 0.06, 0, 1.0, 0, brightGold);
      main.add(crown);

      customAnimate = (t) => {
        crown.position.y = 0.44 + Math.sin(t * 2.2) * 0.07;
        crown.rotation.y = Math.sin(t * 1.0) * 0.15;
      };
      break;
    }

    default: {
      // Fallback cute mystery star cube
      const fallbackMat = makeMat(0xfbbf24, { emissive: 0xf59e0b, emissiveIntensity: 0.4 });
      addBox(main, 0.8, 0.8, 0.8, 0, 0.5, 0, fallbackMat);
    }
  }

  const animateHalo = addRarityHalo(root, item.rarity);

  return {
    group: root,
    animate: (t, dt) => {
      customAnimate(t, dt);
      animateHalo(t);
    },
  };
}

// ---------------------------------------------------------------------------
// Main Component: GachaViewer3DModal
// ---------------------------------------------------------------------------

export function GachaViewer3DModal({
  open,
  character,
  initialItemId = 'avatar',
  onClose,
  onOpenGachaMachine,
}: GachaViewer3DModalProps) {
  const [selectedId, setSelectedId] = useState<string>(initialItemId || 'avatar');
  const [studioId, setStudioId] = useState<StudioPresetId>(() => loadSavedLightingPreset());
  const [autoSpin, setAutoSpin] = useState<boolean>(() => !isPixelcoreReducedMotion());
  const [rarityFilter, setRarityFilter] = useState<RarityFilter>('all');
  const [ownedOnly, setOwnedOnly] = useState<boolean>(false);
  const [townMeta, setTownMeta] = useState<TownMetaState>(() => loadTownMeta());
  const [honeyCoins, setHoneyCoins] = useState<number>(() => getTownHoneyCoins());
  const [setBonusToast, setSetBonusToast] = useState<{
    text: string;
    tone: 'ok' | 'err';
  } | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const gachaOwned = townMeta.gachaOwned;

  const modalRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef<boolean>(false);
  const rarityTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const setInspectBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const stageRef = useRef<HTMLDivElement | null>(null);
  const setBonusToastTimerRef = useRef<number | null>(null);
  const autoSpinRef = useRef<boolean>(autoSpin);
  const studioRef = useRef<StudioPresetId>(studioId);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Orbit camera state held in refs for 60fps silky rendering without re-renders
  const orbitRef = useRef({
    yaw: HERO_CAMERA_YAW,
    targetYaw: HERO_CAMERA_YAW,
    pitch: HERO_CAMERA_PITCH,
    targetPitch: HERO_CAMERA_PITCH,
    distance: HERO_CAMERA_DISTANCE,
    targetDistance: HERO_CAMERA_DISTANCE,
    lookTargetY: 0.88,
    manualZoomed: false,
    dragging: false,
    lastX: 0,
    lastY: 0,
  });

  // Scene refs for live updates (figurine swap & studio lighting preset switch)
  const sceneCtxRef = useRef<{
    scene: THREE.Scene;
    figurineMount: THREE.Group;
    activeFigurine: FigurineBuildResult | null;
    applyStudio: (preset: StudioPreset) => void;
    renderNow: () => void;
  } | null>(null);

  useEffect(() => {
    autoSpinRef.current = autoSpin;
  }, [autoSpin]);

  useEffect(() => {
    studioRef.current = studioId;
    if (sceneCtxRef.current) {
      sceneCtxRef.current.applyStudio(STUDIO_PRESETS[studioId]);
      sceneCtxRef.current.renderNow();
    }
  }, [studioId]);

  // Smoothly snap figurine back to hero front angle along shortest rotational arc
  const handleResetView = useCallback(() => {
    soundEngine.playClick();
    const framing = getHeroFraming(stageRef.current?.clientHeight ?? 0);
    const orb = orbitRef.current;
    const twoPi = Math.PI * 2;
    const delta = ((((orb.yaw - HERO_CAMERA_YAW) % twoPi) + twoPi + Math.PI) % twoPi) - Math.PI;
    orb.yaw = HERO_CAMERA_YAW + delta;
    orb.targetYaw = HERO_CAMERA_YAW;
    orb.targetPitch = HERO_CAMERA_PITCH;
    orb.targetDistance = framing.distance;
    orb.lookTargetY = framing.lookTargetY;
    orb.manualZoomed = false;
  }, []);

  const handleZoomStep = useCallback((deltaDistance: number) => {
    soundEngine.playClick();
    const orb = orbitRef.current;
    orb.manualZoomed = true;
    orb.targetDistance = Math.max(3.2, Math.min(7.0, orb.targetDistance + deltaDistance));
  }, []);

  // Sync initial selection & refresh owned/pity/coin state whenever modal opens
  useEffect(() => {
    const clearSetBonusToastTimer = () => {
      if (setBonusToastTimerRef.current !== null) {
        window.clearTimeout(setBonusToastTimerRef.current);
        setBonusToastTimerRef.current = null;
      }
    };
    if (!open) {
      clearSetBonusToastTimer();
      setSetBonusToast(null);
      return;
    }
    clearSetBonusToastTimer();
    setTownMeta(loadTownMeta());
    setHoneyCoins(getTownHoneyCoins());
    setStudioId(loadSavedLightingPreset());
    setSetBonusToast(null);
    setSelectedId(initialItemId || 'avatar');
    const initialFraming = getHeroFraming(stageRef.current?.clientHeight ?? 0);
    orbitRef.current.yaw = HERO_CAMERA_YAW;
    orbitRef.current.targetYaw = HERO_CAMERA_YAW;
    orbitRef.current.pitch = HERO_CAMERA_PITCH;
    orbitRef.current.targetPitch = HERO_CAMERA_PITCH;
    orbitRef.current.distance = initialFraming.distance;
    orbitRef.current.targetDistance = initialFraming.distance;
    orbitRef.current.lookTargetY = initialFraming.lookTargetY;
    orbitRef.current.manualZoomed = false;
    orbitRef.current.dragging = false;

    const onStorage = (ev: StorageEvent) => {
      try {
        if (ev.storageArea && ev.storageArea !== window.localStorage) return;
      } catch {
        return;
      }
      if (
        ev.key === null ||
        ev.key === 'dongdong_town_meta_v1' ||
        ev.key === 'dongdong_lying_flat_v1' ||
        ev.key === 'dongdong_town_honey_coins_v1' ||
        ev.key === 'furry_town_active_slot_v1'
      ) {
        setTownMeta(loadTownMeta());
        setHoneyCoins(getTownHoneyCoins());
      }
      if (
        ev.key === null ||
        ev.key === GACHA_LIGHTING_STORAGE_KEY ||
        ev.key === 'furry_town_active_slot_v1'
      ) {
        setStudioId(loadSavedLightingPreset());
      }
    };
    const onCoinsChanged = () => {
      setHoneyCoins(getTownHoneyCoins());
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('dongdong:coins-changed', onCoinsChanged);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('dongdong:coins-changed', onCoinsChanged);
    };
  }, [open, initialItemId]);

  useEffect(() => {
    const onSaveSlotChanged = () => {
      if (setBonusToastTimerRef.current !== null) {
        window.clearTimeout(setBonusToastTimerRef.current);
        setBonusToastTimerRef.current = null;
      }
      backdropDownRef.current = false;
      setTownMeta(loadTownMeta());
      setHoneyCoins(getTownHoneyCoins());
      setStudioId(loadSavedLightingPreset());
      setSelectedId('avatar');
      setRarityFilter('all');
      setOwnedOnly(false);
      setSetBonusToast(null);
    };
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (setBonusToastTimerRef.current !== null) {
        window.clearTimeout(setBonusToastTimerRef.current);
        setBonusToastTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    backdropDownRef.current = false;
  }, [open]);

  // Keyboard shortcuts: Fullscreen-first Escape + R to reset camera view
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;

      if (e.key === 'Escape') {
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        // Fullscreen-first Esc: native fullscreen takes precedence, then inline modal fullscreen
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
          modalRef.current.removeAttribute('data-px-fullscreen');
          const fsBtn = modalRef.current.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          fsBtn?.setAttribute('aria-pressed', 'false');
          soundEngine.playClick();
          window.requestAnimationFrame(() => {
            window.dispatchEvent(new Event('resize'));
          });
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        soundEngine.playClick();
        onCloseRef.current();
        return;
      }

      const target = e.target as HTMLElement | null;
      const inInput =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);
      if (inInput) return;

      if ((e.key === 'r' || e.key === 'R') && !e.repeat) {
        e.preventDefault();
        handleResetView();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, handleResetView]);

  const activeItem: GachaItemDef | null = useMemo(() => {
    if (selectedId === 'avatar') return null;
    return GACHA_ITEMS.find((g) => g.id === selectedId) ?? null;
  }, [selectedId]);

  const activeOwnedCount = activeItem ? gachaOwned[activeItem.id] ?? 0 : 1;
  const isLocked = activeItem !== null && activeOwnedCount <= 0;

  const ownedUniqueCount = useMemo(
    () => GACHA_ITEMS.filter((g) => (gachaOwned[g.id] ?? 0) > 0).length,
    [gachaOwned]
  );

  const rarityStats = useMemo(() => {
    const stats: Record<RarityFilter, { total: number; owned: number }> = {
      all: { total: GACHA_ITEMS.length, owned: 0 },
      common: { total: 0, owned: 0 },
      rare: { total: 0, owned: 0 },
      epic: { total: 0, owned: 0 },
      legendary: { total: 0, owned: 0 },
    };
    for (const item of GACHA_ITEMS) {
      stats[item.rarity].total += 1;
      if ((gachaOwned[item.id] ?? 0) > 0) {
        stats.all.owned += 1;
        stats[item.rarity].owned += 1;
      }
    }
    return stats;
  }, [gachaOwned]);

  const filteredItems = useMemo(() => {
    return GACHA_ITEMS.filter((g) => {
      if (rarityFilter !== 'all' && g.rarity !== rarityFilter) return false;
      if (ownedOnly && (gachaOwned[g.id] ?? 0) <= 0) return false;
      return true;
    });
  }, [rarityFilter, ownedOnly, gachaOwned]);

  const pityStats = useMemo(() => {
    const epicCount = Math.min(townMeta.gachaPityEpic, GACHA_PITY_EPIC_THRESHOLD);
    const legendaryCount = Math.min(townMeta.gachaPityLegendary, GACHA_PITY_LEGENDARY_THRESHOLD);
    const epicRemaining = Math.max(0, GACHA_PITY_EPIC_THRESHOLD - epicCount);
    const legendaryRemaining = Math.max(0, GACHA_PITY_LEGENDARY_THRESHOLD - legendaryCount);
    const allEpicPlusOwned =
      rarityStats.epic.owned >= rarityStats.epic.total &&
      rarityStats.legendary.owned >= rarityStats.legendary.total;
    const allLegendaryOwned = rarityStats.legendary.owned >= rarityStats.legendary.total;
    return {
      epicCount,
      legendaryCount,
      epicRemaining,
      legendaryRemaining,
      epicPct: Math.min(100, Math.round((epicCount / GACHA_PITY_EPIC_THRESHOLD) * 100)),
      legendaryPct: Math.min(100, Math.round((legendaryCount / GACHA_PITY_LEGENDARY_THRESHOLD) * 100)),
      allEpicPlusOwned,
      allLegendaryOwned,
    };
  }, [townMeta.gachaPityEpic, townMeta.gachaPityLegendary, rarityStats]);

  const speciesMeta = useMemo(
    () => SPECIES_OPTIONS.find((s) => s.id === character.species) ?? SPECIES_OPTIONS[0],
    [character.species]
  );

  const collectionSetStatus = useMemo(
    () => getGachaCollectionSetStatus(townMeta),
    [townMeta]
  );

  const handleClaimSetBonus = useCallback(
    (setId: string) => {
      const res = claimGachaCollectionSetBonus(setId);
      setTownMeta(res.meta);
      setHoneyCoins(res.coinsTotal);
      if (res.ok) {
        soundEngine.playHeal();
        const matched = collectionSetStatus.sets.find((s) => s.set.id === setId);
        const title = matched?.set.title ?? '主题套装';
        setSetBonusToast({
          text: `已领取「${title}」集齐奖励 +${res.reward} 蜜罐币！`,
          tone: 'ok',
        });
        if (setBonusToastTimerRef.current !== null) {
          window.clearTimeout(setBonusToastTimerRef.current);
        }
        setBonusToastTimerRef.current = window.setTimeout(() => {
          setSetBonusToast(null);
          setBonusToastTimerRef.current = null;
        }, 3200);
        window.requestAnimationFrame(() => {
          const modalEl = modalRef.current;
          const ownDialog = modalEl?.closest<HTMLElement>('[role="dialog"]') ?? modalEl;
          if (!ownDialog || !ownDialog.isConnected || !isElementTopmostDialog(ownDialog)) return;
          const active = document.activeElement;
          const dropped =
            !active ||
            active === document.body ||
            active === document.documentElement ||
            !active.isConnected ||
            (active instanceof HTMLButtonElement && active.disabled);
          if (!dropped) return;
          const target = setInspectBtnRefs.current[setId];
          if (target && target.isConnected) target.focus({ preventScroll: true });
        });
      } else {
        soundEngine.playClick();
        if (res.reason) {
          setSetBonusToast({ text: res.reason, tone: 'err' });
          if (setBonusToastTimerRef.current !== null) {
            window.clearTimeout(setBonusToastTimerRef.current);
          }
          setBonusToastTimerRef.current = window.setTimeout(() => {
            setSetBonusToast(null);
            setBonusToastTimerRef.current = null;
          }, 3200);
        }
      }
    },
    [collectionSetStatus.sets]
  );

  // Swap active 3D figurine cleanly whenever selection/character/ownership changes
  const rebuildFigurine = useCallback(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;

    if (ctx.activeFigurine) {
      ctx.figurineMount.remove(ctx.activeFigurine.group);
      disposeObject3D(ctx.activeFigurine.group);
      ctx.activeFigurine = null;
    }

    let built: FigurineBuildResult;
    if (selectedId === 'avatar' || !activeItem) {
      built = buildAvatarFigurine(character);
    } else if ((gachaOwned[activeItem.id] ?? 0) <= 0) {
      built = buildLockedCrystalFigurine(activeItem.rarity);
    } else {
      built = buildGachaFigurine(activeItem);
    }

    ctx.figurineMount.add(built.group);
    ctx.activeFigurine = built;
    ctx.renderNow();
  }, [selectedId, activeItem, character, gachaOwned]);

  // Mount & manage the Three.js WebGL stage when modal is open
  useEffect(() => {
    if (!open) return;
    const container = stageRef.current;
    if (!container) return;

    setWebglError(null);

    const width = Math.max(container.clientWidth, 240);
    const height = Math.max(container.clientHeight, 160);
    const initialDpr = Math.min(window.devicePixelRatio || 1, 2);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
    } catch {
      setWebglError('当前浏览器环境暂不支持 WebGL 3D 渲染，请开启硬件加速后重试。');
      return;
    }

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 60);
    const mountFraming = getHeroFraming(height);
    orbitRef.current.lookTargetY = mountFraming.lookTargetY;
    if (!orbitRef.current.manualZoomed) {
      orbitRef.current.distance = mountFraming.distance;
      orbitRef.current.targetDistance = mountFraming.distance;
    }
    const lookTarget = new THREE.Vector3(0, mountFraming.lookTargetY, 0);

    renderer.setPixelRatio(initialDpr);
    renderer.setSize(width, height, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.setAttribute('data-webgl2-ignore', 'true');
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    container.replaceChildren(renderer.domElement);

    // Lights (mutated in-place by applyStudio so atmosphere switching allocates zero WebGL objects)
    const ambientLight = new THREE.AmbientLight(0xffe8c2, 0.42);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xffe4b5, 0x3b1f0e, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffd194, 2.35);
    keyLight.position.set(3.2, 5.4, 3.8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0006;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xfff3d6, 1.0);
    fillLight.position.set(-3.4, 2.4, 2.6);
    scene.add(fillLight);

    const rimLeft = new THREE.PointLight(0xf59e0b, 1.4, 12);
    rimLeft.position.set(-2.6, 2.6, -2.5);
    scene.add(rimLeft);

    const rimRight = new THREE.PointLight(0xfdba74, 1.0, 12);
    rimRight.position.set(2.6, 2.2, -2.4);
    scene.add(rimRight);

    const spotLight = new THREE.SpotLight(0xffe2a8, 2.6, 14, Math.PI / 4.2, 0.55, 1.2);
    spotLight.position.set(0, 5.2, 1.2);
    spotLight.target.position.set(0, 0.2, 0);
    spotLight.castShadow = true;
    spotLight.shadow.mapSize.set(1024, 1024);
    scene.add(spotLight);
    scene.add(spotLight.target);

    // Turntable Pedestal Assembly
    const turntableGroup = new THREE.Group();
    scene.add(turntableGroup);

    const pedestalBodyMat = makeMat(0x3f2314, { roughness: 0.45, metalness: 0.25 });
    const pedestalTopMat = makeMat(0x59331d, { roughness: 0.32, metalness: 0.18 });
    const trimMat = makeMat(0xf59e0b, {
      roughness: 0.22,
      metalness: 0.8,
      emissive: 0xb45309,
      emissiveIntensity: 0.8,
    });

    // Lower stepped plinth
    addCyl(turntableGroup, 1.42, 1.56, 0.24, 32, 0, -0.34, 0, pedestalBodyMat);
    // Main stage drum
    addCyl(turntableGroup, 1.26, 1.34, 0.22, 32, 0, -0.12, 0, pedestalTopMat);
    // Glowing neon/brass trim rings
    const outerTrim = addTorus(turntableGroup, 1.31, 0.045, 0, -0.02, 0, trimMat, [Math.PI / 2, 0, 0]);
    const lowerTrim = addTorus(turntableGroup, 1.48, 0.032, 0, -0.24, 0, trimMat, [Math.PI / 2, 0, 0]);
    outerTrim.castShadow = false;
    lowerTrim.castShadow = false;

    // Decorative rim studs
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const stud = addBox(
        turntableGroup,
        0.07,
        0.07,
        0.07,
        Math.cos(a) * 1.36,
        -0.12,
        Math.sin(a) * 1.36,
        trimMat
      );
      stud.castShadow = false;
    }

    // Subtle cyber studio grid ring (visible in cyber mode)
    const cyberGrid = new THREE.GridHelper(10, 18, 0x22d3ee, 0x312e81);
    cyberGrid.position.set(0, -0.46, 0);
    cyberGrid.visible = false;
    scene.add(cyberGrid);

    // 45 Orbiting 3D Sparkle Cubes
    const sparkleGroup = new THREE.Group();
    scene.add(sparkleGroup);
    const sparkleGeo = new THREE.BoxGeometry(0.055, 0.055, 0.055);
    const sparkleMaterials = [0xfde047, 0xfbbf24, 0xffedd5, 0xfb923c].map((hex) =>
      makeMat(hex, { emissive: hex, emissiveIntensity: 1.2, roughness: 0.2 })
    );
    interface SparkleData {
      mesh: THREE.Mesh;
      radius: number;
      angle: number;
      baseY: number;
      speed: number;
      bobAmp: number;
      phase: number;
    }
    const sparkles: SparkleData[] = [];
    for (let i = 0; i < 45; i++) {
      const mat = sparkleMaterials[i % sparkleMaterials.length];
      const mesh = new THREE.Mesh(sparkleGeo, mat);
      const radius = 1.45 + ((i * 29) % 100) / 72;
      const angle = (i / 45) * Math.PI * 2 + (i % 5) * 0.23;
      const baseY = 0.05 + ((i * 43) % 100) / 48;
      const speed = 0.22 + (i % 7) * 0.07;
      const bobAmp = 0.1 + (i % 4) * 0.05;
      const phase = i * 0.7;
      mesh.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);
      sparkleGroup.add(mesh);
      sparkles.push({ mesh, radius, angle, baseY, speed, bobAmp, phase });
    }

    // Mount point for the active figurine on top of the rotating turntable
    const figurineMount = new THREE.Group();
    figurineMount.position.set(0, 0, 0);
    turntableGroup.add(figurineMount);

    let destroyed = false;
    let contextLost = false;

    const updateCameraFromOrbit = () => {
      const orb = orbitRef.current;
      lookTarget.y = orb.lookTargetY;
      const horiz = Math.cos(orb.pitch) * orb.distance;
      camera.position.set(
        Math.sin(orb.yaw) * horiz,
        lookTarget.y + Math.sin(orb.pitch) * orb.distance,
        Math.cos(orb.yaw) * horiz
      );
      camera.lookAt(lookTarget);
    };

    const renderNow = () => {
      if (destroyed || contextLost) return;
      updateCameraFromOrbit();
      renderer.render(scene, camera);
    };

    const applyStudio = (preset: StudioPreset) => {
      ambientLight.color.setHex(preset.ambientColor);
      ambientLight.intensity = preset.ambientIntensity;
      keyLight.color.setHex(preset.keyColor);
      keyLight.intensity = preset.keyIntensity;
      fillLight.color.setHex(preset.fillColor);
      fillLight.intensity = preset.fillIntensity;
      rimLeft.color.setHex(preset.rimLeftColor);
      rimLeft.intensity = preset.rimLeftIntensity;
      rimRight.color.setHex(preset.rimRightColor);
      rimRight.intensity = preset.rimRightIntensity;
      hemiLight.color.setHex(preset.hemiSky);
      hemiLight.groundColor.setHex(preset.hemiGround);
      hemiLight.intensity = preset.hemiIntensity;
      spotLight.color.setHex(preset.spotColor);
      spotLight.intensity = preset.spotIntensity;
      renderer.toneMappingExposure = preset.exposure;
      pedestalBodyMat.color.setHex(preset.pedestalBody);
      pedestalTopMat.color.setHex(preset.pedestalTop);
      trimMat.color.setHex(preset.pedestalTrim);
      trimMat.emissive.setHex(preset.trimEmissive);
      cyberGrid.visible = preset.showCyberGrid;
      sparkleMaterials.forEach((m, idx) => {
        const hex = preset.sparkleColors[idx % preset.sparkleColors.length];
        m.color.setHex(hex);
        m.emissive.setHex(hex);
      });
    };

    applyStudio(STUDIO_PRESETS[studioRef.current]);
    renderNow();

    sceneCtxRef.current = {
      scene,
      figurineMount,
      activeFigurine: null,
      applyStudio,
      renderNow,
    };

    // Pointer drag, 2-finger pinch zoom & wheel zoom handlers
    const dom = renderer.domElement;
    orbitRef.current.dragging = false;
    const activePointers = new Map<number, { x: number; y: number }>();
    let pinchStartDist: number | null = null;

    const getTwoPointerDistance = (): number | null => {
      if (activePointers.size < 2) return null;
      const iter = activePointers.values();
      const p1 = iter.next().value;
      const p2 = iter.next().value;
      if (!p1 || !p2) return null;
      return Math.hypot(p2.x - p1.x, p2.y - p1.y);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      orbitRef.current.dragging = true;
      if (activePointers.size === 1) {
        orbitRef.current.lastX = e.clientX;
        orbitRef.current.lastY = e.clientY;
        pinchStartDist = null;
      } else if (activePointers.size >= 2) {
        pinchStartDist = getTwoPointerDistance();
      }
      try {
        dom.setPointerCapture(e.pointerId);
      } catch {
        // Ignore pointer capture errors
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!activePointers.has(e.pointerId)) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointers.size >= 2) {
        const curDist = getTwoPointerDistance();
        if (curDist !== null && pinchStartDist !== null) {
          const deltaDist = pinchStartDist - curDist;
          orbitRef.current.manualZoomed = true;
          orbitRef.current.targetDistance = Math.max(
            3.2,
            Math.min(7.0, orbitRef.current.targetDistance + deltaDist * 0.012)
          );
        }
        pinchStartDist = curDist;
        return;
      }

      if (!orbitRef.current.dragging) return;
      const dx = e.clientX - orbitRef.current.lastX;
      const dy = e.clientY - orbitRef.current.lastY;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;

      orbitRef.current.targetYaw -= dx * 0.011;
      orbitRef.current.targetPitch = Math.max(
        0.15,
        Math.min(0.95, orbitRef.current.targetPitch + dy * 0.008)
      );
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!activePointers.has(e.pointerId)) return;
      activePointers.delete(e.pointerId);
      try {
        if (dom.hasPointerCapture(e.pointerId)) {
          dom.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore pointer release errors
      }
      if (activePointers.size >= 2) {
        pinchStartDist = getTwoPointerDistance();
      } else if (activePointers.size === 1) {
        const remaining = activePointers.values().next().value;
        if (remaining) {
          orbitRef.current.lastX = remaining.x;
          orbitRef.current.lastY = remaining.y;
        }
        pinchStartDist = null;
        orbitRef.current.dragging = true;
      } else {
        pinchStartDist = null;
        orbitRef.current.dragging = false;
      }
    };

    const clearActivePointers = () => {
      for (const pointerId of Array.from(activePointers.keys())) {
        try {
          if (dom.hasPointerCapture(pointerId)) {
            dom.releasePointerCapture(pointerId);
          }
        } catch {
          // Ignore pointer release errors
        }
      }
      activePointers.clear();
      pinchStartDist = null;
      orbitRef.current.dragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY * 0.0028;
      orbitRef.current.manualZoomed = true;
      orbitRef.current.targetDistance = Math.max(
        3.2,
        Math.min(7.0, orbitRef.current.targetDistance + delta)
      );
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    dom.addEventListener('contextmenu', onContextMenu);
    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerUp);
    dom.addEventListener('lostpointercapture', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('blur', clearActivePointers);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    // Animation loop + Graceful WebGL Context Loss, Visibility & Dialog Occlusion Pause/Resume
    let rafId = 0;
    let pausedByVisibility = typeof document !== 'undefined' ? document.hidden : false;
    let pausedByOcclusion = isElementOccludedByBlockingDialog(modalRef.current);
    let lastTime = performance.now();
    let elapsed = 0;
    let lastW = width;
    let lastH = height;
    let lastDpr = initialDpr;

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
      const w = Math.max(Math.floor(rawW), 200);
      const h = Math.max(Math.floor(rawH), 140);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (w === lastW && h === lastH && dpr === lastDpr) {
        return;
      }
      lastW = w;
      lastH = h;
      lastDpr = dpr;
      const framing = getHeroFraming(h);
      orbitRef.current.lookTargetY = framing.lookTargetY;
      if (!orbitRef.current.manualZoomed) {
        orbitRef.current.distance = framing.distance;
        orbitRef.current.targetDistance = framing.distance;
      }
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      renderNow();
    };

    const tick = (now: number) => {
      if (destroyed || contextLost || pausedByVisibility || pausedByOcclusion) {
        rafId = 0;
        return;
      }
      rafId = window.requestAnimationFrame(tick);
      const dt = Math.max(0, Math.min((now - lastTime) / 1000, 0.05));
      lastTime = now;
      elapsed += dt;

      const reducedMotion = isPixelcoreReducedMotion();
      const orb = orbitRef.current;
      if (autoSpinRef.current && !orb.dragging) {
        orb.targetYaw += dt * 0.52;
      }

      // Smooth camera interpolation
      const damp = 1 - Math.exp(-dt * 10);
      orb.yaw += (orb.targetYaw - orb.yaw) * damp;
      orb.pitch += (orb.targetPitch - orb.pitch) * damp;
      orb.distance += (orb.targetDistance - orb.distance) * damp;

      updateCameraFromOrbit();

      // Gentle turntable pulse & orbiting sparkles (stabilized under reduced motion)
      trimMat.emissiveIntensity = reducedMotion
        ? 0.72
        : 0.72 + Math.sin(elapsed * 2.6) * 0.22;

      if (reducedMotion) {
        for (let i = 0; i < sparkles.length; i++) {
          const sp = sparkles[i];
          sp.mesh.position.set(
            Math.cos(sp.angle) * sp.radius,
            sp.baseY,
            Math.sin(sp.angle) * sp.radius
          );
          sp.mesh.rotation.x = sp.phase;
          sp.mesh.rotation.y = sp.phase;
          sp.mesh.scale.setScalar(0.85);
        }
      } else {
        for (let i = 0; i < sparkles.length; i++) {
          const sp = sparkles[i];
          const a = sp.angle + elapsed * sp.speed;
          sp.mesh.position.set(
            Math.cos(a) * sp.radius,
            sp.baseY + Math.sin(elapsed * 2.0 + sp.phase) * sp.bobAmp,
            Math.sin(a) * sp.radius
          );
          sp.mesh.rotation.x = elapsed * 1.4 + sp.phase;
          sp.mesh.rotation.y = elapsed * 1.8 + sp.phase;
          const sc = 0.65 + 0.5 * (0.5 + 0.5 * Math.sin(elapsed * 3.4 + sp.phase));
          sp.mesh.scale.setScalar(sc);
        }
      }

      // Active figurine micro-animation
      const active = sceneCtxRef.current?.activeFigurine;
      if (active) {
        active.animate(reducedMotion ? 0 : elapsed, reducedMotion ? 0 : dt);
      }

      renderer.render(scene, camera);
    };

    const onVisibilityChange = () => {
      if (destroyed) return;
      pausedByVisibility = document.hidden;
      if (pausedByVisibility) {
        clearActivePointers();
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!contextLost && !pausedByOcclusion && !rafId) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const unsubscribeDialogs = subscribeVisibleDialogs(() => {
      if (destroyed) return;
      pausedByOcclusion = isElementOccludedByBlockingDialog(modalRef.current);
      if (pausedByOcclusion) {
        clearActivePointers();
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!contextLost && !pausedByVisibility && !rafId) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    });

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (!destroyed) {
        setWebglError('3D 渲染上下文暂时中断，正在等待 GPU 自动恢复…');
      }
    };

    const onContextRestored = () => {
      if (destroyed) return;
      contextLost = false;
      setWebglError(null);
      lastTime = performance.now();
      syncViewportSize(container.clientWidth, container.clientHeight);
      renderNow();
      if (!pausedByVisibility && !pausedByOcclusion && !rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    dom.addEventListener('webglcontextlost', onContextLost, false);
    dom.addEventListener('webglcontextrestored', onContextRestored, false);

    // Responsive ResizeObserver + window resize + fullscreen attribute observer sync
    let fsResizeRaf1 = 0;
    let fsResizeRaf2 = 0;
    const scheduleFullscreenSync = () => {
      if (destroyed) return;
      syncViewportSize(container.clientWidth, container.clientHeight);
      if (fsResizeRaf1) window.cancelAnimationFrame(fsResizeRaf1);
      if (fsResizeRaf2) window.cancelAnimationFrame(fsResizeRaf2);
      fsResizeRaf1 = window.requestAnimationFrame(() => {
        fsResizeRaf1 = 0;
        syncViewportSize(container.clientWidth, container.clientHeight);
        fsResizeRaf2 = window.requestAnimationFrame(() => {
          fsResizeRaf2 = 0;
          syncViewportSize(container.clientWidth, container.clientHeight);
        });
      });
    };

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const cr = entry.contentRect;
        syncViewportSize(cr.width, cr.height);
      }
    });
    resizeObserver.observe(container);

    const modalEl = modalRef.current;
    let fsMutationObserver: MutationObserver | null = null;
    if (modalEl) {
      fsMutationObserver = new MutationObserver(() => {
        scheduleFullscreenSync();
      });
      fsMutationObserver.observe(modalEl, {
        attributes: true,
        attributeFilter: ['data-px-fullscreen'],
      });
    }

    const onWindowResize = () => {
      syncViewportSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener('resize', onWindowResize);

    if (!pausedByVisibility && !pausedByOcclusion) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      destroyed = true;
      unsubscribeDialogs();
      clearActivePointers();
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (fsResizeRaf1) {
        window.cancelAnimationFrame(fsResizeRaf1);
        fsResizeRaf1 = 0;
      }
      if (fsResizeRaf2) {
        window.cancelAnimationFrame(fsResizeRaf2);
        fsResizeRaf2 = 0;
      }
      fsMutationObserver?.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener('resize', onWindowResize);
      window.removeEventListener('blur', clearActivePointers);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      dom.removeEventListener('webglcontextlost', onContextLost);
      dom.removeEventListener('webglcontextrestored', onContextRestored);
      dom.removeEventListener('contextmenu', onContextMenu);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerUp);
      dom.removeEventListener('lostpointercapture', onPointerUp);
      dom.removeEventListener('wheel', onWheel);

      disposeObject3D(scene);
      scene.clear();
      renderer.dispose();
      try {
        renderer.forceContextLoss();
      } catch {
        // Ignore if WebGL context is already lost
      }
      renderer.domElement.width = 0;
      renderer.domElement.height = 0;
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneCtxRef.current = null;
    };
    // Intentionally mount WebGL lifecycle only on open/close; figurine swaps run in separate effect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Rebuild figurine when selection/character changes while open
  useEffect(() => {
    if (!open) return;
    rebuildFigurine();
  }, [open, rebuildFigurine]);

  if (!open) return null;

  const activeStudio = STUDIO_PRESETS[studioId];
  const activeRarityMeta = activeItem ? TOWN_RARITY_META[activeItem.rarity] : null;

  return (
    <div
      data-px-theme="magic"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/75 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      style={
        {
          '--px-ink': '#090714',
          '--px-head-bg': '#241c3d',
          '--px-head-fg': '#fef3c7',
          '--px-frame-hi': '#8b74c7',
          '--px-frame-lo': '#140f26',
          '--px-bg': '#15121d',
          '--px-bg-2': '#0f0c18',
          '--px-fg': '#f5f0ff',
          '--px-muted': '#a89ec4',
          '--px-accent': '#f59e0b',
          '--px-accent-fg': '#261304',
          '--px-btn-bg': '#322652',
          '--px-btn-bg2': '#211938',
          '--px-btn-hi': '#6f5ca3',
          '--px-btn-lo': '#120d21',
          '--px-btn-fg': '#fef3c7',
          '--px-badge-bg': '#120d21',
          '--px-badge-fg': '#fde68a',
        } as React.CSSProperties
      }
      onMouseDown={(e) => {
        backdropDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const shouldClose =
          backdropDownRef.current &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
        backdropDownRef.current = false;
        if (shouldClose) {
          soundEngine.playClick();
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label="3D 福瑞手办展示台"
    >
      <div
        ref={modalRef}
        className="px-modal flex h-[min(95dvh,760px)] max-h-[96dvh] w-full max-w-5xl flex-col overflow-hidden text-stone-100 [@media(max-height:480px)]:h-full [@media(max-height:480px)]:max-h-full"
      >
        {/* Top Header: strictly single-line flex-nowrap, zero subtitle */}
        <div className="px-modal-head shrink-0 flex-nowrap items-center justify-between gap-1.5 px-2.5 py-1.5 sm:gap-2 sm:px-4 [@media(max-height:480px)]:py-1 [[data-px-fullscreen=true]_&]:lg:px-5 [[data-px-fullscreen=true]_&]:lg:py-2">
          <div className="flex min-w-0 items-center gap-2">
            <div className="hidden h-7 w-7 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[#362859] shadow-[inset_0_2px_0_#7d67b8,inset_0_-2px_0_#19112b] sm:flex">
              <PixelUiIcon name="cube3d" size={16} />
            </div>
            <h2 className="truncate whitespace-nowrap text-sm font-black tracking-wide text-amber-100 sm:text-lg">
              3D 手办展示台
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <span className="px-plate hidden shrink-0 whitespace-nowrap sm:inline-flex">
              <PixelUiIcon name="honey" size={14} />
              <span className="tabular-nums">{honeyCoins.toLocaleString()}</span>
            </span>
            <span className="px-plate inline-flex shrink-0 whitespace-nowrap !px-1.5 sm:!px-2">
              <PixelUiIcon name="treasure" size={14} />
              <span className="tabular-nums">
                已收藏 {ownedUniqueCount}/{GACHA_ITEMS.length}
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="px-close"
              aria-label="关闭展示台"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Main Content Area: Left 3D Turntable + Right Compact Shelf */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-[#15121d] md:grid md:grid-cols-[minmax(0,1fr)_256px] lg:grid-cols-[minmax(0,1fr)_316px] [@media(min-width:768px)_and_(min-height:540px)]:grid-rows-[minmax(0,1fr)] [@media(min-width:768px)_and_(min-height:540px)]:overflow-hidden [@media(max-height:480px)_and_(min-width:768px)]:grid-rows-[minmax(0,1fr)] [@media(max-height:480px)_and_(min-width:768px)]:overflow-hidden [[data-px-fullscreen=true]_&]:md:grid-cols-[minmax(0,1fr)_360px]">
          {/* Left Column: 3D Stage & Active Figurine Details */}
          <div className="flex shrink-0 flex-col border-b-2 border-[var(--px-ink)] md:shrink md:border-r-2 md:border-b-0 [@media(min-width:768px)_and_(min-height:540px)]:min-h-0 [@media(min-width:768px)_and_(min-height:540px)]:overflow-hidden [@media(max-height:480px)_and_(min-width:768px)]:min-h-0 [@media(max-height:480px)_and_(min-width:768px)]:overflow-y-auto">
            {/* 3D Stage Container (controls docked outside viewport on <md or short landscape, overlaid on tall md+) */}
            <div className="relative flex flex-col md:min-h-0 md:flex-1 [@media(max-height:480px)]:order-1 [@media(max-height:480px)]:!flex-none">
              {/* Top Stage Control Bar: Showroom Lighting Presets + Turntable Controls */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 border-b-2 border-[var(--px-ink)] bg-[#141020] px-2 py-1.5 md:pointer-events-none md:absolute md:inset-x-2.5 md:top-2.5 md:z-10 md:border-b-0 md:bg-transparent md:p-0 [@media(max-height:480px)]:!static [@media(max-height:480px)]:!pointer-events-auto [@media(max-height:480px)]:!border-b-2 [@media(max-height:480px)]:!bg-[#141020] [@media(max-height:480px)]:!px-2 [@media(max-height:480px)]:!py-1 [@media(max-height:480px)]:gap-1">
                <div
                  className="pointer-events-auto flex flex-wrap items-center gap-1.5 [@media(max-height:480px)]:gap-1"
                  role="group"
                  aria-label="展柜灯光氛围切换"
                >
                  {STUDIO_ORDER.map((pid) => {
                    const p = STUDIO_PRESETS[pid];
                    const active = studioId === pid;
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setStudioId(pid);
                          saveLightingPreset(pid);
                        }}
                        aria-pressed={active}
                        data-active={active ? 'true' : undefined}
                        className={`px-btn px-2 py-1 text-[11px] [@media(max-height:480px)]:!min-h-0 [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-0.5 [@media(max-height:480px)]:!text-[10px] [@media(max-height:480px)]:whitespace-nowrap ${active ? 'px-btn-accent' : ''}`}
                      >
                        <PixelUiIcon name={p.icon} size={13} />
                        <span>{p.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Turntable Controls (Auto-Spin & Reset Hero View) */}
                <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 [@media(max-height:480px)]:gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setAutoSpin((prev) => !prev);
                    }}
                    aria-pressed={autoSpin}
                    data-active={autoSpin ? 'true' : undefined}
                    title={autoSpin ? '点击暂停展台自动旋转' : '点击开启展台自动旋转'}
                    className={`px-btn px-2 py-1 text-[11px] [@media(max-height:480px)]:!min-h-0 [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-0.5 [@media(max-height:480px)]:!text-[10px] [@media(max-height:480px)]:whitespace-nowrap ${
                      autoSpin ? '!border-emerald-300 !text-emerald-200' : ''
                    }`}
                  >
                    {autoSpin ? (
                      <Pause className="h-3 w-3 shrink-0" />
                    ) : (
                      <Play className="h-3 w-3 shrink-0" />
                    )}
                    <span>自动旋转</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleZoomStep(-0.55)}
                    title="放大视角"
                    aria-label="放大视角"
                    className="px-btn px-2 py-1 text-[11px] [@media(max-height:480px)]:!min-h-0 [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-0.5"
                  >
                    <Plus className="h-3 w-3 shrink-0" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleZoomStep(0.55)}
                    title="缩小视角"
                    aria-label="缩小视角"
                    className="px-btn px-2 py-1 text-[11px] [@media(max-height:480px)]:!min-h-0 [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-0.5"
                  >
                    <Minus className="h-3 w-3 shrink-0" />
                  </button>
                  <button
                    type="button"
                    onClick={handleResetView}
                    title="重置视角至正面展示角 (快捷键 R)"
                    aria-label="重置视角 (快捷键 R)"
                    className="px-btn px-2 py-1 text-[11px] [@media(max-height:480px)]:!min-h-0 [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-0.5 [@media(max-height:480px)]:!text-[10px] [@media(max-height:480px)]:whitespace-nowrap"
                  >
                    <RotateCcw className="h-3 w-3 shrink-0" />
                    <span className="hidden sm:inline [@media(max-height:480px)]:hidden">重置视角</span>
                    <kbd className="hidden border border-current/35 bg-black/35 px-1 text-[10px] leading-tight font-bold md:inline [@media(pointer:coarse)]:hidden [@media(max-height:480px)]:hidden">
                      R
                    </kbd>
                  </button>
                </div>
              </div>

              {/* WebGL Viewport */}
              <div
                className="relative h-[240px] shrink-0 overflow-hidden select-none md:h-auto md:min-h-[160px] md:shrink md:flex-1 [@media(max-height:480px)_and_(max-width:639px)]:!h-[152px] [@media(max-height:480px)_and_(min-width:640px)]:!h-[136px] [@media(max-height:480px)]:!flex-none"
                style={{ background: activeStudio.bgStyle }}
              >
                {/* Three.js Canvas Mount */}
                <div
                  ref={stageRef}
                  data-webgl2-ignore="true"
                  onContextMenu={(e) => e.preventDefault()}
                  className="absolute inset-0 h-full w-full touch-none cursor-grab active:cursor-grabbing"
                />

                {/* WebGL Fallback Notice */}
                {webglError && (
                  <div
                    role="alert"
                    className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#15121d]/95 p-6 text-center"
                  >
                    <PixelUiIcon name="sparkle" size={28} />
                    <p className="mt-2 max-w-md text-xs font-semibold text-rose-300 sm:text-sm">
                      {webglError}
                    </p>
                  </div>
                )}

                {/* Unowned Lock Hint Banner */}
                {isLocked && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-2.5 flex justify-center px-4 md:bottom-9">
                    <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 border-2 border-amber-400/75 bg-[#120d21]/95 px-3.5 py-1.5 text-xs font-bold text-amber-100 shadow-[3px_3px_0_#090714]">
                      <Lock className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                      <span>
                        {onOpenGachaMachine
                          ? '尚未拥有 · 抽盲盒解锁此手办'
                          : '尚未拥有 · 路线：福瑞夜市 → 风语酒馆 → 幸运扭蛋机'}
                      </span>
                      {onOpenGachaMachine && (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            onClose();
                            onOpenGachaMachine();
                          }}
                          className="px-btn px-btn-accent !min-h-0 !px-2.5 !py-0.5 !text-[11px]"
                        >
                          <PixelUiIcon name="fortune" size={12} />
                          <span>前往扭蛋机抽盲盒</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Claimed Set Bonus Floating Toast */}
                {setBonusToast && (
                  <div
                    role={setBonusToast.tone === 'err' ? 'alert' : 'status'}
                    aria-live={setBonusToast.tone === 'err' ? 'assertive' : 'polite'}
                    className="pointer-events-none absolute right-2.5 bottom-2 z-20 border-2 border-amber-300 bg-[#2b1f47]/95 px-3 py-1 text-xs font-black text-amber-100 shadow-[3px_3px_0_#090714]"
                  >
                    {setBonusToast.text}
                  </div>
                )}
              </div>

              {/* Bottom Interaction Hint (in-flow strip on <md, bottom-left overlay on md+) */}
              <div className="border-t-2 border-[var(--px-ink)] bg-[#120d21] px-2.5 py-1 text-center text-[11px] font-bold text-stone-200 md:pointer-events-none md:absolute md:bottom-2 md:left-2.5 md:z-10 md:border-2 md:bg-[#120d21]/90 md:py-0.5 md:text-left [@media(max-height:480px)]:hidden">
                <span className="md:hidden [@media(pointer:coarse)]:inline">拖拽旋转 · 双指缩放</span>
                <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                  拖拽 360° 旋转 · 上下俯仰 · 滚轮/双指缩放 · R 重置视角
                </span>
              </div>
            </div>

            {/* Curated Themed Figurine Collection Sets Compact Strip */}
            <div
              className="shrink-0 border-t-2 border-[var(--px-ink)] bg-[#141020] px-3 py-1.5 [@media(max-height:480px)]:order-3 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1 [[data-px-fullscreen=true]_&]:lg:px-5 [[data-px-fullscreen=true]_&]:lg:py-2"
              aria-label="手办主题图鉴套装"
            >
              <div className="flex items-center justify-between gap-2 text-[10px] font-black">
                <span className="inline-flex items-center gap-1.5 text-amber-200">
                  <PixelUiIcon name="trophy" size={12} />
                  <span>手办主题图鉴套装</span>
                  <span className="font-bold tabular-nums text-stone-300">
                    {collectionSetStatus.completedCount}/{collectionSetStatus.totalSets} 齐套
                  </span>
                </span>
                {collectionSetStatus.claimableCount > 0 ? (
                  <span className="border border-amber-300 bg-amber-950/85 px-1.5 py-0.5 text-[10px] font-black tabular-nums text-amber-200">
                    可领 {collectionSetStatus.claimableCount} 组套装赏金
                  </span>
                ) : (
                  <span className="text-[10px] font-bold text-stone-400">
                    集齐主题手办可领蜜罐币赏金
                  </span>
                )}
              </div>

              <div className="mt-1 grid grid-cols-2 gap-1.5 sm:grid-cols-2 lg:grid-cols-4 [@media(max-height:480px)_and_(min-width:640px)]:grid-cols-4 [@media(max-height:480px)_and_(min-width:640px)]:gap-1">
                {collectionSetStatus.sets.map((entry) => {
                  const { set, ownedCount, totalCount, claimed, claimable } = entry;
                  const pct =
                    totalCount > 0 ? Math.min(100, Math.round((ownedCount / totalCount) * 100)) : 0;
                  const focusTargetId =
                    set.itemIds.find((id) => (gachaOwned[id] ?? 0) > 0) ?? set.itemIds[0];

                  return (
                    <div
                      key={set.id}
                      title={`${set.title}：${set.subtitle}`}
                      className={`flex flex-col justify-between gap-1 border-2 px-2 py-1 transition [@media(max-height:480px)_and_(min-width:640px)]:gap-0.5 [@media(max-height:480px)_and_(min-width:640px)]:px-1.5 [@media(max-height:480px)_and_(min-width:640px)]:py-0.5 ${
                        claimable
                          ? 'border-amber-300 bg-[#2a1f3f] shadow-[inset_0_1px_0_rgba(253,224,71,0.3)]'
                          : claimed
                            ? 'border-emerald-500/70 bg-[#132620]'
                            : 'border-[var(--px-ink)] bg-[#1c172b] hover:border-[#6f5ca3]'
                      }`}
                    >
                      <button
                        ref={(el) => {
                          setInspectBtnRefs.current[set.id] = el;
                        }}
                        type="button"
                        onClick={() => {
                          if (focusTargetId) {
                            soundEngine.playClick();
                            setSelectedId(focusTargetId);
                          }
                        }}
                        aria-label={`查看套装「${set.title}」（${ownedCount}/${totalCount}）`}
                        className="flex w-full cursor-pointer flex-col gap-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 [@media(max-height:480px)_and_(min-width:640px)]:gap-0.5"
                      >
                        <div className="flex w-full items-center justify-between gap-1 text-[10px] leading-tight">
                          <span className="truncate font-black text-stone-100">{set.title}</span>
                          <span className="shrink-0 font-black tabular-nums text-amber-200">
                            {ownedCount}/{totalCount}
                          </span>
                        </div>
                        <div className="h-1 w-full overflow-hidden border border-black/70 bg-[#090714]">
                          <div
                            className="h-full transition-all duration-300"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: claimed ? '#34d399' : set.accentColor,
                            }}
                          />
                        </div>
                      </button>
                      {claimable ? (
                        <button
                          type="button"
                          onClick={() => handleClaimSetBonus(set.id)}
                          className="px-btn px-btn-accent w-full justify-center !px-1 !py-0.5 !text-[10px] tabular-nums [@media(max-height:480px)_and_(min-width:640px)]:!min-h-[20px]"
                        >
                          <PixelUiIcon name="honey" size={10} />
                          <span>+{set.rewardCoins} 蜜罐币</span>
                        </button>
                      ) : (
                        <div className="flex items-center justify-between gap-1 text-[10px] font-bold leading-none tabular-nums">
                          <span className={`whitespace-nowrap shrink-0 ${claimed ? 'text-emerald-300' : 'text-stone-400'}`}>
                            {claimed ? '已领 ✓' : '集齐奖励'}
                          </span>
                          <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap font-black text-amber-300">
                            <PixelUiIcon name="honey" size={9} />
                            <span>+{set.rewardCoins} 蜜罐币</span>
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Bottom Info Bar */}
            <div className="shrink-0 border-t-2 border-[var(--px-ink)] bg-[#191524] px-3.5 py-2 [@media(max-height:480px)]:order-2 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1 [@media(max-height:480px)_and_(min-width:640px)]:py-1 [[data-px-fullscreen=true]_&]:lg:px-5 [[data-px-fullscreen=true]_&]:lg:py-3">
              {selectedId === 'avatar' || !activeItem ? (
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 [@media(max-height:480px)]:gap-1.5">
                      <PixelUiIcon name={SPECIES_UI_ICON[character.species] ?? 'paw'} size={18} />
                      <h3 className="truncate text-sm font-black text-amber-100 [@media(max-height:480px)]:text-xs">
                        {character.nickname}
                      </h3>
                      <span className="border-2 border-amber-400/60 bg-amber-950/75 px-2 py-0.5 text-[11px] font-bold text-amber-200 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0 [@media(max-height:480px)]:text-[10px]">
                        专属 3D 角色
                      </span>
                      <span className="border-2 border-[var(--px-ink)] bg-[#251e38] px-2 py-0.5 text-[11px] font-bold text-stone-200 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0 [@media(max-height:480px)]:text-[10px]">
                        {speciesMeta.label}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-stone-300 [@media(max-height:480px)]:mt-0.5 [@media(max-height:480px)]:line-clamp-2 [@media(max-height:480px)]:leading-snug [@media(max-height:480px)]:text-[11px]">
                      根据你的角色工坊所选物种与 7 套专属时装实时生成的 3D 体素福瑞手办，拖拽即可全方位欣赏！
                    </p>
                  </div>
                </div>
              ) : (
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      {isLocked ? (
                        <PixelUiIcon name="lock" size={16} />
                      ) : (
                        <PixelUiIcon name={getGachaItemIcon(activeItem)} size={18} />
                      )}
                      <h3 className="truncate text-sm font-black text-stone-100">
                        {activeItem.name}
                      </h3>
                      {activeRarityMeta && (
                        <span
                          className="border-2 px-2 py-0.5 text-[11px] font-bold"
                          style={{
                            color: activeRarityMeta.textColor,
                            backgroundColor: activeRarityMeta.bgColor,
                            borderColor: activeRarityMeta.borderColor,
                          }}
                        >
                          {activeRarityMeta.label}
                        </span>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 border-2 border-amber-400/50 bg-amber-950/75 px-2 py-0.5 text-[10px] font-bold tabular-nums text-amber-200">
                        <PixelUiIcon name="honey" size={10} />
                        <span>
                          重复自动返还 +{GACHA_DUPLICATE_REFUND_COINS[activeItem.rarity]}
                        </span>
                      </span>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 border-2 px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
                          isLocked
                            ? 'border-stone-600 bg-stone-900 text-stone-300'
                            : 'border-emerald-400/70 bg-emerald-950/80 text-emerald-200'
                        }`}
                      >
                        {isLocked ? (
                          <span>未解锁</span>
                        ) : (
                          <>
                            <PixelUiIcon name="check" size={12} />
                            <span>已拥有 ×{activeOwnedCount}</span>
                          </>
                        )}
                      </span>
                    </div>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-stone-300 [@media(max-height:480px)_and_(min-width:640px)]:mt-0.5 [@media(max-height:480px)_and_(min-width:640px)]:text-[11px]">
                    {isLocked
                      ? '封印在星霜水晶中的神秘手办——前往风语酒馆幸运扭蛋机解锁后即可点亮真身！'
                      : activeItem.desc}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center justify-between gap-2 [@media(max-height:480px)_and_(min-width:640px)]:hidden">
                    <p className="min-w-0 truncate text-[11px] italic text-amber-200/85">
                      {isLocked
                        ? '路线指引：福瑞夜市 → 风语酒馆 → 角落幸运扭蛋机'
                        : activeItem.flavor}
                    </p>
                    {isLocked && onOpenGachaMachine && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          onClose();
                          onOpenGachaMachine();
                        }}
                        className="px-btn px-btn-accent shrink-0 !min-h-0 !px-2.5 !py-0.5 !text-[11px]"
                      >
                        <PixelUiIcon name="fortune" size={11} />
                        <span>前往扭蛋机抽盲盒</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Compact Figurine Shelf */}
          <div className="flex shrink-0 flex-col bg-[#161320] md:min-h-[240px] md:shrink [@media(min-width:768px)_and_(min-height:540px)]:min-h-0 [@media(min-width:768px)_and_(min-height:540px)]:overflow-hidden [@media(max-height:480px)_and_(min-width:768px)]:min-h-0 [@media(max-height:480px)_and_(min-width:768px)]:overflow-hidden">
            {/* Top Controls: Pinned Avatar + Pity Gauge + Rarity Filter Pills */}
            <div className="shrink-0 border-b-2 border-[var(--px-ink)] p-2 [@media(max-height:480px)]:p-1.5 [[data-px-fullscreen=true]_&]:lg:p-3">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setSelectedId('avatar');
                }}
                className={`flex w-full cursor-pointer items-center gap-2 border-2 px-2.5 py-1.5 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1 text-left transition ${
                  selectedId === 'avatar'
                    ? 'border-amber-300 bg-[#2d2147] shadow-[inset_0_2px_0_rgba(253,224,71,0.25),2px_2px_0_#090714]'
                    : 'border-[var(--px-ink)] bg-[#1f1930] hover:border-amber-400/60 hover:bg-[#27203d]'
                }`}
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-amber-400/60 bg-amber-950/70 [@media(max-height:480px)]:h-6 [@media(max-height:480px)]:w-6">
                  <PixelUiIcon name={SPECIES_UI_ICON[character.species] ?? 'paw'} size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                    <span className="truncate text-xs font-black text-amber-100">
                      我的 3D 角色
                    </span>
                  </div>
                  <div className="truncate text-[10px] text-stone-300 [@media(max-height:480px)]:hidden">
                    {character.nickname}
                  </div>
                </div>
                <span className="shrink-0 border border-amber-400/60 bg-amber-950/80 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
                  定制
                </span>
              </button>

              {/* Compact Pity Progress Gauge */}
              <div
                className="mt-1.5 border-2 border-[var(--px-ink)] bg-[#120e1d] px-2 py-1.5 shadow-[inset_0_1px_0_rgba(139,116,199,0.2)] [@media(max-height:480px)]:mt-1 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-1"
                aria-label="幸运扭蛋保底进度"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] font-bold">
                  <span className="inline-flex items-center gap-1 text-amber-200">
                    <PixelUiIcon name="fortune" size={12} />
                    <span>保底进度</span>
                  </span>
                  <span className="tabular-nums text-stone-400">累计 {townMeta.gachaSpins} 抽</span>
                </div>

                {/* Epic & Legendary Pity Rows (2-col side-by-side on short landscape) */}
                <div className="mt-1 space-y-1 [@media(max-height:480px)_and_(min-width:640px)]:grid [@media(max-height:480px)_and_(min-width:640px)]:grid-cols-2 [@media(max-height:480px)_and_(min-width:640px)]:gap-1.5 [@media(max-height:480px)_and_(min-width:640px)]:space-y-0">
                  <div>
                    <div className="flex items-center justify-between text-[10px] leading-tight tabular-nums">
                      <span className="font-bold text-purple-300">
                        史诗 {pityStats.epicCount}/{GACHA_PITY_EPIC_THRESHOLD}
                      </span>
                      <span className="font-bold text-purple-200">
                        {pityStats.allEpicPlusOwned
                          ? '史诗+全齐'
                          : pityStats.epicRemaining <= 1
                            ? '下抽必出'
                            : `还差 ${pityStats.epicRemaining} 抽`}
                      </span>
                    </div>
                    <div className="mt-0.5 h-1.5 w-full overflow-hidden border border-[var(--px-ink)] bg-[#090714]">
                      <div
                        className="h-full bg-purple-400 transition-all duration-300"
                        style={{
                          width: `${pityStats.allEpicPlusOwned ? 100 : pityStats.epicPct}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Legendary Pity Row */}
                  <div>
                    <div className="flex items-center justify-between text-[10px] leading-tight tabular-nums">
                      <span className="font-bold text-amber-300">
                        传说 {pityStats.legendaryCount}/{GACHA_PITY_LEGENDARY_THRESHOLD}
                      </span>
                      <span className="font-bold text-amber-200">
                        {pityStats.allLegendaryOwned
                          ? '传说全齐'
                          : pityStats.legendaryRemaining <= 1
                            ? '下抽必出'
                            : `还差 ${pityStats.legendaryRemaining} 抽`}
                      </span>
                    </div>
                    <div className="mt-0.5 h-1.5 w-full overflow-hidden border border-[var(--px-ink)] bg-[#090714]">
                      <div
                        className="h-full bg-amber-400 transition-all duration-300"
                        style={{
                          width: `${pityStats.allLegendaryOwned ? 100 : pityStats.legendaryPct}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Duplicate Auto-Refund Indicator */}
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-1.5 gap-y-0.5 border-t border-[#3b2f5c] pt-1 text-[10px] font-bold tabular-nums [@media(max-height:480px)]:mt-1 [@media(max-height:480px)]:pt-0.5">
                  <span className="inline-flex shrink-0 items-center gap-1 text-amber-200">
                    <PixelUiIcon name="honey" size={10} />
                    <span>重复返币</span>
                  </span>
                  <span className="whitespace-nowrap text-stone-300">
                    普+{GACHA_DUPLICATE_REFUND_COINS.common} · 稀+{GACHA_DUPLICATE_REFUND_COINS.rare} · 史+{GACHA_DUPLICATE_REFUND_COINS.epic} · 传+{GACHA_DUPLICATE_REFUND_COINS.legendary}
                  </span>
                </div>
              </div>

              {/* Rarity Filter Pills: 全部 / 普通 / 稀有 / 史诗 / 传说 */}
              <div
                className="mt-1.5 grid grid-cols-5 gap-1 [@media(max-height:480px)]:mt-1"
                role="tablist"
                aria-label="手办稀有度筛选"
                onKeyDown={(e) => {
                  if (e.altKey || e.ctrlKey || e.metaKey) return;
                  const focusedIdx = rarityTabRefs.current.findIndex((btn) => btn === e.target);
                  const curIdx =
                    focusedIdx >= 0
                      ? focusedIdx
                      : RARITY_FILTER_OPTIONS.findIndex((opt) => opt.id === rarityFilter);
                  if (curIdx < 0) return;
                  let nextIdx: number | null = null;
                  if (e.key === 'ArrowRight') {
                    nextIdx = (curIdx + 1) % RARITY_FILTER_OPTIONS.length;
                  } else if (e.key === 'ArrowLeft') {
                    nextIdx =
                      (curIdx - 1 + RARITY_FILTER_OPTIONS.length) % RARITY_FILTER_OPTIONS.length;
                  } else if (e.key === 'Home') {
                    nextIdx = 0;
                  } else if (e.key === 'End') {
                    nextIdx = RARITY_FILTER_OPTIONS.length - 1;
                  }
                  if (nextIdx === null) return;
                  e.preventDefault();
                  e.stopPropagation();
                  const nextOpt = RARITY_FILTER_OPTIONS[nextIdx];
                  if (!nextOpt) return;
                  soundEngine.playClick();
                  setRarityFilter(nextOpt.id);
                  rarityTabRefs.current[nextIdx]?.focus({ preventScroll: true });
                }}
              >
                {RARITY_FILTER_OPTIONS.map((opt, idx) => {
                  const active = rarityFilter === opt.id;
                  const rMeta = opt.id === 'all' ? null : TOWN_RARITY_META[opt.id];
                  const stat = rarityStats[opt.id];
                  return (
                    <button
                      key={opt.id}
                      id={`gacha3d-tab-${opt.id}`}
                      ref={(el) => {
                        rarityTabRefs.current[idx] = el;
                      }}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-controls="gacha3d-shelf-panel"
                      tabIndex={active ? 0 : -1}
                      title={`${opt.label}（已收集 ${stat.owned}/${stat.total}）`}
                      onClick={() => {
                        soundEngine.playClick();
                        setRarityFilter(opt.id);
                      }}
                      data-active={active ? 'true' : undefined}
                      className="px-tab w-full justify-center gap-1 !px-1 !py-1 text-[11px] [@media(max-height:480px)]:!py-0.5 [@media(max-height:480px)]:text-[10px]"
                      style={
                        active && rMeta
                          ? {
                              borderColor: rMeta.color,
                              backgroundColor: rMeta.bgColor,
                              backgroundImage: 'none',
                              color: rMeta.textColor,
                            }
                          : undefined
                      }
                    >
                      {rMeta && (
                        <span
                          className="inline-block h-1.5 w-1.5 shrink-0 border border-black/70"
                          style={{ backgroundColor: rMeta.color }}
                        />
                      )}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Subtle Filter Count + Owned-Only Toggle Strip */}
              <div className="mt-1.5 flex items-center justify-between gap-2 px-0.5 text-[10px] [@media(max-height:480px)]:mt-1">
                <span className="truncate font-bold tabular-nums text-stone-300">
                  显示 {filteredItems.length} 件 · 已拥有 {rarityStats[rarityFilter].owned}/
                  {rarityStats[rarityFilter].total}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setOwnedOnly((prev) => !prev);
                  }}
                  aria-pressed={ownedOnly}
                  className={`shrink-0 cursor-pointer border px-1.5 py-0.5 text-[10px] font-bold transition ${
                    ownedOnly
                      ? 'border-emerald-400/80 bg-emerald-950/85 text-emerald-200'
                      : 'border-[#4d3f70] bg-[#1b152b] text-stone-300 hover:border-amber-400/60 hover:text-amber-100'
                  }`}
                >
                  {ownedOnly ? '仅看已有 · 开' : '仅看已有'}
                </button>
              </div>
            </div>

            {/* Scrollable Figurine Shelf */}
            <div
              id="gacha3d-shelf-panel"
              role="tabpanel"
              aria-labelledby={`gacha3d-tab-${rarityFilter}`}
              className="max-h-[340px] space-y-1.5 overflow-y-auto p-2 md:max-h-none md:min-h-0 md:flex-1 [@media(max-height:480px)]:space-y-1 [@media(max-height:480px)]:p-1.5 [[data-px-fullscreen=true]_&]:lg:p-3"
            >
              {filteredItems.length === 0 ? (
                <div className="border-2 border-dashed border-[#4d3f70] bg-[#1c172b] px-3 py-8 text-center text-xs text-stone-300">
                  还没有扭到该分类的手办哦，快去风语酒馆的幸运扭蛋机试试手气吧！
                </div>
              ) : (
                filteredItems.map((item) => {
                  const count = gachaOwned[item.id] ?? 0;
                  const owned = count > 0;
                  const active = selectedId === item.id;
                  const rMeta = TOWN_RARITY_META[item.rarity];

                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        soundEngine.playClick();
                        setSelectedId(item.id);
                      }}
                      className={`flex w-full cursor-pointer items-center gap-2.5 border-2 px-2.5 py-2 [@media(max-height:480px)]:gap-2 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1 text-left transition ${
                        active
                          ? 'border-amber-300 bg-[#2d2247] shadow-[inset_0_2px_0_rgba(253,224,71,0.22),2px_2px_0_#090714]'
                          : owned
                            ? 'border-[var(--px-ink)] bg-[#1f1930] hover:border-[#6f5ca3] hover:bg-[#261f3b]'
                            : 'border-[var(--px-ink)] bg-[#130f1e] opacity-80 hover:opacity-100'
                      }`}
                    >
                      <div
                        className="flex h-8 w-8 shrink-0 items-center justify-center border-2"
                        style={{
                          backgroundColor: owned ? rMeta.bgColor : '#18181b',
                          borderColor: owned ? rMeta.borderColor : '#3f3f46',
                        }}
                      >
                        {owned ? (
                          <PixelUiIcon name={getGachaItemIcon(item)} size={18} />
                        ) : (
                          <PixelUiIcon name="lock" size={14} className="opacity-70" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-bold text-stone-100">
                          {item.name}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          <span
                            className="inline-block h-2 w-2 border border-black/70"
                            style={{ backgroundColor: rMeta.color }}
                          />
                          <span
                            className="text-[10px] font-bold"
                            style={{ color: rMeta.textColor }}
                          >
                            {rMeta.label}
                          </span>
                        </div>
                      </div>
                      <div className="shrink-0">
                        {owned ? (
                          <span className="border border-emerald-400/60 bg-emerald-950/80 px-1.5 py-0.5 text-[10px] font-black tabular-nums text-emerald-200">
                            ×{count}
                          </span>
                        ) : (
                          <span className="border border-stone-700 bg-stone-900 px-1.5 py-0.5 text-[10px] font-bold text-stone-400">
                            未解锁
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
