import { EDITION } from './editionConfig';

export type CharacterSpecies =
  | 'human'
  | 'fox'
  | 'cat'
  | 'bunny'
  | 'wolf'
  | 'bear'
  | 'panda'
  | 'dragon'
  | 'deer'
  | 'snowleopard'
  | 'dragonwolf'
  | 'tiger'
  | 'owl'
  | 'corgi'
  | 'panther'
  | 'shiba'
  | 'raccoon'
  | 'otter'
  | 'ramian'
  | 'rf_cui'
  | 'lingxun'
  | 'cuicuisha'
  | 'xiaoyu'
  | 'dongdong'
  | 'mingsu';
export type SpeciesType = CharacterSpecies;
export type HairStyle = 'short' | 'ahoge' | 'twintails' | 'curly' | 'bob';
export type OutfitStyle = 'none' | 'hoodie' | 'overalls' | 'cloak' | 'plaid' | 'sweater' | 'cyber';
export type AccessoryType =
  | 'none'
  | 'glasses'
  | 'crown'
  | 'bow'
  | 'headphones'
  | 'wizardHat'
  | 'flower'
  | 'goggles'
  | 'scarf'
  | 'wings'
  | 'catphones';

export interface CharacterConfig {
  nickname: string;
  /** Independent per-species custom nicknames for non-locked characters */
  speciesNicknames?: Partial<Record<CharacterSpecies, string>>;
  mode: 'procedural' | 'imageSprite';
  species: CharacterSpecies;
  hairStyle: HairStyle;
  hairColor: string; // Also primary fur color for furry species
  skinColor: string; // Also inner ear / muzzle color for furry species
  outfitStyle: OutfitStyle;
  outfitColor: string;
  pantsColor: string;
  accessory: AccessoryType;
  customSpriteDataUrl?: string | null;
}

export type PetSpecies =
  | 'cat'
  | 'shiba'
  | 'bunny'
  | 'fox'
  | 'duck'
  | 'dragon'
  | 'panda'
  | 'penguin';
export type PetOutfit =
  | 'none'
  | 'scarf'
  | 'bowtie'
  | 'crown'
  | 'hat'
  | 'shades'
  | 'backpack'
  | 'tophat'
  | 'wings';

export interface PetConfig {
  name: string;
  species: PetSpecies;
  furColor: string;
  accentColor: string;
  outfit: PetOutfit;
}

export interface CharacterPreset {
  id: string;
  label: string;
  emoji: string;
  tagline: string;
  species: CharacterSpecies;
  hairStyle: HairStyle;
  hairColor: string;
  skinColor: string;
  outfitStyle: OutfitStyle;
  outfitColor: string;
  pantsColor: string;
  accessory: AccessoryType;
}

const CHAR_STORAGE_KEY = 'dongdong_cabin_character_v1';
const PET_STORAGE_KEY = 'dongdong_cabin_pet_v1';
const EXPLORE_STORAGE_KEY = 'dongdong_cabin_explore_v1';

export const SPECIES_OPTIONS: { id: CharacterSpecies; label: string; emoji: string; isFurry: boolean }[] = [
  { id: 'dongdong', label: '橙色小狐狸·东东', emoji: '', isFurry: true },
  { id: 'fox', label: '小狐狸(福瑞)', emoji: '', isFurry: true },
  { id: 'cat', label: '小猫(福瑞)', emoji: '', isFurry: true },
  { id: 'bunny', label: '小兔(福瑞)', emoji: '', isFurry: true },
  { id: 'wolf', label: '极光雪狼(福瑞)', emoji: '', isFurry: true },
  { id: 'bear', label: '小熊(福瑞)', emoji: '', isFurry: true },
  { id: 'panda', label: '竹林熊猫(福瑞)', emoji: '', isFurry: true },
  { id: 'dragon', label: '星辰小龙(福瑞)', emoji: '', isFurry: true },
  { id: 'deer', label: '樱花小鹿(福瑞)', emoji: '', isFurry: true },
  { id: 'snowleopard', label: '霜雪豹(福瑞)', emoji: '', isFurry: true },
  { id: 'dragonwolf', label: '极光龙狼(福瑞)', emoji: '', isFurry: true },
  { id: 'tiger', label: '斑纹老虎(福瑞)', emoji: '', isFurry: true },
  { id: 'owl', label: '星夜猫头鹰(福瑞)', emoji: '', isFurry: true },
  { id: 'corgi', label: '暖阳柯基(福瑞)', emoji: '', isFurry: true },
  { id: 'panther', label: '夜影黑豹(福瑞)', emoji: '', isFurry: true },
  { id: 'shiba', label: '元气柴犬(福瑞)', emoji: '', isFurry: true },
  { id: 'raccoon', label: '机灵浣熊(福瑞)', emoji: '', isFurry: true },
  { id: 'otter', label: '河畔水獭(福瑞)', emoji: '', isFurry: true },
  { id: 'ramian', label: '蓝熊猫·拉面', emoji: '', isFurry: true },
  { id: 'rf_cui', label: '蓝白狼·RF崔铭哲', emoji: '', isFurry: true },
  { id: 'lingxun', label: '风系龙·凌巽(0x)', emoji: '', isFurry: true },
  { id: 'cuicuisha', label: '深蓝狐狸·脆脆鲨', emoji: '', isFurry: true },
  { id: 'xiaoyu', label: '霜翼幻兽·萧羽', emoji: '', isFurry: true },
  { id: 'mingsu', label: '流云狼·溟溯', emoji: '', isFurry: true },
];

export const OUTFIT_OPTIONS: { id: OutfitStyle; label: string; category: string }[] = [
  { id: 'none', label: '温泉泳装', category: '温泉泳装' },
  { id: 'hoodie', label: '连帽卫衣', category: '连帽卫衣' },
  { id: 'overalls', label: '农场背带裤', category: '工装背带' },
  { id: 'cloak', label: '专属魔法斗篷', category: '魔法斗篷' },
  { id: 'plaid', label: '格子衬衫', category: '格纹衬衣' },
  { id: 'sweater', label: '学院毛衣', category: '学院针织' },
  { id: 'cyber', label: '像素机甲装', category: '赛博机甲' },
];

export interface BespokeOutfitMeta {
  emoji: string;
  name: string;
  vibe: string;
}

