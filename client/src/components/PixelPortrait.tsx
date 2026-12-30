import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  GAME_SETTINGS_CHANGED_EVENT,
  loadGameSettings,
  type GameSettings,
  type TypewriterSpeedMode,
} from '../lib/gameSettings';
import { soundEngine } from '../lib/sound';
import { isPixelcoreReducedMotion } from '../lib/pixelcoreLighting2D';
import { resolvePublicAssetUrl } from '../lib/publicAssetUrl';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

export type PortraitFriendId =
  | 'dongdong'
  | 'cuicuisha'
  | 'mingsu'
  | 'xiaoyu'
  | 'lingxun'
  | 'ramian'
  | 'rf_cui';

export type PortraitExpression = 'neutral' | 'happy' | 'surprised' | 'serious';

const PORTRAIT_FRIEND_SET: ReadonlySet<string> = new Set<PortraitFriendId>([
  'dongdong',
  'cuicuisha',
  'mingsu',
  'xiaoyu',
  'lingxun',
  'ramian',
  'rf_cui',
]);

const CAST_PORTRAIT_IDS = [
  'adong',
  'wangcai',
  'ayan',
  'aju',
  'boen',
  'linling',
  'fubo',
  'luchen',
  'yuangungun',
  'bingyan',
  'feiying',
  'qingke',
  'baifan',
  'ayou',
  'bingchuan',
  'mochao',
  'chiwei',
  'manpai',
  'lingdang',
  'yexiao',
  'ali',
  'jiuyao',
  'huijue',
  'xueyin',
  'weilan',
  'baizong',
  'xingyu',
  'tiemao',
  'chaoyin',
  'mozhua',
  'baiyu_crane',
  'mofei',
  'hupo',
  'baiyu_owl',
  'baitu',
  'laoshu',
  // Wave 14: 24 remaining Town Villagers, Interior Residents & Regional Shopkeepers (88 total HD portraits)
  'laomu',
  'tuanzi',
  'maidou',
  'maisui',
  'xueqiu',
  'daxiong',
  'hongye',
  'dingdang',
  'lingdu',
  'wangcai_guard',
  'naitang',
  'fengbo',
  'zhouming',
  'mili',
  'linxi',
  'chenrui',
  'zhuzhu',
  'tiedun',
  'alang',
  'caiyu',
  'paopao',
  'tuanziwan',
  'youzhijun',
  'shuangtang',
  // Wave 15: 12 bespoke HD portraits for the 4 Expansion Mystery Instances (100 total HD portraits!)
  'xiaoxia_cinema',
  'mozhu_cinema',
  'ali_cinema',
  'mozhua_cinema',
  'chenge_museum',
  'linlu_museum',
  'baiqi_museum',
  'laoju_museum',
  'yunduo_obs',
  'allen_obs',
  'baiyu_obs',
  'linyue_honey',
] as const;

export type CastPortraitId = (typeof CAST_PORTRAIT_IDS)[number];

const CAST_PORTRAIT_ID_SET: ReadonlySet<string> = new Set<string>(CAST_PORTRAIT_IDS);

/** Resolve any NPC id, prefixed building id (`npc_ramian`), or Chinese display name to its HD portrait key. */
export function resolvePortraitId(
  npcId?: string | null,
  speakerName?: string | null
): PortraitFriendId | null {
  const raw = (npcId ?? '').toLowerCase().replace(/^npc_/, '');
  if (PORTRAIT_FRIEND_SET.has(raw)) {
    return raw as PortraitFriendId;
  }
  if (raw && CAST_PORTRAIT_ID_SET.has(raw)) {
    return null;
  }
  const combined = `${raw} ${speakerName ?? ''}`.toLowerCase();
  if (combined.includes('dongdong') || combined.includes('东东')) return 'dongdong';
  if (combined.includes('cuicuisha') || combined.includes('脆脆鲨')) return 'cuicuisha';
  if (combined.includes('mingsu') || combined.includes('溟溯')) return 'mingsu';
  if (combined.includes('xiaoyu') || combined.includes('萧羽')) return 'xiaoyu';
  if (combined.includes('lingxun') || combined.includes('凌巽')) return 'lingxun';
  // Prevent 赤狐拉面主厨「阿焰」 (`npc_ayan`) from matching 蓝熊猫「拉面」 via the word "拉面" in his title.
  if (combined.includes('ayan') || combined.includes('阿焰')) return null;
  if (combined.includes('ramian') || combined.includes('拉面')) return 'ramian';
  if (combined.includes('rf_cui') || combined.includes('崔铭哲')) return 'rf_cui';
  return null;
}

/** Infer expressive portrait mood directly from Chinese dialogue phrasing. */
export function inferDialogueExpression(text: string): PortraitExpression {
  if (!text) return 'neutral';
  if (/满级|解锁|升级|？！|\?!|哇[！!]|居然|竟然|惊喜|吓|太厉害|太强/.test(text)) {
    return 'surprised';
  }
  if (/哈哈|开心|谢谢|吃拉面|碗拉面|蛋糕|暖茶|贴贴|抱抱|喜欢|可爱|美味|干杯|太棒|治愈|欢迎|★|✦/.test(text)) {
    return 'happy';
  }
  if (/异象|小心|守护|秘密|规则|风暴|战斗|警惕|认真|调查|危机|真相|深渊|怪谈/.test(text)) {
    return 'serious';
  }
  return 'neutral';
}

