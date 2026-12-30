// ============================================================================
// 《福瑞的地牢冒险》 Studio Weapon SFX Engine (CC0 Foley & Studio Samples)
// ============================================================================
// • Replaces generic Web Audio sawtooth buzz with 23 verified CC0 studio SFX
//   samples under `public/audio/sfx/weapons/` (Kenney.nl + OpenGameArt CC0).
// • Smart classifier `resolveWeaponSfxProfile` maps all 504 weapons across all
//   5 classes (Warrior, Ranger, Mage, Summoner, Student) by attackStyle,
//   weaponShape, behavior, projectileKind, elemental traits, and rarity.
// • Built-in per-clip cooldown throttling (>= 38ms), concurrent voice limiting,
//   master DynamicsCompressor anti-clipping, ±6% natural pitch jitter, combo
//   inflection, and filtered-noise transient fallback (never sawtooth buzz).
// • `import.meta.env.BASE_URL` aware so local Express (`/`) and static builds
//   (`./` / `/dongdong-cabin/`) resolve identically.
// ============================================================================

import type { FurryWeaponDef } from './furryWeapons';
import { resolveMeleeSlashStyle } from './weaponQuirksAndCombos';
import { soundEngine } from './sound';
import { resolvePublicAudioUrl } from './studioAudioPlayer';

export type WeaponSfxClipId =
  | 'sword_light'
  | 'sword_cut'
  | 'heavy_cleave'
  | 'axe_chop'
  | 'dagger_thrust'
  | 'hammer_smash'
  | 'pan_clang'
  | 'whip_crack'
  | 'bow_twang'
  | 'throw_whoosh'
  | 'gun_shot'
  | 'shotgun_blast'
  | 'cannon_boom'
  | 'laser_zap'
  | 'magic_fire'
  | 'magic_ice'
  | 'magic_thunder'
  | 'magic_arcane'
  | 'bubble_pop'
  | 'music_strum'
  | 'hit_blade'
  | 'hit_heavy'
  | 'hit_crit';

export interface WeaponSfxProfile {
  /** Human-readable family label for diagnostics & profiling. */
  family: string;
  /** Primary studio audio clip played on attack. */
  clip: WeaponSfxClipId;
  /** Base playback speed / pitch multiplier. */
  playbackRate: number;
  /** Base gain (0..1, scaled globally by soundEngine.getSfxVolume()). */
  gain: number;
  /** Optional secondary studio texture clip (e.g. elemental blade overlay). */
  layerClip?: WeaponSfxClipId;
  layerRate?: number;
  layerGain?: number;
  /** Optional subtle biquad shaping. */
  filterType?: 'highpass' | 'lowpass' | 'bandpass';
  filterFreq?: number;
  /** Preferred impact clip when this weapon lands a hit. */
  hitClip: WeaponSfxClipId;
  hitRate: number;
  hitGain: number;
  /** Per-clip minimum trigger interval in ms (>= 38ms to prevent rapid clipping). */
  minIntervalMs: number;
  /** Natural random pitch jitter (±fraction, default 0.06 = ±6%). */
  pitchJitter: number;
}

const CLIP_FILES: Record<WeaponSfxClipId, string> = {
  sword_light: 'audio/sfx/weapons/sword_light.ogg',
  sword_cut: 'audio/sfx/weapons/sword_cut.ogg',
  heavy_cleave: 'audio/sfx/weapons/heavy_cleave.ogg',
  axe_chop: 'audio/sfx/weapons/axe_chop.ogg',
  dagger_thrust: 'audio/sfx/weapons/dagger_thrust.ogg',
  hammer_smash: 'audio/sfx/weapons/hammer_smash.ogg',
  pan_clang: 'audio/sfx/weapons/pan_clang.ogg',
  whip_crack: 'audio/sfx/weapons/whip_crack.wav',
  bow_twang: 'audio/sfx/weapons/bow_twang.ogg',
  throw_whoosh: 'audio/sfx/weapons/throw_whoosh.wav',
  gun_shot: 'audio/sfx/weapons/gun_shot.ogg',
  shotgun_blast: 'audio/sfx/weapons/shotgun_blast.ogg',
  cannon_boom: 'audio/sfx/weapons/cannon_boom.ogg',
  laser_zap: 'audio/sfx/weapons/laser_zap.mp3',
  magic_fire: 'audio/sfx/weapons/magic_fire.ogg',
  magic_ice: 'audio/sfx/weapons/magic_ice.ogg',
  magic_thunder: 'audio/sfx/weapons/magic_thunder.wav',
  magic_arcane: 'audio/sfx/weapons/magic_arcane.ogg',
  bubble_pop: 'audio/sfx/weapons/bubble_pop.ogg',
  music_strum: 'audio/sfx/weapons/music_strum.ogg',
  hit_blade: 'audio/sfx/weapons/hit_blade.ogg',
  hit_heavy: 'audio/sfx/weapons/hit_heavy.ogg',
  hit_crit: 'audio/sfx/weapons/hit_crit.ogg',
};

const ALL_CLIP_IDS = Object.keys(CLIP_FILES) as WeaponSfxClipId[];

type ElementFlavor = 'fire' | 'ice' | 'thunder' | 'water' | 'music' | 'arcane' | null;

function detectElementFlavor(weapon: FurryWeaponDef, key: string): ElementFlavor {
  const pk = weapon.projectileKind;
  if (
    weapon.burn ||
    pk === 'flameWave' ||
    pk === 'foxEmber' ||
    pk === 'chili' ||
    weapon.whipEffect === 'firecracker' ||
    /(fire|flame|blaze|inferno|ember|magma|lava|pyro|solar|sun|phoenix|火|焰|炎|熔|焚|烈日|炙|辣)/.test(key)
  ) {
    return 'fire';
  }
  if (
    pk === 'icicle' ||
    pk === 'snowflake' ||
    pk === 'crystalShard' ||
    weapon.whipEffect === 'frost' ||
    /(ice|frost|snow|glacier|blizzard|crystal|freeze|chill|cryo|diamond|冰|霜|雪|晶|寒|冻|棱镜)/.test(key)
  ) {
    return 'ice';
  }
  if (
    weapon.behavior === 'mageChain' ||
    (weapon.chainJumps ?? 0) > 0 ||
    /(thunder|lightning|volt|spark|storm|shock|plasma|tesla|electric|雷|电|霆|闪|磁|高压)/.test(key)
  ) {
    return 'thunder';
  }
  if (
    pk === 'bubble' ||
    pk === 'waterDrop' ||
    pk === 'bobaPearl' ||
    pk === 'paintBlob' ||
    /(bubble|water|aqua|ocean|wave|boba|tea|milk|slime|ink|paint|splash|泡|水|海|浪|奶茶|波霸|汁|颜料|墨)/.test(key)
  ) {
    return 'water';
  }
  if (
    pk === 'musicNote' ||
    pk === 'soundWave' ||
    weapon.weaponShape === 'guitar' ||
    weapon.weaponShape === 'trumpet' ||
    weapon.weaponShape === 'whistle' ||
    weapon.weaponShape === 'megaphone' ||
    /(guitar|trumpet|violin|piano|harp|flute|melody|chord|song|music|bell|chime|sonic|bass|吉他|小号|喇叭|哨|琴|音|乐|歌|笛|铃)/.test(key)
  ) {
    return 'music';
  }
  if (
    weapon.rainbow ||
    weapon.behavior === 'mageBlackHole' ||
    weapon.behavior === 'mageMeteor' ||
    /(star|lunar|moon|void|nebula|cosmos|galaxy|astral|arcane|prism|zenith|spirit|soul|holy|星|月|虚空|黑洞|奥术|虹|神圣|魂|灵)/.test(key)
  ) {
    return 'arcane';
  }
  return null;
}

/** Stable tiny per-weapon deterministic pitch offset (-3.5%..+3.5%) so siblings in the same family sound distinct. */
function weaponTimbreOffset(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (((h >>> 0) % 1000) / 1000 - 0.5) * 0.07;
}

function rarityWeightScale(rarity: FurryWeaponDef['rarity']): number {
  switch (rarity) {
    case 'legendary':
      return 0.96;
    case 'epic':
      return 0.985;
    case 'fine':
      return 1.0;
    default:
      return 1.02;
  }
}

const profileCache = new Map<string, WeaponSfxProfile>();

/**
 * Classifies any of the 504 `FurryWeaponDef` weapons into a tailored studio
 * SFX profile (primary clip, optional elemental overlay, EQ filter, hit clip,
 * pitch/gain, and throttle interval).
 */
