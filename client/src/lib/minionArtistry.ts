import { rect, bevelRect } from './pixelRenderer';
import type { FurryWeaponDef, MinionEntity } from './furryWeapons';

// =============================================================================
// HIGH-RESOLUTION NON-RESKIN MINION ARTISTRY & FLIGHT CHOREOGRAPHY
// 26 unmistakable pixel-art species models (24-38px silhouette, crisp #0f172a
// outlines, 3-tone shading, distinct wing-flapping & body animations, zero
// shadowBlur, 60 FPS safe).
// =============================================================================

export type MinionSpeciesSkin =
  | 'finch'
  | 'owl'
  | 'phoenix'
  | 'hummingbird'
  | 'bat'
  | 'butterfly'
  | 'bee'
  | 'penguin'
  | 'rubberDuck'
  | 'corgiPup'
  | 'catSpirit'
  | 'foxSpirit'
  | 'slime'
  | 'chalkPiece'
  | 'eraserBuddy'
  | 'paperCrane'
  | 'paperJet'
  | 'compassBlade'
  | 'examSheet'
  | 'chemFlask'
  | 'musicNote'
  | 'atomDrone'
  | 'bobaCup'
  | 'miniUFO'
  | 'clockGear'
  | 'fruitSprite'
  | 'bunnySprite'
  | 'bearPlush'
  | 'basketballSprite'
  | 'bowlingSprite'
  | 'yoyoSprite'
  | 'pinwheelSprite'
  | 'gachaCapsule'
  | 'pencilMinion'
  | 'flyingBroom'
  | 'eggPan'
  | 'umbrellaSprite'
  | 'scissorMinion'
  | 'shellChakram'
  | 'radioCloud'
  | 'paperLantern'
  | 'moleculeChain'
  | 'globeMinion'
  | 'default';

export type MinionFlightPattern =
  | 'chirpDart'
  | 'majesticGlide'
  | 'hoverBuzz'
  | 'flutterDrift'
  | 'swoopDive'
  | 'squishHop'
  | 'orbitSpin'
  | 'barrelRoll'
  | 'pounceArc';

export interface MinionFlightParams {
  pattern: MinionFlightPattern;
  bobAmp: number;
  bobFreq: number;
  swayAmp: number;
  swayFreq: number;
  bankTilt: number;
  wingFreq: number;
  trailParticle: string;
}

const FLIGHT_PARAMS_BY_SKIN: Record<MinionSpeciesSkin, MinionFlightParams> = Object.assign(
  Object.create(null),
  {
  owl: {
    pattern: 'majesticGlide',
    bobAmp: 6.5,
    bobFreq: 1.45,
    swayAmp: 12.5,
    swayFreq: 0.9,
    bankTilt: 0.24,
    wingFreq: 3.1,
    trailParticle: 'feather',
  },
  finch: {
    pattern: 'chirpDart',
    bobAmp: 4.6,
    bobFreq: 6.4,
    swayAmp: 5.2,
    swayFreq: 4.6,
    bankTilt: 0.3,
    wingFreq: 14.5,
    trailParticle: 'feather',
  },
  phoenix: {
    pattern: 'majesticGlide',
    bobAmp: 7.5,
    bobFreq: 2.05,
    swayAmp: 14.0,
    swayFreq: 1.3,
    bankTilt: 0.34,
    wingFreq: 4.8,
    trailParticle: 'ember',
  },
  hummingbird: {
    pattern: 'hoverBuzz',
    bobAmp: 1.8,
    bobFreq: 12.5,
    swayAmp: 2.6,
    swayFreq: 9.8,
    bankTilt: 0.14,
    wingFreq: 38.0,
    trailParticle: 'sparkle',
  },
  bat: {
    pattern: 'swoopDive',
    bobAmp: 7.2,
    bobFreq: 4.8,
    swayAmp: 11.5,
    swayFreq: 3.5,
    bankTilt: 0.42,
    wingFreq: 11.0,
    trailParticle: 'shadow',
  },
  butterfly: {
    pattern: 'flutterDrift',
    bobAmp: 8.6,
    bobFreq: 2.35,
    swayAmp: 15.5,
    swayFreq: 1.55,
    bankTilt: 0.28,
    wingFreq: 5.2,
    trailParticle: 'pollen',
  },
  bee: {
    pattern: 'hoverBuzz',
    bobAmp: 3.0,
    bobFreq: 9.6,
    swayAmp: 5.6,
    swayFreq: 6.8,
    bankTilt: 0.2,
    wingFreq: 28.0,
    trailParticle: 'pollen',
  },
  penguin: {
    pattern: 'pounceArc',
    bobAmp: 4.2,
    bobFreq: 4.3,
    swayAmp: 7.2,
    swayFreq: 2.8,
    bankTilt: 0.26,
    wingFreq: 11.5,
    trailParticle: 'snow',
  },
  rubberDuck: {
    pattern: 'squishHop',
    bobAmp: 5.4,
    bobFreq: 3.6,
    swayAmp: 6.0,
    swayFreq: 2.2,
    bankTilt: 0.18,
    wingFreq: 8.5,
    trailParticle: 'bubble',
  },
  corgiPup: {
    pattern: 'pounceArc',
    bobAmp: 6.5,
    bobFreq: 5.4,
    swayAmp: 8.2,
    swayFreq: 3.2,
    bankTilt: 0.25,
    wingFreq: 12.0,
    trailParticle: 'paw',
  },
  catSpirit: {
    pattern: 'pounceArc',
    bobAmp: 5.8,
    bobFreq: 4.4,
    swayAmp: 9.6,
    swayFreq: 2.6,
    bankTilt: 0.3,
    wingFreq: 8.0,
    trailParticle: 'star',
  },
  foxSpirit: {
    pattern: 'flutterDrift',
    bobAmp: 6.2,
    bobFreq: 2.6,
    swayAmp: 11.2,
    swayFreq: 1.8,
    bankTilt: 0.22,
    wingFreq: 4.5,
    trailParticle: 'wisp',
  },
  slime: {
    pattern: 'squishHop',
    bobAmp: 7.6,
    bobFreq: 4.8,
    swayAmp: 4.5,
    swayFreq: 2.4,
    bankTilt: 0.15,
    wingFreq: 5.5,
    trailParticle: 'bubble',
  },
  chalkPiece: {
    pattern: 'chirpDart',
    bobAmp: 2.4,
    bobFreq: 5.2,
    swayAmp: 4.0,
    swayFreq: 3.6,
    bankTilt: 0.5,
    wingFreq: 12.0,
    trailParticle: 'chalkDust',
  },
  eraserBuddy: {
    pattern: 'squishHop',
    bobAmp: 6.8,
    bobFreq: 5.2,
    swayAmp: 5.0,
    swayFreq: 2.6,
    bankTilt: 0.22,
    wingFreq: 6.0,
    trailParticle: 'eraserCrumb',
  },
  paperCrane: {
    pattern: 'majesticGlide',
    bobAmp: 6.0,
    bobFreq: 2.2,
    swayAmp: 11.5,
    swayFreq: 1.4,
    bankTilt: 0.32,
    wingFreq: 4.4,
    trailParticle: 'paperGlint',
  },
  paperJet: {
    pattern: 'barrelRoll',
    bobAmp: 3.2,
    bobFreq: 3.8,
    swayAmp: 9.0,
    swayFreq: 2.5,
    bankTilt: 0.56,
    wingFreq: 7.0,
    trailParticle: 'contrail',
  },
  compassBlade: {
    pattern: 'orbitSpin',
    bobAmp: 2.5,
    bobFreq: 3.2,
    swayAmp: 6.5,
    swayFreq: 3.2,
    bankTilt: 0.45,
    wingFreq: 9.0,
    trailParticle: 'spark',
  },
  examSheet: {
    pattern: 'flutterDrift',
    bobAmp: 7.2,
    bobFreq: 2.8,
    swayAmp: 13.0,
    swayFreq: 1.9,
    bankTilt: 0.3,
    wingFreq: 5.0,
    trailParticle: 'star',
  },
  chemFlask: {
    pattern: 'squishHop',
    bobAmp: 4.8,
    bobFreq: 3.8,
    swayAmp: 5.0,
    swayFreq: 2.2,
    bankTilt: 0.24,
    wingFreq: 6.5,
    trailParticle: 'bubble',
  },
  musicNote: {
    pattern: 'chirpDart',
    bobAmp: 6.0,
    bobFreq: 6.4,
    swayAmp: 7.0,
    swayFreq: 3.2,
    bankTilt: 0.22,
    wingFreq: 8.5,
    trailParticle: 'note',
  },
  atomDrone: {
    pattern: 'orbitSpin',
    bobAmp: 2.8,
    bobFreq: 4.0,
    swayAmp: 6.0,
    swayFreq: 4.0,
    bankTilt: 0.12,
    wingFreq: 11.0,
    trailParticle: 'electron',
  },
  bobaCup: {
    pattern: 'squishHop',
    bobAmp: 5.2,
    bobFreq: 4.2,
    swayAmp: 4.5,
    swayFreq: 2.4,
    bankTilt: 0.2,
    wingFreq: 6.2,
    trailParticle: 'pearl',
  },
  miniUFO: {
    pattern: 'orbitSpin',
    bobAmp: 3.2,
    bobFreq: 3.0,
    swayAmp: 10.0,
    swayFreq: 2.0,
    bankTilt: 0.18,
    wingFreq: 8.0,
    trailParticle: 'beam',
  },
  clockGear: {
    pattern: 'orbitSpin',
    bobAmp: 2.6,
    bobFreq: 4.5,
    swayAmp: 5.5,
    swayFreq: 2.8,
    bankTilt: 0.16,
    wingFreq: 7.5,
    trailParticle: 'spark',
  },
  fruitSprite: {
    pattern: 'squishHop',
    bobAmp: 6.4,
    bobFreq: 4.9,
    swayAmp: 6.0,
    swayFreq: 2.8,
    bankTilt: 0.2,
    wingFreq: 6.8,
    trailParticle: 'juice',
  },
  bunnySprite: {
    pattern: 'squishHop',
    bobAmp: 7.4,
    bobFreq: 5.6,
    swayAmp: 7.0,
    swayFreq: 3.1,
    bankTilt: 0.22,
    wingFreq: 9.0,
    trailParticle: 'snow',
  },
  bearPlush: {
    pattern: 'pounceArc',
    bobAmp: 5.2,
    bobFreq: 4.2,
    swayAmp: 6.5,
    swayFreq: 2.6,
    bankTilt: 0.18,
    wingFreq: 6.5,
    trailParticle: 'paw',
  },
  basketballSprite: {
    pattern: 'squishHop',
    bobAmp: 8.5,
    bobFreq: 6.2,
    swayAmp: 6.8,
    swayFreq: 3.2,
    bankTilt: 0.25,
    wingFreq: 10.0,
    trailParticle: 'spark',
  },
  bowlingSprite: {
    pattern: 'pounceArc',
    bobAmp: 4.0,
    bobFreq: 3.5,
    swayAmp: 8.0,
    swayFreq: 2.4,
    bankTilt: 0.2,
    wingFreq: 7.0,
    trailParticle: 'spark',
  },
  yoyoSprite: {
    pattern: 'orbitSpin',
    bobAmp: 5.0,
    bobFreq: 5.2,
    swayAmp: 12.0,
    swayFreq: 4.5,
    bankTilt: 0.28,
    wingFreq: 14.0,
    trailParticle: 'sparkle',
  },
  pinwheelSprite: {
    pattern: 'flutterDrift',
    bobAmp: 6.5,
    bobFreq: 3.4,
    swayAmp: 11.5,
    swayFreq: 2.2,
    bankTilt: 0.22,
    wingFreq: 18.0,
    trailParticle: 'confetti',
  },
  gachaCapsule: {
    pattern: 'squishHop',
    bobAmp: 6.6,
    bobFreq: 4.8,
    swayAmp: 6.0,
    swayFreq: 2.6,
    bankTilt: 0.24,
    wingFreq: 7.5,
    trailParticle: 'star',
  },
  pencilMinion: {
    pattern: 'barrelRoll',
    bobAmp: 3.6,
    bobFreq: 4.4,
    swayAmp: 9.5,
    swayFreq: 3.0,
    bankTilt: 0.36,
    wingFreq: 10.0,
    trailParticle: 'spark',
  },
  flyingBroom: {
    pattern: 'majesticGlide',
    bobAmp: 5.8,
    bobFreq: 2.3,
    swayAmp: 13.0,
    swayFreq: 1.5,
    bankTilt: 0.3,
    wingFreq: 6.0,
    trailParticle: 'star',
  },
  eggPan: {
    pattern: 'pounceArc',
    bobAmp: 4.5,
    bobFreq: 3.8,
    swayAmp: 7.5,
    swayFreq: 2.5,
    bankTilt: 0.22,
    wingFreq: 7.0,
    trailParticle: 'ember',
  },
  umbrellaSprite: {
    pattern: 'flutterDrift',
    bobAmp: 7.5,
    bobFreq: 2.1,
    swayAmp: 12.0,
    swayFreq: 1.4,
    bankTilt: 0.2,
    wingFreq: 4.5,
    trailParticle: 'bubble',
  },
  scissorMinion: {
    pattern: 'swoopDive',
    bobAmp: 4.2,
    bobFreq: 5.5,
    swayAmp: 9.0,
    swayFreq: 3.8,
    bankTilt: 0.35,
    wingFreq: 15.0,
    trailParticle: 'spark',
  },
  shellChakram: {
    pattern: 'orbitSpin',
    bobAmp: 4.0,
    bobFreq: 4.8,
    swayAmp: 13.0,
    swayFreq: 4.2,
    bankTilt: 0.25,
    wingFreq: 16.0,
    trailParticle: 'bubble',
  },
  radioCloud: {
    pattern: 'majesticGlide',
    bobAmp: 5.0,
    bobFreq: 2.4,
    swayAmp: 10.0,
    swayFreq: 1.6,
    bankTilt: 0.14,
    wingFreq: 8.0,
    trailParticle: 'spark',
  },
  paperLantern: {
    pattern: 'flutterDrift',
    bobAmp: 6.0,
    bobFreq: 2.2,
    swayAmp: 8.5,
    swayFreq: 1.5,
    bankTilt: 0.15,
    wingFreq: 4.0,
    trailParticle: 'ember',
  },
  moleculeChain: {
    pattern: 'orbitSpin',
    bobAmp: 5.2,
    bobFreq: 3.8,
    swayAmp: 11.5,
    swayFreq: 3.2,
    bankTilt: 0.2,
    wingFreq: 9.0,
    trailParticle: 'bubble',
  },
  globeMinion: {
    pattern: 'orbitSpin',
    bobAmp: 5.5,
    bobFreq: 2.6,
    swayAmp: 12.0,
    swayFreq: 2.0,
    bankTilt: 0.18,
    wingFreq: 6.0,
    trailParticle: 'star',
  },
  default: {
    pattern: 'swoopDive',
    bobAmp: 4.5,
    bobFreq: 3.6,
    swayAmp: 7.0,
    swayFreq: 2.4,
    bankTilt: 0.28,
    wingFreq: 8.0,
    trailParticle: 'sparkle',
  },
  }
);

export function getMinionFlightParams(skin: MinionSpeciesSkin): MinionFlightParams {
  return Object.prototype.hasOwnProperty.call(FLIGHT_PARAMS_BY_SKIN, skin)
    ? FLIGHT_PARAMS_BY_SKIN[skin]
    : FLIGHT_PARAMS_BY_SKIN.default;
}

// =============================================================================
// SPECIES RESOLUTION (Strict precedence to prevent keyword collisions!)
// =============================================================================