export const SPECIES_BESPOKE_OUTFITS: Readonly<Record<Exclude<CharacterSpecies, 'human'>, Record<OutfitStyle, BespokeOutfitMeta>>> = {
  fox: {
    none: { emoji: '', name: '绯金运动泳裤', vibe: '朱红三角 · 奶油金边' },
    hoodie: { emoji: '', name: '绯枫街头卫衣', vibe: '朱红连帽 · 狐火胸徽' },
    overalls: { emoji: '', name: '秋栗灯芯绒背带', vibe: '栗棕工装 · 红格方巾' },
    cloak: { emoji: '', name: '稻荷狐火巫袍', vibe: '白绯羽织 · 金铃结绳' },
    plaid: { emoji: '', name: '枫糖格子猎装', vibe: '琥珀焦糖 · 皮质腰包' },
    sweater: { emoji: '', name: '焦糖麻花学院装', vibe: '暖棕绞花 · 森绿领带' },
    cyber: { emoji: '', name: '狐面霓虹机甲', vibe: '白绯浪人 · 琥珀光纹' },
  },
  cat: {
    none: { emoji: '', name: '樱粉荷叶比基尼', vibe: '甜粉花边 · 蝴蝶结泳装' },
    hoodie: { emoji: '', name: '草莓奶昔短卫衣', vibe: '樱粉猫耳 · 百褶短裙' },
    overalls: { emoji: '', name: '蜜桃格纹背带裙', vibe: '奶杏围裙 · 金爪纽扣' },
    cloak: { emoji: '', name: '樱花巫女铃铛斗篷', vibe: '象牙花边 · 绯红蝴蝶结' },
    plaid: { emoji: '', name: '英伦玫瑰格纹裙', vibe: '灰粉格纹 · 蕾丝翻领' },
    sweater: { emoji: '', name: '云朵奶油开衫', vibe: '浅紫奶白 · 薄荷褶裙' },
    cyber: { emoji: '', name: '霓虹电音猫甲', vibe: '珠白洋红 · 光带战裙' },
  },
  bunny: {
    none: { emoji: '', name: '晴蓝格纹比基尼', vibe: '云朵粉蓝 · 荷叶边泳装' },
    hoodie: { emoji: '', name: '云朵天蓝卫衣', vibe: '粉蓝绒帽 · 白毛球绳' },
    overalls: { emoji: '', name: '胡萝卜田园背带裙', vibe: '陶桃亚麻 · 刺绣口袋' },
    cloak: { emoji: '', name: '月光丁香精灵披风', vibe: '丁香紫纱 · 新月胸针' },
    plaid: { emoji: '', name: '草莓奶油格纹衬衣', vibe: '奶昔格纹 · 焦糖短裙' },
    sweater: { emoji: '', name: '燕麦奶盖学院裙', vibe: '燕麦针织 · 四叶草徽' },
    cyber: { emoji: '', name: '星月珍珠光翼甲', vibe: '珠白幻青 · 兔耳光纹' },
  },
  wolf: {
    none: { emoji: '', name: '霜蓝竞技泳裤', vibe: '深海钴蓝 · 冰蓝腰线' },
    hoodie: { emoji: '', name: '冰川深蓝机能卫衣', vibe: '钴蓝撞白 · 银牙拉链' },
    overalls: { emoji: '', name: '雪松伐木工装背带', vibe: '炭靛帆布 · 绒边腰带' },
    cloak: { emoji: '', name: '北境霜银狼毛大氅', vibe: '深蓝厚氅 · 雪绒披肩' },
    plaid: { emoji: '', name: '寒松墨绿格纹衬衣', vibe: '松绿黑格 · 银链卷袖' },
    sweater: { emoji: '', name: '勃艮第霜狼学院装', vibe: '酒红高领 · 炭灰马甲' },
    cyber: { emoji: '', name: '极光零度外骨骼', vibe: '钛灰冰青 · 霜刃肩甲' },
  },
  bear: {
    none: { emoji: '', name: '森绿蜂蜜泳裤', vibe: '苔绿三角 · 蜜金镶边' },
    hoodie: { emoji: '', name: '蜂蜜焦糖绒卫衣', vibe: '蜜金苔绿 · 袋鼠大兜' },
    overalls: { emoji: '', name: '原木工匠帆布背带', vibe: '橄榄卡其 · 木扣工具环' },
    cloak: { emoji: '', name: '苔原橡叶德鲁伊袍', vibe: '苔绿兜帽 · 橡叶金扣' },
    plaid: { emoji: '', name: '松林芥末黄格纹', vibe: '暖黄棕格 · 厚实工装' },
    sweater: { emoji: '', name: '暖冬枫叶提花毛衣', vibe: '奶白砖红 · 北欧雪花' },
    cyber: { emoji: '', name: '泰坦重装琥珀甲', vibe: '青铜重铠 · 琥珀核心' },
  },
  panda: {
    none: { emoji: '', name: '青竹翠玉泳裤', vibe: '竹青三角 · 象牙腰边' },
    hoodie: { emoji: '', name: '青竹太极连帽卫衣', vibe: '竹青象牙 · 盘扣潮款' },
    overalls: { emoji: '', name: '茶园靛蓝布艺背带', vibe: '扎染靛蓝 · 竹叶刺绣' },
    cloak: { emoji: '', name: '竹影宗师翠玉道袍', vibe: '翠玉祥云 · 玄墨腰带' },
    plaid: { emoji: '', name: '朱砂玄墨国风格纹', vibe: '朱砂立领 · 水墨暗格' },
    sweater: { emoji: '', name: '玉兰青瓷学院毛衣', vibe: '青瓷米白 · 翡翠滚边' },
    cyber: { emoji: '', name: '墨玉赛博武僧甲', vibe: '瓷白玄黑 · 翠光经脉' },
  },
  dragon: {
    none: { emoji: '', name: '圣蓝鎏金泳裤', vibe: '宝蓝三角 · 双翼舒展' },
    hoodie: { emoji: '', name: '星海钴蓝龙鳞卫衣', vibe: '宝蓝鎏金 · 龙鳞袖口' },
    overalls: { emoji: '', name: '星港技师工装背带', vibe: '青岩工装 · 黄铜齿轮' },
    cloak: { emoji: '', name: '圣光金蓝龙骑王袍', vibe: '皇蓝金甲 · 星冠肩饰' },
    plaid: { emoji: '', name: '琥珀龙焰格子衬衣', vibe: '焰橙深青 · 金钉袖扣' },
    sweater: { emoji: '', name: '星辰深蓝皇家学院', vibe: '夜蓝金边 · 星徽领针' },
    cyber: { emoji: '', name: '星穹光棱龙翼战甲', vibe: '翠金铬银 · 等离子羽' },
  },
  deer: {
    none: { emoji: '', name: '森樱碎花比基尼', vibe: '鼠尾草绿 · 樱花泳装' },
    hoodie: { emoji: '', name: '苔绿樱瓣森系卫衣', vibe: '鼠尾草绿 · 樱花刺绣' },
    overalls: { emoji: '', name: '花艺师米棕背带装', vibe: '肉桂亚麻 · 花朵口袋' },
    cloak: { emoji: '', name: '森灵金叶樱花披风', vibe: '翠苔樱粉 · 金藤鹿扣' },
    plaid: { emoji: '', name: '肉桂焦糖秋叶格纹', vibe: '暖棕窗格 · 蝴蝶领结' },
    sweater: { emoji: '', name: '樱雪奶油复古毛衣', vibe: '奶油针织 · 樱瓣织纹' },
    cyber: { emoji: '', name: '翡翠灵脉生态机甲', vibe: '象牙森绿 · 樱粉光脉' },
  },
  snowleopard: {
    none: { emoji: '', name: '冰晶银蓝泳裤', vibe: '冰川霜蓝 · 银白三角' },
    hoodie: { emoji: '', name: '冰雾银灰短绒卫衣', vibe: '冰蓝珠白 · 雪绒帽边' },
    overalls: { emoji: '', name: '雪山旅人浅丹宁背带', vibe: '冰洗修身 · 银扣雪靴' },
    cloak: { emoji: '', name: '寒峰冰晶贵族斗篷', vibe: '银白靛蓝 · 蓬松雪领' },
    plaid: { emoji: '', name: '冰莓格纹羊毛衬衣', vibe: '冰蓝梅紫 · 羊毛格纹' },
    sweater: { emoji: '', name: '雪绒冰蓝高领毛衣', vibe: '珠白冰菱 · 高领雅致' },
    cyber: { emoji: '', name: '冰棱量子猎手战甲', vibe: '铬白极紫 · 冰晶肩甲' },
  },
  dragonwolf: {
    none: { emoji: '', name: '极光靛蓝泳裤', vibe: '夜靛三角 · 极光青边' },
    hoodie: { emoji: '', name: '极光暗夜拼接卫衣', vibe: '夜靛青蓝 · 银星袖条' },
    overalls: { emoji: '', name: '星舰领航深灰背带', vibe: '石墨机能 · 青光卡扣' },
    cloak: { emoji: '', name: '星穹黑金圣殿大氅', vibe: '黑金星空 · 幻紫内衬' },
    plaid: { emoji: '', name: '极夜紫靛格子衬衣', vibe: '靛紫青银 · 街头潮格' },
    sweater: { emoji: '', name: '极光青绿学院针织', vibe: '极光深青 · 银蓝领带' },
    cyber: { emoji: '', name: '星核极光双翼战甲', vibe: '钛灰紫青 · 棱镜核心' },
  },
  tiger: {
    none: { emoji: '', name: '黑金炽焰泳裤', vibe: '玄黑三角 · 虎金侧条' },
    hoodie: { emoji: '', name: '烈阳黑金街头卫衣', vibe: '玄黑炽金 · 虎爪袖纹' },
    overalls: { emoji: '', name: '铁匠赤铜工装背带', vibe: '炭棕厚布 · 赤铜铆钉' },
    cloak: { emoji: '', name: '炽焰金纹虎将披风', vibe: '赤红鎏金 · 黑绒肩领' },
    plaid: { emoji: '', name: '琥珀炭黑硬派格纹', vibe: '烈橙黑格 · 利落卷袖' },
    sweater: { emoji: '', name: '黑金虎纹校园开衫', vibe: '玄黑金杠 · 虎徽针织' },
    cyber: { emoji: '', name: '炽虎烈焰重甲', vibe: '黑金赤焰 · 战刃肩甲' },
  },
  owl: {
    none: { emoji: '', name: '星梅古金泳裤', vibe: '夜梅三角 · 星金腰边' },
    hoodie: { emoji: '', name: '月光苔褐书院卫衣', vibe: '深梅古金 · 月相绣纹' },
    overalls: { emoji: '', name: '古籍修补师背带裤', vibe: '复古粗呢 · 怀表铜链' },
    cloak: { emoji: '', name: '秘银星象贤者羽氅', vibe: '夜梅星衬 · 星盘金扣' },
    plaid: { emoji: '', name: '胡桃金秋书香格纹', vibe: '胡桃酒红 · 皮质肘贴' },
    sweater: { emoji: '', name: '酒红月相学院毛衣', vibe: '醇酒红绒 · 枭徽刺绣' },
    cyber: { emoji: '', name: '星晷黄铜蒸汽赛博甲', vibe: '古铜鎏金 · 全息星晷' },
  },
  corgi: {
    none: { emoji: '', name: '暖阳柠黄泳裤', vibe: '明黄三角 · 皇蓝滚边' },
    hoodie: { emoji: '', name: '柠檬奶黄阳光卫衣', vibe: '奶黄拼袖 · 肉垫甜徽' },
    overalls: { emoji: '', name: '英伦红格草莓背带', vibe: '驼棕短背带 · 红格内搭' },
    cloak: { emoji: '', name: '皇家金红小骑士披风', vibe: '绯红白绒 · 金冠斗篷' },
    plaid: { emoji: '', name: '苏格兰暖红英伦格纹', vibe: '皇家暖格 · 精致领结' },
    sweater: { emoji: '', name: '牛津藏蓝学院马甲', vibe: '藏蓝针织 · 金红领带' },
    cyber: { emoji: '', name: '向日葵脉冲光能甲', vibe: '珠白晴金 · 太阳星核' },
  },
  panther: {
    none: { emoji: '', name: '暗夜紫金比基尼', vibe: '黑曜夜紫 · 玫金泳装' },
    hoodie: { emoji: '', name: '暗夜玫瑰短款卫衣', vibe: '黑曜酒红 · 银链短裙' },
    overalls: { emoji: '', name: '魅影黑丹宁收腰背带', vibe: '炭黑修身 · 玫金方扣' },
    cloak: { emoji: '', name: '紫金夜幕女爵斗篷', vibe: '丝绒夜紫 · 玫金立领' },
    plaid: { emoji: '', name: '酒红黑曜修身格纹', vibe: '暗红细格 · 黑缎领结' },
    sweater: { emoji: '', name: '绯月丝绒学院开衫', vibe: '酒红镶黑 · 百褶短裙' },
    cyber: { emoji: '', name: '霓虹紫魅影刺客甲', vibe: '哑黑紫光 · 紧身战甲' },
  },
  shiba: {
    none: { emoji: '', name: '赤浪元气泳裤', vibe: '绯红三角 · 纯白腰线' },
    hoodie: { emoji: '', name: '晴空海浪和风卫衣', vibe: '晴蓝白浪 · 街头潮酷' },
    overalls: { emoji: '', name: '祭典木工浅蓝背带', vibe: '靛洗工装 · 赤红腰结' },
    cloak: { emoji: '', name: '赤金祭典法被斗篷', vibe: '朱红金纹 · 和风豪爽' },
    plaid: { emoji: '', name: '秋日赤橙元气格纹', vibe: '夕阳暖橙 · 藏青撞格' },
    sweater: { emoji: '', name: '海风藏青学院毛衣', vibe: '藏青双杠 · 红领巾结' },
    cyber: { emoji: '', name: '赤电疾风赛博甲', vibe: '珠白赤电 · 疾速流光' },
  },
  raccoon: {
    none: { emoji: '', name: '锈橙工坊泳裤', vibe: '锈橙三角 · 炭灰滚边' },
    hoodie: { emoji: '', name: '南瓜锈橙工坊卫衣', vibe: '锈橙炭灰 · 臂袋拉链' },
    overalls: { emoji: '', name: '淘金客皮带工装背带', vibe: '做旧灰蓝 · 铜扣工具包' },
    cloak: { emoji: '', name: '绿林盗贼宝藏斗篷', vibe: '猎绿古铜 · 金币斜挎' },
    plaid: { emoji: '', name: '红铜森林格子衬衫', vibe: '砖红炭灰 · 皮质护腕' },
    sweater: { emoji: '', name: '松石绿编织学院毛衣', vibe: '松石粗织 · 复古肘贴' },
    cyber: { emoji: '', name: '霓虹骇客电路机甲', vibe: '石墨荧绿 · 全息腕端' },
  },
  otter: {
    none: { emoji: '', name: '碧波条纹泳裤', vibe: '海青白条 · 航海泳裤' },
    hoodie: { emoji: '', name: '蔚蓝水手连帽卫衣', vibe: '海青条纹 · 麻绳船锚' },
    overalls: { emoji: '', name: '渔夫海盐水洗背带', vibe: '海盐蔚蓝 · 明黄卡扣' },
    cloak: { emoji: '', name: '碧海浪花旅人斗篷', vibe: '浪青珠白 · 金贝胸扣' },
    plaid: { emoji: '', name: '落日暖橙河畔格纹', vibe: '晚霞杏橙 · 藏青河风' },
    sweater: { emoji: '', name: '奶油缆绳航海毛衣', vibe: '奶白粗织 · 藏青船锚' },
    cyber: { emoji: '', name: '深海潜流碧蓝战甲', vibe: '珠银碧青 · 声呐光环' },
  },
  ramian: {
    none: { emoji: '', name: '电蓝闪电泳裤', vibe: '深蓝三角 · 荧光绿电纹' },
    hoodie: { emoji: '', name: '电音青蓝街头卫衣', vibe: '冰青钴蓝 · 荧光绿电纹' },
    overalls: { emoji: '', name: '拉面小馆靛蓝背带', vibe: '拉面徽章 · 街头厨师风' },
    cloak: { emoji: '', name: '星夜电音幻蓝斗篷', vibe: '电蓝荧绿 · 闪电金扣' },
    plaid: { emoji: '', name: '潮流蓝红撞色格纹', vibe: '赤红钴蓝 · 滑板叠穿' },
    sweater: { emoji: '', name: '奶油闪电学院毛衣', vibe: '奶白蓝绿 · 闪电徽章' },
    cyber: { emoji: '', name: '霓虹拉面电音机甲', vibe: '玄黑电蓝 · 绿黄音浪' },
  },
  rf_cui: {
    none: { emoji: '', name: '星蓝鎏金泳裤', vibe: '深海宝蓝 · 星金滚边' },
    hoodie: { emoji: '', name: '深海蓝白潮流夹克', vibe: '原设蓝白 · 都市叠穿' },
    overalls: { emoji: '', name: '星弦乐师丹宁工装', vibe: '夜靛修身 · 银琴胸针' },
    cloak: { emoji: '', name: '星弦魔导吟游袍', vibe: '星蓝鎏金 · 吟游法袍' },
    plaid: { emoji: '', name: '星蓝白格学院衬衣', vibe: '钴蓝白格 · 金线细纹' },
    sweater: { emoji: '', name: '海盐蓝白条纹毛衣', vibe: '海蓝奶白 · 清爽条纹' },
    cyber: { emoji: '', name: '星律光弦赛博礼装', vibe: '夜蓝金青 · 五线光弦' },
  },
  lingxun: {
    none: { emoji: '', name: '苍风鎏金龙泳裤', vibe: '苍蓝金纹 · 温泉清爽' },
    hoodie: { emoji: '', name: '风旅冒险轻甲装', vibe: '原设白衣 · 银肩甲皮带' },
    overalls: { emoji: '', name: '赏金委托猎人工装', vibe: '深棕工装 · 委托卷轴袋' },
    cloak: { emoji: '', name: '巽风星纹魔导袍', vibe: '青蓝风纹 · 法师披风袍' },
    plaid: EDITION.hasStudyFeatures
      ? { emoji: '', name: '计算机系格子衬衫', vibe: '蓝白格纹 · 本科日常风' }
      : { emoji: '', name: '苍蓝格纹休闲衬衣', vibe: '蓝白格纹 · 清风日常风' },
    sweater: { emoji: '', name: '美食探店休闲毛衣', vibe: '暖金苍蓝 · 逛吃听歌装' },
    cyber: { emoji: '', name: '0x 疾风赛博机甲', vibe: '玄蓝霓虹 · 0x 符文光翼' },
  },
  cuicuisha: {
    none: { emoji: '', name: '浪花深海泳裤', vibe: '深海浪纹 · 粉色肉垫' },
    hoodie: { emoji: '', name: '复古格纹短袖日常', vibe: '原设格纹 · 蓝白格方巾' },
    overalls: { emoji: '', name: '鲨鲨海盐背带工装', vibe: '靛蓝丹宁 · 深蓝小狐贴布' },
    cloak: { emoji: '', name: '潮汐星海魔导披风', vibe: '星蓝浪纹 · 蓝宝石胸扣' },
    plaid: { emoji: '', name: '海滨冲浪连帽卫衣', vibe: '冰青撞色 · 浪花胸徽' },
    sweater: { emoji: '', name: '暖绒海盐条纹毛衣', vibe: '蓝白绞花 · 浅蓝小围巾' },
    cyber: { emoji: '', name: '深海星潮赛博战甲', vibe: '玄蓝霓虹 · 发光浪花甲' },
  },
  xiaoyu: {
    none: { emoji: '', name: '霜翼深海三角泳裤', vibe: '冰蓝羽纹 · 弯月毛纹' },
    hoodie: { emoji: '', name: '霜蓝羽翼连帽卫衣', vibe: '露翼剪裁 · 分层蓝围巾' },
    overalls: { emoji: '', name: '雾蓝羽徽丹宁工装', vibe: '银羽徽章 · 奶白短袖' },
    cloak: { emoji: '', name: '星霜半肩魔导披风', vibe: '冰晶蓝扣 · 羽毛暗纹' },
    plaid: { emoji: '', name: '冰蓝雪白学院格纹', vibe: '清爽敞衫 · 深蓝长裤' },
    sweater: { emoji: '', name: '雪花菱格暖冬毛衣', vibe: '霜白雪纹 · 渐变蓝围巾' },
    cyber: { emoji: '', name: '霜翼星轨赛博战甲', vibe: '冰青光路 · 羽翼护肩' },
  },
  dongdong: {
    none: { emoji: '', name: '音符金铃温泉泳裤', vibe: '蓝白泳裤 · 音符金铃项圈' },
    hoodie: { emoji: '', name: '米杏连帽日常卫衣', vibe: '原设米杏 · 金铃项圈配饰' },
    overalls: { emoji: '', name: '音符徽章牛仔背带', vibe: '深蓝丹宁 · 蓝色十六分音符' },
    cloak: { emoji: '', name: '星月乐谱魔导斗篷', vibe: '藏蓝金绣 · 跃动音符披风' },
    plaid: { emoji: '', name: '暖橙格纹短袖日常', vibe: '橙黑格纹 · 情侣清爽短裤' },
    sweater: { emoji: '', name: '焦糖菱格蓝围巾装', vibe: '暖棕菱格 · 天蓝针织围巾' },
    cyber: { emoji: '', name: '霓虹音律赛博机甲', vibe: '玄黑冰蓝 · 发光音符战衣' },
  },
  mingsu: {
    none: { emoji: '', name: '流云弯月温泉泳裤', vibe: '摘帽露额纹 · 墨青金边泳裤' },
    hoodie: { emoji: '', name: '灰蓝樱花羽织街拍', vibe: '招牌红M帽 · 爪印领巾羽织' },
    overalls: { emoji: '', name: '流云徽章炭灰背带', vibe: '招牌红M帽 · 金月工装丹宁' },
    cloak: { emoji: '', name: '墨青鎏金流云羽织', vibe: '招牌红M帽 · 溟海长羽织袍' },
    plaid: { emoji: '', name: '米杏冲锋夹克金铃', vibe: '招牌红M帽 · 麻花绳大金铃' },
    sweater: { emoji: '', name: '炭灰金线菱格毛衣', vibe: '招牌红M帽 · 墨青针织围巾' },
    cyber: { emoji: '', name: '玄黑流云赛博战衣', vibe: '招牌红M帽 · 冰青鎏金机能' },
  },
};

