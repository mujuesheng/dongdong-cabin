// ============================================================================
// 《东东的小屋》 Studio Music Catalog (CC BY 4.0 · Kevin MacLeod / Incompetech)
// ============================================================================
// • 13 bundled local studio soundtracks (11 town/cabin zones + K404 Train + Dorm)
// • 5 bundled local cabin furniture complete-set soundtracks (`cabin_<theme>.mp3`)
// • 5 bundled local offline dungeon mood fallback soundtracks
// • 120 UNIQUE, strictly theme-matched studio tracks (24 biomes × 5 moods)
//   streamed directly from Incompetech with automatic offline local fallback.
//
// Attribution:
//   Music by Kevin MacLeod (incompetech.com)
//   Licensed under Creative Commons: By Attribution 4.0 License
//   http://creativecommons.org/licenses/by/4.0/
// ============================================================================

import type { BiomeBackdropStyle } from './dungeonBiomes';
import type { BgmMood } from './dungeonBgmTracks';
import type { FurnitureStyleId } from './world';

export const INCOMPETECH_MP3_BASE =
  'https://incompetech.com/music/royalty-free/mp3-royaltyfree/';

export const STUDIO_MUSIC_COMPOSER = 'Kevin MacLeod (incompetech.com)';
export const STUDIO_MUSIC_LICENSE = 'CC BY 4.0';
export const STUDIO_MUSIC_ATTRIBUTION =
  'Music by Kevin MacLeod (incompetech.com) · Licensed under CC BY 4.0';

export function buildIncompetechMp3Url(filename: string): string {
  return `${INCOMPETECH_MP3_BASE}${encodeURIComponent(filename)}`;
}

export type StudioWorldTrackId =
  | 'yard'
  | 'living'
  | 'loft'
  | 'sunroom'
  | 'arcade'
  | 'pond'
  | 'farm'
  | 'station'
  | 'seaside'
  | 'hotspring'
  | 'market'
  | 'train'
  | 'dorm';

export interface StudioWorldTrackDef {
  readonly id: StudioWorldTrackId;
  readonly zoneLabel: string;
  readonly title: string;
  readonly sourceTitle: string;
  readonly sourceFilename: string;
  readonly localPath: string;
  readonly remoteUrl: string;
  readonly instruments: string;
  readonly moodDesc: string;
  readonly bpm: number;
  readonly durationSec: number;
  readonly composer: string;
  readonly license: string;
}

export interface StudioDungeonFallbackDef {
  readonly mood: BgmMood;
  readonly title: string;
  readonly sourceTitle: string;
  readonly sourceFilename: string;
  readonly localPath: string;
  readonly instruments: string;
  readonly bpm: number;
  readonly durationSec: number;
  readonly composer: string;
  readonly license: string;
}

export interface StudioDungeonTrackDef {
  readonly id: string;
  readonly biome: BiomeBackdropStyle;
  readonly mood: BgmMood;
  readonly sourceTitle: string;
  readonly sourceFilename: string;
  readonly remoteUrl: string;
  readonly fallbackLocalPath: string;
  readonly instruments: string;
  readonly feel: string;
  readonly bpm: number;
  readonly durationSec: number;
  readonly composer: string;
  readonly license: string;
}

function makeWorldTrack(
  id: StudioWorldTrackId,
  zoneLabel: string,
  title: string,
  sourceTitle: string,
  sourceFilename: string,
  localPath: string,
  instruments: string,
  moodDesc: string,
  bpm: number,
  durationSec: number
): StudioWorldTrackDef {
  return Object.freeze({
    id,
    zoneLabel,
    title,
    sourceTitle,
    sourceFilename,
    localPath,
    remoteUrl: buildIncompetechMp3Url(sourceFilename),
    instruments,
    moodDesc,
    bpm,
    durationSec,
    composer: STUDIO_MUSIC_COMPOSER,
    license: STUDIO_MUSIC_LICENSE,
  });
}