export function resolveMinionSpeciesSkin(
  weapon: FurryWeaponDef,
  explicit?: MinionSpeciesSkin
): MinionSpeciesSkin {
  if (explicit) return explicit;

  const splitId = weapon.id.replace(/([a-z0-9])([A-Z])/g, '$1 $2');
  const nameText = `${splitId} ${weapon.name} ${weapon.enName}`.toLowerCase();
  const text = `${nameText} ${weapon.desc}`.toLowerCase();

  // 1. STRICT FIRST-PRIORITY OBJECT & CAMPUS SKINS (EVEN IF minionKind is terraprisma/stardustDragon!)
  //    So e.g. 班主任必中粉笔头圣杖 ALWAYS draws as colorful classroom chalk sticks (NEVER a lightsaber!),
  //    错题本复仇棱镜杖 draws as exam/wrong-note sheets, 地球仪龙杖 draws as a spinning Earth globe, etc.!
  if (/粉笔|chalk/i.test(nameText)) return 'chalkPiece';
  if (/橡皮|板擦|eraser/i.test(nameText)) return 'eraserBuddy';
  if (/纸鹤|千纸鹤|crane/i.test(nameText)) return 'paperCrane';
  if (/纸飞机|战机|paper[\s_-]*plane|\bjet\b/i.test(nameText)) return 'paperJet';
  if (/分子|molecule/i.test(nameText)) return 'moleculeChain';
  if (/地球仪|globe/i.test(nameText)) return 'globeMinion';
  if (/化学|烧瓶|烧杯|试管|试剂|flask|beaker|chem|potion/i.test(nameText)) return 'chemFlask';
  if (/圆规|三角尺|直尺|尺|compass|ruler|set-square/i.test(nameText)) return 'compassBlade';
  if (/红蓝铅笔|铅笔|pencil/i.test(nameText)) return 'pencilMinion';
  if (/剪刀|scissor/i.test(nameText)) return 'scissorMinion';
  if (/扫把|broom/i.test(nameText)) return 'flyingBroom';
  if (/煎蛋锅|平底锅|egg\s*pan|\bpan\b/i.test(nameText)) return 'eggPan';
  if (/雨伞|伞|umbrella/i.test(nameText)) return 'umbrellaSprite';
  if (/篮球|basketball/i.test(nameText)) return 'basketballSprite';
  if (/保龄球|bowling/i.test(nameText)) return 'bowlingSprite';
  if (/溜溜球|悠悠球|yoyo/i.test(nameText)) return 'yoyoSprite';
  if (/风车|竹蜻蜓|pinwheel|copter/i.test(nameText)) return 'pinwheelSprite';
  if (/扭蛋|盲盒|gacha/i.test(nameText)) return 'gachaCapsule';
  if (
    weapon.minionKind !== 'stardustDragon' &&
    /广播|雷云|radio|thunder\s*cloud/i.test(nameText)
  ) {
    return 'radioCloud';
  }
  if (/贝壳|飞轮|chakram|shell/i.test(nameText)) return 'shellChakram';
  if (/错题本|试卷|考卷|作业|课本|书本|字典|exam|homework|book|grimoire|wrong\s*note/i.test(nameText)) {
    return 'examSheet';
  }
  if (/奶茶|波霸|咖啡|boba|\btea\b|coffee/i.test(nameText)) return 'bobaCup';
  if (/飞碟|外星|星舰|\bufo\b|alien|saucer|starship/i.test(nameText)) return 'miniUFO';
  if (/闹钟|钟|齿轮|发条|蒸汽|clock|\bgear\b|steam/i.test(nameText)) {
    if (/鸭|\bduck/i.test(nameText)) return 'rubberDuck';
    return 'clockGear';
  }
  if (/火灯|仙灯|灵灯|图腾|lantern|totem/i.test(nameText)) {
    if (/狐火|fox\s*fire/i.test(nameText)) return 'foxSpirit';
    return 'paperLantern';
  }
  if (/音符|音乐|喇叭|music|\bnote\b|trumpet/i.test(nameText)) return 'musicNote';
  if (/原子|物理|量子|无人机|机甲|积木|电子宠物|炮台|\batom\b|quantum|drone|robot|mech|cyber\s*pet|turret/i.test(nameText)) {
    if (/龙猫|totoro/i.test(nameText)) return 'bearPlush';
    return 'atomDrone';
  }

  // 2. Keep true multi-segment Dragons & true Prism/Hover Swords on their iconic dedicated renderers
  if (weapon.minionKind === 'stardustDragon') {
    if (/凤|凰|phoenix/i.test(nameText)) return 'phoenix';
    return 'default';
  }
  if (weapon.minionKind === 'terraprisma') {
    return 'default';
  }

  // 3. Specific animal & creature species
  if (/猫头鹰|夜枭|鸮|\bowl\b/i.test(text)) return 'owl';
  if (/蜂鸟|humming/i.test(text)) return 'hummingbird';
  if (/凤|凰|火鸟|朱雀|phoenix|fire\s*bird|焰鸟/i.test(text)) return 'phoenix';
  if (/鸭|\bduck/i.test(nameText)) return 'rubberDuck';
  if (/企鹅|海鸥|penguin/i.test(nameText)) return 'penguin';
  if (/兔|bunny|rabbit/i.test(nameText)) return 'bunnySprite';
  if (/熊|龙猫|\bbear\b|teddy|totoro/i.test(nameText)) return 'bearPlush';
  if (/蝶|蛾|butterfly|\bmoth\b/i.test(nameText)) return 'butterfly';
  if (/蜜蜂|蜂|蜜|\bbee\b|wasp|hornet/i.test(nameText)) return 'bee';
  if (/蝙蝠|血蝠|果蝠|吸血|\bbat\b/i.test(nameText)) return 'bat';
  if (/雀|麻雀|蓝鹊|鹊|暗鸦|鸦|finch|\bjay\b|raven|鸟|燕|鸽|鹦鹉/i.test(nameText)) return 'finch';
  if (/狐|九尾|kitsune|\bfox/i.test(nameText)) return 'foxSpirit';
  if (/柯基|柴犬|幼犬|狗|犬|狼|\bdog\b|\bpup\b|\bpuppy\b|corgi|shiba|\bwolf\b/i.test(nameText)) return 'corgiPup';
  if (/猫|喵|豹|\bcat\b|kitten|meow|leopard/i.test(nameText)) return 'catSpirit';
  if (/史莱姆|果冻|布丁|slime|jelly|pudding/i.test(nameText)) return 'slime';
  if (/果|瓜|苹果|草莓|桃|蕉|柠檬|榴莲|菠萝|fruit|melon|apple|berry|banana|lemon|peach|durian|pineapple/i.test(nameText)) {
    return 'fruitSprite';
  }

  // 4. Fallback by base minionKind
  switch (weapon.minionKind) {
    case 'finch':
      return 'finch';
    case 'slime':
      return 'slime';
    case 'bat':
      return 'bat';
    case 'foxfire':
      return 'foxSpirit';
    default:
      return 'default';
  }
}

// =============================================================================
// INTERNAL PIXEL-ART & SHADING PRIMITIVES (ZERO shadowBlur, 60 FPS SAFE)
// =============================================================================

const OUTLINE = '#0f172a';

