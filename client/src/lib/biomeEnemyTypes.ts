import type { BiomeBackdropStyle } from './dungeonBiomes';
import type { EnemyKind, EnemyProjectile } from './dungeonEnemies';

// ============================================================================
// 24 Biomes × 20 Unique Biome-Native Enemies = 480 Distinct Enemy Architecture
// Every biome has 20 unique named enemies with custom visual costumes/props
// AND custom signature combat movesets & projectile styles.
// ============================================================================

export type BiomeHeadgear =
  // Stage 1
  | 'leafCrown'
  | 'mushroomCap'
  | 'antlerCrest'
  | 'vineHood'
  | 'sunHeaddress'
  | 'jadeMask'
  | 'templePlume'
  | 'furHood'
  | 'iceCrown'
  | 'frostHorns'
  | 'sporeCap'
  | 'biolumAntenna'
  | 'lilyPadHat'
  | 'boneMask'
  | 'frostingSwirl'
  | 'lollipopCrown'
  | 'waferHat'
  | 'foxMask'
  | 'roninStrawHat'
  | 'sakuraRibbon'
  | 'windupKey'
  | 'paperCrown'
  | 'clownPom'
  // Stage 2
  | 'knightPlume'
  | 'ironCrown'
  | 'jesterBells'
  | 'prismTiara'
  | 'quartzSpikes'
  | 'gradCap'
  | 'monitorCap'
  | 'paperPlaneHat'
  | 'headsetMic'
  | 'coffeeMugHat'
  | 'stripedCap'
  | 'sirenLight'
  | 'pharaohNemes'
  | 'anubisEars'
  | 'mummyWrap'
  | 'brassGoggles'
  | 'topHatGear'
  | 'floatingBook'
  | 'wizardCone'
  // Stage 3
  | 'magmaHorns'
  | 'obsidianCrown'
  | 'ufoDome'
  | 'triEyeVisor'
  | 'neonVisor'
  | 'holoCatEars'
  | 'coralCrown'
  | 'diverHelmet'
  | 'starHalo'
  | 'crescentCrown'
  | 'ghostHood'
  | 'pumpkinHead'
  | 'imperialCrown'
  | 'angelHalo'
  | 'wireframeCube'
  | 'binaryHalo';

export type BiomeBackProp =
  | 'none'
  | 'leafCape'
  | 'stoneWings'
  | 'iceSpikes'
  | 'sporeGlowSac'
  | 'swampReeds'
  | 'candyRibbon'
  | 'sakuraBranches'
  | 'toyKeyGear'
  | 'royalCloak'
  | 'crystalClusters'
  | 'schoolBackpack'
  | 'officeCape'
  | 'ironChains'
  | 'goldenScarab'
  | 'steamPipes'
  | 'orbitPages'
  | 'lavaMantle'
  | 'alienTendrils'
  | 'cyberWings'
  | 'kelpFins'
  | 'zodiacRing'
  | 'soulLanterns'
  | 'silkRibbons'
  | 'glitchTrail';

export type BiomeWeaponProp =
  | 'none'
  | 'vineSpear'
  | 'jadeStaff'
  | 'icicleLance'
  | 'sporeWand'
  | 'bogClub'
  | 'candyCane'
  | 'katana'
  | 'toyMallet'
  | 'broadSword'
  | 'crystalHalberd'
  | 'giantRuler'
  | 'chalkRifle'
  | 'staplerGun'
  | 'wardenBaton'
  | 'khopesh'
  | 'brassWrench'
  | 'quillWand'
  | 'magmaAxe'
  | 'plasmaBlaster'
  | 'neonBlade'
  | 'coralTrident'
  | 'starScepter'
  | 'reaperScythe'
  | 'jadeHalberd'
  | 'codeCursor';

export type BiomeAuraStyle =
  | 'none'
  | 'leaves'
  | 'goldDust'
  | 'snowflakes'
  | 'spores'
  | 'bubbles'
  | 'sprinkles'
  | 'petals'
  | 'confetti'
  | 'embers'
  | 'prisms'
  | 'chalkDust'
  | 'coffeeSteam'
  | 'sparks'
  | 'sandSwirl'
  | 'steamPuff'
  | 'runes'
  | 'lavaSparks'
  | 'plasmaRings'
  | 'neonGlitch'
  | 'waterDrops'
  | 'starlight'
  | 'soulWisps'
  | 'holyGlow'
  | 'binaryBits';

export type BiomeSignatureSkill =
  | 'shockwaveSlam'   // Dual ground-hugging seismic shockwaves
  | 'spiralNova'      // Rotating multi-arm spiral volley
  | 'homingSwarm'     // Guided tracking projectiles
  | 'boomerangFan'    // Returning curved boomerang pair
  | 'clusterMortar'   // Arcing shell that splits into 6 pellets mid-air
  | 'laserCross'      // Fast 4-way (+ or x) laser cross burst
  | 'sineStream'      // Undulating sine-wave rapid ribbon
  | 'ricochetShot'    // Wall-bouncing projectiles (bouncesLeft: 3)
  | 'dashBlink'       // Shadow-step burst dash + radial shot
  | 'shieldCounter'   // Brief frontal guard + 3-way counter fan
  | 'venomLob'        // High-gravity corrosive droplets fan
  | 'frostNova'       // 6-way hexagonal crystal ring
  | 'flameBreath'     // Dense short-range cone spray
  | 'meteorDrop'      // Overhead raining shots above player
  | 'orbitRing'       // 8-way circular bullet-hell ring
  | 'splitDeath'      // Mid-fight spread + 8-way parting burst on death
  | 'leapQuake'       // High hop + landing shockwave
  | 'sniperBurst'     // High-speed 3-round aimed lance cadence
  | 'glitchWarp'      // Phase-shift micro-teleport + X-shot
  | 'twinVolley';     // Staggered alternating 3+4 spread waves