export const STUDIO_WORLD_TRACKS: Readonly<Record<StudioWorldTrackId, StudioWorldTrackDef>> =
  Object.freeze({
    yard: makeWorldTrack(
      'yard',
      '小屋庭院',
      '橡木小屋晨光 · Porch Swing Days',
      'Porch Swing Days - slower',
      'Porch Swing Days - slower.mp3',
      './music/yard.mp3',
      '原声吉他·温暖贝斯·轻鼓 (CC BY 4.0)',
      '温暖清新的美式原声木吉他乡村晨曲，伴随橡木庭院微风。Kevin MacLeod (CC BY 4.0)',
      110,
      180
    ),
    living: makeWorldTrack(
      'living',
      '一楼客厅',
      '暖炉茶香慢时光 · Gymnopédie No. 1',
      'Gymnopedie No. 1',
      'Gymnopedie No 1.mp3',
      './music/living.mp3',
      '实录三角钢琴独奏 (CC BY 4.0)',
      '萨蒂经典柔润钢琴慢板，壁炉暖光下最治愈的午后茶香。Kevin MacLeod (CC BY 4.0)',
      77,
      180
    ),
    loft: makeWorldTrack(
      'loft',
      '二楼阁楼',
      '阁楼爵士漫步 · Bossa Antigua',
      'Bossa Antigua',
      'Bossa Antigua.mp3',
      './music/loft.mp3',
      '尼龙吉他·爵士贝斯·轻刷鼓 (CC BY 4.0)',
      '微醺慵懒的波萨诺瓦与 Lo-Fi 爵士摇摆，陪伴二楼星空阁楼。Kevin MacLeod (CC BY 4.0)',
      70,
      180
    ),
    sunroom: makeWorldTrack(
      'sunroom',
      '星穹展馆',
      '星穹观星展馆 · Midsummer Sky',
      'Midsummer Sky',
      'Midsummer Sky.mp3',
      './music/sunroom.mp3',
      '空灵钢琴·天穹弦乐质感 (CC BY 4.0)',
      '如星辰与夏夜花影倾泻的空灵抒情乐章，通透静谧。Kevin MacLeod (CC BY 4.0)',
      84,
      114
    ),
    arcade: makeWorldTrack(
      'arcade',
      '像素游艺厅',
      '霓虹像素乐园 · Pixelland',
      'Pixelland',
      'Pixelland.mp3',
      './music/arcade.mp3',
      '复古 8-Bit 芯片合成器 (CC BY 4.0)',
      '活力满满的复古街机 8-Bit 电子舞曲，点亮游艺厅霓虹！Kevin MacLeod (CC BY 4.0)',
      138,
      180
    ),
    pond: makeWorldTrack(
      'pond',
      '绒溪鱼塘',
      '绒溪静水涟漪 · Calmant',
      'Calmant',
      'Calmant.mp3',
      './music/pond.mp3',
      '澄澈水波钢琴独奏 (CC BY 4.0)',
      '清澈宁静的慢板钢琴，宛如锦鲤游过微光涟漪的水面。Kevin MacLeod (CC BY 4.0)',
      58,
      180
    ),
    farm: makeWorldTrack(
      'farm',
      '风车农场',
      '阳光风车田园 · Friendly Day',
      'Friendly Day',
      'Friendly Day.mp3',
      './music/farm.mp3',
      '明快田园钢琴·轻快节拍 (CC BY 4.0)',
      '晴朗欢快的田园丰收小调，伴随风车转动与金色麦浪。Kevin MacLeod (CC BY 4.0)',
      128,
      70
    ),
    station: makeWorldTrack(
      'station',
      '森林车站',
      '巴黎微风月台 · Parisian',
      'Parisian',
      'Parisian.mp3',
      './music/station.mp3',
      '纯正法式手风琴圆舞曲 (CC BY 4.0)',
      '浪漫优雅的法式手风琴风情，如森林蒸汽小站午后漫步。Kevin MacLeod (CC BY 4.0)',
      92,
      41
    ),
    seaside: makeWorldTrack(
      'seaside',
      '潮汐灯塔海滨镇',
      '暖阳海岸假日 · Beachfront Celebration',
      'Beachfront Celebration',
      'Beachfront Celebration.mp3',
      './music/seaside.mp3',
      '钢鼓·海岸吉他·铜管·钢琴 (CC BY 4.0)',
      '阳光海浪与海岛钢鼓交织的明快海滨小镇假日旋律。Kevin MacLeod (CC BY 4.0)',
      120,
      180
    ),
    hotspring: makeWorldTrack(
      'hotspring',
      '樱花温泉',
      '石狩樱泉禅韵 · Ishikari Lore',
      'Ishikari Lore',
      'Ishikari Lore.mp3',
      './music/hotspring.mp3',
      '日本古筝(Koto)·尺八竹笛·禅意打击 (CC BY 4.0)',
      '悠远空灵的和风古筝与竹笛禅意温泉曲，拂去一切疲惫。Kevin MacLeod (CC BY 4.0)',
      82,
      164
    ),
    market: makeWorldTrack(
      'market',
      '福瑞夜市',
      '灯火码头夜爵士 · Night on the Docks',
      'Night on the Docks - Sax',
      'Night on the Docks - Sax.mp3',
      './music/market.mp3',
      '次中音萨克斯·暖机电钢 (CC BY 4.0)',
      '温暖迷人的灯笼夜市萨克斯爵士，烟火气与微醺夜色交融。Kevin MacLeod (CC BY 4.0)',
      88,
      174
    ),
    train: makeWorldTrack(
      'train',
      'K404 异常列车',
      '午夜幽轨巡行 · Ghost Processional',
      'Ghost Processional',
      'Ghost Processional.mp3',
      './music/train.mp3',
      '低音大提琴·弦乐·钢片琴·幽暗钟声 (CC BY 4.0)',
      '低沉渗人的规则怪谈悬疑氛围配乐，克制而令人屏息。Kevin MacLeod (CC BY 4.0)',
      72,
      104
    ),
    dorm: makeWorldTrack(
      'dorm',
      '躺平发育宿舍',
      '熄灯惊魂防线 · Nerves',
      'Nerves',
      'Nerves.mp3',
      './music/dorm.mp3',
      '紧张铜管·低频打击·悬疑弦乐 (CC BY 4.0)',
      '紧绷压迫的深夜宿舍生存塔防配乐，猎梦者正在逼近。Kevin MacLeod (CC BY 4.0)',
      135,
      172
    ),
  });

/**
 * Complete-set (8/8 matching furniture slots) Cabin BGM soundtracks.
 * - Full `stardew` (or any mix-and-match) plays the initial cabin BGM (`STUDIO_WORLD_TRACKS.living`).
 * - Full `candy` / `space` / `magic` / `sakura` / `cyber` unlocks its exclusive studio soundtrack.
 */