export function resolveWeaponSfxProfile(weapon: FurryWeaponDef): WeaponSfxProfile {
  const cached = profileCache.get(weapon.id);
  if (cached) return cached;

  const key = `${weapon.id} ${weapon.name} ${weapon.enName}`.toLowerCase();
  const shape = weapon.weaponShape;
  const beh = weapon.behavior;
  const pk = weapon.projectileKind;
  const elem = detectElementFlavor(weapon, key);
  const timbre = weaponTimbreOffset(weapon.id);
  const rScale = rarityWeightScale(weapon.rarity);

  const build = (partial: Omit<WeaponSfxProfile, 'minIntervalMs' | 'pitchJitter'> & {
    minIntervalMs?: number;
    pitchJitter?: number;
  }): WeaponSfxProfile => {
    const profile: WeaponSfxProfile = {
      ...partial,
      playbackRate: Math.max(0.62, Math.min(1.65, Number((partial.playbackRate * rScale + timbre).toFixed(3)))),
      minIntervalMs: Math.max(38, partial.minIntervalMs ?? 45),
      pitchJitter: partial.pitchJitter ?? 0.06,
    };
    profileCache.set(weapon.id, profile);
    return profile;
  };

  // ---- 1. SUMMONER WHIPS ----
  if (beh === 'summonWhip' || shape === 'whip') {
    const layer =
      elem === 'fire'
        ? { layerClip: 'magic_fire' as const, layerRate: 1.18, layerGain: 0.28 }
        : elem === 'ice'
        ? { layerClip: 'magic_ice' as const, layerRate: 1.15, layerGain: 0.28 }
        : elem === 'thunder'
        ? { layerClip: 'magic_thunder' as const, layerRate: 1.12, layerGain: 0.24 }
        : elem === 'arcane'
        ? { layerClip: 'magic_arcane' as const, layerRate: 1.35, layerGain: 0.2 }
        : {};
    return build({
      family: 'whip_crack',
      clip: 'whip_crack',
      playbackRate: weapon.whipEffect === 'morningStar' ? 0.88 : 1.05,
      gain: 0.62,
      filterType: 'highpass',
      filterFreq: 240,
      hitClip: weapon.whipEffect === 'morningStar' ? 'hit_heavy' : 'hit_blade',
      hitRate: 1.08,
      hitGain: 0.56,
      minIntervalMs: 48,
      ...layer,
    });
  }

  // ---- 2. SUMMONER MINION STAVES / ITEMS ----
  if (beh === 'summonMinion' || weapon.attackStyle === 'summon') {
    if (elem === 'music') {
      return build({
        family: 'summon_music',
        clip: 'music_strum',
        playbackRate: 1.12,
        gain: 0.48,
        layerClip: 'magic_arcane',
        layerRate: 1.32,
        layerGain: 0.22,
        hitClip: 'hit_blade',
        hitRate: 1.12,
        hitGain: 0.45,
        minIntervalMs: 55,
      });
    }
    if (elem === 'fire') {
      return build({
        family: 'summon_fire',
        clip: 'magic_arcane',
        playbackRate: 1.08,
        gain: 0.42,
        layerClip: 'magic_fire',
        layerRate: 1.08,
        layerGain: 0.34,
        hitClip: 'hit_blade',
        hitRate: 1.0,
        hitGain: 0.48,
        minIntervalMs: 55,
      });
    }
    if (elem === 'ice') {
      return build({
        family: 'summon_ice',
        clip: 'magic_ice',
        playbackRate: 1.08,
        gain: 0.5,
        layerClip: 'magic_arcane',
        layerRate: 1.25,
        layerGain: 0.24,
        hitClip: 'hit_blade',
        hitRate: 1.15,
        hitGain: 0.48,
        minIntervalMs: 55,
      });
    }
    if (elem === 'thunder') {
      return build({
        family: 'summon_thunder',
        clip: 'magic_thunder',
        playbackRate: 1.08,
        gain: 0.44,
        layerClip: 'magic_arcane',
        layerRate: 1.18,
        layerGain: 0.26,
        hitClip: 'hit_blade',
        hitRate: 1.12,
        hitGain: 0.48,
        minIntervalMs: 55,
      });
    }
    return build({
      family: 'summon_arcane',
      clip: 'magic_arcane',
      playbackRate: shape === 'book' || shape === 'tome' ? 1.16 : 1.04,
      gain: 0.46,
      filterType: 'highpass',
      filterFreq: 180,
      hitClip: 'hit_blade',
      hitRate: 1.05,
      hitGain: 0.48,
      minIntervalMs: 55,
    });
  }

  // ---- 3. LASERS & RAILGUNS (Ranger & Mage) ----
  if (beh === 'rangedLaser' || beh === 'mageMultiLaser' || beh === 'rangedRail' || pk === 'railBolt') {
    return build({
      family: beh === 'rangedRail' ? 'railgun_laser' : 'laser_beam',
      clip: 'laser_zap',
      playbackRate: beh === 'rangedRail' ? 0.84 : beh === 'mageMultiLaser' ? 1.12 : 1.0,
      gain: 0.52,
      layerClip: beh === 'rangedRail' ? 'gun_shot' : elem === 'thunder' ? 'magic_thunder' : undefined,
      layerRate: beh === 'rangedRail' ? 0.82 : 1.1,
      layerGain: 0.3,
      hitClip: beh === 'rangedRail' ? 'hit_heavy' : 'hit_blade',
      hitRate: 1.15,
      hitGain: 0.52,
      minIntervalMs: 48,
    });
  }

  // ---- 4. HEAVY CANNONS / EXPLOSIVE LAUNCHERS / GRENADES ----
  if (
    beh === 'rangedExplosive' ||
    shape === 'cannon' ||
    pk === 'explosive' ||
    pk === 'missile' ||
    pk === 'grenade'
  ) {
    return build({
      family: 'cannon_explosive',
      clip: 'cannon_boom',
      playbackRate: pk === 'grenade' ? 1.18 : pk === 'missile' ? 1.08 : 0.96,
      gain: 0.58,
      filterType: 'lowpass',
      filterFreq: 5200,
      hitClip: 'hit_heavy',
      hitRate: 0.88,
      hitGain: 0.62,
      minIntervalMs: 65,
    });
  }

  // ---- 5. MUSICAL / SONIC WEAPONS (Guitar, Trumpet, Megaphone, Music Notes) ----
  if (
    elem === 'music' &&
    (weapon.attackStyle === 'ranged' ||
      weapon.attackStyle === 'mage' ||
      shape === 'trumpet' ||
      shape === 'megaphone' ||
      shape === 'whistle')
  ) {
    return build({
      family: 'music_sonic',
      clip: 'music_strum',
      playbackRate:
        shape === 'whistle' ? 1.45 : shape === 'trumpet' ? 1.24 : shape === 'megaphone' ? 0.92 : 1.04,
      gain: 0.52,
      hitClip: 'hit_blade',
      hitRate: 1.12,
      hitGain: 0.48,
      minIntervalMs: 45,
    });
  }

  // ---- 6. MELEE WEAPONS (Warrior + Melee Student) ----
  if (weapon.attackStyle === 'melee') {
    // 6a. Yo-yo melee moveset
    if (shape === 'yoyo' || pk === 'yoyoOrb') {
      return build({
        family: 'yoyo_throw',
        clip: 'throw_whoosh',
        playbackRate: 1.12,
        gain: 0.54,
        filterType: 'bandpass',
        filterFreq: 1650,
        hitClip: 'hit_blade',
        hitRate: 1.18,
        hitGain: 0.5,
        minIntervalMs: 42,
      });
    }

    // 6b. Frying pans / metal pots / shields — unmistakable metallic clang!
    if (shape === 'pan' || /\b(pan|wok|pot|skillet|shield)\b|(平底锅|铁锅|煎锅|锣|盾)/.test(key)) {
      return build({
        family: 'pan_clang',
        clip: 'pan_clang',
        playbackRate: 1.06,
        gain: 0.52,
        hitClip: 'pan_clang',
        hitRate: 1.22,
        hitGain: 0.56,
        minIntervalMs: 52,
      });
    }

    const meleeStyle = resolveMeleeSlashStyle(weapon);

    // 6c. Battleaxe / Hatchet cleave (check shape === 'axe' before generic meleeSlam!)
    if (shape === 'axe' || (meleeStyle === 'axe' && shape !== 'guitar')) {
      return build({
        family: 'axe_chop',
        clip: 'axe_chop',
        playbackRate: beh === 'meleeSlam' ? 0.88 : 0.96,
        gain: 0.62,
        layerClip:
          elem === 'fire'
            ? 'magic_fire'
            : elem === 'ice'
            ? 'magic_ice'
            : elem === 'thunder'
            ? 'magic_thunder'
            : 'heavy_cleave',
        layerRate: 0.94,
        layerGain: 0.28,
        hitClip: 'hit_heavy',
        hitRate: 0.92,
        hitGain: 0.62,
        minIntervalMs: 48,
      });
    }

    // 6d. Greatsword / Heavy Scythe cleave
    if (shape === 'greatsword' || meleeStyle === 'greatsword' || meleeStyle === 'scythe') {
      return build({
        family: meleeStyle === 'scythe' ? 'scythe_cleave' : 'greatsword_cleave',
        clip: 'heavy_cleave',
        playbackRate: meleeStyle === 'scythe' ? 1.02 : 0.88,
        gain: 0.58,
        layerClip:
          elem === 'fire'
            ? 'magic_fire'
            : elem === 'ice'
            ? 'magic_ice'
            : elem === 'thunder'
            ? 'magic_thunder'
            : undefined,
        layerRate: 0.96,
        layerGain: 0.28,
        hitClip: 'hit_heavy',
        hitRate: 0.96,
        hitGain: 0.6,
        minIntervalMs: 50,
      });
    }

    // 6e. Katana / Razor Blade — crisp metallic slice!
    if (shape === 'katana' || meleeStyle === 'katana' || beh === 'meleeZenith') {
      return build({
        family: beh === 'meleeZenith' ? 'zenith_blade' : 'katana_cut',
        clip: 'sword_cut',
        playbackRate: beh === 'meleeZenith' ? 1.16 : 1.08,
        gain: 0.56,
        layerClip:
          beh === 'meleeZenith'
            ? 'magic_arcane'
            : elem === 'fire'
            ? 'magic_fire'
            : elem === 'ice'
            ? 'magic_ice'
            : elem === 'thunder'
            ? 'magic_thunder'
            : undefined,
        layerRate: beh === 'meleeZenith' ? 1.38 : 1.15,
        layerGain: 0.25,
        filterType: 'highpass',
        filterFreq: 260,
        hitClip: 'hit_blade',
        hitRate: 1.12,
        hitGain: 0.54,
        minIntervalMs: 40,
      });
    }

    // 6f. Dagger / Spear / Pencil / Ruler / Scissors — fast piercing thrust!
    if (shape === 'dagger' || meleeStyle === 'dagger' || meleeStyle === 'spear' || beh === 'meleeFlurry') {
      return build({
        family: meleeStyle === 'spear' ? 'spear_thrust' : 'dagger_thrust',
        clip: 'dagger_thrust',
        playbackRate: meleeStyle === 'spear' ? 0.96 : 1.18,
        gain: 0.56,
        layerClip:
          elem === 'ice'
            ? 'magic_ice'
            : elem === 'fire'
            ? 'magic_fire'
            : elem === 'thunder'
            ? 'magic_thunder'
            : undefined,
        layerRate: 1.18,
        layerGain: 0.22,
        filterType: 'highpass',
        filterFreq: 320,
        hitClip: 'hit_blade',
        hitRate: 1.18,
        hitGain: 0.5,
        minIntervalMs: 38,
      });
    }

    // 6g. Heavy Hammer / Bat / Slam / Guitar melee
    if (meleeStyle === 'hammer' || beh === 'meleeSlam') {
      const isGuitar = shape === 'guitar';
      return build({
        family: isGuitar ? 'guitar_smash' : 'hammer_smash',
        clip: isGuitar ? 'music_strum' : 'hammer_smash',
        playbackRate: isGuitar ? 0.92 : beh === 'meleeSlam' ? 0.9 : 1.02,
        gain: isGuitar ? 0.54 : 0.62,
        layerClip: isGuitar
          ? 'hammer_smash'
          : elem === 'fire'
          ? 'magic_fire'
          : elem === 'thunder'
          ? 'magic_thunder'
          : elem === 'ice'
          ? 'magic_ice'
          : undefined,
        layerRate: 1.0,
        layerGain: isGuitar ? 0.36 : 0.28,
        filterType: isGuitar ? undefined : 'lowpass',
        filterFreq: isGuitar ? undefined : 3800,
        hitClip: 'hit_heavy',
        hitRate: 0.9,
        hitGain: 0.64,
        minIntervalMs: 52,
      });
    }

    // 6h. Fan / Umbrella / Racket / Paintbrush / Chalk — airy swift whoosh!
    if (meleeStyle === 'fan' && shape !== 'sword') {
      return build({
        family: 'fan_whoosh',
        clip: 'throw_whoosh',
        playbackRate: shape === 'umbrella' ? 0.92 : 1.14,
        gain: 0.54,
        layerClip: elem === 'water' ? 'bubble_pop' : elem === 'ice' ? 'magic_ice' : undefined,
        layerRate: 1.15,
        layerGain: 0.24,
        hitClip: 'hit_blade',
        hitRate: 1.08,
        hitGain: 0.5,
        minIntervalMs: 42,
      });
    }

    // 6i. Standard Swords & Melee Waves
    return build({
      family: 'sword_light',
      clip: 'sword_light',
      playbackRate: beh === 'meleeWave' ? 1.06 : 1.02,
      gain: 0.56,
      layerClip:
        elem === 'fire'
          ? 'magic_fire'
          : elem === 'ice'
          ? 'magic_ice'
          : elem === 'thunder'
          ? 'magic_thunder'
          : elem === 'arcane'
          ? 'magic_arcane'
          : undefined,
      layerRate: 1.18,
      layerGain: 0.24,
      hitClip: 'hit_blade',
      hitRate: 1.04,
      hitGain: 0.54,
      minIntervalMs: 42,
    });
  }

  // ---- 7. RANGED WEAPONS (Bows, Guns, Shotguns, Gatlings, Thrown Weapons) ----
  if (weapon.attackStyle === 'ranged') {
    // 7a. Bows & Slingshots
    if (shape === 'bow' || shape === 'slingshot' || pk === 'starArrow' || /(bow|arrow|crossbow|sling|弓|箭|弩|弹弓)/.test(key)) {
      return build({
        family: shape === 'slingshot' ? 'slingshot_twang' : 'bow_twang',
        clip: 'bow_twang',
        playbackRate: shape === 'slingshot' ? 1.24 : 1.06,
        gain: 0.56,
        layerClip: 'throw_whoosh',
        layerRate: 1.28,
        layerGain: 0.24,
        filterType: 'highpass',
        filterFreq: 180,
        hitClip: 'hit_blade',
        hitRate: 1.12,
        hitGain: 0.52,
        minIntervalMs: 45,
      });
    }

    // 7b. Shotguns & Heavy Spread Blasters
    if (shape === 'shotgun' || (beh === 'rangedSpread' && (shape === 'rifle' || pk === 'pellet' || /(shotgun|scatter|blunderbuss|霰弹|散弹|喷子)/.test(key)))) {
      return build({
        family: 'shotgun_blast',
        clip: 'shotgun_blast',
        playbackRate: 0.98,
        gain: 0.56,
        hitClip: 'hit_heavy',
        hitRate: 1.02,
        hitGain: 0.56,
        minIntervalMs: 55,
      });
    }

    // 7c. Gatlings / SMGs / Rapid Fire Guns
    if (shape === 'gatling' || shape === 'smg' || (beh === 'rangedRapid' && (shape === 'rifle' || pk === 'gatling' || pk === 'pellet'))) {
      return build({
        family: shape === 'gatling' ? 'gatling_rapid' : 'smg_rapid',
        clip: 'gun_shot',
        playbackRate: shape === 'gatling' ? 1.28 : 1.18,
        gain: 0.44,
        filterType: 'highpass',
        filterFreq: 260,
        hitClip: 'hit_blade',
        hitRate: 1.18,
        hitGain: 0.44,
        minIntervalMs: 38,
      });
    }

    // 7d. Rifles / Pistols / Blasters
    if (shape === 'rifle' || pk === 'pellet' || /(gun|rifle|pistol|sniper|revolver|carbine|musket|枪|狙|步枪|左轮)/.test(key)) {
      return build({
        family: 'rifle_shot',
        clip: 'gun_shot',
        playbackRate: beh === 'rangedPierce' ? 0.9 : 1.04,
        gain: 0.52,
        hitClip: beh === 'rangedPierce' ? 'hit_heavy' : 'hit_blade',
        hitRate: 1.06,
        hitGain: 0.52,
        minIntervalMs: 44,
      });
    }

    // 7e. Bubble / Boba / Water / Paint ranged launchers
    if (elem === 'water' || pk === 'bobaPearl' || pk === 'paintBlob' || pk === 'bubble' || pk === 'waterDrop') {
      return build({
        family: 'bubble_pop',
        clip: 'bubble_pop',
        playbackRate: beh === 'rangedRapid' ? 1.16 : 1.02,
        gain: 0.56,
        hitClip: 'bubble_pop',
        hitRate: 1.24,
        hitGain: 0.46,
        minIntervalMs: 40,
      });
    }

    // 7f. Thrown blades / boomerangs / shurikens / cards / paper planes / balls / fruits / school supplies
    return build({
      family: 'throw_whoosh',
      clip: 'throw_whoosh',
      playbackRate:
        pk === 'boomerang' || pk === 'disc' || pk === 'card' || pk === 'paperPlane'
          ? 1.16
          : shape === 'ball' || shape === 'fruit'
          ? 0.94
          : 1.06,
      gain: 0.56,
      layerClip:
        elem === 'fire'
          ? 'magic_fire'
          : elem === 'ice'
          ? 'magic_ice'
          : elem === 'thunder'
          ? 'magic_thunder'
          : undefined,
      layerRate: 1.15,
      layerGain: 0.24,
      hitClip: shape === 'ball' || pk === 'bowlingBall' || pk === 'watermelon' ? 'hit_heavy' : 'hit_blade',
      hitRate: 1.04,
      hitGain: 0.52,
      minIntervalMs: 42,
    });
  }

  // ---- 8. MAGE WEAPONS (Fire, Ice, Thunder, Water/Bubble, Meteor, Black Hole, Arcane) ----
  if (beh === 'mageChain' || elem === 'thunder') {
    return build({
      family: 'magic_thunder',
      clip: 'magic_thunder',
      playbackRate: beh === 'mageChain' ? 1.02 : 1.12,
      gain: 0.54,
      filterType: 'highpass',
      filterFreq: 220,
      hitClip: 'magic_thunder',
      hitRate: 1.25,
      hitGain: 0.44,
      minIntervalMs: 48,
    });
  }

  if (elem === 'fire') {
    return build({
      family: 'magic_fire',
      clip: 'magic_fire',
      playbackRate: beh === 'mageMeteor' ? 0.86 : 1.04,
      gain: 0.62,
      layerClip: beh === 'mageMeteor' ? 'cannon_boom' : undefined,
      layerRate: 1.12,
      layerGain: 0.28,
      hitClip: 'hit_heavy',
      hitRate: 1.06,
      hitGain: 0.52,
      minIntervalMs: 46,
    });
  }

  if (elem === 'ice') {
    return build({
      family: 'magic_ice',
      clip: 'magic_ice',
      playbackRate: beh === 'mageFan' ? 1.12 : 1.02,
      gain: 0.56,
      filterType: 'highpass',
      filterFreq: 350,
      hitClip: 'magic_ice',
      hitRate: 1.22,
      hitGain: 0.48,
      minIntervalMs: 44,
    });
  }

  if (elem === 'water' || beh === 'mageBounce') {
    return build({
      family: 'magic_water',
      clip: 'bubble_pop',
      playbackRate: 1.04,
      gain: 0.54,
      layerClip: 'magic_arcane',
      layerRate: 1.32,
      layerGain: 0.18,
      hitClip: 'bubble_pop',
      hitRate: 1.22,
      hitGain: 0.46,
      minIntervalMs: 44,
    });
  }

  if (beh === 'mageMeteor') {
    return build({
      family: 'magic_meteor',
      clip: 'magic_arcane',
      playbackRate: 0.9,
      gain: 0.46,
      layerClip: 'magic_fire',
      layerRate: 0.92,
      layerGain: 0.36,
      hitClip: 'hit_heavy',
      hitRate: 0.92,
      hitGain: 0.58,
      minIntervalMs: 55,
    });
  }

  if (beh === 'mageBlackHole') {
    return build({
      family: 'magic_blackhole',
      clip: 'magic_arcane',
      playbackRate: 0.74,
      gain: 0.52,
      filterType: 'lowpass',
      filterFreq: 2600,
      hitClip: 'hit_heavy',
      hitRate: 0.84,
      hitGain: 0.5,
      minIntervalMs: 65,
    });
  }

  // Default Arcane / Starlight / Homing Mage spell
  return build({
    family: 'magic_arcane',
    clip: 'magic_arcane',
    playbackRate: beh === 'mageHoming' ? 1.18 : 1.08,
    gain: 0.48,
    filterType: 'highpass',
    filterFreq: 200,
    hitClip: 'hit_blade',
    hitRate: 1.14,
    hitGain: 0.48,
    minIntervalMs: 46,
  });
}