/** Resolve recurring Town, Mystery Instance & Regional Town cast NPCs to their bespoke 160x160 HD pixel bust. */
export function resolveCastPortraitId(
  npcId?: string | null,
  speakerName?: string | null
): CastPortraitId | null {
  const combined = `${npcId ?? ''} ${speakerName ?? ''}`.toLowerCase();
  // Wave 15: Exact bespoke Expansion Mystery Instance portrait IDs (matched BEFORE legacy/town keywords!)
  if (combined.includes('xiaoxia_cinema')) return 'xiaoxia_cinema';
  if (combined.includes('mozhu_cinema') || combined.includes('bingyan_mozhu') || combined.includes('墨竹')) return 'mozhu_cinema';
  if (combined.includes('ali_cinema')) return 'ali_cinema';
  if (combined.includes('mozhua_cinema') || combined.includes('默片先生')) return 'mozhua_cinema';
  if (combined.includes('chenge_museum')) return 'chenge_museum';
  if (combined.includes('linlu_museum')) return 'linlu_museum';
  if (combined.includes('baiqi_museum')) return 'baiqi_museum';
  if (combined.includes('laoju_museum')) return 'laoju_museum';
  if (combined.includes('yunduo_obs')) return 'yunduo_obs';
  if (combined.includes('allen_obs')) return 'allen_obs';
  if (combined.includes('baiyu_obs')) return 'baiyu_obs';
  if (combined.includes('linyue_honey')) return 'linyue_honey';
  if (combined.includes('adong') || combined.includes('阿东')) return 'adong';
  // Wave 14: Specific Town Villagers, Interior Residents & Regional Shopkeepers (matched before broad keywords)
  if (combined.includes('corgi_farmer') || combined.includes('maidou') || combined.includes('麦兜')) return 'maidou';
  if (
    combined.includes('wangcai_guard') ||
    combined.includes('corgi_instructor') ||
    combined.includes('站台警卫') ||
    combined.includes('柴犬站台') ||
    (combined.includes('旺财') && !combined.includes('教官'))
  ) {
    return 'wangcai_guard';
  }
  if (combined.includes('collie_herder') || combined.includes('maisui') || combined.includes('麦穗') || combined.includes('牧羊犬')) return 'maisui';
  if (combined.includes('beaver_angler') || combined.includes('laomu') || combined.includes('老木') || combined.includes('河狸')) return 'laomu';
  if (combined.includes('shiba_chef') || combined.includes('tuanziwan') || combined.includes('团子丸') || combined.includes('lin_yue') || combined.includes('linyue') || combined.includes('林越')) return 'tuanziwan';
  if (combined.includes('otter_painter') || combined.includes('tuanzi') || combined.includes('团子')) return 'tuanzi';
  if (combined.includes('mili') || combined.includes('米粒') || combined.includes('图书管理员')) return 'mili';
  if (
    combined.includes('bunny_newsie') ||
    combined.includes('rabbit_voice') ||
    combined.includes('bunny_cloud') ||
    combined.includes('云朵') ||
    combined.includes('xueqiu') ||
    combined.includes('雪球') ||
    (combined.includes('垂耳兔') && !combined.includes('mili') && !combined.includes('米粒'))
  ) {
    return 'xueqiu';
  }
  if (combined.includes('bear_scrub_master') || combined.includes('daxiong') || combined.includes('大熊师傅') || combined.includes('搓澡师')) return 'daxiong';
  if (combined.includes('redfox_okami') || combined.includes('hongye') || combined.includes('红叶') || combined.includes('温泉女将')) return 'hongye';
  if (combined.includes('raccoon_gacha') || combined.includes('dingdang') || combined.includes('叮当') || combined.includes('扭蛋店长')) return 'dingdang';
  if (combined.includes('snowleopard_gamer') || combined.includes('lingdu') || combined.includes('零度') || combined.includes('电玩少年')) return 'lingdu';
  if (combined.includes('naitang') || combined.includes('奶糖') || combined.includes('花牛')) return 'naitang';
  if (combined.includes('fengbo') || combined.includes('风伯') || combined.includes('老獾技师')) return 'fengbo';
  if (combined.includes('zhouming') || combined.includes('周明') || combined.includes('学委猫头鹰')) return 'zhouming';
  if (combined.includes('linxi') || combined.includes('林汐') || combined.includes('礼仪白猫')) return 'linxi';
  if (combined.includes('chenrui') || combined.includes('陈锐') || combined.includes('安保柴犬')) return 'chenrui';
  if (combined.includes('zhuzhu') || combined.includes('珠珠') || combined.includes('橘猫学徒')) return 'zhuzhu';
  if (combined.includes('tiedun') || combined.includes('铁盾') || combined.includes('德牧')) return 'tiedun';
  if (combined.includes('alang') || combined.includes('阿浪') || combined.includes('海獭大厨') || combined.includes('海獭店长')) return 'alang';
  if (combined.includes('parrot_bartender') || combined.includes('caiyu') || combined.includes('彩羽') || combined.includes('鹦鹉')) return 'caiyu';
  if (combined.includes('dolphin_guide') || combined.includes('paopao') || combined.includes('泡泡')) return 'paopao';
  if (combined.includes('raccoon_artisan') || combined.includes('youzhijun') || combined.includes('油纸君')) return 'youzhijun';
  if (combined.includes('frost_fox') || combined.includes('shuangtang') || combined.includes('霜糖')) return 'shuangtang';
  if (combined.includes('wangcai') || combined.includes('旺财') || combined.includes('柯基') || combined.includes('阿黄')) {
    return 'wangcai';
  }
  if (combined.includes('ayan') || combined.includes('阿焰')) return 'ayan';
  if (combined.includes('aju') || combined.includes('阿橘') || combined.includes('老橘')) return 'aju';
  if (combined.includes('boen') || combined.includes('owl_passenger') || combined.includes('伯恩')) return 'boen';
  if (combined.includes('linling') || combined.includes('fox_girl') || combined.includes('林铃')) return 'linling';
  if (combined.includes('fubo') || combined.includes('chef_shiba') || combined.includes('福伯')) return 'fubo';
  if (combined.includes('luchen') || combined.includes('wolf_inspector') || combined.includes('cargo_wolf') || combined.includes('陆沉')) return 'luchen';
  if (combined.includes('penguin_coach') || combined.includes('yuangungun') || combined.includes('圆滚滚') || combined.includes('白企')) return 'yuangungun';
  if (combined.includes('polar_ranger') || combined.includes('bingyan') || combined.includes('冰岩')) return 'bingyan';
  if (combined.includes('fox_miko') || combined.includes('feiying') || combined.includes('feiyin') || combined.includes('绯樱')) return 'feiying';
  if (combined.includes('turtle_shipwright') || combined.includes('qingke') || combined.includes('青壳')) return 'qingke';
  // Wave 6: 12 flagship Mystery Instance leads (Lighthouse, Ghost Ship, Midnight Zoo, Maple Parade, Snowstorm Manor)
  if (combined.includes('seagull_captain') || combined.includes('baifan') || combined.includes('白帆')) return 'baifan';
  // K404 Express cast (matched before broad keywords like 阿邮)
  if (combined.includes('courier_owl')) return 'xingyu';
  if (combined.includes('sleeper_cat') || combined.includes('苏菲')) return 'linxi';
  if (combined.includes('fake_conductor') || combined.includes('孔雀先生')) return 'caiyu';
  if (combined.includes('real_conductor') || combined.includes('周爷爷')) return 'laoshu';
  if (combined.includes('knock_shadow') || combined.includes('帘外黑影')) return 'mozhua';
  if (combined.includes('otter_postman') || combined.includes('ayou') || combined.includes('阿邮')) return 'ayou';
  if (combined.includes('beluga_officer') || combined.includes('bingchuan') || combined.includes('冰川')) return 'bingchuan';
  if (combined.includes('orca_captain') || combined.includes('mochao') || combined.includes('墨潮')) return 'mochao';
  if (combined.includes('redfox_mate') || combined.includes('chiwei') || combined.includes('赤尾')) return 'chiwei';
  if (combined.includes('sloth_clerk') || combined.includes('manpai') || combined.includes('慢拍')) return 'manpai';
  if (combined.includes('sika_deer') || combined.includes('lingdang') || combined.includes('铃铛') || combined.includes('林鹿')) return 'lingdang';
  if (combined.includes('owl_director') || combined.includes('yexiao') || combined.includes('夜鸮')) return 'yexiao';
  if (combined.includes('tanuki_teller') || combined.includes('ali') || combined.includes('阿狸')) return 'ali';
  if (combined.includes('ninetails_elder') || combined.includes('jiuyao') || combined.includes('baili') || combined.includes('九曜')) return 'jiuyao';
  if (
    combined.includes('wolf_butler') ||
    combined.includes('huijue') ||
    combined.includes('graylord') ||
    combined.includes('灰爵') ||
    combined.includes('凛风')
  ) {
    return 'huijue';
  }
  if (
    combined.includes('silverfox_pianist') ||
    combined.includes('xueyin') ||
    combined.includes('雪音') ||
    combined.includes('玲珑')
  ) {
    return 'xueyin';
  }
  // Wave 7: Final 12 Mystery Secondary Cast -> 64 total bespoke HD portraits (100% cast coverage)
  if (combined.includes('dolphin_keeper') || combined.includes('weilan') || combined.includes('蔚蓝')) return 'weilan';
  if (combined.includes('white_lion') || combined.includes('baizong') || combined.includes('白鬃')) return 'baizong';
  if (combined.includes('snowy_owl') || combined.includes('snowowl_nav') || combined.includes('allen_owl') || combined.includes('艾伦') || combined.includes('xingyu') || combined.includes('星羽')) return 'xingyu';
  if (combined.includes('bear_bosun') || combined.includes('tiemao') || combined.includes('铁锚')) return 'tiemao';
  if (combined.includes('seal_spirit') || combined.includes('chaoyin') || combined.includes('潮音')) return 'chaoyin';
  if (combined.includes('blackcat_craft') || combined.includes('black_cat_artisan') || combined.includes('mozhua') || combined.includes('moying') || combined.includes('墨爪')) return 'mozhua';
  if (combined.includes('qingyu') || combined.includes('crane_flutist') || combined.includes('baiyu_crane')) return 'baiyu_crane';
  if (
    combined.includes('owl_teacher') ||
    combined.includes('owl_doctor') ||
    combined.includes('baiyu_owl') ||
    combined.includes('chief_baiyu') ||
    combined.includes('白羽长老') ||
    combined.includes('白羽先生') ||
    combined.includes('白羽医生') ||
    combined.includes('猫头鹰老师') ||
    (npcId ?? '').toLowerCase() === 'baiyu'
  ) {
    return 'baiyu_owl';
  }
  if (combined.includes('白羽')) return 'baiyu_crane';
  if (combined.includes('black_panther') || combined.includes('cat_heiress') || combined.includes('mofei') || combined.includes('墨菲')) return 'mofei';
  if (combined.includes('golden_lion') || combined.includes('bear_dealer') || combined.includes('hupo') || combined.includes('琥珀')) return 'hupo';
  if (combined.includes('angora_bunny') || combined.includes('baitu') || combined.includes('fake_steward') || combined.includes('白兔')) return 'baitu';
  if (
    combined.includes('shiba_lord') ||
    combined.includes('laoshu') ||
    combined.includes('lord_cedar') ||
    combined.includes('雪松老爷') ||
    combined.includes('grandpa_lin') ||
    combined.includes('林爷爷') ||
    combined.includes('老柴') ||
    combined.includes('庄主')
  ) {
    return 'laoshu';
  }
  // Story Theater recurring cast across 《重启高三》《真假千金》《末世重生》
  if (combined.includes('su_qing') || combined.includes('苏晴')) return 'shuangtang';
  if (combined.includes('tang_xin') || combined.includes('唐心')) return 'linxi';
  if (
    combined.includes('su_mom') ||
    combined.includes('su_ma') ||
    combined.includes('苏母') ||
    combined.includes('林母')
  ) {
    return 'xueyin';
  }
  if (combined.includes('xiao_xia') || combined.includes('xiaoxia') || combined.includes('小夏')) return 'chenrui';
  if (
    combined.includes('ayu_courier') ||
    combined.includes('ayu_owl') ||
    combined.includes('阿羽快递员') ||
    combined.includes('阿羽')
  ) {
    return 'xingyu';
  }
  if (combined.includes('shen_zhaoning') || combined.includes('沈昭宁')) return 'mofei';
  if (combined.includes('shen_man') || combined.includes('沈蔓')) return 'baitu';
  if (combined.includes('shen_jianguo') || combined.includes('沈建国')) return 'baizong';
  if (combined.includes('zhou_dong') || combined.includes('周董') || combined.includes('boss_zhou') || combined.includes('老周')) {
    return 'hupo';
  }
  if (combined.includes('lu_tingzhou') || combined.includes('陆霆舟')) return 'luchen';
  if (combined.includes('chen_jing') || combined.includes('陈静')) return 'boen';
  if (combined.includes('gu_jingchuan') || combined.includes('顾景川')) return 'caiyu';
  if (combined.includes('wang_daqiang') || combined.includes('王大强')) return 'chenrui';
  if (combined.includes('azhou_bunny') || combined.includes('阿舟')) return 'xueqiu';
  if (combined.includes('chen_ge') || combined.includes('chenge') || combined.includes('陈哥')) return 'huijue';
  return null;
}