export const STUDIO_CABIN_THEME_TRACKS: Readonly<Record<FurnitureStyleId, StudioWorldTrackDef>> =
  Object.freeze({
    stardew: STUDIO_WORLD_TRACKS.living,
    candy: makeWorldTrack(
      'living',
      '甜心糖果屋 (8件套)',
      '糖梅仙子之舞 · Dance of the Sugar Plum Fairies',
      'Dance of the Sugar Plum Fairies',
      'Dance Of The Sugar Plum Fairies.mp3',
      './music/cabin_candy.mp3',
      '钢片琴(Celesta)·童话管弦乐 (CC BY 4.0)',
      '晶莹俏皮的钢片琴与梦幻管弦圆舞，点亮奶油与糖霜的童话甜品小屋。Kevin MacLeod (CC BY 4.0)',
      120,
      106
    ),
    space: makeWorldTrack(
      'living',
      '宇宙空间站 (8件套)',
      '漂浮星城 · Floating Cities',
      'Floating Cities',
      'Floating Cities.mp3',
      './music/cabin_space.mp3',
      '太空合成音垫·空灵星际电音 (CC BY 4.0)',
      '失重漂浮般的深空合成器与微光回响，伴随星云舷窗外的无垠宇宙。Kevin MacLeod (CC BY 4.0)',
      102,
      180
    ),
    magic: makeWorldTrack(
      'living',
      '秘境魔法塔 (8件套)',
      '秘境童话圆舞 · Fairytale Waltz',
      'Fairytale Waltz',
      'Fairytale Waltz.mp3',
      './music/cabin_magic.mp3',
      '竖琴·钢片琴·长笛·奇幻弦乐 (CC BY 4.0)',
      '神秘优雅的古堡竖琴与魔法钢片琴圆舞，仿佛置身浮空水晶炼金秘境。Kevin MacLeod (CC BY 4.0)',
      105,
      99
    ),
    sakura: makeWorldTrack(
      'living',
      '和风樱花茶室 (8件套)',
      '东瀛茶禅 · Eastern Thought',
      'Eastern Thought',
      'Eastern Thought.mp3',
      './music/cabin_sakura.mp3',
      '和风拨弦·东方竹笛·禅意共鸣 (CC BY 4.0)',
      '静谧空灵的东方雅乐与茶室禅韵，樱瓣轻落榻榻米与障子窗影。Kevin MacLeod (CC BY 4.0)',
      76,
      180
    ),
    cyber: makeWorldTrack(
      'living',
      '赛博霓虹电竞房 (8件套)',
      '霓虹激光地平线 · Neon Laser Horizon',
      'Neon Laser Horizon',
      'Neon Laser Horizon.mp3',
      './music/cabin_cyber.mp3',
      '80s 霓虹合成波(Synthwave)·电子脉冲鼓 (CC BY 4.0)',
      '酷炫复古未来主义赛博合成波，与 RGB 电竞舱及霓虹光墙同频共振。Kevin MacLeod (CC BY 4.0)',
      112,
      179
    ),
  });

export const STUDIO_DUNGEON_FALLBACK_TRACKS: Readonly<Record<BgmMood, StudioDungeonFallbackDef>> =
  Object.freeze({
    explore: Object.freeze({
      mood: 'explore',
      title: 'Deep Haze',
      sourceTitle: 'Deep Haze',
      sourceFilename: 'Deep Haze.mp3',
      localPath: './music/dungeon_explore.mp3',
      instruments: 'Percussion, Guitar, Synths',
      bpm: 120,
      durationSec: 122,
      composer: STUDIO_MUSIC_COMPOSER,
      license: STUDIO_MUSIC_LICENSE,
    }),
    combat: Object.freeze({
      mood: 'combat',
      title: 'Movement Proposition',
      sourceTitle: 'Movement Proposition',
      sourceFilename: 'Movement Proposition.mp3',
      localPath: './music/dungeon_combat.mp3',
      instruments: 'Percussion, Basses, Horns',
      bpm: 126,
      durationSec: 141,
      composer: STUDIO_MUSIC_COMPOSER,
      license: STUDIO_MUSIC_LICENSE,
    }),
    treasure: Object.freeze({
      mood: 'treasure',
      title: 'Master of the Feast',
      sourceTitle: 'Master of the Feast',
      sourceFilename: 'Master of the Feast.mp3',
      localPath: './music/dungeon_reward.mp3',
      instruments: 'Lute, Guitar, Zither, Flute, Percussion',
      bpm: 122,
      durationSec: 180,
      composer: STUDIO_MUSIC_COMPOSER,
      license: STUDIO_MUSIC_LICENSE,
    }),
    special: Object.freeze({
      mood: 'special',
      title: 'Enchanted Valley',
      sourceTitle: 'Enchanted Valley',
      sourceFilename: 'Enchanted Valley.mp3',
      localPath: './music/dungeon_special.mp3',
      instruments: 'Celesta, Clarinet, Flute, Violins, Cellos',
      bpm: 117,
      durationSec: 180,
      composer: STUDIO_MUSIC_COMPOSER,
      license: STUDIO_MUSIC_LICENSE,
    }),
    boss: Object.freeze({
      mood: 'boss',
      title: 'Volatile Reaction',
      sourceTitle: 'Volatile Reaction',
      sourceFilename: 'Volatile Reaction.mp3',
      localPath: './music/dungeon_boss.mp3',
      instruments: 'Full Orchestra, Brass, Percussion',
      bpm: 155,
      durationSec: 165,
      composer: STUDIO_MUSIC_COMPOSER,
      license: STUDIO_MUSIC_LICENSE,
    }),
  });

function makeDungeonTrack(
  biome: BiomeBackdropStyle,
  mood: BgmMood,
  sourceTitle: string,
  sourceFilename: string,
  instruments: string,
  feel: string,
  bpm: number,
  durationSec: number
): StudioDungeonTrackDef {
  return Object.freeze({
    id: `${biome}_${mood}`,
    biome,
    mood,
    sourceTitle,
    sourceFilename,
    remoteUrl: buildIncompetechMp3Url(sourceFilename),
    fallbackLocalPath: STUDIO_DUNGEON_FALLBACK_TRACKS[mood].localPath,
    instruments,
    feel,
    bpm,
    durationSec,
    composer: STUDIO_MUSIC_COMPOSER,
    license: STUDIO_MUSIC_LICENSE,
  });
}

export const STUDIO_DUNGEON_TRACKS: Readonly<
  Record<BiomeBackdropStyle, Readonly<Record<BgmMood, StudioDungeonTrackDef>>>