export function getSpeciesOutfitMeta(species: CharacterSpecies, outfitStyle: OutfitStyle): BespokeOutfitMeta {
  const key = (species === 'human' ? 'fox' : species) as Exclude<CharacterSpecies, 'human'>;
  const speciesOutfits =
    typeof key === 'string' && Object.prototype.hasOwnProperty.call(SPECIES_BESPOKE_OUTFITS, key)
      ? SPECIES_BESPOKE_OUTFITS[key]
      : SPECIES_BESPOKE_OUTFITS.fox;
  return typeof outfitStyle === 'string' &&
    Object.prototype.hasOwnProperty.call(speciesOutfits, outfitStyle)
    ? speciesOutfits[outfitStyle]
    : SPECIES_BESPOKE_OUTFITS.fox.hoodie;
}

export const ACCESSORY_OPTIONS: { id: AccessoryType; label: string; emoji: string }[] = [
  { id: 'none', label: '无配饰', emoji: '' },
  { id: 'glasses', label: '像素眼镜', emoji: '' },
  { id: 'crown', label: '小皇冠', emoji: '' },
  { id: 'bow', label: '蝴蝶结', emoji: '' },
  { id: 'headphones', label: '头戴耳机', emoji: '' },
  { id: 'wizardHat', label: '魔法尖帽', emoji: '' },
  { id: 'flower', label: '头顶小花', emoji: '' },
  { id: 'goggles', label: '赛博护目镜', emoji: '' },
  { id: 'scarf', label: '针织红围巾', emoji: '' },
  { id: 'wings', label: '像素天使翼', emoji: '' },
  { id: 'catphones', label: '霓虹猫耳麦', emoji: '' },
];