export function getCastPortraitSrc(castId: CastPortraitId): string {
  return resolvePublicAssetUrl(`portraits/hd/cast_${castId}.webp`);
}

/** Map any player CharacterSpecies (including the 7 core friends and generic fursona species) to its closest bespoke HD portrait key. */
export function resolvePlayerPortraitSpeakerId(species?: string | null): string {
  const s = (species ?? '').toLowerCase();
  if (PORTRAIT_FRIEND_SET.has(s)) return s;
  switch (s) {
    case 'fox':
      return 'dongdong';
    case 'bunny':
      return 'baitu';
    case 'cat':
      return 'aju';
    case 'panther':
      return 'mofei';
    case 'tiger':
      return 'hupo';
    case 'snowleopard':
      return 'lingdu';
    case 'dragon':
      return 'lingxun';
    case 'wolf':
    case 'dragonwolf':
      return 'huijue';
    case 'owl':
      return 'boen';
    case 'otter':
      return 'ayou';
    case 'deer':
      return 'lingdang';
    case 'bear':
    case 'panda':
      return 'bingyan';
    case 'raccoon':
      return 'ali';
    case 'shiba':
      return 'tuanziwan';
    case 'corgi':
    default:
      return 'wangcai';
  }
}

export function getPortraitSrc(friendId: PortraitFriendId, expression: PortraitExpression): string {
  return resolvePublicAssetUrl(`portraits/hd/${friendId}_${expression}.webp`);
}

