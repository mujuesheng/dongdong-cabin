import type { CharacterConfig, CharacterSpecies } from './character';
import { EDITION } from './editionConfig';

// ============================================================================
//  HI-RES 72x96 FURRY & HUMAN PIXEL CHARACTER ENGINE (2x native 1280x720 density)
//  - Radically distinct anatomy, stature, build, head/jaw/muzzle shape, eyes,
//    limbs, paws/hooves/claws, wings, and tails across all 9 species.
//  - Pure integer pixel fillRect primitives, 5-tone hue-shifted shading ramps,
//    crisp 1px outer pixel outline, ZERO shadowBlur.
// ============================================================================

export const HIRES_CHAR_W = 72;
export const HIRES_CHAR_H = 96;

export interface SpeciesProfile {
  id: CharacterSpecies;
  isFurry: boolean;
  // Stature & torso
  torsoTop: number;
  torsoH: number;
  shoulderHalfW: number;
  waistHalfW: number;
  bellyBulge: number;
  neckH: number;
  neckHalfW: number;
  // Arms & legs
  armW: number;
  armLen: number;
  legTop: number;
  legH: number;
  legW: number;
  legGap: number;
  footW: number;
  footH: number;
  // Head geometry
  headTop: number;
  headH: number;
  headMaxHalfW: number;
  eyeY: number;
  eyeSep: number;
  noseY: number;
  mouthY: number;
  // Character Studio UI trait badges
  traitBadge: string;
  buildTag: string;
  detailNote: string;
}

export const SPECIES_PROFILES: Record<CharacterSpecies, SpeciesProfile> = {
  human: {
    id: 'human',
    isFurry: false,
    torsoTop: 51,
    torsoH: 21,
    shoulderHalfW: 10,
    waistHalfW: 9,
    bellyBulge: 0,
    neckH: 3,
    neckHalfW: 3,
    armW: 4,
    armLen: 15,
    legTop: 72,
    legH: 17,
    legW: 6,
    legGap: 1,
    footW: 8,
    footH: 6,
    headTop: 25,
    headH: 24,
    headMaxHalfW: 13,
    eyeY: 39,
    eyeSep: 5.5,
    noseY: 43,
    mouthY: 45,
    traitBadge: '匀称修身 · 灵动发丝',
    buildTag: '匀称体型',
    detailNote: '鹅蛋脸型 · 5款精致分层发型',
  },
  fox: {
    id: 'fox',
    isFurry: true,
    torsoTop: 50,
    torsoH: 21,
    shoulderHalfW: 9,
    waistHalfW: 8,
    bellyBulge: 0,
    neckH: 2,
    neckHalfW: 3,
    armW: 4,
    armLen: 15,
    legTop: 71,
    legH: 18,
    legW: 5,
    legGap: 2,
    footW: 7,
    footH: 6,
    headTop: 28,
    headH: 22,
    headMaxHalfW: 14,
    eyeY: 39,
    eyeSep: 6,
    noseY: 44,
    mouthY: 46,
    traitBadge: '纤细尖吻 · 蓬松大尾',
    buildTag: '轻盈修身',
    detailNote: 'V形尖狐颜 · 黑袜前爪 · 巨幅雪尖尾',
  },
  cat: {
    id: 'cat',
    isFurry: true,
    torsoTop: 52,
    torsoH: 19,
    shoulderHalfW: 9,
    waistHalfW: 8,
    bellyBulge: 0,
    neckH: 2,
    neckHalfW: 3,
    armW: 4,
    armLen: 14,
    legTop: 71,
    legH: 18,
    legW: 5,
    legGap: 2,
    footW: 7,
    footH: 5,
    headTop: 31,
    headH: 21,
    headMaxHalfW: 13,
    eyeY: 41,
    eyeSep: 6,
    noseY: 45,
    mouthY: 47,
    traitBadge: '娇小灵巧 · 猫须细尾',
    buildTag: '娇小纤巧',
    detailNote: '圆润猫颜 · 三根细须 · S形卷尾',
  },
  bunny: {
    id: 'bunny',
    isFurry: true,
    torsoTop: 57,
    torsoH: 17,
    shoulderHalfW: 8,
    waistHalfW: 9,
    bellyBulge: 1,
    neckH: 1,
    neckHalfW: 3,
    armW: 4,
    armLen: 12,
    legTop: 74,
    legH: 15,
    legW: 5,
    legGap: 2,
    footW: 9,
    footH: 6,
    headTop: 36,
    headH: 21,
    headMaxHalfW: 13,
    eyeY: 46,
    eyeSep: 5.5,
    noseY: 50,
    mouthY: 52,
    traitBadge: '娇萌短巧 · 长耳大爪',
    buildTag: '最娇小体型',
    detailNote: '梨形软颊 · 折尖长耳 · 绒球兔尾',
  },
  wolf: {
    id: 'wolf',
    isFurry: true,
    torsoTop: 46,
    torsoH: 23,
    shoulderHalfW: 13,
    waistHalfW: 10,
    bellyBulge: 0,
    neckH: 4,
    neckHalfW: 6,
    armW: 5,
    armLen: 17,
    legTop: 69,
    legH: 20,
    legW: 7,
    legGap: 2,
    footW: 9,
    footH: 7,
    headTop: 20,
    headH: 24,
    headMaxHalfW: 14,
    eyeY: 31,
    eyeSep: 6.5,
    noseY: 37,
    mouthY: 40,
    traitBadge: '魁梧高大 · 狼鬃尖耳',
    buildTag: '高大宽肩',
    detailNote: '棱角狼颌 · 浓密狼鬃 · 尖牙利眸',
  },
  bear: {
    id: 'bear',
    isFurry: true,
    torsoTop: 48,
    torsoH: 25,
    shoulderHalfW: 14,
    waistHalfW: 14,
    bellyBulge: 2,
    neckH: 1,
    neckHalfW: 8,
    armW: 7,
    armLen: 18,
    legTop: 73,
    legH: 16,
    legW: 8,
    legGap: 2,
    footW: 10,
    footH: 6,
    headTop: 23,
    headH: 25,
    headMaxHalfW: 16,
    eyeY: 34,
    eyeSep: 7.5,
    noseY: 40,
    mouthY: 44,
    traitBadge: '圆润宽胖 · 憨萌熊吻',
    buildTag: '宽厚熊体',
    detailNote: '宽圆大熊脸 · 椭圆大鼻吻 · 厚实熊掌',
  },
  panda: {
    id: 'panda',
    isFurry: true,
    torsoTop: 49,
    torsoH: 24,
    shoulderHalfW: 13,
    waistHalfW: 15,
    bellyBulge: 2,
    neckH: 1,
    neckHalfW: 7,
    armW: 6,
    armLen: 17,
    legTop: 73,
    legH: 16,
    legW: 8,
    legGap: 2,
    footW: 10,
    footH: 6,
    headTop: 25,
    headH: 24,
    headMaxHalfW: 16,
    eyeY: 36,
    eyeSep: 7.5,
    noseY: 42,
    mouthY: 45,
    traitBadge: '胖墩滚圆 · 黑眼肩斑',
    buildTag: '圆滚胖墩',
    detailNote: '宽圆雪颜 · 斜黑眼圈 · 墨黑肩爪',
  },
  dragon: {
    id: 'dragon',
    isFurry: true,
    torsoTop: 47,
    torsoH: 23,
    shoulderHalfW: 11,
    waistHalfW: 9,
    bellyBulge: 0,
    neckH: 3,
    neckHalfW: 4,
    armW: 5,
    armLen: 16,
    legTop: 70,
    legH: 19,
    legW: 6,
    legGap: 2,
    footW: 8,
    footH: 6,
    headTop: 21,
    headH: 24,
    headMaxHalfW: 13,
    eyeY: 32,
    eyeSep: 6,
    noseY: 38,
    mouthY: 41,
    traitBadge: '龙角龙翼 · 鳞片龙吻',
    buildTag: '高挑龙体',
    detailNote: '螺旋金角 · 自带折翼 · 鳞片龙吻长尾',
  },
  deer: {
    id: 'deer',
    isFurry: true,
    torsoTop: 49,
    torsoH: 20,
    shoulderHalfW: 8,
    waistHalfW: 8,
    bellyBulge: 0,
    neckH: 5,
    neckHalfW: 3,
    armW: 4,
    armLen: 16,
    legTop: 69,
    legH: 20,
    legW: 5,
    legGap: 2,
    footW: 6,
    footH: 6,
    headTop: 21,
    headH: 24,
    headMaxHalfW: 11,
    eyeY: 32,
    eyeSep: 5.5,
    noseY: 39,
    mouthY: 42,
    traitBadge: '修长优雅 · 鹿角蹄足',
    buildTag: '最高挑纤细',
    detailNote: '清秀小鹿斑 · 樱花鹿角 · 纤腿偶蹄',
  },
  snowleopard: {
    id: 'snowleopard',
    isFurry: true,
    torsoTop: 50,
    torsoH: 21,
    shoulderHalfW: 10,
    waistHalfW: 8,
    bellyBulge: 0,
    neckH: 2,
    neckHalfW: 3,
    armW: 4,
    armLen: 15,
    legTop: 71,
    legH: 18,
    legW: 6,
    legGap: 2,
    footW: 7,
    footH: 6,
    headTop: 26,
    headH: 23,
    headMaxHalfW: 13,
    eyeY: 37,
    eyeSep: 5.5,
    noseY: 42,
    mouthY: 44,
    traitBadge: '霜银豹斑 · 巨幅蓬尾',
    buildTag: '敏捷修长',
    detailNote: '冰蓝星眸 · 雪原豹纹 · 超长毛绒大尾',
  },
  dragonwolf: {
    id: 'dragonwolf',
    isFurry: true,
    torsoTop: 49,
    torsoH: 22,
    shoulderHalfW: 11,
    waistHalfW: 9,
    bellyBulge: 0,
    neckH: 2,
    neckHalfW: 4,
    armW: 5,
    armLen: 16,
    legTop: 71,
    legH: 18,
    legW: 6,
    legGap: 2,
    footW: 8,
    footH: 6,
    headTop: 24,
    headH: 24,
    headMaxHalfW: 14,
    eyeY: 36,
    eyeSep: 6,
    noseY: 41,
    mouthY: 44,
    traitBadge: '狼耳龙角 · 翼尾双全',
    buildTag: '帅气高挑',
    detailNote: '曲金龙角 · 霜银狼吻 · 青羽折翼棘尾',
  },
  tiger: {
    id: 'tiger',
    isFurry: true,
    torsoTop: 49,
    torsoH: 22,
    shoulderHalfW: 11,
    waistHalfW: 9,
    bellyBulge: 1,
    neckH: 2,
    neckHalfW: 4,
    armW: 5,
    armLen: 15,
    legTop: 71,
    legH: 18,
    legW: 6,
    legGap: 2,
    footW: 8,
    footH: 6,
    headTop: 25,
    headH: 23,
    headMaxHalfW: 14,
    eyeY: 36,
    eyeSep: 6,
    noseY: 41,
    mouthY: 44,
    traitBadge: '王字虎纹 · 飒爽长尾',
    buildTag: '健硕挺拔',
    detailNote: '暖橘斑纹 · 蓬松奶油腮毛 · 环纹虎尾',
  },
  owl: {
    id: 'owl',
    isFurry: true,
    torsoTop: 50,
    torsoH: 21,
    shoulderHalfW: 10,
    waistHalfW: 9,
    bellyBulge: 1,
    neckH: 2,
    neckHalfW: 3,
    armW: 4,
    armLen: 15,
    legTop: 71,
    legH: 18,
    legW: 5,
    legGap: 2,
    footW: 7,
    footH: 6,
    headTop: 25,
    headH: 24,
    headMaxHalfW: 14,
    eyeY: 36,
    eyeSep: 5.5,
    noseY: 40,
    mouthY: 43,
    traitBadge: '蓬松羽冠 · 琥珀夜瞳',
    buildTag: '温润圆羽',
    detailNote: '羽簇耳羽 · 浅金小喙 · 优雅尾羽',
  },
  corgi: {
    id: 'corgi',
    isFurry: true,
    torsoTop: 52,
    torsoH: 19,
    shoulderHalfW: 10,
    waistHalfW: 9,
    bellyBulge: 1,
    neckH: 2,
    neckHalfW: 3,
    armW: 4,
    armLen: 14,
    legTop: 71,
    legH: 17,
    legW: 5,
    legGap: 2,
    footW: 7,
    footH: 6,
    headTop: 27,
    headH: 23,
    headMaxHalfW: 14,
    eyeY: 38,
    eyeSep: 5.5,
    noseY: 43,
    mouthY: 45,
    traitBadge: '招风大耳 · 蜜桃圆臀',
    buildTag: '元气小巧',
    detailNote: '奶橘毛色 · 灿烂笑颜 · 蓬松小短尾',
  },
  panther: {
    id: 'panther',
    isFurry: true,
    torsoTop: 49,
    torsoH: 21,
    shoulderHalfW: 9,
    waistHalfW: 8,
    bellyBulge: 0,
    neckH: 3,
    neckHalfW: 3,
    armW: 4,
    armLen: 16,
    legTop: 70,
    legH: 19,
    legW: 5,
    legGap: 2,
    footW: 7,
    footH: 6,
    headTop: 25,
    headH: 23,
    headMaxHalfW: 13,
    eyeY: 36,
    eyeSep: 5.5,
    noseY: 41,
    mouthY: 43,
    traitBadge: '墨夜黑绒 · 鎏金冷眸',
    buildTag: '飒爽高挑',
    detailNote: '丝绒黑豹 · 锋利金瞳 · 细长优雅豹尾',
  },
  shiba: {
    id: 'shiba',
    isFurry: true,
    torsoTop: 51,
    torsoH: 20,
    shoulderHalfW: 10,
    waistHalfW: 9,
    bellyBulge: 0,
    neckH: 2,
    neckHalfW: 3,
    armW: 4,
    armLen: 15,
    legTop: 71,
    legH: 18,
    legW: 5,
    legGap: 2,
    footW: 7,
    footH: 6,
    headTop: 27,
    headH: 22,
    headMaxHalfW: 14,
    eyeY: 38,
    eyeSep: 5.5,
    noseY: 43,
    mouthY: 45,
    traitBadge: '元气柴颜 · 卷翘大尾',
    buildTag: '元气匀称',
    detailNote: '豆眉柴犬 · 奶油豆豆眼 · 卷翘蓬松尾',
  },
  raccoon: {
    id: 'raccoon',
    isFurry: true,
    torsoTop: 51,
    torsoH: 20,
    shoulderHalfW: 10,
    waistHalfW: 9,
    bellyBulge: 1,
    neckH: 2,
    neckHalfW: 3,
    armW: 4,
    armLen: 14,
    legTop: 71,
    legH: 18,
    legW: 5,
    legGap: 2,
    footW: 7,
    footH: 6,
    headTop: 27,
    headH: 22,
    headMaxHalfW: 14,
    eyeY: 38,
    eyeSep: 5.5,
    noseY: 42,
    mouthY: 45,
    traitBadge: '招牌眼罩 · 环纹大尾',
    buildTag: '机灵圆润',
    detailNote: '深灰眼罩 · 翠绿机灵眸 · 环纹浣熊尾',
  },
  otter: {
    id: 'otter',
    isFurry: true,
    torsoTop: 51,
    torsoH: 20,
    shoulderHalfW: 9,
    waistHalfW: 9,
    bellyBulge: 0,
    neckH: 2,
    neckHalfW: 3,
    armW: 4,
    armLen: 15,
    legTop: 71,
    legH: 18,
    legW: 5,
    legGap: 2,
    footW: 7,
    footH: 6,
    headTop: 27,
    headH: 22,
    headMaxHalfW: 13,
    eyeY: 37,
    eyeSep: 5.5,
    noseY: 42,
    mouthY: 44,
    traitBadge: '丝滑褐绒 · 奶油腮颊',
    buildTag: '灵活修长',
    detailNote: '圆润小耳 · 温润水獭尾 · 亲水游侠风',
  },
  ramian: {
    id: 'ramian',
    isFurry: true,
    torsoTop: 50,
    torsoH: 22,
    shoulderHalfW: 12,
    waistHalfW: 11,
    bellyBulge: 3,
    neckH: 2,
    neckHalfW: 4,
    armW: 5,
    armLen: 14,
    legTop: 72,
    legH: 17,
    legW: 6,
    legGap: 2,
    footW: 8,
    footH: 6,
    headTop: 25,
    headH: 24,
    headMaxHalfW: 15,
    eyeY: 36,
    eyeSep: 6,
    noseY: 41,
    mouthY: 44,
    traitBadge: '异色瞳蓝熊猫 · 护目镜+闪电纹',
    buildTag: '专属限定',
    detailNote: '舍友限定 · 冰蓝宝石熊猫 · 颊边金色闪电',
  },
  rf_cui: {
    id: 'rf_cui',
    isFurry: true,
    torsoTop: 50,
    torsoH: 22,
    shoulderHalfW: 11,
    waistHalfW: 10,
    bellyBulge: 1,
    neckH: 2,
    neckHalfW: 4,
    armW: 5,
    armLen: 14,
    legTop: 72,
    legH: 17,
    legW: 6,
    legGap: 2,
    footW: 8,
    footH: 6,
    headTop: 24,
    headH: 24,
    headMaxHalfW: 14,
    eyeY: 36,
    eyeSep: 6,
    noseY: 41,
    mouthY: 44,
    traitBadge: '金瞳蓝白狼 · 黑框眼镜+星辰魔法',
    buildTag: '专属限定',
    detailNote: '好友限定 · 魔法杂货铺店主 & 治愈吟游诗人',
  },
  lingxun: {
    id: 'lingxun',
    isFurry: true,
    torsoTop: 50,
    torsoH: 22,
    shoulderHalfW: 11,
    waistHalfW: 10,
    bellyBulge: 1,
    neckH: 2,
    neckHalfW: 4,
    armW: 5,
    armLen: 14,
    legTop: 72,
    legH: 17,
    legW: 6,
    legGap: 2,
    footW: 8,
    footH: 6,
    headTop: 24,
    headH: 24,
    headMaxHalfW: 14,
    eyeY: 36,
    eyeSep: 6,
    noseY: 41,
    mouthY: 44,
    traitBadge: '蓝金红瞳风系龙 · 红角羽尾+全武器精通',
    buildTag: '舍友限定',
    detailNote: '舍友限定 · 风系龙法师(0x) · 风语酒馆常客',
  },
  cuicuisha: {
    id: 'cuicuisha',
    isFurry: true,
    torsoTop: 50,
    torsoH: 22,
    shoulderHalfW: 11,
    waistHalfW: 10,
    bellyBulge: 1,
    neckH: 2,
    neckHalfW: 4,
    armW: 5,
    armLen: 14,
    legTop: 72,
    legH: 17,
    legW: 6,
    legGap: 2,
    footW: 8,
    footH: 6,
    headTop: 24,
    headH: 24,
    headMaxHalfW: 14,
    eyeY: 36,
    eyeSep: 6,
    noseY: 41,
    mouthY: 44,
    traitBadge: '星空蓝瞳深蓝狐 · 左耳护目镜+右耳蓝铃铛',
    buildTag: '伴侣限定',
    detailNote: EDITION.isPureGame
      ? '东东的专属对象 · 住在绒谷小屋 · 浪花尾深蓝小狐狸'
      : '东东的专属对象 · 住在东东的小屋 · 浪花尾深蓝小狐狸',
  },
  xiaoyu: {
    id: 'xiaoyu',
    isFurry: true,
    torsoTop: 50,
    torsoH: 22,
    shoulderHalfW: 11,
    waistHalfW: 10,
    bellyBulge: 1,
    neckH: 2,
    neckHalfW: 4,
    armW: 5,
    armLen: 14,
    legTop: 72,
    legH: 17,
    legW: 6,
    legGap: 2,
    footW: 8,
    footH: 6,
    headTop: 24,
    headH: 24,
    headMaxHalfW: 14,
    eyeY: 36,
    eyeSep: 6,
    noseY: 41,
    mouthY: 44,
    traitBadge: '霜翼蓝角幻兽 · 双羽翼+冰蓝渐变围巾',
    buildTag: '霜翼旅客',
    detailNote: EDITION.isPureGame
      ? '来自极光雪域的霜翼旅客 · 漫游极光雪镇与福瑞小镇'
      : '来自极光雪域的霜翼旅客 · 漫游极光雪镇与东东小镇',
  },
  dongdong: {
    id: 'dongdong',
    isFurry: true,
    torsoTop: 50,
    torsoH: 22,
    shoulderHalfW: 11,
    waistHalfW: 10,
    bellyBulge: 1,
    neckH: 2,
    neckHalfW: 4,
    armW: 5,
    armLen: 14,
    legTop: 72,
    legH: 17,
    legW: 6,
    legGap: 2,
    footW: 8,
    footH: 6,
    headTop: 24,
    headH: 24,
    headMaxHalfW: 14,
    eyeY: 36,
    eyeSep: 6,
    noseY: 41,
    mouthY: 44,
    traitBadge: '橙色翠瞳音符狐 · 四分休止符+蓝16分音符耳饰',
    buildTag: '小屋主人',
    detailNote: EDITION.isPureGame
      ? '《福瑞小镇》暖心店主 · 与脆脆鲨形影不离的橙色音符小狐狸'
      : '《东东的小屋》主人 · 与脆脆鲨形影不离的橙色音符小狐狸',
  },
  mingsu: {
    id: 'mingsu',
    isFurry: true,
    torsoTop: 50,
    torsoH: 22,
    shoulderHalfW: 11,
    waistHalfW: 10,
    bellyBulge: 1,
    neckH: 2,
    neckHalfW: 4,
    armW: 5,
    armLen: 14,
    legTop: 72,
    legH: 17,
    legW: 6,
    legGap: 2,
    footW: 8,
    footH: 6,
    headTop: 24,
    headH: 24,
    headMaxHalfW: 14,
    eyeY: 36,
    eyeSep: 6,
    noseY: 41,
    mouthY: 44,
    traitBadge: '炭灰金白流云狼 · 红M帽+金白弯月额纹',
    buildTag: '拉面常客',
    detailNote: EDITION.isPureGame
      ? '爱逛福瑞小镇、常去拉面馆嗦豚骨面的流云狼溟溯'
      : '爱逛东东小镇、常去拉面馆嗦豚骨面的流云狼溟溯',
  },
};