export const CHARACTER_PRESETS: CharacterPreset[] = [
  {
    id: 'dongdong-owner-fox',
    label: '东东·橙色休止符狐',
    emoji: '◆',
    tagline: '小屋主人 · 额头四分休止符+蓝16分音符耳饰+翠绿瞳孔',
    species: 'dongdong',
    hairStyle: 'short',
    hairColor: '#f59e0b',
    skinColor: '#fef3c7',
    outfitStyle: 'hoodie',
    outfitColor: 'native',
    pantsColor: 'native',
    accessory: 'none',
  },
  {
    id: 'dongdong-fox',
    label: '东东赤狐经典',
    emoji: '◆',
    tagline: '元气赤狐 · 暖冬红围巾',
    species: 'fox',
    hairStyle: 'short',
    hairColor: '#ea580c',
    skinColor: '#fff7ed',
    outfitStyle: 'hoodie',
    outfitColor: '#f59e0b',
    pantsColor: '#334155',
    accessory: 'scarf',
  },
  {
    id: 'sakura-miko-cat',
    label: '樱花巫女猫',
    emoji: '◆',
    tagline: '雪白猫娘 · 樱粉斗篷',
    species: 'cat',
    hairStyle: 'twintails',
    hairColor: '#f8fafc',
    skinColor: '#fbcfe8',
    outfitStyle: 'cloak',
    outfitColor: '#ec4899',
    pantsColor: '#e11d48',
    accessory: 'bow',
  },
  {
    id: 'cyber-neon-wolf',
    label: '赛博霓虹狼',
    emoji: '◆',
    tagline: '极光雪狼 · 赛博护目镜',
    species: 'wolf',
    hairStyle: 'short',
    hairColor: '#94a3b8',
    skinColor: '#f1f5f9',
    outfitStyle: 'cyber',
    outfitColor: '#0ea5e9',
    pantsColor: '#334155',
    accessory: 'goggles',
  },
  {
    id: 'kungfu-bamboo-panda',
    label: '功夫竹林熊',
    emoji: '◆',
    tagline: '竹林国宝 · 霓虹猫耳麦',
    species: 'panda',
    hairStyle: 'short',
    hairColor: '#f8fafc',
    skinColor: '#f1f5f9',
    outfitStyle: 'hoodie',
    outfitColor: '#10b981',
    pantsColor: '#334155',
    accessory: 'catphones',
  },
  {
    id: 'starlight-dragon-knight',
    label: '星穹龙骑士',
    emoji: '◆',
    tagline: '星辰小龙 · 像素天使翼',
    species: 'dragon',
    hairStyle: 'short',
    hairColor: '#8b5cf6',
    skinColor: '#fef08a',
    outfitStyle: 'cloak',
    outfitColor: '#3b82f6',
    pantsColor: '#334155',
    accessory: 'wings',
  },
  {
    id: 'forest-sakura-deer',
    label: '森林樱花鹿',
    emoji: '◆',
    tagline: '樱花小鹿 · 森林田园风',
    species: 'deer',
    hairStyle: 'bob',
    hairColor: '#b45309',
    skinColor: '#fed7aa',
    outfitStyle: 'overalls',
    outfitColor: '#f97316',
    pantsColor: '#14b8a6',
    accessory: 'flower',
  },
  {
    id: 'ramian-blue-panda',
    label: '蓝熊猫·拉面',
    emoji: '◆',
    tagline: '异色瞳蓝熊猫 · 街头卫衣+护目镜',
    species: 'ramian',
    hairStyle: 'short',
    hairColor: '#0ea5e9',
    skinColor: '#f1f5f9',
    outfitStyle: 'hoodie',
    outfitColor: 'native',
    pantsColor: 'native',
    accessory: 'none',
  },
  {
    id: 'rf-cui-mage-wolf',
    label: 'RF崔铭哲·魔导狼',
    emoji: '◆',
    tagline: '蓝白金瞳眼镜狼 · 星辰魔法袍/吟游诗人',
    species: 'rf_cui',
    hairStyle: 'short',
    hairColor: '#2563eb',
    skinColor: '#f8fafc',
    outfitStyle: 'cloak',
    outfitColor: 'native',
    pantsColor: 'native',
    accessory: 'none',
  },
  {
    id: 'lingxun-wind-dragon',
    label: '凌巽(0x)·风系龙',
    emoji: '◆',
    tagline: '蓝金红瞳风系龙 · 精通全武器的法师冒险者',
    species: 'lingxun',
    hairStyle: 'short',
    hairColor: '#3b6796',
    skinColor: '#f8fafc',
    outfitStyle: 'hoodie',
    outfitColor: 'native',
    pantsColor: 'native',
    accessory: 'none',
  },
  {
    id: 'cuicuisha-blue-fox',
    label: '脆脆鲨·深蓝星瞳狐',
    emoji: '◆',
    tagline: '东东的专属伴侣 · 星空蓝瞳+耳挂护目镜与蓝铃铛',
    species: 'cuicuisha',
    hairStyle: 'short',
    hairColor: '#0e2c66',
    skinColor: '#f8fafc',
    outfitStyle: 'hoodie',
    outfitColor: 'native',
    pantsColor: 'native',
    accessory: 'none',
  },
  {
    id: 'xiaoyu-frost-wing',
    label: '萧羽·霜翼冰蓝旅者',
    emoji: '◆',
    tagline: `霜翼蓝角幻兽旅客 · 漫游极光雪镇与${EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}`,
    species: 'xiaoyu',
    hairStyle: 'short',
    hairColor: '#f8fafc',
    skinColor: '#7dd3fc',
    outfitStyle: 'hoodie',
    outfitColor: 'native',
    pantsColor: 'native',
    accessory: 'none',
  },
  {
    id: 'mingsu-cloud-wolf',
    label: '溟溯·流云红帽狼',
    emoji: '◆',
    tagline: '红M帽金白流云狼 · 爱逛小镇与拉面馆嗦面',
    species: 'mingsu',
    hairStyle: 'short',
    hairColor: '#374151',
    skinColor: '#f8fafc',
    outfitStyle: 'hoodie',
    outfitColor: 'native',
    pantsColor: 'native',
    accessory: 'none',
  },
  {
    id: 'aurora-dragonwolf',
    label: '星穹龙狼游侠',
    emoji: '◆',
    tagline: '霜银龙狼 · 龙角折翼',
    species: 'dragonwolf',
    hairStyle: 'short',
    hairColor: '#94a3b8',
    skinColor: '#f1f5f9',
    outfitStyle: 'cloak',
    outfitColor: '#3b82f6',
    pantsColor: '#334155',
    accessory: 'none',
  },
  {
    id: 'amber-tiger-ranger',
    label: '森系斑纹虎',
    emoji: '◆',
    tagline: '元气老虎 · 连帽卫衣',
    species: 'tiger',
    hairStyle: 'short',
    hairColor: '#ea580c',
    skinColor: '#fff7ed',
    outfitStyle: 'hoodie',
    outfitColor: '#10b981',
    pantsColor: '#334155',
    accessory: 'none',
  },
];