const PRELOADED_PORTRAITS = new Set<string>();
const DECODED_PORTRAITS = new Set<string>();
const ALL_EXPRESSIONS: readonly PortraitExpression[] = ['neutral', 'happy', 'surprised', 'serious'];

/** Silently warms all 4 16-bit expressions for a friend so expression swaps never flash blank. */
export function preloadFriendPortraits(friendId?: PortraitFriendId | null): void {
  if (!friendId || typeof window === 'undefined') return;
  for (const expr of ALL_EXPRESSIONS) {
    const src = getPortraitSrc(friendId, expr);
    if (PRELOADED_PORTRAITS.has(src)) continue;
    PRELOADED_PORTRAITS.add(src);
    const img = new Image();
    img.decoding = 'sync';
    img.onload = () => {
      img.onload = img.onerror = null;
      if (img.naturalWidth > 0) {
        DECODED_PORTRAITS.add(src);
      } else {
        PRELOADED_PORTRAITS.delete(src);
      }
    };
    img.onerror = () => {
      img.onload = img.onerror = null;
      PRELOADED_PORTRAITS.delete(src);
    };
    img.src = src;
    if (img.complete && img.naturalWidth > 0) {
      img.onload = img.onerror = null;
      DECODED_PORTRAITS.add(src);
    }
    void img.decode?.().then(() => {
      img.onload = img.onerror = null;
      DECODED_PORTRAITS.add(src);
    }).catch(() => {
      img.onload = img.onerror = null;
      if (!DECODED_PORTRAITS.has(src)) {
        PRELOADED_PORTRAITS.delete(src);
      }
    });
  }
}

/** Strips leading OS pictographic emojis from legacy NPC labels so 16-bit icons stay clean. */
export function stripLeadingEmoji(raw: string): string {
  return raw
    .replace(/^[\s\u{1F300}-\u{1FAFF}\u2600-\u27BF\uFE0F\u200D]+/u, '')
    .trim();
}

export interface PixelPortraitProps {
  npcId?: string | null;
  speakerName?: string | null;
  expression?: PortraitExpression;
  dialogueText?: string;
  fallbackEmoji?: string;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'wood' | 'sky' | 'amber';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-14 w-14',
  md: 'h-[72px] w-[72px]',
  lg: 'h-[84px] w-[84px]',
};

const FRAME_TONES: Record<'wood' | 'sky' | 'amber', string> = {
  wood: 'border-[#4a260f] bg-[#2a1509] shadow-[3px_3px_0_0_rgba(24,12,5,0.55)]',
  sky: 'border-sky-300 bg-[#0b1730] shadow-[3px_3px_0_0_rgba(6,10,24,0.75)]',
  amber: 'border-amber-300 bg-[#231409] shadow-[3px_3px_0_0_rgba(24,12,5,0.75)]',
};

interface ProceduralPortraitPalette {
  bgTop: string;
  bgBottom: string;
  furMain: string;
  furShade: string;
  furLight: string;
  earInner: string;
  eye: string;
  outfit: string;
  outfitAccent: string;
  style: 'fox' | 'shark' | 'wolf' | 'dragon_blue' | 'dragon_wind' | 'shiba' | 'owl' | 'bear' | 'bunny';
}

const FRIEND_PROCEDURAL_PALETTES: Record<PortraitFriendId, ProceduralPortraitPalette> = {
  dongdong: {
    bgTop: '#2b1d3d',
    bgBottom: '#432854',
    furMain: '#f59e0b',
    furShade: '#c2410c',
    furLight: '#fef3c7',
    earInner: '#fde68a',
    eye: '#1e1b4b',
    outfit: '#b91c1c',
    outfitAccent: '#fbbf24',
    style: 'fox',
  },
  cuicuisha: {
    bgTop: '#0c2742',
    bgBottom: '#164e63',
    furMain: '#38bdf8',
    furShade: '#0369a1',
    furLight: '#f0f9ff',
    earInner: '#7dd3fc',
    eye: '#0f172a',
    outfit: '#0284c7',
    outfitAccent: '#e0f2fe',
    style: 'fox',
  },
  mingsu: {
    bgTop: '#0f172a',
    bgBottom: '#1e1b4b',
    furMain: '#475569',
    furShade: '#1e293b',
    furLight: '#e2e8f0',
    earInner: '#94a3b8',
    eye: '#38bdf8',
    outfit: '#312e81',
    outfitAccent: '#7dd3fc',
    style: 'wolf',
  },
  xiaoyu: {
    bgTop: '#0c1b33',
    bgBottom: '#1e3a5f',
    furMain: '#f1f5f9',
    furShade: '#94a3b8',
    furLight: '#ffffff',
    earInner: '#7dd3fc',
    eye: '#0ea5e9',
    outfit: '#1d4ed8',
    outfitAccent: '#93c5fd',
    style: 'dragon_blue',
  },
  lingxun: {
    bgTop: '#062c2b',
    bgBottom: '#134e4a',
    furMain: '#a7f3d0',
    furShade: '#059669',
    furLight: '#ecfdf5',
    earInner: '#6ee7b7',
    eye: '#064e3b',
    outfit: '#047857',
    outfitAccent: '#fde68a',
    style: 'dragon_wind',
  },
  ramian: {
    bgTop: '#3b1d0c',
    bgBottom: '#5c2d12',
    furMain: '#38bdf8',
    furShade: '#1d4ed8',
    furLight: '#f0f9ff',
    earInner: '#bae6fd',
    eye: '#1c1917',
    outfit: '#991b1b',
    outfitAccent: '#fef08a',
    style: 'bear',
  },
  rf_cui: {
    bgTop: '#11183b',
    bgBottom: '#1e2f6e',
    furMain: '#60a5fa',
    furShade: '#1d4ed8',
    furLight: '#f8fafc',
    earInner: '#bfdbfe',
    eye: '#facc15',
    outfit: '#1e3a8a',
    outfitAccent: '#fde047',
    style: 'wolf',
  },
};