> = Object.freeze({

  forest: Object.freeze({
    explore: makeDungeonTrack("forest", "explore", "Magic Forest", "Magic Forest.mp3", "Cello, Violin, Synths", "Mystical, Dark, Mysterious", 104, 260),
    combat: makeDungeonTrack("forest", "combat", "Celtic Impulse", "Celtic Impulse.mp3", "Hammer Dulcimer, Harp, Bouzouki, Tin Whistle", "Dark, Driving, Mystical", 144, 158),
    treasure: makeDungeonTrack("forest", "treasure", "The Forest and the Trees", "The Forest and the Trees.mp3", "Clarinet, Trombones, Glockenspiel, Flute", "Bright, Relaxed", 89, 94),
    special: makeDungeonTrack("forest", "special", "Ascending the Vale", "Ascending the Vale.mp3", "Harp, Choir, Flute, Percussion, Anyafil Horn", "Relaxed, Calming, Mystical", 90, 248),
    boss: makeDungeonTrack("forest", "boss", "Minima", "Minima.mp3", "Trumpets, Trombones, Horns, Clarinet, Flute, Oboe, Bassoon, Contrabassoon, Bass Clarinet, Contrabass Clarinet, Percussion, Celesta, Cellos, Basses, Violins, Choir, Timpani", "Driving, Epic, Intense, Mysterious, Suspenseful", 165, 214),
  }),
  temple: Object.freeze({
    explore: makeDungeonTrack("temple", "explore", "Ancient Rite", "Ancient Rite.mp3", "Choir, Percussion, Bass", "Calming, Mysterious, Somber", 70, 113),
    combat: makeDungeonTrack("temple", "combat", "Big Drumming", "Big Drumming.mp3", "Percussion", "Grooving, Driving, Intense", 104, 222),
    treasure: makeDungeonTrack("temple", "treasure", "Adding the Sun", "Adding the Sun.mp3", "Choir, Percussion, Bass", "Calming, Grooving, Uplifting", 90, 176),
    special: makeDungeonTrack("temple", "special", "Mystic Force", "Mystic Force.mp3", "Gamelan, Helicon, Percussion", "Mystical, Eerie, Mysterious, Calming, Dark", 118, 224),
    boss: makeDungeonTrack("temple", "boss", "Clash Defiant", "Clash Defiant.mp3", "Basses, Cellos, War Horn, Brass, Percussion, Choir", "Aggressive, Driving, Dark, Suspenseful", 170, 376),
  }),
  snow: Object.freeze({
    explore: makeDungeonTrack("snow", "explore", "Frost Waltz", "Frost Waltz.mp3", "Celesta, Glockenspiel, Basses, Cellos, Violas, Violins, French Horns", "Calming, Mysterious, Mystical", 99, 135),
    combat: makeDungeonTrack("snow", "combat", "Clenched Teeth", "Clenched Teeth.mp3", "Strings, Brass, Percussion", "Action, Driving, Epic, Intense", 164, 91),
    treasure: makeDungeonTrack("snow", "treasure", "Frozen Star", "Frozen Star.mp3", "Harp, Choir, Helicons, Flutes", "Calming, Mystical, Relaxed, Uplifting", 88, 221),
    special: makeDungeonTrack("snow", "special", "The Snow Queen", "The Snow Queen.mp3", "Strings, Bassoon, Bass Clarinet, Flute, Celesta, Timpani", "Mysterious, Mystical", 96, 220),
    boss: makeDungeonTrack("snow", "boss", "Stoneworld Battle", "Stoneworld Battle.mp3", "Percussion, Tubas, Trombones, French Horns, Baritones, Strings", "Action, Aggressive, Dark, Driving, Eerie", 110, 234),
  }),
  fungal: Object.freeze({
    explore: makeDungeonTrack("fungal", "explore", "Night Cave", "Night Cave.mp3", "Kalimba, Marimba, Percussion", "Calming, Grooving, Mystical, Relaxed", 104, 110),
    combat: makeDungeonTrack("fungal", "combat", "Call to Adventure", "Call to Adventure.mp3", "Bass, Cello, Viola, Violin, Tuba, Trombone, Horn, Trumpet, Bassoon, Clarinet, Oboe, Flute, Percussion, Xylophone, Marimba, Celesta", "Action, Bright, Bouncy, Humorous, Epic", 178, 247),
    treasure: makeDungeonTrack("fungal", "treasure", "On My Way", "On My Way.mp3", "Bass, Guitar, Flutes, Clarinets, Vibraphone, Drums", "Bright, Calming, Grooving", 126, 253),
    special: makeDungeonTrack("fungal", "special", "Confused State", "Confused State.mp3", "Percussion, Marimba, Kalimba, Bassoon, Clarinet, Oboe", "Dark, Grooving, Mysterious, Unnerving", 95, 174),
    boss: makeDungeonTrack("fungal", "boss", "Constance", "Constance.mp3", "Marimba, Xylophone, Basses, Percussion, Synths", "Action, Dark, Epic, Intense, Mysterious, Suspenseful", 83, 140),
  }),
  swamp: Object.freeze({
    explore: makeDungeonTrack("swamp", "explore", "Oppressive Gloom", "Oppressive Gloom.mp3", "Strings, Bass Clarinet, Percussion", "Dark, Eerie, Epic, Mysterious, Somber, Suspenseful", 58, 199),
    combat: makeDungeonTrack("swamp", "combat", "Darkling", "Darkling.mp3", "Percussion, Violins, Violas, Cellos, Basses, Flutes, Clarinets", "Action, Driving, Dark", 140, 170),
    treasure: makeDungeonTrack("swamp", "treasure", "Crowd Hammer", "Crowd Hammer.mp3", "Guitar, Percussion, Diddley Bow, Flute, Oboe", "Dark, Eerie, Relaxed", 79, 207),
    special: makeDungeonTrack("swamp", "special", "Darkening Developments", "Darkening Developments.mp3", "Percussion, Synth Bass, Bass Section, Oboe, Bassoon, Clarinet, Piccolo", "Dark, Eerie, Intense, Mysterious, Unnerving", 116, 132),
    boss: makeDungeonTrack("swamp", "boss", "Gloom Horizon", "Gloom Horizon.mp3", "Basses, Cellos, Violins, Percussion", "Dark, Intense, Mysterious, Suspenseful", 100, 128),
  }),
  candy: Object.freeze({
    explore: makeDungeonTrack("candy", "explore", "Carefree", "Carefree.mp3", "Ukulele, Guitar, Marimba, Glockenspiel, Percussion", "Bouncy, Bright, Calming, Uplifting", 96, 205),
    combat: makeDungeonTrack("candy", "combat", "Four Beers' Polka", "Four Beers Polka.mp3", "Drum Kit, Trumpet, Clarinet, Sax, Bass, Electric Guitar, Accordion", "Bright, Driving, Bouncy", 124, 147),
    treasure: makeDungeonTrack("candy", "treasure", "Jaunty Gumption", "Jaunty Gumption.mp3", "Marimba, Organ, Flutes, Synths, Percussion", "Bouncy, Bright, Humorous, Uplifting", 146, 118),
    special: makeDungeonTrack("candy", "special", "Dance of the Sugar Plum Fairies", "Dance Of The Sugar Plum Fairies.mp3", "Full Orchestra, Celesta", "Bright, Calming, Mystical", 120, 106),
    boss: makeDungeonTrack("candy", "boss", "Heroic Age", "Heroic Age.mp3", "Flutes, Clarinets, Oboes, Trombones, Tuba, Cellos, Basses, Percussion, Celesta", "Action, Bright, Driving, Epic", 129, 97),
  }),
  sakura: Object.freeze({
    explore: makeDungeonTrack("sakura", "explore", "Senbazuru", "Senbazuru.mp3", "Koto, Synth, Cello, Flute", "Calming, Relaxed, Uplifting", 48, 94),
    combat: makeDungeonTrack("sakura", "combat", "Monkoto", "Monkoto.mp3", "Marimba, Percussion, Bass Clarinet, Clarinet", "Dark, Grooving, Mysterious", 156, 76),
    treasure: makeDungeonTrack("sakura", "treasure", "Shenyang", "Shenyang.mp3", "Erhu, Pipa, Yangqin, Percussion", "Bright, Relaxed", 130, 151),
    special: makeDungeonTrack("sakura", "special", "Guzheng City", "Guzheng City.mp3", "Guzheng, Percussion (Dhol)", "Bright, Calming, Relaxed", 104, 114),
    boss: makeDungeonTrack("sakura", "boss", "Big Mojo", "Big Mojo.mp3", "Percussion, Koto, Strings, Flute, Misc Orchestral, Electronic", "Action, Dark, Driving, Epic, Grooving, Intense, Mystical", 171, 157),
  }),
  toybox: Object.freeze({
    explore: makeDungeonTrack("toybox", "explore", "Daily Beetle", "Daily Beetle.mp3", "Ukulele, Guitar, Marimba, Music Box, Toy Piano, Drums", "Calming, Bouncy", 100, 317),
    combat: makeDungeonTrack("toybox", "combat", "Pixel Peeker Polka - faster", "Pixel Peeker Polka - faster.mp3", "Synths", "Bouncy, Bright, Humorous", 144, 202),
    treasure: makeDungeonTrack("toybox", "treasure", "Teddy Bear Waltz", "Teddy Bear Waltz.mp3", "Flute, Glockenspiel, Clarinet, Cellos, Violas, Basses", "Bouncy, Bright, Relaxed", 75, 195),
    special: makeDungeonTrack("toybox", "special", "Melodie Victoria", "Melodie Victoria.mp3", "Music Box", "Bright, Calming, Mystical", 89, 241),
    boss: makeDungeonTrack("toybox", "boss", "El Magicia", "El Magicia.mp3", "Studio Orchestra", "Aggressive, Driving, Intense, Dark, Action", 118, 246),
  }),
  castle: Object.freeze({
    explore: makeDungeonTrack("castle", "explore", "Peaceful Desolation", "Peaceful Desolation.mp3", "Brass, Timpani, Glockenspiel, Flute, Clarinet, Oboe, Strings", "Calming, Relaxed, Somber, Uplifting", 54, 91),
    combat: makeDungeonTrack("castle", "combat", "Unholy Knight", "Unholy Knight.mp3", "Organ, Percussion, Choir, Violins, Violas, Cellos, Basses, Trumpets, Trombones, Tuba, French Horns, Cimbasso, Clarinets, Flutes, Oboes", "Action, Bouncy, Mystical", 140, 154),
    treasure: makeDungeonTrack("castle", "treasure", "Royal Coupling", "Royal Coupling.mp3", "Flutes, Clarinets, French Horns, Basses, Cellos, Violins, Violas, Tuba, Trombones, Percussion", "Bright, Calming", 60, 134),
    special: makeDungeonTrack("castle", "special", "Moonlight Hall", "Moonlight Hall.mp3", "Celesta, Tuba, Choir, Oboe, Bassoon, Violins, Violas, Cellos, Basses, Flute, Piccolo, Timpani, Percussion", "Humorous, Mysterious, Mystical, Dark", 136, 198),
    boss: makeDungeonTrack("castle", "boss", "Final Battle of the Dark Wizards", "Final Battle of the Dark Wizards.mp3", "Synths, Choir, Percussion, French Horns, Trumpets, Violas", "Dark, Intense, Unnerving, Epic, Mystical", 112, 272),
  }),
  crystal: Object.freeze({
    explore: makeDungeonTrack("crystal", "explore", "The Other Side of the Door", "The Other Side of the Door.mp3", "Harp, Oboe, Flute, Strings", "Driving, Mysterious, Mystical", 95, 168),
    combat: makeDungeonTrack("crystal", "combat", "Sergio's Magic Dustbin", "Sergio's Magic Dustbin.mp3", "Drums, Tuba, Marimba, Percussion, Clarinets, Flutes, Trumpet, French Horns, Trombones, Glockenspiel, Bassoons, Chimes, Whistles, Cymbals", "Bouncy, Driving, Humorous", 204, 151),
    treasure: makeDungeonTrack("crystal", "treasure", "Divertimento K131", "Divertimento K131.mp3", "Bells, Chimes, Harp, Celesta", "Bouncy, Bright, Humorous", 138, 122),
    special: makeDungeonTrack("crystal", "special", "Arcadia", "Arcadia.mp3", "Choirs, Flutes, Celesta, Glockenspiel", "Eerie, Epic, Mysterious, Mystical, Unnerving, Uplifting", 80, 98),
    boss: makeDungeonTrack("crystal", "boss", "Exciting Trailer", "Exciting Trailer.mp3", "Orchestra", "Action, Aggressive, Dark, Driving, Epic, Intense", 180, 75),
  }),
  school: Object.freeze({
    explore: makeDungeonTrack("school", "explore", "Study And Relax", "Study And Relax.mp3", "Saxophones, Piano, Bass, Percussion", "Calming, Grooving, Relaxed", 72, 223),
    combat: makeDungeonTrack("school", "combat", "Prelude and Action", "Prelude and Action.mp3", "Percussion, Strings", "Action, Driving, Intense, Suspenseful", 132, 99),
    treasure: makeDungeonTrack("school", "treasure", "Somewhere Sunny (ver 2)", "Somewhere Sunny (ver 2).mp3", "Guitar", "Bright, Calming, Relaxed, Uplifting", 106, 115),
    special: makeDungeonTrack("school", "special", "Sunshine", "Sunshine A.mp3", "Guitar, Bass, Drum Kit, Piano", "Bright, Calming, Relaxed", 88, 202),
    boss: makeDungeonTrack("school", "boss", "Feral Chase", "Feral Chase.mp3", "Bass, Cello, Viola, Timpani, Marimba, Flutes", "Action, Driving, Suspenseful, Dark, Epic", 134, 67),
  }),
  office: Object.freeze({
    explore: makeDungeonTrack("office", "explore", "Spy Glass", "Spy Glass.mp3", "Piano, Bass, Drums, Vibraphone, Saxes, Trumpet, Flute", "Grooving, Mysterious", 110, 227),
    combat: makeDungeonTrack("office", "combat", "Just Nasty", "Just Nasty.mp3", "Electric Piano, Drum Kit, Organ, Trumpet, Trombone, Tenor Sax, Bari Sax", "Driving, Grooving, Intense", 80, 250),
    treasure: makeDungeonTrack("office", "treasure", "Jazz Brunch", "Jazz Brunch.mp3", "Electric Piano, Drums, Bass, Organ, Guitar", "Bright, Grooving, Relaxed", 100, 323),
    special: makeDungeonTrack("office", "special", "On the Cool Side", "On the Cool Side.mp3", "Bass, Drum Kit, Trumpet, Tenor Sax, Electric Piano", "Dark, Unnerving, Mysterious", 120, 102),
    boss: makeDungeonTrack("office", "boss", "Spy Groove", "Spy Groove.mp3", "Drum Kit, Organ, Bass, Cellos, Conga, Electric Piano, Violin", "Dark, Grooving, Intense, Mysterious", 115, 181),
  }),
  prison: Object.freeze({
    explore: makeDungeonTrack("prison", "explore", "Lightless Dawn", "Lightless Dawn.mp3", "Synths, Percussion, Strings, Bells", "Dark, Eerie, Mysterious, Mystical, Somber, Unnerving", 90, 380),
    combat: makeDungeonTrack("prison", "combat", "Outfoxing the Fox", "Outfoxing the Fox.mp3", "Synths, Percussion, Bass, Strings, Cellos, Violas, Violins", "Grooving, Driving, Action", 160, 175),
    treasure: makeDungeonTrack("prison", "treasure", "Stealth Groover", "Stealth Groover.mp3", "Piano, Bass, Guitar, Drum Kit, Synth", "Bouncy, Grooving", 68, 200),
    special: makeDungeonTrack("prison", "special", "Devastation and Revenge", "Devastation and Revenge.mp3", "Synths, Percussion, Strings, Brass, Guitar, Voice", "Eerie, Epic, Intense, Mystical, Somber, Suspenseful", 114, 185),
    boss: makeDungeonTrack("prison", "boss", "Chase", "Chase.mp3", "Strings, Brass, Percussion, Woodwinds", "Action, Driving, Eerie, Epic, Intense", 148, 133),
  }),
  pyramid: Object.freeze({
    explore: makeDungeonTrack("pyramid", "explore", "Desert City", "Desert City.mp3", "Percussion, Dulcimer", "Grooving, Mysterious, Relaxed", 86, 89),
    combat: makeDungeonTrack("pyramid", "combat", "Desert of Lost Souls", "Desert of Lost Souls.mp3", "Synths, Drums", "Bouncy, Driving, Mysterious", 134, 181),
    treasure: makeDungeonTrack("pyramid", "treasure", "Artifact", "Artifact.mp3", "Percussion, Marimba, Kalimba, Guitar, Choir", "Grooving, Dark, Mystical", 116, 211),
    special: makeDungeonTrack("pyramid", "special", "Mystery Bazaar", "Mystery Bazaar.mp3", "Santur, Strings, Percussion", "Calming, Dark, Mysterious", 75, 158),
    boss: makeDungeonTrack("pyramid", "boss", "Curse of the Scarab", "Curse of the Scarab.mp3", "Xylophone, English Horn, Oboe, Bass Clarinet, Flutes, French Horn, Basses, Cellos, Percussion", "Dark, Epic, Action, Driving", 190, 327),
  }),
  steampunk: Object.freeze({
    explore: makeDungeonTrack("steampunk", "explore", "Intrepid", "Intrepid.mp3", "Basses, Cellos, Tuba, Trombones, Prepared Piano, Voice, Drums", "Eerie, Mysterious, Somber, Dark", 60, 191),
    combat: makeDungeonTrack("steampunk", "combat", "Cortosis", "Cortosis.mp3", "Timpani, Basses, Trumpets, Trombones, Tuba, Violins, Percussion, Flute, Oboe, Clarinet, Bass Clarinet, Cellos", "Action, Driving, Intense", 126, 153),
    treasure: makeDungeonTrack("steampunk", "treasure", "Adventures in Adventureland", "Adventures in Adventureland.mp3", "Harp, Bassoon, Glockenspiel, Percussion, Clarinet, Flutes, Cellos, Basses, Violas, Violins, French Horns, Marimba, Trombones, Bells, Tuba, Trumpets", "Action, Bright, Grooving", 135, 261),
    special: makeDungeonTrack("steampunk", "special", "The Builder", "The Builder.mp3", "Strings, Bass, Cello, Viola, Violin, Brass, Tuba, Trombone, Trumpet, Woodwinds, Bassoon, English Horn, Oboe, Percussion, Marimba", "Bouncy, Dark, Humorous", 123, 118),
    boss: makeDungeonTrack("steampunk", "boss", "Five Armies", "Five Armies.mp3", "Cellos, French Horns, Trombones, Violins, Marimba, Trumpets, Percussion, Oboes, Clarinets, Flutes, Basses", "Action, Aggressive, Dark, Driving, Epic, Intense", 238, 156),
  }),
  library: Object.freeze({
    explore: makeDungeonTrack("library", "explore", "Lone Harvest", "Lone Harvest.mp3", "Piano, Harp, Violin, Basses, Clarinet, Flute", "Calming, Dark, Somber, Unnerving, Uplifting", 66, 60),
    combat: makeDungeonTrack("library", "combat", "Grim Idol", "Grim Idol.mp3", "Basses, Cellos, Violas, Violins, Flutes, Clarinets, Oboes, Organs, Percussion, Cimbasso, Trombones", "Action, Dark, Grooving", 140, 225),
    treasure: makeDungeonTrack("library", "treasure", "Cello Suite #1 in G - Prelude", "Cello Suite 1 in G - Prelude.mp3", "Dulcimer", "Bright, Calming, Relaxed", 88, 129),
    special: makeDungeonTrack("library", "special", "Aquarium", "Aquarium.mp3", "Flute, Pianos, Glockenspiel, Violins, Violas, Cellos", "Mysterious, Mystical, Bright", 130, 144),
    boss: makeDungeonTrack("library", "boss", "Black Vortex", "Black Vortex.mp3", "Cimbasso, Tuba, Trombones, French Horns, Trumpets, Basses, Cellos, Violas, Violins, Clarinet, Flute, Synths", "Action, Aggressive, Dark, Driving, Epic, Intense, Suspenseful", 163, 170),
  }),
  volcano: Object.freeze({
    explore: makeDungeonTrack("volcano", "explore", "Thunderbird", "Thunderbird.mp3", "Bass Flute, Synths, Percussion", "Somber, Relaxed, Mystical, Calming", 104, 362),
    combat: makeDungeonTrack("volcano", "combat", "Metalmania", "Metalmania.mp3", "Drums, Bass, Guitar", "Aggressive, Driving, Intense", 150, 190),
    treasure: makeDungeonTrack("volcano", "treasure", "Dark Star", "Dark Star.mp3", "Studio Orchestra", "Epic, Uplifting", 170, 55),
    special: makeDungeonTrack("volcano", "special", "Shamanistic", "Shamanistic.mp3", "Percussion, Bass Flute, Alto Flute, Xylophone, Synths, Strings", "Dark, Driving, Eerie, Mysterious, Mystical", 112, 182),
    boss: makeDungeonTrack("volcano", "boss", "Full On", "Full On.mp3", "Cellos, French Horns, Trombones, Violins, Percussion, Basses", "Action, Aggressive, Dark, Driving, Epic, Intense", 128, 156),
  }),
  alien: Object.freeze({
    explore: makeDungeonTrack("alien", "explore", "Jellyfish in Space", "Jellyfish in Space.mp3", "Guitar, Ocarina, Electric Piano, Bass, Synths, Percussion", "Relaxed, Calming", 100, 391),
    combat: makeDungeonTrack("alien", "combat", "Laserpack", "Laserpack.mp3", "Synths, Percussion", "Bouncy, Driving, Grooving", 128, 186),
    treasure: makeDungeonTrack("alien", "treasure", "Space 1990-B", "Space 1990-B.mp3", "Synths, Drum Kit, Bells", "Bright, Calming, Grooving", 82, 179),
    special: makeDungeonTrack("alien", "special", "Orion 300XB", "Orion 300XB.mp3", "Synths, Percussion, Voice", "Calming, Eerie, Mysterious, Mystical", 91, 223),
    boss: makeDungeonTrack("alien", "boss", "Space Fighter Loop", "Space Fighter Loop.mp3", "Synths, Percussion, French Horn, Tuba", "Action, Dark, Epic, Intense", 95, 101),
  }),
  cyber: Object.freeze({
    explore: makeDungeonTrack("cyber", "explore", "Ethernight Club", "Ethernight Club.mp3", "Marimba, Bells, Percussion, Synths", "Grooving, Driving, Mysterious", 117, 306),
    combat: makeDungeonTrack("cyber", "combat", "Brain Dance", "Brain Dance.mp3", "Synths, Percussion", "Grooving, Driving", 124, 215),
    treasure: makeDungeonTrack("cyber", "treasure", "Cloud Dancer", "Cloud Dancer.mp3", "Synths", "Grooving, Bouncy, Bright", 214, 220),
    special: makeDungeonTrack("cyber", "special", "Equatorial Complex", "Equatorial Complex.mp3", "Synths, Vocal Pad", "Bright, Mystical, Relaxed", 104, 240),
    boss: makeDungeonTrack("cyber", "boss", "Club Diver", "Club Diver.mp3", "Synths, Percussion, Drum Kit", "Aggressive, Dark, Driving, Grooving, Intense, Unnerving", 140, 146),
  }),
  ocean: Object.freeze({
    explore: makeDungeonTrack("ocean", "explore", "Secret of Tiki Island", "Secret of Tiki Island.mp3", "Bass, Piano, Percussion, Vibraphone, Guitar, Vocals, Organ", "Eerie, Grooving, Mysterious, Calming", 120, 196),
    combat: makeDungeonTrack("ocean", "combat", "Undaunted", "Undaunted.mp3", "Percussion, Piano, Synths", "Driving, Epic, Action, Intense", 95, 213),
    treasure: makeDungeonTrack("ocean", "treasure", "Island Meet and Greet", "Island Meet and Greet.mp3", "Steel Drum, Marimba, Ukulele, Bass, Percussion", "Bouncy, Bright, Grooving", 100, 217),
    special: makeDungeonTrack("ocean", "special", "Living Voyage", "Living Voyage.mp3", "Flute, Percussion, Synths, Choir", "Bright, Calming, Mysterious", 122, 209),
    boss: makeDungeonTrack("ocean", "boss", "Interloper", "Interloper.mp3", "Strings, Percussion, Choir, Clarinet, Flute", "Action, Dark, Eerie, Epic, Intense, Mysterious, Suspenseful, Unnerving", 104, 263),
  }),
  astral: Object.freeze({
    explore: makeDungeonTrack("astral", "explore", "Bittersweet", "Bittersweet.mp3", "Synth, Cello, Piano, Choir", "Calming, Relaxed, Somber", 73, 202),
    combat: makeDungeonTrack("astral", "combat", "Pure Attitude", "Pure Attitude.mp3", "Synths, Drum Kit, Strings, Harp, Brass", "Bouncy, Driving, Intense", 97, 201),
    treasure: makeDungeonTrack("astral", "treasure", "Crinoline Dreams", "Crinoline Dreams.mp3", "Piano, Violin, Viola, Bass, Cello, Double Bass", "Bright, Calming, Relaxed", 120, 246),
    special: makeDungeonTrack("astral", "special", "Dreamy Flashback", "Dreamy Flashback.mp3", "Harp, Bells, Pizzicato Strings", "Bouncy, Bright, Mystical", 110, 127),
    boss: makeDungeonTrack("astral", "boss", "Truth of the Legend", "Truth of the Legend.mp3", "Choir, Percussion, Synth, Brass", "Action, Dark, Driving, Epic, Intense", 132, 93),
  }),
  graveyard: Object.freeze({
    explore: makeDungeonTrack("graveyard", "explore", "Ghost Story", "Ghost Story.mp3", "Vibraphone, Waterphone, Piano, Percussion", "Calming, Mysterious, Relaxed", 104, 320),
    combat: makeDungeonTrack("graveyard", "combat", "Rising Game", "Rising Game.mp3", "Bass, Brass, Percussion, Choir, Guitar, Strings, Pipe Organ", "Dark, Driving, Epic, Grooving, Intense, Mysterious", 112, 112),
    treasure: makeDungeonTrack("graveyard", "treasure", "Graveyard Shift", "Graveyard Shift.mp3", "Theremin, Choir, Organ, Percussion, Basses", "Dark, Grooving, Humorous", 140, 197),
    special: makeDungeonTrack("graveyard", "special", "Halls of the Undead", "Halls of the Undead.mp3", "Pipe Organ, Percussion, Choir, Oboe, Tubas, Trombones, Chimes, French Horns", "Dark, Eerie, Epic, Mysterious", 90, 293),
    boss: makeDungeonTrack("graveyard", "boss", "Danse Macabre", "Danse Macabre.mp3", "Full Orchestra", "Epic, Intense, Mysterious", 67, 406),
  }),
  palace: Object.freeze({
    explore: makeDungeonTrack("palace", "explore", "Sovereign", "Sovereign.mp3", "Piano", "Dark, Calming", 109, 372),
    combat: makeDungeonTrack("palace", "combat", "Noble Race", "Noble Race.mp3", "Full Orchestra", "Intense, Action, Epic, Driving, Mysterious", 104, 316),
    treasure: makeDungeonTrack("palace", "treasure", "Court of the Queen", "Court of the Queen.mp3", "Strings, Brass, Percussion, Celesta", "Bright, Relaxed", 95, 200),
    special: makeDungeonTrack("palace", "special", "Vanishing", "Vanishing.mp3", "Prepared Piano, Bass Clarinet, Cello, Clarinet, English Horn, Tuba, Trombones, French Horns, Oboe, Synth, Violin, Flutes", "Dark, Eerie, Mysterious", 104, 235),
    boss: makeDungeonTrack("palace", "boss", "Rynos Theme", "Rynos Theme.mp3", "Violins, Violas, Cellos, Basses, Flutes, French Horns, Trombones, Tuba, Percussion, Piano", "Action, Epic, Intense, Suspenseful", 128, 186),
  }),
  matrix: Object.freeze({
    explore: makeDungeonTrack("matrix", "explore", "8bit Dungeon Level", "8bit Dungeon Level.mp3", "Synths", "Dark, Suspenseful", 106, 217),
    combat: makeDungeonTrack("matrix", "combat", "Reformat", "Reformat.mp3", "Synths", "Intense, Bouncy", 140, 219),
    treasure: makeDungeonTrack("matrix", "treasure", "Voxel Revolution", "Voxel Revolution.mp3", "Synths, Percussion", "Grooving, Bright, Bouncy", 122, 130),
    special: makeDungeonTrack("matrix", "special", "Itty Bitty 8 Bit", "Itty Bitty 8 Bit.mp3", "Synths, Percussion", "Bouncy, Bright", 108, 194),
    boss: makeDungeonTrack("matrix", "boss", "8bit Dungeon Boss", "8bit Dungeon Boss.mp3", "Synths", "Action, Dark, Humorous", 134, 172),
  }),
});

