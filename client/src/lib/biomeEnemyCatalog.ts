import type { BiomeBackdropStyle } from './dungeonBiomes';
import type { BiomeEnemySpec } from './biomeEnemyTypes';
import { STAGE1_BIOME_ENEMIES } from './biomeEnemiesStage1';
import { STAGE2_BIOME_ENEMIES } from './biomeEnemiesStage2';
import { STAGE3_BIOME_ENEMIES } from './biomeEnemiesStage3';

export * from './biomeEnemyTypes';
export {
  drawBiomeEnemyBackLayer,
  drawBiomeEnemyFrontLayer,
  updateBiomeEnemySignatureSkill,
  triggerBiomeEnemyDeathSkill,
} from './biomeEnemySkinAndSkills';

// ============================================================================
// Unified 24 Biomes × 20 Unique Enemies = 480 Biome-Native Enemy Catalog
// ============================================================================
export const BIOME_ENEMY_CATALOG: Record<BiomeBackdropStyle, readonly BiomeEnemySpec[]> = {
  ...STAGE1_BIOME_ENEMIES,
  ...STAGE2_BIOME_ENEMIES,
  ...STAGE3_BIOME_ENEMIES,
};

export const ALL_BIOME_ENEMIES: readonly BiomeEnemySpec[] = (
  Object.values(BIOME_ENEMY_CATALOG) as readonly (readonly BiomeEnemySpec[])[]
).flat();

export const TOTAL_BIOME_ENEMY_COUNT = ALL_BIOME_ENEMIES.length;

export const BIOME_ENEMY_BY_ID: Record<string, BiomeEnemySpec> = Object.fromEntries(
  ALL_BIOME_ENEMIES.map((spec) => [spec.id, spec])
);

export function getBiomeEnemySpecById(id?: string): BiomeEnemySpec | undefined {
  return id ? BIOME_ENEMY_BY_ID[id] : undefined;
}

export function getBiomeEnemySpecs(biome: BiomeBackdropStyle): readonly BiomeEnemySpec[] {
  return BIOME_ENEMY_CATALOG[biome];
}