function resolveFallbackPalette(
  friendId?: PortraitFriendId | null,
  castId?: CastPortraitId | null,
  speakerName?: string | null
): ProceduralPortraitPalette {
  if (friendId) {
    return FRIEND_PROCEDURAL_PALETTES[friendId];
  }
  const key = `${castId ?? ''} ${speakerName ?? ''}`.toLowerCase();
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  const presets: Omit<ProceduralPortraitPalette, 'style'>[] = [
    { bgTop: '#241935', bgBottom: '#3c2954', furMain: '#e2a45b', furShade: '#9c5a22', furLight: '#fff3d6', earInner: '#f7c994', eye: '#1c1917', outfit: '#7c2d12', outfitAccent: '#fbbf24' },
    { bgTop: '#13263d', bgBottom: '#1e3a5f', furMain: '#cbd5e1', furShade: '#64748b', furLight: '#f8fafc', earInner: '#e2e8f0', eye: '#0f172a', outfit: '#1d4ed8', outfitAccent: '#93c5fd' },
    { bgTop: '#1a2e25', bgBottom: '#264636', furMain: '#d97706', furShade: '#92400e', furLight: '#fef3c7', earInner: '#fcd34d', eye: '#1c1917', outfit: '#065f46', outfitAccent: '#fde68a' },
    { bgTop: '#2e1a29', bgBottom: '#4a2540', furMain: '#a8a29e', furShade: '#57534e', furLight: '#f5f5f4', earInner: '#fca5a5', eye: '#1c1917', outfit: '#6d28d9', outfitAccent: '#f9a8d4' },
  ];
  const base = presets[hash % presets.length];
  let style: ProceduralPortraitPalette['style'] = 'fox';
  if (/owl|boen|yexiao|xingyu|baiyu|zhouming|猫头鹰|鸮|鹤/.test(key)) style = 'owl';
  else if (/baitu|xueqiu|mili|bunny|兔/.test(key)) style = 'bunny';
  else if (/bear|bingyan|daxiong|tiemao|熊/.test(key)) style = 'bear';
  else if (/wolf|huijue|luchen|tiedun|狼|德牧/.test(key)) style = 'wolf';
  else if (/shiba|wangcai|maidou|fubo|laoshu|tuanziwan|chenrui|柴|柯基/.test(key)) style = 'shiba';
  return { ...base, style };
}

/**
 * Crisp 24x24 procedural pixel-art bust canvas used exclusively as an instant fallback
 * if an HD `.webp` portrait fails to load, preventing broken image icons or flicker.
 */
const ProceduralPixelPortraitCanvas: React.FC<{
  friendId?: PortraitFriendId | null;
  castId?: CastPortraitId | null;
  speakerName?: string | null;
  expression?: PortraitExpression;
  label: string;
}> = ({ friendId, castId, speakerName, expression = 'neutral', label }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.imageSmoothingEnabled = false;
    const p = resolveFallbackPalette(friendId, castId, speakerName);
    const px = (x: number, y: number, w: number, h: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    };

    // Background sky/backdrop
    px(0, 0, 24, 13, p.bgTop);
    px(0, 13, 24, 11, p.bgBottom);
    px(2, 2, 1, 1, 'rgba(255,255,255,0.28)');
    px(20, 4, 1, 1, 'rgba(255,255,255,0.22)');

    // Shoulders & collar
    px(4, 18, 16, 6, p.outfit);
    px(6, 17, 12, 2, p.outfit);
    px(9, 18, 6, 2, p.outfitAccent);
    px(11, 20, 2, 3, p.outfitAccent);

    // Silhouette ears / fins / dragon horns
    if (p.style === 'dragon_blue') {
      // Xiaoyu signature blue gradient dragon horns (#1e3a8a -> #2563eb -> #38bdf8 -> #bae6fd)
      px(5, 6, 3, 2, '#1e3a8a');
      px(16, 6, 3, 2, '#1e3a8a');
      px(4, 4, 3, 2, '#2563eb');
      px(17, 4, 3, 2, '#2563eb');
      px(3, 2, 2, 2, '#38bdf8');
      px(19, 2, 2, 2, '#38bdf8');
      px(3, 1, 1, 1, '#bae6fd');
      px(20, 1, 1, 1, '#bae6fd');
      // Fluffy dragon-wolf side ears
      px(5, 8, 2, 3, p.furShade);
      px(17, 8, 2, 3, p.furShade);
    } else if (p.style === 'dragon_wind') {
      // Lingxun jade wind-dragon horns
      px(5, 6, 2, 2, '#065f46');
      px(17, 6, 2, 2, '#065f46');
      px(4, 4, 2, 2, '#10b981');
      px(18, 4, 2, 2, '#10b981');
      px(4, 2, 1, 2, '#6ee7b7');
      px(19, 2, 1, 2, '#6ee7b7');
    } else if (p.style === 'shark') {
      // Dorsal shark fin hood
      px(10, 2, 4, 4, p.furShade);
      px(11, 1, 2, 2, p.furMain);
      px(12, 3, 2, 2, p.earInner);
    } else if (p.style === 'bunny') {
      px(7, 1, 3, 6, p.furMain);
      px(14, 1, 3, 6, p.furMain);
      px(8, 2, 1, 4, p.earInner);
      px(15, 2, 1, 4, p.earInner);
    } else if (p.style === 'bear') {
      px(5, 4, 4, 4, p.furShade);
      px(15, 4, 4, 4, p.furShade);
      px(6, 5, 2, 2, p.earInner);
      px(16, 5, 2, 2, p.earInner);
    } else if (p.style === 'owl') {
      px(5, 4, 3, 3, p.furShade);
      px(16, 4, 3, 3, p.furShade);
      px(6, 5, 2, 2, p.furLight);
      px(16, 5, 2, 2, p.furLight);
    } else {
      // Fox / Wolf / Shiba pointed ears
      px(5, 3, 3, 5, p.furShade);
      px(16, 3, 3, 5, p.furShade);
      px(6, 4, 2, 4, p.furMain);
      px(16, 4, 2, 4, p.furMain);
      px(6, 5, 1, 2, p.earInner);
      px(17, 5, 1, 2, p.earInner);
    }

    // Head shape & shading
    px(6, 6, 12, 11, p.furMain);
    px(5, 8, 14, 8, p.furMain);
    px(6, 6, 12, 2, p.furShade);
    px(7, 6, 10, 1, p.furMain);
    // Cheeks & muzzle highlight
    px(6, 12, 12, 5, p.furLight);
    px(8, 11, 8, 6, p.furLight);

    // Eyes by expression
    if (expression === 'happy') {
      px(8, 11, 2, 1, p.eye);
      px(14, 11, 2, 1, p.eye);
      px(7, 12, 1, 1, p.eye);
      px(16, 12, 1, 1, p.eye);
      // Warm blush
      px(6, 13, 2, 1, '#fb7185');
      px(16, 13, 2, 1, '#fb7185');
    } else if (expression === 'surprised') {
      px(8, 10, 2, 3, p.eye);
      px(14, 10, 2, 3, p.eye);
      px(8, 10, 1, 1, '#ffffff');
      px(14, 10, 1, 1, '#ffffff');
    } else {
      px(8, 10, 2, 2, p.eye);
      px(14, 10, 2, 2, p.eye);
      px(8, 10, 1, 1, '#ffffff');
      px(14, 10, 1, 1, '#ffffff');
      if (expression === 'serious') {
        px(7, 9, 3, 1, p.furShade);
        px(14, 9, 3, 1, p.furShade);
      }
    }

    // Nose & mouth
    px(11, 13, 2, 1, '#1c1917');
    if (expression === 'surprised') {
      px(11, 15, 2, 2, '#be123c');
    } else if (expression === 'happy') {
      px(10, 15, 4, 1, '#9f1239');
    } else if (expression === 'serious') {
      px(10, 15, 4, 1, '#44403c');
    } else {
      px(11, 15, 2, 1, '#57534e');
    }
  }, [friendId, castId, speakerName, expression]);

  return (
    <canvas
      ref={canvasRef}
      width={24}
      height={24}
      role="img"
      aria-label={label}
      className="block h-full w-full"
      style={{ imageRendering: 'pixelated' }}
    />
  );
};