interface ActiveVoice {
  source: AudioBufferSourceNode;
  gain: GainNode;
  startedAt: number;
}

function cancelAndHold(param: AudioParam, now: number): void {
  try {
    const holdable = param as AudioParam & {
      cancelAndHoldAtTime?: (cancelTime: number) => AudioParam;
    };
    if (typeof holdable.cancelAndHoldAtTime === 'function') {
      holdable.cancelAndHoldAtTime(now);
    } else {
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
    }
  } catch {
    try {
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
    } catch {
      // Ignore closed/locked AudioParam errors
    }
  }
}

class WeaponSfxEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private warmLowpass: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private buffers = new Map<WeaponSfxClipId, AudioBuffer>();
  private trimOffsets = new Map<WeaponSfxClipId, number>();
  private loadingPromises = new Map<WeaponSfxClipId, Promise<AudioBuffer | null>>();
  private rawArrayBuffers = new Map<WeaponSfxClipId, ArrayBuffer>();
  private lastPlayedMs = new Map<string, number>();
  private activeVoices: ActiveVoice[] = [];
  private activeSynthNodes = new Set<AudioScheduledSourceNode>();
  private noiseBuffer: AudioBuffer | null = null;
  private preloaded = false;
  private localMuted = false;
  private hiddenSuspended = false;
  private listenersAttached = false;
  private disposeGeneration = 0;

  private readonly MAX_VOICES = 14;
  private readonly BASE_MASTER_GAIN = 0.42;

  private resumeIfAudible(): void {
    if (
      !this.isEffectiveMuted() &&
      this.getVolumeScale() > 0.001 &&
      !(typeof document !== 'undefined' && document.hidden) &&
      this.ctx &&
      (this.ctx.state === 'suspended' || (this.ctx.state as string) === 'interrupted')
    ) {
      this.hiddenSuspended = false;
      try {
        this.ctx.resume().catch(() => {});
      } catch {
        // Ignore resume errors
      }
    }
  }

  private readonly handleSfxVolumeChanged = (): void => {
    if (soundEngine.getEffectiveSfxVolume() > 0.001) {
      this.localMuted = false;
    }
    this.syncMasterGain();
    this.resumeIfAudible();
  };

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === 'undefined' || !this.ctx || this.ctx.state === 'closed') return;
    if (document.hidden) {
      if (this.ctx.state === 'running') {
        const ctx = this.ctx;
        this.hiddenSuspended = true;
        try {
          const res = ctx.suspend();
          if (res && typeof res.then === 'function') {
            res
              .then(() => {
                if (
                  typeof document !== 'undefined' &&
                  !document.hidden &&
                  this.ctx === ctx &&
                  (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted')
                ) {
                  this.hiddenSuspended = false;
                  if (!this.isEffectiveMuted()) {
                    try {
                      ctx.resume().catch(() => {});
                    } catch {
                      // Ignore resume errors
                    }
                  }
                }
              })
              .catch(() => {});
          }
        } catch {
          // Ignore suspend errors
        }
      }
    } else if (this.hiddenSuspended) {
      this.hiddenSuspended = false;
      if (
        !this.isEffectiveMuted() &&
        (this.ctx.state === 'suspended' || (this.ctx.state as string) === 'interrupted')
      ) {
        this.ctx.resume().catch(() => {});
      }
    }
  };

  private attachGlobalListeners(): void {
    if (this.listenersAttached) return;
    if (typeof window !== 'undefined') {
      window.addEventListener('dongdong:sfx-volume-changed', this.handleSfxVolumeChanged);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
    this.listenersAttached = true;
  }

  constructor() {
    this.attachGlobalListeners();
  }

  public dispose(): void {
    this.disposeGeneration += 1;
    this.hiddenSuspended = false;
    if (this.listenersAttached) {
      if (typeof window !== 'undefined') {
        window.removeEventListener('dongdong:sfx-volume-changed', this.handleSfxVolumeChanged);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      }
      this.listenersAttached = false;
    }
    const voices = this.activeVoices.splice(0, this.activeVoices.length);
    for (const v of voices) {
      try {
        v.source.stop();
        v.source.disconnect();
        v.gain.disconnect();
      } catch {
        // Already stopped or disconnected
      }
    }
    for (const node of Array.from(this.activeSynthNodes)) {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // Already stopped or disconnected
      }
    }
    this.activeSynthNodes.clear();
    this.buffers.clear();
    this.trimOffsets.clear();
    this.rawArrayBuffers.clear();
    this.loadingPromises.clear();
    this.lastPlayedMs.clear();
    this.preloaded = false;
    if (this.ctx) {
      const ctxToClose = this.ctx;
      this.ctx = null;
      this.compressor = null;
      this.warmLowpass = null;
      this.masterGain = null;
      this.noiseBuffer = null;
      if (ctxToClose.state !== 'closed') {
        ctxToClose.close().catch(() => {});
      }
    }
  }

  private isGlobalSfxMuted(): boolean {
    const vol = soundEngine.getEffectiveSfxVolume();
    return !Number.isFinite(vol) || vol <= 0.001;
  }

  private isEffectiveMuted(): boolean {
    return this.localMuted || this.isGlobalSfxMuted();
  }

  private syncMasterGain(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state === 'closed') return;
    try {
      const now = this.ctx.currentTime;
      const volScale = this.getVolumeScale();
      const shouldMute = this.isEffectiveMuted() || volScale <= 0;
      cancelAndHold(this.masterGain.gain, now);
      this.masterGain.gain.setTargetAtTime(
        shouldMute ? 0 : this.BASE_MASTER_GAIN * volScale,
        now,
        0.015
      );
      if (shouldMute && this.activeVoices.length > 0) {
        const voices = this.activeVoices.splice(0, this.activeVoices.length);
        for (const v of voices) {
          try {
            cancelAndHold(v.gain.gain, now);
            v.gain.gain.setTargetAtTime(0.0001, now, 0.008);
            v.source.stop(now + 0.025);
          } catch {
            // Already stopped
          }
        }
      }
    } catch {
      // Ignore Web Audio teardown/state errors
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    this.attachGlobalListeners();
    if (this.ctx && this.ctx.state === 'closed') {
      this.activeVoices.length = 0;
      this.activeSynthNodes.clear();
      this.hiddenSuspended = false;
      this.ctx = null;
      this.compressor = null;
      this.warmLowpass = null;
      this.masterGain = null;
      this.noiseBuffer = null;
    }
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      let ctx: AudioContext;
      try {
        ctx = new AudioCtx({ latencyHint: 'interactive' });
      } catch {
        try {
          ctx = new AudioCtx();
        } catch {
          return null;
        }
      }
      try {
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-16, ctx.currentTime);
        compressor.knee.setValueAtTime(18, ctx.currentTime);
        compressor.ratio.setValueAtTime(4.5, ctx.currentTime);
        compressor.attack.setValueAtTime(0.003, ctx.currentTime);
        compressor.release.setValueAtTime(0.12, ctx.currentTime);

        // Warm dark master low-pass filter: softens harsh 3kHz–10kHz metallic screech so
        // weapon swings feel weighty, velvety, rhythmic, and sit gently just below BGM!
        const warmLowpass = ctx.createBiquadFilter();
        warmLowpass.type = 'lowpass';
        warmLowpass.frequency.setValueAtTime(2050, ctx.currentTime);
        warmLowpass.Q.setValueAtTime(0.65, ctx.currentTime);

        const masterGain = ctx.createGain();
        // Calibrated slightly softer than BGM (~0.42 vs old 0.92) for a cozy, non-fatiguing mix!
        masterGain.gain.setValueAtTime(
          this.isEffectiveMuted() ? 0 : this.BASE_MASTER_GAIN * this.getVolumeScale(),
          ctx.currentTime
        );
        masterGain.connect(warmLowpass);
        warmLowpass.connect(compressor);
        compressor.connect(ctx.destination);

        this.ctx = ctx;
        this.compressor = compressor;
        this.warmLowpass = warmLowpass;
        this.masterGain = masterGain;
      } catch {
        void ctx.close().catch(() => {});
        this.ctx = null;
        this.compressor = null;
        this.warmLowpass = null;
        this.masterGain = null;
        return null;
      }
    }
    if (
      typeof document !== 'undefined' &&
      document.hidden &&
      this.ctx.state === 'running'
    ) {
      const ctx = this.ctx;
      this.hiddenSuspended = true;
      try {
        const res = ctx.suspend();
        if (res && typeof res.then === 'function') {
          res
            .then(() => {
              if (
                typeof document !== 'undefined' &&
                !document.hidden &&
                this.ctx === ctx &&
                (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted')
              ) {
                this.hiddenSuspended = false;
                if (!this.isEffectiveMuted()) {
                  try {
                    ctx.resume().catch(() => {});
                  } catch {
                    // Ignore resume errors
                  }
                }
              }
            })
            .catch(() => {});
        }
      } catch {
        // Ignore suspend errors
      }
    } else if (
      !this.isEffectiveMuted() &&
      !(typeof document !== 'undefined' && document.hidden) &&
      (this.ctx.state === 'suspended' || (this.ctx.state as string) === 'interrupted')
    ) {
      this.hiddenSuspended = false;
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.isEffectiveMuted();
  }

  public setMuted(muted: boolean): void {
    this.localMuted = Boolean(muted);
    this.syncMasterGain();
    if (!this.localMuted) {
      this.resumeIfAudible();
    }
  }

  private getVolumeScale(): number {
    if (this.localMuted) return 0;
    const vol = soundEngine.getEffectiveSfxVolume();
    if (!Number.isFinite(vol) || vol <= 0.001) return 0;
    return Math.min(1, Math.max(0, vol));
  }

  /** Eagerly fetches & decodes all 23 CC0 studio SFX clips in the background. */
  public preload(): void {
    if (typeof window === 'undefined') return;
    if (this.preloaded) {
      // If AudioContext is now ready, decode any raw buffers fetched earlier
      if (this.ctx && this.rawArrayBuffers.size > 0) {
        for (const clipId of Array.from(this.rawArrayBuffers.keys())) {
          void this.loadClip(clipId);
        }
      }
      return;
    }
    this.preloaded = true;
    for (const clipId of ALL_CLIP_IDS) {
      void this.loadClip(clipId);
    }
  }

  /** Unlocks the AudioContext on first pointer/keyboard gesture and ensures preloading. */
  public unlock(): void {
    this.ensureContext();
    this.preload();
  }

  private loadClip(clipId: WeaponSfxClipId): Promise<AudioBuffer | null> {
    const existing = this.buffers.get(clipId);
    if (existing) return Promise.resolve(existing);

    const inflight = this.loadingPromises.get(clipId);
    if (inflight) return inflight;

    const gen = this.disposeGeneration;
    const promise = (async () => {
      try {
        let raw = this.rawArrayBuffers.get(clipId);
        if (!raw) {
          const url = resolvePublicAudioUrl(CLIP_FILES[clipId]);
          const res = await fetch(url);
          if (!res.ok) return null;
          raw = await res.arrayBuffer();
        }
        if (gen !== this.disposeGeneration) return null;
        const nav =
          typeof navigator !== 'undefined'
            ? (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } })
            : null;
        const canDecodeNow =
          (this.ctx !== null && this.ctx.state !== 'closed') ||
          Boolean(nav?.userActivation?.hasBeenActive);
        if (!canDecodeNow) {
          this.rawArrayBuffers.set(clipId, raw);
          return null;
        }
        const ctx = this.ensureContext();
        if (!ctx) {
          this.rawArrayBuffers.set(clipId, raw);
          return null;
        }
        // Copy before decodeAudioData because decoding detaches the ArrayBuffer
        const decoded = await ctx.decodeAudioData(raw.slice(0));
        if (gen !== this.disposeGeneration) return null;
        this.rawArrayBuffers.delete(clipId);
        this.buffers.set(clipId, decoded);
        this.trimOffsets.set(clipId, this.computeTransientOffsetSec(decoded));
        return decoded;
      } catch {
        return null;
      } finally {
        if (gen === this.disposeGeneration) {
          this.loadingPromises.delete(clipId);
        }
      }
    })();

    this.loadingPromises.set(clipId, promise);
    return promise;
  }

  /**
   * Scans decoded PCM samples to skip any leading silence or slow pre-roll air
   * in CC0 foley clips so every weapon attack fires at its exact transient peak
   * the instant the player presses the attack key (0ms sync lag).
   */
  private computeTransientOffsetSec(buffer: AudioBuffer): number {
    const chCount = buffer.numberOfChannels;
    const len = buffer.length;
    if (chCount === 0 || len === 0 || buffer.sampleRate <= 0) return 0;

    let peak = 0;
    for (let c = 0; c < chCount; c++) {
      const data = buffer.getChannelData(c);
      for (let i = 0; i < len; i += 2) {
        const a = Math.abs(data[i]);
        if (a > peak) peak = a;
      }
    }
    if (peak < 0.01) return 0;

    // Trigger right as the real swing/crack transient begins (>= 10% of peak, min 0.015) for 0ms sync
    const threshold = Math.max(0.015, peak * 0.10);
    let firstIdx = 0;
    outer: for (let i = 0; i < len; i++) {
      for (let c = 0; c < chCount; c++) {
        if (Math.abs(buffer.getChannelData(c)[i]) >= threshold) {
          firstIdx = i;
          break outer;
        }
      }
    }

    // Step back 1.5ms for a smooth clickless attack ramp; never cut past last 55ms
    const rawSec = firstIdx / buffer.sampleRate;
    const maxSafeTrim = Math.max(0, buffer.duration - 0.055);
    return Math.max(0, Math.min(maxSafeTrim, rawSec - 0.0015));
  }

  private checkThrottle(key: string, minIntervalMs: number): boolean {
    const now = performance.now();
    const prev = this.lastPlayedMs.get(key) ?? -Infinity;
    if (now - prev < minIntervalMs) return false;
    this.lastPlayedMs.set(key, now);
    return true;
  }

  private allocateVoiceSlot(ctx: AudioContext): void {
    const now = ctx.currentTime;
    while (this.activeVoices.length >= this.MAX_VOICES) {
      const oldest = this.activeVoices.shift();
      if (!oldest) break;
      try {
        cancelAndHold(oldest.gain.gain, now);
        oldest.gain.gain.setTargetAtTime(0.0001, now, 0.008);
        oldest.source.stop(now + 0.025);
      } catch {
        // Already stopped
      }
    }
  }

  /**
   * Short, crisp filtered white-noise transient fallback ONLY while a real studio
   * buffer is still decoding on the very first millisecond of play (never raw sawtooth!).
   */
  private playFilteredNoiseTransient(
    ctx: AudioContext,
    gainLevel: number,
    centerFreq: number,
    durationSec: number
  ): void {
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;
    const safeGainLevel = Number.isFinite(gainLevel) && gainLevel > 0 ? gainLevel : 0.2;
    const safeCenterFreq =
      Number.isFinite(centerFreq) && centerFreq > 0
        ? Math.max(40, Math.min(18000, centerFreq))
        : 1200;
    const safeDurationSec =
      Number.isFinite(durationSec) && durationSec > 0
        ? Math.max(0.01, Math.min(2.0, durationSec))
        : 0.065;

    let src: AudioBufferSourceNode | null = null;
    let filter: BiquadFilterNode | null = null;
    let g: GainNode | null = null;
    try {
      if (!this.noiseBuffer) {
        const len = Math.floor(ctx.sampleRate * 0.14);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
        }
        this.noiseBuffer = buf;
      }
      const now = ctx.currentTime;
      src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(safeCenterFreq, now);
      filter.Q.setValueAtTime(1.4, now);

      g = ctx.createGain();
      g.gain.setValueAtTime(Math.max(0.0005, Math.min(1.2, safeGainLevel * 0.55)), now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + safeDurationSec);

      src.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      const localSrc = src;
      const localFilter = filter;
      const localG = g;
      this.activeSynthNodes.add(localSrc);
      localSrc.onended = () => {
        this.activeSynthNodes.delete(localSrc);
        try {
          localSrc.disconnect();
          localFilter.disconnect();
          localG.disconnect();
        } catch {
          // Already disconnected
        }
      };
      localSrc.start(now);
      localSrc.stop(now + safeDurationSec + 0.01);
    } catch {
      if (src) {
        this.activeSynthNodes.delete(src);
        try {
          src.disconnect();
        } catch {
          // Ignore partial cleanup errors
        }
      }
      if (filter) {
        try {
          filter.disconnect();
        } catch {
          // Ignore partial cleanup errors
        }
      }
      if (g) {
        try {
          g.disconnect();
        } catch {
          // Ignore partial cleanup errors
        }
      }
    }
  }

  private playBufferClip(
    clipId: WeaponSfxClipId,
    opts: {
      playbackRate: number;
      gain: number;
      pitchJitter?: number;
      filterType?: 'highpass' | 'lowpass' | 'bandpass';
      filterFreq?: number;
      delaySec?: number;
      throttleKey?: string;
      minIntervalMs?: number;
    }
  ): void {
    if (typeof document !== 'undefined' && document.hidden) return;
    const volScale = this.getVolumeScale();
    if (volScale <= 0) return;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;

    const minMs = Math.max(22, Number.isFinite(opts.minIntervalMs) ? opts.minIntervalMs! : 24);
    const tKey = opts.throttleKey ?? clipId;
    if (!this.checkThrottle(tKey, minMs)) return;

    const safeRate =
      Number.isFinite(opts.playbackRate) && opts.playbackRate > 0 ? opts.playbackRate : 1.0;
    const safeGain = Number.isFinite(opts.gain) && opts.gain > 0 ? opts.gain : 0.45;
    const safeJitter =
      opts.pitchJitter !== undefined && Number.isFinite(opts.pitchJitter)
        ? Math.max(0, Math.min(0.5, opts.pitchJitter))
        : 0.06;
    const safeDelay =
      opts.delaySec !== undefined && Number.isFinite(opts.delaySec) && opts.delaySec > 0
        ? opts.delaySec
        : 0;
    const safeFilterFreq =
      opts.filterFreq !== undefined && Number.isFinite(opts.filterFreq) && opts.filterFreq > 0
        ? Math.max(20, Math.min(20000, opts.filterFreq))
        : undefined;

    const buffer = this.buffers.get(clipId);
    if (!buffer) {
      void this.loadClip(clipId);
      // Crisp filtered-noise transient while studio clip decodes on first frame
      const freq =
        clipId.includes('cannon') || clipId.includes('hammer')
          ? 340
          : clipId.includes('ice') || clipId.includes('dagger')
          ? 2400
          : 1200;
      this.playFilteredNoiseTransient(ctx, safeGain, freq, 0.065);
      return;
    }

    this.allocateVoiceSlot(ctx);

    const randFactor = 1 + (Math.random() * 2 - 1) * safeJitter;
    const finalRate = Math.max(0.5, Math.min(2.0, safeRate * randFactor));
    const finalGain = Math.max(0.001, Math.min(1.2, safeGain));

    let src: AudioBufferSourceNode | null = null;
    let gainNode: GainNode | null = null;
    let filter: BiquadFilterNode | null = null;
    let voice: ActiveVoice | null = null;
    try {
      const now = ctx.currentTime + safeDelay;
      const rawTrimOffset = this.trimOffsets.get(clipId) ?? 0;
      const trimOffset = Math.max(
        0,
        Math.min(rawTrimOffset, Math.max(0, buffer.duration - 0.005))
      );
      src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.setValueAtTime(finalRate, now);

      gainNode = ctx.createGain();
      if (trimOffset > 0.002) {
        gainNode.gain.setValueAtTime(0.001, now);
        gainNode.gain.linearRampToValueAtTime(finalGain, now + 0.0025);
      } else {
        gainNode.gain.setValueAtTime(finalGain, now);
      }

      if (opts.filterType && safeFilterFreq !== undefined) {
        filter = ctx.createBiquadFilter();
        filter.type = opts.filterType;
        filter.frequency.setValueAtTime(safeFilterFreq, now);
        src.connect(filter);
        filter.connect(gainNode);
      } else {
        src.connect(gainNode);
      }

      gainNode.connect(this.masterGain);

      const localSrc = src;
      const localGain = gainNode;
      const localFilter = filter;
      const localVoice: ActiveVoice = { source: localSrc, gain: localGain, startedAt: now };
      voice = localVoice;
      this.activeVoices.push(localVoice);
      localSrc.onended = () => {
        const idx = this.activeVoices.indexOf(localVoice);
        if (idx >= 0) this.activeVoices.splice(idx, 1);
        try {
          localSrc.disconnect();
          if (localFilter) localFilter.disconnect();
          localGain.disconnect();
        } catch {
          // Already disconnected
        }
      };

      localSrc.start(now, trimOffset);
    } catch {
      if (voice) {
        const idx = this.activeVoices.indexOf(voice);
        if (idx >= 0) this.activeVoices.splice(idx, 1);
      }
      try {
        src?.disconnect();
      } catch {
        // Ignore partial cleanup errors
      }
      try {
        filter?.disconnect();
      } catch {
        // Ignore partial cleanup errors
      }
      try {
        gainNode?.disconnect();
      } catch {
        // Ignore partial cleanup errors
      }
    }
  }

  /**
   * Plays the tailored studio attack sound for any of the 504 weapons, with:
   *  - Authentic 3-hit rhythmic combo cadence across ALL 9 melee styles (Hammer 呼-呼-砰,
   *    Sword 刷-嚓-铮刺, Katana 嗖-唰-斩, Dagger 咻-咻-嘶拉, Axe 劈-旋-重劈,
   *    Greatsword 嗡-扫-落斩, Scythe 勾-割-收割, Spear 点-连-贯冲, Fan 轻拂-旋拂-花绽)
   *  - Distinct special-move signatures (Dash-Slash, Rising Uppercut, Dive-Slam Start/Land, Down-Pogo)
   *  - Warm dark low-pass mix calibrated slightly softer than BGM with 0ms transient onset!
   */
  public playWeaponAttack(
    weapon: FurryWeaponDef,
    comboStep = 0,
    options?: {
      chargeRatio?: number;
      isDashSlash?: boolean;
      isSlam?: boolean;
      isUppercut?: boolean;
      isDiveSlamStart?: boolean;
      isDiveSlamLand?: boolean;
      isPogo?: boolean;
    }
  ): void {
    const profile = resolveWeaponSfxProfile(weapon);
    const rawCharge = options?.chargeRatio;
    const charge =
      typeof rawCharge === 'number' && Number.isFinite(rawCharge)
        ? Math.max(0, Math.min(1, rawCharge))
        : 0;
    const safeComboStep = Number.isFinite(comboStep) ? Math.trunc(comboStep) : 0;
    const step = ((safeComboStep % 3) + 3) % 3;
    const usesSignatureNonSlashSfx =
      weapon.behavior === 'summonWhip' ||
      weapon.weaponShape === 'whip' ||
      weapon.weaponShape === 'yoyo' ||
      weapon.weaponShape === 'pan' ||
      weapon.weaponShape === 'guitar';
    const meleeStyle =
      weapon.attackStyle === 'melee' && !usesSignatureNonSlashSfx
        ? resolveMeleeSlashStyle(weapon)
        : null;
    const isHeavyWeapon =
      meleeStyle === 'hammer' ||
      meleeStyle === 'axe' ||
      meleeStyle === 'greatsword' ||
      weapon.behavior === 'meleeSlam';

    // ---- SPECIAL MOVE A: RISING DRAGON UPPERCUT (升龙挑空斩) ----
    if (options?.isUppercut) {
      this.playBufferClip('throw_whoosh', {
        playbackRate: isHeavyWeapon ? 0.94 : 1.18,
        gain: 0.48,
        pitchJitter: 0.03,
        filterType: 'lowpass',
        filterFreq: isHeavyWeapon ? 1350 : 1850,
        throttleKey: 'atk:uppercut:air',
        minIntervalMs: 30,
      });
      const upClip: WeaponSfxClipId =
        meleeStyle === 'hammer'
          ? 'hammer_smash'
          : meleeStyle === 'axe' || meleeStyle === 'greatsword'
          ? 'axe_chop'
          : meleeStyle === 'scythe' || meleeStyle === 'fan'
          ? 'magic_arcane'
          : 'sword_cut';
      this.playBufferClip(upClip, {
        playbackRate: meleeStyle === 'hammer' ? 1.06 : 1.16,
        gain: 0.44,
        pitchJitter: 0.03,
        filterType: 'lowpass',
        filterFreq: 1850,
        throttleKey: 'atk:uppercut:edge',
        minIntervalMs: 30,
      });
      return;
    }

    // ---- SPECIAL MOVE B: AIR DIVE-SLAM START & LANDING (破空下砸) ----
    if (options?.isDiveSlamStart) {
      this.playBufferClip('throw_whoosh', {
        playbackRate: 0.66,
        gain: 0.56,
        pitchJitter: 0.02,
        filterType: 'lowpass',
        filterFreq: 1050,
        throttleKey: 'atk:diveslam:start',
        minIntervalMs: 40,
      });
      this.playBufferClip('heavy_cleave', {
        playbackRate: 0.8,
        gain: 0.34,
        pitchJitter: 0.03,
        filterType: 'lowpass',
        filterFreq: 1150,
        throttleKey: 'atk:diveslam:edge',
        minIntervalMs: 40,
      });
      return;
    }
    if (options?.isDiveSlamLand) {
      const landClip: WeaponSfxClipId =
        meleeStyle === 'hammer' || weapon.behavior === 'meleeSlam' ? 'hammer_smash' : 'heavy_cleave';
      this.playBufferClip(landClip, {
        playbackRate: 0.78,
        gain: 0.74,
        pitchJitter: 0.03,
        filterType: 'lowpass',
        filterFreq: 1450,
        throttleKey: 'atk:diveslam:land',
        minIntervalMs: 45,
      });
      this.playBufferClip('cannon_boom', {
        playbackRate: 0.88,
        gain: 0.36,
        pitchJitter: 0.03,
        filterType: 'lowpass',
        filterFreq: 720,
        throttleKey: 'atk:diveslam:sub',
        minIntervalMs: 45,
      });
      return;
    }

    // ---- SPECIAL MOVE C: DOWN-POGO BOUNCE CUT (下劈弹跳) ----
    if (options?.isPogo) {
      const pogoClip: WeaponSfxClipId =
        meleeStyle === 'hammer'
          ? 'pan_clang'
          : meleeStyle === 'spear' || meleeStyle === 'dagger'
          ? 'dagger_thrust'
          : 'sword_light';
      this.playBufferClip(pogoClip, {
        playbackRate: meleeStyle === 'hammer' ? 0.94 : 1.2,
        gain: 0.44,
        pitchJitter: 0.04,
        filterType: 'lowpass',
        filterFreq: 1750,
        throttleKey: 'atk:pogo',
        minIntervalMs: 28,
      });
      return;
    }

    // ---- SPECIAL MOVE D: DASH-SLASH (冲刺瞬斩) ----
    if (options?.isDashSlash) {
      this.playBufferClip('throw_whoosh', {
        playbackRate: isHeavyWeapon ? 1.05 : 1.32,
        gain: 0.46,
        pitchJitter: 0.03,
        filterType: 'lowpass',
        filterFreq: 1750,
        throttleKey: 'atk:dash:whoosh',
        minIntervalMs: 28,
      });
      const dashClip: WeaponSfxClipId =
        meleeStyle === 'hammer'
          ? 'hammer_smash'
          : meleeStyle === 'axe' || meleeStyle === 'greatsword' || meleeStyle === 'scythe'
          ? 'heavy_cleave'
          : 'dagger_thrust';
      this.playBufferClip(dashClip, {
        playbackRate: meleeStyle === 'hammer' ? 1.0 : 1.14,
        gain: 0.54,
        pitchJitter: 0.03,
        filterType: 'lowpass',
        filterFreq: 1900,
        throttleKey: 'atk:dash:cut',
        minIntervalMs: 28,
      });
      return;
    }

    const playMeleeElementLayer = (tag: string, stepIdx: number) => {
      if (!profile.layerClip) return;
      this.playBufferClip(profile.layerClip, {
        playbackRate: (profile.layerRate ?? 1) * (stepIdx === 1 ? 1.06 : stepIdx === 2 ? 0.9 : 1),
        gain: (profile.layerGain ?? 0.22) * 0.65,
        filterType: 'lowpass',
        filterFreq: 1800,
        throttleKey: `layer:${tag}:${stepIdx}`,
        minIntervalMs: 28,
      });
    };

    // ---- 1. HAMMER / HEAVY SLAM 3-HIT CADENCE: 呼 (0) -> 呼 (1) -> 砰! (2) ----
    if (meleeStyle === 'hammer' || weapon.behavior === 'meleeSlam') {
      const isFinalSlam = step === 2 || Boolean(options?.isSlam);
      if (!isFinalSlam) {
        const isSecond = step === 1;
        this.playBufferClip('throw_whoosh', {
          playbackRate: isSecond ? 0.88 : 0.72,
          gain: isSecond ? 0.58 : 0.52,
          pitchJitter: 0.03,
          filterType: 'lowpass',
          filterFreq: isSecond ? 1220 : 940,
          throttleKey: `atk:hammer:s${step}`,
          minIntervalMs: 24,
        });
        this.playBufferClip('heavy_cleave', {
          playbackRate: isSecond ? 0.86 : 0.74,
          gain: 0.24,
          pitchJitter: 0.03,
          filterType: 'lowpass',
          filterFreq: 820,
          throttleKey: `atk:hammer_body:s${step}`,
          minIntervalMs: 24,
        });
        playMeleeElementLayer('hm', step);
        return;
      }

      // Hit 3 (Heavy Ground Slam "砰!!"): warm deep resonant impact + low sub punch
      this.playBufferClip('hammer_smash', {
        playbackRate: 0.84,
        gain: 0.72,
        pitchJitter: 0.03,
        filterType: 'lowpass',
        filterFreq: 1550,
        throttleKey: 'atk:hammer:slam',
        minIntervalMs: 28,
      });
      this.playBufferClip('hit_heavy', {
        playbackRate: 0.76,
        gain: 0.42,
        pitchJitter: 0.03,
        filterType: 'lowpass',
        filterFreq: 760,
        throttleKey: 'atk:hammer:slam_sub',
        minIntervalMs: 28,
      });
      playMeleeElementLayer('hm', 2);
      return;
    }

    // ---- 2. ALL OTHER 8 MELEE MOVESETS: BESPOKE 3-HIT RHYTHMIC CADENCE ----
    if (meleeStyle === 'sword') {
      // 刷 (light) -> 嚓 (reverse cut) -> 铮刺! (lunge thrust)
      if (step === 0) {
        this.playBufferClip('sword_light', { playbackRate: 0.94, gain: 0.52, filterType: 'lowpass', filterFreq: 1900, throttleKey: 'atk:sw:0', minIntervalMs: 24 });
      } else if (step === 1) {
        this.playBufferClip('sword_cut', { playbackRate: 1.08, gain: 0.54, filterType: 'lowpass', filterFreq: 2050, throttleKey: 'atk:sw:1', minIntervalMs: 24 });
      } else {
        this.playBufferClip('dagger_thrust', { playbackRate: 0.96, gain: 0.56, filterType: 'lowpass', filterFreq: 1950, throttleKey: 'atk:sw:2a', minIntervalMs: 24 });
        this.playBufferClip('sword_cut', { playbackRate: 0.82, gain: 0.4, filterType: 'lowpass', filterFreq: 1500, throttleKey: 'atk:sw:2b', minIntervalMs: 24 });
      }
      playMeleeElementLayer('sw', step);
      return;
    }

    if (meleeStyle === 'katana') {
      // 嗖 (quick draw) -> 唰 (agile return) -> 斩! (crisp iaido cleave)
      if (step === 0) {
        this.playBufferClip('sword_light', { playbackRate: 1.12, gain: 0.5, filterType: 'lowpass', filterFreq: 2050, throttleKey: 'atk:kt:0', minIntervalMs: 22 });
      } else if (step === 1) {
        this.playBufferClip('sword_cut', { playbackRate: 1.18, gain: 0.54, filterType: 'lowpass', filterFreq: 2150, throttleKey: 'atk:kt:1', minIntervalMs: 22 });
      } else {
        this.playBufferClip('heavy_cleave', { playbackRate: 1.06, gain: 0.56, filterType: 'lowpass', filterFreq: 1850, throttleKey: 'atk:kt:2a', minIntervalMs: 24 });
        this.playBufferClip('sword_cut', { playbackRate: 0.9, gain: 0.42, filterType: 'lowpass', filterFreq: 1700, throttleKey: 'atk:kt:2b', minIntervalMs: 24 });
      }
      playMeleeElementLayer('kt', step);
      return;
    }

    if (meleeStyle === 'dagger') {
      // 咻 -> 咻 -> 嘶拉! (twin rapid -> X-cross rip)
      if (step === 0) {
        this.playBufferClip('dagger_thrust', { playbackRate: 1.14, gain: 0.46, filterType: 'lowpass', filterFreq: 2000, throttleKey: 'atk:dg:0', minIntervalMs: 22 });
      } else if (step === 1) {
        this.playBufferClip('dagger_thrust', { playbackRate: 1.26, gain: 0.48, filterType: 'lowpass', filterFreq: 2100, throttleKey: 'atk:dg:1', minIntervalMs: 22 });
      } else {
        this.playBufferClip('sword_cut', { playbackRate: 1.12, gain: 0.54, filterType: 'lowpass', filterFreq: 1950, throttleKey: 'atk:dg:2a', minIntervalMs: 24 });
        this.playBufferClip('dagger_thrust', { playbackRate: 0.92, gain: 0.42, filterType: 'lowpass', filterFreq: 1650, throttleKey: 'atk:dg:2b', minIntervalMs: 24 });
      }
      playMeleeElementLayer('dg', step);
      return;
    }

    if (meleeStyle === 'axe') {
      // 呼劈 (heavy chop) -> 呼呼旋风 (360° whirlwind spin!) -> 重劈! (crushing overhead cleave)
      if (step === 0) {
        this.playBufferClip('axe_chop', { playbackRate: 0.88, gain: 0.56, filterType: 'lowpass', filterFreq: 1550, throttleKey: 'atk:ax:0', minIntervalMs: 24 });
      } else if (step === 1) {
        this.playBufferClip('throw_whoosh', { playbackRate: 1.04, gain: 0.58, filterType: 'lowpass', filterFreq: 1450, throttleKey: 'atk:ax:1a', minIntervalMs: 24 });
        this.playBufferClip('axe_chop', { playbackRate: 1.06, gain: 0.4, filterType: 'lowpass', filterFreq: 1600, throttleKey: 'atk:ax:1b', minIntervalMs: 24 });
      } else {
        this.playBufferClip('heavy_cleave', { playbackRate: 0.8, gain: 0.66, filterType: 'lowpass', filterFreq: 1500, throttleKey: 'atk:ax:2a', minIntervalMs: 26 });
        this.playBufferClip('hit_heavy', { playbackRate: 0.86, gain: 0.36, filterType: 'lowpass', filterFreq: 900, throttleKey: 'atk:ax:2b', minIntervalMs: 26 });
      }
      playMeleeElementLayer('ax', step);
      return;
    }

    if (meleeStyle === 'greatsword') {
      // 嗡挥 (deep sweeping air) -> 横扫 (broad heavy cut) -> 落斩! (massive overhead slam-cut)
      if (step === 0) {
        this.playBufferClip('throw_whoosh', { playbackRate: 0.76, gain: 0.52, filterType: 'lowpass', filterFreq: 1150, throttleKey: 'atk:gs:0a', minIntervalMs: 24 });
        this.playBufferClip('sword_light', { playbackRate: 0.74, gain: 0.36, filterType: 'lowpass', filterFreq: 1350, throttleKey: 'atk:gs:0b', minIntervalMs: 24 });
      } else if (step === 1) {
        this.playBufferClip('heavy_cleave', { playbackRate: 0.94, gain: 0.58, filterType: 'lowpass', filterFreq: 1600, throttleKey: 'atk:gs:1', minIntervalMs: 24 });
      } else {
        this.playBufferClip('heavy_cleave', { playbackRate: 0.76, gain: 0.66, filterType: 'lowpass', filterFreq: 1450, throttleKey: 'atk:gs:2a', minIntervalMs: 26 });
        this.playBufferClip('hammer_smash', { playbackRate: 0.94, gain: 0.38, filterType: 'lowpass', filterFreq: 1150, throttleKey: 'atk:gs:2b', minIntervalMs: 26 });
      }
      playMeleeElementLayer('gs', step);
      return;
    }

    if (meleeStyle === 'scythe') {
      // 勾拉 (hook pull) -> 横割 (wide reap) -> 收割! (deep dark harvest)
      if (step === 0) {
        this.playBufferClip('throw_whoosh', { playbackRate: 0.94, gain: 0.5, filterType: 'lowpass', filterFreq: 1450, throttleKey: 'atk:sc:0a', minIntervalMs: 24 });
        this.playBufferClip('magic_arcane', { playbackRate: 0.84, gain: 0.28, filterType: 'lowpass', filterFreq: 1400, throttleKey: 'atk:sc:0b', minIntervalMs: 24 });
      } else if (step === 1) {
        this.playBufferClip('sword_cut', { playbackRate: 0.88, gain: 0.54, filterType: 'lowpass', filterFreq: 1650, throttleKey: 'atk:sc:1', minIntervalMs: 24 });
      } else {
        this.playBufferClip('heavy_cleave', { playbackRate: 0.84, gain: 0.62, filterType: 'lowpass', filterFreq: 1550, throttleKey: 'atk:sc:2a', minIntervalMs: 26 });
        this.playBufferClip('magic_arcane', { playbackRate: 0.72, gain: 0.36, filterType: 'lowpass', filterFreq: 1200, throttleKey: 'atk:sc:2b', minIntervalMs: 26 });
      }
      playMeleeElementLayer('sc', step);
      return;
    }

    if (meleeStyle === 'spear') {
      // 点刺 -> 连刺 -> 贯冲! (long piercing lunge)
      if (step === 0) {
        this.playBufferClip('dagger_thrust', { playbackRate: 0.92, gain: 0.52, filterType: 'lowpass', filterFreq: 1750, throttleKey: 'atk:sp:0', minIntervalMs: 24 });
      } else if (step === 1) {
        this.playBufferClip('dagger_thrust', { playbackRate: 1.06, gain: 0.54, filterType: 'lowpass', filterFreq: 1900, throttleKey: 'atk:sp:1', minIntervalMs: 24 });
      } else {
        this.playBufferClip('throw_whoosh', { playbackRate: 1.14, gain: 0.52, filterType: 'lowpass', filterFreq: 1750, throttleKey: 'atk:sp:2a', minIntervalMs: 24 });
        this.playBufferClip('sword_cut', { playbackRate: 0.94, gain: 0.5, filterType: 'lowpass', filterFreq: 1800, throttleKey: 'atk:sp:2b', minIntervalMs: 24 });
      }
      playMeleeElementLayer('sp', step);
      return;
    }

    if (meleeStyle === 'fan') {
      // 轻拂 -> 旋拂 -> 花舞绽放!
      if (step === 0) {
        this.playBufferClip('throw_whoosh', { playbackRate: 1.24, gain: 0.48, filterType: 'lowpass', filterFreq: 1800, throttleKey: 'atk:fn:0', minIntervalMs: 24 });
      } else if (step === 1) {
        this.playBufferClip('throw_whoosh', { playbackRate: 1.38, gain: 0.5, filterType: 'lowpass', filterFreq: 1950, throttleKey: 'atk:fn:1', minIntervalMs: 24 });
      } else {
        this.playBufferClip('music_strum', { playbackRate: 1.14, gain: 0.46, filterType: 'lowpass', filterFreq: 2050, throttleKey: 'atk:fn:2a', minIntervalMs: 24 });
        this.playBufferClip('throw_whoosh', { playbackRate: 1.1, gain: 0.44, filterType: 'lowpass', filterFreq: 1750, throttleKey: 'atk:fn:2b', minIntervalMs: 24 });
      }
      playMeleeElementLayer('fn', step);
      return;
    }

    // Explicit air dive-slam fallback
    if (options?.isSlam) {
      this.playBufferClip('hammer_smash', {
        playbackRate: 0.84,
        gain: 0.68,
        filterType: 'lowpass',
        filterFreq: 1550,
        throttleKey: 'attack:slam',
        minIntervalMs: 32,
      });
      return;
    }

    // ---- 3. RANGED, MAGE, WHIP, YO-YO & SUMMON WEAPONS ----
    let comboRateMult = 0.96;
    let comboGainMult = 0.92;
    if (step === 1) {
      comboRateMult = 1.07;
      comboGainMult = 0.96;
    } else if (step === 2) {
      comboRateMult = 0.88;
      comboGainMult = 1.1;
    }

    let stepFilterType = profile.filterType;
    let stepFilterFreq = profile.filterFreq;
    if (stepFilterType === 'highpass') {
      stepFilterType = 'lowpass';
      stepFilterFreq = 2100;
    }

    const rate = profile.playbackRate * comboRateMult * (1 - charge * 0.08);
    const gain = profile.gain * comboGainMult * (1 + charge * 0.14);

    this.playBufferClip(profile.clip, {
      playbackRate: rate,
      gain,
      pitchJitter: Math.min(0.04, profile.pitchJitter),
      filterType: stepFilterType,
      filterFreq: stepFilterFreq,
      throttleKey: `atk:${profile.clip}:s${step}`,
      minIntervalMs: Math.min(28, profile.minIntervalMs),
    });

    if (profile.layerClip) {
      this.playBufferClip(profile.layerClip, {
        playbackRate: (profile.layerRate ?? 1.0) * comboRateMult,
        gain: (profile.layerGain ?? 0.22) * 0.72 * (1 + charge * 0.15),
        pitchJitter: 0.04,
        filterType: 'lowpass',
        filterFreq: 1850,
        throttleKey: `layer:${profile.layerClip}:s${step}`,
        minIntervalMs: Math.min(34, profile.minIntervalMs),
      });
    }

    if (charge >= 0.85) {
      this.playBufferClip(weapon.attackStyle === 'mage' ? 'magic_arcane' : 'throw_whoosh', {
        playbackRate: weapon.attackStyle === 'mage' ? 1.14 : 0.88,
        gain: 0.28,
        filterType: 'lowpass',
        filterFreq: 1750,
        throttleKey: 'charge_accent',
        minIntervalMs: 65,
      });
    }
  }

  /**
   * Plays a warm, weapon-family-distinct enemy impact sound (blades slice, hammers thud,
   * frying pans bonk, whips snap, fire sizzles, ice chimes, lightning crackles, water pops!).
   */
  public playWeaponHit(
    weapon: FurryWeaponDef | null | undefined,
    isCrit = false,
    options?: { heavy?: boolean; killed?: boolean }
  ): void {
    const profile = weapon ? resolveWeaponSfxProfile(weapon) : null;
    const key = weapon ? `${weapon.id} ${weapon.name} ${weapon.enName}`.toLowerCase() : '';
    const elem = weapon ? detectElementFlavor(weapon, key) : null;
    const meleeStyle = weapon?.attackStyle === 'melee' ? resolveMeleeSlashStyle(weapon) : null;
    const shape = weapon?.weaponShape;

    if (isCrit) {
      this.playBufferClip('hit_crit', {
        playbackRate: options?.killed ? 1.02 : 0.96,
        gain: 0.42,
        pitchJitter: 0.04,
        filterType: 'lowpass',
        filterFreq: 1900,
        throttleKey: 'hit:crit',
        minIntervalMs: 42,
      });
      // Distinct physical texture underneath the crit accent
      const bodyClip: WeaponSfxClipId =
        shape === 'pan'
          ? 'pan_clang'
          : options?.heavy || meleeStyle === 'hammer' || meleeStyle === 'axe' || meleeStyle === 'greatsword'
          ? 'hit_heavy'
          : 'hit_blade';
      this.playBufferClip(bodyClip, {
        playbackRate: bodyClip === 'hit_heavy' ? 0.84 : 0.98,
        gain: 0.3,
        pitchJitter: 0.05,
        filterType: 'lowpass',
        filterFreq: 1350,
        throttleKey: 'hit:crit_body',
        minIntervalMs: 42,
      });
      return;
    }

    // 1. Frying Pan / Metal Bat comic metallic bonk
    if (shape === 'pan' || /(pan|wok|pot|平底锅|铁锅|煎锅)/.test(key)) {
      this.playBufferClip('pan_clang', {
        playbackRate: options?.killed ? 0.88 : 0.98,
        gain: 0.42,
        pitchJitter: 0.05,
        filterType: 'lowpass',
        filterFreq: 1750,
        throttleKey: 'hit:pan',
        minIntervalMs: 42,
      });
      return;
    }

    // 2. Whip snappy leather impact
    if (weapon?.behavior === 'summonWhip' || shape === 'whip') {
      this.playBufferClip('whip_crack', {
        playbackRate: 1.18,
        gain: 0.34,
        pitchJitter: 0.05,
        filterType: 'lowpass',
        filterFreq: 1750,
        throttleKey: 'hit:whip',
        minIntervalMs: 40,
      });
      return;
    }

    // 3. Elemental flavor impact textures (fire sizzle, ice crystal crack, thunder zap, water pop, music pluck)
    if (elem === 'ice') {
      this.playBufferClip('magic_ice', {
        playbackRate: options?.killed ? 0.96 : 1.14,
        gain: 0.38,
        pitchJitter: 0.05,
        filterType: 'lowpass',
        filterFreq: 2100,
        throttleKey: 'hit:ice',
        minIntervalMs: 40,
      });
      return;
    }
    if (elem === 'water') {
      this.playBufferClip('bubble_pop', {
        playbackRate: options?.killed ? 0.92 : 1.08,
        gain: 0.4,
        pitchJitter: 0.06,
        filterType: 'lowpass',
        filterFreq: 1850,
        throttleKey: 'hit:water',
        minIntervalMs: 38,
      });
      return;
    }
    if (elem === 'thunder') {
      this.playBufferClip('magic_thunder', {
        playbackRate: 1.14,
        gain: 0.36,
        pitchJitter: 0.06,
        filterType: 'lowpass',
        filterFreq: 1700,
        throttleKey: 'hit:thunder',
        minIntervalMs: 42,
      });
      return;
    }
    if (elem === 'fire') {
      this.playBufferClip('magic_fire', {
        playbackRate: 1.12,
        gain: 0.36,
        pitchJitter: 0.05,
        filterType: 'lowpass',
        filterFreq: 1550,
        throttleKey: 'hit:fire',
        minIntervalMs: 42,
      });
      this.playBufferClip('hit_heavy', {
        playbackRate: 1.06,
        gain: 0.22,
        pitchJitter: 0.05,
        filterType: 'lowpass',
        filterFreq: 1200,
        throttleKey: 'hit:fire_body',
        minIntervalMs: 42,
      });
      return;
    }
    if (elem === 'music') {
      this.playBufferClip('music_strum', {
        playbackRate: 1.18,
        gain: 0.34,
        pitchJitter: 0.06,
        filterType: 'lowpass',
        filterFreq: 2050,
        throttleKey: 'hit:music',
        minIntervalMs: 42,
      });
      return;
    }

    // 4. Physical weapon weight differentiation (Hammer/Blunt heavy thud vs Axe chop vs Dagger quick nick vs Sword slice)
    if (options?.heavy || meleeStyle === 'hammer' || weapon?.behavior === 'meleeSlam' || weapon?.weaponShape === 'yoyo') {
      this.playBufferClip('hit_heavy', {
        playbackRate: meleeStyle === 'hammer' ? 0.8 : 0.94,
        gain: 0.44 * (options?.killed ? 1.08 : 1.0),
        pitchJitter: 0.05,
        filterType: 'lowpass',
        filterFreq: 1180,
        throttleKey: 'hit:blunt',
        minIntervalMs: 38,
      });
      return;
    }

    if (meleeStyle === 'axe' || meleeStyle === 'greatsword' || meleeStyle === 'scythe') {
      this.playBufferClip('hit_heavy', {
        playbackRate: 0.96,
        gain: 0.34,
        pitchJitter: 0.05,
        filterType: 'lowpass',
        filterFreq: 1350,
        throttleKey: 'hit:cleave_a',
        minIntervalMs: 38,
      });
      this.playBufferClip('hit_blade', {
        playbackRate: 0.84,
        gain: 0.28,
        pitchJitter: 0.05,
        filterType: 'lowpass',
        filterFreq: 1650,
        throttleKey: 'hit:cleave_b',
        minIntervalMs: 38,
      });
      return;
    }

    // 5. Default tailored hit (Daggers brighter/quicker, Bows crisp thwack, Guns punchy impact, Swords balanced slice)
    const clipId: WeaponSfxClipId = profile?.hitClip ?? 'hit_blade';
    const baseRate =
      meleeStyle === 'dagger'
        ? 1.22
        : meleeStyle === 'katana'
        ? 1.12
        : weapon?.attackStyle === 'ranged'
        ? 1.16
        : profile?.hitRate ?? 0.98;
    const rate = baseRate * (options?.killed ? 0.9 : 1.0);
    const gain = (profile?.hitGain ?? 0.42) * 0.78 * (options?.killed ? 1.08 : 1.0);

    this.playBufferClip(clipId, {
      playbackRate: rate,
      gain,
      pitchJitter: 0.05,
      filterType: 'lowpass',
      filterFreq: weapon?.attackStyle === 'ranged' ? 1550 : 1850,
      throttleKey: `hit:${clipId}`,
      minIntervalMs: 38,
    });
  }

  /** Plays a warm, weighty studio explosion / crater slam sound (for bombs, meteors, dive-slam). */
  public playExplosion(heavy = false): void {
    this.playBufferClip(heavy ? 'cannon_boom' : 'hammer_smash', {
      playbackRate: heavy ? 0.86 : 0.92,
      gain: heavy ? 0.52 : 0.46,
      pitchJitter: 0.05,
      filterType: 'lowpass',
      filterFreq: heavy ? 1300 : 1550,
      throttleKey: 'sfx:explosion',
      minIntervalMs: 60,
    });
  }

  /**
   * Dramatic low-brass / retro synth swell + harmonic chime for Boss Phase transitions.
   * Uses smooth linear/exponential ramps (zero click artifacts) and respects mute/volume guards.
   * Phase 3 is voiced slightly higher and tenser than Phase 2.
   */
  public playBossPhaseShiftSfx(phase: 2 | 3): void {
    if (typeof document !== 'undefined' && document.hidden) return;
    const volScale = this.getVolumeScale();
    if (volScale <= 0) return;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;
    if (!this.checkThrottle(`sfx:boss_phase:${phase}`, 260)) return;

    const createdSynthNodes: AudioScheduledSourceNode[] = [];
    const createdNodes: AudioNode[] = [];
    try {
      const now = ctx.currentTime;
      const isPhase3 = phase === 3;

      // 1. Warm low-brass / retro synth swell (dual detuned sawtooth + triangle sub through sweeping lowpass)
      const rootFreq = isPhase3 ? 87.31 : 73.42; // F2 (tense) vs D2 (omen)
      const fifthFreq = isPhase3 ? 130.81 : 110.0; // C3 vs A2
      const swellFilter = ctx.createBiquadFilter();
      createdNodes.push(swellFilter);
      swellFilter.type = 'lowpass';
      swellFilter.Q.setValueAtTime(isPhase3 ? 2.6 : 1.9, now);
      swellFilter.frequency.setValueAtTime(isPhase3 ? 240 : 200, now);
      swellFilter.frequency.exponentialRampToValueAtTime(isPhase3 ? 1650 : 1220, now + 0.24);
      swellFilter.frequency.exponentialRampToValueAtTime(isPhase3 ? 460 : 380, now + 0.7);

      const swellGain = ctx.createGain();
      createdNodes.push(swellGain);
      const swellPeak = Math.min(0.85, isPhase3 ? 0.46 : 0.42);
      swellGain.gain.setValueAtTime(0.0001, now);
      swellGain.gain.linearRampToValueAtTime(swellPeak, now + 0.095);
      swellGain.gain.linearRampToValueAtTime(swellPeak * 0.84, now + 0.3);
      swellGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);

      swellFilter.connect(swellGain);
      swellGain.connect(this.masterGain);

      const brassVoices: Array<{ type: OscillatorType; freq: number; detune: number }> = [
        { type: 'sawtooth', freq: rootFreq, detune: isPhase3 ? -9 : -6 },
        { type: 'sawtooth', freq: rootFreq, detune: isPhase3 ? 9 : 6 },
        { type: 'triangle', freq: fifthFreq, detune: isPhase3 ? 5 : 0 },
      ];

      brassVoices.forEach((v, idx) => {
        const osc = ctx.createOscillator();
        createdSynthNodes.push(osc);
        createdNodes.push(osc);
        osc.type = v.type;
        osc.frequency.setValueAtTime(v.freq, now);
        osc.detune.setValueAtTime(v.detune, now);
        osc.connect(swellFilter);
        this.activeSynthNodes.add(osc);
        osc.onended = () => {
          this.activeSynthNodes.delete(osc);
          try {
            osc.disconnect();
            if (idx === 0) {
              swellFilter.disconnect();
              swellGain.disconnect();
            }
          } catch {
            // Already disconnected
          }
        };
        osc.start(now);
        osc.stop(now + 0.74);
      });

      // 2. Crisp harmonic chime blooming over the swell peak
      const chimeNotes = isPhase3
        ? [
            { offset: 0.13, freq: 698.46, endFreq: 698.46, dur: 0.34, gain: 0.34 }, // F5
            { offset: 0.24, freq: 987.77, endFreq: 1046.5, dur: 0.42, gain: 0.38 }, // B5 -> C6 tense leading lift
          ]
        : [
            { offset: 0.14, freq: 587.33, endFreq: 587.33, dur: 0.34, gain: 0.32 }, // D5
            { offset: 0.26, freq: 880.0, endFreq: 880.0, dur: 0.4, gain: 0.35 }, // A5
          ];

      for (const note of chimeNotes) {
        const t = now + note.offset;
        const bodyOsc = ctx.createOscillator();
        const shimmerOsc = ctx.createOscillator();
        const bodyGain = ctx.createGain();
        const shimmerGain = ctx.createGain();
        createdSynthNodes.push(bodyOsc, shimmerOsc);
        createdNodes.push(bodyOsc, shimmerOsc, bodyGain, shimmerGain);

        bodyOsc.type = 'triangle';
        bodyOsc.frequency.setValueAtTime(note.freq, t);
        if (note.endFreq !== note.freq) {
          bodyOsc.frequency.exponentialRampToValueAtTime(note.endFreq, t + 0.055);
        }

        shimmerOsc.type = 'sine';
        shimmerOsc.frequency.setValueAtTime(note.freq * 2, t);
        if (note.endFreq !== note.freq) {
          shimmerOsc.frequency.exponentialRampToValueAtTime(note.endFreq * 2, t + 0.055);
        }

        const peak = Math.min(0.85, note.gain);
        bodyGain.gain.setValueAtTime(0.0001, t);
        bodyGain.gain.linearRampToValueAtTime(peak, t + 0.012);
        bodyGain.gain.exponentialRampToValueAtTime(0.0001, t + note.dur);

        shimmerGain.gain.setValueAtTime(0.0001, t);
        shimmerGain.gain.linearRampToValueAtTime(peak * 0.28, t + 0.01);
        shimmerGain.gain.exponentialRampToValueAtTime(0.0001, t + note.dur * 0.72);

        bodyOsc.connect(bodyGain);
        bodyGain.connect(this.masterGain);
        shimmerOsc.connect(shimmerGain);
        shimmerGain.connect(this.masterGain);

        this.activeSynthNodes.add(bodyOsc);
        this.activeSynthNodes.add(shimmerOsc);
        bodyOsc.onended = () => {
          this.activeSynthNodes.delete(bodyOsc);
          try {
            bodyOsc.disconnect();
            bodyGain.disconnect();
          } catch {
            // Already disconnected
          }
        };
        shimmerOsc.onended = () => {
          this.activeSynthNodes.delete(shimmerOsc);
          try {
            shimmerOsc.disconnect();
            shimmerGain.disconnect();
          } catch {
            // Already disconnected
          }
        };

        bodyOsc.start(t);
        bodyOsc.stop(t + note.dur + 0.02);
        shimmerOsc.start(t);
        shimmerOsc.stop(t + note.dur * 0.72 + 0.02);
      }
    } catch {
      for (const synth of createdSynthNodes) {
        this.activeSynthNodes.delete(synth);
        try {
          synth.stop();
        } catch {
          // Not started or already stopped
        }
      }
      for (const node of createdNodes) {
        try {
          node.disconnect();
        } catch {
          // Ignore partial disconnect errors
        }
      }
    }
  }

  /**
   * Short, high-clarity 80ms crisp warning glint ping (1046Hz -> 1396Hz) for Boss telegraphs.
   * Calibrated at subtle gain with clickless attack/release so it cuts cleanly without ear fatigue.
   */
  public playBossTelegraphWarnSfx(): void {
    if (typeof document !== 'undefined' && document.hidden) return;
    const volScale = this.getVolumeScale();
    if (volScale <= 0) return;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;
    if (!this.checkThrottle('sfx:boss_telegraph_warn', 65)) return;

    const createdSynthNodes: AudioScheduledSourceNode[] = [];
    const createdNodes: AudioNode[] = [];
    try {
      const now = ctx.currentTime;
      const durationSec = 0.08;

      const sineOsc = ctx.createOscillator();
      createdSynthNodes.push(sineOsc);
      createdNodes.push(sineOsc);
      sineOsc.type = 'sine';
      sineOsc.frequency.setValueAtTime(1046, now);
      sineOsc.frequency.exponentialRampToValueAtTime(1396, now + 0.032);

      const triOsc = ctx.createOscillator();
      createdSynthNodes.push(triOsc);
      createdNodes.push(triOsc);
      triOsc.type = 'triangle';
      triOsc.frequency.setValueAtTime(1046, now);
      triOsc.frequency.exponentialRampToValueAtTime(1396, now + 0.032);

      const sineGain = ctx.createGain();
      createdNodes.push(sineGain);
      const primaryPeak = Math.min(0.6, 0.3);
      sineGain.gain.setValueAtTime(0.0001, now);
      sineGain.gain.linearRampToValueAtTime(primaryPeak, now + 0.008);
      sineGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      const triGain = ctx.createGain();
      createdNodes.push(triGain);
      triGain.gain.setValueAtTime(0.0001, now);
      triGain.gain.linearRampToValueAtTime(primaryPeak * 0.26, now + 0.007);
      triGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec * 0.85);

      sineOsc.connect(sineGain);
      sineGain.connect(this.masterGain);
      triOsc.connect(triGain);
      triGain.connect(this.masterGain);

      this.activeSynthNodes.add(sineOsc);
      this.activeSynthNodes.add(triOsc);
      sineOsc.onended = () => {
        this.activeSynthNodes.delete(sineOsc);
        try {
          sineOsc.disconnect();
          sineGain.disconnect();
        } catch {
          // Already disconnected
        }
      };
      triOsc.onended = () => {
        this.activeSynthNodes.delete(triOsc);
        try {
          triOsc.disconnect();
          triGain.disconnect();
        } catch {
          // Already disconnected
        }
      };

      sineOsc.start(now);
      sineOsc.stop(now + durationSec + 0.01);
      triOsc.start(now);
      triOsc.stop(now + durationSec * 0.85 + 0.01);
    } catch {
      for (const synth of createdSynthNodes) {
        this.activeSynthNodes.delete(synth);
        try {
          synth.stop();
        } catch {
          // Not started or already stopped
        }
      }
      for (const node of createdNodes) {
        try {
          node.disconnect();
        } catch {
          // Ignore partial disconnect errors
        }
      }
    }
  }

  /**
   * Distinct elemental 2-note arpeggio chime for Fire, Frost, Storm, and Arcane relic synergy procs.
   * Uses smooth linear/exponential envelopes and respects mute/volume guards.
   */
  public playRelicSynergyProcSfx(element: RelicSynergyElement): void {
    if (typeof document !== 'undefined' && document.hidden) return;
    const volScale = this.getVolumeScale();
    if (volScale <= 0) return;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;
    if (!this.checkThrottle(`sfx:synergy:${element}`, 95)) return;

    const specs: Record<
      RelicSynergyElement,
      {
        notes: [number, number];
        spacing: number;
        dur: number;
        primaryType: OscillatorType;
        accentType: OscillatorType;
        accentRatio: number;
        accentDetune: number;
        filterFreq: number;
        gain: number;
        onsetBend: number;
      }
    > = {
      // Fire: warm triumphant fifth ember rise (D5 -> A5)
      fire: {
        notes: [587.33, 880.0],
        spacing: 0.062,
        dur: 0.19,
        primaryType: 'triangle',
        accentType: 'sawtooth',
        accentRatio: 1.0,
        accentDetune: 5,
        filterFreq: 1650,
        gain: 0.34,
        onsetBend: 0.985,
      },
      // Frost: high crystalline glassy shimmer (A5 -> E6)
      frost: {
        notes: [880.0, 1318.51],
        spacing: 0.056,
        dur: 0.22,
        primaryType: 'sine',
        accentType: 'triangle',
        accentRatio: 2.0,
        accentDetune: 0,
        filterFreq: 2400,
        gain: 0.3,
        onsetBend: 1.0,
      },
      // Storm: crisp electric minor-seventh snap (E5 -> D6)
      storm: {
        notes: [659.25, 1174.66],
        spacing: 0.046,
        dur: 0.16,
        primaryType: 'triangle',
        accentType: 'square',
        accentRatio: 1.0,
        accentDetune: -7,
        filterFreq: 1850,
        gain: 0.32,
        onsetBend: 0.95,
      },
      // Arcane: ethereal resonant shimmer (F#5 -> C#6)
      arcane: {
        notes: [739.99, 1108.73],
        spacing: 0.068,
        dur: 0.25,
        primaryType: 'sine',
        accentType: 'sine',
        accentRatio: 1.5,
        accentDetune: 6,
        filterFreq: 2100,
        gain: 0.32,
        onsetBend: 1.015,
      },
    };

    const cfg = specs[element];
    if (!cfg) return;

    const createdSynthNodes: AudioScheduledSourceNode[] = [];
    const createdNodes: AudioNode[] = [];
    try {
      const now = ctx.currentTime;
      cfg.notes.forEach((freq, idx) => {
        const t = now + idx * cfg.spacing;
        const peak = Math.min(0.75, cfg.gain * (idx === 1 ? 1.08 : 0.92));

        const filter = ctx.createBiquadFilter();
        createdNodes.push(filter);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(cfg.filterFreq, t);
        filter.Q.setValueAtTime(0.9, t);

        const primaryOsc = ctx.createOscillator();
        createdSynthNodes.push(primaryOsc);
        createdNodes.push(primaryOsc);
        primaryOsc.type = cfg.primaryType;
        if (cfg.onsetBend !== 1.0) {
          primaryOsc.frequency.setValueAtTime(freq * cfg.onsetBend, t);
          primaryOsc.frequency.exponentialRampToValueAtTime(freq, t + 0.022);
        } else {
          primaryOsc.frequency.setValueAtTime(freq, t);
        }

        const accentOsc = ctx.createOscillator();
        createdSynthNodes.push(accentOsc);
        createdNodes.push(accentOsc);
        accentOsc.type = cfg.accentType;
        accentOsc.frequency.setValueAtTime(freq * cfg.accentRatio, t);
        if (cfg.accentDetune !== 0) {
          accentOsc.detune.setValueAtTime(cfg.accentDetune, t);
        }

        const primaryGain = ctx.createGain();
        createdNodes.push(primaryGain);
        primaryGain.gain.setValueAtTime(0.0001, t);
        primaryGain.gain.linearRampToValueAtTime(peak, t + 0.01);
        primaryGain.gain.exponentialRampToValueAtTime(0.0001, t + cfg.dur);

        const accentGain = ctx.createGain();
        createdNodes.push(accentGain);
        accentGain.gain.setValueAtTime(0.0001, t);
        accentGain.gain.linearRampToValueAtTime(peak * 0.28, t + 0.009);
        accentGain.gain.exponentialRampToValueAtTime(0.0001, t + cfg.dur * 0.78);

        primaryOsc.connect(primaryGain);
        primaryGain.connect(filter);
        accentOsc.connect(accentGain);
        accentGain.connect(filter);
        filter.connect(this.masterGain!);

        this.activeSynthNodes.add(primaryOsc);
        this.activeSynthNodes.add(accentOsc);
        primaryOsc.onended = () => {
          this.activeSynthNodes.delete(primaryOsc);
          try {
            primaryOsc.disconnect();
            primaryGain.disconnect();
            filter.disconnect();
          } catch {
            // Already disconnected
          }
        };
        accentOsc.onended = () => {
          this.activeSynthNodes.delete(accentOsc);
          try {
            accentOsc.disconnect();
            accentGain.disconnect();
          } catch {
            // Already disconnected
          }
        };

        primaryOsc.start(t);
        primaryOsc.stop(t + cfg.dur + 0.015);
        accentOsc.start(t);
        accentOsc.stop(t + cfg.dur * 0.78 + 0.015);
      });
    } catch {
      for (const synth of createdSynthNodes) {
        this.activeSynthNodes.delete(synth);
        try {
          synth.stop();
        } catch {
          // Not started or already stopped
        }
      }
      for (const node of createdNodes) {
        try {
          node.disconnect();
        } catch {
          // Ignore partial disconnect errors
        }
      }
    }
  }
}

export type RelicSynergyElement = 'fire' | 'frost' | 'storm' | 'arcane';

export const weaponSfx = new WeaponSfxEngine();

export function playBossPhaseShiftSfx(phase: 2 | 3): void {
  weaponSfx.playBossPhaseShiftSfx(phase);
}

export function playBossTelegraphWarnSfx(): void {
  weaponSfx.playBossTelegraphWarnSfx();
}

export function playRelicSynergyProcSfx(element: RelicSynergyElement): void {
  weaponSfx.playRelicSynergyProcSfx(element);
}