export const PET_SPECIES_OPTIONS: {
  id: PetSpecies;
  label: string;
  emoji: string;
  defaultFur: string;
  defaultAccent: string;
  defaultName: string;
}[] = [
  { id: 'cat', label: '小橘猫', emoji: '', defaultFur: '#f97316', defaultAccent: '#fed7aa', defaultName: '小橘' },
  { id: 'shiba', label: '小柴犬', emoji: '', defaultFur: '#d97706', defaultAccent: '#fde68a', defaultName: '阿柴' },
  { id: 'bunny', label: '垂耳兔', emoji: '', defaultFur: '#f8fafc', defaultAccent: '#fff7ed', defaultName: '糯米' },
  { id: 'fox', label: '迷你小赤狐', emoji: '', defaultFur: '#ea580c', defaultAccent: '#fff7ed', defaultName: '阿狐' },
  { id: 'duck', label: '像素鸭', emoji: '', defaultFur: '#facc15', defaultAccent: '#fef08a', defaultName: '嘎嘎' },
  { id: 'dragon', label: '迷你小龙', emoji: '', defaultFur: '#10b981', defaultAccent: '#fef08a', defaultName: '小绿龙' },
  { id: 'panda', label: '滚滚小熊猫', emoji: '', defaultFur: '#1e293b', defaultAccent: '#f1f5f9', defaultName: '滚滚' },
  { id: 'penguin', label: '像素小企鹅', emoji: '', defaultFur: '#1e293b', defaultAccent: '#f1f5f9', defaultName: '波波' },
];

export const PET_OUTFIT_OPTIONS: { id: PetOutfit; label: string; emoji: string }[] = [
  { id: 'none', label: '原生毛茸茸', emoji: '' },
  { id: 'scarf', label: '暖心红围巾', emoji: '' },
  { id: 'bowtie', label: '绅士小领结', emoji: '' },
  { id: 'crown', label: '迷你小皇冠', emoji: '' },
  { id: 'hat', label: '魔法尖尖帽', emoji: '' },
  { id: 'shades', label: '酷炫像素墨镜', emoji: '' },
  { id: 'backpack', label: '探险小书包', emoji: '' },
  { id: 'tophat', label: '绅士小礼帽', emoji: '' },
  { id: 'wings', label: '星光小翅膀', emoji: '' },
];

export const HAIR_FUR_PALETTE = [
  '#3b2214', '#1e293b', '#b45309', '#ea580c', '#f59e0b',
  '#f8fafc', '#94a3b8', '#ec4899', '#8b5cf6', '#0ea5e9', '#10b981', '#be123c',
];

export const SKIN_MUZZLE_PALETTE = [
  '#fed7aa', '#fde68a', '#f5c7a9', '#d69e7a', '#fff7ed', '#f1f5f9', '#fef08a', '#fbcfe8',
];

export const CLOTHES_PALETTE = [
  '#f59e0b', '#ef4444', '#3b82f6', '#10b981', '#8b5cf6',
  '#ec4899', '#0ea5e9', '#14b8a6', '#f97316', '#334155', '#e11d48', '#84cc16',
];

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

const RANDOM_NAMES = [
  '绒谷旅人', '像素游侠', '森林访客', '云朵漫步者', '糖果冒险家',
  '拾光小友', '柴火守望者', '奇遇小客', '晚风行者', '松果收集家',
];

const SPECIES_DEFAULT_COLORS: Readonly<Record<CharacterSpecies, { fur: string[]; skin: string[] }>> = {
  human: {
    fur: ['#3b2214', '#1e293b', '#92400e', '#ec4899', '#6366f1', '#0ea5e9', '#f59e0b'],
    skin: ['#fed7aa', '#fde68a', '#f5c7a9'],
  },
  fox: {
    fur: ['#ea580c', '#f97316', '#f8fafc', '#be123c'],
    skin: ['#fff7ed', '#fef3c7'],
  },
  cat: {
    fur: ['#f59e0b', '#334155', '#f8fafc', '#94a3b8', '#ec4899'],
    skin: ['#fff7ed', '#fbcfe8'],
  },
  bunny: {
    fur: ['#f8fafc', '#fde68a', '#fbcfe8', '#94a3b8'],
    skin: ['#fbcfe8', '#fff7ed'],
  },
  wolf: {
    fur: ['#94a3b8', '#64748b', '#334155', '#f8fafc', '#0ea5e9'],
    skin: ['#f1f5f9', '#e2e8f0'],
  },
  bear: {
    fur: ['#78350f', '#92400e', '#f8fafc', '#b45309'],
    skin: ['#fde68a', '#fed7aa'],
  },
  panda: {
    fur: ['#f8fafc', '#f1f5f9'],
    skin: ['#fff7ed', '#f1f5f9'],
  },
  dragon: {
    fur: ['#8b5cf6', '#10b981', '#0ea5e9', '#be123c'],
    skin: ['#fef08a', '#fde68a', '#f1f5f9'],
  },
  deer: {
    fur: ['#b45309', '#ea580c', '#d69e7a', '#fbcfe8'],
    skin: ['#fed7aa', '#fff7ed', '#fbcfe8'],
  },
  snowleopard: {
    fur: ['#f8fafc', '#94a3b8', '#0ea5e9'],
    skin: ['#f1f5f9', '#fff7ed'],
  },
  dragonwolf: {
    fur: ['#94a3b8', '#0ea5e9', '#8b5cf6', '#f8fafc'],
    skin: ['#f1f5f9', '#fef08a'],
  },
  tiger: {
    fur: ['#ea580c', '#f59e0b', '#f8fafc', '#be123c'],
    skin: ['#fff7ed', '#fed7aa'],
  },
  owl: {
    fur: ['#b45309', '#f8fafc', '#94a3b8'],
    skin: ['#fff7ed', '#fde68a'],
  },
  corgi: {
    fur: ['#f59e0b', '#ea580c', '#b45309'],
    skin: ['#fff7ed', '#fed7aa'],
  },
  panther: {
    fur: ['#1e293b', '#3b2214', '#8b5cf6'],
    skin: ['#f1f5f9', '#fde68a'],
  },
  shiba: {
    fur: ['#f59e0b', '#ea580c', '#f8fafc'],
    skin: ['#fff7ed', '#fed7aa'],
  },
  raccoon: {
    fur: ['#94a3b8', '#b45309', '#3b2214'],
    skin: ['#f1f5f9', '#fed7aa'],
  },
  otter: {
    fur: ['#b45309', '#3b2214', '#94a3b8'],
    skin: ['#fed7aa', '#fff7ed'],
  },
  ramian: {
    fur: ['#0ea5e9', '#3b82f6'],
    skin: ['#f1f5f9'],
  },
  rf_cui: {
    fur: ['#2563eb', '#1d4ed8', '#3b82f6'],
    skin: ['#f8fafc', '#f1f5f9'],
  },
  lingxun: {
    fur: ['#3b6796', '#2563eb', '#0284c7'],
    skin: ['#f8fafc', '#e0f2fe'],
  },
  cuicuisha: {
    fur: ['#0e2c66', '#1d4ed8', '#0284c7'],
    skin: ['#f8fafc', '#e0f2fe'],
  },
  xiaoyu: {
    fur: ['#f8fafc', '#7dd3fc', '#1e3a8a'],
    skin: ['#f8fafc', '#bae6fd'],
  },
  dongdong: {
    fur: ['#f59e0b', '#ea580c', '#fbbf24'],
    skin: ['#fef3c7', '#fff7ed'],
  },
  mingsu: {
    fur: ['#374151', '#1f2937', '#facc15'],
    skin: ['#f8fafc', '#fef9c3'],
  },
};