/**
 * Resilient HD portrait loader that resets error state synchronously whenever `src` changes,
 * optionally steps down to a friend's neutral `.webp` on missing expression assets, and
 * falls back cleanly to `ProceduralPixelPortraitCanvas` so a broken image icon never renders.
 */
const HdPortraitImage: React.FC<{
  src: string;
  neutralFallbackSrc?: string | null;
  alt: string;
  friendId?: PortraitFriendId | null;
  castId?: CastPortraitId | null;
  speakerName?: string | null;
  expression?: PortraitExpression;
}> = ({
  src,
  neutralFallbackSrc = null,
  alt,
  friendId,
  castId,
  speakerName,
  expression = 'neutral',
}) => {
  const [errorState, setErrorState] = useState<{
    forSrc: string;
    stage: 'neutral' | 'canvas';
  } | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(() =>
    DECODED_PORTRAITS.has(src) ? src : null
  );
  const imgRef = useRef<HTMLImageElement | null>(null);

  const stage: 'primary' | 'neutral' | 'canvas' =
    errorState && errorState.forSrc === src ? errorState.stage : 'primary';

  const activeSrc =
    stage === 'neutral' && neutralFallbackSrc ? neutralFallbackSrc : src;

  useLayoutEffect(() => {
    if (stage === 'canvas') return;
    const img = imgRef.current;
    if (!img) return;
    if (img.complete && img.naturalWidth > 0 && img.getAttribute('src') === activeSrc) {
      DECODED_PORTRAITS.add(activeSrc);
      setLoadedSrc(activeSrc);
    }
  }, [activeSrc, stage]);

  useEffect(() => {
    if (stage === 'canvas') return;
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth === 0) {
      if (stage === 'primary' && neutralFallbackSrc && neutralFallbackSrc !== src) {
        setErrorState({ forSrc: src, stage: 'neutral' });
      } else {
        setErrorState({ forSrc: src, stage: 'canvas' });
      }
    }
  }, [src, stage, neutralFallbackSrc]);

  if (stage === 'canvas') {
    return (
      <ProceduralPixelPortraitCanvas
        friendId={friendId}
        castId={castId}
        speakerName={speakerName}
        expression={expression}
        label={alt}
      />
    );
  }

  const isLoaded = loadedSrc === activeSrc || DECODED_PORTRAITS.has(activeSrc);

  return (
    <div className="relative h-full w-full">
      {!isLoaded && (
        <div className="absolute inset-0">
          <ProceduralPixelPortraitCanvas
            friendId={friendId}
            castId={castId}
            speakerName={speakerName}
            expression={expression}
            label={alt}
          />
        </div>
      )}
      <img
        ref={imgRef}
        src={activeSrc}
        alt={alt}
        loading="eager"
        decoding="sync"
        fetchPriority="high"
        width={160}
        height={160}
        className={`relative block h-full w-full object-cover object-top ${
          isLoaded ? 'opacity-100' : 'opacity-0'
        }`}
        style={{ imageRendering: 'pixelated' }}
        draggable={false}
        onLoad={(e) => {
          if (
            e.currentTarget.getAttribute('src') === activeSrc &&
            e.currentTarget.naturalWidth > 0
          ) {
            DECODED_PORTRAITS.add(activeSrc);
            setLoadedSrc(activeSrc);
          }
        }}
        onError={(e) => {
          if (e.currentTarget.getAttribute('src') !== activeSrc) return;
          if (stage === 'primary' && neutralFallbackSrc && neutralFallbackSrc !== src) {
            setErrorState({ forSrc: src, stage: 'neutral' });
          } else {
            setErrorState({ forSrc: src, stage: 'canvas' });
          }
        }}
      />
    </div>
  );
};

/**
 * 16-bit Stardew-Valley style framed dialogue bust portrait with live expression switching.
 * Falls back cleanly to a compact framed icon box for non-friend generic villagers.
 */