export interface BiomeEnemySkin {
  primary: string;
  secondary: string;
  accent: string;
  glow: string;
  headgear: BiomeHeadgear;
  backProp: BiomeBackProp;
  weaponProp: BiomeWeaponProp;
  aura: BiomeAuraStyle;
  scale?: number;
}

export interface BiomeCombatBehavior {
  skill: BiomeSignatureSkill;
  cooldownMs: number;
  projColor: string;
  projKind: NonNullable<EnemyProjectile['kind']>;
  bulletCount: number;
  bulletSpeed: number;
  hpMult: number;
  speedMult: number;
}

export interface BiomeEnemySpec {
  id: string;
  biome: BiomeBackdropStyle;
  name: string;
  archetype: Exclude<EnemyKind, 'boss'>;
  skin: BiomeEnemySkin;
  combat: BiomeCombatBehavior;
}

// ============================================================================
// Progressive Floor Difficulty & Bullet Density Curve (1-1 -> 3-5)
// Keeps 1-1 / 1-2 welcoming and readable, ramping smoothly into Stage 2 & 3!
// ============================================================================
export interface FloorDifficultyProfile {
  floorDepth: number;
  stage: 1 | 2 | 3;
  /** Scales projectile speed (1-1: 0.64x -> 1-5: 0.80x -> 2-5: 0.95x -> 3-5: 1.06x) */
  projSpeedMult: number;
  /** Scales non-boss AI attack cadence dt (1-1: 0.62x -> 1-5: 0.82x -> 2-5: 0.98x -> 3-5: 1.10x) */
  cadenceScale: number;
  /** Scales enemy movement speed (1-1: 0.82x -> 1-5: 0.92x -> 2-5: 1.00x -> 3-5: 1.08x) */
  moveSpeedMult: number;
  /** Multiplier for multi-bullet skill counts (1-1: 0.34 -> 3-5: 1.00) */
  bulletDensityScale: number;
  /** Symmetric radial ring bullet count (1-1: 3 -> 1-3: 4 -> 1-5: 5 -> 2-3: 6 -> 3-1+: 8) */
  radialRingCount: number;
  /** Max bullets a single normal enemy attack wave may emit */
  maxBulletsPerWave: number;
  /** Soft room-wide cap on live enemy projectiles (non-boss) */
  maxRoomProjectiles: number;
  /** Max pellets released by mid-air cluster splits */
  maxSplitCount: number;
  /** Multiplier applied to biome signature skill cooldown (1-1: 2.15x slower -> 3-5: 0.86x) */
  signatureCooldownMult: number;
  /** Whether enemy projectiles may gently home toward the player */
  allowHoming: boolean;
  /** Max regular combat-room enemy count on very early floors (null = no cap) */
  maxCombatRoomEnemies: number | null;
}

export function getFloorDifficultyProfile(floorDepth: number): FloorDifficultyProfile {
  const safeDepth =
    typeof floorDepth === 'number' && Number.isFinite(floorDepth) ? floorDepth : 1;
  const depth = Math.max(1, Math.min(15, Math.round(safeDepth)));
  const stage: 1 | 2 | 3 = depth <= 5 ? 1 : depth <= 10 ? 2 : 3;
  // Normalized 0..1 progress from 1-1 (0) to 3-5 (1)
  const t = (depth - 1) / 14;

  const projSpeedMult = Number((0.64 + t * 0.42).toFixed(3));
  const cadenceScale = Number((0.62 + t * 0.48).toFixed(3));
  const moveSpeedMult = Number((0.82 + t * 0.26).toFixed(3));
  const bulletDensityScale = Number((0.34 + t * 0.66).toFixed(3));
  const signatureCooldownMult = Number((2.15 - t * 1.29).toFixed(3));

  const radialRingCount =
    depth <= 1 ? 3 : depth <= 3 ? 4 : depth <= 5 ? 5 : depth <= 8 ? 6 : depth <= 10 ? 7 : 8;
  const maxBulletsPerWave =
    depth <= 2 ? 2 : depth <= 4 ? 3 : depth <= 6 ? 4 : depth <= 8 ? 5 : depth <= 10 ? 6 : depth <= 12 ? 7 : depth <= 14 ? 8 : 10;
  const maxRoomProjectiles =
    depth <= 1 ? 10 : depth <= 2 ? 12 : depth <= 3 ? 15 : depth <= 4 ? 18 : depth <= 5 ? 22 : depth <= 7 ? 28 : depth <= 10 ? 38 : depth <= 13 ? 52 : 64;
  const maxSplitCount =
    depth <= 2 ? 2 : depth <= 5 ? 3 : depth <= 8 ? 4 : depth <= 10 ? 5 : 6;
  const allowHoming = depth >= 4;
  const maxCombatRoomEnemies = depth === 1 ? 3 : depth === 2 ? 4 : null;

  return {
    floorDepth: depth,
    stage,
    projSpeedMult,
    cadenceScale,
    moveSpeedMult,
    bulletDensityScale,
    radialRingCount,
    maxBulletsPerWave,
    maxRoomProjectiles,
    maxSplitCount,
    signatureCooldownMult,
    allowHoming,
    maxCombatRoomEnemies,
  };
}