export const TOTAL_STUDIO_DUNGEON_TRACKS = 120;

export function getStudioWorldTrack(id: StudioWorldTrackId): StudioWorldTrackDef {
  return Object.prototype.hasOwnProperty.call(STUDIO_WORLD_TRACKS, id)
    ? STUDIO_WORLD_TRACKS[id]
    : STUDIO_WORLD_TRACKS.yard;
}

export function getStudioDungeonTrack(
  biome: BiomeBackdropStyle,
  mood: BgmMood
): StudioDungeonTrackDef {
  const biomeTracks = Object.prototype.hasOwnProperty.call(STUDIO_DUNGEON_TRACKS, biome)
    ? STUDIO_DUNGEON_TRACKS[biome]
    : STUDIO_DUNGEON_TRACKS.forest;
  return Object.prototype.hasOwnProperty.call(biomeTracks, mood)
    ? biomeTracks[mood]
    : biomeTracks.explore;
}

export function getStudioDungeonFallbackTrack(mood: BgmMood): StudioDungeonFallbackDef {
  return Object.prototype.hasOwnProperty.call(STUDIO_DUNGEON_FALLBACK_TRACKS, mood)
    ? STUDIO_DUNGEON_FALLBACK_TRACKS[mood]
    : STUDIO_DUNGEON_FALLBACK_TRACKS.explore;
}