export function generateRandomCharacter(preferredSpecies?: CharacterSpecies): CharacterConfig {
  const speciesPool: CharacterSpecies[] = [
    'fox',
    'cat',
    'bunny',
    'wolf',
    'bear',
    'panda',
    'dragon',
    'deer',
    'snowleopard',
    'dragonwolf',
    'tiger',
    'owl',
    'corgi',
    'panther',
    'shiba',
    'raccoon',
    'otter',
    'ramian',
    'rf_cui',
    'lingxun',
    'cuicuisha',
    'xiaoyu',
    'dongdong',
    'mingsu',
  ];
  const validPreferred =
    typeof preferredSpecies === 'string' &&
    Object.prototype.hasOwnProperty.call(SPECIES_DEFAULT_COLORS, preferredSpecies)
      ? preferredSpecies
      : undefined;
  const species = validPreferred || pick(speciesPool);
  const speciesPalette = Object.prototype.hasOwnProperty.call(SPECIES_DEFAULT_COLORS, species)
    ? SPECIES_DEFAULT_COLORS[species]
    : SPECIES_DEFAULT_COLORS.fox;

  const num = Math.floor(100 + Math.random() * 900);
  return {
    nickname: `${pick(RANDOM_NAMES)}#${num}`,
    mode: 'procedural',
    species,
    hairStyle: 'short',
    hairColor: speciesPalette.fur[0],
    skinColor: speciesPalette.skin[0],
    outfitStyle: pick(['hoodie', 'overalls', 'cloak', 'plaid', 'sweater', 'cyber'] as const),
    outfitColor: 'native',
    pantsColor: 'native',
    accessory: 'none',
    customSpriteDataUrl: null,
  };
}

/**
 * Canonical locked real names for real-life friends, owner & partner.
 * These characters ALWAYS display their true name and CANNOT be renamed.
 */
export const LOCKED_CHARACTER_NAMES: Readonly<Partial<Record<CharacterSpecies, string>>> = {
  dongdong: '东东',
  cuicuisha: '脆脆鲨',
  ramian: '拉面',
  rf_cui: 'RF崔铭哲',
  lingxun: '凌巽',
  xiaoyu: '萧羽',
  mingsu: '溟溯',
};

/**
 * Default display name for every playable species when no custom name is set.
 */
export const DEFAULT_CHARACTER_NAMES: Readonly<Record<CharacterSpecies, string>> = {
  human: '小屋旅人',
  dongdong: '东东',
  cuicuisha: '脆脆鲨',
  ramian: '拉面',
  rf_cui: 'RF崔铭哲',
  lingxun: '凌巽',
  xiaoyu: '萧羽',
  mingsu: '溟溯',
  fox: '小赤狐',
  cat: '奶糖猫',
  bunny: '雪球兔',
  wolf: '极光狼',
  bear: '蜂蜜熊',
  panda: '竹林团子',
  dragon: '星辰小龙',
  deer: '樱花小鹿',
  snowleopard: '霜雪豹',
  dragonwolf: '星穹龙狼',
  tiger: '琥珀小虎',
  owl: '星夜鸮',
  corgi: '暖阳柯基',
  panther: '夜影黑豹',
  shiba: '元气柴柴',
  raccoon: '机灵浣熊',
  otter: '河畔水獭',
};

export function isSpeciesNicknameLocked(species: CharacterSpecies): boolean {
  return (
    typeof species === 'string' &&
    Object.prototype.hasOwnProperty.call(LOCKED_CHARACTER_NAMES, species) &&
    Boolean(LOCKED_CHARACTER_NAMES[species])
  );
}

export const MAX_CHARACTER_NICKNAME_LEN = 18;

export function resolveSpeciesNickname(
  species: CharacterSpecies,
  speciesNicknames?: Partial<Record<CharacterSpecies, string>>
): string {
  if (typeof species !== 'string') return '小屋旅人';
  if (Object.prototype.hasOwnProperty.call(LOCKED_CHARACTER_NAMES, species)) {
    const locked = LOCKED_CHARACTER_NAMES[species];
    if (locked) return locked;
  }
  const rawCustom =
    speciesNicknames && Object.prototype.hasOwnProperty.call(speciesNicknames, species)
      ? speciesNicknames[species]
      : undefined;
  const custom =
    typeof rawCustom === 'string'
      ? rawCustom.trim().slice(0, MAX_CHARACTER_NICKNAME_LEN)
      : '';
  const defaultName = Object.prototype.hasOwnProperty.call(DEFAULT_CHARACTER_NAMES, species)
    ? DEFAULT_CHARACTER_NAMES[species]
    : undefined;
  return custom || defaultName || '小屋旅人';
}

export function applySpeciesSwitch(
  prev: CharacterConfig,
  nextSpecies: CharacterSpecies,
  patch: Partial<CharacterConfig> = {}
): CharacterConfig {
  const safeNextSpecies: CharacterSpecies =
    typeof nextSpecies === 'string' &&
    Object.prototype.hasOwnProperty.call(DEFAULT_CHARACTER_NAMES, nextSpecies)
      ? nextSpecies
      : 'fox';
  const nextMap: Partial<Record<CharacterSpecies, string>> = {};
  if (prev.speciesNicknames && typeof prev.speciesNicknames === 'object') {
    for (const [key, val] of Object.entries(prev.speciesNicknames)) {
      if (
        Object.prototype.hasOwnProperty.call(DEFAULT_CHARACTER_NAMES, key) &&
        !isSpeciesNicknameLocked(key as CharacterSpecies) &&
        typeof val === 'string'
      ) {
        const trimmedVal = val.trim().slice(0, MAX_CHARACTER_NICKNAME_LEN);
        if (trimmedVal && trimmedVal !== DEFAULT_CHARACTER_NAMES[key as CharacterSpecies]) {
          nextMap[key as CharacterSpecies] = trimmedVal;
        }
      }
    }
  }
  const prevSpeciesValid =
    typeof prev.species === 'string' &&
    Object.prototype.hasOwnProperty.call(DEFAULT_CHARACTER_NAMES, prev.species);
  // Persist previous non-locked character's current custom name independently
  if (prevSpeciesValid && !isSpeciesNicknameLocked(prev.species)) {
    const prevTrimmed = (prev.nickname ?? '').trim().slice(0, MAX_CHARACTER_NICKNAME_LEN);
    if (prevTrimmed && prevTrimmed !== DEFAULT_CHARACTER_NAMES[prev.species]) {
      nextMap[prev.species] = prevTrimmed;
    } else {
      delete nextMap[prev.species];
    }
  }
  const nextNickname = resolveSpeciesNickname(safeNextSpecies, nextMap);
  return {
    ...prev,
    ...patch,
    species: safeNextSpecies,
    speciesNicknames: nextMap,
    nickname: nextNickname,
  };
}