// ============================================================================
//  COLOR RAMP & PURE-PIXEL PRIMITIVES
// ============================================================================

interface ColorRamp {
  hi2: string;
  hi: string;
  base: string;
  sh: string;
  sh2: string;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full || '888888', 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${cl(r).toString(16).padStart(2, '0')}${cl(g).toString(16).padStart(2, '0')}${cl(b).toString(16).padStart(2, '0')}`;
}

/**
 * Hue-shifted pixel-art ramp: highlights lift slightly warm, shadows deepen slightly cool
 * so 72x96 sprites feel luminous and alive like hand-pixeled Eastward/Stardew art.
 */
function makeRamp(hex: string): ColorRamp {
  const [r, g, b] = hexToRgb(hex);
  const lift = (f: number, warm: number) =>
    rgbToHex(
      r + (255 - r) * f + warm,
      g + (255 - g) * f + warm * 0.4,
      b + (255 - b) * (f * 0.88)
    );
  const drop = (f: number, cool: number) =>
    rgbToHex(
      r * (1 - f) - cool * 0.5,
      g * (1 - f) - cool * 0.2,
      b * (1 - f) + cool * 0.7
    );
  return {
    hi2: lift(0.42, 6),
    hi: lift(0.22, 4),
    base: hex,
    sh: drop(0.22, 7),
    sh2: drop(0.42, 11),
  };
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

function rect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) {
  if (w <= 0 || h <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function hline(ctx: CanvasRenderingContext2D, x1: number, x2: number, y: number, color: string) {
  const ix1 = Math.round(Math.min(x1, x2));
  const ix2 = Math.round(Math.max(x1, x2));
  ctx.fillStyle = color;
  ctx.fillRect(ix1, Math.round(y), ix2 - ix1 + 1, 1);
}

function fillEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string
) {
  if (rx <= 0 || ry <= 0) return;
  ctx.fillStyle = color;
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const irx = Math.round(rx);
  const iry = Math.round(ry);
  const ry2 = iry * iry + 0.35;
  for (let dy = -iry; dy <= iry; dy++) {
    const t = 1 - (dy * dy) / ry2;
    if (t <= 0) continue;
    const span = Math.round(irx * Math.sqrt(t));
    if (span > 0) ctx.fillRect(icx - span, icy + dy, span * 2, 1);
  }
}

function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thickness: number,
  color: string
) {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;
  const off = Math.floor(thickness / 2);
  ctx.fillStyle = color;
  for (let i = 0; i < 120; i++) {
    ctx.fillRect(ix0 - off, iy0 - off, thickness, thickness);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = err * 2;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
  }
}

/**
 * Fills a symmetric sculpted scanline silhouette with directional 3-tone pixel shading
 * (top-left sunlit crescent, bottom-right cool shadow rim) for organic head/torso shapes.
 */
function fillSculptedShape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  yTop: number,
  yBot: number,
  halfWidthFn: (t: number) => number,
  ramp: ColorRamp,
  options?: { highlightRows?: number; shadowRows?: number; rimLeftHi?: boolean }
) {
  const h = Math.max(1, yBot - yTop);
  const hiRows = options?.highlightRows ?? 3;
  const shRows = options?.shadowRows ?? 3;
  const rimLeftHi = options?.rimLeftHi ?? true;

  for (let y = yTop; y <= yBot; y++) {
    const t = (y - yTop) / h;
    const hw = Math.round(halfWidthFn(t));
    if (hw <= 0) continue;
    const lx = cx - hw;
    const rx = cx + hw - 1;
    // Base fill
    hline(ctx, lx, rx, y, ramp.base);
    // Top sunlit crown
    if (y - yTop < hiRows && hw >= 3) {
      const inset = y === yTop ? 1 : 2;
      hline(ctx, lx + inset, rx - inset - 1, y, y === yTop ? ramp.hi2 : ramp.hi);
    }
    // Left subtle key-light rim
    if (rimLeftHi && hw >= 4 && t > 0.12 && t < 0.78) {
      px(ctx, lx + 1, y, ramp.hi);
    }
    // Right core shadow edge
    if (hw >= 4 && t > 0.14) {
      px(ctx, rx, y, ramp.sh);
      if (hw >= 7 && t > 0.28) px(ctx, rx - 1, y, ramp.sh);
    }
    // Bottom chin / hem shadow
    if (yBot - y < shRows && hw >= 2) {
      const col = y === yBot ? ramp.sh2 : ramp.sh;
      hline(ctx, lx + 1, rx - 1, y, col);
    }
  }
}

function applyHiResOutline(src: HTMLCanvasElement, outlineHex = '#21130d'): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const sCtx = src.getContext('2d');
  if (!sCtx) return src;
  let sData: Uint8ClampedArray;
  try {
    sData = sCtx.getImageData(0, 0, w, h).data;
  } catch {
    return src;
  }
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d');
  if (!oCtx) {
    out.width = 0;
    out.height = 0;
    return src;
  }
  const [or, og, ob] = hexToRgb(outlineHex);
  const dImg = oCtx.createImageData(w, h);
  const dData = dImg.data;

  const isOpaque = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    return sData[(y * w + x) * 4 + 3] > 128;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (isOpaque(x, y)) {
        dData[i] = sData[i];
        dData[i + 1] = sData[i + 1];
        dData[i + 2] = sData[i + 2];
        dData[i + 3] = sData[i + 3];
      } else if (
        isOpaque(x - 1, y) ||
        isOpaque(x + 1, y) ||
        isOpaque(x, y - 1) ||
        isOpaque(x, y + 1)
      ) {
        dData[i] = or;
        dData[i + 1] = og;
        dData[i + 2] = ob;
        dData[i + 3] = 255;
      }
    }
  }
  oCtx.putImageData(dImg, 0, 0);
  return out;
}

// ============================================================================
//  CACHE & UPLOADED IMAGE LOADER
// ============================================================================

const MAX_HIRES_SPRITE_CACHE = 240;
const MAX_UPLOADED_IMAGE_CACHE = 16;
const MAX_FAILED_CUSTOM_IMG_URLS = 32;
const MAX_CUSTOM_IMG_RETRIES = 3;
const CUSTOM_IMG_RETRY_BASE_MS = 2000;

const hiResSpriteCache = new Map<string, HTMLCanvasElement>();
const uploadedImageCache = new Map<string, HTMLImageElement>();
const failedCustomImgUrls = new Map<string, { retries: number; retryAfterMs: number }>();

function fnv1aHash(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

function setCachedHiResSprite(key: string, canvas: HTMLCanvasElement): void {
  if (hiResSpriteCache.has(key)) {
    const prev = hiResSpriteCache.get(key);
    hiResSpriteCache.delete(key);
    if (prev && prev !== canvas) {
      prev.width = 0;
      prev.height = 0;
    }
  } else if (hiResSpriteCache.size >= MAX_HIRES_SPRITE_CACHE) {
    const oldestKey = hiResSpriteCache.keys().next().value;
    if (oldestKey !== undefined) {
      const evicted = hiResSpriteCache.get(oldestKey);
      hiResSpriteCache.delete(oldestKey);
      if (evicted) {
        evicted.width = 0;
        evicted.height = 0;
      }
    }
  }
  hiResSpriteCache.set(key, canvas);
}

function markCustomImgFailed(url: string): void {
  const prev = failedCustomImgUrls.get(url);
  const retries = (prev?.retries ?? 0) + 1;
  const retryAfterMs = Date.now() + CUSTOM_IMG_RETRY_BASE_MS * Math.pow(2, Math.max(0, retries - 1));
  if (prev) {
    failedCustomImgUrls.delete(url);
  } else if (failedCustomImgUrls.size >= MAX_FAILED_CUSTOM_IMG_URLS) {
    const oldest = failedCustomImgUrls.keys().next().value;
    if (oldest !== undefined) failedCustomImgUrls.delete(oldest);
  }
  failedCustomImgUrls.set(url, { retries, retryAfterMs });
}

function getLoadedImage(url: string): HTMLImageElement | null {
  const failed = failedCustomImgUrls.get(url);
  if (failed && (failed.retries >= MAX_CUSTOM_IMG_RETRIES || Date.now() < failed.retryAfterMs)) {
    return null;
  }
  const existing = uploadedImageCache.get(url);
  if (existing) {
    uploadedImageCache.delete(url);
    uploadedImageCache.set(url, existing);
    if (existing.complete) {
      if (existing.naturalWidth > 0 && existing.naturalHeight > 0) {
        failedCustomImgUrls.delete(url);
        return existing;
      }
      uploadedImageCache.delete(url);
      existing.onerror = null;
      existing.onload = null;
      existing.src = '';
      markCustomImgFailed(url);
      return null;
    }
    return null;
  }
  while (uploadedImageCache.size >= MAX_UPLOADED_IMAGE_CACHE) {
    let evictKey: string | undefined;
    for (const [k, candidate] of uploadedImageCache) {
      if (candidate.complete) {
        evictKey = k;
        break;
      }
    }
    if (evictKey === undefined) break;
    const evicted = uploadedImageCache.get(evictKey);
    uploadedImageCache.delete(evictKey);
    if (evicted) {
      evicted.onerror = null;
      evicted.onload = null;
      evicted.src = '';
    }
  }
  const img = new Image();
  img.onload = () => {
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      failedCustomImgUrls.delete(url);
    } else {
      if (uploadedImageCache.get(url) === img) {
        uploadedImageCache.delete(url);
      }
      img.onerror = null;
      img.onload = null;
      img.src = '';
      markCustomImgFailed(url);
    }
  };
  img.onerror = () => {
    if (uploadedImageCache.get(url) === img) {
      uploadedImageCache.delete(url);
    }
    img.onload = null;
    img.onerror = null;
    img.src = '';
    markCustomImgFailed(url);
  };
  img.src = url;
  uploadedImageCache.set(url, img);
  if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
    failedCustomImgUrls.delete(url);
    return img;
  }
  return null;
}

// ============================================================================
//  LAYER 1: BACK WINGS & SPECIES TAILS (DRAWN BEHIND BODY)
// ============================================================================

function drawAngelWingsBack(
  c: CanvasRenderingContext2D,
  cx: number,
  torsoTop: number,
  shoulderHalfW: number,
  bobY: number,
  walkPhase: number
) {
  const flap = walkPhase % 2 === 0 ? 0 : -2;
  const wy = torsoTop + 2 + bobY + flap;

  for (const dir of [-1, 1] as const) {
    const baseX = cx + dir * (shoulderHalfW + 1);
    const drawFeather = (ox: number, oy: number, w: number, h: number, col: string) => {
      const x = dir === -1 ? baseX - ox - w : baseX + ox;
      rect(c, x, wy + oy, w, h, col);
    };
    // Upper primary feathers
    drawFeather(0, -3, 14, 5, '#ffffff');
    drawFeather(4, -5, 13, 4, '#f8fafc');
    drawFeather(2, -1, 16, 4, '#e0f2fe');
    // Middle fan feathers
    drawFeather(1, 3, 14, 4, '#ffffff');
    drawFeather(3, 6, 11, 4, '#e0f2fe');
    // Lower trailing tips
    drawFeather(2, 9, 8, 4, '#bae6fd');
    drawFeather(4, 12, 5, 3, '#7dd3fc');
    // Individual feather notch shadows
    drawFeather(11, 2, 3, 1, '#93c5fd');
    drawFeather(9, 6, 3, 1, '#93c5fd');
    drawFeather(6, 9, 2, 1, '#60a5fa');
    // Golden shoulder wing-pin & specular glint
    drawFeather(0, 0, 3, 3, '#facc15');
    drawFeather(1, 0, 1, 1, '#fef9c3');
    drawFeather(13, -4, 2, 1, '#ffffff');
  }
}

function drawDragonWingsBack(
  c: CanvasRenderingContext2D,
  cx: number,
  torsoTop: number,
  shoulderHalfW: number,
  bobY: number,
  walkPhase: number,
  fur: ColorRamp,
  skin: ColorRamp
) {
  const flap = walkPhase % 2 === 0 ? 0 : -2;
  const wy = torsoTop + 1 + bobY + flap;
  const mem = skin.base;
  const memSh = skin.sh;

  for (const dir of [-1, 1] as const) {
    const baseX = cx + dir * (shoulderHalfW - 1);
    const pt = (ox: number, oy: number): [number, number] => [baseX + dir * ox, wy + oy];

    // Bat-like folded draconic wing membrane (layered scanlines)
    const drawSpan = (ox: number, oy: number, w: number, h: number, col: string) => {
      const x = dir === -1 ? baseX - ox - w : baseX + ox;
      rect(c, x, wy + oy, w, h, col);
    };
    // Membrane body
    drawSpan(1, -2, 13, 8, mem);
    drawSpan(5, -5, 10, 6, mem);
    drawSpan(2, 5, 11, 6, memSh);
    drawSpan(4, 10, 6, 4, memSh);
    // Scalloped wing-edge cutouts (dark ribs)
    const [x0, y0] = pt(0, 1);
    const [x1, y1] = pt(12, -7);
    const [x2, y2] = pt(16, -2);
    const [x3, y3] = pt(13, 9);
    const [x4, y4] = pt(8, 12);
    // Strong armored wing-bone spars
    drawPixelLine(c, x0, y0, x1, y1, 2, fur.sh2);
    drawPixelLine(c, x0, y0 - 1, x1, y1 - 1, 1, fur.hi);
    drawPixelLine(c, x1, y1, x2, y2, 2, fur.base);
    drawPixelLine(c, x1, y1, x3, y3, 1, fur.sh);
    drawPixelLine(c, x0 + dir * 4, y0, x4, y4, 1, fur.sh);
    // Ivory wing-thumb claw at apex!
    rect(c, x1 - 1, y1 - 3, 2, 3, '#fef3c7');
    px(c, x1, y1 - 3, '#ffffff');
  }
}

function drawSpeciesTail(
  c: CanvasRenderingContext2D,
  species: CharacterSpecies,
  cx: number,
  profile: SpeciesProfile,
  bobY: number,
  walkPhase: number,
  fur: ColorRamp,
  skin: ColorRamp
) {
  if (!profile.isFurry) return;
  const wag = walkPhase === 1 ? -2 : walkPhase === 3 ? 1 : 0;
  const baseY = profile.legTop - 4 + bobY;

  if (species === 'fox') {
    // MASSIVE sweeping curved plume fox tail (24x26) with snowy cream tip!
    const ty = baseY + wag;
    // Lower sweeping body of plume
    fillEllipse(c, cx - 17, ty + 2, 11, 7, fur.base);
    fillEllipse(c, cx - 20, ty - 2, 9, 8, fur.base);
    // Upper sunlit fluffy curve
    fillEllipse(c, cx - 18, ty - 4, 8, 4, fur.hi);
    // Underside rich shadow
    fillEllipse(c, cx - 16, ty + 6, 9, 3, fur.sh);
    // Fur tuft strokes along plume
    rect(c, cx - 14, ty - 2, 4, 2, fur.hi2);
    rect(c, cx - 22, ty + 3, 5, 2, fur.sh2);
    // Signature snowy-cream fox tail tip (jagged fur seam!)
    fillEllipse(c, cx - 26, ty - 5, 5, 6, skin.base);
    fillEllipse(c, cx - 27, ty - 7, 3, 3, skin.hi2);
    rect(c, cx - 22, ty - 7, 2, 2, skin.base);
    rect(c, cx - 23, ty - 2, 2, 2, skin.sh);
    px(c, cx - 29, ty - 9, skin.hi2);
  } else if (species === 'cat') {
    // Slender curving S-shaped feline tail rising playfully!
    const ty = baseY + 2 + wag;
    drawPixelLine(c, cx - 8, ty + 2, cx - 18, ty + 1, 4, fur.base);
    drawPixelLine(c, cx - 18, ty + 1, cx - 23, ty - 6, 4, fur.base);
    drawPixelLine(c, cx - 23, ty - 6, cx - 22, ty - 14, 3, fur.base);
    drawPixelLine(c, cx - 22, ty - 14, cx - 18, ty - 18, 3, fur.hi);
    // Highlight & underside shadow along S-curve
    drawPixelLine(c, cx - 10, ty + 3, cx - 19, ty + 2, 1, fur.sh);
    drawPixelLine(c, cx - 22, ty - 7, cx - 21, ty - 14, 1, fur.hi);
    // Playful curled tip with light accent
    fillEllipse(c, cx - 17, ty - 18, 2, 2, skin.base);
    px(c, cx - 17, ty - 19, skin.hi2);
  } else if (species === 'bunny') {
    // Plump round snowy cotton-ball pom-pom tail!
    const ty = baseY + 2 + Math.round(wag * 0.5);
    fillEllipse(c, cx - 12, ty, 6, 6, skin.base);
    fillEllipse(c, cx - 13, ty - 2, 4, 3, skin.hi2);
    fillEllipse(c, cx - 11, ty + 3, 4, 2, skin.sh);
    // Fluffy cotton bumps
    rect(c, cx - 18, ty - 1, 2, 3, skin.hi);
    rect(c, cx - 14, ty - 6, 3, 2, skin.hi2);
  } else if (species === 'wolf') {
    // Thick sweeping shaggy multi-tone lupine tail with silver-white crest!
    const ty = baseY + wag;
    fillEllipse(c, cx - 18, ty + 1, 11, 7, fur.base);
    fillEllipse(c, cx - 22, ty - 4, 8, 7, fur.base);
    // Shaggy fur spikes along outer curve
    rect(c, cx - 25, ty + 3, 4, 3, fur.sh);
    rect(c, cx - 20, ty + 6, 5, 2, fur.sh2);
    rect(c, cx - 15, ty - 5, 6, 3, fur.hi);
    // Bright aurora silver-white tip
    fillEllipse(c, cx - 26, ty - 7, 5, 5, '#e2e8f0');
    rect(c, cx - 29, ty - 9, 3, 3, '#ffffff');
    rect(c, cx - 22, ty - 4, 3, 2, '#bae6fd');
  } else if (species === 'bear') {
    // Cute stubby round plush bear pom tail
    const ty = baseY + 3;
    fillEllipse(c, cx - 16, ty, 5, 5, fur.sh);
    fillEllipse(c, cx - 17, ty - 1, 4, 3, fur.base);
    rect(c, cx - 18, ty - 3, 2, 2, fur.hi);
  } else if (species === 'panda') {
    // Cute chubby charcoal-black puff tail
    const ty = baseY + 3 + Math.round(wag * 0.5);
    fillEllipse(c, cx - 16, ty, 5, 5, '#1e293b');
    fillEllipse(c, cx - 17, ty - 2, 3, 2, '#475569');
    rect(c, cx - 15, ty + 3, 3, 2, '#0f172a');
  } else if (species === 'dragon') {
    // Long sinuous scaled dragon tail with golden dorsal spines & sharp spade tip!
    const ty = baseY + 3 + wag;
    drawPixelLine(c, cx - 9, ty, cx - 20, ty + 3, 5, fur.base);
    drawPixelLine(c, cx - 20, ty + 3, cx - 27, ty - 3, 4, fur.base);
    drawPixelLine(c, cx - 10, ty + 2, cx - 21, ty + 4, 2, skin.base); // Pale ribbed underside
    drawPixelLine(c, cx - 21, ty + 4, cx - 27, ty - 1, 1, fur.sh2);
    // Golden dorsal spines
    rect(c, cx - 14, ty - 3, 2, 3, '#facc15');
    rect(c, cx - 19, ty - 1, 2, 3, '#facc15');
    rect(c, cx - 24, ty - 4, 2, 3, '#fde047');
    // Sharp golden-amber spade tip!
    rect(c, cx - 31, ty - 8, 5, 6, '#f59e0b');
    rect(c, cx - 33, ty - 7, 4, 4, '#facc15');
    rect(c, cx - 34, ty - 6, 2, 2, '#fef08a');
    px(c, cx - 30, ty - 7, '#ffffff');
  } else if (species === 'deer') {
    // Short fluffy upturned deer tail with bright snowy underside
    const ty = baseY - 1 + Math.round(wag * 0.5);
    fillEllipse(c, cx - 12, ty + 1, 5, 4, '#ffffff');
    fillEllipse(c, cx - 11, ty - 1, 5, 3, fur.base);
    rect(c, cx - 13, ty - 2, 4, 2, fur.hi);
    rect(c, cx - 15, ty + 2, 3, 2, '#e2e8f0');
  }
}

// ============================================================================
//  LAYER 2: LEGS, PAWS, CLOVEN HOOVES, BOOTS & ARMS
// ============================================================================

function drawLegsAndFeet(
  c: CanvasRenderingContext2D,
  config: CharacterConfig,
  profile: SpeciesProfile,
  cx: number,
  leftLegY: number,
  rightLegY: number,
  fur: ColorRamp,
  skin: ColorRamp,
  pants: ColorRamp,
  out: ColorRamp
) {
  const sp = config.species;
  const footTopBase = 89 - profile.footH;

  for (const side of [-1, 1] as const) {
    const dy = side === -1 ? leftLegY : rightLegY;
    const legX =
      side === -1
        ? cx - profile.legGap - profile.legW
        : cx + profile.legGap;
    const legY = profile.legTop + dy;
    const legH = Math.max(4, footTopBase - profile.legTop + 2);

    // Pants / thigh segment
    const isPandaLeg = sp === 'panda';
    const legBaseCol = isPandaLeg ? '#1e293b' : pants.base;
    const legHiCol = isPandaLeg ? '#334155' : pants.hi;
    const legShCol = isPandaLeg ? '#0f172a' : pants.sh;

    rect(c, legX, legY, profile.legW, legH, legBaseCol);
    // Inner highlight & outer shadow
    rect(c, legX + (side === -1 ? 1 : 0), legY, 2, legH, legHiCol);
    rect(c, legX + (side === -1 ? 0 : profile.legW - 2), legY, 2, legH, legShCol);

    // Cyber shin-guard accent
    if (config.outfitStyle === 'cyber') {
      rect(c, legX, legY + 3, profile.legW, 4, '#1e293b');
      rect(c, legX + 1, legY + 4, profile.legW - 2, 2, '#38bdf8');
    } else if (config.outfitStyle === 'overalls') {
      // Rolled denim cuff
      rect(c, legX, legY + legH - 3, profile.legW, 2, pants.hi2);
    }

    // Species-specific foot / paw / hoof!
    const fy = footTopBase + dy;
    const fw = profile.footW;
    const fh = profile.footH;
    const fx =
      side === -1
        ? legX + profile.legW - fw + 1
        : legX - 1;

    if (sp === 'deer') {
      // Delicate dark cloven cervine hooves!
      rect(c, legX, fy - 3, profile.legW, 4, fur.base);
      rect(c, legX + 1, fy - 3, 2, 3, fur.hi);
      // Tapered glossy dark hoof
      rect(c, fx, fy + 1, fw, fh - 1, '#2d1a12');
      rect(c, fx + 1, fy + 1, fw - 2, 2, '#5c3828');
      rect(c, fx, fy + fh - 2, fw, 2, '#1a0e09');
      // Cloven hoof split cleft pixel!
      px(c, fx + Math.floor(fw / 2), fy + fh - 1, '#784c38');
      px(c, fx + Math.floor(fw / 2), fy + fh - 2, '#0f0805');
    } else if (sp === 'bunny') {
      // Big plush bouncy padded bunny paws!
      rect(c, fx, fy, fw, fh, fur.base);
      rect(c, fx + 1, fy, fw - 2, 2, fur.hi);
      rect(c, fx, fy + fh - 2, fw, 2, fur.sh);
      // Soft snowy toe tips & cute toe dividers
      rect(c, fx + 1, fy + 2, fw - 2, 3, skin.base);
      px(c, fx + 3, fy + 3, fur.sh2);
      px(c, fx + fw - 4, fy + 3, fur.sh2);
      // Tiny pink paw-pad peek when lifting foot!
      if (dy < 0) {
        rect(c, fx + 3, fy + fh - 2, fw - 6, 2, '#f9a8d4');
      }
    } else if (sp === 'fox') {
      // Sleek dark charcoal fox-stockings + dainty paws!
      rect(c, legX, fy - 3, profile.legW, 4, '#27272a');
      rect(c, fx, fy, fw, fh, '#1e293b');
      rect(c, fx + 1, fy + 1, fw - 2, 2, '#334155');
      rect(c, fx, fy + fh - 2, fw, 2, '#0f172a');
      // Tiny crisp toe separators
      px(c, fx + 2, fy + fh - 2, '#475569');
      px(c, fx + fw - 3, fy + fh - 2, '#475569');
    } else if (sp === 'bear') {
      // Heavy sturdy padded bear paws with subtle claw glints!
      rect(c, fx, fy, fw, fh, fur.sh);
      rect(c, fx + 1, fy, fw - 2, fh - 2, fur.base);
      rect(c, fx + 2, fy + 1, fw - 4, 2, fur.hi);
      rect(c, fx, fy + fh - 2, fw, 2, fur.sh2);
      // Three ivory bear claw dots
      px(c, fx + 2, fy + fh - 2, '#fde68a');
      px(c, fx + Math.floor(fw / 2), fy + fh - 2, '#fde68a');
      px(c, fx + fw - 3, fy + fh - 2, '#fde68a');
    } else if (sp === 'panda') {
      // Sturdy charcoal-black panda feet!
      rect(c, fx, fy, fw, fh, '#1e293b');
      rect(c, fx + 1, fy, fw - 2, 2, '#334155');
      rect(c, fx, fy + fh - 2, fw, 2, '#0f172a');
      px(c, fx + 3, fy + fh - 2, '#475569');
      px(c, fx + fw - 4, fy + fh - 2, '#475569');
    } else if (sp === 'wolf') {
      // Rugged athletic fur-cuffed wolf boots/paws!
      rect(c, fx, fy - 1, fw, 2, '#e2e8f0'); // Fur boot cuff
      rect(c, fx, fy + 1, fw, fh - 1, '#3b2416');
      rect(c, fx + 1, fy + 1, fw - 2, 2, '#6b4226');
      rect(c, fx, fy + fh - 2, fw, 2, '#23140e');
      // Strap buckle + claw accent
      rect(c, fx + 2, fy + 2, 2, 1, '#facc15');
    } else if (sp === 'dragon') {
      // Sleek scaled draconic boots with ivory talon claws!
      rect(c, fx, fy, fw, fh, fur.sh);
      rect(c, fx + 1, fy, fw - 2, fh - 2, fur.base);
      rect(c, fx + 1, fy + 1, fw - 3, 2, fur.hi);
      rect(c, fx, fy + fh - 2, fw, 2, fur.sh2);
      // Sharp ivory talons
      px(c, fx + 1, fy + fh - 1, '#fef9c3');
      px(c, fx + Math.floor(fw / 2), fy + fh - 1, '#fef9c3');
      px(c, fx + fw - 2, fy + fh - 1, '#fef9c3');
    } else if (sp === 'cat') {
      // Dainty feline paws with soft cuff
      rect(c, fx, fy, fw, fh, fur.base);
      rect(c, fx + 1, fy, fw - 2, 2, fur.hi);
      rect(c, fx + 1, fy + 2, fw - 2, 2, skin.base);
      rect(c, fx, fy + fh - 1, fw, 1, fur.sh2);
      px(c, fx + 2, fy + fh - 2, fur.sh);
      px(c, fx + fw - 3, fy + fh - 2, fur.sh);
    } else {
      // Human neat cuffed adventurer leather boots
      rect(c, fx, fy - 1, fw, 2, out.sh);
      rect(c, fx, fy + 1, fw, fh - 1, '#5c3317');
      rect(c, fx + 1, fy + 1, fw - 2, 2, '#8b522c');
      rect(c, fx + 2, fy + 1, 2, 1, '#c08253');
      rect(c, fx, fy + fh - 2, fw, 2, '#361b0b');
    }
  }
}

// ============================================================================
//  LAYER 1.5: FLOWING BACK CLOAK CAPE (DRAWN BEHIND LEGS & TORSO — ZERO CLIP!)
// ============================================================================

function drawBackCloakCape(
  c: CanvasRenderingContext2D,
  profile: SpeciesProfile,
  cx: number,
  bobY: number,
  walkPhase: number,
  out: ColorRamp
) {
  const top = profile.torsoTop + bobY;
  const bot = top + profile.torsoH;
  const capeTop = top + 2;
  const capeBot = Math.min(85, bot + 10);
  const totalH = Math.max(1, capeBot - capeTop);
  const billow = walkPhase === 1 ? 2 : walkPhase === 3 ? -1 : 0;

  // Flowing cape billows softly behind the back (shifted slightly leftward since sprite faces right)
  for (let y = capeTop; y <= capeBot; y++) {
    const t = (y - capeTop) / totalH;
    const shiftBack = Math.round(-1.5 - t * (3.2 + billow * 0.6));
    const halfW = Math.round(profile.shoulderHalfW + 1.5 + t * (5.5 + billow * 0.5));
    const leftX = Math.max(3, cx + shiftBack - halfW);
    const rightX = Math.min(HIRES_CHAR_W - 4, cx + shiftBack + halfW - 1);

    // Rich dark inner cape lining behind the legs + outer draped folds
    const isBottomShadow = y >= capeBot - 1;
    const rowColor = isBottomShadow ? out.sh2 : t > 0.35 ? out.sh2 : out.sh;
    hline(c, leftX, rightX, y, rowColor);

    // Outer cape edge folds (brighter crimson/tint along trailing edges for depth)
    if (rightX - leftX >= 6) {
      hline(c, leftX, leftX + 2, y, out.sh);
      hline(c, leftX + 1, leftX + 1, y, out.base);
      hline(c, rightX - 2, rightX, y, out.sh);
      // Subtle trailing back pleat highlight
      const pleatX = leftX + Math.round((rightX - leftX) * 0.28);
      if (y > capeTop + 3 && y < capeBot - 2) {
        px(c, pleatX, y, out.base);
      }
    }
  }

  // Gold embroidered trailing cape hem (cleanly behind feet!)
  const hemY = capeBot - 2;
  const hemShift = Math.round(-1.5 - 0.92 * (3.2 + billow * 0.6));
  const hemHW = Math.round(profile.shoulderHalfW + 1.5 + 0.92 * (5.5 + billow * 0.5));
  const hemL = Math.max(3, cx + hemShift - hemHW);
  const hemR = Math.min(HIRES_CHAR_W - 4, cx + hemShift + hemHW - 1);
  hline(c, hemL + 1, hemR - 1, hemY, '#facc15');
  hline(c, hemL + 2, hemR - 2, hemY + 1, '#ca8a04');
}

// ============================================================================
//  LAYER 3: SCULPTED TORSO, ARMS & ALL 6 OUTFITS (DYNAMICALLY FITTED)
// ============================================================================

function drawTorsoAndOutfit(
  c: CanvasRenderingContext2D,
  config: CharacterConfig,
  profile: SpeciesProfile,
  cx: number,
  bobY: number,
  walkPhase: number,
  fur: ColorRamp,
  skin: ColorRamp,
  out: ColorRamp,
  pants: ColorRamp
) {
  const sp = config.species;
  const top = profile.torsoTop + bobY;
  const bot = top + profile.torsoH;

  // Sculpted neck connecting head to torso
  if (profile.neckH > 0) {
    const neckRamp = profile.isFurry ? fur : skin;
    const ny = top - profile.neckH;
    rect(c, cx - profile.neckHalfW, ny, profile.neckHalfW * 2, profile.neckH + 2, neckRamp.base);
    rect(c, cx - profile.neckHalfW, ny, profile.neckHalfW * 2, 2, neckRamp.sh); // Cast shadow under chin
    if (sp === 'dragon') {
      // Pale ribbed dragon neck scales
      rect(c, cx - 2, ny + 1, 4, profile.neckH + 1, skin.base);
      hline(c, cx - 2, cx + 1, ny + 2, skin.sh);
    } else if (sp === 'deer') {
      // Soft cream deer throat highlight
      rect(c, cx - 1, ny + 1, 2, profile.neckH + 1, skin.base);
    }
  }

  // Base sculpted torso silhouette (adapts to wolf V-taper, bear/panda broad belly, deer narrow!)
  const torsoHalfWAt = (t: number): number => {
    const linear = profile.shoulderHalfW * (1 - t) + profile.waistHalfW * t;
    const belly = Math.sin(t * Math.PI) * profile.bellyBulge;
    // Slight rounding at top shoulder corners
    const shoulderRound = t < 0.14 ? -1.5 * (1 - t / 0.14) : 0;
    return Math.max(4, linear + belly + shoulderRound);
  };

  fillSculptedShape(c, cx, top, bot, torsoHalfWAt, out, {
    highlightRows: 3,
    shadowRows: 3,
    rimLeftHi: true,
  });

  // Species-specific chest markings that interact naturally with the outfit
  if (sp === 'panda') {
    // Iconic charcoal-black panda shoulder saddle / yoke across upper chest!
    for (let y = top; y <= top + 6; y++) {
      const t = (y - top) / Math.max(1, profile.torsoH);
      const hw = Math.round(torsoHalfWAt(t));
      hline(c, cx - hw, cx + hw - 1, y, '#1e293b');
      if (y === top + 1) hline(c, cx - hw + 2, cx + hw - 3, y, '#334155');
    }
  } else if (sp === 'bear') {
    // Subtle cozy cream belly oval peeking softly on sweater/hoodie chest center
    if (config.outfitStyle === 'hoodie' || config.outfitStyle === 'sweater') {
      fillEllipse(c, cx, top + Math.round(profile.torsoH * 0.48), 5, 4, skin.base);
      fillEllipse(c, cx, top + Math.round(profile.torsoH * 0.45), 3, 2, skin.hi);
    }
  } else if (sp === 'dragon') {
    // Segmented ribbed pale dragon chest plates at neckline!
    rect(c, cx - 4, top, 8, 7, skin.base);
    hline(c, cx - 3, cx + 2, top + 2, skin.sh);
    hline(c, cx - 3, cx + 2, top + 4, skin.sh);
    hline(c, cx - 2, cx + 1, top + 6, skin.sh);
  } else if (sp === 'bunny') {
    // Fluffy snowy chest puff at collar
    fillEllipse(c, cx, top + 2, 5, 3, skin.base);
    rect(c, cx - 3, top + 1, 6, 2, skin.hi2);
  }

  // ---- OUTFIT STYLE DETAILS (fitted to profile.shoulderHalfW / waistHalfW / torsoH) ----
  const midY = top + Math.round(profile.torsoH * 0.5);
  const wMid = Math.round(torsoHalfWAt(0.5));

  if (config.outfitStyle === 'hoodie') {
    // Sculpted hood collar rim
    hline(c, cx - 6, cx + 5, top + 1, out.sh2);
    hline(c, cx - 5, cx + 4, top + 2, out.hi2);
    // White hood drawstrings with silver aglet tips
    rect(c, cx - 4, top + 2, 2, 8, '#f8fafc');
    rect(c, cx + 3, top + 2, 2, 8, '#f8fafc');
    px(c, cx - 4, top + 10, '#94a3b8');
    px(c, cx + 3, top + 10, '#94a3b8');
    // Kangaroo front pocket with stitched bevel
    const pokW = Math.max(10, Math.round(wMid * 1.1));
    const pokX = cx - Math.floor(pokW / 2);
    const pokY = bot - 9;
    rect(c, pokX, pokY, pokW, 7, out.sh);
    rect(c, pokX + 1, pokY + 1, pokW - 2, 5, out.base);
    hline(c, pokX + 1, pokX + pokW - 2, pokY + 1, out.hi);
    // Ribbed bottom hem
    hline(c, cx - profile.waistHalfW + 1, cx + profile.waistHalfW - 2, bot - 1, out.sh2);
  } else if (config.outfitStyle === 'overalls') {
    // Denim straps + chest bib + golden buckles!
    const strapOff = Math.max(4, Math.round(profile.shoulderHalfW * 0.52));
    rect(c, cx - strapOff - 2, top, 3, 10, pants.base);
    rect(c, cx - strapOff - 1, top, 1, 9, pants.hi);
    rect(c, cx + strapOff - 1, top, 3, 10, pants.base);
    rect(c, cx + strapOff, top, 1, 9, pants.hi);
    // Overall bib & lower body
    const bibHW = Math.max(6, Math.round(wMid * 0.78));
    rect(c, cx - bibHW, top + 7, bibHW * 2, bot - (top + 7), pants.base);
    rect(c, cx - bibHW + 2, top + 9, bibHW * 2 - 4, 6, pants.hi);
    // Stitched pocket line
    hline(c, cx - bibHW + 2, cx + bibHW - 3, top + 9, pants.sh2);
    hline(c, cx - bibHW + 2, cx + bibHW - 3, top + 14, pants.sh);
    // Shiny golden brass overall buckle buttons!
    rect(c, cx - strapOff - 1, top + 7, 2, 2, '#facc15');
    px(c, cx - strapOff - 1, top + 7, '#fef9c3');
    rect(c, cx + strapOff - 1, top + 7, 2, 2, '#facc15');
    px(c, cx + strapOff - 1, top + 7, '#fef9c3');
  } else if (config.outfitStyle === 'cloak') {
    // Ornate golden mantle collar & glowing ruby gem brooch!
    const collarHW = Math.min(profile.shoulderHalfW, 10);
    for (let y = top; y <= top + 4; y++) {
      const cw = Math.max(4, collarHW - (y - top));
      hline(c, cx - cw, cx + cw - 1, y, y === top + 4 ? '#ca8a04' : '#facc15');
    }
    rect(c, cx - 2, top + 2, 4, 4, '#e11d48');
    rect(c, cx - 1, top + 2, 2, 2, '#fda4af');
    px(c, cx - 1, top + 2, '#ffffff');
    // Vertical magic robe embroidery stripe
    rect(c, cx - 1, top + 7, 2, profile.torsoH - 9, '#fde047');
  } else if (config.outfitStyle === 'plaid') {
    // Rich tartan flannel weave adapted to torso width
    for (let y = top + 1; y <= bot - 1; y++) {
      const t = (y - top) / Math.max(1, profile.torsoH);
      const hw = Math.round(torsoHalfWAt(t));
      const isHorizStripe = (y - top) % 5 === 2;
      const isHorizThin = (y - top) % 5 === 4;
      for (let x = cx - hw + 1; x <= cx + hw - 2; x++) {
        const isVertStripe = Math.abs(x - cx) % 5 === 2;
        if (isHorizStripe && isVertStripe) {
          px(c, x, y, out.sh2);
        } else if (isHorizStripe || isVertStripe) {
          px(c, x, y, out.sh);
        } else if (isHorizThin) {
          px(c, x, y, out.hi);
        }
      }
    }
    // Crisp folded collar & center button placket
    rect(c, cx - 5, top, 4, 3, out.hi2);
    rect(c, cx + 1, top, 4, 3, out.hi2);
    rect(c, cx - 1, top + 2, 2, profile.torsoH - 4, out.sh2);
    for (let by = top + 4; by < bot - 3; by += 4) {
      px(c, cx, by, '#fef3c7');
    }
  } else if (config.outfitStyle === 'sweater') {
    // Academy collared shirt + crimson ribbon tie + cable-knit vertical ribs!
    for (let x = cx - wMid + 3; x <= cx + wMid - 4; x += 4) {
      for (let y = top + 5; y < bot - 2; y += 2) {
        px(c, x, y, out.hi);
        px(c, x + 1, y + 1, out.sh);
      }
    }
    // Crisp white shirt collar
    rect(c, cx - 6, top, 12, 4, '#ffffff');
    rect(c, cx - 5, top + 3, 10, 1, '#cbd5e1');
    // Academy tie
    rect(c, cx - 2, top + 1, 4, 3, '#e11d48');
    rect(c, cx - 1, top + 4, 2, 6, '#be123c');
    px(c, cx - 1, top + 2, '#fda4af');
    // Ribbed academy stripe at bottom hem
    hline(c, cx - profile.waistHalfW + 1, cx + profile.waistHalfW - 2, bot - 3, '#ffffff');
    hline(c, cx - profile.waistHalfW + 1, cx + profile.waistHalfW - 2, bot - 2, out.sh2);
  } else if (config.outfitStyle === 'cyber') {
    // Sci-fi armored tech-jacket with glowing cyan core & neon piping!
    const plateHW = Math.max(6, Math.round(wMid * 0.8));
    rect(c, cx - plateHW, top + 2, plateHW * 2, profile.torsoH - 5, '#0f172a');
    rect(c, cx - plateHW + 1, top + 3, plateHW * 2 - 2, profile.torsoH - 7, '#1e293b');
    // Glowing armor chest seams
    hline(c, cx - plateHW + 1, cx + plateHW - 2, top + 4, '#334155');
    // Cyan glowing power core
    rect(c, cx - 3, midY - 3, 6, 5, '#0284c7');
    rect(c, cx - 2, midY - 2, 4, 3, '#38bdf8');
    rect(c, cx - 1, midY - 1, 2, 1, '#e0f2fe');
    // Neon shoulder piping
    rect(c, cx - plateHW, top + 2, 2, 5, '#22d3ee');
    rect(c, cx + plateHW - 2, top + 2, 2, 5, '#22d3ee');
  }

  // Leather belt & golden buckle (except overalls which already have brass buckles)
  if (config.outfitStyle !== 'overalls') {
    const beltHW = Math.round(torsoHalfWAt(0.88));
    const beltY = bot - 4;
    hline(c, cx - beltHW, cx + beltHW - 1, beltY, '#452411');
    hline(c, cx - beltHW, cx + beltHW - 1, beltY + 1, '#2d1609');
    hline(c, cx - beltHW + 1, cx + beltHW - 2, beltY + 2, '#5c3317');
    const buckleCol = config.outfitStyle === 'cyber' ? '#38bdf8' : '#facc15';
    rect(c, cx - 2, beltY, 4, 3, buckleCol);
    px(c, cx - 1, beltY, '#ffffff');
  }

  // ---- ARMS, SLEEVES & SPECIES PAWS / HANDS ----
  const armSwing = walkPhase === 1 ? 1 : walkPhase === 3 ? -1 : 0;
  for (const side of [-1, 1] as const) {
    const sw = side === -1 ? armSwing : -armSwing;
    const ax =
      side === -1
        ? cx - profile.shoulderHalfW - profile.armW + 1
        : cx + profile.shoulderHalfW - 1;
    const ay = top + 2 + sw;
    const sleeveH = Math.max(6, profile.armLen - 4);

    // Sleeve (Panda always shows iconic charcoal-black shoulder/arms!)
    const armCol = sp === 'panda' ? '#1e293b' : out.base;
    const armHi = sp === 'panda' ? '#334155' : out.hi;
    const armSh = sp === 'panda' ? '#0f172a' : out.sh;
    rect(c, ax, ay, profile.armW, sleeveH, armCol);
    rect(c, ax, ay, profile.armW, 2, armHi);
    rect(c, ax + (side === -1 ? 0 : profile.armW - 1), ay + 1, 1, sleeveH - 1, armSh);
    // Cuff trim
    rect(c, ax, ay + sleeveH - 2, profile.armW, 2, sp === 'panda' ? '#0f172a' : out.sh2);

    // Hand / Paw / Claw
    const hy = ay + sleeveH;
    const handH = 4;
    if (sp === 'fox') {
      // Dark charcoal fox-stocking forearms & dainty paws
      rect(c, ax, hy - 3, profile.armW, 3, '#27272a');
      rect(c, ax, hy, profile.armW, handH, '#1e293b');
      px(c, ax + 1, hy + 1, '#334155');
    } else if (sp === 'panda') {
      rect(c, ax, hy, profile.armW, handH + 1, '#1e293b');
      rect(c, ax + 1, hy + 1, profile.armW - 2, 2, '#334155');
    } else if (sp === 'bear') {
      // Big padded bear paws with claw glints
      rect(c, ax, hy, profile.armW, handH + 1, fur.base);
      rect(c, ax + 1, hy, profile.armW - 2, 2, fur.hi);
      rect(c, ax, hy + handH, profile.armW, 1, fur.sh2);
      px(c, ax + 1, hy + handH, '#fde68a');
      px(c, ax + profile.armW - 2, hy + handH, '#fde68a');
    } else if (sp === 'wolf') {
      // Athletic clawed lupine paws
      rect(c, ax, hy, profile.armW, handH, fur.base);
      rect(c, ax + 1, hy, profile.armW - 2, 2, fur.hi);
      px(c, ax + 1, hy + handH - 1, '#f8fafc');
      px(c, ax + profile.armW - 2, hy + handH - 1, '#f8fafc');
    } else if (sp === 'dragon') {
      // Clawed dragon hands
      rect(c, ax, hy, profile.armW, handH, fur.base);
      px(c, ax, hy + handH - 1, '#fef9c3');
      px(c, ax + Math.floor(profile.armW / 2), hy + handH - 1, '#fef9c3');
      px(c, ax + profile.armW - 1, hy + handH - 1, '#fef9c3');
    } else if (sp === 'deer') {
      // Delicate slender deer hands/hooves
      rect(c, ax, hy, profile.armW, 2, fur.base);
      rect(c, ax, hy + 2, profile.armW, 2, '#3b2216');
    } else if (profile.isFurry) {
      // Cat & bunny plush paws
      rect(c, ax, hy, profile.armW, handH, fur.base);
      rect(c, ax + 1, hy + 1, Math.max(2, profile.armW - 2), 2, skin.base);
    } else {
      // Human warm hands
      rect(c, ax, hy, profile.armW, handH, skin.base);
      rect(c, ax + 1, hy, Math.max(1, profile.armW - 2), 2, skin.hi);
      rect(c, ax, hy + handH - 1, profile.armW, 1, skin.sh);
    }
  }

  // Wolf shaggy layered fur mane draped OVER collar & shoulders!
  if (sp === 'wolf') {
    const my = top - 3;
    fillEllipse(c, cx, my + 3, 12, 5, '#e2e8f0');
    fillEllipse(c, cx, my + 2, 11, 4, fur.hi);
    // Shaggy pointed fur mane tufts hanging down over chest
    const tufts = [-9, -6, -2, 2, 6, 9];
    for (let i = 0; i < tufts.length; i++) {
      const tx = cx + tufts[i];
      const th = i === 2 || i === 3 ? 6 : 4;
      rect(c, tx - 1, my + 4, 3, th, i % 2 === 0 ? fur.hi2 : '#f1f5f9');
      px(c, tx, my + 4 + th, fur.sh);
    }
  }
}

// ============================================================================
//  LAYER 4: SPECIES EARS / HORNS / ANTLERS (DRAWN BEHIND/INTEGRATED WITH HEAD)
// ============================================================================

function drawSpeciesEarsAndHorns(
  c: CanvasRenderingContext2D,
  species: CharacterSpecies,
  cx: number,
  headY: number,
  fur: ColorRamp,
  skin: ColorRamp
) {
  if (species === 'fox') {
    // HUGE 14px tall triangular fox ears with snowy inner tufts & dark charcoal tips!
    for (const dir of [-1, 1] as const) {
      for (let row = 0; row < 15; row++) {
        const y = headY - 12 + row;
        const w = Math.max(2, Math.round(2 + (row / 14) * 9));
        const ox = 5 + Math.round((1 - row / 14) * 5);
        const x = dir === -1 ? cx - ox - w : cx + ox;
        // Dark charcoal tips on upper 4 rows!
        const col = row < 4 ? '#1e293b' : row < 6 ? fur.sh : fur.base;
        rect(c, x, y, w, 1, col);
        if (row >= 5 && w >= 5) {
          // Outer sunlit rim
          px(c, dir === -1 ? x : x + w - 1, y, fur.hi);
          // Snowy cream inner ear fur!
          const iw = Math.max(2, w - 4);
          const ix = dir === -1 ? x + 3 : x + 1;
          rect(c, ix, y, iw, 1, row > 10 ? skin.hi2 : skin.base);
        }
      }
      // Cute fluffy inner ear-tuft pixels
      const tx = dir === -1 ? cx - 10 : cx + 8;
      rect(c, tx, headY - 2, 2, 2, '#ffffff');
    }
  } else if (species === 'cat') {
    // Perky triangular cat ears (10px tall) with soft pink inner canal
    for (const dir of [-1, 1] as const) {
      for (let row = 0; row < 11; row++) {
        const y = headY - 9 + row;
        const w = Math.max(2, Math.round(2 + (row / 10) * 8));
        const ox = 5 + Math.round((1 - row / 10) * 4);
        const x = dir === -1 ? cx - ox - w : cx + ox;
        rect(c, x, y, w, 1, row < 2 ? fur.hi : fur.base);
        if (row >= 3 && w >= 5) {
          const iw = Math.max(2, w - 4);
          const ix = dir === -1 ? x + 2 : x + 2;
          rect(c, ix, y, iw, 1, row < 6 ? '#fda4af' : '#fbcfe8');
        }
      }
    }
  } else if (species === 'bunny') {
    // VERY TALL 22px sculpted rabbit ears: left upright, right adorably bent at tip!
    // Left upright ear (x: cx - 12..cx - 5, y: headY - 22..headY + 2)
    for (let row = 0; row < 23; row++) {
      const y = headY - 22 + row;
      const t = row / 22;
      const w = Math.round(4 + Math.sin(t * Math.PI) * 3.5);
      const ex = cx - 9 - Math.floor(w / 2) - Math.round((1 - t) * 2);
      rect(c, ex, y, w, 1, row < 3 ? fur.hi : fur.base);
      px(c, ex, y, fur.hi);
      px(c, ex + w - 1, y, fur.sh);
      if (row >= 4 && row <= 19 && w >= 5) {
        rect(c, ex + 2, y, w - 4, 1, row < 11 ? '#f9a8d4' : '#fbcfe8');
      }
    }
    // Right ear: rises to headY - 17 then bends/flops cutely to the right!
    for (let row = 0; row < 18; row++) {
      const y = headY - 17 + row;
      const t = row / 17;
      const w = Math.round(5 + Math.sin(t * Math.PI) * 2.5);
      const ex = cx + 6 + Math.round((1 - t) * 2);
      rect(c, ex, y, w, 1, fur.base);
      px(c, ex + w - 1, y, fur.sh);
      if (row >= 3 && row <= 14 && w >= 5) {
        rect(c, ex + 2, y, w - 4, 1, '#fbcfe8');
      }
    }
    // Cute bent ear tip flopping outward-down!
    drawPixelLine(c, cx + 10, headY - 17, cx + 18, headY - 13, 5, fur.base);
    drawPixelLine(c, cx + 11, headY - 18, cx + 17, headY - 14, 2, fur.hi);
    drawPixelLine(c, cx + 17, headY - 13, cx + 21, headY - 8, 4, fur.base);
    drawPixelLine(c, cx + 18, headY - 11, cx + 20, headY - 8, 2, '#f9a8d4');
  } else if (species === 'wolf') {
    // Tall swept-back dark-edged silver-tipped wolf ears (13px tall)
    for (const dir of [-1, 1] as const) {
      for (let row = 0; row < 14; row++) {
        const y = headY - 12 + row;
        const w = Math.max(2, Math.round(2 + (row / 13) * 9));
        const ox = 6 + Math.round((1 - row / 13) * 6); // Swept back outward
        const x = dir === -1 ? cx - ox - w : cx + ox;
        const col = row < 3 ? '#f1f5f9' : row < 5 ? '#cbd5e1' : fur.base;
        rect(c, x, y, w, 1, col);
        px(c, dir === -1 ? x : x + w - 1, y, fur.sh2); // Dark outer ear edge
        if (row >= 5 && w >= 5) {
          const iw = Math.max(2, w - 4);
          const ix = dir === -1 ? x + 3 : x + 1;
          rect(c, ix, y, iw, 1, skin.base);
        }
      }
    }
  } else if (species === 'bear') {
    // Small plush rounded cupped bear ears on upper corners
    for (const dir of [-1, 1] as const) {
      const ecx = cx + dir * 13;
      const ecy = headY + 1;
      fillEllipse(c, ecx, ecy, 5, 5, fur.base);
      fillEllipse(c, ecx - dir, ecy - 2, 3, 2, fur.hi);
      fillEllipse(c, ecx, ecy + 1, 3, 3, skin.base);
      px(c, ecx, ecy + 1, skin.sh);
    }
  } else if (species === 'panda') {
    // Iconic round charcoal-black panda ears
    for (const dir of [-1, 1] as const) {
      const ecx = cx + dir * 13;
      const ecy = headY + 1;
      fillEllipse(c, ecx, ecy, 5, 5, '#1e293b');
      fillEllipse(c, ecx - dir, ecy - 2, 3, 2, '#334155');
      fillEllipse(c, ecx, ecy + 1, 2, 2, '#0f172a');
    }
  } else if (species === 'dragon') {
    // Swept-back curved spiral ivory/gold dragon horns (14px tall) + finned side ear frills!
    for (const dir of [-1, 1] as const) {
      // Spiral horn curving outward & upward
      const pts: [number, number, number][] = [
        [cx + dir * 7, headY + 1, 4],
        [cx + dir * 10, headY - 3, 4],
        [cx + dir * 13, headY - 8, 3],
        [cx + dir * 15, headY - 12, 2],
        [cx + dir * 14, headY - 14, 1],
      ];
      for (let i = 0; i < pts.length - 1; i++) {
        const col = i === 0 ? '#b45309' : i === 1 ? '#d97706' : i === 2 ? '#f59e0b' : '#fef08a';
        drawPixelLine(c, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], pts[i][2], col);
      }
      // Horn spiral ridge highlights
      px(c, cx + dir * 9, headY - 2, '#fef08a');
      px(c, cx + dir * 12, headY - 6, '#fef9c3');
      px(c, cx + dir * 14, headY - 11, '#ffffff');

      // Swept-back finned dragon ear frills on sides of head!
      const fx = dir === -1 ? cx - 19 : cx + 13;
      rect(c, fx, headY + 8, 6, 4, fur.base);
      rect(c, fx + (dir === -1 ? -2 : 4), headY + 6, 4, 3, fur.hi);
      rect(c, fx + (dir === -1 ? -1 : 3), headY + 11, 4, 2, fur.sh);
      px(c, dir === -1 ? fx - 1 : fx + 6, headY + 7, skin.base);
    }
  } else if (species === 'deer') {
    // Wide graceful HORIZONTAL leaf-shaped deer ears!
    for (const dir of [-1, 1] as const) {
      const ex = dir === -1 ? cx - 20 : cx + 10;
      // Leaf-shaped ear extending horizontally
      rect(c, ex, headY + 6, 10, 4, fur.base);
      rect(c, ex + (dir === -1 ? 2 : 0), headY + 5, 8, 2, fur.hi);
      rect(c, ex + (dir === -1 ? 2 : 0), headY + 10, 7, 1, fur.sh);
      // Soft rosy-cream ear interior
      rect(c, ex + (dir === -1 ? 2 : 2), headY + 7, 6, 2, '#fbcfe8');
      px(c, dir === -1 ? ex : ex + 9, headY + 7, fur.sh2);
    }

    // Tall sculpted branching mahogany antlers adorned with tiny pink sakura blossoms!
    for (const dir of [-1, 1] as const) {
      // Main beam rising & sweeping outward
      drawPixelLine(c, cx + dir * 5, headY + 1, cx + dir * 9, headY - 7, 2, '#78350f');
      drawPixelLine(c, cx + dir * 9, headY - 7, cx + dir * 14, headY - 15, 2, '#92400e');
      // Highlight edge along antler beam
      drawPixelLine(c, cx + dir * 5, headY, cx + dir * 13, headY - 14, 1, '#d97706');
      // Inner brow tine
      drawPixelLine(c, cx + dir * 7, headY - 5, cx + dir * 5, headY - 11, 2, '#b45309');
      px(c, cx + dir * 5, headY - 12, '#f59e0b');
      // Outer upper tine
      drawPixelLine(c, cx + dir * 11, headY - 10, cx + dir * 17, headY - 12, 2, '#b45309');
      px(c, cx + dir * 17, headY - 13, '#f59e0b');
      // Crown fork tip
      px(c, cx + dir * 14, headY - 16, '#fbbf24');
    }
    // Delicate pink sakura blossoms blooming on right antler & left brow tine!
    rect(c, cx + 13, headY - 12, 4, 4, '#f9a8d4');
    rect(c, cx + 14, headY - 13, 2, 6, '#f9a8d4');
    rect(c, cx + 14, headY - 11, 2, 2, '#fef08a'); // blossom stamen
    px(c, cx + 15, headY - 12, '#ffffff');
    // Second smaller sakura bud on left antler
    rect(c, cx - 12, headY - 9, 3, 3, '#fbcfe8');
    px(c, cx - 11, headY - 8, '#f472b6');
  }
}

// ============================================================================
//  LAYER 5: RADICALLY DISTINCT SPECIES HEAD SHAPES, MUZZLES, EYES & HAIR
// ============================================================================

function getHeadHalfWidthFn(species: CharacterSpecies, maxHW: number): (t: number) => number {
  switch (species) {
    case 'fox':
      // Unmistakable V-shaped diamond fox face: narrow brow, WIDE fluffy cheeks at t=0.58, sharp pointed chin!
      return (t) => {
        if (t < 0.25) return maxHW * (0.58 + (t / 0.25) * 0.28);
        if (t < 0.6) return maxHW * (0.86 + ((t - 0.25) / 0.35) * 0.16);
        const u = (t - 0.6) / 0.4;
        return maxHW * (1.02 * (1 - u * 0.7)); // Tapers sharply to narrow pointed fox chin!
      };
    case 'cat':
      // Compact round-oval feline face with soft lateral cheek puffs
      return (t) => {
        const oval = Math.sin(Math.pow(t, 0.85) * Math.PI);
        const cheekPuff = Math.exp(-Math.pow((t - 0.62) / 0.22, 2)) * 0.16;
        return maxHW * Math.min(1.04, 0.36 + oval * 0.64 + cheekPuff);
      };
    case 'bunny':
      // Pear-shaped plush chubby lower cheeks (narrower forehead, super plump cheeks!)
      return (t) => {
        if (t < 0.35) return maxHW * (0.52 + (t / 0.35) * 0.28);
        if (t < 0.72) return maxHW * (0.8 + ((t - 0.35) / 0.37) * 0.24);
        const u = (t - 0.72) / 0.28;
        return maxHW * (1.04 * (1 - u * 0.38));
      };
    case 'wolf':
      // Angular chiseled lupine head: strong brow, dramatic cheek angle, bold tapered snout jaw
      return (t) => {
        if (t < 0.22) return maxHW * (0.64 + (t / 0.22) * 0.24);
        if (t < 0.56) return maxHW * (0.88 + ((t - 0.22) / 0.34) * 0.14);
        const u = (t - 0.56) / 0.44;
        return maxHW * (1.02 - u * 0.56);
      };
    case 'bear':
      // Large broad full-cheeked rounded bear head (widest & plush!)
      return (t) => {
        const dome = Math.sin(t * Math.PI);
        return maxHW * (0.56 + dome * 0.46);
      };
    case 'panda':
      // Wide round plush snowy panda head (extra wide at cheeks!)
      return (t) => {
        const dome = Math.sin(Math.pow(t, 0.9) * Math.PI);
        const cheek = Math.exp(-Math.pow((t - 0.58) / 0.28, 2)) * 0.12;
        return maxHW * Math.min(1.05, 0.54 + dome * 0.44 + cheek);
      };
    case 'dragon':
      // Sculpted angular dragon head with defined brow ridge & tapered lower snout
      return (t) => {
        if (t < 0.3) return maxHW * (0.66 + (t / 0.3) * 0.28);
        if (t < 0.62) return maxHW * (0.94 - ((t - 0.3) / 0.32) * 0.08);
        const u = (t - 0.62) / 0.38;
        return maxHW * (0.86 - u * 0.36);
      };
    case 'deer':
      // Delicate narrow tapered oval cervine face!
      return (t) => {
        if (t < 0.32) return maxHW * (0.64 + (t / 0.32) * 0.34);
        const u = (t - 0.32) / 0.68;
        return maxHW * (0.98 * (1 - u * 0.52));
      };
    case 'human':
    default:
      // Smooth anime oval chin
      return (t) => {
        if (t < 0.28) return maxHW * (0.62 + (t / 0.28) * 0.35);
        if (t < 0.68) return maxHW * (0.97 - ((t - 0.28) / 0.4) * 0.06);
        const u = (t - 0.68) / 0.32;
        return maxHW * (0.91 * (1 - u * 0.52));
      };
  }
}

function drawHeadAndFace(
  c: CanvasRenderingContext2D,
  config: CharacterConfig,
  profile: SpeciesProfile,
  cx: number,
  headY: number,
  sleepingHeadOnly: boolean,
  fur: ColorRamp,
  skin: ColorRamp
) {
  const sp = config.species;
  const headBot = headY + profile.headH;
  const [fr, fg, fb] = hexToRgb(config.hairColor);
  const furLuma = fr * 0.299 + fg * 0.587 + fb * 0.114;
  const headRamp =
    sp === 'panda'
      ? furLuma >= 185
        ? fur
        : makeRamp('#f8fafc') // Keep iconic panda snowy-white face so charcoal eye patches always pop!
      : profile.isFurry
      ? fur
      : skin;

  // Back hair layer for human long styles (twintails / curly / bob) behind face
  if (!profile.isFurry) {
    if (config.hairStyle === 'twintails') {
      for (const dir of [-1, 1] as const) {
        const tx = dir === -1 ? cx - 21 : cx + 15;
        rect(c, tx, headY + 9, 6, 25, fur.base);
        rect(c, tx + (dir === -1 ? 1 : 2), headY + 11, 2, 19, fur.hi);
        rect(c, tx + (dir === -1 ? 0 : 4), headY + 14, 2, 18, fur.sh);
        rect(c, tx + 1, headY + 33, 4, 3, fur.sh2);
        // Cute crimson hair ties
        rect(c, dir === -1 ? cx - 16 : cx + 12, headY + 8, 4, 4, '#f43f5e');
        px(c, dir === -1 ? cx - 15 : cx + 13, headY + 9, '#fda4af');
      }
    } else if (config.hairStyle === 'curly') {
      for (const dir of [-1, 1] as const) {
        const tx = dir === -1 ? cx - 19 : cx + 12;
        fillEllipse(c, tx + 3, headY + 13, 5, 6, fur.base);
        fillEllipse(c, tx + 3, headY + 21, 6, 6, fur.sh);
        fillEllipse(c, tx + 3, headY + 12, 3, 3, fur.hi);
      }
    } else if (config.hairStyle === 'bob') {
      for (const dir of [-1, 1] as const) {
        const tx = dir === -1 ? cx - 17 : cx + 11;
        rect(c, tx, headY + 10, 6, 17, fur.base);
        rect(c, tx + (dir === -1 ? 1 : 3), headY + 12, 2, 12, fur.hi);
        rect(c, tx, headY + 24, 6, 3, fur.sh);
      }
    }
  }

  // Main sculpted head silhouette!
  const hwFn = getHeadHalfWidthFn(sp, profile.headMaxHalfW);
  fillSculptedShape(c, cx, headY, headBot, hwFn, headRamp, {
    highlightRows: 3,
    shadowRows: 3,
    rimLeftHi: true,
  });

  // ---- SPECIES CHEEK RUFFS, MARKINGS & MUZZLE / SNOUT SCULPTING ----
  const eyeY = headY + (profile.eyeY - profile.headTop);
  const noseY = headY + (profile.noseY - profile.headTop);
  const mouthY = headY + (profile.mouthY - profile.headTop);

  if (sp === 'fox') {
    // Dramatic pointed fox cheek ruffs sticking out laterally!
    for (const dir of [-1, 1] as const) {
      const rx = dir === -1 ? cx - 17 : cx + 13;
      rect(c, rx, headY + 12, 4, 4, fur.base);
      rect(c, rx + (dir === -1 ? -2 : 3), headY + 13, 3, 2, fur.hi);
      rect(c, rx + (dir === -1 ? 0 : 1), headY + 16, 3, 2, skin.base);
    }
    // Cream-white lower cheeks & prominent pointed fox muzzle!
    fillSculptedShape(
      c,
      cx,
      headY + 13,
      headBot,
      (t) => Math.max(2, 11 * (1 - t * 0.72)),
      skin,
      { highlightRows: 2, shadowRows: 2, rimLeftHi: false }
    );
    // Cute triangular black button fox nose + smile!
    rect(c, cx - 2, noseY - 1, 4, 2, '#1e1512');
    rect(c, cx - 1, noseY + 1, 2, 1, '#1e1512');
    px(c, cx - 1, noseY - 1, '#64748b'); // Wet nose shine
    px(c, cx, mouthY - 1, '#4a2b1d');
    hline(c, cx - 2, cx + 1, mouthY, '#4a2b1d');
    // Subtle fox forelock fur tuft
    rect(c, cx - 3, headY - 1, 6, 3, fur.hi);
    px(c, cx - 1, headY - 2, fur.hi2);
  } else if (sp === 'cat') {
    // Soft feline cheek puffs & dainty muzzle pad
    for (const dir of [-1, 1] as const) {
      rect(c, dir === -1 ? cx - 15 : cx + 12, headY + 12, 3, 4, fur.base);
    }
    fillEllipse(c, cx, noseY + 1, 6, 4, skin.base);
    fillEllipse(c, cx, noseY, 4, 2, skin.hi2);
    // Dainty pink diamond cat nose
    rect(c, cx - 2, noseY - 1, 4, 2, '#fb7185');
    px(c, cx, noseY + 1, '#e11d48');
    px(c, cx - 1, noseY - 1, '#fecdd3');
    // Classic cute `:3` w-mouth!
    px(c, cx - 3, mouthY, '#4a251d');
    px(c, cx - 2, mouthY + 1, '#4a251d');
    px(c, cx - 1, mouthY + 1, '#4a251d');
    px(c, cx, mouthY, '#4a251d');
    px(c, cx + 1, mouthY + 1, '#4a251d');
    px(c, cx + 2, mouthY + 1, '#4a251d');
    px(c, cx + 3, mouthY, '#4a251d');
    // 3 delicate 1px whiskers on EACH cheek!
    for (const dir of [-1, 1] as const) {
      const wx0 = cx + dir * 10;
      drawPixelLine(c, wx0, noseY - 1, wx0 + dir * 7, noseY - 2, 1, '#3b241a');
      drawPixelLine(c, wx0, noseY + 1, wx0 + dir * 8, noseY + 1, 1, '#3b241a');
      drawPixelLine(c, wx0, noseY + 3, wx0 + dir * 7, noseY + 4, 1, '#3b241a');
    }
    // Forehead tabby/fluff tuft
    rect(c, cx - 2, headY + 1, 1, 3, fur.sh);
    rect(c, cx + 1, headY + 1, 1, 3, fur.sh);
  } else if (sp === 'bunny') {
    // Plush chubby bunny lower cheeks & snowy muzzle
    fillEllipse(c, cx, noseY + 2, 7, 4, skin.base);
    fillEllipse(c, cx, noseY + 1, 5, 2, skin.hi2);
    // Cute tiny pink Y-nose
    rect(c, cx - 1, noseY - 1, 3, 2, '#f472b6');
    px(c, cx, noseY + 1, '#db2777');
    // Tiny white buck-tooth smile!
    hline(c, cx - 2, cx + 2, mouthY, '#593326');
    rect(c, cx - 1, mouthY + 1, 2, 2, '#ffffff');
    // Fluffy bunny forelock tuft
    rect(c, cx - 3, headY - 1, 6, 3, fur.hi);
    px(c, cx, headY - 2, fur.hi2);
  } else if (sp === 'wolf') {
    // Dramatic swept-back shaggy lupine cheek ruffs!
    for (const dir of [-1, 1] as const) {
      const rx = dir === -1 ? cx - 17 : cx + 13;
      rect(c, rx, headY + 11, 4, 6, fur.base);
      rect(c, rx + (dir === -1 ? -2 : 3), headY + 12, 3, 3, '#e2e8f0');
      rect(c, rx + (dir === -1 ? -1 : 2), headY + 16, 3, 2, fur.sh);
    }
    // Silver aurora forehead diamond crest
    rect(c, cx - 2, headY + 3, 4, 4, '#e2e8f0');
    rect(c, cx - 1, headY + 2, 2, 2, '#ffffff');
    // Bold broad tapered wolf muzzle!
    fillSculptedShape(
      c,
      cx,
      noseY - 3,
      headBot,
      (t) => Math.max(4, 9 * (1 - t * 0.4)),
      skin,
      { highlightRows: 2, shadowRows: 2, rimLeftHi: false }
    );
    // Bold charcoal wolf nose + confident grin with gleaming white fang!
    rect(c, cx - 3, noseY - 2, 6, 3, '#1e293b');
    rect(c, cx - 2, noseY + 1, 4, 1, '#0f172a');
    rect(c, cx - 2, noseY - 2, 2, 1, '#64748b'); // Nose highlight
    hline(c, cx - 4, cx + 3, mouthY, '#2d1a14');
    // Confident wolf fang gleam on right!
    rect(c, cx + 2, mouthY + 1, 2, 2, '#ffffff');
    // Wild swept wolf head-crest tuft
    rect(c, cx - 4, headY - 2, 7, 3, fur.hi);
    rect(c, cx - 2, headY - 3, 4, 2, '#f1f5f9');
  } else if (sp === 'bear') {
    // BIG prominent rounded oval tan/cream bear snout!
    fillEllipse(c, cx, noseY + 2, 8, 5, skin.base);
    fillEllipse(c, cx, noseY, 6, 3, skin.hi2);
    fillEllipse(c, cx, noseY + 5, 7, 2, skin.sh);
    // Wide dark-chocolate oval bear nose!
    fillEllipse(c, cx, noseY - 1, 4, 2, '#3b1f14');
    rect(c, cx - 2, noseY - 2, 3, 1, '#7c4d3a'); // Glossy nose shine
    // Vertical philtrum & warm gentle bear smile
    rect(c, cx, noseY + 1, 1, 3, '#3b1f14');
    hline(c, cx - 3, cx + 3, mouthY, '#3b1f14');
    px(c, cx - 4, mouthY - 1, '#3b1f14');
    px(c, cx + 4, mouthY - 1, '#3b1f14');
    // Soft plush bear top tuft
    rect(c, cx - 3, headY - 1, 6, 2, fur.hi);
  } else if (sp === 'panda') {
    // Iconic angled charcoal-black oval panda eye patches!
    for (const dir of [-1, 1] as const) {
      const pcx = cx + dir * 7;
      // Angled oval patch tilted outward-down
      fillEllipse(c, pcx, eyeY, 5, 5, '#1e293b');
      rect(c, pcx + dir * 2, eyeY + 2, 3, 3, '#1e293b');
      px(c, pcx - dir * 2, eyeY - 3, '#334155');
    }
    // Broad soft snowy panda snout with charcoal nose & gentle smile
    fillEllipse(c, cx, noseY + 1, 6, 4, '#ffffff');
    rect(c, cx - 3, noseY - 1, 6, 3, '#1e293b');
    rect(c, cx - 2, noseY - 1, 2, 1, '#64748b');
    rect(c, cx, noseY + 2, 1, 2, '#1e293b');
    hline(c, cx - 3, cx + 3, mouthY, '#1e293b');
    px(c, cx - 4, mouthY - 1, '#1e293b');
    px(c, cx + 4, mouthY - 1, '#1e293b');
  } else if (sp === 'dragon') {
    // Starlight golden forehead gem + sculpted brow scales!
    rect(c, cx - 2, headY + 3, 4, 4, '#f59e0b');
    rect(c, cx - 1, headY + 4, 2, 2, '#fef08a');
    px(c, cx - 1, headY + 4, '#ffffff');
    // Cheek scale highlights
    px(c, cx - 10, headY + 14, fur.hi2);
    px(c, cx - 9, headY + 16, fur.hi);
    px(c, cx + 9, headY + 14, fur.hi2);
    px(c, cx + 8, headY + 16, fur.hi);
    // Sculpted elongated dragon snout & pale lower jaw plate!
    fillSculptedShape(
      c,
      cx,
      noseY - 2,
      headBot,
      (t) => Math.max(4, 8 * (1 - t * 0.35)),
      skin,
      { highlightRows: 2, shadowRows: 2, rimLeftHi: false }
    );
    // Distinct dragon nostril dots (instead of mammalian nose!)
    rect(c, cx - 3, noseY - 1, 2, 2, fur.sh2);
    rect(c, cx + 1, noseY - 1, 2, 2, fur.sh2);
    // Confident draconic jaw line + tiny fang
    hline(c, cx - 4, cx + 3, mouthY, fur.sh2);
    px(c, cx - 3, mouthY + 1, '#ffffff');
    px(c, cx + 2, mouthY + 1, '#ffffff');
  } else if (sp === 'deer') {
    // Cute creamy-white fawn dapples/spots on forehead & temples!
    rect(c, cx - 7, headY + 4, 2, 2, '#fff7ed');
    rect(c, cx - 4, headY + 3, 2, 1, '#fff7ed');
    rect(c, cx + 5, headY + 4, 2, 2, '#fff7ed');
    rect(c, cx + 2, headY + 3, 2, 1, '#fff7ed');
    px(c, cx - 8, headY + 13, '#fff7ed');
    px(c, cx + 7, headY + 13, '#fff7ed');
    // Soft delicate cream lower muzzle
    fillEllipse(c, cx, noseY + 2, 5, 4, skin.base);
    fillEllipse(c, cx, noseY, 4, 2, skin.hi2);
    // Dainty dark oval deer nose & gentle smile
    rect(c, cx - 2, noseY - 1, 4, 2, '#2d1a12');
    px(c, cx - 1, noseY - 1, '#6b4226');
    px(c, cx, noseY + 1, '#4a2b1d');
    hline(c, cx - 2, cx + 1, mouthY, '#4a2b1d');
  }

  // ---- SPECIES-DISTINCT EXPRESSIVE PIXEL EYES ----
  drawSpeciesEyes(c, config, cx, eyeY, profile.eyeSep, sleepingHeadOnly, fur);

  // Rosy pixel blush cheeks (positioned cleanly below outer eyes)
  const blushOff = Math.round(profile.eyeSep + 3);
  const blushY = eyeY + 4;
  if (sp !== 'dragon') {
    rect(c, cx - blushOff - 2, blushY, 4, 2, '#fda4af');
    px(c, cx - blushOff - 1, blushY, '#fecdd3');
    rect(c, cx + blushOff - 2, blushY, 4, 2, '#fda4af');
    px(c, cx + blushOff - 1, blushY, '#fecdd3');
  }

  // Human mouth & lush multi-strand shaded front hair!
  if (!profile.isFurry) {
    // Soft anime smile
    hline(c, cx - 2, cx + 1, mouthY, '#b45d52');
    px(c, cx - 1, mouthY + 1, '#e89b8d');
    drawHumanFrontHair(c, config, cx, headY, fur);
  }
}

function drawSpeciesEyes(
  c: CanvasRenderingContext2D,
  config: CharacterConfig,
  cx: number,
  eyeY: number,
  eyeSep: number,
  sleepingHeadOnly: boolean,
  fur: ColorRamp
) {
  const sp = config.species;
  const lx = Math.round(cx - eyeSep);
  const rx = Math.round(cx + eyeSep);

  if (sleepingHeadOnly) {
    const col = sp === 'panda' ? '#f8fafc' : '#23140e';
    for (const ex of [lx, rx]) {
      hline(c, ex - 2, ex + 2, eyeY + 1, col);
      px(c, ex - 3, eyeY, col);
      px(c, ex + 3, eyeY, col);
    }
    return;
  }

  if (sp === 'panda') {
    // Sparkling bright emerald-mint eyes nestled inside charcoal eye patches!
    for (const ex of [lx, rx]) {
      rect(c, ex - 2, eyeY - 2, 4, 5, '#090d16');
      rect(c, ex - 1, eyeY, 3, 2, '#10b981');
      rect(c, ex - 1, eyeY + 1, 2, 1, '#6ee7b7');
      rect(c, ex - 2, eyeY - 2, 2, 2, '#ffffff'); // Big bright catchlight
      px(c, ex + 1, eyeY + 2, '#ecfeff');
    }
  } else if (sp === 'cat') {
    // Slightly slanted luminous feline eyes with vertical slit-pupil glint!
    for (const dir of [-1, 1] as const) {
      const ex = dir === -1 ? lx : rx;
      // Upper slanted feline lash
      hline(c, ex - 3, ex + 2, eyeY - 3, '#181425');
      px(c, dir === -1 ? ex - 3 : ex + 3, eyeY - 4, '#181425');
      // Luminous amber-gold feline iris
      rect(c, ex - 2, eyeY - 2, 5, 5, '#f59e0b');
      rect(c, ex - 2, eyeY + 1, 5, 2, '#fde047');
      // Vertical cat slit pupil
      rect(c, ex, eyeY - 2, 1, 5, '#181425');
      // Twin crisp catchlights
      rect(c, ex - 2, eyeY - 2, 2, 2, '#ffffff');
      px(c, ex + 2, eyeY + 2, '#fef9c3');
    }
  } else if (sp === 'wolf') {
    // Sharp focused piercing ice-blue wolf eyes with sculpted brow ridge!
    for (const dir of [-1, 1] as const) {
      const ex = dir === -1 ? lx : rx;
      // Sculpted stern brow ridge
      hline(c, ex - 3, ex + 3, eyeY - 4, fur.sh2);
      px(c, ex - dir * 3, eyeY - 3, fur.sh2);
      // Narrow intense eye shape
      rect(c, ex - 3, eyeY - 2, 6, 4, '#0f172a');
      rect(c, ex - 2, eyeY - 1, 4, 3, '#0284c7');
      rect(c, ex - 1, eyeY, 3, 2, '#38bdf8');
      px(c, ex, eyeY, '#0f172a'); // Focused pupil
      px(c, ex - 2, eyeY - 1, '#ffffff');
      px(c, ex + 1, eyeY + 1, '#bae6fd');
    }
  } else if (sp === 'dragon') {
    // Fierce radiant glowing slit-pupil dragon eyes with brow scales!
    for (const dir of [-1, 1] as const) {
      const ex = dir === -1 ? lx : rx;
      // Angled brow scale
      hline(c, ex - 3, ex + 3, eyeY - 4, fur.sh2);
      px(c, ex + dir * 3, eyeY - 5, fur.hi);
      // Radiant golden-amber sclera/iris
      rect(c, ex - 3, eyeY - 2, 6, 5, '#1e1b4b');
      rect(c, ex - 2, eyeY - 1, 4, 3, '#f59e0b');
      rect(c, ex - 2, eyeY + 1, 4, 1, '#fef08a');
      // Sharp vertical dragon slit pupil
      rect(c, ex, eyeY - 2, 1, 5, '#09090b');
      px(c, ex - 2, eyeY - 1, '#ffffff');
      px(c, ex + 1, eyeY + 1, '#fef9c3');
    }
  } else if (sp === 'bunny') {
    // Huge round glossy berry-ruby bunny eyes!
    for (const ex of [lx, rx]) {
      rect(c, ex - 2, eyeY - 3, 5, 6, '#1f1221');
      rect(c, ex - 2, eyeY, 5, 3, '#db2777');
      rect(c, ex - 1, eyeY + 1, 3, 2, '#f9a8d4');
      rect(c, ex - 2, eyeY - 3, 2, 2, '#ffffff');
      px(c, ex + 1, eyeY + 2, '#fce7f3');
    }
  } else if (sp === 'bear') {
    // Warm friendly gentle bear eyes with cute rounded brows
    for (const ex of [lx, rx]) {
      hline(c, ex - 2, ex + 2, eyeY - 4, fur.sh2);
      rect(c, ex - 2, eyeY - 2, 4, 5, '#1c120c');
      rect(c, ex - 2, eyeY + 1, 4, 2, '#78350f');
      rect(c, ex - 2, eyeY - 2, 2, 2, '#ffffff');
      px(c, ex + 1, eyeY + 2, '#fde68a');
    }
  } else if (sp === 'deer') {
    // Large gentle doe eyes with delicate outer eyelashes!
    for (const dir of [-1, 1] as const) {
      const ex = dir === -1 ? lx : rx;
      // Delicate doe eyelashes
      px(c, dir === -1 ? ex - 3 : ex + 3, eyeY - 3, '#23140e');
      px(c, dir === -1 ? ex - 3 : ex + 3, eyeY - 1, '#23140e');
      rect(c, ex - 2, eyeY - 3, 5, 6, '#23140e');
      rect(c, ex - 2, eyeY, 5, 3, '#b45309');
      rect(c, ex - 1, eyeY + 1, 3, 2, '#fbbf24');
      rect(c, ex - 2, eyeY - 3, 2, 2, '#ffffff');
      px(c, ex + 1, eyeY + 2, '#fef3c7');
    }
  } else if (sp === 'fox') {
    // Bright clever slightly upturned fox eyes with rich indigo-amber depth
    for (const dir of [-1, 1] as const) {
      const ex = dir === -1 ? lx : rx;
      hline(c, ex - 3, ex + 2, eyeY - 3, '#1c120e');
      px(c, dir === -1 ? ex - 3 : ex + 3, eyeY - 4, '#1c120e');
      rect(c, ex - 2, eyeY - 2, 5, 5, '#1e1b4b');
      rect(c, ex - 2, eyeY + 1, 5, 2, '#6366f1');
      rect(c, ex - 1, eyeY + 2, 3, 1, '#a5b4fc');
      rect(c, ex - 2, eyeY - 2, 2, 2, '#ffffff');
      px(c, ex + 2, eyeY + 2, '#e0e7ff');
    }
  } else {
    // Human expressive 5x7 anime pixel eyes with upper lash & twin catchlights!
    for (const dir of [-1, 1] as const) {
      const ex = dir === -1 ? lx : rx;
      // Upper curved anime eyelash
      hline(c, ex - 3, ex + 2, eyeY - 4, '#181425');
      px(c, dir === -1 ? ex - 3 : ex + 3, eyeY - 3, '#181425');
      // Soft white sclera rim on outer corner
      rect(c, ex - 2, eyeY - 3, 5, 7, '#ffffff');
      // Deep glossy iris
      rect(c, ex - 2, eyeY - 3, 5, 6, '#1e1b4b');
      rect(c, ex - 2, eyeY, 5, 3, '#4f46e5');
      rect(c, ex - 1, eyeY + 2, 3, 1, '#a5b4fc');
      // Twin crisp catchlights
      rect(c, ex - 2, eyeY - 3, 2, 2, '#ffffff');
      px(c, ex + 1, eyeY + 2, '#e0e7ff');
    }
  }
}

function drawHumanFrontHair(
  c: CanvasRenderingContext2D,
  config: CharacterConfig,
  cx: number,
  headY: number,
  fur: ColorRamp
) {
  // Rich sculpted anime crown
  fillSculptedShape(
    c,
    cx,
    headY - 4,
    headY + 8,
    (t) => Math.round(10 + Math.sin(Math.min(1, t * 1.1) * Math.PI * 0.75) * 6),
    fur,
    { highlightRows: 2, shadowRows: 1, rimLeftHi: true }
  );

  // Side face-framing locks
  for (const dir of [-1, 1] as const) {
    const sx = dir === -1 ? cx - 15 : cx + 11;
    rect(c, sx, headY + 3, 4, 17, fur.base);
    rect(c, sx + (dir === -1 ? 1 : 2), headY + 5, 1, 11, fur.hi);
    rect(c, sx + (dir === -1 ? 0 : 3), headY + 13, 2, 8, fur.sh);
    px(c, sx + (dir === -1 ? 2 : 1), headY + 20, fur.sh2);
  }

  // Layered multi-strand bangs (feathered tips over brow)
  const strands: [number, number, number][] = [
    [-11, 5, 9],
    [-6, 4, 7],
    [-2, 5, 8],
    [3, 4, 7],
    [7, 5, 9],
  ];
  for (const [ox, w, h] of strands) {
    rect(c, cx + ox, headY + 4, w, h, fur.base);
    rect(c, cx + ox + 1, headY + 4, Math.max(1, w - 2), h - 2, fur.base);
    rect(c, cx + ox, headY + 4 + h - 2, w - 1, 2, fur.sh);
    px(c, cx + ox + Math.floor(w / 2), headY + 4 + h, fur.sh2);
  }

  // Glossy anime halo highlight band across crown!
  rect(c, cx - 10, headY, 8, 2, fur.hi);
  rect(c, cx + 2, headY, 7, 2, fur.hi);
  rect(c, cx - 8, headY, 4, 1, fur.hi2);
  rect(c, cx + 4, headY, 3, 1, fur.hi2);
  px(c, cx - 7, headY, '#ffffff');
  px(c, cx + 5, headY, '#ffffff');

  // Hair style signature accents
  if (config.hairStyle === 'ahoge') {
    // Expressive curved cowlick ahoge!
    drawPixelLine(c, cx, headY - 4, cx + 3, headY - 10, 2, fur.base);
    drawPixelLine(c, cx + 3, headY - 10, cx + 7, headY - 9, 2, fur.hi);
    px(c, cx + 4, headY - 11, fur.hi2);
  } else if (config.hairStyle === 'curly') {
    // Extra fluffy curls at crown temples
    fillEllipse(c, cx - 13, headY + 3, 3, 3, fur.hi);
    fillEllipse(c, cx + 13, headY + 3, 3, 3, fur.hi);
  }
}

// ============================================================================
//  LAYER 6: ALL 11 ACCESSORIES (DYNAMICALLY FITTED TO EVERY SPECIES PROFILE!)
// ============================================================================

function drawAccessory(
  c: CanvasRenderingContext2D,
  config: CharacterConfig,
  profile: SpeciesProfile,
  cx: number,
  headY: number,
  bobY: number,
  walkPhase: number,
  sleepingHeadOnly: boolean
) {
  const acc = config.accessory;
  if (acc === 'none') return;

  const eyeY = headY + (profile.eyeY - profile.headTop);
  const sep = Math.round(profile.eyeSep);
  const hw = profile.headMaxHalfW;
  const neckY = headY + profile.headH - 1;

  if (acc === 'glasses') {
    // Crisp pixel spectacles centered cleanly on species' exact eyeSep & eyeY
    const lw = 7;
    const lh = 7;
    for (const dir of [-1, 1] as const) {
      const gx = Math.round(cx + dir * sep - lw / 2);
      const gy = eyeY - 3;
      // Subtle translucent lens sheen
      px(c, gx + 1, gy + 1, '#e0f2fe');
      px(c, gx + 2, gy + 2, '#bae6fd');
      // Crisp frame
      hline(c, gx, gx + lw - 1, gy, '#1e293b');
      hline(c, gx, gx + lw - 1, gy + lh - 1, '#1e293b');
      rect(c, gx, gy, 1, lh, '#1e293b');
      rect(c, gx + lw - 1, gy, 1, lh, '#1e293b');
    }
    // Nose bridge
    hline(c, cx - sep + 3, cx + sep - 3, eyeY - 1, '#334155');
  } else if (acc === 'crown') {
    // Ornate golden royal pixel crown with jewels
    const cy = headY - 7;
    rect(c, cx - 9, cy + 3, 18, 5, '#eab308');
    rect(c, cx - 8, cy + 6, 16, 2, '#ca8a04');
    // 3 crown spires
    rect(c, cx - 9, cy, 3, 4, '#fde047');
    rect(c, cx - 2, cy - 2, 4, 6, '#fde047');
    rect(c, cx + 6, cy, 3, 4, '#fde047');
    px(c, cx - 8, cy, '#fef9c3');
    px(c, cx - 1, cy - 2, '#ffffff');
    px(c, cx + 7, cy, '#fef9c3');
    // Center ruby & side sapphire gems
    rect(c, cx - 1, cy + 4, 2, 3, '#e11d48');
    px(c, cx - 1, cy + 4, '#fda4af');
    rect(c, cx - 6, cy + 5, 2, 2, '#38bdf8');
    rect(c, cx + 4, cy + 5, 2, 2, '#38bdf8');
  } else if (acc === 'bow') {
    // Plush layered crimson ribbon bow
    const by = headY - 5;
    // Left & right ribbon loops
    rect(c, cx - 11, by, 8, 6, '#e11d48');
    rect(c, cx - 10, by + 1, 6, 2, '#fb7185');
    rect(c, cx - 9, by + 4, 5, 1, '#9f1239');
    rect(c, cx + 3, by, 8, 6, '#e11d48');
    rect(c, cx + 4, by + 1, 6, 2, '#fb7185');
    rect(c, cx + 4, by + 4, 5, 1, '#9f1239');
    // Center knot
    rect(c, cx - 3, by + 1, 6, 5, '#f43f5e');
    rect(c, cx - 2, by + 1, 4, 2, '#fda4af');
    px(c, cx - 1, by + 1, '#ffffff');
  } else if (acc === 'headphones') {
    // Studio headphones adapted to species headMaxHalfW
    const bandHW = hw + 2;
    hline(c, cx - bandHW + 3, cx + bandHW - 3, headY - 4, '#0284c7');
    hline(c, cx - bandHW + 2, cx + bandHW - 2, headY - 3, '#38bdf8');
    rect(c, cx - bandHW, headY - 2, 2, eyeY - headY + 2, '#0284c7');
    rect(c, cx + bandHW - 2, headY - 2, 2, eyeY - headY + 2, '#0284c7');
    // Cushioned earcups
    for (const dir of [-1, 1] as const) {
      const ex = dir === -1 ? cx - bandHW - 3 : cx + bandHW - 2;
      rect(c, ex, eyeY - 4, 5, 11, '#0369a1');
      rect(c, ex + 1, eyeY - 3, 3, 9, '#38bdf8');
      rect(c, ex + (dir === -1 ? 3 : 1), eyeY - 2, 1, 7, '#0f172a'); // Cushion
      px(c, ex + 2, eyeY - 2, '#e0f2fe');
    }
  } else if (acc === 'wizardHat') {
    // Starry wizard hat (clamped smoothly on tall species so it never clips top!)
    const brimHW = Math.min(24, hw + 9);
    const maxTipH = Math.min(18, Math.max(12, headY - 2));
    const brimY = headY - 1;
    // Wide curved brim
    rect(c, cx - brimHW, brimY, brimHW * 2, 4, '#4c1d95');
    hline(c, cx - brimHW + 2, cx + brimHW - 3, brimY, '#6d28d9');
    hline(c, cx - brimHW + 1, cx + brimHW - 2, brimY + 3, '#2e1065');
    // Golden ribbon band + buckle
    const coneBaseHW = Math.min(13, hw);
    rect(c, cx - coneBaseHW, brimY - 3, coneBaseHW * 2, 3, '#eab308');
    rect(c, cx - 2, brimY - 3, 4, 3, '#fef08a');
    // Tapered bent wizard cone
    for (let row = 0; row < maxTipH - 3; row++) {
      const t = row / Math.max(1, maxTipH - 3);
      const cw = Math.max(2, Math.round(coneBaseHW * (1 - t * 0.88)));
      const shiftX = Math.round(t * t * 5); // Classic bent tip!
      const y = brimY - 4 - row;
      hline(c, cx - cw + shiftX, cx + cw + shiftX - 1, y, row > 7 ? '#7c3aed' : '#5b21b6');
      px(c, cx - cw + shiftX + 1, y, '#8b5cf6');
    }
    // Tiny starry pixel sparkles on hat
    px(c, cx - 4, brimY - 7, '#fef08a');
    px(c, cx + 5, brimY - 10, '#fde047');
  } else if (acc === 'flower') {
    // Lush 5-petal blossom with emerald leaves at right temple
    const fx = cx + Math.round(hw * 0.72);
    const fy = headY + 1;
    // Leaves
    rect(c, fx - 5, fy + 2, 4, 2, '#16a34a');
    rect(c, fx + 3, fy + 3, 4, 2, '#22c55e');
    // 5 creamy white/blush petals
    rect(c, fx - 2, fy - 4, 4, 3, '#ffffff');
    rect(c, fx - 5, fy - 1, 4, 3, '#fff1f2');
    rect(c, fx + 1, fy - 1, 4, 3, '#ffffff');
    rect(c, fx - 4, fy + 2, 3, 3, '#ffe4e6');
    rect(c, fx + 1, fy + 2, 3, 3, '#fff1f2');
    // Golden pollen center
    rect(c, fx - 2, fy - 1, 4, 3, '#facc15');
    px(c, fx - 1, fy - 1, '#fef9c3');
  } else if (acc === 'goggles') {
    // Sleek cyber neon visor goggles fitted to species head width & eye separation
    const gw = 10;
    const gh = 8;
    // Head strap
    hline(c, cx - hw - 1, cx + hw, eyeY - 1, '#334155');
    hline(c, cx - hw - 1, cx + hw, eyeY, '#1e293b');
    for (const dir of [-1, 1] as const) {
      const gx = Math.round(cx + dir * sep - gw / 2);
      const gy = eyeY - 4;
      rect(c, gx, gy, gw, gh, '#0f172a');
      // Neon cyan lens gradient + diagonal shine
      rect(c, gx + 1, gy + 1, gw - 2, gh - 2, '#0891b2');
      rect(c, gx + 1, gy + 1, gw - 3, 4, '#22d3ee');
      rect(c, gx + 2, gy + 1, 2, 2, '#ecfeff');
      px(c, gx + 4, gy + 3, '#cffafe');
    }
    // Bridge & magenta LED sensor
    rect(c, cx - 2, eyeY - 2, 4, 3, '#475569');
    rect(c, cx + hw - 1, eyeY - 2, 2, 2, '#f472b6');
  } else if (acc === 'scarf') {
    // Cozy knitted crimson scarf wrapped snugly around neck with swaying fringed end!
    const scarfHW = Math.max(9, Math.round(profile.shoulderHalfW * 0.92));
    const sy = sleepingHeadOnly ? neckY - 2 : Math.min(neckY, profile.torsoTop + bobY - 1);
    rect(c, cx - scarfHW, sy, scarfHW * 2, 6, '#dc2626');
    hline(c, cx - scarfHW + 1, cx + scarfHW - 2, sy, '#f87171');
    hline(c, cx - scarfHW + 1, cx + scarfHW - 2, sy + 5, '#991b1b');
    // Golden knit accent dashes
    for (let sx = cx - scarfHW + 2; sx <= cx + scarfHW - 4; sx += 5) {
      rect(c, sx, sy + 2, 3, 2, '#fde047');
    }
    // Swaying dangling scarf tail on right chest
    if (!sleepingHeadOnly) {
      const sway = walkPhase === 1 ? 1 : walkPhase === 3 ? -1 : 0;
      const dx = cx + Math.max(3, scarfHW - 6) + sway;
      rect(c, dx, sy + 5, 6, 11, '#dc2626');
      rect(c, dx + 1, sy + 6, 3, 8, '#ef4444');
      rect(c, dx, sy + 12, 6, 2, '#fde047');
      // Fringe tassels
      px(c, dx, sy + 16, '#991b1b');
      px(c, dx + 2, sy + 16, '#991b1b');
      px(c, dx + 5, sy + 16, '#991b1b');
    }
  } else if (acc === 'wings') {
    // Delicate floating golden angel halo crest above head (wings already drawn behind body!)
    const hy = Math.max(2, headY - 8);
    hline(c, cx - 7, cx + 6, hy, '#facc15');
    hline(c, cx - 6, cx + 5, hy - 1, '#fef08a');
    hline(c, cx - 5, cx + 4, hy + 1, '#eab308');
    px(c, cx - 2, hy - 1, '#ffffff');
  } else if (acc === 'catphones') {
    // Cyberpunk neon cat-ear gaming headset!
    const bandHW = hw + 2;
    hline(c, cx - bandHW + 2, cx + bandHW - 2, headY - 4, '#1e293b');
    hline(c, cx - bandHW + 5, cx + bandHW - 5, headY - 4, '#22d3ee');
    rect(c, cx - bandHW, headY - 3, 2, eyeY - headY + 3, '#1e293b');
    rect(c, cx + bandHW - 2, headY - 3, 2, eyeY - headY + 3, '#1e293b');
    // Twin neon cat-ear modules on headband
    for (const dir of [-1, 1] as const) {
      const ex = cx + dir * Math.max(6, Math.round(hw * 0.55));
      rect(c, ex - 3, headY - 10, 6, 6, '#1e293b');
      rect(c, ex - 2, headY - 12, 4, 2, '#1e293b');
      rect(c, ex - 2, headY - 9, 4, 4, '#f472b6');
      rect(c, ex - 1, headY - 10, 2, 2, '#fbcfe8');
    }
    // Glowing RGB earcups
    for (const dir of [-1, 1] as const) {
      const ex = dir === -1 ? cx - bandHW - 3 : cx + bandHW - 2;
      rect(c, ex, eyeY - 4, 5, 11, '#0f172a');
      rect(c, ex + 1, eyeY - 3, 3, 9, '#22d3ee');
      rect(c, ex + 1, eyeY, 3, 3, '#f472b6');
      px(c, ex + 2, eyeY - 2, '#ecfeff');
    }
  }
}

// ============================================================================
//  MAIN ENTRY POINT: 72x96 HI-RES CHARACTER SPRITE GENERATOR (WITH LRU CACHE)
// ============================================================================

export function getHiResCharacterSpriteCanvas(
  config: CharacterConfig,
  walkPhase: number, // 0, 1, 2, 3
  sleepingHeadOnly = false
): HTMLCanvasElement {
  const normPhase = Number.isFinite(walkPhase) ? ((Math.floor(walkPhase) % 4) + 4) % 4 : 0;
  const key = JSON.stringify({
    v: 2,
    m: config.mode,
    sp: config.species,
    hs: config.hairStyle,
    hc: config.hairColor,
    sc: config.skinColor,
    os: config.outfitStyle,
    oc: config.outfitColor,
    pc: config.pantsColor,
    ac: config.accessory,
    wp: normPhase,
    sl: sleepingHeadOnly,
    img:
      config.mode === 'imageSprite' && config.customSpriteDataUrl
        ? `${fnv1aHash(config.customSpriteDataUrl)}_${config.customSpriteDataUrl.length}`
        : '',
  });
  const cached = hiResSpriteCache.get(key);
  if (cached) {
    hiResSpriteCache.delete(key);
    hiResSpriteCache.set(key, cached);
    return cached;
  }

  // Check uploaded image status & fallback cache BEFORE allocating raw canvas / getImageData
  const isCustomImageMode =
    config.mode === 'imageSprite' && Boolean(config.customSpriteDataUrl);
  const fallbackKey = `${key}|fallback`;
  let loadedCustomImg: HTMLImageElement | null = null;
  if (isCustomImageMode && config.customSpriteDataUrl) {
    loadedCustomImg = getLoadedImage(config.customSpriteDataUrl);
    if (!loadedCustomImg) {
      const cachedFallback = hiResSpriteCache.get(fallbackKey);
      if (cachedFallback) {
        hiResSpriteCache.delete(fallbackKey);
        hiResSpriteCache.set(fallbackKey, cachedFallback);
        return cachedFallback;
      }
    }
  }

  const raw = document.createElement('canvas');
  raw.width = HIRES_CHAR_W;
  raw.height = HIRES_CHAR_H;
  const c = raw.getContext('2d');
  if (!c) {
    raw.width = 0;
    raw.height = 0;
    return raw;
  }
  c.imageSmoothingEnabled = false;

  const bobY = normPhase === 1 || normPhase === 3 ? -2 : 0;
  const leftLegY = normPhase === 1 ? -2 : normPhase === 3 ? 1 : 0;
  const rightLegY = normPhase === 3 ? -2 : normPhase === 1 ? 1 : 0;

  // 1. Uploaded Image Direct Pixel Sprite Mode (crisp 72x96!)
  if (loadedCustomImg) {
    c.imageSmoothingEnabled = false;
    c.drawImage(loadedCustomImg, 6, 12 + bobY, 60, 76);
    const outlined = applyHiResOutline(raw, '#21130d');
    if (outlined !== raw) {
      raw.width = 0;
      raw.height = 0;
    }
    const staleFallback = hiResSpriteCache.get(fallbackKey);
    if (staleFallback) {
      hiResSpriteCache.delete(fallbackKey);
      staleFallback.width = 0;
      staleFallback.height = 0;
    }
    setCachedHiResSprite(key, outlined);
    return outlined;
  }

  const profile = SPECIES_PROFILES[config.species] ?? SPECIES_PROFILES.fox;
  const cx = 36;

  const fur = makeRamp(config.hairColor);
  const skin = makeRamp(config.skinColor);
  const out = makeRamp(config.outfitColor);
  const pants = makeRamp(config.pantsColor);

  // Align sleeping head cleanly onto cabin bed pillow across all 9 species!
  const headY = sleepingHeadOnly
    ? Math.round(44 - profile.headH / 2)
    : profile.headTop + bobY;

  if (!sleepingHeadOnly) {
    // Back Angel Wings (if accessory === 'wings')
    if (config.accessory === 'wings') {
      drawAngelWingsBack(c, cx, profile.torsoTop, profile.shoulderHalfW, bobY, normPhase);
    }
    // Dragon's innate sculpted folded pixel dragon wings (even with accessory === 'none'!)
    if (config.species === 'dragon') {
      drawDragonWingsBack(c, cx, profile.torsoTop, profile.shoulderHalfW, bobY, normPhase, fur, skin);
    }

    // Back flowing cloak cape BEFORE legs & torso so it trails naturally behind the body (zero clipping!)
    if (config.outfitStyle === 'cloak') {
      drawBackCloakCape(c, profile, cx, bobY, normPhase, out);
    }

    // Species-specific tail behind body (fluffy tail peeks naturally alongside the trailing cape!)
    drawSpeciesTail(c, config.species, cx, profile, bobY, normPhase, fur, skin);

    // Legs & species feet/paws/hooves/boots (100% in front of the back cloak!)
    drawLegsAndFeet(c, config, profile, cx, leftLegY, rightLegY, fur, skin, pants, out);

    // Sculpted torso, species chest features, all 6 outfits, arms & hands/paws
    drawTorsoAndOutfit(c, config, profile, cx, bobY, normPhase, fur, skin, out, pants);
  }

  // Species ears / antlers / horns
  drawSpeciesEarsAndHorns(c, config.species, cx, headY, fur, skin);

  // Sculpted species head, muzzle/snout, markings, expressive eyes & hair
  drawHeadAndFace(c, config, profile, cx, headY, sleepingHeadOnly, fur, skin);

  // All 11 dynamically fitted accessories
  drawAccessory(c, config, profile, cx, headY, bobY, normPhase, sleepingHeadOnly);

  const outlined = applyHiResOutline(raw, '#21130d');
  if (outlined !== raw) {
    raw.width = 0;
    raw.height = 0;
  }

  // Cache procedural fallback under `${key}|fallback` while custom image is loading/failed
  // so subsequent 60Hz frames hit in O(1) without reallocating canvases or running getImageData!
  const waitingForCustomImg = isCustomImageMode && !loadedCustomImg;
  setCachedHiResSprite(waitingForCustomImg ? fallbackKey : key, outlined);
  return outlined;
}