export const PixelPortrait: React.FC<PixelPortraitProps> = ({
  npcId,
  speakerName,
  expression,
  dialogueText = '',
  size = 'md',
  tone = 'wood',
  className = '',
}) => {
  const friendId = resolvePortraitId(npcId, speakerName);
  const castId = friendId ? null : resolveCastPortraitId(npcId, speakerName);
  const resolvedExpr = expression ?? inferDialogueExpression(dialogueText);
  const [pulseKey, setPulseKey] = useState(0);

  useEffect(() => {
    if (friendId) {
      preloadFriendPortraits(friendId);
    }
    if (friendId && (resolvedExpr === 'happy' || resolvedExpr === 'surprised')) {
      setPulseKey((k) => k + 1);
    }
  }, [friendId, resolvedExpr, dialogueText]);

  if (!friendId && castId) {
    return (
      <div
        className={`relative shrink-0 overflow-hidden border-[3px] p-[2px] ${SIZE_CLASSES[size]} ${FRAME_TONES[tone]} ${className}`}
      >
        <HdPortraitImage
          src={getCastPortraitSrc(castId)}
          alt={speakerName ?? castId}
          castId={castId}
          speakerName={speakerName}
          expression={resolvedExpr}
        />
        <span className="pointer-events-none absolute top-0.5 left-0.5 h-1 w-1 bg-[#facc15]" />
        <span className="pointer-events-none absolute top-0.5 right-0.5 h-1 w-1 bg-[#facc15]" />
        <span className="pointer-events-none absolute bottom-0.5 left-0.5 h-1 w-1 bg-[#facc15]" />
        <span className="pointer-events-none absolute right-0.5 bottom-0.5 h-1 w-1 bg-[#facc15]" />
      </div>
    );
  }

  if (!friendId) {
    return (
      <div
        aria-label={speakerName ?? '小镇居民'}
        className={`relative flex shrink-0 items-center justify-center border-[3px] border-[#593318] bg-[#fff5d6] shadow-[2px_2px_0_0_rgba(36,19,8,0.45)] ${SIZE_CLASSES[size]} ${className}`}
      >
        <PixelUiIcon name="paw" size={size === 'lg' ? 28 : size === 'md' ? 24 : 20} />
        <span className="pointer-events-none absolute top-0.5 left-0.5 h-1 w-1 bg-[#d97706]" />
        <span className="pointer-events-none absolute top-0.5 right-0.5 h-1 w-1 bg-[#d97706]" />
        <span className="pointer-events-none absolute bottom-0.5 left-0.5 h-1 w-1 bg-[#d97706]" />
        <span className="pointer-events-none absolute right-0.5 bottom-0.5 h-1 w-1 bg-[#d97706]" />
      </div>
    );
  }

  const shouldPop =
    (resolvedExpr === 'happy' || resolvedExpr === 'surprised') &&
    !isPixelcoreReducedMotion();

  return (
    <div
      key={pulseKey}
      className={`relative shrink-0 overflow-hidden border-[3px] p-[2px] ${SIZE_CLASSES[size]} ${FRAME_TONES[tone]} ${shouldPop ? 'px-portrait-pop' : ''} ${className}`}
    >
      <HdPortraitImage
        src={getPortraitSrc(friendId, resolvedExpr)}
        neutralFallbackSrc={resolvedExpr !== 'neutral' ? getPortraitSrc(friendId, 'neutral') : null}
        alt={speakerName ?? friendId}
        friendId={friendId}
        speakerName={speakerName}
        expression={resolvedExpr}
      />
      {/* Corner brass pixel rivets */}
      <span className="pointer-events-none absolute top-0.5 left-0.5 h-1 w-1 bg-[#facc15]" />
      <span className="pointer-events-none absolute top-0.5 right-0.5 h-1 w-1 bg-[#facc15]" />
      <span className="pointer-events-none absolute bottom-0.5 left-0.5 h-1 w-1 bg-[#facc15]" />
      <span className="pointer-events-none absolute right-0.5 bottom-0.5 h-1 w-1 bg-[#facc15]" />
    </div>
  );
};

export interface PixelTypewriterTextProps {
  text: string;
  speakerId?: string | null;
  speedMs?: number;
  className?: string;
  /** Increment to immediately reveal full line (e.g. player tapped box mid-typing) */
  revealSignal?: number;
  onTypingStateChange?: (isTyping: boolean) => void;
}

export function useTypewriterText(
  text: string,
  charIntervalMs = 22,
  speakerId?: string | null,
  revealSignal = 0,
  onTypingStateChange?: (isTyping: boolean) => void
): { visibleText: string; isTyping: boolean; shownCount: number; total: number } {
  const chars = useMemo(() => Array.from(text), [text]);
  const total = chars.length;
  const [speedMode, setSpeedMode] = useState<TypewriterSpeedMode>(
    () => loadGameSettings().typewriterSpeed
  );
  const [progress, setProgress] = useState<{ text: string; count: number }>(() => ({
    text,
    count: loadGameSettings().typewriterSpeed === 'instant' ? total : 0,
  }));
  const shownCount =
    progress.text === text ? progress.count : speedMode === 'instant' ? total : 0;
  const lastRevealRef = useRef(revealSignal);
  const onStateRef = useRef(onTypingStateChange);
  onStateRef.current = onTypingStateChange;

  useEffect(() => {
    const onSettingsChange = (ev: Event) => {
      const detail = (ev as CustomEvent<GameSettings> | undefined)?.detail;
      setSpeedMode(detail?.typewriterSpeed ?? loadGameSettings().typewriterSpeed);
    };
    window.addEventListener(GAME_SETTINGS_CHANGED_EVENT, onSettingsChange);
    return () => window.removeEventListener(GAME_SETTINGS_CHANGED_EVENT, onSettingsChange);
  }, []);

  useEffect(() => {
    const currentSpeed = loadGameSettings().typewriterSpeed;
    setSpeedMode(currentSpeed);
    if (currentSpeed === 'instant') {
      setProgress({ text, count: total });
      onStateRef.current?.(false);
    } else {
      setProgress({ text, count: 0 });
      onStateRef.current?.(total > 0);
    }
  }, [text, total]);

  useEffect(() => {
    if (speedMode === 'instant' && shownCount < total) {
      setProgress({ text, count: total });
      onStateRef.current?.(false);
    }
  }, [speedMode, shownCount, total, text]);

  useEffect(() => {
    const prev = lastRevealRef.current;
    lastRevealRef.current = revealSignal;
    if (revealSignal > prev) {
      setProgress({ text, count: total });
      onStateRef.current?.(false);
    }
  }, [revealSignal, total, text]);

  const effectiveIntervalMs =
    speedMode === 'fast'
      ? Math.max(8, Math.round(charIntervalMs * 0.45))
      : charIntervalMs;

  useEffect(() => {
    if (speedMode === 'instant' || shownCount >= total) {
      onStateRef.current?.(false);
      return;
    }
    const timer = window.setTimeout(() => {
      const next = shownCount + 1;
      setProgress({ text, count: next });
      if (next % 3 === 1 && !/\s|[，。！？、,.!?~～「」]/.test(chars[next - 1] ?? '')) {
        soundEngine.playDialogueBlip(speakerId);
      }
      if (next >= total) {
        onStateRef.current?.(false);
      }
    }, effectiveIntervalMs);
    return () => window.clearTimeout(timer);
  }, [shownCount, total, effectiveIntervalMs, speedMode, speakerId, chars, text]);

  const isTyping = shownCount < total;
  const visibleText = useMemo(() => chars.slice(0, shownCount).join(''), [chars, shownCount]);

  return { visibleText, isTyping, shownCount, total };
}

/**
 * Smooth 16-bit RPG typewriter dialogue text with soft character-voiced blips.
 */
export const PixelTypewriterText: React.FC<PixelTypewriterTextProps> = ({
  text,
  speakerId,
  speedMs = 22,
  className = '',
  revealSignal = 0,
  onTypingStateChange,
}) => {
  const { visibleText, isTyping } = useTypewriterText(
    text,
    speedMs,
    speakerId,
    revealSignal,
    onTypingStateChange
  );

  return (
    <span className={className}>
      {visibleText}
      {isTyping && (
        <span className="ml-0.5 inline-block animate-pulse text-[#b45309]">▌</span>
      )}
    </span>
  );
};