export function updateSpeciesNickname(prev: CharacterConfig, rawInput: string): CharacterConfig {
  if (isSpeciesNicknameLocked(prev.species)) {
    return {
      ...prev,
      nickname: LOCKED_CHARACTER_NAMES[prev.species]!,
    };
  }
  const safeInput =
    typeof rawInput === 'string'
      ? rawInput.slice(0, MAX_CHARACTER_NICKNAME_LEN)
      : '';
  const nextMap: Partial<Record<CharacterSpecies, string>> = {};
  if (prev.speciesNicknames && typeof prev.speciesNicknames === 'object') {
    for (const [key, val] of Object.entries(prev.speciesNicknames)) {
      if (
        Object.prototype.hasOwnProperty.call(DEFAULT_CHARACTER_NAMES, key) &&
        !isSpeciesNicknameLocked(key as CharacterSpecies) &&
        typeof val === 'string'
      ) {
        const trimmedVal = val.trim().slice(0, MAX_CHARACTER_NICKNAME_LEN);
        if (trimmedVal && trimmedVal !== DEFAULT_CHARACTER_NAMES[key as CharacterSpecies]) {
          nextMap[key as CharacterSpecies] = trimmedVal;
        }
      }
    }
  }
  const prevSpeciesValid =
    typeof prev.species === 'string' &&
    Object.prototype.hasOwnProperty.call(DEFAULT_CHARACTER_NAMES, prev.species);
  const trimmed = safeInput.trim().slice(0, MAX_CHARACTER_NICKNAME_LEN);
  if (prevSpeciesValid) {
    if (trimmed && trimmed !== DEFAULT_CHARACTER_NAMES[prev.species]) {
      nextMap[prev.species] = trimmed;
    } else {
      delete nextMap[prev.species];
    }
  }
  return {
    ...prev,
    nickname: safeInput,
    speciesNicknames: nextMap,
  };
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const VALID_CHARACTER_SPECIES_SET = new Set<CharacterSpecies>(
  SPECIES_OPTIONS.map((opt) => opt.id)
);
const VALID_HAIR_STYLE_SET = new Set<HairStyle>(['short', 'ahoge', 'twintails', 'curly', 'bob']);
const VALID_OUTFIT_STYLE_SET = new Set<OutfitStyle>(OUTFIT_OPTIONS.map((opt) => opt.id));

function createDefaultCharacterConfig(): CharacterConfig {
  if (EDITION.isPureGame) {
    return {
      nickname: '阿绒',
      speciesNicknames: { fox: '阿绒' },
      mode: 'procedural',
      species: 'fox',
      hairStyle: 'short',
      hairColor: '#ea580c',
      skinColor: '#fff7ed',
      outfitStyle: 'hoodie',
      outfitColor: 'native',
      pantsColor: 'native',
      accessory: 'none',
      customSpriteDataUrl: null,
    };
  }
  return {
    nickname: '东东',
    speciesNicknames: {},
    mode: 'procedural',
    species: 'dongdong',
    hairStyle: 'short',
    hairColor: '#f59e0b',
    skinColor: '#fef3c7',
    outfitStyle: 'hoodie',
    outfitColor: 'native',
    pantsColor: 'native',
    accessory: 'none',
    customSpriteDataUrl: null,
  };
}

export function sanitizeCharacterConfig(raw: unknown): CharacterConfig {
  const fallback = createDefaultCharacterConfig();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return fallback;
  }
  const obj = raw as Record<string, unknown>;

  const wasLegacyHuman = obj.species === 'human';
  let species: CharacterSpecies;
  if (wasLegacyHuman) {
    species = 'fox';
  } else if (
    typeof obj.species === 'string' &&
    VALID_CHARACTER_SPECIES_SET.has(obj.species as CharacterSpecies)
  ) {
    species = obj.species as CharacterSpecies;
  } else {
    species = fallback.species;
  }

  const speciesColors = SPECIES_DEFAULT_COLORS[species] ?? SPECIES_DEFAULT_COLORS.fox;
  const hairColor = wasLegacyHuman
    ? '#ea580c'
    : typeof obj.hairColor === 'string' && HEX_COLOR_RE.test(obj.hairColor)
      ? obj.hairColor
      : speciesColors.fur[0];
  const skinColor = wasLegacyHuman
    ? '#fff7ed'
    : typeof obj.skinColor === 'string' && HEX_COLOR_RE.test(obj.skinColor)
      ? obj.skinColor
      : speciesColors.skin[0];

  const hairStyle: HairStyle =
    typeof obj.hairStyle === 'string' && VALID_HAIR_STYLE_SET.has(obj.hairStyle as HairStyle)
      ? (obj.hairStyle as HairStyle)
      : 'short';
  const outfitStyle: OutfitStyle =
    typeof obj.outfitStyle === 'string' && VALID_OUTFIT_STYLE_SET.has(obj.outfitStyle as OutfitStyle)
      ? (obj.outfitStyle as OutfitStyle)
      : 'hoodie';

  // Player recolor & accessories remain permanently disabled ('native' / 'none' / 'procedural').
  const outfitColor = 'native';
  const pantsColor = 'native';

  const nextMap: Partial<Record<CharacterSpecies, string>> = {};
  if (
    obj.speciesNicknames &&
    typeof obj.speciesNicknames === 'object' &&
    !Array.isArray(obj.speciesNicknames)
  ) {
    for (const [key, val] of Object.entries(obj.speciesNicknames as Record<string, unknown>)) {
      if (
        VALID_CHARACTER_SPECIES_SET.has(key as CharacterSpecies) &&
        !isSpeciesNicknameLocked(key as CharacterSpecies) &&
        typeof val === 'string'
      ) {
        const trimmed = val.trim().slice(0, MAX_CHARACTER_NICKNAME_LEN);
        if (trimmed && trimmed !== DEFAULT_CHARACTER_NAMES[key as CharacterSpecies]) {
          nextMap[key as CharacterSpecies] = trimmed;
        }
      }
    }
  }

  let nickname: string;
  if (isSpeciesNicknameLocked(species)) {
    nickname = LOCKED_CHARACTER_NAMES[species]!;
  } else {
    const curName =
      typeof obj.nickname === 'string'
        ? obj.nickname.trim().slice(0, MAX_CHARACTER_NICKNAME_LEN)
        : '';
    if (curName && !nextMap[species] && curName !== DEFAULT_CHARACTER_NAMES[species]) {
      nextMap[species] = curName;
    }
    nickname = resolveSpeciesNickname(species, nextMap);
  }

  return {
    nickname,
    speciesNicknames: nextMap,
    mode: 'procedural',
    species,
    hairStyle,
    hairColor,
    skinColor,
    outfitStyle,
    outfitColor,
    pantsColor,
    accessory: 'none',
    customSpriteDataUrl: null,
  };
}

export function loadOrCreateCharacter(): CharacterConfig {
  try {
    const raw = localStorage.getItem(CHAR_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const sanitized = sanitizeCharacterConfig(parsed);
        if (JSON.stringify(sanitized) !== raw) {
          saveCharacter(sanitized);
        }
        return sanitized;
      }
    }
  } catch {
    // ignore storage errors
  }
  return createDefaultCharacterConfig();
}

export function saveCharacter(cfg: CharacterConfig) {
  try {
    const normalized = sanitizeCharacterConfig(cfg);
    localStorage.setItem(CHAR_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // ignore quota errors
  }
}

const VALID_PET_SPECIES_MAP = new Map<PetSpecies, (typeof PET_SPECIES_OPTIONS)[number]>(
  PET_SPECIES_OPTIONS.map((opt) => [opt.id, opt])
);
const VALID_PET_OUTFIT_SET = new Set<PetOutfit>(PET_OUTFIT_OPTIONS.map((opt) => opt.id));

function sanitizePetConfig(raw: unknown): PetConfig {
  const obj =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : null;
  const rawSpecies = typeof obj?.species === 'string' ? (obj.species as PetSpecies) : 'cat';
  const speciesMeta = VALID_PET_SPECIES_MAP.get(rawSpecies) ?? PET_SPECIES_OPTIONS[0];
  const rawOutfit = typeof obj?.outfit === 'string' ? (obj.outfit as PetOutfit) : 'scarf';
  const outfit: PetOutfit = VALID_PET_OUTFIT_SET.has(rawOutfit) ? rawOutfit : 'scarf';
  const trimmedName = typeof obj?.name === 'string' ? obj.name.trim() : '';
  const name = trimmedName ? trimmedName.slice(0, 12) : speciesMeta.defaultName;
  const rawFur = typeof obj?.furColor === 'string' ? obj.furColor.trim() : '';
  const furColor = HEX_COLOR_RE.test(rawFur) ? rawFur : speciesMeta.defaultFur;
  const rawAccent = typeof obj?.accentColor === 'string' ? obj.accentColor.trim() : '';
  const accentColor = HEX_COLOR_RE.test(rawAccent) ? rawAccent : speciesMeta.defaultAccent;
  return {
    name,
    species: speciesMeta.id,
    furColor,
    accentColor,
    outfit,
  };
}

export function loadOrCreatePet(): PetConfig {
  try {
    const raw = localStorage.getItem(PET_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return sanitizePetConfig(parsed);
      }
    }
  } catch {
    // ignore
  }
  return {
    name: '小橘',
    species: 'cat',
    furColor: '#f97316',
    accentColor: '#fed7aa',
    outfit: 'scarf',
  };
}

