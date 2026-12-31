import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { EDITION } from '../lib/editionConfig';
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Flame,
  Home,
  Keyboard,
  Lock,
  Map as MapIcon,
  RotateCcw,
  Search,
  ShieldCheck,
  Swords,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import {
  GAME_SETTINGS_CHANGED_EVENT,
  loadGameSettings,
  type GameSettings,
} from '../lib/gameSettings';
import type { CharacterConfig, PetConfig } from '../lib/character';
import type { WorldZone } from '../lib/world';
import {
  bevelRect,
  drawWorldCharacter,
  drawWorldPet,
  rect,
} from '../lib/pixelRenderer';
import { drawNb3ActionPose } from '../lib/nb3SpriteEngine';
import {
  disposeModularSpriteScratch,
  drawModularBiomeBgWall,
  drawModularBiomePlatform,
} from '../lib/modularHdSprites';
import {
  getFreshVisibleDialogs,
  hasCachedVisibleDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { resolvePlayerNb3ActionId } from '../lib/nb3Customization';
import { soundEngine } from '../lib/sound';
import { weaponSfx, playRelicSynergyProcSfx } from '../lib/weaponSfx';
import { dungeonBgmEngine, type ActiveBgmStatus } from '../lib/dungeonBgm';
import type { BgmMood } from '../lib/dungeonBgmTracks';
import {
  KEYBINDS_CHANGED_EVENT,
  getActionPrimaryLabel,
  getActionShortLabel,
  isActionInSet,
  loadKeybinds,
  normalizeKeyboardEvent,
  normalizeMouseButton,
  saveKeybinds,
  type DungeonActionId,
  type InputCode,
  type KeybindMap,
} from '../lib/keybinds';
import {
  DungeonTouchControls,
  type DungeonTouchAction,
  type TouchDirectionState,
} from './DungeonTouchControls';
import { subscribeGamepadFrame } from '../lib/gamepadEngine';
import {
  disposePixelcoreLightingResources,
  isPixelcoreReducedMotion,
} from '../lib/pixelcoreLighting2D';
import { clearCompositedBackdropCache } from '../lib/hdSceneBackdrop';
import { useVisibilityPause } from '../lib/useVisibilityPause';
const KeybindSettingsModal = lazy(() =>
  import('./KeybindSettingsModal').then((m) => ({ default: m.KeybindSettingsModal })),
);
import { FurryClassSelectModal, type SavedRoguelikeRunSummary } from './FurryClassSelectModal';
import { DungeonMiniMap } from './DungeonMiniMap';
import {
  INITIAL_RUN_TALENTS,
  InstructorUpgradeModal,
  SUMMON_SLOT_STEPS,
  UNIVERSAL_TALENT_KEYS,
  getTalentCost,
  getTalentDisplayMeta,
  getTalentMaxLevel,
  type RunTalents,
  type TalentKey,
} from './InstructorUpgradeModal';
const AdminDebugModal = lazy(() =>
  import('./AdminDebugModal').then((m) => ({ default: m.AdminDebugModal })),
);
const DungeonCodexModal = lazy(() =>
  import('./DungeonCodexModal').then((m) => ({ default: m.DungeonCodexModal })),
);
const DungeonVictoryCertificateModal = lazy(() =>
  import('./DungeonVictoryCertificateModal').then((m) => ({ default: m.DungeonVictoryCertificateModal })),
);
import {
  appendDungeonClearRecord,
  loadDungeonClearRecords,
  wasLastDungeonClearRecordPersisted,
  type DungeonClearRecord,
} from '../lib/dungeonClearRecords';
import {
  DUNGEON_BUILD_SYNERGIES,
  DUNGEON_RELICS,
  RELIC_RARITY_META,
  RELIC_SYNERGY_META,
  computeActiveRelicSynergies,
  computeRelicBonuses,
  detectTriggeredSynergyProfiles,
  getActiveSynergyVisualProfiles,
  getRelicDef,
  markRelicDiscovered,
  rollRelicChoices,
  type DungeonBuildSynergyDef,
  type DungeonRelicDef,
  type DungeonRelicId,
  type RelicSynergyId,
  type SynergyVisualProfile,
} from '../lib/dungeonRelics';
import {
  BINDING_MAP,
  DUNGEON_BINDING_PRESETS,
  loadSavedBindingPrefs,
  matchesBindingPreset,
  normalizeBindings,
  resolveBindingRules,
  type DungeonBindingId,
} from '../lib/dungeonBindings';
import {
  recordHallOfGodsAttempt,
  recordHallOfGodsClear,
  resolveHallOfGodsBiome,
} from '../lib/hallOfGods';
import {
  describeBossHazardCause,
  drawBossOffscreenIndicators,
  type BossLethalCauseKind,
} from '../lib/bossEdgeIndicators';
const HallOfGodsModal = lazy(() =>
  import('./HallOfGodsModal').then((m) => ({ default: m.HallOfGodsModal })),
);
import { tryAddTownHoneyCoins } from '../lib/townEconomy';
import { consumeAndResolveRunBonuses } from '../lib/townGameplayLoop';
import { earshotAudio } from '../lib/earshotAudio';
import { getBossPhaseRoar, resolveBossAIScript } from '../lib/dungeonBossCatalog24';
import {
  drawBossArenaHazards,
  ensureBossRuntime,
  resolveBossIncomingDamage,
  updateAndCheckBossHazards,
  type BossArenaHazard,
} from '../lib/dungeonBossEngine';
import {
  drawSecretWall,
  spawnSecretWallForRoom,
  type SecretWallEntity,
} from '../lib/dungeonSecretWalls';
import {
  WEBGL2_PREFS_EVENT,
  loadWebGL2Prefs,
  saveWebGL2Prefs,
  type WebGL2CrtLevel,
  type WebGL2UserPrefs,
} from '../lib/webgl2/webgl2Config';
import {
  buildDungeonBiomeLut,
  isWebGL2SurfaceActive,
  setWebGL2LutOverride,
  setWebGL2ManualTransition,
  triggerWebGL2Reveal,
  type WebGL2TransitionStyle,
} from '../lib/webgl2/webgl2EffectsState';
import {
  drawCastSigilVfx,
  drawEquippedWeaponRarityAura,
  drawShapedParticle,
  drawSlashRarityEscalation,
  drawWarriorSlashMotif,
  getWeaponVfxProfile,
  type CastSigilVfx,
  type ParticleShape,
  type ShapedParticle,
} from '../lib/weaponSignatureVfx';
import {
  drawPixelfxEffect,
  type PixelfxEffectEntity,
  type PixelfxKind,
} from '../lib/pixelfxKineticVfx';
import {
  PixelFxManager,
  type PixelFxId,
  type PixelFxPaletteName,
} from '../lib/pixelfxEngine';
import {
  FURRY_WEAPONS,
  GATLING_ELEMENTS,
  MAX_SUMMON_SLOTS,
  RAINBOW_COLORS,
  RARITY_META,
  TOTAL_WEAPON_COUNT,
  ZENITH_BLADE_PALETTES,
  drawAimReticle,
  drawBlackHole,
  drawChainLightning,
  drawEquippedFurryWeapon,
  drawFallingStar,
  drawMeowCat,
  drawMinion,
  drawMuzzleFlash,
  drawPrismLaser,
  drawProjectile,
  drawWeaponSlashVfx,
  drawWhipLashVfx,
  drawWhipTagVfx,
  drawZenithSword,
  getClassWeaponCount,
  getClassWeapons,
  getFurryClassDef,
  getFurryWeaponDef,
  getWarriorRarityRangeMult,
  rollClassChestWeapon,
  rollWeaponByChestRarity,
  type BlackHoleOrb,
  type ChainLightningVfx,
  type FallingStarProjectile,
  type FurryClassId,
  type FurryWeaponDef,
  type FurryWeaponId,
  type MeowCatProjectile,
  type MeleeSlashStyle,
  type MinionEntity,
  type MuzzleFlash,
  type PrismLaserBeam,
  type ProjectileEntity,
  type WeaponRarity,
  type WeaponSlashVfx,
  type WhipLashVfx,
  type WhipTagVfx,
  type ZenithSword,
} from '../lib/furryWeapons';
import {
  VIEW_H,
  VIEW_W,
  addShake as addCameraShake,
  createCameraState,
  isCutsceneActive,
  setCameraShakeStrength,
  skipCutscene,
  snapCameraToPlayer,
  startCutscene,
  stepCameraShakeOnly,
  updateCamera,
  type CameraState,
} from '../lib/dungeonCamera';
import {
  CHEST_RARITY_PALETTES,
  drawEventShrine,
  drawFloorPortal,
  drawHeldVictoryTrophy,
  drawParkourCheckpoint,
  drawTreasureChest,
  drawVictoryTrophyPedestal,
  drawWeaponPedestal,
  formatChestLabel,
  generateFloorMap,
  generateParkourDungeon,
  generateVictoryHallFloor,
  getSafeRoomTeleportSpawn,
  getSawbladePosition,
  rarityToLegacyChestTier,
  resolveChestKind,
  resolveChestRarity,
  rollProgressChestRarity,
  type ChestRarity,
  type DungeonChest,
  type DungeonEnemySpawn,
  type DungeonPlatform,
  type DungeonStage,
  type DungeonSubFloor,
  type EventKind,
  type FloorMap,
  type RoguelikeRoomDef,
} from '../lib/roguelikeDungeon';
import {
  drawBiomeSawblade,
  drawBiomeSpikes,
  drawBiomeTrap,
  filterTrapsSafe,
  getCrusherRect,
  getFlameVentHitbox,
  getLaserGateState,
  getPendulumBallPos,
} from '../lib/dungeonTraps';
import {
  DUNGEON_BIOMES,
  clearBiomeBackdropCache,
  drawBiomeParallaxBackdrop,
  getBiomeById,
  getStageBiomes,
  hasHdBiomeBackdrop,
  rollBiomeForStage,
  rollRunBiomes,
  type BiomeDef,
  type BiomeId,
} from '../lib/dungeonBiomes';
import {
  drawDetailedPlatform,
  drawRoomAtmosphere,
  drawRoomProp,
  generateRoomProps,
  type RoomProp,
} from '../lib/dungeonProps';
import {
  drawEnemy,
  drawEnemyProjectile,
  getEnemySpawnMetadata,
  resolveEnemyOutOfSolidBricks,
  spawnBiomeEnemies,
  updateEnemyAI,
  type ActiveEnemy,
  type EnemyKind,
  type EnemyProjectile,
} from '../lib/dungeonEnemies';
import {
  TOTAL_BIOME_ENEMY_COUNT,
  getBiomeEnemySpecById,
  getFloorDifficultyProfile,
  triggerBiomeEnemyDeathSkill,
} from '../lib/biomeEnemyCatalog';
import {
  drawWeaponImpactBurst,
  drawYoyoTether,
  resolveWeaponImpactStyle,
  resolveWhipStyle,
  type WeaponImpactBurst,
} from '../lib/weaponBespokeFx';
import {
  getMinionFlightParams,
  resolveMinionSpeciesSkin,
  type MinionSpeciesSkin,
} from '../lib/minionArtistry';
import {
  drawDestructible,
  getDestructibleBreakSfx,
  getDestructibleDebrisColors,
  getDestructibleMaterial,
  rollDestructibleDrop,
  spawnRoomDestructibles,
  type RoomDestructible,
} from '../lib/dungeonDestructibles';
import {
  drawGlidingUmbrella,
  drawWeaponQuirkAura,
  getWeaponQuirk,
  resolveMeleeSlashStyle,
} from '../lib/weaponQuirksAndCombos';
import {
  drawBoomerangShield,
  drawCameraFlashCone,
  drawGrapplingHook,
  drawRidingSkateboard,
  type BoomerangShieldEntity,
  type CameraFlashConeVfx,
  type GrapplingHookState,
} from '../lib/meleeMovesetsAndGadgetsVfx';
import {
  resolveBlackHoleTheme,
  resolveBounceVisualKind,
  resolveMeteorVisualTheme,
  resolveZenithTheme,
} from '../lib/weaponSpecialThemes';

export type { FurryWeaponId as WeaponId };

const LOCAL_FLASH_SPRITE_CACHE_CAP = 32;
const LOCAL_FLASH_SPRITE_SIZE = 64;
const localFlashSpriteCache = new Map<string, HTMLCanvasElement>();

function getLocalFlashSprite(color: string): HTMLCanvasElement | null {
  const cached = localFlashSpriteCache.get(color);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;
  const off = document.createElement('canvas');
  off.width = LOCAL_FLASH_SPRITE_SIZE;
  off.height = LOCAL_FLASH_SPRITE_SIZE;
  const sctx = off.getContext('2d');
  if (!sctx) {
    off.width = 0;
    off.height = 0;
    return null;
  }
  const half = LOCAL_FLASH_SPRITE_SIZE / 2;
  try {
    const grad = sctx.createRadialGradient(half, half, 2, half, half, half);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
    grad.addColorStop(0.45, color);
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    sctx.fillStyle = grad;
    sctx.beginPath();
    sctx.arc(half, half, half, 0, Math.PI * 2);
    sctx.fill();
  } catch {
    off.width = 0;
    off.height = 0;
    return null;
  }
  if (localFlashSpriteCache.size >= LOCAL_FLASH_SPRITE_CACHE_CAP) {
    const oldest = localFlashSpriteCache.keys().next().value;
    if (oldest !== undefined) {
      const evicted = localFlashSpriteCache.get(oldest);
      localFlashSpriteCache.delete(oldest);
      if (evicted) {
        evicted.width = 0;
        evicted.height = 0;
      }
    }
  }
  localFlashSpriteCache.set(color, off);
  return off;
}

const MEASURE_TEXT_CACHE_CAP = 256;
const measureTextWidthCache = new Map<string, number>();

function measureTextWidthMemoized(ctx: CanvasRenderingContext2D, text: string): number {
  const key = `${ctx.font}|${text}`;
  const cached = measureTextWidthCache.get(key);
  if (cached !== undefined) return cached;
  const width = ctx.measureText(text).width;
  if (measureTextWidthCache.size >= MEASURE_TEXT_CACHE_CAP) {
    const oldest = measureTextWidthCache.keys().next().value;
    if (oldest !== undefined) measureTextWidthCache.delete(oldest);
  }
  measureTextWidthCache.set(key, width);
  return width;
}

function getClassPixelIcon(classId: FurryClassId): PixelUiIconName {
  switch (classId) {
    case 'ranger':
      return 'bow';
    case 'mage':
      return 'wand';
    case 'summoner':
      return 'paw';
    case 'student':
      return 'book';
    case 'warrior':
    default:
      return 'sword';
  }
}

function getWeaponPixelIcon(w: Pick<FurryWeaponDef, 'classId' | 'weaponShape'>): PixelUiIconName {
  if (w.weaponShape === 'bow') return 'bow';
  if (w.weaponShape === 'staff' || w.weaponShape === 'tome') return 'wand';
  return getClassPixelIcon(w.classId);
}

function getRelicPixelIcon(rarity: string): PixelUiIconName {
  if (rarity === 'legendary') return 'crown';
  if (rarity === 'epic') return 'sparkle';
  if (rarity === 'rare') return 'star';
  return 'treasure';
}

const BUILD_SYNERGY_BY_ID: Readonly<Record<RelicSynergyId, DungeonBuildSynergyDef>> = Object.fromEntries(
  DUNGEON_BUILD_SYNERGIES.map((syn) => [syn.id, syn]),
) as Record<RelicSynergyId, DungeonBuildSynergyDef>;

function getTalentPixelIcon(key: TalentKey, classId: FurryClassId): PixelUiIconName {
  if (key === 'summonMastery') return getClassPixelIcon(classId);
  if (key === 'weaponPower') return 'sword';
  if (key === 'critFocus') return 'star';
  if (key === 'vitality') return 'heart';
  return 'sparkle';
}

function stripUiEmojis(text: string): string {
  return text
    .replace(/[\p{Extended_Pictographic}\u2600-\u27BF\uFE0F]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function resolvePixelFxPaletteFromColor(hex?: string): PixelFxPaletteName | undefined {
  if (!hex || !hex.startsWith('#') || hex.length < 7) return undefined;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return undefined;
  if (r > 215 && g > 195 && b > 195) return 'holy';
  if (r < 85 && g < 75 && b < 115) return 'shadow';
  if (r >= 210 && g >= 165 && b <= 115) return 'gold';
  if (r >= 200 && g <= 155 && b <= 115) return 'fire';
  if (g >= 180 && r <= 150 && b <= 140) return 'poison';
  if (b >= 195 && g >= 150 && r <= 125) return 'ice';
  if (r >= 155 && b >= 185 && g <= 155) return 'arcane';
  if (r >= 210 && g <= 110 && b >= 115) return 'blood';
  if (b >= 190 && g >= 190 && r <= 135) return 'electric';
  return undefined;
}

function resolveWeaponPixelFxPalette(
  weapon: FurryWeaponDef | null | undefined,
  colorHex?: string
): PixelFxPaletteName | undefined {
  if (weapon) {
    if (weapon.whipEffect === 'firecracker' || weapon.burn) return 'fire';
    if (weapon.whipEffect === 'frost') return 'ice';
    if (weapon.whipEffect === 'poison') return 'poison';
    if (weapon.whipEffect === 'holySpeed') return 'holy';
    if (weapon.whipEffect === 'darkHarvest') return 'shadow';
    if (weapon.whipEffect === 'morningStar') return 'gold';
    if (weapon.whipEffect === 'kaleidoscope') return 'arcane';
    const tag = `${weapon.id} ${weapon.name} ${weapon.enName}`;
    if (/fire|flame|ember|lava|magma|solar|phoenix|chili|inferno|pyro|火|炎|焰|熔|炽|椒/i.test(tag)) {
      return 'fire';
    }
    if (/ice|frost|snow|cryo|glaci|blizz|winter|water|aqua|bubble|冰|霜|雪|寒|水|泡|潮/i.test(tag)) {
      return 'ice';
    }
    if (/thunder|lightning|volt|electric|zap|storm|tesla|shock|rail|雷|电|霆|闪|磁/i.test(tag)) {
      return 'electric';
    }
    if (/poison|venom|toxic|acid|spore|thorn|slime|bio|毒|荆|棘|菌|酸|草|叶/i.test(tag)) {
      return 'poison';
    }
    if (/holy|radiant|angel|paladin|halo|dawn|sacred|圣|光|曦|辉/i.test(tag)) {
      return 'holy';
    }
    if (/shadow|dark|void|abyss|eclipse|reap|necro|curse|night|blackhole|黑|暗|影|渊|冥|夜|镰|噬/i.test(tag)) {
      return 'shadow';
    }
    if (/gold|honey|coin|crown|royal|amber|金|蜜|皇|币|琥/i.test(tag)) {
      return 'gold';
    }
    if (/arcane|prism|cosmic|astral|nebula|crystal|mystic|mana|star|lunar|zenith|galaxy|奥|星|月|棱|幻|秘|魔|穹|晶/i.test(tag)) {
      return 'arcane';
    }
  }
  return resolvePixelFxPaletteFromColor(colorHex ?? weapon?.colorOuter);
}

interface HollowDungeonGameProps {
  character: CharacterConfig;
  pet: PetConfig;
  returnZone?: WorldZone;
  onExitToWorld: (zone: WorldZone) => void;
  onOpenMap: () => void;
  onBossDefeated: () => void;
}

interface ShockRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

interface HitStar {
  x: number;
  y: number;
  color: string;
  life: number;
  maxLife: number;
}

interface ImpactSlashLine {
  x: number;
  y: number;
  angle: number;
  len: number;
  width: number;
  color: string;
  life: number;
  maxLife: number;
}

interface LocalKillFlash {
  x: number;
  y: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
}

interface ActiveYoyoOrb {
  mode: 'sleeper' | 'aroundWorld' | 'trapeze' | 'flashSnap' | 'pogo';
  x: number;
  y: number;
  aimAngle: number;
  maxReach: number;
  orbitAngle: number;
  orbitRadius: number;
  orbitDir: -1 | 1;
  phase: number;
  elapsed: number;
  duration: number;
  damage: number;
  radius: number;
  colorCore: string;
  colorOuter: string;
  rainbow?: boolean;
  burn?: boolean;
  homing?: boolean;
  forceCrit?: boolean;
  hitCooldowns: Map<string, number>;
  trail: { x: number; y: number }[];
}

interface DroppedWeapon {
  id: string;
  weaponId: FurryWeaponId;
  forgeLv: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface FloatingText {
  x: number;
  y: number;
  vx: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  big?: boolean;
  dmgSum?: number;
  isCritDmg?: boolean;
}

/** Easing helper from game-feel skill: peaks ~10% past 1 then settles cleanly to exact rest */
function easeOutBack(k: number): number {
  const t = Math.max(0, Math.min(1, k));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const m = t - 1;
  return 1 + c3 * m * m * m + c1 * m * m;
}

const DUNGEON_FEEL_STORAGE_KEY = 'dongdong_dungeon_feel_v1';

function loadDungeonFeelPrefs(): { shakeStrength: 1 | 0.5 | 0; reduceFlash: boolean } {
  const osReduced =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  const fallback: { shakeStrength: 1 | 0.5 | 0; reduceFlash: boolean } = {
    shakeStrength: osReduced ? 0 : 1,
    reduceFlash: osReduced,
  };
  try {
    const raw = localStorage.getItem(DUNGEON_FEEL_STORAGE_KEY);
    if (!raw) return fallback;
    const p: unknown = JSON.parse(raw);
    if (!p || typeof p !== 'object' || Array.isArray(p)) return fallback;
    const rec = p as Record<string, unknown>;
    const s = rec.shakeStrength === 0 ? 0 : rec.shakeStrength === 0.5 ? 0.5 : 1;
    const reduceFlash =
      Object.prototype.hasOwnProperty.call(rec, 'reduceFlash') &&
      typeof rec.reduceFlash === 'boolean'
        ? rec.reduceFlash
        : fallback.reduceFlash;
    return { shakeStrength: s, reduceFlash };
  } catch {
    return fallback;
  }
}

function hasOwnTrue(obj: unknown, key: string): boolean {
  return (
    Boolean(obj) &&
    typeof obj === 'object' &&
    !Array.isArray(obj) &&
    Object.prototype.hasOwnProperty.call(obj, key) &&
    (obj as Record<string, unknown>)[key] === true
  );
}

type Particle = ShapedParticle;

interface SoulOrb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

interface GoldCoinOrb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  life: number;
}

interface RoomClearChestState {
  chest: DungeonChest;
  isElite: boolean;
  opened: boolean;
  secondChest?: DungeonChest;
  secondOpened?: boolean;
}

interface PedestalChoiceState {
  weaponIds: FurryWeaponId[];
  claimed: boolean;
}

interface HiredMercenary {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  attackCdMs: number;
  swingMs: number;
}

interface Afterimage {
  x: number;
  y: number;
  color: string;
  coreColor?: string;
  facing?: -1 | 1;
  scaleX?: number;
  scaleY?: number;
  nowSnap?: number;
  life: number;
  maxLife: number;
}

interface DashBomb {
  x: number;
  y: number;
  fuseMs: number;
  maxFuseMs: number;
  radius: number;
  damage: number;
}

interface FloorProgress {
  visited: string[];
  openedChests: string[];
  usedEvents: string[];
  cutscenesSeen: string[];
  clearedBossRooms: string[];
}

interface FloorTransitionState {
  elapsedMs: number;
  closeMs: number;
  holdMs: number;
  openMs: number;
  swapped: boolean;
  headline: string;
  fromCode: string;
  toCode: string;
  toTitle: string;
  toSubtitle: string;
  accentHex: string;
  expiredNote?: string;
  originScreenX: number;
  originScreenY: number;
  shaderStyle: WebGL2TransitionStyle;
  onSwap: () => void;
}

const DEFAULT_MAX_HP_CAP = 12;

interface SavedRoguelikeRun {
  floorMap: FloorMap;
  floorProgress: FloorProgress;
  roomId: string;
  px: number;
  py: number;
  hp: number;
  maxHp: number;
  shieldCharges: number;
  soul: number;
  gold: number;
  maxSummonSlots: number;
  minionTrackRange: number;
  critChance: number;
  totalChestsOpened: number;
  clearedCombatRooms: Set<string>;
  killedEnemyIds: Set<string>;
  enemyRemainingHp: Record<string, number>;
  bossFightElapsedByRoom: Record<string, number>;
  brokenDestructibleIds: Set<string>;
  claimedSecretWallRoomIds: Set<string>;
  droppedWeaponsByRoom: Record<string, DroppedWeapon[]>;
  clearChestsByRoom: Record<string, RoomClearChestState>;
  pedestalOffersByRoom: Record<string, { weaponIds: [FurryWeaponId, FurryWeaponId]; claimed: boolean }>;
  checkpointRoom: string;
  checkpointX: number;
  checkpointY: number;
  hiredMercenary: HiredMercenary | null;
  minions: MinionEntity[];
  activeBindings: DungeonBindingId[];
  runBonuses: ActiveRunBonuses;
}

const EMPTY_FLOOR_PROGRESS: FloorProgress = {
  visited: [],
  openedChests: [],
  usedEvents: [],
  cutscenesSeen: [],
  clearedBossRooms: [],
};

// ============================================================================
// Active Roguelike Run Persistence (Continue Game / Auto-Save across exits)
// ============================================================================
const ACTIVE_ROGUELIKE_RUN_KEY = 'dongdong_hollow_active_run_v1';

interface PersistedMinionSnapshot {
  weaponId?: string;
  kind: MinionEntity['kind'];
  slotCost: number;
  damage: number;
  segmentCount?: number;
  colorA?: string;
  colorB?: string;
  burn?: boolean;
  speciesSkin?: string;
}

interface ActiveRunBonuses {
  mealName: string | null;
  bonusMaxHp: number;
  bonusCritChance: number;
  bonusDamageMult: number;
  bonusShields: number;
  bonusGoldMult: number;
  bonusDashCdMult: number;
  bonusMoveSpeedMult: number;
}

const DEFAULT_RUN_BONUSES: ActiveRunBonuses = {
  mealName: null,
  bonusMaxHp: 0,
  bonusCritChance: 0,
  bonusDamageMult: 1,
  bonusShields: 0,
  bonusGoldMult: 1,
  bonusDashCdMult: 1,
  bonusMoveSpeedMult: 1,
};

interface PersistedRoguelikeRunV1 {
  version: 1;
  savedAt: number;
  classId: FurryClassId;
  stage: DungeonStage;
  subFloor: DungeonSubFloor;
  floorSeed: number;
  biomeId: BiomeId;
  runBiomeIds: Record<DungeonStage, BiomeId>;
  roomId: string;
  px: number;
  py: number;
  hp: number;
  maxHp: number;
  shieldCharges?: number;
  runBonuses?: ActiveRunBonuses;
  soul: number;
  gold: number;
  maxSummonSlots: number;
  minionTrackRange: number;
  critChance: number;
  totalChestsOpened: number;
  runElapsedMs?: number;
  enemiesDefeated?: number;
  maxCombo?: number;
  totalRoomsVisited?: number;
  phoenixUsed: boolean;
  inventory: FurryWeaponId[];
  activeSlot: number;
  weaponUpgrades: Record<string, number>;
  talents: RunTalents;
  ownedRelics: DungeonRelicId[];
  activeBindings?: DungeonBindingId[];
  trialWeaponIds: FurryWeaponId[];
  parkourRewardClaimedFloorCode?: string | null;
  floorProgress: FloorProgress;
  clearedCombatRooms: string[];
  killedEnemyIds: string[];
  enemyRemainingHp: Record<string, number>;
  bossFightElapsedByRoom?: Record<string, number>;
  brokenDestructibleIds: string[];
  claimedSecretWallRoomIds?: string[];
  droppedWeaponsByRoom: Record<string, DroppedWeapon[]>;
  clearChestsByRoom: Record<string, RoomClearChestState>;
  pedestalOffersByRoom: Record<string, { weaponIds: FurryWeaponId[]; claimed: boolean }>;
  checkpointRoom: string;
  checkpointX: number;
  checkpointY: number;
  hasHiredMercenary: boolean;
  minions: PersistedMinionSnapshot[];
  summary: SavedRoguelikeRunSummary;
}

const VALID_WEAPON_ID_SET = new Set<string>(FURRY_WEAPONS.map((w) => w.id));
const VALID_BIOME_ID_SET = new Set<string>(DUNGEON_BIOMES.map((b) => b.id));
const VALID_CLASS_ID_SET = new Set<FurryClassId>([
  'summoner',
  'ranger',
  'warrior',
  'mage',
  'student',
]);

function readPersistedRoguelikeRun(): PersistedRoguelikeRunV1 | null {
  if (typeof window === 'undefined') return null;
  try {
    const storage = window.localStorage;
    if (!storage) return null;
    const raw = storage.getItem(ACTIVE_ROGUELIKE_RUN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedRoguelikeRunV1> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || parsed.version !== 1) return null;
    if (!parsed.classId || !VALID_CLASS_ID_SET.has(parsed.classId)) return null;
    if (parsed.stage !== 1 && parsed.stage !== 2 && parsed.stage !== 3) return null;
    if (
      parsed.subFloor !== 1 &&
      parsed.subFloor !== 2 &&
      parsed.subFloor !== 3 &&
      parsed.subFloor !== 4 &&
      parsed.subFloor !== 5
    ) {
      return null;
    }
    if (typeof parsed.floorSeed !== 'number' || !Number.isFinite(parsed.floorSeed)) return null;
    if (!parsed.biomeId || !VALID_BIOME_ID_SET.has(parsed.biomeId)) return null;
    if (!parsed.summary || typeof parsed.summary !== 'object' || Array.isArray(parsed.summary)) return null;
    if (typeof parsed.hp !== 'number' || !Number.isFinite(parsed.hp) || parsed.hp <= 0) return null;
    return parsed as PersistedRoguelikeRunV1;
  } catch {
    return null;
  }
}

function writePersistedRoguelikeRun(data: PersistedRoguelikeRunV1): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const storage = window.localStorage;
    if (!storage) return false;
    storage.setItem(ACTIVE_ROGUELIKE_RUN_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

function clearPersistedRoguelikeRun(): void {
  if (typeof window === 'undefined') return;
  try {
    const storage = window.localStorage;
    if (!storage) return;
    storage.removeItem(ACTIVE_ROGUELIKE_RUN_KEY);
  } catch {
    // ignore storage errors
  }
}

// ============================================================================
// Endless Abyss Tower (无尽深渊爬塔) Affixes, State & Persistent Best Floor
// ============================================================================
const ENDLESS_BEST_FLOOR_KEY = 'dongdong_endless_tower_best_v1';

type EndlessAffixId = 'frenzy' | 'armored' | 'golden' | 'blessed' | 'boss_surge';

interface EndlessAffixDef {
  id: EndlessAffixId;
  name: string;
  desc: string;
}

const ENDLESS_AFFIXES: readonly EndlessAffixDef[] = [
  {
    id: 'frenzy',
    name: '狂暴加速',
    desc: '敌人移速 +18%，金币掉落 +30%！',
  },
  {
    id: 'armored',
    name: '铁壁精英',
    desc: '敌人生命 +25%，通关必出史诗/传奇高阶武器选项！',
  },
  {
    id: 'golden',
    name: '黄金宝库',
    desc: '金币掉落 +100%，通关额外奖励 +12 蜜罐币！',
  },
  {
    id: 'blessed',
    name: '星穹赐福',
    desc: '玩家暴击 +20%，灵魂自然回复大幅加速！',
  },
  {
    id: 'boss_surge',
    name: '首领突袭',
    desc: '每 3 层遭遇生态首领单挑！击败赢取丰厚蜜罐币与战利品',
  },
];

interface EndlessTowerState {
  active: boolean;
  floor: number;
  affixId: string;
  affixName: string;
  affixDesc: string;
  bestFloor: number;
}

interface EndlessIntermissionState {
  clearedFloor: number;
  nextFloor: number;
  honeyEarned: number;
  bonusHoney: number;
  healAmt: number;
  isNewRecord: boolean;
  bestFloor: number;
  affixId: string;
  affixName: string;
  relicChoices: DungeonRelicDef[];
  weaponOffer: FurryWeaponDef | null;
  replaceSlotIdx: number;
  claimed: boolean;
  claimedSummary?: string;
}

const BOSS_RUSH_CLEARS_KEY = 'dongdong_boss_rush_clears_v1';

function loadEndlessBestFloor(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const storage = window.localStorage;
    if (!storage) return 0;
    const raw = storage.getItem(ENDLESS_BEST_FLOOR_KEY);
    if (!raw) return 0;
    const asNum = parseInt(raw, 10);
    if (Number.isFinite(asNum) && asNum > 0 && String(asNum) === raw.trim()) {
      return asNum;
    }
    const parsed = JSON.parse(raw) as { bestFloor?: unknown; floor?: unknown } | number | null;
    if (typeof parsed === 'number' && Number.isFinite(parsed) && parsed > 0) {
      return Math.floor(parsed);
    }
    if (parsed && typeof parsed === 'object') {
      const candidate =
        typeof parsed.bestFloor === 'number' ? parsed.bestFloor : parsed.floor;
      if (typeof candidate === 'number' && Number.isFinite(candidate) && candidate > 0) {
        return Math.floor(candidate);
      }
    }
    return 0;
  } catch {
    return 0;
  }
}

function loadBossRushClears(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const storage = window.localStorage;
    if (!storage) return 0;
    const raw = storage.getItem(BOSS_RUSH_CLEARS_KEY);
    if (!raw) return 0;
    const asNum = parseInt(raw, 10);
    if (Number.isFinite(asNum) && asNum >= 0 && String(asNum) === raw.trim()) {
      return asNum;
    }
    const parsed = JSON.parse(raw) as { clears?: unknown } | number | null;
    if (typeof parsed === 'number' && Number.isFinite(parsed) && parsed >= 0) {
      return Math.floor(parsed);
    }
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof parsed.clears === 'number' &&
      Number.isFinite(parsed.clears)
    ) {
      return Math.max(0, Math.floor(parsed.clears));
    }
    return 0;
  } catch {
    return 0;
  }
}

function saveEndlessBestFloor(floor: number): { best: number; persisted: boolean } {
  const prev = loadEndlessBestFloor();
  const best = Math.max(prev, floor);
  if (best <= prev) {
    return { best, persisted: true };
  }
  if (typeof window === 'undefined') {
    return { best: prev, persisted: false };
  }
  try {
    const storage = window.localStorage;
    if (!storage) {
      return { best: prev, persisted: false };
    }
    storage.setItem(ENDLESS_BEST_FLOOR_KEY, String(best));
    return { best, persisted: true };
  } catch {
    return { best: prev, persisted: false };
  }
}

const COMBO_TIMER_MAX_MS = 2600;

interface ComboStyleRankDef {
  tierIndex: number;
  grade: 'D' | 'C' | 'B' | 'A' | 'S' | 'SS' | 'SSS';
  title: string;
  minHits: number;
  critBonus: number;
  goldBonus: number;
  buffTag: string;
  chimeOnReach: boolean;
  isRainbow?: boolean;
  borderClass: string;
  bgClass: string;
  stripeClass: string;
  gradeClass: string;
  titleClass: string;
  hitBadgeClass: string;
  buffClass: string;
  barClass: string;
  badgeGlow: string;
}

const COMBO_STYLE_TIERS: ComboStyleRankDef[] = [
  {
    tierIndex: 0,
    grade: 'D',
    title: '萌动热身',
    minHits: 3,
    critBonus: 0,
    goldBonus: 0,
    buffTag: '',
    chimeOnReach: false,
    borderClass: 'border-sky-400/75',
    bgClass: 'bg-slate-950/88',
    stripeClass: 'bg-gradient-to-b from-slate-200 to-sky-400',
    gradeClass: 'from-slate-100 via-sky-200 to-sky-400',
    titleClass: 'text-sky-200',
    hitBadgeClass: 'border-sky-400/45 bg-sky-500/20 text-sky-100',
    buffClass: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
    barClass: 'bg-gradient-to-r from-slate-300 to-sky-400',
    badgeGlow: '0 0 14px rgba(56,189,248,0.28)',
  },
  {
    tierIndex: 1,
    grade: 'C',
    title: '迅捷连斩',
    minHits: 6,
    critBonus: 0,
    goldBonus: 0,
    buffTag: '',
    chimeOnReach: false,
    borderClass: 'border-emerald-400/80',
    bgClass: 'bg-emerald-950/85',
    stripeClass: 'bg-gradient-to-b from-emerald-200 to-teal-400',
    gradeClass: 'from-emerald-100 via-emerald-300 to-teal-400',
    titleClass: 'text-emerald-200',
    hitBadgeClass: 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100',
    buffClass: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
    barClass: 'bg-gradient-to-r from-emerald-300 to-teal-400',
    badgeGlow: '0 0 16px rgba(52,211,153,0.34)',
  },
  {
    tierIndex: 2,
    grade: 'B',
    title: '凌厉疾风',
    minHits: 10,
    critBonus: 0,
    goldBonus: 0,
    buffTag: '',
    chimeOnReach: false,
    borderClass: 'border-amber-400/85',
    bgClass: 'bg-amber-950/85',
    stripeClass: 'bg-gradient-to-b from-yellow-200 to-amber-500',
    gradeClass: 'from-yellow-100 via-amber-300 to-amber-500',
    titleClass: 'text-amber-200',
    hitBadgeClass: 'border-amber-400/55 bg-amber-500/20 text-amber-100',
    buffClass: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
    barClass: 'bg-gradient-to-r from-yellow-300 to-amber-500',
    badgeGlow: '0 0 18px rgba(251,191,36,0.38)',
  },
  {
    tierIndex: 3,
    grade: 'A',
    title: '狂澜破阵',
    minHits: 16,
    critBonus: 0.05,
    goldBonus: 0,
    buffTag: '+5%暴击',
    chimeOnReach: true,
    borderClass: 'border-orange-400/90',
    bgClass: 'bg-orange-950/88',
    stripeClass: 'bg-gradient-to-b from-amber-200 via-orange-400 to-red-500',
    gradeClass: 'from-amber-100 via-orange-300 to-orange-500',
    titleClass: 'text-orange-200',
    hitBadgeClass: 'border-orange-400/60 bg-orange-500/25 text-orange-100',
    buffClass: 'border-orange-300/60 bg-orange-500/25 text-orange-100',
    barClass: 'bg-gradient-to-r from-amber-300 to-orange-500',
    badgeGlow: '0 0 20px rgba(251,146,60,0.46)',
  },
  {
    tierIndex: 4,
    grade: 'S',
    title: '绝影大师',
    minHits: 24,
    critBonus: 0.08,
    goldBonus: 0.15,
    buffTag: '+8%暴击 +15%金币',
    chimeOnReach: true,
    borderClass: 'border-rose-400/95',
    bgClass: 'bg-rose-950/88',
    stripeClass: 'bg-gradient-to-b from-rose-200 via-rose-400 to-pink-500',
    gradeClass: 'from-rose-100 via-rose-300 to-pink-500',
    titleClass: 'text-rose-200',
    hitBadgeClass: 'border-rose-400/65 bg-rose-500/25 text-rose-100',
    buffClass: 'border-rose-300/65 bg-rose-500/25 text-rose-100',
    barClass: 'bg-gradient-to-r from-rose-300 via-rose-500 to-pink-500',
    badgeGlow: '0 0 22px rgba(251,113,133,0.50)',
  },
  {
    tierIndex: 5,
    grade: 'SS',
    title: '星穹幻神',
    minHits: 35,
    critBonus: 0.12,
    goldBonus: 0.25,
    buffTag: '+12%暴击 +25%金币',
    chimeOnReach: true,
    borderClass: 'border-fuchsia-400/95',
    bgClass: 'bg-fuchsia-950/90',
    stripeClass: 'bg-gradient-to-b from-fuchsia-200 via-fuchsia-400 to-purple-500',
    gradeClass: 'from-fuchsia-100 via-fuchsia-300 to-purple-400',
    titleClass: 'text-fuchsia-200',
    hitBadgeClass: 'border-fuchsia-400/65 bg-fuchsia-500/25 text-fuchsia-100',
    buffClass: 'border-fuchsia-300/70 bg-fuchsia-500/25 text-fuchsia-100',
    barClass: 'bg-gradient-to-r from-fuchsia-300 via-purple-400 to-pink-400',
    badgeGlow: '0 0 24px rgba(232,121,249,0.54)',
  },
  {
    tierIndex: 6,
    grade: 'SSS',
    title: '传奇福瑞!',
    minHits: 50,
    critBonus: 0.16,
    goldBonus: 0.35,
    buffTag: '+16%暴击 +35%金币',
    chimeOnReach: true,
    isRainbow: true,
    borderClass: 'border-amber-300',
    bgClass: 'bg-slate-950/92',
    stripeClass: 'bg-gradient-to-b from-amber-300 via-cyan-300 to-fuchsia-400 anim-style-rainbow',
    gradeClass: 'from-amber-200 via-cyan-200 to-fuchsia-300 anim-style-rainbow',
    titleClass: 'text-amber-100',
    hitBadgeClass: 'border-cyan-300/75 bg-cyan-500/20 text-cyan-100',
    buffClass: 'border-amber-300/75 bg-gradient-to-r from-amber-500/25 via-cyan-500/25 to-fuchsia-500/25 text-amber-100',
    barClass: 'bg-gradient-to-r from-amber-300 via-cyan-300 to-fuchsia-400 anim-style-rainbow',
    badgeGlow: '0 0 28px rgba(34,211,238,0.56)',
  },
];

function getComboStyleRank(combo: number): ComboStyleRankDef | null {
  if (combo < 3) return null;
  for (let i = COMBO_STYLE_TIERS.length - 1; i >= 0; i--) {
    if (combo >= COMBO_STYLE_TIERS[i].minHits) return COMBO_STYLE_TIERS[i];
  }
  return null;
}

interface ComboMilestoneDef {
  hits: 10 | 25 | 50 | 100;
  title: string;
  accentHex: string;
  secondaryHex: string;
}

const COMBO_MILESTONES: readonly ComboMilestoneDef[] = [
  { hits: 10, title: '10 HIT · 迅捷连斩!', accentHex: '#34d399', secondaryHex: '#fef08a' },
  { hits: 25, title: '25 HIT · 疾风无双!', accentHex: '#fbbf24', secondaryHex: '#fef08a' },
  { hits: 50, title: '50 HIT · 星穹剑圣!', accentHex: '#fb7185', secondaryHex: '#fde047' },
  { hits: 100, title: '100 HIT · 绝世传说!', accentHex: '#facc15', secondaryHex: '#38bdf8' },
];

/** Zero-allocation in-place array compaction preserving draw order for 144Hz/240Hz frame pacing. */
function compactInPlace<T>(arr: T[], keep: (item: T) => boolean): void {
  if (arr.length === 0) return;
  let write = 0;
  for (let i = 0; i < arr.length; i++) {
    const item = arr[i];
    if (keep(item)) {
      if (write !== i) arr[write] = item;
      write++;
    }
  }
  if (write !== arr.length) arr.length = write;
}

type InteractionAnimKind =
  | 'benchSit'
  | 'fountain'
  | 'blacksmith'
  | 'tavern'
  | 'mercenary'
  | 'statue'
  | 'gacha'
  | 'chest'
  | 'pedestal'
  | 'pickup'
  | 'soulFocus'
  | 'checkpoint'
  | 'instructor';

interface InteractionAnimEntity {
  kind: InteractionAnimKind;
  x: number;
  y: number;
  color: string;
  life: number;
  maxLife: number;
}

const exitBeamGradCache = new WeakMap<CanvasRenderingContext2D, Map<string, CanvasGradient>>();

function getCachedExitBeamGrad(
  ctx: CanvasRenderingContext2D,
  key: string,
  y0: number,
  y1: number,
  stop0: string,
  stop1: string
): CanvasGradient {
  let map = exitBeamGradCache.get(ctx);
  if (!map) {
    map = new Map();
    exitBeamGradCache.set(ctx, map);
  }
  let grad = map.get(key);
  if (!grad) {
    if (map.size >= 32) map.clear();
    grad = ctx.createLinearGradient(0, y0, 0, y1);
    grad.addColorStop(0, stop0);
    grad.addColorStop(1, stop1);
    map.set(key, grad);
  }
  return grad;
}

/**
 * Pure crisp pixel-art world interaction animations (zero shadowBlur!)
 * Ensures every interactable object (bench, shrines, chests, pedestals, soul focus, checkpoints)
 * plays a dedicated multi-phase visual animation alongside its mechanical effect.
 */
function drawInteractionAnim(
  ctx: CanvasRenderingContext2D,
  ia: InteractionAnimEntity,
  now: number
) {
  const p = Math.max(0, Math.min(1, 1 - ia.life / Math.max(1, ia.maxLife)));
  const fadeOut = p > 0.72 ? Math.max(0, 1 - (p - 0.72) / 0.28) : 1;
  const cx = Math.round(ia.x);
  const cy = Math.round(ia.y);

  ctx.save();
  try {
  if (ia.kind === 'benchSit' || ia.kind === 'chest' || ia.kind === 'pedestal') {
    // Ascending sanctuary / treasure light pillar + rising pixel diamonds
    const beamH = (ia.kind === 'benchSit' ? 78 : 88) * Math.sin(Math.min(1, p * 1.35) * Math.PI * 0.5);
    const beamW = (ia.kind === 'benchSit' ? 28 : 24) * (1 - p * 0.45);
    ctx.globalAlpha = 0.24 * fadeOut;
    ctx.fillStyle = ia.color;
    ctx.fillRect(Math.round(cx - beamW / 2), Math.round(cy - beamH), Math.round(beamW), Math.round(beamH));
    ctx.globalAlpha = 0.45 * fadeOut;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(cx - beamW * 0.22), Math.round(cy - beamH * 0.92), Math.max(2, Math.round(beamW * 0.44)), Math.round(beamH * 0.92));

    // Orbiting / ascending pixel sparkles
    for (let i = 0; i < 6; i++) {
      const ang = now * 0.006 + i * ((Math.PI * 2) / 6);
      const rise = p * (ia.kind === 'benchSit' ? 54 : 66) + (i % 3) * 8;
      const rx = cx + Math.cos(ang) * (10 + i * 2.5);
      const ry = cy - 6 - rise;
      ctx.globalAlpha = fadeOut * (0.65 + 0.35 * Math.sin(now * 0.02 + i));
      ctx.fillStyle = i % 2 === 0 ? ia.color : '#ffffff';
      ctx.fillRect(Math.round(rx - 2), Math.round(ry - 1), 4, 2);
      ctx.fillRect(Math.round(rx - 1), Math.round(ry - 2), 2, 4);
    }
  } else if (ia.kind === 'fountain') {
    // Surging cyan water geyser + arching droplets + orbiting emerald '+' heal crosses
    const geyserH = 56 * Math.sin(p * Math.PI);
    ctx.globalAlpha = 0.55 * fadeOut;
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(cx - 5, Math.round(cy - geyserH), 10, Math.round(geyserH));
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(cx - 2, Math.round(cy - geyserH * 0.95), 4, Math.round(geyserH * 0.95));

    // Fountain crown droplets arching left and right
    for (let i = -2; i <= 2; i++) {
      if (i === 0) continue;
      const spread = i * (9 + p * 16);
      const arcY = cy - geyserH + Math.pow(p * 1.4, 2) * 26;
      ctx.globalAlpha = 0.85 * fadeOut;
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(Math.round(cx + spread - 2), Math.round(arcY - 2), 4, 4);
    }
    // 4 orbiting healing '+' crosses
    for (let i = 0; i < 4; i++) {
      const ang = p * Math.PI * 3.2 + (i * Math.PI) / 2;
      const hx = Math.round(cx + Math.cos(ang) * (18 + p * 10));
      const hy = Math.round(cy - 18 - p * 26 + Math.sin(ang) * 7);
      ctx.globalAlpha = fadeOut;
      ctx.fillStyle = '#14532d';
      ctx.fillRect(hx - 4, hy - 2, 8, 4);
      ctx.fillRect(hx - 2, hy - 4, 4, 8);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(hx - 3, hy - 1, 6, 2);
      ctx.fillRect(hx - 1, hy - 3, 2, 6);
    }
  } else if (ia.kind === 'blacksmith') {
    // 3 rhythmic forging hammer strikes onto the anvil + radial molten sparks!
    const strikes = 3;
    const cycle = (p * strikes) % 1;
    // Hammer swings back (0..0.42), slams down sharply (0.42..0.55), rests/rebounds (0.55..1)
    const swingAngle =
      cycle < 0.42
        ? -1.25 - (cycle / 0.42) * 0.55
        : cycle < 0.55
        ? -1.8 + ((cycle - 0.42) / 0.13) * 1.95
        : 0.15 - ((cycle - 0.55) / 0.45) * 1.4;

    ctx.save();
    try {
      ctx.translate(cx + 16, cy - 8);
      ctx.rotate(swingAngle);
      ctx.globalAlpha = fadeOut;
      // Wooden handle
      ctx.fillStyle = '#451a03';
      ctx.fillRect(-20, -2, 20, 4);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(-19, -1, 18, 2);
      // Heavy forged iron hammer head
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-25, -8, 10, 16);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(-24, -7, 8, 14);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-24, -7, 3, 12);
    } finally {
      ctx.restore();
    }

    // Molten strike burst right after hammer impact!
    if (cycle >= 0.48 && cycle <= 0.92) {
      const sp = (cycle - 0.48) / 0.44;
      ctx.globalAlpha = (1 - sp) * fadeOut;
      ctx.fillStyle = '#ffffff';
      const flashR = Math.round(10 * (1 - sp));
      ctx.fillRect(cx - flashR, cy - 10 - 2, flashR * 2, 4);
      ctx.fillRect(cx - 2, cy - 10 - flashR, 4, flashR * 2);
      for (let i = 0; i < 8; i++) {
        const ang = -Math.PI + (i / 7) * Math.PI;
        const dist = 6 + sp * 28;
        const sx = Math.round(cx + Math.cos(ang) * dist);
        const sy = Math.round(cy - 10 + Math.sin(ang) * dist + sp * sp * 10);
        ctx.fillStyle = i % 2 === 0 ? '#fde047' : '#fb923c';
        ctx.fillRect(sx - 1, sy - 1, 3, 3);
      }
    }
  } else if (ia.kind === 'tavern') {
    // Two frothy golden tavern mugs clinking overhead + bubbly cheer burst!
    const clinkP = Math.min(1, p / 0.36);
    const sep = p < 0.36 ? (1 - clinkP) * 20 + 6 : 6 + Math.sin((p - 0.36) * Math.PI) * 5;
    const tilt = p < 0.36 ? 0.1 + clinkP * 0.28 : 0.38 - (p - 0.36) * 0.35;
    const mugY = Math.round(cy - 22 - Math.sin(Math.min(1, p * 1.6) * Math.PI) * 10);

    const drawMug = (mx: number, dir: -1 | 1) => {
      ctx.save();
      try {
        ctx.translate(mx, mugY);
        ctx.rotate(dir * tilt);
        ctx.globalAlpha = fadeOut;
        ctx.fillStyle = '#451a03';
        ctx.fillRect(-6, -8, 12, 14);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(-5, -6, 10, 11);
        ctx.fillStyle = '#fde68a';
        ctx.fillRect(-4, -5, 3, 9);
        // Mug handle
        ctx.fillStyle = '#78350f';
        ctx.fillRect(dir === -1 ? -9 : 6, -4, 3, 7);
        // Frothy cream foam cap
        ctx.fillStyle = '#fffbeb';
        ctx.fillRect(-6, -10, 12, 4);
        ctx.fillRect(-4, -12, 8, 2);
      } finally {
        ctx.restore();
      }
    };
    drawMug(Math.round(cx - sep), 1);
    drawMug(Math.round(cx + sep), -1);

    // Clink starburst & rising golden bubbles after impact
    if (p >= 0.32) {
      const bp = (p - 0.32) / 0.68;
      ctx.globalAlpha = (1 - bp) * fadeOut;
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(cx - 8, mugY - 12, 16, 2);
      ctx.fillRect(cx - 1, mugY - 19, 2, 16);
      for (let i = 0; i < 6; i++) {
        const bx = cx + Math.sin(i * 2.1 + bp * 5) * (8 + bp * 16);
        const by = mugY - 10 - bp * 32 - (i % 3) * 5;
        ctx.fillStyle = i % 2 === 0 ? '#fffbeb' : '#fbbf24';
        ctx.fillRect(Math.round(bx), Math.round(by), 3, 3);
      }
    }
  } else if (ia.kind === 'mercenary') {
    // Silver-cyan 'X' cross-slash oath flourish + crest flash!
    const s1 = Math.min(1, p * 2.6);
    const s2 = Math.max(0, Math.min(1, (p - 0.22) * 2.6));
    const len = 30;
    ctx.lineCap = 'round';
    if (s1 > 0) {
      ctx.globalAlpha = fadeOut;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 5 * fadeOut;
      ctx.beginPath();
      ctx.moveTo(cx - len, cy - 16 - len * 0.7);
      ctx.lineTo(cx - len + len * 2 * s1, cy - 16 - len * 0.7 + len * 1.4 * s1);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2 * fadeOut;
      ctx.stroke();
    }
    if (s2 > 0) {
      ctx.globalAlpha = fadeOut;
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 5 * fadeOut;
      ctx.beginPath();
      ctx.moveTo(cx + len, cy - 16 - len * 0.7);
      ctx.lineTo(cx + len - len * 2 * s2, cy - 16 - len * 0.7 + len * 1.4 * s2);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2 * fadeOut;
      ctx.stroke();
    }
  } else if (ia.kind === 'statue') {
    // Crimson-violet blood-pact rune pillar + orbiting sacrifice glyphs
    const beamH = 92 * Math.sin(Math.min(1, p * 1.4) * Math.PI * 0.5);
    ctx.globalAlpha = 0.28 * fadeOut;
    ctx.fillStyle = '#be123c';
    ctx.fillRect(cx - 16, Math.round(cy - beamH), 32, Math.round(beamH));
    ctx.globalAlpha = 0.42 * fadeOut;
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(cx - 6, Math.round(cy - beamH), 12, Math.round(beamH));
    for (let i = 0; i < 6; i++) {
      const ang = p * Math.PI * 3.6 + (i * Math.PI) / 3;
      const gx = Math.round(cx + Math.cos(ang) * 22);
      const gy = Math.round(cy - 18 - p * 44 + Math.sin(ang) * 8);
      ctx.globalAlpha = fadeOut;
      ctx.fillStyle = i % 2 === 0 ? '#fda4af' : '#a855f7';
      ctx.fillRect(gx - 2, gy - 2, 4, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(gx - 1, gy - 1, 2, 2);
    }
  } else if (ia.kind === 'gacha') {
    // Glossy 2-tone capsule popping out in a parabolic arc then bursting into rainbow stars!
    if (p < 0.54) {
      const gp = p / 0.54;
      const capX = Math.round(cx + Math.sin(gp * Math.PI * 1.2) * 12);
      const capY = Math.round(cy - 14 - Math.sin(gp * Math.PI) * 34);
      ctx.save();
      try {
        ctx.translate(capX, capY);
        ctx.rotate(gp * Math.PI * 3.5);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-7, -7, 14, 14);
        ctx.fillStyle = '#f43f5e';
        ctx.fillRect(-6, -6, 12, 6);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(-6, 0, 12, 6);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-6, -1, 12, 2);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(-2, -2, 4, 4);
      } finally {
        ctx.restore();
      }
    } else {
      const bp = (p - 0.54) / 0.46;
      const popY = cy - 26;
      // Two splitting capsule halves flying apart
      ctx.globalAlpha = 1 - bp;
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(Math.round(cx - 10 - bp * 16), Math.round(popY - bp * 8), 10, 5);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(Math.round(cx + 2 + bp * 16), Math.round(popY + bp * 6), 10, 5);
      // Rainbow star burst!
      const colors = ['#f43f5e', '#facc15', '#4ade80', '#38bdf8', '#c084fc', '#fb923c'];
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + bp * 1.2;
        const dist = 6 + bp * 32;
        const sx = Math.round(cx + Math.cos(ang) * dist);
        const sy = Math.round(popY + Math.sin(ang) * dist);
        ctx.fillStyle = colors[i % colors.length];
        ctx.fillRect(sx - 2, sy - 1, 5, 2);
        ctx.fillRect(sx - 1, sy - 2, 2, 5);
      }
    }
  } else if (ia.kind === 'soulFocus') {
    // Hollow Knight-style converging white soul wisps spiraling inward + healing heart crest!
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + p * Math.PI * 3.5;
      const dist = Math.max(2, (1 - p) * 32);
      const wx = Math.round(cx + Math.cos(ang) * dist);
      const wy = Math.round(cy + Math.sin(ang) * dist);
      ctx.globalAlpha = fadeOut * 0.9;
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(wx - 2, wy - 2, 4, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(wx - 1, wy - 1, 2, 2);
    }
    ctx.globalAlpha = Math.sin(p * Math.PI) * 0.85;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 8 + p * 18, 0, Math.PI * 2);
    ctx.stroke();
  } else if (ia.kind === 'pickup') {
    // Crisp rarity swirl & 4-point gleam around newly equipped weapon
    ctx.globalAlpha = fadeOut;
    ctx.strokeStyle = ia.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy - p * 10, 10 + p * 14, p * Math.PI * 2, p * Math.PI * 2 + Math.PI * 1.4);
    ctx.stroke();
    const gSize = Math.round(8 * Math.sin(p * Math.PI));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - gSize, cy - 12 - 1, gSize * 2, 2);
    ctx.fillRect(cx - 1, cy - 12 - gSize, 2, gSize * 2);
  } else if (ia.kind === 'checkpoint') {
    // Icy-blue flame ignition pillar rising from checkpoint brazier
    const flameH = 54 * Math.sin(Math.min(1, p * 1.35) * Math.PI * 0.5);
    ctx.globalAlpha = 0.45 * fadeOut;
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(cx - 8, Math.round(cy - flameH), 16, Math.round(flameH));
    ctx.globalAlpha = 0.8 * fadeOut;
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(cx - 3, Math.round(cy - flameH * 0.9), 6, Math.round(flameH * 0.9));
    for (let i = 0; i < 5; i++) {
      const ex = cx + Math.sin(now * 0.015 + i * 2) * 12;
      const ey = cy - 10 - p * 50 - i * 4;
      ctx.fillStyle = '#7dd3fc';
      ctx.fillRect(Math.round(ex), Math.round(ey), 3, 3);
    }
  } else if (ia.kind === 'instructor') {
    // Golden training whistle soundwave arcs & upward rank chevron!
    ctx.globalAlpha = fadeOut;
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    for (let k = 0; k < 2; k++) {
      const r = 10 + ((p * 24 + k * 10) % 26);
      ctx.beginPath();
      ctx.arc(cx, cy - 6, r, -Math.PI * 0.85, -Math.PI * 0.15);
      ctx.stroke();
    }
    const chY = Math.round(cy - 18 - p * 16);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(cx - 5, chY + 2, 4, 2);
    ctx.fillRect(cx - 2, chY, 4, 2);
    ctx.fillRect(cx + 1, chY + 2, 4, 2);
  }
  } finally {
    ctx.restore();
  }
}

// Cached 64x64 offscreen scratch canvas for crisp SpriteTrail character silhouette echoes!
let spriteTrailScratchCanvas: HTMLCanvasElement | null = null;
let spriteTrailScratchCtx: CanvasRenderingContext2D | null = null;

function drawSilhouetteAfterimage(
  ctx: CanvasRenderingContext2D,
  af: Afterimage,
  charCfg: CharacterConfig
): void {
  const frac = Math.max(0, Math.min(1, af.life / Math.max(1, af.maxLife)));
  if (frac <= 0.01) return;

  if (!spriteTrailScratchCanvas && typeof document !== 'undefined') {
    spriteTrailScratchCanvas = document.createElement('canvas');
    spriteTrailScratchCanvas.width = 64;
    spriteTrailScratchCanvas.height = 64;
    spriteTrailScratchCtx = spriteTrailScratchCanvas.getContext('2d');
  }
  const sCtx = spriteTrailScratchCtx;
  if (!spriteTrailScratchCanvas || !sCtx) {
    ctx.save();
    try {
      ctx.globalAlpha = frac * 0.45;
      rect(ctx, af.x - 9, af.y - 34, 18, 34, af.color);
    } finally {
      ctx.restore();
    }
    return;
  }

  sCtx.save();
  try {
    sCtx.globalCompositeOperation = 'source-over';
    sCtx.clearRect(0, 0, 64, 64);
    sCtx.imageSmoothingEnabled = false;
    drawWorldCharacter(
      sCtx,
      32,
      58,
      charCfg,
      (af.facing ?? 1) === 1 ? 'right' : 'left',
      false,
      af.nowSnap ?? 0
    );
    // Recolor exact NB3 character silhouette with a crisp 2-tone stepped pixel tint (zero shadowBlur!)
    sCtx.globalCompositeOperation = 'source-in';
    sCtx.fillStyle = af.color;
    sCtx.fillRect(0, 0, 64, 64);
    sCtx.fillStyle = af.coreColor || '#e0f2fe';
    sCtx.fillRect(0, 14, 64, 14);
  } finally {
    sCtx.restore();
  }

  const sx = af.scaleX ?? 1;
  const sy = af.scaleY ?? 1;
  // Crisp 3-tier alpha-stepped ghost decay (authentic 16-bit dash afterimage readout!)
  const steppedAlpha = frac > 0.66 ? 0.62 : frac > 0.33 ? 0.38 : 0.18;
  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = steppedAlpha;
    ctx.translate(Math.round(af.x), Math.round(af.y));
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
    ctx.drawImage(spriteTrailScratchCanvas, -32, -58);
  } finally {
    ctx.restore();
  }
}

function pickRoomTransitionPreset(
  roomKind: string,
  biomeAccent: string
): { style: WebGL2TransitionStyle; durationMs: number; accentHex: string } {
  if (roomKind === 'boss') {
    return { style: 'pixelClock', durationMs: 360, accentHex: '#f43f5e' };
  }
  if (roomKind === 'treasure') {
    return { style: 'pixelStar', durationMs: 320, accentHex: '#facc15' };
  }
  if (roomKind === 'secret') {
    return { style: 'pixelDissolve', durationMs: 310, accentHex: '#c084fc' };
  }
  if (roomKind === 'shop' || roomKind === 'sanctuary' || roomKind === 'event') {
    return { style: 'pixelBlinds', durationMs: 280, accentHex: '#34d399' };
  }
  return { style: 'diamondGrid', durationMs: 260, accentHex: biomeAccent || '#38bdf8' };
}

const MAX_ENEMY_PROJECTILES = 140;
const MAX_PLAYER_PROJECTILES = 120;
const MAX_AFTERIMAGES = 28;
const MAX_HIT_STARS = 24;
const MAX_GOLD_COINS = 60;
const MAX_CHAIN_LIGHTNINGS = 24;
const MAX_BLACK_HOLES = 8;
const MAX_FALLING_STARS = 24;
const MAX_MEOW_CATS = 16;
const MAX_ZENITH_SWORDS = 16;
const MAX_DASH_BOMBS = 16;
const MAX_SLASH_EFFECTS = 24;
const MAX_MUZZLE_FLASHES = 24;

type SimPlayerProjectile = ProjectileEntity & {
  isMinionShot?: boolean;
  poison?: boolean;
  frost?: boolean;
};

function pushBoundedDropOldest<T>(arr: T[], item: T, maxLen: number): T {
  if (arr.length >= maxLen) {
    arr.shift();
  }
  arr.push(item);
  return item;
}

function pushGoldCoin(sim: { goldCoins: GoldCoinOrb[] }, coin: GoldCoinOrb): void {
  if (sim.goldCoins.length >= MAX_GOLD_COINS) {
    const tail = sim.goldCoins[sim.goldCoins.length - 1];
    if (tail) {
      tail.value += coin.value;
      tail.life = Math.max(tail.life, coin.life);
    }
    return;
  }
  sim.goldCoins.push(coin);
}

function pushEnemyProjectile(
  sim: { enemyProjectiles: EnemyProjectile[] },
  p: EnemyProjectile
): void {
  if (sim.enemyProjectiles.length >= MAX_ENEMY_PROJECTILES) {
    const evictIdx = sim.enemyProjectiles.findIndex(
      (ep) => ep.delayedLockMs === undefined || ep.lockedFired
    );
    if (evictIdx === -1) return;
    sim.enemyProjectiles.splice(evictIdx, 1);
  }
  sim.enemyProjectiles.push(p);
}

function pushPlayerProjectile(
  sim: { projectiles: SimPlayerProjectile[] },
  p: SimPlayerProjectile,
  collector?: SimPlayerProjectile[]
): SimPlayerProjectile {
  if (sim.projectiles.length >= MAX_PLAYER_PROJECTILES) {
    sim.projectiles.shift();
  }
  sim.projectiles.push(p);
  if (collector) {
    collector.push(p);
  }
  return p;
}

function pushAfterimage(
  sim: { afterimages: Afterimage[] },
  af: Afterimage
): void {
  if (sim.afterimages.length >= MAX_AFTERIMAGES) {
    sim.afterimages.shift();
  }
  sim.afterimages.push(af);
}

function createInitialSim() {
  const cam: CameraState = createCameraState({
    deadzoneW: 72,
    deadzoneH: 44,
    damping: 8.2,
    lookAheadDamping: 4.5,
    aimLookAheadDist: 48,
  });
  return {
    roomId: '',
    checkpointRoom: '',
    checkpointX: 196,
    checkpointY: 590,
    parkourSafeX: 196,
    parkourSafeY: 590,
    activeCheckpointId: null as string | null,
    px: 196,
    py: 590,
    vx: 0,
    vy: 0,
    facing: 1 as -1 | 1,
    grounded: false,
    coyoteMs: 0,
    jumpBufferMs: 0,
    airJumpBuffered: false,
    jumpCutEligible: false,
    dashBufferMs: 0,
    attackBufferMs: 0,
    spellBufferMs: 0,
    healBufferMs: 0,
    soulRejectFeedbackCdMs: 0,
    playerScaleX: 1,
    playerScaleY: 1,
    scaleTimerMs: 0,
    scaleDurMs: 165,
    scaleStartX: 1,
    scaleStartY: 1,
    grazeCdMs: 0,
    dashTrailCdMs: 0,
    dashGhostsLeft: 0,
    enemyHitPopMap: new Map<string, number>(),
    jumpsLeft: 1, // Native Double Jump unlocked by default!
    uppercutsUsedInAir: 0,
    cameraPeekDir: 0 as -1 | 0 | 1,
    cameraPeekHoldMs: 0,
    cameraPeekOffsetY: 0,
    hp: 6,
    maxHp: 6,
    shieldCharges: 0,
    soul: 60,
    gold: 0,
    maxSummonSlots: 2,
    minionTrackRange: 210,
    whipSpeedBuffMs: 0,
    whipCritBonusMs: 0,
    whipCritBonus: 0,
    critChance: 0.08,
    totalChestsOpened: 0,
    invulnMs: 0,
    dashInvulnMs: 0,
    didDodgeThisDash: false,
    pogoGraceMs: 0,
    dropThroughMs: 0,
    exitLockMs: 0,
    dashMs: 0,
    dashCooldownMs: 0,
    dashSlashWindowMs: 0,
    parrySurgeMs: 0,
    perfectDodgeSlowMoMs: 0,
    perfectDodgeCooldownMs: 0,
    perfectDodgeCounterMs: 0,
    bossKillSlowMoMs: 0,
    lastFinisherCritAt: 0,
    diveSlamActive: false,
    diveSlamDmg: 0,
    diveSlamRadius: 110,
    diveSlamColor: '#f97316',
    diveSlamCore: '#fef08a',
    diveSlamRainbow: false,
    diveSlamBurn: false,
    diveSlamLifesteal: 0,
    floorTransition: null as FloorTransitionState | null,
    deathSequence: null as {
      elapsedMs: number;
      durationMs: number;
      sourceLabel: string;
    } | null,
    arrivalBeamMs: 0,
    slashCooldownMs: 0,
    chargeActive: false,
    chargeMs: 0,
    chargeMaxMs: 1100,
    chargeWeaponId: '' as string,
    chargeMaxedNotified: false,
    chargeSparkCdMs: 0,
    chainTickCdMs: 0,
    activeChannelLightning: null as ChainLightningVfx | null,
    chainTipCrackling: null as { x: number; y: number; colorCore: string; colorOuter: string } | null,
    spellCooldownMs: 0,
    weaponRecoilMs: 0,
    swingAnimMs: 0,
    swingDir: 1 as -1 | 1,
    meleeComboStep: 0 as 0 | 1 | 2,
    meleeComboResetMs: 0,
    meleeAnimKind: 'slash' as 'slash' | 'thrust' | 'spin' | 'overhead',
    isUmbrellaGliding: false,
    umbrellaParticleCdMs: 0,
    broomHoverMs: 0,
    musicBeatCount: 0,
    musicBoostMs: 0,
    sweetKillCount: 0,
    arcaneSoulAccumMs: 0,
    boomerangShields: [] as BoomerangShieldEntity[],
    shieldThrowCount: 0,
    grapplingHook: null as (GrapplingHookState & { damage: number }) | null,
    grappleCooldownMs: 0,
    grapplePullPrevX: 0,
    grapplePullPrevY: 0,
    grapplePullElapsedMs: 0,
    grappleStallMs: 0,
    skateRunMs: 0,
    skateTurboActive: false,
    skateKickflipMs: 0,
    skateRamCdMs: 0,
    cameraFlashCones: [] as CameraFlashConeVfx[],
    cameraShotCount: 0,
    meowSoundCdMs: 0,
    lastHitSoundAt: 0,
    gatlingIdx: 0,
    zenithIdx: 0,
    hitstopMs: 0,
    comboCount: 0,
    comboTimerMs: 0,
    comboRankPopSeq: 0,
    comboMilestoneReached: 0,
    comboCallout: null as {
      hits: 10 | 25 | 50 | 100;
      title: string;
      accentHex: string;
      secondaryHex: string;
      elapsedMs: number;
      durationMs: number;
    } | null,
    bossPhaseCutIn: null as {
      phase: 2 | 3;
      bossName: string;
      phaseTitle: string;
      roarSub: string;
      accentHex: string;
      elapsedMs: number;
      durationMs: number;
    } | null,
    secretBanner: null as {
      title: string;
      subtitle: string;
      accentHex: string;
      secondaryHex: string;
      elapsedMs: number;
      durationMs: number;
    } | null,
    synergyBanner: null as {
      title: string;
      subtitle: string;
      calloutLabel: string;
      accentHex: string;
      secondaryHex: string;
      tier: 2 | 4;
      elapsedMs: number;
      durationMs: number;
    } | null,
    runElapsedMs: 0,
    bossFightStartedAtMs: 0,
    bossFightElapsedMs: 0,
    bossFightElapsedByRoom: {} as Record<string, number>,
    bossFightResumedDamaged: false,
    enemiesDefeated: 0,
    maxCombo: 0,
    totalRoomsVisited: 1,
    trophyLifted: false,
    trophyCelebrateMs: 0,
    cam,
    camRenderX: 0,
    camRenderY: 0,
    shakeTrauma: 0,
    shakeOscTime: 0,
    shakeOffsetX: 0,
    shakeOffsetY: 0,
    cutsceneLabel: null as string | null,
    roomProps: [] as RoomProp[],
    droppedWeaponsByRoom: {} as Record<string, DroppedWeapon[]>,
    clearChestsByRoom: {} as Record<string, RoomClearChestState>,
    pedestalOffersByRoom: {} as Record<string, PedestalChoiceState>,
    clearedCombatRooms: new Set<string>(),
    killedEnemyIds: new Set<string>(),
    enemyRemainingHp: {} as Record<string, number>,
    destructibles: [] as RoomDestructible[],
    brokenDestructibleIds: new Set<string>(),
    hiredMercenary: null as HiredMercenary | null,
    enemies: [] as ActiveEnemy[],
    minions: [] as MinionEntity[],
    summonTargetId: null as string | null,
    summonTargetTimerMs: 0,
    slashEffects: [] as WeaponSlashVfx[],
    castSigils: [] as CastSigilVfx[],
    whipLashes: [] as WhipLashVfx[],
    projectiles: [] as Array<ProjectileEntity & { isMinionShot?: boolean; poison?: boolean; frost?: boolean }>,
    meowCats: [] as MeowCatProjectile[],
    fallingStars: [] as FallingStarProjectile[],
    prismLasers: [] as PrismLaserBeam[],
    zenithSwords: [] as ZenithSword[],
    activeYoyos: [] as ActiveYoyoOrb[],
    chainLightnings: [] as ChainLightningVfx[],
    blackHoles: [] as BlackHoleOrb[],
    whipTags: [] as WhipTagVfx[],
    muzzleFlashes: [] as MuzzleFlash[],
    shockRings: [] as ShockRing[],
    impactFlashRings: [] as Array<{
      x: number;
      y: number;
      r: number;
      maxR: number;
      color: string;
      coreColor: string;
      kind: 'parry' | 'pogo' | 'secret' | 'crit';
      life: number;
      maxLife: number;
    }>,
    perfectDodgeRings: [] as Array<{ x: number; y: number; r: number; maxR: number; life: number; maxLife: number }>,
    bossShockwaves: [] as Array<{ x: number; y: number; r: number; maxR: number; color: string; life: number; maxLife: number; width: number }>,
    hitStars: [] as HitStar[],
    impactLines: [] as ImpactSlashLine[],
    localFlashes: [] as LocalKillFlash[],
    impactBursts: [] as WeaponImpactBurst[],
    pixelfxEffects: [] as PixelfxEffectEntity[],
    secretWall: null as SecretWallEntity | null,
    secretWallsByRoom: {} as Record<string, SecretWallEntity | null>,
    claimedSecretWallRoomIds: new Set<string>(),
    floatingTexts: [] as FloatingText[],
    enemyProjectiles: [] as EnemyProjectile[],
    bossHazards: [] as BossArenaHazard[],
    particles: [] as Particle[],
    soulOrbs: [] as SoulOrb[],
    goldCoins: [] as GoldCoinOrb[],
    afterimages: [] as Afterimage[],
    dashBombs: [] as DashBomb[],
    benchSitting: false,
    benchSitTimeMs: 0,
    benchX: 0,
    benchY: 0,
    interactAnims: [] as InteractionAnimEntity[],
    petX: 112,
    petY: 560,
    mouseScreenX: 380,
    mouseScreenY: 200,
    mouseWorldX: 380,
    mouseWorldY: 560,
    mouseActive: false,
    aimAngle: 0,
    keys: new Set<string>(),
    justPressed: new Set<string>(),
  };
}

let nextEntityUid = 1;

export function HollowDungeonGame({
  character,
  pet,
  returnZone = 'living',
  onExitToWorld,
  onOpenMap,
  onBossDefeated,
}: HollowDungeonGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasRectRef = useRef<{ left: number; top: number; width: number; height: number }>({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
  });
  useEffect(() => {
    const syncCanvasRect = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rectBox = canvas.getBoundingClientRect();
      if (rectBox.width > 0 && rectBox.height > 0) {
        canvasRectRef.current = {
          left: rectBox.left,
          top: rectBox.top,
          width: rectBox.width,
          height: rectBox.height,
        };
      }
    };
    syncCanvasRect();
    let ro: ResizeObserver | null = null;
    const canvas = canvasRef.current;
    if (canvas && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(syncCanvasRect);
      ro.observe(canvas);
    }
    window.addEventListener('resize', syncCanvasRect, { passive: true });
    window.addEventListener('orientationchange', syncCanvasRect, { passive: true });
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', syncCanvasRect);
      window.removeEventListener('orientationchange', syncCanvasRect);
    };
  }, []);
  const bossFriendlyVfxCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const onBossDefeatedRef = useRef(onBossDefeated);
  onBossDefeatedRef.current = onBossDefeated;

  // Roguelike run & 3-Stage × 5-Floor (1-1..3-5) or Standalone Parkour Challenge state
  const [selectedClass, setSelectedClass] = useState<FurryClassId | null>(null);
  const [isParkourMode, setIsParkourMode] = useState(false);
  const [trainingMode, setTrainingMode] = useState(false);
  const [dpsStats, setDpsStats] = useState<{
    dps: number;
    maxHit: number;
    totalDmg: number;
    hits: number;
  }>({ dps: 0, maxHit: 0, totalDmg: 0, hits: 0 });
  const [trainingPickerOpen, setTrainingPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerClass, setPickerClass] = useState<'all' | FurryClassId>('all');
  const [pickerRarity, setPickerRarity] = useState<'all' | WeaponRarity>('all');
  const [pickerAutoClose, setPickerAutoClose] = useState(true);
  const BOSS_RUSH_TOTAL_ROUNDS = 5;
  const [bossRushInfo, setBossRushInfo] = useState<{
    active: boolean;
    round: number;
    totalRounds: number;
    cleared: boolean;
    totalHoneyEarned: number;
  }>({ active: false, round: 0, totalRounds: 5, cleared: false, totalHoneyEarned: 0 });
  const [bossPostDraft, setBossPostDraft] = useState<{
    source: 'boss_rush' | 'roguelike';
    bossName: string;
    round?: number;
    totalRounds?: number;
    honeyEarned?: number;
    queueRelicDraft?: boolean;
    talentChoices: TalentKey[];
    weaponChoices: FurryWeaponDef[];
    talentPicked: TalentKey | 'gold_fallback' | null;
    weaponPicked: FurryWeaponId | 'skip' | null;
    replaceSlotIdx: number;
  } | null>(null);
  const [endlessTowerInfo, setEndlessTowerInfo] = useState<EndlessTowerState>(() => ({
    active: false,
    floor: 0,
    affixId: '',
    affixName: '',
    affixDesc: '',
    bestFloor: loadEndlessBestFloor(),
  }));
  const [endlessIntermission, setEndlessIntermission] = useState<EndlessIntermissionState | null>(null);
  const [endlessGameOver, setEndlessGameOver] = useState<{
    reachedFloor: number;
    clearedFloor: number;
    bestFloor: number;
    totalHoneyEarned: number;
  } | null>(null);
  const initialFeelPrefs = useMemo(() => loadDungeonFeelPrefs(), []);
  const [shakeStrength, setShakeStrength] = useState<1 | 0.5 | 0>(initialFeelPrefs.shakeStrength);
  const shakeStrengthRef = useRef<1 | 0.5 | 0>(initialFeelPrefs.shakeStrength);
  shakeStrengthRef.current = shakeStrength;
  const [globalScreenShakeEnabled, setGlobalScreenShakeEnabled] = useState<boolean>(
    () => loadGameSettings().screenShakeEnabled
  );
  const screenShakeEnabledRef = useRef<boolean>(loadGameSettings().screenShakeEnabled);
  const [reduceFlash, setReduceFlash] = useState<boolean>(initialFeelPrefs.reduceFlash);
  const reduceFlashRef = useRef<boolean>(initialFeelPrefs.reduceFlash);
  reduceFlashRef.current = reduceFlash;
  useEffect(() => {
    const applyGlobalShakeSetting = (enabled: boolean) => {
      screenShakeEnabledRef.current = enabled;
      setGlobalScreenShakeEnabled(enabled);
      const effectiveEnabled = enabled && !isPixelcoreReducedMotion();
      setCameraShakeStrength(simRef.current.cam, effectiveEnabled ? shakeStrengthRef.current : 0);
      if (!effectiveEnabled) {
        simRef.current.shakeTrauma = 0;
        simRef.current.shakeOffsetX = 0;
        simRef.current.shakeOffsetY = 0;
      }
    };
    applyGlobalShakeSetting(loadGameSettings().screenShakeEnabled);
    const onSettingsChanged = (e: Event) => {
      const detail = (e as CustomEvent<GameSettings>).detail;
      const enabled =
        typeof detail?.screenShakeEnabled === 'boolean'
          ? detail.screenShakeEnabled
          : loadGameSettings().screenShakeEnabled;
      applyGlobalShakeSetting(enabled);
    };
    window.addEventListener(GAME_SETTINGS_CHANGED_EVENT, onSettingsChanged);
    return () => {
      window.removeEventListener(GAME_SETTINGS_CHANGED_EVENT, onSettingsChanged);
    };
  }, []);
  const [crtLevel, setCrtLevel] = useState<WebGL2CrtLevel>(() => loadWebGL2Prefs().crtLevel ?? 'off');
  const webgl2EnabledRef = useRef<boolean>(loadWebGL2Prefs().enabled);
  useEffect(() => {
    const syncWebglPrefs = (e: Event) => {
      const detail = (e as CustomEvent<WebGL2UserPrefs>).detail;
      if (detail) {
        webgl2EnabledRef.current = detail.enabled;
        setCrtLevel(detail.crtLevel ?? 'off');
      }
    };
    window.addEventListener(WEBGL2_PREFS_EVENT, syncWebglPrefs);
    return () => {
      window.removeEventListener(WEBGL2_PREFS_EVENT, syncWebglPrefs);
      setWebGL2LutOverride(canvasRef.current, null);
      setWebGL2ManualTransition(canvasRef.current, null);
    };
  }, []);
  const cycleDungeonCrtLevel = () => {
    const cur = loadWebGL2Prefs();
    const nextCrt: WebGL2CrtLevel =
      (cur.crtLevel ?? 'off') === 'off'
        ? 'subtle'
        : cur.crtLevel === 'subtle'
          ? 'classic'
          : 'off';
    const nextPrefs: WebGL2UserPrefs = { ...cur, enabled: nextCrt !== 'off' ? true : cur.enabled, crtLevel: nextCrt };
    webgl2EnabledRef.current = nextPrefs.enabled;
    setCrtLevel(nextCrt);
    saveWebGL2Prefs(nextPrefs);
  };
  useEffect(() => {
    const effectiveShake =
      screenShakeEnabledRef.current && !isPixelcoreReducedMotion() ? shakeStrength : 0;
    setCameraShakeStrength(simRef.current.cam, effectiveShake);
    if (effectiveShake <= 0) {
      simRef.current.shakeTrauma = 0;
      simRef.current.shakeOffsetX = 0;
      simRef.current.shakeOffsetY = 0;
    }
    try {
      localStorage.setItem(
        DUNGEON_FEEL_STORAGE_KEY,
        JSON.stringify({ shakeStrength, reduceFlash })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [shakeStrength, reduceFlash, globalScreenShakeEnabled]);

  // Commercial Combat Game Feel: Trauma² Summed-Sine Camera Shake + Safe Overlapping Hit-Stop (<= 0.12s)
  const MAX_HITSTOP_MS = 120;
  const triggerHitstop = (durationMs: number): void => {
    if (durationMs <= 0) return;
    const s = simRef.current;
    s.hitstopMs = Math.min(MAX_HITSTOP_MS, Math.max(s.hitstopMs, durationMs));
  };

  const addShake = (
    cam: CameraState,
    power: number,
    durationMs: number,
    dirX?: number,
    dirY?: number
  ): void => {
    if (
      !screenShakeEnabledRef.current ||
      isPixelcoreReducedMotion() ||
      power <= 0 ||
      durationMs <= 0 ||
      cam.shakeStrength <= 0
    ) return;
    const s = simRef.current;
    const durScale = Math.min(1.25, Math.max(0.45, durationMs / 160));
    const deltaTrauma = Math.min(0.62, (power / 12) * durScale);
    s.shakeTrauma = Math.min(1, s.shakeTrauma + deltaTrauma);
    // Preserve directional kick impulse while quadratic Trauma² summed-sine owns smooth rumble
    if (dirX !== undefined || dirY !== undefined) {
      addCameraShake(cam, power * 0.48, durationMs, dirX, dirY);
    }
  };

  const stepTraumaShake = (dtMs: number): { ox: number; oy: number } => {
    const s = simRef.current;
    const safeDtSec = Math.max(0, Math.min(0.1, dtMs / 1000));
    if (
      !screenShakeEnabledRef.current ||
      isPixelcoreReducedMotion() ||
      s.cam.shakeStrength <= 0 ||
      s.shakeTrauma <= 0.005
    ) {
      s.shakeTrauma = 0;
      s.shakeOffsetX = 0;
      s.shakeOffsetY = 0;
      return { ox: 0, oy: 0 };
    }
    s.shakeOscTime += safeDtSec;
    s.shakeTrauma = Math.max(0, s.shakeTrauma - safeDtSec * 1.95);
    if (s.shakeTrauma <= 0.005) {
      s.shakeTrauma = 0;
      s.shakeOffsetX = 0;
      s.shakeOffsetY = 0;
      return { ox: 0, oy: 0 };
    }
    const maxPx = 11.5 * s.cam.shakeStrength;
    const shakeAmp = s.shakeTrauma * s.shakeTrauma * maxPx;
    const t = s.shakeOscTime;
    const ox = Math.round(shakeAmp * Math.sin(t * 37.3 + 0.7));
    const oy = Math.round(shakeAmp * Math.cos(t * 43.1 + 1.9));
    s.shakeOffsetX = ox;
    s.shakeOffsetY = oy;
    return { ox, oy };
  };
  const [savedFloorCode, setSavedFloorCode] = useState<string | null>(null);
  const [trialWeaponIds, setTrialWeaponIds] = useState<FurryWeaponId[]>([]);
  const [floorMap, setFloorMap] = useState<FloorMap>(() => generateFloorMap(1, 1));
  const [floorProgress, setFloorProgress] = useState<FloorProgress>(EMPTY_FLOOR_PROGRESS);
  const [roomId, setRoomId] = useState<string>('');
  const [inventory, setInventory] = useState<FurryWeaponId[]>(['finchStaff']);
  const [weaponUpgrades, setWeaponUpgrades] = useState<Record<string, number>>({});
  const [activeSlot, setActiveSlot] = useState<number>(0);

  const [keybinds, setKeybinds] = useState<KeybindMap>(() => loadKeybinds());
  const [showKeybinds, setShowKeybinds] = useState(false);
  const [editingTouchLayout, setEditingTouchLayout] = useState(false);
  const [inspectedWeaponIdx, setInspectedWeaponIdx] = useState<number | null>(null);
  const inspectedWeaponIdxRef = useRef<number | null>(inspectedWeaponIdx);
  inspectedWeaponIdxRef.current = inspectedWeaponIdx;
  const [soulRejectPulse, setSoulRejectPulse] = useState<{
    kind: 'spell' | 'heal';
    seq: number;
  } | null>(null);
  const soulRejectSeqRef = useRef(0);
  const soulRejectTimerRef = useRef<number | null>(null);
  const triggerSoulOrbRejectPulse = useCallback((kind: 'spell' | 'heal') => {
    const nextSeq = ++soulRejectSeqRef.current;
    setSoulRejectPulse({ kind, seq: nextSeq });
    if (soulRejectTimerRef.current !== null) {
      window.clearTimeout(soulRejectTimerRef.current);
    }
    soulRejectTimerRef.current = window.setTimeout(() => {
      setSoulRejectPulse((prev) => (prev && prev.seq === nextSeq ? null : prev));
      soulRejectTimerRef.current = null;
    }, 300);
  }, []);
  const formatCompactHudKey = (label: string): string => {
    switch (label) {
      case '鼠标左键':
        return '左键';
      case '鼠标右键':
        return '右键';
      case '鼠标中键':
        return '中键';
      case '鼠标侧键1':
        return '侧键1';
      case '鼠标侧键2':
        return '侧键2';
      default:
        return label;
    }
  };
  const [clearRecords, setClearRecords] = useState<DungeonClearRecord[]>(() =>
    loadDungeonClearRecords()
  );
  const [victoryCertificate, setVictoryCertificate] = useState<{
    current: DungeonClearRecord;
    isFresh: boolean;
  } | null>(null);
  const victoryCertTimerRef = useRef<number | null>(null);
  const inFloorTransitionSwapRef = useRef(false);
  const [showInstructor, setShowInstructor] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [showCodex, setShowCodex] = useState(false);
  const [ownedRelics, setOwnedRelics] = useState<DungeonRelicId[]>([]);
  const [activeBindings, setActiveBindings] = useState<DungeonBindingId[]>([]);
  const [hallOfGodsOpen, setHallOfGodsOpen] = useState(false);
  const hallOfGodsOpenRef = useRef(hallOfGodsOpen);
  hallOfGodsOpenRef.current = hallOfGodsOpen;
  const [hallOfGodsDraft, setHallOfGodsDraft] = useState<{
    classId: FurryClassId;
    bindings: DungeonBindingId[];
  }>({ classId: 'summoner', bindings: [] });
  type DuelSetup = { seed: number; inventory: FurryWeaponId[] };
  const hallOfGodsRef = useRef<{ active: boolean; biomeId: string; startedAtMs: number; setup?: DuelSetup }>({
    active: false,
    biomeId: '',
    startedAtMs: 0,
  });
  const [relicDraftChoices, setRelicDraftChoices] = useState<DungeonRelicDef[] | null>(null);
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [bgmStatus, setBgmStatus] = useState<ActiveBgmStatus>(() => dungeonBgmEngine.getStatus());

  const applyDungeonAudioMute = useCallback((nextMuted: boolean, _fromUser = true) => {
    if (nextMuted) {
      dungeonBgmEngine.setMuted(true);
      soundEngine.setSfxMuted(true);
    } else {
      dungeonBgmEngine.unlock();
      weaponSfx.unlock();
      dungeonBgmEngine.setMuted(false);
      soundEngine.setSfxMuted(false);
    }
  }, []);
  const [savedRunSummary, setSavedRunSummary] = useState<SavedRoguelikeRunSummary | null>(
    () => readPersistedRoguelikeRun()?.summary ?? null
  );
  const runVictoryClearedRef = useRef(false);
  const lastAutoSaveToastAtRef = useRef(0);
  const persistRunFnRef = useRef<(showToast?: boolean) => boolean>(() => false);
  const isExitingRef = useRef(false);
  const rafIdRef = useRef(0);

  const handleExitToCabin = (playDoorSfx = false, overrideZone?: WorldZone) => {
    if (isExitingRef.current) return;
    persistRunFnRef.current(false);
    isExitingRef.current = true;
    if (rafIdRef.current) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = 0;
    }
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = null;
    }
    if (lootTimerRef.current !== null) {
      window.clearTimeout(lootTimerRef.current);
      lootTimerRef.current = null;
    }
    if (victoryCertTimerRef.current !== null) {
      window.clearTimeout(victoryCertTimerRef.current);
      victoryCertTimerRef.current = null;
    }
    dungeonBgmEngine.stop(0.18);
    if (playDoorSfx) soundEngine.playDoorOpen();
    onExitToWorld(overrideZone ?? returnZone);
  };

  // Dynamic 24-Biome × 5-Mood BGM Resolver & Lifecycle Manager
  const syncRoomBgm = (
    map: FloorMap,
    roomDef: RoguelikeRoomDef,
    aliveEnemies: number,
    crossfadeSec = 0.72
  ) => {
    if (isExitingRef.current) return;
    let mood: BgmMood = 'explore';
    if (roomDef.kind === 'boss') {
      mood = aliveEnemies > 0 ? 'boss' : 'explore';
    } else if (roomDef.kind === 'treasure') {
      mood = 'treasure';
    } else if (roomDef.kind === 'event') {
      mood = 'special';
    } else if (roomDef.kind === 'parkour') {
      mood = 'combat';
    } else if ((roomDef.kind === 'combat' || roomDef.kind === 'elite') && aliveEnemies > 0) {
      mood = 'combat';
    }
    dungeonBgmEngine.setTrack(map.biome.backdropStyle, mood, crossfadeSec);
  };

  useEffect(() => {
    // Pause cozy cabin BGM while inside the roguelike dungeon
    isExitingRef.current = false;
    soundEngine.stopBgm();
    weaponSfx.preload();
    const unsub = dungeonBgmEngine.subscribe(setBgmStatus);
    const unlockOnce = () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
      if (!isExitingRef.current) {
        dungeonBgmEngine.unlock();
        weaponSfx.unlock();
      }
    };
    const handleBeforeUnload = () => {
      persistRunFnRef.current(false);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true, once: true });
    window.addEventListener('keydown', unlockOnce, { passive: true, once: true });
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      persistRunFnRef.current(false);
      isExitingRef.current = true;
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
        bannerTimerRef.current = null;
      }
      if (lootTimerRef.current !== null) {
        window.clearTimeout(lootTimerRef.current);
        lootTimerRef.current = null;
      }
      if (victoryCertTimerRef.current !== null) {
        window.clearTimeout(victoryCertTimerRef.current);
        victoryCertTimerRef.current = null;
      }
      if (soulRejectTimerRef.current !== null) {
        window.clearTimeout(soulRejectTimerRef.current);
        soulRejectTimerRef.current = null;
      }
      unsub();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      dungeonBgmEngine.stop(0.18);
      weaponSfx.dispose();
      clearBiomeBackdropCache();
      clearCompositedBackdropCache();
      disposePixelcoreLightingResources();
      disposeModularSpriteScratch();
      pixelFxRef.current.dispose();
      if (bossFriendlyVfxCanvasRef.current) {
        bossFriendlyVfxCanvasRef.current.width = 0;
        bossFriendlyVfxCanvasRef.current.height = 0;
        bossFriendlyVfxCanvasRef.current = null;
      }
      if (spriteTrailScratchCanvas) {
        spriteTrailScratchCanvas.width = 0;
        spriteTrailScratchCanvas.height = 0;
        spriteTrailScratchCanvas = null;
        spriteTrailScratchCtx = null;
      }
      for (const sprite of localFlashSpriteCache.values()) {
        sprite.width = 0;
        sprite.height = 0;
      }
      localFlashSpriteCache.clear();
    };
  }, []);
  const [mapExpanded, setMapExpanded] = useState(false);
  const [talents, setTalents] = useState<RunTalents>(INITIAL_RUN_TALENTS);
  const [roomsWithUnopenedChest, setRoomsWithUnopenedChest] = useState<string[]>([]);

  const [hud, setHud] = useState({
    hp: 6,
    maxHp: 6,
    shields: 0,
    soul: 60,
    gold: 0,
    bossHp: 0,
    bossMaxHp: 0,
    bossTitle: '',
    bossCombatBadge: '',
    bossPhase: 1 as 1 | 2 | 3,
    bossShieldHp: 0,
    bossShieldMaxHp: 0,
    bossStaggered: false,
    summonSlotsUsed: 0,
    maxSummonSlots: 2,
    totalChests: 0,
    critPct: 8,
    combo: 0,
    comboTimerPct: 0,
    comboPopSeq: 0,
  });
  const runBonusesRef = useRef<ActiveRunBonuses>({ ...DEFAULT_RUN_BONUSES });
  const [banner, setBanner] = useState<{ title: string; sub: string } | null>(null);
  // Boss Delayed Ghost Damage Bar (ref-driven, zero 60Hz React state updates) + Shield Shatter Flash + Non-Blocking Intro Curtain + P2/P3 Phase Spectacle
  const bossGhostBarRef = useRef<HTMLDivElement | null>(null);
  const bossGhostStateRef = useRef<{
    ghostPct: number;
    targetPct: number;
    lastHpPct: number;
    holdUntilMs: number;
    rafId: number;
    lastFrameMs: number;
    bossKey: string;
  }>({
    ghostPct: 100,
    targetPct: 100,
    lastHpPct: 100,
    holdUntilMs: 0,
    rafId: 0,
    lastFrameMs: 0,
    bossKey: '',
  });
  const [bossShieldBreakFlash, setBossShieldBreakFlash] = useState(false);
  const prevBossShieldRef = useRef<{ bossKey: string; shieldHp: number }>({
    bossKey: '',
    shieldHp: 0,
  });
  const bossShieldFlashTimerRef = useRef<number | null>(null);
  const [bossIntroBanner, setBossIntroBanner] = useState<{
    key: number;
    title: string;
    subtitle: string;
  } | null>(null);
  const lastBossIntroSigRef = useRef<string>('');
  const bossIntroTimerRef = useRef<number | null>(null);
  const [bossDefeatBanner, setBossDefeatBanner] = useState<{
    key: number;
    title: string;
  } | null>(null);
  const bossDefeatTimerRef = useRef<number | null>(null);
  const triggerBossDefeatSpectacle = (bossName: string, bx: number, by: number) => {
    const sim = simRef.current;
    sim.hitstopMs = Math.max(sim.hitstopMs, 115);
    if (screenShakeEnabledRef.current) {
      addCameraShake(sim.cam, 7.5, 320, 0, -1);
    }
    spawnRing(bx, by - 24, 130, '#facc15', 560);
    spawnRing(bx, by - 24, 86, '#f43f5e', 440);
    spawnRing(bx, by - 24, 52, '#ffffff', 300);
    spawnRainbowConfetti(bx, by - 32, 34, 4.2);
    setBossDefeatBanner({ key: Date.now(), title: bossName });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('dongdong:achievement-check'));
    }
    if (bossDefeatTimerRef.current) window.clearTimeout(bossDefeatTimerRef.current);
    bossDefeatTimerRef.current = window.setTimeout(() => {
      setBossDefeatBanner(null);
      bossDefeatTimerRef.current = null;
    }, 1550);
  };
  const bossPhaseTrackRef = useRef<{ bossId: string; phase: 1 | 2 | 3 }>({
    bossId: '',
    phase: 1,
  });
  const phaseShockwaveRef = useRef<
    Array<{
      x: number;
      y: number;
      phase: 2 | 3;
      elapsedMs: number;
      durationMs: number;
      maxRadius: number;
      embers: Array<{
        angle: number;
        speed: number;
        size: number;
        color: string;
        lift: number;
      }>;
    }>
  >([]);

  // Delayed Ghost Damage Bar (260ms hold -> ~38%/sec smooth white-gold drain via direct DOM ref; zero 60Hz React re-renders or rAF churn!)
  useEffect(() => {
    const applyGhostWidth = (pct: number) => {
      const clamped = Math.max(0, Math.min(100, pct));
      if (bossGhostBarRef.current) {
        bossGhostBarRef.current.style.width = `${clamped}%`;
      }
    };
    const st = bossGhostStateRef.current;
    const cancelGhostRaf = () => {
      if (st.rafId) {
        window.cancelAnimationFrame(st.rafId);
        st.rafId = 0;
      }
    };

    if (!selectedClass || hud.bossMaxHp <= 0 || hud.bossHp <= 0) {
      cancelGhostRaf();
      st.bossKey = '';
      st.ghostPct = 100;
      st.targetPct = 100;
      st.lastHpPct = 100;
      st.holdUntilMs = 0;
      applyGhostWidth(100);
      return;
    }
    const targetPct = Math.max(0, Math.min(100, (hud.bossHp / hud.bossMaxHp) * 100));
    const bossKey = `${hud.bossTitle}::${hud.bossMaxHp}::${roomId}::${bossRushInfo.round}`;
    const nowMs = performance.now();

    if (st.bossKey !== bossKey) {
      cancelGhostRaf();
      st.bossKey = bossKey;
      st.ghostPct = targetPct;
      st.targetPct = targetPct;
      st.lastHpPct = targetPct;
      st.holdUntilMs = 0;
      applyGhostWidth(targetPct);
      return;
    }

    st.targetPct = targetPct;
    if (targetPct < st.lastHpPct - 0.01) {
      if (st.ghostPct < st.lastHpPct) st.ghostPct = st.lastHpPct;
      st.holdUntilMs = nowMs + 260;
      st.lastHpPct = targetPct;
    } else if (targetPct > st.lastHpPct + 0.01) {
      st.lastHpPct = targetPct;
      if (st.ghostPct < targetPct) {
        st.ghostPct = targetPct;
        applyGhostWidth(targetPct);
      }
    }

    if (st.ghostPct <= st.targetPct + 0.02) {
      cancelGhostRaf();
      st.ghostPct = st.targetPct;
      applyGhostWidth(st.targetPct);
      return;
    }

    applyGhostWidth(Math.max(st.targetPct, st.ghostPct));

    if (st.rafId === 0) {
      st.lastFrameMs = performance.now();
      const tickGhost = (frameNow: number) => {
        const dtSec = Math.min(0.06, Math.max(0, (frameNow - st.lastFrameMs) / 1000));
        st.lastFrameMs = frameNow;
        if (frameNow >= st.holdUntilMs) {
          st.ghostPct = Math.max(st.targetPct, st.ghostPct - dtSec * 38);
          applyGhostWidth(Math.max(st.targetPct, st.ghostPct));
        }
        if (st.ghostPct > st.targetPct + 0.02) {
          st.rafId = window.requestAnimationFrame(tickGhost);
        } else {
          st.ghostPct = st.targetPct;
          applyGhostWidth(st.targetPct);
          st.rafId = 0;
        }
      };
      st.rafId = window.requestAnimationFrame(tickGhost);
    }
  }, [selectedClass, hud.bossHp, hud.bossMaxHp, hud.bossTitle, roomId, bossRushInfo.round]);

  // Unmount-only cleanup for Boss Ghost Damage rAF
  useEffect(() => {
    return () => {
      const st = bossGhostStateRef.current;
      if (st.rafId) {
        window.cancelAnimationFrame(st.rafId);
        st.rafId = 0;
      }
    };
  }, []);

  // Brief crisp cyan shield-shatter highlight when Boss Shield breaks to 0
  useEffect(() => {
    const bossKey =
      selectedClass && hud.bossMaxHp > 0 && hud.bossHp > 0
        ? `${hud.bossTitle}::${hud.bossMaxHp}::${roomId}::${bossRushInfo.round}`
        : '';
    const prev = prevBossShieldRef.current;
    if (bossKey && prev.bossKey === bossKey && prev.shieldHp > 0 && hud.bossShieldHp === 0) {
      setBossShieldBreakFlash(true);
      if (bossShieldFlashTimerRef.current) window.clearTimeout(bossShieldFlashTimerRef.current);
      bossShieldFlashTimerRef.current = window.setTimeout(() => {
        setBossShieldBreakFlash(false);
        bossShieldFlashTimerRef.current = null;
      }, 540);
    } else if (!bossKey) {
      setBossShieldBreakFlash(false);
    }
    prevBossShieldRef.current = { bossKey, shieldHp: hud.bossShieldHp };
  }, [selectedClass, hud.bossShieldHp, hud.bossHp, hud.bossMaxHp, hud.bossTitle, roomId, bossRushInfo.round]);

  // Non-Blocking Hollow Knight / Dead Cells Style Boss Intro Nameplate (1.3s, never locks input!)
  useEffect(() => {
    if (!selectedClass || hud.bossMaxHp <= 0 || hud.bossHp <= 0 || !hud.bossTitle) {
      if (!selectedClass || hud.bossMaxHp <= 0) {
        lastBossIntroSigRef.current = '';
      }
      return;
    }
    const introSig = `${roomId}::${hud.bossTitle}::${hud.bossMaxHp}::${bossRushInfo.active ? bossRushInfo.round : 0}`;
    if (lastBossIntroSigRef.current === introSig) return;
    lastBossIntroSigRef.current = introSig;
    const subText = bossRushInfo.active
      ? `BOSS RUSH · 第 ${bossRushInfo.round}/${bossRushInfo.totalRounds} 轮${hud.bossCombatBadge ? ` · ${hud.bossCombatBadge}` : ''}`
      : hud.bossCombatBadge || '灾厄领主降临';
    setBossIntroBanner({
      key: Date.now(),
      title: hud.bossTitle,
      subtitle: subText,
    });
    if (bossIntroTimerRef.current) window.clearTimeout(bossIntroTimerRef.current);
    bossIntroTimerRef.current = window.setTimeout(() => {
      setBossIntroBanner(null);
      bossIntroTimerRef.current = null;
    }, 1300);
  }, [
    selectedClass,
    hud.bossTitle,
    hud.bossMaxHp,
    hud.bossHp,
    hud.bossCombatBadge,
    roomId,
    bossRushInfo.active,
    bossRushInfo.round,
    bossRushInfo.totalRounds,
  ]);

  useEffect(() => {
    return () => {
      if (bossShieldFlashTimerRef.current) window.clearTimeout(bossShieldFlashTimerRef.current);
      if (bossIntroTimerRef.current) window.clearTimeout(bossIntroTimerRef.current);
      if (bossDefeatTimerRef.current) window.clearTimeout(bossDefeatTimerRef.current);
    };
  }, []);
  const [lootToast, setLootToast] = useState<{
    weapon?: FurryWeaponDef;
    title: string;
    desc: string;
  } | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const lootTimerRef = useRef<number | null>(null);
  const clearTransientHudTimersAndBanners = () => {
    if (victoryCertTimerRef.current !== null) {
      window.clearTimeout(victoryCertTimerRef.current);
      victoryCertTimerRef.current = null;
    }
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = null;
    }
    setBanner(null);
    if (lootTimerRef.current !== null) {
      window.clearTimeout(lootTimerRef.current);
      lootTimerRef.current = null;
    }
    setLootToast(null);
    if (bossIntroTimerRef.current !== null) {
      window.clearTimeout(bossIntroTimerRef.current);
      bossIntroTimerRef.current = null;
    }
    setBossIntroBanner(null);
    lastBossIntroSigRef.current = '';
    if (bossDefeatTimerRef.current !== null) {
      window.clearTimeout(bossDefeatTimerRef.current);
      bossDefeatTimerRef.current = null;
    }
    setBossDefeatBanner(null);
    if (bossShieldFlashTimerRef.current !== null) {
      window.clearTimeout(bossShieldFlashTimerRef.current);
      bossShieldFlashTimerRef.current = null;
    }
    setBossShieldBreakFlash(false);
    if (soulRejectTimerRef.current !== null) {
      window.clearTimeout(soulRejectTimerRef.current);
      soulRejectTimerRef.current = null;
    }
    setSoulRejectPulse(null);
  };
  const [popup, setPopup] = useState<{
    icon: PixelUiIconName;
    title: string;
    desc: string;
    actionLabel?: string;
    onConfirm?: () => void;
  } | null>(null);
  const popupRef = useRef(popup);
  popupRef.current = popup;
  const dismissPopup = () => {
    const cur = popupRef.current;
    if (!cur) return;
    popupRef.current = null;
    setPopup(null);
    cur.onConfirm?.();
  };

  const floorMapRef = useRef(floorMap);
  floorMapRef.current = floorMap;
  const isParkourModeRef = useRef(isParkourMode);
  isParkourModeRef.current = isParkourMode;
  const trainingModeRef = useRef(trainingMode);
  trainingModeRef.current = trainingMode;
  const trainingPickerOpenRef = useRef(trainingPickerOpen);
  trainingPickerOpenRef.current = trainingPickerOpen;
  const trainingPickerDialogRef = useRef<HTMLDivElement | null>(null);
  const trainingPickerBackdropDownRef = useRef(false);
  const dpsTrackerRef = useRef<{
    events: { time: number; dmg: number }[];
    maxHit: number;
    totalDmg: number;
    hits: number;
  }>({ events: [], maxHit: 0, totalDmg: 0, hits: 0 });
  const bossRushRef = useRef<{ active: boolean; round: number; totalRounds: number }>({
    active: false,
    round: 0,
    totalRounds: 5,
  });
  const bossRushBiomesRef = useRef<BiomeDef[]>([]);
  const bossRushClearedRef = useRef(false);
  const bossPostDraftRef = useRef(bossPostDraft);
  bossPostDraftRef.current = bossPostDraft;
  const endlessTowerRef = useRef<EndlessTowerState>({
    active: false,
    floor: 0,
    affixId: '',
    affixName: '',
    affixDesc: '',
    bestFloor: loadEndlessBestFloor(),
  });
  const endlessIntermissionRef = useRef<EndlessIntermissionState | null>(endlessIntermission);
  endlessIntermissionRef.current = endlessIntermission;
  const endlessGameOverRef = useRef<{
    reachedFloor: number;
    clearedFloor: number;
    bestFloor: number;
    totalHoneyEarned: number;
  } | null>(endlessGameOver);
  endlessGameOverRef.current = endlessGameOver;
  const endlessTotalHoneyRef = useRef(0);
  const endlessSoulAccumRef = useRef(0);
  const trialWeaponIdsRef = useRef<FurryWeaponId[]>(trialWeaponIds);
  trialWeaponIdsRef.current = trialWeaponIds;
  const savedRunRef = useRef<SavedRoguelikeRun | null>(null);
  const parkourRewardClaimedFloorCodeRef = useRef<string | null>(null);
  const runBiomesRef = useRef<Record<DungeonStage, BiomeDef>>(rollRunBiomes());
  const classRef = useRef<FurryClassId>(selectedClass ?? 'summoner');
  if (selectedClass) classRef.current = selectedClass;
  const selectedClassRef = useRef<FurryClassId | null>(selectedClass);
  selectedClassRef.current = selectedClass;
  const secretWallFailToastAtRef = useRef(0);
  const floorProgressRef = useRef(floorProgress);
  floorProgressRef.current = floorProgress;
  const inventoryRef = useRef(inventory);
  inventoryRef.current = inventory;
  const upgradesRef = useRef(weaponUpgrades);
  upgradesRef.current = weaponUpgrades;
  const activeSlotRef = useRef(activeSlot);
  activeSlotRef.current = activeSlot;
  const keybindsRef = useRef(keybinds);
  keybindsRef.current = keybinds;
  useEffect(() => {
    const onKeybindsChanged = (e: Event) => {
      const detail = (e as CustomEvent<KeybindMap | undefined>).detail;
      const next =
        detail && typeof detail === 'object' && Array.isArray(detail.moveLeft)
          ? detail
          : loadKeybinds();
      keybindsRef.current = next;
      setKeybinds(next);
    };
    window.addEventListener(KEYBINDS_CHANGED_EVENT, onKeybindsChanged);
    const onSaveSlotChanged = () => {
      clearTransientHudTimersAndBanners();
      const nextClearRecords = loadDungeonClearRecords();
      setClearRecords(nextClearRecords);
      setSavedRunSummary(readPersistedRoguelikeRun()?.summary ?? null);
      const nextBest = loadEndlessBestFloor();
      const nextBindings = loadSavedBindingPrefs();
      setHallOfGodsDraft((prev) => ({ ...prev, bindings: nextBindings }));
      activeBindingsRef.current = nextBindings;
      setActiveBindings(nextBindings);
      setOwnedRelics([]);
      ownedRelicsRef.current = [];
      activeSynergyProfilesRef.current = [];
      setBossPostDraft(null);
      bossPostDraftRef.current = null;
      setPopup(null);
      popupRef.current = null;
      phoenixUsedRef.current = false;
      parkourRewardClaimedFloorCodeRef.current = null;
      runVictoryClearedRef.current = false;
      runBonusesRef.current = { ...DEFAULT_RUN_BONUSES };
      setHallOfGodsOpen(false);
      setShowCodex(false);
      setShowAdminModal(false);
      setShowKeybinds(false);
      setEditingTouchLayout(false);
      setMapExpanded(false);
      setInspectedWeaponIdx(null);
      menuBackdropDownRef.current = false;
      trainingPickerBackdropDownRef.current = false;
      if (selectedClassRef.current !== null) {
        // Abort the live run cleanly WITHOUT persisting cross-slot state
        clearAllInputsRef.current();
        resetTransientFloorAndRunState(simRef.current);
        simRef.current.enemies = [];
        simRef.current.bossHazards = [];
        simRef.current.enemyProjectiles = [];
        dungeonBgmEngine.stop(0.25);
        setTrainingMode(false);
        trainingModeRef.current = false;
        setTrainingPickerOpen(false);
        trainingPickerOpenRef.current = false;
        setIsParkourMode(false);
        isParkourModeRef.current = false;
        bossRushRef.current = { active: false, round: 0, totalRounds: BOSS_RUSH_TOTAL_ROUNDS };
        bossRushClearedRef.current = false;
        setBossRushInfo({
          active: false,
          round: 0,
          totalRounds: BOSS_RUSH_TOTAL_ROUNDS,
          cleared: false,
          totalHoneyEarned: 0,
        });
        hallOfGodsRef.current = { active: false, biomeId: '', startedAtMs: 0 };
        const idleEndless: EndlessTowerState = {
          active: false,
          floor: 0,
          affixId: '',
          affixName: '',
          affixDesc: '',
          bestFloor: nextBest,
        };
        endlessTowerRef.current = idleEndless;
        setEndlessTowerInfo(idleEndless);
        setEndlessIntermission(null);
        endlessIntermissionRef.current = null;
        setEndlessGameOver(null);
        endlessGameOverRef.current = null;
        endlessTotalHoneyRef.current = 0;
        endlessSoulAccumRef.current = 0;
        savedRunRef.current = null;
        setSavedFloorCode(null);
        setTrialWeaponIds([]);
        trialWeaponIdsRef.current = [];
        setBossPostDraft(null);
        bossPostDraftRef.current = null;
        setRelicDraftChoices(null);
        relicDraftRef.current = null;
        setPopup(null);
        popupRef.current = null;
        setShowInstructor(false);
        setMenuOpen(false);
        setVictoryCertificate(null);
        showClassSelectRef.current = true;
        setSelectedClass(null);
      } else {
        setVictoryCertificate((prev) =>
          prev && nextClearRecords.some((r) => r.id === prev.current.id) ? prev : null
        );
        endlessTowerRef.current = { ...endlessTowerRef.current, bestFloor: nextBest };
        setEndlessTowerInfo((prev) => ({ ...prev, bestFloor: nextBest }));
      }
      const nextKb = loadKeybinds();
      keybindsRef.current = nextKb;
      setKeybinds(nextKb);
      const nextFeel = loadDungeonFeelPrefs();
      setShakeStrength(nextFeel.shakeStrength);
      setReduceFlash(nextFeel.reduceFlash);
    };
    const onStorageChanged = (ev: StorageEvent) => {
      if (ev.storageArea !== window.localStorage) return;
      if (ev.key === null || ev.key === 'furry_town_active_slot_v1') {
        onSaveSlotChanged();
        return;
      }
      if (ev.key === 'dongdong_dungeon_clear_records_v1') {
        const nextClearRecords = loadDungeonClearRecords();
        setClearRecords(nextClearRecords);
        setVictoryCertificate((prev) =>
          prev && nextClearRecords.some((r) => r.id === prev.current.id) ? prev : null
        );
        return;
      }
      if (ev.key === 'dongdong_dungeon_keybinds_v1') {
        const nextKb = loadKeybinds();
        keybindsRef.current = nextKb;
        setKeybinds(nextKb);
        return;
      }
      if (ev.key === 'dongdong_dungeon_feel_v1') {
        const nextFeel = loadDungeonFeelPrefs();
        setShakeStrength(nextFeel.shakeStrength);
        setReduceFlash(nextFeel.reduceFlash);
        return;
      }
      if (ev.key === 'dongdong_dungeon_bindings_v1') {
        const nextBindings = loadSavedBindingPrefs();
        setHallOfGodsDraft((prev) => ({ ...prev, bindings: nextBindings }));
        if (selectedClassRef.current === null) {
          activeBindingsRef.current = nextBindings;
          setActiveBindings(nextBindings);
        }
        return;
      }
      if (ev.key === 'dongdong_dungeon_endless_best_v1') {
        const nextBest = loadEndlessBestFloor();
        endlessTowerRef.current = {
          ...endlessTowerRef.current,
          bestFloor: Math.max(endlessTowerRef.current.bestFloor, nextBest),
        };
        setEndlessTowerInfo((prev) => ({
          ...prev,
          bestFloor: Math.max(prev.bestFloor, nextBest),
        }));
      }
    };
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    window.addEventListener('storage', onStorageChanged);
    return () => {
      window.removeEventListener(KEYBINDS_CHANGED_EVENT, onKeybindsChanged);
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
      window.removeEventListener('storage', onStorageChanged);
    };
  }, []);
  const showKeybindsRef = useRef(showKeybinds);
  showKeybindsRef.current = showKeybinds;
  const editingTouchLayoutRef = useRef(editingTouchLayout);
  editingTouchLayoutRef.current = editingTouchLayout;
  const victoryCertRef = useRef(victoryCertificate);
  victoryCertRef.current = victoryCertificate;
  const showInstructorRef = useRef(showInstructor);
  showInstructorRef.current = showInstructor;
  const showAdminRef = useRef(showAdminModal);
  showAdminRef.current = showAdminModal;
  const showCodexRef = useRef(showCodex);
  showCodexRef.current = showCodex;
  const ownedRelicsRef = useRef<DungeonRelicId[]>(ownedRelics);
  ownedRelicsRef.current = ownedRelics;
  const activeBindingsRef = useRef<DungeonBindingId[]>(activeBindings);
  activeBindingsRef.current = activeBindings;
  const cachedBindingRulesRef = useRef<{
    key: string;
    value: ReturnType<typeof resolveBindingRules>;
  } | null>(null);
  const getBindingRules = (bindings: DungeonBindingId[] = activeBindingsRef.current) => {
    const key = bindings.join('|');
    const cached = cachedBindingRulesRef.current;
    if (cached && cached.key === key) {
      return cached.value;
    }
    const value = resolveBindingRules(bindings);
    cachedBindingRulesRef.current = { key, value };
    return value;
  };
  const cachedRelicBonusesRef = useRef<{
    key: string;
    value: ReturnType<typeof computeRelicBonuses>;
  } | null>(null);
  const getRelicBonuses = (
    relics?: DungeonRelicId[],
    bindings?: DungeonBindingId[]
  ) => {
    const effectiveRelics =
      relics !== undefined
        ? relics
        : getBindingRules(bindings).noRelics
          ? []
          : ownedRelicsRef.current;
    const key = effectiveRelics.join('|');
    const cached = cachedRelicBonusesRef.current;
    if (cached && cached.key === key) {
      return cached.value;
    }
    const value = computeRelicBonuses(effectiveRelics);
    cachedRelicBonusesRef.current = { key, value };
    return value;
  };
  const activeSynergyProfilesRef = useRef<SynergyVisualProfile[]>([]);
  activeSynergyProfilesRef.current = getActiveSynergyVisualProfiles(
    getBindingRules(activeBindings).noRelics ? [] : ownedRelics
  );
  const relicDraftRef = useRef<DungeonRelicDef[] | null>(relicDraftChoices);
  relicDraftRef.current = relicDraftChoices;
  const phoenixUsedRef = useRef(false);
  const talentsRef = useRef(talents);
  talentsRef.current = talents;
  const mapExpandedRef = useRef(mapExpanded);
  mapExpandedRef.current = mapExpanded;
  const showClassSelectRef = useRef(selectedClass === null);
  showClassSelectRef.current = selectedClass === null;
  const charRef = useRef(character);
  charRef.current = character;
  const petRef = useRef(pet);
  petRef.current = pet;

  const simRef = useRef<ReturnType<typeof createInitialSim> | null>(null) as MutableRefObject<
    ReturnType<typeof createInitialSim>
  >;
  if (simRef.current === null) {
    simRef.current = createInitialSim();
  }
  const pixelFxRef = useRef<PixelFxManager | null>(null) as MutableRefObject<PixelFxManager>;
  if (pixelFxRef.current === null) {
    pixelFxRef.current = new PixelFxManager(18);
  }
  const lastSparkAtRef = useRef<number>(0);
  const lastSlashAtRef = useRef<number>(0);
  const lastPoofAtRef = useRef<number>(0);
  const lastZapAtRef = useRef<number>(0);
  const lastBossFxAtRef = useRef<number>(0);

  // Mobile / Touch Virtual Gamepad + Compact Menu + Smart Auto-Aim State
  const TOUCH_PREF_STORAGE_KEY = 'dongdong_dungeon_touch_pref_v1';
  const detectTouchOrCompactViewport = () => {
    if (typeof window === 'undefined') return false;
    try {
      const saved = localStorage.getItem(TOUCH_PREF_STORAGE_KEY);
      if (saved === '1' || saved === 'true') return true;
      if (saved === '0' || saved === 'false') return false;
    } catch {
      // ignore storage failures
    }
    // Default virtual touch controls ON when the device has a coarse primary touch pointer OR on narrow (<768px) viewports;
    // keep desktop fine-pointer browsers (>=768px, e.g. 1280x720) OFF unless explicitly enabled.
    return Boolean(window.matchMedia?.('(pointer: coarse)')?.matches) || window.innerWidth < 768;
  };
  const [touchControlsEnabled, setTouchControlsEnabled] = useState<boolean>(
    detectTouchOrCompactViewport
  );
  const touchControlsEnabledRef = useRef(touchControlsEnabled);
  touchControlsEnabledRef.current = touchControlsEnabled;
  const hasPersistedTouchPref = () => {
    if (typeof window === 'undefined') return false;
    try {
      const saved = localStorage.getItem(TOUCH_PREF_STORAGE_KEY);
      return saved === '1' || saved === 'true' || saved === '0' || saved === 'false';
    } catch {
      return false;
    }
  };
  const touchUserOverrodeRef = useRef<boolean>(hasPersistedTouchPref());
  const preEditTouchSnapshotRef = useRef<{ enabled: boolean; userOverrode: boolean } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [bottomBarCollapsed, setBottomBarCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem('dongdong_dungeon_bottombar_collapsed_v1') === '1';
    } catch {
      return false;
    }
  });
  const toggleBottomBarCollapsed = useCallback(() => {
    soundEngine.playClick();
    setBottomBarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('dongdong_dungeon_bottombar_collapsed_v1', next ? '1' : '0');
      } catch {
        // ignore storage failures
      }
      return next;
    });
  }, []);
  const menuOpenRef = useRef(menuOpen);
  menuOpenRef.current = menuOpen;
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const menuBackdropDownRef = useRef(false);
  const dungeonRootRef = useRef<HTMLDivElement | null>(null);
  const NON_BLOCKING_DIALOG_SELECTOR =
    '[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"]';
  const DUNGEON_EXTERNAL_EXCLUDE_SELECTOR =
    `[data-dungeon-internal-dialog="true"], [data-dungeon-root="true"] *, ${NON_BLOCKING_DIALOG_SELECTOR}`;
  const isExternalBlockingDialog = useCallback((el: HTMLElement): boolean => {
    return (
      !el.matches(DUNGEON_EXTERNAL_EXCLUDE_SELECTOR) &&
      !el.closest(DUNGEON_EXTERNAL_EXCLUDE_SELECTOR)
    );
  }, []);
  const hasExternalDialog = useCallback((): boolean => {
    return hasCachedVisibleDialog({
      includePxModal: true,
      excludeSelector: DUNGEON_EXTERNAL_EXCLUDE_SELECTOR,
    });
  }, []);
  const hasFreshExternalDialog = useCallback((): boolean => {
    return getFreshVisibleDialogs(true).some(isExternalBlockingDialog);
  }, [isExternalBlockingDialog]);
  const [isNarrowPortrait, setIsNarrowPortrait] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      window.innerWidth < window.innerHeight &&
      window.innerWidth < 640
  );
  const [portraitHintDismissed, setPortraitHintDismissed] = useState(false);
  const lastRealMouseMoveRef = useRef<number>(0);
  const lastTouchPointerRef = useRef<number>(0);
  const kbHeldCodesRef = useRef<Set<string>>(new Set());
  const kbPhysicalCodeMapRef = useRef<Map<string, InputCode>>(new Map());
  const touchHeldCodesRef = useRef<Set<string>>(new Set());
  const gamepadHeldByActionRef = useRef<Partial<Record<DungeonActionId, string>>>({});
  const gamepadHealHoldMsRef = useRef<number>(0);
  const touchDirRef = useRef<TouchDirectionState>({
    left: false,
    right: false,
    up: false,
    down: false,
  });
  const touchActionHeldRef = useRef<Partial<Record<DungeonTouchAction, boolean>>>({});

  const getPrimaryActionCode = useCallback((action: DungeonActionId): string | null => {
    const slots = keybindsRef.current[action];
    return slots?.[0] ?? slots?.[1] ?? null;
  }, []);

  const isCodeHeldByGamepad = useCallback((code: string): boolean => {
    const heldMap = gamepadHeldByActionRef.current;
    for (const key in heldMap) {
      if (heldMap[key as DungeonActionId] === code) return true;
    }
    return false;
  }, []);

  const clearAllGamepadInputs = useCallback(() => {
    const sim = simRef.current;
    const heldMap = gamepadHeldByActionRef.current;
    const codes = Object.values(heldMap);
    gamepadHeldByActionRef.current = {};
    gamepadHealHoldMsRef.current = 0;
    for (const code of codes) {
      if (
        code &&
        !kbHeldCodesRef.current.has(code) &&
        !touchHeldCodesRef.current.has(code)
      ) {
        sim.keys.delete(code);
      }
    }
  }, []);

  const setGamepadActionState = useCallback(
    (action: DungeonActionId, pressed: boolean, forceJustPressed = false) => {
      const sim = simRef.current;
      const heldMap = gamepadHeldByActionRef.current;
      const prevCode = heldMap[action];
      if (pressed) {
        const code = prevCode ?? getPrimaryActionCode(action);
        if (!code) return;
        const wasHeldByPad = prevCode !== undefined;
        heldMap[action] = code;
        const wasDown = sim.keys.has(code);
        sim.keys.add(code);
        if ((!wasDown && !wasHeldByPad) || forceJustPressed) {
          sim.justPressed.add(code);
        }
      } else {
        if (prevCode === undefined) return;
        delete heldMap[action];
        if (
          !isCodeHeldByGamepad(prevCode) &&
          !kbHeldCodesRef.current.has(prevCode) &&
          !touchHeldCodesRef.current.has(prevCode)
        ) {
          sim.keys.delete(prevCode);
        }
      }
    },
    [getPrimaryActionCode, isCodeHeldByGamepad]
  );

  const clearAllTouchInputs = useCallback(() => {
    const sim = simRef.current;
    for (const code of touchHeldCodesRef.current) {
      if (!kbHeldCodesRef.current.has(code) && !isCodeHeldByGamepad(code)) {
        sim.keys.delete(code);
      }
    }
    touchHeldCodesRef.current.clear();
    touchDirRef.current = { left: false, right: false, up: false, down: false };
    touchActionHeldRef.current = {};
  }, [isCodeHeldByGamepad]);

  const clearAllInputs = useCallback(() => {
    const sim = simRef.current;
    sim.keys.clear();
    sim.justPressed.clear();
    sim.jumpBufferMs = 0;
    sim.airJumpBuffered = false;
    sim.dashBufferMs = 0;
    sim.attackBufferMs = 0;
    sim.spellBufferMs = 0;
    sim.healBufferMs = 0;
    kbHeldCodesRef.current.clear();
    kbPhysicalCodeMapRef.current.clear();
    clearAllTouchInputs();
    clearAllGamepadInputs();
  }, [clearAllTouchInputs, clearAllGamepadInputs]);
  const clearAllInputsRef = useRef(clearAllInputs);
  clearAllInputsRef.current = clearAllInputs;

  // Auto-pause active dungeon gameplay when tab/Steam Overlay is hidden so Alt-Tab never causes free hits!
  useVisibilityPause(
    () => {
      if (isExitingRef.current) return;
      clearAllInputs();
      const alreadyPaused =
        menuOpenRef.current ||
        showClassSelectRef.current ||
        showKeybindsRef.current ||
        editingTouchLayoutRef.current ||
        victoryCertRef.current !== null ||
        mapExpandedRef.current ||
        showInstructorRef.current ||
        showAdminRef.current ||
        showCodexRef.current ||
        hallOfGodsOpenRef.current ||
        trainingPickerOpenRef.current ||
        relicDraftRef.current !== null ||
        bossPostDraftRef.current !== null ||
        bossRushClearedRef.current ||
        popupRef.current !== null ||
        endlessIntermissionRef.current !== null ||
        endlessGameOverRef.current !== null;
      if (!alreadyPaused) {
        menuOpenRef.current = true;
        setMenuOpen(true);
      }
    },
    true
  );

  const setTouchKeyState = useCallback(
    (action: DungeonActionId, pressed: boolean) => {
      const code = getPrimaryActionCode(action);
      if (!code) return;
      const sim = simRef.current;
      if (pressed) {
        const wasDown = sim.keys.has(code);
        touchHeldCodesRef.current.add(code);
        sim.keys.add(code);
        if (!wasDown) sim.justPressed.add(code);
      } else {
        touchHeldCodesRef.current.delete(code);
        if (!kbHeldCodesRef.current.has(code) && !isCodeHeldByGamepad(code)) {
          sim.keys.delete(code);
        }
      }
    },
    [getPrimaryActionCode, isCodeHeldByGamepad]
  );

  const handleTouchDirectionChange = useCallback(
    (next: TouchDirectionState) => {
      const prev = touchDirRef.current;
      touchDirRef.current = next;
      if (prev.left !== next.left) setTouchKeyState('moveLeft', next.left);
      if (prev.right !== next.right) setTouchKeyState('moveRight', next.right);
      if (prev.up !== next.up) setTouchKeyState('up', next.up);
      if (prev.down !== next.down) setTouchKeyState('down', next.down);
    },
    [setTouchKeyState]
  );

  const handleTouchActionChange = useCallback(
    (action: DungeonTouchAction, pressed: boolean) => {
      const prev = Boolean(touchActionHeldRef.current[action]);
      if (prev === pressed) return;
      touchActionHeldRef.current[action] = pressed;
      if (action === 'switchWeapon') {
        if (pressed) {
          const len = inventoryRef.current.length;
          if (len > 1) {
            const nextIdx = (activeSlotRef.current + 1) % len;
            setActiveSlot(nextIdx);
            if (inspectedWeaponIdxRef.current !== null) setInspectedWeaponIdx(null);
            soundEngine.playClick();
          }
        }
        return;
      }
      setTouchKeyState(action, pressed);
    },
    [setTouchKeyState]
  );

  const toggleTouchControls = useCallback(() => {
    soundEngine.playClick();
    preEditTouchSnapshotRef.current = null;
    touchUserOverrodeRef.current = true;
    setTouchControlsEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(TOUCH_PREF_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage failures
      }
      if (!next) {
        clearAllTouchInputs();
        setEditingTouchLayout(false);
      }
      return next;
    });
  }, [clearAllTouchInputs]);

  const openTouchLayoutEditor = useCallback(() => {
    soundEngine.playClick();
    if (!editingTouchLayoutRef.current) {
      preEditTouchSnapshotRef.current = {
        enabled: touchControlsEnabledRef.current,
        userOverrode: touchUserOverrodeRef.current,
      };
    }
    touchUserOverrodeRef.current = true;
    setTouchControlsEnabled(true);
    setMenuOpen(false);
    setShowKeybinds(false);
    clearAllInputs();
    setEditingTouchLayout(true);
  }, [clearAllInputs]);

  const closeTouchLayoutEditor = useCallback(
    (saved: boolean) => {
      setEditingTouchLayout(false);
      const snapshot = preEditTouchSnapshotRef.current;
      preEditTouchSnapshotRef.current = null;
      if (!saved && snapshot) {
        touchUserOverrodeRef.current = snapshot.userOverrode;
        setTouchControlsEnabled(snapshot.enabled);
        if (!snapshot.enabled) {
          clearAllTouchInputs();
        }
      }
    },
    [clearAllTouchInputs]
  );
  const closeTouchLayoutEditorRef = useRef(closeTouchLayoutEditor);
  closeTouchLayoutEditorRef.current = closeTouchLayoutEditor;

  useEffect(() => {
    const updateViewport = () => {
      const narrowPort = window.innerWidth < window.innerHeight && window.innerWidth < 640;
      setIsNarrowPortrait(narrowPort);
      if (!touchUserOverrodeRef.current) {
        const autoTouch = detectTouchOrCompactViewport();
        setTouchControlsEnabled(autoTouch);
        if (!autoTouch) clearAllTouchInputs();
      }
    };
    const onPointerEvent = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        lastTouchPointerRef.current = performance.now();
        if (!touchUserOverrodeRef.current) {
          setTouchControlsEnabled(true);
        }
      }
    };
    updateViewport();
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);
    window.visualViewport?.addEventListener('resize', updateViewport);
    window.addEventListener('pointerdown', onPointerEvent, { passive: true });
    window.addEventListener('pointermove', onPointerEvent, { passive: true });
    return () => {
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
      window.visualViewport?.removeEventListener('resize', updateViewport);
      window.removeEventListener('pointerdown', onPointerEvent);
      window.removeEventListener('pointermove', onPointerEvent);
      clearAllTouchInputs();
    };
  }, [clearAllTouchInputs]);

  useEffect(() => {
    if (!menuOpen) {
      menuBackdropDownRef.current = false;
      return;
    }
    const handleOutside = (e: PointerEvent) => {
      if (e.button !== 0 || hasFreshExternalDialog()) return;
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || hasFreshExternalDialog()) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') {
        if (e.repeat || document.fullscreenElement) return;
        e.preventDefault();
        setMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('pointerdown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen, hasFreshExternalDialog]);

  useEffect(() => {
    if (!trainingPickerOpen) {
      trainingPickerBackdropDownRef.current = false;
    }
  }, [trainingPickerOpen]);

  const isBlockingModalOpen =
    !selectedClass ||
    hallOfGodsOpen ||
    showKeybinds ||
    showInstructor ||
    showAdminModal ||
    showCodex ||
    victoryCertificate !== null ||
    mapExpanded ||
    trainingPickerOpen ||
    (relicDraftChoices !== null && relicDraftChoices.length > 0) ||
    bossPostDraft !== null ||
    bossRushInfo.cleared ||
    endlessIntermission !== null ||
    endlessGameOver !== null ||
    popup !== null;

  const showTouchGamepad =
    (touchControlsEnabled && !isBlockingModalOpen && !menuOpen) || editingTouchLayout;

  useEffect(() => {
    if (isBlockingModalOpen || menuOpen || editingTouchLayout) {
      clearAllInputsRef.current();
    }
  }, [isBlockingModalOpen, menuOpen, editingTouchLayout]);

  useEffect(() => {
    if (!showTouchGamepad) {
      clearAllTouchInputs();
    }
  }, [showTouchGamepad, clearAllTouchInputs]);

  useEffect(() => {
    // Clear transient touch/gamepad-held keys cleanly on floor switches
    clearAllTouchInputs();
    clearAllGamepadInputs();
  }, [floorMap.floorCode, clearAllTouchInputs, clearAllGamepadInputs]);

  useEffect(() => {
    // Prevent stale combat buttons across room transitions while preserving held joystick movement
    const sim = simRef.current;
    for (const act of ['attack', 'jump', 'dash', 'interact', 'heal', 'spell'] as const) {
      if (touchActionHeldRef.current[act]) {
        const code = getPrimaryActionCode(act);
        if (code) {
          touchHeldCodesRef.current.delete(code);
          if (!kbHeldCodesRef.current.has(code) && !isCodeHeldByGamepad(code)) {
            sim.keys.delete(code);
          }
        }
        touchActionHeldRef.current[act] = false;
      }
    }
    sim.justPressed.clear();
  }, [roomId, getPrimaryActionCode, isCodeHeldByGamepad]);

  const handleKeybindsChange = (next: KeybindMap) => {
    keybindsRef.current = next;
    setKeybinds(next);
    saveKeybinds(next);
  };

  const showBannerMsg = (title: string, sub: string) => {
    setBanner({ title: stripUiEmojis(title), sub: stripUiEmojis(sub) });
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => setBanner(null), 2300);
  };

  const showLootBanner = (title: string, desc: string, weapon?: FurryWeaponDef) => {
    setLootToast({ title: stripUiEmojis(title), desc: stripUiEmojis(desc), weapon });
    if (lootTimerRef.current) window.clearTimeout(lootTimerRef.current);
    lootTimerRef.current = window.setTimeout(() => setLootToast(null), 3800);
  };

  const updateMouseCoords = (clientX: number, clientY: number) => {
    if (performance.now() - lastTouchPointerRef.current < 700) return;
    let rectBox = canvasRectRef.current;
    if (rectBox.width <= 0 || rectBox.height <= 0) {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const measured = canvas.getBoundingClientRect();
      if (measured.width <= 0 || measured.height <= 0) return;
      rectBox = {
        left: measured.left,
        top: measured.top,
        width: measured.width,
        height: measured.height,
      };
      canvasRectRef.current = rectBox;
    }
    const mx = ((clientX - rectBox.left) / rectBox.width) * VIEW_W;
    const my = ((clientY - rectBox.top) / rectBox.height) * VIEW_H;
    simRef.current.mouseScreenX = Math.max(0, Math.min(VIEW_W, mx));
    simRef.current.mouseScreenY = Math.max(0, Math.min(VIEW_H, my));
    simRef.current.mouseActive = true;
    lastRealMouseMoveRef.current = performance.now();
  };

  const spawnParticles = (
    x: number,
    y: number,
    color: string,
    count: number,
    speed = 2.6,
    gravity = 0.04,
    shape: ParticleShape = 'spark',
    color2?: string
  ) => {
    const arr = simRef.current.particles;
    const roomLeft = Math.max(0, 240 - arr.length);
    const actual = Math.min(count, roomLeft);
    for (let i = 0; i < actual; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.6 + Math.random() * speed;
      arr.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 0.8,
        size: 2 + Math.floor(Math.random() * 3),
        color,
        color2,
        life: 240 + Math.random() * 340,
        maxLife: 580,
        gravity,
        shape,
        spin: Math.random() * Math.PI * 2,
      });
    }
  };

  // Crisp 4-pixel horizontal ground-skimming landing dust burst (left & right puffs, zero shadowBlur!)
  const spawnLandingDustBurst = (x: number, y: number, heavy: boolean) => {
    const arr = simRef.current.particles;
    const perSide = heavy ? 4 : 2;
    const roomLeft = Math.max(0, 240 - arr.length);
    const total = Math.min(perSide * 2, roomLeft);
    for (let i = 0; i < total; i++) {
      const dir = i % 2 === 0 ? -1 : 1;
      const rank = Math.floor(i / 2);
      const speed = (heavy ? 1.8 : 1.3) + rank * 0.65 + Math.random() * 0.4;
      arr.push({
        x: Math.round(x + dir * (4 + rank * 3)),
        y: Math.round(y - 2 - (rank % 2)),
        vx: dir * speed,
        vy: -(0.35 + Math.random() * 0.55),
        size: 4,
        color: rank === 0 ? '#f1f5f9' : '#cbd5e1',
        color2: '#94a3b8',
        life: 170 + rank * 40 + Math.random() * 60,
        maxLife: 290,
        gravity: 0.025,
        shape: 'square',
        spin: 0,
      });
    }
  };

  const spawnWeaponBurst = (
    x: number,
    y: number,
    weapon: FurryWeaponDef,
    countOverride?: number,
    speed = 2.8,
    gravity = 0.03
  ) => {
    const prof = getWeaponVfxProfile(weapon.id);
    const total = countOverride ?? prof.castParticleCount;
    const arr = simRef.current.particles;
    const roomLeft = Math.max(0, 240 - arr.length);
    const actual = Math.min(total, roomLeft);
    for (let i = 0; i < actual; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.7 + Math.random() * speed;
      const useSec = Boolean(prof.secondaryShape && i % 2 === 1);
      const col = weapon.rainbow
        ? RAINBOW_COLORS[Math.floor(Math.random() * RAINBOW_COLORS.length)]
        : useSec
        ? prof.particleColor2 || weapon.colorCore
        : i % 3 === 0
        ? weapon.colorCore
        : weapon.colorOuter;
      arr.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 8,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 0.7,
        size: 3 + Math.floor(Math.random() * 3),
        color: col,
        color2: weapon.colorCore,
        life: 280 + Math.random() * 340,
        maxLife: 620,
        gravity,
        shape: useSec && prof.secondaryShape ? prof.secondaryShape : prof.particleShape,
        spin: Math.random() * Math.PI * 2,
      });
    }
  };

  const spawnCastSigil = (
    x: number,
    y: number,
    angle: number,
    weapon: FurryWeaponDef,
    scale = 1
  ) => {
    const prof = getWeaponVfxProfile(weapon.id);
    if (!prof.castSigil || prof.castSigil === 'none') return;
    const list = simRef.current.castSigils;
    if (list.length >= 22) list.shift();
    list.push({
      x,
      y,
      angle,
      kind: prof.castSigil,
      colorOuter: weapon.colorOuter,
      colorCore: weapon.colorCore,
      rainbow: weapon.rainbow,
      scale,
      rarity: weapon.rarity,
      life: 230,
      maxLife: 230,
    });
  };

  const spawnPixelfx = (
    kind: PixelfxKind,
    x: number,
    y: number,
    angle: number,
    colorOuter: string,
    colorCore: string,
    scale = 1,
    lifeMs = 300
  ) => {
    const list = simRef.current.pixelfxEffects;
    if (list.length >= 22) list.shift();
    list.push({
      kind,
      x,
      y,
      angle,
      colorOuter,
      colorCore,
      scale,
      life: lifeMs,
      maxLife: lifeMs,
      seed: Math.random() * 10000,
    });
  };

  const stampProjectileVfx = (
    proj: ProjectileEntity,
    weapon: FurryWeaponDef,
    idx: number,
    total: number
  ) => {
    const prof = getWeaponVfxProfile(weapon.id);
    proj.weaponId = weapon.id;
    proj.trajectory = prof.trajectory;
    proj.waveAmp = prof.waveAmp ?? 2.4;
    proj.waveFreq = prof.waveFreq ?? 0.018;
    proj.trajPhase =
      prof.trajectory === 'helixTwin'
        ? (idx / Math.max(1, total)) * Math.PI * 2 + (idx % 2 === 0 ? 0 : Math.PI)
        : idx * 1.1;
    proj.trajAgeMs = 0;
    proj.baseVx = proj.vx;
    proj.baseVy = proj.vy;
    proj.trailStyle = prof.trailStyle ?? (weapon.rainbow ? 'rainbow' : 'normal');
    proj.trailShape = prof.particleShape;
    proj.trailColor2 = prof.particleColor2 ?? weapon.colorCore;
    proj.trailSparkCdMs = 35 + Math.random() * 35;
    proj.hitShape = prof.particleShape;
    proj.hitShape2 = prof.secondaryShape;
    proj.hitColor2 = prof.particleColor2 ?? weapon.colorCore;
    if (prof.trajectory === 'lobArc' && proj.gravity === 0) {
      proj.gravity = 0.085;
      proj.vy -= 1.3;
      proj.baseVy = proj.vy;
    }
  };

  const spawnRainbowConfetti = (x: number, y: number, count: number, speed = 3.2) => {
    const arr = simRef.current.particles;
    const roomLeft = Math.max(0, 240 - arr.length);
    const actual = Math.min(count, roomLeft);
    for (let i = 0; i < actual; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.8 + Math.random() * speed;
      arr.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 1.1,
        size: 2 + Math.floor(Math.random() * 3),
        color: RAINBOW_COLORS[Math.floor(Math.random() * RAINBOW_COLORS.length)],
        life: 260 + Math.random() * 320,
        maxLife: 580,
        gravity: 0.05,
        shape: 'confetti',
        spin: Math.random() * Math.PI * 2,
      });
    }
  };

  const spawnRing = (x: number, y: number, maxRadius: number, color: string, maxLife = 260) => {
    if (simRef.current.shockRings.length >= 24) simRef.current.shockRings.shift();
    simRef.current.shockRings.push({ x, y, radius: 4, maxRadius, color, life: maxLife, maxLife });
  };

  const spawnImpactFlashRing = (
    x: number,
    y: number,
    maxR: number,
    color: string,
    coreColor: string,
    kind: 'parry' | 'pogo' | 'secret' | 'crit',
    maxLife = 195
  ) => {
    const arr = simRef.current.impactFlashRings;
    if (arr.length >= 16) arr.shift();
    arr.push({ x, y, r: 5, maxR, color, coreColor, kind, life: maxLife, maxLife });
  };

  const spawnDirectionalChips = (
    x: number,
    y: number,
    dirX: -1 | 1,
    color: string,
    color2: string,
    count: number,
    speed = 2.8
  ) => {
    const arr = simRef.current.particles;
    const roomLeft = Math.max(0, 240 - arr.length);
    const actual = Math.min(count, roomLeft);
    const baseAngle = dirX > 0 ? -0.38 : Math.PI + 0.38;
    for (let i = 0; i < actual; i++) {
      const spread = (Math.random() - 0.5) * 0.96;
      const a = baseAngle + spread;
      const sp = 1.1 + Math.random() * speed;
      arr.push({
        x: x + dirX * (2 + Math.random() * 4),
        y: y + (Math.random() - 0.5) * 8,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 0.65 - Math.random() * 0.85,
        size: i % 3 === 0 ? 3 : 2,
        color: i % 2 === 0 ? color : color2,
        color2: i % 2 === 0 ? color2 : color,
        life: 200 + Math.random() * 190,
        maxLife: 390,
        gravity: 0.13,
        shape: i % 2 === 0 ? 'square' : 'shard',
        spin: Math.random() * Math.PI * 2,
      });
    }
  };

  const triggerPlayerSquash = (sx: number, sy: number, durMs = 165) => {
    const sim = simRef.current;
    sim.scaleStartX = sx;
    sim.scaleStartY = sy;
    sim.playerScaleX = sx;
    sim.playerScaleY = sy;
    sim.scaleDurMs = Math.max(60, durMs);
    sim.scaleTimerMs = sim.scaleDurMs;
  };

  const spawnText = (x: number, y: number, rawText: string, color: string, big = false) => {
    const hasSparkPrefix = rawText.trimStart().startsWith('✦ ');
    const cleanedText = stripUiEmojis(rawText);
    const text = cleanedText ? (hasSparkPrefix ? `✦ ${cleanedText}` : cleanedText) : '';
    if (!text) return;
    const sim = simRef.current;
    const list = sim.floatingTexts;

    // 1) Coalesce rapid numeric damage pops within 40px & 230ms so fast weapons don't spam the screen!
    const dmgMatch = /^(?:(CRIT!\s*|★))?-(\d+(?:\.\d+)?)!?$/.exec(text.trim());
    if (dmgMatch) {
      const isCritDmg = Boolean(dmgMatch[1]);
      const val = parseFloat(dmgMatch[2]);
      if (Number.isFinite(val)) {
        for (let i = list.length - 1; i >= 0; i--) {
          const ft = list[i];
          if (ft.dmgSum === undefined) continue;
          const age = ft.maxLife - ft.life;
          if (age <= 230 && Math.hypot(ft.x - x, ft.y - y) <= 42) {
            const nextSum = Math.round((ft.dmgSum + val) * 10) / 10;
            const mergedCrit = Boolean(ft.isCritDmg || isCritDmg);
            const label = Number.isInteger(nextSum) ? String(nextSum) : nextSum.toFixed(1);
            ft.dmgSum = nextSum;
            ft.isCritDmg = mergedCrit;
            ft.text = mergedCrit ? `CRIT! -${label}` : `-${label}`;
            if (mergedCrit) {
              ft.color = '#facc15';
              ft.big = true;
            }
            ft.maxLife = ft.big ? 620 : 480;
            ft.life = ft.maxLife;
            ft.vy = Math.min(ft.vy, -1.15);
            return;
          }
        }
      }
    } else {
      // 2) Deduplicate identical status/callout texts within 420ms & 70px
      for (let i = list.length - 1; i >= 0; i--) {
        const ft = list[i];
        if (ft.text === text && ft.maxLife - ft.life < 420 && Math.hypot(ft.x - x, ft.y - y) < 70) {
          ft.life = ft.maxLife;
          return;
        }
      }
    }

    // 3) Keep player's character clear — never cover player body/face with floating text!
    let sy = y;
    if (Math.hypot(x - sim.px, sy - (sim.py - 18)) < 34) {
      sy = Math.min(sy, sim.py - 48);
    }

    // 4) Strict clean screen cap (max 12 texts instead of 42!)
    if (list.length >= 12) {
      const dropIdx = list.findIndex((f) => !f.big);
      list.splice(dropIdx >= 0 ? dropIdx : 0, 1);
    }

    const isDmg = Boolean(dmgMatch);
    const maxLife = isDmg ? (big ? 620 : 480) : big ? 720 : 580;
    list.push({
      x,
      y: sy,
      vx: (Math.random() - 0.5) * (isDmg ? 0.75 : 0.45),
      vy: big ? -1.45 : -1.15,
      text: dmgMatch ? (dmgMatch[1] ? `CRIT! -${dmgMatch[2]}` : `-${dmgMatch[2]}`) : text,
      color,
      life: maxLife,
      maxLife,
      big,
      dmgSum: dmgMatch ? parseFloat(dmgMatch[2]) : undefined,
      isCritDmg: dmgMatch ? Boolean(dmgMatch[1]) : undefined,
    });
  };

  const triggerRelicSynergyFeedback = (
    prevOwned: readonly DungeonRelicId[],
    nextOwned: readonly DungeonRelicId[]
  ) => {
    const noRelics = getBindingRules().noRelics;
    const effectivePrev = noRelics ? [] : prevOwned;
    const effectiveNext = noRelics ? [] : nextOwned;
    activeSynergyProfilesRef.current = getActiveSynergyVisualProfiles(effectiveNext);

    const triggered = detectTriggeredSynergyProfiles(effectivePrev, effectiveNext);
    if (triggered.length === 0) return;

    const top = triggered[0];
    const sim = simRef.current;
    const resonanceName = top.calloutLabel.replace(/\s+\d+件$/, '');
    const headline =
      top.tier === 4
        ? `[流派共鸣] ${resonanceName}升阶!`
        : `[流派共鸣] ${resonanceName}激活!`;
    const synMeta = RELIC_SYNERGY_META[top.synergyId as RelicSynergyId];
    const tierDesc = synMeta
      ? top.tier === 4
        ? synMeta.tier4Desc
        : synMeta.tier2Desc
      : '';

    playRelicSynergyProcSfx(top.element);
    spawnRing(sim.px, sim.py - 18, top.tier === 4 ? 58 : 42, top.primaryHex, 280);
    spawnText(
      sim.px,
      sim.py - 72,
      `[流派共鸣] ${top.calloutLabel}激活!`,
      top.primaryHex,
      true
    );
    sim.synergyBanner = {
      title: headline,
      subtitle: tierDesc
        ? `${top.calloutLabel} · ${tierDesc}`
        : `${top.calloutLabel} · ${top.name}`,
      calloutLabel: top.calloutLabel,
      accentHex: top.primaryHex,
      secondaryHex: top.secondaryHex,
      tier: top.tier,
      elapsedMs: 0,
      durationMs: 2450,
    };
  };

  const grantClassWeapon = (
    tier: 'starter' | 'normal' | 'elite' | 'legendary',
    sourceTitle: string,
    fxX: number,
    fxY: number,
    explicitRarity?: ChestRarity
  ) => {
    const sim = simRef.current;
    if (getBindingRules().lockStarterWeapon) {
      sim.gold += 25;
      spawnText(fxX, fxY - 36, '锈刃之锁：武器已封印 (+25G)', '#f59e0b');
      return null;
    }
    const clsId = classRef.current;
    const owned = inventoryRef.current;
    const depth = floorMapRef.current.floorDepth;
    const rolled = explicitRarity
      ? rollWeaponByChestRarity(clsId, owned, explicitRarity)
      : rollClassChestWeapon(clsId, owned, tier, depth);

    if (rolled) {
      equipOrDropWeapon(rolled, sourceTitle, fxX, fxY);
      return rolled;
    } else {
      const bRules = getBindingRules();
      const hpCap = bRules.maxHpCap ?? DEFAULT_MAX_HP_CAP;
      sim.maxHp =
        bRules.maxHpCap !== null
          ? Math.min(hpCap, sim.maxHp + 1)
          : Math.max(sim.maxHp, Math.min(hpCap, sim.maxHp + 1));
      if (!bRules.noHeal) {
        sim.hp = sim.maxHp;
      }
      sim.soul = Math.min(bRules.maxSoulCap, 100);
      spawnText(
        fxX,
        fxY - 36,
        bRules.noHeal || bRules.maxHpCap !== null ? '满藏祝福：灵魂充能!' : '满藏祝福：+1最大生命 & 满魂!',
        '#f472b6'
      );
      const classWeaponCount = getClassWeaponCount(clsId);
      showLootBanner(
        `${sourceTitle} 获得本职业全图鉴祝福！`,
        bRules.noHeal || bRules.maxHpCap !== null
          ? `本职业 ${classWeaponCount} 把武器已集齐！（神居束缚生效，仅补充允许上限内的生命/灵魂）`
          : `本职业 ${classWeaponCount} 把武器已集齐！额外 +1 最大生命值并回满状态。`
      );
      return null;
    }
  };

  const syncUnopenedChestRooms = () => {
    const sim = simRef.current;
    const ids = new Set<string>();
    for (const [rid, st] of Object.entries(sim.clearChestsByRoom)) {
      if (!st.opened || (st.secondChest && !st.secondOpened)) ids.add(rid);
    }
    for (const [rid, st] of Object.entries(sim.pedestalOffersByRoom)) {
      if (!st.claimed) ids.add(rid);
    }
    setRoomsWithUnopenedChest([...ids]);
  };

  const equipOrDropWeapon = (
    rolled: FurryWeaponDef,
    sourceTitle: string,
    fxX: number,
    fxY: number
  ) => {
    const sim = simRef.current;
    const isBossRush = bossRushRef.current.active;
    const suppressFloorDrop = isBossRush || endlessTowerRef.current.active;
    if (getBindingRules().lockStarterWeapon) {
      if (isBossRush) {
        const credit = tryAddTownHoneyCoins(15, { skipArcadeMultiplier: true });
        if (credit.ok) {
          setBossRushInfo((prev) => ({
            ...prev,
            totalHoneyEarned: prev.totalHoneyEarned + credit.appliedDelta,
          }));
          spawnText(fxX, fxY - 36, `锈刃之锁：仅限初始武器 (+${credit.appliedDelta} 蜜罐币)`, '#f59e0b');
        } else {
          spawnText(fxX, fxY - 36, '存档写入失败：蜜罐币未能入账', '#f87171', true);
          showLootBanner('存档写入失败', '浏览器存储受限，本次 +15 蜜罐币未能入账，请清理空间后重试。');
        }
      } else {
        sim.gold += 35;
        setHud((prev) => ({ ...prev, gold: sim.gold }));
        spawnText(fxX, fxY - 36, '锈刃之锁：仅限初始武器 (+35G)', '#f59e0b');
        persistRunFnRef.current(false);
      }
      return;
    }
    let owned = inventoryRef.current;
    const trialSet = new Set(trialWeaponIdsRef.current);
    const existingIdx = owned.indexOf(rolled.id);
    if (existingIdx !== -1 && !trialSet.has(rolled.id)) {
      const nextLv = (upgradesRef.current[rolled.id] ?? 0) + 1;
      const nextUp = { ...upgradesRef.current, [rolled.id]: nextLv };
      setWeaponUpgrades(nextUp);
      upgradesRef.current = nextUp;
      const forgedBaseDmg = Math.round(rolled.damage * (1 + nextLv * 0.2) * 10) / 10;
      for (const m of sim.minions) {
        if (m.weaponId === rolled.id) {
          m.damage =
            m.kind === 'stardustDragon'
              ? Math.round((forgedBaseDmg + Math.max(0, m.slotCost - 1) * 0.9) * 10) / 10
              : forgedBaseDmg;
        }
      }
      setActiveSlot(existingIdx);
      activeSlotRef.current = existingIdx;
      const rMeta = RARITY_META[rolled.rarity];
      spawnText(fxX, fxY - 36, `${rolled.name} +${nextLv} 强化!`, rMeta.hex);
      showLootBanner(
        `${sourceTitle} 重复融合【${rMeta.label}】${rolled.name} +${nextLv}`,
        `已拥有该武器，自动锻造升级至 +${nextLv}（伤害永久 +20%）并切换至槽位 [${existingIdx + 1}]！`,
        rolled
      );
      persistRunFnRef.current(false);
      return;
    }
    if (existingIdx !== -1 && trialSet.has(rolled.id)) {
      // Promote temporary Path of Pain trial relic out of trial list before permanent equip/swap
      const nextTrial = trialWeaponIdsRef.current.filter((id) => id !== rolled.id);
      trialWeaponIdsRef.current = nextTrial;
      setTrialWeaponIds(nextTrial);
      trialSet.delete(rolled.id);
      owned = owned.filter((_, idx) => idx !== existingIdx);
    }
    const permCount = owned.filter((id) => !trialSet.has(id)).length;
    let nextInv: FurryWeaponId[];
    let newSlot: number;
    let replacedOldDef: FurryWeaponDef | null = null;
    if (permCount < 6) {
      const firstTrialIdx = owned.findIndex((id) => trialSet.has(id));
      if (firstTrialIdx !== -1) {
        nextInv = [
          ...owned.slice(0, firstTrialIdx),
          rolled.id,
          ...owned.slice(firstTrialIdx),
        ];
        newSlot = firstTrialIdx;
      } else {
        nextInv = [...owned, rolled.id];
        newSlot = nextInv.length - 1;
      }
    } else {
      let heldIdx = Math.max(0, Math.min(owned.length - 1, activeSlotRef.current));
      if (trialSet.has(owned[heldIdx])) {
        // Never swap out or drop a temporary trial relic; fall back to nearest permanent slot
        let fallbackIdx = -1;
        for (let i = heldIdx - 1; i >= 0; i--) {
          if (!trialSet.has(owned[i])) {
            fallbackIdx = i;
            break;
          }
        }
        if (fallbackIdx === -1) {
          fallbackIdx = owned.findIndex((id) => !trialSet.has(id));
        }
        heldIdx = fallbackIdx !== -1 ? fallbackIdx : 0;
      }
      const oldWeaponId = owned[heldIdx];
      replacedOldDef = getFurryWeaponDef(oldWeaponId);
      const oldForgeLv = upgradesRef.current[oldWeaponId] ?? 0;

      if (!suppressFloorDrop) {
        const list = sim.droppedWeaponsByRoom[sim.roomId] ?? [];
        list.push({
          id: `drop_${nextEntityUid++}`,
          weaponId: oldWeaponId,
          forgeLv: oldForgeLv,
          x: sim.px,
          y: sim.py - 16,
          vx: -sim.facing * (1.4 + Math.random() * 0.8),
          vy: -4.2,
        });
        sim.droppedWeaponsByRoom[sim.roomId] = list;
      }

      nextInv = owned.map((wid, idx) => (idx === heldIdx ? rolled.id : wid));
      newSlot = heldIdx;
    }
    setInventory(nextInv);
    inventoryRef.current = nextInv;
    setActiveSlot(newSlot);
    activeSlotRef.current = newSlot;

    const rMeta = RARITY_META[rolled.rarity];
    spawnText(fxX, fxY - 36, `[${rMeta.label}] ${rolled.name}`, rMeta.hex);
    showLootBanner(
      `${sourceTitle} 获得【${rMeta.label}】${rolled.name}`,
      replacedOldDef
        ? suppressFloorDrop
          ? `已替换槽位 [${newSlot + 1}] 的「${replacedOldDef.name}」`
          : `武器栏已满（6/6），已替换手持的「${replacedOldDef.name}」并掉落在地，按交互键可随时拾起换回！`
        : rolled.desc,
      rolled
    );
    persistRunFnRef.current(false);
  };

  const handleInstructorUpgrade = (key: TalentKey, _cost: number, isFreeReward = false) => {
    const sim = simRef.current;
    const curLv = talentsRef.current[key];
    if (curLv >= getTalentMaxLevel(key)) return;
    const bRules = getBindingRules();
    const vitalitySealed = bRules.isRadiant || (bRules.maxHpCap !== null && bRules.noHeal);
    if (key === 'vitality' && vitalitySealed) return;
    if (
      !isFreeReward &&
      key === 'vitality' &&
      bRules.maxHpCap !== null &&
      !bRules.noHeal &&
      sim.maxHp >= bRules.maxHpCap &&
      sim.hp >= sim.maxHp
    ) {
      spawnText(sim.px, sim.py - 44, '脆壳之锁：已满血无需回复', '#fb7185', true);
      return;
    }
    if (!isFreeReward) {
      const actualCost = getTalentCost(key, curLv);
      if (sim.gold < actualCost) return;
      sim.gold -= actualCost;
    }
    const next: RunTalents = { ...talentsRef.current, [key]: curLv + 1 };
    setTalents(next);
    talentsRef.current = next;

    if (key === 'summonMastery') {
      const cls = classRef.current;
      const prevLv = Math.min(SUMMON_SLOT_STEPS.length - 1, Math.max(0, next.summonMastery - 1));
      const lv = Math.min(SUMMON_SLOT_STEPS.length - 1, next.summonMastery);
      if (cls === 'summoner') {
        const slotDelta = Math.max(0, SUMMON_SLOT_STEPS[lv] - SUMMON_SLOT_STEPS[prevLv]);
        sim.maxSummonSlots = Math.min(MAX_SUMMON_SLOTS, sim.maxSummonSlots + slotDelta);
        sim.minionTrackRange = Math.max(sim.minionTrackRange + 100, 210 + lv * 100);
        spawnText(
          sim.px,
          sim.py - 44,
          `灵契扩容 Lv.${lv}！上限 ${sim.maxSummonSlots} · 索敌 ${sim.minionTrackRange}px`,
          '#34d399',
          true
        );
      } else if (cls === 'ranger') {
        spawnText(
          sim.px,
          sim.py - 44,
          `疾风连射 Lv.${lv}！攻速 +${lv * 18}% · 弹速 +${lv * 12}%`,
          '#38bdf8',
          true
        );
      } else if (cls === 'warrior') {
        const bRules = getBindingRules();
        const prevMaxHp = sim.maxHp;
        const hpCap = bRules.maxHpCap ?? DEFAULT_MAX_HP_CAP;
        sim.maxHp =
          bRules.maxHpCap !== null
            ? Math.min(hpCap, sim.maxHp + 1)
            : Math.max(sim.maxHp, Math.min(hpCap, sim.maxHp + 1));
        if (!bRules.noHeal && sim.maxHp > prevMaxHp) {
          sim.hp = Math.min(sim.maxHp, sim.hp + 1);
        }
        spawnText(
          sim.px,
          sim.py - 44,
          `狂刃横扫 Lv.${lv}！斩击范围 +${lv * 18}% · 剑伤 +${lv * 12}%${bRules.maxHpCap !== null ? '（血限已封）' : ' · +1最大生命'}`,
          '#fb923c',
          true
        );
      } else if (cls === 'student') {
        const slotDelta = lv > prevLv ? 2 : 0;
        sim.maxSummonSlots = Math.min(MAX_SUMMON_SLOTS, sim.maxSummonSlots + slotDelta);
        sim.minionTrackRange = Math.max(sim.minionTrackRange + 60, 210 + lv * 60);
        spawnText(
          sim.px,
          sim.py - 44,
          `全科状元 Lv.${lv}！攻速 +${lv * 12}% · 召唤栏 ${sim.maxSummonSlots} · 斩距 +${lv * 12}%`,
          '#fbbf24',
          true
        );
      } else {
        spawnText(
          sim.px,
          sim.py - 44,
          `奥术洪流 Lv.${lv}！施法攻速 +${lv * 15}% · 吸魂 +${lv * 35}%`,
          '#c084fc',
          true
        );
      }
    } else if (key === 'weaponPower') {
      spawnText(sim.px, sim.py - 44, `战技精进！全伤害 +${next.weaponPower * 15}%`, '#fb923c', true);
    } else if (key === 'critFocus') {
      sim.critChance = Math.min(0.75, sim.critChance + 0.1);
      spawnText(sim.px, sim.py - 44, `致命直觉！暴击率 +10% & 暴伤提升`, '#facc15', true);
    } else if (key === 'vitality') {
      const bRules = getBindingRules();
      const prevMaxHp = sim.maxHp;
      const hpCap = bRules.maxHpCap ?? DEFAULT_MAX_HP_CAP;
      sim.maxHp =
        bRules.maxHpCap !== null
          ? Math.min(hpCap, sim.maxHp + 1)
          : Math.max(sim.maxHp, Math.min(hpCap, sim.maxHp + 1));
      if (!bRules.noHeal) {
        sim.hp = Math.min(sim.maxHp, sim.hp + 2);
      }
      spawnText(
        sim.px,
        sim.py - 44,
        bRules.noHeal && bRules.maxHpCap !== null
          ? '束缚生效：体魄加血/回血已被封印'
          : bRules.noHeal
            ? '铁壁体魄！最大生命 +1（断泉之锁禁回血）'
            : bRules.maxHpCap !== null && sim.maxHp <= prevMaxHp
              ? '脆壳之锁：血限已锁定，仅回复 2 生命'
              : '铁壁体魄！+1最大生命 & 回复2心',
        '#fb7185',
        true
      );
    } else if (key === 'agility') {
      spawnText(sim.px, sim.py - 44, `迅捷步法！冲刺冷却降低 & 移速提升`, '#38bdf8', true);
    }
    spawnRing(sim.px, sim.py - 18, 44, '#facc15', 300);
    setHud((prev) => ({
      ...prev,
      gold: sim.gold,
      hp: sim.hp,
      maxHp: sim.maxHp,
      maxSummonSlots: sim.maxSummonSlots,
      critPct: Math.round(sim.critChance * 100),
    }));
    persistRunFnRef.current(false);
  };

  const findSafeRoomPoint = (def: RoguelikeRoomDef, preferX: number, preferY: number) => {
    // Clamp strictly inside room bounds and resolve any overlap with solid platforms
    const px0 = Math.max(28, Math.min(def.width - 28, Number.isFinite(preferX) ? preferX : def.width * 0.5));
    let py0 = Math.max(54, Math.min(def.height - 46, Number.isFinite(preferY) ? preferY : def.height - 48));
    for (let iter = 0; iter < 4; iter++) {
      let pushed = false;
      for (const plat of def.platforms) {
        if (plat.oneWay) continue;
        if (
          px0 + 9 > plat.x &&
          px0 - 9 < plat.x + plat.w &&
          py0 > plat.y &&
          py0 - 34 < plat.y + plat.h
        ) {
          py0 = Math.max(54, plat.y);
          pushed = true;
        }
      }
      if (!pushed) break;
    }
    return { x: px0, y: py0 };
  };

  const spawnRoomClearChest = (room: RoguelikeRoomDef, hintX: number) => {
    const sim = simRef.current;
    if (sim.clearChestsByRoom[room.id]) return;
    // Pick a safe solid platform near hintX or room center (never on bounce pads, spikes, traps, or sawblades!)
    const targetX = Math.max(120, Math.min(room.width - 120, hintX));
    const candidates = room.platforms.filter(
      (p) => !p.bounce && p.w >= 76 && p.y >= 160 && p.y <= room.height - 20
    );
    const roomTraps = room.traps ?? [];
    const roomSaws = room.sawblades ?? [];
    let chosenPlat: DungeonPlatform | undefined;
    let bestDist = Infinity;
    for (const p of candidates) {
      const cx = Math.max(p.x + 36, Math.min(p.x + p.w - 36, targetX));
      const cy = p.y;
      const hasSpike = room.spikes.some(
        (sp) => cx + 22 > sp.x && cx - 22 < sp.x + sp.w && Math.abs(cy - (sp.y + sp.h)) < 18
      );
      if (hasSpike) continue;
      // Never spawn clear chest where an upper platform would clip into it!
      const blockedAbove = room.platforms.some(
        (q) => q !== p && cx + 30 > q.x && cx - 30 < q.x + q.w && cy - 62 < q.y + q.h && cy - 2 > q.y
      );
      if (blockedAbove) continue;
      // Never spawn clear chest inside active BiomeTrap envelopes or sawblade rails!
      const safeFromTraps =
        filterTrapsSafe(roomTraps, [{ x: cx - 52, y: cy - 64, w: 104, h: 80 }]).length === roomTraps.length;
      if (!safeFromTraps) continue;
      const hasSaw = roomSaws.some((saw) => {
        const ex = saw.endX ?? saw.x;
        const ey = saw.endY ?? saw.y;
        return (
          cx + 52 > Math.min(saw.x, ex) - saw.radius &&
          cx - 52 < Math.max(saw.x, ex) + saw.radius &&
          cy + 16 > Math.min(saw.y, ey) - saw.radius &&
          cy - 64 < Math.max(saw.y, ey) + saw.radius
        );
      });
      if (hasSaw) continue;
      const d = Math.abs(cx - targetX) + (p.oneWay ? 90 : 0);
      if (d < bestDist) {
        bestDist = d;
        chosenPlat = p;
      }
    }
    const fallbackSpawn = !chosenPlat ? getSafeRoomTeleportSpawn(room) : null;
    if (fallbackSpawn) {
      chosenPlat = room.platforms.find(
        (p) =>
          !p.bounce &&
          fallbackSpawn.x >= p.x + 12 &&
          fallbackSpawn.x <= p.x + p.w - 12 &&
          Math.abs(p.y - fallbackSpawn.y) <= 18
      );
    }
    const cx = fallbackSpawn
      ? Math.round(fallbackSpawn.x)
      : chosenPlat
        ? Math.round(Math.max(chosenPlat.x + 38, Math.min(chosenPlat.x + chosenPlat.w - 38, targetX)))
        : Math.round(room.width * 0.5);
    const cy = fallbackSpawn
      ? Math.round(fallbackSpawn.y)
      : chosenPlat
        ? Math.round(chosenPlat.y)
        : room.height - 48;
    const isElite = room.kind === 'elite';
    const depth = floorMapRef.current.floorDepth;
    if (isElite) {
      const wRarity = rollProgressChestRarity(depth, 'elite');
      const gRarity = rollProgressChestRarity(depth, 'elite');
      const platMinX = chosenPlat ? chosenPlat.x + 22 : 80;
      const platMaxX = chosenPlat ? chosenPlat.x + chosenPlat.w - 22 : room.width - 80;
      const halfSpan = Math.min(24, Math.max(16, Math.floor((platMaxX - platMinX) * 0.45)));
      const midX = Math.round(Math.max(platMinX + halfSpan, Math.min(platMaxX - halfSpan, cx)));
      const leftX = midX - halfSpan;
      const rightX = midX + halfSpan;
      const weaponChest: DungeonChest = {
        id: `clear_chest_w_${room.id}`,
        x: leftX,
        y: cy,
        tier: rarityToLegacyChestTier(wRarity),
        kind: 'weapon',
        rarity: wRarity,
        label: formatChestLabel('weapon', wRarity, '精英'),
      };
      const goldChest: DungeonChest = {
        id: `clear_chest_g_${room.id}`,
        x: rightX,
        y: cy,
        tier: rarityToLegacyChestTier(gRarity),
        kind: 'gold',
        rarity: gRarity,
        label: formatChestLabel('gold', gRarity, '精英'),
      };
      sim.clearChestsByRoom[room.id] = {
        chest: weaponChest,
        isElite: true,
        opened: false,
        secondChest: goldChest,
        secondOpened: false,
      };
      syncUnopenedChestRooms();
      soundEngine.playSecretUnlock();
      spawnRing(leftX, cy - 16, 56, '#c084fc', 380);
      spawnRing(rightX, cy - 16, 56, '#facc15', 380);
      spawnRainbowConfetti(midX, cy - 22, 30, 4.0);
      spawnText(midX, cy - 44, '精英双宝箱已降临!', '#fef08a', true);
      showLootBanner(
        '精英房肃清！武器箱 + 金币箱双双降临',
        '左侧为本职业武器箱（按稀有度阶梯概率出货），右侧为金币宝箱（稀有度越高金币越丰厚）！'
      );
    } else {
      const gRarity = rollProgressChestRarity(depth, 'combat');
      const goldChest: DungeonChest = {
        id: `clear_chest_${room.id}`,
        x: cx,
        y: cy,
        tier: rarityToLegacyChestTier(gRarity),
        kind: 'gold',
        rarity: gRarity,
        label: formatChestLabel('gold', gRarity, '肃清'),
      };
      sim.clearChestsByRoom[room.id] = { chest: goldChest, isElite: false, opened: false };
      syncUnopenedChestRooms();
      soundEngine.playSecretUnlock();
      spawnRing(cx, cy - 16, 58, '#facc15', 380);
      spawnRainbowConfetti(cx, cy - 20, 22, 3.6);
      spawnText(cx, cy - 42, '肃清金币箱已出现!', '#fef08a', true);
      showLootBanner(
        '区域肃清！金币宝箱已出现',
        '跟着屏幕边缘的宝箱箭头前往开启，稀有度越高开出的金币越丰厚！'
      );
    }

    // Elite & Boss clears trigger a 3-choice Roguelike Relic Synergy Draft + Town Honey Coins!
    if (isElite || room.kind === 'boss') {
      const bRules = getBindingRules();
      const rb = getRelicBonuses(bRules.noRelics ? [] : ownedRelicsRef.current);
      const baseHoney = (room.kind === 'boss' ? 42 : 20) + (rb.hasHoneyBonus ? 12 : 0);
      const honeyReward = Math.round(baseHoney * bRules.honeyMult);
      const runSaved = persistRunFnRef.current(false);
      if (!runSaved) {
        spawnText(sim.px, sim.py - 54, '存档写入失败：蜜罐币未能入账', '#f87171', true);
        showLootBanner('存档写入失败', '浏览器存储受限，本次全镇蜜罐币奖励未能写入钱包存档。');
      } else {
        const credit = tryAddTownHoneyCoins(honeyReward, { skipArcadeMultiplier: true });
        if (credit.ok) {
          spawnText(
            sim.px,
            sim.py - 54,
            `+${credit.appliedDelta} 全镇蜜罐币${bRules.count > 0 ? ` (×${bRules.honeyMult.toFixed(2)})` : ''}!`,
            '#fde047',
            true
          );
        } else {
          spawnText(sim.px, sim.py - 54, '存档写入失败：蜜罐币未能入账', '#f87171', true);
          showLootBanner('存档写入失败', '浏览器存储受限，本次全镇蜜罐币奖励未能写入钱包存档。');
        }
      }
      if (bRules.noRelics) {
        sim.gold += 30;
        spawnText(sim.px, sim.py - 36, '无符之锁：遗物已封印 (+30G)', '#c084fc');
      } else {
        const choices = rollRelicChoices(ownedRelicsRef.current, 3);
        if (choices.length > 0) {
          clearAllInputsRef.current();
          relicDraftRef.current = choices;
          setRelicDraftChoices(choices);
        }
      }
    }
  };

  const enterRoom = (
    nextId: string,
    spawnX: number,
    spawnY: number,
    entryVx = 0,
    entryVy = 0,
    mapOverride?: FloorMap,
    progOverride?: FloorProgress
  ) => {
    const map = mapOverride ?? floorMapRef.current;
    const def = map.rooms[nextId];
    if (!def) return;
    const prog = progOverride ?? floorProgressRef.current;
    const sim = simRef.current;

    // Persist remaining HP of any still-alive enemies in the room we're leaving (so damaged mobs stay damaged!)
    if (sim.roomId && sim.roomId !== nextId) {
      let prevRoomHasLivingBoss = false;
      for (const prevEn of sim.enemies) {
        if (prevEn.hp > 0) {
          sim.enemyRemainingHp[prevEn.id] = prevEn.hp;
          if (prevEn.kind === 'boss') prevRoomHasLivingBoss = true;
        }
      }
      if (
        !mapOverride &&
        prevRoomHasLivingBoss &&
        !sim.bossFightResumedDamaged &&
        sim.bossFightElapsedMs > 0
      ) {
        const prevBossElapsed = Object.prototype.hasOwnProperty.call(
          sim.bossFightElapsedByRoom,
          sim.roomId
        )
          ? sim.bossFightElapsedByRoom[sim.roomId]
          : 0;
        sim.bossFightElapsedByRoom[sim.roomId] = Math.max(
          prevBossElapsed,
          Math.round(sim.bossFightElapsedMs)
        );
      }
      const prevRoom = !mapOverride ? map.rooms[sim.roomId] : undefined;
      if (
        prevRoom &&
        sim.enemies.length > 0 &&
        sim.enemies.every((e) => e.hp <= 0) &&
        !sim.clearedCombatRooms.has(prevRoom.id)
      ) {
        sim.clearedCombatRooms.add(prevRoom.id);
        if (
          (prevRoom.kind === 'combat' || prevRoom.kind === 'elite') &&
          !sim.clearChestsByRoom[prevRoom.id] &&
          !endlessTowerRef.current.active &&
          !bossRushRef.current.active &&
          !hallOfGodsRef.current.active &&
          !trainingModeRef.current &&
          !isParkourModeRef.current
        ) {
          const lastDead = sim.enemies[sim.enemies.length - 1];
          const lastDeadX =
            lastDead && Number.isFinite(lastDead.x) ? lastDead.x : prevRoom.width * 0.5;
          spawnRoomClearChest(prevRoom, lastDeadX);
        }
      }
    }

    const safe = findSafeRoomPoint(def, spawnX, spawnY);
    if (inspectedWeaponIdxRef.current !== null) setInspectedWeaponIdx(null);
    sim.deathSequence = null;
    sim.roomId = nextId;
    sim.px = safe.x;
    sim.py = safe.y;
    sim.vx = Math.max(-5, Math.min(5, entryVx));
    sim.vy = Math.max(-6, Math.min(4, entryVy));
    sim.dashMs = 0;
    sim.perfectDodgeSlowMoMs = 0;
    sim.perfectDodgeCooldownMs = 0;
    sim.perfectDodgeCounterMs = 0;
    sim.perfectDodgeRings = [];
    sim.impactFlashRings = [];
    sim.bossKillSlowMoMs = 0;
    sim.bossShockwaves = [];
    sim.bossPhaseCutIn = null;
    sim.secretBanner = null;
    sim.synergyBanner = null;
    sim.lastFinisherCritAt = 0;
    sim.diveSlamActive = false;
    sim.chargeActive = false;
    sim.chargeMs = 0;
    sim.chargeMaxedNotified = false;
    sim.activeChannelLightning = null;
    sim.chainTipCrackling = null;
    sim.chainTickCdMs = 0;
    sim.dropThroughMs = 0;
    sim.exitLockMs = 240;
    sim.parkourSafeX = safe.x;
    sim.parkourSafeY = safe.y;
    sim.activeCheckpointId = null;

    sim.enemyProjectiles = [];
    sim.bossHazards = [];
    sim.projectiles = [];
    sim.meowCats = [];
    sim.fallingStars = [];
    sim.prismLasers = [];
    sim.zenithSwords = [];
    sim.chainLightnings = [];
    sim.blackHoles = [];
    sim.whipTags = [];
    sim.whipLashes = [];
    sim.muzzleFlashes = [];
    sim.slashEffects = [];
    sim.castSigils = [];
    sim.pixelfxEffects = [];
    phaseShockwaveRef.current = [];
    bossPhaseTrackRef.current = { bossId: '', phase: 1 };
    pixelFxRef.current.clear();
    sim.boomerangShields = [];
    sim.grapplingHook = null;
    sim.cameraFlashCones = [];
    sim.skateRunMs = 0;
    sim.skateTurboActive = false;
    sim.skateKickflipMs = 0;
    sim.soulOrbs = [];
    sim.goldCoins = [];
    sim.afterimages = [];
    sim.dashBombs = [];
    sim.dashGhostsLeft = 0;
    sim.shakeTrauma = 0;
    sim.shakeOffsetX = 0;
    sim.shakeOffsetY = 0;
    sim.benchSitting = false;
    sim.benchSitTimeMs = 0;
    sim.interactAnims = [];
    sim.summonTargetId = null;
    sim.summonTargetTimerMs = 0;
    sim.uppercutsUsedInAir = 0;
    sim.jumpCutEligible = false;
    sim.cameraPeekDir = 0;
    sim.cameraPeekHoldMs = 0;
    sim.cameraPeekOffsetY = 0;
    sim.activeChannelLightning = null;
    sim.chainTipCrackling = null;
    sim.chainTickCdMs = 0;

    for (const m of sim.minions) {
      m.x = spawnX - sim.facing * 20;
      m.y = spawnY - 26;
      m.vx = 0;
      m.vy = 0;
      m.state = 'idle';
      m.trail = [];
      if (m.segments) {
        m.segments = m.segments.map((_, idx) => ({
          x: m.x - idx * 10,
          y: m.y,
        }));
      }
    }

    sim.petX = spawnX - sim.facing * 24;
    sim.petY = spawnY - 26;
    if (sim.hiredMercenary) {
      sim.hiredMercenary.x = Math.max(28, Math.min(def.width - 28, safe.x - sim.facing * 32));
      sim.hiredMercenary.y = Math.min(def.height - 24, safe.y);
      sim.hiredMercenary.vx = 0;
      sim.hiredMercenary.vy = 0;
    }

    // Roll Soul Knight 2-Pick-1 Weapon Pedestal choices for reward rooms on first entry!
    if (def.weaponPedestals && def.weaponPedestals.length >= 2 && !sim.pedestalOffersByRoom[def.id]) {
      const clsId = classRef.current;
      const owned = inventoryRef.current;
      const tier = def.weaponPedestals[0].tier;
      const first = rollClassChestWeapon(clsId, owned, tier, map.floorDepth);
      const second = rollClassChestWeapon(
        clsId,
        first ? [...owned, first.id] : owned,
        tier,
        map.floorDepth
      );
      const offers: FurryWeaponId[] = [];
      if (first) offers.push(first.id);
      if (second) offers.push(second.id);
      if (offers.length > 0) {
        sim.pedestalOffersByRoom[def.id] = { weaponIds: offers, claimed: false };
        syncUnopenedChestRooms();
      }
    }

    snapCameraToPlayer(sim.cam, safe.x, safe.y - 18, def.width, def.height);
    sim.camRenderX = Math.round(sim.cam.x);
    sim.camRenderY = Math.round(sim.cam.y);

    // Generate rich Dead Cells / Hollow Knight environmental props, breakable props & cracked secret walls!
    sim.roomProps = generateRoomProps(def, map.seed);
    if (def.kind === 'start') {
      const benchX = def.bench?.x ?? 128;
      for (const prop of sim.roomProps) {
        if (prop.kind === 'signpost') {
          const minSafeSignX = Math.max(168, benchX + 44);
          if (prop.x < minSafeSignX) {
            prop.x = Math.min(def.width - 72, minSafeSignX);
          }
        }
      }
    }
    sim.destructibles = spawnRoomDestructibles(def, map.biome, map.seed, sim.brokenDestructibleIds);
    const allowSecretWall =
      !endlessTowerRef.current.active &&
      !bossRushRef.current.active &&
      !hallOfGodsRef.current.active &&
      !trainingModeRef.current &&
      !isParkourModeRef.current;
    if (!allowSecretWall) {
      sim.secretWallsByRoom[def.id] = null;
    } else if (!(def.id in sim.secretWallsByRoom)) {
      const floorY = def.height - 44;
      const spawnedSw = spawnSecretWallForRoom(
        def.id,
        def.kind,
        def.width,
        floorY,
        Boolean(def.connections.left),
        Boolean(def.connections.right)
      );
      if (spawnedSw && sim.claimedSecretWallRoomIds.has(def.id)) {
        spawnedSw.broken = true;
        spawnedSw.rewardClaimed = true;
      }
      sim.secretWallsByRoom[def.id] = spawnedSw;
    } else {
      const existingSw = sim.secretWallsByRoom[def.id];
      if (existingSw && sim.claimedSecretWallRoomIds.has(def.id)) {
        existingSw.broken = true;
        existingSw.rewardClaimed = true;
      }
    }
    sim.secretWall = sim.secretWallsByRoom[def.id] ?? null;
    sim.impactLines = [];
    sim.localFlashes = [];
    sim.impactBursts = [];
    sim.activeYoyos = [];

    // Spawn biome-specific diverse Furry enemies & the biome's rolled Stage Boss!
    // Already-killed individual enemies NEVER respawn on this floor, and surviving enemies keep their remaining HP!
    const bossAlreadyDead = prog.clearedBossRooms.includes(def.id);
    const combatAlreadyCleared = sim.clearedCombatRooms.has(def.id);
    let bossSpawnedDamaged = false;
    if (combatAlreadyCleared) {
      sim.enemies = [];
    } else {
      const spawned = spawnBiomeEnemies(
        def,
        map.floorDepth,
        bossAlreadyDead,
        map.seed,
        map.stageBoss,
        map.biome.backdropStyle
      );
      sim.enemies = spawned
        .filter((e) => !sim.killedEnemyIds.has(e.id))
        .map((e) => {
          const savedHp = sim.enemyRemainingHp[e.id];
          if (savedHp !== undefined && savedHp > 0 && savedHp < e.maxHp) {
            if (e.kind === 'boss') {
              bossSpawnedDamaged = true;
            }
            if (e.kind === 'boss' && e.bossRuntime) {
              const restoredPhase: 1 | 2 | 3 =
                savedHp / Math.max(1, e.maxHp) <= 0.25
                  ? 3
                  : savedHp / Math.max(1, e.maxHp) <= 0.55
                  ? 2
                  : 1;
              return {
                ...e,
                hp: savedHp,
                bossRuntime: {
                  ...e.bossRuntime,
                  phase: restoredPhase,
                  shieldUsedInP2: restoredPhase >= 2,
                  shieldUsedInP3: restoredPhase >= 3,
                },
              };
            }
            return { ...e, hp: savedHp };
          }
          return e;
        });
      if (
        (def.kind === 'combat' || def.kind === 'elite') &&
        spawned.length > 0 &&
        sim.enemies.length === 0 &&
        !sim.clearedCombatRooms.has(def.id) &&
        !endlessTowerRef.current.active &&
        !bossRushRef.current.active &&
        !hallOfGodsRef.current.active &&
        !trainingModeRef.current &&
        !isParkourModeRef.current
      ) {
        sim.clearedCombatRooms.add(def.id);
        if (!sim.clearChestsByRoom[def.id]) {
          spawnRoomClearChest(def, def.width * 0.5);
        }
      }
    }

    // Track single-boss encounter cumulative elapsed time for accurate Hall of Gods bestTimeMs
    const hasLivingBoss = sim.enemies.some((e) => e.kind === 'boss' && e.hp > 0);
    const savedBossElapsed =
      hasLivingBoss &&
      Object.prototype.hasOwnProperty.call(sim.bossFightElapsedByRoom, def.id)
        ? Math.max(0, sim.bossFightElapsedByRoom[def.id] ?? 0)
        : 0;
    sim.bossFightStartedAtMs = hasLivingBoss ? performance.now() : 0;
    sim.bossFightElapsedMs = savedBossElapsed;
    sim.bossFightResumedDamaged = hasLivingBoss && bossSpawnedDamaged && savedBossElapsed <= 0;

    // Smoothly crossfade biome-native BGM for this room's mood (explore / combat / treasure / special / boss)!
    syncRoomBgm(map, def, sim.enemies.length, 0.72);

    let nextProg = prog;
    const needVisit = !prog.visited.includes(nextId);
    const needCutscene = Boolean(def.introCutscene && !prog.cutscenesSeen.includes(def.id));

    if (needVisit || needCutscene) {
      if (
        needVisit &&
        !isParkourModeRef.current &&
        !trainingModeRef.current &&
        !bossRushRef.current.active &&
        !hallOfGodsRef.current.active &&
        !endlessTowerRef.current.active
      ) {
        sim.totalRoomsVisited += 1;
      }
      nextProg = {
        ...prog,
        visited: needVisit ? [...prog.visited, nextId] : prog.visited,
        cutscenesSeen: needCutscene ? [...prog.cutscenesSeen, def.id] : prog.cutscenesSeen,
      };
      setFloorProgress(nextProg);
      floorProgressRef.current = nextProg;
    }

    if (needCutscene && def.introCutscene) {
      startCutscene(
        sim.cam,
        [
          {
            x: def.introCutscene.targetX,
            y: def.introCutscene.targetY,
            panMs: 760,
            holdMs: def.introCutscene.holdMs,
            label: def.introCutscene.label,
          },
        ],
        620
      );
      if (def.kind === 'boss') addShake(sim.cam, 4.5, 420);
    }

    setRoomId(nextId);
    // Sync LutLight2D biome palette ramp + trigger crisp Universal-Transition-Shader reveal on room entry!
    setWebGL2LutOverride(canvasRef.current, buildDungeonBiomeLut(map.biome.palette, def.kind));
    if (!sim.floorTransition && webgl2EnabledRef.current && isWebGL2SurfaceActive(canvasRef.current)) {
      const trPreset = pickRoomTransitionPreset(def.kind, map.biome.palette.midAccent);
      triggerWebGL2Reveal(canvasRef.current, {
        style: trPreset.style,
        durationMs: trPreset.durationMs,
        accentHex: trPreset.accentHex,
        originUv: [
          Math.max(0.12, Math.min(0.88, (safe.x - sim.cam.x) / VIEW_W)),
          Math.max(0.15, Math.min(0.85, (safe.y - 18 - sim.cam.y) / VIEW_H)),
        ],
      });
    }
    if (!trainingModeRef.current) {
      showBannerMsg(`${map.floorCode} · ${def.name}`, def.subtitle);
    }
    persistRunFnRef.current(false);
  };

  const expireTrialWeapons = (): string[] => {
    const expiredIds = trialWeaponIdsRef.current;
    if (expiredIds.length === 0) return [];
    const expiredSet = new Set<FurryWeaponId>(expiredIds);
    const expiredNames = expiredIds.map((id) => getFurryWeaponDef(id).name);
    const remaining = inventoryRef.current.filter((id) => !expiredSet.has(id));
    const cls = getFurryClassDef(classRef.current);
    const nextInv: FurryWeaponId[] = remaining.length > 0 ? remaining : [cls.starterWeaponId];
    setInventory(nextInv);
    inventoryRef.current = nextInv;
    const clampedSlot = Math.max(0, Math.min(nextInv.length - 1, activeSlotRef.current));
    setActiveSlot(clampedSlot);
    activeSlotRef.current = clampedSlot;
    setTrialWeaponIds([]);
    trialWeaponIdsRef.current = [];
    return expiredNames;
  };

  const triggerFloorTransition = (opts: {
    headline: string;
    fromCode: string;
    toCode: string;
    toTitle: string;
    toSubtitle: string;
    accentHex: string;
    expiredNote?: string;
    originScreenX?: number;
    originScreenY?: number;
    onSwap: () => void;
  }) => {
    const sim = simRef.current;
    if (sim.floorTransition) return;
    const ox = opts.originScreenX ?? Math.max(40, Math.min(VIEW_W - 40, sim.px - sim.camRenderX));
    const oy = opts.originScreenY ?? Math.max(40, Math.min(VIEW_H - 40, sim.py - 18 - sim.camRenderY));
    clearAllInputs();
    sim.vx = 0;
    sim.vy = 0;
    sim.dashMs = 0;
    sim.perfectDodgeSlowMoMs = 0;
    sim.perfectDodgeCooldownMs = 0;
    sim.perfectDodgeCounterMs = 0;
    sim.perfectDodgeRings = [];
    sim.impactFlashRings = [];
    sim.bossKillSlowMoMs = 0;
    sim.bossShockwaves = [];
    sim.bossPhaseCutIn = null;
    sim.secretBanner = null;
    sim.synergyBanner = null;
    sim.lastFinisherCritAt = 0;
    sim.diveSlamActive = false;
    sim.chargeActive = false;
    sim.chargeMs = 0;
    sim.chargeMaxedNotified = false;
    sim.activeChannelLightning = null;
    sim.chainTipCrackling = null;
    sim.chainTickCdMs = 0;
    soundEngine.playSecretUnlock();
    spawnRing(sim.px, sim.py - 18, 68, opts.accentHex, 280);
    spawnParticles(sim.px, sim.py - 18, '#ffffff', 16, 3.6, -0.04);
    const shaderStyle: WebGL2TransitionStyle = opts.headline.includes('试炼') || opts.headline.includes('BOSS')
      ? 'pixelZigzag'
      : opts.headline.includes('主题大层')
        ? 'pixelStar'
        : opts.headline.includes('隐藏')
          ? 'pixelDissolve'
          : 'diamondGrid';
    sim.floorTransition = {
      elapsedMs: 0,
      closeMs: 480,
      holdMs: 2040,
      openMs: 480,
      swapped: false,
      headline: stripUiEmojis(opts.headline),
      fromCode: stripUiEmojis(opts.fromCode),
      toCode: stripUiEmojis(opts.toCode),
      toTitle: stripUiEmojis(opts.toTitle),
      toSubtitle: stripUiEmojis(opts.toSubtitle),
      accentHex: opts.accentHex,
      expiredNote: opts.expiredNote ? stripUiEmojis(opts.expiredNote) : undefined,
      originScreenX: ox,
      originScreenY: oy,
      shaderStyle,
      onSwap: opts.onSwap,
    };
  };

  const resetTransientFloorAndRunState = (sim: typeof simRef.current): void => {
    clearTransientHudTimersAndBanners();
    sim.secretWallsByRoom = {};
    sim.secretWall = null;
    sim.claimedSecretWallRoomIds.clear();
    sim.hitstopMs = 0;
    sim.invulnMs = 0;
    sim.dashInvulnMs = 0;
    sim.deathSequence = null;
    sim.diveSlamActive = false;
    sim.diveSlamBurn = false;
    sim.diveSlamLifesteal = 0;
    sim.perfectDodgeSlowMoMs = 0;
    sim.perfectDodgeCooldownMs = 0;
    sim.perfectDodgeCounterMs = 0;
    sim.bossKillSlowMoMs = 0;
    sim.whipSpeedBuffMs = 0;
    sim.whipCritBonusMs = 0;
    sim.whipCritBonus = 0;
    sim.parrySurgeMs = 0;
    sim.dashSlashWindowMs = 0;
    sim.slashCooldownMs = 0;
    sim.spellCooldownMs = 0;
    sim.dashCooldownMs = 0;
    sim.musicBoostMs = 0;
    sim.musicBeatCount = 0;
    sim.broomHoverMs = 0;
    sim.sweetKillCount = 0;
    sim.arcaneSoulAccumMs = 0;
    sim.grazeCdMs = 0;
    sim.meleeComboStep = 0;
    sim.meleeComboResetMs = 0;
    sim.grappleCooldownMs = 0;
    sim.shieldThrowCount = 0;
    sim.cameraShotCount = 0;
    sim.gatlingIdx = 0;
    sim.zenithIdx = 0;
    sim.comboRankPopSeq = 0;
    sim.lastFinisherCritAt = 0;
    sim.trophyCelebrateMs = 0;
    sim.bossShockwaves = [];
    sim.perfectDodgeRings = [];
    sim.bossFightStartedAtMs = 0;
    sim.bossFightElapsedMs = 0;
    sim.bossFightResumedDamaged = false;
    sim.trophyLifted = false;
    if (!inFloorTransitionSwapRef.current) {
      sim.floorTransition = null;
      setWebGL2ManualTransition(canvasRef.current, null);
    }
  };

  const loadFloor = (
    stage: DungeonStage,
    subFloor: DungeonSubFloor,
    healBonus = 0,
    rerollStageBiome = false,
    forcedBiomeId?: BiomeId
  ) => {
    // Any temporary Path of Pain Trial Relic expires as soon as you leave the current floor!
    const expiredNames = expireTrialWeapons();

    if (forcedBiomeId) {
      const explicit = getBiomeById(forcedBiomeId);
      runBiomesRef.current = { ...runBiomesRef.current, [stage]: explicit };
    } else if (rerollStageBiome) {
      // Pick a fresh different biome for this stage (Admin Mode only!)
      const prevId = runBiomesRef.current[stage]?.id;
      let nextBiome = rollBiomeForStage(stage, Date.now() ^ Math.floor(Math.random() * 0xffffffff));
      if (nextBiome.id === prevId) {
        nextBiome = rollBiomeForStage(stage, (Date.now() + 7919) ^ Math.floor(Math.random() * 0xffffffff));
      }
      runBiomesRef.current = { ...runBiomesRef.current, [stage]: nextBiome };
    }
    const nextMap = generateFloorMap(stage, subFloor, undefined, runBiomesRef.current[stage]);
    if (
      parkourRewardClaimedFloorCodeRef.current !== null &&
      parkourRewardClaimedFloorCodeRef.current !== nextMap.floorCode
    ) {
      parkourRewardClaimedFloorCodeRef.current = null;
    }
    const startRoom = nextMap.rooms[nextMap.startRoomId];
    const startX = startRoom.bench ? Math.max(196, startRoom.bench.x + 68) : 196;
    const startY = startRoom.bench ? startRoom.bench.y : startRoom.height - 48;

    const freshProg: FloorProgress = {
      visited: [nextMap.startRoomId],
      openedChests: [],
      usedEvents: [],
      cutscenesSeen: [],
      clearedBossRooms: [],
    };
    setFloorMap(nextMap);
    floorMapRef.current = nextMap;
    setFloorProgress(freshProg);
    floorProgressRef.current = freshProg;

    const sim = simRef.current;
    resetTransientFloorAndRunState(sim);
    if (expiredNames.length > 0) {
      showLootBanner(
        `绒锋试炼神器【${expiredNames.join(' / ')}】已消散`,
        '绒锋试炼奖励武器仅在获得当层生效，步入新层后灵力散尽回归星海！'
      );
    }
    if (
      !(stage === 1 && subFloor === 1 && sim.totalRoomsVisited <= 1) &&
      !isParkourModeRef.current &&
      !trainingModeRef.current &&
      !bossRushRef.current.active &&
      !hallOfGodsRef.current.active &&
      !endlessTowerRef.current.active
    ) {
      sim.totalRoomsVisited += 1;
    }
    sim.droppedWeaponsByRoom = {};
    sim.clearChestsByRoom = {};
    sim.pedestalOffersByRoom = {};
    sim.clearedCombatRooms.clear();
    sim.killedEnemyIds.clear();
    sim.enemyRemainingHp = {};
    sim.bossFightElapsedByRoom = {};
    sim.brokenDestructibleIds.clear();
    setRoomsWithUnopenedChest([]);
    const floorBind = getBindingRules();
    if (healBonus > 0 && !floorBind.noHeal) {
      const floorRb = getRelicBonuses(floorBind.noRelics ? [] : ownedRelicsRef.current);
      const totalFloorHeal = healBonus + (floorRb.hasHoneyBonus ? 1 : 0);
      sim.hp = Math.min(sim.maxHp, sim.hp + totalFloorHeal);
    }
    sim.checkpointRoom = nextMap.startRoomId;
    sim.checkpointX = startX;
    sim.checkpointY = startY;
    sim.arrivalBeamMs = 520;
    enterRoom(nextMap.startRoomId, startX, startY, 0, 0, nextMap, freshProg);
  };

  const enterParkourMidRun = () => {
    const sim = simRef.current;
    if (isParkourModeRef.current || sim.floorTransition) return;
    const curMap = floorMapRef.current;
    if (curMap.floorCode === '3-6') return;
    const curRoom = curMap.rooms[sim.roomId] ?? curMap.rooms[curMap.startRoomId];
    const safePt = findSafeRoomPoint(curRoom, sim.px, sim.py);

    // Save current live enemy HPs before snapshotting!
    let hasLivingBossBeforeParkour = false;
    for (const en of sim.enemies) {
      if (en.hp > 0) {
        sim.enemyRemainingHp[en.id] = en.hp;
        if (en.kind === 'boss') hasLivingBossBeforeParkour = true;
      } else {
        sim.killedEnemyIds.add(en.id);
      }
    }
    if (
      hasLivingBossBeforeParkour &&
      !sim.bossFightResumedDamaged &&
      sim.bossFightElapsedMs > 0
    ) {
      const prevElapsed = Object.prototype.hasOwnProperty.call(
        sim.bossFightElapsedByRoom,
        curRoom.id
      )
        ? sim.bossFightElapsedByRoom[curRoom.id]
        : 0;
      sim.bossFightElapsedByRoom[curRoom.id] = Math.max(
        prevElapsed,
        Math.round(sim.bossFightElapsedMs)
      );
    }

    const clonedDrops: Record<string, DroppedWeapon[]> = {};
    for (const [k, arr] of Object.entries(sim.droppedWeaponsByRoom)) {
      clonedDrops[k] = arr.map((d) => ({ ...d }));
    }
    const clonedChests: Record<string, RoomClearChestState> = {};
    for (const [k, v] of Object.entries(sim.clearChestsByRoom)) {
      clonedChests[k] = {
        ...v,
        chest: { ...v.chest },
        secondChest: v.secondChest ? { ...v.secondChest } : undefined,
        secondOpened: v.secondOpened,
      };
    }
    const clonedPeds: Record<string, { weaponIds: [FurryWeaponId, FurryWeaponId]; claimed: boolean }> = {};
    for (const [k, v] of Object.entries(sim.pedestalOffersByRoom)) {
      clonedPeds[k] = { weaponIds: [...v.weaponIds] as [FurryWeaponId, FurryWeaponId], claimed: v.claimed };
    }

    savedRunRef.current = {
      floorMap: curMap,
      floorProgress: {
        visited: [...floorProgressRef.current.visited],
        openedChests: [...floorProgressRef.current.openedChests],
        usedEvents: [...floorProgressRef.current.usedEvents],
        cutscenesSeen: [...floorProgressRef.current.cutscenesSeen],
        clearedBossRooms: [...floorProgressRef.current.clearedBossRooms],
      },
      roomId: curRoom.id,
      px: safePt.x,
      py: safePt.y,
      hp: sim.hp,
      maxHp: sim.maxHp,
      shieldCharges: sim.shieldCharges,
      soul: sim.soul,
      gold: sim.gold,
      maxSummonSlots: sim.maxSummonSlots,
      minionTrackRange: sim.minionTrackRange,
      critChance: sim.critChance,
      totalChestsOpened: sim.totalChestsOpened,
      clearedCombatRooms: new Set(sim.clearedCombatRooms),
      killedEnemyIds: new Set(sim.killedEnemyIds),
      enemyRemainingHp: { ...sim.enemyRemainingHp },
      bossFightElapsedByRoom: { ...sim.bossFightElapsedByRoom },
      brokenDestructibleIds: new Set(sim.brokenDestructibleIds),
      claimedSecretWallRoomIds: new Set(sim.claimedSecretWallRoomIds),
      droppedWeaponsByRoom: clonedDrops,
      clearChestsByRoom: clonedChests,
      pedestalOffersByRoom: clonedPeds,
      checkpointRoom: sim.checkpointRoom,
      checkpointX: sim.checkpointX,
      checkpointY: sim.checkpointY,
      hiredMercenary: sim.hiredMercenary ? { ...sim.hiredMercenary } : null,
      minions: sim.minions.map((m) => ({
        ...m,
        trail: [],
        segments: m.segments ? m.segments.map((s) => ({ ...s })) : undefined,
        hitUntilMap: m.hitUntilMap ? new Map() : undefined,
      })),
      activeBindings: [...activeBindingsRef.current],
      runBonuses: { ...runBonusesRef.current },
    };
    setSavedFloorCode(curMap.floorCode);

    triggerFloorTransition({
      headline: '踏入极难绒锋试炼 · PATH OF PAIN',
      fromCode: curMap.floorCode,
      toCode: '苦痛',
      toTitle: '绒锋试炼（3大难关）',
      toSubtitle: `通关携本职业传奇神器凯旋 ${curMap.floorCode}（仅本层生效）`,
      accentHex: '#f59e0b',
      onSwap: () => {
        const pkMap = generateParkourDungeon();
        const startRoom = pkMap.rooms[pkMap.startRoomId];
        const startX = startRoom.bench ? startRoom.bench.x + 24 : 110;
        const startY = startRoom.bench ? startRoom.bench.y : startRoom.height - 48;
        const freshProg: FloorProgress = {
          visited: [pkMap.startRoomId],
          openedChests: [],
          usedEvents: [],
          cutscenesSeen: [],
          clearedBossRooms: [],
        };
        setIsParkourMode(true);
        isParkourModeRef.current = true;
        setFloorMap(pkMap);
        floorMapRef.current = pkMap;
        setFloorProgress(freshProg);
        floorProgressRef.current = freshProg;
        setPopup(null);
        setMapExpanded(false);

        sim.maxHp = 8;
        sim.hp = 8;
        sim.shieldCharges = 0;
        sim.soul = 100;
        sim.minions = [];
        sim.hiredMercenary = null;
        sim.droppedWeaponsByRoom = {};
        sim.clearChestsByRoom = {};
        sim.pedestalOffersByRoom = {};
        sim.clearedCombatRooms.clear();
        sim.killedEnemyIds.clear();
        sim.enemyRemainingHp = {};
        sim.bossFightElapsedByRoom = {};
        sim.brokenDestructibleIds.clear();
        sim.claimedSecretWallRoomIds.clear();
        setRoomsWithUnopenedChest([]);
        sim.checkpointRoom = pkMap.startRoomId;
        sim.checkpointX = startX;
        sim.checkpointY = startY;
        sim.arrivalBeamMs = 520;
        enterRoom(pkMap.startRoomId, startX, startY, 0, 0, pkMap, freshProg);
      },
    });
  };

  const returnFromParkour = (awardTrialRelic: boolean) => {
    const saved = savedRunRef.current;
    const sim = simRef.current;
    if (sim.floorTransition) return;

    const grantTrialRelicReward = (
      relic: FurryWeaponDef,
      floorCode: string,
      fxX: number,
      fxY: number
    ) => {
      if (getBindingRules().lockStarterWeapon) {
        sim.gold += 40;
        spawnText(fxX, fxY - 36, '锈刃之锁：试炼神器转化为 +40G', '#f59e0b', true);
        showLootBanner(
          '绒锋试炼通关！',
          '锈刃之锁生效：临时传奇神器已折算为 +40 金币。'
        );
        return;
      }
      if (
        inventoryRef.current.includes(relic.id) &&
        !trialWeaponIdsRef.current.includes(relic.id)
      ) {
        sim.gold += 45;
        spawnText(fxX, fxY - 36, '全传奇已集齐 · 试炼嘉奖 +45G', '#facc15', true);
        showLootBanner(
          '绒锋试炼通关！',
          '该传奇神器已永久拥有，试炼奖励已自动折算为 +45 金币！'
        );
        return;
      }
      const prevTrialSet = new Set(trialWeaponIdsRef.current);
      const cleanInv = inventoryRef.current.filter(
        (id) => !prevTrialSet.has(id) && id !== relic.id
      );
      const nextInv: FurryWeaponId[] = [...cleanInv, relic.id];
      setInventory(nextInv);
      inventoryRef.current = nextInv;
      setTrialWeaponIds([relic.id]);
      trialWeaponIdsRef.current = [relic.id];
      setActiveSlot(nextInv.length - 1);
      activeSlotRef.current = nextInv.length - 1;
      spawnRainbowConfetti(fxX, fxY - 20, 42, 4.6);
      spawnRing(fxX, fxY - 18, 86, '#facc15', 420);
      showLootBanner(
        `绒锋试炼通关！获得临时传奇神器【${relic.name}】`,
        `仅在当前层（${floorCode}）生效，通过传送门进入下一层后将自动消散！快去击败强敌吧！`,
        relic
      );
    };

    const grantParkourAllOwnedGoldFallback = (fxX: number, fxY: number) => {
      sim.gold += 45;
      spawnRainbowConfetti(fxX, fxY - 20, 32, 4.2);
      spawnRing(fxX, fxY - 18, 72, '#facc15', 380);
      spawnText(fxX, fxY - 36, '全传奇已拥有 · 试炼嘉奖 +45G', '#facc15', true);
      showLootBanner(
        '绒锋试炼通关！获得 +45 金币嘉奖',
        '本职业传奇神器已全部永久持有，通关奖励自动折算为 +45 金币！'
      );
    };

    const rollTrialRelicForClass = (
      clsId: FurryClassId,
      ownedList: FurryWeaponId[],
      trialIds: readonly FurryWeaponId[] = trialWeaponIdsRef.current
    ): FurryWeaponDef | null => {
      if (!awardTrialRelic) return null;
      const clsWeapons = getClassWeapons(clsId);
      const permanentOwned = new Set(
        ownedList.filter((id) => !trialIds.includes(id))
      );
      const legendaries = clsWeapons.filter((w) => w.rarity === 'legendary');
      const unownedLegendaries = legendaries.filter((w) => !permanentOwned.has(w.id));
      if (unownedLegendaries.length === 0) return null;
      return unownedLegendaries[Math.floor(Math.random() * unownedLegendaries.length)];
    };

    // Standalone Parkour (no in-memory mid-run snapshot): smoothly return to persisted run or fresh 1-1 Roguelike!
    if (!saved) {
      const persisted = readPersistedRoguelikeRun();
      const targetCls = persisted ? persisted.classId : classRef.current;
      const isVictoryHallSave = Boolean(
        persisted &&
          (persisted.summary?.floorLabel === '3-6' ||
            persisted.roomId === 'victory_hall_3_6')
      );
      const targetCode = persisted
        ? isVictoryHallSave
          ? '3-6'
          : `${persisted.stage}-${persisted.subFloor}`
        : '1-1';
      const targetTitle = persisted ? `回到肉鸽第 ${targetCode} 层` : '肉鸽地牢 · 1-1 层';
      const persistedClaimedCode =
        typeof persisted?.parkourRewardClaimedFloorCode === 'string' &&
        persisted.parkourRewardClaimedFloorCode.trim().length > 0
          ? persisted.parkourRewardClaimedFloorCode.trim()
          : null;
      const alreadyClaimedThisFloor =
        awardTrialRelic &&
        persisted !== null &&
        (isVictoryHallSave ||
          parkourRewardClaimedFloorCodeRef.current === targetCode ||
          persistedClaimedCode === targetCode);
      const shouldGrantReward = awardTrialRelic && !alreadyClaimedThisFloor;
      const rewardRelic = shouldGrantReward
        ? rollTrialRelicForClass(
            targetCls,
            persisted?.inventory ?? inventoryRef.current,
            persisted ? (persisted.trialWeaponIds ?? []) : trialWeaponIdsRef.current
          )
        : null;

      triggerFloorTransition({
        headline: shouldGrantReward
          ? '绒锋试炼通关！携传奇神器回归肉鸽'
          : alreadyClaimedThisFloor
            ? '绒锋试炼通关 · 返回肉鸽地牢'
            : '退出试炼 · 返回肉鸽地牢',
        fromCode: '苦痛',
        toCode: targetCode,
        toTitle: targetTitle,
        toSubtitle: alreadyClaimedThisFloor
          ? '本层跑酷奖励已领取 · 继续冒险！'
          : rewardRelic
            ? `临时神器：★ ${rewardRelic.name}（仅在 ${targetCode} 层有效）`
            : shouldGrantReward
              ? '本职业传奇已集齐：通关折算 +45 金币嘉奖！'
              : '继续你的地牢肉鸽冒险！',
        accentHex: shouldGrantReward ? '#facc15' : '#38bdf8',
        onSwap: () => {
          if (!persisted || !resumeSavedRoguelikeRun()) {
            startNewRoguelikeRun(targetCls);
          }
          const curSim = simRef.current;
          const curCode = floorMapRef.current.floorCode;
          if (shouldGrantReward) {
            parkourRewardClaimedFloorCodeRef.current = curCode;
            if (rewardRelic) {
              grantTrialRelicReward(rewardRelic, curCode, curSim.px, curSim.py);
            } else {
              grantParkourAllOwnedGoldFallback(curSim.px, curSim.py);
            }
            persistRunFnRef.current(false);
          } else if (alreadyClaimedThisFloor) {
            spawnText(curSim.px, curSim.py - 36, '本层跑酷奖励已领取 · 继续冒险！', '#38bdf8', true);
            showLootBanner('本层跑酷奖励已领取 · 继续冒险！', '进入下一层后可再次挑战绒锋试炼领取通关奖励。');
          }
        },
      });
      return;
    }

    // Mid-run Parkour: restore exact snapshotted Roguelike floor & grant once-per-floor Trial Relic / Gold!
    const savedFloor = saved.floorMap.floorCode;
    const alreadyClaimedThisFloor =
      awardTrialRelic && parkourRewardClaimedFloorCodeRef.current === savedFloor;
    const shouldGrantReward = awardTrialRelic && !alreadyClaimedThisFloor;
    const rewardRelic = shouldGrantReward
      ? rollTrialRelicForClass(classRef.current, inventoryRef.current)
      : null;

    triggerFloorTransition({
      headline: shouldGrantReward
        ? '绒锋试炼通关！携传奇神器凯旋'
        : alreadyClaimedThisFloor
          ? '绒锋试炼通关 · 返回原肉鸽关卡'
          : '返回原肉鸽关卡',
      fromCode: '苦痛',
      toCode: savedFloor,
      toTitle: saved.floorMap.stageName,
      toSubtitle: alreadyClaimedThisFloor
        ? '本层跑酷奖励已领取 · 继续冒险！'
        : rewardRelic
          ? `临时神器：★ ${rewardRelic.name}（仅在 ${savedFloor} 层有效）`
          : shouldGrantReward
            ? '本职业传奇已集齐：通关折算 +45 金币嘉奖！'
            : saved.floorMap.biome.enName,
      accentHex: shouldGrantReward ? '#facc15' : '#38bdf8',
      onSwap: () => {
        savedRunRef.current = null;
        setSavedFloorCode(null);
        setIsParkourMode(false);
        isParkourModeRef.current = false;

        setFloorMap(saved.floorMap);
        floorMapRef.current = saved.floorMap;
        setFloorProgress(saved.floorProgress);
        floorProgressRef.current = saved.floorProgress;

        const restoredBindings = normalizeBindings(saved.activeBindings);
        setActiveBindings(restoredBindings);
        activeBindingsRef.current = restoredBindings;
        runBonusesRef.current = { ...saved.runBonuses };

        resetTransientFloorAndRunState(sim);
        const bRules = getBindingRules();
        sim.maxHp = bRules.maxHpCap !== null ? Math.min(saved.maxHp, bRules.maxHpCap) : saved.maxHp;
        sim.hp =
          shouldGrantReward && !bRules.noHeal
            ? Math.min(sim.maxHp, saved.hp + 1)
            : Math.min(sim.maxHp, saved.hp);
        sim.shieldCharges = bRules.isRadiant ? 0 : saved.shieldCharges;
        sim.soul = Math.min(
          bRules.maxSoulCap,
          Math.max(saved.soul, shouldGrantReward ? 80 : saved.soul)
        );
        sim.gold = saved.gold;
        sim.maxSummonSlots = saved.maxSummonSlots;
        sim.minionTrackRange = saved.minionTrackRange;
        sim.critChance = saved.critChance;
        sim.totalChestsOpened = saved.totalChestsOpened;
        sim.clearedCombatRooms = new Set(saved.clearedCombatRooms);
        sim.killedEnemyIds = new Set(saved.killedEnemyIds);
        sim.enemyRemainingHp = { ...saved.enemyRemainingHp };
        sim.bossFightElapsedByRoom = { ...saved.bossFightElapsedByRoom };
        sim.brokenDestructibleIds = new Set(saved.brokenDestructibleIds);
        sim.claimedSecretWallRoomIds = new Set(saved.claimedSecretWallRoomIds);
        sim.droppedWeaponsByRoom = saved.droppedWeaponsByRoom;
        sim.clearChestsByRoom = saved.clearChestsByRoom;
        sim.pedestalOffersByRoom = saved.pedestalOffersByRoom;
        sim.checkpointRoom = saved.checkpointRoom;
        sim.checkpointX = saved.checkpointX;
        sim.checkpointY = saved.checkpointY;
        sim.hiredMercenary = saved.hiredMercenary;
        sim.minions = saved.minions;
        sim.arrivalBeamMs = 620;
        syncUnopenedChestRooms();

        enterRoom(saved.roomId, saved.px, saved.py, 0, 0, saved.floorMap, saved.floorProgress);

        if (shouldGrantReward) {
          parkourRewardClaimedFloorCodeRef.current = savedFloor;
          if (rewardRelic) {
            grantTrialRelicReward(rewardRelic, savedFloor, saved.px, saved.py);
          } else {
            grantParkourAllOwnedGoldFallback(saved.px, saved.py);
          }
          persistRunFnRef.current(false);
        } else if (alreadyClaimedThisFloor) {
          spawnText(saved.px, saved.py - 36, '本层跑酷奖励已领取 · 继续冒险！', '#38bdf8', true);
          showLootBanner('本层跑酷奖励已领取 · 继续冒险！', '你在本层已领取过绒锋试炼通关奖励，进入下一层后可再次挑战领奖。');
        }
      },
    });
  };

  const persistCurrentRoguelikeRun = (showToast = false): boolean => {
    if (showClassSelectRef.current) return false;
    if (
      trainingModeRef.current ||
      bossRushRef.current.active ||
      hallOfGodsRef.current.active ||
      hallOfGodsOpenRef.current ||
      floorMapRef.current.floorCode === '众神殿堂' ||
      endlessTowerRef.current.active ||
      runVictoryClearedRef.current
    ) {
      return false;
    }

    const inMidRunParkour = isParkourModeRef.current;
    const midRunSnap = inMidRunParkour ? savedRunRef.current : null;
    if (inMidRunParkour && !midRunSnap) return false;

    const sim = simRef.current;
    const map = midRunSnap ? midRunSnap.floorMap : floorMapRef.current;
    const prog = midRunSnap ? midRunSnap.floorProgress : floorProgressRef.current;
    const activeHp = midRunSnap ? midRunSnap.hp : sim.hp;
    const activeMaxHp = midRunSnap ? midRunSnap.maxHp : sim.maxHp;
    if (activeHp <= 0) return false;

    const targetRoomId = midRunSnap ? midRunSnap.roomId : sim.roomId || map.startRoomId;
    const curRoom = map.rooms[targetRoomId] ?? map.rooms[map.startRoomId];
    const safePt = midRunSnap
      ? { x: midRunSnap.px, y: midRunSnap.py }
      : findSafeRoomPoint(curRoom, sim.px, sim.py);

    const enemyHpCopy: Record<string, number> = {
      ...(midRunSnap ? midRunSnap.enemyRemainingHp : sim.enemyRemainingHp),
    };
    const bossElapsedCopy: Record<string, number> = {
      ...(midRunSnap ? midRunSnap.bossFightElapsedByRoom : sim.bossFightElapsedByRoom),
    };
    const killedIdsSet = new Set<string>(
      midRunSnap ? midRunSnap.killedEnemyIds : sim.killedEnemyIds
    );
    if (!midRunSnap) {
      let livingBossInCurrentRoom = false;
      for (const en of sim.enemies) {
        if (en.hp > 0) {
          enemyHpCopy[en.id] = en.hp;
          if (en.kind === 'boss') livingBossInCurrentRoom = true;
        } else {
          killedIdsSet.add(en.id);
        }
      }
      if (
        livingBossInCurrentRoom &&
        !sim.bossFightResumedDamaged &&
        sim.bossFightElapsedMs > 0
      ) {
        const prevCopyElapsed = Object.prototype.hasOwnProperty.call(bossElapsedCopy, targetRoomId)
          ? bossElapsedCopy[targetRoomId]
          : 0;
        bossElapsedCopy[targetRoomId] = Math.max(
          prevCopyElapsed,
          Math.round(sim.bossFightElapsedMs)
        );
      }
    }

    const srcDrops = midRunSnap ? midRunSnap.droppedWeaponsByRoom : sim.droppedWeaponsByRoom;
    const clonedDrops: Record<string, DroppedWeapon[]> = {};
    for (const [k, arr] of Object.entries(srcDrops)) {
      clonedDrops[k] = arr.map((d) => ({ ...d }));
    }

    const srcChests = midRunSnap ? midRunSnap.clearChestsByRoom : sim.clearChestsByRoom;
    const clonedChests: Record<string, RoomClearChestState> = {};
    for (const [k, v] of Object.entries(srcChests)) {
      clonedChests[k] = {
        ...v,
        chest: { ...v.chest },
        secondChest: v.secondChest ? { ...v.secondChest } : undefined,
        secondOpened: v.secondOpened,
      };
    }

    const srcPeds = midRunSnap ? midRunSnap.pedestalOffersByRoom : sim.pedestalOffersByRoom;
    const clonedPeds: Record<string, { weaponIds: FurryWeaponId[]; claimed: boolean }> = {};
    for (const [k, v] of Object.entries(srcPeds)) {
      clonedPeds[k] = { weaponIds: [...v.weaponIds], claimed: v.claimed };
    }

    const srcMinions = midRunSnap ? midRunSnap.minions : sim.minions;
    const minionSnaps: PersistedMinionSnapshot[] = srcMinions.map((m) => ({
      weaponId: m.weaponId,
      kind: m.kind,
      slotCost: m.slotCost,
      damage: m.damage,
      segmentCount: m.segmentCount,
      colorA: m.colorA,
      colorB: m.colorB,
      burn: m.burn,
      speciesSkin: m.speciesSkin,
    }));

    const clsId = classRef.current;
    const cls = getFurryClassDef(clsId);
    const clearedArr = Array.from(
      midRunSnap ? midRunSnap.clearedCombatRooms : sim.clearedCombatRooms
    );
    const nowMs = Date.now();
    const summary: SavedRoguelikeRunSummary = {
      savedAt: nowMs,
      classId: clsId,
      classLabel: cls.name,
      classEmoji: '◆',
      biomeId: map.biome.id,
      biomeName: map.biome.name,
      biomeEmoji: '✦',
      stage: map.stage,
      subFloor: map.subFloor,
      floorLabel: map.floorCode,
      hp: Math.max(1, Math.round(activeHp)),
      maxHp: Math.max(1, Math.round(activeMaxHp)),
      gold: Math.max(0, Math.round(midRunSnap ? midRunSnap.gold : sim.gold)),
      weaponCount: inventoryRef.current.length,
      relicCount: ownedRelicsRef.current.length,
      clearedRoomsCount: clearedArr.length,
      bindings: midRunSnap ? [...midRunSnap.activeBindings] : [...activeBindingsRef.current],
    };

    const snapshot: PersistedRoguelikeRunV1 = {
      version: 1,
      savedAt: nowMs,
      classId: clsId,
      stage: map.stage,
      subFloor: map.subFloor,
      floorSeed: map.seed,
      biomeId: map.biome.id,
      runBiomeIds: {
        1: runBiomesRef.current[1].id,
        2: runBiomesRef.current[2].id,
        3: runBiomesRef.current[3].id,
      },
      roomId: curRoom.id,
      px: safePt.x,
      py: safePt.y,
      hp: activeHp,
      maxHp: activeMaxHp,
      shieldCharges: midRunSnap ? midRunSnap.shieldCharges : sim.shieldCharges,
      runBonuses: midRunSnap ? { ...midRunSnap.runBonuses } : { ...runBonusesRef.current },
      soul: midRunSnap ? midRunSnap.soul : sim.soul,
      gold: midRunSnap ? midRunSnap.gold : sim.gold,
      maxSummonSlots: midRunSnap ? midRunSnap.maxSummonSlots : sim.maxSummonSlots,
      minionTrackRange: midRunSnap ? midRunSnap.minionTrackRange : sim.minionTrackRange,
      critChance: midRunSnap ? midRunSnap.critChance : sim.critChance,
      totalChestsOpened: midRunSnap ? midRunSnap.totalChestsOpened : sim.totalChestsOpened,
      runElapsedMs: Math.max(0, Math.round(sim.runElapsedMs)),
      enemiesDefeated: Math.max(0, Math.round(sim.enemiesDefeated)),
      maxCombo: Math.max(0, Math.round(Math.max(sim.maxCombo, sim.comboCount))),
      totalRoomsVisited: Math.max(1, Math.round(sim.totalRoomsVisited)),
      phoenixUsed: phoenixUsedRef.current,
      inventory: [...inventoryRef.current],
      activeSlot: activeSlotRef.current,
      weaponUpgrades: { ...upgradesRef.current },
      talents: { ...talentsRef.current },
      ownedRelics: [...ownedRelicsRef.current],
      activeBindings: midRunSnap ? [...midRunSnap.activeBindings] : [...activeBindingsRef.current],
      trialWeaponIds: [...trialWeaponIdsRef.current],
      parkourRewardClaimedFloorCode: parkourRewardClaimedFloorCodeRef.current,
      floorProgress: {
        visited: [...prog.visited],
        openedChests: [...prog.openedChests],
        usedEvents: [...prog.usedEvents],
        cutscenesSeen: [...prog.cutscenesSeen],
        clearedBossRooms: [...prog.clearedBossRooms],
      },
      clearedCombatRooms: clearedArr,
      killedEnemyIds: Array.from(killedIdsSet),
      enemyRemainingHp: enemyHpCopy,
      bossFightElapsedByRoom: bossElapsedCopy,
      brokenDestructibleIds: Array.from(
        midRunSnap ? midRunSnap.brokenDestructibleIds : sim.brokenDestructibleIds
      ),
      claimedSecretWallRoomIds: Array.from(
        midRunSnap
          ? midRunSnap.claimedSecretWallRoomIds
          : new Set([
              ...sim.claimedSecretWallRoomIds,
              ...Object.entries(sim.secretWallsByRoom)
                .filter(([, sw]) => Boolean(sw?.rewardClaimed))
                .map(([rid]) => rid),
            ])
      ),
      droppedWeaponsByRoom: clonedDrops,
      clearChestsByRoom: clonedChests,
      pedestalOffersByRoom: clonedPeds,
      checkpointRoom: midRunSnap ? midRunSnap.checkpointRoom : sim.checkpointRoom,
      checkpointX: midRunSnap ? midRunSnap.checkpointX : sim.checkpointX,
      checkpointY: midRunSnap ? midRunSnap.checkpointY : sim.checkpointY,
      hasHiredMercenary: Boolean(midRunSnap ? midRunSnap.hiredMercenary : sim.hiredMercenary),
      minions: minionSnaps,
      summary,
    };

    const ok = writePersistedRoguelikeRun(snapshot);
    if (ok) {
      setSavedRunSummary(summary);
      if (showToast && !isExitingRef.current) {
        const nowPerf = performance.now();
        if (nowPerf - lastAutoSaveToastAtRef.current >= 22000) {
          lastAutoSaveToastAtRef.current = nowPerf;
          spawnText(
            sim.px,
            sim.py - 56,
            '地牢进度已自动保存，下次可点「继续游戏」',
            '#6ee7b7'
          );
        }
      }
    }
    return ok;
  };
  persistRunFnRef.current = persistCurrentRoguelikeRun;

  const resumeSavedRoguelikeRun = (): boolean => {
    const persisted = readPersistedRoguelikeRun();
    if (!persisted) {
      clearPersistedRoguelikeRun();
      setSavedRunSummary(null);
      return false;
    }

    try {
      const clsId = persisted.classId;
      const cls = getFurryClassDef(clsId);
      const fallbackBiomes = rollRunBiomes();
      const resolveStageBiome = (st: DungeonStage): BiomeDef => {
        const bid = persisted.runBiomeIds?.[st];
        return bid && VALID_BIOME_ID_SET.has(bid) ? getBiomeById(bid) : fallbackBiomes[st];
      };
      runBiomesRef.current = {
        1: resolveStageBiome(1),
        2: resolveStageBiome(2),
        3: resolveStageBiome(3),
      };
      const restoredBiome = VALID_BIOME_ID_SET.has(persisted.biomeId)
        ? getBiomeById(persisted.biomeId)
        : runBiomesRef.current[persisted.stage];
      const isVictoryHallSave =
        persisted.summary?.floorLabel === '3-6' || persisted.roomId === 'victory_hall_3_6';
      const restoredMap = isVictoryHallSave
        ? generateVictoryHallFloor(restoredBiome)
        : generateFloorMap(
            persisted.stage,
            persisted.subFloor,
            persisted.floorSeed,
            restoredBiome
          );

      const targetRoom =
        restoredMap.rooms[persisted.roomId] ?? restoredMap.rooms[restoredMap.startRoomId];
      const restoredProg: FloorProgress = {
        visited:
          Array.isArray(persisted.floorProgress?.visited) &&
          persisted.floorProgress.visited.length > 0
            ? [...persisted.floorProgress.visited]
            : [targetRoom.id],
        openedChests: Array.isArray(persisted.floorProgress?.openedChests)
          ? [...persisted.floorProgress.openedChests]
          : [],
        usedEvents: Array.isArray(persisted.floorProgress?.usedEvents)
          ? [...persisted.floorProgress.usedEvents]
          : [],
        cutscenesSeen: Array.isArray(persisted.floorProgress?.cutscenesSeen)
          ? [...persisted.floorProgress.cutscenesSeen]
          : [],
        clearedBossRooms: Array.isArray(persisted.floorProgress?.clearedBossRooms)
          ? [...persisted.floorProgress.clearedBossRooms]
          : [],
      };
      const clearedSet = new Set<string>(
        Array.isArray(persisted.clearedCombatRooms) ? persisted.clearedCombatRooms : []
      );

      // Guarantee safe ground spawn: never spawn inside spikes, sawblades, traps, or uncleared enemy packs!
      const roomIsSafeOrCleared =
        targetRoom.kind === 'start' ||
        targetRoom.kind === 'treasure' ||
        targetRoom.kind === 'event' ||
        targetRoom.kind === 'portal' ||
        clearedSet.has(targetRoom.id) ||
        (targetRoom.kind === 'boss' && restoredProg.clearedBossRooms.includes(targetRoom.id));
      const isPointSafeOnFloor = (rm: RoguelikeRoomDef, x: number, y: number): boolean => {
        const onSolid = rm.platforms.some(
          (p) => !p.bounce && x >= p.x + 14 && x <= p.x + p.w - 14 && Math.abs(p.y - y) <= 16
        );
        if (!onSolid) return false;
        for (const sp of rm.spikes) {
          if (x + 26 > sp.x && x - 26 < sp.x + sp.w && y + 12 > sp.y - 28 && y - 38 < sp.y + sp.h) {
            return false;
          }
        }
        for (const saw of rm.sawblades) {
          const ex = saw.endX ?? saw.x;
          const ey = saw.endY ?? saw.y;
          if (
            x + 30 > Math.min(saw.x, ex) - saw.radius &&
            x - 30 < Math.max(saw.x, ex) + saw.radius &&
            y + 12 > Math.min(saw.y, ey) - saw.radius &&
            y - 38 < Math.max(saw.y, ey) + saw.radius
          ) {
            return false;
          }
        }
        return true;
      };

      let spawnPt = getSafeRoomTeleportSpawn(targetRoom);
      if (roomIsSafeOrCleared && Number.isFinite(persisted.px) && Number.isFinite(persisted.py)) {
        const cand = findSafeRoomPoint(targetRoom, persisted.px, persisted.py);
        if (isPointSafeOnFloor(targetRoom, cand.x, cand.y)) {
          spawnPt = cand;
        }
      }

      const validInv = (Array.isArray(persisted.inventory) ? persisted.inventory : []).filter(
        (id): id is FurryWeaponId => typeof id === 'string' && VALID_WEAPON_ID_SET.has(id)
      );
      const restoredInv: FurryWeaponId[] =
        validInv.length > 0
          ? validInv
          : cls.secondaryStarterWeaponId
          ? [cls.starterWeaponId, cls.secondaryStarterWeaponId]
          : [cls.starterWeaponId];
      const restoredSlot = Math.max(
        0,
        Math.min(restoredInv.length - 1, Math.floor(Number(persisted.activeSlot) || 0))
      );
      const restoredTrials = (
        Array.isArray(persisted.trialWeaponIds) ? persisted.trialWeaponIds : []
      ).filter((id): id is FurryWeaponId => typeof id === 'string' && VALID_WEAPON_ID_SET.has(id));
      const restoredRelics: DungeonRelicId[] = Array.isArray(persisted.ownedRelics)
        ? persisted.ownedRelics.filter((rid) => Boolean(getRelicDef(rid)))
        : [];
      const rawTalents =
        persisted.talents && typeof persisted.talents === 'object'
          ? (persisted.talents as Partial<Record<TalentKey, unknown>>)
          : {};
      const restoredTalents: RunTalents = { ...INITIAL_RUN_TALENTS };
      for (const k of Object.keys(INITIAL_RUN_TALENTS) as TalentKey[]) {
        const rawVal = rawTalents[k];
        const n =
          typeof rawVal === 'number'
            ? rawVal
            : typeof rawVal === 'string' && rawVal.trim() !== ''
              ? Number(rawVal)
              : NaN;
        restoredTalents[k] = Number.isFinite(n)
          ? Math.max(0, Math.min(getTalentMaxLevel(k), Math.floor(n)))
          : INITIAL_RUN_TALENTS[k];
      }
      const restoredUpgrades: Record<string, number> = {};
      if (persisted.weaponUpgrades && typeof persisted.weaponUpgrades === 'object') {
        for (const [wid, rawLv] of Object.entries(persisted.weaponUpgrades as Record<string, unknown>)) {
          if (!VALID_WEAPON_ID_SET.has(wid)) continue;
          const n =
            typeof rawLv === 'number'
              ? rawLv
              : typeof rawLv === 'string' && rawLv.trim() !== ''
                ? Number(rawLv)
                : NaN;
          if (Number.isFinite(n) && n >= 0) {
            restoredUpgrades[wid] = Math.floor(n);
          }
        }
      }

      runVictoryClearedRef.current = false;
      setIsParkourMode(false);
      isParkourModeRef.current = false;
      setTrainingMode(false);
      trainingModeRef.current = false;
      setTrainingPickerOpen(false);
      trainingPickerOpenRef.current = false;
      dpsTrackerRef.current = { events: [], maxHit: 0, totalDmg: 0, hits: 0 };
      setDpsStats({ dps: 0, maxHit: 0, totalDmg: 0, hits: 0 });
      bossRushRef.current = { active: false, round: 0, totalRounds: 5 };
      hallOfGodsRef.current = { active: false, biomeId: '', startedAtMs: 0 };
      bossRushClearedRef.current = false;
      setBossRushInfo({ active: false, round: 0, totalRounds: 5, cleared: false, totalHoneyEarned: 0 });
      setBossPostDraft(null);
      bossPostDraftRef.current = null;
      resetEndlessTower();
      savedRunRef.current = null;
      setSavedFloorCode(null);
      setRelicDraftChoices(null);
      relicDraftRef.current = null;
      activeSynergyProfilesRef.current = [];
      phoenixUsedRef.current = hasOwnTrue(persisted, 'phoenixUsed');
      parkourRewardClaimedFloorCodeRef.current =
        typeof persisted.parkourRewardClaimedFloorCode === 'string' &&
        persisted.parkourRewardClaimedFloorCode.trim().length > 0
          ? persisted.parkourRewardClaimedFloorCode.trim()
          : null;

      const restoredBindings = normalizeBindings(persisted.activeBindings);
      setActiveBindings(restoredBindings);
      activeBindingsRef.current = restoredBindings;
      const restoredBindRules = resolveBindingRules(restoredBindings);

      setOwnedRelics(restoredBindRules.noRelics ? [] : restoredRelics);
      ownedRelicsRef.current = restoredBindRules.noRelics ? [] : restoredRelics;
      activeSynergyProfilesRef.current = getActiveSynergyVisualProfiles(ownedRelicsRef.current);
      setTrialWeaponIds(restoredTrials);
      trialWeaponIdsRef.current = restoredTrials;
      setSelectedClass(clsId);
      classRef.current = clsId;
      showClassSelectRef.current = false;
      setInventory(restoredInv);
      inventoryRef.current = restoredInv;
      setWeaponUpgrades(restoredBindRules.lockStarterWeapon ? {} : restoredUpgrades);
      upgradesRef.current = restoredBindRules.lockStarterWeapon ? {} : restoredUpgrades;
      setTalents(restoredTalents);
      talentsRef.current = restoredTalents;
      setActiveSlot(restoredSlot);
      activeSlotRef.current = restoredSlot;
      setFloorMap(restoredMap);
      floorMapRef.current = restoredMap;
      setFloorProgress(restoredProg);
      floorProgressRef.current = restoredProg;
      setShowInstructor(false);
      setPopup(null);
      popupRef.current = null;
      setLootToast(null);
      setMapExpanded(false);

      const sim = simRef.current;
      resetTransientFloorAndRunState(sim);
      const clampFinite = (
        raw: unknown,
        min: number,
        max: number,
        fallback: number
      ): number => {
        if (raw === null || raw === undefined || raw === '' || typeof raw === 'boolean') {
          return fallback;
        }
        const n = Number(raw);
        return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
      };
      const restoredBonuses: ActiveRunBonuses = persisted.runBonuses
        ? {
            mealName:
              typeof persisted.runBonuses.mealName === 'string'
                ? persisted.runBonuses.mealName
                : null,
            bonusMaxHp: Math.round(clampFinite(persisted.runBonuses.bonusMaxHp, 0, 6, 0)),
            bonusCritChance: clampFinite(persisted.runBonuses.bonusCritChance, 0, 0.75, 0),
            bonusDamageMult: clampFinite(persisted.runBonuses.bonusDamageMult, 0.5, 5, 1),
            bonusShields: Math.round(clampFinite(persisted.runBonuses.bonusShields, 0, 6, 0)),
            bonusGoldMult: clampFinite(persisted.runBonuses.bonusGoldMult, 0.5, 5, 1),
            bonusDashCdMult: clampFinite(persisted.runBonuses.bonusDashCdMult, 0.3, 2, 1),
            bonusMoveSpeedMult: clampFinite(persisted.runBonuses.bonusMoveSpeedMult, 0.5, 2, 1),
          }
        : { ...DEFAULT_RUN_BONUSES };
      runBonusesRef.current = restoredBonuses;
      const hpUpper = restoredBindRules.maxHpCap ?? DEFAULT_MAX_HP_CAP;
      const safeMaxHp = Math.round(clampFinite(persisted.maxHp, 1, hpUpper, Math.min(hpUpper, 6)));
      const safeHp = Math.round(clampFinite(persisted.hp, 1, safeMaxHp, safeMaxHp));
      sim.maxHp = safeMaxHp;
      sim.hp = safeHp;
      sim.shieldCharges = restoredBindRules.isRadiant
        ? 0
        : Math.round(clampFinite(persisted.shieldCharges, 0, 6, 0));
      sim.soul = clampFinite(persisted.soul, 0, restoredBindRules.maxSoulCap, 0);
      sim.gold = Math.round(clampFinite(persisted.gold, 0, 999999, 0));
      sim.maxSummonSlots = Math.round(clampFinite(persisted.maxSummonSlots, 2, MAX_SUMMON_SLOTS, 2));
      sim.minionTrackRange = Math.round(clampFinite(persisted.minionTrackRange, 210, 2000, 210));
      sim.whipSpeedBuffMs = 0;
      sim.whipCritBonusMs = 0;
      sim.whipCritBonus = 0;
      sim.critChance = clampFinite(persisted.critChance, 0.05, 0.85, 0.08);
      sim.totalChestsOpened = Math.round(clampFinite(persisted.totalChestsOpened, 0, 999999, 0));
      sim.runElapsedMs = Math.max(0, Number(persisted.runElapsedMs) || 0);
      sim.enemiesDefeated = Math.max(0, Math.round(Number(persisted.enemiesDefeated) || 0));
      sim.maxCombo = Math.max(0, Math.round(Number(persisted.maxCombo) || 0));
      sim.totalRoomsVisited = Math.max(
        restoredProg.visited.length,
        Math.round(Number(persisted.totalRoomsVisited) || restoredProg.visited.length || 1)
      );
      sim.comboCount = 0;
      sim.comboTimerMs = 0;
      sim.comboRankPopSeq = 0;
      sim.comboMilestoneReached = 0;
      sim.comboCallout = null;
      sim.bossPhaseCutIn = null;
      sim.secretBanner = null;
      sim.synergyBanner = null;
      sim.impactFlashRings = [];
      sim.clearedCombatRooms = clearedSet;
      sim.killedEnemyIds = new Set(
        Array.isArray(persisted.killedEnemyIds) ? persisted.killedEnemyIds : []
      );
      sim.enemyRemainingHp = {};
      if (persisted.enemyRemainingHp && typeof persisted.enemyRemainingHp === 'object') {
        for (const [eid, rawHp] of Object.entries(persisted.enemyRemainingHp)) {
          if (typeof rawHp === 'number' && Number.isFinite(rawHp) && rawHp > 0) {
            sim.enemyRemainingHp[eid] = rawHp;
          }
        }
      }
      sim.bossFightElapsedByRoom = {};
      if (
        persisted.bossFightElapsedByRoom &&
        typeof persisted.bossFightElapsedByRoom === 'object' &&
        !Array.isArray(persisted.bossFightElapsedByRoom)
      ) {
        for (const [rid, rawMs] of Object.entries(persisted.bossFightElapsedByRoom)) {
          if (
            rid === '__proto__' ||
            rid === 'constructor' ||
            rid === 'prototype'
          ) {
            continue;
          }
          if (typeof rawMs === 'number' && Number.isFinite(rawMs) && rawMs > 0) {
            sim.bossFightElapsedByRoom[rid] = Math.round(rawMs);
          }
        }
      }
      sim.brokenDestructibleIds = new Set(
        Array.isArray(persisted.brokenDestructibleIds) ? persisted.brokenDestructibleIds : []
      );
      sim.claimedSecretWallRoomIds = new Set(
        Array.isArray(persisted.claimedSecretWallRoomIds) ? persisted.claimedSecretWallRoomIds : []
      );
      sim.droppedWeaponsByRoom = {};
      if (
        persisted.droppedWeaponsByRoom &&
        typeof persisted.droppedWeaponsByRoom === 'object'
      ) {
        for (const [rid, list] of Object.entries(persisted.droppedWeaponsByRoom)) {
          if (!Array.isArray(list)) continue;
          const safeDrops: DroppedWeapon[] = [];
          for (const d of list) {
            if (
              !d ||
              typeof d !== 'object' ||
              typeof d.weaponId !== 'string' ||
              !VALID_WEAPON_ID_SET.has(d.weaponId)
            ) {
              continue;
            }
            safeDrops.push({
              id: typeof d.id === 'string' && d.id ? d.id : `drop_${nextEntityUid++}`,
              weaponId: d.weaponId,
              forgeLv:
                typeof d.forgeLv === 'number' && Number.isFinite(d.forgeLv) && d.forgeLv >= 0
                  ? Math.floor(d.forgeLv)
                  : 0,
              x: typeof d.x === 'number' && Number.isFinite(d.x) ? d.x : spawnPt.x,
              y: typeof d.y === 'number' && Number.isFinite(d.y) ? d.y : spawnPt.y,
              vx: typeof d.vx === 'number' && Number.isFinite(d.vx) ? d.vx : 0,
              vy: typeof d.vy === 'number' && Number.isFinite(d.vy) ? d.vy : 0,
            });
          }
          sim.droppedWeaponsByRoom[rid] = safeDrops;
        }
      }
      sim.clearChestsByRoom = {};
      if (persisted.clearChestsByRoom && typeof persisted.clearChestsByRoom === 'object') {
        const isValidChestObj = (c: unknown): c is DungeonChest => {
          if (!c || typeof c !== 'object') return false;
          const obj = c as Record<string, unknown>;
          return (
            typeof obj.id === 'string' &&
            typeof obj.x === 'number' &&
            Number.isFinite(obj.x) &&
            typeof obj.y === 'number' &&
            Number.isFinite(obj.y)
          );
        };
        for (const [rid, entry] of Object.entries(persisted.clearChestsByRoom)) {
          if (!entry || typeof entry !== 'object' || !isValidChestObj(entry.chest)) continue;
          sim.clearChestsByRoom[rid] = {
            chest: { ...entry.chest },
            isElite: hasOwnTrue(entry, 'isElite'),
            opened: hasOwnTrue(entry, 'opened'),
            secondChest: isValidChestObj(entry.secondChest)
              ? { ...entry.secondChest }
              : undefined,
            secondOpened: Object.prototype.hasOwnProperty.call(entry, 'secondOpened')
              ? hasOwnTrue(entry, 'secondOpened')
              : undefined,
          };
        }
      }
      sim.pedestalOffersByRoom = {};
      if (persisted.pedestalOffersByRoom && typeof persisted.pedestalOffersByRoom === 'object') {
        for (const [rid, entry] of Object.entries(persisted.pedestalOffersByRoom)) {
          if (!entry || typeof entry !== 'object' || !Array.isArray(entry.weaponIds)) continue;
          const validIds = entry.weaponIds.filter(
            (id): id is FurryWeaponId => typeof id === 'string' && VALID_WEAPON_ID_SET.has(id)
          );
          if (validIds.length > 0) {
            sim.pedestalOffersByRoom[rid] = {
              weaponIds: validIds,
              claimed: hasOwnTrue(entry, 'claimed'),
            };
          }
        }
      }
      const hasPersistedCkRoom = Boolean(restoredMap.rooms[persisted.checkpointRoom]);
      const ckRoom = hasPersistedCkRoom
        ? persisted.checkpointRoom
        : restoredMap.startRoomId;
      const ckDef = restoredMap.rooms[ckRoom];
      const ckSafe = getSafeRoomTeleportSpawn(ckDef);
      const ckPt =
        hasPersistedCkRoom &&
        Number.isFinite(persisted.checkpointX) &&
        Number.isFinite(persisted.checkpointY)
          ? findSafeRoomPoint(ckDef, persisted.checkpointX, persisted.checkpointY)
          : ckSafe;
      sim.checkpointRoom = ckRoom;
      sim.checkpointX = ckPt.x;
      sim.checkpointY = ckPt.y;
      sim.hiredMercenary = hasOwnTrue(persisted, 'hasHiredMercenary')
        ? {
            x: spawnPt.x - 28,
            y: spawnPt.y,
            vx: 0,
            vy: 0,
            facing: 1,
            attackCdMs: 0,
            swingMs: 0,
          }
        : null;

      const nowPerf = performance.now();
      const rawMinions = Array.isArray(persisted.minions) ? persisted.minions : [];
      sim.minions = rawMinions
        .filter(
          (ms): ms is PersistedMinionSnapshot =>
            Boolean(ms) &&
            typeof ms === 'object' &&
            typeof ms.kind === 'string' &&
            ms.kind.length > 0
        )
        .map((ms) => {
          const mUid = nextEntityUid++;
          const safeSlotCost =
            typeof ms.slotCost === 'number' && Number.isFinite(ms.slotCost) && ms.slotCost >= 1
              ? Math.floor(ms.slotCost)
              : 1;
          const safeDamage =
            typeof ms.damage === 'number' && Number.isFinite(ms.damage) && ms.damage >= 1
              ? ms.damage
              : 2;
          const rawSegCount =
            typeof ms.segmentCount === 'number' && Number.isFinite(ms.segmentCount)
              ? Math.floor(ms.segmentCount)
              : safeSlotCost;
          const segCount =
            ms.kind === 'stardustDragon' ? Math.min(10, Math.max(2, rawSegCount)) : undefined;
          return {
            id: `m_${mUid}`,
            kind: ms.kind,
            x: spawnPt.x - 20,
            y: spawnPt.y - 26,
            vx: 0,
            vy: 0,
            angle: 0,
            slotCost: safeSlotCost,
            damage: safeDamage,
            attackCdMs: 0,
            state: 'idle',
            dashTimerMs: 0,
            segmentCount: segCount,
            segments: segCount
              ? Array.from({ length: segCount }, (_, idx) => ({
                  x: spawnPt.x - 20 - idx * 10,
                  y: spawnPt.y - 26,
                }))
              : undefined,
            trail: [],
            hueOffset: mUid,
            colorA: typeof ms.colorA === 'string' ? ms.colorA : undefined,
            colorB: typeof ms.colorB === 'string' ? ms.colorB : undefined,
            burn: typeof ms.burn === 'boolean' ? ms.burn : undefined,
            speciesSkin: typeof ms.speciesSkin === 'string' ? ms.speciesSkin : undefined,
            weaponId:
              typeof ms.weaponId === 'string' && VALID_WEAPON_ID_SET.has(ms.weaponId)
                ? ms.weaponId
                : undefined,
            hitUntilMap: ms.kind === 'stardustDragon' ? new Map() : undefined,
            createdAt: nowPerf,
          };
        });

      clearAllInputs();
      sim.arrivalBeamMs = 520;
      syncUnopenedChestRooms();

      enterRoom(targetRoom.id, spawnPt.x, spawnPt.y, 0, 0, restoredMap, restoredProg);
      setHud({
        hp: sim.hp,
        maxHp: sim.maxHp,
        shields: sim.shieldCharges,
        soul: Math.round(sim.soul),
        gold: sim.gold,
        bossHp: 0,
        bossMaxHp: 0,
        bossTitle: '',
        bossCombatBadge: '',
        bossPhase: 1,
        bossShieldHp: 0,
        bossShieldMaxHp: 0,
        bossStaggered: false,
        summonSlotsUsed: sim.minions.reduce((sum, m) => sum + m.slotCost, 0),
        maxSummonSlots: sim.maxSummonSlots,
        totalChests: sim.totalChestsOpened,
        critPct: Math.min(100, Math.round((sim.critChance + runBonusesRef.current.bonusCritChance) * 100)),
        combo: 0,
        comboTimerPct: 0,
        comboPopSeq: 0,
      });
      showLootBanner(
        `已继续第 ${restoredMap.floorCode} 层冒险 · ${restoredMap.biome.name}`,
        `${cls.name} · ${sim.hp}/${sim.maxHp} · ${sim.gold}G · ${restoredInv.length}把武器已完整恢复！`
      );
      return true;
    } catch {
      clearPersistedRoguelikeRun();
      setSavedRunSummary(null);
      setIsParkourMode(false);
      isParkourModeRef.current = false;
      setTrainingMode(false);
      trainingModeRef.current = false;
      setTrainingPickerOpen(false);
      trainingPickerOpenRef.current = false;
      bossRushRef.current = { active: false, round: 0, totalRounds: 5 };
      hallOfGodsRef.current = { active: false, biomeId: '', startedAtMs: 0 };
      setBossRushInfo({ active: false, round: 0, totalRounds: 5, cleared: false, totalHoneyEarned: 0 });
      resetEndlessTower();
      clearTransientHudTimersAndBanners();
      showClassSelectRef.current = true;
      setSelectedClass(null);
      return false;
    }
  };

  const startNewRoguelikeRun = (clsId: FurryClassId, bindingsArg?: DungeonBindingId[]) => {
    runVictoryClearedRef.current = false;
    parkourRewardClaimedFloorCodeRef.current = null;
    clearPersistedRoguelikeRun();
    setSavedRunSummary(null);
    const nextBindings = normalizeBindings(bindingsArg ?? activeBindingsRef.current);
    setActiveBindings(nextBindings);
    activeBindingsRef.current = nextBindings;
    const bRules = resolveBindingRules(nextBindings);
    const runBonuses = consumeAndResolveRunBonuses(true);
    runBonusesRef.current = runBonuses;
    const cls = getFurryClassDef(clsId);
    const startMaxHp = bRules.maxHpCap ?? 6 + (cls.maxHpBonus ?? 0) + runBonuses.bonusMaxHp;
    const startShields = bRules.isRadiant ? 0 : runBonuses.bonusShields;
    const starterInv: FurryWeaponId[] =
      bRules.lockStarterWeapon && clsId !== 'summoner'
        ? [cls.starterWeaponId]
        : cls.secondaryStarterWeaponId
          ? [cls.starterWeaponId, cls.secondaryStarterWeaponId]
          : [cls.starterWeaponId];

    setIsParkourMode(false);
    isParkourModeRef.current = false;
    setTrainingMode(false);
    trainingModeRef.current = false;
    setTrainingPickerOpen(false);
    trainingPickerOpenRef.current = false;
    dpsTrackerRef.current = { events: [], maxHit: 0, totalDmg: 0, hits: 0 };
    setDpsStats({ dps: 0, maxHit: 0, totalDmg: 0, hits: 0 });
    bossRushRef.current = { active: false, round: 0, totalRounds: 5 };
    hallOfGodsRef.current = { active: false, biomeId: '', startedAtMs: 0 };
    bossRushClearedRef.current = false;
    setBossRushInfo({ active: false, round: 0, totalRounds: 5, cleared: false, totalHoneyEarned: 0 });
    setBossPostDraft(null);
    bossPostDraftRef.current = null;
    resetEndlessTower();
    setOwnedRelics([]);
    ownedRelicsRef.current = [];
    activeSynergyProfilesRef.current = [];
    setRelicDraftChoices(null);
    relicDraftRef.current = null;
    phoenixUsedRef.current = false;
    savedRunRef.current = null;
    setSavedFloorCode(null);
    setTrialWeaponIds([]);
    trialWeaponIdsRef.current = [];
    // Roll 3 fresh randomized biomes (1 from each Stage's 8-biome pool, including Secret Biomes!)
    runBiomesRef.current = rollRunBiomes();
    setSelectedClass(clsId);
    classRef.current = clsId;
    showClassSelectRef.current = false;
    setInventory(starterInv);
    inventoryRef.current = starterInv;
    setWeaponUpgrades({});
    upgradesRef.current = {};
    setTalents(INITIAL_RUN_TALENTS);
    talentsRef.current = INITIAL_RUN_TALENTS;
    setShowInstructor(false);
    setActiveSlot(0);
    activeSlotRef.current = 0;
    setPopup(null);
    popupRef.current = null;
    setLootToast(null);
    setMapExpanded(false);

    const sim = simRef.current;
    resetTransientFloorAndRunState(sim);
    sim.runElapsedMs = 0;
    sim.maxHp = startMaxHp;
    sim.hp = startMaxHp;
    sim.shieldCharges = startShields;
    sim.soul = Math.min(bRules.maxSoulCap, 60);
    sim.gold = 0;
    sim.runElapsedMs = 0;
    sim.enemiesDefeated = 0;
    sim.maxCombo = 0;
    sim.totalRoomsVisited = 1;
    sim.trophyLifted = false;
    sim.trophyCelebrateMs = 0;
    setInspectedWeaponIdx(null);
    setVictoryCertificate(null);
    sim.maxSummonSlots = 2;
    sim.minionTrackRange = 210;
    sim.whipSpeedBuffMs = 0;
    sim.whipCritBonusMs = 0;
    sim.whipCritBonus = 0;
    sim.critChance = 0.08;
    sim.totalChestsOpened = 0;
    sim.comboCount = 0;
    sim.comboTimerMs = 0;
    sim.comboRankPopSeq = 0;
    sim.comboMilestoneReached = 0;
    sim.comboCallout = null;
    sim.perfectDodgeSlowMoMs = 0;
    sim.perfectDodgeCooldownMs = 0;
    sim.perfectDodgeCounterMs = 0;
    sim.perfectDodgeRings = [];
    sim.impactFlashRings = [];
    sim.bossKillSlowMoMs = 0;
    sim.bossShockwaves = [];
    sim.bossPhaseCutIn = null;
    sim.secretBanner = null;
    sim.synergyBanner = null;
    sim.lastFinisherCritAt = 0;
    sim.minions = [];
    sim.hiredMercenary = null;
    sim.clearChestsByRoom = {};
    sim.pedestalOffersByRoom = {};
    sim.clearedCombatRooms.clear();
    sim.killedEnemyIds.clear();
    sim.enemyRemainingHp = {};
    sim.bossFightElapsedByRoom = {};
    sim.brokenDestructibleIds.clear();
    setRoomsWithUnopenedChest([]);
    clearAllInputs();

    if (clsId === 'summoner') {
      const staffId = cls.secondaryStarterWeaponId ?? 'finchStaff';
      const starterW = getFurryWeaponDef(staffId);
      sim.minions.push({
        id: `m_${nextEntityUid++}`,
        kind: starterW.minionKind ?? 'finch',
        x: 130,
        y: 560,
        vx: 0,
        vy: 0,
        angle: 0,
        slotCost: 1,
        damage: starterW.damage,
        attackCdMs: 0,
        state: 'idle',
        dashTimerMs: 0,
        trail: [],
        hueOffset: 0,
        colorA: starterW.minionColorA,
        colorB: starterW.minionColorB,
        burn: starterW.burn,
        speciesSkin: resolveMinionSpeciesSkin(starterW),
        weaponId: starterW.id,
        createdAt: performance.now(),
      });
    }

    loadFloor(1, 1);
    setHud({
      hp: startMaxHp,
      maxHp: startMaxHp,
      shields: startShields,
      soul: 60,
      gold: 0,
      bossHp: 0,
      bossMaxHp: 0,
      bossTitle: '',
      bossCombatBadge: '',
      bossPhase: 1,
      bossShieldHp: 0,
      bossShieldMaxHp: 0,
      bossStaggered: false,
      summonSlotsUsed: clsId === 'summoner' ? 1 : 0,
      maxSummonSlots: 2,
      totalChests: 0,
      critPct: Math.min(100, Math.round((sim.critChance + runBonuses.bonusCritChance) * 100)),
      combo: 0,
      comboTimerPct: 0,
      comboPopSeq: 0,
    });
    if (runBonuses.mealName) {
      const perksParts: string[] = [];
      if (runBonuses.bonusMaxHp > 0 && bRules.maxHpCap === null) perksParts.push(`+${runBonuses.bonusMaxHp} 生命上限`);
      if (startShields > 0) perksParts.push(`+${startShields} 星穹护盾`);
      if (runBonuses.bonusCritChance > 0) perksParts.push(`+${Math.round(runBonuses.bonusCritChance * 100)}% 暴击`);
      if (runBonuses.bonusDamageMult > 1) perksParts.push(`+${Math.round((runBonuses.bonusDamageMult - 1) * 100)}% 攻击`);
      if (runBonuses.bonusGoldMult > 1) perksParts.push(`+${Math.round((runBonuses.bonusGoldMult - 1) * 100)}% 金币`);
      if (runBonuses.bonusDashCdMult < 1) perksParts.push(`-${Math.round((1 - runBonuses.bonusDashCdMult) * 100)}% 冲刺CD`);
      showLootBanner(
        `行前便当生效 · ${runBonuses.mealName}`,
        perksParts.length > 0 ? perksParts.join(' · ') : '城镇与料理增益已全额加载！'
      );
    }
  };

  const startParkourChallenge = (clsId: FurryClassId, preserveSavedRun = false) => {
    if (!preserveSavedRun) {
      setActiveBindings([]);
      activeBindingsRef.current = [];
    }
    const cls = getFurryClassDef(clsId);
    const starterInv: FurryWeaponId[] = cls.secondaryStarterWeaponId
      ? [cls.starterWeaponId, cls.secondaryStarterWeaponId]
      : [cls.starterWeaponId];
    const pkMap = generateParkourDungeon();
    const startRoom = pkMap.rooms[pkMap.startRoomId];
    const startX = startRoom.bench ? startRoom.bench.x + 24 : 110;
    const startY = startRoom.bench ? startRoom.bench.y : startRoom.height - 48;

    const freshProg: FloorProgress = {
      visited: [pkMap.startRoomId],
      openedChests: [],
      usedEvents: [],
      cutscenesSeen: [],
      clearedBossRooms: [],
    };

    setIsParkourMode(true);
    isParkourModeRef.current = true;
    setTrainingMode(false);
    trainingModeRef.current = false;
    setTrainingPickerOpen(false);
    trainingPickerOpenRef.current = false;
    dpsTrackerRef.current = { events: [], maxHit: 0, totalDmg: 0, hits: 0 };
    setDpsStats({ dps: 0, maxHit: 0, totalDmg: 0, hits: 0 });
    bossRushRef.current = { active: false, round: 0, totalRounds: 5 };
    hallOfGodsRef.current = { active: false, biomeId: '', startedAtMs: 0 };
    bossRushClearedRef.current = false;
    setBossRushInfo({ active: false, round: 0, totalRounds: 5, cleared: false, totalHoneyEarned: 0 });
    setBossPostDraft(null);
    bossPostDraftRef.current = null;
    resetEndlessTower();
    if (!preserveSavedRun) {
      parkourRewardClaimedFloorCodeRef.current = null;
      setOwnedRelics([]);
      ownedRelicsRef.current = [];
      activeSynergyProfilesRef.current = [];
      setRelicDraftChoices(null);
      relicDraftRef.current = null;
      phoenixUsedRef.current = false;
      savedRunRef.current = null;
      setSavedFloorCode(null);
      setTrialWeaponIds([]);
      trialWeaponIdsRef.current = [];
      setInventory(starterInv);
      inventoryRef.current = starterInv;
      setWeaponUpgrades({});
      upgradesRef.current = {};
      setTalents(INITIAL_RUN_TALENTS);
      talentsRef.current = INITIAL_RUN_TALENTS;
      setActiveSlot(0);
      activeSlotRef.current = 0;
    }
    setSelectedClass(clsId);
    classRef.current = clsId;
    showClassSelectRef.current = false;
    setShowInstructor(false);
    setFloorMap(pkMap);
    floorMapRef.current = pkMap;
    setFloorProgress(freshProg);
    floorProgressRef.current = freshProg;
    setPopup(null);
    popupRef.current = null;
    setLootToast(null);
    setMapExpanded(false);

    const sim = simRef.current;
    resetTransientFloorAndRunState(sim);
    if (!preserveSavedRun) {
      runBonusesRef.current = { ...DEFAULT_RUN_BONUSES };
    }
    sim.maxHp = 8;
    sim.hp = 8;
    sim.shieldCharges = 0;
    sim.soul = 100;
    sim.gold = 0;
    sim.maxSummonSlots = 2;
    sim.minionTrackRange = 210;
    sim.comboCount = 0;
    sim.comboTimerMs = 0;
    sim.comboRankPopSeq = 0;
    sim.comboMilestoneReached = 0;
    sim.comboCallout = null;
    sim.perfectDodgeSlowMoMs = 0;
    sim.perfectDodgeCooldownMs = 0;
    sim.perfectDodgeCounterMs = 0;
    sim.perfectDodgeRings = [];
    sim.impactFlashRings = [];
    sim.bossKillSlowMoMs = 0;
    sim.bossShockwaves = [];
    sim.bossPhaseCutIn = null;
    sim.secretBanner = null;
    sim.synergyBanner = null;
    sim.lastFinisherCritAt = 0;
    sim.minions = [];
    sim.hiredMercenary = null;
    sim.clearChestsByRoom = {};
    sim.pedestalOffersByRoom = {};
    sim.clearedCombatRooms.clear();
    sim.killedEnemyIds.clear();
    sim.enemyRemainingHp = {};
    sim.bossFightElapsedByRoom = {};
    sim.brokenDestructibleIds.clear();
    setRoomsWithUnopenedChest([]);
    sim.checkpointRoom = pkMap.startRoomId;
    sim.checkpointX = startX;
    sim.checkpointY = startY;
    clearAllInputs();

    enterRoom(pkMap.startRoomId, startX, startY, 0, 0, pkMap, freshProg);
    setHud({
      hp: 8,
      maxHp: 8,
      shields: 0,
      soul: 100,
      gold: 0,
      bossHp: 0,
      bossMaxHp: 0,
      bossTitle: '',
      bossCombatBadge: '',
      bossPhase: 1,
      bossShieldHp: 0,
      bossShieldMaxHp: 0,
      bossStaggered: false,
      summonSlotsUsed: 0,
      maxSummonSlots: 2,
      totalChests: 0,
      critPct: 10,
      combo: 0,
      comboTimerPct: 0,
      comboPopSeq: 0,
    });
  };

  const rollBossRushBiomes5 = (): BiomeDef[] => {
    const pickUnique = (pool: BiomeDef[], count: number, used: Set<string>): BiomeDef[] => {
      const avail = pool.filter((b) => !used.has(b.id));
      for (let i = avail.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [avail[i], avail[j]] = [avail[j], avail[i]];
      }
      const picked = avail.slice(0, count);
      for (const b of picked) used.add(b.id);
      return picked;
    };
    const used = new Set<string>();
    const s1 = pickUnique(getStageBiomes(1), 2, used);
    const s2 = pickUnique(getStageBiomes(2), 2, used);
    const s3 = pickUnique(getStageBiomes(3), 1, used);
    const list = [...s1, ...s2, ...s3];
    if (list.length < BOSS_RUSH_TOTAL_ROUNDS) {
      list.push(...pickUnique(DUNGEON_BIOMES, BOSS_RUSH_TOTAL_ROUNDS - list.length, used));
    }
    return list.slice(0, BOSS_RUSH_TOTAL_ROUNDS);
  };

  const openBossPostDraft = (opts: {
    source: 'boss_rush' | 'roguelike';
    bossName: string;
    round?: number;
    totalRounds?: number;
    honeyEarned?: number;
    queueRelicDraft?: boolean;
  }) => {
    const clsId = classRef.current;
    const bRules = getBindingRules();
    const vitalitySealed = bRules.isRadiant || (bRules.maxHpCap !== null && bRules.noHeal);
    const vitalityFullHpShell =
      bRules.maxHpCap !== null &&
      !bRules.noHeal &&
      simRef.current.maxHp >= bRules.maxHpCap &&
      simRef.current.hp >= simRef.current.maxHp;

    // 1) Talent 3-Choice: Slot 0 is ALWAYS class-exclusive mastery ('summonMastery') when not yet maxed!
    const curTalents = talentsRef.current;
    const canPickTalent = (k: TalentKey): boolean => {
      if ((vitalitySealed || vitalityFullHpShell) && k === 'vitality') return false;
      return (curTalents[k] ?? 0) < getTalentMaxLevel(k);
    };
    const uniPool = [...UNIVERSAL_TALENT_KEYS].filter(canPickTalent);
    for (let i = uniPool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [uniPool[i], uniPool[j]] = [uniPool[j], uniPool[i]];
    }
    const talentChoices: TalentKey[] = canPickTalent('summonMastery')
      ? ['summonMastery', ...uniPool.slice(0, 2)]
      : uniPool.slice(0, 3);

    // 2) Weapon 3-Choice: Slot 0 is ALWAYS a Legendary (金武) for current class!
    const clsWeapons = getClassWeapons(clsId);
    const ownedSet = new Set<FurryWeaponId>(inventoryRef.current);
    const shuffleCopy = <T,>(arr: T[]): T[] => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };
    const unownedLeg = shuffleCopy(clsWeapons.filter((w) => w.rarity === 'legendary' && !ownedSet.has(w.id)));
    const allLeg = shuffleCopy(clsWeapons.filter((w) => w.rarity === 'legendary'));
    const guaranteedLeg = unownedLeg[0] ?? allLeg[0] ?? clsWeapons[0];

    const usedW = new Set<FurryWeaponId>(guaranteedLeg ? [guaranteedLeg.id] : []);
    const otherCandidates = [
      ...shuffleCopy(clsWeapons.filter((w) => w.rarity === 'epic' && !ownedSet.has(w.id) && !usedW.has(w.id))),
      ...shuffleCopy(clsWeapons.filter((w) => w.rarity === 'fine' && !ownedSet.has(w.id) && !usedW.has(w.id))),
      ...shuffleCopy(clsWeapons.filter((w) => w.rarity === 'legendary' && !ownedSet.has(w.id) && !usedW.has(w.id))),
      ...shuffleCopy(clsWeapons.filter((w) => (w.rarity === 'epic' || w.rarity === 'fine') && !usedW.has(w.id))),
      ...shuffleCopy(clsWeapons.filter((w) => !usedW.has(w.id))),
    ];
    const weaponChoices: FurryWeaponDef[] = guaranteedLeg ? [guaranteedLeg] : [];
    for (const w of otherCandidates) {
      if (weaponChoices.length >= 3) break;
      if (usedW.has(w.id)) continue;
      usedW.add(w.id);
      weaponChoices.push(w);
    }

    // Smart default replacement slot: weakest rarity in current 6-slot bar so we never accidentally overwrite a Legendary!
    const rarityScore: Record<WeaponRarity, number> = { common: 0, fine: 1, epic: 2, legendary: 3 };
    let defaultReplaceIdx = activeSlotRef.current;
    const curInv = inventoryRef.current;
    const draftInitTrialSet = new Set(trialWeaponIdsRef.current);
    const curPermCount = curInv.filter((id) => !draftInitTrialSet.has(id)).length;
    if (curPermCount >= 6) {
      let bestScore = Infinity;
      for (let idx = 0; idx < curInv.length; idx++) {
        if (draftInitTrialSet.has(curInv[idx])) continue;
        const sc = rarityScore[getFurryWeaponDef(curInv[idx]).rarity];
        if (sc < bestScore) {
          bestScore = sc;
          defaultReplaceIdx = idx;
        }
      }
    }

    const nextDraft = {
      source: opts.source,
      bossName: opts.bossName,
      round: opts.round,
      totalRounds: opts.totalRounds,
      honeyEarned: opts.honeyEarned,
      queueRelicDraft: opts.queueRelicDraft,
      talentChoices,
      weaponChoices,
      talentPicked: null,
      weaponPicked: null,
      replaceSlotIdx: defaultReplaceIdx,
    };
    bossPostDraftRef.current = nextDraft;
    setBossPostDraft(nextDraft);
  };

  const sealArenaPlatforms = (rawRoom: RoguelikeRoomDef): DungeonPlatform[] => {
    const arenaW = rawRoom.width;
    const arenaH = rawRoom.height;
    const floorY = arenaH - 48;
    // Keep varied interior platforms from the generated arena and seal all 4 perimeter walls cleanly
    const interiorPlatforms: DungeonPlatform[] = rawRoom.platforms.filter(
      (p) => p.y > 4 && p.y < floorY - 2 && p.x > 2 && p.x + p.w < arenaW - 2
    );
    return [
      { x: 0, y: 0, w: arenaW, h: 24 },
      { x: 0, y: floorY, w: arenaW, h: 48 },
      { x: 0, y: 0, w: 28, h: arenaH },
      { x: arenaW - 28, y: 0, w: 28, h: arenaH },
      ...interiorPlatforms,
    ];
  };

  const loadBossRushRound = (round: number) => {
    const clampedRound = Math.max(1, Math.min(BOSS_RUSH_TOTAL_ROUNDS, round));
    const stage: DungeonStage = clampedRound <= 2 ? 1 : clampedRound <= 4 ? 2 : 3;
    if (bossRushBiomesRef.current.length < BOSS_RUSH_TOTAL_ROUNDS) {
      bossRushBiomesRef.current = rollBossRushBiomes5();
    }
    const biome = bossRushBiomesRef.current[clampedRound - 1] ?? runBiomesRef.current[stage];
    const rawMap = generateFloorMap(stage, 5, undefined, biome);
    const rawBossRoom =
      rawMap.rooms[rawMap.bossOrPortalRoomId] ??
      rawMap.roomList.find((r) => r.kind === 'boss') ??
      rawMap.rooms[rawMap.startRoomId];

    const arenaRoom: RoguelikeRoomDef = {
      ...rawBossRoom,
      platforms: sealArenaPlatforms(rawBossRoom),
      exits: {},
      connections: {},
      portal: undefined,
      chests: [],
    };
    const rushMap: FloorMap = {
      ...rawMap,
      floorCode: `BOSS ${clampedRound}/${BOSS_RUSH_TOTAL_ROUNDS}`,
      startRoomId: arenaRoom.id,
      bossOrPortalRoomId: arenaRoom.id,
      rooms: { [arenaRoom.id]: arenaRoom },
      roomList: [arenaRoom],
    };

    const spawnX = 160;
    const spawnY = arenaRoom.height - 48;
    const freshProg: FloorProgress = {
      visited: [arenaRoom.id],
      openedChests: [],
      usedEvents: [],
      cutscenesSeen: [],
      clearedBossRooms: [],
    };

    bossRushRef.current = { active: true, round: clampedRound, totalRounds: BOSS_RUSH_TOTAL_ROUNDS };
    bossRushClearedRef.current = false;
    setBossRushInfo((prev) => ({
      ...prev,
      active: true,
      round: clampedRound,
      totalRounds: BOSS_RUSH_TOTAL_ROUNDS,
      cleared: false,
    }));
    setFloorMap(rushMap);
    floorMapRef.current = rushMap;
    setFloorProgress(freshProg);
    floorProgressRef.current = freshProg;

    const sim = simRef.current;
    resetTransientFloorAndRunState(sim);
    sim.droppedWeaponsByRoom = {};
    sim.clearChestsByRoom = {};
    sim.pedestalOffersByRoom = {};
    sim.clearedCombatRooms.clear();
    sim.killedEnemyIds.clear();
    sim.enemyRemainingHp = {};
    sim.bossFightElapsedByRoom = {};
    sim.brokenDestructibleIds.clear();
    setRoomsWithUnopenedChest([]);
    sim.checkpointRoom = arenaRoom.id;
    sim.checkpointX = spawnX;
    sim.checkpointY = spawnY;
    sim.arrivalBeamMs = 520;
    enterRoom(arenaRoom.id, spawnX, spawnY, 0, 0, rushMap, freshProg);
  };

  const advanceBossRushNextRound = () => {
    const curRound = bossRushRef.current.round;
    if (!bossRushRef.current.active || curRound >= BOSS_RUSH_TOTAL_ROUNDS) return;
    const nextRound = curRound + 1;
    const nextStage: DungeonStage = nextRound <= 2 ? 1 : nextRound <= 4 ? 2 : 3;
    const nextBiome = bossRushBiomesRef.current[nextRound - 1] ?? runBiomesRef.current[nextStage];
    triggerFloorTransition({
      headline: `进入第 ${nextRound}/${BOSS_RUSH_TOTAL_ROUNDS} 战 · BOSS RUSH`,
      fromCode: `BOSS ${curRound}/${BOSS_RUSH_TOTAL_ROUNDS}`,
      toCode: `BOSS ${nextRound}/${BOSS_RUSH_TOTAL_ROUNDS}`,
      toTitle: `✦ ${nextBiome.name}`,
      toSubtitle:
        nextRound === BOSS_RUSH_TOTAL_ROUNDS
          ? '最终首领圣殿 · 终局决战！'
          : `第 ${nextRound} 位随机首领圣殿 · 迎战强敌！`,
      accentHex: '#f59e0b',
      onSwap: () => loadBossRushRound(nextRound),
    });
  };

  const startBossRush = (clsId: FurryClassId, bindingsArg?: DungeonBindingId[]) => {
    const nextBindings = normalizeBindings(bindingsArg ?? activeBindingsRef.current);
    setActiveBindings(nextBindings);
    activeBindingsRef.current = nextBindings;
    const bRules = resolveBindingRules(nextBindings);
    const runBonuses = consumeAndResolveRunBonuses(true);
    runBonusesRef.current = runBonuses;
    const cls = getFurryClassDef(clsId);
    const startMaxHp = bRules.maxHpCap ?? 6 + (cls.maxHpBonus ?? 0) + runBonuses.bonusMaxHp;
    const startShields = bRules.isRadiant ? 0 : runBonuses.bonusShields;
    const starterInv: FurryWeaponId[] =
      bRules.lockStarterWeapon && clsId !== 'summoner'
        ? [cls.starterWeaponId]
        : cls.secondaryStarterWeaponId
          ? [cls.starterWeaponId, cls.secondaryStarterWeaponId]
          : [cls.starterWeaponId];
    const clsWeapons = getClassWeapons(clsId);
    const pickRandomUnique = (pool: FurryWeaponDef[], count: number, exclude: Set<FurryWeaponId>): FurryWeaponDef[] => {
      const avail = pool.filter((w) => !exclude.has(w.id));
      for (let i = avail.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [avail[i], avail[j]] = [avail[j], avail[i]];
      }
      const picked = avail.slice(0, count);
      for (const w of picked) exclude.add(w.id);
      return picked;
    };

    let rushInv: FurryWeaponId[];
    let bonusLegendary: FurryWeaponDef | null = null;
    let bonusEpics: FurryWeaponDef[] = [];
    let bonusFines: FurryWeaponDef[] = [];

    if (bRules.lockStarterWeapon) {
      rushInv = [...starterInv];
    } else {
      // Boss Rush 满配 6 槽战备：1 白武 + 2 蓝武 + 2 紫武 + 1 金武（默认手持金武！）
      const used = new Set<FurryWeaponId>();
      const starterDef = getFurryWeaponDef(cls.starterWeaponId);
      const commonPick =
        starterDef.rarity === 'common'
          ? [starterDef]
          : pickRandomUnique(
              clsWeapons.filter((w) => w.rarity === 'common'),
              1,
              used
            );
      for (const w of commonPick) used.add(w.id);
      bonusFines = pickRandomUnique(
        clsWeapons.filter((w) => w.rarity === 'fine'),
        2,
        used
      );
      bonusEpics = pickRandomUnique(
        clsWeapons.filter((w) => w.rarity === 'epic'),
        2,
        used
      );
      const legPicks = pickRandomUnique(
        clsWeapons.filter((w) => w.rarity === 'legendary'),
        1,
        used
      );
      bonusLegendary = legPicks[0] ?? null;
      rushInv = [
        ...commonPick.map((w) => w.id),
        ...bonusFines.map((w) => w.id),
        ...bonusEpics.map((w) => w.id),
        ...legPicks.map((w) => w.id),
      ];
    }

    setIsParkourMode(false);
    isParkourModeRef.current = false;
    setTrainingMode(false);
    trainingModeRef.current = false;
    setTrainingPickerOpen(false);
    trainingPickerOpenRef.current = false;
    dpsTrackerRef.current = { events: [], maxHit: 0, totalDmg: 0, hits: 0 };
    setDpsStats({ dps: 0, maxHit: 0, totalDmg: 0, hits: 0 });
    savedRunRef.current = null;
    setSavedFloorCode(null);
    setTrialWeaponIds([]);
    trialWeaponIdsRef.current = [];
    setOwnedRelics([]);
    ownedRelicsRef.current = [];
    activeSynergyProfilesRef.current = [];
    setRelicDraftChoices(null);
    relicDraftRef.current = null;
    setBossPostDraft(null);
    bossPostDraftRef.current = null;
    phoenixUsedRef.current = false;

    // Pick 5 distinct biomes (2× Stage 1, 2× Stage 2, 1× Stage 3 Finale)
    runBiomesRef.current = rollRunBiomes();
    bossRushBiomesRef.current = rollBossRushBiomes5();
    resetEndlessTower();
    hallOfGodsRef.current = { active: false, biomeId: '', startedAtMs: 0 };
    bossRushRef.current = { active: true, round: 1, totalRounds: BOSS_RUSH_TOTAL_ROUNDS };
    bossRushClearedRef.current = false;
    setBossRushInfo({ active: true, round: 1, totalRounds: BOSS_RUSH_TOTAL_ROUNDS, cleared: false, totalHoneyEarned: 0 });

    setSelectedClass(clsId);
    classRef.current = clsId;
    showClassSelectRef.current = false;
    setInventory(rushInv);
    inventoryRef.current = rushInv;
    setWeaponUpgrades({});
    upgradesRef.current = {};
    setTalents(INITIAL_RUN_TALENTS);
    talentsRef.current = INITIAL_RUN_TALENTS;
    setShowInstructor(false);
    const equipIdx = rushInv.length - 1;
    setActiveSlot(equipIdx);
    activeSlotRef.current = equipIdx;
    setPopup(null);
    popupRef.current = null;
    setLootToast(null);
    setMapExpanded(false);

    const sim = simRef.current;
    resetTransientFloorAndRunState(sim);
    sim.runElapsedMs = 0;
    sim.maxHp = startMaxHp;
    sim.hp = startMaxHp;
    sim.shieldCharges = startShields;
    sim.soul = Math.min(bRules.maxSoulCap, 100);
    sim.gold = 0;
    sim.maxSummonSlots = clsId === 'summoner' ? 4 : 2;
    sim.minionTrackRange = 260;
    sim.whipSpeedBuffMs = 0;
    sim.whipCritBonusMs = 0;
    sim.whipCritBonus = 0;
    sim.critChance = 0.1;
    sim.totalChestsOpened = 0;
    sim.comboCount = 0;
    sim.comboTimerMs = 0;
    sim.comboRankPopSeq = 0;
    sim.comboMilestoneReached = 0;
    sim.comboCallout = null;
    sim.perfectDodgeSlowMoMs = 0;
    sim.perfectDodgeCooldownMs = 0;
    sim.perfectDodgeCounterMs = 0;
    sim.perfectDodgeRings = [];
    sim.impactFlashRings = [];
    sim.bossKillSlowMoMs = 0;
    sim.bossShockwaves = [];
    sim.bossPhaseCutIn = null;
    sim.secretBanner = null;
    sim.synergyBanner = null;
    sim.lastFinisherCritAt = 0;
    sim.minions = [];
    sim.hiredMercenary = null;
    clearAllInputs();

    if (clsId === 'summoner') {
      const staffId = cls.secondaryStarterWeaponId ?? 'finchStaff';
      const starterW = getFurryWeaponDef(staffId);
      sim.minions.push({
        id: `m_${nextEntityUid++}`,
        kind: starterW.minionKind ?? 'finch',
        x: 130,
        y: 560,
        vx: 0,
        vy: 0,
        angle: 0,
        slotCost: 1,
        damage: starterW.damage,
        attackCdMs: 0,
        state: 'idle',
        dashTimerMs: 0,
        trail: [],
        hueOffset: 0,
        colorA: starterW.minionColorA,
        colorB: starterW.minionColorB,
        burn: starterW.burn,
        speciesSkin: resolveMinionSpeciesSkin(starterW),
        weaponId: starterW.id,
        createdAt: performance.now(),
      });
    }

    loadBossRushRound(1);
    setHud({
      hp: startMaxHp,
      maxHp: startMaxHp,
      shields: startShields,
      soul: sim.soul,
      gold: 0,
      bossHp: 0,
      bossMaxHp: 0,
      bossTitle: '',
      bossCombatBadge: '',
      bossPhase: 1,
      bossShieldHp: 0,
      bossShieldMaxHp: 0,
      bossStaggered: false,
      summonSlotsUsed: clsId === 'summoner' ? 1 : 0,
      maxSummonSlots: sim.maxSummonSlots,
      totalChests: 0,
      critPct: Math.min(100, Math.round((sim.critChance + runBonuses.bonusCritChance) * 100)),
      combo: 0,
      comboTimerPct: 0,
      comboPopSeq: 0,
    });
    showLootBanner(
      `Boss 车轮战 · 第 1/${BOSS_RUSH_TOTAL_ROUNDS} 战开启！`,
      bRules.lockStarterWeapon
        ? `锈刃之锁生效：仅携初始武器连战 ${BOSS_RUSH_TOTAL_ROUNDS} 位首领！`
        : `已配发满槽战备（1金·2紫·2蓝·1白）：${bonusLegendary ? bonusLegendary.name : ''}${bonusEpics.length > 0 ? ` + ${bonusEpics.map((w) => w.name).join('、')}` : ''}${bonusFines.length > 0 ? ` + 2蓝1白` : ''}（按 1-${rushInv.length} 自由切换）`,
      bonusLegendary ?? bonusEpics[0] ?? bonusFines[0] ?? undefined
    );
  };

  const startHallOfGodsDuel = (
    clsId: FurryClassId,
    biomeId: string,
    bindingsArg?: DungeonBindingId[],
    retry?: DuelSetup
  ) => {
    hallOfGodsOpenRef.current = false;
    setHallOfGodsOpen(false);
    if (
      !retry &&
      !hallOfGodsRef.current.active &&
      floorMapRef.current.floorCode !== '众神殿堂'
    ) {
      persistRunFnRef.current(false);
    }
    const biome = resolveHallOfGodsBiome(biomeId) ?? getBiomeById('forest');
    const nextBindings = normalizeBindings(bindingsArg ?? activeBindingsRef.current);
    setActiveBindings(nextBindings);
    activeBindingsRef.current = nextBindings;
    const bRules = resolveBindingRules(nextBindings);
    const runBonuses = retry ? runBonusesRef.current : consumeAndResolveRunBonuses(false);
    runBonusesRef.current = runBonuses;
    const cls = getFurryClassDef(clsId);
    const startMaxHp = bRules.maxHpCap ?? 6 + (cls.maxHpBonus ?? 0) + runBonuses.bonusMaxHp;
    const startShields = bRules.isRadiant ? 0 : runBonuses.bonusShields;
    const starterInv: FurryWeaponId[] =
      bRules.lockStarterWeapon && clsId !== 'summoner'
        ? [cls.starterWeaponId]
        : cls.secondaryStarterWeaponId
          ? [cls.starterWeaponId, cls.secondaryStarterWeaponId]
          : [cls.starterWeaponId];
    const duelInv = [...(retry?.inventory ?? starterInv)];
    if (!retry && !bRules.lockStarterWeapon) {
      const clsWeapons = getClassWeapons(clsId);
      for (const rarity of ['fine', 'epic'] as const) {
        const pool = clsWeapons.filter((w) => w.rarity === rarity && !duelInv.includes(w.id));
        if (pool.length) duelInv.push(pool[Math.floor(Math.random() * pool.length)].id);
      }
    }

    setIsParkourMode(false);
    isParkourModeRef.current = false;
    setTrainingMode(false);
    trainingModeRef.current = false;
    setTrainingPickerOpen(false);
    trainingPickerOpenRef.current = false;
    dpsTrackerRef.current = { events: [], maxHit: 0, totalDmg: 0, hits: 0 };
    setDpsStats({ dps: 0, maxHit: 0, totalDmg: 0, hits: 0 });
    bossRushRef.current = { active: false, round: 0, totalRounds: 5 };
    bossRushClearedRef.current = false;
    setBossRushInfo({ active: false, round: 0, totalRounds: 5, cleared: false, totalHoneyEarned: 0 });
    setBossPostDraft(null);
    bossPostDraftRef.current = null;
    resetEndlessTower();
    setOwnedRelics([]);
    ownedRelicsRef.current = [];
    activeSynergyProfilesRef.current = [];
    setRelicDraftChoices(null);
    relicDraftRef.current = null;
    phoenixUsedRef.current = false;
    savedRunRef.current = null;
    setSavedFloorCode(null);
    setTrialWeaponIds([]);
    trialWeaponIdsRef.current = [];

    const rawMap = generateFloorMap(biome.stage, 5, retry?.seed, biome);
    const rawBossRoom =
      rawMap.rooms[rawMap.bossOrPortalRoomId] ??
      rawMap.roomList.find((r) => r.kind === 'boss') ??
      rawMap.rooms[rawMap.startRoomId];
    const arenaRoom: RoguelikeRoomDef = {
      ...rawBossRoom,
      platforms: sealArenaPlatforms(rawBossRoom),
      exits: {},
      connections: {},
      portal: undefined,
      chests: [],
    };
    const duelMap: FloorMap = {
      ...rawMap,
      floorCode: `众神殿堂`,
      startRoomId: arenaRoom.id,
      bossOrPortalRoomId: arenaRoom.id,
      rooms: { [arenaRoom.id]: arenaRoom },
      roomList: [arenaRoom],
    };
    const freshProg: FloorProgress = {
      visited: [arenaRoom.id],
      openedChests: [],
      usedEvents: [],
      cutscenesSeen: [],
      clearedBossRooms: [],
    };

    hallOfGodsRef.current = {
      active: true, biomeId: biome.id, startedAtMs: performance.now(),
      setup: { seed: rawMap.seed, inventory: [...duelInv] },
    };
    recordHallOfGodsAttempt(biome.id);

    setSelectedClass(clsId);
    classRef.current = clsId;
    showClassSelectRef.current = false;
    setInventory(duelInv);
    inventoryRef.current = duelInv;
    setWeaponUpgrades({});
    upgradesRef.current = {};
    setTalents(INITIAL_RUN_TALENTS);
    talentsRef.current = INITIAL_RUN_TALENTS;
    setShowInstructor(false);
    const equipIdx = duelInv.length - 1;
    setActiveSlot(equipIdx);
    activeSlotRef.current = equipIdx;
    setFloorMap(duelMap);
    floorMapRef.current = duelMap;
    setFloorProgress(freshProg);
    floorProgressRef.current = freshProg;
    setPopup(null);
    popupRef.current = null;
    setLootToast(null);
    setMapExpanded(false);

    const sim = simRef.current;
    resetTransientFloorAndRunState(sim);
    sim.runElapsedMs = 0;
    sim.bossFightStartedAtMs = performance.now();
    sim.bossFightElapsedMs = 0;
    sim.maxHp = startMaxHp;
    sim.hp = startMaxHp;
    sim.shieldCharges = startShields;
    sim.soul = Math.min(bRules.maxSoulCap, 100);
    sim.gold = 0;
    sim.maxSummonSlots = clsId === 'summoner' ? 4 : 2;
    sim.minionTrackRange = 280;
    sim.critChance = 0.1;
    sim.comboCount = 0;
    sim.comboTimerMs = 0;
    sim.comboMilestoneReached = 0;
    sim.comboCallout = null;
    sim.bossPhaseCutIn = null;
    sim.secretBanner = null;
    sim.synergyBanner = null;
    sim.impactFlashRings = [];
    sim.minions = [];
    sim.hiredMercenary = null;
    sim.droppedWeaponsByRoom = {};
    sim.clearChestsByRoom = {};
    sim.pedestalOffersByRoom = {};
    sim.clearedCombatRooms.clear();
    sim.killedEnemyIds.clear();
    sim.enemyRemainingHp = {};
    sim.bossFightElapsedByRoom = {};
    sim.brokenDestructibleIds.clear();
    clearAllInputs();

    if (clsId === 'summoner') {
      const staffId = cls.secondaryStarterWeaponId ?? 'finchStaff';
      const starterW = getFurryWeaponDef(staffId);
      sim.minions.push({
        id: `m_${nextEntityUid++}`,
        kind: starterW.minionKind ?? 'finch',
        x: 130,
        y: arenaRoom.height - 60,
        vx: 0,
        vy: 0,
        angle: 0,
        slotCost: 1,
        damage: starterW.damage,
        attackCdMs: 0,
        state: 'idle',
        dashTimerMs: 0,
        trail: [],
        hueOffset: 0,
        colorA: starterW.minionColorA,
        colorB: starterW.minionColorB,
        burn: starterW.burn,
        speciesSkin: resolveMinionSpeciesSkin(starterW),
        weaponId: starterW.id,
        createdAt: performance.now(),
      });
    }

    const spawnX = 160;
    const spawnY = arenaRoom.height - 48;
    sim.checkpointRoom = arenaRoom.id;
    sim.checkpointX = spawnX;
    sim.checkpointY = spawnY;
    sim.arrivalBeamMs = 520;
    enterRoom(arenaRoom.id, spawnX, spawnY, 0, 0, duelMap, freshProg);
    setHud({
      hp: startMaxHp,
      maxHp: startMaxHp,
      shields: startShields,
      soul: sim.soul,
      gold: 0,
      bossHp: 0,
      bossMaxHp: 0,
      bossTitle: '',
      bossCombatBadge: '',
      bossPhase: 1,
      bossShieldHp: 0,
      bossShieldMaxHp: 0,
      bossStaggered: false,
      summonSlotsUsed: clsId === 'summoner' ? 1 : 0,
      maxSummonSlots: sim.maxSummonSlots,
      totalChests: 0,
      critPct: Math.min(100, Math.round((sim.critChance + runBonuses.bonusCritChance) * 100)),
      combo: 0,
      comboTimerPct: 0,
      comboPopSeq: 0,
    });
    showLootBanner(
      `众神殿堂单挑 · ${duelMap.stageBoss.name}`,
      `${bRules.isRadiant ? '辐辉 1血 无伤挑战开启！' : bRules.count > 0 ? `已启 ${bRules.count} 枚神居束缚！` : '击败首领即可点亮雕像勋章！'}`
    );
  };

  const resetEndlessTower = () => {
    const best = loadEndlessBestFloor();
    const idle: EndlessTowerState = {
      active: false,
      floor: 0,
      affixId: '',
      affixName: '',
      affixDesc: '',
      bestFloor: best,
    };
    endlessTowerRef.current = idle;
    setEndlessTowerInfo(idle);
    setEndlessIntermission(null);
    endlessIntermissionRef.current = null;
    setEndlessGameOver(null);
    endlessGameOverRef.current = null;
    endlessTotalHoneyRef.current = 0;
    endlessSoulAccumRef.current = 0;
  };

  const loadEndlessFloor = (floorNum: number) => {
    const prevBiomeId = floorNum > 1 ? floorMapRef.current.biome.id : null;
    const biomePool = prevBiomeId
      ? DUNGEON_BIOMES.filter((b) => b.id !== prevBiomeId)
      : DUNGEON_BIOMES;
    const biome = biomePool[Math.floor(Math.random() * biomePool.length)] ?? DUNGEON_BIOMES[0];

    const isBossFloor = floorNum % 3 === 0;
    const bossSurgeAffix = ENDLESS_AFFIXES.find((a) => a.id === 'boss_surge')!;
    let chosenAffix: EndlessAffixDef;
    if (isBossFloor) {
      chosenAffix = bossSurgeAffix;
    } else {
      const regularAffixes = ENDLESS_AFFIXES.filter((a) => a.id !== 'boss_surge');
      const prevAffixId = floorNum > 1 ? endlessTowerRef.current.affixId : '';
      const freshAffixes = regularAffixes.filter((a) => a.id !== prevAffixId);
      const pool = freshAffixes.length > 0 ? freshAffixes : regularAffixes;
      chosenAffix = pool[Math.floor(Math.random() * pool.length)];
    }

    const rawMap = generateFloorMap(1, 5, undefined, biome);
    const rawBossRoom =
      rawMap.rooms[rawMap.bossOrPortalRoomId] ??
      rawMap.roomList.find((r) => r.kind === 'boss') ??
      rawMap.rooms[rawMap.startRoomId];

    const arenaW = rawBossRoom.width;
    const arenaH = rawBossRoom.height;
    const floorY = arenaH - 48;
    const sealedPlatforms = sealArenaPlatforms(rawBossRoom);

    let arenaEnemies: DungeonEnemySpawn[];
    if (isBossFloor) {
      arenaEnemies = [
        {
          id: `endless_boss_f${floorNum}_${rawMap.stageBoss.id}`,
          kind: 'boss',
          x: Math.round(arenaW * 0.68),
          y: floorY - 44,
          patrolMin: 180,
          patrolMax: arenaW - 140,
          hp: 160,
        },
      ];
    } else {
      const waveCount = Math.min(8, 3 + Math.floor(floorNum / 2));
      const spanStart = 290;
      const spanEnd = Math.max(spanStart + 180, arenaW - 120);
      arenaEnemies = [];
      for (let i = 0; i < waveCount; i++) {
        const ratio = waveCount === 1 ? 0.5 : i / (waveCount - 1);
        const sx = Math.round(spanStart + ratio * (spanEnd - spanStart));
        const isAir = i % 3 === 2;
        const kind: DungeonEnemySpawn['kind'] = isAir
          ? i % 2 === 0
            ? 'mageBug'
            : 'fly'
          : i % 2 === 0
          ? 'knight'
          : 'beetle';
        arenaEnemies.push({
          id: `endless_f${floorNum}_e${i}`,
          kind,
          x: sx,
          y: isAir ? Math.max(120, floorY - 175 - (i % 2) * 55) : floorY,
          patrolMin: Math.max(110, sx - 150),
          patrolMax: Math.min(arenaW - 80, sx + 150),
          hp: 20,
        });
      }
    }

    const arenaRoom: RoguelikeRoomDef = {
      ...rawBossRoom,
      id: `endless_arena_f${floorNum}`,
      kind: isBossFloor ? 'boss' : 'combat',
      name: `✦ 无尽深渊 · 第 ${floorNum} 层 (${biome.name})`,
      subtitle: `${stripUiEmojis(chosenAffix.name)} — ${stripUiEmojis(chosenAffix.desc)}`,
      platforms: sealedPlatforms,
      spikes: [],
      sawblades: [],
      traps: [],
      checkpoints: [],
      chests: [],
      weaponPedestals: undefined,
      eventShrine: undefined,
      portal: undefined,
      bench: undefined,
      introCutscene: undefined,
      exits: {},
      connections: {},
      enemies: arenaEnemies,
    };

    const spawnFloorDepth = Math.min(15, Math.max(1, floorNum));
    const endlessMap: FloorMap = {
      ...rawMap,
      stage: Math.min(3, Math.floor((floorNum - 1) / 4) + 1) as DungeonStage,
      subFloor: (((floorNum - 1) % 5) + 1) as DungeonSubFloor,
      floorDepth: spawnFloorDepth,
      floorCode: `F${floorNum}`,
      stageName: biome.name,
      startRoomId: arenaRoom.id,
      bossOrPortalRoomId: arenaRoom.id,
      rooms: { [arenaRoom.id]: arenaRoom },
      roomList: [arenaRoom],
    };

    const spawnX = 136;
    const spawnY = floorY;
    const freshProg: FloorProgress = {
      visited: [arenaRoom.id],
      openedChests: [],
      usedEvents: [],
      cutscenesSeen: [],
      clearedBossRooms: [],
    };

    const bestFloor = Math.max(endlessTowerRef.current.bestFloor, loadEndlessBestFloor());
    const nextTowerState: EndlessTowerState = {
      active: true,
      floor: floorNum,
      affixId: chosenAffix.id,
      affixName: chosenAffix.name,
      affixDesc: chosenAffix.desc,
      bestFloor,
    };
    endlessTowerRef.current = nextTowerState;
    setEndlessTowerInfo(nextTowerState);
    setEndlessIntermission(null);
    endlessIntermissionRef.current = null;
    setEndlessGameOver(null);
    endlessGameOverRef.current = null;
    setFloorMap(endlessMap);
    floorMapRef.current = endlessMap;
    setFloorProgress(freshProg);
    floorProgressRef.current = freshProg;

    const sim = simRef.current;
    resetTransientFloorAndRunState(sim);
    sim.droppedWeaponsByRoom = {};
    sim.clearChestsByRoom = {};
    sim.pedestalOffersByRoom = {};
    sim.clearedCombatRooms.clear();
    sim.killedEnemyIds.clear();
    sim.enemyRemainingHp = {};
    sim.bossFightElapsedByRoom = {};
    sim.brokenDestructibleIds.clear();
    setRoomsWithUnopenedChest([]);
    sim.checkpointRoom = arenaRoom.id;
    sim.checkpointX = spawnX;
    sim.checkpointY = spawnY;
    sim.arrivalBeamMs = 520;

    enterRoom(arenaRoom.id, spawnX, spawnY, 0, 0, endlessMap, freshProg);

    // Apply clean Endless Tower HP scaling: 1 + (floor - 1) * 0.22 (plus +25% if armored affix!)
    const floorHpScale = 1 + (floorNum - 1) * 0.22;
    const affixHpScale = chosenAffix.id === 'armored' ? 1.25 : 1;
    const spawnStage = spawnFloorDepth <= 5 ? 1 : spawnFloorDepth <= 10 ? 2 : 3;
    const spawnSub = ((spawnFloorDepth - 1) % 5) / 4;
    const spawnStageSubNorm =
      spawnStage === 1
        ? 1.0 + spawnSub * 0.45
        : spawnStage === 2
        ? 2.1 + spawnSub * 0.9
        : 3.9 + spawnSub * 1.5;
    const spawnBossStageNorm = spawnStage === 1 ? 1 : spawnStage === 2 ? 1700 / 800 : 3000 / 800;
    for (const en of sim.enemies) {
      const baseNormalizedHp =
        en.kind === 'boss' ? en.maxHp / spawnBossStageNorm : en.maxHp / spawnStageSubNorm;
      const scaledHp = Math.max(1, Math.round(baseNormalizedHp * floorHpScale * affixHpScale));
      en.maxHp = scaledHp;
      en.hp = scaledHp;
      if (chosenAffix.id === 'armored' && en.kind !== 'boss') {
        en.isElite = true;
      }
    }
  };

  const advanceEndlessNextFloor = (nextFloor: number) => {
    if (!endlessTowerRef.current.active) return;
    const curFloor = endlessTowerRef.current.floor;
    setEndlessIntermission(null);
    endlessIntermissionRef.current = null;
    triggerFloorTransition({
      headline: `登临无尽深渊 · 第 ${nextFloor} 层`,
      fromCode: `F${curFloor}`,
      toCode: `F${nextFloor}`,
      toTitle: nextFloor % 3 === 0 ? '首领突袭层 · 生态 Boss 迎战！' : `第 ${nextFloor} 层 · 随机生态与词缀`,
      toSubtitle: `敌人生命缩放 ×${(1 + (nextFloor - 1) * 0.22).toFixed(2)} · 准备迎战！`,
      accentHex: '#8b5cf6',
      onSwap: () => loadEndlessFloor(nextFloor),
    });
  };

  const startEndlessTower = (clsId: FurryClassId, bindingsArg?: DungeonBindingId[]) => {
    const nextBindings = normalizeBindings(bindingsArg ?? activeBindingsRef.current);
    setActiveBindings(nextBindings);
    activeBindingsRef.current = nextBindings;
    const bRules = resolveBindingRules(nextBindings);
    const runBonuses = consumeAndResolveRunBonuses(true);
    runBonusesRef.current = runBonuses;
    const cls = getFurryClassDef(clsId);
    const startMaxHp = bRules.maxHpCap ?? 6 + (cls.maxHpBonus ?? 0) + runBonuses.bonusMaxHp;
    const startShields = bRules.isRadiant ? 0 : runBonuses.bonusShields;
    const starterInv: FurryWeaponId[] =
      bRules.lockStarterWeapon && clsId !== 'summoner'
        ? [cls.starterWeaponId]
        : cls.secondaryStarterWeaponId
          ? [cls.starterWeaponId, cls.secondaryStarterWeaponId]
          : [cls.starterWeaponId];
    const starterSet = new Set<FurryWeaponId>(starterInv);
    const clsWeapons = getClassWeapons(clsId);
    const rarePool = clsWeapons.filter((w) => w.rarity === 'fine' && !starterSet.has(w.id));
    const bonusRare =
      !bRules.lockStarterWeapon && rarePool.length > 0
        ? rarePool[Math.floor(Math.random() * rarePool.length)]
        : null;
    const endlessInv: FurryWeaponId[] = [...starterInv];
    if (bonusRare && !endlessInv.includes(bonusRare.id)) endlessInv.push(bonusRare.id);

    setIsParkourMode(false);
    isParkourModeRef.current = false;
    setTrainingMode(false);
    trainingModeRef.current = false;
    setTrainingPickerOpen(false);
    trainingPickerOpenRef.current = false;
    dpsTrackerRef.current = { events: [], maxHit: 0, totalDmg: 0, hits: 0 };
    setDpsStats({ dps: 0, maxHit: 0, totalDmg: 0, hits: 0 });
    bossRushRef.current = { active: false, round: 0, totalRounds: 5 };
    hallOfGodsRef.current = { active: false, biomeId: '', startedAtMs: 0 };
    bossRushClearedRef.current = false;
    setBossRushInfo({ active: false, round: 0, totalRounds: 5, cleared: false, totalHoneyEarned: 0 });
    setBossPostDraft(null);
    bossPostDraftRef.current = null;
    savedRunRef.current = null;
    setSavedFloorCode(null);
    setTrialWeaponIds([]);
    trialWeaponIdsRef.current = [];
    setOwnedRelics([]);
    ownedRelicsRef.current = [];
    activeSynergyProfilesRef.current = [];
    setRelicDraftChoices(null);
    relicDraftRef.current = null;
    phoenixUsedRef.current = false;
    endlessTotalHoneyRef.current = 0;
    endlessSoulAccumRef.current = 0;

    setSelectedClass(clsId);
    classRef.current = clsId;
    showClassSelectRef.current = false;
    setInventory(endlessInv);
    inventoryRef.current = endlessInv;
    setWeaponUpgrades({});
    upgradesRef.current = {};
    setTalents(INITIAL_RUN_TALENTS);
    talentsRef.current = INITIAL_RUN_TALENTS;
    setShowInstructor(false);
    const equipIdx = endlessInv.length - 1;
    setActiveSlot(equipIdx);
    activeSlotRef.current = equipIdx;
    setPopup(null);
    popupRef.current = null;
    setLootToast(null);
    setMapExpanded(false);

    const sim = simRef.current;
    resetTransientFloorAndRunState(sim);
    sim.runElapsedMs = 0;
    sim.maxHp = startMaxHp;
    sim.hp = startMaxHp;
    sim.shieldCharges = startShields;
    sim.soul = Math.min(bRules.maxSoulCap, 100);
    sim.gold = 0;
    sim.maxSummonSlots = clsId === 'summoner' ? 3 : 2;
    sim.minionTrackRange = 240;
    sim.whipSpeedBuffMs = 0;
    sim.whipCritBonusMs = 0;
    sim.whipCritBonus = 0;
    sim.critChance = 0.08;
    sim.totalChestsOpened = 0;
    sim.comboCount = 0;
    sim.comboTimerMs = 0;
    sim.comboRankPopSeq = 0;
    sim.comboMilestoneReached = 0;
    sim.comboCallout = null;
    sim.perfectDodgeSlowMoMs = 0;
    sim.perfectDodgeCooldownMs = 0;
    sim.perfectDodgeCounterMs = 0;
    sim.perfectDodgeRings = [];
    sim.impactFlashRings = [];
    sim.bossKillSlowMoMs = 0;
    sim.bossShockwaves = [];
    sim.bossPhaseCutIn = null;
    sim.secretBanner = null;
    sim.synergyBanner = null;
    sim.lastFinisherCritAt = 0;
    sim.minions = [];
    sim.hiredMercenary = null;
    clearAllInputs();

    if (clsId === 'summoner') {
      const staffId = cls.secondaryStarterWeaponId ?? 'finchStaff';
      const starterW = getFurryWeaponDef(staffId);
      sim.minions.push({
        id: `m_${nextEntityUid++}`,
        kind: starterW.minionKind ?? 'finch',
        x: 130,
        y: 560,
        vx: 0,
        vy: 0,
        angle: 0,
        slotCost: 1,
        damage: starterW.damage,
        attackCdMs: 0,
        state: 'idle',
        dashTimerMs: 0,
        trail: [],
        hueOffset: 0,
        colorA: starterW.minionColorA,
        colorB: starterW.minionColorB,
        burn: starterW.burn,
        speciesSkin: resolveMinionSpeciesSkin(starterW),
        weaponId: starterW.id,
        createdAt: performance.now(),
      });
    }

    loadEndlessFloor(1);
    setHud({
      hp: startMaxHp,
      maxHp: startMaxHp,
      shields: startShields,
      soul: sim.soul,
      gold: 0,
      bossHp: 0,
      bossMaxHp: 0,
      bossTitle: '',
      bossCombatBadge: '',
      bossPhase: 1,
      bossShieldHp: 0,
      bossShieldMaxHp: 0,
      bossStaggered: false,
      summonSlotsUsed: clsId === 'summoner' ? 1 : 0,
      maxSummonSlots: sim.maxSummonSlots,
      totalChests: 0,
      critPct: Math.min(
        100,
        Math.round(
          (sim.critChance +
            runBonuses.bonusCritChance +
            (endlessTowerRef.current.affixId === 'blessed' ? 0.2 : 0)) *
            100
        )
      ),
      combo: 0,
      comboTimerPct: 0,
      comboPopSeq: 0,
    });
    showLootBanner(
      `无尽深渊爬塔开启！第 1 层 · ${endlessTowerRef.current.affixName}`,
      bRules.lockStarterWeapon
        ? `锈刃之锁生效：仅携初始武器挑战无尽深渊！每层随机切换 ${DUNGEON_BIOMES.length} 种生态与词缀，每 3 层遭遇生态首领！`
        : bonusRare
          ? `已配发开局稀有武器【${bonusRare.name}】！每层随机切换 ${DUNGEON_BIOMES.length} 种生态与词缀，每 3 层遭遇生态首领！`
          : `每层随机切换 ${DUNGEON_BIOMES.length} 种生态与词缀，每 3 层遭遇生态首领！`,
      bonusRare ?? undefined
    );
  };

  const resetDpsStats = () => {
    dpsTrackerRef.current = { events: [], maxHit: 0, totalDmg: 0, hits: 0 };
    simRef.current.comboCount = 0;
    simRef.current.comboTimerMs = 0;
    simRef.current.comboRankPopSeq = 0;
    simRef.current.comboMilestoneReached = 0;
    simRef.current.comboCallout = null;
    setDpsStats({ dps: 0, maxHit: 0, totalDmg: 0, hits: 0 });
  };

  const equipTrainingWeapon = (w: FurryWeaponDef) => {
    soundEngine.playClick();
    const curInv = inventoryRef.current;
    const existingIdx = curInv.indexOf(w.id);
    if (existingIdx !== -1) {
      setActiveSlot(existingIdx);
      activeSlotRef.current = existingIdx;
    } else if (curInv.length < 6) {
      const nextInv = [...curInv, w.id];
      const nextIdx = nextInv.length - 1;
      setInventory(nextInv);
      inventoryRef.current = nextInv;
      setActiveSlot(nextIdx);
      activeSlotRef.current = nextIdx;
    } else {
      const nextInv = [...curInv];
      nextInv[0] = w.id;
      setInventory(nextInv);
      inventoryRef.current = nextInv;
      setActiveSlot(0);
      activeSlotRef.current = 0;
    }
    const sim = simRef.current;
    spawnText(sim.px, sim.py - 46, `已装备【${w.name}】`, RARITY_META[w.rarity].hex);
    if (pickerAutoClose) {
      setTrainingPickerOpen(false);
      trainingPickerOpenRef.current = false;
    }
  };

  const filteredTrainingWeapons = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return FURRY_WEAPONS.filter((w) => {
      if (pickerClass !== 'all' && w.classId !== pickerClass) return false;
      if (pickerRarity !== 'all' && w.rarity !== pickerRarity) return false;
      if (!q) return true;
      return (
        w.name.toLowerCase().includes(q) ||
        w.enName.toLowerCase().includes(q) ||
        w.desc.toLowerCase().includes(q) ||
        w.id.toLowerCase().includes(q)
      );
    });
  }, [pickerSearch, pickerClass, pickerRarity]);

  const startTrainingRange = (clsId: FurryClassId) => {
    setActiveBindings([]);
    activeBindingsRef.current = [];
    const cls = getFurryClassDef(clsId);
    const starterInv: FurryWeaponId[] = cls.secondaryStarterWeaponId
      ? [cls.starterWeaponId, cls.secondaryStarterWeaponId]
      : [cls.starterWeaponId];

    const baseForest = getBiomeById('forest');
    const trainingBiome: BiomeDef = {
      ...baseForest,
      id: 'training_courtyard',
      name: '柯基教官靶场',
      enName: 'Corgi Training Courtyard',
      emoji: '◆',
      isSecret: false,
      backdropStyle: 'forest',
      legacyTheme: 'forestRuins',
      palette: {
        ...baseForest.palette,
        skyTop: '#0f2d38',
        skyMid: '#184e57',
        skyBot: '#29726c',
        farCol: '#134242',
        farHi: '#246c62',
        midCol: '#1a4f45',
        midAccent: '#5eead4',
        rock: '#3b5752',
        rockDark: '#1f3331',
        rockTop: '#34d399',
        rockTrim: '#a7f3d0',
        sporeA: '#d1fae5',
        sporeB: '#fef08a',
        beamRgba: 'rgba(167, 243, 208, 0.14)',
      },
    };

    const courtyardRoom: RoguelikeRoomDef = {
      id: 'training_courtyard',
      name: '柯基教官武器试炼靶场',
      subtitle: `自由切换 ${TOTAL_WEAPON_COUNT} 把武器 · 无限灵魂 · ${MAX_SUMMON_SLOTS} 召唤栏位 · 实时秒伤 DPS`,
      kind: 'start',
      theme: 'forestRuins',
      width: 960,
      height: 420,
      gridX: 0,
      gridY: 0,
      platforms: [
        // Perimeter walls, ceiling & wide solid courtyard floor
        { x: 0, y: 0, w: 960, h: 24 },
        { x: 0, y: 0, w: 28, h: 420 },
        { x: 932, y: 0, w: 28, h: 420 },
        { x: 0, y: 372, w: 960, h: 48 },
        // Clean jump platforms for aerial combos, whips, summons & pogo testing
        { x: 110, y: 292, w: 150, h: 14, oneWay: true },
        { x: 420, y: 232, w: 210, h: 14, oneWay: true },
        { x: 690, y: 292, w: 150, h: 14, oneWay: true },
        { x: 220, y: 176, w: 140, h: 14, oneWay: true },
        // Bouncy launch pad on far left for quick aerial combos
        { x: 56, y: 356, w: 36, h: 16, bounce: true },
      ],
      spikes: [],
      sawblades: [],
      traps: [],
      checkpoints: [],
      chests: [],
      bench: { x: 128, y: 372 },
      enemies: [],
      connections: {},
      exits: {},
    };

    const trainingMap: FloorMap = {
      stage: 1,
      subFloor: 1,
      floorDepth: 1,
      stageName: '武器试炼靶场',
      floorCode: '靶场',
      biome: trainingBiome,
      stageBoss: trainingBiome.bossPool[0],
      seed: 20260504,
      gridW: 1,
      gridH: 1,
      startRoomId: courtyardRoom.id,
      bossOrPortalRoomId: courtyardRoom.id,
      rooms: { [courtyardRoom.id]: courtyardRoom },
      roomList: [courtyardRoom],
    };

    const freshProg: FloorProgress = {
      visited: [courtyardRoom.id],
      openedChests: [],
      usedEvents: [],
      cutscenesSeen: [],
      clearedBossRooms: [],
    };

    setIsParkourMode(false);
    isParkourModeRef.current = false;
    setTrainingMode(true);
    trainingModeRef.current = true;
    setTrainingPickerOpen(false);
    trainingPickerOpenRef.current = false;
    bossRushRef.current = { active: false, round: 0, totalRounds: 5 };
    hallOfGodsRef.current = { active: false, biomeId: '', startedAtMs: 0 };
    bossRushClearedRef.current = false;
    setBossRushInfo({ active: false, round: 0, totalRounds: 5, cleared: false, totalHoneyEarned: 0 });
    setBossPostDraft(null);
    bossPostDraftRef.current = null;
    resetEndlessTower();
    setOwnedRelics([]);
    ownedRelicsRef.current = [];
    activeSynergyProfilesRef.current = [];
    setRelicDraftChoices(null);
    relicDraftRef.current = null;
    phoenixUsedRef.current = false;
    savedRunRef.current = null;
    setSavedFloorCode(null);
    setTrialWeaponIds([]);
    trialWeaponIdsRef.current = [];
    setSelectedClass(clsId);
    classRef.current = clsId;
    showClassSelectRef.current = false;
    setInventory(starterInv);
    inventoryRef.current = starterInv;
    setWeaponUpgrades({});
    upgradesRef.current = {};
    setTalents(INITIAL_RUN_TALENTS);
    talentsRef.current = INITIAL_RUN_TALENTS;
    setShowInstructor(false);
    setActiveSlot(0);
    activeSlotRef.current = 0;
    setFloorMap(trainingMap);
    floorMapRef.current = trainingMap;
    setFloorProgress(freshProg);
    floorProgressRef.current = freshProg;
    setPopup(null);
    popupRef.current = null;
    setLootToast(null);
    setMapExpanded(false);
    resetDpsStats();

    const sim = simRef.current;
    resetTransientFloorAndRunState(sim);
    runBonusesRef.current = { ...DEFAULT_RUN_BONUSES };
    sim.maxHp = 10;
    sim.hp = 10;
    sim.shieldCharges = 0;
    sim.soul = 100;
    sim.gold = 9999;
    sim.maxSummonSlots = MAX_SUMMON_SLOTS;
    sim.minionTrackRange = 520;
    sim.whipSpeedBuffMs = 0;
    sim.whipCritBonusMs = 0;
    sim.whipCritBonus = 0;
    sim.critChance = 0.12;
    sim.totalChestsOpened = 0;
    sim.comboCount = 0;
    sim.comboTimerMs = 0;
    sim.comboRankPopSeq = 0;
    sim.comboMilestoneReached = 0;
    sim.comboCallout = null;
    sim.perfectDodgeSlowMoMs = 0;
    sim.perfectDodgeCooldownMs = 0;
    sim.perfectDodgeCounterMs = 0;
    sim.perfectDodgeRings = [];
    sim.impactFlashRings = [];
    sim.bossKillSlowMoMs = 0;
    sim.bossShockwaves = [];
    sim.bossPhaseCutIn = null;
    sim.secretBanner = null;
    sim.synergyBanner = null;
    sim.lastFinisherCritAt = 0;
    sim.minions = [];
    sim.hiredMercenary = null;
    sim.droppedWeaponsByRoom = {};
    sim.clearChestsByRoom = {};
    sim.pedestalOffersByRoom = {};
    sim.clearedCombatRooms.clear();
    sim.killedEnemyIds.clear();
    sim.enemyRemainingHp = {};
    sim.bossFightElapsedByRoom = {};
    sim.brokenDestructibleIds.clear();
    sim.secretWallsByRoom = { [courtyardRoom.id]: null };
    setRoomsWithUnopenedChest([]);
    sim.checkpointRoom = courtyardRoom.id;
    sim.checkpointX = 210;
    sim.checkpointY = 372;
    clearAllInputs();

    enterRoom(courtyardRoom.id, 210, 372, 0, 0, trainingMap, freshProg);
    sim.secretWall = null;
    sim.destructibles = [];

    // Spawn 2 indestructible cute 柯基稻草人木桩 (1 grounded + 1 on elevated platform)
    const dummies: ActiveEnemy[] = [
      {
        id: 'training_dummy_ground',
        kind: 'furryMerc',
        displayName: '柯基木桩 · 地面',
        variant: 0,
        x: 615,
        y: 372,
        vx: 0,
        vy: 0,
        w: 28,
        h: 44,
        hp: 999999,
        maxHp: 999999,
        patrolMin: 585,
        patrolMax: 645,
        homeFloorY: 372,
        facing: -1,
        hurtFlash: 0,
        burnMs: 0,
        aiTimer: 9999,
        aiState: 'patrol',
        grounded: true,
        isTrainingDummy: true,
        dummyAnchorX: 615,
        dummyWobble: 0,
        dummyWobbleVel: 0,
      },
      {
        id: 'training_dummy_aerial',
        kind: 'furryMerc',
        displayName: '柯基木桩 · 高台',
        variant: 1,
        x: 525,
        y: 232,
        vx: 0,
        vy: 0,
        w: 28,
        h: 44,
        hp: 999999,
        maxHp: 999999,
        patrolMin: 495,
        patrolMax: 555,
        homeFloorY: 232,
        facing: -1,
        hurtFlash: 0,
        burnMs: 0,
        aiTimer: 9999,
        aiState: 'patrol',
        grounded: true,
        isTrainingDummy: true,
        dummyAnchorX: 525,
        dummyWobble: 0,
        dummyWobbleVel: 0,
      },
    ];
    sim.enemies = dummies;

    setHud({
      hp: 10,
      maxHp: 10,
      shields: 0,
      soul: 100,
      gold: 9999,
      bossHp: 0,
      bossMaxHp: 0,
      bossTitle: '',
      bossCombatBadge: '',
      bossPhase: 1,
      bossShieldHp: 0,
      bossShieldMaxHp: 0,
      bossStaggered: false,
      summonSlotsUsed: 0,
      maxSummonSlots: MAX_SUMMON_SLOTS,
      totalChests: 0,
      critPct: 12,
      combo: 0,
      comboTimerPct: 0,
      comboPopSeq: 0,
    });

    showLootBanner(
      '欢迎来到柯基教官武器试炼靶场！',
      `点击上方「 自由切换${TOTAL_WEAPON_COUNT}把武器」随时试玩任意职业神兵！无限灵魂 + ${MAX_SUMMON_SLOTS} 召唤栏位 + 实时3秒秒伤统计已就绪！`
    );
  };

  const handleAdminSpawnEnemies = (
    kind: EnemyKind,
    count: number,
    isElite: boolean,
    biomeSpecId?: string
  ) => {
    const sim = simRef.current;
    const map = floorMapRef.current;
    const room = map.rooms[sim.roomId] ?? map.rooms[map.startRoomId];
    const meta = getEnemySpawnMetadata(kind, map.stage, isElite, biomeSpecId);
    const resolvedKind = meta.kind;
    const speciesPool = ['wolf', 'fox', 'bear', 'cat', 'rabbit', 'raccoon', 'shiba', 'dragon', 'owl', 'shark'] as const;
    for (let i = 0; i < count; i++) {
      const sx = Math.max(60, Math.min(room.width - 60, sim.px + sim.facing * (90 + i * 42)));
      const sy = meta.grounded ? sim.py : Math.max(90, sim.py - 85);
      const bossVar =
        resolvedKind === 'boss'
          ? map.stage === 1
            ? 'forestWolf'
            : map.stage === 2
            ? 'crystalQueen'
            : 'abyssOverlord'
          : undefined;
      const bossHpScaled =
        resolvedKind === 'boss'
          ? Math.round(meta.hp * resolveBossAIScript(map.stageBoss.id, bossVar).hpMult)
          : meta.hp;
      const spawnedEn: ActiveEnemy = {
        id: `adm_en_${nextEntityUid++}`,
        kind: resolvedKind,
        displayName: resolvedKind === 'boss' ? map.stageBoss.name : meta.displayName,
        variant: i % 3,
        furrySpecies: speciesPool[(nextEntityUid + i) % speciesPool.length],
        biomeSpecId: meta.biomeSpec?.id,
        biomeSkillTimer: meta.biomeSpec
          ? Math.round(meta.biomeSpec.combat.cooldownMs * 0.65)
          : undefined,
        bossVariant: bossVar,
        biomeBoss: resolvedKind === 'boss' ? map.stageBoss : undefined,
        x: sx,
        y: sy,
        vx: 0,
        vy: 0,
        w: meta.w,
        h: meta.h,
        hp: bossHpScaled,
        maxHp: bossHpScaled,
        patrolMin: resolvedKind === 'boss' ? 36 : Math.max(40, sx - 160),
        patrolMax: resolvedKind === 'boss' ? Math.max(320, room.width - 36) : Math.min(room.width - 40, sx + 160),
        homeFloorY: sy,
        facing: sim.facing === 1 ? -1 : 1,
        hurtFlash: 0,
        burnMs: 0,
        aiTimer: 400,
        aiState: 'patrol',
        grounded: meta.grounded,
        isElite: resolvedKind !== 'boss' && isElite,
      };
      if (resolvedKind === 'boss') {
        ensureBossRuntime(spawnedEn);
      }
      sim.enemies.push(spawnedEn);
    }
    sim.clearedCombatRooms.delete(room.id);
    if (!isExitingRef.current) {
      dungeonBgmEngine.setTrack(
        map.biome.backdropStyle,
        resolvedKind === 'boss' ? 'boss' : 'combat',
        0.55
      );
    }
    spawnRing(sim.px + sim.facing * 100, sim.py - 20, 48, meta.biomeSpec?.skin.accent ?? '#f43f5e', 280);
    spawnText(
      sim.px,
      sim.py - 44,
      `已生成 ${count} 只 ${resolvedKind === 'boss' ? map.stageBoss.name : meta.displayName}`,
      '#fb7185'
    );
  };

  const handleAdminSpawnNpc = (kind: EventKind) => {
    const sim = simRef.current;
    const map = floorMapRef.current;
    const room = map.rooms[sim.roomId] ?? map.rooms[map.startRoomId];
    const titles: Record<EventKind, { title: string; desc: string }> = {
      instructor: { title: '柯基教官 · 天赋特训', desc: '消耗金币找柯基教官升级召唤上限、追踪距离与全职业战斗天赋！' },
      blacksmith: { title: '棕熊铁匠铺 · 武器锻造', desc: '棕熊铁匠免费锻造强化当前手持武器 +20% 伤害！' },
      tavern: { title: '橘猫微醺酒馆 · 特调饮品', desc: '花费 15G 畅饮橘猫店长元气特调获得永久增益！' },
      mercenary: { title: '狼刃雇佣兵 · 随行护卫', desc: '花费 25G 雇佣强力银狼剑客雇佣兵随行战斗！' },
      fountain: { title: '许愿灵泉 · 圣泉回复', desc: '回复全部生命与灵魂！' },
      statue: { title: '神秘深渊雕像 · 祝福', desc: '获得雕像献祭与传奇武器！' },
      gacha: { title: '幸运盲盒扭蛋机', desc: '随机开出武器或属性祝福！' },
    };
    const meta = titles[kind];
    room.eventShrine = {
      id: `adm_ev_${nextEntityUid++}`,
      kind,
      x: Math.max(60, Math.min(room.width - 60, Math.round(sim.px + sim.facing * 72))),
      y: Math.round(sim.py),
      title: meta.title,
      desc: meta.desc,
    };
    spawnRing(room.eventShrine.x, room.eventShrine.y - 24, 44, '#c084fc', 300);
    spawnText(room.eventShrine.x, room.eventShrine.y - 48, `已召唤 ${meta.title}`, '#e879f9');
  };

  // Global Keyboard + Mouse Listeners
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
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
      if (hasFreshExternalDialog()) return;
      if (e.key === 'F1' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        if (showKeybindsRef.current) {
          setShowKeybinds(false);
          return;
        }
        const hasBlockingModal =
          editingTouchLayoutRef.current ||
          showClassSelectRef.current ||
          showInstructorRef.current ||
          showAdminRef.current ||
          showCodexRef.current ||
          hallOfGodsOpenRef.current ||
          trainingPickerOpenRef.current ||
          relicDraftRef.current !== null ||
          bossPostDraftRef.current !== null ||
          bossRushClearedRef.current ||
          victoryCertRef.current !== null ||
          menuOpenRef.current ||
          endlessIntermissionRef.current !== null ||
          endlessGameOverRef.current !== null ||
          popupRef.current !== null;
        if (!hasBlockingModal) {
          clearAllInputs();
          soundEngine.playClick();
          setShowKeybinds(true);
        }
        return;
      }
      if (trainingPickerOpenRef.current) {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === 'Escape') {
          if (document.fullscreenElement) return;
          if (e.repeat) {
            e.preventDefault();
            return;
          }
          e.preventDefault();
          const fsModal = trainingPickerDialogRef.current?.querySelector<HTMLElement>(
            '.px-modal[data-px-fullscreen="true"]'
          );
          if (fsModal) {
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
            return;
          }
          setTrainingPickerOpen(false);
          trainingPickerOpenRef.current = false;
        }
        return;
      }
      // Instant 1-Key Restart ([R] / [Space]) right on Endless Tower defeat overlay!
      if (endlessGameOverRef.current !== null) {
        if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        const lk = e.key.toLowerCase();
        if (lk === 'r' || (lk === ' ' && !target?.closest('button, a, [role="button"]'))) {
          e.preventDefault();
          soundEngine.playSecretUnlock();
          startEndlessTower(classRef.current);
        }
        return;
      }
      if (popupRef.current !== null) {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const pk = e.key.toLowerCase();
        if (pk === 'enter' || pk === ' ' || pk === 'escape') {
          if (pk === 'escape' && document.fullscreenElement) return;
          if (e.repeat) {
            e.preventDefault();
            return;
          }
          e.preventDefault();
          dismissPopup();
        }
        return;
      }
      if (
        showKeybindsRef.current ||
        editingTouchLayoutRef.current ||
        showClassSelectRef.current ||
        showInstructorRef.current ||
        showAdminRef.current ||
        showCodexRef.current ||
        hallOfGodsOpenRef.current ||
        trainingPickerOpenRef.current ||
        relicDraftRef.current !== null ||
        bossPostDraftRef.current !== null ||
        bossRushClearedRef.current ||
        victoryCertRef.current !== null ||
        menuOpenRef.current ||
        endlessIntermissionRef.current !== null
      )
        return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (!mapExpandedRef.current && [' ', 'enter', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'tab'].includes(k)) {
        e.preventDefault();
      }
      const isMBoundToDungeonAction = Object.values(keybindsRef.current).some(
        ([primary, alt]) => primary === 'm' || alt === 'm'
      );
      if (k === 'm' && !isMBoundToDungeonAction) {
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        if (
          simRef.current.deathSequence ||
          simRef.current.floorTransition ||
          simRef.current.hp <= 0
        ) {
          return;
        }
        setMapExpanded((v) => !v);
        soundEngine.playClick();
        return;
      }
      if (k === 'escape') {
        if (e.repeat || document.fullscreenElement) return;
        if (inspectedWeaponIdxRef.current !== null) {
          e.preventDefault();
          setInspectedWeaponIdx(null);
          return;
        }
        if (mapExpandedRef.current) {
          e.preventDefault();
          setMapExpanded(false);
          return;
        }
        if (isCutsceneActive(simRef.current.cam)) {
          e.preventDefault();
          skipCutscene(simRef.current.cam);
          return;
        }
        e.preventDefault();
        clearAllInputs();
        setMenuOpen(true);
        return;
      }
      if (mapExpandedRef.current) return;

      const num = parseInt(k, 10);
      if (num >= 1 && num <= Math.min(9, inventoryRef.current.length)) {
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        const inv = inventoryRef.current;
        if (num - 1 < inv.length) {
          setActiveSlot(num - 1);
          if (inspectedWeaponIdxRef.current !== null) setInspectedWeaponIdx(null);
          soundEngine.playClick();
        }
        return;
      }

      const code = normalizeKeyboardEvent(e);
      if (!code) return;
      if (e.code) {
        const prevMapped = kbPhysicalCodeMapRef.current.get(e.code);
        if (prevMapped && prevMapped !== code) {
          kbHeldCodesRef.current.delete(prevMapped);
          if (!touchHeldCodesRef.current.has(prevMapped) && !isCodeHeldByGamepad(prevMapped)) {
            simRef.current.keys.delete(prevMapped);
          }
        }
        kbPhysicalCodeMapRef.current.set(e.code, code);
      }
      kbHeldCodesRef.current.add(code);
      if (!simRef.current.keys.has(code)) {
        simRef.current.justPressed.add(code);
      }
      simRef.current.keys.add(code);
    };
    const up = (e: KeyboardEvent) => {
      const mappedCode = e.code ? kbPhysicalCodeMapRef.current.get(e.code) : undefined;
      if (e.code) {
        kbPhysicalCodeMapRef.current.delete(e.code);
      }
      const normalizedCode = normalizeKeyboardEvent(e);
      const codesToRelease = new Set<InputCode>();
      if (mappedCode) codesToRelease.add(mappedCode);
      if (normalizedCode) codesToRelease.add(normalizedCode);
      for (const code of codesToRelease) {
        kbHeldCodesRef.current.delete(code);
        if (!touchHeldCodesRef.current.has(code) && !isCodeHeldByGamepad(code)) {
          simRef.current.keys.delete(code);
        }
      }
    };
    const mouseMove = (e: MouseEvent) => {
      if (
        showKeybindsRef.current ||
        editingTouchLayoutRef.current ||
        showClassSelectRef.current ||
        mapExpandedRef.current ||
        showInstructorRef.current ||
        showAdminRef.current ||
        showCodexRef.current ||
        hallOfGodsOpenRef.current ||
        trainingPickerOpenRef.current ||
        endlessIntermissionRef.current !== null ||
        endlessGameOverRef.current !== null
      )
        return;
      updateMouseCoords(e.clientX, e.clientY);
    };
    const mouseUp = (e: MouseEvent) => {
      const code = normalizeMouseButton(e.button);
      if (code) {
        kbHeldCodesRef.current.delete(code);
        if (!touchHeldCodesRef.current.has(code) && !isCodeHeldByGamepad(code)) {
          simRef.current.keys.delete(code);
        }
      }
    };
    const onBlur = () => {
      clearAllInputs();
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        clearAllInputs();
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('mousemove', mouseMove);
    window.addEventListener('mouseup', mouseUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('mousemove', mouseMove);
      window.removeEventListener('mouseup', mouseUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [clearAllInputs, isCodeHeldByGamepad]);

  // Native Gamepad Controls (Xbox / PS / Switch / Steam Deck via W3C Gamepad API)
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

    let lastFrameMs = performance.now();

    const unsub = subscribeGamepadFrame((snap) => {
      const now = performance.now();
      const dt = Math.min(64, Math.max(0, now - lastFrameMs));
      lastFrameMs = now;

      if (!snap.connected || isTypingInInput() || hasExternalDialog()) {
        clearAllGamepadInputs();
        return;
      }

      // Popup dismissal with A / B / Start
      if (popupRef.current !== null) {
        clearAllGamepadInputs();
        if (
          snap.justPressed.confirm ||
          snap.justPressed.cancel ||
          snap.justPressed.start
        ) {
          dismissPopup();
        }
        return;
      }

      // Start button toggles pause/menu or closes active overlays / skips cutscene cleanly
      if (snap.justPressed.start) {
        if (showKeybindsRef.current) {
          setShowKeybinds(false);
          soundEngine.playClick();
          return;
        }
        if (editingTouchLayoutRef.current) {
          closeTouchLayoutEditorRef.current(false);
          soundEngine.playClick();
          return;
        }
        if (mapExpandedRef.current) {
          setMapExpanded(false);
          soundEngine.playClick();
          return;
        }
        if (trainingPickerOpenRef.current) {
          setTrainingPickerOpen(false);
          trainingPickerOpenRef.current = false;
          soundEngine.playClick();
          return;
        }
        if (showCodexRef.current) {
          setShowCodex(false);
          showCodexRef.current = false;
          soundEngine.playClick();
          return;
        }
        if (isCutsceneActive(simRef.current.cam)) {
          skipCutscene(simRef.current.cam);
          return;
        }
        if (
          !showClassSelectRef.current &&
          !showInstructorRef.current &&
          !showAdminRef.current &&
          !hallOfGodsOpenRef.current &&
          relicDraftRef.current === null &&
          bossPostDraftRef.current === null &&
          !bossRushClearedRef.current &&
          victoryCertRef.current === null &&
          endlessIntermissionRef.current === null &&
          endlessGameOverRef.current === null
        ) {
          setMenuOpen((prev) => {
            const next = !prev;
            if (next) clearAllGamepadInputs();
            return next;
          });
          soundEngine.playClick();
          return;
        }
      }

      // Pause/menu open: GlobalGamepadFocusNavigator owns D-pad/Stick/A + B->Escape->handleEsc; Start toggles above
      if (menuOpenRef.current) {
        clearAllGamepadInputs();
        return;
      }

      // Blocking modals suspend gameplay input cleanly
      if (
        showClassSelectRef.current ||
        showKeybindsRef.current ||
        editingTouchLayoutRef.current ||
        victoryCertRef.current !== null ||
        showInstructorRef.current ||
        showAdminRef.current ||
        showCodexRef.current ||
        hallOfGodsOpenRef.current ||
        trainingPickerOpenRef.current ||
        relicDraftRef.current !== null ||
        bossPostDraftRef.current !== null ||
        bossRushClearedRef.current ||
        endlessIntermissionRef.current !== null ||
        endlessGameOverRef.current !== null
      ) {
        clearAllGamepadInputs();
        return;
      }

      // Select button toggles full dungeon map open or closed cleanly
      if (snap.justPressed.select) {
        clearAllGamepadInputs();
        setMapExpanded((v) => !v);
        soundEngine.playClick();
        return;
      }

      if (mapExpandedRef.current) {
        clearAllGamepadInputs();
        return;
      }

      // LB / RB cycle equipped weapon slots cleanly
      if (snap.justPressed.rb) {
        const len = inventoryRef.current.length;
        if (len > 1) {
          const nextIdx = (activeSlotRef.current + 1) % len;
          activeSlotRef.current = nextIdx;
          setActiveSlot(nextIdx);
          soundEngine.playClick();
        }
      } else if (snap.justPressed.lb) {
        const len = inventoryRef.current.length;
        if (len > 1) {
          const prevIdx = (activeSlotRef.current - 1 + len) % len;
          activeSlotRef.current = prevIdx;
          setActiveSlot(prevIdx);
          soundEngine.playClick();
        }
      }

      // Directional stick / D-pad movement
      const moveLeft = snap.moveX < -0.25;
      const moveRight = snap.moveX > 0.25;
      const moveUp = snap.moveY < -0.45;
      const moveDown = snap.moveY > 0.45;

      // Release stationary mouse aim lock while actively playing with gamepad
      const hasActiveGamepadInput =
        moveLeft ||
        moveRight ||
        moveUp ||
        moveDown ||
        snap.held.confirm ||
        snap.held.attack ||
        snap.held.cancel ||
        snap.held.spell ||
        snap.held.lt ||
        snap.held.rt;
      if (hasActiveGamepadInput && now - lastRealMouseMoveRef.current > 350) {
        simRef.current.mouseActive = false;
      }

      setGamepadActionState('moveLeft', moveLeft);
      setGamepadActionState('moveRight', moveRight);
      setGamepadActionState('up', moveUp);
      setGamepadActionState('down', moveDown);

      // Confirm (A) -> Jump (justPressed + hold for variable jump height)
      setGamepadActionState('jump', snap.held.confirm, snap.justPressed.confirm);

      // Attack (X) -> Weapon attack (supports hold for auto-fire / combo)
      setGamepadActionState('attack', snap.held.attack, snap.justPressed.attack);

      // Cancel (B) -> Shadow Dash (justPressed)
      setGamepadActionState('dash', snap.held.cancel, snap.justPressed.cancel);

      // Spell (Y) -> Soul Blast (justPressed)
      setGamepadActionState('spell', snap.held.spell, snap.justPressed.spell);

      // LT -> Focus Heal (hold: immediate trigger + continuous focus while held)
      if (snap.held.lt) {
        let triggerHeal = snap.justPressed.lt;
        if (triggerHeal) {
          gamepadHealHoldMsRef.current = 0;
        } else {
          gamepadHealHoldMsRef.current += dt;
          if (gamepadHealHoldMsRef.current >= 460) {
            gamepadHealHoldMsRef.current -= 460;
            triggerHeal = true;
          }
        }
        setGamepadActionState('heal', true, triggerHeal);
      } else {
        gamepadHealHoldMsRef.current = 0;
        setGamepadActionState('heal', false);
      }

      // RT -> Interact / Bench (justPressed)
      setGamepadActionState('interact', snap.held.rt, snap.justPressed.rt);
    }, { claimDirectInput: true });

    return () => {
      unsub();
      clearAllGamepadInputs();
    };
  }, [clearAllGamepadInputs, setGamepadActionState]);

  // Main 60FPS Simulation & Multi-Screen Camera Engine
  useEffect(() => {
    let disposed = false;
    let raf = 0;
    let lastTime = performance.now();
    let hudSyncTimer = 0;
    let pausedFrameRendered = false;
    let lastPausedRoomId = '';
    let externalDialogOccluded = hasExternalDialog();
    const scheduleNextFrame = () => {
      if (disposed || isExitingRef.current) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (externalDialogOccluded) return;
      if (raf) return;
      raf = requestAnimationFrame(tick);
      rafIdRef.current = raf;
    };

    const aabbOverlap = (
      ax: number,
      ay: number,
      aw: number,
      ah: number,
      bx: number,
      by: number,
      bw: number,
      bh: number
    ) => ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;

    const rayBoxT = (
      ox: number,
      oy: number,
      dx: number,
      dy: number,
      rx: number,
      ry: number,
      rw: number,
      rh: number
    ): number | null => {
      let tmin = 0;
      let tmax = Infinity;
      if (Math.abs(dx) < 1e-6) {
        if (ox < rx || ox > rx + rw) return null;
      } else {
        const tx1 = (rx - ox) / dx;
        const tx2 = (rx + rw - ox) / dx;
        tmin = Math.max(tmin, Math.min(tx1, tx2));
        tmax = Math.min(tmax, Math.max(tx1, tx2));
      }
      if (Math.abs(dy) < 1e-6) {
        if (oy < ry || oy > ry + rh) return null;
      } else {
        const ty1 = (ry - oy) / dy;
        const ty2 = (ry + rh - oy) / dy;
        tmin = Math.max(tmin, Math.min(ty1, ty2));
        tmax = Math.min(tmax, Math.max(ty1, ty2));
      }
      if (tmax < tmin || tmax < 0) return null;
      return tmin;
    };

    const raycastRoom = (
      x1: number,
      y1: number,
      dx: number,
      dy: number,
      room: RoguelikeRoomDef
    ) => {
      let bestT = 820;
      let hitWall = false;
      if (dx > 1e-5) bestT = Math.min(bestT, (room.width - x1) / dx);
      else if (dx < -1e-5) bestT = Math.min(bestT, (0 - x1) / dx);
      if (dy > 1e-5) bestT = Math.min(bestT, (room.height - y1) / dy);
      else if (dy < -1e-5) bestT = Math.min(bestT, (0 - y1) / dy);

      for (const plat of room.platforms) {
        if (plat.oneWay) continue;
        const t = rayBoxT(x1, y1, dx, dy, plat.x, plat.y, plat.w, plat.h);
        if (t !== null && t > 2 && t < bestT) {
          bestT = t;
          hitWall = true;
        }
      }
      const x2 = Math.max(0, Math.min(room.width, x1 + dx * bestT));
      const y2 = Math.max(0, Math.min(room.height, y1 + dy * bestT));
      return {
        x2,
        y2,
        hitWall: hitWall || x2 <= 2 || x2 >= room.width - 2 || y2 <= 2 || y2 >= room.height - 2,
      };
    };

    const segmentIntersectsAABB = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      rx: number,
      ry: number,
      rw: number,
      rh: number
    ) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      let t0 = 0;
      let t1 = 1;
      const checks: [number, number][] = [
        [-dx, x1 - rx],
        [dx, rx + rw - x1],
        [-dy, y1 - ry],
        [dy, ry + rh - y1],
      ];
      for (const [p, q] of checks) {
        if (Math.abs(p) < 1e-6) {
          if (q < 0) return false;
        } else {
          const r = q / p;
          if (p < 0) {
            if (r > t1) return false;
            if (r > t0) t0 = r;
          } else {
            if (r < t0) return false;
            if (r < t1) t1 = r;
          }
        }
      }
      return t0 <= t1;
    };

    const getUsedSummonSlots = (minions: MinionEntity[]) =>
      minions.reduce((sum, m) => sum + m.slotCost, 0);

    const triggerPogoBounce = (impactX: number, impactY: number, color: string, label?: string) => {
      const sim = simRef.current;
      sim.vy = -8.2;
      sim.jumpCutEligible = false;
      sim.jumpsLeft = 1; // Native Double Jump restored on pogo!
      sim.dashCooldownMs = 0; // Native Shadow Dash restored on pogo!
      sim.pogoGraceMs = 175;
      triggerHitstop(34);
      addShake(sim.cam, 3.2, 95, 0, -1);
      const pogoWId =
        inventoryRef.current[activeSlotRef.current] ??
        inventoryRef.current[0] ??
        getFurryClassDef(classRef.current).starterWeaponId;
      weaponSfx.playWeaponHit(getFurryWeaponDef(pogoWId), false);
      pushBoundedDropOldest(
        sim.hitStars,
        { x: impactX, y: impactY, color: '#ffffff', life: 130, maxLife: 130 },
        MAX_HIT_STARS
      );
      spawnRing(impactX, impactY, 26, color, 200);
      spawnImpactFlashRing(impactX, impactY, 34, color, '#fef08a', 'pogo', 195);
      spawnParticles(impactX, impactY, '#ffffff', 10, 3.0, 0.02);
      spawnParticles(impactX, impactY, color, 6, 2.4, 0.02);
      if (label) spawnText(impactX, impactY - 12, label, '#fef08a');
    };

    const spawnGoldCoins = (x: number, y: number, totalGold: number, extraMult = 1) => {
      const sim = simRef.current;
      const goldRelic = getRelicBonuses();
      const endlessGoldMult = endlessTowerRef.current.active
        ? endlessTowerRef.current.affixId === 'golden'
          ? 2.0
          : endlessTowerRef.current.affixId === 'frenzy'
          ? 1.3
          : 1
        : 1;
      const scaledGold = Math.max(
        1,
        Math.round(
          totalGold *
            goldRelic.goldMult *
            endlessGoldMult *
            runBonusesRef.current.bonusGoldMult *
            extraMult
        )
      );
      const pieces = Math.max(2, Math.min(12, Math.ceil(scaledGold / 5)));
      let remaining = scaledGold;
      for (let i = 0; i < pieces; i++) {
        const share = i === pieces - 1 ? remaining : Math.max(1, Math.round(scaledGold / pieces));
        remaining -= share;
        if (share <= 0) continue;
        const a = -Math.PI * 0.2 - Math.random() * Math.PI * 0.6;
        const sp = 2.0 + Math.random() * 2.8;
        pushGoldCoin(sim, {
          x: x + (Math.random() - 0.5) * 14,
          y: y - 8 + (Math.random() - 0.5) * 10,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 1.2,
          value: share,
          life: 4500,
        });
      }
    };

    const damageEnemy = (
      en: ActiveEnemy,
      rawDmg: number,
      weaponColor: string,
      knockDir: -1 | 1,
      isDownPogo: boolean,
      options?: {
        burn?: boolean;
        poison?: boolean;
        lightHit?: boolean;
        quietHit?: boolean;
        knockScale?: number;
        soulOrbs?: number;
        lifestealChance?: number;
        forceCrit?: boolean;
        skipWeaponTalent?: boolean;
        skipThunderChain?: boolean;
        rawExact?: boolean;
        isFinisher?: boolean;
        isDoT?: boolean;
        isDirectPlayerHit?: boolean;
        skipPogoBounce?: boolean;
      }
    ) => {
      const sim = simRef.current;
      if (en.hp <= 0) return;
      const wasAliveBeforeHit = en.hp > 0;
      const isFirstKill = wasAliveBeforeHit && !sim.killedEnemyIds.has(en.id);
      const tal = talentsRef.current;
      const lightHit = options?.lightHit ?? false;
      const quietHit = options?.quietHit ?? false;
      const bonusCrit = sim.whipCritBonusMs > 0 ? sim.whipCritBonus : 0;
      const activeHeldId =
        inventoryRef.current[activeSlotRef.current] ??
        inventoryRef.current[0] ??
        getFurryClassDef(classRef.current).starterWeaponId;
      const activeHeldW = getFurryWeaponDef(activeHeldId);
      const activeHeldQuirk = getWeaponQuirk(activeHeldW);
      const isBackstab =
        !quietHit &&
        !options?.rawExact &&
        !options?.isDoT &&
        options?.isDirectPlayerHit !== false &&
        activeHeldQuirk.kind === 'swiftBackstab' &&
        ((sim.px < en.x && en.facing === 1) || (sim.px > en.x && en.facing === -1));
      const rBonus = getRelicBonuses();
      const endlessCritBonus =
        endlessTowerRef.current.active && endlessTowerRef.current.affixId === 'blessed' ? 0.2 : 0;
      const styleRankForHit = getComboStyleRank(sim.comboCount);
      const styleCritBonus = styleRankForHit ? styleRankForHit.critBonus : 0;
      const runBonus = runBonusesRef.current;
      const isCrit = options?.rawExact
        ? false
        : Boolean(options?.forceCrit) ||
          isBackstab ||
          Math.random() <
            sim.critChance +
              bonusCrit +
              rBonus.critBonus +
              endlessCritBonus +
              styleCritBonus +
              runBonus.bonusCritChance;
      const critMult =
        1.6 +
        tal.critFocus * 0.15 +
        (classRef.current === 'mage'
          ? tal.summonMastery * 0.2
          : classRef.current === 'student'
          ? tal.summonMastery * 0.12
          : 0);
      const warriorBonus = classRef.current === 'warrior' ? tal.summonMastery * 0.12 : 0;
      const talentPowerMult = options?.skipWeaponTalent ? 1 : 1 + tal.weaponPower * 0.15 + warriorBonus;
      const lowHpMult = sim.hp <= Math.ceil(sim.maxHp * 0.5) ? 1 + rBonus.lowHpDmgBonus : 1;
      const execMult = en.hp / Math.max(1, en.maxHp) <= 0.35 ? 1 + rBonus.executeBonus : 1;
      const pogoRelicMult = isDownPogo ? rBonus.pogoDmgMult : 1;
      const relicTotalMult = rBonus.dmgMult * lowHpMult * execMult * pogoRelicMult;
      const vulnMult = (en.vulnMs ?? 0) > 0 ? 1.3 : 1;
      const bossRt = en.kind === 'boss' ? en.bossRuntime : undefined;
      const bossP2Floor = bossRt ? Math.floor(en.maxHp * 0.545) : 0;
      const bossP3Floor = bossRt ? Math.floor(en.maxHp * 0.245) : 0;
      const bossAtPhaseFloor = Boolean(
        bossRt &&
          ((bossRt.phase === 1 && en.hp <= bossP2Floor) ||
            (bossRt.phase === 2 && en.hp <= bossP3Floor))
      );
      if (bossAtPhaseFloor && bossRt && bossRt.shieldHp <= 0 && bossRt.staggerMs <= 0) {
        if (isDownPogo && !options?.skipPogoBounce) {
          triggerPogoBounce(en.x, en.y - en.h, weaponColor);
        }
        return;
      }
      const prevPerfectDodgeCounterMs = sim.perfectDodgeCounterMs;
      const consumedPerfectDodgeCounter =
        !options?.rawExact &&
        !quietHit &&
        !options?.isDoT &&
        options?.isDirectPlayerHit !== false &&
        sim.perfectDodgeCounterMs > 0;
      if (consumedPerfectDodgeCounter) {
        sim.perfectDodgeCounterMs = 0;
      }
      const perfectDodgeMult = consumedPerfectDodgeCounter ? 1.25 : 1;
      // Shield Knight frontal shield block (non-piercing frontal attacks clang off raised shield!)
      let effectiveDmg = rawDmg;
      if (!options?.rawExact && !options?.isDoT && en.shieldFront && !options?.forceCrit && Math.sign(sim.px - en.x) === en.facing && !isDownPogo) {
        effectiveDmg = Math.max(0.4, Math.round(rawDmg * 0.45 * 10) / 10);
        const blockX = en.x + en.facing * (en.w * 0.45);
        const blockY = en.y - en.h * 0.5;
        spawnParticles(blockX, blockY, '#e2e8f0', 4, 2.4, 0.04, 'spark', '#facc15');
        spawnImpactFlashRing(blockX, blockY, 22, '#cbd5e1', '#fef08a', 'parry', 155);
        const nowBlock = performance.now();
        if (nowBlock - lastSparkAtRef.current >= 65) {
          lastSparkAtRef.current = nowBlock;
          pixelFxRef.current.spawn(
            'shield_block',
            blockX,
            blockY,
            { scale: 0.54, flip: en.facing < 0, palette: 'metal', speed: 1.25 }
          );
        }
        if (!quietHit && Math.random() < 0.35) {
          spawnText(en.x, en.y - en.h - 14, '格挡', '#cbd5e1');
        }
      }
      let dmg = options?.rawExact
        ? Math.max(0.5, Math.round(rawDmg * 10) / 10)
        : Math.round(
            effectiveDmg *
              talentPowerMult *
              relicTotalMult *
              runBonus.bonusDamageMult *
              vulnMult *
              perfectDodgeMult *
              (isCrit ? critMult : 1) *
              10
          ) / 10;

      // Calamity Boss Phase-Gate Armor & Orbiting Shield Core (55% DR -> Shatter Stun + 1.6x Punish Window!)
      let hitShield = false;
      if (en.kind === 'boss' && en.bossRuntime) {
        if (en.bossRuntime.phaseTransitionMs > 0) {
          // 85% DR during brief phase-shift roar so mega-bursts cannot skip phases!
          dmg = Math.max(0.5, Math.round(dmg * 0.15 * 10) / 10);
        }
        const shieldRes = resolveBossIncomingDamage(en, dmg);
        dmg = shieldRes.hpDmg;
        hitShield = shieldRes.shieldHit;
        if (shieldRes.shieldShattered) {
          addShake(sim.cam, 10.5, 360);
          triggerHitstop(110);
          sim.soul = Math.min(getBindingRules().maxSoulCap, sim.soul + 25);
          spawnRing(en.x, en.y - en.h * 0.5, 78, '#38bdf8', 380);
          spawnRing(en.x, en.y - en.h * 0.5, 52, '#fde047', 300);
          spawnParticles(en.x, en.y - en.h * 0.5, '#38bdf8', 18, 4.4, 0.08, 'spark', '#fef08a');
          spawnText(en.x, en.y - en.h - 22, '破盾! 1.6×易伤', '#fde047', true);
        } else if (shieldRes.shieldHit) {
          spawnParticles(en.x, en.y - en.h * 0.55, '#38bdf8', 4, 2.5, 0.04, 'spark', '#e0f2fe');
          if (!quietHit && Math.random() < 0.25) {
            spawnText(en.x, en.y - en.h - 14, '星核护盾', '#38bdf8');
          }
        }
        // Phase-gate clamp: prevent single or same-frame multi-hit bursts from skipping clean across P2 (55%) or P3 (25%),
        // while still letting shield-break stagger (`1.6×` punish window) deal full damage down to 1 HP until phase transition triggers.
        if (en.bossRuntime.staggerMs > 0) {
          if (en.hp - dmg < 1) {
            dmg = Math.max(0, Math.round((en.hp - 1) * 10) / 10);
          }
        } else if (en.bossRuntime.phase === 1 && en.hp - dmg < bossP2Floor) {
          dmg = Math.max(0, Math.round((en.hp - bossP2Floor) * 10) / 10);
        } else if (en.bossRuntime.phase === 2 && en.hp - dmg < bossP3Floor) {
          dmg = Math.max(0, Math.round((en.hp - bossP3Floor) * 10) / 10);
        }
      }
      if (dmg <= 0 && !hitShield) {
        if (consumedPerfectDodgeCounter) {
          sim.perfectDodgeCounterMs = prevPerfectDodgeCounterMs;
        }
        if (isDownPogo && !options?.skipPogoBounce) {
          triggerPogoBounce(en.x, en.y - en.h, weaponColor);
        }
        return;
      }

      en.hp -= dmg;
      if (en.isTrainingDummy) {
        if (en.hp < 500000) {
          en.hp = 999999;
        }
        const trk = dpsTrackerRef.current;
        trk.events.push({ time: performance.now(), dmg });
        trk.totalDmg += dmg;
        trk.hits += 1;
        if (dmg > trk.maxHit) trk.maxHit = dmg;
        const wImp = (isCrit ? 0.24 : 0.14) * Math.max(0.45, Math.min(1.6, options?.knockScale ?? 1));
        en.dummyWobbleVel = Math.max(-0.55, Math.min(0.55, (en.dummyWobbleVel ?? 0) + knockDir * wImp));
      }
      if (isFirstKill && en.hp <= 0 && !getBindingRules().noHeal && rBonus.lifestealOnKillChance > 0 && sim.hp < sim.maxHp && Math.random() < rBonus.lifestealOnKillChance) {
        sim.hp = Math.min(sim.maxHp, sim.hp + 1);
        pixelFxRef.current.spawn('heal', sim.px, sim.py - 18, { scale: 0.55, palette: 'heal' });
        spawnText(sim.px, sim.py - 48, '+1 HP', '#34d399', true);
      }
      en.hurtFlash = 145;
      if (options?.burn) en.burnMs = Math.max(en.burnMs, 2400);
      if (options?.poison) en.poisonMs = Math.max(en.poisonMs ?? 0, 3800);
      if (rBonus.hasFrostHit && !options?.rawExact && !options?.isDoT && en.hp > 0) {
        en.frostRelicSlowMs = Math.max(en.frostRelicSlowMs ?? 0, 1800);
      }

      // Dead Cells / DMC Neon Combo Style Rank Momentum + 10 / 25 / 50 / 100 HIT Milestone Callouts!
      if (!options?.isDoT) {
        const prevStyleRank = getComboStyleRank(sim.comboCount);
        sim.comboCount += 1;
        sim.comboTimerMs = COMBO_TIMER_MAX_MS;
        const nextStyleRank = getComboStyleRank(sim.comboCount);
        if (nextStyleRank && nextStyleRank.tierIndex > (prevStyleRank?.tierIndex ?? -1)) {
          sim.comboRankPopSeq += 1;
          if (nextStyleRank.chimeOnReach) {
            if (nextStyleRank.grade === 'SSS') {
              soundEngine.playSecretUnlock();
            } else {
              soundEngine.playHeal();
            }
          }
        }
        if (sim.comboCount > sim.comboMilestoneReached) {
          for (let mi = 0; mi < COMBO_MILESTONES.length; mi++) {
            const m = COMBO_MILESTONES[mi];
            if (sim.comboCount === m.hits) {
              sim.comboMilestoneReached = m.hits;
              sim.comboCallout = {
                hits: m.hits,
                title: m.title,
                accentHex: m.accentHex,
                secondaryHex: m.secondaryHex,
                elapsedMs: 0,
                durationMs: 1450,
              };
              const burstX = sim.px;
              const burstY = sim.py - 18;
              spawnParticles(burstX, burstY, '#facc15', m.hits >= 50 ? 18 : 12, 3.6, -0.02, 'spark', '#ffffff');
              spawnParticles(burstX, burstY, m.accentHex, 8, 2.8, -0.03, 'star', '#fef08a');
              spawnRing(burstX, burstY, m.hits >= 50 ? 52 : 36, '#facc15', 260);
              spawnText(sim.px, sim.py - 52, `✦ ${m.title}`, m.accentHex, true);
              if (m.hits === 10) {
                soundEngine.playBellChime();
              } else if (m.hits === 25) {
                soundEngine.playLevelUp();
              } else if (m.hits === 50) {
                soundEngine.playSecretUnlock();
              } else {
                soundEngine.playSecretUnlock();
                soundEngine.playMagicSparkle();
              }
              break;
            }
          }
        }
      }

      const hitX = en.x;
      const hitY = en.y - en.h / 2;

      if (consumedPerfectDodgeCounter) {
        spawnRing(hitX, hitY, 44, '#fbbf24', 240);
        spawnParticles(hitX, hitY, '#fde047', 10, 3.4, 0.02, 'spark', '#ffffff');
        spawnText(hitX, hitY - 28, '反击 +25%!', '#fde047', true);
        soundEngine.playCritImpact();
      }

      // Relic: Thunder Charm — on crit hits, chain a crisp cyan zigzag arc (160ms) to nearest other enemy within 180px for 55% crit dmg!
      if (isCrit && rBonus.hasThunderCrit && !options?.skipThunderChain && !options?.rawExact) {
        let nearestOther: ActiveEnemy | null = null;
        let nearestDist = 180;
        for (const cand of sim.enemies) {
          if (cand.id === en.id || cand.hp <= 0) continue;
          const cd = Math.hypot(cand.x - hitX, cand.y - cand.h * 0.5 - hitY);
          if (cd <= nearestDist) {
            nearestDist = cd;
            nearestOther = cand;
          }
        }
        if (nearestOther) {
          const tx = nearestOther.x;
          const ty = nearestOther.y - nearestOther.h * 0.5;
          const chainDmg = Math.max(0.5, Math.round(dmg * 0.55 * 10) / 10);
          pushBoundedDropOldest(
            sim.chainLightnings,
            {
              points: [
                { x: hitX, y: hitY },
                { x: tx, y: ty },
              ],
              colorCore: '#ecfeff',
              colorOuter: '#22d3ee',
              life: 160,
              maxLife: 160,
            },
            MAX_CHAIN_LIGHTNINGS
          );
          spawnParticles(tx, ty, '#22d3ee', 6, 2.8, 0.02, 'spark', '#ffffff');
          const nowZap = performance.now();
          if (nowZap - lastZapAtRef.current >= 60) {
            lastZapAtRef.current = nowZap;
            pixelFxRef.current.spawn('zap_hit', tx, ty, {
              scale: 0.52,
              palette: 'electric',
              speed: 1.5,
              maxDuration: 0.45,
              sfx: false,
            });
          }
          damageEnemy(nearestOther, chainDmg, '#22d3ee', tx >= hitX ? 1 : -1, false, {
            lightHit: true,
            knockScale: 0.2,
            soulOrbs: 0,
            skipWeaponTalent: true,
            skipThunderChain: true,
            rawExact: true,
          });
        }
      }
      const killed = en.hp <= 0;
      const heavyHit = !lightHit && (rawDmg >= 2.2 || isCrit || killed);

      // Bespoke Non-Reskin Weapon Impact Burst (18 distinct themed hit animations!)
      if (!quietHit && sim.impactBursts.length < 18) {
        const curWid =
          inventoryRef.current[activeSlotRef.current] ??
          inventoryRef.current[0] ??
          getFurryClassDef(classRef.current).starterWeaponId;
        const activeW = getFurryWeaponDef(curWid);
        const activeVfx = getWeaponVfxProfile(activeW.id);
        sim.impactBursts.push({
          x: hitX + (Math.random() - 0.5) * 6,
          y: hitY + (Math.random() - 0.5) * 6,
          style: resolveWeaponImpactStyle(activeW, activeVfx.impactStyle),
          colorOuter: weaponColor,
          colorCore: activeW.colorCore,
          angle: Math.atan2(hitY - (sim.py - 18), hitX - sim.px),
          life: isCrit || killed ? 250 : 195,
          maxLife: isCrit || killed ? 250 : 195,
          scale: isCrit || killed ? 1.25 : 0.95,
        });
      }

      if (!getBindingRules().noHeal && options?.lifestealChance && Math.random() < options.lifestealChance && sim.hp < sim.maxHp) {
        sim.hp = Math.min(sim.maxHp, sim.hp + 1);
        pixelFxRef.current.spawn('heal', sim.px, sim.py - 18, { scale: 0.55, palette: 'heal' });
        spawnText(sim.px, sim.py - 48, '+1 HP', '#34d399', true);
      }

      // Procedural 16-bit PixelFx Impacts, Crits, Heavy Knocks & Enemy Kill Poofs (throttled for rapid-fire SMGs/DoTs)
      const nowFx = performance.now();
      const hitPal = resolveWeaponPixelFxPalette(activeHeldW, weaponColor);
      if (killed && en.kind !== 'boss') {
        if (nowFx - lastPoofAtRef.current >= 60) {
          lastPoofAtRef.current = nowFx;
          pixelFxRef.current.spawn('poof', hitX, hitY, {
            scale: en.isElite ? 0.64 : 0.54,
            palette: hitPal ?? 'smoke',
            speed: 1.5,
            maxDuration: 0.55,
            sfx: false,
          });
        }
      } else if (!quietHit && isCrit && !killed) {
        if (nowFx - lastSparkAtRef.current >= 45) {
          lastSparkAtRef.current = nowFx;
          pixelFxRef.current.spawn('crit_hit', hitX, hitY, {
            scale: 0.66,
            flip: knockDir < 0,
            palette: hitPal ?? 'gold',
            speed: 1.5,
            maxDuration: 0.45,
            sfx: false,
          });
        }
      } else if (!quietHit && !killed) {
        const isHeavyKnock = heavyHit || (options?.knockScale ?? 1) >= 1.3;
        if (nowFx - lastSparkAtRef.current >= (isHeavyKnock ? 55 : 65)) {
          lastSparkAtRef.current = nowFx;
          pixelFxRef.current.spawn(isHeavyKnock ? 'blunt_hit' : 'hit_spark', hitX, hitY, {
            scale: 0.55,
            flip: knockDir < 0,
            palette: hitPal,
            speed: 1.5,
            maxDuration: 0.42,
            sfx: false,
          });
        }
      }

      // Differentiated Dead Cells Hitstop & Directional Camera Kick + Enemy Hit-Pop + Eye-Friendly Local Flash!
      const isFinisherHit = Boolean(options?.isFinisher);
      sim.enemyHitPopMap.set(en.id, killed || isCrit || heavyHit || isFinisherHit ? 155 : 115);
      if (killed) {
        if (!quietHit) triggerHitstop(en.kind === 'boss' ? (isFinisherHit ? 110 : 98) : isFinisherHit ? 68 : 54);
        spawnPixelfx(
          'weaponExplosion',
          hitX,
          hitY,
          0,
          weaponColor,
          '#fef08a',
          en.kind === 'boss' ? 1.55 : 1.0,
          340
        );
        if (!reduceFlashRef.current && sim.localFlashes.length < 6) {
          sim.localFlashes.push({
            x: hitX,
            y: hitY,
            radius: en.kind === 'boss' ? 68 : 38,
            color: isCrit || isFinisherHit ? '#fef08a' : weaponColor,
            life: en.kind === 'boss' ? 220 : 140,
            maxLife: en.kind === 'boss' ? 220 : 140,
          });
        }
        addShake(sim.cam, en.kind === 'boss' ? 9.5 : isFinisherHit ? 6.4 : 5.8, en.kind === 'boss' ? 380 : 185, knockDir, -0.2);
      } else if (!quietHit && (isCrit || isFinisherHit)) {
        triggerHitstop(isFinisherHit ? (isCrit ? 62 : 52) : 44);
        spawnPixelfx(
          'critImpact',
          hitX,
          hitY,
          Math.atan2(hitY - (sim.py - 18), hitX - sim.px),
          isFinisherHit ? '#f43f5e' : weaponColor,
          '#fef08a',
          isFinisherHit ? 1.15 : 1.05,
          230
        );
        if (!reduceFlashRef.current && sim.localFlashes.length < 6) {
          sim.localFlashes.push({
            x: hitX,
            y: hitY,
            radius: isFinisherHit ? 34 : 30,
            color: '#fef08a',
            life: 110,
            maxLife: 110,
          });
        }
        addShake(sim.cam, isFinisherHit ? 4.8 : 4.4, 125, knockDir, 0);
      } else if (!quietHit && heavyHit) {
        triggerHitstop(34);
        addShake(sim.cam, 3.4, 100, knockDir, 0);
      } else if (!quietHit && !lightHit) {
        triggerHitstop(22);
        addShake(sim.cam, 2.3, 80, knockDir, 0);
      } else if (!quietHit) {
        addShake(sim.cam, 1.3, 42, knockDir, 0);
      }

      // Razor-sharp Dead Cells Diagonal Impact Slash Beam (capped so multi-segment hits stay silky 60fps!)
      if ((!quietHit || killed) && sim.impactLines.length < 18) {
        const slashAng = (knockDir === 1 ? -0.45 : -2.68) + (Math.random() - 0.5) * 0.45;
        sim.impactLines.push({
          x: hitX,
          y: hitY,
          angle: slashAng,
          len: killed ? 68 : isCrit ? 58 : lightHit ? 26 : 44,
          width: killed || isCrit ? 4.5 : lightHit ? 2 : 3.2,
          color: isCrit ? '#fef08a' : weaponColor,
          life: killed || isCrit ? 155 : 105,
          maxLife: killed || isCrit ? 155 : 105,
        });
      }

      pushBoundedDropOldest(
        sim.hitStars,
        { x: hitX, y: hitY, color: isCrit ? '#facc15' : weaponColor, life: 135, maxLife: 135 },
        MAX_HIT_STARS
      );
      if (!quietHit || killed) {
        spawnRing(hitX, hitY, killed ? 52 : isCrit ? 38 : lightHit ? 18 : 28, isCrit ? '#facc15' : weaponColor, killed ? 310 : 195);
        if (isCrit) {
          spawnImpactFlashRing(
            hitX,
            hitY,
            killed ? 40 : isFinisherHit ? 36 : 30,
            '#facc15',
            '#fef9c3',
            'crit',
            killed ? 210 : 180
          );
        }
      }

      // Directional Hit-Spray Sparks blasting away along the strike vector (capped globally for smooth FPS!)
      const sprayCount = killed ? 16 : quietHit ? 2 : isCrit ? 11 : lightHit ? 4 : 8;
      const availParticles = Math.max(0, 240 - sim.particles.length);
      const emitCount = Math.min(sprayCount, availParticles);
      for (let i = 0; i < emitCount; i++) {
        const spAng = (knockDir === 1 ? 0 : Math.PI) + (Math.random() - 0.5) * 1.15;
        const spVel = (killed ? 3.5 : 2.6) + Math.random() * (killed ? 4.2 : 3.0);
        sim.particles.push({
          x: hitX,
          y: hitY + (Math.random() - 0.5) * 10,
          vx: Math.cos(spAng) * spVel,
          vy: Math.sin(spAng) * spVel - 1.1,
          size: i % 3 === 0 ? 4 : 2,
          color: i % 4 === 0 ? '#ffffff' : isCrit ? '#fde047' : weaponColor,
          life: 210 + Math.random() * 260,
          maxLife: 470,
          gravity: killed ? 0.14 : 0.06,
        });
      }

      // Enemy Kill Shatter Chunks & Confetti Burst!
      if (killed) {
        spawnParticles(hitX, hitY, '#ffffff', 8, 3.6, 0.12);
        spawnParticles(hitX, hitY, weaponColor, 14, 4.4, 0.14);
      }

      if (dmg > 0) {
        const dmgLabel = Number.isInteger(dmg) ? String(dmg) : dmg.toFixed(1);
        spawnText(
          hitX + (Math.random() - 0.5) * 12,
          hitY - 14,
          isCrit ? `CRIT! -${dmgLabel}` : `-${dmgLabel}`,
          isCrit ? '#facc15' : '#ffffff',
          isCrit || killed
        );
      }

      const orbCount = options?.soulOrbs ?? (lightHit ? 1 : 2);
      for (let s = 0; s < orbCount; s++) {
        if (sim.soulOrbs.length >= 40) break;
        sim.soulOrbs.push({
          x: hitX + (Math.random() - 0.5) * 14,
          y: hitY + (Math.random() - 0.5) * 14,
          vx: (Math.random() - 0.5) * 3,
          vy: -1.5 - Math.random() * 2,
          life: 1400,
        });
      }

      const nowMs = performance.now();
      if (isFinisherHit && !quietHit && nowMs - sim.lastFinisherCritAt >= 55) {
        sim.lastFinisherCritAt = nowMs;
        soundEngine.playCritImpact();
      }
      if (killed || nowMs - sim.lastHitSoundAt >= 45) {
        sim.lastHitSoundAt = nowMs;
        weaponSfx.playWeaponHit(activeHeldW, isCrit || killed, {
          heavy: heavyHit || en.kind === 'boss',
          killed,
        });
      }

      if (isDownPogo) {
        if (!options?.skipPogoBounce) {
          triggerPogoBounce(hitX, en.y - en.h, weaponColor);
        }
      } else if (en.kind !== 'boss') {
        const kScale = options?.knockScale ?? (lightHit ? 0.35 : 0.95);
        if (kScale > 0) {
          en.vx = knockDir * 3.5 * kScale;
        }
      }

      if (isBackstab && !quietHit) {
        spawnText(en.x, en.y - en.h - 22, '背刺!', '#f472b6');
      }

      if (isFirstKill && en.hp <= 0) {
        if (activeHeldQuirk.kind === 'sweetSnack') {
          sim.sweetKillCount += 1;
          if (sim.sweetKillCount % 3 === 0) {
            sim.soul = Math.min(getBindingRules().maxSoulCap, sim.soul + 14);
            spawnParticles(sim.px, sim.py - 22, '#f472b6', 8, 2.2, -0.04, 'heart', '#fef08a');
            spawnText(sim.px, sim.py - 48, '+14魂', '#f9a8d4');
          }
          if (sim.sweetKillCount % 10 === 0 && !getBindingRules().noHeal && sim.hp < sim.maxHp) {
            sim.hp = Math.min(sim.maxHp, sim.hp + 1);
            soundEngine.playHeal();
            pixelFxRef.current.spawn('heal', sim.px, sim.py - 18, { scale: 0.62, palette: 'heal' });
            spawnRing(sim.px, sim.py - 18, 36, '#fb7185', 280);
            spawnText(sim.px, sim.py - 52, '+1 HP', '#34d399', true);
          }
        }
        sim.killedEnemyIds.add(en.id);
        sim.enemiesDefeated += 1;
        delete sim.enemyRemainingHp[en.id];
        const map = floorMapRef.current;
        const depthBonus = Math.floor(map.floorDepth * 0.6);
        const coinDrop =
          en.kind === 'boss'
            ? 45 + map.stage * 18
            : en.isElite
            ? 10 + depthBonus + Math.floor(Math.random() * 6)
            : 2 + Math.floor(map.floorDepth * 0.3) + Math.floor(Math.random() * 3);
        const killStyleRank = getComboStyleRank(sim.comboCount);
        const styleGoldMult = 1 + (killStyleRank ? killStyleRank.goldBonus : 0);
        spawnGoldCoins(hitX, hitY, coinDrop, styleGoldMult);
        const deadSpec = getBiomeEnemySpecById(en.biomeSpecId);
        if (deadSpec) {
          triggerBiomeEnemyDeathSkill(
            en,
            deadSpec,
            (proj) => pushEnemyProjectile(sim, proj),
            (rx, ry, rr, rc, rl) => spawnRing(rx, ry, rr, rc, rl),
            endlessTowerRef.current.active
              ? Math.min(15, endlessTowerRef.current.floor)
              : map.floorDepth
          );
        }
      }

      if (isFirstKill && en.hp <= 0 && en.kind === 'boss') {
        sim.bossHazards = [];
        sim.enemyProjectiles = [];
        for (const other of sim.enemies) {
          if (other.id.startsWith('boss_esc_') && other.hp > 0) {
            other.hp = 0;
            sim.killedEnemyIds.add(other.id);
            delete sim.enemyRemainingHp[other.id];
            spawnParticles(other.x, other.y - other.h * 0.5, '#cbd5e1', 8, 2.6, 0.05);
            spawnRing(other.x, other.y - other.h * 0.5, 22, '#fef08a', 200);
          }
        }
        const map = floorMapRef.current;
        const prog = floorProgressRef.current;
        if (isFirstKill) {
          sim.bossKillSlowMoMs = 480;
          sim.bossShockwaves.push(
            {
              x: hitX,
              y: hitY,
              r: 12,
              maxR: 220,
              color: '#fef08a',
              life: 720,
              maxLife: 720,
              width: 5,
            },
            {
              x: hitX,
              y: hitY,
              r: 6,
              maxR: 155,
              color: '#ffffff',
              life: 580,
              maxLife: 580,
              width: 3,
            }
          );
          soundEngine.playBossKillSlowmo();
        } else {
          soundEngine.playBossDefeat();
        }
        addShake(sim.cam, 9, 450);
        pixelFxRef.current.spawn('dark_explosion', hitX, hitY, {
          scale: 0.72,
          palette: 'shadow',
          speed: 1.55,
          maxDuration: 0.75,
        });
        pixelFxRef.current.spawn('firework_burst', hitX, hitY - 12, {
          scale: 0.7,
          palette: 'gold',
          speed: 1.5,
          maxDuration: 0.85,
          sfx: false,
        });
        spawnRing(hitX, hitY, 108, '#ffffff', 520);
        spawnRing(hitX, hitY, 76, '#fef08a', 420);
        spawnRainbowConfetti(hitX, hitY, 55, 5.2);

        const nextProg: FloorProgress = {
          ...prog,
          clearedBossRooms: prog.clearedBossRooms.includes(sim.roomId)
            ? prog.clearedBossRooms
            : [...prog.clearedBossRooms, sim.roomId],
        };
        setFloorProgress(nextProg);
        floorProgressRef.current = nextProg;

        delete sim.bossFightElapsedByRoom[sim.roomId];
        // Record statue light-up in Hall of Gods whenever ANY biome Boss is defeated!
        const hogElapsed = hallOfGodsRef.current.active
          ? Math.max(
              1000,
              Math.round(sim.runElapsedMs > 0 ? sim.runElapsedMs : sim.bossFightElapsedMs)
            )
          : sim.bossFightResumedDamaged
            ? 0
            : Math.max(1000, Math.round(sim.bossFightElapsedMs));
        const hogResult = recordHallOfGodsClear(
          hallOfGodsRef.current.active ? hallOfGodsRef.current.biomeId : map.biome.id,
          hogElapsed,
          activeBindingsRef.current
        );

        if (hallOfGodsRef.current.active) {
          const bRules = getBindingRules();
          const honeyReward = Math.round(50 * bRules.honeyMult);
          const credit =
            hogResult.saved && honeyReward > 0
              ? tryAddTownHoneyCoins(honeyReward, { skipArcadeMultiplier: true })
              : { ok: false as const, appliedDelta: 0 };
          const sec = (hogElapsed / 1000).toFixed(1);
          const medalLabel =
            hogResult.newlyUnlockedTier === 'radiant'
              ? '解锁「辐辉无伤」金耀勋章！'
              : hogResult.newlyUnlockedTier === 'ascended'
                ? '解锁「进阶束缚」银辉勋章！'
                : hogResult.newlyUnlockedTier === 'attuned'
                  ? '雕像已点亮（普通勋章）！'
                  : '首领讨伐成功！';
          const honeyDesc = !hogResult.saved
            ? '殿堂记录写入失败，暂未发放蜜罐币（浏览器存储受限）！'
            : credit.ok
              ? `获得 +${credit.appliedDelta} 蜜罐币！`
              : '蜜罐币写入失败（浏览器存储受限）！';
          clearAllInputsRef.current();
          const nextPopup: NonNullable<typeof popupRef.current> = {
            icon: hogResult.record.radiant ? 'crown' : 'hall',
            title: `众神殿堂讨伐成功 · ${en.biomeBoss?.name ?? en.displayName}`,
            desc: `${medalLabel} 用时 ${sec}s · ${honeyDesc}点击下方返回众神殿堂继续点亮其他雕像。`,
            actionLabel: '返回众神殿堂',
            onConfirm: () => {
              hallOfGodsRef.current = { active: false, biomeId: '', startedAtMs: 0 };
              setHallOfGodsDraft({ classId: classRef.current, bindings: [...activeBindingsRef.current] });
              setHallOfGodsOpen(true);
            },
          };
          popupRef.current = nextPopup;
          setPopup(nextPopup);
          showLootBanner(
            `${en.biomeBoss?.name ?? en.displayName} 已击败 (${sec}s)`,
            !hogResult.saved
              ? `${medalLabel}（殿堂记录写入失败，蜜罐币未入账）`
              : credit.ok
                ? `${medalLabel}`
                : `${medalLabel}（钱包存档写入失败，蜜罐币未入账）`
          );
          return;
        }

        if (bossRushRef.current.active) {
          const bRules = getBindingRules();
          const curRound = bossRushRef.current.round;
          const isFinalRound = curRound >= BOSS_RUSH_TOTAL_ROUNDS;
          let clearsPersisted = true;
          if (isFinalRound) {
            try {
              const prevClears = loadBossRushClears();
              localStorage.setItem(BOSS_RUSH_CLEARS_KEY, String(prevClears + 1));
            } catch {
              clearsPersisted = false;
            }
          }
          const roundHoneyTable = [20, 30, 45, 65, 100];
          const baseHoney = roundHoneyTable[Math.max(0, Math.min(roundHoneyTable.length - 1, curRound - 1))] ?? 45;
          const honeyReward = Math.round(baseHoney * bRules.honeyMult);
          const credit =
            clearsPersisted && honeyReward > 0
              ? tryAddTownHoneyCoins(honeyReward, { skipArcadeMultiplier: true })
              : { ok: false as const, appliedDelta: 0 };
          const appliedHoney = credit.ok ? credit.appliedDelta : 0;
          if (credit.ok) {
            spawnText(
              sim.px,
              sim.py - 56,
              `+${appliedHoney} 蜜罐币${bRules.count > 0 ? ` (×${bRules.honeyMult.toFixed(2)})` : ''}!`,
              '#fde047',
              true
            );
          } else {
            spawnText(sim.px, sim.py - 56, '存档写入失败：蜜罐币未能入账', '#f87171', true);
          }

          if (curRound < BOSS_RUSH_TOTAL_ROUNDS) {
            if (!bRules.noHeal) {
              sim.hp = Math.min(sim.maxHp, sim.hp + 3);
            }
            sim.soul = Math.min(bRules.maxSoulCap, 100);
            spawnText(
              sim.px,
              sim.py - 36,
              bRules.noHeal ? '断泉之锁：轮间回血已封印!' : '+3生命 & 灵魂全满!',
              bRules.noHeal ? '#f87171' : '#4ade80',
              true
            );
            setBossRushInfo((prev) => ({
              ...prev,
              totalHoneyEarned: prev.totalHoneyEarned + appliedHoney,
            }));
            clearAllInputsRef.current();
            const bossName = en.biomeBoss?.name ?? en.displayName;
            triggerBossDefeatSpectacle(bossName, en.x, en.y);
            openBossPostDraft({
              source: 'boss_rush',
              bossName,
              round: curRound,
              totalRounds: BOSS_RUSH_TOTAL_ROUNDS,
              honeyEarned: appliedHoney,
            });
            showLootBanner(
              credit.ok
                ? `第 ${curRound}/${BOSS_RUSH_TOTAL_ROUNDS} 战 · 击败 ${bossName}！（+${appliedHoney} 蜜罐币）`
                : `第 ${curRound}/${BOSS_RUSH_TOTAL_ROUNDS} 战 · 击败 ${bossName}！（蜜罐币写入失败）`,
              `挑选【本职业专属天赋三选一】与【必出金武三选一】后迎战第 ${curRound + 1}/${BOSS_RUSH_TOTAL_ROUNDS} 战！`
            );
          } else {
            triggerBossDefeatSpectacle(en.biomeBoss?.name ?? en.displayName, en.x, en.y);
            onBossDefeatedRef.current();
            bossRushClearedRef.current = true;
            clearAllInputsRef.current();
            setBossRushInfo((prev) => ({
              ...prev,
              active: true,
              round: BOSS_RUSH_TOTAL_ROUNDS,
              totalRounds: BOSS_RUSH_TOTAL_ROUNDS,
              cleared: true,
              totalHoneyEarned: prev.totalHoneyEarned + appliedHoney,
            }));
            showLootBanner(
              `Boss 车轮战 ${BOSS_RUSH_TOTAL_ROUNDS}/${BOSS_RUSH_TOTAL_ROUNDS} 全通！`,
              credit.ok
                ? `你以惊人操作连续击溃 ${BOSS_RUSH_TOTAL_ROUNDS} 位首领！点击弹窗再战一轮或返回职业选择！`
                : `你以惊人操作连续击溃 ${BOSS_RUSH_TOTAL_ROUNDS} 位首领！（本轮蜜罐币因存储受限未能入账）`
            );
          }
        } else if (endlessTowerRef.current.active) {
          onBossDefeatedRef.current();
          const bossName = en.biomeBoss?.name ?? en.displayName;
          triggerBossDefeatSpectacle(bossName, en.x, en.y);
          showLootBanner(
            `无尽深渊第 ${endlessTowerRef.current.floor} 层 · 击溃首领 ${bossName}！`,
            '丰厚蜜罐币与战利品奖励已就绪，挑选强化后迈向更高层！'
          );
        } else {
          const isFinalStageBoss = map.stage === 3 && map.subFloor === 5;
          if (isFinalStageBoss) {
            onBossDefeatedRef.current();
          }
          const bossName = en.biomeBoss?.name ?? en.displayName;
          const bRules = getBindingRules();
          const rb = getRelicBonuses(bRules.noRelics ? [] : ownedRelicsRef.current);
          const honeyReward = Math.round((42 + (rb.hasHoneyBonus ? 12 : 0)) * bRules.honeyMult);
          const runSaved = persistRunFnRef.current(false);
          let appliedHoney = 0;
          let honeyCredited = false;
          if (!runSaved) {
            spawnText(sim.px, sim.py - 56, '存档写入失败：蜜罐币未能入账', '#f87171', true);
            showLootBanner('存档写入失败', '浏览器存储受限，本次全镇蜜罐币奖励未能写入钱包存档。');
          } else {
            const credit = tryAddTownHoneyCoins(honeyReward, { skipArcadeMultiplier: true });
            honeyCredited = credit.ok;
            appliedHoney = credit.ok ? credit.appliedDelta : 0;
            if (credit.ok) {
              spawnText(
                sim.px,
                sim.py - 56,
                `+${appliedHoney} 全镇蜜罐币${bRules.count > 0 ? ` (×${bRules.honeyMult.toFixed(2)})` : ''}!`,
                '#fde047',
                true
              );
            } else {
              spawnText(sim.px, sim.py - 56, '存档写入失败：蜜罐币未能入账', '#f87171', true);
              showLootBanner('存档写入失败', '浏览器存储受限，本次全镇蜜罐币奖励未能写入钱包存档。');
            }
          }
          triggerBossDefeatSpectacle(bossName, en.x, en.y);
          if (!isFinalStageBoss) {
            clearAllInputsRef.current();
            openBossPostDraft({
              source: 'roguelike',
              bossName,
              honeyEarned: appliedHoney,
              queueRelicDraft: true,
            });
          } else if (bRules.noRelics) {
            sim.gold += 30;
            spawnText(sim.px, sim.py - 36, '无符之锁：遗物已封印 (+30G)', '#c084fc');
          } else {
            const choices = rollRelicChoices(ownedRelicsRef.current, 3);
            if (choices.length > 0) {
              clearAllInputsRef.current();
              relicDraftRef.current = choices;
              setRelicDraftChoices(choices);
            }
          }
          showLootBanner(
            honeyCredited
              ? `击败 ${bossName}！获得 +${appliedHoney} 全镇蜜罐币 · 战利品与传送门已解锁`
              : `击败 ${bossName}！钱包写入失败（蜜罐币未入账）· 战利品与传送门已解锁`,
            map.stage < 3
              ? `挑选【专属天赋 + 必出金武】与【3 选 1 圣物】并开启传奇宝箱，随后进入传送门迈向第 ${map.stage + 1}-1 层！`
              : '恭喜击溃最终 Boss！挑选圣物、开启终极宝箱并踏入金色胜利传送门！'
          );
        }
      }
    };

    const hitDestructible = (d: RoomDestructible) => {
      if (d.broken || d.hp <= 0 || d.hurtFlash > 20) return;
      const sim = simRef.current;
      const biome = floorMapRef.current.biome;
      d.hp -= 1;
      d.hurtFlash = 115;
      d.wobbleMs = 165;
      const [c1, c2] = getDestructibleDebrisColors(d.variant, biome);
      const midY = d.y - d.h * 0.5;
      const mat = getDestructibleMaterial(d.variant);
      const breakSfx = getDestructibleBreakSfx(d.variant);
      const kickDir: -1 | 1 = d.x >= sim.px ? 1 : -1;
      const hitWId =
        inventoryRef.current[activeSlotRef.current] ??
        inventoryRef.current[0] ??
        getFurryClassDef(classRef.current).starterWeaponId;
      const hitW = getFurryWeaponDef(hitWId);
      if (d.hp > 0) {
        // First crack on sturdy props (statues, crates, braziers): snappy partial crack SFX & directional micro-chips!
        spawnParticles(d.x, midY, c1, 3, 2.2, 0.09, 'shard', c2);
        spawnDirectionalChips(d.x, midY, kickDir, c1, c2, 4, 2.4);
        addShake(sim.cam, mat === 'stone' ? 1.35 : 0.85, 45, kickDir, -0.35);
        if (!earshotAudio.play(breakSfx, 0.42)) {
          weaponSfx.playWeaponHit(hitW, false);
        }
        return;
      }
      // Shatter destructible -> leave persistent broken rubble sprite + material-specific SFX, directional chips & micro-bump!
      d.broken = true;
      d.breakAnimMs = 220;
      sim.brokenDestructibleIds.add(d.id);
      if (!earshotAudio.play(breakSfx, 1.0)) {
        weaponSfx.playWeaponHit(hitW, true, { heavy: true });
      }
      spawnDirectionalChips(d.x, midY, kickDir, c1, c2, 7, 3.1);
      if (mat === 'stone') {
        addShake(sim.cam, 2.5, 90, kickDir, -0.35);
        triggerHitstop(18);
        spawnRing(d.x, midY, 26, c2, 180);
        spawnParticles(d.x, midY, c1, 8, 3.2, 0.14, 'square', c2);
        spawnParticles(d.x, midY - 6, c2, 4, 2.6, 0.11, 'shard', '#ffffff');
      } else if (mat === 'glass') {
        addShake(sim.cam, 1.65, 68, kickDir, -0.35);
        spawnRing(d.x, midY, 24, c2, 165);
        spawnParticles(d.x, midY, c2, 7, 3.3, 0.10, 'spark', '#ffffff');
        spawnParticles(d.x, midY, c1, 4, 2.5, 0.09, 'shard', c2);
      } else if (mat === 'crystal') {
        addShake(sim.cam, 1.95, 76, kickDir, -0.35);
        spawnRing(d.x, midY, 28, c1, 190);
        spawnParticles(d.x, midY, c1, 7, 3.2, 0.08, 'shard', '#ffffff');
        spawnParticles(d.x, midY, c2, 4, 2.7, 0.05, 'spark', '#ffffff');
      } else {
        // Crates, barrels, clay pots & urns: crisp pixel chip pop + light directional screen micro-bump
        addShake(sim.cam, 1.45, 60, kickDir, -0.35);
        spawnRing(d.x, midY, 18, c2, 135);
        spawnParticles(d.x, midY, c1, 7, 3.0, 0.12, 'shard', c2);
        spawnParticles(d.x, midY, c2, 3, 2.3, 0.09, 'square', '#ffffff');
      }
      const drop = rollDestructibleDrop();
      if (drop.kind === 'energy') {
        spawnRing(d.x, midY, 22, '#38bdf8', 200);
        for (let i = 0; i < drop.orbs; i++) {
          if (sim.soulOrbs.length >= 42) break;
          sim.soulOrbs.push({
            x: d.x + (Math.random() - 0.5) * 12,
            y: midY - 4,
            vx: (Math.random() - 0.5) * 3.2,
            vy: -2.2 - Math.random() * 1.8,
            life: 2400,
          });
        }
      } else if (drop.kind === 'gold') {
        const destrGoldMult =
          getRelicBonuses().goldMult *
          runBonusesRef.current.bonusGoldMult;
        const scaledCoins = Math.max(1, Math.round(drop.coins * destrGoldMult));
        spawnRing(d.x, midY, 24, '#facc15', 200);
        for (let i = 0; i < scaledCoins; i++) {
          const a = -Math.PI * 0.25 - Math.random() * Math.PI * 0.5;
          const sp = 2.0 + Math.random() * 2.2;
          pushGoldCoin(sim, {
            x: d.x + (Math.random() - 0.5) * 10,
            y: midY - 4,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp - 1.2,
            value: 1,
            life: 4500,
          });
        }
        spawnText(d.x, midY - 12, `+${scaledCoins}G`, '#fde047');
      }
    };

    const hitSecretWall = (sw: SecretWallEntity) => {
      if (sw.broken || sw.hitFlashMs > 120) return;
      sw.hp -= 1;
      sw.hitFlashMs = 200;
      const cx = sw.x + sw.w * 0.5;
      const cy = sw.y + sw.h * 0.5;
      const outDir: -1 | 1 = sw.side === 'left' ? 1 : -1;
      weaponSfx.playWeaponHit(null, false, { heavy: true });
      spawnParticles(cx, cy, '#cbd5e1', 6, 2.6, 0.08, 'shard', '#94a3b8');
      spawnDirectionalChips(cx, cy, outDir, '#cbd5e1', '#fbbf24', 5, 2.7);
      if (sw.hp <= 0) {
        sw.broken = true;
        soundEngine.playSecretUnlock();
        triggerHitstop(45);
        addShake(simRef.current.cam, 4.8, 190, -outDir, 0);
        spawnImpactFlashRing(cx, cy, 62, '#f59e0b', '#fef08a', 'secret', 340);
        spawnImpactFlashRing(cx, cy, 36, '#fbbf24', '#fffbeb', 'parry', 210);
        spawnDirectionalChips(cx, cy, outDir, '#fde047', '#cbd5e1', 10, 3.6);
        spawnPixelfx('weaponExplosion', cx, cy, 0, '#fbbf24', '#fef08a', 1.15, 320);
        pixelFxRef.current.spawn('small_explosion', cx, cy, {
          scale: 0.48,
          palette: 'gold',
          speed: 1.85,
          maxDuration: 0.5,
          sfx: false,
        });
        const bRules = getBindingRules();
        const swRelic = getRelicBonuses(bRules.noRelics ? [] : ownedRelicsRef.current);
        const scaledHoney = Math.max(1, Math.round(sw.rewardHoney * bRules.honeyMult));
        const scaledGold = Math.max(
          1,
          Math.round(sw.rewardGold * swRelic.goldMult * runBonusesRef.current.bonusGoldMult)
        );
        simRef.current.secretBanner = {
          title: '✦ 隐藏暗室发现! ✦',
          subtitle: `隐藏宝藏已显露 · 走近拾取 +${scaledGold}G & +${scaledHoney}蜜罐币`,
          accentHex: '#f59e0b',
          secondaryHex: '#fef08a',
          elapsedMs: 0,
          durationMs: 1600,
        };
        spawnText(cx + outDir * 36, cy - 26, '发现隐藏秘室暗墙!', '#fde047', true);
      }
    };

    const damageDestructiblesInBox = (bx: number, by: number, bw: number, bh: number) => {
      const sim = simRef.current;
      for (const d of sim.destructibles) {
        if (d.broken || d.hp <= 0) continue;
        if (aabbOverlap(bx, by, bw, bh, d.x - d.w * 0.5, d.y - d.h, d.w, d.h)) {
          hitDestructible(d);
        }
      }
      if (sim.secretWall && !sim.secretWall.broken) {
        const sw = sim.secretWall;
        if (aabbOverlap(bx, by, bw, bh, sw.x - 8, sw.y, sw.w + 16, sw.h)) {
          hitSecretWall(sw);
        }
      }
    };

    const damageDestructiblesInCircle = (cx: number, cy: number, radius: number) => {
      const sim = simRef.current;
      for (const d of sim.destructibles) {
        if (d.broken || d.hp <= 0) continue;
        if (Math.hypot(d.x - cx, d.y - d.h * 0.5 - cy) <= radius + Math.max(d.w, d.h) * 0.5) {
          hitDestructible(d);
        }
      }
      if (sim.secretWall && !sim.secretWall.broken) {
        const sw = sim.secretWall;
        if (Math.hypot(sw.x + sw.w * 0.5 - cx, sw.y + sw.h * 0.5 - cy) <= radius + 34) {
          hitSecretWall(sw);
        }
      }
    };

    const damageDestructiblesAlongSegment = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      pad = 14
    ) => {
      const sim = simRef.current;
      for (const d of sim.destructibles) {
        if (d.broken || d.hp <= 0) continue;
        if (
          segmentIntersectsAABB(
            x1,
            y1,
            x2,
            y2,
            d.x - d.w * 0.5 - pad,
            d.y - d.h - pad,
            d.w + pad * 2,
            d.h + pad * 2
          )
        ) {
          hitDestructible(d);
        }
      }
      if (sim.secretWall && !sim.secretWall.broken) {
        const sw = sim.secretWall;
        if (
          segmentIntersectsAABB(
            x1,
            y1,
            x2,
            y2,
            sw.x - pad - 12,
            sw.y - pad,
            sw.w + (pad + 12) * 2,
            sw.h + pad * 2
          )
        ) {
          hitSecretWall(sw);
        }
      }
    };

    const explodeAt = (
      x: number,
      y: number,
      radius: number,
      dmg: number,
      color: string,
      applyBurn = true
    ) => {
      const sim = simRef.current;
      addShake(sim.cam, 4.2, 140);
      weaponSfx.playExplosion(radius >= 65);
      const expPal = resolvePixelFxPaletteFromColor(color) ?? (applyBurn ? 'fire' : undefined);
      const expFxId: PixelFxId =
        expPal === 'ice'
          ? 'mana_burst'
          : expPal === 'electric'
          ? 'thunderclap'
          : expPal === 'shadow'
          ? 'dark_explosion'
          : expPal === 'arcane' || expPal === 'neon'
          ? 'plasma_explosion'
          : 'small_explosion';
      pixelFxRef.current.spawn(expFxId, x, y, {
        scale:
          expFxId === 'small_explosion'
            ? Math.max(0.42, Math.min(0.56, radius / 115))
            : Math.max(0.44, Math.min(0.6, radius / 108)),
        palette: expPal ?? (applyBurn ? 'fire' : undefined),
        speed: expFxId === 'small_explosion' ? 1.95 : 1.75,
        maxDuration: expFxId === 'small_explosion' ? 0.45 : 0.55,
        sfx: false,
      });
      spawnRing(x, y, radius, color, 260);
      spawnRing(x, y, radius * 0.55, '#fef08a', 200);
      spawnParticles(x, y, color, 16, 4.0, 0.03);
      spawnParticles(x, y, '#fef08a', 10, 3.2, 0.02);
      damageDestructiblesInCircle(x, y, radius + 12);
      for (const en of sim.enemies) {
        if (en.hp <= 0) continue;
        if (Math.hypot(en.x - x, en.y - en.h / 2 - y) <= radius + 14) {
          damageEnemy(en, dmg, color, en.x >= x ? 1 : -1, false, { burn: applyBurn });
        }
      }
    };

    const toFrameSpeed = (rawSpeed: number | undefined, fallbackFrameSpeed: number) => {
      const base =
        rawSpeed === undefined || !Number.isFinite(rawSpeed) || rawSpeed <= 0
          ? fallbackFrameSpeed
          : rawSpeed > 40
          ? rawSpeed / 60
          : rawSpeed;
      // Ranger Class Mastery ("疾风连射") boosts projectile velocity +12% per stack!
      const rangerVelMult =
        classRef.current === 'ranger' ? 1 + talentsRef.current.summonMastery * 0.12 : 1;
      return base * rangerVelMult;
    };

    const getSafeMuzzle = (
      originX: number,
      originY: number,
      dirX: number,
      dirY: number,
      dist: number,
      room: RoguelikeRoomDef
    ) => {
      const tx = originX + dirX * dist;
      const ty = originY + dirY * dist;
      for (const plat of room.platforms) {
        if (plat.oneWay) continue;
        if (aabbOverlap(tx - 4, ty - 4, 8, 8, plat.x, plat.y, plat.w, plat.h)) {
          return { x: originX, y: originY };
        }
      }
      return {
        x: Math.max(8, Math.min(room.width - 8, tx)),
        y: Math.max(8, Math.min(room.height - 8, ty)),
      };
    };

    const pointToSegmentDist = (
      px: number,
      py: number,
      x1: number,
      y1: number,
      x2: number,
      y2: number
    ) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1e-4) return Math.hypot(px - x1, py - y1);
      const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
      return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
    };

    const clearEnemyProjectiles = (
      predicate: (pr: EnemyProjectile) => boolean,
      slashColor: string,
      showLabel = true
    ) => {
      const sim = simRef.current;
      const activeWid =
        inventoryRef.current[activeSlotRef.current] ??
        inventoryRef.current[0] ??
        getFurryClassDef(classRef.current).starterWeaponId;
      const activeW = getFurryWeaponDef(activeWid);
      const activeForgeMult = 1 + (upgradesRef.current[activeW.id] ?? 0) * 0.2;
      const activeEffDmg = Math.round(activeW.damage * activeForgeMult * 10) / 10;
      const canBatReflect = getWeaponQuirk(activeW).kind === 'batReflect';
      let cleared = 0;
      let reflected = 0;
      let lastX = sim.px;
      let lastY = sim.py - 18;
      for (const pr of sim.enemyProjectiles) {
        if (pr.life <= 0) continue;
        if (predicate(pr)) {
          pr.life = 0;
          pr.splitOnExpire = false;
          pr.decelMineMs = undefined;
          cleared += 1;
          lastX = pr.x;
          lastY = pr.y;
          pushBoundedDropOldest(
            sim.hitStars,
            { x: pr.x, y: pr.y, color: '#ffffff', life: 115, maxLife: 115 },
            MAX_HIT_STARS
          );
          spawnRing(pr.x, pr.y, canBatReflect ? 26 : 18, canBatReflect ? '#facc15' : slashColor, 185);
          spawnParticles(pr.x, pr.y, '#ffffff', 5, 2.8, 0.02);
          spawnParticles(pr.x, pr.y, pr.color || slashColor, 4, 2.4, 0.03);
          sim.soul = Math.min(getBindingRules().maxSoulCap, sim.soul + 3);
          if (canBatReflect && sim.projectiles.length < 75) {
            reflected += 1;
            const reflAng = sim.mouseActive
              ? sim.aimAngle
              : Math.atan2(-pr.vy, -pr.vx);
            const reflSpd = 9.4;
            pushPlayerProjectile(sim, {
              kind: 'baseball',
              x: pr.x,
              y: pr.y,
              vx: Math.cos(reflAng) * reflSpd,
              vy: Math.sin(reflAng) * reflSpd,
              angle: reflAng,
              damage: Math.max(4.5, Math.round(activeEffDmg * 1.45 * 10) / 10),
              radius: 9,
              colorCore: '#ffffff',
              colorOuter: '#facc15',
              life: 1400,
              maxLife: 1400,
              pierceLeft: 2,
              bouncesLeft: 1,
              gravity: 0,
              hitIds: new Set(),
              trail: [],
            });
          }
        }
      }
      if (cleared > 0) {
        soundEngine.playClick();
        triggerHitstop(reflected > 0 ? 34 : 24);
        addShake(sim.cam, Math.min(3.8, (canBatReflect ? 2.2 : 1.4) + cleared * 0.4), 75);
        spawnImpactFlashRing(
          lastX,
          lastY,
          reflected > 0 ? 44 : 36,
          reflected > 0 ? '#facc15' : classRef.current === 'warrior' ? '#fbbf24' : '#38bdf8',
          '#ffffff',
          'parry',
          210
        );
        pixelFxRef.current.spawn('parry', lastX, lastY, {
          scale: reflected > 0 ? 0.64 : 0.56,
          palette: reflected > 0 ? 'gold' : 'holy',
          speed: 1.25,
        });
        if (classRef.current === 'warrior') {
          sim.parrySurgeMs = 2600;
          soundEngine.playParryClang();
        }
        if (showLabel) {
          spawnText(
            lastX,
            lastY - 12,
            reflected > 0
              ? reflected > 1
                ? `全垒打反弹 ×${reflected}!`
                : '全垒打反弹!'
              : cleared > 1
              ? `✦ 斩弹 ×${cleared}`
              : classRef.current === 'warrior'
              ? '✦ 斩弹 · 剑意沸腾!'
              : '✦ 斩弹',
            reflected > 0
              ? '#fde047'
              : classRef.current === 'warrior'
              ? '#fde047'
              : '#e0f2fe'
          );
        }
      }
      return cleared;
    };

    const spawnInteractAnim = (
      kind: InteractionAnimKind,
      x: number,
      y: number,
      color: string,
      durationMs = 950
    ) => {
      simRef.current.interactAnims.push({
        kind,
        x,
        y,
        color,
        life: durationMs,
        maxLife: durationMs,
      });
    };

    const grantChestContents = (chest: DungeonChest) => {
      const sim = simRef.current;
      const kind = resolveChestKind(chest);
      const rarity = resolveChestRarity(chest);
      const fxMeta: Record<
        ChestRarity,
        { color: string; shake: number; radius: number; confetti: number; palette: PixelFxPaletteName; scale: number }
      > = {
        common: { color: '#e2e8f0', shake: 3.0, radius: 44, confetti: 14, palette: 'holy', scale: 0.62 },
        fine: { color: '#38bdf8', shake: 3.8, radius: 52, confetti: 22, palette: 'holy', scale: 0.68 },
        epic: { color: '#c084fc', shake: 5.0, radius: 64, confetti: 30, palette: 'gold', scale: 0.74 },
        legendary: { color: '#facc15', shake: 6.5, radius: 78, confetti: 40, palette: 'gold', scale: 0.8 },
      };
      const fx = fxMeta[rarity];

      soundEngine.playChestOpen(rarity);
      addShake(sim.cam, fx.shake, 220);
      pixelFxRef.current.spawn('collect_burst', chest.x, chest.y - 16, {
        scale: fx.scale,
        palette: fx.palette,
        speed: 1.1,
      });
      spawnRing(chest.x, chest.y - 12, fx.radius, fx.color, 380);
      spawnRainbowConfetti(chest.x, chest.y - 14, fx.confetti, 4.1);
      spawnInteractAnim('chest', chest.x, chest.y - 8, fx.color, 940);

      if (kind === 'weapon') {
        grantClassWeapon(chest.tier, `开启「${chest.label}」`, chest.x, chest.y, rarity);
      } else {
        const depth = floorMapRef.current.floorDepth;
        const goldAmount =
          rarity === 'legendary'
            ? 140 + depth * 6 + Math.floor(Math.random() * 41)
            : rarity === 'epic'
            ? 82 + depth * 4 + Math.floor(Math.random() * 27)
            : rarity === 'fine'
            ? 44 + depth * 3 + Math.floor(Math.random() * 17)
            : 22 + depth * 2 + Math.floor(Math.random() * 11);

        spawnGoldCoins(chest.x, chest.y - 14, goldAmount);
        let heartMsg = '';
        const chestBind = getBindingRules();
        if (!chestBind.noHeal && sim.hp < sim.maxHp && Math.random() < 0.3) {
          const chestRb = getRelicBonuses(chestBind.noRelics ? [] : ownedRelicsRef.current);
          const chestHeal = 1 + (chestRb.hasHoneyBonus ? 1 : 0);
          sim.hp = Math.min(sim.maxHp, sim.hp + chestHeal);
          heartMsg = chestRb.hasHoneyBonus
            ? ` 并回复 +${chestHeal} 生命（蜂蜜香囊强化）！`
            : ` 并回复 +${chestHeal} 生命！`;
        }
        spawnText(chest.x, chest.y - 36, `+${goldAmount} 金币!`, fx.color, true);
        showLootBanner(
          `开启「${chest.label}」获得 ${goldAmount} 金币！`,
          `可在特殊房「!」寻找柯基教官升级召唤上限、追踪距离与强力天赋${heartMsg}`
        );
      }
    };

    const openChest = (chest: RoguelikeRoomDef['chests'][number]) => {
      const sim = simRef.current;
      const prog = floorProgressRef.current;
      if (prog.openedChests.includes(chest.id)) return;

      const updatedProg: FloorProgress = {
        ...prog,
        openedChests: [...prog.openedChests, chest.id],
      };
      setFloorProgress(updatedProg);
      floorProgressRef.current = updatedProg;
      sim.totalChestsOpened += 1;

      grantChestContents(chest);
      persistRunFnRef.current(false);
    };

    const openRoomClearChest = (roomIdKey: string, slot: 'primary' | 'secondary' = 'primary') => {
      const sim = simRef.current;
      const entry = sim.clearChestsByRoom[roomIdKey];
      if (!entry) return;
      let targetChest: DungeonChest | undefined;
      if (slot === 'secondary') {
        if (!entry.secondChest || entry.secondOpened) return;
        entry.secondOpened = true;
        targetChest = entry.secondChest;
      } else {
        if (entry.opened) return;
        entry.opened = true;
        targetChest = entry.chest;
      }
      sim.totalChestsOpened += 1;
      syncUnopenedChestRooms();
      grantChestContents(targetChest);
      persistRunFnRef.current(false);
    };

    const activateEventShrine = (shrine: NonNullable<RoguelikeRoomDef['eventShrine']>) => {
      const sim = simRef.current;
      const prog = floorProgressRef.current;

      // Instructor can be visited repeatedly as long as the player wants to spend Gold!
      if (shrine.kind === 'instructor') {
        soundEngine.playClick();
        spawnInteractAnim('instructor', shrine.x, shrine.y - 26, '#fbbf24', 760);
        clearAllInputsRef.current();
        setHud((prev) => ({
          ...prev,
          gold: sim.gold,
          maxSummonSlots: sim.maxSummonSlots,
        }));
        setShowInstructor(true);
        return;
      }

      if (prog.usedEvents.includes(shrine.id)) return;

      // Tavern & Mercenary require Gold — don't consume the NPC if player can't afford yet!
      if (shrine.kind === 'tavern') {
        const drinkCost = 15;
        if (sim.gold < drinkCost) {
          soundEngine.playClick();
          spawnText(shrine.x, shrine.y - 46, `特调需 ${drinkCost}G（当前 ${sim.gold}G）`, '#fbbf24');
          return;
        }
        sim.gold -= drinkCost;
      } else if (shrine.kind === 'mercenary') {
        const hireCost = 25;
        if (sim.gold < hireCost) {
          soundEngine.playClick();
          spawnText(shrine.x, shrine.y - 46, `雇佣需 ${hireCost}G（当前 ${sim.gold}G）`, '#fbbf24');
          return;
        }
        sim.gold -= hireCost;
      }

      let blacksmithTargetWeaponId: FurryWeaponId | null = null;
      if (shrine.kind === 'blacksmith' && !getBindingRules().lockStarterWeapon) {
        const trialSet = new Set(trialWeaponIdsRef.current);
        const activeWid = inventoryRef.current[activeSlotRef.current] ?? inventoryRef.current[0];
        if (activeWid && !trialSet.has(activeWid)) {
          blacksmithTargetWeaponId = activeWid;
        } else {
          blacksmithTargetWeaponId =
            inventoryRef.current.find((id) => !trialSet.has(id)) ?? null;
        }
        if (!blacksmithTargetWeaponId) {
          soundEngine.playClick();
          spawnText(shrine.x, shrine.y - 46, '试炼临时神器无法锻造，请先切换永久武器', '#fbbf24');
          return;
        }
      }

      const nextProg: FloorProgress = {
        ...prog,
        usedEvents: [...prog.usedEvents, shrine.id],
      };
      setFloorProgress(nextProg);
      floorProgressRef.current = nextProg;

      soundEngine.playSecretUnlock();
      addShake(sim.cam, 3.8, 180);
      spawnRing(shrine.x, shrine.y - 24, 58, '#c084fc', 360);
      spawnRainbowConfetti(shrine.x, shrine.y - 24, 24, 3.6);

      if (shrine.kind === 'tavern') {
        spawnInteractAnim('tavern', shrine.x, shrine.y - 20, '#fbbf24', 1180);
        const maxAgi = getTalentMaxLevel('agility');
        const maxWp = getTalentMaxLevel('weaponPower');
        const bRules = getBindingRules();
        const hpCap = bRules.maxHpCap ?? DEFAULT_MAX_HP_CAP;
        const drinks = [
          {
            name: '浓缩咖啡',
            eligible: talentsRef.current.agility < maxAgi,
            apply: () => {
              const nextT = { ...talentsRef.current, agility: Math.min(maxAgi, talentsRef.current.agility + 1) };
              setTalents(nextT);
              talentsRef.current = nextT;
            },
            desc: '移动速度永久 +8% 且冲刺冷却 -15%！',
            color: '#fbbf24',
          },
          {
            name: '草莓牛奶',
            eligible: sim.maxHp < hpCap || (!bRules.noHeal && sim.hp < sim.maxHp),
            apply: () => {
              sim.maxHp =
                bRules.maxHpCap !== null
                  ? Math.min(hpCap, sim.maxHp + 1)
                  : Math.max(sim.maxHp, Math.min(hpCap, sim.maxHp + 1));
              if (!bRules.noHeal) {
                sim.hp = Math.min(sim.maxHp, sim.hp + 2);
              }
            },
            desc:
              bRules.noHeal && bRules.maxHpCap !== null
                ? '风味醇厚！（神居束缚生效，跳过锁血与回血增幅）'
                : bRules.maxHpCap !== null
                  ? '回复 2 格生命！（脆壳之锁生效，跳过最大生命上限增幅）'
                  : bRules.noHeal
                    ? '最大生命值 +1！（断泉之锁生效，跳过生命回复）'
                    : '最大生命值 +1 并回复 2 格生命！',
            color: '#fb7185',
          },
          {
            name: '抹茶拿铁',
            eligible: sim.critChance < 0.75,
            apply: () => {
              sim.critChance = Math.min(0.75, sim.critChance + 0.12);
            },
            desc: '全武器暴击率永久 +12%！',
            color: '#4ade80',
          },
          {
            name: '血橙特调',
            eligible: talentsRef.current.weaponPower < maxWp,
            apply: () => {
              const nextT = {
                ...talentsRef.current,
                weaponPower: Math.min(maxWp, talentsRef.current.weaponPower + 1),
              };
              setTalents(nextT);
              talentsRef.current = nextT;
            },
            desc: '全武器基础伤害永久 +15%！',
            color: '#fb923c',
          },
        ];
        const eligibleDrinks = drinks.filter((d) => d.eligible);
        const fallbackDrink = {
          name: '星光秘酿',
          apply: () => {
            if (!bRules.noHeal && sim.hp < sim.maxHp) {
              sim.hp = Math.min(sim.maxHp, sim.hp + 2);
            }
            sim.soul = bRules.maxSoulCap;
            runBonusesRef.current.bonusCritChance += 0.08;
          },
          desc:
            !bRules.noHeal && sim.hp < sim.maxHp
              ? '全天赋已满！额外回复 2 格生命、补满灵魂且本局暴击率 +8%！'
              : '全天赋已满！补满灵魂且本局暴击率额外 +8%！',
          color: '#c084fc',
        };
        const drink =
          eligibleDrinks.length > 0
            ? eligibleDrinks[Math.floor(Math.random() * eligibleDrinks.length)]
            : fallbackDrink;
        drink.apply();
        spawnText(shrine.x, shrine.y - 46, `畅饮 ${drink.name}!`, drink.color, true);
        showLootBanner(`福瑞酒馆特调：${drink.name}`, drink.desc);
      } else if (shrine.kind === 'mercenary') {
        spawnInteractAnim('mercenary', shrine.x, shrine.y - 18, '#38bdf8', 940);
        sim.hiredMercenary = {
          x: shrine.x,
          y: shrine.y,
          vx: 0,
          vy: 0,
          facing: sim.facing,
          attackCdMs: 0,
          swingMs: 0,
        };
        spawnText(shrine.x, shrine.y - 46, '狼刃雇佣兵已加入队伍!', '#38bdf8', true);
        showLootBanner(
          '雇佣成功：狼刃雇佣兵！',
          '忠诚的装甲狼战士将随你跨房跨层并肩挥剑斩敌（不占用召唤师栏位）！'
        );
      } else if (shrine.kind === 'fountain') {
        spawnInteractAnim('fountain', shrine.x, shrine.y - 6, '#38bdf8', 1220);
        pixelFxRef.current.spawn('heal_aoe', shrine.x, shrine.y - 14, {
          scale: 0.58,
          palette: 'heal',
          speed: 1.1,
        });
        const bRules = getBindingRules();
        const fountainRb = getRelicBonuses(bRules.noRelics ? [] : ownedRelicsRef.current);
        let honeyShieldBonus = false;
        if (!bRules.noHeal) {
          sim.hp = sim.maxHp;
          if (fountainRb.hasHoneyBonus && !bRules.isRadiant && sim.shieldCharges < 6) {
            sim.shieldCharges = Math.min(6, sim.shieldCharges + 1);
            honeyShieldBonus = true;
          }
        }
        sim.soul = Math.min(bRules.maxSoulCap, 100);
        if (Math.random() < (fountainRb.hasHoneyBonus ? 0.65 : 0.45) && bRules.maxHpCap === null) {
          sim.maxHp = Math.max(sim.maxHp, Math.min(DEFAULT_MAX_HP_CAP, sim.maxHp + 1));
          if (!bRules.noHeal) sim.hp = sim.maxHp;
          spawnText(
            shrine.x,
            shrine.y - 46,
            bRules.noHeal
              ? '断泉之锁：+1最大生命 & 灵魂全满（禁回血）'
              : honeyShieldBonus
                ? '灵泉赐福：+1最大生命 · 满血 · 香囊+1护盾!'
                : '灵泉赐福：+1最大生命 & 状态全满!',
            '#38bdf8'
          );
          showLootBanner(
            '许愿灵泉大吉！',
            bRules.noHeal
              ? '断泉之锁：+1最大生命 & 灵魂全满（禁回血）！'
              : honeyShieldBonus
                ? '生命值与灵魂全满，获得 +1 最大生命上限，蜂蜜香囊额外转化为 +1 护盾！'
                : '生命值与灵魂全满，并额外获得 +1 最大生命上限！'
          );
        } else {
          spawnText(
            shrine.x,
            shrine.y - 46,
            bRules.noHeal
              ? '断泉之锁：灵泉回血已封印（灵魂已充能）'
              : honeyShieldBonus
                ? '灵泉赐福：满血满魂 · 蜂蜜香囊+1护盾!'
                : '灵泉赐福：生命与灵魂全满!',
            '#38bdf8'
          );
          showLootBanner(
            '饮下许愿灵泉',
            bRules.noHeal
              ? '断泉之锁生效，仅恢复灵魂槽！'
              : honeyShieldBonus
                ? '所有面具生命值与灵魂已完全恢复，蜂蜜香囊额外赐予 +1 护盾！'
                : '所有面具生命值与灵魂已完全恢复！'
          );
        }
      } else if (shrine.kind === 'blacksmith') {
        spawnInteractAnim('blacksmith', shrine.x, shrine.y - 16, '#fb923c', 1200);
        if (getBindingRules().lockStarterWeapon) {
          sim.gold += 35;
          spawnText(shrine.x, shrine.y - 46, '锈刃之锁：武器锻造已封印 (+35G)', '#f59e0b');
        } else if (blacksmithTargetWeaponId) {
          const wid = blacksmithTargetWeaponId;
          const curLv = upgradesRef.current[wid] ?? 0;
          const nextLv = curLv + 1;
          const nextUp = { ...upgradesRef.current, [wid]: nextLv };
          setWeaponUpgrades(nextUp);
          upgradesRef.current = nextUp;
          const wDef = getFurryWeaponDef(wid);
          const forgedBaseDmg = Math.round(wDef.damage * (1 + nextLv * 0.2) * 10) / 10;
          for (const m of sim.minions) {
            if (m.weaponId === wid) {
              m.damage =
                m.kind === 'stardustDragon'
                  ? Math.round((forgedBaseDmg + Math.max(0, m.slotCost - 1) * 0.9) * 10) / 10
                  : forgedBaseDmg;
            }
          }
          spawnText(shrine.x, shrine.y - 46, `${wDef.name} +${nextLv} 锻造成功!`, '#fb923c');
          showLootBanner(
            `棕熊铁匠锻造：${wDef.name} +${nextLv}`,
            '当前武器伤害永久提升 +20%！（可跨层叠加保留）',
            wDef
          );
        }
      } else if (shrine.kind === 'statue') {
        spawnInteractAnim('statue', shrine.x, shrine.y - 8, '#f43f5e', 1180);
        if (sim.hp > 1) sim.hp -= 1;
        sim.critChance = Math.max(sim.critChance, Math.min(0.75, sim.critChance + 0.1));
        grantClassWeapon('legendary', '深渊雕像献祭', shrine.x, shrine.y - 10);
      } else {
        // Lucky Gacha Machine!
        spawnInteractAnim('gacha', shrine.x, shrine.y - 18, '#facc15', 1260);
        const roll = Math.random();
        if (roll < 0.45) {
          grantClassWeapon('elite', '幸运盲盒大奖', shrine.x, shrine.y - 10);
        } else if (roll < 0.72) {
          sim.critChance = Math.max(sim.critChance, Math.min(0.75, sim.critChance + 0.15));
          spawnText(shrine.x, shrine.y - 46, '幸运暴击祝福 +15%!', '#facc15');
          showLootBanner('幸运盲盒：暴击光环！', '本局所有武器暴击率永久 +15%（暴击造成 1.6 倍伤害）！');
        } else {
          const bRules = getBindingRules();
          if (bRules.maxHpCap === null) {
            sim.maxHp = Math.max(sim.maxHp, Math.min(DEFAULT_MAX_HP_CAP, sim.maxHp + 1));
          }
          if (!bRules.noHeal) {
            sim.hp = sim.maxHp;
          }
          const fullySealed = bRules.maxHpCap !== null && bRules.noHeal;
          spawnText(
            shrine.x,
            shrine.y - 46,
            fullySealed
              ? '束缚生效：幸运金心已被封印'
              : bRules.maxHpCap !== null
                ? '脆壳之锁：血限已锁，生命回满!'
                : bRules.noHeal
                  ? '断泉之锁：+1最大生命（禁回血）!'
                  : '幸运金心：+1最大生命 & 满血!',
            '#f472b6'
          );
          showLootBanner(
            '幸运盲盒：福瑞金心！',
            fullySealed
              ? '深渊束缚生效：生命上限与回血均已被封印。'
              : bRules.maxHpCap !== null
                ? '脆壳之锁生效：生命上限已锁定，已回复全部生命！'
                : bRules.noHeal
                  ? '断泉之锁生效：最大生命值 +1（禁止回血）！'
                  : '最大生命值 +1 并回复全部生命！'
          );
        }
      }
      persistRunFnRef.current(false);
    };

    const tick = (now: number) => {
      raf = 0;
      rafIdRef.current = 0;
      if (disposed || isExitingRef.current) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      const rawDt = Math.min(32, Math.max(0, now - lastTime));
      lastTime = now;

      const sim = simRef.current;
      const map = floorMapRef.current;
      const room: RoguelikeRoomDef = map.rooms[sim.roomId] ?? map.rooms[map.startRoomId];
      const prog = floorProgressRef.current;

      if (externalDialogOccluded) {
        clearAllInputsRef.current();
        if (!pausedFrameRendered || lastPausedRoomId !== room.id) {
          renderFrame(now);
          pausedFrameRendered = true;
          lastPausedRoomId = room.id;
        }
        return;
      }

      if (
        showClassSelectRef.current ||
        showKeybindsRef.current ||
        editingTouchLayoutRef.current ||
        victoryCertRef.current !== null ||
        mapExpandedRef.current ||
        showInstructorRef.current ||
        showAdminRef.current ||
        showCodexRef.current ||
        hallOfGodsOpenRef.current ||
        trainingPickerOpenRef.current ||
        relicDraftRef.current !== null ||
        bossPostDraftRef.current !== null ||
        bossRushClearedRef.current ||
        menuOpenRef.current ||
        popupRef.current !== null ||
        endlessIntermissionRef.current !== null ||
        endlessGameOverRef.current !== null
      ) {
        if (!pausedFrameRendered || lastPausedRoomId !== room.id) {
          renderFrame(now);
          pausedFrameRendered = true;
          lastPausedRoomId = room.id;
        }
        scheduleNextFrame();
        return;
      }
      pausedFrameRendered = false;

      if (trainingModeRef.current) {
        sim.soul = 100;
        sim.hp = sim.maxHp;
      }

      // Accumulate exact active play duration & max combo for 3-6 Victory Hall Certificate
      if (!sim.trophyLifted && !trainingModeRef.current && !isParkourModeRef.current) {
        sim.runElapsedMs += rawDt;
        if (sim.enemies.some((e) => e.kind === 'boss' && e.hp > 0)) {
          sim.bossFightElapsedMs += rawDt;
        }
      }
      if (sim.comboCount > sim.maxCombo) {
        sim.maxCombo = sim.comboCount;
      }
      if (sim.trophyCelebrateMs > 0) {
        sim.trophyCelebrateMs = Math.max(0, sim.trophyCelebrateMs - rawDt);
        const rawStep = rawDt / 16.67;
        if (Math.random() < 1 - Math.pow(1 - 0.35, rawStep)) {
          spawnRainbowConfetti(
            sim.px + (Math.random() - 0.5) * 140,
            sim.py - 55 - Math.random() * 55,
            5,
            3.2
          );
        }
      }

      // Tick real-time canvas callout banners (animate smoothly right through hit-stop!)
      if (sim.bossPhaseCutIn) {
        sim.bossPhaseCutIn.elapsedMs += rawDt;
        if (sim.bossPhaseCutIn.elapsedMs >= sim.bossPhaseCutIn.durationMs) {
          sim.bossPhaseCutIn = null;
        }
      }
      if (sim.comboCallout) {
        sim.comboCallout.elapsedMs += rawDt;
        if (sim.comboCallout.elapsedMs >= sim.comboCallout.durationMs) {
          sim.comboCallout = null;
        }
      }
      if (sim.secretBanner) {
        sim.secretBanner.elapsedMs += rawDt;
        if (sim.secretBanner.elapsedMs >= sim.secretBanner.durationMs) {
          sim.secretBanner = null;
        }
      }
      if (sim.synergyBanner) {
        sim.synergyBanner.elapsedMs += rawDt;
        if (sim.synergyBanner.elapsedMs >= sim.synergyBanner.durationMs) {
          sim.synergyBanner = null;
        }
      }

      if (sim.hitstopMs > 0) {
        sim.hitstopMs = Math.max(0, Math.min(MAX_HITSTOP_MS, sim.hitstopMs) - rawDt);
        // Buffer discrete player inputs THROUGH hit-stop so presses during impact never feel dropped!
        const kbFreeze = keybindsRef.current;
        if (isActionInSet(kbFreeze, 'jump', sim.justPressed)) {
          sim.jumpBufferMs = 150;
          sim.airJumpBuffered = true;
        }
        if (isActionInSet(kbFreeze, 'dash', sim.justPressed)) sim.dashBufferMs = 140;
        if (isActionInSet(kbFreeze, 'attack', sim.justPressed)) sim.attackBufferMs = 135;
        if (isActionInSet(kbFreeze, 'spell', sim.justPressed)) sim.spellBufferMs = 135;
        if (isActionInSet(kbFreeze, 'heal', sim.justPressed)) sim.healBufferMs = 135;
        sim.justPressed.clear();
        // Keep directional kick + Trauma² summed-sine camera shake decaying smoothly in real time during hit-stop!
        const shakeMult = screenShakeEnabledRef.current ? 1 : 0;
        const sh = stepCameraShakeOnly(sim.cam, rawDt);
        const tShake = stepTraumaShake(rawDt);
        sim.camRenderX = Math.round(sim.cam.x) + (sh.shakeOffsetX + tShake.ox) * shakeMult;
        sim.camRenderY = Math.round(sim.cam.y) + (sh.shakeOffsetY + tShake.oy) * shakeMult;
        renderFrame(now);
        scheduleNextFrame();
        return;
      }

      if (sim.arrivalBeamMs > 0) sim.arrivalBeamMs = Math.max(0, sim.arrivalBeamMs - rawDt);

      // Readable Normal-Mode Death Sequence (~760ms): crisp input freeze + dark crimson vignette + lethal source banner before bench reunion!
      if (sim.deathSequence) {
        sim.deathSequence.elapsedMs += rawDt;
        sim.justPressed.clear();
        const shakeMult = screenShakeEnabledRef.current ? 1 : 0;
        const sh = stepCameraShakeOnly(sim.cam, rawDt);
        const tShake = stepTraumaShake(rawDt);
        sim.camRenderX = Math.round(sim.cam.x) + (sh.shakeOffsetX + tShake.ox) * shakeMult;
        sim.camRenderY = Math.round(sim.cam.y) + (sh.shakeOffsetY + tShake.oy) * shakeMult;
        for (const r of sim.shockRings) {
          r.life -= rawDt;
          r.radius = r.maxRadius * (1 - r.life / r.maxLife);
        }
        compactInPlace(sim.shockRings, (r) => r.life > 0);
        for (const pt of sim.particles) {
          pt.x += pt.vx * (rawDt / 16.67);
          pt.y += pt.vy * (rawDt / 16.67);
          pt.vy += (pt.gravity ?? 0) * (rawDt / 16.67);
          pt.life -= rawDt;
        }
        compactInPlace(sim.particles, (p) => p.life > 0);
        if (sim.deathSequence.elapsedMs >= sim.deathSequence.durationMs) {
          const targetRoom = sim.checkpointRoom || map.startRoomId;
          sim.deathSequence = null;
          sim.hp = sim.maxHp;
          sim.soul = Math.floor(sim.soul / 2);
          enterRoom(targetRoom, sim.checkpointX, sim.checkpointY);
          sim.invulnMs = 1100;
          spawnRing(sim.px, sim.py - 18, 44, '#fef08a', 320);
          spawnText(sim.px, sim.py - 44, '灵魂在长椅旁重新凝聚', '#fef08a');
        }
        renderFrame(now);
        scheduleNextFrame();
        return;
      }

      // Smooth 940ms Portal-Warp Floor Transition state machine!
      if (sim.floorTransition) {
        const ft = sim.floorTransition;
        ft.elapsedMs += rawDt;
        if (!ft.swapped && ft.elapsedMs >= ft.closeMs) {
          ft.swapped = true;
          inFloorTransitionSwapRef.current = true;
          try {
            ft.onSwap();
          } finally {
            inFloorTransitionSwapRef.current = false;
          }
        }
        const totalMs = ft.closeMs + ft.holdMs + ft.openMs;
        if (ft.elapsedMs >= totalMs) {
          sim.floorTransition = null;
          setWebGL2ManualTransition(canvasRef.current, null);
        }
        // Freeze controls only during Close + Hold (660ms); player regains instant control during Open!
        if (ft.elapsedMs < ft.closeMs + ft.holdMs) {
          for (const r of sim.shockRings) {
            r.life -= rawDt;
            r.radius = r.maxRadius * (1 - r.life / r.maxLife);
          }
          compactInPlace(sim.shockRings, (r) => r.life > 0);
          renderFrame(now);
          scheduleNextFrame();
          return;
        }
      }

      // Wave 13: Real-time slow-mo window decay (world sim scales cleanly while camera shake & UI decay in real time!)
      const slowMoScale =
        sim.bossKillSlowMoMs > 0
          ? 0.24
          : sim.perfectDodgeSlowMoMs > 0
            ? 0.32
            : 1;
      if (sim.bossKillSlowMoMs > 0) {
        sim.bossKillSlowMoMs = Math.max(0, sim.bossKillSlowMoMs - rawDt);
      }
      if (sim.perfectDodgeSlowMoMs > 0) {
        sim.perfectDodgeSlowMoMs = Math.max(0, sim.perfectDodgeSlowMoMs - rawDt);
      }
      if (sim.perfectDodgeCooldownMs > 0) {
        sim.perfectDodgeCooldownMs = Math.max(0, sim.perfectDodgeCooldownMs - rawDt);
      }
      if (sim.perfectDodgeCounterMs > 0) {
        sim.perfectDodgeCounterMs = Math.max(0, sim.perfectDodgeCounterMs - rawDt);
      }
      const dt = rawDt * slowMoScale;
      const step = dt / 16.67;
      const keys = sim.keys;
      const jp = sim.justPressed;

      if (sim.invulnMs > 0) sim.invulnMs -= dt;
      if (sim.dashInvulnMs > 0) sim.dashInvulnMs -= dt;
      if (sim.pogoGraceMs > 0) sim.pogoGraceMs -= dt;
      if (sim.dropThroughMs > 0) sim.dropThroughMs -= dt;
      if (sim.exitLockMs > 0) sim.exitLockMs -= dt;
      if (sim.dashMs > 0) {
        sim.dashMs = Math.max(0, sim.dashMs - dt);
      } else if (sim.dashCooldownMs > 0) {
        sim.dashCooldownMs = Math.max(0, sim.dashCooldownMs - dt);
      }
      if (sim.dashSlashWindowMs > 0) sim.dashSlashWindowMs -= dt;
      if (sim.parrySurgeMs > 0) sim.parrySurgeMs -= dt;
      if (sim.slashCooldownMs > 0) sim.slashCooldownMs -= dt;
      if (sim.spellCooldownMs > 0) sim.spellCooldownMs -= dt;
      if (sim.weaponRecoilMs > 0) sim.weaponRecoilMs -= dt;
      if (sim.swingAnimMs > 0) sim.swingAnimMs -= dt;
      if (sim.meleeComboResetMs > 0) {
        sim.meleeComboResetMs -= dt;
        if (sim.meleeComboResetMs <= 0) sim.meleeComboStep = 0;
      }
      if (sim.meowSoundCdMs > 0) sim.meowSoundCdMs -= dt;
      if (sim.whipSpeedBuffMs > 0) sim.whipSpeedBuffMs -= dt;
      if (sim.whipCritBonusMs > 0) {
        sim.whipCritBonusMs -= dt;
        if (sim.whipCritBonusMs <= 0) sim.whipCritBonus = 0;
      }
      if (sim.coyoteMs > 0) sim.coyoteMs = Math.max(0, sim.coyoteMs - dt);
      if (sim.jumpBufferMs > 0) {
        sim.jumpBufferMs = Math.max(0, sim.jumpBufferMs - dt);
        if (sim.jumpBufferMs <= 0) sim.airJumpBuffered = false;
      }
      if (sim.dashBufferMs > 0) sim.dashBufferMs = Math.max(0, sim.dashBufferMs - dt);
      if (sim.attackBufferMs > 0) sim.attackBufferMs = Math.max(0, sim.attackBufferMs - dt);
      if (sim.spellBufferMs > 0) sim.spellBufferMs = Math.max(0, sim.spellBufferMs - dt);
      if (sim.healBufferMs > 0) sim.healBufferMs = Math.max(0, sim.healBufferMs - dt);
      if (sim.soulRejectFeedbackCdMs > 0) {
        sim.soulRejectFeedbackCdMs = Math.max(0, sim.soulRejectFeedbackCdMs - dt);
      }
      if (sim.grazeCdMs > 0) sim.grazeCdMs = Math.max(0, sim.grazeCdMs - dt);
      // Area-preserving player squash & stretch spring-back (easeOutBack + exponential settle cleanly to 1.0, 1.0!)
      if (sim.scaleTimerMs > 0) {
        sim.scaleTimerMs = Math.max(0, sim.scaleTimerMs - dt);
        if (sim.scaleTimerMs <= 0) {
          sim.playerScaleX = 1;
          sim.playerScaleY = 1;
        } else {
          const p = easeOutBack(1 - sim.scaleTimerMs / sim.scaleDurMs);
          sim.playerScaleX = sim.scaleStartX + (1 - sim.scaleStartX) * p;
          sim.playerScaleY = sim.scaleStartY + (1 - sim.scaleStartY) * p;
        }
      } else if (Math.abs(sim.playerScaleX - 1) > 0.002 || Math.abs(sim.playerScaleY - 1) > 0.002) {
        const damp = Math.min(1, (dt / 1000) * 16);
        sim.playerScaleX += (1 - sim.playerScaleX) * damp;
        sim.playerScaleY += (1 - sim.playerScaleY) * damp;
        if (Math.abs(sim.playerScaleX - 1) <= 0.002) sim.playerScaleX = 1;
        if (Math.abs(sim.playerScaleY - 1) <= 0.002) sim.playerScaleY = 1;
      }
      if (sim.enemyHitPopMap.size > 0) {
        for (const [eid, rem] of sim.enemyHitPopMap.entries()) {
          const next = rem - dt;
          if (next <= 0) sim.enemyHitPopMap.delete(eid);
          else sim.enemyHitPopMap.set(eid, next);
        }
      }
      if (sim.comboTimerMs > 0) {
        sim.comboTimerMs -= dt;
        if (sim.comboTimerMs <= 0) {
          sim.comboCount = 0;
          sim.comboMilestoneReached = 0;
        }
      }
      if (sim.summonTargetTimerMs > 0) {
        sim.summonTargetTimerMs -= dt;
        if (sim.summonTargetTimerMs <= 0) sim.summonTargetId = null;
      }
      if (sim.umbrellaParticleCdMs > 0) sim.umbrellaParticleCdMs -= dt;
      if (sim.broomHoverMs > 0) sim.broomHoverMs = Math.max(0, sim.broomHoverMs - dt);
      if (sim.musicBoostMs > 0) sim.musicBoostMs = Math.max(0, sim.musicBoostMs - dt);
      if (sim.grappleCooldownMs > 0) sim.grappleCooldownMs = Math.max(0, sim.grappleCooldownMs - dt);
      if (sim.skateKickflipMs > 0) sim.skateKickflipMs = Math.max(0, sim.skateKickflipMs - dt);
      if (sim.skateRamCdMs > 0) sim.skateRamCdMs = Math.max(0, sim.skateRamCdMs - dt);

      const curWeaponId =
        inventoryRef.current[activeSlotRef.current] ??
        inventoryRef.current[0] ??
        getFurryClassDef(classRef.current).starterWeaponId;
      const curWeapon = getFurryWeaponDef(curWeaponId);
      const curQuirk = getWeaponQuirk(curWeapon);
      const forgeMult = 1 + (upgradesRef.current[curWeapon.id] ?? 0) * 0.2;
      const effDmg = Math.round(curWeapon.damage * forgeMult * 10) / 10;
      const kb = keybindsRef.current;
      const cutscenePlaying = isCutsceneActive(sim.cam);

      // Arcane Flow passive soul trickle when holding spellbooks / alchemy flasks
      const tickSoulCap =
        isParkourModeRef.current || trainingModeRef.current
          ? 100
          : getBindingRules().maxSoulCap;
      if (curQuirk.kind === 'arcaneFlow' && !cutscenePlaying && sim.soul < tickSoulCap) {
        sim.arcaneSoulAccumMs += dt;
        if (sim.arcaneSoulAccumMs >= 400) {
          sim.arcaneSoulAccumMs -= 400;
          sim.soul = Math.min(tickSoulCap, sim.soul + 1);
        }
      }

      // Endless Abyss Tower — 星穹赐福 (blessed) affix faster passive soul regen!
      if (
        endlessTowerRef.current.active &&
        endlessTowerRef.current.affixId === 'blessed' &&
        !cutscenePlaying &&
        sim.soul < tickSoulCap
      ) {
        endlessSoulAccumRef.current += dt;
        if (endlessSoulAccumRef.current >= 180) {
          endlessSoulAccumRef.current -= 180;
          sim.soul = Math.min(tickSoulCap, sim.soul + 1);
        }
      }

      // ---- 1. PLAYER INPUT ----
      let moveLeft = !cutscenePlaying && isActionInSet(kb, 'moveLeft', keys);
      let moveRight = !cutscenePlaying && isActionInSet(kb, 'moveRight', keys);
      const holdUp = !cutscenePlaying && isActionInSet(kb, 'up', keys);
      const holdDown = !cutscenePlaying && isActionInSet(kb, 'down', keys);
      if (!cutscenePlaying && isActionInSet(kb, 'jump', jp)) {
        sim.jumpBufferMs = 150;
        sim.airJumpBuffered = true;
      }
      if (!cutscenePlaying && isActionInSet(kb, 'dash', jp)) sim.dashBufferMs = 140;
      if (!cutscenePlaying && isActionInSet(kb, 'attack', jp)) sim.attackBufferMs = 135;
      if (!cutscenePlaying && isActionInSet(kb, 'spell', jp)) sim.spellBufferMs = 135;
      if (!cutscenePlaying && isActionInSet(kb, 'heal', jp)) sim.healBufferMs = 135;
      let wantJump = !cutscenePlaying && sim.jumpBufferMs > 0;
      let holdJump = !cutscenePlaying && isActionInSet(kb, 'jump', keys);
      let wantAttack =
        !cutscenePlaying &&
        (sim.attackBufferMs > 0 || isActionInSet(kb, 'attack', jp) || isActionInSet(kb, 'attack', keys));
      let wantDash = !cutscenePlaying && sim.dashBufferMs > 0;
      let wantSpell = !cutscenePlaying && sim.spellBufferMs > 0;
      let wantHeal = !cutscenePlaying && sim.healBufferMs > 0;
      let wantInteract = !cutscenePlaying && isActionInSet(kb, 'interact', jp);

      // Hollow Knight Style Bench Sitting State Machine!
      // While seated on a resting bench, player rests peacefully until moving, jumping, attacking, dashing, or pressing [E] again.
      if (sim.benchSitting) {
        sim.benchSitTimeMs += dt;
        const standTrigger =
          moveLeft ||
          moveRight ||
          wantJump ||
          wantDash ||
          wantAttack ||
          wantSpell ||
          wantHeal ||
          sim.invulnMs > 0 ||
          (wantInteract && sim.benchSitTimeMs > 220);

        if (standTrigger) {
          const stoodByInteractOnly =
            wantInteract && !moveLeft && !moveRight && !wantJump && !wantDash && !wantAttack && !wantSpell;
          sim.benchSitting = false;
          sim.benchSitTimeMs = 0;
          spawnParticles(sim.px, sim.py - 4, '#fef3c7', 6, 1.5, 0.04);
          if (stoodByInteractOnly) {
            sim.vy = -2.2;
            wantInteract = false;
          }
        } else {
          // Stay peacefully seated on the wrought-iron bench
          sim.px = sim.benchX - 2;
          sim.py = sim.benchY;
          sim.vx = 0;
          sim.vy = 0;
          sim.grounded = true;
          sim.facing = 1;
          if (Math.random() < 1 - Math.pow(1 - 0.035, step)) {
            spawnParticles(
              sim.benchX - 2 + (Math.random() - 0.5) * 16,
              sim.benchY - 22,
              '#fef08a',
              1,
              0.55,
              -0.02,
              'star',
              '#ffffff'
            );
          }
          moveLeft = false;
          moveRight = false;
          wantJump = false;
          holdJump = false;
          wantAttack = false;
          wantDash = false;
          wantSpell = false;
          wantHeal = false;
          wantInteract = false;
        }
      }

      if (cutscenePlaying && (isActionInSet(kb, 'jump', jp) || isActionInSet(kb, 'attack', jp))) {
        skipCutscene(sim.cam);
      }
      if ((wantAttack || wantSpell) && inspectedWeaponIdxRef.current !== null) {
        setInspectedWeaponIdx(null);
      }

      const useTouchAutoAim =
        touchControlsEnabledRef.current && now - lastRealMouseMoveRef.current > 2000;
      if (useTouchAutoAim) {
        if (moveLeft && !moveRight) sim.facing = -1;
        else if (moveRight && !moveLeft) sim.facing = 1;

        const playerAimY = sim.py - 18;
        if (!sim.grounded && holdDown) {
          // Air Down + Attack -> Hammer Slam / Down Pogo straight down
          sim.mouseWorldX = sim.px;
          sim.mouseWorldY = playerAimY + 140;
          sim.mouseScreenX = Math.max(0, Math.min(VIEW_W, sim.mouseWorldX - sim.camRenderX));
          sim.mouseScreenY = Math.max(0, Math.min(VIEW_H, sim.mouseWorldY - sim.camRenderY));
          sim.aimAngle = Math.PI / 2;
          sim.mouseActive = false;
        } else {
          let bestEnemy: ActiveEnemy | null = null;
          let bestDist = 520;
          for (const en of sim.enemies) {
            if (en.hp <= 0) continue;
            const ex = en.x;
            const ey = en.y - en.h * 0.5;
            if (
              ex < sim.camRenderX - 36 ||
              ex > sim.camRenderX + VIEW_W + 36 ||
              ey < sim.camRenderY - 36 ||
              ey > sim.camRenderY + VIEW_H + 36
            ) {
              continue;
            }
            const d = Math.hypot(ex - sim.px, ey - playerAimY);
            if (d <= bestDist) {
              bestDist = d;
              bestEnemy = en;
            }
          }

          if (bestEnemy) {
            const tx = bestEnemy.x;
            const ty = bestEnemy.y - bestEnemy.h * 0.5;
            sim.mouseWorldX = tx;
            sim.mouseWorldY = ty;
            sim.mouseScreenX = Math.max(0, Math.min(VIEW_W, tx - sim.camRenderX));
            sim.mouseScreenY = Math.max(0, Math.min(VIEW_H, ty - sim.camRenderY));
            sim.aimAngle = Math.atan2(ty - playerAimY, tx - sim.px);
            sim.mouseActive = true;
            if (wantAttack || (!moveLeft && !moveRight)) {
              sim.facing = Math.cos(sim.aimAngle) >= 0 ? 1 : -1;
            }
          } else {
            const tx = sim.px + sim.facing * 200;
            const ty = playerAimY + (holdUp ? -140 : holdDown ? 140 : 0);
            sim.mouseWorldX = tx;
            sim.mouseWorldY = ty;
            sim.mouseScreenX = Math.max(0, Math.min(VIEW_W, tx - sim.camRenderX));
            sim.mouseScreenY = Math.max(0, Math.min(VIEW_H, ty - sim.camRenderY));
            sim.aimAngle = Math.atan2(ty - playerAimY, tx - sim.px);
            sim.mouseActive = false;
          }
        }
      } else {
        sim.mouseWorldX = sim.mouseScreenX + sim.camRenderX;
        sim.mouseWorldY = sim.mouseScreenY + sim.camRenderY;
        if (sim.mouseActive) {
          sim.aimAngle = Math.atan2(sim.mouseWorldY - (sim.py - 18), sim.mouseWorldX - sim.px);
          sim.facing = Math.cos(sim.aimAngle) >= 0 ? 1 : -1;
        } else {
          sim.aimAngle = holdUp
            ? -Math.PI / 2
            : !sim.grounded && holdDown
            ? Math.PI / 2
            : sim.facing === 1
            ? 0
            : Math.PI;
        }
      }

      // Hollow Knight Style Look-Up / Look-Down Camera Peek (Hold Up/Down while standing to inspect hazards above/below!)
      const canPeek =
        !cutscenePlaying &&
        !sim.floorTransition &&
        sim.grounded &&
        Math.abs(sim.vx) < 0.5 &&
        sim.dashMs <= 0 &&
        holdUp !== holdDown;
      if (canPeek) {
        const desiredDir: -1 | 1 = holdUp ? -1 : 1;
        if (sim.cameraPeekDir !== desiredDir) {
          sim.cameraPeekDir = desiredDir;
          sim.cameraPeekHoldMs = 0;
        } else {
          sim.cameraPeekHoldMs = Math.min(1000, sim.cameraPeekHoldMs + dt);
        }
      } else {
        sim.cameraPeekDir = 0;
        sim.cameraPeekHoldMs = 0;
      }
      const targetPeekOffsetY =
        sim.cameraPeekDir !== 0 && sim.cameraPeekHoldMs >= 260 ? sim.cameraPeekDir * 150 : 0;
      const peekAlpha = 1 - Math.exp(-8.5 * (dt / 1000));
      sim.cameraPeekOffsetY += (targetPeekOffsetY - sim.cameraPeekOffsetY) * peekAlpha;
      if (Math.abs(sim.cameraPeekOffsetY) < 0.4 && targetPeekOffsetY === 0) {
        sim.cameraPeekOffsetY = 0;
      }

      // NATIVE SHADOW DASH (Phases through projectiles, enemies, spikes & sawblades! Scaled by Agility talent & Relics)
      // Wave 13: Dash-Cancel cleanly interrupts attack backswing / recovery / charge / dive-slam!
      const agiLv = talentsRef.current.agility;
      const moveRelic = getRelicBonuses();
      if (wantDash && sim.dashCooldownMs <= 0) {
        const isDashCancelingAttack =
          sim.swingAnimMs > 0 ||
          sim.slashCooldownMs > 0 ||
          sim.weaponRecoilMs > 0 ||
          sim.chargeActive ||
          sim.diveSlamActive;
        if (isDashCancelingAttack) {
          sim.swingAnimMs = 0;
          sim.weaponRecoilMs = 0;
          sim.slashCooldownMs = Math.min(
            sim.slashCooldownMs,
            Math.max(55, Math.round(curWeapon.cooldown * 0.55))
          );
          sim.chargeActive = false;
          sim.chargeMs = 0;
          sim.chargeMaxedNotified = false;
          sim.diveSlamActive = false;
        }
        sim.dashBufferMs = 0;
        triggerPlayerSquash(1.24, 0.82, 155);
        const dashDir: -1 | 1 =
          moveLeft && !moveRight ? -1 : moveRight && !moveLeft ? 1 : sim.facing;
        const dashOriginX = sim.px;
        const dashOriginY = sim.py - 16;
        const dashCd = Math.max(
          140,
          Math.round(
            420 *
              (1 - 0.15 * agiLv) *
              moveRelic.dashCdMult *
              runBonusesRef.current.bonusDashCdMult
          )
        );
        sim.dashMs = 175;
        const totalDashCycleMs = 175 + dashCd;
        sim.dashInvulnMs = Math.max(
          sim.dashInvulnMs,
          Math.min(220, Math.max(175, Math.round(totalDashCycleMs * 0.65)))
        );
        sim.dashSlashWindowMs = 390; // Press Attack during or right after dash for Dash-Slash!
        sim.didDodgeThisDash = false;
        sim.dashCooldownMs = dashCd;
        sim.vy = 0;
        sim.vx = dashDir * 9.4;
        // Emit 1st of 3 crisp fading pixel silhouette dash ghosts immediately at origin
        pushAfterimage(sim, {
          x: Math.round(dashOriginX),
          y: Math.round(sim.py),
          color: curWeapon.colorOuter,
          coreColor: curWeapon.colorCore,
          facing: dashDir,
          scaleX: 1.24,
          scaleY: 0.8,
          nowSnap: now,
          life: 210,
          maxLife: 210,
        });
        if (isDashCancelingAttack) {
          // Crisp extra afterimage burst on Dash-Cancel out of attack recovery!
          pushAfterimage(sim, {
            x: Math.round(dashOriginX - dashDir * 7),
            y: Math.round(sim.py),
            color: '#38bdf8',
            coreColor: '#ffffff',
            facing: dashDir,
            scaleX: 1.3,
            scaleY: 0.76,
            nowSnap: now,
            life: 235,
            maxLife: 235,
          });
          pushAfterimage(sim, {
            x: Math.round(dashOriginX - dashDir * 14),
            y: Math.round(sim.py),
            color: '#7dd3fc',
            coreColor: '#e0f2fe',
            facing: dashDir,
            scaleX: 1.18,
            scaleY: 0.84,
            nowSnap: now,
            life: 195,
            maxLife: 235,
          });
          spawnParticles(dashOriginX, dashOriginY, '#e0f2fe', 6, 3.2, 0, 'spark', '#38bdf8');
        }
        sim.dashGhostsLeft = 2;
        sim.dashTrailCdMs = 52;
        if (moveRelic.hasDashBomb) {
          pushBoundedDropOldest(
            sim.dashBombs,
            {
              x: dashOriginX,
              y: dashOriginY,
              fuseMs: 350,
              maxFuseMs: 350,
              radius: 78,
              damage: Number((2.8 + floorMapRef.current.stage * 1.4).toFixed(1)),
            },
            MAX_DASH_BOMBS
          );
          spawnParticles(dashOriginX, dashOriginY, '#facc15', 6, 2.2, 0.04, 'star', '#fef08a');
        }
        if (curQuirk.kind === 'broomHover' && !sim.grounded) {
          sim.broomHoverMs = 340;
          spawnParticles(sim.px, sim.py - 8, curWeapon.colorCore, 10, 2.4, -0.02, 'star', '#fef08a');
        }
        soundEngine.playDash();
        addShake(sim.cam, 2.2, 85, dashDir, 0);
        spawnPixelfx(
          'dashCone',
          sim.px,
          sim.py - 18,
          dashDir === 1 ? 0 : Math.PI,
          curWeapon.colorOuter,
          '#e0f2fe',
          1.15,
          290
        );
        spawnRing(sim.px, sim.py - 18, 30, '#38bdf8', 220);
        spawnParticles(sim.px, sim.py - 18, '#a5f3fc', 14, 3.0, 0);
      }

      // Skateboard Turbo Ramp-Up (run for 380ms on skateboard -> +30% Turbo Speed + sparks!)
      if (curQuirk.kind === 'skateboardBoost') {
        const pushing = (moveLeft !== moveRight) && sim.dashMs <= 0;
        if (pushing && Math.abs(sim.vx) > 1.8) {
          sim.skateRunMs = Math.min(1200, sim.skateRunMs + dt);
          const wasTurbo = sim.skateTurboActive;
          sim.skateTurboActive = sim.skateRunMs >= 380;
          if (!wasTurbo && sim.skateTurboActive) {
            spawnRing(sim.px, sim.py - 4, 24, curWeapon.colorOuter, 200);
            // Visual turbo-skate sparks only — keep player unobstructed!
          }
          if (sim.skateTurboActive && sim.grounded && Math.random() < 1 - Math.pow(1 - 0.35, step)) {
            spawnParticles(sim.px - Math.sign(sim.vx) * 10, sim.py - 2, curWeapon.colorOuter, 1, 1.8, 0.04, 'spark', '#fef08a');
          }
        } else {
          sim.skateRunMs = Math.max(0, sim.skateRunMs - dt * 2.2);
          if (sim.skateRunMs < 120) sim.skateTurboActive = false;
        }
      } else {
        sim.skateRunMs = 0;
        sim.skateTurboActive = false;
      }

      const quirkSpeedMult =
        (curQuirk.kind === 'swiftBackstab' ? 1.12 : curQuirk.kind === 'broomHover' ? 1.1 : 1) *
        (curQuirk.kind === 'skateboardBoost' ? (sim.skateTurboActive ? 1.3 : 1.12) : 1) *
        (sim.musicBoostMs > 0 ? 1.16 : 1) *
        (sim.isUmbrellaGliding ? 1.1 : 1);
      const maxMoveSp =
        3.9 *
        (1 + agiLv * 0.08) *
        quirkSpeedMult *
        moveRelic.speedMult *
        runBonusesRef.current.bonusMoveSpeedMult;
      if (sim.dashTrailCdMs > 0) sim.dashTrailCdMs = Math.max(0, sim.dashTrailCdMs - dt);
      if (sim.dashMs <= 0) {
        if (moveLeft && !moveRight) {
          // Snappy directional reversal acceleration (1.45x braking boost when turning around!)
          const accel = sim.vx > 0.25 ? 1.24 : 0.88;
          sim.vx = Math.max(-maxMoveSp, sim.vx - accel * step);
          if (!sim.mouseActive) sim.facing = -1;
        } else if (moveRight && !moveLeft) {
          const accel = sim.vx < -0.25 ? 1.24 : 0.88;
          sim.vx = Math.min(maxMoveSp, sim.vx + accel * step);
          if (!sim.mouseActive) sim.facing = 1;
        } else {
          sim.vx *= Math.pow(sim.grounded ? 0.68 : 0.84, step);
          if (Math.abs(sim.vx) < 0.1) sim.vx = 0;
        }
      } else if (sim.dashGhostsLeft > 0 && sim.dashTrailCdMs <= 0) {
        sim.dashTrailCdMs = 52;
        sim.dashGhostsLeft -= 1;
        pushAfterimage(sim, {
          x: Math.round(sim.px),
          y: Math.round(sim.py),
          color: curWeapon.colorOuter,
          coreColor: curWeapon.colorCore,
          facing: sim.facing,
          scaleX: sim.playerScaleX,
          scaleY: sim.playerScaleY,
          nowSnap: now,
          life: 195,
          maxLife: 195,
        });
      }

      // NATIVE DOUBLE JUMP + DOWN+JUMP DROP-THROUGH ONE-WAY PLATFORMS!
      if (wantJump) {
        const standingOnOneWay =
          sim.grounded &&
          room.platforms.some(
            (plat) =>
              plat.oneWay &&
              Math.abs(sim.py - plat.y) <= 6 &&
              sim.px + 9 > plat.x &&
              sim.px - 9 < plat.x + plat.w
          );

        if (holdDown && standingOnOneWay) {
          sim.jumpBufferMs = 0;
          sim.airJumpBuffered = false;
          sim.dropThroughMs = 230;
          sim.py += 5;
          sim.vy = 2.6;
          sim.grounded = false;
          sim.coyoteMs = 0;
          triggerPlayerSquash(0.84, 1.18, 130);
          soundEngine.playClick();
          spawnParticles(sim.px, sim.py - 4, '#cbd5e1', 5, 1.4, 0.06);
        } else if (sim.grounded || sim.coyoteMs > 0) {
          sim.jumpBufferMs = 0;
          sim.airJumpBuffered = false;
          if (sim.dashMs > 0) {
            sim.dashMs = 0;
            sim.vx = Math.max(-maxMoveSp * 1.25, Math.min(maxMoveSp * 1.25, sim.vx * 0.72));
          }
          sim.vy = curQuirk.kind === 'skateboardBoost' ? -8.65 : -7.7;
          sim.jumpCutEligible = true;
          sim.grounded = false;
          sim.coyoteMs = 0;
          sim.jumpsLeft = 1;
          triggerPlayerSquash(0.84, 1.20, 165);
          if (curQuirk.kind === 'skateboardBoost') {
            sim.skateKickflipMs = 340;
            spawnParticles(sim.px, sim.py - 2, curWeapon.colorCore, 10, 2.4, 0.03, 'star', curWeapon.colorOuter);
            // Visual spark only — keep player sprite unobstructed during kickflip!
          }
          soundEngine.playJump();
          spawnPixelfx('jumpSmoke', sim.px, sim.py, 0, '#94a3b8', '#f8fafc', 1.0, 280);
          spawnParticles(sim.px, sim.py, '#cbd5e1', 6, 1.6);
        } else if (sim.jumpsLeft > 0 && (isActionInSet(kb, 'jump', jp) || sim.airJumpBuffered)) {
          // Mid-air double jump requires a fresh press (including one buffered during hit-stop!)
          sim.jumpBufferMs = 0;
          sim.airJumpBuffered = false;
          if (sim.dashMs > 0) {
            sim.dashMs = 0;
            sim.vx = Math.max(-maxMoveSp * 1.25, Math.min(maxMoveSp * 1.25, sim.vx * 0.72));
          }
          if (sim.diveSlamActive) {
            sim.diveSlamActive = false;
          }
          sim.vy = curQuirk.kind === 'skateboardBoost' ? -8.15 : -7.35;
          sim.jumpCutEligible = true;
          sim.jumpsLeft -= 1;
          triggerPlayerSquash(0.74, 1.30, 170);
          if (curQuirk.kind === 'skateboardBoost') sim.skateKickflipMs = 320;
          soundEngine.playJump();
          spawnPixelfx(
            'doubleJumpWings',
            sim.px,
            sim.py - 4,
            0,
            curWeapon.colorOuter,
            '#ffffff',
            1.15,
            320
          );
          spawnRing(sim.px, sim.py - 4, 24, '#f8fafc', 220);
          spawnParticles(sim.px, sim.py - 4, '#ffffff', 16, 3.0, 0.02);
        }
      }

      // Variable jump height cut: ONLY applies to normal/double jumps — never damps Uppercut, Bounce Pads, or Pogo!
      if (sim.grounded || sim.vy >= 0) {
        sim.jumpCutEligible = false;
      } else if (sim.jumpCutEligible && sim.vy < -2.6 && !holdJump && sim.dashMs <= 0 && !sim.diveSlamActive) {
        sim.vy *= Math.pow(0.84, step);
      }

      // ---- 2. UNIVERSAL POGO & ALL 24 BEHAVIORS + BOW/MAGE CHARGE + CONTINUOUS CHAIN LIGHTNING ----
      const clsMasteryLv = talentsRef.current.summonMastery;
      const isChainChannelWeapon = curWeapon.behavior === 'mageChain';
      const isBowChargeWeapon = curWeapon.weaponShape === 'bow';
      const isMageChargeWeapon =
        (curWeapon.classId === 'mage' || curWeapon.attackStyle === 'mage') && !isChainChannelWeapon;
      const isChargeableWeapon = isBowChargeWeapon || isMageChargeWeapon;
      const maxChargeMs = Math.max(
        320,
        Math.round(
          (isBowChargeWeapon
            ? 1100 * Math.pow(0.86, clsMasteryLv)
            : 1150 * Math.pow(0.88, clsMasteryLv)) / moveRelic.chargeSpeedMult
        )
      );
      sim.chargeMaxMs = maxChargeMs;

      const attackHeld = !cutscenePlaying && isActionInSet(kb, 'attack', keys);
      const attackJustPressed = !cutscenePlaying && isActionInSet(kb, 'attack', jp);
      if (sim.chainTickCdMs > 0) sim.chainTickCdMs = Math.max(0, sim.chainTickCdMs - dt);

      let shouldFireAttack = false;
      let releaseChargeT = 0;

      const executeDownPogoCheck = (
        pogoDmg: number,
        pogoColor: string,
        pogoKnockDir: -1 | 1 = Math.cos(sim.aimAngle) >= 0 ? 1 : -1,
        skipEnemies = false,
        forceCrit = false
      ) => {
        const pogoRarityMult =
          curWeapon.classId === 'warrior' ? getWarriorRarityRangeMult(curWeapon.rarity) : 1;
        const pogoHitWScale = Math.min(1.45, 1 + (pogoRarityMult - 1) * 0.16);
        const pogoHitHScale = Math.min(1.3, 1 + (pogoRarityMult - 1) * 0.1);
        const pw0 = Math.round(56 * pogoHitWScale);
        const ph0 = Math.round(48 * pogoHitHScale);
        const px0 = sim.px - pw0 * 0.5;
        const py0 = sim.py - 8;

        if (!skipEnemies) {
          weaponSfx.playWeaponAttack(curWeapon, 0, { isPogo: true });
        }
        pushBoundedDropOldest(
          sim.slashEffects,
          {
            x: sim.px,
            y: sim.py + 8,
            angle: Math.PI / 2,
            colorCore: '#ffffff',
            colorOuter: pogoColor,
            rainbow: Boolean(curWeapon.rainbow),
            radius: Math.max(42, Math.round(curWeapon.range * 0.65 * pogoRarityMult)),
            life: 170,
            maxLife: 170,
            style: 'pogo',
            flipDir: sim.swingDir,
            weaponId: curWeapon.id,
            weaponName: curWeapon.name,
            slashMotif: getWeaponVfxProfile(curWeapon.id).slashMotif,
          },
          MAX_SLASH_EFFECTS
        );

        let bounced = false;
        for (const sp of room.spikes) {
          if (aabbOverlap(px0, py0, pw0, ph0, sp.x - 4, sp.y - 4, sp.w + 8, sp.h + 8)) {
            triggerPogoBounce(sim.px, sp.y, '#e2e8f0', '✦ 弹刀!');
            bounced = true;
            break;
          }
        }
        if (!bounced) {
          for (const saw of room.sawblades) {
            const spos = getSawbladePosition(saw, now);
            if (Math.hypot(spos.x - sim.px, spos.y - (sim.py + 16)) <= saw.radius + 32) {
              triggerPogoBounce(spos.x, spos.y - saw.radius * 0.6, '#38bdf8', '✦ 锯齿弹刀!');
              bounced = true;
              break;
            }
          }
        }
        if (!bounced && room.traps) {
          for (const trap of room.traps) {
            if (trap.kind !== 'pendulum') continue;
            const bpos = getPendulumBallPos(trap, now);
            if (Math.hypot(bpos.x - sim.px, bpos.y - (sim.py + 16)) <= trap.ballRadius + 32) {
              triggerPogoBounce(bpos.x, bpos.y - trap.ballRadius * 0.6, '#facc15', '✦ 摆锤弹刀!');
              bounced = true;
              break;
            }
          }
        }
        if (!bounced && sim.bossHazards.length > 0) {
          for (const hz of sim.bossHazards) {
            if (hz.kind !== 'sweeper_wheel' || hz.ageMs < hz.telegraphMs) continue;
            if (Math.hypot(hz.x - sim.px, hz.y - (sim.py + 16)) <= hz.radius + 34) {
              triggerPogoBounce(hz.x, hz.y - hz.radius * 0.6, '#fde047', '✦ 巨轮弹刀!');
              bounced = true;
              break;
            }
          }
        }
        if (!skipEnemies) {
          for (const en of sim.enemies) {
            if (en.hp <= 0) continue;
            if (aabbOverlap(px0, py0, pw0, ph0, en.x - en.w / 2, en.y - en.h, en.w, en.h)) {
              damageEnemy(en, pogoDmg, pogoColor, pogoKnockDir, true, {
                burn: curWeapon.burn,
                lifestealChance: curWeapon.lifestealChance,
                forceCrit,
                skipPogoBounce: bounced,
              });
              bounced = true;
            }
          }
        }
        clearEnemyProjectiles(
          (pr) => aabbOverlap(px0 - 6, py0 - 6, pw0 + 12, ph0 + 12, pr.x - 6, pr.y - 6, 12, 12),
          pogoColor
        );
        return bounced;
      };

      // CONTINUOUS AUTO-TRACKING CHAIN LIGHTNING (Hold Attack -> constant live arc, 0.2s damage tick!)
      if (isChainChannelWeapon && (attackHeld || attackJustPressed)) {
        if (sim.chargeActive) {
          sim.chargeActive = false;
          sim.chargeMs = 0;
          sim.chargeMaxedNotified = false;
        }
        const aimAng = sim.aimAngle;
        const aimCos = Math.cos(aimAng);
        const aimSin = Math.sin(aimAng);
        const knockDir: -1 | 1 = aimCos >= 0 ? 1 : -1;
        const isDownPogo = !sim.grounded && (holdDown || (sim.mouseActive && aimSin > 0.48));
        if (isDownPogo && sim.slashCooldownMs <= 0) {
          executeDownPogoCheck(Math.max(0.8, effDmg * 0.75), curWeapon.colorOuter, knockDir);
          sim.slashCooldownMs = Math.max(180, curWeapon.cooldown);
        }
        const handOriginX = sim.px;
        const handOriginY = sim.py - 18;
        const safeMuzzle = getSafeMuzzle(handOriginX, handOriginY, aimCos, aimSin, 12, room);
        const barrelX = safeMuzzle.x;
        const barrelY = safeMuzzle.y;

        const maxRange = Math.max(260, curWeapon.range);
        const jumps = curWeapon.chainJumps ?? 3;
        const pts: { x: number; y: number }[] = [{ x: barrelX, y: barrelY }];
        const linkedEnemies: ActiveEnemy[] = [];
        const hitSet = new Set<string>();
        let curX = barrelX;
        let curY = barrelY;

        for (let jump = 0; jump < jumps; jump++) {
          let best: ActiveEnemy | null = null;
          let bestScore = Infinity;
          for (const en of sim.enemies) {
            if (en.hp <= 0 || hitSet.has(en.id)) continue;
            const ex = en.x;
            const ey = en.y - en.h / 2;
            if (jump === 0) {
              // Automatically locks onto the nearest enemy within weapon range (slight bias toward cursor if aiming)!
              const dPlayer = Math.hypot(ex - barrelX, ey - barrelY);
              if (dPlayer > maxRange) continue;
              const dCursor = sim.mouseActive
                ? Math.hypot(ex - sim.mouseWorldX, ey - sim.mouseWorldY)
                : dPlayer;
              const score = dPlayer * 0.72 + dCursor * 0.28;
              if (score < bestScore) {
                bestScore = score;
                best = en;
              }
            } else {
              // Chains smoothly to nearby enemies around the last struck target!
              const dBounce = Math.hypot(ex - curX, ey - curY);
              if (dBounce <= 220 && dBounce < bestScore) {
                bestScore = dBounce;
                best = en;
              }
            }
          }
          if (!best) break;
          hitSet.add(best.id);
          linkedEnemies.push(best);
          curX = best.x;
          curY = best.y - best.h / 2;
          pts.push({ x: curX, y: curY });
        }

        if (linkedEnemies.length > 0) {
          // Enemies in range: fire continuous auto-tracking chain lightning!
          sim.activeChannelLightning = {
            points: pts,
            colorCore: curWeapon.colorCore,
            colorOuter: curWeapon.colorOuter,
            life: 1,
            maxLife: 1,
          };
          sim.chainTipCrackling = {
            x: barrelX,
            y: barrelY,
            colorCore: curWeapon.colorCore,
            colorOuter: curWeapon.colorOuter,
          };

          // High-frequency damage tick scaled by weapon cooldown, class mastery & whip speed buff!
          if (sim.chainTickCdMs <= 0) {
            sim.attackBufferMs = 0;
            const chainClassCdMult =
              classRef.current === 'ranger'
                ? 1 / (1 + 0.18 * clsMasteryLv)
                : classRef.current === 'mage'
                ? 1 / (1 + 0.15 * clsMasteryLv)
                : classRef.current === 'student'
                ? 1 / (1 + 0.12 * clsMasteryLv)
                : 1;
            const chainWhipCdMult = sim.whipSpeedBuffMs > 0 ? 0.78 : 1;
            sim.chainTickCdMs = Math.max(
              65,
              Math.round((curWeapon.cooldown || 200) * chainClassCdMult * chainWhipCdMult)
            );
            sim.weaponRecoilMs = 45;
            pushBoundedDropOldest(
              sim.muzzleFlashes,
              {
                x: barrelX,
                y: barrelY,
                angle: aimAng,
                color: curWeapon.colorOuter,
                size: 10,
                life: 75,
                maxLife: 75,
              },
              MAX_MUZZLE_FLASHES
            );
            soundEngine.playLampSwitch(true);
            addShake(sim.cam, 1.4, 55);
            linkedEnemies.forEach((en, idx) => {
              if (en.hp <= 0) return;
              const tickDmg = Math.round(effDmg * Math.max(0.65, 1 - idx * 0.07) * 10) / 10;
              damageEnemy(en, tickDmg, curWeapon.colorOuter, knockDir, false, {
                lightHit: true,
                quietHit: idx > 0,
                knockScale: 0.2,
                soulOrbs: idx === 0 ? 1 : 0,
                burn: curWeapon.burn,
              });
            });
            // Leave brief crackling residual flash on quick taps
            if (!attackHeld) {
              pushBoundedDropOldest(
                sim.chainLightnings,
                {
                  points: pts,
                  colorCore: curWeapon.colorCore,
                  colorOuter: curWeapon.colorOuter,
                  life: 140,
                  maxLife: 140,
                },
                MAX_CHAIN_LIGHTNINGS
              );
            }
          }
        } else {
          // No enemy nearby: hold static crackling charge right at the staff crystal tip!
          sim.activeChannelLightning = null;
          sim.chainTipCrackling = {
            x: barrelX,
            y: barrelY,
            colorCore: curWeapon.colorCore,
            colorOuter: curWeapon.colorOuter,
          };
          if (sim.chainTickCdMs <= 0) {
            sim.attackBufferMs = 0;
            sim.chainTickCdMs = 150;
            // Allow channeled lightning staves to also zap cracked secret walls & breakable props along aim!
            const aimRay = raycastRoom(handOriginX, handOriginY, aimCos, aimSin, room);
            const aimDist = Math.min(280, Math.hypot(aimRay.x2 - barrelX, aimRay.y2 - barrelY));
            const zapEndX = barrelX + aimCos * aimDist;
            const zapEndY = barrelY + aimSin * aimDist;
            const sw = sim.secretWall;
            const hitsSecretWall =
              Boolean(sw && !sw.broken) &&
              segmentIntersectsAABB(
                barrelX,
                barrelY,
                zapEndX,
                zapEndY,
                sw!.x - 24,
                sw!.y - 16,
                sw!.w + 48,
                sw!.h + 32
              );
            const hitsProp = sim.destructibles.some(
              (d) =>
                !d.broken &&
                d.hp > 0 &&
                segmentIntersectsAABB(
                  barrelX,
                  barrelY,
                  zapEndX,
                  zapEndY,
                  d.x - d.w * 0.5 - 16,
                  d.y - d.h - 16,
                  d.w + 32,
                  d.h + 32
                )
            );
            if (hitsSecretWall || hitsProp) {
              damageDestructiblesAlongSegment(barrelX, barrelY, zapEndX, zapEndY, 18);
              pushBoundedDropOldest(
                sim.chainLightnings,
                {
                  points: [
                    { x: barrelX, y: barrelY },
                    { x: zapEndX, y: zapEndY },
                  ],
                  colorCore: curWeapon.colorCore,
                  colorOuter: curWeapon.colorOuter,
                  life: 130,
                  maxLife: 130,
                },
                MAX_CHAIN_LIGHTNINGS
              );
            }
            if (sim.particles.length < 220) {
              const sa = Math.random() * Math.PI * 2;
              sim.particles.push({
                x: barrelX + Math.cos(sa) * 5,
                y: barrelY + Math.sin(sa) * 5,
                vx: Math.cos(sa) * 1.4,
                vy: Math.sin(sa) * 1.4,
                size: 2,
                color: Math.random() > 0.45 ? curWeapon.colorOuter : '#ffffff',
                life: 140,
                maxLife: 140,
                gravity: 0,
              });
            }
          }
        }
      } else {
        sim.activeChannelLightning = null;
        sim.chainTipCrackling = null;
        if (isChargeableWeapon) {
          // Cancel stale charge cleanly if player swapped weapons
          if (sim.chargeActive && sim.chargeWeaponId !== curWeapon.id) {
            sim.chargeActive = false;
            sim.chargeMs = 0;
            sim.chargeMaxedNotified = false;
          }
          if (sim.chargeSparkCdMs > 0) sim.chargeSparkCdMs -= dt;

          const wantDownPogoNow =
            !sim.grounded && (holdDown || (sim.mouseActive && Math.sin(sim.aimAngle) > 0.48));
          if (wantDownPogoNow && (wantAttack || attackJustPressed) && sim.slashCooldownMs <= 0) {
            shouldFireAttack = true;
            releaseChargeT = 0;
            sim.chargeActive = false;
            sim.chargeMs = 0;
            sim.chargeMaxedNotified = false;
          } else if (!sim.chargeActive && sim.slashCooldownMs <= 0) {
            const bufferedAttack = sim.attackBufferMs > 0;
            if ((attackJustPressed || bufferedAttack) && !attackHeld) {
              // Ultra-fast single-frame tap or buffered press: fire normal uncharged arrow/spell immediately!
              shouldFireAttack = true;
              releaseChargeT = 0;
            } else if (attackJustPressed || attackHeld || bufferedAttack) {
              sim.chargeActive = true;
              sim.chargeMs = 0;
              sim.chargeWeaponId = curWeapon.id;
              sim.chargeMaxedNotified = false;
              sim.attackBufferMs = 0;
            }
          } else if (sim.chargeActive) {
            if (attackHeld) {
              sim.chargeMs = Math.min(maxChargeMs, sim.chargeMs + dt);
              // Converging energy sparks while visibly charging (>= 160ms)
              if (sim.chargeMs >= 160 && sim.chargeSparkCdMs <= 0) {
                sim.chargeSparkCdMs = 85;
                const ratio = Math.min(1, (sim.chargeMs - 140) / Math.max(1, maxChargeMs - 140));
                const spAng = Math.random() * Math.PI * 2;
                const spDist = 22 + (1 - ratio) * 18;
                const tipX = sim.px + Math.cos(sim.aimAngle) * 14;
                const tipY = sim.py - 18 + Math.sin(sim.aimAngle) * 14;
                if (sim.particles.length < 220) {
                  sim.particles.push({
                    x: tipX + Math.cos(spAng) * spDist,
                    y: tipY + Math.sin(spAng) * spDist,
                    vx: -Math.cos(spAng) * (1.6 + ratio * 1.4),
                    vy: -Math.sin(spAng) * (1.6 + ratio * 1.4),
                    size: ratio >= 0.95 ? 3 : 2,
                    color: ratio >= 0.95 ? '#fef08a' : curWeapon.colorOuter,
                    life: 210,
                    maxLife: 210,
                    gravity: 0,
                  });
                }
              }
              if (sim.chargeMs >= maxChargeMs && !sim.chargeMaxedNotified) {
                sim.chargeMaxedNotified = true;
                soundEngine.playClick();
                const tipX = sim.px + Math.cos(sim.aimAngle) * 14;
                const tipY = sim.py - 18 + Math.sin(sim.aimAngle) * 14;
                spawnRing(tipX, tipY, 34, '#fef08a', 220);
                spawnParticles(tipX, tipY, '#fef08a', 8, 2.6, 0);
                // Clean charge-ready ring & SFX — no text spam over player head!
              }
            } else {
              // Released attack key -> Fire with scaled charge power!
              releaseChargeT =
                sim.chargeMs < 140
                  ? 0
                  : Math.min(1, (sim.chargeMs - 140) / Math.max(1, maxChargeMs - 140));
              sim.chargeActive = false;
              sim.chargeMs = 0;
              sim.chargeMaxedNotified = false;
              shouldFireAttack = true;
            }
          }
        } else {
          if (sim.chargeActive) {
            sim.chargeActive = false;
            sim.chargeMs = 0;
            sim.chargeMaxedNotified = false;
          }
          shouldFireAttack = !isChainChannelWeapon && wantAttack && sim.slashCooldownMs <= 0;
        }
      }

      if (shouldFireAttack) {
        sim.attackBufferMs = 0;
        const spawnedProjs: SimPlayerProjectile[] = [];
        const spawnedSlashes: WeaponSlashVfx[] = [];
        const aimAng = sim.aimAngle;
        const aimCos = Math.cos(aimAng);
        const aimSin = Math.sin(aimAng);
        const knockDir: -1 | 1 = aimCos >= 0 ? 1 : -1;
        const isDownPogo = !sim.grounded && (holdDown || (sim.mouseActive && aimSin > 0.48));
        const slashAngle = isDownPogo ? Math.PI / 2 : aimAng;
        const classCdMult =
          classRef.current === 'ranger'
            ? 1 / (1 + 0.18 * clsMasteryLv)
            : classRef.current === 'mage'
            ? 1 / (1 + 0.15 * clsMasteryLv)
            : classRef.current === 'student'
            ? 1 / (1 + 0.12 * clsMasteryLv)
            : 1;
        const whipCdMult = sim.whipSpeedBuffMs > 0 ? 0.78 : 1;
        sim.slashCooldownMs = Math.max(45, Math.round(curWeapon.cooldown * classCdMult * whipCdMult));

        // Charge Power Multipliers (0 on quick tap -> full power on max charge!)
        const bowChargeT = isBowChargeWeapon ? releaseChargeT : 0;
        const mageChargeT = isMageChargeWeapon ? releaseChargeT : 0;
        const bowDmgMult = 1 + bowChargeT * 1.8;      // Up to 2.8x arrow damage!
        const bowSpeedMult = 1 + bowChargeT * 0.75;   // Up to 1.75x arrow velocity!
        const bowLifeMult = 1 + bowChargeT * 0.95;    // Up to 1.95x flight time (~3.4x total range!)
        const bowSizeMult = 1 + bowChargeT * 1.25;    // Up to 2.25x arrow hitbox & visual size!
        const bowExtraPierce = bowChargeT >= 0.92 ? 2 : bowChargeT >= 0.5 ? 1 : 0;

        const mageDmgMult = 1 + mageChargeT * 1.7;    // Up to 2.7x spell damage!
        const mageSizeMult = 1 + mageChargeT * 1.35;  // Up to 2.35x spell bullet size!
        const mageSpeedMult = 1 + mageChargeT * 0.3;  // Up to 1.3x spell travel speed!
        const mageLifeMult = 1 + mageChargeT * 0.55;  // Up to 1.55x spell range!
        const mageExtraPierce = mageChargeT >= 0.75 ? 2 : mageChargeT >= 0.38 ? 1 : 0;

        const applySafeFinisherMicroLunge = (dir: -1 | 1, impulseVx = 4.6) => {
          if (sim.dashMs > 0) return;
          const probeX = sim.px + dir * 13;
          const blockedByWall = room.platforms.some(
            (p) => !p.oneWay && aabbOverlap(probeX - 9, sim.py - 32, 18, 30, p.x, p.y, p.w, p.h)
          );
          if (blockedByWall) {
            if (Math.sign(sim.vx) === dir) sim.vx = 0;
            return;
          }
          const nextVx = sim.vx * 0.3 + dir * impulseVx;
          sim.vx = Math.max(-6.6, Math.min(6.6, nextVx));
        };

        const performMeleeSlash = (
          dmg: number,
          colorOuter: string,
          colorCore: string,
          rainbow = false,
          extraRange = 0,
          isSlamBehavior = false
        ): boolean => {
          const comboStep = sim.meleeComboStep;
          sim.meleeComboStep = ((comboStep + 1) % 3) as 0 | 1 | 2;
          sim.meleeComboResetMs = 950;
          sim.swingDir = sim.swingDir === 1 ? -1 : 1;

          const style: MeleeSlashStyle = resolveMeleeSlashStyle(curWeapon);

          // Check Parry Counter Surge buff (earned by slicing enemy bullets!)
          const hasParrySurge = sim.parrySurgeMs > 0;
          if (hasParrySurge) {
            sim.parrySurgeMs = 0;
            // Clean parry ring & SFX — keep player clear!
            pushPlayerProjectile(sim, {
              kind: 'crescentSlash',
              x: sim.px + Math.cos(aimAng) * 16,
              y: sim.py - 18 + Math.sin(aimAng) * 16,
              vx: Math.cos(aimAng) * 11.5,
              vy: Math.sin(aimAng) * 11.5,
              angle: aimAng,
              damage: Math.round(dmg * 1.15 * 10) / 10,
              radius: 13,
              colorCore: '#ffffff',
              colorOuter: '#facc15',
              rainbow,
              life: 620,
              maxLife: 620,
              pierceLeft: 4,
              bouncesLeft: 0,
              gravity: 0,
              burn: curWeapon.burn,
              hitIds: new Set(),
              trail: [{ x: sim.px, y: sim.py - 18 }],
            }, spawnedProjs);
          }
          const surgeMult = hasParrySurge ? 1.45 : 1;

          // Warrior weapon attack range increases by +1x per rarity tier (Common 1x -> Fine 2x -> Epic 3x -> Legendary 4x)!
          const rarityRangeMult =
            curWeapon.classId === 'warrior' ? getWarriorRarityRangeMult(curWeapon.rarity) : 1;
          const masteryRangeMult =
            classRef.current === 'warrior'
              ? 1 + 0.18 * talentsRef.current.summonMastery
              : classRef.current === 'student'
              ? 1 + 0.12 * talentsRef.current.summonMastery
              : 1;

          // ---- SPECIAL 1: DASH-SLASH (Attack during or right after Dash!) ----
          if (sim.dashSlashWindowMs > 0 && !isDownPogo) {
            sim.dashSlashWindowMs = 0;
            sim.swingAnimMs = 185;
            sim.meleeAnimKind = 'thrust';
            const dashSlashInvulnCap = Math.min(
              150,
              Math.round(Math.max(0, sim.dashMs + sim.dashCooldownMs) * 0.55)
            );
            sim.dashInvulnMs = Math.max(sim.dashInvulnMs, dashSlashInvulnCap);
            const dashAng = Math.abs(Math.sin(aimAng)) < 0.4 ? (aimCos >= 0 ? 0 : Math.PI) : aimAng;
            const dCos = Math.cos(dashAng);
            const dSin = Math.sin(dashAng);
            const lungeStartX = sim.px;
            const lungeStartY = sim.py - 18;
            // Secondary anime flash-step lunge!
            sim.vx = dCos * 10.6;
            if (!sim.grounded) sim.vy = Math.min(0, dSin * 3.5);
            for (let ai = 0; ai < 3; ai++) {
              pushAfterimage(sim, {
                x: sim.px - dCos * ai * 14,
                y: sim.py - dSin * ai * 6,
                color: colorOuter,
                coreColor: colorCore,
                facing: sim.facing,
                scaleX: 1.18,
                scaleY: 0.86,
                nowSnap: now,
                life: 210 - ai * 30,
                maxLife: 210,
              });
            }
            const dashReach = Math.round(
              Math.max(115, curWeapon.range * 1.9) * rarityRangeMult * masteryRangeMult
            );
            const endX = lungeStartX + dCos * dashReach;
            const endY = lungeStartY + dSin * dashReach;
            spawnedSlashes.push(
              pushBoundedDropOldest(
                sim.slashEffects,
                {
                  x: lungeStartX + dCos * (dashReach * 0.45),
                  y: lungeStartY + dSin * (dashReach * 0.45),
                  angle: dashAng,
                  colorCore,
                  colorOuter,
                  rainbow,
                  radius: dashReach * 0.56,
                  life: 230,
                  maxLife: 230,
                  style: 'dashSlash',
                  flipDir: sim.swingDir,
                  weaponId: curWeapon.id,
                  weaponName: curWeapon.name,
                },
                MAX_SLASH_EFFECTS
              )
            );
            weaponSfx.playWeaponAttack(curWeapon, comboStep, { isDashSlash: true });
            addShake(sim.cam, 4.0, 125, dCos, dSin);
            // Visual slash & dash trail only — avoid spamming text on every dash-attack!
            const dashDmg = Math.round(dmg * 1.55 * surgeMult * 10) / 10;
            const dashWidth = 30 + 12 * rarityRangeMult;
            for (const en of sim.enemies) {
              if (en.hp <= 0) continue;
              const dSeg = pointToSegmentDist(
                en.x,
                en.y - en.h / 2,
                lungeStartX - dCos * 18,
                lungeStartY - dSin * 18,
                endX,
                endY
              );
              if (dSeg <= dashWidth + Math.max(en.w, en.h) * 0.35) {
                if (style === 'axe' || style === 'greatsword') {
                  en.vulnMs = Math.max(en.vulnMs ?? 0, 3400);
                }
                damageEnemy(en, dashDmg, colorOuter, dCos >= 0 ? 1 : -1, false, {
                  burn: curWeapon.burn,
                  lifestealChance: curWeapon.lifestealChance,
                  forceCrit: hasParrySurge || style === 'katana' || style === 'dagger',
                  knockScale: style === 'axe' || style === 'greatsword' ? 1.3 : 0.75,
                });
              }
            }
            clearEnemyProjectiles(
              (pr) =>
                pointToSegmentDist(pr.x, pr.y, lungeStartX, lungeStartY, endX, endY) <=
                dashWidth + (pr.radius ?? 6),
              colorOuter
            );
            return false;
          }

          // ---- SPECIAL 2: AIR DIVE-SLAM (Hold Down + Attack mid-air with Axe/Hammer/Greatsword!) ----
          if (isDownPogo) {
            const isHeavySlammer =
              style === 'axe' || style === 'greatsword' || style === 'hammer' || isSlamBehavior;
            // If directly above spikes/sawblades, still do safe Pogo bounce; otherwise unleash meteoric Dive-Slam!
            const hazardBelow =
              room.spikes.some(
                (sp) =>
                  sim.px + 24 > sp.x && sim.px - 24 < sp.x + sp.w && sp.y >= sim.py - 6 && sp.y <= sim.py + 120
              ) ||
              room.sawblades.some((saw) => {
                const spos = getSawbladePosition(saw, now);
                return Math.abs(spos.x - sim.px) < saw.radius + 32 && spos.y >= sim.py - 8 && spos.y <= sim.py + 120;
              }) ||
              (room.traps ?? []).some((trap) => {
                if (trap.kind !== 'pendulum') return false;
                const bpos = getPendulumBallPos(trap, now);
                return Math.abs(bpos.x - sim.px) < trap.ballRadius + 32 && bpos.y >= sim.py - 8 && bpos.y <= sim.py + 120;
              }) ||
              sim.bossHazards.some(
                (hz) =>
                  hz.kind === 'sweeper_wheel' &&
                  hz.ageMs >= hz.telegraphMs &&
                  Math.abs(hz.x - sim.px) < hz.radius + 34 &&
                  hz.y >= sim.py - 8 &&
                  hz.y <= sim.py + 120
              );

            if (isHeavySlammer && !hazardBelow && !sim.diveSlamActive) {
              sim.diveSlamActive = true;
              sim.diveSlamDmg = Math.round(dmg * 1.85 * surgeMult * 10) / 10;
              sim.diveSlamRadius = Math.round(92 * rarityRangeMult * masteryRangeMult);
              sim.diveSlamColor = colorOuter;
              sim.diveSlamCore = colorCore;
              sim.diveSlamRainbow = rainbow;
              sim.diveSlamBurn = Boolean(curWeapon.burn);
              sim.diveSlamLifesteal = curWeapon.lifestealChance ?? 0;
              sim.vx *= 0.25;
              sim.vy = 13.8;
              sim.dashInvulnMs = Math.max(sim.dashInvulnMs, 240);
              sim.swingAnimMs = 260;
              sim.meleeAnimKind = 'overhead';
              weaponSfx.playWeaponAttack(curWeapon, 2, { isDiveSlamStart: true });
              spawnRing(sim.px, sim.py - 18, 30, colorOuter, 180);
              // Visual slam trail only — keep player clearly visible!
              return false;
            }

            sim.swingAnimMs = 150;
            sim.meleeAnimKind = 'slash';
            executeDownPogoCheck(dmg * surgeMult, colorOuter, undefined, false, hasParrySurge);
            return false;
          }

          // ---- SPECIAL 3: RISING DRAGON UPPERCUT (Hold Up [W/↑] + Attack! Consumes 1 Jump, max 2 per airtime, resets on landing!) ----
          const canTriggerUppercut =
            holdUp &&
            sim.uppercutsUsedInAir < 2 &&
            (sim.grounded || sim.coyoteMs > 0 || sim.jumpsLeft > 0);
          if (canTriggerUppercut) {
            if (sim.dashMs > 0) {
              sim.dashMs = 0;
              sim.vx = Math.max(-maxMoveSp * 1.25, Math.min(maxMoveSp * 1.25, sim.vx * 0.72));
            }
            if (sim.grounded || sim.coyoteMs > 0) {
              sim.grounded = false;
              sim.coyoteMs = 0;
              sim.jumpsLeft = 1;
            } else {
              sim.jumpsLeft = Math.max(0, sim.jumpsLeft - 1);
            }
            sim.uppercutsUsedInAir += 1;
            sim.swingAnimMs = 195;
            sim.meleeAnimKind = 'overhead';
            sim.vy = curQuirk.kind === 'skateboardBoost' ? -8.65 : -7.7;
            sim.jumpCutEligible = false;
            triggerPlayerSquash(0.74, 1.32, 185);
            // SpriteTrail upward silhouette burst on Rising Dragon Uppercut!
            for (let ui = 0; ui < 3; ui++) {
              pushAfterimage(sim, {
                x: sim.px,
                y: sim.py + ui * 9,
                color: colorOuter,
                coreColor: colorCore,
                facing: sim.facing,
                scaleX: 0.78,
                scaleY: 1.26,
                nowSnap: now,
                life: 230 - ui * 40,
                maxLife: 230,
              });
            }
            const upRange = Math.round(
              Math.max(76, curWeapon.range * 1.25) * rarityRangeMult * masteryRangeMult
            );
            const upHalfW = Math.round(36 * (0.65 + 0.35 * rarityRangeMult));
            weaponSfx.playWeaponAttack(curWeapon, 2, { isUppercut: true });
            addShake(sim.cam, 2.8, 95, 0, -1);
            // patch-gg/pixelfx signature Rising Dragon Uppercut crescent + comic impact star!
            pixelFxRef.current.spawn('uppercut', sim.px, sim.py + 2, {
              scale: 0.78,
              flip: sim.facing < 0,
              palette: resolveWeaponPixelFxPalette(curWeapon, colorOuter),
              speed: 1.38,
              maxDuration: 0.56,
              sfx: false,
            });
            spawnedSlashes.push(
              pushBoundedDropOldest(
                sim.slashEffects,
                {
                  x: sim.px,
                  y: sim.py - 18,
                  angle: -Math.PI / 2,
                  colorCore,
                  colorOuter,
                  rainbow,
                  radius: Math.max(54, Math.round(upRange * 0.75)),
                  life: 225,
                  maxLife: 225,
                  style: 'uppercut',
                  flipDir: sim.swingDir,
                  weaponId: curWeapon.id,
                  weaponName: curWeapon.name,
                  slashMotif: getWeaponVfxProfile(curWeapon.id).slashMotif,
                },
                MAX_SLASH_EFFECTS
              )
            );
            // Visual rising-slash arc only — keep player clearly visible!
            const upDmg = Math.round(dmg * 1.28 * surgeMult * 10) / 10;
            for (const en of sim.enemies) {
              if (en.hp <= 0) continue;
              if (
                aabbOverlap(
                  sim.px - upHalfW,
                  sim.py - 24 - upRange,
                  upHalfW * 2,
                  upRange + 28,
                  en.x - en.w / 2,
                  en.y - en.h,
                  en.w,
                  en.h
                )
              ) {
                if (en.kind !== 'boss') en.vy = -4.2;
                damageEnemy(en, upDmg, colorOuter, knockDir, false, {
                  burn: curWeapon.burn,
                  lifestealChance: curWeapon.lifestealChance,
                  forceCrit: hasParrySurge,
                });
              }
            }
            clearEnemyProjectiles(
              (pr) =>
                aabbOverlap(
                  sim.px - (upHalfW + 8),
                  sim.py - 24 - upRange,
                  (upHalfW + 8) * 2,
                  upRange + 32,
                  pr.x - 6,
                  pr.y - 6,
                  12,
                  12
                ),
              colorOuter
            );
            return false;
          }

          // Gentle mid-air hover cushion so aerial sword combos feel silky!
          if (!sim.grounded && sim.vy > 1.35) {
            sim.vy = 1.35;
          }

          const isSpinMove = style === 'axe' && comboStep === 1;
          const isSwordThrust = style === 'sword' && comboStep === 2;
          const isSpearThrust = style === 'spear';
          const isHammerSlam = (style === 'hammer' || isSlamBehavior) && comboStep === 2;
          const isScytheFinisher = style === 'scythe' && comboStep === 2;
          const isFanBloom = style === 'fan' && comboStep === 2;
          const isThrustMove = isSwordThrust || isSpearThrust || (style === 'dagger' && comboStep === 2);
          const isFinisher = comboStep === 2;

          // Single-fire rhythmic combo SFX (guaranteed never to double-fire on Dash-Slash / Uppercut / Dive-Slam / Pogo!)
          weaponSfx.playWeaponAttack(curWeapon, comboStep, { isSlam: isHammerSlam });
          soundEngine.playComboSlash(comboStep);

          // Seamless directional flow across ALL 9 melee movesets!
          if (style === 'sword' || style === 'fan') {
            if (comboStep === 0) {
              sim.swingDir = 1;
              sim.vx += Math.cos(slashAngle) * 1.4;
            } else if (comboStep === 1) {
              sim.swingDir = -1;
              sim.vx += Math.cos(slashAngle) * 1.5;
            } else if (isSwordThrust) {
              sim.swingDir = 1;
              applySafeFinisherMicroLunge(sim.facing, 6.2);
              if (!sim.grounded) sim.vy = Math.min(sim.vy, Math.sin(slashAngle) * 2.4);
              pushAfterimage(sim, { x: sim.px, y: sim.py, color: colorOuter, coreColor: colorCore, facing: sim.facing, nowSnap: now, life: 165, maxLife: 165 });
              pushAfterimage(sim, {
                x: sim.px - Math.cos(slashAngle) * 10,
                y: sim.py - Math.sin(slashAngle) * 6,
                color: colorCore,
                coreColor: '#ffffff',
                facing: sim.facing,
                nowSnap: now,
                life: 135,
                maxLife: 165,
              });
            } else {
              // Fan Hit 3: Five-Petal Lotus Bloom fires 2 fluttering bonus wind petals!
              sim.swingDir = 1;
              applySafeFinisherMicroLunge(sim.facing, 4.4);
              for (const off of [-0.28, 0.28]) {
                const pa = slashAngle + off;
                pushPlayerProjectile(sim, {
                  kind: 'sakuraPetal',
                  x: sim.px + Math.cos(pa) * 16,
                  y: sim.py - 18 + Math.sin(pa) * 16,
                  vx: Math.cos(pa) * 7.8,
                  vy: Math.sin(pa) * 7.8,
                  angle: pa,
                  damage: Math.max(1.2, Math.round(dmg * 0.55 * 10) / 10),
                  radius: 8,
                  colorCore,
                  colorOuter,
                  rainbow,
                  life: 620,
                  maxLife: 620,
                  pierceLeft: 2,
                  bouncesLeft: 0,
                  gravity: 0,
                  hitIds: new Set(),
                  trail: [],
                }, spawnedProjs);
              }
            }
          } else if (style === 'spear' && comboStep === 2) {
            applySafeFinisherMicroLunge(sim.facing, 5.8);
            pushAfterimage(sim, { x: sim.px, y: sim.py, color: colorOuter, coreColor: colorCore, facing: sim.facing, nowSnap: now, life: 165, maxLife: 165 });
          } else if (isFinisher) {
            // Safe clamped horizontal Micro-Lunge impulse on 3rd-hit Finisher for katana/hammer/axe/scythe/dagger/greatsword!
            applySafeFinisherMicroLunge(sim.facing, 4.6);
          }

          if (isFinisher) {
            triggerPlayerSquash(1.18, 0.86, 135);
          }

          sim.swingAnimMs = isSpinMove
            ? 220
            : isSwordThrust || isSpearThrust
            ? 200
            : style === 'greatsword' || style === 'axe' || style === 'hammer' || style === 'scythe'
            ? 205
            : 165;
          sim.meleeAnimKind = isSpinMove
            ? 'spin'
            : isThrustMove
            ? 'thrust'
            : style === 'greatsword' ||
              (style === 'axe' && comboStep !== 1) ||
              isHammerSlam ||
              isScytheFinisher
            ? 'overhead'
            : 'slash';

          // Warrior Melee Range scales +0.5x per rarity tier (1x / 1.5x / 2x / 2.5x) + finisher reach + Mastery!
          const baseExpanded = Math.round(
            (curWeapon.range * 1.15 * rarityRangeMult + extraRange * rarityRangeMult) * masteryRangeMult
          );
          const totalRange =
            style === 'spear' && comboStep === 2
              ? Math.round(baseExpanded * 1.48)
              : isSwordThrust
              ? Math.round(baseExpanded * 1.38)
              : isScytheFinisher || isHammerSlam
              ? Math.round(baseExpanded * 1.26)
              : isFinisher
              ? Math.round(baseExpanded * 1.18)
              : baseExpanded;
          const stepDmg = Math.round(
            (isHammerSlam
              ? dmg * 1.42
              : isSwordThrust || isScytheFinisher || (style === 'spear' && comboStep === 2)
              ? dmg * 1.35
              : isFinisher
              ? dmg * 1.22
              : dmg) *
              surgeMult *
              10
          ) / 10;

          // Unified single-style wide sweeping slash VFX (always preserve our epic rarity-scaled slashEffects, never double-stack small pixelfx arcs!)
          spawnedSlashes.push(
            pushBoundedDropOldest(
              sim.slashEffects,
              {
                x: sim.px,
                y: sim.py - 18,
                angle: slashAngle,
                colorCore: isFinisher ? '#fef08a' : colorCore,
                colorOuter,
                rainbow,
                radius: Math.max(isFinisher ? 42 : 36, totalRange * (isFinisher ? 0.78 : 0.72)),
                life: isFinisher ? 235 : 180,
                maxLife: isFinisher ? 235 : 180,
                style,
                comboStep,
                flipDir: sim.swingDir,
                weaponId: curWeapon.id,
                weaponName: curWeapon.name,
                slashMotif: getWeaponVfxProfile(curWeapon.id).slashMotif,
              },
              MAX_SLASH_EFFECTS
            )
          );

          if (isSpinMove) {
            spawnParticles(sim.px, sim.py - 18, colorCore, 8, 3.0, 0.01);
            addShake(sim.cam, 2.4, 85);
            pixelFxRef.current.spawn('spin_slash', sim.px, sim.py - 14, {
              scale: 0.66,
              flip: sim.facing < 0,
              palette: resolveWeaponPixelFxPalette(curWeapon, colorOuter),
              speed: 1.5,
              maxDuration: 0.36,
              sfx: false,
            });
          } else if (isSwordThrust || (style === 'spear' && comboStep === 2)) {
            const tipX = sim.px + Math.cos(slashAngle) * (totalRange * 0.88);
            const tipY = sim.py - 18 + Math.sin(slashAngle) * (totalRange * 0.88);
            spawnParticles(tipX, tipY, '#ffffff', 9, 3.6, 0.02, 'spark', colorOuter);
            addShake(sim.cam, 2.9, 95, Math.cos(slashAngle), Math.sin(slashAngle));
            // patch-gg/pixelfx piercing thrust streak + 4-point flare star!
            pixelFxRef.current.spawn('thrust', sim.px, sim.py - 12, {
              scale: 0.72,
              flip: Math.cos(slashAngle) < 0,
              rotateRad: Math.cos(slashAngle) < 0 ? slashAngle - Math.PI : slashAngle,
              palette: resolveWeaponPixelFxPalette(curWeapon, colorOuter),
              speed: 1.48,
              maxDuration: 0.42,
              sfx: false,
            });
          } else if (style === 'spear') {
            pixelFxRef.current.spawn('spear_sweep', sim.px, sim.py - 12, {
              scale: 0.64,
              flip: Math.cos(slashAngle) < 0,
              palette: resolveWeaponPixelFxPalette(curWeapon, colorOuter),
              speed: 1.45,
              maxDuration: 0.36,
              sfx: false,
            });
          } else if (isHammerSlam) {
            const slamX = sim.px + Math.cos(slashAngle) * (totalRange * 0.58);
            const slamY = sim.py - 2;
            spawnRing(slamX, slamY - 4, Math.max(48, totalRange * 0.65), colorOuter, 210);
            spawnParticles(slamX, slamY - 6, '#94a3b8', 10, 3.6, 0.14, 'shard', colorOuter);
            addShake(sim.cam, 4.6, 145, 0, 1);
            // patch-gg/pixelfx heavy hammer wedge slam + shockwave dome + flying pixel rocks!
            pixelFxRef.current.spawn('hammer_smash', sim.px, sim.py + 2, {
              scale: 0.72,
              flip: Math.cos(slashAngle) < 0,
              palette: resolveWeaponPixelFxPalette(curWeapon, colorOuter),
              speed: 1.55,
              maxDuration: 0.65,
              sfx: false,
            });
          } else if (style === 'dagger' && isFinisher) {
            pixelFxRef.current.spawn('dagger_flurry', sim.px, sim.py - 12, {
              scale: 0.68,
              flip: Math.cos(slashAngle) < 0,
              palette: resolveWeaponPixelFxPalette(curWeapon, colorOuter),
              speed: 1.5,
              maxDuration: 0.42,
              sfx: false,
            });
          } else if (isScytheFinisher) {
            spawnParticles(sim.px, sim.py - 18, colorCore, 10, 3.4, 0.02, 'spark', colorOuter);
            addShake(sim.cam, 3.4, 115);
            pixelFxRef.current.spawn('scythe_reap', sim.px, sim.py - 12, {
              scale: 0.72,
              flip: Math.cos(slashAngle) < 0,
              palette: resolveWeaponPixelFxPalette(curWeapon, colorOuter),
              speed: 1.45,
              maxDuration: 0.42,
              sfx: false,
            });
          } else if (isFanBloom) {
            const fxX = sim.px + Math.cos(slashAngle) * (totalRange * 0.55);
            const fxY = sim.py - 18 + Math.sin(slashAngle) * (totalRange * 0.55);
            spawnParticles(fxX, fxY, colorCore, 12, 3.0, 0.015, 'petal', colorOuter);
          } else if (isFinisher) {
            const fxX = sim.px + Math.cos(slashAngle) * (totalRange * 0.65);
            const fxY = sim.py - 18 + Math.sin(slashAngle) * (totalRange * 0.65);
            spawnParticles(fxX, fxY, colorCore, 8, 3.0, 0.03);
            if (style === 'greatsword' || style === 'axe') {
              addShake(sim.cam, 3.2, 110, Math.cos(slashAngle), Math.sin(slashAngle));
              pixelFxRef.current.spawn('heavy_cleave', sim.px, sim.py - 12, {
                scale: 0.72,
                flip: Math.cos(slashAngle) < 0,
                palette: resolveWeaponPixelFxPalette(curWeapon, colorOuter),
                speed: 1.48,
                maxDuration: 0.44,
                sfx: false,
              });
            }
          }

          if (isSpinMove) {
            const spinR = totalRange * 0.92;
            for (const en of sim.enemies) {
              if (en.hp <= 0) continue;
              const dist = Math.hypot(en.x - sim.px, en.y - en.h / 2 - (sim.py - 18));
              if (dist <= spinR + Math.max(en.w, en.h) * 0.45) {
                damageEnemy(en, stepDmg, colorOuter, en.x >= sim.px ? 1 : -1, false, {
                  burn: curWeapon.burn,
                  lifestealChance: curWeapon.lifestealChance,
                  isFinisher,
                });
              }
            }
            clearEnemyProjectiles(
              (pr) => Math.hypot(pr.x - sim.px, pr.y - (sim.py - 18)) <= spinR + (pr.radius ?? 6) + 12,
              colorOuter
            );
            damageDestructiblesInCircle(sim.px, sim.py - 18, spinR);
          } else if (isSwordThrust || isSpearThrust) {
            const sx1 = sim.px;
            const sy1 = sim.py - 18;
            const lineReach = totalRange * (style === 'spear' && comboStep === 2 ? 1.28 : 1.18);
            const sx2 = sx1 + Math.cos(slashAngle) * lineReach;
            const sy2 = sy1 + Math.sin(slashAngle) * lineReach;
            const thrustHalfW = Math.max(24, 20 * rarityRangeMult);
            damageDestructiblesInCircle((sx1 + sx2) * 0.5, (sy1 + sy2) * 0.5, totalRange * 0.65);
            for (const en of sim.enemies) {
              if (en.hp <= 0) continue;
              const d = pointToSegmentDist(en.x, en.y - en.h * 0.5, sx1, sy1, sx2, sy2);
              if (d <= thrustHalfW + Math.max(en.w, en.h) * 0.45) {
                damageEnemy(en, stepDmg, colorOuter, knockDir, false, {
                  burn: curWeapon.burn,
                  lifestealChance: curWeapon.lifestealChance,
                  knockScale: comboStep === 2 ? 1.45 : 1.05,
                  isFinisher,
                });
              }
            }
            clearEnemyProjectiles(
              (pr) => pointToSegmentDist(pr.x, pr.y, sx1, sy1, sx2, sy2) <= thrustHalfW + (pr.radius ?? 6) + 8,
              colorOuter
            );
          } else {
            const reach = totalRange * (style === 'katana' ? 0.54 : isScytheFinisher ? 0.35 : 0.54);
            const hitCx = sim.px + Math.cos(slashAngle) * reach;
            const hitCy = sim.py - 18 + Math.sin(slashAngle) * reach;
            const box = Math.max(66, totalRange * (isScytheFinisher || isHammerSlam ? 1.32 : 1.14));
            damageDestructiblesInBox(hitCx - box / 2, hitCy - box / 2, box, box);
            for (const en of sim.enemies) {
              if (en.hp <= 0) continue;
              if (
                aabbOverlap(
                  hitCx - box / 2,
                  hitCy - box / 2,
                  box,
                  box,
                  en.x - en.w / 2,
                  en.y - en.h,
                  en.w,
                  en.h
                )
              ) {
                damageEnemy(en, stepDmg, colorOuter, knockDir, false, {
                  burn: curWeapon.burn,
                  lifestealChance: curWeapon.lifestealChance,
                  knockScale: style === 'hammer' ? 1.55 : style === 'scythe' && comboStep === 0 ? 0.15 : 1,
                  isFinisher,
                });
                if (style === 'scythe' && comboStep === 0 && en.kind !== 'boss') {
                  en.vx = Math.sign(sim.px - en.x) * 3.4;
                } else if (style === 'hammer' && comboStep === 1 && en.kind !== 'boss') {
                  en.vy = -5.2;
                  en.grounded = false;
                  spawnParticles(en.x, en.y - en.h * 0.5, '#fef08a', 6, 2.8, -0.04, 'star', colorOuter);
                }
              }
            }
            // Melee weapon slash clears incoming enemy projectiles (Soul Knight style!)
            const clearBox = box + 22;
            clearEnemyProjectiles(
              (pr) => {
                const r = (pr.radius ?? 6) + 6;
                return aabbOverlap(
                  hitCx - clearBox / 2,
                  hitCy - clearBox / 2,
                  clearBox,
                  clearBox,
                  pr.x - r,
                  pr.y - r,
                  r * 2,
                  r * 2
                );
              },
              colorOuter
            );
          }
          return true;
        };

        const beh = curWeapon.behavior;
        if (isDownPogo && curWeapon.attackStyle !== 'melee' && beh !== 'summonWhip') {
          executeDownPogoCheck(Math.max(0.8, effDmg * 0.75), curWeapon.colorOuter);
        }

        const handOriginX = sim.px;
        const handOriginY = sim.py - 18;
        const safeMuzzle = getSafeMuzzle(handOriginX, handOriginY, aimCos, aimSin, 12, room);
        const barrelX = safeMuzzle.x;
        const barrelY = safeMuzzle.y;
        const wVfx = getWeaponVfxProfile(curWeapon.id);

        // ---------- WARRIOR BEHAVIORS ----------
        const warriorRarityMult =
          curWeapon.classId === 'warrior' ? getWarriorRarityRangeMult(curWeapon.rarity) : 1;

        // ---- DEDICATED TERRARIA + TRICK-COMBO YO-YO MELEE MOVESET (ALL MELEE YO-YOS!) ----
        if (curWeapon.attackStyle === 'melee' && curWeapon.weaponShape === 'yoyo') {
          const yoyoMasteryMult =
            classRef.current === 'warrior'
              ? 1 + 0.18 * talentsRef.current.summonMastery
              : classRef.current === 'student'
              ? 1 + 0.12 * talentsRef.current.summonMastery
              : 1;
          const baseReach = Math.min(
            280,
            Math.max(105, Math.round(curWeapon.range * 1.45 * Math.min(2.2, warriorRarityMult) * yoyoMasteryMult))
          );
          const handX = sim.px + sim.facing * 6;
          const handY = sim.py - 18;
          const yoyoStep = sim.meleeComboStep;
          sim.meleeComboStep = ((yoyoStep + 1) % 3) as 0 | 1 | 2;
          sim.meleeComboResetMs = 1100;
          sim.swingDir = sim.swingDir === 1 ? -1 : 1;
          sim.swingAnimMs = 160;
          sim.meleeAnimKind = 'thrust';

          // Honor Parry Counter Surge buff on Yo-Yo launch just like melee slashes!
          const hasYoyoParrySurge = sim.parrySurgeMs > 0;
          if (hasYoyoParrySurge) {
            sim.parrySurgeMs = 0;
            pushPlayerProjectile(sim, {
              kind: 'crescentSlash',
              x: sim.px + Math.cos(aimAng) * 16,
              y: sim.py - 18 + Math.sin(aimAng) * 16,
              vx: Math.cos(aimAng) * 11.5,
              vy: Math.sin(aimAng) * 11.5,
              angle: aimAng,
              damage: Math.round(effDmg * 1.15 * 10) / 10,
              radius: 13,
              colorCore: '#ffffff',
              colorOuter: '#facc15',
              rainbow: curWeapon.rainbow,
              life: 620,
              maxLife: 620,
              pierceLeft: 4,
              bouncesLeft: 0,
              gravity: 0,
              burn: curWeapon.burn,
              hitIds: new Set(),
              trail: [{ x: sim.px, y: sim.py - 18 }],
            }, spawnedProjs);
          }
          const yoyoEffDmg = hasYoyoParrySurge ? Math.round(effDmg * 1.45 * 10) / 10 : effDmg;
          const yoyoCount = Math.max(1, curWeapon.projectileCount ?? 1);

          if (isDownPogo) {
            // Trick A: Walk-the-Dog Pogo Snap downward!
            executeDownPogoCheck(Math.round(yoyoEffDmg * 0.95 * 10) / 10, curWeapon.colorOuter, undefined, false, hasYoyoParrySurge);
            for (let yi = 0; yi < yoyoCount; yi++) {
              const pogoSpread = (yi - (yoyoCount - 1) / 2) * 0.24;
              sim.activeYoyos.push({
                mode: 'pogo',
                x: handX + pogoSpread * 24,
                y: handY + 14,
                aimAngle: Math.PI / 2 + pogoSpread,
                maxReach: Math.round(72 * (yi % 2 === 1 ? 0.9 : 1)),
                orbitAngle: Math.PI / 2 + pogoSpread,
                orbitRadius: 68,
                orbitDir: yi % 2 === 0 ? sim.swingDir : (sim.swingDir === 1 ? -1 : 1),
                phase: yi * 0.6,
                elapsed: 0,
                duration: 240,
                damage: Math.round(yoyoEffDmg * 0.72 * 10) / 10,
                radius: 13,
                colorCore: curWeapon.colorCore,
                colorOuter: curWeapon.colorOuter,
                rainbow: curWeapon.rainbow,
                burn: curWeapon.burn,
                homing: curWeapon.homing,
                forceCrit: hasYoyoParrySurge,
                hitCooldowns: new Map(),
                trail: [{ x: handX, y: handY }],
              });
            }
          } else if (sim.dashSlashWindowMs > 0) {
            // Trick B: Dash-Attack Flash Whip-Snap!
            sim.dashSlashWindowMs = 0;
            sim.dashInvulnMs = Math.max(sim.dashInvulnMs, 160);
            weaponSfx.playWeaponAttack(curWeapon, 2, { isDashSlash: true });
            // Visual yoyo ring only — avoid cluttering player!
            for (let yi = 0; yi < yoyoCount; yi++) {
              const angOff = (yi - (yoyoCount - 1) / 2) * 0.2;
              const reachScale = yi === 0 ? 1.45 : 1.28;
              sim.activeYoyos.push({
                mode: 'flashSnap',
                x: handX,
                y: handY,
                aimAngle: aimAng + angOff,
                maxReach: Math.round(baseReach * reachScale),
                orbitAngle: aimAng + angOff,
                orbitRadius: baseReach,
                orbitDir: yi % 2 === 0 ? sim.swingDir : (sim.swingDir === 1 ? -1 : 1),
                phase: yi * 0.5,
                elapsed: 0,
                duration: 340 + yi * 25,
                damage: Math.round(yoyoEffDmg * 1.35 * 10) / 10,
                radius: 15,
                colorCore: curWeapon.colorCore,
                colorOuter: curWeapon.colorOuter,
                rainbow: curWeapon.rainbow,
                burn: curWeapon.burn,
                homing: curWeapon.homing,
                forceCrit: true,
                hitCooldowns: new Map(),
                trail: [{ x: handX, y: handY }],
              });
            }
          } else if (yoyoStep === 0) {
            weaponSfx.playWeaponAttack(curWeapon, 0);
            soundEngine.playComboSlash(0);
            // Combo 1: Terraria Sleeper Throw — flies to cursor & grinds continuous multi-hits (+ counterweights when projectileCount > 1)!
            for (let yi = 0; yi < yoyoCount; yi++) {
              const angOff = (yi - (yoyoCount - 1) / 2) * 0.26;
              const reachScale = yi % 2 === 1 ? 0.84 : 1;
              sim.activeYoyos.push({
                mode: 'sleeper',
                x: handX,
                y: handY,
                aimAngle: aimAng + angOff,
                maxReach: Math.round(baseReach * reachScale),
                orbitAngle: aimAng + angOff,
                orbitRadius: Math.round(baseReach * 0.7 * reachScale),
                orbitDir: yi % 2 === 0 ? 1 : -1,
                phase: (yi * Math.PI) / yoyoCount,
                elapsed: 0,
                duration: 680 + yi * 45,
                damage: Math.round(yoyoEffDmg * 0.72 * 10) / 10,
                radius: 14,
                colorCore: curWeapon.colorCore,
                colorOuter: curWeapon.colorOuter,
                rainbow: curWeapon.rainbow,
                burn: curWeapon.burn,
                homing: curWeapon.homing,
                forceCrit: hasYoyoParrySurge,
                hitCooldowns: new Map(),
                trail: [{ x: handX, y: handY }],
              });
            }
          } else if (yoyoStep === 1) {
            weaponSfx.playWeaponAttack(curWeapon, 1);
            soundEngine.playComboSlash(1);
            // Combo 2: Around The World — blazing 360° tethered orbital sweep!
            const orbR = Math.min(132, Math.max(66, Math.round(baseReach * 0.72)));
            spawnRing(handX, handY, orbR, curWeapon.colorOuter, 210);
            for (let yi = 0; yi < yoyoCount; yi++) {
              const startAng = aimAng + (yi * Math.PI * 2) / yoyoCount;
              sim.activeYoyos.push({
                mode: 'aroundWorld',
                x: handX + Math.cos(startAng) * orbR * 0.5,
                y: handY + Math.sin(startAng) * orbR * 0.5,
                aimAngle: startAng,
                maxReach: orbR,
                orbitAngle: startAng,
                orbitRadius: orbR,
                orbitDir: sim.swingDir,
                phase: (yi * Math.PI * 2) / yoyoCount,
                elapsed: 0,
                duration: 460,
                damage: Math.round(yoyoEffDmg * 0.88 * 10) / 10,
                radius: 15,
                colorCore: curWeapon.colorCore,
                colorOuter: curWeapon.colorOuter,
                rainbow: curWeapon.rainbow,
                burn: curWeapon.burn,
                homing: curWeapon.homing,
                forceCrit: hasYoyoParrySurge,
                hitCooldowns: new Map(),
                trail: [{ x: handX, y: handY }],
              });
            }
          } else {
            weaponSfx.playWeaponAttack(curWeapon, 2);
            soundEngine.playComboSlash(2);
            applySafeFinisherMicroLunge(sim.facing, 4.0);
            triggerPlayerSquash(1.16, 0.88, 130);
            // Combo 3: Twin Trapeze ∞ — dual mirrored counterweight yo-yos tracing figure-8!
            for (let yi = 0; yi < yoyoCount; yi++) {
              const angOff = (yi - (yoyoCount - 1) / 2) * 0.24;
              for (const dirSign of [-1, 1] as const) {
                sim.activeYoyos.push({
                  mode: 'trapeze',
                  x: handX,
                  y: handY,
                  aimAngle: aimAng + angOff,
                  maxReach: Math.round(baseReach * (yi === 0 ? 1.12 : 0.96)),
                  orbitAngle: aimAng + angOff,
                  orbitRadius: Math.round(baseReach * 0.42),
                  orbitDir: dirSign,
                  phase: (dirSign === 1 ? 0 : Math.PI) + yi * 0.5,
                  elapsed: 0,
                  duration: 560,
                  damage: Math.round(yoyoEffDmg * 0.85 * 10) / 10,
                  radius: 14,
                  colorCore: curWeapon.colorCore,
                  colorOuter: curWeapon.colorOuter,
                  rainbow: curWeapon.rainbow,
                  burn: curWeapon.burn,
                  homing: curWeapon.homing,
                  forceCrit: true,
                  hitCooldowns: new Map(),
                  trail: [{ x: handX, y: handY }],
                });
              }
            }
          }
          // Cap max concurrent tethered yo-yos so rapid clicking stays crisp and snappy
          const maxYoyos = Math.max(5, yoyoCount * 2);
          if (sim.activeYoyos.length > maxYoyos) {
            sim.activeYoyos.splice(0, sim.activeYoyos.length - maxYoyos);
          }
        } else if (beh === 'meleeSlash' || beh === 'meleeLifesteal') {
          performMeleeSlash(effDmg, curWeapon.colorOuter, curWeapon.colorCore, curWeapon.rainbow);
          if (curWeapon.explosionRadius && !isDownPogo) {
            explodeAt(
              handOriginX + aimCos * (28 * warriorRarityMult),
              handOriginY + aimSin * (28 * warriorRarityMult),
              Math.round(curWeapon.explosionRadius * warriorRarityMult),
              effDmg * 0.6,
              curWeapon.colorOuter,
              Boolean(curWeapon.burn)
            );
          }
        } else if (beh === 'meleeFlurry') {
          performMeleeSlash(effDmg, curWeapon.colorOuter, curWeapon.colorCore, curWeapon.rainbow);
          if (curWeapon.projectileKind) {
            const sp = toFrameSpeed(curWeapon.projectileSpeed, 10.5);
            pushPlayerProjectile(sim, {
              kind: curWeapon.projectileKind,
              weaponId: curWeapon.id,
              x: barrelX,
              y: barrelY,
              vx: aimCos * sp,
              vy: aimSin * sp,
              angle: aimAng,
              damage: effDmg * 0.75,
              radius: 9,
              colorCore: curWeapon.colorCore,
              colorOuter: curWeapon.colorOuter,
              rainbow: curWeapon.rainbow,
              life: 720,
              maxLife: 720,
              pierceLeft: curWeapon.pierce ?? 2,
              bouncesLeft: 0,
              gravity: 0,
              burn: curWeapon.burn,
              homing: curWeapon.homing,
              hitIds: new Set(),
              trail: [{ x: handOriginX, y: handOriginY }],
            }, spawnedProjs);
          }
        } else if (beh === 'meleeSlam') {
          const isThirdSlam = sim.meleeComboStep === 2;
          const didNormalSlash = performMeleeSlash(
            effDmg,
            curWeapon.colorOuter,
            curWeapon.colorCore,
            curWeapon.rainbow,
            14,
            true
          );
          if (didNormalSlash) {
            addShake(sim.cam, isThirdSlam ? 3.8 : 1.6, isThirdSlam ? 125 : 65, aimCos, aimSin);
            if (isThirdSlam) {
              const slamExplosionRadius = curWeapon.explosionRadius ?? 42;
              explodeAt(
                handOriginX + aimCos * (26 * warriorRarityMult),
                handOriginY + aimSin * (18 * warriorRarityMult),
                Math.round(slamExplosionRadius * warriorRarityMult),
                effDmg * 0.65,
                curWeapon.colorOuter,
                Boolean(curWeapon.burn)
              );
            }
            const slamSp = toFrameSpeed(curWeapon.projectileSpeed, 6.8);
            for (const sdir of [-1, 1]) {
              pushPlayerProjectile(sim, {
                kind: 'flameWave',
                x: sim.px + sdir * 16,
                y: sim.py - 14,
                vx: sdir * slamSp,
                vy: 0,
                angle: sdir === 1 ? 0 : Math.PI,
                damage: effDmg * 0.75,
                radius: 10,
                colorCore: curWeapon.colorCore,
                colorOuter: curWeapon.colorOuter,
                rainbow: curWeapon.rainbow,
                life: 520,
                maxLife: 520,
                pierceLeft: 3,
                bouncesLeft: 0,
                gravity: 0,
                burn: curWeapon.burn,
                hitIds: new Set(),
                trail: [{ x: handOriginX, y: sim.py - 14 }],
              }, spawnedProjs);
            }
          }
        } else if (beh === 'meleeWave') {
          performMeleeSlash(effDmg, curWeapon.colorOuter, curWeapon.colorCore, curWeapon.rainbow);
          const count = curWeapon.projectileCount ?? 1;
          const sp = toFrameSpeed(curWeapon.projectileSpeed, 9.2);
          const spread = curWeapon.spreadAngle ?? 0.14;
          for (let i = 0; i < count; i++) {
            const ang = aimAng + (i - (count - 1) / 2) * spread;
            pushPlayerProjectile(sim, {
              kind: curWeapon.projectileKind ?? 'terraBeam',
              x: barrelX,
              y: barrelY,
              vx: Math.cos(ang) * sp,
              vy: Math.sin(ang) * sp,
              angle: ang,
              damage: effDmg * 0.85,
              radius: 10,
              colorCore: curWeapon.colorCore,
              colorOuter: curWeapon.colorOuter,
              rainbow: curWeapon.rainbow,
              life: 840,
              maxLife: 840,
              pierceLeft: curWeapon.pierce ?? 3,
              bouncesLeft: curWeapon.bounces ?? 0,
              gravity: 0,
              explosionRadius: curWeapon.explosionRadius,
              burn: curWeapon.burn,
              homing: curWeapon.homing,
              hitIds: new Set(),
              trail: [{ x: handOriginX, y: handOriginY }],
            }, spawnedProjs);
          }
        } else if (beh === 'meleeBounceCat') {
          const bounceKind = resolveBounceVisualKind(curWeapon);
          if (bounceKind === 'meowCat') soundEngine.playCatMeow();
          performMeleeSlash(effDmg, curWeapon.colorOuter, curWeapon.colorCore, Boolean(curWeapon.rainbow));
          spawnRainbowConfetti(barrelX, barrelY, 10, 2.6);
          const count = curWeapon.projectileCount ?? 1;
          const catSp = toFrameSpeed(curWeapon.projectileSpeed, 6.8);
          for (let i = 0; i < count; i++) {
            const ang = aimAng + (i - (count - 1) / 2) * 0.16;
            const loft = Math.abs(Math.sin(ang)) < 0.25 ? -1.1 : 0;
            pushBoundedDropOldest(
              sim.meowCats,
              {
                x: barrelX,
                y: barrelY,
                vx: Math.cos(ang) * catSp,
                vy: Math.sin(ang) * catSp + loft,
                damage: effDmg,
                bouncesLeft: curWeapon.bounces ?? 3,
                life: 2500,
                spin: 0,
                bounceKind,
                hitCooldowns: new Map(),
                trail: [],
              },
              MAX_MEOW_CATS
            );
          }
        } else if (beh === 'meleeZenith') {
          performMeleeSlash(effDmg, curWeapon.colorOuter, curWeapon.colorCore, Boolean(curWeapon.rainbow));
          const zenithTheme = resolveZenithTheme(curWeapon);
          const cursorDist = sim.mouseActive
            ? Math.max(
                96,
                Math.min(230, Math.hypot(sim.mouseWorldX - sim.px, sim.mouseWorldY - (sim.py - 18)))
              )
            : 155;
          const count = curWeapon.projectileCount ?? 3;
          for (let i = 0; i < count; i++) {
            const pal = ZENITH_BLADE_PALETTES[(sim.zenithIdx + i) % ZENITH_BLADE_PALETTES.length];
            pushBoundedDropOldest(
              sim.zenithSwords,
              {
                facing: knockDir,
                aimAngle: aimAng,
                rx: cursorDist + (i - 1) * 18,
                ry: 40 + i * 14,
                tilt: (i - 1) * 0.22,
                dirSign: i % 2 === 0 ? -1 : 1,
                elapsed: 0,
                duration: 440 + i * 55,
                damage: effDmg,
                x: sim.px,
                y: sim.py - 18,
                angle: aimAng,
                colorOuter: pal.outer,
                colorBlade: pal.blade,
                colorCore: pal.core,
                colorHilt: pal.hilt,
                zenithTheme,
                variantIdx: sim.zenithIdx + i,
                hitCooldowns: new Map(),
                trail: [],
              },
              MAX_ZENITH_SWORDS
            );
          }
          sim.zenithIdx = (sim.zenithIdx + count) % 30;
        }
        // ---------- RANGER BEHAVIORS ----------
        else if (
          beh === 'rangedSingle' ||
          beh === 'rangedPierce' ||
          beh === 'rangedBounce' ||
          beh === 'rangedExplosive' ||
          beh === 'rangedRail'
        ) {
          const isChargedBowShot = bowChargeT > 0.05;
          sim.weaponRecoilMs =
            beh === 'rangedRail' || beh === 'rangedExplosive' || bowChargeT >= 0.65 ? 140 : 75;
          weaponSfx.playWeaponAttack(curWeapon, 0, { chargeRatio: bowChargeT });
          if (beh === 'rangedRail' || bowChargeT >= 0.85) {
            addShake(sim.cam, 3.6 + bowChargeT * 1.8, 125, -aimCos, -aimSin);
            if (bowChargeT >= 0.92) {
              spawnRing(barrelX, barrelY, 36, curWeapon.colorOuter, 210);
              // Full-charge bow ring & SFX only — no text spam!
            }
          }
          pushBoundedDropOldest(
            sim.muzzleFlashes,
            {
              x: barrelX,
              y: barrelY,
              angle: aimAng,
              color: bowChargeT >= 0.85 ? '#fef08a' : curWeapon.colorOuter,
              size: Math.round((beh === 'rangedRail' ? 13 : 8) * (1 + bowChargeT * 0.85)),
              life: 75 + Math.round(bowChargeT * 45),
              maxLife: 75 + Math.round(bowChargeT * 45),
            },
            MAX_MUZZLE_FLASHES
          );
          const count = curWeapon.projectileCount ?? 1;
          const spread = curWeapon.spreadAngle ?? 0.08;
          const baseSp = toFrameSpeed(
            curWeapon.projectileSpeed,
            beh === 'rangedRail' ? 15.5 : beh === 'rangedPierce' ? 11.5 : 8.8
          );
          const sp = baseSp * bowSpeedMult;
          const baseRadius = beh === 'rangedExplosive' ? 7 : beh === 'rangedRail' ? 7 : 5;
          const baseLife = beh === 'rangedBounce' ? 1650 : 1050;
          const shotDmg = Math.round(effDmg * bowDmgMult * 10) / 10;
          for (let i = 0; i < count; i++) {
            const ang = aimAng + (i - (count - 1) / 2) * spread;
            pushPlayerProjectile(sim, {
              kind:
                curWeapon.projectileKind ??
                (beh === 'rangedRail'
                  ? 'railBolt'
                  : beh === 'rangedExplosive'
                  ? 'explosive'
                  : beh === 'rangedBounce'
                  ? 'disc'
                  : beh === 'rangedPierce'
                  ? 'starArrow'
                  : 'acorn'),
              x: barrelX,
              y: barrelY,
              vx: Math.cos(ang) * sp,
              vy: Math.sin(ang) * sp,
              angle: ang,
              damage: shotDmg,
              radius: Math.round(baseRadius * bowSizeMult * 10) / 10,
              visualScale: isChargedBowShot ? 1 + bowChargeT * 1.15 : 1,
              charged: bowChargeT >= 0.45,
              forceCrit: bowChargeT >= 0.94,
              colorCore: curWeapon.colorCore,
              colorOuter: curWeapon.colorOuter,
              rainbow: curWeapon.rainbow,
              life: Math.round(baseLife * bowLifeMult),
              maxLife: Math.round(baseLife * bowLifeMult),
              pierceLeft:
                (curWeapon.pierce ?? (beh === 'rangedRail' ? 6 : beh === 'rangedPierce' ? 3 : 0)) +
                bowExtraPierce,
              bouncesLeft: curWeapon.bounces ?? (beh === 'rangedBounce' ? 3 : 0),
              gravity: curWeapon.projectileKind === 'acorn' ? 0.06 : 0,
              explosionRadius:
                beh === 'rangedExplosive'
                  ? Math.round((curWeapon.explosionRadius ?? 54) * (1 + bowChargeT * 0.55))
                  : curWeapon.explosionRadius
                  ? Math.round(curWeapon.explosionRadius * (1 + bowChargeT * 0.55))
                  : undefined,
              burn: curWeapon.burn,
              homing: curWeapon.homing,
              hitIds: new Set(),
              trail: [{ x: handOriginX, y: handOriginY }],
            }, spawnedProjs);
          }
        } else if (beh === 'rangedSpread') {
          sim.weaponRecoilMs = 110;
          weaponSfx.playWeaponAttack(curWeapon, 0, { chargeRatio: bowChargeT });
          addShake(sim.cam, 2.5 + bowChargeT * 1.5, 85, -aimCos, -aimSin);
          pushBoundedDropOldest(
            sim.muzzleFlashes,
            {
              x: barrelX,
              y: barrelY,
              angle: aimAng,
              color: bowChargeT >= 0.85 ? '#fef08a' : curWeapon.colorOuter,
              size: Math.round(11 * (1 + bowChargeT * 0.7)),
              life: 75,
              maxLife: 75,
            },
            MAX_MUZZLE_FLASHES
          );
          const count = (curWeapon.projectileCount ?? 4) + (bowChargeT >= 0.88 ? 2 : 0);
          const spread = (curWeapon.spreadAngle ?? 0.11) * (1 - bowChargeT * 0.25);
          const sp = toFrameSpeed(curWeapon.projectileSpeed, 9.2) * bowSpeedMult;
          const spreadDmg = Math.round(effDmg * bowDmgMult * 10) / 10;
          for (let i = 0; i < count; i++) {
            const ang = aimAng + (i - (count - 1) / 2) * spread + (Math.random() - 0.5) * 0.05;
            pushPlayerProjectile(sim, {
              kind: curWeapon.projectileKind ?? 'pellet',
              x: barrelX,
              y: barrelY,
              vx: Math.cos(ang) * (sp + Math.random() * 0.8),
              vy: Math.sin(ang) * (sp + Math.random() * 0.8),
              angle: ang,
              damage: spreadDmg,
              radius: Math.round(4.5 * bowSizeMult * 10) / 10,
              visualScale: bowChargeT > 0.05 ? 1 + bowChargeT * 1.1 : 1,
              charged: bowChargeT >= 0.45,
              forceCrit: bowChargeT >= 0.94,
              colorCore: curWeapon.colorCore,
              colorOuter: curWeapon.colorOuter,
              rainbow: curWeapon.rainbow,
              life: Math.round(680 * bowLifeMult),
              maxLife: Math.round(680 * bowLifeMult),
              pierceLeft: (curWeapon.pierce ?? 0) + bowExtraPierce,
              bouncesLeft: curWeapon.bounces ?? 0,
              gravity: 0,
              burn: curWeapon.burn,
              homing: curWeapon.homing,
              hitIds: new Set(),
              trail: [{ x: handOriginX, y: handOriginY }],
            }, spawnedProjs);
          }
        } else if (beh === 'rangedRapid') {
          sim.gatlingIdx += 1;
          sim.weaponRecoilMs = 50;
          weaponSfx.playWeaponAttack(curWeapon, sim.gatlingIdx % 3);
          const count = Math.max(1, curWeapon.projectileCount ?? 1);
          const sp = toFrameSpeed(curWeapon.projectileSpeed, 10.5);
          for (let i = 0; i < count; i++) {
            const el = curWeapon.rainbow
              ? GATLING_ELEMENTS[(sim.gatlingIdx + i) % GATLING_ELEMENTS.length]
              : null;
            const ang = aimAng + (Math.random() - 0.5) * (curWeapon.spreadAngle ?? 0.16);
            const perpOff = (i - (count - 1) / 2) * 6;
            const mx = barrelX + -aimSin * perpOff;
            const my = barrelY + aimCos * perpOff;
            pushPlayerProjectile(sim, {
              kind: curWeapon.projectileKind ?? 'gatling',
              x: mx,
              y: my,
              vx: Math.cos(ang) * sp,
              vy: Math.sin(ang) * sp,
              angle: ang,
              damage: effDmg,
              radius: 5,
              colorCore: el ? el.core : curWeapon.colorCore,
              colorOuter: el ? el.outer : curWeapon.colorOuter,
              rainbow: curWeapon.rainbow && !el,
              life: 860,
              maxLife: 860,
              pierceLeft: curWeapon.pierce ?? 0,
              bouncesLeft: curWeapon.bounces ?? 0,
              gravity: 0,
              burn: curWeapon.burn || el?.element === 'fire',
              poison: el?.element === 'poison',
              frost: el?.element === 'ice',
              homing: curWeapon.homing,
              hitIds: new Set(),
              trail: [{ x: handOriginX, y: handOriginY }],
            }, spawnedProjs);
            pushBoundedDropOldest(
              sim.muzzleFlashes,
              {
                x: mx,
                y: my,
                angle: ang,
                color: el ? el.outer : curWeapon.colorOuter,
                size: 8,
                life: 58,
                maxLife: 58,
              },
              MAX_MUZZLE_FLASHES
            );
          }
          addShake(sim.cam, 1.1, 38, -aimCos, -aimSin);
        } else if (beh === 'rangedLaser' || beh === 'mageMultiLaser') {
          const laserChargeT = beh === 'mageMultiLaser' ? mageChargeT : 0;
          const laserDmgMult = 1 + laserChargeT * 1.7;
          const laserWidthBoost = 1 + laserChargeT * 1.35;
          const laserHitPad = Math.round(12 * (1 + laserChargeT * 1.1));
          sim.weaponRecoilMs = 150;
          sim.swingAnimMs = 120;
          weaponSfx.playWeaponAttack(curWeapon, 0, { chargeRatio: laserChargeT });
          addShake(sim.cam, 5.0 + laserChargeT * 2.2, 170, -aimCos, -aimSin);
          if (laserChargeT >= 0.92) {
            spawnRing(barrelX, barrelY, 40, curWeapon.colorOuter, 230);
            // Full-charge beam ring & SFX only — no text spam!
          }
          const beams = beh === 'mageMultiLaser' ? curWeapon.projectileCount ?? 3 : 1;
          const fanStep = curWeapon.spreadAngle ?? 0.13;
          for (let i = 0; i < beams; i++) {
            const offset = (i - (beams - 1) / 2) * fanStep;
            const ang = aimAng + offset;
            const dx = Math.cos(ang);
            const dy = Math.sin(ang);
            const hit = raycastRoom(handOriginX, handOriginY, dx, dy, room);
            sim.prismLasers.push({
              x1: barrelX,
              y1: barrelY,
              x2: hit.x2,
              y2: hit.y2,
              angle: ang,
              life: 235 + Math.round(laserChargeT * 90),
              maxLife: 235 + Math.round(laserChargeT * 90),
              hitWall: hit.hitWall,
              widthScale:
                (beams === 1 ? 1.15 : i === Math.floor(beams / 2) ? 0.95 : 0.65) * laserWidthBoost,
              colorCore: curWeapon.colorCore,
              colorOuter: curWeapon.colorOuter,
              rainbow: Boolean(curWeapon.rainbow),
            });
            damageDestructiblesAlongSegment(handOriginX, handOriginY, hit.x2, hit.y2, laserHitPad + 10);
            for (const en of sim.enemies) {
              if (en.hp <= 0) continue;
              if (
                segmentIntersectsAABB(
                  handOriginX,
                  handOriginY,
                  hit.x2,
                  hit.y2,
                  en.x - en.w / 2 - laserHitPad,
                  en.y - en.h - laserHitPad,
                  en.w + laserHitPad * 2,
                  en.h + laserHitPad * 2
                )
              ) {
                damageEnemy(
                  en,
                  (beams === 1 ? effDmg : effDmg * (0.68 / Math.max(1, beams * 0.42))) * laserDmgMult,
                  curWeapon.colorOuter,
                  knockDir,
                  false,
                  {
                    lightHit: beams > 1 && i !== Math.floor(beams / 2),
                    soulOrbs: 1,
                    burn: curWeapon.burn,
                    forceCrit: laserChargeT >= 0.94,
                  }
                );
              }
            }
            spawnRing(hit.x2, hit.y2, Math.round(30 * laserWidthBoost), curWeapon.colorOuter, 200);
          }
          pushBoundedDropOldest(
            sim.muzzleFlashes,
            {
              x: barrelX,
              y: barrelY,
              angle: aimAng,
              color: curWeapon.colorOuter,
              size: Math.round(15 * (1 + laserChargeT * 0.7)),
              life: 120,
              maxLife: 120,
            },
            MAX_MUZZLE_FLASHES
          );
        }
        // ---------- MAGE BEHAVIORS (ALL SUPPORT HOLD-TO-CHARGE!) ----------
        else if (
          beh === 'mageBolt' ||
          beh === 'mageBounce' ||
          beh === 'mageFan' ||
          beh === 'mageHoming'
        ) {
          sim.weaponRecoilMs = 65 + Math.round(mageChargeT * 55);
          sim.swingAnimMs = 105;
          sim.swingDir = sim.swingDir === 1 ? -1 : 1;
          weaponSfx.playWeaponAttack(curWeapon, 0, { chargeRatio: mageChargeT });
          if (mageChargeT >= 0.92) {
            addShake(sim.cam, 3.6, 120, -aimCos, -aimSin);
            spawnRing(barrelX, barrelY, 38, curWeapon.colorOuter, 220);
            // Full-charge orb burst ring & SFX only — no text spam!
          }
          pushBoundedDropOldest(
            sim.muzzleFlashes,
            {
              x: barrelX,
              y: barrelY,
              angle: aimAng,
              color: mageChargeT >= 0.85 ? '#fef08a' : curWeapon.colorOuter,
              size: Math.round((beh === 'mageFan' ? 11 : 9) * (1 + mageChargeT * 0.85)),
              life: 85 + Math.round(mageChargeT * 45),
              maxLife: 85 + Math.round(mageChargeT * 45),
            },
            MAX_MUZZLE_FLASHES
          );
          spawnParticles(barrelX, barrelY, curWeapon.colorCore, 4 + Math.round(mageChargeT * 8), 1.8 + mageChargeT * 1.4, 0);
          const count =
            curWeapon.projectileCount ?? (beh === 'mageFan' ? 3 : beh === 'mageBounce' ? 1 : 1);
          const spread = curWeapon.spreadAngle ?? (beh === 'mageFan' ? 0.16 : 0.12);
          const sp = toFrameSpeed(curWeapon.projectileSpeed, beh === 'mageBounce' ? 7.2 : 8.6) * mageSpeedMult;
          const spellDmg = Math.round(effDmg * mageDmgMult * 10) / 10;
          const baseLife = beh === 'mageBounce' ? 1850 : 1200;
          for (let i = 0; i < count; i++) {
            const ang = aimAng + (i - (count - 1) / 2) * spread;
            pushPlayerProjectile(sim, {
              kind:
                curWeapon.projectileKind ??
                (beh === 'mageBounce'
                  ? 'bubble'
                  : beh === 'mageHoming'
                  ? 'foxEmber'
                  : beh === 'mageFan'
                  ? 'icicle'
                  : 'arcane'),
              x: barrelX,
              y: barrelY,
              vx: Math.cos(ang) * sp,
              vy: Math.sin(ang) * sp,
              angle: ang,
              damage: spellDmg,
              radius: Math.round(6.5 * mageSizeMult * 10) / 10,
              visualScale: mageChargeT > 0.05 ? 1 + mageChargeT * 1.25 : 1,
              charged: mageChargeT >= 0.45,
              forceCrit: mageChargeT >= 0.94,
              colorCore: curWeapon.colorCore,
              colorOuter: curWeapon.colorOuter,
              rainbow: curWeapon.rainbow,
              life: Math.round(baseLife * mageLifeMult),
              maxLife: Math.round(baseLife * mageLifeMult),
              pierceLeft: (curWeapon.pierce ?? (beh === 'mageFan' ? 2 : 0)) + mageExtraPierce,
              bouncesLeft: curWeapon.bounces ?? (beh === 'mageBounce' ? 3 : 0),
              gravity: beh === 'mageBounce' ? 0.04 : 0,
              homing: beh === 'mageHoming' || curWeapon.homing,
              burn: curWeapon.burn,
              explosionRadius: curWeapon.explosionRadius
                ? Math.round(curWeapon.explosionRadius * (1 + mageChargeT * 0.65))
                : undefined,
              hitIds: new Set(),
              trail: [{ x: handOriginX, y: handOriginY }],
            }, spawnedProjs);
          }
        } else if (beh === 'mageMeteor') {
          sim.weaponRecoilMs = 85;
          sim.swingAnimMs = 130;
          sim.swingDir = sim.swingDir === 1 ? -1 : 1;
          weaponSfx.playWeaponAttack(curWeapon, 0, { chargeRatio: mageChargeT });
          if (mageChargeT >= 0.92) {
            addShake(sim.cam, 4.2, 130);
            // Full-charge meteor shake & SFX only — no text spam!
          }
          pushBoundedDropOldest(
            sim.muzzleFlashes,
            {
              x: barrelX,
              y: barrelY,
              angle: -Math.PI / 2,
              color: curWeapon.colorOuter,
              size: Math.round(12 * (1 + mageChargeT * 0.7)),
              life: 100,
              maxLife: 100,
            },
            MAX_MUZZLE_FLASHES
          );
          spawnRing(barrelX, barrelY, Math.round(22 * (1 + mageChargeT * 0.9)), curWeapon.colorOuter, 180);
          const tx0 = sim.mouseActive ? sim.mouseWorldX : sim.px + sim.facing * 140;
          const ty0 = sim.mouseActive ? sim.mouseWorldY : sim.py - 12;
          const count = (curWeapon.projectileCount ?? 2) + (mageChargeT >= 0.85 ? 1 : 0);
          const starSp = toFrameSpeed(curWeapon.projectileSpeed, 10.2) * (1 + mageChargeT * 0.25);
          const meteorDmg = Math.round(effDmg * mageDmgMult * 10) / 10;
          for (let i = 0; i < count; i++) {
            const tx = Math.max(
              30,
              Math.min(room.width - 30, tx0 + (i - (count - 1) / 2) * 32)
            );
            const ty = Math.max(30, Math.min(room.height - 30, ty0));
            const slantDir = tx >= sim.px ? 1 : -1;
            const startX = tx - slantDir * (85 + i * 22);
            const startY = Math.min(ty - 140, sim.camRenderY - 20 - i * 26);
            const dist = Math.hypot(tx - startX, ty - startY) || 1;
            const meteorStyle =
              curWeapon.meteorStyle ??
              (curWeapon.id === 'crimsonMeteorTome'
                ? 'crimsonRock'
                : curWeapon.id === 'lunarFlareFoxTome'
                ? 'lunarCrescent'
                : curWeapon.id === 'cometKitsuneStaff'
                ? 'kitsuneComet'
                : 'star');
            pushBoundedDropOldest(
              sim.fallingStars,
              {
                x: startX,
                y: startY,
                vx: ((tx - startX) / dist) * starSp,
                vy: ((ty - startY) / dist) * starSp,
                targetY: ty,
                damage: meteorDmg,
                life: 2100,
                spin: i * 1.4,
                visualScale: mageChargeT > 0.05 ? 1 + mageChargeT * 1.05 : 1,
                explosionRadius: Math.round((curWeapon.explosionRadius ?? 52) * (1 + mageChargeT * 0.95)),
                colorCore: curWeapon.colorCore,
                colorOuter: curWeapon.colorOuter,
                rainbow: curWeapon.rainbow,
                burn: curWeapon.burn,
                meteorStyle,
                meteorTheme: resolveMeteorVisualTheme(curWeapon),
                trail: [],
              },
              MAX_FALLING_STARS
            );
          }
        } else if (beh === 'mageBlackHole') {
          sim.weaponRecoilMs = 110;
          sim.swingAnimMs = 135;
          sim.swingDir = sim.swingDir === 1 ? -1 : 1;
          weaponSfx.playWeaponAttack(curWeapon, 0, { chargeRatio: mageChargeT });
          if (mageChargeT >= 0.92) {
            addShake(sim.cam, 4.4, 140);
            // Full-charge singularity shake & SFX only — no text spam!
          }
          pushBoundedDropOldest(
            sim.muzzleFlashes,
            {
              x: barrelX,
              y: barrelY,
              angle: aimAng,
              color: curWeapon.colorOuter,
              size: Math.round(13 * (1 + mageChargeT * 0.75)),
              life: 105,
              maxLife: 105,
            },
            MAX_MUZZLE_FLASHES
          );
          const bhSp = toFrameSpeed(curWeapon.projectileSpeed, 4.6) * (1 + mageChargeT * 0.25);
          pixelFxRef.current.spawn('dark_explosion', barrelX, barrelY, {
            scale: 0.44 + mageChargeT * 0.12,
            palette: resolveWeaponPixelFxPalette(curWeapon, curWeapon.colorOuter) ?? 'shadow',
            speed: 1.75,
            maxDuration: 0.55,
            sfx: false,
          });
          pushBoundedDropOldest(
            sim.blackHoles,
            {
              x: barrelX,
              y: barrelY,
              vx: aimCos * bhSp,
              vy: aimSin * bhSp,
              radius: Math.round((curWeapon.explosionRadius ?? 38) * (1 + mageChargeT * 0.9)),
              damage: Math.round(effDmg * mageDmgMult * 10) / 10,
              tickCdMs: 0,
              life: Math.round(2800 * (1 + mageChargeT * 0.45)),
              maxLife: Math.round(2800 * (1 + mageChargeT * 0.45)),
              spin: 0,
              colorCore: curWeapon.colorCore,
              colorOuter: curWeapon.colorOuter,
              rainbow: curWeapon.rainbow,
              blackHoleTheme: resolveBlackHoleTheme(curWeapon),
            },
            MAX_BLACK_HOLES
          );
        }
        // ---------- SUMMONER WHIPS (9 TERRARIA-INSPIRED MELEE WHIPS!) ----------
        else if (beh === 'summonWhip') {
          const whipStep = sim.meleeComboStep;
          sim.meleeComboStep = ((whipStep + 1) % 3) as 0 | 1 | 2;
          sim.meleeComboResetMs = 950;
          sim.swingAnimMs = 160;
          sim.swingDir = sim.swingDir === 1 ? -1 : 1;
          weaponSfx.playWeaponAttack(curWeapon, whipStep);
          soundEngine.playComboSlash(whipStep);
          if (whipStep === 2) {
            applySafeFinisherMicroLunge(sim.facing, 4.2);
            triggerPlayerSquash(1.16, 0.88, 130);
          }

          const whipRange = curWeapon.range || 135;
          const lashAng = isDownPogo ? Math.PI / 2 : aimAng;
          const lashCos = Math.cos(lashAng);
          const lashSin = Math.sin(lashAng);
          const tipX = handOriginX + lashCos * whipRange;
          const tipY = handOriginY + lashSin * whipRange;
          const wEff = curWeapon.whipEffect ?? 'tag';

          sim.whipLashes.push({
            x: handOriginX,
            y: handOriginY,
            angle: lashAng,
            range: whipRange,
            colorOuter: curWeapon.colorOuter,
            colorCore: curWeapon.colorCore,
            rainbow: curWeapon.rainbow,
            whipEffect: wEff,
            whipStyle: resolveWhipStyle(curWeapon, wVfx.whipStyle),
            life: 200,
            maxLife: 200,
            tipX,
            tipY,
          });
          spawnParticles(tipX, tipY, curWeapon.colorCore, 7, 2.6, 0.02);
          const nowWhipFx = performance.now();
          if (nowWhipFx - lastSlashAtRef.current >= 65) {
            lastSlashAtRef.current = nowWhipFx;
            const whipPal = resolveWeaponPixelFxPalette(curWeapon, curWeapon.colorOuter);
            const whipFxId: PixelFxId =
              wEff === 'frost'
                ? 'ice_shatter'
                : wEff === 'poison'
                ? 'acid_splash'
                : wEff === 'firecracker'
                ? 'small_explosion'
                : wEff === 'darkHarvest'
                ? 'dark_explosion'
                : 'whip_crack';
            pixelFxRef.current.spawn(whipFxId, tipX, tipY, {
              scale:
                whipFxId === 'whip_crack'
                  ? 0.62
                  : whipFxId === 'small_explosion'
                  ? 0.44
                  : 0.52,
              flip: lashCos < 0,
              palette: whipPal,
              speed: whipFxId === 'small_explosion' ? 2.0 : whipFxId === 'whip_crack' ? 1.55 : 1.75,
              maxDuration: whipFxId === 'small_explosion' ? 0.45 : 0.48,
              sfx: false,
            });
          }

          // Whip swing self-buffs (Snapthorn / Durendal / Dark Harvest / Morning Star)
          if (wEff === 'poison' || wEff === 'darkHarvest') {
            sim.whipSpeedBuffMs = Math.max(sim.whipSpeedBuffMs, 3600);
          } else if (wEff === 'holySpeed') {
            sim.whipSpeedBuffMs = Math.max(sim.whipSpeedBuffMs, 4600);
            sim.whipCritBonusMs = Math.max(sim.whipCritBonusMs, 4600);
            sim.whipCritBonus = Math.max(sim.whipCritBonus, 0.12);
          } else if (wEff === 'morningStar') {
            sim.whipCritBonusMs = Math.max(sim.whipCritBonusMs, 4600);
            sim.whipCritBonus = Math.max(sim.whipCritBonus, 0.22);
          }

          let primaryTagged: ActiveEnemy | null = null;
          let bestDistToTip = Infinity;
          let whipPogoBounced = isDownPogo
            ? executeDownPogoCheck(Math.max(0.8, effDmg * 0.75), curWeapon.colorOuter, knockDir, true)
            : false;

          damageDestructiblesAlongSegment(handOriginX, handOriginY, tipX, tipY, 26);

          for (const en of sim.enemies) {
            if (en.hp <= 0) continue;
            const ex = en.x;
            const ey = en.y - en.h / 2;
            const dSeg = pointToSegmentDist(ex, ey, handOriginX, handOriginY, tipX, tipY);
            if (dSeg <= 32 + Math.max(en.w, en.h) * 0.3) {
              // Apply Summoner Whip Tag & unique Terraria-style debuffs!
              en.whipTagMs = 5600;
              en.whipTagBonus = curWeapon.whipTagBonus ?? 1.2;
              en.whipTagEffect = wEff;
              en.whipTagColor = curWeapon.colorOuter;

              if (wEff === 'poison') {
                en.poisonMs = 4500;
              } else if (wEff === 'armorBreak') {
                en.vulnMs = 5200;
              } else if (wEff === 'firecracker') {
                en.burnMs = Math.max(en.burnMs, 3600);
                en.firecrackerReady = true;
              } else if (wEff === 'frost') {
                en.slowMs = 4600;
              } else if (wEff === 'darkHarvest') {
                en.darkHarvestReady = true;
              } else if (wEff === 'morningStar') {
                en.vulnMs = 4400;
              } else if (wEff === 'kaleidoscope') {
                en.prismCrit = true;
                en.vulnMs = 5200;
              }

              damageEnemy(en, effDmg, curWeapon.colorOuter, knockDir, isDownPogo, {
                burn: curWeapon.burn || wEff === 'firecracker',
                poison: wEff === 'poison',
                forceCrit: wEff === 'kaleidoscope',
                knockScale: wEff === 'morningStar' ? 1.25 : 0.7,
                isFinisher: whipStep === 2,
                skipPogoBounce: whipPogoBounced,
              });
              if (isDownPogo) {
                whipPogoBounced = true;
              }

              const dtTip = Math.hypot(ex - tipX, ey - tipY);
              if (dtTip < bestDistToTip) {
                bestDistToTip = dtTip;
                primaryTagged = en;
              }
            }
          }

          if (primaryTagged) {
            sim.summonTargetId = primaryTagged.id;
            sim.summonTargetTimerMs = 5600;
            spawnRing(
              primaryTagged.x,
              primaryTagged.y - primaryTagged.h / 2,
              28,
              curWeapon.colorOuter,
              240
            );
          }
          // Summoner melee whips also slice incoming enemy projectiles along the lash arc!
          clearEnemyProjectiles(
            (pr) =>
              pointToSegmentDist(pr.x, pr.y, handOriginX, handOriginY, tipX, tipY) <=
              26 + (pr.radius ?? 6),
            curWeapon.colorOuter
          );
        }
        // ---------- SUMMONER STAVES (INITIAL 2 SLOTS, UPGRADABLE VIA INSTRUCTOR TO 10!) ----------
        else if (beh === 'summonMinion' && curWeapon.minionKind) {
          sim.swingAnimMs = 135;
          sim.swingDir = sim.swingDir === 1 ? -1 : 1;
          weaponSfx.playWeaponAttack(curWeapon, 0);
          damageDestructiblesAlongSegment(
            handOriginX,
            handOriginY,
            handOriginX + aimCos * 125,
            handOriginY + aimSin * 125,
            22
          );

          // Skip extra minion spam when player is specifically doing a mid-air downward pogo
          if (!isDownPogo) {
            const kind = curWeapon.minionKind;
            const slotCap = sim.maxSummonSlots;
            const used = getUsedSummonSlots(sim.minions);
            const evictOneSummonSlot = (excludeId?: string): boolean => {
              const targetIdx = sim.minions.findIndex((m) => m.id !== excludeId);
              if (targetIdx < 0) return false;
              const target = sim.minions[targetIdx];
              if (target.kind === 'stardustDragon' && target.slotCost > 1) {
                target.slotCost -= 1;
                const nextSegs = Math.min(10, Math.max(2, target.slotCost));
                target.segmentCount = nextSegs;
                const dragonWeapon = target.weaponId
                  ? getFurryWeaponDef(target.weaponId as FurryWeaponId)
                  : null;
                if (dragonWeapon) {
                  const dragonForgeMult = 1 + (upgradesRef.current[dragonWeapon.id] ?? 0) * 0.2;
                  const baseDragonDmg = Math.round(dragonWeapon.damage * dragonForgeMult * 10) / 10;
                  target.damage =
                    Math.round((baseDragonDmg + (target.slotCost - 1) * 0.9) * 10) / 10;
                } else {
                  target.damage = Math.max(1, Math.round((target.damage - 0.9) * 10) / 10);
                }
                if (target.segments && target.segments.length > nextSegs) {
                  target.segments.length = nextSegs;
                }
              } else {
                sim.minions.splice(targetIdx, 1);
              }
              return true;
            };

            if (kind === 'stardustDragon') {
              const existingDragon = sim.minions.find(
                (m) => m.kind === 'stardustDragon' && m.weaponId === curWeapon.id
              );
              if (existingDragon) {
                if (used >= slotCap) {
                  evictOneSummonSlot(existingDragon.id);
                }
                if (getUsedSummonSlots(sim.minions) < slotCap) {
                  existingDragon.slotCost += 1;
                  const targetSegs = Math.min(10, Math.max(2, existingDragon.slotCost));
                  existingDragon.segmentCount = targetSegs;
                  existingDragon.damage = Math.round((effDmg + (existingDragon.slotCost - 1) * 0.9) * 10) / 10;
                  const tail = existingDragon.segments?.[existingDragon.segments.length - 1] ?? {
                    x: existingDragon.x,
                    y: existingDragon.y,
                  };
                  existingDragon.segments = existingDragon.segments ?? [];
                  while (existingDragon.segments.length < targetSegs) {
                    existingDragon.segments.push({ x: tail.x, y: tail.y });
                  }
                  spawnRing(existingDragon.x, existingDragon.y, 38, curWeapon.colorOuter, 280);
                  spawnText(
                    sim.px,
                    sim.py - 44,
                    `${curWeapon.name} 延长! (${targetSegs}/10节 · ${existingDragon.slotCost}/${slotCap}栏)`,
                    curWeapon.colorOuter
                  );
                } else {
                  spawnText(
                    sim.px,
                    sim.py - 44,
                    `召唤栏已满 (${slotCap}/${slotCap}) · 找特殊房柯基教官扩容!`,
                    '#facc15'
                  );
                }
              } else {
                if (used >= slotCap) {
                  evictOneSummonSlot();
                }
                const sx = sim.px;
                const sy = sim.py - 34;
                const dragUid = nextEntityUid++;
                const dragSkin = resolveMinionSpeciesSkin(
                  curWeapon,
                  wVfx.minionSkin as MinionSpeciesSkin | undefined
                );
                sim.minions.push({
                  id: `m_${dragUid}`,
                  kind: 'stardustDragon',
                  x: sx,
                  y: sy,
                  vx: aimCos * 4,
                  vy: aimSin * 4,
                  angle: aimAng,
                  slotCost: 1,
                  damage: effDmg,
                  attackCdMs: 0,
                  state: 'idle',
                  dashTimerMs: 0,
                  segmentCount: 2,
                  segments: Array.from({ length: 2 }, (_, idx) => ({ x: sx - idx * 10, y: sy })),
                  trail: [],
                  hueOffset: dragUid,
                  colorA: curWeapon.minionColorA,
                  colorB: curWeapon.minionColorB,
                  burn: curWeapon.burn,
                  speciesSkin: dragSkin,
                  weaponId: curWeapon.id,
                  hitUntilMap: new Map(),
                  createdAt: now,
                });
                spawnRing(sx, sy, 36, curWeapon.colorOuter, 280);
              }
            } else {
              if (used >= slotCap) {
                evictOneSummonSlot();
              }
              const sx = sim.px + aimCos * 14;
              const sy = sim.py - 28 + aimSin * 10;
              const minionUid = nextEntityUid++;
              sim.minions.push({
                id: `m_${minionUid}`,
                kind,
                x: sx,
                y: sy,
                vx: aimCos * 2.4,
                vy: -2.0,
                angle: aimAng,
                slotCost: 1,
                damage: effDmg,
                attackCdMs: 0,
                state: 'idle',
                dashTimerMs: 0,
                trail: [],
                hueOffset: minionUid,
                colorA: curWeapon.minionColorA,
                colorB: curWeapon.minionColorB,
                burn: curWeapon.burn,
                speciesSkin: resolveMinionSpeciesSkin(
                  curWeapon,
                  wVfx.minionSkin as MinionSpeciesSkin | undefined
                ),
                weaponId: curWeapon.id,
                createdAt: now,
              });
              spawnRing(sx, sy, 26, curWeapon.colorOuter, 240);
              spawnWeaponBurst(sx, sy, curWeapon, 10, 2.7, 0);
            }
          }
        }

        // ---- APPLY BESPOKE PER-WEAPON SIGNATURE VFX (ALL 117 WEAPONS!) ----
        if (wVfx.slashMotif) {
          for (let si = 0; si < spawnedSlashes.length; si++) {
            if (!spawnedSlashes[si].slashMotif) {
              spawnedSlashes[si].slashMotif = wVfx.slashMotif;
            }
          }
        }
        const newlySpawnedProjs = spawnedProjs.length;
        for (let pi = 0; pi < newlySpawnedProjs; pi++) {
          const np = spawnedProjs[pi];
          stampProjectileVfx(np, curWeapon, pi, newlySpawnedProjs);
          // Layer-A Bullet Magnetism: Launch Aim-Snap Cone (±8.9°, 360px) softly bends near-miss shots onto enemies!
          const npSpd = Math.hypot(np.vx, np.vy);
          if (
            !np.homing &&
            npSpd >= 2.2 &&
            np.trajectory !== 'boomerang' &&
            np.trajectory !== 'orbitPulse'
          ) {
            const launchAng = Math.atan2(np.vy, np.vx);
            let bestDa = 0;
            let bestScore = Infinity;
            let foundMagnet = false;
            for (const en of sim.enemies) {
              if (en.hp <= 0) continue;
              const dx = en.x - np.x;
              const dy = en.y - en.h * 0.5 - np.y;
              const dist = Math.hypot(dx, dy);
              if (dist < 14 || dist > 360) continue;
              let da = Math.atan2(dy, dx) - launchAng;
              while (da > Math.PI) da -= Math.PI * 2;
              while (da < -Math.PI) da += Math.PI * 2;
              if (Math.abs(da) <= 0.155) {
                const score = Math.abs(da) * 260 + dist * 0.35;
                if (score < bestScore) {
                  bestScore = score;
                  bestDa = da;
                  foundMagnet = true;
                }
              }
            }
            if (foundMagnet) {
              const snappedAng = launchAng + bestDa * 0.52;
              np.vx = Math.cos(snappedAng) * npSpd;
              np.vy = Math.sin(snappedAng) * npSpd;
              np.angle = snappedAng;
              if (np.baseVx !== undefined && np.baseVy !== undefined) {
                const baseSp = Math.hypot(np.baseVx, np.baseVy);
                np.baseVx = Math.cos(snappedAng) * baseSp;
                np.baseVy = Math.sin(snappedAng) * baseSp;
              }
            }
          }
        }
        const sigilX =
          beh === 'summonWhip'
            ? handOriginX + aimCos * (curWeapon.range || 135)
            : curWeapon.attackStyle === 'melee'
            ? handOriginX + aimCos * 24
            : barrelX;
        const sigilY =
          beh === 'summonWhip'
            ? handOriginY + aimSin * (curWeapon.range || 135)
            : curWeapon.attackStyle === 'melee'
            ? handOriginY + aimSin * 24
            : barrelY;
        const sigilScale =
          curWeapon.classId === 'warrior'
            ? Math.min(2.2, 0.85 + getWarriorRarityRangeMult(curWeapon.rarity) * 0.28)
            : 1 + releaseChargeT * 0.65;
        spawnCastSigil(sigilX, sigilY, aimAng, curWeapon, sigilScale);
        if (curWeapon.classId === 'mage' || curWeapon.attackStyle === 'mage' || releaseChargeT >= 0.45) {
          spawnPixelfx(
            'magicNova',
            sigilX,
            sigilY,
            aimAng,
            curWeapon.colorOuter,
            curWeapon.colorCore,
            0.92 + releaseChargeT * 0.45,
            310
          );
          const nowCastFx = performance.now();
          if (nowCastFx - lastSlashAtRef.current >= 75) {
            lastSlashAtRef.current = nowCastFx;
            const castPal = resolveWeaponPixelFxPalette(curWeapon, curWeapon.colorOuter);
            const castFxId: PixelFxId =
              castPal === 'fire'
                ? 'hit_spark'
                : castPal === 'electric'
                ? 'zap_hit'
                : 'mana_burst';
            pixelFxRef.current.spawn(castFxId, sigilX, sigilY, {
              scale: 0.44 + releaseChargeT * 0.12,
              palette: castPal ?? 'arcane',
              speed: 1.8,
              maxDuration: 0.52,
              sfx: false,
            });
          }
        }
        spawnWeaponBurst(
          sigilX,
          sigilY,
          curWeapon,
          Math.max(3, Math.round(wVfx.castParticleCount * (1 + releaseChargeT * 0.6))),
          2.6 + releaseChargeT * 1.4,
          0.025
        );

        // Musical Instrument 4-Beat Rhythm Resonance Quirk (AoE Sonic Ring + Bullet Clear + Tempo Boost!)
        if (curQuirk.kind === 'musicRhythm') {
          sim.musicBeatCount += 1;
          if (sim.musicBeatCount % 4 === 0) {
            sim.musicBoostMs = 2200;
            spawnRing(sim.px, sim.py - 18, 76, '#fde047', 260);
            spawnRing(sim.px, sim.py - 18, 48, curWeapon.colorOuter, 220);
            spawnParticles(sim.px, sim.py - 18, '#fde047', 10, 2.8, -0.02, 'note', curWeapon.colorCore);
            // Visual music-note ring only — avoid cluttering player!
            clearEnemyProjectiles(
              (pr) => Math.hypot(pr.x - sim.px, pr.y - (sim.py - 18)) <= 76,
              '#fde047',
              false
            );
            for (const en of sim.enemies) {
              if (en.hp <= 0) continue;
              if (Math.hypot(en.x - sim.px, en.y - en.h * 0.5 - (sim.py - 18)) <= 84) {
                damageEnemy(en, Math.max(1.5, Math.round(effDmg * 0.7 * 10) / 10), '#fde047', en.x >= sim.px ? 1 : -1, false, {
                  lightHit: true,
                });
              }
            }
          }
        }

        // Boomerang Shield Quirk: every 2nd attack flings a returning bullet-blocking shield!
        if (curQuirk.kind === 'boomerangShield') {
          sim.shieldThrowCount += 1;
          if (sim.shieldThrowCount % 2 === 0 && sim.boomerangShields.length < 2) {
            sim.boomerangShields.push({
              x: sim.px + aimCos * 14,
              y: sim.py - 18 + aimSin * 14,
              vx: aimCos * 9.8,
              vy: aimSin * 9.8,
              life: 1450,
              maxLife: 1450,
              returning: false,
              damage: Math.max(2.6, Math.round(effDmg * 0.95 * 10) / 10),
              radius: 14,
              colorOuter: curWeapon.colorOuter,
              colorCore: curWeapon.colorCore,
              hitCooldowns: new Map(),
            });
            spawnRing(sim.px + aimCos * 12, sim.py - 18 + aimSin * 12, 24, curWeapon.colorOuter, 180);
          }
        }

        // Grappling Hook Quirk: fires a barbed pixel chain hook that zips player to hooked enemies!
        if (curQuirk.kind === 'grapplingHook' && sim.grappleCooldownMs <= 0 && !sim.grapplingHook) {
          sim.grappleCooldownMs = 950;
          sim.grapplePullPrevX = sim.px;
          sim.grapplePullPrevY = sim.py;
          sim.grapplePullElapsedMs = 0;
          sim.grappleStallMs = 0;
          sim.grapplingHook = {
            active: true,
            x: sim.px + aimCos * 14,
            y: sim.py - 18 + aimSin * 14,
            vx: aimCos * 16.5,
            vy: aimSin * 16.5,
            state: 'extend',
            targetEnemyId: null,
            anchorX: sim.px,
            anchorY: sim.py - 18,
            lifeMs: 520,
            colorOuter: curWeapon.colorOuter,
            colorCore: curWeapon.colorCore,
            damage: Math.max(3.5, Math.round(effDmg * 1.35 * 10) / 10),
          };
          soundEngine.playDash();
        }

        // Camera Flash Stun Quirk: every 3rd shot triggers a directional freeze-frame flash cone!
        if (curQuirk.kind === 'cameraFlash') {
          sim.cameraShotCount += 1;
          if (sim.cameraShotCount % 3 === 0) {
            const flashRadius = 235;
            sim.cameraFlashCones.push({
              x: sim.px + aimCos * 10,
              y: sim.py - 18 + aimSin * 10,
              angle: aimAng,
              radius: flashRadius,
              life: 320,
              maxLife: 320,
              colorOuter: curWeapon.colorOuter,
            });
            soundEngine.playClick();
            let frozenCount = 0;
            for (const en of sim.enemies) {
              if (en.hp <= 0) continue;
              const edx = en.x - sim.px;
              const edy = en.y - en.h * 0.5 - (sim.py - 18);
              const edist = Math.hypot(edx, edy);
              if (edist <= flashRadius) {
                let da = Math.atan2(edy, edx) - aimAng;
                while (da > Math.PI) da -= Math.PI * 2;
                while (da < -Math.PI) da += Math.PI * 2;
                if (Math.abs(da) <= 0.52) {
                  en.vulnMs = Math.max(en.vulnMs ?? 0, 3200);
                  if (en.kind !== 'boss') {
                    en.stunMs = Math.max(en.stunMs ?? 0, 1850);
                    frozenCount += 1;
                    spawnRing(en.x, en.y - en.h * 0.5, 28, '#fef08a', 240);
                    // Orbiting 3D golden pixel stars & little birds around stunned enemy head!
                    pixelFxRef.current.spawn('status_stunned', en.x, en.y, {
                      scale: Math.max(0.68, Math.min(1.25, en.h / 34)),
                      speed: 1.15,
                      maxDuration: 1.4,
                      sfx: false,
                    });
                  } else {
                    spawnRing(en.x, en.y - en.h * 0.5, 34, '#38bdf8', 220);
                    spawnText(en.x, en.y - en.h - 18, '霸体免控', '#38bdf8');
                  }
                }
              }
            }
            clearEnemyProjectiles(
              (pr) => Math.hypot(pr.x - (sim.px + aimCos * 65), pr.y - (sim.py - 18 + aimSin * 65)) <= 78,
              '#fef08a',
              false
            );
            spawnText(
              sim.px + aimCos * 26,
              sim.py - 44,
              frozenCount > 0 ? `咔嚓定格 ×${frozenCount}!` : '闪光快门!',
              '#fef08a'
            );
          }
        }
      }

      // SOUL SPELL: VENGEFUL SPIRIT
      if (wantSpell && sim.spellCooldownMs <= 0) {
        sim.spellBufferMs = 0;
        if (sim.soul >= 25) {
          const aimAng = sim.aimAngle;
          const aimCos = Math.cos(aimAng);
          const aimSin = Math.sin(aimAng);
          sim.soul -= 25;
          sim.spellCooldownMs = Math.max(180, Math.round(420 / Math.max(0.5, moveRelic.chargeSpeedMult)));
          sim.vx -= aimCos * 2.8;
          addShake(sim.cam, 4.0, 140, -aimCos, -aimSin);
          soundEngine.playDash();
          pixelFxRef.current.spawn('mana_burst', sim.px + aimCos * 16, sim.py - 18 + aimSin * 14, {
            scale: 0.52,
            flip: aimCos < 0,
            palette: 'arcane',
            speed: 1.65,
            maxDuration: 0.55,
            sfx: false,
          });
          spawnRing(sim.px + aimCos * 14, sim.py - 18 + aimSin * 14, 32, '#ffffff', 220);
          pushPlayerProjectile(sim, {
            kind: 'soulBlast',
            x: sim.px + aimCos * 20,
            y: sim.py - 18 + aimSin * 20,
            vx: aimCos * 8.4,
            vy: aimSin * 8.4,
            angle: aimAng,
            damage: 3.4,
            radius: 15,
            colorCore: '#ffffff',
            colorOuter: '#38bdf8',
            life: 980,
            maxLife: 980,
            pierceLeft: 8,
            bouncesLeft: 0,
            gravity: 0,
            hitIds: new Set(),
            trail: [],
          });
        } else if (sim.soulRejectFeedbackCdMs <= 0) {
          sim.soulRejectFeedbackCdMs = 340;
          soundEngine.playLampSwitch(false);
          triggerSoulOrbRejectPulse('spell');
          spawnText(sim.px, sim.py - 38, '灵魂不足 25', '#7dd3fc');
        }
      }

      // Focus Soul Heal
      if (
        wantHeal &&
        !isParkourModeRef.current &&
        !trainingModeRef.current &&
        getBindingRules().noHeal
      ) {
        sim.healBufferMs = 0;
        if (sim.soulRejectFeedbackCdMs <= 0) {
          sim.soulRejectFeedbackCdMs = 340;
          soundEngine.playLampSwitch(false);
          triggerSoulOrbRejectPulse('heal');
          spawnText(sim.px, sim.py - 38, '断泉之锁：禁止回血', '#f87171');
        }
      } else if (wantHeal && sim.soul >= 33 && sim.hp < sim.maxHp) {
        sim.healBufferMs = 0;
        sim.soul -= 33;
        sim.hp = Math.min(sim.maxHp, sim.hp + 1);
        soundEngine.playHeal();
        pixelFxRef.current.spawn('heal', sim.px, sim.py - 18, {
          scale: 0.68,
          palette: 'heal',
          speed: 1.1,
        });
        spawnRing(sim.px, sim.py - 18, 42, '#ffffff', 360);
        spawnParticles(sim.px, sim.py - 18, '#ffffff', 22, 3.0, -0.04);
        spawnInteractAnim('soulFocus', sim.px, sim.py - 18, '#e0f2fe', 620);
        spawnText(sim.px, sim.py - 38, '+1 HP', '#34d399', true);
      } else if (wantHeal) {
        sim.healBufferMs = 0;
        if (sim.soulRejectFeedbackCdMs <= 0) {
          sim.soulRejectFeedbackCdMs = 340;
          soundEngine.playLampSwitch(false);
          triggerSoulOrbRejectPulse('heal');
          if (sim.hp >= sim.maxHp) {
            spawnText(sim.px, sim.py - 38, '生命已满', '#a7f3d0');
          } else {
            spawnText(sim.px, sim.py - 38, '灵魂不足 33', '#fda4af');
          }
        }
      }

      // INTERACT ([E]): Portal -> Chest -> Event Shrine -> Bench!
      if (wantInteract) {
        let didInteract = false;

        // 1) Next-Floor / Victory / Path of Pain Portal
        if (room.portal && Math.hypot(sim.px - room.portal.x, sim.py - room.portal.y) < 56) {
          const bossAlive = sim.enemies.some((e) => e.kind === 'boss' && e.hp > 0);
          if (!bossAlive) {
            didInteract = true;
            if (isParkourModeRef.current) {
              if (savedRunRef.current) {
                returnFromParkour(true);
              } else {
                soundEngine.playSecretUnlock();
                clearAllInputsRef.current();
                const nextPopup: NonNullable<typeof popup> = {
                  icon: 'trophy',
                  title: '极难绒锋试炼 · 全三关通关！',
                  desc: '你以神级操作征服了绒锋锯齿回廊、苍白尖刺高塔与终极五锯连弹绝境！点击下方按钮即可携本职业传奇神器直接返回肉鸽地牢继续探险！',
                  actionLabel: '携传奇神器返回肉鸽 ▼',
                  onConfirm: () => returnFromParkour(true),
                };
                popupRef.current = nextPopup;
                setPopup(nextPopup);
              }
            } else if (room.portal.isFinalVictory) {
              // Step through 3-5 Boss Portal -> Enter bespoke 3-6 Victory Hall ("星穹荣耀殿堂")!
              const nextHall = generateVictoryHallFloor(getBiomeById('astral'));
              const expiredLabel =
                trialWeaponIdsRef.current.length > 0
                  ? `绒锋试炼神器【${trialWeaponIdsRef.current.map((id) => getFurryWeaponDef(id).name).join('/')}】灵力已随本层消散`
                  : undefined;
              triggerFloorTransition({
                headline: '荣耀降临 · 步入星穹殿堂',
                fromCode: map.floorCode,
                toCode: '3-6',
                toTitle: '星穹荣耀殿堂',
                toSubtitle: 'HALL OF CHAMPIONS',
                accentHex: '#facc15',
                expiredNote: expiredLabel,
                originScreenX: Math.max(40, Math.min(VIEW_W - 40, room.portal.x - sim.camRenderX)),
                originScreenY: Math.max(40, Math.min(VIEW_H - 40, room.portal.y - 30 - sim.camRenderY)),
                onSwap: () => {
                  expireTrialWeapons();
                  parkourRewardClaimedFloorCodeRef.current = null;
                  const hallRoom = nextHall.rooms[nextHall.startRoomId];
                  const freshProg: FloorProgress = {
                    visited: [hallRoom.id],
                    openedChests: [],
                    usedEvents: [],
                    cutscenesSeen: [],
                    clearedBossRooms: [],
                  };
                  setFloorMap(nextHall);
                  floorMapRef.current = nextHall;
                  setFloorProgress(freshProg);
                  floorProgressRef.current = freshProg;
                  resetTransientFloorAndRunState(sim);
                  sim.droppedWeaponsByRoom = {};
                  sim.clearChestsByRoom = {};
                  sim.pedestalOffersByRoom = {};
                  sim.clearedCombatRooms.clear();
                  sim.killedEnemyIds.clear();
                  sim.enemyRemainingHp = {};
                  sim.bossFightElapsedByRoom = {};
                  sim.brokenDestructibleIds.clear();
                  setRoomsWithUnopenedChest([]);
                  sim.checkpointRoom = hallRoom.id;
                  sim.checkpointX = 138;
                  sim.checkpointY = 356;
                  sim.trophyLifted = false;
                  sim.trophyCelebrateMs = 0;
                  const hallBind = getBindingRules();
                  if (!hallBind.noHeal) {
                    sim.hp = sim.maxHp;
                  }
                  sim.soul = Math.min(hallBind.maxSoulCap, 100);
                  enterRoom(hallRoom.id, 138, 356, 0, 0, nextHall, freshProg);
                  showLootBanner(
                    '欢迎来到 3-6 · 星穹荣耀殿堂！',
                    '走向殿堂正中央的黄金冠军奖杯，按互动键举起奖杯完成通关仪式！'
                  );
                },
              });
            } else {
              const nextSub = map.subFloor < 5 ? ((map.subFloor + 1) as DungeonSubFloor) : 1;
              const nextStage =
                map.subFloor < 5
                  ? map.stage
                  : (Math.min(3, map.stage + 1) as DungeonStage);
              const nextBiome = runBiomesRef.current[nextStage];
              const expiredLabel =
                trialWeaponIdsRef.current.length > 0
                  ? `绒锋试炼神器【${trialWeaponIdsRef.current.map((id) => getFurryWeaponDef(id).name).join('/')}】灵力已随本层消散`
                  : undefined;
              triggerFloorTransition({
                headline: nextSub === 1 ? '阶段跃迁 · 迈入全新主题大层' : '次元传送门 · 深入下一层',
                fromCode: map.floorCode,
                toCode: `${nextStage}-${nextSub}`,
                toTitle: `✦ ${nextBiome.name}`,
                toSubtitle: nextBiome.enName,
                accentHex: nextBiome.palette.midAccent || '#38bdf8',
                expiredNote: expiredLabel,
                originScreenX: Math.max(40, Math.min(VIEW_W - 40, room.portal.x - sim.camRenderX)),
                originScreenY: Math.max(40, Math.min(VIEW_H - 40, room.portal.y - 30 - sim.camRenderY)),
                onSwap: () => loadFloor(nextStage, nextSub, map.subFloor === 5 ? 2 : 1),
              });
            }
          } else {
            spawnText(room.portal.x, room.portal.y - 68, '请先击败本层首领!', '#f87171');
            didInteract = true;
          }
        }

        // 1B) 3-6 Victory Hall Central Champion Trophy Ceremony!
        if (
          !didInteract &&
          room.victoryTrophy &&
          !sim.trophyLifted &&
          Math.hypot(sim.px - room.victoryTrophy.x, sim.py - room.victoryTrophy.y) < 68
        ) {
          didInteract = true;
          sim.trophyLifted = true;
          sim.trophyCelebrateMs = 1700;
          sim.px = room.victoryTrophy.x;
          sim.vx = 0;
          sim.vy = 0;
          runVictoryClearedRef.current = true;
          clearPersistedRoguelikeRun();
          setSavedRunSummary(null);
          soundEngine.playSecretUnlock();
          onBossDefeatedRef.current();
          addShake(sim.cam, 4.5, 180, 0, -1);
          spawnRing(sim.px, sim.py - 32, 95, '#facc15', 520);
          spawnRing(sim.px, sim.py - 32, 58, '#fef08a', 380);
          spawnRainbowConfetti(sim.px, sim.py - 40, 48, 4.6);
          spawnText(sim.px, sim.py - 72, '荣耀登顶 · 全三阶段通关！', '#fef08a', true);

          const clsDef = getFurryClassDef(classRef.current);
          const weaponSnapshots = inventoryRef.current.map((wid) => {
            const w = getFurryWeaponDef(wid);
            return {
              id: w.id,
              name: w.name,
              emoji: w.rarity === 'legendary' ? '★' : w.rarity === 'epic' ? '✦' : '◆',
              rarity: w.rarity,
              upgradeLv: upgradesRef.current[wid] ?? 0,
            };
          });
          const biomeNames = ([1, 2, 3] as const)
            .map((st) => runBiomesRef.current[st]?.name)
            .filter((n): n is string => Boolean(n));
          const savedRecord = appendDungeonClearRecord({
            classId: classRef.current,
            className: clsDef.name,
            classEmoji: '◆',
            elapsedMs: Math.max(1000, sim.runElapsedMs),
            weapons: weaponSnapshots,
            talents: { ...talentsRef.current },
            relicIds: [...ownedRelicsRef.current],
            roomsCleared: Math.max(15, sim.totalRoomsVisited),
            enemiesDefeated: sim.enemiesDefeated,
            chestsOpened: sim.totalChestsOpened,
            goldCollected: sim.gold,
            maxCombo: Math.max(sim.maxCombo, sim.comboCount),
            biomes: biomeNames,
            bindings: [...activeBindingsRef.current],
          });
          const clearRecordPersisted = wasLastDungeonClearRecordPersisted();
          setClearRecords(loadDungeonClearRecords());
          if (!clearRecordPersisted) {
            showLootBanner(
              '存档写入失败',
              '浏览器存储空间已满或受限，本次通关记录未能永久保存至本地存档，请清理空间后重试。'
            );
          }
          if (victoryCertTimerRef.current !== null) {
            window.clearTimeout(victoryCertTimerRef.current);
          }
          victoryCertTimerRef.current = window.setTimeout(() => {
            victoryCertTimerRef.current = null;
            setVictoryCertificate({ current: savedRecord, isFresh: true });
          }, 1450);
        }

        // 2) Dropped Weapons on the Ground (Pick up or Swap with currently held weapon!)
        if (!didInteract) {
          const roomDrops = sim.droppedWeaponsByRoom[room.id];
          if (roomDrops && roomDrops.length > 0) {
            let bestIdx = -1;
            let bestD = 46;
            roomDrops.forEach((dw, idx) => {
              const d = Math.hypot(sim.px - dw.x, sim.py - 12 - dw.y);
              if (d < bestD) {
                bestD = d;
                bestIdx = idx;
              }
            });
            if (bestIdx >= 0) {
              const picked = roomDrops[bestIdx];
              if (getBindingRules().lockStarterWeapon) {
                roomDrops.splice(bestIdx, 1);
                sim.gold += 20;
                soundEngine.playClick();
                spawnText(picked.x, picked.y - 28, '锈刃之锁：已折算 +20G', '#f59e0b');
                didInteract = true;
              } else {
              const pickedDef = getFurryWeaponDef(picked.weaponId);
              let owned = inventoryRef.current;
              const trialSet = new Set(trialWeaponIdsRef.current);
              const dupIdx = owned.indexOf(picked.weaponId);

              if (dupIdx !== -1 && !trialSet.has(picked.weaponId)) {
                roomDrops.splice(bestIdx, 1);
                const nextLv = Math.max(upgradesRef.current[picked.weaponId] ?? 0, picked.forgeLv) + 1;
                const nextUp = { ...upgradesRef.current, [picked.weaponId]: nextLv };
                setWeaponUpgrades(nextUp);
                upgradesRef.current = nextUp;
                const forgedBaseDmg = Math.round(pickedDef.damage * (1 + nextLv * 0.2) * 10) / 10;
                for (const m of sim.minions) {
                  if (m.weaponId === picked.weaponId) {
                    m.damage =
                      m.kind === 'stardustDragon'
                        ? Math.round((forgedBaseDmg + Math.max(0, m.slotCost - 1) * 0.9) * 10) / 10
                        : forgedBaseDmg;
                  }
                }
                setActiveSlot(dupIdx);
                activeSlotRef.current = dupIdx;
                soundEngine.playClick();
                const rMeta = RARITY_META[pickedDef.rarity];
                pixelFxRef.current.spawn('collect_burst', picked.x, picked.y - 10, {
                  scale: 0.64,
                  palette: resolveWeaponPixelFxPalette(pickedDef, rMeta.hex) ?? 'gold',
                  speed: 1.15,
                });
                spawnRing(picked.x, picked.y - 6, 30, rMeta.hex, 220);
                spawnInteractAnim('pickup', sim.px, sim.py - 18, rMeta.hex, 540);
                spawnText(picked.x, picked.y - 28, `${pickedDef.name} +${nextLv} 强化!`, rMeta.hex);
                showLootBanner(
                  `拾取融合【${rMeta.label}】${pickedDef.name} +${nextLv}`,
                  `已拥有该武器，自动锻造升级至 +${nextLv}（伤害永久 +20%）并切换至槽位 [${dupIdx + 1}]！`,
                  pickedDef
                );
                persistRunFnRef.current(false);
                didInteract = true;
              } else {
                if (dupIdx !== -1 && trialSet.has(picked.weaponId)) {
                  const nextTrial = trialWeaponIdsRef.current.filter((id) => id !== picked.weaponId);
                  trialWeaponIdsRef.current = nextTrial;
                  setTrialWeaponIds(nextTrial);
                  trialSet.delete(picked.weaponId);
                  owned = owned.filter((_, idx) => idx !== dupIdx);
                }
                // Restore picked weapon's forge level
                if (picked.forgeLv > 0) {
                  const nextUp = {
                    ...upgradesRef.current,
                    [picked.weaponId]: Math.max(upgradesRef.current[picked.weaponId] ?? 0, picked.forgeLv),
                  };
                  setWeaponUpgrades(nextUp);
                  upgradesRef.current = nextUp;
                }

                const permCount = owned.filter((id) => !trialSet.has(id)).length;
                if (permCount < 6) {
                  roomDrops.splice(bestIdx, 1);
                  const firstTrialIdx = owned.findIndex((id) => trialSet.has(id));
                  let nextInv: FurryWeaponId[];
                  let newSlot: number;
                  if (firstTrialIdx !== -1) {
                    nextInv = [
                      ...owned.slice(0, firstTrialIdx),
                      picked.weaponId,
                      ...owned.slice(firstTrialIdx),
                    ];
                    newSlot = firstTrialIdx;
                  } else {
                    nextInv = [...owned, picked.weaponId];
                    newSlot = nextInv.length - 1;
                  }
                  setInventory(nextInv);
                  inventoryRef.current = nextInv;
                  setActiveSlot(newSlot);
                  activeSlotRef.current = newSlot;
                } else {
                  // Swap directly with currently held permanent weapon (never drop a trial relic!)
                  let heldIdx = Math.max(0, Math.min(owned.length - 1, activeSlotRef.current));
                  if (trialSet.has(owned[heldIdx])) {
                    let fallbackIdx = -1;
                    for (let i = heldIdx - 1; i >= 0; i--) {
                      if (!trialSet.has(owned[i])) {
                        fallbackIdx = i;
                        break;
                      }
                    }
                    if (fallbackIdx === -1) {
                      fallbackIdx = owned.findIndex((id) => !trialSet.has(id));
                    }
                    heldIdx = fallbackIdx !== -1 ? fallbackIdx : 0;
                  }
                  const oldWeaponId = owned[heldIdx];
                  const oldForgeLv = upgradesRef.current[oldWeaponId] ?? 0;
                  // Replace the ground item in-place with our previously held weapon
                  roomDrops[bestIdx] = {
                    id: `drop_${nextEntityUid++}`,
                    weaponId: oldWeaponId,
                    forgeLv: oldForgeLv,
                    x: picked.x,
                    y: picked.y - 6,
                    vx: -sim.facing * 1.1,
                    vy: -3.4,
                  };
                  const nextInv = owned.map((wid, idx) => (idx === heldIdx ? picked.weaponId : wid));
                  setInventory(nextInv);
                  inventoryRef.current = nextInv;
                  setActiveSlot(heldIdx);
                  activeSlotRef.current = heldIdx;
                }

                soundEngine.playClick();
                const rMeta = RARITY_META[pickedDef.rarity];
                pixelFxRef.current.spawn('collect_burst', picked.x, picked.y - 10, {
                  scale: 0.64,
                  palette: resolveWeaponPixelFxPalette(pickedDef, rMeta.hex) ?? 'gold',
                  speed: 1.15,
                });
                spawnRing(picked.x, picked.y - 6, 30, rMeta.hex, 220);
                spawnInteractAnim('pickup', sim.px, sim.py - 18, rMeta.hex, 540);
                spawnText(
                  picked.x,
                  picked.y - 28,
                  `装备 [${rMeta.label}] ${pickedDef.name}`,
                  rMeta.hex
                );
                persistRunFnRef.current(false);
                didInteract = true;
              }
              }
            }
          }
        }

        // 3) Soul Knight Reward Room Pick-1-of-2 Weapon Pedestals
        if (!didInteract && room.weaponPedestals && room.weaponPedestals.length > 0) {
          const pedState = sim.pedestalOffersByRoom[room.id];
          if (pedState && !pedState.claimed) {
            for (let pi = 0; pi < room.weaponPedestals.length; pi++) {
              const ped = room.weaponPedestals[pi];
              const wid = pedState.weaponIds[pi];
              if (!wid) continue;
              if (Math.hypot(sim.px - ped.x, sim.py - ped.y) < 52) {
                pedState.claimed = true;
                syncUnopenedChestRooms();
                const chosenDef = getFurryWeaponDef(wid);
                if (getBindingRules().lockStarterWeapon) {
                  sim.gold += 25;
                  soundEngine.playClick();
                  spawnText(ped.x, ped.y - 36, '锈刃之锁：武器祭坛折算 +25G', '#f59e0b', true);
                  showLootBanner('锈刃之锁生效', `无法装备「${chosenDef.name}」，已折算为 +25 金币。`);
                  didInteract = true;
                  break;
                }
                soundEngine.playSecretUnlock();
                addShake(sim.cam, 4.0, 180);
                pixelFxRef.current.spawn('collect_burst', ped.x, ped.y - 24, {
                  scale: 0.74,
                  palette: resolveWeaponPixelFxPalette(chosenDef, RARITY_META[chosenDef.rarity].hex) ?? 'gold',
                  speed: 1.1,
                });
                spawnRing(ped.x, ped.y - 26, 56, RARITY_META[chosenDef.rarity].hex, 360);
                spawnRainbowConfetti(ped.x, ped.y - 26, 26, 4.0);
                spawnInteractAnim('pedestal', ped.x, ped.y - 14, RARITY_META[chosenDef.rarity].hex, 980);
                equipOrDropWeapon(chosenDef, '武器二选一祭坛', ped.x, ped.y - 12);
                didInteract = true;
                break;
              }
            }
          }
        }

        // 4) Room-Clear Chest(s) + Static Treasure Chests
        if (!didInteract) {
          const rc = sim.clearChestsByRoom[room.id];
          if (rc) {
            const d1 = !rc.opened
              ? Math.hypot(sim.px - rc.chest.x, sim.py - rc.chest.y)
              : Infinity;
            const d2 =
              rc.secondChest && !rc.secondOpened
                ? Math.hypot(sim.px - rc.secondChest.x, sim.py - rc.secondChest.y)
                : Infinity;
            if (Math.min(d1, d2) < 56) {
              openRoomClearChest(room.id, d2 < d1 ? 'secondary' : 'primary');
              didInteract = true;
            }
          }
        }
        if (!didInteract) {
          const bossAliveInRoom =
            room.kind === 'boss' && sim.enemies.some((e) => e.kind === 'boss' && e.hp > 0);
          for (const chest of room.chests) {
            if (
              !prog.openedChests.includes(chest.id) &&
              Math.hypot(sim.px - chest.x, sim.py - chest.y) < 52
            ) {
              if (bossAliveInRoom) {
                soundEngine.playClick();
                spawnText(chest.x, chest.y - 36, '需击败本层首领后开启!', '#f87171', true);
                didInteract = true;
                break;
              }
              openChest(chest);
              didInteract = true;
              break;
            }
          }
        }

        // 4) Random Event Shrine (Instructor is always repeatable; others once per room)
        if (
          !didInteract &&
          room.eventShrine &&
          (room.eventShrine.kind === 'instructor' || !prog.usedEvents.includes(room.eventShrine.id)) &&
          Math.hypot(sim.px - room.eventShrine.x, sim.py - room.eventShrine.y) < 58
        ) {
          activateEventShrine(room.eventShrine);
          didInteract = true;
        }

        // 4) Resting Bench (Hollow Knight style sit-down pose + full restore & checkpoint save!)
        if (
          !didInteract &&
          room.bench &&
          Math.hypot(sim.px - room.bench.x, sim.py - room.bench.y) < 52
        ) {
          sim.benchSitting = true;
          sim.benchSitTimeMs = 0;
          sim.benchX = room.bench.x;
          sim.benchY = room.bench.y;
          sim.px = room.bench.x - 2;
          sim.py = room.bench.y;
          sim.vx = 0;
          sim.vy = 0;
          sim.grounded = true;
          sim.facing = 1;
          const benchBind = getBindingRules();
          const bypassBenchBindings = isParkourModeRef.current || trainingModeRef.current;
          if (bypassBenchBindings || !benchBind.noHeal) {
            sim.hp = sim.maxHp;
          }
          sim.soul = bypassBenchBindings
            ? Math.max(sim.soul, 60)
            : Math.min(benchBind.maxSoulCap, Math.max(sim.soul, 60));
          sim.checkpointRoom = room.id;
          sim.checkpointX = room.bench.x;
          sim.checkpointY = room.bench.y;
          sim.parkourSafeX = room.bench.x;
          sim.parkourSafeY = room.bench.y;
          soundEngine.playHeal();
          pixelFxRef.current.spawn('heal', room.bench.x, room.bench.y - 18, {
            scale: 0.68,
            palette: 'holy',
            speed: 1.05,
          });
          spawnRing(room.bench.x, room.bench.y - 16, 48, '#fef08a', 420);
          spawnInteractAnim('benchSit', room.bench.x, room.bench.y - 10, '#fef08a', 1120);
          spawnParticles(room.bench.x - 2, room.bench.y - 18, '#fef08a', 14, 1.8, -0.03, 'star', '#ffffff');
          spawnText(
            room.bench.x,
            room.bench.y - 48,
            !bypassBenchBindings && benchBind.noHeal
              ? '长椅存档（断泉之锁：禁止回血）'
              : '坐上长椅休憩 · 状态回满 & 存档',
            '#fef08a'
          );
          persistRunFnRef.current(false);
        }
      }

      jp.clear();

      // ---- 3. GRAVITY & PLATFORM COLLISION ----
      const pw = 18;
      const ph = 34;
      const prevPy = sim.py;

      sim.isUmbrellaGliding = false;
      if (sim.dashMs <= 0) {
        if (sim.diveSlamActive) {
          sim.vy = 14.4;
        } else if (
          curQuirk.kind === 'umbrellaGlide' &&
          holdJump &&
          !sim.grounded &&
          sim.vy > 0.55
        ) {
          // Umbrella Slow-Fall Glide! Hold Jump in mid-air to float gently!
          sim.isUmbrellaGliding = true;
          sim.vy = Math.min(1.18, sim.vy + 0.12 * step);
          if (sim.umbrellaParticleCdMs <= 0) {
            sim.umbrellaParticleCdMs = 125;
            spawnParticles(
              sim.px + (Math.random() - 0.5) * 24,
              sim.py - 34,
              curWeapon.colorCore,
              2,
              0.9,
              0.015,
              'petal',
              curWeapon.colorOuter
            );
          }
        } else if (curQuirk.kind === 'broomHover' && sim.broomHoverMs > 0 && !sim.grounded) {
          // Enchanted Broom Post-Dash Low-Gravity Hover!
          sim.vy = Math.min(3.2, sim.vy + 0.11 * step);
          if (sim.umbrellaParticleCdMs <= 0) {
            sim.umbrellaParticleCdMs = 70;
            spawnParticles(sim.px, sim.py - 4, curWeapon.colorOuter, 2, 1.4, 0.01, 'star', '#fef08a');
          }
        } else {
          // Celeste-style Apex Hang-Time: lighter gravity near jump peak while holding Jump for buttery air control!
          const atJumpApex = !sim.grounded && holdJump && Math.abs(sim.vy) < 1.35;
          sim.vy = Math.min(9.5, sim.vy + (atJumpApex ? 0.24 : 0.36) * step);
        }
      }
      if (sim.diveSlamActive && sim.dashTrailCdMs <= 0) {
        sim.dashTrailCdMs = 26;
        pushAfterimage(sim, {
          x: sim.px,
          y: sim.py,
          color: sim.diveSlamColor,
          coreColor: sim.diveSlamCore,
          facing: sim.facing,
          scaleX: 0.82,
          scaleY: 1.22,
          nowSnap: now,
          life: 185,
          maxLife: 185,
        });
      }

      const overlapsAnySolid = (cx: number, cy: number): boolean => {
        for (const p of room.platforms) {
          if (p.oneWay) continue;
          if (aabbOverlap(cx - pw / 2, cy - ph, pw, ph, p.x, p.y, p.w, p.h)) return true;
        }
        return false;
      };

      sim.px += sim.vx * step;
      for (const plat of room.platforms) {
        if (plat.oneWay) continue;
        if (aabbOverlap(sim.px - pw / 2, sim.py - ph, pw, ph, plat.x, plat.y, plat.w, plat.h)) {
          // Corner Correction #1 — Horizontal Ledge Toe-Clip Step-Up (up to 9px): vault smoothly onto ledges!
          const toeClip = sim.py - plat.y;
          if (toeClip > 0 && toeClip <= 9 && sim.vy >= -2.2 && !overlapsAnySolid(sim.px, plat.y)) {
            sim.py = plat.y;
            if (sim.vy > 0) sim.vy = 0;
            continue;
          }
          // Corner Correction #2 — Dash Vertical Corner Slip (up to 7px): glide past doorway lips mid-dash!
          if (sim.dashMs > 0) {
            let slipped = false;
            for (let dy = 1; dy <= 7; dy++) {
              if (!overlapsAnySolid(sim.px, sim.py - dy)) {
                sim.py -= dy;
                slipped = true;
                break;
              }
              if (!overlapsAnySolid(sim.px, sim.py + dy)) {
                sim.py += dy;
                slipped = true;
                break;
              }
            }
            if (slipped) continue;
          }
          if (sim.vx > 0) sim.px = plat.x - pw / 2;
          else if (sim.vx < 0) sim.px = plat.x + plat.w + pw / 2;
          sim.vx = 0;
        }
      }

      const wasGrounded = sim.grounded;
      const prevVyBeforeLand = sim.vy;
      sim.grounded = false;
      sim.py += sim.vy * step;
      for (const plat of room.platforms) {
        if (plat.oneWay) {
          if (sim.dropThroughMs > 0) continue;
          if (
            sim.vy >= 0 &&
            prevPy <= plat.y + 8 &&
            sim.py >= plat.y &&
            sim.px + pw / 2 > plat.x &&
            sim.px - pw / 2 < plat.x + plat.w
          ) {
            sim.py = plat.y;
            sim.vy = 0;
            sim.grounded = true;
            sim.jumpsLeft = 1;
            sim.uppercutsUsedInAir = 0;
          }
          continue;
        }
        if (aabbOverlap(sim.px - pw / 2, sim.py - ph, pw, ph, plat.x, plat.y, plat.w, plat.h)) {
          if (sim.vy >= 0) {
            sim.py = plat.y;
            if (plat.bounce) {
              sim.diveSlamActive = false;
              sim.vy = -10.2;
              sim.jumpCutEligible = false;
              sim.jumpsLeft = 1;
              sim.uppercutsUsedInAir = 0;
              sim.dashCooldownMs = 0;
              triggerPlayerSquash(0.70, 1.36, 200);
              soundEngine.playJump();
              spawnRing(sim.px, sim.py, 26, '#c084fc', 240);
              spawnParticles(sim.px, sim.py, '#f5d0fe', 14, 2.8);
            } else {
              sim.vy = 0;
              sim.grounded = true;
              sim.jumpsLeft = 1;
              sim.uppercutsUsedInAir = 0;
            }
          } else {
            // Corner Correction #3 — Upward Ceiling Head-Bonk Nudge (up to 10px): slide around overhang lip & keep jump momentum!
            const firstDir = sim.px >= plat.x + plat.w * 0.5 ? 1 : -1;
            let nudged = false;
            for (let dx = 1; dx <= 10; dx++) {
              if (!overlapsAnySolid(sim.px + firstDir * dx, sim.py)) {
                sim.px += firstDir * dx;
                nudged = true;
                break;
              }
              if (!overlapsAnySolid(sim.px - firstDir * dx, sim.py)) {
                sim.px -= firstDir * dx;
                nudged = true;
                break;
              }
            }
            if (!nudged) {
              sim.py = plat.y + plat.h + ph;
              sim.vy = 0;
            }
          }
        }
      }
      if (wasGrounded && !sim.grounded && sim.vy >= 0) {
        sim.coyoteMs = Math.max(sim.coyoteMs, sim.dashMs > 0 ? 165 : 145);
      }
      if (
        sim.grounded &&
        sim.dashMs <= 0 &&
        !sim.benchSitting &&
        !cutscenePlaying &&
        Math.abs(sim.vx) > 1.6
      ) {
        soundEngine.playFootstep('stone');
      }
      if (!wasGrounded && sim.grounded && prevVyBeforeLand >= 2.6) {
        const heavyLand = prevVyBeforeLand >= 7.6;
        const medLand = prevVyBeforeLand >= 5.0;
        triggerPlayerSquash(
          heavyLand ? 1.32 : medLand ? 1.22 : 1.15,
          heavyLand ? 0.70 : medLand ? 0.80 : 0.86,
          heavyLand ? 190 : 145
        );
        if (heavyLand) {
          addShake(sim.cam, 1.9, 75, 0, 1);
          spawnLandingDustBurst(sim.px, sim.py, true);
          spawnParticles(sim.px, sim.py, '#e2e8f0', 6, 2.0, 0.05);
        } else if (medLand) {
          spawnLandingDustBurst(sim.px, sim.py, false);
          spawnParticles(sim.px, sim.py, '#cbd5e1', 4, 1.4, 0.05);
        }
        if (medLand) {
          spawnPixelfx(
            'landSmoke',
            sim.px,
            sim.py,
            0,
            '#94a3b8',
            '#e2e8f0',
            Math.min(1.4, prevVyBeforeLand / 6.5),
            320
          );
        }
      }

      // GROUND-POUND DIVE SLAM IMPACT DETONATION!
      if (sim.diveSlamActive && sim.grounded) {
        sim.diveSlamActive = false;
        const slamCol = sim.diveSlamColor;
        const slamCore = sim.diveSlamCore;
        const slamDmg = sim.diveSlamDmg;
        const slamRadius = Math.max(92, sim.diveSlamRadius);
        const slamBurn = sim.diveSlamBurn;
        const slamLifesteal = sim.diveSlamLifesteal;
        sim.diveSlamBurn = false;
        sim.diveSlamLifesteal = 0;

        spawnPixelfx('landSmoke', sim.px, sim.py, 0, slamCol, slamCore, 1.45, 360);
        const diveWeaponId =
          inventoryRef.current[activeSlotRef.current] ??
          inventoryRef.current[0] ??
          getFurryClassDef(classRef.current).starterWeaponId;
        const diveWeapon = getFurryWeaponDef(diveWeaponId);
        weaponSfx.playWeaponAttack(diveWeapon, 2, { isDiveSlamLand: true });
        addShake(sim.cam, 6.8, 220, 0, 1);
        // patch-gg/pixelfx ground-pound hammer shockwave + quake earth cracks!
        pixelFxRef.current.spawn('hammer_smash', sim.px, sim.py + 2, {
          scale: 0.86,
          flip: sim.facing < 0,
          palette: resolveWeaponPixelFxPalette(diveWeapon, slamCol),
          speed: 1.5,
          maxDuration: 0.72,
          sfx: false,
        });
        pixelFxRef.current.spawn('quake', sim.px, sim.py + 2, {
          scale: 0.78,
          palette: resolveWeaponPixelFxPalette(diveWeapon, slamCol),
          speed: 1.35,
          maxDuration: 0.62,
          sfx: false,
        });
        pushBoundedDropOldest(
          sim.slashEffects,
          {
            x: sim.px,
            y: sim.py - 14,
            angle: Math.PI / 2,
            colorCore: slamCore,
            colorOuter: slamCol,
            rainbow: sim.diveSlamRainbow,
            radius: Math.round(slamRadius * 0.82),
            life: 270,
            maxLife: 270,
            style: 'diveSlam',
            weaponId: diveWeapon.id,
            weaponName: diveWeapon.name,
          },
          MAX_SLASH_EFFECTS
        );
        spawnRing(sim.px, sim.py - 6, slamRadius, slamCol, 280);
        spawnParticles(sim.px, sim.py - 4, slamCol, 18, 4.6, 0.12);
        spawnParticles(sim.px, sim.py - 4, '#ffffff', 10, 3.6, 0.08);
        // Visual shockwave & camera punch only — avoid text clutter on slam!

        // Wide radial crater smash damage + bullet clear!
        for (const en of sim.enemies) {
          if (en.hp <= 0) continue;
          const dist = Math.hypot(en.x - sim.px, en.y - en.h / 2 - (sim.py - 10));
          if (dist <= slamRadius) {
            en.vulnMs = Math.max(en.vulnMs ?? 0, 3600);
            damageEnemy(en, slamDmg, slamCol, en.x >= sim.px ? 1 : -1, false, {
              burn: slamBurn,
              lifestealChance: slamLifesteal,
              knockScale: 1.35,
            });
          }
        }
        clearEnemyProjectiles(
          (pr) => Math.hypot(pr.x - sim.px, pr.y - (sim.py - 10)) <= slamRadius + 16,
          slamCol
        );

        // Twin low-altitude short-range ground shockwaves rushing left & right!
        for (const sdir of [-1, 1]) {
          pushPlayerProjectile(sim, {
            kind: 'flameWave',
            x: sim.px + sdir * 20,
            y: sim.py - 12,
            vx: sdir * 8.2,
            vy: 0,
            angle: sdir === 1 ? 0 : Math.PI,
            damage: Math.round(slamDmg * 0.65 * 10) / 10,
            radius: 13,
            colorCore: slamCore,
            colorOuter: slamCol,
            rainbow: sim.diveSlamRainbow,
            life: 440,
            maxLife: 440,
            pierceLeft: 4,
            bouncesLeft: 0,
            gravity: 0,
            burn: slamBurn,
            hitIds: new Set(),
            trail: [{ x: sim.px, y: sim.py - 12 }],
          });
        }
      }

      // Parkour Checkpoint Activation
      for (const cp of room.checkpoints) {
        if (
          sim.activeCheckpointId !== cp.id &&
          Math.hypot(sim.px - cp.x, sim.py - cp.y) < 42
        ) {
          sim.activeCheckpointId = cp.id;
          sim.parkourSafeX = cp.x;
          sim.parkourSafeY = cp.y - 2;
          soundEngine.playHeal();
          spawnRing(cp.x, cp.y - 30, 38, '#38bdf8', 320);
          spawnInteractAnim('checkpoint', cp.x, cp.y - 14, '#38bdf8', 880);
          spawnText(cp.x, cp.y - 54, '跑酷存档点已激活', '#7dd3fc');
        }
      }

      // ---- 4. MULTI-SCREEN ROOM TRANSITIONS + ANTI-VOID / RAPID-SWITCH SAFETY CLAMP ----
      let transitionedRoom = false;
      const ex = room.exits;
      if (sim.exitLockMs <= 0) {
        if (
          ex.right &&
          sim.px > room.width - 14 &&
          sim.py >= (ex.right.minY ?? 0) &&
          sim.py <= (ex.right.maxY ?? room.height)
        ) {
          enterRoom(ex.right.to, ex.right.spawnX, ex.right.spawnY, ex.right.entryVx ?? 0, ex.right.entryVy ?? 0);
          transitionedRoom = true;
        } else if (
          ex.left &&
          sim.px < 14 &&
          sim.py >= (ex.left.minY ?? 0) &&
          sim.py <= (ex.left.maxY ?? room.height)
        ) {
          enterRoom(ex.left.to, ex.left.spawnX, ex.left.spawnY, ex.left.entryVx ?? 0, ex.left.entryVy ?? 0);
          transitionedRoom = true;
        } else if (
          ex.up &&
          sim.py < 48 &&
          sim.px >= (ex.up.minX ?? 0) &&
          sim.px <= (ex.up.maxX ?? room.width)
        ) {
          enterRoom(ex.up.to, ex.up.spawnX, ex.up.spawnY, ex.up.entryVx ?? 1.5, ex.up.entryVy ?? -3.2);
          transitionedRoom = true;
        } else if (
          ex.down &&
          sim.py > room.height - 6 &&
          sim.px >= (ex.down.minX ?? 0) &&
          sim.px <= (ex.down.maxX ?? room.width)
        ) {
          enterRoom(ex.down.to, ex.down.spawnX, ex.down.spawnY, ex.down.entryVx ?? 0, ex.down.entryVy ?? 1.2);
          transitionedRoom = true;
        }
      }

      if (transitionedRoom) {
        // Immediately end this frame so stale old-room physics/camera NEVER run on new room coordinates!
        renderFrame(now);
        scheduleNextFrame();
        return;
      }

      // Hard World-Boundary Safety Clamp (prevents walking/dashing into the void during exitLockMs or rapid room switching!)
      if (sim.px < 16 && (sim.exitLockMs > 0 || !ex.left)) {
        sim.px = 16;
        if (sim.vx < 0) sim.vx = 0;
      }
      if (sim.px > room.width - 16 && (sim.exitLockMs > 0 || !ex.right)) {
        sim.px = room.width - 16;
        if (sim.vx > 0) sim.vx = 0;
      }
      if (sim.py < 42 && (sim.exitLockMs > 0 || !ex.up)) {
        sim.py = 42;
        if (sim.vy < 0) sim.vy = 0;
      }
      // Emergency void failsafe (if NaN or somehow pushed outside room bounds, instantly rescue to safe room point!)
      if (
        !Number.isFinite(sim.px) ||
        !Number.isFinite(sim.py) ||
        sim.px < -24 ||
        sim.px > room.width + 24 ||
        sim.py < -40 ||
        sim.py > room.height + 24
      ) {
        const rescue = findSafeRoomPoint(room, sim.parkourSafeX, sim.parkourSafeY);
        sim.px = rescue.x;
        sim.py = rescue.y;
        sim.vx = 0;
        sim.vy = 0;
        sim.dashMs = 0;
        snapCameraToPlayer(sim.cam, sim.px, sim.py - 18, room.width, room.height);
      }

      // ---- 5. SUMMONER MINION AI (Strictly Bounded by Instructor-Upgradable Track Range & Whip Priority!) ----
      const pickMinionTarget = (): ActiveEnemy | null => {
        if (cutscenePlaying) return null;
        const baseRange = sim.minionTrackRange;
        // 1) Strictly prioritize Whip-Tagged enemies (with +70px focus bonus so Whips command minions!)
        let bestTagged: ActiveEnemy | null = null;
        let bestTaggedD = baseRange + 70;
        for (const en of sim.enemies) {
          if (en.hp <= 0) continue;
          const isTagged = (en.whipTagMs ?? 0) > 0 || en.id === sim.summonTargetId;
          if (!isTagged) continue;
          const d = Math.hypot(en.x - sim.px, en.y - en.h / 2 - (sim.py - 18));
          if (d < bestTaggedD) {
            bestTaggedD = d;
            bestTagged = en;
          }
        }
        if (bestTagged) return bestTagged;

        // 2) Otherwise closest enemy within current tracking range (starts compact at 210px!)
        let best: ActiveEnemy | null = null;
        let bestD = baseRange;
        for (const en of sim.enemies) {
          if (en.hp <= 0) continue;
          const d = Math.hypot(en.x - sim.px, en.y - en.h / 2 - (sim.py - 18));
          if (d < bestD) {
            bestD = d;
            best = en;
          }
        }
        return best;
      };

      const hitEnemyWithMinion = (
        en: ActiveEnemy,
        m: MinionEntity,
        mCol: string,
        knockDir: -1 | 1,
        knockScale = 0.28,
        dmgScale = 1,
        quietHit = false
      ) => {
        if (cutscenePlaying) return;
        const hasTag = (en.whipTagMs ?? 0) > 0;
        const tagBonus = hasTag ? en.whipTagBonus ?? 0 : 0;
        const forcePrismCrit = Boolean(hasTag && en.prismCrit);
        const totalDmg = Math.round((m.damage * dmgScale + tagBonus + (forcePrismCrit ? 1.8 : 0)) * 10) / 10;

        damageEnemy(en, totalDmg, forcePrismCrit ? '#f472b6' : mCol, knockDir, false, {
          lightHit: !forcePrismCrit,
          quietHit,
          knockScale,
          soulOrbs: quietHit ? 0 : 1,
          burn: m.burn,
          forceCrit: forcePrismCrit,
          isDirectPlayerHit: false,
        });

        // Firecracker Whip Detonation!
        if (hasTag && en.firecrackerReady) {
          en.firecrackerReady = false;
          explodeAt(en.x, en.y - en.h / 2, 56, totalDmg * 1.45, '#f97316', true);
          spawnText(en.x, en.y - en.h - 14, '炎爆引爆!', '#fb923c');
        }
        // Dark Harvest Whip Shadow Chain Cleave!
        if (hasTag && en.darkHarvestReady) {
          en.darkHarvestReady = false;
          const pts: { x: number; y: number }[] = [{ x: en.x, y: en.y - en.h / 2 }];
          let hits = 0;
          for (const other of sim.enemies) {
            if (other.id === en.id || other.hp <= 0 || hits >= 3) continue;
            if (Math.hypot(other.x - en.x, other.y - en.y) < 165) {
              pts.push({ x: other.x, y: other.y - other.h / 2 });
              damageEnemy(other, totalDmg * 0.78, '#a855f7', other.x >= en.x ? 1 : -1, false, {
                lightHit: true,
                soulOrbs: 0,
                isDirectPlayerHit: false,
              });
              hits += 1;
            }
          }
          if (pts.length > 1) {
            pushBoundedDropOldest(
              sim.chainLightnings,
              {
                points: pts,
                colorCore: '#f5d0fe',
                colorOuter: '#9333ea',
                life: 185,
                maxLife: 185,
              },
              MAX_CHAIN_LIGHTNINGS
            );
          }
          spawnRing(en.x, en.y - en.h / 2, 44, '#a855f7', 220);
        }
      };

      const minionCdMult = sim.whipSpeedBuffMs > 0 ? 0.75 : 1;

      sim.minions.forEach((m, idx) => {
        if (m.attackCdMs > 0) m.attackCdMs -= dt;
        const target = pickMinionTarget();
        const total = Math.max(1, sim.minions.length);
        const skin = (m.speciesSkin as MinionSpeciesSkin) || 'default';
        const fp = getMinionFlightParams(skin);
        const phase = m.hueOffset * 0.12 + idx * 1.35;
        const formAngle = -Math.PI * 0.85 + ((idx + 0.5) / total) * (Math.PI * 0.7);
        const tSec = now * 0.001;
        // Distinct per-species idle flight choreography (Owl majestic glide vs Finch chirp-hop vs Butterfly figure-8 vs Atom orbit!)
        let patternOffX = Math.sin(tSec * fp.swayFreq + phase) * fp.swayAmp;
        let patternOffY = Math.sin(tSec * fp.bobFreq + phase * 1.4) * fp.bobAmp;
        if (fp.pattern === 'orbitSpin') {
          const oa = tSec * fp.swayFreq + (idx * Math.PI * 2) / total;
          patternOffX = Math.cos(oa) * (24 + fp.swayAmp * 0.7);
          patternOffY = Math.sin(oa) * (16 + fp.bobAmp * 0.7) - 10;
        } else if (fp.pattern === 'majesticGlide') {
          patternOffX = Math.sin(tSec * fp.swayFreq + phase) * (fp.swayAmp * 1.35);
          patternOffY = Math.cos(tSec * fp.bobFreq + phase) * fp.bobAmp - 18;
        } else if (fp.pattern === 'flutterDrift') {
          patternOffX = Math.sin(tSec * fp.swayFreq + phase) * fp.swayAmp * 1.2;
          patternOffY = Math.sin(tSec * fp.swayFreq * 2 + phase) * fp.bobAmp - 8;
        } else if (fp.pattern === 'chirpDart') {
          patternOffY = -Math.abs(Math.sin(tSec * fp.bobFreq + phase)) * fp.bobAmp * 1.4;
        }
        const homeX = sim.px - sim.facing * 24 + Math.cos(formAngle) * 28 + patternOffX;
        const homeY = sim.py - 38 + Math.sin(formAngle) * 18 + patternOffY;
        const mCol = m.colorA ?? '#22d3ee';

        if (m.kind === 'stardustDragon') {
          let tx = sim.px + Math.cos(now / 520) * 65;
          let ty = sim.py - 56 + Math.sin(now / 380) * 24;
          let speed = 5.4;
          if (target) {
            tx = target.x + Math.cos(now / 180) * 14;
            ty = target.y - target.h / 2 + Math.sin(now / 180) * 14;
            speed = 7.6;
          }
          const desiredAng = Math.atan2(ty - m.y, tx - m.x);
          let diff = desiredAng - m.angle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          m.angle += Math.max(-0.14 * step, Math.min(0.14 * step, diff));
          m.vx = Math.cos(m.angle) * speed;
          m.vy = Math.sin(m.angle) * speed;
          m.x += m.vx * step;
          m.y += m.vy * step;

          const segCount = Math.min(10, Math.max(2, m.segmentCount ?? m.slotCost));
          if (!m.segments || m.segments.length !== segCount) {
            m.segments = Array.from({ length: segCount }, (_, s) => ({ x: m.x - s * 10, y: m.y }));
          }
          m.segments[0] = { x: m.x, y: m.y };
          for (let s = 1; s < m.segments.length; s++) {
            const prev = m.segments[s - 1];
            const cur = m.segments[s];
            const dx = cur.x - prev.x;
            const dy = cur.y - prev.y;
            const d = Math.hypot(dx, dy) || 1;
            cur.x = prev.x + (dx / d) * 11;
            cur.y = prev.y + (dy / d) * 11;
          }

          // Independent per-segment hitboxes (up to 10 segments):
          // Each segment has an O(1) timestamp-based 1000ms internal CD per enemy, and ZERO CD against different enemies!
          if (!m.hitUntilMap) m.hitUntilMap = new Map();
          const hitMap = m.hitUntilMap;
          if (hitMap.size > 96) {
            for (const [k, until] of hitMap.entries()) {
              if (until <= now) hitMap.delete(k);
            }
          }
          const dragKnockDir: -1 | 1 = m.vx >= 0 ? 1 : -1;
          for (let si = 0; si < m.segments.length; si++) {
            const seg = m.segments[si];
            const hitR = si === 0 ? 24 : 19;
            for (const en of sim.enemies) {
              if (en.hp <= 0) continue;
              const dx = en.x - seg.x;
              const dy = en.y - en.h * 0.5 - seg.y;
              const effR = hitR + en.w * 0.35;
              if (dx * dx + dy * dy > effR * effR) continue;
              const cdKey = `${si}:${en.id}`;
              if ((hitMap.get(cdKey) ?? 0) > now) continue;
              hitMap.set(cdKey, now + 1000);
              hitEnemyWithMinion(
                en,
                m,
                mCol,
                dragKnockDir,
                si === 0 ? 0.28 : 0.12,
                si === 0 ? 1 : 0.72,
                si > 0 // Body segments use quietHit so 10-segment sweeps stay locked at silky 60fps!
              );
            }
          }
        } else if (m.kind === 'terraprisma') {
          m.trail.push({ x: m.x, y: m.y });
          if (m.trail.length > 10) m.trail.shift();
          if (!m.hitUntilMap) m.hitUntilMap = new Map();
          const pMap = m.hitUntilMap;
          if (pMap.size > 48) {
            for (const [k, until] of pMap.entries()) {
              if (until <= now) pMap.delete(k);
            }
          }
          if (target) {
            const tx = target.x;
            const ty = target.y - target.h / 2;
            if (m.state !== 'dash' && m.attackCdMs <= 0) {
              const ang = Math.atan2(ty - m.y, tx - m.x);
              m.angle = ang;
              m.vx = Math.cos(ang) * 11.4;
              m.vy = Math.sin(ang) * 11.4;
              m.state = 'dash';
              m.dashTimerMs = 175;
              m.attackCdMs = Math.round(180 * minionCdMult);
            } else if (m.state === 'dash') {
              m.x += m.vx * step;
              m.y += m.vy * step;
              m.dashTimerMs -= dt;
              // Independent per-enemy collision during piercing prism dash!
              for (const en of sim.enemies) {
                if (en.hp <= 0) continue;
                const dx = en.x - m.x;
                const dy = en.y - en.h * 0.5 - m.y;
                if (dx * dx + dy * dy <= 28 * 28 && (pMap.get(en.id) ?? 0) <= now) {
                  pMap.set(en.id, now + Math.round(320 * minionCdMult));
                  hitEnemyWithMinion(en, m, mCol, m.vx >= 0 ? 1 : -1, 0.3, 1, false);
                }
              }
              if (m.dashTimerMs <= 0) m.state = 'return';
            } else {
              const tLerp = 1 - Math.pow(1 - 0.14, step);
              m.x += (tx + Math.cos(now / 180 + idx) * 58 - m.x) * tLerp;
              m.y += (ty - 24 + Math.sin(now / 180 + idx) * 42 - m.y) * tLerp;
              m.angle = Math.atan2(ty - m.y, tx - m.x);
            }
          } else {
            m.state = 'idle';
            const tLerp = 1 - Math.pow(1 - 0.14, step);
            m.x += (homeX - m.x) * tLerp;
            m.y += (homeY - m.y) * tLerp;
            m.angle = -Math.PI / 2 + Math.sin(now / 320 + idx) * 0.25;
          }
        } else if (m.kind === 'foxfire') {
          const fLerp = 1 - Math.pow(1 - 0.1, step);
          m.x += (homeX - m.x) * fLerp;
          m.y += (homeY - 6 - m.y) * fLerp;
          if (target && m.attackCdMs <= 0) {
            m.attackCdMs = Math.round(720 * minionCdMult);
            const ang = Math.atan2(target.y - target.h / 2 - m.y, target.x - m.x);
            const tagBonus = (target.whipTagMs ?? 0) > 0 ? target.whipTagBonus ?? 0 : 0;
            pushPlayerProjectile(sim, {
              kind: 'foxEmber',
              x: m.x,
              y: m.y,
              vx: Math.cos(ang) * 6.8,
              vy: Math.sin(ang) * 6.8,
              angle: ang,
              damage: m.damage + tagBonus,
              radius: 6,
              colorCore: m.colorB ?? '#e0e7ff',
              colorOuter: mCol,
              life: 1100,
              maxLife: 1100,
              pierceLeft: 0,
              bouncesLeft: 0,
              gravity: 0,
              homing: true,
              burn: m.burn,
              isMinionShot: true,
              hitIds: new Set(),
              trail: [],
            });
          }
        } else if (m.kind === 'slime') {
          const goalX = target ? target.x : sim.px - sim.facing * (28 + (idx % 3) * 18);
          const dx = goalX - m.x;
          if (Math.hypot(sim.px - m.x, sim.py - m.y) > Math.max(240, sim.minionTrackRange + 40)) {
            m.x = sim.px - sim.facing * 20;
            m.y = sim.py - 28;
            m.vy = -3;
          } else {
            m.vy = Math.min(7.5, m.vy + 0.3 * step);
            m.vx += Math.sign(dx) * 0.35 * step;
            m.vx = Math.max(-4.0, Math.min(4.0, m.vx));
            // Separate X step & solid-wall rebound (prevents snapping onto outer walls with plat.y === 0!)
            const prevX = m.x;
            m.x += m.vx * step;
            if (m.x < 32) {
              m.x = 32;
              m.vx = Math.abs(m.vx) * 0.65;
            } else if (m.x > room.width - 32) {
              m.x = room.width - 32;
              m.vx = -Math.abs(m.vx) * 0.65;
            }
            for (const plat of room.platforms) {
              if (plat.oneWay) continue;
              if (aabbOverlap(m.x - 8, m.y - 12, 16, 12, plat.x, plat.y, plat.w, plat.h)) {
                if (prevX <= plat.x) {
                  m.x = plat.x - 8;
                } else if (prevX >= plat.x + plat.w) {
                  m.x = plat.x + plat.w + 8;
                } else {
                  m.x = prevX;
                }
                m.vx = -m.vx * 0.65;
                break;
              }
            }
            // Separate Y step: only land on top surfaces >= ceiling (plat.y >= 24) when descending from above!
            const prevY = m.y;
            m.y += m.vy * step;
            for (const plat of room.platforms) {
              if (
                m.vy >= 0 &&
                prevY <= plat.y + 4 &&
                plat.y >= 24 &&
                aabbOverlap(m.x - 8, m.y - 12, 16, 12, plat.x, plat.y, plat.w, plat.h)
              ) {
                m.y = plat.y;
                if (target && target.y < m.y - 40) {
                  const liftFrac = Math.min(1, (m.y - target.y - 40) / 100);
                  m.vy = -(5.8 + liftFrac * 2.4);
                } else {
                  m.vy = Math.abs(dx) > 14 ? -5.6 : -2.6;
                }
                break;
              } else if (
                m.vy < 0 &&
                !plat.oneWay &&
                prevY - 12 >= plat.y + plat.h - 4 &&
                aabbOverlap(m.x - 8, m.y - 12, 16, 12, plat.x, plat.y, plat.w, plat.h)
              ) {
                m.y = plat.y + plat.h + 12;
                m.vy = 0;
                break;
              }
            }
            m.y = Math.max(36, Math.min(room.height - 24, m.y));
          }
          if (!m.hitUntilMap) m.hitUntilMap = new Map();
          const sMap = m.hitUntilMap;
          for (const en of sim.enemies) {
            if (en.hp <= 0) continue;
            const dx2 = en.x - m.x;
            const dy2 = en.y - en.h * 0.5 - m.y;
            if (dx2 * dx2 + dy2 * dy2 <= 24 * 24 && (sMap.get(en.id) ?? 0) <= now) {
              sMap.set(en.id, now + Math.round(480 * minionCdMult));
              m.vy = -5.4;
              hitEnemyWithMinion(en, m, mCol, m.vx >= 0 ? 1 : -1, 0.3);
            }
          }
        } else {
          m.trail.push({ x: m.x, y: m.y });
          if (m.trail.length > (m.kind === 'blade' ? 8 : 5)) m.trail.shift();
          const swoopSpeed = m.kind === 'blade' ? 9.2 : m.kind === 'bat' ? 7.6 : 5.6;
          const hitCd = Math.round((m.kind === 'blade' ? 320 : m.kind === 'bat' ? 400 : 500) * minionCdMult);
          if (!m.hitUntilMap) m.hitUntilMap = new Map();
          const bMap = m.hitUntilMap;
          if (target) {
            const tx = target.x;
            const ty = target.y - target.h / 2;
            const dx = tx - m.x;
            const dy = ty - m.y;
            const d = Math.hypot(dx, dy) || 1;
            if (m.state === 'return') {
              const rLerp = 1 - Math.pow(1 - 0.14, step);
              m.x += (homeX - m.x) * rLerp;
              m.y += (homeY - m.y) * rLerp;
              m.angle = Math.atan2(homeY - m.y, homeX - m.x);
              if (Math.hypot(homeX - m.x, homeY - m.y) < 24) m.state = 'idle';
            } else {
              const vLerp = 1 - Math.pow(1 - 0.22, step);
              m.vx += ((dx / d) * swoopSpeed - m.vx) * vLerp;
              m.vy += ((dy / d) * swoopSpeed - m.vy) * vLerp;
              m.x += m.vx * step;
              m.y += m.vy * step;
              m.angle = Math.atan2(m.vy, m.vx);
              let struckAny = false;
              for (const en of sim.enemies) {
                if (en.hp <= 0) continue;
                const ex = en.x - m.x;
                const ey = en.y - en.h * 0.5 - m.y;
                if (ex * ex + ey * ey <= 23 * 23 && (bMap.get(en.id) ?? 0) <= now) {
                  bMap.set(en.id, now + hitCd);
                  hitEnemyWithMinion(en, m, mCol, m.vx >= 0 ? 1 : -1, 0.25);
                  struckAny = true;
                }
              }
              if (struckAny) {
                if (m.kind === 'bat') m.state = 'return';
                else {
                  m.vx = -m.vx * 0.65;
                  m.vy = -3.2;
                }
              }
            }
          } else {
            m.state = 'idle';
            const iLerp = 1 - Math.pow(1 - 0.12, step);
            m.x += (homeX - m.x) * iLerp;
            m.y += (homeY - m.y) * iLerp;
            m.angle = sim.facing === 1 ? 0 : Math.PI;
          }
        }
      });

      // ---- 6. PROJECTILES & VFX UPDATES ----
      for (const p of sim.projectiles) {
        const prevX = p.x;
        const prevY = p.y;
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > (p.kind === 'terraBeam' || p.kind === 'railBolt' ? 9 : 6)) {
          p.trail.shift();
        }
        if (p.homing) {
          let nearest: ActiveEnemy | null = null;
          let nd = 280;
          for (const en of sim.enemies) {
            if (en.hp <= 0 || p.hitIds.has(en.id)) continue;
            const d = Math.hypot(en.x - p.x, en.y - en.h / 2 - p.y);
            if (d < nd) {
              nd = d;
              nearest = en;
            }
          }
          if (nearest) {
            const curSp = Math.max(5.5, Math.hypot(p.vx, p.vy));
            const ang = Math.atan2(nearest.y - nearest.h / 2 - p.y, nearest.x - p.x);
            p.vx += Math.cos(ang) * 0.65 * step;
            p.vy += Math.sin(ang) * 0.65 * step;
            const sp = Math.hypot(p.vx, p.vy) || 1;
            const targetSp = Math.min(Math.max(8.5, curSp), 11.5);
            p.vx = (p.vx / sp) * targetSp;
            p.vy = (p.vy / sp) * targetSp;
          }
        }

        p.trajAgeMs = (p.trajAgeMs ?? 0) + dt;
        const tKind = p.trajectory ?? 'straight';

        // Layer-B Bullet Magnetism: Subtle In-Flight Forward-Cone Pull (112px, cos > 0.76) so grazing shots curve cleanly in!
        if (!p.homing && tKind !== 'boomerang' && tKind !== 'orbitPulse') {
          const curSp = Math.hypot(p.vx, p.vy);
          if (curSp >= 2.5) {
            const dirX = p.vx / curSp;
            const dirY = p.vy / curSp;
            let magTarget: ActiveEnemy | null = null;
            let magBestDist = 112;
            for (const en of sim.enemies) {
              if (en.hp <= 0 || p.hitIds.has(en.id)) continue;
              const dx = en.x - p.x;
              const dy = en.y - en.h * 0.5 - p.y;
              const d = Math.hypot(dx, dy);
              if (d < 8 || d >= magBestDist) continue;
              const dot = (dx * dirX + dy * dirY) / d;
              if (dot > 0.76) {
                magBestDist = d;
                magTarget = en;
              }
            }
            if (magTarget) {
              const curAng = Math.atan2(p.vy, p.vx);
              const targetAng = Math.atan2(magTarget.y - magTarget.h * 0.5 - p.y, magTarget.x - p.x);
              let da = targetAng - curAng;
              while (da > Math.PI) da -= Math.PI * 2;
              while (da < -Math.PI) da += Math.PI * 2;
              const maxTurn = 0.065 * step;
              const nextAng = curAng + Math.sign(da) * Math.min(Math.abs(da), maxTurn);
              p.vx = Math.cos(nextAng) * curSp;
              p.vy = Math.sin(nextAng) * curSp;
              p.angle = nextAng;
              if (p.baseVx !== undefined && p.baseVy !== undefined) {
                const bSp = Math.hypot(p.baseVx, p.baseVy);
                p.baseVx = Math.cos(nextAng) * bSp;
                p.baseVy = Math.sin(nextAng) * bSp;
              }
            }
          }
        }

        let moveVx = p.vx;
        let moveVy = p.vy;

        if (tKind === 'sineWave' || tKind === 'helixTwin' || tKind === 'orbitPulse') {
          // Graceful perpendicular oscillation / twin DNA helix weave!
          const bSp = Math.max(0.5, Math.hypot(p.vx, p.vy));
          const perpX = -p.vy / bSp;
          const perpY = p.vx / bSp;
          const rawFreq = p.waveFreq ?? 0.013;
          const freqMs = rawFreq > 0.5 ? rawFreq * 0.002 : rawFreq;
          const rawAmp = p.waveAmp ?? (tKind === 'helixTwin' ? 3.2 : 2.3);
          const velAmp =
            (rawAmp > 4.5 ? Math.min(3.8, (rawAmp * (rawFreq > 0.5 ? rawFreq : 9)) / 60) : rawAmp) *
            (tKind === 'orbitPulse' ? 0.65 : 1);
          const osc = Math.cos(p.trajAgeMs * freqMs + (p.trajPhase ?? 0)) * velAmp;
          moveVx += perpX * osc;
          moveVy += perpY * osc;
        } else if (tKind === 'accelerate') {
          // Dramatic wind-up pause then supersonic burst!
          const mult = p.trajAgeMs < 110 ? 0.56 : Math.min(1.52, 0.56 + ((p.trajAgeMs - 110) / 180) * 0.96);
          if (p.baseVx !== undefined && p.baseVy !== undefined) {
            p.vx = p.baseVx * mult;
            p.vy = p.baseVy * mult;
            moveVx = p.vx;
            moveVy = p.vy;
          }
        } else if (tKind === 'boomerang') {
          // Flies outward, decelerates, then whips smoothly back toward the player!
          const returnStart = p.maxLife * 0.36;
          if (p.trajAgeMs > returnStart) {
            const dxR = sim.px - p.x;
            const dyR = sim.py - 18 - p.y;
            const dR = Math.max(1, Math.hypot(dxR, dyR));
            if (p.trajAgeMs - dt <= returnStart) {
              p.hitIds.clear(); // Allow slicing enemies again on return pass!
            }
            p.vx += (dxR / dR) * 0.68 * step;
            p.vy += (dyR / dR) * 0.68 * step;
            const curS = Math.hypot(p.vx, p.vy);
            if (curS > 11.5) {
              p.vx = (p.vx / curS) * 11.5;
              p.vy = (p.vy / curS) * 11.5;
            }
            moveVx = p.vx;
            moveVy = p.vy;
            if (dR < 22 && p.trajAgeMs > returnStart + 180) {
              p.life = 0;
            }
          } else {
            p.vx *= Math.pow(0.975, step);
            p.vy *= Math.pow(0.975, step);
            moveVx = p.vx;
            moveVy = p.vy;
          }
        } else if (tKind === 'zigzagBolt') {
          // Electric crackling lateral snap every ~70ms!
          const bSp = Math.max(0.5, Math.hypot(p.vx, p.vy));
          const perpX = -p.vy / bSp;
          const perpY = p.vx / bSp;
          const zigSign = Math.floor(p.trajAgeMs / 68 + (p.trajPhase ?? 0)) % 2 === 0 ? 1 : -1;
          const rawZig = p.waveAmp ?? 2.8;
          const zigAmp = rawZig > 4.5 ? Math.min(3.6, rawZig * 0.26) : rawZig;
          moveVx += perpX * zigSign * zigAmp;
          moveVy += perpY * zigSign * zigAmp;
        }

        // Emit weapon-specific shaped trail particles while in flight!
        if (p.trailShape && sim.particles.length < 210) {
          p.trailSparkCdMs = (p.trailSparkCdMs ?? 70) - dt;
          if (p.trailSparkCdMs <= 0) {
            p.trailSparkCdMs = p.charged ? 45 : 78;
            sim.particles.push({
              x: p.x + (Math.random() - 0.5) * 4,
              y: p.y + (Math.random() - 0.5) * 4,
              vx: -moveVx * 0.08 + (Math.random() - 0.5) * 0.8,
              vy: -moveVy * 0.08 + (Math.random() - 0.5) * 0.8,
              size: p.charged ? 4 : 3,
              color: p.rainbow
                ? RAINBOW_COLORS[Math.floor(Math.random() * RAINBOW_COLORS.length)]
                : Math.random() > 0.4
                ? p.colorOuter
                : p.trailColor2 || p.colorCore,
              color2: p.colorCore,
              life: 210 + Math.random() * 140,
              maxLife: 350,
              gravity: p.trailShape === 'flame' || p.trailShape === 'bubble' ? -0.025 : 0.02,
              shape: p.trailShape,
              spin: Math.random() * Math.PI * 2,
            });
          }
        }

        p.vy += p.gravity * step;
        const nextX = p.x + moveVx * step;
        const nextY = p.y + moveVy * step;
        p.angle = Math.atan2(moveVy, moveVx);
        p.life -= dt;

        let wallStopped = false;
        let impactX = nextX;
        let impactY = nextY;
        if (p.kind !== 'soulBlast') {
          const segDx = nextX - prevX;
          const segDy = nextY - prevY;
          let bestWallT: number | null = null;
          let hitX = false;
          let hitY = false;
          for (const plat of room.platforms) {
            if (plat.oneWay) continue;
            const rx = plat.x - p.radius;
            const ry = plat.y - p.radius;
            const rw = plat.w + p.radius * 2;
            const rh = plat.h + p.radius * 2;
            const tHit = rayBoxT(prevX, prevY, segDx, segDy, rx, ry, rw, rh);
            if (tHit !== null && tHit <= 1) {
              if (bestWallT === null || tHit < bestWallT) {
                bestWallT = tHit;
              }
              if (segmentIntersectsAABB(prevX, prevY, nextX, prevY, rx, ry, rw, rh)) {
                hitX = true;
              }
              if (segmentIntersectsAABB(prevX, prevY, prevX, nextY, rx, ry, rw, rh)) {
                hitY = true;
              }
            }
          }
          if (bestWallT !== null) {
            impactX = prevX + segDx * bestWallT;
            impactY = prevY + segDy * bestWallT;
            if (p.bouncesLeft > 0) {
              p.bouncesLeft -= 1;
              if (!hitX && !hitY) {
                if (Math.abs(segDx) >= Math.abs(segDy)) hitX = true;
                else hitY = true;
              }
              if (hitX) {
                p.vx = -p.vx * 0.94;
                if (typeof p.baseVx === 'number') p.baseVx = -p.baseVx;
              }
              if (hitY) {
                p.vy = -p.vy * 0.94;
                if (typeof p.baseVy === 'number') p.baseVy = -p.baseVy;
              }
              const bounceT = Math.max(0, bestWallT - 0.02);
              p.x = prevX + segDx * bounceT;
              p.y = prevY + segDy * bounceT;
              spawnParticles(impactX, impactY, p.colorOuter, 5, 2.0, 0.02);
            } else {
              p.x = impactX;
              p.y = impactY;
              wallStopped = true;
            }
          } else {
            p.x = nextX;
            p.y = nextY;
          }
        } else {
          p.x = nextX;
          p.y = nextY;
        }

        // Swept segment-vs-AABB enemy hit check (prevents tunneling even for supersonic rail bolts & wall-hugging enemies!)
        const sweepStartX = p.trail.length === 2 ? p.trail[0].x : prevX;
        const sweepStartY = p.trail.length === 2 ? p.trail[0].y : prevY;
        const sweepEndX = wallStopped ? impactX : p.x;
        const sweepEndY = wallStopped ? impactY : p.y;
        const pad = p.radius + 4;
        for (const en of sim.enemies) {
          if (en.hp <= 0 || p.hitIds.has(en.id)) continue;
          if (
            segmentIntersectsAABB(
              sweepStartX,
              sweepStartY,
              sweepEndX,
              sweepEndY,
              en.x - en.w / 2 - pad,
              en.y - en.h - pad,
              en.w + pad * 2,
              en.h + pad * 2
            )
          ) {
            p.hitIds.add(en.id);
            if (p.explosionRadius) {
              explodeAt(p.x, p.y, p.explosionRadius, p.damage, p.colorOuter, Boolean(p.burn));
              p.life = 0;
              wallStopped = false;
              break;
            }
            const isTaggedMinionHit = Boolean(p.isMinionShot && (en.whipTagMs ?? 0) > 0);
            const forcePrismCrit = Boolean(isTaggedMinionHit && en.prismCrit);
            const hitDmg = forcePrismCrit ? Math.round((p.damage + 1.8) * 10) / 10 : p.damage;
            damageEnemy(en, hitDmg, forcePrismCrit ? '#f472b6' : p.colorOuter, p.vx >= 0 ? 1 : -1, false, {
              burn: p.burn,
              poison: p.poison,
              lightHit: !forcePrismCrit && (p.kind === 'gatling' || p.kind === 'confetti' || p.kind === 'pellet'),
              soulOrbs: 1,
              forceCrit: Boolean(p.forceCrit) || forcePrismCrit,
              isDirectPlayerHit: !p.isMinionShot,
            });
            if (p.frost) en.frostRelicSlowMs = Math.max(en.frostRelicSlowMs ?? 0, 1200);
            if (isTaggedMinionHit && en.firecrackerReady) {
              en.firecrackerReady = false;
              explodeAt(en.x, en.y - en.h / 2, 56, hitDmg * 1.45, '#f97316', true);
              spawnText(en.x, en.y - en.h - 14, '炎爆引爆!', '#fb923c');
            }
            if (isTaggedMinionHit && en.darkHarvestReady) {
              en.darkHarvestReady = false;
              const pts: { x: number; y: number }[] = [{ x: en.x, y: en.y - en.h / 2 }];
              let hits = 0;
              for (const other of sim.enemies) {
                if (other.id === en.id || other.hp <= 0 || hits >= 3) continue;
                if (Math.hypot(other.x - en.x, other.y - en.y) < 165) {
                  pts.push({ x: other.x, y: other.y - other.h / 2 });
                  damageEnemy(other, hitDmg * 0.78, '#a855f7', other.x >= en.x ? 1 : -1, false, {
                    lightHit: true,
                    soulOrbs: 0,
                    isDirectPlayerHit: false,
                  });
                  hits += 1;
                }
              }
              if (pts.length > 1) {
                pushBoundedDropOldest(
                  sim.chainLightnings,
                  {
                    points: pts,
                    colorCore: '#f5d0fe',
                    colorOuter: '#9333ea',
                    life: 185,
                    maxLife: 185,
                  },
                  MAX_CHAIN_LIGHTNINGS
                );
              }
              spawnRing(en.x, en.y - en.h / 2, 44, '#a855f7', 220);
            }
            if (p.hitShape) {
              spawnParticles(p.x, p.y, p.colorOuter, p.charged ? 7 : 4, 2.8, 0.03, p.hitShape, p.colorCore);
              if (p.hitShape2) {
                spawnParticles(p.x, p.y, p.hitColor2 || p.colorCore, 3, 2.5, 0.02, p.hitShape2, '#ffffff');
              }
            }
            if (p.pierceLeft > 0) p.pierceLeft -= 1;
            else {
              p.life = 0;
              wallStopped = false;
              break;
            }
          }
        }

        // Check cracked secret walls hit by ANY player projectile (ranged arrows/bullets, mage bolts, chakrams, soul blasts)!
        if (p.life > 0 && sim.secretWall && !sim.secretWall.broken) {
          const sw = sim.secretWall;
          const swPad = p.radius + 14;
          if (
            segmentIntersectsAABB(
              sweepStartX,
              sweepStartY,
              nextX,
              nextY,
              sw.x - swPad,
              sw.y - swPad,
              sw.w + swPad * 2,
              sw.h + swPad * 2
            )
          ) {
            hitSecretWall(sw);
            if (p.explosionRadius) {
              explodeAt(p.x, p.y, p.explosionRadius, p.damage, p.colorOuter, Boolean(p.burn));
              p.life = 0;
              wallStopped = false;
            } else {
              spawnParticles(p.x, p.y, p.colorOuter, 6, 2.4, 0.02, p.hitShape ?? 'spark', p.colorCore);
              if (p.pierceLeft <= 0 && p.bouncesLeft <= 0) {
                p.life = 0;
                wallStopped = false;
              }
            }
          }
        }

        // Check destructible props hit by player projectiles!
        if (p.life > 0) {
          for (const d of sim.destructibles) {
            if (d.broken || d.hp <= 0) continue;
            if (
              aabbOverlap(
                p.x - p.radius,
                p.y - p.radius,
                p.radius * 2,
                p.radius * 2,
                d.x - d.w * 0.5,
                d.y - d.h,
                d.w,
                d.h
              )
            ) {
              hitDestructible(d);
              if (p.pierceLeft <= 0 && !p.explosionRadius) {
                p.life = 0;
                wallStopped = false;
                break;
              }
            }
          }
        }

        if (wallStopped && p.life > 0) {
          if (p.explosionRadius) {
            explodeAt(p.x, p.y, p.explosionRadius, p.damage, p.colorOuter, Boolean(p.burn));
          } else {
            spawnParticles(p.x, p.y, p.colorOuter, 6, 2.2, 0.02, p.hitShape ?? 'spark', p.colorCore);
          }
          p.life = 0;
        }
      }
      sim.projectiles = sim.projectiles.filter(
        (p) => p.life > 0 && p.x > -40 && p.x < room.width + 40 && p.y > -40 && p.y < room.height + 40
      );

      // ---- UPDATE DEDICATED TERRARIA + TRICK-COMBO TETHERED YO-YOS ----
      const yHandX = sim.px + sim.facing * 7;
      const yHandY = sim.py - 18;
      for (const yo of sim.activeYoyos) {
        yo.elapsed += dt;
        for (const [eid, cd] of yo.hitCooldowns.entries()) {
          if (cd - dt <= 0) yo.hitCooldowns.delete(eid);
          else yo.hitCooldowns.set(eid, cd - dt);
        }
        const u = Math.min(1, yo.elapsed / Math.max(1, yo.duration));

        if (yo.mode === 'sleeper') {
          // Terraria Sleeper: smoothly zip out to cursor, actively track cursor while grinding, then reel back!
          let rawTx = sim.mouseActive ? sim.mouseWorldX : yHandX + Math.cos(yo.aimAngle) * yo.maxReach;
          let rawTy = sim.mouseActive ? sim.mouseWorldY : yHandY + Math.sin(yo.aimAngle) * yo.maxReach;
          if (yo.homing && u < 0.78) {
            let bestEn: ActiveEnemy | null = null;
            let bestD = 160;
            for (const en of sim.enemies) {
              if (en.hp <= 0) continue;
              const d = Math.hypot(en.x - rawTx, en.y - en.h * 0.5 - rawTy);
              if (d < bestD && Math.hypot(en.x - yHandX, en.y - en.h * 0.5 - yHandY) <= yo.maxReach + 40) {
                bestD = d;
                bestEn = en;
              }
            }
            if (bestEn) {
              rawTx += (bestEn.x - rawTx) * 0.72;
              rawTy += (bestEn.y - bestEn.h * 0.5 - rawTy) * 0.72;
            }
          }
          const dxC = rawTx - yHandX;
          const dyC = rawTy - yHandY;
          const distC = Math.hypot(dxC, dyC) || 1;
          const clampDist = Math.min(yo.maxReach, distC);
          const goalX = u < 0.78 ? yHandX + (dxC / distC) * clampDist : yHandX;
          const goalY = u < 0.78 ? yHandY + (dyC / distC) * clampDist : yHandY;
          const followRate = u < 0.18 ? 0.34 : u < 0.78 ? 0.22 : 0.38;
          const yLerp = 1 - Math.pow(1 - followRate, step);
          yo.x += (goalX - yo.x) * yLerp;
          yo.y += (goalY - yo.y) * yLerp;
        } else if (yo.mode === 'aroundWorld') {
          // 360° blazing orbital sweep around the player!
          const ang = yo.aimAngle + yo.orbitDir * u * Math.PI * 2.25;
          const rCurve = Math.sin(Math.min(1, u * 1.15) * Math.PI) * yo.orbitRadius;
          const r = u < 0.82 ? Math.max(yo.orbitRadius * 0.75, rCurve) : yo.orbitRadius * (1 - (u - 0.82) / 0.18);
          yo.x = yHandX + Math.cos(ang) * r;
          yo.y = yHandY + Math.sin(ang) * r;
        } else if (yo.mode === 'trapeze') {
          // Mirrored figure-8 ∞ infinity loop projecting forward along aimAngle!
          const fwd = Math.sin(u * Math.PI) * yo.maxReach;
          const lat = Math.sin(u * Math.PI * 2) * yo.orbitRadius * yo.orbitDir;
          const ca = Math.cos(yo.aimAngle);
          const sa = Math.sin(yo.aimAngle);
          yo.x = yHandX + ca * fwd - sa * lat;
          yo.y = yHandY + sa * fwd + ca * lat;
        } else if (yo.mode === 'flashSnap') {
          // Ultra-fast straight whip-snap out and instant snap-back!
          const ext = u < 0.48 ? Math.sin((u / 0.48) * (Math.PI / 2)) : Math.cos(((u - 0.48) / 0.52) * (Math.PI / 2));
          yo.x = yHandX + Math.cos(yo.aimAngle) * yo.maxReach * ext;
          yo.y = yHandY + Math.sin(yo.aimAngle) * yo.maxReach * ext;
        } else {
          // Downward pogo snap
          const ext = Math.sin(u * Math.PI);
          yo.x = yHandX;
          yo.y = yHandY + yo.maxReach * ext;
        }

        // Soft cursor-proximity homing pull for non-sleeper yo-yo tricks when weapon has homing!
        if (yo.homing && yo.mode !== 'sleeper' && yo.mode !== 'pogo' && u < 0.78) {
          const refX = sim.mouseActive ? sim.mouseWorldX : yo.x;
          const refY = sim.mouseActive ? sim.mouseWorldY : yo.y;
          let bestEn: ActiveEnemy | null = null;
          let bestD = 160;
          for (const en of sim.enemies) {
            if (en.hp <= 0) continue;
            const d = Math.hypot(en.x - refX, en.y - en.h * 0.5 - refY);
            if (d < bestD && Math.hypot(en.x - yHandX, en.y - en.h * 0.5 - yHandY) <= yo.maxReach + 40) {
              bestD = d;
              bestEn = en;
            }
          }
          if (bestEn) {
            yo.x += (bestEn.x - yo.x) * 0.28;
            yo.y += (bestEn.y - bestEn.h * 0.5 - yo.y) * 0.28;
          }
        }

        yo.trail.push({ x: yo.x, y: yo.y });
        if (yo.trail.length > 11) yo.trail.shift();

        // Continuous Terraria-style multi-hit grinding (135ms internal CD per enemy)
        for (const en of sim.enemies) {
          if (en.hp <= 0 || yo.hitCooldowns.has(en.id)) continue;
          if (Math.hypot(en.x - yo.x, en.y - en.h * 0.5 - yo.y) <= yo.radius + Math.max(en.w, en.h) * 0.45) {
            yo.hitCooldowns.set(en.id, 135);
            damageEnemy(en, yo.damage, yo.colorOuter, en.x >= yHandX ? 1 : -1, false, {
              lightHit: yo.mode === 'sleeper',
              burn: yo.burn,
              forceCrit: Boolean(yo.forceCrit && u > 0.45),
              knockScale: yo.mode === 'sleeper' ? 0.35 : 0.75,
            });
            spawnParticles(yo.x, yo.y, yo.colorCore, 3, 2.5, 0.02, 'spark', yo.colorOuter);
          }
        }
        // Tethered yo-yos slice enemy bullets, shatter destructibles & break secret walls!
        clearEnemyProjectiles(
          (pr) => Math.hypot(pr.x - yo.x, pr.y - yo.y) <= yo.radius + (pr.radius ?? 6) + 8,
          yo.colorOuter
        );
        damageDestructiblesInCircle(yo.x, yo.y, yo.radius + 4);
        if (sim.secretWall && !sim.secretWall.broken) {
          const sw = sim.secretWall;
          const prevPt = yo.trail.length >= 2 ? yo.trail[yo.trail.length - 2] : { x: yHandX, y: yHandY };
          if (
            aabbOverlap(
              yo.x - yo.radius - 4,
              yo.y - yo.radius - 4,
              (yo.radius + 4) * 2,
              (yo.radius + 4) * 2,
              sw.x - 6,
              sw.y,
              sw.w + 12,
              sw.h
            ) ||
            segmentIntersectsAABB(prevPt.x, prevPt.y, yo.x, yo.y, sw.x - 6, sw.y, sw.w + 12, sw.h)
          ) {
            hitSecretWall(sw);
          }
        }
      }
      sim.activeYoyos = sim.activeYoyos.filter((yo) => yo.elapsed < yo.duration);

      for (const cat of sim.meowCats) {
        for (const [eid, cd] of cat.hitCooldowns.entries()) {
          if (cd - dt <= 0) cat.hitCooldowns.delete(eid);
          else cat.hitCooldowns.set(eid, cd - dt);
        }
        cat.trail.push({ x: cat.x, y: cat.y });
        if (cat.trail.length > 14) cat.trail.shift();
        cat.vy = Math.min(7.5, cat.vy + 0.16 * step);
        cat.spin += (cat.vx >= 0 ? 0.22 : -0.22) * step;
        cat.life -= dt;

        let bounced = false;
        const nextX = cat.x + cat.vx * step;
        let hitX = nextX < 10 || nextX > room.width - 10;
        if (!hitX) {
          for (const plat of room.platforms) {
            if (plat.oneWay) continue;
            if (aabbOverlap(nextX - 8, cat.y - 8, 16, 16, plat.x, plat.y, plat.w, plat.h)) {
              hitX = true;
              break;
            }
          }
        }
        if (hitX) {
          cat.vx = -cat.vx;
          bounced = true;
        } else cat.x = nextX;

        const nextY = cat.y + cat.vy * step;
        let hitY = nextY < 10 || nextY > room.height - 10;
        if (!hitY) {
          for (const plat of room.platforms) {
            if (plat.oneWay) continue;
            if (aabbOverlap(cat.x - 8, nextY - 8, 16, 16, plat.x, plat.y, plat.w, plat.h)) {
              hitY = true;
              break;
            }
          }
        }
        if (hitY) {
          const bvy = -cat.vy * 0.94;
          cat.vy = Math.abs(bvy) < 3.6 ? (bvy <= 0 ? -4.2 : 3.8) : bvy;
          bounced = true;
        } else cat.y = nextY;

        if (bounced) {
          damageDestructiblesInCircle(cat.x, cat.y, 24);
          const rb = RAINBOW_COLORS[Math.floor(Math.random() * RAINBOW_COLORS.length)];
          if (cat.bouncesLeft > 0) {
            cat.bouncesLeft -= 1;
            spawnRing(cat.x, cat.y, 26, rb, 220);
            spawnRainbowConfetti(cat.x, cat.y, 10, 3.2);
            if (sim.meowSoundCdMs <= 0) {
              soundEngine.playCatMeow();
              sim.meowSoundCdMs = 95;
            }
          } else {
            spawnRing(cat.x, cat.y, 38, '#f472b6', 260);
            spawnRainbowConfetti(cat.x, cat.y, 18, 4.0);
            cat.life = 0;
            continue;
          }
        }

        for (const en of sim.enemies) {
          if (en.hp <= 0 || cat.hitCooldowns.has(en.id)) continue;
          if (aabbOverlap(cat.x - 10, cat.y - 10, 20, 20, en.x - en.w / 2, en.y - en.h, en.w, en.h)) {
            cat.hitCooldowns.set(en.id, 180);
            damageEnemy(en, cat.damage, '#f472b6', cat.vx >= 0 ? 1 : -1, false);
          }
        }
      }
      sim.meowCats = sim.meowCats.filter((c) => c.life > 0);

      for (const star of sim.fallingStars) {
        const prevSX = star.x;
        const prevSY = star.y;
        star.trail.push({ x: star.x, y: star.y });
        if (star.trail.length > 10) star.trail.shift();
        star.x += star.vx * step;
        star.y += star.vy * step;
        star.spin += 0.28 * step;
        star.life -= dt;

        let explode = star.y >= room.height - 20;
        for (const en of sim.enemies) {
          if (en.hp <= 0) continue;
          if (
            segmentIntersectsAABB(
              prevSX,
              prevSY,
              star.x,
              star.y,
              en.x - en.w / 2 - 14,
              en.y - en.h - 14,
              en.w + 28,
              en.h + 28
            )
          ) {
            explode = true;
            break;
          }
        }
        if (!explode && star.y >= star.targetY - 10) {
          for (const plat of room.platforms) {
            if (plat.oneWay) continue;
            if (aabbOverlap(star.x - 8, star.y - 8, 16, 16, plat.x, plat.y, plat.w, plat.h)) {
              explode = true;
              break;
            }
          }
        }
        if (explode) {
          explodeAt(
            star.x,
            star.y,
            star.explosionRadius ?? 52,
            star.damage,
            star.colorOuter || '#facc15',
            Boolean(star.burn)
          );
          star.life = 0;
        }
      }
      sim.fallingStars = sim.fallingStars.filter((s) => s.life > 0);

      for (const bh of sim.blackHoles) {
        // Gentle air drag + wall bounce so the singularity stays in the combat arena shredding enemies!
        bh.vx *= Math.pow(0.968, step);
        bh.vy *= Math.pow(0.968, step);
        const nx = bh.x + bh.vx * step;
        const ny = bh.y + bh.vy * step;
        let blocked = nx < 28 || nx > room.width - 28 || ny < 28 || ny > room.height - 44;
        if (!blocked) {
          for (const plat of room.platforms) {
            if (plat.oneWay) continue;
            if (aabbOverlap(nx - 14, ny - 14, 28, 28, plat.x, plat.y, plat.w, plat.h)) {
              blocked = true;
              break;
            }
          }
        }
        if (blocked) {
          bh.vx *= -0.35;
          bh.vy *= -0.35;
        } else {
          bh.x = nx;
          bh.y = ny;
        }
        bh.spin += 0.14 * step;
        bh.life -= dt;
        bh.tickCdMs -= dt;
        for (const en of sim.enemies) {
          if (en.hp <= 0) continue;
          const dx = bh.x - en.x;
          const dy = bh.y - (en.y - en.h / 2);
          const dist = Math.hypot(dx, dy);
          if (dist < 155 && dist > 6) {
            const pull = en.kind === 'boss' ? 0.45 : 1.85;
            en.x = Math.max(28, Math.min(room.width - 28, en.x + (dx / dist) * pull * step));
            if (!en.grounded && en.kind !== 'boss') {
              en.y = Math.max(48, Math.min(room.height - 48, en.y + (dy / dist) * pull * step));
            }
          }
          if (dist < bh.radius + 20 && bh.tickCdMs <= 0) {
            damageEnemy(en, bh.damage, bh.colorOuter || '#c084fc', dx >= 0 ? 1 : -1, false, {
              lightHit: true,
              knockScale: 0.08,
              soulOrbs: 1,
            });
          }
        }
        if (bh.tickCdMs <= 0) {
          damageDestructiblesInCircle(bh.x, bh.y, bh.radius + 22);
          bh.tickCdMs = 200;
        }
      }
      sim.blackHoles = sim.blackHoles.filter((b) => b.life > 0);

      for (const sw of sim.zenithSwords) {
        for (const [eid, cd] of sw.hitCooldowns.entries()) {
          if (cd - dt <= 0) sw.hitCooldowns.delete(eid);
          else sw.hitCooldowns.set(eid, cd - dt);
        }
        sw.elapsed += dt;
        const u = Math.min(1, sw.elapsed / sw.duration);
        const theta = u * Math.PI * 2;
        const fx = (1 - Math.cos(theta)) * 0.5 * sw.rx;
        const fy = Math.sin(theta) * sw.ry * sw.dirSign;
        const orbitAng = sw.aimAngle + sw.tilt;
        const nx = sim.px + (fx * Math.cos(orbitAng) - fy * Math.sin(orbitAng));
        const ny = sim.py - 18 + (fx * Math.sin(orbitAng) + fy * Math.cos(orbitAng));
        const dx = nx - sw.x;
        const dy = ny - sw.y;
        if (Math.hypot(dx, dy) > 0.5) sw.angle = Math.atan2(dy, dx);
        sw.x = nx;
        sw.y = ny;
        sw.trail.push({ x: sw.x, y: sw.y });
        if (sw.trail.length > 10) sw.trail.shift();

        for (const en of sim.enemies) {
          if (en.hp <= 0 || sw.hitCooldowns.has(en.id)) continue;
          if (aabbOverlap(sw.x - 16, sw.y - 16, 32, 32, en.x - en.w / 2, en.y - en.h, en.w, en.h)) {
            sw.hitCooldowns.set(en.id, 130);
            damageEnemy(en, sw.damage, sw.colorBlade, sw.facing, false, {
              lightHit: true,
              knockScale: 0.4,
              soulOrbs: 1,
            });
          }
        }
        damageDestructiblesInCircle(sw.x, sw.y, 22);
        clearEnemyProjectiles(
          (pr) => Math.hypot(pr.x - sw.x, pr.y - sw.y) <= 22 + (pr.radius ?? 6),
          sw.colorBlade,
          false
        );
      }
      sim.zenithSwords = sim.zenithSwords.filter((s) => s.elapsed < s.duration);

      for (const laser of sim.prismLasers) laser.life -= dt;
      sim.prismLasers = sim.prismLasers.filter((l) => l.life > 0);
      for (const cl of sim.chainLightnings) cl.life -= dt;
      sim.chainLightnings = sim.chainLightnings.filter((c) => c.life > 0);
      for (const wt of sim.whipTags) wt.life -= dt;
      sim.whipTags = sim.whipTags.filter((w) => w.life > 0);
      for (const wl of sim.whipLashes) wl.life -= dt;
      sim.whipLashes = sim.whipLashes.filter((w) => w.life > 0);

      // ---- 7. HAZARDS & ENEMY / STAGE BOSS AI ----
      const triggerPerfectDodge = (x: number, y: number): boolean => {
        if (sim.perfectDodgeCooldownMs > 0) return false;
        sim.perfectDodgeSlowMoMs = 180;
        sim.perfectDodgeCooldownMs = 1100;
        sim.perfectDodgeCounterMs = 1800;
        sim.didDodgeThisDash = true;
        const dodgeSoulCap = isParkourModeRef.current || trainingModeRef.current ? 100 : getBindingRules().maxSoulCap;
        sim.soul = Math.min(dodgeSoulCap, sim.soul + 10);
        while (sim.perfectDodgeRings.length >= 6) sim.perfectDodgeRings.shift();
        sim.perfectDodgeRings.push(
          {
            x: sim.px,
            y: sim.py - 18,
            r: 8,
            maxR: 68,
            life: 320,
            maxLife: 320,
          },
          {
            x: sim.px,
            y: sim.py - 18,
            r: 4,
            maxR: 42,
            life: 240,
            maxLife: 240,
          }
        );
        soundEngine.playPerfectDodge();
        triggerHitstop(42);
        triggerPlayerSquash(1.24, 0.82, 165);
        if (screenShakeEnabledRef.current) {
          addShake(sim.cam, 3.8, 135, sim.facing, -0.14);
        }
        if (!reduceFlashRef.current && sim.localFlashes.length < 6) {
          sim.localFlashes.push({
            x: sim.px,
            y: sim.py - 18,
            radius: 44,
            color: '#7dd3fc',
            life: 140,
            maxLife: 140,
          });
        }
        spawnParticles(x, y, '#7dd3fc', 12, 3.5, 0, 'spark', '#fde047');
        spawnText(sim.px, sim.py - 52, '✦ 极限闪避!', '#7dd3fc', true);
        return true;
      };

      const triggerDashDodgeReward = (x: number, y: number, label = '闪避!') => {
        if (sim.didDodgeThisDash) return;
        sim.didDodgeThisDash = true;
        const dodgeSoulCap = isParkourModeRef.current || trainingModeRef.current ? 100 : getBindingRules().maxSoulCap;
        sim.soul = Math.min(dodgeSoulCap, sim.soul + 8);
        soundEngine.playClick();
        triggerHitstop(24);
        triggerPlayerSquash(1.16, 0.88, 120);
        if (screenShakeEnabledRef.current) {
          addShake(sim.cam, 2.0, 80, sim.facing, 0);
        }
        pixelFxRef.current.spawn('shield_block', x, y, {
          scale: 0.56,
          flip: sim.facing < 0,
          palette: 'ice',
          speed: 1.3,
        });
        spawnRing(x, y, 28, '#38bdf8', 210);
        spawnParticles(x, y, '#bae6fd', 8, 2.8, 0);
        if (label && label.length <= 6) spawnText(sim.px, sim.py - 50, label, '#7dd3fc');
      };

      let arenaResetDuringTick = false;

      const hurtPlayer = (
        sourceX: number,
        isParkourHazard = false,
        causeKind?: BossLethalCauseKind,
        sourceLabel?: string
      ) => {
        if (
          sim.deathSequence ||
          sim.bossKillSlowMoMs > 0 ||
          sim.trophyLifted ||
          bossRushClearedRef.current ||
          bossPostDraftRef.current !== null ||
          endlessIntermissionRef.current !== null ||
          endlessGameOverRef.current !== null ||
          relicDraftRef.current !== null ||
          popupRef.current !== null
        ) {
          return;
        }
        if (sim.dashInvulnMs > 0) {
          if (
            !isParkourHazard &&
            sim.perfectDodgeCooldownMs <= 0
          ) {
            triggerPerfectDodge(sim.px, sim.py - 18);
          } else {
            triggerDashDodgeReward(sim.px, sim.py - 18, isParkourHazard ? '闪避陷阱!' : '闪避!');
          }
          return;
        }
        if (sim.invulnMs > 0 || (isParkourHazard && sim.pogoGraceMs > 0)) return;
        const bRules = getBindingRules();
        const hurtRelic = getRelicBonuses(bRules.noRelics ? [] : ownedRelicsRef.current);
        if (sim.shieldCharges > 0 && !bRules.isRadiant) {
          sim.shieldCharges -= 1;
          sim.invulnMs = Math.round(950 * hurtRelic.invulnMult);
          addShake(sim.cam, 4.2, 160, sim.px < sourceX ? -1 : 1, -0.25);
          triggerPlayerSquash(1.18, 0.84, 150);
          triggerHitstop(36);
          soundEngine.playSecretUnlock();
          spawnRing(sim.px, sim.py - 18, 42, '#38bdf8', 260);
          spawnParticles(sim.px, sim.py - 18, '#7dd3fc', 16, 3.2, 0.04, 'spark', '#e0f2fe');
          spawnText(sim.px, sim.py - 46, `护盾抵挡! (剩${sim.shieldCharges})`, '#38bdf8', true);
          return;
        }
        sim.hp -= 1;
        const wasDiveSlam = sim.diveSlamActive;
        sim.diveSlamActive = false;
        sim.invulnMs = Math.round(950 * hurtRelic.invulnMult);
        // Taking damage smoothly halves combo instead of harshly zeroing it!
        if (sim.comboCount > 0) {
          sim.comboCount = Math.floor(sim.comboCount / 2);
          if (sim.comboCount <= 0) {
            sim.comboTimerMs = 0;
          } else {
            sim.comboTimerMs = Math.min(COMBO_TIMER_MAX_MS, Math.max(sim.comboTimerMs, 1800));
          }
        }
        addShake(sim.cam, 6.2, 230, sim.px < sourceX ? -1 : 1, -0.4);
        triggerPlayerSquash(1.28, 0.74, 190);
        triggerHitstop(48);
        soundEngine.playHurt();
        spawnRing(sim.px, sim.py - 18, 34, '#f43f5e', 260);
        spawnParticles(sim.px, sim.py - 18, '#f43f5e', 16, 3.2);

        if (
          sim.hp <= 0 &&
          hurtRelic.hasPhoenix &&
          !phoenixUsedRef.current &&
          !bRules.noHeal &&
          !bRules.isRadiant &&
          !isParkourModeRef.current
        ) {
          phoenixUsedRef.current = true;
          sim.hp = Math.min(sim.maxHp, 2);
          sim.invulnMs = 1800;
          const phoenixRadius = 185;
          clearEnemyProjectiles(
            (pr) => Math.hypot(pr.x - sim.px, pr.y - (sim.py - 18)) <= phoenixRadius,
            '#f97316',
            false
          );
          for (const en of sim.enemies) {
            if (en.hp <= 0) continue;
            const dx = en.x - sim.px;
            const dy = (en.y - en.h * 0.5) - (sim.py - 18);
            if (Math.hypot(dx, dy) <= phoenixRadius) {
              const pushDir: -1 | 1 = dx >= 0 ? 1 : -1;
              const pushMult = en.kind === 'boss' ? 0.45 : 1.0;
              en.vx = pushDir * (7.2 * pushMult);
              if (en.kind !== 'boss') {
                en.vy = Math.min(en.vy, -4.2);
              }
              en.hurtFlash = Math.max(en.hurtFlash, 160);
              spawnParticles(en.x, en.y - en.h * 0.5, '#fb923c', 6, 3.0, 0.03, 'spark', '#fef08a');
            }
          }
          addShake(sim.cam, 7.5, 260);
          spawnPixelfx('weaponExplosion', sim.px, sim.py - 18, 0, '#f97316', '#fef08a', 1.5, 380);
          pixelFxRef.current.spawn('small_explosion', sim.px, sim.py - 18, {
            scale: 0.62,
            palette: 'fire',
            speed: 1.85,
            maxDuration: 0.55,
          });
          spawnRing(sim.px, sim.py - 18, phoenixRadius, '#f97316', 360);
          spawnText(sim.px, sim.py - 48, '凤凰余烬 · 浴火重生!', '#fde047', true);
          return;
        }

        if (sim.hp <= 0) {
          const deathCause = causeKind ? describeBossHazardCause(causeKind) : null;
          sim.hp = sim.maxHp;
          if (hallOfGodsRef.current.active) {
            // Instant zero-friction Hollow-Knight radiant practice retry with lethal cause + counterplay tip!
            const duel = hallOfGodsRef.current;
            startHallOfGodsDuel(classRef.current, duel.biomeId, activeBindingsRef.current, duel.setup);
            sim.invulnMs = Math.max(sim.invulnMs, 600);
            arenaResetDuringTick = true;
            if (deathCause) {
              showLootBanner(`致命一击：${deathCause.title}`, `破招提示：${deathCause.tip}`);
            }
          } else if (bossRushRef.current.active) {
            sim.soul = Math.min(getBindingRules().maxSoulCap, 100);
            loadBossRushRound(bossRushRef.current.round);
            sim.invulnMs = Math.max(sim.invulnMs, 600);
            arenaResetDuringTick = true;
            spawnRing(sim.px, sim.py - 16, 48, '#f59e0b', 320);
            spawnText(sim.px, sim.py - 46, '车轮战重聚 · 满血再战当前首领!', '#fde047', true);
            if (deathCause) {
              showLootBanner(`致命一击：${deathCause.title}`, `破招提示：${deathCause.tip}`);
            }
          } else if (endlessTowerRef.current.active) {
            sim.hp = 0;
            clearAllInputsRef.current();
            const reachedFloor = endlessTowerRef.current.floor;
            const clearedFloor = Math.max(0, reachedFloor - 1);
            const bestFloor = Math.max(endlessTowerRef.current.bestFloor, loadEndlessBestFloor());
            const summary = {
              reachedFloor,
              clearedFloor,
              bestFloor,
              totalHoneyEarned: endlessTotalHoneyRef.current,
            };
            endlessGameOverRef.current = summary;
            setEndlessGameOver(summary);
            arenaResetDuringTick = true;
          } else if (isParkourModeRef.current) {
            // In Path of Pain, respawn cleanly at current room's checkpoint with full HP (never breaks saved run!)
            sim.px = sim.parkourSafeX;
            sim.py = sim.parkourSafeY;
            sim.vx = 0;
            sim.vy = -1.5;
            sim.diveSlamActive = false;
            sim.grapplingHook = null;
            sim.dashMs = 0;
            sim.chargeActive = false;
            sim.chargeMs = 0;
            sim.chargeMaxedNotified = false;
            sim.perfectDodgeSlowMoMs = 0;
            sim.perfectDodgeCooldownMs = 0;
            sim.perfectDodgeCounterMs = 0;
            sim.perfectDodgeRings = [];
            sim.bossKillSlowMoMs = 0;
            sim.bossShockwaves = [];
            spawnRing(sim.px, sim.py - 16, 44, '#f59e0b', 300);
            spawnText(sim.px, sim.py - 44, '绒锋试炼重聚 · 满血再战!', '#fde047');
          } else {
            // Readable ~760ms normal-mode death beat (freeze + crimson vignette + lethal source banner) before bench reunion!
            const lethalSourceLabel = sourceLabel
              ? stripUiEmojis(sourceLabel)
              : deathCause
                ? deathCause.title
                : isParkourHazard
                  ? '地牢机关'
                  : '深渊强敌';
            sim.hp = 0;
            sim.vx = 0;
            sim.vy = 0;
            sim.invulnMs = 1200;
            clearAllInputsRef.current();
            sim.deathSequence = {
              elapsedMs: 0,
              durationMs: 760,
              sourceLabel: lethalSourceLabel,
            };
            setHud((prev) => ({ ...prev, hp: 0 }));
            arenaResetDuringTick = true;
          }
        } else if (isParkourHazard && (room.kind === 'parkour' || sim.activeCheckpointId)) {
          sim.px = sim.parkourSafeX;
          sim.py = sim.parkourSafeY;
          sim.vx = 0;
          sim.vy = -1.5;
          sim.diveSlamActive = false;
          sim.grapplingHook = null;
          sim.dashMs = 0;
          sim.chargeActive = false;
          sim.chargeMs = 0;
          sim.chargeMaxedNotified = false;
          spawnRing(sim.px, sim.py - 16, 32, '#38bdf8', 260);
          spawnText(sim.px, sim.py - 42, '返回最近跑酷点', '#7dd3fc');
        } else {
          const poiseActive =
            curQuirk.kind === 'heavyPoise' && (sim.swingAnimMs > 35 || wasDiveSlam);
          if (poiseActive) {
            sim.vy = -1.9;
            sim.vx = sim.px < sourceX ? -1.6 : 1.6;
            spawnRing(sim.px, sim.py - 18, 44, '#facc15', 240);
            spawnText(sim.px, sim.py - 50, '霸体', '#fde047');
          } else {
            sim.vy = -4.8;
            sim.vx = sim.px < sourceX ? -4.2 : 4.2;
          }
        }
      };

      for (const sp of room.spikes) {
        // Forgiving core hurtbox (inset cleanly inside visual silhouette so close calls feel fair!)
        const spHitY = sp.dir === 'down' ? sp.y : sp.y + 5;
        const spHitH = sp.dir === 'down' ? Math.max(4, sp.h - 5) : sp.h - 3;
        if (aabbOverlap(sim.px - 5, sim.py - 23, 10, 21, sp.x + 3, spHitY, sp.w - 6, spHitH)) {
          hurtPlayer(sp.x + sp.w / 2, true, undefined, '尖刺陷阱');
          if (arenaResetDuringTick) {
            renderFrame(now);
            scheduleNextFrame();
            return;
          }
        }
      }
      for (const saw of room.sawblades) {
        const spos = getSawbladePosition(saw, now);
        if (Math.hypot(sim.px - spos.x, sim.py - 16 - spos.y) < saw.radius + 4) {
          hurtPlayer(spos.x, true, undefined, '旋转锯轮');
          if (arenaResetDuringTick) {
            renderFrame(now);
            scheduleNextFrame();
            return;
          }
        }
      }
      if (room.traps) {
        for (const trap of room.traps) {
          if (trap.kind === 'pendulum') {
            const bpos = getPendulumBallPos(trap, now);
            if (Math.hypot(sim.px - bpos.x, sim.py - 16 - bpos.y) < trap.ballRadius + 3) {
              hurtPlayer(bpos.x, true, undefined, '重锤摆斧');
            }
          } else if (trap.kind === 'flameVent') {
            const vhb = getFlameVentHitbox(trap, now);
            if (vhb && aabbOverlap(sim.px - 6, sim.py - 26, 12, 25, vhb.x, vhb.y, vhb.w, vhb.h)) {
              hurtPlayer(trap.x + trap.width / 2, true, undefined, '喷火机关');
            }
          } else if (trap.kind === 'laserGate') {
            const lst = getLaserGateState(trap, now);
            if (lst.active) {
              if (pointToSegmentDist(sim.px, sim.py - 15, trap.x1, trap.y1, trap.x2, trap.y2) < 11) {
                hurtPlayer((trap.x1 + trap.x2) * 0.5, true, undefined, '激光闸门');
              }
            }
          } else if (trap.kind === 'crusher') {
            const cr = getCrusherRect(trap, now);
            if (aabbOverlap(sim.px - 6, sim.py - 26, 12, 25, cr.x + 2, cr.y + 4, cr.w - 4, cr.h + 2)) {
              hurtPlayer(cr.x + cr.w / 2, true, undefined, '落石压机');
            }
          }
          if (arenaResetDuringTick) {
            renderFrame(now);
            scheduleNextFrame();
            return;
          }
        }
      }

      const prevAliveCount = sim.enemies.length;
      let lastKilledX = sim.px;
      for (const en of sim.enemies) {
        if (en.hurtFlash > 0) en.hurtFlash -= dt;
        if (en.whipTagMs && en.whipTagMs > 0) {
          en.whipTagMs -= dt;
          if (en.whipTagMs <= 0) {
            en.whipTagMs = 0;
            en.whipTagBonus = 0;
            en.firecrackerReady = false;
            en.darkHarvestReady = false;
            en.prismCrit = false;
          }
        }
        if (en.vulnMs && en.vulnMs > 0) en.vulnMs = Math.max(0, en.vulnMs - dt);
        if (en.frostRelicSlowMs && en.frostRelicSlowMs > 0) {
          en.frostRelicSlowMs = Math.max(0, en.frostRelicSlowMs - dt);
        }
        if (en.slowMs && en.slowMs > 0) {
          const prevFrostBucket = Math.floor(en.slowMs / 650);
          en.slowMs = Math.max(0, en.slowMs - dt);
          const nextFrostBucket = Math.floor(en.slowMs / 650);
          if (nextFrostBucket < prevFrostBucket && en.hp > 0) {
            damageEnemy(en, 0.75, '#38bdf8', en.x >= sim.px ? 1 : -1, false, {
              lightHit: true,
              quietHit: true,
              knockScale: 0,
              soulOrbs: 0,
              skipWeaponTalent: true,
              skipThunderChain: true,
              isDoT: true,
              isDirectPlayerHit: false,
            });
            pixelFxRef.current.spawn('ice_shatter', en.x, en.y - en.h * 0.45, {
              scale: Math.max(0.45, Math.min(0.9, en.h / 42)),
              palette: 'ice',
              speed: 1.55,
              maxDuration: 0.42,
              sfx: false,
            });
          }
        }
        if (en.poisonMs && en.poisonMs > 0) {
          const prevPoisonBucket = Math.floor(en.poisonMs / 500);
          en.poisonMs = Math.max(0, en.poisonMs - dt);
          const nextPoisonBucket = Math.floor(en.poisonMs / 500);
          if (nextPoisonBucket < prevPoisonBucket && en.hp > 0) {
            damageEnemy(en, 0.85, '#4ade80', en.x >= sim.px ? 1 : -1, false, {
              lightHit: true,
              quietHit: true,
              knockScale: 0,
              soulOrbs: 0,
              skipWeaponTalent: true,
              skipThunderChain: true,
              isDoT: true,
              isDirectPlayerHit: false,
            });
            pixelFxRef.current.spawn('acid_splash', en.x, en.y - en.h * 0.4, {
              scale: Math.max(0.45, Math.min(0.88, en.h / 42)),
              palette: 'poison',
              speed: 1.5,
              maxDuration: 0.44,
              sfx: false,
            });
          }
        }
        if (en.burnMs > 0) {
          const prevBurnBucket = Math.floor(en.burnMs / 460);
          en.burnMs -= dt;
          const nextBurnBucket = Math.floor(Math.max(0, en.burnMs) / 460);
          if (nextBurnBucket < prevBurnBucket && en.hp > 0) {
            damageEnemy(en, 0.7, '#fb923c', en.x >= sim.px ? 1 : -1, false, {
              lightHit: true,
              quietHit: true,
              knockScale: 0,
              soulOrbs: 0,
              skipWeaponTalent: true,
              skipThunderChain: true,
              isDoT: true,
              isDirectPlayerHit: false,
            });
            // Contour-hugging pixel flames + smoke + embers from patch-gg/pixelfx!
            pixelFxRef.current.spawn('status_burning', en.x, en.y, {
              scale: Math.max(0.65, Math.min(1.25, en.h / 34)),
              palette: 'fire',
              speed: 1.2,
              maxDuration: 0.52,
              sfx: false,
            });
          }
          if (sim.particles.length < 240 && Math.random() < 1 - Math.pow(1 - 0.28, step)) {
            sim.particles.push({
              x: en.x + (Math.random() - 0.5) * en.w,
              y: en.y - Math.random() * en.h,
              vx: 0,
              vy: -1.1,
              size: 2,
              color: '#f97316',
              life: 240,
              maxLife: 240,
              gravity: -0.02,
            });
          }
        }

        if (en.hp <= 0) {
          lastKilledX = en.x;
          continue;
        }

        const endlessSpeedMult =
          endlessTowerRef.current.active && endlessTowerRef.current.affixId === 'frenzy' ? 1.18 : 1;
        updateEnemyAI({
          en,
          room,
          px: sim.px,
          py: sim.py,
          dt,
          step: step * endlessSpeedMult,
          now,
          floorDepth: endlessTowerRef.current.active
            ? Math.min(15, endlessTowerRef.current.floor)
            : map.floorDepth,
          activeRoomProjCount: sim.enemyProjectiles.length,
          cutscenePlaying,
          bossHazards: sim.bossHazards,
          activeNonBossCount: sim.enemies.filter((e) => e.hp > 0 && e.kind !== 'boss').length,
          summonEscort: (escortKind, sx, sy) => {
            const escMeta = getEnemySpawnMetadata(escortKind, map.stage, false);
            const clampX = Math.max(56, Math.min(room.width - 56, sx));
            const spawnY = escMeta.grounded ? room.height - 48 : Math.max(96, Math.min(sy, room.height - 96));
            let escHp = Math.max(6, Math.round(escMeta.hp * 0.58));
            const isEndlessArmored =
              endlessTowerRef.current.active && endlessTowerRef.current.affixId === 'armored';
            if (endlessTowerRef.current.active) {
              const endlessFloor = Math.max(1, endlessTowerRef.current.floor);
              const floorHpScale = 1 + (endlessFloor - 1) * 0.22;
              const affixHpScale = isEndlessArmored ? 1.25 : 1;
              // getEnemySpawnMetadata evaluates computeEnemyHp at floorDepth = stage === 1 ? 2 : stage === 2 ? 7 : 12 (sub = 0.25)
              const metaStageSubNorm =
                map.stage === 1
                  ? 1.0 + 0.25 * 0.45
                  : map.stage === 2
                  ? 2.1 + 0.25 * 0.9
                  : 3.9 + 0.25 * 1.5;
              const baseNormalizedHp = escMeta.hp / metaStageSubNorm;
              escHp = Math.max(6, Math.round(baseNormalizedHp * floorHpScale * affixHpScale * 0.58));
            }
            const escEnemy: ActiveEnemy = {
              id: `boss_esc_${nextEntityUid++}`,
              kind: escMeta.kind,
              displayName: escMeta.displayName,
              variant: nextEntityUid % 3,
              x: clampX,
              y: spawnY,
              vx: 0,
              vy: 0,
              w: escMeta.w,
              h: escMeta.h,
              hp: escHp,
              maxHp: escHp,
              isElite: isEndlessArmored ? true : undefined,
              patrolMin: Math.max(48, clampX - 180),
              patrolMax: Math.min(room.width - 48, clampX + 180),
              homeFloorY: spawnY,
              facing: sim.px < clampX ? -1 : 1,
              hurtFlash: 0,
              burnMs: 0,
              aiTimer: 520,
              aiState: 'patrol',
              grounded: escMeta.grounded,
            };
            if (escMeta.grounded) {
              resolveEnemyOutOfSolidBricks(escEnemy, room);
              escEnemy.homeFloorY = escEnemy.y;
              escEnemy.patrolMin = Math.max(48, escEnemy.x - 180);
              escEnemy.patrolMax = Math.min(room.width - 48, escEnemy.x + 180);
              const halfW = escEnemy.w * 0.5 + 4;
              for (const plat of room.platforms) {
                if (plat.oneWay || plat.bounce) continue;
                if (escEnemy.y - 2 <= plat.y || escEnemy.y - escEnemy.h + 2 >= plat.y + plat.h) continue;
                if (plat.x + plat.w <= escEnemy.x) {
                  escEnemy.patrolMin = Math.max(escEnemy.patrolMin, plat.x + plat.w + halfW);
                } else if (plat.x >= escEnemy.x) {
                  escEnemy.patrolMax = Math.min(escEnemy.patrolMax, plat.x - halfW);
                }
              }
              if (escEnemy.patrolMin > escEnemy.patrolMax) {
                escEnemy.patrolMin = escEnemy.x;
                escEnemy.patrolMax = escEnemy.x;
              }
            }
            sim.enemies.push(escEnemy);
          },
          spawnProjectile: (p) => pushEnemyProjectile(sim, p),
          spawnRing: (x, y, r, color, life) => {
            spawnRing(x, y, r, color, life ?? 260);
            if (en.kind === 'boss' && r >= 48) {
              const nowBossFx = performance.now();
              if (nowBossFx - lastBossFxAtRef.current >= 140) {
                lastBossFxAtRef.current = nowBossFx;
                const bossPal = resolvePixelFxPaletteFromColor(color) ?? 'shadow';
                const bossFxId: PixelFxId =
                  bossPal === 'fire'
                    ? 'small_explosion'
                    : bossPal === 'ice' || bossPal === 'arcane'
                    ? 'mana_burst'
                    : bossPal === 'electric'
                    ? 'thunderclap'
                    : r >= 80
                    ? 'dark_explosion'
                    : 'plasma_explosion';
                pixelFxRef.current.spawn(bossFxId, x, y, {
                  scale: r >= 80 ? 0.6 : 0.48,
                  palette: bossPal,
                  speed: bossFxId === 'small_explosion' ? 1.9 : 1.75,
                  maxDuration: bossFxId === 'small_explosion' ? 0.5 : 0.58,
                });
              }
            }
          },
          spawnAfterimage: (x, y, color) =>
            pushAfterimage(sim, { x, y, color, life: 150, maxLife: 150 }),
          addCameraShake: (power, ms) => addShake(sim.cam, power, ms),
          playDash: () => soundEngine.playDash(),
          playSlash: () => soundEngine.playSlash(),
          playHit: () => soundEngine.playHit(),
        });

        if (
          sim.pogoGraceMs <= 0 &&
          aabbOverlap(sim.px - 8, sim.py - 30, 16, 30, en.x - en.w / 2, en.y - en.h, en.w, en.h)
        ) {
          if (curQuirk.kind === 'skateboardBoost' && sim.skateTurboActive && sim.skateRamCdMs <= 0) {
            sim.skateRamCdMs = 480;
            sim.dashInvulnMs = Math.max(sim.dashInvulnMs, 220);
            damageEnemy(en, Math.max(2.5, Math.round(effDmg * 0.85 * 10) / 10), curWeapon.colorOuter, sim.vx >= 0 ? 1 : -1, false, {
              knockScale: 1.5,
            });
            spawnRing(en.x, en.y - en.h * 0.5, 30, curWeapon.colorCore, 210);
            // Visual skate bounce sparks only!
          } else if (!en.isTrainingDummy) {
            hurtPlayer(
              en.x,
              false,
              en.kind === 'boss' ? 'boss_body' : undefined,
              en.biomeBoss?.name ?? en.displayName
            );
            if (arenaResetDuringTick) {
              renderFrame(now);
              scheduleNextFrame();
              return;
            }
          }
        } else if (
          !en.isTrainingDummy &&
          sim.dashInvulnMs > 0 &&
          sim.perfectDodgeCooldownMs <= 0 &&
          (en.kind === 'boss' || en.aiState !== 'patrol') &&
          aabbOverlap(
            sim.px - 14,
            sim.py - 34,
            28,
            36,
            en.x - en.w / 2 - 4,
            en.y - en.h - 4,
            en.w + 8,
            en.h + 8
          )
        ) {
          // Tight graze envelope while actively dashing past an attacking enemy/boss!
          triggerPerfectDodge(sim.px, sim.py - 18);
        }
      }

      // Calamity Boss Arena Hazards (Laser Grids, Sweeping Gigabeams, Black Holes, Floor Zones, Giant Gears, Phantoms)
      if (sim.bossHazards.length > 0) {
        const activeBoss = sim.enemies.find((e) => e.kind === 'boss' && e.hp > 0);
        const hzHit = updateAndCheckBossHazards(
          sim.bossHazards,
          activeBoss,
          dt,
          sim.px,
          sim.py,
          sim.dashInvulnMs,
          room.width,
          sim.pogoGraceMs
        );
        // Apply Gravity Black Hole suction pull via velocity (capped strictly below player walk accel 0.88 & gravity 0.36 so player can always out-walk/fall out!)
        if ((hzHit.pullX !== 0 || hzHit.pullY !== 0) && sim.dashMs <= 0) {
          const clampedPullX = Math.max(-0.52 * step, Math.min(0.52 * step, hzHit.pullX));
          sim.vx += clampedPullX;
          if (!sim.grounded) {
            const clampedPullY = Math.max(-0.20 * step, Math.min(0.20 * step, hzHit.pullY));
            sim.vy += clampedPullY;
          }
        }
        if (hzHit.hit) {
          hurtPlayer(hzHit.sourceX, false, hzHit.hitKind);
          if (arenaResetDuringTick) {
            renderFrame(now);
            scheduleNextFrame();
            return;
          }
        }
      }
      // Relic: Dash Bomb fuse countdown & 78px golden star-bomb detonation!
      if (sim.dashBombs.length > 0) {
        for (const bomb of sim.dashBombs) {
          bomb.fuseMs -= dt;
          if (bomb.fuseMs <= 0) {
            weaponSfx.playExplosion(false);
            addShake(sim.cam, 4.2, 130);
            spawnRing(bomb.x, bomb.y, bomb.radius, '#facc15', 260);
            spawnRing(bomb.x, bomb.y, Math.round(bomb.radius * 0.6), '#fef08a', 200);
            spawnParticles(bomb.x, bomb.y, '#facc15', 16, 4.4, 0.06, 'star', '#fef08a');
            spawnParticles(bomb.x, bomb.y, '#fb923c', 10, 3.6, 0.08, 'spark', '#ffffff');
            spawnPixelfx('weaponExplosion', bomb.x, bomb.y, 0, '#facc15', '#fef08a', 1.08, 280);
            pixelFxRef.current.spawn('small_explosion', bomb.x, bomb.y, {
              scale: 0.48,
              palette: 'gold',
              speed: 1.85,
              maxDuration: 0.5,
              sfx: false,
            });
            for (const en of sim.enemies) {
              if (en.hp <= 0) continue;
              const d = Math.hypot(en.x - bomb.x, en.y - en.h * 0.5 - bomb.y);
              if (d <= bomb.radius + Math.max(en.w, en.h) * 0.3) {
                damageEnemy(en, bomb.damage, '#facc15', en.x >= bomb.x ? 1 : -1, false, {
                  knockScale: 1.2,
                  soulOrbs: 1,
                  skipWeaponTalent: true,
                  isDirectPlayerHit: false,
                });
              }
            }
            damageDestructiblesInCircle(bomb.x, bomb.y, bomb.radius);
          }
        }
        sim.dashBombs = sim.dashBombs.filter((b) => b.fuseMs > 0);
      }

      sim.enemies = sim.enemies.filter((e) => e.hp > 0);

      // Update Active Boomerang Shields (pierce enemies, slice bullets, return & recharge!)
      for (const sh of sim.boomerangShields) {
        sh.life -= dt;
        const elapsed = sh.maxLife - sh.life;
        if (!sh.returning && elapsed >= 420) sh.returning = true;
        if (sh.returning) {
          const rdx = sim.px - sh.x;
          const rdy = sim.py - 18 - sh.y;
          const rd = Math.hypot(rdx, rdy) || 1;
          sh.vx += (rdx / rd) * 1.45 * step;
          sh.vy += (rdy / rd) * 1.45 * step;
          const sp = Math.hypot(sh.vx, sh.vy) || 1;
          if (sp > 11.5) {
            sh.vx = (sh.vx / sp) * 11.5;
            sh.vy = (sh.vy / sp) * 11.5;
          }
          if (rd < 24) {
            sh.life = 0;
            const shieldSoulCap = isParkourModeRef.current || trainingModeRef.current ? 100 : getBindingRules().maxSoulCap;
            sim.soul = Math.min(shieldSoulCap, sim.soul + 5);
            spawnRing(sim.px, sim.py - 18, 24, sh.colorOuter, 180);
            // Shield return soul ring only — no noisy text spam!
            continue;
          }
        } else {
          sh.vx *= Math.pow(0.97, step);
          sh.vy *= Math.pow(0.97, step);
        }
        sh.x += sh.vx * step;
        sh.y += sh.vy * step;
        for (const [eid, until] of sh.hitCooldowns.entries()) {
          if (now > until) sh.hitCooldowns.delete(eid);
        }
        for (const en of sim.enemies) {
          if (en.hp <= 0 || sh.hitCooldowns.has(en.id)) continue;
          if (Math.hypot(en.x - sh.x, en.y - en.h * 0.5 - sh.y) <= sh.radius + Math.max(en.w, en.h) * 0.45) {
            sh.hitCooldowns.set(en.id, now + 220);
            damageEnemy(en, sh.damage, sh.colorOuter, sh.vx >= 0 ? 1 : -1, false);
          }
        }
        clearEnemyProjectiles(
          (pr) => Math.hypot(pr.x - sh.x, pr.y - sh.y) <= sh.radius + (pr.radius ?? 6) + 6,
          sh.colorOuter,
          false
        );
        damageDestructiblesInCircle(sh.x, sh.y, sh.radius + 4);
      }
      sim.boomerangShields = sim.boomerangShields.filter((s) => s.life > 0);

      // Update Active Grappling Hook (extend -> hook enemy or wall -> zip pull -> crit slam!)
      if (sim.grapplingHook && sim.grapplingHook.active) {
        const hk = sim.grapplingHook;
        hk.lifeMs -= dt;
        if (hk.state === 'extend') {
          const prevHx = hk.x;
          const prevHy = hk.y;
          hk.x += hk.vx * step;
          hk.y += hk.vy * step;
          let hookedEnemy: ActiveEnemy | null = null;
          for (const en of sim.enemies) {
            if (en.hp <= 0) continue;
            if (
              segmentIntersectsAABB(
                prevHx,
                prevHy,
                hk.x,
                hk.y,
                en.x - en.w * 0.5 - 10,
                en.y - en.h - 10,
                en.w + 20,
                en.h + 20
              )
            ) {
              hookedEnemy = en;
              break;
            }
          }
          if (hookedEnemy) {
            hk.state = 'pull';
            hk.targetEnemyId = hookedEnemy.id;
            hk.anchorX = hookedEnemy.x;
            hk.anchorY = hookedEnemy.y - hookedEnemy.h * 0.5;
            hk.lifeMs = 360;
            sim.grapplePullPrevX = sim.px;
            sim.grapplePullPrevY = sim.py;
            sim.grapplePullElapsedMs = 0;
            sim.grappleStallMs = 0;
            sim.dashInvulnMs = Math.max(sim.dashInvulnMs, 320);
            spawnRing(hk.anchorX, hk.anchorY, 26, hk.colorCore, 200);
          } else {
            let hitWallPlat: DungeonPlatform | null = null;
            for (const p of room.platforms) {
              if (p.oneWay) continue;
              if (segmentIntersectsAABB(prevHx, prevHy, hk.x, hk.y, p.x, p.y, p.w, p.h)) {
                hitWallPlat = p;
                break;
              }
            }
            if (hitWallPlat) {
              // Binary-refine exact surface contact along the swept segment so the hook never buries inside bricks
              let lo = 0;
              let hi = 1;
              for (let iter = 0; iter < 5; iter++) {
                const mid = (lo + hi) * 0.5;
                const mx = prevHx + (hk.x - prevHx) * mid;
                const my = prevHy + (hk.y - prevHy) * mid;
                if (
                  segmentIntersectsAABB(
                    prevHx,
                    prevHy,
                    mx,
                    my,
                    hitWallPlat.x,
                    hitWallPlat.y,
                    hitWallPlat.w,
                    hitWallPlat.h
                  )
                ) {
                  hi = mid;
                } else {
                  lo = mid;
                }
              }
              hk.x = prevHx + (hk.x - prevHx) * lo;
              hk.y = prevHy + (hk.y - prevHy) * lo;
              hk.state = 'pull';
              hk.anchorX = hk.x;
              hk.anchorY = hk.y;
              hk.lifeMs = 320;
              sim.grapplePullPrevX = sim.px;
              sim.grapplePullPrevY = sim.py;
              sim.grapplePullElapsedMs = 0;
              sim.grappleStallMs = 0;
              spawnRing(hk.anchorX, hk.anchorY, 20, '#e2e8f0', 160);
            } else if (Math.hypot(hk.x - sim.px, hk.y - (sim.py - 18)) > 310 || hk.lifeMs <= 0) {
              hk.state = 'retract';
              hk.lifeMs = 140;
            }
          }
        } else if (hk.state === 'pull') {
          const targetEn = hk.targetEnemyId
            ? sim.enemies.find((e) => e.id === hk.targetEnemyId && e.hp > 0)
            : null;
          if (targetEn) {
            hk.anchorX = targetEn.x;
            hk.anchorY = targetEn.y - targetEn.h * 0.5;
            // Maintain continuous pull i-frames so player never eats contact damage 40ms before impact!
            sim.dashInvulnMs = Math.max(sim.dashInvulnMs, 60);
          }
          hk.x = hk.anchorX;
          hk.y = hk.anchorY;
          const pdx = hk.anchorX - sim.px;
          const pdy = hk.anchorY - (sim.py - 18);
          const pd = Math.hypot(pdx, pdy) || 1;
          sim.vx = (pdx / pd) * 12.5;
          sim.vy = (pdy / pd) * 11.0;
          sim.grounded = false;
          sim.grapplePullElapsedMs += dt;
          const movedDist = Math.hypot(sim.px - sim.grapplePullPrevX, sim.py - sim.grapplePullPrevY);
          sim.grapplePullPrevX = sim.px;
          sim.grapplePullPrevY = sim.py;
          if (!targetEn && sim.grapplePullElapsedMs > 50) {
            if (movedDist < 1.5) sim.grappleStallMs += dt;
            else sim.grappleStallMs = 0;
          }
          if (sim.dashTrailCdMs <= 0) {
            sim.dashTrailCdMs = 24;
            pushAfterimage(sim, { x: sim.px, y: sim.py, color: hk.colorOuter, coreColor: hk.colorCore, facing: sim.facing, nowSnap: now, life: 155, maxLife: 155 });
          }
          const wallHookDone = !targetEn && (pd < 42 || sim.grappleStallMs >= 45);
          if (pd < 34 || wallHookDone || hk.lifeMs <= 0) {
            if (targetEn) {
              sim.dashInvulnMs = Math.max(sim.dashInvulnMs, 120);
              damageEnemy(targetEn, hk.damage, hk.colorOuter, pdx >= 0 ? 1 : -1, false, {
                forceCrit: true,
                knockScale: 1.35,
              });
              spawnRing(targetEn.x, targetEn.y - targetEn.h * 0.5, 38, hk.colorCore, 230);
              spawnText(targetEn.x, targetEn.y - targetEn.h - 20, '钩爪突袭!', '#7dd3fc');
              sim.vy = -4.2;
              sim.vx = (pdx >= 0 ? -1 : 1) * 2.5;
            } else {
              sim.vx *= 0.45;
              sim.vy = Math.min(sim.vy, -1.5);
            }
            sim.grapplingHook = null;
          }
        } else {
          const hookRetract = 1 - Math.pow(1 - 0.35, step);
          hk.x += (sim.px - hk.x) * hookRetract;
          hk.y += (sim.py - 18 - hk.y) * hookRetract;
          if (hk.lifeMs <= 0) sim.grapplingHook = null;
        }
      }

      // Update Camera Flash Cones
      if (sim.cameraFlashCones.length > 0) {
        for (const fl of sim.cameraFlashCones) fl.life -= dt;
        compactInPlace(sim.cameraFlashCones, (f) => f.life > 0);
      }

      // Sweep enemies defeated by Boomerang Shield or Grappling Hook on this same frame
      for (const en of sim.enemies) {
        if (en.hp <= 0) lastKilledX = en.x;
      }
      sim.enemies = sim.enemies.filter((e) => e.hp > 0);

      // Any room cleared of enemies stays permanently clear on this floor (Soul Knight style — never respawns mobs!)
      if (
        prevAliveCount > 0 &&
        sim.enemies.length === 0 &&
        !sim.clearedCombatRooms.has(room.id) &&
        !sim.deathSequence &&
        endlessGameOverRef.current === null &&
        sim.hp > 0
      ) {
        sim.clearedCombatRooms.add(room.id);
        // Smoothly crossfade from tense combat/boss BGM back to calm victory exploration BGM!
        syncRoomBgm(map, room, 0, 1.0);
        if (endlessTowerRef.current.active) {
          sim.enemyProjectiles = [];
          const curFloor = endlessTowerRef.current.floor;
          const curAffixId = endlessTowerRef.current.affixId;
          const curAffixName = endlessTowerRef.current.affixName;
          const bRules = getBindingRules();
          const baseHoney = 10 + Math.min(40, curFloor * 4);
          const rb = getRelicBonuses(bRules.noRelics ? [] : ownedRelicsRef.current);
          const bonusHoney = (curAffixId === 'golden' ? 12 : 0) + (rb.hasHoneyBonus ? 8 : 0);
          const totalHoney = Math.round((baseHoney + bonusHoney) * bRules.honeyMult);
          const prevBest = loadEndlessBestFloor();
          const bestSave = saveEndlessBestFloor(curFloor);
          const newBest = bestSave.best;
          const isNewRecord = bestSave.persisted && curFloor > prevBest;
          endlessTowerRef.current = { ...endlessTowerRef.current, bestFloor: newBest };
          setEndlessTowerInfo((prev) => ({ ...prev, bestFloor: newBest }));

          const credit =
            bestSave.persisted && totalHoney > 0
              ? tryAddTownHoneyCoins(totalHoney, { skipArcadeMultiplier: true })
              : { ok: false as const, appliedDelta: 0 };
          const appliedHoney = credit.ok ? credit.appliedDelta : 0;
          const appliedBonusHoney =
            credit.ok && appliedHoney > 0
              ? Math.min(appliedHoney, Math.round(bonusHoney * bRules.honeyMult))
              : 0;
          endlessTotalHoneyRef.current += appliedHoney;

          // Heal +2 HP (+1 extra with honey_pouch) & refill soul (unless blocked by bindings)!
          const endlessHealAmt = 2 + (rb.hasHoneyBonus ? 1 : 0);
          if (!bRules.noHeal) {
            sim.hp = Math.min(sim.maxHp, sim.hp + endlessHealAmt);
          }
          sim.soul = Math.min(bRules.maxSoulCap, 100);
          soundEngine.playSecretUnlock();
          spawnRainbowConfetti(sim.px, sim.py - 20, 32, 4.4);
          spawnRing(sim.px, sim.py - 18, 74, '#a78bfa', 360);
          if (credit.ok) {
            spawnText(
              sim.px,
              sim.py - 58,
              `+${appliedHoney} 蜜罐币${bRules.count > 0 ? ` (×${bRules.honeyMult.toFixed(2)})` : ''}!`,
              '#fde047',
              true
            );
          } else {
            spawnText(sim.px, sim.py - 58, '存档写入失败：蜜罐币未能入账', '#f87171', true);
            showLootBanner('存档写入失败', '浏览器存储受限，本层无尽爬塔蜜罐币未能写入钱包存档。');
          }
          spawnText(
            sim.px,
            sim.py - 36,
            bRules.noHeal
              ? '断泉之锁：层间回血已封印!'
              : `+${endlessHealAmt}生命${rb.hasHoneyBonus ? '(香囊+1)' : ''} & 灵魂全满!`,
            bRules.noHeal ? '#f87171' : '#4ade80',
            true
          );

          // Roll 3 Relics + 1 High-Tier Class Weapon upgrade (suppressed if bound!)
          const relicChoices = bRules.noRelics ? [] : rollRelicChoices(ownedRelicsRef.current, 3);
          const clsId = classRef.current;
          const owned = inventoryRef.current;
          const ownedSet = new Set<FurryWeaponId>(owned);
          const clsWeapons = getClassWeapons(clsId);
          let weaponOffer: FurryWeaponDef | null = null;
          if (!bRules.lockStarterWeapon) {
            if (curAffixId === 'armored' || curFloor % 3 === 0 || curFloor >= 5) {
              const epicPlus = clsWeapons.filter(
                (w) => (w.rarity === 'epic' || w.rarity === 'legendary') && !ownedSet.has(w.id)
              );
              if (epicPlus.length > 0) {
                weaponOffer = epicPlus[Math.floor(Math.random() * epicPlus.length)];
              } else {
                weaponOffer = rollClassChestWeapon(clsId, owned, 'legendary', Math.min(15, curFloor + 4));
              }
            } else {
              weaponOffer = rollClassChestWeapon(
                clsId,
                owned,
                curFloor >= 3 ? 'elite' : 'normal',
                Math.min(15, curFloor + 3)
              );
            }
          }

          clearAllInputsRef.current();
          const rarityScore: Record<WeaponRarity, number> = { common: 0, fine: 1, epic: 2, legendary: 3 };
          let defaultReplaceIdx = activeSlotRef.current;
          if (owned.length >= 6) {
            let bestScore = Infinity;
            for (let idx = 0; idx < owned.length; idx++) {
              const sc = rarityScore[getFurryWeaponDef(owned[idx]).rarity];
              if (sc < bestScore) {
                bestScore = sc;
                defaultReplaceIdx = idx;
              }
            }
          }
          const intermission: EndlessIntermissionState = {
            clearedFloor: curFloor,
            nextFloor: curFloor + 1,
            honeyEarned: appliedHoney,
            bonusHoney: appliedBonusHoney,
            healAmt: endlessHealAmt,
            isNewRecord,
            bestFloor: newBest,
            affixId: curAffixId,
            affixName: curAffixName,
            relicChoices,
            weaponOffer,
            replaceSlotIdx: defaultReplaceIdx,
            claimed: false,
          };
          endlessIntermissionRef.current = intermission;
          setEndlessIntermission(intermission);
        } else if (room.kind === 'combat' || room.kind === 'elite') {
          spawnRoomClearChest(room, lastKilledX);
          persistRunFnRef.current(true);
        } else {
          persistRunFnRef.current(false);
        }
      }

      const newlySplitEnemyProjs: EnemyProjectile[] = [];
      for (const pr of sim.enemyProjectiles) {
        if (pr.life <= 0) continue;
        pr.ageMs = (pr.ageMs ?? 0) + dt;
        if (pr.gravity) pr.vy += pr.gravity * step;

        // 1) Empress of Light Delayed Lock-On Spear: hovers with laser sight -> snaps at ultra speed!
        if (pr.delayedLockMs !== undefined) {
          if (!pr.lockedFired) {
            // Track player gently during first 65% of hover only for spears opted into live tracking!
            if (pr.trackUntilLock && pr.ageMs < pr.delayedLockMs * 0.65) {
              pr.lockAngle = Math.atan2(sim.py - 16 - pr.y, sim.px - pr.x);
            }
            pr.vx *= Math.pow(0.84, step);
            pr.vy *= Math.pow(0.84, step);
            if (pr.ageMs >= pr.delayedLockMs) {
              pr.lockedFired = true;
              const ang = pr.lockAngle ?? Math.atan2(sim.py - 16 - pr.y, sim.px - pr.x);
              const spd = pr.lockSpeed ?? 9.6;
              pr.vx = Math.cos(ang) * spd;
              pr.vy = Math.sin(ang) * spd;
              spawnRing(pr.x, pr.y, 16, '#ffffff', 140);
            }
          }
        }

        // 2) Archimedean Vortex Orbit Spiral (expands or contracts in rotating spiral arms!)
        if (
          pr.vortexCx !== undefined &&
          pr.vortexCy !== undefined &&
          pr.vortexAng !== undefined &&
          pr.vortexRadius !== undefined
        ) {
          pr.vortexAng += (pr.vortexAngVel ?? 0.045) * step;
          pr.vortexRadius = Math.max(8, pr.vortexRadius + (pr.vortexRadVel ?? 1.6) * step);
          const nx = pr.vortexCx + Math.cos(pr.vortexAng) * pr.vortexRadius;
          const ny = pr.vortexCy + Math.sin(pr.vortexAng) * pr.vortexRadius;
          pr.vx = (nx - pr.x) / Math.max(0.25, step);
          pr.vy = (ny - pr.y) / Math.max(0.25, step);
        }

        // 3) 90° Right-Angle Glitch Turn: snaps perpendicular toward player side!
        if (pr.turnAtMs !== undefined && !pr.turned && pr.ageMs >= pr.turnAtMs) {
          pr.turned = true;
          const curSpd = pr.turnSpeed ?? Math.max(5.4, Math.hypot(pr.vx, pr.vy) * 1.18);
          const curAng = Math.atan2(pr.vy, pr.vx);
          const leftAng = curAng - Math.PI * 0.5;
          const rightAng = curAng + Math.PI * 0.5;
          const toPlayerX = sim.px - pr.x;
          const toPlayerY = sim.py - 16 - pr.y;
          const dotL = Math.cos(leftAng) * toPlayerX + Math.sin(leftAng) * toPlayerY;
          const dotR = Math.cos(rightAng) * toPlayerX + Math.sin(rightAng) * toPlayerY;
          const snapAng = dotL >= dotR ? leftAng : rightAng;
          pr.vx = Math.cos(snapAng) * curSpd;
          pr.vy = Math.sin(snapAng) * curSpd;
          spawnRing(pr.x, pr.y, 18, '#ffffff', 150);
        }

        // 4) Decel Hover Minefield: brakes to near-stop then pops radial shrapnel!
        if (pr.decelMineMs !== undefined) {
          pr.vx *= Math.pow(0.91, step);
          pr.vy *= Math.pow(0.91, step);
          if (pr.ageMs >= pr.decelMineMs) {
            pr.life = 0;
            const mCnt = pr.mineBurstCount ?? 6;
            spawnRing(pr.x, pr.y, 34, pr.color, 210);
            for (let mi = 0; mi < mCnt; mi++) {
              const ma = (mi / mCnt) * Math.PI * 2 + (now * 0.003);
              newlySplitEnemyProjs.push({
                x: pr.x,
                y: pr.y,
                vx: Math.cos(ma) * 4.6,
                vy: Math.sin(ma) * 4.6,
                life: 2400,
                color: mi % 2 === 0 ? pr.color : '#fef08a',
                kind: 'bolt',
                radius: 4.5,
              });
            }
            continue;
          }
        }

        // 5) Mid-Flight Petal Bloom: blooms into dual-tone rotating flower petals!
        if (pr.bloomAtMs !== undefined && !pr.bloomed && pr.ageMs >= pr.bloomAtMs) {
          pr.bloomed = true;
          const bCnt = pr.bloomCount ?? 6;
          spawnRing(pr.x, pr.y, 28, pr.bloomAccent ?? pr.color, 200);
          for (let bi = 0; bi < bCnt; bi++) {
            const ba = (bi / bCnt) * Math.PI * 2;
            newlySplitEnemyProjs.push({
              x: pr.x,
              y: pr.y,
              vx: Math.cos(ba) * 3.8,
              vy: Math.sin(ba) * 3.8,
              life: 2600,
              color: bi % 2 === 0 ? pr.color : (pr.bloomAccent ?? '#fde047'),
              kind: 'orb',
              radius: 5,
              sineWave: true,
              waveAmp: 1.8,
              wavePhase: bi * 0.9,
            });
          }
        }

        // Gentle Homing Spirit Skulls (Necro Acolyte)
        if (pr.homing) {
          const hdx = sim.px - pr.x;
          const hdy = sim.py - 18 - pr.y;
          const hd = Math.hypot(hdx, hdy) || 1;
          const curSp = Math.max(2.2, Math.hypot(pr.vx, pr.vy));
          pr.vx += (hdx / hd) * 0.12 * step;
          pr.vy += (hdy / hd) * 0.12 * step;
          const sp = Math.hypot(pr.vx, pr.vy) || 1;
          pr.vx = (pr.vx / sp) * curSp;
          pr.vy = (pr.vy / sp) * curSp;
        }

        // Boomerang Bone / Ninja Shuriken (returns toward origin after 46% life!)
        if (pr.boomerang && pr.originX !== undefined && pr.originY !== undefined) {
          const halfLife = (pr.maxLife ?? 2000) * 0.45;
          if (pr.ageMs > halfLife) {
            const bdx = pr.originX - pr.x;
            const bdy = pr.originY - pr.y;
            const bd = Math.hypot(bdx, bdy) || 1;
            pr.vx += (bdx / bd) * 0.34 * step;
            pr.vy += (bdy / bd) * 0.34 * step;
            const sp = Math.hypot(pr.vx, pr.vy);
            if (sp > 6.5) {
              pr.vx = (pr.vx / sp) * 6.5;
              pr.vy = (pr.vy / sp) * 6.5;
            }
          }
        }

        // Dual-Helix Sine-Wave Plasma (Cyber Hacker)
        let moveVx = pr.vx;
        let moveVy = pr.vy;
        if (pr.sineWave) {
          const bSp = Math.max(0.5, Math.hypot(pr.vx, pr.vy));
          const perpX = -pr.vy / bSp;
          const perpY = pr.vx / bSp;
          const osc = Math.cos(pr.ageMs * 0.015 + (pr.wavePhase ?? 0)) * (pr.waveAmp ?? 2.2);
          moveVx += perpX * osc;
          moveVy += perpY * osc;
        }

        const nextPx = pr.x + moveVx * step;
        const nextPy = pr.y + moveVy * step;
        pr.life -= dt;
        const hitR = (pr.radius ?? 6) + 10;
        let hitGround = false;
        let bounced = false;

        if (pr.kind === 'bomb' || pr.kind === 'venom' || (pr.bouncesLeft ?? 0) > 0) {
          for (const plat of room.platforms) {
            if (plat.oneWay) continue;
            if (aabbOverlap(nextPx - 4, nextPy - 4, 8, 8, plat.x, plat.y, plat.w, plat.h)) {
              if ((pr.bouncesLeft ?? 0) > 0) {
                pr.bouncesLeft = (pr.bouncesLeft ?? 1) - 1;
                const hitHoriz = aabbOverlap(nextPx - 4, pr.y - 4, 8, 8, plat.x, plat.y, plat.w, plat.h);
                if (hitHoriz) pr.vx = -pr.vx;
                else pr.vy = -pr.vy;
                bounced = true;
                spawnParticles(pr.x, pr.y, pr.color, 4, 1.8, 0.02);
              } else {
                hitGround = true;
              }
              break;
            }
          }
        }
        if (!bounced && !hitGround) {
          pr.x = nextPx;
          pr.y = nextPy;
        }

        // Mid-air or Ground-Impact Cluster Split (scaled smoothly by floorDepth: 2 pellets on 1-1 -> 6 on Stage 3!)
        if (pr.splitOnExpire && (pr.life <= 0 || hitGround)) {
          if (hitGround) {
            pr.life = 0;
            if (pr.kind === 'bomb') {
              spawnRing(pr.x, pr.y, 36, '#fb923c', 240);
              spawnParticles(pr.x, pr.y, '#fb923c', 12, 3.2, 0.04);
              soundEngine.playHit();
              if (Math.hypot(pr.x - sim.px, pr.y - (sim.py - 18)) < 38) {
                hurtPlayer(pr.x, false, 'projectile', '爆裂弹幕');
                if (arenaResetDuringTick) {
                  renderFrame(now);
                  scheduleNextFrame();
                  return;
                }
              }
            } else {
              soundEngine.playHit();
            }
          }
          const splitDiff = getFloorDifficultyProfile(map.floorDepth);
          const cnt = Math.max(2, Math.min(pr.splitCount ?? splitDiff.maxSplitCount, splitDiff.maxSplitCount));
          const pelletSpd = 3.5 * splitDiff.projSpeedMult;
          spawnRing(pr.x, pr.y, 32, pr.color, 220);
          spawnParticles(pr.x, pr.y, pr.color, 10, 3.0, 0.03);
          for (let si = 0; si < cnt; si++) {
            const sa = (si * Math.PI * 2) / cnt + (now * 0.002);
            newlySplitEnemyProjs.push({
              x: pr.x,
              y: pr.y,
              vx: Math.cos(sa) * pelletSpd,
              vy: Math.sin(sa) * pelletSpd,
              life: 1650,
              color: pr.color,
              kind: 'orb',
              radius: 5,
            });
          }
          continue;
        }

        // Hovering telegraph spears (time_stop_barrage / spear_array) cannot hurt, graze, or trigger dodge before firing!
        if (pr.delayedLockMs !== undefined && !pr.lockedFired) continue;

        // Forgiving core hurtbox (~25% smaller than visual sprite) + thrilling Bullet Graze micro-reward!
        const projDist = Math.hypot(pr.x - sim.px, pr.y - (sim.py - 18));
        const forgivingHitR = Math.max(8, hitR - 3.5);
        if (
          sim.dashInvulnMs > 0 &&
          sim.perfectDodgeCooldownMs <= 0 &&
          projDist < forgivingHitR + 7
        ) {
          // Perfect Dash Dodge through or grazing an active enemy projectile!
          triggerPerfectDodge(pr.x, pr.y);
        } else if (projDist < forgivingHitR) {
          if (sim.dashInvulnMs > 0) {
            // Phase cleanly through enemy projectiles while Shadow Dashing!
            triggerDashDodgeReward(pr.x, pr.y, '闪避');
          } else {
            hurtPlayer(pr.x, false, 'projectile', '敌方弹幕');
            if (arenaResetDuringTick) {
              renderFrame(now);
              scheduleNextFrame();
              return;
            }
            if (pr.kind === 'bomb') {
              spawnRing(pr.x, pr.y, 34, '#fb923c', 240);
              spawnParticles(pr.x, pr.y, '#fb923c', 12, 3.2, 0.04);
            }
            pr.life = 0;
          }
        } else if (
          projDist < forgivingHitR + 9 &&
          sim.dashInvulnMs <= 0 &&
          sim.invulnMs <= 0 &&
          sim.grazeCdMs <= 0
        ) {
          sim.grazeCdMs = 360;
          sim.soul = Math.min(getBindingRules().maxSoulCap, sim.soul + 4);
          spawnRing(sim.px, sim.py - 18, 20, '#38bdf8', 170);
          spawnParticles(pr.x, pr.y, '#7dd3fc', 4, 2.0, 0.02, 'spark', '#ffffff');
          // Graze spark & +4 soul ring — crisp subtle '+4魂' only!
          spawnText(sim.px, sim.py - 50, '+4魂', '#7dd3fc');
        } else if (hitGround) {
          if (pr.kind === 'bomb') {
            spawnRing(pr.x, pr.y, 36, '#fb923c', 240);
            spawnParticles(pr.x, pr.y, '#fb923c', 12, 3.2, 0.04);
            soundEngine.playHit();
            if (Math.hypot(pr.x - sim.px, pr.y - (sim.py - 18)) < 38) {
              hurtPlayer(pr.x, false, 'projectile', '爆裂弹幕');
              if (arenaResetDuringTick) {
                renderFrame(now);
                scheduleNextFrame();
                return;
              }
            }
          } else {
            spawnParticles(pr.x, pr.y, pr.color, 6, 2.0, 0.04);
          }
          pr.life = 0;
        }
      }
      if (arenaResetDuringTick) {
        renderFrame(now);
        scheduleNextFrame();
        return;
      }
      if (newlySplitEnemyProjs.length > 0 && sim.enemyProjectiles.length < 85) {
        for (const np of newlySplitEnemyProjs) {
          pushEnemyProjectile(sim, np);
        }
      }
      sim.enemyProjectiles = sim.enemyProjectiles.filter(
        (p) => p.life > 0 && p.x > 0 && p.x < room.width && p.y > -64 && p.y < room.height
      );

      const dropRelic = getRelicBonuses();
      const magnetR = dropRelic.magnetRadius;
      for (const orb of sim.soulOrbs) {
        const dx = sim.px - orb.x;
        const dy = sim.py - 20 - orb.y;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist < (magnetR > 0 ? 22 : 16)) {
          const mageSoulMult =
            classRef.current === 'mage' ? 1 + talentsRef.current.summonMastery * 0.35 : 1;
          const blessedSoulBonus =
            endlessTowerRef.current.active && endlessTowerRef.current.affixId === 'blessed' ? 4 : 0;
          sim.soul = Math.min(
            getBindingRules().maxSoulCap,
            sim.soul + Math.round(8 * mageSoulMult * dropRelic.chargeSpeedMult) + blessedSoulBonus
          );
          orb.life = 0;
        } else {
          const pull = magnetR > 0 && dist <= magnetR + 60 ? 1.45 : 0.58;
          orb.vx += (dx / dist) * pull * step;
          orb.vy += (dy / dist) * pull * step;
          const orbDrag = Math.pow(0.92, step);
          orb.vx *= orbDrag;
          orb.vy *= orbDrag;
          orb.x += orb.vx * step;
          orb.y += orb.vy * step;
          orb.life -= dt;
        }
      }
      compactInPlace(sim.soulOrbs, (o) => o.life > 0);

      for (const gc of sim.goldCoins) {
        const dx = sim.px - gc.x;
        const dy = sim.py - 18 - gc.y;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist < (magnetR > 0 ? 28 : 22)) {
          sim.gold += gc.value;
          soundEngine.playClick();
          gc.life = 0;
        } else {
          const inMagnet = magnetR > 0 && dist <= magnetR;
          const pull = inMagnet ? 1.85 : dist < 160 ? 0.8 : 0.35;
          gc.vx += (dx / dist) * pull * step;
          gc.vy += (dy / dist) * pull * step;
          const gcDrag = Math.pow(inMagnet ? 0.89 : 0.92, step);
          gc.vx *= gcDrag;
          gc.vy *= gcDrag;
          gc.x += gc.vx * step;
          gc.y += gc.vy * step;
          gc.life -= dt;
        }
      }
      compactInPlace(sim.goldCoins, (c) => c.life > 0);

      if (sim.slashEffects.length > 0) {
        for (const se of sim.slashEffects) {
          // Active melee slash arc continues clearing bullets during its peak swing frames!
          if (se.life > se.maxLife * 0.4 && sim.enemyProjectiles.length > 0) {
            const isSpinArc = se.style === 'axe' && se.comboStep === 1;
            const arcCx = isSpinArc ? se.x : se.x + Math.cos(se.angle) * (se.radius * 0.65);
            const arcCy = isSpinArc ? se.y : se.y + Math.sin(se.angle) * (se.radius * 0.65);
            const clearR = isSpinArc ? se.radius * 1.15 : se.radius * 0.96;
            clearEnemyProjectiles(
              (pr) => Math.hypot(pr.x - arcCx, pr.y - arcCy) <= clearR + (pr.radius ?? 6),
              se.colorOuter,
              false
            );
          }
          se.life -= dt;
        }
        compactInPlace(sim.slashEffects, (s) => s.life > 0);
      }
      if (sim.muzzleFlashes.length > 0) {
        for (const mf of sim.muzzleFlashes) mf.life -= dt;
        compactInPlace(sim.muzzleFlashes, (m) => m.life > 0);
      }
      if (sim.castSigils.length > 0) {
        for (const cs of sim.castSigils) cs.life -= dt;
        compactInPlace(sim.castSigils, (c) => c.life > 0);
      }
      if (sim.shockRings.length > 0) {
        for (const r of sim.shockRings) {
          r.life -= dt;
          r.radius = r.maxRadius * (1 - r.life / r.maxLife);
        }
        compactInPlace(sim.shockRings, (r) => r.life > 0);
      }
      if (sim.perfectDodgeRings.length > 0) {
        for (const dr of sim.perfectDodgeRings) {
          dr.life -= rawDt;
          const p = 1 - Math.max(0, dr.life) / Math.max(1, dr.maxLife);
          dr.r = 6 + (dr.maxR - 6) * (1 - Math.pow(1 - p, 2.2));
        }
        compactInPlace(sim.perfectDodgeRings, (dr) => dr.life > 0);
      }
      if (sim.impactFlashRings.length > 0) {
        for (const ir of sim.impactFlashRings) {
          ir.life -= rawDt;
          const p = 1 - Math.max(0, ir.life) / Math.max(1, ir.maxLife);
          ir.r = 5 + (ir.maxR - 5) * (1 - Math.pow(1 - p, 2.4));
        }
        compactInPlace(sim.impactFlashRings, (ir) => ir.life > 0);
      }
      if (sim.bossShockwaves.length > 0) {
        for (const bs of sim.bossShockwaves) {
          bs.life -= rawDt;
          const p = 1 - Math.max(0, bs.life) / Math.max(1, bs.maxLife);
          bs.r = 10 + (bs.maxR - 10) * (1 - Math.pow(1 - p, 2.3));
        }
        compactInPlace(sim.bossShockwaves, (bs) => bs.life > 0);
      }
      if (phaseShockwaveRef.current.length > 0) {
        for (const sw of phaseShockwaveRef.current) {
          sw.elapsedMs += rawDt;
        }
        compactInPlace(phaseShockwaveRef.current, (sw) => sw.elapsedMs < sw.durationMs);
      }
      // Exact-frame Boss Phase II (狂暴觉醒) & Phase III (灾厄终章) Dramatic Banner + Hit-Stop + Radial Flash Ring!
      {
        const liveBoss = sim.enemies.find((e) => e.kind === 'boss' && e.hp > 0);
        if (!liveBoss) {
          bossPhaseTrackRef.current = { bossId: '', phase: 1 };
        } else {
          const hpRatio = liveBoss.hp / Math.max(1, liveBoss.maxHp);
          const fallbackPhase: 1 | 2 | 3 = hpRatio <= 0.32 ? 3 : hpRatio <= 0.65 ? 2 : 1;
          const livePhase: 1 | 2 | 3 = liveBoss.bossRuntime
            ? liveBoss.bossRuntime.phase
            : fallbackPhase;
          const prevTrack = bossPhaseTrackRef.current;
          if (prevTrack.bossId !== liveBoss.id) {
            bossPhaseTrackRef.current = { bossId: liveBoss.id, phase: livePhase };
          } else if (livePhase > prevTrack.phase && (livePhase === 2 || livePhase === 3)) {
            bossPhaseTrackRef.current = { bossId: liveBoss.id, phase: livePhase };
            // Dramatic ~90ms hit-stop punch + Trauma² camera shake + directional shockwave + radial embers + roar/chord + canvas Cut-In!
            const phaseCx = liveBoss.x;
            const phaseCy = liveBoss.y - liveBoss.h * 0.55;
            soundEngine.playBossPhaseShockwave();
            soundEngine.playCritImpact();
            if (!liveBoss.bossRuntime) {
              soundEngine.playBossRoar();
            }
            triggerHitstop(livePhase === 3 ? 102 : 90);
            const pushDir = Math.sign(sim.px - phaseCx) || 1;
            addShake(
              sim.cam,
              livePhase === 3 ? 12.0 : 9.8,
              livePhase === 3 ? 440 : 360,
              pushDir,
              -0.35
            );
            sim.bossShockwaves.push(
              {
                x: phaseCx,
                y: phaseCy,
                r: 14,
                maxR: livePhase === 3 ? 205 : 170,
                color: '#fbbf24',
                life: 640,
                maxLife: 640,
                width: 4,
              },
              {
                x: phaseCx,
                y: phaseCy,
                r: 6,
                maxR: livePhase === 3 ? 138 : 114,
                color: '#f43f5e',
                life: 540,
                maxLife: 540,
                width: 3,
              }
            );
            spawnParticles(phaseCx, phaseCy, '#f43f5e', 16, 4.6, 0.03, 'spark', '#fef08a');
            spawnParticles(phaseCx, phaseCy, '#facc15', 12, 3.6, -0.02, 'star', '#ffffff');
            if (!reduceFlashRef.current) {
              liveBoss.hurtFlash = Math.max(liveBoss.hurtFlash, 220);
              if (sim.localFlashes.length < 6) {
                sim.localFlashes.push({
                  x: phaseCx,
                  y: phaseCy,
                  radius: livePhase === 3 ? 82 : 66,
                  color: livePhase === 3 ? '#fbbf24' : '#f43f5e',
                  life: 190,
                  maxLife: 190,
                });
              }
            }
            spawnRing(
              phaseCx,
              phaseCy,
              livePhase === 3 ? 142 : 116,
              livePhase === 3 ? '#facc15' : '#f43f5e',
              420
            );
            if (!reduceFlashRef.current) {
              spawnRing(phaseCx, phaseCy, 66, '#ffffff', 240);
            }
            const emberColors =
              livePhase === 3
                ? ['#facc15', '#ef4444', '#fef08a', '#ffffff']
                : ['#f43f5e', '#d946ef', '#fde047', '#ffffff'];
            const embers = Array.from({ length: 18 }, (_, idx) => ({
              angle: (idx / 18) * Math.PI * 2 + (idx % 3) * 0.09,
              speed: 0.16 + (idx % 4) * 0.055,
              size: idx % 3 === 0 ? 3 : 2,
              color: emberColors[idx % emberColors.length],
              lift: 0.02 + (idx % 3) * 0.015,
            }));
            phaseShockwaveRef.current.push({
              x: liveBoss.x,
              y: liveBoss.y - liveBoss.h * 0.55,
              phase: livePhase,
              elapsedMs: 0,
              durationMs: 780,
              maxRadius: livePhase === 3 ? 190 : 160,
              embers,
            });
            const bossCleanName = stripUiEmojis(liveBoss.biomeBoss?.name ?? liveBoss.displayName);
            const roarLine = getBossPhaseRoar(liveBoss.biomeBoss?.id, liveBoss.bossVariant, livePhase);
            sim.bossPhaseCutIn = {
              phase: livePhase,
              bossName: bossCleanName || '灾厄领主',
              phaseTitle: livePhase === 3 ? '✦ PHASE III · 灾厄终章 ✦' : '✦ PHASE II · 狂暴觉醒 ✦',
              roarSub: roarLine,
              accentHex: livePhase === 3 ? '#facc15' : '#f43f5e',
              elapsedMs: 0,
              durationMs: 1800,
            };
          }
        }
      }
      if (sim.hitStars.length > 0) {
        for (const st of sim.hitStars) st.life -= dt;
        compactInPlace(sim.hitStars, (s) => s.life > 0);
      }
      if (sim.impactLines.length > 0) {
        for (const il of sim.impactLines) il.life -= dt;
        compactInPlace(sim.impactLines, (l) => l.life > 0);
      }
      if (sim.localFlashes.length > 0) {
        for (const lf of sim.localFlashes) lf.life -= dt;
        compactInPlace(sim.localFlashes, (f) => f.life > 0);
      }
      for (const d of sim.destructibles) {
        if (d.hurtFlash > 0) d.hurtFlash = Math.max(0, d.hurtFlash - dt);
        if (d.wobbleMs > 0) d.wobbleMs = Math.max(0, d.wobbleMs - dt);
        if (d.breakAnimMs && d.breakAnimMs > 0) d.breakAnimMs = Math.max(0, d.breakAnimMs - dt);
      }
      if (sim.secretWall) {
        const sw = sim.secretWall;
        if (sw.hitFlashMs > 0) sw.hitFlashMs = Math.max(0, sw.hitFlashMs - dt);
        if (
          sw.broken &&
          !sw.rewardClaimed &&
          Math.hypot(sim.px - (sw.x + sw.w * 0.5), sim.py - 18 - (sw.y + sw.h * 0.5)) < 58
        ) {
          const bRules = getBindingRules();
          const swRelic = getRelicBonuses(bRules.noRelics ? [] : ownedRelicsRef.current);
          const scaledHoney = Math.max(1, Math.round(sw.rewardHoney * bRules.honeyMult));
          const scaledGold = Math.max(
            1,
            Math.round(sw.rewardGold * swRelic.goldMult * runBonusesRef.current.bonusGoldMult)
          );
          const hadClaimedRoom = sim.claimedSecretWallRoomIds.has(room.id);
          sw.rewardClaimed = true;
          sim.claimedSecretWallRoomIds.add(room.id);
          const isPersistedRun =
            !endlessTowerRef.current.active &&
            !bossRushRef.current.active &&
            !hallOfGodsRef.current.active &&
            !trainingModeRef.current &&
            !isParkourModeRef.current &&
            !runVictoryClearedRef.current;
          const runSaved = isPersistedRun ? persistRunFnRef.current(false) : true;
          if (!runSaved) {
            sw.rewardClaimed = false;
            if (!hadClaimedRoom) {
              sim.claimedSecretWallRoomIds.delete(room.id);
            }
            const nowPerf = performance.now();
            if (nowPerf - secretWallFailToastAtRef.current > 2000) {
              secretWallFailToastAtRef.current = nowPerf;
              soundEngine.playLampSwitch(false);
              spawnText(
                sw.x + (sw.side === 'left' ? 56 : -56),
                sw.y + 10,
                '存档写入失败：隐藏宝藏蜜罐币未入账',
                '#f87171',
                true
              );
              showLootBanner(
                '存档写入失败',
                '浏览器存储受限，隐藏宝藏未能领取，请清理空间后再次靠近领取。'
              );
            }
          } else {
            const credit = tryAddTownHoneyCoins(scaledHoney, { skipArcadeMultiplier: true });
            if (!credit.ok) {
              sw.rewardClaimed = false;
              if (!hadClaimedRoom) {
                sim.claimedSecretWallRoomIds.delete(room.id);
              }
              persistRunFnRef.current(false);
              const nowPerf = performance.now();
              if (nowPerf - secretWallFailToastAtRef.current > 2000) {
                secretWallFailToastAtRef.current = nowPerf;
                soundEngine.playLampSwitch(false);
                spawnText(
                  sw.x + (sw.side === 'left' ? 56 : -56),
                  sw.y + 10,
                  '存档写入失败：隐藏宝藏蜜罐币未入账',
                  '#f87171',
                  true
                );
                showLootBanner(
                  '存档写入失败',
                  '浏览器存储受限，隐藏宝藏未能领取，请清理空间后再次靠近领取。'
                );
              }
            } else {
              sim.gold += scaledGold;
              persistRunFnRef.current(false);
              soundEngine.playSecretUnlock();
              pixelFxRef.current.spawn('collect_burst', sw.x + sw.w * 0.5, sw.y + sw.h * 0.4, {
                scale: 0.72,
                palette: 'gold',
                speed: 1.1,
              });
              spawnRainbowConfetti(sw.x + sw.w * 0.5, sw.y + sw.h * 0.4, 22, 3.6);
              spawnText(
                sw.x + (sw.side === 'left' ? 56 : -56),
                sw.y + 10,
                `隐藏宝藏 +${scaledGold}G & +${credit.appliedDelta}蜜罐币!`,
                '#fde047',
                true
              );
            }
          }
        }
      }
      if (sim.impactBursts.length > 0) {
        for (const ib of sim.impactBursts) ib.life -= dt;
        compactInPlace(sim.impactBursts, (b) => b.life > 0);
      }
      if (sim.pixelfxEffects.length > 0) {
        for (const pfx of sim.pixelfxEffects) pfx.life -= dt;
        compactInPlace(sim.pixelfxEffects, (f) => f.life > 0);
      }
      pixelFxRef.current.update(dt / 1000);
      if (sim.interactAnims.length > 0) {
        for (const ia of sim.interactAnims) ia.life -= dt;
        compactInPlace(sim.interactAnims, (a) => a.life > 0);
      }
      if (sim.floatingTexts.length > 0) {
        for (const ft of sim.floatingTexts) {
          ft.x += ft.vx * step;
          ft.y += ft.vy * step;
          ft.vx *= Math.pow(0.92, step);
          ft.vy *= Math.pow(0.93, step);
          ft.life -= dt;
        }
        compactInPlace(sim.floatingTexts, (f) => f.life > 0);
      }
      if (sim.particles.length > 0) {
        for (const pt of sim.particles) {
          pt.x += pt.vx * step;
          pt.y += pt.vy * step;
          pt.vy += (pt.gravity ?? 0.04) * step;
          pt.life -= dt;
        }
        compactInPlace(sim.particles, (p) => p.life > 0);
      }
      if (sim.afterimages.length > 0) {
        for (const af of sim.afterimages) af.life -= dt;
        compactInPlace(sim.afterimages, (a) => a.life > 0);
      }

      // Dropped Weapon Ground Physics (gentle parabolic landing on platforms/floor)
      const activeDrops = sim.droppedWeaponsByRoom[room.id];
      if (activeDrops && activeDrops.length > 0) {
        const dropGroundDrag = Math.pow(0.5, step);
        for (const dw of activeDrops) {
          dw.vy = Math.min(7.5, dw.vy + 0.28 * step);
          dw.vx *= Math.pow(0.88, step);
          dw.x = Math.max(32, Math.min(room.width - 32, dw.x + dw.vx * step));
          const prevY = dw.y;
          dw.y += dw.vy * step;
          for (const plat of room.platforms) {
            if (plat.oneWay) {
              if (dw.vy >= 0 && prevY <= plat.y + 6 && dw.y >= plat.y && dw.x >= plat.x && dw.x <= plat.x + plat.w) {
                dw.y = plat.y;
                dw.vy = 0;
                dw.vx *= dropGroundDrag;
                break;
              }
            } else if (aabbOverlap(dw.x - 8, dw.y - 12, 16, 12, plat.x, plat.y, plat.w, plat.h)) {
              if (dw.vy >= 0) {
                dw.y = plat.y;
                dw.vy = 0;
                dw.vx *= dropGroundDrag;
              }
              break;
            }
          }
        }
      }

      // Hired Furry Wolf-Blade Mercenary Companion AI (fights alongside ALL classes across rooms!)
      if (sim.hiredMercenary) {
        const merc = sim.hiredMercenary;
        if (merc.attackCdMs > 0) merc.attackCdMs -= dt;
        if (merc.swingMs > 0) merc.swingMs -= dt;

        // Pick closest enemy within 300px of player (paused during boss intro cutscenes!)
        let mTarget: ActiveEnemy | null = null;
        if (!cutscenePlaying) {
          let mBestD = 300;
          for (const en of sim.enemies) {
            if (en.hp <= 0) continue;
            const d = Math.hypot(en.x - sim.px, en.y - sim.py);
            if (d < mBestD) {
              mBestD = d;
              mTarget = en;
            }
          }
        }

        if (Math.hypot(merc.x - sim.px, merc.y - sim.py) > 320) {
          merc.x = sim.px - sim.facing * 28;
          merc.y = sim.py - 10;
          merc.vx = 0;
          merc.vy = -2;
        } else {
          const goalX = mTarget ? mTarget.x - Math.sign(mTarget.x - merc.x || 1) * 24 : sim.px - sim.facing * 36;
          const dx = goalX - merc.x;
          if (Math.abs(dx) > 8) {
            merc.facing = dx >= 0 ? 1 : -1;
            merc.vx += Math.sign(dx) * 0.45 * step;
            merc.vx = Math.max(-3.6, Math.min(3.6, merc.vx));
          } else {
            merc.vx *= Math.pow(0.75, step);
          }
          merc.vy = Math.min(8.2, merc.vy + 0.34 * step);
          const prevMX = merc.x;
          merc.x = Math.max(24, Math.min(room.width - 24, merc.x + merc.vx * step));
          for (const plat of room.platforms) {
            if (plat.oneWay) continue;
            if (aabbOverlap(merc.x - 9, merc.y - 30, 18, 30, plat.x, plat.y, plat.w, plat.h)) {
              if (prevMX + 9 <= plat.x + 2) {
                merc.x = plat.x - 9;
              } else if (prevMX - 9 >= plat.x + plat.w - 2) {
                merc.x = plat.x + plat.w + 9;
              } else {
                merc.x = prevMX;
              }
              merc.vx = 0;
            }
          }
          const prevMY = merc.y;
          merc.y += merc.vy * step;
          let mercGrounded = false;
          for (const plat of room.platforms) {
            if (plat.oneWay) {
              if (merc.vy >= 0 && prevMY <= plat.y + 8 && merc.y >= plat.y && merc.x + 9 > plat.x && merc.x - 9 < plat.x + plat.w) {
                merc.y = plat.y;
                merc.vy = 0;
                mercGrounded = true;
                break;
              }
            } else if (aabbOverlap(merc.x - 9, merc.y - 30, 18, 30, plat.x, plat.y, plat.w, plat.h)) {
              if (merc.vy >= 0 && prevMY <= plat.y + 10) {
                merc.y = plat.y;
                merc.vy = 0;
                mercGrounded = true;
                break;
              } else if (merc.vy < 0) {
                merc.y = plat.y + plat.h + 30;
                merc.vy = 0;
                break;
              }
            }
          }
          if (merc.y > room.height - 24) {
            merc.y = room.height - 24;
            merc.vy = 0;
            mercGrounded = true;
          }
          const goalY = mTarget ? mTarget.y : sim.py;
          if (mercGrounded && goalY < merc.y - 34) {
            merc.vy = -7.2;
          }

          if (!cutscenePlaying && mTarget && merc.attackCdMs <= 0 && Math.hypot(mTarget.x - merc.x, mTarget.y - merc.y) < 52) {
            merc.attackCdMs = 540;
            merc.swingMs = 160;
            merc.facing = mTarget.x >= merc.x ? 1 : -1;
            const mercDmg = Math.round((3.4 + map.stage * 2.4) * 10) / 10;
            pushBoundedDropOldest(
              sim.slashEffects,
              {
                x: merc.x,
                y: merc.y - 16,
                angle: merc.facing === 1 ? 0 : Math.PI,
                colorCore: '#fef08a',
                colorOuter: '#38bdf8',
                radius: 34,
                life: 140,
                maxLife: 140,
              },
              MAX_SLASH_EFFECTS
            );
            damageEnemy(mTarget, mercDmg, '#38bdf8', merc.facing, false, {
              lightHit: true,
              knockScale: 0.65,
              soulOrbs: 1,
              isDirectPlayerHit: false,
            });
          }
        }
      }

      if (sim.benchSitting) {
        sim.petX += (sim.benchX - 30 - sim.petX) * (1 - Math.pow(1 - 0.1, step));
        sim.petY += (sim.benchY - sim.petY) * (1 - Math.pow(1 - 0.14, step));
      } else {
        const petFollow = 1 - Math.pow(1 - 0.08, step);
        sim.petX += (sim.px - sim.facing * 26 - sim.petX) * petFollow;
        sim.petY += (sim.py - 28 + Math.sin(now / 360) * 5 - sim.petY) * petFollow;
      }

      const camRes = updateCamera(sim.cam, {
        px: sim.px,
        py: sim.py - 18,
        vx: sim.vx,
        vy: sim.vy,
        aimAngle: sim.aimAngle,
        mouseActive: sim.mouseActive,
        facing: sim.facing,
        worldW: room.width,
        worldH: room.height,
        dtMs: rawDt,
        verticalBias: -14 + sim.cameraPeekOffsetY,
      });
      const shakeMult = screenShakeEnabledRef.current ? 1 : 0;
      const tShake = stepTraumaShake(rawDt);
      sim.camRenderX = camRes.viewX + (camRes.shakeOffsetX + tShake.ox) * shakeMult;
      sim.camRenderY = camRes.viewY + (camRes.shakeOffsetY + tShake.oy) * shakeMult;
      sim.cutsceneLabel = camRes.cutsceneLabel;

      // Hard Godhome Binding Invariant Clamp every tick (100% leak-proof!)
      if (!isParkourModeRef.current && !trainingModeRef.current) {
        const tickBindRules = getBindingRules();
        if (tickBindRules.maxHpCap !== null) {
          if (sim.maxHp > tickBindRules.maxHpCap) sim.maxHp = tickBindRules.maxHpCap;
          if (sim.hp > sim.maxHp) sim.hp = sim.maxHp;
        }
        if (sim.soul > tickBindRules.maxSoulCap) {
          sim.soul = tickBindRules.maxSoulCap;
        }
      }

      hudSyncTimer += rawDt;
      if (hudSyncTimer > 75) {
        hudSyncTimer = 0;
        const boss = sim.enemies.find((e) => e.kind === 'boss');
        const curStyleRank = getComboStyleRank(sim.comboCount);
        const hudRelicBonus = getRelicBonuses();
        const nextHud = {
          hp: sim.hp,
          maxHp: sim.maxHp,
          shields: sim.shieldCharges,
          soul: Math.round(sim.soul),
          gold: sim.gold,
          bossHp: boss ? Math.max(0, Math.round(boss.hp * 10) / 10) : 0,
          bossMaxHp: boss ? boss.maxHp : 0,
          bossTitle: boss ? (boss.biomeBoss?.name ?? boss.displayName) : '',
          bossCombatBadge: boss?.bossRuntime?.combatBadge ?? '',
          bossPhase: boss?.bossRuntime?.phase ?? (1 as 1 | 2 | 3),
          bossShieldHp: boss?.bossRuntime ? Math.max(0, Math.round(boss.bossRuntime.shieldHp)) : 0,
          bossShieldMaxHp: boss?.bossRuntime ? Math.round(boss.bossRuntime.shieldMaxHp) : 0,
          bossStaggered: Boolean(boss?.bossRuntime && boss.bossRuntime.staggerMs > 0),
          summonSlotsUsed: sim.minions.reduce((sum, m) => sum + m.slotCost, 0),
          maxSummonSlots: sim.maxSummonSlots,
          totalChests: sim.totalChestsOpened,
          critPct: Math.min(
            100,
            Math.round(
              (sim.critChance +
                (sim.whipCritBonusMs > 0 ? sim.whipCritBonus : 0) +
                hudRelicBonus.critBonus +
                runBonusesRef.current.bonusCritChance +
                (endlessTowerRef.current.active && endlessTowerRef.current.affixId === 'blessed' ? 0.2 : 0) +
                (curStyleRank ? curStyleRank.critBonus : 0)) *
                100
            )
          ),
          combo: sim.comboCount,
          comboTimerPct:
            sim.comboCount >= 2 && sim.comboTimerMs > 0
              ? Math.max(
                  0,
                  Math.min(100, Math.round(((sim.comboTimerMs / COMBO_TIMER_MAX_MS) * 100) / 5) * 5)
                )
              : 0,
          comboPopSeq: sim.comboRankPopSeq,
        };
        setHud((prev) =>
          prev.hp === nextHud.hp &&
          prev.maxHp === nextHud.maxHp &&
          prev.shields === nextHud.shields &&
          prev.soul === nextHud.soul &&
          prev.gold === nextHud.gold &&
          prev.bossHp === nextHud.bossHp &&
          prev.bossMaxHp === nextHud.bossMaxHp &&
          prev.bossTitle === nextHud.bossTitle &&
          prev.bossCombatBadge === nextHud.bossCombatBadge &&
          prev.bossPhase === nextHud.bossPhase &&
          prev.bossShieldHp === nextHud.bossShieldHp &&
          prev.bossShieldMaxHp === nextHud.bossShieldMaxHp &&
          prev.bossStaggered === nextHud.bossStaggered &&
          prev.summonSlotsUsed === nextHud.summonSlotsUsed &&
          prev.maxSummonSlots === nextHud.maxSummonSlots &&
          prev.totalChests === nextHud.totalChests &&
          prev.critPct === nextHud.critPct &&
          prev.combo === nextHud.combo &&
          prev.comboTimerPct === nextHud.comboTimerPct &&
          prev.comboPopSeq === nextHud.comboPopSeq
            ? prev
            : nextHud
        );
        if (trainingModeRef.current) {
          const trk = dpsTrackerRef.current;
          const nowMs = performance.now();
          const cutoff = nowMs - 3000;
          if (trk.events.length > 0 && trk.events[0].time < cutoff) {
            trk.events = trk.events.filter((ev) => ev.time >= cutoff);
          }
          let rollingDps = 0;
          if (trk.events.length > 0) {
            let sum = 0;
            for (const ev of trk.events) sum += ev.dmg;
            const spanSec = Math.max(1.0, Math.min(3.0, (nowMs - trk.events[0].time) / 1000));
            rollingDps = sum / spanSec;
          }
          const nextDps = {
            dps: Math.round(rollingDps * 10) / 10,
            maxHit: Math.round(trk.maxHit * 10) / 10,
            totalDmg: Math.round(trk.totalDmg * 10) / 10,
            hits: trk.hits,
          };
          setDpsStats((prev) =>
            prev.dps === nextDps.dps &&
            prev.maxHit === nextDps.maxHit &&
            prev.totalDmg === nextDps.totalDmg &&
            prev.hits === nextDps.hits
              ? prev
              : nextDps
          );
        }
      }

      renderFrame(now);
      scheduleNextFrame();
    };

    const renderFrame = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas || canvas.width <= 0 || canvas.height <= 0) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      // Render at native 2× HD (1600×900) so all Chinese canvas text, damage numbers & HD-256 sprites stay razor-sharp!
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.imageSmoothingEnabled = false;
      const sim = simRef.current;
      const map = floorMapRef.current;
      const room = map.rooms[sim.roomId] ?? map.rooms[map.startRoomId];
      const prog = floorProgressRef.current;
      const curWeaponId =
        inventoryRef.current[activeSlotRef.current] ??
        inventoryRef.current[0] ??
        getFurryClassDef(classRef.current).starterWeaponId;
      const curWeapon = getFurryWeaponDef(curWeaponId);
      const interactKey = getActionPrimaryLabel(keybindsRef.current, 'interact');

      const camX = sim.camRenderX;
      const camY = sim.camRenderY;

      // 24-Biome Cached Parallax Backdrop + Live Boss Aura Pulse + Soft Atmospheric Dim Veil (keeps enemy bullets 100% readable!)
      const activeBoss = sim.enemies.find((e) => e.kind === 'boss' && e.hp > 0);
      const bossAuraCol = activeBoss?.biomeBoss?.accentColor ?? activeBoss?.biomeBoss?.projectileColor;
      const hdBiomeActive = hasHdBiomeBackdrop(map.biome.backdropStyle);
      drawBiomeParallaxBackdrop(ctx, map.biome, camX, camY, now, bossAuraCol);
      ctx.save();
      try {
        ctx.fillStyle = trainingModeRef.current
          ? 'rgba(7, 18, 24, 0.14)'
          : hdBiomeActive
            ? 'rgba(7, 10, 20, 0.16)'
            : 'rgba(7, 10, 20, 0.48)';
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      } finally {
        ctx.restore();
      }

      const rcEntry = sim.clearChestsByRoom[room.id];
      ctx.save();
      try {
      ctx.translate(-camX, -camY);

      // Subtle tiled 24-biome recessed dungeon brick wall texture behind props & platforms (skipped when HD dark-value parallax panorama is active!)
      if (!hdBiomeActive) {
        drawModularBiomeBgWall(ctx, map.biome.backdropStyle, camX, camY, VIEW_W, VIEW_H, 0.34);
      }

      // Background Dead Cells / Hollow Knight environmental props (gently muted so foreground pops!)
      ctx.save();
      try {
        ctx.globalAlpha = 0.6;
        for (const prop of sim.roomProps) {
          if (prop.layer !== 'back') continue;
          if (prop.x < camX - 120 || prop.x > camX + VIEW_W + 120) continue;
          drawRoomProp(ctx, prop, room.theme, now);
        }
      } finally {
        ctx.restore();
      }

      // Detailed tiled masonry / mossy / crystal / candy / school / office / alien platforms!
      for (const p of room.platforms) {
        if (p.x + p.w < camX - 40 || p.x > camX + VIEW_W + 40) continue;
        if (!p.bounce && drawModularBiomePlatform(ctx, map.biome.backdropStyle, p.x, p.y, p.w, p.h, Boolean(p.oneWay))) {
          continue;
        }
        drawDetailedPlatform(ctx, p, room.theme, now, camX, VIEW_W, map.biome.palette);
      }

      for (const sp of room.spikes) {
        if (sp.x + sp.w < camX - 24 || sp.x > camX + VIEW_W + 24) continue;
        drawBiomeSpikes(ctx, sp, map.biome, now);
      }

      for (const saw of room.sawblades) {
        const spos = getSawbladePosition(saw, now);
        drawBiomeSawblade(ctx, spos.x, spos.y, saw.radius, map.biome, now);
      }

      if (room.traps) {
        for (const trap of room.traps) {
          drawBiomeTrap(ctx, trap, map.biome, now);
        }
      }

      for (const d of sim.destructibles) {
        if (d.x + 24 < camX || d.x - 24 > camX + VIEW_W) continue;
        drawDestructible(ctx, d, map.biome, now);
      }
      if (sim.secretWall) {
        drawSecretWall(
          ctx,
          sim.secretWall,
          getRelicBonuses().hasSecretCompass,
          now
        );
      }

      for (const cp of room.checkpoints) {
        drawParkourCheckpoint(ctx, cp, sim.activeCheckpointId === cp.id, now);
      }

      if (room.bench) {
        const bx = room.bench.x;
        const by = room.bench.y;
        const lampFlicker = Math.sin(now * 0.008) * 0.025 + Math.sin(now * 0.019) * 0.015;
        const isSittingHere = sim.benchSitting && Math.abs(sim.benchX - bx) < 4;

        // Layered warm Hollow Knight lantern halo (zero shadowBlur!)
        ctx.save();
        try {
          ctx.fillStyle = `rgba(253, 224, 71, ${(isSittingHere ? 0.12 : 0.08) + lampFlicker})`;
          ctx.beginPath();
          ctx.arc(bx + 20, by - 40, isSittingHere ? 64 : 52, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(254, 240, 138, ${(isSittingHere ? 0.2 : 0.14) + lampFlicker})`;
          ctx.beginPath();
          ctx.arc(bx + 20, by - 40, isSittingHere ? 32 : 24, 0, Math.PI * 2);
          ctx.fill();
        } finally {
          ctx.restore();
        }

        // Ground shadow strip beneath the wrought-iron bench
        ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
        ctx.fillRect(Math.round(bx - 26), Math.round(by - 2), 54, 4);

        // Gothic wrought-iron shepherd's-hook streetlamp post
        rect(ctx, bx + 23, by - 54, 4, 54, '#1e293b');
        rect(ctx, bx + 24, by - 53, 1, 52, '#475569');
        rect(ctx, bx + 20, by - 4, 10, 4, '#0f172a');
        rect(ctx, bx + 21, by - 6, 8, 2, '#334155');
        // Curved shepherd's hook arm
        rect(ctx, bx + 15, by - 56, 12, 3, '#1e293b');
        rect(ctx, bx + 14, by - 54, 3, 6, '#334155');
        // Hanging wrought-iron lantern cage + glowing amber filament
        rect(ctx, bx + 11, by - 49, 9, 2, '#0f172a');
        bevelRect(ctx, bx + 10, by - 47, 11, 12, '#fef08a', '#1e293b');
        rect(ctx, bx + 12, by - 45, 7, 8, '#fde047');
        rect(ctx, bx + 14, by - 43, 3, 4, '#ffffff');
        rect(ctx, bx + 15, by - 47, 1, 12, '#1e293b');
        rect(ctx, bx + 12, by - 35, 7, 2, '#0f172a');

        // Wrought-iron Hollow Knight bench backrest & crescent scrollwork
        rect(ctx, bx - 22, by - 28, 40, 2, '#0f172a');
        rect(ctx, bx - 21, by - 27, 38, 2, '#475569');
        rect(ctx, bx - 20, by - 24, 36, 3, '#334155');
        rect(ctx, bx - 19, by - 24, 34, 1, '#94a3b8');
        // Backrest vertical iron spindles + central Gothic arch motif
        for (let sx = -18; sx <= 14; sx += 8) {
          rect(ctx, bx + sx, by - 27, 2, 13, '#1e293b');
          rect(ctx, bx + sx, by - 26, 1, 11, '#64748b');
        }
        rect(ctx, bx - 5, by - 30, 8, 2, '#64748b');
        rect(ctx, bx - 3, by - 32, 4, 2, '#94a3b8');

        // Layered iron-and-slate seat planks with crisp front lip
        bevelRect(ctx, bx - 24, by - 14, 44, 5, '#475569', '#0f172a');
        rect(ctx, bx - 23, by - 13, 42, 1, '#cbd5e1');
        // Scrolled side armrests
        rect(ctx, bx - 25, by - 21, 4, 9, '#0f172a');
        rect(ctx, bx - 24, by - 20, 2, 7, '#64748b');
        rect(ctx, bx + 17, by - 21, 4, 9, '#0f172a');
        rect(ctx, bx + 18, by - 20, 2, 7, '#64748b');
        // Curved iron legs planted firmly on floor
        rect(ctx, bx - 21, by - 9, 4, 9, '#0f172a');
        rect(ctx, bx - 20, by - 9, 2, 8, '#334155');
        rect(ctx, bx + 13, by - 9, 4, 9, '#0f172a');
        rect(ctx, bx + 14, by - 9, 2, 8, '#334155');
        rect(ctx, bx - 19, by - 5, 34, 2, '#1e293b');

        if (isSittingHere) {
          const pillW = 166;
          const pillX = Math.max(camX + 12, Math.min(camX + VIEW_W - pillW - 12, bx - pillW / 2));
          bevelRect(ctx, pillX, by - 74, pillW, 19, '#fef3c7', '#78350f');
          ctx.fillStyle = '#451a03';
          ctx.font = 'bold 10.5px "Microsoft YaHei", "PingFang SC", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`休憩中 · 移动/跳跃/[${interactKey}] 起身`, pillX + pillW / 2, by - 61);
        } else if (Math.hypot(sim.px - bx, sim.py - by) < 52) {
          const pillW = 116;
          const pillX = Math.max(camX + 12, Math.min(camX + VIEW_W - pillW - 12, bx - pillW / 2));
          bevelRect(ctx, pillX, by - 70, pillW, 18, '#fef3c7', '#451a03');
          ctx.fillStyle = '#451a03';
          ctx.font = 'bold 10.5px "Microsoft YaHei", "PingFang SC", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`[${interactKey}] 坐上长椅休息`, pillX + pillW / 2, by - 57);
        }
      }

      // Event Shrine
      if (room.eventShrine) {
        const used = prog.usedEvents.includes(room.eventShrine.id);
        const near = Math.hypot(sim.px - room.eventShrine.x, sim.py - room.eventShrine.y) < 56;
        drawEventShrine(
          ctx,
          room.eventShrine,
          used,
          near,
          `[${interactKey}] ${room.eventShrine.title}`,
          now
        );
      }

      // Next-Floor / Victory Dimensional Portal
      if (room.portal) {
        const bossAlive = sim.enemies.some((e) => e.kind === 'boss' && e.hp > 0);
        const near = Math.hypot(sim.px - room.portal.x, sim.py - room.portal.y) < 58;
        drawFloorPortal(
          ctx,
          room.portal,
          !bossAlive,
          near,
          `[${interactKey}] ${room.portal.label}`,
          now
        );
      }

      // 3-6 Victory Hall Ceremonial Carpet & Central Champion Trophy Pedestal
      if (room.victoryTrophy) {
        const nearTrophy =
          Math.hypot(sim.px - room.victoryTrophy.x, sim.py - room.victoryTrophy.y) < 68;
        drawVictoryTrophyPedestal(
          ctx,
          room.victoryTrophy,
          sim.trophyLifted,
          nearTrophy,
          `[${interactKey}] ${room.victoryTrophy.label}`,
          now
        );
      }

      // Soul Knight Pick-1-of-2 Weapon Pedestals
      if (room.weaponPedestals && room.weaponPedestals.length > 0) {
        const pedState = sim.pedestalOffersByRoom[room.id];
        room.weaponPedestals.forEach((ped, pi) => {
          const wid = pedState?.weaponIds[pi];
          const wDef = wid ? getFurryWeaponDef(wid) : null;
          const rMeta = wDef ? RARITY_META[wDef.rarity] : RARITY_META.fine;
          const taken = !pedState || pedState.claimed || !wDef;
          const near = !taken && Math.hypot(sim.px - ped.x, sim.py - ped.y) < 52;
          const promptLabel = wDef
            ? `[${interactKey}] 选【${rMeta.label}】${wDef.name} (二选一)`
            : '已领走';
          drawWeaponPedestal(ctx, ped.x, ped.y, taken, near, promptLabel, rMeta.hex, now);
          if (!taken && wDef) {
            const bob = Math.sin(now * 0.005 + pi * 1.7) * 3;
            drawEquippedFurryWeapon(ctx, ped.x - 10, ped.y - 16 + bob, -0.3, wDef, now, 0, 0);
            ctx.save();
            try {
              ctx.font = 'bold 10.5px "Microsoft YaHei", "PingFang SC", sans-serif';
              ctx.textAlign = 'center';
              ctx.lineJoin = 'round';
              ctx.lineWidth = 2.6;
              const pedGlyph = wDef.rarity === 'legendary' ? '★' : wDef.rarity === 'epic' ? '✦' : '◆';
              ctx.strokeStyle = '#090d16';
              ctx.strokeText(`${pedGlyph} ${wDef.name}`, Math.round(ped.x), Math.round(ped.y - 46 + bob));
              ctx.fillStyle = rMeta.hex;
              ctx.fillText(`${pedGlyph} ${wDef.name}`, Math.round(ped.x), Math.round(ped.y - 46 + bob));
            } finally {
              ctx.restore();
            }
          }
        });
      }

      // Treasure Chests (Static + Dynamic Room-Clear Chest!)
      const bossAliveForChest =
        room.kind === 'boss' && sim.enemies.some((e) => e.kind === 'boss' && e.hp > 0);
      for (const chest of room.chests) {
        const opened = prog.openedChests.includes(chest.id);
        const near = Math.hypot(sim.px - chest.x, sim.py - chest.y) < 52;
        const chestLabel = bossAliveForChest
          ? '击败首领后解锁'
          : `[${interactKey}] ${chest.label}`;
        drawTreasureChest(ctx, chest, opened, near, chestLabel, now);
      }
      if (rcEntry) {
        const near1 = Math.hypot(sim.px - rcEntry.chest.x, sim.py - rcEntry.chest.y) < 56;
        const near2 =
          rcEntry.secondChest != null &&
          Math.hypot(sim.px - rcEntry.secondChest.x, sim.py - rcEntry.secondChest.y) < 56;
        const preferSecond =
          near1 &&
          near2 &&
          !rcEntry.opened &&
          !rcEntry.secondOpened &&
          rcEntry.secondChest != null &&
          Math.hypot(sim.px - rcEntry.secondChest.x, sim.py - rcEntry.secondChest.y) <
            Math.hypot(sim.px - rcEntry.chest.x, sim.py - rcEntry.chest.y);
        drawTreasureChest(
          ctx,
          rcEntry.chest,
          rcEntry.opened,
          near1 && !preferSecond,
          `[${interactKey}] ${rcEntry.chest.label}`,
          now
        );
        if (rcEntry.secondChest) {
          drawTreasureChest(
            ctx,
            rcEntry.secondChest,
            Boolean(rcEntry.secondOpened),
            near2 && (!near1 || rcEntry.opened || preferSecond),
            `[${interactKey}] ${rcEntry.secondChest.label}`,
            now
          );
        }
      }

      // Dropped Weapons on Ground (Glowing Rarity Pillar + Floating Pixel Weapon + [E] Swap Pill!)
      const renderDrops = sim.droppedWeaponsByRoom[room.id];
      if (renderDrops && renderDrops.length > 0) {
        for (const dw of renderDrops) {
          const wDef = getFurryWeaponDef(dw.weaponId);
          const rMeta = RARITY_META[wDef.rarity];
          const bob = Math.sin(now * 0.005 + dw.x * 0.1) * 3;
          // Soft vertical rarity loot beam scaled by weapon tier (28 / 40 / 56 / 74 px)
          const beamH =
            wDef.rarity === 'legendary'
              ? 74
              : wDef.rarity === 'epic'
                ? 56
                : wDef.rarity === 'fine'
                  ? 40
                  : 28;
          ctx.save();
          try {
            ctx.fillStyle = rMeta.hex;
            ctx.globalAlpha = 0.18 + Math.sin(now * 0.006) * 0.06;
            ctx.fillRect(Math.round(dw.x - 6), Math.round(dw.y - beamH), 12, beamH);
            ctx.globalAlpha = 0.35;
            ctx.beginPath();
            ctx.ellipse(dw.x, dw.y - 2, 12, 4, 0, 0, Math.PI * 2);
            ctx.fill();
          } finally {
            ctx.restore();
          }

          // Render actual floating pixel weapon icon at ground spot!
          drawEquippedFurryWeapon(ctx, dw.x - 8, dw.y + 4 + bob, -0.35, wDef, now, 0, 0);

          if (Math.hypot(sim.px - dw.x, sim.py - 12 - dw.y) < 48) {
            const label = `[${interactKey}] 替换 [${rMeta.label}] ${wDef.name}${dw.forgeLv > 0 ? ` +${dw.forgeLv}` : ''}`;
            ctx.save();
            try {
              ctx.font = 'bold 10.5px "Microsoft YaHei", "PingFang SC", sans-serif';
              const tw = Math.ceil(measureTextWidthMemoized(ctx, label));
              const pw0 = tw + 16;
              bevelRect(ctx, Math.round(dw.x - pw0 / 2), Math.round(dw.y - 48 + bob), pw0, 19, '#0f172a', rMeta.hex);
              ctx.fillStyle = rMeta.hex;
              ctx.textAlign = 'center';
              ctx.fillText(label, Math.round(dw.x), Math.round(dw.y - 35 + bob));
            } finally {
              ctx.restore();
            }
          }
        }
      }

      // Hollow Knight / Dead Cells Architectural Doorway & Vertical Shaft Light Framing
      ctx.save();
      try {
        const pulseExit = 0.65 + 0.35 * Math.sin(now * 0.005);
        const bobExit = Math.sin(now * 0.006) * 2.5;
        ctx.font = 'bold 11px "Microsoft YaHei", monospace';
        ctx.textAlign = 'center';
        if (room.exits.right) {
          const ey = ((room.exits.right.minY ?? 520) + (room.exits.right.maxY ?? 620)) / 2;
          ctx.fillStyle = `rgba(125, 211, 252, ${(0.12 * pulseExit).toFixed(2)})`;
          ctx.fillRect(room.width - 28, (room.exits.right.minY ?? 520), 28, ((room.exits.right.maxY ?? 620) - (room.exits.right.minY ?? 520)));
          ctx.fillStyle = 'rgba(224, 242, 254, 0.92)';
          ctx.fillText('→', room.width - 14 + bobExit * 0.6, ey + 4);
        }
        if (room.exits.left) {
          const ey = ((room.exits.left.minY ?? 520) + (room.exits.left.maxY ?? 620)) / 2;
          ctx.fillStyle = `rgba(125, 211, 252, ${(0.12 * pulseExit).toFixed(2)})`;
          ctx.fillRect(0, (room.exits.left.minY ?? 520), 28, ((room.exits.left.maxY ?? 620) - (room.exits.left.minY ?? 520)));
          ctx.fillStyle = 'rgba(224, 242, 254, 0.92)';
          ctx.fillText('←', 14 - bobExit * 0.6, ey + 4);
        }
        if (room.exits.up) {
          const uMin = room.exits.up.minX ?? 580;
          const uMax = room.exits.up.maxX ?? 700;
          const ex = (uMin + uMax) / 2;
          // Soft sunlit shaft beam pouring down onto the guaranteed top landing deck!
          const beamGrad = getCachedExitBeamGrad(
            ctx,
            'up:128',
            0,
            128,
            'rgba(186, 230, 253, 0.28)',
            'rgba(186, 230, 253, 0)'
          );
          ctx.save();
          try {
            ctx.globalAlpha = pulseExit;
            ctx.fillStyle = beamGrad;
            ctx.fillRect(uMin + 4, 0, Math.max(20, uMax - uMin - 8), 124);
          } finally {
            ctx.restore();
          }
          // Glowing stone/lantern archway pillars framing ceiling opening
          rect(ctx, uMin - 4, 18, 6, 14, '#38bdf8');
          rect(ctx, uMax - 2, 18, 6, 14, '#38bdf8');
          ctx.fillStyle = '#090d16';
          ctx.fillText('▲ 向上通道', ex + 1, 41 - bobExit);
          ctx.fillStyle = '#e0f2fe';
          ctx.fillText('▲ 向上通道', ex, 40 - bobExit);
        }
        if (room.exits.down) {
          const dMin = room.exits.down.minX ?? 580;
          const dMax = room.exits.down.maxX ?? 700;
          const ex = (dMin + dMax) / 2;
          const pitGrad = getCachedExitBeamGrad(
            ctx,
            `down:${room.height}`,
            room.height - 76,
            room.height,
            'rgba(251, 191, 36, 0)',
            'rgba(251, 191, 36, 0.24)'
          );
          ctx.save();
          try {
            ctx.globalAlpha = pulseExit;
            ctx.fillStyle = pitGrad;
            ctx.fillRect(dMin + 4, room.height - 76, Math.max(20, dMax - dMin - 8), 76);
          } finally {
            ctx.restore();
          }
          // Stone lip lanterns flanking floor shaft opening
          rect(ctx, dMin - 6, room.height - 34, 6, 8, '#fbbf24');
          rect(ctx, dMax, room.height - 34, 6, 8, '#fbbf24');
          ctx.fillStyle = '#090d16';
          ctx.fillText('▼ 向下通道', ex + 1, room.height - 13 + bobExit);
          ctx.fillStyle = '#fef3c7';
          ctx.fillText('▼ 向下通道', ex, room.height - 14 + bobExit);
        }
      } finally {
        ctx.restore();
      }

      // Diverse Biome Enemies & Upgraded Stage Bosses (with punchy hit squash-pop + 1-2 frame impact flash!)
      for (const en of sim.enemies) {
        if (en.x < camX - 90 || en.x > camX + VIEW_W + 90) continue;
        const hitPopRem = sim.enemyHitPopMap.get(en.id) ?? 0;
        if (hitPopRem > 0) {
          const popDur = 145;
          const tNorm = Math.max(0, Math.min(1, 1 - hitPopRem / popDur));
          const ease = easeOutBack(tNorm);
          const sx = 1.24 + (1 - 1.24) * ease;
          const sy = 0.78 + (1 - 0.78) * ease;
          ctx.save();
          try {
            ctx.translate(Math.round(en.x), Math.round(en.y));
            ctx.scale(sx, sy);
            ctx.translate(-Math.round(en.x), -Math.round(en.y));
            drawEnemy(ctx, en, room.theme, now);
            // 1-2 frame crisp white impact flash (or eye-friendly soft amber tint when reduceFlash is on)
            if (hitPopRem > popDur - 62) {
              ctx.fillStyle = reduceFlashRef.current
                ? 'rgba(251, 191, 36, 0.42)'
                : 'rgba(255, 255, 255, 0.68)';
              ctx.fillRect(
                Math.round(en.x - en.w * 0.46),
                Math.round(en.y - en.h * 0.94),
                Math.round(en.w * 0.92),
                Math.round(en.h * 0.88)
              );
            }
          } finally {
            ctx.restore();
          }
        } else {
          drawEnemy(ctx, en, room.theme, now);
        }

        // Relic: Frost Ring icy cyan outline highlight while slowed!
        if ((en.frostRelicSlowMs ?? 0) > 0) {
          const fx = Math.round(en.x - en.w * 0.5 - 3);
          const fy = Math.round(en.y - en.h - 3);
          const fw = Math.round(en.w + 6);
          const fh = Math.round(en.h + 6);
          const shimmer = Math.floor(now / 110) % 2 === 0;
          const borderCol = shimmer ? '#22d3ee' : '#67e8f9';
          rect(ctx, fx, fy, fw, 2, borderCol);
          rect(ctx, fx, fy + fh - 2, fw, 2, borderCol);
          rect(ctx, fx, fy, 2, fh, borderCol);
          rect(ctx, fx + fw - 2, fy, 2, fh, borderCol);
          rect(ctx, fx - 1, fy - 1, 4, 2, '#ecfeff');
          rect(ctx, fx + fw - 3, fy - 1, 4, 2, '#ecfeff');
          rect(ctx, fx - 1, fy + fh - 1, 4, 2, '#67e8f9');
          rect(ctx, fx + fw - 3, fy + fh - 1, 4, 2, '#67e8f9');
        }

        if (sim.summonTargetId === en.id) {
          ctx.save();
          try {
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(en.x, en.y - en.h / 2, 16 + Math.sin(now / 90) * 2, 0, Math.PI * 2);
            ctx.stroke();
          } finally {
            ctx.restore();
          }
        }
      }

      for (const af of sim.afterimages) {
        drawSilhouetteAfterimage(ctx, af, charRef.current);
      }

      // Calamity Boss Arena Hazards (Laser Grids, Sweeping Gigabeams, Yharon Pillars, Dash Rails, Void Rifts)
      if (sim.bossHazards.length > 0) {
        drawBossArenaHazards(ctx, sim.bossHazards, now);
      }

      // Render Hired Wolf-Blade Mercenary Companion!
      if (sim.hiredMercenary) {
        const mc = sim.hiredMercenary;
        const mx = Math.round(mc.x);
        const my = Math.round(mc.y);
        ctx.save();
        try {
          ctx.translate(mx, my);
          if (mc.facing === -1) ctx.scale(-1, 1);
          const tailWag = Math.round(Math.sin(now / 120) * 2);
          // Fluffy wolf tail
          rect(ctx, -12, -12 + tailWag, 6, 4, '#64748b');
          rect(ctx, -14, -13 + tailWag, 4, 3, '#cbd5e1');
          // Armored body & red scarf
          rect(ctx, -6, -18, 12, 12, '#334155');
          rect(ctx, -5, -17, 10, 8, '#475569');
          rect(ctx, -6, -19, 12, 3, '#ef4444');
          rect(ctx, -10, -18, 5, 3, '#dc2626');
          // Legs
          rect(ctx, -5, -6, 4, 6, '#1e293b');
          rect(ctx, 1, -6, 4, 6, '#1e293b');
          // Wolf head & pointed ears
          rect(ctx, -6, -28, 12, 10, '#64748b');
          rect(ctx, -5, -32, 3, 4, '#475569');
          rect(ctx, 2, -32, 3, 4, '#475569');
          rect(ctx, -4, -31, 1, 2, '#fda4af');
          rect(ctx, 3, -31, 1, 2, '#fda4af');
          rect(ctx, -3, -24, 9, 5, '#cbd5e1');
          rect(ctx, 2, -26, 2, 2, '#38bdf8'); // bright eyes
          // Glowing blue claymore sword
          const swRot = mc.swingMs > 0 ? 0.9 : -0.35;
          ctx.save();
          try {
            ctx.translate(5, -14);
            ctx.rotate(swRot);
            rect(ctx, 0, -2, 16, 4, '#38bdf8');
            rect(ctx, 2, -1, 13, 2, '#e0f2fe');
            rect(ctx, -2, -4, 3, 8, '#facc15');
          } finally {
            ctx.restore();
          }
        } finally {
          ctx.restore();
        }
      }

      drawWorldPet(
        ctx,
        sim.petX,
        sim.petY,
        petRef.current,
        sim.benchSitting ? 'right' : sim.facing === 1 ? 'right' : 'left',
        sim.benchSitting ? 'sleeping' : 'idle',
        now
      );
      // Floating pixel 'z' sleep bubbles above the curled-up companion pet while resting at a bench!
      if (sim.benchSitting) {
        const zPhase = (now * 0.0014) % 1;
        const zx = Math.round(sim.petX + 6 + Math.sin(zPhase * Math.PI * 2) * 3);
        const zy = Math.round(sim.petY - 18 - zPhase * 16);
        ctx.save();
        try {
          ctx.globalAlpha = Math.sin(zPhase * Math.PI) * 0.9;
          ctx.fillStyle = '#fef3c7';
          ctx.font = 'bold 10px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('z', zx, zy);
        } finally {
          ctx.restore();
        }
      }

      for (const m of sim.minions) drawMinion(ctx, m, now);

      {
        const activeSynergyTop = activeSynergyProfilesRef.current[0] ?? null;
        const synergyOrbitCx = sim.benchSitting ? sim.benchX - 2 : sim.px;
        const synergyOrbitCy = sim.benchSitting ? sim.benchY - 20 : sim.py - 19;
        const drawSynergyResonanceMotes = (frontLayer: boolean) => {
          if (!activeSynergyTop) return;
          const moteCount = activeSynergyTop.tier === 4 ? 3 : 2;
          const rx = activeSynergyTop.tier === 4 ? 19 : 17;
          const ry = activeSynergyTop.tier === 4 ? 9 : 8;
          const angularSpeed = sim.benchSitting
            ? 0.0014
            : activeSynergyTop.tier === 4
              ? 0.0026
              : 0.0021;
          const baseAng = now * angularSpeed;
          const rf = reduceFlashRef.current;

          ctx.save();
          try {
            ctx.imageSmoothingEnabled = false;
            for (let mi = 0; mi < moteCount; mi++) {
              const ang = baseAng + (mi * Math.PI * 2) / moteCount;
              const sinA = Math.sin(ang);
              const isFront = sinA >= 0;
              if (isFront !== frontLayer) continue;

              const bob = Math.sin(now * 0.0042 + mi * 2.1) * 1.4;
              const mx = Math.round(synergyOrbitCx + Math.cos(ang) * rx);
              const my = Math.round(synergyOrbitCy + sinA * ry + bob);
              const twinkle = rf ? 1 : 0.88 + 0.12 * Math.sin(now * 0.009 + mi * 1.7);
              ctx.globalAlpha = (isFront ? 0.94 : 0.72) * twinkle;

              if (isFront) {
                // Crisp 3x3 integer-pixel diamond with 1px dark #09080f backing
                ctx.fillStyle = '#09080f';
                ctx.fillRect(mx - 2, my - 1, 5, 3);
                ctx.fillRect(mx - 1, my - 2, 3, 5);
                ctx.fillStyle = activeSynergyTop.primaryHex;
                ctx.fillRect(mx - 1, my, 3, 1);
                ctx.fillRect(mx, my - 1, 1, 3);
                ctx.fillStyle = activeSynergyTop.secondaryHex;
                ctx.fillRect(mx, my, 1, 1);
              } else {
                // Compact 2x2 integer-pixel back-arc mote with 1px dark #09080f backing
                ctx.fillStyle = '#09080f';
                ctx.fillRect(mx - 1, my, 4, 2);
                ctx.fillRect(mx, my - 1, 2, 4);
                ctx.fillStyle = activeSynergyTop.primaryHex;
                ctx.fillRect(mx, my, 2, 2);
                ctx.fillStyle = activeSynergyTop.secondaryHex;
                ctx.fillRect(mx, my, 1, 1);
              }
            }
          } finally {
            ctx.restore();
          }
        };

        drawSynergyResonanceMotes(false);

        const isInvuln = sim.invulnMs > 0;
        const isPhasing = sim.dashInvulnMs > 0;
        const drawPlayerAndCharge = () => {
          if (sim.benchSitting) {
            // Hollow Knight-style seated pose on the wrought-iron bench!
            const sitX = Math.round(sim.benchX - 2);
            const seatTopY = Math.round(sim.benchY - 13);
            const breathY = Math.sin(now * 0.0036) * 0.95;
            const pantsCol = charRef.current.pantsColor || '#334155';
            const furCol = charRef.current.hairColor || '#d97706';

            // Soft warm resting aura around the seated adventurer
            ctx.save();
            try {
              ctx.fillStyle = 'rgba(254, 240, 138, 0.14)';
              ctx.beginPath();
              ctx.ellipse(sitX, seatTopY - 14, 18, 22, 0, 0, Math.PI * 2);
              ctx.fill();
            } finally {
              ctx.restore();
            }

            // Weapon leaned peacefully against the right armrest of the bench!
            drawEquippedFurryWeapon(ctx, sim.benchX + 12, sim.benchY - 3, -1.26, curWeapon, now, 0, 0);

            // Calm seated bench rest (`sit_a` only — gentle idle-style breathing bob, no waving!)
            const sitPose = 'sit_a' as const;
            const drewNb3Sit =
              charRef.current.mode !== 'imageSprite' &&
              drawNb3ActionPose(ctx, resolvePlayerNb3ActionId(charRef.current), sitPose, sitX, Math.round(sim.benchY - 3), {
                facing: 'right',
                drawShadow: false,
                timeMs: now,
                characterConfig: charRef.current,
              });

            if (!drewNb3Sit) {
              // Fallback for custom imageSprite / loading: clipped torso + seated thighs
              ctx.save();
              try {
                ctx.beginPath();
                ctx.rect(sitX - 24, seatTopY - 48, 48, 46);
                ctx.clip();
                drawWorldCharacter(
                  ctx,
                  sitX,
                  seatTopY + 12 + breathY,
                  charRef.current,
                  'right',
                  false,
                  now
                );
              } finally {
                ctx.restore();
              }

              const swingFoot = Math.sin(now * 0.0028) * 1.1;
              rect(ctx, sitX - 4, seatTopY - 3, 10, 4, '#0f172a');
              rect(ctx, sitX - 3, seatTopY - 2, 8, 2, pantsCol);
              rect(ctx, sitX + 3, seatTopY, 5, 8, '#0f172a');
              rect(ctx, sitX + 4, seatTopY + 1, 3, 6, pantsCol);
              rect(ctx, sitX + 4, Math.round(seatTopY + 7 + swingFoot * 0.4), 6, 4, '#0f172a');
              rect(ctx, sitX + 5, Math.round(seatTopY + 8 + swingFoot * 0.4), 4, 2, furCol);
              rect(ctx, sitX - 6, seatTopY - 4, 13, 5, '#0f172a');
              rect(ctx, sitX - 5, seatTopY - 3, 11, 3, pantsCol);
              rect(ctx, sitX + 4, seatTopY - 1, 5, 9, '#0f172a');
              rect(ctx, sitX + 5, seatTopY, 3, 7, pantsCol);
              rect(ctx, sitX + 5, Math.round(seatTopY + 8 - swingFoot * 0.5), 7, 4, '#0f172a');
              rect(ctx, sitX + 6, Math.round(seatTopY + 9 - swingFoot * 0.5), 5, 2, '#f8fafc');
            }
            // Cozy bench seat edge rim shadow under thighs
            ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
            ctx.fillRect(sitX - 7, seatTopY + 1, 14, 2);
          } else {
            const hasSquash =
              Math.abs(sim.playerScaleX - 1) > 0.008 || Math.abs(sim.playerScaleY - 1) > 0.008;
            if (hasSquash) {
              ctx.save();
              try {
                ctx.translate(Math.round(sim.px), Math.round(sim.py));
                ctx.scale(sim.playerScaleX, sim.playerScaleY);
                ctx.translate(-Math.round(sim.px), -Math.round(sim.py));
                drawWorldCharacter(
                  ctx,
                  sim.px,
                  sim.py,
                  charRef.current,
                  sim.facing === 1 ? 'right' : 'left',
                  Math.abs(sim.vx) > 0.35 && sim.grounded,
                  now
                );
              } finally {
                ctx.restore();
              }
            } else {
              drawWorldCharacter(
                ctx,
                sim.px,
                sim.py,
                charRef.current,
                sim.facing === 1 ? 'right' : 'left',
                Math.abs(sim.vx) > 0.35 && sim.grounded,
                now
              );
            }
            let recoil = sim.weaponRecoilMs > 0 ? Math.min(3.5, sim.weaponRecoilMs / 25) : 0;
            let swingOffset = 0;
            if (sim.swingAnimMs > 0) {
              if (sim.meleeAnimKind === 'spin') {
                const p = 1 - Math.min(1, sim.swingAnimMs / 220);
                swingOffset = p * Math.PI * 2 * sim.swingDir;
              } else if (sim.meleeAnimKind === 'thrust') {
                const p = Math.sin((Math.min(200, sim.swingAnimMs) / 200) * Math.PI);
                recoil = -16 * p; // Lunges forward sharply like a piercing rapier/lance!
                swingOffset = 0.04 * sim.swingDir;
              } else if (sim.meleeAnimKind === 'overhead') {
                const p = 1 - Math.min(1, sim.swingAnimMs / 195);
                swingOffset = (-1.45 + p * 2.85) * sim.swingDir;
              } else {
                // Fluid continuous left-to-right (swingDir +1) / right-to-left (swingDir -1) sword sweep!
                const p = 1 - Math.min(1, sim.swingAnimMs / 165);
                swingOffset = (-1.52 + p * 2.95) * sim.swingDir;
              }
            }
            const renderQuirk = getWeaponQuirk(curWeapon);
            if (renderQuirk.kind === 'skateboardBoost') {
              drawRidingSkateboard(
                ctx,
                sim.px,
                sim.py,
                sim.vx,
                sim.grounded,
                sim.skateTurboActive,
                sim.skateKickflipMs,
                curWeapon.colorOuter,
                curWeapon.colorCore,
                now
              );
            }
            if (sim.isUmbrellaGliding && renderQuirk.kind === 'umbrellaGlide') {
              drawGlidingUmbrella(ctx, sim.px, sim.py, sim.vx, curWeapon, now);
            } else if (!(curWeapon.weaponShape === 'yoyo' && sim.activeYoyos.length > 0)) {
              drawEquippedFurryWeapon(ctx, sim.px, sim.py, sim.aimAngle, curWeapon, now, recoil, swingOffset);
              drawEquippedWeaponRarityAura(
                ctx,
                sim.px,
                sim.py,
                sim.aimAngle,
                curWeapon.rarity,
                curWeapon.weaponShape,
                now,
                recoil,
                swingOffset,
                sim.swingAnimMs > 0
              );
            }
            drawWeaponQuirkAura(
              ctx,
              sim.px,
              sim.py,
              renderQuirk.kind,
              {
                poiseActive: sim.swingAnimMs > 35 || sim.diveSlamActive,
                musicBoostMs: sim.musicBoostMs,
                broomHoverMs: sim.broomHoverMs,
                colorOuter: curWeapon.colorOuter,
                colorCore: curWeapon.colorCore,
              },
              now
            );
          }

          // Bow / Mage Hold-to-Charge Energy Orb & Circular Gauge VFX!
          if (sim.chargeActive && sim.chargeMs >= 110) {
            const chRatio = Math.min(1, (sim.chargeMs - 110) / Math.max(1, sim.chargeMaxMs - 110));
            const isMax = chRatio >= 0.99;
            const isBow = curWeapon.weaponShape === 'bow';
            const tipX = sim.px + Math.cos(sim.aimAngle) * (15 + chRatio * 3);
            const tipY = sim.py - 18 + Math.sin(sim.aimAngle) * (15 + chRatio * 3);
            const pulse = 1 + Math.sin(now * 0.025) * (isMax ? 0.22 : 0.1);

            ctx.save();
            try {
              // Glowing gathered energy core at bowstring / staff tip
              ctx.fillStyle = isMax ? '#fef08a' : curWeapon.colorOuter;
              ctx.globalAlpha = 0.35 + chRatio * 0.4;
              ctx.beginPath();
              ctx.arc(tipX, tipY, (4 + chRatio * 8.5) * pulse, 0, Math.PI * 2);
              ctx.fill();

              ctx.fillStyle = '#ffffff';
              ctx.globalAlpha = 0.85;
              ctx.beginPath();
              ctx.arc(tipX, tipY, (2 + chRatio * 3.5) * pulse, 0, Math.PI * 2);
              ctx.fill();

              // Rotating arcane rune ring (Mage) or taut energy focus ring (Bow)
              ctx.strokeStyle = isMax ? '#facc15' : curWeapon.colorCore;
              ctx.lineWidth = isMax ? 2.2 : 1.5;
              ctx.globalAlpha = 0.78;
              ctx.beginPath();
              if (isBow) {
                // Aiming bow-draw twin converging brackets
                const brR = 16 - chRatio * 7;
                ctx.arc(tipX, tipY, brR, sim.aimAngle - 0.9, sim.aimAngle + 0.9);
              } else {
                // Spinning arcane circle around mage staff tip
                const rot = now * 0.008;
                ctx.arc(tipX, tipY, 10 + chRatio * 7, rot, rot + Math.PI * 1.5);
              }
              ctx.stroke();

              // Compact pixel Charge Bar right under the player's feet!
              const barW = 30;
              const barX = Math.round(sim.px - barW / 2);
              const barY = Math.round(sim.py + 5);
              rect(ctx, barX - 1, barY - 1, barW + 2, 5, '#090d16');
              rect(ctx, barX, barY, barW, 3, '#1e293b');
              rect(
                ctx,
                barX,
                barY,
                Math.max(2, Math.round(barW * chRatio)),
                3,
                isMax ? '#facc15' : curWeapon.colorOuter
              );
              if (isMax) {
                rect(ctx, barX, barY, barW, 1, '#ffffff');
              }
            } finally {
              ctx.restore();
            }
          }
        };

        const renderWithPhasing = () => {
          if (isPhasing) {
            ctx.save();
            try {
              ctx.globalAlpha = 0.62;
              ctx.strokeStyle = '#38bdf8';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.ellipse(sim.px, sim.py - 17, 15, 20, 0, 0, Math.PI * 2);
              ctx.stroke();
              drawPlayerAndCharge();
            } finally {
              ctx.restore();
            }
          } else {
            drawPlayerAndCharge();
          }
        };

        if (isInvuln) {
          ctx.save();
          try {
            // Crisp 1px white/cyan readability outline while invulnerable so player never disappears in bullet hell
            ctx.strokeStyle = Math.floor(now / 60) % 2 === 0 ? '#ffffff' : '#38bdf8';
            ctx.lineWidth = 1;
            ctx.globalAlpha = 0.9;
            ctx.beginPath();
            ctx.ellipse(Math.round(sim.px), Math.round(sim.py - 18), 13, 18, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalAlpha = Math.floor(now / 60) % 2 === 0 ? 1 : 0.42;
            renderWithPhasing();
          } finally {
            ctx.restore();
          }
        } else {
          renderWithPhasing();
        }

        drawSynergyResonanceMotes(true);

        // Subtle crisp gold-cyan primed counter glint while Perfect Dodge +25% buff is active!
        if (sim.perfectDodgeCounterMs > 0) {
          ctx.save();
          try {
            const cAlpha = reduceFlashRef.current ? 0.45 : 0.85;
            ctx.globalAlpha = cAlpha * Math.min(1, sim.perfectDodgeCounterMs / 350);
            for (let ci = 0; ci < 2; ci++) {
              const cAng = now * 0.008 + ci * Math.PI;
              const gx = Math.round(sim.px + Math.cos(cAng) * 18);
              const gy = Math.round(sim.py - 20 + Math.sin(cAng) * 8);
              ctx.fillStyle = ci === 0 ? '#fbbf24' : '#7dd3fc';
              ctx.fillRect(gx - 2, gy - 1, 4, 2);
              ctx.fillRect(gx - 1, gy - 2, 2, 4);
            }
          } finally {
            ctx.restore();
          }
        }

        // When celebrating in 3-6 Victory Hall, draw the radiant golden Champion Trophy held high overhead!
        if (sim.trophyLifted) {
          const liftBob = Math.sin(now * 0.008) * 2.5;
          drawHeldVictoryTrophy(ctx, sim.px, sim.py - 46 + liftBob, now, 1.18);
        }
      }

      for (const cs of sim.castSigils) drawCastSigilVfx(ctx, cs, now);
      if (sim.grapplingHook && sim.grapplingHook.active) {
        drawGrapplingHook(ctx, sim.px, sim.py, sim.grapplingHook, now);
      }
      for (const sh of sim.boomerangShields) drawBoomerangShield(ctx, sh, now);
      for (const fl of sim.cameraFlashCones) drawCameraFlashCone(ctx, fl, now);
      // During active Boss fights, composite friendly slashes/projectiles/lasers at 0.78 alpha so enemy bullets pop!
      const hasFriendlyCombatVfx =
        sim.slashEffects.length > 0 ||
        sim.whipLashes.length > 0 ||
        sim.whipTags.length > 0 ||
        sim.projectiles.length > 0 ||
        sim.meowCats.length > 0 ||
        sim.fallingStars.length > 0 ||
        sim.blackHoles.length > 0 ||
        sim.zenithSwords.length > 0 ||
        sim.activeYoyos.length > 0 ||
        sim.prismLasers.length > 0 ||
        sim.chainLightnings.length > 0 ||
        sim.activeChannelLightning !== null ||
        sim.chainTipCrackling !== null;
      let fxCtx: CanvasRenderingContext2D = ctx;
      let usingBossFriendlyLayer = false;
      if (activeBoss && hasFriendlyCombatVfx) {
        let off = bossFriendlyVfxCanvasRef.current;
        if (!off) {
          off = document.createElement('canvas');
          bossFriendlyVfxCanvasRef.current = off;
        }
        if (off.width !== canvas.width || off.height !== canvas.height) {
          off.width = canvas.width;
          off.height = canvas.height;
        }
        if (off.width > 0 && off.height > 0) {
          const offCtx = off.getContext('2d');
          if (offCtx) {
            offCtx.setTransform(1, 0, 0, 1, 0, 0);
            offCtx.clearRect(0, 0, off.width, off.height);
            offCtx.setTransform(2, 0, 0, 2, 0, 0);
            offCtx.imageSmoothingEnabled = false;
            offCtx.translate(-camX, -camY);
            fxCtx = offCtx;
            usingBossFriendlyLayer = true;
          }
        }
      }

      for (const se of sim.slashEffects) {
        drawWeaponSlashVfx(fxCtx, se, now);
        const seLifeRatio = Math.max(0, se.life / Math.max(1, se.maxLife));
        // Wave 13: 3rd-Hit Finisher gold-crimson boosted slash arc accent (strictly respects reduceFlash!)
        if (se.comboStep === 2) {
          fxCtx.save();
          try {
            const finAlpha = reduceFlashRef.current ? seLifeRatio * 0.52 : Math.min(1, seLifeRatio * 1.15);
            const finDir = se.flipDir ?? 1;
            const arcSpan = 1.42;
            const finR = Math.max(36, se.radius * 1.06);
            fxCtx.translate(Math.round(se.x), Math.round(se.y));
            fxCtx.rotate(se.angle);
            fxCtx.lineCap = 'butt';
            fxCtx.globalAlpha = finAlpha * 0.85;
            fxCtx.strokeStyle = '#f43f5e';
            fxCtx.lineWidth = Math.max(2, Math.round(7 * seLifeRatio));
            fxCtx.beginPath();
            fxCtx.arc(0, 0, finR, -arcSpan * finDir, arcSpan * finDir, finDir < 0);
            fxCtx.stroke();
            fxCtx.globalAlpha = finAlpha;
            fxCtx.strokeStyle = '#fbbf24';
            fxCtx.lineWidth = Math.max(1, Math.round(3.5 * seLifeRatio));
            fxCtx.beginPath();
            fxCtx.arc(0, 0, Math.max(20, finR - 4), -arcSpan * 0.88 * finDir, arcSpan * 0.88 * finDir, finDir < 0);
            fxCtx.stroke();
          } finally {
            fxCtx.restore();
          }
        }
        if (se.slashMotif) {
          drawWarriorSlashMotif(
            fxCtx,
            se.x,
            se.y,
            se.angle,
            Math.max(30, se.radius * 0.85),
            seLifeRatio,
            se.slashMotif,
            se.colorOuter,
            se.colorCore,
            Boolean(se.rainbow),
            se.flipDir ?? 1,
            now
          );
        }
        if (se.weaponId) {
          const seWeaponDef = getFurryWeaponDef(se.weaponId as FurryWeaponId);
          if (seWeaponDef && seWeaponDef.rarity !== 'common') {
            drawSlashRarityEscalation(
              fxCtx,
              se.x,
              se.y,
              se.angle,
              Math.max(30, se.radius * 0.85),
              seLifeRatio,
              seWeaponDef.rarity,
              se.flipDir ?? 1,
              now
            );
          }
        }
      }
      for (const wl of sim.whipLashes) drawWhipLashVfx(fxCtx, wl, now);
      for (const wt of sim.whipTags) drawWhipTagVfx(fxCtx, wt);
      for (const p of sim.projectiles) {
        if (p.kind === 'yoyoOrb') {
          drawYoyoTether(
            fxCtx,
            sim.px + sim.facing * 8,
            sim.py - 18,
            p.x,
            p.y,
            p.colorCore,
            p.colorOuter,
            now
          );
        }
        drawProjectile(fxCtx, p, now);
      }
      for (const cat of sim.meowCats) drawMeowCat(fxCtx, cat, now);
      for (const star of sim.fallingStars) drawFallingStar(fxCtx, star, now);
      for (const bh of sim.blackHoles) drawBlackHole(fxCtx, bh, now);
      for (const sw of sim.zenithSwords) drawZenithSword(fxCtx, sw, now);
      // Render Dedicated Terraria + Trick-Combo Tethered Yo-Yos (Live String + Ribbon + High-RPM Orb!)
      for (const yo of sim.activeYoyos) {
        const handX = sim.px + sim.facing * 7;
        const handY = sim.py - 18;
        drawYoyoTether(fxCtx, handX, handY, yo.x, yo.y, yo.colorCore, yo.colorOuter, now);
        // Glowing circular trick trail
        if (yo.trail.length > 1) {
          fxCtx.save();
          try {
            fxCtx.lineCap = 'round';
            for (let i = 1; i < yo.trail.length; i++) {
              const frac = i / yo.trail.length;
              fxCtx.strokeStyle = yo.rainbow
                ? RAINBOW_COLORS[(Math.floor(now / 50) + i) % RAINBOW_COLORS.length]
                : yo.colorOuter;
              fxCtx.globalAlpha = frac * 0.55;
              fxCtx.lineWidth = 2 + frac * 4;
              fxCtx.beginPath();
              fxCtx.moveTo(yo.trail[i - 1].x, yo.trail[i - 1].y);
              fxCtx.lineTo(yo.trail[i].x, yo.trail[i].y);
              fxCtx.stroke();
            }
          } finally {
            fxCtx.restore();
          }
        }
        // High-RPM spinning yo-yo body with starburst spokes & bearing sheen
        fxCtx.save();
        try {
          fxCtx.translate(Math.round(yo.x), Math.round(yo.y));
          fxCtx.rotate(now * 0.045 * yo.orbitDir);
          const colO = yo.rainbow
            ? RAINBOW_COLORS[Math.floor(now / 45) % RAINBOW_COLORS.length]
            : yo.colorOuter;
          fxCtx.fillStyle = colO;
          fxCtx.globalAlpha = 0.34;
          fxCtx.beginPath();
          fxCtx.arc(0, 0, yo.radius + 3, 0, Math.PI * 2);
          fxCtx.fill();
          fxCtx.globalAlpha = 1;
          fxCtx.fillStyle = '#0f172a';
          fxCtx.beginPath();
          fxCtx.arc(0, 0, yo.radius * 0.72, 0, Math.PI * 2);
          fxCtx.fill();
          fxCtx.fillStyle = colO;
          fxCtx.beginPath();
          fxCtx.arc(0, 0, yo.radius * 0.6, 0, Math.PI * 2);
          fxCtx.fill();
          fxCtx.fillStyle = yo.colorCore;
          fxCtx.fillRect(-yo.radius * 0.52, -1.5, yo.radius * 1.04, 3);
          fxCtx.fillRect(-1.5, -yo.radius * 0.52, 3, yo.radius * 1.04);
          fxCtx.fillStyle = '#ffffff';
          fxCtx.fillRect(-2.5, -2.5, 5, 5);
        } finally {
          fxCtx.restore();
        }
      }
      for (const laser of sim.prismLasers) drawPrismLaser(fxCtx, laser, now);
      for (const cl of sim.chainLightnings) drawChainLightning(fxCtx, cl, now);
      if (sim.activeChannelLightning) {
        drawChainLightning(fxCtx, sim.activeChannelLightning, now);
      }
      if (sim.chainTipCrackling) {
        const tc = sim.chainTipCrackling;
        const pulse = 1 + Math.sin(now * 0.032) * 0.2;
        const seed = Math.floor(now / 42);
        fxCtx.save();
        try {
          // Glowing Tesla-coil energy halo around the staff crystal tip!
          fxCtx.fillStyle = tc.colorOuter;
          fxCtx.globalAlpha = 0.36;
          fxCtx.beginPath();
          fxCtx.arc(tc.x, tc.y, 11 * pulse, 0, Math.PI * 2);
          fxCtx.fill();

          // 4 short dancing jagged electric mini-arcs snapping around the tip!
          fxCtx.lineCap = 'round';
          fxCtx.lineJoin = 'round';
          for (let a = 0; a < 4; a++) {
            const baseAng = (a * Math.PI) / 2 + Math.sin(seed * 2.3 + a * 1.9) * 0.7;
            const rMid = 6 + ((seed + a * 3) % 4);
            const rEnd = 11 + ((seed * 2 + a * 5) % 6);
            const angMid = baseAng + Math.cos(seed * 3.1 + a) * 0.45;
            const angEnd = baseAng + Math.sin(seed * 1.7 + a * 2.3) * 0.55;
            const mx = tc.x + Math.cos(angMid) * rMid;
            const my = tc.y + Math.sin(angMid) * rMid;
            const ex = tc.x + Math.cos(angEnd) * rEnd;
            const ey = tc.y + Math.sin(angEnd) * rEnd;

            fxCtx.strokeStyle = tc.colorOuter;
            fxCtx.globalAlpha = 0.85;
            fxCtx.lineWidth = 2.6;
            fxCtx.beginPath();
            fxCtx.moveTo(tc.x, tc.y);
            fxCtx.lineTo(mx, my);
            fxCtx.lineTo(ex, ey);
            fxCtx.stroke();

            fxCtx.strokeStyle = '#ffffff';
            fxCtx.globalAlpha = 0.95;
            fxCtx.lineWidth = 1.1;
            fxCtx.stroke();
          }
          // Bright sparkling pixel core at tip
          fxCtx.fillStyle = '#ffffff';
          fxCtx.globalAlpha = 0.95;
          fxCtx.beginPath();
          fxCtx.arc(tc.x, tc.y, 3.2 * pulse, 0, Math.PI * 2);
          fxCtx.fill();
        } finally {
          fxCtx.restore();
        }
      }
      if (usingBossFriendlyLayer) {
        const off = bossFriendlyVfxCanvasRef.current;
        if (off && off.width > 0 && off.height > 0) {
          ctx.save();
          try {
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.globalAlpha = 0.78;
            ctx.drawImage(off, 0, 0);
          } finally {
            ctx.restore();
          }
        }
      }
      for (const mf of sim.muzzleFlashes) drawMuzzleFlash(ctx, mf);

      for (const r of sim.shockRings) {
        ctx.save();
        try {
          ctx.globalAlpha = Math.max(0, r.life / r.maxLife) * 0.85;
          ctx.strokeStyle = r.color;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
          ctx.stroke();
        } finally {
          ctx.restore();
        }
      }
      // Wave 13 + Round 22: Perfect Dash Dodge cyan-gold stepped pixel spark rings + golden cardinal diamonds (ZERO shadowBlur!)
      if (sim.perfectDodgeRings.length > 0) {
        ctx.save();
        try {
          const rf = reduceFlashRef.current;
          for (const dr of sim.perfectDodgeRings) {
            const t = Math.max(0, dr.life / Math.max(1, dr.maxLife));
            const cx = Math.round(dr.x);
            const cy = Math.round(dr.y);
            const steps = 24;
            const pxSz = t > 0.45 ? 3 : 2;
            const halfPx = pxSz >> 1;
            ctx.globalAlpha = (rf ? 0.52 : 0.94) * Math.min(1, t * 1.25);
            for (let i = 0; i < steps; i++) {
              const ang = (i / steps) * Math.PI * 2;
              const rx = Math.round(cx + Math.cos(ang) * dr.r);
              const ry = Math.round(cy + Math.sin(ang) * dr.r);
              ctx.fillStyle =
                i % 3 === 0
                  ? rf
                    ? '#eab308'
                    : '#fde047'
                  : i % 2 === 0
                  ? '#38bdf8'
                  : rf
                  ? '#7dd3fc'
                  : '#e0f2fe';
              ctx.fillRect(rx - halfPx, ry - halfPx, pxSz, pxSz);
            }
            // 4 crisp cardinal golden pixel diamonds
            const dR = dr.r * 1.08;
            ctx.fillStyle = rf ? '#facc15' : '#fef08a';
            for (let c = 0; c < 4; c++) {
              const ca = (c * Math.PI) / 2;
              const dx = Math.round(cx + Math.cos(ca) * dR);
              const dy = Math.round(cy + Math.sin(ca) * dR);
              ctx.fillRect(dx - 2, dy - 1, 4, 2);
              ctx.fillRect(dx - 1, dy - 2, 2, 4);
            }
            // 4 diagonal cyan spark pixels
            if (t > 0.25) {
              const gR = dr.r * 0.84;
              ctx.fillStyle = rf ? '#38bdf8' : '#7dd3fc';
              for (let c = 0; c < 4; c++) {
                const ca = Math.PI * 0.25 + (c * Math.PI) / 2;
                const gx = Math.round(cx + Math.cos(ca) * gR);
                const gy = Math.round(cy + Math.sin(ca) * gR);
                ctx.fillRect(gx - 1, gy - 1, 2, 2);
              }
            }
          }
        } finally {
          ctx.restore();
        }
      }
      // Sharp Pixel Impact Ring Flash for Parry (斩弹/格挡), Pogo Bounce (弹刀), Secret Wall & Crit Starburst contact frames (ZERO shadowBlur!)
      if (sim.impactFlashRings.length > 0) {
        ctx.save();
        try {
          const rf = reduceFlashRef.current;
          for (const ir of sim.impactFlashRings) {
            const t = Math.max(0, ir.life / Math.max(1, ir.maxLife));
            const cx = Math.round(ir.x);
            const cy = Math.round(ir.y);
            if (ir.kind === 'crit') {
              // Sharp golden 4-point pixel diamond starburst on crit contact frame
              const starReach = Math.max(6, Math.round(ir.r * 1.32));
              const midReach = Math.max(4, Math.round(starReach * 0.62));
              const coreReach = Math.max(2, Math.round(starReach * 0.3));
              const fade = Math.min(1, t * 1.4);

              const ringSteps = 16;
              const ringPx = t > 0.5 ? 2 : 1;
              const ringHalf = ringPx >> 1;
              ctx.globalAlpha = (rf ? 0.42 : 0.82) * fade;
              for (let i = 0; i < ringSteps; i++) {
                const ang = (i / ringSteps) * Math.PI * 2;
                const rx = Math.round(cx + Math.cos(ang) * ir.r);
                const ry = Math.round(cy + Math.sin(ang) * ir.r);
                ctx.fillStyle = i % 2 === 0 ? ir.color : rf ? '#eab308' : ir.coreColor;
                ctx.fillRect(rx - ringHalf, ry - ringHalf, ringPx, ringPx);
              }

              // 4-point tapering golden pixel starburst rays (integer fillRect only)
              ctx.globalAlpha = (rf ? 0.52 : 0.96) * fade;
              ctx.fillStyle = rf ? '#eab308' : '#f59e0b';
              ctx.fillRect(cx - starReach, cy - 1, starReach * 2, 2);
              ctx.fillRect(cx - 1, cy - starReach, 2, starReach * 2);

              ctx.fillStyle = ir.color;
              ctx.fillRect(cx - midReach, cy - 2, midReach * 2, 4);
              ctx.fillRect(cx - 2, cy - midReach, 4, midReach * 2);

              const sh = Math.max(3, Math.round(coreReach * 0.9));
              ctx.fillRect(cx - sh, cy - sh, sh * 2, sh * 2);

              if (t > 0.35) {
                ctx.globalAlpha = (rf ? 0.45 : 0.98) * Math.min(1, (t - 0.35) * 2.1);
                ctx.fillStyle = rf ? '#fde047' : ir.coreColor;
                ctx.fillRect(cx - coreReach, cy - 1, coreReach * 2, 2);
                ctx.fillRect(cx - 1, cy - coreReach, 2, coreReach * 2);
                if (!rf && t > 0.6) {
                  ctx.fillStyle = '#ffffff';
                  ctx.fillRect(cx - 2, cy - 2, 4, 4);
                }
              }

              // Cardinal starburst tips + 4 diagonal golden pixel glints
              ctx.globalAlpha = (rf ? 0.45 : 0.9) * t;
              ctx.fillStyle = rf ? ir.color : ir.coreColor;
              const tipD = starReach + 2;
              ctx.fillRect(cx - tipD - 1, cy - 1, 2, 2);
              ctx.fillRect(cx + tipD - 1, cy - 1, 2, 2);
              ctx.fillRect(cx - 1, cy - tipD - 1, 2, 2);
              ctx.fillRect(cx - 1, cy + tipD - 1, 2, 2);

              const diagR = Math.round(ir.r * 0.68);
              ctx.fillStyle = ir.color;
              ctx.fillRect(cx - diagR - 1, cy - diagR - 1, 2, 2);
              ctx.fillRect(cx + diagR - 1, cy - diagR - 1, 2, 2);
              ctx.fillRect(cx - diagR - 1, cy + diagR - 1, 2, 2);
              ctx.fillRect(cx + diagR - 1, cy + diagR - 1, 2, 2);
              continue;
            }
            const steps = 20;
            const pxSz = t > 0.5 ? 3 : 2;
            ctx.globalAlpha = (rf ? 0.55 : 0.96) * Math.min(1, t * 1.35);
            // Stepped pixel outer ring
            for (let i = 0; i < steps; i++) {
              const ang = (i / steps) * Math.PI * 2;
              const rx = Math.round(cx + Math.cos(ang) * ir.r);
              const ry = Math.round(cy + Math.sin(ang) * ir.r);
              ctx.fillStyle = i % 2 === 0 ? ir.color : rf ? ir.color : ir.coreColor;
              ctx.fillRect(rx - Math.floor(pxSz / 2), ry - Math.floor(pxSz / 2), pxSz, pxSz);
            }
            // Contact-frame bright inner pixel flash (first 35% of ring life)
            if (t > 0.65 && !rf) {
              const coreR = Math.max(3, Math.round(ir.r * 0.48));
              ctx.globalAlpha = (t - 0.65) * 2.4;
              ctx.fillStyle = ir.coreColor;
              ctx.fillRect(cx - coreR, cy - 1, coreR * 2, 2);
              ctx.fillRect(cx - 1, cy - coreR, 2, coreR * 2);
            }
            // 4 directional pixel diamond spikes (+ for parry, × for pogo, 8-point golden starburst for secret wall!)
            const spikeOffset = ir.kind === 'pogo' ? Math.PI * 0.25 : 0;
            const spikeCount = ir.kind === 'secret' ? 8 : 4;
            const sR = ir.r * (ir.kind === 'secret' ? 1.16 : 1.12);
            ctx.globalAlpha = (rf ? 0.5 : 0.92) * t;
            ctx.fillStyle = rf ? ir.color : ir.coreColor;
            for (let s = 0; s < spikeCount; s++) {
              const sa = spikeOffset + (s * Math.PI * 2) / spikeCount;
              const sx = Math.round(cx + Math.cos(sa) * sR);
              const sy = Math.round(cy + Math.sin(sa) * sR);
              ctx.fillRect(sx - 2, sy - 1, 4, 2);
              ctx.fillRect(sx - 1, sy - 2, 2, 4);
            }
            if (ir.kind === 'secret' && t > 0.2) {
              const innerR = Math.max(4, Math.round(ir.r * 0.62));
              ctx.globalAlpha = (rf ? 0.35 : 0.72) * t;
              ctx.fillStyle = ir.color;
              for (let i = 0; i < 12; i++) {
                const ang = (i / 12) * Math.PI * 2 + (1 - t) * 0.55;
                const rx = Math.round(cx + Math.cos(ang) * innerR);
                const ry = Math.round(cy + Math.sin(ang) * innerR);
                ctx.fillRect(rx - 1, ry - 1, 2, 2);
              }
            }
          }
        } finally {
          ctx.restore();
        }
      }
      // Wave 13: Boss P2/P3 Phase Transition & Boss Kill Slow-Mo stepped pixel shockwaves (strictly respects reduceFlash!)
      if (sim.bossShockwaves.length > 0) {
        ctx.save();
        try {
          const rf = reduceFlashRef.current;
          for (const bs of sim.bossShockwaves) {
            const t = Math.max(0, bs.life / Math.max(1, bs.maxLife));
            if (rf) {
              // Reduced-flash mode: subtle soft amber outline ring only, zero bright white flash!
              ctx.globalAlpha = 0.42 * t;
              const steps = 32;
              for (let i = 0; i < steps; i++) {
                const ang = (i / steps) * Math.PI * 2;
                const rx = Math.round(bs.x + Math.cos(ang) * bs.r);
                const ry = Math.round(bs.y + Math.sin(ang) * bs.r);
                ctx.fillStyle = '#d97706';
                ctx.fillRect(rx - 1, ry - 1, 2, 2);
              }
            } else {
              const steps = 40;
              const pxSz = Math.max(2, Math.round(bs.width * (0.55 + t * 0.45)));
              ctx.globalAlpha = Math.min(1, t * 1.2);
              for (let i = 0; i < steps; i++) {
                const ang = (i / steps) * Math.PI * 2;
                const oct = 1 + 0.045 * Math.cos(ang * 8);
                const rx = Math.round(bs.x + Math.cos(ang) * bs.r * oct);
                const ry = Math.round(bs.y + Math.sin(ang) * bs.r * oct);
                ctx.fillStyle = i % 3 === 0 ? '#ffffff' : bs.color;
                ctx.fillRect(rx - Math.floor(pxSz / 2), ry - Math.floor(pxSz / 2), pxSz, pxSz);
              }
              // Inner crisp pixel diamond ring accent
              const innerR = bs.r * 0.72;
              ctx.globalAlpha = Math.min(0.85, t);
              ctx.fillStyle = bs.color;
              for (let d = 0; d < 8; d++) {
                const da = (d * Math.PI) / 4;
                const ix = Math.round(bs.x + Math.cos(da) * innerR);
                const iy = Math.round(bs.y + Math.sin(da) * innerR);
                ctx.fillRect(ix - 2, iy - 1, 4, 2);
                ctx.fillRect(ix - 1, iy - 2, 2, 4);
              }
            }
          }
        } finally {
          ctx.restore();
        }
      }
      // Expanding 3-tier Stepped Pixel Shockwave Ring + Flying Pixel Embers for Boss P2/P3 Transitions (ZERO shadowBlur!)
      if (phaseShockwaveRef.current.length > 0) {
        ctx.save();
        try {
          for (const sw of phaseShockwaveRef.current) {
            const isP3 = sw.phase === 3;
            const tiers = [
              { delay: 0, span: 580, rMult: 1.0, pxSize: 4, colA: isP3 ? '#ef4444' : '#f43f5e', colB: isP3 ? '#facc15' : '#d946ef', steps: 40 },
              { delay: 85, span: 520, rMult: 0.78, pxSize: 3, colA: isP3 ? '#facc15' : '#e879f9', colB: isP3 ? '#fef08a' : '#fda4af', steps: 32 },
              { delay: 165, span: 450, rMult: 0.56, pxSize: 2, colA: '#ffffff', colB: isP3 ? '#fef08a' : '#fbcfe8', steps: 24 },
            ];
            for (const tr of tiers) {
              const localMs = sw.elapsedMs - tr.delay;
              if (localMs <= 0 || localMs >= tr.span) continue;
              const prog = localMs / tr.span;
              const eased = 1 - Math.pow(1 - prog, 2.4);
              const ringR = 14 + sw.maxRadius * tr.rMult * eased;
              const alpha = Math.max(0, Math.min(1, (1 - prog) * 1.15));
              ctx.globalAlpha = alpha;
              for (let i = 0; i < tr.steps; i++) {
                const ang = (i / tr.steps) * Math.PI * 2;
                // Crisp octagonal-circular pixel ring modulation
                const octMod = 1 + 0.055 * Math.cos(ang * 8);
                const rx = Math.round(sw.x + Math.cos(ang) * ringR * octMod);
                const ry = Math.round(sw.y + Math.sin(ang) * ringR * octMod);
                ctx.fillStyle = i % 2 === 0 ? tr.colA : tr.colB;
                ctx.fillRect(rx - Math.floor(tr.pxSize / 2), ry - Math.floor(tr.pxSize / 2), tr.pxSize, tr.pxSize);
              }
            }
            // Flying pixel embers radiating from boss center
            const emberProg = Math.min(1, sw.elapsedMs / sw.durationMs);
            ctx.globalAlpha = Math.max(0, (1 - emberProg) * 1.1);
            for (const em of sw.embers) {
              const d = 10 + sw.elapsedMs * em.speed * (1 - emberProg * 0.35);
              const ex = Math.round(sw.x + Math.cos(em.angle) * d);
              const ey = Math.round(sw.y + Math.sin(em.angle) * d - sw.elapsedMs * em.lift);
              ctx.fillStyle = em.color;
              ctx.fillRect(ex - 1, ey - 1, em.size, em.size);
            }
          }
        } finally {
          ctx.restore();
        }
      }
      for (const st of sim.hitStars) {
        const sT = st.life / st.maxLife;
        ctx.save();
        try {
          ctx.globalAlpha = sT;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3 * sT;
          const sz = 16 * (1.2 - sT * 0.4);
          ctx.beginPath();
          ctx.moveTo(st.x - sz, st.y - sz);
          ctx.lineTo(st.x + sz, st.y + sz);
          ctx.moveTo(st.x + sz, st.y - sz);
          ctx.lineTo(st.x - sz, st.y + sz);
          ctx.stroke();
        } finally {
          ctx.restore();
        }
      }
      // Eye-friendly Localized Kill / Crit Radial Soft Flash (fixed radius around enemy, NEVER full-screen!)
      for (const lf of sim.localFlashes) {
        const t = Math.max(0, lf.life / lf.maxLife);
        const r = lf.radius * (1.12 - t * 0.28);
        if (r <= 0.5 || t <= 0.005) continue;
        ctx.save();
        try {
          ctx.globalAlpha = t * 0.78;
          const flashSprite = getLocalFlashSprite(lf.color);
          if (flashSprite && flashSprite.width > 0 && flashSprite.height > 0) {
            ctx.drawImage(flashSprite, lf.x - r, lf.y - r, r * 2, r * 2);
          } else {
            ctx.fillStyle = lf.color;
            ctx.beginPath();
            ctx.arc(lf.x, lf.y, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = t * 0.56;
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(lf.x, lf.y, r * 0.45, 0, Math.PI * 2);
            ctx.fill();
          }
        } finally {
          ctx.restore();
        }
      }

      // 18 Bespoke Non-Reskin Weapon Hit Impact Bursts!
      for (const ib of sim.impactBursts) {
        drawWeaponImpactBurst(ctx, ib, now);
      }

      // Pixelfx Kinetic Movement & Combat VFX (Dash Cone, Double-Jump Wings, Jump/Land Smoke, Explosions, Magic Nova, Crit Flash)
      for (const pfx of sim.pixelfxEffects) {
        drawPixelfxEffect(ctx, pfx, now);
      }
      // Procedural 16-bit PixelFx Engine VFX (world-space, rendered inside camera transform right above sprites!)
      pixelFxRef.current.render(ctx, 0, 0, 1);
      // Dedicated World Interaction Animations (Bench, Fountain, Blacksmith, Tavern, Mercenary, Statue, Gacha, Chest, Pedestal, Soul Focus, Checkpoint)
      for (const ia of sim.interactAnims) {
        drawInteractionAnim(ctx, ia, now);
      }

      // Razor-sharp Dead Cells Diagonal Impact Slash Lines!
      for (const il of sim.impactLines) {
        const t = Math.max(0, il.life / il.maxLife);
        const half = (il.len * (1.15 - t * 0.35)) / 2;
        const dx = Math.cos(il.angle) * half;
        const dy = Math.sin(il.angle) * half;
        ctx.save();
        try {
          ctx.globalAlpha = Math.min(1, t * 1.4);
          ctx.strokeStyle = il.color;
          ctx.lineWidth = il.width * 2 * t;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(il.x - dx, il.y - dy);
          ctx.lineTo(il.x + dx, il.y + dy);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = Math.max(1, il.width * t);
          ctx.stroke();
        } finally {
          ctx.restore();
        }
      }
      for (const orb of sim.soulOrbs) {
        rect(ctx, orb.x - 3, orb.y - 3, 6, 6, '#e0f2fe');
        rect(ctx, orb.x - 1, orb.y - 1, 2, 2, '#ffffff');
      }
      for (const gc of sim.goldCoins) {
        const spinW = Math.max(2, Math.round(Math.abs(Math.cos(now * 0.012 + gc.x)) * 6));
        rect(ctx, Math.round(gc.x - spinW / 2) - 1, Math.round(gc.y - 4), spinW + 2, 8, '#713f12');
        rect(ctx, Math.round(gc.x - spinW / 2), Math.round(gc.y - 3), spinW, 6, '#facc15');
        rect(ctx, Math.round(gc.x - Math.max(1, spinW / 3)), Math.round(gc.y - 2), Math.max(1, Math.floor(spinW / 2)), 3, '#fef9c3');
      }
      // Relic: Dash Bomb pixel star-bombs (pure crisp pixel rendering)
      for (const b of sim.dashBombs) {
        const bx = Math.round(b.x);
        const by = Math.round(b.y);
        const progress = 1 - Math.max(0, b.fuseMs) / Math.max(1, b.maxFuseMs);
        const blink = Math.floor(now / (b.fuseMs < 140 ? 40 : 75)) % 2 === 0;
        ctx.save();
        try {
          ctx.strokeStyle = blink ? '#facc15' : '#fb7185';
          ctx.globalAlpha = 0.3 + progress * 0.48;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(bx, by, 10 + progress * 16, 0, Math.PI * 2);
          ctx.stroke();
        } finally {
          ctx.restore();
        }
        const mainCol = blink ? '#fef08a' : '#f59e0b';
        const tipCol = blink ? '#ffffff' : '#facc15';
        rect(ctx, bx - 7, by - 2, 14, 4, '#090d16');
        rect(ctx, bx - 2, by - 7, 4, 14, '#090d16');
        rect(ctx, bx - 5, by - 5, 10, 10, '#090d16');
        rect(ctx, bx - 6, by - 1, 12, 2, tipCol);
        rect(ctx, bx - 1, by - 6, 2, 12, tipCol);
        rect(ctx, bx - 4, by - 4, 8, 8, mainCol);
        rect(ctx, bx - 2, by - 2, 4, 4, '#ffffff');
        rect(ctx, bx + 4, by - 7 - (blink ? 1 : 0), 3, 3, blink ? '#ffffff' : '#fb7185');
      }
      for (const pr of sim.enemyProjectiles) {
        // High-contrast dark outline halo behind every enemy bullet so bullets pop crisply on any biome!
        const bR = (pr.radius ?? 5) + 3;
        ctx.save();
        try {
          ctx.fillStyle = 'rgba(5, 7, 15, 0.82)';
          ctx.beginPath();
          ctx.arc(Math.round(pr.x), Math.round(pr.y), bR, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
          ctx.lineWidth = 1;
          ctx.stroke();
        } finally {
          ctx.restore();
        }
        drawEnemyProjectile(ctx, pr, now);
      }
      // During active Boss fights, render a crisp 4x4px player hurtbox core dot AFTER enemy bullets!
      if (activeBoss && !sim.benchSitting) {
        const hx = Math.round(sim.px);
        const hy = Math.round(sim.py - 18);
        ctx.save();
        try {
          // Subtle #38bdf8 pixel ring
          ctx.globalAlpha = 0.75;
          rect(ctx, hx - 3, hy - 4, 6, 1, '#38bdf8');
          rect(ctx, hx - 3, hy + 3, 6, 1, '#38bdf8');
          rect(ctx, hx - 4, hy - 3, 1, 6, '#38bdf8');
          rect(ctx, hx + 3, hy - 3, 1, 6, '#38bdf8');
          // 4x4px high-contrast hurtbox core (1px #09080f outline + 2x2 #ffffff center)
          ctx.globalAlpha = 1;
          rect(ctx, hx - 2, hy - 2, 4, 4, '#09080f');
          rect(ctx, hx - 1, hy - 1, 2, 2, '#ffffff');
        } finally {
          ctx.restore();
        }
      }
      for (const pt of sim.particles) {
        drawShapedParticle(ctx, pt, now);
      }

      // Foreground Dead Cells environmental props (softened slightly so combat stays crystal-clear!)
      ctx.save();
      try {
        ctx.globalAlpha = 0.7;
        for (const prop of sim.roomProps) {
          if (prop.layer !== 'front') continue;
          if (prop.x < camX - 100 || prop.x > camX + VIEW_W + 100) continue;
          drawRoomProp(ctx, prop, room.theme, now);
        }
      } finally {
        ctx.restore();
      }

      for (const ft of sim.floatingTexts) {
        const elapsed = ft.maxLife - ft.life;
        const popT = Math.min(1, elapsed / 150);
        const startScale = ft.isCritDmg ? 1.40 : ft.big ? 1.35 : 1.24;
        const sc = popT < 1 ? startScale + (1 - startScale) * easeOutBack(popT) : 1;
        ctx.save();
        try {
          ctx.globalAlpha = Math.min(ft.big ? 0.96 : 0.88, ft.life / 195);
          ctx.translate(Math.round(ft.x), Math.round(ft.y));
          if (Math.abs(sc - 1) > 0.01) ctx.scale(sc, sc);
          ctx.font = ft.big
            ? '900 11px "Microsoft YaHei", "PingFang SC", sans-serif'
            : '800 10px "Microsoft YaHei", "PingFang SC", sans-serif';
          ctx.textAlign = 'center';
          ctx.lineJoin = 'round';
          ctx.lineWidth = ft.big ? 2.4 : 1.8;
          ctx.strokeStyle = 'rgba(9, 13, 22, 0.94)';
          ctx.strokeText(ft.text, 0, 0);
          ctx.fillStyle = ft.color;
          ctx.fillText(ft.text, 0, 0);
        } finally {
          ctx.restore();
        }
      }

      } finally {
        ctx.restore();
      }

      // Atmospheric volumetric light shafts, subtle cavern vignette & 1.25x foreground motes
      drawRoomAtmosphere(ctx, room, camX, camY, now);

      // STRICTLY CURRENT-ROOM-ONLY Chest Directional Guidance Pointer!
      // Points to any unopened chest (room-clear or static) ONLY inside the active room.id.
      const roomUnopenedChests: { id: string; x: number; y: number; rarity: ChestRarity }[] = [];
      if (rcEntry && !rcEntry.opened) {
        roomUnopenedChests.push({
          id: rcEntry.chest.id,
          x: rcEntry.chest.x,
          y: rcEntry.chest.y,
          rarity: resolveChestRarity(rcEntry.chest),
        });
      }
      if (rcEntry && rcEntry.secondChest && !rcEntry.secondOpened) {
        roomUnopenedChests.push({
          id: rcEntry.secondChest.id,
          x: rcEntry.secondChest.x,
          y: rcEntry.secondChest.y,
          rarity: resolveChestRarity(rcEntry.secondChest),
        });
      }
      for (const ch of room.chests) {
        if (!prog.openedChests.includes(ch.id)) {
          roomUnopenedChests.push({
            id: ch.id,
            x: ch.x,
            y: ch.y,
            rarity: resolveChestRarity(ch),
          });
        }
      }
      const curPedState = sim.pedestalOffersByRoom[room.id];
      if (room.weaponPedestals && room.weaponPedestals.length > 0 && curPedState && !curPedState.claimed) {
        roomUnopenedChests.push({
          id: 'pedestal_choice',
          x: Math.round((room.weaponPedestals[0].x + room.weaponPedestals[1].x) / 2),
          y: room.weaponPedestals[0].y,
          rarity: 'legendary',
        });
      }
      for (const ch of roomUnopenedChests) {
        const chPal = CHEST_RARITY_PALETTES[ch.rarity];
        const sx = ch.x - camX;
        const sy = ch.y - 16 - camY;
        const offScreen = sx < 24 || sx > VIEW_W - 24 || sy < 24 || sy > VIEW_H - 24;
        if (offScreen) {
          const cx0 = VIEW_W / 2;
          const cy0 = VIEW_H / 2;
          const dx = sx - cx0;
          const dy = sy - cy0;
          const ang = Math.atan2(dy, dx);
          const marginX = VIEW_W / 2 - 42;
          const marginY = VIEW_H / 2 - 46;
          const scale = Math.min(
            marginX / Math.max(1, Math.abs(dx)),
            marginY / Math.max(1, Math.abs(dy))
          );
          const ix = Math.round(cx0 + dx * scale);
          const iy = Math.round(cy0 + dy * scale);
          const pulse = 0.78 + Math.sin(now * 0.009) * 0.22;
          const distMeters = Math.max(1, Math.round(Math.hypot(ch.x - sim.px, ch.y - sim.py) / 16));

          ctx.save();
          try {
            ctx.globalAlpha = pulse;
            // Rarity-tinted directional chevron triangle
            ctx.save();
            try {
              ctx.translate(ix + Math.cos(ang) * 18, iy + Math.sin(ang) * 18);
              ctx.rotate(ang);
              ctx.fillStyle = chPal.pillBorder;
              ctx.strokeStyle = '#09080f';
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.moveTo(8, 0);
              ctx.lineTo(-4, -6);
              ctx.lineTo(-2, 0);
              ctx.lineTo(-4, 6);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
            } finally {
              ctx.restore();
            }

            // Compact rarity-tinted chest pill
            bevelRect(ctx, ix - 22, iy - 10, 44, 20, chPal.bodyShade, chPal.pillBorder);
            // Mini pixel chest icon inside pill
            rect(ctx, ix - 17, iy - 4, 9, 8, chPal.body);
            rect(ctx, ix - 17, iy - 4, 9, 3, chPal.lidHi);
            rect(ctx, ix - 13, iy - 2, 2, 3, chPal.trimHi);
            ctx.fillStyle = chPal.pillText;
            ctx.font = 'bold 10px monospace';
            ctx.textAlign = 'left';
            ctx.fillText(`${distMeters}m`, ix - 5, iy + 3);
          } finally {
            ctx.restore();
          }
        } else if (
          rcEntry &&
          (ch.id === rcEntry.chest.id || ch.id === rcEntry.secondChest?.id)
        ) {
          // Gentle bobbing rarity-tinted beacon chevron right above the on-screen room-clear chest
          const bob = Math.sin(now * 0.009) * 4;
          ctx.save();
          try {
            ctx.fillStyle = chPal.pillBorder;
            ctx.strokeStyle = '#09080f';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(sx, sy - 22 + bob);
            ctx.lineTo(sx - 6, sy - 31 + bob);
            ctx.lineTo(sx + 6, sy - 31 + bob);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          } finally {
            ctx.restore();
          }
        }
      }

      // Off-Screen Boss & Incoming Wheel/Phantom Edge Warning Arrows (Pure Pixel!)
      {
        const activeBossForEdge = sim.enemies.find((e) => e.kind === 'boss' && e.hp > 0);
        if (activeBossForEdge || sim.bossHazards.length > 0) {
          drawBossOffscreenIndicators(
            ctx,
            VIEW_W,
            VIEW_H,
            camX,
            camY,
            activeBossForEdge,
            sim.bossHazards,
            now
          );
        }
      }

      if (sim.arrivalBeamMs > 0) {
        const at = sim.arrivalBeamMs / 520;
        const pxS = Math.round(sim.px - camX);
        const pyS = Math.round(sim.py - camY);
        const bw = Math.round(32 * at);
        ctx.save();
        try {
          ctx.fillStyle = '#38bdf8';
          ctx.globalAlpha = 0.28 * at;
          ctx.fillRect(pxS - bw, 0, bw * 2, pyS + 6);
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = 0.65 * at;
          ctx.fillRect(pxS - Math.max(2, Math.round(bw * 0.35)), 0, Math.max(4, Math.round(bw * 0.7)), pyS + 4);
        } finally {
          ctx.restore();
        }
      }

      // Subtle Hollow Knight camera peek sightline indicator when looking up / down!
      if (Math.abs(sim.cameraPeekOffsetY) > 24 && !sim.floorTransition && !isCutsceneActive(sim.cam)) {
        const peekFrac = Math.min(1, (Math.abs(sim.cameraPeekOffsetY) - 24) / 90);
        const lookingUp = sim.cameraPeekOffsetY < 0;
        const pyInd = lookingUp ? 16 : VIEW_H - 12;
        ctx.save();
        try {
          ctx.globalAlpha = 0.72 * peekFrac;
          ctx.fillStyle = '#e0f2fe';
          ctx.font = 'bold 10px "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(lookingUp ? '▲ 正在向上观察视野 ▲' : '▼ 正在向下观察视野 ▼', VIEW_W / 2, pyInd);
        } finally {
          ctx.restore();
        }
      }

      if (isCutsceneActive(sim.cam)) {
        rect(ctx, 0, 0, VIEW_W, 28, 'rgba(5, 7, 15, 0.88)');
        rect(ctx, 0, VIEW_H - 28, VIEW_W, 28, 'rgba(5, 7, 15, 0.88)');
        ctx.fillStyle = '#e0f2fe';
        ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(sim.cutsceneLabel || '过场运镜中…（按跳跃/点击跳过）', VIEW_W / 2, VIEW_H - 10);
      }

      // Low-HP Heartbeat Corner Danger Pulse (triggers at 1 HP or <= 25% HP; subtle edge pulse in Radiant 1-HP binding; 28px border, unobstructed center)
      if (
        sim.hp > 0 &&
        sim.maxHp > 0 &&
        (sim.hp === 1 || sim.hp <= sim.maxHp * 0.25) &&
        !trainingModeRef.current &&
        !sim.floorTransition
      ) {
        const isRadiantNormal1Hp = getBindingRules().isRadiant && sim.maxHp === 1;
        const nowSec = now * 0.001;
        const sinePulse = 0.5 + 0.5 * Math.sin(nowSec * 5.2);
        const beatPeriodMs = sim.hp <= 1 ? 960 : 1140;
        const beatPhase = (now % beatPeriodMs) / beatPeriodMs;
        const lub = Math.exp(-Math.pow((beatPhase - 0.085) / 0.06, 2));
        const dub = 0.62 * Math.exp(-Math.pow((beatPhase - 0.25) / 0.075, 2));
        const beat = Math.max(lub, dub, sinePulse * 0.55);
        const flashMult = (reduceFlashRef.current ? 0.55 : 1) * (isRadiantNormal1Hp ? 0.36 : 1);
        const pulse = (0.30 + 0.70 * beat) * flashMult;

        ctx.save();
        try {
        // 4 concentric non-overlapping translucent crimson pixel border bands (total 28px max border depth)
        const bands: ReadonlyArray<{ inset: number; thick: number; alpha: number; color: string }> = [
          { inset: 0, thick: 4, alpha: 0.30 * pulse, color: '#be123c' },
          { inset: 4, thick: 6, alpha: 0.18 * pulse, color: '#9f1239' },
          { inset: 10, thick: 8, alpha: 0.095 * pulse, color: '#881337' },
          { inset: 18, thick: 10, alpha: 0.045 * pulse, color: '#7f1d1d' },
        ];
        for (const b of bands) {
          ctx.fillStyle = b.color;
          ctx.globalAlpha = b.alpha;
          const spanW = VIEW_W - b.inset * 2;
          const innerH = VIEW_H - (b.inset + b.thick) * 2;
          ctx.fillRect(b.inset, b.inset, spanW, b.thick);
          ctx.fillRect(b.inset, VIEW_H - b.inset - b.thick, spanW, b.thick);
          ctx.fillRect(b.inset, b.inset + b.thick, b.thick, innerH);
          ctx.fillRect(VIEW_W - b.inset - b.thick, b.inset + b.thick, b.thick, innerH);
        }

        // Stepped crimson pixel corner wedges for atmospheric heartbeat vignette
        const cornerSteps: ReadonlyArray<{ w: number; h: number; alpha: number; color: string }> = [
          { w: 54, h: 12, alpha: 0.14 * pulse, color: '#be123c' },
          { w: 12, h: 46, alpha: 0.14 * pulse, color: '#be123c' },
          { w: 34, h: 24, alpha: 0.10 * pulse, color: '#9f1239' },
          { w: 22, h: 32, alpha: 0.075 * pulse, color: '#881337' },
        ];
        for (const c of cornerSteps) {
          ctx.fillStyle = c.color;
          ctx.globalAlpha = c.alpha;
          ctx.fillRect(0, 0, c.w, c.h);
          ctx.fillRect(VIEW_W - c.w, 0, c.w, c.h);
          ctx.fillRect(0, VIEW_H - c.h, c.w, c.h);
          ctx.fillRect(VIEW_W - c.w, VIEW_H - c.h, c.w, c.h);
        }

        // Crisp 2px peak-beat corner L-bracket accents
        if (beat > 0.12) {
          ctx.fillStyle = '#fb7185';
          ctx.globalAlpha = 0.42 * beat;
          const arm = 26;
          ctx.fillRect(0, 0, arm, 2);
          ctx.fillRect(0, 2, 2, arm - 2);
          ctx.fillRect(VIEW_W - arm, 0, arm, 2);
          ctx.fillRect(VIEW_W - 2, 2, 2, arm - 2);
          ctx.fillRect(0, VIEW_H - 2, arm, 2);
          ctx.fillRect(0, VIEW_H - arm, 2, arm - 2);
          ctx.fillRect(VIEW_W - arm, VIEW_H - 2, arm, 2);
          ctx.fillRect(VIEW_W - 2, VIEW_H - arm, 2, arm - 2);
        }
        } finally {
          ctx.restore();
        }
      }

      // ---- BOSS PHASE II / III DRAMATIC PIXEL-RPG HORIZONTAL LETTERBOX SLASH CUT-IN (~1.8s, NON-BLOCKING!) ----
      if (sim.bossPhaseCutIn && !sim.floorTransition) {
        const ci = sim.bossPhaseCutIn;
        const rf = reduceFlashRef.current;
        const isP3 = ci.phase === 3;
        const inMs = 160;
        const outMs = 240;
        const remMs = ci.durationMs - ci.elapsedMs;
        const enterProg = Math.min(1, ci.elapsedMs / inMs);
        const exitProg = remMs < outMs ? Math.max(0, remMs / outMs) : 1;
        const slideEase = 1 - Math.pow(1 - enterProg, 3);
        const alpha = Math.min(slideEase, exitProg);

        ctx.save();
        try {
        ctx.imageSmoothingEnabled = false;

        // Subtle stepped screen-edge crimson/gold danger vignette pulse (first 1.1s, strictly respects reduceFlash)
        if (ci.elapsedMs < 1100) {
          const vProg = 1 - ci.elapsedMs / 1100;
          const vAlpha = vProg * (rf ? 0.22 : 0.46);
          const edgeMain = isP3 ? '#ef4444' : '#be123c';
          const edgeTrim = '#facc15';
          ctx.globalAlpha = vAlpha;
          ctx.fillStyle = edgeMain;
          ctx.fillRect(0, 0, VIEW_W, 6);
          ctx.fillRect(0, VIEW_H - 6, VIEW_W, 6);
          ctx.fillRect(0, 6, 6, VIEW_H - 12);
          ctx.fillRect(VIEW_W - 6, 6, 6, VIEW_H - 12);
          ctx.globalAlpha = vAlpha * 0.65;
          ctx.fillStyle = edgeTrim;
          ctx.fillRect(6, 6, VIEW_W - 12, 2);
          ctx.fillRect(6, VIEW_H - 8, VIEW_W - 12, 2);
        }

        // Horizontal crimson/gold letterbox slash across upper-mid screen (y=106..164)
        const bandH = 58;
        const bandY = 106;
        const halfOpenH = Math.max(2, Math.round((bandH * 0.5) * Math.min(slideEase, exitProg)));
        const topY = Math.round(bandY + bandH * 0.5 - halfOpenH);
        const curH = halfOpenH * 2;
        const slideShiftX = Math.round((1 - slideEase) * 90 - (1 - exitProg) * 70);

        // Dark outer ink shadow backing
        ctx.globalAlpha = 0.88 * alpha;
        ctx.fillStyle = '#09050e';
        ctx.fillRect(0, topY - 3, VIEW_W, curH + 6);

        // Deep crimson-plum letterbox fill
        ctx.globalAlpha = 0.92 * alpha;
        ctx.fillStyle = isP3 ? '#2c0711' : '#210716';
        ctx.fillRect(0, topY, VIEW_W, curH);

        // Inner dark center gradient step (pure pixel bands)
        if (curH > 16) {
          ctx.fillStyle = isP3 ? '#3f0a17' : '#310a1f';
          ctx.fillRect(0, topY + 6, VIEW_W, curH - 12);
        }

        // Fast horizontal crimson & gold pixel speedlines streaking across the slash strip
        if (curH > 12) {
          for (let i = 0; i < 14; i++) {
            const spd = 0.55 + (i % 4) * 0.24;
            const len = 34 + (i % 5) * 26;
            const dir = i % 2 === 0 ? 1 : -1;
            const rawX = (i * 97 + ci.elapsedMs * spd * dir) % (VIEW_W + len);
            const sx = Math.round(rawX < -len ? rawX + VIEW_W + len : rawX - len * 0.5);
            const sy = topY + 4 + ((i * 11) % Math.max(6, curH - 8));
            ctx.globalAlpha = (i % 3 === 0 ? 0.34 : 0.18) * alpha;
            ctx.fillStyle = i % 3 === 0 ? '#facc15' : '#f43f5e';
            ctx.fillRect(sx, sy, len, i % 4 === 0 ? 2 : 1);
          }
        }

        // Crisp golden & crimson top/bottom letterbox trim lines + diagonal slash accent chevrons
        ctx.globalAlpha = 0.98 * alpha;
        ctx.fillStyle = '#facc15';
        ctx.fillRect(0, topY, VIEW_W, 2);
        ctx.fillRect(0, topY + curH - 2, VIEW_W, 2);
        ctx.fillStyle = isP3 ? '#ef4444' : '#f43f5e';
        ctx.fillRect(0, topY + 2, VIEW_W, 2);
        ctx.fillRect(0, topY + curH - 4, VIEW_W, 2);

        // Left & right stepped diagonal slash bars flanking the center typography
        const centerX = Math.round(VIEW_W * 0.5) + slideShiftX;
        for (let k = 0; k < 3; k++) {
          const offset = 216 + k * 14;
          const barCol = k === 0 ? '#facc15' : '#f43f5e';
          ctx.globalAlpha = (0.85 - k * 0.22) * alpha;
          ctx.fillStyle = barCol;
          for (let stepY = 0; stepY < curH - 8; stepY += 4) {
            const skew = Math.round((stepY - curH * 0.5) * 0.35);
            ctx.fillRect(centerX - offset + skew, topY + 4 + stepY, 4, 4);
            ctx.fillRect(centerX + offset - skew - 4, topY + 4 + stepY, 4, 4);
          }
        }

        // Crisp 1-2 frame golden impact sheen across the band on initial cut-in
        if (!rf && ci.elapsedMs < 130) {
          ctx.globalAlpha = (1 - ci.elapsedMs / 130) * 0.42;
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(0, topY + 2, VIEW_W, Math.max(2, curH - 4));
        }

        // Typography inside the slash strip (only when open enough to read cleanly)
        if (curH >= 32) {
          ctx.globalAlpha = alpha;
          ctx.textAlign = 'center';
          // Phase Header Line: ✦ PHASE II · 狂暴觉醒 ✦
          ctx.font = '900 16px "Microsoft YaHei", monospace';
          ctx.fillStyle = '#09050e';
          ctx.fillText(ci.phaseTitle, centerX + 2, bandY + 26);
          ctx.fillStyle = isP3 ? '#fef08a' : '#facc15';
          ctx.fillText(ci.phaseTitle, centerX, bandY + 24);

          // Boss Name + Signature Roar Line
          const subLine = `${ci.bossName}  ◆  ${ci.roarSub}`;
          ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
          ctx.fillStyle = '#09050e';
          ctx.fillText(subLine, centerX + 1, bandY + 46);
          ctx.fillStyle = isP3 ? '#fecaca' : '#fde68a';
          ctx.fillText(subLine, centerX, bandY + 45);
        }

        } finally {
          ctx.restore();
        }
      }

      // ---- COMBO MILESTONE PIXEL CALLOUT BANNER (10 / 25 / 50 / 100 HIT) ----
      if (sim.comboCallout && !sim.floorTransition) {
        const cc = sim.comboCallout;
        const inProg = Math.min(1, cc.elapsedMs / 140);
        const remMs = cc.durationMs - cc.elapsedMs;
        const outProg = remMs < 240 ? Math.max(0, remMs / 240) : 1;
        const popScale = inProg < 1 ? 0.85 + 0.15 * easeOutBack(inProg) : 1;
        const alpha = Math.min(inProg * 1.4, outProg);
        // Yield vertically below Boss Phase Cut-In if both happen at once!
        const bannerY = sim.bossPhaseCutIn ? 174 : 74;
        const bannerW = cc.hits >= 100 ? 276 : 244;
        const bannerH = 28;
        const cx = Math.round(VIEW_W * 0.5);
        const cy = Math.round(bannerY + bannerH * 0.5 - (1 - outProg) * 6);

        ctx.save();
        try {
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.translate(cx, cy);
        ctx.scale(popScale, popScale);

        const x0 = -Math.round(bannerW / 2);
        const y0 = -Math.round(bannerH / 2);

        // Stepped ribbon wings on left & right
        ctx.fillStyle = '#09080f';
        ctx.fillRect(x0 - 8, y0 + 4, bannerW + 16, bannerH - 8);
        ctx.fillStyle = cc.accentHex;
        ctx.fillRect(x0 - 6, y0 + 6, bannerW + 12, bannerH - 12);

        // Main dark pixel plaque + golden border
        bevelRect(ctx, x0, y0, bannerW, bannerH, '#120d22', cc.accentHex);
        rect(ctx, x0 + 3, y0 + 2, bannerW - 6, 2, cc.secondaryHex);
        // 4 gold pixel corner rivets
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(x0 - 1, y0 - 1, 3, 3);
        ctx.fillRect(x0 + bannerW - 2, y0 - 1, 3, 3);
        ctx.fillRect(x0 - 1, y0 + bannerH - 2, 3, 3);
        ctx.fillRect(x0 + bannerW - 2, y0 + bannerH - 2, 3, 3);

        // Label text
        const label = `✦ ${cc.title} ✦`;
        ctx.textAlign = 'center';
        ctx.font = '900 13px "Microsoft YaHei", monospace';
        ctx.fillStyle = '#09080f';
        ctx.fillText(label, 1, 6);
        ctx.fillStyle = cc.secondaryHex;
        ctx.fillText(label, 0, 5);
        } finally {
          ctx.restore();
        }
      }

      // ---- SECRET ROOM DISCOVERY CELEBRATION BANNER (Non-Blocking Pixel-RPG Plaque) ----
      if (sim.secretBanner && !sim.floorTransition) {
        const sb = sim.secretBanner;
        const rf = reduceFlashRef.current;
        const inProg = Math.min(1, sb.elapsedMs / 160);
        const remMs = sb.durationMs - sb.elapsedMs;
        const outProg = remMs < 280 ? Math.max(0, remMs / 280) : 1;
        const popScale = inProg < 1 ? 0.84 + 0.16 * easeOutBack(inProg) : 1;
        const alpha = Math.min(inProg * 1.45, outProg);
        // Yield vertically below Boss Phase Cut-In and/or Combo Callout so banners never collide
        const baseY = sim.bossPhaseCutIn ? 174 : 74;
        const bannerY = sim.comboCallout ? baseY + 36 : baseY;
        const bannerW = 296;
        const bannerH = 42;
        const cx = Math.round(VIEW_W * 0.5);
        const cy = Math.round(bannerY + bannerH * 0.5 - (1 - outProg) * 7);

        ctx.save();
        try {
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.translate(cx, cy);
        ctx.scale(popScale, popScale);

        const x0 = -Math.round(bannerW / 2);
        const y0 = -Math.round(bannerH / 2);

        // Stepped golden pixel ribbon wings
        ctx.fillStyle = '#09070f';
        ctx.fillRect(x0 - 12, y0 + 6, bannerW + 24, bannerH - 12);
        ctx.fillStyle = sb.accentHex;
        ctx.fillRect(x0 - 10, y0 + 8, bannerW + 20, bannerH - 16);
        ctx.fillStyle = '#78350f';
        ctx.fillRect(x0 - 8, y0 + 10, bannerW + 16, bannerH - 20);

        // Main dark royal-amber pixel plaque + double trim
        bevelRect(ctx, x0, y0, bannerW, bannerH, '#160f24', sb.accentHex);
        rect(ctx, x0 + 3, y0 + 2, bannerW - 6, 2, sb.secondaryHex);
        rect(ctx, x0 + 3, y0 + bannerH - 4, bannerW - 6, 2, '#b45309');

        // 4 crisp golden corner rivets
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(x0 - 1, y0 - 1, 3, 3);
        ctx.fillRect(x0 + bannerW - 2, y0 - 1, 3, 3);
        ctx.fillRect(x0 - 1, y0 + bannerH - 2, 3, 3);
        ctx.fillRect(x0 + bannerW - 2, y0 + bannerH - 2, 3, 3);

        // Twinkling 2px pixel sparkle glints flanking the wings (honors reduceFlash)
        if (!rf) {
          const glintOn = Math.floor(sb.elapsedMs / 140) % 2 === 0;
          const gx = x0 - 16;
          const gxR = x0 + bannerW + 14;
          const gy = glintOn ? -4 : 2;
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(gx, gy, 2, 2);
          ctx.fillRect(gxR, -gy, 2, 2);
          ctx.fillStyle = sb.accentHex;
          ctx.fillRect(gx - 2, gy, 2, 2);
          ctx.fillRect(gx + 2, gy, 2, 2);
          ctx.fillRect(gxR - 2, -gy, 2, 2);
          ctx.fillRect(gxR + 2, -gy, 2, 2);
        }

        // Main discovery headline
        ctx.textAlign = 'center';
        ctx.font = '900 13px "Microsoft YaHei", monospace';
        ctx.fillStyle = '#09070f';
        ctx.fillText(sb.title, 1, -2);
        ctx.fillStyle = sb.secondaryHex;
        ctx.fillText(sb.title, 0, -3);

        // Crisp subtitle line
        ctx.font = '700 10px "Microsoft YaHei", sans-serif';
        ctx.fillStyle = '#09070f';
        ctx.fillText(sb.subtitle, 1, 13);
        ctx.fillStyle = '#fde68a';
        ctx.fillText(sb.subtitle, 0, 12);
        } finally {
          ctx.restore();
        }
      }

      // ---- RELIC SYNERGY ACTIVATION / TIER UPGRADE PIXEL BURST BANNER ----
      if (sim.synergyBanner && !sim.floorTransition) {
        const synB = sim.synergyBanner;
        const rf = reduceFlashRef.current;
        const inProg = Math.min(1, synB.elapsedMs / 150);
        const remMs = synB.durationMs - synB.elapsedMs;
        const outProg = remMs < 260 ? Math.max(0, remMs / 260) : 1;
        const popScale = inProg < 1 ? 0.86 + 0.14 * easeOutBack(inProg) : 1;
        const alpha = Math.min(inProg * 1.45, outProg);
        let bannerY = sim.bossPhaseCutIn ? 174 : 74;
        if (sim.comboCallout) bannerY += 36;
        if (sim.secretBanner) bannerY += 50;
        const bannerW = synB.tier === 4 ? 308 : 284;
        const bannerH = 40;
        const cx = Math.round(VIEW_W * 0.5);
        const cy = Math.round(bannerY + bannerH * 0.5 - (1 - outProg) * 6);

        ctx.save();
        try {
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.translate(cx, cy);
        ctx.scale(popScale, popScale);

        const x0 = -Math.round(bannerW / 2);
        const y0 = -Math.round(bannerH / 2);

        // Stepped elemental pixel ribbon wings (crisp integer-pixel fills only)
        ctx.fillStyle = '#09080f';
        ctx.fillRect(x0 - 10, y0 + 6, bannerW + 20, bannerH - 12);
        ctx.fillStyle = synB.accentHex;
        ctx.fillRect(x0 - 8, y0 + 8, bannerW + 16, bannerH - 16);

        // Main dark pixel plaque + elemental trim
        bevelRect(ctx, x0, y0, bannerW, bannerH, '#120d22', synB.accentHex);
        rect(ctx, x0 + 3, y0 + 2, bannerW - 6, 2, synB.secondaryHex);
        rect(ctx, x0 + 3, y0 + bannerH - 4, bannerW - 6, 2, synB.accentHex);

        // 4 crisp corner pixel rivets
        ctx.fillStyle = synB.secondaryHex;
        ctx.fillRect(x0 - 1, y0 - 1, 3, 3);
        ctx.fillRect(x0 + bannerW - 2, y0 - 1, 3, 3);
        ctx.fillRect(x0 - 1, y0 + bannerH - 2, 3, 3);
        ctx.fillRect(x0 + bannerW - 2, y0 + bannerH - 2, 3, 3);

        // Flanking 3x3 pixel diamond glints (honors reduceFlash)
        if (!rf) {
          const glintShift = Math.floor(synB.elapsedMs / 130) % 2 === 0 ? -2 : 2;
          const lx = x0 - 15;
          const rx = x0 + bannerW + 14;
          ctx.fillStyle = '#09080f';
          ctx.fillRect(lx - 2, glintShift - 1, 5, 3);
          ctx.fillRect(lx - 1, glintShift - 2, 3, 5);
          ctx.fillRect(rx - 2, -glintShift - 1, 5, 3);
          ctx.fillRect(rx - 1, -glintShift - 2, 3, 5);
          ctx.fillStyle = synB.accentHex;
          ctx.fillRect(lx - 1, glintShift, 3, 1);
          ctx.fillRect(lx, glintShift - 1, 1, 3);
          ctx.fillRect(rx - 1, -glintShift, 3, 1);
          ctx.fillRect(rx, -glintShift - 1, 1, 3);
          ctx.fillStyle = synB.secondaryHex;
          ctx.fillRect(lx, glintShift, 1, 1);
          ctx.fillRect(rx, -glintShift, 1, 1);
        }

        // Main synergy callout headline
        ctx.textAlign = 'center';
        ctx.font = '900 13px "Microsoft YaHei", monospace';
        ctx.fillStyle = '#09080f';
        ctx.fillText(synB.title, 1, -2);
        ctx.fillStyle = synB.secondaryHex;
        ctx.fillText(synB.title, 0, -3);

        // Crisp elemental bonus subtitle
        ctx.font = '700 10px "Microsoft YaHei", sans-serif';
        ctx.fillStyle = '#09080f';
        ctx.fillText(synB.subtitle, 1, 12);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText(synB.subtitle, 0, 11);
        } finally {
          ctx.restore();
        }
      }

      // ---- READABLE NORMAL-MODE DEATH BEAT (~760ms: Dark Crimson Frame Vignette + Lethal Source Banner) ----
      if (sim.deathSequence) {
        const ds = sim.deathSequence;
        const p = Math.max(0, Math.min(1, ds.elapsedMs / ds.durationMs));
        const inFade = Math.min(1, p * 5);
        const outFade = p > 0.82 ? Math.max(0, 1 - (p - 0.82) / 0.18) : 1;
        const alpha = inFade * outFade;
        const rf = reduceFlashRef.current;

        ctx.save();
        try {
        ctx.imageSmoothingEnabled = false;
        // Dark crimson viewport wash + stepped edge vignette frame (zero shadowBlur!)
        ctx.fillStyle = rf ? `rgba(28, 8, 16, ${(0.44 * alpha).toFixed(3)})` : `rgba(38, 6, 16, ${(0.52 * alpha).toFixed(3)})`;
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);

        const edgeT = 22;
        ctx.fillStyle = `rgba(127, 29, 29, ${(0.42 * alpha).toFixed(3)})`;
        ctx.fillRect(0, 0, VIEW_W, edgeT);
        ctx.fillRect(0, VIEW_H - edgeT, VIEW_W, edgeT);
        ctx.fillRect(0, edgeT, edgeT, VIEW_H - edgeT * 2);
        ctx.fillRect(VIEW_W - edgeT, edgeT, edgeT, VIEW_H - edgeT * 2);
        ctx.fillStyle = `rgba(248, 113, 113, ${(0.72 * alpha).toFixed(3)})`;
        ctx.fillRect(4, 4, VIEW_W - 8, 2);
        ctx.fillRect(4, VIEW_H - 6, VIEW_W - 8, 2);
        ctx.fillRect(4, 6, 2, VIEW_H - 12);
        ctx.fillRect(VIEW_W - 6, 6, 2, VIEW_H - 12);

        // Centered pixel death plaque naming lethal source & bench reunion penalty
        ctx.globalAlpha = alpha;
        const cardW = 312;
        const cardH = 74;
        const cardX = Math.round((VIEW_W - cardW) / 2);
        const cardY = Math.round((VIEW_H - cardH) / 2);
        bevelRect(ctx, cardX, cardY, cardW, cardH, '#160812', '#ef4444');
        rect(ctx, cardX + 4, cardY + 3, cardW - 8, 2, '#f87171');
        rect(ctx, cardX + 4, cardY + cardH - 5, cardW - 8, 2, '#991b1b');

        ctx.textAlign = 'center';
        ctx.font = '900 13px "Microsoft YaHei", sans-serif';
        ctx.fillStyle = '#09050c';
        ctx.fillText(`倒下 · 致命来源：${ds.sourceLabel}`, VIEW_W / 2 + 1, cardY + 29);
        ctx.fillStyle = '#fecaca';
        ctx.fillText(`倒下 · 致命来源：${ds.sourceLabel}`, VIEW_W / 2, cardY + 28);

        ctx.font = 'bold 10.5px "Microsoft YaHei", sans-serif';
        ctx.fillStyle = '#fde68a';
        ctx.fillText('-50% 灵魂 · 已于长椅重聚', VIEW_W / 2, cardY + 49);

        const barW = cardW - 28;
        const barX = cardX + 14;
        const barY = cardY + cardH - 12;
        rect(ctx, barX, barY, barW, 3, '#3b0a18');
        rect(ctx, barX, barY, Math.max(4, Math.round(barW * p)), 3, '#f87171');
        } finally {
          ctx.restore();
        }
      }

      // ---- FAST & CINEMATIC PORTAL-WARP FLOOR TRANSITION OVERLAY (WebGL2 Universal-Transition-Shader + 2D Fallback) ----
      if (sim.floorTransition) {
        const ft = sim.floorTransition;
        const maxR = Math.hypot(VIEW_W, VIEW_H);
        const cxPlayer = Math.max(40, Math.min(VIEW_W - 40, sim.px - camX));
        const cyPlayer = Math.max(40, Math.min(VIEW_H - 40, sim.py - 18 - camY));
        const useWebglShader = webgl2EnabledRef.current && isWebGL2SurfaceActive(canvasRef.current);

        ctx.save();
        try {
        if (ft.elapsedMs < ft.closeMs) {
          // Phase 1: Retro Pixel Shader Close (diamondGrid / pixelZigzag / pixelStar / pixelDissolve)!
          const p = Math.min(1, ft.elapsedMs / ft.closeMs);
          const ease = p * p;
          if (useWebglShader) {
            setWebGL2ManualTransition(canvasRef.current, {
              style: ft.shaderStyle,
              progress: ease,
              accentHex: ft.accentHex,
              originUv: [ft.originScreenX / VIEW_W, ft.originScreenY / VIEW_H],
            });
          } else {
            const rOpen = Math.max(0, maxR * (1 - ease));
            ctx.fillStyle = '#050814';
            ctx.beginPath();
            ctx.rect(0, 0, VIEW_W, VIEW_H);
            if (rOpen > 1) ctx.arc(ft.originScreenX, ft.originScreenY, rOpen, 0, Math.PI * 2, true);
            ctx.fill('evenodd');

            if (rOpen > 2) {
              ctx.strokeStyle = ft.accentHex;
              ctx.lineWidth = 4;
              ctx.globalAlpha = 0.85;
              ctx.beginPath();
              ctx.arc(ft.originScreenX, ft.originScreenY, rOpen, 0, Math.PI * 2);
              ctx.stroke();
            }
          }
        } else if (ft.elapsedMs < ft.closeMs + ft.holdMs) {
          // Phase 2: Crisp Hyperspace Floor Descent Card (clear shader mask so card renders razor-sharp!)
          if (useWebglShader) setWebGL2ManualTransition(canvasRef.current, null);
          const hp = (ft.elapsedMs - ft.closeMs) / ft.holdMs;
          ctx.fillStyle = '#050814';
          ctx.fillRect(0, 0, VIEW_W, VIEW_H);

          // Fast upward-streaking starlight warp speedlines (gives visceral sense of descending!)
          for (let i = 0; i < 28; i++) {
            const sx = ((i * 73 + 19) % (VIEW_W - 20)) + 10;
            const sy = ((i * 97 - ft.elapsedMs * (0.9 + (i % 4) * 0.28)) % VIEW_H + VIEW_H) % VIEW_H;
            const slen = 18 + (i % 3) * 14;
            ctx.fillStyle = i % 3 === 0 ? ft.accentHex : '#94a3b8';
            ctx.globalAlpha = i % 3 === 0 ? 0.55 : 0.28;
            ctx.fillRect(Math.round(sx), Math.round(sy), 2, slen);
          }

          // Stylized central Floor Transition Banner (3.0s smooth cinematic pacing!)
          const fadeCard = Math.min(1, Math.min(hp * 7, (1 - hp) * 7));
          ctx.globalAlpha = fadeCard;
          const cardW = 368;
          const cardH = ft.expiredNote ? 132 : 112;
          const cardX = Math.round((VIEW_W - cardW) / 2);
          const cardY = Math.round((VIEW_H - cardH) / 2);
          bevelRect(ctx, cardX, cardY, cardW, cardH, '#0b1024', ft.accentHex);
          rect(ctx, cardX + 6, cardY + 6, cardW - 12, 2, ft.accentHex);

          ctx.textAlign = 'center';
          ctx.fillStyle = '#94a3b8';
          ctx.font = 'bold 10px "Microsoft YaHei", sans-serif';
          ctx.fillText(ft.headline, VIEW_W / 2, cardY + 24);

          ctx.fillStyle = '#ffffff';
          ctx.font = '900 24px monospace';
          ctx.fillText(`${ft.fromCode}  →  ${ft.toCode}`, VIEW_W / 2, cardY + 56);

          ctx.fillStyle = ft.accentHex;
          ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
          ctx.fillText(ft.toTitle, VIEW_W / 2, cardY + 78);

          ctx.fillStyle = '#cbd5e1';
          ctx.font = '10px "Microsoft YaHei", monospace';
          ctx.fillText(ft.toSubtitle, VIEW_W / 2, cardY + 94);

          if (ft.expiredNote) {
            ctx.fillStyle = '#fbbf24';
            ctx.font = 'bold 10px "Microsoft YaHei", sans-serif';
            ctx.fillText(ft.expiredNote, VIEW_W / 2, cardY + 114);
          }

          // Smooth pixel warp progress bar along the bottom edge of the card
          const pBarW = cardW - 24;
          const pBarX = cardX + 12;
          const pBarY = cardY + cardH - 10;
          rect(ctx, pBarX, pBarY, pBarW, 4, '#1e293b');
          rect(ctx, pBarX, pBarY, Math.max(4, Math.round(pBarW * Math.min(1, hp))), 4, ft.accentHex);
          rect(ctx, pBarX, pBarY, Math.max(4, Math.round(pBarW * Math.min(1, hp))), 1, '#ffffff');
        } else {
          // Phase 3: Retro Pixel Shader Reveal Burst centered on new spawn!
          const op = Math.min(1, (ft.elapsedMs - ft.closeMs - ft.holdMs) / ft.openMs);
          const ease = 1 - Math.pow(1 - op, 2.2);
          if (useWebglShader) {
            setWebGL2ManualTransition(canvasRef.current, {
              style: ft.shaderStyle,
              progress: Math.max(0, 1 - ease),
              accentHex: ft.accentHex,
              originUv: [cxPlayer / VIEW_W, cyPlayer / VIEW_H],
            });
          } else {
            const rOpen = maxR * ease;
            ctx.fillStyle = '#050814';
            ctx.beginPath();
            ctx.rect(0, 0, VIEW_W, VIEW_H);
            if (rOpen > 1) ctx.arc(cxPlayer, cyPlayer, rOpen, 0, Math.PI * 2, true);
            ctx.fill('evenodd');

            ctx.strokeStyle = ft.accentHex;
            ctx.lineWidth = 4 * (1 - op * 0.5);
            ctx.globalAlpha = 0.9 * (1 - op);
            ctx.beginPath();
            ctx.arc(cxPlayer, cyPlayer, rOpen, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        } finally {
          ctx.restore();
        }
      }

      if (
        sim.mouseActive &&
        !showKeybindsRef.current &&
        !editingTouchLayoutRef.current &&
        !showClassSelectRef.current &&
        !mapExpandedRef.current &&
        !showInstructorRef.current &&
        !showAdminRef.current &&
        !trainingPickerOpenRef.current
      ) {
        drawAimReticle(
          ctx,
          sim.mouseScreenX,
          sim.mouseScreenY,
          curWeapon.colorOuter,
          curWeapon.colorCore,
          now,
          isActionInSet(keybindsRef.current, 'attack', sim.keys) ||
            sim.slashCooldownMs > curWeapon.cooldown * 0.45
        );
      }
    };

    const renderPausedSnapshot = () => {
      if (disposed || isExitingRef.current) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      const sim = simRef.current;
      const map = floorMapRef.current;
      const room: RoguelikeRoomDef = map.rooms[sim.roomId] ?? map.rooms[map.startRoomId];
      if (!pausedFrameRendered || lastPausedRoomId !== room.id) {
        renderFrame(performance.now());
        pausedFrameRendered = true;
        lastPausedRoomId = room.id;
      }
    };

    const onExternalDialogsChanged = () => {
      if (disposed || isExitingRef.current) return;
      const nextOccluded = hasExternalDialog();
      if (nextOccluded === externalDialogOccluded) return;
      externalDialogOccluded = nextOccluded;
      if (externalDialogOccluded) {
        if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
          rafIdRef.current = 0;
        }
        clearAllInputsRef.current();
        renderPausedSnapshot();
      } else if (typeof document === 'undefined' || !document.hidden) {
        lastTime = performance.now();
        pausedFrameRendered = false;
        scheduleNextFrame();
      }
    };
    const unsubscribeExternalDialogs = subscribeVisibleDialogs(onExternalDialogsChanged);

    const onVisibilityChange = () => {
      if (disposed || isExitingRef.current) return;
      if (document.hidden) {
        if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
          rafIdRef.current = 0;
        }
        clearAllInputsRef.current();
      } else {
        externalDialogOccluded = hasExternalDialog();
        if (externalDialogOccluded) {
          clearAllInputsRef.current();
          renderPausedSnapshot();
          return;
        }
        lastTime = performance.now();
        pausedFrameRendered = false;
        scheduleNextFrame();
      }
    };
    const onPausedResize = () => {
      pausedFrameRendered = false;
      if (externalDialogOccluded) {
        renderPausedSnapshot();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('resize', onPausedResize, { passive: true });
    window.addEventListener('orientationchange', onPausedResize, { passive: true });

    if (typeof document === 'undefined' || !document.hidden) {
      if (externalDialogOccluded) {
        renderPausedSnapshot();
      } else {
        scheduleNextFrame();
      }
    }
    return () => {
      disposed = true;
      unsubscribeExternalDialogs();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('resize', onPausedResize);
      window.removeEventListener('orientationchange', onPausedResize);
      if (soulRejectTimerRef.current !== null) {
        window.clearTimeout(soulRejectTimerRef.current);
        soulRejectTimerRef.current = null;
      }
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = 0;
      }
    };
  }, []);

  const activeClassDef = selectedClass ? getFurryClassDef(selectedClass) : null;
  const activeStyleRank = getComboStyleRank(hud.combo);

  return (
    <div
      ref={dungeonRootRef}
      data-dungeon-root="true"
      data-px-theme="dungeon"
      className="game-no-select relative h-full w-full overflow-hidden bg-[#070a14] select-none"
      onContextMenu={(e) => e.preventDefault()}
      onWheel={(e) => {
        if (
          showKeybindsRef.current ||
          editingTouchLayoutRef.current ||
          showClassSelectRef.current ||
          mapExpandedRef.current ||
          showInstructorRef.current ||
          showAdminRef.current ||
          showCodexRef.current ||
          hallOfGodsOpenRef.current ||
          trainingPickerOpenRef.current ||
          relicDraftRef.current !== null ||
          bossPostDraftRef.current !== null ||
          bossRushClearedRef.current ||
          victoryCertRef.current !== null ||
          endlessIntermissionRef.current !== null ||
          endlessGameOverRef.current !== null ||
          menuOpenRef.current ||
          popupRef.current !== null ||
          Math.abs(e.deltaY) < 4
        ) {
          return;
        }
        const len = inventoryRef.current.length;
        if (len <= 1) return;
        const nextIdx = (activeSlotRef.current + (e.deltaY > 0 ? 1 : -1) + len) % len;
        setActiveSlot(nextIdx);
        if (inspectedWeaponIdxRef.current !== null) setInspectedWeaponIdx(null);
        soundEngine.playClick();
      }}
    >
      {/* Portrait letterbox touch-none backdrop behind canvas & HUD */}
      <div aria-hidden="true" className="absolute inset-0 touch-none" />

      {/* Fullscreen Zero-Crop 640x360 Pixel Viewport Canvas (100% visible on Desktop, 4:3 Tablets & Wide Phones!) */}
      <div className="world-stage-fullbleed absolute top-1/2 left-1/2 aspect-video w-[min(100vw,calc(100dvh*16/9))] -translate-x-1/2 -translate-y-1/2">
        <canvas
          ref={canvasRef}
          data-webgl2-scene="action_combat"
          width={VIEW_W * 2}
          height={VIEW_H * 2}
          onContextMenu={(e) => e.preventDefault()}
          onMouseEnter={(e) => {
            if (!showKeybindsRef.current && !editingTouchLayoutRef.current && !showClassSelectRef.current && !mapExpandedRef.current) {
              updateMouseCoords(e.clientX, e.clientY);
            }
          }}
          onMouseLeave={() => {
            simRef.current.mouseActive = false;
          }}
          onMouseDown={(e) => {
            if (
              hasFreshExternalDialog() ||
              menuOpenRef.current ||
              popupRef.current !== null ||
              victoryCertRef.current !== null
            ) {
              return;
            }
            if (
              document.activeElement instanceof HTMLElement &&
              document.activeElement !== canvasRef.current
            ) {
              document.activeElement.blur();
            }
            if (
              (touchControlsEnabledRef.current &&
                performance.now() - lastTouchPointerRef.current < 700) ||
              showKeybindsRef.current ||
              editingTouchLayoutRef.current ||
              showClassSelectRef.current ||
              mapExpandedRef.current ||
              showInstructorRef.current ||
              showAdminRef.current ||
              showCodexRef.current ||
              hallOfGodsOpenRef.current ||
              trainingPickerOpenRef.current ||
              relicDraftRef.current !== null ||
              bossPostDraftRef.current !== null ||
              bossRushClearedRef.current ||
              endlessIntermissionRef.current !== null ||
              endlessGameOverRef.current !== null
            )
              return;
            updateMouseCoords(e.clientX, e.clientY);
            const code = normalizeMouseButton(e.button);
            if (!code) return;
            if (e.button !== 0) e.preventDefault();
            kbHeldCodesRef.current.add(code);
            if (!simRef.current.keys.has(code)) {
              simRef.current.justPressed.add(code);
            }
            simRef.current.keys.add(code);
          }}
          className={`pixel-art block h-full w-full touch-none ${
            showKeybinds ||
            editingTouchLayout ||
            mapExpanded ||
            showInstructor ||
            showAdminModal ||
            showCodex ||
            trainingPickerOpen ||
            relicDraftChoices ||
            bossPostDraft ||
            bossRushInfo.cleared ||
            endlessIntermission ||
            endlessGameOver ||
            !selectedClass
              ? 'cursor-default'
              : 'cursor-none'
          }`}
          style={{ imageRendering: 'pixelated' }}
        />
      </div>

      {/* ========== COMPACT TOP-LEFT HUD (Safe-Area Inset Ready!) ========== */}
      {selectedClass && activeClassDef && (
        <div
          style={{
            top: 'max(0.5rem, env(safe-area-inset-top))',
            left: 'max(0.5rem, env(safe-area-inset-left))',
          }}
          className={`pointer-events-none fixed ${inspectedWeaponIdx !== null ? 'z-[35]' : 'z-20'} flex max-w-[calc(100%-1rem)] flex-col items-start gap-1.5 [@media(max-height:480px)]:gap-1 ${
            trainingMode
              ? 'sm:max-w-[calc(100%-10.5rem)] [@media(max-height:480px)_and_(max-width:460px)]:!max-w-[calc(100%-8.5rem)] [@media(max-height:480px)_and_(min-width:461px)_and_(max-width:639px)]:!max-w-[calc(100%-10.5rem)] [@media(max-height:480px)_and_(min-width:640px)]:!max-w-[calc(100%-10.5rem)]'
              : isParkourMode
                ? 'sm:max-w-[calc(100%-31.5rem)] [@media(max-height:480px)_and_(max-width:460px)]:!max-w-[calc(100%-12rem)] [@media(max-height:480px)_and_(min-width:461px)_and_(max-width:639px)]:!max-w-[calc(100%-21rem)] [@media(max-height:480px)_and_(min-width:640px)]:!max-w-[calc(100%-25.5rem)]'
                : 'sm:max-w-[calc(100%-28rem)] [@media(max-height:480px)_and_(max-width:460px)]:!max-w-[calc(100%-9.25rem)] [@media(max-height:480px)_and_(min-width:461px)_and_(max-width:639px)]:!max-w-[calc(100%-18.5rem)] [@media(max-height:480px)_and_(min-width:640px)]:!max-w-[calc(100%-22rem)]'
          }`}
        >
          <div className="px-hud-bar pointer-events-auto max-w-full gap-2 px-2.5 py-1.5 [@media(max-height:480px)]:!gap-1.5 [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-1">
            <div className="flex shrink-0 items-center gap-1.5">
              <div
                title={`灵魂容器（命中敌人吸收灵魂，按 ${getActionShortLabel(keybinds, 'spell')} 释放灵魂冲击波 / 按 ${getActionShortLabel(keybinds, 'heal')} 回血）`}
                className={`relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden border-2 bg-[#0b1020] transition-transform duration-100 [@media(max-height:480px)]:h-7 [@media(max-height:480px)]:w-7 ${
                  soulRejectPulse
                    ? 'scale-105 border-rose-400 shadow-[inset_0_0_0_2px_#fda4af,0_2px_0_0_var(--px-ink)]'
                    : 'border-[var(--px-ink)] shadow-[inset_0_0_0_2px_var(--px-frame-hi),0_2px_0_0_var(--px-ink)]'
                }`}
              >
                <div
                  className={`absolute inset-x-0 bottom-0 transition-all duration-150 ${
                    soulRejectPulse
                      ? 'bg-[#fb7185] shadow-[inset_0_2px_0_#ffe4e6,inset_0_-2px_0_#be123c]'
                      : 'bg-[#38bdf8] shadow-[inset_0_2px_0_#e0f2fe,inset_0_-2px_0_#0369a1]'
                  }`}
                  style={{
                    height: `${hud.soul}%`,
                    backgroundImage:
                      'repeating-linear-gradient(0deg, transparent 0px, transparent 5px, rgba(6, 20, 44, 0.28) 5px, rgba(6, 20, 44, 0.28) 6px)',
                  }}
                />
                <span className="relative z-10 font-mono text-[10px] font-black text-white [text-shadow:0_1px_0_#09080f,1px_0_0_#09080f,-1px_0_0_#09080f,0_-1px_0_#09080f]">
                  {hud.soul}
                </span>
              </div>

              {/* Live Key + Soul Cost Chips (Spell 25 / Heal 33) */}
              {(() => {
                const spellReady = hud.soul >= 25;
                const noHealBound =
                  !isParkourMode && !trainingMode && getBindingRules(activeBindings).noHeal;
                const healReady = !noHealBound && hud.soul >= 33 && hud.hp < hud.maxHp;
                const spellKeyTxt = formatCompactHudKey(getActionPrimaryLabel(keybinds, 'spell'));
                const healKeyTxt = formatCompactHudKey(getActionPrimaryLabel(keybinds, 'heal'));
                const spellRejected = soulRejectPulse?.kind === 'spell';
                const healRejected = soulRejectPulse?.kind === 'heal';
                return (
                  <div className="flex flex-col gap-0.5 font-mono text-[10.5px] font-black leading-none [@media(max-height:480px)]:text-[10px]">
                    <span
                      title={`灵魂冲击波：按 ${getActionShortLabel(keybinds, 'spell')} 消耗 25 灵魂`}
                      className={`inline-flex items-center justify-between gap-1.5 rounded-[2px] border px-1.5 py-0.5 transition-colors [@media(max-height:480px)]:px-1 [@media(max-height:480px)]:py-0 ${
                        spellRejected
                          ? 'border-rose-400 bg-rose-950/90 text-rose-200'
                          : spellReady
                            ? 'border-sky-400/75 bg-sky-950/80 text-sky-200'
                            : 'border-[var(--px-ink)] bg-[#14111f]/90 text-slate-400'
                      }`}
                    >
                      <span>
                        魂技
                        <span
                          className={
                            showTouchGamepad
                              ? 'hidden'
                              : 'hidden md:inline [@media(pointer:coarse)]:!hidden'
                          }
                        >
                          ·{spellKeyTxt}
                        </span>
                      </span>
                      <span className={spellReady ? 'text-cyan-300' : 'text-slate-500'}>25</span>
                    </span>
                    <span
                      title={
                        noHealBound
                          ? '断泉之锁生效：禁止灵魂回血'
                          : `凝聚灵魂回血：按 ${getActionShortLabel(keybinds, 'heal')} 消耗 33 灵魂恢复 1 格生命`
                      }
                      className={`inline-flex items-center justify-between gap-1.5 rounded-[2px] border px-1.5 py-0.5 transition-colors [@media(max-height:480px)]:px-1 [@media(max-height:480px)]:py-0 ${
                        healRejected
                          ? 'border-rose-400 bg-rose-950/90 text-rose-200'
                          : healReady
                            ? 'border-emerald-400/75 bg-emerald-950/80 text-emerald-200'
                            : 'border-[var(--px-ink)] bg-[#14111f]/90 text-slate-400'
                      }`}
                    >
                      <span>
                        {noHealBound ? (
                          '禁疗'
                        ) : (
                          <>
                            回血
                            <span
                              className={
                                showTouchGamepad
                                  ? 'hidden'
                                  : 'hidden md:inline [@media(pointer:coarse)]:!hidden'
                              }
                            >
                              ·{healKeyTxt}
                            </span>
                          </>
                        )}
                      </span>
                      <span className={healReady ? 'text-emerald-300' : 'text-slate-500'}>
                        {noHealBound ? '--' : '33'}
                      </span>
                    </span>
                  </div>
                );
              })()}
            </div>

            <div className="min-w-0 flex-1">
              <div className="mb-0.5 flex flex-wrap items-center gap-1">
                {bossRushInfo.active && (
                  <span className="inline-flex max-w-full items-center gap-1 rounded-[2px] border border-amber-300 bg-gradient-to-r from-amber-700 via-rose-700 to-red-800 px-1.5 py-0.5 font-mono text-[11px] font-black text-amber-50 [@media(max-height:480px)]:py-0 [@media(max-height:480px)]:text-[10px]">
                    <PixelUiIcon name="crown" size={12} />
                    <span className="truncate">BOSS RUSH · {bossRushInfo.round}/{bossRushInfo.totalRounds}</span>
                  </span>
                )}
                {endlessTowerInfo.active && (
                  <span
                    title={`${stripUiEmojis(endlessTowerInfo.affixName)}：${stripUiEmojis(endlessTowerInfo.affixDesc)}（历史最高：第 ${endlessTowerInfo.bestFloor} 层）`}
                    className="inline-flex max-w-full items-center gap-1 rounded-[2px] border border-violet-300 bg-violet-900/90 px-1.5 py-0.5 font-mono text-[11px] font-black text-violet-50 [@media(max-height:480px)]:py-0 [@media(max-height:480px)]:text-[10px]"
                  >
                    <PixelUiIcon name="dungeon" size={12} />
                    <span className="truncate">无尽 F{endlessTowerInfo.floor} · [{stripUiEmojis(endlessTowerInfo.affixName)}]</span>
                  </span>
                )}
                {trainingMode && (
                  <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[2px] border border-emerald-300 bg-emerald-900/90 px-1.5 py-0.5 font-mono text-[11px] font-black text-emerald-50 [@media(max-height:480px)]:py-0 [@media(max-height:480px)]:text-[10px]">
                    <PixelUiIcon name="sword" size={12} />
                    <span>靶场 · 无限魂</span>
                  </span>
                )}
                <span
                  className={`max-w-full truncate rounded-[2px] border px-1.5 py-0.5 font-mono text-[11px] font-black text-amber-200 [@media(max-height:480px)]:py-0 [@media(max-height:480px)]:text-[10px] ${
                    floorMap.biome.isSecret
                      ? 'border-amber-300 bg-amber-500/20'
                      : 'border-[var(--px-ink)] bg-[var(--px-badge-bg)]'
                  }`}
                >
                  {stripUiEmojis(floorMap.floorCode)} {stripUiEmojis(floorMap.stageName)}
                </span>
                {floorMap.biome.isSecret && !floorMap.stageName.includes('隐藏') && (
                  <span className="inline-flex items-center gap-0.5 rounded-[2px] border border-amber-300 bg-amber-500/25 px-1 py-0.5 text-[11px] font-black text-amber-200 [@media(max-height:480px)]:py-0 [@media(max-height:480px)]:text-[10px]">
                    <PixelUiIcon name="sparkle" size={11} />
                    <span>隐藏</span>
                  </span>
                )}
                <span
                  style={{ borderColor: activeClassDef.badgeColor, color: activeClassDef.badgeColor }}
                  className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-[2px] border bg-[var(--px-badge-bg)] px-1 py-0.5 text-[11px] font-black [@media(max-height:480px)]:py-0 [@media(max-height:480px)]:text-[10px]"
                >
                  <PixelUiIcon name={getClassPixelIcon(activeClassDef.id)} size={12} />
                  <span>{activeClassDef.name}</span>
                </span>
                {(selectedClass === 'summoner' || selectedClass === 'student' || trainingMode) && (
                  <span
                    title={`当前召唤栏位 ${hud.summonSlotsUsed}/${hud.maxSummonSlots}（教官最高升至 10 栏，搭配圣物/羁绊可达 ${MAX_SUMMON_SLOTS} 栏）`}
                    className="inline-flex items-center gap-1 rounded-[2px] border border-cyan-400/60 bg-[var(--px-badge-bg)] px-1 py-0.5 font-mono text-[11px] font-black text-cyan-200 [@media(max-height:480px)]:py-0 [@media(max-height:480px)]:text-[10px]"
                  >
                    <PixelUiIcon name="paw" size={12} />
                    <span>{hud.summonSlotsUsed}/{hud.maxSummonSlots}</span>
                  </span>
                )}
                {ownedRelics.length > 0 && (
                  <button
                    type="button"
                    title={`已持有 ${ownedRelics.length} 枚遗物羁绊：${ownedRelics.map((id) => getRelicDef(id).name).join('、')}`}
                    onClick={() => {
                      soundEngine.playClick();
                      setShowCodex(true);
                    }}
                    className="appearance-none inline-flex cursor-pointer items-center gap-1 rounded-[2px] border border-amber-400/70 bg-[var(--px-badge-bg)] px-1.5 py-0.5 text-[11px] font-black text-amber-200 hover:border-amber-300 [@media(max-height:480px)]:py-0 [@media(max-height:480px)]:text-[10px]"
                  >
                    <PixelUiIcon name="treasure" size={12} />
                    <span>遗物 ×{ownedRelics.length}</span>
                  </button>
                )}
                {ownedRelics.length > 0 &&
                  computeActiveRelicSynergies(ownedRelics).map((syn) => {
                    const synDef = BUILD_SYNERGY_BY_ID[syn.id];
                    const isActive = syn.activeTier >= 2;
                    const isMax = syn.activeTier === 4;
                    const cappedCount = Math.min(4, syn.count);
                    const chipTitle = isMax
                      ? `流派满共鸣 · ${syn.meta.name} (${syn.count}件 · 4件生效)：${syn.meta.tier4Desc}`
                      : isActive
                        ? `流派共鸣激活 · ${syn.meta.name} (${syn.count}/4 · 2件生效)：${syn.meta.tier2Desc}｜满4件：${syn.meta.tier4Desc}`
                        : `流派共鸣蓄势 · ${syn.meta.name} (${syn.count}/4)：再集 1 枚同流派遗物激活 2 件共鸣（${syn.meta.tier2Desc}）`;
                    return (
                      <button
                        type="button"
                        key={syn.id}
                        title={chipTitle}
                        onClick={() => {
                          soundEngine.playClick();
                          setShowCodex(true);
                        }}
                        style={
                          isActive
                            ? {
                                backgroundColor: syn.meta.badgeBg,
                                borderColor: isMax ? '#fde047' : '#facc15',
                                color: isMax ? '#fef08a' : syn.meta.badgeText,
                                boxShadow: isMax
                                  ? '0 0 10px rgba(250, 204, 21, 0.55), inset 0 0 0 1px rgba(254, 240, 138, 0.55)'
                                  : '0 0 7px rgba(250, 204, 21, 0.35), inset 0 0 0 1px rgba(250, 204, 21, 0.35)',
                              }
                            : {
                                borderColor: `${syn.meta.hex}55`,
                              }
                        }
                        className={`appearance-none inline-flex cursor-pointer items-center gap-0.5 rounded-[2px] border px-1.5 py-0.5 text-[10px] font-black transition-all [@media(max-height:480px)]:py-0 ${
                          isActive
                            ? 'hover:brightness-110'
                            : 'bg-[#141022]/85 text-slate-300/80 opacity-85 hover:opacity-100'
                        }`}
                      >
                        <PixelUiIcon name={synDef.icon} size={10} />
                        <span>{syn.meta.shortName}</span>
                        <span className="font-mono text-[10px] opacity-90">
                          {cappedCount}/4
                        </span>
                        {isActive && (
                          <span className="text-[10px] leading-none text-yellow-300">★</span>
                        )}
                      </button>
                    );
                  })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="flex max-w-full flex-wrap items-center gap-0.5">
                  {Array.from({ length: hud.maxHp }).map((_, i) => (
                    <div
                      key={i}
                      className={`flex h-4 w-3.5 shrink-0 items-center justify-center border-2 transition-all [@media(max-height:480px)]:h-3 [@media(max-height:480px)]:w-2.5 ${
                        i < hud.hp
                          ? 'border-[#09080f] bg-[#f8fafc] text-[#09080f] shadow-[inset_0_2px_0_#ffffff,inset_0_-2px_0_#94a3b8,0_2px_0_#09080f]'
                          : 'border-[#09080f] bg-[#1a1626] text-[#3f3856] shadow-[inset_0_2px_0_rgba(0,0,0,0.5)]'
                      }`}
                    >
                      <span className="leading-none font-black"></span>
                    </div>
                  ))}
                  {hud.shields > 0 &&
                    Array.from({ length: hud.shields }).map((_, i) => (
                      <div
                        key={`shield-${i}`}
                        title="星穹护盾（抵挡 1 次伤害）"
                        className="flex h-4 w-3.5 shrink-0 items-center justify-center border-2 border-[#09080f] bg-[#38bdf8] text-[#09080f] shadow-[inset_0_2px_0_#e0f2fe,inset_0_-2px_0_#0284c7,0_2px_0_#09080f] [@media(max-height:480px)]:h-3 [@media(max-height:480px)]:w-2.5"
                      >
                        <PixelUiIcon name="shield" size={10} />
                      </div>
                    ))}
                </div>

                {hud.hp <= 1 && hud.maxHp > 1 && (
                  <span className="inline-flex items-center gap-1 rounded-[2px] border border-rose-400 bg-rose-950/95 px-1.5 py-0.5 text-[11px] font-black text-rose-100 [@media(max-height:480px)]:py-0 [@media(max-height:480px)]:text-[10px]">
                    <PixelUiIcon name="warning" size={12} />
                    <span>残血</span>
                  </span>
                )}

                <span className="inline-flex items-center gap-1 rounded-[2px] border border-amber-400/50 bg-[var(--px-badge-bg)] px-1 py-0.5 font-mono text-[11px] font-black text-amber-200 [@media(max-height:480px)]:py-0 [@media(max-height:480px)]:text-[10px]">
                  <PixelUiIcon name="coin" size={12} />
                  <span>{hud.gold}G</span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-[2px] bg-[var(--px-badge-bg)] px-1 py-0.5 text-[11px] font-bold text-amber-200 [@media(max-height:480px)]:py-0 [@media(max-height:480px)]:text-[10px]">
                  <PixelUiIcon name="chest" size={12} />
                  <span>{hud.totalChests}</span>
                </span>
                <span className="inline-flex items-center gap-0.5 rounded-[2px] bg-[var(--px-badge-bg)] px-1 py-0.5 text-[11px] font-bold text-yellow-200 [@media(max-height:480px)]:py-0 [@media(max-height:480px)]:text-[10px]">
                  <PixelUiIcon name="star" size={11} />
                  <span>{hud.critPct}%</span>
                </span>
                {hud.combo >= 2 && !activeStyleRank && (
                  <span
                    key={hud.comboPopSeq}
                    style={{
                      transform: `scale(${
                        hud.combo >= 20 ? 1.24 : hud.combo >= 10 ? 1.15 : hud.combo >= 5 ? 1.07 : 1
                      })`,
                    }}
                    className={`relative inline-flex origin-left flex-col overflow-hidden rounded-[2px] border px-1.5 py-0.5 font-black transition-transform duration-100 ${
                      hud.combo >= 20
                        ? 'border-amber-300 bg-gradient-to-r from-amber-600/85 to-rose-600/85 text-[10.5px] text-amber-50'
                        : hud.combo >= 10
                        ? 'border-rose-300 bg-rose-700/75 text-[10px] text-rose-50'
                        : 'border-rose-400/60 bg-rose-500/35 text-[11px] text-rose-100'
                    }`}
                  >
                    <span className="inline-flex items-center gap-0.5 tabular-nums">
                      <PixelUiIcon name="sparkle" size={11} />
                      <span>×{hud.combo}</span>
                    </span>
                    <span
                      className="mt-0.5 block h-[2px] bg-amber-300/90 transition-all duration-75"
                      style={{ width: `${Math.max(4, Math.round(hud.comboTimerPct))}%` }}
                    />
                  </span>
                )}
                {activeBindings.length > 0 && (() => {
                  const hudBind = getBindingRules(activeBindings);
                  const matchedPreset = DUNGEON_BINDING_PRESETS.find((preset) =>
                    matchesBindingPreset(activeBindings, preset.bindings),
                  );
                  return (
                    <span
                      title={`深渊束缚契约${matchedPreset ? ` · ${matchedPreset.name}` : ''} (${hudBind.count} 锁 · 蜜罐币 ×${hudBind.honeyMult.toFixed(2)})：${hudBind.active.map((id) => BINDING_MAP[id].name).join(' / ')}`}
                      className={`inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 text-[10px] font-black ${
                        hudBind.isMasteryGlow
                          ? 'border-yellow-300 bg-gradient-to-r from-amber-950/90 to-rose-950/90 text-yellow-200'
                          : 'border-amber-400/70 bg-amber-950/80 text-amber-200'
                      }`}
                    >
                      <PixelUiIcon name="lock" size={11} />
                      <span>{matchedPreset ? matchedPreset.name : `${hudBind.count}锁`}</span>
                      <span className="ml-0.5 font-mono text-[10px] text-amber-300">
                        ×{hudBind.honeyMult.toFixed(2)}
                      </span>
                    </span>
                  );
                })()}
              </div>
            </div>
          </div>

          {/* Slim 4-Tier Rarity Weapon Hotbar */}
          <div className="px-hud-bar no-scrollbar pointer-events-auto max-w-full flex-wrap gap-1 !p-1 [@media(max-height:480px)]:flex-nowrap [@media(max-height:480px)]:gap-0.5 [@media(max-height:480px)]:overflow-x-auto [@media(max-height:480px)]:!p-1">
            {inventory.map((wid, idx) => {
              const w = getFurryWeaponDef(wid);
              const rMeta = RARITY_META[w.rarity];
              const lv = weaponUpgrades[wid] ?? 0;
              const active = idx === activeSlot;
              const wRangeMult = w.classId === 'warrior' ? getWarriorRarityRangeMult(w.rarity) : 1;
              const wQuirk = getWeaponQuirk(w);
              const isChainChannel = w.behavior === 'mageChain';
              const isChargeable =
                w.weaponShape === 'bow' ||
                ((w.classId === 'mage' || w.attackStyle === 'mage') && !isChainChannel);
              const isTrialRelic = trialWeaponIds.includes(w.id);
              return (
                <button
                  key={`${w.id}_${idx}`}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  title={`[${rMeta.label}] ${w.name}${lv > 0 ? ` +${lv}` : ''}${wRangeMult > 1 ? ` · 攻击范围 ×${wRangeMult}` : ''}${wQuirk.kind !== 'none' ? ` · ${wQuirk.label}：${wQuirk.desc}` : ''}${isChainChannel ? ' · 长按持续自动锁敌连锁放电（0.2秒高频判定）' : isChargeable ? ' · 支持长按蓄力（连点普通攻击，长按松开威力/体型/射程大幅提升）' : ''}${isTrialRelic ? ' · 绒锋试炼临时神器（仅本层有效，进入下一层后消散）' : ''}：${w.desc}`}
                  onClick={() => {
                    soundEngine.playClick();
                    if (idx === activeSlot && inspectedWeaponIdx === idx) {
                      setInspectedWeaponIdx(null);
                    } else {
                      setActiveSlot(idx);
                      setInspectedWeaponIdx(idx);
                    }
                  }}
                  style={
                    active
                      ? {
                          boxShadow:
                            'inset 0 2px 0 rgba(255,255,255,0.3), inset 0 -3px 0 rgba(0,0,0,0.45), 0 2px 0 #09080f',
                        }
                      : undefined
                  }
                  className={`flex items-center gap-1 whitespace-nowrap rounded-[2px] border-2 px-1.5 py-0.5 text-[10px] font-black transition-all [@media(max-height:480px)]:shrink-0 [@media(max-height:480px)]:px-1 [@media(max-height:480px)]:py-0 [@media(max-height:480px)]:text-[10px] ${
                    isTrialRelic
                      ? active
                        ? 'border-amber-300 bg-amber-950/90 text-amber-100'
                        : 'border-amber-500/70 bg-amber-950/60 text-amber-200 hover:border-amber-300'
                      : active
                      ? rMeta.borderClass
                      : 'border-[var(--px-ink)] bg-[var(--px-badge-bg)] text-[var(--px-muted)] hover:border-[var(--px-frame-hi)] hover:text-white'
                  }`}
                >
                  <span
                    className={`font-mono text-[11px] opacity-65 ${
                      showTouchGamepad
                        ? 'hidden'
                        : 'hidden md:inline [@media(pointer:coarse)]:!hidden'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <PixelUiIcon name={getWeaponPixelIcon(w)} size={13} />
                  <span className={active ? 'inline whitespace-nowrap' : 'hidden whitespace-nowrap lg:inline'}>{w.name}</span>
                  {isTrialRelic && (
                    <span className="inline-flex items-center gap-0.5 rounded-[2px] bg-amber-400/25 px-1 font-mono text-[11px] text-amber-200">
                      <PixelUiIcon name="clock" size={10} />
                      <span>本层</span>
                    </span>
                  )}
                  {wRangeMult > 1 && (
                    <span className="rounded-[2px] bg-white/15 px-0.5 font-mono text-[11px] text-amber-200">
                      ×{wRangeMult}
                    </span>
                  )}
                  {active && wQuirk.kind !== 'none' && (
                    <span className="inline-flex items-center gap-0.5 rounded-[2px] bg-emerald-500/25 px-1 text-[11px] text-emerald-200 [@media(max-width:639px)_and_(max-height:520px)]:hidden">
                      <PixelUiIcon name="sparkle" size={10} />
                      <span>{wQuirk.label}</span>
                    </span>
                  )}
                  {lv > 0 && <span className="text-[11px] text-amber-300">+{lv}</span>}
                </button>
              );
            })}
          </div>

          {/* Compact Tap-to-Inspect Weapon Stats, Quirk & Lore Card (Touch + Desktop friendly!) */}
          {inspectedWeaponIdx !== null && inventory[inspectedWeaponIdx] && (() => {
            const wid = inventory[inspectedWeaponIdx];
            const w = getFurryWeaponDef(wid);
            const rMeta = RARITY_META[w.rarity];
            const lv = weaponUpgrades[wid] ?? 0;
            const wRangeMult = w.classId === 'warrior' ? getWarriorRarityRangeMult(w.rarity) : 1;
            const wQuirk = getWeaponQuirk(w);
            const isChainChannel = w.behavior === 'mageChain';
            const isChargeable =
              w.weaponShape === 'bow' ||
              ((w.classId === 'mage' || w.attackStyle === 'mage') && !isChainChannel);
            const warriorBonus = selectedClass === 'warrior' ? (talents.summonMastery ?? 0) * 0.12 : 0;
            const talentMult = 1 + (talents.weaponPower ?? 0) * 0.15 + warriorBonus;
            const effDmgVal = Math.round(w.damage * (1 + lv * 0.2) * talentMult * 10) / 10;
            const aps = (1000 / Math.max(80, w.cooldown)).toFixed(1);
            const effRange = Math.round(w.range * wRangeMult);
            return (
              <div
                data-weapon-inspector="true"
                style={{ borderColor: rMeta.hex }}
                className="px-card pointer-events-auto w-[min(276px,calc(100vw-20px))] max-w-full px-2.5 py-2 text-left shadow-[0_6px_0_rgba(0,0,0,0.55)] [@media(max-height:480px)]:max-h-[160px] [@media(max-height:480px)]:overflow-y-auto"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1">
                      <PixelUiIcon name={getWeaponPixelIcon(w)} size={16} />
                      <span className="text-xs font-black text-[var(--px-head-fg)]">{w.name}</span>
                      <span
                        style={{ color: rMeta.hex }}
                        className="rounded-[2px] border border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-1 py-0.5 text-[11px] font-black"
                      >
                        {rMeta.label}
                      </span>
                      {lv > 0 && (
                        <span className="rounded-[2px] bg-amber-500/25 px-1 py-0.5 font-mono text-[11px] font-black text-amber-200">
                          +{lv}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="关闭武器详情"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setInspectedWeaponIdx(null)}
                    className="px-close !h-5 !w-5"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>

                {/* Core Stats Chips */}
                <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[10px] font-black">
                  <span className="inline-flex items-center gap-1 rounded-[2px] border border-rose-400/45 bg-[var(--px-badge-bg)] px-1.5 py-0.5 text-rose-200">
                    <PixelUiIcon name="sword" size={11} />
                    <span>伤害 {effDmgVal}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-[2px] border border-sky-400/45 bg-[var(--px-badge-bg)] px-1.5 py-0.5 text-sky-200">
                    <PixelUiIcon name="sparkle" size={11} />
                    <span>攻速 {aps}/s</span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-[2px] border border-amber-400/45 bg-[var(--px-badge-bg)] px-1.5 py-0.5 text-amber-200">
                    <PixelUiIcon name="compass" size={11} />
                    <span>
                      射程 {effRange}
                      {wRangeMult > 1 ? ` (×${wRangeMult})` : ''}
                    </span>
                  </span>
                  {w.burn && (
                    <span className="inline-flex items-center gap-1 rounded-[2px] border border-orange-400/45 bg-[var(--px-badge-bg)] px-1.5 py-0.5 text-orange-200">
                      <PixelUiIcon name="firework" size={11} />
                      <span>灼烧</span>
                    </span>
                  )}
                  {w.lifestealChance && (
                    <span className="inline-flex items-center gap-1 rounded-[2px] border border-emerald-400/45 bg-[var(--px-badge-bg)] px-1.5 py-0.5 text-emerald-200">
                      <PixelUiIcon name="heart" size={11} />
                      <span>吸血</span>
                    </span>
                  )}
                  {(w.pierce ?? 0) > 0 && (
                    <span className="rounded-[2px] border border-cyan-400/45 bg-[var(--px-badge-bg)] px-1.5 py-0.5 text-cyan-200">
                      穿透 {w.pierce}
                    </span>
                  )}
                  {isChainChannel && (
                    <span className="inline-flex items-center gap-1 rounded-[2px] border border-violet-400/45 bg-[var(--px-badge-bg)] px-1.5 py-0.5 text-violet-200">
                      <PixelUiIcon name="sparkle" size={11} />
                      <span>长按连锁放电</span>
                    </span>
                  )}
                  {isChargeable && (
                    <span className="inline-flex items-center gap-1 rounded-[2px] border border-yellow-400/45 bg-[var(--px-badge-bg)] px-1.5 py-0.5 text-yellow-200">
                      <PixelUiIcon name="sparkle" size={11} />
                      <span>支持蓄力</span>
                    </span>
                  )}
                </div>

                {/* Quirk Effect Description */}
                {wQuirk.kind !== 'none' && (
                  <div className="mt-1.5 rounded-[2px] border border-emerald-400/40 bg-emerald-950/55 px-2 py-1 text-[10px] leading-snug text-emerald-100">
                    <span className="inline-flex items-center gap-1 font-black text-emerald-300">
                      <PixelUiIcon name="star" size={11} />
                      <span>特性 · {wQuirk.label}：</span>
                    </span>
                    <span>{wQuirk.desc}</span>
                  </div>
                )}

                {/* Weapon Flavor Description */}
                <p className="mt-1.5 text-[10px] leading-snug text-[var(--px-muted)]">{w.desc}</p>
              </div>
            );
          })()}

          {/* Compact Non-Blocking Loot / Event Toast (Renders independently of weapon inspector so boss tips & loot are never hidden!) */}
          {lootToast && (
            <div
              data-loot-toast="true"
              className={`pointer-events-none max-w-full sm:max-w-[304px] [@media(max-height:480px)]:max-w-[236px] [@media(max-width:639px)_and_(orientation:portrait)]:fixed [@media(max-width:639px)_and_(orientation:portrait)]:inset-x-2 [@media(max-width:639px)_and_(orientation:portrait)]:z-20 [@media(max-width:639px)_and_(orientation:portrait)]:max-w-[calc(100%-1rem)] ${
                trainingMode
                  ? 'sm:max-xl:mt-5 [@media(max-width:639px)_and_(orientation:portrait)]:top-[calc(50dvh+28.125vw+96px)]'
                  : '[@media(max-width:639px)_and_(orientation:portrait)]:top-[calc(50dvh+28.125vw+6px)]'
              }`}
            >
              <div
                style={
                  lootToast.weapon
                    ? { borderColor: RARITY_META[lootToast.weapon.rarity].hex }
                    : undefined
                }
                className="px-card px-2.5 py-1.5 text-left shadow-[0_4px_0_rgba(0,0,0,0.55)] [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1"
              >
                <div className="flex items-center gap-1.5 text-[11px] leading-snug font-black text-amber-200">
                  <PixelUiIcon name={lootToast.weapon ? getWeaponPixelIcon(lootToast.weapon) : 'chest'} size={13} />
                  <span>{stripUiEmojis(lootToast.title)}</span>
                </div>
                <div className="mt-0.5 text-[10px] leading-snug text-[var(--px-fg)]/85 [@media(max-height:480px)]:line-clamp-1">{stripUiEmojis(lootToast.desc)}</div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========== TRAINING RANGE LIVE DPS METER & 504-WEAPON SWITCHER ========== */}
      {selectedClass && trainingMode && (
        <div className="px-hud-bar fixed top-[76px] z-20 flex-wrap justify-center gap-1.5 px-2.5 py-1.5 sm:top-[76px] xl:top-[52px] sm:right-[max(0.5rem,var(--safe-right))] sm:left-auto sm:translate-x-0 sm:max-w-[calc(100%-1rem)] xl:max-w-[calc(100%-33rem)] [@media(max-height:480px)]:!top-[calc(102px+var(--safe-top))] [@media(max-height:480px)]:!bottom-auto [@media(max-height:480px)]:!max-w-[calc(100%-1rem)] [@media(max-height:480px)]:!gap-1 [@media(max-height:480px)]:!px-2 [@media(max-height:480px)]:!py-1 [@media(max-width:639px)_and_(orientation:portrait)]:top-auto [@media(max-width:639px)_and_(orientation:portrait)]:bottom-[calc(50dvh+28.125vw+48px)] max-sm:left-1/2 max-sm:-translate-x-1/2 max-sm:w-max max-sm:max-w-[calc(100%-1rem)] max-sm:gap-1 max-sm:px-2 max-sm:py-1">
          <div className="flex max-w-full flex-wrap items-center justify-center gap-1.5 text-[10px]">
            <div className="flex flex-col items-center rounded-[2px] border border-emerald-400/50 bg-[var(--px-badge-bg)] px-2 py-0.5 [@media(max-height:480px)]:px-1.5">
              <span className="text-[11px] font-bold text-emerald-300/90 [@media(max-height:480px)]:text-[10px]">实时秒伤 DPS</span>
              <span className="font-mono text-xs font-black text-emerald-200">
                {dpsStats.dps.toFixed(1)}
              </span>
            </div>
            <div className="flex flex-col items-center rounded-[2px] border border-amber-400/50 bg-[var(--px-badge-bg)] px-2 py-0.5 [@media(max-height:480px)]:px-1.5">
              <span className="text-[11px] font-bold text-amber-300/90 [@media(max-height:480px)]:text-[10px]">最高单次伤害</span>
              <span className="font-mono text-xs font-black text-amber-200">
                {dpsStats.maxHit.toFixed(1)}
              </span>
            </div>
            <div className="hidden flex-col items-center rounded-[2px] border border-sky-400/45 bg-[var(--px-badge-bg)] px-2 py-0.5 sm:flex [@media(max-height:480px)]:!hidden">
              <span className="text-[11px] font-bold text-sky-300/90">累计伤害</span>
              <span className="font-mono text-xs font-black text-sky-200">
                {dpsStats.totalDmg.toFixed(1)}
              </span>
            </div>
            <div className="hidden flex-col items-center rounded-[2px] border border-rose-400/45 bg-[var(--px-badge-bg)] px-2 py-0.5 md:flex">
              <span className="text-[11px] font-bold text-rose-300/90">连击数</span>
              <span className="font-mono text-xs font-black text-rose-200">
                {hud.combo} <span className="text-[11px] opacity-70">({dpsStats.hits}次)</span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                soundEngine.playClick();
                resetDpsStats();
              }}
              title="清零实时 DPS、最高单伤、累计伤害与连击数"
              className="px-btn"
            >
              <RotateCcw className="h-3 w-3 text-emerald-300" />
              清零
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                soundEngine.playClick();
                clearAllInputs();
                setTrainingPickerOpen((v) => !v);
              }}
              className="px-btn px-btn-accent"
            >
              <PixelUiIcon name="sword" size={14} />
              <span>切换{TOTAL_WEAPON_COUNT}把武器</span>
            </button>
          </div>
        </div>
      )}

      {/* ========== COMPACT TOP-RIGHT MINI-MAP, CONTROLS & NEON STYLE RANK (Safe-Area Ready!) ========== */}
      {selectedClass && (
        <div
          style={{
            top: 'max(0.5rem, env(safe-area-inset-top))',
            right: 'max(0.5rem, env(safe-area-inset-right))',
          }}
          className={`dungeon-tools pointer-events-none fixed flex flex-col items-end gap-3 ${
            menuOpen ? 'z-[75]' : 'z-20'
          }`}
        >
          <div className="pointer-events-auto flex shrink-0 items-start gap-1.5 [@media(max-height:480px)_and_(max-width:460px)]:flex-col-reverse [@media(max-height:480px)_and_(max-width:460px)]:items-end [@media(max-height:480px)_and_(max-width:460px)]:gap-1">
            {!trainingMode && (
              <DungeonMiniMap
                floorMap={floorMap}
                currentRoomId={roomId || floorMap.startRoomId}
                visitedIds={floorProgress.visited}
                openedChestIds={floorProgress.openedChests}
                usedEventIds={floorProgress.usedEvents}
                roomsWithUnopenedChest={roomsWithUnopenedChest}
                expanded={false}
                onToggleExpand={() => setMapExpanded(true)}
                onFastTravel={(rm) => {
                  if (isParkourModeRef.current) {
                    soundEngine.playLampSwitch(false);
                    spawnText(
                      simRef.current.px,
                      simRef.current.py - 44,
                      '绒锋试炼中不可传送，请沿路线冲刺！',
                      '#f59e0b',
                      true
                    );
                    showLootBanner('绒锋试炼中不可传送', '绒锋试炼中不可传送，请沿路线冲刺！');
                    return;
                  }
                  const safePt = getSafeRoomTeleportSpawn(rm);
                  enterRoom(rm.id, safePt.x, safePt.y);
                }}
              />
            )}

            <div ref={menuContainerRef} className="relative flex flex-col items-end gap-1">
              <div className="px-hud-bar gap-1 !p-1">
                {isParkourMode && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    title={
                      savedFloorCode
                        ? `放弃当前试炼，直接返回已保存的 ${savedFloorCode} 层原进度`
                        : '退出当前试炼，直接返回肉鸽地牢冒险'
                    }
                    onClick={() => {
                      soundEngine.playClick();
                      setMenuOpen(false);
                      returnFromParkour(false);
                    }}
                    className="px-btn !text-emerald-200"
                  >
                    <Undo2 className="h-3 w-3 text-emerald-300" />
                    {savedFloorCode ? `回 ${savedFloorCode}` : '回肉鸽'}
                  </button>
                )}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  title={
                    !isParkourMode && !trainingMode && !bossRushInfo.active && !endlessTowerInfo.active
                      ? `自动保存当前地牢进度并返回${EDITION.isPureGame ? '福瑞小镇' : '小屋'}，下次可点击「继续游戏」接着玩`
                      : '返回上一场景'
                  }
                  onClick={() => handleExitToCabin(true)}
                  className="px-btn px-btn-accent"
                >
                  <Home className="h-3.5 w-3.5" />
                  <span>
                    {!isParkourMode && !trainingMode && !bossRushInfo.active && !endlessTowerInfo.active && !hallOfGodsRef.current.active ? (
                      <>
                        <span className="[@media(max-height:480px)]:hidden">保存</span>返回
                      </>
                    ) : (
                      '返回'
                    )}
                  </span>
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  data-active={menuOpen ? 'true' : undefined}
                  title={`展开/收起地牢菜单（绒锋试炼、世界、图鉴、键位、触控、重开、${EDITION.isPureGame ? '福瑞小镇' : '小屋'}）`}
                  onClick={() => {
                    soundEngine.playClick();
                    setMenuOpen((v) => !v);
                  }}
                  className="px-btn"
                >
                  <PixelUiIcon name="settings" size={14} />
                  <span>菜单</span>
                </button>
              </div>

              {menuOpen && (
                <div
                  onMouseDown={(e) => {
                    menuBackdropDownRef.current = e.button === 0 && e.target === e.currentTarget;
                  }}
                  onClick={(e) => {
                    const shouldClose = menuBackdropDownRef.current;
                    menuBackdropDownRef.current = false;
                    if (shouldClose && e.target === e.currentTarget) {
                      setMenuOpen(false);
                    }
                  }}
                  className="safe-modal-pad fixed inset-0 z-[80] flex items-center justify-center overflow-hidden bg-[#06050c]/68 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
                >
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="暂停菜单"
                    data-gamepad-scope="modal"
                    data-dungeon-internal-dialog="true"
                    onClick={(e) => e.stopPropagation()}
                    className="px-float-drawer grid max-h-full w-[min(372px,100%)] grid-cols-2 gap-1 overflow-y-auto overscroll-contain p-1.5 [@media(max-height:480px)_and_(min-width:480px)]:w-[min(520px,100%)] [@media(max-height:480px)_and_(min-width:480px)]:grid-cols-3 [&>.px-btn]:!min-h-[26px] [&>.px-btn]:!py-1 [&>.px-btn]:text-[11px]"
                  >
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setMenuOpen(false);
                    }}
                    className="px-btn px-btn-accent col-span-2 justify-between [@media(max-height:480px)_and_(min-width:480px)]:col-span-3"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <PixelUiIcon name="play" size={13} />
                      <span>继续战斗</span>
                    </span>
                    <span className="hidden md:inline [@media(pointer:coarse)]:!hidden rounded-[2px] border border-black/30 bg-black/20 px-1.5 py-0.5 font-mono text-[11px] font-black">
                      ESC
                    </span>
                  </button>
                  <button
                    type="button"
                    data-active={touchControlsEnabled ? 'true' : undefined}
                    aria-pressed={touchControlsEnabled}
                    onClick={() => {
                      toggleTouchControls();
                      setMenuOpen(false);
                    }}
                    className="px-btn justify-between"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <PixelUiIcon name="gamepad" size={13} />
                      <span>触控</span>
                    </span>
                    <span
                      className={`rounded-[2px] px-1.5 py-0.5 text-[11px] font-black ${
                        touchControlsEnabled
                          ? 'bg-sky-400/25 text-sky-200'
                          : 'bg-black/35 text-[var(--px-muted)]'
                      }`}
                    >
                      {touchControlsEnabled ? '开启' : '关闭'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={openTouchLayoutEditor}
                    title="自由拖动并缩放虚拟摇杆、攻击键、跳跃键、冲刺键与技能键的位置和大小"
                    className="px-btn justify-between"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <PixelUiIcon name="settings" size={13} />
                      <span>触控布局</span>
                    </span>
                    <span className="rounded-[2px] bg-black/35 px-1 py-0.5 text-[11px] font-black text-cyan-200">
                      拖拽
                    </span>
                  </button>

                  {bossRushInfo.active || trainingMode || endlessTowerInfo.active || hallOfGodsRef.current.active ? (
                    <button
                      type="button"
                      title="切换回普通肉鸽主线冒险（优先继续已保存进度）"
                      onClick={() => {
                        soundEngine.playClick();
                        setMenuOpen(false);
                        clearAllInputs();
                        if (!(readPersistedRoguelikeRun() && resumeSavedRoguelikeRun()) && selectedClass) {
                          startNewRoguelikeRun(selectedClass);
                        }
                      }}
                      className="px-btn justify-start !text-emerald-200"
                    >
                      <Swords className="h-3.5 w-3.5 text-emerald-300" />
                      回主线肉鸽
                    </button>
                  ) : !isParkourMode ? (
                    floorMap.floorCode !== '3-6' ? (
                      <button
                        type="button"
                        title="随时挑战极难《绒锋试炼》（3大难关）！通关可携本职业传奇神器返回当前层继续战斗（神器仅本层有效）"
                        onClick={() => {
                          soundEngine.playClick();
                          setMenuOpen(false);
                          enterParkourMidRun();
                        }}
                        className="px-btn justify-start !text-orange-200"
                      >
                        <Flame className="h-3.5 w-3.5 text-amber-300" />
                        绒锋试炼
                      </button>
                    ) : null
                  ) : (
                    <button
                      type="button"
                      title={
                        savedFloorCode
                          ? `放弃当前试炼，直接返回已保存的 ${savedFloorCode} 层原进度`
                          : '退出当前试炼，直接返回肉鸽地牢冒险'
                      }
                      onClick={() => {
                        soundEngine.playClick();
                        setMenuOpen(false);
                        returnFromParkour(false);
                      }}
                      className="px-btn justify-start !text-emerald-200"
                    >
                      <Undo2 className="h-3.5 w-3.5 text-emerald-300" />
                      {savedFloorCode ? `回 ${savedFloorCode}` : '返回肉鸽'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setMenuOpen(false);
                      clearAllInputs();
                      setHallOfGodsDraft({
                        classId: classRef.current,
                        bindings: [...activeBindingsRef.current],
                      });
                      setHallOfGodsOpen(true);
                    }}
                    title={`打开众神殿堂：切换 ${DUNGEON_BIOMES.length} 生态 Boss 雕像单挑`}
                    className="px-btn justify-start !text-yellow-200"
                  >
                    <PixelUiIcon name="hall" size={14} />
                    <span>众神殿堂</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setMenuOpen(false);
                      clearAllInputs();
                      setShowCodex(true);
                    }}
                    title={`查看 ${TOTAL_WEAPON_COUNT} 武器 / ${TOTAL_BIOME_ENEMY_COUNT} 生态怪 / ${DUNGEON_RELICS.length} 遗物全图鉴`}
                    className="px-btn justify-start"
                  >
                    <PixelUiIcon name="book" size={14} />
                    <span>图鉴</span>
                  </button>

                  {clearRecords.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setMenuOpen(false);
                        clearAllInputs();
                        setVictoryCertificate({ current: clearRecords[0], isFresh: false });
                      }}
                      title="查看历次 3-6 星穹荣耀通关证书与携带武器/天赋/用时记录"
                      className="px-btn justify-between !text-amber-200"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <PixelUiIcon name="trophy" size={14} />
                        通关记录
                      </span>
                      <span className="rounded-[2px] bg-black/35 px-1 py-0.5 font-mono text-[11px] text-yellow-200">
                        {clearRecords.length}次
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setMenuOpen(false);
                      clearAllInputs();
                      setShowKeybinds(true);
                    }}
                    className="px-btn justify-start"
                  >
                    <Keyboard className="h-3.5 w-3.5 text-fuchsia-300" />
                    键位设置
                  </button>

                  <button
                    type="button"
                    data-bgm-mute-toggle="true"
                    title={`当前 BGM：${bgmStatus.title}（${bgmStatus.moodLabel}）· 点击静音/恢复`}
                    onClick={() => {
                      const nextMuted = !dungeonBgmEngine.getStatus().muted;
                      applyDungeonAudioMute(nextMuted, true);
                    }}
                    className="px-btn justify-between"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      {bgmStatus.muted ? (
                        <VolumeX className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                      )}
                      <span className="truncate">{bgmStatus.muted ? '配乐/音效' : bgmStatus.title}</span>
                    </span>
                    <span className="shrink-0 text-[11px] opacity-80">
                      {bgmStatus.muted ? '静音' : bgmStatus.moodLabel}
                    </span>
                  </button>

                  <button
                    type="button"
                    title="循环切换地牢配乐音量（轻 / 中 / 响）"
                    onClick={() => {
                      soundEngine.playClick();
                      dungeonBgmEngine.unlock();
                      const nextVol =
                        bgmStatus.volume < 0.25 ? 0.34 : bgmStatus.volume < 0.5 ? 0.6 : 0.18;
                      dungeonBgmEngine.setVolume(nextVol);
                      if (bgmStatus.muted) applyDungeonAudioMute(false, true);
                    }}
                    className="px-btn justify-between"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <PixelUiIcon name="volume" size={13} />
                      <span>配乐音量</span>
                    </span>
                    <span className="rounded-[2px] bg-black/35 px-1.5 py-0.5 text-[11px] font-black text-sky-200">
                      {Math.round(bgmStatus.volume * 100)}%
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setShakeStrength((prev) => (prev === 1 ? 0.5 : prev === 0.5 ? 0 : 1));
                    }}
                    title="调节屏幕震动强度（game-feel 无障碍舒适设置）"
                    className="px-btn justify-between"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <PixelUiIcon name="warning" size={13} />
                      <span>震动强度</span>
                    </span>
                    <span className="rounded-[2px] bg-black/35 px-1.5 py-0.5 text-[11px] font-black text-amber-200">
                      {!globalScreenShakeEnabled
                        ? '全局关闭'
                        : shakeStrength === 1
                          ? '100%'
                          : shakeStrength === 0.5
                            ? '50%'
                            : '关闭'}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-active={reduceFlash ? 'true' : undefined}
                    aria-pressed={reduceFlash}
                    onClick={() => {
                      soundEngine.playClick();
                      setReduceFlash((v) => !v);
                    }}
                    title="开启后将受击白闪替换为柔和暖光，降低强闪刺激（WCAG 护眼）"
                    className="px-btn justify-between"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <PixelUiIcon name="sun" size={13} />
                      <span>护眼防闪</span>
                    </span>
                    <span
                      className={`rounded-[2px] px-1.5 py-0.5 text-[11px] font-black ${
                        reduceFlash
                          ? 'bg-emerald-500/25 text-emerald-200'
                          : 'bg-black/35 text-[var(--px-muted)]'
                      }`}
                    >
                      {reduceFlash ? '开启' : '关闭'}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-active={crtLevel !== 'off' ? 'true' : undefined}
                    aria-pressed={crtLevel !== 'off'}
                    onClick={() => {
                      soundEngine.playClick();
                      cycleDungeonCrtLevel();
                    }}
                    title="开启复古像素 CRT 扫描线与磷光微栅（WebGL2 零模糊滤镜）"
                    className="px-btn justify-between"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <PixelUiIcon name="gamepad" size={13} />
                      <span>复古CRT</span>
                    </span>
                    <span
                      className={`rounded-[2px] px-1.5 py-0.5 text-[11px] font-black ${
                        crtLevel !== 'off'
                          ? 'bg-sky-500/25 text-sky-200'
                          : 'bg-black/35 text-[var(--px-muted)]'
                      }`}
                    >
                      {crtLevel === 'classic' ? '经典' : crtLevel === 'subtle' ? '轻度' : '关闭'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!selectedClass) return;
                      soundEngine.playSecretUnlock();
                      setMenuOpen(false);
                      clearAllInputs();
                      if (endlessTowerInfo.active) startEndlessTower(selectedClass);
                      else if (hallOfGodsRef.current.active)
                        startHallOfGodsDuel(selectedClass, hallOfGodsRef.current.biomeId, activeBindingsRef.current);
                      else if (bossRushInfo.active) startBossRush(selectedClass);
                      else if (isParkourMode) startParkourChallenge(selectedClass, Boolean(savedRunRef.current));
                      else if (trainingMode) startTrainingRange(selectedClass);
                      else startNewRoguelikeRun(selectedClass);
                    }}
                    title="不退回选人界面，直接以当前职业秒开新一局"
                    className="px-btn justify-start !text-amber-200"
                  >
                    <RotateCcw className="h-3.5 w-3.5 text-amber-300" />
                    秒开重来
                  </button>

                  {EDITION.hasAdminFeatures && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setMenuOpen(false);
                        clearAllInputs();
                        setShowAdminModal(true);
                      }}
                      className={`px-btn justify-start ${adminUnlocked ? '!text-emerald-200' : ''}`}
                    >
                      {adminUnlocked ? (
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                      ) : (
                        <Lock className="h-3.5 w-3.5" />
                      )}
                      {adminUnlocked ? '调试台' : '管理员'}
                    </button>
                  )}

                  <div className="col-span-2 my-0.5 h-[2px] bg-[var(--px-ink)] [@media(max-height:480px)_and_(min-width:480px)]:col-span-3" />

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      persistRunFnRef.current(false);
                      setMenuOpen(false);
                      onOpenMap();
                    }}
                    className="px-btn justify-start"
                  >
                    <MapIcon className="h-3.5 w-3.5 text-sky-300" />
                    世界地图
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      persistRunFnRef.current(false);
                      setMenuOpen(false);
                      clearAllInputs();
                      setTrainingMode(false);
                      trainingModeRef.current = false;
                      setTrainingPickerOpen(false);
                      trainingPickerOpenRef.current = false;
                      resetDpsStats();
                      bossRushRef.current = { active: false, round: 0, totalRounds: BOSS_RUSH_TOTAL_ROUNDS };
    hallOfGodsRef.current = { active: false, biomeId: '', startedAtMs: 0 };
                      bossRushClearedRef.current = false;
                      setBossRushInfo({
                        active: false,
                        round: 0,
                        totalRounds: BOSS_RUSH_TOTAL_ROUNDS,
                        cleared: false,
                        totalHoneyEarned: 0,
                      });
                      resetEndlessTower();
                      setIsParkourMode(false);
                      isParkourModeRef.current = false;
                      savedRunRef.current = null;
                      setSavedFloorCode(null);
                      setBossPostDraft(null);
                      bossPostDraftRef.current = null;
                      setRelicDraftChoices(null);
                      relicDraftRef.current = null;
                      setPopup(null);
                      popupRef.current = null;
                      setShowInstructor(false);
                      clearTransientHudTimersAndBanners();
                      setSelectedClass(null);
                    }}
                    className="px-btn justify-start"
                  >
                    <Swords className="h-3.5 w-3.5 text-amber-300" />
                    {!isParkourMode && !trainingMode && !bossRushInfo.active && !endlessTowerInfo.active && !hallOfGodsRef.current.active
                      ? '保存 / 选职业'
                      : '重开选职业'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      handleExitToCabin(true);
                    }}
                    className="px-btn px-btn-accent col-span-2 justify-center [@media(max-height:480px)_and_(min-width:480px)]:col-span-3"
                  >
                    <Home className="h-3.5 w-3.5" />
                    {!isParkourMode && !trainingMode && !bossRushInfo.active && !endlessTowerInfo.active && !hallOfGodsRef.current.active
                      ? `保存返回${EDITION.isPureGame ? '福瑞小镇' : '小屋'}`
                      : `返回${EDITION.isPureGame ? '福瑞小镇' : '小屋'}`}
                  </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Dead Cells / DMC Floating Pixel Combo Style Rank Plaque (Combo >= 3) */}
          {activeStyleRank && (
            <div
              className={`px-card pointer-events-none relative mt-3 mr-1 w-[208px] shrink-0 overflow-hidden border-2 px-2.5 py-2 transition-all duration-150 max-sm:mt-1 max-sm:w-[172px] max-sm:px-2 max-sm:py-1 [@media(max-height:480px)]:mt-1 [@media(max-height:480px)]:w-[176px] [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1 ${activeStyleRank.borderClass} ${activeStyleRank.bgClass}`}
            >
              {/* Left pixel accent stripe */}
              <div className={`absolute inset-y-0 left-0 w-1.5 ${activeStyleRank.stripeClass}`} />

              <div className="flex items-center gap-2.5 pl-1.5 max-sm:gap-1.5 [@media(max-height:480px)]:gap-1.5">
                {/* Big Stylized Rank Letter with crisp rank-up pop */}
                <div
                  key={`${activeStyleRank.grade}-${hud.comboPopSeq}`}
                  className="anim-style-pop flex min-w-[44px] shrink-0 flex-col items-center justify-center max-sm:min-w-[34px] [@media(max-height:480px)]:min-w-[34px]"
                >
                  <span
                    className={`bg-gradient-to-br bg-clip-text font-black italic tracking-tighter text-transparent ${
                      activeStyleRank.grade.length >= 3
                        ? 'text-2xl leading-none'
                        : activeStyleRank.grade.length === 2
                        ? 'text-[28px] leading-none'
                        : 'text-3xl leading-none'
                    } ${activeStyleRank.gradeClass}`}
                  >
                    {activeStyleRank.grade}
                  </span>
                </div>

                {/* Rank Title, Hit Counter & Active Buff Tag */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className={`truncate text-xs font-black tracking-wide ${activeStyleRank.titleClass}`}>
                      {activeStyleRank.title}
                    </span>
                    <span
                      className={`shrink-0 border-2 border-[var(--px-ink)] px-1.5 py-0.5 font-mono text-[11px] font-black leading-none ${activeStyleRank.hitBadgeClass}`}
                    >
                      {hud.combo} HITS
                    </span>
                  </div>

                  {activeStyleRank.buffTag ? (
                    <div
                      className={`mt-1 inline-flex items-center gap-1 border border-[var(--px-ink)] px-1.5 py-0.5 text-[11px] font-black leading-none max-sm:hidden [@media(max-height:480px)]:hidden ${activeStyleRank.buffClass}`}
                    >
                      <PixelUiIcon name="sparkle" size={11} />
                      <span>{activeStyleRank.buffTag}</span>
                    </div>
                  ) : (
                    <div className="mt-1 text-[11px] font-bold text-[var(--px-muted)] max-sm:hidden [@media(max-height:480px)]:hidden">
                      连击升温 · 16 连击解锁暴击
                    </div>
                  )}
                </div>
              </div>

              {/* Crisp Stepped Pixel Decaying Combo-Timer Bar */}
              <div className="px-bar mt-2 h-2 w-full max-sm:mt-1 [@media(max-height:480px)]:mt-1">
                <div
                  className={`px-bar-fill transition-[width] duration-75 ease-linear ${activeStyleRank.barClass}`}
                  style={{ width: `${hud.comboTimerPct}%` }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Expanded Floor Map Overlay (M key or 全图 button) */}
      {selectedClass && mapExpanded && (
        <DungeonMiniMap
          floorMap={floorMap}
          currentRoomId={roomId || floorMap.startRoomId}
          visitedIds={floorProgress.visited}
          openedChestIds={floorProgress.openedChests}
          usedEventIds={floorProgress.usedEvents}
          roomsWithUnopenedChest={roomsWithUnopenedChest}
          expanded
          onToggleExpand={() => setMapExpanded(false)}
          onFastTravel={(rm) => {
            setMapExpanded(false);
            if (
              simRef.current.deathSequence ||
              simRef.current.floorTransition ||
              simRef.current.hp <= 0
            ) {
              return;
            }
            if (isParkourModeRef.current) {
              soundEngine.playLampSwitch(false);
              spawnText(
                simRef.current.px,
                simRef.current.py - 44,
                '绒锋试炼中不可传送，请沿路线冲刺！',
                '#f59e0b',
                true
              );
              showLootBanner('绒锋试炼中不可传送', '绒锋试炼中不可传送，请沿路线冲刺！');
              return;
            }
            const safePt = getSafeRoomTeleportSpawn(rm);
            enterRoom(rm.id, safePt.x, safePt.y);
          }}
        />
      )}

      {/* Non-Blocking Hollow Knight / Dead Cells Style Boss Intro Pixel Letterbox Curtain (1.3s, NEVER locks input!) */}
      {selectedClass && bossIntroBanner && (() => {
        const reduceMotion = isPixelcoreReducedMotion();
        return (
        <div
          key={bossIntroBanner.key}
          className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
        >
          {/* Top 18px Dark Pixel Cinema Strip */}
          <div
            className={`absolute inset-x-0 top-0 h-[18px] border-b-2 border-[#3b2559] bg-[#080410]/95 ${reduceMotion ? '' : 'px-boss-curtain-top'}`}
          >
            <div className="h-[1px] w-full bg-[#facc15]/45 mt-[15px]" />
          </div>
          {/* Bottom 18px Dark Pixel Cinema Strip */}
          <div
            className={`absolute inset-x-0 bottom-0 h-[18px] border-t-2 border-[#3b2559] bg-[#080410]/95 ${reduceMotion ? '' : 'px-boss-curtain-bottom'}`}
          >
            <div className="h-[1px] w-full bg-[#facc15]/45" />
          </div>
          {/* Centered Ornate Pixel Boss Title Banner with Golden Flanking Rules */}
          <div
            className={`absolute inset-x-0 top-[128px] flex flex-col items-center px-4 max-sm:top-auto max-sm:bottom-[calc(50dvh+28.125vw+4px)] [@media(max-height:480px)]:top-[112px] [@media(max-height:480px)]:bottom-auto ${reduceMotion ? '' : 'px-boss-intro-plaque'}`}
          >
            <div className="relative border-2 border-[#120b1e] bg-[#140c24]/94 px-5 py-2 text-center shadow-[0_4px_0_#07040d,inset_0_0_0_1px_#5b3d85]">
              {/* 4 Corner Gold Pixel Rivets */}
              <span className="absolute -left-[2px] -top-[2px] h-1.5 w-1.5 border border-[#2a170b] bg-[#facc15]" />
              <span className="absolute -right-[2px] -top-[2px] h-1.5 w-1.5 border border-[#2a170b] bg-[#facc15]" />
              <span className="absolute -bottom-[2px] -left-[2px] h-1.5 w-1.5 border border-[#2a170b] bg-[#facc15]" />
              <span className="absolute -bottom-[2px] -right-[2px] h-1.5 w-1.5 border border-[#2a170b] bg-[#facc15]" />
              <div className="flex items-center justify-center gap-2.5">
                <span className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rotate-45 border border-[#2a170b] bg-[#facc15]" />
                  <span className="h-[2px] w-7 bg-gradient-to-r from-transparent via-[#facc15] to-[#fef08a] sm:w-12" />
                </span>
                <PixelUiIcon name="crown" size={16} />
                <span className="text-sm font-black tracking-[0.18em] text-[#fef08a] sm:text-base">
                  {bossIntroBanner.title.replace(/^[\p{Extended_Pictographic}\u2600-\u27BF\uFE0F\s]+/gu, '')}
                </span>
                <PixelUiIcon name="crown" size={16} />
                <span className="flex items-center gap-1">
                  <span className="h-[2px] w-7 bg-gradient-to-l from-transparent via-[#facc15] to-[#fef08a] sm:w-12" />
                  <span className="h-1.5 w-1.5 rotate-45 border border-[#2a170b] bg-[#facc15]" />
                </span>
              </div>
              <div className="mt-1 text-[10px] font-bold tracking-[0.22em] text-[#d8b4fe]">
                {bossIntroBanner.subtitle}
              </div>
            </div>
          </div>
        </div>
        );
      })()}

      {/* Boss P2/P3 Dramatic Cut-In now renders directly on the 60fps dungeon canvas (sim.bossPhaseCutIn) */}

      {/* Room Area Title Banner (Slim & unobtrusive on mobile landscape; yields cleanly while Boss Intro Curtain plays) */}
      {/* Boss Defeat Dramatic Golden Victory Ribbon (1.55s, non-blocking) */}
      {selectedClass && bossDefeatBanner && (
        <div
          key={bossDefeatBanner.key}
          className={`pointer-events-none fixed inset-x-0 top-20 z-30 flex justify-center px-4 sm:top-24 [@media(max-width:639px)_and_(orientation:portrait)]:top-auto [@media(max-width:639px)_and_(orientation:portrait)]:bottom-[calc(50dvh+28.125vw+4px)] ${isPixelcoreReducedMotion() ? '' : 'px-boss-phase-banner'}`}
        >
          <div className="relative border-2 border-[#2a170b] bg-[#2a1608]/95 px-6 py-2.5 text-center shadow-[0_5px_0_#09050c,0_0_0_2px_#facc15,inset_0_0_0_1px_#fef08a]">
            <span className="absolute -left-[2px] -top-[2px] h-1.5 w-1.5 bg-[#fef08a]" />
            <span className="absolute -right-[2px] -top-[2px] h-1.5 w-1.5 bg-[#fef08a]" />
            <span className="absolute -bottom-[2px] -left-[2px] h-1.5 w-1.5 bg-[#fef08a]" />
            <span className="absolute -bottom-[2px] -right-[2px] h-1.5 w-1.5 bg-[#fef08a]" />
            <div className="flex items-center justify-center gap-2 text-sm font-black tracking-[0.2em] text-[#fef08a] sm:text-base">
              <PixelUiIcon name="trophy" size={16} />
              <span>领主讨伐成功</span>
              <PixelUiIcon name="trophy" size={16} />
            </div>
            <div className="mt-1 text-[11px] font-bold tracking-[0.14em] text-[#fde68a]">
              {bossDefeatBanner.title.replace(/^[\p{Extended_Pictographic}\u2600-\u27BF\uFE0F\s]+/gu, '')} · 已被击溃
            </div>
          </div>
        </div>
      )}

      {banner && selectedClass && !trainingMode && !bossIntroBanner && !bossDefeatBanner && (
        <div className="dungeon-room-title pointer-events-none fixed inset-x-0 top-[130px] z-30 flex flex-col items-center [@media(max-height:480px)]:!top-[116px]">
          <div className="px-hud-bar !flex-col !gap-0 px-4 py-1 text-center sm:px-6 sm:py-1.5 [@media(max-height:480px)]:!px-3 [@media(max-height:480px)]:!py-0.5">
            <div className="text-sm font-black tracking-[0.16em] text-[var(--px-head-fg)] sm:text-base [@media(max-height:480px)]:!text-xs">
              {stripUiEmojis(banner.title)}
            </div>
            <div className="text-[11px] font-semibold tracking-[0.2em] text-amber-300/90 [@media(max-height:480px)]:!text-[10px]">
              {stripUiEmojis(banner.sub)}
            </div>
          </div>
        </div>
      )}

      {/* Commercial 16-bit Ornate Arcane Pixel Boss Plaque (Delayed Ghost Damage Bar · 55% P2 / 25% P3 Diamond Pips · Shield Shatter Flash · ZERO Raw Emojis) */}
      {selectedClass && hud.bossMaxHp > 0 && hud.bossHp > 0 && (() => {
        const bossHpPct = Math.max(0, Math.min(100, (hud.bossHp / hud.bossMaxHp) * 100));
        const ghostWidthPct = Math.max(bossHpPct, Math.min(100, bossGhostStateRef.current.ghostPct));
        const inDesperation = hud.bossPhase === 3 || bossHpPct <= 25;
        const inEnrage = !inDesperation && (hud.bossPhase === 2 || bossHpPct <= 55);
        const hasShield = hud.bossShieldMaxHp > 0 && hud.bossShieldHp > 0;
        const shieldPct = hasShield
          ? Math.max(0, Math.min(100, (hud.bossShieldHp / hud.bossShieldMaxHp) * 100))
          : 0;
        const barGradient = hud.bossStaggered
          ? 'from-amber-500 via-yellow-300 to-white'
          : inDesperation
            ? 'from-rose-700 via-red-500 to-amber-300'
            : inEnrage
              ? 'from-fuchsia-700 via-rose-500 to-amber-300'
              : 'from-violet-700 via-fuchsia-500 to-rose-300';
        const rivetColor = bossShieldBreakFlash
          ? 'bg-[#38bdf8]'
          : inDesperation
            ? 'bg-[#ef4444]'
            : 'bg-[#facc15]';
        const plaqueBorder = bossShieldBreakFlash
          ? 'border-[#38bdf8] bg-[#0c273a]/95 shadow-[0_4px_0_#071724,0_0_0_2px_#38bdf8,inset_0_0_0_1px_#bae6fd]'
          : inDesperation
            ? 'border-[#120b1e] bg-[#1d0b16]/95 shadow-[0_4px_0_#07040d,0_0_0_2px_#7f1d1d,inset_0_0_0_1px_#f59e0b]'
            : inEnrage
              ? 'border-[#120b1e] bg-[#1a0d24]/95 shadow-[0_4px_0_#07040d,0_0_0_2px_#701a75,inset_0_0_0_1px_#e879f9]'
              : 'border-[#120b1e] bg-[#150d22]/95 shadow-[0_4px_0_#07040d,0_0_0_2px_#3b2559,inset_0_0_0_1px_#6d4c9c]';
        return (
          <div
            className={`pointer-events-none fixed inset-x-0 z-20 mx-auto max-w-xl px-4 ${
              showTouchGamepad
                ? 'bottom-[calc(3.5rem+var(--safe-bottom))] [@media(max-width:639px)_and_(orientation:portrait)]:bottom-[calc(50dvh+28.125vw+8px)] [@media(max-width:639px)_and_(orientation:portrait)]:top-auto max-sm:px-2 [@media(max-height:480px)]:top-auto [@media(max-height:480px)]:bottom-[max(0.5rem,var(--safe-bottom))] [@media(max-height:480px)]:max-w-[calc(100%-340px-env(safe-area-inset-left)-env(safe-area-inset-right))] [@media(max-height:480px)]:px-1'
                : 'bottom-[calc(3.5rem+var(--safe-bottom))]'
            }`}
          >
            <div
              className={`relative border-2 px-3 py-2 transition-colors duration-150 ${
                showTouchGamepad ? '[@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1' : ''
              } ${plaqueBorder}`}
            >
              {/* 4 Corner Gold / Phase / Shield-Shatter Pixel Rivets */}
              <span className={`absolute -left-[2px] -top-[2px] h-1.5 w-1.5 border border-[#120b1e] ${rivetColor}`} />
              <span className={`absolute -right-[2px] -top-[2px] h-1.5 w-1.5 border border-[#120b1e] ${rivetColor}`} />
              <span className={`absolute -bottom-[2px] -left-[2px] h-1.5 w-1.5 border border-[#120b1e] ${rivetColor}`} />
              <span className={`absolute -bottom-[2px] -right-[2px] h-1.5 w-1.5 border border-[#120b1e] ${rivetColor}`} />

              {/* Crisp Cyan Shield-Shatter Top Highlight Band */}
              {bossShieldBreakFlash && (
                <div
                  aria-hidden="true"
                  className="absolute inset-x-1 top-0.5 h-[2px] bg-gradient-to-r from-sky-400 via-cyan-100 to-sky-400"
                />
              )}

              {/* Header Row: Recessed Boss Crest + Title + Combat Badge + Status Pill + HP Readout */}
              <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-black tracking-wider text-slate-100">
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  {/* Recessed 16-bit Boss Crest Socket */}
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center border-2 border-[#120b1e] bg-[#0b0714] shadow-[inset_0_2px_0_#2b1b47]">
                    <PixelUiIcon name={inDesperation ? 'skull' : 'crown'} size={16} />
                  </span>
                  <span className="truncate text-[13px] font-black tracking-[0.12em] text-[#fef08a]">
                    {hud.bossTitle.replace(/^[\p{Extended_Pictographic}\u2600-\u27BF\uFE0F\s]+/gu, '')}
                  </span>
                  {hud.bossCombatBadge && (
                    <span className="border border-[#475569] bg-[#0b1020]/90 px-1.5 py-0.5 text-[10px] font-bold tracking-normal text-sky-200">
                      {hud.bossCombatBadge}
                    </span>
                  )}
                  {hud.bossStaggered ? (
                    <span className="inline-flex items-center gap-1 border border-[#fde047] bg-[#451a03]/95 px-1.5 py-0.5 text-[11px] tracking-wider text-[#fef08a]">
                      <PixelUiIcon name="sparkle" size={12} />
                      <span>破防易伤 1.6×</span>
                    </span>
                  ) : inDesperation ? (
                    <span className="inline-flex items-center gap-1 border border-[#facc15]/85 bg-[#4c0519]/95 px-1.5 py-0.5 text-[10px] tracking-wider text-[#fef08a]">
                      <PixelUiIcon name="skull" size={12} />
                      <span>P3 终局绝望</span>
                    </span>
                  ) : inEnrage ? (
                    <span className="inline-flex items-center gap-1 border border-[#f43f5e]/85 bg-[#4a044e]/90 px-1.5 py-0.5 text-[10px] tracking-wider text-[#fda4af]">
                      <PixelUiIcon name="sword" size={12} />
                      <span>P2 灾厄觉醒</span>
                    </span>
                  ) : null}
                  {bossShieldBreakFlash && (
                    <span className="inline-flex items-center gap-1 border border-[#38bdf8] bg-[#082f49]/95 px-1.5 py-0.5 text-[10px] tracking-wider text-[#bae6fd]">
                      <PixelUiIcon name="shield" size={12} />
                      <span>护盾击碎</span>
                    </span>
                  )}
                </div>
                <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums text-[#e2e8f0]">
                  {hud.bossHp} / {hud.bossMaxHp}
                </span>
              </div>

              {/* Recessed Arcane Boss HP Bar Track + Delayed White-Gold Ghost Damage Bar + Diamond Phase Pips */}
              <div className="relative h-4 w-full border-2 border-[#090512] bg-[#0b0714] p-[1px] shadow-[inset_0_2px_0_#1e1330]">
                <div className="relative h-full w-full overflow-hidden bg-[#130c1f]">
                  {/* Delayed Ghost Damage Bar (Holds 260ms, drains smoothly at ~38%/sec in luminous white-gold!) */}
                  <div
                    ref={bossGhostBarRef}
                    className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#facc15] via-[#fef08a] to-white"
                    style={{ width: `${ghostWidthPct}%` }}
                  >
                    <div className="h-[2px] w-full bg-white/80" />
                  </div>
                  {/* Active Boss HP Fill */}
                  <div
                    className={`relative h-full bg-gradient-to-r transition-[width] duration-75 ${barGradient}`}
                    style={{ width: `${bossHpPct}%` }}
                  >
                    {/* Crisp 16-bit top pixel sheen & bottom shade */}
                    <div className="h-[2px] w-full bg-white/40" />
                    <div className="absolute inset-x-0 bottom-0 h-[2px] bg-black/30" />
                  </div>
                </div>

                {/* 25% Phase 3 Desperation Milestone Golden Pixel Diamond Pip */}
                <div
                  aria-hidden="true"
                  className="absolute inset-y-[-3px] left-[25%] -translate-x-1/2 flex flex-col items-center justify-between"
                >
                  <span
                    className={`h-2 w-2 rotate-45 border border-[#090512] transition-colors duration-200 ${
                      bossHpPct > 25 ? 'bg-[#facc15]' : 'bg-[#3b261d] opacity-75'
                    }`}
                  />
                  <span
                    className={`w-[2px] flex-1 ${
                      bossHpPct > 25 ? 'bg-[#fef08a]/85' : 'bg-[#1a0e12]/80'
                    }`}
                  />
                </div>

                {/* 55% Phase 2 Calamity Awakening Milestone Golden Pixel Diamond Pip */}
                <div
                  aria-hidden="true"
                  className="absolute inset-y-[-3px] left-[55%] -translate-x-1/2 flex flex-col items-center justify-between"
                >
                  <span
                    className={`h-2 w-2 rotate-45 border border-[#090512] transition-colors duration-200 ${
                      bossHpPct > 55 ? 'bg-[#facc15]' : 'bg-[#3b261d] opacity-75'
                    }`}
                  />
                  <span
                    className={`w-[2px] flex-1 ${
                      bossHpPct > 55 ? 'bg-[#fef08a]/85' : 'bg-[#1a0e12]/80'
                    }`}
                  />
                </div>
              </div>

              {/* Orbiting Shield Core Sub-Bar (ZERO raw emojis!) */}
              {hasShield && (
                <div className="mt-1.5 flex items-center gap-2">
                  <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-black tracking-wider text-cyan-200">
                    <PixelUiIcon name="shield" size={12} />
                    <span>星核护盾</span>
                  </span>
                  <div className="relative h-2.5 flex-1 border border-[#090512] bg-[#081524] p-[1px]">
                    <div className="h-full w-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-sky-500 via-cyan-300 to-white transition-[width] duration-75"
                        style={{ width: `${shieldPct}%` }}
                      />
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] font-bold tabular-nums text-cyan-100">
                    {hud.bossShieldHp}/{hud.bossShieldMaxHp}
                  </span>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Victory Popup */}
      {popup && (
        <div
          onClick={dismissPopup}
          className="safe-modal-pad fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-[#06050c]/78"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={stripUiEmojis(popup.title)}
            data-gamepad-owned="true"
            data-dungeon-internal-dialog="true"
            data-no-fullscreen="true"
            className="px-modal my-auto flex max-h-[calc(100%-16px)] w-full max-w-md cursor-pointer flex-col overflow-hidden text-center"
          >
            <div className="px-modal-head flex-nowrap justify-center">
              <h3 className="flex min-w-0 items-center justify-center gap-1.5 text-base font-black text-[var(--px-head-fg)]">
                <PixelUiIcon name="sparkle" size={16} />
                <span className="truncate">{stripUiEmojis(popup.title)}</span>
              </h3>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
              <div className="flex justify-center">
                <PixelUiIcon name={popup.icon} size={36} />
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-[var(--px-fg)]/90">{stripUiEmojis(popup.desc)}</p>
              <div className="mt-4">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    dismissPopup();
                  }}
                  className="px-btn px-btn-accent"
                >
                  {stripUiEmojis(popup.actionLabel ?? '点击继续探险 ▼')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Narrow Portrait Touch Hint Banner (Handcrafted Pixel Plaque) */}
      {showTouchGamepad && isNarrowPortrait && !trainingMode && inspectedWeaponIdx === null && !portraitHintDismissed && !editingTouchLayout && (
        <div className="fixed left-1/2 z-[35] hidden max-w-[92vw] -translate-x-1/2 max-sm:top-auto max-sm:bottom-[calc(50dvh+28.125vw+50px)] max-sm:block [@media(max-height:520px)]:!hidden">
          <div className="stardew-tag flex items-center gap-2 px-2.5 py-1 text-[10px] font-black">
            <span className="truncate">已开启福瑞触控摇杆 · 横屏视野更佳</span>
            <button
              type="button"
              aria-label="关闭提示"
              onClick={() => setPortraitHintDismissed(true)}
              className="shrink-0 border border-[#2a170b] bg-[#e7b14a] p-0.5 text-[#2a170b] hover:bg-[#fae094]"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}

      {/* Pro Multi-Touch Virtual Gamepad + Live Drag/Scale Layout Editor */}
      {showTouchGamepad && (() => {
        const activeTouchWeapon = inventory[activeSlot] ? getFurryWeaponDef(inventory[activeSlot]) : undefined;
        return (
          <DungeonTouchControls
            mode="dungeon"
            enabled={touchControlsEnabled}
            onDirectionChange={handleTouchDirectionChange}
            onActionChange={handleTouchActionChange}
            activeWeaponShape={activeTouchWeapon?.weaponShape}
            activeWeaponClass={activeTouchWeapon?.classId ?? selectedClass ?? undefined}
            activeWeaponRarity={activeTouchWeapon?.rarity}
            canHeal={
              (isParkourMode || trainingMode || !getBindingRules(activeBindings).noHeal) &&
              hud.soul >= 33 &&
              hud.hp < hud.maxHp
            }
            canSpell={hud.soul >= 25}
            hasMultipleWeapons={inventory.length > 1}
            editMode={editingTouchLayout}
            onCloseEdit={closeTouchLayoutEditor}
          />
        );
      })()}

      {/* Slim Bottom Dynamic Controls Bar (Collapsible into a tiny right-edge arrow so pits & floor traps are 100% visible!) */}
      {selectedClass && !showTouchGamepad && (
        <div className="pointer-events-none fixed right-[max(0.5rem,var(--safe-right))] bottom-[max(0.5rem,var(--safe-bottom))] left-[max(0.5rem,var(--safe-left))] z-20 flex items-center justify-end gap-1.5 lg:justify-between">
          {!bottomBarCollapsed && !menuOpen && !(hud.bossMaxHp > 0 && hud.bossHp > 0) ? (
            <div className="px-plate pointer-events-auto hidden min-w-0 max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 !px-2.5 !py-1 text-[11px] font-semibold text-slate-200 lg:flex">
              <span>
                <b className="text-white">
                  {getActionPrimaryLabel(keybinds, 'moveLeft')}/{getActionPrimaryLabel(keybinds, 'moveRight')}
                </b>{' '}
                移
              </span>
              <span className="opacity-45">·</span>
              <span>
                <b className="text-white">{getActionPrimaryLabel(keybinds, 'jump')}</b> 跳
              </span>
              <span className="opacity-45">·</span>
              <span>
                <b className="text-emerald-300">
                  {getActionPrimaryLabel(keybinds, 'down')}+{getActionPrimaryLabel(keybinds, 'jump')}
                </b>{' '}
                下台
              </span>
              <span className="opacity-45">·</span>
              <span>
                <b className="text-sky-300">{formatCompactHudKey(getActionPrimaryLabel(keybinds, 'attack'))}</b> 攻
              </span>
              <span className="opacity-45">·</span>
              <span>
                <b className="text-fuchsia-300">{getActionPrimaryLabel(keybinds, 'dash')}</b> 冲
              </span>
              <span className="opacity-45">·</span>
              <span>
                <b className="text-cyan-300">{formatCompactHudKey(getActionPrimaryLabel(keybinds, 'spell'))}</b> 魂技
              </span>
              <span className="opacity-45">·</span>
              <span>
                <b className="text-emerald-300">{formatCompactHudKey(getActionPrimaryLabel(keybinds, 'heal'))}</b> 回血
              </span>
              <span className="opacity-45">·</span>
              <span>
                <b className="text-amber-200">1-4</b> 武器
              </span>
              <span className="opacity-45">·</span>
              <span>
                <b className="text-white">{getActionPrimaryLabel(keybinds, 'interact')}</b> 互动
              </span>
              <span className="opacity-45">·</span>
              <span>
                <b className="text-white">M</b> 全图
              </span>
              <span className="opacity-45">·</span>
              <span>
                <b className="text-white">ESC</b> 暂停
              </span>
            </div>
          ) : (
            <div className="hidden lg:block" />
          )}

          <div className="px-hud-bar pointer-events-auto min-w-0 max-w-full overflow-x-auto no-scrollbar !gap-0.5 !p-1 [&>.px-btn]:shrink-0">
            {bottomBarCollapsed ? (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={toggleBottomBarCollapsed}
                title="展开底部工具栏（音乐 / 众神殿堂 / 图鉴 / 改键）"
                aria-label="展开底部工具栏"
                className="px-btn !min-h-[24px] !px-1.5 !py-0.5 text-[10px] !text-amber-200"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={toggleBottomBarCollapsed}
                  title="向右侧收起底部工具栏，腾出下方视野避免掉坑"
                  aria-label="收起底部工具栏"
                  className="px-btn !min-h-[24px] !px-1 !py-0.5 text-[10px] !text-amber-200"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
                {/* Dynamic 24-Biome × 5-Mood Full-Length (~2 Min) 25-Instrument / Suno Hybrid BGM Pill */}
            <button
              type="button"
              data-bgm-mute-toggle="true"
              onMouseDown={(e) => e.preventDefault()}
              title={`当前 BGM：${bgmStatus.title}（${bgmStatus.usingCustomAudio ? '自定义 Suno/ACE-Step 音频' : bgmStatus.instrumentLabel} · ${bgmStatus.moodLabel} · 完整版 ${bgmStatus.durationText} · ${bgmStatus.sectionLabel} · ${bgmStatus.bpm} BPM）· 左键切换静音，右键循环音量（${Math.round(bgmStatus.volume * 100)}%）`}
              onClick={() => {
                const nextMuted = !dungeonBgmEngine.getStatus().muted;
                applyDungeonAudioMute(nextMuted, true);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                dungeonBgmEngine.unlock();
                const nextVol =
                  bgmStatus.volume < 0.25 ? 0.34 : bgmStatus.volume < 0.5 ? 0.6 : 0.18;
                dungeonBgmEngine.setVolume(nextVol);
                if (bgmStatus.muted) applyDungeonAudioMute(false, true);
              }}
              className={`px-btn !min-h-[24px] !px-1.5 !py-0.5 text-[10px] ${
                bgmStatus.muted
                  ? 'opacity-70'
                  : bgmStatus.mood === 'boss'
                  ? '!border-rose-400/80 !text-rose-200'
                  : bgmStatus.mood === 'combat'
                  ? '!text-orange-200'
                  : bgmStatus.mood === 'treasure'
                  ? '!text-amber-200'
                  : bgmStatus.mood === 'special'
                  ? '!text-violet-200'
                  : '!text-emerald-200'
              }`}
            >
              {bgmStatus.muted ? (
                <VolumeX className="h-3 w-3 shrink-0 text-slate-400" />
              ) : (
                <Volume2 className="h-3 w-3 shrink-0" />
              )}
              <span className="hidden max-w-[76px] truncate sm:inline">{bgmStatus.title}</span>
              {!bgmStatus.muted && (bgmStatus.usingCustomAudio || bgmStatus.instrumentLabel) && (
                <span className="hidden max-w-[92px] truncate rounded-[2px] bg-black/30 px-1 text-[10px] text-sky-200 2xl:inline-flex 2xl:items-center 2xl:gap-1">
                  {bgmStatus.usingCustomAudio ? (
                    <>
                      <PixelUiIcon name="music" size={11} />
                      <span>原声</span>
                    </>
                  ) : (
                    bgmStatus.instrumentLabel
                  )}
                </span>
              )}
              <span className="hidden rounded-[2px] bg-black/35 px-1 text-[10px] opacity-85 sm:inline">
                {bgmStatus.muted ? '静音' : bgmStatus.moodLabel}
              </span>
            </button>
            {isParkourMode ? (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  soundEngine.playClick();
                  returnFromParkour(false);
                }}
                title={
                  savedFloorCode
                    ? `放弃当前试炼，返回已保存的 ${savedFloorCode} 层原进度`
                    : '退出当前试炼，返回肉鸽主线地牢'
                }
                className="px-btn !min-h-[24px] !px-1.5 !py-0.5 text-[10px] !text-emerald-200"
              >
                <Swords className="h-3 w-3 shrink-0" />
                {savedFloorCode ? `回 ${savedFloorCode}` : '回主线'}
              </button>
            ) : trainingMode || endlessTowerInfo.active || bossRushInfo.active || hallOfGodsRef.current.active ? (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  soundEngine.playClick();
                  clearAllInputs();
                  if (!(readPersistedRoguelikeRun() && resumeSavedRoguelikeRun()) && selectedClass) {
                    startNewRoguelikeRun(selectedClass);
                  }
                }}
                title="返回标准肉鸽主线地牢（优先继续已保存进度）"
                className="px-btn !min-h-[24px] !px-1.5 !py-0.5 text-[10px]"
              >
                <Swords className="h-3 w-3 shrink-0" />
                回主线
              </button>
            ) : floorMap.floorCode !== '3-6' ? (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  soundEngine.playClick();
                  enterParkourMidRun();
                }}
                title="暂存当前地牢进度，进入绒锋试炼跑酷挑战"
                className="px-btn !min-h-[24px] !px-1.5 !py-0.5 text-[10px] !text-rose-200"
              >
                <Compass className="h-3 w-3 shrink-0" />
                跑酷
              </button>
            ) : null}
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                soundEngine.playClick();
                clearAllInputs();
                setHallOfGodsDraft({ classId: classRef.current, bindings: [...activeBindingsRef.current] });
                setHallOfGodsOpen(true);
              }}
              title={`打开众神殿堂：切换 ${DUNGEON_BIOMES.length} 生态 Boss 雕像单挑`}
              className="px-btn !min-h-[24px] !px-1.5 !py-0.5 text-[10px] !text-yellow-200"
            >
              <PixelUiIcon name="hall" size={12} />
              <span>殿堂</span>
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                soundEngine.playClick();
                clearAllInputs();
                setShowCodex(true);
              }}
              title={`查看 ${TOTAL_WEAPON_COUNT} 武器 / ${TOTAL_BIOME_ENEMY_COUNT} 生态怪 / ${DUNGEON_RELICS.length} 遗物全图鉴`}
              className="px-btn !min-h-[24px] !px-1.5 !py-0.5 text-[10px]"
            >
              <PixelUiIcon name="book" size={12} />
              <span>图鉴</span>
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                soundEngine.playClick();
                clearAllInputs();
                setShowKeybinds(true);
              }}
              className="px-btn !min-h-[24px] !px-1.5 !py-0.5 text-[10px]"
            >
              <Keyboard className="h-3 w-3 shrink-0" />
              改键
            </button>
            {EDITION.hasAdminFeatures && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  soundEngine.playClick();
                  clearAllInputs();
                  setShowAdminModal(true);
                }}
                className={`px-btn !min-h-[24px] !px-1.5 !py-0.5 text-[10px] ${
                  adminUnlocked ? '!text-emerald-200' : ''
                }`}
              >
                {adminUnlocked ? <ShieldCheck className="h-3 w-3 shrink-0 text-emerald-300" /> : <Lock className="h-3 w-3 shrink-0" />}
                {adminUnlocked ? '调试台' : '管理员'}
              </button>
            )}
              </>
            )}
          </div>
        </div>
      )}

      {/* 5-Class Roguelike Start Screen (Portaled with built-in mobile scroll support) */}
      {selectedClass === null && (
          <FurryClassSelectModal
            initialClass={savedRunSummary?.classId ?? classRef.current}
            savedRunSummary={savedRunSummary}
            onContinueRun={resumeSavedRoguelikeRun}
            onStartRun={startNewRoguelikeRun}
            onStartParkour={startParkourChallenge}
            onStartBossRush={startBossRush}
            onOpenHallOfGods={(clsId, binds) => {
              setHallOfGodsDraft({ classId: clsId, bindings: binds ?? [] });
              setHallOfGodsOpen(true);
            }}
            onStartTraining={startTrainingRange}
            onStartEndless={startEndlessTower}
            clearRecordCount={clearRecords.length}
            onOpenClearRecords={() => {
              if (clearRecords.length > 0) {
                setVictoryCertificate({ current: clearRecords[0], isFresh: false });
              }
            }}
            onExitToCabin={() => handleExitToCabin(false)}
            suspended={hallOfGodsOpen || victoryCertificate !== null}
          />
      )}

      {/* Hall of Gods — 24 Biome Boss Statues Solo Duel Selector */}
      {hallOfGodsOpen && (
        <Suspense fallback={null}>
          <HallOfGodsModal
            initialClass={hallOfGodsDraft.classId}
            initialBindings={hallOfGodsDraft.bindings}
            onChallengeBoss={startHallOfGodsDuel}
            onClose={() => {
              setHallOfGodsOpen(false);
              if (floorMapRef.current?.floorCode === '众神殿堂' && !hallOfGodsRef.current?.active) {
                clearAllInputs();
                clearTransientHudTimersAndBanners();
                showClassSelectRef.current = true;
                setSelectedClass(null);
              }
            }}
          />
        </Suspense>
      )}

      {/* Training Range Searchable 504-Weapon Picker Drawer */}
      {selectedClass && trainingMode && trainingPickerOpen && (
        <div
          ref={trainingPickerDialogRef}
          onPointerDown={(e) => {
            trainingPickerBackdropDownRef.current =
              e.button === 0 &&
              e.target === e.currentTarget &&
              !e.currentTarget.querySelector('.px-modal[data-px-fullscreen="true"]');
          }}
          onClick={(e) => {
            const shouldClose = trainingPickerBackdropDownRef.current;
            trainingPickerBackdropDownRef.current = false;
            if (
              shouldClose &&
              e.target === e.currentTarget &&
              !e.currentTarget.querySelector('.px-modal[data-px-fullscreen="true"]')
            ) {
              setTrainingPickerOpen(false);
            }
          }}
          className="safe-modal-pad fixed inset-0 z-[75] flex items-center justify-center overflow-y-auto bg-[#06050c]/82"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="柯基教官武器库"
            onClick={(e) => e.stopPropagation()}
            className="px-modal my-auto max-h-[calc(100%-16px)] w-full max-w-4xl"
          >
            {/* Header */}
            <div className="px-modal-head flex-nowrap gap-1.5 px-2.5 py-2 sm:gap-2 sm:px-4 sm:py-2.5">
              <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                <h3 className="flex min-w-0 items-center gap-1.5 text-sm font-black text-[var(--px-head-fg)] sm:text-base">
                  <PixelUiIcon name="sword" size={18} />
                  <span className="truncate">柯基教官武器库</span>
                </h3>
                <span className="px-plate shrink-0 whitespace-nowrap font-mono text-[10px]">
                  {filteredTrainingWeapons.length}/{TOTAL_WEAPON_COUNT}
                  <span className="hidden sm:inline"> · {MAX_SUMMON_SLOTS}召唤位</span>
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                <label className="px-plate hidden cursor-pointer gap-1.5 text-[11px] sm:inline-flex">
                  <input
                    type="checkbox"
                    checked={pickerAutoClose}
                    onChange={(e) => setPickerAutoClose(e.target.checked)}
                    className="accent-amber-400"
                  />
                  选完关闭
                </label>
                <button
                  type="button"
                  aria-label="清空召唤"
                  title="清空召唤"
                  onClick={() => {
                    soundEngine.playClick();
                    simRef.current.minions = [];
                    setHud((prev) => ({ ...prev, summonSlotsUsed: 0 }));
                    spawnText(simRef.current.px, simRef.current.py - 42, '已清空当前召唤物', '#38bdf8');
                  }}
                  className="px-btn !px-2 sm:!px-2.5"
                >
                  <PixelUiIcon name="trash" size={13} />
                  <span className="hidden sm:inline">清空召唤</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTrainingPickerOpen(false)}
                  aria-label="关闭武器库"
                  className="px-close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Search & Filters */}
            <div className="flex flex-col gap-2 border-b-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-2.5 py-2 sm:px-4 sm:py-2.5">
              <div className="flex items-center gap-1.5">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--px-muted)]" />
                  <input
                    type="text"
                    aria-label="搜索武器"
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value)}
                    placeholder="搜索武器中文名、英文名或特性描述..."
                    className="w-full border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] py-1.5 pr-8 pl-8 text-xs font-bold text-[var(--px-fg)] placeholder-[var(--px-muted)] outline-none focus:border-[var(--px-accent)]"
                  />
                  {pickerSearch && (
                    <button
                      type="button"
                      aria-label="清空搜索"
                      title="清空搜索"
                      onClick={() => setPickerSearch('')}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[var(--px-muted)] hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <label className="px-plate inline-flex shrink-0 cursor-pointer items-center gap-1 text-[10px] sm:hidden">
                  <input
                    type="checkbox"
                    checked={pickerAutoClose}
                    onChange={(e) => setPickerAutoClose(e.target.checked)}
                    className="accent-amber-400"
                  />
                  选完关闭
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                {/* Class filter */}
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      { id: 'all', label: '全部职业', icon: null },
                      { id: 'warrior', label: '战士', icon: 'sword' },
                      { id: 'ranger', label: '射手', icon: 'bow' },
                      { id: 'mage', label: '法师', icon: 'wand' },
                      { id: 'summoner', label: '召唤师', icon: 'paw' },
                      { id: 'student', label: '学生', icon: 'book' },
                    ] as ReadonlyArray<{ id: 'all' | FurryClassId; label: string; icon: PixelUiIconName | null }>
                  ).map((cf) => (
                    <button
                      key={cf.id}
                      type="button"
                      data-active={pickerClass === cf.id ? 'true' : undefined}
                      aria-pressed={pickerClass === cf.id}
                      onClick={() => {
                        soundEngine.playClick();
                        setPickerClass(cf.id);
                      }}
                      className={`px-btn ${pickerClass === cf.id ? 'px-btn-accent' : ''}`}
                    >
                      {cf.icon && <PixelUiIcon name={cf.icon} size={12} />}
                      <span>{cf.label}</span>
                    </button>
                  ))}
                </div>

                {/* Rarity filter */}
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      { id: 'all', label: '全部品质' },
                      { id: 'common', label: '普通' },
                      { id: 'fine', label: '精致' },
                      { id: 'epic', label: '史诗' },
                      { id: 'legendary', label: '传奇' },
                    ] as const
                  ).map((rf) => (
                    <button
                      key={rf.id}
                      type="button"
                      data-active={pickerRarity === rf.id ? 'true' : undefined}
                      aria-pressed={pickerRarity === rf.id}
                      onClick={() => {
                        soundEngine.playClick();
                        setPickerRarity(rf.id);
                      }}
                      className={`px-btn ${pickerRarity === rf.id ? 'px-btn-accent' : ''}`}
                    >
                      {rf.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Scrollable Weapon Grid */}
            <div className="grid flex-1 grid-cols-1 gap-2 overflow-y-auto p-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredTrainingWeapons.map((w) => {
                const rm = RARITY_META[w.rarity];
                const inHotbarIdx = inventory.indexOf(w.id);
                const isEquipped = inHotbarIdx !== -1 && inHotbarIdx === activeSlot;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => equipTrainingWeapon(w)}
                    style={{ borderColor: isEquipped ? '#34d399' : rm.hex }}
                    className={`px-card flex flex-col p-2.5 text-left transition hover:-translate-y-0.5 hover:brightness-110 ${
                      isEquipped ? 'ring-1 ring-emerald-300' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <PixelUiIcon name={getWeaponPixelIcon(w)} size={18} />
                        <span className="truncate text-xs font-black text-[var(--px-head-fg)]">{w.name}</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <PixelUiIcon name={getClassPixelIcon(w.classId)} size={12} />
                        <span className={`border px-1.5 py-0.5 text-[11px] font-black ${rm.badgeClass}`}>
                          {rm.label}
                        </span>
                      </div>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-[var(--px-fg)]/80">
                      {w.desc}
                    </p>
                    <div className="mt-auto flex items-center justify-between pt-1.5 font-mono text-[11px] text-[var(--px-muted)]">
                      <span>
                        伤害 <b className="text-amber-300">{w.damage}</b> · 冷却{' '}
                        <b className="text-sky-300">{w.cooldown}ms</b>
                      </span>
                      {inHotbarIdx !== -1 ? (
                        <span className="inline-flex items-center gap-1 border border-emerald-400/60 bg-emerald-500/25 px-1.5 py-0.5 font-sans text-[11px] font-black text-emerald-200">
                          {isEquipped ? (
                            <>
                              <PixelUiIcon name="check" size={11} />
                              <span>手持({inHotbarIdx + 1})</span>
                            </>
                          ) : (
                            `槽位 ${inHotbarIdx + 1}`
                          )}
                        </span>
                      ) : (
                        <span className="text-amber-300">点击装备 →</span>
                      )}
                    </div>
                  </button>
                );
              })}
              {filteredTrainingWeapons.length === 0 && (
                <div className="col-span-full py-12 text-center text-xs text-[var(--px-muted)]">
                  没有找到匹配的武器，试试清空搜索词或切换筛选条件吧！
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Endless Abyss Tower Floor Clear Intermission Reward Modal */}
      {selectedClass && endlessTowerInfo.active && endlessIntermission && (
        <div className="safe-modal-pad fixed inset-0 z-[75] flex items-center justify-center overflow-y-auto bg-[#06050c]/84">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="无尽深渊层间奖励"
            className="px-modal my-auto max-h-[calc(100%-16px)] w-full max-w-3xl"
          >
            <div className="px-modal-head flex-nowrap gap-2 px-4 py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <PixelUiIcon name="dungeon" size={18} />
                <h3 className="truncate text-sm font-black text-[var(--px-head-fg)] sm:text-base">
                  无尽深渊 · 第 {endlessIntermission.clearedFloor} 层肃清
                </h3>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <span className="px-plate inline-flex shrink-0 whitespace-nowrap items-center gap-1 font-mono text-[10px] text-amber-200">
                  <PixelUiIcon name="honey" size={12} />
                  <span>
                    +{endlessIntermission.honeyEarned}
                    {endlessIntermission.bonusHoney > 0
                      ? ` (含词缀/香囊+${endlessIntermission.bonusHoney})`
                      : ''}
                  </span>
                </span>
                <span className="px-plate hidden shrink-0 whitespace-nowrap items-center gap-1 text-[10px] text-emerald-200 sm:inline-flex">
                  <PixelUiIcon name={getBindingRules(activeBindings).noHeal ? 'lock' : 'heart'} size={12} />
                  <span>
                    {getBindingRules(activeBindings).noHeal
                      ? '断泉锁生效 · 魂补满'
                      : `+${endlessIntermission.healAmt} HP · 满魂`}
                  </span>
                </span>
                <span className="px-plate inline-flex shrink-0 whitespace-nowrap items-center gap-1 font-mono text-[10px] text-fuchsia-200">
                  <PixelUiIcon name="trophy" size={12} />
                  <span>
                    最佳 F{endlessIntermission.bestFloor}
                    {endlessIntermission.isNewRecord ? ' NEW!' : ''}
                  </span>
                </span>
              </div>
            </div>

            <div className="overflow-y-auto p-3 text-center sm:p-4">
              <p className="text-xs font-bold text-[var(--px-muted)]">
                {endlessIntermission.claimed ? (
                  <span className="inline-flex items-center justify-center gap-1">
                    <PixelUiIcon name="check" size={12} />
                    <span>
                      已领取：{stripUiEmojis(endlessIntermission.claimedSummary ?? '')} — 准备好迎战第{' '}
                      {endlessIntermission.nextFloor} 层！
                    </span>
                  </span>
                ) : (
                  `任选 1 枚圣物羁绊，或领取下方高阶武器强化（踏入第 ${endlessIntermission.nextFloor} 层）`
                )}
              </p>

              {/* 3-Choice Relics */}
              {endlessIntermission.relicChoices.length > 0 && (
                <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {endlessIntermission.relicChoices.map((rel) => {
                    const rm = RELIC_RARITY_META[rel.rarity];
                    const synMeta = RELIC_SYNERGY_META[rel.synergy];
                    const curSynCount = ownedRelics.filter((id) => getRelicDef(id).synergy === rel.synergy).length;
                    const nextSynCount = curSynCount + 1;
                    const willTriggerTier = nextSynCount === 2 ? 2 : nextSynCount === 4 ? 4 : 0;
                    return (
                      <button
                        key={rel.id}
                        type="button"
                        disabled={endlessIntermission.claimed}
                        onClick={() => {
                          if (!endlessIntermissionRef.current || endlessIntermissionRef.current.claimed) return;
                          endlessIntermissionRef.current = { ...endlessIntermissionRef.current, claimed: true };
                          soundEngine.playSecretUnlock();
                          markRelicDiscovered(rel.id);
                          const prevOwned = ownedRelicsRef.current;
                          const prevBonuses = computeRelicBonuses(prevOwned);
                          const nextOwned = [...prevOwned, rel.id];
                          setOwnedRelics(nextOwned);
                          ownedRelicsRef.current = nextOwned;
                          const sim = simRef.current;
                          const nb = computeRelicBonuses(nextOwned);
                          const bRules = getBindingRules();
                          const hpDelta = nb.extraMaxHp - prevBonuses.extraMaxHp;
                          if (hpDelta !== 0) {
                            const prevMaxHp = sim.maxHp;
                            const hpCap = bRules.maxHpCap ?? DEFAULT_MAX_HP_CAP;
                            sim.maxHp =
                              hpDelta > 0 && bRules.maxHpCap === null
                                ? Math.max(sim.maxHp, Math.min(hpCap, sim.maxHp + hpDelta))
                                : Math.max(1, Math.min(hpCap, sim.maxHp + hpDelta));
                            const actualHpGain = Math.max(0, sim.maxHp - prevMaxHp);
                            sim.hp = bRules.noHeal
                              ? Math.min(sim.maxHp, sim.hp)
                              : Math.max(1, Math.min(sim.maxHp, sim.hp + actualHpGain));
                          }
                          const summonDelta = nb.extraSummonSlots - prevBonuses.extraSummonSlots;
                          if (summonDelta > 0) {
                            sim.maxSummonSlots = Math.min(MAX_SUMMON_SLOTS, sim.maxSummonSlots + summonDelta);
                          }
                          setHud((prev) => ({
                            ...prev,
                            hp: sim.hp,
                            maxHp: sim.maxHp,
                            maxSummonSlots: sim.maxSummonSlots,
                          }));
                          spawnText(sim.px, sim.py - 46, `获得遗物【${rel.name}】!`, rm.hex, true);
                          triggerRelicSynergyFeedback(prevOwned, nextOwned);
                          const updated: EndlessIntermissionState = {
                            ...endlessIntermission,
                            claimed: true,
                            claimedSummary: rel.name,
                          };
                          endlessIntermissionRef.current = updated;
                          setEndlessIntermission(updated);
                        }}
                        style={{ borderColor: rm.hex }}
                        className={`px-card flex flex-col items-center p-2.5 text-center transition ${
                          endlessIntermission.claimed
                            ? 'cursor-not-allowed opacity-45'
                            : 'hover:-translate-y-1 hover:brightness-110'
                        }`}
                      >
                        <PixelUiIcon name={getRelicPixelIcon(rel.rarity)} size={24} />
                        <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1">
                          <span className={`border px-1.5 py-0.5 text-[10px] font-black ${rm.badgeClass}`}>
                            {rm.label}
                          </span>
                          <span
                            style={{
                              backgroundColor: synMeta.badgeBg,
                              borderColor: synMeta.badgeBorder,
                              color: synMeta.badgeText,
                            }}
                            className="border px-1.5 py-0.5 text-[10px] font-black"
                          >
                            {synMeta.shortName} {nextSynCount}/{nextSynCount > 2 ? 4 : 2}
                          </span>
                        </div>
                        {willTriggerTier > 0 && (
                          <span
                            style={{ color: synMeta.hex }}
                            className="mt-1 text-[10px] font-black"
                          >
                            ★ 立即激活 {willTriggerTier} 件共鸣！
                          </span>
                        )}
                        <div className="mt-1 text-sm font-black text-[var(--px-head-fg)]">{rel.name}</div>
                        <div className="mt-0.5 text-xs font-bold text-amber-300">{rel.shortStat}</div>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--px-fg)]/80">{rel.desc}</p>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* High-Tier Class Weapon Upgrade Option */}
              <div className="mt-3">
                {endlessIntermission.weaponOffer ? (
                  (() => {
                    const w = endlessIntermission.weaponOffer;
                    const rm = RARITY_META[w.rarity];
                    const invFull = inventory.length >= 6;
                    const alreadyOwned = inventory.includes(w.id);
                    const needsReplace = invFull && !alreadyOwned;
                    return (
                      <div>
                        {needsReplace && !endlessIntermission.claimed && (
                          <div className="mb-2 flex flex-wrap items-center justify-center gap-1 border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-2.5 py-1.5 text-[10px]">
                            <span className="mr-1 font-bold text-amber-200">
                              武器栏已满 (6/6)，选择替换槽位（默认最弱槽）：
                            </span>
                            {inventory.map((wid, idx) => {
                              const slotW = getFurryWeaponDef(wid);
                              const slotRm = RARITY_META[slotW.rarity];
                              const isTarget = endlessIntermission.replaceSlotIdx === idx;
                              return (
                                <button
                                  key={`${wid}_${idx}`}
                                  type="button"
                                  onClick={() => {
                                    const cur = endlessIntermissionRef.current;
                                    if (!cur || cur.claimed) return;
                                    endlessIntermissionRef.current = { ...cur, replaceSlotIdx: idx };
                                    soundEngine.playClick();
                                    setEndlessIntermission((prev) =>
                                      prev ? { ...prev, replaceSlotIdx: idx } : prev
                                    );
                                  }}
                                  style={{ borderColor: isTarget ? '#fde047' : slotRm.hex }}
                                  className={`inline-flex items-center gap-1 border-2 px-1.5 py-0.5 font-bold transition ${
                                    isTarget
                                      ? 'bg-amber-500/30 text-yellow-100 ring-1 ring-yellow-300'
                                      : 'bg-[#141021] text-slate-300 opacity-85 hover:opacity-100'
                                  }`}
                                >
                                  <span>[{idx + 1}]</span>
                                  <PixelUiIcon name={getWeaponPixelIcon(slotW)} size={11} />
                                  <span>{slotW.name}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                        <button
                          type="button"
                          disabled={endlessIntermission.claimed}
                          onClick={() => {
                            const cur = endlessIntermissionRef.current;
                            if (!cur || cur.claimed) return;
                            endlessIntermissionRef.current = { ...cur, claimed: true };
                            soundEngine.playSecretUnlock();
                            if (inventoryRef.current.length >= 6 && !inventoryRef.current.includes(w.id)) {
                              setActiveSlot(cur.replaceSlotIdx);
                              activeSlotRef.current = cur.replaceSlotIdx;
                            }
                            const sim = simRef.current;
                            equipOrDropWeapon(w, `无尽深渊 F${cur.clearedFloor} 战利品`, sim.px, sim.py);
                            const updated: EndlessIntermissionState = {
                              ...cur,
                              claimed: true,
                              claimedSummary: `${w.name} (${rm.label})`,
                            };
                            endlessIntermissionRef.current = updated;
                            setEndlessIntermission(updated);
                          }}
                          style={{ borderColor: rm.hex }}
                          className={`px-card flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-left transition ${
                            endlessIntermission.claimed
                              ? 'cursor-not-allowed opacity-45'
                              : 'hover:brightness-110'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <PixelUiIcon name={getWeaponPixelIcon(w)} size={28} />
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className={`border px-1.5 py-0.5 text-[10px] font-black ${rm.badgeClass}`}>
                                  高阶武器 · {rm.label}
                                </span>
                                {endlessIntermission.affixId === 'armored' && (
                                  <span className="px-plate inline-flex items-center gap-1 text-[10px] text-sky-200">
                                    <PixelUiIcon name="shield" size={11} />
                                    <span>铁壁保底史诗+</span>
                                  </span>
                                )}
                                <span className="text-sm font-black text-[var(--px-head-fg)]">{w.name}</span>
                              </div>
                              <p className="mt-0.5 text-[11px] text-[var(--px-fg)]/80">{w.desc}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3 font-mono text-[11px]">
                            <span className="text-amber-300">伤害 {w.damage}</span>
                            <span className="px-btn px-btn-accent">
                              {alreadyOwned && !endlessIntermission.claimed
                                ? '融合强化 +1 →'
                                : needsReplace && !endlessIntermission.claimed
                                  ? `替换[${endlessIntermission.replaceSlotIdx + 1}] →`
                                  : '领取武器 →'}
                            </span>
                          </div>
                        </button>
                      </div>
                    );
                  })()
                ) : (() => {
                  const nailLocked = getBindingRules(activeBindings).lockStarterWeapon;
                  return (
                  <button
                    type="button"
                    disabled={endlessIntermission.claimed}
                    onClick={() => {
                      if (!endlessIntermissionRef.current || endlessIntermissionRef.current.claimed) return;
                      if (getBindingRules().lockStarterWeapon) {
                        const credit = tryAddTownHoneyCoins(10, { skipArcadeMultiplier: true });
                        if (!credit.ok) {
                          soundEngine.playLampSwitch(false);
                          spawnText(simRef.current.px, simRef.current.py - 44, '存档写入失败：蜜罐币未能入账', '#f87171', true);
                          showLootBanner('存档写入失败', '浏览器存储受限，锈刃之锁 +10 蜜罐币折算未能写入钱包，请重试。');
                          return;
                        }
                        soundEngine.playSecretUnlock();
                        endlessTotalHoneyRef.current += credit.appliedDelta;
                        spawnText(simRef.current.px, simRef.current.py - 44, `锈刃之锁：武器奖励折算 +${credit.appliedDelta} 蜜罐币`, '#f59e0b', true);
                        const updated: EndlessIntermissionState = {
                          ...endlessIntermission,
                          claimed: true,
                          claimedSummary: `锈刃之锁生效 · 折算 +${credit.appliedDelta} 蜜罐币`,
                        };
                        endlessIntermissionRef.current = updated;
                        setEndlessIntermission(updated);
                        return;
                      }
                      endlessIntermissionRef.current = { ...endlessIntermissionRef.current, claimed: true };
                      soundEngine.playSecretUnlock();
                      const curWid = inventoryRef.current[activeSlotRef.current] ?? inventoryRef.current[0];
                      const curW = getFurryWeaponDef(curWid);
                      const nextLv = (upgradesRef.current[curWid] ?? 0) + 1;
                      const nextUp = { ...upgradesRef.current, [curWid]: nextLv };
                      setWeaponUpgrades(nextUp);
                      upgradesRef.current = nextUp;
                      const forgedBaseDmg = Math.round(curW.damage * (1 + nextLv * 0.2) * 10) / 10;
                      for (const m of simRef.current.minions) {
                        if (m.weaponId === curWid) {
                          m.damage =
                            m.kind === 'stardustDragon'
                              ? Math.round((forgedBaseDmg + Math.max(0, m.slotCost - 1) * 0.9) * 10) / 10
                              : forgedBaseDmg;
                        }
                      }
                      spawnText(simRef.current.px, simRef.current.py - 44, `${curW.name} +${nextLv} 锻造强化!`, '#fde047', true);
                      const updated: EndlessIntermissionState = {
                        ...endlessIntermission,
                        claimed: true,
                        claimedSummary: `${curW.name} 锻造 +${nextLv} (+20%伤害)`,
                      };
                      endlessIntermissionRef.current = updated;
                      setEndlessIntermission(updated);
                    }}
                    className={`px-card flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition ${
                      endlessIntermission.claimed ? 'cursor-not-allowed opacity-45' : 'hover:brightness-110'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <PixelUiIcon name={nailLocked ? 'honey' : 'sword'} size={28} />
                      <div>
                        <div className="text-sm font-black text-amber-200">
                          {nailLocked
                            ? '锈刃之锁生效 · 武器奖励折算 +10 蜜罐币'
                            : '锻造强化当前手持武器 (+20% 伤害)'}
                        </div>
                        <p className="text-[11px] text-[var(--px-muted)]">
                          {nailLocked
                            ? '无法更换或锻造初始武器，领取 +10 蜜罐币作为深渊补偿！'
                            : '立即提升当前武器锻造等级，火力再攀新高！'}
                        </p>
                      </div>
                    </div>
                    <span className="px-btn px-btn-accent">
                      {nailLocked ? '领取 +10 蜜罐币 →' : '立即锻造 →'}
                    </span>
                  </button>
                  );
                })()}
              </div>

              {/* Advance to Floor X+1 CTA */}
              <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (!endlessIntermissionRef.current) return;
                    const nextFloor = endlessIntermissionRef.current.nextFloor;
                    endlessIntermissionRef.current = null;
                    soundEngine.playSecretUnlock();
                    advanceEndlessNextFloor(nextFloor);
                  }}
                  className={`px-btn px-btn-accent px-6 py-2 text-sm ${
                    endlessIntermission.claimed ? 'animate-pulse' : ''
                  }`}
                >
                  <PixelUiIcon name="play" size={14} />
                  <span>踏入第 {endlessIntermission.nextFloor} 层</span>
                  {endlessIntermission.nextFloor % 3 === 0 && (
                    <span className="inline-flex items-center gap-1 border border-[var(--px-ink)] bg-rose-700 px-1.5 py-0.5 text-[10px] font-black text-white">
                      <PixelUiIcon name="crown" size={12} />
                      <span>首领层</span>
                    </span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Endless Abyss Tower Run Defeat Summary Modal */}
      {selectedClass && endlessTowerInfo.active && endlessGameOver && (
        <div className="safe-modal-pad fixed inset-0 z-[75] flex items-center justify-center overflow-y-auto bg-[#06050c]/84">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="无尽深渊结算"
            className="px-modal my-auto max-h-[calc(100%-16px)] w-full max-w-lg text-center"
          >
            <div className="px-modal-head flex-nowrap justify-center">
              <h3 className="flex min-w-0 items-center justify-center gap-1.5 text-base font-black text-[var(--px-head-fg)]">
                <PixelUiIcon name="dungeon" size={17} />
                <span className="truncate">无尽深渊 · 第 {endlessGameOver.reachedFloor} 层止步</span>
              </h3>
            </div>
            <div className="overflow-y-auto p-5">
              <div className="flex items-center justify-center gap-2">
                <PixelUiIcon name="dungeon" size={32} />
                <PixelUiIcon name="sparkle" size={28} />
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-[var(--px-fg)]/90">
                本次爬塔斩获{' '}
                <b className="inline-flex items-center gap-1 text-amber-300">
                  +{endlessGameOver.totalHoneyEarned}
                  <PixelUiIcon name="honey" size={13} />
                  蜜罐币
                </b>
                ，历史最高纪录：
                <b className="text-violet-300"> 第 {endlessGameOver.bestFloor} 层</b>！
              </p>
              {/* "差一点!" Near-Miss Record Gap Callout */}
              <div className="mt-2 inline-flex items-center gap-1.5 border-2 border-amber-400/75 bg-amber-950/70 px-2.5 py-1 text-[11px] font-black text-amber-200">
                {endlessGameOver.clearedFloor > 0 &&
                endlessGameOver.clearedFloor >= endlessGameOver.bestFloor ? (
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name="trophy" size={13} />
                    <span>已追平/刷新历史最高纪录！再冲一层试试？</span>
                  </span>
                ) : endlessGameOver.bestFloor === 0 && endlessGameOver.clearedFloor === 0 ? (
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name="sparkle" size={13} />
                    <span>首次挑战无尽爬塔！通关第 1 层即可写下最高纪录！</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <PixelUiIcon name="sparkle" size={13} />
                    <span>
                      仅差 <b className="text-rose-300">{endlessGameOver.bestFloor - endlessGameOver.clearedFloor}</b> 层就能追平最高纪录！
                    </span>
                  </span>
                )}
              </div>
              {ownedRelics.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                  {ownedRelics.map((rid) => {
                    const r = getRelicDef(rid);
                    return (
                      <span key={rid} className="px-plate inline-flex items-center gap-1 text-[11px]">
                        <PixelUiIcon name={getRelicPixelIcon(r.rarity)} size={12} />
                        <span>{r.name}</span>
                      </span>
                    );
                  })}
                </div>
              )}
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSecretUnlock();
                    startEndlessTower(selectedClass);
                  }}
                  className="px-btn px-btn-accent px-5 py-2 text-xs sm:text-sm"
                >
                  <PixelUiIcon name="play" size={14} />
                  <span>秒开重来 (按 R / 空格)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    resetEndlessTower();
                    clearTransientHudTimersAndBanners();
                    setSelectedClass(null);
                  }}
                  className="px-btn px-5 py-2 text-xs sm:text-sm"
                >
                  返回职业选择
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Celebratory Boss Rush 5/5 Clear Banner Modal */}
      {selectedClass && bossRushInfo.active && bossRushInfo.cleared && (
        <div className="safe-modal-pad fixed inset-0 z-[75] flex items-center justify-center overflow-y-auto bg-[#06050c]/84">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Boss 车轮战全通结算"
            className="px-modal my-auto max-h-[calc(100%-16px)] w-full max-w-lg text-center"
          >
            <div className="px-modal-head flex-nowrap justify-center">
              <h3 className="flex min-w-0 items-center justify-center gap-1.5 text-base font-black text-[var(--px-head-fg)]">
                <PixelUiIcon name="crown" size={18} />
                <span className="truncate">Boss 车轮战 {BOSS_RUSH_TOTAL_ROUNDS}/{BOSS_RUSH_TOTAL_ROUNDS} 全通！</span>
              </h3>
            </div>
            <div className="overflow-y-auto p-5">
              <div className="flex items-center justify-center gap-2">
                <PixelUiIcon name="crown" size={30} />
                <PixelUiIcon name="trophy" size={32} />
                <PixelUiIcon name="honey" size={30} />
              </div>
              <div className="mt-2 inline-flex items-center justify-center gap-1 font-mono text-sm font-black text-amber-300">
                <span>共赢取 +{bossRushInfo.totalHoneyEarned}</span>
                <PixelUiIcon name="honey" size={14} />
                <span>蜜罐币！</span>
              </div>
              {bossRushInfo.totalHoneyEarned === 0 && (
                <p className="mt-1.5 text-xs font-bold text-rose-300">
                  提示：浏览器存储空间受限，本轮蜜罐币奖励未能写入本地存档（实际入账 0）。
                </p>
              )}
              <p className="mt-2 text-xs leading-relaxed text-[var(--px-fg)]/85">
                {bossRushInfo.totalHoneyEarned > 0
                  ? `连续击溃 ${BOSS_RUSH_TOTAL_ROUNDS} 位随机生态首领（+20 / +30 / +45 / +65 / +100 蜜罐币），已自动存入全镇蜜罐币账户！`
                  : `连续击溃 ${BOSS_RUSH_TOTAL_ROUNDS} 位随机生态首领，清理浏览器存储空间后可正常累计蜜罐币奖励！`}
              </p>
              {ownedRelics.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                  {ownedRelics.map((rid) => {
                    const r = getRelicDef(rid);
                    return (
                      <span key={rid} className="px-plate inline-flex items-center gap-1 text-[11px]">
                        <PixelUiIcon name={getRelicPixelIcon(r.rarity)} size={12} />
                        <span>{r.name}</span>
                      </span>
                    );
                  })}
                </div>
              )}
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSecretUnlock();
                    startBossRush(selectedClass);
                  }}
                  className="px-btn px-btn-accent px-5 py-2 text-xs sm:text-sm"
                >
                  <PixelUiIcon name="sword" size={14} />
                  <span>再战一轮</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    bossRushRef.current = { active: false, round: 0, totalRounds: BOSS_RUSH_TOTAL_ROUNDS };
    hallOfGodsRef.current = { active: false, biomeId: '', startedAtMs: 0 };
                    bossRushClearedRef.current = false;
                    setBossRushInfo({ active: false, round: 0, totalRounds: BOSS_RUSH_TOTAL_ROUNDS, cleared: false, totalHoneyEarned: 0 });
                    clearTransientHudTimersAndBanners();
                    setSelectedClass(null);
                  }}
                  className="px-btn px-5 py-2 text-xs sm:text-sm"
                >
                  返回职业选择
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Post-Boss Victory Dual 3-Choice Draft Modal: Guaranteed Class Mastery Talent + Guaranteed Legendary Weapon */}
      {selectedClass && bossPostDraft && (() => {
        const bRules = getBindingRules(activeBindings);
        const talentDone = bossPostDraft.talentPicked !== null;
        const weaponDone = bossPostDraft.weaponPicked !== null;
        const bothReady = talentDone && weaponDone;
        const isRush = bossPostDraft.source === 'boss_rush';
        const draftTrialSet = new Set(trialWeaponIds);
        const permCount = inventory.filter((id) => !draftTrialSet.has(id)).length;
        const invFull = permCount >= 6;
        const replaceDef = invFull && inventory[bossPostDraft.replaceSlotIdx] && !draftTrialSet.has(inventory[bossPostDraft.replaceSlotIdx])
          ? getFurryWeaponDef(inventory[bossPostDraft.replaceSlotIdx])
          : null;

        return (
          <div className="safe-modal-pad fixed inset-0 z-[76] flex items-center justify-center overflow-y-auto bg-[#06050c]/86">
            <div
              role="dialog"
              aria-modal="true"
              aria-label="首领战利品三选一"
              className="px-modal my-auto max-h-[calc(100%-16px)] w-full max-w-3xl text-center"
            >
              <div className="px-modal-head flex-nowrap gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <PixelUiIcon name="crown" size={18} />
                  <h3 className="truncate text-sm font-black text-[var(--px-head-fg)] sm:text-base">
                    {isRush
                      ? `Boss 车轮战 ${bossPostDraft.round}/${bossPostDraft.totalRounds ?? BOSS_RUSH_TOTAL_ROUNDS} 胜利 · ${bossPostDraft.bossName} 已击破`
                      : `首领讨伐胜利 · ${bossPostDraft.bossName} 战利品三选一`}
                  </h3>
                </div>
                <div className="flex shrink-0 items-center gap-1.5 text-[10px]">
                  {bossPostDraft.honeyEarned ? (
                    <span className="px-plate inline-flex shrink-0 whitespace-nowrap items-center gap-1 font-mono text-amber-200">
                      <PixelUiIcon name="honey" size={12} />
                      <span>+{bossPostDraft.honeyEarned}</span>
                    </span>
                  ) : null}
                  {isRush && (
                    <span className="px-plate hidden shrink-0 whitespace-nowrap items-center gap-1 text-emerald-200 sm:inline-flex">
                      <PixelUiIcon name={bRules.noHeal ? 'lock' : 'heart'} size={12} />
                      <span>{bRules.noHeal ? '断泉锁 · 满魂' : '+3 HP · 满魂'}</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-2.5 overflow-y-auto p-3 text-left sm:p-3.5">
                {/* SECTION 1: TALENT 3-CHOICE (Slot 0 GUARANTEED Class-Exclusive Mastery!) */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-black text-amber-200 sm:text-sm">
                      <PixelUiIcon name="sparkle" size={14} />
                      <span>一、天赋三选一</span>
                      <span className="px-badge border-amber-400/70 text-[10px] text-amber-200">
                        {bossPostDraft.talentChoices.length === 0
                          ? '全部天赋已满级'
                          : bossPostDraft.talentChoices.includes('summonMastery')
                            ? '必含本职业专属加强'
                            : '免费天赋强化'}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
                      {talentDone ? (
                        <>
                          <PixelUiIcon name="check" size={12} />
                          <span>
                            {bossPostDraft.talentPicked === 'gold_fallback'
                              ? isRush
                                ? '已折算 +15 蜜罐币'
                                : '已折算 +50G'
                              : '已选择天赋'}
                          </span>
                        </>
                      ) : bossPostDraft.talentChoices.length === 0 ? (
                        isRush ? '点击领取 +15 蜜罐币折算奖励' : '点击领取 +50G 折算奖励'
                      ) : (
                        '请选择 1 项免费强化'
                      )}
                    </span>
                  </div>

                  {bossPostDraft.talentChoices.length === 0 ? (
                    <div className="px-card flex flex-wrap items-center justify-between gap-2 border-amber-400/70 p-3 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-bold text-amber-200">
                        <PixelUiIcon name={isRush ? 'honey' : 'coin'} size={14} />
                        <span>
                          {isRush
                            ? '所有可用天赋均已满级！可将本次首领免费天赋奖励折算为 +15 蜜罐币。'
                            : '所有可用天赋均已满级！可将本次首领免费天赋奖励折算为 +50 金币。'}
                        </span>
                      </span>
                      <button
                        type="button"
                        disabled={talentDone}
                        onClick={() => {
                          const cur = bossPostDraftRef.current;
                          if (!cur || cur.talentPicked !== null) return;
                          if (cur.source === 'boss_rush') {
                            const credit = tryAddTownHoneyCoins(15, { skipArcadeMultiplier: true });
                            if (!credit.ok) {
                              soundEngine.playLampSwitch(false);
                              spawnText(simRef.current.px, simRef.current.py - 44, '存档写入失败：蜜罐币未能入账', '#f87171', true);
                              showLootBanner('存档写入失败', '浏览器存储受限，满级天赋折算蜜罐币未能入账，请重试。');
                              return;
                            }
                            bossPostDraftRef.current = { ...cur, talentPicked: 'gold_fallback' };
                            soundEngine.playSecretUnlock();
                            setBossRushInfo((prev) => ({
                              ...prev,
                              totalHoneyEarned: prev.totalHoneyEarned + credit.appliedDelta,
                            }));
                            spawnText(simRef.current.px, simRef.current.py - 44, `满级天赋折算 +${credit.appliedDelta} 蜜罐币!`, '#facc15', true);
                          } else {
                            bossPostDraftRef.current = { ...cur, talentPicked: 'gold_fallback' };
                            soundEngine.playSecretUnlock();
                            simRef.current.gold += 50;
                            setHud((prev) => ({ ...prev, gold: simRef.current.gold }));
                            spawnText(simRef.current.px, simRef.current.py - 44, '满级天赋折算 +50G!', '#facc15', true);
                          }
                          setBossPostDraft((prev) => (prev ? { ...prev, talentPicked: 'gold_fallback' } : prev));
                          persistRunFnRef.current(false);
                        }}
                        className={`px-btn px-3 py-1 text-xs ${talentDone ? 'opacity-50' : 'px-btn-accent'}`}
                      >
                        {talentDone ? (
                          <>
                            <PixelUiIcon name="check" size={12} />
                            <span>{isRush ? '已领取 +15 蜜罐币' : '已领取 +50G'}</span>
                          </>
                        ) : isRush ? (
                          '领取满级折算 +15 蜜罐币'
                        ) : (
                          '领取满级折算 +50 金币'
                        )}
                      </button>
                    </div>
                  ) : (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    {bossPostDraft.talentChoices.map((tKey) => {
                      const meta = getTalentDisplayMeta(selectedClass, tKey, bRules, hud.maxHp);
                      const curLv = talents[tKey];
                      const isExclusive = tKey === 'summonMastery';
                      const picked = bossPostDraft.talentPicked === tKey;
                      const disabled = talentDone;
                      return (
                        <button
                          key={tKey}
                          type="button"
                          disabled={disabled}
                          onClick={() => {
                            const cur = bossPostDraftRef.current;
                            if (!cur || cur.talentPicked !== null) return;
                            bossPostDraftRef.current = { ...cur, talentPicked: tKey };
                            soundEngine.playSecretUnlock();
                            handleInstructorUpgrade(tKey, 0, true);
                            setBossPostDraft((prev) => (prev ? { ...prev, talentPicked: tKey } : prev));
                          }}
                          style={{
                            borderColor: picked ? '#4ade80' : isExclusive ? '#facc15' : meta.accentHex,
                          }}
                          className={`px-card flex flex-col justify-between p-2.5 text-left transition ${
                            picked
                              ? 'ring-2 ring-emerald-400 brightness-110'
                              : disabled
                                ? 'cursor-not-allowed opacity-45'
                                : 'cursor-pointer hover:-translate-y-0.5 hover:brightness-110'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1">
                              <PixelUiIcon name={getTalentPixelIcon(tKey, selectedClass)} size={20} />
                              {isExclusive ? (
                                <span className="px-badge inline-flex items-center gap-1 border-yellow-300 bg-amber-900/75 text-[10px] text-yellow-200">
                                  <PixelUiIcon name="star" size={10} />
                                  <span>职业专属</span>
                                </span>
                              ) : (
                                <span className="px-badge font-mono text-[10px] text-slate-200">
                                  Lv.{curLv} → {curLv + 1}
                                </span>
                              )}
                            </div>
                            <div className="mt-1.5 text-xs font-black text-[var(--px-head-fg)] sm:text-sm">
                              {meta.name}
                            </div>
                            <div className="mt-0.5 text-[11px] font-bold text-amber-300">
                              {meta.getNextDelta(curLv)}
                            </div>
                            <p className="mt-1 text-[10px] leading-relaxed text-[var(--px-fg)]/80">
                              {meta.subtitle}
                            </p>
                          </div>
                          <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-1.5 font-mono text-[10px] text-slate-300">
                            <span>当前 Lv.{curLv}</span>
                            <span className={picked ? 'inline-flex items-center gap-1 font-black text-emerald-300' : 'text-amber-200'}>
                              {picked ? (
                                <>
                                  <PixelUiIcon name="check" size={11} />
                                  <span>已强化</span>
                                </>
                              ) : (
                                '免费领取 →'
                              )}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  )}
                </div>

                {/* SECTION 2: WEAPON 3-CHOICE (Slot 0 GUARANTEED Legendary 金武!) */}
                <div>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-black text-amber-200 sm:text-sm">
                      <PixelUiIcon name="sword" size={14} />
                      <span>二、武器三选一</span>
                      <span className="px-badge border-yellow-400/75 bg-yellow-950/80 text-[10px] text-yellow-200">
                        必出一把金色传奇武器
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
                        {weaponDone ? (
                          <>
                            <PixelUiIcon name="check" size={12} />
                            <span>
                              {bossPostDraft.weaponPicked === 'skip'
                                ? bRules.lockStarterWeapon
                                  ? isRush
                                    ? '已折算 +15 蜜罐币'
                                    : '已折算 +35G'
                                  : '已保留原配装'
                                : '已装备新武器'}
                            </span>
                          </>
                        ) : bRules.lockStarterWeapon ? (
                          <>
                            <PixelUiIcon name="lock" size={12} />
                            <span>锈刃之锁生效</span>
                          </>
                        ) : (
                          '请选择 1 把新武器'
                        )}
                      </span>
                      {!weaponDone && !bRules.lockStarterWeapon && (
                        <button
                          type="button"
                          onClick={() => {
                            const cur = bossPostDraftRef.current;
                            if (!cur || cur.weaponPicked !== null) return;
                            bossPostDraftRef.current = { ...cur, weaponPicked: 'skip' };
                            soundEngine.playClick();
                            setBossPostDraft((prev) => (prev ? { ...prev, weaponPicked: 'skip' } : prev));
                          }}
                          className="px-btn !min-h-[24px] !py-0.5 text-[10px]"
                        >
                          保留现有武器
                        </button>
                      )}
                    </div>
                  </div>

                  {/* When 6/6 full, let player pick which slot to replace (defaults to weakest rarity!) */}
                  {invFull && !weaponDone && !bRules.lockStarterWeapon && (
                    <div className="mb-2 flex flex-wrap items-center gap-1 border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] px-2.5 py-1.5 text-[10px]">
                      <span className="mr-1 font-bold text-amber-200">
                        武器栏已满 (6/6)，选择替换槽位（默认最弱槽）：
                      </span>
                      {inventory.map((wid, idx) => {
                        if (draftTrialSet.has(wid)) return null;
                        const w = getFurryWeaponDef(wid);
                        const rm = RARITY_META[w.rarity];
                        const isTarget = bossPostDraft.replaceSlotIdx === idx;
                        return (
                          <button
                            key={`${wid}_${idx}`}
                            type="button"
                            onClick={() => {
                              const cur = bossPostDraftRef.current;
                              if (!cur || cur.weaponPicked !== null) return;
                              bossPostDraftRef.current = { ...cur, replaceSlotIdx: idx };
                              soundEngine.playClick();
                              setBossPostDraft((prev) => (prev ? { ...prev, replaceSlotIdx: idx } : prev));
                            }}
                            style={{ borderColor: isTarget ? '#fde047' : rm.hex }}
                            className={`inline-flex items-center gap-1 border-2 px-1.5 py-0.5 font-bold transition ${
                              isTarget
                                ? 'bg-amber-500/30 text-yellow-100 ring-1 ring-yellow-300'
                                : 'bg-[#141021] text-slate-300 opacity-85 hover:opacity-100'
                            }`}
                          >
                            <span>[{idx + 1}]</span>
                            <PixelUiIcon name={getWeaponPixelIcon(w)} size={11} />
                            <span>{w.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {bRules.lockStarterWeapon ? (
                    <div className="px-card flex flex-wrap items-center justify-between gap-2 border-amber-500/60 p-3 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-bold text-amber-200">
                        <PixelUiIcon name="lock" size={13} />
                        <span>
                          {isRush
                            ? '锈刃之锁生效：无法更换初始武器，可将本次武器奖励折算为 +15 蜜罐币。'
                            : '锈刃之锁生效：无法更换初始武器，可将本次武器奖励折算为 +35 金币。'}
                        </span>
                      </span>
                      <button
                        type="button"
                        disabled={weaponDone}
                        onClick={() => {
                          const cur = bossPostDraftRef.current;
                          if (!cur || cur.weaponPicked !== null) return;
                          if (cur.source === 'boss_rush') {
                            const credit = tryAddTownHoneyCoins(15, { skipArcadeMultiplier: true });
                            if (!credit.ok) {
                              soundEngine.playLampSwitch(false);
                              spawnText(simRef.current.px, simRef.current.py - 44, '存档写入失败：蜜罐币未能入账', '#f87171', true);
                              showLootBanner('存档写入失败', '浏览器存储受限，锈刃之锁折算蜜罐币未能入账，请重试。');
                              return;
                            }
                            bossPostDraftRef.current = { ...cur, weaponPicked: 'skip' };
                            soundEngine.playClick();
                            setBossRushInfo((prev) => ({
                              ...prev,
                              totalHoneyEarned: prev.totalHoneyEarned + credit.appliedDelta,
                            }));
                            spawnText(simRef.current.px, simRef.current.py - 44, `锈刃之锁折算 +${credit.appliedDelta} 蜜罐币!`, '#f59e0b', true);
                          } else {
                            bossPostDraftRef.current = { ...cur, weaponPicked: 'skip' };
                            soundEngine.playClick();
                            simRef.current.gold += 35;
                            setHud((prev) => ({ ...prev, gold: simRef.current.gold }));
                          }
                          setBossPostDraft((prev) => (prev ? { ...prev, weaponPicked: 'skip' } : prev));
                          persistRunFnRef.current(false);
                        }}
                        className={`px-btn px-3 py-1 text-xs ${weaponDone ? 'opacity-50' : 'px-btn-accent'}`}
                      >
                        {weaponDone ? (
                          <>
                            <PixelUiIcon name="check" size={12} />
                            <span>{isRush ? '已折算 +15 蜜罐币' : '已折算 +35G'}</span>
                          </>
                        ) : isRush ? (
                          '领取折算 +15 蜜罐币'
                        ) : (
                          '领取折算 +35 金币'
                        )}
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      {bossPostDraft.weaponChoices.map((w, wIdx) => {
                        const rm = RARITY_META[w.rarity];
                        const isGold = w.rarity === 'legendary';
                        const picked = bossPostDraft.weaponPicked === w.id;
                        const alreadyOwned = inventory.includes(w.id) && !draftTrialSet.has(w.id);
                        const disabled = weaponDone;
                        return (
                          <button
                            key={w.id}
                            type="button"
                            disabled={disabled}
                            onClick={() => {
                              const cur = bossPostDraftRef.current;
                              if (!cur || cur.weaponPicked !== null) return;
                              bossPostDraftRef.current = { ...cur, weaponPicked: w.id };
                              soundEngine.playSecretUnlock();
                              const curTrialSet = new Set(trialWeaponIdsRef.current);
                              const curPermCount = inventoryRef.current.filter((id) => !curTrialSet.has(id)).length;
                              if (curPermCount >= 6 && !(inventoryRef.current.includes(w.id) && !curTrialSet.has(w.id))) {
                                setActiveSlot(cur.replaceSlotIdx);
                                activeSlotRef.current = cur.replaceSlotIdx;
                              }
                              const sim = simRef.current;
                              equipOrDropWeapon(w, `首领战利品`, sim.px, sim.py);
                              const equippedSlot = activeSlotRef.current;
                              bossPostDraftRef.current = { ...cur, weaponPicked: w.id, replaceSlotIdx: equippedSlot };
                              setBossPostDraft((prev) => (prev ? { ...prev, weaponPicked: w.id, replaceSlotIdx: equippedSlot } : prev));
                            }}
                            style={{ borderColor: picked ? '#4ade80' : rm.hex }}
                            className={`px-card flex flex-col justify-between p-2.5 text-left transition ${
                              picked
                                ? 'ring-2 ring-emerald-400 brightness-110'
                                : disabled
                                  ? 'cursor-not-allowed opacity-45'
                                  : 'cursor-pointer hover:-translate-y-0.5 hover:brightness-110'
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-1">
                                <PixelUiIcon name={getWeaponPixelIcon(w)} size={20} />
                                <span className={`inline-flex items-center gap-0.5 border px-1.5 py-0.5 text-[10px] font-black ${rm.badgeClass}`}>
                                  {isGold && wIdx === 0 ? (
                                    <>
                                      <PixelUiIcon name="star" size={10} />
                                      <span>必出金武</span>
                                    </>
                                  ) : (
                                    rm.label
                                  )}
                                </span>
                              </div>
                              <div className="mt-1.5 text-xs font-black text-[var(--px-head-fg)] sm:text-sm">
                                {w.name}
                              </div>
                              <div className="mt-0.5 font-mono text-[11px] font-bold text-amber-300">
                                伤害 {w.damage} · 射程 {w.range}
                              </div>
                              <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-[var(--px-fg)]/80">
                                {w.desc}
                              </p>
                            </div>
                            <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-1.5 text-[10px] text-slate-300">
                              <span className="truncate">
                                {picked
                                  ? `已装备到第 ${bossPostDraft.replaceSlotIdx + 1} 槽`
                                  : weaponDone ? null
                                  : alreadyOwned
                                    ? '融合强化 +1'
                                    : invFull && replaceDef ? `替换[${bossPostDraft.replaceSlotIdx + 1}]${replaceDef.name}` : '加入武器栏'}
                              </span>
                              <span className={`shrink-0 ${picked ? 'font-black text-emerald-300' : 'text-amber-200'}`}>
                                {picked ? <PixelUiIcon name="check" size={12} /> : weaponDone ? null : alreadyOwned ? '强化 →' : '选用 →'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* CONFIRM / NEXT BOSS ACTION */}
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    disabled={!bothReady}
                    onClick={() => {
                      const cur = bossPostDraftRef.current;
                      if (!cur || cur.talentPicked === null || cur.weaponPicked === null) return;
                      bossPostDraftRef.current = null;
                      soundEngine.playSecretUnlock();
                      const src = cur.source;
                      const shouldQueueRelic = Boolean(cur.queueRelicDraft);
                      setBossPostDraft(null);
                      if (src === 'boss_rush') {
                        advanceBossRushNextRound();
                      } else {
                        if (shouldQueueRelic) {
                          const bRules = getBindingRules();
                          if (bRules.noRelics) {
                            simRef.current.gold += 30;
                            spawnText(
                              simRef.current.px,
                              simRef.current.py - 36,
                              '无符之锁：遗物已封印 (+30G)',
                              '#c084fc'
                            );
                          } else {
                            const choices = rollRelicChoices(ownedRelicsRef.current, 3);
                            if (choices.length > 0) {
                              clearAllInputs();
                              setRelicDraftChoices(choices);
                              relicDraftRef.current = choices;
                            }
                          }
                        }
                        persistRunFnRef.current(false);
                      }
                    }}
                    className={`px-btn px-6 py-2 text-xs font-black sm:text-sm ${
                      bothReady ? 'px-btn-accent animate-pulse' : 'cursor-not-allowed opacity-45'
                    }`}
                  >
                    {bothReady ? (
                      isRush ? (
                        <>
                          <PixelUiIcon name="sword" size={14} />
                          <span>
                            迎战第 {(bossPostDraft.round ?? 1) + 1}/{bossPostDraft.totalRounds ?? BOSS_RUSH_TOTAL_ROUNDS} 位首领 →
                          </span>
                        </>
                      ) : (
                        <>
                          <PixelUiIcon name="check" size={14} />
                          <span>收下强化 · 继续探索地牢 →</span>
                        </>
                      )
                    ) : (
                      `请先完成上方【${!talentDone ? '天赋' : ''}${!talentDone && !weaponDone ? ' + ' : ''}${!weaponDone ? '武器' : ''}】选择`
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 3-Choice Roguelike Relic Synergy Draft Modal (Elite & Boss Clear Reward!) */}
      {selectedClass && relicDraftChoices && relicDraftChoices.length > 0 && (
        <div className="safe-modal-pad fixed inset-0 z-[75] flex items-center justify-center overflow-y-auto bg-[#06050c]/84">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="圣物三选一"
            className="px-modal my-auto max-h-[calc(100%-16px)] w-full max-w-2xl text-center"
          >
            <div className="px-modal-head flex-nowrap justify-center">
              <h3 className="flex min-w-0 items-center justify-center gap-1.5 text-base font-black text-[var(--px-head-fg)]">
                <PixelUiIcon name={bossRushInfo.active ? 'crown' : 'sparkle'} size={17} />
                <span className="truncate">
                  {bossRushInfo.active
                    ? `车轮战 ${bossRushInfo.round}/${BOSS_RUSH_TOTAL_ROUNDS} 胜利 · 圣物三选一`
                    : '战利品祝福 · 圣物三选一'}
                </span>
              </h3>
            </div>
            <div className="overflow-y-auto p-3.5 sm:p-4">
              <p className="text-xs font-bold text-[var(--px-muted)]">
                {bossRushInfo.active && bossRushInfo.round < BOSS_RUSH_TOTAL_ROUNDS
                  ? `选择一枚圣物后进入第 ${bossRushInfo.round + 1}/${BOSS_RUSH_TOTAL_ROUNDS} 战（已回复 +3 HP 与满魂）`
                  : '选择一枚圣物永久生效于本局探险'}
              </p>
              <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {relicDraftChoices.map((rel) => {
                  const rm = RELIC_RARITY_META[rel.rarity];
                  const synMeta = RELIC_SYNERGY_META[rel.synergy];
                  const curSynCount = ownedRelics.filter((id) => getRelicDef(id).synergy === rel.synergy).length;
                  const nextSynCount = curSynCount + 1;
                  const willTriggerTier = nextSynCount === 2 ? 2 : nextSynCount === 4 ? 4 : 0;
                  return (
                    <button
                      key={rel.id}
                      type="button"
                      onClick={() => {
                        if (!relicDraftRef.current) return;
                        relicDraftRef.current = null;
                        soundEngine.playSecretUnlock();
                        markRelicDiscovered(rel.id);
                        const prevOwned = ownedRelicsRef.current;
                        const prevBonuses = computeRelicBonuses(prevOwned);
                        const nextOwned = [...prevOwned, rel.id];
                        setOwnedRelics(nextOwned);
                        ownedRelicsRef.current = nextOwned;
                        const sim = simRef.current;
                        const nb = computeRelicBonuses(nextOwned);
                        const bRules = getBindingRules();
                        const hpDelta = nb.extraMaxHp - prevBonuses.extraMaxHp;
                        if (hpDelta !== 0) {
                          const prevMaxHp = sim.maxHp;
                          const hpCap = bRules.maxHpCap ?? DEFAULT_MAX_HP_CAP;
                          sim.maxHp =
                            hpDelta > 0 && bRules.maxHpCap === null
                              ? Math.max(sim.maxHp, Math.min(hpCap, sim.maxHp + hpDelta))
                              : Math.max(1, Math.min(hpCap, sim.maxHp + hpDelta));
                          const actualHpGain = Math.max(0, sim.maxHp - prevMaxHp);
                          sim.hp = bRules.noHeal
                            ? Math.min(sim.maxHp, sim.hp)
                            : Math.max(1, Math.min(sim.maxHp, sim.hp + actualHpGain));
                        }
                        const summonDelta = nb.extraSummonSlots - prevBonuses.extraSummonSlots;
                        if (summonDelta > 0) {
                          sim.maxSummonSlots = Math.min(MAX_SUMMON_SLOTS, sim.maxSummonSlots + summonDelta);
                        }
                        setHud((prev) => ({
                          ...prev,
                          hp: sim.hp,
                          maxHp: sim.maxHp,
                          maxSummonSlots: sim.maxSummonSlots,
                        }));
                        setRelicDraftChoices(null);
                        spawnText(sim.px, sim.py - 46, `获得遗物【${rel.name}】!`, rm.hex, true);
                        triggerRelicSynergyFeedback(prevOwned, nextOwned);
                        if (bossRushRef.current.active && bossRushRef.current.round < BOSS_RUSH_TOTAL_ROUNDS) {
                          advanceBossRushNextRound();
                        } else {
                          persistRunFnRef.current(false);
                        }
                      }}
                      style={{ borderColor: rm.hex }}
                      className="px-card flex flex-col items-center p-4 text-center transition hover:-translate-y-1 hover:brightness-110"
                    >
                      <PixelUiIcon name={getRelicPixelIcon(rel.rarity)} size={32} />
                      <div className="mt-2 flex flex-wrap items-center justify-center gap-1">
                        <span className={`border px-2 py-0.5 text-[10px] font-black ${rm.badgeClass}`}>
                          {rm.label}
                        </span>
                        <span
                          style={{
                            backgroundColor: synMeta.badgeBg,
                            borderColor: synMeta.badgeBorder,
                            color: synMeta.badgeText,
                          }}
                          className="border px-1.5 py-0.5 text-[10px] font-black"
                        >
                          {synMeta.shortName} {nextSynCount}/{nextSynCount > 2 ? 4 : 2}
                        </span>
                      </div>
                      {willTriggerTier > 0 && (
                        <span
                          style={{ color: synMeta.hex }}
                          className="mt-1 text-xs font-black"
                        >
                          ★ 激活 {willTriggerTier} 件共鸣 ({willTriggerTier === 4 ? synMeta.tier4Desc : synMeta.tier2Desc})
                        </span>
                      )}
                      <div className="mt-1.5 text-sm font-black text-[var(--px-head-fg)]">{rel.name}</div>
                      <div className="mt-1 text-xs font-bold text-amber-300">{rel.shortStat}</div>
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[var(--px-fg)]/80">{rel.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3-6 Soul Knight-Style Victory Hall Clear Certificate & Clear History Modal */}
      {victoryCertificate && (
        <Suspense fallback={null}>
          <DungeonVictoryCertificateModal
            currentRecord={victoryCertificate.current}
            allRecords={clearRecords}
            isFreshVictory={victoryCertificate.isFresh}
            onQuickReplay={
              selectedClass
                ? () => {
                    const cls = selectedClass;
                    const binds = activeBindings;
                    setVictoryCertificate(null);
                    startNewRoguelikeRun(cls, binds);
                  }
                : undefined
            }
            onReturnToCabin={() => handleExitToCabin(true, 'living')}
            onClose={() => setVictoryCertificate(null)}
          />
        </Suspense>
      )}

      {/* 504-Weapon / 480-Enemy / 18-Relic Dungeon Encyclopedia Codex */}
      {showCodex && (
        <Suspense fallback={null}>
          <DungeonCodexModal
            open={showCodex}
            ownedRelics={ownedRelics}
            onClose={() => setShowCodex(false)}
          />
        </Suspense>
      )}

      {/* Custom Keybind Settings Modal */}
      {showKeybinds && (
        <Suspense fallback={null}>
          <KeybindSettingsModal
            keybinds={keybinds}
            onChange={handleKeybindsChange}
            onOpenTouchLayout={openTouchLayoutEditor}
            dungeonInternal
            onClose={() => setShowKeybinds(false)}
          />
        </Suspense>
      )}

      {/* Furry Drill Instructor Gold Talent Shop Modal */}
      {showInstructor && selectedClass && (
        <InstructorUpgradeModal
          gold={hud.gold}
          classId={selectedClass}
          talents={talents}
          activeBindings={activeBindings}
          currentHp={hud.hp}
          maxHp={hud.maxHp}
          onUpgrade={handleInstructorUpgrade}
          onClose={() => setShowInstructor(false)}
        />
      )}

      {/* Password-Gated Admin / Developer Debug Console */}
      {EDITION.hasAdminFeatures && showAdminModal && (
        <Suspense fallback={null}>
          <AdminDebugModal
          unlocked={adminUnlocked}
          currentStage={floorMap.stage}
          currentSubFloor={floorMap.subFloor}
          currentBiomeId={floorMap.biome.id}
          onUnlockSuccess={() => setAdminUnlocked(true)}
          onLockAdmin={() => {
            setAdminUnlocked(false);
            setShowAdminModal(false);
          }}
          onClose={() => setShowAdminModal(false)}
          onJumpToStage={(st, sub, biomeId) => {
            setIsParkourMode(false);
            isParkourModeRef.current = false;
            savedRunRef.current = null;
            setSavedFloorCode(null);
            setTrainingMode(false);
            trainingModeRef.current = false;
            setTrainingPickerOpen(false);
            trainingPickerOpenRef.current = false;
            resetDpsStats();
            bossRushRef.current = { active: false, round: 0, totalRounds: BOSS_RUSH_TOTAL_ROUNDS };
    hallOfGodsRef.current = { active: false, biomeId: '', startedAtMs: 0 };
            bossRushClearedRef.current = false;
            setBossRushInfo({ active: false, round: 0, totalRounds: BOSS_RUSH_TOTAL_ROUNDS, cleared: false, totalHoneyEarned: 0 });
            resetEndlessTower();
            loadFloor(st, sub, 0, !biomeId, biomeId);
          }}
          onGrantWeapon={(wid) => {
            const wDef = getFurryWeaponDef(wid);
            equipOrDropWeapon(wDef, '管理员发枪', simRef.current.px, simRef.current.py);
          }}
          onSpawnEnemies={handleAdminSpawnEnemies}
          onClearEnemies={() => {
            simRef.current.enemies = [];
            const curMap = floorMapRef.current;
            const curRoom = curMap.rooms[simRef.current.roomId] ?? curMap.rooms[curMap.startRoomId];
            syncRoomBgm(curMap, curRoom, 0, 0.8);
            spawnText(simRef.current.px, simRef.current.py - 40, '已清空本房敌人', '#38bdf8');
          }}
          onAddGold={(amt) => {
            if (!Number.isFinite(amt)) return;
            const sim = simRef.current;
            const prevGold = sim.gold;
            sim.gold = Math.max(0, Math.min(99_999_999, Math.trunc(sim.gold + amt)));
            const delta = sim.gold - prevGold;
            setHud((prev) => ({ ...prev, gold: sim.gold }));
            spawnText(
              sim.px,
              sim.py - 40,
              `${delta >= 0 ? '+' : ''}${delta} 金币`,
              delta >= 0 ? '#facc15' : '#fb7185'
            );
          }}
          onFullHealAndMaxSummon={() => {
            const sim = simRef.current;
            sim.maxHp = Math.max(sim.maxHp, 10);
            sim.hp = sim.maxHp;
            sim.soul = 100;
            sim.maxSummonSlots = MAX_SUMMON_SLOTS;
            sim.minionTrackRange = 510;
            const nextT = { ...talentsRef.current, summonMastery: 3 };
            setTalents(nextT);
            talentsRef.current = nextT;
            setHud((prev) => ({
              ...prev,
              hp: sim.hp,
              maxHp: sim.maxHp,
              soul: 100,
              maxSummonSlots: MAX_SUMMON_SLOTS,
            }));
            spawnText(sim.px, sim.py - 40, `满血满魂 + ${MAX_SUMMON_SLOTS}召唤栏位已开启!`, '#34d399', true);
          }}
          onSpawnEventNpc={handleAdminSpawnNpc}
        />
        </Suspense>
      )}
    </div>
  );
}