function resolveStoryRoleEmblem(
  speakerId?: string | null,
  speakerName?: string | null,
  isNarrator?: boolean
): { icon: PixelUiIconName; bg: string; border: string } {
  const key = `${speakerId ?? ''} ${speakerName ?? ''}`.toLowerCase();
  if (isNarrator || /旁白|广播|画外音|播报|字幕|公告|叙述/.test(key)) {
    return { icon: 'book', bg: '#1e1b4b', border: '#fbbf24' };
  }
  if (/系统|ai|提示|屏幕|机械|终端/.test(key)) {
    return { icon: 'sparkle', bg: '#2e1065', border: '#e879f9' };
  }
  if (/列车长|船长|灯塔|守望|导游|管家|掌柜|站长|教授|老师/.test(key)) {
    return { icon: 'compass', bg: '#172554', border: '#38bdf8' };
  }
  if (/幽灵|黑影|死神|诡|怪|鬼|亡灵|影|诅咒|血|丧尸|变异/.test(key)) {
    return { icon: 'skull', bg: '#3b0764', border: '#fb7185' };
  }
  if (/保安|警卫|守卫|检票|巡逻|乘警|队长/.test(key)) {
    return { icon: 'shield', bg: '#0f2942', border: '#60a5fa' };
  }
  if (/大小姐|夫人|公主|王|首领|会长|校长|领主/.test(key)) {
    return { icon: 'crown', bg: '#451a03', border: '#facc15' };
  }
  return { icon: 'paw', bg: '#2c1810', border: '#f59e0b' };
}

export interface StorySpeakerPortraitProps {
  speakerId?: string | null;
  speakerName?: string | null;
  dialogueText?: string;
  /** Optional explicit portrait expression override; falls back to inferDialogueExpression(dialogueText). */
  expression?: PortraitExpression;
  /** Pass current typewriter character count to automatically emit Stardew/Undertale voice blips. */
  typedLength?: number;
  /** Suppress built-in voice blips when the caller already plays blips via useTypewriterText. */
  muteBlips?: boolean;
  isNarrator?: boolean;
  size?: 'xs' | 'sm' | 'md';
  tone?: 'wood' | 'sky' | 'amber';
  className?: string;
}

const STORY_SIZE_CLASSES: Record<'xs' | 'sm' | 'md', { box: string; icon: number }> = {
  xs: { box: 'h-10 w-10', icon: 20 },
  sm: { box: 'h-12 w-12', icon: 24 },
  md: { box: 'h-14 w-14', icon: 28 },
};

/**
 * Universal 16-bit portrait frame for Story Theater & Mystery cutscenes.
 * Uses the 28 handcrafted HD expression portraits for all 7 core friends, and a crisp
 * zero-Emoji 16-bit framed pixel role crest for story/mystery cast & narrators.
 */
export const StorySpeakerPortrait: React.FC<StorySpeakerPortraitProps> = ({
  speakerId,
  speakerName,
  dialogueText = '',
  expression,
  typedLength,
  muteBlips = false,
  isNarrator = false,
  size = 'sm',
  tone = 'amber',
  className = '',
}) => {
  useTypewriterVoiceBlips(
    typedLength ?? 0,
    dialogueText,
    speakerId || speakerName,
    !muteBlips && typeof typedLength === 'number' && typedLength > 0
  );
  const friendId = isNarrator ? null : resolvePortraitId(speakerId, speakerName);
  const castId = isNarrator || friendId ? null : resolveCastPortraitId(speakerId, speakerName);
  const dims = STORY_SIZE_CLASSES[size];

  useEffect(() => {
    if (friendId) preloadFriendPortraits(friendId);
  }, [friendId]);

  if (friendId) {
    const expr = expression ?? inferDialogueExpression(dialogueText);
    return (
      <div
        className={`relative shrink-0 overflow-hidden border-2 p-[1px] ${dims.box} ${FRAME_TONES[tone]} ${className}`}
      >
        <HdPortraitImage
          src={getPortraitSrc(friendId, expr)}
          neutralFallbackSrc={expr !== 'neutral' ? getPortraitSrc(friendId, 'neutral') : null}
          alt={speakerName ?? friendId}
          friendId={friendId}
          speakerName={speakerName}
          expression={expr}
        />
        <span className="pointer-events-none absolute top-0.5 left-0.5 h-[3px] w-[3px] bg-[#facc15]" />
        <span className="pointer-events-none absolute top-0.5 right-0.5 h-[3px] w-[3px] bg-[#facc15]" />
      </div>
    );
  }

  if (castId) {
    return (
      <div
        className={`relative shrink-0 overflow-hidden border-2 p-[1px] ${dims.box} ${FRAME_TONES[tone]} ${className}`}
      >
        <HdPortraitImage
          src={getCastPortraitSrc(castId)}
          alt={speakerName ?? castId}
          castId={castId}
          speakerName={speakerName}
        />
        <span className="pointer-events-none absolute top-0.5 left-0.5 h-[3px] w-[3px] bg-[#facc15]" />
        <span className="pointer-events-none absolute top-0.5 right-0.5 h-[3px] w-[3px] bg-[#facc15]" />
      </div>
    );
  }

  const crest = resolveStoryRoleEmblem(speakerId, speakerName, isNarrator);
  return (
    <div
      aria-hidden="true"
      style={{
        backgroundColor: crest.bg,
        borderColor: crest.border,
        boxShadow: 'inset 2px 2px 0 rgba(255,255,255,0.18), inset -2px -2px 0 rgba(0,0,0,0.6), 2px 2px 0 rgba(8,5,16,0.75)',
      }}
      className={`relative flex shrink-0 items-center justify-center border-2 ${dims.box} ${className}`}
    >
      <span className="pointer-events-none absolute top-[2px] left-[2px] h-[2px] w-[2px] bg-[#fde047]" />
      <span className="pointer-events-none absolute top-[2px] right-[2px] h-[2px] w-[2px] bg-[#fde047]" />
      <PixelUiIcon name={crest.icon} size={dims.icon} />
    </div>
  );
};

/**
 * Plays soft Undertale/Stardew-style character-pitched voice blips as a typewriter advances.
 */
export function useTypewriterVoiceBlips(
  typedChars: number,
  fullText: string,
  speakerKey?: string | null,
  enabled = true
): void {
  const prevCharsRef = useRef(0);
  useEffect(() => {
    if (!enabled || typedChars <= 0) {
      prevCharsRef.current = typedChars;
      return;
    }
    if (typedChars > prevCharsRef.current && typedChars <= fullText.length) {
      const ch = fullText[typedChars - 1] ?? '';
      if (typedChars % 3 === 1 && ch && !/\s|[，。！？、,.!?~～「」…—-]/.test(ch)) {
        soundEngine.playDialogueBlip(speakerKey);
      }
    }
    prevCharsRef.current = typedChars;
  }, [typedChars, fullText, speakerKey, enabled]);
}