function parseHex(hex: string): [number, number, number] {
  if (!hex || hex[0] !== '#') return [180, 180, 190];
  const raw = hex.slice(1);
  const full = raw.length === 3 ? raw[0] + raw[0] + raw[1] + raw[1] + raw[2] + raw[2] : raw;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [180, 180, 190];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function shade(hex: string, factor: number): string {
  const [r, g, b] = parseHex(hex);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const nr = factor >= 0 ? clamp(r + (255 - r) * factor) : clamp(r * (1 + factor));
  const ng = factor >= 0 ? clamp(g + (255 - g) * factor) : clamp(g * (1 + factor));
  const nb = factor >= 0 ? clamp(b + (255 - b) * factor) : clamp(b * (1 + factor));
  return `#${nr.toString(16).padStart(2, '0')}${ng.toString(16).padStart(2, '0')}${nb.toString(16).padStart(2, '0')}`;
}

function outlinedPoly(
  ctx: CanvasRenderingContext2D,
  pts: ReadonlyArray<readonly [number, number]>,
  fill: string,
  stroke = OUTLINE,
  lineWidth = 1.6
) {
  if (pts.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (lineWidth > 0) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

function outlinedEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rot: number,
  fill: string,
  stroke = OUTLINE,
  lineWidth = 1.6
) {
  ctx.beginPath();
  ctx.ellipse(cx, cy, Math.max(0.5, rx), Math.max(0.5, ry), rot, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (lineWidth > 0) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function shadedBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  outline = OUTLINE
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  rect(ctx, rx, ry, rw, rh, outline);
  if (rw > 2 && rh > 2) {
    rect(ctx, rx + 1, ry + 1, rw - 2, rh - 2, base);
    rect(ctx, rx + 1, ry + 1, rw - 2, 1, shade(base, 0.28));
    rect(ctx, rx + 1, ry + rh - 2, rw - 2, 1, shade(base, -0.26));
  }
}

function drawSparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rr = Math.max(1, Math.round(r));
  rect(ctx, rx - rr, ry, rr * 2 + 1, 1, color);
  rect(ctx, rx, ry - rr, 1, rr * 2 + 1, color);
  rect(ctx, rx, ry, 1, 1, '#ffffff');
}

function isBlinking(now: number, seed: number): boolean {
  const cycle = (now * 0.001 + seed * 3.7) % 4.2;
  return cycle > 4.02;
}

function drawCuteEye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  iris: string,
  blink: boolean
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  if (blink) {
    rect(ctx, rx, ry + Math.floor(h / 2), w, 1, OUTLINE);
    return;
  }
  rect(ctx, rx, ry, w, h, OUTLINE);
  if (w >= 3 && h >= 3) {
    rect(ctx, rx + 1, ry + 1, w - 2, h - 2, iris);
    rect(ctx, rx, ry, 1, 1, '#ffffff');
  } else {
    rect(ctx, rx, ry, 1, 1, '#ffffff');
  }
}

function drawSpeciesTrail(
  ctx: CanvasRenderingContext2D,
  skin: MinionSpeciesSkin,
  m: MinionEntity,
  now: number
) {
  const trail = m.trail;
  if (!trail || trail.length < 2) return;

  const cA = m.colorA || '#38bdf8';
  const cB = m.colorB || '#fef08a';

  if (skin === 'phoenix') {
    for (let i = 0; i < trail.length - 1; i++) {
      const p1 = trail[i];
      const p2 = trail[i + 1];
      const ratio = (i + 1) / trail.length;
      ctx.strokeStyle = i % 2 === 0 ? cA : cB;
      ctx.globalAlpha = ratio * 0.6;
      ctx.lineWidth = 1.5 + ratio * 5.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      if (i % 2 === 0) {
        ctx.globalAlpha = ratio * 0.85;
        rect(
          ctx,
          p1.x + Math.sin(now * 0.02 + i * 2) * 3,
          p1.y - ratio * 2,
          2,
          2,
          '#fef08a'
        );
      }
    }
    ctx.globalAlpha = 1;
    return;
  }

  if (skin === 'chalkPiece' || skin === 'eraserBuddy') {
    for (let i = 0; i < trail.length; i++) {
      const p = trail[i];
      const ratio = (i + 1) / trail.length;
      ctx.globalAlpha = ratio * 0.65;
      const sz = Math.max(1, Math.round(1 + ratio * 2.5));
      rect(
        ctx,
        p.x + Math.sin(i * 2.3 + now * 0.01) * 2.5,
        p.y + Math.cos(i * 1.9) * 2,
        sz,
        sz,
        skin === 'chalkPiece' ? '#f8fafc' : '#fda4af'
      );
    }
    ctx.globalAlpha = 1;
    return;
  }

  if (skin === 'paperJet') {
    for (let i = 0; i < trail.length - 1; i++) {
      const p1 = trail[i];
      const p2 = trail[i + 1];
      const ratio = (i + 1) / trail.length;
      ctx.strokeStyle = '#e2e8f0';
      ctx.globalAlpha = ratio * 0.52;
      ctx.lineWidth = 1.5 + ratio * 2.5;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    return;
  }

  if (skin === 'bat' || skin === 'foxSpirit' || skin === 'compassBlade' || skin === 'atomDrone') {
    for (let i = 0; i < trail.length - 1; i++) {
      const p1 = trail[i];
      const p2 = trail[i + 1];
      const ratio = (i + 1) / trail.length;
      ctx.strokeStyle = cA;
      ctx.globalAlpha = ratio * 0.45;
      ctx.lineWidth = 1.4 + ratio * 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    return;
  }

  if (skin === 'butterfly' || skin === 'bee' || skin === 'hummingbird' || skin === 'musicNote') {
    for (let i = 0; i < trail.length; i += 2) {
      const p = trail[i];
      const ratio = (i + 1) / trail.length;
      ctx.globalAlpha = ratio * 0.72;
      drawSparkle(
        ctx,
        p.x + Math.sin(now * 0.015 + i) * 3,
        p.y + Math.cos(now * 0.012 + i) * 3,
        ratio > 0.55 ? 2 : 1,
        i % 4 === 0 ? cB : cA
      );
    }
    ctx.globalAlpha = 1;
    return;
  }

  // Subtle translucent air/sparkle trail for remaining species
  for (let i = 0; i < trail.length; i += 2) {
    const p = trail[i];
    const ratio = (i + 1) / trail.length;
    ctx.globalAlpha = ratio * 0.35;
    rect(ctx, p.x - 1, p.y - 1, 2, 2, cB);
  }
  ctx.globalAlpha = 1;
}

// =============================================================================
// 26 INDIVIDUAL HIGH-RESOLUTION PIXEL-ART SPECIES RENDERERS
// =============================================================================

// 1. FINCH — Plump small songbird: layered feathers, short triangular beak,
//    twitching forked tail, rapid staccato wing-flutter!
function drawFinch(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number, seed: number) {
  const cMain = m.colorA || '#d97706';
  const cHi = shade(cMain, 0.28);
  const cSh = shade(cMain, -0.32);
  const cBelly = m.colorB || '#fef3c7';
  const blink = isBlinking(now, seed);

  // Rapid staccato wingbeat (sharp beat + brief glide tuck)
  const raw = (now * 0.016 + seed * 5.1) % (Math.PI * 2);
  const staccato = Math.sin(raw * 2) * 0.65 + Math.sin(raw) * 0.35;
  const wingAngle = -0.35 + staccato * 1.1;
  const tailTwitch = Math.sin(now * 0.022 + seed * 7) * 2.2;
  const chirp = Math.sin(now * 0.009 + seed * 11) > 0.88 ? 1.5 : 0;

  // Back wing peek (gives depth during upstroke)
  if (staccato < -0.1) {
    outlinedPoly(
      ctx,
      [
        [-2, -4],
        [-9, -12 + staccato * 3],
        [-1, -11 + staccato * 2],
        [3, -4],
      ],
      cSh
    );
  }

  // Twitching forked tail feathers
  outlinedPoly(
    ctx,
    [
      [-7, 1],
      [-15, -3 + tailTwitch],
      [-13, 1 + tailTwitch * 0.6],
      [-16, 4 + tailTwitch],
      [-7, 4],
    ],
    cSh
  );
  rect(ctx, -13, Math.round(tailTwitch * 0.5), 4, 2, cMain);

  // Little tucked perched feet
  rect(ctx, -2, 6, 2, 3, '#c2410c');
  rect(ctx, 2, 6, 2, 3, '#c2410c');
  rect(ctx, -3, 8, 3, 1, OUTLINE);
  rect(ctx, 1, 8, 3, 1, OUTLINE);

  // Plump oval songbird body (layered 3-tone)
  outlinedEllipse(ctx, 0, 1, 9.5, 7, -0.1, cMain);
  // Warm cream belly patch
  ctx.fillStyle = cBelly;
  ctx.beginPath();
  ctx.ellipse(1.5, 3, 6.8, 4.2, -0.1, 0, Math.PI * 2);
  ctx.fill();
  // Breast feather scallops
  rect(ctx, -2, 2, 2, 1, shade(cBelly, -0.18));
  rect(ctx, 2, 3, 2, 1, shade(cBelly, -0.18));
  rect(ctx, 0, 4, 2, 1, shade(cBelly, -0.18));

  // Round songbird head + crown crest tuft
  outlinedEllipse(ctx, 5, -4, 6.2, 5.5, 0, cMain);
  // Crown highlight + dark cap feathers
  rect(ctx, 2, -9, 5, 2, cHi);
  outlinedPoly(
    ctx,
    [
      [2, -9],
      [0, -12],
      [4, -10],
      [5, -12],
      [7, -8],
    ],
    cSh,
    OUTLINE,
    1.2
  );

  // Cheek warmth & bright dark eye
  rect(ctx, 4, -2, 3, 2, '#fda4af');
  drawCuteEye(ctx, 6, -6, 3, 3, '#1e293b', blink);

  // Short triangular songbird beak (chirps slightly)
  outlinedPoly(
    ctx,
    [
      [10, -5],
      [15, -3.5 - chirp * 0.4],
      [10, -2.5],
    ],
    '#f97316',
    OUTLINE,
    1.3
  );
  if (chirp > 0) {
    outlinedPoly(
      ctx,
      [
        [10, -2.5],
        [14, -1 + chirp * 0.5],
        [10, -1],
      ],
      '#ea580c',
      OUTLINE,
      1.2
    );
  }
  rect(ctx, 11, -4, 2, 1, '#fed7aa');

  // Foreground layered feathered wing (rapid flutter!)
  ctx.save();
  try {
    ctx.translate(-1, 0);
    ctx.rotate(wingAngle);
    outlinedPoly(
      ctx,
      [
        [3, -2],
        [-7, -5],
        [-10, 0],
        [-7, 4],
        [2, 3],
      ],
      cSh
    );
    // Wing coverts highlight + primary feather bands
    rect(ctx, -5, -3, 6, 3, cMain);
    rect(ctx, -4, -3, 5, 1, cHi);
    rect(ctx, -8, -1, 3, 1, cBelly);
    rect(ctx, -7, 1, 3, 1, cBelly);
  } finally {
    ctx.restore();
  }
}

// 2. OWL — Large round horned/snowy owl: feathered ear tufts, wide heart-shaped
//    facial disc, huge blinking golden eyes, speckled breast, BROAD slow-flapping
//    articulated silent wings with fanned primary tips!
function drawOwl(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number, seed: number) {
  const cMain = m.colorA || '#b45309';
  const cDark = shade(cMain, -0.36);
  const cHi = shade(cMain, 0.22);
  const cCream = m.colorB || '#ffedd5';
  const cSpec = shade(cMain, -0.25);
  const blink = isBlinking(now, seed * 1.3);

  // Slow majestic silent wing beat with articulated outer primary phase lag!
  const wingPhase = now * 0.0055 + seed * 4.2;
  const innerFlap = Math.sin(wingPhase);
  const outerLag = Math.sin(wingPhase - 0.65);

  // Draw BOTH broad articulated owl wings (left & right symmetrical 3/4 view!)
  for (const side of [-1, 1] as const) {
    ctx.save();
    try {
      ctx.scale(side, 1);
      const shAngle = -0.15 + innerFlap * 0.62;
      ctx.translate(6, -1);
      ctx.rotate(shAngle);

      // Inner broad secondary wing
      outlinedPoly(
        ctx,
        [
          [0, -4],
          [9, -7],
          [11, 2],
          [3, 5],
          [-1, 3],
        ],
        cMain
      );
      // Covert feather bar
      rect(ctx, 2, -4, 7, 2, cHi);
      rect(ctx, 2, -1, 6, 1, cCream);
      rect(ctx, 3, 1, 6, 1, cDark);

      // Articulated outer primary wing joint with 4 fanned silent feather tips!
      ctx.translate(9, -3);
      ctx.rotate(outerLag * 0.45);
      outlinedPoly(
        ctx,
        [
          [-1, -4],
          [9, -6],
          [11, -3],
          [7, -2],
          [10, 0],
          [6, 1],
          [9, 3],
          [4, 4],
          [7, 6],
          [0, 5],
        ],
        cDark
      );
      // Pale barred markings across primary feathers
      rect(ctx, 1, -3, 5, 1, cMain);
      rect(ctx, 2, -1, 5, 1, cCream);
      rect(ctx, 1, 1, 4, 1, cMain);
      rect(ctx, 1, 3, 3, 1, cCream);
    } finally {
      ctx.restore();
    }
  }

  // Short fanned owl tail feathers beneath
  outlinedPoly(
    ctx,
    [
      [-5, 8],
      [-7, 13],
      [-2, 14],
      [2, 14],
      [7, 13],
      [5, 8],
    ],
    cDark
  );
  rect(ctx, -4, 11, 8, 1, cCream);

  // Large plump owl torso
  outlinedEllipse(ctx, 0, 3, 8.5, 8.5, 0, cMain);
  // Cream speckled breast
  ctx.fillStyle = cCream;
  ctx.beginPath();
  ctx.ellipse(0, 4.5, 6.2, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Speckled owl breast chevron markings
  rect(ctx, -4, 2, 2, 1, cSpec);
  rect(ctx, 2, 2, 2, 1, cSpec);
  rect(ctx, -2, 4, 2, 1, cSpec);
  rect(ctx, 1, 4, 2, 1, cSpec);
  rect(ctx, -4, 6, 2, 1, cSpec);
  rect(ctx, 2, 6, 2, 1, cSpec);
  rect(ctx, -1, 8, 2, 1, cSpec);

  // Feathered clutching owl talons
  rect(ctx, -5, 10, 3, 3, '#f59e0b');
  rect(ctx, 2, 10, 3, 3, '#f59e0b');
  rect(ctx, -5, 12, 1, 2, OUTLINE);
  rect(ctx, -3, 12, 1, 2, OUTLINE);
  rect(ctx, 2, 12, 1, 2, OUTLINE);
  rect(ctx, 4, 12, 1, 2, OUTLINE);

  // Broad owl head
  outlinedEllipse(ctx, 0, -5, 8.2, 6.8, 0, cMain);

  // Prominent feathered ear tufts ("horns") swaying gently
  const tuftSway = Math.sin(wingPhase) * 1.1;
  outlinedPoly(
    ctx,
    [
      [-4, -10],
      [-10, -16 - tuftSway],
      [-6, -12],
      [-8, -15 - tuftSway],
      [-1, -10],
    ],
    cDark
  );
  outlinedPoly(
    ctx,
    [
      [4, -10],
      [10, -16 - tuftSway],
      [6, -12],
      [8, -15 - tuftSway],
      [1, -10],
    ],
    cDark
  );
  rect(ctx, -7, -13, 2, 2, cHi);
  rect(ctx, 5, -13, 2, 2, cHi);

  // Iconic wide heart-shaped facial disc
  outlinedPoly(
    ctx,
    [
      [0, -8],
      [-6.5, -10],
      [-8, -5],
      [-5.5, -0.5],
      [0, 1.5],
      [5.5, -0.5],
      [8, -5],
      [6.5, -10],
    ],
    cCream,
    cDark,
    1.2
  );

  // HUGE golden owl eyes with dark rings, pupils & blink!
  for (const ex of [-3.6, 3.6]) {
    if (blink) {
      rect(ctx, ex - 2.5, -5, 5, 1, OUTLINE);
      rect(ctx, ex - 2, -4, 4, 1, cDark);
    } else {
      outlinedEllipse(ctx, ex, -5.2, 2.9, 2.9, 0, '#facc15', OUTLINE, 1.2);
      // Warm amber inner halo
      rect(ctx, ex - 1.5, -6, 3, 2, '#fde047');
      // Crisp dark pupil
      rect(ctx, ex - 1, -6, 2, 2, OUTLINE);
      // Specular twinkle
      rect(ctx, ex - 1.5, -6.5, 1, 1, '#ffffff');
    }
  }

  // Small hooked downward owl beak centered between the eyes
  outlinedPoly(
    ctx,
    [
      [-1.5, -4],
      [1.5, -4],
      [0, -0.5],
    ],
    '#f59e0b',
    OUTLINE,
    1.1
  );
  rect(ctx, -0.5, -3.5, 1, 1, '#fef08a');
}

// 3. PHOENIX — Slender crested firebird: golden crown crest, 3-ribbon flowing
//    flaming tail trailing with sine wave, sweeping fiery double-layered wings!
function drawPhoenix(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number, seed: number) {
  const cFire = m.colorA || '#ef4444';
  const cGold = m.colorB || '#facc15';
  const cDeep = shade(cFire, -0.3);
  const cCore = '#fef9c3';

  const wingPhase = now * 0.0085 + seed * 4.7;
  const flap = Math.sin(wingPhase);
  const lag = Math.sin(wingPhase - 0.55);

  // 3 long flowing flaming tail ribbons trailing behind with independent sine waves
  for (let r = 0; r < 3; r++) {
    const baseOffY = (r - 1) * 3.5;
    const len = r === 1 ? 22 : 18;
    const waveFreq = 0.011 + r * 0.002;
    ctx.beginPath();
    ctx.moveTo(-6, 1 + baseOffY * 0.5);
    let prevX = -6;
    let prevY = 1 + baseOffY * 0.5;
    for (let s = 1; s <= 5; s++) {
      const t = s / 5;
      const sx = -6 - t * len;
      const sy =
        1 +
        baseOffY * (0.6 + t * 0.8) +
        Math.sin(now * waveFreq - t * 3.8 + seed * 3 + r * 1.4) * (3.5 + t * 3);
      ctx.lineTo(sx, sy);
      prevX = sx;
      prevY = sy;
    }
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = r === 1 ? 5.2 : 4;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.strokeStyle = r === 1 ? cGold : cFire;
    ctx.lineWidth = r === 1 ? 3 : 2.2;
    ctx.stroke();

    // Glowing tail tip plumule
    outlinedEllipse(ctx, prevX, prevY, 2.5, 1.5, 0, cCore, cFire, 1);
  }

  // Far sweeping fire wing (behind body)
  ctx.save();
  try {
    ctx.translate(-1, -2);
    ctx.rotate(-0.65 + flap * 0.72);
    outlinedPoly(
      ctx,
      [
        [0, 0],
        [-10, -12],
        [-16, -8 + lag * 3],
        [-11, -3],
        [-14, 0 + lag * 2],
        [-3, 2],
      ],
      cDeep
    );
    rect(ctx, -10, -8, 6, 2, cGold);
  } finally {
    ctx.restore();
  }

  // Slender arched firebird torso & graceful neck
  outlinedPoly(
    ctx,
    [
      [-8, 3],
      [-2, -2],
      [4, -5],
      [8, -8],
      [11, -5],
      [6, 1],
      [-1, 5],
    ],
    cFire
  );
  // Golden chest plumage
  outlinedPoly(
    ctx,
    [
      [0, 3],
      [6, -1],
      [8, -5],
      [3, -2],
    ],
    cGold,
    cFire,
    0.8
  );

  // Regal head & 3-plume golden crown crest
  outlinedEllipse(ctx, 8, -7, 4.6, 4.2, -0.2, cFire);
  const crestWave = Math.sin(now * 0.014 + seed) * 1.5;
  outlinedPoly(
    ctx,
    [
      [6, -10],
      [0, -15 + crestWave],
      [5, -12],
      [-2, -12 + crestWave * 0.7],
      [5, -9],
      [1, -9 + crestWave * 0.5],
      [7, -8],
    ],
    cGold
  );
  rect(ctx, 1, -13 + Math.round(crestWave), 2, 2, cCore);

  // Sharp golden hooked beak
  outlinedPoly(
    ctx,
    [
      [12, -8],
      [17, -6],
      [12, -4.5],
    ],
    cGold,
    OUTLINE,
    1.2
  );
  rect(ctx, 13, -7, 2, 1, cCore);

  // Fierce luminous eye
  rect(ctx, 8, -8, 3, 2, OUTLINE);
  rect(ctx, 9, -8, 2, 1, cCore);

  // Near sweeping double-layered fiery wing!
  ctx.save();
  try {
    ctx.translate(1, 0);
    ctx.rotate(-0.2 + flap * 0.85);
    // Outer crimson flame primaries
    outlinedPoly(
      ctx,
      [
        [2, -1],
        [-8, -11],
        [-18, -12 + lag * 4],
        [-12, -5],
        [-17, -3 + lag * 3],
        [-10, 1],
        [-13, 4 + lag * 2],
        [-1, 4],
      ],
      cFire
    );
    // Inner golden covert layer
    outlinedPoly(
      ctx,
      [
        [1, -1],
        [-6, -7],
        [-12, -6 + lag * 2],
        [-8, -1],
        [-10, 2 + lag],
        [-1, 2],
      ],
      cGold,
      cDeep,
      1
    );
    rect(ctx, -7, -5, 5, 2, cCore);
  } finally {
    ctx.restore();
  }

  // Shedding pixel ember sparks
  for (let e = 0; e < 3; e++) {
    const et = ((now * 0.004 + e * 0.33 + seed) % 1);
    const ex = -4 - et * 16;
    const ey = 2 + Math.sin(et * 9 + e * 2) * 6 - et * 4;
    ctx.globalAlpha = 1 - et;
    rect(ctx, ex, ey, 2, 2, e % 2 === 0 ? cCore : cGold);
  }
  ctx.globalAlpha = 1;
}

// 4. HUMMINGBIRD — Tiny emerald/iridescent hovering dart: long needle beak,
//    glowing throat gorget, ultra-high-frequency figure-8 blurred wing-buzz!
function drawHummingbird(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number, seed: number) {
  const cMain = m.colorA || '#10b981';
  const cHi = shade(cMain, 0.34);
  const cSh = shade(cMain, -0.32);
  const cGorget = m.colorB || '#f43f5e';

  // Pitch slightly upward like a hovering hummingbird
  const hoverJitterY = Math.sin(now * 0.045 + seed * 9) * 0.9;
  ctx.translate(0, hoverJitterY);

  // Ultra-high-frequency figure-8 wing buzz (layered translucent motion-blur arcs!)
  const buzz = now * 0.075 + seed * 13;
  const f8x = Math.sin(buzz) * 5;
  const f8y = Math.sin(buzz * 2) * 3.5;

  // Back wing motion-blur fan
  ctx.save();
  try {
    ctx.globalAlpha = 0.34;
    outlinedPoly(
      ctx,
      [
        [0, -2],
        [-9 + f8x * 0.5, -14 + f8y * 0.4],
        [-1, -13 - f8y * 0.3],
        [4, -4],
      ],
      '#a7f3d0',
      cMain,
      1
    );
    ctx.globalAlpha = 0.55;
    outlinedPoly(
      ctx,
      [
        [0, -2],
        [-12 - f8x * 0.7, -9 + f8y],
        [-5, -12 - f8y * 0.5],
        [2, -3],
      ],
      '#ecfeff',
      '#67e8f9',
      1
    );
  } finally {
    ctx.restore();
  }

  // Rapidly fanning forked emerald tail
  const tailFan = Math.sin(now * 0.03 + seed) * 1.8;
  outlinedPoly(
    ctx,
    [
      [-6, 3],
      [-14, 7 + tailFan],
      [-10, 6],
      [-13, 10 - tailFan * 0.5],
      [-5, 6],
    ],
    cSh
  );

  // Sleek aerodynamic pitched teardrop body
  outlinedEllipse(ctx, -1, 1, 7.2, 4.4, -0.42, cMain);
  // Iridescent belly & dorsal highlight
  ctx.fillStyle = '#d1fae5';
  ctx.beginPath();
  ctx.ellipse(0.5, 2.5, 4.8, 2.3, -0.42, 0, Math.PI * 2);
  ctx.fill();
  rect(ctx, -5, -1, 6, 2, cHi);

  // Compact emerald head
  outlinedEllipse(ctx, 4.5, -4, 4.4, 4.0, 0, cMain);
  rect(ctx, 3, -7, 4, 1, '#67e8f9');

  // Glowing iridescent throat gorget (cycles subtle ruby/gold shimmer!)
  const shimmerOn = Math.floor(now / 85 + seed * 5) % 2 === 0;
  outlinedPoly(
    ctx,
    [
      [5, -2],
      [8.5, -2.5],
      [7, 1.5],
      [3.5, 0.5],
    ],
    shimmerOn ? cGorget : shade(cGorget, 0.25),
    OUTLINE,
    1.1
  );
  rect(ctx, 6, -1, 1, 1, '#ffffff');

  // Crisp eye with white eye-ring
  rect(ctx, 5, -5.5, 3, 3, '#ffffff');
  rect(ctx, 6, -5, 2, 2, OUTLINE);
  rect(ctx, 6, -5, 1, 1, '#ffffff');

  // Long slender needle beak (10px!)
  outlinedPoly(
    ctx,
    [
      [8.5, -4.8],
      [18.5, -4.0],
      [8.5, -3.0],
    ],
    '#1e293b',
    OUTLINE,
    1
  );
  rect(ctx, 9, -4.4, 7, 1, '#94a3b8');

  // Foreground figure-8 blurred humming wing (double exposure + sharp glint)
  ctx.save();
  try {
    ctx.globalAlpha = 0.42;
    outlinedPoly(
      ctx,
      [
        [0, 0],
        [-13 + f8x, -10 - f8y],
        [-8, -14 + f8y],
        [2, -2],
      ],
      '#cffafe',
      cMain,
      1
    );
    ctx.globalAlpha = 0.8;
    outlinedPoly(
      ctx,
      [
        [0, 0],
        [-11 - f8x * 0.8, -5 + f8y],
        [-14 + f8x * 0.4, -1 - f8y],
        [-3, 1],
      ],
      cHi,
      OUTLINE,
      1.1
    );
  } finally {
    ctx.restore();
  }
}

// 5. BAT — Furry cave/vampire bat: tall pointed ears, tiny white fangs,
//    articulated scalloped dark-membrane wings with visible finger ribs snapping sharply!
function drawBat(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number, seed: number) {
  const cWing = m.colorA || '#e11d48';
  const cFur = m.colorB || '#4c1d95';
  const cMembrane = shade(cWing, -0.22);
  const cRib = shade(cFur, -0.3);

  // Sharp snapping wing beat (power-curve fast downstroke, crisp fold)
  const raw = Math.sin(now * 0.017 + seed * 5.3);
  const snap = raw >= 0 ? Math.pow(raw, 0.55) : -Math.pow(-raw, 1.35);

  // Both articulated scalloped bat wings (left & right!)
  for (const side of [-1, 1] as const) {
    ctx.save();
    try {
      ctx.scale(side, 1);
      ctx.translate(4, -1);
      ctx.rotate(-0.2 + snap * 0.78);

      // Scalloped leathery wing membrane
      outlinedPoly(
        ctx,
        [
          [0, -2],
          [7, -7],
          [15, -4],
          [13, 3],
          [10, 1],
          [8, 5],
          [5, 2],
          [3, 5],
          [0, 3],
        ],
        cMembrane
      );
      // Inner glowing crimson/accent membrane sheen
      outlinedPoly(
        ctx,
        [
          [1, -1],
          [6, -5],
          [12, -3],
          [10, 1],
          [6, 0],
          [4, 2],
        ],
        cWing,
        cWing,
        0
      );

      // Visible skeletal finger ribs radiating from the wing wrist!
      ctx.strokeStyle = cRib;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -1);
      ctx.lineTo(7, -6);
      ctx.lineTo(15, -4);
      ctx.moveTo(7, -6);
      ctx.lineTo(13, 3);
      ctx.moveTo(7, -6);
      ctx.lineTo(8, 5);
      ctx.moveTo(7, -6);
      ctx.lineTo(3, 5);
      ctx.stroke();

      // Wing-wrist thumb claw hook
      rect(ctx, 6, -8, 2, 2, '#f8fafc');
    } finally {
      ctx.restore();
    }
  }

  // Fluffy bat torso & chest fur tuft
  outlinedEllipse(ctx, 0, 2, 6, 6.5, 0, cFur);
  rect(ctx, -3, 1, 6, 4, shade(cFur, 0.2));
  rect(ctx, -2, 6, 4, 2, shade(cFur, -0.25));

  // Tiny hanging feet
  rect(ctx, -3, 8, 2, 2, '#f8fafc');
  rect(ctx, 1, 8, 2, 2, '#f8fafc');

  // Round furry bat head
  outlinedEllipse(ctx, 0, -4, 5.8, 5.2, 0, cFur);

  // Tall pointed bat ears with inner crimson/pink triangles
  outlinedPoly(
    ctx,
    [
      [-5, -7],
      [-7, -15],
      [-1, -9],
    ],
    cFur
  );
  outlinedPoly(
    ctx,
    [
      [5, -7],
      [7, -15],
      [1, -9],
    ],
    cFur
  );
  outlinedPoly(
    ctx,
    [
      [-4.5, -8],
      [-5.8, -12.5],
      [-2.2, -9],
    ],
    '#fb7185',
    '#fb7185',
    0
  );
  outlinedPoly(
    ctx,
    [
      [4.5, -8],
      [5.8, -12.5],
      [2.2, -9],
    ],
    '#fb7185',
    '#fb7185',
    0
  );

  // Glowing golden/amber nocturnal eyes
  rect(ctx, -4, -5, 3, 2, OUTLINE);
  rect(ctx, -3, -5, 2, 2, '#fde047');
  rect(ctx, -3, -5, 1, 1, '#ffffff');
  rect(ctx, 1, -5, 3, 2, OUTLINE);
  rect(ctx, 1, -5, 2, 2, '#fde047');
  rect(ctx, 2, -5, 1, 1, '#ffffff');

  // Cute nose & tiny sharp white vampire fangs!
  rect(ctx, -1, -3, 2, 1, '#fda4af');
  rect(ctx, -3, -1, 6, 1, OUTLINE);
  rect(ctx, -2, -1, 1, 3, '#ffffff');
  rect(ctx, 1, -1, 1, 3, '#ffffff');
}

// 6. BUTTERFLY — Graceful four-winged butterfly/moth: ornate upper+lower wings
//    with glowing eyespots & curled antennae, 3D cosine foreshortening wing-fold!
function drawButterfly(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number, seed: number) {
  const cWing = m.colorA || '#a855f7';
  const cAccent = m.colorB || '#38bdf8';
  const cDeep = shade(cWing, -0.32);
  const cHi = shade(cWing, 0.3);

  // 3D cosine foreshortening wing-fold animation (smoothly opens & folds!)
  const fold = 0.24 + 0.76 * Math.abs(Math.cos(now * 0.0052 + seed * 4.1));
  const lift = (1 - fold) * 4;

  // Draw symmetrical ornate 4-wing set (upper forewings + lower scalloped hindwings)
  for (const side of [-1, 1] as const) {
    ctx.save();
    try {
      ctx.scale(side * fold, 1);

      // Lower scalloped hindwing (tail-like swallowtail lobe)
      outlinedPoly(
        ctx,
        [
          [1, 1],
          [12, 2 - lift * 0.3],
          [14, 9],
          [9, 13],
          [7, 10],
          [3, 12],
          [1, 6],
        ],
        cDeep
      );
      outlinedPoly(
        ctx,
        [
          [2, 2],
          [10, 3],
          [11, 8],
          [7, 10],
          [3, 8],
        ],
        cAccent,
        cAccent,
        0
      );
      rect(ctx, 6, 6, 2, 2, '#fef08a');

      // Upper ornate forewing
      outlinedPoly(
        ctx,
        [
          [1, -2],
          [8, -13 - lift],
          [17, -11 - lift],
          [18, -3 - lift * 0.5],
          [13, 2],
          [2, 2],
        ],
        cWing
      );
      // Wing interior luminous gradient panels
      outlinedPoly(
        ctx,
        [
          [3, -2],
          [9, -10 - lift],
          [15, -8 - lift],
          [14, -2 - lift * 0.4],
          [4, 0],
        ],
        cHi,
        cHi,
        0
      );
      // Dark wing vein accent
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(2, -1);
      ctx.lineTo(14, -7 - lift * 0.8);
      ctx.moveTo(2, 0);
      ctx.lineTo(13, -1 - lift * 0.3);
      ctx.stroke();

      // Glowing forewing eyespot!
      outlinedEllipse(ctx, 11.5, -6.5 - lift * 0.7, 2.8, 2.5, 0, '#fef08a', OUTLINE, 1.1);
      rect(ctx, 10.5, -7.5 - lift * 0.7, 2, 2, cAccent);
      rect(ctx, 11.5, -7.5 - lift * 0.7, 1, 1, '#ffffff');

      // Marginal white pearl dots
      rect(ctx, 15, -9 - lift, 1, 1, '#ffffff');
      rect(ctx, 16, -6 - lift * 0.7, 1, 1, '#ffffff');
      rect(ctx, 15, -3 - lift * 0.4, 1, 1, '#ffffff');
    } finally {
      ctx.restore();
    }
  }

  // Slender segmented butterfly thorax & abdomen
  outlinedEllipse(ctx, 0, -2, 2.6, 4.2, 0, '#312e81');
  outlinedEllipse(ctx, 0, 5, 2.1, 5.2, 0, '#1e1b4b');
  rect(ctx, -1, 3, 2, 1, cAccent);
  rect(ctx, -1, 6, 2, 1, cAccent);
  rect(ctx, -1, -4, 2, 2, cHi);

  // Head + curled clubbed antennae
  outlinedEllipse(ctx, 0, -7, 2.8, 2.5, 0, '#312e81');
  rect(ctx, -2, -8, 1, 1, '#fef08a');
  rect(ctx, 1, -8, 1, 1, '#fef08a');

  const antWig = Math.sin(now * 0.012 + seed) * 1.2;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-1, -9);
  ctx.quadraticCurveTo(-5, -14, -7, -13 + antWig);
  ctx.moveTo(1, -9);
  ctx.quadraticCurveTo(5, -14, 7, -13 - antWig);
  ctx.stroke();
  rect(ctx, -8, -14 + antWig, 2, 2, '#fef08a');
  rect(ctx, 6, -14 - antWig, 2, 2, '#fef08a');
}

// 7. BEE — Fuzzy striped bumblebee: golden-black fur bands, antennae,
//    pollen leg baskets, translucent double-wing buzz + stinger!
function drawBee(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number, seed: number) {
  const cGold = m.colorA || '#facc15';
  const cLight = m.colorB || '#fef9c3';
  const cStripe = '#1e1b4b';
  const blink = isBlinking(now, seed);

  const buzz = Math.sin(now * 0.06 + seed * 9);
  const buzz2 = Math.cos(now * 0.06 + seed * 9);

  // Translucent buzzing double-wings (back pair + front pair!)
  ctx.save();
  try {
    ctx.globalAlpha = 0.58;
    outlinedEllipse(ctx, -3, -8 + buzz * 2.5, 5.5, 3.2, -0.5 + buzz * 0.35, '#e0f2fe', '#38bdf8', 1.1);
    outlinedEllipse(ctx, 2, -9 - buzz2 * 2.5, 6.2, 3.6, -0.25 - buzz * 0.4, '#f0f9ff', '#0ea5e9', 1.2);
    ctx.globalAlpha = 0.85;
    rect(ctx, 0, -10 - Math.round(buzz2 * 2), 4, 1, '#ffffff');
  } finally {
    ctx.restore();
  }

  // Sharp dark stinger at the rear!
  outlinedPoly(
    ctx,
    [
      [-9, 1],
      [-15, 2],
      [-9, 3.5],
    ],
    cStripe,
    OUTLINE,
    1.1
  );

  // Dangling fuzzy legs with bright golden pollen baskets!
  const legSwing = Math.sin(now * 0.018 + seed) * 1.2;
  rect(ctx, -5, 6, 2, 4, OUTLINE);
  rect(ctx, -1, 6, 2, 4, OUTLINE);
  rect(ctx, 3, 6, 2, 3, OUTLINE);
  // Pollen baskets on hind legs
  outlinedEllipse(ctx, -4, 9 + legSwing * 0.4, 2.3, 2, 0, '#f59e0b', OUTLINE, 1);
  rect(ctx, -5, 8 + legSwing * 0.4, 1, 1, '#fef08a');
  outlinedEllipse(ctx, 0, 9 - legSwing * 0.4, 2, 1.8, 0, '#f59e0b', OUTLINE, 1);

  // Plump fuzzy oval bumblebee body
  outlinedEllipse(ctx, 0, 1, 10, 7.2, 0, cGold);
  // Soft top highlight fur
  ctx.fillStyle = cLight;
  ctx.beginPath();
  ctx.ellipse(0, -2, 7.5, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // 3 bold charcoal fur stripes wrapping the abdomen
  rect(ctx, -7, -4, 2.5, 10, cStripe);
  rect(ctx, -3, -6, 3, 13.5, cStripe);
  rect(ctx, 2, -5.5, 2.5, 12.5, cStripe);
  // Fuzzy pixel tufts on top of stripes
  rect(ctx, -2, -7, 2, 2, cGold);
  rect(ctx, 1, -7, 2, 2, cLight);

  // Curled cute antennae
  const ant = Math.sin(now * 0.016 + seed) * 1.2;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(7, -4);
  ctx.quadraticCurveTo(10, -10, 13, -9 + ant);
  ctx.moveTo(9, -3);
  ctx.quadraticCurveTo(12, -8, 15, -7 - ant);
  ctx.stroke();
  rect(ctx, 12, -10 + ant, 2, 2, cGold);
  rect(ctx, 14, -8 - ant, 2, 2, cGold);

  // Cute bee face: big shiny eye, rosy blush & happy mini smile
  drawCuteEye(ctx, 6, -2, 3, 4, '#1e293b', blink);
  rect(ctx, 5, 2, 2, 1, '#fb7185');
  rect(ctx, 8, 2, 2, 1, OUTLINE);
}

// 8. PENGUIN — Cute chubby tuxedo penguin/puffin: white belly, orange feet & beak,
//    brisk flapping little flippers + ice crystal shimmer!
function drawPenguin(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number, seed: number) {
  const cTux = '#1e293b';
  const cTuxHi = '#475569';
  const cIce = m.colorA || '#38bdf8';
  const blink = isBlinking(now, seed);

  const flip = Math.sin(now * 0.022 + seed * 6);
  const waddle = Math.sin(now * 0.011 + seed * 3) * 0.14;
  ctx.rotate(waddle);

  // Back flipper
  ctx.save();
  try {
    ctx.translate(-5, 0);
    ctx.rotate(-0.5 + flip * 0.65);
    outlinedEllipse(ctx, -3, 2, 4.5, 2.2, 0.3, cTux);
  } finally {
    ctx.restore();
  }

  // Paddling bright orange webbed feet
  const kick = Math.sin(now * 0.024 + seed) * 1.8;
  outlinedPoly(
    ctx,
    [
      [-5, 9 + kick],
      [-7, 13 + kick],
      [-1, 13 + kick],
      [-2, 9 + kick],
    ],
    '#f97316',
    OUTLINE,
    1.2
  );
  outlinedPoly(
    ctx,
    [
      [2, 9 - kick],
      [1, 13 - kick],
      [7, 13 - kick],
      [5, 9 - kick],
    ],
    '#f97316',
    OUTLINE,
    1.2
  );

  // Chubby pear-shaped tuxedo body
  outlinedEllipse(ctx, 0, 2, 8.8, 9.5, 0, cTux);
  // Crisp highlight on tuxedo back
  rect(ctx, -7, -3, 2, 7, cTuxHi);

  // Snow-white plump belly
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.ellipse(1.5, 3.5, 6.2, 7.2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Subtle icy belly shading
  rect(ctx, -2, 8, 7, 2, '#e0f2fe');

  // Round penguin head + white cheek patches
  outlinedEllipse(ctx, 0.5, -7, 6.8, 6.0, 0, cTux);
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.ellipse(3.5, -6, 3.8, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  rect(ctx, -2, -11, 5, 2, cTuxHi);

  // Cute cozy scarf accent (uses weapon colorA!)
  rect(ctx, -6, -2, 13, 3, OUTLINE);
  rect(ctx, -5, -1, 11, 2, cIce);
  rect(ctx, -4, -1, 4, 1, '#ffffff');

  // Bright orange penguin beak
  outlinedPoly(
    ctx,
    [
      [6, -7.5],
      [12, -5.5],
      [6, -4],
    ],
    '#f97316',
    OUTLINE,
    1.2
  );
  rect(ctx, 7, -6.5, 3, 1, '#fde047');

  // Expressive eye + pink cheek dot
  drawCuteEye(ctx, 3, -9, 3, 3, '#0f172a', blink);
  rect(ctx, 1, -6, 2, 1, '#fda4af');

  // Foreground briskly flapping little flipper!
  ctx.save();
  try {
    ctx.translate(-2, 1);
    ctx.rotate(0.4 - flip * 0.75);
    outlinedEllipse(ctx, -3, 2, 5.2, 2.4, -0.35, cTux);
    rect(ctx, -5, 1, 4, 1, cTuxHi);
  } finally {
    ctx.restore();
  }

  // Orbiting ice crystal shimmer!
  const ang = now * 0.005 + seed * 5;
  drawSparkle(ctx, Math.cos(ang) * 14, Math.sin(ang) * 11, 2, '#67e8f9');
  drawSparkle(ctx, Math.cos(ang + Math.PI) * 13, Math.sin(ang + Math.PI) * 10, 1, '#ffffff');
}

// 9. RUBBER DUCK — Glossy golden rubber ducky: rounded head, orange bill,
//    glossy water highlight, tiny fluttering duck wings!
function drawRubberDuck(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number, seed: number) {
  const cDuck = m.colorA || '#facc15';
  const cHi = shade(cDuck, 0.36);
  const cSh = shade(cDuck, -0.24);
  const blink = isBlinking(now, seed);

  const bobPitch = Math.sin(now * 0.008 + seed * 4) * 0.14;
  const wingFlut = Math.sin(now * 0.02 + seed * 7) * 0.55;
  ctx.rotate(bobPitch);

  // Subtle translucent bath-ripple shimmer underneath
  ctx.globalAlpha = 0.45;
  outlinedEllipse(ctx, -1, 9, 11 + Math.sin(now * 0.01) * 1.5, 2.2, 0, '#bae6fd', '#38bdf8', 1);
  ctx.globalAlpha = 1;

  // Buoyant boat-shaped duck body with cute upturned tail!
  outlinedPoly(
    ctx,
    [
      [-12, -2],
      [-8, 0],
      [-2, -1],
      [8, 0],
      [10, 5],
      [6, 9],
      [-7, 9],
      [-11, 5],
    ],
    cDuck
  );
  // Shaded lower hull
  rect(ctx, -8, 6, 15, 2, cSh);
  // Glossy curved plastic highlight on back
  rect(ctx, -7, 1, 7, 2, cHi);
  rect(ctx, -6, 1, 3, 1, '#ffffff');

  // Iconic round rubber-duck head + cute top hair tuft
  outlinedEllipse(ctx, 4, -5.5, 6.5, 6.0, 0, cDuck);
  outlinedPoly(
    ctx,
    [
      [2, -11],
      [1, -14],
      [4, -12],
      [6, -14],
      [6, -11],
    ],
    cDuck,
    OUTLINE,
    1.2
  );
  // Glossy head shine!
  rect(ctx, 1, -10, 4, 2, cHi);
  rect(ctx, 2, -10, 2, 1, '#ffffff');

  // Sculpted rounded orange duck bill
  outlinedPoly(
    ctx,
    [
      [9, -6.5],
      [15.5, -5.5],
      [15, -3],
      [9, -2.5],
    ],
    '#f97316',
    OUTLINE,
    1.3
  );
  rect(ctx, 10, -5.5, 4, 1, '#fed7aa');
  rect(ctx, 10, -4, 4, 1, '#c2410c');

  // Cute button eye & rosy cheek
  drawCuteEye(ctx, 6, -7, 3, 3, '#0f172a', blink);
  rect(ctx, 4, -4, 2, 1, '#fda4af');

  // Tiny fluttering sculpted duck wing
  ctx.save();
  try {
    ctx.translate(-1, 3);
    ctx.rotate(wingFlut);
    outlinedPoly(
      ctx,
      [
        [4, -1],
        [-5, -3],
        [-7, 1],
        [-2, 4],
        [4, 2],
      ],
      cSh
    );
    rect(ctx, -4, -1, 6, 2, cDuck);
    rect(ctx, -3, -1, 4, 1, cHi);
  } finally {
    ctx.restore();
  }

  // Rising tiny bath bubbles!
  const bt = (now * 0.003 + seed) % 1;
  ctx.globalAlpha = 1 - bt;
  outlinedEllipse(ctx, -10, -4 - bt * 10, 2, 2, 0, '#e0f2fe', '#38bdf8', 0.9);
  ctx.globalAlpha = 1;
}

// 10. CORGI PUP — Fluffy pixel corgi/shiba pup: big pointy pink-lined ears,
//     cream chest fluff, fluttering scarf, wagging tail, energetic paddling paws!
function drawCorgiPup(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number, seed: number) {
  const cFur = m.colorA || '#f59e0b';
  const cHi = shade(cFur, 0.25);
  const cSh = shade(cFur, -0.26);
  const cCream = m.colorB || '#fef3c7';
  const cScarf = '#ef4444';
  const blink = isBlinking(now, seed);

  const pad = now * 0.025 + seed * 6;
  const tailWag = Math.sin(now * 0.032 + seed * 8) * 3;
  const earBounce = Math.sin(pad) * 1.1;

  // Energetically wagging fluffy tail!
  outlinedPoly(
    ctx,
    [
      [-9, 0],
      [-15, -5 + tailWag],
      [-14, 1 + tailWag * 0.6],
      [-9, 3],
    ],
    cFur
  );
  rect(ctx, -14, Math.round(-3 + tailWag), 2, 2, cCream);

  // Far paddling paws (front & rear)
  const p1 = Math.sin(pad) * 3.5;
  const p2 = Math.sin(pad + Math.PI) * 3.5;
  outlinedEllipse(ctx, -6 + p2 * 0.5, 7 + Math.max(0, p2 * 0.5), 3, 2.2, 0.2, cCream);
  outlinedEllipse(ctx, 5 + p1 * 0.5, 7 + Math.max(0, p1 * 0.5), 3, 2.2, -0.2, cCream);

  // Fluffy loaf corgi body
  outlinedEllipse(ctx, -1, 2, 10, 6.2, -0.05, cFur);
  // Warm dorsal highlight + white belly
  rect(ctx, -8, -3, 12, 2, cHi);
  ctx.fillStyle = cCream;
  ctx.beginPath();
  ctx.ellipse(-1, 5, 7.5, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Fluffy cream chest ruff!
  outlinedPoly(
    ctx,
    [
      [4, -1],
      [10, 1],
      [9, 6],
      [4, 7],
      [2, 3],
    ],
    cCream,
    OUTLINE,
    1.3
  );

  // Fluttering hero scarf trailing behind neck!
  const scarfWave = Math.sin(now * 0.018 + seed * 5) * 2.4;
  outlinedPoly(
    ctx,
    [
      [3, -1],
      [-5, -2],
      [-12, -4 + scarfWave],
      [-11, -1 + scarfWave],
      [-4, 1],
      [5, 2],
    ],
    cScarf,
    OUTLINE,
    1.2
  );
  rect(ctx, -3, 0, 8, 2, '#fca5a5');

  // Big round corgi/shiba head
  outlinedEllipse(ctx, 6, -5, 6.5, 5.8, 0, cFur);
  // Cream muzzle & cheek blaze
  ctx.fillStyle = cCream;
  ctx.beginPath();
  ctx.ellipse(9.5, -3, 4.4, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();
  rect(ctx, 7, -9, 2, 4, cCream);

  // Big pointy pink-lined corgi ears bouncing happily!
  outlinedPoly(
    ctx,
    [
      [1, -8],
      [-2, -16 - earBounce],
      [5, -10],
    ],
    cFur
  );
  outlinedPoly(
    ctx,
    [
      [1.5, -9],
      [-0.5, -14 - earBounce],
      [4, -10],
    ],
    '#fda4af',
    '#fda4af',
    0
  );
  outlinedPoly(
    ctx,
    [
      [7, -9],
      [10, -16 + earBounce],
      [12, -8],
    ],
    cFur
  );
  outlinedPoly(
    ctx,
    [
      [8, -9],
      [9.8, -13.8 + earBounce],
      [11, -8.5],
    ],
    '#fda4af',
    '#fda4af',
    0
  );

  // Happy dark eyes, shiny nose & cute pink tongue!
  drawCuteEye(ctx, 7.5, -7, 3, 3, '#1e293b', blink);
  rect(ctx, 12, -5, 3, 2, OUTLINE);
  rect(ctx, 12, -5, 1, 1, '#ffffff');
  // Happy blep tongue
  rect(ctx, 10, -2, 3, 3, '#fb7185');
  rect(ctx, 10, -2, 3, 1, OUTLINE);

  // Near paddling paws
  outlinedEllipse(ctx, -7 + p1 * 0.6, 8 + Math.max(0, -p1 * 0.4), 3.2, 2.3, 0.25, cCream);
  outlinedEllipse(ctx, 4 + p2 * 0.6, 8 + Math.max(0, -p2 * 0.4), 3.2, 2.3, -0.25, cCream);
  rect(ctx, -8 + Math.round(p1 * 0.6), 7, 2, 1, cSh);
}

// 11. CAT SPIRIT — Adorable furry spirit kitty: whiskered cheeks, pointed ears,
//     ribbon bell collar, swishing curved S-tail, glowing paw pads!
function drawCatSpirit(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number, seed: number) {
  const cCat = m.colorA || '#f472b6';
  const cLight = m.colorB || '#fdf2f8';
  const cSh = shade(cCat, -0.26);
  const blink = isBlinking(now, seed);

  // Long graceful swishing curved S-tail!
  const tailPhase = now * 0.0085 + seed * 5;
  ctx.beginPath();
  ctx.moveTo(-6, 3);
  for (let s = 1; s <= 6; s++) {
    const t = s / 6;
    const tx = -6 - t * 12;
    const ty = 3 - t * 9 + Math.sin(tailPhase - t * 4.2) * 3.8;
    ctx.lineTo(tx, ty);
  }
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 5.4;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.strokeStyle = cCat;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  // Soft spirit-kitty body
  outlinedEllipse(ctx, -1, 3, 8.2, 6.2, 0, cCat);
  ctx.fillStyle = cLight;
  ctx.beginPath();
  ctx.ellipse(1, 4.5, 5.5, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ribbon collar with golden jingling bell!
  rect(ctx, -5, -2, 12, 3, OUTLINE);
  rect(ctx, -4, -1, 10, 2, '#ec4899');
  const bellSwing = Math.sin(now * 0.016 + seed) * 1;
  outlinedEllipse(ctx, 2 + bellSwing, 2, 2.4, 2.4, 0, '#facc15', OUTLINE, 1.1);
  rect(ctx, 1.5 + bellSwing, 1, 1, 1, '#ffffff');
  rect(ctx, 1 + bellSwing, 2.5, 2, 1, '#b45309');

  // Round feline spirit head
  outlinedEllipse(ctx, 2, -6, 7.2, 6.0, 0, cCat);
  ctx.fillStyle = cLight;
  ctx.beginPath();
  ctx.ellipse(3, -4.5, 5.2, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Twitching pointed triangular cat ears
  const twitch = Math.sin(now * 0.015 + seed * 7) > 0.85 ? 1.5 : 0;
  outlinedPoly(
    ctx,
    [
      [-4, -9],
      [-6, -16 - twitch],
      [0, -11],
    ],
    cCat
  );
  outlinedPoly(
    ctx,
    [
      [-3.5, -10],
      [-4.8, -14 - twitch],
      [-1, -11],
    ],
    '#fbcfe8',
    '#fbcfe8',
    0
  );
  outlinedPoly(
    ctx,
    [
      [4, -11],
      [9, -16],
      [9, -8],
    ],
    cCat
  );
  outlinedPoly(
    ctx,
    [
      [5, -10.5],
      [7.8, -14],
      [8, -9],
    ],
    '#fbcfe8',
    '#fbcfe8',
    0
  );

  // Expressive luminous cat eyes + tiny 'w' cat smile
  drawCuteEye(ctx, -1, -8, 3, 3, '#38bdf8', blink);
  drawCuteEye(ctx, 5, -8, 3, 3, '#38bdf8', blink);
  // Pink kitty nose & mouth
  rect(ctx, 3, -5, 2, 1, '#fb7185');
  rect(ctx, 2, -4, 1, 1, OUTLINE);
  rect(ctx, 5, -4, 1, 1, OUTLINE);

  // Crisp pixel whiskers on both cheeks!
  rect(ctx, -8, -6, 4, 1, OUTLINE);
  rect(ctx, -8, -4, 4, 1, OUTLINE);
  rect(ctx, 9, -6, 4, 1, OUTLINE);
  rect(ctx, 9, -4, 4, 1, OUTLINE);

  // Floating paws with glowing pink paw pads!
  const pawBob = Math.sin(now * 0.014 + seed * 3) * 1.5;
  outlinedEllipse(ctx, -4, 9 + pawBob, 3, 2.5, 0, cLight);
  rect(ctx, -5, 8.5 + pawBob, 2, 2, '#f472b6');
  outlinedEllipse(ctx, 6, 9 - pawBob, 3, 2.5, 0, cLight);
  rect(ctx, 5, 8.5 - pawBob, 2, 2, '#f472b6');
  rect(ctx, 5, 8.5 - pawBob, 1, 1, '#ffffff');
  // Subtle forehead jewel
  rect(ctx, 2, -10, 2, 2, cSh);
  rect(ctx, 2, -10, 1, 1, '#fef08a');
}

// 12. FOX SPIRIT — Mystical multi-tailed kitsune fox: glowing cheek markings,
//     tall dark-tipped fox ears, 4 independently waving luminous tails!
function drawFoxSpirit(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number, seed: number) {
  const cMain = m.colorA || '#6366f1';
  const cTip = m.colorB || '#fef08a';
  const cDeep = shade(cMain, -0.32);
  const cFur = '#f8fafc';
  const blink = isBlinking(now, seed);

  // 4 independently waving luminous kitsune tails fanning behind!
  const tailAngles = [-0.62, -0.22, 0.2, 0.58];
  for (let i = 0; i < tailAngles.length; i++) {
    const wave = Math.sin(now * 0.0075 + seed * 4 + i * 1.35) * 0.28;
    const ang = Math.PI + tailAngles[i] + wave;
    const len = i === 1 || i === 2 ? 17 : 14;
    ctx.save();
    try {
      ctx.translate(-5, 1 + (i - 1.5) * 1.5);
      ctx.rotate(ang);
      // Tapered fluffy kitsune tail plume
      outlinedPoly(
        ctx,
        [
          [0, -2],
          [len * 0.55, -4.2],
          [len, 0],
          [len * 0.55, 4.2],
          [0, 2],
        ],
        i % 2 === 0 ? cMain : shade(cMain, 0.16)
      );
      // Luminous spirit-fire tail tip!
      outlinedPoly(
        ctx,
        [
          [len * 0.58, -2.8],
          [len, 0],
          [len * 0.58, 2.8],
          [len * 0.72, 0],
        ],
        cTip,
        cTip,
        0
      );
      rect(ctx, len - 3, -1, 2, 2, '#ffffff');
    } finally {
      ctx.restore();
    }
  }

  // Agile floating kitsune torso & fluffy white chest ruff
  outlinedEllipse(ctx, -1, 2, 7.8, 5.2, -0.1, cMain);
  outlinedPoly(
    ctx,
    [
      [2, -1],
      [8, 1],
      [6, 6],
      [0, 6],
    ],
    cFur,
    OUTLINE,
    1.2
  );

  // Slender sculpted fox head & pointed snout
  outlinedPoly(
    ctx,
    [
      [-1, -8],
      [7, -9],
      [13, -4],
      [8, -1],
      [0, -1],
    ],
    cFur
  );
  // Fox mask crown shading
  outlinedPoly(
    ctx,
    [
      [-1, -8],
      [7, -9],
      [9, -5],
      [1, -5],
    ],
    cMain,
    cMain,
    0
  );

  // Tall dark-tipped fox ears!
  outlinedPoly(
    ctx,
    [
      [0, -8],
      [-3, -17],
      [4, -10],
    ],
    cMain
  );
  outlinedPoly(
    ctx,
    [
      [-1.5, -13],
      [-3, -17],
      [1, -13],
    ],
    cDeep,
    OUTLINE,
    1
  );
  outlinedPoly(
    ctx,
    [
      [5, -9],
      [8, -17],
      [10, -8],
    ],
    cMain
  );
  outlinedPoly(
    ctx,
    [
      [6.5, -13],
      [8, -17],
      [9.2, -13],
    ],
    cDeep,
    OUTLINE,
    1
  );

  // Glowing crimson/gold cheek & forehead kitsune markings
  rect(ctx, 3, -8, 2, 2, '#f43f5e');
  rect(ctx, 2, -4, 3, 1, '#f43f5e');
  rect(ctx, 3, -3, 2, 1, cTip);

  // Slitted mystical golden eye & dark fox nose
  if (blink) {
    rect(ctx, 5, -6, 3, 1, OUTLINE);
  } else {
    rect(ctx, 5, -7, 3, 2, OUTLINE);
    rect(ctx, 6, -7, 2, 2, cTip);
    rect(ctx, 6, -7, 1, 1, '#ffffff');
  }
  rect(ctx, 12, -5, 2, 2, OUTLINE);

  // Orbiting kitsune wisp motes
  const wAng = now * 0.006 + seed * 6;
  drawSparkle(ctx, Math.cos(wAng) * 14, Math.sin(wAng) * 10, 2, cTip);
}

// 13. SLIME — High-res translucent gelatin slime: animated squash-and-stretch bounce,
//     inner suspended floating core/bubbles, glossy dual specular highlights, cute blinking eyes!
function drawSlime(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number, seed: number) {
  const cMain = m.colorA || '#38bdf8';
  const cHi = m.colorB || shade(cMain, 0.38);
  const cDeep = shade(cMain, -0.32);
  const blink = isBlinking(now, seed);

  // Animated squash-and-stretch gelatin bounce!
  const phase = now * 0.011 + seed * 5.4;
  const sq = Math.sin(phase);
  const scaleX = 1 + sq * 0.16;
  const scaleY = 1 - sq * 0.14;

  ctx.save();
  try {
  ctx.translate(0, 4);
  ctx.scale(scaleX, scaleY);
  ctx.translate(0, -4);

  // Soft base shadow puddle
  ctx.globalAlpha = 0.28;
  outlinedEllipse(ctx, 0, 8, 11, 2.6, 0, cDeep, cDeep, 0);
  ctx.globalAlpha = 1;

  // Cute tiny slime-gel ears / crown droplets
  outlinedEllipse(ctx, -6, -8, 3, 3.2, -0.3, cMain);
  outlinedEllipse(ctx, 6, -8, 3, 3.2, 0.3, cMain);

  // Translucent layered gelatin dome body
  ctx.beginPath();
  ctx.moveTo(-11, 5);
  ctx.quadraticCurveTo(-12, -9, 0, -10);
  ctx.quadraticCurveTo(12, -9, 11, 5);
  ctx.quadraticCurveTo(11, 9, 0, 9);
  ctx.quadraticCurveTo(-11, 9, -11, 5);
  ctx.closePath();
  ctx.fillStyle = cMain;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Inner translucent brighter gel zone
  ctx.globalAlpha = 0.52;
  ctx.beginPath();
  ctx.ellipse(0, 0, 8.5, 6.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = cHi;
  ctx.fill();
  ctx.globalAlpha = 1;

  // Deep lower gelatin shadow rim
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = cDeep;
  ctx.fillRect(-8, 5, 16, 2.5);
  ctx.globalAlpha = 1;

  // Suspended floating inner crystal/heart core (lags slightly behind bounce!)
  const coreLag = Math.sin(phase - 0.7) * 2;
  ctx.globalAlpha = 0.75;
  outlinedPoly(
    ctx,
    [
      [0, -4 + coreLag],
      [3.5, 0 + coreLag],
      [0, 3.5 + coreLag],
      [-3.5, 0 + coreLag],
    ],
    '#ffffff',
    cDeep,
    0.9
  );
  // Suspended inner gelatin air bubbles
  outlinedEllipse(ctx, -6, 1 - coreLag * 0.6, 1.8, 1.8, 0, '#ffffff', cMain, 0.7);
  outlinedEllipse(ctx, 6.5, -2 + coreLag * 0.5, 1.3, 1.3, 0, '#ffffff', cMain, 0.7);
  ctx.globalAlpha = 1;

  // Glossy dual specular highlights (curved highlight + crisp dot!)
  rect(ctx, -7, -6, 4, 2, '#ffffff');
  rect(ctx, -8, -4, 2, 2, '#ffffff');
  rect(ctx, -5, -7, 2, 1, '#ffffff');
  rect(ctx, 5, -6, 2, 2, '#ffffff');

  // Expressive blinking pixel eyes + rosy cheeks
  drawCuteEye(ctx, -5, 0, 3, 4, '#0f172a', blink);
  drawCuteEye(ctx, 2, 0, 3, 4, '#0f172a', blink);
  rect(ctx, -8, 3, 3, 1, '#f472b6');
  rect(ctx, 5, 3, 3, 1, '#f472b6');
  rect(ctx, -1, 3, 2, 1, OUTLINE);
  } finally {
    ctx.restore();
  }
}

// 14. CHALK PIECE — Five-color rainbow classroom chalk sticks (五颜六色的粉笔头!)
//     Each summoned chalk picks a distinct pastel classroom chalk hue (pink/sky/yellow/mint/violet/orange/white),
//     leaving matching powdery colored chalk dust wakes — NEVER a sword!
const RAINBOW_CHALK_BOX = [
  '#f472b6', // Pastel Pink Chalk
  '#38bdf8', // Sky Blue Chalk
  '#facc15', // Sunshine Yellow Chalk
  '#4ade80', // Mint Green Chalk
  '#c084fc', // Lavender Chalk
  '#fb923c', // Coral Orange Chalk
  '#f8fafc', // Pure White Chalk
] as const;

function drawChalkPiece(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number, seed: number) {
  const chalkIdx = Math.abs(Math.floor(m.hueOffset)) % RAINBOW_CHALK_BOX.length;
  const cChalk = RAINBOW_CHALK_BOX[chalkIdx];
  const cDust2 = RAINBOW_CHALK_BOX[(chalkIdx + 2) % RAINBOW_CHALK_BOX.length];
  const cHi = shade(cChalk, 0.42);
  const cSh = shade(cChalk, -0.24);
  const isHeadteacher = m.weaponId === 'stuHeadteacherChalkPrismStaff';

  // Trailing colorful powdery chalk-dust clouds behind the flying chalk!
  for (let i = 0; i < 6; i++) {
    const a = now * 0.009 + seed * 4 + (i * Math.PI * 2) / 6;
    const rx = Math.cos(a) * 15 - 4;
    const ry = Math.sin(a) * 8;
    ctx.globalAlpha = 0.55 + 0.35 * Math.sin(a * 2);
    rect(ctx, rx - 1.5, ry - 1.5, i % 2 === 0 ? 3.5 : 2.5, i % 2 === 0 ? 3.5 : 2.5, i % 2 === 0 ? cChalk : cDust2);
  }
  ctx.globalAlpha = 1;

  // Pitch chalk cleanly along flight direction (like a teacher's pinpoint chalk toss!)
  const pitch = Math.sin(now * 0.015 + seed * 3) * 0.14;
  ctx.rotate(pitch);

  // Paper sleeve wrap around the tail of the chalk stick (classic colorful chalk wrapper!)
  bevelRect(ctx, -13, -5, 9, 10, '#f8fafc', OUTLINE);
  rect(ctx, -11, -4, 5, 8, cDust2);
  rect(ctx, -10, -2, 3, 4, '#ffffff');
  if (isHeadteacher) {
    // Golden honor rim for Headteacher's precision chalk!
    rect(ctx, -5, -6, 2, 12, '#facc15');
  }

  // Beveled cylindrical colorful classroom chalk body (3-tone shading)
  shadedBlock(ctx, -4, -4.5, 17, 9, cChalk, OUTLINE);
  rect(ctx, -3, -3.5, 15, 2.2, cHi);
  rect(ctx, -3, 2.2, 15, 1.4, cSh);

  // Slightly worn tapered powdery chalk writing tip at front!
  outlinedPoly(
    ctx,
    [
      [12, -4],
      [17, -2.5],
      [17, 2.5],
      [12, 4],
    ],
    cChalk
  );
  rect(ctx, 14.5, -2, 2.5, 4, '#ffffff');

  // Cute determined little pixel eyes on the chalk!
  rect(ctx, 2, -2, 2, 3, OUTLINE);
  rect(ctx, 2, -2, 1, 1, '#ffffff');
  rect(ctx, 6.5, -2, 2, 3, OUTLINE);
  rect(ctx, 6.5, -2, 1, 1, '#ffffff');

  // Powdery colored chalk burst puff right off the writing tip
  const puff = Math.sin(now * 0.028 + seed) * 1.8;
  ctx.globalAlpha = 0.85;
  rect(ctx, 17, -3 + puff, 2.5, 2.5, '#ffffff');
  rect(ctx, 18.5, 1 - puff, 2.5, 2.5, cChalk);
  ctx.globalAlpha = 1;
}

// 15. ERASER BUDDY — Detailed 2B red-and-blue rubber eraser with yellow paper wrapper band,
//     expressive blinking pixel eyes, bouncing squash-stretch hop!
function drawEraserBuddy(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number, seed: number) {
  const blink = isBlinking(now, seed);
  const hopPhase = now * 0.013 + seed * 5;
  const sq = Math.sin(hopPhase);
  const sx = 1 + sq * 0.13;
  const sy = 1 - sq * 0.12;
  const tilt = Math.cos(hopPhase * 0.5) * 0.15;

  ctx.save();
  try {
    ctx.rotate(tilt);
    ctx.scale(sx, sy);

    // Red/pink soft-rubber left half (beveled 3D block)
    bevelRect(ctx, -13, -7, 11, 14, '#fb7185', OUTLINE);
    rect(ctx, -12, -6, 9, 2, '#fecdd3');

    // Blue ink-rubber right half (beveled 3D block)
    bevelRect(ctx, 2, -7, 11, 14, '#3b82f6', OUTLINE);
    rect(ctx, 3, -6, 9, 2, '#93c5fd');

    // Iconic yellow paper sleeve wrapper band in the middle!
    bevelRect(ctx, -5, -8, 10, 16, '#facc15', OUTLINE);
    rect(ctx, -4, -7, 8, 2, '#fef9c3');
    rect(ctx, -4, 5, 8, 2, '#ca8a04');
    // Sleeve border stripes
    rect(ctx, -4, -5, 8, 1, '#ef4444');
    rect(ctx, -4, 4, 8, 1, '#2563eb');

    // Expressive blinking pixel eyes & happy smile on the paper wrapper!
    drawCuteEye(ctx, -4, -3, 3, 4, '#0f172a', blink);
    drawCuteEye(ctx, 1, -3, 3, 4, '#0f172a', blink);
    rect(ctx, -6, 1, 2, 1, '#fb7185');
    rect(ctx, 4, 1, 2, 1, '#fb7185');
    rect(ctx, -1, 1, 2, 1, OUTLINE);
  } finally {
    ctx.restore();
  }

  // Tiny bouncing rubber eraser crumbs beneath!
  const ct = (now * 0.006 + seed) % 1;
  ctx.globalAlpha = 1 - ct;
  rect(ctx, -8 - ct * 5, 8 + ct * 3, 2, 2, '#fda4af');
  rect(ctx, 6 + ct * 4, 9 + ct * 2, 2, 2, '#93c5fd');
  ctx.globalAlpha = 1;
}

// 16. PAPER CRANE — Multi-facet shaded origami crane: crisp folded triangles,
//     long slender neck & tail, angled origami wing-hinge flapping!
function drawPaperCrane(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number, seed: number) {
  const cAccent = m.colorA || '#f43f5e';
  const cPaper = m.colorB || '#f8fafc';
  const cMid = shade(cPaper, -0.11);
  const cShad = shade(cPaper, -0.25);

  // Angled origami wing-hinge beat!
  const flap = Math.sin(now * 0.0075 + seed * 4.4);
  const wingTipY = -12 + flap * 11;
  const backWingTipY = -14 + flap * 8;

  // Back folded origami wing (darker inner facet)
  outlinedPoly(
    ctx,
    [
      [-3, -2],
      [2, -2],
      [-6, backWingTipY],
    ],
    cShad
  );
  outlinedPoly(
    ctx,
    [
      [2, -2],
      [-6, backWingTipY],
      [5, backWingTipY + 4],
    ],
    cAccent,
    OUTLINE,
    1.2
  );

  // Long pointed folded tail spike angling upward behind
  outlinedPoly(
    ctx,
    [
      [-5, 2],
      [-16, -9],
      [-11, 3],
    ],
    cMid
  );
  outlinedPoly(
    ctx,
    [
      [-5, 2],
      [-16, -9],
      [-8, -1],
    ],
    cPaper,
    OUTLINE,
    1
  );

  // Multi-facet diamond folded body
  outlinedPoly(
    ctx,
    [
      [-7, 2],
      [0, -3],
      [7, 2],
      [0, 7],
    ],
    cPaper
  );
  // Lower shadow fold triangle
  outlinedPoly(
    ctx,
    [
      [-7, 2],
      [7, 2],
      [0, 7],
    ],
    cMid,
    OUTLINE,
    1.1
  );

  // Long slender folded neck + crisp crane head & pointed beak!
  outlinedPoly(
    ctx,
    [
      [5, 1],
      [11, -11],
      [14, -10],
      [9, 2],
    ],
    cPaper
  );
  outlinedPoly(
    ctx,
    [
      [11, -11],
      [17, -9],
      [13, -7.5],
    ],
    cAccent
  );
  // Crisp crease line on neck
  ctx.strokeStyle = cShad;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(7, 1);
  ctx.lineTo(12, -10);
  ctx.stroke();

  // Foreground geometric origami wing hinged along central crease!
  // Light catches the paper facet dynamically as wing angle shifts!
  const facetCol = flap < 0 ? cPaper : cMid;
  outlinedPoly(
    ctx,
    [
      [-5, 1],
      [6, 1],
      [-4, wingTipY],
    ],
    facetCol
  );
  // Secondary accent crease triangle on outer half of wing
  outlinedPoly(
    ctx,
    [
      [0, 1],
      [6, 1],
      [-4, wingTipY],
    ],
    flap < 0 ? cAccent : shade(cAccent, -0.18),
    OUTLINE,
    1.1
  );
  // Crisp paper highlight along hinge crease
  rect(ctx, -4, 0, 9, 1, '#ffffff');
}

// 17. PAPER JET — Sleek folded origami fighter jet: light/mid/shadow paper creases,
//     racing wing stripes, banking roll tilt & bright exhaust spark!
function drawPaperJet(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number, seed: number) {
  const cStripe = m.colorA || '#3b82f6';
  const cSpark = m.colorB || '#facc15';

  // Banking roll tilt (cyclic aerodynamic roll foreshortens upper & lower wings!)
  const roll = Math.sin(now * 0.007 + seed * 5.2);
  const topW = 10 - roll * 3.5;
  const botW = 10 + roll * 3.5;

  // Flickering bright exhaust spark at the jet tail!
  const flick = Math.floor(now / 55 + seed * 7) % 2 === 0;
  outlinedPoly(
    ctx,
    [
      [-11, -2],
      [-17 - (flick ? 4 : 1), 0],
      [-11, 2],
    ],
    cSpark,
    '#f97316',
    1.1
  );
  rect(ctx, -14, -1, 4, 2, '#ffffff');

  // Lower banked wing (shaded paper crease)
  outlinedPoly(
    ctx,
    [
      [16, 0],
      [-12, botW],
      [-8, 2],
    ],
    '#cbd5e1'
  );
  // Racing stripe on lower wing
  outlinedPoly(
    ctx,
    [
      [6, 1.5],
      [-10, botW * 0.72],
      [-9, botW * 0.52],
      [2, 1],
    ],
    shade(cStripe, -0.18),
    shade(cStripe, -0.18),
    0
  );

  // Shaded center keel / fuselage fold
  outlinedPoly(
    ctx,
    [
      [16, 0],
      [-10, 4],
      [-12, 0],
    ],
    '#94a3b8'
  );

  // Upper sunlit delta wing (brightest paper plane!)
  outlinedPoly(
    ctx,
    [
      [16, 0],
      [-12, -topW],
      [-9, -1],
    ],
    '#f8fafc'
  );
  // Bold racing stripe on upper wing!
  outlinedPoly(
    ctx,
    [
      [7, -1.2],
      [-10, -topW * 0.72],
      [-9, -topW * 0.48],
      [3, -0.8],
    ],
    cStripe,
    cStripe,
    0
  );

  // Crisp center spine ridge & glinting nose tip
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-11, 0);
  ctx.lineTo(16, 0);
  ctx.stroke();
  rect(ctx, 13, -1, 3, 2, '#ffffff');
}

// 18. COMPASS BLADE — Detailed steel drafting compass & geometry triangle:
//     top pivot hinge, adjusting wheel, sharp needle & graphite lead, precision spinning aura!
function drawCompassBlade(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number, seed: number) {
  const cAura = m.colorA || '#06b6d4';
  const cBrass = m.colorB || '#facc15';

  // Precision spinning geometry aura ring with degree ticks!
  const spin = now * 0.0045 + seed * 3;
  ctx.save();
  try {
    ctx.rotate(spin);
    ctx.strokeStyle = cAura;
    ctx.globalAlpha = 0.52;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 1, 14, 0, Math.PI * 1.45);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 1, 14, Math.PI * 1.65, Math.PI * 1.9);
    ctx.stroke();
    for (let t = 0; t < 4; t++) {
      const a = (t * Math.PI) / 2;
      rect(ctx, Math.cos(a) * 14 - 1, 1 + Math.sin(a) * 14 - 1, 2, 2, '#ffffff');
    }
  } finally {
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  // Translucent cyan drafting set-square triangle behind compass!
  ctx.save();
  try {
    ctx.globalAlpha = 0.5;
    outlinedPoly(
      ctx,
      [
        [-11, 9],
        [11, 9],
        [-11, -10],
      ],
      cAura,
      OUTLINE,
      1.2
    );
    ctx.globalAlpha = 1;
  } finally {
    ctx.restore();
  }

  // Subtle rhythmic compass leg spread pulse
  const spread = 6.5 + Math.sin(now * 0.01 + seed * 4) * 1.6;

  // Top knurled pivot handle & circular hinge joint
  shadedBlock(ctx, -2, -15, 4, 6, '#94a3b8', OUTLINE);
  outlinedEllipse(ctx, 0, -9, 4.2, 4.2, 0, '#cbd5e1', OUTLINE, 1.5);
  outlinedEllipse(ctx, 0, -9, 1.8, 1.8, 0, cBrass, OUTLINE, 0.9);

  // Left steel leg ending in glinting sharp needle point!
  outlinedPoly(
    ctx,
    [
      [-2.5, -7],
      [0, -7],
      [-spread + 1.5, 9],
      [-spread - 1.5, 9],
    ],
    '#cbd5e1'
  );
  // Sharp silver needle tip
  outlinedPoly(
    ctx,
    [
      [-spread - 1, 9],
      [-spread + 1, 9],
      [-spread - 0.5, 15],
    ],
    '#f8fafc',
    OUTLINE,
    1.1
  );

  // Right steel leg gripping a dark graphite lead!
  outlinedPoly(
    ctx,
    [
      [0, -7],
      [2.5, -7],
      [spread + 1.5, 8],
      [spread - 1.5, 8],
    ],
    '#94a3b8'
  );
  // Lead clamp & graphite tip
  rect(ctx, spread - 2, 6, 4, 3, cBrass);
  outlinedPoly(
    ctx,
    [
      [spread - 1.2, 9],
      [spread + 1.2, 9],
      [spread + 0.5, 15],
    ],
    '#334155',
    OUTLINE,
    1.1
  );

  // Threaded crossbar & brass adjusting wheel in the middle!
  rect(ctx, -spread * 0.7, 0, spread * 1.4, 2, OUTLINE);
  rect(ctx, -spread * 0.65, 0.5, spread * 1.3, 1, '#e2e8f0');
  bevelRect(ctx, -2.5, -2.5, 5, 6, cBrass, OUTLINE);
  rect(ctx, -1, -1, 2, 4, '#fef08a');
}

// 19. EXAM SHEET — Animated rippling exam paper with red '100' / 'A+' score stamp,
//     pencil checkmarks & golden honor sparkles!
function drawExamSheet(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number, seed: number) {
  const cGold = m.colorB || '#facc15';
  const wavePhase = now * 0.009 + seed * 4.5;

  // Draw rippling horizontal paper sheet as a smooth waved polygon!
  const w0 = Math.sin(wavePhase) * 2.2;
  const w1 = Math.sin(wavePhase + 1.1) * 2.4;
  const w2 = Math.sin(wavePhase + 2.2) * 2.6;
  const w3 = Math.sin(wavePhase + 3.3) * 2.8;

  outlinedPoly(
    ctx,
    [
      [-10 + w0, -13],
      [6 + w0, -13],
      [10 + w0, -9],
      [10 + w1, -2],
      [10 + w2, 6],
      [10 + w3, 13],
      [-10 + w3, 13],
      [-10 + w2, 6],
      [-10 + w1, -2],
    ],
    '#fefce8'
  );

  // Folded top-right dog-ear corner!
  outlinedPoly(
    ctx,
    [
      [6 + w0, -13],
      [6 + w0, -9],
      [10 + w0, -9],
    ],
    '#e2e8f0',
    OUTLINE,
    1.1
  );

  // Crisp ruled notebook lines rippling with the sheet
  rect(ctx, -7 + w1, -1, 14, 1, '#93c5fd');
  rect(ctx, -7 + w2, 3, 14, 1, '#93c5fd');
  rect(ctx, -7 + w2, 7, 11, 1, '#93c5fd');
  rect(ctx, -7 + w3, 10, 9, 1, '#cbd5e1');

  // Bold crimson pixel '100' score stamp + double underline!
  const sx = Math.round(-7 + w0);
  // '1'
  rect(ctx, sx, -10, 2, 6, '#ef4444');
  // '0'
  rect(ctx, sx + 3, -10, 4, 6, '#ef4444');
  rect(ctx, sx + 4, -9, 2, 4, '#fefce8');
  // '0'
  rect(ctx, sx + 8, -10, 4, 6, '#ef4444');
  rect(ctx, sx + 9, -9, 2, 4, '#fefce8');
  // Double red honor underline
  rect(ctx, sx, -3, 12, 1, '#dc2626');

  // Red pencil checkmarks along the lines!
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(4 + w1, 0);
  ctx.lineTo(5.5 + w1, 2);
  ctx.lineTo(8.5 + w1, -1.5);
  ctx.moveTo(4 + w2, 5);
  ctx.lineTo(5.5 + w2, 7);
  ctx.lineTo(8.5 + w2, 3.5);
  ctx.stroke();

  // Orbiting golden honor sparkles!
  const sp = now * 0.006 + seed * 6;
  drawSparkle(ctx, Math.cos(sp) * 14, Math.sin(sp) * 13, 2, cGold);
  drawSparkle(ctx, Math.cos(sp + 2.4) * 13, Math.sin(sp + 2.4) * 12, 2, '#ffffff');
}

// 20. CHEM FLASK — Detailed glass Erlenmeyer flask: cork stopper, glass neck reflection,
//     sloshing glowing liquid level inside, rising animated bubbles & cute lab-spirit eyes!
function drawChemFlask(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number, seed: number) {
  const cLiq = m.colorA || '#22c55e';
  const cGlow = m.colorB || shade(cLiq, 0.36);
  const cDeep = shade(cLiq, -0.28);
  const blink = isBlinking(now, seed);

  const tilt = Math.sin(now * 0.007 + seed * 4) * 0.2;
  const slosh = -tilt * 8;
  const corkPop = Math.max(0, Math.sin(now * 0.015 + seed * 3)) * 1.4;

  ctx.save();
  try {
  ctx.rotate(tilt);

  // Conical glass Erlenmeyer flask body (translucent icy tint)
  outlinedPoly(
    ctx,
    [
      [-3.5, -10],
      [3.5, -10],
      [4, -3],
      [11, 9],
      [9, 12],
      [-9, 12],
      [-11, 9],
      [-4, -3],
    ],
    '#e0f2fe',
    OUTLINE,
    1.8
  );

  // Sloshing glowing liquid filling lower 60% of the flask!
  outlinedPoly(
    ctx,
    [
      [-6.5, 1 + slosh * 0.6],
      [6.5, 1 - slosh * 0.6],
      [9.5, 9],
      [8, 10.8],
      [-8, 10.8],
      [-9.5, 9],
    ],
    cLiq,
    cDeep,
    0.8
  );
  // Bright glowing surface meniscus
  ctx.strokeStyle = cGlow;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-6, 1.5 + slosh * 0.6);
  ctx.lineTo(6, 1.5 - slosh * 0.6);
  ctx.stroke();

  // Rising animated laboratory bubbles inside the flask!
  for (let b = 0; b < 3; b++) {
    const bt = (now * 0.0025 + seed + b * 0.33) % 1;
    const bx = (b - 1) * 3.5 + Math.sin(bt * 8 + b) * 1.2;
    const by = 9 - bt * 15;
    if (by > -7) {
      outlinedEllipse(ctx, bx, by, 1.5, 1.5, 0, '#ffffff', cGlow, 0.7);
    }
  }

  // Cute lab-spirit eyes peering through the reagent!
  drawCuteEye(ctx, -4.5, 4, 3, 3, '#0f172a', blink);
  drawCuteEye(ctx, 1.5, 4, 3, 3, '#0f172a', blink);
  rect(ctx, -1, 7, 2, 1, '#ffffff');

  // Glass flared lip rim + bobbing brown cork stopper
  bevelRect(ctx, -5, -12, 10, 3, '#bae6fd', OUTLINE);
  bevelRect(ctx, -3.5, -16 - corkPop, 7, 5, '#b45309', OUTLINE);
  rect(ctx, -2, -15 - corkPop, 2, 3, '#d97706');

  // Crisp vertical white glass reflection streaks
  rect(ctx, -2.5, -9, 1.5, 5, '#ffffff');
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-4, -2);
  ctx.lineTo(-8.5, 8);
  ctx.stroke();
  } finally {
    ctx.restore();
  }
}

// 21. MUSIC NOTE — Bouncing beamed golden/neon eighth-note spirit with rhythmic
//     scale-pulse & trailing treble-clef sparkles!
function drawMusicNote(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number, seed: number) {
  const cMain = m.colorA || '#facc15';
  const cHi = m.colorB || '#fef9c3';
  const cNeon = '#f472b6';

  // Rhythmic beat scale-pulse!
  const beat = Math.abs(Math.sin(now * 0.011 + seed * 5));
  const sc = 0.94 + Math.pow(beat, 3) * 0.16;
  const rock = Math.sin(now * 0.008 + seed * 3) * 0.14;

  ctx.save();
  try {
  ctx.rotate(rock);
  ctx.scale(sc, sc);

  // Two vertical stems
  shadedBlock(ctx, -4, -10, 4, 17, cMain, OUTLINE);
  shadedBlock(ctx, 7, -13, 4, 17, cMain, OUTLINE);

  // Thick angled beveled top beam connecting both eighth notes!
  outlinedPoly(
    ctx,
    [
      [-4, -11],
      [11, -15],
      [11, -9],
      [-4, -5],
    ],
    cMain
  );
  // Neon melody stripe across the beam
  outlinedPoly(
    ctx,
    [
      [-2.5, -9.5],
      [9.5, -12.8],
      [9.5, -10.8],
      [-2.5, -7.5],
    ],
    cNeon,
    cNeon,
    0
  );
  rect(ctx, -2, -10, 10, 1, '#ffffff');

  // Left & right tilted oval noteheads with glossy shine
  outlinedEllipse(ctx, -6.5, 6.5, 5.2, 4.0, -0.32, cMain);
  rect(ctx, -9, 4.5, 3, 2, cHi);
  rect(ctx, -9, 4.5, 1, 1, '#ffffff');

  outlinedEllipse(ctx, 4.5, 3.5, 5.2, 4.0, -0.32, cMain);
  rect(ctx, 2, 1.5, 3, 2, cHi);
  rect(ctx, 2, 1.5, 1, 1, '#ffffff');

  // Cute cheerful winking eyes on the twin noteheads!
  rect(ctx, -7, 6, 2, 2, OUTLINE);
  rect(ctx, -7, 6, 1, 1, '#ffffff');
  rect(ctx, 4, 3, 2, 2, OUTLINE);
  rect(ctx, 4, 3, 1, 1, '#ffffff');
  } finally {
    ctx.restore();
  }

  // Orbiting sound-wave sparkles
  const ang = now * 0.009 + seed * 4;
  drawSparkle(ctx, Math.cos(ang) * 14, Math.sin(ang) * 12, 2, cNeon);
  drawSparkle(ctx, Math.cos(ang + Math.PI) * 14, Math.sin(ang + Math.PI) * 11, 2, cHi);
}

// 22. ATOM DRONE — High-res Bohr atom / physics drone: 3 tilted elliptical orbital
//     rings, smoothly orbiting glowing electrons & pulsing plasma nucleus!
function drawAtomDrone(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number, seed: number) {
  const cCore = m.colorA || '#38bdf8';
  const cRing = m.colorB || '#a855f7';
  const cElec = '#fef08a';

  const pulse = 1 + Math.sin(now * 0.014 + seed * 4) * 0.14;
  const tilts = [0, Math.PI / 3, -Math.PI / 3];

  // 3 tilted elliptical orbital rings
  for (let i = 0; i < 3; i++) {
    ctx.save();
    try {
      ctx.rotate(tilts[i] + now * 0.0008);
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, 15.5, 6.0, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = i === 1 ? cCore : cRing;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 15.5, 6.0, 0, 0, Math.PI * 2);
      ctx.stroke();
    } finally {
      ctx.restore();
    }
  }

  // Pulsing multi-nucleon plasma nucleus at center
  ctx.save();
  try {
    ctx.scale(pulse, pulse);
    outlinedEllipse(ctx, -2, -1.5, 3.6, 3.6, 0, cCore, OUTLINE, 1.3);
    outlinedEllipse(ctx, 2, 1.5, 3.4, 3.4, 0, cRing, OUTLINE, 1.3);
    outlinedEllipse(ctx, 1.8, -1.8, 3.0, 3.0, 0, shade(cCore, 0.3), OUTLINE, 1.2);
    outlinedEllipse(ctx, -1.6, 1.8, 2.8, 2.8, 0, '#f472b6', OUTLINE, 1.2);
    rect(ctx, -1.5, -1.5, 3, 3, '#ffffff');
  } finally {
    ctx.restore();
  }

  // 3 smoothly orbiting glowing electrons along the 3 tilted ellipses!
  for (let i = 0; i < 3; i++) {
    const rot = tilts[i] + now * 0.0008;
    const t = now * (0.0075 + i * 0.0014) + seed * 4 + (i * Math.PI * 2) / 3;
    const lx = Math.cos(t) * 15.5;
    const ly = Math.sin(t) * 6.0;
    const ex = lx * Math.cos(rot) - ly * Math.sin(rot);
    const ey = lx * Math.sin(rot) + ly * Math.cos(rot);

    // Electron trail dot
    const pt = t - 0.35;
    const plx = Math.cos(pt) * 15.5;
    const ply = Math.sin(pt) * 6.0;
    const pex = plx * Math.cos(rot) - ply * Math.sin(rot);
    const pey = plx * Math.sin(rot) + ply * Math.cos(rot);
    ctx.globalAlpha = 0.55;
    rect(ctx, pex - 1, pey - 1, 2, 2, cElec);
    ctx.globalAlpha = 1;

    outlinedEllipse(ctx, ex, ey, 2.7, 2.7, 0, cElec, OUTLINE, 1.1);
    rect(ctx, ex - 0.8, ey - 0.8, 1.5, 1.5, '#ffffff');
  }
}

// 23. BOBA CUP — Cute sealed milk-tea cup: tilted thick straw, glossy cup highlights,
//     bouncing dark tapioca pearls at bottom & smiling eyes!
function drawBobaCup(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number, seed: number) {
  const cTea = m.colorA || '#d97706';
  const cFoam = m.colorB || '#fef3c7';
  const cTeaSh = shade(cTea, -0.25);
  const blink = isBlinking(now, seed);

  const bobTilt = Math.sin(now * 0.008 + seed * 4) * 0.14;
  ctx.save();
  try {
  ctx.rotate(bobTilt);

  // Thick tilted striped boba straw poking out the sealed top!
  outlinedPoly(
    ctx,
    [
      [1, -7],
      [5, -7],
      [8, -17],
      [4, -17],
    ],
    '#ec4899'
  );
  rect(ctx, 4, -15, 3, 2, '#ffffff');
  rect(ctx, 3, -11, 3, 2, '#ffffff');

  // Tapered clear plastic milk-tea cup body
  outlinedPoly(
    ctx,
    [
      [-9, -6],
      [9, -6],
      [7, 11],
      [-7, 11],
    ],
    cTea
  );
  // Creamy milk-foam top layer
  outlinedPoly(
    ctx,
    [
      [-8, -5],
      [8, -5],
      [7.5, -1],
      [-7.5, -1],
    ],
    cFoam,
    cFoam,
    0
  );
  // Subtle shaded tea bottom
  rect(ctx, -6, 7, 12, 3, cTeaSh);

  // 5 bouncing dark glossy tapioca pearls at the bottom of the cup!
  const pearls = [-4.5, -2.2, 0.2, 2.6, 4.8];
  for (let i = 0; i < pearls.length; i++) {
    const bounce = Math.abs(Math.sin(now * 0.012 + seed * 5 + i * 1.1)) * 1.8;
    const px = pearls[i];
    const py = 8.4 - (i % 2 === 0 ? 0 : 1.5) - bounce;
    outlinedEllipse(ctx, px, py, 1.8, 1.8, 0, '#1e1b4b', OUTLINE, 0.8);
    rect(ctx, px - 0.8, py - 0.8, 1, 1, '#cbd5e1');
  }

  // Sealed cup lid rim (beveled white/pink lid)
  bevelRect(ctx, -11, -9, 22, 4, '#f8fafc', OUTLINE);
  rect(ctx, -9, -8, 18, 1, '#f472b6');

  // Vertical glossy plastic cup reflection streak
  rect(ctx, -7, -4, 2, 11, '#ffffff');

  // Smiling kawaii face + rosy cheeks!
  drawCuteEye(ctx, -4.5, 0, 3, 3, '#0f172a', blink);
  drawCuteEye(ctx, 1.5, 0, 3, 3, '#0f172a', blink);
  rect(ctx, -7, 3, 2, 1, '#fb7185');
  rect(ctx, 5, 3, 2, 1, '#fb7185');
  // Happy tiny U smile
  rect(ctx, -1, 3, 2, 1, OUTLINE);
  } finally {
    ctx.restore();
  }
}

// 24. MINI UFO — Detailed retro pixel flying saucer: domed glass cockpit with cute
//     alien silhouette, metallic rim with chasing lights & shimmering tractor beam!
function drawMiniUFO(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number, seed: number) {
  const cAlien = m.colorA || '#4ade80';
  const cBeam = m.colorB || '#38bdf8';

  const hoverTilt = Math.sin(now * 0.006 + seed * 5) * 0.1;
  ctx.save();
  try {
  ctx.rotate(hoverTilt);

  // Shimmering translucent conical tractor beam underneath!
  const beamPulse = 0.25 + 0.15 * Math.sin(now * 0.018 + seed);
  ctx.globalAlpha = beamPulse;
  outlinedPoly(
    ctx,
    [
      [-6, 5],
      [6, 5],
      [11, 16],
      [-11, 16],
    ],
    cBeam,
    cBeam,
    0
  );
  // Rising tractor-beam scan rings
  const scanT = (now * 0.004 + seed) % 1;
  const scanY = 15 - scanT * 9;
  const scanW = 5 + (1 - scanT) * 4;
  ctx.globalAlpha = 0.65 * (1 - scanT);
  rect(ctx, -scanW, scanY, scanW * 2, 1.5, '#ffffff');
  ctx.globalAlpha = 1;

  // Transparent domed glass cockpit (drawn behind hull rim)
  outlinedEllipse(ctx, 0, -4, 8.5, 7.2, 0, '#bae6fd', OUTLINE, 1.6);

  // Cute alien silhouette waving inside the glass dome!
  outlinedEllipse(ctx, 0, -5, 4.2, 4.0, 0, cAlien, OUTLINE, 1.1);
  // Big glossy alien eyes
  rect(ctx, -2.8, -6, 2, 2.5, OUTLINE);
  rect(ctx, -2.5, -6, 1, 1, '#ffffff');
  rect(ctx, 0.8, -6, 2, 2.5, OUTLINE);
  rect(ctx, 1.1, -6, 1, 1, '#ffffff');
  // Little alien antenna bobbing inside dome
  rect(ctx, -0.5, -10, 1, 2, cAlien);
  rect(ctx, -1, -11, 2, 1, '#fef08a');

  // Curved glass dome reflection highlight
  ctx.globalAlpha = 0.78;
  rect(ctx, -6, -8, 3, 2, '#ffffff');
  rect(ctx, -7, -6, 2, 2, '#ffffff');
  ctx.globalAlpha = 1;

  // Lower metallic saucer belly + landing pods
  outlinedEllipse(ctx, 0, 3, 11, 4.5, 0, '#475569', OUTLINE, 1.5);
  rect(ctx, -8, 5, 3, 2, '#cbd5e1');
  rect(ctx, 5, 5, 3, 2, '#cbd5e1');

  // Wide beveled metallic flying saucer rim!
  outlinedEllipse(ctx, 0, 0.5, 16.5, 5.2, 0, '#94a3b8', OUTLINE, 1.8);
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.ellipse(0, -0.5, 13.5, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // 5 chasing neon rim lights sequencing around the saucer!
  const activeIdx = Math.floor(now / 95 + seed * 5) % 5;
  const lightXs = [-12, -6, 0, 6, 12];
  const lightCols = ['#ef4444', '#facc15', '#4ade80', '#38bdf8', '#f472b6'];
  for (let i = 0; i < 5; i++) {
    const isLit = i === activeIdx || (i + 2) % 5 === activeIdx;
    const lx = lightXs[i];
    const ly = 0.5 + (Math.abs(i - 2) === 2 ? -0.5 : 0.8);
    rect(ctx, lx - 1.5, ly - 1.5, 3, 3, OUTLINE);
    rect(ctx, lx - 1, ly - 1, 2, 2, isLit ? lightCols[i] : '#334155');
    if (isLit) rect(ctx, lx - 1, ly - 1, 1, 1, '#ffffff');
  }
  } finally {
    ctx.restore();
  }
}

// 25. CLOCK GEAR — High-res steampunk brass clockwork sentinel: interlocking
//     counter-rotating outer & inner cog teeth, ruby core & ticking hands!
function drawClockGear(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number, seed: number) {
  const cBrass = m.colorA || '#d97706';
  const cGold = m.colorB || '#fde047';
  const cBronze = shade(cBrass, -0.34);

  const outerRot = now * 0.0022 + seed * 4;
  const innerRot = -now * 0.0044 + seed * 2;

  // Outer 8-tooth rotating steampunk brass gear!
  ctx.save();
  try {
    ctx.rotate(outerRot);
    for (let i = 0; i < 8; i++) {
      ctx.save();
      try {
        ctx.rotate((i * Math.PI) / 4);
        bevelRect(ctx, -3, -16, 6, 5, cBrass, OUTLINE);
      } finally {
        ctx.restore();
      }
    }
    outlinedEllipse(ctx, 0, 0, 12.2, 12.2, 0, cBrass, OUTLINE, 1.8);
    outlinedEllipse(ctx, 0, 0, 9.6, 9.6, 0, cBronze, OUTLINE, 1.2);
  } finally {
    ctx.restore();
  }

  // Counter-rotating inner bronze cog ring!
  ctx.save();
  try {
    ctx.rotate(innerRot);
    for (let i = 0; i < 6; i++) {
      ctx.save();
      try {
        ctx.rotate((i * Math.PI) / 3);
        rect(ctx, -1.5, -10, 3, 3, cGold);
      } finally {
        ctx.restore();
      }
    }
  } finally {
    ctx.restore();
  }

  // Ivory steampunk clock dial face
  outlinedEllipse(ctx, 0, 0, 7.8, 7.8, 0, '#fefce8', OUTLINE, 1.4);
  // 12-3-6-9 dial tick marks
  rect(ctx, -0.5, -7, 1, 2, OUTLINE);
  rect(ctx, -0.5, 5, 1, 2, OUTLINE);
  rect(ctx, -7, -0.5, 2, 1, OUTLINE);
  rect(ctx, 5, -0.5, 2, 1, OUTLINE);

  // Ticking steampunk clock hands (quantized tick for crisp mechanical feel!)
  const tickSec = Math.floor(now / 180) * (Math.PI / 6);
  const hourAng = now * 0.0007 + seed * 2;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(hourAng) * 4.5, Math.sin(hourAng) * 4.5);
  ctx.stroke();

  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(tickSec) * 6.5, Math.sin(tickSec) * 6.5);
  ctx.stroke();

  // Faceted glowing ruby core at the hub!
  outlinedEllipse(ctx, 0, 0, 2.8, 2.8, 0, '#e11d48', OUTLINE, 1.1);
  rect(ctx, -1, -1, 1.5, 1.5, '#fda4af');
  rect(ctx, -1, -1, 1, 1, '#ffffff');
}

// 26. FRUIT SPRITE — High-res bouncy fruit spirit: leafy green crown,
//     seeded rind texture, glossy shine & cheerful pixel face!
function drawFruitSprite(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number, seed: number) {
  const cFruit = m.colorA || '#fb7185';
  const cHi = m.colorB || shade(cFruit, 0.34);
  const cSh = shade(cFruit, -0.26);
  const blink = isBlinking(now, seed);

  const hop = Math.sin(now * 0.012 + seed * 5.2);
  const sx = 1 + hop * 0.12;
  const sy = 1 - hop * 0.11;
  const leafWig = Math.sin(now * 0.018 + seed * 3) * 0.2;

  ctx.save();
  try {
  ctx.scale(sx, sy);

  // Plump organic fruit body with 3-tone shading
  outlinedEllipse(ctx, 0, 2, 10.5, 9.6, 0, cFruit, OUTLINE, 1.8);
  // Lower ripe shadow arc
  ctx.fillStyle = cSh;
  ctx.beginPath();
  ctx.ellipse(0, 7.2, 7.6, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Upper sunlit highlight zone
  ctx.fillStyle = cHi;
  ctx.beginPath();
  ctx.ellipse(-2, -2, 6.2, 4.2, -0.25, 0, Math.PI * 2);
  ctx.fill();

  // Seeded rind texture (neat staggered cream/gold seed pips!)
  const seeds: ReadonlyArray<readonly [number, number]> = [
    [-7, 0],
    [7, 0],
    [-6, 5],
    [6, 5],
    [-3, 8],
    [3, 8],
    [0, -4],
  ];
  for (const [sx0, sy0] of seeds) {
    rect(ctx, sx0, sy0, 1.5, 2, '#fef08a');
  }

  // Glossy orchard shine highlight!
  rect(ctx, -7, -4, 3, 2, '#ffffff');
  rect(ctx, -8, -2, 2, 2, '#ffffff');

  // Wiggling twin leafy green crown + curved stem atop the head!
  ctx.save();
  try {
    ctx.translate(0, -7.5);
    ctx.rotate(leafWig);
    // Curved brown stem
    rect(ctx, -1, -5, 2, 5, '#78350f');
    // Left & right crisp shaded leaves
    outlinedPoly(
      ctx,
      [
        [0, -1],
        [-7, -5],
        [-9, -1],
        [-4, 1],
      ],
      '#22c55e',
      OUTLINE,
      1.3
    );
    rect(ctx, -6, -3, 3, 1, '#86efac');
    outlinedPoly(
      ctx,
      [
        [0, -1],
        [7, -5],
        [9, -1],
        [4, 1],
      ],
      '#16a34a',
      OUTLINE,
      1.3
    );
    rect(ctx, 3, -3, 3, 1, '#4ade80');
  } finally {
    ctx.restore();
  }

  // Cheerful smiling pixel face + rosy cheeks!
  drawCuteEye(ctx, -4.5, 0, 3, 3, '#0f172a', blink);
  drawCuteEye(ctx, 1.5, 0, 3, 3, '#0f172a', blink);
  rect(ctx, -7.5, 3, 2.5, 1.5, '#fecdd3');
  rect(ctx, 5, 3, 2.5, 1.5, '#fecdd3');
  // Cheerful happy smile
  rect(ctx, -2, 3.5, 4, 1, OUTLINE);
  rect(ctx, -1, 4.5, 2, 1, '#fecdd3');
  } finally {
    ctx.restore();
  }
}

// =============================================================================
// MASTER DISPATCHER
// =============================================================================

export function drawHighResMinion(
  ctx: CanvasRenderingContext2D,
  skin: MinionSpeciesSkin,
  m: MinionEntity,
  now: number
): boolean {
  if (skin === 'default') return false;

  ctx.save();
  try {
  // 1. Species-tailored world-space motion trail
  drawSpeciesTrail(ctx, skin, m, now);

  // 1b. Multi-segment dragon trailing bodies for bespoke Dragon staves (2..10 segments!)
  if (m.kind === 'stardustDragon' && m.segments && m.segments.length > 1) {
    const segs = m.segments;
    if (skin === 'moleculeChain') {
      // Bonded glowing multi-atom chemical polymer chain (C/O/H/N atoms linked by covalent struts!)
      const atomCols = ['#22d3ee', '#facc15', '#f472b6', '#4ade80', '#c084fc', '#fb923c'];
      ctx.save();
      try {
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let i = 0; i < segs.length; i++) {
          if (i === 0) ctx.moveTo(segs[i].x, segs[i].y);
          else ctx.lineTo(segs[i].x, segs[i].y);
        }
        ctx.stroke();
        for (let i = segs.length - 1; i >= 1; i--) {
          const s = segs[i];
          const r = i === segs.length - 1 ? 5.5 : 7;
          const col = atomCols[i % atomCols.length];
          ctx.fillStyle = OUTLINE;
          ctx.beginPath();
          ctx.arc(s.x, s.y, r + 1.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
          ctx.fill();
          rect(ctx, s.x - r * 0.45, s.y - r * 0.45, 2.5, 2.5, '#ffffff');
        }
      } finally {
        ctx.restore();
      }
    } else if (skin === 'globeMinion') {
      // Trailing pixel solar-system planets & Saturn rings orbiting behind the Earth Globe head!
      const planetCols = ['#f97316', '#facc15', '#38bdf8', '#e879f9', '#cbd5e1', '#fb7185'];
      ctx.save();
      try {
        for (let i = segs.length - 1; i >= 1; i--) {
          const s = segs[i];
          const r = i % 3 === 0 ? 7.5 : 5.5;
          const col = planetCols[i % planetCols.length];
          ctx.fillStyle = OUTLINE;
          ctx.beginPath();
          ctx.arc(s.x, s.y, r + 1.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
          ctx.fill();
          rect(ctx, s.x - r * 0.4, s.y - r * 0.4, 2, 2, '#ffffff');
          if (i % 3 === 0) {
            ctx.strokeStyle = '#fef08a';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.ellipse(s.x, s.y, r + 4.5, 3, -0.35, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      } finally {
        ctx.restore();
      }
    } else if (skin === 'phoenix') {
      // Blazing multi-segment golden-crimson phoenix tail plume!
      ctx.save();
      try {
        for (let i = segs.length - 1; i >= 1; i--) {
          const s = segs[i];
          const t = 1 - i / segs.length;
          const r = 4 + t * 5.5;
          ctx.fillStyle = i % 2 === 0 ? '#f97316' : '#ef4444';
          ctx.globalAlpha = 0.85;
          ctx.beginPath();
          ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(s.x, s.y, r * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } finally {
        ctx.restore();
      }
    }
  }

  // 2. Position at minion center & apply facing/banking orientation
  ctx.globalAlpha = 1;
  ctx.translate(Math.round(m.x), Math.round(m.y));

  const seed = m.hueOffset || 0;
  const facingLeft = m.vx < -0.35 || (Math.abs(m.vx) <= 0.35 && Math.cos(m.angle) < 0);
  const fp = getMinionFlightParams(skin);

  // Velocity-responsive subtle banking tilt (m.vx is in px/frame, typically -8..+8!)
  const speedBank = Math.max(-1, Math.min(1, m.vx / 6.5)) * fp.bankTilt;

  // Directional projectile-like species rotate along velocity angle directly
  if (
    skin === 'paperJet' ||
    skin === 'chalkPiece' ||
    skin === 'pencilMinion' ||
    skin === 'scissorMinion' ||
    skin === 'flyingBroom'
  ) {
    ctx.rotate(m.angle);
    if (Math.cos(m.angle) < 0) ctx.scale(1, -1);
  } else if (
    skin === 'owl' ||
    skin === 'bat' ||
    skin === 'butterfly' ||
    skin === 'slime' ||
    skin === 'eraserBuddy' ||
    skin === 'compassBlade' ||
    skin === 'examSheet' ||
    skin === 'chemFlask' ||
    skin === 'musicNote' ||
    skin === 'atomDrone' ||
    skin === 'bobaCup' ||
    skin === 'miniUFO' ||
    skin === 'clockGear' ||
    skin === 'fruitSprite' ||
    skin === 'basketballSprite' ||
    skin === 'bowlingSprite' ||
    skin === 'yoyoSprite' ||
    skin === 'pinwheelSprite' ||
    skin === 'gachaCapsule' ||
    skin === 'umbrellaSprite' ||
    skin === 'shellChakram' ||
    skin === 'radioCloud' ||
    skin === 'paperLantern' ||
    skin === 'moleculeChain' ||
    skin === 'globeMinion'
  ) {
    // Front/3/4-facing symmetrical models bank cleanly without flipping text/asymmetry
    ctx.rotate(speedBank);
  } else {
    // Side-profile creatures flip horizontally toward facing direction + bank into turns
    ctx.rotate(speedBank);
    if (facingLeft) ctx.scale(-1, 1);
  }

  switch (skin) {
    case 'finch':
      drawFinch(ctx, m, now, seed);
      break;
    case 'owl':
      drawOwl(ctx, m, now, seed);
      break;
    case 'phoenix':
      drawPhoenix(ctx, m, now, seed);
      break;
    case 'hummingbird':
      drawHummingbird(ctx, m, now, seed);
      break;
    case 'bat':
      drawBat(ctx, m, now, seed);
      break;
    case 'butterfly':
      drawButterfly(ctx, m, now, seed);
      break;
    case 'bee':
      drawBee(ctx, m, now, seed);
      break;
    case 'penguin':
      drawPenguin(ctx, m, now, seed);
      break;
    case 'rubberDuck':
      drawRubberDuck(ctx, m, now, seed);
      break;
    case 'corgiPup':
      drawCorgiPup(ctx, m, now, seed);
      break;
    case 'catSpirit':
      drawCatSpirit(ctx, m, now, seed);
      break;
    case 'foxSpirit':
      drawFoxSpirit(ctx, m, now, seed);
      break;
    case 'slime':
      drawSlime(ctx, m, now, seed);
      break;
    case 'chalkPiece':
      drawChalkPiece(ctx, m, now, seed);
      break;
    case 'eraserBuddy':
      drawEraserBuddy(ctx, m, now, seed);
      break;
    case 'paperCrane':
      drawPaperCrane(ctx, m, now, seed);
      break;
    case 'paperJet':
      drawPaperJet(ctx, m, now, seed);
      break;
    case 'compassBlade':
      drawCompassBlade(ctx, m, now, seed);
      break;
    case 'examSheet':
      drawExamSheet(ctx, m, now, seed);
      break;
    case 'chemFlask':
      drawChemFlask(ctx, m, now, seed);
      break;
    case 'musicNote':
      drawMusicNote(ctx, m, now, seed);
      break;
    case 'atomDrone':
      drawAtomDrone(ctx, m, now, seed);
      break;
    case 'bobaCup':
      drawBobaCup(ctx, m, now, seed);
      break;
    case 'miniUFO':
      drawMiniUFO(ctx, m, now, seed);
      break;
    case 'clockGear':
      drawClockGear(ctx, m, now, seed);
      break;
    case 'fruitSprite':
      drawFruitSprite(ctx, m, now, seed);
      break;
    case 'bunnySprite': {
      // Adorable long-eared hopping bunny with twitching ears & fluffy tail!
      const cA = m.colorA || '#e0f2fe';
      const cB = m.colorB || '#f472b6';
      const hop = Math.sin(now * 0.015 + seed * 4) * 2;
      ctx.translate(0, hop);
      // Tall pixel bunny ears
      bevelRect(ctx, -5, -17, 4, 10, cA, OUTLINE);
      bevelRect(ctx, 2, -16, 4, 9, cA, OUTLINE);
      rect(ctx, -4, -15, 2, 7, '#fda4af');
      rect(ctx, 3, -14, 2, 6, '#fda4af');
      // Round fluffy body + cottontail
      bevelRect(ctx, -11, -1, 5, 5, '#ffffff', OUTLINE);
      bevelRect(ctx, -8, -8, 17, 15, cA, OUTLINE);
      rect(ctx, -5, -4, 11, 9, '#ffffff');
      rect(ctx, 2, -5, 2, 3, OUTLINE);
      rect(ctx, 6, -5, 2, 3, OUTLINE);
      rect(ctx, 4, -2, 2, 1.5, cB);
      break;
    }
    case 'bearPlush': {
      // Round fuzzy teddy bear / totoro spirit with round ears & belly patch!
      const cA = m.colorA || '#d97706';
      const cB = m.colorB || '#fef3c7';
      bevelRect(ctx, -9, -13, 6, 6, cA, OUTLINE);
      bevelRect(ctx, 3, -13, 6, 6, cA, OUTLINE);
      rect(ctx, -7, -11, 2, 2, '#fda4af');
      rect(ctx, 5, -11, 2, 2, '#fda4af');
      bevelRect(ctx, -10, -9, 20, 18, cA, OUTLINE);
      rect(ctx, -6, -1, 12, 8, cB);
      rect(ctx, -4, -5, 2, 3, OUTLINE);
      rect(ctx, 3, -5, 2, 3, OUTLINE);
      rect(ctx, -2, -2, 4, 2, OUTLINE);
      break;
    }
    case 'basketballSprite': {
      // Bouncing glossy orange basketball with black ribbed seams!
      const sq = Math.sin(now * 0.016 + seed * 3) * 0.12;
      ctx.scale(1 + sq, 1 - sq);
      ctx.rotate(now * 0.012);
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(10, 0);
      ctx.moveTo(0, -10);
      ctx.lineTo(0, 10);
      ctx.arc(-8, 0, 7, -1.1, 1.1);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(8, 0, 7, Math.PI - 1.1, Math.PI + 1.1);
      ctx.stroke();
      rect(ctx, -5, -6, 3, 2, '#fed7aa');
      break;
    }
    case 'bowlingSprite': {
      // Heavy glossy 3-hole bowling ball rolling fast!
      ctx.rotate(now * 0.014);
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = m.colorA || '#1e1b4b';
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      rect(ctx, -6, -6, 4, 3, '#ffffff');
      rect(ctx, 1, -3, 2.5, 2.5, OUTLINE);
      rect(ctx, 5, 0, 2.5, 2.5, OUTLINE);
      rect(ctx, 1, 3, 2.5, 2.5, OUTLINE);
      break;
    }
    case 'yoyoSprite': {
      // Whirling glowing yo-yo disc with starburst spokes!
      ctx.rotate(now * 0.03);
      ctx.fillStyle = m.colorA || '#38bdf8';
      ctx.globalAlpha = 0.3;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      bevelRect(ctx, -10, -10, 20, 20, m.colorA || '#38bdf8', OUTLINE);
      rect(ctx, -7, -7, 14, 14, m.colorB || '#facc15');
      rect(ctx, -8, -1.5, 16, 3, '#ffffff');
      rect(ctx, -1.5, -8, 3, 16, '#ffffff');
      rect(ctx, -3, -3, 6, 6, OUTLINE);
      rect(ctx, -2, -2, 4, 4, '#ffffff');
      break;
    }
    case 'pinwheelSprite': {
      // 4-blade spinning colorful rainbow pinwheel / bamboo copter!
      ctx.rotate(now * 0.024 + seed * 3);
      const cols = ['#ef4444', '#facc15', '#38bdf8', '#4ade80'];
      for (let i = 0; i < 4; i++) {
        ctx.save();
        try {
          ctx.rotate((i * Math.PI) / 2);
          outlinedPoly(
            ctx,
            [
              [0, 0],
              [12, -2],
              [9, -9],
              [2, -6],
            ],
            cols[i]
          );
        } finally {
          ctx.restore();
        }
      }
      bevelRect(ctx, -3, -3, 6, 6, '#ffffff', OUTLINE);
      break;
    }
    case 'gachaCapsule': {
      // Two-tone transparent gacha capsule bouncing & glittering!
      ctx.rotate(Math.sin(now * 0.012 + seed * 4) * 0.25);
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = m.colorA || '#f472b6';
      ctx.beginPath();
      ctx.arc(0, 0, 10, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI);
      ctx.fill();
      rect(ctx, -10, -1.5, 20, 3, OUTLINE);
      bevelRect(ctx, -3, -3, 6, 6, '#facc15', OUTLINE);
      rect(ctx, -5, -6, 3, 2, '#ffffff');
      break;
    }
    case 'pencilMinion': {
      // Classic 2B or two-tone Red-Blue pencil darting tip-first!
      const isRedBlue = m.weaponId === 'stuRedBluePencilBladeStaff';
      bevelRect(ctx, -14, -4, 24, 8, isRedBlue ? '#ef4444' : m.colorA || '#facc15', OUTLINE);
      if (isRedBlue) {
        rect(ctx, -2, -3, 12, 6, '#3b82f6');
      } else {
        rect(ctx, -13, -3, 4, 6, '#fb7185');
        rect(ctx, -9, -3, 2, 6, '#cbd5e1');
      }
      rect(ctx, -12, -2.5, 20, 1.5, '#ffffff');
      outlinedPoly(
        ctx,
        [
          [10, -4],
          [17, 0],
          [10, 4],
        ],
        '#fde68a'
      );
      rect(ctx, 14, -1.5, 4, 3, isRedBlue ? '#2563eb' : '#1e293b');
      break;
    }
    case 'flyingBroom': {
      // Flying wooden witch / duty broom sweeping stardust!
      ctx.rotate(Math.sin(now * 0.012 + seed * 3) * 0.14);
      bevelRect(ctx, -14, -2, 22, 4, '#92400e', OUTLINE);
      rect(ctx, 6, -4, 3, 8, '#facc15');
      outlinedPoly(
        ctx,
        [
          [8, -5],
          [18, -8],
          [17, 0],
          [18, 8],
          [8, 5],
        ],
        m.colorA || '#eab308'
      );
      rect(ctx, 10, -2, 7, 1.5, '#fef08a');
      rect(ctx, 10, 2, 7, 1.5, '#ca8a04');
      break;
    }
    case 'eggPan': {
      // Flying cast-iron skillet with a sizzling sunny-side-up egg!
      ctx.rotate(Math.sin(now * 0.014 + seed * 4) * 0.16);
      bevelRect(ctx, -16, -2, 10, 4, '#475569', OUTLINE);
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.arc(4, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(4, 0, 9.5, 0, Math.PI * 2);
      ctx.fill();
      // Sunny-side-up egg white + golden yolk!
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(4, 0, 7, 5.5, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(5, -0.5, 3.2, 0, Math.PI * 2);
      ctx.fill();
      rect(ctx, 4, -2, 1.5, 1.5, '#ffffff');
      break;
    }
    case 'umbrellaSprite': {
      // Open colorful curved rainbow umbrella gliding on wind!
      ctx.rotate(Math.sin(now * 0.008 + seed * 3) * 0.18);
      rect(ctx, -1, -4, 2, 16, '#cbd5e1');
      rect(ctx, -4, 10, 4, 2, '#facc15');
      // Colorful segmented dome canopy
      const uCols = ['#ef4444', '#facc15', '#4ade80', '#38bdf8', '#c084fc'];
      for (let i = 0; i < 5; i++) {
        const x0 = -13 + i * 5.2;
        bevelRect(ctx, x0, -10 + Math.abs(i - 2) * 1.5, 6, 8, uCols[i], OUTLINE);
      }
      rect(ctx, -1, -13, 2, 4, '#facc15');
      break;
    }
    case 'scissorMinion': {
      // Actively snipping silver craft scissors!
      const open = 0.22 + Math.abs(Math.sin(now * 0.02 + seed * 3)) * 0.42;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-6, -3);
      ctx.lineTo(14, Math.sin(open) * 9);
      ctx.moveTo(-6, 3);
      ctx.lineTo(14, -Math.sin(open) * 9);
      ctx.stroke();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      bevelRect(ctx, -14, -7, 8, 6, m.colorA || '#38bdf8', OUTLINE);
      bevelRect(ctx, -14, 1, 8, 6, m.colorA || '#38bdf8', OUTLINE);
      rect(ctx, -12, -5, 4, 2, '#0f172a');
      rect(ctx, -12, 3, 4, 2, '#0f172a');
      rect(ctx, -2, -2, 4, 4, '#facc15');
      break;
    }
    case 'shellChakram': {
      // Spinning scalloped ocean shell / solar chakram ring!
      ctx.rotate(now * 0.028);
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = m.colorA || '#38bdf8';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        rect(ctx, Math.cos(a) * 10 - 2, Math.sin(a) * 10 - 2, 4, 4, m.colorB || '#fef08a');
      }
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'radioCloud': {
      // Crackling thundercloud with campus broadcast megaphone & lightning!
      bevelRect(ctx, -13, -7, 26, 12, '#334155', OUTLINE);
      bevelRect(ctx, -9, -12, 14, 9, '#475569', OUTLINE);
      // Campus horn on cloud
      outlinedPoly(
        ctx,
        [
          [3, -4],
          [15, -9],
          [15, 3],
          [3, 0],
        ],
        '#facc15'
      );
      if (Math.floor(now / 120) % 2 === 0) {
        rect(ctx, -3, 5, 3, 6, '#facc15');
        rect(ctx, -1, 9, 3, 5, '#ffffff');
      }
      break;
    }
    case 'paperLantern': {
      // Swaying glowing traditional paper lantern with golden tassels!
      ctx.rotate(Math.sin(now * 0.008 + seed * 3) * 0.16);
      rect(ctx, -5, -13, 10, 3, '#facc15');
      bevelRect(ctx, -9, -10, 18, 18, m.colorA || '#ef4444', OUTLINE);
      rect(ctx, -6, -8, 12, 14, m.colorB || '#fb923c');
      rect(ctx, -3, -6, 6, 10, '#fef08a');
      rect(ctx, -5, 8, 10, 3, '#facc15');
      rect(ctx, -1, 11, 2, 5, '#facc15');
      break;
    }
    case 'moleculeChain': {
      // Orbiting glowing H2O / chemistry molecular spheres connected by bond struts!
      const rot = now * 0.008 + seed * 3;
      const pts = [
        { x: 0, y: 0, r: 6.5, c: m.colorA || '#22d3ee' },
        { x: Math.cos(rot) * 11, y: Math.sin(rot) * 11, r: 4.5, c: m.colorB || '#facc15' },
        { x: Math.cos(rot + 2.1) * 11, y: Math.sin(rot + 2.1) * 11, r: 4.5, c: '#f472b6' },
        { x: Math.cos(rot + 4.2) * 11, y: Math.sin(rot + 4.2) * 11, r: 4.5, c: '#4ade80' },
      ];
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      for (let i = 1; i < pts.length; i++) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
      }
      for (const p of pts) {
        ctx.fillStyle = OUTLINE;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r + 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = p.c;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        rect(ctx, p.x - p.r * 0.4, p.y - p.r * 0.4, 2, 2, '#ffffff');
      }
      break;
    }
    case 'globeMinion': {
      // Spinning blue-and-green pixel Earth globe on tilted brass axis with star ring!
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 12.5, -1.3, 1.3);
      ctx.stroke();
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.arc(0, 0, 9.2, 0, Math.PI * 2);
      ctx.fill();
      // Scrolling green pixel continents!
      const shift = Math.round(((now * 0.015) % 14) - 7);
      rect(ctx, shift - 3, -5, 6, 4, '#4ade80');
      rect(ctx, shift + 1, 1, 5, 4, '#22c55e');
      rect(ctx, -4, -6, 3, 2, '#ffffff');
      break;
    }
  }
  } finally {
    ctx.restore();
  }
  return true;
}