export function savePet(cfg: PetConfig) {
  try {
    const normalized = sanitizePetConfig(cfg);
    localStorage.setItem(PET_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // ignore
  }
}

const DANGEROUS_EXPLORATION_KEYS: ReadonlySet<string> = new Set([
  '__proto__',
  'constructor',
  'prototype',
  'toString',
  'valueOf',
  'hasOwnProperty',
]);

export function loadExplorationProgress(): string[] {
  try {
    const raw = localStorage.getItem(EXPLORE_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (x): x is string =>
            typeof x === 'string' &&
            x.trim().length > 0 &&
            !DANGEROUS_EXPLORATION_KEYS.has(x) &&
            !DANGEROUS_EXPLORATION_KEYS.has(x.trim())
        );
      }
    }
  } catch {
    // ignore
  }
  return [];
}

export function markExplorationDone(key: string): string[] {
  const current = loadExplorationProgress();
  if (typeof key !== 'string') {
    return current;
  }
  const trimmed = key.trim();
  if (
    !trimmed ||
    DANGEROUS_EXPLORATION_KEYS.has(key) ||
    DANGEROUS_EXPLORATION_KEYS.has(trimmed)
  ) {
    return current;
  }
  if (!current.includes(key)) {
    const next = [...current, key];
    try {
      localStorage.setItem(EXPLORE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new Event('furrytown:main-story-changed'));
      } catch {
        // ignore event dispatch errors in restricted environments
      }
    }
    return next;
  }
  return current;
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function colorDist(a: [number, number, number], b: [number, number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function averageBandColor(
  data: Uint8ClampedArray,
  w: number,
  yStart: number,
  yEnd: number,
  bgColor: [number, number, number]
): string {
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;

  for (let y = yStart; y < yEnd; y++) {
    for (let x = Math.floor(w * 0.2); x < Math.floor(w * 0.8); x++) {
      const i = (y * w + x) * 4;
      const alpha = data[i + 3];
      if (alpha < 120) continue;
      const px: [number, number, number] = [data[i], data[i + 1], data[i + 2]];
      if (colorDist(px, bgColor) < 36) continue;
      r += px[0];
      g += px[1];
      b += px[2];
      count++;
    }
  }

  if (count === 0) return '#f59e0b';
  return rgbToHex(r / count, g / count, b / count);
}

/**
 * Intelligently analyzes an uploaded image (photo, anime avatar, OC, or furry art) on client-side Canvas:
 * 1. Extracts top/mid/bottom dominant colors to configure a matching pixel character palette + guesses species vibe.
 * 2. Generates a crisp 20x24 pixel-art sprite data URL (with smart corner background keying) so the visitor
 *    can also walk around directly as a pixelized version of their uploaded image!
 */
export async function analyzeImageToPixelAvatar(
  file: File,
  current: CharacterConfig
): Promise<{
  suggestedConfig: CharacterConfig;
  pixelSpriteDataUrl: string;
}> {
  const imgUrl = URL.createObjectURL(file);
  let sampleCanvas: HTMLCanvasElement | null = null;
  let pixCanvas: HTMLCanvasElement | null = null;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('无法读取该图片，请换一张 PNG/JPG 图片重试'));
      el.src = imgUrl;
    });

    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const side = Math.min(iw, ih);
    if (side <= 0) {
      throw new Error('无法读取图片尺寸，请换一张 PNG/JPG 图片重试');
    }

    // 1. Sample 32x32 grid for palette extraction
    const sampleSize = 32;
    sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = sampleSize;
    sampleCanvas.height = sampleSize;
    const sCtx = sampleCanvas.getContext('2d');
    if (!sCtx) {
      throw new Error('无法读取图片画布上下文，请换一张 PNG/JPG 图片重试');
    }
    sCtx.imageSmoothingEnabled = true;

    // Center-crop square
    const sx = (iw - side) / 2;
    const sy = (ih - side) / 2;
    sCtx.drawImage(img, sx, sy, side, side, 0, 0, sampleSize, sampleSize);

    const imgData = sCtx.getImageData(0, 0, sampleSize, sampleSize).data;
    // Detect corner background color (top-left pixel)
    const bgColor: [number, number, number] = [imgData[0], imgData[1], imgData[2]];

    const topColor = averageBandColor(imgData, sampleSize, 2, 11, bgColor);
    const midColor = averageBandColor(imgData, sampleSize, 12, 22, bgColor);
    const lowColor = averageBandColor(imgData, sampleSize, 22, 30, bgColor);

    // 2. Build crisp 20x22 pixel-art sprite with optional smart corner background transparency
    const pw = 20;
    const ph = 22;
    pixCanvas = document.createElement('canvas');
    pixCanvas.width = pw;
    pixCanvas.height = ph;
    const pCtx = pixCanvas.getContext('2d');
    if (!pCtx) {
      throw new Error('无法读取图片画布上下文，请换一张 PNG/JPG 图片重试');
    }
    pCtx.imageSmoothingEnabled = false;
    pCtx.drawImage(img, sx, sy, side, side, 1, 1, pw - 2, ph - 2);

    const pImg = pCtx.getImageData(0, 0, pw, ph);
    const pData = pImg.data;
    // Check if the 4 corners share roughly the same flat background color -> knock it out!
    const corners = [
      (1 * pw + 1) * 4,
      (1 * pw + (pw - 2)) * 4,
      ((ph - 2) * pw + 1) * 4,
      ((ph - 2) * pw + (pw - 2)) * 4,
    ];
    const c0: [number, number, number] = [pData[corners[0]], pData[corners[0] + 1], pData[corners[0] + 2]];
    const uniformBg = corners.every((idx) => {
      if (pData[idx + 3] < 40) return true;
      return colorDist([pData[idx], pData[idx + 1], pData[idx + 2]], c0) < 42;
    });

    // Quantize colors gently for authentic 16-bit pixel-art look
    for (let i = 0; i < pData.length; i += 4) {
      if (pData[i + 3] < 80) {
        pData[i + 3] = 0;
        continue;
      }
      if (uniformBg && colorDist([pData[i], pData[i + 1], pData[i + 2]], c0) < 38) {
        pData[i + 3] = 0;
        continue;
      }
      pData[i] = Math.round(pData[i] / 24) * 24;
      pData[i + 1] = Math.round(pData[i + 1] / 24) * 24;
      pData[i + 2] = Math.round(pData[i + 2] / 24) * 24;
    }
    pCtx.putImageData(pImg, 0, 0);
    const pixelSpriteDataUrl = pixCanvas.toDataURL('image/png');

    // Guess a fun species hint from the top color warmth if user is on default
    let guessedSpecies = current.species;
    const r = parseInt(topColor.slice(1, 3), 16);
    const g = parseInt(topColor.slice(3, 5), 16);
    const b = parseInt(topColor.slice(5, 7), 16);
    if (r > 195 && g > 85 && g < 165 && b < 95) {
      guessedSpecies = 'fox';
    } else if (r > 220 && g > 215 && b > 215) {
      guessedSpecies = 'bunny';
    }

    const suggestedConfig: CharacterConfig = {
      ...current,
      species: guessedSpecies,
      hairColor: topColor,
      outfitColor: midColor,
      pantsColor: lowColor,
      customSpriteDataUrl: pixelSpriteDataUrl,
    };

    return { suggestedConfig, pixelSpriteDataUrl };
  } finally {
    if (sampleCanvas) {
      sampleCanvas.width = 0;
      sampleCanvas.height = 0;
    }
    if (pixCanvas) {
      pixCanvas.width = 0;
      pixCanvas.height = 0;
    }
    URL.revokeObjectURL(imgUrl);
  }
}
